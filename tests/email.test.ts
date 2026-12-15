import { describe, expect, it } from "vitest";
import { senderStatus } from "../lib/email/inbound";
import { reportRecipients } from "../lib/email/send";

const A = "squad_1@pg27.mesaschool.co";
describe("sender check", () => {
  it("verified needs the right From and a DMARC pass, or a DKIM pass for the sender's domain", () => { expect(senderStatus(A, "mx.google.com; dkim=pass header.i=@pg27.mesaschool.co", A)).toBe("verified"); expect(senderStatus(A.toUpperCase(), "mx.google.com; dmarc=pass header.from=pg27.mesaschool.co", A)).toBe("verified"); });
  it("a matching From without a pass is only unverified (tighten-only)", () => expect(senderStatus(A, "dkim=fail", A)).toBe("from_matches_unverified"));
  it("any other address is other, even with a pass", () => expect(senderStatus("evil@x.test", "mx.google.com; dkim=pass header.i=@pg27.mesaschool.co", A)).toBe("other"));
});
describe("report recipients", () => {
  it("squad_1 always stays on the list, extras are added once", () => { expect(reportRecipients([])).toBe(A); expect(reportRecipients(["a@x.test", A])).toBe(`${A}, a@x.test`); });
});
