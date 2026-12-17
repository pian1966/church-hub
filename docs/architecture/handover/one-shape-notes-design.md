# One shape for notes: the design

**Written by the Architect (Claude Fable 5.2), 17 Dec 2026. A design only: no code, rule or test was changed.**
The prompt asked for effort high. The effort setting this session shows me reads lower than high, so every figure below comes from a
script, and what I could not run is listed in section 10.

Read at `main` `c66038b` (0.158.0, pull request 592). Line numbers are that commit's. The request is the project document
`claude/one-shape-notes-fable-prompt.md`. The Teams answers (part B of the request) are in `teams-design.md`, sections 13 and 14.

**Updated 17 Dec 2026, later the same day (the Architect, Fable 5.2, effort high).** The owner answered section 9: **yes** to all
three questions of step 2 (own reminders, the Office notices, all seven petty cash notes), and the Library's lock **after**
Teams. The prompts for N2a and N2b below now carry those answers. Step N1 is built (pull request 597: 45,273 tokens, exactly
as predicted; true size 243,220) and waits for its read. Position clashes became **conflicts**, with a design of their own
(`roster-conflicts-design.md`); the budget in section 6 has a row for it.

## The short version (for a phone)

- **A note is something the app writes for a part of the app** ("your spend is approved", "a place is needed"). A message is words
  a person types. Messages people type are not touched by this design.
- **The one shape is a rule with two halves.**
  1. A note the **reader's own phone can work out** from records it already holds is **never stored**. No record, no rule, no
     reads, no writes.
  2. A note that **has to travel** is stored as a **bare note**: no words, only what it is about, who it is from and who it is for.
     One shared check for the envelope, one small check for each part.
- **It frees about 8,100 bytes, in two steps.** Measured: 246,320 today, 243,300 after step 1, 238,173 after step 2.
  - Step 1 changes nothing for anyone and frees about 3,000. It can start now.
  - Step 2 frees about 5,100. You answered yes to its three questions on 17 Dec (section 9).
- **My estimate of 5,000 to 10,000 was made before designing.** The saving does not come from sharing the checks: the checks of who
  may tell whom are the bulk, and they must stay. It comes from **not storing notes that a phone can work out**.
- **Messages is also full in a second way:** it holds 45 functions and our guard allows 45. No part can add a note the old way.
- **Nobody's access changes.** Who sees what, who may send to whom, under-18 handling and the librarian route stay exactly as they
  are. Step 2 closes one small door (free text sent to the Office under a label).
- **One thing you would notice after step 2, once phone notifications are built:** a note worked out on the phone does not make
  the phone buzz. A stored note does.
- **The step limit is not fixed by this design.** The ordinary reply is not touched. The step-limit item stays its own small job.
- **Through Teams and push everything fits. The service outline and the song library do not fit**, even after this design
  (section 6).
- **Teams may be built after step 1** and before step 2's rule change.

---

## 1. The notes that exist today

### 1.1 Where each is written

Everything that goes into Messages is checked in one block, `match /messages` (lines 965 to 1308): 6,469 tokens, about 34,800 bytes
compiled, 14.1% of the rules. Tokens are counted by `tools/rules-size.mjs`; bytes are tokens times 5.374.

| What | Who writes it | Words? | Where in `firestore.rules` | Tokens |
|---|---|---|---|---|
| **Messages people type**: to the Office, a group, a minister, a reply | A person | Theirs | `okMessage` 1199, `mayWriteTo` 1127, `mayDirect` 999, `directOk` 988 | 1,478 |
| To the librarians, with the under-18 route | A person | Theirs | `libNote` 1169, `minor` 1159, `bornAfter` 1155 | 463 |
| About a notice or a listing (Community board, Marketplace) | A person | Theirs | `aboutItem` 1009 | 184 |
| This week's links for a Midweek Group; a message to everyone coming to an event | A leader, an organiser | Theirs | `studyNote` 1140, `eventNote` 1147 | 188 |
| **Roster messages**, 14 codes: on the roster, reply please, can't make it, taking a place, a place is needed, cancelled, back on, away soon, no longer needed, welcome, joined, an offer answered, leader to leader | The app, for the person who pressed the button | The sender's sentence; the reader's phone adds the dates in its own language | `mayRosterNote` 1114, `swapNote` 1022, `leaderNote` 1051, `dayNote` 1079, `secretary` 1074, `awayNote` 1085, `hearsTurn` 1038 | 1,675 |
| "I switched reminders off", to the roster team | The app | A fixed sentence | `offNote` 1103 | 253 |
| **A person's own roster reminders**: soon, please answer, tomorrow, who hasn't answered | The person's own app, **to themselves** | Made on the phone | `selfNote` 1092 | 99 |
| A person's own event reminder | Their own app, to themselves | Made on the phone | inside `eventNote` 1149 | about 35 |
| **The two Office notices**: applied to be a Church Partner; asked to join a Midweek Group | The asker's app, to the Office | Free text today | line 1128 in `mayWriteTo`, line 1211 in `okMessage` | about 42 |
| **Petty cash notes**, 7 codes: waiting, transfer, second approval, approved, sent back, paid back, wallet low | The app | A title; the amount is added on the reader's phone | `pettyNote` 1238, `pettyLowNote` 1243, `pettyEntryNote` 1248 | 700 |
| **The reminder robot's notes**: can you take this place; a place is needed | The robot | None | `robotNote` 1262, lines 1295 and 1296 | 426 |
| **Pastoral care notes**: help asked, thank you, done, the list changed, own reminders | The app | None | `pcNote` 1280, line 1294 | 555 |
| Reading, marking as read, deleting, the kept ids | – | – | lines 1272 to 1307 | 448 |

