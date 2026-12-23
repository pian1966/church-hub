# "How often" at each service – the design (21 December 2026)

Step 2 (`per-service-frequency-design`) of the project document `claude/rostering-easier-prompts.md`, designed to the owner's
answers D1 to D5 and to the six simplicity answers (`claude/rostering-answers-and-plan-21-dec-2026.md`, sections 1 and 1b).
Written by the Architect (Claude Fable 5.2). **A design only: no code was changed.**

Read against `main` at `5ce5893` (version 0.160.8). Line numbers are from that commit; if one has moved, search for the text.

**What was checked, and what was not**

- Read: every place `frequency` and `times` are written or read (section 1), the roster engine, the rules for `skills`, `serveOffers`,
  `rosterPeriods`, `rosterConfig`, `teams`, `assignments`, `declineNotes` and `away`, `js/access.js`, the store's draft and month
  functions, `docs/architecture/handover/teams-design.md` section 4 (what Teams assumed about this design).
- Measured: the rules with `node tools/rules-size.mjs` (44,992 tokens, about 241,790 bytes). The new rules were drafted (appendix)
  and counted with the same tool. **These are estimates.** Only the Rules lab prints the true size.
- Not run: `tools/rule-steps.mjs` (it needs the Firestore emulator, which this session did not have), the repo's tests, the demo.
- Not designed here (left for `rostering-simplify-design`): the three tabs, the Band leader wording, the screens themselves.

---

## For the owner, in plain words

**The shape.** Each person still has one small record for each position they serve in. Today it holds one "how often" and a list
of services. It gains two things: a "how often" for a particular service (10am: once a month; 5pm: every week), and a break for
one service or for the whole position, with an end date if the person gives one. Any service without its own "how often" belongs
to one shared group: "once a month, at whichever of 8am or 10am suits". That shared group is exactly what every record means
today, so nobody's record has to be changed and nobody's load changes because of this design. Reading at 10am and playing guitar
at 5pm are different positions, so they are already separate records; what changes is that the roster now counts each one on its
own instead of letting one hold back the other.

**What each of your answers leads to** is in section 10.1. **What is still open** is in section 10.9: nine short questions, each
with a recommendation.

**Three things worth knowing now:**

1. **Pastors may roster (D5) needs no building for Christ Church Howick.** The tick **Manage rosters, teams and services** under
   Settings → Access and roles → **What Pastors can do** already gives a Pastor exactly what the roster team has. An Administrator
   can tick it today. The design keeps it as a tick that starts switched on for a new church (section 10.6).
2. **Everything fits in the rules, with little to spare.** About 3,840 bytes are needed; about 5,200 are free under the 247,000
   stop sign. Afterwards about 1,370 remain (section 10.7).
3. **"How often" is the most a person wants to be asked, not a promise.** If three people play guitar at 5pm and each says
   "every week", they share the place. Someone who must play every week belongs in a team (Teams, built 17 Dec).

---

## 1. How it works today

### 1.1 What is stored

