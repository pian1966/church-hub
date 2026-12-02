# Final read of the security-rule changes – for Fable

**Model: Architect (Fable).** `docs/architecture/MODELS.md`: "a final read of security-rule changes" is the Architect's.
This is a **review**, not a build: don't change `firestore.rules`, `js/store.js` or the tests. Write down what you find; the
Senior (Opus) fixes it on its own branch afterwards, and the owner decides anything that changes who may see what.
Written 2 Dec 2026 (main at 0.134.1).

## What to review

Two sets of rule changes went to main without the Architect's final read:

1. **Download only what changed (roadmap 032, 0.128.2, PR #412, commit `6d4a740`).** Every record of 19 lists may carry `_at`
   (the server's time of its last change), and a deleted record may leave `gone/{list}~{id}`. Phones then ask only for records
   changed since they last looked. Rules: `onlyChanges()` (now ignores `_at`), `okAt()`, `stampOnly()`, `match /gone/{gid}`, and
   `_at` added to the `hasOnly` lists of directory, names, pickNames, contacts, messages and away.
   Design: `docs/ARCHITECTURE.md` "Download only what changed"; `docs/architecture/tasks/032-only-what-changed.md`;
   `docs/architecture/handover/reads-quota-opus.md` (why: 3.4 million reads a day against the free 50,000).
2. **Petty cash, stages 1–3 and the finish (0.125.6 → 0.134.0).** `pettyTins`, `pettyEntries`, `pettyMonths`, `pettyNames`,
   `pettySlips`: money moves, approvals, a second approver over the level, own-spend per tin, lost slips, transfers between tins,
   month end. Commits `f803bfa`, `f3445b7` (fit within Firestore's 1,000 steps per write), `4a2ff9e`, `4091ae5`, `78de02f`.
   Plan: `docs/PETTY-CASH-PLAN.md`; `docs/architecture/handover/petty-cash-opus.md`; rules file `js/petty.js` (pure, tested).

See the diffs with:
```
git fetch --deepen=200 origin main
git show 6d4a740 -- firestore.rules tests/rules.test.mjs tests/fake-firebase.js
git log -p --reverse f803bfa^..78de02f -- firestore.rules | grep -v '^ ' | less    # petty cash (032 sits in between: skip its hunks)
```
Read `CLAUDE.md` (the map, and "Changing who sees what means changing, together…") and `docs/architecture/RISKS.md` first.
For anything about personal information, read the matching section of `docs/POPIA.md` ("Download only what changed",
"Petty cash").

## Questions the Senior already has (please answer each)

**032**
1. **What gone/ notes say to the people who can read them.** Anyone signed in (attendees included) may read every
   `gone/` note. A note holds only the list's name, an id and a time, but the id is often a person's id
   (`officeNotes~p14`, `details~p14`, `guardians~…`, `consents~…`, `directory~p14`). Does "p14 had office notes, now deleted" or
   "p14 left the directory" tell an attendee something they couldn't see before? Should reading be limited by list (for example
   `resource.data.c` in the lists the reader may read, so queries need `where('c', 'in', …)`), and what would that do to the
   phones' one "gone since" question (`goneSince()` in `js/store.js`)?
2. **Too many gone notes.** Any signed-in person may write a gone note for any id that doesn't exist, in any of the 19 lists. Each
   device reads the notes since it last looked, so thousands of made-up notes would use up the church's free allowance. Is that a
   real risk worth a rule (for example only lists the writer may delete from, or only in the same write as a delete with
   `existsAfter`/`getAfter` checks), or acceptable for a church app where everyone is known?
3. **Could a gone note hide a real record?** Phones drop a record when a gone note for it is at least as new as the record's own
   `_at`. A note can only be written while the record doesn't exist. Check there is no order of writes (a delete, a note, the same
   id saved again, a second note) that leaves a live record hidden on other phones.
4. **`_at` is allowed, not required** (so the website and the rules can go live in either order, and older apps still save).
   A save without `_at` is missed by phones that only ask for changes, until their full load (at most every 3 days). Is that the
   right trade-off now, and when should `_at` become required?
5. **`onlyChanges()` now lets `_at` change everywhere,** also on lists that aren't among the 19 and don't check `okAt()`. Can
   anyone use that to store something that isn't a time, or to change anything that matters?
6. **`stampOnly()`:** an Administrator may add or change `_at` alone on records they otherwise couldn't update (messages). Fine?
7. **Queries the phones send:** `where('_at', '>', t)` on whole lists, and `gone` `where('_at', '>', t)`. Are they always provably
   allowed for the roles that send them (`plan()` in `js/store.js` marks which lists are "whole")?
8. Anything in `tests/rules.test.mjs` "Download only what changed" that is missing or tests the wrong thing.

**Petty cash**
9. Can anyone move money without a record of it, change an amount after approval, approve their own spend where the tin says
   they may not, or get past the second-approver level (R500 by default; `Petty.level`)?
10. Can someone who is not the Keeper of a tin, or not allowed to spend from it, read its entries or slip photos?
11. Do transfers between tins and month end keep every tin's running total right, in one write, even when two people save at once?
12. Did the change to fit within Firestore's 1,000 steps per write (`f3445b7`) weaken any check?
13. Anything else a church treasurer or auditor would worry about.

## What to write

Create `docs/architecture/handover/rules-review-fable-findings.md` with, for each finding:
- **How serious it is:** *must fix before other churches use it*, *should fix*, or *fine as it is (explained)*.
- **A concrete case:** who does what, in which order, and what goes wrong.
- **The fix you'd choose,** in words or as a rule sketch, and the rules test that would prove it.
- Whether the fix **changes who may see what** (then the owner must decide first) or **the shape of the data** (then also ask the owner).

End with a short **plain-English summary for the owner** (he is not technical): what is safe, what needs fixing, what he must decide.
Then add a line under "Next" in `docs/ROADMAP.md` pointing to the findings, commit on a branch from the latest `main`
(check it is up to date first), and open a pull request. Documentation only, so GitHub's tests turn green at once.

## Paste this to Fable

> You are the Architect (Fable) for Church & Trellis (repository pian1966/church-hub). Say which model tier you are running at.
> Read `CLAUDE.md`, `docs/architecture/MODELS.md`, `docs/architecture/RISKS.md`, then
> `docs/architecture/handover/rules-review-fable.md` and do the review it describes: the security-rule changes of
> "Download only what changed" (032) and of petty cash. Answer every numbered question, add anything else you find, and write
> `docs/architecture/handover/rules-review-fable-findings.md` as that file says. Do not change `firestore.rules`, `js/store.js`
> or any tests: this is a review; the Senior (Opus) makes the fixes afterwards. Work on your own branch from the latest `main`
> (check it is up to date before pushing), and open a pull request. Finish by telling the owner, in plain words, what is safe,
> what must be fixed, and what he has to decide.
