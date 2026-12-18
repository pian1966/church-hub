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

## T4 (teams-screens-a, 18 Dec 2026)

Same places as above (`js/i18n/rosters.js` and `js/lang/st.js`). Every isiZulu, isiXhosa and Sesotho line still needs a fluent speaker. Ordinals (`1st` … `5th`) and the words `Weekly`, `Every 2 weeks`, `Monthly`, `Quarterly`, `Not now`, `Cancel`, `Send`, `Take back`, `Nobody`, `Done`, `Name` were already there and are reused.

- `Teams`
- `People who always serve together, such as a band.`
- `New team`
- `{department} team {letter}`
- `{department} team`
- `Who is in it?`
- `This department has no positions yet.`
- `Which services?`
- `How often?`
- `Certain Sundays`
- `Tap the Sundays the team serves.`
- `{which} Sunday`
- `{list} and {last}`
- `If someone is away`
- `Find a stand-in`
- `Someone else in the same position fills the place.`
- `Serve one short`
- `The place stays empty and the rest of the team serves.`
- `The team stands down`
- `The next team is asked instead.`
- `Team leader`
- `Team leader: {name}`
- `Create team`
- `{team} will be offered first when the roster is filled. Nobody is told until a roster is published.`
- `Choose at least one person and one service.`
- `Set up the team`
- `Change {team}`
- `Change team`
- `Take a break`
- `Serve again`
- `Delete team`
- `Delete {team}?`
- `The team is removed. Scheduled positions already on the roster stay.`
- `{n} request to join it is removed too.`
- `{n} requests to join it are removed too.`
- `{team} is deleted`
- `{team} is taking a break`
- `{team} will serve again`
- `{team} is set up`
- `A team needs at least one person.`
- `A team needs at least one service.`
- `{name} is in {team}`
- `Good news about {role}: you are now in {team}.`
- `{name} asks to join`
- `{name} asks to form a new team`
- `Add to the team`
- `Open the team’s card`
- `with {names}`
- `My teams`
- `You serve with {names}.`
- `Your position: {position}`
- `You are the team leader.`
- `Talk to the department’s leader or the church office: they answer.`
- `To change your team, ask {name} or the church office.`
- `To change your team, ask the church office.`
- `You asked to join {team}.`
- `You asked to form a new team in {department}.`
- `with {team}`
- `Some people here serve in teams ({teams}).`
- `Ask to join a team`
- `Which position?`
- `Which team?`
- `A new team`
- `Who would you like to serve with?`
- `That is as many as a team can hold.`
- `{who} and the church office will see this. Nothing changes until one of them answers.`
- `The church office will see this. Nothing changes until it answers.`
- `Your note`
- `In {team} ({department}), as {position}`
- `Ask`

The other 21 files in `js/lang/`: nothing added (they are translated before a release).

## T5 (teams-screens-b, 18 Dec 2026)

Same places as above (`js/i18n/rosters.js` and `js/lang/st.js`). Every isiZulu, isiXhosa and Sesotho line still needs a fluent speaker. Reused, not new: `Teams`, `Team` (the printed roster's row label, from `js/i18n/import.js` – there isiZulu says "Ithimba", while everywhere else in the team screens isiZulu says "iqembu"; the translator should decide which one the printed row uses), `Undo`, `Close`, `Cancel`, `with {team}`, `Team: {name}`, `Standing in with {team} for {name}` and the "{n} change(s) waiting – use Send updates to tell them" lines.

- `{team} is on {date}. Tap to take it off.`
- `Put {team} on {date} (it is due next)`
- `Put {team} on {date}`
- `{n} person told they’re no longer needed`
- `{n} people told they’re no longer needed`
- `The change waits under Send updates, so nobody is told yet.`
- `Anyone who was told is told they are no longer needed.`
- `{name} can’t serve ({why}), so {position} is open.`
- `{team} is on {date}.`
- `{team} had its last turn on {date}, sooner than its rhythm allows.`
- `Nobody from {team} could be put on {date}.`
- `{team} is off {date}.`
- `Take {team} off {date}`
- `Its scheduled positions on {date} are taken off. Nobody else on the roster changes.`
- `Put {team} on instead of {other}?`
- `{other} is taken off {date}, and {team} is put on.`
- `Swap`
- `{team} serves the {which} Sunday`
- `In {team}`
- `Teams with someone missing`
- `With {team}` is added to Messages and reminders by the screen, not by the data layer, so the day-before note is the one place that builds its words twice (`dayBeforeWords` in `js/store.js` and `TeamsUI.dayNote`).
- What's new on Home: one line, `On the roster, tap a team’s name under a date …` (`js/i18n/tips.js`, `js/lang/st.js`).

The other 21 files in `js/lang/`: nothing added (they are translated before a release).
