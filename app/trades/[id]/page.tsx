import { notFound } from "next/navigation";
import Link from "next/link";
import { TradeDetail } from "@/components/TradeDetail";
import { getPilot } from "@/lib/getPilot";
import { findTrade } from "@/lib/pilot";
import { findUnfilled, unfilledNote } from "@/lib/unfilled";
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  // Any Alpaca client_order_id resolves here: ours (-E, -X), the random ids of the stop and target legs, and orders that never filled.
  const key = (await params).id, p = await getPilot();
  const t = findTrade(p.trades, key);
  if (!t) {
    const u = await findUnfilled(key).catch((e) => { console.error("unfilled lookup failed", key, e); return null; });
    if (!u) notFound();
    return <section style={{ maxWidth: 760 }}><div className="spread"><div className="mono muted">{u.id}</div><Link href="/karthik?tab=tr" className="linkbtn small">← All trades</Link></div>
      <div className="callout" data-testid="unfilled"><b>{u.symbol} · not a position ({u.status}).</b> {unfilledNote(u)}</div>
      <p>{u.qty} shares of {u.company || u.symbol} at a limit of ${u.limit.toFixed(2)}, with a stop at ${u.stop.toFixed(2)} and a target at ${u.target.toFixed(2)} had the order filled.</p>
      {u.reason && <p>{u.reason}</p>}{u.url && <p><a href={u.url} target="_blank" rel="noreferrer">{u.headline ?? u.url}</a></p>}</section>;
  }
  return <section style={{ maxWidth: 760 }}><div className="spread"><div className="mono muted">{t.id}</div><Link href="/karthik?tab=tr" className="linkbtn small">← All trades</Link></div><TradeDetail t={t} p={p} /></section>;
}
