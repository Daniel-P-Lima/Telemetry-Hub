import { Injectable, NotFoundException } from '@nestjs/common';
import { Database } from '../database/database.js';
import { BUCKETS, type Bucket } from './bucket.js';
import { isOnline } from './device-status.js';
import type { HistoryRange } from './history-range.js';

export interface LastReading {
  ts: string;
  receivedAt: string;
  temperatureC: number;
  humidityPct: number;
  powerW: number;
}

export interface DeviceSummary {
  id: string;
  name: string;
  store: { id: string; name: string; code: string };
  online: boolean;
  lastReading: LastReading | null;
}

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

export interface DeviceHistory {
  deviceId: string;
  bucket: Bucket;
  from: string;
  to: string;
  points: HistoryPoint[];
}

// Row shapes returned by Postgres. Columns from the LEFT JOIN are null for a
// device without readings; count(*) comes back as bigint.
interface DeviceRow {
  id: string;
  name: string;
  store_id: string;
  store_name: string;
  store_code: string;
  ts: Date | null;
  received_at: Date | null;
  temperature_c: number | null;
  humidity_pct: number | null;
  power_w: number | null;
}

interface BucketRow {
  bucket: Date;
  count: bigint;
  temperature_avg: number;
  temperature_min: number;
  temperature_max: number;
  humidity_avg: number;
  humidity_min: number;
  humidity_max: number;
  power_avg: number;
  power_min: number;
  power_max: number;
}

@Injectable()
export class DevicesService {
  constructor(private readonly db: Database) {}

  /** Every device with its store, its latest reading and whether it is online. */
  async list(now = Date.now()): Promise<DeviceSummary[]> {
    // LATERAL runs the subquery once per device: "its newest reading". The
    // primary key (device_id, ts, seq) answers it with a short index scan,
    // instead of reading the whole history of every device.
    const rows = await this.db.client.$queryRaw<DeviceRow[]>`
      SELECT d.id, d.name,
             s.id AS store_id, s.name AS store_name, s.code AS store_code,
             r.ts, r.received_at, r.temperature_c, r.humidity_pct, r.power_w
      FROM devices d
      JOIN stores s ON s.id = d.store_id
      LEFT JOIN LATERAL (
        SELECT ts, received_at, temperature_c, humidity_pct, power_w
        FROM readings
        WHERE device_id = d.id
        ORDER BY ts DESC
        LIMIT 1
      ) r ON true
      ORDER BY s.code, d.id`;

    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      store: { id: row.store_id, name: row.store_name, code: row.store_code },
      online: isOnline(row.received_at, now),
      lastReading:
        row.ts === null
          ? null
          : {
              ts: row.ts.toISOString(),
              receivedAt: row.received_at!.toISOString(),
              temperatureC: row.temperature_c!,
              humidityPct: row.humidity_pct!,
              powerW: row.power_w!,
            },
    }));
  }

  /**
   * Avg, min and max per bucket of one device's readings in [from, to).
   * Buckets without readings are left out (no gap filling).
   *
   * @throws NotFoundException when the device does not exist.
   */
  async history(deviceId: string, range: HistoryRange): Promise<DeviceHistory> {
    const device = await this.db.client.device.findUnique({
      where: { id: deviceId },
      select: { id: true },
    });
    if (!device) {
      throw new NotFoundException(`device ${deviceId} not found`);
    }

    // Every ${} becomes a bind parameter ($1, $2...), never pasted into the
    // SQL text, so there is no SQL injection. That is also why GROUP BY and
    // ORDER BY use the column position: repeating time_bucket($1, ts) would
    // become time_bucket($5, ts), and Postgres would not see them as equal.
    const rows = await this.db.client.$queryRaw<BucketRow[]>`
      SELECT time_bucket(${BUCKETS[range.bucket].interval}::interval, ts) AS bucket,
             count(*) AS count,
             avg(temperature_c) AS temperature_avg,
             min(temperature_c) AS temperature_min,
             max(temperature_c) AS temperature_max,
             avg(humidity_pct) AS humidity_avg,
             min(humidity_pct) AS humidity_min,
             max(humidity_pct) AS humidity_max,
             avg(power_w) AS power_avg,
             min(power_w) AS power_min,
             max(power_w) AS power_max
      FROM readings
      WHERE device_id = ${deviceId}
        AND ts >= ${range.from}
        AND ts < ${range.to}
      GROUP BY 1
      ORDER BY 1`;

    return {
      deviceId,
      bucket: range.bucket,
      from: range.from.toISOString(),
      to: range.to.toISOString(),
      points: rows.map((row) => ({
        ts: row.bucket.toISOString(),
        count: Number(row.count),
        temperatureC: {
          avg: row.temperature_avg,
          min: row.temperature_min,
          max: row.temperature_max,
        },
        humidityPct: {
          avg: row.humidity_avg,
          min: row.humidity_min,
          max: row.humidity_max,
        },
        powerW: {
          avg: row.power_avg,
          min: row.power_min,
          max: row.power_max,
        },
      })),
    };
  }
}
