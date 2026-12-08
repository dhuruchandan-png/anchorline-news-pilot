create extension if not exists pgcrypto;
create table news_items (id uuid primary key default gen_random_uuid(), mode text default 'live',
  provider text, provider_id text, source_key text, url text, final_url text, link_ok bool, link_checked_at timestamptz,
  headline text, summary text, body_text text, symbols text[], published_at timestamptz, ingested_at timestamptz default now(),
  content_hash text, unique(provider, provider_id));
create table news_assessments (id uuid primary key default gen_random_uuid(), news_id uuid references news_items,
  stage text check (stage in ('triage','deep')), ticker text, output jsonb, guarded jsonb, guard_notes text[],
  tool_calls int default 0, verdict_code text, score numeric, score_components jsonb, created_at timestamptz default now());
create table trades (id text primary key, mode text default 'live', symbol text, company text, side text default 'long',
  status text check (status in ('planned','pending','open','closed','cancelled','rejected')),
  news_id uuid references news_items, corroborating_news_ids uuid[], primary_source_key text, event_type text,
  score numeric, score_components jsonb, conditions_version int, weight_target_pct numeric, qty int,
  entry_limit numeric, entry_client_order_id text unique, entry_filled_at timestamptz, entry_avg_price numeric,
  stop_price numeric, target_price numeric, exit_due_at timestamptz,
  exit_reason_code text, exit_reason_text text, exit_news_id uuid, exit_filled_at timestamptz, exit_avg_price numeric,
  pnl_usd numeric, return_pct numeric, spy_return_pct numeric, excess_pct numeric,
  reason_text text not null, reason_source text, risk_checks jsonb, created_at timestamptz default now(), updated_at timestamptz);
create table orders (alpaca_order_id text primary key, client_order_id text unique, trade_id text references trades,
  kind text, side text, qty numeric, type text, limit_price numeric, stop_price numeric, status text,
  filled_qty numeric, filled_avg_price numeric, submitted_at timestamptz, filled_at timestamptz, raw jsonb, updated_at timestamptz);
create table equity_snapshots (ts timestamptz primary key, equity numeric, cash numeric, long_value numeric, spy_price numeric, mode text default 'live');
create table sources (source_key text primary key, display_name text, provider text, why_chosen text,
  prior numeric, alpha numeric, beta numeric, trust numeric, right_count numeric default 0, wrong_count numeric default 0,
  muted bool default false, enabled bool default true, updated_at timestamptz);
create table trust_updates (id uuid primary key default gen_random_uuid(), source_key text, trade_id text, outcome text,
  weight numeric, excess_pct numeric, trust_before numeric, trust_after numeric, created_at timestamptz default now());
create table trust_daily (date date, source_key text, trust numeric, primary key(date, source_key));
create table conditions (version int primary key, values jsonb not null, diff jsonb, effective_from timestamptz,
  created_at timestamptz default now(), source_email_id uuid, applied_by text, note text);
create table emails_in (id uuid primary key default gen_random_uuid(), message_id text unique, from_addr text, to_addr text,
  subject text, text_body text, auth_results text, sender_status text, received_at timestamptz,
  classification jsonb, intent text, action_taken text, status text, reply_email_id uuid);
create table emails_out (id uuid primary key default gen_random_uuid(), kind text, to_addr text, subject text,
  text_body text, html_body text, in_reply_to text, message_id text, status text, error text,
  report_date date, created_at timestamptz default now(), sent_at timestamptz);
create unique index one_report_per_day on emails_out(kind, report_date) where kind in ('report','final_report');
create table llm_calls (id uuid primary key default gen_random_uuid(), purpose text, model text, tokens_in int, tokens_out int,
  cost_usd numeric, latency_ms int, ok bool, ref text, created_at timestamptz default now());
create table job_runs (id uuid primary key default gen_random_uuid(), job text, slot text, started_at timestamptz default now(),
  finished_at timestamptz, status text, detail jsonb, error text, unique(job, slot));
create table locks (name text primary key, holder text, expires_at timestamptz);
create table kill_events (id uuid primary key default gen_random_uuid(), type text, detail jsonb,
  triggered_at timestamptz default now(), cleared_at timestamptz, cleared_by_email_id uuid);
create table audit_checks (id uuid primary key default gen_random_uuid(), ts timestamptz default now(), check_name text, ok bool, detail jsonb);
create table daily_stats (date date primary key, news_read int, relevant int, specific int, above_threshold int,
  passed_risk int, filled int, bought int, sold int, cost_usd numeric, verdicts jsonb);
create table families (slug text primary key, name text, share numeric, illustrative bool default true);
create table macro_events (id uuid primary key default gen_random_uuid(), source text, name text, at timestamptz, impact text);

-- Take the lock if free or expired. True = you hold it.
create function acquire_lock(p_name text, p_ttl int, p_holder text default 'job') returns boolean language plpgsql as $$
declare n int;
begin
  insert into locks(name, holder, expires_at) values (p_name, p_holder, now() + make_interval(secs => p_ttl))
  on conflict (name) do update set holder = excluded.holder, expires_at = excluded.expires_at where locks.expires_at < now();
  get diagnostics n = row_count; return n = 1;
end $$;
create function release_lock(p_name text, p_holder text default 'job') returns void language sql as
$$ delete from locks where name = p_name and holder = p_holder $$;
