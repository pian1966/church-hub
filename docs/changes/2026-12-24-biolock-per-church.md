- ✅ **The fingerprint and face lock is kept for each church** (24 Dec 2026, branch and thread `biolock-per-church`, Opus 5.6, effort high): groundwork in
  `js/biolock.js` only, for a phone that will one day hold two churches; nobody has to set the lock up again and nothing looks different. The lock's small
  record now carries the church's project id, so signing out of one church no longer takes the lock off for another; the shared-computer tick removes every
  church's. A lock from before is put under its own church's name at the next unlock; the old name is kept in step until the lock is removed, so a page of the
  older version that is still open keeps its lock too. It stays in use as it is on a full device, and beside an older copy of `js/church.js`. Signing out of
  the demo no longer takes a church's lock off on the same device. No rules, access or reads change.

Roadmap:
- add under Found 7 Dec 2026 while reviewing 0.139.1's late changes: ⬜ Under "Before a second church can be saved on a device": point 1 (the fingerprint and face lock) is built (step 19.2)
