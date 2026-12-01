import type { FastifyPluginAsync } from 'fastify';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { sql } from '../db.js';
import { requireRole, STAFF, type AuthUser } from '../lib/auth.js';

const routes: FastifyPluginAsync = async (app) => {
  app.post('/auth/login', async (req, reply) => {
    const body = z.object({ email: z.string().email(), password: z.string().min(1) }).parse(req.body);
    const [u] = await sql`select id, role, name, client_id, password_hash, active from users where lower(email) = lower(${body.email})`;
    if (!u || !u.active || !(await bcrypt.compare(body.password, u.passwordHash))) {
      return reply.code(401).send({ error: 'E-posta veya şifre hatalı' });
    }
    const payload: AuthUser = { id: u.id, role: u.role, name: u.name, clientId: u.clientId };
    const token = app.jwt.sign(payload, { expiresIn: '14d' });
    reply.setCookie('oturum', token, {
      path: '/', httpOnly: true, sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production', maxAge: 14 * 24 * 3600,
    });
    return { user: payload };
  });

  app.post('/auth/logout', async (_req, reply) => {
    reply.clearCookie('oturum', { path: '/' });
    return { ok: true };
  });

  app.get('/auth/me', { preHandler: requireRole() }, async (req) => {
    const [u] = await sql`select id, email, name, title, role, client_id, department_id, weekly_capacity_hours from users where id = ${req.user.id}`;
    return { user: u };
  });

  app.post('/auth/password', { preHandler: requireRole() }, async (req, reply) => {
    const body = z.object({ current: z.string(), next: z.string().min(8) }).parse(req.body);
    const [u] = await sql`select password_hash from users where id = ${req.user.id}`;
    if (!(await bcrypt.compare(body.current, u.passwordHash))) return reply.code(400).send({ error: 'Mevcut şifre hatalı' });
    await sql`update users set password_hash = ${await bcrypt.hash(body.next, 10)} where id = ${req.user.id}`;
    return { ok: true };
  });

  // Bildirimler
  app.get('/notifications', { preHandler: requireRole() }, async (req) => {
    return sql`select * from notifications where user_id = ${req.user.id} order by created_at desc limit 50`;
  });
  app.post('/notifications/read', { preHandler: requireRole() }, async (req) => {
    const body = z.object({ ids: z.array(z.string().uuid()).optional() }).parse(req.body ?? {});
    if (body.ids?.length) await sql`update notifications set read_at = now() where user_id = ${req.user.id} and id in ${sql(body.ids)}`;
    else await sql`update notifications set read_at = now() where user_id = ${req.user.id} and read_at is null`;
    return { ok: true };
  });

  // Arama: işler, görevler, müşteriler
  app.get('/search', { preHandler: requireRole(...STAFF) }, async (req) => {
    const q = z.object({ q: z.string().min(2) }).parse(req.query).q;
    const like = `%${q}%`;
    const [jobs, tasks, clients] = await Promise.all([
      sql`select id, job_no, title from jobs where job_no ilike ${like} or title ilike ${like} or brief::text ilike ${like} order by updated_at desc limit 10`,
      sql`select t.id, t.title, t.job_id, j.job_no from tasks t join jobs j on j.id = t.job_id where t.title ilike ${like} or t.description ilike ${like} order by t.created_at desc limit 10`,
      sql`select id, name, code from clients where name ilike ${like} or code ilike ${like} limit 5`,
    ]);
    return { jobs, tasks, clients };
  });
};
export default routes;
