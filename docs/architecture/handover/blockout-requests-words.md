# Blockout requests ("Ask your team for dates they are away") – new words (MODELS.md rule 2)

Catch-up plan step 3 (Opus): the rules, the data and the date logic. Branch `blockout-requests-rules`, version 0.144.6.

## New words in this step
**None.** Step 3 built no screens, so nothing new goes through `T('…')`. The messages `Store` may show reuse lines that are
already translated ("Only this team’s leaders or the roster team can do this.", "Only the roster team can change this.").
The new permission description in `js/access.js` (`TEAM_PERMS['rosters.askAway']`) is not shown on any screen, like the others there.
`Store.setRosterDue` refuses a bad number with plain English ("Choose a number from 1 to 28."); a screen offering 1–28 never shows it.

The light model therefore has nothing to add to the language files for step 3. Version (0.144.6), `docs/CHANGELOG.md` and
`docs/ROADMAP.md` are done. No help page changes: nothing a person sees has changed yet.

## For step 4 (Sonnet, screens) – what the logic gives you
Read `docs/ROSTERING-PLAN.md`, section "Asking for days away before a roster is due". Use only these; never work the dates or the rules out in a screen.

| Need | Use |
|---|---|
| Is there a prompt for me now? | `Store.awayPrompts()` → `[{ teamId, due, ask }]`: `teamId` is the team ('' = the teams the office rosters), `due` is `{ months, from, to, due, prompt, late }`, `ask` is the `awayAsks` record that already covers it, or `null`. Empty when it isn't time. Reads nothing |
| May this person ask this team? | `Hub.can('rosters.askAway', teamId)` (the team's leaders while they roster it; the office) |
| Who would be asked | `Store.awayAskWho(teamId)` → person ids (pass `''` for the office). Filter out people who can't sign in with the existing `signsIn` if you like, and say how many were left out, as "Ask who's away" does |
| Ask them | `Store.askAway(teamId, due, people, fromName)` → the saved ask, or `null`. Then send the message exactly as `askNote(q, ids)` does today (roster note `awayask`, `turns: [q.id]`, to the people asked). Save the ask **first**, then the message |
| "9 of 14 have answered" | `RosterCore.askCount(ask)` → `{ asked, answered, free, away, waiting }`. Show counts; names of who hasn't answered are fine for the leader; never dates |
| Remind the rest | The same `awayask` message to `askCount(ask).waiting` (the rules accept only people the ask named) |
| The church's rhythm (Rosters → roster settings, the roster team only: `Hub.can('rosters.publish')`) | `RosterCore.dueSettings(Store.rosterConfig())` → `{ every: 'month' or 'quarter', day, before }`; save with `Store.setRosterDue({ every, day, before })` (day and before 1–28) |
| Show the next due date | `RosterCore.nextDue(Store.rosterConfig(), today)` → as `due` above |
| Open or publish a quarter together | `Store.setRosterBlock(ym, 'draft'/'ready')`, `Store.publishRosterBlock(ym)` → `{ months, ids }` (one message per person from `ids`, as today). `Store.rosterBlock(ym)` lists the months |

Things to know:
- The volunteer's side is unchanged: the ask arrives in `awayAsksMe`, the card is `askCard(q)`, and one answer ("I'm free" or adding days away) marks every open ask they haven't answered.
- A team leader's app now holds their teams' asks (`plan()`, `awayAsks:<teamId>`), so `S.list('awayAsks')` has them; it never holds another team's.
- The office's prompt is for the teams the office rosters only; `askPanel()` today shows the newest open ask of any kind – step 4 may want it per team.
- The prompt by message on the prompt date is for the hourly robot (step 6); until then the Home card is the prompt.

## Words step 4 will probably need (English; add with Afrikaans, isiZulu, isiXhosa and Sesotho)
- Ask your team for dates they are away
- Ask my team
- The roster for {months} is due on {date}
- {n} of {all} have answered
- Remind the others (already exists)
- Rosters are made: Every month / Every quarter
- Due on day {n} of the month before
- Remind leaders {n} days before

---

# Step 4 (Sonnet): the screens – new words (branch `blockout-requests-screens`)

All sixteen are already in `js/i18n/rosters.js` (English, Afrikaans, isiZulu, isiXhosa) and `js/lang/st.js` (Sesotho), and `node tests/i18n.test.js` passes.
The isiZulu, isiXhosa and Sesotho wording was written by the model, not by a speaker: please have a fluent speaker read it (Settings → Translations can reword any line).
Not added to the other 21 language files (CLAUDE.md: they are translated in one go before a release).

| English | Where it shows |
|---|---|
| Ask your team for dates they are away | Home card, its confirm window |
| Ask my team | Home card's main button |
| The roster for {months} is due on {date}. | Home card, confirm window, roster settings |
| The roster for {months} was due on {date}. It’s not too late to ask. | Home card when late |
| {first} to {last} | a quarter's months ("January 2031 to March 2031"), everywhere a month is named |
| The teams the office rosters | Home card for the roster team |
| {n} of {all} have answered | Home card once asked |
| Everyone has answered | Home card when nobody is left |
| They add their days away, or say they’re free. You will see how many have answered, never their dates. | confirm window |
| Rosters are made | roster settings |
| Every month / Every quarter | roster settings |
| A quarter is three months in a row, starting in January, April, July or October. They are opened and published together. | roster settings |
| Due on day {n} of the month before | roster settings (the number box sits where {n} is) |
| Remind leaders {n} days before | roster settings (the number box sits where {n} is) |
| Choose a number from 1 to 28. | roster settings, if a number is out of range |

Reused as they were: Ask them, Remind the others, {n} hasn’t / haven’t answered yet, {n} volunteer will be asked in Messages, {n} can’t sign in to Church & Trellis yet…, Nobody on a team can sign in…, Messages are switched off…, Mark {month} ready, Start a draft for {month}, {month} is published (a quarter's name goes where {month} is).

## Left for the light model (step 9), on this branch
This pull request changes what people see, so it still needs, as CLAUDE.md says: the version (middle number up), the What's new line (leaders and the roster team) and a Did you know? tip, the help answers (`docs/help/`: the Home card, "Ask who's away", Roster settings, a quarterly roster), the brochure and `reviewed-for`, the setup tool (`GROW`), the slides, and the CHANGELOG / ROADMAP lines. Sonnet did none of these on purpose (MODELS.md rule 2). The file fingerprints (`node tools/stamp-files.js`) are current.
