// A whole string made of a positive integer and a unit, such as "500ms" or "10s".
// `ms` comes before `m` in the alternation: the engine tries the options in
// order, and with `m` first "500ms" would match "500m" and then fail at "s".
const DURATION = /^(\d+)(ms|s|m)$/;

const MS_PER_UNIT = { ms: 1, s: 1_000, m: 60_000 } as const;

type Unit = keyof typeof MS_PER_UNIT;

/**
 * Converts a duration such as `500ms`, `10s` or `1m` into milliseconds.
 * Throws on any other format and on zero, which would make setInterval
 * publish in a tight loop.
 */
export function parseDuration(text: string): number {
  const match = DURATION.exec(text);
  if (!match) {
    throw new Error(
      `Invalid duration "${text}": use a positive integer followed by ms, s or m, such as 10s.`,
    );
  }

  const [, amount, unit] = match;
  const ms = Number(amount) * MS_PER_UNIT[unit as Unit];
  if (ms === 0) {
    throw new Error(
      `Invalid duration "${text}": it must be greater than zero.`,
    );
  }

  return ms;
}

/** Upper bound for --devices, so a typo such as 50000 does not flood the broker. */
export const MAX_DEVICES = 1_000;

/** Parses --devices: a whole number from 1 to {@link MAX_DEVICES}. */
export function parseDeviceCount(text: string): number {
  if (!/^\d+$/.test(text)) {
    throw new Error(
      `Invalid device count "${text}": use a whole number such as 5.`,
    );
  }

  const count = Number(text);
  if (count < 1 || count > MAX_DEVICES) {
    throw new Error(
      `Invalid device count "${text}": it must be between 1 and ${MAX_DEVICES}.`,
    );
  }

  return count;
}

/** Builds the id of the n-th simulated device: sim-001, sim-002, ... */
export function deviceId(prefix: string, n: number): string {
  return `${prefix}-${String(n).padStart(3, '0')}`;
}
