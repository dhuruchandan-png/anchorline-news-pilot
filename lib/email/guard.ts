import type { Change } from "../conditions/apply";

/** Text of the newest message only: quoted lines (`>`), "On … wrote:" and "Original Message" blocks are history, never instructions. */
export function stripQuoted(t: string): string {
  const lines = t.replace(/\r\n?/g, "\n").split("\n"), keep: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (/^\s*>/.test(l)) continue;
    if (/^\s*On\b/i.test(l) && (/wrote:\s*$/i.test(l) || /wrote:\s*$/i.test(lines[i + 1] ?? ""))) break; // Gmail may wrap the attribution line onto two lines
    if (/^\s*-{2,}\s*(original message|forwarded message)/i.test(l) || /^\s*_{5,}\s*$/.test(l)) break;
    keep.push(l);
  }
  return keep.join("\n").trim();
}

/** Mail the system must never answer or act on: its own, no-reply and auto-generated mail, lists. Returns the reason, or null. */
export function skipReason(from: string, header: (name: string) => unknown, own = process.env.GMAIL_USER ?? process.env.GMAIL_ADDRESS ?? ""): string | null {
  const f = from.trim().toLowerCase();
  if (own && f === own.trim().toLowerCase()) return "sent from the system's own address";
  if (/(^|[^a-z0-9])(no-?reply|do-?not-?reply|mailer-daemon|postmaster)@/.test(f)) return "automated sender";
  const auto = String(header("auto-submitted") ?? "").trim().toLowerCase();
  if (auto && auto !== "no") return "Auto-Submitted mail";
  if (/^(bulk|junk|list|auto_reply)$/i.test(String(header("precedence") ?? "").trim())) return "bulk or list mail";
  if (header("list-unsubscribe") || header("list-id")) return "newsletter or list mail";
  return null;
}

type Fallback = { intent: "condition_change" | "command" | "question" | "other"; changes: Change[]; command: { action: "close_all" } | null; summary: string };
/** Used only when the AI reader is unavailable: fixed patterns for the changes an examiner is most likely to send. The reply says so. */
export function fallbackParse(text: string): Fallback {
  const changes: Change[] = [], add = (field: string, value: number | boolean, quote: string) => changes.push({ field, op: "set", value, quote: quote.trim() });
  const cap = /(?:no\s+(?:single\s+)?(?:stock|position|name)|max(?:imum)?(?:\s+per\s+(?:stock|position))?|cap(?:ped)?(?:\s+at)?|position\s+(?:size|limit)|limit\s+(?:each\s+|every\s+)?(?:stock|position)s?\s+to)[^.\n%]{0,40}?(\d+(?:\.\d+)?)\s*%/i.exec(text);
  if (cap) add("max_position_pct", Number(cap[1]), cap[0]);
  const hold = /hold(?:ing)?[^.\n]{0,30}?(\d+)\s*(?:trading\s+)?days?/i.exec(text);
  if (hold) add("max_hold_trading_days", Number(hold[1]), hold[0]);
  const pause = /\b(?:pause|stop trading|halt (?:all )?trading|freeze trading)\b/i.exec(text), resume = /\b(?:resume|unpause|restart trading|start trading again)\b/i.exec(text);
  if (pause) add("trading_paused", true, pause[0]); // when both appear, the stricter reading (pause) wins
  else if (resume) add("trading_paused", false, resume[0]);
  const closeAll = /\b(?:close\s+(?:all|everything)|sell\s+everything|liquidate\s+(?:all|everything))\b/i.test(text);
  if (closeAll) return { intent: "command", changes: [], command: { action: "close_all" }, summary: "close all positions" };
  if (changes.length) return { intent: "condition_change", changes, command: null, summary: changes.map((c) => `${c.field} ${c.value}`).join(", ") };
  return { intent: /\?/.test(text) ? "question" : "other", changes: [], command: null, summary: "" };
}
