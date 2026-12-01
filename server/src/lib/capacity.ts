import { sql } from '../db.js';
import { addDays, isWeekend, today, weekStart } from './dates.js';

export interface CapacityWeek { week: string; capacity: number; planned: number; logged: number }
export interface CapacityRow { id: string; name: string; title: string | null; department: string | null; weeks: CapacityWeek[]; unscheduled: number; overdue: number }

const round1 = (n: number) => Math.round(n * 10) / 10;

// Kişi bazında haftalık kapasite (saat), planlanan iş (açık görevlerin kalan tahmini) ve girilen saat
export async function computeCapacity(from: string, weeks: number, departmentId?: string): Promise<{ weeks: string[]; users: CapacityRow[] }> {
  const start = weekStart(from);
  const end = addDays(start, weeks * 7 - 1);
  const t = today();
  const weekList = Array.from({ length: weeks }, (_, i) => addDays(start, i * 7));

  const users = await sql`
    select u.id, u.name, u.title, d.name as department, u.weekly_capacity_hours
    from users u left join departments d on d.id = u.department_id
    where u.active and u.role <> 'client' ${departmentId ? sql`and u.department_id = ${departmentId}` : sql``}
    order by d.name nulls last, u.name`;
  const holidays = new Map((await sql`select date, half_day from holidays where date between ${start} and ${end}`).map((h) => [h.date as string, h.halfDay ? 0.5 : 1]));
  const absences = await sql`select user_id, start_date, end_date from absences where end_date >= ${start} and start_date <= ${end}`;
  const logged = await sql`select user_id, date, sum(minutes)::int as m from time_entries where date between ${start} and ${end} group by user_id, date`;
  const tasks = await sql`
    select ta.user_id, t.id, t.start_date, t.due_date, t.estimate_hours,
           (select count(*) from task_assignees x where x.task_id = t.id)::int as n,
           (select coalesce(sum(minutes),0) from time_entries te where te.task_id = t.id)::int as spent
    from task_assignees ta join tasks t on t.id = ta.task_id join jobs j on j.id = t.job_id
    where t.status <> 'tamam' and j.stage <> 'kapandi' and t.estimate_hours > 0`;

  const dayFactor = (uid: string, d: string) => {
    if (isWeekend(d)) return 0;
    let f = 1 - (holidays.get(d) ?? 0);
    if (absences.some((a) => a.userId === uid && d >= a.startDate && d <= a.endDate)) f = 0;
    return f;
  };
  const weekIdx = (d: string) => Math.floor((Date.parse(d) - Date.parse(start)) / (7 * 86400000));

  const rows: CapacityRow[] = users.map((u) => {
    const daily = Number(u.weeklyCapacityHours) / 5;
    const ws: CapacityWeek[] = weekList.map((w) => ({ week: w, capacity: 0, planned: 0, logged: 0 }));
    for (let i = 0; i < weeks; i++) {
      for (let k = 0; k < 7; k++) ws[i].capacity += daily * dayFactor(u.id, addDays(weekList[i], k));
    }
    for (const l of logged) if (l.userId === u.id) { const i = weekIdx(l.date); if (ws[i]) ws[i].logged += l.m / 60; }

    let unscheduled = 0, overdue = 0;
    for (const tk of tasks) {
      if (tk.userId !== u.id) continue;
      const remaining = Math.max(0, Number(tk.estimateHours) - tk.spent / 60) / Math.max(1, tk.n);
      if (!remaining) continue;
      if (!tk.dueDate) { unscheduled += remaining; continue; }
      if (tk.dueDate < t) { overdue += remaining; const i = weekIdx(t); if (ws[i]) ws[i].planned += remaining; continue; }
      // Kalan işi, bugünden (ya da başlangıçtan) teslime kadar olan iş günlerine eşit dağıt
      const s = tk.startDate && tk.startDate > t ? tk.startDate : t;
      const days: string[] = [];
      for (let d = s; d <= tk.dueDate; d = addDays(d, 1)) if (!isWeekend(d)) days.push(d);
      if (!days.length) days.push(tk.dueDate);
      const per = remaining / days.length;
      for (const d of days) { const i = weekIdx(d); if (ws[i] && i >= 0) ws[i].planned += per; }
    }
    for (const w of ws) { w.capacity = round1(w.capacity); w.planned = round1(w.planned); w.logged = round1(w.logged); }
    return { id: u.id, name: u.name, title: u.title, department: u.department, weeks: ws, unscheduled: round1(unscheduled), overdue: round1(overdue) };
  });
  return { weeks: weekList, users: rows };
}
