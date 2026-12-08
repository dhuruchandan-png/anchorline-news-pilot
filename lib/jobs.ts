import { sql } from "./db";
import { ingestNews } from "./ingest";

type Handler = (db: ReturnType<typeof sql>) => Promise<unknown>;
// Jobs not wired yet are listed so the scheduler and dashboard see them; they record "not_implemented", never fake work.
const HANDLERS: Record<string, Handler> = {
  "news-ingest": async (db) => {
    const r = await ingestNews(db);
    if (Object.values(r).every((v) => (v as { status: string }).status !== "ok")) throw new Error("every feed failed: " + JSON.stringify(r));
    return r;
  },
  tick: async (db) => ({ at: new Date().toISOString(), locks: (await db`select count(*)::int n from locks where expires_at > now()`)[0].n }),
};
export const JOB_NAMES = ["tick", "email-poll", "news-ingest", "premarket-plan", "evening-report", "open-entries", "intraday-scan", "exit-monitor", "flatten", "auditor", "eod-snapshot", "link-check", "final-report"];

/** Idempotent per (job, slot): a repeat call for the same slot is a no-op. Slot = job time bucket. */
export async function runJob(name: string, slot: string) {
  const db = sql();
  const claimed = await db`insert into job_runs(job, slot, status) values (${name}, ${slot}, 'running') on conflict (job, slot) do nothing returning id`;
  if (!claimed.length) return { job: name, slot, status: "already_ran" };
  const id = claimed[0].id;
  const h = HANDLERS[name];
  if (!h) { await db`update job_runs set status='not_implemented', finished_at=now() where id=${id}`; return { job: name, slot, status: "not_implemented" }; }
  try {
    const detail = await h(db);
    await db`update job_runs set status='ok', finished_at=now(), detail=${JSON.stringify(detail)}::jsonb where id=${id}`;
    return { job: name, slot, status: "ok", detail };
  } catch (e) {
    console.error("job failed", name, slot, e);
    await db`update job_runs set status='error', finished_at=now(), error=${String(e)} where id=${id}`;
    return { job: name, slot, status: "error", error: String(e) };
  }
}
export const minuteSlot = (d = new Date()) => d.toISOString().slice(0, 16);