Beside Messages there are records that work like notes or requests. This design does not change them, but a new request should use
one of them (section 2.4):

| Record | What it is | Lines | Tokens |
|---|---|---|---|
| `declineNotes` | Why someone can't serve, kept apart from the message | 1312 | 193 |
| `serveOffers` | Ask to join a position, change how often, or stop | 1352 | 286 |
| `detailChanges` | Ask the office to change family details | 1371 | 115 |
| `partnerApps` | Apply to become a Church Partner | 1381 | 133 |
| `lifeAsks` | Ask to join a Midweek Group | 1393 | 292 |
| `remindPrefs`, `remindTo`, `turnReminders`, `smsUse` | The reminder robot's records | 783 to 904 | 2,846 |

### 1.2 What is duplicated

| Duplicate | How often | Tokens it costs |
|---|---|---|
| **The address of a record written out in full** (`/databases/$(database)/documents/…`), where the shared helper `pettyRef` already gives exactly that | 14 times in Messages, plus two helpers that are copies of it (`itemRef`, `msgGroupRef`); 9 times in the reminder records; 14 times in Pastoral care | 419 |
| **The "no words" envelope**: empty title, body, sender's name and audience, nobody marked as having read it, plain time stamps | Twice: `robotNote` and `pcNote` | 93 |
| **Today's date as text** | Twice in Messages: `utcDay` and inside `bornAfter` | 50 |
| "Exactly one person" (`m.to.size() == 1`) | 14 times | Left alone. A helper would save about 50 tokens but adds steps to roster messages, which are the closest to the step limit |
| **Three separate shapes**: the list of allowed fields is written three times, a little different each time | `okMessage`, `robotNote`, `pcNote` | Not shared: the three lists differ on purpose |
| **Four names for "what it is about"**: `turns`, `aboutId` with `about` and `petty`, `on` with `care`, `replyTo` | – | Stored on every note. Changing them would strand older phones (section 5), so they stay |
| **Each part proves again, inside Messages, what its own rules already know**: who the Keeper is, who leads the department, whose scheduled position it is | Every part | **About 4,500 tokens. This is the bulk, and it is not a duplicate that can be shared: it is the check of who may tell whom** |

Word-for-word repeats inside Messages are almost gone (the tidy of 0.149.3 and 0.152.1 left Messages alone only for the addresses).
So a shared shape for the checks frees about 3,000 bytes and no more. The rest has to come from a different idea.

---

## 2. The one shape

### 2.1 In plain words

**A note is either worked out on the reader's own phone, or it is a bare note that travels.**

1. **Worked out on the phone.** If the reader's phone already holds the record the note is about, the phone makes the note itself,
   in the reader's language, and shows it in Messages like any other. Nothing is written to the database. Examples: "you serve on
   Sunday" (your own scheduled position), "your spend is approved" (your own entry), "Naledi asked to join a group" (the request
   that Administrators already load). There is no rule to write, so there is nothing to get wrong, and it costs no reads or writes.
2. **A bare note.** If the reader's phone cannot know (the robot moved a chain on; a helper is asked to visit), the note is stored
   in Messages with **no words of its own**: the part, a short code, the id of what it is about, who it is from and who it is for.
   Its id is made from those, so the same note can never be written twice. The reader's phone makes the sentence. One shared check
   covers the envelope (`bare`). Each part adds one small check of who may tell whom, kept with that part.

**Roster messages with a person's sentence in them stay messages.** "Can't make it", "can you take my place" and the rest carry the
sender's words and reach people the reader's phone cannot work out. They are not changed.

**When to choose which.** Worked out on the phone when nobody needs to be told at the very moment it happens, or when a robot
already does the telling on its own timetable (the roster reminders). A bare note when someone must hear at once from somebody
else's action.

### 2.2 Every kind, with an example record

Made-up ids. "Unchanged" means the stored record keeps today's fields exactly.

