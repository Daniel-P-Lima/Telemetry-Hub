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

/**
 * The sentence at the top of the page: the answer to "is any room warm?".
 * Names up to three warm rooms, then counts the rest.
 */
export function fleetHeadline(devices: DeviceSummary[]): string {
  if (devices.length === 0) return 'No cold rooms registered yet';
  const hot = devices.filter(isHot).map((d) => d.name);
  if (hot.length === 0) {
    return devices.length === 1
      ? `The cold room is at or below ${HOT_THRESHOLD_C} °C`
      : `All ${devices.length} cold rooms are at or below ${HOT_THRESHOLD_C} °C`;
  }
  if (hot.length === 1) return `${hot[0]} is above ${HOT_THRESHOLD_C} °C`;

  const named = hot.slice(0, 3);
  const rest = hot.length - named.length;
  const list =
    rest > 0
      ? `${named.join(', ')} and ${rest} more`
      : `${named.slice(0, -1).join(', ')} and ${named.at(-1)}`;
  return `${hot.length} rooms are above ${HOT_THRESHOLD_C} °C: ${list}`;
}

/** Range of the temperature scale drawn on each card, in °C. */
export const SCALE_MIN_C = 0;
export const SCALE_MAX_C = 12;

/** Where a temperature sits on the card's scale, from 0 (left) to 1 (right), clamped. */
export function scalePosition(temperatureC: number): number {
  const position = (temperatureC - SCALE_MIN_C) / (SCALE_MAX_C - SCALE_MIN_C);
  return Math.min(1, Math.max(0, position));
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
