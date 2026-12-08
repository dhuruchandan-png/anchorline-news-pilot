import { withErrors } from "@/lib/api";
import { NEWS, WHY } from "@/lib/data";
export const GET = withErrors((req) => { const v = new URL(req.url).searchParams.get("verdict"); return { items: NEWS.filter((n) => !v || n[3] === v), why_no_trade: WHY }; });
