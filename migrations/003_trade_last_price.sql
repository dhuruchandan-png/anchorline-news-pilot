-- exit-monitor writes the latest price so open P&L can be shown without calling Alpaca from the dashboard
alter table trades add column if not exists last_price numeric;
alter table trades add column if not exists last_price_at timestamptz;
