import { withErrors } from "@/lib/api";
import { COST, JOBS } from "@/lib/data";
export const GET = withErrors(() => ({ per_day: COST, budget_per_day_usd: 5, jobs: JOBS }));
