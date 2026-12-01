import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { sql } from '../db.js';
import { requireRole, STAFF, PLANNERS, notFound, forbidden, HttpError } from '../lib/auth.js';
import { notify } from '../lib/notify.js';
import { addDays, today, weekStart, isWeekend } from '../lib/dates.js';
import { toCsv } from './jobs.js';

const isApprover = (role: string) => role === 'admin' || role === 'manager';

async function stopRunning(userId: string) {
  // Çalışan sayacı durdur, geçen süreyi dakikaya ekle (en az 1 dk)
  await sql`update time_entries
            set minutes = minutes + greatest(1, round(extract(epoch from now() - running_since) / 60))::int, running_since = null
            where user_id = ${userId} and running_since is not null`;
}

const entrySelect = sql`
  select te.*, j.job_no, j.title as job_title, t.title as task_title, u.name as user_name
  from time_entries te join jobs j on j.id = te.job_id left join tasks t on t.id = te.task_id join users u on u.id = te.user_id`;

const routes: FastifyPluginAsync = async (app) => {
  app.get('/time', { preHandler: requireRole(...STAFF) }, async (req) => {
    const q = z.object({ from: z.string().date(), to: z.string().date(), userId: z.string().uuid().optional(), jobId: z.string().uuid().optional() }).parse(req.query);
    const userId = q.jobId ? q.userId : (q.userId ?? req.user.id);
    if (userId && userId !== req.user.id && !PLANNERS.includes(req.user.role)) throw forbidden();
    return sql`${entrySelect} where te.date between ${q.from} and ${q.to}
               ${userId ? sql`and te.user_id = ${userId}` : sql``}
               ${q.jobId ? sql`and te.job_id = ${q.jobId}` : sql``}
               order by te.date, te.created_at`;
  });

  app.post('/time', { preHandler: requireRole(...STAFF) }, async (req) => {
    const b = z.object({
      jobId: z.string().uuid(), taskId: z.string().uuid().nullable().optional(), date: z.string().date(),
      minutes: z.number().int().min(1).max(24 * 60), note: z.string().max(2000).default(''),
    }).parse(req.body);
    const [e] = await sql`insert into time_entries ${sql({ ...b, taskId: b.taskId ?? null, userId: req.user.id })} returning *`;
    return e;
  });

  app.patch('/time/:id', { preHandler: requireRole(...STAFF) }, async (req) => {
    const { id } = req.params as { id: string };
    const b = z.object({
      jobId: z.string().uuid(), taskId: z.string().uuid().nullable(), date: z.string().date(),
      minutes: z.number().int().min(0).max(24 * 60), note: z.string().max(2000),
    }).partial().parse(req.body);
    const [cur] = await sql`select user_id, status from time_entries where id = ${id}`;
    if (!cur) throw notFound('Zaman kaydı');
    if (cur.userId !== req.user.id && !isApprover(req.user.role)) throw forbidden();
    if (cur.status === 'onaylandi' && !isApprover(req.user.role)) throw new HttpError(409, 'Onaylanmış kayıt değiştirilemez');
    const status = cur.status === 'reddedildi' ? 'taslak' : cur.status;
    const [e] = await sql`update time_entries set ${sql({ ...b, status })} where id = ${id} returning *`;
    return e;
  });

  app.delete('/time/:id', { preHandler: requireRole(...STAFF) }, async (req) => {
    const { id } = req.params as { id: string };
    const [cur] = await sql`select user_id, status from time_entries where id = ${id}`;
    if (!cur) throw notFound('Zaman kaydı');
    if (cur.userId !== req.user.id && !isApprover(req.user.role)) throw forbidden();
    if (cur.status === 'onaylandi' && !isApprover(req.user.role)) throw new HttpError(409, 'Onaylanmış kayıt silinemez');
    await sql`delete from time_entries where id = ${id}`;
    return { ok: true };
  });

  // Sayaç
  app.get('/time/timer', { preHandler: requireRole(...STAFF) }, async (req) => {
    const [e] = await sql`${entrySelect} where te.user_id = ${req.user.id} and te.running_since is not null`;
    return { running: e ?? null };
  });
  app.post('/time/timer/start', { preHandler: requireRole(...STAFF) }, async (req) => {
    const b = z.object({ jobId: z.string().uuid(), taskId: z.string().uuid().nullable().optional(), note: z.string().default('') }).parse(req.body);
    await stopRunning(req.user.id);
    const d = today();
    // Aynı gün aynı görev için taslak kayıt varsa onun üstüne say
    const [existing] = await sql`select id from time_entries where user_id = ${req.user.id} and date = ${d} and job_id = ${b.jobId}
                                 and task_id is not distinct from ${b.taskId ?? null} and status = 'taslak' limit 1`;
    if (existing) {
      await sql`update time_entries set running_since = now() where id = ${existing.id}`;
    } else {
      await sql`insert into time_entries ${sql({ userId: req.user.id, jobId: b.jobId, taskId: b.taskId ?? null, date: d, minutes: 0, note: b.note, runningSince: new Date() })}`;
    }
    const [e] = await sql`${entrySelect} where te.user_id = ${req.user.id} and te.running_since is not null`;
    return { running: e };
  });
  app.post('/time/timer/stop', { preHandler: requireRole(...STAFF) }, async (req) => {
    await stopRunning(req.user.id);
    return { running: null };
  });

  // Haftayı onaya gönder
  app.post('/time/submit', { preHandler: requireRole(...STAFF) }, async (req) => {
    const b = z.object({ weekStart: z.string().date() }).parse(req.body);
    const ws = weekStart(b.weekStart);
    await stopRunning(req.user.id);
    const rows = await sql`update time_entries set status = 'gonderildi'
                           where user_id = ${req.user.id} and date between ${ws} and ${addDays(ws, 6)} and status in ('taslak','reddedildi') and minutes > 0
                           returning id`;
    const [me] = await sql`select department_id from users where id = ${req.user.id}`;
    const approvers = await sql`select id from users where active and (role = 'admin' or (role = 'manager' and department_id is not distinct from ${me.departmentId}))`;
    if (rows.length) await notify(approvers.map((a) => a.id), `${req.user.name} ${ws} haftasının zaman çizelgesini gönderdi`, `/zaman/onay`, req.user.id);
    return { submitted: rows.length };
  });

  app.get('/time/approvals', { preHandler: requireRole('admin', 'manager') }, async (req) => {
    const [me] = await sql`select department_id from users where id = ${req.user.id}`;
    return sql`${entrySelect} where te.status = 'gonderildi'
               ${req.user.role === 'manager' ? sql`and u.department_id is not distinct from ${me.departmentId}` : sql``}
               order by u.name, te.date`;
  });
  app.post('/time/review', { preHandler: requireRole('admin', 'manager') }, async (req) => {
    const b = z.object({ ids: z.array(z.string().uuid()).min(1), decision: z.enum(['onaylandi', 'reddedildi']), note: z.string().optional() }).parse(req.body);
    const rows = await sql`update time_entries set status = ${b.decision}, reviewed_by = ${req.user.id}, reviewed_at = now()
                           where id in ${sql(b.ids)} and status = 'gonderildi' returning user_id`;
    if (b.decision === 'reddedildi') {
      await notify(rows.map((r) => r.userId), `Zaman kayıtlarınız düzeltme için geri gönderildi${b.note ? ': ' + b.note : ''}`, '/zaman', req.user.id);
    }
    return { updated: rows.length };
  });

  // Eksik giriş: geçen iş günlerinde günlük kapasitenin yarısından az giriş yapılan günler
  app.get('/time/missing', { preHandler: requireRole(...STAFF) }, async (req) => {
    const t = today();
    const from = addDays(t, -14);
    const [u] = await sql`select weekly_capacity_hours from users where id = ${req.user.id}`;
    const daily = Number(u.weeklyCapacityHours) * 60 / 5;
    if (!daily) return [];
    const logged = await sql`select date, sum(minutes)::int as m from time_entries where user_id = ${req.user.id} and date between ${from} and ${addDays(t, -1)} group by date`;
    const hol = new Set((await sql`select date from holidays where date between ${from} and ${t} and not half_day`).map((h) => h.date));
    const abs = await sql`select start_date, end_date from absences where user_id = ${req.user.id} and end_date >= ${from}`;
    const map = new Map(logged.map((l) => [l.date, l.m]));
    const out: { date: string; minutes: number }[] = [];
    for (let d = from; d < t; d = addDays(d, 1)) {
      if (isWeekend(d) || hol.has(d) || abs.some((a) => d >= a.startDate && d <= a.endDate)) continue;
      const m = map.get(d) ?? 0;
      if (m < daily / 2) out.push({ date: d, minutes: m });
    }
    return out;
  });

  app.get('/export/time.csv', { preHandler: requireRole(...PLANNERS) }, async (req, reply) => {
    const q = z.object({ from: z.string().date(), to: z.string().date() }).parse(req.query);
    const rows = await sql`
      select te.date as tarih, u.name as kisi, coalesce(d.name,'') as departman, c.name as musteri, b.name as marka,
             j.job_no as is_no, j.title as is_adi, coalesce(t.title,'') as gorev, round(te.minutes / 60.0, 2) as saat,
             te.note as aciklama, te.status as durum
      from time_entries te join users u on u.id = te.user_id left join departments d on d.id = u.department_id
      join jobs j on j.id = te.job_id join clients c on c.id = j.client_id join brands b on b.id = j.brand_id
      left join tasks t on t.id = te.task_id
      where te.date between ${q.from} and ${q.to} order by te.date, u.name`;
    reply.header('content-type', 'text/csv; charset=utf-8').header('content-disposition', `attachment; filename="zaman-${q.from}-${q.to}.csv"`);
    return toCsv(rows);
  });
};
export default routes;
