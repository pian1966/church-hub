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

---

# Step 2 (Sonnet, medium) – what was built, branch `replacements-screens`

Built on `main` at #493 (0.142.7). Every screen uses only the functions above; nothing in a screen works out who may be asked or when.

## New words (English, Afrikaans, isiZulu, isiXhosa in `js/i18n/rosters.js` and `common.js`; Sesotho in `js/lang/st.js`)
- When someone can’t make it
- Tell my leader
- Ask the next free person
- {name} has until {time} to answer
- Asked: {names}
- Nobody could take {name}’s place
- Nobody could take {name}’s place:
- A place is needed
- Can you take {name}’s place?
- {name} can’t make it. Could you take their place? Please answer by {time}:
- We’ll ask the next free person to take your place, one at a time.
- Nobody else is free that day, so your leader will find someone.
- Stopped: they can come after all
- Nobody could take your place. Your leader and the church office have been told.
- They can come after all
- I can come after all
- Stopped asking – they’re serving again
- the next person
- Their turn is theirs again, and nobody else is asked.
- Tells your leader, and asks the next free person to take your place

Words already there and reused: Can’t make it?, Send, Cancel, Sorry, I can’t, Yes, I’ll do it, Ask the whole team, Anything to tell your leader…,
Thanks – we’ve asked {name}, Thanks for letting us know, No longer needed, {name} is taking {other}’s place, {name} is taking your place.
isiZulu, isiXhosa and Sesotho were written by Claude: a fluent speaker should read them (as for the other new words).

## For the light model (step 9), on the same branch
- Raise the version (this is a new feature: middle number, so the brochure, setup tool, `NEWS_FOR` and the slides follow the middle-number rules in `CLAUDE.md`), then `node tools/stamp-files.js`.
- What's new (`js/tips.js`, for Administrators, Pastors, Roster coordinators and team leaders: the new setting; for everyone: "if you can't make it, your team may ask the next free person").
- Help pages: `docs/help/rosters.md` (the team setting; the turn's "Asked: …" list; "They can come after all"), `docs/help/me.md` ("I can come after all"; what Tim sees under a turn) and `docs/help/messages.md` ("A place is needed"; "Can you take …'s place?").
- Brochure, setup tool (`GROW` item for the team setting), slides.

## Things to know
- **Who may stop a chain.** The rules let only the person who can't come and the roster team stop it, so the team's leaders see the list ("Asked: …", who now, by when, "A place is needed") but have no stop button. Not changed: the rules are Opus's.
- **A turn with no `teamId`** (a turn from before drafts, not yet prepared) can't start a chain (the rules need the team on the stored turn). It follows today's "Can't make it?" window instead.
- **Without Messages** the team's choice "Ask the next free person" is ignored (`chainOn`): the ask is carried by a message.
- **"Ask the whole team"** keeps today's window, with "Ask the whole team" ticked; **"Tell my leader"** keeps it as it was, with "Just tell my leader" ticked.
- **Moving on when nobody answered.** `moveDue` runs a moment after data arrives, when Rosters opens, when an ask shows under a turn on Me, and every 5 minutes. It moves on only when the person who can't come, a leader of that team or the roster team has the app open. The hourly robot (step 6) is the main clock.
- **Messages** from the chain are written in the sender's language (as all roster messages are); the title of "Can you take …'s place?" and of "A place is needed" is shown in the reader's language (`rosterTitle`).
