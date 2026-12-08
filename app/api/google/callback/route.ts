import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { stateFor } from "@/lib/email/gmailApi";

export const dynamic = "force-dynamic";

export async function GET(r: NextRequest) {
  const p = r.nextUrl.searchParams, [nonce, sig] = (p.get("state") ?? "").split(".");
  if (!nonce || sig !== stateFor(nonce)) return NextResponse.json({ error: "bad state" }, { status: 403 });
  const code = p.get("code");
  if (!code) return NextResponse.json({ error: p.get("error") ?? "no code" }, { status: 400 });
  const redirect = `${process.env.NEXT_PUBLIC_APP_URL ?? r.nextUrl.origin}/api/google/callback`;
  const res = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ code, client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!, redirect_uri: redirect, grant_type: "authorization_code" }) });
  const t = await res.json() as { refresh_token?: string; id_token?: string; error?: string; error_description?: string };
  if (!res.ok || !t.refresh_token) { console.error("google code exchange failed", t.error, t.error_description); return NextResponse.json({ error: t.error ?? "no refresh token", hint: "revoke the app at myaccount.google.com/permissions and retry" }, { status: 400 }); }
  const email = String(JSON.parse(Buffer.from(String(t.id_token).split(".")[1], "base64url").toString()).email ?? "");
  if (!email) return NextResponse.json({ error: "no email in id_token" }, { status: 400 });
  await sql()`insert into oauth_tokens(provider, account, refresh_token) values ('google', ${email}, ${t.refresh_token}) on conflict (provider) do update set account=excluded.account, refresh_token=excluded.refresh_token, updated_at=now()`;
  return new NextResponse(`Gmail connected as ${email}. You can close this tab.`, { headers: { "Content-Type": "text/plain" } });
}
