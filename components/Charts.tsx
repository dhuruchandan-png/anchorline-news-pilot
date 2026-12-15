"use client";
import { useState, type ReactNode } from "react";
import { useWidth } from "./ui";

/** One tooltip for every chart here: it follows the pointer, appears on keyboard focus too, and only ever shows text the page already holds. */
function useTip<T extends HTMLElement>() {
  const [ref, w] = useWidth<T>(); const [tip, setTip] = useState<{ x: number; y: number; node: ReactNode } | null>(null);
  const at = (e: { clientX: number; clientY: number }, node: ReactNode) => { const r = ref.current?.getBoundingClientRect(); if (r) setTip({ x: Math.min(e.clientX - r.left + 14, Math.max(0, r.width - 230)), y: e.clientY - r.top + 16, node }); };
  const atEl = (el: Element, node: ReactNode) => { const r = ref.current?.getBoundingClientRect(), b = el.getBoundingClientRect(); if (r) setTip({ x: Math.min(b.left - r.left + b.width / 2, Math.max(0, r.width - 230)), y: b.bottom - r.top + 6, node }); };
  return { ref, w, at, atEl, hide: () => setTip(null), el: tip && <div className="tip" role="tooltip" style={{ left: tip.x, top: tip.y }}>{tip.node}</div> };
}

export type HRow = { id: string; label: ReactNode; value: number; tip?: ReactNode; dim?: boolean };
/** Horizontal bars: one baseline, thin 16px bars, the value at the tip, an optional dashed reference line (the cap), click or Enter to select. */
export function HBars({ rows, max, selected, onSelect, fmt = (v) => v.toLocaleString("en-US"), refLine, aria, tid }: { tid?: string; rows: HRow[]; max?: number; selected?: string | null; onSelect?: (id: string) => void; fmt?: (v: number) => string; refLine?: { value: number; label: string }; aria: string }) {
  const t = useTip<HTMLDivElement>(), top = max ?? Math.max(1, ...rows.map((r) => r.value), refLine?.value ?? 0) * 1.14;
  return <div className="hb" ref={t.ref} role="group" aria-label={aria} onMouseLeave={t.hide}>
    {rows.map((r) => {
      const w = Math.max(0, Math.min(100, (r.value / top) * 100)), body = <>
        <span className="hb-label">{r.label}</span>
        <span className="hb-track"><span className="hb-fill" style={{ width: `${w}%` }} /><span className="hb-val" style={{ left: `calc(${w}% + 8px)` }}>{fmt(r.value)}</span>
</span></>;
      const cn = `hb-row${selected === r.id ? " sel" : ""}${r.dim ? " dim" : ""}`, show = (e: React.MouseEvent) => r.tip && t.at(e, r.tip);
      return onSelect ? <button key={r.id} data-testid={tid ? `${tid}-${r.id}` : undefined} className={cn} aria-pressed={selected === r.id} onClick={() => onSelect(r.id)} onMouseMove={show} onFocus={(e) => r.tip && t.atEl(e.currentTarget, r.tip)} onBlur={t.hide}>{body}</button>
        : <div key={r.id} className={cn} onMouseMove={show}>{body}</div>;
    })}
    {refLine && <span className="hb-ref" style={{ ["--p" as string]: refLine.value / top }}><span>{refLine.label}</span></span>}{t.el}</div>;
}

export type Col = { id: string; label: string; sub?: string; parts: { key: string; value: number }[]; tip?: ReactNode; color?: string; faint?: boolean };
export type Key = { key: string; label: string; color: string };
const nice = (raw: number) => { const p = Math.pow(10, Math.floor(Math.log10(raw || 1))); return [1, 2, 2.5, 5, 10].map((k) => k * p).find((k) => k >= raw) ?? p; };
/** A column path with the data end rounded (4px) and the baseline end square. */
const colPath = (x: number, y0: number, y1: number, w: number, r = 4) => { const up = y1 < y0, h = Math.abs(y0 - y1), rr = Math.min(r, h / 2), top = Math.min(y0, y1), bot = Math.max(y0, y1);
  return h <= 0 ? "" : up ? `M${x},${bot}V${top + rr}Q${x},${top} ${x + rr},${top}H${x + w - rr}Q${x + w},${top} ${x + w},${top + rr}V${bot}Z` : `M${x},${top}V${bot - rr}Q${x},${bot} ${x + rr},${bot}H${x + w - rr}Q${x + w},${bot} ${x + w},${bot - rr}V${top}Z`; };

