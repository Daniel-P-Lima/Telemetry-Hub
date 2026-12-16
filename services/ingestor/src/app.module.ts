import { Module } from '@nestjs/common';
import { createObserveModule } from '@nestjs/observe';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { ReadingsController } from './readings/readings.controller.js';
import { LoggerModule } from 'nestjs-pino';
import {
  MQTT_PUBLISHER,
  RejectedPublisher,
} from './rejection/rejected-publisher.js';
import { RawJsonSerializer } from './rejection/raw-json.serializer.js';
import { IngestMetrics } from './metrics/ingest-metrics.js';
import { MetricsController } from './metrics/metrics.controller.js';
import { Database } from './database/database.js';
import { ReadingQueue } from './readings/reading-queue.js';
import { ReadingWriter } from './readings/reading-writer.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    ConfigModule.forRoot({
      envFilePath: '../../deploy/.env',
    }),
    LoggerModule.forRoot(),
    // A second MQTT connection, used to publish. The one created in main.ts
    // belongs to the microservice server and only subscribes.
    ClientsModule.registerAsync([
      {
        name: MQTT_PUBLISHER,
        imports: [ConfigModule],
        inject: [ConfigService],
        useFactory: (config: ConfigService) => ({
          transport: Transport.MQTT,
          options: {
            url: config.get<string>('MQTT_URL'),
            username: config.get<string>('MQTT_USER'),
            password: config.get<string>('MQTT_PASSWORD'),
            serializer: new RawJsonSerializer(),
          },
        }),
      },
    ]),
    // Distributed tracing, auto-correlated logs, request/job metrics, error
    // telemetry, alarms, and more — out of the box. Sign up at https://observe.nestjs.com,
    // then run `npx @nestjs/observe link` to write your key pair into .env.
    ObserveModule.forRoot({
      appKey: process.env.OBSERVE_APP_KEY ?? 'YOUR_APP_KEY',
      appSecret: process.env.OBSERVE_APP_SECRET ?? 'YOUR_APP_SECRET',
      serviceId: 'ingestor',
    }),
  ],
  controllers: [ReadingsController, MetricsController],
  providers: [
    RejectedPublisher,
    IngestMetrics,
    Database,
    ReadingWriter,
    ReadingQueue,
  ],
})
export class AppModule {}
