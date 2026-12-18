import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

export function AuthScreen({
  title,
  lede,
  children,
  footer,
}: {
  title: string;
  lede: string;
  children: ReactNode;
  footer: ReactNode;
}) {
  return (
    <div className="grid min-h-screen md:grid-cols-2">
      <aside className="relative hidden overflow-hidden border-r border-line bg-panel md:flex md:flex-col md:justify-between md:px-12 md:py-12">
        <div
          className="pointer-events-none absolute inset-y-0 left-0 w-8 opacity-40"
          style={{
            backgroundImage: 'radial-gradient(circle at 16px 18px, #10130e 7px, transparent 8px)',
            backgroundSize: '32px 36px',
          }}
        />
        <Link to="/" className="relative font-display text-2xl tracking-tight text-paper">
          ClipPilot
        </Link>
        <div className="relative max-w-md">
          <p className="font-display text-5xl leading-[1.05] text-paper">
            Paste a link.
            <span className="block text-lime">Keep the moments.</span>
          </p>
          <ol className="mt-8 space-y-3 text-mist">
            <li>1 — Drop in a VOD, or just the slice you care about.</li>
            <li>2 — ClipPilot finds the spikes worth posting.</li>
            <li>3 — Preview the vertical cuts and download them.</li>
          </ol>
        </div>
        <p className="relative text-sm text-mist">
          Moments by{' '}
          <a className="text-paper underline-offset-2 hover:underline" href="https://github.com/shreyassaw5394/clip-anything">
            clip-anything
          </a>
          , MIT.
        </p>
      </aside>
      <main className="flex items-center justify-center px-6 py-16">
        <div className="w-full max-w-sm">
          <p className="font-display text-3xl text-paper md:hidden">ClipPilot</p>
          <h1 className="mt-6 font-display text-4xl text-paper md:mt-0">{title}</h1>
          <p className="mt-2 text-mist">{lede}</p>
          <div className="mt-8">{children}</div>
          <p className="mt-6 text-sm text-mist">{footer}</p>
        </div>
      </main>
    </div>
  );
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
        <span className="text-paper">{label}</span>
        {hint ? <span className="text-mist">{hint}</span> : null}
      </span>
      {children}
    </label>
  );
}

export const fieldClass =
  'w-full rounded-xl border border-line bg-ink px-3 py-2.5 text-paper placeholder:text-mist/60';

export function SubmitButton({ pending, children }: { pending: boolean; children: ReactNode }) {
  return (
    <button
      type="submit"
      disabled={pending}
      className="w-full rounded-xl bg-lime px-4 py-3 font-medium text-ink transition hover:bg-white disabled:cursor-wait disabled:opacity-70"
    >
      {pending ? 'Working…' : children}
    </button>
  );
}
