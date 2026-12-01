import { useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import { useApi } from '../lib/hooks';
import { useAuth, canApprove } from '../lib/auth';
import { ASSET_STATUS, BRIEF_STATUS, fmtDate, fmtDateTime, fmtHours, PRIORITY, STAGES, todayISO } from '../lib/format';
import { Avatars, ErrorBox, Loading, Modal, Pill, assetTone } from '../components/ui';
import { TaskList, Kanban, Gantt } from '../components/TaskViews';
import { TaskDrawer } from '../components/TaskDrawer';
import { Comments } from '../components/Comments';
import { UserPicker } from '../components/UserPicker';

const BRIEF_FIELDS: [string, string, string][] = [
  ['arkaPlan', 'Arka plan', 'Marka ve pazar durumu, neden bu işi yapıyoruz?'],
  ['hedef', 'İletişim hedefi', 'Bu iş neyi değiştirmeli? (bilinirlik, satış, algı…)'],
  ['hedefKitle', 'Hedef kitle', 'Kime konuşuyoruz? Ne düşünüyor, ne hissediyor?'],
  ['anaMesaj', 'Tek bir ana mesaj', 'Kitlenin aklında kalması gereken tek şey'],
  ['tonVeUslup', 'Ton ve üslup', ''],
  ['teslimatlar', 'Teslimatlar', 'Film süreleri, adaptasyon ölçüleri, adetler'],
  ['butce', 'Bütçe', 'Prodüksiyon ve medya bütçesi bilgisi'],
  ['zorunluluklar', 'Zorunluluklar', 'Logo, yasal metin, kampanya koşulları, marka kuralları'],
  ['referanslar', 'Referanslar', 'Linkler, önceki işler, rakip örnekleri'],
  ['basariKriteri', 'Başarı kriteri', 'İşin başarılı olduğunu neye bakarak anlayacağız?'],
];
const CHANNELS = ['TV', 'Dijital video', 'Sosyal medya', 'Açık hava', 'Basılı', 'Radyo', 'Mağaza içi', 'CRM / E-posta', 'Web'];

export function JobDetail() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const { me } = useAuth();
  const { data: job, reload: reloadJob, error } = useApi<any>(`/jobs/${id}`);
  const { data: tasks, setData: setTasks, reload: reloadTasks } = useApi<any[]>(`/jobs/${id}/tasks`);
  const tab = params.get('sekme') ?? 'gorevler';
  const view = params.get('gorunum') ?? 'liste';
  const openTaskId = params.get('gorev');
  const setParam = (k: string, v: string | null) => { const p = new URLSearchParams(params); if (v) p.set(k, v); else p.delete(k); setParams(p, { replace: true }); };
  const [newTask, setNewTask] = useState('');
  const [members, setMembers] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  if (error) return <div className="error">{error}</div>;
  if (!job || !tasks) return <Loading />;

  const patchJob = async (patch: Record<string, unknown>) => { await api(`/jobs/${id}`, { method: 'PATCH', body: patch }); reloadJob(); };
  const upsertTask = (t: any) => setTasks((tasks.some((x) => x.id === t.id) ? tasks.map((x) => (x.id === t.id ? t : x)) : [...tasks, t]));
  const setStatus = async (tid: string, status: string) => {
    setErr(null);
    try { upsertTask(await api(`/tasks/${tid}`, { method: 'PATCH', body: { status } })); reloadTasks(); } catch (e) { setErr((e as Error).message); }
  };
  const openTask = tasks.find((t) => t.id === openTaskId);
  const done = tasks.filter((t) => !t.parentId && t.status === 'tamam').length;
  const top = tasks.filter((t) => !t.parentId).length;

  return (
    <>
      <div className="page-head">
        <div style={{ minWidth: 0 }}>
          <div className="muted small"><Link to={`/isler?musteri=${job.clientId}`}>{job.clientName}</Link> / {job.brandName}{job.campaignName ? ` / ${job.campaignName}` : ''}</div>
          <h1><span className="mono" style={{ fontSize: 16, color: 'var(--muted)' }}>{job.jobNo}</span> {job.title}</h1>
          <div className="row small muted">
            <span>Sorumlu: {job.ownerName ?? '—'}</span>
            <span>· Teslim: {job.dueDate ? fmtDate(job.dueDate, true) : '—'}</span>
            <span>· Görevler {done}/{top}</span>
            <span>· Saat: {fmtHours(job.loggedMinutes)} / tahmini {job.estimateHours} sa</span>
            <span>· Revizyon hakkı: {job.revisionLimit}</span>
          </div>
        </div>
        <div className="row">
          <label>Aşama<select value={job.stage} onChange={(e) => patchJob({ stage: e.target.value })} style={{ width: 170 }}>
            {Object.entries(STAGES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label>Öncelik<select value={job.priority} onChange={(e) => patchJob({ priority: e.target.value })} style={{ width: 110 }}>
            {Object.entries(PRIORITY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label>Teslim<input type="date" value={job.dueDate ?? ''} onChange={(e) => patchJob({ dueDate: e.target.value || null })} style={{ width: 150 }} /></label>
          <label>Ekip<button onClick={() => setMembers(true)} title="Ekibi düzenle"><Avatars people={job.members} max={5} /></button></label>
        </div>
      </div>
      <div className="tabs">
        {[['gorevler', 'Görevler'], ['brief', `Brief · ${BRIEF_STATUS[job.briefStatus]}`], ['dosyalar', 'Dosyalar ve onay'], ['zaman', 'Zaman'], ['konusma', 'Konuşma']].map(([k, v]) => (
          <button key={k} className={tab === k ? 'active' : ''} onClick={() => setParam('sekme', k)}>{v}</button>
        ))}
      </div>
      <ErrorBox error={err} />
      {tab === 'gorevler' && (
        <div className="stack" style={{ gap: 12 }}>
          <div className="row between">
            <form className="row" onSubmit={async (e) => { e.preventDefault(); if (!newTask.trim()) return; upsertTask(await api('/tasks', { body: { jobId: id, title: newTask } })); setNewTask(''); }}>
              <input placeholder="Yeni görev ekle ve Enter'a bas" value={newTask} onChange={(e) => setNewTask(e.target.value)} style={{ width: 320 }} />
            </form>
            <div className="row">
              {[['liste', 'Liste'], ['pano', 'Pano'], ['gantt', 'Zaman çizelgesi']].map(([k, v]) => (
                <button key={k} className={view === k ? 'primary' : ''} onClick={() => setParam('gorunum', k)}>{v}</button>
              ))}
            </div>
          </div>
          <div className="card" style={{ padding: view === 'liste' ? 0 : 12, overflowX: 'auto' }}>
            {!tasks.length ? <div className="empty">Bu işte henüz görev yok.</div> :
              view === 'pano' ? <Kanban tasks={tasks} onOpen={(t) => setParam('gorev', t)} onStatus={setStatus} /> :
              view === 'gantt' ? <Gantt tasks={tasks} onOpen={(t) => setParam('gorev', t)} jobDue={job.dueDate} /> :
              <TaskList tasks={tasks} onOpen={(t) => setParam('gorev', t)} onStatus={setStatus} />}
          </div>
        </div>
      )}
      {tab === 'brief' && <BriefTab job={job} onSaved={reloadJob} canApprove={canApprove(me?.role)} />}
      {tab === 'dosyalar' && <AssetsTab jobId={job.id} tasks={tasks} />}
      {tab === 'zaman' && <JobTime jobId={job.id} estimate={job.estimateHours} />}
      {tab === 'konusma' && <div className="card" style={{ maxWidth: 760 }}><Comments entityType="job" entityId={job.id} /></div>}
      {openTask && <TaskDrawer task={openTask} tasks={tasks} onClose={() => setParam('gorev', null)} onChange={(t) => { upsertTask(t); }}
        onDelete={(tid) => { setTasks(tasks.filter((x) => x.id !== tid && x.parentId !== tid)); setParam('gorev', null); }} />}
      {members && <MembersModal job={job} onClose={() => setMembers(false)} onSaved={() => { setMembers(false); reloadJob(); }} />}
    </>
  );
}

function MembersModal({ job, onClose, onSaved }: { job: any; onClose: () => void; onSaved: () => void }) {
  const [ids, setIds] = useState<string[]>(job.members.map((m: any) => m.id));
  return (
    <Modal title="İş ekibi" onClose={onClose}>
      <UserPicker value={ids} onChange={setIds} dueDate={job.dueDate} />
      <div className="row" style={{ marginTop: 12 }}>
        <button className="primary" onClick={async () => { await api(`/jobs/${job.id}/members`, { method: 'PUT', body: { userIds: ids } }); onSaved(); }}>Kaydet</button>
      </div>
    </Modal>
  );
}

function BriefTab({ job, onSaved, canApprove }: { job: any; onSaved: () => void; canApprove: boolean }) {
  const [b, setB] = useState<Record<string, any>>(job.brief ?? {});
  const [saved, setSaved] = useState(true);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setB(job.brief ?? {}); }, [job.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k: string, v: unknown) => { setB((x) => ({ ...x, [k]: v })); setSaved(false); };
  const save = async () => { setBusy(true); await api(`/jobs/${job.id}/brief`, { method: 'PUT', body: b }); setSaved(true); setBusy(false); onSaved(); };
  const act = async (a: string) => { if (!saved) await save(); await api(`/jobs/${job.id}/brief/${a}`, { body: {} }); onSaved(); };
  const ch: string[] = b.mecralar ?? [];
  return (
    <div className="grid" style={{ gridTemplateColumns: 'minmax(0, 760px) 280px', alignItems: 'start' }}>
      <div className="card stack" style={{ gap: 14 }}>
        {BRIEF_FIELDS.slice(0, 4).map(([k, l, ph]) => <label key={k}>{l}<textarea placeholder={ph} value={b[k] ?? ''} onChange={(e) => set(k, e.target.value)} /></label>)}
        <div>
          <div className="small muted" style={{ marginBottom: 4 }}>Mecralar</div>
          <div className="row">{CHANNELS.map((c) => (
            <button key={c} type="button" className={`small ${ch.includes(c) ? 'primary' : ''}`} onClick={() => set('mecralar', ch.includes(c) ? ch.filter((x) => x !== c) : [...ch, c])}>{c}</button>
          ))}</div>
        </div>
        {BRIEF_FIELDS.slice(4).map(([k, l, ph]) => <label key={k}>{l}<textarea placeholder={ph} value={b[k] ?? ''} onChange={(e) => set(k, e.target.value)} style={{ minHeight: 60 }} /></label>)}
      </div>
      <div className="card stack" style={{ position: 'sticky', top: 70 }}>
        <div>Durum: <Pill tone={job.briefStatus === 'onaylandi' ? 'ok' : job.briefStatus === 'gonderildi' ? 'warn' : undefined}>{BRIEF_STATUS[job.briefStatus]}</Pill></div>
        {job.briefApprovedByName && <div className="small muted">{job.briefApprovedByName} onayladı · {fmtDateTime(job.briefApprovedAt)}</div>}
        {job.briefStatus === 'onaylandi' && <div className="small muted">Onaylı brief değiştirilirse tekrar onaya düşer.</div>}
        <button className="primary" disabled={saved || busy} onClick={save}>{saved ? 'Kaydedildi' : 'Kaydet'}</button>
        {job.briefStatus === 'taslak' && <button onClick={() => act('gonder')}>Onaya gönder</button>}
        {job.briefStatus === 'gonderildi' && canApprove && <button className="ok" onClick={() => act('onayla')}>Brief'i onayla</button>}
        {job.briefStatus !== 'taslak' && <button className="small ghost" onClick={() => act('geri_al')}>Taslağa geri al</button>}
      </div>
    </div>
  );
}

function AssetsTab({ jobId, tasks }: { jobId: string; tasks: any[] }) {
  const { data, reload } = useApi<any[]>(`/jobs/${jobId}/assets`);
  const [title, setTitle] = useState('');
  const [taskId, setTaskId] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const upload = async (e: React.FormEvent) => {
    e.preventDefault();
    const f = fileRef.current?.files?.[0];
    if (!f) return;
    const fd = new FormData();
    fd.append('title', title || f.name); if (taskId) fd.append('taskId', taskId); fd.append('file', f);
    setBusy(true); setErr(null);
    try { await api(`/jobs/${jobId}/assets`, { form: fd }); setTitle(''); if (fileRef.current) fileRef.current.value = ''; reload(); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <div className="stack" style={{ gap: 16 }}>
      <form className="card row" onSubmit={upload}>
        <input placeholder="Dosya adı (ör. Ana afiş)" value={title} onChange={(e) => setTitle(e.target.value)} style={{ width: 240 }} />
        <select value={taskId} onChange={(e) => setTaskId(e.target.value)} style={{ width: 220 }}>
          <option value="">Görev bağla (isteğe bağlı)</option>{tasks.filter((t) => !t.parentId).map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
        </select>
        <input type="file" ref={fileRef} required style={{ width: 260 }} accept="image/*,application/pdf,video/*" />
        <button className="primary" disabled={busy}>{busy ? 'Yükleniyor…' : 'Yükle ve iç onaya gönder'}</button>
        <ErrorBox error={err} />
      </form>
      <div className="card" style={{ padding: 0 }}>
        {!data ? <Loading /> : !data.length ? <div className="empty">Henüz dosya yok. Görsel, PDF veya video yükleyebilirsiniz.</div> : (
          <table className="list">
            <thead><tr><th>Dosya</th><th>Versiyon</th><th>Durum</th><th>Tur</th><th>Açık not</th><th>Son güncelleme</th></tr></thead>
            <tbody>{data.map((a) => (
              <tr key={a.id}>
                <td><Link to={`/onay/${a.id}`}>{a.title}</Link><div className="muted small">{a.fileName}</div></td>
                <td>v{a.latestVersion}</td>
                <td><Pill tone={assetTone(a.status)}>{ASSET_STATUS[a.status]}</Pill></td>
                <td>{a.round}</td>
                <td>{a.openNotes || ''}</td>
                <td className="small muted">{fmtDateTime(a.latestAt)}</td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function JobTime({ jobId, estimate }: { jobId: string; estimate: number }) {
  const { data } = useApi<any[]>(`/time?from=2000-01-01&to=${todayISO()}&jobId=${jobId}`);
  if (!data) return <Loading />;
  const byUser = new Map<string, number>();
  for (const e of data) byUser.set(e.userName, (byUser.get(e.userName) ?? 0) + e.minutes);
  const total = data.reduce((s, e) => s + e.minutes, 0);
  const pct = estimate ? Math.round((total / 60 / estimate) * 100) : 0;
  return (
    <div className="grid cols-2" style={{ alignItems: 'start' }}>
      <div className="card">
        <h2>Özet</h2>
        <div>Girilen: <b>{fmtHours(total)}</b> · Tahmini: <b>{estimate} sa</b> {estimate > 0 && <Pill tone={pct > 100 ? 'bad' : pct > 80 ? 'warn' : 'ok'}>%{pct}</Pill>}</div>
        <table className="list" style={{ marginTop: 12 }}>
          <tbody>{[...byUser.entries()].sort((a, b) => b[1] - a[1]).map(([n, m]) => <tr key={n}><td>{n}</td><td>{fmtHours(m)}</td></tr>)}</tbody>
        </table>
      </div>
      <div className="card" style={{ padding: 0 }}>
        <table className="list">
          <thead><tr><th>Tarih</th><th>Kişi</th><th>Görev</th><th>Süre</th></tr></thead>
          <tbody>{data.slice().reverse().slice(0, 200).map((e) => (
            <tr key={e.id}><td>{fmtDate(e.date)}</td><td>{e.userName}</td><td>{e.taskTitle ?? <span className="muted">—</span>}{e.note && <div className="muted small">{e.note}</div>}</td><td>{fmtHours(e.minutes)}</td></tr>
          ))}</tbody>
        </table>
        {!data.length && <div className="empty">Bu işe henüz zaman girilmedi.</div>}
      </div>
    </div>
  );
}
