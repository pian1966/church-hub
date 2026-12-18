# Teams – what the screens can call (for T4 and T5)

Written by step T2 (`teams-data`, Opus 5.5, 17 Dec 2026). The design is `teams-design.md` (sections 5, 6, 13 and 14 are the screens').
**Only through these.** Never work out who may do what in a screen, never write `groups`, `serveOffers` or `teams` for a team yourself,
and stop and report if something needs `js/store.js`, `js/access.js` or `firestore.rules`.

On screens a team is only ever a **team**. In code it is a **lineup**: a `groups` record with `kind: 'lineup'`. A department is `teams/{id}`.

## Who may

| Ask | Means |
|---|---|
| `Hub.can('rosters.lineups', departmentId)` | May set up, change, rest or delete this department's teams, and answer requests to join one (the church office everywhere; a department's leaders while it is set to Department leaders). Show **New team**, **Add to the team**, **Not now** only for this |
| `Hub.can('rosters.manage')` | The church office: may put a team on any date (as for any scheduled position) |
| `Hub.can('rosters.leaderEdit', departmentId, 'yyyy-mm')` | A department's leader may change that month: put their own team on a date there |
| `Store.mayLineups(departmentId)` | The same answer as `rosters.lineups`, from the data layer (the Store functions check it themselves) |
| **Ask to join a team** on Serve (design 5.4 and 13.1: someone who already serves in that department) | No new helper: the phone already holds the person's own `skills` and every position. Show it when `Store.find('skills', k => k.personId === H.user().id && (Store.get('positions', k.positionId) \|\| {}).teamId === departmentId).length > 0` (`mySkills()` in `js/mod-me.js` already gives the first half). Those skills' `positionId`s are the positions to offer: `askLineup` needs one (a learner's position counts: they serve there). Someone who doesn't serve there yet joins the department first, the usual way |

## The record

```
groups/{id}: { kind: 'lineup', name (≤ 60), teamId (its department), memberIds (≤ 12, from the seats), seats: [{ id, p (position), n (short name) }] (≤ 16),
               times: ['10:00', …], every: weekly | fortnightly | monthly | quarterly, weeks: '' or '13' (certain Sundays, digits 1 to 5),
               ifAway: standin | short | standdown, leaderId ('' or one of memberIds), rest (true while taking a break), order, note (≤ 300), createdAt, updatedAt }
teams/{departmentId}.lineupNames: { groupId: 'Band A' }      everyone reads it: the team's name on the roster, the printed roster, Serve
teams/{departmentId}.lineupLeads: { groupId: personId }      the team's leader, so someone can ask to join without reading the team
assignments/{id}.lineupId                                     a scheduled position that is part of a team's turn ("with Band A")
crews/{serviceId}.list[].l                                    the same, in Who's serving with you (the office's app writes it through RosterCore.crews)
serveOffers/{id}: { kind: 'team', personId, positionId, teamId, lineupId ('' = a new team), leadId, withIds (a new team: the people tapped, ≤ 11), note, status, reply }
```

The office's phone holds every team. A department's leader holds their department's teams: `Store` asks for them again at each start
(one read for each team, at least one), so a team another phone made appears the next time the app opens or comes back. A volunteer
holds the teams they are in. Everyone holds every department's `lineupNames` and `lineupLeads`.

## Store (js/store.js)

| Function | Gives back | Who |
|---|---|---|
| `Store.saveLineup(team)` | Promise → the saved team. Saves to one department run one after the other inside `Store` (T2b): start as many as you like at once for different teams, nothing is lost. Two saves of the **same** team run in the order they were started and the later one wins, so always send the whole team as the screen holds it now. A new team has no `id`. Pass `teamId`, `name`, `seats` (`n` is filled in from People when left out), `times`, `every` or `weeks`, `ifAway`, `leaderId`, `rest`, `order`, `note`. The team and its department's `lineupNames` / `lineupLeads` are one write. Rejects (with a plain English message) when not allowed or when there is no name or nobody in it | `rosters.lineups` |
| `Store.removeLineup(id)` | Promise → true. Its name leaves the department in the same write; its waiting requests to join are deleted. Scheduled positions already on the roster stay | `rosters.lineups` |
| `Store.putLineupOn(lineupId, serviceId, data?)` | Promise → `{ added: [scheduled positions], plan }` (`added` is `[]` when `plan.placed` is false: say `plan.why`). **Rejects** with a plain English message when any of it is refused: the church office's one write saves all or nothing; a department's leader's positions are saved one write each, and if one is refused the ones already saved are taken off again (T2b), so nothing of the team stays on that service – say the message, e.g. "The whole team couldn’t be put on, so none of it was. Please try again." If taking them off failed too, the error carries `left`: the ids still on the roster (this phone's list shows them) and the message says how many – show them and say so. `plan` is `RosterCore.placeLineup(…, { byHand: true })`: `plan.out` = `[{ id, p, why }]` who could not be placed and why (for the toast), `plan.open` = places left for a stand-in, `plan.held` = places left empty (the team serves one short), `plan.why`, `plan.standDown`. Pass the engine data the screen already uses (`engineData()`, or `leaderData(t).full` for a leader) so away dates are right. Each added position is a draft or published exactly as a single one is; **telling people is the screen's job, as for one person** (`tell(added, 'ask')`, or the change waits under Send updates in a published month). Undo: `takeLineupOff` | the office, or the department's leader where they may change that month |
| `Store.takeLineupOff(lineupId, serviceId)` | Promise → the scheduled positions taken off (only those that carry that `lineupId` at that service). Use `untell` for each, as for one person | as above |
| `Store.askLineup(positionId, lineupId, note, withIds?)` | Promise → the request. `lineupId ''` asks to form a new team with the people tapped (`withIds`, at most 11, never the asker). Withdraw: `Store.remove('serveOffers', id)`, as any offer | the person, for themselves, in a position of that department |
| `Store.answerLineupAsk(offerId, 'add' \| 'notnow', reply)` | Promise → the team (refused, "That didn’t work – please try again", when the request's department is not the team's) (add: the person in their position, the request gone, one write) or the request (not now: declined, with the reply). Tell the person with the answer-to-an-offer message that exists today (`Msg.rosterNote('offer', …)`). A request for a **new** team: open the New team window with `withIds` in their positions, `saveLineup`, then `Store.remove('serveOffers', id)` | `rosters.lineups` |
| `Store.groupsWithout(personId, keepId?)` | Promise, resolved when every team's save has finished (a refused one is only logged). Already called wherever someone leaves, dies, is deleted, removed by an import or merged; nothing needs to wait for it. Several people may be removed at the same moment (one call each, not waited for): each is worked out when its save's turn comes, so all of them are out (T3d) | – |

