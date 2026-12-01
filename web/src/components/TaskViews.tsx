import { useMemo, useState } from 'react';
import { addDays, fmtDate, isOverdue, PRIORITY, TASK_STATUS, todayISO } from '../lib/format';
import { Avatars, Pill } from './ui';

export function TaskList({ tasks, onOpen, onStatus }: { tasks: any[]; onOpen: (id: string) => void; onStatus: (id: string, s: string) => void }) {
  const top = tasks.filter((t) => !t.parentId);
  const kids = (id: string) => tasks.filter((t) => t.parentId === id);
  const Row = ({ t, depth }: { t: any; depth: number }) => (
    <tr className="click" onClick={() => onOpen(t.id)}>
      <td style={{ width: 28 }} onClick={(e) => e.stopPropagation()}>
        <input type="checkbox" style={{ width: 'auto' }} checked={t.status === 'tamam'} onChange={() => onStatus(t.id, t.status === 'tamam' ? 'yapilacak' : 'tamam')} />
      </td>
      <td style={{ paddingLeft: 8 + depth * 20, textDecoration: t.status === 'tamam' ? 'line-through' : undefined, color: t.status === 'tamam' ? 'var(--muted)' : undefined }}>
        {t.title}
        {t.recurrence && <span className="muted small"> ↻</span>}
        {t.dependsOn.length > 0 && <span className="muted small" title="Başka görevi bekliyor"> ⛓</span>}
        {t.commentCount > 0 && <span className="muted small"> 💬{t.commentCount}</span>}
      </td>
      <td><Avatars people={t.assignees} /></td>
      <td>{t.status !== 'yapilacak' && t.status !== 'tamam' && <Pill tone="accent">{TASK_STATUS[t.status]}</Pill>}</td>
      <td>{(t.priority === 'acil' || t.priority === 'yuksek') && <Pill tone={t.priority === 'acil' ? 'bad' : 'warn'}>{PRIORITY[t.priority]}</Pill>}</td>
      <td style={{ color: isOverdue(t.dueDate) && t.status !== 'tamam' ? 'var(--bad)' : undefined }}>{fmtDate(t.dueDate)}</td>
      <td className="small muted">{t.estimateHours ? `${Number(t.estimateHours)} sa` : ''}{t.loggedMinutes ? ` / ${(t.loggedMinutes / 60).toFixed(1)} sa` : ''}</td>
    </tr>
  );
  return (
    <table className="list">
      <thead><tr><th /><th>Görev</th><th>Kişiler</th><th>Durum</th><th>Öncelik</th><th>Teslim</th><th>Tahmin / Giren</th></tr></thead>
      <tbody>
        {top.map((t) => (
          <FragmentRows key={t.id}>
            <Row t={t} depth={0} />
            {kids(t.id).map((k) => <Row key={k.id} t={k} depth={1} />)}
          </FragmentRows>
        ))}
      </tbody>
    </table>
  );
}
function FragmentRows({ children }: { children: React.ReactNode }) { return <>{children}</>; }

