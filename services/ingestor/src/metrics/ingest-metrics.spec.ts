import { IngestMetrics } from './ingest-metrics.js';

async function rejectedCount(metrics: IngestMetrics, reason: string) {
  const metric = metrics.registry.getSingleMetric('ingest_rejected_total');
  const { values } = await metric!.get();
  return values.find((v) => v.labels.reason === reason)?.value ?? 0;
}

describe('IngestMetrics', () => {
  it('counts rejections per reason', async () => {
    const metrics = new IngestMetrics();

    metrics.incrementRejected('validation_failed');
    metrics.incrementRejected('validation_failed');
    metrics.incrementRejected('not_an_object');

    expect(await rejectedCount(metrics, 'validation_failed')).toBe(2);
    expect(await rejectedCount(metrics, 'not_an_object')).toBe(1);
  });

  it('keeps each instance isolated (no shared global registry)', async () => {
    const first = new IngestMetrics();
    const second = new IngestMetrics();

    first.incrementRejected('validation_failed');

    expect(await rejectedCount(second, 'validation_failed')).toBe(0);
  });
});
