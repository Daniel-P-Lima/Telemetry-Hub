// Response shapes of the API (services/api). They mirror the interfaces in
// devices.service.ts and live-reading.ts: keep both sides in step.

export interface LastReading {
  ts: string;
  receivedAt: string;
  temperatureC: number;
  humidityPct: number;
  powerW: number;
}

/** GET /devices */
export interface DeviceSummary {
  id: string;
  name: string;
  store: { id: string; name: string; code: string };
  online: boolean;
  lastReading: LastReading | null;
}

export type Bucket = '10s' | '1m' | '5m' | '1h';

export interface Aggregate {
  avg: number;
  min: number;
  max: number;
}

export interface HistoryPoint {
  ts: string;
  count: number;
  temperatureC: Aggregate;
  humidityPct: Aggregate;
  powerW: Aggregate;
}

/** GET /devices/:id/readings */
export interface DeviceHistory {
  deviceId: string;
  bucket: Bucket;
  from: string;
  to: string;
  points: HistoryPoint[];
}

/** `event: reading` on GET /readings/stream */
export interface LiveReading {
  deviceId: string;
  ts: string;
  seq: number;
  temperatureC: number;
  humidityPct: number;
  powerW: number;
}
