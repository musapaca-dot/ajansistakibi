import { useState } from 'react';
import { api } from '../lib/api';
import { useApi } from '../lib/hooks';
import { useAuth, canPlan } from '../lib/auth';
import { addDays, fmtDate, ROLES, todayISO } from '../lib/format';
import { ErrorBox, Loading, Modal, Pill } from '../components/ui';

export function Settings() {
  const { me } = useAuth();
  const isAdmin = me?.role === 'admin';
  return (
    <>
      <div className="page-head"><div><h1>{isAdmin ? 'Ayarlar' : 'İzinlerim ve hesabım'}</h1></div></div>
      <div className="stack" style={{ gap: 16 }}>
        {isAdmin && <Users />}
        <Absences />
        <Exports show={canPlan(me?.role)} />
        <Password />
      </div>
    </>
  );
}

function Users() {
  const { data, reload } = useApi<any[]>('/users');
  const { data: depts, reload: reloadDepts } = useApi<any[]>('/departments');
  const { data: clients } = useApi<any[]>('/clients');
  const [edit, setEdit] = useState<any>(null);
  const [dept, setDept] = useState('');
  if (!data) return <Loading />;
  return (
    <div className="card">
      <div className="row between"><h2>Kullanıcılar · {data.filter((u) => u.active).length} aktif</h2><button className="primary" onClick={() => setEdit({})}>+ Kullanıcı</button></div>
      <div style={{ overflowX: 'auto' }}>
        <table className="list">
          <thead><tr><th>Ad</th><th>E-posta</th><th>Rol</th><th>Departman</th><th>Haftalık saat</th><th /></tr></thead>
          <tbody>{data.map((u) => (
            <tr key={u.id} style={{ opacity: u.active ? 1 : 0.5 }}>
              <td>{u.name}<div className="muted small">{u.title}</div></td><td>{u.email}</td><td>{ROLES[u.role]}</td><td>{u.department}</td><td>{Number(u.weeklyCapacityHours)}</td>
              <td><button className="small" onClick={() => setEdit(u)}>Düzenle</button></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <form className="row" style={{ marginTop: 12 }} onSubmit={async (e) => { e.preventDefault(); if (!dept.trim()) return; await api('/departments', { body: { name: dept } }); setDept(''); reloadDepts(); }}>
        <span className="muted small">Departmanlar: {(depts ?? []).map((d) => d.name).join(', ')}</span>
        <input placeholder="Yeni departman" value={dept} onChange={(e) => setDept(e.target.value)} style={{ width: 200 }} /><button>Ekle</button>
      </form>
      {edit && <UserForm user={edit} depts={depts ?? []} clients={clients ?? []} onClose={() => setEdit(null)} onDone={() => { setEdit(null); reload(); }} />}
    </div>
  );
}

function UserForm({ user, depts, clients, onClose, onDone }: { user: any; depts: any[]; clients: any[]; onClose: () => void; onDone: () => void }) {
  const isNew = !user.id;
  const [f, setF] = useState({
    name: user.name ?? '', email: user.email ?? '', title: user.title ?? '', role: user.role ?? 'member', departmentId: user.departmentId ?? '',
    clientId: user.clientId ?? '', weeklyCapacityHours: Number(user.weeklyCapacityHours ?? 40), active: user.active ?? true, password: '',
  });
  const [err, setErr] = useState<string | null>(null);
  const set = (k: string, v: unknown) => setF((x) => ({ ...x, [k]: v }));
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(null);
    try {
      if (isNew) await api('/users', { body: { ...f, departmentId: f.departmentId || null, clientId: f.clientId || null, title: f.title || undefined } });
      else {
        const { email: _e, clientId: _c, password, ...rest } = f;
        await api(`/users/${user.id}`, { method: 'PATCH', body: { ...rest, title: f.title || null, departmentId: f.departmentId || null, ...(password ? { password } : {}) } });
      }
      onDone();
    } catch (e) { setErr((e as Error).message); }
  };
  return (
    <Modal title={isNew ? 'Yeni kullanıcı' : user.name} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <div className="grid cols-2" style={{ gap: 8 }}>
          <label>Ad soyad<input required value={f.name} onChange={(e) => set('name', e.target.value)} /></label>
          <label>Unvan<input value={f.title} onChange={(e) => set('title', e.target.value)} placeholder="ör. Metin Yazarı" /></label>
          <label>E-posta<input type="email" required disabled={!isNew} value={f.email} onChange={(e) => set('email', e.target.value)} /></label>
          <label>{isNew ? 'Şifre' : 'Yeni şifre (değişmeyecekse boş)'}<input type="password" required={isNew} minLength={8} value={f.password} onChange={(e) => set('password', e.target.value)} /></label>
          <label>Rol<select value={f.role} onChange={(e) => set('role', e.target.value)}>{Object.entries(ROLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          {f.role === 'client' ? (
            <label>Müşteri<select value={f.clientId} onChange={(e) => set('clientId', e.target.value)} disabled={!isNew} required><option value="">Seçin</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          ) : (
            <label>Departman<select value={f.departmentId} onChange={(e) => set('departmentId', e.target.value)}><option value="">Yok</option>{depts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
          )}
          <label>Haftalık çalışma saati<input type="number" min={0} max={80} value={f.weeklyCapacityHours} onChange={(e) => set('weeklyCapacityHours', Number(e.target.value))} /></label>
          {!isNew && <label>Durum<select value={f.active ? '1' : '0'} onChange={(e) => set('active', e.target.value === '1')}><option value="1">Aktif</option><option value="0">Pasif (giriş yapamaz)</option></select></label>}
        </div>
        <div className="muted small">Yönetici: her şey. Departman başkanı: brief ve zaman onayı. Trafik: planlama ve iç onay. Müşteri: yalnızca kendine gönderilen dosyalar.</div>
        <ErrorBox error={err} />
        <div><button className="primary">Kaydet</button></div>
      </form>
    </Modal>
  );
}

function Absences() {
  const { me } = useAuth();
  const { data, reload } = useApi<any[]>('/absences');
  const { data: users } = useApi<any[]>(canPlan(me?.role) ? '/users' : null);
  const [f, setF] = useState({ userId: '', startDate: todayISO(), endDate: addDays(todayISO(), 1), kind: 'izin' });
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="card">
      <h2>İzinler</h2>
      <div className="muted small" style={{ marginBottom: 8 }}>İzinler kapasite hesabından düşülür. Resmi tatiller sistemde tanımlı.</div>
      <form className="row" onSubmit={async (e) => { e.preventDefault(); setErr(null); try { await api('/absences', { body: { ...f, userId: f.userId || undefined } }); reload(); } catch (e) { setErr((e as Error).message); } }}>
        {users && <select value={f.userId} onChange={(e) => setF({ ...f, userId: e.target.value })} style={{ width: 200 }}><option value="">Ben</option>{users.filter((u) => u.role !== 'client').map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>}
        <input type="date" value={f.startDate} onChange={(e) => setF({ ...f, startDate: e.target.value })} style={{ width: 160 }} />
        <input type="date" value={f.endDate} onChange={(e) => setF({ ...f, endDate: e.target.value })} style={{ width: 160 }} />
        <select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })} style={{ width: 140 }}><option value="izin">Yıllık izin</option><option value="rapor">Rapor</option><option value="egitim">Eğitim</option><option value="diger">Diğer</option></select>
        <button>Ekle</button>
      </form>
      <ErrorBox error={err} />
      <table className="list" style={{ marginTop: 8 }}><tbody>{(data ?? []).map((a) => (
        <tr key={a.id}><td>{a.userName}</td><td>{fmtDate(a.startDate)} – {fmtDate(a.endDate, true)}</td><td><Pill>{a.kind}</Pill></td>
          <td><button className="small danger" onClick={async () => { await api(`/absences/${a.id}`, { method: 'DELETE' }); reload(); }}>Sil</button></td></tr>
      ))}</tbody></table>
    </div>
  );
}

function Exports({ show }: { show: boolean }) {
  const [from, setFrom] = useState(addDays(todayISO(), -30));
  const [to, setTo] = useState(todayISO());
  if (!show) return null;
  return (
    <div className="card">
      <h2>Dışa aktar (Excel)</h2>
      <div className="row">
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} style={{ width: 160 }} />
        <input type="date" value={to} onChange={(e) => setTo(e.target.value)} style={{ width: 160 }} />
        <a href={`/api/export/time.csv?from=${from}&to=${to}`}><button>Zaman kayıtları</button></a>
        <a href="/api/export/jobs.csv"><button>İş listesi</button></a>
      </div>
    </div>
  );
}

function Password() {
  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <form className="card row" onSubmit={async (e) => { e.preventDefault(); try { await api('/auth/password', { body: { current: cur, next } }); setMsg('Şifre değişti'); setCur(''); setNext(''); } catch (e) { setMsg((e as Error).message); } }}>
      <b>Şifre değiştir</b>
      <input type="password" placeholder="Mevcut şifre" value={cur} onChange={(e) => setCur(e.target.value)} style={{ width: 180 }} />
      <input type="password" placeholder="Yeni şifre (en az 8)" minLength={8} value={next} onChange={(e) => setNext(e.target.value)} style={{ width: 200 }} />
      <button>Değiştir</button>{msg && <span className="small">{msg}</span>}
    </form>
  );
}
