# Pastoral care reminders by email – the robot (for Opus, high effort)

**Model: Senior (Opus).** A robot that signs in to the church's database: `MODELS.md` rule 1. This is step 7 of
`claude/pastoral-visits-build-prompts.md` (the project document); the Architect reads your pull request (step 8). It needs the data layer on
`main` (`visits-opus.md`). It can be built beside the screens.

Read first: `docs/PASTORAL-VISITS-PLAN.md` sections 8 to 10, `docs/ROSTERING-PLAN.md` "Reminders", `docs/ROSTER-REMINDERS.md`,
`robot/roster-reminders.js`, and `Visits.schedule`, `robotWork` and `sentence` in `js/visits.js` – every decision is already there and tested.

**No rule change should be needed**: the rules for `careDue`, `careFlags`, `careSent` and the care branch on `remindTo` came with the data
layer and have had the Architect's read. If you find you need one, keep it inside the plan's byte budget, change the rules, the copy in
`tests/fake-firebase.js` and `tests/rules-visits.mjs` together, measure the steps, and say why in the pull request.

## What the robot may read – and nothing else
| It reads | What is in it |
|---|---|
| `settings/church` | the switch `careRemindOn`, quiet hours, `careCoordIds`, `careConcernIds`, `seniorPastorId`, the church's name |
| `careDue/*` (a list) | timetables: lines of `code:date:person`, the people named (`to`), and initials (`ini`). No names, places, care levels or reasons |
| `careFlags/*` (a list) | "a referral is waiting" or "a concern is waiting": an id, a kind, a time |
| `careSent/{month}` | its own notes of what went |
| `remindTo/{person}`, **one at a time, never a list** | that person's email address, the name they go by and their language – only after writing down which timetable it is about (`forTurn: 'care_<timetable id>'`, `forAt` the server's time), only while that timetable names them, only for 10 minutes, and only while the copy still matches People and their choices |

It **never** reads `care`, `visits`, `visitNotes`, `careNeeds`, `careRefs`, `careReturns`, `careTeam`, `careRounds`, `careTally`, `careMonth`,
`careStats`, `people` or anyone's messages: the rules refuse each of them, and a test proves it.

## Messages are not the robot's
Each person's own app writes their reminders in Messages (`Store.careTick`, built with the data layer and shown by the screens). The robot
writes no message at all. So the app and the robot can never both send the same thing: the app only writes Messages, the robot only sends email.
**No SMS in this build.**

