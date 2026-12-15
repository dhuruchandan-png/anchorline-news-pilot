// ONE-OFF (2026-12-15): put back to unread the mail the first live poll marked read. Remove after use.
import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { markUnreadByMessageId } from "@/lib/email/gmailApi";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET, given = req.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!secret || given !== secret) return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  try {
    const db = sql(), rows = await db`select message_id from emails_in where sender_status = 'other'`;
    return NextResponse.json({ ok: true, ...(await markUnreadByMessageId(db, rows.map((r) => String(r.message_id)))) });
  } catch (e) { console.error("restore-unread failed", e); return NextResponse.json({ ok: false, error: String(e).slice(0, 200) }, { status: 500 }); }
}
