import { NotFound, withErrors } from "@/lib/api";
import { getPilot } from "@/lib/getPilot";
export const dynamic = "force-dynamic";
export const GET = withErrors(async (_r, ctx) => {
  const id = (await ctx.params).id.replace(/-(E|X|T1|OCO)$/, ""), t = (await getPilot()).trades.find((x) => x.id === id);
  if (!t) throw new NotFound(`trade ${id} not found`);
  return t;
});
