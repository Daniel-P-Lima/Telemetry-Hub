# Non-functional requirements

| ID | Requirement | Measurable target |
| --- | --- | --- |
| NFR-01 | Ingestion throughput | Sustain 5,000 messages/s on a single machine (a laptop or a small VPS) |
| NFR-02 | End-to-end latency | p99 under 500 ms from publish to storage |
| NFR-03 | Availability | Restarting any container loses no acknowledged message |
| NFR-04 | Observability | Metrics (Prometheus), structured JSON logs and tracing in every service |
| NFR-05 | Security | MQTT over TLS, secrets kept out of the repository, dependencies audited in CI |
| NFR-06 | Quality | At least 70% backend test coverage; lint and tests block the merge |
| NFR-07 | Reproducibility | `docker compose up` starts the whole environment on a clean machine |
| NFR-08 | Documentation | README with diagram, ADRs and benchmark results |

The NFR-01 and NFR-02 targets are starting points. Adjust them after the first benchmark and record the change in an ADR, which is exactly what a team would do.