| Kind | After this design | Example |
|---|---|---|
| Messages people type (Office, groups, direct, replies, librarians, board and Marketplace, study links, event messages) | **Unchanged. Not notes** | `{ kind: 'direct', replyTo: 'm81', fromId: 'p12', fromName: 'Di Four', to: ['p3'], title: '', body: 'Thank you' }` |
| Roster messages (14 codes) | **Unchanged** | `{ kind: 'roster', roster: 'declined', turns: ['a17'], fromId: 'p12', fromName: 'Di Four', to: ['p3', 'p9'], title: "Di can't make it", body: '…' }` |
| "I switched reminders off" | **Unchanged** | id `ro_email_p12_2026-12-17`: `{ kind: 'roster', roster: 'remindoff', turns: ['a17'], fromId: 'p12', to: ['p3'] , … }` |
| The robot's notes | **A bare note. Record unchanged**; its envelope check is the shared one | id `chain_a17_2`: `{ kind: 'roster', roster: 'cover', turns: ['a17'], fromId: 'robot', to: ['p20'], title: '', body: '', fromName: '', audience: '', deliveredBy: [], readBy: [] }` |
| Pastoral care notes | **A bare note. Record unchanged**; the same shared envelope check | id `pc_help_n5`: `{ kind: 'visits', care: 'help', on: 'n5', fromId: 'p7', to: ['p30'], title: '', body: '', … }` |
| A person's own roster reminders | **Step 2: worked out on the phone**, from their own published scheduled positions. Not stored | Was id `rr_first_2026-12-20_p12`: `{ kind: 'roster', roster: 'soon', turns: ['a17'], fromId: 'p12', to: ['p12'] }` |
| A person's own event reminder | **Step 2: worked out on the phone**, from the event and their sign-up | Was `{ kind: 'event', about: 'remind', aboutId: 'e4', fromId: 'p12', to: ['p12'] }` |
| The two Office notices | **Step 2: worked out on Administrators' and Pastors' phones**, from the request they already load (`partnerApps`, `lifeAsks`) | Was `{ kind: 'office', about: 'lifeAsk', title: '…', body: '…', fromId: 'p12', to: [] }` |
| Petty cash notes | **Step 2, if you agree: worked out on the reader's phone**, from the entry or wallet it already loads | Was id `petty_e9_approved_p12`: `{ kind: 'direct', about: 'petty', petty: 'approved', aboutId: 'e9', fromId: 'p4', to: ['p12'], title: '…', body: 'Open Petty cash to see it.' }` |
| **A new note from now on** (push, Teams, the service outline, songs) | Worked out on the phone where it can be. Otherwise a bare note | id `n_outline_ready_s20`: `{ kind: 'note', part: 'outline', code: 'ready', on: 's20', fromId: 'p4', to: ['p12', 'p20'], title: '', body: '', … }` |

### 2.3 What the shared check is

In step 1 the envelope is written once, inside `match /messages`:

```
function bare(m) {
  return m.get('title', '') == '' && m.get('body', '') == '' && m.get('fromName', '') == '' && m.get('audience', '') == ''
    && m.get('deliveredBy', []) == [] && m.get('readBy', []) == []
    && m.get('createdAt', '').matches('[0-9T:.Z+-]{0,40}') && m.get('updatedAt', '').matches('[0-9T:.Z+-]{0,40}');
}
```

`robotNote` and `pcNote` call it where each writes those eight checks out today. Their lists of allowed fields, their ids and their
checks of who may tell whom stay as they are.

The first new part that needs a bare note adds, once, a general check and one create line (measured on a sketch: 183 tokens, about
980 bytes), and from then on each part adds only its own small check (a typical one: 73 tokens, about 390 bytes). Today each part
costs 300 to 450 tokens. That general check is **not** built now: nothing needs it yet, and unused rule text is wasted room.

### 2.4 The rule for every design from now on

1. **First ask: does the reader's phone already hold the record?** Then the note is worked out there, and the design adds nothing to
   Messages.
2. **A request** ("may I join?") is a record in a collection that exists (`serveOffers`, `lifeAsks`, `detailChanges`), read by the
   people who may answer. Their phones work the note out. No new collection and no message. Teams' "ask to join a team" is the first
   (`teams-design.md` section 13).
3. **Only a note that must travel** becomes a bare note, and its part's check lives beside that part's rules, not in the middle of
   Messages.
4. **Nothing with a person's free words is ever a note.**

---

## 3. What must not change

**Step 1 changes no answer to any request.** Every rule decides exactly as today. The proof is in section 7.

For both steps, these stay exactly as they are:

| | |
|---|---|
| **Who reads a message** | The people it went to, its sender, Administrators and Pastors (line 1272). Not touched |
| **Who may send to whom** | Every check in `mayWriteTo`, `mayDirect`, `directOk`, `mayRosterNote` and what they call. Not touched, except that step 2 removes whole kinds that are no longer sent |
| **Attendees** | Write and reply only as Settings → Attendees allows. Not touched |
| **Under 18 and the librarians** | The librarians, plus the children's minister, failing that the church secretary, failing that the Rector; refused when none is named. `libNote` and `minor` keep every check. Step 1 only writes the date inside `bornAfter` through a helper |
| **The librarian route** | Decided before `mayWriteTo`, so an Administrator or a Pastor cannot send as "library" to anyone. The order in `maySendTo` stays |
| **The Office route** | Anyone who may write reaches the Office as today. Step 2 removes only the labelled notices (below) |
| **A sender's name** | Still checked against their own record (`namedAs`) |
| **Kept ids** | `chain_`, `needed_`, `rr_`, `rl_`, `ro_`, `pc_` stay kept, also after step 2, so nobody can write a message under an id a phone works out. Step 2 adds `petty_` |
| **Pastoral care notes** | Every check stays. Their own reminders to themselves stay stored in this design: that part was built last week and has a pilot on 1 March 2027 |
| **Reads on the free plan** | Step 1: none added. Step 2: fewer writes, and no new reads |

**The one thing that gets tighter (step 2).** Today any signed-in person can send the Office a message with any title and body, so
long as it is labelled as a Church Partner application or a request to join a group. I pointed this out in the read of pull request
590. Once Administrators' and Pastors' phones work those notices out from the request itself, the label is no longer accepted, and
that door is closed. Someone who may write to the Office still may.

### 3.1 The step counts

Firestore stops a request after 1,000 steps.

| Path | Last recorded | Source |
|---|---|---|
| A: an ordinary reply, the fourth person on one sign-in | 820 | `tools/rule-steps.mjs` on GitHub, recorded at 0.152.1 and "A to M unchanged" on 16 Dec |
| The same reply, measured by hand on 10 Dec, before the measuring tool was kept | 937, and up to 976 on a hand-made shared PIN sign-in | `docs/ROADMAP.md` line 193 |
| "Let the people serving know" from a church secretary who is the fourth person on a shared sign-in | **Refused: over 1,000** | `docs/ROADMAP.md` line 191 |

