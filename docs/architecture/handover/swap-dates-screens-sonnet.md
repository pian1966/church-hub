# Swapping dates: what the screens may call (steps 20 and 21)

Written with step 19 (`swap-dates-data`) and changed by 19b (`swap-dates-fixes`: the shape of a request, the no, today's buttons), Claude Opus 5.6, 29 December 2026. This page is the whole list of what a screen may use. If a screen
needs something that is not here, stop and say so: `js/store.js`, `js/roster.js`, `js/notes.js` and `firestore.rules` are not Sonnet's.
No screen calls any of it yet, so nobody sees swapping until step 21.

**The owner's answers.** The list shows dates with names, and never a reason. A swap is done when the other person says yes; the department
leader is told, not asked. "I can't make it" never lists who is free, and a volunteer never sees another volunteer's reason. Each phone checks
its own person only.

## 1. The calls

`turnId` is always the asker's own scheduled position. It is also the id of the request (`serveSwaps/{turnId}`), for both people.

| Call | What it does and answers |
|---|---|
| `Store.swapOn()` / `Store.setSwapOn(true or false)` | The church's switch, on until the church office switches it off. `setSwapOn`: the church office only (`Store.rosterOffice()`), a promise. Off: `swapDates` is empty; a request already sent can still be answered |
| `Store.swapDates(turnId)` | `[{ id, personId, name, serviceId, positionId, date }]` in date order: the dates this person could have for theirs, and who has each. At once, and it reads nothing from the database. `[]` when there is nothing to offer, for whatever reason: **show no Swap button then, and never say why** |
| `Store.swapAsk(turnId, id)` | Asks for one of those (`id` from the list). A promise of the request. It sends the message itself |
| `Store.swapsOpen()` | The requests that can still be answered and are about this person: those they sent and those sent to them. Each as `swapSee` gives it. Only about the person using the app, never someone else on the same sign-in |
| `Store.swapSee(turnId)` | One request about this person, or `null`: `{ id, mine, otherId, other, status, untilMs, x, y, open, can, why }`. `mine`: they asked (otherwise they were asked). `other`: the other person's name. `x`: the asker's date, `y`: the other one, each `{ id, serviceId, positionId }` (`y.serviceId` is `''` when this phone does not hold it any more). `status`: `asked`, `taken`, `declined` (they said no; read it here, never from the record: the record's own `status` stays `asked`). `open`: it waits, has not lapsed, and both dates are still with the same two people. `can`, `why`: only for the person asked, while it is open – could they take `x` |
| `Store.swapYes(turnId)` | The person asked says yes. A promise. One write moves both dates and closes the request; then the asker, the church office and the department's leaders are told |
| `Store.swapNo(turnId)` | The person asked says no. A promise, `true`. It is final for this request; the asker may ask again. The asker's own phone tells them, with no reason (section 4) |
| `Store.swapBack(turnId)` | The asker takes back a request nobody has answered. A promise, `true`. Its message goes too when it was not opened yet |
| `Store.swapsBack()` / `Store.swapsBackSeen()` | Requests this phone took back by itself: `[{ id, swap, toId, name, serviceId, otherServiceId, why, at }]`. Say it once, then call `swapsBackSeen()`. `Store.onChange` fires when there is a new one. Kept in memory only |
| `Store.swapSays(message)` | Under the message `covered` about a swap: `[{ personId, name, why }]`, who may be overcommitted because of it (`why` is a translated sentence). Only on the church office's and the department's leaders' phones; `[]` otherwise |

**When a promise is refused** the error has `e.message`, translated, to show in the red toast, and `e.code`:

| `e.code` | From | What it means |
|---|---|---|
| `changed` | ask, yes | "That date has just changed. Please choose again." Draw the page again |
| `closed` | yes, no, back | "This request is no longer open.": answered, taken back or lapsed |
| one of the words in section 2 | yes | They can't take the date |
| `failed` | any | "That didn’t work – please try again" |
| none, message `view only` | any | No signal, or "View as": the app has said so already, so show nothing more. Nothing about a swap waits offline |

## 2. The word why (`why`), for that person's own eyes only

Never put it, or anything made from it, in a message, in the request or on anyone else's screen. When `can` is false, show the sentence and only
**No thanks**, never a **Yes**.

| `why` | It means | For example |
|---|---|---|
| `away` | They are away that day, or at that service | You are away that day. |
| `break` | They are taking a break there | You are taking a break from this position. |
| `service` | They do not serve at that service | You don't serve at that service. |
| `serving` | They have a place at that service already | You are already serving at that service. |
| `day` | They have a place at another service that day, and have not said yes to several services a day | You are already serving that day. |
| `learning` | They are still learning the position | You are still learning this position. |
| `position` | They no longer serve in that position | You no longer serve in this position. |
| `no` | They said no to something at that service | You said you can't come to that service. |
| `gone` | That service was cancelled or is not there | That service is not taking place. |
| `declined` | (`swapsBack` only) They said no to their own date | |
| `changed` | (`swapsBack` only) Someone else has one of the two dates now | |

## 3. What the screens must do

1. **A request with `swap` on it is never an ordinary request.** `answerSwap` (`js/mod-rosters.js`) already hands it to `Store.swapYes` and `Store.swapNo`, whatever the
   person's role, and `swapSaid` shows the answer or the refusal's own words: keep that. The words are still those of an ordinary request: `swapCard` and `swapLine`
   (`js/mod-rosters.js`), the To do line there, `js/mod-me.js` `swapBit` and "passed on", and `js/mod-messages.js` `rosterPart` read `serveSwaps` too. Where the record
   has `swap`, use `swapSee` for what they say (`swapLine` would say "You asked everyone in this position"). Never offer Yes when `can` is false.
2. Never read `cover` or `coverNames` for a swap, and never write `serveSwaps`, `swapped` or two scheduled positions yourself.
3. **Swap** is offered beside **I can't make it**, only when `swapDates(turnId).length` is not 0.
4. A request that lapsed or no longer stands is not shown (`open` is false). The asker may ask again.
5. Say who will be told: the other person, and once they agree the department leader and the church office.
6. A person who does not use the app never answers: a volunteer's phone cannot know who does. The request lapses after three days, or when the earlier of
   the two services starts.
7. Where **Swap** is never there: a date they said no to, a learner's extra place, a place in a team's date, a service that has started or was cancelled,
   a date they are already waiting for an answer about, and a date they themselves got by a swap or from someone else (see section 5).
8. A request can disappear with no note to say why (the church office changed a date, or another of the asker's devices took it back): show "This request is no
   longer open.", never an error.

## 4. The notes

- Between the two people: the roster message `cover` (the asker's request, and the news of a yes). To the church office and the department's leaders: `covered`.
  The words are in the message already; there is no new kind of message.
- **The no is not a message.** The asker's own phone works out a note, "Sipho can't swap", from the request (`js/notes.js` `swapNo`): `about: 'swapNo'`, `aboutId` their
  scheduled position. It is never stored and **brings no phone notification**: they see it when they open the app. It goes when they ask again, or once the date
  is over. A button to the date on Me → Serving would help.
- **On the church office's phones only**, a note worked out there and never stored, when the swap put someone at a service with somebody they should be
  kept apart from (`js/notes.js` `swapApart`; worked out from the dates themselves, so it stays when the request is replaced or deleted): `about: 'swapApart'`, `aboutId` the scheduled position, `level: 'bad'` (red). It needs a button to the
  roster on that day, and a line in To do. It goes by itself when one of the two is moved. It must never be shown, or hinted at, to anyone else.

## 5. How it works, and what it does not do

- **The records.** The request is one to everyone with a single person in it: `toIds` holds the person asked, `toId` is empty until they say yes (then it is them, with
  `toName`), `nos` holds them once they said no. Two fields more: `swap` (the other scheduled position's id) and `untilMs` (when it lapses). A scheduled position that was given away in a swap has `swapped`: the id of the one given for it. The church's switch is
  `rosterConfig/main.swapOn`.
- **The database** (`firestore.rules`: `asksCover`, `trades`, `handsOver`) checks at asking that the person asked has the other date, in the same position; at
  the yes that each still has theirs, that both are published and neither was declined, that the request waits and has not lapsed, and that both dates and
  the request change in one write. It cannot check days away, breaks or Keep apart, nor whether a place is a learner's, part of a team's date or at a service that has started: the phone of
  the person asked looks at those before a yes (`swapStands`, `swapHalf`).
- **Phones on an app from before this version** show a request as "… asks if you can take their place". A member's Yes there is refused whole (the date, the request
  and both messages), their "Sorry, I can't" works. For an Administrator or a Roster coordinator on such a phone the database can't refuse it: the asker's date becomes
  theirs, they keep their own, and everyone is told that they took the place.
  Where the asker and the person asked share one sign-in, such a phone still shows the card to everyone on that sign-in, but the asker's own Yes there is
  refused (step 19c, `answersAsk`: whoever is named as having taken the place must be one of those asked), for an ordinary request to everyone too, and this
  version doesn't show an ordinary one to the person who asked it. On such an older phone anyone's "Sorry, I can't" on that sign-in still counts as the no.
- **The asker can be on their own list.** A scheduled position keeps its list of who could step in (`cover`) when it changes hands, so the date someone
  received in a swap often still lists them, and **Ask everyone in this position** (`askTeam`, `js/mod-rosters.js`) sends the whole list. The database never
  lets the asker be named as having taken their own request (the read of step 19c: `answersAsk`, `now.toId != was.fromId`), and the card is not shown to
  them. Still to do on the screens: `askTeam` should leave the asker out of the people it asks, and `coverDialog` should offer the choice only when somebody
  else is on the list (today a list holding only the asker offers it, and the request then waits for nobody; their leader and the church office are told as always).
- **A date that already carries `swapped`** naming the asker's date (only after the earlier request was deleted by hand) can't be handed over again: the yes is
  answered with "That date has just changed." The church office can still move the two people.
- **Two people on one sign-in** may swap with each other: each request shows on the phone when it is switched to the person it is for.
- **The engine** (`js/roster.js`): `swapDates`, `swapHalf`, `swapStands`, `swapFree`, `swapUntil`, `swapTo` (who is asked).
- **Taken back by itself**: about three seconds after anything changes on the asker's phone, while a request of theirs waits and no longer can go
  ahead. The church office's app removes a waiting request when it puts someone else on one of the two dates or takes them off.
- **A limit that was there before.** The request about a scheduled position is one record. When it was answered with a yes, the person who now has the date cannot
  replace it, so they are not offered a swap for that same date (nor could they ask one person to take it, before this step). The church office
  can still change it.
- **While "doubling up" is switched off** (`settings.rosterDouble`), a place at another service on the same day is not looked at, as for "Ask the
  next free person" today. The reader's phone still says "may be overcommitted" afterwards.
