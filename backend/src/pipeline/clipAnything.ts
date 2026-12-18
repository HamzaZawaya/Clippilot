import fs from 'node:fs/promises';
import path from 'node:path';
import type { Prisma } from '@prisma/client';
import { config } from '../config';
import { PipelineError } from '../lib/errors';
import { parseClipProgress } from '../lib/progress';
import { runCommand } from '../lib/spawn';
import { friendlyClipError } from '../lib/text';

const CLIP_TIMEOUT_MS = 6 * 60 * 60 * 1000;
const NO_MOMENTS =
  'No moments cleared the action bar — try a different section or a shorter minimum duration.';

type ReportClip = {
  rank?: number;
  start?: number;
  end?: number;
  duration_s?: number;
  score?: number;
  components?: Record<string, number>;
  path?: string | null;
  status?: string;
  title?: string | null;
  layout?: string;
  captions?: boolean;
  peak_t?: number;
  speech?: { phrases?: unknown; shouts?: unknown };
};

type Report = { clips?: ReportClip[] };

export type RenderedClip = {
  rank: number;
  filename: string;
  startSec: number;
  endSec: number;
  duration: number;
  score: number;
  reason: Prisma.InputJsonObject;
};

export async function renderClips(options: {
  sourcePath: string;
  outDir: string;
  count: number;
  min: number;
  max: number;
  preset: string | null;
  onProgress?: (percent: number) => void;
  shouldStop?: () => boolean;
}): Promise<RenderedClip[]> {
  await fs.mkdir(options.outDir, { recursive: true });
  const args = [
    options.sourcePath,
    '--count',
    String(options.count),
    '--min',
    String(options.min),
    '--max',
    String(options.max),
    '--out',
    options.outDir,
    '--json',
    '-y',
    '--force',
    '--workers',
    String(config.clipWorkers),
    '--whisper-model',
    config.whisperModel,
  ];
  if (options.preset) args.push('--preset', options.preset);

  let stderrPercent = 0;
  let filePercent = 0;
  let crawl = 6;
  const emit = () => options.onProgress?.(Math.max(stderrPercent, filePercent, crawl));
  const crawlTimer = setInterval(() => {
    if (crawl < 62) {
      crawl += 4;
      emit();
    }
  }, 8000);
  const watchTimer = setInterval(() => {
    void countRendered(options.outDir, options.count).then((percent) => {
      if (percent > filePercent) {
        filePercent = percent;
        emit();
      }
    });
  }, 2000);

  try {
    const result = await runCommand(config.clipBin, args, {
      timeoutMs: CLIP_TIMEOUT_MS,
      shouldStop: options.shouldStop,
      onStderr: (chunk) => {
        const percent = parseClipProgress(chunk);
        if (percent != null && percent > stderrPercent) {
          stderrPercent = percent;
          emit();
        }
      },
    });

    if (result.code !== 0 && result.code !== 1) {
      throw new PipelineError(friendlyClipError(result.code, result.stderr));
    }
    const report = await readReport(result.stdout, options.outDir);
    const clips = report ? await collect(report, options.outDir) : [];
    if (clips.length === 0) {
      throw new PipelineError(result.code === 1 ? friendlyClipError(1, result.stderr) : NO_MOMENTS);
    }
    return clips;
  } finally {
    clearInterval(crawlTimer);
    clearInterval(watchTimer);
  }
}

async function countRendered(outDir: string, expected: number): Promise<number> {
  try {
    const names = await fs.readdir(outDir);
    const done = names.filter((name) => name.endsWith('.mp4')).length;
    if (done <= 0 || expected <= 0) return 0;
    return Math.min(99, 70 + (done / expected) * 29);
  } catch {
    return 0;
  }
}

async function readReport(stdout: string, outDir: string): Promise<Report | null> {
  const fromStdout = parseJson(stdout);
  if (fromStdout) return fromStdout;
  try {
    const raw = await fs.readFile(path.join(outDir, 'report.json'), 'utf8');
    return parseJson(raw);
  } catch {
    return null;
  }
}

function parseJson(text: string): Report | null {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1)) as Report;
  } catch {
    return null;
  }
}

async function collect(report: Report, outDir: string): Promise<RenderedClip[]> {
  const root = path.resolve(outDir);
  const rendered: RenderedClip[] = [];
  for (const [index, clip] of (report.clips ?? []).entries()) {
    if (clip.status && clip.status !== 'ok') continue;
    if (!clip.path) continue;
    const filename = path.basename(clip.path);
    const full = path.resolve(root, filename);
    if (full !== root && !full.startsWith(root + path.sep)) continue;
    try {
      const stat = await fs.stat(full);
      if (!stat.isFile() || stat.size <= 0) continue;
    } catch {
      continue;
    }
    const start = numberOr(clip.start, 0);
    const end = numberOr(clip.end, start);
    rendered.push({
      rank: clip.rank && clip.rank > 0 ? clip.rank : index + 1,
      filename,
      startSec: start,
      endSec: end,
      duration: numberOr(clip.duration_s, Math.max(0, end - start)),
      score: numberOr(clip.score, 0),
      reason: {
        title: clip.title ?? null,
        layout: clip.layout ?? null,
        captions: Boolean(clip.captions),
        peakSec: clip.peak_t ?? null,
        components: clip.components ?? {},
        speech: {
          phrases: stringList(clip.speech?.phrases),
          shouts: stringList(clip.speech?.shouts),
        },
      },
    });
  }
  rendered.sort((a, b) => a.rank - b.rank);
  return rendered;
}

function numberOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string').slice(0, 8);
}
