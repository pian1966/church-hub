# Prayer cards through the office – the design

Step `prayer-cards-office-design`. Written by the Architect (Claude Fable 5.2, Mythos tier, effort high) on 21 Dec 2026, in a
scheduled run with nobody watching. **Design only: nothing is built, and no rules, `js/store.js` or tests were changed.**
Checked against `main` at `5ce5893` (app 0.160.8).

Where a question came up, the safest answer was chosen and is listed in section 14 for the owner to confirm or change.

---

## 1. In plain English (for Andy)

Today the prayer circle only works in the demo, with six made-up churches. This design makes it real.

- **Each church sends its card to the office** – the small Church & Trellis project you own. Only the card as other churches
  would see it is sent (photo, town or area, two prayer points). Nothing about anyone in the church.
- **You check every new or changed card before it goes out.** Until you have, other churches keep seeing the last card you
  checked. Taking something *away* (going hidden, removing the photo, leaving the circle) never waits for you – it happens by
  itself within a day.
- **The office robot chooses each church's card for the week** and keeps a true record of which church has seen which card. A
  church joining never makes a card come round early for anyone.
- **Phones hardly touch the office.** One Administrator's app at each church fetches one small record, at most once a day, and
  puts a copy in that church's own database. Everyone else at the church reads the copy. At 1,000 churches that uses about an
  eighth of the office's free daily allowance.
- **Old cards are kept forever – in the church's own database**, not in the office. The office keeps only the card waiting to
  be checked and the last card you checked.
- **Hidden churches stay hidden.** Other churches never receive a hidden church's name, town, country, photo, map spot – or
  even its project id (which today would have gone out, and often contains the church's name; this design fixes that).
- **The churches' own security rules are not touched at all.** Only the office's rules grow.

Three things I found that you should know:

1. **Registering a church with the office was never built** (task 062), and the robot cannot yet prove a registration is
   genuine (task 011). So for now *your check of the card is also the check that the church is real*. You will see the Google
   address that sent it. Approve only churches you know.
2. **A photo with people in it means the office holds a picture of people**, for the first time. The office's promise today is
   "never anything about a church's people". The wording has to change to say so honestly, or people photos stay out of the
   office. I chose: allowed, only with the existing tick, and you look at every photo (decision D3).
3. **At 1,000 churches you could have about ten cards a day to check.** That is fine at ten churches. A later step can let
   trusted churches' wording changes through without a check (not designed here).

---

## 2. What exists today (so the builder does not have to rediscover it)

| Thing | State |
| --- | --- |
| `Coffee.publicCard(card, church)` | Built, pure, tested. Returns `{ id, discreet, title, place, region, where, photo, points, needsHelp }`. **`id` is the church's Firebase project id, even when hidden.** |
| `Coffee.cardForWeek(selfId, week, churches)` | Built. Works the rotation out on the phone from the whole list; reshuffles when a church joins or leaves. Stays for the demo only. |
| `settings.prayerCard` (in `settings/church`) | `{ photo, photoOk, place, points, discreet, needsHelp, updated }`. Saving overwrites it. |
| `circle()` in `js/mod-support.js` | Demo: `SampleChurches`. Live: an empty list ("The prayer circle starts when Church & Trellis opens to other churches"). |
| The office project | Set up (`js/office-config.js` has its public settings). Rules, robot (once a day, 02:23 in Johannesburg) and owner's page built. |
| The app talking to the office | **Not built.** `index.html` loads `js/office-config.js` and nothing uses it. There is no `js/office.js`, no registration, and nothing sends `reports/`. |
| `public/hub` in the churches' rules | **Not built** (task 011), so the robot cannot verify a registration. |
| Churches' `firestore.rules`, `match /settings/{doc}` | An Administrator may already create and change **any** `settings/<name>` record; everyone signed in to the church may read it. This design relies on that and adds nothing. |

---

## 3. The shape in one picture

```
 Church A's own database                 The office (church-trellis-office)              Church B's own database
 ───────────────────────                 ──────────────────────────────────              ───────────────────────
 settings/church.prayerCard  (as today)
 settings/prayerCards  (history, key) ─┐
                                       │ the registered Google account sends
                                       └──────────────►  cards/{A}        waiting to be checked
                                                              │  the owner approves (owner's page)
                                                              ▼
                                                         approved/{A}     the last checked card + A's circle id
                                                              │  the robot, once a day
                                                              ▼
                                                         turns/{B's key}  this week's and next week's card for B  ──────►  settings/circle
                                                         rounds/{B}       which cards B has seen, and when          (an Administrator's app,
                                                                                                                    at most once a day;
                                                                                                                    everyone at B reads the copy)
```

---

## 4. Data shape

### 4.1 In the office (new)

**`cards/{projectId}`** – the card a church has sent; the newest one only. Written by the Google account that registered the
church (`churches/{projectId}.ownerEmail`).

```
{ card:  { discreet, title, place, region, where, points, needsHelp },   // exactly Coffee.publicCard, without id and photo
  photo: '' | 'data:image/jpeg;base64,…',     // at most 60,000 characters; always '' when card.discreet
  v:     'yyyy-mm-dd',                        // the date of this card in the church's own history (4.2)
  key:   '<32 random characters>',            // the church's fetch key; set once, never changes
  out:   false,                               // true: "take our card out of the circle"
  wait:  true,                                // always true when a church writes; the owner's approval sets it false
  sentAt: <server time> }
```

**`approved/{projectId}`** – the last card the owner checked. Owner writes; the robot reads; nobody else.

```
{ cid:  '<16 random characters>',             // the church's id IN THE CIRCLE. Made on the first approval, never changes.
  card, photo, v,                             // a copy of what the owner looked at – what he saw is what goes out
  okAt: <server time>, by: '<owner's address>',
  regAt: <churches/{projectId}.createdAt when approved> }   // differs later → "registered again by another account" warning
```

**`cardChecks/{projectId}`** – what the church is told. Owner writes; the church's registered account may read its own.

```
{ v, state: 'ok' | 'back', why: '' (up to 300 characters, only with 'back'), at: <server time> }
```

**`turns/{key}`** – one per church, named by that church's fetch key. Robot writes. Anyone who has the key may fetch it; nobody
may list them.

```
{ weeks: { '2026-12-21': <card>, '2026-12-28': <card> },   // this week and next (Mondays). Never the church's own card.
  need:  [ <card without photo>, … up to 12 ],             // churches that asked for help, longest waiting first
  count: 37,                                               // churches in the circle (for the words on the page)
  madeAt: 'yyyy-mm-dd',                                    // the day the record last changed
  sig: '0a1b2c3d4e5f' }                                    // a short fingerprint of weeks, need and count (Architect's read, 22 Dec 2026):
                                                           // a record changed twice on one day keeps its date, never its fingerprint
<card> = { id: <cid>, discreet, title, place, region, where, photo, points, needsHelp }   // the shape the screens already draw
```

**`rounds/{projectId}`** – the true record of who saw what. Robot only; no rule lets anyone else in.

```
{ seen: { '<cid>': '2026-12-21', … },    // the Monday each card was last shown to this church
  last: '<cid>' }                        // last week's card
```

Why not one big list for all churches (which the brief asked me to consider)? Three reasons: a list cannot carry photos (1,000
photos do not fit in one record); a rotation worked out on each phone from a changing list is exactly what causes early repeats;
and a list hands every church every card at once, which is more than anyone needs and more to leak. One small record per
church, written by the robot, is cheaper to read (one read) and keeps the true history in one place.

### 4.2 In each church's own database (new records, no rule change)

**`settings/prayerCards`** – the church's history, kept forever. Administrators write (the existing settings rule).

```
{ key:  '<32 random characters>',                 // the fetch key (made on this phone, also sent to the office)
  cards: { '2026-12-21': { place, points: [..], discreet, needsHelp, hadPhoto: true|false, by: '<person id>',
                           review: { … } } , … }, // one entry per saved card, by date; an entry is never changed or removed
  sent: { v: '2026-12-21', sig: '<short fingerprint of the public card last sent>', at: '…' },
  updatedAt }
```

- "Keep it as it is" adds nothing to the history; it only moves `settings.prayerCard.updated` on, as today.
- Two saves on one day: the later one replaces that day's entry (a day is the smallest unit; anything else makes the
  six-monthly review list fussy).
