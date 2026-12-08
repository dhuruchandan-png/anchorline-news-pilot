insert into conditions(version, values, effective_from, applied_by, note) values (1, '{
 "max_position_pct":10,"entry_buffer_pct":1.5,"min_cash_pct":5,"max_hold_trading_days":3,"allow_short":false,
 "max_open_positions":12,"max_new_trades_per_day":8,"min_completed_trades_target":20,
 "score_threshold":0.62,"score_floor_when_behind":0.50,"trading_paused":false,
 "universe":{"min_price":5,"min_avg_dollar_volume":20000000,"allowed_exchanges":["NYSE","NASDAQ","ARCA","AMEX","BATS"],"exclude_symbols":[],"only_symbols":null,"exclude_sectors":[],"exclude_event_types":[]},
 "sources":{"disabled":[],"trust_overrides":{}},
 "risk":{"stop_pct_min":3,"stop_pct_max":8,"target_pct_min":5,"target_pct_max":15,"day_loss_halt_pct":3,"pilot_close_all_equity":90000,"max_gap_chase_pct":12},
 "timing":{"entry_start_et":"09:35","last_entry_et":"15:00","last_entry_et_final_day":"13:00","time_exit_et":"15:50","flatten_pilot_end_et":"15:45","report_time_ist":"19:30"},
 "report":{"recipients":["squad_1@pg27.mesaschool.co"],"extra_sections":[]},"notes":[]}', now(), 'seed', 'Pilot rules from the brief');
insert into sources(source_key, display_name, provider, why_chosen, prior, alpha, beta, trust) values
 ('sec:8-K','SEC EDGAR · 8-K filings','sec','Primary filings: the company''s own words, free, machine-readable.',0.60,6,4,0.60),
 ('globenewswire','GlobeNewswire (company releases)','rss','Companies publish results and regulatory news here first.',0.60,6,4,0.60),
 ('prnewswire','PR Newswire','rss','Third newswire; slightly more marketing copy.',0.55,5.5,4.5,0.55),
 ('businesswire','Business Wire','rss','Second large newswire for company releases.',0.60,6,4,0.60),
 ('benzinga:newsdesk','Benzinga · Newsdesk','alpaca','Fast, broad coverage through the Alpaca news API; edited, so mid trust.',0.50,5,5,0.50),
 ('benzinga:press_release','Benzinga · Press releases','alpaca','Press releases relayed by Benzinga.',0.55,5.5,4.5,0.55),
 ('benzinga:analyst_ratings','Benzinga · Analyst ratings','alpaca','Rating changes are opinions, often already priced in; starts low.',0.40,4,6,0.40),
 ('benzinga:insights','Benzinga · Insights','alpaca','Commentary-style items; starts low.',0.40,4,6,0.40);
insert into families(slug, name, share) select 'family-'||lpad(i::text,2,'0'), 'Family '||lpad(i::text,2,'0'), 1.0/14 from generate_series(1,14) i;
insert into macro_events(source, name, at, impact) values
 ('BLS','Producer Price Index (November)','2026-12-15 13:30+00','context only'),
 ('BLS','Import/export prices (November)','2026-12-17 13:30+00','context only');
