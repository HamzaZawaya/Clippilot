import fs from 'node:fs/promises';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import multipart from '@fastify/multipart';
import { assertJwtSecret, config } from './config';
import { prisma, waitForDatabase } from './db';
import { HttpError } from './lib/errors';
import { getBoss, stopBoss } from './queue';
import { authRoutes } from './routes/auth';
import { clipRoutes } from './routes/clips';
import { jobRoutes } from './routes/jobs';
import './types';

async function main(): Promise<void> {
  const app = Fastify({
    logger: {
      redact: ['req.headers.authorization'],
      serializers: {
        req(request) {
          return { method: request.method, url: request.url.split('?')[0] };
        },
      },
    },
    // JSON job bodies stay small. Uploaded videos use the /upload route limit.
    bodyLimit: 1_000_000,
  });

  app.addHook('onSend', async (_request, reply, payload) => {
    reply.header('Referrer-Policy', 'no-referrer');
    reply.header('X-Content-Type-Options', 'nosniff');
    return payload;
  });

  app.setErrorHandler((err, request, reply) => {
    if (err instanceof HttpError) {
      return reply.code(err.statusCode).send({ error: err.message });
    }
    const statusCode =
      typeof err === 'object' && err !== null && 'statusCode' in err ? Number((err as { statusCode?: number }).statusCode) : undefined;
    const message = err instanceof Error ? err.message : 'Something went wrong.';
    if (statusCode && statusCode >= 400 && statusCode < 500) {
      return reply.code(statusCode).send({ error: message });
    }
    request.log.error(err);
    return reply.code(500).send({ error: 'Something went wrong.' });
  });

  await app.register(cors, { origin: true });
  await app.register(multipart, {
    limits: { fileSize: config.maxUploadBytes, files: 1, fields: 12 },
  });
  await app.register(jwt, { secret: assertJwtSecret() });
  app.decorate('authenticate', async (request, reply) => {
    try {
      await request.jwtVerify();
    } catch {
      return reply.code(401).send({ error: 'Sign in required.' });
    }
  });

  app.get('/api/health', async () => ({ ok: true }));
  await app.register(authRoutes, { prefix: '/api/auth' });
  await app.register(
    async (scope) => {
      scope.addHook('preHandler', scope.authenticate);
      await scope.register(jobRoutes, { prefix: '/jobs' });
    },
    { prefix: '/api' },
  );
  await app.register(
    async (scope) => {
      scope.addHook('preHandler', async (request, reply) => {
        if (!request.headers.authorization) {
          const token = (request.query as { token?: unknown }).token;
          if (typeof token === 'string' && token.length > 0) {
            request.headers.authorization = `Bearer ${token}`;
          }
        }
        await scope.authenticate(request, reply);
      });
      await scope.register(clipRoutes, { prefix: '/clips' });
    },
    { prefix: '/api' },
  );

  await waitForDatabase();
  await fs.mkdir(config.mediaDir, { recursive: true });
  await getBoss();
  await app.listen({ port: config.port, host: config.host });

  let closing = false;
  const shutdown = async () => {
    if (closing) return;
    closing = true;
    await app.close();
    await stopBoss();
    await prisma.$disconnect();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
