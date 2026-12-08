import { withErrors } from "@/lib/api";
import { LEARN, SOURCES } from "@/lib/data";
import { trust } from "@/lib/engine/learning";
export const GET = withErrors(() => ({ sources: SOURCES.map(({ tr, ...s }) => ({ ...s, trust: trust(tr), muted: trust(tr) < 0.35 })), updates: LEARN.map((u) => ({ trade: u.t.id, source: u.S.k, before: u.before, after: u.after })) }));
