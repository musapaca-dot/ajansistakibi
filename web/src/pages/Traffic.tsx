import { Link } from 'react-router-dom';
import { useApi } from '../lib/hooks';
import { fmtDate, fmtDateTime, STAGES } from '../lib/format';
import { Loading, Pill, stageTone } from '../components/ui';

export function Traffic() {
  const { data } = useApi<any>('/dashboard/traffic');
  if (!data) return <Loading />;
  const stageCount = (k: string) => data.stages.find((s: any) => s.stage === k)?.n ?? 0;
  return (
    <>
      <div className="page-head"><div><h1>Trafik panosu</h1><div className="muted">Ajansın bugünkü durumu</div></div></div>
      <div className="row" style={{ marginBottom: 16 }}>
        {Object.entries(STAGES).filter(([k]) => k !== 'kapandi').map(([k, v]) => (
          <Link key={k} to={`/isler?asama=${k}`} className="card" style={{ padding: '10px 14px', minWidth: 110 }}>
            <div className="muted small">{v}</div><div style={{ fontSize: 22, fontWeight: 600 }}>{stageCount(k)}</div>
          </Link>
        ))}
      </div>
      <div className="grid cols-2" style={{ alignItems: 'start' }}>
        <div className="card">
          <h2>Bu hafta aşırı yüklenenler</h2>
          {!data.overloaded.length && <div className="muted">Kimse kapasitesinin üstünde değil.</div>}
          {data.overloaded.map((u: any) => (
            <div key={u.id} className="row between" style={{ padding: '4px 0' }}>
              <span>{u.name} <span className="muted small">{u.department}</span></span>
              <Pill tone="bad">%{Math.round((u.planned / u.capacity) * 100)} · {u.planned}/{u.capacity} sa</Pill>
            </div>
          ))}
          <div style={{ marginTop: 8 }}><Link to="/kapasite">Kapasite tablosu →</Link></div>
        </div>
        <div className="card">
          <h2>Müşteri onayı bekleyenler</h2>
          {!data.waitingClient.length && <div className="muted">Müşteride bekleyen dosya yok.</div>}
          {data.waitingClient.map((a: any) => {
            const days = Math.floor((Date.now() - new Date(a.sentAt).getTime()) / 86400000);
            return (
              <div key={a.id} className="row between" style={{ padding: '4px 0' }}>
                <span><Link to={`/onay/${a.id}`}>{a.title}</Link> <span className="muted small">{a.clientName} · {a.jobNo}</span></span>
                <Pill tone={days >= 3 ? 'warn' : undefined}>{days ? `${days} gündür` : 'bugün'}</Pill>
              </div>
            );
          })}
        </div>
        <div className="card">
          <h2>Önümüzdeki 7 gün teslimler</h2>
          {!data.dueSoon.length && <div className="muted">Yaklaşan teslim yok.</div>}
          {data.dueSoon.map((j: any) => (
            <div key={j.id} className="row between" style={{ padding: '4px 0' }}>
              <span><Link to={`/isler/${j.id}`}><span className="mono">{j.jobNo}</span> {j.title}</Link> <span className="muted small">{j.clientName}</span></span>
              <span className="row"><Pill tone={stageTone(j.stage)}>{STAGES[j.stage]}</Pill><span className="small">{fmtDate(j.dueDate)}</span></span>
            </div>
          ))}
        </div>
        <div className="card">
          <h2>Geciken görevler · {data.overdueTasks.length}</h2>
          {!data.overdueTasks.length && <div className="muted">Geciken görev yok.</div>}
          {data.overdueTasks.map((t: any) => (
            <div key={t.id} className="row between" style={{ padding: '4px 0' }}>
              <span><Link to={`/isler/${t.jobId}?gorev=${t.id}`}>{t.title}</Link> <span className="muted small mono">{t.jobNo}</span><div className="muted small">{t.assignees || 'Atanmadı'}</div></span>
              <span className="small" style={{ color: 'var(--bad)' }}>{fmtDate(t.dueDate)}</span>
            </div>
          ))}
        </div>
        <div className="card">
          <h2>Revizyon hakkı aşılanlar</h2>
          {!data.overLimit.length && <div className="muted">Yok.</div>}
          {data.overLimit.map((a: any) => (
            <div key={a.id} className="row between" style={{ padding: '4px 0' }}>
              <span><Link to={`/onay/${a.id}`}>{a.title}</Link> <span className="muted small mono">{a.jobNo}</span></span>
              <Pill tone="bad">{a.round}/{a.revisionLimit} tur</Pill>
            </div>
          ))}
        </div>
        <div className="card">
          <h2>Bu ay müşteri bazında saat</h2>
          {!data.clientHours.length && <div className="muted">Bu ay henüz saat girilmedi.</div>}
          {data.clientHours.map((c: any) => {
            const max = data.clientHours[0].hours || 1;
            return (
              <div key={c.clientName} style={{ padding: '4px 0' }}>
                <div className="row between small"><span>{c.clientName}</span><b>{c.hours} sa</b></div>
                <div className="progress"><div style={{ width: `${(c.hours / max) * 100}%`, background: 'var(--accent)' }} /></div>
              </div>
            );
          })}
          <div className="muted small" style={{ marginTop: 8 }}>Güncelleme: {fmtDateTime(new Date().toISOString())}</div>
        </div>
      </div>
    </>
  );
}