| Record | Boxes | Meaning |
|---|---|---|
| `skills/{person_position}` | `frequency`, `times`, `trainee` | One record per person and position. `frequency` is one word. `times` is a list of regular services (`'08:00'`, `'10:00'`, `'17:00'`, or a special service's id); empty means every service the position runs at |
| `serveOffers/{id}` | `kind` (join, change, stop, team), `frequency`, `times`, `note`, `status` | A request to join, to change, or to stop. A break is a `change` with `frequency: 'break'` |
| `positions/{id}` | `times`, `neededBy`, `communion` | The services a position runs at, a different number needed at one service, communion only |
| `teamPools/{department}` | `skills` | A copy of the department's records for its leaders, kept by the church office's app |

The one list of choices is `Serving.FREQUENCIES` (`js/serving.js` 409): weekly, fortnightly, monthly, quarterly, emergency.
`Serving.USUAL_FREQ` (411) is `fortnightly`: it is both what windows fill in and **what a record with no `frequency` means**.
Older values still read: `occasional`, `break` (413). The days behind each word are `FREQ_DAYS` (`js/roster.js` 35): 7, 14, 28,
56 (occasional), 84 (quarterly), 56 (emergency).

### 1.2 Every place that writes them

| Where | What it writes |
|---|---|
| Serve, joining (`js/mod-serve.js` 62–104) | `frequency` (pre-set to every 2 weeks) and `times` (the services tapped; all of them is saved as `[]`). A role anyone can join: straight onto `skills`. Otherwise a `serveOffers` request |
| Me → Change how you serve (`js/mod-me.js` 349–425) | Always a request: `frequency` (or `break`, or kind `stop`) and `times` |
| Rosters → Departments, **Yes** to a request (`js/mod-rosters.js` 2481–2486; `Store.acceptJoin`, `js/store.js` 591) | Copies the request onto the record. A stop deletes the record. A break sets `frequency: 'break'`, which **loses the earlier frequency** |
| Rosters → Departments, Add (`js/mod-rosters.js` 2467) | `frequency` only |
| People → Edit volunteering (`js/people/profile.js` 361–380) | `frequency` for new positions; `times` per position since the bug fix of 0.160.5 |
| Elvanto import (`js/mod-import.js` 46–53) | Always `fortnightly`; `times` from the Elvanto names; adds services, never removes |
| A one-off upgrade (`js/mod-people.js` 105–107) | All three old services became `[]` |
| Merging two people (`js/people/households.js` 190) | Moves the records; where both have the position, the kept person's record stays |
| Demo data (`js/sample.js` 122, 132, 156) | `frequency`; `times` for one person (p29) |

### 1.3 Every place that reads them

| Where | How |
|---|---|
| The seam (`js/roster.js` 132, 134) | `freqAt(skill, slot)` and `servesAt(skill, slot)`, added by Teams so that this design changes only what is inside them. Today `freqAt` ignores the service |
| **Auto-fill** (`kit().blocker`, 183–208) | `break`: never. `emergency`: only in Emergency fill. Not their service: never. `quarterly`: a hard stop for 84 days. Every other word is **soft**: it only moves the person down the order |
| **Fairness** (`lastServed` 151, `turnsIn` 159, `score` 212) | Uses the frequency of the position being filled, but counts the person's last service and their last 8 weeks **across every position and service**. This is what makes a weekly guitarist almost never read |
| **Overcommitted** (`overcommitted`, 708–722) | Per person and position: the same position again sooner than they asked. Not per service. Employed staff are left out |
| **Who could serve?** (`candidates`, 1303–1320; `js/mod-rosters.js` 1277, 1293) | The same rules, read straight from `k.frequency` and `k.times` (not through the seam) |
| **Cover and the chain** (`coverFor`, 947–970) | `times` respected; `break` and learners left out; `emergency` asked last. Read straight from the record |
| **Teams** (`lineupIssues`, 637–642; `js/teams-ui.js` 163) | Through the seam: a break makes a seat "can't" |
| **Asking for days away** (`askFromPool` 1103, `askForOffice` 1108; `js/mod-rosters.js` 434) | People on a break are not asked |
| **The department's list for leaders** (`teamPool`, 1225–1232) | Copies `frequency`, `times`, `trainee` |
| **Counting who can fill a position** (`Serving.fillCount`, `freqKind`, `skillSlots`, `servesAt`: `js/serving.js` 425–486) | "3 any week · 1 once a month · 4 backup" |
| **Church health** (`js/health.js` 89) | `break`, `emergency` and learners left out of "not rostered for a while" |
| **Screens** | Me → Serving (`js/mod-me.js` 230, 250, 328–333), Departments (`js/mod-rosters.js` 1609, 1794–1797, 1902), a person's page (`js/people/profile.js` 298, 337), `js/people/core.js` 241 |
| **Reminders and the robot** | Not read at all. The robot may not read `skills` |
| **Exports** | A person's own data export carries the records as they are (`js/people/profile.js` 494). The printed roster and the PDF don't use them |
| **Rules** | `firestore.rules` 549–569 (`skills`) and 1336–1355 (`serveOffers`); copies in `tests/fake-firebase.js` 227, 1046–1047, 1140 |

### 1.4 Three facts the design rests on

1. **A volunteer cannot change or remove their own record today.** `skills` may be updated and deleted only by the roster team
   (`firestore.rules` 567–568). Every change, even serving less, is a request. D3 changes this.
2. **Every frequency except quarterly is a ceiling, not a target.** The engine shares places fairly among everyone who is not
   "too soon". "Weekly" means "may be asked as often as weekly".
3. **The rules accept any length** for `frequency`, `times` and a request's `note` (Step 1, bug 8).

---

## 2. The shape

### 2.1 What is added

Two optional boxes on the record that already exists, `skills/{person_position}`. No new collection, no new reads.

```
skills/p15_guitar
  frequency: 'monthly'              // as today: "how often" for the services with no line of their own
  times:     ['08:00', '10:00', '17:00']   // as today: the services they serve at ([] = every service the position runs at)
  at:        { '17:00': 'weekly' }  // NEW: this service has its own "how often"
  pause:     { '10:00': '2027-03-31' }     // NEW: a break. Key: a service, or '*' for the whole position.
                                           //      Value: the last day of the break, or '' for "until I say"
```

This example reads: every week at 5pm; once a month at whichever of 8am or 10am suits; and no 10am until the end of March.

**The reading, in four lines** (one pure function, `Serving.choice(skill, position, settings, day)`, and the engine's seam):

1. *Served services* = `times`, or every regular service the position runs at when `times` is empty. Unchanged.
2. A served service with a line in `at` is **its own commitment**, with that frequency, counted on its own.
3. The served services with no line in `at` form **one shared commitment**, "at whichever service suits", with `frequency`,
   counted across all of them together.
4. `pause` covers a service (its key) or the whole position (`'*'`) for every service day up to and including its date
   (`''` = no end). On those days the answer is "taking a break", whatever lines 2 and 3 say.

**Why the names.** `at` and `pause` are not used by Teams. Teams asked this design to avoid its own field names, and `rest` is
one of them (`teams-design.md` 4.2, point 6), so a break is `pause`.

### 2.2 Why this shape

| Considered | Verdict |
|---|---|
| **A map on the existing record** (chosen) | No new collection, no new reads, no migration. An old record is already a valid new record. Rules can check a small map cheaply. Teams' seam (`freqAt`, `servesAt`) was built for it |
| One record per person, position and service | Up to three times the documents and first-time reads; the rule "one record per person and position" (the record's id) breaks; every reader and the leaders' copy change |
| A list of `{ service, frequency }` | Rules cannot check or compare list items without a fixed position; changing one service means rewriting the list |
| A new collection for commitments | New reads on every phone that makes rosters, a new rules block (about 2,000 bytes), a second place to keep in step |

**Trade-offs accepted**

- **At most 6 services with their own line** on one record, and 7 breaks. The rest stay in the shared group. (Each one costs rule
  size; six covers every church we know of.)
- **Two services with the same word are not the same as one shared group.** "Monthly at 8am" plus "monthly at 10am" is up to two
  services a month. "Monthly at whichever of 8am or 10am" is up to one. The screens must say which (Step 6: the summary line).
- **`frequency` is always written**, also when every served service has its own line. Then it holds the *least frequent* of
  those lines, so an older copy of the app on someone's phone, which reads only `frequency`, never asks for more than the person
  chose anywhere.
- **When any service has its own line, `times` is written out in full** (never `[]`), so a new service the church adds later does
  not silently join someone's shared group.

### 2.3 What the Store writes (rules for Opus)

One pure function, `Serving.tidy(skill, position, settings, today)`, used by every write:

- drops `at` lines for services not in `times`; drops `pause` lines whose date has passed; removes an empty `at` or `pause`;
- writes `times` in full when `at` has any line; sets `frequency` as section 2.2 says;
- never writes `frequency: ''` (a missing one is written as `fortnightly`, which is what it has always meant) and never writes
  `frequency: 'break'` (a break is `pause`).

`Serving.USUAL_FREQ` stays `fortnightly` and **must not change**: it is the meaning of an old record with no frequency (D1).
The first-join default (simplicity question 1) is a new constant, `Serving.JOIN_FREQ = 'monthly'`, used only by the Serve join
window.

---

## 3. The legacy reading (D1: keep as is)

| An existing record | Reads as | Changes? |
|---|---|---|
| `frequency: 'monthly'`, `times: ['08:00', '10:00']` | Monthly, at whichever of 8am or 10am suits | No |
| `frequency: 'monthly'`, `times: []` | Monthly, at whichever service suits (every service the position runs at) | No |
| `frequency: 'weekly'`, `times: ['17:00']` | Weekly at 5pm (a shared group of one service) | No |
| `frequency` missing or `''` | Every 2 weeks, as today | No |
| `frequency: 'occasional'` | "Now and then" (56 days), kept until the person chooses another | No |
| `frequency: 'break'` | A break from the whole position, no end date. The earlier frequency was lost when the break was granted, so when it ends the person chooses one | No |
| `frequency: 'emergency'` | Emergency only, at the services in `times` | No |

- **No record is rewritten.** A record gains `at` or `pause` only when the person, the office or a request changes it.
- An old record and a new record are the same kind of thing: the old one simply has no `at` and no `pause`.
- Me → Serving shows the old record in words ("Monthly, at 8am or 10am") with a gentle **Change** (Step 6).

**The one thing that does change for existing people is counting, not records** (section 4.2): someone in two or more positions
is now asked for each position on its own rhythm. Someone in one position is rostered exactly as before. See 10.2, point 3.

---

## 4. The roster engine

### 4.1 The seam

`js/roster.js`, the only place a person's own choice is read:

| Function | Answer |
|---|---|
| `freqAt(skill, slot, day)` | `'break'` when `pause` covers that service on that day (or the old `frequency: 'break'`); else the service's own line in `at`; else `frequency`. `day` is new: without it a dated break cannot end by itself |
| `servesAt(skill, slot)` | Unchanged |
| `commitOf(skill, slot)` (new) | The name of the commitment a place counts towards: `person|position|service` for a service with its own line, `person|position|~` for the shared group |

`candidates` (1303–1320), `coverFor` (963–968), `overcommitted` (709–713), `askFromPool`, `askForOffice`, `teamPool`,
`Serving.fillCount` and `js/health.js` 89 read the record directly today. They move to the seam, so there is one reading.

### 4.2 Fairness and "too soon": counted within the commitment

Today `lastServed` and `turnsIn` count a person's places across everything. They become `lastIn(commitment, beforeDay)` and
`turnsIn(commitment, day, 56)`:

| Rule | Today | New |
|---|---|---|
| "Served too recently" (hard for quarterly: 84 days; for the others: within 7 days) | The person's last service anywhere | The last place **in this commitment** |
| Score: sooner than they asked (+50 and more) | Anywhere | In this commitment |
| Score: waited longest goes first | Anywhere | In this commitment |
| Score: spread over 8 weeks | Anywhere | In this commitment |
| Equal scores | By name | **The person with fewer places anywhere in the last 8 weeks first**, then by name (new: so someone in many positions never beats someone in one on a tie) |

What still protects a person across all their positions is unchanged: never two places at one service that conflict, never a
second service on one day without their own yes (while the church has that switched on), never while away, kept-apart groups,
and the overcommitted warning.

**Worked example.** Sipho: Reader, monthly at 10am; Guitar, weekly at 5pm; Tea, every 2 weeks at whichever of 8am or 10am.
Three records, three commitments. Guitar on Sunday evening no longer counts against reading the next Sunday morning. Tea at 8am
this week counts against tea at 10am next week (one shared commitment), and not against reading.

### 4.3 How each choice behaves

| Choice | Auto-fill | Cover chain | Overcommitted warning |
|---|---|---|---|
| Every week | May be placed every time that service is held. Soft: shared fairly with everyone else who is free | Asked | The same commitment again within 7 days (two services on one day count once) |
| Every 2 weeks | Preferred once 14 days have passed in that commitment; sooner only when nobody else can | Asked | Within 14 days |
| Monthly | The same, 28 days | Asked | Within 28 days |
| Quarterly | **Never** within 84 days in that commitment | Asked (a person may always say yes to cover) | Within 84 days |
| Emergency only | Only in **Emergency fill**, at that service | Asked last | Never flagged for frequency |
| A break | Never, for the services and days it covers | Not asked | Not flagged; a published place inside the break is listed for the office (4.6) |
| In a team (Teams) | The team's rhythm decides (unchanged: `teams-design.md` 4.1). A break still wins. The seat counts towards the commitment of that position and service | – | The more frequent of their own choice at that service and the team's rhythm |

Trainees are untouched: a learner never fills a needed place and never counts towards the number needed.

### 4.4 Services that are not ordinary

| Case | What happens |
|---|---|
| **A cancelled service** | No places are made, so nothing counts as served; the person stays "due". The screen already leaves cancelled services out (`js/mod-rosters.js` 2101); the engine gets its own guard as well, with a test, so no caller can fill one by mistake |
| **A special service** (Good Friday, Christmas) | Only positions chosen for it run. A person is asked only if that service is among their served services: their `times` is empty (every service), or it names the special service. It counts towards the shared commitment, or its own line if they gave it one. Someone who chose "10am only" is not asked for Good Friday, as today |
| **Communion only** (a position with `communion: true`) | The position does not run at a service without communion, so nobody is placed. At Christ Church Howick a communion server who says "every week at 10am" is asked on the first Sunday only, because that is when the position runs there. Per service matters here: 10am on the first Sunday, 8am and 5pm on the second, each with its own "how often" if the person wants |
| **An irregular service** (a service date with no regular service behind it) | It has no service to match, so `servesAt` is true for everyone in the position (as today) and it counts towards the shared commitment |
| **A quarterly roster** | Nothing special: the engine fills the dates it is given, in date order, counting what it has just placed. A quarterly volunteer gets one place in a quarter, or none if their last was under 84 days before its start |
| **A roster of six months or a year** | The same. See 10.4 |

### 4.5 A break (D4)

- Covers **one service** (`pause: { '10:00': … }`) or **one position** (`pause: { '*': … }`), chosen by the person. Never "all my
  serving": someone who wants that takes a break in each position (the screen may offer the next one; that is Step 6).
- Starts at once. For dates in the future, **days away** is the tool (it already exists, and it covers every position).
- **Ends by itself.** The end date is compared with each service's own day when the roster is made. Nothing is written when it
  passes and no robot is needed. A roster made in December for January to March, with a break to 15 February, leaves the person
  out up to 15 February and may place them after it.
- Coming back, the person has "waited longest", so they are near the front of the queue. That is fair and expected.
- An ended break's line is removed the next time the record is saved (`Serving.tidy`).

### 4.6 Scheduled positions that no longer match (D3)

When someone serves less, takes a break or stops, their record changes at once. Their scheduled positions are not theirs to
remove (and they cannot even read drafts). One pure function, `RosterCore.stale(data, today)`, lists every coming scheduled
position whose person no longer serves that position at that service on that day: no record, a service dropped, a break.

| The scheduled position is | What happens | Who does it |
|---|---|---|
| A draft | Cleared, so the place is empty again | The church office's app, the next time someone on the roster team opens it (as it already keeps each department's list in step). A department leader's page flags it in their own draft. Section 10.9, question 7 |
| Published | **Stays**, until the person taps **I can't make it** | – |
| Either | The office is told how many: "Thandi stopped serving as Reader · 2 draft places cleared · 1 published place stays until she says I can't make it" | A line worked out on the roster team's own phones from records they already hold (the "notes a phone works out for itself" pattern, `js/notes.js`): Home's To do, Messages, and Step 8's summary. Nothing is written and no rule is needed |

This also closes Step 1's bug 5 (stopping left scheduled positions behind) for every way of leaving a position.

---

## 5. The robot, imports, exports, demo data

| Part | Change |
|---|---|
| **Reminders robot** (`robot/roster-reminders.js`) | **None.** It never reads `skills`. A published place inside someone's break still gets its reminders: the place is theirs until they say they can't, and the reminder is how they are prompted |
| **Elvanto import** (`js/mod-import.js` 46–53) | Keeps writing `fortnightly` and `times` for a new record. For an existing record it adds a service to `times` only, and never touches `at` or `pause`. A record whose `times` is written out in full gains the service in its shared group |
| **Spreadsheet import** | Does not carry volunteering. No change |
| **A person's own data export** | Carries the record as it is, so `at` and `pause` are included with no change |
| **Printed roster, PDF** | Not affected |
| **Merging two people** | Unchanged: the kept person's record stays. (Their `at` and `pause` are theirs.) |
| **The department's list for leaders** (`teamPools`) | Each record also carries `at` and `pause`, only when present, so a list nobody changed is never rewritten (`poolSig`). A break's end date is not private: it is "back on 1 March", with no reason |
| **Demo data** (`js/sample.js`) | One person with three commitments (Reader monthly at the morning service, Guitar weekly at the evening one, Tea every 2 weeks at either), one old-style record at two services, one break with an end date, one open-ended break, and one waiting request about one service. **The demo's dated services are all at 09:30 today** (Step 1's bug 6 is still open), so B1b also gives it Sunday services at two of its regular times; the browser tests use the same data and some will need updating |
| **Church health** | "Not rostered for a while" leaves out someone only when *every* commitment in that position is a break or emergency only |

---

## 6. Security rules

Draft text is in the appendix. Each change is made together in `firestore.rules`, the copy in `tests/fake-firebase.js` and
`tests/rules-rostering.mjs`, and published in the Rules lab before a merge.

### 6.1 What changes

| # | Rule | Today | New |
|---|---|---|---|
| R1 | **Shape** (`okHow`), used when a member writes their own record or a request | `frequency` any text; `times` any list | `frequency` one of the known words; `times` at most 12; `at` at most 6 lines, each a known word; `pause` at most 7 lines, each a date or empty; the names together at most 800 characters; a request's `note` at most 300 and `slot` at most 40. Closes bug 8 |
| R2 | **A member changes their own record** (`skills` update) | Never | Only their own (`personId in myIds()`); only `frequency`, `times`, `at`, `pause`, `updatedAt`; the shape of R1; and either the position is one anyone can join, or the change **serves less** (6.2) |
| R3 | **A member stops** (`skills` delete) | Never | Their own record |
| R4 | **Joining** (`joinsTeam`) | Two loose checks | The shape of R1; `at` and `pause` allowed |
| R5 | **A request** (`serveOffers` `okAsk`) | – | `at` and `slot` allowed; the shape of R1 |

Unchanged, and tested again: a member cannot write another person's record (the id is `person_position`, and R2 checks the
record as it was); a department leader still cannot change or remove anyone's record (leaders say yes to a request to join, and
nothing else); a leader reads only their own department's list; nobody but the roster team marks someone as a trainee (R2 does
not allow `trainee` to change).

