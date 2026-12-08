import { withErrors } from "@/lib/api";
import { getPilot } from "@/lib/getPilot";
export const dynamic = "force-dynamic";
export const GET = withErrors(async () => { const p = await getPilot(); return { pilot: { start: "2026-12-14", end: "2026-12-18", sessions: 5 }, phase: p.phase, conditions_version: p.conditionsVersion, kill: p.kill, delayed: p.delayed, demo: p.mode === "demo" }; });