/** Vertical columns, optionally stacked or signed (gain above zero, loss below). A 2px surface gap separates stacked parts; no borders. */
export function Columns({ cols, keys, refLine, yfmt = (v) => String(v), valFmt, selected, onSelect, aria, h = 280, signed, legend = true }: { cols: Col[]; keys: Key[]; refLine?: { value: number; label: string }; yfmt?: (v: number) => string; valFmt?: (c: Col, total: number) => string; selected?: string | null; onSelect?: (id: string) => void; aria: string; h?: number; signed?: boolean; legend?: boolean }) {
  const t = useTip<HTMLDivElement>(), W = Math.max(320, t.w || 640), m = { l: 58, r: 14, t: 26, b: 44 };
  const totals = cols.map((c) => c.parts.reduce((a, p) => a + p.value, 0));
  let hi = Math.max(...totals, refLine?.value ?? 0, 0), lo = signed ? Math.min(...totals, 0) : 0; if (hi === lo) hi = lo + 1;
  const step = nice((hi - lo) / 4); hi = Math.ceil(hi / step) * step; lo = signed ? Math.floor(lo / step) * step : 0;
  const Y = (v: number) => m.t + (h - m.t - m.b) * (1 - (v - lo) / (hi - lo)), band = (W - m.l - m.r) / Math.max(1, cols.length), bw = Math.min(28, band * 0.6);
  const ticks: number[] = []; for (let v = lo; v <= hi + 1e-9; v += step) ticks.push(+v.toFixed(10));
  const keyOf = new Map(keys.map((k) => [k.key, k]));
  return <div className="chart" ref={t.ref} onMouseLeave={t.hide}>
    {legend && keys.length > 1 && <div className="legend">{keys.map((k) => <span key={k.key}><i className="sq" style={{ background: k.color }} />{k.label}</span>)}</div>}
    <svg viewBox={`0 0 ${W} ${h}`} role="img" aria-label={aria}>
      {ticks.map((v) => <g key={v}><g className="gl"><line x1={m.l} x2={W - m.r} y1={Y(v)} y2={Y(v)} /></g><g className="axis"><text x={m.l - 8} y={Y(v) + 4} textAnchor="end">{yfmt(v)}</text></g></g>)}
      {signed && <line x1={m.l} x2={W - m.r} y1={Y(0)} y2={Y(0)} stroke="var(--line2)" strokeWidth={1.5} />}
      {cols.map((c, i) => {
        const cx = m.l + band * (i + 0.5), x = cx - bw / 2; let up = 0, dn = 0; const dim = selected != null && selected !== c.id, total = totals[i]; const lastNZ = c.parts.reduce((m, q, k) => (q.value !== 0 ? k : m), -1);
        return <g key={c.id} opacity={dim ? 0.4 : c.faint ? 0.55 : 1}>
          {c.parts.map((pt, j) => { const v = pt.value; if (v === 0) return null; const y0 = v >= 0 ? Y(up) : Y(dn), y1 = v >= 0 ? Y(up + v) : Y(dn + v); if (v >= 0) up += v; else dn += v; const gap = c.parts.length > 1 && j > 0 ? 2 : 0;
            return <path key={pt.key} d={colPath(x, v >= 0 ? y0 - gap : y0 + gap, y1, bw, j === lastNZ ? 4 : 0)} fill={c.color ?? keyOf.get(pt.key)?.color ?? "var(--c1)"} />; })}
          {valFmt && cols.length <= 14 && <text x={cx} y={(total >= 0 ? Y(Math.max(total, 0)) - 7 : Y(total) + 17)} textAnchor="middle" fontSize={12.5} fontWeight={650} fill="var(--ink)">{valFmt(c, total)}</text>}
          <g className="axis"><text x={cx} y={h - m.b + 17} textAnchor="middle" style={{ fill: "var(--ink2)", fontWeight: selected === c.id ? 700 : 500 }}>{c.label}</text>{c.sub && <text x={cx} y={h - m.b + 32} textAnchor="middle">{c.sub}</text>}</g>
          <rect x={cx - band / 2} y={m.t} width={band} height={h - m.t - m.b} fill="transparent" style={{ cursor: onSelect ? "pointer" : "default" }} tabIndex={0} role={onSelect ? "button" : "img"} aria-label={`${c.label}${c.sub ? " " + c.sub : ""}: ${valFmt ? valFmt(c, total) : total}`}
            onMouseMove={(e) => c.tip && t.at(e, c.tip)} onFocus={(e) => c.tip && t.atEl(e.currentTarget, c.tip)} onBlur={t.hide} onClick={() => onSelect?.(c.id)} onKeyDown={(e) => { if (onSelect && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); onSelect(c.id); } }} />
        </g>;
      })}
      {refLine && <g><line x1={m.l} x2={W - m.r} y1={Y(refLine.value)} y2={Y(refLine.value)} stroke="var(--ink2)" strokeWidth={1.5} strokeDasharray="6 4" /><text x={W - m.r} y={Y(refLine.value) - 6} textAnchor="end" fontSize={12} fill="var(--ink2)">{refLine.label}</text></g>}
    </svg>{t.el}
    <details className="small muted" style={{ marginTop: 6 }}><summary>Show as table</summary><table className="tbl small plain" style={{ marginTop: 6 }}><thead><tr><th>{aria}</th>{keys.map((k) => <th key={k.key} className="r">{k.label}</th>)}</tr></thead><tbody>{cols.map((c) => <tr key={c.id} style={{ cursor: "default" }}><td>{c.label} {c.sub}</td>{keys.map((k) => <td key={k.key} className="r num">{c.parts.find((x) => x.key === k.key)?.value ?? 0}</td>)}</tr>)}</tbody></table></details>
  </div>;
}

/** A thin meter with a dashed marker, e.g. cash against its floor. */
export function Meter({ value, max = 100, mark, label, aria }: { value: number; max?: number; mark?: { at: number; label: string }; label: ReactNode; aria: string }) {
  return <div><div className="spread small" style={{ marginBottom: 6 }}><span>{label}</span>{mark && <span className="muted">{mark.label}</span>}</div>
    <div className="meter" role="img" aria-label={aria}><i style={{ width: `${Math.max(0, Math.min(100, (value / max) * 100))}%` }} />{mark && <b style={{ left: `${(mark.at / max) * 100}%` }} />}</div></div>;
}
