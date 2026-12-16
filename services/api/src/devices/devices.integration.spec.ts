// Integration test: the whole Nest app over HTTP against a real TimescaleDB
// with the migrations applied. It proves what a unit test cannot: the SQL
// (LATERAL, time_bucket) and the 400/404 answers the client really gets.
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { createPrismaClient } from '@telemetry-hub/db';
import { AppModule } from '../app.module.js';
import type { DeviceHistory, DeviceSummary } from './devices.service.js';

const url = process.env.DATABASE_URL;
if (!url) {
  throw new Error('DATABASE_URL is not set: see packages/db/README.md');
}

const prisma = createPrismaClient(url);

const suffix = randomUUID().slice(0, 8);
const storeCode = `test-api-${suffix}`;
const onlineId = `test-api-online-${suffix}`;
const staleId = `test-api-stale-${suffix}`;
const silentId = `test-api-silent-${suffix}`;
const historyId = `test-api-history-${suffix}`;
const deviceIds = [onlineId, staleId, silentId, historyId];

// History fixture: two full minutes, plus one reading at the end of the
// range that must be left out because `to` is exclusive.
const BASE = Date.parse('2026-01-01T00:00:00.000Z');
const historyReadings = [
  { offsetS: 0, temperatureC: 2 },
  { offsetS: 20, temperatureC: 4 },
  { offsetS: 40, temperatureC: 6 },
  { offsetS: 60, temperatureC: 8 },
  { offsetS: 80, temperatureC: 10 },
  { offsetS: 120, temperatureC: 99 },
];

let app: INestApplication<App>;

beforeAll(async () => {
  const now = Date.now();
  await prisma.store.create({
    data: {
      name: 'API test store',
      code: storeCode,
      devices: {
        create: deviceIds.map((id) => ({ id, name: `Room ${id}` })),
      },
    },
  });

  await prisma.reading.createMany({
    data: [
      // Older reading first: the endpoint must return the newest one.
      reading(onlineId, 0, now - 30_000, now - 30_000, 3.5),
      reading(onlineId, 1, now - 5_000, now - 5_000, 4.2),
      reading(staleId, 0, now - 300_000, now - 300_000, 5),
      ...historyReadings.map((r, seq) =>
        reading(historyId, seq, BASE + r.offsetS * 1000, now, r.temperatureC),
      ),
    ],
  });

  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  app = moduleRef.createNestApplication();
  await app.init();
});

afterAll(async () => {
  await app?.close();
  await prisma.reading.deleteMany({ where: { deviceId: { in: deviceIds } } });
  await prisma.device.deleteMany({ where: { id: { in: deviceIds } } });
  await prisma.store.deleteMany({ where: { code: storeCode } });
  await prisma.$disconnect();
});

function reading(
  deviceId: string,
  seq: number,
  ts: number,
  receivedAt: number,
  temperatureC: number,
) {
  return {
    deviceId,
    seq,
    ts: new Date(ts),
    receivedAt: new Date(receivedAt),
    temperatureC,
    humidityPct: 85,
    powerW: 100 + seq,
  };
}

describe('GET /devices', () => {
  let ours: Map<string, DeviceSummary>;

  beforeAll(async () => {
    const res = await request(app.getHttpServer()).get('/devices').expect(200);
    // Other tests and the demo seed share the database: look only at ours.
    ours = new Map(
      (res.body as DeviceSummary[])
        .filter((d) => d.store.code === storeCode)
        .map((d) => [d.id, d]),
    );
  });

  it('lists every device of the store with the store', () => {
    expect([...ours.keys()].sort()).toEqual([...deviceIds].sort());
    expect(ours.get(onlineId)?.store).toMatchObject({
      code: storeCode,
      name: 'API test store',
    });
  });

  it('returns the newest reading and marks a recent device online', () => {
    const device = ours.get(onlineId);

    expect(device?.online).toBe(true);
    expect(device?.lastReading).toMatchObject({
      temperatureC: 4.2,
      humidityPct: 85,
      powerW: 101,
    });
  });

  it('marks a device silent for more than 60 s offline', () => {
    const device = ours.get(staleId);

    expect(device?.online).toBe(false);
    expect(device?.lastReading?.temperatureC).toBe(5);
  });

  it('returns a device without readings as offline with no last reading', () => {
    expect(ours.get(silentId)).toMatchObject({
      online: false,
      lastReading: null,
    });
  });
});

describe('GET /devices/:id/readings', () => {
  const from = new Date(BASE).toISOString();
  const to = new Date(BASE + 120_000).toISOString();

  it('aggregates readings per 1m bucket and excludes `to`', async () => {
    const res = await request(app.getHttpServer())
      .get(`/devices/${historyId}/readings`)
      .query({ from, to, bucket: '1m' })
      .expect(200);

    const body = res.body as DeviceHistory;
    expect(body).toMatchObject({ deviceId: historyId, bucket: '1m', from, to });
    expect(body.points).toEqual([
      expect.objectContaining({
        ts: '2026-01-01T00:00:00.000Z',
        count: 3,
        temperatureC: { avg: 4, min: 2, max: 6 },
      }),
      expect.objectContaining({
        ts: '2026-01-01T00:01:00.000Z',
        count: 2,
        temperatureC: { avg: 9, min: 8, max: 10 },
      }),
    ]);
    expect(body.points[0].powerW).toEqual({ avg: 101, min: 100, max: 102 });
  });

  it('returns one point per non-empty 10s bucket', async () => {
    const res = await request(app.getHttpServer())
      .get(`/devices/${historyId}/readings`)
      .query({ from, to, bucket: '10s' })
      .expect(200);

    const points = (res.body as DeviceHistory).points;
    expect(points.map((p) => p.ts.slice(14, 19))).toEqual([
      '00:00',
      '00:20',
      '00:40',
      '01:00',
      '01:20',
    ]);
  });

  it('defaults to the last hour', async () => {
    const res = await request(app.getHttpServer())
      .get(`/devices/${onlineId}/readings`)
      .expect(200);

    const body = res.body as DeviceHistory;
    expect(body.bucket).toBe('1m');
    expect(Date.parse(body.to) - Date.parse(body.from)).toBe(3_600_000);
    expect(body.points.reduce((sum, p) => sum + p.count, 0)).toBe(2);
  });

  it('returns 404 for an unknown device', async () => {
    await request(app.getHttpServer())
      .get(`/devices/does-not-exist-${suffix}/readings`)
      .expect(404);
  });

  it.each([
    ['an unknown bucket', { bucket: '2m' }],
    ['a date that is not ISO 8601', { from: 'yesterday' }],
    ['from after to', { from: to, to: from }],
    [
      'too many points',
      {
        from: '2026-01-01T00:00:00Z',
        to: '2026-02-01T00:00:00Z',
        bucket: '10s',
      },
    ],
    ['an unknown parameter', { limit: '10' }],
  ])('returns 400 for %s', async (_case, query) => {
    await request(app.getHttpServer())
      .get(`/devices/${historyId}/readings`)
      .query(query)
      .expect(400);
  });
});
