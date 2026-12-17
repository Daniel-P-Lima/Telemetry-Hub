# Firmware

ESP32 firmware written in Rust with `esp-hal` and Embassy, simulated in [Wokwi](https://wokwi.com). It will read temperature, humidity and power usage and publish them over MQTT every 10 s (FR-01), buffering readings while offline (FR-02). [ADR-001](../docs/adr/0001-firmware-language-and-framework.md) explains the choice of Rust and Embassy.

> **Not started yet.** It is planned for an upcoming sprint (see the [roadmap](../README.md#roadmap)). Until then, the fleet simulator in [`services/simulator`](../services/simulator/README.md) publishes the same payload, so the rest of the pipeline does not wait for it.

The firmware must publish the payload defined in [`packages/shared`](../packages/shared/README.md) to `telemetry/<device_id>/readings`, with a `device_id` registered in the database (see [ADR-003](../docs/adr/0003-device-identity.md)). Otherwise the ingestor rejects the readings.
