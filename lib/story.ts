import { NOT_ABOUT_A_STOCK, NOT_SPECIFIC_OR_MATERIAL, PASSED_RISK, REACHED_THRESHOLD, derive, type Pilot, type Trade } from "./pilot";
import { pct, sgnUsd, usd } from "./fmt";

/** Everything a slide says in words is computed here from the same Pilot object the charts draw, so a title can never disagree with its chart. */
export const PILOT_DAYS: [string, string][] = [["2026-12-14", "Mon 14"], ["2026-12-15", "Tue 15"], ["2026-12-16", "Wed 16"], ["2026-12-17", "Thu 17"], ["2026-12-18", "Fri 18"]];
export const MACRO: Record<string, string> = { "2026-12-15": "PPI 08:30 ET", "2026-12-17": "Import prices 08:30 ET" };

export function returns(p: Pilot) {
  const ret = (p.EQUITY / p.START - 1) * 100, spyRet = ((p.spy[p.spy.length - 1] ?? p.START) / p.START - 1) * 100;
  return { ret, spyRet, diff: ret - spyRet };
}

/** Trades opened per pilot day, split into finished and still open. */
// "Mon 14 Dec 09:35 ET" becomes "Mon 14": the text live and demo trades both carry (demo entryTs is a sort key, not a time).
export function perDay(p: Pilot) {
  return PILOT_DAYS.map(([d, label]) => { const t = p.trades.filter((x) => x.entryET.split(" ").slice(0, 2).join(" ") === label); return { d, label, macro: MACRO[d], done: t.filter((x) => !x.open).length, open: t.filter((x) => x.open).length }; });
}

/** The headlines that reached funnel stage i (0 = all read … 5 = filled), newest first, from the stored verdicts. */
export function stageNews(p: Pilot, i: number) {
  return p.news.filter((n) => { const c = n[4].split(" · ")[0]; return i === 0 ? true : i === 1 ? !NOT_ABOUT_A_STOCK.includes(c) : i === 2 ? !NOT_SPECIFIC_OR_MATERIAL.includes(c) : i === 3 ? REACHED_THRESHOLD.includes(c) : PASSED_RISK.includes(c); });
}

export const positionPct = (t: Trade, equity: number) => ((t.cur * t.qty) / equity) * 100;

export function titles(p: Pilot) {
  const { ret, spyRet, diff } = returns(p), { closed, openT, wins, realised } = derive(p), f = p.funnel, queued = p.news.filter((n) => n[3] === "queued").length, read = f[0]?.[1] ?? 0, material = f[2]?.[1] ?? 0, above = f[3]?.[1] ?? 0;
  const maxW = Math.max(0, ...openT.map((t) => positionPct(t, p.EQUITY))), cashPct = (p.CASH / p.EQUITY) * 100, tot = p.cost.reduce((a, c) => a + c.news + c.reason + c.email, 0);
  const moved = p.eq.length > 1;
  return {
    stand: p.trades.length ? `${closed.length} of 20 trades completed and ${openT.length} open: the portfolio is ${pct(ret, 2)}, the S&P 500 ${pct(spyRet, 2)}`
      : read ? `No trade yet: ${read.toLocaleString("en-US")} headlines read, ${material} specific and material, ${queued ? `${queued} queued for the open` : `${above} above the score threshold`}` : "The pilot is set up and waiting for its first headline and its first trade",
    perf: moved ? `${diff >= 0 ? "Ahead of" : "Behind"} the S&P 500 by ${Math.abs(diff).toFixed(2)} points: portfolio ${pct(ret, 2)}, S&P 500 ${pct(spyRet, 2)}` : "The equity line starts one minute after the US open, at 20:00 IST",
    funnel: read ? `Of ${read.toLocaleString("en-US")} headlines read, ${material} were specific and material, and ${f[5]?.[1] ?? 0} became trades` : "Every headline passes through six checks before any money moves",
    pace: p.pace.state === "notstarted" ? "Twenty completed trades needs about four a day" : `${closed.length} of 20 trades completed: ${p.pace.state === "behind" ? "behind" : "on"} pace, ${p.pace.expected} expected by Friday`,
    risk: openT.length ? `The largest position is ${maxW.toFixed(1)}% of the portfolio, inside the ${p.CAP}% cap, and ${cashPct.toFixed(0)}% is cash` : `No position is open: ${cashPct.toFixed(0)}% cash, so nothing can break the ${p.CAP}% cap`,
    trades: closed.length ? `${wins} of ${closed.length} finished trades beat the S&P 500, ${sgnUsd(realised)} realised` : p.trades.length ? `${openT.length} trades are open; each is sold within three trading days` : "No trade yet. Each one will appear here with its written reason and news link",
    why: p.why.length ? `Most skipped items share one reason: ${[...p.why].sort((a, b) => b[1] - a[1])[0][0].toLowerCase()}` : "Every headline gets exactly one verdict and a reason code",
    trust: p.learn.length ? `Source trust has moved ${p.learn.length} time${p.learn.length > 1 ? "s" : ""}, each time a trade closed` : "Trust in each source only changes when a trade closes",
    sources: `${p.sources.length} sources are followed; each starts from a stated prior`,
    rules: `Rules v${p.conditionsVersion} are in force: at most ${p.CAP}% per stock, sold within three trading days`,
    mail: p.reports.length ? `${p.reports.length} evening report${p.reports.length > 1 ? "s" : ""} sent; ${p.inbox.length} email${p.inbox.length === 1 ? "" : "s"} received` : "Reports go out at 19:30 IST every day, quiet days included",
    cost: `Running the system has cost ${usd(tot, 2)} so far, ${usd(p.budget.todayUsd, 2)} today`,
    health: p.breaches ? `${p.breaches} independent check${p.breaches > 1 ? "s are" : " is"} failing` : "An independent auditor reads Alpaca every 10 minutes: all checks pass",
    ownerMoney: p.trades.length || moved ? `$${Math.round(p.EQUITY).toLocaleString("en-US")}: ${ret >= 0 ? "up" : "down"} ${Math.abs(ret).toFixed(2)}% since the start, the S&P 500 ${pct(spyRet, 2)}` : "$100,000 of pretend money, waiting for the first trade",
    ownerScore: `${closed.length} of the 20 trades needed are complete${closed.length ? `; ${wins} beat the market` : ""}`,
    ownerSpread: p.CAP ? `No company can hold more than ${p.CAP}% of the money, so one bad call cannot sink the pilot` : "",
  };
}
