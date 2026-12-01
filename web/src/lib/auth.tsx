import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { api } from './api';

export interface Me { id: string; name: string; email: string; role: string; clientId: string | null; departmentId: string | null; title: string | null }
const Ctx = createContext<{ me: Me | null; setMe: (m: Me | null) => void; ready: boolean }>({ me: null, setMe: () => {}, ready: false });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    api<{ user: Me }>('/auth/me').then((r) => setMe(r.user)).catch(() => setMe(null)).finally(() => setReady(true));
    const onDrop = () => setMe(null);
    window.addEventListener('oturum-dustu', onDrop);
    return () => window.removeEventListener('oturum-dustu', onDrop);
  }, []);
  return <Ctx.Provider value={{ me, setMe, ready }}>{children}</Ctx.Provider>;
}
export const useAuth = () => useContext(Ctx);
export const canPlan = (role?: string) => role === 'admin' || role === 'manager' || role === 'traffic';
export const canApprove = (role?: string) => role === 'admin' || role === 'manager';
