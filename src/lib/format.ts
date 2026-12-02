import { tr } from './i18n';

const inr = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

/** ₹1,23,456 — Indian digit grouping. */
export const rupee = (n: number) => (n < 0 ? '−₹' : '₹') + inr.format(Math.round(Math.abs(n)));
export const num = (n: number) => inr.format(Math.round(n));

export const pad = (n: number, w = 2) => String(n).padStart(w, '0');

/** Local-date key YYYY-MM-DD. */
export function dayKey(d: Date | string): string {
  const x = typeof d === 'string' ? new Date(d) : d;
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
}

export function fromDayKey(k: string): Date {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}
export function endOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
}
export function addDays(d: Date, n: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}
export function addMonths(d: Date, n: number): Date {
  const x = new Date(d);
  x.setMonth(x.getMonth() + n);
  return x;
}
export function startOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}
export function startOfYear(d: Date): Date {
  return new Date(d.getFullYear(), 0, 1);
}
export function daysBetween(a: Date, b: Date): number {
  return Math.round((startOfDay(b).getTime() - startOfDay(a).getTime()) / 86400000);
}
export function sameDay(a: Date, b: Date) {
  return dayKey(a) === dayKey(b);
}

const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_HI = ['जन', 'फ़र', 'मार्च', 'अप्रै', 'मई', 'जून', 'जुला', 'अग', 'सित', 'अक्टू', 'नव', 'दिस'];
export const WEEKDAYS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAYS_HI = ['रवि', 'सोम', 'मंगल', 'बुध', 'गुरु', 'शुक्र', 'शनि'];

export function monthName(i: number) {
  return tr(MONTHS_EN[i], MONTHS_HI[i], MONTHS_EN[i]);
}
export function weekdayName(i: number) {
  return tr(WEEKDAYS_EN[i], WEEKDAYS_HI[i], WEEKDAYS_EN[i]);
}

/** "2 Dec" */
export function fmtDate(d: Date | string, withYear = false): string {
  const x = typeof d === 'string' ? new Date(d) : d;
  return `${x.getDate()} ${monthName(x.getMonth())}${withYear ? ' ' + x.getFullYear() : ''}`;
}

/** "6:30 pm" */
export function fmtTime(d: Date | string): string {
  const x = typeof d === 'string' ? new Date(d) : d;
  const h = x.getHours();
  const m = x.getMinutes();
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}${m ? ':' + pad(m) : ''} ${h < 12 ? 'am' : 'pm'}`;
}

export function fmtHour(h: number): string {
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}${h < 12 ? 'am' : 'pm'}`;
}

/** "Aaj", "Kal", "Wed, 4 Dec" */
export function fmtDay(d: Date | string, now = new Date()): string {
  const x = typeof d === 'string' ? new Date(d) : d;
  const diff = daysBetween(now, x);
  if (diff === 0) return tr('Aaj', 'आज', 'Today');
  if (diff === 1) return tr('Kal', 'कल', 'Tomorrow');
  if (diff === -1) return tr('Kal (beeta)', 'कल (बीता)', 'Yesterday');
  return `${weekdayName(x.getDay())}, ${fmtDate(x)}`;
}

export function fmtDateTime(d: Date | string, now = new Date()): string {
  return `${fmtDay(d, now)}, ${fmtTime(d)}`;
}

export function timeAgo(d: Date | string, now = new Date()): string {
  const x = typeof d === 'string' ? new Date(d) : d;
  const mins = Math.round((now.getTime() - x.getTime()) / 60000);
  if (mins < 1) return tr('abhi', 'अभी', 'just now');
  if (mins < 60) return tr(`${mins} min pehle`, `${mins} मिनट पहले`, `${mins} min ago`);
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return tr(`${hrs} ghante pehle`, `${hrs} घंटे पहले`, `${hrs} h ago`);
  const days = daysBetween(x, now);
  if (days < 30) return tr(`${days} din pehle`, `${days} दिन पहले`, `${days} days ago`);
  return fmtDate(x, x.getFullYear() !== now.getFullYear());
}

export function pctChange(cur: number, prev: number): number | null {
  if (!prev) return null;
  return ((cur - prev) / prev) * 100;
}

export function initials(name: string): string {
  const p = name.trim().split(/\s+/);
  return ((p[0]?.[0] ?? '') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
}

/** Indian mobile number: 98765 43210 */
export function fmtPhone(p: string): string {
  const d = p.replace(/\D/g, '').slice(-10);
  return d.length === 10 ? `${d.slice(0, 5)} ${d.slice(5)}` : p;
}

/** Parse "10:00" → minutes from midnight */
export function hm(s: string): number {
  const [h, m] = s.split(':').map(Number);
  return h * 60 + (m || 0);
}

/** Financial-year label, e.g. "26-27" for Apr 2026 – Mar 2027. */
export function fyLabel(d: Date): string {
  const y = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
  return `${String(y).slice(2)}-${String(y + 1).slice(2)}`;
}
