import { Type } from 'class-transformer';
import { Equals, IsInt, IsNotEmpty, IsNumber, IsString, Max, Min } from 'class-validator';
import type { TelemetryPayloadV1 } from './telemetry-payload.js';

/** Validation rules for {@link TelemetryPayloadV1}. */
export class TelemetryPayloadV1Dto implements TelemetryPayloadV1 {
  @Equals(1)
  version!: 1;

  @IsString()
  @IsNotEmpty()
  device_id!: string;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  ts!: number;

  @IsInt()
  @Min(0)
  // readings.seq is a PostgreSQL integer: a larger value would make the whole
  // batch fail on insert instead of rejecting only this reading.
  @Max(2_147_483_647)
  seq!: number;

  @IsNumber()
  temperature_c!: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  humidity_pct!: number;

  @IsNumber()
  @Min(0)
  power_w!: number;
}