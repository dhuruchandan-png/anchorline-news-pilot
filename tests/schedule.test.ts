import { describe, expect, it } from "vitest";
import { dueJobs } from "../lib/schedule";

const P = { start: "2026-12-14", end: "2026-12-18" }, names = (iso: string) => dueJobs(new Date(iso), P).map((d) => d.job);
describe("schedule", () => {
  it("runs the exit monitor every minute during the session and not outside it", () => {
    expect(names("2026-12-15T15:00:00Z")).toContain("exit-monitor");   // 10:00 ET
    expect(names("2026-12-15T22:00:00Z")).not.toContain("exit-monitor"); // 17:00 ET
  });
  it("evening report any minute in the 19:30 IST window, one slot per day", () => {
    const a = dueJobs(new Date("2026-12-15T14:00:00Z"), P).find((d) => d.job === "evening-report"), b = dueJobs(new Date("2026-12-15T14:20:00Z"), P).find((d) => d.job === "evening-report");
    expect(a).toBeTruthy(); expect(a!.slot).toBe(b!.slot);
  });
  it("flattens only on the final day", () => { expect(names("2026-12-18T20:50:00Z")).toContain("flatten"); expect(names("2026-12-17T20:50:00Z")).not.toContain("flatten"); });
  it("final report on Saturday 03:00 IST, not before", () => { expect(names("2026-12-18T21:40:00Z")).toContain("final-report"); expect(names("2026-12-17T21:40:00Z")).not.toContain("final-report"); });
  it("nothing trades outside the pilot window", () => expect(names("2026-12-10T15:00:00Z")).not.toContain("exit-monitor"));
});
