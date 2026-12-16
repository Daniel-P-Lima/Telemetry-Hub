// Pure functions that build the chart's data: the history first, then the
// live readings appended to it (chart-series.spec.ts).
import type { DeviceHistory, LiveReading } from './types';

/** [epoch ms, °C]: the format ECharts expects on a time axis. */
export type Point = [number, number];

/** How much the chart shows: the last hour, as the history request. */
export const CHART_WINDOW_MS = 60 * 60 * 1000;

/** One point per history bucket, at its average temperature. */
export function historyToPoints(history: DeviceHistory): Point[] {
  return history.points.map((p) => [Date.parse(p.ts), p.temperatureC.avg]);
}

/**
 * Adds a live reading and drops the points that left the window. Returns a
 * new array (the chart redraws when the reference changes). Points stay
 * sorted by time even if a reading arrives late.
 */
export function appendReading(
  points: Point[],
  reading: LiveReading,
  now: number,
): Point[] {
  const point: Point = [Date.parse(reading.ts), reading.temperatureC];
  const start = now - CHART_WINDOW_MS;
  const next = points.filter(([ts]) => ts >= start);
  if (point[0] < start) return next;

  let i = next.length;
  while (i > 0 && next[i - 1]![0] > point[0]) i--;
  next.splice(i, 0, point);
  return next;
}

/** Longer than this without a reading, and the line is broken (same as offline). */
export const MAX_GAP_MS = 60_000;

/**
 * Inserts a `null` value inside every gap longer than `maxGapMs`. ECharts
 * stops the line at a null, so a period without data shows as a break
 * instead of a straight line that makes up temperatures nobody measured.
 */
export function breakGaps(
  points: Point[],
  maxGapMs = MAX_GAP_MS,
): [number, number | null][] {
  const out: [number, number | null][] = [];
  for (const [i, point] of points.entries()) {
    const prev = points[i - 1];
    if (prev && point[0] - prev[0] > maxGapMs) {
      out.push([prev[0] + 1, null]);
    }
    out.push(point);
  }
  return out;
}
