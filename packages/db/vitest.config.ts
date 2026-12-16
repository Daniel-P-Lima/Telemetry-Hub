import { fileURLToPath } from 'node:url';
import { config as loadEnv } from 'dotenv';
import { defineConfig } from 'vitest/config';

// Locally, DATABASE_URL comes from deploy/.env, like in prisma.config.ts.
// dotenv never overrides a variable that is already set, so CI's value wins.
loadEnv({ path: fileURLToPath(new URL('../../deploy/.env', import.meta.url)), quiet: true });

export default defineConfig({
  test: {
    include: ['test/**/*.spec.ts'],
    // The integration tests share one database: run the files one at a time.
    fileParallelism: false,
    coverage: {
      // Measure our code, not the generated Prisma client.
      include: ['src/**/*.ts'],
      // The CLI wrapper only reads the environment and calls seedDemo.
      exclude: ['src/seed-cli.ts'],
    },
  },
});
