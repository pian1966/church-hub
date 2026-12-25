# Sharing answers to prayer with the churches that prayed – the design

Step 6, `prayer-cards-thanks-design`. Written by the Architect (Claude Fable 5.2, effort high) on 24 Dec 2026.
**Design only: nothing is built, and no rules, code or tests were changed.** Checked against `main` at `21435358` (app 0.164.0).
It fills in the outline in section 11 of `prayer-cards-office-design.md` ("the office design" below) and replaces it.

Where a choice had to be made, the safest answer was taken and is listed in section 12 as a yes-or-no question with a
recommendation. The build prompts in section 16 are written on those recommendations.

---

## 1. In plain English (for Andy)

Twice a year a church looks back on its prayer points and writes down which were answered. Today that stays inside the church.
This design lets a church pass an answer on to the churches that prayed for it.

- **Only what the church ticks.** Under an answer marked *Answered* or *Partly answered* there is a tick box: **Share this answer
  with the churches that prayed for us**. Nothing is ticked for them. Before anything goes, the church sees the answer exactly as
  the other churches will see it, and taps **Send**.
- **You read every answer before it goes out**, on the owner's page, just as you read every card. You can send it out, or send it
  back with a short reason.
- **It goes to the churches that were given that very request to pray for** – not to every church in the circle. To know who
  that is, the office robot has to start keeping a small record it does not keep today (below).
- **It goes out on a Monday, with the new week's card.** That week it is on everyone's Home at those churches; for four weeks it
  is on **Churches to pray for**. Then it is gone from the office and from the other churches. The church's own record keeps it
  for ever.
- **Taking it back** is one untick. It is gone from the other churches within a day or so.
- **Hidden churches stay hidden.** A hidden church's answer reads "A church in East Asia gives thanks". It carries no name, no
  town, no id of any kind, no date of its own. If a church goes hidden, leaves the circle or has its card removed, its answers are
  taken down everywhere by the robot, without waiting for you.
- **The churches' own security rules do not change – not one byte.** Only the office's rules grow, and you publish those by hand,
  as before.
- **It costs almost nothing on the office's free allowance.** At 1,000 churches the office's daily reads go from about an eighth
  of what is free to about a seventh in the busiest weeks of June and December – a fifth if every church shared as much as it may.

Five things I found that you should know:

1. **The robot's record cannot say who prayed for a given request.** It keeps only the *last* week each church was shown each
   card, and the office keeps only each church's newest card. So it cannot tell whether a church saw the request about the roof in
   March, or only the newer card in May. The cure is small: the robot also notes, each week, which card (and which version of it)
   each church was shown, and keeps that for 80 weeks. It is ids and dates only – no prayer points. **This should be built before
   the circle is switched on**, so the record is complete from the first week (question 10).
2. **"No person's name" is not enough for a church that is not hidden.** "Our pastor's wife is free of cancer", from a church
   whose name is shown, is health news about one person everybody can work out. I recommend the rule is *nobody who can be worked
   out* (question 8), said on the screen and used by you when you check.
3. **A church that was shown and is now hidden** must not have an old request tied to a new answer. So: a hidden church can share
   an answer only for a request that never went out with its name (question 4).
4. **Only the Google account that registered the church can send an answer or take it back** – the same as for the card
   (decision D6 of the office design). If someone else at the church ticks or unticks, the app tells them who to ask.
5. **At 1,000 churches you could have 600 answers to read in June, and as many in December** (3,000 at the very most). That
   is fine at 10 and at 100 churches. Before about 300 churches you will want a second person who may check (section 9).

---

## 2. What is there today (so the builder does not have to rediscover it)

