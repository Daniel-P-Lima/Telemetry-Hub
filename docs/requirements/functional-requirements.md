# Functional requirements

| ID | Requirement | Acceptance criteria | Priority |
| --- | --- | --- | --- |
| FR-01 | Device publishes readings (temperature, humidity, power) over MQTT | A reading reaches the broker every 10 s as versioned JSON with `device_id`, `ts` and `seq` | Must |
| FR-02 | Device buffers readings while offline | When Wi-Fi drops for 5 min, no reading is lost and all arrive in order on reconnect | Must |
| FR-03 | Ingestion validates and sets aside invalid payloads | A malformed payload goes to a rejected queue and emits a metric without crashing the service | Must |
| FR-04 | Ingestion is idempotent | A repeated message (same `device_id` + `seq`) is stored only once | Must |
| FR-05 | Query history by device and period | `GET /devices/{id}/readings?from&to&bucket=1m` returns aggregates (avg, min, max) | Must |
| FR-06 | Dashboard shows readings in real time | A new reading appears on the chart within 2 s of being published | Must |
| FR-07 | Device registration with per-device credentials | Each device has its own MQTT username/password or certificate; a revoked device can no longer publish | Should |
| FR-08 | Online/offline status per device | A device with no message for more than 60 s shows as offline | Should |
| FR-09 | Configurable alert rules | E.g. "temperature > 8 °C for 2 min" sends a notification (Telegram or email) and does not repeat while the condition lasts | Should |
| FR-10 | Dashboard authentication | JWT login; API routes require a token | Should |
| FR-11 | Fleet simulator | CLI that starts N virtual devices at a configurable rate | Must |
| FR-12 | CSV export | Download of the filtered period | Could |