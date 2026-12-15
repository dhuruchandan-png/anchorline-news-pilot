import nodemailer from "nodemailer";
import { createHmac } from "node:crypto";
import { simpleParser } from "mailparser";
import { pool, type Db } from "../pipeline/common";
import { CONSTITUTION } from "../constitution";

export const GMAIL_SCOPES = ["openid", "email", "https://www.googleapis.com/auth/gmail.send", "https://www.googleapis.com/auth/gmail.modify"];
const API = "https://gmail.googleapis.com/gmail/v1/users/me";
export const stateFor = (nonce: string) => createHmac("sha256", process.env.ADMIN_SECRET ?? "").update(nonce).digest("hex");
export const oauthConfigured = () => !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

/** The refresh token lives in Neon (written by /api/google/callback), so no secret is pasted around. */
export async function connected(db: Db) { const r = await db`select account from oauth_tokens where provider='google'`; return r.length ? String(r[0].account) : null; }

let cached: { token: string; account: string; exp: number } | null = null; // access tokens last an hour; refreshing on every call made one poll cost three round trips per message
async function accessToken(db: Db): Promise<{ token: string; account: string }> {
  if (cached && cached.exp > Date.now() + 120000) return cached;
  const r = await db`select account, refresh_token from oauth_tokens where provider='google'`;
  if (!r.length) throw new Error("Gmail is not connected: open /api/google/connect?key=ADMIN_SECRET once");
  const res = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!, refresh_token: String(r[0].refresh_token), grant_type: "refresh_token" }), signal: AbortSignal.timeout(15000) });
  const j = await res.json() as { access_token?: string; error?: string; error_description?: string };
  if (!res.ok || !j.access_token) throw new Error(`Google token refresh failed: ${j.error ?? res.status} ${j.error_description ?? ""}`.trim()); // invalid_grant = token revoked or expired (7 days while the app is in Testing)
  cached = { token: j.access_token, account: String(r[0].account), exp: Date.now() + 50 * 60000 };
  return cached;
}

async function gmail(db: Db, path: string, init: RequestInit = {}) {
  const { token } = await accessToken(db);
  const res = await fetch(`${API}${path}`, { ...init, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`Gmail API ${path.split("?")[0]} ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json() as Promise<{ messages?: { id: string }[]; raw: string }>;
}

export async function sendViaApi(db: Db, m: { to: string; subject: string; text: string; inReplyTo?: string }) {
  const { account } = await accessToken(db);
  const raw = (await nodemailer.createTransport({ streamTransport: true, buffer: true }).sendMail({ from: account, headers: { "Auto-Submitted": "auto-generated" }, to: m.to, subject: m.subject, text: m.text, ...(m.inReplyTo ? { inReplyTo: m.inReplyTo, references: m.inReplyTo } : {}) })) as unknown as { message: Buffer; messageId: string };
  await gmail(db, "/messages/send", { method: "POST", body: JSON.stringify({ raw: raw.message.toString("base64url") }) });
  return { messageId: raw.messageId };
}

/** Unread inbox mail, parsed; each is marked read only after the caller has handled it. */
export async function fetchUnread(db: Db) {
  const list = await gmail(db, "/messages?q=" + encodeURIComponent(`in:inbox is:unread from:${process.env.AUTHORIZED_SENDER ?? CONSTITUTION.reportAlwaysTo}`) /* only the authorised sender: the connected mailbox may also hold personal mail, which must never be read or marked read */ + "&maxResults=10");
  const out: { id: string; mail: Awaited<ReturnType<typeof simpleParser>> }[] = [];
  for (const m of (list.messages ?? [])) {
    const g = await gmail(db, `/messages/${m.id}?format=raw`);
    out.push({ id: m.id, mail: await simpleParser(Buffer.from(g.raw, "base64url")) });
  }
  return out;
}
/** ONE-OFF: look each message up by its Message-ID and put the UNREAD label back. Idempotent. Remove after use. */
export async function markUnreadByMessageId(db: Db, mids: string[]) {
  let done = 0, missing = 0;
  await pool(mids, 6, async (mid) => {
    const id = mid.startsWith("gmail-") ? mid.slice(6) : (await gmail(db, "/messages?maxResults=1&q=" + encodeURIComponent(`rfc822msgid:${mid.replace(/^<|>$/g, "")}`))).messages?.[0]?.id;
    if (!id) { missing++; return; }
    await gmail(db, `/messages/${id}/modify`, { method: "POST", body: JSON.stringify({ addLabelIds: ["UNREAD"] }) }); done++;
  });
  return { total: mids.length, done, missing };
}
export const markRead = (db: Db, id: string) => gmail(db, `/messages/${id}/modify`, { method: "POST", body: JSON.stringify({ removeLabelIds: ["UNREAD"] }) });
