import { useState } from 'react';
import { api } from '../lib/api';
import { useApi } from '../lib/hooks';
import { fmtDateTime, initials } from '../lib/format';

export function Comments({ entityType, entityId }: { entityType: 'job' | 'task'; entityId: string }) {
  const { data, reload, setData } = useApi<any[]>(`/comments?entityType=${entityType}&entityId=${entityId}`);
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (!body.trim()) return;
    setBusy(true);
    try {
      const c = await api('/comments', { body: { entityType, entityId, body } });
      setData([...(data ?? []), c]); setBody('');
    } finally { setBusy(false); reload(); }
  };
  return (
    <div className="stack">
      {(data ?? []).map((c) => (
        <div key={c.id} className="row" style={{ alignItems: 'flex-start', gap: 10 }}>
          <span className="avatar">{initials(c.authorName)}</span>
          <div style={{ flex: 1 }}>
            <div className="small"><b>{c.authorName}</b> <span className="muted">{fmtDateTime(c.createdAt)}</span></div>
            <div style={{ whiteSpace: 'pre-wrap' }}>{c.body}</div>
          </div>
        </div>
      ))}
      {data && !data.length && <div className="muted small">Henüz yorum yok.</div>}
      <textarea placeholder="Yorum yazın. Birini haberdar etmek için @Ad Soyad yazın." value={body} onChange={(e) => setBody(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) send(); }} />
      <div><button className="primary" disabled={busy || !body.trim()} onClick={send}>Gönder</button> <span className="muted small">Ctrl+Enter</span></div>
    </div>
  );
}
