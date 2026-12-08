# Sprint 00 — Retrospective

> **Period:** 2026-12-03 → 2026-12-08
> **Goal:** Lay the project foundation: repository structure, local infrastructure, first backend service, CI and initial architecture decisions.

## Summary

All 5 planned issues were closed (tracked in the GitHub Project).

| #  | Issue                                                 | Status |
|----|-------------------------------------------------------|--------|
| #1 | Set up monorepo structure                             | ✅ Done |
| #2 | Run broker and database with Docker Compose           | ✅ Done |
| #3 | Create NestJS service skeleton with health endpoint   | ✅ Done |
| #4 | Add CI pipeline with lint, test and build             | ✅ Done |
| #5 | Record ADR-001 and ADR-002 in the repository          | ✅ Done |

## What went well 👍

- Monorepo structure, Docker Compose with TimescaleDB and Mosquitto, and the NestJS service were delivered and merged.
- The `/health` endpoint is covered by an e2e test.
- The first architecture decisions are written down in [ADR-0001](../adr/0001-firmware-language-and-framework.md) and [ADR-0002](../adr/0002-time-series-database.md).

## What didn't go well 👎

- **GitHub Projects automation:** Linking PRs so that merging them closes their issues automatically didn't work as expected.
- **Docker setup:** Getting the `docker-compose.yml` and the `Dockerfile` to run the whole application took longer than expected.

## What I learned 📚

- NestJS project structure: modules, controllers and providers.

## Decisions 🧭

- **No separate service for health checks.** The health check lives in the NestJS app's own `/health` route. A dedicated service would add complexity the project doesn't need yet.

## Action items for next sprint 🎯

- [x] Use closing keywords in the PR description (`Closes #N`) and check that the project's *Item closed → Done* workflow is enabled.
- [x] Document how to start the stack (`docker compose up`) and the required environment variables in the README.
