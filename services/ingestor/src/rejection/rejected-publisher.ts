import { Inject, Injectable } from '@nestjs/common';
import { ClientProxy, MqttRecordBuilder } from '@nestjs/microservices';
import { PinoLogger } from 'nestjs-pino';
import type { RejectionReason } from '../readings/validate-reading.js';

/** Injection token of the MQTT client used to publish rejected readings. */
export const MQTT_PUBLISHER = Symbol('MQTT_PUBLISHER');

export const REJECTED_TOPIC = 'telemetry/rejected';

/** What the ingestor knows about a reading it rejected. */
export interface Rejection {
  /** Topic the reading arrived on; it carries the device id. */
  originalTopic: string;
  /** The reading exactly as it was received, kept as evidence. */
  payload: unknown;
  reason: RejectionReason;
  /** What failed, e.g. the names of the invalid fields. */
  details: string[];
}

/** Message published on {@link REJECTED_TOPIC}. */
export interface RejectedReading {
  original_topic: string;
  reason: RejectionReason;
  details: string[];
  /** ISO 8601 time at which the ingestor rejected the reading. */
  rejected_at: string;
  payload: unknown;
}

/** Sends readings that failed validation to `telemetry/rejected`. */
@Injectable()
export class RejectedPublisher {
  constructor(
    @Inject(MQTT_PUBLISHER) private readonly client: ClientProxy,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(RejectedPublisher.name);
  }

  /**
   * Publishes the rejected reading. Never throws: a failure is logged, because
   * a problem on the rejection path must not stop ingestion.
   */
  publish({ originalTopic, payload, reason, details }: Rejection): void {
    const message: RejectedReading = {
      original_topic: originalTopic,
      reason,
      details,
      rejected_at: new Date().toISOString(),
      payload,
    };

    // QoS 1: the broker acknowledges the message, so a rejected reading is
    // not silently lost on a flaky connection.
    const record = new MqttRecordBuilder(message).setQoS(1).build();

    // emit() is "hot": it publishes immediately. We subscribe only to hear
    // about failures, which arrive asynchronously.
    this.client.emit(REJECTED_TOPIC, record).subscribe({
      error: (err: unknown) =>
        this.logger.error(
          { err, originalTopic, reason },
          'failed to publish rejected reading',
        ),
    });
  }
}
