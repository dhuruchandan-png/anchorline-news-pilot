import { withErrors } from "@/lib/api";
import { getPilot } from "@/lib/getPilot";
export const dynamic = "force-dynamic";
export const GET = withErrors(async () => { const p = await getPilot(); return { per_day: p.cost, budget_per_day_usd: p.budget.perDay, jobs: p.jobs }; });
