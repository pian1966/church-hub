# Pastoral care and visits – the data layer (for Opus, high effort)

**Model: Senior (Opus).** New collections, `firestore.rules`, `js/store.js`, `js/access.js` and who may read or write what: by
`docs/architecture/MODELS.md` rule 1 no lighter model does this. This is step 2 of `claude/pastoral-visits-build-prompts.md` (the project
document). The Architect reads your pull request before it is merged (step 3). Sonnet builds the screens afterwards (`visits-sonnet.md`),
and the reminder robot is a later step of yours (`visits-robot-opus.md`) – **but every rule the robot needs is written now**, so the
Architect reads all the rules once.

Read `docs/PASTORAL-VISITS-PLAN.md` first, all of it. It is the design; this page is how to build its data layer. Where they differ, the
plan wins: stop and say so.

## Before anything else: the owner's answers
The owner answered all 24 questions on 11 Dec 2026 (plan section 14, "Decisions"). Changed from the recommendations: **every Care Group
leader sees the Seriously ill list** (7), **records are kept 60 months** (18), **a concern about a minister goes to the churchwardens, the
Council chair and the safeguarding officer** (13), and **"the coordinator and the Rector" replace the minister on duty** (20). The owner
confirmed that a Concern is emailed to every pastor, gave the reason for 5 years (plan section 10), and settled the last open question:
**Administrators change the concern contacts, everyone on the old and new list is told, and ministers and Administrators are asked every
year to check it** (plan section 9, "Keeping the concern contacts right"). Nothing is left to confirm. Then merge the design (step 2 of the project document).

## Built in step 2 (0.146.9, branch `visits-data-opus`) – and where it differs from this page
Everything below was built as written, except these, each for the reason given (the Architect checks them in step 3):
- **`careConcernOk` is `{ on, by }`**, `on` today's date as a number (`yyyymmdd`, the server's day: the rules compare it with
  `request.time`), not a time. The app copies settings as plain data and writes the whole record back; a time read from the database would
  come back as plain numbers and every later Settings save would be refused.
