# Roster conflicts: what the screens may call (for step T8c)

Written by step T8a (`roster-conflicts-data`, Opus 5.5, 0.159.5, 18 Dec 2026); brought in line by step T8a-2 (the fixes from the Architect's read, 0.159.6). The design is
`docs/architecture/handover/roster-conflicts-design.md`; the screens are its section 7 and the switch its section 8.
**T8c changes no file named in "Not yours" below.** If a screen seems to need one of them, stop and say exactly what and where.

Words on screens: **conflict** (never "clash", "whitelist" or "congregation"), **happy to cover**, **more than one service a day**,
schedule, scheduled position, the church office, department, team. Never "turn".

## Who may do what: ask only these

| Ask | Means | Who has it |
|---|---|---|
| `Hub.can('rosters.conflicts')` | May set or clear a conflict between two positions | The church office: Administrators, Roster coordinators, Pastors with the Manage rosters tick (whoever may change positions today) |
| `Hub.can('rosters.cover')` | May list a volunteer as happy to cover, or take them off; sees the switch of section 8 | Administrators |
| `Hub.can('rosters.okay', departmentId)` | May put someone on a position that conflicts with one they hold, or at a second service that day, after the **Okay** – also themselves | The church office, and a department's leaders for a department they roster. Always pass the department of the place being filled |

A person may always take **themselves** off happy to cover and set their own "more than one service a day"; no `Hub.can` is needed for that
(Me shows it only to the person).

## The Store

| Call | Gives back | Notes |
|---|---|---|
| `Store.setConflict(aId, bId, on)` | A promise of `[a, b]`, both positions as saved | Saves `clash` on both positions in one write. Refuses (a rejected promise with a plain message) for anyone without `rosters.conflicts`, the same position twice, or offline (positions don't wait offline). History keeps a version of each |
| `Store.setServeMany(on)` | A promise of the signed-in person's record | Their own yes (`true`) or no (`false`) to more than one service a day. May wait offline like any of their own details |
| `Store.setServeDouble(personId, on)` | A promise of that person's record | `on`: Administrators only. `off`: an Administrator, or the person themselves (**Take me off**). Refuses anyone else with a plain message. (`Store.setCover` is the Library's: a book's cover picture.) **Take me off**, for the person: ask once – "Take yourself off? Only the church office can put you back on." – then save. No Undo is offered to the person: the Undo bar already leaves it out (`History.mayUndo`, step T8a-2), so the screen adds nothing for that. Afterwards one line: "You are off the list. Ask the church office if you change your mind." For an Administrator the Undo bar works as for any change |
| `Store.staffIds()` | `[person ids]` | Employed staff: set up in Leave with leave tracked. It works on every phone (step T8a-2): Administrators' and Pastors' phones read the staff details, every other phone the yes-or-no mark on the person's card (`employed`), which those two keep. Use it to show Me's staff line ("As staff you may be scheduled at each service you chose.") instead of the switch. Never show or read `employed` yourself |
| `Store.rosterExtras()` | `{ staffIds, rosterDouble }` | `rosterDouble`: the church's switch (section 8) |
| `Store.setSettings({ rosterDouble: true / false }, 'Switched …')` | – | The switch of section 8. The rules let an Administrator, and a Pastor who has the Settings tick, change it (as nearly every setting); the screen still asks `Hub.can('rosters.cover')`, so it is offered to Administrators |

Reading: a position's conflicts are `position.clash` (ids; a pair counts when **either** names the other – use `RosterCore.conflict`, never
read `clash` yourself to decide). A person's boxes are `person.serveMany` and `person.serveDouble` (`true` or missing/`false`); the
signed-in person's phone always holds their own record.

## The roster engine (`RosterCore`, pure)

The screens' engine data already carries `staffIds`, `rosterDouble`, and (for a department's leader) `allPositions` – `engineData()` and
`leaderData()` in `js/mod-rosters.js` were given them in T8a. Pass that data as it is.

