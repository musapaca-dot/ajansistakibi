export const STAGES: Record<string, string> = {
  brief: 'Brief', fikir: 'Fikir', ic_onay: 'İç onay', musteri_sunumu: 'Müşteri sunumu',
  revizyon: 'Revizyon', final: 'Final', yayin: 'Yayında', kapandi: 'Kapandı',
};
export const TASK_STATUS: Record<string, string> = { yapilacak: 'Yapılacak', yapiliyor: 'Yapılıyor', kontrolde: 'Kontrolde', tamam: 'Tamam' };
export const PRIORITY: Record<string, string> = { dusuk: 'Düşük', normal: 'Normal', yuksek: 'Yüksek', acil: 'Acil' };
export const ASSET_STATUS: Record<string, string> = {
  ic_inceleme: 'İç incelemede', ic_onayli: 'İç onaylı', musteri_incelemesi: 'Müşteride',
  revizyon_istendi: 'Revizyon istendi', onaylandi: 'Onaylandı',
};
export const BRIEF_STATUS: Record<string, string> = { taslak: 'Taslak', gonderildi: 'Onay bekliyor', onaylandi: 'Onaylandı' };
export const TIME_STATUS: Record<string, string> = { taslak: 'Taslak', gonderildi: 'Gönderildi', onaylandi: 'Onaylandı', reddedildi: 'Düzeltilecek' };
export const ROLES: Record<string, string> = { admin: 'Yönetici', manager: 'Departman başkanı', traffic: 'Trafik', member: 'Çalışan', client: 'Müşteri' };

const dFmt = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short' });
const dyFmt = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' });
const dtFmt = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
export const fmtDate = (s?: string | null, year = false) => (s ? (year ? dyFmt : dFmt).format(new Date(s.length === 10 ? s + 'T12:00:00' : s)) : '');
export const fmtDateTime = (s?: string | null) => (s ? dtFmt.format(new Date(s)) : '');
export const fmtHours = (min: number) => {
  const h = Math.floor(min / 60), m = Math.round(min % 60);
  return h ? (m ? `${h} sa ${m} dk` : `${h} sa`) : `${m} dk`;
};
export const todayISO = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(new Date());
export const addDays = (s: string, n: number) => { const d = new Date(s + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const weekStart = (s: string) => { const d = new Date(s + 'T12:00:00Z'); const dow = (d.getUTCDay() + 6) % 7; return addDays(s, -dow); };
export const isOverdue = (due?: string | null) => !!due && due < todayISO();
export const initials = (name: string) => name.split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toLocaleUpperCase('tr');
