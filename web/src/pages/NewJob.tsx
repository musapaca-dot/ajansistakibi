import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useApi } from '../lib/hooks';
import { useAuth } from '../lib/auth';
import { PRIORITY } from '../lib/format';
import { UserPicker } from '../components/UserPicker';
import { ErrorBox } from '../components/ui';

export function NewJob() {
  const nav = useNavigate();
  const { me } = useAuth();
  const { data: clients } = useApi<any[]>('/clients');
  const { data: types } = useApi<any[]>('/job-types');
  const { data: users } = useApi<any[]>('/users');
  const [f, setF] = useState({ clientId: '', brandId: '', campaignId: '', title: '', jobType: 'genel', dueDate: '', priority: 'normal', ownerId: '', revisionLimit: 3 });
  const [members, setMembers] = useState<string[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const client = useMemo(() => clients?.find((c) => c.id === f.clientId), [clients, f.clientId]);
  const brand = client?.brands.find((b: any) => b.id === f.brandId);
  const set = (k: string, v: string | number) => setF((x) => ({ ...x, [k]: v }));
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(null); setBusy(true);
    try {
      const j = await api('/jobs', { body: {
        brandId: f.brandId, campaignId: f.campaignId || null, title: f.title, jobType: f.jobType, dueDate: f.dueDate || null,
        priority: f.priority, ownerId: f.ownerId || me?.id, revisionLimit: Number(f.revisionLimit), memberIds: members,
      } });
      nav(`/isler/${j.id}?sekme=brief`);
    } catch (e) { setErr((e as Error).message); setBusy(false); }
  };
  return (
    <>
      <div className="page-head"><div><h1>Yeni iş</h1><div className="muted">İş numarası otomatik verilir. Brief'i bir sonraki adımda doldurursunuz.</div></div></div>
      <form className="grid cols-2" onSubmit={submit} style={{ alignItems: 'start' }}>
        <div className="card stack" style={{ gap: 12 }}>
          <div className="grid cols-3" style={{ gap: 8 }}>
            <label>Müşteri<select required value={f.clientId} onChange={(e) => setF((x) => ({ ...x, clientId: e.target.value, brandId: '', campaignId: '' }))}>
              <option value="">Seçin</option>{(clients ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
            <label>Marka<select required value={f.brandId} onChange={(e) => setF((x) => ({ ...x, brandId: e.target.value, campaignId: '' }))} disabled={!client}>
              <option value="">Seçin</option>{(client?.brands ?? []).map((b: any) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
            <label>Kampanya (isteğe bağlı)<select value={f.campaignId} onChange={(e) => set('campaignId', e.target.value)} disabled={!brand}>
              <option value="">Yok</option>{(brand?.campaigns ?? []).map((k: any) => <option key={k.id} value={k.id}>{k.name}</option>)}</select></label>
          </div>
          {clients && !clients.length && <div className="banner">Önce <a href="/musteriler">Müşteriler</a> sayfasından bir müşteri ve marka ekleyin.</div>}
          <label>İş başlığı<input required value={f.title} onChange={(e) => set('title', e.target.value)} placeholder="ör. Yılbaşı TV filmi" /></label>
          <div className="grid cols-3" style={{ gap: 8 }}>
            <label>İş tipi (şablon)<select value={f.jobType} onChange={(e) => set('jobType', e.target.value)}>
              {(types ?? []).map((t) => <option key={t.key} value={t.key}>{t.label}{t.taskCount ? ` (${t.taskCount} görev)` : ''}</option>)}</select></label>
            <label>Teslim tarihi<input type="date" value={f.dueDate} onChange={(e) => set('dueDate', e.target.value)} /></label>
            <label>Öncelik<select value={f.priority} onChange={(e) => set('priority', e.target.value)}>
              {Object.entries(PRIORITY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          </div>
          <div className="grid cols-3" style={{ gap: 8 }}>
            <label>Sorumlu (account)<select value={f.ownerId} onChange={(e) => set('ownerId', e.target.value)}>
              <option value="">Ben</option>{(users ?? []).filter((u) => u.role !== 'client' && u.active).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
            <label>Revizyon hakkı<input type="number" min={0} max={20} value={f.revisionLimit} onChange={(e) => set('revisionLimit', Number(e.target.value))} /></label>
          </div>
          <ErrorBox error={err} />
          <div><button className="primary" disabled={busy}>İşi aç</button></div>
        </div>
        <div className="card">
          <h2>Ekip</h2>
          <div className="muted small" style={{ marginBottom: 8 }}>Yüzdeler, teslim haftasındaki doluluk oranıdır.</div>
          <UserPicker value={members} onChange={setMembers} dueDate={f.dueDate || null} />
        </div>
      </form>
    </>
  );
}
