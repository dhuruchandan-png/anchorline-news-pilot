"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { formatInTimeZone } from "date-fns-tz";
import useSWR from "swr";
import type { Pilot } from "@/lib/pilot";
import { TradeDetail } from "./TradeDetail";

type Ui = { openTrade: (id: string) => void; modal: (node: ReactNode) => void; goTab: (t: string) => void; tab: string; setTab: (t: string) => void; newsWhy: string; setNewsWhy: (w: string) => void; goNews: (w: string) => void };
const TAB_KEYS = ["ov", "tr", "nw", "src", "rules", "cost"];
type Toast = { id: number; text: string; trade?: string };
const Ctx = createContext<Ui>(null!);
export const useUi = () => useContext(Ctx);
const PCtx = createContext<Pilot>(null!);
export const usePilot = () => useContext(PCtx);

const DEMO = process.env.NEXT_PUBLIC_DEMO !== "0"; // demo clock only; data mode comes from the server
const VIEWS: [string, string, string][] = [["/karthik", "Karthik", "karthik"], ["/family/family-07", "Family 07", "family"], ["/owner", "Mr Anand", "owner"], ["/how", "How it works", "how"]];

function useClock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => { const t0 = Date.now(); const base = Date.parse("2026-12-16T18:11:00Z"); const tick = () => setNow(DEMO ? new Date(base + Date.now() - t0) : new Date()); tick(); const id = setInterval(tick, 1000); return () => clearInterval(id); }, []);
  return now;
}
function marketState(now: Date) {
  const et = formatInTimeZone(now, "America/New_York", "i HH mm"); const [dow, h, m] = et.split(" ").map(Number);
  const mins = h * 60 + m, open = dow <= 5 && mins >= 570 && mins < 960;
  return { open, left: open ? 960 - mins : 0 };
}
function pilotDay(now: Date) {
  const d = formatInTimeZone(now, "America/New_York", "yyyy-MM-dd");
  if (d < "2026-12-14") return "Pilot starts Mon 14 Dec · paper";
  if (d > "2026-12-18") return "Pilot complete · paper";
  return `Day ${Number(d.slice(8)) - 13} of 5 · paper`;
}

