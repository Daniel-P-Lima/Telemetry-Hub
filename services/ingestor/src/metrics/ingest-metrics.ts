import { Injectable } from '@nestjs/common';
import { Counter, Registry } from 'prom-client';
import type { RejectionReason } from '../readings/validate-reading.js';

/**
 * Prometheus metrics for the ingestor.
 *
 * Each instance owns its own {@link Registry} instead of using prom-client's
 * global one. Nest creates a single instance, so the app is unaffected, and
 * tests can create as many instances as they like without hitting
 * "A metric with the name ... has already been registered".
 */
@Injectable()
export class IngestMetrics {
  /** Holds every ingestor metric; a future `/metrics` endpoint serves this. */
  readonly registry = new Registry();

  private readonly rejectedTotal = new Counter({
    name: 'ingest_rejected_total',
    help: 'Readings rejected by validation and sent to telemetry/rejected.',
    labelNames: ['reason'] as const,
    registers: [this.registry],
  });

  /** Increments `ingest_rejected_total` for the given reason. */
  incrementRejected(reason: RejectionReason): void {
    this.rejectedTotal.inc({ reason });
  }
}
