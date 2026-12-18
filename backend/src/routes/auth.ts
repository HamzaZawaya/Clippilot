import type { FastifyInstance } from 'fastify';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../db';
import { HttpError } from '../lib/errors';

const credentials = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(72),
});

const DUMMY_HASH = '$2a$12$IABE9MidYOyNqCCkxO5s0OVXmM5LgQ2Vp3pIKle.ZxXsIJj3MdKDW';

function tokenFor(app: FastifyInstance, user: { id: string; email: string }): string {
  return app.jwt.sign({ sub: user.id, email: user.email }, { expiresIn: '7d' });
}

export async function authRoutes(app: FastifyInstance): Promise<void> {
  app.post('/register', async (request, reply) => {
    const parsed = credentials.safeParse(request.body);
    if (!parsed.success) {
      const passwordIssue = parsed.error.issues.find((issue) => issue.path[0] === 'password');
      throw new HttpError(400, passwordIssue?.message || 'Enter a valid email and a password of at least 8 characters.');
    }
    const email = parsed.data.email.toLowerCase();
    const passwordHash = await bcrypt.hash(parsed.data.password, 12);
    try {
      const user = await prisma.user.create({ data: { email, passwordHash } });
      return reply.code(201).send({ token: tokenFor(app, user), user: { id: user.id, email: user.email } });
    } catch (err) {
      if (isUnique(err)) throw new HttpError(409, 'An account with that email already exists.');
      throw err;
    }
  });

  app.post('/login', async (request) => {
    const parsed = credentials.safeParse(request.body);
    if (!parsed.success) throw new HttpError(400, 'Enter your email and password.');
    const email = parsed.data.email.toLowerCase();
    const user = await prisma.user.findUnique({ where: { email } });
    const hash = user?.passwordHash ?? DUMMY_HASH;
    const matches = await bcrypt.compare(parsed.data.password, hash);
    if (!user || !matches) throw new HttpError(401, 'Email or password is wrong.');
    return { token: tokenFor(app, user), user: { id: user.id, email: user.email } };
  });

  app.get('/me', { preHandler: app.authenticate }, async (request) => {
    return { user: { id: request.user.sub, email: request.user.email } };
  });
}

function isUnique(err: unknown): boolean {
  return typeof err === 'object' && err !== null && 'code' in err && (err as { code: string }).code === 'P2002';
}
