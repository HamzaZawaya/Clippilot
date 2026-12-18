import PgBoss from 'pg-boss';
import { config } from './config';

export const CLIP_QUEUE = 'clip-jobs';

export type ClipJobData = { jobId: string };

let boss: PgBoss | null = null;

export async function getBoss(): Promise<PgBoss> {
  if (boss) return boss;
  const instance = new PgBoss({
    connectionString: config.databaseUrl,
    schema: 'pgboss',
  });
  instance.on('error', (err) => {
    console.error('[pg-boss]', err);
  });
  await instance.start();
  await instance.createQueue(CLIP_QUEUE);
  boss = instance;
  return instance;
}

export async function enqueueClip(jobId: string): Promise<string | null> {
  const queue = await getBoss();
  return queue.send(
    CLIP_QUEUE,
    { jobId },
    {
      retryLimit: 0,
      expireInSeconds: 60 * 60 * 6,
      singletonKey: jobId,
    },
  );
}

export async function stopBoss(): Promise<void> {
  if (!boss) return;
  const current = boss;
  boss = null;
  await current.stop({ graceful: true, timeout: 20000 });
}
