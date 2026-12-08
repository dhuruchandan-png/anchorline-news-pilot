import { withErrors } from "@/lib/api";
export const GET = withErrors(() => ({ pilot: { start: "2026-12-14", end: "2026-12-18", sessions: 5 }, conditions_version: 2, kill: { active: false }, demo: process.env.NEXT_PUBLIC_DEMO !== "0" }));
