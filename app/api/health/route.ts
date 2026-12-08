import { withErrors } from "@/lib/api";
export const GET = withErrors(() => ({ ok: true, commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "dev", run_mode: process.env.RUN_MODE ?? "demo", paper: true, last_tick: null, ai_ok: !!process.env.GEMINI_API_KEY, email_ok: !!process.env.GMAIL_USER }));
