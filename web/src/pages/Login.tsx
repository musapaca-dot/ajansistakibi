import { useState } from 'react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';

export function Login() {
  const { setMe } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(null);
    try {
      await api('/auth/login', { body: { email, password } });
      const r = await api('/auth/me'); setMe(r.user);
    } catch (e) { setErr((e as Error).message); }
  };
  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <form className="card stack" style={{ width: 360, gap: 12 }} onSubmit={submit}>
        <h1>Ajans İş Takibi</h1>
        <div className="muted">Devam etmek için giriş yapın.</div>
        <label>E-posta<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus required /></label>
        <label>Şifre<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
        {err && <div className="error">{err}</div>}
        <button className="primary" type="submit">Giriş yap</button>
      </form>
    </div>
  );
}
