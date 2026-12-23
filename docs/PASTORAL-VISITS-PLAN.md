# Plan: Pastoral care and visits – the care list, visits, needs, referrals and reports as one system

Status: **design, every question answered by the owner on 11 Dec 2026** (Architect, 10 Dec 2026; answers added 11 Dec 2026; branch
`visits-design-fable`). Nothing is built.
First planned 27 Nov 2026 (visits, map, graphs). This version folds in the church's visiting plan ("Pastoral visiting plan: the sick
and housebound") and replaces the 27 Nov text. The build order and prompts are in the project document
`claude/pastoral-visits-build-prompts.md` (steps 1 to 8; this document is step 1).

Handovers: `docs/architecture/handover/visits-opus.md` (data layer and rules), `visits-sonnet.md` (screens, in two parts) and
`visits-robot-opus.md` (reminders by email).

A module `visits` (`js/mod-visits.js`, pure rules file `js/visits.js`), off until an Administrator switches it on in **Settings → Apps**.
Made-up demo data only: the repository is public, so no real people, notes, addresses or places.

The owner's decisions are listed in section 14. Where this page and section 14 differ, section 14 wins: stop and say so.

## 1. The idea
One system, not four. The **Care board**, the **Seriously ill list**, **Visit notes** (roadmap, Phase 2) and **Pastoral visits** are the
same records seen through different doors:

| What people call it | What it is here |
|---|---|
| Care board | every open entry on the **care list** (`care`) |
| Seriously ill list | the care list filtered to care levels 1 and 2 |
| Visit notes | a **visit** (`visits`) and its **note** (`visitNotes`) |
| Pastoral visits | the same visits, for anyone in the church, on or off the care list |

1. Recording a visit takes about 30 seconds, works offline and saves by itself.
2. The coordinator keeps the care list: who is being cared for, at which level, by whom, and when the next visit is due.
3. Needs (a meal, a lift) have a person responsible and a "done by" date.
4. Anyone signed in can say "Someone is unwell". They read nothing back.
5. The pastors see the whole picture from small summary documents, never by downloading every visit.
6. Reminders go by Messages and email, to one person at a time, with initials only and no health details.

## 2. Two kinds of "level" – keep them apart
The church's plan and the 27 Nov design both say "level". They are different things, and every screen, document and field name must say which.

- **Care level** (how ill, set on the care list): **1 Urgent**, **2 Seriously ill**, **3 Recovering**, **4 Long-term housebound**. An entry for
  someone bereaved or on the list for another reason has no care level (stored as 0).
- **Note privacy** (who may read one note, chosen by the writer): **1 Team**, **2 Leader and pastors**, **3 Pastors only**. Screens show the
  words, never the number.

Care levels and their times. These are church settings (`careTimes`), with the church's plan as the defaults:

| Care level | First contact | Then | A minister |
|---|---|---|---|
| 1 Urgent | a minister the same day | a visit every 2 to 3 days | every visit |
| 2 Seriously ill | a call within 24 hours, a visit within 48 hours | a visit every week | every 2 weeks |
| 3 Recovering | a call within 48 hours | 1 or 2 visits, then a call every week | when asked |
| 4 Long-term housebound | contact within a week | a visit every month with a call between; communion every month | every 3 months |

Visitor load: at most 5 people for each visitor, only 1 of them at care level 2; care level 1 is for ministers. The app warns and never blocks.

