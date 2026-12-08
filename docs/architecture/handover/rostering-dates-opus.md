# Rostering – who sets the service dates (Opus part, then Sonnet part)

**Decided 7 December 2026 (the owner):** only **Roster coordinators, the church secretary and Pastors** set and change service dates (the upcoming
Sundays, special services, cancelling a service). Administrators keep it because they can do everything; nobody else. Today the dates live in
Settings → Church Services (`settings.manage`), so a coordinator has to ask an Administrator, and the rules only let `rosterer()` write `services`
(Administrators, Roster coordinators, `may('rosters')`), so Pastors and the secretary cannot.

## What Opus built (Part 1, 0.139.2) – for Part 2
- Ask **`Hub.can('rosters.dates')`** (no team, no month). True for Administrators, Roster coordinators, every Pastor, and the people in `settings.rosterExtra`
  (the church secretary) unless they are an attendee. The rules say the same (`firestore.rules` services `setsDates`). `plan()` needed no change: everyone already reads `services`.
- **Deleting (changed 8 Dec 2026: only the roster team deletes a service; the rest of this point no longer holds):** the roster team as before. A Pastor or the secretary may delete only a service nobody is serving at (no `crews/{service}` record; that record is only kept while
  "Who's serving with you" is on, so the screen must check the turns too). One with people on it is **cancelled**, which keeps its record. Don't offer them Delete for it.
- **"Let the people serving know"** (owner's yes, 8 Dec 2026; rules built): everyone with `rosters.dates` may send it, with the existing `tellService`. For a Pastor without the rosters
  tick or the secretary the rules allow one message per person, about one published turn, never to someone who said no, and only what is true of the service now – so save the
  service first, then tell (`cancelSave` already does). In `cancelDialog` and `cancelSave` change `manager()` to `Hub.can('rosters.dates')`. With "Who's serving with you" off, a
  secretary on Basic access can't see who is serving, so there is nobody to tell: say so instead of hiding the tick box without a word.
- **`settings.rosterExtra` may hold more than the secretary** (Settings → Church Services: who else hears about roster replies). Everyone in it can now set dates: say so there.
- Version history of a service is kept for the roster team and Pastors, not for the secretary's changes (`Live.historyMay`, `okHist`).

## Part 1 – Opus (done 7 Dec 2026; high effort, fresh chat; do after the Phase 1 rules, before Fable's read)
> Read `CLAUDE.md`, `docs/architecture/MODELS.md`, `docs/ROSTERING-PLAN.md`, `firestore.rules` (the `services` match and `rosterer()`), `js/access.js`,
> `plan()` in `js/store.js`. Work on your own branch from the latest `main`. Say which tier you are running at.
> 1. **Rules**: `services` create, update and delete allowed for Administrators, Roster coordinators (`rosterer()`), **Pastors**, and the **church
>    secretary** (`settings.rosterExtra`, never an attendee – copy how the Events and Petty rules test the secretary). Nobody else, including team leaders
>    and Care Group leaders. Reading stays open as now. Keep `okAt()`. A cancelled service keeps its record (no hard delete of one with turns on it,
>    unless the rules already allow it – note what you chose).
> 2. **`js/access.js`**: a key `rosters.dates` (true for those four), used by the screens; nobody reads roles directly. Update `plan()` in `js/store.js`
>    and the POLICY copy in `tests/fake-firebase.js` in step.
> 3. **Tests** (`tests/rules.test.mjs`, `tests/fake-firebase.js`, `tests/access.test.js`): coordinator, pastor, secretary and Administrator may add, change
>    and cancel a service; a team leader, a Care Group leader, a volunteer and a secretary who is an attendee may not; reading unchanged.
> 4. Release work as in `rostering-phase1-opus.md` (version, `node tools/stamp-files.js`, full browser test, rules links). Tell the church the rules must
>    be re-published.

## Part 2 – Sonnet (after Part 1)
> Read `CLAUDE.md` and this file. Add a **Service dates** tab under **Rosters** (not Settings): upcoming Sundays and special services, add, change time or
> venue, cancel (with "Let the people serving know" **ticked by default**), shown only when `Hub.can('rosters.dates')`. The regular service times and venues
> stay in Settings → Church Services (Administrators). Move the "Every week" adder and the cancel dialog's code, do not copy it. Words in the five
> languages, help page, setup tool (`GROW` item: "Choose who sets service dates"), a NEWS line, the roadmap tick. Check at 390px.

## For Fable's read (add to the checks)
10. **Service dates:** can a team leader, a volunteer, a Care Group leader or a secretary who is an attendee create, change or delete a `services`
    document? Can anyone outside Administrators, Roster coordinators, Pastors and the church secretary?
