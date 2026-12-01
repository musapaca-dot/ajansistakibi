import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useApi } from '../lib/hooks';
import { addDays, fmtDate, fmtHours, TIME_STATUS, todayISO, weekStart } from '../lib/format';
import { ErrorBox, Loading, Pill } from '../components/ui';

const DAYS = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
// "1,5" "1.5" "1:30" "90dk" biçimlerini dakikaya çevirir
export function parseHours(s: string): number | null {
  const t = s.trim().replace(',', '.').toLowerCase();
  if (!t) return 0;
  if (/^\d+:\d{1,2}$/.test(t)) { const [h, m] = t.split(':').map(Number); return h * 60 + m; }
  if (/^\d+\s*(dk|m)$/.test(t)) return parseInt(t, 10);
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 && n <= 24 ? Math.round(n * 60) : null;
}
const showH = (m: number) => (m ? String(Math.round((m / 60) * 100) / 100).replace('.', ',') : '');

export function Timesheet() {
  const [ws, setWs] = useState(weekStart(todayISO()));
  const we = addDays(ws, 6);
  const { data, reload } = useApi<any[]>(`/time?from=${ws}&to=${we}`);
  const { data: jobs } = useApi<any[]>('/jobs?mine=1&open=1');
  const { data: holidays } = useApi<any[]>('/holidays');
  const [extra, setExtra] = useState<{ jobId: string; taskId: string | null; jobNo: string; jobTitle: string; taskTitle: string | null }[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [addJob, setAddJob] = useState('');
  const { data: jobTasks } = useApi<any[]>(addJob ? `/jobs/${addJob}/tasks` : null);
  const [addTask, setAddTask] = useState('');
  const days = Array.from({ length: 7 }, (_, i) => addDays(ws, i));
  const hol = new Map((holidays ?? []).map((h) => [h.date, h.name]));

  const rows = useMemo(() => {
    const m = new Map<string, any>();
    for (const e of data ?? []) {
      const k = `${e.jobId}|${e.taskId ?? ''}`;
      if (!m.has(k)) m.set(k, { jobId: e.jobId, taskId: e.taskId, jobNo: e.jobNo, jobTitle: e.jobTitle, taskTitle: e.taskTitle, cells: {} as Record<string, any[]> });
      (m.get(k).cells[e.date] ??= []).push(e);
    }
    for (const x of extra) { const k = `${x.jobId}|${x.taskId ?? ''}`; if (!m.has(k)) m.set(k, { ...x, cells: {} }); }
    return [...m.values()];
  }, [data, extra]);

  if (!data) return <Loading />;
  const dayTotal = (d: string) => data.filter((e) => e.date === d).reduce((s, e) => s + e.minutes, 0);
  const total = data.reduce((s, e) => s + e.minutes, 0);
  const drafts = data.filter((e) => e.status === 'taslak' || e.status === 'reddedildi').length;
  const rejected = data.filter((e) => e.status === 'reddedildi');

  const saveCell = async (row: any, date: string, raw: string) => {
    setErr(null);
    const min = parseHours(raw);
    if (min === null) { setErr('Saati 1,5 ya da 1:30 biçiminde yazın'); return; }
    const list: any[] = row.cells[date] ?? [];
    try {
      if (!list.length) { if (min > 0) await api('/time', { body: { jobId: row.jobId, taskId: row.taskId, date, minutes: min } }); }
      else if (min === 0) await api(`/time/${list[0].id}`, { method: 'DELETE' });
      else await api(`/time/${list[0].id}`, { method: 'PATCH', body: { minutes: min } });
    } catch (e) { setErr((e as Error).message); }
    reload();
  };

  return (
    <>
      <div className="page-head">
        <div><h1>Zaman çizelgesi</h1><div className="muted">{fmtDate(ws)} – {fmtDate(we, true)} · Toplam {fmtHours(total)}</div></div>
        <div className="row">
          <button onClick={() => setWs(addDays(ws, -7))}>← Önceki</button>
          <button onClick={() => setWs(weekStart(todayISO()))}>Bu hafta</button>
          <button onClick={() => setWs(addDays(ws, 7))}>Sonraki →</button>
          <button className="primary" disabled={!drafts} onClick={async () => { await api('/time/submit', { body: { weekStart: ws } }); reload(); }}>Haftayı onaya gönder</button>
        </div>
      </div>
      {!!rejected.length && <div className="banner" style={{ marginBottom: 12 }}>{rejected.length} kayıt düzeltilmek üzere geri gönderildi. Düzeltip haftayı tekrar gönderin.</div>}
      <ErrorBox error={err} />
      <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
        <table className="list">
          <thead><tr><th>İş / görev</th>{days.map((d, i) => <th key={d} style={{ textAlign: 'center', color: hol.has(d) ? 'var(--warn)' : undefined }} title={hol.get(d)}>{DAYS[i]} {new Date(d + 'T12:00:00Z').getUTCDate()}</th>)}<th>Toplam</th></tr></thead>
          <tbody>
            {rows.map((r) => {
              const rowTotal = Object.values(r.cells).flat().reduce((s: number, e: any) => s + e.minutes, 0);
              return (
                <tr key={`${r.jobId}|${r.taskId}`}>
                  <td style={{ minWidth: 220 }}><Link to={`/isler/${r.jobId}`} className="mono">{r.jobNo}</Link> {r.jobTitle}<div className="muted small">{r.taskTitle ?? 'Genel'}</div></td>
                  {days.map((d) => {
                    const list: any[] = r.cells[d] ?? [];
                    const m = list.reduce((s, e) => s + e.minutes, 0);
                    const locked = list.length > 1 || list.some((e) => e.status === 'gonderildi' || e.status === 'onaylandi' || e.runningSince);
                    const st = list[0]?.status;
                    return (
                      <td key={d} style={{ textAlign: 'center', padding: 4 }}>
                        {locked ? <span title={list.map((e) => TIME_STATUS[e.status]).join(', ')} className={st === 'onaylandi' ? 'pill ok' : 'pill'}>{showH(m) || '0'}{list.some((e) => e.runningSince) ? ' ●' : ''}</span> :
                          <input key={`${d}-${m}`} defaultValue={showH(m)} style={{ width: 56, textAlign: 'center', borderColor: st === 'reddedildi' ? 'var(--bad)' : undefined }}
                            onBlur={(e) => e.target.value !== showH(m) && saveCell(r, d, e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />}
                      </td>
                    );
                  })}
                  <td><b>{fmtHours(rowTotal)}</b></td>
                </tr>
              );
            })}
            <tr><td className="muted">Günlük toplam</td>{days.map((d) => <td key={d} style={{ textAlign: 'center' }} className="small">{dayTotal(d) ? fmtHours(dayTotal(d)) : ''}</td>)}<td><b>{fmtHours(total)}</b></td></tr>
          </tbody>
        </table>
        {!rows.length && <div className="empty">Bu hafta için kayıt yok. Aşağıdan satır ekleyin ya da görevlerden sayaç başlatın.</div>}
      </div>
      <div className="card row" style={{ marginTop: 12 }}>
        <b>Satır ekle:</b>
        <select value={addJob} onChange={(e) => { setAddJob(e.target.value); setAddTask(''); }} style={{ width: 280 }}>
          <option value="">İş seçin</option>{(jobs ?? []).map((j) => <option key={j.id} value={j.id}>{j.jobNo} · {j.title}</option>)}
        </select>
        <select value={addTask} onChange={(e) => setAddTask(e.target.value)} style={{ width: 240 }} disabled={!addJob}>
          <option value="">Genel (görevsiz)</option>{(jobTasks ?? []).filter((t) => t.status !== 'tamam').map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
        </select>
        <button disabled={!addJob} onClick={() => {
          const j = jobs!.find((x) => x.id === addJob)!; const t = jobTasks?.find((x) => x.id === addTask);
          setExtra([...extra, { jobId: j.id, taskId: t?.id ?? null, jobNo: j.jobNo, jobTitle: j.title, taskTitle: t?.title ?? null }]); setAddJob(''); setAddTask('');
        }}>Ekle</button>
        <span className="muted small">Hücreye 1,5 ya da 1:30 yazabilirsiniz. Gönderilen haftalar onaylanınca kilitlenir.</span>
      </div>
      <div className="row" style={{ marginTop: 8 }}><Pill>Taslak</Pill><Pill>Gönderildi (kilitli)</Pill><Pill tone="ok">Onaylandı</Pill></div>
    </>
  );
}
