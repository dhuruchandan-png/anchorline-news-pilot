import { NextRequest, NextResponse } from "next/server";
import { GMAIL_SCOPES, stateFor } from "@/lib/email/gmailApi";

export const dynamic = "force-dynamic";
const origin = (r: NextRequest) => process.env.NEXT_PUBLIC_APP_URL ?? r.nextUrl.origin;

/** One-time owner step: sign in as the pilot mailbox and grant Gmail access. Guarded by ADMIN_SECRET. */
export function GET(r: NextRequest) {
  if (!process.env.ADMIN_SECRET || r.nextUrl.searchParams.get("key") !== process.env.ADMIN_SECRET) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) return NextResponse.json({ error: "GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET are not set" }, { status: 400 });
  const nonce = crypto.randomUUID();
  const u = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  u.search = new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID, redirect_uri: `${origin(r)}/api/google/callback`, response_type: "code", scope: GMAIL_SCOPES.join(" "), access_type: "offline", prompt: "consent", state: `${nonce}.${stateFor(nonce)}` }).toString();
  return NextResponse.redirect(u);
}
