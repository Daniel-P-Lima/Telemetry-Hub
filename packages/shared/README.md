# Shared

The contract between the devices and the backend: the telemetry payload every reading follows (FR-01). The simulator publishes it, the ingestor validates it, and the firmware will publish it too. Because the contract is defined here, they all agree on it.

## What it exports

| Export | What it is | Who uses it |
| --- | --- | --- |
| `TelemetryPayloadV1` | A plain TypeScript type, with no runtime code. Import it with `import type` | The simulator, to build readings |
| `TelemetryPayload` | Every payload version the system accepts. Today, only v1 | Code that must handle any version |
| `TelemetryPayloadV1Dto` | A class with `class-validator` rules: types, ranges, `version` equal to 1 | The ingestor, to validate each reading (`validateReading`) |

A v1 reading, as published to `telemetry/<device_id>/readings`:

```json
{
  "version": 1,
  "device_id": "sim-003",
  "ts": 1765900985000,
  "seq": 42,
  "temperature_c": 9.1,
  "humidity_pct": 85,
  "power_w": 40
}
```

- `ts` is the time of the reading on the device, in Unix epoch milliseconds.
- `seq` increases by one per reading of a device. With `device_id` and `ts`, it identifies a reading, so a repeated message is stored only once (FR-04, [ADR-004](../../docs/adr/0004-readings-dedupe-key.md)).

The type is separate from the DTO so that a client can share the contract without loading the validation libraries. The simulator only needs the type, and the dashboard could use it without them.

## Changing the contract

A device in the field cannot be updated as easily as the backend, so a change that breaks old devices needs a new version:

1. Add `TelemetryPayloadV2` and its DTO next to v1.
2. Add v2 to `TelemetryPayload`.
3. Make the ingestor accept both versions.

Adding an optional field is not a breaking change. Renaming or removing a field is.

## Build

The services import the compiled package. Build it before them, and again after every change here:

```bash
npm run build -w @telemetry-hub/shared
```

| Script | Use it to |
| --- | --- |
| `build` | Compile to `dist/` |
| `typecheck` | Type check without emitting |
| `test` / `test:cov` | Run the tests |
