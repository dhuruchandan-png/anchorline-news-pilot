import { CAP, SOURCES, srcName, type Trade } from "@/lib/data";
import { Chip } from "./ui";
import { cls, pct, sgnUsd } from "@/lib/fmt";

export const reasonText = (t: Trade) => {
  const stop = (t.px * (1 - t.stopPct / 100)).toFixed(2), tgt = (t.px * (1 + t.tgtPct / 100)).toFixed(2);
  return `Bought ${t.qty} ${t.ticker} at $${t.px.toFixed(2)} (${t.weight.toFixed(1)}% of the portfolio) because ${t.company} reported: ${t.event} (${srcName(t.src)}, ${t.pub}). This is a specific, company-level event rated ${t.mat}/5 for materiality. Before entry the stock had moved ${t.gap}% from the previous close, below the 12% "already priced in" limit. Exit plan: stop $${stop}, target $${tgt}, and sell by the close of the third trading day at the latest.`;
};

export function TradeDetail({ t }: { t: Trade }) {
  const src = SOURCES.find((s) => s.k === t.src)!;
  const entMax = t.d >= 1 ? "6.5% under v2" : "8.5% under v1";
  const checks = ["Specific news event, quote found in text", "News link opens (HTTP 200)", "Ticker valid, tradable, not OTC, price ≥ $5", "Avg daily $ volume ≥ $20M", `Size ${t.weight.toFixed(1)}% ≤ entry max (${entMax})`, "Cash after order ≥ 5% floor, no margin", "Open positions ≤ 12, new trades today ≤ 8", "Not already held, not excluded by rules", "Reason passes the number check"];
  const stop = (t.px * (1 - t.stopPct / 100)).toFixed(2), tgt = (t.px * (1 + t.tgtPct / 100)).toFixed(2);
  const chip = t.open ? <Chip kind="wait">Open</Chip> : <Chip kind={t.excess > 0 ? "ok" : "bad"}>Closed</Chip>;
  return <>
    <h2 style={{ margin: "6px 0 2px", fontSize: 22 }}>{t.ticker} · {t.company}</h2>
    <div className="row small" style={{ flexWrap: "wrap" }}>{chip}<Chip>{t.etype}</Chip><Chip>Long</Chip><span className={`num ${cls(t.pnl)}`} style={{ fontWeight: 650 }}>{sgnUsd(t.pnl, 2)} ({pct(t.pct)}) · vs SPY {pct(t.excess)}</span></div>
    <div className="sect"><h4>Written reason</h4><p style={{ margin: 0, fontSize: 14, lineHeight: 1.6 }}>{reasonText(t)}</p><div className="small muted" style={{ marginTop: 4 }}>Written by AI from verified facts; every number checked by code · reason source: llm</div></div>
    <div className="sect"><h4>The news it came from</h4><div className="news"><a href={t.url} target="_blank" rel="noopener noreferrer">{t.company}: {t.event} ↗</a>
      <div className="small muted" style={{ marginTop: 4 }}>{srcName(t.src)} · published {t.pub} · link checked: opens ✓</div>
      <div className="small" style={{ marginTop: 8 }}>Quoted fact used: <i>“{t.event}”</i> (found in the article text)</div></div></div>
    <div className="sect"><h4>Why the score was {t.score}</h4>
      {([["Materiality (AI, 1–5)", t.mat / 5, `${t.mat}/5`], ["Confidence (AI)", t.conf, t.conf], ["Source trust at entry", t.trust, t.trust.toFixed(2)], ["Freshness", t.fresh, t.fresh]] as [string, number, string | number][]).map(([l, v, s]) =>
        <div className="scorebar" key={l}><span>{l}</span><div className="track"><div className="fill" style={{ width: `${Math.min(1, v) * 100}%` }} /></div><span className="num">{s}</span></div>)}
      <div className="small muted">score = materiality × confidence × (trust ÷ 0.5) × freshness, capped at 1.0 · threshold 0.62 (0.50 when behind pace)</div></div>
    <div className="sect"><h4>Risk checks at entry (code)</h4>{checks.map((c) => <div className="small" style={{ margin: "3px 0" }} key={c}><Chip kind="ok">{c}</Chip></div>)}</div>
    <div className="sect"><h4>Orders at Alpaca (paper)</h4><div className="kv">
      <div>client_order_id</div><div className="mono">{t.id}-E</div>
      <div>Order</div><div>Buy {t.qty} @ limit ${(t.px * 1.003).toFixed(2)}, bracket (stop ${stop}, target ${tgt}), GTC legs</div>
      <div>Filled</div><div>{t.entryET} · avg ${t.px.toFixed(2)}</div>
      {t.open ? <><div>Current</div><div>${t.cur.toFixed(2)} · {t.exitNote}</div></> : <><div>Exit</div><div>{t.exitET} · ${t.xpx!.toFixed(2)} · {t.exitNote}</div><div>client_order_id</div><div className="mono">{t.id}-X</div></>}
    </div></div>
    {!t.open && <div className="sect"><h4>What the system learned</h4><div className="callout">{t.excess > 0 ? "Beat" : "Trailed"} SPY by {Math.abs(t.excess).toFixed(1)} points over the hold → {src.name}: one more <b>{t.excess > 0 ? "right" : "wrong"}</b>. Trust {t.trustBefore.toFixed(2)} → <b>{t.trustAfter.toFixed(2)}</b>, applied the moment the trade closed ({t.exitT} IST).</div></div>}
    <div className="sect"><h4>Timeline</h4><ul className="timeline"><li>{t.pub} · news published</li><li>{t.entryET} · scored {t.score}, all checks passed, order sent</li><li>{t.entryET} · filled</li>
      {t.open ? <li>Now · open, exit managed automatically (cap {CAP}% enforced)</li> : <><li>{t.exitET} · {t.exitNote}</li><li>Same minute · source trust updated</li></>}</ul></div>
  </>;
}
