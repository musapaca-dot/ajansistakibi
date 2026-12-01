import { Link } from 'react-router-dom';
import { useApi } from '../lib/hooks';
import { ASSET_STATUS, fmtDateTime } from '../lib/format';
import { Loading, Pill, assetTone } from '../components/ui';

export function Approvals() {
  const { data } = useApi<any[]>('/approvals/pending');
  if (!data) return <Loading />;
  const groups = ['ic_inceleme', 'revizyon_istendi', 'ic_onayli', 'musteri_incelemesi'];
  return (
    <>
      <div className="page-head"><div><h1>Onaylar</h1><div className="muted">Süreçteki tüm dosyalar</div></div></div>
      <div className="grid cols-2" style={{ alignItems: 'start' }}>
        {groups.map((g) => {
          const list = data.filter((a) => a.status === g);
          return (
            <div key={g} className="card">
              <h2><Pill tone={assetTone(g)}>{ASSET_STATUS[g]}</Pill> <span className="muted">{list.length}</span></h2>
              {!list.length && <div className="muted small">Yok.</div>}
              {list.map((a) => (
                <div key={a.id} className="row between" style={{ padding: '5px 0', borderBottom: '1px solid var(--border)' }}>
                  <span><Link to={`/onay/${a.id}`}>{a.title}</Link><div className="muted small">{a.clientName} · <span className="mono">{a.jobNo}</span> {a.jobTitle}</div></span>
                  <span className="small muted" style={{ textAlign: 'right' }}>{fmtDateTime(a.updatedAt)}<br />tur {a.round}/{a.revisionLimit}</span>
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </>
  );
}
