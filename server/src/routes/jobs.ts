import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { sql } from '../db.js';
import { requireRole, STAFF, PLANNERS, notFound, forbidden } from '../lib/auth.js';
import { JOB_TYPES, STAGES } from '../lib/templates.js';
import { addDays, today } from '../lib/dates.js';
import { notify, mentionedUserIds } from '../lib/notify.js';

const briefSchema = z.object({
  arkaPlan: z.string(), hedef: z.string(), hedefKitle: z.string(), anaMesaj: z.string(),
  tonVeUslup: z.string(), mecralar: z.array(z.string()), teslimatlar: z.string(), butce: z.string(),
  zorunluluklar: z.string(), referanslar: z.string(), basariKriteri: z.string(),
}).partial();

const priority = z.enum(['dusuk', 'normal', 'yuksek', 'acil']);

export async function nextJobNo(clientId: string, brandId: string, year: number) {
  const [row] = await sql`select c.code as client_code, b.code as brand_code from brands b join clients c on c.id = b.client_id
                          where b.id = ${brandId} and c.id = ${clientId}`;
  if (!row) throw notFound('Marka');
  const prefix = `${row.clientCode}-${row.brandCode}`;
  const [c] = await sql`insert into job_counters (prefix, year, n) values (${prefix}, ${year}, 1)
                        on conflict (prefix, year) do update set n = job_counters.n + 1 returning n`;
  return `${prefix}-${year}-${String(c.n).padStart(3, '0')}`;
}

export async function jobMemberIds(jobId: string): Promise<string[]> {
  const rows = await sql`select user_id from job_members where job_id = ${jobId}
                         union select owner_id from jobs where id = ${jobId} and owner_id is not null`;
  return rows.map((r) => r.userId);
}

