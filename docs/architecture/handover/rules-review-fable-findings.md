# Final read of the security-rule changes – findings

**Reviewed by Senior (Opus 5.5), 2 Dec 2026**, standing in for the Architect: Fable ran out of usage credits partway, and the owner
chose to have Opus do the review now. The Senior built the 032 rules being reviewed (and earlier sessions of the Senior built petty
cash and the sign-in codes), so this is not the independent read `MODELS.md` intends. When Fable is available again, it should at
least read findings **G1**, **S1** and **O1** and the owner's decisions below.

Prompt: `rules-review-fable.md`. Read against main at 0.134.1 (`firestore.rules`, `office/firestore.rules`, `js/store.js`,
`js/petty.js`, `robot/office.js`). The emulator can't be downloaded here; on GitHub the rules tests passed for #412 (131 tests).

Seriousness: **must fix** (before other churches use it), **should fix**, **fine** (explained).

**Owner's decisions (2 Dec 2026):** G1 yes; S1 and S2 yes (8-digit PINs for new PINs); P1 – approving one's own small spends is fine.
**Fixed in 0.134.2:** G1, G2, G3, P2, P3, S1, S2, S3, O2, and the rules part of O1. Still to do: the robot's part of O1, App Check
enforcement (needs the robots first) and G4 – see `docs/ROADMAP.md`.

---

## 1. Download only what changed (032)

**G1 – must fix. A gone/ note can tell an attendee something sensitive (question 1).** Anyone signed in may read every
`gone/{list}~{id}` note. For person-keyed lists the id is the person's id, and attendees can match ids to names (the directory's
and names' document ids are person ids). So `officeNotes~p14` tells any attendee "Thandi had office notes, and they were removed".
`details~p14`, `guardians~…` and `consents~…` say less, but they still say something about records the reader may never see.
- *Case:* a Pastor deletes the last office note on p14. Any member's phone (or anyone signed in, with a console) reads `gone/`
  and sees `{c: 'officeNotes', id: 'p14'}`.
- *Fix:* split the notes by who may read the whole list, so a note is seen only by people who could already see the record:
  - `gone/{id}`: lists anyone may read whole (teams, positions, services, away, directory, names, groups), `anyone()`
  - `goneStaff/{id}`: people, skills, assignments, blockouts, families, messages, pickNames, contacts, `staff()`
  - `goneOffice/{id}`: details, consents, guardians, officeNotes, `isRole(['admin', 'pastor'])`

  Each phone asks the one, two or three of these it is allowed. Each is still a single-field `_at` range, so no composite index is
  needed. `delDoc()` picks the collection from the list.
- *Test:* an attendee and a Roster coordinator can't read a `goneOffice` note, and the queries each role sends are allowed.
- *Changes who may see what:* only tightens (nobody loses access to a record). *Shape of the data:* yes, the gone notes move.
  **The owner decides** (recommended: yes).

**G2 – should fix. Made-up gone notes (questions 2 and 3).** Today any signed-in person may write a note for any id that
doesn't exist, in any of the 19 lists. Every phone reads all notes since it last looked, so a few thousand made-up notes would
cost every phone that many reads. They can't hide a real record: a note can only be written while the record doesn't exist, and
phones drop a record only when the note is at least as new as the record's own `_at`. I checked delete, note, save again,
second note; a record saved again always carries a newer `_at`.
- *Fix:* allow a note only in the same write that deletes a record that existed:
  `exists(record) && !existsAfter(record)`. Who may write the note then follows who may delete the record.
- *Client:* `delDoc()` must add the note only when this device knows the record exists (it is in `raw`). Otherwise it does a plain
  delete, so deleting a missing record doesn't fail.
- *Test:* refuse a note for an id that never existed; allow one with a real delete.
- No change to who sees what or to the data.

**G3 – should fix. `onlyChanges()` lets `_at` change everywhere (question 5).** On lists outside the 19 that don't check `okAt()`
(for example roles' stand-in dates, invites' "used"), the same person could also store any value in `_at`. Nothing reads it there,
so it is junk, not access.
- *Fix:* `onlyChanges(keys)` also requires `okAt()`.
- *Test:* refuse a stand-in date change with `_at: 1`.

