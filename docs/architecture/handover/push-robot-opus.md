# Phone notifications: what the robot may read and write, and the order (from step push-data-opus)

For step 5 (`robot/push-send.js`, `robot/push-queue.js`, `robot/roster-reminders.js`). Nothing in `robot/` has been changed yet: with notifications on, the reminder robot does exactly what it did.

**What the rules allow the robot**
- `pushTo`: get one, or a list of **at most 30 with `limit` in the question** (`__name__ IN` up to 30 ids and `limit: 30`; without the limit it is refused – `byIds` in `robot/remind-kit.js` sends none today). Open only people about to be nudged.
- `pushTo` update: **only `subs`, only with entries taken out**, the rest in the same order. Not `updatedAt`, nor anything else. Use the record's update time as the condition, so a device added meanwhile is not lost.
- `pushQueue`: read and delete. A note is `{ to: [person ids], due: ms or 0, at: time }`, its id the message's. It never says who sent it: `to` can hold the sender only when the message itself went to them too.
- `turnReminders`: unchanged. Claim a nudge in `mail` as `Remind.noteItem(Remind.PUSH_KINDS[kind], person)` (`pnudge`, `pfirst`, `plast`, `pday`, `pask`) before sending, `v` one up, as for an email. At most 30 entries a list.

**Sending**
- Take an entry apart only with `Push.read`; null means leave it alone. It accepts only the browsers' own services, so nobody can point the robot at another computer. `Push.stale(entry, now)` (12 months): take it off, send nothing.
- `Push.wants(record, 'r' | 'm' | 'c')`. For a queue note the kind is `Push.kindOf(message id)`: pastoral care's own (`pc_…`) are `c`, all others `m`, also messages about a roster.
- Skip a message's nudge when `Push.skipped(max(at, due), seen)` for that person. Leave a note whose `due` is still to come in the queue. One nudge per person per run.
- The log is public: counts only. Never an address, not even the service's name beside a person.
- A message to the church office (`kind: 'office'`) lists nobody, so it has no queue note and brings no nudge yet. The owner, 25 Dec 2026: these are to nudge the office too – built in Round 10, nothing of it is here.
- A message can be taken back or deleted before the robot comes (taken off the roster, or Sent → Delete); its queue note stays, and the robot may not read the message to see that. The nudge then says a message is waiting when none is.

**The order for one reminder: `Remind.robotWork(data, now)`** with `data.push = { on: { personId: true }, wait: Push.settings(st).wait }` – `on` holds who has a device and wants `r`.
- An item with `push: true` is a nudge; one without is an email or SMS as today (`pickWay`). One item a turn at a time.
- Notes must carry `_updateTime` (the kit's records do): a nudge that went more than 90 minutes late starts the wait when it went. The same for `askWork` (`pask`), whose email never comes later than half-way to `untilMs`.
- **A phone that no longer accepts it** (404 or 410): take the entry off, write `pfirst:p51:push` in the turn's `fail`, and work it out again with that person not in `on`: the email comes in the same run. Another failure: write the same `fail`; the
  email then goes too, and the nudge isn't tried again for that reminder. Never a note to the church office for this.
- **When to read** (`fullDue`, `nearDay`): give both `wait`, so that they know the day before's time and the end of each wait. `mayBeDue(turn, service, cfg, now, offset, Remind.KINDS)` counts the day before. `settled` doesn't know nudges: a turn whose nudge went and whose
  email isn't due stays unsettled, which costs its person's `remindPrefs` and `pushTo` at each full reading – count it, and decide with the person's answer (`accepted` and nudged: done).
  An email that waits after a **late** nudge can fall between two readings; the full reading once a day catches it. Keep its time in `robotStatus/reminders` if that is too slow.
- Order in one run: chains, then nudges, then emails and SMS.
