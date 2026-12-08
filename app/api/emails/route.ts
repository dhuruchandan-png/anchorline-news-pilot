import { withErrors } from "@/lib/api";
import { getPilot } from "@/lib/getPilot";
export const dynamic = "force-dynamic";
// Never expose bodies from unknown senders.
export const GET = withErrors(async () => { const p = await getPilot(); return { inbox: p.inbox.map(({ body, reply, ...m }) => (m.check === "ok" ? { ...m, body, reply } : m)), reports_sent: p.reports }; });