| Thing | State |
| --- | --- |
| The church's answers | Built (steps 4 and 5). In the church's own `settings/prayerCards.cards[day].review = { at, by, points: [{ state: 'yes'\|'part'\|'still'\|'', thanks, share: false }] }`. `Coffee.reviewPatch` always writes `share: false`. Page `#/support/answers`; `Store.cardReview`, `cardReviewSave`, `cardReviewAsked`. |
| Which points are asked | `Coffee.reviewDue(cards, today)`: the cards of the round's six months and the card in use when they began; the same point on several cards (capitals and spaces don't count) is asked once, on the newest. |
| The office | `cards/`, `approved/` (the last checked card and the circle id `cid`), `cardChecks/`, `turns/{key}` (`{ weeks, need, count, madeAt, sig }`), `rounds/{projectId}` (`{ seen, last, since, from }`, robot only). `office/firestore.rules`, published by hand. |
| The robot | `robot/office.js` `circle()`: once a day lists `approved`, `cards`, `turns`; reads a church's `rounds` record only when it needs it – in practice every church on the first run of a week, nobody on the other days. `Circle.turn` records `seen[cid] = this Monday`. |
| What a church is given | One Administrator's app a day fetches `turns/{key}` and writes `settings/circle` and `settings/church.circleAt` (`Store.circleFetch`). `Coffee.circleCopy` keeps only `weeks`, `need`, `count`, `madeAt`, `sig` – anything else in the record is dropped. Everyone reads the copy (`Store.circleNow`). |
| Who may send | `cardMay` = `support.manage` (Administrators, Pastors with the "settings" tick); the office takes only the Google account that registered the church (`mine(id)` in the office's rules). |
| The churches' `firestore.rules` | `match /settings/{doc}`: an Administrator may create and change any settings record; a Pastor with "settings" may change them, and may create `settings/prayerCards` with exactly the keys `key`, `ownerId`, `cards`, `sent`, `updatedAt`. Everyone signed in reads. True size 243,615 of the 247,000 stop sign. |
| The switch | `Coffee.CIRCLE_LIVE` is false: nothing is sent to the office or fetched from it. No church has ever sent a card. |

---

## 3. The shape in one picture

```
 Church A's own database              The office                                    Church B's own database
 ───────────────────────              ──────────                                    ───────────────────────
 settings/prayerCards
   cards[day].review.points[i]
     share: true  ── the registered ──►  thanks/{A}_{day}_{i}     waiting
                     account taps Send        │  the owner reads it (owner's page)
                                              ▼
                                         the same record, checked
                                              │  the robot, on the first run of the week
                                              │  rounds/{B}.log: was B shown a card of A's
                                              │                  that carried this request?
                                              ▼
                                         turns/{B's key}.thanks ──────────────────►  settings/circleThanks
                                         (four Mondays, then out;                    (an Administrator's app, with the
                                          the record is deleted after five weeks)     daily fetch; everyone at B reads it)
```

---

## 4. Data shape

### 4.1 In the office

**`thanks/{projectId}_{v}_{i}`** – one answer a church chose to share. `v` is the day of the card the answer is kept under in the
church's own history, `i` the point (0 or 1).

```
// written by the church's registered account – always the whole record, so a change wipes the owner's and the robot's parts
{ pid:   '<projectId>',
  v:     'yyyy-mm-dd', i: 0 | 1,
  state: 'yes' | 'part',
  point: '<the prayer point as it stood on that card, at most 160 characters>',
  thanks: '' | '<the thank-you line, at most 160 characters>',
  on:    '2027-01-12,2027-03-02',     // the days of the church's cards that carried this point, oldest first, at most 12 (v is one of them)
  wait:  true, sentAt: <server time> }
// added by the owner's check (he can change nothing else)
  wait: false, ok: true | false, why: '' (at most 300, only when ok is false), okAt: <server time>, by: '<owner's address>',
  seen: <the sentAt he was looking at>      // the rules refuse the check if the church sent again meanwhile
// added by the robot
  went: 'yyyy-mm-dd',   // the Monday it first went out
  n:    14,             // how many churches were given it
  nm:   true | false    // some of them had seen the church's name with this request
```

Read by the owner and by the church's registered account (its own only). Deleted by the church (taking back), the owner, or the
robot: five weeks after `went`; when the church has no card in the office any more; or 200 days after `sentAt` if it never went out.

**`rounds/{projectId}`** – two additions (robot only, as today; no rule lets anyone in):

```
log: { '2027-03-08': { c: '<cid>', v: '2027-03-02', h: false }, … }   // the card this church was shown that week: its circle id,
                                                                      // the card's date (approved.v), hidden or not. The last 80 weeks.
                                                                      // (v2: a newer date, when the card changed during that week)
got: { '<projectId>_<v>_<i>': { w: '2027-06-07', h: false }, … }      // the answers this church was given: the Monday, and whether
                                                                      // in hidden form. Kept 30 weeks.
```

**`turns/{key}`** – two additions:

```
thanks: [ { id: '<12 hex characters>',     // made by the robot from this church's fetch key and the answer, with a secret only the robot
                                           // holds (worked out from its service-account key): different at every church and for every
                                           // answer, the same from run to run, and nobody without the secret can make it or test a
                                           // guess with it (8.1). A new service-account key changes the ids: the answers then leave the
                                           // churches' records until the next Monday's full run puts them back from `got`
            discreet, title, place, region,     // from the sending church's card as it may go out today; title and place '' in hidden form
            point, state: 'yes' | 'part', thanks,
            week: '2027-03-08',            // the Monday THIS church was shown that request (its own fact)
            from: '2027-06-07' }, … ],     // the Monday the answer first reached this church. At most 30, newest first.
tsig: '<12 hex characters>' | ''           // a fingerprint of thanks ('' when there are none)
```

`sig` stays exactly as it is (weeks, need and count only), so older copies of the app notice nothing at all.

Why one record per answer, and not one per church? Each answer then waits, goes out and is taken back by itself. With one record
per church, sharing a second answer a week later would pull the first one back until you had read both again.

Why does the church send the *days of the cards* (`on`) and not just the request? Because the office does not keep old cards
(decision D1). The robot's `log` says which version of a card each church was shown; `on` says which versions carried the
request. Together they answer "who prayed for this?" exactly, without the office ever holding a history of prayer points.

### 4.2 In each church's own database (no rule change)

**`settings/prayerCards`** – inside what is already there:

```
cards[day].review.points[i] = { state, thanks,
    share: true | false,                                   // the church's wish (was always false)
    sent:  { at: 'yyyy-mm-dd', by: '<person id>', sig: '<fingerprint of point, state, thanks and on, as sent>',
             went: 'yyyy-mm-dd', n: 14 }                   // went and n copied from the office when the app sees them; no sent = never sent
  }
sent.vs = ['2027-01-12', '2027-03-02', …]                  // every card day ever sent to the office (added by cardSend; the newest 40)
```

No new top-level key, so the rule that lets a Pastor with "settings" create this record (`onlyKeys(['key', 'ownerId', 'cards',
'sent', 'updatedAt'])`) still fits.

**`settings/circleThanks`** – the church's copy of `turns/{key}.thanks`, written by an Administrator's app with the daily fetch:

```
{ items: [ … as in turns, checked again on the way in (Coffee.thanksCopy) … ], tsig, madeAt }
```

**`settings/church.thanksAt`** – the copy's `tsig`. Everyone already loads `settings/church`, so a phone reads
`settings/circleThanks` only when this value is not the one it holds, and never while it is empty.

**`settings/circle.tOn`** – the last day an up-to-date Administrator's app looked for answers (see "Older copies" in section 15).

Why a record of its own, and not inside `settings/circle`? An older copy of the app rewrites `settings/circle` whole and keeps
only the five values it knows, so the answers would vanish every time an Administrator on an older copy fetched the week's card.

---

## 5. How an answer travels

### 5.1 The tick

On **Answers to prayer** (`#/support/answers`), under a point marked *Answered* or *Partly answered*, the tick **Share this answer
with the churches that prayed for us** is offered when all of these hold (the Store decides, not the screen):

1. `Coffee.THANKS_LIVE` and `Coffee.CIRCLE_LIVE` are on, and the church has sent its card and has not taken it out of the circle.
2. The request went to the office at least once: one of the card days that carried it is in `sent.vs`.
3. The church is not hidden now – or it is, and none of those cards went out with its name (each of those days' entries in the
   history says `discreet: true`).
4. Fewer than 3 answers are already ticked in this round (question 6).

Otherwise a line says why not ("This request was never sent to other churches", "This request went out with your church's name,
so its answer can't be shared while your church is hidden", "You can share three answers each time").

A thank-you line is not needed to share (question 7): "Answered" beside the request is thanks enough.

### 5.2 What the church sees before it sends

Under the tick, at once: **"This is exactly what those churches will see"** and the answer drawn as it will be drawn there – with
the church's name and town, or as "A church in {region}" when hidden – and then:

> Andy at Church & Trellis reads it before it goes out. Don't name anyone, and don't share one person's health or troubles in a
> way that shows who they are. "A member is well again" is fine; "our pastor's wife" is not.

For a hidden church, also: *"Your church stays hidden: no name, no town. Take care that the words themselves don't say who or
where you are."*

The thank-you line is checked as it is typed, as today. For sharing it is stricter: an answer with a phone number, an email
address, a link or an @name **cannot be ticked** (today it only warns), and for a hidden church neither can one that contains the
church's name or town (`Coffee.screen(text, names)`).

**Done** saves the ticks in the church's own record. Then a panel: **"2 answers are ready to share"** with **Send to the prayer
circle** – for the Google account that registered the church, signed in to the office (the same sign-in as for the card).
Anyone else who may change the card sees *"Ask {name} to open Answers to prayer and tap Send"*. In the Android app: "Send it from
a browser", as for the card.

### 5.3 The owner's check

`office.html`, a list **Answers to check** under **Cards to check** (only records with `wait == true` are read). For each: the
church's name, country and registering address; **Hidden church** in bold when it is; the request, with "on the card going out
now" or "from an earlier card"; *Answered* or *Partly answered*; the thank-you line; anything the screen found (phone, email,
link, @name). Two buttons: **Send it out** / **Send it back** (with a short reason the church will read).
A reminder sits above the list: *no person who can be worked out; for a hidden church nothing that says who or where – no town, no
building, no event that was in the news.*

The check is one write, to the same record, and the rules refuse it if the church has sent a changed answer since you opened it.

### 5.4 Going out

On the first run of the week the robot gives each checked answer to the churches that prayed for that request (section 6), in
their `turns` record, together with the new week's card. From there it travels as the card does: one Administrator's app copies
it into the church's own database, and everyone at the church reads the copy.

- **Home**, in the week it arrives (`from` is this Monday), under "This week we pray for": *"Answered prayer"*, the church (or "A
  church in {region}"), "You prayed for them in March", the request, the answer. More than two: the newest two and "See all".
  Not shown at a church that turned the weekly card off on Home.
- **Churches to pray for** (`#/support/pray`), for four weeks: a section **Answers to prayer** with all of them.
- After four Mondays the robot takes it out of `turns`; a week later it deletes the office's record. The receiving church keeps
  nothing: its copy is simply replaced. The sending church's own history keeps the answer, that it was shared, when, and with how
  many churches.

The sending church sees where its answer stands on **Answers to prayer**: *Waiting to be checked* · *Checked – goes out on
Monday* · *Shared with 14 churches on 7 June* · *Sent back: {reason}* · *No church had been given this request, so there was
nobody to tell*. The office is asked at most once a day, and only on the registered account's device.

### 5.5 Taking an answer back

Untick it and tap **Done**. On the registered account's device the office's record is deleted at once; on anyone else's the
untick is saved and the page says *"Ask {name} to open Answers to prayer: it is taken back when they do."* The robot drops it from
every `turns` record at its next run (within a day); each receiving church's copy changes the next time one of its Administrators
opens the app; a phone that is offline keeps it until it is online again. The same honest timing as for a card.

Changing the words of an answer that was sent works the same way as a card: it must be sent again, it waits for you again, and
*until you have read it, it is not shown anywhere* (an answer has no "last checked version" – simpler, and nothing unread is ever
out). Churches that already had it see the new words for what is left of their four weeks; nobody gets it twice.

You can take any answer back yourself: **Take it back** on the owner's page deletes the record.

### 5.6 When the church's place in the circle changes after an answer went out

All of these are done by the robot at its next run, from what the church itself changed – none waits for you:

| What happened | What the robot does |
| --- | --- |
| The church **goes hidden** | An answer that any church received with the church's name (`nm`) is taken down everywhere. An answer that only ever went out in hidden form stays, hidden. |
| A hidden church **becomes shown** | Nothing changes for answers already out: a church that was given the request in hidden form keeps the answer in hidden form, so the old hidden card is never tied to the name. |
| The church **takes its card out of the circle** | All its answers are taken down. They stay in the office, not shown; if the card comes back within their four weeks, so do they. |
| You **remove the church's card** (the three records), or the church has no card in the office | All its answers are taken down and its `thanks` records are deleted by the robot at the next run. The **Remove this church's card** button deletes them at once as well. |
| The church **leaves Church & Trellis** | The same as removing its card: today that is your click. |

---

## 6. Who receives an answer

### 6.1 Why the record of today is not enough

`rounds/{B}.seen` keeps, for church B, the last Monday it was shown each other church's card.

*Twelve churches.* B is shown A's card every eleven weeks. A's request for a roof before the rains was on its card from 2 February
to 30 March. B was shown the card on 8 March, with that request, and again on 24 May, with a newer one. `seen` now says 24 May.
From that date the robot cannot tell that B ever prayed for the roof.

*Five hundred churches.* B sees A's card once in ten years, so the last date is the only date. But the robot still has to know
which of A's cards was out that week, and the office keeps only the newest (decision D1).

Sending to every church that was *ever* shown A's card would be simple and wrong: churches would be thanked for prayers they were
never asked to pray, and – worse – a request would reach churches that never saw it.

### 6.2 The small record that cures it

When the robot records this week's card for B (`seen[cid] = this Monday`, in `Circle.turn`), it also writes
`log[this Monday] = { c: cid, v: the card's date, h: hidden or not }`, and drops entries older than 80 weeks. Nothing else changes:
the record is written that day anyway, so it costs **no extra read and no extra write** – only about 5 KB more per church.

**If the card changes during the week** – a newer version is checked, or a hidden church's name is checked and goes out – the
robot corrects that week's entry on the day it happens, without reading the record (it writes only those values): `h` becomes
false as soon as the name was out at all that week, and the newer card's date is added as `v2`. So the record errs on the safe
side: "saw the name" is never missed.

`got` is kept 30 weeks – longer than a round – so an answer that is changed and checked again never goes round a second time.

Eighty weeks covers the longest case: a card from the first day of a round's six months, answered on the last day of the round
(twelve months), plus a card that was already in use when the six months began.

On average every card is shown to one church a week, whatever the size of the circle. So a request that was on a card for three
months reaches about thirteen churches, in a circle of 30 as in a circle of 3,000.

### 6.3 The rule

For a checked answer of church A with card days `on`, and A's card as it may go out today (`Circle.current`; nothing if A is out
of the circle):

- **B receives it** if B's `log` has an entry with A's circle id whose card date (`v`, or `v2`) is one of `on`. In words: B was
  shown a card of A's that carried this request.
- **In which form:**

| A today | B saw A's name with this request | B gets |
| --- | --- | --- |
| shown | yes | the answer with A's name and town (no photo, no map spot) |
| shown | no (A was hidden then) | the answer in hidden form |
| hidden | – and no church at all saw A's name with it | the answer in hidden form |
| hidden | – but some church did | **nobody gets it** (`n: 0`) |

- `week` is the latest such Monday in B's log. `id` is made from B's fetch key and the answer, with the robot's secret (4.1).
- The form a church is given is kept (`got`, and `discreet` on the item) and never becomes "more named" later.

### 6.4 When, and for how long

- **New answers are given out only on a run that read every church's round** – the first run of a week, as the robot works today.
  So answers go out on Mondays, and the robot reads nothing extra on the other six days. The robot then writes, in this order:
  `rounds` (with `log` and `got`), `turns`, and last `went`, `n`, `nm` on the answer.
- A run that stops half-way is made good by the next full run: a church already recorded in `got` keeps its Monday; the others
  get the answer then. Nobody gets it twice, because `got` is the true record.
- **On the other days** the robot does not read `rounds`. It keeps the items already in each church's `turns` record that still
  belong to a checked answer (it finds them by working the item's `id` out again), refreshes their words, and drops what must go:
  an answer taken back, changed and waiting again, older than four Mondays, or of a church that is out, removed or newly hidden
  (5.6). Taking away therefore never waits for Monday.
- At most 30 answers in one church's record; if there are more, the oldest go first.
- At most 3 answers of one church are out at a time; more than that wait.
- The robot does not trust the rules or the owner's click alone. Before an answer enters any `turns` record it checks again: the
  record is checked and unchanged since (`wait` false, `ok` true, `seen` equals `sentAt`); `state` is yes or part; the texts are
  trimmed to 160 characters; neither text holds a phone number, an email address, a link or an @name; if `v` is the date of the card
  going out now, `point` is one of its points. The church's part comes only from `Circle.clean` – never from the answer's record.

---

## 7. Rules sketch (office only – `office/firestore.rules`)

Plain keyboard characters only. `mine`, `okPoint`, `okDay`, `isOwner`, `me` are the helpers already there.

```
match /thanks/{id} {
  // The church this answer belongs to: project ids hold no underscore, so the first part of the id is the project id.
  function pidOf() { return id.split('_')[0]; }
  function okThanks(d) {
    return d.keys().hasOnly(['pid', 'v', 'i', 'state', 'point', 'thanks', 'on', 'wait', 'sentAt'])
      && d.keys().hasAll(['pid', 'v', 'i', 'state', 'point', 'thanks', 'on', 'wait', 'sentAt'])
      && okDay(d.v) && d.i is int && d.i >= 0 && d.i <= 1
      && id == d.pid + '_' + d.v + '_' + string(d.i)
      && d.state in ['yes', 'part']
      && okPoint(d.point)
      && d.thanks is string && d.thanks.size() <= 160
      && d.on is string && d.on.matches('^[0-9]{4}-[0-9]{2}-[0-9]{2}(,[0-9]{4}-[0-9]{2}-[0-9]{2}){0,11}$')
      && d.wait == true && d.sentAt == request.time;
  }
  allow get: if isOwner() || mine(pidOf());
  allow list: if isOwner();
  // The church sends an answer, or sends it again changed: always the whole record, so it always waits to be checked again
  allow create, update: if mine(request.resource.data.pid) && okThanks(request.resource.data)
    && exists(/databases/$(database)/documents/cards/$(request.resource.data.pid));
  // Taking back never waits
  allow delete: if isOwner() || mine(pidOf());
  // The owner only says checked or sent back - of exactly the record he was looking at
  allow update: if isOwner()
    && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['wait', 'ok', 'why', 'okAt', 'by', 'seen'])
    && request.resource.data.wait == false && request.resource.data.ok is bool
    && request.resource.data.why is string && request.resource.data.why.size() <= 300
    && (request.resource.data.ok == false || request.resource.data.why == '')
    && request.resource.data.okAt == request.time && request.resource.data.by == me()
    && request.resource.data.seen == resource.data.sentAt;
}
```

Notes for whoever writes the real rules:

- A church **cannot** mark its own answer as checked, read another church's answer, or write an answer for another church (the id
  must begin with its own project id, and `mine` reads `churches/{pid}.ownerEmail`). It cannot send an answer while it has no card
  in the office.
- The owner **cannot** change a word of an answer: only the six check fields.
- Prove on the emulator that `id.split('_')[0]` and `string(d.i)` behave. If `split` does not, use `resource.data.pid` for get
  and delete; a record that is not there then reads as "not allowed", which the app must treat as "gone".
- `turns` and `rounds` need no rule change: the robot writes them, and `turns/{key}` is already fetched by its key.
- The header comment of the file and `docs/OFFICE-SETUP.md` gain a line for `thanks/`. The owner re-publishes by hand
  (`docs/OFFICE-SETUP.md` step 6).
- Nothing stops a registered church writing many answers by hand (rules cannot count records). The app allows three a round, the
  robot gives out three at a time, the owner sees the pile, and the robot deletes what never went out after 200 days.

---

## 8. A hidden church gives nothing away – the proof

### 8.1 Everything that leaves the office in a hidden church's answer

| What the receiving church gets | Can it name the church? |
| --- | --- |
| `region` | One of the 18 wide regions (`Circle.REGIONS`), or "the world". The same region the church's card showed when this church prayed for it. Nothing new. |
| `point` | The request this very church was already shown, in hidden form. You read it when the card went out and you read it again now; where the card is still the one going out, the robot checks it word for word. Nothing new. |
| `state` | Answered or partly. Says nothing about who. |
| `thanks` | **New words: the one place a church can give itself away** (8.3). |
| `week` | The Monday the *receiving* church was shown the request. Its own history. |
| `from` | The Monday the answer reached the *receiving* church. All answers arrive on Mondays, in June–July and December–January for nearly every church. |
| `id` | Made from the receiving church's fetch key and the answer **with a secret only the robot holds**. Different at every church and for every answer. Without that secret nobody can make it, so nobody can test a guess about who sent the answer. (Corrected after the Architect's read, 25 Dec 2026: the secret was not in the first design, and without it a guess could have been tested. Nothing had gone out yet.) |
| `discreet: true`, `title: ''`, `place: ''` | Empty. |

