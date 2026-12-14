import { IngestMetrics } from './ingest-metrics.js';

describe('IngestMetrics', () => {
  it('counts rejections per reason', async () => {
    const metrics = new IngestMetrics();

    metrics.incrementRejected('validation_failed');
    metrics.incrementRejected('validation_failed');
    metrics.incrementRejected('not_an_object');

    const text = await metrics.metrics();
    expect(text).toContain(
      'ingest_rejected_total{reason="validation_failed"} 2',
    );
    expect(text).toContain('ingest_rejected_total{reason="not_an_object"} 1');
  });

  it('keeps each instance isolated (no shared global registry)', async () => {
    const first = new IngestMetrics();
    const second = new IngestMetrics();

    first.incrementRejected('validation_failed');

    // A labelled counter that was never incremented has no sample line at all.
    expect(await second.metrics()).not.toContain('ingest_rejected_total{');
  });

  it('includes the default process metrics (NFR-04)', async () => {
    const text = await new IngestMetrics().metrics();

    expect(text).toContain('process_cpu_user_seconds_total');
    expect(text).toContain('nodejs_eventloop_lag_seconds');
    expect(text).toContain('nodejs_heap_size_used_bytes');
  });

  it('exposes the Prometheus text content type', () => {
    expect(new IngestMetrics().contentType).toContain('text/plain');
  });
});
