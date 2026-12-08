import { withErrors } from "@/lib/api";
import { INBOX, REPORTS } from "@/lib/data";
// Never expose bodies from unknown senders.
export const GET = withErrors(() => ({ inbox: INBOX.map(({ body, reply, ...m }) => (m.check === "ok" ? { ...m, body, reply } : m)), reports_sent: REPORTS }));
