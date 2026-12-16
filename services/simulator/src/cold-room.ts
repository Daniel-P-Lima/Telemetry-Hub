/**
 * Physical model of a cold room, kept pure so tests can pin time and noise.
 *
 * The compressor keeps the room around SETPOINT_C: it cools until the room is
 * about 2.5 °C and switches off; the room then warms up to about 5.5 °C and the
 * compressor switches on again. That makes the temperature follow a slow wave
 * (one cycle every CYCLE_MS) instead of a flat line.
 */

export const SETPOINT_C = 4;
export const AMPLITUDE_C = 1.5;
export const CYCLE_MS = 20 * 60_000;
export const NOISE_C = 0.2;

/** Extra heat while the door is open (the "door open" anomaly in the demo). */
export const DOOR_OPEN_EXTRA_C = 6;

const COMPRESSOR_ON_W = 350;
const COMPRESSOR_OFF_W = 40;

export interface ColdRoomSample {
  temperature_c: number;
  humidity_pct: number;
  power_w: number;
}

export interface ColdRoomInput {
  /** Current time in epoch milliseconds. */
  now: number;
  /** Phase offset in radians, so each room is at a different point of its cycle. */
  phase: number;
  /** Returns a number in [0, 1), like Math.random. Injected for tests. */
  random: () => number;
  /** When true, the room warms up as if its door were left open. */
  doorOpen?: boolean;
}

/** Rounds to one decimal place, the precision of a typical sensor. */
function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/** Noise in [-size, size). */
function noise(random: () => number, size: number): number {
  return (random() * 2 - 1) * size;
}

export function sampleColdRoom({
  now,
  phase,
  random,
  doorOpen = false,
}: ColdRoomInput): ColdRoomSample {
  const angle = (2 * Math.PI * now) / CYCLE_MS + phase;

  // sin gives the position in the cycle; its derivative (cos) says whether the
  // temperature is going down, which is when the compressor is running.
  const cooling = Math.cos(angle) < 0;

  const temperature =
    SETPOINT_C +
    AMPLITUDE_C * Math.sin(angle) +
    noise(random, NOISE_C) +
    (doorOpen ? DOOR_OPEN_EXTRA_C : 0);

  // Warmer air holds the same water with lower relative humidity.
  const humidity = 88 - 3 * Math.sin(angle) + noise(random, 1);

  const power =
    (cooling ? COMPRESSOR_ON_W : COMPRESSOR_OFF_W) + noise(random, 10);

  return {
    temperature_c: round1(temperature),
    humidity_pct: round1(Math.min(100, Math.max(0, humidity))),
    power_w: round1(Math.max(0, power)),
  };
}
