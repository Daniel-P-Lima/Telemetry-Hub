// Prepares the package.json files of the monorepo for a production-only
// install of some workspaces, inside a Docker build stage. Run from the
// repository root, then `npm install --omit=dev --omit=peer`:
//
//   node prune-manifests.mjs packages/shared packages/db services/api
//   node prune-manifests.mjs --keep-dev=prisma,dotenv packages/db
//
// Why: in a workspaces monorepo, `npm ci --omit=dev -w <service>` still
// installs the devDependencies of every workspace (TypeScript, the Nest CLI,
// Vitest...), because npm decides what is "dev" across the whole lockfile.
// Keeping only the workspaces the service needs and deleting their
// devDependencies leaves npm nothing else to install. The lockfile stays, so
// the versions are the same as in development.
//
// --keep-dev=a,b: moves these devDependencies to dependencies instead of
// deleting them, for an image that runs a development tool, such as the
// Prisma CLI in the migrate image.
//
// --omit=peer: @prisma/client lists the Prisma CLI as an optional peer, and
// npm would install it with Prisma Studio, React and TypeScript. The peers a
// service really needs, such as rxjs and reflect-metadata for NestJS, are in
// its own dependencies.
//
// It edits files in place: use it only on a throwaway copy, never on the repo.
import { readFileSync, writeFileSync } from 'node:fs';

const KEEP_DEV = '--keep-dev=';
const args = process.argv.slice(2);
const keepDev = (args.find((arg) => arg.startsWith(KEEP_DEV)) ?? KEEP_DEV)
  .slice(KEEP_DEV.length)
  .split(',')
  .filter(Boolean);
const workspaces = args.filter((arg) => !arg.startsWith('--'));
if (workspaces.length === 0) {
  console.error(
    'usage: node prune-manifests.mjs [--keep-dev=a,b] <workspace path>...',
  );
  process.exit(1);
}

function prune(path, change) {
  const manifest = JSON.parse(readFileSync(path, 'utf8'));
  for (const name of keepDev) {
    const range = manifest.devDependencies?.[name];
    if (range)
      manifest.dependencies = { ...manifest.dependencies, [name]: range };
  }
  delete manifest.devDependencies;
  change?.(manifest);
  writeFileSync(path, JSON.stringify(manifest, null, 2));
}

prune('package.json', (root) => {
  root.workspaces = workspaces;
});
for (const workspace of workspaces) prune(`${workspace}/package.json`);