## RosterCore (js/roster.js, pure)

| Function | Gives back |
|---|---|
| `lineupsOf(data, departmentId)` | the department's teams, resting ones left out, in their order |
| `lineupDue(data, departmentId, svc)` | the teams that may serve at that service, in the order auto-fill tries them: certain Sundays first, then the most overdue. The first is the one "due next" (T5's quiet mark) |
| `lineupLast(data, team, beforeDate)` | the date of its last **turn** (a cancelled Sunday or a Sunday it stood down counts), or '' |
| `lineupWeek(date)` | 1 to 5: which Sunday of the month (for "1st and 3rd Sunday") |
| `lineupDays(team)` | the days its rhythm means (7, 14, 28, 84; certain Sundays: the shortest gap) |
| `lineupSeats(data, team, svc)` | each seat's state: `ok`, `cant` (`why`), `taken` (no room), `off` (the position doesn't run there), `learner` |
| `placeLineup(data, team, svc, { byHand })` | what putting the team on would add, without changing anything (see `putLineupOn`) |
| `lineupIssues(data, team, { fmt })` | the amber lines for the team's card: `[{ kind, personId, positionId, text }]` – `gone`, `rest`, `times`, `both`, `often`, `backup`, `alone`, and `twice` (`{ date, after, for }`: "Band B serves two Sundays running: it stood in for Band A on {date}", test 78). `fmt` formats the date in the text (e.g. `d => H.fmt(d, true)`) |
| `lineupWithout(team, personId)` | the team without them, or null |
| `autoFill(…)` | as before, plus `lineups: [{ serviceId, lineupId, placed, out, why, standIn }]` – what happened to each team. A suggestion from a team has `lineupId` and the reason "Team: {name}"; a stand-in "Standing in with {team} for {name}"; a held place is a gap with `held: true`. `keepTurn` keeps `lineupId` |
| `check(…)` | also `{ lineupId, personId, level: 'warn', text: "{team}: {name} isn't with them on {date}" }` (`date` is yyyy-mm-dd: replace it, or show the line as it is) |
| `candidates(…)` | each also carries `lineups: [team ids]` they have a seat in for that position ("In Band A") |
| `crews(…)` | each item carries `l` when it is part of a team's turn |
| `printSheets(…)` | each department block carries `lineups`: one list of team names per column (`[]` everywhere when none is on: then no Team row) |
| `freqAt(skill, slot)`, `servesAt(skill, slot)` | a person's own "how often" and whether they serve at that service |

The engine data a screen builds already carries what this needs: `engineData()` and `leaderData()` pass `groups` and the cancelled services
(`cancelled`), which the rotation counts as turns. Draw a team's name from its department's `lineupNames` (everyone has it).

## Notes in Messages

`js/notes.js` works out "{name} asks to join {team}" (or "… asks to form a new team in {department}") for the church office, the department's
leaders and the team's own leader, from each waiting request: `kind: 'direct'`, `about: 'teamAsk'`, `aboutId` = the request's id,
id `ta_<request>_<reader>`, never stored. T4: make it open the team's card (Messages draws it like any direct note today).

## Not built in T2 (and why)

- No screen shows a team yet: Serving together, a person's window on the grid, a person's page and Me list only `together` and `apart`
  groups (section 2.5). T4 adds the team's own places.
- A team's own leader has no rights (Q6): they read requests to join their team and are told; they never answer.
- Making or changing a team needs a connection (not in the offline queue), as the design says.
