import { withErrors } from "@/lib/api";
import { hasDb, sql } from "@/lib/db";
export const dynamic = "force-dynamic";
export const GET = withErrors(async () => {
  let db: { ok: boolean; last_tick: string | null; conditions_version?: number; error?: string } = { ok: false, last_tick: null };
  if (hasDb()) try {
    const d = sql(), [t] = await d`select max(started_at) at from job_runs where job='tick'`, [c] = await d`select max(version)::int v from conditions`;
    db = { ok: true, last_tick: t.at, conditions_version: c.v };
  } catch (e) { console.error("health db", e); db = { ok: false, last_tick: null, error: "database unreachable" }; }
  return { ok: true, commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "dev", run_mode: process.env.RUN_MODE ?? "demo", paper: true, db, ai_ok: !!process.env.GEMINI_API_KEY, email_ok: !!process.env.GMAIL_USER || !!process.env.GOOGLE_CLIENT_ID };
});
