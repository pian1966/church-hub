# 032 – Download only what changed (church information)

**Status (1 Dec 2026, 0.128.2): built by Opus** after the owner's yes – see `docs/ARCHITECTURE.md` "Download only what changed".
Differences from the proposed design below: `_at` is accepted but not required by the rules (so the website and the rules can go live
in either order; the app stamps only once it can read `gone/`); a full load every 3 days rather than weekly; deletions seen live are
noticed as a record leaving "changed since". Still worth an Architect (Fable) read of the rules diff (`MODELS.md`).

**Model:** Architect (Fable) designs it; Senior (Opus) builds it. It changes how every list loads in `js/store.js` and
probably needs a new kind of record for deletions and a rule for it – the "shape of the documents everyone loads"
that `RISKS.md` (R5) and rule list say to escalate. Don't start building before the design is written.

**Why:** many members pay for every megabyte. Church & Trellis keeps the church's information on the phone (Firestore's
offline copy, `openDb()` in `js/store.js`) and an update doesn't wipe it, but each list is a live listener on a whole
collection (`onSnapshot`, ~674, 713, 735, 777). When Church & Trellis has been closed for more than about 30 minutes,
Firestore may send the whole of each list again rather than only the changes. On a big church that is the largest
download in daily use, and it also counts towards the free 50 000 reads a day (R5).

**Needs:** 030's numbers (documents received on a second start within 30 minutes and after) – they say how much this
saves and for which church sizes. Program files are already done: 0.79.1 downloads only the files that changed
(`tools/stamp-files.js`).

**Questions the design must answer**
1. Every saved record gets a server time of its last change (`updatedAt`)? Which collections, and how existing records
   get one (a data upgrade).
2. On start: show the copy on the phone at once, then ask only for records with `updatedAt` after the last time this
   phone checked – per collection, per sign-in. Where is that time kept, and is it wiped with the copy (sign-out)?
3. Deletions: a deleted record can't be found by `updatedAt`. Tombstones (a small "deleted" record), a soft-delete
   field, or a periodic full check? Who may read them (they must not reveal anything the role couldn't see)?
4. Access changes: when someone's role changes, records they may no longer see must leave the phone; records they now
   may see must arrive even though they didn't change. (Probably: a role change means a full load once.)
5. Clocks: use server time only; a record saved offline gets its `updatedAt` when it reaches the server.
6. Does `firestore.rules` allow these queries for every role (`plan()` in `js/store.js`, `tests/fake-firebase.js`,
   `tests/rules.test.mjs` change together)?
7. Fallback: if anything looks wrong (a gap, an error), a full load as today.

**Acceptance (for the build):** a second start after more than 30 minutes receives only changed documents (measured
as in 030); deleted and no-longer-allowed records leave the phone; offline and sign-out wiping work as before; all
tests pass, including the rules tests.

## Proposed design (Opus, 1 Dec 2026 – for the Architect's review and the owner's yes before building)

Context: `docs/architecture/handover/reads-quota-opus.md`. The quota is used up mostly by devices coming back after more than
30 minutes away, when every live list is charged again in full; 030's measurement is now built into About → Speed check
("Re-downloads after a long break", per list, per day).

1. **A server time on every write.** `write()`, `patch()`, batches and transactions in `js/store.js` add `_at: serverTimestamp()`
   to every document of a covered collection (the robots too). The rules allow `_at` (and only as `request.time`) on every
   collection the app writes – a field-list change in `firestore.rules`, mirrored in `tests/fake-firebase.js` and tested in
   `tests/rules.test.mjs`. A one-time upgrade (an Administrator's app, in pages of 200 – about 1,231 × a few lists of writes, under
   the 20,000 a day) gives existing records an `_at`.
2. **Last checked, per list, per sign-in, on the device.** Kept next to the offline copy (`localStorage`, keyed by sign-in email
   and the list's query key from `plan()`), wiped by `wipe()` with the copy, never on a shared or public computer.
3. **Opening:** each big list (people, details, consents, families, directory, names, pickNames, contacts, skills, assignments,
   messages, guardians …) first shows the device copy (`get({ source: 'cache' })`), then listens to
   `query.where('_at', '>', lastChecked − 2 minutes)` only. Small lists (single documents, settings, a few dozen records) stay as they are.
4. **Deletions:** deleting a covered record writes `gone/{collection}~{id}` = `{ c, id, _at }` in the same batch (no names, nothing the
   role couldn't see – only an id). Each device asks `gone where _at > lastChecked` once per opening and removes those from its copy.
   Gone records older than 90 days are tidied (like history). Readable by anyone signed in (it reveals only that an id was deleted).
5. **Access changes and safety nets:** a role change, "View as", a change of the access-list entry, an empty or unreadable
   "last checked", a first sign-in on the device, or a list whose count looks wrong after an update → a full load of that list once
   (as today). Once a week a full load anyway, to catch anything missed.
6. **Expected effect** (Administrator, 1,231 people): first sign-in on a device still several thousand; every reopen after that only
   the records changed since (usually tens) – the 3.4 million a day becomes a few thousand.

Owner's decision needed (rules and data shape change): yes/no to `_at` on every record and the `gone` records.
