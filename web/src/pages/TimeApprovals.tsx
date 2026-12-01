import { useState } from 'react';
import { api } from '../lib/api';
import { useApi } from '../lib/hooks';
import { fmtDate, fmtHours } from '../lib/format';
import { Loading } from '../components/ui';

export function TimeApprovals() {
  const { data, reload } = useApi<any[]>('/time/approvals');
  const [note, setNote] = useState('');
  if (!data) return <Loading />;
  const byUser = new Map<string, any[]>();
  for (const e of data) (byUser.get(e.userName) ?? byUser.set(e.userName, []).get(e.userName)!).push(e);
  const review = async (ids: string[], decision: string) => { await api('/time/review', { body: { ids, decision, note: note || undefined } }); setNote(''); reload(); };
  return (
    <>
      <div className="page-head"><div><h1>Zaman onayı</h1><div className="muted">Departmanınızdan gönderilen zaman çizelgeleri</div></div>
        <input placeholder="Geri gönderme notu (isteğe bağlı)" value={note} onChange={(e) => setNote(e.target.value)} style={{ width: 300 }} /></div>
      {!data.length && <div className="card empty">Onay bekleyen kayıt yok.</div>}
      <div className="stack" style={{ gap: 16 }}>
        {[...byUser.entries()].map(([name, list]) => (
          <div key={name} className="card">
            <div className="row between" style={{ marginBottom: 8 }}>
              <h2 style={{ margin: 0 }}>{name} · {fmtHours(list.reduce((s, e) => s + e.minutes, 0))}</h2>
              <div className="row">
                <button className="ok" onClick={() => review(list.map((e) => e.id), 'onaylandi')}>Tümünü onayla</button>
                <button onClick={() => review(list.map((e) => e.id), 'reddedildi')}>Düzeltmeye gönder</button>
              </div>
            </div>
            <table className="list"><tbody>{list.map((e) => (
              <tr key={e.id}><td>{fmtDate(e.date)}</td><td className="mono">{e.jobNo}</td><td>{e.jobTitle}<div className="muted small">{e.taskTitle}{e.note ? ` · ${e.note}` : ''}</div></td><td>{fmtHours(e.minutes)}</td>
                <td><button className="small" onClick={() => review([e.id], 'reddedildi')}>Geri gönder</button></td></tr>
            ))}</tbody></table>
          </div>
        ))}
      </div>
    </>
  );
}
