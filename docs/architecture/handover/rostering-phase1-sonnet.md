# Rostering Phase 1 – the screens, for Sonnet

**Model: Middle (Sonnet), normal effort** (high effort only for a wording and layout review pass). Screens, the notification gate and the pure
`js/roster.js` logic that is not about who may read what. **Wait for Opus** (`rostering-phase1-opus.md`). Do not touch `firestore.rules`,
`js/store.js` rules, `plan()` or `js/access.js`; if a screen needs a change there, stop and hand it up (`MODELS.md` rule 1). Use `Roster.isVisibleTo`,
`Roster.canLeaderEdit` and `Hub.can(...)` for every visibility decision; never re-work them in a screen.
Read `docs/ROSTERING-PLAN.md` first, especially "Keeping it clean and simple" and the tap budget.

## What Opus built
Built 7 December 2026 (0.138.2) on branch `rostering-phase1`. Rules, data layer and tests; **no screens, and nothing changes for anyone** until an
Administrator runs the preparation (screen 9). Until then no draft can be saved, so it is safe to merge this part before yours.

**Who may do what – `Hub.can(key, teamId, 'yyyy-mm')`** (no team = "in any team"; never read `leaderIds` or `rosteredBy` to decide something)
| Key | True for |
|---|---|
| `rosters.publish` | the roster team (Administrators, Roster coordinators, Pastors with the rosters tick): months, Publish, the late-changes switch |
| `rosters.appoint` | the roster team and every Pastor: a team's leaders and Who rosters this team? |
| `rosters.seeDrafts` | staff and any team leader |
| `rosters.lead` | a leader of that team |
| `rosters.leaderEdit` | the roster team; a leader of a team set to Team leaders, in a draft or ready month (after publishing only with the switch). **Always pass the month** |
| `rosters.leaderReady` | the roster team; a leader of a team set to Team leaders |
| `rosters.approve` | the roster team; a leader of that team (Office teams too): answering offers to join |

**`RosterCore` (pure, `js/roster.js`; the handover calls it `Roster`)**: `monthOf(date)`, `periodState(periods, ym)`, `isDraft(turn)`,
`isVisibleTo(turn, period, { staff, leader, ids, names })`, `canLeaderEdit(team, config, period)`, `hearsDecline(turn, teams, rosterTeam)`, `teamPool(…)` (what the app
keeps for leaders), and `fromPool(pool, { positions, services, assignments, specialSlots, noCommunion })` – gives a leader's screen the data `autoFill`, `check`,
`overcommitted` and `coverFor` expect. A leader who isn't on the staff has no `people`, `skills`, `blockouts` or `groups`: use `Store.get('teamPools', teamId)` and pass
**only their team's positions**. It is refreshed while a planner has the app open, so it can be a little behind; the Green light check catches the rest.

**`Store`** (P: returns a promise that fails with a plain-English message, listed in `rostering-words.md`)
- `rosterConfig()` → `{ draftsOn, allowLeaderPostPublishEdits }`; `setLeaderLateEdits(on)` P; `myIds()`
- `backfillAssignmentState()` P → `{ count }`. Administrators, once; running it again is harmless
- `setRosterMonth(ym, 'draft' | 'ready')` P; `markRosterTeam(ym, teamId, 'ready' | 'draft')` P
- `publishRosterMonth(ym)` P → `{ ids }`: the turns that were drafts. Send the one message per person from those ids. Safe to run again: it picks up a draft a
  leader saved at the last second (a draft in a published month stays hidden, so show "1 turn isn't published yet")
- `setTeamLeaders(teamId, [ids], 'office' | 'leaders')`, `dropTeamLeader(personId, keepId)` (leaving, death, deletion and duplicates already call it)
- `saveDeclineNote(message, text)`: the volunteer's one optional line. `tellDeclined()` returns the saved message to pass in. Show it with
  `Store.get('declineNotes', message.id)`; **never put the reason in the message's text or on the turn**
- A new turn (`Store.put('assignments', { … })` without an id) gets `state`, `teamId` and `periodId` by itself; `declinedAt` too