export function Shell({ children, initial }: { children: ReactNode; initial: Pilot }) {
  const { data, error, mutate, isValidating } = useSWR<Pilot>("/api/pilot", (u: string) => fetch(u).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); }), { fallbackData: initial, refreshInterval: 30000, revalidateOnFocus: true, onSuccess: () => setStamp(Date.now()) });
  const [stamp, setStamp] = useState(0); useEffect(() => setStamp(Date.now()), []); // the page itself was just rendered from fresh data
  const pilot: Pilot = error && data ? { ...data, delayed: true } : data ?? initial;
  const path = usePathname(); const now = useClock();
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [tradeId, setTradeId] = useState<string | null>(null);
  const [modalNode, setModal] = useState<ReactNode>(null);
  const [tab, setTabState] = useState("ov"); const [newsWhy, setNewsWhy] = useState(""); const [toasts, setToasts] = useState<Toast[]>([]);
  useEffect(() => { setTheme((document.documentElement.dataset.theme as "light" | "dark") || "light"); const q = new URLSearchParams(location.search).get("tab"); if (q) setTabState(q); }, []);
  const goDeck = useCallback((t: string) => { dispatchEvent(new CustomEvent("deck-go", { detail: t })); }, []);
  const setTab = useCallback((t: string) => { setTabState(t); history.replaceState(null, "", t === "ov" ? location.pathname : `?tab=${t}`); }, []);
  const toggle = () => { const n = theme === "dark" ? "light" : "dark"; setTheme(n); document.documentElement.dataset.theme = n; try { localStorage.setItem("anc-theme", n); } catch (e) { console.warn("theme not saved", e); } };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setTradeId(null); setModal(null); return; }
      const el = e.target as HTMLElement | null; if (e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(el?.tagName ?? "")) return;
      if (e.key === "t") toggle(); else if (e.key === "r") void mutate(); else if (location.pathname.startsWith("/karthik") && /^[1-6]$/.test(e.key)) goDeck(TAB_KEYS[Number(e.key) - 1]);
    };
    addEventListener("keydown", k); return () => removeEventListener("keydown", k);
  });
  // A short message when a trade is bought or sold, or trading is halted, while the page is open (compared with the previous refresh).
  const seen = useRef<{ trades: Map<string, boolean>; kill: boolean } | null>(null);
  useEffect(() => {
    if (pilot.delayed) return; // a failed read shows no trades: it must not look like they were all new later
    const prev = seen.current; seen.current = { trades: new Map(pilot.trades.map((x) => [x.id, x.open])), kill: pilot.kill.active }; if (!prev) return;
    const add: Omit<Toast, "id">[] = [];
    pilot.trades.forEach((x) => { const was = prev.trades.get(x.id); if (was === undefined) add.push({ text: `Bought ${x.qty} ${x.ticker} at $${x.px.toFixed(2)}`, trade: x.id }); else if (was && !x.open) add.push({ text: `Sold ${x.ticker}: ${x.exitNote}`, trade: x.id }); });
    if (pilot.kill.active && !prev.kill) add.push({ text: `Trading halted: ${pilot.kill.types.join(", ")}` });
    if (!add.length) return; const made = add.map((a, i) => ({ ...a, id: Date.now() + i }));
    setToasts((x) => [...x, ...made]); setTimeout(() => setToasts((x) => x.filter((y) => !made.some((m) => m.id === y.id))), 12000);
  }, [pilot.trades, pilot.kill.active, pilot.kill.types, pilot.delayed]);
  useEffect(() => { const el = document.querySelector<HTMLElement>(".top"); if (!el) return; const set = () => { const h = getComputedStyle(el).position === "sticky" ? el.offsetHeight : 0; /* the top bar scrolls away on a phone */ document.documentElement.style.setProperty("--topH", h + "px"); document.documentElement.style.setProperty("--head", h + 52 + "px"); }; set(); const ro = new ResizeObserver(set); ro.observe(el); return () => ro.disconnect(); }, []);
  const t = tradeId ? pilot.trades.find((x) => x.id === tradeId) : null;
  const ms = now ? marketState(now) : null;
  const ist = now ? formatInTimeZone(now, "Asia/Kolkata", "HH:mm") + " IST · " + formatInTimeZone(now, "America/New_York", "HH:mm") + " ET" : "";
  const ui: Ui = { openTrade: setTradeId, modal: setModal, goTab: goDeck, tab, setTab, newsWhy, setNewsWhy, goNews: (w) => { setNewsWhy(w); goDeck("why"); } };
  const ago = stamp ? Math.max(0, Math.round((Date.now() - stamp) / 1000)) : null;
  return (
    <PCtx.Provider value={pilot}><Ctx.Provider value={ui}>
      <a className="skip" href="#main">Skip to content</a>
      <div className="top"><div className="top-in">
        <Link href="/" className="brand" style={{ textDecoration: "none", color: "inherit" }}>
          <svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true"><circle cx={12} cy={5} r={2.2} /><path d="M12 7.2V21M7 11h10M4.5 14.5c0 3.6 3.4 6.5 7.5 6.5s7.5-2.9 7.5-6.5" /></svg>Anchorline pilot</Link>
        <div className="status" data-testid="status">
          <span className="pill"><span className="dot" style={ms && !ms.open ? { background: "var(--muted)", boxShadow: "none" } : undefined} />{ms ? (ms.open ? <>Market open · <b className="num">{Math.floor(ms.left / 60)}h {String(ms.left % 60).padStart(2, "0")}m</b> left</> : "Market closed") : "Loading clock…"}</span>
          <button type="button" className="pill live-pill" data-testid="live-pill" onClick={() => void mutate()} title="Refresh now (r)" aria-label="Refresh now"><span className="dot" style={error ? { background: "#c0392b", boxShadow: "none" } : undefined} /><span suppressHydrationWarning>{error ? "Offline, retrying" : isValidating ? "Updating…" : ago == null ? "Live" : ago < 5 ? "Live · just now" : `Live · ${ago < 90 ? `${ago}s` : `${Math.round(ago / 60)} min`} ago`}</span></button>
          <span className="pill num" suppressHydrationWarning>{ist || "—"}</span>
          <span className="pill">{now ? pilotDay(now) : "paper"}</span>
        </div>
        <nav className="views" aria-label="Choose a view">{VIEWS.map(([href, l, k]) => <Link key={k} href={href} className={path.startsWith("/" + k) ? "on" : ""} aria-current={path.startsWith("/" + k) ? "page" : undefined}>{l}</Link>)}</nav>
        <button className="theme" onClick={toggle} aria-label="Toggle dark mode">{theme === "dark" ? "Light" : "Dark"}</button>
      </div></div>
      {pilot.mode === "demo" && <div className="banner">Demo data · <b>fictional companies</b> · example.com links · set NEXT_PUBLIC_DEMO=0 for the live view</div>}
      {pilot.delayed && <div className="banner" role="status" style={{ background: "var(--warn-bg, #fff4d6)" }}>Live data is delayed: the last read failed, so this may be out of date. Retrying every 30 seconds.</div>}
      {pilot.kill.active && <div className="banner" role="alert">Trading halted: {pilot.kill.types.join(", ")}. Existing positions are managed by the exit monitor.</div>}
      <main id="main">{children}</main>
      <div className="toasts" role="status" aria-live="polite">{toasts.map((x) => <div className="toast" key={x.id}><span>{x.text}</span>{x.trade && <button className="linkbtn small" onClick={() => { setTradeId(x.trade!); setToasts((y) => y.filter((z) => z.id !== x.id)); }}>Details</button>}<button className="x" aria-label="Dismiss" onClick={() => setToasts((y) => y.filter((z) => z.id !== x.id))}>×</button></div>)}</div>
      <div className={`scrim ${t ? "on" : ""}`} onClick={() => setTradeId(null)} />
      <aside className={`drawer ${t ? "on" : ""}`} aria-hidden={!t} aria-label="Trade details" role="dialog">
        {t && <div className="in"><div className="spread"><div className="mono muted">{t.id}</div><div className="row"><Link className="linkbtn small" href={`/trades/${t.id}`}>Permalink</Link><button className="x" onClick={() => setTradeId(null)} aria-label="Close">Close ✕</button></div></div><TradeDetail t={t} p={pilot} /></div>}
      </aside>
      {modalNode && <div className="modal" role="dialog" aria-modal="true" onClick={(e) => { if (e.target === e.currentTarget) setModal(null); }}><div className="box">{modalNode}<div style={{ textAlign: "right", marginTop: 12 }}><button className="x" onClick={() => setModal(null)}>Close</button></div></div></div>}
    </Ctx.Provider></PCtx.Provider>
  );
}
