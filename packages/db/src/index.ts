import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';

// Re-exports the generated client, the model types (Store, Device, Reading)
// and the Prisma namespace, so services import everything from one place.
export * from '../generated/prisma/client.js';
export * from './seed.js';

/**
 * Creates a Prisma client that talks to Postgres through the `pg` driver
 * adapter (Prisma 7 has no built-in engine connection anymore).
 *
 * The caller passes the connection string, so each service decides where it
 * comes from (ConfigService, process.env, a test container).
 */
export function createPrismaClient(connectionString: string): PrismaClient {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}
