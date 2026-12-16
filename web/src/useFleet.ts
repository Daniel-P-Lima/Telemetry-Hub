import { computed, ref } from 'vue';
import { fetchDevices, STREAM_URL } from './api';
import { applyReading, fromSummary, isOnline, type DeviceState } from './fleet';
import type { LiveReading } from './types';

/** connecting: first attempt · live: receiving · reconnecting: lost, retrying. */
export type StreamStatus = 'connecting' | 'live' | 'reconnecting';

export interface FleetOptions {
  streamUrl?: string;
  /** How often the "x s ago" labels and online flags are recomputed. */
  tickMs?: number;
  /** Wait before opening a new stream when the browser gave up on one. */
  retryMs?: number;
  /**
   * An open stream silent for longer than this is treated as dead. The API
   * pings every 15 s, so 40 s means at least two pings were missed.
   */
  staleMs?: number;
}

type Listener<T> = (value: T) => void;

/**
 * State of every cold room, kept up to date by one SSE connection.
 *
 * - start() loads GET /devices, then opens the stream.
 * - Each `reading` event updates its device and is passed to onReading()
 *   listeners (the chart).
 * - EventSource reconnects by itself after a network drop. Readings sent in
 *   the meantime are not replayed (ADR-005), so when the stream opens again
 *   the devices are reloaded and onReconnect() listeners refetch history.
 * - A watchdog covers the drop EventSource cannot see: a half-open
 *   connection, where a proxy or NAT keeps the browser's side open after the
 *   server is gone. No event (reading or ping) for `staleMs` → reconnect.
 */
export function useFleet(options: FleetOptions = {}) {
  const {
    streamUrl = STREAM_URL,
    tickMs = 1_000,
    retryMs = 5_000,
    staleMs = 40_000,
  } = options;

  const devices = ref(new Map<string, DeviceState>());
  const now = ref(Date.now());
  const status = ref<StreamStatus>('connecting');
  const error = ref<string | null>(null);
  const loaded = ref(false);

  const readingListeners = new Set<Listener<LiveReading>>();
  const reconnectListeners = new Set<Listener<void>>();

  let source: EventSource | null = null;
  let lastEventAt = 0;
  let hasOpened = false;
  let loading: Promise<void> | null = null;
  let ticker: ReturnType<typeof setInterval> | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let stopped = false;

  /** Every device, sorted by id, with `online` computed from the clock. */
  const list = computed(() =>
    [...devices.value.values()]
      .map((d) => ({ ...d, online: isOnline(d, now.value) }))
      .sort((a, b) => a.id.localeCompare(b.id)),
  );

  function load(): Promise<void> {
    // Several callers (start, reconnect, unknown device) share one request.
    loading ??= fetchDevices()
      .then((summaries) => {
        devices.value = new Map(summaries.map((d) => [d.id, fromSummary(d)]));
        error.value = null;
        loaded.value = true;
      })
      .catch((err: unknown) => {
        error.value = err instanceof Error ? err.message : String(err);
      })
      .finally(() => {
        loading = null;
      });
    return loading;
  }

  function onReadingEvent(event: MessageEvent<string>): void {
    const reading = JSON.parse(event.data) as LiveReading;
    const device = devices.value.get(reading.deviceId);
    if (!device) {
      // A device registered after the page loaded: fetch the list again.
      void load();
      return;
    }
    devices.value.set(
      reading.deviceId,
      applyReading(device, reading, Date.now()),
    );
    readingListeners.forEach((listener) => listener(reading));
  }

  function connect(): void {
    if (stopped) return;
    const es = new EventSource(streamUrl);
    source = es;
    lastEventAt = Date.now();
    const alive = () => {
      lastEventAt = Date.now();
    };

    es.addEventListener('open', () => {
      alive();
      status.value = 'live';
      if (hasOpened) {
        void load();
        reconnectListeners.forEach((listener) => listener());
      } else if (!loaded.value) {
        // The page opened while the API was down: the first load failed.
        void load();
      }
      hasOpened = true;
    });
    es.addEventListener('reading', (event) => {
      alive();
      onReadingEvent(event as MessageEvent<string>);
    });
    es.addEventListener('ping', alive);
    es.addEventListener('error', () => {
      status.value = hasOpened ? 'reconnecting' : 'connecting';
      // CONNECTING: the browser retries by itself. CLOSED: it gave up (for
      // example the API answered 502 while restarting), so open a new one.
      if (es.readyState === EventSource.CLOSED) {
        es.close();
        retryTimer = setTimeout(connect, retryMs);
      }
    });
  }

  /** Watchdog: drops an open stream that went silent and opens a new one. */
  function checkStale(): void {
    if (
      source?.readyState === EventSource.OPEN &&
      Date.now() - lastEventAt > staleMs
    ) {
      source.close();
      status.value = 'reconnecting';
      connect();
    }
  }

  async function start(): Promise<void> {
    stopped = false;
    ticker = setInterval(() => {
      now.value = Date.now();
      checkStale();
    }, tickMs);
    await load();
    connect();
  }

  function stop(): void {
    stopped = true;
    source?.close();
    source = null;
    if (ticker) clearInterval(ticker);
    if (retryTimer) clearTimeout(retryTimer);
  }

  /** Calls `listener` for every live reading. Returns the unsubscribe function. */
  function onReading(listener: Listener<LiveReading>): () => void {
    readingListeners.add(listener);
    return () => readingListeners.delete(listener);
  }

  /** Calls `listener` each time the stream comes back after a drop. */
  function onReconnect(listener: Listener<void>): () => void {
    reconnectListeners.add(listener);
    return () => reconnectListeners.delete(listener);
  }

  return {
    devices: list,
    now,
    status,
    error,
    loaded,
    start,
    stop,
    reload: load,
    onReading,
    onReconnect,
  };
}

export type Fleet = ReturnType<typeof useFleet>;
