- ✅ **Rosters: small mends from the second walk-through, first batch** (1 Jan 2027, branch and thread `rosters-walk2-mends-1`, Opus 5.6, effort medium; Rostering G1). "You are only ever
  scheduled at one service a day" on Me → Serving shows only while the church's switch (`settings.rosterDouble`) is on, as Suggest keeps to it only then; what Suggest does is unchanged. The
  round arrow back to the top is never shown over an open window. "May be overcommitted" in To do and Messages names the month in which the reason lies (`RosterCore.overcommittedWhen`), not
  the first month the person serves in. Please check writes dates as people read them. In dark mode the red message can be read. On one person's leave page at phone width, the Why box of an
  adjustment has a line of its own. The demo: a department's leader has their department's list and can write to the people serving, the scheduled positions carry their department, month and
  state, and another person's page no longer shows a volunteer how often they serve (a real volunteer's phone never held it, so nobody in a real church sees more or less). No rules change.

Roadmap:
- add under Rostering – making it the best: ⬜ The roster card's own line "{n} people may be overcommitted" should also count only reasons in the month on screen (`RosterCore.overcommittedWhen`; one line in `js/mod-rosters.js` `summary`)
