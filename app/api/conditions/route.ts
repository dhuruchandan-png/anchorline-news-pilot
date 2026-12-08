import { withErrors } from "@/lib/api";
import { CONDS, CONSTITUTION_CHIPS, VERSIONS } from "@/lib/data";
export const GET = withErrors(() => ({ version: 2, conditions: CONDS, history: VERSIONS, constitution: CONSTITUTION_CHIPS }));
