import fs from 'node:fs/promises';
import path from 'node:path';
import type { Job, JobStatus } from '@prisma/client';
import { prisma } from '../db';
import { config } from '../config';
import { JobCancelled, PipelineError, WorkerShutdown } from '../lib/errors';
import { jobDir } from '../lib/paths';
import { renderClips } from './clipAnything';
import { findUploadedSource, probeFile, trimFile } from './media';
import { downloadVideo, probeVideo } from './ytdlp';

type Writer = {
  update: (status: JobStatus, progress: number) => void;
  flush: () => Promise<void>;
  cancelled: () => boolean;
};

export async function runJob(jobId: string): Promise<void> {
  const job = await prisma.job.findUnique({ where: { id: jobId } });
  if (!job || job.status === 'done' || job.status === 'failed') return;

  const dir = jobDir(jobId);
  await fs.mkdir(dir, { recursive: true });
  const writer = progressWriter(jobId);

  try {
    writer.update('downloading', 4);
    const prepared = job.uploaded ? await prepareUpload(dir, job, writer) : await prepareDownload(dir, job, writer);
    const { source, slice, title } = prepared;
    await writer.flush();
    if (writer.cancelled()) throw new JobCancelled();

    writer.update('clipping', 50);
    // clip-anything rejects a minimum of 0, so 0 means the shortest cut it will make.
    const minSec = Math.max(job.minDuration, 1);
    const clips = await renderClips({
      sourcePath: source,
      outDir: `${dir}/clips`,
      count: job.clipCount,
      min: minSec,
      max: Math.min(job.maxDuration, Math.max(minSec, Math.floor(slice.lengthSec))),
      preset: job.preset,
      shouldStop: writer.cancelled,
      onProgress: (percent) => writer.update('clipping', 50 + percent * 0.46),
    });
    await writer.flush();
    if (writer.cancelled()) throw new JobCancelled();

    const stillThere = await prisma.job.findUnique({ where: { id: jobId }, select: { id: true } });
    if (!stillThere) throw new JobCancelled();

    await prisma.$transaction([
      prisma.clip.deleteMany({ where: { jobId } }),
      prisma.clip.createMany({
        data: clips.map((clip) => ({
          jobId,
          rank: clip.rank,
          filename: clip.filename,
          startSec: clip.startSec,
          endSec: clip.endSec,
          duration: clip.duration,
          score: clip.score,
          reason: clip.reason,
        })),
      }),
    ]);

    await removeSourceFiles(dir);
    await prisma.job.update({
      where: { id: jobId },
      data: { status: 'done', progress: 100, error: null, videoTitle: title },
    });
    console.log(`[worker] ${jobId} done (${clips.length} clips)`);
  } catch (err) {
    if (err instanceof WorkerShutdown) {
      console.log(`[worker] ${jobId} interrupted by shutdown`);
      return;
    }
    if (err instanceof JobCancelled) {
      await fs.rm(dir, { recursive: true, force: true }).catch(() => undefined);
      return;
    }
    const message = (err instanceof PipelineError ? err.message : 'Something went wrong while making clips.').slice(0, 500);
    console.error(`[worker] ${jobId} failed: ${message}`);
    await prisma.job
      .update({ where: { id: jobId }, data: { status: 'failed', error: message } })
      .catch(() => undefined);
    await fs.rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

type Slice = { lengthSec: number; startSec: number | null; endSec: number | null };

async function prepareDownload(dir: string, job: Job, writer: Writer): Promise<{ source: string; slice: Slice; title: string }> {
  const info = await probeVideo(job.sourceUrl, writer.cancelled);
  await prisma.job.update({ where: { id: job.id }, data: { videoTitle: info.title } });
  if (writer.cancelled()) throw new JobCancelled();
  const slice = resolveSlice(job.startTime, job.endTime, info.durationSec, job.minDuration);
  writer.update('downloading', 8);
  const source = await downloadVideo({
    url: job.sourceUrl,
    destDir: dir,
    startSec: slice.startSec,
    endSec: slice.endSec,
    shouldStop: writer.cancelled,
    onPercent: (percent) => writer.update('downloading', 8 + percent * 0.4),
  });
  return { source, slice, title: info.title };
}

async function prepareUpload(dir: string, job: Job, writer: Writer): Promise<{ source: string; slice: Slice; title: string }> {
  const uploaded = await findUploadedSource(dir);
  const info = await probeFile(uploaded);
  const title = job.videoTitle || 'Uploaded video';
  const slice = resolveSlice(job.startTime, job.endTime, info.durationSec, job.minDuration);
  if (slice.startSec == null && slice.endSec == null) {
    writer.update('downloading', 40);
    return { source: uploaded, slice, title };
  }
  writer.update('downloading', 20);
  const slicePath = path.join(dir, 'slice.mp4');
  const start = slice.startSec ?? 0;
  const length = (slice.endSec ?? info.durationSec) - start;
  await trimFile(uploaded, slicePath, start, length);
  writer.update('downloading', 45);
  return { source: slicePath, slice, title };
}

async function removeSourceFiles(dir: string): Promise<void> {
  const names = await fs.readdir(dir);
  await Promise.all(
    names
      .filter((name) => name !== 'clips')
      .map((name) => fs.rm(path.join(dir, name), { recursive: true, force: true })),
  );
}

function resolveSlice(
  startTime: number | null,
  endTime: number | null,
  durationSec: number,
  minDuration: number,
): { lengthSec: number; startSec: number | null; endSec: number | null } {
  if (startTime != null && startTime >= durationSec) {
    throw new PipelineError('The start time is past the end of the video.');
  }
  const sliceStart = startTime ?? 0;
  const sliceEnd = Math.min(endTime ?? durationSec, durationSec);
  if (sliceEnd <= sliceStart) {
    throw new PipelineError('The end time has to be after the start time.');
  }
  const lengthSec = sliceEnd - sliceStart;
  if (lengthSec + 0.5 < minDuration) {
    throw new PipelineError('That section is shorter than the minimum clip length.');
  }
  const wholeVideo = startTime == null && endTime == null;
  if (wholeVideo && durationSec > config.maxFullVideoSec) {
    throw new PipelineError('This video is longer than 6 hours. Set a start and end time so only a section is downloaded.');
  }
  const coversAll = sliceStart <= 0 && sliceEnd >= durationSec - 1;
  return {
    lengthSec,
    startSec: coversAll ? null : Math.floor(sliceStart),
    endSec: coversAll ? null : Math.floor(sliceEnd),
  };
}

function progressWriter(jobId: string): Writer {
  let chain: Promise<void> = Promise.resolve();
  let lastAt = 0;
  let lastProgress = -1;
  let lastStatus: JobStatus | '' = '';
  let cancelled = false;

  const update = (status: JobStatus, progress: number) => {
    const next = Math.max(lastProgress, Math.max(0, Math.min(99, Math.round(progress))));
    const now = Date.now();
    const statusChanged = status !== lastStatus;
    if (!statusChanged && next === lastProgress && now - lastAt < 1500) return;
    lastAt = now;
    lastStatus = status;
    lastProgress = next;
    chain = chain
      .then(async () => {
        const existing = await prisma.job.findUnique({ where: { id: jobId }, select: { id: true } });
        if (!existing) throw new JobCancelled();
        await prisma.job.update({ where: { id: jobId }, data: { status, progress: next } });
      })
      .catch((err: unknown) => {
        if (err instanceof JobCancelled || (isMissing(err))) {
          cancelled = true;
          return;
        }
        console.error('[progress]', err);
      });
  };

  return {
    update,
    flush: () => chain,
    cancelled: () => cancelled,
  };
}

function isMissing(err: unknown): boolean {
  return typeof err === 'object' && err !== null && 'code' in err && (err as { code: string }).code === 'P2025';
}
