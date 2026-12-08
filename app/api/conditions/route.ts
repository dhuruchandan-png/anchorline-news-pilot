import { withErrors } from "@/lib/api";
import { CONDS, CONSTITUTION_CHIPS, VERSIONS } from "@/lib/data";
import { hasDb, sql } from "@/lib/db";
export const dynamic = "force-dynamic";
export const GET = withErrors(async () => {
  if (!hasDb()) return { version: 2, conditions: CONDS, history: VERSIONS, constitution: CONSTITUTION_CHIPS, source: "demo" };
  const rows = await sql()`select version, values, diff, effective_from, applied_by, note from conditions order by version desc`;
  return { version: rows[0]?.version ?? null, current: rows[0]?.values ?? null, history: rows, constitution: CONSTITUTION_CHIPS, source: "neon" };
});
