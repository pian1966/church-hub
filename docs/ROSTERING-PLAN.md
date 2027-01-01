# Volunteering and rostering – the plan (decided 7 December 2026)

> **Where it stands (24 Dec 2026):** the "easier rostering" steps are built up to the confirmations (People and positions, the Getting started card, Make a roster, the Rosters summary, Fill the gaps, the publish check, windows that ask first), and the help pages and both manuals describe them. **Not built yet:** telling the church office whenever someone stops serving, also with no coming places (step 11b).

> **Wording (15 December 2026, 0.154.2):** on screen, in messages and in Help, what this plan calls a **team** is now a **department**
> (Rosters → Departments), a **team leader** is a **department leader**, "the roster team" is **the church office**, and "Ask the whole
> team" is **Ask everyone in this position**. The code keeps its old names (`teams`, `teamId`, `#/rosters/teams`). The lines below are
> the history of the decisions and still use the old word; where one quotes a screen, read it with the new words. "Team" is kept for a
> group of people who always serve together (not built yet). See `docs/architecture/handover/departments-design.md`.

> **Teams (18 Dec 2026, 0.159.3):** people who serve together in one department, such as a band, taking turns by themselves, are designed in `docs/architecture/handover/teams-design.md` and built (steps T2 to T7); their help answers are on the Rosters, Serve and Me help pages. A team is a *lineup* in code and is not a department or a Serving together group.

One roster engine, two ways of working: the **office** rosters everyone, or **team leaders** roster their own teams. Nobody hears anything
until the roster is **published**. Most of the engine already exists (`js/roster.js`); Phase 1 adds the publishing steps, safe per-team leader
permissions, a proper decline flow and a Serve page. The owner answered all eight open questions on 7 December 2026 (see "Decisions").
Mock-up screens were reviewed with the owner; they are not kept in the repository.

## Already built – reuse, never rebuild
| Already working | Where | Use |
|---|---|---|
| Fair auto-fill, together/apart groups, plain-English reason | `js/roster.js` `autoFill` | The only scheduling engine; leaders and the office both call it |
| Away dates, `check()` clashes, `overcommitted()` (staff excluded), `awayReason()`, `neededFor()`, `byPerson()` | `js/roster.js` | Also drive the green/amber/red candidate list |
| Accept/decline, cover requests (`serveSwaps`), "Are you away?" (`awayAsks`), who is serving with you (`crews/{serviceId}`) | `js/mod-rosters.js`, rules | Kept as they are |
| Offers to serve (`serveOffers`) | `js/mod-me.js`, `js/mod-rosters.js` | Move to a Serve page |
| Roster messages: ask, remind, declined, covered, cover, off, awayask | `js/messages.js`, `settings.rosterTeam` | Get a draft gate and targeted updates |

Three facts shape the plan:
- **Nothing is held back today.** `+ Add someone` in `pick()` messages at once, so adding a person to four Sundays sends four notices.
- **Any partner can read who serves where** (`crewView`). A draft kept in the same collection would be visible to every partner, so "draft" needs a
  real rule, not just a hidden button.
- **`crews` is taken** as a collection name; new rotating-team features must use another name.

## The volunteer journey
1 Discover (Serve page) → 2 Offer (Offer to join / Ask to join) → 3 Train (trainee flag now, workflow in Phase 3) → 4 Say when (away dates now; richer
availability in Phase 2) → 5 Roster (leader or office; everything stays Draft) → 6 Ready (leader marks their team ready) → 7 Green light (coordinator or
Administrator checks all teams and publishes; one message each) → 8 Answer (one-tap Yes / "I can't make it") → 9 Late changes (tell only those affected)
→ 10 Remind (Phase 3) → 11 Sunday (Who's serving today, later) → 12 Care (counts only: over-use, late declines, thin teams).

## Keeping it clean and simple (applies to every screen)
1. One question per screen, one main button per card. 2. Defaults filled in. 3. Say what happens next ("Sipho says yes first."). 4. Three choices at most.
5. Plain words, verbs first: Yes, I can't make it, Ask, Offer to join. Never "decline", "skill", "slot" or "safeguarding" in front of a volunteer.
6. Colour means one thing: green yes/free, amber needs a look, red a problem. Volunteers see green and amber only. 7. Never show a volunteer another
volunteer's reasons or fatigue. 8. Room for longer languages (Afrikaans, isiZulu, isiXhosa, Sesotho): buttons wrap, check in the longest language.
9. Phone first for volunteers, grid for leaders.

Tap budget (release targets, counted from opening Me or the message): accept a request 1; accept a month 1; can't make it and someone takes my place 3 (changed 18 Dec 2026, 0.160.5: **I can't make it** no longer lists who is free: a team that tells its leader is one sentence, the note and **Send**; a team that asks the whole team offers **Ask everyone in this position** or **Just tell my leader**; the next free person's window is as before);
can't make it, just tell my leader 2; offer to join an open team 3; add days away 3 (3 is for ticking service days; a longer time away needs its two dates); swap two scheduled positions 4.
Before release, show the screens to three volunteers who are not on the roster team and ask "How would you say you can't come?" and "How would you
offer to help with tea?". If anyone hesitates more than five seconds, rewrite the screen.

## Phase 1 – one release, five pieces
Anything touching publication state, `allowLeaderPostPublishEdits`, team leaders or trainees changes four things together: `js/access.js`,
`firestore.rules`, `plan()` in `js/store.js` and `tests/fake-firebase.js` (with `tests/rules.test.mjs`). Nothing ships with one of the four missing.

**Brief conflict, resolved.** The brief's Phase 1 has leaders edit their team and mark it ready; its Phase 3 has full per-team leader permissions.
Marking a team ready is impossible without a per-team leader, so Phase 1 builds the foundation (leaders per team, own-team editing, mark ready,
post-publish edits when allowed). Phase 3 adds trainee sign-off by leaders, the profile tag, the "all team leaders" group and planning deadlines.

### The per-team switch: who rosters each team
`teams/{id}.rosteredBy` = `office` (default) or `leaders`. Changed by Administrators, Pastors and Roster coordinators under **Rosters → Teams**.
Two choices, not three (coordinators and Administrators can always edit every team, so "both" would blur who is responsible). Enforced in the rules:
a leader can create or edit turns only in a team set to `leaders`. A team with no leader works as the office-run roster does today. Switching back to
`office` keeps appointments but removes edit rights; nothing already marked ready changes. If a leader is appointed to a team still set to `office`,
the screen offers to switch it.

### Data model (all new fields optional so old records keep working)
| Where | Field | Meaning |
|---|---|---|
| `rosterPeriods/{yyyy-mm}` (new, readable by all signed-in people) | `state` draft/ready/published; `teams` {teamId: draft or ready}; `publishedAt`, `publishedBy` | The month's life cycle. **No record = published.** |
| `assignments/{id}` | `state` draft or published; `periodId`; `teamId`; `declinedAt`; `trainee` | Draft turns are hidden from volunteers. **The decline reason is never stored here** (every partner can read assignments) |
| `teams/{id}` | `leaderIds` [person ids]; `rosteredBy` | Who leads the team; the per-team switch |
| `positions/{id}` | `signup` open or approval; `requirements` [text] | Drives "Offer to join" vs "Ask to join" and the child-protection line |
| `skills/{id}` | `trainee` true or absent | Excluded from the "needed" count until signed off |
| `rosterConfig/main` (new; written by Administrators and Roster coordinators) | `allowLeaderPostPublishEdits` (default false) | Kept out of `settings/church` because coordinators cannot open Settings |

### Backward compatibility
A month with no `rosterPeriods` record counts as published; an assignment with no `state` counts as published. Because Firestore rules cannot filter a
list on their own, volunteers' queries must ask for published turns only, so a **one-off backfill** (run by an Administrator from the app, covered by a
test) writes `state: published` onto every existing assignment. Strict hiding by rule plus backfill was chosen over hiding drafts only in the app, which
would still show drafts to anyone with `crewView`.

