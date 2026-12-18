import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client';
import { ClipCard } from '../components/ClipCard';
import { ProgressBar, StatusChip } from '../components/StatusChip';
import { formatClock, isActiveStatus, STATUS_LABEL } from '../lib/format';

export function JobDetail() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const job = useQuery({
    queryKey: ['job', id],
    queryFn: () => api.job(id),
    enabled: Boolean(id),
    refetchInterval: (query) => (query.state.data && isActiveStatus(query.state.data.status) ? 2000 : false),
  });

  const remove = useMutation({
    mutationFn: () => api.deleteJob(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['jobs'] });
      navigate('/');
    },
  });

  if (job.isLoading) return <p className="text-mist">Loading job…</p>;
  if (job.isError || !job.data) {
    return (
      <div className="space-y-3">
        <p className="text-coral">That job is not on this account.</p>
        <Link className="text-lime" to="/">
          Back to jobs
        </Link>
      </div>
    );
  }

  const data = job.data;
  const running = isActiveStatus(data.status);
  const stage =
    data.status === 'downloading'
      ? data.uploaded
        ? 'Preparing your video'
        : 'Downloading the video'
      : data.status === 'clipping'
        ? 'Finding moments and rendering'
        : data.status === 'queued'
          ? 'Waiting for the worker'
          : STATUS_LABEL[data.status];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <Link to="/" className="text-sm text-mist hover:text-paper">
            ← Jobs
          </Link>
          <h1 className="mt-2 font-display text-4xl leading-tight text-paper">{data.videoTitle || 'Untitled video'}</h1>
          <p className="mt-2 break-all text-sm text-mist">{data.sourceUrl}</p>
          <p className="mt-2 text-sm text-mist">
            {data.clipCount} clips · {data.minDuration}–{data.maxDuration}s
            {data.preset ? ` · ${data.preset}` : ''}
            {data.startTime != null || data.endTime != null
              ? ` · ${data.startTime != null ? formatClock(data.startTime) : '0:00'}–${data.endTime != null ? formatClock(data.endTime) : 'end'}`
              : ''}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <StatusChip status={data.status} />
          <button
            type="button"
            className="rounded-xl border border-line px-3 py-2 text-sm text-paper hover:border-coral hover:text-coral disabled:opacity-60"
            disabled={remove.isPending}
            onClick={() => {
              if (window.confirm('Delete this job and its clips?')) remove.mutate();
            }}
          >
            {remove.isPending ? 'Deleting…' : 'Delete'}
          </button>
        </div>
      </div>

      {running ? (
        <section className="rounded-3xl border border-line bg-panel p-5">
          <div className="mb-3 flex items-baseline justify-between">
            <p className="text-paper">{stage}</p>
            <p className="font-display text-2xl text-lime">{data.progress}%</p>
          </div>
          <ProgressBar value={data.progress} />
          <p className="mt-3 text-sm text-mist">
            {data.uploaded
              ? 'This page checks in every couple of seconds.'
              : 'This page checks in every couple of seconds. A long VOD can take a while.'}
          </p>
        </section>
      ) : null}

      {data.status === 'failed' ? (
        <section className="rounded-3xl border border-coral/40 bg-coral/10 p-5 text-coral" role="alert">
          {data.error || 'This job failed.'}
        </section>
      ) : null}

      {remove.isError ? <p className="text-sm text-coral">Could not delete that job.</p> : null}

      {data.status === 'done' ? (
        data.clips.length > 0 ? (
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data.clips.map((clip) => (
              <ClipCard key={clip.id} clip={clip} />
            ))}
          </section>
        ) : (
          <p className="text-mist">The job finished without any clips.</p>
        )
      ) : null}
    </div>
  );
}
