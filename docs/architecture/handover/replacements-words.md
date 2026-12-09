# Replacements ("Ask the next free person") – new words (MODELS.md rule 2)

Catch-up plan step 1 (Opus): the rules, the data and the logic. Branch `replacements-chain`, version 0.142.6.

## New words in this step
**None.** Step 1 built no screens, so nothing new goes through `T('…')`. The one new permission description in `js/access.js`
(`TEAM_PERMS['rosters.onDecline']`) is not shown on any screen, like the others there.

The light model therefore has nothing to add to the language files for step 1. Version (0.142.6), `docs/CHANGELOG.md` and
`docs/ROADMAP.md` are already done. No help page changes: nothing a person sees has changed yet.

## For step 2 (Sonnet, screens) – what the logic gives you
Read `docs/ROSTERING-PLAN.md`, section "Replacements". Use only these; never work the rules out in a screen.

| Need | Use |
|---|---|
| The team's choice | `RosterCore.onDecline(team)` → `'leader'` (default), `'next'` or `'team'`; saved as `teams/{id}.onDecline` |
| May this person change it? | `Hub.can('rosters.onDecline', teamId)` (the office, Pastors, the team's leaders while they roster it) |
| Start the chain when someone can't come | `RosterCore.chainStart(turn, Date.now(), RosterCore.serviceMs(service), oldSwap)` → the fields for `serveSwaps/{turnId}`, or `null` (nobody free: just tell the leader). Save the turn's "declined" first, then the ask, then its "Can you take …'s place?" message (roster note `cover`, to `[toId]`) |
| Someone asked says no | `RosterCore.chainNext(swap, Date.now(), serviceMs)` → the changes. If it returns `status: 'needed'`, also send roster note `needed` to `R.hearsDecline(turn, teams, rosterTeam)`; otherwise send `cover` to the new `toId`. Save the ask **first**, then the message, as two writes: a roster message is near Firestore's limit of 1000 steps per request, so it never shares a write with anything else |
| Someone asked says yes | As today (`answerSwap`): the turn first, then `status: 'taken'` |
| Nobody answered in time | `RosterCore.chainDue(swap, Date.now())`: the app of the person who can't come, the team's leaders or the roster team then does the same as a no. The hourly robot will do it too (step 6) |
| They can come after all | Set their turn back to accepted, then the ask to `status: 'stopped'` |
| The leader's view of who was asked | `swap.asked` (in order), `swap.toId` / `swap.toName` (being asked now), `swap.untilMs` (answer by), `swap.status` (`asked`, `taken`, `needed`, `stopped`) |

Things to know:
- In a chain, the "Can you take …'s place?" message comes from whoever moved it on, so `rosterPart` in `js/mod-messages.js` (which shows the card only when
  `m.fromId === sw.fromId`) must also show it for chain asks (`sw.mode === 'next'` and `RH.swapFor(sw)`).
- `needed` notes are shown with their own title and words (`m.title`, `m.body`); the reader's-language title can be added then.
- A plain "Sorry, I can't" (`status: 'declined'`) is refused in a chain: use `chainNext`.
- Leaders get their teams' asks through `plan()` (`serveSwaps:<teamId>`), so `S.list('serveSwaps')` holds them.

## Words step 2 will probably need (English; add with Afrikaans, isiZulu, isiXhosa and Sesotho)
- When someone can't make it
- Tell my leader
- Ask the next free person
- Ask the whole team
- {name} has until {time} to answer
- Asked: {names}
- Nobody could take {name}’s place
- A place is needed
