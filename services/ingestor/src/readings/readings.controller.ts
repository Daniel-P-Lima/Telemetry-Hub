import { Controller } from '@nestjs/common';
import { Payload, Ctx, MqttContext, EventPattern } from '@nestjs/microservices';
import { PinoLogger } from 'nestjs-pino';

@Controller()
export class ReadingsController {
  constructor(private readonly logger: PinoLogger) {
    this.logger.setContext(ReadingsController.name);
  }

  @EventPattern<string>('telemetry/+/readings')
  handleReading(@Payload() data: unknown, @Ctx() context: MqttContext) {
    this.logger.info(
      {
        topic: context.getTopic(),
        data: data,
      },
      'reading received',
    );
  }
}