And what it does **not** get: the project id, the circle id, the card's date (`v`), the days in `on`, when the church looked back,
when it sent, when you checked, how many churches received it, a photo, a map spot, the registering address. Those stay in the
office (you, the church itself, the robot) – as the card's do.

### 8.2 Combinations, and what the robot does about each

| Combination | The risk | What stops it |
| --- | --- | --- |
| Request + region | None new: both were on the card. | The robot gives the answer only to churches whose `log` shows they were given a card that carried that request – so a hidden church's request does not reach a church for the first time through an answer. (The robot cannot compare the words with an older card, which the office does not keep: that is one of the things you read for.) |
| Request + an earlier card that showed the name | A church that saw "St Mark's" above this request would learn St Mark's news, though St Mark's is hidden now. | The robot gives nobody the answer when any church saw the name with that request (6.3); the app does not offer the tick. A church that goes hidden later: its named answers are taken down at the next run (5.6). |
| A hidden request + the name later | A church that prayed for "a church in East Asia" would learn it was St Mark's, if St Mark's later shows its name. | The form given follows what that church saw: hidden then, hidden now (6.3). |
| Several answers over the years + one id | A profile of one hidden church, built up answer by answer until it can only be one church. | An answer carries no id of the sending church; the item's id differs per answer and per receiving church. Answers are not kept at the receiving church after four weeks. |
| Answer + the day it arrived | Matching "they shared on Tuesday" to something known about a church. | Answers go out only on Mondays, in one batch. The day a church looked back, sent, or was checked never leaves the office. |
| Answer + how many received it | A small number might point at a small region. | `n` goes only to the sending church. |
| Thank-you line + region + a news story | "Our pastor was freed on 3 May" and "East Asia" find the newspaper article. | Only a person can catch this: 8.3. The robot refuses phone numbers, email addresses, links and @names; the app refuses the church's own name and town. |
| Two receiving churches compare notes | One has the answer in hidden form, the other remembers the name from an older card. | For a church hidden today the second church gets nothing, and nobody gets the answer at all if any church saw the name with that request. For a church shown today the comparison tells them only what the two cards already told them. |
| The robot's public log | – | Counts only: answers waiting, going out, given this run, taken down, held back. Never a church, an id, a key or a word of an answer. |
| The office itself | You see who a hidden church is, as with cards. | Unavoidable and already said in `docs/POPIA.md`; the reason your Google account must keep two-step sign-in. The record is deleted five weeks after it went out. |

