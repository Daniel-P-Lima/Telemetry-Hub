# Sprint 02 — Retrospective

> **Period:** 2026-12-16 → 2026-12-23 (written on 2026-12-17)
> **Goal:** An end-to-end visual demo running on AWS: simulator → MQTT → ingestor → TimescaleDB → API → Vue dashboard.

## Summary

Five of six stories were merged, all on 2026-12-16. All the code for the sixth is on `main`; only the deploy on the EC2 instance is left.

| #   | Issue                                                    | PR  | Status         |
|-----|----------------------------------------------------------|-----|----------------|
| #22 | Store valid readings in TimescaleDB from the ingestor    | #28 | ✅ Done        |
| #23 | List devices and query aggregated reading history        | #29 | ✅ Done        |
| #24 | Stream live readings to the browser over SSE             | #30 | ✅ Done        |
| #25 | Vue dashboard with live cold-room readings               | #31 | ✅ Done        |
| #26 | Run the whole pipeline with Docker Compose               | #32 | ✅ Done        |
| #27 | Deploy the demo to AWS                                   | #33 | 🔄 Deploy left |

**To pick up the pace for the deadline, Claude wrote this sprint's code.** It explained each change, and I reviewed and merged it. That traded hands-on practice for speed. From the next sprint on, I write the code again and Claude reviews and explains.

## What went well 👍

- **The whole pipeline works and is measured.** A reading published by the simulator reaches the browser in 0.3 s at p50 and 0.8 s at p99. FR-06 asks for 2 s.
- **One command runs the demo.** `docker compose up -d --build` starts eight services from a clean machine, with `deploy/.env` as the only setup. From scratch, with the images already built, it is ready in about 15 seconds.
- **CI runs the demo, not only the tests.** The new `compose` job builds every image, starts the stack, and passes only when all 20 rooms are online and a live reading arrives through Caddy. Every PR checks that the demo still works.
- **Manual testing in a real browser found real bugs** that the unit tests missed:
  - the chart's red band covered safe temperatures;
  - the "Live" status stayed on after the API was stopped;
  - the chart froze after the pointer crossed a gap in the line.

  Each fix came with a test.
- **Prototypes before the redesign.** The first dashboard was hard to read. Three HTML prototypes made the choice concrete before any Vue code changed. The heat map (C), with icons and plain-language status, was chosen.
- **Containers exposed hidden problems.** The ingestor imported packages it did not declare. An incremental `tsc` emitted no JavaScript in the image. The API's old Dockerfile no longer built. These failed early, in an image, instead of on the server.
- **Small images, built where there is memory.** The API image went from 809 MB to 425 MB and the migrate image from 1.85 GB to 668 MB. GitHub Actions builds and publishes them to ghcr.io, so the t3.micro only pulls.

## What didn't go well 👎

- **The deploy is blocked by access, not code.** I could not configure AWS from work, so #27 is still open with six days left.
- **Docker Hub failed CI for about 40 minutes.** Anonymous pulls from GitHub's runners failed with `failed to fetch oauth token`. Even the Node job failed, though nothing in it had changed. A Docker Hub login step was added, but the secrets were created with the wrong names, so the login is still skipped.
- **The same missing-dependency bug as Sprint 01.** Sprint 01 learned that npm hoisting hides undeclared imports, and it happened again: the ingestor used `@nestjs/observe`, `rxjs` and `reflect-metadata` from other workspaces. Only the production image caught it. Writing the lesson down was not enough; it needs a check.
- **The ECharts callbacks had no tests.** The tooltip formatter called `.toFixed` on the `null` that marks a gap. The exception happened inside ECharts' render, and it left the chart unable to update for any room.
- **There was no guide to run everything.** With the API, the dashboard and the ingestor running, every room showed "No signal", because the simulator was not started. Six READMEs each covered one part. `docs/local-development.md` now puts them in order.
- **Two files still fail Prettier** (`reading-writer.ts` and `packages/db/src/index.ts`, line endings). CI does not check them, so the debt stays invisible.

## What I learned 📚

- **Live data:**
  - SSE fits one-way server push. It is plain HTTP, and `EventSource` reconnects by itself.
  - PostgreSQL `NOTIFY` keeps nothing: what a listener misses is gone. After a reconnect, the client reloads from the database (ADR-005).
  - A connection can be *half-open*: the server is gone, but the client sees nothing. A watchdog that expects a ping every 15 s detects it.
