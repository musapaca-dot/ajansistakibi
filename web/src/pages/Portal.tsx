import { Link } from 'react-router-dom';
import { useApi } from '../lib/hooks';
import { ASSET_STATUS, fmtDateTime } from '../lib/format';
import { Loading, Pill, assetTone } from '../components/ui';

export function Portal() {
  const { data } = useApi<any[]>('/portal/assets');
  if (!data) return <Loading />;
  const waiting = data.filter((a) => a.status === 'musteri_incelemesi');
  return (
    <>
      <div className="page-head"><div><h1>Dosyalarınız</h1><div className="muted">{waiting.length ? `${waiting.length} dosya onayınızı bekliyor` : 'Onayınızı bekleyen dosya yok'}</div></div></div>
      <div className="card" style={{ padding: 0 }}>
        <table className="list">
          <thead><tr><th>Dosya</th><th>Marka / İş</th><th>Durum</th><th>Gönderim</th></tr></thead>
          <tbody>{data.map((a) => (
            <tr key={a.id}><td><Link to={`/onay/${a.id}`}>{a.title}</Link></td><td>{a.brandName}<div className="muted small">{a.jobNo} {a.jobTitle}</div></td>
              <td><Pill tone={assetTone(a.status)}>{a.status === 'musteri_incelemesi' ? 'Onayınızı bekliyor' : ASSET_STATUS[a.status]}</Pill></td><td className="small muted">{fmtDateTime(a.sentAt)}</td></tr>
          ))}</tbody>
        </table>
        {!data.length && <div className="empty">Henüz size gönderilmiş dosya yok.</div>}
      </div>
    </>
  );
}
