import { withErrors } from "@/lib/api";
import { getPilot } from "@/lib/getPilot";
import { derive } from "@/lib/pilot";
export const dynamic = "force-dynamic";
export const GET = withErrors(async () => { const p = await getPilot(), d = derive(p); return { equity: p.EQUITY, return_pct: (p.EQUITY / p.START - 1) * 100, completed: d.closed.length, open: d.openT.length, target: 20 }; });
