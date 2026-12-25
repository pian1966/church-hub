- ✅ **“Don’t tell them” means no message now, and the reminders still come** (25 Dec 2026, branch and thread `rosters-quiet-reminds`,
  Opus 5.6, effort medium; the owner's answer 22): someone put on a published roster with **Don’t tell them** now carries the time of that
  choice (`askedAt`, through `markAsked` in `js/mod-rosters.js`) instead of `NOT_ASKED`. So the week-before reminder ("You haven't answered
  yet") counts as for anyone who was asked, and publishing the month again doesn't ask them. Nobody is sent a message at that moment. The
  window says so when reminders are on. A place still waiting under **Send updates** is as before. Offline the choice waits, as it is now a
  save: one small write for each such place, no more reads. No rules, access or Store change.
