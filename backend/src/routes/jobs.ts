import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import type { FastifyInstance } from 'fastify';
import type { Clip, Job } from '@prisma/client';
import { z } from 'zod';
import { config } from '../config';
import { prisma } from '../db';
import { HttpError } from '../lib/errors';
import { jobDir } from '../lib/paths';
import { parseTimestamp } from '../lib/time';
import { enqueueClip } from '../queue';

const PRESETS = ['shooter', 'racing', 'sports', 'horror', 'story', 'funny'] as const;

const createBody = z
  .object({
    url: z.string().trim().min(1).max(2000),
    clipCount: z.number().int().min(1).max(20).default(10),
    minDuration: z.number().int().min(0).max(120).default(15),
    maxDuration: z.number().int().min(10).max(180).default(45),
    startTime: z.string().trim().max(16).nullish(),
    endTime: z.string().trim().max(16).nullish(),
    preset: z.enum(PRESETS).nullish(),
  })
  .refine((value) => value.minDuration <= value.maxDuration, {
    message: 'Minimum duration cannot be longer than the maximum.',
  });

type JobWithCount = Job & { _count: { clips: number } };

function summarize(job: JobWithCount) {
  return {
    id: job.id,
    sourceUrl: job.sourceUrl,
    uploaded: job.uploaded,
    videoTitle: job.videoTitle,
    clipCount: job.clipCount,
    minDuration: job.minDuration,
    maxDuration: job.maxDuration,
    startTime: job.startTime,
    endTime: job.endTime,
    preset: job.preset,
    status: job.status,
    progress: job.progress,
    error: job.error,
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
    clipsReady: job._count.clips,
  };
}

function presentClip(clip: Clip) {
  return {
    id: clip.id,
    rank: clip.rank,
    filename: clip.filename,
    startSec: clip.startSec,
    endSec: clip.endSec,
    duration: clip.duration,
    score: clip.score,
    reason: clip.reason,
    createdAt: clip.createdAt,
    streamUrl: `/api/clips/${clip.id}/stream`,
    downloadUrl: `/api/clips/${clip.id}/download`,
  };
}

export async function jobRoutes(app: FastifyInstance): Promise<void> {
  app.post('/', async (request, reply) => {
    const parsed = createBody.safeParse(request.body);
    if (!parsed.success) {
      throw new HttpError(400, parsed.error.issues[0]?.message || 'Check the job details and try again.');
    }
    const body = parsed.data;
    assertHttpUrl(body.url);
    const startTime = readTime(body.startTime, 'Start time');
    const endTime = readTime(body.endTime, 'End time');
    if (startTime != null && endTime != null && endTime <= startTime) {
      throw new HttpError(400, 'The end time has to be after the start time.');
    }

    const job = await prisma.job.create({
      data: {
        userId: request.user.sub,
        sourceUrl: body.url,
        clipCount: body.clipCount,
        minDuration: body.minDuration,
        maxDuration: body.maxDuration,
        startTime,
        endTime,
        preset: body.preset ?? null,
      },
      include: { _count: { select: { clips: true } } },
    });

    try {
      await enqueueClip(job.id);
    } catch (err) {
      request.log.error(err);
      await prisma.job.update({
        where: { id: job.id },
        data: { status: 'failed', error: 'Could not queue the job. Try again in a moment.' },
      });
      throw new HttpError(503, 'Could not queue the job. Try again in a moment.');
    }

    return reply.code(201).send(summarize(job));
  });

  app.post('/upload', { bodyLimit: config.maxUploadBytes }, async (request, reply) => {
    const file = await request.file({ limits: { fileSize: config.maxUploadBytes } });
    if (!file) throw new HttpError(400, 'Choose a video file.');
    const ext = videoExtension(file.filename);
    if (!ext) throw new HttpError(400, 'Use an mp4, mkv, webm, mov, or m4v file.');

    const settings = readUploadSettings(file.fields);
    const id = crypto.randomUUID();
    const dir = jobDir(id);
    const filename = `source.${ext}`;
    await fsp.mkdir(dir, { recursive: true });
    try {
      await pipeline(file.file, fs.createWriteStream(path.join(dir, filename)));
    } catch (err) {
      await fsp.rm(dir, { recursive: true, force: true });
      throw err;
    }
    if (file.file.truncated) {
      await fsp.rm(dir, { recursive: true, force: true });
      throw new HttpError(400, 'That file is larger than 8 GB.');
    }

    const original = safeName(file.filename);
    const job = await prisma.job.create({
      data: {
        id,
        userId: request.user.sub,
        sourceUrl: original,
        uploaded: true,
        videoTitle: original.replace(/\.[^.]+$/, '') || 'Uploaded video',
        clipCount: settings.clipCount,
        minDuration: settings.minDuration,
        maxDuration: settings.maxDuration,
        startTime: settings.startTime,
        endTime: settings.endTime,
        preset: settings.preset,
      },
      include: { _count: { select: { clips: true } } },
    });

    try {
      await enqueueClip(job.id);
    } catch (err) {
      request.log.error(err);
      await prisma.job.update({
        where: { id: job.id },
        data: { status: 'failed', error: 'Could not queue the job. Try again in a moment.' },
      });
      throw new HttpError(503, 'Could not queue the job. Try again in a moment.');
    }

    return reply.code(201).send(summarize(job));
  });

  app.get('/', async (request) => {
    const jobs = await prisma.job.findMany({
      where: { userId: request.user.sub },
      orderBy: { createdAt: 'desc' },
      include: { _count: { select: { clips: true } } },
      take: 50,
    });
    return { jobs: jobs.map(summarize) };
  });

  app.get('/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const job = await prisma.job.findFirst({
      where: { id, userId: request.user.sub },
      include: { clips: { orderBy: { rank: 'asc' } } },
    });
    if (!job) return reply.code(404).send({ error: 'Job not found.' });
    const { clips, ...rest } = job;
    return {
      ...summarize({ ...rest, _count: { clips: clips.length } }),
      clips: clips.map(presentClip),
    };
  });

  app.delete('/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const job = await prisma.job.findFirst({ where: { id, userId: request.user.sub }, select: { id: true } });
    if (!job) return reply.code(404).send({ error: 'Job not found.' });
    await prisma.job.delete({ where: { id } });
    await fsp.rm(jobDir(id), { recursive: true, force: true });
    return reply.code(204).send();
  });
}