I could not run the tool today (section 10), so I do not know which of 820 and 937 describes `main` now. The difference is probably
`directOk`, rewritten since to look the four people up only when needed.

**Does this design fix the step limit? No.**

- Path A is not touched. Step 1 leaves three addresses written out on purpose: the two on the reply's path (`msgRef` and the
  sender's own record in `okMessage`) and the one in `dayNote`, which is already over the limit for that secretary.
- Step 1 **adds** one to three steps for each helper call on the other note paths (the robot's notes, pastoral care, the
  librarians' under-18 check, the reminder records). The closest of those on record is path B at 743. Opus measures every path
  before and after, and none may pass 900.
- Step 2 only removes checks. Nothing gets dearer.

**How it relates to the step-limit item** (roadmap lines 191 to 194: stop looking up all four people every time; a PIN sign-in is
for one person). That is a change to who is asked what, inside the same block, so it is its own small Opus job with its own read.
It comes **after step 1** (so both do not edit Messages at once) and it should make Messages smaller. The kept measuring tool the
item asks for exists now: `tools/rule-steps.mjs`.

One honest note: the cancelled-service note could also be worked out on each volunteer's phone, which would delete the check that
is over the limit (239 tokens, about 1,280 bytes). I do not recommend it. A cancelled service is exactly when a phone should buzz
once notifications are built.

---

## 4. Bytes

### 4.1 How I measured

- `node tools/rules-size.mjs` on `main`: **45,835 tokens, 246,320 bytes** (the estimate).
- The true compiled size is the Rules lab's figure after pull request 590: **245,865**. I did not read it again; it is from the
  status documents. The estimate reads about 455 high.
- Each change below was made **by script on a scratch copy outside the repo** and counted with the same tool. The scratch copies
  were not compiled and not run (section 10).
- The address change was also proved with the repo's own checker: with `itemRef` and `msgGroupRef` added to its list,
  `node tools/rules-size.mjs --check` prints "expanded, the same tokens (52930)". So that part stands for exactly the text it
  replaces.
- True bytes fall a little more slowly than the estimate: step 1b lost 5.19 true bytes for each token removed, against 5.374.

### 4.2 The figures

| | Tokens | Estimate | Under the 247,000 stop sign | Functions in Messages (guard: 45) |
|---|---|---|---|---|
| **Today** (`main`, 0.158.0) | 45,835 | **246,320** | 680 | **45** |
| Step 1: addresses through `pettyRef` (Messages 189, reminder records 90, Pastoral care 140) | −419 | −2,252 | | |
| Step 1: the "no words" envelope written once (`bare`) | −93 | −500 | | |
| Step 1: today's date written once (`dayOf`) | −50 | −269 | | |
| **After step 1** | 45,273 | **243,300** | 3,700 | 44 |
| Step 2: own reminders worked out on the phone (roster, events) | −192 | −1,032 | | |
| Step 2: the two Office notices worked out from the requests | −42 | −226 | | |
| Step 2: petty cash notes worked out on the phone (all seven) | −720 | −3,869 | | |
| **After step 2** | 44,319 | **238,173** | 8,827 | 37 |
| **Freed in all** | **1,516** | **8,147** | | |

- By the true-bytes rate: about 2,900 for step 1 and about 7,900 in all, so the true size after both would be near 238,000.
- **If you say no to petty cash:** 4,278 freed in all, ending at 242,042.
- **A smaller petty cash version** (only the notes to the spender and the low wallet are worked out; the three to approvers stay
  stored): 1,360 instead of 3,869, ending at 240,682.

### 4.3 A second limit this relieves

`tests/access.test.js` allows at most 45 functions in one block, and says of Messages: "put nothing more in it without a plan".
Messages has 45. Step 1 takes it to 44 and step 2 to 37. Functions on the database level stay at 86 of 92: this design adds none.

---

## 5. Old notes, and an old phone beside a new one

**Nothing stored is changed, moved or deleted by this design.**

### Step 1
No record changes shape and no rule decides differently. An old phone and a new phone behave exactly alike.

### Step 2
It goes in two parts, at least seven days apart, the way the Library's final lock was planned.

**Part 2a: the app only. No rule changes.**

| | A phone with the new copy | A phone with an older copy |
|---|---|---|
| Notes already stored | Shown as today. The read rule is unchanged | Shown as today |
| Own reminders | Worked out on the phone. It stops writing them | Still writes them; still allowed |
| Petty cash and Office notices | Worked out on the phone. **It keeps writing the stored ones too**, quietly, so older phones still get them | Gets the stored ones as today |
| The same note both stored and worked out | Shown once: they have the same id, and the stored one wins | – |
| Read or not | A stored note: as today. A worked-out note: kept on that device | As today |

**Part 2b: the rules, a week or more later.** The checks for those kinds are removed, and the app stops writing them.

| | A phone with the new copy | A phone still on a copy older than 2a |
|---|---|---|
| Notes already stored | Still shown: nothing is deleted | Still shown |
| New notes | Worked out on the phone | It would try to store its own reminders and be refused, and may show "could not save". **So 2b waits until Usage → versions shows no phone that has been open in the last 7 days on a copy older than 2a** |
| A petty cash note from a new phone | – | Not received until the app updates. Petty cash's own page and To do still show it |

Old stored notes stay until they are deleted as any message is today. How long messages are kept is still an open decision
(roadmap sort, question 14).

---

## 6. The byte budget for everything waiting

Estimate, in the order I recommend for the rules queue. "Allowance" is the most a change may add, from
`rules-room-plan.md` section 5 unless marked. The stop sign is 247,000; the test stops at 250,000; Firebase refuses 256,000.

| # | Change | Allowance | Running total | Fits? |
|---|---|---|---|---|
| | Today | | 246,320 | |
| 5 | **One shape, step 1** (built: pull request 597, waiting for its read) | −3,020 | 243,300 | Yes |
| 6 | **Teams, T2**, with your answers (`teams-design.md` section 13) | +3,500 (new) | 246,800 | Yes, 200 under the stop sign |
| 7 | **One shape, step 2b** (its app part, 2a, changes no rules and goes in before Teams) | −5,127 | 241,673 | Yes |
| 8 | The Library's final lock | +500 | 242,173 | Yes |
| 9 | **Roster conflicts, T8a** (`roster-conflicts-design.md`; measured 166 to 263) | +300 (new) | 242,473 | Yes |
| 10 | Task 012, rules versions | +300 | 242,773 | Yes |
| 11 | Task 011, the public card | +400 | 243,173 | Yes |
| 12 | Pastoral care reminders by email | +800 | 243,973 | Yes |
| 13 | Push notifications, step 1 | +3,000 | 246,973 | Yes, by 27 bytes if every allowance is used in full |
| 14 | Small Opus jobs: the step-limit fix, a PIN sign-in is for one person | +1,100 at most; the fix should come out below zero | 248,073 | Under the test. **Over the stop sign if every allowance is used in full** |
| 15 | **The service outline** | +6,000 | 254,073 | **No.** Over the test |
| 16 | **The song library** | +2,500 | 256,573 | **No.** Over Firebase's limit |
| 17 | Bible readers | +2,000 | 258,573 | **No** |

- **Everything through push fits.** The numbers above are the queue's step numbers; the design was number 4.
- **The Library's lock** has waited since 16 Dec and is small. **The owner chose (17 Dec): after Teams,** as in the table.
- **Petty cash is in step 2** (the owner said yes to all seven notes, 17 Dec), so the totals stand as shown.
- **Service planning does not fit, even after this design.** It is short by about 4,100 bytes for the outline alone and about
  8,600 with songs and readers, before the 3,000 kept back for fixes. The ways to find that room, none of them designed here:
  1. Simpler rules for the Library's star scores (way G in the rules room plan, 5,000 to 7,000 bytes). It changes what the rules
     refuse, so it is your decision.
  2. One shape for petty cash entries (the second half of roadmap step 5). Not measured yet.
  3. Design the outline and songs with section 2.4 from the start. The outline's allowance of 6,000 assumed "one message through
     the shared note shape"; a green light worked out on the phone costs nothing in Messages.
  4. A second look at the test's 250,000. It was set when the size was only an estimate. The Rules lab now refuses a pull request
     that Firebase would refuse, before it is merged. I would not move it until we are forced to.
- **The stop sign stays at 247,000**, with a new meaning: when a merge takes the estimate past it, the next room-maker is chosen
  before anything else is added.

---

## 7. The build steps

Three build steps and two reads. Each prompt opens with its step line and card.

| Step | Who | What | Rules? | Architect's read |
|---|---|---|---|---|
| **N1** `one-shape-notes-1` | Opus 5.5, high | Step 1: write once. Nothing changes for anyone | Yes | **Yes**, before merging (N1r) |
| N1r `one-shape-notes-1-read` | Fable 5.2, high | Read N1 and merge it if safe | – | – |
| **N2a** `one-shape-notes-2a` | Opus 5.5, high | The app works the notes out. No rule changes | No | Not needed. Full browser test |
| *wait at least 7 days; Usage → versions* | You | – | – | – |
| **N2b** `one-shape-notes-2b` | Opus 5.5, medium | The rules for those kinds are removed; the app stops writing them | Yes, removals only | **Yes** (N2br, Fable 5.2, medium) |

Order with the rest: **N1 → N1r → N2a → Teams T2 and T3 → N2b → N2br →** the queue of section 6. N2a and Teams T2 both edit
`js/store.js`, so they never run at the same time.

### N1: the prompt

**Step N1 (one-shape-notes-1): write the repeated checks in Messages, the reminder records and Pastoral care once. Run at Claude Opus 5.5, effort high.**

```
Thread: one-shape-notes-1
Parent: one-shape-notes-design
Needs first: one-shape-notes-design
Not at the same time as: teams-build, rostering-easier, one-shape-notes-2a
Branch: one-shape-notes-1
Architect read before merge: yes
Rules queue: 5
```

> Say which model and effort you are running at, and stop if this session is weaker than Opus 5.5. You are the Opus tier for
> Church & Trellis (repo `pian1966/church-hub`). The owner is not technical: explain in plain English.
>
> Read `CLAUDE.md`, `docs/architecture/handover/one-shape-notes-design.md` (sections 1.2, 2.3, 3, 4 and 5), `tools/rules-size.mjs`
> and `tools/rule-steps.mjs`. Work on branch `one-shape-notes-1` from the latest `main`.
>
> **No rule may decide differently for any request.** Change only `firestore.rules`, the tools and the tests. No file in `js/`
> changes unless a test's copy of the rules (`tests/fake-firebase.js`) mirrors a helper you changed; say so if it does.
>
> **The moves, in this order. Measure after each with `node tools/rules-size.mjs`.**
> 1. **Addresses in `match /messages`.** Where `/databases/$(database)/documents/<collection>/$(id)` is written out, write
>    `pettyRef('<collection>', id)`. Fold `itemRef` and `msgGroupRef` into `pettyRef` (they are the same thing). **Leave three
>    written out:** the body of `msgRef`, the sender's own record in `okMessage` (the `namedAs` line), and the service in `dayNote`.
>    They are on the paths closest to the step limit. Expect 14 replaced and about 189 tokens.
> 2. **Addresses in `remindPrefs`, `remindTo` and `turnReminders`.** Expect 9 and about 90 tokens.
> 3. **Addresses in Pastoral care** (between its two markers). Expect 14 and about 140 tokens. Not the two fixed
>    `settings/careLeads` look-ups.
> 4. **`bare(m)`** inside `match /messages`, exactly as in section 2.3 of the design, called by `robotNote` and by `pcNote` in place
>    of the eight checks each writes out. Expect about 93 tokens.
> 5. **`dayOf(y)`** inside `match /messages` in place of `utcDay()`: today's month and day after the year `y`. `offNote` calls
>    `dayOf(request.time.year())`; `bornAfter` compares with `dayOf(request.time.year() - 18)`. Expect about 50 tokens.
>
> Do not rewrite the body of any other helper that only returns an address or one look-up (`turnData`, `teamData`, `rosterRef`,
> `swapPath`, `careRef`, `personRef`, `eventRef`): each is called on a path near the limit. Do not touch sign-in codes and PINs.
> Do not add `one(m)` or any other new helper. No new function on the database level (86 today; the guard is 92). Messages must
> end at 44 functions or fewer (45 today).
>
> **The proof.**
> - Moves 1 to 3: add `itemRef` and `msgGroupRef` to `EXPAND` in `tools/rules-size.mjs`. After move 3,
>   `node tools/rules-size.mjs --check <(git show main:firestore.rules) firestore.rules` must print "expanded, the same tokens".
>   Commit there, so the Architect can repeat it at that commit.
> - Moves 4 and 5 are not word for word (the order of the checks differs between the two notes). Prove them on the emulator, in
>   `tests/rules-rostering.mjs` and `tests/rules-visits.mjs`: for the robot's note and for a pastoral care note, one accepted note,
>   and one refused for each of the eight envelope checks (a title, a body, a sender's name, an audience, someone in
>   `deliveredBy`, someone in `readBy`, a `createdAt` with a letter that is not allowed, the same for `updatedAt`). For the date: a
>   "switched off" note with yesterday's date in its id is refused and today's is accepted; the under-18 tests stay green.
> - Every rules test and the full browser test pass. The Rules lab publishes it.
>
> **Rule steps** (`tools/rule-steps.mjs`, from the `checks` job on GitHub if the emulator will not download for you). Report
> every path on `main` and on your branch. **A must be exactly as on `main`.** No path may pass 900. Add three watched paths, each
> for the fourth person on one sign-in where a person sends it: a pastoral care "help" note; a message to the librarians from
> someone under 18; the robot's "can you take this place" note. If a path in B to K rises by more than 25, undo the address moves
> on that path and say which.
>
> **Size.** The design measured 45,273 tokens (243,300) after all five moves. Stop and tell the owner if you end above 45,400.
>
> **Finish.** Nothing a person sees changes: raise the last version number, run `node tools/stamp-files.js`, add the changelog
> line, and change roadmap step 5 ("One shape for notes") to say step 1 is built, with the figures. **Open the pull request and do
> not merge it.** End its description with:
>
> ```
> Thread: one-shape-notes-1
> Architect read: needed
> ```
>
> Save `claude/one-shape-notes-1-status.md` to the project: what was done, the tokens after each move, the steps for every path
> before and after, the true size from the Rules lab, and anything done differently and why.

### N1r: the Architect's read

**Step N1r (one-shape-notes-1-read): read N1's pull request and merge it if it is safe. Run at Claude Fable 5.2, effort high.**

```
Thread: one-shape-notes-1-read
Parent: one-shape-notes-1
Needs first: one-shape-notes-1 (pull request open)
Branch: (none: a read)
Architect read before merge: this is the read
```

> You are the Architect. Say which model and effort you are running at. Read the design
> (`docs/architecture/handover/one-shape-notes-design.md`), `claude/one-shape-notes-1-status.md` and the pull request.
>
> 1. At the commit after move 3, repeat `--check` yourself. Then compare the two files with separate code of your own: the same
>    tokens once each helper is put back.
> 2. Moves 4 and 5: read `bare` and `dayOf` against the text they replace, term by term. Confirm the two regular expressions match
>    whole strings (the old ones were written with and without `^` and `$`). Confirm the new tests each fail on `main`'s logic when
>    the check is taken out.
> 3. The three addresses that must stay written out are still written out. No other address-only helper was rewritten.
> 4. Steps: A exactly as on `main`; nothing above 900; the three new paths reported.
> 5. Guards: 86 functions on the database level, 44 or fewer in Messages, the true size from the Rules lab.
>
> **Safe:** write `claude/one-shape-notes-1-read-fable.md`, tell the owner to add `architect-approved`, and merge once every check is
> green and the branch has the latest `main`. Confirm the publish printed "released rules" and the true size. **Not safe:** write
> exactly what to change, with a fix prompt for Opus, and stop.

### N2a: the prompt (the owner's answers filled in, 17 Dec 2026)

**Step N2a (one-shape-notes-2a): the app works out the notes a phone can know for itself. No rule changes. Run at Claude Opus 5.5, effort high.**

```
Thread: one-shape-notes-2a
Parent: one-shape-notes-design
Needs first: one-shape-notes-1
Not at the same time as: teams-build, rostering-easier
Branch: one-shape-notes-2a
Architect read before merge: no
```

> Say which model and effort you are running at, and stop if this session is weaker than Opus 5.5. Read `CLAUDE.md`, sections 2, 3
> and 5 of `docs/architecture/handover/one-shape-notes-design.md`, `js/messages.js`, `js/remind.js`, `js/events.js`, `js/petty.js`
> (`notices`, `noteId`, `noteWords`), and in `js/store.js`: `remindTick`, `noteOnce`, `pettyNote`, `markRead`, `lifeAsk`.
> **Do not change `firestore.rules`.** If something seems to need it, stop and tell the owner.
>
> **The owner's answers (17 Dec 2026): yes to all three.** Own reminders (serving and events) are worked out on the person's
> phone. The two Office notices are worked out on Administrators' and Pastors' phones. All seven petty cash notes are worked out
> on the reader's phone.
>
> 1. **`js/notes.js`** (pure, with `tests/notes.test.js`; add it to the rules-files list in `CLAUDE.md`): from the records a phone
>    holds, the notes that phone's person should see, each in **exactly the shape and with exactly the id the stored note has
>    today**, marked `local: true`.
>    - Own roster reminders and leaders' "who hasn't answered" (today's `Remind.toWrite`, `Remind.message`, `Remind.leaderNotices`,
>      `Remind.notice`) and own event reminders (`Events.reminder`).
>    - The Office notices, for Administrators and Pastors only: one for each Church Partner application that is waiting and each
>      request to join a Midweek Group that is waiting. The sentence is the app's own, built from the person's name in the reader's
>      language. Never a title or body anyone sent.
>    - Petty cash: for each entry and wallet on the phone, the notes `Petty.notices` would have sent **to this person**, decided
>      from how the entry stands now. A "waiting" note goes when it is dealt with. "Approved", "sent back" and "paid back" show for
>      14 days after the decision. "Wallet low" shows while it is low, once (no step number in its id).
> 2. **`js/store.js`:** one place where Messages, the menu's count and Home get their list: stored messages plus the worked-out
>    notes, a stored one winning when both have the same id. Read or not for a worked-out note is kept on the device through
>    `Store` (never `localStorage` directly), and cleared with the device's other kept data at sign-out, wipe, purge and the
>    shared-computer tick. A worked-out note cannot be deleted; "delete" hides it on that device.
> 3. **Writers.** Own reminders are no longer written (`remindTick` keeps `syncRemindCopy` and `syncRemindCopies`). Petty cash and
>    Office notices **are still written**, through `Live.quietWrite`, so a phone on an older copy still receives them, and so that
>    a refusal later is silent.
> 4. **Screens:** nothing should need to change. If Messages shows a worked-out note differently from the stored one it replaces,
>    fix the list in `Store`, not the screen. Check Messages, the count on the menu, Home's cards, Petty cash and Sent, at 390px.
> 5. **Documents:** `docs/POPIA.md` ("Roster reminders", "Petty cash", "Messages": these notes are worked out on the phone and no
>    longer kept in the database), the rows in `CLAUDE.md`'s map, the help pages that describe these notes.
>
> **Tests:** `tests/notes.test.js` (each kind; the same ids as `Remind`, `Events` and `Petty` make today; nothing for a person who
> may not see the record), and browser checks in `tests/app/messages.js`, `rostering.js` and `petty.js`: a worked-out note shows
> once beside a stored one with the same id; reading it survives a reload; sign-out clears it; the demo works. Count the writes for
> one person opening the app with two reminders due, before and after.
>
> Nothing a person should notice: raise the last version number, `node tools/stamp-files.js`, changelog. Run the full browser test.
> End the pull request's description with `Thread: one-shape-notes-2a` and `Architect read: not needed`. Merge when every check is
> green and the branch has the latest `main`. Save `claude/one-shape-notes-2a-status.md`, and tell the owner the version number
> that Usage → versions must show before step 2b.

