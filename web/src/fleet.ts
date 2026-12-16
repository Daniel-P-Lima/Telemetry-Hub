// Pure functions behind the cold-room cards. No Vue and no network here, so
// the rules are easy to test (fleet.spec.ts).
import type { DeviceSummary, LiveReading } from './types';

/** A room above this temperature is shown in red. */
export const HOT_THRESHOLD_C = 8;

/** Same rule as the API (FR-08): online if heard from in the last 60 s. */
export const ONLINE_WINDOW_MS = 60_000;

/** A device as the dashboard tracks it: the API summary plus when we last heard from it. */
export interface DeviceState extends DeviceSummary {
  /** Epoch ms of the last reading received, or null if it never sent one. */
  lastSeenAt: number | null;
}

export function fromSummary(device: DeviceSummary): DeviceState {
  return {
    ...device,
    lastSeenAt: device.lastReading
      ? Date.parse(device.lastReading.receivedAt)
      : null,
  };
}

/**
 * Returns the device updated with a live reading. A reading older than the
 * one already shown is ignored: after a reconnect the history reload and
 * the stream can overlap, and the card must not go back in time.
 */
export function applyReading(
  device: DeviceState,
  reading: LiveReading,
  now: number,
): DeviceState {
  if (
    device.lastReading &&
    Date.parse(reading.ts) < Date.parse(device.lastReading.ts)
  ) {
    return device;
  }
  return {
    ...device,
    online: true,
    lastSeenAt: now,
    lastReading: {
      ts: reading.ts,
      receivedAt: new Date(now).toISOString(),
      temperatureC: reading.temperatureC,
      humidityPct: reading.humidityPct,
      powerW: reading.powerW,
    },
  };
}

export function isOnline(device: DeviceState, now: number): boolean {
  return (
    device.lastSeenAt !== null && now - device.lastSeenAt < ONLINE_WINDOW_MS
  );
}

export function isHot(device: DeviceSummary): boolean {
  return (
    device.lastReading !== null &&
    device.lastReading.temperatureC > HOT_THRESHOLD_C
  );
}

/** "just now", "12 s ago", "3 min ago", "2 h ago", or "never". */
export function formatAgo(lastSeenAt: number | null, now: number): string {
  if (lastSeenAt === null) return 'never';
  const seconds = Math.max(0, Math.round((now - lastSeenAt) / 1000));
  if (seconds < 2) return 'just now';
  if (seconds < 60) return `${seconds} s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  return `${Math.floor(minutes / 60)} h ago`;
}
