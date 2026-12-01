import { Fragment, useState } from 'react';
import { useApi } from '../lib/hooks';
import { addDays, fmtDate, todayISO, weekStart } from '../lib/format';
import { Loading } from '../components/ui';

function tone(pct: number) {
  if (pct > 110) return { background: 'var(--bad-soft)', color: 'var(--bad)' };
  if (pct > 85) return { background: 'var(--warn-soft)', color: 'var(--warn)' };
  if (pct > 0) return { background: 'var(--ok-soft)', color: 'var(--ok)' };
  return { color: 'var(--muted)' };
}

export function Capacity() {
  const [from, setFrom] = useState(weekStart(todayISO()));
  const [dept, setDept] = useState('');
  const [mode, setMode] = useState<'planned' | 'logged'>('planned');
  const { data: depts } = useApi<any[]>('/departments');
  const { data } = useApi<any>(`/capacity?from=${from}&weeks=6${dept ? `&departmentId=${dept}` : ''}`);
  return (
    <>
      <div className="page-head">
        <div><h1>Kapasite</h1><div className="muted">Açık görevlerin kalan tahmini saatleri, teslim tarihine kadar iş günlerine dağıtılır. Tatil ve izinler düşülür.</div></div>
        <div className="row">
          <select value={dept} onChange={(e) => setDept(e.target.value)} style={{ width: 180 }}><option value="">Tüm departmanlar</option>{(depts ?? []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
          <button className={mode === 'planned' ? 'primary' : ''} onClick={() => setMode('planned')}>Planlanan</button>
          <button className={mode === 'logged' ? 'primary' : ''} onClick={() => setMode('logged')}>Girilen</button>
          <button onClick={() => setFrom(addDays(from, -7))}>←</button>
          <button onClick={() => setFrom(weekStart(todayISO()))}>Bugün</button>
          <button onClick={() => setFrom(addDays(from, 7))}>→</button>
        </div>
      </div>
      <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
        {!data ? <Loading /> : (
          <table className="list heat">
            <thead><tr><th>Kişi</th>{data.weeks.map((w: string) => <th key={w} style={{ textAlign: 'center' }}>{fmtDate(w)} haftası</th>)}<th>Gecikmiş</th><th>Tarihsiz</th></tr></thead>
            <tbody>
              {data.users.map((u: any, i: number) => (
                <Fragment key={u.id}>
                  {(i === 0 || data.users[i - 1].department !== u.department) && <tr key={'d' + u.id}><td colSpan={data.weeks.length + 3} className="small muted" style={{ background: 'var(--surface-2)' }}>{u.department ?? 'Departmansız'}</td></tr>}
                  <tr key={u.id}>
                    <td>{u.name}<div className="muted small">{u.title}</div></td>
                    {u.weeks.map((w: any) => {
                      const v = mode === 'planned' ? w.planned : w.logged;
                      const pct = w.capacity ? Math.round((v / w.capacity) * 100) : 0;
                      return <td key={w.week} className="cell" style={tone(pct)} title={`${v} / ${w.capacity} saat`}>{w.capacity ? <><b>%{pct}</b><div className="small">{v}/{w.capacity} sa</div></> : <span className="small">izinli</span>}</td>;
                    })}
                    <td className="small" style={{ color: u.overdue ? 'var(--bad)' : undefined }}>{u.overdue ? `${u.overdue} sa` : ''}</td>
                    <td className="small muted">{u.unscheduled ? `${u.unscheduled} sa` : ''}</td>
                  </tr>
                </Fragment>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <div className="muted small" style={{ marginTop: 8 }}>Yeşil: rahat · Sarı: %85 üstü · Kırmızı: %110 üstü. "Tarihsiz" sütunu teslim tarihi olmayan görevlerdir; planlamaya girmesi için tarih verin.</div>
    </>
  );
}
