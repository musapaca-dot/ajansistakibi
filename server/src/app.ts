import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import jwt from '@fastify/jwt';
import multipart from '@fastify/multipart';
import fstatic from '@fastify/static';
import { existsSync } from 'node:fs';
import { ZodError } from 'zod';
import { config } from './config.js';
import { HttpError } from './lib/auth.js';
import authRoutes from './routes/auth.js';
import orgRoutes from './routes/org.js';
import jobRoutes from './routes/jobs.js';
import taskRoutes from './routes/tasks.js';
import timeRoutes from './routes/time.js';
import capacityRoutes from './routes/capacity.js';
import assetRoutes from './routes/assets.js';
import publicRoutes from './routes/public.js';
import dashboardRoutes from './routes/dashboard.js';

export async function buildApp(opts: { logger?: boolean } = {}) {
  const app = Fastify({ logger: opts.logger ?? false, bodyLimit: 5 * 1024 * 1024 });

  await app.register(cookie);
  await app.register(jwt, { secret: config.jwtSecret, cookie: { cookieName: 'oturum', signed: false } });
  await app.register(multipart, { limits: { fileSize: config.maxUploadMb * 1024 * 1024 } });

  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof ZodError) {
      return reply.code(400).send({ error: 'Geçersiz veri', details: err.issues.map((i) => `${i.path.join('.')}: ${i.message}`) });
    }
    if (err instanceof HttpError) return reply.code(err.status).send({ error: err.message });
    const pg = err as { code?: string };
    if (pg.code === '23505') return reply.code(409).send({ error: 'Bu kayıt zaten var' });
    if (pg.code === '23503') return reply.code(400).send({ error: 'İlişkili kayıt bulunamadı' });
    const status = (err as { statusCode?: number }).statusCode ?? 500;
    if (status >= 500) app.log.error(err);
    return reply.code(status).send({ error: status >= 500 ? 'Sunucu hatası' : (err as Error).message });
  });

  app.get('/api/health', async () => ({ ok: true }));

  await app.register(authRoutes, { prefix: '/api' });
  await app.register(orgRoutes, { prefix: '/api' });
  await app.register(jobRoutes, { prefix: '/api' });
  await app.register(taskRoutes, { prefix: '/api' });
  await app.register(timeRoutes, { prefix: '/api' });
  await app.register(capacityRoutes, { prefix: '/api' });
  await app.register(assetRoutes, { prefix: '/api' });
  await app.register(publicRoutes, { prefix: '/api' });
  await app.register(dashboardRoutes, { prefix: '/api' });

  // Derlenmiş arayüzü aynı sunucudan ver (tek konteyner kurulumu)
  if (existsSync(config.webDist)) {
    await app.register(fstatic, { root: config.webDist, wildcard: false });
    app.setNotFoundHandler((req, reply) => {
      if (req.url.startsWith('/api/')) return reply.code(404).send({ error: 'Bulunamadı' });
      return reply.sendFile('index.html');
    });
  }
  return app;
}
