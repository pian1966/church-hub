# Rostering – two screens left after the final review (Sonnet)

**Model:** Middle (Sonnet). Start once `rostering-fixes-opus` is merged and the rules are published. Read `docs/ROSTERING-PLAN.md` ("Decisions after the final
review") first. **Don't touch `firestore.rules` or `js/store.js`**: both are screens over data the person already holds, so neither needs a new read.

## 1. Children's ministry: "Show other teams' drafts"
The owner decided (8 Dec 2026) that Children's ministry sees other teams' drafts only when they ask, to keep their pages tidy. The rules still let them read drafts.
- Off every time the page opens; a switch or chip with an icon and a tooltip, not a "More" menu.
- Who it is for: `H.user().appRole === 'kids'` and not a manager. Their own team's drafts always show: a team they lead (`Hub.can('rosters.lead', teamId)`).
- Filter where turns are drawn (`seeable` / `isVisibleTo` in `js/mod-rosters.js`), with `RosterCore.isDraft`. Keep the full list for clashes: hiding a draft
  must not hide it from `candidates`, `check` or the warning below.
- The same for the print window: `heldDrafts()` counts what they hold, so decide with the owner whether Children's ministry is offered "Include drafts" at all.

## 2. A warning when someone is already on a draft that day
Anyone rostering a person who is on any draft turn **that day** (not only at that service) sees who is rostering them, before adding.
- `RosterCore.candidates` (`js/roster.js`) already returns `elsewhere: [{ teamId, turnId }]`, but only for the **same service**; `whoElse(c)` turns it into words and the
  **Message** button (`rosters:lmsg`) is there. Widen it to the same date, in `js/roster.js` with a test, so the leader's list and the office's `assignDialog` agree.
- `coverFor` doesn't return `elsewhere`: it returns ids, and leaves out anyone already at that service.
- It is a warning, not a block (amber). Draft turns carry no answer yet, so say "is on a draft for …", never "is serving".
- Auto-fill (`autofill`, `lfill`) should show the same mark on its suggestions.

## Learned on the way
- **Auto-fill treats a trainee as a full volunteer.** `autoFill` never looks at `skills.trainee`, so "Fill the gaps" can put someone who is still learning alone on a
  place. Adding them by hand does it right (`data-trainee`). Not part of the review, so left alone: ask the owner, then fix it in `js/roster.js` with a test.
- A leader's permissions for one turn: `Hub.can('rosters.leaderEdit', teamId, 'yyyy-mm', turn)`. In a month put back to draft, its published turns say no.
- A month with no `rosterPeriods` record is closed to a leader (`closed` in `renderTeamRoster`) and published to everyone else.
- `updatedBy` is set by the store (`whoSet`); screens never write it. It could answer "who put them on?" in the turn window one day.
- Deleting a service: `S.removeServices(ids)` (a promise). Saying yes to an offer: `S.acceptJoin`. A message that may only go once: `S.noteOnce`.
