/** Everything the customer sees is shown in IST, no matter where their phone thinks it is. */
export const TZ = 'Asia/Kolkata';
const DAY_MS = 86_400_000;

const timeFmt = new Intl.DateTimeFormat('en-IN', { timeZone: TZ, hour: 'numeric', minute: '2-digit', hour12: true });
const keyFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const weekdayFmt = new Intl.DateTimeFormat('en-IN', { timeZone: TZ, weekday: 'short' });
const dayFmt = new Intl.DateTimeFormat('en-IN', { timeZone: TZ, day: '2-digit' });
const monthFmt = new Intl.DateTimeFormat('en-IN', { timeZone: TZ, month: 'short' });
const longFmt = new Intl.DateTimeFormat('en-IN', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const hmFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false });

export const fmtTime = (iso: string | Date) => timeFmt.format(new Date(iso)).toUpperCase();
export const fmtRange = (start: string, end: string) => `${fmtTime(start)} - ${fmtTime(end)}`;
export const dateKeyOf = (d: Date) => keyFmt.format(d);
export const todayKey = () => dateKeyOf(new Date());
const keyToDate = (key: string) => new Date(`${key}T12:00:00+05:30`);
export const addDays = (key: string, n: number) => dateKeyOf(new Date(keyToDate(key).getTime() + n * DAY_MS));
export const fmtLongDate = (key: string) => longFmt.format(keyToDate(key));
export const fmtShortDate = (key: string) => `${dayFmt.format(keyToDate(key))} ${monthFmt.format(keyToDate(key))}`;
export const weekdayOf = (key: string) => weekdayFmt.format(keyToDate(key));
export const dayOf = (key: string) => dayFmt.format(keyToDate(key));
export const monthOf = (key: string) => monthFmt.format(keyToDate(key));
export const minutesOfDayIST = (iso: string) => {
  const [h, m] = hmFmt.format(new Date(iso)).split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};
export const hmToMinutes = (hm: string) => {
  const [h, m] = hm.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};

export const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`;

export function dateRange(from: string, count: number): string[] {
  return Array.from({ length: count }, (_, i) => addDays(from, i));
}
