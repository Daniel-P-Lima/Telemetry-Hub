# Ingestor

NestJS service that consumes readings from the MQTT broker, validates payloads, deduplicates by `device_id + seq`, writes batches to TimescaleDB and fires a PostgreSQL `NOTIFY` for live updates.

> Planned for Sprint 1.

## Metrics

The ingestor is a hybrid Nest app: the MQTT consumer runs as a connected microservice, and an HTTP server on `INGESTOR_PORT` (default `3001`, set in `deploy/.env`) serves `GET /metrics` in the Prometheus text format (NFR-04). Port 3000 belongs to the API.

```bash
curl -i localhost:3001/metrics
```

The Prometheus service in Docker Compose scrapes this endpoint and alerts on rejected readings: see [deploy/README.md](../../deploy/README.md#prometheus).

| Metric | Type | Description |
| --- | --- | --- |
| `ingest_rejected_total{reason}` | counter | Readings rejected and republished to `telemetry/rejected`. `reason` is `not_an_object` or `validation_failed`. |
| `process_*`, `nodejs_*` | various | Default prom-client metrics: CPU, memory, heap, event-loop lag, GC, active handles. |

A labelled counter has no sample line until it is first incremented, so `ingest_rejected_total` shows only its `# HELP` and `# TYPE` lines until a reading is rejected.
