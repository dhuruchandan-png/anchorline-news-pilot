import { NextResponse } from "next/server";
import { JOB_NAMES, minuteSlot, runJob } from "@/lib/jobs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

// Bearer CRON_SECRET (Vercel cron sends it automatically); ?key= also accepted for external pingers.
async function handle(req: Request, ctx: { params: Promise<{ name: string }> }) {
  const secret = process.env.CRON_SECRET, url = new URL(req.url);
  const given = req.headers.get("authorization")?.replace(/^Bearer /, "") ?? url.searchParams.get("key");
  if (!secret || given !== secret) return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  const { name } = await ctx.params;
  if (!JOB_NAMES.includes(name)) return NextResponse.json({ ok: false, error: "unknown job" }, { status: 404 });
  try { return NextResponse.json({ ok: true, ...(await runJob(name, minuteSlot())) }); }
  catch (e) { console.error("job route", name, e); return NextResponse.json({ ok: false, error: "internal error" }, { status: 500 }); }
}
export { handle as GET, handle as POST };
