import { IsIn, IsISO8601, IsOptional } from 'class-validator';
import { BUCKET_NAMES, type Bucket } from './bucket.js';

/**
 * Query string of GET /devices/:id/readings. Every field is optional:
 * resolveHistoryRange() fills in the defaults (last hour, 1m buckets).
 *
 * Dates are ISO 8601. Send UTC with `Z` (2026-12-16T10:00:00Z) or URL-encode
 * the offset: a raw `+` in a query string is decoded as a space.
 */
export class HistoryQueryDto {
  @IsOptional()
  @IsISO8601({ strict: true })
  from?: string;

  @IsOptional()
  @IsISO8601({ strict: true })
  to?: string;

  @IsOptional()
  @IsIn(BUCKET_NAMES)
  bucket?: Bucket;
}
