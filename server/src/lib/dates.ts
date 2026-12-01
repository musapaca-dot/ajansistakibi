// Tarih yardımcıları: tüm hesaplar 'YYYY-MM-DD' metinleriyle, UTC üzerinden.
export const toISO = (d: Date) => d.toISOString().slice(0, 10);
export const parse = (s: string) => new Date(s + 'T00:00:00Z');
export const addDays = (s: string, n: number) => { const d = parse(s); d.setUTCDate(d.getUTCDate() + n); return toISO(d); };
export const weekStart = (s: string) => { const d = parse(s); const dow = (d.getUTCDay() + 6) % 7; d.setUTCDate(d.getUTCDate() - dow); return toISO(d); };
export const isWeekend = (s: string) => { const g = parse(s).getUTCDay(); return g === 0 || g === 6; };
export function eachDay(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}
// Ajansın saat dilimine göre bugünün tarihi
export const TZ = process.env.TZ_AGENCY ?? 'Europe/Istanbul';
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());
