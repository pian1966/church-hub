# The owner's dashboard (Creator Dashboard)

One page for the owner, `office.html` (outside the app, English only), showing how Church & Trellis is doing across every church that
uses it: churches live and paying, people on the app, expected income, growth, countries, app versions, which parts of the app are used,
and churches that need a look. The sums are in `office/office-rules.js` (tested by `tests/office.test.js`); the screen is `office/office-page.js`.

**Today it shows made-up sample data** (`office/sample.js`, churches called "Sample church 01…"), so the layout can be judged before any
outside church has joined. The repository is public: real figures never go in it. Real figures will come from the office project
(roadmap tasks 060–067) behind a Google sign-in for the owner's email only – the data is protected by the office's rules, not by hiding
the page. Swap the body of `OfficeData.load` in `office/office-page.js` when that exists; nothing else changes.

**Counts for a church as a whole only – never anything about a person.** This keeps the promise that no church's data is shared.

## What each church reports (one row per church)
church (name or id), city, country, setup_status (`live` / `setting_up` / `stalled`), plan (`paying` / `payment_holiday` / `praying` /
`trial` / `none`), billing (`monthly` / `annual`), monthly_zar (the church's suggested cup price in rand; annual payers as 10/12),
members_total (people on its records), members_on_app (people who have signed in), days_since_active (days since anyone signed in),
version (app version), prayer_card_current (`yes` / `no`), holiday_months (months on payment holiday), age_months.

## Month by month (one row per month)
month, churches_live, paying, members_on_app, income_zar

## Parts of the app (one row per part)
module, churches_enabled (Settings → Apps), churches_used_7d

## Open points
- "Live" and "on the app" are proposed definitions; decide them when the office is built.
- The needs-attention rules (30 days quiet, 3+ months on a payment holiday, an old prayer card, stalled setup) are suggestions.
- Sign-in for the owner, and the real reads, belong to task 064 (needs 060 and 063).
