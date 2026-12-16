import type { TelemetryPayloadV1 } from '@telemetry-hub/shared';

/** A reading as the dashboard receives it on the live stream. */
export interface LiveReading {
  deviceId: string;
  ts: string;
  seq: number;
  temperatureC: number;
  humidityPct: number;
  powerW: number;
}

/**
 * Converts a NOTIFY payload (the TelemetryPayloadV1 JSON the ingestor sends)
 * into the camelCase shape the rest of the API returns, as in
 * GET /devices. Returns null for a payload that is not a reading.
 */
export function toLiveReading(payload: string): LiveReading | null {
  let reading: Partial<TelemetryPayloadV1>;
  try {
    reading = JSON.parse(payload) as Partial<TelemetryPayloadV1>;
  } catch {
    return null;
  }

  if (
    typeof reading?.device_id !== 'string' ||
    typeof reading.ts !== 'number' ||
    typeof reading.seq !== 'number' ||
    typeof reading.temperature_c !== 'number' ||
    typeof reading.humidity_pct !== 'number' ||
    typeof reading.power_w !== 'number'
  ) {
    return null;
  }

  return {
    deviceId: reading.device_id,
    ts: new Date(reading.ts).toISOString(),
    seq: reading.seq,
    temperatureC: reading.temperature_c,
    humidityPct: reading.humidity_pct,
    powerW: reading.power_w,
  };
}
