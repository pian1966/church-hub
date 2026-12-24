- ✅ **Pastoral care: the small faults put right** (24 Dec 2026, branch and thread `pastoral-small-faults`, Opus 5.6, effort medium).
  `Store.setSettings` now returns a promise: kept when the database has taken the change, refused when it has not, and then the boxes go
  back to what the database has. Pastoral care's settings, its team and its reminders switch say "Saved" only then. Record a visit waits at
  most 5 seconds for the visit's follow-on save, which goes on by itself. A communion round with nobody on it and no ticks can be made
  again in the same month (people are only ever added, ticks never written). The monthly summary counts the people whose care ended in that
  month (asked for by the day they were closed: one read each, at least one, and only when a summary is prepared), and is not prepared when
  the month's counts cannot be read. Church health has two lines from the care robot's counts: could not be sent, address missing. The care
  robot's log counts only the old notes it really deleted. The Pastoral care browser tests wait for their data. No rules or access change.

Roadmap:
- done: ⬜ **The communion round: an empty round made too early cannot be made again**
- done: ⬜ **Reports: two counts to be checked by the Architect**
- done: ⬜ **L2 – the pastoral care reminders switch shows "Saved" even if the database refuses it**
- done: ⬜ **L5 – the care robot's log says "2 old notes deleted" every day**
- done: ⬜ **L10 – Record a visit now waits for the visit's follow-on save with no time limit**
- done: ⬜ **Pastoral care settings say "Saved." again**
- done: ⬜ **Church health lines for the care robot**
- done: ⬜ **Pastoral care's browser tests are unsteady on GitHub**
- add under Phase 2 – People and pastoral care: ⬜ **The two Church health lines about pastoral care reminders last only until the robot's next run** (Opus, small): `robotStatus/care` is written afresh every hour, so a reminder that failed at 07:00 is gone from Church health by the 08:00 run. Let the robot keep the day's counts (the same is true of roster reminders).
- add under Phase 2 – People and pastoral care: ⬜ **Settings → Pastoral care shows a pastor settings the database does not let them change** (the times, the load, the map, months): since 24 Dec 2026 they are told it was not saved and the box goes back; show those boxes to read only.
