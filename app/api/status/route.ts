import { formatInTimeZone } from "date-fns-tz";
import { withErrors } from "@/lib/api";
import { alpaca } from "@/lib/alpaca/client";
import { getPilot } from "@/lib/getPilot";
export const dynamic = "force-dynamic";
const both = (iso: string) => ({ ist: formatInTimeZone(iso, "Asia/Kolkata", "EEE d MMM HH:mm"), et: formatInTimeZone(iso, "America/New_York", "EEE d MMM HH:mm") });
export const GET = withErrors(async () => {
  const p = await getPilot(), now = new Date(), d = formatInTimeZone(now, "America/New_York", "yyyy-MM-dd");
  let clock: { open: boolean; next_open: ReturnType<typeof both>; next_close: ReturnType<typeof both> } | null = null;
  try { const c = await alpaca().clock(); clock = { open: c.is_open, next_open: both(c.next_open), next_close: both(c.next_close) }; } catch (e) { console.warn("status: Alpaca clock unavailable", e); }
  const day = d < "2026-12-14" ? 0 : d > "2026-12-18" ? 6 : Number(d.slice(8)) - 13;
  return { pilot: { start: "2026-12-14", end: "2026-12-18", sessions: 5, day_of_5: day }, now: both(now.toISOString()), market: clock, phase: p.phase, conditions_version: p.conditionsVersion, kill: p.kill, delayed: p.delayed, demo: p.mode === "demo" };
});
