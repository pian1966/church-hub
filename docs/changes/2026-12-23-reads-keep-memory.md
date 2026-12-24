- ✅ **A device keeps its memory on a used-up day** (23 Dec 2026, branch and thread `reads-keep-memory`, Opus 5.6, effort high; the plan is
  the Architect's `claude/reads-again-design-fable.md`, step 1): Church & Trellis is on Firebase's free plan (50,000 records read a day), and
  an Administrator's or Pastor's device that was opened after the day's allowance ran out forgot what it already had, so its next opening
  downloaded everything again (about 7,000 records instead of about 100) – one bad day caused the next. Now what a device remembers of a list
  changes only when the database itself has answered; a refused or interrupted download leaves it as it was. The whole check of every list is
  every 14 days instead of 3 (the owner's yes), and on a shared sign-in each person's memory is kept when someone else uses the device.
  Safer too: signing out now really clears what the device remembers of the lists; a short list must be complete on the device or it is
  downloaded again; and records others deleted while a page was open are always asked for at the next opening. No rules or access change, no
  new database reads, nothing to see on the screens.

Roadmap:
- add under the free database allowance: ⬜ Members' and department leaders' scheduled positions with only what changed (needs an index or a summary record; design first)
