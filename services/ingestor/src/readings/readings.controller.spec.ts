import { MqttContext } from '@nestjs/microservices';
import { ReadingsController } from './readings.controller.js';
import { PinoLogger } from 'nestjs-pino';
describe('ReadingsController', () => {
  it('logs the reading with topic and payload as fields', () => {
    const logger = {
      setContext: vi.fn(),
      info: vi.fn(),
    } satisfies Partial<PinoLogger>;

    const controller = new ReadingsController(logger as unknown as PinoLogger);
    const payload = {
      x: 1,
    };
    const topic = 'telemetry/dev1/readings';
    const context = new MqttContext([topic, {}]);

    controller.handleReading(payload, context);
    expect(logger.info).toHaveBeenCalledWith(
      {
        data: payload,
        topic: topic,
      },
      'reading received',
    );
  });
});