### 8.3 What only a person can catch

The thank-you line is 160 characters of free words. No program can know that "the hall by the river" or "since the trial" names a
church. Three people stand in the way: the one who writes it (told on the screen, in plain words), the registered person who taps
Send (shown exactly what goes), and you. For a hidden church the owner's page says so in bold and gives the rule: *nothing that
says who or where – no town, no building, no person, no event that was in the news. If in doubt, send it back.*

If you would rather not carry that, the alternative is in question 4: hidden churches cannot share answers at all.

### 8.4 One thing this design does not change

A hidden church's *card* carries its circle id, the same one for years (it is needed for "pay for another church"). A church that
wrote down what it was shown could line up one hidden church's cards over time. That is how the circle was built and this design
adds nothing to it – answers carry no such id – but it is worth one look by the Architect before the circle grows large.

---

## 9. Reads and writes, with real numbers

The office is on the free plan: 50,000 reads and 20,000 writes a day, 1 GiB stored, 10 GiB sent out a month, for all churches
together. Today's use, from the office design: about 6.3 reads a church a day; about 2 writes a church on the weekly day.

**How many answers?** A church is asked about some four requests a round; perhaps half were answered; perhaps four churches in
ten will share, one or two answers each. That is about **0.6 answers a church a round**; the cap makes it **3 at most**.

**What one answer costs** over its six or seven weeks:

| What | Reads | Writes |
| --- | --- | --- |
| The church sends it | 2 (the rule looks up the church and its card) | 1 |
| The church looks where it stands, at most once a day while it matters | about 10 | 1 (its own database: `went`, `n`) |
| The owner checks it | about 6 | 1 |
| The robot lists it once a day while it exists | about 45 | – |
| The robot marks it as gone out, and deletes it at the end | – | 2 |
| **One answer** | **about 63** | **about 4** (office) |

The robot's `rounds` and `turns` records are read and written exactly as often as today – only a little larger.
The mending look (section 15) is up to about 16 reads when the registered person opens **Answers to prayer** – a few times a
round for each church; under 100 a day at 1,000 churches, and counted in the "likely" figures below.

**All together, in the busiest weeks** (June and December; the rest of the year adds one read a day):

| Churches | Answers a round: likely (most) | Office reads a day: today → likely (most) | % of 50,000 | Office writes on the busiest Monday: today → likely (most) | % of 20,000 | Your checking a round: likely (most), at 20 to 30 seconds each |
| --- | --- | --- | --- | --- | --- | --- |
| 10 | 6 (30) | 70 → 80 (110) | 0.2% | 25 → 35 (60) | 0.3% | 3 minutes (15 minutes) |
| 100 | 60 (300) | 650 → 735 (1,070) | 1.5% (2.1%) | 210 → 290 (570) | 1.5% (2.9%) | 20 to 30 minutes (up to 2½ hours) |
| 1,000 | 600 (3,000) | 6,300 → 7,100 (10,500) | 14% (21%) | 2,050 → 2,850 (5,650) | 14% (28%) | 3½ to 5 hours (17 to 25 hours) |

How those are made up: reads a day ≈ 1.4 for each answer that exists (1 by the robot, the rest spread). Writes on the busiest
Monday: one "gone out" mark for each answer, plus that day's sending and checking.

- **Stored:** an answer is under 1 KB; `turns` grows by at most 21 KB a church (30 answers) and `rounds` by about 5 KB. At 1,000
  churches: under 30 MB more, beside 240 MB of photos.
- **Sent out:** at the very worst 21 KB more in each church's daily fetch – 630 MB a month at 1,000 churches, beside 3.6 GB of
  photos, under the 10 GiB.
- **Each church's own allowance:** in a week in which an answer arrives or leaves, each phone reads `settings/circleThanks` once
  and is sent `settings/church` once: about 300 reads a week at a church with 150 phones. Sending and looking back add a handful
  of writes a round.

**So it holds comfortably at 10, 100 and 1,000 churches. What gives first is your time, not the allowance.** At 1,000 churches
most of 600 answers arrive in the first fortnight of June, on top of about ten cards a day. Two cures, neither needed now:

1. A second person who may check. The office already allows it: another address in `owners/` (added by hand in the console).
2. Letting an answer with no thank-you line through unread when its request is word for word on the card going out now – there
   is nothing in it you have not already read. That would need its own short Architect note.

Decide on one of them before about 300 churches.

---

## 10. The churches' own `firestore.rules`: no change

**Not one byte.** Why none is needed:

- *Sending side.* The tick and what was sent live inside `cards` and `sent` of `settings/prayerCards`, which Administrators and
  Pastors with the "settings" tick may already change, and which a Pastor may create with exactly the keys it has today.
- *Receiving side.* `settings/circleThanks` is created and changed by an Administrator's app, under the existing rule for any
  settings record; `thanksAt` and `tOn` are ordinary values in records Administrators already write. Everyone signed in reads
  settings.
- *The office* has its own rules file.

