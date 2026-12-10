# Roster reminders – step 7, the screens (for Sonnet, medium effort)

Catch-up plan step 7. The rules and data are built (step 5): read `docs/ROSTERING-PLAN.md` "Reminders" and `docs/POPIA.md` "Roster reminders".
**No rule or store changes**: don't change `firestore.rules`, `js/store.js` or `js/remind.js`. If something seems to need one, stop and write a
handover for Opus. Follow the screen rules in `CLAUDE.md`, check every screen at 390px, and put every word through `T('…')` in the five languages.
Nothing here may add database reads.

## What to build
1. **Me page: "How should we remind you?"** (`js/mod-me.js`, for anyone who serves). Messages are always on (say so). Email on or off
   (`Store.setRemindPrefs(me, { email })`). SMS only when they have **no email address** on People: "Send me an SMS reminder" with plain words that
   it goes to the number on their record, that the church pays for it, and that they can stop it here at any time (`{ sms: true / false }`). With an
   email address, say SMS is only for people without email. Show when they agreed (`smsAt`), and how (`smsHow`: on this page, a team leader, the office).
2. **Recording an agreement for someone without the app**: on a person's page (Administrators, Pastors, Roster coordinators) and in a team
   leader's team list (`Hub.can('rosters.recordSms', teamId)`): "They agreed to SMS reminders" / "They no longer want SMS reminders". A leader passes
   `{ teamId, positionId }` (the role that person has on their team) as the third argument of `Store.setRemindPrefs`. Never show a number to a leader.
   If the person has no mobile on People, say "Ask the office to add their cellphone number".
3. **Settings → Reminders** (`Hub.can('rosters.reminders')`): on or off (`Store.setReminders({ remindOn })` – off until the church switches it on),
   the first reminder's day and time (Wednesday 10:00), the last one's (Friday 10:00, only to people who haven't said yes), the nudge after how many
   days (7), quiet hours (20:00 to 07:00). `Remind.checkSettings` checks a change before saving. **SMS** (only `Hub.can('rosters.sms')` – Administrators):
   on or off and the monthly limit (`Store.setSms({ smsOn, smsLimit })`, 100 to start). Say plainly what each does, with an example ("Sun 14 Dec: Wed 10 Dec
   at 10:00 to everyone serving, Fri 12 Dec at 10:00 to anyone who hasn't answered; then their leader is told").
4. **Messages**: words for the new roster kinds in `rosterTitle` / `rosterPart` (`js/mod-messages.js`):
   `soon` – "Reminder: you're serving soon" with the turn and Yes / I can't make it while it is unanswered;
   `answer` – "Please answer about serving" with the turn's buttons;
   `unanswered` – "Still to answer" for a leader: the turns, who, Remind them (the existing Remind button);
   the robot's `cover` and `needed` (from `fromId: 'robot'`, no body, no sender name): show them from the turn and the chain like the ones people send,
   with "Church & Trellis" as the sender.
5. **Church health** (Administrators): a line when reminders by email or SMS failed, when copies are missing or out of date, and when fewer than 10 SMS
   are left this month (from `robotStatus/reminders`, written by the robot in step 6 – show nothing until it exists).

The words that the robot's emails and SMS need are step 6's.
