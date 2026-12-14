import type { Response } from 'express';
import { MetricsController } from './metrics.controller.js';
import { IngestMetrics } from './ingest-metrics.js';

const METRICS_TEXT = '# fake metrics\nfake_total 1\n';
const CONTENT_TYPE = 'text/plain; fake';

// Builds a fresh set of mocks. Called in beforeEach so that call counts
// recorded by vi.fn() never leak from one test into the next.
function createMocks() {
  return {
    metrics: {
      metrics: vi.fn().mockResolvedValue(METRICS_TEXT),
      // A getter on the real class; a plain property reads the same way.
      contentType: CONTENT_TYPE,
    } satisfies Partial<IngestMetrics>,
    res: {
      setHeader: vi.fn(),
    } satisfies Partial<Response>,
  };
}

describe('MetricsController', () => {
  let mocks: ReturnType<typeof createMocks>;
  let controller: MetricsController;

  beforeEach(() => {
    mocks = createMocks();
    controller = new MetricsController(
      mocks.metrics as unknown as IngestMetrics,
    );
  });

  function getMetrics() {
    return controller.getMetrics(mocks.res as unknown as Response);
  }

  it('returns the metrics text', async () => {
    expect(await getMetrics()).toBe(METRICS_TEXT);
  });

  it('sets the Prometheus content type', async () => {
    await getMetrics();

    expect(mocks.res.setHeader).toHaveBeenCalledWith(
      'Content-Type',
      CONTENT_TYPE,
    );
  });

  it('reads fresh metrics on every request', async () => {
    await getMetrics();
    await getMetrics();

    expect(mocks.metrics.metrics).toHaveBeenCalledTimes(2);
  });
});
