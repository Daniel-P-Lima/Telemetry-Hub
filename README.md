# Telemetry Hub

[![CI](https://github.com/Daniel-P-Lima/Telemetry-Hub/actions/workflows/ci.yml/badge.svg)](https://github.com/Daniel-P-Lima/Telemetry-Hub/actions/workflows/ci.yml)
![Status](https://img.shields.io/badge/status-in%20development-yellow)
![License](https://img.shields.io/badge/license-MIT-blue)

An end-to-end IoT telemetry platform: ESP32 firmware written in Rust publishes sensor readings over MQTT, an event-driven NestJS backend ingests and stores them in TimescaleDB, and a Vue dashboard shows them live with alerts.

> **Status:** work in progress. Built in two-week sprints. See the [roadmap](#roadmap) for what is done and what is next.

## The problem

A fictional supermarket chain needs to monitor the **cold rooms** in its stores: temperature, humidity and power usage. Today it only finds out a cold room got warm after the product has already spoiled.

Telemetry Hub collects a reading from every cold room every 10 seconds, stores the history, and notifies the maintenance team as soon as a threshold is crossed (for example, *temperature above 8 °C for 2 minutes*).

## Architecture

```mermaid
flowchart LR
    ESP[ESP32 in Wokwi<br/>Rust + Embassy] -->|MQTT| Broker[Mosquitto broker]
    SIM[Fleet simulator<br/>Node.js CLI] -->|MQTT| Broker

    subgraph compose[Docker Compose]
        Broker --> ING[Ingestor<br/>NestJS]
        ING --> DB[(TimescaleDB)]
        ING --> ALR[Alert engine]
        DB -->|LISTEN/NOTIFY| API[API<br/>NestJS REST + WebSocket]
    end

    ALR --> TG[Telegram / email]
    API -->|REST + WS| WEB[Vue 3 dashboard]
```

- **Event-driven:** the MQTT broker decouples devices from the backend.
- **The ingestor is the core:** it validates payloads, deduplicates by `device_id + seq`, and writes in batches.
- **Real time without extra infrastructure:** the ingestor writes and fires a PostgreSQL `NOTIFY`; the API forwards it to the dashboard over WebSocket.
- **No physical hardware:** devices run in the [Wokwi](https://wokwi.com) simulator, and a fleet simulator generates thousands of virtual cold rooms for load testing.

Design decisions are documented as ADRs in [`docs/adr/`](docs/adr/).

## Tech stack

| Layer | Technology |
| --- | --- |
| Firmware | Rust, `esp-hal`, Embassy (simulated in Wokwi) |
| Messaging | Eclipse Mosquitto (MQTT) |
| Backend | Node.js, TypeScript, NestJS, Prisma, Jest |
| Database | TimescaleDB (PostgreSQL) |
| Frontend | Vue 3, TypeScript, Vite, ECharts |
| Infra | Docker Compose, GitHub Actions, Prometheus, Grafana, OpenTelemetry |

## Repository layout

```
telemetry-hub/
├── firmware/          # ESP32 firmware (Rust + Embassy) and Wokwi circuit
├── services/
│   ├── ingestor/      # NestJS MQTT consumer
│   ├── api/           # NestJS REST + WebSocket API
│   └── simulator/     # Node.js fleet simulator CLI
├── packages/shared/   # payload types and DTOs shared across services
├── web/               # Vue 3 dashboard
├── deploy/            # docker-compose, Mosquitto and Grafana config
├── docs/
│   ├── adr/           # architecture decision records
│   └── retros/        # sprint retrospectives
└── .github/           # CI workflows and issue templates
```

## Getting started

**Requirements:** Docker with Compose, Node.js 22+, and (for the firmware) Rust plus the Wokwi VS Code extension.

```bash
cp deploy/.env.example deploy/.env    # then fill in the passwords
docker compose -f deploy/docker-compose.yml up -d --build
```

Open `http://localhost`: twenty simulated cold rooms report every 10 seconds, and two of them run warm. [deploy/README.md](deploy/README.md) describes each container.

[docs/local-development.md](docs/local-development.md) explains how to:

- run one service on the host, with hot reload;
- find where a reading stops when nothing shows up;
- run the automated tests of each part.

## Requirements and targets

Key functional requirements:

- **FR-01:** devices publish readings over MQTT every 10 s
- **FR-02:** devices buffer readings while offline and resend them in order
- **FR-03:** invalid payloads are set aside without stopping ingestion
- **FR-04:** ingestion is idempotent
- **FR-05:** history can be queried by device and period with aggregates
- **FR-06:** the dashboard updates within 2 s of a reading being published
- **FR-09:** configurable alert rules with notifications

Non-functional targets, to be validated in Sprint 7:

| Metric | Target | Measured |
| --- | --- | --- |
| Ingestion throughput (single machine) | 5,000 msg/s | _TBD_ |
| End-to-end latency, p99 | < 500 ms | _TBD_ |
| Backend test coverage | ≥ 70% | _TBD_ |

## Roadmap

- [ ] **Sprint 0 — Foundation:** monorepo, Docker Compose, NestJS skeleton, CI
- [ ] **Sprint 1 — First reading:** MQTT ingestion, validation, storage, simulator
- [ ] **Sprint 2 — Virtual devices:** Rust firmware in Wokwi, firmware tests in CI
- [ ] **Sprint 3 — Query API:** REST API, continuous aggregates, idempotency
- [ ] **Sprint 4 — Live dashboard:** Vue app, WebSocket updates, device status
- [ ] **Sprint 5 — Reliability:** offline buffering, backpressure, chaos test
- [ ] **Sprint 6 — Alerts and security:** rules engine, notifications, JWT, TLS
- [ ] **Sprint 7 — Scale and showcase:** observability, load test, v1.0 release

## How this project is run

Telemetry Hub is built as if it were a team product:

- **Scrum** in two-week sprints, tracked on a GitHub Projects board
- **User stories** as issues, each linked to a requirement ID
- **Conventional Commits** and pull requests gated by CI
- **ADRs** for every significant decision
- **Retrospectives** recorded in [`docs/retros/`](docs/retros/)

## License

[MIT](LICENSE)