| Call | Gives back | Use it for |
|---|---|---|
| `RosterCore.conflict(positions, aId, bId)` | `true` / `false` | The Conflicts panel and a position's **Conflicts with** chips (which chips are on). `positions`: the list or a map by id |
| `RosterCore.flexOf(data, personId)` | `{ staff, cover, many }` | What a person is, for a line or a mark |
| `RosterCore.candidates(data, svc, positionId, opts)` | As before, and each person may carry `ask: 'conflict'` (whenever a conflict is set) or `ask: 'day'` (only while the switch is on – off, a second service is the amber warning it always was, still addable, with overcommitted()'s reason) | **The picker (7.4).** `level: 'red'` with an `ask` stays tappable: ask for the **Okay** first ("Tea duty and Drums conflict. Put Gary on both at 10am?" / "Mary is already serving at 8am that day and hasn't said yes to more than one service."), then save as today. `why` already holds the reason in words ("Drums conflicts with Tea duty", "already scheduled at another service that day"). A red without `ask` is a firm no, as today. Amber with "Also on {position} at this service" is a double-up without a conflict (said only for a published place; a draft there is "is on a draft for…", from `elsewhere`, as today). **Until T8c ships, a red with `ask` shows as a plain red** (no Add) – it can only happen once a conflict is set, which needs T8c's screen (the demo has a few) |
| `RosterCore.autoFill(data, ids, opts)` | As before, plus `doubles: [{ serviceId, personId, positions: [ids], conflict }]` | **After Suggest (7.4):** list every double-up; `conflict: true` is a last resort ("Ben is on Tea duty and Drums at 10am. They conflict; nobody else was free."). The scheduled position's `reason` also says it. `doubles` is always `[]` while the switch is off |
| `RosterCore.check(data, ids)` | As before, plus amber lines (`level: 'warn'`) with `kind: 'conflict'` or `kind: 'day'` and `personId` | The grid's small mark, and the check before publishing: T8c adds check()'s `day` lines to that window as the team lines are added today (they also make it "worth a look"), with the date formatted – a `day` line's `text` holds it as `yyyy-mm-dd`, and `TeamsUI.checkText` formats it only for team lines (`lineupId`) today. They never stop publishing |
| `RosterCore.greenLight(data, periods, ym)` | As before; `twice` is now **conflicts only** (step T8a-2): `[{ personId, serviceId, teamIds, positions: [a, b] }]`, one line for each person and service where two positions they hold conflict, in any departments | The check before publishing (`greenLightDialog`, already showing them under "People on two positions that conflict"). A double-up without a conflict is not listed and doesn't stop "Everything looks good". Don't add conflict lines from `check()` there as well: they would be listed twice |
| `RosterCore.overcommitted(data)` | `{ personId: [reasons] }` | Unchanged in shape. New reasons: two positions that conflict; more than one service on a day without a yes. Staff means employed staff. "Rostered for two jobs at the same service" is gone |
| `RosterCore.lineupIssues(data, lineup)` | As before, plus `kind: 'conflict'` (`personId`, `positionId`, `other`) and `kind: 'day'` (`personId`) | The team's card and the New team window (4.3): `day` only appears once the switch is on; `conflict` is the Okay for two seats of one person that conflict |
| `RosterCore.coverFor(data, turn)` | Unchanged in shape | The replacement chain: with the switch on it never offers a conflicting place or an unagreed second service |

## Being told (7.5)

The To do line and the worked-out note ("3 people may be overcommitted on the January roster") come from `RosterCore.overcommitted` over the
month's scheduled positions, for Administrators, Roster coordinators (`Hub.can('rosters.conflicts')` covers both, with Pastors who have the
tick) and the leaders of the departments those people serve in (`Hub.can('rosters.lead', departmentId)`), a flagged leader too. Nothing is
stored or sent: build the note in `js/notes.js` the way the existing worked-out notes are (one-shape-notes-design.md section 2.4).

## Not yours

`firestore.rules`, `js/store.js`, `js/access.js`, `js/roster.js`, `tests/fake-firebase.js`, `tests/rules*.mjs`.

## What T8a and T8a-2 measured

- Rule size: 44,959 → 44,992 tokens (+33), about 241,612 → 241,790 bytes (+178). The design's estimate was +31 without `noCelebrate`; the
  two extra tokens are Version history's list of a person's own fields, which now names the two boxes instead of `noCelebrate`, so a
  person's own change keeps a version.
- Reads: none added. Writes: a conflict 2 (both positions); a tick 1, and 1 for each department list it changes, when the church office's app
  next refreshes them.
- T8a-2: no rule changed (still 44,992 tokens). The employed mark: one write of a card when an Administrator's or Pastor's save changes it (in
  the same write as the rest of the record), and once a session one write for each card that disagrees – none once every card agrees.
