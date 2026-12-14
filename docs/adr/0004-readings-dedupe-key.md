# ADR-004: Readings storage and deduplication key

- **Date:** 2026-12-14
- **Related requirements:** RF-01, RF-04, RNF-01

## Context

Every valid reading is stored in `readings`, a TimescaleDB hypertable partitioned by `ts` (ADR-002). MQTT QoS 1 delivers each message at least once, so the ingestor may receive the same reading twice. RF-04 requires a repeated message, identified by the same `device_id` and `seq`, to be stored only once.

Issue #9 asked for a unique index on `(device_id, seq)`. TimescaleDB does not allow it: **every primary key and unique index on a hypertable must include the partitioning column**, because uniqueness is enforced per chunk and a key without `ts` could repeat across chunks.

## Options considered

| Option | Works on a hypertable | Notes |
| --- | --- | --- |
| A: unique `(device_id, seq)` | No | Rejected by TimescaleDB |
| B: plain table instead of a hypertable | Yes | Gives up chunking, compression and retention, the reasons for ADR-002 |
| C: primary key `(device_id, ts, seq)` | Yes | Includes `ts`; the order of the columns matters, see below |

## Decision

Use **option C**: `readings` has the primary key `(device_id, ts, seq)`.

**It still satisfies RF-04.** A redelivered message is byte for byte the same message, so it repeats `ts` as well as `device_id` and `seq`, and the key rejects it. The ingestor inserts with `ON CONFLICT DO NOTHING` (Prisma `createMany({ skipDuplicates: true })`), so a duplicate is skipped instead of raising an error.

**It also handles a device reboot.** If a sensor restarts and its `seq` goes back to 0, its new readings have the same `seq` as old ones but a different `ts`. A key on `(device_id, seq)` alone would silently drop them as duplicates; this key keeps them.

**Column order.** A composite index serves queries that filter its leading columns by equality and the next one by range. With `device_id` first and `ts` second, the primary key also serves the dashboard's main query, "readings of device X between t1 and t2", so no second index is needed for it.

**No default time index.** `create_hypertable` is called with `create_default_indexes => false`, which skips the extra index on `ts DESC`:

- The primary key already serves per-device time ranges, and chunk exclusion narrows queries over all devices to the chunks in the time range.
- Every index slows down writes, and ingestion is the hot path (RNF-01).
- Prisma does not know about that index, so it would see it as drift and generate a migration dropping it.

**Column types.**

| Column | Type | Reason |
| --- | --- | --- |
| `ts` | `timestamptz(3)` | Set by the device in epoch milliseconds; no database default |
| `seq` | `integer` | Lasts about 680 years at one reading every 10 s; `bigint` would become a JavaScript `bigint` |
| measurements | `double precision` | `real` saves 4 bytes but reads `4.1` back as `4.099999904632568`; TimescaleDB compression is the better way to save space |
| `received_at` | `timestamptz(3)`, default `now()` | Time the ingestor stored the reading; `received_at - ts` measures latency and detects devices with a wrong clock |

## Consequences

**Positive**

- Duplicate deliveries are rejected by the database itself, whatever the number of ingestor instances.
- One index serves both deduplication and per-device time queries.

**Negative**

- A duplicate is only detected if the device repeats the same `ts`. A device that rebuilt a message with a new `ts` for the same `seq` would store it twice. The firmware must resend the original message, not a new one.
- The acceptance criterion of issue #9 is met in spirit, not as written.
- A future query over all devices by time, without a device filter, has no dedicated index. Add one in the schema (`@@index`) if a benchmark shows the need.

## References

- [ADR-002: Time-series database](0002-time-series-database.md)
- [ADR-003: Device identity](0003-device-identity.md)
- [TimescaleDB: hypertables and unique indexes](https://docs.timescale.com/use-timescale/latest/hypertables/hypertables-and-unique-indexes/)
- [PostgreSQL: multicolumn indexes](https://www.postgresql.org/docs/current/indexes-multicolumn.html)
