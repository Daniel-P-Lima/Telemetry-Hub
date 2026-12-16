/** A device is online if it sent something in the last 60 s (FR-08). */
export const ONLINE_WINDOW_MS = 60_000;

/**
 * Uses the time the server received the last reading, not the reading's own
 * `ts`: a device with a wrong clock must not look online (or offline) forever.
 */
export function isOnline(lastSeenAt: Date | null, now: number): boolean {
  return lastSeenAt !== null && now - lastSeenAt.getTime() < ONLINE_WINDOW_MS;
}