- **TimescaleDB:** `time_bucket` aggregates readings into intervals. `LEFT JOIN LATERAL` gets the latest reading of each device in a single query.
- **ECharts:**
  - In `markArea`, `yAxis: 'max'` means the largest data value, not the top of the axis.
  - An exception inside a callback breaks the chart until reload.
  - Type values from a library or the network as `unknown`, not as the type you hope for.
- **Docker in an npm workspaces monorepo:**
  - `npm ci --omit=dev -w <service>` still installs every workspace's dev dependencies.
  - Optional peer dependencies bring in packages nobody asked for.
  - A package with a version conflict is installed in a nested `node_modules`, which the image must also copy.
  - A `.tsbuildinfo` copied into the image makes `tsc` skip emitting.
- **Compose:**
  - `depends_on` with `service_healthy` and `service_completed_successfully` orders the start.
  - A one-shot service runs the migrations.
  - Ports published on `127.0.0.1` reach only the same machine.
- **Caddy:** `handle_path` strips the `/api` prefix, and SSE streams pass without buffering. A domain in `SITE_ADDRESS` turns on HTTPS by itself.
- **GitHub Actions:**
  - `services:` containers are pulled before the first step, so before any login.
  - Secrets cannot be read in `if:`.
  - Steps run bash with `pipefail`, so a stream cut off by `grep -m1` fails the step unless it is guarded.
- **AWS:** a t3 instance is *burstable*. A long build uses up its CPU credits and leaves it slow. The server should run images, not build them.

## Decisions 🧭

- **SSE, not WebSocket, for live readings** ([ADR-005](../adr/0005-live-readings-over-sse.md)).
- **One Compose stack behind Caddy** for the laptop, CI and the server ([ADR-006](../adr/0006-single-host-compose-with-caddy.md)).
- **Images are built in CI and published to ghcr.io.** The server only pulls them (`deploy.sh` uses `--no-build`).
- **Migrations run in a one-shot container.** It is the same everywhere and needs no Node.js on the host. A deploy script can still call it explicitly: `docker compose run --rm migrate`.
- **Plain HTTP on the instance's IP for the demo.** HTTPS needs only a domain, later.
- **The deploy is manual for now.** Automating it needs a way in that keeps port 22 closed, such as AWS Systems Manager. That is a story of its own.
- **Short branches, one per issue, from `main`.** No long-lived sprint branch: the server deploys `main`, so `main` must always be green.

## Sprint 01 action items

| Item | Result |
|------|--------|
| Open the issue for the ingestor's `/metrics` endpoint | ✅ #17, merged in PR #20 |
| Boot the ingestor's `AppModule` in CI | 🟡 Partly: the `compose` job now starts the real ingestor, so a dependency-injection error fails CI. There is still no e2e test of its own |
| "Port already in use" troubleshooting in `deploy/README.md` | ✅ "A client connects but talks to the wrong server" |
| Log the MQTT connection status in the ingestor | ❌ Not done, carried over |
| Lockfile merge conflicts: take `main`'s, then `npm install` | ✅ No conflict this sprint |

## Action items for next sprint 🎯

- [ ] Deploy to the EC2 instance following [deploy/aws/README.md](../../deploy/aws/README.md) and close #27 by 2026-12-23. If it slips, move #27 to the next sprint and note why.
- [ ] Recreate the Docker Hub secrets as `DOCKERHUB_USERNAME` and `DOCKERHUB_TOKEN`, delete `THECOOLERDANIEL`, and check that the "Log in to Docker Hub" step runs.
- [ ] Add a check for imports that a workspace does not declare (for example the `import/no-extraneous-dependencies` lint rule, or `knip`), so the hoisting bug fails CI instead of the image.
- [ ] Format the two files that fail Prettier, and make CI check formatting for the whole repository.
- [ ] Log the MQTT connection status in the ingestor (carried over from Sprint 01).
- [ ] Update the roadmap in the README: Sprint 2 became the AWS demo, so the firmware sprint moves.
- [ ] Back to writing the code myself. Read this sprint's code with the ADRs and READMEs, and ask about whatever is unclear.
- [ ] Later: open a story for automatic deploys after a merge, through AWS Systems Manager.
