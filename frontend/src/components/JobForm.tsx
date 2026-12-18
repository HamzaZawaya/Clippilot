import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ApiError, api } from '../api/client';
import type { Preset } from '../api/types';
import { PRESETS } from '../lib/format';
import { Field, fieldClass } from './AuthScreen';

export function JobForm({ onCreated }: { onCreated: (id: string) => void }) {
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<'link' | 'file'>('link');
  const [url, setUrl] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [clipCount, setClipCount] = useState(10);
  const [minDuration, setMinDuration] = useState(15);
  const [maxDuration, setMaxDuration] = useState(45);
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [preset, setPreset] = useState<Preset | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploadPct, setUploadPct] = useState<number | null>(null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    if (minDuration > maxDuration) {
      setFormError('Minimum duration cannot be longer than the maximum.');
      return;
    }
    if (mode === 'file' && !file) {
      setFormError('Choose a video file.');
      return;
    }
    const shared = {
      clipCount,
      minDuration,
      maxDuration,
      startTime: startTime.trim() || null,
      endTime: endTime.trim() || null,
      preset,
    };
    setBusy(true);
    try {
      const job =
        mode === 'file' && file
          ? await api.uploadJob(file, shared, setUploadPct)
          : await api.createJob({ ...shared, url: url.trim() });
      void queryClient.invalidateQueries({ queryKey: ['jobs'] });
      setUrl('');
      setFile(null);
      onCreated(job.id);
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Could not start that job.');
    } finally {
      setBusy(false);
      setUploadPct(null);
    }
  }

  const buttonLabel = uploadPct != null ? `Uploading ${uploadPct}%` : busy ? 'Starting…' : 'Make clips';

  return (
    <form onSubmit={onSubmit} className="space-y-5 rounded-3xl border border-line bg-panel p-5 shadow-lift">
      <div>
        <h2 className="font-display text-3xl text-paper">New job</h2>
        <p className="mt-1 text-sm text-mist">Paste a link, or use a video you already downloaded.</p>
      </div>

      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Video source">
        <button
          type="button"
          aria-pressed={mode === 'link'}
          onClick={() => setMode('link')}
          className={`rounded-xl border px-3 py-2 text-sm ${mode === 'link' ? 'border-lime bg-lime text-ink' : 'border-line text-paper'}`}
        >
          Link
        </button>
        <button
          type="button"
          aria-pressed={mode === 'file'}
          onClick={() => setMode('file')}
          className={`rounded-xl border px-3 py-2 text-sm ${mode === 'file' ? 'border-lime bg-lime text-ink' : 'border-line text-paper'}`}
        >
          Video file
        </button>
      </div>

      {mode === 'link' ? (
        <Field label="Video link">
          <input
            className={fieldClass}
            type="url"
            required
            placeholder="https://"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            autoComplete="off"
          />
        </Field>
      ) : (
        <Field label="Video file" hint="mp4, mkv, webm, mov">
          <input
            className={`${fieldClass} file:mr-3 file:rounded-lg file:border-0 file:bg-lime file:px-3 file:py-1.5 file:text-sm file:text-ink`}
            type="file"
            required
            accept="video/mp4,video/webm,video/quicktime,.mp4,.mkv,.webm,.mov,.m4v"
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
          />
          {file ? <span className="mt-2 block text-xs text-mist">{file.name} · {formatBytes(file.size)}</span> : null}
        </Field>
      )}

      <div className="grid grid-cols-3 gap-3">
        <Field label="Clips" hint="1–20">
          <input
            className={fieldClass}
            type="number"
            min={1}
            max={20}
            required
            value={clipCount}
            onChange={(event) => setClipCount(Number(event.target.value))}
          />
        </Field>
        <Field label="Min s">
          <input
            className={fieldClass}
            type="number"
            min={0}
            max={120}
            required
            value={minDuration}
            onChange={(event) => setMinDuration(Number(event.target.value))}
          />
        </Field>
        <Field label="Max s">
          <input
            className={fieldClass}
            type="number"
            min={10}
            max={180}
            required
            value={maxDuration}
            onChange={(event) => setMaxDuration(Number(event.target.value))}
          />
        </Field>
      </div>
      <p className="text-sm text-mist">
        Looking for clips between {minDuration === 0 ? 'a second' : `${minDuration}s`} and {maxDuration}s. Defaults match a short post: 15–45. 0 means as short as a second.
      </p>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Start" hint="optional">
          <input
            className={fieldClass}
            placeholder="40:00"
            value={startTime}
            onChange={(event) => setStartTime(event.target.value)}
            inputMode="numeric"
          />
        </Field>
        <Field label="End" hint="optional">
          <input
            className={fieldClass}
            placeholder="1:20:00"
            value={endTime}
            onChange={(event) => setEndTime(event.target.value)}
            inputMode="numeric"
          />
        </Field>
      </div>
      <p className="text-sm text-mist">
        {mode === 'file'
          ? 'This is the fast path on a long file. A start and end scans only that part.'
          : 'This is the fast path on a long video. A start and end downloads and scans only that part.'}
      </p>

      <fieldset>
        <legend className="mb-2 text-sm text-paper">What to look for</legend>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Preset">
          {PRESETS.map((item) => {
            const on = preset === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={on}
                title={item.hint}
                onClick={() => setPreset(on ? null : item.id)}
                className={`rounded-full border px-3 py-1.5 text-sm ${
                  on ? 'border-lime bg-lime text-ink' : 'border-line text-paper hover:border-mist'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-sm text-mist">{preset ? PRESETS.find((item) => item.id === preset)?.hint : 'No preset — rank the loudest, busiest moments.'}</p>
      </fieldset>

      {formError ? (
        <p className="rounded-xl border border-coral/40 bg-coral/10 px-3 py-2 text-sm text-coral" role="alert">
          {formError}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={busy}
        className="w-full rounded-xl bg-lime px-4 py-3 font-medium text-ink transition hover:bg-white disabled:cursor-wait disabled:opacity-70"
      >
        {buttonLabel}
      </button>
    </form>
  );
}

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}
