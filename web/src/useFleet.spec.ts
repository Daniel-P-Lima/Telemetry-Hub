import { useFleet } from './useFleet';
import type { DeviceSummary, LiveReading } from './types';

// A stand-in for the browser's EventSource: the test decides when the stream
// opens, sends a reading or fails.
class FakeEventSource {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSED = 2;
  static instances: FakeEventSource[] = [];

  readyState = FakeEventSource.CONNECTING;
  private readonly listeners = new Map<string, ((e: unknown) => void)[]>();

  constructor(readonly url: string) {
    FakeEventSource.instances.push(this);
  }

  addEventListener(type: string, listener: (e: unknown) => void): void {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }

  close(): void {
    this.readyState = FakeEventSource.CLOSED;
  }

  emit(type: string, event: unknown = {}): void {
    this.listeners.get(type)?.forEach((l) => l(event));
  }

  open(): void {
    this.readyState = FakeEventSource.OPEN;
    this.emit('open');
  }

  send(reading: LiveReading): void {
    this.emit('reading', { data: JSON.stringify(reading) });
  }
}

const summaries: DeviceSummary[] = [
  {
    id: 'sim-002',
    name: 'Cold room 2',
    store: { id: 's1', name: 'Demo', code: 'DEMO-01' },
    online: false,
    lastReading: null,
  },
  {
    id: 'sim-001',
    name: 'Cold room 1',
    store: { id: 's1', name: 'Demo', code: 'DEMO-01' },
    online: true,
    lastReading: {
      ts: new Date().toISOString(),
      receivedAt: new Date().toISOString(),
      temperatureC: 4,
      humidityPct: 88,
      powerW: 40,
    },
  },
];

const fetchMock = vi.fn();

beforeEach(() => {
  FakeEventSource.instances = [];
  vi.stubGlobal('EventSource', FakeEventSource);
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReset();
  fetchMock.mockResolvedValue(Response.json(summaries));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function lastSource(): FakeEventSource {
  return FakeEventSource.instances.at(-1)!;
}

async function started() {
  const fleet = useFleet({ streamUrl: '/stream' });
  await fleet.start();
  return fleet;
}

describe('useFleet', () => {
  it('loads the devices sorted by id, then opens the stream', async () => {
    const fleet = await started();

    expect(fetchMock).toHaveBeenCalledWith('/api/devices');
    expect(fleet.devices.value.map((d) => d.id)).toEqual([
      'sim-001',
      'sim-002',
    ]);
    expect(lastSource().url).toBe('/stream');
    expect(fleet.status.value).toBe('connecting');

    lastSource().open();
    expect(fleet.status.value).toBe('live');
    fleet.stop();
  });

  it('applies a live reading to its device and passes it on', async () => {
    const fleet = await started();
    const received: LiveReading[] = [];
    fleet.onReading((r) => received.push(r));
    const reading: LiveReading = {
      deviceId: 'sim-002',
      ts: new Date().toISOString(),
      seq: 7,
      temperatureC: 9.5,
      humidityPct: 80,
      powerW: 350,
    };

    lastSource().send(reading);

    const device = fleet.devices.value.find((d) => d.id === 'sim-002');
    expect(device?.online).toBe(true);
    expect(device?.lastReading?.temperatureC).toBe(9.5);
    expect(received).toEqual([reading]);
    fleet.stop();
  });

  it('reloads the devices for a reading from an unknown device', async () => {
    const fleet = await started();
    fetchMock.mockClear();

    lastSource().send({
      ...summaries[1]!.lastReading!,
      deviceId: 'sim-999',
      seq: 0,
    } as LiveReading);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    fleet.stop();
  });

  it('reloads and notifies listeners when the stream comes back', async () => {
    const fleet = await started();
    const reconnected = vi.fn();
    fleet.onReconnect(reconnected);
    lastSource().open();
    fetchMock.mockClear();

    lastSource().emit('error');
    expect(fleet.status.value).toBe('reconnecting');
    lastSource().open();

    expect(fleet.status.value).toBe('live');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(reconnected).toHaveBeenCalledTimes(1);
    fleet.stop();
  });

  it('opens a new stream when the browser gave up on the old one', async () => {
    vi.useFakeTimers();
    const fleet = useFleet({ streamUrl: '/stream', retryMs: 5_000 });
    await fleet.start();
    const first = lastSource();

    first.readyState = FakeEventSource.CLOSED;
    first.emit('error');
    await vi.advanceTimersByTimeAsync(5_000);

    expect(FakeEventSource.instances).toHaveLength(2);
    expect(lastSource()).not.toBe(first);
    fleet.stop();
  });

  it('replaces an open stream that went silent (half-open connection)', async () => {
    vi.useFakeTimers();
    const fleet = useFleet({ streamUrl: '/stream', staleMs: 40_000 });
    await fleet.start();
    const first = lastSource();
    first.open();

    await vi.advanceTimersByTimeAsync(41_000);

    expect(first.readyState).toBe(FakeEventSource.CLOSED);
    expect(FakeEventSource.instances).toHaveLength(2);
    expect(fleet.status.value).toBe('reconnecting');
    fleet.stop();
  });

  it('keeps an open stream that receives pings', async () => {
    vi.useFakeTimers();
    const fleet = useFleet({ streamUrl: '/stream', staleMs: 40_000 });
    await fleet.start();
    lastSource().open();

    for (let i = 0; i < 6; i++) {
      await vi.advanceTimersByTimeAsync(15_000);
      lastSource().emit('ping');
    }

    expect(FakeEventSource.instances).toHaveLength(1);
    expect(fleet.status.value).toBe('live');
    fleet.stop();
  });

  it('marks a device offline once 60 s pass without readings', async () => {
    vi.useFakeTimers();
    const fleet = useFleet({ streamUrl: '/stream', tickMs: 1_000 });
    await fleet.start();
    expect(fleet.devices.value.find((d) => d.id === 'sim-001')?.online).toBe(
      true,
    );

    await vi.advanceTimersByTimeAsync(61_000);

    expect(fleet.devices.value.find((d) => d.id === 'sim-001')?.online).toBe(
      false,
    );
    fleet.stop();
  });

  it('loads the devices when the stream opens after a failed first load', async () => {
    fetchMock.mockResolvedValueOnce(new Response('down', { status: 502 }));
    const fleet = await started();
    expect(fleet.loaded.value).toBe(false);

    lastSource().open();
    await vi.waitFor(() => expect(fleet.loaded.value).toBe(true));

    expect(fleet.devices.value).toHaveLength(2);
    expect(fleet.error.value).toBeNull();
    fleet.stop();
  });

  it('reports an API error', async () => {
    fetchMock.mockResolvedValue(new Response('down', { status: 502 }));
    const fleet = await started();

    expect(fleet.error.value).toContain('502');
    fleet.stop();
  });
});