- **Old photos are not kept** – only that there was one (`hadPhoto`). Twelve photos a year would not fit in one record, and
  people in a photo agreed to it being *shown*, not kept for ever (decision D2).
- `review` is filled by the six-monthly thanksgiving (section 10). It is the only part of an entry ever added later.
- `settings.prayerCard` stays exactly as it is: it is the working copy, and older copies of the app keep using it.
- **23 Dec 2026 (step `prayer-cards-history-data`):** the history no longer waits for `CIRCLE_LIVE`: every church's cards are kept from now
  on. Every save goes through `Store.cardSave(card, auditText)`, which also adds the card being replaced if it was never recorded (under
  its own date); opening the card page adds the card in use if it was never recorded (`Store.cardCatchUp`, one read at most, once a session). For such
  a caught-up card `by` is `''` (somebody else may have written it), so the June and December reminder must treat `''` as "writer not known".
  When a caught-up card's own date already has an entry, or is before the newest one, it goes on the first free day after the newest entry:
  an entry of an earlier day is never written over. Removing the photo is an entry of the day it was removed. `Store.cardHistory()` gives the list, newest first,
  without the key.

**`settings/circle`** – the church's copy of its `turns/{key}` record, written by an Administrator's app.

```
{ weeks, need, count, madeAt, sig,   // as fetched
  triedOn: 'yyyy-mm-dd' }            // the last day any Administrator's app asked the office (so only one asks per day)
```

**`settings/church.circleAt`** – one small value, the stamp of the copy: its `madeAt`, plus `.` and its `sig` when it has one
(`Coffee.circleStamp`). Everyone already loads `settings/church`, so a phone fetches `settings/circle` only when this value is not
the stamp of the copy it holds.

---

## 5. How a card travels

1. **Saving** (Administrator, `Subscription → Our prayer card`): as today, plus a dated entry in `settings/prayerCards`.
2. **Sending**: if the public card differs from the one last sent (`sent.sig`), the page offers **Send it to the prayer
   circle**, showing exactly what goes. This needs the Google account that registered the church, signed in to the office
   (a Google window, once per device). Another Administrator sees "Ask {address} to send it" instead. First time ever: section 12.
3. **Waiting**: the page says "Waiting to be checked – other churches still see your last card" (from `cardChecks`).
4. **The owner checks** (`office.html`, a new "Cards to check" list – only cards with `wait == true` are read). He sees the card
   as other churches would, the church's name, country and registering address, any warning (`regAt` changed; first card from
   this church), and two buttons: **Send it out** / **Send it back** (with a short reason the church will read).
   Approving writes `approved`, `cardChecks` and `cards.wait = false` in one go.
5. **The robot** (daily) rebuilds each church's `turns` record from `approved`.
6. **An Administrator's app** at each other church fetches its `turns/{key}` once that day and writes `settings/circle`.
7. **Everyone's Home** shows `weeks[this Monday]` from the copy.

