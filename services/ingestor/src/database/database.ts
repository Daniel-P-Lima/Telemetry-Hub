import { Injectable, type OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createPrismaClient, type PrismaClient } from '@telemetry-hub/db';

/** Owns the ingestor's single Prisma client (and its connection pool). */
@Injectable()
export class Database implements OnApplicationShutdown {
  readonly client: PrismaClient;

  constructor(config: ConfigService) {
    this.client = createPrismaClient(config.getOrThrow<string>('DATABASE_URL'));
  }

  // onApplicationShutdown runs after every onModuleDestroy, so the reading
  // queue has already flushed its last batch when the pool closes.
  async onApplicationShutdown(): Promise<void> {
    await this.client.$disconnect();
  }
}
