import { Global, Module } from '@nestjs/common';
import { Database } from './database.js';

// Global so every feature module (devices now, the live stream next) shares
// one Prisma client and one connection pool without importing this module.
@Global()
@Module({
  providers: [Database],
  exports: [Database],
})
export class DatabaseModule {}
