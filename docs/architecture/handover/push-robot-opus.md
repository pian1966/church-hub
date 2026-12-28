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
- A message to the church office (`kind: 'office'`) lists nobody. The owner, 25 Dec 2026: these are to nudge the office too. Since step push-leavers such a message leaves a note
  with an empty `to` (the rules let no other message have one): its people are `settings.officeReaders`, exactly the Administrators and Pastors who can sign in, kept by Administrators' apps only while notifications are on. No list: nobody.
  The note doesn't say who sent it, so an Administrator or Pastor who writes to the office is nudged too.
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

**From the Architect's read (25 Dec 2026): to settle in step 5, before the robot sends anything**
- **Who has a device** is `record.subs.some(Push.ok)`, never the length of the list. The rules' pattern is matched against the joined list, so it also lets through an empty entry (`''`) and two whole
  entries glued into one string (with or without the comma). Neither is a device and `Push.read` gives null for both; nothing but address letters gets in, and never more than five addresses. Fill `data.push.on` from
  entries that `Push.read` accepts, or a person with such an entry would wait three hours for an email after a nudge that was never sent.
- **Closed by step push-leavers (25 Dec 2026): someone who has left or died must never be nudged.** Any Pastor's app now deletes their `pushTo` in the moment it is recorded, as the owner answered; the rules allow it only while
  the person's own record says so, and `Live.pushSet` never makes a new record for them from a phone that shares their sign-in. The robot needs no look-up of its own.
  Where it does not hold (the Architect's read, 28 Dec 2026): a Pastor without the tick for people whose phone still runs a copy of the app from before this step, and a church whose rules are older than its app. Nothing is deleted
  then and nobody is told; the devices stay until that person's record is changed again (left, then died), they are deleted for good, or the device stops answering. Putting someone back brings nothing back: their phone
  registers again when it is next renewed, with all three switches on. As it was: their `pushTo` goes when an Administrator, or a Pastor with the tick for people, marks them; marked by a Pastor **without** that tick it stays (the rules refuse
  the deletion), while their email copy (`remindTo`) does go, because any Pastor may delete that. A death is often recorded by a Pastor. Before the robot sends: either let any Pastor's app delete `pushTo` as it may
  `remindTo` (no bytes more; the owner's yes is needed, because the plan says an Administrator), or have the robot leave out anyone with no `remindTo` copy and no published scheduled position of a person still active.
  Decide it in step 5's design; do not send before it is settled.
- **Closed by step push-leavers: a queue note is made only in the write that makes its message** (`!exists` of the message in the rule; every way the Store saves a message does so). As it was: a queue note could be written again by the message's sender after the robot has deleted it, and for an old message at any time: another fixed sentence to the same people, with nothing new in Messages and
  nobody able to see who did it. `Live.setDoc` and `careBatch` only ever write the note in the same write as the message, so the rule's "or after it" is not needed: in step 5 add "the message is new in this write"
  (`!exists(pettyRef('messages', id))`, about 45 bytes and one look-up; measure PQ again) – or have the owner accept it.
- **A note that outlives its message** (taken back, or deleted before `due`): one fixed sentence too many. Accept it, or let the sender's app delete the note in the write that deletes the message (a rule and a line in the
  Store). A note whose `due` is days away is the likelier case.
- **Nothing deletes a queue note but the robot.** A church that switches notifications on while the robot is not running (no `PUSH_KEY` secret yet, or the robot stopped) collects one note for every message. The
  robot's first run must not nudge for old ones: delete a note more than a day past `max(at, due)` without sending, and give Church health a count of what is waiting.
- **No queue note, no nudge:** where the note was refused (a church whose rules are older than its app) the message went alone and is never nudged. That is the intended order: the message first.
