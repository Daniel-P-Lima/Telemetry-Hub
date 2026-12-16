# Ingestor

NestJS service that consumes readings from the MQTT broker, validates payloads, writes them in batches to TimescaleDB, skipping duplicates, and fires a PostgreSQL `NOTIFY` for live updates.

## Pipeline

```
MQTT telemetry/+/readings
  → ReadingsController   validate (RF-03); invalid → telemetry/rejected
  → ReadingQueue         batch: 500 readings or 500 ms, whichever comes first
  → ReadingWriter        unknown device → telemetry/rejected (ADR-003)
                         INSERT ... ON CONFLICT DO NOTHING (ADR-004)
                         pg_notify('readings', <reading JSON>) per reading
```

- **Batching:** one `INSERT` of many rows is far cheaper than one per reading. The 500 ms limit keeps a lone reading from waiting long, so the dashboard still updates within 2 s (FR-06).
- **Unknown devices:** the writer checks the device ids of each batch with one query and remembers the ones that exist. Readings from unregistered devices are rejected with `reason: unknown_device` instead of failing the whole batch on the foreign key.
- **Duplicates:** a redelivered QoS 1 message hits the primary key `(device_id, ts, seq)` and is skipped.
- **Live updates:** the API runs `LISTEN readings` and receives every stored reading as the same JSON the device published. A `NOTIFY` payload is limited to 8000 bytes, so each reading is a separate notification, all sent in one query.
- **Shutdown:** on Ctrl+C or `docker stop`, the queue writes its last batch before the database connection closes.

If a batch fails (for example, the database is down), it is logged as `failed to store batch` and dropped: the broker already considers those messages delivered.

## Running locally

Docker Compose runs the ingestor with the rest of the pipeline (`services/ingestor/Dockerfile`, see [deploy/README.md](../../deploy/README.md)). To run it on the host instead, with hot reload, stop its container first: two ingestors would both store and announce every reading.

```bash
docker compose -f deploy/docker-compose.yml up -d
docker compose -f deploy/docker-compose.yml stop ingestor
```

The `migrate` service has already applied the migrations and registered the demo devices; without them every reading is rejected as `unknown_device`. Then:

```bash
npm run build -w @telemetry-hub/shared
npm run build -w @telemetry-hub/db
npm run start:dev -w @telemetry-hub/ingestor
```

`DATABASE_URL`, `MQTT_URL`, `MQTT_USER` and `MQTT_PASSWORD` come from `deploy/.env`.

## Metrics

The ingestor is a hybrid Nest app: the MQTT consumer runs as a connected microservice, and an HTTP server on `INGESTOR_PORT` (default `3001`, set in `deploy/.env`) serves `GET /metrics` in the Prometheus text format (NFR-04). Port 3000 belongs to the API.

```bash
curl -i localhost:3001/metrics
```

The Prometheus service in Docker Compose scrapes this endpoint and alerts on rejected readings: see [deploy/README.md](../../deploy/README.md#prometheus).

| Metric | Type | Description |
| --- | --- | --- |
| `ingest_rejected_total{reason}` | counter | Readings rejected and republished to `telemetry/rejected`. `reason` is `not_an_object`, `validation_failed` or `unknown_device`. |
| `ingest_stored_total` | counter | Readings written to the database. |
| `ingest_duplicates_total` | counter | Readings skipped because they were already stored (FR-04). |
| `ingest_batch_duration_seconds` | histogram | Time to store one batch, including the `NOTIFY`. |
| `process_*`, `nodejs_*` | various | Default prom-client metrics: CPU, memory, heap, event-loop lag, GC, active handles. |

A labelled counter has no sample line until it is first incremented, so `ingest_rejected_total` shows only its `# HELP` and `# TYPE` lines until a reading is rejected.

## Tests

`npm test -w @telemetry-hub/ingestor` runs the unit tests and `reading-writer.integration.spec.ts`, which needs TimescaleDB with the migrations applied (see [packages/db/README.md](../../packages/db/README.md#tests)).