### 6.2 "Serves less", as the rules can check it

Rules cannot loop, so "less" is four checks that are each simple and that together never let through a change that serves more:

1. `frequency` (the shared group) is no more frequent than before;
2. `times` is no wider than before (and never becomes "every service" if it was a list);
3. no new line in `at` (a service getting its own "how often" can add load, so it is a request);
4. each line still in `at` is no more frequent than before (six fixed checks, one per possible line).

`pause` is free: taking a break is less, and ending your own break only restores what was agreed before.

~~Removing a line from `at` is always allowed: that service joins the shared group, which adds nothing.~~

**Changed 23 December 2026** (Step B1c, from the Architect's read of pull request 638). In total that is true, but at that one service
it can be more: every week at 10am with "once a quarter" at 5pm, changed to "every week, 5pm only", made 5pm go from once a quarter to
every week with no yes. So there is a fifth check, `stays` (again six fixed ones, one per possible line):

5. a service that loses its line and is still served joins the others at once only when their word is no more often than its line was;
   otherwise it is a request. A line that goes together with its service is always fine.

`Serving.split` then leaves the line as it is for now and asks for that service. The same step also refuses an empty word as a line in
`at` (it read as "no line", a second way to do the same) and limits a break's last days to 7 dates and 6 commas.

**What this refuses although it is not really more:** splitting a shared group into separate lines that add up to the same
("every 2 weeks at either" into "monthly at 8am and monthly at 10am"). That goes as a request and the screen says so. Rare.

**No loophole through stopping:** on an ask-first position a member may delete their record but cannot create one, so they
cannot stop and rejoin at a higher frequency. On a position anyone can join they may write any valid choice directly, which is
no more than joining already allows.

### 6.3 Size and steps

Counted with `tools/rules-size.mjs` on the appendix's text (tokens × 5.374):

| Change | Tokens | Bytes (estimate) |
|---|---|---|
| R1 to R3: the shape check, "serves less", own update and delete | +567 | +3,047 |
| R4: joining (two checks replaced by one) | −15 | −81 |
| R5: requests | +30 | +161 |
| **The new shape** | **+582** | **+3,127** |

The whole budget, with D5 and simplicity question 4, is in 10.7.

**Steps.** A member's own update looks up two records (their access entry and the position) of the ten Firestore allows, and
reads nothing else. This is well inside the limits by reading, but it was not measured: Opus runs `tools/rule-steps.mjs`.

**One risk only the Rules lab can show.** `okHow` is used by two blocks (`skills` and `serveOffers`), so it is a top-level
function, and Firebase refuses a file with too many of those. If the lab refuses it, write the check inside both blocks (about
+220 tokens, 1,180 bytes) or check requests more loosely.

---

## 7. Migration

**None is needed, and none should be written.**

- Every existing record is already valid in the new shape (section 3).
- The old `frequency: 'break'` keeps reading as a break.
- Old requests (no `slot`) are still answered as today (section 8).
- Phones that have not yet updated keep working: they read `frequency` and `times`, which are always written (section 2.2).
  A coordinator's older app that saves a record it has loaded keeps `at` and `pause`, because it saves a copy of the whole
  record. (To be tested: section 9, test 31.)

Cost on the free plan for a made-up church of 500 volunteers: **0 extra reads, 0 writes** to bring the design in.

---

## 8. Change requests

### 8.1 What needs a yes, and what does not (D3)

| The person wants to | A position anyone can join | A position where someone looks first |
|---|---|---|
| Serve less often; drop a service; take a break; end their own break; stop | At once | **At once** |
| Serve more often; add a service; give a service its own "how often" | At once | A request |

### 8.2 The request

A request is about **one position and one service** (or the shared group), and says only what is asked. It never carries a copy
of the whole choice, because the person may serve less somewhere else while it waits, and a yes must not undo that.

```
serveOffers/{id}
  kind: 'change', personId, positionId
  slot: '17:00'        // the service it is about, or 'any' for "at whichever service suits"
  frequency: 'weekly'  // what is asked for there ('' with a service: "add this service to whichever suits")
  note, status: 'waiting', createdAt
```

- One waiting request per person, position and `slot`. A new one for the same three replaces the old (as today per position).
- **Yes** applies only that line: `Serving.applyChange(record, position, request)` (pure, tested) returns the record with that
  one service changed and everything else as it is *now*. The office's app saves it and removes the request in one write.
- **Not now** keeps today's calm card and its reply.
- **Take back** removes it (the rules already allow the person to delete their own).
- `kind: 'join'` carries the whole choice (`frequency`, `times`, `at`), because there is no record yet.
- `kind: 'stop'` and `frequency: 'break'` are no longer sent. Ones already waiting are answered as today.
- A request with no `slot` comes from an older app: it is answered as today (the whole of `frequency` and `times`).

### 8.3 Who reviews it

As today: **the church office** (Administrators, Roster coordinators, and Pastors with the roster tick). A department's leaders
say yes only to requests to **join**. Letting leaders answer change requests would need a new rule that lets a leader change a
record (about 400 bytes): left for later (10.9, question 9).

### 8.4 Meanwhile

Nothing changes until the yes: the record, the roster and every scheduled position stay as they are. Me → Serving shows the
position and service the request is about, who is looking at it ("the church office"), the date sent and **Take back**.

---

## 9. Tests

**Engine and reading** (`tests/roster.test.js`, `tests/serving.test.js`; pure, written first)

1. One person is a monthly reader at 10am and a weekly guitarist at 5pm: over 8 weeks of two services, guitar is filled every
   week and reading about once in four, with other readers present. **Fails today.**
2. Changing only the reader's frequency leaves the guitar record and every other service exactly as they were.
3. "Same for all selected services" changes only the selected position and the selected services.
4. One position, two services, two frequencies (weekly at 5pm, monthly at 10am): the engine honours both.
5. A shared group: monthly at 8am or 10am gets at most one place in 28 days across the two.
6. Two own lines: monthly at 8am and monthly at 10am may get one of each.
7. A legacy record (one `frequency`, several `times`, no `at`) reads as the shared group and, **for a person with one position,
   auto-fill gives exactly the roster it gives today** (compare with a fixture made on `main`).
8. Every supported and older value is still valid and reads as before: weekly, fortnightly, monthly, quarterly, emergency,
   occasional, break, missing, `''`.
9. `times: []` still means every service the position runs at; a one-service position needs no `times`.
10. Quarterly is a hard 84 days within the commitment; a quarterly reader who plays guitar weekly is asked to read.
11. Emergency only at one service: asked only in Emergency fill there, and normally at the person's other service.
12. A break for one service: never placed there, still placed at their other service. A break for the position: never placed.
13. A break with an end date: not placed on or before it, placed after it, in one quarterly fill. Nothing was written.
14. An ended break's line is removed by `Serving.tidy`; an open-ended one is kept.
15. A cancelled service gets no places, also when its id is passed to `autoFill`; it does not count as served.
16. A special service: only people whose served services include it; someone at "10am only" is not asked.
17. A communion-only position is not filled on a service without communion, whatever anyone's frequency.
18. Trainees never fill a needed place and are not counted in the number needed, with `at` and `pause` present.
19. The cover chain leaves out someone on a break at that service, asks emergency-only people last, and respects `times`.
20. Overcommitted: per commitment; two services on one day count once; employed staff are never flagged.
21. A team's seat: a break makes the seat "can't"; the team's rhythm still decides for everyone else (no change to Teams' tests).
22. Equal scores: the person with fewer places in the last 8 weeks goes first.
23. `RosterCore.stale`: drafts and published places are listed correctly for a stop, a dropped service and a break; a place
    after the break's end date is not listed.
24. `Serving.applyChange`: a yes to "5pm: weekly" after the person lowered 10am keeps the lower 10am.
25. `Serving.choice` gives the plain lines for Me → Serving, for a legacy record too ("Monthly, at 8am or 10am").
26. `Serving.fillCount` counts by the service asked about.

**Rules** (`tests/rules-rostering.mjs`, against the real rules and the copy)

27. A member lowers their own frequency, drops a service, takes a break, ends it, and stops: each allowed, on an ask-first
    position.
28. A member raises a frequency, adds a service, widens `times` to every service, or adds a line to `at` on an ask-first
    position: each refused. On a position anyone can join: allowed.
29. A member cannot write, change or delete **another person's** record, and cannot change `trainee`, `personId` or
    `positionId` on their own.
30. A department leader cannot change or delete a record in their own department or another; a leader of one department cannot
    read another's list.
31. An older app's write still works: a join with only `frequency` and `times`; a coordinator saving a loaded record keeps `at`
    and `pause`.
32. Malformed or over-long values are refused: an unknown word, 13 services, 7 lines in `at`, a break "date" with letters, a
    301-character note.
33. A request about one service is created by its own person only, read by the office, and never by a leader unless it is a
    request to join their department.
34. After stopping an ask-first position the member cannot create the record again.
35. Imported and demo records pass the shape check as they are.

**Screens** (Step 6, `tests/app/roles.js`): every Part 4A journey in `claude/copilot-per-service-frequency.md`; a waiting
request names its position and service; "serving less" on an ask-first position asks first ("Going back to more often will
need a yes") and offers no Undo; 390px in isiXhosa and Sesotho.

---

## 10. The owner's decisions: what each one leads to

### 10.1 Consequences of D1 to D5

| | Data | The roster engine | Rules | Screens |
|---|---|---|---|---|
| **D1 Keep existing records** | No migration. Old records are already valid | One-position people are rostered exactly as before. `USUAL_FREQ` must stay "every 2 weeks" | None | An old record shows in words, with a gentle **Change** |
| **D2 Offer "whichever suits"** | It is the record with no `at`: the simplest record there is | One shared commitment across those services | None | Joining starts on "Same for all my services", with **Different for each service** behind a link (simplicity V4) |
| **D3 Serving less at once** | The person writes their own record: one write instead of a request, an answer and a delete | Draft places that no longer match are cleared; published ones stay and are listed for the office (4.6) | The largest part: R2 and R3 (about 3,050 bytes) | **Take a break** and **Stop** are their own actions. A confirm before serving less on an ask-first position, because going back up needs a yes |
| **D4 A break for one position or one service** | `pause`, with an optional end date | Left out of auto-fill, the cover chain and (when everything they do is paused) the days-away ask, for exactly those services and days. A team's seat reads "can't" | Shape only | Each asks first: "just this service" or "this position". Chips for the end date |
| **D5 Pastors may roster** | None | None | **None** if kept as a tick (10.6) | The tick starts on for a new church; the Pastor card in Access and roles says so |

### 10.2 Where an answer meets the code, or an earlier decision

1. **D3 against the rules as they are.** A volunteer cannot change or remove their own record today. D3 needs R2 and R3. This
   is a change to who may write what: Opus builds it, the Architect reads it.
2. **D3 and Undo.** After serving less on an ask-first position, going back up needs a yes, so the Undo bar could not put it
   back. The screen confirms first and offers no Undo. *No answer needs changing.*
3. **D1 against "separate commitments".** D1 says nobody's load changes silently. For a person in **one** position nothing
   changes. A person in **two or more** positions is asked today less often than they offered, because each position holds back
   the others (the fault Step 1 found). Once built, each position keeps its own rhythm, so their total may rise, up to what
   they themselves chose for each. This is the request itself, so I have designed it, but it must not be silent: a What's new
   line for the roster team, and the overcommitted warning already flags anyone who ends up with too much. **Question 2.**
4. **D4 against Teams.** Teams uses the name `rest` for a team that is resting. A person's break is therefore `pause`.
5. **D5 against two earlier decisions**, both kept (10.6): on 7 December Pastors were to see only *counts* of people who can't
   make it, never the reason; on 4 December everyone's leave was to be seen only by Administrators and the Rector, with roster
   makers seeing "Away".
6. **Simplicity question 1 (Monthly) against `USUAL_FREQ`.** Changing `USUAL_FREQ` would change what old records with no
   frequency mean. The default for a first join is a separate constant (2.3).
7. **Simplicity question 4 against "Rosters: made monthly or quarterly"** in the Ground rules. Your answer of 21 December widens
   it. The 8 December rule (a leader may not roster straight to published in a month nobody has opened) is kept (10.5).
8. **"Every week" is a ceiling.** Copilot's example, "play guitar every week at 5pm", is honoured as "may be asked every week".
   Guaranteed weeks are what a team's rhythm is for.
9. **A department leader's list is a copy.** It is brought up to date when someone in the church office next opens the app
   (as today for a new joiner). A leader may see a person's old choice for a short while.
10. **Offline.** Changing how you serve is not on the list of things that wait offline (`Offline.WAIT`), as today for requests.
    It needs a connection. Left as it is.

### 10.3 D4: the end date, and what a break does

**Recommendation: an optional end date, and the break ends by itself.**

- Three chips: **4 weeks**, **3 months**, **Until I say** (and a date box for anything else). "Until I say" is the default,
  because most people do not know.
- With a date, the person is simply available again after it. Nobody has to remember to switch them back, and a roster made in
  advance already knows.
- Without one, the break lasts until the person taps **I'm back** (at once, no yes needed).
- Auto-fill, the cover chain and Teams: section 4.5 and the table in 4.3.
- Later, if wanted (no data needed): a gentle Home line for the person after three months of an open break, "Still taking a
  break from Reader?".

### 10.4 A roster of six months, or another length

**What must change**

| Part | Change | Size |
|---|---|---|
| Rules (`firestore.rules` 462; copy at `tests/fake-firebase.js` 1024) | `rosterEvery` also accepts the new words | +8 tokens, about 45 bytes |
| Engine (`js/roster.js` `dueSettings` 1040, `rosterMonths` 1047) | A table of months per word; the block of months is counted from January. `dueFor`, `nextDue` and `askTime` already work from the list of months | Small |
| Store (`setRosterDue` 335) | Accept the new words | Small |
| Opening and publishing | Each month keeps its own record, so a longer roster opens and publishes more months together, as a quarter does today | None |
| The month bar, Roster settings, printing's terms, the words "month or quarter" | The bar must summarise ("January to June 2027 · Draft") instead of a tick per month; chips for the length; about a dozen lines of words in five languages | Medium (screens) |
| Reminders | None: they count back from each service's own day | None |
| Ask for days away | Works, but asks for six months of dates people cannot yet know. Breaks and **I can't make it** carry more of the load | Words only |

**Worth knowing before choosing a long roster:** publishing tells every volunteer about up to 26 Sundays at once; **Yes to
all** answers a month at a time; a published six-month roster for 60 places a Sunday is about 1,560 writes on the day (the free
plan allows 20,000) and that many more documents the first time each phone loads the roster.

**Verdict: small for the data, medium for the screens. It does not belong in this design's shape.** Put the rule's word list
and the engine function into the same rules pull request as question 4 (10.8, B1c), and the screens into Step 8.

### 10.5 The roster opens itself, and a department leader opens early

**The roster opening itself needs no scheduled job and no paid plan.** A month must have its record before a leader's draft is
allowed, so someone's app has to write it. The church office's app does it: the first time anyone on the roster team opens the
app on or after the reminder date, it creates the draft record for each month of the next roster that has none (create only, so
it can never overwrite Ready or Published). 1 to 12 writes, once per roster; no reads, because that app already holds the months.
This is the pattern already used for each department's list. If drafts are off, nothing happens.

*Its one weakness:* if nobody from the office opens the app between the reminder date and the day a leader wants to start, the
roster is not open. The second half covers that.

**A department leader opening their own department early** needs:

| Part | Change |
|---|---|
| Rules (`firestore.rules` 495, `rosterPeriods` create) | A leader who rosters their department may create the month's record as a **draft**, naming only their own department, and only for a month **after the current one** (appendix: `opensOwn`). +124 tokens, about 670 bytes |
| Store | `openEarly(ym, departmentId)`, offered only for the months of the next roster, and refused when that month already has published places the phone can see |
| `js/access.js` | A new line in `TEAM_PERMS`, `rosters.openEarly`: the department's leaders while they roster it |
| Copies and tests | `tests/fake-firebase.js` 1028; `tests/rules-rostering.mjs` 90–96, 141, 392 |

**What stays true:** drafts are hidden from volunteers by the rules; only the church office publishes; in a month nobody has
opened, a leader still cannot roster straight to published (the record they create is a draft, and a leader's place in a draft
month must be a draft).

**The care point for Opus.** A month with no record reads as published. A leader must never be able to turn a month that is
already out back into a draft, which is why the rule allows only future months, and the Store also checks for published places.

**The robot is not needed.** It could create the record too, but that would need a write rule for the robot (about 150 bytes),
a read each hour, and the robot is stopped at present over the reads allowance.

### 10.6 D5: Pastors may roster too

**What "the roster team" is in the rules:** `rosterer()` (`firestore.rules` 114): Administrators, Roster coordinators, and a
Pastor whose access entry carries the `rosters` tick. It is used in about 50 places. A Pastor with the tick already has **exactly**
what the roster team has, in the rules, in `js/access.js` (`office`, line 235) and in the Store (`rosterOffice` 216–220,
`Live.rosterer` 1769).

**So there are two ways to give D5, and I recommend the first.**

**Way 1 (recommended): keep the tick, and start it switched on.**

| File | Lines | Change |
|---|---|---|
| `firestore.rules` | – | **None.** 0 bytes |
| `tests/fake-firebase.js`, `tests/rules-rostering.mjs` | – | **None.** The tests' Pastor has no tick, so they keep proving what an unticked Pastor may not do |
| `js/access.js` | 70–73 (`pastorTicks`) | When a church has never saved its ticks, `rosters` counts as ticked, for the Senior Pastor's list as well. A church that has saved its ticks keeps exactly what it saved |
| `js/access.js` | 28 (the Pastor's line), 398–405 (`summary`) | The words say Pastors may make rosters when the tick is on |
| `js/mod-settings.js` | 670 | The boxes show the same default |
| `js/store.js` | 3727 | None: it already copies the ticks onto each Pastor's access entry, which is what the rules read |
| Tests | `tests/access.test.js`, `tests/app/pastors.js` | The default; an unticked church stays unticked |

- **Christ Church Howick needs no build:** an Administrator ticks **Manage rosters, teams and services** for Assistant Pastors
  and for the Senior Pastor under Settings → Access and roles → **What Pastors can do**.
- A church that does not want every Pastor changing rosters can untick it. That matters once other churches use the app.
- It can be undone. The plan called D5 the one answer that could not be; this way it can.

**Way 2: build it in, with no switch.**

| File | Lines | Change |
|---|---|---|
| `firestore.rules` | 114 | `rosterer()` becomes Administrators, Roster coordinators and Pastors |
| `firestore.rules` | 435, 518, 531, 541 | Four checks that name Pastors separately become plain `rosterer()` (one is removed) |
| `js/access.js` | 28, 59, 235, 240, 241, 246, 262 | `rosters.manage` joins the Pastor's own permissions; the tick is removed; `office` includes every Pastor |
| `js/store.js` | 216–220, 1769, 2598 | The same three places |
| `tests/fake-firebase.js` | 40, and the checks that name Pastors separately (service dates 1013, departments 1034) | The copy |
| `tests/rules-rostering.mjs` | 58–59, 75, 93, 134, 147, 239–240, 553 | Each "a Pastor cannot" becomes "can" |

About −70 tokens (the rules get about 375 bytes smaller). It cannot be switched off for a church, and it is a rules release.

**Would Pastors then reach anything private?** The same answer for both ways.

| | Reached? | Why |
|---|---|---|
| **The reason someone can't make it** | **No** | The reason is kept apart (`declineNotes`, `firestore.rules` 1296–1306) and read only by Administrators and the people the "can't make it" message went to: the church's list of who hears (`settings.rosterTeam`: Administrators, Roster coordinators, and anyone an Administrator adds under Settings → Church Services) and that department's leaders. Rostering rights do not put a Pastor on that list. The test "the reason never reaches a Pastor" (`tests/rules-rostering.mjs` 202) stays as it is |
| **Contact details** | Nothing new | Pastors already see everyone's details |
| **Pastoral records, medical notes, ID numbers** | Nothing new | Not part of rostering |
| **Staff leave** | **Yes, as dates only** | The roster team reads approved leave as plain dates (`away`, line 1404) so the grid can show "Away". Never the kind of leave or a reason. Today only the Rector among Pastors sees leave. This follows your 4 December decision ("roster makers see others' leave only as Away"), but it is new for Assistant Pastors |
| **Volunteering records** | Yes | Requests to join or change (with the note the person wrote), who was asked to cover, who has answered a days-away ask, each department's list, the reminders sent, the month's SMS count. Ordinary rostering information; the Rector already reads it |

**One consequence to know:** a Pastor who rosters is not *told* when someone can't make it unless an Administrator adds them
under Settings → Church Services. They see the place marked on the grid. **Question 4.**

### 10.7 Rule size, all together

| | Tokens | Bytes (estimate) |
|---|---|---|
| The rules today (0.160.8), by `tools/rules-size.mjs` | 44,992 | 241,790 |
| *(True size at the last reading: 241,628)* | | |
| The new shape (6.3) | +582 | +3,127 |
| A department leader opens early (10.5) | +124 | +666 |
| Roster lengths (10.4) | +8 | +43 |
| D5, Way 1 | 0 | 0 |
| **Total** | **+714** | **+3,836** |
| **Afterwards** | **45,706** | **about 245,630** |
| Left under the 247,000 stop sign | | **about 1,370** |
| Left under Firebase's 256,000 | | about 10,370 |

**It fits, but only just, and these are estimates.** The estimate has run within about 0.2% of the true size (about 500 bytes),
so the Rules lab's figure decides. With D5 as Way 2 there would be about 1,750 left instead.

**If the true size passes 247,000, in this order:**

1. Allow four services with their own line instead of six (saves about 160 bytes).
2. Leave out the leader's early opening and rely on the office's app opening the roster (saves about 670).
3. Check requests more loosely (saves about 160).

**What comes next for the rules.** The Library's final lock is waiting in the queue, and after this build there are about 1,370
bytes before the stop sign. Anything larger needs room freed first, as earlier steps did ("one shape for notes" step 2b freed about 5,100).

### 10.8 Build order

Before anything: **merge pull request 621** (storage keys by church). It edits `js/store.js` and this build would clash with it.

| | Step | Model, effort | What | Rules? |
|---|---|---|---|---|
| B1a | per-service-frequency-engine | Opus 5.5, high | `js/serving.js` (`choice`, `tidy`, `applyChange`, `JOIN_FREQ`) and `js/roster.js` (the seam with a day, commitments, counting within a commitment, `stale`, the cancelled guard, every direct reader moved to the seam), `js/health.js`. Tests 1 to 26. No Store, no rules, no screens. Old records roster as before | No |
| B1b | per-service-frequency-data | Opus 5.5, high | Rules R1 to R5 with the copy and tests 27 to 35; the Store (a member's own change, stop, `acceptJoin` and answering a request about one service, the leaders' copy, clearing stale drafts, the worked-out note); demo data; the smallest screen change so today's windows write correct data. Rules lab. **Open, do not merge** | Yes |
| B2 | per-service-frequency-read (Step 5) | Fable 5.2, high | Reads B1b with its own requests, merges if safe | Merges |
| B1c | roster-opens-itself | Opus 5.5, medium | The roster opens itself from the office's app; a leader opens early (rule, Store, `rosters.openEarly`); the roster-length words in the rules and engine; D5's default tick (`js/access.js`). Rules lab, then the Architect's read | Yes |
| C | Step 6, screens | Sonnet 5.5, high | The join window; Me → Serving with each service; **Take a break** and **Stop**; the request line; the same on Departments, Offers to serve and Edit volunteering | No |
| D | Step 8 | Sonnet 5.5, high | The "no longer match" lines in the summary; the month bar and Roster settings for a longer roster | No |

B1a is safe to merge on its own after the full tests: it changes no data and no rule. B1b and B1c are two small rules pull
requests rather than one large one; each goes through the Rules lab and a read. If you would rather release the rules once, B1c
can ride on B1b, at the cost of a larger read.

### 10.9 Still open

| # | Question | Recommendation |
|---|---|---|
| 1 | **A break's end date:** optional, with **4 weeks**, **3 months** and **Until I say**? | Yes (10.3) |
| 2 | **People in two or more positions** are asked for each position on its own rhythm from the first roster after this is built, so their total may rise to what they chose. OK? | Yes, with a What's new line for the roster team (10.2, point 3) |
| 3 | **Pastors:** keep it as a tick that starts on, so a church can switch it off, or build it in with no switch? | Keep the tick (10.6) |
| 4 | **Should a Pastor who rosters also be told, with the reason, when someone can't make it?** | No. Keep the 7 December decision; an Administrator can add a particular Pastor under Settings → Church Services |
| 5 | **Which roster lengths to offer?** Month and quarter exist. Six months is asked for. Also two months, four months, a year? | Month, quarter, six months, a year. Others when a church asks |
| 6 | **First join starts at Monthly** (you had not answered; it was assumed). | Yes: it never overloads someone new, and they can raise it in one tap |
| 7 | **When someone stops or takes a break, are their draft places cleared by themselves**, or does the office tap to clear them? | By themselves, with a line saying what was cleared |
| 8 | **New churches start with draft rosters on** (assumed). | Yes. For a church with no rosters yet it is one write and changes nothing else (checked in `js/store.js` 274–286 and 1789–1806). The rest is for the simplify design |
| 9 | **Who answers a request to serve more:** the church office only (as today), or department leaders too? | The office only for now. Leaders too would cost about 400 bytes of rules we do not have to spare |

Not a question for this design, but still yours: the Firebase reads allowance. **Nothing here needs the paid plan.**

---

## 11. Gemini's findings of 19 December and this build

`docs/architecture/reviews/gemini-review-2026-12-19.md`. The build changes `js/store.js`, `js/roster.js`, `firestore.rules`
and `js/access.js`.

| Finding | Touches | For Opus |
|---|---|---|
| 1 Device keys shared between churches | `js/store.js` | **Pull request 621 must be merged first.** B1b edits the same file |
| 3 Phone numbers can be probed through `pinLogins` | `firestore.rules` (sign-in, not rostering) | A fix would spend rule size from the same small budget. Do not start it alongside B1b or B1c; measure again afterwards |
| 4 Very large files | `js/store.js`, `firestore.rules`, `js/mod-rosters.js` | Put the new pure functions in `js/serving.js` and `js/roster.js`, not in the Store or a screen |
| 5 Whole lists loaded at start | `js/store.js` (`plan()`) | This design adds no list and no read. Keep it so: nothing new in `plan()` |
| 7 Four files that must change together | `js/access.js`, `js/store.js`, `firestore.rules`, `tests/fake-firebase.js` | B1b and B1c change them together, with `tests/rules-rostering.mjs` and `tests/access.test.js` |
| 2 A script loaded three times; 6 Unescaped text | `index.html`; screens | Not these files. Step 6's new lines go through `esc()` |

---

## Appendix: draft rules (for Opus; what was counted in 6.3 and 10.7)

Plain keyboard characters only. `ranks()` and `okHow()` are shared by `skills` and `serveOffers`; the rest sits inside
`match /skills/{id}`.

```
function ranks() { return {'weekly': 1, 'fortnightly': 2, 'monthly': 3, 'occasional': 4, 'quarterly': 5, 'emergency': 6, 'break': 7}; }
function okHow(d) {
  let t = d.get('times', []);
  let a = d.get('at', {});
  let r = d.get('pause', {});
  return d.get('frequency', 'fortnightly') in ranks() && t is list && t.size() <= 12 && a is map && a.size() <= 6 && a.values().hasOnly(ranks().keys())
    && r is map && r.size() <= 7 && r.values().join('').matches('^[0-9-]{0,70}$') && t.concat(a.keys()).concat(r.keys()).join('').size() <= 800;
}

// inside match /skills/{id}
function noMore(a, b, i) { return a.keys().size() <= i || ranks()[a[a.keys()[i]]] >= ranks()[b[a.keys()[i]]]; }
function eases(now, was) {
  let a = now.get('at', {});
  let b = was.get('at', {});
  let t = was.get('times', []);
  return ranks()[now.get('frequency', 'fortnightly')] >= ranks()[was.get('frequency', 'fortnightly')]
    && (t.size() == 0 || (now.get('times', []).size() > 0 && t.hasAll(now.times))) && b.keys().hasAll(a.keys())
    && noMore(a, b, 0) && noMore(a, b, 1) && noMore(a, b, 2) && noMore(a, b, 3) && noMore(a, b, 4) && noMore(a, b, 5);
}
function ownChange(now, was) {
  return was.personId in myIds() && onlyChanges(['frequency', 'times', 'at', 'pause', 'updatedAt']) && okHow(now)
    && (positionData(was.positionId).get('signup', 'approval') == 'open' || eases(now, was));
}
allow update: if (rosterer() && okAt()) || (anyone() && ownChange(request.resource.data, resource.data));
allow delete: if rosterer() || mine(resource.data.personId);

// joinsTeam: 'at' and 'pause' join the allowed keys, and the two loose checks become okHow(d)
// serveOffers okAsk: 'at' and 'slot' join the allowed keys, plus
//   && okHow(d) && okStr(d, 'slot', 40) && okStr(d, 'note', 300)

// inside match /rosterPeriods/{ym} (10.5)
function opensOwn(ym, d) {
  return d.state == 'draft' && d.get('lastTeam', '') != '' && d.get('teams', {}).keys().hasOnly([d.lastTeam]) && rostersTeam(d.lastTeam)
    && ym > string(request.time.year()) + (request.time.month() < 10 ? '-0' : '-') + string(request.time.month());
}
allow create: if okPeriod(ym, request.resource.data) && (rosterer() || (anyone() && opensOwn(ym, request.resource.data)));

// rosterConfig okRosterMain (10.4)
//   d.get('rosterEvery', 'month') in ['month', 'two', 'quarter', 'four', 'half', 'year']
```

**For Opus to prove in the Rules lab before relying on this text:**

- that `map.keys()[i]` is accepted (the six checks do not depend on the order of the keys, only on visiting each one);
- that a record whose old `frequency` is a word not in `ranks()` (or `''`) is refused cleanly, so that person's change goes as
  a request; `Serving.tidy` never writes such a value;
- that the month comparison in `opensOwn` uses Firebase's own clock (UTC): at the very end of a month it may be a few hours
  behind South Africa, which only ever makes it stricter;
- the true compiled size, and the rule steps of a member's own change for the fourth person on a shared sign-in.
