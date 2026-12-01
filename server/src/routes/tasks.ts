import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { sql } from '../db.js';
import { requireRole, STAFF, notFound, HttpError } from '../lib/auth.js';
import { notify } from '../lib/notify.js';
import { addDays } from '../lib/dates.js';

const priority = z.enum(['dusuk', 'normal', 'yuksek', 'acil']);
const status = z.enum(['yapilacak', 'yapiliyor', 'kontrolde', 'tamam']);
const taskFields = {
  title: z.string().min(1).max(300), description: z.string().max(20000), status, priority,
  startDate: z.string().date().nullable(), dueDate: z.string().date().nullable(),
  estimateHours: z.number().min(0).max(1000).nullable(), recurrence: z.enum(['gunluk', 'haftalik', 'aylik']).nullable(),
  position: z.number(), parentId: z.string().uuid().nullable(),
};

export async function loadTasks(where: ReturnType<typeof sql>) {
  return sql`
    select t.*, j.job_no, j.title as job_title,
      coalesce((select json_agg(json_build_object('id', u.id, 'name', u.name) order by u.name)
                from task_assignees ta join users u on u.id = ta.user_id where ta.task_id = t.id), '[]') as assignees,
      coalesce((select json_agg(d.depends_on_id) from task_dependencies d where d.task_id = t.id), '[]') as depends_on,
      (select count(*)::int from comments c where c.entity_type = 'task' and c.entity_id = t.id) as comment_count,
      (select coalesce(sum(minutes),0)::int from time_entries te where te.task_id = t.id) as logged_minutes
    from tasks t join jobs j on j.id = t.job_id
    where ${where}
    order by t.parent_id nulls first, t.position, t.created_at`;
}

function nextDue(d: string, r: string) {
  if (r === 'gunluk') return addDays(d, 1);
  if (r === 'haftalik') return addDays(d, 7);
  const x = new Date(d + 'T00:00:00Z'); x.setUTCMonth(x.getUTCMonth() + 1); return x.toISOString().slice(0, 10);
}

