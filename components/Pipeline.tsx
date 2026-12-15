"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { usePilot, useUi } from "./Shell";
import type { Pilot } from "@/lib/pilot";

const STAGE_INFO = [
  "Every headline the system reads from its sources, deduplicated and link-checked.",
  "The model reads each item and names the US stock it is about. Code then verifies the ticker is real and tradable.",
  "Only specific, material events pass: earnings, deals, guidance, filings. Vague stories stop here.",
  "The score is computed in code from materiality, freshness, source trust and price reaction.",
  "Position cap, cash floor, trade limits and kill switches. Any failure means no order.",
  "A bracket order at Alpaca paper. Each position is sold within 3 trading days.",
];
const KIND: Record<string, string> = { traded: "Traded", rejected: "Rejected", context: "Context" };

function useCountUp(to: number, ms = 900) {
  const [v, setV] = useState(0);
  useEffect(() => { let raf = 0; const t0 = performance.now(); const tick = (t: number) => { const k = Math.min(1, (t - t0) / ms); setV(to * (1 - Math.pow(1 - k, 3))); if (k < 1) raf = requestAnimationFrame(tick); }; raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf); }, [to, ms]);
  return v;
}
const Count = ({ n }: { n: number }) => <>{Math.round(useCountUp(n)).toLocaleString()}</>;

export function Pipeline() {
  const p = usePilot(); const { setTab, goNews } = useUi();
  const [sel, setSel] = useState(0); const [kind, setKind] = useState<"all" | "traded" | "rejected" | "context">("all");
  const funnel = p.funnel.length ? p.funnel : ([["News items read", 0], ["About a tradable US stock", 0], ["Specific, material event", 0], ["Score ≥ threshold", 0], ["Passed every risk check", 0], ["Filled at Alpaca", 0]] as [string, number][]);
  const top = Math.max(1, funnel[0][1]);
  const rows = useMemo(() => p.news.filter((n) => kind === "all" || n[3] === kind).slice(0, 8), [p.news, kind]);
  const why = p.why.slice(0, 6), whyMax = Math.max(1, ...why.map((w) => w[1]));
  return <div className="card pipe">
    <div className="spread"><div><h3>Live decision pipeline</h3><p className="sub">Click a stage. Every headline ends with exactly one verdict, and code makes the call, not the model.</p></div>
      <div className="seg" role="group" aria-label="News filter">{(["all", "traded", "rejected", "context"] as const).map((k) => <button key={k} className={kind === k ? "on" : ""} onClick={() => setKind(k)}>{k === "all" ? "All" : KIND[k]}</button>)}</div></div>
    <div className="stages">{funnel.map(([l, v], i) => <button key={l} data-testid={`stage-${i}`} className={`stage ${sel === i ? "on" : ""}`} onClick={() => setSel(i)} aria-pressed={sel === i} style={{ ["--w" as string]: `${Math.max(6, (v / top) * 100)}%`, ["--i" as string]: i }}>
      <span className="sn">{i + 1}</span><span className="sv num"><Count n={v} /></span><span className="sl">{l}</span><span className="sbar"><i /></span></button>)}</div>
    <div className="pipe-body">
      <div className="callout stage-info"><b>{funnel[sel][0]}</b> · {funnel[sel][1].toLocaleString()} so far<br /><span className="muted">{STAGE_INFO[sel] ?? ""}</span></div>
      <div className="radar">
        <div className="radar-h"><span className="dot live" /> News radar <span className="muted small">newest first · {p.news.length} stored</span></div>
        {!rows.length && <p className="muted small" style={{ margin: 8 }}>No headlines yet for this filter. The feed fills as the news job runs.</p>}
        {rows.map(([t, h, s, k, c], i) => <div className={`rrow k-${k}`} key={t + h} style={{ ["--i" as string]: i }}><span className="rt num">{t}</span><span className="rh">{h}<span className="muted small"> · {s}</span></span><span className={`vc vc-${k}`}>{c || KIND[k]}</span></div>)}
        <button className="linkbtn small" style={{ margin: "8px 4px 2px" }} onClick={() => setTab("nw")}>Open all news &amp; decisions →</button>
      </div>
      {why.length > 0 && <div className="whyb"><h4 className="muted small" style={{ margin: "0 0 6px", textTransform: "uppercase", letterSpacing: ".8px" }}>Why items were skipped</h4>
        {why.map(([l, n]) => <div className="wrow" key={l} title={`${n} items: click to see them`} role="button" tabIndex={0} style={{ cursor: "pointer" }} onClick={() => goNews(l)} onKeyDown={(e) => e.key === "Enter" && goNews(l)}><span className="small">{l}</span><div className="track"><div className="fill" style={{ width: `${(n / whyMax) * 100}%` }} /></div><b className="num small">{n}</b></div>)}</div>}
    </div>
  </div>;
}

const DAYS = [["Mon", 14], ["Tue", 15], ["Wed", 16], ["Thu", 17], ["Fri", 18]] as const;
const EVENTS: Record<number, string> = { 15: "PPI 08:30 ET", 17: "Import prices 08:30 ET" };
export function PilotWeek({ p }: { p: Pilot }) {
  const today = Number(new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" }).slice(8)), month = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" }).slice(5, 7);
  const live = month === "12";
  const per = (d: number) => p.trades.filter((t) => t.entryET?.includes(String(d)) || t.entryT?.includes(String(d))).length;
  return <div className="card week"><h3>The pilot week</h3><p className="sub">Five US trading days · all full sessions · 20:00 IST open</p>
    <div className="days">{DAYS.map(([n, d]) => { const st = live && today > d ? "done" : live && today === d ? "now" : "next"; return <div key={d} className={`day ${st}`}><b>{n}</b><span className="num">{d} Dec</span><small>{EVENTS[d] ?? "no scheduled macro"}</small><em>{st === "done" ? `${per(d)} trades` : st === "now" ? "today" : "ahead"}</em></div>; })}</div></div>;
}

/** Soft cursor spotlight on every card: sets --mx/--my, CSS does the rest. */
export function useSpotlight() {
  const ref = useRef<number>(0);
  useEffect(() => {
    const mv = (e: PointerEvent) => { cancelAnimationFrame(ref.current); ref.current = requestAnimationFrame(() => { const c = (e.target as HTMLElement)?.closest?.(".card") as HTMLElement | null; if (!c) return; const r = c.getBoundingClientRect(); c.style.setProperty("--mx", `${e.clientX - r.left}px`); c.style.setProperty("--my", `${e.clientY - r.top}px`); }); };
    addEventListener("pointermove", mv); return () => removeEventListener("pointermove", mv);
  }, []);
}