const routes: FastifyPluginAsync = async (app) => {
  app.get('/job-types', { preHandler: requireRole(...STAFF) }, async () =>
    Object.entries(JOB_TYPES).map(([key, v]) => ({ key, label: v.label, taskCount: v.tasks.length })));

  app.get('/jobs', { preHandler: requireRole(...STAFF) }, async (req) => {
    const q = z.object({
      clientId: z.string().uuid().optional(), brandId: z.string().uuid().optional(), campaignId: z.string().uuid().optional(),
      stage: z.string().optional(), mine: z.coerce.boolean().optional(), open: z.coerce.boolean().optional(), q: z.string().optional(),
    }).parse(req.query);
    const uid = req.user.id;
    return sql`
      select j.id, j.job_no, j.title, j.job_type, j.stage, j.priority, j.due_date, j.brief_status, j.updated_at,
             c.name as client_name, b.name as brand_name, k.name as campaign_name, o.name as owner_name,
             (select count(*)::int from tasks t where t.job_id = j.id and t.parent_id is null) as task_count,
             (select count(*)::int from tasks t where t.job_id = j.id and t.parent_id is null and t.status = 'tamam') as done_count,
             (select coalesce(sum(minutes),0)::int from time_entries te where te.job_id = j.id) as minutes,
             (select count(*)::int from assets a where a.job_id = j.id and a.status in ('ic_inceleme','musteri_incelemesi')) as pending_approvals
      from jobs j
      join clients c on c.id = j.client_id
      join brands b on b.id = j.brand_id
      left join campaigns k on k.id = j.campaign_id
      left join users o on o.id = j.owner_id
      where true
        ${q.clientId ? sql`and j.client_id = ${q.clientId}` : sql``}
        ${q.brandId ? sql`and j.brand_id = ${q.brandId}` : sql``}
        ${q.campaignId ? sql`and j.campaign_id = ${q.campaignId}` : sql``}
        ${q.stage ? sql`and j.stage = ${q.stage}` : sql``}
        ${q.open ? sql`and j.stage <> 'kapandi'` : sql``}
        ${q.mine ? sql`and (j.owner_id = ${uid} or exists (select 1 from job_members m where m.job_id = j.id and m.user_id = ${uid})
                         or exists (select 1 from tasks t join task_assignees ta on ta.task_id = t.id where t.job_id = j.id and ta.user_id = ${uid}))` : sql``}
        ${q.q ? sql`and (j.title ilike ${'%' + q.q + '%'} or j.job_no ilike ${'%' + q.q + '%'})` : sql``}
      order by (j.stage = 'kapandi'), j.due_date nulls last, j.created_at desc
      limit 500`;
  });

  app.post('/jobs', { preHandler: requireRole(...STAFF) }, async (req) => {
    const b = z.object({
      brandId: z.string().uuid(), campaignId: z.string().uuid().nullable().optional(), title: z.string().min(2),
      jobType: z.string().default('genel'), dueDate: z.string().date().nullable().optional(), priority: priority.default('normal'),
      ownerId: z.string().uuid().nullable().optional(), revisionLimit: z.number().int().min(0).max(20).default(3),
      memberIds: z.array(z.string().uuid()).default([]), brief: briefSchema.default({}),
    }).parse(req.body);
    if (!JOB_TYPES[b.jobType]) throw notFound('İş tipi');
    const [brand] = await sql`select client_id from brands where id = ${b.brandId}`;
    if (!brand) throw notFound('Marka');
    const t = today();
    const year = Number(t.slice(0, 4));
    const jobNo = await nextJobNo(brand.clientId, b.brandId, year);
    const ownerId = b.ownerId ?? req.user.id;
    const job = await sql.begin(async (tx) => {
      const [j] = await tx`insert into jobs ${tx({
        jobNo, clientId: brand.clientId, brandId: b.brandId, campaignId: b.campaignId ?? null, title: b.title, jobType: b.jobType,
        dueDate: b.dueDate ?? null, priority: b.priority, ownerId, revisionLimit: b.revisionLimit,
        brief: tx.json(b.brief as never), createdBy: req.user.id,
      })} returning *`;
      const members = [...new Set([ownerId, ...b.memberIds])];
      await tx`insert into job_members ${tx(members.map((userId) => ({ jobId: j.id, userId })))}`;
      const tpl = JOB_TYPES[b.jobType].tasks;
      if (tpl.length) {
        await tx`insert into tasks ${tx(tpl.map((tp, i) => ({
          jobId: j.id, title: tp.title, estimateHours: tp.hours, position: i,
          // Geçmişe düşen şablon tarihleri bugüne çekilir
          dueDate: b.dueDate ? [addDays(b.dueDate, -tp.daysBeforeDue), t].sort()[1] : null, createdBy: req.user.id,
        })))}`;
      }
      return j;
    });
    await notify(b.memberIds, `Yeni işe eklendiniz: ${jobNo} ${b.title}`, `/isler/${job.id}`, req.user.id);
    return job;
  });

  app.get('/jobs/:id', { preHandler: requireRole(...STAFF) }, async (req) => {
    const { id } = req.params as { id: string };
    const [job] = await sql`
      select j.*, c.name as client_name, c.code as client_code, b.name as brand_name, k.name as campaign_name,
             o.name as owner_name, ap.name as brief_approved_by_name
      from jobs j join clients c on c.id = j.client_id join brands b on b.id = j.brand_id
      left join campaigns k on k.id = j.campaign_id left join users o on o.id = j.owner_id
      left join users ap on ap.id = j.brief_approved_by
      where j.id = ${id}`;
    if (!job) throw notFound('İş');
    const members = await sql`select u.id, u.name, u.title from job_members m join users u on u.id = m.user_id where m.job_id = ${id} order by u.name`;
    const [time] = await sql`select coalesce(sum(minutes),0)::int as minutes from time_entries where job_id = ${id}`;
    const [est] = await sql`select coalesce(sum(estimate_hours),0)::float as hours from tasks where job_id = ${id}`;
    return { ...job, members, loggedMinutes: time.minutes, estimateHours: est.hours };
  });

  app.patch('/jobs/:id', { preHandler: requireRole(...STAFF) }, async (req) => {
    const { id } = req.params as { id: string };
    const b = z.object({
      title: z.string().min(2), stage: z.enum(STAGES), priority, dueDate: z.string().date().nullable(),
      ownerId: z.string().uuid().nullable(), campaignId: z.string().uuid().nullable(), revisionLimit: z.number().int().min(0).max(20),
    }).partial().parse(req.body);
    const [before] = await sql`select stage, job_no from jobs where id = ${id}`;
    if (!before) throw notFound('İş');
    const [j] = await sql`update jobs set ${sql({ ...b, updatedAt: new Date() })} where id = ${id} returning *`;
    if (b.stage && b.stage !== before.stage) {
      await notify(await jobMemberIds(id), `${before.jobNo} aşaması değişti: ${b.stage}`, `/isler/${id}`, req.user.id);
    }
    return j;
  });

  app.delete('/jobs/:id', { preHandler: requireRole('admin') }, async (req) => {
    const { id } = req.params as { id: string };
    await sql`delete from jobs where id = ${id}`;
    return { ok: true };
  });

  app.put('/jobs/:id/members', { preHandler: requireRole(...STAFF) }, async (req) => {
    const { id } = req.params as { id: string };
    const b = z.object({ userIds: z.array(z.string().uuid()) }).parse(req.body);
    const before = new Set((await sql`select user_id from job_members where job_id = ${id}`).map((r) => r.userId));
    await sql.begin(async (tx) => {
      await tx`delete from job_members where job_id = ${id}`;
      if (b.userIds.length) await tx`insert into job_members ${tx(b.userIds.map((userId) => ({ jobId: id, userId })))}`;
    });
    const [j] = await sql`select job_no, title from jobs where id = ${id}`;
    await notify(b.userIds.filter((u) => !before.has(u)), `Yeni işe eklendiniz: ${j.jobNo} ${j.title}`, `/isler/${id}`, req.user.id);
    return { ok: true };
  });

  // Brief
  app.put('/jobs/:id/brief', { preHandler: requireRole(...STAFF) }, async (req) => {
    const { id } = req.params as { id: string };
    const brief = briefSchema.parse(req.body);
    const [cur] = await sql`select brief_status from jobs where id = ${id}`;
    if (!cur) throw notFound('İş');
    // Onaylı brief değişirse tekrar onaya düşer
    const status = cur.briefStatus === 'onaylandi' ? 'gonderildi' : cur.briefStatus;
    const [j] = await sql`update jobs set brief = ${sql.json(brief as never)}, brief_status = ${status},
                          brief_approved_by = case when ${status} = 'onaylandi' then brief_approved_by end,
                          updated_at = now() where id = ${id} returning brief, brief_status`;
    return j;
  });
  app.post('/jobs/:id/brief/:action', { preHandler: requireRole(...STAFF) }, async (req) => {
    const { id, action } = req.params as { id: string; action: string };
    const [j] = await sql`select job_no, owner_id from jobs where id = ${id}`;
    if (!j) throw notFound('İş');
    if (action === 'gonder') {
      await sql`update jobs set brief_status = 'gonderildi', updated_at = now() where id = ${id}`;
      const approvers = await sql`select id from users where role in ('admin','manager') and active`;
      await notify(approvers.map((a) => a.id), `${j.jobNo} brief'i onay bekliyor`, `/isler/${id}`, req.user.id);
    } else if (action === 'onayla') {
      if (!['admin', 'manager'].includes(req.user.role)) throw forbidden();
      await sql`update jobs set brief_status = 'onaylandi', brief_approved_by = ${req.user.id}, brief_approved_at = now(),
                stage = case when stage = 'brief' then 'fikir' else stage end, updated_at = now() where id = ${id}`;
      await notify(await jobMemberIds(id), `${j.jobNo} brief'i onaylandı`, `/isler/${id}`, req.user.id);
    } else if (action === 'geri_al') {
      await sql`update jobs set brief_status = 'taslak', brief_approved_by = null, brief_approved_at = null, updated_at = now() where id = ${id}`;
    } else throw notFound('İşlem');
    return { ok: true };
  });

  // Yorumlar (iş ve görev)
  app.get('/comments', { preHandler: requireRole(...STAFF) }, async (req) => {
    const q = z.object({ entityType: z.enum(['job', 'task']), entityId: z.string().uuid() }).parse(req.query);
    return sql`select c.*, u.name as author_name from comments c join users u on u.id = c.author_id
               where c.entity_type = ${q.entityType} and c.entity_id = ${q.entityId} order by c.created_at`;
  });
  app.post('/comments', { preHandler: requireRole(...STAFF) }, async (req) => {
    const b = z.object({ entityType: z.enum(['job', 'task']), entityId: z.string().uuid(), body: z.string().min(1).max(10000) }).parse(req.body);
    const [c] = await sql`insert into comments ${sql({ ...b, authorId: req.user.id })} returning *`;
    let jobId = b.entityId, label = '';
    if (b.entityType === 'task') {
      const [t] = await sql`select job_id, title from tasks where id = ${b.entityId}`;
      if (!t) throw notFound('Görev');
      jobId = t.jobId; label = t.title;
      const assignees = await sql`select user_id from task_assignees where task_id = ${b.entityId}`;
      await notify(assignees.map((a) => a.userId), `${req.user.name} "${label}" görevine yorum yazdı`, `/isler/${jobId}?gorev=${b.entityId}`, req.user.id);
    }
    const mentioned = await mentionedUserIds(b.body);
    const link = b.entityType === 'task' ? `/isler/${jobId}?gorev=${b.entityId}` : `/isler/${jobId}`;
    await notify(mentioned, `${req.user.name} sizden bahsetti`, link, req.user.id);
    return { ...c, authorName: req.user.name };
  });

  // Dışa aktarma
  app.get('/export/jobs.csv', { preHandler: requireRole(...PLANNERS) }, async (_req, reply) => {
    const rows = await sql`
      select j.job_no, c.name as musteri, b.name as marka, coalesce(k.name,'') as kampanya, j.title as baslik, j.job_type as tip,
             j.stage as asama, coalesce(j.due_date::text,'') as teslim, coalesce(o.name,'') as sorumlu,
             (select coalesce(sum(estimate_hours),0) from tasks t where t.job_id = j.id) as tahmini_saat,
             round((select coalesce(sum(minutes),0) from time_entries te where te.job_id = j.id) / 60.0, 2) as gerceklesen_saat
      from jobs j join clients c on c.id = j.client_id join brands b on b.id = j.brand_id
      left join campaigns k on k.id = j.campaign_id left join users o on o.id = j.owner_id order by j.job_no`;
    reply.header('content-type', 'text/csv; charset=utf-8').header('content-disposition', 'attachment; filename="isler.csv"');
    return toCsv(rows);
  });
};

export function toCsv(rows: Record<string, unknown>[]): string {
  if (!rows.length) return '﻿';
  const cols = Object.keys(rows[0]);
  const esc = (v: unknown) => {
    const s = v == null ? '' : String(v);
    return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  // Türkçe Excel için ; ayırıcı ve BOM
  return '﻿' + [cols.join(';'), ...rows.map((r) => cols.map((c) => esc(r[c])).join(';'))].join('\r\n');
}

export default routes;