For the record, the room there today: **true size 243,615 of our 247,000 stop sign** (Firebase's own limit is 256,000) – about
1,230 bytes by the test's own estimate, with phone notifications and swapping Sundays already waiting for it. This design asks
for none of it. If a later step wanted the tick to be allowed only for the registered person, or the copy readable only by some,
*that* would need a churches' rule and must come back to the Architect first.

One thing follows from "no change", as with the history (decision D9 of the office design): `settings/circleThanks`, like all
settings, can technically be read by anyone signed in to the church. That is intended here – every member is shown it on Home.

---

## 11. Privacy (POPIA) – what `docs/POPIA.md` must say when step 6a is built

Under "The prayer circle through Church & Trellis's office", a new paragraph **Answers shared with the churches that prayed**
(built but switched off – `Coffee.THANKS_LIVE`):

- **What is shared:** for an answer the church ticks – the prayer request as it stood on the card, whether it was answered or
  partly answered, a thank-you line of at most 160 characters, and the days of the cards the request was on. With the church's name
  and town only for churches that had already seen them with that request; never for a hidden church. No photo, no map spot.
  Nothing about a person: the screen says not to name anyone or to share one person's health or troubles in a way that shows who
  they are, refuses phone numbers, email addresses, links and @names, and the owner reads every answer before it goes out.
- **Purpose:** giving thanks together with those who prayed. **Basis:** the church's own choice, answer by answer – someone who
  may change the card ticks it after seeing exactly what goes, and the church's registered account taps Send.
- **Where and how long:** in the office, `thanks/` – while it waits and for five weeks after it went out (200 days at most if it
  never went out), then deleted by the robot. In the robot's own record, `rounds/`: which card each church was shown each week (a
  circle id, the card's date, hidden or not) for 80 weeks, and which answers it was given for 30 weeks – ids and dates, no words.
  In the receiving churches' databases, `settings/circleThanks`: for four weeks, replaced by each new copy, never kept. In the
  church's own history: the answer, that it was shared, when and with how many churches – for ever, like the history itself.
- **Access:** only the Google account that registered the church sends an answer or takes it back; only Church & Trellis's owner
  checks it, and he sees which church sent it. A receiving church gets answers only for requests it was given to pray for, inside
  its own weekly record (fetched by its 32-character key), and no id of the sending church. Members' phones never talk to the
  office. The robot's public log shows counts only.
- **Taking it back:** untick the answer – it is gone from the office at once (on the registered account's device) and from other
  churches within a day or so. Going hidden, taking the card out of the circle or having it removed takes the church's answers down
  at the robot's next run, without waiting for anyone.
- **Who is responsible:** Church & Trellis's owner for what is in the office; each church for its own history.
- Health and other news about a person is special personal information. The rule "nobody who can be worked out" is what keeps an
  answer from being that. *Not legal advice – one more question for the lawyer who reads the terms page (RISKS.md R8).*

---

## 12. Decisions for the owner – yes or no

Each has my recommendation. The build prompts in section 16 are written on the recommendations; if you answer differently, tell
the Architect first so this document is changed before a builder starts.

**Answer these four first – they shape the rules and the robot (step 6a):**

| # | Question | Recommendation |
| --- | --- | --- |
| 1 | Do you read every shared answer before it goes out, as you do a card? | **Yes.** It is the only real guard on the thank-you line. |
| 2 | Does an answer go only to the churches that were given *that request* to pray for – not to every church that ever prayed for the church? | **Yes.** It is what "the churches that prayed for it" means, and it is what keeps a hidden church's request from reaching anyone new. |
| 3 | May the robot keep, for 80 weeks, which card each church was shown each week (ids and dates only, no prayer points)? Decision D1 said the office keeps no history of cards; this is not card words, but it is a record over time. | **Yes.** Without it question 2 cannot be done. |
| 4 | May a hidden church share answers – in hidden form, and never for a request that once went out with its name? | **Yes.** *The stricter alternative:* hidden churches cannot share at all. Safer still, but the churches with the most to give thanks for would be the ones left out. |

**These can wait until the screens (step 6c), but are built into the prompts as recommended:**

| # | Question | Recommendation |
| --- | --- | --- |
| 5 | Does an answer go out on Monday with the week's card, show on Home that week and on Churches to pray for for four weeks, and then disappear from other churches? | **Yes.** |
| 6 | At most three shared answers a church each time (June, December)? | **Yes.** It keeps your reading within reach and other churches' Home calm. |
| 7 | May an answer be shared with no thank-you line – just "Answered"? | **Yes.** |
| 8 | Is the rule "nobody who can be worked out" (so not "our pastor's wife"), rather than only "no person's name"? | **Yes.** |
| 9 | Is the sharing church told how many churches received its answer (a number only)? | **Yes.** It is the encouragement in return. |
| 10 | Is step 6a merged, and the office's rules published, *before* the prayer circle is switched on? | **Yes.** The robot's weekly record starts when 6a is live; weeks before that can never receive an answer. |
| 11 | "All the churches in the circle": leave it out for now? | **Yes, leave it out** (section 13). |
| 12 | Is sharing answers switched on together with the circle (`prayer-cards-go-live`), rather than at a later date of its own? | **Yes** – one announcement, and the first answers can only come at the June or December after the circle starts anyway. |

### Clicks you will have to do

- After step 6a is merged: publish the office's rules again (`docs/OFFICE-SETUP.md` step 6). The builder will say when.
- Nothing in any church's Firebase.
- When it is live: read the answers on the owner's page in June and December.

---

## 13. "All the churches in the circle" – worth building now?

Decision D5 gave each church its weekly card, the churches asking for help, and a number ("37 churches pray for each other") –
not the list. The demo still shows a list, which is why it is missed.

**What it would take.** The office cannot simply publish the list: anything readable without a key is readable by the whole
internet, and a list of every card with its region lets anyone count the hidden churches of a region. So it would have to travel
as the weekly card does: the robot writes the list in pages (about 500 churches a page, no photos – 1,000 photos are 60 MB), under
a name only churches in the circle are told (inside their `turns` record, changed weekly); one Administrator's app a week copies
the pages into the church's own database; phones read them only when someone opens the list.

**What it would cost.** One sitting for rules, robot and data (Claude Opus), the Architect's read (Claude Fable), one for the
screens (Claude Sonnet): three sittings, and the office's rules published by hand once more. At 1,000 churches: about 2,000 more
office reads and a few writes a week – nothing. On each church's own allowance: two records of about 250 KB for every person who
opens the list.

**What it would risk.** It hands every church every card at once – the thing D5 avoided. That can be made safe only by leaving
hidden churches out of the list altogether ("…and 12 churches that stay hidden").

**What it would give.** A sense of the whole circle, and praying beyond this week's card. Nothing else depends on it: "pay for
another church" already has its own list.

**Recommendation: not now.** With two churches there is no list to show, and nobody has asked. Build it when the circle has some
twenty churches and churches ask for it – with hidden churches counted but not listed, no photos, grouped by region. It needs a
half-page Architect note first, not a design like this one.

---

## 14. Tests that would prove it

**Office rules (`tests/office-rules.test.mjs`, emulator):**
- the registered account creates its own `thanks/{pid}_{v}_{i}`; another Google account, an unregistered church, a church with no
  card in the office, an email-link account and a signed-out visitor are refused;
- an id that does not match `pid`, `v` and `i`; `i` of 2; a state of `still`; a 161-character point or thank-you line; 13 days in
  `on` or a malformed one; an extra field; `wait: false`; `ok: true`; a `sentAt` that is not the server's time – all refused;
- a church cannot read or list another church's answer, and can delete only its own;
- sending again replaces the whole record: `ok`, `went`, `n` are gone and it waits;
- the owner checks (`ok: true`) and sends back (`ok: false` with a reason); cannot change `point`, `thanks`, `state` or `on`;
  cannot check with a `seen` that is not the record's `sentAt` (the church sent again meanwhile); a non-owner cannot check;
- the owner lists and deletes; `turns` and `rounds` behave as before; every existing test still passes unchanged.

**Who receives it (`tests/circle-rules.test.js`, pure):**
- the robot's `log` gains one entry a week, with the card's date and hidden or not, and loses entries older than 80 weeks;
  the rotation's own tests pass unchanged (the log changes no pick);
- **a hidden church's name goes out on a Wednesday:** that week's entry says "saw the name" from that day on, at every church
  holding the card that week, and no round was read to do it; a newer version checked mid-week is added as `v2`;
- an answer changed and checked again ten weeks later is not given a second time to a church that had it (`got` is kept 30 weeks);
- **twelve churches, the roof request:** B shown A's card on 8 March (with the request) and 24 May (without) receives the answer;
  C, shown only the May card, does not;
- a church never shown A's card receives nothing; A never receives its own answer;
- the four rows of the table in 6.3, one test each; `nm` is true exactly when a receiver saw the name;
- **a hidden church: the JSON of every item given out contains no project id, no circle id, no `v`, no day from `on`, no title, no
  place** (search the text for each), and its region is one of `Circle.REGIONS`;
- the same answer has a different `id` at two churches, and the same `id` at one church from one run to the next;
- an item is given for four Mondays and not a fifth; never twice (`got`); at most 30 a church; at most 3 of one church at a time;
- an answer with a phone number, an email address, a link or an @name is held back; a `point` that is not on the card going out
  now, when `v` is that card's date, is held back; texts longer than 160 are cut;
- the patterns for phone, email, link and @name are the same as `Coffee.screen`'s (one test holds the two files together).

**The robot (`tests/office-robot.test.js`, stand-in server):**
- with no `thanks` records it writes exactly what it writes today (apart from `log`), and `sig` is unchanged for the same weeks;
- a waiting answer, one sent back, and one changed since it was checked do not go out;
- a checked answer goes out on the first run of the week and not on a later run that week; `went`, `n`, `nm` are written last;
- **a run stopped after `rounds` and before `turns`, and one stopped before `went`:** the next runs give every receiver the answer,
  once;
- on a day that is not the first run of the week no `rounds` record is read, and: an answer taken back, a church gone hidden
  (`nm` true), a church out of the circle, a church whose card was removed – each is gone from every `turns` record; the removed
  church's `thanks` records are deleted;
- an answer is deleted five weeks after `went`; one that never went out, 200 days after `sentAt`;
- the log contains no church name, project id, circle id, key, prayer point or thank-you line.

**The app (`tests/coffee.test.js`, `tests/app/support.js` with the stand-in office):**
- `THANKS_LIVE` false, or `CIRCLE_LIVE` false: no tick anywhere, nothing sent, nothing read, exactly today's screens;
- the tick is offered only under Answered or Partly answered, only for a request whose card was sent, never for a hidden church's
  request that went out with its name, never a fourth; never ticked for them;
- a phone number in the thank-you line: the tick cannot be set; a hidden church: neither with the church's name or town;
- **Done** keeps `share` (it no longer forces it to false) and never loses `sent`; the answers of a point not being shared are
  written exactly as before;
- **Send** writes the office's record, then `sent` in the church's own; after a failure between the two, the next Send finds the
  answer already in the office with the same words and only writes `sent` – it is not sent again, so it does not wait twice;
- an answer that is in the office but is not ticked in the church (an older copy of the app saved over the tick) is taken back the
  next time the registered person opens **Answers to prayer**;
- only the registered account can send; anyone else sees who to ask; in the Android app, "Send it from a browser";
- unticking deletes the office's record on the registered account's device, and is kept for it on any other;
- a member's phone never calls the office (the stand-in counts calls: zero); it reads `settings/circleThanks` only when
  `thanksAt` moved, and never while it is empty;
- **an older copy of the app** (the stand-in at the previous version): fetching the week's card leaves `settings/circleThanks` and
  `thanksAt` alone; its save of `settings/church` keeps `thanksAt`; an up-to-date Administrator's app the same day still fetches
  the answers once (`tOn`);
- an item older than four Mondays is not shown even if the copy is stale; Home shows an answer only in the week it arrived, and not
  at a church that turned the weekly card off;
- the owner's page: everything goes on the page as text; a hidden church is marked; a check of a record that changed meanwhile
  says so and reloads.

---

## 15. Switching it off, going back, and older copies

**Three ways to switch it off, from widest to narrowest:**

- **Everything:** `Coffee.THANKS_LIVE` (pure, tested, false as merged; it also needs `CIRCLE_LIVE`). While false: no tick, nothing
  sent, nothing fetched for it, no section on Home or on Churches to pray for. The answers page looks exactly as today.
- **The office side, at once:** delete the `thanks` collection in the Firebase console. At its next run the robot takes every
  answer out of every `turns` record and writes nothing new. Churches, cards, rounds and licences are untouched.
- **One church, or one answer:** the church unticks; or takes its card out of the circle; or you click **Take it back**.

**Going back loses nothing.** The churches' own records only gain values (`share`, `sent`, `sent.vs`); `Coffee.reviewAnswer`
already reads `share`. The robot's `log` and `got` are ignored by the rotation. `settings/circleThanks` can be deleted by an
Administrator. Nothing in `settings/prayerCard` or the cards changes.

**The robot's weekly record (`log`) is kept from the day 6a is live, whatever the switches say** – it must be complete before the
first answer is shared. It costs nothing while the circle is off (the robot does nothing while `approved` is empty).

**Older copies of the app** (a phone that has not updated yet):

- never see a tick, never read `settings/circleThanks`, and ignore `thanks` and `tsig` in the office's record (`Coffee.circleCopy`
  keeps only the five values it knows; `sig` and the stamp do not change);
- an older copy saving the church's answers again writes `share: false` over a tick and drops `sent` (its `reviewPatch` writes
  only the three values it knows). The church's record then says "not shared" while the office still has the answer. **The
  mending look** cures it: when the registered person opens **Answers to prayer**, the app asks the office, once a visit, about
  each request of the round for which it holds no `sent` (a handful of reads). An answer found there that is not ticked is taken
  back – the safe direction; one found there that *is* ticked, with the same words, only has its `sent` written. The same look
  mends a Send that failed half-way, and takes back every answer that was sent and is no longer ticked (5.5) – that part each time the
  page is opened, without asking the office anything while there is none. The rest can only happen with a copy older than step 6a still in use after sharing is switched
  on, which comes weeks later;
