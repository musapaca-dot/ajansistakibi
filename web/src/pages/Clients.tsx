import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useApi } from '../lib/hooks';
import { useAuth, canPlan } from '../lib/auth';
import { fmtDate } from '../lib/format';
import { ErrorBox, Loading, Modal } from '../components/ui';

type Form = { kind: 'client' } | { kind: 'brand'; clientId: string } | { kind: 'campaign'; brandId: string };

export function Clients() {
  const { me } = useAuth();
  const { data, reload } = useApi<any[]>('/clients');
  const [form, setForm] = useState<Form | null>(null);
  const plan = canPlan(me?.role);
  if (!data) return <Loading />;
  return (
    <>
      <div className="page-head">
        <div><h1>Müşteriler</h1><div className="muted">Müşteri → Marka → Kampanya. İş numaraları müşteri ve marka kodundan üretilir (ör. BOY-BYN-2026-001).</div></div>
        {plan && <button className="primary" onClick={() => setForm({ kind: 'client' })}>+ Müşteri</button>}
      </div>
      {!data.length && <div className="card empty">Henüz müşteri yok.</div>}
      <div className="grid cols-2" style={{ alignItems: 'start' }}>
        {data.map((c) => (
          <div key={c.id} className="card">
            <div className="row between">
              <h2 style={{ margin: 0 }}>{c.name} <span className="mono muted">{c.code}</span></h2>
              <div className="row"><Link to={`/isler?musteri=${c.id}`}><button className="small">İşler</button></Link>{plan && <button className="small" onClick={() => setForm({ kind: 'brand', clientId: c.id })}>+ Marka</button>}</div>
            </div>
            {c.brands.map((b: any) => (
              <div key={b.id} style={{ marginTop: 12, paddingLeft: 12, borderLeft: '2px solid var(--border)' }}>
                <div className="row between"><b>{b.name} <span className="mono muted">{b.code}</span></b>{plan && <button className="small ghost" onClick={() => setForm({ kind: 'campaign', brandId: b.id })}>+ Kampanya</button>}</div>
                {b.campaigns.map((k: any) => <div key={k.id} className="small" style={{ padding: '3px 0' }}>{k.name} <span className="muted">{k.startDate ? `${fmtDate(k.startDate)} – ${fmtDate(k.endDate)}` : ''}</span></div>)}
                {!b.campaigns.length && <div className="muted small">Kampanya yok</div>}
              </div>
            ))}
            {!c.brands.length && <div className="muted small" style={{ marginTop: 8 }}>Marka ekleyin. İş açmak için en az bir marka gerekir.</div>}
          </div>
        ))}
      </div>
      {form && <ClientForm form={form} onClose={() => setForm(null)} onDone={() => { setForm(null); reload(); }} />}
    </>
  );
}

function ClientForm({ form, onClose, onDone }: { form: Form; onClose: () => void; onDone: () => void }) {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const title = form.kind === 'client' ? 'Yeni müşteri' : form.kind === 'brand' ? 'Yeni marka' : 'Yeni kampanya';
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(null);
    try {
      if (form.kind === 'client') await api('/clients', { body: { name, code } });
      else if (form.kind === 'brand') await api(`/clients/${form.clientId}/brands`, { body: { name, code } });
      else await api(`/brands/${form.brandId}/campaigns`, { body: { name, startDate: start || null, endDate: end || null } });
      onDone();
    } catch (e) { setErr((e as Error).message); }
  };
  return (
    <Modal title={title} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <label>Ad<input required value={name} onChange={(e) => setName(e.target.value)} autoFocus /></label>
        {form.kind !== 'campaign' ? (
          <label>Kısa kod (2–6 harf, iş numarasında kullanılır)<input required value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={6} placeholder="ör. BOY" /></label>
        ) : (
          <div className="grid cols-2" style={{ gap: 8 }}>
            <label>Başlangıç<input type="date" value={start} onChange={(e) => setStart(e.target.value)} /></label>
            <label>Bitiş<input type="date" value={end} onChange={(e) => setEnd(e.target.value)} /></label>
          </div>
        )}
        <ErrorBox error={err} />
        <div><button className="primary">Kaydet</button></div>
      </form>
    </Modal>
  );
}