- **The Care Groups rule does not check `settings/careLeads`.** `Store.careLeadsSync` keeps it in step (on every change of a Care Group's
  leaders by an Administrator or Pastor, and once a session on a pastor's app), and Church health counts any difference. A rule would refuse
  Care Group saves from phones still on the older app while the new rules are live, and imports; the list only ever opens the Seriously
  ill list (care levels 1 and 2, after consent) to Care Group leaders, so missing someone is the safe way round.
- **Reminder message ids are `pc_<code>_<yyyymmdd>_<person>`** (one a kind a day), not keyed by the person cared for: Administrators and
  Pastors can open every message, and an id naming someone would tell an Administrator who is on the care list. The screen lists who it
  is about from its own data. Person-to-person: `pc_help_<need>`, `pc_ack_<referral>`, `pc_done_<visit>`, `pc_clist_<in|out|same>_<ms>_<person>`.
  No `pc_done` for a concern about a minister (a pastor could open it).
- **`careDue.to` may hold 30 people** (not 12): the church's timetable names the coordinator, deputy, Rector, pastors, concern contacts,
  ministers, communion assistants and the secretary.
- **A note always has `about`** (`''` or `'minister'`), so a list can say `about == ''` and the rules can prove a list never reaches a
  concern about a minister. The read rules are written without `? :` so a list can be proved.
- **A need has `doneOn`** (the day it was done), for "needs met by their done-by date".
- **A visit's own `hold` is not kept**: a hold on the entry keeps its visits (and a note's own hold keeps the note).
- **Deleting notes:** a note may be deleted by the team once its visit is gone (the visit's rule holds the dates); a concern about a
  minister only by the concern contacts, or by the team once its visit is gone and `visitsKeep` months after it was written.
- **The shared helpers take who is asking** (`pcWho()`: their ids, roles and the church's settings, worked out once a request and handed
  on as `w`): `pcCoord(w)`, `pcTeam(w)`, `pcNamed(w, e)`, `pcLeads(w, g)`, `pcEntry(pid)`; `pcLeader` is gone (the two places that need
  every Care Group leader read `settings/careLeads` themselves). The first version called `isMe`/`meIn`/`isRole` again and again and went
  over 1,000 steps on a shared sign-in (measured: a visit, a leader's list of notes, the Rector's Settings change). `pcNamed` checks one id
  at a time with `in`, because Firestore cannot prove `hasAny` for a list asked for with array-contains. The pastoral Settings branch
  is tested first, so other Settings changes pay only its cheap key check. Measured after: B 707, C 443, D 347, E 144, F 365, G 144,
  H 162, I/J 407; A (an ordinary Messages reply) 820 with or without the care line.
- **The secretary** is a designated job (`settings.secretaryIds`) everywhere here.
- **Not built here** (later steps): a referral or a need's tick waiting offline (a visit does wait), a helper's own "the day before"
  reminder in Messages (the robot emails it), and Messages showing `pc_` messages. The menu place is agreed (below); the part stays a placeholder until the screens.

**Also different from this page, found by the Architect's read (11 Dec 2026) and settled in the fixes (0.147.1):**
- **Notes on the phone** (decision D4): every note a person opens is kept in their phone's offline copy until they sign out, as every
  other private record is. Not on a computer ticked "shared or public" (nothing is kept there). "Notes fetched without a copy" is on the roadmap.
- **A visit offline** waits only where changes may wait (`Offline.WAIT.visits`; never on a shared or public computer, nor while viewing as
  someone else); otherwise it is refused with the usual offline message.
- **The concern contacts**: the list, `careConcernOk` and every notice are now one write (built first as a write followed by the notices).
  Nobody with the Pastor role changes them, an Administrator included (decision D2).
- **`careStats`**: every count is checked to be a number (`okS`), and `people` and `kinds` hold at most 4 and 9 boxes.
- **The read figures** for a pastor, a named visitor and a leader are in the pull request (they were missing).
- **`pc_help`** may be sent by anyone who may write the need: the team, its writer, the person's named visitors and the caring group's
  leaders (it was the team or the writer only).
- **Needs** are deleted by the team only once the person's entry is closed or gone (the team could delete one at any time).
- **A visit to someone whose entry is closed, or still waiting for consent:** a closed entry counts as none, and the caring group's leader
  may record a visit before consent with no group; the app tries each Care Group the person is in, then none.
- **Deleting:** a deletion request never deletes a held entry, its visits or a held note; nobody can bring a closed entry's date forward
  (relabel it "declined", or keep an earlier date when closing again). The daily clean-up asks for what may be past its date and deletes
  an entry with its visits, notes, flags, needs and referrals (the entry last), returns after 12 months, and the monthly summary and
  round after `visitsKeep` months.
- **The audit log** names no person, no note and no care level (decision D6); opening a concern about a minister is not logged.
- **Flags** carry `open` (true when made, false when dealt with); every list of flags asks for `open == true`, and referrals for
  `state in ['new', 'contacted']`.
- **Any pastor** may change `carers` (the visitors' list), so naming a visitor on an entry puts them on it.
- **A writer's own notes** are asked for as two lists, `about == ''` and `about == 'minister'` (with `createdBy` and `pid`): the real rules
  refuse one list that doesn't say which kind of note it is (found on GitHub's emulator, 11 Dec 2026).

## Limits (plan section 7) – none of these is a suggestion
- **Bytes:** everything this module adds to `firestore.rules`, comments included, is **24,000 bytes at most; aim for 22,000**. Report the
  file's size before and after. Add to `tests/access.test.js` (beside the count of top-level functions): the file is at most **243,000
  bytes**, and the test prints the size.
- **Top-level functions: 6 at most** – `pcCoord`, `pcTeam`, `pcEntry`, `pcNamed`, `pcLeads`, `pcLeader`. None spare. Everything else stands inside
  its own `match` block (CLAUDE.md, Rules). Plain keyboard characters only.
- **Steps:** measure paths A to F of plan section 7.2 with the padding tool (the roadmap asks for it to be rebuilt as a kept tool: do
  that here, as `tools/rule-steps.mjs` or similar, calibrated on a collection of its own), as the fourth person on one shared sign-in.
  **Aim 600. Above 900 on any path: stop and tell the owner.** Path A (an ordinary reply in Messages, about 937 today) may grow by **5
  steps at most**; if it grows by more, take the Messages line out, tell the owner, and Sonnet shows reminders without saving them.
- **Look-ups:** 9 at most for any one document (Firestore allows 10), 12 for a whole write (it allows 20). Count them on path B.
- **Reads:** `plan()` asks for care data only for the people in plan section 7.3. Members and attendees: none. Count a pastor's, a
  visitor's and a leader's first load with the reads counter and put the figures in the pull request (ceiling for a church of 300: 2,000 a day).
- Firebase also allows at most 7 arguments and 10 `let` lines in one function, and compiles the rules to at most 250 KB (only publishing
  shows that one): after the merge, check that the rules published and say so.
- **No index made by hand:** every list is asked for with "equals" and "in" only, never a range or an order. Sort on the phone.

## 1. Access (`js/access.js`, `tests/access.test.js`)
- `POSITIONS.careCoord` (`key: 'careCoordIds'`, at most 2: the coordinator, then the deputy), `POSITIONS.communion`
  (`key: 'communionIds'`) and `POSITIONS.careConcern` (`key: 'careConcernIds'`, up to 5: both churchwardens, the Council chair unless the
  chair is a minister, the safeguarding officer; changed by Administrators only). `JOBS.carers` (`key: 'carers'`, `parts: ['visits']`, no defaults).
- A `PARTS` entry `visits` (`optIn: true`), with permissions for the screens only: `visits.record`, `visits.list` (the care list:
  coordinator, deputy, pastors), `visits.mine` (a named visitor), `visits.group` (a Care Group leader), `visits.ill` (the Seriously ill list: the secretary and every Care Group leader),
  `visits.round` (communion assistants), `visits.overview` (pastors and the coordinator), `visits.totals` (Council), `visits.refer`
  (everyone), `visits.settings`. `Hub.can` answers from the settings and groups the app already holds; the screens never work these out.
- Its place in `Access.MENU`: under "Church family and serving", after Care Groups. **Confirmed by the owner on 11 December 2026**
  (CLAUDE.md, App order).

## 2. Rules (`firestore.rules`, one section "Pastoral care and visits"; the copy in `tests/fake-firebase.js`; `plan()`)
The sketch below is the intent. Write the smallest rules that enforce it. `d` is the new document, `was` the old one.

**Shared helpers (the 6 top-level functions)**
- `pcCoord()`: signed in and `meIn(churchSettings().get('careCoordIds', []))`.
- `pcTeam()`: `isRole(['pastor']) || pcCoord()`.
- `pcEntry(pid)`: the data of `care/{pid}`. `pcNamed(e)`: `meIn(e.get('visitors', []))`. `pcLeads(g)`: `g != '' && leadsCare(g)`.
- `pcLeader()`: `meIn(get(settings/careLeads).data.get('ids', []))` – leads any Care Group (one look-up).
- The secretary is `meIn(churchSettings().get('secretaryIds', []))`; a communion assistant `meIn(... 'communionIds' ...)`. Written where used.
- Order every `||` from cheapest to dearest: role, then settings, then the document's own lists, then a look-up, and Council last.

**`care/{pid}`**
- Read: `pcTeam()`, or `pcNamed(resource.data)`, or `pcLeads(resource.data.forGroup)`, or `resource.data.forList == true` and (the
  secretary or `pcLeader()`).
  The lists asked for: `open == true` (team), `visitors array-contains-any` my ids, `forGroup == <group>`, `forList == true`.
- Create and full update: `pcTeam()`. Check the keys (`hasOnly`), `level` 0 to 4, `visitors` a list of at most 4, `open` a bool, the text
  sizes (`ward` 40, `kin` 60, `prayText` 300), `log` at most 30 lines matching `^[A-Za-z0-9 :>_-]*$` when joined, and:
  - `forGroup == (shared ? gid : '')` and `forList == (shared && open && level in [1, 2])`, where `shared` is `open` and `consent in
    ['person', 'kin']` (decided 11 Dec 2026). If `gid != ''`, the group exists, is not a Midweek Group (`type != 'life'`) and has
    `pid` in `memberIds`.
  - closed (`open == false`): `level == 0`, `visitors == []`, `forGroup == ''`, `closedAt == request.time` when it changes, `closedWhy`
    one of the five, and **`!existsAfter(careDue/pid)`** (closing cancels the reminders).
  - open: `existsAfter(careDue/pid)` and that timetable's `due` equals this entry's `due` (so the two never disagree).
- Touch (a named visitor, or a leader of `forGroup`): `onlyChanges` of `first`, `onTime`, `last`, `lastKind`, `lastBy`, `lastMin`, `plan`,
  `due`, `dueKind`, `minDue`, `done`, `consent`, `consentOn`, `consentBy`, `kin`, `pray`, `prayText`, `forGroup`, `forList`, `log`, `updatedAt`
  – with the same `forGroup`/`forList` check, and `consentBy` one of my ids when consent changes. Never `level`, `visitors`, `gid`, `open`, `hold`.
- `hold` and `holdBy`: a pastor only.
- Delete: `may('privacy')` (a deletion request, without reading), or `pcTeam()` when `hold != true`, the entry is closed and
  `request.time > closedAt + duration.value(keep * 30, 'd')` – `keep` is `churchSettings().get('visitsKeep', 60)` (6 to 60, checked on
  the settings write); 30 days flat when `closedWhy == 'declined'`.

**`visits/{id}`**
- Create: signed in, `d.createdBy` is me and is in `d.by`, `d.createdAt == request.time`, `d.writerRole == (isRole(['pastor']) ? 'pastor'
  : 'other')`, keys and sizes, `kind` and `where` from their lists, `ym == day[0:7]`, `day` not after tomorrow and not more than 60 days
  back unless `pcTeam()` (the paper list), no `void`. And one of:
  1. `staff() || pcCoord()` – anyone;
  2. `pcNamed(pcEntry(d.pid))`;
  3. `pcLeads(d.gid)` and `d.pid` in that group's `memberIds`;
  4. `d.kind == 'communion'` (tested first, so no other visit pays for the look-up), `d.hasNote == false`, a communion assistant, and
     `d.pid` in this month's `careRounds` `rows`;
  5. `councilMember()` (last: it is the dearest).
- `d.gid` is empty, or the creator's own group (case 3), or the entry's `forGroup`. `d.ill` is true only when the entry's `forList` is true.
  (When the person has no entry, `gid` may be any Care Group that has `pid` in `memberIds`, and `ill` is false.)
- Read: `pcTeam()`; me in `createdBy` or `by`; `pcLeads(resource.data.gid)`; `resource.data.ill == true` and (the secretary or `pcLeader()`);
  `pcNamed(pcEntry(resource.data.pid))`. Lists: `pid ==`, `gid ==`, `ill == true`, `by array-contains-any`, each with `ym in […]`.
- Update: the creator within 24 hours (`request.time < resource.data.createdAt + duration.value(24, 'h')`), keeping `pid`, `createdBy`,
  `createdAt`, `writerRole`, `gid`, `ill`; or a void – `onlyChanges(['void'])`, set once, `why` 3 to 300 letters, `by` me, by the
  creator, `pcCoord()` or a pastor. Only a pastor clears a void.
- Delete: `may('privacy')`, or `pcTeam()` when `hold != true`, `createdAt` is more than `keep` months ago, and the person has no entry
  or their entry is closed and past `keep` (one look-up, on this team-only path). Never anyone else, never sooner.

**`visitNotes/{id}`**
- Create (in the same write as its visit, or within the visit's 24 hours): `id == d.v`, or (`id == d.v + '_c'` and `d.privacy == 3`), or
  (`id == d.v + '_m'`, `d.privacy == 3` and `d.about == 'minister'`);
  `getAfter(visits/d.v)` has the same `pid`, `gid`, `createdBy`, `writerRole`; `createdBy` is me; `privacy in [1, 2, 3]`; `text` 1 to 2,000.
- **A concern about a minister** (`about == 'minister'`) is read only by its writer and by `meIn(careConcernIds) && !isRole(['pastor'])`.
  Test the `about` field **first** in every read branch, so that no pastor branch can reach it.
- Read (every other note): a pastor; the writer; `privacy == 1` and (`pcCoord()` or `pcNamed(pcEntry(pid))`);
  `privacy in [1, 2]` and `writerRole == 'other'` and `pcLeads(gid)`. **Write the leader's branch so that no rewording can lose
  `writerRole == 'other'`**, and test it both ways. The secretary, Council, communion assistants, Administrators: no branch at all.
- Update: the writer within 24 hours (not `v`, `pid`, `gid`, `writerRole`, `createdBy`); `hold` by a pastor.
- Delete: `may('privacy')`; or `pcTeam()` when `hold != true` and the note is past its date – the person's entry is closed and past
  `visitsKeep`, or there is no entry and `createdAt` is more than `visitsKeep` months ago.

**`careNeeds/{id}`** – read: `pcTeam()`, me as `who` or `createdBy`, `pcNamed(pcEntry(pid))`, `pcLeads(gid)`. Create: the same people except a
helper; `gid` as on a visit; `text` at most 120. Update: the same; a helper (`who`) only `done`, `doneBy` (me). Delete: with the entry.

**`careRefs/{id}`** – create: `anyone()`, `d.from` is me, `id == d.from + '_' + <today, yyyymmdd> + '_' + n` with `n` 0 to 4 (a `matches`),
`d.at == request.time`, `d.state == 'new'`, keys and sizes (`name` 80, `where` 80, `phone` 20, no other free text). **No read for the
sender.** Read and update (`state`, `handledBy`, `handledAt`, `pid` only): `pcTeam()` or the secretary. Delete: `pcTeam()`.

**`careFlags/{id}`** – create: `anyone()`, `d.at == request.time`, `d.by` me, and (`d.kind == 'ref'` and `existsAfter(careRefs/id)` with
`from` me) or (`d.kind == 'concern'` and `existsAfter(visitNotes/$(id + '_c'))` written by me) or (`d.kind == 'minister'` and
`existsAfter(visitNotes/$(id + '_m'))` written by me). Read: the robot (list); a pastor for `ref` and `concern` (the list asks `kind in`
those two); `pcCoord()` for `ref`; a concern contact who is not a pastor for `minister`. Update (`doneAt`, `doneBy`): a pastor for a
concern, a concern contact who is not a pastor for `minister`, `pcTeam()` or the secretary for a referral. Delete: the same people.

**`careDue/{id}`** – `d.keys().hasOnly(['items', 'to', 'ini', 'due', '_at'])`; `items` a list of at most 60, its join at most 3,000 letters and
matching `^[A-Za-z0-9:_,-]*$` (the `plainItems` idea from `turnReminders`); `to` a list of at most 12; `ini` matching `^[A-Z]{0,4}$`.
- `id == '_church'`: written by `pcTeam()`.
- `id` starting `u_`: written by that person (`mine(id[2:])`) or `pcTeam()`; `to` is exactly that person.
- any other id is a person on the care list: written by whoever may change or touch `care/{id}` after this write (`getAfter`).
- Read: the robot and `pcTeam()`; a person their own `u_`. Delete: the same writers.

**`careReturns/{id}`** (`<yyyy-mm>_<person>`): create and update by that person (the id says who) until the 10th of the next month; read by
them and `pcTeam()`; delete by `pcTeam()`. **`careTeam/{pid}`**: read `mine(pid) || pcTeam()`; write `pcTeam()`.
**`careRounds/{ym}`**: read `pcTeam()` or a communion assistant; write `pcTeam()`; an assistant `onlyChanges(['done'])`.
**`careMonth/{ym}`**: read and write `pcTeam()`. **`careStats/{id}`**: read `pcTeam() || councilMember()`; write `pcTeam()`; every value an
int or a map of ints, except `well`, `hard`, `ask` (text, 600 each). **`visitPlaces/{id}`**: read by anyone with a care job or `staff()`
(keep it cheap: `anyone() && !attendee()` is acceptable – it holds place names only); write `pcTeam()`. **`careSent/{ym}`**: `robot()` only.

**`careTally/{id}`** – read `pcTeam()`. Create and update: `anyone()`, and the count **names the visit it counts** (`v`): `get(visits/d.v)`
was created by me and `d.v != was.v`. For a month document, exactly one number under `n` and one under `by` change, each by +1, and the
visit's `ym` is this document; for `last`, exactly one key changes (the visit's `hh`), to the visit's `day`. Voids do not touch the tally
(Count again, by `pcTeam()`, may write any numbers). It is a count, never a source of truth: say so in a comment.

**Settings** (`match /settings/{doc}`): add one branch – `pcCoord()` or the Rector may change only `carers` (only its `visits` list),
`communionIds` and `careRemindOn`. `careCoordIds` is changed by Administrators and the Rector only (the Rector needs it added to this
branch; Administrators have it already). `careConcernIds` is changed by Administrators only, together with `careConcernOk` (`{at, by}`; `by` must be the writer; a change to the
list must set `at` to now, so a change always counts as a confirmation; Administrators may also write `careConcernOk` alone for "This list
is right"). A change to `careConcernIds` is one write with its notices (below); the rules do not look anything up for it. `visitsKeep` 6 to 60.
**`settings/careLeads`** (`ids`, at most 200): read by `anyone()`; written by Administrators and Pastors. **Care Groups** (`careGroups`
rule, outside this section but inside its budget): a write that changes a Care Group's `leaderIds` (not a Midweek Group's) must leave every
new leader in `getAfter(settings/careLeads).data.ids`. `Store` rebuilds the list from all Care Groups in the same write, so someone who stops
leading drops off it; a Church health line counts anyone on it who leads no Care Group.

**Messages** – one new `allow create` line, **after** the existing ones, that tests the id first:
`id.matches('^pc_[a-z]+_.+') && pcNote(request.resource.data, id)`, with `pcNote` inside the messages block. Add `pc` to the kept ids
on the ordinary line (`'^(chain|needed|rr|rl|pc)_.*'`), which costs no steps. `pcNote`: keys only `kind`, `care`, `fromId`, `to`, `title`,
`body`, `fromName`, `audience`, `deliveredBy`, `readBy`, `createdAt`, `updatedAt`, `_at`; `kind == 'visits'`; `title`, `body`, `fromName`,
`audience` all `''`; `fromId` is me; and one of:
- to myself: `to == [fromId]` and the id ends `_` + `fromId`;
- `care == 'help'`, `id == 'pc_help_' + need`, `to == [get(careNeeds/need).data.who]`, and I may write that need;
- `care == 'ack'`, `id == 'pc_ack_' + ref`, `to == [get(careRefs/ref).data.from]`, `pcTeam()` or the secretary;
- `care == 'done'`, `id == 'pc_done_' + visit`, `to == [get(visits/visit).data.createdBy]`, a pastor.
Read marks use the existing update line. Then **measure path A**.

**The robot's line on `remindTo/{pid}`** – the pointer reuses `forTurn` with the value `care_<careDue id>`, so `okCopy` and the "kept or
cleared" line stay as they are. Add `careAbout(x)`: `pid in get(careDue/x).data.get('to', [])` and `churchSettings().get('careRemindOn',
false) == true`. On the robot's `get` line and its `update` line, choose by the prefix **before** calling either check
(`ft.matches('^care_.+') ? careAbout(ft[5:]) : aboutTurn(ft)`): `aboutTurn` on a care pointer would look up a turn that does not exist.
The roster tests in `tests/rules-rostering.mjs` must pass unchanged.

## 3. Store (`js/store.js`)
- `COLLECTIONS` and `plan()`: who loads what (plan 7.3). Nothing of this module is kept on a shared or public computer. **Corrected
  11 Dec 2026 (decision D4):** a note opened on a phone stays in that phone's offline copy until sign-out, as every other private record
  does; this page first said notes are never in it.
- `Store.visitSave(visit, note, concern)`: write 1; then write 2 (`Store.careTouch`) and write 3 (`Store.careCount`), each safe to repeat.
  Offline: add the visit, its note, a need's tick and the entry touch to `Offline.WAIT`; a referral may wait too.
- `Store.careLeadsSync()`: the leaders of every Care Group into `settings/careLeads`, in the same write as any change to a Care
  Group's leaders (Administrators' and Pastors' apps).
- `Store.careSave(entry)`: the entry with `forGroup`, `forList`, its `log` line and its timetable (`Visits.schedule`) in one write;
  `Store.careClose`. `Store.careCardSync`: keeps `card` in step with People (the coordinator's or a pastor's app, as Care Group cards).
- `Store.needSave(need)`: the need, the `pc_help` message to a newly named helper (after the database has the need), and the entry's
  timetable again, so the helper's "the day before" reminder is in it.
- `Store.careTick()`: with the roster timer – writes this person's own `pc_` reminders (`Visits.remindersFor`), and keeps their
  `careDue/u_<me>` and (for the team) `careDue/_church` right, writing only when a fingerprint on the device differs. The church
  timetable's `to` always includes the coordinator, the deputy, every pastor and the concern contacts, so the robot can reach them about
  a referral or a concern. It carries ids only, never whether a concern exists.
- `Store.careConcernSave(ids)` (Administrators): writes `careConcernIds` and `careConcernOk`, then, after the database has the change, one
  notice for each person on the old or the new list: id `pc_clist_<in|out|same>_<time>_<person>` (`in` newly added, `out` removed, `same`
  still on it). The Messages `pcNote` line allows this one more kind, from an Administrator only. A removed person gets their `out` notice
  once and no later notice; the notice stores no names. `Store.careConcernOk()` is the "This list is right" button.
- `Store.careTick()` also writes `pc_ccheck_<year>_<person>` for a pastor or an Administrator when `careConcernOk.at` is 12 months old or
  more (and again every 14 days until it is renewed). `Visits.concernCheckDue(ok, now)` is a pure function in `js/visits.js` with tests:
  due on the day, not before; repeats every 14 days; a list change resets it; never due when the list is empty (Church health says so
  instead).
- `Store.syncRemindCopy`: also keeps the person's own `remindTo` copy when they have a care job or an open `pc_help`.
- `Store.careSweep()`: for a pastor or the coordinator, once a day: deletes what is past its date (plan section 10) and writes the
  counts to the audit log.
- `purge` of a person: their entry, notes, needs, referrals about them, returns and team record go, except what is held.
- **Not** `History.COVER`: version history is read by Administrators and Pastors and would carry care records to people who may not read
  them (plan section 6). The Undo bar still works (it is on the device).
- Audit log: opening an entry, a Care tab or a note at privacy 2 or 3; a change of care level, visitors, consent or hold; every sweep.

## 4. The pure rules file `js/visits.js` (`tests/visits.test.js`; add it to CLAUDE.md's list)
One source of truth. The screens, the rules tests and the robot all use it; nobody re-works any of this elsewhere.
- **Who sees what:** `canSeeEntry`, `canSeeVisit`, `canReadNote`, `canSeeNeed`, `mayRecord`, `mayTouch`, `mayManage` – the same answers as the rules.
- **The care list:** `nextDue(entry, settings)`, `minDue`, `followUps(entry, settings)` (plan section 8, including the first Christmas at
  least 14 days after the loss), `onTime`, `overdue`, `load(visitor, entries)` (warns at more than 5, or more than 1 at care level 2,
  or care level 1 with a non-minister), `forGroup`/`forList`, `logLine`, `initials` (never more than 4 letters; two people with the
  same initials on one visitor's list get a number: `JM1`, `JM2`).
- **Reminders:** `schedule(entry, settings, people)` → the `careDue` items for one entry; `churchSchedule`, `ownSchedule`;
  `remindersFor(person, data, today)` → the `pc_` messages a person's own app writes; `robotWork(timetables, sent, today)` → who gets what
  today, grouped by person; `sentence(kind, items, lang)` → the words of a message or email, **initials only, no care level, place or reason**.
- **Counts and reports:** `measures(entries, needs, round, tally, month)` (the seven, with their targets), `statsOf` (numbers only, for
  `careStats`), `council(months, before)`, `yearly(months)`, `lastVisited`, `notVisited(months)`, `coverage`, `roundFor(month, entries)`,
  `roundWeek(month)`, `healthLines`, `fuzz(lat, lng)` (area-only pins), `sweep(entries, notes, today, keep)` (what is past its date).

## 5. Tests
- `tests/rules-visits.mjs` against the real rules **and** the copy (as `tests/rules-rostering.mjs`), one case for every line of the
  Architect's checklist in step 3 of the project document, and at least: a leader cannot read a pastor's note at any privacy; cannot read
  outside their group; cannot see an entry before consent; a named visitor loses everything when the entry closes; the coordinator reads
  a Team note and is refused the other two; every Care Group leader lists the Seriously ill list but not a level 3 entry outside their
  group; a concern about a minister is refused to every pastor (also one on the concern list) and to the coordinator, and its flag is not in
  a pastor's list; the secretary reads no note; Council reads `careStats` and nothing else; a member sends a
  referral, cannot read it back, cannot send a sixth that day; `createdBy` and `writerRole` cannot be forged; an edit after 24 hours is
  refused; a void needs a reason; nothing is deleted before its date or while held; closing deletes the timetable; the robot reads
  `careDue`, `careFlags`, `careSent` and is refused every other care collection; the robot's `remindTo` opens only for a person the
  timetable names, only while the switch is on; a `pc_` message cannot carry words, and nobody can save another message under a `pc_` id.
- Every **list** in section 2 is asked for in the emulator exactly as `plan()` asks for it (rules are not filters: a list the rules cannot
  prove is refused whole).
- `tests/visits.test.js` for every function in section 4. Made-up data only.
- The full browser test before pushing: this changes who sees what.

## 6. POPIA and the words
- `docs/POPIA.md`, a new section "Pastoral care and visits": plan section 11 says what it must hold. It must match what the code does.
- `docs/architecture/handover/visits-words.md`: the new English lines (MODELS.md rule 2), including every reminder sentence.
- CLAUDE.md: the map line for this part, and `visits` in the list of rules files. `docs/ARCHITECTURE.md`: its section.
- Version (last number: no screen changes yet), `node tools/stamp-files.js`, the changelog. No What's new line until the screens ship.
- If the rules do not publish themselves, give the owner both links: https://raw.githubusercontent.com/pian1966/church-hub/main/firestore.rules
  and https://console.firebase.google.com/project/church-hub-7ec02/firestore/databases/-default-/security/rules

## 7. Finish by telling the owner, in plain words
What changed; the rules size before and after and the bytes this module took; the steps on paths A to F; the look-ups on B; the reads of a
pastor's, a visitor's and a leader's first load; and anything you built narrower because a question was not answered.
Open a pull request and **do not merge**: the Architect reads it next.