## What to build
- `robot/care-reminders.js`, run as a **second step of the existing workflow** `.github/workflows/roster-reminders.yml` (the same hour, the
  same `concurrency` group, the same secrets: `ROBOT_EMAIL`, `ROBOT_PASSWORD`, `GMAIL_USER`, `GMAIL_APP_PASSWORD`). Use `if: always()` so a
  failure of one step does not stop the other. Share the sign-in, Firestore, Gmail and language helpers with `robot/roster-reminders.js`
  (move them to `robot/remind-kit.js` and require them from both; the roster robot's tests must pass unchanged).
- A switch **Settings → Reminders → Pastoral care** (`careRemindOn`, off by default; who may switch it is in the rules already).
  If the Reminders page is not built yet, put the switch under Settings → Pastoral care and say so.
- `tests/care-reminders.test.js` with stand-in servers and `FAKE_MAIL=<file>`, as `tests/roster-reminders.test.js`.
- The setup guide: a section "Pastoral care reminders" in `docs/ROSTER-REMINDERS.md`. There is nothing new to set up – no secret, no
  index – only the switch. Say what each person receives and when, and how to stop it.
- `robotStatus/care`: counts only (`sentMail`, `failed`, `noCopy`, `flags`, `mailWaiting`, `reads`, `state`, `lastRun`), for a Church health line.

## Each run (hourly), in order
1. Sign in. Read `settings/church`. Stop if `careRemindOn` is false or the Pastoral care app is switched off.
2. **Flags, every hour, at any hour** (a concern must not wait for morning; it is an email, not an SMS). List `careFlags`. For each one not
   done and not in `careSent`:
   - a **concern** → every pastor;
   - a **concern about a minister** (`minister`) → the concern contacts (`careConcernIds`) who are not pastors – never a pastor;
   - a **referral** → the coordinator and deputy (`careCoordIds`) and the Rector (`seniorPastorId`).
   The email says only: "A concern is waiting for you in Church & Trellis" or "Someone has let the church know that a person is unwell.
   Please open Church & Trellis." No name, no initials, no detail. The address opens through the church timetable (`care__church`), whose
   `to` always includes these people.
3. **The day's reminders, once a day**: if it is 07:00 or later, outside quiet hours, and `careSent/{month}.day` is not today – list
   `careDue`, read `careSent` for this month and last, and work out `Visits.robotWork(timetables, sent, today)`: what is due today (and
   anything from the last 2 days that never went – older ones are dropped, never sent late), grouped by person.
4. For each person: write the pointer on `remindTo/{person}` (`forTurn: 'care_<id>'` of one timetable that names them, `forAt` by a
   `REQUEST_TIME` transform), then `get` it. Missing or refused: count it (`noCopy`) and go on – never stop the run.
5. **Claim before sending.** Add the person's items to `careSent/{month}` (`sent`: a map keyed `<timetable>_<code>_<date>_<person>`) in a
   commit with a precondition on the document's last update time, so a second run that read the same note is refused and sends nothing.
6. Send **one email for each person**, in their language, from the church's name, with the words from `Visits.sentence`. A failure adds the
   key to `fail`.
7. Set `careSent/{month}.day` to today. Delete `careSent` documents more than 2 months old. Write `robotStatus/care`. Log counts only.

## What an email may say
- **Initials only** – the `ini` of the timetable – with the day. "Visits this week: J.M. (Tue), A.K. (Thu). Open Church & Trellis for the details."
- **Never**: a name, an address, a hospital or ward, a care level, the words ill, hospital, operation, death or bereavement, or anything
  about why. An operation tomorrow is "Please pray for J.M. and make contact tomorrow." A bereavement contact is "A contact with J.M. is
  due next week."
- **Never to a group**, and never the prayer team: a person tells them, from the care list.
- One person's email covers only their own items. The `late3` email to a leader says "A visit to J.M. is still waiting", not who should
  have gone.
- The monthly return and the safeguarding check are about the receiver, so they carry no initials.

| Code | Sentence (English; the five languages are in `js/i18n/visits.js`) | To |
|---|---|---|
| `visit` | Monday: "Your visits this week: J.M. (Tue), A.K. (Thu)." | each visitor |
| `late` | "A visit to J.M. was due yesterday." | the visitor |
| `late3` | "A visit to J.M. is still waiting." | the caring group's leaders or the coordinator; the coordinator and the Rector at care levels 1 and 2 |
| `list` | Monday: "This week's list is ready." | the coordinator and the Rector |
| `contact` | "A contact with J.M. is due next week." | the named visitor, the Rector |
| `round` | "The communion round is next week. The list is ready." | ministers and communion assistants |
| `pray` | "Please pray for J.M. and make contact tomorrow." | the coordinator and the Rector |
| `help` | "You offered to help J.M. tomorrow. Thank you." | the helper |
| `record` | "Did you visit J.M.? Please record it." | the visitor |
| `return` | "Your monthly return is due by the 5th." | each visitor |
| `check` | "Your safeguarding check is due for renewal next month." | the visitor |

## Tests that must pass
- Made-up people with full names, a hospital and a ward in the stand-in data: **none of those words appears** in any email or in the log;
  only initials do.
- A concern about a minister is never emailed to a pastor, even one on the concern list.
- Run twice in the same hour and on the same day: nothing goes twice. Two runs racing on the claim: one is refused.
- A timetable that does not name a person never opens that person's address (the rules; and the robot does not try).
- A closed entry (its timetable is gone) sends nothing. The switch off sends nothing. Quiet hours hold back the day's reminders but not a flag.
- Missing Gmail secrets: nothing is claimed, the log counts what waited, nothing breaks.
- The roster reminder tests still pass, and its reads for a run have not grown.
- Reads: a run with no flags and the day's reminders already sent costs 3 reads or fewer; the daily pass about one for each open entry.

## Finish by telling the owner, in plain words
What each person will receive and when; what the robot reads; that there is nothing new to set up; how to switch it on.
Open a pull request and **do not merge**: the Architect reads it next.

## From the data layer's fixes (11 Dec 2026, 0.147.1; `claude/visits-data-final-read-fable.md`)
- **Flags carry `open`** (true when made, false when dealt with). List `careFlags` with `open == true` (the robot may list them), so the
  hourly run never reads every flag ever raised.
- **A helper's "the day before" reminder can be dropped**: when a named visitor records a visit, their phone rewrites the entry's
  timetable (`careDue/<person>`) from what it can see, and it can't see the needs' helpers. Before the robot relies on those lines, either let
  named visitors and the caring group's leaders read `careDue/<person>` and keep those lines when they rewrite it, or keep each helper's
  reminders in a timetable of their own (`careDue/u_<helper>`). This needs a rule change: write it, and the Architect reads it.
- The daily clean-up now deletes a flag with its visit or referral, and a concern contact's app deletes concerns about a minister that were
  dealt with `visitsKeep` months ago. The robot deletes nothing but its own notes (`careSent`, after 2 months).


---

## What was built (step 7, 17 Dec 2026, 0.158.1, branch `visits-robot-opus`; Opus 5.5, effort high)
**No change to `firestore.rules`.** The rules on `main` already allow everything the robot does (another job, "One shape for notes",
step N1, holds the rules queue).

- `robot/care-reminders.js`, the second step of `.github/workflows/roster-reminders.yml` (`if: always()`, the same secrets). Each run as
  this brief says, with these choices:
  - **Who is a pastor**, for a concern: `settings.ministers` (the Pastors, kept by Administrators' apps), the only list of pastors the
    robot may read. A concern about a minister goes to `careConcernIds` minus those pastors and minus the Rector – and **to nobody while
    `settings.ministers` is missing or empty**, so a pastor on the concern list can never be emailed by mistake (counted, and the log says
    why). All of it is `Visits.flagTo` (pure, tested).
  - **Quiet hours** come from `rosterConfig/main` (`quietFrom`, `quietTo`: Settings → Reminders), not `settings/church`, where they are
    not kept. It is read only when the day's pass is about to run, so a quiet hour still costs 3 reads.
  - **The day's pass** uses a new pure `Visits.robotDue(timetables, sentKeys, today, 2)`, not `robotWork`: it keeps which timetable each
    reminder comes from (for its initials and its key), and a key that includes the timetable – two entries can give the same person
    `contact:2027-03-09:p5` on the same day, and `robotWork`'s "sent" list of raw items would send only one of them. Window: today and the
    2 days before (`robotWork` keeps 7, for Messages). `robotWork` is unchanged.
  - **"Your visits this week"** comes from the entries' timetables: those whose `due` falls this week and whose `late` line names the
    visitor (`Visits.visitWeek`): "Your visits this week: AK (Tue)". A visitor with none that week gets no email; the item is still noted.
  - **The Monday list** says "This week’s list is ready." in an email: `Visits.SENTENCES.list` names care levels 1 and 2.
  - **A referral** says "Someone has asked the church to make contact with a person. Please open Church & Trellis." – not "unwell".
  - **Flags** older than 31 days are not emailed (the notes of what went are kept 2 months, so none can go twice); flags are listed with
    `open == true`.
  - **Claims**: `careSent/{month}.sent` (a map of keys, `flag_<id>_<person>` for flags), written with the note's update time as a
    precondition; refused → read again once, send only what is still unclaimed. A write whose answer is lost is read back once (as F2 of
    the roster read). A Gmail sign-in that fails or is missing claims nothing; `day` is then not set when Gmail failed, so the next hour
    tries again.
  - `robotStatus/care`: `sentMail`, `failed`, `noCopy`, `flags`, `mailWaiting`, `reads`, `state`, `lastRun`.
- `robot/remind-kit.js`: the roster robot's sign-in, database, Gmail and words, moved unchanged; both robots require it. The roster
  robot's 106 tests pass unchanged, and its reads did not change.
- **The app** (`js/store.js`, `js/mod-settings.js`, `js/mod-rosters.js`):
  - Settings → Reminders → **Pastoral care reminders** (`careRemindOn`, off). Shown to whoever has `visits.settings` (Administrators,
    Pastors with the settings tick, the coordinator, the Rector – the rules agree); someone without roster reminders sees only this panel.
    Such people can now open Settings at all (before, `render` turned away the coordinator even from Settings → Pastoral care).
  - **Address copies for care**: the robot can only email someone with a `remindTo` copy, and until now copies were made only for people
    on a roster while roster reminders were on. With `careRemindOn`, `Store.careTick` keeps the person's own copy, and on an
    Administrator's, Pastor's or Roster coordinator's app the copies of everyone in the `to` of the timetables it can work out (a Pastor's
    app sees every open entry) and of whoever `Visits.flagTo` names. A people change re-syncs a copy when either kind of reminder is on.
  - **A bug found and fixed:** `careTick` passed `settings.ministers` (`{ id, name }`) as minister ids, so `careDue/_church` held
    `[object Object]` and the rules refused it – in a live church the church's timetable was never written, and the robot could not have
    reached anyone about a flag (nor sent the Monday list or the round). It now passes the ids. Proved by `tests/app/visits.js`.

## The open issue: a helper's "the day before" line – proved, not fixed
**Fixed in step 7b by Way 1** (the Architect's choice, `claude/visits-robot-read-fable.md` V4): `Store.careNeedsFor` in `careFollow`; no
rules change; the browser check is turned round. What follows is the brief as written.

**Proved** by `tests/app/visits.js` ("OPEN ISSUE, proved"), against the rules' copy: a Pastor names a helper on a need – the entry's
timetable gets `help:<day before>:<helper>` and the helper in `to`. Then the named visitor (not the group's leader) records a visit; her
phone holds no needs (`plan()` asks for needs only for the team and group leaders), so `careDueOp` rewrites the timetable without the
helper's line and without the helper in `to`. The robot then sends the helper nothing, and could not open their address if it tried. The
line comes back only at the next write of that entry by a Pastor, the coordinator or the group's leader.

The robot itself needs no rules change. Fixing the timetable does need one of these (the owner or the Architect chooses):

**Way 1 – no rules change (recommended, but check it on the emulator first).** In `careFollow` (write 2 of a visit), on a phone that is
not the team's and does not lead the entry's group, first ask for that person's open needs – `careNeeds where pid == <person> and done ==
false` – and pass them to `careCtx` before `careDueOp`. The rules already let a named visitor read those needs (`careNeeds` read:
`pcNamed(w, pcEntry(n.pid))`). Whether Firestore accepts the *list* depends on it proving that rule from the query's `pid ==` filter; the
emulator settles it (`tests/rules-visits.mjs`: "a named visitor can list the open needs of their own person, not another's"). One read
more per visit recorded by such a visitor. If the emulator refuses the list, use Way 2.

**Way 2 – a rules change: 187 bytes of text** (compiled size: run the rules lab). Let named visitors and the entry's group leaders read
that entry's timetable, and keep its `help` lines when they rewrite it. In `firestore.rules`, `match /careDue/{id}`, replace

```
      allow read: if robot() || (signedIn() && (pcTeam(pcWho()) || own(pcWho())));
```
with
```
      allow read: if robot() || (signedIn() && (pcTeam(pcWho()) || own(pcWho()) || (!id.matches('u_.+') && id != '_church' && exists(/databases/$(database)/documents/care/$(id)) && (pcNamed(pcWho(), pcEntry(id)) || pcLeads(pcWho(), pcEntry(id).get('forGroup', ''))))));
```
and in `js/store.js` `careFollow`, on such a phone, `get` `careDue/<person>` first and carry its `help:` lines (and their helpers in `to`)
into the new timetable. The same rule in `tests/fake-firebase.js` (`careDue` read), and in `tests/rules-visits.mjs`: a named visitor and
the group's leader may get that entry's timetable, not another's, not `_church` and not someone's `u_`; then turn the browser check round.
Steps: the read gains up to two look-ups (`care/<id>` and the group); measure with `tools/rule-steps.mjs`.

Either way, if helpers' lines ever also go on the helper's own timetable (`careDue/u_<helper>`), `Visits.robotDue` must email the same
`help` line once (today the key includes the timetable, so it would go twice).

## Still for later (not this step)
- Church health lines from `robotStatus/care` (counts are written; nothing shows them yet).
- `Store.setSettings` returns nothing, so `js/visits/settings.js` `put` and `js/visits/team.js` stop with an error after saving (the
  setting is saved; "Saved." is not shown). Found here, not changed.
- Someone who helps with pastoral care but serves on no roster has no "By email" choice on their Me page; the email tells them to ask
  the church office.
