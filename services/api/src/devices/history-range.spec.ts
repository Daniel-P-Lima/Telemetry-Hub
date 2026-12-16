import { BadRequestException } from '@nestjs/common';
import {
  DEFAULT_RANGE_MS,
  MAX_POINTS,
  resolveHistoryRange,
} from './history-range.js';

const NOW = Date.parse('2026-12-16T12:00:00.000Z');

describe('resolveHistoryRange', () => {
  it('defaults to the last hour in 1m buckets', () => {
    const range = resolveHistoryRange({}, NOW);

    expect(range.bucket).toBe('1m');
    expect(range.to.getTime()).toBe(NOW);
    expect(range.from.getTime()).toBe(NOW - DEFAULT_RANGE_MS);
  });

  it('uses the given from, to and bucket', () => {
    const range = resolveHistoryRange(
      {
        from: '2026-12-15T00:00:00Z',
        to: '2026-12-16T00:00:00Z',
        bucket: '1h',
      },
      NOW,
    );

    expect(range).toEqual({
      from: new Date('2026-12-15T00:00:00Z'),
      to: new Date('2026-12-16T00:00:00Z'),
      bucket: '1h',
    });
  });

  it('counts the default hour back from an explicit to', () => {
    const range = resolveHistoryRange({ to: '2026-12-01T10:00:00Z' }, NOW);

    expect(range.from).toEqual(new Date('2026-12-01T09:00:00Z'));
  });

  it.each([
    ['from after to', '2026-12-16T11:00:00Z', '2026-12-16T10:00:00Z'],
    ['from equal to to', '2026-12-16T10:00:00Z', '2026-12-16T10:00:00Z'],
  ])('rejects %s', (_case, from, to) => {
    expect(() => resolveHistoryRange({ from, to }, NOW)).toThrow(
      BadRequestException,
    );
  });

  it(`accepts exactly ${MAX_POINTS} points`, () => {
    const from = new Date(NOW - MAX_POINTS * 10_000).toISOString();

    expect(() =>
      resolveHistoryRange({ from, bucket: '10s' }, NOW),
    ).not.toThrow();
  });

  it(`rejects more than ${MAX_POINTS} points`, () => {
    const from = new Date(NOW - (MAX_POINTS + 1) * 10_000).toISOString();

    expect(() => resolveHistoryRange({ from, bucket: '10s' }, NOW)).toThrow(
      /range too large/,
    );
  });
});
