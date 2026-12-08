import { withErrors } from "@/lib/api";
import { trades } from "@/lib/data";
export const GET = withErrors((req) => {
  const p = new URL(req.url).searchParams, status = p.get("status"), source = p.get("source"), event = p.get("event"), q = p.get("q")?.toLowerCase();
  return trades.filter((t) => (!status || t.status === status) && (!source || t.src === source) && (!event || t.etype === event) && (!q || (t.ticker + t.company).toLowerCase().includes(q)));
});
