import { afterAll, describe, expect, it } from 'vitest';
import {
  createPrismaClient,
  DEMO_DEVICE_COUNT,
  DEMO_STORE_CODE,
  demoDeviceId,
  seedDemo,
} from '../src/index.js';

const url = process.env.DATABASE_URL;
if (!url) {
  throw new Error('DATABASE_URL is not set: see packages/db/README.md');
}

const prisma = createPrismaClient(url);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('seedDemo', () => {
  it('registers the demo store and its devices', async () => {
    const { deviceIds } = await seedDemo(prisma);

    expect(deviceIds).toHaveLength(DEMO_DEVICE_COUNT);
    expect(deviceIds[0]).toBe('sim-001');

    const devices = await prisma.device.findMany({
      where: { id: { in: deviceIds } },
      include: { store: true },
    });
    expect(devices).toHaveLength(DEMO_DEVICE_COUNT);
    expect(devices.every((d) => d.store.code === DEMO_STORE_CODE)).toBe(true);
  });

  it('is idempotent: a second run creates nothing new', async () => {
    await seedDemo(prisma);
    await seedDemo(prisma);

    expect(await prisma.store.count({ where: { code: DEMO_STORE_CODE } })).toBe(
      1,
    );
    expect(
      await prisma.device.count({
        where: { id: { startsWith: 'sim-' }, store: { code: DEMO_STORE_CODE } },
      }),
    ).toBe(DEMO_DEVICE_COUNT);
  });

  it('uses the same id format as the simulator', () => {
    expect(demoDeviceId(7)).toBe('sim-007');
  });
});
