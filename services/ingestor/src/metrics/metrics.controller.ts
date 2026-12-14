import { Controller, Get, Res } from '@nestjs/common';
import type { Response } from 'express';
import { IngestMetrics } from './ingest-metrics.js';

/** Serves the ingestor's metrics for Prometheus to scrape (NFR-04). */
@Controller('metrics')
export class MetricsController {
  constructor(private readonly metrics: IngestMetrics) {}

  /**
   * `GET /metrics`: every metric in the Prometheus text format.
   *
   * `passthrough: true` lets the method set the header on the Express
   * response and still return the body, leaving the rest to Nest.
   */
  @Get()
  async getMetrics(@Res({ passthrough: true }) res: Response): Promise<string> {
    res.setHeader('Content-Type', this.metrics.contentType);
    return this.metrics.metrics();
  }
}
