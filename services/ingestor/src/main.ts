import { NestFactory } from '@nestjs/core';
import { Transport, MicroserviceOptions } from '@nestjs/microservices';
import { AppModule, ObserveInstrument } from './app.module.js';
import { Logger } from 'nestjs-pino';
import { logMqttStatus } from './mqtt/mqtt-status-logger.js';
import { Logger as NestLogger } from '@nestjs/common';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    instrument: ObserveInstrument,
    bufferLogs: true,
  });
  const mqttUrl = process.env.MQTT_URL
    ? process.env.MQTT_URL
    : 'mqtt://localhost:1883';
  app.useLogger(app.get(Logger));
  // Run onModuleDestroy / onApplicationShutdown on SIGTERM (docker stop) and
  // Ctrl+C, so the last batch of readings is written before exiting.
  app.enableShutdownHooks();

  const microservice = app.connectMicroservice<MicroserviceOptions>({
    transport: Transport.MQTT,
    options: {
      url: mqttUrl,
      username: process.env.MQTT_USER,
      password: process.env.MQTT_PASSWORD,
      subscribeOptions: {
        qos: 1,
      },
      reconnectPeriod: 5000,
    },
  });
  const mqttLogger = new NestLogger('MQTT');
  logMqttStatus(microservice.status, mqttLogger, mqttUrl);

  await app.startAllMicroservices();
  await app.listen(process.env.INGESTOR_PORT ?? 3001);
}

await bootstrap();
