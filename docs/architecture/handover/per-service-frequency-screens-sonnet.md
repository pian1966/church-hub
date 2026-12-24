# How someone serves: what a screen may call (for Sonnet; Step 6, Step P and the rest)

Written with Step B1b (`per-service-frequency-data`, 0.161.0). Design: `per-service-frequency-design.md`. The data, the rules and the
Store are built and tested (`tests/app/serving.js`, `tests/serving.test.js`, `tests/rules-rostering.mjs`). If something you need is not
here, **stop and report**: say exactly what is missing.

## What a screen must never do

- **Never write `skills`** (no `Store.put('skills', …)`, no `Store.remove('skills', …)`), and never write a `serveOffers` record of kind
  `join`, `change` or `stop` itself. The functions below do both, in one write where it matters.
- **Never work out whether something is saved at once or sent as a request.** Every answer says it: `how`. To say it *before* the tap,
  ask `Store.servePlan`.
- **Never read `skill.frequency`, `skill.times`, `skill.at` or `skill.pause` directly.** Someone on a break still has their `frequency`.
  Read with `Serving.choice`, `Serving.shortly`, `RosterCore.freqAt` / `onBreak`.
- Never offer **Undo** after serving less where someone looks first: going back up needs a yes. Confirm first.
- Never say a published place was removed: it stays until the person taps **I can't make it**.

## `how`: what happened

| `how` | Means | Say |
|---|---|---|
| `'saved'` | Saved now | "Saved. This starts now." |
| `'sent'` | Nothing changed; the church office has been asked | "Sent – the church office will be in touch" |
| `'both'` | What serves less is saved now, the rest was asked for | "What serves less is saved and starts now. The rest was sent to the church office." |
| `'same'` | There was nothing to change | Keep the window open |

Every function below returns a promise. It **rejects** with a plain English message that has its line in the five languages (show it
with `T(e.message)`). When the message is `'view only'` the app has already said why (offline, View as): show nothing. If `e.saved` is
true, the part that serves less was saved and a request then failed: draw the page again.

Nothing here works offline (nothing waits on the phone).

## The person's own serving (Serve, Me)

A **choice** is `{ frequency, times, at }`: the whole of what the person wants in that position.
`frequency`: the one "how often" for every service without its own (`Serving.FREQUENCIES`). `times`: the service ids; `[]` = every service
the position runs at. `at`: `{ '17:00': 'weekly' }` for a service with its own; leave it out for **Any of my services**.

