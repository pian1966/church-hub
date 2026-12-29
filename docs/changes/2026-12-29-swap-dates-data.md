- ✅ **Swapping dates: the data and the rules** (29 Dec 2026, branch and thread `swap-dates-data`, Opus 5.6; Rostering steps 19 and 19b): two people can
  swap their scheduled positions between themselves, whole or not at all. Nobody sees it yet: the screens are step 21. Each phone checks its own
  person only, and no list of who is free is kept or read (`RosterCore.swapDates`, `swapHalf`). The yes is one write for both dates and the request
  (`firestore.rules` `trades`, `handsOver`); a request is written as one to everyone with a single person in it, so a phone on an older version, which
  takes it for an ordinary one, can do nothing wrong with a member’s Yes, and today's Yes and No buttons already answer it as a swap; it lapses after three days, is taken back by the asker's own phone when their plans change, and goes
  when the church office puts someone else on one of the dates. The church office and the department's leaders are told with the message there
  already is; the office's phones also work out a red note when the swap put two people together who are kept apart, and the asker's phone that the other can't swap. A switch for the church
  (`rosterConfig/main` `swapOn`), on by default. What two kinds of request had in common in the rules is now written once (`ownAsk`). Two people on one sign-in can swap, and one takes the other's
  place as before (the order of an "or" in the rules matters: `docs/ARCHITECTURE.md`, Roles). The department leader's own check in the rules looks at its cheapest condition first (same decisions, fewer steps). Two paths added to `tools/rule-steps.mjs`. Three new fields: `swap`, `untilMs`, `swapped`. Handover: `docs/architecture/handover/swap-dates-screens-sonnet.md`.

Roadmap:
- add under Phase 3 – Rostering and services: ⬜ Swapping dates between two people: the screens (step 21; the rules and data are built, `docs/architecture/handover/swap-dates-screens-sonnet.md`)
