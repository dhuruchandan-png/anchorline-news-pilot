const NUM = /\d[\d,]*(?:\.\d+)?/g;
const parse = (s: string) => parseFloat(s.replace(/,/g, ""));
/** Every number in `text` must equal a number in `facts` (allows commas, $, %, rounding to 1 decimal). */
export function numbersOk(text: string, facts: string): boolean {
  const allowed = (facts.match(NUM) ?? []).map(parse);
  return (text.match(NUM) ?? []).map(parse).every((n) => allowed.some((a) => Math.abs(a - n) < 1e-9 || Math.abs(Math.round(a * 10) / 10 - n) < 1e-9));
}
