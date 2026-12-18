export function formatClock(totalSeconds: number): string {
  const seconds = Math.max(0, Math.round(totalSeconds));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remain = seconds % 60;
  const mm = String(minutes).padStart(2, '0');
  const ss = String(remain).padStart(2, '0');
  if (hours > 0) return `${hours}:${mm}:${ss}`;
  return `${minutes}:${ss}`;
}

export function timeAgo(iso: string): string {
  const delta = Date.now() - new Date(iso).getTime();
  const minutes = Math.round(delta / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.round(hours / 24);
  return `${days} day ago`;
}

export function isActiveStatus(status: string): boolean {
  return status === 'queued' || status === 'downloading' || status === 'clipping';
}

export const STATUS_LABEL: Record<string, string> = {
  queued: 'Queued',
  downloading: 'Downloading',
  clipping: 'Clipping',
  done: 'Ready',
  failed: 'Failed',
};

export const PRESETS = [
  { id: 'shooter', label: 'Shooter', hint: 'Fights and clutches' },
  { id: 'racing', label: 'Racing', hint: 'Passes and crashes' },
  { id: 'sports', label: 'Sports', hint: 'Goals and hits' },
  { id: 'horror', label: 'Horror', hint: 'Quiet, then the burst' },
  { id: 'story', label: 'Story', hint: 'Talk and reveals' },
  { id: 'funny', label: 'Funny', hint: 'Reactions and fails' },
] as const;

const SIGNAL_LABELS: Record<string, string> = {
  loud: 'Loudness',
  onset: 'Hits',
  motion: 'Motion',
  agree: 'Together',
  card: 'Static card',
  speech: 'Speech',
  voice: 'Voice',
  evidence: 'Action',
  impact: 'Impact',
  fade: 'Fade',
  stinger: 'Stinger',
};

const HIDDEN_SIGNALS = new Set(['rel_score', 'cleared_bar', 'streak']);

export function signalRows(components: Record<string, number> | undefined): { label: string; value: number }[] {
  if (!components) return [];
  return Object.entries(components)
    .filter(([key, value]) => !HIDDEN_SIGNALS.has(key) && Number.isFinite(value))
    .map(([key, value]) => ({ label: SIGNAL_LABELS[key] ?? key, value }))
    .sort((a, b) => Math.abs(b.value) - Math.abs(a.value))
    .slice(0, 4);
}
