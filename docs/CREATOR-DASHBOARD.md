# The owner's dashboard (Creator Dashboard)

One page for the owner, `office.html` (outside the app, English only), showing how Church & Trellis is doing across every church that
uses it: churches live and paying, people on the app, expected income, growth, countries, app versions, which parts of the app are used,
and churches that need a look. The sums are in `office/office-rules.js` (tested by `tests/office.test.js`); the screen is `office/office-page.js`.

**Signed out (or with `js/office-config.js` empty) it shows made-up sample data** (`office/sample.js`, churches called "Sample church 01…").
The repository is public: real figures never go in it. Since 0.125.5 the owner signs in with Google; only an address in the office's
`owners` list sees the real figures (`OfficeData.load` reads `counts`, `monthly` and `modules`), and the data is protected by the office's
rules, not by hiding the page. The page signs in under a name of its own, apart from the church app on the same browser. A church row's ⋯ menu has "Give a free year", which only records `grants/{projectId}`; the page also
downloads the churches table as a spreadsheet (CSV).

**Counts for a church as a whole only – never anything about a person.** This keeps the promise that no church's data is shared.

**Only churches the owner has confirmed are counted.** A church that registers waits under **Churches to confirm** on the page (the newest
30 are read when it opens; **Find a church by its id** reads one): who registered it, when, and its contact address. **Confirm this
church** sets the tick (`churches/{projectId}.verified`), and its figures appear after the robot's next run; **Remove this
registration** (asked twice) takes the registration, its counts, prayer card, approval, answer and grant in one go; **Not confirmed any
more** takes the tick away. A prayer card from a church not confirmed yet shows no photo and can't be sent out.

## What each church reports (one row per church)
church (name or id), city, country, setup_status (`live` / `setting_up` / `stalled`), plan (`paying` / `payment_holiday` / `praying` /
`trial` / `none`), billing (`monthly` / `annual`), monthly_zar (the church's suggested cup price in rand; annual payers as 10/12),
members_total (people on its records), members_on_app (people who have signed in), days_since_active (days since anyone signed in),
version (app version), prayer_card_current (`yes` / `no`), holiday_months (months on payment holiday), age_months.

## Month by month (one row per month)
month, churches_live, paying, members_on_app, income_zar

## Parts of the app (one row per part)
module, churches_enabled (Settings → Apps), churches_used_7d

## Where the real figures come from (0.125.3)
The office project (`office/firestore.rules`, set up by the owner with `docs/OFFICE-SETUP.md`) keeps them:
- each church's app sends its own counts to `reports/{projectId}` – the fields above except `church`, `country` and `age_months`, plus
  `modules_enabled` and `modules_used_7d` (lists of part ids: small letters, digits and hyphens, a letter first, at most 31 characters each and 60 in a list) and
  `sentAt`; the rules refuse any other field, and refuse a church's counts until the owner has confirmed it. The sender is `js/office-report.js` (built Dec 2026,
  off until the owner says go: `OfficeReport.LIVE`; "What the app sends" below).
- the office robot (`robot/office.js`, once a day, `.github/workflows/office-robot.yml`) reads the confirmed churches only and writes `counts/{projectId}` (one row above,
  with the name and country from the church's office entry and `age_months` from when it registered; `days_since_active` grows when a
  church stops reporting), `monthly/{yyyy-mm}` (this month, by the dashboard's own sums; earlier months stay) and `modules/{id}`.
  A confirmed church that registered over 30 days ago and never reported is `stalled`. A record that fails never stops the others: the
  run carries on and ends red. Its log is public and says only how much work was done, never a church's figures.
- only the owner's address (in the office's `owners/` list) can read them. Task 064 reads these three into `OfficeData.load`;
  `module` is the part's id there (for example `rosters`), so 064 gives each its name.

## What the app sends (`OfficeReport.build`)
Once a day at most on a device signed in to the office as the Google account that registered the church, and only once the church is confirmed.
- `members_total`: the number of **official members** an Administrator typed on Subscription → **Register your church**, not a count of the records.
- `members_on_app`: people still at the church (no children) who have ever signed in. They need not be official members, so the robot never
  shows more than `members_total`.
- `setup_status`: `live` once somebody other than an Administrator has signed in; `setting_up` before that. Only the robot says `stalled`.
- `plan`: `paying` until more than 30 days late, then `none`; `trial` is never sent, as the app has no trial. `billing` goes with it.
- `monthly_zar`: the church's cup, only when its price is in rand (another currency is left out, not converted) and only while paying. Gifts are not in it.
- `holiday_months`: payment holidays in a row until now. `days_since_active`: 0, as somebody is on the app when it is sent; the robot adds the days since.
- Left out: `city` (a town is typed freely, and some churches must stay hidden) and `modules_used_7d` (it needs everyone's use of the app, which
  is read only when somebody opens Usage), so "used in the last 7 days" stays 0 on the page for now.

Reads: none in the church's own database. In the office, one read and one write a day for each such device (normally one a church), and one read
each time an Administrator opens the page **Register your church** while signed in to the office.

## Open points
- "Live" and "on the app" are as in "What the app sends" above, until the owner decides otherwise.
- The needs-attention rules (30 days quiet, 3+ months on a payment holiday, an old prayer card, stalled setup) are suggestions.
- Sign-in for the owner and the real reads are built (0.125.5). A free year is only recorded; the licence itself is issued by the robot (061, 063 rest).
