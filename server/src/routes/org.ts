import type { FastifyPluginAsync } from 'fastify';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { sql } from '../db.js';
import { requireRole, STAFF, PLANNERS, notFound } from '../lib/auth.js';

const code = z.string().trim().min(2).max(6).regex(/^[A-Za-z0-9]+$/, 'Yalnızca harf ve rakam').transform((s) => s.toUpperCase());
const role = z.enum(['admin', 'manager', 'traffic', 'member', 'client']);

const routes: FastifyPluginAsync = async (app) => {
  // Kullanıcılar
  app.get('/users', { preHandler: requireRole(...STAFF) }, async () => {
    return sql`select u.id, u.email, u.name, u.title, u.role, u.department_id, d.name as department, u.client_id,
                      u.weekly_capacity_hours, u.active
               from users u left join departments d on d.id = u.department_id
               order by u.active desc, u.name`;
  });
  app.post('/users', { preHandler: requireRole('admin') }, async (req) => {
    const b = z.object({
      email: z.string().email(), name: z.string().min(2), title: z.string().optional(), password: z.string().min(8),
      role: role.default('member'), departmentId: z.string().uuid().nullable().optional(),
      clientId: z.string().uuid().nullable().optional(), weeklyCapacityHours: z.number().min(0).max(80).default(40),
    }).parse(req.body);
    const [u] = await sql`insert into users ${sql({
      email: b.email.toLowerCase(), name: b.name, title: b.title ?? null, passwordHash: await bcrypt.hash(b.password, 10),
      role: b.role, departmentId: b.departmentId ?? null, clientId: b.role === 'client' ? b.clientId ?? null : null,
      weeklyCapacityHours: b.weeklyCapacityHours,
    })} returning id, email, name, role`;
    return u;
  });
  app.patch('/users/:id', { preHandler: requireRole('admin') }, async (req) => {
    const { id } = req.params as { id: string };
    const b = z.object({
      name: z.string().min(2), title: z.string().nullable(), role, departmentId: z.string().uuid().nullable(),
      weeklyCapacityHours: z.number().min(0).max(80), active: z.boolean(), password: z.string().min(8),
    }).partial().parse(req.body);
    const { password, ...rest } = b;
    const patch: Record<string, unknown> = { ...rest };
    if (password) patch.passwordHash = await bcrypt.hash(password, 10);
    if (!Object.keys(patch).length) return { ok: true };
    const [u] = await sql`update users set ${sql(patch)} where id = ${id} returning id`;
    if (!u) throw notFound('Kullanıcı');
    return { ok: true };
  });

  // Departmanlar
  app.get('/departments', { preHandler: requireRole(...STAFF) }, async () => sql`select * from departments order by name`);
  app.post('/departments', { preHandler: requireRole('admin') }, async (req) => {
    const b = z.object({ name: z.string().min(2) }).parse(req.body);
    const [d] = await sql`insert into departments (name) values (${b.name}) returning *`;
    return d;
  });

  // Müşteri → Marka → Kampanya
  app.get('/clients', { preHandler: requireRole(...STAFF) }, async () => {
    const clients = await sql`select * from clients where not archived order by name`;
    const brands = await sql`select * from brands order by name`;
    const campaigns = await sql`select * from campaigns where status <> 'archived' order by start_date nulls last, name`;
    return clients.map((c) => ({
      ...c,
      brands: brands.filter((b) => b.clientId === c.id).map((b) => ({ ...b, campaigns: campaigns.filter((k) => k.brandId === b.id) })),
    }));
  });
  app.post('/clients', { preHandler: requireRole(...PLANNERS) }, async (req) => {
    const b = z.object({ name: z.string().min(2), code }).parse(req.body);
    const [c] = await sql`insert into clients ${sql(b)} returning *`;
    return c;
  });
  app.patch('/clients/:id', { preHandler: requireRole(...PLANNERS) }, async (req) => {
    const { id } = req.params as { id: string };
    const b = z.object({ name: z.string().min(2), archived: z.boolean() }).partial().parse(req.body);
    const [c] = await sql`update clients set ${sql(b)} where id = ${id} returning *`;
    if (!c) throw notFound('Müşteri');
    return c;
  });
  app.post('/clients/:id/brands', { preHandler: requireRole(...PLANNERS) }, async (req) => {
    const { id } = req.params as { id: string };
    const b = z.object({ name: z.string().min(1), code }).parse(req.body);
    const [r] = await sql`insert into brands ${sql({ ...b, clientId: id })} returning *`;
    return r;
  });
  app.post('/brands/:id/campaigns', { preHandler: requireRole(...PLANNERS) }, async (req) => {
    const { id } = req.params as { id: string };
    const b = z.object({ name: z.string().min(2), startDate: z.string().date().nullable().optional(), endDate: z.string().date().nullable().optional() }).parse(req.body);
    const [r] = await sql`insert into campaigns ${sql({ name: b.name, startDate: b.startDate ?? null, endDate: b.endDate ?? null, brandId: id })} returning *`;
    return r;
  });
  app.patch('/campaigns/:id', { preHandler: requireRole(...PLANNERS) }, async (req) => {
    const { id } = req.params as { id: string };
    const b = z.object({ name: z.string().min(2), startDate: z.string().date().nullable(), endDate: z.string().date().nullable(), status: z.enum(['planned', 'active', 'done', 'archived']) }).partial().parse(req.body);
    const [r] = await sql`update campaigns set ${sql(b)} where id = ${id} returning *`;
    if (!r) throw notFound('Kampanya');
    return r;
  });

  // Tatiller ve izinler
  app.get('/holidays', { preHandler: requireRole(...STAFF) }, async () => sql`select * from holidays order by date`);
  app.get('/absences', { preHandler: requireRole(...STAFF) }, async () =>
    sql`select a.*, u.name as user_name from absences a join users u on u.id = a.user_id where a.end_date >= current_date - 60 order by a.start_date`);
  app.post('/absences', { preHandler: requireRole(...STAFF) }, async (req) => {
    const b = z.object({ userId: z.string().uuid().optional(), startDate: z.string().date(), endDate: z.string().date(), kind: z.string().default('izin') }).parse(req.body);
    const userId = b.userId && PLANNERS.includes(req.user.role) ? b.userId : req.user.id;
    const [r] = await sql`insert into absences ${sql({ userId, startDate: b.startDate, endDate: b.endDate, kind: b.kind })} returning *`;
    return r;
  });
  app.delete('/absences/:id', { preHandler: requireRole(...STAFF) }, async (req) => {
    const { id } = req.params as { id: string };
    if (PLANNERS.includes(req.user.role)) await sql`delete from absences where id = ${id}`;
    else await sql`delete from absences where id = ${id} and user_id = ${req.user.id}`;
    return { ok: true };
  });
};
export default routes;
