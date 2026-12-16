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
  const hot = devices
    .filter((d) => roomStatus(d) === 'warm')
    .map((d) => d.name);
  if (hot.length === 0) {
    // A silent room's temperature is unknown: do not claim it is fine.
    const silent = devices.filter((d) => roomStatus(d) === 'offline').length;
    if (silent > 0) {
      return `No room is above ${HOT_THRESHOLD_C} °C, but ${silent} ${silent === 1 ? 'room has' : 'rooms have'} no signal`;
    }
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

/**
 * What the operator needs to know about a room, in one word:
 * - ok: reporting and at or below the limit
 * - warm: reporting and above the limit
 * - offline: silent for more than 60 s (its last reading may be stale)
 * - waiting: registered but never sent a reading
 */
export type RoomStatus = 'ok' | 'warm' | 'offline' | 'waiting';

export function roomStatus(device: DeviceSummary): RoomStatus {
  if (!device.lastReading) return 'waiting';
  // An old reading is not a fact about now, so no signal wins over warm.
  if (!device.online) return 'offline';
  return isHot(device) ? 'warm' : 'ok';
}

export function countByStatus(
  devices: DeviceSummary[],
): Record<RoomStatus, number> {
  const counts = { ok: 0, warm: 0, offline: 0, waiting: 0 };
  for (const device of devices) counts[roomStatus(device)]++;
  return counts;
}

/**
 * Background of a room on the map. Rooms at or below the limit go from a
 * deeper ice blue (0 °C) to almost white (8 °C): the paler, the closer to
 * the limit. Above it the tile is red (the tile handles that case).
 */
export function tileColor(temperatureC: number): string {
  const k = Math.min(1, Math.max(0, temperatureC / HOT_THRESHOLD_C));
  const mix = (cold: number, edge: number) =>
    Math.round(cold + (edge - cold) * k);
  return `rgb(${mix(176, 238)} ${mix(210, 243)} ${mix(226, 245)})`;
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