**Taking away never waits** (the robot does these from `cards/` itself, without the owner):
- `card.discreet` is true and the approved card is not → the approved card goes out in its hidden form at the next run (name,
  town, photo and map spot stripped; the already-checked prayer points stay until the new ones are checked).
- the photo was removed → it is removed.
- `out` is true → the card leaves every `turns` record.

Honest timing: up to a day for the robot, then each other church's copy changes the next time one of its Administrators opens
the app. A card already on a phone that is offline stays until that phone is online again.

---

## 6. The rotation, with a true record

A new pure function (suggested home: `office/circle-rules.js`, tested like `office/office-rules.js`; the robot is its only caller):

```
Circle.pick(selfCid, round, cards, week) → cid
  cards: the approved cards of every other church that has prayer points and is not out
  for each card: lastSeen = round.seen[cid]
                 or, if never seen:  week − (1 + hash(selfCid + ':' + cid) mod n) weeks     (n = number of cards)
  choose the card with the OLDEST lastSeen; ties by hash(selfCid + ':' + cid); never round.last unless it is the only card
```

- A card is never repeated until every other card has been seen since: it always takes the one seen longest ago.
- A **joining church's card** is "never seen", so it gets a pretend date somewhere in the last *n* weeks – a different place for
  each church. It comes up within a round, at a different time for each church, and pushes nothing else forward or back.
- A **new church's own first round** is the same rule with nothing seen: a stable shuffle, different for each church.
- A church that leaves simply stops being chosen. Nothing is reshuffled, ever.
- Once a week's card is written into `turns`, the robot does not change *which church* it is (so everyone at the church prays
  for the same one all week) – only refreshes its content, or replaces it if that card was taken out.
- Two weeks are always written (this Monday and next), so a church on the far side of the date line, or a week when the robot
  is ill, still has its card. If the robot is down longer, the last card simply stays – nothing breaks.

`rounds` keeps the last date each card was shown, which is all the rule needs. A week-by-week log for ever was considered and
left out: 52 lines per church per year with no use yet. If the owner wants "who prayed for us this year" one day, add it then.

