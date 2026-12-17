# Architecture Decision Records

Each significant design decision is recorded here as an ADR, numbered in order (`NNNN-short-title.md`), with its context, the options considered, the decision and its consequences.

| ADR | Decision |
| --- | --- |
| [ADR-001](0001-firmware-language-and-framework.md) | Firmware language and framework: Rust with `esp-hal` and Embassy |
| [ADR-002](0002-time-series-database.md) | Time-series database: TimescaleDB |
| [ADR-003](0003-device-identity.md) | Device identity: the cold room's `id` is the `device_id` its sensor sends |
| [ADR-004](0004-readings-dedupe-key.md) | Readings storage and deduplication key: primary key `(device_id, ts, seq)` on a hypertable |
| [ADR-005](0005-live-readings-over-sse.md) | Live readings over Server-Sent Events, fed by PostgreSQL `LISTEN/NOTIFY` |
| [ADR-006](0006-single-host-compose-with-caddy.md) | The demo runs as one Docker Compose stack behind Caddy |

An ADR is not edited once it is accepted. A new decision that replaces it gets a new ADR, which says what it supersedes.
