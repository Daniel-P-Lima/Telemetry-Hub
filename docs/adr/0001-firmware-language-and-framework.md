# ADR-001: Firmware language and framework

- **Date:** 2026-12-03
- **Related requirements:** RF-01, RF-02

## Context

The firmware runs on an ESP32 simulated in Wokwi. It must read a DHT22 sensor, connect to Wi-Fi, publish readings over MQTT, and buffer readings while the network is down (RF-02).

## Options considered

| Criterion | Rust + esp-hal + Embassy | C + ESP-IDF | Arduino (C++) |
| --- | --- | --- | --- |
| Platform maturity | esp-hal 1.0 stable since Oct 2025; Wi-Fi (`esp-radio`) not yet stable | Official and mature for years; industry default | Mature, but a layer on top of ESP-IDF |
| MQTT and sensor libraries | Fewer options, some immature | Official MQTT client included | Many ready-made libraries |
| Concurrency (read sensor, publish, buffer) | Native `async/await` with Embassy, no RTOS | FreeRTOS tasks | Single loop, or FreeRTOS underneath |
| Memory safety | Enforced by the compiler | Manual | Manual |
| Portfolio and research value | High: rare in the market, aligns with Ariel OS | Medium: industry standard | Low: seen as hobbyist |
| Learning curve | High | Medium | Low |

## Decision

Use **Rust with esp-hal and Embassy**.

The firmware is the project's main differentiator. Embassy's `async` model fits RF-02 well: one task reads the sensor, another publishes, and a channel between them acts as the offline buffer. It also builds on existing Ariel OS experience.

## Consequences

**Positive**

- Memory-safe firmware.
- Readable concurrent code without an RTOS.
- Rust background.

**Negative**

- Wi-Fi depends on the `esp-radio` crate, which still requires esp-hal's `unstable` feature, so its API may change between releases.
- Fewer ready-made MQTT examples than C or Arduino.
- Sprint 2 is likely to take longer.

**Mitigations**

- Pin crate versions in `Cargo.lock`.
- Hide MQTT and sensor access behind project-owned traits.
- The fleet simulator lets backend work continue while the firmware is not ready.

## References

- [esp-hal 1.0.0 release announcement (Espressif)](https://developer.espressif.com/blog/2025/10/esp-hal-1/)
- [esp-radio README](https://docs.rs/crate/esp-radio/latest/source/README.md)
- [Wokwi in the ESP-IDF documentation](https://docs.espressif.com/projects/esp-idf/en/stable/third-party-tools/wokwi.html)