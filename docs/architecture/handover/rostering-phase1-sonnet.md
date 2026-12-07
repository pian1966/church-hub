# Rostering Phase 1 – the screens, for Sonnet

**Model: Middle (Sonnet), normal effort** (high effort only for a wording and layout review pass). Screens, the notification gate and the pure
`js/roster.js` logic that is not about who may read what. **Wait for Opus** (`rostering-phase1-opus.md`). Do not touch `firestore.rules`,
`js/store.js` rules, `plan()` or `js/access.js`; if a screen needs a change there, stop and hand it up (`MODELS.md` rule 1). Use `Roster.isVisibleTo`,
`Roster.canLeaderEdit` and `Hub.can(...)` for every visibility decision; never re-work them in a screen.
Read `docs/ROSTERING-PLAN.md` first, especially "Keeping it clean and simple" and the tap budget.

## What Opus built
(Opus fills this in: the exported function names and `Hub.can` keys.)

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
