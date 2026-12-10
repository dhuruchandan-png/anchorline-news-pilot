-- Sources the live feeds do not deliver are marked as not in use, with the reason, instead of looking active.
update sources set enabled = false, why_chosen = 'Not in use: answers 403 to an honest automated client (checked 2026-12-08); no User-Agent spoofing.' where source_key in ('globenewswire', 'businesswire');
update sources set enabled = false, why_chosen = 'Not in use: the Alpaca news feed on this account reports every item as fiscal.ai, not Benzinga (checked 2026-12-08).' where source_key like 'benzinga:%';
