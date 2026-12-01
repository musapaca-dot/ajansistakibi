import { useMemo, useState } from 'react';
import { useApi } from '../lib/hooks';
import { todayISO } from '../lib/format';

// Kişi seçerken o haftaki doluluk oranını da gösterir
export function UserPicker({ value, onChange, dueDate }: { value: string[]; onChange: (ids: string[]) => void; dueDate?: string | null }) {
  const { data: users } = useApi<any[]>('/users');
  const from = dueDate && dueDate > todayISO() ? dueDate : todayISO();
  const { data: cap } = useApi<any>(`/capacity?from=${from}&weeks=1`);
  const [q, setQ] = useState('');
  const load = useMemo(() => {
    const m = new Map<string, number>();
    for (const u of cap?.users ?? []) { const w = u.weeks[0]; if (w?.capacity) m.set(u.id, Math.round((w.planned / w.capacity) * 100)); }
    return m;
  }, [cap]);
  const list = (users ?? []).filter((u) => u.active && u.role !== 'client' && (!q || u.name.toLocaleLowerCase('tr').includes(q.toLocaleLowerCase('tr')) || (u.department ?? '').toLocaleLowerCase('tr').includes(q.toLocaleLowerCase('tr'))));
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);
  return (
    <div className="stack">
      <input placeholder="Kişi veya departman ara" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="check-list" style={{ maxHeight: 260, overflow: 'auto' }}>
        {list.map((u) => {
          const l = load.get(u.id);
          return (
            <label key={u.id}>
              <input type="checkbox" checked={value.includes(u.id)} onChange={() => toggle(u.id)} />
              <span style={{ flex: 1 }}>{u.name} <span className="muted small">{u.title ?? u.department ?? ''}</span></span>
              {l !== undefined && <span className={`pill ${l > 100 ? 'bad' : l > 80 ? 'warn' : 'ok'}`} title="O haftaki doluluk">%{l}</span>}
            </label>
          );
        })}
      </div>
    </div>
  );
}
