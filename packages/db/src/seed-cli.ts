// `npm run db:seed -w @telemetry-hub/db`: registers the demo store and devices.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createPrismaClient } from './index.js';
import { seedDemo } from './seed.js';

// From the repo, reuse deploy/.env; in a container DATABASE_URL comes from
// the environment. Variables already set are never overridden.
const envPath = fileURLToPath(
  new URL('../../../../deploy/.env', import.meta.url),
);
if (existsSync(envPath)) {
  process.loadEnvFile(envPath);
}

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL is not set: see packages/db/README.md');
  process.exit(1);
}

const prisma = createPrismaClient(url);
try {
  const { deviceIds } = await seedDemo(prisma);
  console.log(
    `seeded ${deviceIds.length} devices: ${deviceIds[0]} to ${deviceIds.at(-1)}`,
  );
} finally {
  await prisma.$disconnect();
}
