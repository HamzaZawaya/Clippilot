# API + worker image. The worker command overrides CMD.
# clip-anything (MIT, Ship at Midnight) is installed from PyPI with captions.

FROM node:20-bookworm-slim AS deps
WORKDIR /app
ENV DATABASE_URL=postgresql://clippilot:clippilot@db:5432/clippilot
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci --omit=dev && npx prisma generate

FROM node:20-bookworm-slim AS build
WORKDIR /app
ENV DATABASE_URL=postgresql://clippilot:clippilot@db:5432/clippilot
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci && npx prisma generate
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

FROM node:20-bookworm-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    ca-certificates \
    curl \
    python3 \
    openssl \
    libgomp1 \
  && rm -rf /var/lib/apt/lists/*

RUN curl -LsSf https://astral.sh/uv/install.sh | sh
ENV PATH="/root/.local/bin:${PATH}"

RUN curl -L https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp -o /usr/local/bin/yt-dlp \
  && chmod a+x /usr/local/bin/yt-dlp

# Whisper weights are fetched once at build time so a job never stops to ask.
ENV HF_HOME=/opt/hf \
    HUGGINGFACE_HUB_CACHE=/opt/hf \
    XDG_CACHE_HOME=/opt/cache

RUN uv tool install "clip-anything[captions]" \
 && PY="$(find /root/.local/share/uv/tools/clip-anything/bin -name 'python*' \( -type f -o -type l \) | head -n 1)" \
 && echo "whisper python: $PY" \
 && test -n "$PY" \
 && "$PY" -c "from faster_whisper import WhisperModel; WhisperModel('tiny.en', device='cpu', compute_type='int8'); WhisperModel('base.en', device='cpu', compute_type='int8')"

WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/prisma ./prisma
COPY package.json ./
COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
COPY start-all.sh /app/start-all.sh
RUN sed -i 's/\r$//' /usr/local/bin/docker-entrypoint.sh /app/start-all.sh \
  && chmod +x /usr/local/bin/docker-entrypoint.sh /app/start-all.sh

ENV MEDIA_DIR=/data \
    PORT=3001 \
    NODE_ENV=production

EXPOSE 3001
ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["sh", "/app/start-all.sh"]
