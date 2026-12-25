- ✅ **Phone notifications, step 5: the robot sends them** (25 Dec 2026, branch and thread `push-robot`, Opus 5.6, effort high): nothing is sent until a church switches notifications on and gives GitHub its key (`PUSH_KEY`); until
  then the reminder robot does what it did, for the same reads. `robot/push-send.js` seals one letter for one device by the web's own standard, with no new package. The reminder robot nudges first and emails after the wait only without an
  answer; a phone that no longer accepts is taken off and the email goes in the same run. The new `robot/push-queue.js` (workflow Phone notifications) nudges about messages every 10 minutes from 07:00 to 20:00, for one read when nothing waits.
  A small free Google script (`tools/robot-timer.gs`) starts both on time, as GitHub's own timer starts an hourly job only a few times a day; it is worth setting up now, for the emails too. The owner's clicks: `docs/PUSH-SETUP.md`. A made-up church of 500
  costs about 20 reads a day more for reminders and about 200 for messages. No rules change, no screen.

Roadmap:
- add under Phase 5 – Communication and calendar: ⬜ Phone notifications: a message to the church office nudges the Administrators and Pastors (needs one line in `js/push.js` and a list kept by `js/store.js`; `docs/architecture/handover/push-robot-opus.md`, last section)
- add under Phase 5 – Communication and calendar: ⬜ Phone notifications: before they are switched on, any Pastor who records a death or a leaver takes that person's phones off (step push-leavers)
