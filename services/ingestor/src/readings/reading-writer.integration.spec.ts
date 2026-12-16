// Integration test: real TimescaleDB with the migrations applied. It proves
// what the unit test cannot: the SQL of the INSERT and of the NOTIFY.
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import type { PinoLogger } from 'nestjs-pino';
import { createPrismaClient } from '@telemetry-hub/db';
import type { TelemetryPayloadV1 } from '@telemetry-hub/shared';
import type { Database } from '../database/database.js';
import { IngestMetrics } from '../metrics/ingest-metrics.js';
import type { RejectedPublisher } from '../rejection/rejected-publisher.js';
import { READINGS_CHANNEL, ReadingWriter } from './reading-writer.js';

const url = process.env.DATABASE_URL;
if (!url) {
  throw new Error('DATABASE_URL is not set: see packages/db/README.md');
}

const prisma = createPrismaClient(url);
const listener = new pg.Client({ connectionString: url });

const suffix = randomUUID().slice(0, 8);
const storeCode = `test-store-${suffix}`;
const deviceId = `test-device-${suffix}`;
const notifications: TelemetryPayloadV1[] = [];

function aReading(seq: number): TelemetryPayloadV1 {
  return {
    version: 1,
    device_id: deviceId,
    ts: 1_765_000_000_000 + seq * 10_000,
    seq,
    temperature_c: 4.1,
    humidity_pct: 87.5,
    power_w: 120.25,
  };
}

const publisher = { publish: vi.fn() };
const metrics = new IngestMetrics();
const writer = new ReadingWriter(
  { client: prisma } as unknown as Database,
  publisher as unknown as RejectedPublisher,
  metrics,
  { setContext: vi.fn(), warn: vi.fn() } as unknown as PinoLogger,
);

beforeAll(async () => {
  await prisma.store.create({
    data: {
      name: 'Ingestor test store',
      code: storeCode,
      devices: { create: { id: deviceId, name: 'Cold room' } },
    },
  });

  await listener.connect();
  listener.on('notification', (msg) => {
    if (msg.channel === READINGS_CHANNEL && msg.payload) {
      const reading = JSON.parse(msg.payload) as TelemetryPayloadV1;
      if (reading.device_id === deviceId) notifications.push(reading);
    }
  });
  await listener.query(`LISTEN ${READINGS_CHANNEL}`);
});

afterAll(async () => {
  await prisma.reading.deleteMany({ where: { deviceId } });
  await prisma.device.deleteMany({ where: { id: deviceId } });
  await prisma.store.deleteMany({ where: { code: storeCode } });
  await prisma.$disconnect();
  await listener.end();
});

describe('ReadingWriter (TimescaleDB)', () => {
  it('stores a batch, skips duplicates and rejects unknown devices', async () => {
    const topic = `telemetry/${deviceId}/readings`;
    const ghost = { ...aReading(1), device_id: `ghost-${suffix}` };

    await writer.write([
      { reading: aReading(1), topic },
      { reading: aReading(2), topic },
      { reading: aReading(1), topic }, // duplicate inside the batch
      { reading: ghost, topic: `telemetry/${ghost.device_id}/readings` },
    ]);
    await writer.write([{ reading: aReading(2), topic }]); // duplicate across batches

    const rows = await prisma.reading.findMany({
      where: { deviceId },
      orderBy: { seq: 'asc' },
    });
    expect(rows.map((r) => r.seq)).toEqual([1, 2]);
    expect(rows[0]).toMatchObject({
      ts: new Date(aReading(1).ts),
      temperatureC: 4.1,
      humidityPct: 87.5,
      powerW: 120.25,
    });

    expect(publisher.publish).toHaveBeenCalledOnce();
    expect(publisher.publish).toHaveBeenCalledWith(
      expect.objectContaining({ reason: 'unknown_device' }),
    );

    const text = await metrics.metrics();
    expect(text).toContain('ingest_stored_total 2');
    expect(text).toContain('ingest_duplicates_total 2');
  });

  it('sends one NOTIFY per reading with the original payload', async () => {
    notifications.length = 0;

    await writer.write([
      { reading: aReading(10), topic: 't' },
      { reading: aReading(11), topic: 't' },
    ]);

    await vi.waitFor(() => expect(notifications).toHaveLength(2));
    expect(notifications).toEqual([aReading(10), aReading(11)]);
  });
});
