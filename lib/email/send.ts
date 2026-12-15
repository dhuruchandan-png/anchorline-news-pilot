import nodemailer from "nodemailer";
import { CONSTITUTION } from "../constitution";
import type { Db } from "../pipeline/common";
import { connected, oauthConfigured, sendViaApi } from "./gmailApi";

/** Outbox first, then send. No Gmail keys = stored as `unsent` and shown on the dashboard. A failed send is retried once; it never stops trading. */
export async function sendMail(db: Db, m: { kind: string; to: string; subject: string; text: string; reportDate?: string; inReplyTo?: string }) {
  const ins = await db`insert into emails_out(kind, to_addr, subject, text_body, in_reply_to, report_date, status) values (${m.kind}, ${m.to}, ${m.subject}, ${m.text}, ${m.inReplyTo ?? null}, ${m.reportDate ?? null}, 'queued') on conflict do nothing returning id`;
  if (!ins.length) return { id: null, status: "already_exists" as const }; // one report per date, enforced by the unique index
  const id = ins[0].id as string, oauth = oauthConfigured() && (await connected(db)), user = process.env.GMAIL_USER, pass = process.env.GMAIL_APP_PASSWORD;
  if (!oauth && (!user || !pass)) { await db`update emails_out set status='unsent', error='Gmail credentials are not set' where id=${id}`; return { id, status: "unsent" as const }; }
  const tx = oauth ? null : nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user, pass } });
  for (let i = 0; i < 2; i++) {
    try {
      const r = tx ? await tx.sendMail({ from: user, headers: { "Auto-Submitted": "auto-generated" }, to: m.to, subject: m.subject, text: m.text, ...(m.inReplyTo ? { inReplyTo: m.inReplyTo, references: m.inReplyTo } : {}) }) : await sendViaApi(db, m);
      await db`update emails_out set status='sent', sent_at=now(), message_id=${r.messageId}, error=null where id=${id}`; return { id, status: "sent" as const };
    } catch (e) { console.error("smtp send failed", i + 1, e); await db`update emails_out set status='failed', error=${String(e).slice(0, 300)} where id=${id}`; }
  }
  return { id, status: "failed" as const };
}
/** The report always goes to squad_1; extra recipients come from conditions. */
export const reportRecipients = (extra: string[] = []) => [...new Set([CONSTITUTION.reportAlwaysTo, ...extra])].join(", ");
