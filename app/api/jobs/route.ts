import { withErrors } from "@/lib/api";
import { getPilot } from "@/lib/getPilot";
export const dynamic = "force-dynamic";
export const GET = withErrors(async () => ({ jobs: (await getPilot()).jobs }));
