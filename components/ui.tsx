"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";

export { usd, sgnUsd, pct, cls, arrow } from "@/lib/fmt";
import { usd } from "@/lib/fmt";
export const Chip = ({ kind, children }: { kind?: "ok" | "bad" | "wait" | "warnc"; children: ReactNode }) => <span className={`chip ${kind ?? ""}`}>{children}</span>;
export const Card = ({ children, style, className = "" }: { children: ReactNode; style?: React.CSSProperties; className?: string }) => <div className={`card ${className}`} style={style}>{children}</div>;
export const Kpi = ({ lab, val, note }: { lab: ReactNode; val: ReactNode; note: ReactNode }) => <div className="tile kpi" data-testid={`kpi-${String(lab).toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}><div className="lab">{lab}</div><div className="val num">{val}</div><div className="note">{note}</div></div>;

export function Copy({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return <button type="button" className="linkbtn small" aria-label={`${label} ${text}`} onClick={(e) => { e.stopPropagation(); navigator.clipboard.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); }, (err) => console.warn("copy failed", err)); }}>{done ? "Copied ✓" : label}</button>;
}

export function Seg<T extends string>({ opts, value, onChange, label }: { opts: [T, string][]; value: T; onChange: (v: T) => void; label: string }) {
  return <div className="seg" role="group" aria-label={label}>{opts.map(([k, l]) => <button key={k} className={value === k ? "on" : ""} aria-pressed={value === k} onClick={() => onChange(k)}>{l}</button>)}</div>;
}

export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null); const [w, setW] = useState(0);
  useEffect(() => { const el = ref.current; if (!el) return; setW(el.clientWidth); const ro = new ResizeObserver(() => setW(el.clientWidth)); ro.observe(el); return () => ro.disconnect(); }, []);
  return [ref, w] as const;
}

export type Series = { name: string; values: number[]; color: string; dash?: string; label?: string };
export type Marker = { i: number; kind: "in" | "out"; tip: ReactNode; onClick: () => void; label: string };

export function LineChart({ series, labels, ticks = [], markers = [], h = 260, yfmt = (v: number) => usd(v), endLabels = true, aria }: { series: Series[]; labels: string[]; ticks?: [number, string][]; markers?: Marker[]; h?: number; yfmt?: (v: number) => string; endLabels?: boolean; aria: string }) {
  const [ref, cw] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<{ i: number; x: number; y: number } | null>(null);
  const [mk, setMk] = useState<{ j: number; x: number; y: number } | null>(null);
  const W = cw || 700, H = h, m = { l: 62, r: endLabels ? 92 : 16, t: 10, b: 26 };
  const all = series.flatMap((s) => s.values); let lo = Math.min(...all), hi = Math.max(...all);
  const raw = (hi - lo) / 4 || 1, p10 = Math.pow(10, Math.floor(Math.log10(raw))), step = [1, 2, 2.5, 5, 10].map((k) => k * p10).find((k) => k >= raw)!;
  lo = Math.floor(lo / step) * step; hi = Math.ceil(hi / step) * step; if (hi === lo) hi = lo + step;
  const n = series[0].values.length, X = (i: number) => m.l + (W - m.l - m.r) * (n === 1 ? 0 : i / (n - 1)), Y = (v: number) => m.t + (H - m.t - m.b) * (1 - (v - lo) / (hi - lo));
  const yt: number[] = []; for (let v = lo; v <= hi + 1e-9; v += step) yt.push(v);
  const tipPos = (ev: React.MouseEvent) => { const r = ref.current!.getBoundingClientRect(); return { x: ev.clientX - r.left, y: ev.clientY - r.top }; };
  return (
    <div className="chart" ref={ref}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={aria}>
        {yt.map((v) => <g key={v}><g className="gl"><line x1={m.l} x2={W - m.r} y1={Y(v)} y2={Y(v)} /></g><g className="axis"><text x={m.l - 8} y={Y(v) + 4} textAnchor="end">{yfmt(v)}</text></g></g>)}
        {ticks.map(([i, t]) => <g key={i}><g className="axis"><text x={X(i)} y={H - 6} textAnchor={i === 0 ? "start" : "middle"}>{t}</text></g><g className="gl"><line x1={X(i)} x2={X(i)} y1={m.t} y2={H - m.b} strokeDasharray="2 4" /></g></g>)}
        {series.map((se) => <g key={se.name}>
          <path d={se.values.map((v, i) => (i ? "L" : "M") + X(i).toFixed(1) + "," + Y(v).toFixed(1)).join("")} fill="none" stroke={se.color} strokeWidth={2} strokeDasharray={se.dash} strokeLinejoin="round" strokeLinecap="round" />
          {endLabels && <><circle cx={X(n - 1)} cy={Y(se.values[n - 1])} r={4} fill={se.color} stroke="var(--card)" strokeWidth={2} /><text x={X(n - 1) + 8} y={Y(se.values[n - 1]) + 4} fontSize={12} fill="var(--ink)" fontWeight={600}>{se.label ?? se.name}</text></>}
        </g>)}
        {markers.map((k, j) => { const x = X(k.i), y = Y(series[0].values[k.i]), up = k.kind === "in", yy = up ? y + 14 : y - 14;
          return <g key={j} role="button" tabIndex={0} aria-label={k.label} style={{ cursor: "pointer" }} onClick={() => { setMk(null); k.onClick(); }} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); k.onClick(); } }}
            onMouseMove={(e) => setMk({ j, ...tipPos(e) })} onMouseLeave={() => setMk(null)}>
            <circle cx={x} cy={yy} r={10} fill="transparent" />
            <path d={up ? `M${x - 5},${yy + 4} L${x + 5},${yy + 4} L${x},${yy - 4} z` : `M${x - 5},${yy - 4} L${x + 5},${yy - 4} L${x},${yy + 4} z`} fill="var(--ink)" stroke="var(--card)" strokeWidth={1.5} /></g>; })}
        {hover && <line x1={X(hover.i)} x2={X(hover.i)} y1={m.t} y2={H - m.b} stroke="var(--ink2)" strokeWidth={1} opacity={0.5} />}
        <rect x={m.l} y={m.t} width={W - m.l - m.r} height={H - m.t - m.b} fill="transparent" style={{ pointerEvents: mk ? "none" : "auto" }}
          onMouseMove={(e) => { const r = e.currentTarget.ownerSVGElement!.getBoundingClientRect(); const px = ((e.clientX - r.left) * W) / r.width; const i = Math.max(0, Math.min(n - 1, Math.round(((px - m.l) / (W - m.l - m.r)) * (n - 1)))); setHover({ i, ...tipPos(e) }); }}
          onMouseLeave={() => setHover(null)} />
      </svg>
      {(hover || mk) && <div className="tip" style={{ opacity: 1, left: Math.min((mk ?? hover)!.x + 14, Math.max(0, W - 230)), top: (mk ?? hover)!.y + 14 }}>
        {mk ? markers[mk.j].tip : <><div className="muted">{labels[hover!.i]}</div>{series.map((se) => <div key={se.name}><i style={{ display: "inline-block", width: 10, height: 3, background: se.color, verticalAlign: "middle", marginRight: 6 }} />{se.name}: <b className="num">{yfmt(se.values[hover!.i])}</b></div>)}</>}
      </div>}
      <details className="small muted" style={{ marginTop: 4 }}><summary>Show as table</summary>
        <div className="tblwrap" style={{ maxHeight: 180 }}><table className="tbl"><thead><tr><th>Time</th>{series.map((s) => <th key={s.name} className="r">{s.name}</th>)}</tr></thead><tbody>
          {labels.map((l, i) => (i % Math.ceil(n / 12) === 0 || i === n - 1) && <tr key={i} style={{ cursor: "default" }}><td className="small">{l}</td>{series.map((s) => <td key={s.name} className="r num">{yfmt(s.values[i])}</td>)}</tr>)}
        </tbody></table></div></details>
    </div>
  );
}

export function Spark({ vals, w = 90, h = 24 }: { vals: number[]; w?: number; h?: number }) {
  const lo = 0.3, hi = 0.7, X = (i: number) => (i / (vals.length - 1 || 1)) * (w - 4) + 2, Y = (v: number) => h - 2 - ((v - lo) / (hi - lo)) * (h - 4);
  return <svg width={w} height={h} aria-hidden="true"><path d={vals.map((v, i) => (i ? "L" : "M") + X(i) + "," + Y(v)).join("")} fill="none" stroke="var(--seq)" strokeWidth={2} /><circle cx={X(vals.length - 1)} cy={Y(vals[vals.length - 1])} r={3} fill="var(--seq)" /></svg>;
}

export function Ring({ done, goal }: { done: number; goal: number }) {
  const r = 36, c = 2 * Math.PI * r, f = Math.min(1, done / goal);
  return <div className="donut"><svg width="100%" height="100%" viewBox="0 0 86 86" role="img" aria-label={`${done} of ${goal} trades`}><circle cx={43} cy={43} r={r} fill="none" stroke="var(--seq-bg)" strokeWidth={9} /><circle cx={43} cy={43} r={r} fill="none" stroke="var(--seq)" strokeWidth={9} strokeDasharray={`${c * f} ${c}`} transform="rotate(-90 43 43)" strokeLinecap="round" style={{ transition: "stroke-dasharray .6s" }} /></svg><div className="c num">{done}<small>of {goal}</small></div></div>;
}
