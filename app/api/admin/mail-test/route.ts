// ONE-OFF (2026-12-15): prove the Gmail send path by mailing the connected account itself. Remove after use.
import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { connected } from "@/lib/email/gmailApi";
import { sendMail } from "@/lib/email/send";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET, given = req.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!secret || given !== secret) return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  try {
    const db = sql(), me = await connected(db);
    if (!me) return NextResponse.json({ ok: false, error: "Gmail is not connected" }, { status: 409 });
    return NextResponse.json({ ok: true, ...(await sendMail(db, { kind: "test", to: me, subject: "Anchorline pilot: mailer test", text: "This is a one-off test that the pilot can send mail. Nothing to do." })) });
  } catch (e) { console.error("mail-test failed", e); return NextResponse.json({ ok: false, error: String(e).slice(0, 200) }, { status: 500 }); }
}
