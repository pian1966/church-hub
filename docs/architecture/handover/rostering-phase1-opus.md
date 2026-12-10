# Rostering Phase 1 – the part for Opus

**Model: Senior (Opus), high effort.** Publication state, per-team leaders, `firestore.rules`, `js/access.js`, `plan()` and `js/store.js`: by
`docs/architecture/MODELS.md` rule 1 a lighter model must not do this. Start a **fresh chat** from this file. Sonnet builds the screens
(`rostering-phase1-sonnet.md`, `rostering-phase1-me-serve-sonnet.md`) on the same branch once the data layer exists. Fable reads the finished rules
diff once at the end (it does not build anything).
Read `docs/ROSTERING-PLAN.md` first: all eight questions in it are decided. Do not build a second roster system; reuse `js/roster.js`.

## Paste this to Opus
> You are working on Church & Trellis (read `CLAUDE.md`, `docs/architecture/MODELS.md`, `docs/POPIA.md`, `docs/ROSTERING-PLAN.md`, and
> `js/roster.js`, `js/mod-rosters.js`, `js/access.js`, `plan()` in `js/store.js`, `firestore.rules`, `tests/fake-firebase.js`). Work on your own
> branch from the latest `main` (check it – the church asks every time before pushing). Say which tier you are running at.
>
> 1. **Data** (all new fields optional; shapes in the plan, "Data model"): `rosterPeriods/{yyyy-mm}` (`state`, `teams`, `publishedAt`,
>    `publishedBy`); `assignments` gain `state`, `periodId`, `teamId`, `declinedAt`, `trainee`; `teams` gain `leaderIds`, `rosteredBy`
>    (`office` default or `leaders`); `positions` gain `signup` (`open` or `approval`) and `requirements`; `skills` gain `trainee`;
>    `rosterConfig/main` holds `allowLeaderPostPublishEdits` (default false). **A month with no `rosterPeriods` record is published; an assignment
>    with no `state` is published.** The decline reason is **never** stored on an assignment (every partner can read assignments through `crewView`).
> 2. **Rules** (`firestore.rules`, `plan()` and COLLECTIONS in `js/store.js`, the POLICY copy in `tests/fake-firebase.js`, `tests/rules.test.mjs`,
>    and `js/access.js` – leaders per team, never a global setting; keep `firestore.rules` to plain keyboard characters). **Enforce in the rules,
>    not only on screen:**
>    - **Read assignments**: staff and any team leader (so clashes stay visible); a person reads their own only when `state == 'published'`;
>      partners (`crewView`) read only published turns. Volunteers' queries must ask for published turns (rules cannot filter a list).
>    - **Create/update assignments**: `rosterer()` always; a leader only for their own team **and** only if that team's `rosteredBy == 'leaders'`,
>      for draft turns; and for published periods only when `rosterConfig.allowLeaderPostPublishEdits` is true. A leader of an `office` team is refused.
>      A member keeps changing only `status` and `updatedAt` on their own turn.
>    - **`rosterPeriods`**: readable by signed-in people; `rosterer()` may change anything; a leader may only flip `teams.<ownTeam>` between
>      `draft` and `ready`, never `state`; nobody but `rosterer()` publishes. No client deletes.
>    - **`teams`**: `leaderIds` and `rosteredBy` written by Administrators, Pastors and Roster coordinators only. A leader may not appoint themselves.
>    - **`positions`**: `signup`/`requirements` written by `rosterer()`. **`skills`**: a member may create a skill for themselves only for a position
>      whose `signup == 'open'` (that is how "Offer to join" puts them on the team at once); for `approval` positions only a leader of that team or
>      `rosterer()` may create it. Existing positions have no `signup`: treat as `approval` until a coordinator opens them.
>    - **`rosterConfig/main`**: written by Administrators and Roster coordinators; readable by signed-in people.
>    - **Roster messages**: team leaders become allowed recipients of `declined` roster messages (`mayRosterNote`); a decline reason travels only
>      in that message, to `rosterTeam`, the team's leaders and the church secretary (`settings.rosterExtra`). Pastors get counts only.
>    - Leaders never gain access to `people`, `contacts` or pastoral records.
> 3. **Store**: add the new collections and fields; `Store.backfillAssignmentState()` – a **one-off backfill**, Administrators only, idempotent,
>    writes `state: 'published'` on every assignment without one, in batches, and reports a count (no names); it must work in the demo data layer too.
>    Volunteers' and partners' roster queries ask for published turns only. Add `rosterPeriods` to `History.COVER` and `okHist` only if it makes sense
>    (note what you chose). Keep draft assignments out of the offline copy for people who may not read them.
> 4. **The pure rules file `js/roster.js`** (small, tested additions; Sonnet adds the rest): `periodState(periods, ym)` (no record = published),
>    `isVisibleTo(assignment, period, viewer)` – the one function the screens and the rules tests both use – and `canLeaderEdit(team, config, period)`.
>    The screens must not re-implement visibility.
> 5. **POPIA** (`docs/POPIA.md`, a short section "Rostering: drafts, decline reasons and leaders"): purpose, who sees a decline reason, why a reason is
>    not kept on the turn, drafts hidden until published, retention of messages.
> 6. **Tests**: `tests/rules.test.mjs` and `tests/fake-firebase.js` in step – a volunteer cannot read a draft (own or someone else's); a partner with
>    `crewView` cannot either; a leader edits only their own team and only if it is set to `leaders`; a leader of an `office` team is refused; a leader
>    cannot publish or write `state`; post-publish edits only when the switch is on; a member cannot create a skill for an `approval` position but can
>    for an `open` one; legacy assignments (no `state`) and legacy months (no period) stay readable after the backfill and without it for staff; a leader
>    cannot read `people`; the backfill is idempotent. Also `tests/access.test.js` (a leader of Sound cannot act on Welcomers) and `tests/roster.test.js`.
> 7. **Release work** from `CLAUDE.md` for your part (Sonnet finishes the screens; light models do words, help, changelog, brochure wording, NEWS):
>    raise the version, `node tools/stamp-files.js`, run the **full browser test** before pushing (this changes who sees what), and tick or add lines in
>    `docs/ROADMAP.md`. If the church has not set up `docs/RULES-AUTOPUBLISH.md`, give them **both links**: the `firestore.rules` file
>    (https://raw.githubusercontent.com/pian1966/church-hub/main/firestore.rules) and the Firebase rules page
>    (https://console.firebase.google.com/project/church-hub-7ec02/firestore/databases/-default-/security/rules).
>    **Order of release for the church:** publish the new rules, deploy the app, then an Administrator runs the backfill once.
> Never put real names, notes, addresses or keys in the repository. Finish by listing the new English lines in
> `docs/architecture/handover/rostering-words.md` (MODELS.md rule 2).

## Details to settle while building (use the plan's intent; note what you chose)
- Whether `teams.leaderIds` lives on the team record or in `rosterConfig/main` (suggest: on the team, so one read gives the leader).
- How the rules look up "leader of this assignment's team" cheaply (one `get()` per write; avoid fan-out on list reads – suggest a denormalised `teamId` on every assignment, which this file already adds).
- What happens to turns whose `teamId` is missing (legacy): treat as office-run, leaders cannot edit them.
- How `Hub.can('rosters.leaderEdit')` is expressed in `js/access.js` so Sonnet's screens never read `leaderIds` directly.
- Whether the backfill should also set `periodId`/`teamId` (suggest: only `state`; derive the rest on read).

## When you are done
Hand over to Sonnet with the names of the exported functions (`Roster.periodState`, `Roster.isVisibleTo`, `Roster.canLeaderEdit`, `Store.backfillAssignmentState`,
`Hub.can` keys) written at the top of `rostering-phase1-sonnet.md` under "What Opus built". Ask the church to start Fable's one read of the whole rules diff.
