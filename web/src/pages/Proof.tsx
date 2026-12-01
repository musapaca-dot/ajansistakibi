import { useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { useApi } from '../lib/hooks';
import { useAuth, canPlan } from '../lib/auth';
import { ASSET_STATUS, fmtDateTime } from '../lib/format';
import { ErrorBox, Loading, Modal, Pill, assetTone } from '../components/ui';
import { ProofViewer } from '../components/ProofViewer';

export function Proof() {
  const { id } = useParams();
  const { me } = useAuth();
  const { data: a, reload, error } = useApi<any>(`/assets/${id}`);
  const [err, setErr] = useState<string | null>(null);
  const [link, setLink] = useState<any>(null);
  const [decide, setDecide] = useState<null | 'ic' | 'musteri'>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const isClient = me?.role === 'client';
  if (error) return <div className="error">{error}</div>;
  if (!a) return <Loading />;

  const run = async (fn: () => Promise<unknown>) => { setErr(null); try { await fn(); reload(); } catch (e) { setErr((e as Error).message); } };
  const upload = () => run(async () => {
    const f = fileRef.current?.files?.[0]; if (!f) return;
    const fd = new FormData(); fd.append('file', f);
    await api(`/assets/${a.id}/versions`, { form: fd });
    if (fileRef.current) fileRef.current.value = '';
  });

  return (
    <>
      <div className="page-head">
        <div>
          {!isClient && <div className="muted small"><Link to={`/isler/${a.jobId}?sekme=dosyalar`}>{a.jobNo} {a.jobTitle}</Link> · {a.clientName} / {a.brandName}</div>}
          {isClient && <div className="muted small"><Link to="/">← Tüm dosyalar</Link> · {a.brandName} · {a.jobNo}</div>}
          <h1>{a.title}</h1>
          <div className="row">
            <Pill tone={assetTone(a.status)}>{ASSET_STATUS[a.status]}</Pill>
            {!isClient && <Pill tone={a.overLimit ? 'bad' : undefined}>Müşteri turu {a.round} / {a.revisionLimit}</Pill>}
            {a.overLimit && !isClient && <span className="small" style={{ color: 'var(--bad)' }}>Revizyon hakkı aşıldı. Ek ücret konuşulmalı.</span>}
          </div>
        </div>
        <div className="row">
          {!isClient && a.status !== 'onaylandi' && (
            <>
              <input type="file" ref={fileRef} style={{ display: 'none' }} onChange={upload} accept="image/*,application/pdf,video/*" />
              <button onClick={() => fileRef.current?.click()}>Yeni versiyon yükle</button>
            </>
          )}
          {!isClient && a.status === 'ic_inceleme' && canPlan(me?.role) && <button className="primary" onClick={() => setDecide('ic')}>İç onay kararı</button>}
          {!isClient && a.status === 'ic_onayli' && (
            <button className="primary" onClick={() => run(async () => setLink(await api(`/assets/${a.id}/send`, { body: {} })))}>Müşteriye gönder</button>
          )}
          {a.status === 'musteri_incelemesi' && <button className="primary" onClick={() => setDecide('musteri')}>{isClient ? 'Onayla / revizyon iste' : 'Müşteri kararını kaydet'}</button>}
        </div>
      </div>
      <ErrorBox error={err} />
      <ProofViewer versions={a.versions} annotations={a.annotations} fileUrl={(v) => `/api/files/${v}`}
        canAnnotate={a.status !== 'onaylandi'}
        onAnnotate={async (vid, n) => { await api(`/versions/${vid}/annotations`, { body: n }); reload(); }}
        onResolve={isClient ? undefined : async (nid, resolved) => { await api(`/annotations/${nid}`, { method: 'PATCH', body: { resolved } }); reload(); }} />
      {!!a.approvals.length && (
        <div className="card" style={{ marginTop: 16 }}>
          <h2>Karar geçmişi</h2>
          <table className="list"><tbody>{a.approvals.slice().reverse().map((p: any) => (
            <tr key={p.id}>
              <td>{fmtDateTime(p.createdAt)}</td>
              <td>{p.stage === 'ic' ? 'İç onay' : 'Müşteri'}</td>
              <td><Pill tone={p.decision === 'onay' ? 'ok' : 'warn'}>{p.decision === 'onay' ? 'Onay' : 'Revizyon'}</Pill></td>
              <td>v{a.versions.find((v: any) => v.id === p.versionId)?.version}</td>
              <td>{p.byName}</td><td>{p.note}</td>
            </tr>
          ))}</tbody></table>
        </div>
      )}
      {link && (
        <Modal title="Müşteriye gönderildi" onClose={() => setLink(null)}>
          <div className="stack">
            <div>Bu linki müşterinize e-posta veya WhatsApp ile gönderin. Giriş yapmadan inceleyip onay verebilir. Sistemde müşteri kullanıcısı varsa ona bildirim de gitti.</div>
            <input readOnly value={link.url} onFocus={(e) => e.target.select()} />
            <div className="row"><button className="primary" onClick={() => navigator.clipboard?.writeText(link.url)}>Linki kopyala</button></div>
            {link.overLimit && <div className="error">Bu, {link.round}. müşteri turu. Revizyon hakkı {link.revisionLimit} idi; ekibe uyarı gönderildi.</div>}
          </div>
        </Modal>
      )}
      {decide && <DecisionModal stage={decide} isClient={isClient} onClose={() => setDecide(null)} onDone={(d) => run(async () => {
        if (decide === 'ic') await api(`/assets/${a.id}/internal-decision`, { body: { decision: d.decision, note: d.note } });
        else await api(`/assets/${a.id}/client-decision`, { body: d });
        setDecide(null);
      })} />}
    </>
  );
}

export function DecisionModal({ stage, isClient, onClose, onDone, askName }: {
  stage: 'ic' | 'musteri'; isClient?: boolean; askName?: boolean; onClose: () => void;
  onDone: (d: { decision: 'onay' | 'revizyon'; note: string; onBehalfOf?: string; name?: string }) => void;
}) {
  const [note, setNote] = useState('');
  const [who, setWho] = useState('');
  const onBehalf = stage === 'musteri' && !isClient && !askName;
  return (
    <Modal title={stage === 'ic' ? 'İç onay' : 'Müşteri kararı'} onClose={onClose}>
      <div className="stack">
        {onBehalf && <label>Kararı veren kişi (müşteri tarafı)<input value={who} onChange={(e) => setWho(e.target.value)} placeholder="ör. Ayşe Yılmaz, Boyner" /></label>}
        <label>Not (revizyonda zorunlu)<textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Revizyon istiyorsanız ne değişmeli? Ayrıntılar için görsel üzerine not da ekleyebilirsiniz." /></label>
        <div className="row">
          <button className="ok" onClick={() => onDone({ decision: 'onay', note, onBehalfOf: who || undefined })}>Onayla</button>
          <button disabled={!note.trim()} onClick={() => onDone({ decision: 'revizyon', note, onBehalfOf: who || undefined })}>Revizyon iste</button>
        </div>
      </div>
    </Modal>
  );
}
