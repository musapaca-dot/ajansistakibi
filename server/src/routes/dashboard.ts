import type { FastifyPluginAsync } from 'fastify';
import { sql } from '../db.js';
import { requireRole, STAFF } from '../lib/auth.js';
import { loadTasks } from './tasks.js';
import { computeCapacity } from '../lib/capacity.js';
import { addDays, today, weekStart } from '../lib/dates.js';

const routes: FastifyPluginAsync = async (app) => {
  app.get('/dashboard/me', { preHandler: requireRole(...STAFF) }, async (req) => {
    const t = today();
    const uid = req.user.id;
    const [tasks, [logged], [unread], approvals] = await Promise.all([
      loadTasks(sql`t.status <> 'tamam' and exists (select 1 from task_assignees ta where ta.task_id = t.id and ta.user_id = ${uid})`),
      sql`select coalesce(sum(minutes),0)::int as today, (select coalesce(sum(minutes),0)::int from time_entries where user_id = ${uid} and date between ${weekStart(t)} and ${t}) as week
          from time_entries where user_id = ${uid} and date = ${t}`,
      sql`select count(*)::int as n from notifications where user_id = ${uid} and read_at is null`,
      ['admin', 'manager', 'traffic'].includes(req.user.role)
        ? sql`select a.id, a.title, j.job_no from assets a join jobs j on j.id = a.job_id where a.status = 'ic_inceleme' order by a.created_at limit 20`
        : sql`select a.id, a.title, j.job_no from assets a join jobs j on j.id = a.job_id
              where a.status = 'revizyon_istendi' and exists (select 1 from asset_versions v where v.asset_id = a.id and v.uploaded_by = ${uid}) limit 20`,
    ]);
    return { today: t, tasks, loggedToday: logged.today, loggedWeek: logged.week, unread: unread.n, approvals };
  });

  app.get('/dashboard/traffic', { preHandler: requireRole(...STAFF) }, async () => {
    const t = today();
    const [stages, overdueTasks, dueSoon, waitingClient, overLimit, clientHours, cap] = await Promise.all([
      sql`select stage, count(*)::int as n from jobs where stage <> 'kapandi' group by stage`,
      sql`select t.id, t.title, t.due_date, j.id as job_id, j.job_no,
                 coalesce((select string_agg(u.name, ', ') from task_assignees ta join users u on u.id = ta.user_id where ta.task_id = t.id), '') as assignees
          from tasks t join jobs j on j.id = t.job_id
          where t.status <> 'tamam' and t.due_date < ${t} and j.stage <> 'kapandi' order by t.due_date limit 50`,
      sql`select j.id, j.job_no, j.title, j.stage, j.due_date, c.name as client_name from jobs j join clients c on c.id = j.client_id
          where j.stage not in ('kapandi','yayin') and j.due_date between ${t} and ${addDays(t, 7)} order by j.due_date`,
      sql`select a.id, a.title, j.job_no, c.name as client_name, s.sent_at
          from assets a join jobs j on j.id = a.job_id join clients c on c.id = j.client_id
          join lateral (select max(sent_at) as sent_at from share_links_versions x where x.asset_id = a.id) s on true
          where a.status = 'musteri_incelemesi' order by s.sent_at`,
      sql`select a.id, a.title, a.round, j.revision_limit, j.job_no from assets a join jobs j on j.id = a.job_id where a.round > j.revision_limit and a.status <> 'onaylandi'`,
      sql`select c.name as client_name, round(sum(te.minutes) / 60.0, 1)::float as hours
          from time_entries te join jobs j on j.id = te.job_id join clients c on c.id = j.client_id
          where te.date >= date_trunc('month', ${t}::date) group by c.name order by hours desc`,
      computeCapacity(t, 2),
    ]);
    const overloaded = cap.users
      .map((u) => ({ id: u.id, name: u.name, department: u.department, ...u.weeks[0] }))
      .filter((u) => u.capacity > 0 && u.planned > u.capacity)
      .sort((a, b) => b.planned / b.capacity - a.planned / a.capacity);
    return { today: t, stages, overdueTasks, dueSoon, waitingClient, overLimit, clientHours, overloaded };
  });
};
export default routes;
