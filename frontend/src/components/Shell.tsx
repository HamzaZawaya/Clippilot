import { useState } from 'react';
import { Link, Outlet } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';

export function Shell() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);

  return (
    <div className="min-h-screen">
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-lime text-sm font-semibold text-ink">C</span>
            <span className="font-display text-xl tracking-tight">ClipPilot</span>
          </Link>
          <div className="flex items-center gap-3 text-sm">
            <span className="hidden text-mist sm:inline">{user?.email}</span>
            <button
              type="button"
              onClick={() => setOpen((value) => !value)}
              className="rounded-lg border border-line px-3 py-1.5 text-paper sm:hidden"
              aria-expanded={open}
            >
              Menu
            </button>
            <button type="button" onClick={logout} className="hidden rounded-lg border border-line px-3 py-1.5 text-paper hover:border-mist sm:inline">
              Sign out
            </button>
          </div>
        </div>
        {open ? (
          <div className="space-y-3 border-t border-line px-4 py-3 text-sm sm:hidden">
            <p className="text-mist">{user?.email}</p>
            <button type="button" onClick={logout} className="rounded-lg border border-line px-3 py-1.5 text-paper">
              Sign out
            </button>
          </div>
        ) : null}
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <Outlet />
      </main>
      <footer className="mx-auto max-w-6xl px-4 pb-10 text-xs text-mist sm:px-6">
        Clips are cut locally by{' '}
        <a className="text-paper underline-offset-2 hover:underline" href="https://github.com/shreyassaw5394/clip-anything">
          clip-anything
        </a>{' '}
        (MIT, Ship at Midnight). Captions are automatic and can mishear words — read them before you post.
      </footer>
    </div>
  );
}
