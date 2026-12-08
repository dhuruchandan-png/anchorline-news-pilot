// Applies migrations/*.sql once each, tracked in schema_migrations.
import { neon } from "@neondatabase/serverless";
import { readdirSync, readFileSync } from "node:fs";
import "dotenv/config";
import dotenv from "dotenv"; dotenv.config({ path: ".env.local" });
const sql = neon(process.env.DATABASE_URL);
await sql`create table if not exists schema_migrations(name text primary key, applied_at timestamptz default now())`;
const done = new Set((await sql`select name from schema_migrations`).map((r) => r.name));
for (const f of readdirSync("migrations").filter((f) => f.endsWith(".sql")).sort()) {
  if (done.has(f)) { console.log("skip", f); continue; }
  const text = readFileSync(`migrations/${f}`, "utf8");
  // split on ';' at line end outside $$ blocks
  const parts = []; let cur = "", inDollar = false;
  for (const line of text.split("\n")) { cur += line + "\n"; if ((line.match(/\$\$/g) || []).length % 2) inDollar = !inDollar; if (!inDollar && line.trimEnd().endsWith(";")) { parts.push(cur); cur = ""; } }
  if (cur.trim()) parts.push(cur);
  for (const p of parts) { if (p.trim()) await sql.query(p); }
  await sql`insert into schema_migrations(name) values (${f})`; console.log("applied", f);
}
