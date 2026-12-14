import { Controller } from '@nestjs/common';
import { Payload, Ctx, MqttContext, EventPattern } from '@nestjs/microservices';
import { PinoLogger } from 'nestjs-pino';
import { RejectedPublisher } from '../rejection/rejected-publisher.js';
import { IngestMetrics } from '../metrics/ingest-metrics.js';
import { validateReading } from './validate-reading.js';

@Controller()
export class ReadingsController {
  constructor(
    private readonly logger: PinoLogger,
    private readonly rejectedPublisher: RejectedPublisher,
    private readonly metrics: IngestMetrics,
  ) {
    this.logger.setContext(ReadingsController.name);
  }

  @EventPattern<string>('telemetry/+/readings')
  handleReading(@Payload() data: unknown, @Ctx() context: MqttContext) {
    const topic = context.getTopic();
    const result = validateReading(data);

    if (!result.ok) {
      this.logger.warn(
        { topic, reason: result.reason, details: result.details, data },
        'reading rejected',
      );
      // Count first: it is in-memory and cannot fail, so the metric stays
      // accurate even if publishing to the broker does.
      this.metrics.incrementRejected(result.reason);
      this.rejectedPublisher.publish({
        originalTopic: topic,
        payload: data,
        reason: result.reason,
        details: result.details,
      });
      return;
    }

    this.logger.info({ topic, data }, 'reading received');
  }
}
