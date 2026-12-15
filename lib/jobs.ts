import { boot } from "./boot";
import { sql } from "./db";
import { opsAlert } from "./email/ops";
import { buildAndSendReport } from "./email/reportJob";
import { pollInbox } from "./email/inbound";
import { ingestNews } from "./ingest";
import { linkOk } from "./links";
import { audit } from "./pipeline/auditor";
import { assessPending } from "./pipeline/assess";
import { PILOT } from "./pipeline/common";
import { planEntries } from "./pipeline/entries";
import { checkKills, manageExits, snapshot, syncOrders } from "./pipeline/monitor";
import { dueJobs } from "./schedule";
import { etDate, regularSession } from "./time";

type Db = ReturnType<typeof sql>;
type Handler = (db: Db) => Promise<unknown>;
const skipped = (reason: string) => ({ status: "skipped", reason });
const needs = (k: "alpaca" | "gemini" | "gmail") => { const b = boot(); return b[k] ? null : skipped(`missing keys: ${b.missing.filter((m) => m.toLowerCase().startsWith(k)).join(", ")}`); };
// Entries need Alpaca (prices, assets, orders) AND Gemini (reading). Without either: no new entries, exits keep running.
/** One scan at a time. The tick gives up on a job after 45 s but the job keeps running, so without this the next scan started on top of it (two ran together at the open on 15 Dec and one died on a duplicate trade id). A lock left by a killed run frees itself after `ttl` s. */
export async function withScanLock<T>(db: Db, fn: () => Promise<T>, ttl = 150) {
  const holder = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  if ((await db`select acquire_lock('scan', ${ttl}, ${holder}) as ok`)[0].ok !== true) return { status: "busy", reason: "another scan is still running; this minute's run was left to it" };
  try { return await fn(); } finally { await db`select release_lock('scan', ${holder})`.catch((e) => console.error("release scan lock failed", e)); }
}
const scan = (entries: boolean): Handler => async (db) => needs("alpaca") ?? needs("gemini") ?? withScanLock(db, async () => {
  const t0 = Date.now(), assess = await assessPending(db, new Date(), 40); // reading news has its own 20 s budget; entries get what is left of ~38 s so the whole scan ends inside the tick's 45 s deadline (at least 8 s, so one candidate is always tried)
  return { assess, ...(entries ? { entries: await planEntries(db, new Date(), undefined, Math.max(8000, 38000 - (Date.now() - t0))) } : {}) };
});

export const HANDLERS: Record<string, Handler> = {
  "news-ingest": async (db) => {
    const r = await ingestNews(db);
    if (Object.values(r).every((v) => (v as { status: string }).status !== "ok")) throw new Error("every feed failed: " + JSON.stringify(r));
    return r;
  },
  "email-poll": async (db) => needs("gmail") ?? pollInbox(db),
  "premarket-plan": scan(false),
  "intraday-scan": scan(true),
  "open-entries": scan(true),
  "exit-monitor": async (db) => { const n = needs("alpaca"); if (n) return n; const sync = await syncOrders(db), exits = await manageExits(db), snap = await snapshot(db); return { sync, exits, snap, kill: await checkKills(db, snap.equity) }; },
  flatten: async (db) => needs("alpaca") ?? { exits: await manageExits(db, new Date(), { flatten: true }), sync: await syncOrders(db) },
  auditor: async (db) => needs("alpaca") ?? audit(db),
  "eod-snapshot": async (db) => needs("alpaca") ?? { sync: await syncOrders(db), snap: await snapshot(db) },
  "evening-report": async (db) => buildAndSendReport(db),
  "final-report": async (db) => buildAndSendReport(db, new Date(), "final_report"),
  "link-check": async (db) => {
    const rows = await db`select i.id, i.url from news_items i join trades t on t.news_id = i.id where t.mode='live'`; let bad = 0;
    for (const r of rows) { const l = await linkOk(String(r.url)); if (!l.ok) bad++; await db`update news_items set link_ok=${l.ok}, link_status=${l.status}, link_checked_at=now() where id=${r.id}`; }
    if (bad) await opsAlert(db, "link check", `${bad} of ${rows.length} cited news links did not open. Open the trades with a link note on the dashboard.`);
    return { checked: rows.length, bad };
  },
  /** The one every-minute ping: runs whatever is due now, within a time budget; one failed job never stops the others. */
  tick: async (db) => {
    const t0 = Date.now(), ran: Record<string, string> = {};
    const prev = (await db`select finished_at from job_runs where job='tick' and status in ('ok','error') order by finished_at desc limit 1`)[0], inPilotSession = regularSession(new Date()) && etDate(new Date()) >= PILOT().start && etDate(new Date()) <= PILOT().end;
    if (prev?.finished_at && inPilotSession && Date.now() - new Date(prev.finished_at as string).getTime() > 10 * 60000) await opsAlert(db, "heartbeat gap", `No tick ran between ${new Date(prev.finished_at as string).toISOString()} and now during a trading session. Check the cron-job.org pinger.`);
    for (const d of dueJobs(new Date(), PILOT()).sort((a, b) => PRIORITY.indexOf(a.job) - PRIORITY.indexOf(b.job))) {
      if (Date.now() - t0 > 40000) { ran[d.job] = "deferred: time budget"; continue; }
      ran[d.job] = await withDeadline(db, d.job, d.slot, Math.min(50000 - (Date.now() - t0), d.job === "email-poll" ? 30000 : 45000));
    }
    return { at: new Date().toISOString(), ran, locks: (await db`select count(*)::int n from locks where expires_at > now()`)[0].n };
  },
};
export const JOB_NAMES = ["tick", "email-poll", "news-ingest", "premarket-plan", "evening-report", "open-entries", "intraday-scan", "exit-monitor", "flatten", "auditor", "eod-snapshot", "link-check", "final-report"];