### Rules (a sketch for Opus, not final)
```
function leadsTeam(teamId) { return isMe in get(teams/$(teamId)).data.get('leaderIds', []) }
function periodState(p)    { return exists(rosterPeriods/$(p)) ? get(...).data.state : 'published' }
allow read assignments:
  staff() || any team leader   // leaders see all teams so clashes stay visible
  || (mine(personId) && state == 'published')
  || (partner names rule && state == 'published')
allow create/update assignments:
  rosterer()
  || (leadsTeam(teamId) && team.rosteredBy == 'leaders' && state == 'draft')
  || (leadsTeam(teamId) && team.rosteredBy == 'leaders' && periodState == 'published'   // its record says so (8 Dec 2026)
      && rosterConfig.allowLeaderPostPublishEdits)   // own team only
allow update rosterPeriods:
  rosterer() on any change
  || leader: only teams.<ownTeam> draft <-> ready, never state
```
Volunteers keep answering their own turns exactly as today (`status` and `updatedAt` only). Leaders see names, positions and dates but not `people`,
contacts or pastoral records; those stay staff-only and no leader rule touches them.

### The notification gate
`tell()` and `pick()` in `js/mod-rosters.js` check the period first: while draft or ready they send nothing and say so on screen. **Publish** sends one
message per person with all their turns (`Roster.byPerson`). After publishing each edit is queued as a change; **Send updates** messages only the people
those changes name; **Don’t tell them** is there for tiny fixes; the screen shows exactly who will be told.

### Declined offers and declined turns
- When a coordinator answers a serving offer "Not now", the volunteer gets a normal in-app message **and** a prominent card on Me with the reply.
- A declined turn offers an optional reason, kept **in the message** to the roster team and the team's leaders only. Leaders become allowed recipients of
  `declined` roster messages (change to `mayRosterNote`). Reasons are seen by the team leader, Roster coordinators, Administrators and the church
  secretary; Pastors see counts only.
- Late declines (under a day) are derived from `declinedAt` and shown as counts to coordinators and Pastors. Never a volunteer scorecard.

### Leaders and other teams' drafts
Leaders see other teams' drafts (names, positions, dates, marked draft). A candidate already rostered elsewhere shows amber with who is rostering them
and a **Message** button to that leader through in-app Messages. No phone numbers.

### Me and Serve
- **Me** keeps: my status, my schedule, my answers, notifications, days away, declined-offer notes.
- **Serve** is a new page under "Church family and serving", built from position tooltips, teams and service slots: what the role involves, services,
  how often, who leads, child-protection check where required, trainees. Buttons: **Offer to join** (open roles) or **Ask to join** (needs approval).
  Existing positions start as Needs approval until a coordinator opens them. Trainees never reduce the "needed" number (`neededFor()` ignores them).
- The 5 December roadmap fixes land here: basic attendees stop seeing "Leave", and a Volunteer chip appears on Me.
- Word for a position on screens: **role** (each church can change it in its own words, `js/wording.js`). Safety wording for volunteers:
  **child-protection check**; leader screens keep "safeguarding".

### Tests that must pass
`roster.test.js` (trainees excluded from headcount; legacy months read as published; candidate colours match `overcommitted()` and `check()`),
`access.test.js` (leaders per team; a leader of Sound cannot act on Welcomers), `rules.test.mjs` and `fake-firebase.js` in step (a volunteer cannot read
a draft; a leader edits only their own team and only if it is set to leaders; a leader cannot publish; post-publish edits only when the switch is on;
legacy records stay readable; a leader of an office team is refused), `messages.test.js` (nothing while draft or ready; publish sends one per person;
post-publish edits message only the named people), `serving.test.js` (Serve cards, trainee counts, open vs approval buttons).

