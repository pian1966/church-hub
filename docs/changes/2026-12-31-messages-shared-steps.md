- ✅ **A reply, and "your service is cancelled", from a sign-in shared by four** (31 Dec 2026, branch and thread `messages-shared-steps`, Opus 5.6, effort high): Firestore allows
  one request 10 look-ups of other records and 1,000 steps. A reply took 8 look-ups before anyone on the sign-in was looked up, so with the usual ticks for attendees it was refused
  on a sign-in of four when the only Church Partner stood third or fourth and somebody else replied. It now takes 6: the message answered and the person it goes to are looked up once each
  (`answered`, `minister`). The church secretary, the fourth person on one sign-in, could not tell somebody that their service is cancelled or back on (out of steps): the
  secretary's own way is now asked before the roster office's, and who is on the sign-in is worked out once (`secretary`, `mayRosterNote`). Nobody may write to anybody new. Two new
  watched paths in `tools/rule-steps.mjs` (RE, SN) and one list of checks for the rules and their copy (`tests/rules-messages-shared.mjs`).
