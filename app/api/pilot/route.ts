import { withErrors } from "@/lib/api";
import { getPilot } from "@/lib/getPilot";
export const dynamic = "force-dynamic";
export const GET = withErrors((req) => getPilot(new URL(req.url).searchParams.get("demo") === "1" ? true : undefined));
