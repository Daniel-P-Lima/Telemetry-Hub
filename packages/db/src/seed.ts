import type { PrismaClient } from '../generated/prisma/client.js';

/** Business code of the store that owns the simulated cold rooms. */
export const DEMO_STORE_CODE = 'DEMO-01';

/** Number of devices the seed registers: sim-001 to sim-020. */
export const DEMO_DEVICE_COUNT = 20;

/** Same format as the simulator's ids (services/simulator/src/args.ts). */
export function demoDeviceId(n: number): string {
  return `sim-${String(n).padStart(3, '0')}`;
}

/**
 * Registers the demo store and its cold rooms, so the ingestor accepts the
 * simulator's readings (ADR-003: unknown devices are rejected).
 *
 * Idempotent: it uses upsert with an empty update, so running it again keeps
 * existing rows and their readings untouched.
 */
export async function seedDemo(
  prisma: PrismaClient,
  deviceCount: number = DEMO_DEVICE_COUNT,
): Promise<{ storeId: string; deviceIds: string[] }> {
  const store = await prisma.store.upsert({
    where: { code: DEMO_STORE_CODE },
    update: {},
    create: { code: DEMO_STORE_CODE, name: 'Demo Supermarket' },
  });

  const deviceIds: string[] = [];
  for (let n = 1; n <= deviceCount; n++) {
    const id = demoDeviceId(n);
    await prisma.device.upsert({
      where: { id },
      update: {},
      create: { id, name: `Cold room ${n}`, storeId: store.id },
    });
    deviceIds.push(id);
  }

  return { storeId: store.id, deviceIds };
}
