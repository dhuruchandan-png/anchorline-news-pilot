import { withErrors } from "@/lib/api";
import { getPilot } from "@/lib/getPilot";
export const dynamic = "force-dynamic";
export const GET = withErrors(async () => { const p = await getPilot(); return { sources: p.sources.map((s) => ({ ...s, muted: s.trust < 0.35 })), updates: p.learn }; });