const VIDEO_EXT = new Set(['mp4', 'mkv', 'webm', 'mov', 'm4v']);

const uploadSettings = z
  .object({
    clipCount: z.coerce.number().int().min(1).max(20).default(10),
    minDuration: z.coerce.number().int().min(0).max(120).default(15),
    maxDuration: z.coerce.number().int().min(10).max(180).default(45),
    startTime: z.string().trim().max(16).nullish(),
    endTime: z.string().trim().max(16).nullish(),
    preset: z.enum(PRESETS).nullish(),
  })
  .refine((value) => value.minDuration <= value.maxDuration, {
    message: 'Minimum duration cannot be longer than the maximum.',
  });

function readUploadSettings(fields: Record<string, unknown> | undefined) {
  const preset = fieldText(fields, 'preset');
  const parsed = uploadSettings.safeParse({
    clipCount: fieldText(fields, 'clipCount') || undefined,
    minDuration: fieldText(fields, 'minDuration') || undefined,
    maxDuration: fieldText(fields, 'maxDuration') || undefined,
    startTime: fieldText(fields, 'startTime') || null,
    endTime: fieldText(fields, 'endTime') || null,
    preset: preset || null,
  });
  if (!parsed.success) {
    throw new HttpError(400, parsed.error.issues[0]?.message || 'Check the job details and try again.');
  }
  const startTime = readTime(parsed.data.startTime, 'Start time');
  const endTime = readTime(parsed.data.endTime, 'End time');
  if (startTime != null && endTime != null && endTime <= startTime) {
    throw new HttpError(400, 'The end time has to be after the start time.');
  }
  return { ...parsed.data, startTime, endTime, preset: parsed.data.preset ?? null };
}

function fieldText(fields: Record<string, unknown> | undefined, name: string): string {
  const value = fields?.[name];
  const item = Array.isArray(value) ? value[0] : value;
  if (!item || typeof item !== 'object' || !('type' in item)) return '';
  const field = item as { type?: string; value?: unknown };
  if (field.type !== 'field' || typeof field.value !== 'string') return '';
  return field.value;
}

function videoExtension(filename: string): string | null {
  const ext = path.extname(filename).slice(1).toLowerCase();
  return VIDEO_EXT.has(ext) ? ext : null;
}

function safeName(filename: string): string {
  const base = path.basename(filename).replace(/[^\w.\- ()[\]]+/g, '_').slice(0, 180);
  return base || 'video';
}

function assertHttpUrl(value: string): void {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new HttpError(400, 'Enter a full link, including https://');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new HttpError(400, 'Only http and https links are supported.');
  }
}

function readTime(value: string | null | undefined, label: string): number | null {
  if (value == null || value.trim() === '') return null;
  const seconds = parseTimestamp(value);
  if (seconds == null) throw new HttpError(400, `${label} should look like 40:00 or 1:20:00.`);
  if (seconds > 24 * 60 * 60) throw new HttpError(400, `${label} is too large.`);
  return Math.floor(seconds);
}
