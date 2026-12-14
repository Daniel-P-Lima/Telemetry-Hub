# ADR-003: Device identity

- **Date:** 2026-12-14
- **Related requirements:** RF-01, RF-04, RNF-01

## Context

Every cold room has exactly one sensor, and each reading the sensor publishes carries a `device_id` chosen on the device, for example `"dev1"` (RF-01). The ingestor stores each reading and must link it to the device that sent it, at up to 5,000 messages per second (RNF-01).

Two questions follow:

1. Does the data model need a separate cold room entity, or is the device the cold room?
2. Which key do `devices` and `readings` use: an internal id, or the `device_id` the sensor sends?

## Options considered

With one sensor per cold room, a separate `ColdRoom` model would always be in a one-to-one relation with `Device` and add nothing, so **`Device` represents the cold room**. Its `name` is the cold room's name, for example *Cold room 2 – Dairy*.

For the key:

| Criterion | A: internal UUID, plus a unique column for the sensor's id | B: the sensor's `device_id` is the primary key |
| --- | --- | --- |
| Ingestion cost | One lookup per reading (`device_id` → UUID), or a cache to keep in sync | None: the reading already carries the key |
| Storage in `readings` | 16-byte UUID per row | A string per row, repeated across millions of rows |
| Replacing a cold room's sensor | Update the sensor id; the history stays on the same device | The new sensor is a new device; the history is split between the two ids |
| Reading from an unregistered device | The lookup finds nothing; the ingestor decides | The foreign key rejects the insert |

## Decision

Use **option B**: `devices.id` is the `device_id` the sensor sends, and `readings` references it directly.

Ingestion is the hot path of the system. Option B needs no lookup or cache per message, which keeps the ingestor simple and fast for RNF-01. Replacing a sensor is a rare maintenance event, so its cost is acceptable.

## Consequences

**Positive**

- The ingestor writes each reading without querying `devices` first.
- The id seen in MQTT topics, logs and the database is the same everywhere, which makes debugging easier.

**Negative**

- A cold room whose sensor is replaced continues under a new device id. Its history is split between the old and the new device.
- Each reading stores the device id as a string instead of a fixed-size UUID.
- A reading from an unregistered device fails on the foreign key, so devices must be registered before they publish.

**Mitigations**

- Limit the length of the device id, in both the database column and the payload DTO, so a faulty sensor cannot store an arbitrarily long key in every reading.
- The ingestor treats a foreign key violation as an invalid reading and republishes it to `telemetry/rejected` (RF-03) instead of failing.
- If moving history between sensors becomes a real need, add a column on `devices` that links a replaced device to its successor.

## References

- [ADR-002: Time-series database](0002-time-series-database.md)
- [Prisma: one-to-many relations](https://www.prisma.io/docs/orm/prisma-schema/data-model/relations/one-to-many-relations)
