# Ingestor

NestJS service that consumes readings from the MQTT broker, validates payloads, deduplicates by `device_id + seq`, writes batches to TimescaleDB and fires a PostgreSQL `NOTIFY` for live updates.

> Planned for Sprint 1.
