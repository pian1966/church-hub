- ✅ **Usage → Database use** (29 Dec 2026, branch and thread `reads-usage-page`, Opus 5.6, effort high; the owner's decisions, 26 Dec 2026): Administrators and Pastors see
  whether Google's free daily allowance is enough for the church, in plain words with what to do next, and below it a chart of the last 14 days against the limit (the days it ran out marked), when in the
  day the reads climbed, whose app and which version read the most, and saves, deletions and emailed sign-in links. The verdicts are fixed rules. Every open app counts what it asks of the database in one place
  (`js/allowance.js`, put round the database in `openDb`), and the numbers go with the person's own usage record, on no write of their own; what can't be saved because the allowance ran out waits on the
  device and goes later. Two tabs count a question once. People on an older version are said to be not counted yet, never zero. The Usage page now fetches its records again after 5 minutes, and a person's page after 30 (it
  was every minute); About → Speed check's figure for today is the whole count now. No rules or access change.
  After the Architect's read (Fable 5.2, effort high): on a used-up day an opening that the database refuses counts nothing (it counted the device's own copy as a download); the version beside a name is the one
  that person has now; spoilt counts on a device can never keep the usage record from being saved; and the note that these are estimates stands in the verdict when a day ran out with fewer reads counted than the limit.

Roadmap:
- done: ⬜ The app's own count of reads (About → Speed check, the Usage page)
