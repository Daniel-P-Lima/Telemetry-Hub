// Prepares the package.json files of the monorepo for a production-only
// install of some workspaces, inside a Docker build stage. Run from the
// repository root, then `npm install --omit=dev --omit=peer`:
//
//   node prune-manifests.mjs packages/shared packages/db services/api
//
// Why: in a workspaces monorepo, `npm ci --omit=dev -w <service>` still
// installs the devDependencies of every workspace (TypeScript, the Nest CLI,
// Vitest...), because npm decides what is "dev" across the whole lockfile.
// Keeping only the workspaces the service needs and deleting their
// devDependencies leaves npm nothing else to install. The lockfile stays, so
// the versions are the same as in development.
//
// --omit=peer: @prisma/client lists the Prisma CLI as an optional peer, and
// npm would install it with Prisma Studio, React and TypeScript. The peers a
// service really needs, such as rxjs and reflect-metadata for NestJS, are in
// its own dependencies.
//
// It edits files in place: use it only on a throwaway copy, never on the repo.
import { readFileSync, writeFileSync } from 'node:fs';

const keep = process.argv.slice(2);
if (keep.length === 0) {
  console.error('usage: node prune-manifests.mjs <workspace path>...');
  process.exit(1);
}

function prune(path, change) {
  const manifest = JSON.parse(readFileSync(path, 'utf8'));
  delete manifest.devDependencies;
  change?.(manifest);
  writeFileSync(path, JSON.stringify(manifest, null, 2));
}

prune('package.json', (root) => {
  root.workspaces = keep;
});
for (const workspace of keep) prune(`${workspace}/package.json`);
