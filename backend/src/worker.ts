import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { config } from './config';
import { prisma, waitForDatabase } from './db';
import { beginShutdown } from './lib/spawn';
import { runJob } from './pipeline/stages';
import { CLIP_QUEUE, enqueueClip, getBoss, stopBoss, type ClipJobData } from './queue';

const heartbeatPath = path.join(os.tmpdir(), 'clippilot-worker-heartbeat');

async function recoverQueue(): Promise<void> {
  try {
    await prisma.$executeRaw`
      DELETE FROM pgboss.job
      WHERE name = ${CLIP_QUEUE}
        AND state::text IN ('created', 'retry', 'active')
    `;
  } catch (err) {
    console.error('[worker] could not clear leftover queue rows', err);
  }

  const incomplete = await prisma.job.findMany({
    where: { status: { in: ['queued', 'downloading', 'clipping'] } },
    select: { id: true, status: true },
  });
  for (const job of incomplete) {
    if (job.status !== 'queued') {
      await prisma.job.update({
        where: { id: job.id },
        data: { status: 'queued', progress: 0, error: null },
      });
    }
    await enqueueClip(job.id);
    console.log(`[worker] queued ${job.id}`);
  }
}

async function main(): Promise<void> {
  fs.writeFileSync(heartbeatPath, String(Date.now()));
  const beat = setInterval(() => {
    fs.writeFileSync(heartbeatPath, String(Date.now()));
  }, 5000);

  await waitForDatabase();
  const boss = await getBoss();
  await recoverQueue();

  await boss.work<ClipJobData>(
    CLIP_QUEUE,
    { batchSize: config.jobConcurrency, pollingIntervalSeconds: 2 },
    async (jobs) => {
      const batch = Array.isArray(jobs) ? jobs : [jobs];
      await Promise.all(
        batch.map(async (job) => {
          const jobId = job.data?.jobId;
          if (!jobId) return;
          console.log(`[worker] starting ${jobId}`);
          try {
            await runJob(jobId);
          } catch (err) {
            console.error(`[worker] ${jobId} crashed`, err);
          }
        }),
      );
    },
  );
  console.log(`[worker] listening (concurrency ${config.jobConcurrency})`);

  let closing = false;
  const shutdown = async () => {
    if (closing) return;
    closing = true;
    clearInterval(beat);
    beginShutdown();
    await stopBoss();
    await prisma.$disconnect();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
