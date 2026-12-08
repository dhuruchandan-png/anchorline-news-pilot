create table if not exists oauth_tokens (provider text primary key, account text not null, refresh_token text not null, updated_at timestamptz not null default now());
