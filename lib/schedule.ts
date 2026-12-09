import { formatInTimeZone } from "date-fns-tz";
import { etDate, etDow, etMinutes, regularSession } from "./time";

/** Which jobs are due at this minute. One pinger calls `tick` every minute and tick runs these; every job is idempotent per slot.
 *  Daily jobs use a window (not an exact minute) with a per-day slot, so one missed ping cannot skip the report or the flatten. */
export function dueJobs(now: Date, p: { start: string; end: string }): { job: string; slot: string }[] {
  const min = Math.floor(now.getTime() / 60000), et = etMinutes(now), day = etDate(now), inPilot = day >= p.start && day <= p.end;
  const istHM = formatInTimeZone(now, "Asia/Kolkata", "HH:mm"), istDow = Number(formatInTimeZone(now, "Asia/Kolkata", "i"));
  const out: { job: string; slot: string }[] = [], add = (job: string, slot: string) => out.push({ job, slot: `${job}:${slot}` });
  if (min % 2 === 0) add("email-poll", String(min));
  if (min % 5 === 0) add("news-ingest", String(min));
  if (min % 10 === 0) add("auditor", String(min));
  const open = regularSession(now) && inPilot;
  if (open) add("exit-monitor", String(min));
  if (inPilot && min % 5 === 1) add(open ? "intraday-scan" : "premarket-plan", String(min));
  if (inPilot && istHM >= "19:30" && istHM < "20:30") add("evening-report", day);
  if (day === p.end && et >= 15 * 60 + 45 && et < 16 * 60) add("flatten", day);
  if (inPilot && etDow(now) <= 5 && et >= 16 * 60 + 5 && et < 16 * 60 + 30) add("eod-snapshot", day);
  if (istDow === 6 && istHM >= "03:00" && istHM < "04:00") add("final-report", day);
  else if (istHM >= "03:00" && istHM < "03:10") add("link-check", day);
  return out;
}
