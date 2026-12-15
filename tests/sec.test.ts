import { describe, expect, it } from "vitest";
import { itemsOf, primaryDoc, secUaHasContact } from "../lib/sources/sec";

describe("SEC 8-K helpers", () => {
  it("lists the first three distinct items of a filing", () => {
    const t = "FORM 8-K\nItem 2.02 Results of Operations and Financial Condition\nItem 9.01 Financial Statements and Exhibits\nItem 2.02 Results of Operations and Financial Condition\nItem 7.01 Regulation FD Disclosure\nItem 8.01 Other Events";
    expect(itemsOf(t)).toEqual(["Item 2.02 Results of Operations and Financial Condition", "Item 9.01 Financial Statements and Exhibits", "Item 7.01 Regulation FD Disclosure"]);
  });
  it("finds the primary document and ignores the index link", () => {
    const html = '<a href="/Archives/edgar/data/1/000-index.htm">idx</a><a href="/Archives/edgar/data/1/000/form8k.htm">doc</a><a href="/Archives/edgar/data/1/000/ex99.htm">ex</a>';
    expect(primaryDoc(html)).toBe("/Archives/edgar/data/1/000/form8k.htm");
  });
  it("returns null when the page has no document", () => expect(primaryDoc("<html></html>")).toBeNull());
});

describe("secUaHasContact", () => {
  it("needs a contact email, which SEC requires", () => {
    expect(secUaHasContact(undefined)).toBe(false);
    expect(secUaHasContact("")).toBe(false);
    expect(secUaHasContact("Independent Research Client (paper-trading study)")).toBe(false);
    expect(secUaHasContact("Research Client ops@example.org")).toBe(true);
  });
});
