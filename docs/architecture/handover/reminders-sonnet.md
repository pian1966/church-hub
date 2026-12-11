# Roster reminders – step 7, the screens (for Sonnet, medium effort)

Catch-up plan step 7. The rules and data are built (step 5): read `docs/ROSTERING-PLAN.md` "Reminders" and `docs/POPIA.md` "Roster reminders".
**No rule or store changes**: don't change `firestore.rules`, `js/store.js` or `js/remind.js`. If something seems to need one, stop and write a
handover for Opus. Follow the screen rules in `CLAUDE.md`, check every screen at 390px, and put every word through `T('…')` in the five languages.
Nothing here may add database reads.

## What to build
1. **Me page: "How should we remind you?"** (`js/mod-me.js`, for anyone who serves). Messages are always on (say so). Email on or off
   (`Store.setRemindPrefs(me, { email })`; switching it off while serving soon tells the roster team by itself – say so gently: "The roster team will
   know, so they can phone you"). SMS only when they have **no email address** on People: "Send me an SMS reminder" with plain words that
   it goes to the number on their record, that the church pays for it, and that they can stop it here at any time (`{ sms: true / false }`). With an
   email address, say SMS is only for people without email. Show when they agreed (`smsAt`), and how (`smsHow`: on this page, a team leader, the office).
2. **Recording an agreement for someone without the app**: on a person's page (Administrators, Pastors, Roster coordinators) and in a team
   leader's team list (`Hub.can('rosters.recordSms', teamId)`): "They agreed to SMS reminders" / "They no longer want SMS reminders". A leader passes
   `{ teamId, positionId }` (the role that person has on their team) as the third argument of `Store.setRemindPrefs`. Never show a number to a leader.
   If the person has no mobile on People, say "Ask the office to add their cellphone number".
3. **Settings → Reminders** (`Hub.can('rosters.reminders')`): on or off (`Store.setReminders({ remindOn })` – off until the church switches it on).
   Since 0.147.0 every reminder counts back from the **service's own day** – show "days before", never weekdays. The `rosterConfig/main` fields
   (all through `Store.setReminders`, each kind with its own switch):
   - `nudgeOn` (true), `nudgeBefore` (7, 1–28), `nudgeAt` ('10:00') – "you haven't answered", only to people asked before then;
   - `firstOn` (true), `firstBefore` (4, 1–7), `firstAt` ('10:00') – everyone serving;
   - `lastOn` (true), `lastBefore` (2, 1–7), `lastAt` ('10:00') – people who haven't said yes; then their leader is told;
   - `dayBeforeOn` (true), `dayBeforeAt` ('16:00') – the day before, Messages only (no email, no SMS);
   - `quietFrom` ('20:00'), `quietTo` ('07:00').
   The old `firstDay`, `lastDay` and `nudgeDays` are ignored: never show or write them. `Remind.checkSettings` checks a change before saving;
   `Remind.moments(service, settings)` gives the exact times for an example. **SMS** (only `Hub.can('rosters.sms')` – Administrators): on or off and the
   monthly limit (`Store.setSms({ smsOn, smsLimit })`, 100 to start). Say plainly what each does, with an example ("Sun 14 Dec: Sun 7 Dec at 10:00 to
   anyone who hasn't answered, Wed 10 Dec at 10:00 to everyone serving, Fri 12 Dec at 10:00 to anyone who hasn't said yes, Sat 13 Dec at 16:00 a note in
   Messages; Good Friday counts back from Friday"). Mention that someone who never answers can get up to four messages for one service.
4. **Messages**: words for the new roster kinds in `rosterTitle` / `rosterPart` (`js/mod-messages.js`):
   `soon` – "Reminder: you're serving soon" with the turn and Yes / I can't make it while it is unanswered;
   `answer` – "Please answer about serving" with the turn's buttons;
   `unanswered` – "Still to answer" for a leader: the turns, who, Remind them (the existing Remind button);
   (`tomorrow` – the day before – and `remindoff` – someone switched reminders off, to the roster team – already have their words, 0.147.0;
   a `soon`/`answer` message can now list several turns on one day);
   the robot's `cover` and `needed` (from `fromId: 'robot'`, no body, no sender name): show them from the turn and the chain like the ones people send,
   with "Church & Trellis" as the sender.
5. **Church health** (Administrators): a line when reminders by email or SMS failed, when copies are missing or out of date, and when fewer than 10 SMS
   are left this month (from `robotStatus/reminders`, written by the robot in step 6 – show nothing until it exists).

The words that the robot's emails and SMS need are step 6's.
