# Plan: Pastoral care and visits – the care list, visits, needs, referrals and reports as one system

Status: **design, waiting for the owner's answers** (Architect, 10 Dec 2026, branch `visits-design-fable`). Nothing is built.
First planned 27 Nov 2026 (visits, map, graphs). This version folds in the church's visiting plan ("Pastoral visiting plan: the sick
and housebound") and replaces the 27 Nov text. The build order and prompts are in the project document
`claude/pastoral-visits-build-prompts.md` (steps 1 to 8; this document is step 1).

Handovers: `docs/architecture/handover/visits-opus.md` (data layer and rules), `visits-sonnet.md` (screens, in two parts) and
`visits-robot-opus.md` (reminders by email).

A module `visits` (`js/mod-visits.js`, pure rules file `js/visits.js`), off until an Administrator switches it on in **Settings → Apps**.
Made-up demo data only: the repository is public, so no real people, notes, addresses or places.

**Anything marked [Q1] to [Q24] is a recommendation, not a decision.** The questions are listed at the end. The builder (step 2) adds the
owner's answers before writing a line of rules.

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
  words, never the number [Q22].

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
| **Pastoral care coordinator** and **deputy** | a new designated job: `settings.careCoordIds` (the coordinator first, the deputy second) | Settings → Access and roles → Designated jobs (`Access.POSITIONS.careCoord`) [Q2] |
| **Pastoral visitors** (the 27 Nov "pastoral care workers") | the job `carers`: `settings.carers.visits` (ids only, so each person's app knows to load their people), with their private dates in `careTeam/{person}` | the coordinator, on the care list's Team tab [Q2] |
| **Communion assistants** | `settings.communionIds` (`Access.POSITIONS.communion`) | Settings → Pastoral care [Q2] |
| Care Group leaders | `careGroups/{id}.leaderIds`, as today (never Midweek Group leaders) | Care Groups |
| Church secretary | the designated job `settings.secretaryIds` (10 Dec 2026), no longer `rosterExtra` | Designated jobs |
| Minister on duty | `settings.careDutyId`; the Rector when it is empty | the coordinator or a pastor, each week [Q20] |
| A helper | whoever is named on a need (any member) | on the need |
| Council members | Leadership, as today (`councilMember()`) | Leadership |

A visitor's rights come from being **named on a person's entry**, not from a list of groups or "the whole church" [Q5].

## 4. Who sees what
**Decided 27 Nov 2026 (unchanged):**
- Staff (Administrators, Pastors, Roster coordinators, Children's ministry) may **record** a visit to anyone.
- A Care Group leader may record visits to people in their own group, and sees the fact of every visit to their group's people.
- A Council member may record their own visits and see those; otherwise totals only.
- Pastors read every fact and every note. A note at **Pastors only** is read by pastors (all of them) and its writer, nobody else.
- **A Care Group leader never reads a note written by a pastor**, at any privacy.
- A visitor always sees their own visits and notes.
- Members and attendees see nothing.
- A second-adult prompt for visits to children. The map uses OpenStreetMap.

**Recommended, waiting for the owner:**

| Who | The care list (an entry) | A visit's fact (who, when, where, by whom) | Notes | Needs | Other |
|---|---|---|---|---|---|
| Pastors | all | all | all | all | concerns, referrals, returns, reports with names |
| Coordinator and deputy [Q1] | all; they add, set care levels, name visitors, close | all | **Team** notes only | all | referrals, returns, the visitors' dates; **not** concerns [Q13] |
| Named visitor [Q6] | the people they are named for | their own, and the dates of every visit to their people | their own, and **Team** notes about their people | their people's | their own monthly return and dates |
| Care Group leader [Q7] [Q8] | their own group's people, once consent is recorded [Q9] | visits to their group's people | **Team** and **Leader and pastors** notes by non-pastors, about their group's people | their group's people's | – |
| Church secretary [Q10] | care levels 1 and 2 only (the Seriously ill list), once consent is recorded | the dates of visits to people on that list | none | none | new referrals |
| Communion assistant [Q11] | nothing | their own | their own | none | the month's communion list: name, address, area; they tick it off |
| Helper | nothing | nothing | nothing | the needs they are named on: what, when, the name and address | – |
| Council member | nothing | their own | their own | none | totals only (`careStats`) |
| Roster coordinator, Children's ministry | nothing | their own (they may record a visit to anyone – decided) | their own | none | – |
| Administrator [Q3] | nothing, unless they also hold one of the jobs above | their own | their own | none | Settings; deleting on a privacy request, without reading (as with pastoral notes today) |
| Anyone signed in [Q12] | nothing | nothing | nothing | nothing | may send "Someone is unwell"; reads nothing back, not even their own |

- **"Team" means** [Q4]: the pastors, the coordinator and deputy, the person's named visitors, and the leaders of the person's caring group
  (but never a pastor's note for those leaders).
- **A Concern** [Q13] is its own note, always **Pastors only**. It goes to the Rector and the minister on duty at once. The visitor who raised
  it is told when a minister marks it dealt with. The fact of the visit does not show that a concern exists.
- **One caring group** [Q8]: an entry names one Care Group (`gid`), chosen by the coordinator when a person is in two.
- **Before consent** [Q9]: an entry whose consent is "not yet asked" is seen only by the pastors, the coordinator and deputy, and the named
  visitor (who goes to ask). Until then the caring group's leaders do not see visits to that person either, and nothing goes to the
  prayer team. If the person says no, the entry is closed as "asked not to be listed" and deleted 30 days later.
- **The prayer team** [Q15] hears only the wording agreed with the person (`prayText`), and only when the coordinator or a pastor presses
  **Tell the prayer team**. The app never sends it by itself.
- **Reports** [Q16]: the monthly summary (with names at care levels 1 and 2) is for the Rector, the ministers and the coordinator. Council
  gets totals. The yearly report to the congregation gives year totals only, never "people by level".
- Opening a person's Care tab, an entry, or a note at **Leader and pastors** or **Pastors only** is written to the audit log (who and when, never the content).

## 5. Data shape
Fifteen small collections. Each has one job and one short rule, and a request rarely looks up more than four documents.
All dates are `yyyy-mm-dd` text unless it says "server time".

| Collection | One document is | Read by (see section 4) | Written by |
|---|---|---|---|
| `care/{person}` | a person's entry on the care list (the id is the person's id, so there can only be one) | pastors, coordinator, named visitors, the caring group's leaders, the secretary (care levels 1 and 2) | coordinator and pastors (everything); named visitors and leaders (dates, consent, follow-ups ticked) |
| `careDue/{id}` | the reminder timetable: one for each open entry, one for each person with reminders about themselves (`u_<person>`), one for the church (`_church`). Codes, dates and ids only | the robot; coordinator and pastors | whoever may change the entry, in the same write; a person for their own |
| `visits/{id}` | the fact of one visit to one person | as section 4 | the visitor; void by the visitor, the coordinator or a pastor |
| `visitNotes/{id}` | the note of a visit (id = the visit's id), or its Concern (id = the visit's id + `_c`) | by note privacy | the visitor |
| `careNeeds/{id}` | one need: what, for whom, who is responsible, done by when | pastors, coordinator, named visitors, leaders, the helper | the same; the helper may only tick it done |
| `careRefs/{id}` | one "Someone is unwell" referral | pastors, coordinator, secretary | anyone signed in (create only) |
| `careFlags/{id}` | "something needs a person now": a new referral or a Concern. An id, a kind and a time – no words | the robot; pastors; coordinator (referrals only) | created with the referral or the Concern |
| `careReturns/{month_person}` | a visitor's monthly return | the visitor, coordinator, pastors [Q14] | the visitor |
| `careTeam/{person}` | a visitor's private dates: trained, safeguarding check, renewal, taking a break | the visitor, coordinator, pastors [Q14] | coordinator and pastors |
| `careRounds/{month}` | the month's communion list, grouped by area, with ticks | pastors, coordinator, communion assistants | coordinator and pastors; an assistant may only tick |
| `careTally/{id}` | running counts: `last` (each household's last-visited date) and one for each month (visits by kind and by visitor) | pastors and coordinator | whoever recorded a visit, one count for that visit |
| `careMonth/{month}` | the coordinator's monthly summary: the seven measures, names at care levels 1 and 2, load, problems | pastors and coordinator | coordinator and pastors |
| `careStats/{id}` | totals with no names: one for each month, and one for each Council or yearly report | pastors, coordinator, Council | coordinator and pastors |
| `visitPlaces/{id}` | a saved hospital, care home or other place: name, kind, latitude, longitude | everyone who can record a visit | coordinator and pastors |
| `careSent/{month}` | the robot's own note of which reminders went, so none goes twice | the robot only | the robot only |

Settings (`settings/church`, which everyone signed in already loads, so nothing private goes here): `careCoordIds`, `communionIds`,
`carers.visits`, `careDutyId`, `careReview` (the weekly review's day and time), `careTimes` (the table in section 2), `careLoad` (5 and 1),
`careRemindOn` (off), `carePrayGroup` (the message group for the prayer team), `visitsMonths` (not visited in N months), `visitsMap`
(`on`, `area`, `off`), `visitsKeep` (months, section 10).

### `care/{person}` – an entry on the care list
- **Where it stands:** `open`, `level` (0 to 4), `why` (`ill`, `housebound`, `bereaved`, `other`), `since`, `levelOn`.
- **Where they are:** `where` (`home`, `hospital`, `carehome`, `other`), `place` (a `visitPlaces` id), `ward` (up to 40 letters).
- **Who cares:** `gid` (the caring Care Group, or empty), `visitors` (up to 4 person ids; the first is the named visitor).
- **Who else may see it** (worked out by `Store`, checked by the rules on every write, so a list can be asked for without extra look-ups or
  hand-made indexes): `forGroup` (the caring group's id once its leaders may see the entry, otherwise empty) and `forOffice` (true while
  the entry is open, at care level 1 or 2, and the secretary may see it). With [Q9] as recommended, both wait for consent.
- **Their card** (`card`: `name`, `ini`, `phone`, `addr`, `hh`, `lat`, `lng`): what a visitor needs to find them, copied from People by the
  coordinator's or a pastor's app and kept in step by `Store`, as Care Group cards are. `ini` is the initials used in every reminder.
- **Consent** (POPIA section 27): `consent` (`none` = not yet asked, `person`, `kin`, `no`), `consentOn`, `consentBy` (who asked), `kin`
  (the next of kin's name, up to 60 letters).
- **Prayer team:** `pray` (`no`, `yes`, `ask`), `prayText` (up to 300 letters: what the prayer team may be told).
- **Switches:** `comm` (on the communion round), `two` (a second adult is advised [Q23]).
- **Referred by:** `ref` (`by`, `on`, `id` of the referral).
- **Dates that make follow-ups:** `op` (planned operation), `out` (discharged), `loss` (a death in the family) and `lossWho`.
- **Visits:** `first` (first contact) and `onTime` (was it within the care level's time), `last`, `lastKind`, `lastBy`, `lastMin` (last visit
  by a minister), `plan` (the day the visitor means to go), `due`, `dueKind` (`visit`, `call`), `dueSet` (changed by hand), `minDue`,
  `done` (the follow-ups already made, as short codes such as `op+3`, `b30`).
- **Closed:** `closedAt` (server time), `closedWhy` (`recovered`, `moved`, `died`, `declined`, `other`), `closedBy`. Closing sets `level` to
  0 (the level it ended at is kept in `levelEnd`), empties `visitors`, `forGroup` and `forOffice`, and deletes the entry's timetable: a
  closed entry is seen only by the pastors and the coordinator. `times` counts how often the person has been on the list.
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
`gid` and `ill` are copied from the entry's `forGroup` and `forOffice` when the person is on the care list, so a visit is never shown to
someone the entry itself is hidden from. Lists are asked for with "equals" only (the person, the group, the month `ym`) and sorted on the
phone, so the church makes no index by hand.

### `visitNotes/{id}` – the note
`v` (the visit), `pid`, `gid`, `privacy` (1 to 3), `writerRole`, `createdBy`, `createdAt`, `text` (up to 2,000 letters), `hold`.
The copy of `pid`, `gid`, `writerRole` and `createdBy` is checked against the visit when the note is written, so reading a note needs no
look-up of the visit. A Concern is the note with id `<visit>_c`: always privacy 3, with a `careFlags` document beside it.

### The rest, briefly
- `careNeeds/{id}`: `pid`, `gid`, `kind` (`meal`, `lift`, `errand`, `minister`, `communion`, `other`), `who` (the person responsible), `by`
  (the done-by date), `text` (up to 120 letters, no health details), `to` (`name`, `addr`: copied only once someone is responsible),
  `done`, `doneBy`, `fromVisit`.
- `careRefs/{id}`, id = `<sender>_<yyyymmdd>_<0 to 4>` (so nobody can send more than 5 a day): `name`, `pid` (if they picked the person),
  `where`, `since`, `knows`, `wantsVisit`, `pray`, `phone` (the sender's), `urgent`, `from`, `at`, `state` (`new`, `contacted`, `added`,
  `closed`), `handledBy`, `handledAt`.
- `careFlags/{id}`: `kind` (`ref`, `concern`), `at`, `by`, and for a Concern `doneAt`, `doneBy`.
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
when it is back. The coordinator has **Count again** for the month, which reads that month's facts once and puts the counts right.

Nothing is deleted from a phone. A mistake is **voided** with a reason. The visitor may change their own visit for 24 hours.
The Undo bar works as everywhere. **Version history does not keep care records**: it is read by Administrators and Pastors, and it would
carry notes to people who may not read them. Each entry keeps its own short `log` instead.

## 7. Budgets
### 7.1 The size of the rules
`firestore.rules` is **192,711 bytes** (10 Dec 2026). Firebase refuses a file over 256 KB. Planned against 256,000 bytes:

| | Bytes | Running total |
|---|---|---|
| Today | 192,711 | 192,711 |
| **Pastoral care and visits – everything, including the reminders** | **24,000 at most (aim for 21,000)** | 216,711 |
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
- **Functions on the top level:** 125 today; the test allows 150 (Firebase took 178 and refused 215). This module may add **6 at most**:
  `pcCoord`, `pcTeam`, `pcEntry`, `pcNamed`, `pcLeads` and one spare. Every other helper stands inside its own `match` block.
- A guide for the builder, in bytes: shared helpers 900 · `care` 3,200 · `visits` 3,300 · `visitNotes` 1,700 · `careNeeds` 1,400 · `careRefs` 1,100 ·
  `careTally` 900 · `careReturns` 800 · `careDue` 700 · `careRounds` 700 · `careStats` 600 · `careFlags` 500 · `careTeam` 400 · `visitPlaces` 350 ·
  `careMonth` 300 · `careSent` 100 · settings 600 · the Messages line 900 · the robot's line on `remindTo` 500 · comments 2,000.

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
| **Council report** (every 6 months) | twelve `careStats` months: this period and the last. The fuel fund figure is typed in | 12 |
| **Yearly report** | twelve `careStats` months | 12 |

The seven measures never need a visit to be read: each entry carries `first` and `onTime`, `due`, `done` and its dates; each need carries
`by` and `done`. Council and the congregation read `careStats` only, which holds numbers and three short boxes of the coordinator's own
words ("What went well", "What is hard", "What we ask of Council").

## 8. Dates that make follow-ups
`Visits.followUps(entry, settings)` (pure, tested) turns dates into what is due:
- **Planned operation (`op`)**: prayer the day before (the minister on duty; a line on the coordinator's checklist to tell the prayer team,
  with consent); a call 3 days after.
- **Discharged (`out`)**: a call or visit within a week; three meal needs suggested for the first 3 days, for the coordinator to give to helpers.
- **A death (`loss`)**: contact after 1 week, 1 month, 3 months and 6 months, at the first Christmas and on the first anniversary. People
  already records deaths and late spouses: when one is recorded, the pastors' Home suggests adding the family to the care list. It is never
  added by itself [Q24].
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
  `pray`, `help`, `record`, `return`, `check`): the robot cannot tell an operation from a birthday.
- Once a day, after 07:00, it sends what is due: **one email for each person**, initials only, no care level, no place, no reason, never to a
  group. Every hour it looks only at the flags (a new referral, a Concern) and emails the people who must act, saying only that something
  is waiting.
- It notes each reminder before sending, so none goes twice. Its log prints counts only.
- **No SMS in this build** [Q21]. Nothing goes until **Settings → Reminders → Pastoral care** is switched on (`careRemindOn`).

| Reminder | To | When | Code |
|---|---|---|---|
| Your visits this week | each visitor | Monday morning | `visit` |
| Visit overdue | the visitor | the day after it was due | `late` |
| Still overdue | the caring group's leaders (the coordinator when there is no group), plus the minister on duty at care levels 1 and 2 | 3 days after it was due | `late3` |
| Care levels 1 and 2 list | the minister on duty | the morning of the weekly review [Q20] | `list` |
| Bereavement contact due | the named visitor and the minister on duty | a week before | `contact` |
| Communion round | ministers and communion assistants | the week before | `round` |
| Please pray and make contact tomorrow (an operation) | the minister on duty; the prayer team only by a person's hand [Q15] | the day before | `pray` |
| Help booked | the helper | the day before | `help` |
| Visit record missing | the visitor | 2 days after the day they planned to go (`plan`), if nothing is recorded | `record` |
| Monthly return | each visitor | the 1st, and the 4th if it is not in | `return` |
| Safeguarding check due | the visitor | a month before | `check` |

The coordinator also gets a weekly checklist on Home and a **Copy for WhatsApp** text for each visitor's week (initials only, no health
details). Both are made on the coordinator's own screen from what they already see; nothing new is stored or sent by the app.

**Closing the loop:** a minister marks a Concern dealt with → the visitor is told (`pc_done`). A referral is marked "contact made" → its
sender is told (`pc_ack`), with no name. With consent, the coordinator tells the prayer team the outcome. Closing an entry deletes its
timetable in the same write, so its reminders stop.

## 10. How long things are kept (one rule, recommended [Q18])
The church's plan: notes shredded 12 months after someone leaves the care list, unless safeguarding needs them. The 27 Nov design: kept
while a member, then archived for a period (`visitsKeep`). They disagree on when the clock starts. **Recommended: the church's plan wins,
and `visitsKeep` becomes its number of months.**

> **Everything written about a person's care – their entry, the notes, the needs and the referral – is deleted `visitsKeep` months after
> their care ends** (12 unless the church chooses another number from 6 to 24). For a visit to someone who was never on the care list, the
> clock starts on the day of the visit. **The bare fact of a visit** (the date, the kind, who went – no words) **is kept for 24 months**, so
> coverage and the reports work, and then deleted. **Totals are numbers only and are kept.**
> **The exception:** anything a pastor marks **Keep for safeguarding** stays until a pastor releases it, and the pastors are reminded once
> a year to look at what is held.

- Leaving the church or dying closes the entry, which starts the same clock. Membership no longer decides anything.
- A person's own request to see or delete what is recorded goes through Privacy and is answered by a pastor, with the same exception [Q17].
- Returns are kept 12 months. A refused consent: 30 days. The robot's notes: 2 months.
- **Who deletes:** the rules allow deletion only after the date, only without a hold. The first pastor's or coordinator's app opened after
  the date does it and writes how many to the audit log [Q19].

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

## 14. Questions for the owner
Each has a recommendation. Until they are answered, nothing in section 4 marked [Q] is settled.

**Who sees what**
1. **The coordinator and deputy.** May they manage the whole care list, see the fact of every visit and every need, and read **Team** notes but
   not **Leader and pastors** or **Pastors only** notes? And does the deputy have the same rights all the time, or only when standing in?
   *Recommended: yes to the first; the deputy the same, all the time.*
2. **Who chooses whom?** *Recommended: Administrators and the Rector choose the coordinator, the deputy and the communion assistants. The
   coordinator and the pastors appoint pastoral visitors. A coordinator need not be on the staff, but must be a Church Partner.*
3. **Administrators.** Today they see everything except pastoral and medical notes. Should they see the care list and visits?
   *Recommended: no, unless they also hold a care job. They keep Settings, and can delete on a privacy request without reading. A mistaken
   visit is then voided by the visitor, the coordinator or a pastor.*
4. **Who is "the team" for a Team note?** *Recommended: the pastors, the coordinator and deputy, the person's named visitors, and the leaders
   of their caring group (who never read a pastor's note).*
5. **Two older ideas.** The 27 Nov plan had "pastoral staff the Rector adds", who saw everything, and pastoral care workers who could cover
   "the whole church or certain Care Groups". *Recommended: drop both. The coordinator and named visitors do the same work with clearer limits.*
6. **Named visitors.** May a visitor see, for the people they are named for: the entry, the needs, the dates of everyone's visits to that
   person, and Team notes about them? *Recommended: yes.*
7. **Care Group leaders.** On 20 Nov you said leaders could see everyone on the Seriously ill list. Should a leader see everyone, or only the
   people in their own group? *Recommended: their own group only, because the person agreed to be cared for, not to be listed for all leaders.*
8. **Someone in two Care Groups.** *Recommended: the coordinator chooses one caring group for the entry. The other group's leaders see nothing
   unless one of them is named as a visitor.*
9. **Before consent is recorded.** Who may see an entry marked "not yet asked"? *Recommended: the pastors, the coordinator and deputy, and the
   named visitor who goes to ask. The Care Group leaders and the secretary see it once consent is recorded. If the person says no, the entry
   is closed and deleted after 30 days.*
10. **The church secretary.** *Recommended: sees the Seriously ill list (care levels 1 and 2: the name, where they are, since when), the dates
    of visits to those people, and new referrals. Reads no notes at all. "Secretary" means the designated job set on 10 December.*
11. **Communion assistants.** *Recommended: they see only the month's communion list (name, address, area), tick each person off, and may record
    "Communion at home" without a note. Nothing else.*
12. **"Someone is unwell".** *Recommended: everyone who can sign in may send one, attendees and under-18s too, at most 5 a day each. They read
    nothing back, not even their own. Later they are told only "contact has been made". It goes to the coordinator, the deputy, the pastors
    and the secretary.*
13. **A Concern.** *Recommended: always Pastors only (and the visitor who wrote it). It is emailed at once to the Rector and the minister on
    duty, saying only that a concern is waiting. The coordinator is not told. A concern about a minister is raised outside the app; the help
    page says with whom.* **Who should that be?**
14. **A visitor's monthly return and safeguarding dates.** The return says how the visitor is doing. *Recommended: both are seen by the visitor,
    the coordinator and deputy, and the pastors. Nobody else.*
15. **The prayer team.** *Recommended: the app never tells the prayer team by itself. The coordinator or a pastor presses "Tell the prayer
    team", which sends only the wording agreed with the person, to one message group chosen in Settings. The outcome is told the same way.*
16. **Reports.** *Recommended: the monthly summary with names is for the Rector, the ministers and the coordinator. Council sees exact totals.
    The yearly report to the congregation gives totals for the year only, never "people by level", so nobody can be worked out.*
17. **A person asking what is recorded about them.** *Recommended: they ask through Privacy and a pastor answers, because a note may mention
    someone else or be held for safeguarding. It is not something they open themselves.*

**How long things are kept**
18. **One rule.** *Recommended: section 10 – everything about a person's care goes 12 months after their care ends (the church may choose 6 to
    24), the bare fact of a visit after 24 months, totals stay, and "Keep for safeguarding" holds a record until a pastor releases it.*
19. **Deleting.** *Recommended: by itself, the first time a pastor or the coordinator opens the app after the date, with the number written to
    the audit log. The other choice is a line on Church health that a person must press each month.*

**Reminders**
20. **The minister on duty and the weekly review.** *Recommended: the coordinator or a pastor sets the minister on duty each week; when nobody
    is set, it is the Rector.* **Which day and time is the weekly review?** (The care levels 1 and 2 list goes that morning.)
21. **Email and SMS.** *Recommended: Messages and email now; SMS later, with the roster's monthly limit. A visitor who has switched email off
    on their Me page gets no care emails either; Messages always go.*

**Wording and safety**
22. **Two kinds of level.** *Recommended: screens say "Care level 1 to 4" for how ill someone is, and for a note ask "Who may read this?":
    Team, Leader and pastors, Pastors only – words, never numbers.*
23. **A vulnerable adult.** The second-adult prompt needs to know who is vulnerable. *Recommended: a switch "A second adult is advised" on the
    person's entry, set by the coordinator or a pastor; always on for under-18s.*
24. **When a death is recorded in People.** *Recommended: the pastors' Home suggests adding the family to the care list. Nothing is added by itself.*

## 15. Out of scope for now
Counselling case notes (a separate, more protected system); prayer requests (already in the prayer features); care reminders by SMS; push
notifications; a link between the fuel fund and Petty cash; anything with real names or addresses in the repository.
