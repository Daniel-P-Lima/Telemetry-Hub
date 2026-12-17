# Sprint 01 — Retrospective

> **Period:** 2026-12-08 → 2026-12-14
> **Goal:** Start the ingestion epic: a shared telemetry payload contract, an ingestor that subscribes to readings over MQTT, and safe handling of invalid readings.

## Summary

| #  | Issue                                                         | Status       |
|----|---------------------------------------------------------------|--------------|
| #6 | Shared, versioned telemetry payload type and DTO              | ✅ Done      |
| #7 | Ingestor subscribes to telemetry readings over MQTT           | ✅ Done      |
| #8 | Reject invalid payloads without stopping ingestion (RF-03)    | 🔄 In review |

## What went well 👍

- **The shared DTO paid off.** `TelemetryPayloadV1Dto` from #6 was reused as-is by the ingestor in #8, so the device contract is defined in one place.
- **Tests first in #8.** The acceptance criteria were written as tests before the implementation: 10 invalid formats in a table-driven `it.each`, plus a valid case that must *not* be rejected. They went from red to green one step at a time.
- **The rejection path is verified end to end.** Invalid readings were published to the real Mosquitto broker and arrived on `telemetry/rejected` with the original topic, reason, failed fields and raw payload, while the ingestor kept running.

## What didn't go well 👎

- **Two MQTT brokers on the same port.** The ingestor connected but never received any readings. A native Windows Mosquitto service was bound to `127.0.0.1:1883`, so the ingestor (using `localhost`) subscribed to that broker, while the published readings reached the Docker broker. Restarting the ingestor, and suspecting IPv6, cost time before the real cause was found by checking which process owned the port.
- **The lockfile broke CI after a merge.** The `package-lock.json` regenerated during the merge with `main` only kept the Windows native bindings for oxlint, so `npm ci` failed on the Linux runner. It needed a follow-up fix (`7d86086`).
- **Unit tests didn't catch a wiring error.** After adding the publisher and metrics to the controller, all unit tests passed, but the app failed to start with `UnknownDependenciesException`: the new classes weren't registered as providers. Unit tests build the controller with `new`, so they never exercise Nest's injector.

## What I learned 📚

- **Debugging MQTT:** check the broker side first. A subscriber that is really connected shows up in the broker log and stays connected. When "connected" and "not receiving" contradict each other, check who owns the port (`Get-NetTCPConnection -LocalPort 1883 -State Listen`).
- **MQTT behaviour:** `+` matches exactly one topic level. Every subscriber receives its own copy of each message, so two ingestor instances process every reading twice (shared subscriptions solve this). QoS 1 means "at least once".
- **NestJS:** `@Injectable()` makes a class injectable but doesn't register it; it still has to be listed in a module's `providers`. `ClientProxy.emit()` is *hot* (it publishes without a subscriber). The default MQTT serializer wraps messages as `{ pattern, data }`.
- **Validation design:** returning a discriminated union (`{ ok: true, … } | { ok: false, … }`) instead of throwing makes the caller handle both outcomes. `typeof null` and `typeof []` are both `'object'`.
- **Metrics:** Prometheus label values must come from a small, fixed set. A label such as `device_id` would make the number of series grow without limit.
- **npm workspaces:** `workspaces` is only read from the root `package.json`. Hoisting can hide a missing dependency: the ingestor imported `class-validator` without declaring it, and it only worked because npm had placed it at the root for `shared`.

## Decisions 🧭

- **Explicit validation in the handler, not a `ValidationPipe`.** With `@EventPattern` there is no reply to send, so a pipe would need a custom exception filter to republish. A `validateReading()` function that never throws keeps the rejection path visible and easy to test.
- **`telemetry/rejected` carries plain JSON.** A custom serializer drops Nest's `{ pattern, data }` wrapper, because the topic is read by operators and generic tools, not by another Nest service.
- **One Prometheus registry per `IngestMetrics` instance**, instead of prom-client's global registry. Tests can create instances freely, and a future `/metrics` endpoint serves that registry.
- **The `/metrics` endpoint is a separate issue.** The ingestor has no HTTP server yet, so exposing metrics means turning it into a hybrid app. That is out of scope for #8.

## Action items for next sprint 🎯

- [ ] Open the issue for the ingestor's `/metrics` endpoint (NFR-04).
- [ ] Add an e2e test that boots the ingestor's `AppModule`, so dependency-injection errors fail in CI and not at startup.
- [ ] Add a "port 1883 already in use" troubleshooting section to `deploy/README.md`.
- [ ] Log the MQTT connection status in the ingestor (connected / disconnected / reconnecting), so a broker problem shows up in our own logs.
- [ ] When a merge conflicts in `package-lock.json`, take `main`'s version and run `npm install`, then check that the optional dependencies for other platforms are still there before pushing.
