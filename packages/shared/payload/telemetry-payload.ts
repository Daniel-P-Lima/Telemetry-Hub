/**
 * Telemetry reading a device publishes over MQTT (FR-01), version 1.
 *
 * Plain type with no runtime code: the simulator and the dashboard can use it
 * without loading the validation libraries. Import it with `import type`.
 */
export interface TelemetryPayloadV1 {
  /** Payload format version. */
  version: 1;
  /** Unique device identifier. */
  device_id: string;
  /** Time of the reading on the device, in Unix epoch milliseconds. */
  ts: number;
  /** Per-device sequence number, used for ordering and deduplication (FR-04). */
  seq: number;
  /** Temperature in degrees Celsius. */
  temperature_c: number;
  /** Relative humidity, 0 to 100 %. */
  humidity_pct: number;
  /** Power draw in watts. */
  power_w: number;
}

/** Every payload version the system accepts. Add new versions here. */
export type TelemetryPayload = TelemetryPayloadV1;
