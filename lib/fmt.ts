export const usd = (v: number, d = 0) => (v < 0 ? "−" : "") + "$" + Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
export const sgnUsd = (v: number, d = 0) => (v >= 0 ? "+" : "−") + "$" + Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
export const pct = (v: number, d = 1) => (v >= 0 ? "+" : "−") + Math.abs(v).toFixed(d) + "%";
export const cls = (v: number) => (v >= 0 ? "up" : "down");
export const arrow = (v: number) => (v >= 0 ? "▲" : "▼");

