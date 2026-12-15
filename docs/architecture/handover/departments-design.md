# Departments, positions and teams – the read and the design

**Written by the Architect (Fable), 15 Dec 2026. A design only: nothing is built and no code, rule or test was changed.**
Checked against `main` at 0.152.5 (`js/serving.js`, `js/mod-rosters.js`, `js/roster.js`, `js/store.js`, `js/access.js`,
`firestore.rules`, `js/mod-import.js`, `js/elvanto-import.js`, `js/sample.js`, `site/setup-kit.js`, `js/i18n/`, `docs/help/`).
The request and the step prompts are in the project document `claude/departments-rename-prompts.md`.

## The words (the owner's, 15 Dec 2026)

| Word | Means | Example |
|---|---|---|
| **Service** | A regular Sunday service | 8am, 10am, 5pm |
| **Department** | A part of the church's serving life that has positions | Welcome, Service Leading, Music |
| **Position** | One job in a department | Greeter, Sound Desk, Piano |
| **Team** | A group of people who serve together within a department, on their own rhythm | A singer, a guitarist and a pianist who play together every second week |

Today the screens say "team" where they mean **department**. The code already thinks of them as departments
(`Serving.DEPARTMENTS`, ids like `dept-music`, and four audit lines that say "department"), so this is a change of
words on screens, not of how the app is built.

## The short version

1. **A rename is safe and small.** Departments and positions each have their own fixed id. Everything else points at
   the id, never at the name. Renaming changes one box on one record. No migration is needed.
2. **No security-rule change and no change to `js/store.js` is needed.** The roster team may already change a
   department's or a position's name; only the screen is missing. So step D4 (Opus) can be dropped and D5 can do the
   whole rename (see section 5.6).
3. **One real trap, which the rename step must close.** The starter set ("Set up the church's departments") and the
   Elvanto import find departments and positions **by name**. After Piano is renamed to Piano/Keyboard, the starter set
   thinks Piano is missing and offers to add it again, **with the same id**, which would put the old name back and wipe
   that position's number needed, tooltip and joining choice. For a renamed department it would also remove its leaders.
   The Elvanto import does this by itself, without asking. Section 5.2 has the fix.
4. **"Piano/Keyboard" works.** A slash breaks nothing. A comma in a position name is the one character to avoid (section 4).
5. **The word "team" is on about 150 lines of rostering wording** in each of the five main languages: 119 mean
   department, 12 say "team leader", 12 say "the roster team", and 7 are "the whole team" or a warm "Welcome to the team"
   (section 2).
6. **The new "team"** (a band that serves together) is not built. Today's "Serving together" only keeps people at the
   same service. Building real teams is a medium-to-large piece of work and should wait for "how often at each
   service" (section 7).

---

## 1. How a department and a position are stored today

**Stable ids. The name is not the key.**

| Record | Where | Id | The name | Other boxes |
|---|---|---|---|---|
| Department | `teams/{id}` | Starter set: fixed (`dept-music`, `dept-hospitality`…). Demo and a new church's first setup: `welcome`, `worship`, `tech`, `kids`, `hosp`. Made by hand: random (`te…`). | `name` | `order`, `leaderIds`, `rosteredBy`, `onDecline` |
| Position | `positions/{id}` | Starter set: fixed (`pos-piano`…). By hand: random (`po…`). | `name` | `teamId`, `needed`, `neededBy`, `times`, `tooltip`, `signup`, `requirements`, `communion` |

Every other record names a department or position **by id**:

| Record | Holds | Would a rename leave it pointing at nothing? |
|---|---|---|
| `positions` | `teamId` | No |
| `skills` (who can do what) | `positionId` | No |
| `serveOffers` (requests to join, change, stop) | `positionId`, `teamId` | No |
| `teamPools/{teamId}` (a leader's list) | the id, and people's `positionId`s; no department or position names | No |
| `rosterConfig/leaders` | a line per department id | No |
| `rosterPeriods/{month}` | `teams: { id: state }`, `lastTeam` | No |
| `assignments` (scheduled positions) | `positionId`, `teamId`, `serviceId` | No |
| `serveSwaps` (asking someone to take a place) | `positionId`, and a copy of the scheduled position (ids only) | No |
| `crews/{service}` (who else is serving) | short names and `p: positionId` | No |
| `awayAsks` | `teamId` | No |
| `remindPrefs` (an SMS agreement recorded by a leader) | `smsTeam`, `smsPos` (ids) | No |
| Reminders robot (`robot/roster-reminders.js`) | looks the names up when it sends | No: the next email or SMS uses the new name |
| `messages` | roster messages keep ids (`turns`) and are drawn fresh when opened; a few keep a sentence written at the time ("… can't serve: Piano · 12 Jan") | No. The written sentence keeps the old name, which is right |
| `audit` | English sentences with the name at the time | No. History; stays as written |
| `history` (Version history and Undo) | a copy of the record before and after | No. This is what lets a rename be undone |
| Demo data (`js/sample.js`) | its own ids | No |
| Printing and the PDF (`js/roster-pdf.js`) | names read at the moment of printing | No. A PDF already downloaded keeps the old name |

**Four places work from the name, not the id.** These are the ones a rename can upset:

| Where | What it does with the name | What a rename does today |
|---|---|---|
| `Serving.missing()` (`js/serving.js` 223–238), used by **Add them** on Rosters → Teams (`mod-rosters.js` 1867–1876) and, without asking, by the Elvanto import (`mod-import.js` 314–320) | Decides which starter departments and positions are "missing", by name | **The trap.** It offers the starter record again under the same id. Saving replaces the whole record (`Store.put` writes the full record). Tested: after Piano → Piano/Keyboard it returns `pos-piano` "Piano" to add; after Music → Worship it returns `dept-music` "Music" |
| `Serving.findPosition()` (`serving.js` 240–243), used by the Elvanto import (`mod-import.js` 40) | Matches Elvanto's position names to ours | Elvanto's "Piano" no longer finds Piano/Keyboard, so that person's volunteering is reported as an unknown position |
| `Serving.isCommunion()` (`serving.js` 152) | A position with no communion tick is communion-only when its **name** contains "communion", "eucharist", "chalice"… | Renaming "Communion Helpers" to "Table Helpers" would quietly make it an every-week position (and the other way round). The starter communion positions carry a real tick and are safe |
| `Serving.teamRank()` (`serving.js` 294–299) | Until a church drags its departments into order, they follow a list of usual names | A renamed department could jump to the end of the roster |

Also by name, but harmless: **Join with another department** joins positions with the same name (`Serving.mergeTeam`),
which is what one would expect after a rename.

---

## 2. Where "team" means department

### 2.1 Words on screens (`js/i18n/*.js`: English, Afrikaans, isiZulu, isiXhosa)

Counted by loading each words file and looking at the English text. 179 lines contain "team". One is a false hit
("steamed milk"). 28 belong to other parts of the app and mean something else. **150 are about serving and rosters.**

| File | Lines with "team" | Means department | "Team leader" | "The roster team" | "The whole team", "Welcome to the team", the band | Other meaning (leave alone) |
|---|---|---|---|---|---|---|
| `rosters.js` | 84 | 68 | 7 | 5 | 4 | – |
| `tips.js` (What's new, Did you know?) | 30 | 23 | 1 | 2 | 1 | 3 |
| `common.js` | 11 | 8 | 1 | – | – | 2 |
| `settings.js` | 9 | 5 | 1 | 2 | 1 | – |
| `messages.js` | 7 | 2 | – | 2 | 1 | 2 |
| `me.js` | 5 | 3 | 1 | 1 | – | – |
| `profile.js` | 4 | 3 | 1 | – | – | – |
| `people.js` | 3 | 3 | – | – | – | – |
| `edit.js` | 2 | 2 | – | – | – | – |
| `history.js` | 1 | 1 | – | – | – | – |
| `search.js` | 1 | 1 | – | – | – | – |
| `visits.js` | 15 | – | – | – | – | 15 |
| `import.js` | 3 | – | – | – | – | 3 |
| `leave.js` | 2 | – | – | – | – | 2 |
| `life.js` | 1 | – | – | – | – | 1 |
| `support.js` | 1 | – | – | – | – | 1 (false hit) |
| **Total** | **179** | **119** | **12** | **12** | **7** | **29** |

Notes for the model doing the words:

- **`tips.js` is mostly history.** Old What's new lines describe how things were on their day. Change only the lines
  that still tell people how to use the app today (the Did you know? tips), as the turn-wording step did.
- **Ten lines look unused** (the text is in the words file but no screen asks for it): "Not on any team yet.",
  "You're not on a serving team yet. Choose below where you'd like to help.", "You're already on every team. Thank
  you!", "Would you like to ask someone to take your place? They're on the same team and free that day.", "No – just
  let the roster team know", "The roster team is told, and sees who you asked.", "Rearrange teams", "Use the arrows to
  put the teams in the order you'd like…", "Move {team} up", "Move {team} down". Check each; delete the dead ones
  instead of translating them.
- **Already "department"** on screens: 20 lines (`rosters.js` 9, `profile.js` 4, `common.js` 3, `import.js` 2,
  `tips.js` 2), for example "Set up the church's departments." and "No departments yet. Add them under Teams." So the
  app says both today, sometimes in one sentence.
- **The page.** `#/rosters/teams` is the tab **Teams** (`mod-rosters.js` 624, 1477). It is linked from Home's Church
  health card (`js/health.js` 130–131), the To do list (1846), "Manage teams" (1248) and the help pages. Keep the old
  address working and show the page as **Departments**. Whether the address itself changes is the model's choice; if
  it does, the old one must still open the page.

### 2.2 Other languages (`js/lang/*.js`)

| File | Lines with "team" |
|---|---|
| `st.js` (Sesotho, kept up to date) | about 138 by a simple count; the same keys as above |
| `en-US.js` | 39 |
| 16 files (am, de, es, fr, it, nl, nr, nso, pl, pt, sn, ss, sw, tn, ts, ve, yo) | 37 each |
| `ja.js`, `zh-Hans.js`, `zh-Hant.js` | 13 each |

Only Sesotho is kept in step today. The other 21 are translated in one go before a release (`CLAUDE.md`), so **D3
should change only the keys those files already hold** (about 37 each), not add new ones.

### 2.3 Help, setup tool, website, brochures, slides

Times the word appears (in brackets: how many of those are "team leader", "roster team", "whole team" and similar).

| File | "team" | Comment |
|---|---|---|
| `docs/help/rosters.md` | 106 (25) | The big one. Line 256 says "Teams can't be renamed yet." |
| `docs/help/me.md` | 22 (9) | |
| `docs/help/serve.md` | 16 (2) | |
| `docs/help/messages.md` | 10 (5) | |
| `docs/help/README.md`, `settings.md`, `people.md`, `getting-started.md`, `undo.md` | 4, 3, 2, 1, 1 | |
| `docs/help/leave.md`, `pastoral-care.md`, `midweek-groups.md` | 7, 6, 1 | Other meanings: leave alone |
| `site/setup-kit.js` | 36 (9) | Names buttons: must match the screens |
| `brochure.html` | 9 (3) | Keep each panel within its A4 third |
| `docs/presentation/build.js` | 16 (5) | Rebuild the .pptx |
| `site/index.html` (website) | 4 (1) | |
| `docs/ROSTERING-PLAN.md` | 128 (46) | A working plan; add a note at the top giving the new words, and change the lines that quote the screen |
| `docs/ROADMAP.md` | 42 (16) | Lines 150–152 mention renaming; tick 152 when built |

### 2.4 Lines that are not translated

- **Audit log** (English, read by Administrators): about 12 sentences say "team" ("Created team …", "Team {name}: 2
  leader(s)…", "Added to a team", "Removed from a team", "Asked the whole team…", "Told the roster team…"), and 4
  already say "department". Recommendation: **new** lines say department; lines already in the log stay as written.
  This is words only; nothing stored changes shape.
- **`js/access.js`** `TEAM_PERMS`: descriptions such as "Leads this team". Words only.
- **Tests**: 239 lines in `tests/app/*.js` mention team, most of them code names. 18 quote the tab "Teams".

### 2.5 Where "team" already means a group of people (keep)

- **Church Words** (`js/wording.js` 29): "Worship team" – "The team that leads music in services". This is the owner's
  new meaning already. Keep.
- **Pastoral care** (`visits.js`, 15 lines): "the pastoral care team", "the prayer team", the **Team** tab. Keep.
- **Leave** (5 lines): "Team balances". The staff. Keep.
- **Messages**: the examples "Worship team leaders or the Alpha team". Keep.
- **Microsoft Teams** in Midweek Groups. Keep.

Code names stay as they are everywhere: `teams`, `teamId`, `teamPools`, `leaderIds`, `rosters:newteam`, CSS classes.

---

## 3. Words that need the owner's answer

| Today | Where | Proposed | Decision |
|---|---|---|---|
| **Teams** (the tab) | Rosters | **Departments** | – (asked for) |
| **New team**, "Name of the new team (e.g. Prayer)" | Rosters → Teams | **New department**, "Name of the new department (e.g. Prayer)" | – |
| **Delete team**, **Join with another team…** | ⋯ on a department | **Delete department**, **Join with another department…** | – |
| "Show the teams for" 8am · 10am · 5pm | Rosters → Teams | "Show the departments for" | – |
| **Team leader**, **Team leaders** (12 lines) | Rosters, Me, Serve, messages, reminders | **Department leader**, **Department leaders** | **D1** |
| **Who rosters this team?** Office · Team leaders | Rosters → Teams | **Who rosters this department?** Office · **Department leaders** | D1 |
| **My team**, **My teams**, **Your teams** | A leader's page | **My department**, **My departments** | D1 |
| **Mark my team ready**, "Your team is marked ready" | A leader's page | **Mark my department ready**, "Your department is marked ready" | D1 |
| "You're not on a serving team yet." "offer to join a team" | Me, Serve, Home | "You're not serving in a department yet." "offer to serve in a department" | – |
| **the roster team** (12 lines), e.g. "Only the roster team can publish a roster." | Rosters, Me, Messages, Settings → Access | **the church office**, e.g. "Only the church office can publish a roster." Volunteers already see "church office" (decided 10 Dec 2026); this makes coordinators' screens say the same | **D6** |
| **Ask the whole team**, "They've asked the whole team to take their place." (4 lines and a tip) | I can't make it | **Ask everyone in this position**. It asks the people who can do that position at that service, not the whole department (`RosterCore.coverFor`) | **D7** |
| **Welcome to the team**, "You stay on the team", "They go onto the team at once" | The welcome message; Serve; Me | Keep as ordinary, warm English, **or** "Welcome to {department}" | **D7** |
| **Serving together** – "same team" | Not on a screen today (section 7) | "same department", when it is built | **D2** |
| "Worship team" in Church Words | Settings → Terminology | Keep. It is a team in the new sense | – |
| **Children's ministry** | An access role (`kids`), nothing to do with a department's name | Keep | – |
| Audit lines | Privacy → audit log | New lines say department | – (recommended) |

---

## 4. Names with a slash or other odd characters

**Can "Piano/Keyboard" be a name today?** Yes, when adding a new position (the **New position** box takes any 60
characters) or a new department (the browser's own box, no limit). What is missing is changing a name afterwards.

**Is the name ever part of a database path or a record id?** No. Ids are fixed starter ids or random; links carry the
id (`#/rosters/services/<id>`, `#/rosters/team/<id>`); the downloaded PDF's file name is built from dates only
(`mod-rosters.js` 1199); every name I followed onto a screen passes through `esc()`. A slash breaks nothing.

What odd characters do affect:

| Character | Effect | What to do |
|---|---|---|
| `/` | None. "Piano/Keyboard" and "Piano Keyboard" count as different names | Allow |
| `,` in a **position** name | Elvanto's "Department Positions" column is split at commas (`elvanto-import.js` 64), so such a position can never be matched by the import | Refuse in the Rename and New position windows: "Use / or & instead of a comma." |
| `-`, `–`, `'`, `’`, capitals, extra spaces | Ignored when names are compared (`norm`, `serving.js` 215): "Tea-Duty" equals "Tea Duty" | Use the same comparison for the "already used" check |
| `&`, `<`, `>` | Shown correctly ("Welcoming & Service Assistant" exists today) | Allow |
| Letters outside Western European writing | Shown on screen and in the printed roster; drawn as "?" in the downloaded PDF (an existing limit, `roster-pdf.js` 13) | Nothing new |
| A name containing "communion", "eucharist", "chalice"… | Turns a position with no tick into a communion-only one (section 1) | The rename fixes the tick first (section 5.2) |
| Length | Position box: 60. Department: none. The rules don't check | Rename and New department: 60 |

---

## 5. The rename design

### 5.1 What changes in the data

**One box on one record.** Keep the id; change `name`. Add one small list, `aka` (the names it had before, at most 5),
so the places that work from names still recognise it. The security rules already allow extra boxes on these records.

```
positions/pos-piano   { name: "Piano/Keyboard", aka: ["Piano"], … everything else untouched }
teams/dept-music      { name: "Worship",        aka: ["Music"], … leaders, order, choices untouched }
```

### 5.2 Closing the trap (pure rules in `js/serving.js`, with tests in `tests/serving.test.js`)

1. **`Serving.missing()`**: a starter department or position counts as present when a record has **its id**, or its
   name, or its name in `aka`. It never returns a record whose id already exists.
2. **`Serving.findPosition()`**: also matches a position's `aka`, so Elvanto's "Piano" still finds Piano/Keyboard.
3. **`Serving.teamRank()`**: when a department has no `order` of its own, look at `aka` as well as `name`, so it keeps
   its place on the roster.
4. **A new `Serving.rename(kind, record, newName, others)`**: gives back the record to save, or a plain reason it can't
   (empty; over 60; a comma in a position; the same as another department, or as another position in the same
   department, compared with `norm`; unchanged). For a position it first writes `communion: true/false` as it stands
   today, so the new name can't change it. It adds the old name to `aka` and drops the new name from `aka` (renaming
   back is clean).

All four are small, pure and testable. None touches `js/store.js` or the rules.

### 5.3 Reads and writes

For a made-up church with 40 departments, 300 positions and 500 volunteers:

| | Count |
|---|---|
| Writes for one rename | **3**: the record, its Version history entry, the audit line |
| Reads on the phone doing the rename | **0** (it already holds every department and position) |
| Reads on everyone else's phone | **1 each**, the next time each is online (everyone listens to departments and positions, `store.js` plan, line 2054). At most 500, once |
| Other records rewritten | **None** |
| Migration | **None** |

Renaming all 40 departments and 300 positions in one afternoon would be about 1,000 writes and, at worst, 170,000 reads
spread over the days people next open the app. One or two renames are nothing against the free plan's 50,000 reads a day.

### 5.4 What each thing shows afterwards

| Thing | After a rename |
|---|---|
| Draft and published rosters, Me → Serving, Serve, a leader's page | The new name at once |
| Printing and a new PDF | The new name |
| A PDF already downloaded or printed | The old name (it is a file) |
| Messages already sent | A sentence written at the time keeps the old name; the list of scheduled positions under a roster message is drawn fresh and shows the new one |
| Requests waiting (to join, change, stop; to take someone's place) | The new name; nothing is lost |
| Reminders by email and SMS | The next one sent uses the new name |
| Audit log | Old lines keep the old name; one new line: "Renamed the department Music to Worship" |
| Undo and Version history | Work as for any change to a department or position (both are already covered, `History.COVER`): **Undo** on the bar for 30 minutes, and the earlier version for 90 days |
| Elvanto import | Still matches the old name (through `aka`) |
| The starter set | No longer offers the old name again |
| Join with another department | Joins positions that now have the same name, as today |
| Home's Church health card | Unchanged (it counts positions by id) |

### 5.5 Two people at once, and offline

- **Two people renaming at once:** the last one saved wins, and both are in Version history. The same is true of every
  change on this page today (a save writes the whole record), so a rename made from a phone that has not yet received
  someone else's change to the same position (say its number needed) would put the old number back. This is an
  existing limit, rare, and visible in Version history. Fixing it means box-by-box saving in `js/store.js` (Opus); not
  needed for this step.
- **Offline:** changes to departments and positions are not on the list of things that may wait (`Offline.WAIT`), so
  the Rename button behaves like the page's other buttons when there is no signal. No change.
- **Running it twice:** renaming to the name it already has does nothing.

### 5.6 Changes to the plan in `claude/departments-rename-prompts.md`

- **Drop D4 (Opus).** Nothing in `firestore.rules`, `js/store.js` or `js/access.js` has to change. `Store.put` already
  saves the record, keeps the version and writes the audit line.
- **D5 becomes the whole rename**, Sonnet 5.5 at effort high: section 5.2 in `js/serving.js` with its tests, then the
  Rename window, help, What's new, the roadmap line. It must still **stop and report** if it finds it needs one of
  Opus's three files.
- **D2 may reword new audit lines** (section 2.4). The earlier prompt said to leave them.
- **Order:** D2 and D3 (words), then D5 (rename). D5 can come first if the owner wants renaming sooner; it would then
  put **Rename** on the page while it is still called Teams.

---

## 6. Who may rename

**Today**

| Who | Add, change, delete departments and positions | In the rules |
|---|---|---|
| Administrator | Yes | `rosterer()` |
| Roster coordinator | Yes | `rosterer()` |
| Pastor with **Manage rosters, teams and services** ticked | Yes | `rosterer()` through `may('rosters')` |
| Any other Pastor | Only a position's tooltip, and a department's leaders, who rosters it and what happens when someone can't make it | `firestore.rules` 506–507, 518 |
| A department's leader | Only what happens when someone can't make it, while the department is set to its leaders | 508 |
| Everyone else | Nothing | – |

On the screen this is `manager()` (`Hub.can('rosters.manage')` or an Administrator), which matches the rules.

**Recommendation (D4): the same people who can add and delete departments today.** A leader asks the church office. No
rule, no new permission, and the Rename button simply appears where **Delete department** already does.

---

## 7. The "team" idea (a group that serves together)

**What "Serving together" does today.** A serving group (`groups`: a name, its people, **Always together** or
**Together when possible**, or **Keep apart**) makes the roster put its people at the **same service**, each in
whatever position they hold. The window says so: "at the same service – not always in the same job." The choice
decided on 24 Nov 2026 (same service, same team or same job) was never put on a screen: the data can carry it (`how`,
copied into a leader's list at `roster.js` 753) but nothing writes it and the engine ignores it.

**How far that is from the owner's team:**

| A team needs | Today |
|---|---|
| To belong to one department | A serving group belongs to none |
| Each member in a named position (singer, guitar, piano) | Not recorded; the engine puts each person wherever they fit |
| Its own rhythm (every 2 weeks; Band A, then Band B) | Only each person's own "how often" |
| To be rostered as one unit, in one tap or by auto-fill | People are placed one at a time, then the group is pulled along |
| A plan for when one member is away (a stand-in, or swap the whole team) | "Always together" drops the whole group that week |
| A place on the screens (inside its department; "You play with Band A" on Me) | A separate Serving together tab |

**What building it would involve:**

- **Data (small):** a team record with its department, its services, its rhythm and who holds which position. It could
  extend `groups` with a new kind. In code it should not be called `teams` (that name is taken by departments).
- **Roster engine (medium, Opus):** auto-fill places whole teams first, by rotation, then fills the gaps one person at
  a time; fairness counted per team; warnings when a team is short. `js/roster.js` is the heart of rostering and is
  tested line by line.
- **Screens (medium):** teams shown inside a department; "put Band A on 12 January" on the grid; Me → Serving; the
  leader's page; the printed roster.
- **Who sees what (small to medium):** a leader's list already carries serving groups; the rules need to say who may
  make a team (the office; perhaps a department's leaders for their own department). The rules are near Firebase's
  size ceiling (section 8).

**Size: medium to large.** About the same as "how often at each service": a design step, an Opus step, an
Architect's read, a screens step, a words step.

**It depends on** "how often at each service" (Steps 2 and 4–6 of `claude/rostering-easier-prompts.md`). Both decide
how often a person is rostered in a position; a team's rhythm has to sit on top of the person's own, so the two must be
designed to agree. It also depends on the words being settled first (D2).

---

## 8. Security rules

- **A rename needs no rules change.** `positions`: create and update for `rosterer()` with no check on the name
  (`firestore.rules` 514–515). `teams`: update for `rosterer()` (506–507); `okTeam` checks leaders and choices only.
  Neither rule lists the boxes a record may have, so `aka` is allowed.
- **Rule size today:** about 242,800 bytes compiled, by `tools/rules-size.mjs` (Firebase allows under 256,000). About
  13,000 bytes of room. The true size could not be read here (no Google key in this session).
- **Not recommended now:** checking the name's length in the rules. It would cost a few hundred bytes, and the only
  people who can write a name are the roster team. If it is ever wanted, it belongs with a later rules step, published
  in the rules lab first.
- **Words only** for D2 and D3: no rules change.

---

## 9. The test list

**Pure rules (`tests/serving.test.js`)**

1. `missing()` with every starter record present returns nothing (as today).
2. After Piano is renamed to Piano/Keyboard (id `pos-piano`), `missing()` returns no position, and never one with an
   id that exists.
3. After Music is renamed to Worship (id `dept-music`), `missing()` returns no department and no positions.
4. A hand-made department named "Music" (random id) renamed to "Worship": `missing()` does not offer Music again.
5. `findPosition('Piano')` finds Piano/Keyboard; `findPosition('Guitarists')` still finds Guitar (the old aliases).
6. `rename` refuses: empty; 61 characters; a comma in a position; "music" when Music exists; "Tea-Duty" when Tea Duty
   is in the same department; the same name again (no change).
7. `rename` allows a position name that another department already uses.
8. A position with no communion tick named "Communion Helpers" renamed to "Table Helpers" is still communion-only; one
   named "Helpers" renamed to "Communion Helpers" still is not.
9. A department with no `order` keeps its place on the roster after a rename.
10. Renaming back to the first name leaves `aka` without that name.
11. `aka` never holds more than 5 names.

**Browser (`tests/app/rostering.js`, and `tests/app/roles.js` where the ⋯ menus are tested)**

12. Rename a position to "Piano/Keyboard": the grid, the department page, Me → Serving for a volunteer, Serve and the
    print preview show it.
13. Rename a department: the leader's page, the month bar's list of departments and "Who rosters this department?"
    show it; its leaders and choices are unchanged.
14. With a draft month, a published month and a waiting request to join: all three still line up after the rename.
15. After a rename, the blue "Set up the church's departments" note does not come back.
16. The Elvanto import (`tests/app/imports.js`) with "Piano" in Department Positions adds the person to Piano/Keyboard
    and changes nothing about the position.
17. **Undo** straight after puts the old name back; Version history shows the change.
18. A volunteer, a department's leader and a Pastor without the tick don't see **Rename**.
19. The refused names show their reason beside the box, and nothing is saved.
20. Rename at 390px in isiXhosa and Sesotho.

**Rules (`tests/rules-rostering.mjs`, existing checks that must still pass; add two)**

21. A department's leader changing a department's `name` is refused. A volunteer changing a position's `name` is refused.

**Words (D2, D3)**

22. `node tests/i18n.test.js` and `node tests/versions.test.js`.
23. No screen in `tests/app/` still shows "Teams" as the tab; `#/rosters/teams` still opens the page.
24. `node tests/setup-kit.test.js` and `node tests/help.test.js`.

---

## 10. Owner's decisions

| # | Decision | Recommendation |
|---|---|---|
| **D1** | **Leaders.** Does "Team leader" become "Department leader" everywhere (the tag on profiles, "Who rosters this department? Office · Department leaders", **My department**, **Mark my department ready**)? | **Yes.** They lead a department. Keeping "team leader" would keep the muddle this change is meant to end. |
| **D2** | **Serving together.** When the "same service, same team or same job" choice is built, does "same team" become "same department"? | **Yes.** Nothing changes on a screen today, because that choice is not built yet. |
| **D3** | **Departments and services.** One set of departments for the whole church, each position saying which services it runs at (as today), or a separate set per service? | **Church-wide, as today.** The app already shows them per service: **Rosters → Services** opens each service with its departments and positions, and the Departments page has "Show the departments for 8am · 10am · 5pm". A separate set per service would mean three Music departments to keep in step. |
| **D4** | **Who may rename.** | **Whoever can add and delete departments today:** Administrators, Roster coordinators, and Pastors with the Manage rosters tick. No rule changes. |
| **D5** | **The new "team".** Build it next, later, or not at all? | **Later:** after "how often at each service" is built (Steps 4–6), as its own design. Medium to large: about five steps, one of them Opus on the roster engine. |
| **D6** | **"The roster team".** It appears on 12 lines ("Only the roster team can publish a roster."). Should it become "the church office", as volunteers already see? | **Yes.** One name for the people who make the roster, and "team" is left with one meaning. |
| **D7** | **"Ask the whole team" and "Welcome to the team".** | **"Ask everyone in this position"** (that is what it does). **Keep "Welcome to the team"** and "You stay on the team" as ordinary warm English: nobody will mistake them for a setting. |
| **D8** | **A comma in a position's name.** | **Don't allow it** ("Use / or & instead of a comma"), so the Elvanto import keeps working. |
| **D9** | **Drop the Opus step (D4 in the plan)** and let the screens step do the whole rename. | **Yes** (section 5.6). |

---

## What must not change

Ids. Code names (`teams`, `teamId`, `teamPools`, `leaderIds`, action names, CSS classes). Stored data, apart from
`name`, `aka` and a position's `communion` tick. Who may do what. Drafts hidden by the rules. Messages already sent and
audit lines already written.