- an Administrator on an older copy may be the one whose app fetches the week's card that day. So an up-to-date Administrator's
  app fetches once more that day when `settings/circle.tOn` is not today: one extra office read a day, only while a church still
  has an Administrator on an older copy;
- **the builder must confirm** in `js/store.js` (search for "records of their own") that `settings/circleThanks` is handled as a record of its own (as
  `prayerCards` and `circle` are) and is never merged into the church's settings.

---

## 16. Build steps and prompts

| Step | Model, effort | What |
| --- | --- | --- |
| 6a `prayer-cards-thanks-data` | **Claude Opus 5.6, high** | Office rules and tests; the robot's weekly record, who receives, taking down; `js/office.js`; the `Store` functions; `Coffee.THANKS_LIVE`; POPIA; the list of what the screens may call. No screens. |
| 6b `prayer-cards-thanks-read` | **Claude Fable 5.2, high** | The Architect's read of 6a's pull request before it is merged (office rules, a hidden church, sign-in to the office). |
| 6c `prayer-cards-thanks-screens` | **Claude Sonnet 5.6, medium** | The tick, the preview, Send and where an answer stands; Home and Churches to pray for; the owner's Answers to check. Words in five languages. Still switched off. |
| – `prayer-cards-go-live` (already planned) | as its own prompt says | Sets `THANKS_LIVE` with `CIRCLE_LIVE`; the Help answer and the What's new line 6c leaves ready. |

Order: 6a → 6b → merge → the owner publishes the office's rules → 6c. 6a and 6b before the circle is switched on (question 10).

### Prompt 6a

