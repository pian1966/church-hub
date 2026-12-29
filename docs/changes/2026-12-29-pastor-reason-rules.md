- ✅ **The database refuses a Pastor who adds a Pastor to the people told why someone can't serve** (29 Dec 2026, branch and thread
  `pastor-reason-rules`, Opus 5.6, effort high): the database's part of `pastor-reason-warning` (Andy's decision, 28 Dec 2026). A Pastor with
  the "settings" tick may add one person at a time to `settings.rosterExtra`: nobody on their own sign-in, nobody whose record says Pastor, and
  nobody without a record. `settings.rosterTeam`, the list the rules read, is guarded too: anyone new in it must be on `rosterExtra`, or be an
  Administrator or Roster coordinator by their record (at most two: the Pastor's phone works the list out again, and may know one the saved
  list lacks). Taking anyone off, and every other setting, saves as before; Administrators are untouched. `firestore.rules` `match /settings`
  (`hearersOk`) and its copy; checks "told why" in `tests/rules-rostering.mjs`, run on both. To make room, the block writes `nd()` for the
  record as it becomes in 22 places (the same decisions, proved with `tools/rules-size.mjs --check`). No Store or screen change.

Roadmap:
- done: ⬜ The database also refuses a Pastor who may change the church's settings
