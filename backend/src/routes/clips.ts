import fs from 'node:fs';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { prisma } from '../db';
import { clipFile } from '../lib/paths';
import { parseRange } from '../lib/range';

export async function clipRoutes(app: FastifyInstance): Promise<void> {
  app.get('/:id/stream', async (request, reply) => {
    const clip = await ownedClip(request.user.sub, (request.params as { id: string }).id);
    if (!clip) return reply.code(404).send({ error: 'Clip not found.' });
    const filePath = clipFile(clip.jobId, clip.filename);
    if (!filePath || !fs.existsSync(filePath)) return reply.code(404).send({ error: 'Clip file is missing.' });
    return sendMedia(request, reply, filePath);
  });

  app.get('/:id/download', async (request, reply) => {
    const clip = await ownedClip(request.user.sub, (request.params as { id: string }).id);
    if (!clip) return reply.code(404).send({ error: 'Clip not found.' });
    const filePath = clipFile(clip.jobId, clip.filename);
    if (!filePath || !fs.existsSync(filePath)) return reply.code(404).send({ error: 'Clip file is missing.' });
    const name = `clip-${String(clip.rank).padStart(2, '0')}.mp4`;
    return sendMedia(request, reply, filePath, name);
  });
}

async function ownedClip(userId: string, clipId: string) {
  return prisma.clip.findFirst({
    where: { id: clipId, job: { userId } },
    select: { id: true, jobId: true, filename: true, rank: true },
  });
}

function sendMedia(request: FastifyRequest, reply: FastifyReply, filePath: string, downloadName?: string) {
  const size = fs.statSync(filePath).size;
  reply.header('Accept-Ranges', 'bytes');
  reply.header('Content-Type', 'video/mp4');
  reply.header('Cache-Control', 'private, max-age=3600');
  reply.header('Content-Disposition', downloadName ? `attachment; filename="${downloadName}"` : 'inline');

  const header = request.headers.range;
  if (!header || header.includes(',')) {
    reply.header('Content-Length', size);
    return reply.send(fs.createReadStream(filePath));
  }

  const range = parseRange(header, size);
  if (range === 'unsatisfiable') {
    reply.code(416);
    reply.header('Content-Range', `bytes */${size}`);
    return reply.send({ error: 'Range not satisfiable.' });
  }
  if (!range) {
    reply.header('Content-Length', size);
    return reply.send(fs.createReadStream(filePath));
  }

  reply.code(206);
  reply.header('Content-Range', `bytes ${range.start}-${range.end}/${size}`);
  reply.header('Content-Length', range.end - range.start + 1);
  return reply.send(fs.createReadStream(filePath, { start: range.start, end: range.end }));
}
