import { Controller } from '@nestjs/common';
import { Payload, Ctx, MqttContext, EventPattern } from '@nestjs/microservices';
import { PinoLogger } from 'nestjs-pino';
import { RejectedPublisher } from '../rejection/rejected-publisher.js';
import { IngestMetrics } from '../metrics/ingest-metrics.js';
import { ReadingQueue } from './reading-queue.js';
import { validateReading } from './validate-reading.js';

@Controller()
export class ReadingsController {
  constructor(
    private readonly logger: PinoLogger,
    private readonly rejectedPublisher: RejectedPublisher,
    private readonly metrics: IngestMetrics,
    private readonly queue: ReadingQueue,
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

    // debug, not info: at thousands of readings per second (NFR-01), one info
    // line per reading would drown the logs. Stored counts are on /metrics.
    this.logger.debug({ topic, data }, 'reading received');
    this.queue.enqueue({ reading: result.reading, topic });
  }
}
