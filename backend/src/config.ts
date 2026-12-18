function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

function intEnv(name: string, fallback: number, min: number, max: number): number {
  const raw = process.env[name];
  const n = raw == null || raw === '' ? fallback : Number(raw);
  if (!Number.isInteger(n) || n < min || n > max) {
    throw new Error(`${name} must be an integer from ${min} to ${max}`);
  }
  return n;
}

export const config = {
  databaseUrl: required('DATABASE_URL'),
  jwtSecret: process.env.JWT_SECRET ?? '',
  mediaDir: process.env.MEDIA_DIR || '/data',
  jobConcurrency: intEnv('JOB_CONCURRENCY', 1, 1, 4),
  port: intEnv('PORT', 3001, 1, 65535),
  host: process.env.HOST || '0.0.0.0',
  ytdlpBin: process.env.YT_DLP_BIN || 'yt-dlp',
  clipBin: process.env.CLIP_ANYTHING_BIN || 'clip-anything',
  clipWorkers: intEnv('CLIP_WORKERS', 2, 1, 8),
  /** tiny.en finishes captions much sooner. base.en is slower and a bit more accurate. */
  whisperModel: process.env.WHISPER_MODEL || 'tiny.en',
  /** Whole-video downloads longer than this are rejected. A start/end slice is still allowed. */
  maxFullVideoSec: 6 * 60 * 60,
  /** Uploaded videos the user already has. Default 8 GB. */
  maxUploadBytes: intEnv('MAX_UPLOAD_BYTES', 8 * 1024 * 1024 * 1024, 1, 64 * 1024 * 1024 * 1024),
};

export function assertJwtSecret(): string {
  if (config.jwtSecret.length < 16) {
    throw new Error('JWT_SECRET must be at least 16 characters');
  }
  return config.jwtSecret;
}
