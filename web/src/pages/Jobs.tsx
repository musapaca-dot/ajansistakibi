import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useApi } from '../lib/hooks';
import { fmtDate, fmtHours, isOverdue, STAGES } from '../lib/format';
import { Loading, Pill, stageTone } from '../components/ui';

export function Jobs() {
  const [params, setParams] = useSearchParams();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const client = params.get('musteri') ?? '';
  const stage = params.get('asama') ?? '';
  const mine = params.get('benim') === '1';
  const showClosed = params.get('kapali') === '1';
  const qs = new URLSearchParams();
  if (client) qs.set('clientId', client);
  if (stage) qs.set('stage', stage);
  if (mine) qs.set('mine', '1');
  if (!showClosed && !stage) qs.set('open', '1');
  const { data } = useApi<any[]>(`/jobs?${qs}`);
  const { data: clients } = useApi<any[]>('/clients');
  const set = (k: string, v: string) => { const p = new URLSearchParams(params); if (v) p.set(k, v); else p.delete(k); setParams(p); };
  const list = (data ?? []).filter((j) => !q || (j.jobNo + ' ' + j.title + ' ' + j.brandName).toLocaleLowerCase('tr').includes(q.toLocaleLowerCase('tr')));
  return (
    <>
      <div className="page-head">
        <div><h1>İşler</h1><div className="muted">{list.length} iş</div></div>
        <div className="row">
          <input placeholder="Filtrele" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 180 }} />
          <select value={client} onChange={(e) => set('musteri', e.target.value)} style={{ width: 160 }}>
            <option value="">Tüm müşteriler</option>
            {(clients ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select value={stage} onChange={(e) => set('asama', e.target.value)} style={{ width: 150 }}>
            <option value="">Tüm aşamalar</option>
            {Object.entries(STAGES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <button className={mine ? 'primary' : ''} onClick={() => set('benim', mine ? '' : '1')}>Benim işlerim</button>
          <button className={showClosed ? 'primary' : ''} onClick={() => set('kapali', showClosed ? '' : '1')}>Kapananlar dahil</button>
        </div>
      </div>
      <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
        {!data ? <Loading /> : !list.length ? <div className="empty">İş bulunamadı. <Link to="/isler/yeni">Yeni iş açın</Link>.</div> : (
          <table className="list">
            <thead><tr><th>İş no</th><th>İş</th><th>Müşteri / Marka</th><th>Aşama</th><th>İlerleme</th><th>Teslim</th><th>Sorumlu</th><th>Saat</th></tr></thead>
            <tbody>
              {list.map((j) => (
                <tr key={j.id} className="click" onClick={() => nav(`/isler/${j.id}`)}>
                  <td className="mono">{j.jobNo}</td>
                  <td>{j.title}{j.pendingApprovals > 0 && <> <Pill tone="accent">{j.pendingApprovals} onay</Pill></>}</td>
                  <td>{j.clientName} <span className="muted">/ {j.brandName}</span>{j.campaignName && <div className="muted small">{j.campaignName}</div>}</td>
                  <td><Pill tone={stageTone(j.stage)}>{STAGES[j.stage]}</Pill></td>
                  <td><div className="row" style={{ flexWrap: 'nowrap' }}><div className="progress" style={{ width: 70 }}><div style={{ width: `${j.taskCount ? (100 * j.doneCount) / j.taskCount : 0}%` }} /></div><span className="small muted">{j.doneCount}/{j.taskCount}</span></div></td>
                  <td style={{ color: isOverdue(j.dueDate) && j.stage !== 'kapandi' ? 'var(--bad)' : undefined }}>{fmtDate(j.dueDate)}</td>
                  <td>{j.ownerName}</td>
                  <td className="small">{j.minutes ? fmtHours(j.minutes) : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
