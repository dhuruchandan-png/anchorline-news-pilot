import { formatInTimeZone } from "date-fns-tz";
import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { buildAndSendReport } from "@/lib/email/reportJob";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

// One-off, removed after use: the Mon 14 Dec report that no scheduler was running to send. ?preview=1 returns the mail without sending it.
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET, url = new URL(req.url);
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  const late = `Sent late, on ${formatInTimeZone(new Date(), "Asia/Kolkata", "EEE d MMM HH:mm")} IST. This is the report for Mon 14 Dec: the scheduler was not running that day, so nothing was read, scored or traded. The portfolio and rules shown are current.`;
  try { return NextResponse.json({ ok: true, result: await buildAndSendReport(sql(), new Date("2026-12-14T14:00:00Z"), "report", { late, preview: url.searchParams.get("preview") === "1" }) }); }
  catch (e) { console.error("late report failed", e); return NextResponse.json({ ok: false, error: String(e).slice(0, 300) }, { status: 500 }); }
}
