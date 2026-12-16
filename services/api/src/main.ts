import { NestFactory } from '@nestjs/core';
import { AppModule, ObserveInstrument } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    instrument: ObserveInstrument,
  });
  // Closes the Prisma pool on SIGTERM (docker stop) and Ctrl+C.
  app.enableShutdownHooks();
  await app.listen(process.env.API_PORT ?? 3000);
}
await bootstrap();
