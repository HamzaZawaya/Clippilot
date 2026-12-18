import path from 'node:path';
import { PipelineError } from '../lib/errors';
import { runCommand } from '../lib/spawn';

const VIDEO_NAME = /^source\.(mp4|mkv|webm|mov|m4v)$/i;

export async function findUploadedSource(dir: string): Promise<string> {
  const { readdir } = await import('node:fs/promises');
  const names = await readdir(dir);
  const match = names.find((name) => VIDEO_NAME.test(name));
  if (!match) throw new PipelineError('The uploaded video is missing. Send the file again.');
  return path.join(dir, match);
}

export async function probeFile(filePath: string): Promise<{ durationSec: number }> {
  const result = await runCommand(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'json', filePath],
    { timeoutMs: 60_000 },
  );
  if (result.code !== 0) throw new PipelineError('That file could not be read as a video.');
  let duration = Number.NaN;
  try {
    const data = JSON.parse(result.stdout) as { format?: { duration?: string } };
    duration = Number(data.format?.duration);
  } catch {
    duration = Number.NaN;
  }
  if (!Number.isFinite(duration) || duration <= 0) {
    throw new PipelineError('Could not read the length of that video.');
  }
  return { durationSec: duration };
}

/** Copy a time range out of a local file. `lengthSec` is how long the piece should be. */
export async function trimFile(input: string, output: string, startSec: number, lengthSec: number): Promise<void> {
  const result = await runCommand(
    'ffmpeg',
    [
      '-y',
      '-i',
      input,
      '-ss',
      String(startSec),
      '-t',
      String(lengthSec),
      '-c',
      'copy',
      '-avoid_negative_ts',
      'make_zero',
      output,
    ],
    { timeoutMs: 60 * 60 * 1000 },
  );
  if (result.code !== 0) throw new PipelineError('Could not cut that section out of the video.');
}
