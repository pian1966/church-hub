# Roster reminders – the Architect's read before switching on (catch-up plan step 8)

**Read by the Architect (Claude Fable 5.2), 11 December 2026.** The effort setting this session could see was 30 out of 100, lower than the
"high" this step asks for; the owner was told at the start. Read against main at 0.148.0 (commit `556be1d`, after PR #527). Read only:
no code was changed.

What was read: `docs/ROSTERING-PLAN.md` "Reminders", `docs/ROSTER-REMINDERS.md`, `docs/POPIA.md` "Roster reminders", `js/remind.js`,
`robot/roster-reminders.js`, `.github/workflows/roster-reminders.yml`, `firestore.rules` ("Roster reminders", `rosterConfig`, the roster
messages), the reminder parts of `js/store.js`, the screens of 0.148.0 (`js/mod-me.js`, `js/people/profile.js`, `js/mod-rosters.js`,
`js/mod-settings.js`, `js/mod-messages.js`, `js/health-ui.js`), `reminders-leader-opus.md`, and the three test files.

What was run: `tests/remind.test.js`, `tests/roster-reminders.test.js` and `tests/rules-rostering.test.js` (the rules against the copy)
all pass. The rules were **not** run against the Firestore emulator here (GitHub does that on each pull request). The reminder times
were also worked out by hand for a Sunday and for Good Friday (question 4).

What could not be seen from here: the church's live database, the GitHub secrets, whether the index exists, whether the rules are
published, and how BulkSMS behaves with the church's account.

Verdicts: **fine**, **fix before switching on**, **fix later**. Where it matters, "before switching on" is split into *before email
goes* and *before SMS goes*, because SMS has its own switch.

---

## The short answer (for people who are not technical)

**Safe now**
- Doing the setup in `docs/ROSTER-REMINDERS.md` (Gmail app password, BulkSMS token, the secrets, the index, the trial run). Nothing is
  sent while reminders are switched off.
- The reminders inside the app (Messages). Each person's own app writes them to that person only. Nothing found that sends one to the
  wrong person, or twice.
- Who can see what. A team leader never sees a cellphone number or an email address. Nobody without the right role can change another
  person's choices or point a reminder at another address.
- The robot's public log. It shows counts only.
- The Roster coordinator's new page in Settings. It opens Reminders and nothing else.
- The church's words. No "turn" on any reminder screen, email or SMS.

**Must be fixed before email reminders go to the whole church** (one piece of work for Opus)
1. **Someone who has left or died can still be emailed** if they are still on a published roster (R1).
2. **A run that stops half-way can lose reminders without telling anyone**, and the trial run never tests the Gmail password, so a
   wrong password would lose the first batch of reminders (R2).
3. **Scheduled positions made before about 8 December may get no email at all** once the index is made (R3). Opus fixes; an
   Administrator may need to press one button afterwards.

**Must be fixed before SMS is switched on** (SMS has its own switch, so this does not hold up email)
4. **A team leader's list cannot tell who already agreed or who said stop**, so one wrong tap can switch SMS back on for someone who
   stopped it (R4). Opus.
5. **Under-18s can agree to SMS for themselves** (R5). The owner decides; then a small change.

**Can wait** (R6 to R14): the two smaller leader limits, days away saved before 9 December, some wording, the Settings example in
unusual set-ups, Sesotho for the emails, how many database reads the robot uses, and other time zones. Sonnet or a light model for
words and guides; Opus for anything in `js/store.js`, the rules or the robot.

**The owner** (in this order): do the setup while reminders are off; have Opus do the fixes above; tell the church what is coming;
switch on early in a week; look at the robot's log and at Church health the same day. The full list is at the end.

---

## The eight questions

### 1. Can anyone receive a reminder they did not agree to?

| What was checked | Verdict | Where |
|---|---|---|
| Email on or off. Email is on until the person switches it off. This is the church's decision, written down in `docs/POPIA.md` (legitimate interest; every email says how to stop). Once switched off, the robot's copy of the address is deleted and the rules refuse to open one. | fine | `js/remind.js` 304–309, 319–324; `firestore.rules` 805 |
| SMS only without an email address. Checked three times: the copy holds a number only when People has no email, the rules accept only that, and the robot picks SMS only when the copy has no email. | fine | `js/remind.js` 306–307, 321; `firestore.rules` 806 |
| The agreement record. Who, when (the server's time) and how are forced by the rules; withdrawing keeps the earlier record. | fine | `firestore.rules` 770–779 |
| Stopping. The person stops on their Me page; the office can stop it for them. | fine | `js/mod-me.js` 268–286; `js/people/profile.js` 310–318 |
| The monthly SMS limit. The rules refuse to count past it, refuse while SMS is off, and every SMS must be counted in the same write that claims it. | fine | `firestore.rules` 851–855, 873–875 |
| **Someone who has left or died.** | **fix before email goes** | R1 |
| **A leader's tap switching SMS back on after the person stopped it.** | **fix before SMS goes** | R4 |
| **Under-18s agreeing to SMS themselves.** | **decide before SMS goes** | R5 |
| The Settings page says email goes "when they have chosen it on their Me page". Not so: email is on unless switched off. | fix later (words) | R10 |

### 2. Can a team leader, or anyone without the right role, see or change a cellphone number, an email address, or another person's choices?

**Fine.**
- People records are read only by staff and by the person (`firestore.rules` 258). A team leader with Member access reads neither.
- The robot's copy of an address (`remindTo`) is read only by the person and by the robot, one at a time (`firestore.rules` 826, 830–831).
  Nobody can list them. A copy is accepted only if it is exactly what People says (802–809), so nobody can point a reminder elsewhere.
- A leader's list shows names and a button, never a number or an address (`js/mod-rosters.js` 1641–1659).
- Choices (`remindPrefs`): changed by the person, the office (Administrators, Pastors, Roster coordinators), and, for the SMS agreement
  only, a leader of a team the person serves on (`firestore.rules` 783–792). A leader cannot touch email on or off.
- Two small things, both **fix later**: a leader keeps reading a person's choices (email on or off, dates away) after that person leaves
  the team, because the record still names the team (`firestore.rules` 793). And the rules let the office switch someone's email
  reminders back on; no screen does it today and the audit log records it, so it is only worth knowing.

### 3. Can the robot send twice, send outside quiet hours, miss "away", or count SMS wrongly?

| What was checked | Verdict | Where |
|---|---|---|
| Sending twice. Each reminder is claimed on the scheduled position before it is sent. Two locks: the note's counter must go up by exactly one (`firestore.rules` 859), and the write names the version it read (`robot/roster-reminders.js` 282). A second run, or two runs at once, is refused and sends nothing. One reminder never goes both by email and by SMS (860). | fine | as shown |
| Quiet hours. The robot stops at the start of a run inside quiet hours, and no reminder time is ever worked out inside them. | fine | `robot/roster-reminders.js` 380; `js/remind.js` 86–96, 281 |
| **Claimed but never sent.** | **fix before email goes** | R2 |
| **Positions the robot never sees.** | **fix before email goes** | R3 |
| "Away": approved leave and days away saved since 9 December are respected. Days away saved before that are not copied for the robot. | fix later | R6 |
| SMS count. It counts claims, not deliveries: if BulkSMS refuses a batch, those SMS are still counted. That errs on the cheap side. One SMS covering two positions counts once. | fine | `robot/roster-reminders.js` 285–290, 304–307 |
| The public log. Counts, and for errors only the HTTP number and Google's status word. Sending errors are never printed. The test checks the log for names, numbers, addresses, dates and ids. | fine | `robot/roster-reminders.js` 55–63, 353–376, 415; `tests/roster-reminders.test.js` 178, 219 |
| Database reads. Each run with reminders on reads every published position from this month onward, everyone's choices and every note. | fix later, watch on day one | R12 |

### 4. Do the Settings → Reminders example and the "up to four messages" line match what `js/remind.js` really does?

**Fine with the church's settings as they are; fix later for unusual ones.**

Worked out with `Remind.plan` for a 10:00 service, default settings:

| | Nudge | First | Final | Day before |
|---|---|---|---|---|
| Sunday 13 Dec 2026 | Sun 6 Dec 10:00 | Wed 9 Dec 10:00 | Fri 11 Dec 10:00 | Sat 12 Dec 16:00 |
| Good Friday 26 Mar 2027 | Fri 19 Mar 10:00 | Mon 22 Mar 10:00 | Wed 24 Mar 10:00 | Thu 25 Mar 16:00 |

The example on the page (`js/mod-settings.js` 306–312) gives the same days and times. Someone who has said yes gets two (first, day
before); someone who never answers gets four. Good Friday itself is worked out correctly (`js/mod-settings.js` 295–303).

"Up to four messages" is right for Messages. It leaves out that three of the four also come by email or SMS, so a person who never
answers is contacted up to seven times across the two. See R10 for this and for the settings where the example and the real thing differ.

### 5. Does the Roster coordinator's new access to Settings → Reminders open anything else in Settings?

**Fine.**
- A coordinator's Settings lists only Reminders; any other Settings address falls back to Reminders (`js/mod-settings.js` 85–87, 363).
- The SMS panel is for Administrators only on the screen (332), in the store (`js/store.js` 393–395) and in the rules (`firestore.rules` 435).
- The church's other settings are protected by their own rules, which were not changed.
- One loose end, **fix later** (Sonnet): the address `#/settings/sendemail/…` opens the "send a birthday email" window before checking
  who is asking (`js/mod-settings.js` 743–747). It shows nothing a coordinator cannot already see in People, and it was already so for
  the Rector. Add the same check the rest of the page has.

### 6. Are the church's words right on every screen and in every message?

**Fine.** No "turn" as the roster word on any of the screens of 0.148.0, in the Messages words, the Church health lines, the emails or
the SMS. Left as they are by the earlier decision: code, audit-log lines, and the "Also asked" lines in the help pages (they are there
so that someone who types "turn" still finds the answer).

Small wording points, all **fix later** (R13).

### 7. Should the two leader limits be fixed before reminders go on for the whole church?

- **Limit 1 – a leader cannot send "Remind them": no. Fix later.** The leader sees who has not answered and is asked to speak to them or
  ask the roster team. Nothing wrong happens.
- **Limit 2, first part – a leader's list does not know who already agreed: fix before SMS is switched on.** It does not hold up email.
  See R4, which also corrects the handover note: recording twice is not "a no-op", the database refuses it and the leader sees
  "Couldn't save it".
- **Limit 2, second part – the list cannot hide people who have an email address or no number: fix later, and the owner decides first**,
  because the fix tells a leader whether someone has an email address or a cellphone number on record.

How to fix each is under R4 and R7.

### 8. What must the owner do first, and is `docs/ROSTER-REMINDERS.md` plain enough?

The steps are at the end of this page. The guide is plain enough to follow: each step says what to click and gives the address.
Six things to put right in it (R14), the main one being that it stops at the trial run and never says "now switch reminders on, and
this is what happens in the first hour".

---

## Findings

### R1 – fix before email goes. Someone who has left or died can still be emailed
The robot cannot read People (on purpose), so it cannot know that someone has left or died. It relies on their scheduled positions
being gone. They are not always gone:
- When a **Pastor** records a death, the positions stay until an Administrator finishes ("The church office will finish taking them off
  rosters", `js/people/edit.js` 623–637). When an Administrator records it they go at once.
- **Mark as left** never removes them (`js/people/edit.js` 647–651). Church health only counts them, weekly, three weeks ahead.
- Nothing checks the person when the address copy is made or opened: `Remind.copyFor` (`js/remind.js` 319–324), the roster team's
  copies for everyone serving in the next 8 weeks (`js/store.js` 485–494), and `okCopy` in the rules (`firestore.rules` 802–809).

*Case:* the quarter's roster is published. In February the Rector records a death on a Friday evening. On Saturday at 10:17 the robot
emails "Dear …, you haven't answered yet" to the address the family now reads.

*Fix (Opus, small):*
- `firestore.rules` `okCopy`: also require that the person is still active (`p.get('active', true) != false`). The People record is
  already fetched there, so it costs no extra step. This closes it at once whoever records the death or the leaving.
- `js/remind.js` `copyFor`: return nothing for someone who is not active, so the next app to sync deletes the copy.
- `js/store.js`: when a person is marked as left or as having died, delete their copy (`remindTo`) in the same action.
- Tests: `tests/rules-rostering.mjs` (the robot cannot open, and nobody can write, a copy for someone not active), the copy of the
  rules in `tests/fake-firebase.js`, `tests/remind.test.js`.
- The rules change, so they must be published again once merged (the two links are in the owner's steps).

### R2 – fix before email goes. A run that stops half-way loses reminders silently; the trial run does not test the Gmail password
The robot claims **everyone's** reminders first, then sends them all (`robot/roster-reminders.js` 264–297, then 299–308).
- If the run stops between the two, everything claimed so far is marked as sent and is never sent or retried, and is not counted as
  failed. It stops on any database answer that is not a plain refusal (lines 239, 241, 288 with 111): the daily read allowance being
  used up, a short outage, a dropped connection.
- The trial run in the guide happens while reminders are off, so it never signs in to Gmail. The robot only checks that the two Gmail
  secrets exist (line 333). A mistyped app password is found out only when the first real batch has already been claimed; every one
  then fails and none is retried.

*Fix (Opus):*
- Claim and send one person at a time (email), or keep the batch but always go on to send what was claimed when a later claim fails.
- Treat "allowance used up" and server errors while claiming as "stop claiming now", not as a crash.
- Before claiming anything, check the Gmail sign-in (nodemailer `verify()`) and the BulkSMS token; if either fails, count those as
  waiting (not claimed), say so in the log, and let the trial run do this check even while reminders are off.
- Tests: `tests/roster-reminders.test.js` – a database error on the third person (the first two still get theirs, the third is not
  claimed); a Gmail sign-in that fails (nothing claimed, the log says so).

### R3 – fix before email goes. Older scheduled positions the robot never sees
The robot asks the database for positions where `state` is published **and** `periodId` is this month or later
(`robot/roster-reminders.js` 383). A record without those boxes is not found by such a question.
- Positions made before drafts were built (0.138.2, about 8 December) have neither box. "Prepare the rosters" fills in `state` only
  (`js/store.js` 1357–1373), never `periodId`.
- Before the index is made, the robot's fallback keeps positions with no `periodId` (line 387). After the owner makes the index (step 5
  of the guide) they drop out. So making the index can quietly stop emails for older positions.
- If "Prepare the rosters" was never run, older positions have no `state` and are missed either way.
- The app is not affected: Messages reminders treat a missing `state` as published.

A position gets both boxes when it is made now, or when the roster team next saves it. So this mostly concerns rosters made before
8 December for dates still to come.

*Fix (Opus):* make "Prepare the rosters" fill in the month (`periodId`) and the team as well for positions on services still to come,
safe to run again, and have an Administrator run it once. Test: `tests/app/rostering.js` (after preparing, every coming position has
both), and a robot test with a published position that has no `periodId` and the index in place.

### R4 – fix before SMS goes. A leader's list cannot tell who agreed or who stopped
- A leader's app loads only the leader's own choices (`js/store.js` 2022), so after a reload the list shows "They agreed to SMS
  reminders" for everyone on the team (`js/mod-rosters.js` 1641–1659), including people who stopped SMS themselves.
- The rules let a leader record a new agreement after any withdrawal (`firestore.rules` 770–774, 791). There is no "are you sure".
  One wrong tap switches SMS back on for someone who stopped it on their own Me page.
- After a reload the leader has no way to stop an agreement they recorded. Someone who tells their leader "please stop" has to go to
  the office or their Me page.
- Recording twice is refused by the database and the leader sees "Couldn't save it" (the handover note calls it harmless).

*Fix (Opus, with the screen for Sonnet):*
- Store: a leader's listener on `remindPrefs` where `smsTeam` is one of their teams (near `js/store.js` 2022), and the same in `plan()`
  and in `tests/fake-firebase.js`. The rules already allow this read.
- Rules: a leader may not record a new agreement when the last withdrawal was made by the person themselves (`smsOffBy` is one of the
  person's own sign-in); then only the person or the office may. Tests in `tests/rules-rostering.mjs`.
- Screen: show "Agreed" and the stop button from what was loaded, and ask once before recording ("Did they tell you themselves?").
- Until this is done, the quickest safe step is to keep SMS switched off (it is off today), or hide the leader's list.

### R5 – decide before SMS goes. Under-18s can agree to SMS for themselves
The Me page offers "Send me an SMS reminder" to anyone who serves, has no email address and has a number
(`js/mod-me.js` 268–286); the rules do not look at age (`firestore.rules` 770–774). South Africa's privacy law treats a child's
information more strictly, and elsewhere in the app under-18s are handled separately. This is a question for the owner, and not legal
advice: should an under-18's SMS agreement be recorded only by the office, with a parent's or guardian's say-so? If yes: hide the
button for under-18s (Sonnet) and refuse it in the rules for `me` and `leader` (Opus).

### R6 – fix later. Days away saved before 9 December are not passed to the robot
The robot cannot read days away (they hold reasons), so each person's dates are copied beside their choices whenever a day away is
saved or deleted (`js/store.js` 496–504, 510). Nothing copies the ones that already existed, and the 15-minute tick does not either
(530–545). Messages reminders are right, because the app reads the days away itself.
*Fix (Opus):* in the tick, bring the person's own dates up to date, and the roster team's app does it for people serving in the next
8 weeks.

### R7 – fix later. The two smaller leader limits
- **"Remind them" for a leader** (limit 1). Rules: a new check beside `leaderTells` (`firestore.rules` 1022–1034) allowing `remind`
  from a leader for one published, unanswered position of one person on a team they lead, with a kept id such as
  `lr_<position>_<day>` so it can go once a day. Mirror in `tests/fake-firebase.js` and `tests/rules-rostering.mjs`, count the steps
  with `tools/rule-steps.mjs` (a roster message is already near the limit), then show the button in `unansweredPart`
  (`js/mod-messages.js` 156–165). Opus, then Sonnet.
- **Has an email address / has a number in the team's list** (limit 2, second part). Only after the owner says yes, because a leader
  then learns whether someone has an email address or a cellphone number on record. Opus.

### R8 – fix later. A copy of an address that no device puts right
Each device remembers what it last wrote and does not write the same thing again (`js/store.js` 461–471). If the office switches
someone's email back on from a device that wrote the same copy before, the copy stays deleted until the person opens their own app.
The robot counts it and Church health shows it, and nothing is sent wrongly. *Fix (Opus):* forget the memory for that person when
their choices change.

### R9 – fix later. "Tomorrow" on the day itself
The day-before note is written by the person's own app when it is next opened. Someone who opens the app on Sunday morning gets
"Tomorrow, Sun 14 Dec, you are serving at 10:00" on Sunday (`js/remind.js` 169–176, 222–227; `js/store.js` 514–522, 536–538). The same
happens if the day-before time is set inside quiet hours: it moves to 07:00 on the day. *Fix (Sonnet, with a test):* say "Today" when
it is written on the service's day.

### R10 – fix later. The Settings page in unusual set-ups, and two sentences
- The page accepts any order of days. `js/remind.js` then drops a reminder that would come before the one ahead of it (157–161): with
  the nudge at 3 days and the first at 4, someone who has not answered never gets the first reminder. The example still lists all four
  (`js/mod-settings.js` 306–312). *Fix (Sonnet):* refuse an order that drops one, or build the example from `Remind.plan`.
- Quiet hours set to the same time at both ends means no quiet hours at all (`js/remind.js` 88). The page does not say so.
- "…by email or SMS when they have chosen it on their Me page" (`js/mod-settings.js` 316): email is on unless switched off. Suggested:
  "…by email unless they switch it off on their Me page, and by SMS only if they agreed."
- "Someone who never answers can get up to four messages for one service" (328). Suggested: "…up to four reminders for one service;
  three of them also come by email or SMS."

### R11 – fix later. A late first reminder
The guide says nobody gets the 4-days-before reminder on the day before (`docs/ROSTER-REMINDERS.md` 101–102). For someone who said yes
that is not so by email: if the robot was down, or the person was added late, the first reminder goes whenever the robot next runs,
up to the morning of the service (`js/remind.js` 169–176). That is useful for someone added late. Correct the sentence in the guide.

### R12 – fix later; watch on the first day. Database reads
With reminders on, every run outside quiet hours reads every published position from this month onward (a whole quarter once it is
published), all choices and all notes (`robot/roster-reminders.js` 383–396), about 13 times a day. As a rough estimate for a quarter's
roster this could be 10,000 or more reads a day out of the free plan's 50,000; the true number is printed at the end of each run
("Database reads this run"). *Fix (Opus):* ask only up to the month that the longest reminder can reach, and skip the large reads in
hours when nothing can fall due.

### R13 – fix later. Words
- Sesotho: the six email and SMS lines are still missing from `js/lang/st.js`, so Sesotho speakers get them in English (already on
  the roadmap; light model).
- "You are serving on Reader" reads oddly; the day-before note says "as Reader". Use "as" in the email and SMS line too
  (`js/i18n/rosters.js` 735).
- The first reminder in Messages says "You are serving soon. Please say if you can:" even to someone who already said yes
  (`js/mod-messages.js` 201).
- The robot's log says "published turns" (`robot/roster-reminders.js` 373) and the guide quotes it (`docs/ROSTER-REMINDERS.md` 83).
  Only the owner reads it, but it is the one place the old word is still shown.
- The isiZulu, isiXhosa and Sesotho lines still need a fluent speaker (already on the roadmap).

### R14 – fix later (light model). `docs/ROSTER-REMINDERS.md`
1. Add a last step: **switch reminders on** (Settings → Reminders), what happens in the first hour (see the owner's steps below), and
   that someone on the roster team should keep Church & Trellis open for a few minutes afterwards so the robot's copies of addresses
   are made.
2. Add how SMS starts: an Administrator switches it on and sets the limit; people then agree on their Me page or through the office.
3. Step 4 says the rules "came in version 0.145.5". They have changed since. Say "the latest rules".
4. Step 6.5 says "once that line is built". It is built (0.148.0).
5. Step 5 quotes the log's "published turns" (see R13).
6. "Another time zone" is not true yet: the robot works on South African time whatever `TZ` says, because it never passes the church's
   clock to `js/remind.js` (`robot/roster-reminders.js` 343, 380, 404). This does not affect Christ Church Howick. **It must be fixed
   before a church outside South Africa's time zone uses reminders** (Opus).

---

## What the owner does, in order

1. **Leave reminders switched off for now.**
2. **Do the setup in `docs/ROSTER-REMINDERS.md`, steps 1 to 6.** It is safe while reminders are off. Skip step 1 if event emails already
   work. Skip `SMS_SENDER`: the church's BulkSMS account has no sender name. The trial run should say "reminders are off".
3. **Ask Opus to fix R1, R2 and R3** (and R4 if SMS is wanted soon). When it is merged, check the rules were published. If they must be
   published by hand:
   - the rules file: https://raw.githubusercontent.com/pian1966/church-hub/main/firestore.rules
   - the Firebase rules page: https://console.firebase.google.com/project/church-hub-7ec02/firestore/databases/-default-/security/rules
4. **If Opus's fix for R3 asks for it, an Administrator presses "Prepare the rosters" once more.**
5. **Run the trial again** (the guide's step 6). After the R2 fix it also tests the Gmail password.
6. **Tell the church before the first email arrives**: reminders are coming, and under Me → Serving → "How should we remind you?"
   each person can switch email off.
7. **Switch reminders on early in a week** (Settings → Reminders → Switch reminders on), and keep Church & Trellis open for a few
   minutes. What to expect at the robot's next run (17 minutes past the hour, between 07:00 and 20:00): everything already due for
   services in the coming days goes at once. On a Monday that is a "you haven't answered yet" email to everyone who has not answered
   for the coming Sunday. From Wednesday it would also be the first reminder to everyone serving.
8. **The same day, look at two places**: the robot's log (GitHub → Actions → Roster reminders) for the counts and the "Database reads
   this run" line, and Church health on the Administrator's Home for "could not be sent" or "address is missing".
9. **SMS, later**: decide R5; have R4 fixed; then an Administrator switches SMS on in Settings → Reminders and sets the monthly limit.

## Who fixes what

| | What | Who |
|---|---|---|
| R1 | Left or died: the copy, the rules, the tests | Opus |
| R2 | The robot: claim and send safely, test Gmail and BulkSMS first | Opus |
| R3 | "Prepare the rosters" fills in the month; run it once | Opus, then an Administrator |
| R4 | The leader's SMS list and the rule after a withdrawal | Opus (store, rules), Sonnet (screen) |
| R5 | Under-18s and SMS | The owner decides; Sonnet (screen), Opus (rules) |
| R6, R8 | Days away from before 9 December; a copy nobody rewrites | Opus |
| R7 | "Remind them" for a leader; email/number yes-or-no in the list | Opus, then Sonnet; the owner says yes to the second first |
| R9, R10 | "Today" for a late day-before note; the Settings example and two sentences | Sonnet |
| R11, R13, R14 | The guide and the words | A light model (Sesotho); Sonnet for the English lines |
| R12 | Fewer database reads | Opus |
| R14.6 | Other time zones | Opus, before a church outside South Africa's time zone uses reminders |
