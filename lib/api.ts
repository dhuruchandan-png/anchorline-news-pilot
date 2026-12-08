import { NextResponse } from "next/server";
import { ZodError } from "zod";
export class NotFound extends Error {}
/** Every route answers JSON, never an HTML error page. */
type Ctx = { params: Promise<Record<string, string>> };
export function withErrors(fn: (req: Request, ctx: Ctx) => unknown | Promise<unknown>) {
  return async (req: Request, ctx: Ctx) => {
    try { return NextResponse.json(await fn(req, ctx), { headers: { "Access-Control-Allow-Origin": "*" } }); }
    catch (e) {
      if (e instanceof ZodError) return NextResponse.json({ ok: false, error: "bad request", issues: e.issues }, { status: 400 });
      if (e instanceof NotFound) return NextResponse.json({ ok: false, error: e.message }, { status: 404 });
      const ref = Math.random().toString(36).slice(2, 8); console.error("api error", ref, e);
      return NextResponse.json({ ok: false, error: "internal error", ref }, { status: 500 });
    }
  };
}
