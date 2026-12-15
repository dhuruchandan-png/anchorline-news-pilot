"use client";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { formatInTimeZone } from "date-fns-tz";
import { usePilot, useUi } from "./Shell";

export type Slide = { id: string; chapter?: string; kicker: string; title: ReactNode; sub?: ReactNode; main: ReactNode; side?: ReactNode; wide?: boolean; source?: string };
export type Chapter = { id: string; label: string; count?: number };

export const Guide = ({ title = "How to read this", children }: { title?: string; children: ReactNode }) => <div className="guide"><h4>{title}</h4>{children}</div>;
export const Empty = ({ title, children }: { title: string; children?: ReactNode }) => <div className="empty"><div><b>{title}</b>{children}</div></div>;

const typing = (e: KeyboardEvent) => e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement | null)?.tagName ?? "");

/** A vertical deck: every slide states its conclusion as a title, shows one chart and says how to read it.
 *  ← → move between slides, `o` shows all slides, `f` presents full screen, and print gives one slide per page. */
export function Deck({ slides, chapters }: { slides: Slide[]; chapters?: Chapter[] }) {
  const { tab, setTab, modal } = useUi(), p = usePilot();
  const [active, setActive] = useState(0), [pct, setPct] = useState(0);
  const refs = useRef<(HTMLElement | null)[]>([]), ready = useRef(false);
  const n = slides.length, chap = useRef<(string | undefined)[]>([]); chap.current = slides.map((x) => x.chapter);

  // Quick key presses during a smooth scroll must add up, so the slide being scrolled to is remembered until the scroll has settled.
  const aim = useRef<number | null>(null), aimT = useRef<ReturnType<typeof setTimeout>>(undefined);
  const goIdx = useCallback((i: number, smooth = true) => {
    const k = Math.max(0, Math.min(n - 1, i)); aim.current = k; clearTimeout(aimT.current); aimT.current = setTimeout(() => { aim.current = null; }, 900);
    refs.current[k]?.scrollIntoView({ behavior: smooth ? "smooth" : "instant", block: "start" });
  }, [n]);
  const cur = useCallback(() => aim.current ?? active, [active]);
  const goKey = useCallback((key: string, smooth = true) => { const i = slides.findIndex((s) => s.id === key || s.chapter === key); if (i >= 0) goIdx(i, smooth); }, [slides, goIdx]);

  // A link such as /karthik?tab=src opens at that chapter. Next resets scroll after mount, so jump again a moment later; only then may scrolling start to update the chapter.
  useEffect(() => {
    const q = new URLSearchParams(location.search).get("tab"), at = q && chapters?.some((c) => c.id === q) ? q : null, ids: ReturnType<typeof setTimeout>[] = [];
    if (at) ids.push(setTimeout(() => goKey(at, false), 60), setTimeout(() => goKey(at, false), 350));
    ids.push(setTimeout(() => { ready.current = true; }, at ? 800 : 0));
    return () => ids.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (!e.isIntersecting) return; const i = refs.current.indexOf(e.target as HTMLElement); if (i < 0) return; setActive(i); const ch = chap.current[i]; if (ch && ready.current) setTab(ch); }), { rootMargin: "-40% 0px -55% 0px" });
    refs.current.forEach((el) => el && io.observe(el)); return () => io.disconnect();
  }, [n, setTab]);

  useEffect(() => {
    let raf = 0;
    const on = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { const h = document.documentElement.scrollHeight - innerHeight; setPct(h > 0 ? Math.min(100, (scrollY / h) * 100) : 0); }); };
    on(); addEventListener("scroll", on, { passive: true }); addEventListener("resize", on); return () => { removeEventListener("scroll", on); removeEventListener("resize", on); cancelAnimationFrame(raf); };
  }, []);

  const present = useCallback(() => { if (document.fullscreenElement) void document.exitFullscreen(); else document.documentElement.requestFullscreen?.().catch((e) => console.warn("full screen refused", e)); }, []);
  const sorter = useCallback(() => modal(<><h3 style={{ margin: "0 0 12px" }}>All slides</h3><div className="sorter">{slides.map((s, i) => <button key={s.id} className={i === active ? "on" : ""} onClick={() => { modal(null); setTimeout(() => goIdx(i), 50); }}><span className="n">{String(i + 1).padStart(2, "0")} · {s.kicker}</span><span className="t">{typeof s.title === "string" ? s.title : s.sub ?? s.id}</span></button>)}</div></>), [modal, slides, active, goIdx]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (typing(e)) return;
      if (e.key === "ArrowRight") { e.preventDefault(); goIdx(cur() + 1); } else if (e.key === "ArrowLeft") { e.preventDefault(); goIdx(cur() - 1); }
      else if (e.key === "Home") { e.preventDefault(); goIdx(0); } else if (e.key === "End") { e.preventDefault(); goIdx(n - 1); }
      else if (e.key === "o") sorter(); else if (e.key === "f") present();
    };
    addEventListener("keydown", k); return () => removeEventListener("keydown", k);
  }, [cur, n, goIdx, sorter, present]);

  useEffect(() => { // chapter links elsewhere in the app ask the deck to scroll
    const h = (e: Event) => goKey((e as CustomEvent<string>).detail); addEventListener("deck-go", h); return () => removeEventListener("deck-go", h);
  }, [goKey]);
  useEffect(() => {
    const fs = () => { if (document.fullscreenElement) document.documentElement.dataset.present = "1"; else delete document.documentElement.dataset.present; };
    let prev = ""; const before = () => { prev = document.documentElement.dataset.theme ?? "light"; document.documentElement.dataset.theme = "light"; }, after = () => { document.documentElement.dataset.theme = prev || "light"; };
    document.addEventListener("fullscreenchange", fs); addEventListener("beforeprint", before); addEventListener("afterprint", after);
    return () => { document.removeEventListener("fullscreenchange", fs); removeEventListener("beforeprint", before); removeEventListener("afterprint", after); delete document.documentElement.dataset.present; };
  }, []);

  const asOf = formatInTimeZone(new Date(p.asOf), "Asia/Kolkata", "EEE d MMM HH:mm") + " IST";
  return <>
    <div className="chbar" data-testid="chapter-bar"><div className="chbar-in">
      {chapters ? <div className="chapters" role="tablist" aria-label="Chapters">{chapters.map((c) => <button key={c.id} data-testid={`tab-${c.id}`} role="tab" aria-selected={tab === c.id} onClick={() => goKey(c.id)}>{c.label}{!!c.count && <span className="tb">{c.count}</span>}</button>)}</div> : <div className="chapters" />}
      <div className="tools"><button onClick={sorter} title="Show all slides (o)">All slides</button><button className="t-hide" onClick={present} title="Present full screen (f)">Present</button><button className="t-hide" onClick={() => print()} title="Print or save as PDF, one slide per page">PDF</button></div></div>
      <div className="progress" aria-hidden="true"><i style={{ width: `${pct}%` }} /></div></div>
    <div className="deck">
      <h1 className="sr-only">Anchorline pilot dashboard</h1>
      {slides.map((s, i) => <section key={s.id} id={`slide-${s.id}`} ref={(el) => { refs.current[i] = el; }} className="slide" data-testid={`slide-${s.id}`} aria-labelledby={`t-${s.id}`}>
        <header><div className="kicker">{s.kicker}</div><h2 className="s-title" id={`t-${s.id}`}>{s.title}</h2>{s.sub && <p className="s-sub">{s.sub}</p>}</header>
        <div className={`s-body${s.side ? (s.wide ? " wide" : "") : " one"}`}><div className="s-main">{s.main}</div>{s.side && <aside className="s-side">{s.side}</aside>}</div>
        <footer className="s-foot"><span>{s.source ?? "Source: Alpaca paper account and the pilot database"} · as of {asOf}</span><span>{i + 1} / {n}</span></footer>
      </section>)}
    </div>
    <div className="counter" aria-label="Slide navigation"><span className="num">{active + 1} / {n}</span><button aria-label="Previous slide" disabled={active === 0} onClick={() => goIdx(cur() - 1)}>‹</button><button aria-label="Next slide" disabled={active === n - 1} onClick={() => goIdx(cur() + 1)}>›</button></div>
  </>;
}
