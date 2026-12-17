# Teams – people who serve together within a department: the design

**Written by the Architect (Fable 5.2), 15 Dec 2026. A design only: nothing is built and no code, rule or test was changed.**
**Updated by the Architect (Fable 5.2), 17 Dec 2026, with the owner's answers to Q1 to Q11 and the position-clash answers
(project document `claude/teams-answers-17-dec-2026.md`).** Three answers differ from the recommendation (Q2, Q8, Q11): section 13
says what each costs and how it is built, and section 14 lists what the build prompts now need. The sections they change (2.1, 2.3,
3.1, 3.4, 5.2 to 5.4, 6, 7, 8.1, 9, 10 and 11) are brought up to date below. Still a design only: nothing is built.
**Updated again the same day, after the owner's further answers:** a team that stands down has used its turn ("Band B again");
asking to form a new team is done by tapping names; and position clashes are now **conflicts**, with their own design,
`roster-conflicts-design.md`, which replaces section 13.4 and step T8. Section 13.6 lists these three.
Checked against `main` at 0.155.1 (`019f3a7`): `js/roster.js`, `js/mod-rosters.js`, `js/serving.js`, `js/store.js`, `js/access.js`,
`firestore.rules`, `js/history.js`, `js/people/profile.js`, `js/mod-me.js`, `js/mod-import.js`, `js/sample.js`, `docs/ROSTERING-PLAN.md`
and section 7 of `departments-design.md`. The request and the step prompts are in the project documents
`claude/departments-rename-prompts.md` (step T1) and `claude/teams-build-prompts.md`.

## The words (the owner's, 15 Dec 2026)

| Word | Means | Example |
|---|---|---|
| **Service** | A regular Sunday service | 8am, 10am, 5pm |
| **Department** | A part of a church service that has positions | Hospitality, Service Leading, Music |
| **Position** | One job in a department | Welcoming, Reading, Piano |
| **Team** | A group of people who always or regularly serve together within a department, weekly or on their own rhythm | In Music: a singer, a guitarist and a pianist who play together every second week |

A department is never called a team. In the code a department is `teams/{id}` and its id is `teamId`, and that stays. So in the code a
team gets a name of its own: a **lineup** (a fixed set of people, each in a named position). On screens it is only ever a **team**.

## The short version

1. **A team is a new kind of serving group.** It is stored where serving groups are stored today (`groups`), with `kind: 'lineup'`.
   It names its department, who holds which position, the services it serves at, how often, and what happens when someone is away.
   No new collection, and no new reads on an ordinary day.
2. **Families, friends and "keep apart" stay exactly as they are.** They are a different thing: they keep people at the same service.
   A team puts each person in a named position, as one unit, on its own rhythm.
3. **The roster places whole teams first, then fills the gaps one person at a time.** Two teams in one department take turns by
   themselves: the one that has waited longest, measured against its own rhythm, goes next. No pattern has to be typed in.
4. **One tap puts a team on a date.** Setting up the owner's example (a singer, a guitarist and a pianist, every second week at 10am)
   takes 6 taps and no typing.
5. **A team's rhythm decides when the team serves. A person's own "how often" decides the rest of their serving.** A break and days
   away always win over the team. The design reads a person's choice through two small functions, so teams and "how often at each
   service" can be built in either order.
6. **The security rules fit, after step N1 of "One shape for notes".** With the owner's answers teams need about 3,400 bytes
   (allowance 3,500): about 246,700 from 243,300 (section 7.3). The stop sign is 247,000, the test's limit 250,000, and Firebase
   refuses 256,000.
7. **The owner answered all eleven decisions on 17 Dec 2026** (section 11). A volunteer may ask to join or form a team (Q2), a
   team may serve on certain Sundays of the month (Q8), and after a cancelled Sunday the rota carries on (Q11): section 13.
8. **Conflicts between positions**, employed staff, "happy to cover" and one service a day have a design of their own:
   `roster-conflicts-design.md`. Five steps (T8a to T8e) after the Teams screens.

---

## 1. Today

### 1.1 What Serving together does

A serving group is a `groups` record: `{ name, kind, strength, memberIds, note }`.

| Kind | On screen | What the roster does (`js/roster.js`) |
|---|---|---|
| `together`, `strength: 'must'` | **Always together** | When one of them is placed, `placeGroup` (154–173) finds an open place **at the same service** for every other member, each in whatever position they hold. If one can't serve, none are rostered that week |
| `together`, `strength: 'prefer'` | **Together when possible** | The same try. If it fails, the person may serve alone, with a note |
| `apart` | **Keep apart** | Nobody in it is placed at a service where another member serves (`blocker`, 132–135; `candidates`; `coverFor`) |

The window says exactly this: "The roster will put them at the same service – not always in the same job."
`check()` warns when a together group is split or an apart group meets.

Who may do what today (`firestore.rules` 899–905): staff read every group; a member reads the groups they are in; **a member may make,
change and delete a group they are part of**; the church office may do everything. A group has a version history (`History.COVER` has
`groups`), read by Administrators and Pastors. A department leader never reads `groups`: the office's app copies the groups that touch their
department into the leader's list (`teamPools/{departmentId}`, `RosterCore.teamPool`, 751–755).

### 1.2 What the stored `how` was meant for

On 24 Nov 2026 the owner chose that a Serving together group says how it serves together: same service, same team or same job. On
15 Dec 2026 "same team" became "same department". The data can carry it: `teamPool` copies `g.how` into a leader's list
(`js/roster.js` 753). **Nothing writes it, no screen offers it, and the engine ignores it.** Every group today means "same service".

This design leaves `how` alone. It stays reserved for that choice on a family or friends group. A team does not use it: a team's
members are placed in named positions, which is stronger than "same job".

### 1.3 What happens to today's serving groups

**Nothing. They stay, unchanged, and they still matter.**

| | A serving group (today) | A team (new) |
|---|---|---|
| Who it is for | A family, friends, a couple with a baby | People who do a job together: a band, a tea team, a welcome team |
| Department | None: it can cross departments | Exactly one |
| Position | Whatever each person holds | Each member has a named position in the team |
| How often | Each person's own choice | The team's own rhythm |
| Rostered | One person at a time; the group is pulled along | As one unit, first, or in one tap |
| One member away | Always together: nobody serves. When possible: the others serve | The team's own choice: a stand-in, one short, or the team stands down |
| Who sets it up | The members themselves, or the church office | The church office, or the department's leaders (section 6) |
| Where it is shown | Rosters → **Serving together** | Inside its department |

A person may be in both. A team member who is also in an **Always together** family is handled in section 3.3. **Keep apart** is
always respected, for team members too.

### 1.4 Three places that would misread a team today

These show any group that is not `together` as kept apart, or any that is not `apart` as together. They must look at `kind` exactly
before the first team exists (section 2.5):

