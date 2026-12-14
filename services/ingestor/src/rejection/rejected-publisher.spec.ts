import 'reflect-metadata';
import { ClientProxy, MqttRecord } from '@nestjs/microservices';
import { PinoLogger } from 'nestjs-pino';
import { type Observable, of, throwError } from 'rxjs';
import {
  REJECTED_TOPIC,
  RejectedPublisher,
  type Rejection,
  type RejectedReading,
} from './rejected-publisher.js';

function createMocks() {
  return {
    // emit() is generic, so a plain vi.fn() cannot `satisfies` it; we give the
    // mock the concrete signature our code uses instead.
    client: {
      emit: vi.fn<(pattern: string, data: unknown) => Observable<unknown>>(() =>
        of(undefined),
      ),
    },
    logger: {
      setContext: vi.fn(),
      error: vi.fn(),
    } satisfies Partial<PinoLogger>,
  };
}

describe('RejectedPublisher', () => {
  const originalTopic = 'telemetry/dev1/readings';
  const payload = { device_id: '' };
  const rejection: Rejection = {
    originalTopic,
    payload,
    reason: 'validation_failed',
    details: ['device_id'],
  };

  let mocks: ReturnType<typeof createMocks>;
  let publisher: RejectedPublisher;

  beforeEach(() => {
    mocks = createMocks();
    publisher = new RejectedPublisher(
      mocks.client as unknown as ClientProxy,
      mocks.logger as unknown as PinoLogger,
    );
  });

  it('publishes to telemetry/rejected with QoS 1', () => {
    publisher.publish(rejection);

    expect(mocks.client.emit).toHaveBeenCalledOnce();
    const [topic, record] = mocks.client.emit.mock.calls[0]!;
    expect(topic).toBe(REJECTED_TOPIC);
    expect(record).toBeInstanceOf(MqttRecord);
    expect((record as MqttRecord).options?.qos).toBe(1);
  });

  it('wraps the original reading with topic, reason, details and time', () => {
    publisher.publish(rejection);

    const record = mocks.client.emit.mock
      .calls[0]![1] as MqttRecord<RejectedReading>;
    expect(record.data).toEqual({
      original_topic: originalTopic,
      reason: 'validation_failed',
      details: ['device_id'],
      rejected_at: expect.any(String),
      payload,
    });
    // A valid ISO 8601 timestamp parses back to the same string.
    expect(new Date(record.data.rejected_at).toISOString()).toBe(
      record.data.rejected_at,
    );
  });

  it('logs and does not throw when the broker publish fails', () => {
    const failure = new Error('broker unreachable');
    mocks.client.emit.mockReturnValueOnce(throwError(() => failure));

    expect(() => publisher.publish(rejection)).not.toThrow();

    expect(mocks.logger.error).toHaveBeenCalledWith(
      { err: failure, originalTopic, reason: 'validation_failed' },
      'failed to publish rejected reading',
    );
  });
});
