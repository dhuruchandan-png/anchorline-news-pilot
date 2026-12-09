import { boot } from "./boot";
import { sql } from "./db";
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

type Db = ReturnType<typeof sql>;
type Handler = (db: Db) => Promise<unknown>;
const skipped = (reason: string) => ({ status: "skipped", reason });
const needs = (k: "alpaca" | "gemini" | "gmail") => { const b = boot(); return b[k] ? null : skipped(`missing keys: ${b.missing.filter((m) => m.toLowerCase().startsWith(k)).join(", ")}`); };
// Entries need Alpaca (prices, assets, orders) AND Gemini (reading). Without either: no new entries, exits keep running.
const scan = (entries: boolean): Handler => async (db) => needs("alpaca") ?? needs("gemini") ?? { assess: await assessPending(db, new Date(), 10), ...(entries ? { entries: await planEntries(db) } : {}) };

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
    return { checked: rows.length, bad };
  },
  /** The one every-minute ping: runs whatever is due now, within a time budget; one failed job never stops the others. */
  tick: async (db) => {
    const t0 = Date.now(), ran: Record<string, string> = {};
    for (const d of dueJobs(new Date(), PILOT())) {
      if (Date.now() - t0 > 40000) { ran[d.job] = "deferred: time budget"; continue; }
      ran[d.job] = (await runJob(d.job, d.slot)).status;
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
    await db`update job_runs set status=${status}, finished_at=now(), detail=${JSON.stringify(detail)}::jsonb where id=${id}`;
    return { job: name, slot, status, detail };
  } catch (e) {
    console.error("job failed", name, slot, e);
    await db`update job_runs set status='error', finished_at=now(), error=${String(e).slice(0, 500)} where id=${id}`;
    return { job: name, slot, status: "error", error: String(e) };
  }
}
export const minuteSlot = (d = new Date()) => d.toISOString().slice(0, 16);
