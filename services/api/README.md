# API

NestJS REST + WebSocket API. Serves reading history and aggregates by device and period, and forwards live readings (via PostgreSQL `LISTEN/NOTIFY`) to the dashboard.

> Planned for Sprint 3.

## Running

From the repository root:

```bash
npm install
npm run start:dev -w @telemetry-hub/api
```

The API listens on `PORT` (3000 by default).

## Scripts

| Script | What it does |
| --- | --- |
| `start:dev` | Starts the API and restarts it on changes |
| `build` | Compiles to `dist/` |
| `lint` | Runs oxlint |
| `typecheck` | Type-checks without emitting files |
| `test` | Runs the unit tests |
| `test:cov` | Runs the unit tests with coverage |
| `test:e2e` | Runs the end-to-end tests |

Run any of them with `npm run <script> -w @telemetry-hub/api`.
