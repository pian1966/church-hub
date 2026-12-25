- ✅ **Publishing a roster again asks nobody twice, and Send updates forgets nobody** (25 Dec 2026, branch and thread `rosters-ask-once`,
  Opus 5.6, effort medium): when a month was put back to draft and is published again, by anyone on any device, only new places are asked
  about, and people added later who were never told. This is read from the scheduled position itself (`askedAt`): someone put on a
  published roster and not told yet carries a time that never comes (`NOT_ASKED` in `js/mod-rosters.js`) until the database has accepted
  their message, so they also get no "you haven't answered" reminder before anyone has asked them; the other reminders stay. **Send
  updates** and publishing clear each line only once its message is saved; a refused one stays with a plain sentence and is not counted
  as told, and two quick taps send once. Offline, Send updates now waits instead of sending later. One more small write for each late change
  and one when the person is told; no more reads. No rules, access or Store change.

Roadmap:
- done: ⬜ A second Roster coordinator who publishes a month again (after it was put back to draft) asks everyone a second time
- done: ⬜ **Send updates** clears its list and says "told" before the database has answered
