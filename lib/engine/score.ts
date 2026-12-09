export type Freshness = 1 | 0.8 | 0.5 | 0;
/** hoursBeforeClose: hours between publication and the previous session close (negative = after close). */
export function freshness(hoursBeforeClose: number): Freshness {
  if (hoursBeforeClose <= 0) return 1;
  if (hoursBeforeClose <= 24) return 0.8;
  if (hoursBeforeClose <= 72) return 0.5;
  return 0;
}
export function score(i: { materiality: number; confidence: number; trust: number; freshness: number }) {
  return Math.min(1, (i.materiality / 5) * i.confidence * (i.trust / 0.5) * i.freshness);
}
export const MUTE_BELOW = 0.35;
export const isMuted = (trust: number) => trust < MUTE_BELOW;

/** Behind pace: completed+open can't reach the target at 4 trades per remaining entry session. */
export function behindPace(a: { completed: number; open: number; target: number; remainingSessions: number }) {
  const expected = a.completed + a.open;
  return expected < a.target && a.target - expected > 4 * a.remainingSessions;
}
export function threshold(c: { score_threshold: number; score_floor_when_behind: number }, behind: boolean) {
  return behind ? c.score_floor_when_behind : c.score_threshold;
}

/** Muted source: a trade needs an item from a different source with trust >= minTrust about the same ticker within 24 h. Returns the ids of those items. */
export function pickCorroborators(rows: { id: string; source_key: string }[], ownKey: string, trust: (key: string) => number, minTrust: number): string[] {
  return rows.filter((r) => r.source_key !== ownKey && trust(r.source_key) >= minTrust).map((r) => r.id);
}
