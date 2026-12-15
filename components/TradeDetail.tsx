import { srcNameOf, type Pilot, type Trade } from "@/lib/pilot";
import { Chip, Copy } from "./ui";
import { cls, pct, sgnUsd } from "@/lib/fmt";

export function TradeDetail({ t, p }: { t: Trade; p: Pilot }) {
  const src = srcNameOf(p, t.src);
  const chip = t.open ? <Chip kind="wait">Open</Chip> : <Chip kind={t.excess > 0 ? "ok" : "bad"}>Closed</Chip>;
  return <>
    <h2 style={{ margin: "6px 0 2px", fontSize: 22 }}>{t.ticker} · {t.company}</h2>
    <div className="row small" style={{ flexWrap: "wrap" }}>{chip}<Chip>{t.etype}</Chip><Chip>Long</Chip><span className={`num ${cls(t.pnl)}`} style={{ fontWeight: 650 }}>{sgnUsd(t.pnl, 2)} ({pct(t.pct)}) · vs SPY {pct(t.excess)}</span></div>
    <div className="sect"><h4>Written reason</h4><p style={{ margin: 0, fontSize: 14, lineHeight: 1.6 }}>{t.reason || "No reason stored."}</p><div className="small muted" style={{ marginTop: 4 }}>Numbers checked by code · reason source: {t.reasonSource || "unknown"}</div></div>
    <div className="sect"><h4>The news it came from</h4><div className="news">{t.url ? <a href={t.url} target="_blank" rel="noopener noreferrer">{t.company}: {t.event} ↗</a> : <span>{t.event}</span>}
      <div className="small muted" style={{ marginTop: 4 }}>{src} · published {t.pub || "n/a"} · link checked: {t.linkNote || (t.linkOk ? "opens ✓" : "not confirmed")}</div>
      {t.quote && <div className="small" style={{ marginTop: 8 }}>Quoted fact used: <i>“{t.quote}”</i> (found in the article text)</div>}</div></div>
    <div className="sect"><h4>Why the score was {t.score}</h4>
      {([["Materiality (AI, 1–5)", t.mat / 5, `${t.mat}/5`], ["Confidence (AI)", t.conf, t.conf], ["Source trust at entry", t.trust, t.trust.toFixed(2)], ["Freshness", t.fresh, t.fresh]] as [string, number, string | number][]).map(([l, v, s]) =>
        <div className="scorebar" key={l}><span>{l}</span><div className="track"><div className="fill" style={{ width: `${Math.min(1, v) * 100}%` }} /></div><span className="num">{s}</span></div>)}
      <div className="small muted">score = materiality × confidence × (trust ÷ 0.5) × freshness, capped at 1.0 · threshold 0.62 (0.50 when behind pace)</div></div>
    <div className="sect"><h4>Risk checks at entry (code)</h4>{t.checks.length ? t.checks.map((c) => <div className="small" style={{ margin: "3px 0" }} key={c.label}><Chip kind={c.ok ? "ok" : "bad"}>{c.label}</Chip></div>) : <div className="small muted">No checks stored for this trade.</div>}</div>
    <div className="sect"><h4>Orders at Alpaca (paper)</h4><div className="kv">
      <div>Entry order</div><div>Buy {t.qty} @ limit ${t.entryLimit.toFixed(2)}, bracket (stop ${t.stop.toFixed(2)}, target ${t.target.toFixed(2)})</div>
      <div>Filled</div><div>{t.entryET} · avg ${t.px.toFixed(2)}</div>
      {t.open ? <><div>Current</div><div>${t.cur.toFixed(2)} · {t.exitNote}</div></> : <><div>Exit</div><div>{t.exitET} · ${(t.xpx ?? 0).toFixed(2)} · {t.exitNote}</div></>}
    </div>
      {t.orders?.length ? <div className="tblwrap" style={{ marginTop: 8 }}><table className="tbl small"><thead><tr><th>client_order_id</th><th>Kind</th><th>Status</th><th className="r">Qty</th><th className="r">Avg fill</th><th>Time (IST)</th></tr></thead><tbody>
        {t.orders.map((o) => <tr key={o.cid + o.kind} style={{ cursor: "default" }}><td className="mono">{o.cid} <Copy text={o.cid} /></td><td>{o.kind}</td><td>{o.status}</td><td className="r num">{o.qty}</td><td className="r num">{o.avg == null ? "—" : `$${o.avg.toFixed(2)}`}</td><td className="num">{o.at}</td></tr>)}</tbody></table></div>
        : <div className="small muted" style={{ marginTop: 6 }}>Entry client_order_id <span className="mono">{t.id}-E</span> <Copy text={`${t.id}-E`} /></div>}
      <div className="small muted" style={{ marginTop: 4 }}>Exit orders placed by the system end in -X (time), -N (news), -F (flatten) or -OCO; the stop and target legs of the bracket get Alpaca-assigned ids.</div></div>
    {!t.open && t.trustBefore != null && t.trustAfter != null && <div className="sect"><h4>What the system learned</h4><div className="callout">{t.excess > 0 ? "Beat" : "Trailed"} SPY by {Math.abs(t.excess).toFixed(1)} points over the hold → {src}: one more <b>{t.excess > 0 ? "right" : "wrong"}</b>. Trust {t.trustBefore.toFixed(2)} → <b>{t.trustAfter.toFixed(2)}</b>, applied the moment the trade closed ({t.exitT} IST).</div></div>}
    <div className="sect"><h4>Timeline</h4><ul className="timeline">{t.pub && <li>{t.pub} · news published</li>}<li>{t.entryET} · scored {t.score}, risk checks recorded, order sent and filled</li>
      {t.open ? <li>Now · open, exit managed automatically (cap {p.CAP}% enforced)</li> : <><li>{t.exitET} · {t.exitNote}</li><li>Same minute · source trust updated</li></>}</ul></div>
  </>;
}
