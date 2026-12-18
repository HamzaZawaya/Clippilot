import fs from 'node:fs/promises';
import path from 'node:path';
import { config } from '../config';
import { PipelineError } from '../lib/errors';
import { parseDownloadPercent } from '../lib/progress';
import { runCommand } from '../lib/spawn';
import { friendlyDownloadError } from '../lib/text';

const PROBE_TIMEOUT_MS = 90_000;
const DOWNLOAD_TIMEOUT_MS = 2 * 60 * 60 * 1000;

export type VideoInfo = {
  title: string;
  durationSec: number;
};

type Dump = {
  title?: string;
  duration?: number | null;
  is_live?: boolean | null;
  _type?: string;
};

export async function probeVideo(url: string, shouldStop?: () => boolean): Promise<VideoInfo> {
  const result = await runCommand(
    config.ytdlpBin,
    ['--simulate', '--no-download', '--no-warnings', '--no-playlist', '--no-progress', '-j', '--', url],
    { timeoutMs: PROBE_TIMEOUT_MS, shouldStop },
  );
  if (result.code !== 0) {
    throw new PipelineError(friendlyDownloadError(`${result.stderr}\n${result.stdout}`));
  }
  const line = result.stdout.split('\n').map((entry) => entry.trim()).find((entry) => entry.startsWith('{'));
  if (!line) throw new PipelineError('This link could not be read. Check the URL and try a regular video page.');

  let data: Dump;
  try {
    data = JSON.parse(line) as Dump;
  } catch {
    throw new PipelineError('This link could not be read. Check the URL and try a regular video page.');
  }
  if (data._type === 'playlist') {
    throw new PipelineError('Paste a link to one video, not a playlist.');
  }
  if (data.is_live) {
    throw new PipelineError('Live videos are not supported. Paste a finished video.');
  }
  if (typeof data.duration !== 'number' || !Number.isFinite(data.duration) || data.duration <= 0) {
    throw new PipelineError('Could not read the length of that video.');
  }
  const title = (data.title || 'Untitled video').replace(/\s+/g, ' ').trim().slice(0, 300);
  return { title: title || 'Untitled video', durationSec: data.duration };
}

export async function downloadVideo(options: {
  url: string;
  destDir: string;
  startSec: number | null;
  endSec: number | null;
  onPercent?: (percent: number) => void;
  shouldStop?: () => boolean;
}): Promise<string> {
  await fs.mkdir(options.destDir, { recursive: true });
  const args = [
    '--no-playlist',
    '--no-warnings',
    '--newline',
    '--restrict-filenames',
    '-N',
    '8',
    '-f',
    'bv*[height<=1080]+ba/b[height<=1080]/best',
    '--merge-output-format',
    'mp4',
    '-o',
    path.join(options.destDir, 'source.%(ext)s'),
  ];
  if (options.startSec != null || options.endSec != null) {
    const start = options.startSec ?? 0;
    const end = options.endSec == null ? 'inf' : String(options.endSec);
    args.push('--download-sections', `*${start}-${end}`, '--force-keyframes-at-cuts');
  }
  args.push('--', options.url);

  const result = await runCommand(config.ytdlpBin, args, {
    timeoutMs: DOWNLOAD_TIMEOUT_MS,
    shouldStop: options.shouldStop,
    onStdout: (chunk) => {
      const percent = parseDownloadPercent(chunk);
      if (percent != null) options.onPercent?.(percent);
    },
  });
  if (result.code !== 0) {
    throw new PipelineError(friendlyDownloadError(`${result.stderr}\n${result.stdout}`));
  }
  return findSource(options.destDir);
}

async function findSource(destDir: string): Promise<string> {
  const names = await fs.readdir(destDir);
  const videos = names.filter((name) => /\.(mp4|mkv|webm|mov|m4v)$/i.test(name));
  const preferred = videos.find((name) => name === 'source.mp4') ?? videos[0];
  if (!preferred) throw new PipelineError('The download finished without a video file.');
  return path.join(destDir, preferred);
}
