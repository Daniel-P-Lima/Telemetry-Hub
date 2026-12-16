import type { PinoLogger } from 'nestjs-pino';
import type { TelemetryPayloadV1 } from '@telemetry-hub/shared';
import type { Database } from '../database/database.js';
import type { IngestMetrics } from '../metrics/ingest-metrics.js';
import type { RejectedPublisher } from '../rejection/rejected-publisher.js';
import { type QueuedReading, ReadingWriter } from './reading-writer.js';

function aReading(deviceId: string, seq: number): QueuedReading {
  const reading: TelemetryPayloadV1 = {
    version: 1,
    device_id: deviceId,
    ts: 1_765_000_000_000 + seq * 10_000,
    seq,
    temperature_c: 4.1,
    humidity_pct: 87,
    power_w: 120,
  };
  return { reading, topic: `telemetry/${deviceId}/readings` };
}

function createMocks(registered: string[]) {
  return {
    client: {
      device: {
        findMany: vi.fn(({ where }: { where: { id: { in: string[] } } }) =>
          Promise.resolve(
            where.id.in
              .filter((id) => registered.includes(id))
              .map((id) => ({ id })),
          ),
        ),
      },
      reading: {
        createMany: vi.fn(({ data }: { data: unknown[] }) =>
          Promise.resolve({ count: data.length }),
        ),
      },
      $executeRaw: vi.fn(() => Promise.resolve(0)),
    },
    publisher: { publish: vi.fn() } satisfies Partial<RejectedPublisher>,
    metrics: {
      incrementRejected: vi.fn(),
      recordStored: vi.fn(),
      startBatchTimer: vi.fn(() => vi.fn()),
    } satisfies Partial<IngestMetrics>,
    logger: {
      setContext: vi.fn(),
      warn: vi.fn(),
    } satisfies Partial<PinoLogger>,
  };
}

describe('ReadingWriter', () => {
  let mocks: ReturnType<typeof createMocks>;
  let writer: ReadingWriter;

  beforeEach(() => {
    mocks = createMocks(['sim-001', 'sim-002']);
    writer = new ReadingWriter(
      { client: mocks.client } as unknown as Database,
      mocks.publisher as unknown as RejectedPublisher,
      mocks.metrics as unknown as IngestMetrics,
      mocks.logger as unknown as PinoLogger,
    );
  });

  it('stores a batch in one INSERT, skipping duplicates', async () => {
    await writer.write([aReading('sim-001', 1), aReading('sim-002', 1)]);

    expect(mocks.client.reading.createMany).toHaveBeenCalledOnce();
    expect(mocks.client.reading.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({ deviceId: 'sim-001', seq: 1 }),
        expect.objectContaining({ deviceId: 'sim-002', seq: 1 }),
      ],
      skipDuplicates: true,
    });
  });

  it('maps the payload to the database row', async () => {
    const item = aReading('sim-001', 7);

    await writer.write([item]);

    const [{ data }] = mocks.client.reading.createMany.mock.calls[0];
    expect(data[0]).toEqual({
      deviceId: 'sim-001',
      ts: new Date(item.reading.ts),
      seq: 7,
      temperatureC: 4.1,
      humidityPct: 87,
      powerW: 120,
    });
  });

  it('rejects readings from unregistered devices and stores the rest', async () => {
    const unknown = aReading('ghost-1', 1);

    await writer.write([aReading('sim-001', 1), unknown]);

    expect(mocks.publisher.publish).toHaveBeenCalledWith({
      originalTopic: unknown.topic,
      payload: unknown.reading,
      reason: 'unknown_device',
      details: ['device_id'],
    });
    expect(mocks.metrics.incrementRejected).toHaveBeenCalledWith(
      'unknown_device',
    );
    const [{ data }] = mocks.client.reading.createMany.mock.calls[0];
    expect(data).toHaveLength(1);
  });

  it('does not touch the readings table when every device is unknown', async () => {
    await writer.write([aReading('ghost-1', 1)]);

    expect(mocks.client.reading.createMany).not.toHaveBeenCalled();
    expect(mocks.client.$executeRaw).not.toHaveBeenCalled();
  });

  it('looks each device up once and then remembers it', async () => {
    await writer.write([aReading('sim-001', 1), aReading('sim-001', 2)]);
    await writer.write([aReading('sim-001', 3)]);

    expect(mocks.client.device.findMany).toHaveBeenCalledOnce();
    expect(mocks.client.device.findMany).toHaveBeenCalledWith({
      where: { id: { in: ['sim-001'] } },
      select: { id: true },
    });
  });

  it('counts stored rows and skipped duplicates', async () => {
    mocks.client.reading.createMany.mockResolvedValueOnce({ count: 1 });

    await writer.write([aReading('sim-001', 1), aReading('sim-001', 1)]);

    expect(mocks.metrics.recordStored).toHaveBeenCalledWith(1, 1);
  });

  it('announces the stored readings with NOTIFY', async () => {
    await writer.write([aReading('sim-001', 1)]);

    expect(mocks.client.$executeRaw).toHaveBeenCalledOnce();
  });

  it('times every batch', async () => {
    const end = vi.fn();
    mocks.metrics.startBatchTimer.mockReturnValueOnce(end);

    await writer.write([aReading('sim-001', 1)]);

    expect(end).toHaveBeenCalledOnce();
  });
});