## Phase 2 – availability, calendar and swaps
Each step ships alone: 1 part-day unavailability tied to real service ids; 2 repeating patterns (every 3rd Sunday, every December); 3 recurring
exceptions (not 8:00 in winter); 4 household-away switch through the together/apart groups; 5 automatic away from event sign-ups. Availability replaces
date-only blockouts but must keep working with `awayReason()`, `check()` and auto-fill, so old `blockouts` stay readable and are converted on read.
**Steps 1 to 3: the data and the engine are built** (`away-patterns-data`, 25 Dec 2026; the screens are next). The same `blockouts` record with optional boxes: `slot` (one service), `every` 'month' (`nth`, `weekday`) or
'year' (its two dates, every year), `until`; a pattern's `from` and `to` are its first time, so an older copy of the app sees one plain entry. What an entry means is worked out in one place (`js/roster.js` "days away"),
and `awayReason(data, person, date, slot)` answers for a service. What screens may call: `docs/architecture/handover/away-patterns-screens-sonnet.md`.
Also: a private `.ics` calendar link for published turns (prepared by the robot, not read live, to spare the daily reads); peer-to-peer swaps inside the
same qualified position, validated by `check()` and `overcommitted()`, the leader told and nobody else (built: "Swapping dates between two people", below); a reply-by date and "18 of 24 have answered".

## Phase 3 – delegation and reminders
Leader extras: trainee sign-off workflow, a profile tag, an "all team leaders" message group, planning deadlines with gentle nudges. Reminders in the app
and as Android push: 3 days before to people who have not confirmed, morning-of to everyone serving, each containing only that person's turn and its
preparation notes. Roster health beyond declines (serving too often, thin teams, trainees never signed off): counts for coordinators and Pastors; names
only behind a Review button. **Out of scope:** WhatsApp, reading volunteers' own calendars, fifth-Sunday rules, storing Bible text, lyrics or chord sheets.

## Which model does which task
Tiers follow `docs/architecture/MODELS.md`; every feature is split in two (its rule 2); each task has a handover file in `docs/architecture/handover/`.
| Task | Model |
|---|---|
| P1 rules, `access.js`, `plan()`, fake-Firebase, rules tests, backfill, roster message rules | Opus (high effort) – `rostering-phase1-opus.md` |
| P1 final read of the whole rules diff | Fable (once, at the end of Phase 1 and of Phase 3) |
| P1 `roster.js` logic and tests, screens, notification gate | Sonnet – `rostering-phase1-sonnet.md` |
| P1 Me and Serve pages | Sonnet – `rostering-phase1-me-serve-sonnet.md` |
| P1 sample data, language files, What's new, help, changelog, version, brochure and website wording | Light (Haiku, Jules or Gemini free tier) |
| P2 data model, swap rules, `.ics` robot | Opus; screens and swap logic Sonnet |
| P3 leader tag and group, push reminders | Opus; reminder wording and health card screens Sonnet |

Saving tokens: one chat per task, started from its handover file; light models grep a neighbouring line in the language files and never read a whole one;
one pull request at a time on shared files (`js/mod-rosters.js`, language files); light models run the quick tests only; a model that fails a task twice
moves up one tier. Wording and layout reviews: Sonnet at its highest effort, not Opus; a second Sonnet pass in a fresh chat that sees only the screens.

