# Roster conflicts, doubling up and serving at several services: the design

**Written by the Architect (Fable 5.2, effort high), 17 Dec 2026. A design only: nothing is built and no code, rule or test was changed.**
Checked against `main` at 0.158.2 (`5fab032`): `js/roster.js`, `js/serving.js`, `js/store.js` (`plan()`), `js/mod-rosters.js`,
`js/mod-me.js`, `js/mod-serve.js`, `js/mod-leave.js`, `js/leave-core.js` and `firestore.rules`. The owner's answers are in the project
document `claude/rostering-conflicts-answers-17-dec-2026.md`. This replaces section 13.4 of `teams-design.md` ("position clashes":
warn only, with Everyone / Staff only / Congregation only) and its step T8.

## The short version (for a phone)

1. **Every position can be doubled up unless you say two positions conflict.** A conflict is a pair of positions one person
   cannot do at the same service (Tea duty and Drums). An Administrator or Roster coordinator sets the pairs.
2. **Volunteers: Suggest never breaks a conflict.** A roster maker can still do it by hand, after an **Okay** on a warning.
3. **Employed staff: Suggest breaks a conflict only as a last resort,** when nobody else can fill the place.
4. **A short list of volunteers who are happy to cover.** An Administrator adds them. They are then treated like staff for
   conflicts. A volunteer sees that they are on it and can take themselves off. Nobody can add themselves.
5. **One service a day for volunteers, unless they say yes to more.** That is their own choice on Me. Staff may be scheduled at
   every service they signed up for. The covering list does not change this.
6. **"Staff" means employed staff everywhere on the roster:** the people set up as staff in Leave. A team leader, a Roster
   coordinator or an Administrator who is not employed is a volunteer here.
7. **Overcommitted warnings go to the department's leaders, the Roster coordinators and the Administrators,** even when the
   leader is the one flagged.
8. **Two things already work, so they cost nothing:** department leaders already receive every department's draft roster, and a
   volunteer's choice of services for each position is already stored.
