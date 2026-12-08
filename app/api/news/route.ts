import { withErrors } from "@/lib/api";
import { getPilot } from "@/lib/getPilot";
export const dynamic = "force-dynamic";
export const GET = withErrors(async (req) => { const v = new URL(req.url).searchParams.get("verdict"), p = await getPilot(); return { items: p.news.filter((n) => !v || n[3] === v), why_no_trade: p.why }; });
