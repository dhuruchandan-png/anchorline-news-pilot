import { assertPaper } from "../constitution";

/** One place that talks to Alpaca. Paper URL only; every non-2xx is an error with the body, never a silent empty result. */
export function alpaca(env: Record<string, string | undefined> = process.env, f: typeof fetch = fetch) {
  const base = (env.ALPACA_BASE_URL ?? "https://paper-api.alpaca.markets").replace(/\/+$/, "");
  assertPaper(base);
  if (!env.ALPACA_KEY_ID || !env.ALPACA_SECRET_KEY) throw new Error("Alpaca keys are not set");
  const data = (env.ALPACA_DATA_URL ?? "https://data.alpaca.markets").replace(/\/+$/, ""), feed = env.ALPACA_DATA_FEED ?? "iex", barsFeed = env.ALPACA_BARS_FEED ?? "sip"; // IEX volume is about 3.6% of the whole market, so liquidity must come from SIP daily bars (history older than 15 min is free)
  const headers = { "APCA-API-KEY-ID": env.ALPACA_KEY_ID, "APCA-API-SECRET-KEY": env.ALPACA_SECRET_KEY, "Content-Type": "application/json" };
  async function call<T>(root: string, path: string, init: RequestInit = {}): Promise<T> {
    // A read that fails on the network (timeout, reset) is tried once more; an order is never re-sent here (entries look the order up by its client id instead).
    const read = !init.method || init.method === "GET"; let r: Response;
    for (let i = 0; ; i++) {
      try { r = await f(root + path, { ...init, headers, signal: AbortSignal.timeout(15000) }); break; }
      catch (e) { if (!read || i >= 1) throw e; console.warn("alpaca read retry", path, String(e)); await new Promise((res) => setTimeout(res, 500)); }
    }
    if (!r.ok) throw new Error(`Alpaca ${init.method ?? "GET"} ${path} → ${r.status}: ${(await r.text()).slice(0, 300)}`);
    return (r.status === 204 ? null : await r.json()) as T;
  }
  const qs = (o: Record<string, string | number | undefined>) => "?" + Object.entries(o).filter(([, v]) => v !== undefined).map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`).join("&");
  return {
    account: () => call<{ equity: string; cash: string; long_market_value: string; multiplier: string; status: string }>(base, "/v2/account"),
    clock: () => call<{ is_open: boolean; next_open: string; next_close: string; timestamp: string }>(base, "/v2/clock"),
    calendar: (start: string, end: string) => call<{ date: string; open: string; close: string }[]>(base, "/v2/calendar" + qs({ start, end })),
    positions: () => call<{ symbol: string; qty: string; market_value: string; avg_entry_price: string; current_price: string }[]>(base, "/v2/positions"),
    assets: () => call<{ symbol: string; tradable: boolean; exchange: string; status: string }[]>(base, "/v2/assets" + qs({ status: "active", asset_class: "us_equity" })),
    orders: (status: "open" | "closed" | "all", after?: string) => call<AlpacaOrder[]>(base, "/v2/orders" + qs({ status, limit: 500, direction: "desc", after, nested: "true" })),
    order: (id: string) => call<AlpacaOrder>(base, `/v2/orders/${id}?nested=true`),
    /** After an ambiguous failure (timeout) this says whether the order exists at Alpaca. null = it does not. */
    orderByClientId: (clientId: string) => call<AlpacaOrder>(base, `/v2/orders:by_client_order_id?client_order_id=${encodeURIComponent(clientId)}`).catch((e) => { if (/→ 404/.test(String(e))) return null; throw e; }),
    /** Entry as a day-limit bracket (stop + target). Alpaca rejects a repeated client_order_id, so retries are safe. */
    bracket: (o: { symbol: string; qty: number; limit: number; stop: number; target: number; clientId: string }) => call<AlpacaOrder>(base, "/v2/orders", { method: "POST", body: JSON.stringify({ symbol: o.symbol, qty: String(o.qty), side: "buy", type: "limit", time_in_force: "day", limit_price: o.limit.toFixed(2), order_class: "bracket", take_profit: { limit_price: o.target.toFixed(2) }, stop_loss: { stop_price: o.stop.toFixed(2) }, client_order_id: o.clientId }) }),
    /** Re-placed exit legs when the bracket legs expired: OCO sell with stop and target. */
    oco: (o: { symbol: string; qty: number; stop: number; target: number; clientId: string }) => call<AlpacaOrder>(base, "/v2/orders", { method: "POST", body: JSON.stringify({ symbol: o.symbol, qty: String(o.qty), side: "sell", type: "limit", time_in_force: "gtc", order_class: "oco", take_profit: { limit_price: o.target.toFixed(2) }, stop_loss: { stop_price: o.stop.toFixed(2) }, client_order_id: o.clientId }) }),
    sellMarket: (o: { symbol: string; qty: number; clientId: string }) => call<AlpacaOrder>(base, "/v2/orders", { method: "POST", body: JSON.stringify({ symbol: o.symbol, qty: String(o.qty), side: "sell", type: "market", time_in_force: "day", client_order_id: o.clientId }) }),
    cancel: (id: string) => call<null>(base, `/v2/orders/${id}`, { method: "DELETE" }),
    snapshots: (symbols: string[]) => call<Record<string, { latestTrade?: { p: number }; prevDailyBar?: { c: number }; dailyBar?: { c: number } }>>(data, "/v2/stocks/snapshots" + qs({ symbols: symbols.join(","), feed })),
    /** Daily bars through the end of `end` (a date counts as its whole day), default yesterday UTC. SIP so volume is the whole market; an `end` of today is a 403 on the free plan (recent SIP data). */
    bars: (symbol: string, start: string, end: string = new Date(Date.now() - 864e5).toISOString().slice(0, 10)) => call<{ bars: { t?: string; o?: number; c: number; h: number; l: number; v: number }[] | null }>(data, `/v2/stocks/${symbol}/bars` + qs({ timeframe: "1Day", start, end, limit: 40, feed: barsFeed, adjustment: "split" })),
    /** Bars of any size for a date range (used by the replay); `end` must be at least 15 minutes old on the free plan. */
    history: (symbol: string, o: { timeframe: string; start: string; end: string; feed?: string }) => call<{ bars: { t: string; o: number; h: number; l: number; c: number; v: number }[] | null }>(data, `/v2/stocks/${symbol}/bars` + qs({ timeframe: o.timeframe, start: o.start, end: o.end, limit: 10000, feed: o.feed ?? barsFeed, adjustment: "split" })),
    news: (o: { start: string; end?: string; pageToken?: string }) => call<{ news: AlpacaNews[]; next_page_token: string | null }>(data, "/v1beta1/news" + qs({ start: o.start, end: o.end, limit: 50, sort: "desc", include_content: "true", page_token: o.pageToken })),
  };
}
export type AlpacaOrder = { id: string; client_order_id: string; symbol: string; side: string; qty: string; type: string; status: string; filled_qty: string; filled_avg_price: string | null; limit_price: string | null; stop_price: string | null; submitted_at: string; filled_at: string | null; legs?: AlpacaOrder[] | null };
export type AlpacaNews = { id: number; headline: string; author: string; created_at: string; summary: string; content: string; url: string; symbols: string[]; source: string };
