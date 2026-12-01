import { useEffect, type ReactNode } from 'react';
import { initials } from '../lib/format';

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={wide ? { maxWidth: 820 } : undefined} role="dialog" aria-label={title}>
        <div className="row between" style={{ marginBottom: 12 }}>
          <h2 style={{ margin: 0 }}>{title}</h2>
          <button className="ghost" onClick={onClose} aria-label="Kapat">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Drawer({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <>
      <div className="drawer-back" onClick={onClose} />
      <aside className="drawer">{children}</aside>
    </>
  );
}

export function Avatars({ people, max = 4 }: { people: { id: string; name: string }[]; max?: number }) {
  if (!people?.length) return <span className="muted small">Atanmadı</span>;
  return (
    <span className="avatars" title={people.map((p) => p.name).join(', ')}>
      {people.slice(0, max).map((p) => <span key={p.id} className="avatar">{initials(p.name)}</span>)}
      {people.length > max && <span className="avatar">+{people.length - max}</span>}
    </span>
  );
}

export function Pill({ tone, children }: { tone?: 'ok' | 'warn' | 'bad' | 'accent'; children: ReactNode }) {
  return <span className={`pill ${tone ?? ''}`}>{children}</span>;
}

export function Loading() { return <div className="empty">Yükleniyor…</div>; }
export function ErrorBox({ error }: { error: string | null }) { return error ? <div className="error">{error}</div> : null; }

export function stageTone(stage: string): 'ok' | 'warn' | 'bad' | 'accent' | undefined {
  if (stage === 'kapandi' || stage === 'yayin') return 'ok';
  if (stage === 'revizyon') return 'warn';
  if (stage === 'musteri_sunumu' || stage === 'ic_onay') return 'accent';
  return undefined;
}
export function assetTone(s: string): 'ok' | 'warn' | 'bad' | 'accent' | undefined {
  return ({ onaylandi: 'ok', revizyon_istendi: 'warn', musteri_incelemesi: 'accent', ic_onayli: 'accent' } as Record<string, 'ok' | 'warn' | 'accent'>)[s];
}
