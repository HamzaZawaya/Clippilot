import { stripDecorations } from './text';

/** Latest `[download] 42.0%` in a yt-dlp chunk, if any. */
export function parseDownloadPercent(chunk: string): number | null {
  const matches = chunk.match(/\[download\]\s+(\d+(?:\.\d+)?)%/g);
  if (!matches || matches.length === 0) return null;
  const last = matches[matches.length - 1].match(/(\d+(?:\.\d+)?)%/);
  if (!last) return null;
  const value = Number(last[1]);
  return Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : null;
}

const STAGE_FLOOR: Record<string, number> = {
  probe: 4,
  audio: 16,
  video: 36,
  score: 58,
  speech: 70,
  render: 80,
};

/**
 * Best-effort percent (0–100) from clip-anything's stderr.
 * `--json` turns the rich progress UI off, so this often returns null and the
 * worker falls back to watching rendered files.
 */
export function parseClipProgress(chunk: string): number | null {
  const text = stripDecorations(chunk).toLowerCase();
  let best: number | null = null;
  for (const [stage, floor] of Object.entries(STAGE_FLOOR)) {
    const at = text.lastIndexOf(stage);
    if (at === -1) continue;
    const window = text.slice(at, at + 90);
    const fraction = window.match(/(\d+)\s*\/\s*(\d+)/);
    let value = floor;
    if (fraction) {
      const done = Number(fraction[1]);
      const total = Number(fraction[2]);
      if (total > 0) value = floor + Math.min(1, done / total) * 14;
    }
    best = Math.max(best ?? 0, Math.min(99, value));
  }
  return best;
}