```
Prayer cards 6a – sharing answers (rules, robot, data)

Step 6a (prayer-cards-thanks-data): the office rules, the robot and the data layer for sharing a church's answers to prayer with the churches that prayed for it. No screens. Run at Claude Opus 5.6, effort high.

Thread: prayer-cards-thanks-data
Parent: prayer-cards-thanks
Needs first: prayer-cards-thanks-design merged
Branch: prayer-cards-thanks-data
Architect read before merge: yes (step 6b, prayer-cards-thanks-read, Claude Fable 5.2, effort high)

You are the Senior builder for Church & Trellis (repository pian1966/church-hub), a plain HTML/CSS/JS church app on Firestore with no build step. Say which model and effort you are running at, and stop if you are not Opus. The owner (Andy) is not technical: explain in plain English.

Repository: Call add_repo for owner pian1966, repo church-hub, with access "push". Work on the branch prayer-cards-thanks-data from the latest main (check it is up to date first).

Read, in this order: CLAUDE.md (it wins over this prompt on versions, the changelog, What's new and the roadmap); docs/architecture/RISKS.md; docs/architecture/handover/prayer-cards-thanks-design.md from start to finish – it is the design you are building; its sections 4 to 8, 10, 11, 14 and 15 are your specification, and section 12 holds the owner's decisions (follow the document if it differs from this prompt). Then docs/architecture/handover/prayer-cards-office-design.md sections 4 to 9; office/firestore.rules; office/circle-rules.js; robot/office.js; js/office.js; js/coffee.js from "Answers to prayer" to the end; in js/store.js the block from "The prayer circle through Church & Trellis's office" to circleNow, and the place where settings records of their own are named (search for "records of their own"); tests/office-rules.test.mjs, tests/circle-rules.test.js, tests/office-robot.test.js, the office stand-in in tests/fake-firebase.js and the prayer card checks in tests/app/support.js; "Prayer cards" and "The prayer circle" in docs/POPIA.md. In the Church Hub project read claude/prayer-cards-status.md.

What is there: twice a year a church records which of its prayer points were answered, in its own settings/prayerCards.cards[day].review.points[i] = { state, thanks, share: false }. Nothing leaves the church. The office robot keeps, in rounds/{projectId}.seen, only the last Monday each card was shown to each church.

Build, with the tests of the design's section 14 for each part:

1. office/firestore.rules and tests/office-rules.test.mjs, together: match /thanks/{id} as in section 7 (a helper used by one match goes inside it). Prove id.split and string() on the emulator; if split fails, use the fallback the design names. Change no existing match. Add thanks/ to the file's header comment and to docs/OFFICE-SETUP.md.

2. office/circle-rules.js and tests/circle-rules.test.js (pure; no network, no Node-only module – the robot passes in the function that makes an item's id):
   - the weekly record: when turn() records this week's card it also writes round.log[monday] = { c, v, h } (v: the approved card's date, passed in; h: hidden or not) and drops entries older than 80 weeks. No pick may change: the rotation's tests pass unchanged. When the card a church holds for this week changes during the week (its name goes out, or a newer version is checked), that week's entry is corrected the same day without reading the round: h false, and v2 the newer date (design 6.2).
   - who receives an answer, in which form, for how long, and what is taken down, exactly as sections 5.6, 6.3 and 6.4 say; round.got is the true record of what a church was given.
   - the last check before an answer leaves (section 6.4, last point). A church's name, town and region come only from clean() – never from the answer's record. An item never carries a project id, a circle id, a card date or a day from "on".
   - the patterns for phone, email, link and @name are the same as Coffee.screen's; one test holds the two files together.

3. robot/office.js and tests/office-robot.test.js: list thanks/ each run; give new answers out only on a run that read every church's round; write rounds, then turns, then went, n and nm on the answer (only those three fields – add a way to write some fields of a record without replacing it); on other days read no round and take down what must go; delete an answer five weeks after went, or 200 days after sentAt if it never went, or when its church has no card in the office. turns gains thanks and tsig; sig must not change for the same weeks, need and count. The log gives counts only. With no thanks records the robot writes what it writes today, apart from log.

4. js/coffee.js and tests/coffee.test.js: THANKS_LIVE = false (read each time as Coffee.THANKS_LIVE, so a test can switch it; it needs CIRCLE_LIVE too); reviewPatch keeps share and sent instead of forcing share to false, and takes share from an answer that gives it; the days of the cards that carry a point (the same comparison as reviewDue: capitals and spaces don't count; the newest 12); the fingerprint of an answer as sent; thanksCopy (what a church keeps of turns.thanks, checked again on the way in: at most 30 items, every text cut to its length, state yes or part, an id of 12 hex characters) and whether an item is still to be shown (four Mondays; Home: the week it arrived). THANKS_MAX stays 160; at most 3 shared answers a round.

5. js/office.js: sendThanks(pid, d) (always the whole record, with wait: true and the server's time), thanksStatus(pid, v, i) (the record or null; a refusal for a record that is not there counts as gone), thanksBack(pid, v, i). Still only through firebase.app('office').

6. js/store.js:
   - cardSend also adds the card's day to settings/prayerCards.sent.vs (the newest 40).
   - cardReview gives, for each item, what the screen needs to offer the tick: whether it may be ticked and, if not, why (section 5.1), whether it is ticked, and where it stands. cardReviewSave takes share for each answer and refuses a fourth tick and a tick the rules of 5.1 and 5.2 don't allow.
   - thanksSend(): for the registered account signed in to the office – sends every ticked answer that was not sent or has changed, takes back every sent answer that is no longer ticked, then writes sent in the church's own record. thanksBack(day, i) for one answer. thanksStatus(): at most once a day and once a session, only where the registered account is signed in; copies went and n into the church's own record when it sees them.
   - the mending look (design section 15): when the registered person opens the answers (cardReview on their device, once a visit), ask the office about each request of the round that has no sent. One found there that is not ticked is taken back; one found there that is ticked, with the same words, only gets its sent written (never sent again: it would wait twice). This also mends a Send that failed half-way.
   - circleFetch also keeps settings/circleThanks, settings/church.thanksAt and settings/circle.tOn (design 4.2 and 15, "Older copies"), with the same single office read. thanksNow(): for every role, read only when thanksAt moved and never while it is empty; synchronous like circleNow.
   - settings/circleThanks is a record of its own, never merged into the church's settings (search for "records of their own").
   - Nothing here talks to the office while THANKS_LIVE or CIRCLE_LIVE is false. Members' phones never call the office. Audit lines say only that an answer was shared or taken back – never its words.
   - The stand-in office in tests/fake-firebase.js learns thanks/; tests/app/support.js proves the design's "The app" list as far as it needs no screen (switch both switches on in the page, as the existing tests do for CIRCLE_LIVE).

7. docs/POPIA.md: the text of the design's section 11. CLAUDE.md: the prayer circle row gains thanks/, the new Store, Coffee and Circle names and Coffee.THANKS_LIVE. docs/ARCHITECTURE.md where it describes the prayer circle.

Do not: change the churches' firestore.rules (not one byte – if you think you must, stop and say exactly what and why: there are about 1,230 bytes of room and other work is waiting for it); build or change any screen, or office/office-page.js; set THANKS_LIVE or CIRCLE_LIVE to true; send a project id, a circle id or a card date to another church anywhere; put a church name, an id, a key, a prayer point or a thank-you line in the robot's log; change js/version.js, js/file-versions.js, docs/CHANGELOG.md or docs/ROADMAP.md, or run a stamp tool. Never weaken or delete a test to get a green check. Test data is made up.

Finish by writing docs/architecture/handover/prayer-cards-thanks-screens-sonnet.md: the exact functions the screens may call, what each returns, every code it can reject with, and every new English line the screens will need (the design's sections 5.1 to 5.5 have the wording). Write docs/changes/<today>-prayer-cards-thanks-data.md (the changelog line; no version number). No news/ file: nothing people can see changes.

Before pushing: the quick node tests (for t in tests/*.test.js; do [ $t = tests/app.test.js ] || node $t > /dev/null || echo FAIL $t; done) and the browser parts support, roles, signin and changes (PARTS=support,roles node tests/app.test.js, then PARTS=signin,changes). GitHub runs the rest, the office rules on the emulator among them.

Open a pull request whose description ends with:
Thread: prayer-cards-thanks-data
Architect read: needed
Manual: no manual change
Do not merge it and do not approve it: it waits for the Architect's read. Watch its checks and mend what is red on the same branch.

Save your status as the project document claude/prayer-cards-thanks-data-status.md (what was built, the pull request number, what the screens step must know, anything done differently from the design and why) and add your line to the table in claude/prayer-cards-status.md. Tell the owner, in plain words: what was built, the pull request number, that nothing can be seen yet, and that after it is merged he must publish the office's rules again (docs/OFFICE-SETUP.md step 6) – before the prayer circle is switched on.
```

### Prompt 6b

```
Prayer cards 6b – read before merging (sharing answers)

Step 6b (prayer-cards-thanks-read): the Architect's read of the pull request of step 6a before it is merged – the office's rules, what a hidden church gives away, and the robot. Run at Claude Fable 5.2, effort high.

Thread: prayer-cards-thanks-read
Parent: prayer-cards-thanks
Needs first: the pull request of prayer-cards-thanks-data open, with every check green
Branch: none (a read; you change nothing in the repository)
Architect read before merge: no (this is the read)

You are the Architect for Church & Trellis (repository pian1966/church-hub), a plain HTML/CSS/JS church app on Firestore with no build step. Say which model and effort you are running at, and stop if you are not Fable. The owner (Andy) is not technical: explain in plain English.

Repository: Call add_repo for owner pian1966, repo church-hub, with access "push" (you need it only to read the pull request and to comment on it). Find the open pull request of the branch prayer-cards-thanks-data and check out that branch.

Read: CLAUDE.md; docs/architecture/RISKS.md; docs/architecture/handover/prayer-cards-thanks-design.md (sections 4 to 8, 14 and 15 are what the pull request must match; section 12 holds the owner's decisions); then the whole diff of the pull request, and around it office/firestore.rules, office/circle-rules.js, robot/office.js, js/office.js, and in js/store.js everything from "The prayer circle through Church & Trellis's office" to thanksNow. In the Church Hub project read claude/prayer-cards-thanks-data-status.md.

Try to break it. For each point say "holds" or what is wrong, with the file and line:

1. The office's rules. Can a church: read or list another church's answer; write one under another church's project id; mark its own answer as checked; change an answer after the owner's check without it waiting again; send one while it has no card in the office? Can the owner change a word? Is the check refused when the church sent again while he was reading (seen and sentAt)? Is anything existing changed? Do the tests prove each of these on the emulator, and do they still prove it if you break the rule by hand?

2. A hidden church. Follow one hidden church's answer from the church's phone to another church's phone and list every value that arrives. Is there a project id, a circle id, a card date, a day from "on", a title, a place, a photo, a map spot, or an id that is the same at two churches or the same for two answers? Can a request reach a church that was never shown it? Work through the table in the design's section 8.2 row by row against the code, and the four rows of 6.3. A church that goes hidden after a named answer went out: is it taken down on the next run, on a day when no round is read? A hidden church whose name goes out in the middle of a week: does that week's record say "saw the name" at every church that held the card? Does the name come only from Circle.clean?

3. The robot. A run stopped after rounds and before turns; one stopped before went is written; two runs on one day; a week with no run at all. Can a church get an answer twice, or never? Does a day that is not the first run of the week read any round? Does writing went, n and nm replace the church's or the owner's part of the record? Is sig unchanged for the same weeks? Does the log print only counts? With no thanks records, does the robot write exactly what it wrote before, apart from log, and does the rotation pick exactly the same cards (run the old tests against the new file)?

4. The app. With THANKS_LIVE or CIRCLE_LIVE false: is anything sent, fetched or read? Does a member's phone ever call the office? Who can send and take back – and is sign-in to the church untouched (js/office.js still only uses firebase.app('office'))? Does Done still write share: false where nothing is ticked, and never lose sent? What does an older copy of the app do to a tick, to settings/circleThanks and to thanksAt? Is settings/circleThanks ever merged into the church's settings?

5. The churches' firestore.rules: not one byte changed. The office's allowance: count the office reads and writes of one answer in the code and compare them with section 9 of the design.

6. Privacy: does docs/POPIA.md say what the design's section 11 says, and nothing the code does not do?

Change nothing in the repository yourself, never add the label architect-approved and never write /architect-ok: only the owner does. Do not merge.

Write your read as a comment on the pull request and save it as the project document claude/prayer-cards-thanks-read-fable.md: first, in plain English for the owner, "safe to merge" or "not yet"; then each finding as must fix / should fix / worth knowing. If anything must be fixed, end with a ready-to-paste prompt for the builder that begins with the chat title "Prayer cards 6a – fixes after the read", then "Step 6a (prayer-cards-thanks-data): fixes after the Architect's read. Run at Claude Opus 5.6, effort high.", the lines Thread: prayer-cards-thanks-data, Parent: prayer-cards-thanks, Needs first: this read, Branch: prayer-cards-thanks-data, Architect read before merge: yes – and holds every finding in full, so that the new chat needs nothing else. Add your line to the table in claude/prayer-cards-status.md. Tell the owner what to do next: merge or wait; and, once merged, to publish the office's rules again (docs/OFFICE-SETUP.md step 6).
```

