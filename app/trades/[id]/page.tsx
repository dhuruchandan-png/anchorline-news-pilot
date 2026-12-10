import { notFound } from "next/navigation";
import Link from "next/link";
import { TradeDetail } from "@/components/TradeDetail";
import { getPilot } from "@/lib/getPilot";
import { tradeIdOf } from "@/lib/pilot";
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  // Alpaca client_order_ids end in -E / -X / -T1 / -OCO; strip so they resolve here too.
  const id = tradeIdOf((await params).id), p = await getPilot();
  const t = p.trades.find((x) => x.id === id);
  if (!t) notFound();
  return <section style={{ maxWidth: 760 }}><div className="spread"><div className="mono muted">{t.id}</div><Link href="/karthik?tab=tr" className="linkbtn small">← All trades</Link></div><TradeDetail t={t} p={p} /></section>;
}