## Decisions (7 December 2026)
1. **Joining**: each role (position), not each team, is Open or Needs approval. Open roles (Tea) put the person on the team at once and tell the leader;
   approval roles (Children's Ministry, soloist) wait for a leader or the office. Existing roles start as Needs approval until a coordinator opens them.
2. **Hiding drafts**: strict, by the security rules, with a one-off backfill.
3. **Post-publish switch**: under Rosters, in `rosterConfig/main`.
4. **Leaders' view**: leaders see other teams' drafts, with an amber "already rostered by …" and a Message button; no phone numbers.
5. **Decline reasons** go to the team leader, Roster coordinators, Administrators and the church secretary; Pastors see counts only.
6. **Release**: Phase 1 all at once; Fable reads the whole rules change once.
7. **Word for a position**: "role".
8. **Safety wording on Serve**: "child-protection check".

## Decisions after the final review (the owner, 8 December 2026)
Fable's review of `d4afd4b` found six problems at the edges; they were fixed on `rostering-fixes-opus`.
1. **A team leader may not add someone who hasn't offered.** They say yes to people who offered to join their own team, and otherwise work through the Roster
   coordinator (My team → **Ask for someone to join**, a `lead` roster note to each person on the roster team).
2. **A leader may not roster straight to published in a month nobody has opened.** The roster team opens and publishes every month. "No record = published"
   stays true for reading and for the roster team; for a leader a month with no record is closed.
3. **Children's ministry sees other teams' drafts only when they ask, and anyone rostering a person already on a draft that day gets a warning.** Both are screens
   (Sonnet, `docs/architecture/handover/rostering-fixes-sonnet.md`); who can read drafts in the rules stays as it is.

Also since then: only the roster team deletes a service date (Pastors and the secretary cancel); drafts stay off the printed roster and the PDF unless "Include
drafts" is chosen, every time; "Prepare existing rosters" asks first. New boxes:
| Where | Field | Meaning |
|---|---|---|
| `skills/{personId_positionId}` | the id; `offerId` | One per person and role (anyone but the roster team must use this id); the waiting offer a leader said yes to. Older random ids still count |
| `assignments/{id}` | `updatedBy` | Who last set who serves on the turn: a leader (the rules insist) or the roster team. A person's own answer, or taking someone's place, leaves it |
| `rosterConfig/leaders` | `lastTeam` | The one team a write is about: only its line may change, and it must say what `teams/{id}.leaderIds` says |
| `goneStaff/assignments~{turn}` | `by` | Which leader took the person off a published turn |
| `messages/welcome_{skill id}` | the id | One welcome for each person and role |

## Replacements: "Ask the next free person" (catch-up plan step 1, built 0.142.6; the owner's answers of 9 Dec 2026)
Each team chooses what happens when someone says they can't make a turn (`teams/{id}.onDecline`): **Tell my leader** (`leader`, the default and what a
team with nothing set does), **Ask the next free person** (`next`) or **Ask the whole team** (`team`, as built). Changed by Administrators, Pastors and
Roster coordinators, and by the team's own leaders while the team is set to "Team leaders" (`Hub.can('rosters.onDecline', teamId)`).
- **Who may be asked**: the list of who could step in (`RosterCore.coverFor`), noted by the roster team's app in a record of its own, `standIns/{the turn's
  id}` (step cover-lists, Dec 2026; before that `cover` on the turn itself, which still counts for a turn that carries one): people on that team who serve at that service, free that
  day (not away, not already serving, not kept apart), not taking a break and **not still training** (new) – regulars first, then backups. It is frozen
  as `chain` when the chain starts – the first 3, with their names beside them (`names`) – and the rules accept only people on that list (`free`). The
  person's phone asks for the list when they tap **I can't make it** (`Store.standIn`); no phone listens to it.
- **The ask** is the turn's `serveSwaps` record with `mode: 'next'`: `chain`, `asked` (in order, always the start of `chain`), `before` (everyone an earlier ask
  for this turn involved – never asked again, even after the turn changes hands), `untilMs` (24 hours to answer, 6 when the turn is within 3 days, never after
  it starts: `RosterCore.chainUntil`) and `teamId` (so the team's leaders can read who was asked). Started by the person who can't come, on their own published
  turn, in the team that chose it. One person at a time: a **no** asks the next at once (their own app moves it on; a plain "no" that would stop the chain is
  refused); after **3 people**, or when the list runs out, it stops as `needed` and a roster note `needed` tells the roster team and the team's leaders.
  The person who can't come can stop it (`stopped`) if their turn is theirs again; it is kept, so a new chain never asks the same people. Only the roster
  team deletes one.
- **The clock** (decided 9 Dec 2026): moving an ask on when **nobody answered in time** is the **hourly robot**'s job (`robot/roster-reminders.js`, step 6 of
  the catch-up plan). The rules already let it read chains (`mode == 'next'` only) and move an overdue one on, nothing else; its messages to the next
  person come with step 5's rules for what the robot may write. Until then, and as a backup, the app of the person who can't come, the team's leaders or the
  roster team moves an overdue chain on when one of them is open (`RosterCore.chainDue`). Each move is accepted only after `untilMs`.
- **Privacy**: the reason stays in `declineNotes` and the message to the leader only – never on the turn or the ask. The "Can you take …'s place?" message
  comes from whoever moved the chain on (the person who said no, the person who can't come, a leader or the roster team).
- **Pure logic** (`js/roster.js`): `onDecline`, `serviceMs` (the church's clock; South Africa by default), `chainUntil`, `chainStart`, `chainNext`, `chainDue`,
  `chainTries`, `chainBefore`. Rules: `firestore.rules` teams, serveSwaps (`startsChain`, `movesChain`, `stopsChain`), messages (`swapNote`, `neededNote`);
  the copy in `tests/fake-firebase.js`; checks in `tests/rules-rostering.mjs`. Screens (step 2, built): the setting `teamWhen` and the volunteer's `nextDialog` / `asknext`, `startChain`, `chainMove`, `chainStop`, `moveDue` and `chainView` in `js/mod-rosters.js`; the card in `js/mod-messages.js` (`rosterPart`, `rosterTitle`) and `js/mod-me.js` (`swapBit`); see `docs/architecture/handover/replacements-words.md`. Only the person who can't come and the roster team can stop a chain (the rules), so a team leader sees the list but has no stop button.

## Swapping dates between two people (step 19: engine, rules, data and notes built; step 21: screens built)
Someone who can't do their date gives it to another person in the same position and takes theirs. It is done when the other person says yes; the
department's leaders and the church office are told, not asked (the owner, 23 Dec 2026). Each phone checks its own person only (28 Dec 2026): no list of who
is free is kept or read, so nobody learns that someone else is away. What a screen may call, how it works and its limits:
`docs/architecture/handover/swap-dates-screens-sonnet.md`.
- **The ask** is the turn's `serveSwaps` record, written as one to everyone with a single person in it (`toIds`; `toId` empty until the yes), with `swap` (the other
  turn) and `untilMs` (three days, or when the earlier service starts). So a phone on an app from before swapping, which takes it for an ordinary ask, can do nothing
  wrong with a member's Yes: the database refuses all of it. **A no** is that person in `nos`; the asker's own phone works out the note (`js/notes.js` `swapNo`). **The yes** is one write: the asker's turn to the person asked, theirs to the asker (with `swapped`), and the ask taken – all or nothing
  (`firestore.rules` `trades`). Keep apart is looked at afterwards, on the church office's phones only (`js/notes.js` `swapApart`).
- **Pure logic** (`js/roster.js`): `swapDates`, `swapHalf`, `swapStands`, `swapFree`, `swapUntil`. **Store**: `swapDates`, `swapAsk`, `swapYes`, `swapNo`, `swapBack`…
  Tests: `tests/roster.test.js`, `tests/rules-rostering.mjs`, `tests/notes.test.js`, `tests/app/swaps.js`.
- **Screens** (step 21: `js/swap-ui.js`, `css/swap.css`): **Swap** beside a person's own published scheduled position (Me, Me → Serving, Messages), the list of dates, one question
  before it is sent, the card with **Yes, swap** / **No thanks** (never a Yes where their own phone says they can't), **Take back**, the sentence when the app took a request back,
  the notes' way to the roster, the To do lines and the church's switch on **Rosters → Set up**. Not built: the person asked is not warned before the yes that the new date may
  overcommit them, as the Store gives that to the church office and the leaders only (`swapSays`).

## Asking for days away before a roster is due (catch-up plan step 3, rules and data built; the owner's answers of 9 Dec 2026)
**What the app did before (checked 9 Dec 2026).** Each month is its own record, `rosterPeriods/{yyyy-mm}` (draft → ready → published; no record = published).
The roster team opens one month at a time (`Store.setRosterMonth`) and publishes one month at a time (`Store.publishRosterMonth`, which publishes that month's
draft turns, then the record); a leader marks their own team ready in one month (`markRosterTeam`). Every turn carries its month (`periodId`) and the rules check
it against the month's record. "Are you away soon?" (`awayAsks`) already asked for any stretch of dates – a term was the usual choice (`RosterCore.terms`: the four
calendar quarters) – but only the roster team could send one, to everyone on any team.

**The design chosen, and why.**
- **A quarterly roster is three ordinary months, opened and published together** – not a new kind of record. Every rule, the screens, the print and the
  "no record = published" behaviour already work month by month and stay exactly as they are; a quarter is just which months are handled together.
  `Store.setRosterBlock(ym, state)` and `Store.publishRosterBlock(ym)` do the three months one after the other (the second resolves every draft turn,
  for one message each). A church can switch between monthly and quarterly at any time without anything to convert. A quarter is a calendar quarter
  (Jan–Mar, Apr–Jun, Jul–Sep, Oct–Dec), the same as the terms already offered when asking about days away and printing.
- **The rhythm is one church-wide setting** in `rosterConfig/main` (already read by everyone, so no extra reads): `rosterEvery` (`month`, the default, or
  `quarter`; since 0.162.0 also `half`, six months, and `year` – whole blocks counted from January, `RosterCore.ROSTER_MONTHS`), `dueDay` (20) and `promptDays` (10), whole numbers 1–28 so every month has the day. Set by the roster team (`Store.setRosterDue`; `Hub.can('rosters.publish')`).
- **The date rules are pure** (`js/roster.js`, tested in `tests/roster.test.js`): `dueSettings`, `rosterMonths` (the months a roster covers), `dueFor`
  (its first and last day, due date and prompt date), `nextDue`, `askTime` (the roster whose prompt has come and which hasn't started; `late` after the due
  date), on the church's clock (`churchDay`, South Africa by default, as `serviceMs`).
- **Who is prompted** (`asksAway`, `awayPrompts`, `Store.awayPrompts()`): a team its own leaders roster (set to "Team leaders" and with a leader) prompts those
  leaders, for that team; every other team is the office's, and the roster team gets one prompt for all of them. Worked out on the device from data it already holds.
  Never for a roster that is out (`rosterOut`, 1 Jan 2027): every month of it published, or with no record and scheduled positions in it. Until a phone holds the whole
  roster (`held`) a month with no record is not judged, and nothing is asked.
- **The same ask as before** (`awayAsks`), with one new optional field, `teamId`. An ask covers a roster when it is for the same team ('' = the office's) and its
  dates cover the roster's (`askCovers`), so an older term-long ask still counts. Who is asked: a leader – everyone on the team's list who isn't on a break
  (`askFromPool`; the list, `teamPools`, now carries `ids`); the office – everyone on the teams it rosters (`askForOffice`). `Store.askAway(teamId, due)` saves it;
  the screen sends the "Are you away soon?" message (roster note `awayask`) as before, and "Remind the rest" is the same message to `askCount(q).waiting`.
  Someone on an office team and a leaders' team can get two asks; one answer marks every open ask they haven't answered (`markAsks`, as before).
- **Rules** (`firestore.rules` awayAsks and messages `awayNote`; the copy in `tests/fake-firebase.js`; `tests/rules-rostering.mjs`, `tests/rules.test.mjs`): a leader
  of a team they roster may create an ask for it – only people on the team's list (`teamPools.ids`), nobody answered, no other fields –, read and delete their
  team's asks, and send `awayask` about one only to people it asked. They never change an ask or answer for anyone. A person adds only themselves, only if asked.
  `Hub.can('rosters.askAway', teamId)`.
- **Reads**: none for the prompt; a leader's app asks for its teams' asks once per team (`plan()`, `awayAsks:<teamId>`). The office already had every ask.
- **Not in this step**: the screens (step 4: the Home card, the confirm window, "9 of 14 have answered" with Remind); a message to the leader on the prompt date
  needs a sender; the hourly robot (step 6, 0.145.8) doesn't send it yet (it would need a rule like `robotNote`), so the prompt is the Home card.

## The roster opens itself, and a leader opens early (step B1c, 0.162.0; the owner's answer of 21 Dec 2026)
- **The church office's app opens the next roster** (`Store.openDue`, called by `js/mod-rosters.js` a moment after anything changes): once the reminder date has come
  (`RosterCore.askTime`), every month of that roster that has no record becomes a draft. No scheduled job and no paid plan. It only creates: each month is looked up in the
  same transaction (one read and one write a month, once a roster), so a record another phone made a moment ago stays. A month with no record that holds scheduled positions
  is left to the office (`RosterCore.openable`): it reads as published. Nothing while drafts are off, offline, in View as, or before the database itself has answered
  the lists it is judged by (`monthsSure`). The month bar treats such a month as out too (`isOut`), so the others never drag it back to a draft.
- **A department's leader may open a month of the next roster early** (`Store.openEarly`, `Hub.can('rosters.openEarly', departmentId)`, the rule `opensOwn`): only a draft, only
  naming their own department while its leaders roster it, only a month after this one. **A month with no record reads as published**, so the Store refuses one with any
  scheduled position the phone can see and asks the database first (one read). The rule itself cannot look for scheduled positions. Only the church office publishes.
- **A new church starts with drafts on** (`Store.startDrafts`): the first time an Administrator opens Rosters in a church with no scheduled position, through the preparation
  itself, which stops if the database holds one. **Prepare existing rosters** shows only where there are scheduled positions.
- **Pastors** (D5): `rosters` is ticked from the start for a church that has no Pastor and has saved no ticks (`Access.startTicks`), saved in the settings like any other tick.

## Reminders (catch-up plan step 5, rules and data built 0.145.2; the owner's answers of 9 Dec 2026; timing from the service day 0.147.0, decided 10 Dec 2026)
Nothing is sent until the roster team switches reminders on (`rosterConfig/main.remindOn`, Settings → Reminders, step 7); the robot is step 6.

**The church's settings** (`rosterConfig/main`, already read by everyone, so no extra reads; `Store.setReminders`, `Hub.can('rosters.reminders')` – the roster team):
`remindOn` (false); for each kind a switch, a number of days before the service and a time: `nudgeOn`/`nudgeBefore`/`nudgeAt` (true, 7, '10:00'),
`firstOn`/`firstBefore`/`firstAt` (true, 4, '10:00'), `lastOn`/`lastBefore`/`lastAt` (true, 2, '10:00'), `dayBeforeOn`/`dayBeforeAt` (true, '16:00'; always 1 day
before); `quietFrom`/`quietTo` ('20:00', '07:00'); on the church's clock (South Africa). `nudgeBefore` 1–28, `firstBefore` and `lastBefore` 1–7 (the robot may open an
address only within 8 days of a turn someone said yes to). The older `firstDay`, `lastDay` (weekdays) and `nudgeDays` (days after being asked) are ignored; the rules
still accept them as they were, so a saved record keeps working. `smsOn` (false) and `smsLimit` (100, 0–5000) only an Administrator changes (`Store.setSms`, `Hub.can('rosters.sms')`; the rules
refuse anyone else). `firestore.rules` okRosterMain checks every shape.

**What is due when** (`js/remind.js`, pure, `tests/remind.test.js`): kinds `nudge`, `first`, `last`, `day`, each counted back from the **service's own day**, so
Good Friday, Christmas Day and a midweek service work like a Sunday. Each service is worked out on its own: a quarter published on one day gets its nudges one
week before each Sunday, never all at once (no "one nudge listing all Sundays").
- Only a published turn its person hasn't declined, on a service that isn't cancelled and hasn't started.
- `nudge`: `nudgeBefore` days before at `nudgeAt`, only while unanswered, and only if they were asked before then (`assignments.askedAt`, written when a turn is
  published to them – publishing a month sets it on each turn; the roster team or a leader putting someone on a published turn sets it; older turns fall back to the
  month's `publishedAt`, then `createdAt`; nobody knows when: no nudge). Asked 3 days before the service: no nudge.
- `first`: `firstBefore` days before at `firstAt` (a Sunday's is the Wednesday), to everyone serving.
- `last`: `lastBefore` days before at `lastAt` (a Sunday's is the Friday), only while the person hasn't said yes. Then the leader is told (at this time even if the
  church switched the final reminder off).
- `day`: the day before at `dayBeforeAt`, to everyone serving, **in Messages only** (never email or SMS): "Tomorrow, Sun 14 Dec, you are serving at 10:00 as
  Reader." in the person's language, with the position's name as the roster has it (`Remind.dayText`, `roster` `tomorrow`).
- Each kind switched off (`…On` false) is left out; a kind comes only after the one before it that is kept (a final reminder set before the first is left out).
- Away on the service's day (leave or blockouts): nothing. A reminder that falls while they are away waits until the morning after (at firstAt), if still before the
  service. Quiet hours move a reminder to quietTo. Several due at once (the app not opened, the robot down): only the latest; one sent (or a later one) means the
  earlier are past – it never goes back. The robot counts only nudge, first and last (`Remind.MAIL_KINDS`): the day-before message is not its business.
- **Per person, per kind, per day:** someone serving twice on one day (8:00 and 10:00) gets one message listing both. In Messages the id is
  `rr_<kind>_<service day>_<person>` with all their turns that day; the robot already sends one email or SMS per person per run.

**Ways.** Messages always; email unless switched off; SMS only for someone with **no email address** on People who **agreed**, while `smsOn` and under the limit.
- **Messages are written by each person's own app**, as event reminders are: `Store.remindTick` (called by `js/mod-rosters.js` 4 seconds after sign-in and every
  15 minutes) writes `Remind.toWrite` into their own inbox – kind `roster`, `roster` `soon` (first), `answer` (nudge, last) or `tomorrow` (the day before, with its
  words in `body`), `turns`: their turns that day, from them to them, id `rr_<kind>_<service day>_<person>` (before 0.147.0 `rr_<kind>_<turn>_<person>`;
  `Remind.messaged` knows both, so nobody is reminded twice across the change). The rules (`selfNote`) allow a roster reminder only to oneself, with such an id.
  They count as new in the inbox and never show under Sent (`Msg.selfNote`). A second write of an id that exists is an update,
  which the rules refuse for anything but read and delivered marks: so two devices, or the app and itself, never write one twice.
- **The leader is told** the same way: once a turn's last reminder (or its first, when it has none) has gone and it is still unanswered, the app of each of its team's
  leaders (when they roster it) or of each person on the roster team (`settings.rosterTeam`, for the teams the office rosters) writes one message to themselves for
  that week (`roster` `unanswered`, the turns, id `rl_<week's Wednesday>_<person>`). Needs no robot and no reads.
