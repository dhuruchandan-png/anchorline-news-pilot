import { withErrors } from "@/lib/api";
import { getPilot } from "@/lib/getPilot";
export const dynamic = "force-dynamic";
export const GET = withErrors(async (req) => {
  const q0 = new URL(req.url).searchParams, status = q0.get("status"), source = q0.get("source"), event = q0.get("event"), q = q0.get("q")?.toLowerCase();
  return (await getPilot()).trades.filter((t) => (!status || t.status === status) && (!source || t.src === source) && (!event || t.etype === event) && (!q || (t.ticker + t.company).toLowerCase().includes(q)));
});
