# ClipPilot

Paste a video link, choose how many clips and how long they should be, and get the best moments back as vertical 1080×1920 files.

ClipPilot is a small multi-user web app around [clip-anything](https://github.com/shreyassaw5394/clip-anything) (MIT, Copyright (c) 2026 Ship at Midnight). Scoring stays on the machine: no API keys and no per-video fee. The only cost is CPU time. Captions, when speech is found, come from a local Whisper model that is downloaded once when the image is built.

## What you get

- Accounts. Every job and clip is scoped to the signed-in user.
- A job form: URL, clip count, min/max length (defaults 15s and 45s), optional start/end (`40:00` or `1:20:00`), and a preset (`shooter`, `racing`, `sports`, `horror`, `story`, `funny`).
- A worker that checks the link with yt-dlp, downloads the video (or just the slice you asked for), then runs clip-anything.
- In-browser preview with HTTP range requests, plus a per-clip download.
- The source video is deleted after a successful job. Rendered clips stay on the media volume.

## Run it

Docker is the way this is meant to run. From this folder:

```bash
docker compose up --build
```

Then open http://localhost:3000.

That starts Postgres, the API, the worker, and the web UI. The first build is slow: it installs ffmpeg, yt-dlp, clip-anything (with captions), and the Whisper `base.en` weights so a job never stops to ask permission.

Copy `.env.example` to `.env` and change `JWT_SECRET` before anyone else can reach the server. `docker compose up` works without that file; the compose file uses a dev-only secret until you set one.

Useful commands:

```bash
docker compose logs -f worker
docker compose down
```

`docker compose down` keeps the database and the clips. Add `-v` only when you mean to delete both.

## How a job moves

`queued` → `downloading` → `clipping` → `done`, or `failed` with a short reason.

- A link yt-dlp cannot read fails immediately.
- Exit code 1 from clip-anything (nothing cleared the action bar) becomes: "No moments cleared the action bar — try a different section or a shorter minimum duration."
- Videos longer than 6 hours need a start and end, so a full VOD is not downloaded by accident.
- The page polls `GET /api/jobs/:id` every 2 seconds while a job is running.

## Layout

```
clippilot/
├── docker-compose.yml
├── backend/          Fastify, Prisma, pg-boss worker
└── frontend/         React, Vite, TanStack Query
```

Job files live in the `media` Docker volume at `/data/jobs/<id>/`. Postgres data is the `pgdata` volume. The queue is pg-boss, in the same database, so there is no Redis.

## API

| Method | Path | |
|---|---|---|
| POST | `/api/auth/register` | email + password → JWT |
| POST | `/api/auth/login` | → JWT |
| GET | `/api/auth/me` | current user |
| POST | `/api/jobs` | create and enqueue |
| GET | `/api/jobs` | your jobs, newest first |
| GET | `/api/jobs/:id` | status, progress, clips |
| DELETE | `/api/jobs/:id` | delete the job and its files |
| GET | `/api/clips/:id/stream` | mp4, range requests for `<video>` |
| GET | `/api/clips/:id/download` | attachment |

Clip URLs accept the same JWT as `Authorization: Bearer` or as `?token=`, because a `<video>` tag cannot set a header. Responses send `Referrer-Policy: no-referrer`. Another user's id returns 404.

## Check it

1. `docker compose up --build` — db, api, worker, and web come up healthy.
2. Register two users in the UI.
3. As user A, submit a short public gameplay link (~10–15 min), count 3, 15–45s. It should move queued → downloading → clipping → done. Preview a clip, download one, and confirm it plays (1080×1920; captions burned in when speech was found).
4. Submit the same link with a 5-minute start and end. The download should be much shorter.
5. A garbage URL should fail with a clear message. A calm, static video should say nothing cleared the action bar, not crash the worker.
6. As user B, open user A's job id or clip stream. You should get 404.

## Develop without the full image

You still need Postgres, ffmpeg, yt-dlp, and clip-anything on your PATH.

```bash
docker compose up db -d
cd backend
npm install
set DATABASE_URL=postgresql://clippilot:clippilot@localhost:5432/clippilot
set JWT_SECRET=dev-only-change-this-secret
set MEDIA_DIR=C:\Users\talha\Desktop\clipping\clippilot\data
npx prisma migrate deploy
npm run dev
npm run dev:worker
```

In another terminal:

```bash
cd frontend
npm install
npm run dev
```

The Vite server proxies `/api` to port 3001. Tests that don't need the database:

```bash
cd backend
npm test
```

## Not in v1

GPU workers, live SSE progress, generated post captions and hashtags, auto-posting, Twitch chat ranking, Ollama re-ranking, quotas, and billing.
