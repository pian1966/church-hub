# Sharing answers to prayer – what the screens may call (for step `prayer-cards-thanks-screens`)

Written by the Senior builder (Claude Opus 5.6) in step `prayer-cards-thanks-data`, 25 Dec 2026.
Design: `docs/architecture/handover/prayer-cards-thanks-design.md` (sections 1, 5 and 12 matter most for screens).

**Only after the data step's pull request has been read by the Architect and merged.**

## Rules for the screens step

- Call **only** the functions below. Never `OfficeLink`, never `firebase`, and never read `settings/prayerCards`, `settings/circle` or
  `settings/circleThanks` yourself.
- Don't change `js/store.js`, `js/office.js`, `js/coffee.js`, `office/circle-rules.js`, `robot/office.js`, `office/firestore.rules` or `firestore.rules`.
  If a screen seems to need it, stop and hand it back.
- Everything stays behind both switches: `Coffee.thanksOn()` is true only when `Coffee.THANKS_LIVE` **and** `Coffee.CIRCLE_LIVE` are. While it is false
  every screen looks exactly as today. Tests switch both on in the page.
- The Store decides whether an answer may be ticked, and why not. Nothing is ever ticked for the church.

## The functions

"Who may change the card" = Administrators, and Pastors with the "settings" tick; never in View as.

