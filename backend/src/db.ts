import { PrismaClient } from '@prisma/client';

export const prisma = new PrismaClient();

export async function waitForDatabase(): Promise<void> {
  let last: unknown;
  for (let attempt = 1; attempt <= 30; attempt++) {
    try {
      await prisma.$queryRaw`SELECT 1`;
      return;
    } catch (err) {
      last = err;
      console.log(`[db] waiting for postgres (${attempt}/30)`);
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
  }
  const detail = last instanceof Error ? last.message : String(last);
  throw new Error(`Database not reachable: ${detail}`);
}
