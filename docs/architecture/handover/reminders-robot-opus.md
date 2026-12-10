# Roster reminders – step 6, the robot (for Opus, high effort)

**Built in 0.145.8** (`robot/roster-reminders.js`, `.github/workflows/roster-reminders.yml`, `tests/roster-reminders.test.js`, `docs/ROSTER-REMINDERS.md`);
what it does now is in `docs/ROSTERING-PLAN.md` "Reminders", "The robot". This brief is kept as the record of what was asked.

Catch-up plan step 6. Step 5 (rules, data, pure rules) is built: read `docs/ROSTERING-PLAN.md` "Reminders" first – it says exactly what the
robot may read and write – then `js/remind.js` (the decisions are already there and tested), `robot/event-mail.js` (the same kind of robot:
REST sign-in, Firestore REST, Gmail with an app password, stand-in servers and `FAKE_MAIL` for tests) and the "Roster reminders" section of
`firestore.rules`. The owner's answers are in the doc "Rostering catch-up plan", section "Owner's answers (9 Dec 2026)".

**No rule changes should be needed.** If one is, change `firestore.rules`, the copy in `tests/fake-firebase.js` and `tests/rules-rostering.mjs`
together, and say why in the pull request. One that is *not* allowed yet: a message to team leaders on the prompt date ("Ask your team for dates
they are away"). The Home card already does that job; if the robot should send it too, add a rule like `robotNote` (no words of its own, one id per
date and team, only to that team's leaders or the roster team) with tests.

## What to build
- `robot/roster-reminders.js` and `.github/workflows/roster-reminders.yml`: hourly (minute 0 is busy on GitHub: pick another), `concurrency` so two
  runs never overlap, `TZ: Africa/Johannesburg`. Secrets: `ROBOT_EMAIL`, `ROBOT_PASSWORD` (the robot's sign-in, as the Elvanto and event robots),
  `GMAIL_USER`, `GMAIL_APP_PASSWORD`, `BULKSMS_TOKEN_ID`, `BULKSMS_TOKEN_SECRET`; optional `SMS_SENDER` (the church's sender name). Missing
  email or SMS secrets: that way is skipped and the log says so; nothing breaks.
- `docs/ROSTER-REMINDERS.md`: a short setup page for the owner (not technical): what to click, with links, like `docs/EVENT-EMAILS.md`. Include
  making the BulkSMS API token (never the account password), and checking the Gmail robot (the owner hasn't said whether it is set up).
- Tests with stand-in servers (as `tests/event-mail.test.js`) and a `FAKE_SMS=<file>` / `FAKE_MAIL=<file>` that writes what would be sent.

## Each run, in order
1. Sign in; read `rosterConfig/main`, `settings/church`, and `smsUse/<this month>` (the server's month: `Remind.smsMonth`).
2. **Move overdue chains on** (step 1's clock; this happens whether reminders are on or not): list `serveSwaps` where `mode == 'next'`
   (the only list the rules allow), `RosterCore.chainDue` → `RosterCore.chainNext` → update (the rules accept only `movesChain` after `untilMs`).
   Then the message: `cover` to the person now asked, id `chain_<turn>_<number asked>`, or `needed` to `settings.rosterTeam` plus the team's
   `leaderIds`, id `needed_<turn>` – kind `roster`, `fromId: 'robot'`, `fromName`, `title`, `audience`, `body` all `''`, `turns: [turn]`,
   `deliveredBy`/`readBy` `[]`. `get` the id first (allowed even before it exists) and skip it if it is there.
3. Stop here if `remindOn` is false, or if it is quiet hours (`Remind.quiet`).
4. Read published turns (`assignments` **where `state == 'published'`** – a list without it is refused), `services`, `teams`, `positions`,
   `rosterPeriods`, `away`, `remindPrefs`, `turnReminders`. Work out `Remind.robotWork` (reminders) and `Remind.askWork` (email or SMS to the person
   a chain asks now; pass the chains from step 2). Group by person: one email or SMS per person per run.
5. For each person: write the pointer on `remindTo/{person}` – only `forTurn` (one of their turns in this group) and `forAt` = the server's time
   (REST: an update with `updateMask` `forTurn` and a `REQUEST_TIME` transform for `forAt`) – then `get` it within 10 minutes. Refused or missing:
   count it (no copy yet, or out of date) and go on. Then `Remind.pickWay(copy, prefs, cfg, Remind.smsLeft(cfg, used))`.
6. **Claim before sending**: write `turnReminders/{turn}` with the item(s) added to `mail` or `sms` (`Remind.noteItem(kind, person)`), `personId`,
   `teamId` and `date` as the turn and service have them now, and `v` one more than the note you read (1 for a new note). With SMS, the same commit
   must also set `smsUse/<month>.sent` to exactly `old + number of new sms items` (the rules check both, and refuse past `smsLimit` or with SMS off).
   A refusal means another run claimed it, or the limit is reached: don't send.
7. Send. Email: the church's Gmail (as `robot/event-mail.js`), in the person's language (`copy.lang`; the words in English plus the five languages
   in `js/i18n/`, as the event emails do), from the church's name. SMS: BulkSMS REST, `POST https://api.bulksms.com/v1/messages`, Basic auth with
   the token id and secret, numbers in `+27…` form, several messages in one request. Plain characters only, one message (160), e.g.
   "Christ Church: you are serving on Sound, Sun 14 Dec, 10am. Please open Church & Trellis to answer or change." **Never a reason for declining**
   (the robot can't read one) and nothing about anyone else.
8. A send that failed: add `<kind>:<person>:<mail|sms>` to `fail` (v + 1). Church health (step 7) counts these.
9. Delete notes whose service was more than 30 days ago (the rules allow the robot only those).
10. Write `robotStatus/reminders` with counts only (sent by email, by SMS, failed, copies missing or out of date, SMS left this month) for the
    Church health line, and log the same counts. **Never print names, numbers, addresses or dates** – the log is public.

## Rules that bite (Fable's read of step 5, 10 Dec 2026, and the follow-ups 0.145.3 and 0.145.4)
- **One write may claim SMS for one person only.** Each note is checked against the month's count on its own, so the rules refuse a commit that
  notes two people's SMS and raises the count by two, but **can't see** one that raises it by one – that would under-count, and only the robot can
  prevent it. One SMS may cover one person's several turns (each of those notes adds its item; the count rises by one). Give each person their own
  commit, and test it with the stand-in servers: a run that sends SMS to two people makes two writes, and the month's count rises by two.
  (`tests/rules-rostering.mjs` already checks the rules' side.)
- A reminder goes one way: an item may not be in both `mail` and `sms` of a note.
- Note entries: letters, digits, `:`, `_`, `-` only, the three lists together at most 2,000 characters. `fail` items are `<kind>:<person>:<mail|sms>`.
- The robot's messages: `createdAt` and `updatedAt`, if sent, only digits and `- : . T Z +` (an ISO date and time, no spaces), at most 40 – or leave them out.
- A turn on a **cancelled** service doesn't open an address.
- The robot reads `rosterConfig/main` only; `rosterConfig/leaders` is refused (it has no need of it).
- `remindPrefs.away` holds text ranges `yyyy-mm-dd~yyyy-mm-dd`: read them with `Remind.awayRanges` (`Remind.robotWork` already does).
- Ids starting `chain_`, `needed_`, `rr_` or `rl_` are kept: nobody else can save a message under one. If a `get` of the robot's own id is refused
  anyway (a message saved before 0.145.3), count it and carry on – never stop the run.

## Watch for
- The robot never reads `people`, `directory`, `contacts`, `blockouts` or `declineNotes`, and never lists `remindTo`: the rules refuse them.
- `Remind.robotWork` already skips declined, draft, cancelled, past, away (from `away` plus `remindPrefs.away`) and anything already noted.
- Firestore's free plan: about 50,000 reads a day. Read the lists once per run and only from today on where a query can say so; count the reads.
  Published turns have no date of their own, so "all published turns" grows for ever and the robot runs hourly: ask for `state == 'published'`
  **and** `periodId >=` this month (the rules allow the extra filter; it needs a composite index – add it to `firestore.indexes.json` if the
  repository has one, or say in `docs/ROSTER-REMINDERS.md` which index to create).
- Names sit inside turns and chains (`coverNames`, `fromName`, `toName`); the robot may read them but must never log them.
