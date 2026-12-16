import { BadRequestException } from '@nestjs/common';
import { BUCKETS, DEFAULT_BUCKET, type Bucket } from './bucket.js';
import type { HistoryQueryDto } from './history-query.dto.js';

export const DEFAULT_RANGE_MS = 60 * 60 * 1000;

/** Most points one request may return, so a client cannot ask for millions. */
export const MAX_POINTS = 2_000;

export interface HistoryRange {
  from: Date;
  to: Date;
  bucket: Bucket;
}

/**
 * Turns the validated query into the range to read: the half-open interval
 * [from, to) split into buckets. Fills in the defaults and rejects ranges the
 * DTO cannot check on its own, because they depend on two fields together.
 *
 * `now` is a parameter so the tests control the clock.
 */
export function resolveHistoryRange(
  query: HistoryQueryDto,
  now: number,
): HistoryRange {
  const bucket = query.bucket ?? DEFAULT_BUCKET;
  const to = query.to ? new Date(query.to) : new Date(now);
  const from = query.from
    ? new Date(query.from)
    : new Date(to.getTime() - DEFAULT_RANGE_MS);

  if (from.getTime() >= to.getTime()) {
    throw new BadRequestException('from must be earlier than to');
  }

  const points = Math.ceil(
    (to.getTime() - from.getTime()) / BUCKETS[bucket].ms,
  );
  if (points > MAX_POINTS) {
    throw new BadRequestException(
      `range too large for bucket ${bucket}: ${points} points, at most ${MAX_POINTS}. Use a larger bucket or a shorter range`,
    );
  }

  return { from, to, bucket };
}