### Prompt 6c

```
Prayer cards 6c – sharing answers (screens)

Step 6c (prayer-cards-thanks-screens): the screens for sharing an answer to prayer with the churches that prayed – the tick, the preview, Send and where an answer stands; the answers a church receives, on Home and on Churches to pray for; the owner's Answers to check. Still switched off. Run at Claude Sonnet 5.6, effort medium.

Thread: prayer-cards-thanks-screens
Parent: prayer-cards-thanks
Needs first: prayer-cards-thanks-data merged (after the Architect's read, step 6b)
Branch: prayer-cards-thanks-screens
Architect read before merge: no

You are a builder for Church & Trellis (repository pian1966/church-hub), a plain HTML/CSS/JS church app on Firestore with no build step. Say which model and effort you are running at. The owner (Andy) is not technical: explain in plain English.

Repository: Call add_repo for owner pian1966, repo church-hub, with access "push". Work on the branch prayer-cards-thanks-screens from the latest main (check it is up to date first).

Read: CLAUDE.md (it wins over this prompt on versions, the changelog, What's new and the roadmap; read "Screen layout" and the rules for words in five languages with care); docs/architecture/handover/prayer-cards-thanks-screens-sonnet.md – the only functions you may call, and the English lines; docs/architecture/handover/prayer-cards-thanks-design.md sections 1, 5 and 12; in js/mod-support.js: renderPray, renderAnswers and everything it uses, pastBody, officePanel and homeCard; office/office-page.js from "Cards to check"; the prayer card checks in tests/app/support.js. In the Church Hub project read claude/prayer-cards-status.md and claude/prayer-cards-thanks-data-status.md.

Rules for this step:
- Call only the functions in prayer-cards-thanks-screens-sonnet.md. Never call OfficeLink or firebase, never read settings records yourself. Do not change js/store.js, js/office.js, js/coffee.js, office/circle-rules.js, robot/office.js, office/firestore.rules or firestore.rules. If a screen seems to need a change there, stop and hand it back with exactly what and why.
- Everything stays behind Coffee.THANKS_LIVE (and Coffee.CIRCLE_LIVE). Leave both false. While either is false every screen must look exactly as today. Tests switch them on in the page, as the existing tests do for CIRCLE_LIVE.
- The Store decides whether an answer may be ticked and why not; the screen only shows it. Nothing is ever ticked for the church.

Build:

1. Answers to prayer (#/support/answers). Under a point marked Answered or Partly answered: the tick "Share this answer with the churches that prayed for us", or the one line that says why it can't be shared. When ticked, at once: "This is exactly what those churches will see" with the answer drawn as it will be drawn there (one function draws an answer everywhere – here, on Home and on Churches to pray for), then the two sentences about who reads it and about not naming or showing who a person is; for a hidden church also the sentence about staying hidden (the design's 5.2 has the words). A thank-you line with a phone number, an email address, a link or an @name – and for a hidden church the church's name or town – cannot be ticked: say so beside the box. After Done: "{n} answers are ready to share" with the one main button Send to the prayer circle (the registered account, signed in to the office: use the same sign-in panel as the card page), or "Ask {name} to open Answers to prayer and tap Send"; in the Android app "Send it from a browser". Each shared answer shows where it stands: waiting to be checked; checked – goes out on Monday; shared with {n} churches on {date}; sent back, with the reason and a way to change it and send again; nobody had been given this request. Unticking and Done takes it back (or says who to ask).

2. Our past prayer cards: beside an answer that was shared, "Shared with {n} churches" (or "Shared"), and for one that is still out a row action to take it back.

3. What a church receives (Store.thanksNow()). Home, under "This week we pray for", only in the week an answer arrived and only where the weekly card is on: "Answered prayer", the church or "A church in {region}", "You prayed for them in {month}", the request and the answer; at most two, then "See all" to #/support/pray. Churches to pray for: a section "Answers to prayer" with all of them for four weeks; no empty section. The demo church shows two made-up answers (one from a hidden church) so that the screens can be seen; in the demo nothing is sent, and Send says so.

4. The owner's page (office/office-page.js, English only; everything goes on the page with textContent, never as HTML): the list "Answers to check" under "Cards to check" – the reminder above it, and for each answer the church's name, country and registering address, "Hidden church" in bold when it is, the request with "on the card going out now" or "from an earlier card", Answered or Partly answered, the thank-you line, anything the check for phone numbers, email addresses, links and @names found, and the buttons Send it out and Send it back (with a reason). The check is one write to the same record, in a transaction that compares sentAt first and writes seen, as the design's sections 5.3 and 7 say; if the record changed meanwhile, say so and reload, as Cards to check does. "Take it back" for an answer already out. "Remove this church's card" also deletes that church's answers.

5. Words: every member-facing line through T('…') with [English, Afrikaans, isiZulu, isiXhosa] in js/i18n/support.js (common.js if Home needs it) and in js/lang/st.js – translated, never the English copied; add the new isiZulu, isiXhosa and Sesotho lines to docs/architecture/handover/prayer-cards-office-fluent-review.md for a fluent speaker to check. Sentence case. Check every new screen at phone width (390px).

6. Tests in tests/app/support.js for everything above (the design's section 14, "The app"), with both switches on in the page; and with them off, that nothing has changed.

7. Because it stays switched off: no news/ file and no change to docs/help/ (Help may only describe what the app does). Instead write docs/architecture/handover/prayer-cards-thanks-go-live.md for the step prayer-cards-go-live: the one line to change (THANKS_LIVE), the paragraph for docs/help/subscription.md, the What's new line in five languages, the tests that then change, and the sentence for docs/POPIA.md. Write docs/changes/<today>-prayer-cards-thanks-screens.md (the changelog line, no version number; under Roadmap: what is done). CLAUDE.md: the prayer circle row gains the screens. Manual: no page describes these screens – take the pictures again (node tools/manual-shots.js) and say "no manual change" if none differs.

Do not: change js/version.js, js/file-versions.js, docs/CHANGELOG.md or docs/ROADMAP.md, or run a stamp tool; weaken or delete a test.

Before pushing: the quick node tests (for t in tests/*.test.js; do [ $t = tests/app.test.js ] || node $t > /dev/null || echo FAIL $t; done) and the browser part support (the owner's page is checked there too: PARTS=support node tests/app.test.js); if you changed js/app.js, also roles, signin and changes.

Open a pull request whose description ends with:
Thread: prayer-cards-thanks-screens
Architect read: not needed
Manual: no manual change
Watch its checks and mend what is red on the same branch. Do not merge.

Save your status as the project document claude/prayer-cards-thanks-screens-status.md and add your line to the table in claude/prayer-cards-status.md. Tell the owner, in plain words: what was built, the pull request number, that nothing can be seen until sharing is switched on with the prayer circle, and where to look in the demo.
```

---

## 17. Summary

A church ticks an answer it wants to share and sees exactly what will go. The Google account that registered the church sends it
to the office; the owner reads it. On Monday the robot gives it to the churches that were shown that very request – known from a
small weekly record the robot starts keeping, because today it only remembers the last time. Those churches see it on Home that
week and under Churches to pray for for four weeks; then it is gone from everywhere but the church's own history. Taking it back
is one untick; going hidden, leaving the circle or having the card removed takes a church's answers down within a day, without
anyone's click. A hidden church's answer carries a wide region and the words, no name and no id; it is never tied to a card that
showed its name. The churches' own security rules do not change. The office's free allowance is barely touched; the owner's
reading time is what grows, and a second checker is the cure before about 300 churches.
