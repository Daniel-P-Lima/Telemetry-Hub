# ADR-002: Time-series database

- **Date:** 2026-12-03
- **Related requirements:** RF-04, RF-05, RNF-01, RNF-07

## Context

Each cold room reports a reading every 10 seconds. The system must:

- sustain 5,000 inserts per second (RNF-01);
- query history over any period with per-minute or per-hour average, minimum and maximum (RF-05);
- deduplicate readings by `device_id + seq` (RF-04);
- also store relational data: stores, devices, users and alert rules.

The backend is NestJS with Prisma, and the whole stack must start with a single `docker compose up` (RNF-07).

## Options considered

| Criterion | TimescaleDB | InfluxDB 3 Core | Plain PostgreSQL |
| --- | --- | --- | --- |
| Data model | Full Postgres: time series and relational tables in one database | Time series only; master data needs a second database | Fully relational |
| Long-range history queries | Precomputed continuous aggregates | Each query limited to about 72 hours; no data compaction | Works, but slows down at millions of rows without manual partitioning |
| Idempotency (RF-04) | Unique index on `(device_id, seq)` | No uniqueness constraint; identical points overwrite each other | Unique index |
| Prisma support | Yes for regular tables; hypertables through SQL migrations | No | Yes |
| Query language | SQL | SQL or InfluxQL | SQL |
| Portfolio value | High: Postgres is in high demand, plus a time-series extension | Medium | Medium |

## Decision

Use **TimescaleDB**.

One database covers both time series and relational data, using plain SQL. Continuous aggregates cover RF-05 without workarounds. InfluxDB 3 Core is rejected because its roughly 72-hour limit per query breaks RF-05, and it would also require a second database for master data.

## Consequences

**Positive**

- One less container to run.
- Fast historical queries.
- PostgreSQL experience.

**Negative**

- Prisma does not understand hypertables or continuous aggregates. Those parts live in raw SQL migrations and are queried with `$queryRaw`.
- Compression and continuous aggregates are released under the Timescale License. It is free to self-host but does not allow offering the database as a service, which does not affect this project.

**Mitigations**

- Keep time-series queries inside a single `ReadingsRepository`.
- Run integration tests against a real TimescaleDB container in CI.

## References

- [Query data in InfluxDB 3 Core (InfluxData)](https://docs.influxdata.com/influxdb3/core/get-started/query/)