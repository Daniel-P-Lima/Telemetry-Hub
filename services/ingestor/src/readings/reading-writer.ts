import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { READINGS_CHANNEL } from '@telemetry-hub/db';
import type { TelemetryPayloadV1 } from '@telemetry-hub/shared';
import { Database } from '../database/database.js';
import { IngestMetrics } from '../metrics/ingest-metrics.js';
import { RejectedPublisher } from '../rejection/rejected-publisher.js';

// Defined in @telemetry-hub/db, shared with the API that listens on it.
export { READINGS_CHANNEL };

/** A validated reading waiting to be stored, with the topic it came from. */
export interface QueuedReading {
  reading: TelemetryPayloadV1;
  topic: string;
}

/** Stores batches of validated readings in TimescaleDB. */
@Injectable()
export class ReadingWriter {
  // Devices confirmed to exist. Devices are never deleted while the ingestor
  // runs, so a positive answer can be cached forever; unknown ids are checked
  // again on every batch, so a device registered later starts being accepted.
  private readonly knownDevices = new Set<string>();

  constructor(
    private readonly db: Database,
    private readonly rejectedPublisher: RejectedPublisher,
    private readonly metrics: IngestMetrics,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(ReadingWriter.name);
  }

  /**
   * Writes one batch. Readings from unregistered devices go to
   * telemetry/rejected (ADR-003); duplicates are skipped (ADR-004); the
   * readings are then announced with NOTIFY for the live dashboard (FR-06).
   */
  async write(batch: QueuedReading[]): Promise<void> {
    const endTimer = this.metrics.startBatchTimer();

    const accepted = await this.rejectUnknownDevices(batch);
    if (accepted.length > 0) {
      const { count } = await this.db.client.reading.createMany({
        data: accepted.map(({ reading }) => toRow(reading)),
        // ON CONFLICT DO NOTHING on the primary key (device_id, ts, seq).
        skipDuplicates: true,
      });
      this.metrics.recordStored(count, accepted.length - count);

      await this.notify(accepted.map(({ reading }) => reading));
    }

    endTimer();
  }

  private async rejectUnknownDevices(
    batch: QueuedReading[],
  ): Promise<QueuedReading[]> {
    const unchecked = [
      ...new Set(batch.map(({ reading }) => reading.device_id)),
    ].filter((id) => !this.knownDevices.has(id));

    if (unchecked.length > 0) {
      // One query for the whole batch, instead of one per reading.
      const found = await this.db.client.device.findMany({
        where: { id: { in: unchecked } },
        select: { id: true },
      });
      for (const { id } of found) this.knownDevices.add(id);
    }

    const accepted: QueuedReading[] = [];
    for (const item of batch) {
      if (this.knownDevices.has(item.reading.device_id)) {
        accepted.push(item);
        continue;
      }

      this.logger.warn(
        { topic: item.topic, deviceId: item.reading.device_id },
        'reading rejected: unknown device',
      );
      this.metrics.incrementRejected('unknown_device');
      this.rejectedPublisher.publish({
        originalTopic: item.topic,
        payload: item.reading,
        reason: 'unknown_device',
        details: ['device_id'],
      });
    }
    return accepted;
  }

  /**
   * One NOTIFY per reading, sent in a single round trip. A NOTIFY payload is
   * limited to 8000 bytes, so a whole batch cannot go in one message; one
   * reading is about 150 bytes. Duplicates are announced too: the dashboard
   * ignores a reading it already has.
   */
  private async notify(readings: TelemetryPayloadV1[]): Promise<void> {
    await this.db.client.$executeRaw`
      SELECT pg_notify(${READINGS_CHANNEL}, r::text)
      FROM json_array_elements(${JSON.stringify(readings)}::json) AS r`;
  }
}

/** Maps the MQTT payload (snake_case, epoch ms) to a Prisma row. */
function toRow(reading: TelemetryPayloadV1) {
  return {
    deviceId: reading.device_id,
    ts: new Date(reading.ts),
    seq: reading.seq,
    temperatureC: reading.temperature_c,
    humidityPct: reading.humidity_pct,
    powerW: reading.power_w,
  };
}