const routes: FastifyPluginAsync = async (app) => {
  app.get('/jobs/:id/tasks', { preHandler: requireRole(...STAFF) }, async (req) => {
    const { id } = req.params as { id: string };
    return loadTasks(sql`t.job_id = ${id}`);
  });

  app.get('/tasks/mine', { preHandler: requireRole(...STAFF) }, async (req) => {
    return loadTasks(sql`t.status <> 'tamam' and exists (select 1 from task_assignees ta where ta.task_id = t.id and ta.user_id = ${req.user.id})`);
  });

  app.post('/tasks', { preHandler: requireRole(...STAFF) }, async (req) => {
    const b = z.object({ jobId: z.string().uuid(), assigneeIds: z.array(z.string().uuid()).default([]), ...taskFields })
      .partial({ description: true, status: true, priority: true, startDate: true, dueDate: true, estimateHours: true, recurrence: true, position: true, parentId: true })
      .parse(req.body);
    const { assigneeIds, ...fields } = b;
    if (fields.parentId) {
      const [p] = await sql`select job_id from tasks where id = ${fields.parentId}`;
      if (!p || p.jobId !== b.jobId) throw new HttpError(400, 'Üst görev bu işe ait değil');
    }
    if (fields.position === undefined) {
      const [m] = await sql`select coalesce(max(position), -1) + 1 as p from tasks where job_id = ${b.jobId}`;
      fields.position = Number(m.p);
    }
    const t = await sql.begin(async (tx) => {
      const [t] = await tx`insert into tasks ${tx({ ...fields, createdBy: req.user.id })} returning *`;
      if (assigneeIds.length) await tx`insert into task_assignees ${tx(assigneeIds.map((userId) => ({ taskId: t.id, userId })))}`;
      return t;
    });
    await notify(assigneeIds, `Size görev atandı: ${t.title}`, `/isler/${b.jobId}?gorev=${t.id}`, req.user.id);
    const [full] = await loadTasks(sql`t.id = ${t.id}`);
    return full;
  });

  app.patch('/tasks/:id', { preHandler: requireRole(...STAFF) }, async (req) => {
    const { id } = req.params as { id: string };
    const b = z.object(taskFields).partial().parse(req.body);
    const [cur] = await sql`select * from tasks where id = ${id}`;
    if (!cur) throw notFound('Görev');
    const patch: Record<string, unknown> = { ...b };
    if (b.status) patch.completedAt = b.status === 'tamam' ? (cur.completedAt ?? new Date()) : null;
    if (b.status === 'tamam' && cur.status !== 'tamam') {
      const open = await sql`select t.title from task_dependencies d join tasks t on t.id = d.depends_on_id
                             where d.task_id = ${id} and t.status <> 'tamam'`;
      if (open.length) throw new HttpError(409, `Önce şu görevler bitmeli: ${open.map((o) => o.title).join(', ')}`);
    }
    if (Object.keys(patch).length) await sql`update tasks set ${sql(patch)} where id = ${id}`;

    if (b.status === 'tamam' && cur.status !== 'tamam') {
      // Tekrarlayan görev: bir sonrakini oluştur
      if (cur.recurrence && cur.dueDate) {
        const due = nextDue(String(cur.dueDate instanceof Date ? cur.dueDate.toISOString().slice(0, 10) : cur.dueDate), cur.recurrence);
        await sql.begin(async (tx) => {
          const [n] = await tx`insert into tasks ${tx({
            jobId: cur.jobId, parentId: cur.parentId, title: cur.title, description: cur.description, priority: cur.priority,
            dueDate: due, estimateHours: cur.estimateHours, recurrence: cur.recurrence, position: cur.position, createdBy: req.user.id,
          })} returning id`;
          await tx`insert into task_assignees (task_id, user_id) select ${n.id}, user_id from task_assignees where task_id = ${id}`;
        });
      }
      // Bu göreve bağımlı olanların sorumlularına haber ver
      const waiting = await sql`select distinct ta.user_id from task_dependencies d join task_assignees ta on ta.task_id = d.task_id where d.depends_on_id = ${id}`;
      await notify(waiting.map((w) => w.userId), `Beklediğiniz görev tamamlandı: ${cur.title}`, `/isler/${cur.jobId}`, req.user.id);
    }
    if (b.status === 'kontrolde' && cur.status !== 'kontrolde') {
      const [j] = await sql`select owner_id from jobs where id = ${cur.jobId}`;
      if (j?.ownerId) await notify([j.ownerId], `Kontrol bekliyor: ${cur.title}`, `/isler/${cur.jobId}?gorev=${id}`, req.user.id);
    }
    const [full] = await loadTasks(sql`t.id = ${id}`);
    return full;
  });

  app.put('/tasks/:id/assignees', { preHandler: requireRole(...STAFF) }, async (req) => {
    const { id } = req.params as { id: string };
    const b = z.object({ userIds: z.array(z.string().uuid()) }).parse(req.body);
    const [t] = await sql`select job_id, title from tasks where id = ${id}`;
    if (!t) throw notFound('Görev');
    const before = new Set((await sql`select user_id from task_assignees where task_id = ${id}`).map((r) => r.userId));
    await sql.begin(async (tx) => {
      await tx`delete from task_assignees where task_id = ${id}`;
      if (b.userIds.length) await tx`insert into task_assignees ${tx(b.userIds.map((userId) => ({ taskId: id, userId })))}`;
      // Atanan kişiler işin ekibine de eklenir
      if (b.userIds.length) await tx`insert into job_members ${tx(b.userIds.map((userId) => ({ jobId: t.jobId, userId })))} on conflict do nothing`;
    });
    await notify(b.userIds.filter((u) => !before.has(u)), `Size görev atandı: ${t.title}`, `/isler/${t.jobId}?gorev=${id}`, req.user.id);
    const [full] = await loadTasks(sql`t.id = ${id}`);
    return full;
  });

  app.put('/tasks/:id/dependencies', { preHandler: requireRole(...STAFF) }, async (req) => {
    const { id } = req.params as { id: string };
    const b = z.object({ dependsOn: z.array(z.string().uuid()) }).parse(req.body);
    if (b.dependsOn.includes(id)) throw new HttpError(400, 'Görev kendine bağımlı olamaz');
    // Döngü kontrolü: eklenecek görevlerden geriye doğru id'ye ulaşılabiliyor mu?
    if (b.dependsOn.length) {
      const [cyc] = await sql`
        with recursive up(id) as (
          select unnest(${b.dependsOn}::uuid[])
          union select d.depends_on_id from task_dependencies d join up on d.task_id = up.id
        ) select exists(select 1 from up where id = ${id}) as loop`;
      if (cyc.loop) throw new HttpError(400, 'Bu bağımlılık bir döngü oluşturur');
    }
    await sql.begin(async (tx) => {
      await tx`delete from task_dependencies where task_id = ${id}`;
      if (b.dependsOn.length) await tx`insert into task_dependencies ${tx(b.dependsOn.map((d) => ({ taskId: id, dependsOnId: d })))}`;
    });
    const [full] = await loadTasks(sql`t.id = ${id}`);
    return full;
  });

  app.delete('/tasks/:id', { preHandler: requireRole(...STAFF) }, async (req) => {
    const { id } = req.params as { id: string };
    await sql`delete from tasks where id = ${id}`;
    return { ok: true };
  });
};
export default routes;
