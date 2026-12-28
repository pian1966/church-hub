- ✅ **Phone notifications, step 1: the data and the rules** (25 Dec 2026, branch and thread `push-data-opus`, Opus 5.6, effort high): nothing shows and nothing is sent yet. A person's devices (at most five)
  and three switches – serving, messages, pastoral care – are kept in `pushTo`, which only they and the robot can read, not even an Administrator; a message for other people takes a note without words with it in the
  same write (`pushQueue`), only while the church has notifications on; and `js/remind.js` knows the order for a reminder: a nudge, then the email three hours later only for someone who hasn't answered. The church office
  is told when the serving notifications of someone with a coming scheduled position stop, never about the other switches. New `js/push.js`; `docs/POPIA.md` "Phone notifications (push)"; three handovers for the next steps.
  Rules change: `pushTo`, `pushQueue`, and the way `push` in the "switched off" note.
  The Architect's read (Fable 5.2) added two safeguards in the Store: at a church whose rules are older than its app, an Administrator who deletes someone for good is told nothing about devices (there are none to
  delete), and a message is saved as it always was when `js/push.js` has not loaded.

Roadmap:
- add under Phase 5 – Communication and calendar: ⬜ Phone notifications: the phone's part, the robot and the screens (steps 4, 5 and 7; `docs/architecture/handover/push-device-opus.md`, `push-robot-opus.md`, `push-sonnet.md`)