| Where | Today |
|---|---|
| `js/mod-rosters.js` 1208–1211 (a person's window on the grid) | Any group that isn't `together` reads "Kept apart from {names}" |
| `js/mod-rosters.js` 1771–1781 (the Serving together tab) | Lists every group; one that isn't `apart` shows as "Together when possible" with **Edit** |
| `js/people/profile.js` 296 (a person's page) | Lists every group the person is in |

Safe already: `RosterCore.groupsOf` asks for a kind by name, `check()` tests both kinds by name, and `js/mod-me.js` 299 asks for
`together` only. So the roster engine of an older copy of the app simply ignores a team.

---

## 2. The data shape, and why

### 2.1 The team

One record per team, in `groups`:

```
groups/{id}
  kind       'lineup'                      what makes it a team; never changes
  name       'Band A'                      at most 60 characters
  teamId     'dept-music'                  its department (the code's word for a department); never changes
  memberIds  ['p1', 'p2', 'p3']            everyone in it, each once: who may read it, as for every serving group
  seats      [ { id: 'p1', p: 'pos-vocals', n: 'Thandi M.' },
               { id: 'p2', p: 'pos-guitar', n: 'Sipho K.' },
               { id: 'p3', p: 'pos-piano',  n: 'Naledi D.' } ]
                                           who holds which position (id = person, p = position, n = short name: the same
                                           letters as a line in crews/). At most 16. A person may hold two seats
                                           (sings and plays guitar); memberIds still lists them once
  times      ['10:00']                     the regular services it serves at (the same keys a position's times use)
  every      'fortnightly'                 its rhythm: weekly | fortnightly | monthly | quarterly (the shared list in
                                           Serving.FREQUENCIES, without "Emergency only")
  weeks      '13' or ''                    Q8: certain Sundays of the month instead of a rhythm. Each digit 1 to 5 is one
                                           Sunday ('13' = the 1st and 3rd; 5 = the fifth, when there is one). '' or left
                                           out: the team goes by `every`. Kept as short text, not a list: about 90 bytes of
                                           rules instead of about 320
  ifAway     'standin'                     when a member can't serve: standin | short | standdown (section 3.3)
  leaderId   'p1' or ''                    the team's own leader: one of its members, or nobody
  rest       true                          taking a break: kept, never placed (left out when not resting)
  order      1                             its place when two teams have waited equally long
  note, createdAt, updatedAt               as every serving group
```

Two small additions elsewhere:

| Where | Field | Why |
|---|---|---|
| `teams/{departmentId}` | `lineupNames: { groupId: 'Band A' }` (at most 20) | A team's **name only**, where everyone already reads it. A volunteer who is not in the team cannot read the team's record, but may see the roster. This lets the roster say "Band A" above its people without one extra read. No person is named in it |
| `teams/{departmentId}` | `lineupLeads: { groupId: personId }` (built in T2) | The team's **leader's id only**, beside its name and saved in the same write. Someone asking to join is not in the team, so cannot read it to find its leader, whom the rules insist the request names (13.1). An id, never a name or a contact detail; the department's own leaders are shown the same way (`leaderIds`). The rules check a request against the team itself, never against this list. A new leader makes every phone read the department once, as a rename does |
| `assignments/{id}` | `lineupId: groupId` | Marks a scheduled position as part of a team's turn. It is how the roster knows a team is on a date, when it last served, and whose stand-in someone is |

`crews/{serviceId}` items gain an optional `l` (the lineup's id) beside `id`, `n`, `p`, `t`, so "Who's serving with you" can group a
team. `teamPools` does **not** grow: lineups are left out of the copy (a leader reads their department's teams directly, section 6).

Nothing is added to `skills` or `rosterPeriods`. Since the owner's answers: `serveOffers` gains a kind `team` with `lineupId` and
`leadId` (Q2, section 13.1), and `positions` may carry `clash` (conflicts between positions: `roster-conflicts-design.md`).

### 2.2 Why extend `groups`, and not a new collection

| | Extend `groups` (chosen) | A new collection | On the department's own record |
|---|---|---|---|
| Reads on an ordinary day | **None.** The office already loads every group; a member already asks for "the groups I am in" | One more question from every phone on every fresh load. An empty answer still costs a read: about 500 a day for 500 volunteers | None |
| Who can read who is in a team | Staff, the team's members, the department's leaders | The same, with new rules | **Everyone who signs in**, attendees included, whatever **Who's serving with you** says. Not acceptable |
| Security rules | Changes one small block that exists | A whole new block, plus the history and deleted-record lists | New branches on a busy block |
| Version history and Undo, deleted-record notes, the offline copy | Already there for `groups` | To be added in five places | Already there |
| The risk | Older code that treats "not together" as apart (section 1.4), and the rule that lets a member change a group they are in | None of these | – |

A new collection is cleaner to read but not clearly better: it costs reads every day and more rule size, and both are scarce. The two
risks of extending `groups` are closed by the rules (section 7) and by the order of building (section 2.5).

### 2.3 Why these fields

- **`teamId`** makes it belong to one department. It lets the rules say "a leader of this department", and lets a leader ask for their
  own department's teams only.
- **`seats` as a list, not a map of person to position,** because one person may hold two positions in a team, and because the order
  of the list is the order on the card.
- **The short name `n` is kept in the seat,** as `crews` and `teamPools` keep it, so a member's phone can say "You serve with Thandi M."
  without reading People. It is written by whoever saves the team and refreshed whenever the team is saved.
- **A position the team has nobody for is not stored.** The roster fills it one person at a time (section 3.7).
- **`every` uses the shared list,** so there is still one list of "how often" in the app. "Emergency only" makes no sense for a team;
  a team that is not serving for a while is `rest: true`.
- **"1st and 3rd Sunday" is `weeks`, beside `every`** (Q8, answered 17 Dec 2026). A team has one or the other. Rotation still
  covers the owner's example and Band A / Band B with nothing to choose (section 3.4).
- **`lineupId` on the scheduled position, not a list of dates on the team.** A team's turn is then exactly what is on the roster:
  drafts, publishing, "I can't make it", taking someone's place and printing all keep working on the same records as today.

### 2.4 The name in code

| Thing | Name in code | Never |
|---|---|---|
| A team | **lineup** (`kind: 'lineup'`, `lineupId`, `lineupNames`, `RosterCore.lineup…`, `Store.saveLineup`, `rosters.lineups`) | `team`, `teams` (departments), `crew`, `crews` (who is serving at a service), `band`, `unit` |
| A member's place in it | **seat** | `slot` (a regular service) |
| A team's scheduled positions at one service | a lineup's **turn** in comments only; on screens "{team} is on 12 Jan" | "turn" on a screen (ground rules) |

### 2.5 The order of building protects older copies of the app

A phone may run yesterday's copy of the app for up to a day. So:

1. **T2 (data) ships the exact `kind` checks of section 1.4 and no way to make a team.** Nothing changes for anyone.
2. **T4 (screens) ships the first way to make a team,** at least a day later. By then every phone has the checks.

T2's rules also refuse a member's change to a lineup, so an old screen's **Edit** on one could do nothing worse than show "could not
save".

### 2.6 What changes a team from outside

| Event | What happens |
|---|---|
| A position or a department is renamed | Nothing: a team holds ids |
| A position is deleted | Its seats are dropped the next time the team is saved; until then the roster skips them and the team's card shows an amber line |
| A person is taken off a position (`skills` removed) | Their seat stays but counts as "can't serve" (section 3.3). Amber line: "{name} is no longer in {position}" |
| A person leaves, dies, or is merged away | `RosterCore.lineupWithout(lineup, personId)`: out of `memberIds` and `seats`; `leaderId` cleared if it was them. A team with nobody left is deleted; a team with one person left is kept and shown amber (deleting it would lose its rhythm and services) |
| Several people leave the same team at the same moment (Import's "remove the people brought in") | Each removal is worked out when its save's turn comes, from the team as the earlier removal left it (`Store.groupsWithout`, T3d), so every one of them is out; if all leave, the team is deleted |
| Two departments are joined (`Serving.mergeTeam`) | The teams move to the department that remains, with their names |
| A team is changed or deleted | Scheduled positions already on the roster stay as they are. A deleted team's `lineupId` then points at nothing and those positions read as ordinary ones |
| A team is renamed | One write to the team and one to its department's `lineupNames`. The roster shows the new name everywhere; a PDF already downloaded keeps the old one |

---

## 3. The roster engine (`js/roster.js`)

Everything here is pure and tested, as the engine is today. **A church with no lineups must roster exactly as before.**

### 3.1 The new functions

| Function | Gives back |
|---|---|
| `lineupsOf(data, departmentId)` | The department's lineups from `data.groups`, resting ones left out |
| `lineupLast(data, lineup, beforeDate)` | The date of this team's last **turn** before `beforeDate`, or `''`. A regular service is the turn of the team that was **due** on it, whether that team served, stood down, was swapped off by hand, or the service was cancelled (Q11, and the owner's "Band B again", 17 Dec; section 3.4). Worked out in date order from what the phone holds; nothing is written |
| `lineupWeek(date)` | Which one of its weekday in the month a date is: 1 to 5 (Q8) |
| `lineupDue(data, departmentId, svc)` | The lineups that may serve at this service: first the teams whose `weeks` names this Sunday, then the others, the most overdue first (section 3.4) |
| `lineupSeats(data, lineup, svc)` | Each seat with its state: `ok`, `cant` (with the plain reason), `taken`, `off` or `learner` (section 3.3) |
| `placeLineup(data, lineup, svc, opts)` | `{ placed, add: [scheduled positions], out: [{ id, p, why }], open: [positions waiting for a stand-in], held: [positions left empty on purpose], why }` – for auto-fill and for the one tap |
| `lineupWithout(lineup, personId)` | The lineup without that person, or `null` when nobody is left |
| `lineupIssues(data, lineup)` | What the team's card should flag: someone no longer in their position, on a break, serving at other services, in another team at the same service, or asked more often than they chose (section 4) |
| `freqAt(skill, slot)`, `servesAt(skill, slot)` | A person's own "how often" and whether they serve at that service (section 4.2) |

### 3.2 The order of work in `autoFill`

1. **Teams (new).** For each service in date order, and each department in roster order: take `lineupDue`. Try the first. If it is
   placed, try the next one **only if every one of its seats still has room**. So two teams with different positions (a tea team and a
   welcome team in Hospitality) can both serve that day, and Band B is never squeezed in beside Band A. If the first stands down, the
   next is tried in its place.
2. **One person at a time (today's pass, 183–218), unchanged** except for two things: a place a team **holds** empty is not filled,
   and a person placed where a team is waiting for a **stand-in** is marked as that stand-in.
3. **Learners (today's second pass, 222–236), unchanged** except that a learner who has a seat in a team that is on that service goes
   first.

`autoFill` gives back one more list, `lineups: [{ serviceId, lineupId, placed, out, why }]`, so the screen can say in plain words what
happened to each team.

### 3.3 A seat at a service, and a member who is away

Each seat is in one of five states:

| State | When | Counts toward the team's size that day? |
|---|---|---|
| `off` | Its position doesn't run at this service: another service, a special service that doesn't name it, a communion position with no communion that day (`runsAt`) | No |
| `learner` | The person is still learning that position (`skills.trainee`) | No. Placed in pass 3, beside an experienced person, **never counted toward the number needed** |
| `taken` | No room: the position already has the number it needs. Someone was put there by hand, or this service needs fewer than the team has (`neededFor`) | Yes, as "can't" |
| `cant` | The person can't serve. Exactly today's reasons in `blocker`, **except "served too recently"**: not active, not in this position any more, taking a break, serves at other services, away, already serving at this service, said no, kept apart from someone serving, or their **Always together** family can't all serve | Yes |
| `ok` | None of the above | Yes |

A person who holds two seats in the team is not "already serving" because of their own other seat.
A member in a **Together when possible** family is placed with the team; the roster then tries to bring the family along as it does
today. A member in an **Always together** family is `ok` only if the family can all be placed too (`placeGroup`), and then they are.

Then:

- **Every counted seat `ok`:** the whole team is placed. Reason on each: "Team: {name}".
- **Half or more of the counted seats not `ok`:** the team is **not placed**, whatever its choice. (Two of a trio away is not the trio.)
- **Otherwise the team's own choice, `ifAway`:**

| `ifAway` | On screen | What happens |
|---|---|---|
| `standin` (the default) | **Find a stand-in** | The others are placed. The missing position is left open for pass 2, which fills it as it fills any place. That person's reason is "Standing in with {team} for {name}" and their scheduled position carries the team's `lineupId` |
| `short` | **Serve one short** | The others are placed. The missing place is **held empty**: pass 2 does not fill it. It is still listed as a gap, with the reason "{team} serves one short: {name} is away", so nobody is surprised |
| `standdown` | **The team stands down** | Nobody from the team is placed that day. The next team in the rotation is tried; failing that, the places are filled one person at a time. The members may still be asked on their own, by their own "how often" |

A `taken` seat never needs a stand-in: someone is already there.

**After a roster is published this choice no longer acts by itself.** A member who says **I can't make it** is handled by the
department's own setting, as today (section 9). A team is never stood down automatically after publishing: that would cancel what
other volunteers have already said yes to. The office or the leader can swap teams by hand (section 5.5).

### 3.4 Rotation between teams, and fairness

A lineup **may serve** at a service when it is not resting, the service is one of its `times`, at least one of its seats runs there,
it is not already on that service, and it is **due**:

- never served, or
- at least its rhythm's days since `lineupLast` (the shared `FREQ_DAYS`: weekly 7, every 2 weeks 14, monthly 28, quarterly 84).

**A team with certain Sundays (`weeks`, Q8) is due on exactly those dates and on no others**: the 1st and 3rd time its service's
weekday falls in the month, say. It does not wait its turn, and it is tried before the teams that take turns. Two such teams that
name the same Sunday are tried in `order`; the second is placed only if every one of its seats still has room (section 3.2). The
Sundays no such team takes are shared by the teams that go by "how often", as below.

Among the teams that go by "how often", **the most overdue goes first**: days waited divided by its rhythm's days; a team that has never served before all others;
then `order`; then name. This is the same idea the engine already uses for people ("longest wait first"), so it is fair and it can be
explained in one line: "Band A: last served 2 weeks before."

| Set up | What the roster does, by itself |
|---|---|
| One team, every 2 weeks | Serves every second Sunday. The other Sundays are filled one person at a time |
| Band A and Band B, both every 2 weeks | A, B, A, B … |
| Three teams, monthly | A, B, C, then the fourth Sunday one person at a time, then A again (28 days) |
| Band A weekly, a youth band monthly | The youth band once every four weeks, Band A the rest |
| Band A's Sunday is cancelled | **The rota carries on (Q11, answered 17 Dec 2026).** The cancelled Sunday counts as Band A's turn, so Band B serves the next Sunday and Band A the one after. If the roster had already been made, Band A's scheduled positions at the cancelled service are the turn. If it had not, `lineupLast` works out which team was due that day, in date order, from what the phone holds. Nothing is written for it |
| Band A serves the 1st and 3rd Sunday, Band B the 2nd and 4th | Exactly those dates. A fifth Sunday is filled one person at a time, unless a team names the 5th. A cancelled Sunday is simply missed |
| Band A stands down because half of it is away (section 3.3) | **The calendar rules (the owner, 17 Dec 2026: "Band B again").** Band B steps in. The Sunday was still Band A's turn, so the next Sunday is Band B's own: Band B serves two Sundays running, then Band A. Roster makers see an amber line on that second Sunday: "Band B serves two Sundays running: it stood in for Band A on 5 Jan." The swap button of section 5.5 is beside it |
| A quarter filled in one go | The same answers as three months filled one after the other: the rotation reads what is already on the roster, drafts included |

**Whose turn it is never depends on who actually served.** Each regular service is the turn of the team that was due on it.
A team that stands in for another, or is put on by hand when it was not due, has not used its own turn. So a cancelled Sunday, a
team standing down and a swap by hand all leave the calendar where it was. The engine works this out in date order. Where the
phone's history begins, the team actually on the first service owns that turn. **T2 proves the answer is the same wherever the
history starts** (the same months with the history cut at three different dates). **The one exception** (found in T2, accepted in T3):
when the history begins exactly on a Sunday where a team stood in for another, or was swapped on by hand, that Sunday is taken as the
team's own turn, because the phone cannot know who was due before it.

**Two ties, settled in T2b** (the Architect's read; the rule and the table above had disagreed, and the design never said what happens
to two teams that serve side by side):

1. **An equal wait.** When two teams have waited the same number of their own rhythms, or neither has served yet, the team with the
   **longer** rhythm goes first; then `order`; then name. So a weekly band and a monthly youth band give the youth band every 4th
   Sunday, as the table says, whichever is first in `order` (without this, a weekly band first in order made it every 5th).
2. **Teams that serve side by side.** A date's turn goes to the most overdue team that is due, **and to every other due team that would
   fit beside the teams that already have the date**: each of its seats at that day's services still has room when the seats of the
   teams already given the turn are counted against what the position needs (`neededFor`; a learner's seat does not count). This is
   the same idea auto-fill uses to place a second team (3.2). So a tea team and a welcome team both skip a cancelled Sunday and still
   serve together after it (Q11), and a team that goes by "how often" keeps its own Sundays beside a team with certain Sundays. Band A
   and Band B (the same positions) are unchanged. A due team actually on the date still has its turn, as before.

Special services (Good Friday, Christmas) never move the Sunday rotation: `lineupLast` reads regular services only, and a team serves at
a special service only when its `times` names it. The rhythm is a firm gate for auto-fill only. A person may always put a team on a
date by hand (section 3.8).

**Fairness for each person is unchanged, because a team's turn is made of ordinary scheduled positions.** `lastServed`, `turnsIn`,
`score` and "served too recently" all count them. So a team member is not also given places alone sooner than they chose, and a
member whose own choice is more often than the team's can still serve in between.

### 3.5 A person in two teams

Allowed (Q4). The roster never puts one person on twice at one service: the second team finds that seat `cant` ("already serving at
this service") and follows its own `ifAway`. A person in Band A and Band B, which take turns, would serve every week: `lineupIssues`
flags that on both cards when it is more often than the person chose. It is a warning, never a block.

### 3.6 A person in a team and also serving alone

Nothing special. Outside the team's turns their own choice applies, and the team's turns count as turns served.

### 3.7 A team that lacks a position the service needs

The team is placed; the position it has nobody for (drums, say) is filled in pass 2 like any other place. The other way round, a seat
whose position this service doesn't need (`off`), or needs fewer of (`taken`), is simply left out that day. When a service needs one
singer and the team has two, the first in the team's list serves.

### 3.8 By hand: one team, one date

`placeLineup(data, lineup, svc, { byHand: true })` uses the same seats and the same `ifAway`, but **no rhythm gate and no "half the
team" rule**: a person asked for it. It gives back what to add and who could not be placed, with the reason. The screen says so, and
warns in amber when the team last served sooner than its rhythm. Taking a team off a date removes the scheduled positions that carry
its `lineupId` at that service.

### 3.9 Draft, Ready, Published

Nothing new. A team's turn is scheduled positions, so each is a draft in a month that is open, hidden from volunteers by the same rule,
and published with the month: one message per person, as today. A department's leaders put their own teams on dates only where they
may edit today (`RosterCore.canLeaderEdit`, the rules' `leaderTurn`): their own department, set to **Department leaders**, in a month
the office has opened, and after publishing only if the church allows it. The team's own record has no draft state: changing a team
changes what the roster offers from then on, never what is already on it.

### 3.10 Trainees

A learner may have a seat, so the team's card shows them and they see "You serve with …". They never count: not toward the team's size,
not toward "half the team", and **not toward the number a position needs** (`filled` and `neededFor` are untouched). They are placed
only in pass 3, only beside an experienced person in the same position at that service, and one learner per position, as today.

### 3.11 The existing functions that change

| Function | Change |
|---|---|
| `autoFill` | Section 3.2 |
| `check` | One new warning per team on a service whose member is neither rostered nor replaced: "{team}: {name} isn't with them on {date}" (`warn`). Away, apart and together warnings unchanged |
| `overcommitted` | (a) "Two jobs at the same service" is not flagged when both are the person's own seats in the same team. (b) "Sooner than they asked" measures a team's scheduled position against the **more frequent** of the person's own choice and the team's rhythm (section 4.1). Staff are still never flagged. (Who counts as staff, and the two-jobs reason itself, change later with `roster-conflicts-design.md`, step T8a) |
| `candidates` | Each person also carries `lineups: [ids]` they have a seat in for that position, so the picker can say "In Band A". Colours unchanged |
| `coverFor` | Unchanged. Who may take a place does not depend on teams |
| `greenLight` | Unchanged. A place a team holds empty is an empty place, and the check before publishing says so |
| `crews` | Each item carries `l` when the scheduled position has a `lineupId` |
| `printSheets` | Each department block gains `lineups: [[names], …]`, one entry per column: the teams on that date (section 5.6) |
| `teamPool`, `fromPool` | `teamPool` leaves lineups out of `groups`. A leader's engine data is the pool plus the lineups the leader reads directly |
| `byPerson`, `isVisibleTo`, `canLeaderEdit`, the cover chain | Unchanged |

---

## 4. How it fits "how often at each service"

`docs/architecture/handover/per-service-frequency-design.md` is **not on `main`** (checked 15 Dec 2026; no branch and no status
document either). So this section says which wins, and then exactly what this design assumes.

### 4.1 Which wins

**The team's rhythm decides when the team serves. A person's own choice decides everything else. A break and days away beat both.**

| Situation | What the roster does | Why |
|---|---|---|
| Sipho chose "monthly" for Guitar at 10am. Band A plays every 2 weeks | He is asked with Band A every 2 weeks | Serving together is the whole point of a team. He is still asked each time and can say **I can't make it** |
| The same, at the moment he is added to Band A | The team's card and the New team window show an amber line: "Sipho chose once a month for Guitar at 10am. {team} serves every 2 weeks." | Nobody's load goes up silently. Whoever sets up the team is told to check with him first |
| Thandi chose "weekly" for Vocals. Band A plays every 2 weeks | She sings with Band A, and may be asked alone in the weeks between | Her own choice covers her serving outside the team |
| Naledi is taking a break from Piano (for that service, that position or all her serving, however the other design scopes it) | Her seat is `cant`. The team follows its `ifAway` | A break is the person's own decision and always wins |
| Naledi is away that Sunday | The same | As today |
| Sipho serves at 10am only. Band A also serves at 5pm | At 5pm his seat is `cant` | Which services a person serves at is theirs to choose. The team's card flags it |
| Someone is "Emergency only" for the position they hold in a team | They serve with the team; the card flags it | The seat is a regular commitment made knowingly; the flag makes sure it was |
| Counting | A team's scheduled position counts as the person serving, in fairness and in the overcommitted warning | So nobody is given places alone on top of the team's sooner than they chose |

In one line for the engine: **for a scheduled position that carries a `lineupId`, the person's effective frequency is the more
frequent of their own choice and the team's rhythm; a break is never overridden.**

### 4.2 What this design assumes about the other one

1. **A person's own "how often" still lives on the one record per person and position** (`skills/{person_position}`). However it is
   stored there (one `frequency` as today, or one per service), teams never write to `skills`.
2. **The engine reads it only through two functions in `js/roster.js`:**
   - `freqAt(skill, slot)` → one of the shared list, or `'break'`;
   - `servesAt(skill, slot)` → does this person serve at that regular service at all.
   Whichever design is built first adds them. Until per-service frequency exists they read today's `skill.frequency` and `skill.times`.
   The second design changes only what is inside them.
3. **One shared list of choices** (`Serving.FREQUENCIES`) with one table of days (`RosterCore.FREQ_DAYS`). A team's rhythm uses that list.
4. **A break, however it is scoped, reads as `'break'` from `freqAt`** for the services it covers.
5. **"At whichever service suits"** (the other design's D1 and D2) means `servesAt` is true for each of those services. A team's seat
   needs nothing more.
6. **The two designs share no field names.** This one uses `kind: 'lineup'`, `seats`, `every`, `ifAway`, `leaderId`, `rest`, `order`,
   `lineupId`, `lineupNames`, and `l` on a crews item. The other should avoid them.
7. **A change request** (`serveOffers`: join, change, stop) is about a person's own choice and never about a team. A request to join a
   team is a kind of its own (`team`, section 13.1) and never changes that choice.

With these, either can be built first. **Not at the same time:** both edit `js/roster.js`, `js/store.js` and `firestore.rules`, and
each needs rule size (section 7.3).

---

## 5. Screens

Calm, in the owner's style: cards and chips, each service in its own colour, one main button, amber only where something needs a look.
No grey list of radio buttons or tick boxes anywhere. Everything must hold at 390px in English, isiXhosa and Sesotho.

### 5.1 Teams inside their department (Rosters → Departments)

Inside each department's panel, under **Who rosters this department?** and **When someone can't make it**, a **Teams** strip:

```
Music                                                    ⋯
  Who rosters this department?   [Office] [Department leaders]
  When someone can't make it     [Tell my leader] [Ask the next free person] [Ask everyone in this position]

  Teams
  ┌───────────────────────────────────────────┐  ┌───────────────────────────────────────────┐
  │ Band A                  [10am]  Every 2 weeks │  │ Band B                  [10am]  Every 2 weeks │
  │ Thandi M. · Vocals   Sipho K. · Guitar        │  │ Lerato N. · Vocals   Bongani Z. · Piano       │
  │ Naledi D. · Piano                             │  │ ● Bongani is away 5–19 Jan                    │
  │ Team leader: Thandi M.     Next: Sun 12 Jan   │  │ Next: Sun 19 Jan                              │
  └───────────────────────────────────────────┘  └───────────────────────────────────────────┘
  + New team

  Vocals   2 needed at each service …
```

- One card per team. A resting team is quieter, with "Taking a break". The amber line is the first thing from `lineupIssues`.
- **Next** is worked out from what is on the roster, with no new read.
- A department with no team shows only **+ New team** and one line: "People who always serve together, such as a band." No empty section.
- Rosters → Departments is the church office's page today (only they see its tabs), and that stays. A department's leaders see the same
  strip at the top of **My department**. **New team** shows only for `Hub.can('rosters.lineups', departmentId)`.

### 5.2 Setting one up (the New team window)

One window, top to bottom. Not a wizard.

| | What | Already filled in |
|---|---|---|
| 1 | **Name** | A suggestion ("Music team A", then B …), so no typing is needed |
| 2 | **Who is in it?** Each position of the department as a row; under it the people who hold that position, as name chips. Tap a chip to seat them, tap again to take them out. Someone "Emergency only" or on a break shows that under the name | Nobody |
| 3 | **Which services?** Service chips in their colours | Ticked when the department runs at one service only |
| 4 | **How often?** Weekly · Every 2 weeks · Monthly · Quarterly · **Certain Sundays** (Q8). Choosing the last shows five chips, 1st to 5th: tap the Sundays the team serves | Every 2 weeks |
| 5 | **If someone is away** Find a stand-in · Serve one short · The team stands down, each with one line underneath | Find a stand-in |
| 6 | **Team leader** The people chosen in 2, as chips, and "Nobody" | Nobody |

One main button: **Create team**. Underneath: "{team} will be offered first when the roster is filled. Nobody is told until a roster is
published." An amber line appears as soon as something in section 4.1 applies.

Only people who already hold a position in the department can be chosen. Someone new joins the department first, the usual way.

Changing a team: tap its card. The same window, **saving as you go, with no Save button** (as the app's other windows that edit
something existing). Under ☰: **Take a break** / **Serve again**, **Delete team** (asks first, and says "Scheduled positions already on
the roster stay.").

### 5.3 Me → Serving ("You serve with …")

A card for each team the person is in, above their scheduled positions:

```
Band A · Music
You serve with Thandi M. (Vocals) and Naledi D. (Piano).
Your position: Guitar  ·  [10am]  ·  Every 2 weeks
Team leader: Thandi M.
Next: Sunday 12 January
To change your team, ask Thandi M. or the church office.
```

- All of it comes from the team's own record, which the person's phone already asks for, and from their own scheduled positions.
- Each scheduled position of the team says "with Band A". **Yes**, **Yes to all** and **I can't make it** are exactly as today.
- No **Leave team** button in the first build: the last line says who to ask.
- Someone who has asked to join a team sees, under their scheduled positions: "You asked to join Band A. Waiting for an answer."
  with **Withdraw** (Q2, section 13.1).
- A team's own leader sees on their team's card: "Naledi D. asks to join" with her note, and "Talk to {department leader} or the
  church office": they can read it, not answer it (Q6).

### 5.4 Serve

Serve is where someone finds a place to serve. A department's card gains one line when it has teams, from the department's
`lineupNames`: "Some people here serve in teams (Band A, Band B)."

**For someone who already serves in that department, the line ends with a button: Ask to join a team** (Q2, answered 17 Dec 2026).
One small window: the department's teams as chips and **A new team**; one main button, **Ask**. **With A new team chosen, the
people to serve with are tapped, not typed** (the owner, 17 Dec 2026): the names on the department's published roster as chips,
at most 11. They are saved with the request (`withIds`), so whoever answers opens the New team window with those people already
in their positions. The chips come from the published roster the phone already holds; where the church has switched "Who's
serving with you" off, there are no chips and the note box takes their place. A note (300 characters) is still offered, folded
away. Underneath: "{the team's leader, the department's leaders} and the church office will see
this. Nothing changes until one of them answers." Someone who does not serve in the department yet joins it first, the usual way.

### 5.5 Putting a team on a date in one tap (the roster, and My department)

In a department's block on the roster, each service date has the department's teams as small chips above the positions:

```
Music        Sun 5 Jan            Sun 12 Jan           Sun 19 Jan
  Teams      Band A  [Band B]     Band A •  Band B     Band A  Band B
  Vocals     Lerato N.            –                    –
  Guitar     –                    –                    –
  Piano      Bongani Z.           –                    –

  [Band B] = on that date      • = due next
```

- The team that is **due next** carries a quiet mark. A team that is **on** is filled in.
- **One tap** on a team puts all its people in their positions for that date. A toast says what happened in plain words: "Band A is on
  12 Jan. Naledi is away: Piano is open." with **Undo**.
- Tap a team that is on: **Take Band A off 12 Jan** (asks once).
- Tap another team while one is on: **Put Band B on instead of Band A?** One button: **Swap**.
- In a month that is a draft, nobody is told. In a published month the change waits under **Send updates**, exactly as a single change
  does today, and the screen says who will be told.
- **Suggest** (auto-fill) needs nothing new: teams are placed first. Each suggestion from a team says "Team: Band A"; a stand-in says
  "Standing in with Band A for Naledi"; a team that stood down or serves one short gets one line in the summary.
- The same chips are on **My department** for a leader, in the months they may change.

### 5.6 The leader's page, the printed roster, and Who's serving with you

- **My department:** the Teams strip at the top (section 5.1), the chips per date (5.5), and "In Band A" beside a person in the
  leader's list and in the window that offers people for a place.
- **The printed roster and the PDF:** a slim **Team** row at the top of a department's block, with the team's name under each date it
  serves. Words, not colour, so a black-and-white printer keeps it. Names stay in the position rows as today. Two teams on one date are
  both named. No row when the department has no team on the dates printed. Drafts are marked exactly as today.

```
MUSIC        5 Jan      12 Jan     19 Jan     26 Jan
Team         Band B     Band A     Band B     Band A
Vocals       Lerato N.  Thandi M.  Lerato N.  Thandi M.
Guitar                  Sipho K.              Sipho K.
Piano        Bongani Z. Naledi D.  Bongani Z. Naledi D.
```

- **Who's serving with you** (the crews card): a team's name as a small heading above its people.

### 5.7 The taps

Counted from the page already open (Rosters → Departments, the roster, or Me).

| Job | Taps | How |
|---|---|---|
| Set up the owner's example: a singer, a guitarist and a pianist, every second week at 10am | **6**, no typing | **New team** · three name chips · **10am** · **Create team** (the name and "Every 2 weeks" are already there) |
| The same in a department that runs at one service only | 5 | The service is already ticked |
| Add a fourth person to a team | 2 | The card · the name chip (saved as you go) |
| A team takes a break | 3 | The card · ☰ · **Take a break** |
| **Put a team on a date** | **1** | The team's chip under that date |
| Take a team off a date | 2 | Its chip · **Take … off** |
| Swap Band A for Band B on a date | 2 | Band B's chip · **Swap** |
| Fill a month or a quarter, teams first | As today | **Suggest** places teams first |
| See who I serve with | 0 | It is on Me → Serving |
| A team member can't make it | As today (2 or 3) | Unchanged |

---

## 6. Who may do what, and who sees what

### 6.1 Who may do what

| | Set up, change, rest or delete a team | Put a team on a date, take it off |
|---|---|---|
| **The church office** (Administrators, Roster coordinators, Pastors with the Manage rosters tick) | Yes, in every department | Yes, as they change any roster today |
| **A department's leaders, in a department set to Department leaders** | Yes, for their own department only, and only with people already in it (Q1) | Yes, where they may change that department's roster today: an open month, or a published one if the church allows it |
| A department's leaders, in a department the office rosters | No | No |
| **A team's own leader** (Q6) | No. They are named on the card; they hold no extra rights in the first build | No |
| Pastors without the tick, Children's ministry | No | No |
| A volunteer | No. Not even a team they are in. **They may ask** to join one or to form one (Q2, section 13.1); the office or the department's leaders answer | No |

In code: one new permission in `Access.TEAM_PERMS`, `rosters.lineups` ("May set up and change this department's teams"), true for the
office and for a department's leaders while the department is set to `leaders`. Putting a team on a date asks the permissions that
exist (`rosters.manage`, `rosters.leaderEdit`). Screens ask `Hub.can(…)` and never work it out.

**A leader adds nobody who hasn't offered** (the owner's rule of 8 Dec 2026). A team may hold only people who already serve in that
department: the rules check every member against the department's list (`teamPools.ids`), the way they check who a leader may ask
about days away. That list is kept by the office's app, so someone who joined the department a moment ago can be put in a team
by a leader once the office's app has next been open; the office itself can do it at once.

### 6.2 Who sees what

| What | Who |
|---|---|
| A team's record: its name, department, members' short names and positions, services, rhythm, leader, note | Staff (as for every serving group today); **the team's own members**; **the department's leaders** while they roster it |
| A team's **name** on the roster, the printed roster and Serve | Everyone who can see the roster or the department today. A label only |
| A request to join or form a team: who asked, for which team and position, their note | The asker; the church office; the department's leaders (as for every offer to join today); **and the leader of the team asked for** (new). Nobody else |
| Which people are on a date | Exactly as today: the published roster, for everyone who may see it. A team adds nothing a volunteer could not already see there |
| Contact details | **Nobody new.** A team holds ids, short names ("Thandi M.") and positions. No phone number, email or address is in it, and no leader rule touches People |
| Why someone is away | Nobody new. A leader's card says "is away" with dates only, from the leader's list, as today |
| A team's version history | Administrators and Pastors, as for every serving group |

**One thing is newly visible, on purpose:** a team's members see each other's short names on Me → Serving even where the church has
switched **Who's serving with you** off (Q10). People who were put in a band together know who is in the band, and members of a family
serving group already see each other the same way.

### 6.3 What a department leader's list needs

Nothing more in `teamPools`. The leader reads their department's teams directly (one question per department they roster), and the
list already holds what a seat needs: who is in which position, how often, the services, learners, and days away as dates only.

### 6.4 A volunteer asking to form or join a team

**Built with the first release (Q2, answered 17 Dec 2026): section 13.1.** It is a new kind of the request that exists
(`serveOffers`), read by the people who may answer it and by the team's leader. Their phones work the note out; nothing is added to
Messages. About 480 bytes of rules.

### 6.5 Privacy (POPIA)

No new kind of personal information. A team records that a person serves in a position with other people, which the skills and the
roster already record, for the same purpose (making the roster) and on the same basis. `docs/POPIA.md` gets one line in its rostering
section in T2. Nothing about a team is sent to the office project or to any third party.

---

## 7. Security rules

### 7.1 The checks (a sketch for Opus, not final)

All in the existing `match /groups/{id}` block, with every new function inside that block:

```
function lineup(d)   { return d.get('kind', '') == 'lineup'; }
function own(d)      { return anyone() && meIn(d.memberIds) && !lineup(d); }         // today's member rule, never for a lineup
function okLineup(d) { only the fields of section 2.1; teamId a non-empty string; name at most 60; memberIds a list of at most 12;
                       seats a list of at most 16; times a list of at most 12; every in the four choices; ifAway in the three;
                       leaderId '' or one of memberIds; rest a bool; note at most 300 }
function leadsLineup(d) { return anyone() && lineup(d) && rostersTeam(d.teamId)
                       && d.memberIds.hasOnly(get(teamPools/$(d.teamId)).data.get('ids', [])); }
function setsLineup(d)  { return (rosterer() || leadsLineup(d)) && okLineup(d); }

read:    staff() || member || (kind == 'lineup' && rostersTeam(teamId))
create:  a lineup: setsLineup(new)                         anything else: as today
update:  a lineup: it was a lineup, same teamId, setsLineup(new)
         anything else: it was not a lineup, and as today
delete:  rosterer() || own(old) || (a lineup && rostersTeam(old.teamId))
```

What these guarantee:

1. **A volunteer cannot make, change or delete a team,** not even one they are in. They read their own.
2. **A family or friends group works exactly as today** for its members.
3. **A serving group cannot be turned into a team, or a team into a serving group.** A team moves to another department only when the
   church office joins two departments (`Serving.mergeTeam`, 2.6): the office may change a team's `teamId`, a department's leader never
   (as built in T2; the sketch above said "same teamId" for everyone, which would have stopped the join).
4. **A department's leader writes only their own department's teams,** only while the department is set to Department leaders, and
   only with people on the department's list.
5. **Malformed or over-long values are refused,** for the office too.
6. **A leader reads only their own department's teams.** A list is judged by what was asked for, so the leader's question must name
   both `kind == 'lineup'` and `teamId` (two plain equalities: no index to add).

Two more small changes:

- **`assignments`:** `okLeaderTurn` (614) lists the fields a leader's scheduled position may have. Add `lineupId` (a string of at most
  40). The office's writes are not field-checked today, and a volunteer's answer and taking someone's place change other fields only,
  so nothing else moves.
- **`teams`:** a department's leaders may change only `onDecline` today (508). Add `lineupNames` (a map of at most 20) to that one
  rule, so a leader who makes a team can label it. The office may already write any field of a department. **As built (T2):**
  `lineupLeads` too (section 2.1: a request must name the team's real leader, and someone not in the team cannot read the team), so a
  leader changes only `onDecline`, `lineupNames` and `lineupLeads` on their own department.

Since the owner's answers, two more:

- **`groups`, `okLineup`:** `weeks` is text of at most five digits, each 1 to 5 (`d.get('weeks', '').matches('[1-5]{0,5}')`).
- **`serveOffers`** (Q2; a sketch for Opus, not final):

```
function leadOf(l) { return l == '' ? '' : get(pettyRef('groups', l)).data.get('leaderId', ''); }
read:    … || (offerLead()) || mine(resource.data.get('leadId', '')) || rector();      // before rector(), and with get(…, '')
create:  kind in ['join', 'change', 'stop', 'team']; the allowed fields gain 'lineupId', 'leadId' and 'withIds'
         (a list of at most 11; the rules do not check who is on it: the answerer's window seats only people who hold a
         position in the department);
         request.resource.data.get('leadId', '') == leadOf(request.resource.data.get('lineupId', ''));
         the department must be the position's own for 'team' as for 'join'
update, delete: unchanged. The team's leader reads; only the office and the department's leaders answer or remove
```

  What it guarantees: only the person asks, for themselves; the team's leader named on a request is truly that team's leader, so
  nobody can make a request readable by someone else; a team's leader cannot change or delete it.

`crews` and `teamPools` need no rule change. No new collection, so the history and deleted-record lists stay as they are.

#### For the next rules step (after N2b)

Three loose ends found by the Architect's read of T2 (`claude/teams-read-fable.md`), all low risk; about 300 bytes together, so they
wait for the room N2b frees (step T3c, teams-rules-tidy):

| # | What the rules allow today | Why it is low risk | The check to add |
|---|---|---|---|
| 1 | A department's leader may write anything into `lineupLeads` on their own department | Only their own department; the rules never trust this list | A map of at most 20, as `lineupNames` |
| 2 | A request (`serveOffers`, kind `team`) may name any serving group as its team, or a team of another department, so a person can make **their own** request readable by one person of their choosing | Only the asker's own request and note are shown; nobody enters a team this way | The named group is a team (`kind == 'lineup'`) of the request's own department (`teamId == d.teamId`), the group read once |
| 3 | A team's `order` may be something other than a number | It only sorts teams | `order` is a number |

### 7.2 Limits other than size

- **Look-ups:** a leader saving a team reads the department and its list (2), on top of the sign-in's own. Putting a team of 8 on a date
  is 8 separate scheduled positions, each checked alone as today. Opus runs `tools/rule-steps.mjs` for both.
- **Top-level functions:** none added (Firebase refuses a file with too many).
- **Plain keyboard characters only** in the rules file.
- **Three files together:** `firestore.rules`, the copy in `tests/fake-firebase.js`, and `tests/rules-rostering.mjs`. Published in the
  rules lab before merging.

### 7.3 The size, measured

`tools/rules-size.mjs` on `main` today, and on a scratch copy with every change above written out in full (not kept in the repo):

| | Tokens | About, compiled | Room under the test's 250,000 |
|---|---|---|---|
| Today (`main`, 0.155.1) | 45,178 | 242,789 bytes | 7,211 |
| **With teams: the office and department leaders** (recommended) | 45,685 (+507) | **245,514 bytes (+2,725)** | 4,486 |
| With teams: the office only (if Q1 is "the office only") | 45,555 (+377) | 244,815 bytes (+2,026) | 5,185 |

Firebase refuses 256,000; `tests/access.test.js` keeps the estimate at or under 250,000. **It fits.** The true compiled size could not
be read in this session (no Google key), so the rules lab is the real test, as always.

**Brought up to date, 17 Dec 2026.** `main` has grown since (D3, members see more, Find a Midweek Group): it measures 246,320 at
0.158.0, 680 bytes under the stop sign of 247,000. With the owner's answers:

| | About, compiled |
|---|---|
| Teams as measured above (the office and department leaders) | +2,725 |
| Q2: ask to join or form a team (measured on a sketch: 89 tokens) | +478 |
| Q8: certain Sundays, kept as short text (17 tokens) | +91 |
| Tapping names when asking for a new team (`withIds`; about 16 tokens, not measured on a sketch) | +86 |
| Q11, "Band B again" | 0 |
| **Teams in all** | **about +3,400. Allowance: 3,500** |
| `main` after step N1 of "One shape for notes" (built as pull request 597: 45,273 tokens, as predicted; true size 243,220) | 243,300 |
| **With teams** | **about 246,700; at most 246,800** |
| Conflicts (`roster-conflicts-design.md`, step T8a, later and separately) | +170 to +260 |

**So T2 starts after step N1 is merged, not before** (today it would end near 249,800: under the test, but well past the stop
sign). T2 stops and tells the owner if the estimate would pass **247,000**.

**What could make it not fit:** "how often at each service" also needs rule size, and its design is not written. If both together would
pass 250,000, whichever is built second **stops and tells the owner**. The cheapest things to give up, in order: the field list in
`okLineup` (about 150 bytes), department leaders setting up teams (about 700 bytes).

### 7.4 Three things for Opus to prove, not assume

1. A department leader's save of a lineup is not refused by the version-history rule (`history/`; `groups` is in `histStaff`). A member
   saving a family group is today's precedent for a non-staff save of a `groups` record.
2. The leader's list question passes the read rule in the emulator **and** in the rules lab.
3. `Store` never lets a lineup and a department's `lineupNames` drift apart: both go in one batch.

---

## 8. Reads and writes

For a made-up church of **40 departments, 300 positions, 500 volunteers and 30 teams** (about 5 people each, so about 140 people in a
team), on the free plan: 50,000 reads and 20,000 writes a day. The app keeps what it has loaded and asks only for what changed.

### 8.1 An ordinary day

| Who | Extra reads because of teams |
|---|---|
| A volunteer who is not in a team | **0** |
| A volunteer in a team | **0** (their team came with "the groups I am in", which they already ask) |
| The church office | **0** (they already hold every serving group) |
| A department leader who rosters their department | Their department's teams at each start: one read for each team, at least one (T2 measured "1 per department on a fresh load"; the Architect's read found it is at each start). About 90 a day for the made-up church |
| A team's own leader who is neither in the church office nor a leader of that department | 1 at each start: "the requests that name me as the team's leader" (Q2). An empty answer still counts as one. For 30 teams, about 90 a day. Asked only when the person signed in leads a team, not someone else on a shared sign-in (T2b) |
| Someone asking to join a team | 0 (their own offers are already asked for) |
| The reminders robot | 0 (it already reads departments, where the names are) |

Rostering itself costs the same as today. A team's scheduled positions are the same records as a single person's, written once each;
`lineupId` rides along. Auto-fill and the one tap work on the phone from what it already holds.

### 8.2 Setting up

| Action | Writes | Reads on other phones, once each, when they next open |
|---|---|---|
| Make or rename one team | 2 (the team; its department's `lineupNames` and `lineupLeads`), plus the audit line, plus the version history for Administrators and Pastors only: 3 to 4 (T2, counted against the code) | The team: each office phone 1, each member 1. The department: **every phone 1**, as for any change to a department today |
| Set up all 30 teams (say across 10 departments) | About 150 | Office phones 30 each. The 140 members 1 or 2 each: about 200. **Every phone, up to 10 changed departments: up to 5,000**, spread over the days people next open the app |
| Change who is in a team | About 3 | The team only: office phones and its members |
| Put a team of 5 on a date | 5 plus 1 audit line. The church office: one batch. A department's leader: one write each (each checked alone, 7.2); if one is refused, the ones saved are taken off again (T2b), up to 5 more | The same as rostering 5 people today |
| Ask to join a team / Add to the team | 1 plus the audit line / 2 (the team, the request gone) plus audit and history | The team's readers, as for a change |
| Fill a quarter (13 Sundays) for one department with two teams of 5 | About 65 | The same as today for 65 scheduled positions |

The one cost worth knowing is the department record: a team's name lives there so that everyone can see it without a read, and so a
new or renamed team costs each phone one read, once. For the whole church's 30 teams that is about a tenth of one day's free reads,
once. Renaming a team later costs up to 500 reads, once.

### 8.3 Size

A team's record is about 600 bytes. A department's `lineupNames` adds about 30 bytes a team, and `lineupLeads` about 30 more for each team with a leader (T2). A scheduled position grows by about 30 bytes.

Opus counts all of this again against the real code in T2 and says where it differs.

---

## 9. Reminders, messages, the cover chain and imports

| Thing | For a team |
|---|---|
| **The message when a roster is published** | One per person, as today. Each line for a team's scheduled position adds "with {team}": "Sun 12 Jan · 10am · Guitar · with Band A". Drawn from the scheduled position's `lineupId` and the department's `lineupNames`, both already on the phone |
| **Reminders** (the nudge 7 days before, 4 days, 2 days, the note the day before) | The same timing and the same people. The words add "with {team}". Nothing is sent to "the team" as a whole. The robot already reads departments, so the name costs it nothing. No reminder on a day the person is away, as today |
| **Asking to join or form a team** (Q2) | No message is stored. The request is a record the church office, the department's leaders and the team's leader already read (or, for the team's leader, now ask for), and each of their phones works out the note "Naledi D. asks to join Band A" in Messages, as `one-shape-notes-design.md` section 2.4 sets out. **Not now** uses the answer to an offer that exists today (the roster note `offer`): no new rule. Until phone notifications are built nobody can tell the difference; after that, this note will not make a phone buzz |
| **Being added to or taken out of a team** | **No automatic message in the first build.** The person sees the team on Me → Serving at once, and hears with the first published roster as usual. Roster messages are checked very tightly by the rules and are near Firestore's step limit; a new kind of note would cost about 400 bytes and a careful read. The office can write to the members through Messages wherever they may already write to them |
| **I can't make it** (a published roster) | The department's own setting, exactly as today: **Tell my leader**, **Ask the next free person** or **Ask everyone in this position**. The note to the department's leader and the office names the team: "Naledi can't serve: Piano · Band A · 12 Jan". The reason goes only where it goes today |
| **The cover chain** (Ask the next free person) | Unchanged: 3 people, 24 hours each, 6 hours within 3 days. Who may be asked is still `coverFor`: free people in that position. The person who says yes takes the scheduled position **with its `lineupId`**, so they show as serving with the team that day. They are not added to the team |
| **The team's own leader** | Not told anything extra in the first build (Q6) |
| **The team's `ifAway`** | Acts only while a roster is being made (section 3.3). Never after publishing |
| **Are you away soon?** | Unchanged: asked by department, answered by each person |
| **Imports** (spreadsheet, Elvanto, Elvanto updates) | Nothing creates, changes or deletes a team. Volunteers and their positions arrive as today, and a team is then set up in a few taps. A person removed by an import or a merge is taken out of their teams (`lineupWithout`), where serving groups are cleaned up today (`js/mod-import.js` 379, `js/people/profile.js` 466). An imported roster has no `lineupId`: its people show as ordinary scheduled positions |
| **A person's own information** (the copy made from their page) | It should list the teams they are in. T2 checks how serving groups are listed there today (`js/people/profile.js` 486) and does the same |
| **Demo data** | Two teams in the demo's music department that take turns, one member away on one Sunday |
| **Offline** | Reading a team works offline like any serving group. Making or changing a team needs a connection in the first build |

---

## 10. The test list

E = engine (`tests/roster.test.js`), S = store (`tests/fake-firebase.js`, store tests), R = rules (`tests/rules-rostering.mjs`, against
the real rules and the copy), V = screens (`tests/app/rostering.js`, `tests/app/roles.js`), P = print (`tests/roster-pdf.test.js`).

**Nothing breaks**
1. E A church with no lineups: every existing roster test passes unchanged.
2. E An older engine given a lineup ignores it (`groupsOf`, `check`).
3. V Serving together, a person's window on the grid, a person's page and Me never show a lineup as together or apart.

**Rotation**
4. E One team, every 2 weeks: on alternate Sundays; the others are filled one person at a time.
5. E Band A and Band B, every 2 weeks: A, B, A, B over a quarter; the same when the three months are filled one after the other.
6. E Three monthly teams: A, B, C, a Sunday filled singly, then A.
7. E A weekly team and a monthly team in one department.
8. E A cancelled Sunday: **the rota carries on** (Q11). Band A's Sunday is cancelled; Band B serves next, then Band A. The same whether the roster was made before the Sunday was cancelled or not, and the same when the months are filled one after the other.
9. E A special service doesn't move the rotation; a team serves there only when its `times` names it.
10. E A resting team is never placed.
11. E Two teams with different positions in one department both serve on a day; Band B is not placed beside Band A.
12. E A team at 8am and 10am serves at both on its Sunday.

**Seats**
13. E A communion seat is left out on a Sunday without communion; the rest of the team serves.
14. E A service that needs one singer when the team has two: the first serves.
15. E Someone already put on Piano by hand: the team is placed without its pianist, and nobody is asked twice.
16. E A person with two seats in one team gets both, and is not flagged for two jobs.
17. E A member taken off their position, on a break, or not serving at that service is `cant`, with the plain reason.

**A member away**
18. E **Find a stand-in:** the others are placed; pass 2 fills the place; the stand-in carries the `lineupId` and the reason.
19. E **Serve one short:** the place is held empty and listed as a gap with its reason; pass 2 does not fill it.
20. E **The team stands down:** nobody from it is placed; the next team is tried; else single people.
21. E Half or more away: not placed, whatever the choice (a duo with one away; a trio with two away).
22. E A member in an **Always together** family that can't all serve is `cant`; one in a **Keep apart** group never meets the other.

**People**
23. E A person in two teams is never on twice at one service; `lineupIssues` flags it.
24. E A team's scheduled positions count for fairness: a monthly member is not also placed alone a week later while others are free.
25. E A weekly member of a fortnightly team may be placed alone in between.
26. E `overcommitted` measures a team's position against the more frequent of the two; staff are never flagged.
27. E A learner with a seat never fills a place, never counts toward half the team or the number needed, and is placed only beside an experienced person.
28. E `freqAt` and `servesAt` give today's answers for today's records.

**By hand, and the roster's stages**
29. E `placeLineup` by hand ignores the rhythm and the half rule, and says who could not be placed and why.
30. S `putLineupOn` in a draft month writes drafts; nobody is told. In a published month the changes wait under Send updates.
31. S `takeLineupOff` removes only that team's scheduled positions at that service.
32. S A team and its department's `lineupNames` are saved, renamed and deleted together.
33. S A person who leaves is taken out of their teams; a team with nobody left is deleted, one with one person left is kept.
34. S Joining two departments moves their teams and names.
35. E `check` warns when a team is on a date without one of its members and with no stand-in.
36. E `crews` carries `l`; `printSheets` gives each department block its teams per date.

**Rules**
37. R A volunteer cannot create a lineup; a member cannot change or delete the lineup they are in; they can read it.
38. R A member still makes, changes and deletes a family serving group.
39. R A department's leader (department set to Department leaders): creates, changes and deletes a lineup of their own department with people on its list.
40. R The same leader is refused: someone not on the list; another department; a department the office rosters; a volunteer who leads nothing.
41. R A serving group cannot become a lineup, nor a lineup a serving group; a lineup cannot change department.
42. R Refused for everyone: a rhythm not on the list, 13 members, 17 seats, a name of 61 characters, a leader who is not a member, an unknown field.
43. R A leader reads their own department's lineups with the two-part question, and not another department's.
44. R A leader's scheduled position with a `lineupId` is allowed; one of 41 characters is refused.
45. R A leader changes `lineupNames` and `onDecline` on their own department and nothing else.
46. R A draft scheduled position of a team stays unreadable for a volunteer and a partner (the existing test still runs).
47. R Rule size at or under the stop sign of 247,000 (section 7.3); `tools/rule-steps.mjs` for a leader's save and for a team of 8 put on a date.

**Screens**
48. V The Teams strip shows inside its department; no empty section where there is none.
49. V The owner's example is set up in 6 taps with no typing.
50. V A team's window saves as you go; **Delete team** asks first.
51. V An amber line when a member chose less often than the team's rhythm, and when someone is in two teams at one service.
52. V **New team** is not shown to a volunteer, a Pastor without the tick, or a leader of a department the office rosters.
53. V One tap puts a team on a date; the toast names who could not be placed; **Undo** puts it back.
54. V Take off, and swap, in 2 taps.
55. V **Suggest** marks team places and stand-ins, and says when a team stood down.
56. V Me → Serving: "You serve with …", the position, services, rhythm, leader and next date; "with {team}" on scheduled positions.
57. V A volunteer who is not in the team sees its name on the roster and nothing else about it.
58. V Serve shows the line for a department with teams.
59. P The printed roster and the PDF have the **Team** row, in words, and no row for a department without a team.
60. V Everything above at 390px in English, isiXhosa and Sesotho.

**The owner's answers (17 Dec 2026)**
61. E Certain Sundays: a team with `weeks: '13'` serves the 1st and 3rd time its service's weekday falls in each month, and on no other date; `lineupWeek` is right for a month that starts on a Sunday and for a fifth Sunday.
62. E A 1st-and-3rd team and a 2nd-and-4th team never meet; a fifth Sunday is filled one person at a time; a team that names the 5th serves it.
63. E A team with certain Sundays and a team that goes by "how often" in one department: the first has its Sundays, the second takes turns on the rest.
64. E **(changed)** A team that stands down has used its turn: the team that stood in serves again the next Sunday, then the first team. `lineupIssues` gives the amber line for the second Sunday.
65. E `lineupIssues` flags certain Sundays that add up to more than a member chose.
66. S Asking to join: the request is saved with the team's leader as `leadId`; **Add to the team** saves the team and removes the request in one batch; **Not now** keeps it with the reply; withdrawing removes it.
67. R A volunteer asks to join a team in a department of a position named on the request; a request for someone else, with a field not on the list, or with a `leadId` that is not that team's leader is refused.
68. R The team's leader reads a request that names them, by get and by the list question, and cannot change or delete it; another team's leader and an ordinary member cannot read it; the Rector still reads every offer, also one saved before `leadId` existed.
69. R `weeks` of `'13'` and `''` are accepted; `'6'`, `'ab'` and six digits are refused.
70. R Rule steps for the fourth person on one sign-in asking to join a team.
71. V Serve: **Ask to join a team** shows only to someone who serves in that department; the window offers the teams and **A new team**; the asker sees "Waiting for an answer" and **Withdraw** on Me → Serving.
72. V The church office and a department's leader see the request on the team's card with **Add to the team** and **Not now**; a team's own leader sees it with no buttons.
73. V The New team window: **Certain Sundays** shows the five chips; the card reads "1st and 3rd Sunday".

**The owner's further answers (17 Dec 2026)**
74. E A team put on by hand when it was not due has not used its turn; a swap by hand leaves the calendar where it was.
75. E The rotation gives the same answer with the history cut at three different dates.
76. R A request for a new team with `withIds` of 11 is accepted; 12 is refused; a value that is not a list is refused.
77. V Asking for a new team: tapping three names sends them; the answerer's New team window opens with those three in their positions; with "Who's serving with you" off, the note box shows and no chips.
78. V The roster shows the amber line on the second of two Sundays running, with the swap beside it.

---

## 11. Owner's decisions

Each in plain words, with a recommendation. The build prompts in section 12 are written for the recommended answers.

**Answered by the owner on 17 Dec 2026.** Eight as recommended; three changed (marked), costed in section 13.

| # | The owner's answer |
|---|---|
| Q1 | The church office everywhere; a department's leaders too, for their own department and only with people already serving in it |
| Q2 | **Changed.** Yes: a volunteer may ask to form or join a team. The team's leader and the Administrator get the message. Asking for a new team: tap names, do not type them |
| Q3 | Each team chooses: find a stand-in, serve one short, or stand down. Half or more away: it stands down |
| Q4 | Yes, in more than one team, with an amber warning when it adds up to more than they chose |
| Q5 | One or several services |
| Q6 | A team may have its own leader ("Team leader"), with no extra rights in the first build |
| Q7 | Its own name; the app suggests "{Department} team A" |
| Q8 | **Changed.** "How often" **and also** "1st and 3rd Sunday" |
| Q9 | The team's rhythm for the team's dates; the person's own choice for the rest; amber when a team asks for more than someone chose |
| Q10 | Yes: team members see each other's names on Me even where "Who's serving with you" is off |
| Q11 | **Changed.** Carry on as normal: the next team in the rota serves. The same when a team stands down: the team that stood in serves again ("Band B again") |

The table below is the questions as they were asked on 15 Dec 2026.

| # | Question | Recommendation | Why |
|---|---|---|---|
| **Q1** | **Who may set up a team?** | **The church office, in every department. A department's leaders too, for their own department, when that department is set to Department leaders, and only with people who already serve in it.** | The band's leader knows who plays with whom. It follows the switch that already exists ("Who rosters this department?"), so there is one rule to remember. Costs about 700 bytes of rule size |
| **Q2** | **May a volunteer ask to form or join a team?** | **Not as a button yet.** Me → Serving and Serve say who to ask (the department's leader or the church office). A proper **Ask to join** later, if it is missed | A request needs its own security rules (about 400 to 600 bytes), and rule size is short. Most teams are put together by a leader in conversation anyway |
| **Q3** | **What happens when one member is away?** | **Each team chooses one of three: Find a stand-in (the usual), Serve one short, or The team stands down.** If half or more of a team is away, it stands down whatever it chose. After a roster is published nothing happens by itself: **I can't make it** works as it does today | A band may want a stand-in pianist; a duo that sings in harmony may rather step back and let the other team serve. Three choices, as the ground rules allow |
| **Q4** | **May a person be in more than one team?** | **Yes.** The app warns in amber when that adds up to more than the person chose, or when both teams serve at the same service | A pianist may play for Band A and the youth band. The roster never puts anyone on twice at one service |
| **Q5** | **Does a team serve at one service or several?** | **One or several, chosen as chips.** A team with 8am and 10am serves at **both** on its Sunday | That is what most churches mean. A group that serves at 8am one week and 10am the next is two teams |
| **Q6** | **Does a team have its own leader?** | **Yes, if wanted: one of its members, named "Team leader" on the team's card and on Me → Serving.** No extra rights in the first build: the department's leader and the office still set up the team and make the roster | It gives the team a face and someone to ask, at no cost in rule size. Rights (changing who is in the team, hearing when someone can't come) can follow once it is clear what is wanted: about 300 to 400 bytes each |
| **Q7** | **What is a team called on the roster?** | **Its own name, whatever the church gives it** ("Band A", "Naledi's band", "Tea team 2"), shown above its people on the roster, and in a **Team** row on the printed roster. The app suggests "{Department} team A", B, C so nobody has to think of one | A name people already use is the easiest to recognise. Names of people stay in the position rows as today |
| **Q8** | **How is a team's rhythm said?** | **"How often" only: Weekly, Every 2 weeks, Monthly, Quarterly.** Teams in one department then take turns by themselves. "The 1st and 3rd Sunday" can be added later | It covers the owner's example and Band A / Band B with nothing to type, and uses the one list of choices the app already has |
| **Q9** | **A team's rhythm or a person's own "how often": which wins?** | **The team's rhythm for the team's dates; the person's own choice for the rest. A break and days away always win.** When a team would ask someone more often than they chose, the app says so in amber to whoever sets it up | Serving together is the point of a team, and nobody's load goes up without someone being told |
| **Q10** | **Do a team's members see each other's names on Me → Serving, even where the church has switched "Who's serving with you" off?** | **Yes** | They were put in a team together. Members of a family serving group already see each other this way |
| **Q11** | **A team's Sunday is cancelled. Who serves the next Sunday?** | **The team that missed out** (it has waited longest) | It is the fair answer and needs nothing extra. The other choice ("keep A, B, A, B on the calendar whatever happens") would need the pattern in Q8 |

Two things that are **not** questions, so there is no doubt:

- **Serving together stays** exactly as it is, for families, friends and keep apart.
- **A department is never called a team**, on any screen, in any message, in Help.

---

## 12. The build prompts

Also saved, word for word, as the project document `claude/teams-build-prompts.md`.

**Read these prompts together with section 14**, which lists what each needs since the owner's answers. The prompts below are as
written on 15 Dec 2026, for the recommended answers.

### The order

| Step | Name | Model and effort | What it changes | Can run alongside |
|---|---|---|---|---|
| T1 | teams-design | Fable 5.2, high | **Done**: this design | – |
| – | **Owner decides** | – | Answers Q1–Q11 in section 11 | – |
| T2 | teams-data | Opus 5.5, high | Data, security rules, the roster engine. Nothing people can see | Nothing that edits `js/roster.js`, `js/store.js` or `firestore.rules` |
| T3 | teams-read | Fable 5.2, high | Merges T2 if it is safe | – |
| T4 | teams-screens-a | Sonnet 5.5, high | Teams inside a department, setting one up, Me → Serving, Serve | Nothing that edits `js/mod-rosters.js` |
| T5 | teams-screens-b | Sonnet 5.5, high | A team on a date in one tap, the leader's page, the printed roster, messages | Nothing that edits `js/mod-rosters.js` |
| T6 | teams-words | Haiku 5.5, medium | The words check, on T5's branch | – |
| T7 | teams-help | Sonnet 5.5, medium | Help, the setup tool, website, brochures, slides | T6 is merged first |

Teams and "how often at each service" (Steps 4–6 of `claude/rostering-easier-prompts.md`) edit the same files. Never run a step of one
alongside a step of the other. Whichever is built second starts from the latest `main` and measures the rule size again.

---

### Owner decides

Answer Q1–Q11 in section 11 of `docs/architecture/handover/teams-design.md` before T2. Claude then puts the answers into T2's prompt.
The prompts below are written for the recommended answers.

---

### T2 – data, rules and the roster engine

Step T2 (teams-data): build the data, the security rules and the roster-engine changes for teams, following the approved design. Run at **Claude Opus 5.5, effort high** (a change to who may write what, and to the heart of rostering).

> Say which model and effort you are running at. Read "Ground rules for every step" in the project document `claude/rostering-easier-prompts.md`, the words and the owner's answers in `claude/departments-rename-prompts.md`, and all of `docs/architecture/handover/teams-design.md` (sections 2, 3, 4, 6, 7, 8 and 10 are yours). Work on branch `teams-data`, from the latest `main`. Never alongside another step that edits `js/roster.js`, `js/store.js` or `firestore.rules`.
>
> **The owner's decisions:** **[Claude fills these in once the owner has answered Q1–Q11. Do not start before then.]**
>
> **Names.** On screens a team is a **team**. In code it is a **lineup**: a `groups` record with `kind: 'lineup'`. Never `teams` (that is departments) and never `crews` (taken).
>
> **Build exactly the design:**
> 1. **`js/roster.js`** (pure; write the tests first in `tests/roster.test.js`): `freqAt` and `servesAt` (section 4.2), `lineupsOf`, `lineupLast`, `lineupDue`, `lineupSeats`, `placeLineup`, `lineupWithout` and `lineupIssues` (section 3); the teams pass at the start of `autoFill`, held places and stand-ins in the one-at-a-time pass, learners; the changes to `check`, `overcommitted`, `candidates`, `crews`, `printSheets` and `teamPool` (section 3.11). **A church with no lineups must roster exactly as before**: every existing test in `tests/roster.test.js` passes unchanged.
> 2. **`js/serving.js`**: `mergeTeam` moves a department's lineups, and their names, with it.
> 3. **`js/store.js`**: `saveLineup` and `removeLineup` (the record and the department's `lineupNames` in one batch), `putLineupOn` and `takeLineupOff` (one batch of scheduled positions, through the same path a single one takes today, so drafts, the month's state and "changes waiting" behave as they do now); `plan()` for a department leader (`lineups:<teamId>`); a person who dies, leaves or is removed drops out of their lineups (`lineupWithout`) wherever serving groups are cleaned up today (`js/people/profile.js`, `js/mod-import.js`).
> 4. **`js/access.js`**: `rosters.lineups` in `TEAM_PERMS` and `teamAllows` (the church office; a department's leaders while they roster it).
> 5. **`firestore.rules`**, with the copy in `tests/fake-firebase.js` and checks in `tests/rules-rostering.mjs`: section 7. New functions go inside `match /groups`. Plain keyboard characters only.
> 6. **The smallest screen change**, so nothing misreads a lineup before its screens exist (section 2.5): the Serving together tab, the person's window on the grid, a person's page and Me list only `together` and `apart` groups. No new screens, and no new words on any screen.
> 7. **The reminders robot** (`robot/roster-reminders.js`, tests in `tests/roster-reminders.test.js`): where a scheduled position carries a `lineupId`, its line in the email and the SMS adds "with {team}", the name read from the department's `lineupNames` (the robot already reads departments: no new read). The words go in `js/i18n/rosters.js` in the five main languages. Never print a team's or a person's name in the robot's log.
> 8. **Demo data** (`js/sample.js`): two teams in the demo's music department that take turns every 2 weeks, one of them with a member who is away on one of its Sundays.
>
> **Check and report these three:**
> - A department leader's save of a lineup is not refused because of version history (`history/`), and a member's save of a family serving group still works exactly as today.
> - A leader's list query (`kind == 'lineup'` and `teamId == …`) is allowed by the read rule, in the emulator and in the rules lab.
> - `tools/rule-steps.mjs` for: a leader creating a lineup, a leader putting a lineup of 8 on a date, a member reading their own.
>
> **Tests:** every test in section 10 marked E (engine), S (store) and R (rules).
>
> **Limits.** Publish the rules in the rules lab before asking for a merge. Run the size guard (`node tests/access.test.js`, `node tools/rules-size.mjs`): the design measured about 245,500 bytes for this change; **stop and tell the owner if it would pass 250,000**. Count the reads and writes for the made-up church in section 8 and say where your count differs.
>
> **Finish.** Nothing people can see changes: raise the last version number, run `node tools/stamp-files.js`, update `docs/CHANGELOG.md`, and change the `docs/ROADMAP.md` line "Rotating teams" to say the data is built and the screens are next. No What's new line yet. List the robot's new English lines in `docs/architecture/handover/teams-words.md`. List what the screens can call in `docs/architecture/handover/teams-screens-sonnet.md` (the function, what it gives back, and which `Hub.can` to ask). **Open the pull request; do not merge it.** Save `claude/teams-data-status.md` to the project: what was built, what was done differently and why, the rule size and steps, the reads and writes.

---

### T3 – the Architect's read of T2

Step T3 (teams-read): read T2's pull request and merge it if it is safe. Run at **Claude Fable 5.2, effort high** (a rules change and an engine change: repeat the key checks with your own requests).

> You are the Architect. Say which tier and effort you are running at. Read "Ground rules for every step" in `claude/rostering-easier-prompts.md`, `docs/architecture/handover/teams-design.md`, `claude/teams-data-status.md` and the pull request.
>
> **Check:**
> 1. It matches the design and the owner's decisions.
> 2. In the rules lab, with your own requests:
>    - a volunteer creating a lineup, and a member changing or deleting their own lineup, are refused;
>    - a member still makes, changes and deletes a family serving group, as today;
>    - a department's leader, in a department set to **Department leaders**: creating a lineup with people on the department's list is allowed; with someone not on it, for another department, or in a department the office rosters, is refused;
>    - a serving group cannot become a lineup, nor a lineup a serving group; a lineup cannot move to another department;
>    - malformed values are refused (a rhythm not on the list, 13 members, a name of 61 characters);
>    - a leader's scheduled position with a `lineupId` is allowed, and an over-long one refused;
>    - a leader changes only `onDecline` and `lineupNames` on their own department.
> 3. A church with no lineups rosters exactly as before: the old tests are unchanged and pass.
> 4. With your own made-up data: two teams take turns; one member away gives the right result for each of the three choices; half the team away stands it down; a person in two teams is never on twice at one service; a learner never fills a place.
> 5. Nothing on today's screens shows a lineup as "Kept apart" or "Serving together".
> 6. Rule size, steps, reads and writes are within limits.
>
> **Safe:** write `claude/teams-read-fable.md`, then merge once every check is green and the branch has the latest `main`. The merge publishes the rules: confirm it printed "released rules". **Not safe:** write exactly what to change, plus a fix prompt for Opus (effort high), and stop. Tell the owner: *Safe / Needs a small fix / Needs attention*, with one line per check.

---

### T4 – screens, part A: teams inside a department, setting one up, Me and Serve

Step T4 (teams-screens-a): show teams inside their department, let the office and a department's leaders set one up, and show a volunteer who they serve with. Run at **Claude Sonnet 5.5, effort high** (new cards and one window on the busiest page of the app, in long languages).

> Say which model and effort you are running at. Read "Ground rules for every step" in `claude/rostering-easier-prompts.md`, the words in `claude/departments-rename-prompts.md`, sections 5 and 6 of `docs/architecture/handover/teams-design.md`, and `docs/architecture/handover/teams-screens-sonnet.md`. Work on branch `teams-screens-a`, from the latest `main`, after T3 has merged T2. Never alongside another step that edits `js/mod-rosters.js`.
>
> **The word.** A **team** is a group of people who serve together within a department. A department is never called a team. In code it is a lineup; on screens only ever **team**.
>
> **Build (design section 5.1 to 5.4):**
> - **Rosters → Departments:** a **Teams** strip inside each department's panel, one calm card per team: its name, its services as chips in each service's colour, its rhythm, its people as name chips with their position, **Team leader** where there is one, and an amber line when `RosterCore.lineupIssues` says something needs a look. **New team** at the end of the strip, only for `Hub.can('rosters.lineups', departmentId)`. The same strip at the top of **My department**.
> - **The New team window:** one window, not a wizard. A name (suggested, so no typing is needed), the department's positions with the people who hold each as chips to tap, the services as chips, **How often** (Weekly · Every 2 weeks · Monthly · Quarterly; Every 2 weeks chosen), **If someone is away** (Find a stand-in · Serve one short · The team stands down; Find a stand-in chosen), **Team leader** (one of the people chosen, or nobody). One main button: **Create team**. Say what happens next: "{team} will be offered first when the roster is filled. Nobody is told until a roster is published." The owner's example must take **6 taps and no typing** (section 5.7).
> - **Changing a team:** tap its card; the same window, saving as you go, with no Save button. Under ☰: **Take a break** / **Serve again**, **Delete team** (asks first; says that scheduled positions already on the roster stay).
> - **Me → Serving:** a card per team: "You serve with {names} in {team}", your position, the services, the rhythm, the Team leader, the next date, and who to ask about changes. The scheduled-position lines say "with {team}".
> - **Serve:** one line on a department's card when it has teams (from the department's `lineupNames`).
> - **A person's page:** the teams they are in, with their position, where serving groups are listed today.
>
> **Only through the data layer:** `Store.saveLineup`, `Store.removeLineup`, `RosterCore.lineup…`, `Hub.can('rosters.lineups', id)`. Never work out who may do what in a screen. **Stop and report** if anything needs `js/store.js`, `js/access.js` or `firestore.rules`.
>
> **Tests:** the tests in section 10 marked V (screens) for this part, in `tests/app/rostering.js` and `tests/app/roles.js`. Check every new screen at 390px in English, isiXhosa and Sesotho.
>
> **Finish.** This is a new feature: raise the middle version number, run `node tools/stamp-files.js`, and do what `CLAUDE.md` asks when the middle number goes up (What's new with `NEWS_FOR`, a Did you know? tip, `reviewed-for` in the brochures and the setup tool once you have read them, the slides' last slide). The new wording in the brochures, the setup tool and the website is T7's. Write the five main languages; list every new English line in `docs/architecture/handover/teams-words.md`. Help pages are T7: add only the one answer **"What is a team?"** so Help is never silent about something on the screen. Open the pull request and merge it when every check is green and the branch has the latest `main`. Save `claude/teams-screens-a-status.md` to the project. Tell the owner in plain English what people will see.

---

### T5 – screens, part B: a team on a date, the leader's page, the printed roster

Step T5 (teams-screens-b): put a whole team on a date in one tap, show teams on the roster, the leader's page and the printed roster, and say "with {team}" in messages and reminders. Run at **Claude Sonnet 5.5, effort high** (the roster grid and the moment a draft is filled: it must be exact).

> Say which model and effort you are running at. Read "Ground rules for every step" in `claude/rostering-easier-prompts.md`, sections 3.8, 5.5 to 5.7 and 9 of `docs/architecture/handover/teams-design.md`, and `docs/architecture/handover/teams-screens-sonnet.md`. Work on branch `teams-screens-b`, from the latest `main`, after T4 is merged.
>
> **Build:**
> - **The roster (the grid) and My department:** in a department's block, for each service date, the department's teams as small chips; the team that is due next carries a quiet mark. **One tap** puts the whole team on that date (`Store.putLineupOn`), with a toast that says who could not be placed and why, and **Undo**. A team that is on shows as on; tapping it offers **Take {team} off**. Tapping another team offers **Put {team B} on instead of {team A}** (2 taps).
> - **Suggest (auto-fill):** unchanged to use. Each suggestion from a team says "Team: {name}"; a stand-in says "Standing in with {team} for {name}"; a team that stood down, or serves one short, gets one plain line in the summary.
> - **Draft, Ready, Published:** exactly as for a single person. In a draft month nobody is told. In a published month the change waits under **Send updates**, as today.
> - **The check before publishing:** `RosterCore.check` lines about a team whose member is missing.
> - **Who's serving with you** (Me, the crews card): a team's name above its people.
> - **The printed roster and the PDF** (`js/roster-pdf.js`): a slim **Team** row at the top of a department's block, with the team's name under each date it serves. Words, not colour, so a black-and-white printer keeps it. No row when the department has no team on the dates printed.
> - **Messages and reminders inside the app:** the lines the app draws for a scheduled position add "with {team}" (the publish message, the nudge, the reminders, the day-before note, the note that someone can't serve). The robot's emails and SMS were done in T2: use the same words, and don't edit `robot/roster-reminders.js`.
>
> **Only through the data layer.** **Stop and report** if anything needs `js/store.js`, `js/access.js` or `firestore.rules`.
>
> **Tests:** the tests in section 10 marked V for this part, and P (print) in `tests/roster-pdf.test.js`. Check at 390px in English, isiXhosa and Sesotho. Count the taps against section 5.7 and say where a count differs.
>
> **Finish.** Raise the last version number (the feature's number went up in T4), run `node tools/stamp-files.js`, add a What's new line for people who make rosters. Add the new English lines to `docs/architecture/handover/teams-words.md`. **Open the pull request and do not merge:** T6 comes next on the same branch. Save `claude/teams-screens-b-status.md` to the project.

---

### T6 – the words

Step T6 (teams-words): check every new line about teams in the five main languages, and finish the paperwork. Run at **Claude Haiku 5.5, effort medium** (a mechanical job from a list, checked by a test).

> Say which model and effort you are running at. Check out the branch `teams-screens-b`. Read `docs/architecture/handover/teams-words.md` and the "Languages" ground rule in `claude/rostering-easier-prompts.md`.
>
> 1. For each English line in the list: check it is in the right `js/i18n/<area>.js` with Afrikaans, isiZulu and isiXhosa, and in `js/lang/st.js` (Sesotho). Never read a whole language file: find a neighbouring line with grep. Add any that is missing beside its neighbours.
> 2. One word for **team** in each language, the same on every line: the word that language already uses for a team of people. "Tell the prayer team" in `js/i18n/visits.js` shows it (Afrikaans span, isiZulu iqembu, isiXhosa iqela); for Sesotho, use the word on that same line in `js/lang/st.js`. A department keeps its own word (departement / umnyango / isebe / lefapha). Never copy an English word in.
> 3. Mark every isiZulu, isiXhosa and Sesotho line you add or change as **needs a fluent speaker**, and list them in `docs/architecture/handover/teams-fluent-review.md`.
> 4. The other 21 files in `js/lang/`: **add nothing**. Change a line only where the list says an English key that file already holds was reworded.
> 5. Move the `docs/ROADMAP.md` line "Rotating teams" to `docs/CHANGELOG.md`.
> 6. Run `node tests/i18n.test.js`, `node tests/versions.test.js` and the quick tests, then `node tools/stamp-files.js`. Push to the same branch.
>
> When every check is green and the branch has the latest `main`, merge the pull request. Save `claude/teams-words-status.md` to the project: how many lines were checked, added and changed, and how many need a fluent speaker.

---

### T7 – help, the setup tool and the selling points

Step T7 (teams-help): help answers for teams, checked against the screens, plus the setup tool, the website, the brochures and the slides. Run at **Claude Sonnet 5.5, effort medium** (words only, checked against what is built).

> Say which model and effort you are running at. Read "Ground rules for every step" in `claude/rostering-easier-prompts.md` and sections 5, 6 and 9 of `docs/architecture/handover/teams-design.md`. Work on branch `teams-help`, from the latest `main`, after T6 is merged.
>
> **Help** (`docs/help/rosters.md`, `serve.md`, `me.md`; `Help.PAGES` and `docs/help/README.md` if a page is new). Open each screen in the demo first and use its exact words in **bold**. Never describe anything that isn't built. Answer, each in this order (what it means, what happens next, who can see it, how to change it, who is told):
> - **What is a team?** (and how it differs from a department, and from Serving together)
> - **How do I set up a team?**
> - **How do I put a team on a Sunday?** and **How do two teams take turns?**
> - **What happens when someone in a team is away?**
> - **Can a person be in two teams?**
> - **I serve in a team. What do I see?**
> - **How do I join a team?**
> - Update **What is a department?** and the Serving together answers, so the three are never confused.
>
> **Also:** the setup tool (`site/setup-kit.js`: a `GROW` item with `since`, and take teams off `COMING` if it is there), the website (`site/index.html`), the three brochures (one short sentence each where rostering is a selling point; **the "Sundays that run smoothly" panel is full**, so run the Browser B parts before pushing), the slides (`docs/presentation/build.js`, then rebuild the .pptx), a Did you know? tip, and a short note in `docs/ROSTERING-PLAN.md` pointing to the design. Help goes into English, and into the other four languages only where the help is translated today.
>
> Run `node tests/help.test.js`, `node tests/setup-kit.test.js`, `node tests/versions.test.js` and the quick tests. Open the pull request and merge it when every check is green and the branch has the latest `main`. Save `claude/teams-help-status.md` to the project. Tell the owner what changed.

---

## 13. The owner's answers that differ, and position clashes (the Architect, 17 Dec 2026)

Checked against `main` at 0.158.0 (`c66038b`). Rule bytes are measured with `tools/rules-size.mjs` on sketches of the changed
lines; nothing was compiled or run. "Reads" is on the free plan (50,000 a day).

| | Rule bytes | Reads | Screens | Advice |
|---|---|---|---|---|
| **Q2** Ask to form or join a team | about 480, and about 86 for tapping names | 1 at each start, only for a team's own leader | One button, one small window, one line on three cards | **As chosen** |
| **Q8** Certain Sundays | about 90 | None | Five chips in the New team window | **As chosen** |
| **Q11** The rota carries on | None | None | None | **As chosen** |
| **Position clashes** | – | – | – | **Replaced** by `roster-conflicts-design.md` (conflicts; about 170 to 260 bytes; steps T8a to T8e) |

### 13.1 Q2: a volunteer may ask to form or join a team

**What you chose:** a volunteer may ask, and the team's leader and the Administrator get the message.
**What I had advised:** no button yet, because a request built the old way costs 400 to 600 bytes for its own rules, and another
400 or so for a new kind of message.

**What it costs built on "One shape for notes" (`one-shape-notes-design.md`, section 2.4): about 480 bytes, and nothing in
Messages.** A request is a record that the right people read; their phones work the note out.

| | |
|---|---|
| **Who may ask** | Someone who already serves in that department. Someone new joins the department first, the usual way, so the owner's rule of 8 Dec 2026 holds: nobody is put in a team who has not offered |
| **Where** | Serve, on the department's card: **Ask to join a team** (section 5.4) |
| **What is saved** | One `serveOffers` record: `kind: 'team'`, the person, their position, the department, `lineupId` (the team; `''` for a new team), `leadId` (that team's leader, if it has one), a note of at most 300 characters, `status: 'waiting'` |
| **Who sees it** | The asker. The church office, which includes every Administrator. The department's leaders. The Rector, who reads every offer. And, new, the team's own leader |
| **How they hear** | In Messages, as a note each phone works out from the request: "Naledi D. asks to join Band A". It opens the team's card. Also on the team's card itself |
| **Who answers** | Whoever may set up teams in that department (Q1): the church office, or the department's leaders where they roster it. **Add to the team** puts the person in their position in the team and removes the request, in one save. **Not now** keeps the request with a short reply, and the asker is told with the answer-to-an-offer message that exists today |
| **The team's own leader** | Reads it and is told. Cannot answer: Q6 gave a team's leader no rights in the first build. The card says who to talk to |
| **Asking to form a new team** | The same window with **A new team** chosen. **The people are tapped, not typed** (the owner, 17 Dec): chips of the names on the department's published roster, saved as `withIds` (at most 11; about 86 bytes). A volunteer does not see the department's list, only who is on the published roster, as today. Section 5.4 |
| **Withdrawing** | The asker, on Me → Serving, as for any offer today |
| **Left behind?** | A request is removed when it is answered with Add, when the asker withdraws and when the team is deleted. T2 checks that a person's offers are removed when their information is deleted, and adds it if not |

**Reads.** Nothing for the asker, the office or a department's leaders: they already ask for these records. A team's own leader who
is not one of those asks one more question at each start. For 30 teams and three openings a day that is about 90 reads, under
0.2% of the day's allowance. A phone asks only when its person is named leader of a team, which it knows from the teams it
already holds.

**Three things to know.**
- The rules check that the department is the position's own. They do not check that the asker holds that position: the screen
  offers the button only where they do, and nobody enters a team without the office or a leader adding them, where the list of
  who serves in the department is checked (section 6.1).
- A request keeps the leader it named when it was made. If the team gets a new leader while a request waits, the new leader does
  not see that one. The office and the department's leaders still do.
- Once phone notifications are built, a note worked out on a phone does not make it buzz. If that matters for these requests, a
  stored note can be added then, for about 400 bytes.

**A smaller version, if room is short:** leave the team's leader out (they hear from the department's leader). About 40 bytes
instead of 480. I do not advise it: you asked that the team's leader hears, and 480 bytes fits.

### 13.2 Q8: "1st and 3rd Sunday" as well as "how often"

**What you chose:** both. **What I had advised:** "how often" only, the rest later.

| | |
|---|---|
| **How it is kept** | `weeks: '13'` on the team (section 2.1). One digit for each Sunday of the month, 1 to 5 |
| **What "Sunday" means** | The service's own weekday. For a Wednesday service, the 1st and 3rd Wednesday |
| **What the roster does** | A team with certain Sundays is due on exactly those dates, and is tried before the teams that take turns (section 3.4). The other Sundays go to the teams that go by "how often", or are filled one person at a time |
| **A fifth Sunday** | Nobody's, unless a team ticks the 5th. Filled one person at a time |
| **A cancelled Sunday** | The team misses it. Nothing to work out |
| **By hand** | Unchanged: a person may still put any team on any date |
| **Warnings** | The amber line of Q9 also counts certain Sundays: two Sundays a month is more than "monthly" |
| **Screen** | One more chip under **How often?**, **Certain Sundays**, which shows five chips. The owner's own example (every second week) is still 6 taps; "1st and 3rd" is 3 more |
| **Rule bytes** | About 90, as short text. A list would be about 320 |
| **Reads** | None |

**Advice: as chosen.** It is cheap, and the church already thinks this way (communion on the 1st Sunday at 10am and the 2nd at
8am and 5pm).

### 13.3 Q11: after a cancelled Sunday, the rota carries on

**What you chose:** the next team in the rota serves. **What I had advised:** the team that missed out serves next.

It needs no rule, no read and no screen. It changes one thing in the roster engine (section 3.4):

- **A cancelled regular service counts as the turn of the team that was due.** If the roster had been made, the team's scheduled
  positions at that service are the turn. If it had not, the engine works out which team was due on that date, in date order,
  from the services and scheduled positions the phone already holds. Nothing is written down for it.
- So: Band A, Band B, *(Band A's Sunday cancelled)*, Band B, Band A.
- A team with certain Sundays simply misses a cancelled one.

I had written on 15 Dec that this choice "would need the pattern in Q8". It does not: the engine can replay the missed turn.

**A team that stands down: the calendar rules there too (the owner, 17 Dec 2026: "Band B again").** When half of Band A is
away, Band B steps in, and Band B then serves its own Sunday as well: two Sundays running. Section 3.4 has the rule in one line:
whose turn it is never depends on who actually served. Roster makers get an amber line on the second Sunday, with the swap
button beside it.

**Advice: as chosen.**

### 13.4 Position clashes: replaced

The owner's answers of 17 Dec 2026 changed this from a warning into rules that Suggest obeys: every position can be doubled up
unless a conflict is set; Suggest never breaks a conflict for a volunteer; employed staff and volunteers listed as happy to
cover only as a last resort; one service a day for volunteers unless they say yes to more. It is too large for a row here.
**The design is `roster-conflicts-design.md`.** What this section said before (warn only; Everyone, Staff only, Congregation
only) no longer holds.

### 13.5 May Teams be built before "One shape for notes"?

**After its first step, before its last.**

- Today `main` is 680 bytes under the stop sign. Teams needs about 3,400. So T2 waits for step N1 (which changes nothing for
  anyone and frees about 3,000).
- Step N2a (the app works notes out; no rule change) goes before T2 as well, because both edit `js/store.js` and because T2's
  "asks to join" note is one more note worked out on the phone. If N2a is not built when T2 starts, the request still shows on the
  cards, and the note in Messages follows with N2a.
- Step N2b (the rules for the notes no longer stored are removed) comes after T2 and T3. It waits a week for phones to update
  anyway.

The order: **N1 → N1r → N2a → T2 → T3 → N2b → N2br**, then T4 to T7 beside the rest of the rules queue, then **T8a to T8e**
(conflicts) once T6 is merged.

### 13.6 The owner's further answers (17 Dec 2026, later the same day)

| | What changed | Where |
|---|---|---|
| **A team stands down** | The calendar rules: the team that stood in serves again on its own Sunday. An amber line tells roster makers | 3.1, 3.4, 13.3; tests 64, 74, 75, 78 |
| **Asking for a new team** | Tap names instead of typing them (`withIds`, about 86 bytes) | 5.4, 7.1, 7.3, 13.1; tests 76, 77 |
| **Position clashes** | Now conflicts, with their own design and steps T8a to T8e | 13.4; `roster-conflicts-design.md` |

---

## 14. What the build prompts now need (for `claude/teams-build-prompts.md`)

Paste this under "The order" in the project document. The prompts there stay as written; each step also does what is listed here.

### For every step

- **Needs first:** step N1 of "One shape for notes" (`one-shape-notes-1`) merged. T2 also after `one-shape-notes-2a`.
- **The rule size line in T2 changes:** the design now measures about 246,700 with teams, from 243,300. **Stop and tell the owner
  if the estimate would pass 247,000** (it said 250,000). Allowance: 3,500 bytes.
- Read sections 13 and 14 of `docs/architecture/handover/teams-design.md` as well as the sections each prompt names.

### The owner's decisions (this replaces "[Claude fills these in …]" in T2)

- Q1: the church office everywhere; a department's leaders too, for their own department, only with people already serving in it.
- Q2: a volunteer may ask to join a team or to form one. The team's leader and the church office are told. Asking for a new
  team: the people are tapped as chips and saved as `withIds`. Sections 5.4 and 13.1.
- Q3: each team chooses: find a stand-in, serve one short, or stand down. Half or more away: it stands down.
- Q4: a person may be in more than one team; amber when it adds up to more than they chose.
- Q5: one or several services.
- Q6: a team may have its own leader, with no extra rights. They read requests to join their team; they do not answer them.
- Q7: its own name; the app suggests "{Department} team A".
- Q8: "how often", or certain Sundays of the month (`weeks`). Section 13.2.
- Q9: the team's rhythm for the team's dates; the person's own choice for the rest; amber when a team asks more than someone chose.
- Q10: team members see each other's names on Me even where "Who's serving with you" is off.
- Q11: after a cancelled Sunday the rota carries on. The same when a team stands down: it has used its turn, and the team that
  stood in serves again on its own Sunday. Whose turn it is never depends on who actually served. Sections 3.4 and 13.3.

### T2 (teams-data) also builds

1. **`js/roster.js`**, tests first: `lineupWeek(date)`; `lineupDue` puts the teams whose `weeks` names the date first, and never
   places such a team on another date by itself; `lineupLast` gives a team's last **turn**: a regular service is the turn of the
   team that was due on it, whether it served, stood down, was swapped by hand or the service was cancelled (worked out in date
   order, nothing written; the same answer wherever the phone's history starts); `lineupIssues` counts certain Sundays against a
   member's own choice, and flags a team on two Sundays running after standing in. Tests 8 (changed), 61 to 65, 74 and 75.
2. **`js/store.js`:** `askLineup(positionId, lineupId, note, withIds)` (the person's own request; `leadId` read from the team;
   `withIds` only for a new team, at most 11),
   `answerLineupAsk(offerId, 'add' | 'notnow', reply)` (`add`: the team saved with the person in their position, and the request
   removed, in one batch; only where `Hub.can('rosters.lineups', departmentId)`), withdrawing through what exists; `plan()`: a
   person named leader of a team, who is not in the church office and does not lead its department, asks for
   `serveOffers` where `leadId` is them; a team's requests are removed when the team is deleted. Test 66.
3. **`js/notes.js`** (if step N2a has made it): the note "{name} asks to join {team}", worked out for the church office, the
   department's leaders and the team's leader from a waiting request. If it does not exist yet, leave a line in the handover.
4. **`firestore.rules`**, the copy and the tests: `weeks` in `okLineup`; `serveOffers` as sketched in section 7.1, `withIds`
   included (test 76). The read for
   `leadId` goes **before** `rector()` and uses `get('leadId', '')`, so an offer saved before the field existed is still read by
   everyone who reads it today. Tests 67 to 70.
5. **Prove and report, with the three in section 7.4:** the team leader's list question (`leadId` equal to their own id) passes in
   the emulator and in the Rules lab; `tools/rule-steps.mjs` for the fourth person on one sign-in asking to join a team.
6. **Demo data:** one waiting request to join Band B.

### T3 (teams-read) also checks, with its own requests

- `weeks`: `'13'` accepted; `'6'`, `'ab'` and six digits refused.
- A request for someone else, or naming a leader who is not that team's leader, is refused. The team's leader reads the request
  and cannot change or delete it. Another team's leader cannot read it. The Rector reads an offer that has no `leadId`.
- With made-up data: Band A's Sunday is cancelled, before and after the roster is made: Band B serves next both times. A team on
  the 1st and 3rd Sunday is never placed on the 2nd. Band A stands down: Band B serves that Sunday and the next, then Band A.
  A swap by hand does not move the calendar. The same answers with the history cut at another date.
- `withIds`: 11 accepted, 12 refused.

### T4 (teams-screens-a) also builds

- **The New team window:** the chip **Certain Sundays** and its five chips (section 5.2). The team's card says "1st and 3rd Sunday"
  where it says "Every 2 weeks" for the others.
- **Serve:** **Ask to join a team** and its window (section 5.4), only for `Hub.can` as the handover names it. For **A new
  team**: name chips from the published roster the phone holds, at most 11; the note box instead where there are none.
- **The New team window, opened from a request for a new team:** the people named are already in their positions. Test 77.
- **Me → Serving:** the asker's waiting line with **Withdraw**; a team leader's card shows who asks (section 5.3).
- **Rosters → Departments and My department:** on a team's card, "Naledi D. asks to join" with **Add to the team** and **Not now**
  (a short reply), shown as buttons only to whoever may set up teams there.
- Tests 71 to 73. Count the taps: asking is 3 (the button, a team, **Ask**).
- The What's new line and the Did you know? tip name asking to join.

### T5 (teams-screens-b)

- The quiet "due next" mark follows `lineupDue`, so a team with certain Sundays is marked on its Sundays.
- The summary after **Suggest** says, where it applies, "{team} serves the 1st and 3rd Sunday".
- Nothing extra for a cancelled Sunday: the engine has done it.
- The amber line on the second of two Sundays running ("Band B serves two Sundays running: it stood in for Band A on 5 Jan"),
  from `lineupIssues`, beside the swap that already exists. Test 78.

### T6 (teams-words)

- More lines to check. The words for "1st" to "5th Sunday" and "Certain Sundays" need a fluent speaker in isiZulu, isiXhosa and
  Sesotho: list them first in `teams-fluent-review.md`.

### T7 (teams-help)

- **How do I join a team?** now describes **Ask to join a team**, who sees the request and who answers.
- **How do two teams take turns?** adds certain Sundays, and what happens after a cancelled Sunday.
- A new answer: **What does "Certain Sundays" mean?**

### T8a to T8e (conflicts): replace T8

The step "T8 (position-clashes)" written here earlier is withdrawn. The five steps, their cards and their prompts are in
section 10 of `roster-conflicts-design.md`, and in the project document `claude/roster-conflicts-build-prompts.md`.

---

## What must not change

- Serving together: families, friends and keep apart, on screen, in the rules for their members, and in the engine.
- A department is `teams/{id}` in the code and a **department** on screens. Nothing here renames either.
- A roster with no teams: the same suggestions, the same warnings, the same reads and writes as today.
- Draft, Ready and Published; who sees a draft; what a department's leader may change; nobody told before publishing.
- **Yes**, **Yes to all**, **I can't make it**, the three choices when someone can't make it, and the cover chain's 3 people and 24 hours.
- Trainees never count toward the number a position needs.
- No contact details, and no reason for being away, to a department's leader or to a team's members.
- The words: schedule, request, scheduled position, the church office. Never "turn" on a screen.
- Asking to join a team changes nothing by itself: only the church office or the department's leaders put a person in a team.
- Conflicts between positions are not part of Teams: `roster-conflicts-design.md`. Until that is built, the roster flags two
  jobs at one service exactly as it does today.