| Function | Who | Returns |
| --- | --- | --- |
| `Store.cardReview()` | who may change the card (others: `null`) | As before: `{ round, done, items: [{ day, i, point, answer }] }`. While sharing is on, also `share` on the whole and on each item (below). It starts the mending look by itself. |
| `Store.cardReviewSave(answers)` | the same | As before, and each answer may carry `share: true` or `false` (left out: the tick stays as it was). Returns what `cardReview` gives. **Nothing leaves the church here.** Also call it for an answer whose only change is the tick – then give its `state` and `thanks` too. New codes below. |
| `Store.thanksSend()` | the Google account that registered the church, signed in to the office | Promise `{ sent, back, held: [{ day, i, why }] }`: how many were sent, how many taken back, and ticked ones that may not go any more (`why` as below, or `'words'`). It does all of it: call it after **Done** when `share.toSend` or `share.toTakeBack` is not 0. Safe to tap again after a failure. |
| `Store.thanksBack(day, i)` | the same | Promise `true`: this one answer is unticked and gone from the office. For the row action on a past card. Same codes as `thanksSend`. |
| `Store.thanksStatus()` | who may change the card | Promise `{ state, email, items: [{ day, i, state, why, went, n }] }`, only for answers that were sent. Never rejects. Asks the office at most once a day about each answer. |
| `Store.thanksLook()` | the same | Promise `true` when the mending look put something right: then call `cardReview()` again and draw the page afresh (keep what is typed). **`true` comes once**, to the first call; every later call gives `false` until another look puts something right. So draw the page afresh once, and **do not ask again from that redraw**. `cardReview` has started the look already; calling this only waits for the same look. Never rejects. |
| `Store.thanksNow()` | **every role** | `null` (off, the demo, none, or not here yet – the page is drawn again when they arrive) or `{ all, home }`: `all` for **Churches to pray for** (four weeks, newest first), `home` for Home (this week's only; empty where the weekly card is turned off). |
| `Store.officeEmail()`, `officeSignIn()`, `officeCanSignIn()` | as for the card | The same sign-in as on the card page (`prayer-cards-office-screens-sonnet.md`). |
| `Store.cardPublic()` | as for the card | The church as others see it: use `discreet`, `title`, `place` and `region` for the preview. Never show its `id`. |
| `Store.cardHistory()` | who may change the card | As before. `review.points[i]` may now hold `share` and `sent: { at, by, went, n }`: "Shared with {n} churches" when `share && sent && sent.n`, "Shared" when `share && sent` without `went`. |
| `Coffee.screen(text, names)` | – | What is wrong with a thank-you line as it is typed; give it `review.share.names`. Any code found: the tick can't be set. |

An answer from another church (`thanksNow`): `{ id, discreet, title, place, region, point, state: 'yes' | 'part', thanks, week, from }`. `week` is the Monday this
church was given the request ("You prayed for them in {month}"), `from` the Monday the answer came. `title` and `place` are `''` when `discreet`: write "A church in
{region}". Put everything on the page as text (`esc`).

### `share` from `cardReview`

On the whole: `{ max: 3, ticked, hidden, names, ownerId, toSend, toTakeBack }`. `hidden`: the church is hidden now; `names`: what its thank-you lines may not
hold; `ownerId`: the person who first sent the card – "Ask {name} …".

On each item: `{ ticked, may, why, stand, at, went, n }`.

- Offer the tick when `may` is true **and** the answer on the screen is Answered or Partly answered **and** fewer than `max` are ticked on the screen – you count
  those, because the ticks on the screen aren't saved yet. An item that is `ticked` can always be unticked, also when `may` is false.
- `why` when `may` is false:

| `why` | Say |
| --- | --- |
| `no-card` | Send your prayer card to the prayer circle first. |
| `out` | Your card is out of the circle, so answers can't be shared. |
| `not-sent` | This request was never sent to other churches. |
| `named` | This request went out with your church's name, so its answer can't be shared while your church is hidden. |
| `request` | This request has a phone number, an email address, a link or an @name in it, so it can't be shared. |

- `stand`: `no` | `ready` (ticked, not sent) | `changed` (other words than were sent: send again) | `sent` (ask `thanksStatus`) | `shared` (`went`, `n`) | `nobody` | `back`
  (unticked, still in the office: "Ask {name} to open Answers to prayer: it is taken back when they do." when this isn't the registered person). The Store does this by
  itself: when the registered person, signed in to the office on that device, opens the page, `cardReview` starts the look that takes it back, and sends nothing. The
  screen has nothing to call for it; it only waits for `thanksLook()` and draws the page afresh, once, when
  that gives `true` (it comes once: do not ask again from that redraw). `thanksSend` takes it back too.

### `state` from `thanksStatus`

The whole: `off` | `none` (nothing was sent) | `ok` | `sign-in` | `other-account` | `unreachable`. With the last three, items that aren't known have `state: ''`: show
"Shared" without more, and offer the sign-in where it is `sign-in`.

Each item: `waiting` | `checked` | `shared` (`went`, `n`) | `nobody` | `sent-back` (`why`) | `gone` – it is not in the office any more though it was never seen
to go out: the owner took it back or removed it, or it was never read, or nobody at the church looked for five weeks after it went out. (The design has no words for this one; a suggestion is below.)

### Codes

- `cardReviewSave`: `review/not-allowed`, `review/offline`, `review/changed`, `review/unreachable` as before; new, each with `day` and `i` on the error and nothing
  written: `review/share` (`why`, as above), `review/share-words` (`found`: `phone`, `email`, `link`, `handle`, `name`), `review/share-full`.
- `thanksSend`, `thanksBack`: `office/off`, `office/demo`, `office/not-allowed`, `office/offline`, `office/unreachable`, `office/sign-in`, `office/taken` (signed in to the
  office with another Google account than the one that registered the church), `office/not-sent` (no card of the church in the office).
- `officeSignIn`: `office/off`, `office/in-app`.

## The owner's page (`office/office-page.js`, English only, `textContent` only)

- **Answers to check**: `thanks` where `wait == true`. A record is `{ pid, v, i, state, point, thanks, on, wait, sentAt }`. Its church: `churches/{pid}`; hidden when
  `cards/{pid}.card.discreet` is not `false`; "on the card going out now" when `approved/{pid}.v == v`, else "from an earlier card".
- **The check** is one transaction: read the record again, stop if it is gone or its `sentAt` differs, then `update` **only** `{ wait: false, ok, why, okAt: serverTimestamp,
  by: the owner's address, seen: the sentAt that was on the screen }`; `why` is `''` when `ok` is true, at most 300 characters otherwise. The rules refuse anything else.
- **Take it back**: delete the record; the robot takes it down everywhere at its next run.
- **Remove this church's card**, and removing a registration, must also delete `thanks` where `pid == {id}` **in the same go**: like the card, what is left could be read by
  the next account to hold the registration. The robot does it too, but only at its next run. Delete the church's `thanks` records **first**, then its `cards`, `approved`
  and `cardChecks` records: while `thanks` outlive the card, an unconfirmed registration could be taken over and the new account could read them.
- The robot also holds an answer back when a hidden church's own name stands in the thank-you line, and when the request isn't word for word on the card
  going out now although it says it is. It can't tell anyone but its log ("held back: 1"), so show the owner what `Coffee.screen` finds – with the church's name for a
  hidden one – and offer only **Send it back** for those.
- A hidden church in bold, with the rule: nothing that says who or where – no town, no building, no person, no event that was in the news. If in doubt, send it back.

## New English lines

All through `T('…')`, except the owner's page.

**Answers to prayer**
- `Share this answer with the churches that prayed for us`
- the five lines for `why` above, and `You can share three answers each time.`
- `This is exactly what those churches will see`
- `Andy at Church & Trellis reads it before it goes out. Don’t name anyone, and don’t share one person’s health or troubles in a way that shows who they are. “A member is well again” is fine; “our pastor’s wife” is not.`
- `Your church stays hidden: no name, no town. Take care that the words themselves don’t say who or where you are.`
- `An answer with {what} in it can’t be shared.` (`{what}`: the words `WARN` in `js/mod-support.js` already has)
- `1 answer is ready to share` / `{n} answers are ready to share`
- `Send to the prayer circle`
- `Ask {name} to open Answers to prayer and tap Send`
- `Ask {name} to open Answers to prayer: it is taken back when they do.`
- `Waiting to be checked`
- `Checked – goes out on Monday`
- `Shared with {n} churches on {date}` / `Shared with 1 church on {date}`
- `Sent back: {why}` (there already)
- `No church had been given this request, so there was nobody to tell`
- `Not in the prayer circle any more` (for `gone`; a suggestion)
- `You have changed this answer since you sent it.`
- `That didn’t go through. Please try again.`, `Sign in to send`, `Send it from a browser – the Android app can’t send it yet.` (there already)

**Our past prayer cards**
- `Shared with {n} churches` / `Shared with 1 church`, `Shared`, `Take it back`

**Home and Churches to pray for**
- `Answered prayer`, `Answers to prayer` (there already), `Partly answered` (there already)
- `A church in {region} gives thanks`, `{church} gives thanks`
- `You prayed for them in {month}`
- `See all`

**Owner's page (English only)**
- `Answers to check`, `No answers to check.`, `Hidden church`, `on the card going out now`, `from an earlier card`, `Send it out`, `Send it back`, `Take it back`,
  `This answer changed while you were looking. Look again.`, `No person who can be worked out. For a hidden church nothing that says who or where – no town, no building, no event that was in the news.`

## Tests that are there

`tests/app/support.js`, "Answers to prayer, shared with the churches that prayed", proves the Store with the stand-in office (`window.__fake.office`: it knows `thanks/`, and
`calls` counts every call). The robot and who receives what: `tests/office-robot.test.js`, `tests/circle-rules.test.js`. The rules: `tests/office-rules.test.mjs`.
