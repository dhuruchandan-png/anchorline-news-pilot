import { withErrors } from "@/lib/api";
import { EQUITY, START, closed, openT } from "@/lib/data";
export const GET = withErrors(() => ({ equity: EQUITY, return_pct: (EQUITY / START - 1) * 100, completed: closed.length, open: openT.length, target: 20 }));
