import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useApi } from '../lib/hooks';
import { useAuth } from '../lib/auth';
import { addDays, fmtDate, fmtHours, PRIORITY, TASK_STATUS, todayISO } from '../lib/format';
import { useTimer } from '../components/timer';
import { Loading, Pill } from '../components/ui';

export function Today() {
  const { me } = useAuth();
  const { data, reload } = useApi<any>('/dashboard/me');
  const { data: missing } = useApi<any[]>('/time/missing');
  const { running, start } = useTimer();
  if (!data) return <Loading />;
  const t = todayISO(), week = addDays(t, 7);
  const groups: [string, any[]][] = [
    ['Gecikmiş', data.tasks.filter((x: any) => x.dueDate && x.dueDate < t)],
    ['Bugün', data.tasks.filter((x: any) => x.dueDate === t)],
    ['Bu hafta', data.tasks.filter((x: any) => x.dueDate && x.dueDate > t && x.dueDate <= week)],
    ['Daha sonra', data.tasks.filter((x: any) => x.dueDate && x.dueDate > week)],
    ['Tarihsiz', data.tasks.filter((x: any) => !x.dueDate)],
  ];
  const done = async (id: string) => {
    try { await api(`/tasks/${id}`, { method: 'PATCH', body: { status: 'tamam' } }); } catch (e) { alertMsg(e); }
    reload();
  };
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Günaydın, {me?.name.split(' ')[0]}</h1>
          <div className="muted">{fmtDate(t, true)} · Bugün {fmtHours(data.loggedToday)}, bu hafta {fmtHours(data.loggedWeek)} girdiniz.</div>
        </div>
      </div>
      {!!missing?.length && (
        <div className="banner" style={{ marginBottom: 16 }}>
          Son iki haftada {missing.length} iş gününde zaman girişiniz eksik görünüyor ({missing.slice(0, 4).map((m) => fmtDate(m.date)).join(', ')}{missing.length > 4 ? '…' : ''}). <Link to="/zaman">Zaman çizelgesine git</Link>
        </div>
      )}
      <div className="grid cols-2" style={{ alignItems: 'start' }}>
        <div className="card">
          <h2>Görevlerim</h2>
          {!data.tasks.length && <div className="empty">Açık göreviniz yok.</div>}
          {groups.filter(([, l]) => l.length).map(([name, list]) => (
            <div key={name} style={{ marginBottom: 14 }}>
              <div className={`small ${name === 'Gecikmiş' ? '' : 'muted'}`} style={{ color: name === 'Gecikmiş' ? 'var(--bad)' : undefined, marginBottom: 4 }}>{name} · {list.length}</div>
              {list.map((tk: any) => (
                <div key={tk.id} className="row" style={{ padding: '6px 0', borderBottom: '1px solid var(--border)', flexWrap: 'nowrap' }}>
                  <input type="checkbox" style={{ width: 'auto' }} title="Tamamlandı" onChange={() => done(tk.id)} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <Link to={`/isler/${tk.jobId}?gorev=${tk.id}`}>{tk.title}</Link>
                    <div className="muted small"><span className="mono">{tk.jobNo}</span> {tk.jobTitle}{tk.dueDate ? ` · ${fmtDate(tk.dueDate)}` : ''}</div>
                  </div>
                  {tk.priority === 'acil' || tk.priority === 'yuksek' ? <Pill tone={tk.priority === 'acil' ? 'bad' : 'warn'}>{PRIORITY[tk.priority]}</Pill> : null}
                  {tk.status !== 'yapilacak' && <Pill>{TASK_STATUS[tk.status]}</Pill>}
                  {running?.taskId === tk.id ? <Pill tone="ok">Sayaç çalışıyor</Pill> :
                    <button className="small" onClick={() => start(tk.jobId, tk.id)} title="Bu görev için sayaç başlat">▶</button>}
                </div>
              ))}
            </div>
          ))}
        </div>
        <div className="card">
          <h2>{['admin', 'manager', 'traffic'].includes(me?.role ?? '') ? 'İç onayınızı bekleyen dosyalar' : 'Revizyon istenen dosyalarınız'}</h2>
          {!data.approvals.length && <div className="empty">Bekleyen dosya yok.</div>}
          {data.approvals.map((a: any) => (
            <div key={a.id} style={{ padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
              <Link to={`/onay/${a.id}`}>{a.title}</Link> <span className="muted mono">{a.jobNo}</span>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

export function alertMsg(e: unknown) { window.alert((e as Error).message); }
