// Integration test: the whole Nest app against a real PostgreSQL. It proves
// the parts a unit test cannot: LISTEN receives what pg_notify sends, the
// SSE response carries it to an HTTP client, and the listener comes back
// after its connection is killed.
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import pg from 'pg';
import { firstValueFrom, filter } from 'rxjs';
import { READINGS_CHANNEL } from '@telemetry-hub/db';
import { AppModule } from '../app.module.js';
import type { LiveReading } from './live-reading.js';
import { ReadingsListener } from './readings-listener.js';

const url = process.env.DATABASE_URL;
if (!url) {
  throw new Error('DATABASE_URL is not set: see packages/db/README.md');
}

// Readings only go through NOTIFY here, never into the table, so the device
// does not need to exist. The suffix keeps parallel test runs apart.
const deviceId = `test-live-${randomUUID().slice(0, 8)}`;
const notifier = new pg.Client({ connectionString: url });

let app: INestApplication;
let listener: ReadingsListener;
let baseUrl: string;

beforeAll(async () => {
  await notifier.connect();
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  app = moduleRef.createNestApplication();
  await app.listen(0);
  baseUrl = await app.getUrl();
  listener = app.get(ReadingsListener);
  await vi.waitFor(() => expect(listener.listening).toBe(true), {
    timeout: 5_000,
  });
});

afterAll(async () => {
  await app?.close();
  await notifier.end();
});

async function notify(seq: number): Promise<void> {
  await notifier.query('SELECT pg_notify($1, $2)', [
    READINGS_CHANNEL,
    JSON.stringify({
      version: 1,
      device_id: deviceId,
      ts: Date.parse('2026-12-16T18:00:00.000Z') + seq * 1000,
      seq,
      temperature_c: 4.5,
      humidity_pct: 86,
      power_w: 350,
    }),
  ]);
}

function nextReading(seq: number): Promise<LiveReading> {
  return firstValueFrom(
    listener.readings$.pipe(
      filter((r) => r.deviceId === deviceId && r.seq === seq),
    ),
  );
}

it('streams a notified reading to an SSE client', async () => {
  const abort = new AbortController();
  const res = await fetch(`${baseUrl}/readings/stream`, {
    signal: abort.signal,
  });
  expect(res.status).toBe(200);
  expect(res.headers.get('content-type')).toContain('text/event-stream');

  await notify(1);

  // Read the response body as it arrives until our reading shows up.
  const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
  let text = '';
  while (!text.includes(deviceId)) {
    const { value, done } = await reader.read();
    if (done) break;
    text += value;
  }
  abort.abort();

  const event = text.split('\n\n').find((block) => block.includes(deviceId));
  expect(event).toContain('event: reading');
  const data = event!
    .split('\n')
    .find((line) => line.startsWith('data: '))!
    .slice('data: '.length);
  expect(JSON.parse(data)).toEqual({
    deviceId,
    ts: '2026-12-16T18:00:01.000Z',
    seq: 1,
    temperatureC: 4.5,
    humidityPct: 86,
    powerW: 350,
  });
});

it('listens again after the database drops its connection', async () => {
  const pid = await listener.backendPid();
  expect(pid).not.toBeNull();

  // What a database restart or a network failure looks like to the API.
  await notifier.query('SELECT pg_terminate_backend($1)', [pid]);
  await vi.waitFor(() => expect(listener.listening).toBe(false));
  await vi.waitFor(() => expect(listener.listening).toBe(true), {
    timeout: 5_000,
  });
  expect(await listener.backendPid()).not.toBe(pid);

  const received = nextReading(2);
  await notify(2);
  await expect(received).resolves.toMatchObject({ deviceId, seq: 2 });
});