export function Kanban({ tasks, onOpen, onStatus }: { tasks: any[]; onOpen: (id: string) => void; onStatus: (id: string, s: string) => void }) {
  const [over, setOver] = useState<string | null>(null);
  return (
    <div className="kanban">
      {Object.entries(TASK_STATUS).map(([k, label]) => {
        const list = tasks.filter((t) => t.status === k && !t.parentId);
        return (
          <div key={k} className={`col ${over === k ? 'over' : ''}`}
            onDragOver={(e) => { e.preventDefault(); setOver(k); }} onDragLeave={() => setOver(null)}
            onDrop={(e) => { e.preventDefault(); setOver(null); const id = e.dataTransfer.getData('text/plain'); if (id) onStatus(id, k); }}>
            <div className="row between" style={{ marginBottom: 8 }}><b>{label}</b><span className="muted small">{list.length}</span></div>
            {list.map((t) => (
              <div key={t.id} className="kcard" draggable onDragStart={(e) => e.dataTransfer.setData('text/plain', t.id)} onClick={() => onOpen(t.id)}>
                <div>{t.title}</div>
                <div className="row between" style={{ marginTop: 6 }}>
                  <Avatars people={t.assignees} max={3} />
                  <span className="small" style={{ color: isOverdue(t.dueDate) && t.status !== 'tamam' ? 'var(--bad)' : 'var(--muted)' }}>{fmtDate(t.dueDate)}</span>
                </div>
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}

// Basit Gantt: görevler başlangıç (yoksa teslim - tahmini gün) ile teslim arasında çubuk olarak gösterilir
export function Gantt({ tasks, onOpen, jobDue }: { tasks: any[]; onOpen: (id: string) => void; jobDue?: string | null }) {
  const dated = tasks.filter((t) => t.dueDate && !t.parentId);
  const range = useMemo(() => {
    const t = todayISO();
    const starts = dated.map((x) => barStart(x));
    const ends = dated.map((x) => x.dueDate as string);
    if (jobDue) ends.push(jobDue);
    const from = [t, ...starts].sort()[0];
    const to = [addDays(t, 14), ...ends].sort().reverse()[0];
    return { from: addDays(from, -2), to: addDays(to, 3) };
  }, [dated, jobDue]);
  const days: string[] = [];
  for (let d = range.from; d <= range.to; d = addDays(d, 1)) days.push(d);
  const W = 28;
  const pos = (d: string) => days.indexOf(d) * W;
  const t = todayISO();
  if (!dated.length) return <div className="empty">Gantt için görevlere teslim tarihi verin.</div>;
  return (
    <div className="gantt">
      <div className="gantt-row" style={{ position: 'sticky', top: 0, background: 'var(--surface)', zIndex: 2 }}>
        <div className="label muted small">Görev</div>
        <div className="gantt-track" style={{ width: days.length * W, display: 'flex' }}>
          {days.map((d) => {
            const dt = new Date(d + 'T12:00:00Z'); const we = dt.getUTCDay() % 6 === 0;
            return <div key={d} className="small" style={{ width: W, textAlign: 'center', padding: '8px 0', color: we ? 'var(--muted)' : undefined, background: we ? 'var(--surface-2)' : undefined, borderLeft: dt.getUTCDate() === 1 ? '1px solid var(--border)' : undefined }}>{dt.getUTCDate()}</div>;
          })}
        </div>
      </div>
      {dated.map((x) => {
        const s = barStart(x), e = x.dueDate;
        const late = x.status !== 'tamam' && e < t;
        return (
          <div key={x.id} className="gantt-row">
            <div className="label" title={x.title}><a onClick={() => onOpen(x.id)} style={{ cursor: 'pointer' }}>{x.title}</a></div>
            <div className="gantt-track" style={{ width: days.length * W }}>
              {days.includes(t) && <div className="gantt-today" style={{ left: pos(t) + W / 2 }} />}
              <div className={`gantt-bar ${x.status === 'tamam' ? 'done' : late ? 'late' : ''}`} style={{ left: pos(s), width: Math.max(W, pos(e) - pos(s) + W) }}
                onClick={() => onOpen(x.id)} title={`${fmtDate(s)} – ${fmtDate(e)}`}>{x.assignees.map((a: any) => a.name.split(' ')[0]).join(', ')}</div>
            </div>
          </div>
        );
      })}
      {jobDue && <div className="small muted" style={{ padding: 8 }}>İş teslimi: {fmtDate(jobDue, true)}</div>}
    </div>
  );
}
function barStart(t: any): string {
  if (t.startDate && t.startDate <= t.dueDate) return t.startDate;
  const days = Math.max(1, Math.ceil(Number(t.estimateHours ?? 8) / 8));
  return addDays(t.dueDate, -(days - 1));
}
