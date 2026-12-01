import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { ASSET_STATUS } from '../lib/format';
import { ErrorBox, Loading, Pill, assetTone } from '../components/ui';
import { ProofViewer } from '../components/ProofViewer';
import { DecisionModal } from './Proof';

const NAME_KEY = 'onay-adi';
const readName = () => { try { return localStorage.getItem(NAME_KEY) ?? ''; } catch { return ''; } };

export function PublicProof() {
  const { token } = useParams();
  const [a, setA] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  const [name, setName] = useState(readName());
  const [nameOk, setNameOk] = useState(!!readName());
  const [decide, setDecide] = useState(false);
  const load = () => api(`/public/proof/${token}`).then(setA).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, [token]); // eslint-disable-line react-hooks/exhaustive-deps
  const saveName = () => { try { localStorage.setItem(NAME_KEY, name); } catch { /* yok */ } setNameOk(true); };

  if (err && !a) return <div className="content"><div className="error">{err}</div></div>;
  if (!a) return <Loading />;
  return (
    <div className="main">
      <div className="topbar"><b>{a.clientName} · Onay</b><div style={{ flex: 1 }} />{nameOk && <span className="small muted">{name} <a style={{ cursor: 'pointer' }} onClick={() => setNameOk(false)}>değiştir</a></span>}</div>
      <div className="content">
        <div className="page-head">
          <div>
            <div className="muted small">{a.brandName} · {a.jobNo} {a.jobTitle}</div>
            <h1>{a.title}</h1>
            <Pill tone={assetTone(a.status)}>{a.status === 'musteri_incelemesi' ? 'Onayınızı bekliyor' : ASSET_STATUS[a.status]}</Pill>
          </div>
          {a.status === 'musteri_incelemesi' && nameOk && <button className="primary" onClick={() => setDecide(true)}>Onayla / revizyon iste</button>}
        </div>
        <ErrorBox error={err} />
        {!nameOk ? (
          <div className="card stack" style={{ maxWidth: 420 }}>
            <b>Not bırakmak ve onay vermek için adınızı yazın</b>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ad Soyad" />
            <div><button className="primary" disabled={name.trim().length < 2} onClick={saveName}>Devam</button></div>
          </div>
        ) : (
          <ProofViewer versions={a.versions} annotations={a.annotations} fileUrl={(v) => `/api/public/proof/${token}/file/${v}`}
            canAnnotate={a.status === 'musteri_incelemesi'}
            onAnnotate={async (versionId, n) => { await api(`/public/proof/${token}/annotations`, { body: { ...n, versionId, name } }); load(); }} />
        )}
        {decide && <DecisionModal stage="musteri" askName onClose={() => setDecide(false)} onDone={async (d) => {
          setErr(null);
          try { await api(`/public/proof/${token}/decision`, { body: { name, decision: d.decision, note: d.note } }); setDecide(false); load(); }
          catch (e) { setErr((e as Error).message); }
        }} />}
      </div>
    </div>
  );
}
