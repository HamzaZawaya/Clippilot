export type JobStatus = 'queued' | 'downloading' | 'clipping' | 'done' | 'failed';

export type Preset = 'shooter' | 'racing' | 'sports' | 'horror' | 'story' | 'funny';

export type ClipReason = {
  title?: string | null;
  layout?: string | null;
  captions?: boolean;
  peakSec?: number | null;
  components?: Record<string, number>;
  speech?: { phrases?: string[]; shouts?: string[] };
};

export type JobSummary = {
  id: string;
  sourceUrl: string;
  uploaded: boolean;
  videoTitle: string | null;
  clipCount: number;
  minDuration: number;
  maxDuration: number;
  startTime: number | null;
  endTime: number | null;
  preset: string | null;
  status: JobStatus;
  progress: number;
  error: string | null;
  createdAt: string;
  updatedAt: string;
  clipsReady: number;
};

export type Clip = {
  id: string;
  rank: number;
  filename: string;
  startSec: number;
  endSec: number;
  duration: number;
  score: number;
  reason: ClipReason;
  createdAt: string;
  streamUrl: string;
  downloadUrl: string;
};

export type JobDetail = JobSummary & { clips: Clip[] };

export type CreateJobInput = {
  url: string;
  clipCount: number;
  minDuration: number;
  maxDuration: number;
  startTime?: string | null;
  endTime?: string | null;
  preset?: Preset | null;
};

export type AuthUser = { id: string; email: string };

export type AuthResponse = { token: string; user: AuthUser };
