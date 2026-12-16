import 'reflect-metadata';
import { MqttContext } from '@nestjs/microservices';
import { PinoLogger } from 'nestjs-pino';
import { ReadingsController } from './readings.controller.js';
import { RejectedPublisher } from '../rejection/rejected-publisher.js';
import { IngestMetrics } from '../metrics/ingest-metrics.js';
import { ReadingQueue } from './reading-queue.js';

// Builds a fresh set of mocks. Called in beforeEach so that call counts
// recorded by vi.fn() never leak from one test into the next.
function createMocks() {
  return {
    logger: {
      setContext: vi.fn(),
      info: vi.fn(),
      debug: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    } satisfies Partial<PinoLogger>,
    publisher: {
      publish: vi.fn(),
    } satisfies Partial<RejectedPublisher>,
    metrics: {
      incrementRejected: vi.fn(),
    } satisfies Partial<IngestMetrics>,
    queue: {
      enqueue: vi.fn(),
    } satisfies Partial<ReadingQueue>,
  };
}

describe('ReadingsController', () => {
  const topic = 'telemetry/dev1/readings';
  const context = new MqttContext([topic, {}]);

  const validPayload = {
    version: 1,
    device_id: 'dev1',
    ts: 1_700_000_000_000,
    seq: 3,
    temperature_c: 35.3,
    humidity_pct: 45,
    power_w: 44,
  };

  // The real payload has no device_id key at all, which is different from
  // having it set to undefined.
  const { device_id: _omitted, ...withoutDeviceId } = validPayload;

  let mocks: ReturnType<typeof createMocks>;
  let controller: ReadingsController;

  beforeEach(() => {
    mocks = createMocks();
    controller = new ReadingsController(
      mocks.logger as unknown as PinoLogger,
      mocks.publisher as unknown as RejectedPublisher,
      mocks.metrics as unknown as IngestMetrics,
      mocks.queue as unknown as ReadingQueue,
    );
  });

  it('logs the reading with topic and payload as fields', () => {
    controller.handleReading(validPayload, context);

    expect(mocks.logger.debug).toHaveBeenCalledWith(
      { data: validPayload, topic },
      'reading received',
    );
  });

  it('queues a valid reading for storage, with its topic', () => {
    controller.handleReading(validPayload, context);

    expect(mocks.queue.enqueue).toHaveBeenCalledOnce();
    expect(mocks.queue.enqueue).toHaveBeenCalledWith({
      reading: expect.objectContaining(validPayload),
      topic,
    });
  });

  it('does not reject a valid reading', () => {
    controller.handleReading(validPayload, context);

    expect(mocks.publisher.publish).not.toHaveBeenCalled();
    expect(mocks.metrics.incrementRejected).not.toHaveBeenCalled();
  });

  it.each([
    // Missing or bad identity
    ['without device_id', withoutDeviceId],
    ['with an empty device_id', { ...validPayload, device_id: '' }],
    ['with a numeric device_id', { ...validPayload, device_id: 42 }],
    // Values that fail a validation rule
    ['with humidity above 100', { ...validPayload, humidity_pct: 150 }],
    ['with an unsupported version', { ...validPayload, version: 2 }],
    [
      'with a non-numeric temperature',
      { ...validPayload, temperature_c: 'hot' },
    ],
    // Not an object at all (e.g. the body was not valid JSON)
    ['that is a plain string', 'hello'],
    ['that is null', null],
    ['that is an array', [validPayload]],
    ['that is an empty object', {}],
  ])('rejects a reading %s', (_label, payload) => {
    // Rejecting must never crash the handler, or ingestion would stop.
    expect(() => controller.handleReading(payload, context)).not.toThrow();

    // The original topic and payload are forwarded untouched, with a reason
    // and at least one detail. Their exact text is not asserted: it is an
    // implementation detail.
    expect(mocks.publisher.publish).toHaveBeenCalledOnce();
    expect(mocks.publisher.publish).toHaveBeenCalledWith({
      originalTopic: topic,
      payload,
      reason: expect.any(String),
      details: expect.arrayContaining([expect.any(String)]),
    });

    expect(mocks.queue.enqueue).not.toHaveBeenCalled();
    expect(mocks.metrics.incrementRejected).toHaveBeenCalledOnce();
    expect(mocks.metrics.incrementRejected).toHaveBeenCalledWith(
      expect.any(String),
    );
  });
});
