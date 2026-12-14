import { fileURLToPath } from 'node:url';
import { config as loadEnv } from 'dotenv';
import { defineConfig, env } from 'prisma/config';

// Local development keeps every variable in deploy/.env. The path is resolved
// from this file, not from the current directory, so it works no matter where
// the command is run from.
// In CI the file does not exist and DATABASE_URL comes from the workflow's
// `env` block; dotenv never overrides a variable that is already set.
loadEnv({
  path: fileURLToPath(new URL('../../deploy/.env', import.meta.url)),
  quiet: true,
});

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    // env() fails with a clear message when the variable is missing, instead
    // of passing `undefined` on and failing later with a confusing error.
    url: env('DATABASE_URL'),
  },
});