| Call | Does | Resolves |
|---|---|---|
| `Store.joinServing(positionId, choice, note)` | Joins. `frequency` left out = `Serving.JOIN_FREQ` (Monthly). Anyone may join: on it at once. Someone looks first: a request (the office and the department's leaders see it). An earlier request about the position goes. **You** still tell the leaders and show the welcome (`js/mod-serve.js` `send` does today; it does not call this yet) | `{ how: 'saved', record, requests: [] }` or `{ how: 'sent', record: null, requests: [r] }` |
| `Store.servePlan(positionId, choice)` | **Not a promise.** What `serveChange` would do, without doing it | `{ how, save: the record or null, ask: [{ slot, frequency }] }` |
| `Store.serveChange(positionId, choice, note)` | Saves what serves less now, and makes one waiting request for each service that serves more. The note goes on the requests only. A break stays as it is | `{ how, record, requests }` |
| `Store.takeBreak(positionId, slot, until)` | A break from now. `slot`: a service id, or `''` for all of the position. `until`: the last day (`yyyy-mm-dd`, today or later), or `''` for "Until I say" | `{ how, record, requests }`: `'saved'`, or `'same'` when they are on that break already |
| `Store.endBreak(positionId, slot, frequency)` | **I'm back.** `slot` as above (`''` ends the position's break and leaves a single service's). `frequency` matters only for a record with the old word "break" (below) | `{ how, record, requests }` |
| `Store.stopServing(positionId)` | Stops: the record and every request about it go, and the church office is told, also with no places (step 11b: a record of the stop, `serveOffers/stopped…`, in the same write; screens never see it among the requests) | `{ how: 'saved', record: null, requests: [] }` |
| `Store.remove('serveOffers', id)` | **Take back** a request | – |

- **Requests** (`Store.find('serveOffers', …)`, `personId` = me, `kind` not `'team'`): there can be several for one position, one for each
  `slot`. `slot`: a service id; `'any'` = the services without their own "how often"; none = the whole choice (`times`, `at`).
  `frequency: ''` with a slot = "there too, at whichever suits".
- **The old word "break"** (`frequency: 'break'`, saved before 0.161.0): where someone looks first the person can't end it themselves.
  `serveChange` and `endBreak` answer `'sent'`. Give them the "how often" chips: how often they served before was lost long ago.
- **Taking a service's own "how often" away can be a request** (0.162.0). It joins the others at once only when they are no more often than
  its own was. Otherwise its own stays for now (the saved record still has the line), `how` is `'sent'` or `'both'`, and the request is
  `{ slot: that service, frequency: '' }` when it is to join services that stay together, or `{ slot, frequency: the word asked for }` when it
  would be alone. Example: weekly at 10am and quarterly at 5pm, changed to weekly at 5pm only: saved now, 5pm only and still quarterly;
  asked for, 5pm weekly.
- When two or more services are to share one "how often" that none of them has yet, the request is one for the whole choice (no `slot`),
  as below: one by one each would get its own, which together is more than the person asked for.
- Changing every service for others at once (8am → 5pm only) is one request; they keep the old one until the yes.

## Reading

| Call | Gives |
|---|---|
| `Serving.choice(skill, position, settings, today, fmt)` | `{ served, commits: [{ slot, slots, frequency }], breaks: [{ slot, until }], lines }`. `lines` are the plain words: "Monthly, at 8am or 10am"; "Taking a break from 10am until …" |
| `Serving.shortly(skill, position, settings, today, fmt)` | A few words for a list: "Monthly", or every line joined with " · " |
| `Serving.wholeBreak(skill, today)` | `{ until }` when all of the position is on a break, else `null` |
| `Serving.fillCount(skills, position, slot, today)` | Who can fill it. Always pass `slot` where there is one, and today |
| `RosterCore.onBreak(skill, position, day)`, `freqAt(skill, slot, day)` | Is everything there on a break; the word at one service that day |

Always pass today: without it, a break that has ended still counts as one.

## The church office (Rosters, People)

Ask `Hub.can` first, as the screens do now. Each is refused for anyone but the roster team.

| Call | Does | Resolves |
|---|---|---|
| `Store.answerServing(requestId, auditText)` | **Yes** to a request to change or stop: only what was asked changes, on the record as it is now; the request goes in the same write. No longer in the position: added with what was asked | The record; `null` for a stop |
| `Store.acceptJoin(requestId, Serving.USUAL_FREQ, auditText)` | **Yes** to someone who asked to join (the office, or the department's leader). Then send the welcome, as now | The record |
| (unchanged) | **Not now**: `status: 'declined'` and `reply` on the request, as `rosters:offernosend` does | – |
| `Store.addServing(positionId, [personIds], choice)` | Adds several people with one choice, in one write. `frequency` left out = Monthly | `{ added: [ids], already: [ids] }` (already there: left as they are) |
| `Store.setServing(personId, positionId, choice)` | Changes someone's whole choice for one position they are in (People → Edit volunteering), saved at once whatever it is. Their breaks and "still learning" stay; give `pause` only to change the breaks | The record |
| `Store.setLearning(personId, positionId, true or false)` | **Still learning** / **Signed off** | The record |
| `Store.unmatchedNotes()` | **Not a promise.** The lines about places that no longer match: `[{ id, body, … }]`, as Home's To do and Messages show them | – |
| `Store.unmatched()` | The same as data: `[{ personId, positionId, why: 'stopped' / 'service' / 'break', slots, cleared, stay, look, at, last, stop }]` (Step 8a's summary); `stop`: the id of the record of their own stop, or `''` | – |

## Screens that still read `frequency` or `times` directly

Changed in B1b only where a break would have shown as "Every 2 weeks". Still to do in the screen steps:

| Where | What |
|---|---|
| `js/mod-rosters.js` `assignDialog` | `k.frequency === 'emergency'` (twice): use `R.freqAt(k, slot, s.date)`. It also doesn't say when someone is on a break at that service |
| `js/mod-rosters.js` names under a position | Uses `Serving.shortly`; the services after it (`narrower`) come from `Serving.skillSlots`: with lines of their own they are named twice |
| `js/mod-rosters.js` `offerText` | Names the service of a request (`slot`); "now …" reads `frequency` and `times` for a record without `at` or `pause` |
| `js/mod-rosters.js` `askWho` | Leaves out people on a break today. It doesn't know the last day asked about, so someone back next week is left out: use `Store.awayAskWho` |
| `js/teams-ui.js` team window (the note on a person's chip) | `k.frequency === 'emergency'`: ask at the team's own services |
| `js/mod-me.js` `renderServe` (`why`), `offerDialog` and `send` | The window has one "how often" for every service. A service's own line is kept only while that answer isn't changed |
| `js/mod-serve.js` `send` | Still writes `skills` and the request itself: move it to `Store.joinServing` |
| `js/people/profile.js` `volunteerDialog`, `saveVolunteer` | Service ticks for all positions together; writes `skills` through `Store.put` (which tidies the record and keeps `at` and `pause`): move it to `Store.setServing` and `addServing` |
