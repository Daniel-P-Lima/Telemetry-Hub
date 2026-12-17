# Telemetry Hub

[![CI](https://github.com/Daniel-P-Lima/Telemetry-Hub/actions/workflows/ci.yml/badge.svg)](https://github.com/Daniel-P-Lima/Telemetry-Hub/actions/workflows/ci.yml)
![Status](https://img.shields.io/badge/status-in%20development-yellow)
![License](https://img.shields.io/badge/license-MIT-blue)

An end-to-end IoT telemetry platform:

1. ESP32 firmware written in Rust publishes sensor readings over MQTT.
2. An event-driven NestJS backend ingests the readings and stores them in TimescaleDB.
3. A Vue dashboard shows them live.

> **Status:** work in progress, built in short sprints. The pipeline runs end to end with simulated devices. The firmware and the alerts are next. See the [roadmap](#roadmap).

## The problem

A fictional supermarket chain needs to monitor the **cold rooms** in its stores: temperature, humidity and power usage. Today it only finds out a cold room got warm after the product has already spoiled.

Telemetry Hub collects a reading from every cold room every 10 seconds, stores the history, and shows at a glance which rooms are too warm or have stopped reporting. Later it will also notify the maintenance team as soon as a threshold is crossed (for example, *temperature above 8 °C for 2 minutes*).

## What works today

- **Fleet simulator:** virtual cold rooms that publish readings over MQTT. A room can have its door left open, which makes it run warm.
- **Ingestor:**
  - validates each reading and sets the invalid ones aside without stopping;
  - stores the valid ones in TimescaleDB in batches, skipping duplicates;
  - announces every new reading.
- **API:**
  - lists the cold rooms with their status;
  - serves each room's history aggregated by TimescaleDB;
  - streams new readings live over Server-Sent Events.
- **Dashboard:**
  - a heat map of the store's cold rooms, with plain-language status (too warm, no signal, cold enough);
  - the last hour of each room on a chart.

  A reading reaches the browser in under a second.
- **One command** runs everything with Docker Compose, on a laptop or on a server. CI builds the images, starts the whole stack, and passes only when live readings reach the dashboard.

## Architecture

```mermaid
flowchart LR
    SIM[Fleet simulator<br/>Node.js CLI] -->|MQTT| Broker[Mosquitto broker]
    ESP[ESP32 in Wokwi<br/>Rust + Embassy<br/><i>planned</i>] -.->|MQTT| Broker

    subgraph compose[Docker Compose]
        Broker --> ING[Ingestor<br/>NestJS]
        ING --> DB[(TimescaleDB)]
        DB -->|LISTEN/NOTIFY| API[API<br/>NestJS REST + SSE]
        API --> WEB[Caddy<br/>Vue 3 dashboard]
        PROM[Prometheus] -->|scrapes /metrics| ING
        ING -.-> ALR[Alert engine<br/><i>planned</i>]
    end

    WEB -->|HTTP + SSE| Browser
    ALR -.-> TG[Telegram / email]
```

- **Event-driven:** the MQTT broker decouples devices from the backend. The simulator and, later, the firmware only know the broker.
- **The ingestor is the core:** it validates payloads, deduplicates by `(device_id, ts, seq)`, and writes in batches of up to 500 readings or 500 ms.
- **Real time without extra infrastructure:** after each batch the ingestor fires a PostgreSQL `NOTIFY`. The API listens on one connection and forwards each reading to every open dashboard over SSE ([ADR-005](docs/adr/0005-live-readings-over-sse.md)).
- **One origin for the browser:** Caddy serves the dashboard and forwards `/api` to the API, so there is no CORS ([ADR-006](docs/adr/0006-single-host-compose-with-caddy.md)).
- **No physical hardware:** devices will run in the [Wokwi](https://wokwi.com) simulator, and a fleet simulator generates virtual cold rooms for demos and load testing.

Design decisions are documented as ADRs in [`docs/adr/`](docs/adr/).

## Tech stack

| Layer | Technology |
| --- | --- |
| Firmware (planned) | Rust, `esp-hal`, Embassy, simulated in Wokwi |
| Messaging | Eclipse Mosquitto (MQTT) |
| Backend | Node.js 22, TypeScript, NestJS, Prisma, Vitest |
| Database | TimescaleDB (PostgreSQL 18) |
| Frontend | Vue 3, TypeScript, Vite, ECharts, served by Caddy |
| Infra | Docker Compose, GitHub Actions, GitHub Container Registry, AWS EC2, Prometheus |

## Repository layout

```
telemetry-hub/
├── firmware/            # ESP32 firmware (Rust + Embassy), planned
├── services/
│   ├── ingestor/        # NestJS MQTT consumer: validates, stores, notifies
│   ├── api/             # NestJS REST API and live SSE stream
│   └── simulator/       # Node.js fleet simulator CLI
├── packages/
│   ├── shared/          # telemetry payload type and validation DTO
│   └── db/              # Prisma schema, migrations, client and demo seed
├── web/                 # Vue 3 dashboard and its Caddy configuration
├── deploy/
│   ├── docker-compose.yml   # the whole pipeline
│   ├── mosquitto/, prometheus/
│   └── aws/             # deploying the demo to an EC2 instance
├── docs/
│   ├── adr/             # architecture decision records
│   ├── requirements/    # functional and non-functional requirements
│   ├── retros/          # sprint retrospectives
│   └── local-development.md
└── .github/workflows/   # CI, and publishing the images to ghcr.io
```

Each folder has a README with the details.

## Getting started

**Requirements:** Docker with Compose, Node.js 22+ to develop the services, and later Rust with the Wokwi VS Code extension for the firmware.

```bash
cp deploy/.env.example deploy/.env    # then fill in the passwords
docker compose -f deploy/docker-compose.yml up -d --build
```

Open `http://localhost`: twenty simulated cold rooms report every 10 seconds, and two of them run warm. [deploy/README.md](deploy/README.md) describes each container.

- [docs/local-development.md](docs/local-development.md) explains how to:
  - run one service on the host, with hot reload;
  - find where a reading stops when nothing shows up;
  - run the automated tests of each part.
- [deploy/aws/README.md](deploy/aws/README.md) deploys the demo to an EC2 instance, with images built by CI.

## Requirements and targets

The full lists are in [`docs/requirements/`](docs/requirements/). Key functional requirements:

| ID | Requirement | Status |
| --- | --- | --- |
| FR-01 | Devices publish readings over MQTT every 10 s | ✅ Simulator. The firmware is planned |
| FR-02 | Devices buffer readings while offline and resend them in order | Planned |
| FR-03 | Invalid payloads are set aside without stopping ingestion | ✅ |
| FR-04 | Ingestion is idempotent | ✅ |
| FR-05 | History can be queried by device and period with aggregates | ✅ |
| FR-06 | The dashboard updates within 2 s of a reading being published | ✅ 0.8 s at p99 |
| FR-08 | A device silent for more than 60 s shows as offline | ✅ |
| FR-09 | Configurable alert rules with notifications | Planned |
| FR-11 | Fleet simulator | ✅ |

Non-functional targets:

| Metric | Target | Measured |
| --- | --- | --- |
| Ingestion throughput (single machine) | 5,000 msg/s | _TBD_ |
| Latency from publish to storage, p99 (NFR-02) | < 500 ms | _TBD_. From publish to the browser: 0.8 s with 5 devices, most of it the batch wait |
| Backend test coverage (NFR-06) | ≥ 70% | _TBD_ |
| Whole environment from a clean machine (NFR-07) | `docker compose up` | ✅ Checked in CI on every pull request |

## Roadmap

- [x] **Sprint 0 — Foundation:** monorepo, Docker Compose, NestJS skeleton, CI
- [x] **Sprint 1 — First reading:** shared payload contract, MQTT ingestion, validation and rejection, ingestor metrics
- [ ] **Sprint 2 — AWS demo:**
  - storing readings, the query API, live updates over SSE, the Vue dashboard and the fleet simulator;
  - the whole pipeline in Docker Compose, with images published by CI;
  - deploy to AWS. Only the deploy on the instance is left.
- [ ] **Next, in an order to be decided at planning:**
  - **Virtual devices:** Rust firmware in Wokwi, firmware tests in CI
  - **Reliability:** offline buffering on the device, backpressure, chaos test
  - **Alerts and security:** rules engine, notifications, JWT, MQTT over TLS
  - **Scale and showcase:** dashboards, tracing, load test, v1.0 release

## How this project is run

Telemetry Hub is built as if it were a team product:

- **Scrum** in short sprints, each with a GitHub milestone
- **User stories** as issues, each linked to a requirement ID
- **One short branch per issue**, merged into `main` through a pull request gated by CI. `main` is always deployable.
- **Conventional Commits**
- **ADRs** for every significant decision
- **Retrospectives** recorded in [`docs/retros/`](docs/retros/)

## License

[MIT](LICENSE)
