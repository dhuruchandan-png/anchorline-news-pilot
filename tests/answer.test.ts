import { describe, expect, it } from "vitest";
import { demoPilot } from "../lib/demo";
import { numbersOk } from "../lib/engine/numbers";
import { records } from "../lib/email/answer";

describe("email answer records", () => {
  const p = demoPilot(), facts = records(p, "https://x.test");
  it("states the stored totals and the dashboard link", () => {
    expect(facts).toContain(`$${p.EQUITY.toFixed(2)}`);
    expect(facts).toContain("https://x.test/karthik");
  });
  it("accepts an answer that only repeats stored numbers and rejects an invented one", () => {
    expect(numbersOk(`The portfolio is worth $${p.EQUITY.toFixed(2)}.`, facts)).toBe(true);
    expect(numbersOk("The portfolio is worth $987,654.32.", facts)).toBe(false);
  });
});
