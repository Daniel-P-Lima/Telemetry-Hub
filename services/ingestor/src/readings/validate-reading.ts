import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { TelemetryPayloadV1Dto } from '@telemetry-hub/shared';

/**
 * Why a reading was rejected. Kept to a small, fixed set because it is used
 * as the `reason` label of `ingest_rejected_total`.
 */
export type RejectionReason =
  | 'not_an_object'
  | 'validation_failed'
  // The payload is valid but its device is not registered (ADR-003).
  | 'unknown_device';

export type ValidationResult =
  | { ok: true; reading: TelemetryPayloadV1Dto }
  | {
      ok: false;
      reason: Exclude<RejectionReason, 'unknown_device'>;
      details: string[];
    };

/**
 * Checks an incoming MQTT payload against {@link TelemetryPayloadV1Dto}.
 *
 * Never throws: every outcome is returned, so the caller cannot accidentally
 * let a bad reading stop ingestion.
 */
export function validateReading(data: unknown): ValidationResult {
  // Gate 1: class-validator only makes sense for a plain object.
  // `typeof null` and `typeof []` are both 'object', hence the extra checks.
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    return {
      ok: false,
      reason: 'not_an_object',
      details: [`expected an object, received ${describe(data)}`],
    };
  }

  // Gate 2: apply the DTO's decorators (including @Type conversions) and
  // validate the resulting instance.
  const reading = plainToInstance(TelemetryPayloadV1Dto, data);
  const errors = validateSync(reading);

  if (errors.length > 0) {
    return {
      ok: false,
      reason: 'validation_failed',
      details: errors.map((error) => error.property),
    };
  }

  return { ok: true, reading };
}

function describe(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'an array';
  return typeof value;
}
