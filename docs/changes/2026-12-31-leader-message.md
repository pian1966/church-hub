- ✅ **A department's leader can write to someone who serves in their department** (31 Dec 2026, branch and thread `leader-message`, Rostering 17b, Opus 5.6, effort high; design by Fable 5.2):
  on Serving today a leader has **Message** beside each person in a department they lead, whoever rosters it – inside the app only, never a phone number. To someone under 18 the message also goes to the
  children's minister (none: the church secretary; none: the Senior Pastor), and so does every answer: the database refuses it otherwise, and nobody in such a conversation deletes their own message (Administrators and Pastors
  may). The leader is told who else gets it before anything is sent; nothing about age is on their phone. Rules: the message has its own way in (`ledNote`), the under-18 part of the librarians' rule is written once
  (`sentWith`), a reply to a personal message that went to more than one person goes to all of them (`mayDirect`). `Hub.can('rosters.message', department)`, `Store.leaderWrite`, one list of checks for the rules and their copy
  (`tests/rules-leader-message.mjs`), two watched paths (LM, LR).

Roadmap:
- add under Phase 3 – Rostering and services: ⬜ Older notes to someone under 18 (a late change, the welcome, the answer to an offer) and private answers to them also reach someone responsible for children (the owner's question 4; needs its own design)
