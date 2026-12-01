import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { PRIORITY, TASK_STATUS, fmtHours } from '../lib/format';
import { Avatars, Drawer, Modal } from './ui';
import { UserPicker } from './UserPicker';
import { Comments } from './Comments';
import { useTimer } from './timer';

export function TaskDrawer({ task, tasks, onClose, onChange, onDelete }: {
  task: any; tasks: any[]; onClose: () => void; onChange: (t: any) => void; onDelete: (id: string) => void;
}) {
  const [t, setT] = useState(task);
  const [err, setErr] = useState<string | null>(null);
  const [picker, setPicker] = useState(false);
  const [sub, setSub] = useState('');
  const { running, start, stop } = useTimer();
  useEffect(() => setT(task), [task]);

  const save = async (patch: Record<string, unknown>) => {
    setErr(null);
    try { const n = await api(`/tasks/${t.id}`, { method: 'PATCH', body: patch }); setT(n); onChange(n); }
    catch (e) { setErr((e as Error).message); setT(task); }
  };
  const field = (k: string, v: unknown) => { setT({ ...t, [k]: v }); };
  const subs = tasks.filter((x) => x.parentId === t.id);
  const others = tasks.filter((x) => x.id !== t.id && x.parentId !== t.id && !x.parentId);
  const isRunning = running?.taskId === t.id;

  return (
    <Drawer onClose={onClose}>
      <div className="row between" style={{ marginBottom: 8 }}>
        <span className="muted mono">{t.jobNo}</span>
        <div className="row">
          {isRunning ? <button className="ok" onClick={stop}>■ Sayacı durdur</button> : <button onClick={() => start(t.jobId, t.id)}>▶ Sayaç başlat</button>}
          <button className="ghost" onClick={onClose}>✕</button>
        </div>
      </div>
      <input className="inline-input" style={{ fontSize: 18, fontWeight: 600 }} value={t.title} onChange={(e) => field('title', e.target.value)} onBlur={() => t.title !== task.title && t.title.trim() && save({ title: t.title })} />
      {err && <div className="error" style={{ margin: '8px 0' }}>{err}</div>}
      <div className="grid cols-3" style={{ gap: 8, margin: '12px 0' }}>
        <label>Durum<select value={t.status} onChange={(e) => save({ status: e.target.value })}>{Object.entries(TASK_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label>Öncelik<select value={t.priority} onChange={(e) => save({ priority: e.target.value })}>{Object.entries(PRIORITY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label>Tekrar<select value={t.recurrence ?? ''} onChange={(e) => save({ recurrence: e.target.value || null })}>
          <option value="">Yok</option><option value="gunluk">Her gün</option><option value="haftalik">Her hafta</option><option value="aylik">Her ay</option></select></label>
        <label>Başlangıç<input type="date" value={t.startDate ?? ''} onChange={(e) => save({ startDate: e.target.value || null })} /></label>
        <label>Teslim<input type="date" value={t.dueDate ?? ''} onChange={(e) => save({ dueDate: e.target.value || null })} /></label>
        <label>Tahmini saat<input type="number" min={0} step={0.5} value={t.estimateHours ?? ''} onChange={(e) => field('estimateHours', e.target.value)}
          onBlur={() => save({ estimateHours: t.estimateHours === '' || t.estimateHours == null ? null : Number(t.estimateHours) })} /></label>
      </div>
      <div className="row between" style={{ margin: '8px 0' }}>
        <div className="row"><span className="muted small">Kişiler:</span> <Avatars people={t.assignees} max={6} /> <span className="small">{t.assignees.map((a: any) => a.name).join(', ')}</span></div>
        <button className="small" onClick={() => setPicker(true)}>Değiştir</button>
      </div>
      {t.loggedMinutes > 0 && <div className="muted small">Bu göreve girilen süre: {fmtHours(t.loggedMinutes)}</div>}
      <label style={{ marginTop: 12 }}>Açıklama
        <textarea value={t.description} onChange={(e) => field('description', e.target.value)} onBlur={() => t.description !== task.description && save({ description: t.description })} />
      </label>
      <div style={{ marginTop: 16 }}>
        <h3>Bekledikleri</h3>
        <div className="muted small" style={{ marginBottom: 6 }}>Seçili görevler bitmeden bu görev tamamlanamaz.</div>
        <div className="check-list" style={{ maxHeight: 160, overflow: 'auto' }}>
          {others.map((o) => (
            <label key={o.id}><input type="checkbox" checked={t.dependsOn.includes(o.id)} onChange={async () => {
              const next = t.dependsOn.includes(o.id) ? t.dependsOn.filter((x: string) => x !== o.id) : [...t.dependsOn, o.id];
              try { const n = await api(`/tasks/${t.id}/dependencies`, { method: 'PUT', body: { dependsOn: next } }); setT(n); onChange(n); } catch (e) { setErr((e as Error).message); }
            }} />{o.title}</label>
          ))}
        </div>
      </div>
      {!t.parentId && (
        <div style={{ marginTop: 16 }}>
          <h3>Alt görevler</h3>
          {subs.map((s) => (
            <div key={s.id} className="check-list"><label><input type="checkbox" checked={s.status === 'tamam'} onChange={async () => {
              try { const n = await api(`/tasks/${s.id}`, { method: 'PATCH', body: { status: s.status === 'tamam' ? 'yapilacak' : 'tamam' } }); onChange(n); } catch (e) { setErr((e as Error).message); }
            }} />{s.title}</label></div>
          ))}
          <form className="row" onSubmit={async (e) => { e.preventDefault(); if (!sub.trim()) return; const n = await api('/tasks', { body: { jobId: t.jobId, parentId: t.id, title: sub } }); onChange(n); setSub(''); }}>
            <input placeholder="Alt görev ekle" value={sub} onChange={(e) => setSub(e.target.value)} style={{ flex: 1 }} /><button>Ekle</button>
          </form>
        </div>
      )}
      <div style={{ marginTop: 20 }}>
        <h3>Yorumlar</h3>
        <Comments entityType="task" entityId={t.id} />
      </div>
      <div style={{ marginTop: 24 }}>
        <button className="danger small" onClick={async () => { if (window.confirm('Görev silinsin mi?')) { await api(`/tasks/${t.id}`, { method: 'DELETE' }); onDelete(t.id); } }}>Görevi sil</button>
      </div>
      {picker && <AssigneeModal task={t} onClose={() => setPicker(false)} onSaved={(n) => { setT(n); onChange(n); setPicker(false); }} />}
    </Drawer>
  );
}

function AssigneeModal({ task, onClose, onSaved }: { task: any; onClose: () => void; onSaved: (t: any) => void }) {
  const [ids, setIds] = useState<string[]>(task.assignees.map((a: any) => a.id));
  return (
    <Modal title="Kişileri seç" onClose={onClose}>
      <div className="muted small" style={{ marginBottom: 8 }}>Yüzdeler, görevin teslim haftasındaki doluluk oranıdır.</div>
      <UserPicker value={ids} onChange={setIds} dueDate={task.dueDate} />
      <div className="row" style={{ marginTop: 12 }}>
        <button className="primary" onClick={async () => onSaved(await api(`/tasks/${task.id}/assignees`, { method: 'PUT', body: { userIds: ids } }))}>Kaydet</button>
        <button onClick={onClose}>Vazgeç</button>
      </div>
    </Modal>
  );
}
