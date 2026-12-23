# Prayer cards through the office – what the screens may call (for step `prayer-cards-office-screens`)

Written by the Senior builder (Claude Opus 5.5) in step `prayer-cards-office-data` (app 0.160.10), 21 Dec 2026.
Design: `docs/architecture/handover/prayer-cards-office-design.md` (sections 5, 9, 12 and 14 matter most for screens).

**Run at Claude Sonnet 5.5, effort medium, only after the data step's pull request has been read by the Architect and merged.**

## Rules for the screens step

- Call **only** the functions below. Never call `OfficeLink` (`js/office.js`) directly, never touch `firebase`, and never read
  `settings/prayerCards` or `settings/circle` yourself: the Store does it, with the limits the design needs (one fetch a day per church,
  Administrators only, never offline or on a shared computer, members never call the office).
- Don't change `js/store.js`, `js/office.js`, `js/coffee.js`'s rules, `office/circle-rules.js`, `office/firestore.rules`, `firestore.rules` or
  `robot/office.js`. If a screen seems to need a change there, stop and hand it back (MODELS.md rule 1).
- Everything stays behind `Coffee.CIRCLE_LIVE`. While it is `false` (as merged) every screen must look **exactly as today**: the live prayer
  circle stays "The prayer circle starts when Church & Trellis opens to other churches…", and the demo keeps `SampleChurches`.
  Tests turn it on with `page.evaluate(() => { Coffee.CIRCLE_LIVE = true; })`.
- A card from the office has `id` = the church's **circle id** (16 characters), never a project id. "Pay for another church" uses that id
  (`forChurch` in `Coffee.payLink`); the office robot maps it back later (tasks 063/067). Never show or send our own project id to another church.
- Draw every card with the existing `prayerCard(c, opts)` in `js/mod-support.js`: the shape is the same
  (`{ id, discreet, title, place, region, where, photo, points, needsHelp }`).
- The owner's page (`office/office-page.js`) puts everything on the page with `textContent`, never HTML, as that file already insists.

## The functions (all on `Store`)

All the Promise ones reject with an `Error` whose `code` is one of the codes listed; show the matching line from "New English lines".

