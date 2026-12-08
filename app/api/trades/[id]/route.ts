import { NotFound, withErrors } from "@/lib/api";
import { trades } from "@/lib/data";
export const GET = withErrors(async (_r, ctx) => {
  const id = (await ctx.params).id.replace(/-(E|X|T1|OCO)$/, ""), t = trades.find((x) => x.id === id);
  if (!t) throw new NotFound(`trade ${id} not found`);
  return t;
});
