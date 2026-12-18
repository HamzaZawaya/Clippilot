import path from 'node:path';
import { config } from '../config';

export function jobDir(jobId: string): string {
  return path.join(config.mediaDir, 'jobs', jobId);
}

export function clipsDir(jobId: string): string {
  return path.join(jobDir(jobId), 'clips');
}

/** Resolve a clip filename and refuse anything that escapes the clips folder. */
export function clipFile(jobId: string, filename: string): string | null {
  const root = path.resolve(clipsDir(jobId));
  const full = path.resolve(root, filename);
  if (full !== root && !full.startsWith(root + path.sep)) return null;
  if (path.basename(full) !== filename) return null;
  return full;
}
