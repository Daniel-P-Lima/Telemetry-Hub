# API

NestJS REST API for the dashboard. Lists the cold rooms with their latest reading, serves each room's reading history aggregated by TimescaleDB, and pushes new readings live over Server-Sent Events (PostgreSQL `LISTEN/NOTIFY`, [ADR-005](../../docs/adr/0005-live-readings-over-sse.md)).

## Endpoints

### `GET /devices`

Every device with its store, its latest reading and its status. A device is `online` when the server received a reading from it less than 60 s ago (FR-08). The check uses `receivedAt`, not the device's own `ts`, so a device with a wrong clock does not look online forever.

```json
[
  {
    "id": "sim-001",
    "name": "Cold room 1",
    "store": { "id": "019b…", "name": "Demo Supermarket", "code": "DEMO-01" },
    "online": true,
    "lastReading": {
      "ts": "2026-12-16T18:08:07.596Z",
      "receivedAt": "2026-12-16T18:08:07.640Z",
      "temperatureC": 4.9,
      "humidityPct": 86.2,
      "powerW": 350
    }
  }
]
```

A device that never sent a reading has `"online": false` and `"lastReading": null`.

### `GET /devices/:id/readings?from&to&bucket`

Avg, min and max of temperature, humidity and power per time bucket, from TimescaleDB's `time_bucket()` (FR-05).

| Parameter | Default | Accepted values |
| --- | --- | --- |
| `from` | `to` minus 1 hour | ISO 8601 date |
| `to` | now | ISO 8601 date, later than `from` |
| `bucket` | `1m` | `10s`, `1m`, `5m`, `1h` |

- The range is half-open, `[from, to)`: a reading exactly at `to` is left out.
- Buckets without readings are left out of `points` (no gap filling).
- One request returns at most 2,000 buckets. For longer ranges, use a bigger bucket.
- Send dates in UTC with `Z`, such as `2026-12-16T10:00:00Z`, or URL-encode the offset. A raw `+` in a query string is read as a space.

```json
{
  "deviceId": "sim-002",
  "bucket": "1m",
  "from": "2026-12-16T17:08:08.807Z",
  "to": "2026-12-16T18:08:08.807Z",
  "points": [
    {
      "ts": "2026-12-16T18:07:00.000Z",
      "count": 60,
      "temperatureC": { "avg": 8.47, "min": 8.3, "max": 8.7 },
      "humidityPct": { "avg": 86.1, "min": 85.9, "max": 86.4 },
      "powerW": { "avg": 350, "min": 350, "max": 350 }
    }
  ]
}
```

| Status | When |
| --- | --- |
| `400` | Unknown parameter, a date that is not ISO 8601, a bucket not in the list, `from` not before `to`, or more than 2,000 buckets |
| `404` | The device does not exist |

### `GET /readings/stream`

A Server-Sent Events stream with every reading the ingestor stores, for all devices (FR-06). The API listens on the PostgreSQL channel `readings` and forwards each notification:

```text
event: reading
data: {"deviceId":"sim-001","ts":"2026-12-16T18:08:07.596Z","seq":42,"temperatureC":4.9,"humidityPct":86.2,"powerW":350}

event: ping
data:
```

- `reading` carries the same fields as `lastReading` in `GET /devices`, plus `seq`.
- `ping` is sent every 15 s so proxies do not close an idle connection. Ignore it.
- Readings sent while a client is disconnected are not replayed: reload the history after a reconnect.

In the browser, listen for the named event (`onmessage` only receives events without a name):

```js
const source = new EventSource('/readings/stream');
source.addEventListener('reading', (e) => {
  const reading = JSON.parse(e.data);
});
```

From a terminal: `curl -N http://localhost:3000/readings/stream`.

If the database connection drops, the API reconnects with backoff (1 s, 2 s, 4 s… up to 30 s) and listens again.

### `GET /health`

Returns `{ "status": "ok" }`.

## Running locally

Docker Compose runs the API with the rest of the pipeline (`services/api/Dockerfile`); the dashboard reaches it at `http://localhost/api`. See [deploy/README.md](../../deploy/README.md).

To run it on the host instead, with hot reload, stop its container and the `web` container, then start the dashboard with Vite (`npm run dev -w @telemetry-hub/web`), which forwards `/api` to port 3000. The API reads `DATABASE_URL` from `deploy/.env`.

From the repository root:

```bash
docker compose -f deploy/docker-compose.yml up -d
docker compose -f deploy/docker-compose.yml stop api web
npm install
npm run build -w @telemetry-hub/shared
npm run build -w @telemetry-hub/db
npm run start:dev -w @telemetry-hub/api
```

The API listens on `API_PORT` (3000 by default). For data to show up, run the ingestor and the simulator too (see their READMEs), or seed the demo devices with `npm run db:seed -w @telemetry-hub/db`.

```bash
curl http://localhost:3000/devices
curl "http://localhost:3000/devices/sim-001/readings?bucket=10s"
```

## Scripts

| Script | What it does |
| --- | --- |
| `start:dev` | Starts the API and restarts it on changes |
| `build` | Compiles to `dist/` |
| `lint` | Runs oxlint |
| `typecheck` | Type-checks without emitting files |
| `test` | Runs the unit and integration tests |
| `test:cov` | Runs the tests with coverage |
| `test:e2e` | Runs the end-to-end tests |

Run any of them with `npm run <script> -w @telemetry-hub/api`.

## Tests

- Unit tests sit beside the code: `history-range.spec.ts` (defaults and range limits) and `device-status.spec.ts` (the 60 s online rule).
- `live-reading.spec.ts` (NOTIFY payload → `LiveReading`) and `readings-listener.spec.ts` (reconnect backoff).
- `live.integration.spec.ts` sends `pg_notify`, reads the event from `/readings/stream` over HTTP, then kills the listener's connection with `pg_terminate_backend` and checks that it listens again.
- `devices.integration.spec.ts` starts the whole app and calls the endpoints over HTTP against a real TimescaleDB. It needs `DATABASE_URL`, which comes from `deploy/.env` locally and from the workflow in CI. Each run creates its own store and devices with a random suffix and deletes them at the end.
