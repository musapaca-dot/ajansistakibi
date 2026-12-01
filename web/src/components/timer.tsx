import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api } from '../lib/api';

interface Running { id: string; jobId: string; taskId: string | null; jobNo: string; taskTitle: string | null; minutes: number; runningSince: string }
const Ctx = createContext<{ running: Running | null; start: (jobId: string, taskId?: string | null) => Promise<void>; stop: () => Promise<void> }>({
  running: null, start: async () => {}, stop: async () => {},
});

export function TimerProvider({ children }: { children: ReactNode }) {
  const [running, setRunning] = useState<Running | null>(null);
  useEffect(() => { api<{ running: Running | null }>('/time/timer').then((r) => setRunning(r.running)).catch(() => {}); }, []);
  const start = useCallback(async (jobId: string, taskId?: string | null) => {
    const r = await api<{ running: Running }>('/time/timer/start', { body: { jobId, taskId: taskId ?? null } });
    setRunning(r.running);
  }, []);
  const stop = useCallback(async () => { await api('/time/timer/stop', { body: {} }); setRunning(null); }, []);
  return <Ctx.Provider value={{ running, start, stop }}>{children}</Ctx.Provider>;
}
export const useTimer = () => useContext(Ctx);

export function TimerPill() {
  const { running, stop } = useTimer();
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 15000); return () => clearInterval(t); }, []);
  if (!running) return null;
  const mins = running.minutes + Math.floor((Date.now() - new Date(running.runningSince).getTime()) / 60000);
  return (
    <span className="timer-pill" title="Çalışan sayaç">
      ● {running.jobNo}{running.taskTitle ? ` · ${running.taskTitle}` : ''} · {Math.floor(mins / 60)}:{String(mins % 60).padStart(2, '0')}
      <button className="small" onClick={stop}>Durdur</button>
    </span>
  );
}
