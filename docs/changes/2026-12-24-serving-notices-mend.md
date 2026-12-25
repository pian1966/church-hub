- ✅ **Stopped, taken off, and a new leader** (24 Dec 2026, branch and thread `serving-notices-mend`, Opus 5.6, effort medium; Rostering step 13f): the church office's line about someone who
  stopped serving stays 30 days, not 14. When the office took someone off a position on their page and they still have coming places, the line says "was taken off", with the same counts:
  the office's app leaves a small record that it was the office (`byOffice`) in the same write (`Store.takeOff`), so every phone of the office can tell the two apart, also one that was closed. With no
  record (an older version of the app) the line says "no longer serves as", never a guess; so does the line on a department leader's page. Someone made a department leader gets one message, worked out on their own phone:
  "You are now a leader of …", what a leader does there, and Open your department; from `teams.leadSince`, written with the choice, for 30 days. No rules or access change.

Roadmap:
- add under Phase 3 – Rosters: ⬜ A leader chosen by a Pastor without the roster tick gets the message too (needs `leadSince` in one list in `firestore.rules`, 13 bytes)
