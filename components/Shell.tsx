"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { formatInTimeZone } from "date-fns-tz";
import useSWR from "swr";
import type { Pilot } from "@/lib/pilot";
import { TradeDetail } from "./TradeDetail";
import { useSpotlight } from "./Pipeline";

type Ui = { openTrade: (id: string) => void; modal: (node: ReactNode) => void; goTab: (t: string) => void; tab: string; setTab: (t: string) => void };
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
  const { data, error } = useSWR<Pilot>("/api/pilot", (u: string) => fetch(u).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); }), { fallbackData: initial, refreshInterval: 30000, revalidateOnFocus: true });
  const pilot: Pilot = error && data ? { ...data, delayed: true } : data ?? initial;
  const path = usePathname(); const now = useClock(); useSpotlight();
  const [theme, setTheme] = useState<"light" | "dark">("dark");
  const [tradeId, setTradeId] = useState<string | null>(null);
  const [modalNode, setModal] = useState<ReactNode>(null);
  const [tab, setTabState] = useState("ov");
  useEffect(() => { setTheme((document.documentElement.dataset.theme as "light" | "dark") || "dark"); const q = new URLSearchParams(location.search).get("tab"); if (q) setTabState(q); }, []);
  const setTab = useCallback((t: string) => { setTabState(t); history.replaceState(null, "", t === "ov" ? location.pathname : `?tab=${t}`); }, []);
  const toggle = () => { const n = theme === "dark" ? "light" : "dark"; setTheme(n); document.documentElement.dataset.theme = n; try { localStorage.setItem("anc-theme", n); } catch (e) { console.warn("theme not saved", e); } };
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") { setTradeId(null); setModal(null); } }; addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, []);
  const t = tradeId ? pilot.trades.find((x) => x.id === tradeId) : null;
  const ms = now ? marketState(now) : null;
  const ist = now ? formatInTimeZone(now, "Asia/Kolkata", "EEE d MMM · HH:mm") + " IST · " + formatInTimeZone(now, "America/New_York", "HH:mm") + " ET" : "";
  const ui: Ui = { openTrade: setTradeId, modal: setModal, goTab: setTab, tab, setTab };
  return (
    <PCtx.Provider value={pilot}><Ctx.Provider value={ui}>
      <a className="skip" href="#main">Skip to content</a>
      <div className="top"><div className="top-in">
        <Link href="/" className="brand" style={{ textDecoration: "none", color: "inherit" }}>
          <svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true"><circle cx={12} cy={5} r={2.2} /><path d="M12 7.2V21M7 11h10M4.5 14.5c0 3.6 3.4 6.5 7.5 6.5s7.5-2.9 7.5-6.5" /></svg>Anchorline pilot</Link>
        <div className="status" data-testid="status">
          <span className="pill"><span className="dot" style={ms && !ms.open ? { background: "var(--muted)", boxShadow: "none" } : undefined} />{ms ? (ms.open ? <>Market open · closes in <b className="num">{Math.floor(ms.left / 60)}h {String(ms.left % 60).padStart(2, "0")}m</b></> : "Market closed") : "Loading clock…"}</span>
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
      <div className={`scrim ${t ? "on" : ""}`} onClick={() => setTradeId(null)} />
      <aside className={`drawer ${t ? "on" : ""}`} aria-hidden={!t} aria-label="Trade details" role="dialog">
        {t && <div className="in"><div className="spread"><div className="mono muted">{t.id}</div><div className="row"><Link className="linkbtn small" href={`/trades/${t.id}`}>Permalink</Link><button className="x" onClick={() => setTradeId(null)} aria-label="Close">Close ✕</button></div></div><TradeDetail t={t} p={pilot} /></div>}
      </aside>
      {modalNode && <div className="modal" role="dialog" aria-modal="true" onClick={(e) => { if (e.target === e.currentTarget) setModal(null); }}><div className="box">{modalNode}<div style={{ textAlign: "right", marginTop: 12 }}><button className="x" onClick={() => setModal(null)}>Close</button></div></div></div>}
    </Ctx.Provider></PCtx.Provider>
  );
}
