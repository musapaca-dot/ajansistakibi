import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, Link, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth, canApprove } from '../lib/auth';
import { useApi } from '../lib/hooks';
import { fmtDateTime } from '../lib/format';
import { TimerPill } from './timer';

function Search() {
  const [q, setQ] = useState('');
  const [res, setRes] = useState<any>(null);
  const nav = useNavigate();
  useEffect(() => {
    if (q.trim().length < 2) { setRes(null); return; }
    const t = setTimeout(() => api(`/search?q=${encodeURIComponent(q.trim())}`).then(setRes).catch(() => {}), 250);
    return () => clearTimeout(t);
  }, [q]);
  const go = (to: string) => { setQ(''); setRes(null); nav(to); };
  return (
    <div className="search">
      <input placeholder="İş no, iş, görev veya müşteri ara" value={q} onChange={(e) => setQ(e.target.value)} />
      {res && (
        <div className="dropdown">
          {!res.jobs.length && !res.tasks.length && !res.clients.length && <div className="item muted">Sonuç yok</div>}
          {res.jobs.map((j: any) => <a key={j.id} onClick={() => go(`/isler/${j.id}`)}><span className="mono">{j.jobNo}</span> {j.title}</a>)}
          {res.tasks.map((t: any) => <a key={t.id} onClick={() => go(`/isler/${t.jobId}?gorev=${t.id}`)}>☐ {t.title} <span className="muted mono">{t.jobNo}</span></a>)}
          {res.clients.map((c: any) => <a key={c.id} onClick={() => go(`/isler?musteri=${c.id}`)}>🏢 {c.name}</a>)}
        </div>
      )}
    </div>
  );
}

function Bell() {
  const { data, reload } = useApi<any[]>('/notifications');
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const nav = useNavigate();
  useEffect(() => { const t = setInterval(reload, 60000); return () => clearInterval(t); }, [reload]);
  useEffect(() => {
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h);
  }, []);
  const unread = (data ?? []).filter((n) => !n.readAt).length;
  const click = async (n: any) => {
    setOpen(false);
    if (!n.readAt) await api('/notifications/read', { body: { ids: [n.id] } });
    reload(); if (n.link) nav(n.link);
  };
  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button className="ghost" onClick={() => setOpen(!open)} aria-label="Bildirimler">🔔 {unread > 0 && <span className="pill bad">{unread}</span>}</button>
      {open && (
        <div className="dropdown" style={{ left: 'auto', right: 0, width: 360 }}>
          <div className="row between item"><b>Bildirimler</b>{unread > 0 && <button className="small" onClick={async () => { await api('/notifications/read', { body: {} }); reload(); }}>Tümünü okundu say</button>}</div>
          {(data ?? []).map((n) => (
            <a key={n.id} onClick={() => click(n)} style={{ fontWeight: n.readAt ? 400 : 600 }}>
              {n.title}<div className="muted small">{fmtDateTime(n.createdAt)}</div>
            </a>
          ))}
          {data && !data.length && <div className="item muted">Bildirim yok</div>}
        </div>
      )}
    </div>
  );
}

export function Layout() {
  const { me, setMe } = useAuth();
  const logout = async () => { await api('/auth/logout', { body: {} }); setMe(null); };
  if (me?.role === 'client') {
    return (
      <div className="main">
        <div className="topbar"><b>Onay portalı</b><div style={{ flex: 1 }} /><span className="small">{me.name}</span><button className="small" onClick={logout}>Çıkış</button></div>
        <div className="content"><Outlet /></div>
      </div>
    );
  }
  return (
    <div className="shell">
      <nav className="side">
        <div className="brand">Ajans İş Takibi</div>
        <NavLink to="/" end>Bugün</NavLink>
        <NavLink to="/isler">İşler</NavLink>
        <NavLink to="/trafik">Trafik panosu</NavLink>
        <NavLink to="/onaylar">Onaylar</NavLink>
        <NavLink to="/zaman">Zaman çizelgesi</NavLink>
        {canApprove(me?.role) && <NavLink to="/zaman/onay">Zaman onayı</NavLink>}
        <NavLink to="/kapasite">Kapasite</NavLink>
        <NavLink to="/musteriler">Müşteriler</NavLink>
        <NavLink to="/ayarlar">{me?.role === 'admin' ? 'Ayarlar' : 'İzinlerim'}</NavLink>
        <div className="spacer" />
        <div className="who">{me?.name}<br /><a onClick={logout} style={{ color: 'inherit', cursor: 'pointer' }}>Çıkış yap</a></div>
      </nav>
      <div className="main">
        <div className="topbar">
          <Search />
          <div style={{ flex: 1 }} />
          <TimerPill />
          <Bell />
          <Link to="/isler/yeni"><button className="primary">+ Yeni iş</button></Link>
        </div>
        <div className="content"><Outlet /></div>
      </div>
    </div>
  );
}
