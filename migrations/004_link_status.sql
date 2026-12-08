-- Record the HTTP status of the link check so a bot-blocked publisher (403/429 from our server IP) is distinguishable from a dead link.
alter table news_items add column if not exists link_status int;