## 3. The people and their jobs
| Who | How the app knows | Where it is set |
|---|---|---|
| Pastors (the Rector and other ministers) | the Pastor role | access list |
| **Pastoral care coordinator** and **deputy** | a new designated job: `settings.careCoordIds` (the coordinator first, the deputy second) | Settings → Pastoral care → Who does what (`Access.POSITIONS.careCoord`; Administrators and the Rector) |
| **Pastoral visitors** (the 27 Nov "pastoral care workers") | the job `carers`: `settings.carers.visits` (ids only, so each person's app knows to load their people), with their private dates in `careTeam/{person}` | the coordinator and the pastors, on the care list's Team tab; also Settings → Pastoral care → Who does what (they and Administrators) |
| **Communion assistants** | `settings.communionIds` (`Access.POSITIONS.communion`) | Settings → Pastoral care |
| Care Group leaders | `careGroups/{id}.leaderIds`, as today (never Midweek Group leaders) | Care Groups |
| Church secretary | the designated job `settings.secretaryIds` (10 Dec 2026), no longer `rosterExtra` | Designated jobs; also Settings → Pastoral care → Who does what |
| "The coordinator and the Rector" | where the church's plan says "the minister on duty", the app uses the coordinator (`careCoordIds`) and the Rector (`seniorPastorId`) – decided 11 Dec 2026; there is no weekly duty to set | – |
| **Concern contacts** (who hears a concern about a minister): both churchwardens, the Council chair (unless the chair is a minister) and the safeguarding officer | a new designated job: `settings.careConcernIds` (up to 5) | Settings → Access and roles → Designated jobs, **by Administrators only** (decided 11 Dec 2026). Every change is audit-logged and tells everyone on the old and the new list (see "Keeping the concern contacts right" in section 9) |
| Every Care Group leader (for the Seriously ill list) | `settings/careLeads` (`ids`): the leaders of every Care Group (never Midweek Groups), kept by `Store` whenever a Care Group's leaders change | Care Groups (Administrators and Pastors, as today) |
| A helper | whoever is named on a need (any member) | on the need |
| Council members | Leadership, as today (`councilMember()`) | Leadership |

A visitor's rights come from being **named on a person's entry**, not from a list of groups or "the whole church".

## 4. Who sees what
**Decided 27 Nov 2026 (unchanged):**
- Staff (Administrators, Pastors, Roster coordinators, Children's ministry) may **record** a visit to anyone.
- A Care Group leader may record visits to people in their own group, and sees the fact of every visit to their group's people.
- A Council member may record their own visits and see those; otherwise totals only.
- Pastors read every fact and every note (except, since 11 Dec 2026, a concern about a minister). A note at **Pastors only** is read by pastors (all of them) and its writer, nobody else.
- **A Care Group leader never reads a note written by a pastor**, at any privacy.
- A visitor always sees their own visits and notes.
- Members and attendees see nothing.
- A second-adult prompt for visits to children. The map uses OpenStreetMap.

**Decided 11 Dec 2026:**

| Who | The care list (an entry) | A visit's fact (who, when, where, by whom) | Notes | Needs | Other |
|---|---|---|---|---|---|
| Pastors | all | all | all | all | concerns (**never** one about a minister), referrals, returns, reports with names |
| Coordinator and deputy | all; they add, set care levels, name visitors, close | all | **Team** notes only | all | referrals, returns, the visitors' dates; **not** concerns |
| Named visitor | the people they are named for | their own, and the dates of every visit to their people | their own, and **Team** notes about their people | their people's | their own monthly return and dates |
| Care Group leader | their own group's people; **and the Seriously ill list** – everyone at care levels 1 and 2, in any group, once consent is recorded – as its own small record (`careIll`: name, care level, where, since, last visit), not the entry (D3, 0.156.3) | visits to their group's people; the visits made to people while on the Seriously ill list | **Team** and **Leader and pastors** notes by non-pastors, about their own group's people only | their own group's people's | – |
| Church secretary | no entry; the Seriously ill list (care levels 1 and 2, once consent is recorded) as its own small record (`careIll`, D3, 0.156.3) | the visits made to people while on that list | none | none | new referrals |
| Communion assistant | nothing | their own | their own | none | the month's communion list: name, address, area; they tick it off |
| Helper | nothing | nothing | nothing | the needs they are named on: what, when, the name and address | – |
| Concern contacts | nothing | nothing | only a concern about a minister | none | – (a pastor among them reads none) |
| Council member | nothing | their own | their own | none | totals only (`careStats`) |
| Roster coordinator, Children's ministry | nothing | their own (they may record a visit to anyone – decided) | their own | none | – |
| Administrator | nothing, unless they also hold one of the jobs above | their own | their own | none | Settings; deleting on a privacy request, without reading (as with pastoral notes today) |
| Anyone signed in | nothing | nothing | nothing | nothing | may send "Someone is unwell"; reads nothing back, not even their own |

- **"Team" means**: the pastors, the coordinator and deputy, the person's named visitors, and the leaders of the person's caring group
  (but never a pastor's note for those leaders).
- **A Care Group leader with a second job** (decided 11 Dec 2026): a leader who is also the person's named visitor, or the coordinator,
  reads the pastors' **Team** notes in that second job (common: the coordinator often names the leader as visitor). A pastor's **Leader and
  pastors** and **Pastors only** notes stay closed to them. Where a pastor chooses a note's privacy, the screen says that "Team" includes
  the named visitors.
- **The Seriously ill list** (decided 11 Dec 2026; split off at D3, 0.156.3, `docs/architecture/handover/d3-ill-list-design.md`): the
  secretary and every Care Group leader read a small record of its own for each person on it (`careIll/{person}`): the name, the care level
  (Urgent or Seriously ill), where they are (and a saved place), since when, and the date of the last visit – nothing else. **They cannot
  open the entry** unless they are that person's Care Group leader or named visitor (before D3 they could open the whole entry). They still
  read the visits made to someone while on the list – when, where, what kind, who went; never a note or a need (the owner's decision,
  12 Dec 2026). The rules let the record be written only in the same save as the entry, with exactly those six values taken from it, and
  remove it in the save in which the person leaves the list (care level 3 or 4, consent withdrawn, care closed, entry deleted).
- **A Concern** is its own note, always **Pastors only**, emailed at once to every pastor (saying only that a concern is waiting). The
  coordinator is not told. The visitor who raised it is told when a minister marks it dealt with. The fact of the visit does not show that a
  concern exists.
- **A concern about a minister**: the visitor ticks "This is about a minister". It then goes **only** to the concern contacts (both
  churchwardens, the Council chair unless the chair is a minister, and the safeguarding officer); **no pastor can read it, or see that it
  exists**, even a pastor who is on that list. One of the contacts marks it dealt with. The help page names these people, and says a visitor
  may also go to them in person.
- **One caring group**: an entry names one Care Group (`gid`), chosen by the coordinator when a person is in two. The other group's
  leaders see the person only on the Seriously ill list (if they are on it), unless one of them is named as a visitor.
- **Before consent**: an entry whose consent is "not yet asked" is seen only by the pastors, the coordinator and deputy, and the named
  visitor (who goes to ask). Until then the caring group's leaders do not see visits to that person either, and nothing goes to the
  prayer team. If the person says no, the entry is closed as "asked not to be listed" and deleted 30 days later.
- **The prayer team** hears only the wording agreed with the person (`prayText`), and only when the coordinator or a pastor presses
  **Tell the prayer team**. The app never sends it by itself.
- **Reports**: the monthly summary (with names at care levels 1 and 2) is for the Rector, the ministers and the coordinator. Council
  gets totals. The yearly report to the congregation gives year totals only, never "people by level".
- Opening a person's Care tab, an entry, or a note at **Leader and pastors** or **Pastors only** is written to the audit log (who and when, never the content).
  **The audit log names no person and no note** (decided 11 Dec 2026): Administrators read it, so a line says only "opened a care record"
  or "an entry was changed", with no care level; opening a concern about a minister is not logged at all (its flag says who dealt with it
  and when). No separate care log. The detail stays in the entry's own log.

## 5. Data shape
Fifteen small collections. Each has one job and one short rule, and a request rarely looks up more than four documents.
All dates are `yyyy-mm-dd` text unless it says "server time".

| Collection | One document is | Read by (see section 4) | Written by |
|---|---|---|---|
| `care/{person}` | a person's entry on the care list (the id is the person's id, so there can only be one) | pastors, coordinator, named visitors, the caring group's leaders | coordinator and pastors (everything); named visitors and leaders (dates, consent, follow-ups ticked). Every write stamps `_at` (the server's time) |
| `careIll/{person}` | the Seriously ill list's small record (D3): exactly `name`, `level` (1 or 2), `where`, `place`, `since`, `last`, copied from the entry; there only while the entry is on the list | pastors, coordinator, the secretary, every Care Group leader | nobody on its own: only in the same write as its entry (the entry's rule compares it word for word), by whoever may change the entry |
| `careDue/{id}` | the reminder timetable: one for each open entry, one for each person with reminders about themselves (`u_<person>`), one for the church (`_church`). Codes, dates and ids only | the robot; coordinator and pastors | whoever may change the entry, in the same write; a person for their own |
| `visits/{id}` | the fact of one visit to one person | as section 4 | the visitor; void by the visitor, the coordinator or a pastor |
| `visitNotes/{id}` | the note of a visit (id = the visit's id), its Concern (id + `_c`), or a concern about a minister (id + `_m`) | by note privacy; `_c` pastors; `_m` the concern contacts who are not pastors | the visitor |
| `careNeeds/{id}` | one need: what, for whom, who is responsible, done by when | pastors, coordinator, named visitors, leaders, the helper | the same; the helper may only tick it done |
| `careRefs/{id}` | one "Someone is unwell" referral | pastors, coordinator, secretary | anyone signed in (create only) |
| `careFlags/{id}` | "something needs a person now": a new referral, a Concern or a concern about a minister. An id, a kind and a time – no words | the robot; pastors (`ref`, `concern`); coordinator (`ref`); the concern contacts who are not pastors (`minister`) | created with the referral or the concern |
| `careReturns/{month_person}` | a visitor's monthly return | the visitor, coordinator, pastors | the visitor |
| `careTeam/{person}` | a visitor's private dates: trained, safeguarding check, renewal, taking a break | the visitor, coordinator, pastors | coordinator and pastors |
| `careRounds/{month}` | the month's communion list, grouped by area, with ticks | pastors, coordinator, communion assistants | coordinator and pastors; an assistant may only tick |
| `careTally/{id}` | running counts: `last` (each household's last-visited date) and one for each month (visits by kind and by visitor) | pastors and coordinator | whoever recorded a visit, one count for that visit |
| `careMonth/{month}` | the coordinator's monthly summary: the seven measures, names at care levels 1 and 2, load, problems | pastors and coordinator | coordinator and pastors |
| `careStats/{id}` | totals with no names: one for each month, and one for each Council or yearly report | pastors, coordinator, Council | coordinator and pastors |
| `visitPlaces/{id}` | a saved hospital, care home or other place: name, kind, latitude, longitude | everyone who can record a visit | coordinator and pastors |
| `careSent/{month}` | the robot's own note of which reminders went, so none goes twice | the robot only | the robot only |

Settings (`settings/church`, which everyone signed in already loads, so nothing private goes here): `careCoordIds`, `communionIds`,
`carers.visits`, `careConcernIds`, `careTimes` (the table in section 2), `careLoad` (5 and 1),
`careRemindOn` (off), `carePrayGroup` (the message group for the prayer team), `visitsMonths` (not visited in N months), `visitsMap`
(`on`, `area`, `off`), `visitsKeep` (months, section 10).

### `care/{person}` – an entry on the care list
- **Where it stands:** `open`, `level` (0 to 4), `why` (`ill`, `housebound`, `bereaved`, `other`), `since`, `levelOn`.
- **Where they are:** `where` (`home`, `hospital`, `carehome`, `other`), `place` (a `visitPlaces` id), `ward` (up to 40 letters).
- **Who cares:** `gid` (the caring Care Group, or empty), `visitors` (up to 4 person ids; the first is the named visitor).
- **Who else may see it** (worked out by `Store`, checked by the rules on every write, so a list can be asked for without extra look-ups or
  hand-made indexes): `forGroup` (the caring group's id once its leaders may see the entry, otherwise empty) and `forList` (true while
  the entry is open, at care level 1 or 2, and the secretary may see it). Both wait for consent (decided 11 Dec 2026).
- **Their card** (`card`: `name`, `ini`, `phone`, `addr`, `hh`, `lat`, `lng`): what a visitor needs to find them, copied from People by the
  coordinator's or a pastor's app and kept in step by `Store`, as Care Group cards are. `ini` is the initials used in every reminder.
- **Consent** (POPIA section 27): `consent` (`none` = not yet asked, `person`, `kin`, `no`), `consentOn`, `consentBy` (who asked), `kin`
  (the next of kin's name, up to 60 letters).
- **Prayer team:** `pray` (`no`, `yes`, `ask`), `prayText` (up to 300 letters: what the prayer team may be told).
- **Switches:** `comm` (on the communion round), `two` (a second adult is advised).
- **Referred by:** `ref` (`by`, `on`, `id` of the referral).
- **Dates that make follow-ups:** `op` (planned operation), `out` (discharged), `loss` (a death in the family) and `lossWho`.
- **Visits:** `first` (first contact) and `onTime` (was it within the care level's time), `last`, `lastKind`, `lastBy`, `lastMin` (last visit
  by a minister), `plan` (the day the visitor means to go), `due`, `dueKind` (`visit`, `call`), `dueSet` (changed by hand), `minDue`,
  `done` (the follow-ups already made, as short codes such as `op+3`, `b30`).
- **Closed:** `closedAt` (server time), `closedWhy` (`recovered`, `moved`, `died`, `declined`, `other`), `closedBy`. Closing sets `level` to
  0 (the level it ended at is kept in `levelEnd`), empties `visitors`, `forGroup` and `forList`, and deletes the entry's timetable: a
  closed entry is seen only by the pastors and the coordinator. `times` counts how often the person has been on the list.
  `declined` (0.148.1) needs `consent` "no" (`Store.careClose` records it in the same write; the rules check it). The person closing
  (a pastor, the coordinator or the deputy) confirms first for a current member, for staff, for a child, and whenever their phone cannot
  tell whether the person is a member (`Visits.declineWarning`: `'member'` or `'check'`, 0.148.2); never asked for someone known to have
  left or died – a warning only, a person's own "no" is always honoured.
- **Kept for safeguarding:** `hold`, `holdBy` (section 10).
- **What changed:** `log`, the last 30 changes as short lines (date, who, what – "care level 2 to 3"), letters and digits only.

No diagnosis, no medication, no free text about the illness. `ward`, `kin` and `prayText` are the only free text, and they are short.

### `visits/{id}` – the fact
`pid` (the person), `hh` (their household), `gid`, `day`, `time`, `ym` (the month), `kind` (`visit`,
`hospital`, `prayer`, `communion`, `bereavement`, `newcomer`, `welfare`, `call`, `video`), `where`, `place`, `lat`, `lng`, `by` (who went, up to
6), `createdBy`, `writerRole` (`pastor` or `other`, checked by the rules against the writer's real role), `createdAt` (server time),
`ill` (the person was at care level 1 or 2: this is what lets the secretary see the date), `two` (a second adult was present: `yes`, `no`,
or not asked), `hasNote`, `notePrivacy`, `paper` (typed in from the paper list), `void` (`by`, `why`, `at`).

One visit is about one person. A visit to a couple makes two facts that share a day and time, so each person's Care tab and each entry stays simple.
`gid` and `ill` are copied from the entry's `forGroup` and `forList` when the person is on the care list, so a visit is never shown to
someone the entry itself is hidden from. Lists are asked for with "equals" only (the person, the group, the month `ym`) and sorted on the
phone, so the church makes no index by hand.

### `visitNotes/{id}` – the note
`v` (the visit), `pid`, `gid`, `privacy` (1 to 3), `writerRole`, `createdBy`, `createdAt`, `text` (up to 2,000 letters), `hold`.
The copy of `pid`, `gid`, `writerRole` and `createdBy` is checked against the visit when the note is written, so reading a note needs no
look-up of the visit. A Concern is the note with id `<visit>_c`: always privacy 3, with a `careFlags` document beside it. A concern about a
minister is the note `<visit>_m` (privacy 3, `about: 'minister'`), with a `careFlags` document of kind `minister`.

### The rest, briefly
- `careNeeds/{id}`: `pid`, `gid`, `kind` (`meal`, `lift`, `errand`, `minister`, `communion`, `other`), `who` (the person responsible), `by`
  (the done-by date), `text` (up to 120 letters, no health details), `to` (`name`, `addr`: copied only once someone is responsible),
  `done`, `doneBy`, `fromVisit`.
- `careRefs/{id}`, id = `<sender>_<yyyymmdd>_<0 to 4>` (so nobody can send more than 5 a day): `name`, `pid` (if they picked the person),
  `where`, `since`, `knows`, `wantsVisit`, `pray`, `phone` (the sender's), `urgent`, `from`, `at`, `state` (`new`, `contacted`, `added`,
  `closed`), `handledBy`, `handledAt`.
- `careFlags/{id}`: `kind` (`ref`, `concern`, `minister`), `at`, `by`, and for a concern `doneAt`, `doneBy`.
- `careReturns/{yyyy-mm_person}`: `visits`, `calls` (filled in by the app from the visitor's own visits), `worse` and `off` (person ids),
  `worseText`, `unmet`, `me` (`well`, `tired`, `break`), `meText` (each text up to 300 letters), `at`.
- `careTeam/{person}`: `since`, `trained`, `check` (safeguarding check), `renew`, `state` (`active`, `break`, `stepping`).
- `careRounds/{yyyy-mm}`: `week` (the week after the first Sunday), `rows` (person id → `name`, `addr`, `area`, `place`), `done`
  (person id → `on`, `by`).
- `careDue/{id}`: `items` (lines of `code:date:person`, letters, digits, `:`, `_` and `-` only), `to` (everyone named in them), `ini`, and
  for an entry's timetable `due` (the same date as the entry's, which the rules compare).

## 6. How one visit is saved
Three small writes instead of one large one, because Firestore counts the rule steps of a whole write together.

1. **The visit**, with its note and any Concern and its flag (one write: the documents are checked against each other).
2. **The entry**, if the person is on the care list: `last`, `due`, `first`, the follow-up ticked – together with that entry's reminder
   timetable (`careDue`), so a recorded visit cancels its "overdue" reminders in the same moment.
3. **The counts**: one up in the month's `careTally`, and the household's date in `careTally/last`.

Writes 2 and 3 are worked out from write 1 and can be done again safely. If the phone loses signal between them, `Store` finishes the job
when it is back. The coordinator has **Count again** for the month, which reads that month's facts once and puts the counts right (Reports; it shows the difference first and offers Undo).

Nothing is deleted from a phone. A mistake is **voided** with a reason. The visitor may change their own visit for 24 hours.
The Undo bar works as everywhere. **Version history does not keep care records**: it is read by Administrators and Pastors, and it would
carry notes to people who may not read them. Each entry keeps its own short `log` instead.

## 7. Budgets
### 7.1 The size of the rules
**Now replaced (12 Dec 2026):** the allowances, in compiled bytes, are in `docs/architecture/handover/rules-room-plan.md` (sections 5 and 6); the figures below counted bytes of text.

`firestore.rules` was **192,711 bytes** on 10 Dec 2026, when this plan was made. Firebase refuses a file over 256 KB.

**Today's figures (11 Dec 2026, after the Architect's fixes, 0.147.1):**

| | Bytes | Running total |
|---|---|---|
| `main` at 0.147.0 (the roster reminders' timing took 2,273 bytes from the reserve) | 194,984 | 194,984 |
| **Pastoral care and visits – everything, including the reminders and the fixes** | **24,675 (allowed: 24,700, decided 11 Dec 2026)** | **219,659** |
| Left under the test's 243,000 | 23,341 | |
| Song library, Bible readers, Service outline (planned) | 26,000 | 245,659 |

The three modules still planned no longer fit under the test (2,659 bytes short). **Before the song library, move the long comments into a
document** (as the roadmap says; comments are about 30% of the file) or raise the test with the Architect. The fixes of 11 Dec 2026 also
shortened this module's own comments by about 700 bytes to stay inside 24,700.

The plan as first made (10 Dec 2026):

| | Bytes | Running total |
|---|---|---|
| Then | 192,711 | 192,711 |
| **Pastoral care and visits – everything, including the reminders** | **24,000 at most (aim for 22,000)** | 216,711 |
| Song library | 12,000 | 228,711 |
| Bible readers | 5,000 | 233,711 |
| Service outline | 9,000 | 242,711 |
| Kept back for fixes and reviews – never planned against | 13,289 | 256,000 |

- Step 2 adds a test that fails when the file passes **243,000 bytes**, and reports the bytes this module added.
- Firebase has a second limit that no test here shows: the rules **after Firebase has compiled them** may not pass 250 KB. Nobody has
  measured ours. Comments are not compiled, so the text limit should be reached first; if a publish is ever refused for size while the
  file is under 256 KB, this is why. Step 2 reports whether the first publish after its merge went through.
- Comment lines are 60,627 bytes of today's file (31%). Moving the long explanations into a document would free about 40,000 bytes without
  changing one rule. It is not needed for this module; it is the way out if a later one runs short (roadmap).
- **Functions on the top level:** 131 on 11 Dec 2026 (125 when this plan was made); the test allows 150 (Firebase took 178 and refused 215). This module may add **6 at most**:
  `pcWho` (who is asking, once a request), `pcCoord`, `pcTeam`, `pcEntry`, `pcNamed` and `pcLeads` (step 2 replaced `pcLeader` with
  `pcWho` to stay inside the step limit). None spare. Every other helper stands inside its own `match` block.
- A guide for the builder, in bytes: shared helpers 900 · `care` 3,200 · `visits` 3,300 · `visitNotes` 1,700 · `careNeeds` 1,400 · `careRefs` 1,100 ·
  `careTally` 900 · `careReturns` 800 · `careDue` 700 · `careRounds` 700 · `careStats` 600 · `careFlags` 500 · `careTeam` 400 · `visitPlaces` 350 ·
  `careMonth` 300 · `careSent` 100 · settings 600 · the Messages line 900 · the robot's line on `remindTo` 500 · every Care Group leader's list (`settings/careLeads` and the Care Groups line) 600 ·
  a concern about a minister 500 · comments 2,000.

### 7.2 Steps and look-ups: the closest paths
Firestore allows 1,000 steps and 10 document look-ups for one document (20 for a write of several). Each path below is **measured** in step 2,
as pull request 518 was, as the fourth person on one shared sign-in. **Aim: 600 or fewer. Above 900: stop and tell the owner.**

| | Path | Why it is the closest | Look-ups |
|---|---|---|---|
| A | An ordinary reply in **Messages** (about 937 steps today) | The care reminder adds one `allow` line to the same collection. It must start with the test of the id (`pc_`), so that this path grows by 5 steps at most. **If it grows by more, the care reminders are shown without saving a message** (see section 9) and the line is taken out | no more than today |
| B | Write 1 by a **Council member** who holds no other job: visit, note and Concern | The rule tries staff, then named visitor, then leader, and reaches Council last; Council membership costs up to 4 look-ups | 9 of 20 for the write; 8 of 10 for the visit itself (9 when it is a communion visit) |
| C | Write 2 by a **named visitor**: the entry and its timetable | Two documents that check each other | 4 |
| D | The coordinator changes an entry | The longest shape check | 4 |
| E | A **Care Group leader** lists the notes about one person | The most conditions on a read | 3 |
| F | The robot opens one address for a care reminder | The roster rule with one more branch | 4 |

### 7.3 Database reads (the free plan: 50,000 a day)
- **Nobody downloads what they may not read**, and nobody downloads every visit. `plan()` asks for care data only for pastors, the coordinator
  and deputy, people in `carers.visits`, Care Group leaders, the secretary and communion assistants. Everyone else: **no reads at all**. A
  helper is told by a message and then opens that one need.
- Open entries are few (about 40 in a church this size) and are the only list kept up to date. Visits are read one person at a time, when
  someone opens that person's Care tab (the latest 3 months first).
- Expected for this module: about 500 reads a day. **Ceiling: 2,000 a day (4% of the free plan)**, counted in step 2 with the reads counter.

### 7.4 The overview and the reports, without reading every visit
| What | Comes from | Reads |
|---|---|---|
| Cards: Follow-ups due, Seriously ill | the open entries the pastor's app already holds | 0 more |
| Cards: Visited this month, Not visited in a while; the coverage ring; the map's pins and Gaps | `careTally/last`: one date for each household | 1 |
| Graph: visits for each month, by kind; load by visitor | `careTally/{month}`: counts that go up by one with each visit | 1 a month shown |
| Care timeline of one person | that person's visits for the latest 3 months, when opened; earlier ones when asked | about 15 |
| **Monthly summary** (seven measures) | open entries and those closed this month (on time, overdue, people by level, load over 5, bereavement contacts), the month's needs, the month's communion list, the month's tally. Saved as `careMonth/{month}` (with names) and `careStats/{month}` (numbers only) | about 100, once a month, by the coordinator |
| **Council report** (every 6 months) | twelve `careStats` months: this period and the last. The fuel fund figure and the three boxes are typed in and kept in one record of their own (`careStats/council-…`) | 13 |
| **Count again** for one month | that month's visits, once, and the two counts (`careTally`); for a household whose last visit was a mistake, that household's visits | about 100, when the coordinator asks |
| **Yearly report** | twelve `careStats` months | 12 |

The seven measures never need a visit to be read: each entry carries `first` and `onTime`, `due`, `done` and its dates; each need carries
`by` and `done`. Council and the congregation read `careStats` only, which holds numbers and three short boxes of the coordinator's own
words ("What went well", "What is hard", "What we ask of Council").

## 8. Dates that make follow-ups
`Visits.followUps(entry, settings)` (pure, tested) turns dates into what is due:
- **Planned operation (`op`)**: prayer the day before (the coordinator and the Rector; a line on the coordinator's checklist to tell the prayer team,
  with consent); a call 3 days after.
- **Discharged (`out`)**: a call or visit within a week; three meal needs suggested for the first 3 days, for the coordinator to give to helpers.
- **A death (`loss`)**: contact after 1 week, 1 month, 3 months and 6 months, at the first Christmas and on the first anniversary. People
  already records deaths and late spouses: when one is recorded, the pastors' Home suggests adding the family to the care list. It is never
  added by itself; a pastor decides whether, and who (decided 11 Dec 2026).
- **Communion round**: in the week after the first Sunday, everyone at care level 4 and anyone with `comm`, grouped by area (`careRounds`).
- **Monthly return**: each visitor, by the 5th. **Monthly summary**: the coordinator, by the 10th.
- **Safeguarding check**: a reminder a month before `renew`.

## 9. Reminders
The same split as roster reminders (decided 9 Dec 2026).

**In Messages: each person's own app writes the reminder to themselves** (`Store.careTick`, with the roster timer), from what that person
may already read. A visitor's app sees their people; a leader's app sees their group's; a minister's app sees care levels 1 and 2. The message
holds **no words**: a kind, a date and an id (`pc_<kind>_<key>_<person>`). The screen makes the sentence when it is shown, with initials.
So nothing about anyone's health is stored in Messages, and a closed entry's reminders show as no longer needed. Three reminders go from
one person to another, also without words: `pc_help` (you are asked to help), `pc_ack` ("contact has been made", to whoever sent a
referral) and `pc_done` (your concern was dealt with).

**By email: the robot** (`robot/care-reminders.js`, a second job in the roster reminders workflow with the same sign-in and Gmail
settings; `docs/architecture/handover/visits-robot-opus.md`).
- **What it may read:** the church's settings, the timetables (`careDue`), the flags (`careFlags`), its own notes (`careSent`), and **one
  person's address at a time** (`remindTo`, exactly as for roster reminders: it writes down which timetable it is about, the rules check
  that the timetable names that person, and the address opens for 10 minutes).
- **What it never reads:** the care list, visits, notes, needs, referrals, returns, visitors' dates, communion lists, counts, reports, People.
- A timetable holds codes, dates, person ids and initials. The codes are neutral (`visit`, `late`, `late3`, `list`, `contact`, `round`,
  `pray`, `help`, `record`, `return`, `check`; `ccheck` is Messages only): the robot cannot tell an operation from a birthday.
- Once a day, after 07:00, it sends what is due: **one email for each person**, initials only, no care level, no place, no reason, never to a
  group. Every hour it looks only at the flags (a new referral, a concern, a concern about a minister) and emails the people who must act, saying only that something
  is waiting.
- It notes each reminder before sending, so none goes twice. Its log prints counts only.
- **No SMS in this build**. Nothing goes until **Settings → Reminders → Pastoral care** is switched on (`careRemindOn`).

| Reminder | To | When | Code |
|---|---|---|---|
| Your visits this week | each visitor | Monday morning | `visit` |
| Visit overdue | the visitor | the day after it was due | `late` |
| Still overdue | the caring group's leaders (the coordinator when there is no group), plus the coordinator and the Rector at care levels 1 and 2 | 3 days after it was due | `late3` |
| Care levels 1 and 2 list | the coordinator and the Rector | Monday morning (decided 11 Dec 2026) | `list` |
| Bereavement contact due | the named visitor and the Rector | a week before | `contact` |
| Communion round | ministers and communion assistants | the week before | `round` |
| Please pray and make contact tomorrow (an operation) | the coordinator and the Rector; the prayer team only by a person's hand | the day before | `pray` |
| Help booked | the helper | the day before | `help` |
| Visit record missing | the visitor | 2 days after the day they planned to go (`plan`), if nothing is recorded | `record` |
| Monthly return | each visitor | the 1st, and the 4th if it is not in | `return` |
| Safeguarding check due | the visitor | a month before | `check` |
| Is the list of concern contacts still right? | every pastor and every Administrator | 12 months after it was last confirmed, then every 2 weeks until an Administrator confirms | `ccheck` |

**Keeping the concern contacts right** (decided 11 Dec 2026). Someone must keep the list (`careConcernIds`) up to date as people change jobs.
- **Who changes it:** Administrators only, and **never an Administrator who also has the Pastor role** (decided 11 Dec 2026). A pastor,
  the coordinator or the Rector cannot change it, so no minister can quietly take a churchwarden off it. **A church whose only
  Administrator is a minister must appoint a second Administrator to set this list.**
- **Who is told of a change, and for how long:** everyone on the old list and everyone on the new list, **at once, by Messages** (no
  words stored: `pc_clist_<in|out|same>_<change>_<person>`; the screen makes the sentence). A person taken off the list is told **once**,
  about the change that removed them ("you are no longer on the list"), and **never again**: later changes are not sent to them, and they
  cannot read the list. Everyone still on the list, and anyone added, is told of every change from then on. The change itself (who, when,
  which people) is kept in the audit log like other changes to who sees what.
- **The yearly check:** the list carries the date it was last confirmed (`careConcernOk`: date and Administrator). Twelve months after
  that, every pastor and every Administrator is asked in Messages "Is the list of concern contacts still right?" (`ccheck`), and the same
  question shows as a card on Home for them and as a line in Church health (a count, no names). It repeats every 2 weeks until an
  Administrator presses **This list is right** or changes the list (which also confirms it). Pastors are asked so that a wrong list is
  noticed; they tell an Administrator, who changes it. Messages only in this build: no email, so the robot reads nothing more.

The coordinator also gets a weekly checklist on Home and a **Copy for WhatsApp** text for each visitor's week (initials only, no health
details). Both are made on the coordinator's own screen from what they already see; nothing new is stored or sent by the app.

**Closing the loop:** a minister marks a Concern dealt with → the visitor is told (`pc_done`). A referral is marked "contact made" → its
sender is told (`pc_ack`), with no name. With consent, the coordinator tells the prayer team the outcome. Closing an entry deletes its
timetable in the same write, so its reminders stop.

## 10. How long things are kept (one rule, decided 11 Dec 2026)
The church's plan said notes are shredded 12 months after someone leaves the care list, unless safeguarding needs them. The 27 Nov design
kept them while a member, then for a period (`visitsKeep`). **The owner decided (11 Dec 2026): keep for 60 months (5 years) after care
ends.** So `visitsKeep` is 60, the clock starts when care ends, and one number covers everything. The church's own visiting plan should be
changed to say the same.

> **Everything about a person's care – their entry, the facts of their visits, the notes, the needs and the referral – is deleted 60
> months (5 years) after their care ends.** A visit to someone who was never on the care list (and its note) is deleted 60 months after the
> visit. **Totals are numbers only and are kept.**
> **The exception:** anything a pastor marks **Keep for safeguarding** stays until a pastor releases it, and the pastors are reminded once
> a year to look at what is held.

- `visitsKeep` is 60 by default and is also the longest allowed. A church may choose a shorter time (6 to 60 months) in Settings → Pastoral
  care; it may not keep things longer.
- While a person stays on the care list (someone housebound for years), their visits are kept: their timeline and the reports need them.
- POPIA (section 14) allows keeping records only as long as the purpose needs. **The church's reason (owner, 11 Dec 2026):** so that the
  history of a person's care, and any safeguarding question, can be looked back on. The POPIA section gives this reason.
- Leaving the church or dying closes the entry, which starts the same clock. Membership no longer decides anything.
- A person's own request to see or delete what is recorded goes through Privacy and is answered by a pastor, with the same exception.
- Returns are kept 12 months. A refused consent: 30 days. The robot's notes: 2 months.
- **Who deletes:** the rules allow deletion only after the date, only without a hold. The first pastor's or coordinator's app opened after
  the date does it and writes how many to the audit log.

## 11. Privacy and safety (POPIA)
Step 2 writes the "Pastoral care and visits" section of `docs/POPIA.md`. It must say:
- **Purpose:** pastoral care of the sick, the housebound and the bereaved. **Basis for health information: consent** (section 27), recorded
  on the entry with the date and who asked; next of kin when the person cannot.
- **Minimum:** no diagnosis and no medication. The care level, where the person is and the dates are the most the list holds.
- **Who sees what:** section 4, enforced by the database rules and tested, not only hidden on screens.
- **Safeguarding:** the second-adult prompt (under 18, or `two` on the entry); each visitor's check date and its reminder; the Concern.
  The help page notes the Older Persons Act duty to report suspected abuse of an older person (women 60 and over, men 65 and over).
- **Reminders:** initials only, no health details, one person at a time; what the robot reads (section 9); Google delivers the email.
- **Retention:** section 10. **Rights:** to see what is recorded and to ask for deletion, except what safeguarding requires.
- **Logged:** opening an entry, a Care tab or a private note; every change of care level, visitor, consent and hold; every deletion (counts).
- **The map:** area-only pins or off, by the church's setting, for churches under pressure.

## 12. Starting on paper (the pilot begins 1 March 2027)
The coordinator has **Add from the paper list**: a short grid (person, care level, where, visitor, consent, last visited). Each row makes
an entry and, when a last-visited date is given, one fact marked `paper`. Only the coordinator and pastors may record a visit that far back.

## 13. What the pastors see (unchanged from 27 Nov, now fed by section 7.4)
**Pastoral care home**: cards (Visited this month, Follow-ups due, Seriously ill, Not visited in a while), the map (OpenStreetMap, Leaflet
kept in the repository, pins by household whose colour **and** icon show how recent the last visit was, a Gaps layer, Plan a round, area-only
or off), graphs in plain SVG (visits for each month, the coverage ring, load by visitor, a person's care timeline), each person's **Care tab**,
and **My group** for Care Group leaders. Church health gains: overdue by more than a week at care levels 1 and 2, consent not asked after 7
days, visitors carrying more than 5, a safeguarding check past its date, returns missing after the 5th, reminders that failed.

## 14. Decisions
### Decided by the owner, 11 Dec 2026
1. **Coordinator and deputy** manage the whole care list, see the fact of every visit and every need, and read **Team** notes only. The
   deputy has the same rights all the time.
2. **Who chooses whom:** Administrators and the Rector choose the coordinator, the deputy and the communion assistants. The coordinator
   and the pastors appoint pastoral visitors. A coordinator need not be on the staff but must be a Church Partner.
3. **Administrators** do not see the care list or visits unless they also hold a care job. They keep Settings and may delete on a privacy
   request without reading. A mistaken visit is voided by the visitor, the coordinator or a pastor.
4. **"Team"** for a Team note: the pastors, the coordinator and deputy, the person's named visitors, and the leaders of their caring group
   (who never read a pastor's note).
5. **Dropped:** "pastoral staff the Rector adds" and care workers covering "the whole church or certain groups" (27 Nov plan).
6. **Named visitors** see, for their people: the entry, the needs, the dates of everyone's visits, and Team notes.
7. **Every Care Group leader sees the whole Seriously ill list** (everyone at care levels 1 and 2, in any group, once consent is recorded),
   as said on 20 Nov 2026, with the dates of visits to them. Notes, needs and the rest of the care list stay with their own group's people.
8. **Someone in two Care Groups:** one caring group, chosen by the coordinator.
9. **Before consent** only the pastors, the coordinator and deputy, and the named visitor see an entry. Leaders and the secretary see it
   once consent is recorded. A "no" closes the entry, which is deleted after 30 days.
10. **The secretary** sees the Seriously ill list (name, where they are, since when), the dates of visits to those people, and new
    referrals. No notes at all. "Secretary" is the designated job set on 10 Dec 2026.
11. **Communion assistants** see only the month's communion list, tick people off, and may record "Communion at home" without a note.
12. **"Someone is unwell"**: anyone who can sign in may send one (attendees and under-18s too), at most 5 a day each. They read nothing
    back, and are later told only "contact has been made". It goes to the coordinator, the deputy, the pastors and the secretary.
13. **A Concern** is for the pastors only; the coordinator is not told. **A concern about a minister** goes to both churchwardens, the
    Council chair (unless the chair is a minister) and the safeguarding officer, and no pastor can read it.
14. **Monthly returns and safeguarding dates** are seen by the visitor, the coordinator and deputy, and the pastors.
15. **The prayer team** is never told by the app by itself; the coordinator or a pastor presses **Tell the prayer team**, which sends only
    the agreed wording to one message group chosen in Settings.
16. **Reports:** the monthly summary with names is for the Rector, the ministers and the coordinator; Council sees exact totals; the yearly
    report to the congregation gives totals for the year only, never "people by level".
17. **A person asking what is recorded about them** asks through Privacy, and a pastor answers.
18. **Retention: 60 months (5 years)** after care ends (section 10).
19. **Deleting** happens by itself, the first time a pastor or the coordinator opens the app after the date; the count goes to the audit log.
20. **No minister on duty:** what the church's plan sends to "the minister on duty" goes to **the coordinator and the Rector**. The care
    levels 1 and 2 list goes on **Monday morning**.
21. **Messages and email now, SMS later.** A visitor who has switched email off gets no care emails either; Messages always go.
22. **Wording:** "Care level 1 to 4"; for a note, "Who may read this?" – Team, Leader and pastors, Pastors only.
23. **A vulnerable adult:** a switch "A second adult is advised" on the entry, set by the coordinator or a pastor; always on for under-18s.
24. **When a death is recorded in People:** the pastors' Home suggests adding the family to the care list, and a pastor decides; nothing is
    added by itself.

**Confirmed by the owner, 11 Dec 2026:** a Concern that is not about a minister is emailed to every pastor (the coordinator is not told).

**Confirmed by the owner, 11 Dec 2026 (the last open question):** Administrators may change the concern contacts, and every change tells
everyone on the old and the new list (a person taken off is told once, about their own removal, and nothing after that). Ministers and
Administrators are prompted every year to check the list.

**Still to confirm:** nothing. Every question is answered.

### Decided by the owner after the Architect's read of the data layer, 11 Dec 2026 (`claude/visits-data-final-read-fable.md`)
- **D1.** A Care Group leader who is also a person's named visitor, or the coordinator, reads the pastors' Team notes in that second job.
  Accepted; the screen where a pastor chooses a note's privacy says that "Team" includes the named visitors (section 4).
- **D2.** Nobody with the Pastor role changes the concern contacts or their yearly check, even an Administrator. A church whose only
  Administrator is a minister appoints a second Administrator to set this list (section 9).
- **D3.** The Seriously ill list opens the whole entry to the secretary and every Care Group leader. Merged as it is; a small "Seriously
  ill" record (name, care level, place, since, last visit) is split off before the pilot on 1 March 2027, as its own step (section 4, roadmap).
  Designed 12 Dec 2026: `docs/architecture/handover/d3-ill-list-design.md` The entry is closed to them; visits stay as today (owner, 12 Dec 2026).
  **Built** (rules and data, 0.156.3, rules room step 2b, pull request 577; the list's screen is Sonnet's step 2d): `careIll`, `Store.careIllOp`,
  `Visits.illRecord`, section 4.
- **D4.** A note opened on a phone stays in that phone's offline copy until sign-out; nothing is kept on a shared computer. Accepted;
  "notes fetched without a copy on the phone" is on the roadmap.
- **D5.** This module may grow to 24,700 bytes of rules; the whole file stays under 243,000 (section 7.1).
  Now replaced: the module's allowance (37,200 compiled bytes) is in `docs/architecture/handover/rules-room-plan.md` section 6.
- **D6.** The audit log names no person and no note; no separate care log (section 4).

### Decided by the owner, 12 Dec 2026 (step 5c)
- Care records stay out of Version history; the screens keep their own Undo bar (handover item 1).
- Work, Video call and Not known stay saved as `other`; the rules are not changed for them (handover item 2).
- A closed care can be reopened (`Store.careSave` with `open: true`, `Visits.reopen`): a new time on the list, its history kept.

## 15. Out of scope for now
Counselling case notes (a separate, more protected system); prayer requests (already in the prayer features); care reminders by SMS; push
notifications; a link between the fuel fund and Petty cash; anything with real names or addresses in the repository.
