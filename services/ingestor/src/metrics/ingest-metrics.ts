import { Injectable } from '@nestjs/common';
import { collectDefaultMetrics, Counter, Registry } from 'prom-client';
import type { RejectionReason } from '../readings/validate-reading.js';

/**
 * Prometheus metrics for the ingestor.
 *
 * Each instance owns its own {@link Registry} instead of using prom-client's
 * global one. Nest creates a single instance, so the app is unaffected, and
 * tests can create as many instances as they like without hitting
 * "A metric with the name ... has already been registered".
 *
 * The registry stays private: callers record events through methods such as
 * {@link incrementRejected} and read the exposition text through
 * {@link metrics} and {@link contentType}, without depending on prom-client.
 */
@Injectable()
export class IngestMetrics {
  /** Holds every ingestor metric, including the default process metrics. */
  private readonly registry = new Registry();

  private readonly rejectedTotal = new Counter({
    name: 'ingest_rejected_total',
    help: 'Readings rejected by validation and sent to telemetry/rejected.',
    labelNames: ['reason'] as const,
    registers: [this.registry],
  });

  constructor() {
    // CPU, memory, event-loop lag, GC and handles (NFR-04). Without
    // `register`, they would go to the global registry, which /metrics does
    // not serve. Field initializers run first, so the registry already exists.
    collectDefaultMetrics({ register: this.registry });
  }

  /** Increments `ingest_rejected_total` for the given reason. */
  incrementRejected(reason: RejectionReason): void {
    this.rejectedTotal.inc({ reason });
  }

  /** Every metric in the Prometheus text format, as served by `GET /metrics`. */
  async metrics(): Promise<string> {
    return this.registry.metrics();
  }

  /** Content type of {@link metrics}, for the HTTP response header. */
  get contentType(): string {
    return this.registry.contentType;
  }
}