**As built** (step `prayer-cards-office-data`, and the Architect's read of 22 Dec 2026 – `office/circle-rules.js` is the truth):
the sketch above is not what runs. A pretend date counted back from "this week" slides forward every week, so a newcomer could
be passed over. The round record is `{ seen, last, since, from }`: `since` is the Monday the church's current round began and
`from` the oldest Monday in its queue at that moment, both written when the round starts and not moved during it. A card never
shown gets a spot of its own between `from` and `since` (a hash of the two churches), so it comes up before the round ends, at
different weeks at different churches; a spot already passed means it is next. `seen` holds only true dates. A run that stopped
after writing `rounds` but before `turns` gives the same card again (the card `rounds` already records for the week).
**Taking away** also covers the map spot and "asking for help": removed by the church, they go at the next run.

`Coffee.cardForWeek` stays for the demo and is not used live.

---

## 7. Rules sketch (office only – `office/firestore.rules`)

Plain keyboard characters only. Helpers go inside the `match` that uses them where only one does.

```
function mine(id) {      // the Google account that registered this church (one billed read)
  return google() && get(/databases/$(database)/documents/churches/$(id)).data.ownerEmail == me();
}
function okPoint(v) { return v is string && v.size() >= 1 && v.size() <= 160; }
function okPublicCard(c) {
  return c.keys().hasOnly(['discreet', 'title', 'place', 'region', 'where', 'points', 'needsHelp'])
    && c.keys().hasAll(['discreet', 'title', 'place', 'region', 'points', 'needsHelp'])
    && c.discreet is bool && c.needsHelp is bool
    && c.title is string && c.title.size() <= 120
    && c.place is string && c.place.size() <= 120
    && okText(c.region, 40)
    && c.points is list && c.points.size() >= 1 && c.points.size() <= 2
    && okPoint(c.points[0]) && (c.points.size() == 1 || okPoint(c.points[1]))
    && (c.get('where', null) == null
        || (c.where.keys().hasOnly(['lat', 'lng']) && c.where.lat is number && c.where.lng is number))
    // a hidden card carries nothing that says who or where
    && (!c.discreet || (c.title == '' && c.place == '' && c.get('where', null) == null));
}

match /cards/{id} {
  function okCard(d) {
    return d.keys().hasOnly(['card', 'photo', 'v', 'key', 'out', 'wait', 'sentAt'])
      && d.keys().hasAll(['card', 'photo', 'v', 'key', 'out', 'wait', 'sentAt'])
      && okPublicCard(d.card)
      && d.photo is string && d.photo.size() <= 60000
      && (d.photo == '' || d.photo[0:11] == 'data:image/')
      && (!d.card.discreet || d.photo == '')
      && okDay(d.v)
      && d.key is string && d.key.matches('^[A-Za-z0-9_-]{32}$')
      && d.out is bool && d.wait == true && d.sentAt == request.time;
  }
  allow get: if isOwner() || mine(id);
  allow list: if isOwner();
  allow create: if mine(id) && okCard(request.resource.data);
  allow update: if mine(id) && okCard(request.resource.data) && request.resource.data.key == resource.data.key;
  // the owner only marks it as checked
  allow update: if isOwner() && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['wait'])
    && request.resource.data.wait == false;
  allow delete: if isOwner();       // a church asked for its card to be removed
}

match /approved/{id} {
  allow read, delete: if isOwner();
  allow create, update: if isOwner()
    && request.resource.data.keys().hasOnly(['cid', 'card', 'photo', 'v', 'okAt', 'by', 'regAt'])
    && request.resource.data.cid is string && request.resource.data.cid.matches('^[A-Za-z0-9_-]{16}$')
    && (resource == null || request.resource.data.cid == resource.data.cid)     // a circle id never changes
    && okPublicCard(request.resource.data.card)
    && request.resource.data.photo is string && request.resource.data.photo.size() <= 60000
    && (!request.resource.data.card.discreet || request.resource.data.photo == '')
    && request.resource.data.okAt == request.time && request.resource.data.by == me();
}

match /cardChecks/{id} {
  allow get: if isOwner() || mine(id);
  allow list, delete: if isOwner();
  allow create, update: if isOwner()
    && request.resource.data.keys().hasOnly(['v', 'state', 'why', 'at'])
    && okDay(request.resource.data.v) && request.resource.data.state in ['ok', 'back']
    && request.resource.data.why is string && request.resource.data.why.size() <= 300
    && request.resource.data.at == request.time;
}

match /turns/{key} {
  allow get: if true;               // the key is the permission: 32 random characters nobody can guess
  allow list, write: if false;      // the robot only (a service account does not go through these rules)
}
// rounds/{id}: no match at all – refused for everyone but the robot, like payments.
```

Notes for whoever writes the real rules:
- `d.photo[0:11]` avoids running a pattern over 60,000 characters. Prove on the emulator that it behaves; if not, drop the
  check – the owner looks at every photo anyway.
- A church **cannot** write `approved`, `cardChecks`, `turns` or `rounds`, cannot read another church's `cards`, and cannot
  change its `key` (so it cannot point itself at another church's `turns`).
- The existing `churches/{id}` rules have a takeover rule: a registration the robot never verified may be re-registered by another
  Google account after 7 days. **Changed after the Architect's read (22 Dec 2026):** not while the church has a card in the office
  (`!exists(cards/{id})`). Whoever holds the registration passes `mine(id)`, so a newcomer could otherwise have *read* the church's
  waiting card and its fetch key – for a hidden church, that ties its project id to its prayer points – and hidden the card or taken
  it out of the circle, which never waits for the owner. Once the owner deletes the church's card (the removal route), the
  registration can be taken over again. So if someone registers a church that is not theirs and sends a card for it, the real
  church is told `office/taken` and writes to Church & Trellis. Deleting that card is not enough by itself (Architect's second
  read, 22 Dec 2026): the account that holds the registration can send another at once. The owner removes the card (`cards`,
  `approved`, `cardChecks`) **and** puts the registration right by hand in the Firebase console: change `churches/{id}.ownerEmail`
  to the church's own Google address, or delete `churches/{id}` so that the church registers afresh. Until the robot verifies
  registrations, the owner does not send out a first card whose registering address he cannot tie to the church. Nothing else in
  `churches` changed.
- The robot must not trust the rules alone: before a card goes into any `turns` record it re-applies the hidden form
  (`Circle.clean`: hidden → no title, place, photo, map spot), re-rounds `where` to two decimals, trims the points to two of
  160 characters, and writes `id: cid` – **never the project id**.

**Churches' own `firestore.rules`: no change, not one byte.** `settings/prayerCards` and `settings/circle` are written by
Administrators under the existing `match /settings/{doc}` (create: `admin()`; read: everyone signed in). The size stop sign
(`docs/RULES-AUTOPUBLISH.md`: Firebase refuses 256,000 compiled bytes; the guard is 250,000) is therefore not approached. If a
later step wants history to be readable by Administrators only, *that* would need a churches' rule and must come back to the
Architect first.

---

## 8. Reads and writes, with real numbers

The office is on the free plan: **50,000 reads, 20,000 writes a day, 1 GiB stored, 10 GiB sent out a month – for all churches
together.**

### Per church, on the office

| What | When | Reads | Writes |
| --- | --- | --- | --- |
| An Administrator's app fetches `turns/{key}` | at most once a day per church (`settings/circle.triedOn`) | ≤ 1 a day, ≤ 7 a week | 0 |
| Sending a card | when the card really changed (about once a month at most) | 1 (the rule's look-up of `churches/{id}`) | 1 |
| The page reading `cardChecks` while a card waits | when the registered account opens Subscription, once a day at most | ≤ 1 a day while waiting (+1 for the rule) | 0 |
| Members' phones | never touch the office | 0 | 0 |
| **A church's worst day** | | **about 4** | **1** |
| **A church's ordinary week** | | **3 to 7** | **0** (1 in a month it changes its card) |

### The robot (reads by the service account count too)

Each daily run reads `churches`, `reports`, `counts` (as today: about 3 per church) plus `approved` and `turns` (2 per church).
Once a week it also reads `rounds` (1 per church) and writes each church's `turns` and `rounds` (2 per church). On other days it
writes only the `turns` records whose content changed.

### All together

| Churches | Office reads a day (worst case) | % of 50,000 | Office writes on the weekly day | % of 20,000 | Stored (worst case, every church with a full-size photo) |
| --- | --- | --- | --- | --- | --- |
| 10 | about 70 | 0.1% | about 25 | 0.1% | 2.4 MB |
| 100 | about 650 | 1.3% | about 210 | 1% | 24 MB |
| 1,000 | about 6,300 | 13% | about 2,050 | 10% | 240 MB (24% of 1 GiB) |
| 4,000 | about 25,000 | 50% | about 8,200 | 41% | 960 MB – **the first limit reached** |

How those are made up, per church per day: 1 (fetch) + about 0.1 (sending and status) + 5 (robot) + 0.15 (the robot's weekly
read of `rounds`, spread) ≈ 6.3. Storage: four copies of a photo at most (`cards`, `approved`, and this week's and next week's
in one `turns`) × 60 KB. Sent out: 1,000 churches fetching 120 KB every day is 3.6 GB a month, under the 10 GiB.

So it **holds comfortably at 100 and at 1,000 churches**. Look again before 3,000: first cure, keep photos once in their own
record instead of inside `turns`; second, have the robot read only cards approved since its last run.

**The owner's page:** reads only the cards with `wait == true`, so a quiet day costs one or two reads.

### On each church's own allowance (50,000 reads a day each)

- One Administrator's app writes `settings/circle` and `settings/church.circleAt` when the copy changed: about 2 writes, once
  or twice a week.
- Each phone reads `settings/circle` when `circleAt` moved: 1 to 2 reads a week. A church with 150 phones: about 300 reads a
  week. Changing `circleAt` also re-delivers `settings/church` to phones that are open at that moment (1 read each).
- The history adds one write a month and is read only when an Administrator opens it.

---

## 9. Hidden churches and photos – what must never break

1. A hidden card that leaves the office has `title`, `place`, `photo` empty and no `where`; only `region` and the points. Enforced
   three times: `Coffee.publicCard` (the church's phone), the office rules, the robot's `Circle.clean`.
2. **The circle id (`cid`) replaces the project id everywhere another church can see.** Today `publicCard().id` is the project
   id, which is usually the church's name and often its town. It must never be in a `turns` record. "Pay for another church"
   uses the `cid` too; the office robot maps it back when payments are matched (tasks 063/067).
3. Going hidden takes effect without waiting for the owner (section 5).
4. History stays in the church's own database. Other churches see **nothing** of old cards.
5. Thanksgiving answers that are shared (later step) go out under the `cid` with the card's region only, and are checked for
   names, phone numbers, addresses and links with `Coffee.screen`, like prayer points. A hidden church's shared answer reads
   "a church in East Asia gives thanks".
6. The robot's public log shows counts only – never a church, a `cid`, a key or a prayer point.
7. The owner's page shows the owner who a hidden church is. That is unavoidable (the office already holds every registered
   church's name, country and address) and is the reason the owner's Google account must keep two-step sign-in. Say it in the
   privacy text; do not pretend otherwise.
8. **Photos with people:** `publicCard` already drops a photo unless the Administrator ticked that everyone recognisable agreed
   (`photoOk`). The owner then looks at every photo before it goes out. The office keeps at most the current and the last
   checked photo, never old ones.

---

## 10. Privacy (POPIA) – what `docs/POPIA.md` must say when step 1 is built

- **What is shared:** the church's prayer card as other churches see it – a photo, the town or area, two prayer points, the wide
  region, a spot on the map to about 1 km if the church agreed, and whether it has asked for help. Nothing about its people,
  except people who can be recognised in a photo and agreed to it.
- **Purpose:** churches praying for one another. **Basis:** the church's own choice – an Administrator taps Send after seeing
  exactly what goes.
- **Where:** in the office: the card waiting to be checked, the last checked card, the church's circle id, and which cards each
  church has been shown (ids and dates). In other churches' databases: this week's and next week's card for that church.
- **How long:** in the office, while the church is in the circle – the old card is replaced by each new one. In the church's own
  database the history is kept **for ever, by the owner's decision of 21 Dec 2026**; it belongs to the church, and an
  Administrator can delete it.
- **Removing a card:** an Administrator turns on **Take our card out of the circle** → it stops going out within a day. To have
  it deleted from the office as well, the church writes to Church & Trellis; the owner deletes `cards`, `approved` and
  `cardChecks` for that church (three clicks on the owner's page – part of step 1's screens). Copies in other churches' databases
  are replaced within the week.
- **Who is responsible:** Church & Trellis's owner for what is in the office; each church for its own history.
- South Africa's POPIA also protects information about organisations, so a church's card counts as information about the
  church. That is covered by the church's own consent and the removal route above. *Not legal advice – worth one question to
  the lawyer who reads the terms page (RISKS.md R8).*
- `docs/OFFICE-SETUP.md`, `office/firestore.rules`' header and POPIA's office section say the office "never holds anything about
  a church's people". With decision D3 that becomes "…except a photo on a prayer card, when the church has ticked that everyone
  in it agreed".

---

## 11. The six-monthly reminder and thanksgiving – data shape only (not in step 1)

All of it lives in the church's own database until an answer is shared.

> **Corrected 23 Dec 2026 (step `prayer-cards-review-data`), as built:**
> - **No email.** The rules let the email robot open an address only for a roster turn or a pastoral care timetable (`remindTo`), so an
>   email would need a rules change. The reminder is in Messages and, once its page is built, on Home.
> - The months are fixed: June and December (Q1). A round stays open until the next one begins. It also asks about the card in use when its
>   six months began, unless that one was reviewed before; a point on several cards is asked once, on the newest (`Coffee.reviewDue`).
> - A point left blank is kept with `state: ''`, so the round is done.
> - The writer is asked; if not known (`by: ''`), gone or no longer allowed to change the card, the Senior Pastor if allowed to; otherwise
>   every Administrator (Q2) (`Coffee.reviewWho`, `Store.cardReviewAsked`).
> - The note's id is `pc_review_<yyyymm>_<person>`. It is held back by `Coffee.REVIEW_LIVE` until the page `#/support/answers` exists.
> - The reminder reads the history: once a day at most, on phones of people who may change the card, and not once the round is done.

- **When:** two fixed months for every church, `Coffee.REVIEW_MONTHS` (suggested `[6, 12]` – question Q1). The review covers every
  card in `settings/prayerCards.cards` dated in the six months before.
- **The answers** are added to the history entry they belong to:

```
cards['2026-08-03'].review = { at: '2026-12-02', by: '<person id>',
                               points: [ { state: 'yes' | 'part' | 'still', thanks: '' (up to 160), share: false },
                                         { … } ] }      // one per prayer point, in order
```

- **The reminder** uses the method already built (one shape for notes, `js/notes.js`): the writer's own phone works the note out
  from `settings/prayerCards` (`by` on the newest card; id `pc_review_<yyyy-mm>_<person>`); nothing is stored. It shows from the
  1st of the month until answered. For email, the existing email robot reads `settings/prayerCards` (robots may already read
  settings) and sends one email on the 1st and one on the 15th if still unanswered – its public log counts only.
- **If the writer has left** (marked as left, or no longer has access): the note goes to the church leader instead – suggested:
  the Senior Pastor (`settings.seniorPastorId`), and if none, the Administrators (question Q2).
- **Designed in full on 24 Dec 2026: `prayer-cards-thanks-design.md`, which replaces the outline below.** (It differs in one thing
  that matters: `rounds` keeps only the last date a card was shown, which cannot say who prayed for a given request, so the robot
  also keeps a weekly record.)
- **Sharing an answer** (per answer, only when `share` is ticked, never with a person's name): a later office collection

```
thanks/{projectId}_{v}_{i} = { v, i, state, point: '<the prayer point as it went out>', thanks, sentAt }
```

  written by the church's registered account, checked by the owner like a card, and put by the robot into the `turns` record of
  churches whose `rounds.seen` shows they were given that church's card in those six months ("a church you prayed for in March
  gives thanks…"). `rounds` already holds what that needs. Other churches receive the `cid`, the region (and the name, if not
  hidden), the point and the thank-you line – nothing else.

Step 1 must leave room for this and build none of it: the dated history entries, `by`, and `v` on every sent card are what it
needs.

---

## 12. Existing data, and how to go back

**The first time (per church):**
1. An Administrator signed in with the Google account that will be the church's registered account opens Subscription and sees
   **Share our prayer card with other churches**, with the card exactly as it will go, and one sentence: "Church & Trellis's
   office keeps this card so other churches can pray for you. Andy at Church & Trellis looks at it before it goes out."
2. On **Send**: sign in to the office with Google (second Firebase app, named `office`); if `churches/{projectId}` is not there,
   create it (name, country, the two addresses, `reg` – exactly the existing rule; show what is sent, as task 062 requires);
   make the `key`; write `settings/prayerCards` (`key`, the first history entry dated `settings.prayerCard.updated`, `sent`);
   write `cards/{projectId}`.
3. Nothing is ever sent without that tap. Churches were told sharing "starts only once the office exists", not that it would
   start by itself.

Order matters: write the church's own `settings/prayerCards` (with the key) **before** the office record, so a failure half-way
leaves a key that the next try reuses, never two keys.

**Going back:**
- One church: **Take our card out of the circle** (`out: true`).
- Everything: a switch `Coffee.CIRCLE_LIVE` (false until the owner says go; pure, tested, like `LICENCE_ENFORCED`). While
  false the app behaves exactly as today. Step 1 changes nothing in `settings.prayerCard` and only *adds* two settings records,
  so switching back loses nothing.
- Office side: the robot's new part does nothing while `approved` is empty; the owner can delete the five new collections in
  the console without touching churches, counts or licences.

**Older copies of the app** (a phone that has not updated yet):
- never look at the office and ignore `settings/circle` and `settings/prayerCards` (they listen to `settings/church` only –
  **the builder must confirm this** around `js/store.js` line 4666, where an unknown settings record would be merged into the
  church's settings if it were ever delivered);
- keep showing "The prayer circle starts when Church & Trellis opens to other churches";
- can still change `settings.prayerCard`. That change is not in the history and not sent – the next up-to-date Administrator's
  app notices the card differs from `sent.sig`, adds the history entry and offers to send. Nothing is lost.
- **Check** that an old copy saving the whole of `settings/church` does not drop `circleAt` (it keeps unknown values it loaded;
  prove it in the fake-backed browser test).

---

## 13. Build steps

### Step 1 – sharing (the first build), in four sittings

| Step | Model, effort | What |
| --- | --- | --- |
| `prayer-cards-office-data` | **Claude Opus 5.5, high** | Office rules and their tests; `office/circle-rules.js` (pure) and tests; the robot's new part and tests; `js/office.js` (the second Firebase app, Google sign-in, register, send, fetch); the `Store` functions; `Coffee.CIRCLE_LIVE`, `Coffee.cardSig`. No screens. Prompt in section 16. |
| `prayer-cards-office-read` | **Claude Fable 5.2, high** | The Architect's read of the office rules diff and the robot's `clean` before merging (it is a security-rules change). |
| `prayer-cards-office-screens` | **Claude Sonnet 5.5, medium** | Subscription: Send, waiting, sent back, take our card out; Home and Pray from `settings/circle`; "pay for another church" from `need`; the owner's page: Cards to check, Remove a church's card. Calls only what the Opus step lists in `prayer-cards-office-screens-sonnet.md`. |
| `prayer-cards-office-words` | **Claude Haiku 5.5, low** | The words in every language file, the help page, `docs/POPIA.md` (section 10 above), `docs/OFFICE-SETUP.md` (re-publish the office rules; the new sentence), What's new, the setup tool's list, changelog, version. |

### Opus must do
- `office/firestore.rules` and `tests/office-rules.test.mjs` (together, as CLAUDE.md says).
- `robot/office.js`, `office/circle-rules.js`, their tests. The robot's `clean` is the last line of defence for hidden churches.
- `js/office.js`: sign-in to a second Firebase project. It must never be able to touch the church's own project, and the
  church's own sign-in must be untouched.
- Everything in `js/store.js`: `circleFetch` (once a day per church, Administrators only, never on a shared computer or
  offline), `circleNow` (the copy, lazily read when `circleAt` moves), `cardHistoryAdd` (since 23 Dec 2026 `cardSave`, `cardCatchUp`, `cardHistory`), `cardSend`, `cardOut`.
- Proving older copies are unharmed.
- The Android app: the Google window for the office inside the WebView (the church sign-in already has a native route at
  `js/store.js` ~2231). If it cannot be made to work in this step, say so plainly on the screen list: "send from a browser".

### Sonnet can do (after the Opus step is merged)
- All screens, following the list of functions Opus hands over; pure display helpers; `tests/app/support.js` additions.
- The owner's page additions in `office/office-page.js` (text only via `textContent`, as that file already insists).

### Later steps

| Step | Model, effort | What |
| --- | --- | --- |
| `prayer-cards-history-data` | Claude Opus 5.5, medium | Nothing new in rules; `Store` reading of the history; make sure every save path adds its dated entry (incl. after an old copy's change). |
| `prayer-cards-history-screens` | Claude Sonnet 5.5, medium | "Our past prayer cards" for Administrators and Pastors. |
| `prayer-cards-review-data` | Claude Opus 5.5, medium | `Coffee.reviewDue`, the worked-out note in `js/notes.js`, the fallback person (built 23 Dec 2026; no email, see section 11). |
| `prayer-cards-review-screens` | Claude Sonnet 5.5, medium | The thanksgiving page: answered / partly / still praying, the thank-you line, the share tick. |
| `prayer-cards-thanks-design` | Claude Fable 5.2, high | Done 24 Dec 2026: `prayer-cards-thanks-design.md` – sharing answers through the office, with the build prompts for its three steps (6a rules, robot and data: Opus; 6b the read: Fable; 6c screens: Sonnet). |
| `prayer-cards-circle-list` | Claude Sonnet 5.5, medium (after an Architect note) | Optional: "All the churches in the circle", in pages. Left out of step 1 (decision D5). Looked at again on 24 Dec 2026 (`prayer-cards-thanks-design.md` section 13): not now. |
| `register-church` (task 062) and `public-card` (011) | as their task files say | Still needed for licences. When built, the robot verifies registrations and the owner's check stops being the only proof. |

---

## 14. Decisions for the owner

Chosen for you because nobody was there to ask. Each is the safest option; say if you want another.

- **D1 – The office keeps no history.** Old cards live only in the church's own database. The office holds the waiting card and
  the last checked card. (Less to protect centrally, above all for hidden churches.)
- **D2 – The history keeps the words, not old photos.** *23 Dec 2026: built for every church, whether or not the circle is switched on; kept
  for ever (the owner's decision of 21 Dec 2026).*
- **D3 – A photo with people may go through the office**, only with the existing tick, and you look at each one. The office's
  promise is reworded to say so. *The stricter alternative:* no photos of people leave a church at all.
- **D4 – You check every new or changed card; taking away never waits for you.**
- **D5 – A church sees its weekly card and the churches asking for help – not the whole list of churches.** The count is shown
  ("37 churches pray for each other"). The whole list can come later.
- **D6 – Only the Google account that registered the church can send the card.** If that person leaves, you change the address
  in the office by hand for now.
- **D7 – Until registrations can be verified, your check of the card is the check of the church.** Approve only churches you know.
- **D8 – Nothing is sent until an Administrator taps Send**, even for a church that already has a card.
- **D9 – The history can technically be read by anyone signed in to the church** (as all settings can), but is shown only to
  Administrators and Pastors. Narrowing it for real would mean changing the churches' rules, which are near their size limit.
- **D10 – A church gets other churches' cards as soon as it has sent its own**, even while its own waits to be checked.
- **D11 – The photo sent to the office is made smaller** (about 480 pixels wide, at most 60,000 characters) so 1,000 churches fit
  in the free plan. The church's own copy stays as it is.
- **D12 – One switch, `CIRCLE_LIVE`, off until you say go.**

### Two questions still open
- **Q1 – Which two months do the six-monthly reminders go out in?** Suggested: **June and December**.
- **Q2 – Who is reminded if the person who wrote the card has left?** Suggested: **a church leader – the Senior Pastor, or the
  Administrators if no Senior Pastor is set.**

### Clicks you will have to do when step 1 is merged
- Re-publish the office's rules (OFFICE-SETUP.md step 6) – the builder will say when.
- Nothing in any church's Firebase.

---

## 15. Tests that would prove it

**Office rules (`tests/office-rules.test.mjs`, emulator):**
- a church's registered account creates and updates its own `cards/{id}`; another Google account, an unregistered church, an
  email-link account and a signed-out visitor are refused;
- a church cannot read or list another church's card; cannot write `approved`, `cardChecks`, `turns`, `rounds`;
- `key` cannot change; `wait` cannot be sent as false; `sentAt` must be the server's time;
- a hidden card with a title, a place, a `where` or a photo is refused; three points, a 161-character point, no points, an extra
  field, a 60,001-character photo are refused;
- the owner approves (`approved` + `cardChecks` + `wait: false`), cannot change a `cid`, may delete; a non-owner cannot;
- `turns/{key}`: get allowed signed out; list refused; write refused for everyone; `rounds`: everything refused;
- the existing `churches`, `reports`, `licences`, `grants` tests still pass unchanged.

**The rotation (`tests/circle-rules.test.js`, pure):**
- over *n* weeks a church sees each of *n* other cards exactly once; never its own; never the same two weeks running;
- **a church joins in week 5 of 12: no card repeats before every card has been seen** (the roadmap's promise);
- a church leaves: nobody's order changes otherwise;
- two churches rarely get the same card in the same week (a different order for each);
- one other church: always that one; none: nothing;
- `clean`: a hidden card comes out with no title, place, photo, `where`, and with `id` = `cid`; `where` rounded to two decimals;
  a project id never appears anywhere in the output (search the JSON for it).

**The robot (`tests/office-robot.test.js`, stand-in server):**
- writes `turns` for this Monday and next; a second run the same day writes nothing;
- a card with `out: true`, a card gone hidden, a removed photo are applied from `cards` without an approval;
- a waiting card does **not** go out; the last approved one does;
- the current week's church is not swapped mid-week; a removed card is replaced;
- the log contains no church name, project id, `cid`, key or prayer point.

**The app (`tests/coffee.test.js`, `tests/app/support.js` with the fake):**
- `CIRCLE_LIVE` false: exactly today's behaviour;
- saving a card adds a dated history entry and never changes an earlier one; "Keep it as it is" adds none;
- only one fetch a day per church, only by an Administrator, never offline or on a shared computer;
- a member's phone never calls the office (the fake office counts calls: zero);
- an old copy of the app (the fake at the previous version) is unaffected by the two new settings records, and its save of
  `settings/church` keeps `circleAt`;
- the office being unreachable changes nothing on screen except "couldn't reach the office – your card will be sent later".

---

## 16. The prompt for Opus

Step prayer-cards-office-data (Claude Opus 5.5, effort high). Rules, robot and data only – no screens.

You are the Senior builder for Church & Trellis (repository pian1966/church-hub). Say which model tier and effort you are running
at, and stop if you are not Opus. The owner (Andy) is not technical: explain in plain English.

Repository access: call add_repo for owner pian1966, repo church-hub, with access "push". Work on a branch `prayer-cards-office-data`
from the latest `main` (check it is up to date first).

Read `CLAUDE.md`, `docs/architecture/MODELS.md`, `docs/architecture/RISKS.md`, then
`docs/architecture/handover/prayer-cards-office-design.md` from start to finish – it is the design you are building, and its
sections 4 to 9, 12 and 15 are your specification. Then read `js/coffee.js`, `js/mod-support.js`, `office/firestore.rules`,
`office/office-rules.js`, `robot/office.js`, `tests/office-rules.test.mjs`, `tests/office-robot.test.js`, and the parts of
`js/store.js` that handle `settings/lifeList` (the pattern for a second settings record) and sign-in (around `GoogleAuthProvider`).

Build, with tests for each:
1. `office/firestore.rules`: the five additions in section 7 (`cards`, `approved`, `cardChecks`, `turns`; `rounds` has no match),
   and every test in section 15's first list in `tests/office-rules.test.mjs`. Do not change the existing matches.
2. `office/circle-rules.js` (pure, added to CLAUDE.md's list of rules files): `pick`, `clean`, `need`, `turn`; tests in
   `tests/circle-rules.test.js` as section 15's second list, including the joining-church test.
3. `robot/office.js`: the new part (section 5 and 6) and its tests. Counts only in the log. It does nothing while `approved` is
   empty.
4. `js/coffee.js`: `CIRCLE_LIVE = false`, `cardSig(publicCard)`, a smaller photo for sending (at most 60,000 characters) if that
   can be pure; tests.
5. `js/office.js` (new, loaded in `index.html`): a second Firebase app named `office` from `window.CHURCH_TRELLIS_OFFICE`; Google
   sign-in to it; `register` (the existing `churches/{id}` rule), `sendCard`, `cardStatus`, `fetchTurn(key)`. It must never use the
   church's own Firebase app and the church's sign-in must be unchanged.
6. `js/store.js`: `cardHistoryAdd`, `cardSend`, `cardOut`, `circleFetch`, `circleNow`, with the fake in `tests/fake-firebase.js`
   and a fake office. Write the church's own `settings/prayerCards` before the office record. One fetch a day per church,
   Administrators only, never offline or on a shared computer; members' phones never call the office.
7. Prove older copies are unharmed (section 12, last list) in a test.

Do not: change the churches' `firestore.rules` (not one byte – if you think you must, stop and say why); build any screen; build
history screens, the six-monthly reminder or thanksgiving; send a project id to another church anywhere; put a church name, id,
key or prayer point in the robot's log.

Finish by writing `docs/architecture/handover/prayer-cards-office-screens-sonnet.md`: the exact functions the screens may call,
what each returns, and every new English line; and `prayer-cards-office-words.md` for the light model. Add the POPIA text of
section 10 to `docs/POPIA.md`. Raise the version, run `node tools/stamp-files.js`, the quick tests and the full browser test.
Open a pull request whose description ends with `Thread: prayer-cards-office-data`, `Architect read: needed` and
`Manual: no manual change`. Do not merge it: it waits for the Architect's read (step `prayer-cards-office-read`, Claude Fable 5.2,
effort high). Tell the owner, in plain words, what was built, the pull request number, and that after merging he must re-publish
the office's rules (docs/OFFICE-SETUP.md step 6).

---

## 17. Summary

Each church sends only its public prayer card to the Church & Trellis office. The owner checks it. A robot gives every church
one card a week and remembers who has seen what, so nobody gets a repeat when a church joins. One Administrator's app per
church collects that card once a day and shares it inside the church, so the office's free allowance is barely used – about an
eighth of it at a thousand churches. Old cards stay with the church for ever; the office keeps only the current one. Hidden
churches give away nothing but a wide region, and going hidden never waits for anyone. The churches' own security rules do not
change. The six-monthly thanksgiving fits the same shape and comes later.
