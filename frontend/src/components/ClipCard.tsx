import { useState } from 'react';
import { mediaUrl } from '../api/client';
import type { Clip } from '../api/types';
import { formatClock, signalRows } from '../lib/format';

export function ClipCard({ clip }: { clip: Clip }) {
  const [open, setOpen] = useState(false);
  const rows = signalRows(clip.reason?.components);
  const phrases = clip.reason?.speech?.phrases ?? [];
  const src = mediaUrl(clip.streamUrl);
  const download = mediaUrl(clip.downloadUrl);

  return (
    <article className="overflow-hidden rounded-3xl border border-line bg-panel">
      <div className="relative bg-black">
        <video
          className="aspect-[9/16] w-full bg-black object-contain"
          src={src}
          controls
          playsInline
          preload="metadata"
        />
        <span className="absolute left-3 top-3 rounded-full bg-ink/80 px-2 py-1 text-xs text-paper">#{clip.rank}</span>
      </div>
      <div className="space-y-3 p-4">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="font-display text-3xl leading-none text-lime">{clip.score.toFixed(2)}</p>
            <p className="mt-1 text-xs uppercase tracking-wide text-mist">score</p>
          </div>
          <p className="text-sm text-paper">
            {Math.round(clip.duration)}s
            <span className="mt-0.5 block text-xs text-mist">
              {formatClock(clip.startSec)}–{formatClock(clip.endSec)}
            </span>
          </p>
        </div>
        {clip.reason?.title ? <p className="text-sm text-paper">{clip.reason.title}</p> : null}
        <div className="flex flex-wrap gap-2 text-xs text-mist">
          {clip.reason?.captions ? <span className="rounded-full border border-line px-2 py-1">Captions</span> : null}
          {clip.reason?.layout ? <span className="rounded-full border border-line px-2 py-1">{clip.reason.layout}</span> : null}
        </div>
        <button type="button" onClick={() => setOpen((value) => !value)} className="text-sm text-lime" aria-expanded={open}>
          {open ? 'Hide why this was picked' : 'Why this was picked'}
        </button>
        {open ? (
          <div className="space-y-2 text-sm">
            {rows.length === 0 ? <p className="text-mist">No signal breakdown on this clip.</p> : null}
            {rows.map((row) => (
              <div key={row.label}>
                <div className="mb-1 flex justify-between text-xs text-mist">
                  <span>{row.label}</span>
                  <span>{row.value.toFixed(2)}</span>
                </div>
                <div className="h-1 overflow-hidden rounded-full bg-ink">
                  <div
                    className="h-full bg-paper"
                    style={{ width: `${Math.max(4, Math.min(100, Math.abs(row.value) * 100))}%` }}
                  />
                </div>
              </div>
            ))}
            {phrases.length > 0 ? <p className="text-mist">Heard: {phrases.join(', ')}</p> : null}
          </div>
        ) : null}
        <a
          href={download}
          className="inline-flex rounded-xl border border-line px-3 py-2 text-sm text-paper hover:border-lime hover:text-lime"
        >
          Download
        </a>
      </div>
    </article>
  );
}
