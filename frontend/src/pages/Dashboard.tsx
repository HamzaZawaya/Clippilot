import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client';
import { JobForm } from '../components/JobForm';
import { ProgressBar, StatusChip } from '../components/StatusChip';
import { formatClock, isActiveStatus, timeAgo } from '../lib/format';

export function Dashboard() {
  const navigate = useNavigate();
  const jobs = useQuery({
    queryKey: ['jobs'],
    queryFn: api.jobs,
    refetchInterval: (query) => {
      const list = query.state.data?.jobs ?? [];
      return list.some((job) => isActiveStatus(job.status)) ? 2000 : false;
    },
  });

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[380px_1fr]">
      <JobForm onCreated={(id) => navigate(`/jobs/${id}`)} />
      <section>
        <div className="mb-4 flex items-baseline justify-between">
          <h2 className="font-display text-3xl">Recent jobs</h2>
          <p className="text-sm text-mist">{jobs.data ? `${jobs.data.jobs.length} shown` : ''}</p>
        </div>
        {jobs.isLoading ? <p className="text-mist">Loading jobs…</p> : null}
        {jobs.isError ? <p className="text-coral">Could not load jobs.</p> : null}
        {jobs.data && jobs.data.jobs.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-line px-6 py-12 text-mist">
            Nothing here yet. Paste a link and ClipPilot will pull the moments worth posting.
          </div>
        ) : null}
        <ul className="space-y-3">
          {jobs.data?.jobs.map((job) => {
            const section =
              job.startTime != null || job.endTime != null
                ? `${job.startTime != null ? formatClock(job.startTime) : '0:00'}–${job.endTime != null ? formatClock(job.endTime) : 'end'}`
                : 'Full video';
            return (
              <li key={job.id}>
                <Link
                  to={`/jobs/${job.id}`}
                  className="block rounded-2xl border border-line bg-panel px-4 py-4 transition hover:border-mist"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-paper">{job.videoTitle || 'Reading the link…'}</p>
                      <p className="mt-1 truncate text-xs text-mist" title={job.sourceUrl}>
                        {job.sourceUrl}
                      </p>
                    </div>
                    <StatusChip status={job.status} />
                  </div>
                  <p className="mt-3 text-xs text-mist">
                    {job.clipCount} clips · {job.minDuration}–{job.maxDuration}s · {section}
                    {job.preset ? ` · ${job.preset}` : ''} · {timeAgo(job.createdAt)}
                    {job.status === 'done' ? ` · ${job.clipsReady} ready` : ''}
                  </p>
                  {isActiveStatus(job.status) ? (
                    <div className="mt-3">
                      <ProgressBar value={job.progress} />
                    </div>
                  ) : null}
                  {job.status === 'failed' && job.error ? <p className="mt-3 text-sm text-coral">{job.error}</p> : null}
                </Link>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