| Function | Who | Returns |
| --- | --- | --- |
| `Store.cardPublic()` | anyone (the page shows it to Administrators) | The church's card **exactly as it would go** to other churches (`Coffee.publicCard` of `settings.prayerCard`). Show this before Send ("exactly what goes"). Its `id` is our project id: never display it. |
| `Store.cardRegistration(contactEmail?)` | Administrators | `{ projectId, name, country, contactEmail }` – what registering the church with the office sends the first time (task 062: show it before the first Send). `contactEmail` is `''` unless you pass one; `cardSend` then uses the office address. |
| `Store.officeCanSignIn()` | anyone | `false` inside the Android app (Google's window can't open there for the office yet) → show "Send it from a browser". `true` in a browser. |
| `Store.officeEmail()` | Administrators, and Pastors with the "settings" tick | Promise: the Google address signed in to the **office** on this device, or `''`. (Not the church's sign-in.) `''` while `CIRCLE_LIVE` is false. |
| `Store.officeSignIn()` | Administrators, and Pastors with the "settings" tick | Promise: opens Google's window for the office (once per device; only for this browser tab on a shared computer) → the address, or `''` if they closed it. Rejects `office/off` (CIRCLE_LIVE false / demo / not allowed), `office/in-app` (Android app). |
| `Store.cardStatus()` | Administrators, and Pastors with the "settings" tick | Promise `{ state, v, why, out, changed, byId, ownerId, email }` – see below. Asks the office at most once a session. |
| `Store.cardSend({ contactEmail })` | Administrators, and Pastors with the "settings" tick, signed in to the office as the church's registered account (or, the first time, the one that will be) | Promise `{ v, photo, made }`: `v` the card's date; `photo` `'sent'`, `'none'` or `'too-big'` (it went without its photo); `made` `true` when the church was registered with the office just now. Rejects: `office/off`, `office/demo`, `office/not-allowed`, `office/offline`, `office/unreachable`, `office/sign-in`, `office/taken`, `office/key` (the office holds this church's card under another key), `office/no-points`. **It never puts a card back in the circle:** a card that was taken out stays out when it is changed and sent – only `cardOut(false)` puts it back, so after sending with `out: true` still show **Put our card back in the circle**. |
| `Store.cardOut(on)` | as `cardSend` | Promise `true`. `on: true` = **Take our card out of the circle**; `false` = put it back (the only thing that does). Rejects as `cardSend`, plus `office/not-sent` (never sent). |
| `Store.cardSave(card, auditText)` | Administrators, and Pastors with the "settings" tick | (23 Dec 2026; replaces `cardHistoryAdd`.) **The one way to save the prayer card** (`support:savecard`, the hidden switch, a new photo, removing the photo) – not for "Keep it as it is". Saves `settings.prayerCard` at once and keeps the history, whether or not CIRCLE_LIVE is on. Promise: the day the new card was added under (`'yyyy-mm-dd'`) or `''`; never rejects. |
| `Store.cardCatchUp()` | the same | Called when the card page opens: adds the card in use if it was never recorded. At most one read, once a session. Promise: the day added or `''`; never rejects. |
| `Store.cardHistory()` | the same (everyone else: an empty list, nothing read) | Promise: every card, newest first: `[{ day, place, points, discreet, needsHelp, hadPhoto, by, review }]`. `by` is `''` when the writer isn't known; `review` is `null` until the church looked back on that card. One read each time; rejects only without a connection when this session has no copy. |
| `Store.cardReview()` | the same (everyone else, and View as: `null`, nothing read) | (23 Dec 2026; answers to prayer.) Promise: `null` (nothing to ask) or `{ round: 'yyyy-mm', done, items: [{ day, i, point, answer }] }`, newest card first. `answer` is `null` (not yet) or `{ state: 'yes' / 'part' / 'still' / '', thanks }`. One read each time; rejects only without a connection when this session has no copy. |
| `Store.cardReviewSave(answers)` | the same | `answers`: `[{ day, i, state, thanks }]`, **only the ones the person filled in**: one left out keeps the answer it has, or becomes `''`. One write; the whole round is then done. `thanks` at most `Coffee.THANKS_MAX` (160). Promise: what `cardReview` gives. Rejects with nothing written: `review/not-allowed`, `review/offline`, `review/changed` (ask `cardReview` again), `review/unreachable`. |
| `Store.cardReviewAsked()` | everyone | **Synchronous**, reads nothing: `{ round }` when the signed-in person is the one to ask now, else `null` (always while `Coffee.REVIEW_LIVE` is false). For Home's card. |
| `Store.circleNow()` | everyone signed in | **Synchronous.** `null` until the church's copy has arrived (the page is drawn again when it does), and `null` while CIRCLE_LIVE is false, in the demo, or before the church has any copy. Otherwise `{ card, next, need, count, madeAt }`: `card` this week's card (or `null`), `next` next week's (or `null`), `need` up to 12 cards of churches asking for help (no photos), `count` how many churches are in the circle. |
| `Store.circleFetch()` | (Store calls it itself 4 seconds after an Administrator's app loads) | Promise `{ state }`. The screens need not call it. `state` `'unreachable'` means the office couldn't be reached: change nothing on screen except, on Subscription, the line "Couldn't reach the office…". |

### `cardStatus().state` → what the Subscription page shows

| state | Meaning | Show |
| --- | --- | --- |
| `off` | CIRCLE_LIVE false, the demo, or not allowed to send the card | today's page, nothing new |
| `never` | never sent | the first-time panel: **Share our prayer card with other churches**, the card from `cardPublic()`, the sentence about the office, what registering sends (`cardRegistration()`), the button **Send it to the prayer circle** |
| `sign-in` | sent before, nobody signed in to the office on this device | **Sign in to send** (calls `officeSignIn`, then look again) |
| `other-account` | signed in to the office, but not as the account that registered the church | "Ask {name} to send it" – `{name}` is the person `ownerId` (or `byId`) names, through `Hub.name(Store.get('people', id))`; never an email address |
| `waiting` | sent, not checked yet | "Waiting to be checked – other churches still see your last card" |
| `ok` | checked and going out | "Checked – other churches see this card" |
| `back` | sent back by the owner | "Sent back: {why}" and **Change your prayer card** |
| `unreachable` | the office couldn't be reached | "Couldn't reach the office – your card will be sent later" |

Also: `changed: true` (the card differs from the one last sent) → offer **Send it to the prayer circle** again (with the card as it will go);
`out: true` → "Your card is out of the circle" and **Put our card back in the circle** (`cardOut(false)`), otherwise ☰ → **Take our card out of the circle** (`cardOut(true)`).
`v` is the date of the card last sent (show with `H.date` if wanted).

### Send flow (design section 12)

1. `officeCanSignIn()` false → "Send it from a browser" and stop.
2. `officeEmail()` empty → **Sign in to send** → `officeSignIn()`.
3. `cardSend({ contactEmail })` → on success a toast (photo `'too-big'`: say it went without the photo) and `H.render()`.
4. `office/taken` → "This church was registered with Church & Trellis's office by another Google account. Write to Church & Trellis to change it."
5. `office/key` → "Something is out of step with the office. Write to Church & Trellis." (Rare: a lost key is fetched back from the
   office by itself. Nothing was sent.)

**Take our card out / Put our card back** (`cardOut`) – from the Architect's second read, 22 Dec 2026:

- Any failure: "That didn’t go through. Please try again." – and draw the page again from `cardStatus()`. Never suggest sending
  the card instead: the office may already have been told, and trying again is what puts both records right.
- `office/not-sent` although a card was sent (only after the church's history record was deleted by hand): "Send your card to the
  prayer circle once more, then take it out." Sending keeps the card out if the office already has it out.

Signing out of the church, the shared-computer tick and the other ways a session ends sign the device out of the office by
themselves (the Store does it): the screens need no button for that.

### Home, Churches to pray for, Pay for another church

- With CIRCLE_LIVE on and live (not the demo): `partner()` in `js/mod-support.js` becomes `(Store.circleNow() || {}).card || null`, and
  `circle()` (used for "pay for another church") becomes `(Store.circleNow() || {}).need || []`. The demo keeps `SampleChurches` and `Coffee.cardForWeek`.
- "All the churches in the circle" is **not** built (decision D5): hide that `<details>` when live; show "{n} churches pray for each other"
  with `count` instead.
- `Coffee.circleCard(copy, today)` is what `circleNow()` already uses; the screens don't need it.

### The owner's page (`office.html`, `office/office-page.js`)

- **Cards to check**: query `cards` with `where('wait', '==', true)` (the rules allow only the owner to list). For each, read
  `churches/{id}` (name, country, `ownerEmail`, `createdAt`) and `approved/{id}` if any. Show the card as other churches would see it,
  the church's name, country and registering address, and warnings: no `approved` yet → "First card from this church";
  `approved.regAt` differs from `churches.createdAt` → "Registered again by another account"; `out: true` → "Asked to be taken out (already done)".
- **The photo must be on the page** (decision D3: the owner looks at every photo before it goes out) – an `<img>` made with
  `createElement`, its `src` set as a property, and only when the photo matches
  `^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$` (what the robot lets through, `office/circle-rules.js`). Any other photo:
  show "This photo can’t be shown – send the card back" and no **Send it out** button. Show the map spot as its two numbers. All
  words with `textContent` (Architect's read, 22 Dec 2026).
- **What the owner saw is what goes out.** Keep the copy of `cards/{id}` that is on the screen, with its `sentAt`. **Send it out** and
  **Send it back** run in a transaction that reads `cards/{id}` again and stops – "This card changed while you were looking. Look
  again." – if it is gone or its `sentAt` differs; otherwise a card sent a moment earlier would be marked as checked unseen.
- **Send it out** (one transaction, as above): `approved/{id}` = `{ cid, card, photo, v, okAt: serverTimestamp, by: owner's address, regAt: churches.createdAt }`
  where `cid` is the existing `approved.cid` or, the first time, 16 random characters `[A-Za-z0-9_-]` (the rules refuse a changed cid);
  `cardChecks/{id}` = `{ v, state: 'ok', why: '', at: serverTimestamp }`; `cards/{id}` update `{ wait: false }` (nothing else may change).
  Copy `card`, `photo`, `v` exactly from the copy of `cards/{id}` on the screen – what the owner saw is what goes out.
- **Send it back**: `cardChecks/{id}` = `{ v, state: 'back', why: '<up to 300 characters>', at: serverTimestamp }` and `cards/{id}` update `{ wait: false }`.
- **Remove a church's card**: delete `cards/{id}`, `approved/{id}`, `cardChecks/{id}` (asks first) – always all three: the next account
  to hold the registration may read what is left. The robot then removes its `turns` record.
- **A first card** ("First card from this church"): show the registering address and when the church was registered beside it, with
  the line "Check that this address belongs to the church before you send its card out." (Architect's second read, 22 Dec 2026:
  until the robot verifies registrations, anyone with a Google account can register a church first. Putting a wrong registration
  right is done by hand in the Firebase console – design section 7 – not on this page.)
- English only, `textContent` only.

## New English lines

All go through `T('…')` with the four languages in `js/i18n/support.js` and Sesotho in `js/lang/st.js` (CLAUDE.md), except the owner's
page (English only, no `T`). Suggested words – keep them unless a screen needs them shorter:

**Subscription → Prayer card for your church**
- `Share our prayer card with other churches`
- `Church & Trellis’s office keeps this card so other churches can pray for you. Andy at Church & Trellis looks at it before it goes out.`
- `This is exactly what other churches will see.`
- `The first time, your church is also registered with Church & Trellis’s office: its name, country, the Google address that sends the card and a contact address.`
- `Send it to the prayer circle`
- `Sign in to send`
- `Signed in to Church & Trellis’s office as {email}`
- `Send it from a browser – the Android app can’t send it yet.`
- `Ask {name} to send it`
- `Waiting to be checked – other churches still see your last card`
- `Checked – other churches see this card`
- `Sent back: {why}`
- `Couldn’t reach the office – your card will be sent later`
- `Your card has changed since you last sent it.`
- `Sent – thank you. Andy will look at it soon.`
- `Sent without the photo – it was too big.`
- `This church was registered with Church & Trellis’s office by another Google account. Write to Church & Trellis to change it.`
- `Something is out of step with the office. Write to Church & Trellis.`
- `Take our card out of the circle`
- `Your card is out of the circle. Other churches stop seeing it within a day.`
- `Put our card back in the circle`
- `That didn’t go through. Please try again.`
- `Send your card to the prayer circle once more, then take it out.`
- `Contact address for Church & Trellis`
- `Add prayer points first.`

**Churches to pray for, Home**
- `{n} churches pray for each other`
- `This week’s card comes from Church & Trellis’s office.` (only if a screen needs it)

**Owner's page (English only)**
- `Cards to check`, `No cards to check.`, `First card from this church`, `Registered again by another account`,
  `Asked to be taken out (already done)`, `Send it out`, `Send it back`, `Why it is sent back (the church will read this)`,
  `Remove this church’s card`, `Click again to remove its card, approval and what it was told`,
  `This photo can’t be shown – send the card back`, `This card changed while you were looking. Look again.`

## Tests to add (screens step)

`tests/app/support.js` already proves the data (the part "The prayer circle through the office"). Add: with CIRCLE_LIVE false the
Subscription page and Home are unchanged; with it on, the first-time panel, Send (stand-in office: `window.__fake.office`,
`nextUser`, `docs`, `calls`), Waiting, Sent back with the reason, Take out, a member's Home showing this week's card from the copy,
"pay for another church" listing `need`, and the Android app showing "Send it from a browser". Check at 390px.