- **Kept ids.** Nobody may save another message under an id starting `chain_`, `needed_`, `rr_`, `rl_` or `ro_` (`firestore.rules`, on the allow line of
  messages), so nobody can take the robot's note, someone's reminder or a "switched off" note first.
- **The roster team is told when someone switches reminders off** (decided 10 Dec 2026). When a person with a scheduled position still to come (published, not
  declined, service not cancelled) switches email off, or withdraws their SMS agreement, **on their own Me page** while reminders are on, their app – after the
  database has the change – writes one message to the roster team (`settings.rosterTeam`, never themselves): kind `roster`, `roster` `remindoff`, `turns` their
  coming turns, from them in their own name, id `ro_<email|sms>_<person>_<today, UTC>` (`Store.remindOffNotes`, `Remind.switchedOff`, `comingTurns`, `offNote`).
  It names the person and the way – never a reason – so the team can phone them; it stays the person's own choice. The rules (`offNote`) check every part: the
  id, their own published undeclined turn, the roster team only, and that `remindPrefs` already says email `false` (or `sms` `false`). So it is never sent
  twice a day for one way, and nobody can take its id first. The reader sees it in their own language (`js/mod-messages.js`).
- **Email and SMS are the robot's** (step 6), never the app's – so the app and the robot can never both send the same one: the app only ever writes Messages, the robot
  never writes a reminder in Messages. The robot notes each one on the turn **before** sending: `turnReminders/{turn}` lists `mail` and `sms` of `kind:person`
  (`first:p51`, `ask:p54` for "can you take their place?") and `fail`; the lists only grow, have no repeats, never share an entry (one reminder, one way),
  hold only letters, digits, `:`, `_` and `-`, and `v` must go up by exactly one each write, so a second run that read the note before the first wrote it is
  refused (it skips). One write claims SMS for one person only. An SMS noted there must be counted in `smsUse/{yyyy-mm}` (the server's month) in
  the same write, and that count's own rule never lets it pass `smsLimit` or go up while `smsOn` is false. `Remind.robotWork`, `askWork`, `pickWay`, `smsLeft`
  are its decisions; `Remind.sentBy` reads a note.

**Each person's choices** (`remindPrefs/{person}`; `Store.remindPrefs`, `setRemindPrefs`): `email` (missing = on), `sms`, `smsAt` (server time), `smsBy`, `smsHow`
(`me` – then `smsBy` is the person themselves, even on a shared sign-in – `leader`, `office`), `smsTeam`/`smsPos` (a leader's: the team and the person's role in it), `smsOffAt`/`smsOffBy` (withdrawn; the agreement stays),
`away` (their blockouts from today on, as dates only – kept by `Store` whenever a blockout is saved or deleted; whole days only, one that repeats worked out for the next 16 weeks and renewed by the person's own app, `syncAwayDates`). Written by the person, by Administrators, Pastors
and Roster coordinators, and – the SMS agreement only, for someone who has that role on their team – by a team leader (`Hub.can('rosters.recordSms', teamId)`;
rules `leaderFor`). Read by the same, the robot, and the leaders of the team an agreement was recorded through (the whole record: email on or off and dates
away too). `away` is kept as text `yyyy-mm-dd~yyyy-mm-dd` (`Remind.awayDates`; `Remind.awayRanges` reads it back), which the rules check. Deleted only by an
Administrator's deletion request, never by the person (it is the record of consent). Loaded: one record for most people, all of them for Administrators,
Pastors and Roster coordinators (`plan()`).

**The robot's copy of an address** (`remindTo/{person}`: `email`, `mobile`, `name`, `lang`, and the robot's pointer `forTurn`, `forAt`; `Remind.copyFor`,
`Store.syncRemindCopy`): exactly what People says – the email unless switched off; the mobile only with no email and an agreement. Written (merged, keeping the
pointer) by the person's own app and by the roster team's app for everyone serving in the next 8 weeks or asked to cover, whenever it differs from what that
device last wrote (a fingerprint on the device, never the address; wiped at sign-out); and after a change to someone's email, mobile or name. **Nobody reads it
but the person and the robot.** The robot may: write `forTurn` (a turn id) and `forAt` (server time) and nothing else, for a turn of theirs that is published,
not past, not cancelled and not declined – within 8 days, or still unanswered – or one a chain is asking them to take now; then `get` it (never list) within 10 minutes, while
it still matches People and their choices. A stale copy simply doesn't open (the robot counts it; the next app to sync fixes it).
**Nobody who has left or died** (`Remind.gone`: People `active` false – "Mark as left" and "Record a death" both set it – or the category Deceased or Former member, however it was set, or a date of death; the rules check `active` and the category) has a copy: `Remind.copyFor` gives none, `Store` deletes it the moment the record changes to that (reminders on or off), and the rules refuse to write or open one (`okCopy`) – so no roster or pastoral care email or SMS can reach them.

**What the robot reads and writes** (`firestore.rules`, checked in `tests/rules-rostering.mjs` "what the robot reads"): reads settings, `rosterConfig/main` (not `leaders`), published
`assignments` (asked for with `state == published`), `services`, `teams`, `positions`, `rosterPeriods`, `away` (dates only), `remindPrefs`, `serveSwaps`
(mode next, as step 1), `turnReminders`, `smsUse`, `robotStatus/reminders` (its own record; never the other robots'), and its own messages; opens one `remindTo` at a time as above. Writes `turnReminders`, `smsUse`, the
pointer on `remindTo`, the chain moves of step 1, and two messages with no words of their own: `cover` to the person a chain now asks (id
`chain_<turn>_<n>`, n = how many have been asked) and `needed` to the team's leaders and the roster team (id `needed_<turn>`); it may `get` such an id before it
exists. Never `people`, `directory`, `contacts`, `details`, `blockouts` (they hold reasons), `declineNotes`, `awayAsks`, `skills`, `teamPools` or anyone's messages.

**The robot** (catch-up plan step 6, built 0.145.8: `robot/roster-reminders.js`, `.github/workflows/roster-reminders.yml`, hourly (started by the timer of `docs/PUSH-SETUP.md`; GitHub's own, at 17 minutes past, is the safety net), one run at
a time, South African time; set up: `docs/ROSTER-REMINDERS.md`; tests `tests/roster-reminders.test.js` with stand-in servers and `FAKE_MAIL`/`FAKE_SMS`). Each run:
1. reads `settings/church`, `rosterConfig/main`, its own `robotStatus/reminders` and the chains still asking (`serveSwaps` where `mode == next` and
   `status == asked`); a service or a department only when a chain needs it, `smsUse/<server's month>` only when an SMS may go;
2. moves on each chain whose time is up (`RosterCore.chainNext`, with the update time it read, so an app that moved it first wins) and writes its note: `cover`
   to the person now asked (`chain_<turn>_<n>`) or `needed` to the roster team and the team's leaders (`needed_<turn>`, `RosterCore.hearsDecline`) – only for
   moves it made itself (the app sends its own); it `get`s the id first and counts a refused `get` – whether reminders are on or not (unless Messages is switched off);
3. stops while `remindOn` is false or in quiet hours;
4. asks for months published since the last full reading, and **reads the roster only when something can have become due** (23 Dec 2026, step
   `robot-fewer-reads`; `Remind.fullDue`: a reminder time, the end of quiet hours or the morning after a day away passed, a month was published, the settings
   changed, 24 hours went by, a run by hand, or the last full reading didn't finish), or for a service that starts before the next such reading
   (`Remind.nearDay`: only the services up to it, every hour until it starts). Then: `services` from today to the furthest day a reminder can be due
   (`Remind.lastDay`); published turns of the services with a reminder due (`state == published and serviceId in` 30 at a time; if that is ever refused, by month
   with the index of `docs/ROSTER-REMINDERS.md` step 5, else every published turn, and the log says so; a turn with no month is still left out); then the
   `turnReminders` of the turns that could be due (`Remind.mayBeDue`), and only for those not done with (`Remind.settled`) `remindPrefs`, `rosterPeriods` and `away`;
   `Remind.robotWork`. At every run outside quiet hours `Remind.askWork` for the chains asking now. `robotStatus/reminders` keeps `fullAt`, `fullKey` (a code
   of the settings), `seen`, `starts` and `again`; `fullAt` is kept only when nothing found was left waiting, and 0 while reminders are off. When that record
   can't be read, every run reads fully;
5. for each person: the pointer on `remindTo` (a commit with `updateMask forTurn` and `REQUEST_TIME` for `forAt`; a reminder's turn first, then an ask's), then `get`
   (missing or refused: counted, nothing sent), then `Remind.pickWay`; a way whose secrets are missing is counted as waiting and **not claimed**, so it goes once set up;
6. claims every turn of the person in **one write**, each note `v + 1` with the item under `mail` or `sms`, and with SMS `smsUse.sent` + 1 (one SMS covers their
   turns; two people by SMS are always two writes); a refusal means it isn't sent;
7. sends: each email straight after its own claim (Gmail, the person's language), the SMS together in one BulkSMS request at the end (Basic auth with the API token, `+27…`, plain letters, at most 160);
   a failure adds `<kind>:<person>:<mail|sms>` to `fail` (v + 1). Before the first claim by email it checks the Gmail sign-in (nodemailer `verify`), before the first by SMS the BulkSMS token
   (`GET /profile`, which sends nothing); a check that fails claims nothing that way (counted as waiting, the log names the secrets, the run fails). Database trouble that isn't a plain refusal
   (allowance used up, a server error) stops the claiming: what was claimed is still sent, the counts are written, the run fails, and the rest goes at the next run. A run started by hand
   (the trial run) makes both checks even while reminders are off or in quiet hours. "Prepare existing rosters" gives older turns on coming services their `periodId` and `teamId` (0.148.2), so step 4 finds them;
8. after a full reading, deletes notes whose service was more than 30 days ago; and writes counts only to `robotStatus/reminders` (`sentMail`, `sentSms`, `failed`, `noCopy`,
   `smsLeft`, `smsOn`, `chainsMoved`, `mailWaiting`, `smsWaiting`, `reads`, `state`, `lastRun`). The log is counts only: never names, numbers, addresses, dates or ids.

The words of the emails and SMS are in `js/i18n/rosters.js` (English, Afrikaans, isiZulu, isiXhosa; Sesotho to add, `reminders-words.md`). Each says the church's
name, the role, the day and time, and asks the person to open Church & Trellis to answer or change – never a reason, never anyone else.

**Phone notifications (steps push-data-opus and push-robot, 25 Dec 2026; `robot/push-send.js`; off until the church has a key).** Someone with a device and the serving switch on gets a nudge at the
reminder's own time, and the email (or SMS) `settings.push.wait` hours later (3), only if they still haven't answered; someone who has said yes gets the nudge only; the day before is a nudge only.
Quiet hours, days away and "never back to an earlier one" as above. With no device nothing changes. A nudge is claimed in the turn's `mail` list as `pnudge`, `pfirst`, `plast`, `pday` or `pask`, so
its claim and the email's both stand (`Remind.robotWork` and `askWork` with `data.push`). The robot nudges before it emails; a device that no longer
accepts is taken off and the email goes in the same run. The full readings stay the same few; two small looks are added (tomorrow's services at the day-before time; the services whose wait is over,
`robotStatus/reminders.waits`, only unanswered turns). Handover: `docs/architecture/handover/push-robot-opus.md`.

**Built 0.148.0 (step 7): the screens** – Me → Serving (the choice), a person's page and a team leader's list (the SMS agreement), Settings → Reminders (the `rosterConfig/main` fields above, "days before", never weekdays; SMS for Administrators), the Messages words, and the Church health lines. Two things they could not do without a rules or store change are in `docs/architecture/handover/reminders-leader-opus.md` (a leader sending Remind them; a leader's list knowing who already agreed).
**Not built yet.** A message to team leaders on the prompt date (the Home card does it; it would need a rule like `robotNote`). Push notifications and the number on the app icon are a
separate later step (Fable plans it first).
Handovers: `docs/architecture/handover/reminders-robot-opus.md`, `reminders-sonnet.md`, `reminders-words.md`.

## Sources
Planning Center (team leaders, blockouts, volunteer replacements) and ChurchSuite (rota publishing, swaps, sign-up, unavailability) help pages, read on
7 December 2026; the Gemini brief; `docs/ROADMAP.md`, `docs/architecture/MODELS.md`, `js/roster.js`, `js/mod-rosters.js`, `js/mod-me.js`, `js/access.js`,
`js/store.js`, `firestore.rules`, `tests/fake-firebase.js`.

**Conflicts between positions** (built 0.159.5 to 0.160.1): two positions one person can't do at the same service, "happy to cover" and more than one service a day are designed in `docs/architecture/handover/roster-conflicts-design.md`; the help answers are in `docs/help/rosters.md`, `me.md` and `serve.md`, and the setup tool item is `serving-conflicts`.
