import {
  appendReading,
  breakGaps,
  CHART_WINDOW_MS,
  historyToPoints,
  type Point,
} from './chart-series';
import type { DeviceHistory, LiveReading } from './types';

const NOW = Date.parse('2026-12-16T18:00:00.000Z');

function reading(ts: number, temperatureC: number): LiveReading {
  return {
    deviceId: 'sim-001',
    ts: new Date(ts).toISOString(),
    seq: 0,
    temperatureC,
    humidityPct: 88,
    powerW: 40,
  };
}

describe('historyToPoints', () => {
  it('uses the average temperature of each bucket', () => {
    const agg = (avg: number) => ({ avg, min: avg - 1, max: avg + 1 });
    const history: DeviceHistory = {
      deviceId: 'sim-001',
      bucket: '10s',
      from: '2026-12-16T17:00:00.000Z',
      to: '2026-12-16T18:00:00.000Z',
      points: [
        {
          ts: '2026-12-16T17:59:40.000Z',
          count: 2,
          temperatureC: agg(4),
          humidityPct: agg(88),
          powerW: agg(40),
        },
        {
          ts: '2026-12-16T17:59:50.000Z',
          count: 2,
          temperatureC: agg(4.5),
          humidityPct: agg(88),
          powerW: agg(40),
        },
      ],
    };

    expect(historyToPoints(history)).toEqual([
      [NOW - 20_000, 4],
      [NOW - 10_000, 4.5],
    ]);
  });
});

describe('appendReading', () => {
  const points: Point[] = [
    [NOW - 20_000, 4],
    [NOW - 10_000, 4.5],
  ];

  it('adds a new reading at the end', () => {
    expect(appendReading(points, reading(NOW, 5), NOW)).toEqual([
      ...points,
      [NOW, 5],
    ]);
  });

  it('returns a new array and leaves the old one alone', () => {
    const next = appendReading(points, reading(NOW, 5), NOW);

    expect(next).not.toBe(points);
    expect(points).toHaveLength(2);
  });

  it('keeps the points sorted when a reading arrives late', () => {
    expect(
      appendReading(points, reading(NOW - 15_000, 9), NOW).map(([ts]) => ts),
    ).toEqual([NOW - 20_000, NOW - 15_000, NOW - 10_000]);
  });

  it('drops points that left the one-hour window', () => {
    const old: Point[] = [[NOW - CHART_WINDOW_MS - 1, 3], ...points];

    expect(appendReading(old, reading(NOW, 5), NOW)).toHaveLength(3);
  });

  it('ignores a reading older than the window', () => {
    expect(
      appendReading(points, reading(NOW - CHART_WINDOW_MS - 1, 5), NOW),
    ).toEqual(points);
  });
});

describe('breakGaps', () => {
  it('leaves points that are close together alone', () => {
    const points: Point[] = [
      [0, 4],
      [10_000, 5],
      [70_000, 6],
    ];

    expect(breakGaps(points)).toEqual(points);
  });

  it('puts a null inside a gap longer than 60 s', () => {
    expect(
      breakGaps([
        [0, 4],
        [60_001, 5],
      ]),
    ).toEqual([
      [0, 4],
      [1, null],
      [60_001, 5],
    ]);
  });

  it('handles no points', () => {
    expect(breakGaps([])).toEqual([]);
  });
});
