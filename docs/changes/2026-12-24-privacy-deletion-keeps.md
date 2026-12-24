- ✅ **What a deletion removes and keeps** (24 Dec 2026, branch and thread `privacy-deletion-keeps`, Opus 5.6, effort high): a new browser test puts a
  made-up person into every list of the app, deletes their information and lists what still holds them, in the demo and live. "Delete their information" (and the
  Bin, for someone who served) now also takes them out of Care Groups, Midweek Groups, leadership, message and church groups, coming rosters, events and the lists of who
  could take a place; deletes their notices, listings and a household only they were in; and takes the name off loans, past sign-ups and past services. The deletion no
  longer leaves a full earlier version of the person in Version history, nor an Undo. Warnings first for staff and for library items still out; afterwards a short
  "Still to do by hand". The table of what goes and what stays is in `docs/POPIA.md`. No rules or access change.

Roadmap:
- add under Phase 7 – Church & Trellis for every church: ⬜ After a deletion: take the name off messages the person sent (one line in `firestore.rules`, one Store function), and off earlier versions of groups, the communion round and "Someone is unwell" reports (Store functions)
