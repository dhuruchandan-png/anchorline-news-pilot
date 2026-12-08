import { NextResponse } from "next/server";
/** Unknown API paths answer JSON, never the HTML 404 page. */
const nf = (req: Request) => NextResponse.json({ ok: false, error: `no such endpoint: ${new URL(req.url).pathname}` }, { status: 404, headers: { "Access-Control-Allow-Origin": "*" } });
export const GET = nf, POST = nf, PUT = nf, DELETE = nf;
