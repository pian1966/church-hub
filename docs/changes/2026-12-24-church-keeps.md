- ✅ **What a device keeps, made safe for a second church, part 1** (24 Dec 2026, branch and thread `church-keeps`, Opus 5.6, effort medium):
  groundwork in `js/church.js` only; nothing changes for a church today. A church's connection is not saved on a full device while it is unknown whose
  the names from before 0.160.15 are; such names whose church is never opened again are removed after more than 56 days, counted so that a wrong
  clock can't shorten it; and there are helpers to clear old names at a sign-out and other churches' names on a shared computer
  (`js/store.js` calls them in step 19.3). No rules, access or reads change.

Roadmap:
- add under Found 7 Dec 2026 while reviewing 0.139.1's late changes: ⬜ Under "Before a second church can be saved on a device": points 4 (after 56 days) and 5 are built (step 19.1); for point 3 the helpers `Church.wipeOthers` and `Church.clearOld` are built and `js/store.js` must still call them (step 19.3)
