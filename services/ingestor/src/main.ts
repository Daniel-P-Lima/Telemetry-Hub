import { NestFactory } from '@nestjs/core';
import { Transport, MicroserviceOptions } from '@nestjs/microservices';
import { AppModule, ObserveInstrument } from './app.module.js';
import { Logger } from 'nestjs-pino';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    instrument: ObserveInstrument,
    bufferLogs: true,
  });
  app.useLogger(app.get(Logger));
  // Run onModuleDestroy / onApplicationShutdown on SIGTERM (docker stop) and
  // Ctrl+C, so the last batch of readings is written before exiting.
  app.enableShutdownHooks();

  app.connectMicroservice<MicroserviceOptions>({
    transport: Transport.MQTT,
    options: {
      url: process.env.MQTT_URL,
      username: process.env.MQTT_USER,
      password: process.env.MQTT_PASSWORD,
      subscribeOptions: {
        qos: 1,
      },
    },
  });

  await app.startAllMicroservices();
  await app.listen(process.env.INGESTOR_PORT ?? 3001);
}

await bootstrap();
