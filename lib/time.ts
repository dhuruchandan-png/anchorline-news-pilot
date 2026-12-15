import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
export const ET = "America/New_York", IST = "Asia/Kolkata";
export const etDate = (d: Date) => formatInTimeZone(d, ET, "yyyy-MM-dd");
export const etMinutes = (d: Date) => { const [h, m] = formatInTimeZone(d, ET, "HH mm").split(" ").map(Number); return h * 60 + m; };
export const etDow = (d: Date) => Number(formatInTimeZone(d, ET, "i")); // 1 = Mon
/** "HH:mm" ET on a given ET date → instant. */
export const etAt = (date: string, hhmm: string) => fromZonedTime(`${date}T${hhmm}:00`, ET);
const toMin = (hhmm: string) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };

/** Fallback session: Mon-Fri 09:30-16:00 ET. Alpaca's clock/calendar is the source of truth when keys exist; holidays are not known here. */
export const regularSession = (d: Date) => etDow(d) <= 5 && etMinutes(d) >= 570 && etMinutes(d) < 960;
export function inEntryWindow(d: Date, t: { entry_start_et: string; last_entry_et: string; last_entry_et_final_day: string }, finalDay: string) {
  const last = etDate(d) === finalDay ? t.last_entry_et_final_day : t.last_entry_et;
  return regularSession(d) && etMinutes(d) >= toMin(t.entry_start_et) && etMinutes(d) <= toMin(last);
}
/** The inverse: which trading day `today` is for a position entered on `entryDate` (entry day = 1). */
export function tradingDayNumber(entryDate: string, today: string, holidays: string[] = []): number {
  let n = 1, d = entryDate;
  while (d < today) { d = new Date(new Date(`${d}T12:00:00Z`).getTime() + 864e5).toISOString().slice(0, 10); const dow = new Date(`${d}T12:00:00Z`).getUTCDay(); if (dow !== 0 && dow !== 6 && !holidays.includes(d)) n++; }
  return n;
}
/** Trading days from `from` (day 1 = entry day) → the date of day `n`, skipping weekends (holidays: pass them in). */
export function addTradingDays(fromDate: string, n: number, holidays: string[] = []): string {
  let d = new Date(`${fromDate}T12:00:00Z`), left = n - 1;
  while (left > 0) { d = new Date(d.getTime() + 864e5); const dow = d.getUTCDay(), key = d.toISOString().slice(0, 10); if (dow !== 0 && dow !== 6 && !holidays.includes(key)) left--; }
  return d.toISOString().slice(0, 10);
}