**G4 – fine for now (question 4).** `_at` is optional, so the website and the rules can go live in either order and older open
copies still save. A save without `_at` is missed by phones that only ask for changes until their full load (at most 3 days).
The Administrator's app then stamps it, so it reaches everyone. Make `_at` required on the 19 lists once the older records are
stamped and two weeks have passed (Speed check shows it). That is a later, small rules change with its tests.

**G5 – fine (question 6).** `stampOnly()` lets an Administrator add `_at` and nothing else. Administrators can already do more.

**G6 – fine (question 7).** Phones ask `where('_at', '>', t)` only on whole lists (`plan()`'s `whole`), whose read rules don't
depend on the record for that role, and `gone/` is read whole. Both are provable. With G1, each `gone*` collection is read only
by roles its rule allows.

**G7 – tests (question 8).** Add tests for G1–G3. The existing ones check `_at` must be the server's time, `stampOnly`, and the
note's content and id.

## 2. Petty cash

Money moves only together with the entry that moves it:
- A tin's total changes in the same write as its entry, by exactly that entry's effect, one step at a time.
- A transfer moves both tins in one write.
- A closed month can't change.
- Amounts can't change once sent.
- Approvals are given by the right people in the right order.
- The second approver over the level is never the spender or the first approver.
- A lost slip needs an Administrator with a reason.

I found no way to move money without a record (questions 9 and 11). Readers: entries, slips and month counts go only to the person
who spent and to Keepers, Administrators and Council members. Tins go to their users and those people (question 10).

**P1 – fine, by design – the owner should confirm (question 9).** When a tin's own-spend switch is on, **anyone who uses that
tin** may approve their own spend up to the level, not only Keepers. The app and the rules agree (`Petty.mayApprove`), and
Church health counts own approvals. If only Keepers were meant, it is a one-line change in each.

**P2 – should fix. A shared sign-in counts as Council for petty cash.** `pettySeesAllOf()`, `pettySecondOk()` and month-end
confirming use `councilMember()`, which is true if *anyone sharing the sign-in* is on the Council (`also`). Elsewhere, petty cash
treats a shared sign-in as its main person only.
- *Case:* a husband and wife share one email and the wife is on the Council. The husband (the main person) can read every entry
  and give second approvals.
- *Fix:* use `pettyCouncilPerson(m)` in those three places.
- *Test:* the main person of a sign-in shared with a Council member can't give a second approval.

**P3 – should fix. The 1,000-steps change (`f3445b7`) dropped some checks (question 12).** These are no longer checked:
- a spend's `kind` is `cash` or `paid`
- amount and taken at most R1,000,000, and taken ≥ 0
- category length (40)
- the type of `keeperOk`, `secondOk`, `slipAt`, `belowZero` and `colour`
- a tin's `low` ≥ 0

None of these lets money move: the totals, statuses and who-approves checks still hold, and a negative `taken` can't leave a
draft. But they keep records clean for a treasurer.
- *Fix:* put back the cheap ones (kind, taken ≥ 0, upper bounds, category length) and check the step count stays under 1,000
  with the existing tests.

**P4 – fine.** Council membership for petty cash comes from a Leadership body whose name contains "council", kept up to date by
Administrators' and Pastors' apps (`archivePreviewMembers`). A Pastor could make someone a second approver that way. Pastors are
trusted with more than this, so it is fine.

## 3. The office

Only the owner reads churches, counts, reports, payments and grants. A church's account can write only its own entry's name,
country and contact address, and its own report of whole-church numbers. Only the robot writes licences, so a church can't give
itself one or change another's (questions 14 and 16). Nothing about a church's people can be sent except through free text
(question 15, see O2).

**O1 – must fix before the first other church registers. Anyone can claim a church's id.** Any Google account may create
`churches/{projectId}` for any project id (first come). A church's project id is public, in its `firebase-config.js`. The robot
doesn't yet check a registration against the church's own public card (`robot/office.js`: "still to come").
- *Case:* someone registers `church-hub-7ec02` first. The real church can't register, and the squatter's reports would count as
  that church's.
- *Fix (with task 062/063):* the robot sets `verified` only after reading the same `reg` from the church's own `public/hub`. Until
  verified, nothing is counted and no licence is made. An unverified entry older than 7 days may be replaced: the rules allow
  create-over when `resource.data.verified != true` and `createdAt` is old enough.
- *Test:* in `tests/office-rules.test.mjs`.

**O2 – should fix. Free text in reports.** `city` and the items of `modules_enabled` / `modules_used_7d` are any strings. A faulty
app could put names there.
- *Fix:* limit the module lists to known ids (`hasOnly([...])` from `js/access.js`) and keep `city` short (done, 80).

**O3 – fine, the owner may want to know.** Anyone who knows a church's project id can fetch its licence (`licences: get if true`),
because the church's app must read it before anyone signs in to the office. If the licence names the plan, it shows whether a
church pays or prays. Keep the token to what the app needs (valid until when).

## 4. Sign-in codes and PINs

Codes are 8 characters from 31, random from the browser's crypto (about 10¹² possibilities). Each is fetched by its id only, used
once, and expires after 14 days. A new code removes the person's older PIN sign-ins in the same write (`codeGive`). A PIN account
can only ever be Member access for the person on its code. An account that never used a code has no access entry and sees
nothing (questions 17, 18 and 19, mostly fine).

**S1 – should fix (must, for churches in hostile areas). Anyone can check whether a cellphone number belongs to the church.**
`pinLogins/{number}` may be read by anyone, even someone not signed in, so a number typed in tells a stranger "this person signs
in to this church" (question 19). The roadmap already plans church numbers for hostile areas; this lookup undoes some of that.
- *Fix (cheapest):*
  - allow `get` only to someone signed in (the sign-in screen first signs in anonymously, as codes already do)
  - turn on **Firebase App Check** so scripts can't do it in bulk
  - for hostile areas, the existing choice of church numbers only (not the person's own number) closes it fully
- *Changes who may see what:* tightens. **The owner decides** (recommended: yes).

**S2 – should fix. Six digits can be guessed by someone determined (question 17).** Firebase slows repeated wrong passwords for
an account and an address, but a patient attacker who knows the number (S1) can spread a million tries over time and addresses.
- *Fix:* App Check (as S1), and longer PINs (8 digits) for new PINs. **The owner decides** the length.

**S3 – should fix (small). Someone could block a member's new PIN.** Firebase's email-and-password sign-up is open to anyone who
has the site's public key. An attacker who knows a member's number could create the *next* address (`<number>-<v+1>@pin…`) first.
That account gets no access (no access entry), but the member's own claim then fails ("address in use") until a new code is made.
- *Fix:* the app chooses a random `pinV` (any int) instead of the next number. The rules already accept any int.

---

## Summary for the owner (plain English)

**Safe as it is:**
- Petty cash's money can't move without a record. Approvals go to the right people, and closed months stay closed.
- The office keeps everything private to you, and churches can't give themselves a licence.
- Sign-in codes work once and can't be guessed.
- "Download only what changed" can't hide or change anyone's records.

**Should be fixed (no decision needed from you, I can do these):**
- tidy-ups in the 032 rules (G2, G3)
- the shared sign-in counting as Council in petty cash (P2)
- putting back a few record checks in petty cash (P3)
- tighter office reports (O2)
- an unpredictable number in new PIN addresses (S3)

**Must be fixed before other churches use it:**
- **G1:** the small "deleted" notes can tell anyone signed in that a person's office notes were removed. Only the people who could
  see those notes should see that.
- **O1:** someone could register another church's name in the office before that church does. The robot must check it first.

**For you to decide:**
1. **G1:** limit the "deleted" notes to the people who could see the record (recommended: yes).
2. **S1 and S2:** only people signed in may check a cellphone number at sign-in, and turn on Google's App Check (a few clicks in
   Firebase). Should new PINs be 8 digits instead of 6?
3. **P1:** when a tin's own-spend switch is on, should *anyone* using that tin approve their own small spends (as now), or only
   the Keepers?
