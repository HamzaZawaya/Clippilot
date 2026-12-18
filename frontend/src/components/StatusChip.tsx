import { isActiveStatus, STATUS_LABEL } from '../lib/format';

export function StatusChip({ status }: { status: string }) {
  const active = isActiveStatus(status);
  const failed = status === 'failed';
  const ready = status === 'done';
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
        failed
          ? 'border-coral/40 bg-coral/10 text-coral'
          : ready
            ? 'border-lime/40 bg-lime/15 text-lime'
            : 'border-line bg-ink text-paper'
      }`}
    >
      {active ? <span className="live-dot h-1.5 w-1.5 rounded-full bg-lime" /> : null}
      {STATUS_LABEL[status] ?? status}
    </span>
  );
}

export function ProgressBar({ value }: { value: number }) {
  const width = Math.max(0, Math.min(100, value));
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-ink" role="progressbar" aria-valuenow={width} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full bg-lime transition-[width] duration-500" style={{ width: `${width}%` }} />
    </div>
  );
}
