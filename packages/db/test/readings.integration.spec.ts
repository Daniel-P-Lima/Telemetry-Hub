// Integration tests: they run against a real TimescaleDB with the migrations
// applied (`npm run db:migrate -w @telemetry-hub/db`), never against mocks,
// because what they check (hypertable, primary key, foreign key) lives in the
// database itself.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPrismaClient } from '../src/index.js';

const url = process.env.DATABASE_URL;
if (!url) {
  throw new Error('DATABASE_URL is not set: see packages/db/README.md');
}

const prisma = createPrismaClient(url);

// Unique ids per run, so the tests never collide with data already there.
const suffix = randomUUID().slice(0, 8);
const storeCode = `test-store-${suffix}`;
const deviceId = `test-device-${suffix}`;

const TS = new Date('2026-12-14T12:00:00.123Z');

function aReading(seq: number, ts: Date = TS) {
  return {
    deviceId,
    ts,
    seq,
    temperatureC: 4.1,
    humidityPct: 87.5,
    powerW: 120.25,
  };
}

beforeAll(async () => {
  await prisma.store.create({
    data: {
      name: 'Integration test store',
      code: storeCode,
      devices: { create: { id: deviceId, name: 'Cold room 1' } },
    },
  });
});

afterAll(async () => {
  // Children first: the foreign keys use ON DELETE RESTRICT.
  await prisma.reading.deleteMany({ where: { deviceId } });
  await prisma.device.deleteMany({ where: { id: deviceId } });
  await prisma.store.deleteMany({ where: { code: storeCode } });
  await prisma.$disconnect();
});

describe('readings table', () => {
  it('is a TimescaleDB hypertable', async () => {
    const rows = await prisma.$queryRaw<{ hypertable_name: string }[]>`
      SELECT hypertable_name FROM timescaledb_information.hypertables
      WHERE hypertable_name = 'readings'`;

    expect(rows).toHaveLength(1);
  });

  it('stores a reading and reads it back unchanged', async () => {
    const reading = aReading(1);

    await prisma.reading.create({ data: reading });
    const stored = await prisma.reading.findUnique({
      where: {
        deviceId_ts_seq: { deviceId, ts: reading.ts, seq: reading.seq },
      },
    });

    expect(stored).toMatchObject(reading);
    expect(stored?.receivedAt).toBeInstanceOf(Date);
  });

  it('stores a repeated reading only once (FR-04)', async () => {
    const reading = aReading(2);

    const first = await prisma.reading.createMany({
      data: [reading],
      skipDuplicates: true,
    });
    const second = await prisma.reading.createMany({
      data: [reading],
      skipDuplicates: true,
    });

    expect(first.count).toBe(1);
    expect(second.count).toBe(0);
    expect(await prisma.reading.count({ where: { deviceId, seq: 2 } })).toBe(1);
  });

  it('rejects a plain duplicate insert with a unique-constraint error (P2002)', async () => {
    const reading = aReading(3);
    await prisma.reading.create({ data: reading });

    await expect(
      prisma.reading.create({ data: reading }),
    ).rejects.toMatchObject({
      code: 'P2002',
    });
  });

  it('keeps a reading whose seq repeats with a new ts, as after a device reboot (ADR-0004)', async () => {
    const beforeReboot = aReading(4);
    const afterReboot = aReading(4, new Date(TS.getTime() + 60_000));

    await prisma.reading.createMany({
      data: [beforeReboot, afterReboot],
      skipDuplicates: true,
    });

    expect(await prisma.reading.count({ where: { deviceId, seq: 4 } })).toBe(2);
  });

  it('rejects a reading from an unregistered device (P2003, ADR-0003)', async () => {
    const reading = { ...aReading(5), deviceId: `unknown-${suffix}` };

    await expect(
      prisma.reading.create({ data: reading }),
    ).rejects.toMatchObject({
      code: 'P2003',
    });
  });
});