### N2b: the prompt (the owner's answers filled in, 17 Dec 2026)

**Step N2b (one-shape-notes-2b): remove the rules for the notes phones now work out. Run at Claude Opus 5.5, effort medium.**

```
Thread: one-shape-notes-2b
Parent: one-shape-notes-design
Needs first: one-shape-notes-2a, teams-data
Not at the same time as: anything that edits firestore.rules
Branch: one-shape-notes-2b
Architect read before merge: yes
Rules queue: 7
```

> Say which model and effort you are running at. **Before you start, ask the owner:** does Usage → versions show any phone, open
> in the last 7 days, on a copy older than [N2a's version]? If yes, stop.
>
> In `match /messages` remove, and nothing else: `selfNote` and its branch in `mayRosterNote`; the four own-reminder codes from the
> kept-ids line (keep `remindoff`, and keep `rr` and `rl` in the pattern); the "remind" half of `eventNote` and of the `about`
> list; `to == [d.fromId] ||` in `okMessage`; the two labels `partnerApp` and `lifeAsk` in `mayWriteTo` and `okMessage`; and
> (the owner said yes to all seven petty cash notes) `pettyNote`, `pettyLowNote`, `pettyEntryNote`, `pettyRound`, `pettyAdminPerson`, `pettyToBoss`, their
> branch in `maySendTo`, and `petty` in the three lists. Add `petty` to the kept-ids pattern. In `js/`, remove the writers that
> N2a kept. Change the copy in `tests/fake-firebase.js` and every rules test that expected these notes to be accepted: each is now
> refused, and a test says so. The design measured this step at −954 tokens (about −5,127 bytes): 44,319 tokens (238,173)
> on `main` as it stood on 17 Dec. Teams (T2) will have merged since, so compare the change, not the total.
>
> Rule steps: every path at or below `main`'s. Open the pull request and do not merge. End its description with
> `Thread: one-shape-notes-2b` and `Architect read: needed`. Save `claude/one-shape-notes-2b-status.md`.

**N2br, the read (Fable 5.2, medium):** only removals; nothing else in the block changed (compare the tokens that remain with
`main`'s, in order); each removed kind is refused in the emulator; a stored note of each kind is still read by its reader; the
true size.

---

## 8. Part B: the Teams answers

In `teams-design.md`: section 13 (each answer, its cost, my advice, position clashes) and section 14 (the changes T2 to T7 need).
In one table:

| | Rule bytes | Reads | Advice |
|---|---|---|---|
| Q2: ask to form or join a team; the team's leader and the Administrator are told | about 480 | One more question at each start, only on the phones of people who lead a team | **As chosen**, built on section 2.4: a request the right phones read. Nothing added to Messages |
| Q8: "1st and 3rd Sunday" as well as "how often" | about 90 | None | **As chosen** |
| Q11: after a cancelled Sunday the rota carries on | None | None | **As chosen** |
| Position clashes | – | – | **Replaced** by conflicts, with a design of their own: `roster-conflicts-design.md` (170 to 260 bytes; steps T8a to T8e after the Teams screens) |
| Tapping names when asking for a new team (the owner, 17 Dec) | about 86 | None | As chosen |
| **Teams in all** | **about 3,400** (was 2,725) | | **After step N1.** Allowance 3,500 |

---

## 9. What the owner must decide

| # | Question | My recommendation | What it frees | The owner's answer (17 Dec 2026) |
|---|---|---|---|---|
| 1 | Start step N1 now? | **Yes.** Nothing changes for anyone | 3,020 | Started: pull request 597, waiting for its read |
| 2 | May a person's own reminders (serving, events) be worked out on their phone instead of stored? | **Yes.** They are already made by the person's own app. The only difference: reading one on your phone no longer marks it read on your tablet | 1,032 | **Yes** |
| 3 | May the two Office notices be worked out on Administrators' and Pastors' phones? | **Yes.** It also closes the free-text door | 226 | **Yes** |
| 4 | May petty cash notes be worked out on the reader's phone? | **Yes, all seven.** Gains: Pastors, who do not see petty cash, no longer see those titles under All messages; a "waiting" note goes away by itself when dealt with. Loss: once phone notifications are built, these will not make a phone buzz. Smaller version: only the notes to the spender and the low wallet | 3,869 (smaller: 1,360) | **Yes** (read as all seven; I said so and the owner did not correct it) |
| 5 | The order in section 6: Teams before the Library's lock? | **Yes**, or say "lock first" | – | **After Teams** |
| 6 | The Teams answers | In `teams-design.md` section 13: all three as chosen | – | Band B again when a team stands down; tap names when asking for a new team; conflicts as in `roster-conflicts-design.md` |

---

## 10. What I could not check

- **Nothing was compiled or run.** The Firestore emulator cannot be downloaded in this session, so the scratch rules were never
  loaded by Firebase, and I measured no steps. The token counts are exact; everything else about the scratch copies is by reading.
- **The true compiled size.** 245,865 is from the status documents. The Rules lab's figure for each step is the real test.
- **Which step figure is true of `main` today** for the ordinary reply: 820 or 937.
- **How many steps a helper call costs on each path.** "One to three" is from the 0.152.1 work.
- **Whether Messages shows a worked-out note without any change to a screen.** I read `js/messages.js` and the writers, not all of
  `js/mod-messages.js`.
- **What an older copy of the app shows when its own reminder is refused.** It saves through `put`, not the quiet write. I did not
  trace the error to the screen, which is why step 2b waits for Usage → versions.
- **Petty cash notes worked out from how an entry stands now**, instead of from the change. I checked that every reader already
  loads the entries and wallets (`js/store.js` 2558 to 2562). I did not build it.
- **GitHub's checks** on the pull request for these documents were read with the tools this session has; the browser tests do not
  run for a documents-only change.

## Sources

In the repo at `c66038b`: `CLAUDE.md`, `firestore.rules`, `tools/rules-size.mjs`, `tools/rule-steps.mjs`, `tools/rules-true-size.mjs`,
`tests/access.test.js`, `js/messages.js`, `js/store.js`, `js/petty.js`, `js/mod-petty.js`, `js/remind.js`, `js/roster.js`,
`docs/ROADMAP.md`, `docs/architecture/handover/rules-room-plan.md`, `docs/architecture/handover/teams-design.md`. Project documents:
`claude/teams-answers-17-dec-2026.md`, `teams-design-status.md`, `teams-build-prompts.md`, `find-midweek-group-55-read-fable.md`,
`roadmap-sort-11-dec-2026.md`, `push-notifications-plan-fable.md`, `later-attention-10-dec-2026.md`, `rules-ceiling-breakdown-fable.md`,
`WORK-BOARD.md`, `PROMPT-CARD.md`.
