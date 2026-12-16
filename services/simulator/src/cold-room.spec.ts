import { describe, expect, it } from 'vitest';
import {
  AMPLITUDE_C,
  CYCLE_MS,
  DOOR_OPEN_EXTRA_C,
  NOISE_C,
  sampleColdRoom,
  SETPOINT_C,
} from './cold-room.js';

const NO_NOISE = () => 0.5; // (0.5 * 2 - 1) = 0, so the noise term vanishes

describe('sampleColdRoom', () => {
  it('stays within the setpoint, amplitude and noise over a whole cycle', () => {
    const min = SETPOINT_C - AMPLITUDE_C - NOISE_C;
    const max = SETPOINT_C + AMPLITUDE_C + NOISE_C;

    for (let now = 0; now < CYCLE_MS; now += 10_000) {
      const { temperature_c } = sampleColdRoom({
        now,
        phase: 0,
        random: Math.random,
      });
      // round1 can move a value by up to 0.05
      expect(temperature_c).toBeGreaterThanOrEqual(min - 0.05);
      expect(temperature_c).toBeLessThanOrEqual(max + 0.05);
    }
  });

  it('follows the wave: setpoint at the start, peak a quarter cycle later', () => {
    const at = (now: number) =>
      sampleColdRoom({ now, phase: 0, random: NO_NOISE }).temperature_c;

    expect(at(0)).toBe(SETPOINT_C);
    expect(at(CYCLE_MS / 4)).toBe(SETPOINT_C + AMPLITUDE_C);
  });

  it('is deterministic for the same time, phase and random source', () => {
    const input = { now: 123_456, phase: 1, random: NO_NOISE };
    expect(sampleColdRoom(input)).toEqual(sampleColdRoom(input));
  });

  it('draws more power while the compressor is cooling', () => {
    // A quarter of the cycle in, the room is at its peak and starts cooling.
    const cooling = sampleColdRoom({
      now: (CYCLE_MS * 3) / 8,
      phase: 0,
      random: NO_NOISE,
    });
    const idle = sampleColdRoom({ now: 0, phase: 0, random: NO_NOISE });

    expect(cooling.power_w).toBeGreaterThan(idle.power_w);
  });

  it('warms up while the door is open', () => {
    const input = { now: 0, phase: 0, random: NO_NOISE };
    const closed = sampleColdRoom(input).temperature_c;
    const open = sampleColdRoom({ ...input, doorOpen: true }).temperature_c;

    expect(open).toBeCloseTo(closed + DOOR_OPEN_EXTRA_C);
  });

  it('keeps humidity within 0-100 %', () => {
    for (let now = 0; now < CYCLE_MS; now += 60_000) {
      const { humidity_pct } = sampleColdRoom({
        now,
        phase: 0,
        random: Math.random,
      });
      expect(humidity_pct).toBeGreaterThanOrEqual(0);
      expect(humidity_pct).toBeLessThanOrEqual(100);
    }
  });
});