/** Idempotent per (job, slot): a repeat call for the same slot is a no-op. Slot = job time bucket. */
export async function runJob(name: string, slot: string) {
  const db = sql();
  const claimed = await db`insert into job_runs(job, slot, status) values (${name}, ${slot}, 'running') on conflict (job, slot) do nothing returning id`;
  if (!claimed.length) return { job: name, slot, status: "already_ran" };
  const id = claimed[0].id, h = HANDLERS[name];
  if (!h) { await db`update job_runs set status='not_implemented', finished_at=now() where id=${id}`; return { job: name, slot, status: "not_implemented" }; }
  try {
    boot(); // a non-paper Alpaca URL stops every job
    const detail = await h(db), status = (detail as { status?: string } | null)?.status === "skipped" ? "skipped" : "ok";
    await db`update job_runs set status=${status}, finished_at=now(), error=null, detail=${JSON.stringify(detail)}::jsonb where id=${id}`; // error=null: a job the tick gave up on that then finished is not an error
    return { job: name, slot, status, detail };
  } catch (e) {
    console.error("job failed", name, slot, e);
    await db`update job_runs set status='error', finished_at=now(), error=${String(e).slice(0, 500)} where id=${id}`;
    await opsAlert(db, `job failed: ${name}`, String(e).slice(0, 800)).catch((x) => console.error("ops alert failed", x));
    return { job: name, slot, status: "error", error: String(e) };
  }
}
/** Trading safety first, mail last: a slow job must never push the exit monitor out of a tick. */
export const PRIORITY = ["flatten", "exit-monitor", "eod-snapshot", "evening-report", "final-report", "premarket-plan", "intraday-scan", "open-entries", "news-ingest", "auditor", "link-check", "email-poll"];
/** A job that outlives its deadline is recorded as timed out and the tick moves on (the platform would otherwise kill the whole call at 60 s and lose every job behind it). */
async function withDeadline(db: ReturnType<typeof sql>, job: string, slot: string, ms: number) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<string>((res) => { timer = setTimeout(() => res("timeout"), Math.max(1000, ms)); });
  try {
    const r = await Promise.race([runJob(job, slot).then((x) => x.status), late]);
    if (r === "timeout") { console.error("job timed out inside tick", job, slot, ms); await db`update job_runs set status='error', finished_at=now(), error=${`timed out after ${Math.round(ms / 1000)} s inside tick`} where job=${job} and slot=${slot} and status='running'`; }
    return r;
  } finally { clearTimeout(timer); }
}
export const minuteSlot = (d = new Date()) => d.toISOString().slice(0, 16);