**Messages** (`Msg.rosterNote(kind, to, turns, …)`), besides the ones already there: `lead` (to another team's leader or the roster team; turns = [service id]), `offer`
(answer to an offer; turns = [offer id]), `welcome` (turns = [skill id]), `joined` (from someone who joined an open role; turns = [skill id]). `rosterTitle` and `rosterPart` in
`js/mod-messages.js` still need a heading for each (they would say "You're on the roster"). A leader's late `ask` or `off` is one turn and one person per message, and
`off` goes **before** the turn is removed.

**Other shapes**: an offer to join adds `teamId` (only `kind: 'join'`); a leader says yes by adding the skill, then removing the offer. Open roles:
`Store.put('skills', { personId: me, positionId, frequency, times })`. Ask the whole team: `serveSwaps` with `toId: ''` and `toIds` = the turn's `cover`; yes = first
the turn (`personId`, `status: 'accepted'`), then the ask (`status: 'taken'`, `toId`, `toName`); no = add yourself to `nos`.

**Drafts would still show or be sent here – gate these first** (they list turns for someone who may read drafts): `tell()`, `untell()`, `remind`/`remindnow`, `keep` and
`pick` in `js/mod-rosters.js`; the Rosters `stat`, `todos` and `renderMine`; the lists of my own turns in `js/mod-me.js` (a coordinator or leader must not see their own draft
there either); cancelled-service messages; Print for anyone but the roster team.

**Choices made while building**
- Drafts are switched on by the preparation itself (`draftsOn`), so volunteers on the new version never lose sight of their turns, whatever order things are released in.
- The decline reason has its own record instead of being in the message: Pastors can open every message, and decision 5 says they see only counts.
- Members may also write `declinedAt` on their own turn (nothing else could record when they said no).
- `leaderIds` is on the team; the rules also keep one list of all leaders (`rosterConfig/leaders`) so "is this a leader?" is one look-up.
- A turn with no `teamId` (from before) is the office's. The preparation sets only `state`.
- `rosterPeriods` has no Version history: putting back "draft" wouldn't take back messages already sent.
- A leader sees staff on their own team as **Away** on the days of approved leave (the owner, 7 Dec 2026), as dates only and mixed with ordinary days away – never the
  kind of leave, the reason or the leave record. Always show just "Away".

## Paste this to Sonnet
> You are working on Church & Trellis (read `CLAUDE.md`, `docs/ROSTERING-PLAN.md`, `docs/architecture/handover/rostering-phase1-sonnet.md`). Say which tier
> you are running at. Work on the same branch as Opus's part, from the latest `main`. Files: `js/mod-rosters.js` (screens, gate), `js/roster.js` (pure
> additions), `css/` as needed, `js/i18n/rosters.js` and `js/lang/st.js` (English, Afrikaans, isiZulu, isiXhosa and Sesotho – not the other 21),
> `docs/help/*.md` for rosters, `tests/roster.test.js`, `tests/app/roles.js` (and a new `tests/app/rostering.js` if needed – add it to one of the four
> lists in `.github/workflows/tests.yml` and the default list in `tests/app.test.js`).
>
> **Screens** (follow CLAUDE.md "Screen layout": page-head, tabs under the title, one main button, `Hub.menu` for the rest, friendly empty states,
> 390px wide; volunteers phone-first, leaders grid):
> 1. **Month steps**: a stepper that shows one state at a time – Draft → Ready → Published – with the month's teams listed and each marked Draft or
>    Ready. A draft month shows grey names and suggestions only (never "said yes" or "declined" – nobody has been told).
> 2. **Team leader roster** (leaders of a team set to `leaders`): their own team's roles by date; auto-fill for the team (`Roster.autoFill`); tap an empty
>    place for the candidate list – **green** free, **amber** possible with a catch (serving elsewhere that day, served last week, with who is rostering them
>    and a **Message** button to that leader through in-app Messages, no phone numbers), **red** blocked with the reason, using `check()` and
>    `overcommitted()`; **Mark my team ready**. Leaders see other teams' drafts, marked Draft, names and dates only.
> 3. **Green light** (Roster coordinators and Administrators): one check across all teams (which teams are still draft; people on two teams at once;
>    empty places), then **Publish**. Publishing sends one message per person with all their turns (`Roster.byPerson`).
> 4. **Notification gate**: `tell()` and `pick()` check `Roster.periodState` first – while draft or ready they send nothing and say so on the screen.
> 5. **Late changes after publishing**: each edit is queued; **Send updates** messages only the people the changes name; **Keep quiet** for tiny fixes;
>    show exactly who will be told. Leaders get this only when `Hub.can` says the church allows it.
> 6. **Per-team switch**: Rosters → Teams → **Who rosters this team?** with two choices, **Office** (default) and **Team leaders**; appoint leaders (people
>    search); if a leader is appointed to an Office team, offer to switch it ("Zanele leads Tea, but the office still rosters Tea").
> 7. **Declined turn** (volunteer): "I can't make it" opens a sheet with three choices at most – **Ask a person** (free people only, no reasons, no amber),
>    **Ask the whole team** (first to say yes gets it), **Just tell my leader** – and one optional line to the leader. Reasons go only in the message.
> 8. **Roster health** card on Administrators' Home (counts only): late declines, thin teams, trainees waiting. Use `js/health.js` and `js/health-ui.js`.
> 9. **Settings on Rosters**: the "Allow leaders to edit after publishing" switch (writes `rosterConfig/main`), with one line saying what it does; and the
>    one-off **Prepare existing rosters** button (Administrators, runs `Store.backfillAssignmentState`, shows the count).
>
> **Wording**: volunteers never see "decline", "skill", "slot", "draft", "safeguarding"; verbs first; buttons wrap in the longest language; check every
> screen at 390px in isiZulu or Afrikaans. The word for a position is **role** (use `js/wording.js`).
>
> **Also, in the same pull request** (CLAUDE.md): a line in `NEWS` and a Did you know? tip; the help page(s) and `Help.PAGES`; brochure panels (members, other
> churches, administrators – keep each panel within its A4 third and run the Browser B parts); the **setup tool** (`GROW` item: switch on team-based
> rostering, appoint team leaders, run Prepare existing rosters); the presentation if a slide changes; sample data in `js/sample.js`; the roadmap tick-off
> (move finished lines to `docs/CHANGELOG.md`). Version: middle number up. Finish by listing the new English lines in `rostering-words.md`.

## Added after Gemini's review (7 December 2026) – also part of your pull request
- **Removing someone from a team** (the × on Rosters → Teams, `unskill`): ask first ("Take Sipho off Tea? His draft turns are cleared."). Clear that
  person's **draft** turns for the team. For turns already **published**, send the removal through the late-changes step so the person is told; never
  leave a ghost turn behind.
- **Cancelling a service** (`cancelDialog()`): "Let the people serving know" starts **ticked**.
- Service dates are a separate small job: `rostering-dates-opus.md`.
