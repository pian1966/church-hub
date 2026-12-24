- ✅ **The fingerprint and face lock is kept for each church** (24 Dec 2026, branch and thread `biolock-per-church`, Opus 5.6, effort high): groundwork in
  `js/biolock.js` only, for a phone that will one day hold two churches; nobody has to set the lock up again and nothing looks different. The lock's small
  record now carries the church's project id, so signing out of one church no longer takes the lock off for another; the shared-computer tick removes every
  church's. A lock from before is moved to its own church at the next unlock, and stays in use as it is on a full device. Signing out of the demo no longer
  takes a church's lock off on the same device. No rules, access or reads change.

Roadmap:
- add under Found 7 Dec 2026 while reviewing 0.139.1's late changes: ⬜ Under "Before a second church can be saved on a device": point 1 (the fingerprint and face lock) is built (step 19.2)