9. **It costs about 170 to 260 bytes of rule size** (two yes-or-no boxes on a person's own record). Everything else needs no rule.
10. **One safety catch I added:** Suggest keeps working as it does today until an Administrator switches the new behaviour on.
    That gives time to set the conflicts first. One tap. Say if you would rather have no switch.
11. **Five build steps (T8a to T8e), after the Teams screens.** The first is Opus, with an Architect's read.

---

## The words

| Word | Means |
|---|---|
| **Conflict** | Two positions that one person cannot do at the same service. Set as a pair |
| **Doubling up** | One person in more than one position at the same service |
| **Staff** | Employed staff: someone set up as staff in Leave whose leave is tracked |
| **Volunteer** | Everyone else, whatever their access in the app |
| **Happy to cover** | A volunteer an Administrator has listed as willing to cover two conflicting positions when nobody else can. The owner's "whitelist"; that word is never on a screen |
| **Several services a day** | A volunteer's own yes to being scheduled at more than one service on the same day |

On screens the word is **conflict** (the owner's word since 17 Dec). The roadmap's "position clashes" is the same thing.

---

## 1. Today

| | What the code does now |
|---|---|
| Two positions at one service | **Suggest never gives one person two.** `blocker` in `autoFill` returns "already serving at this service". By hand it is allowed, and the person is then flagged "Rostered for two jobs at the same service" |
| Two services on one day | Nothing stops it. Suggest may place a volunteer at 8am and at 5pm on the same day if they chose both |
| Who is "staff" for the overcommitted flag | By access: Administrators, Pastors, Roster coordinators, Children's ministry (`STAFF_APP_ROLES`). They are never flagged |
| Who is employed | A person's record carries `staff` when they are set up in Leave (`js/mod-leave.js`). Leave's own "Administrator" category is for people whose leave is not tracked (`LeaveCore.tracksLeave`) |
| Which services a person serves at | Kept for each position: `skills/{person_position}.times` (empty means every service the position runs at). Me → Serving already offers a tick box for each service. The Serve page offers one service or all of them, not two of three |
| How often | One choice for each position (`frequency`), across the services chosen for it |
| What a department leader's phone holds | **Every department's scheduled positions, drafts included** (`plan()` asks for `assignments:all`; the rule allows `anyTeamLeader()`, "so clashes stay visible", decided 8 Dec). The people it knows are only its own department's list (`teamPools`: id, short name, positions, how often, days away as dates) |
| Who sees the overcommitted flag | Whoever has the roster open as its maker: the name flashes on the grid |

**A correction.** Earlier today I told the owner that letting department leaders see other departments' drafts "changes who sees
what" and needs rule size. That was wrong. It has been allowed since 8 Dec, and the leader's picker already says "{department} is
rostering them" in amber. Nothing changes there.

---

## 2. The rules, in one table

"At this service" means the same service on the same date.

| | A volunteer | A volunteer who is happy to cover | Employed staff |
|---|---|---|---|
| Two positions that do **not** conflict, at one service | Allowed. Suggest uses it only when nobody who is free that day can fill the place | The same | The same |
| Two positions that **conflict**, at one service: Suggest | **Never** | Only as a last resort | Only as a last resort |
| The same, by hand | A warning, then **Okay** | A warning, then **Okay** | A warning, then **Okay** |
| A second service on the same day: Suggest | **Never**, unless they said yes on Me | **Never**, unless they said yes on Me | Allowed, at the services they signed up for |
| The same, by hand | A warning, then **Okay** | A warning, then **Okay** | No warning |
| Flagged as overcommitted | Yes | Yes | Never |

- **Last resort** means: every place has first had its chance with people who are free, and with people who can double up
  without a conflict. Only then does Suggest look at staff and covering volunteers for whom the place conflicts. If even that
  fails, the place stays empty and the summary says why.
- **Who may give the Okay:** an Administrator and anyone who makes that roster: Roster coordinators, Pastors with the Manage
  rosters tick, and a department's leaders for their own department while they roster it. Also for themselves.
- **A conflict is between positions, in any departments.** Tea duty (Hospitality) and Drums (Music) can conflict.
- **A conflict never applies across services.** Tea duty at 8am and Drums at 5pm is not a conflict. Whether one person may be
  at both is the separate one-service-a-day rule.
- **The same position twice at one service** is never offered: one person fills one place.

### The owner's example, worked through

Conflicts set: **Tea duty** with Drums, Vocals, Guitar, Preaching, Welcoming duty. **Reading** with Prayer, Preaching, Sound desk.

| Who | Signed up for | What Suggest may do at one service | By hand |
|---|---|---|---|
| **Gary**, a volunteer (a department leader with Administrator access) | Tea duty, Reading, Prayer, Unlocking, Drums | Tea duty and Reading together: yes. Tea duty and Drums: **never**. Reading and Prayer: **never** | A roster maker (Gary included) can put him on Tea duty and Drums after **Okay** |
| **Gary once an Administrator lists him as happy to cover** | The same | As for Ben below | The same |
| **Ben**, employed | Drums, Preaching, Tea duty, Reading, Prayer, Sound desk | Tea duty and Reading. Drums or Sound desk as well only if nobody else can fill them, and the summary says so | **Okay** on the warning |
| **Mary**, a volunteer | 8am: Tea duty, Reading, Singing. 5pm: Welcoming, Prayer, Singing | Never at 8am and 5pm on the same day. Never Prayer at 8am or Reading at 5pm. Once she says yes on Me: both services on one day | A second service after **Okay** |
| **A staff member signed up as a Reader at 10am and 5pm** | | May read at both on one day | No warning |

---

## 3. Where each thing is kept

| What | Where | Why there | Rule bytes |
|---|---|---|---|
| **Conflict pairs** | On the two positions: `clash: ['<the other position's id>', …]`. A pair counts when either position names the other; the screen saves both | Every phone already reads positions. Whoever may change a position may already write any part of it (the rule has no list of fields) | **0** |
| **Employed staff** | A yes-or-no mark on the person's card, `employed: true` (`people/{id}`, in `CARD`, present only when true). It means exactly: set up in Leave (`staff`), and `LeaveCore.tracksLeave` says their leave is tracked – nothing else about Leave (not the category, start date or work days). **Kept by Administrators' and Pastors' apps only**, the two that hold `staff` (it lives in `details/{id}`): they set or remove it in the same save as the person's record (`putPerson`), and once a session put right any card that disagrees, quietly (no version, no Undo, no line in the log). The phone's own records only pick the cards that look wrong (they may be the older copy kept on the phone); each is checked with the database first, in one transaction that reads its card and staff details there, and only the mark and `_at` are sent (`update`, never the whole card) – nothing when the database already agrees, and a card gone from the database is skipped, never made again (step T8a-3: two reads for each card put right, none when every card agrees). Every other writer carries it as it is. `Store.staffIds()` reads `staff` on an Administrator's or Pastor's phone and the mark on every other one (Roster coordinators, Children's ministry, who already read people's cards); `RosterCore.staffIds` makes the choice, and the engine gets `staffIds`. Never copied to the directory, names, contacts or messages; on a department's list only as `s` | The phones that make rosters but don't hold `staff` must know it too (added in step T8a-2: the first build read `staff`, which a Roster coordinator's phone does not have) | 0: the own-record line doesn't name it, so a person can neither set nor clear it |
| **Happy to cover** | `serveDouble: true` on the person's own record | An Administrator may already change a person's record. The person's own phone already reads it, so they see it without a new read | see below |
| **Several services a day** | `serveMany: true` on the person's own record | The person's own choice, on a record they may already correct | see below |
| **What a department leader's phone needs to know about a person** | Three marks on that person's line in the department's list (`teamPools/{department}.people`): `s` staff, `d` happy to cover, `m` several services. Kept by the church office's app, as the list is today | A leader never reads people's records. The office may already write the list freely | 0 |
| **The switch** (section 8) | `rosterDouble: true` in the church's settings (`settings/church`) | The rules let an Administrator, and a Pastor who has the Settings tick, change settings (as nearly every setting); the screen offers the switch to Administrators. Every phone reads it; no list of fields | 0 |
| **Which services, which positions** | Already there: `skills.times` for each position | | 0 |

**Not stored:** that a double-up was made by hand. Suggest never creates a conflict for a volunteer, so one that is on the
roster was put there by a person, and `updatedBy` already says which leader. Nothing new is needed.

### The one rule change

In `match /people/{id}`, the line that lets someone correct their own record:

```
|| (mine(id) && onlyChanges([… 'appFirstSeen', 'noCelebrate', 'serveMany', 'serveDouble', 'updatedAt'])
    && request.resource.data.get('noCelebrate', false) is bool && request.resource.data.get('serveMany', false) is bool
    && request.resource.data.get('serveDouble', false) in [false, resource.data.get('serveDouble', false)])
```

- `serveMany`: the person sets it either way; it must be true or false.
- `serveDouble`: the new value is `false`, or the same as before. So a person can take themselves off and can never put
  themselves on. Administrators and Pastors change it through the branch they already have (`manager()`); the screen offers it to
  Administrators only.
- Measured with `tools/rules-size.mjs` on a scratch copy: **+49 tokens, about 263 bytes.**
- **A smaller version: +31 tokens, about 166 bytes.** The app stopped using `noCelebrate` on 28 Nov 2026 (`js/celebrate.js`), but
  the rule still lists and checks it. Taking it out here pays for a third of the change. T8a checks that no screen still saves it
  before removing it.
- Nothing else in the rules changes. No new collection, no new function on the database level, no new look-up.

---

## 4. The roster engine (`js/roster.js`)

Pure and tested, as today. **With the switch off, Suggest gives exactly today's answers:** every existing test in
`tests/roster.test.js` that runs `autoFill` passes unchanged.

### 4.1 New and changed

| Function | What |
|---|---|
| `conflict(positions, a, b)` (new) | True when either position's `clash` names the other |
| `flexOf(data, personId)` (new) | `{ staff, cover, many }`: from `data.staffIds` and the person's `serveDouble` and `serveMany`, or from the marks on a department's list |
| `blocker` in `autoFill` | "Already serving at this service" is replaced, when the switch is on, by three checks: (1) already in **this** position at this service; (2) holds a position at this service that conflicts with this one: a firm no for a volunteer, a soft no for staff and covering volunteers; (3) has a place at another service that day, and is neither staff nor `many`. Every scheduled position counts, other departments' drafts included, as the picker already does |
| `autoFill`, the order for one place | First people with no place that day. Then people who would double up without a conflict, or who serve at another service that day and may. Within each, today's fair order. After every place and the learners have had their chance: **the last-resort pass**, which offers each place still empty to staff and covering volunteers whose only obstacle is a conflict. Reason on the scheduled position: "Nobody else was free. Also on {other} at this service." What is still empty is a gap, with each person's reason ("Gary: Drums conflicts with Tea duty") |
| `autoFill` gives back | One more list, `doubles: [{ serviceId, personId, positions, conflict }]`, so the summary can name every double-up it made |
| `candidates` (the picker) | A conflict is **red with `ask: 'conflict'`** either way: the screen still offers the person, and asks for the Okay. A second service not agreed to is **red with `ask: 'day'` only while the switch is on**; switched off it is the amber warning with the reason ("At more than one service on one day, and hasn't said yes to that") and no Okay, because Suggest itself still does it freely then. A double-up without a conflict is amber: "Also on Reading at this service". The rest as today |
| `check` (before publishing) | One amber line for each conflict on the roster, whoever holds it, and one for each volunteer at more than one service on a day without having said yes. They never stop publishing |
| `overcommitted` | Staff means `staffIds` (employed), no longer the access roles. Reasons: on two positions that conflict; at more than one service on a day without having said yes; the same position again sooner than they asked. **"Rostered for two jobs at the same service" goes**: doubling up is allowed unless a conflict is set. Two services on one day count once for "how often" |
| `coverFor` (who may take a place) and the replacement chain | The same checks. A volunteer is never offered a place that conflicts for them or a second service they have not agreed to. Staff and covering volunteers are not offered a conflicting place by the chain either: only Suggest's last resort and a roster maker do that |
| `teamPool`, `fromPool` | The three marks, out and back in |
| `placeGroup` (Serving together) | Uses `blocker`, so families and friends follow the same rules with nothing more to write |

### 4.2 Decisions inside the engine, said plainly

- **"How often" counts days, not services.** A weekly singer who sings at 8am and 5pm on one Sunday has served once that week.
- **A learner's place counts like any other** for conflicts and for one service a day.
- **Suggest is greedy, one place at a time, as it is today.** It can leave a place empty that a cleverer search would fill. The
  summary and the picker let a person put it right. A search over the whole roster is not designed here.
- **No limit on how many positions one person may hold at a service,** other than conflicts. Suggest only doubles someone when
  nobody free can fill the place, so it stays rare. A limit ("no more than two") would be a new setting; the roadmap already
  lists "Volunteers set their own limits".

### 4.3 Teams (`teams-design.md`)

- A seat is `cant` when the member holds a position at that service that conflicts with the seat (a volunteer), or has a place
  at another service that day and has not said yes to more. The team then follows its own "If someone is away" choice.
- **A team that serves at two services** (Q5) puts its members at both on its Sunday. A volunteer who has not said yes to
  several services is `cant` at the second. The team's card and the New team window flag it in amber: "Sipho hasn't said he is
  happy to serve at more than one service a day. Band A serves at 8am and 10am." Sipho ticks it on Me, or the team serves
  without him at the second service.
- **Two seats in one team that conflict:** the New team window asks for the same **Okay**. After that the team is placed as it
  was set up.

---

## 5. Who may do what, and who sees what

| | Who |
|---|---|
| Set which positions conflict | Whoever may change positions today: Administrators, Roster coordinators, Pastors with the Manage rosters tick |
| Switch the new Suggest behaviour on | Administrators |
| Add someone to "happy to cover" | Administrators (the rules also let Pastors change a person's record, as today; the screen offers it to Administrators only) |
| Take yourself off it | The person |
| Say yes or no to several services a day | The person. Administrators and Pastors can change it for them, as any detail |
| Give the Okay | An Administrator and any roster maker, for anyone including themselves |

| | Who sees it |
|---|---|
| Which positions conflict | Everyone who reads positions (everyone signed in). It names no person |
| That someone is employed staff, happy to cover, or serves at several services | The person; Administrators, Pastors, Roster coordinators and Children's ministry (who read people's records today); and a department's leaders, as three marks on their own department's list. No other volunteer |
| Leave | Unchanged. A leader's phone learns "staff: yes" and nothing about leave |

**Privacy (POPIA).** Two new yes-or-no boxes about a person's own serving. Purpose: making rosters. Basis: the person's own
choice for several services; for happy to cover, the church's legitimate interest in filling the roster, with the person told on
Me and able to withdraw in one tap. Kept on the person's record, so Version history shows who changed it and when. Not special
personal information. T8a adds them to `docs/POPIA.md`, "Rostering".

---

## 6. Limits

| | |
|---|---|
| **Rule size** | About 263 bytes, or about 166 with `noCelebrate` removed. Allowance: **300**. It goes after step N2b of "One shape for notes", when the estimate is near 241,600, so room is not in question |
| **Rule steps** | The own-record path is not one of the measured paths. T8a adds it to `tools/rule-steps.mjs`: the fourth person on one sign-in ticking "several services" |
| **Look-ups** | None added |
| **Reads** | None on an ordinary day. Positions, a person's own record, the settings and a department's list are all read today |
| **Writes** | Setting a conflict: 2 (both positions). A volunteer's tick: 1, and later 1 for each department list they are on, when a church office phone next opens Rosters (as a change of "how often" does today) |
| **A leader's list can be a little behind** | A tick made on Me reaches a department leader's phone when the church office's app next refreshes that list. Until then the leader's Suggest is stricter than it need be, never looser, for "several services". For "happy to cover" taken off, it can be looser for that while: the check before publishing on the office's phone catches it |

---

## 7. Screens

Every screen follows the layout rules in `CLAUDE.md`. The step that builds them (T8c) says where each goes in its first reply,
before coding, and checks each at 390px in English, isiXhosa and Sesotho.

### 7.1 Setting conflicts
- **In a position's window** (Rosters → Departments, tap a position): **Conflicts with**, then the church's other positions as
  chips, grouped by department. Tap to set, tap again to clear. Saved as you go, on both positions.
- **One place to see them all:** a **Conflicts** panel on Rosters → Departments, under the departments. Each pair once ("Tea duty
  and Drums"), with ⋯ to remove. When there are none: one friendly line and the main button, **Add a conflict**.
- At the top of that panel, for Administrators, the switch of section 8 and the **Happy to cover** list: names as chips, a
  find-someone box to add, tap a chip to remove. Underneath: "They are told on their Me page and can take themselves off."

### 7.2 Me → Serving
- **By service**, above the positions: "8am: Tea duty, Reading, Singing. 5pm: Welcoming, Prayer, Singing." Tapping a service
  opens the same change window as today.
- One switch: **I'm happy to serve at more than one service on the same day.** Off unless they turn it on. Underneath: "Off: you
  are only ever scheduled at one service a day."
- For staff the switch is not shown. One line instead: "As staff you may be scheduled at each service you chose."
- When listed as happy to cover: "The church office listed you as happy to cover two positions that conflict, when nobody else
  can. **Take me off**". It asks once: "Take yourself off? Only the church office can put you back on." Then it saves, and **no Undo
  is offered to the person** (`History.mayUndo`: a change to `serveDouble` is undone only by an Administrator or a Pastor; the rules
  never let a person put themselves back on). For an Administrator, Undo works as for any change.

### 7.3 Serve (joining)
- The services are chips, and more than one can be chosen (today: one or all). No change to what is saved.

### 7.4 Making the roster
- **The picker:** a person with a conflict shows in red with the reason and stays tappable. Tapping asks: "Tea duty and Drums
  conflict. Put Gary on both at 10am?" **Okay** / **Cancel**. The same for a second service: "Mary is already serving at 8am that
  day and hasn't said yes to more than one service."
- **After Suggest:** the summary lists every double-up it made, and each last resort in words: "Ben is on Tea duty and Drums at
  10am. They conflict; nobody else was free."
- **The grid:** a small mark on a name that holds conflicting positions.
- **The check before publishing** lists, in amber: each person holding two positions at one service that conflict, in any
  departments (`greenLight.twice`, step T8a-2: a double-up without a conflict is not listed and doesn't stop "Everything looks
  good"); and each volunteer at more than one service on a day without their yes (`check()`'s `day` lines, which T8c adds to the
  window). Neither stops publishing.

### 7.5 Being told
- **To do**, and after step N2a a note in Messages worked out on the phone (never stored): "3 people may be overcommitted on the
  January roster". It opens the roster with those names marked. For Administrators, Roster coordinators, and the leaders of the
  departments those people serve in. A leader who is flagged still gets it.
- It follows the rule of `one-shape-notes-design.md` section 2.4: their phones already hold the roster, so nothing is sent.
  Once phone notifications are built, a worked-out note does not make a phone buzz.

---

## 8. The day it arrives: the switch

Today Suggest never gives one person two positions at one service. Under the new rules it may. If that began the moment the
update landed, the first Suggest could double people up before anyone had set a conflict.

So: **Suggest follows the new rules only once an Administrator switches them on** (Rosters → Departments → Conflicts): "Let
Suggest give one person more than one position at a service. It will never break a conflict for a volunteer, and it keeps
volunteers to one service a day unless they said yes to more."

| | Switch off (as it arrives) | Switch on |
|---|---|---|
| Suggest | Exactly as today | The rules of section 2 |
| Setting conflicts, the lists, the tick on Me | Work | Work |
| By hand, a conflict | The **Okay** (`ask: 'conflict'`) as soon as a conflict is set | The same |
| By hand, a second service on one day | The amber warning with the reason; no Okay (Suggest does it freely too) | Red, with the **Okay** (`ask: 'day'`) |
| The overcommitted flag | The new reasons and the new meaning of staff | The same |

It costs no rule size. **If the owner would rather have no switch,** T8c leaves it out and the new rules apply to everyone from
that release.

**What people will notice even with the switch off:** Roster coordinators, Administrators and Pastors who are not employed can
now be flagged as overcommitted, and employed staff with ordinary access no longer are.

---

## 9. The test list

E engine (`tests/roster.test.js`), S store, R rules (`tests/rules.test.mjs` on the emulator and the copy), V screens (`tests/app/rostering.js`, `roles.js`).

1. E Switch off: every existing `autoFill` test passes unchanged.
2. E Switch on, no conflicts: a place is filled by someone free that day before anyone doubles up; when nobody is free, a volunteer already at that service takes a second position.
3. E Tea duty and Drums conflict: a volunteer on Tea duty is never given Drums at that service, and is given Reading.
4. E A conflict named on one position only still counts. The same two positions at different services never conflict.
5. E Staff: not given a conflicting position while a volunteer can fill it; given it in the last-resort pass when nobody can; the reason says so; `doubles` lists it.
6. E A volunteer with `serveDouble` behaves as staff for conflicts, and as a volunteer for one service a day.
7. E Nobody can fill it at all: the place is a gap, and the reasons name the conflict.
8. E A volunteer signed up at 8am and 5pm is never given both on one day; with `serveMany`, may be; staff may be without it.
9. E Mary: Prayer only at 5pm and Reading only at 8am are respected.
10. E Another department's draft counts: a leader's Suggest never gives a volunteer a place that conflicts with a draft elsewhere.
11. E The marks on a department's list give the same answers as the full records.
12. E `overcommitted`: an employed person with ordinary access is not flagged; a Roster coordinator who is not employed is; two services on one day are not "sooner than they asked"; a hand-made conflict is flagged for a volunteer, covering or not, and not for staff.
13. E `check`: an amber line for each conflict and each unagreed second service; publishing is not stopped.
14. E `candidates`: `ask` is `conflict` or `day`; amber for a double-up with no conflict.
15. E `coverFor`: a volunteer is never offered a conflicting place or an unagreed second service.
16. E Serving together: a family is not placed where one member's place would conflict.
17. E Teams (once built): a seat is `cant` for a conflict and for a second service; a two-service team flags a member who has not said yes.
18. S The Store's `staffIds`: set up in Leave with leave tracked: yes; Leave's Administrator category: no; removed or left: no.
19. S The department lists are rewritten with the marks when a mark changes, and not otherwise.
20. R A person sets and clears `serveMany` on their own record; a value that is not true or false is refused.
21. R A person changes `serveDouble` from true to false; from false or missing to true is refused; an Administrator sets it.
22. R A person cannot change either box on someone else's record. Everything a person may correct today still works.
23. R If `noCelebrate` leaves the rule: a record that still holds it can be corrected by its owner.
24. R Rule steps for the fourth person on one sign-in ticking "several services".
25. V A position's window: set and clear a conflict; both positions show it; the Conflicts panel lists each pair once.
26. V The switch and the Happy to cover list show to Administrators only.
27. V Me → Serving: by service; the switch; staff see the line instead; **Take me off** asks once and offers the person no Undo (an Administrator's Undo works).
28. V Serve: two of three services can be chosen.
29. V The picker: **Okay** puts the person on; **Cancel** does not; a department leader may do it for their own department and for themselves.
30. V After Suggest: the double-ups and last resorts are listed.
31. V To do shows the overcommitted line to an Administrator, a Roster coordinator and the department's leader (flagged or not), and to nobody else.
32. V Everything above at 390px in English, isiXhosa and Sesotho.

---

## 10. The build steps

After the Teams screens (T6 merged) and after step N2b of "One shape for notes". Each prompt opens with its step line and card.

| Step | Who | What | Rules? | Architect's read |
|---|---|---|---|---|
| **T8a** `roster-conflicts-data` | Opus 5.5, high | The engine, the Store, the one rule change. Nothing people can see, except who is flagged | Yes | **Yes** (T8b) |
| T8b `roster-conflicts-read` | Fable 5.2, high | Read T8a and merge it if safe | – | – |
| **T8c** `roster-conflicts-screens` | Sonnet 5.5, high | Every screen in section 7, the switch, To do | No | Not needed |
| T8d `roster-conflicts-words` | Haiku 5.5, medium | The words check, on T8c's branch | No | Not needed |
| T8e `roster-conflicts-help` | Sonnet 5.5, medium | Help, the setup tool, website, brochures, slides | No | Not needed |

**Why after Teams, not before.** T2 and T8a both rewrite the heart of Suggest, so they cannot overlap; the Teams prompts are
ready and its rule size is already counted; and a team's seats must obey conflicts, which is simplest when teams exist. It can
go first if the owner wants it sooner: with T8a before T2 the two together end 50 to 150 bytes under the stop sign, and T2 reads this
design.

### T8a: the prompt

**Step T8a (roster-conflicts-data): conflicts between positions, employed staff, happy to cover and one service a day, in the roster engine, the Store and one rule. Run at Claude Opus 5.5, effort high.**

```
Thread: roster-conflicts-data
Parent: roster-conflicts-design
Needs first: teams-words, one-shape-notes-2b
Not at the same time as: rostering-easier, anything that edits firestore.rules
Branch: roster-conflicts-data
Architect read before merge: yes
Rules queue: 9
```

> Say which model and effort you are running at, and stop if this session is weaker than Opus 5.5. Read `CLAUDE.md`, "Ground rules
> for every step" in the project document `claude/rostering-easier-prompts.md`, all of
> `docs/architecture/handover/roster-conflicts-design.md` (sections 2 to 6 and 9 are yours), and sections 3 and 13 of
> `teams-design.md`. Work on branch `roster-conflicts-data` from the latest `main`.
>
> 1. **`js/roster.js`** (pure; tests first in `tests/roster.test.js`): section 4. The new behaviour of `autoFill` only when
>    `data.rosterDouble` is true; with it false or missing, every existing test passes unchanged. `STAFF_APP_ROLES` goes:
>    staff is `data.staffIds`. Tests 1 to 17.
> 2. **`js/store.js`:** `staffIds` (a person with `staff` whose Leave category tracks leave: ask `LeaveCore.tracksLeave`, never
>    copy its rule); the engine's data carries `staffIds`, `rosterDouble` from the church's settings, and each person's
>    `serveMany` and `serveDouble`; `setConflict(a, b, on)` saves both positions in one batch; `setServeMany(on)` for the
>    signed-in person; `setServeDouble(personId, on)` (an Administrator adds; the person themselves only removes); the department lists
>    (`teamPools`) carry the marks `s`, `d`, `m` and are rewritten when one changes. Check what waits offline (`Offline.WAIT`) and
>    that Version history names the two new boxes in plain words. Tests 18 and 19.
> 3. **`js/access.js`:** `rosters.conflicts` (who may change positions today), `rosters.cover` (Administrators), `rosters.okay`
>    (an Administrator, the church office, and a department's leaders for a department they roster). Screens ask only these.
> 4. **`firestore.rules`**, with the copy in `tests/fake-firebase.js` and the tests: the change in section 3, and nothing else.
>    Take `noCelebrate` out of that line only after checking that no file in `js/` still saves it. Tests 20 to 24. Plain keyboard
>    characters only.
> 5. **`docs/POPIA.md`**, "Rostering": the two boxes, and that a department's leader sees three marks and nothing about leave.
> 6. **Demo data** (`js/sample.js`): the owner's example. Tea duty and Reading with their conflicts; one employed person, one
>    volunteer on several positions, one volunteer at two services.
>
> **Prove and report:** the size before and after (`node tools/rules-size.mjs`; the design measured +49 tokens, or +31 without
> `noCelebrate`; **stop and tell the owner if it would add more than 300 bytes**); the true size from the Rules lab;
> `tools/rule-steps.mjs` for the new path and every existing path at or below `main`'s; that a church with the switch off gets
> the same suggestions as before, on the demo data, month by month.
>
> **Finish.** Raise the last version number, run `node tools/stamp-files.js`, update `docs/CHANGELOG.md` and `docs/ROADMAP.md`.
> One What's new line for people who make rosters: who is now flagged as overcommitted. List what the screens can call in
> `docs/architecture/handover/roster-conflicts-screens-sonnet.md` (the function, what it gives back, which `Hub.can` to ask).
> Run the full browser test. **Open the pull request; do not merge it.** End its description with:
>
> ```
> Thread: roster-conflicts-data
> Architect read: needed
> ```
>
> Add `Depends on: #…` only for a pull request it needs that is still open. Save `claude/roster-conflicts-data-status.md` to the
> project: what was built, what was done differently and why, the rule size and steps, the reads and writes.

### T8b: the Architect's read

**Step T8b (roster-conflicts-read): read T8a's pull request and merge it if it is safe. Run at Claude Fable 5.2, effort high.**

```
Thread: roster-conflicts-read
Parent: roster-conflicts-data
Needs first: roster-conflicts-data (pull request open)
Branch: (none: a read)
Architect read before merge: this is the read
```

> You are the Architect. Say which tier and effort you are running at. Read `docs/architecture/handover/roster-conflicts-design.md`,
> `claude/roster-conflicts-data-status.md` and the pull request.
>
> **Check, with your own requests in the Rules lab or the emulator:** a person sets and clears `serveMany`; cannot set
> `serveDouble`; can clear it; cannot touch either on another person's record; an Administrator sets both; every own-record
> correction that worked before still works; nothing else in the rules moved (compare the tokens with `main`'s, in order).
> **With your own made-up data:** the owner's example (Gary, Ben, Mary) gives the table in section 2; switch off gives `main`'s
> suggestions; a leader's Suggest respects another department's draft; staff means employed.
> Size, steps, reads and writes within section 6.
>
> **Safe:** write `claude/roster-conflicts-read-fable.md`, then merge once every check is green and the branch has the latest
> `main`; confirm the merge printed "released rules". **Not safe:** write exactly what to change, with a fix prompt for Opus
> (effort high), and stop. Tell the owner: *Safe / Needs a small fix / Needs attention*, one line for each check.

### T8c: the prompt

**Step T8c (roster-conflicts-screens): the screens for conflicts, happy to cover, several services a day, the Okay, and being told. Run at Claude Sonnet 5.5, effort high.**

```
Thread: roster-conflicts-screens
Parent: roster-conflicts-design
Needs first: roster-conflicts-data
Not at the same time as: rostering-easier, anything that edits js/mod-rosters.js or js/mod-me.js
Branch: roster-conflicts-screens
Architect read before merge: no
```

> Say which model and effort you are running at. Read `CLAUDE.md` (screen layout), "Ground rules for every step" in
> `claude/rostering-easier-prompts.md`, sections 2, 7 and 8 of `docs/architecture/handover/roster-conflicts-design.md`, and
> `docs/architecture/handover/roster-conflicts-screens-sonnet.md`. Work on branch `roster-conflicts-screens` from the latest `main`.
> **In your first reply, before coding, tell the owner where each new piece goes** and wait for a yes.
> **Do not change `firestore.rules`, `js/store.js`, `js/access.js` or `js/roster.js`.** If something seems to need one, stop and say so.
>
> Build section 7, every part, and the switch of section 8 **[Claude: leave the switch out here if the owner said no switch]**.
> Only through the data layer and `Hub.can`. The word on screens is **conflict**; never "clash", "whitelist" or "congregation".
> The To do line for Administrators, Roster coordinators and the leaders of the departments concerned; and the same as a
> worked-out note through `js/notes.js`.
>
> **Tests:** 25 to 32 of section 9. Count the taps: setting one conflict is 3 (a position, **Conflicts with**, a chip); an Okay
> is 2.
>
> **Finish.** A new feature: raise the middle version number, run `node tools/stamp-files.js`, and do what `CLAUDE.md` asks when
> the middle number goes up. What's new: one line for people who make rosters, one for volunteers (the switch on Me). A Did you
> know? tip. The five main languages; list every new English line in `docs/architecture/handover/roster-conflicts-words.md`. One
> help answer now, **"What is a conflict between positions?"**; the rest is T8e. Run the full browser test. **Open the pull
> request and do not merge:** T8d comes next on the same branch. End its description with `Thread: roster-conflicts-screens` and
> `Architect read: not needed`. Save `claude/roster-conflicts-screens-status.md` to the project, and tell the owner in plain
> English what people will see.

### T8d: the words

**Step T8d (roster-conflicts-words): check every new line in the five main languages. Run at Claude Haiku 5.5, effort medium.**

```
Thread: roster-conflicts-words
Parent: roster-conflicts-screens
Needs first: roster-conflicts-screens (pull request open)
Branch: roster-conflicts-screens
Architect read before merge: no
```

> Say which model and effort you are running at. Check out `roster-conflicts-screens`. Read
> `docs/architecture/handover/roster-conflicts-words.md` and the "Languages" ground rule in `claude/rostering-easier-prompts.md`.
> For each English line: it is in the right `js/i18n/<area>.js` with Afrikaans, isiZulu and isiXhosa, and in `js/lang/st.js`.
> Never read a whole language file: find a neighbour with grep. One word for **conflict** in each language, the same on every
> line; never an English word copied in. List every isiZulu, isiXhosa and Sesotho line you add or change in
> `docs/architecture/handover/roster-conflicts-fluent-review.md`. The other 21 files in `js/lang/`: add nothing. Run
> `node tests/i18n.test.js`, `node tests/versions.test.js` and the quick tests, then `node tools/stamp-files.js`. Push to the same
> branch. Merge when every check is green and the branch has the latest `main`. Save `claude/roster-conflicts-words-status.md`.

### T8e: help and the selling points

**Step T8e (roster-conflicts-help): help answers checked against the screens, the setup tool, website, brochures and slides. Run at Claude Sonnet 5.5, effort medium.**

```
Thread: roster-conflicts-help
Parent: roster-conflicts-design
Needs first: roster-conflicts-words
Branch: roster-conflicts-help
Architect read before merge: no
```

> Say which model and effort you are running at. Open each screen in the demo first and use its exact words in **bold**. Never
> describe anything that is not built. In `docs/help/rosters.md`, `serve.md` and `me.md`, answer: **What is a conflict between
> positions?** **How do I set one?** **Why won't Suggest put someone on two positions?** **Can I put someone on two positions
> that conflict?** **Who counts as staff on the roster?** **What does "happy to cover" mean, and how do I take myself off?**
> **Can I serve at more than one service on a day?** **Who is told when someone may be overcommitted?** Then the setup tool
> (`site/setup-kit.js`: a `GROW` item with `since`), the website, the three brochures (one short sentence where rostering is a
> selling point; the "Sundays that run smoothly" panel is full, so run the Browser B parts first), the slides, and a pointer in
> `docs/ROSTERING-PLAN.md`. Run `node tests/help.test.js`, `node tests/setup-kit.test.js`, `node tests/versions.test.js` and the
> quick tests. Merge when every check is green and the branch has the latest `main`. End the description with
> `Thread: roster-conflicts-help` and `Architect read: not needed`. Save `claude/roster-conflicts-help-status.md`.

---

## 11. The owner's decisions, as recorded

| | Decision (17 Dec 2026) |
|---|---|
| Staff | Employed staff (set up in Leave), everywhere on the roster. Everyone else is a volunteer, whatever their access |
| The default | Every position can be doubled up unless a conflict is set |
| A conflict | Within one service. Suggest never breaks it for a volunteer; a roster maker may, after **Okay** |
| Staff and conflicts | Suggest avoids them and breaks one only as a last resort. If even that fails: empty, and say so |
| Happy to cover | An Administrator adds. Treated like staff for conflicts only. The person sees it and can take themselves off; nobody adds themselves |
| Several services a day | Never by Suggest for a volunteer unless they said yes. Staff: allowed, with no way to opt out. By hand: the same **Okay** |
| Who gives the Okay | An Administrator and any roster maker (a department's leaders for their own department), also for themselves |
| How often | One choice for each position, across its services ("once a month overall"), as today |
| Overcommitted | Staff are never flagged. Told: the department's leaders, Roster coordinators and Administrators, also a leader who is flagged |
| Drafts | Department leaders see other departments' drafts (already so) |
| Sign-ups | By service: which services, and which positions at each (already stored; the screens make it plain) |

**Four things I decided, which the owner may overrule:**

1. **The switch** of section 8.
2. **Someone in Leave's "Administrator" category** (set up only to manage Leave; no leave of their own) counts as a volunteer,
   because the owner's words were "those who can have leave assigned to them".
3. **Who may set conflicts:** whoever may change positions today, not Administrators alone. Limiting it to Administrators would
   cost rule size.
4. **Conflicts are built after the Teams screens.**

**"How often at each service"** (Steps 2 and 4 to 6 of `claude/rostering-easier-prompts.md`) is a different job: a different
"how often" at each service for one position. The owner's "once a month overall" means this design does not need it. It stays on
the list until the owner says to drop it.

---

## 12. What I could not check

- **Nothing was built, compiled or run.** The rule figures are token counts on a scratch copy; the Rules lab gives the true size.
- **Rule steps** for a person correcting their own record: never measured.
- **Whether Version history, the offline queue and the Usage counts need a line each** for the two new boxes. T8a checks.
- **How many people at Christ Church Howick are in Leave's "Administrator" category** or are set up in Leave without being
  employed. If any, they count as staff or not by the rule in section 11, point 2.
- **That every roster maker's picker goes through `RosterCore.candidates`.** I read the leader's picker (`js/mod-rosters.js`
  1713 to 1720) and the grid's use of `overcommitted` (980, 1060), not every window.
- **The greedy order of Suggest** against a real month: it may leave a place empty that a person can fill by hand in one tap.

---

## What must not change

- With the switch off, Suggest's answers. With it on or off: Draft, Ready and Published; who sees a draft; nobody told before
  publishing; **Yes**, **Yes to all**, **I can't make it**; the replacement chain's 3 people and 24 hours.
- Serving together and keep apart. Learners never count toward the number a position needs.
- A department's leader never reads people's records, contact details, leave, or a reason for being away.
- Nobody but the person, an Administrator or a Pastor changes the two new boxes, and a person can never list themselves as
  happy to cover.
- The rules refuse nothing new on the roster itself: a conflict is stopped by the app, and a roster maker can always overrule it.
- The words: schedule, request, scheduled position, the church office, department, team. Never "turn" on a screen.
