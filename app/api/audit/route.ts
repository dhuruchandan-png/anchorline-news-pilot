import { withErrors } from "@/lib/api";
import { getPilot } from "@/lib/getPilot";
export const dynamic = "force-dynamic";
export const GET = withErrors(async () => { const p = await getPilot(); return { breaches: p.breaches, checks: p.audit }; });
