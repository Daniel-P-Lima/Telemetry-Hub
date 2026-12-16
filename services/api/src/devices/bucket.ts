/**
 * Bucket sizes the history endpoint accepts, mapped to the Postgres interval
 * passed to TimescaleDB's time_bucket(). A fixed list (instead of any
 * interval the client sends) keeps the SQL safe and the result size bounded.
 */
export const BUCKETS = {
  '10s': { interval: '10 seconds', ms: 10_000 },
  '1m': { interval: '1 minute', ms: 60_000 },
  '5m': { interval: '5 minutes', ms: 300_000 },
  '1h': { interval: '1 hour', ms: 3_600_000 },
} as const;

export type Bucket = keyof typeof BUCKETS;

export const BUCKET_NAMES = Object.keys(BUCKETS) as Bucket[];

export const DEFAULT_BUCKET: Bucket = '1m';
