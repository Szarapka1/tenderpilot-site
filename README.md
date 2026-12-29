# Bidly

UK public-sector construction tenders, past awards and cost figures for small trades. https://bidly.guru

- `app/` the site people use (static files; data is written into `app/data/` by the daily job)
- `tools/` turns the service's store and official statistics into the app's data, and assembles the site
- `service.tgz.b64.txt` the daily service (ingest, sign-ups, emails)
- `state/` what the daily job remembers between runs (no email addresses)
- `supabase/` the account database set-up, and the alert emails (`002_alerts.sql`, `003_alerts_schedule.sql`, `functions/alerts`; `tools/build_alerts.mjs` makes the matching code and the one-file upload)

Data: Find a Tender, Contracts Finder, the Office for National Statistics and the Department for Business and Trade, under the Open Government Licence v3.0.
