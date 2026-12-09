import type { Db } from "../pipeline/common";
import { sendMail } from "./send";

/** Ops alerts go to OPS_EMAIL only, never to Karthik. At most one per key per hour so a failing job cannot flood the inbox. Not set = logged and shown in the job table, never silent. */
export async function opsAlert(db: Db, key: string, text: string) {
  const to = process.env.OPS_EMAIL, subject = `[Anchorline ops] ${key}`;
  if (!to) { console.warn("ops alert (OPS_EMAIL not set):", key, text.slice(0, 200)); return { status: "no_ops_email" as const }; }
  if ((await db`select 1 from emails_out where kind='ops' and subject=${subject} and created_at > now() - interval '60 minutes' limit 1`).length) return { status: "throttled" as const };
  await sendMail(db, { kind: "ops", to, subject, text: `${text}\n\nDashboard: ${process.env.NEXT_PUBLIC_APP_URL ?? "https://anchorline-news-pilot-project-81d9.vercel.app"}/karthik?tab=cost` });
  return { status: "sent" as const };
}
