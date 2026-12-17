# Teams – the new English lines (for T6, the words check)

Every line below is in `js/i18n/rosters.js` (English, Afrikaans, isiZulu, isiXhosa) and in `js/lang/st.js` (Sesotho). The team word used:
Afrikaans **span**, isiZulu **iqembu**, isiXhosa **iqela**, Sesotho **sehlopha** (as on "Tell the prayer team"). **Every isiZulu, isiXhosa
and Sesotho line here needs a fluent speaker** (written by Opus in T2). T4 and T5 add their lines below.

## T2 (teams-data, 17 Dec 2026)

**The reminders robot** (the email and the SMS; `robot/roster-reminders.js`):
- `with {team}` – after the position: "You are serving on Guitar with Band A, Sun 14 Mar, 10am."

**The roster engine** (`js/roster.js`: reasons on suggestions, gaps, the check before publishing, a team's card):
- `Team: {name}`
- `Standing in with {team} for {name}`
- `{team} serves one short: {name} is away`
- `{team} stands down: half or more of the team can’t serve`
- `{team} stands down: {names} can’t serve`
- `No room beside {team}`
- `None of {team}’s positions are needed at this service`
- `no room: the position already has the people it needs`
- `{team}: {name} isn’t with them on {date}`
- `{name} is no longer in {position}`
- `{name} is taking a break from {position}`
- `{name} serves at other services`
- `{name} is also in {team} at the same service`
- `{name} chose Emergency only for {position}`
- `{name} is asked more often than they chose for {position}`
- `Only one person is left in {team}`
- `{team} serves two Sundays running: it stood in for {other} on {date}`

**Messages** (`js/notes.js`, worked out on the phone):
- `Asking to join a team`
- `{name} asks to join {team}`
- `{name} asks to form a new team in {department}`

The other 21 files in `js/lang/`: nothing added (they are translated before a release).
