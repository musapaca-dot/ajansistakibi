import { useEffect, useRef, useState } from 'react';
import { fmtDateTime } from '../lib/format';

export interface NoteInput { body: string; x?: number | null; y?: number | null; page?: number | null; timeSec?: number | null }

const kind = (mime: string) => (mime.startsWith('image/') ? 'image' : mime === 'application/pdf' ? 'pdf' : mime.startsWith('video/') ? 'video' : 'other');
const fmtTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function ProofViewer({ versions, annotations, fileUrl, canAnnotate, onAnnotate, onResolve }: {
  versions: any[]; annotations: any[]; fileUrl: (versionId: string) => string;
  canAnnotate: boolean; onAnnotate: (versionId: string, n: NoteInput) => Promise<void>; onResolve?: (id: string, resolved: boolean) => void;
}) {
  const latest = versions[versions.length - 1];
  const [vid, setVid] = useState<string>(latest?.id);
  const [compare, setCompare] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ x: number | null; y: number | null; timeSec: number | null } | null>(null);
  const [body, setBody] = useState('');
  const [page, setPage] = useState('');
  const [active, setActive] = useState<string | null>(null);
  const [showResolved, setShowResolved] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  useEffect(() => { if (latest && !versions.some((v) => v.id === vid)) setVid(latest.id); }, [versions]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setVid(latest?.id); }, [latest?.id]);
  const v = versions.find((x) => x.id === vid) ?? latest;
  if (!v) return <div className="empty">Dosya yok.</div>;
  const k = kind(v.mime);
  const notes = annotations.filter((a) => a.versionId === v.id);
  const visible = notes.filter((n) => showResolved || !n.resolved);
  const cmp = compare ? versions.find((x) => x.id === compare) : null;

  const clickImage = (e: React.MouseEvent<HTMLImageElement>) => {
    if (!canAnnotate) return;
    const r = e.currentTarget.getBoundingClientRect();
    setDraft({ x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, timeSec: null });
  };
  const submit = async () => {
    if (!body.trim()) return;
    await onAnnotate(v.id, {
      body, x: draft?.x ?? null, y: draft?.y ?? null, page: k === 'pdf' && page ? Number(page) : null,
      timeSec: k === 'video' ? (draft?.timeSec ?? videoRef.current?.currentTime ?? null) : null,
    });
    setBody(''); setDraft(null); setPage('');
  };

  return (
    <div className="grid" style={{ gridTemplateColumns: 'minmax(0, 1fr) 340px', alignItems: 'start' }}>
      <div className="stack">
        <div className="row between">
          <div className="row">
            {versions.map((x) => <button key={x.id} className={`small ${x.id === v.id ? 'primary' : ''}`} onClick={() => { setVid(x.id); setDraft(null); }}>v{x.version}</button>)}
          </div>
          <div className="row">
            {k === 'image' && versions.length > 1 && (
              <select value={compare ?? ''} onChange={(e) => setCompare(e.target.value || null)} style={{ width: 200 }}>
                <option value="">Karşılaştırma kapalı</option>
                {versions.filter((x) => x.id !== v.id && kind(x.mime) === 'image').map((x) => <option key={x.id} value={x.id}>v{x.version} ile yan yana</option>)}
              </select>
            )}
            <a href={fileUrl(v.id)} target="_blank" rel="noreferrer"><button className="small">İndir / tam ekran</button></a>
          </div>
        </div>
        <div className={cmp ? 'grid cols-2' : ''} style={cmp ? { gap: 8 } : undefined}>
          {cmp && (
            <div className="proof-stage"><img src={fileUrl(cmp.id)} alt={`v${cmp.version}`} style={{ cursor: 'default' }} />
              <span className="pill" style={{ position: 'absolute', top: 8, left: 8 }}>v{cmp.version}</span></div>
          )}
          <div className="proof-stage">
            {k === 'image' && (
              <div style={{ position: 'relative', display: 'inline-block' }}>
                <img src={fileUrl(v.id)} alt={v.fileName} onClick={clickImage} draggable={false} />
                {visible.filter((n) => n.x != null).map((n) => (
                  <div key={n.id} className={`pin ${n.resolved ? 'resolved' : ''}`} style={{ left: `${n.x * 100}%`, top: `${n.y * 100}%`, outline: active === n.id ? '3px solid var(--accent)' : undefined }}
                    onClick={() => setActive(n.id)}>{notes.indexOf(n) + 1}</div>
                ))}
                {draft?.x != null && <div className="pin draft" style={{ left: `${draft.x * 100}%`, top: `${draft.y! * 100}%` }}>+</div>}
                {cmp && <span className="pill accent" style={{ position: 'absolute', top: 8, left: 8 }}>v{v.version}</span>}
              </div>
            )}
            {k === 'pdf' && <iframe src={fileUrl(v.id)} title={v.fileName} style={{ width: '100%', height: '78vh', border: 0 }} />}
            {k === 'video' && <video ref={videoRef} src={fileUrl(v.id)} controls style={{ maxWidth: '100%', maxHeight: '75vh' }} />}
            {k === 'other' && <div className="empty">Bu dosya türü tarayıcıda gösterilemiyor. <a href={fileUrl(v.id)}>İndirin</a>.</div>}
          </div>
        </div>
        <div className="muted small">{v.fileName} · {fmtDateTime(v.createdAt)}{v.uploadedByName ? ` · ${v.uploadedByName}` : ''}</div>
      </div>

      <div className="stack">
        {canAnnotate && (
          <div className="card stack">
            <b>Not ekle</b>
            <div className="muted small">
              {k === 'image' && (draft ? 'Noktayı işaretlediniz. Notunuzu yazın.' : 'Görselde ilgili yere tıklayın ya da genel not yazın.')}
              {k === 'video' && 'Not, videonun durduğu saniyeye bağlanır.'}
              {k === 'pdf' && 'İsterseniz sayfa numarası belirtin.'}
            </div>
            {k === 'pdf' && <input type="number" min={1} placeholder="Sayfa" value={page} onChange={(e) => setPage(e.target.value)} />}
            {k === 'video' && <button className="small" type="button" onClick={() => setDraft({ x: null, y: null, timeSec: videoRef.current?.currentTime ?? 0 })}>
              Şu anki saniyeyi al {draft?.timeSec != null ? `(${fmtTime(draft.timeSec)})` : ''}</button>}
            <textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="ör. Logo biraz büyüsün" />
            <div className="row"><button className="primary" onClick={submit} disabled={!body.trim()}>Notu ekle</button>{draft && <button onClick={() => setDraft(null)}>İşareti kaldır</button>}</div>
          </div>
        )}
        <div className="row between"><b>Notlar · v{v.version}</b>
          {notes.some((n) => n.resolved) && <label style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><input type="checkbox" style={{ width: 'auto' }} checked={showResolved} onChange={(e) => setShowResolved(e.target.checked)} />Çözülenleri göster</label>}
        </div>
        {!visible.length && <div className="muted small">Bu versiyonda not yok.</div>}
        {visible.map((n) => (
          <div key={n.id} className={`note ${active === n.id ? 'active' : ''}`} onClick={() => setActive(n.id)} style={{ opacity: n.resolved ? 0.6 : 1 }}>
            <div className="row between small">
              <span><b>{notes.indexOf(n) + 1}.</b> {n.authorName}{n.internal && <span className="pill" style={{ marginLeft: 4 }}>iç not</span>}</span>
              <span className="muted">{fmtDateTime(n.createdAt)}</span>
            </div>
            <div style={{ whiteSpace: 'pre-wrap', marginTop: 4 }}>{n.body}</div>
            <div className="row small muted" style={{ marginTop: 4 }}>
              {n.page && <span>Sayfa {n.page}</span>}
              {n.timeSec != null && <a onClick={(e) => { e.stopPropagation(); if (videoRef.current) { videoRef.current.currentTime = n.timeSec; videoRef.current.pause(); } }} style={{ cursor: 'pointer' }}>⏱ {fmtTime(n.timeSec)}</a>}
              {onResolve && <a style={{ cursor: 'pointer', marginLeft: 'auto' }} onClick={(e) => { e.stopPropagation(); onResolve(n.id, !n.resolved); }}>{n.resolved ? 'Yeniden aç' : 'Çözüldü'}</a>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
