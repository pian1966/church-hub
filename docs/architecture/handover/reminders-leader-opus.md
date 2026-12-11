# Roster reminders – two things step 7 could not do (for Opus)

Step 7 (0.148.0, branch `reminders-screens`) was told not to change `firestore.rules`, `js/store.js`, `js/remind.js` or `robot/`. Two things in the brief
needed one of them, so the screens do the safe part and say so. Decide whether to change them before Fable's step 8 read.

## 1. A team leader cannot send "Remind them"
The **Still to answer** message (`roster: 'unanswered'`, written by `Remind.notice`) goes to a team's leaders. The brief gave it a **Remind them** button
using the existing reminder (`tell(list, 'remind')`, a `roster: 'remind'` message). `firestore.rules` `leaderNote` allows a leader only the kinds
`ask`, `off`, `lead`, `offer`, `joined` and `welcome`; a `remind` falls to the last branch and is refused (the browser check saw
`create messages/…` refused). So **Remind them** shows only for the roster team (`rosters.manage` or `*`); a leader sees who has not answered and a line:
"Please ask them yourself, or ask the roster team to remind them."
To give leaders the button: allow `remind` in `leaderNote` for one turn and one person on their own team (like `ask`, using `leaderTells` or a new check),
mirror it in `tests/fake-firebase.js` and `tests/rules-rostering.mjs`, then show the button for leaders in `unansweredPart` (`js/mod-messages.js`).

## 2. A leader's list cannot know who already agreed to SMS, or who has no email or number
- `Store` loads only a leader's **own** `remindPrefs` (`remindPrefsMe`), although the rules let a leader read a record whose `smsTeam` is their team.
  So after a reload the leader's **SMS reminders for people without email** list (`smsPanel`, `js/mod-rosters.js`) offers **They agreed to SMS reminders**
  again for someone already recorded. Recording twice is harmless (the second is a no-op), and **They no longer want SMS reminders** shows only for
  an agreement recorded in the same session. To fix: a leader's listener on `remindPrefs` where `smsTeam` is one of their teams (`js/store.js`, near line 2018).
- The team's pool (`teamPools`, built by `R.teamPool` in `js/roster.js`) has names and roles, no email or number, so the list cannot hide people who have an email address
  (the robot ignores an SMS agreement for them anyway) or say "Ask the office to add their cellphone number" to a leader. It says it for the office, who see the field.
  To fix: a plain yes/no in the pool (`hasEmail`, `hasMobile`), and `firestore.rules` `teamPools` accepting those keys.
