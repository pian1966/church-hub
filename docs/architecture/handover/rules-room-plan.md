# Room in the security rules: the plan (the Architect, 12 Dec 2026)

Tier: **Architect, Claude Fable 5.2** (the session's effort setting is not visible from inside it). Read at `main` `6110beb`
(0.150.1, pull request 541 merged). **No rule and no code was changed by this plan.** Every figure below was measured on that
commit with `tools/rules-size.mjs` and small scripts of my own, or read from GitHub's logs; where a figure is a guess it says so.

**Every later design reads the tables in sections 5 and 6 of this document.** They replace the byte allowances in
`docs/PASTORAL-VISITS-PLAN.md` section 7.1 and in the roadmap ("Security rules: room to grow"), which counted the text of the file.
The text was never what Firebase refused.

## In short

- **The compiled size binds, and nothing else is close.** Today's rules are estimated at 247,749 bytes; the test stops at 250,000 and
  Firebase at 256,000. That leaves about **2,250 bytes** under the test: one small change.
- **The estimate rests on one real figure and can be replaced by the real one.** Firebase will hand back the compiled rules of what
  is live (a read-only request). Step 1 makes the publish robot print that size after every publish.
- **Writing repeated checks once is nearly used up.** I can find about 700 to 1,200 more tokens (3,800 to 6,400 bytes) that way outside
  the protected paths. That is enough for D3, the every-church chain, the Library lock and phone notifications. It is not enough
  for service planning as first budgeted.
- **A second database is not the way.** It needs the paid plan at every church, its rules cannot look up who is asking in the first
  database, and a write cannot span the two.
- **Service planning fits only if it is designed lean**: the song library kept on a few pages like the Library's catalogue, and
  the three parts sharing one small set of rules. New allowances, in compiled bytes: outline 6,000, songs 2,500, readers 2,000
  (they were 9,000, 12,000 and 5,000 bytes of text, which would have compiled to about 30,000 to 45,000).
- **D3 can be live well before 1 March 2027.** It needs step 1 first, and it may cost almost nothing (section 7).
- After service planning the rules will be full again. What happens then is a decision for the owner (section 8, question 5), not
  needed today.

## 1. The real limit

| Limit | Today | Allowed | Used | Binds? |
|---|---|---|---|---|
| **Compiled size, true** (first reading, 12 Dec 2026) | **247,075 bytes** (form V1; 5.359 for each token) | Firebase 256,000 | 96.5% | **Yes, first.** 8,925 bytes of real room |
| **Compiled size** (estimate) | 247,749 bytes (46,101 tokens) | test 250,000; Firebase 256,000 | 99.1% of the test, 96.8% of Firebase's | **Yes, first** |
| Rule steps, path A (an ordinary reply in Messages) | 820 | 1,000 (the tool fails at 900) | 82% | Second, and only for work inside `match /messages` |
| Rule steps, path B (a Council member's visit, note and Concern) | 743 | 1,000 | 74% | No |
| Rule steps, the other nine measured paths | 144 to 443 | 1,000 | under 45% | No |
| Functions on the database level | 92 | test 92 | at the test | A guard of ours, not Firebase's edge (125 published at 0.147.0) |
| Functions in one match block | 45 (`/messages`) | test 45 | at the test | The same |
| Text of the file | 215,854 bytes | test 243,000; Firebase 256 KB | 89% of the test | No. Each byte of text makes about 1.15 compiled, so the compiled limit is always reached first |

Steps are from GitHub's `checks` job on `6110beb` (run 48960647069): A 820, B 743, C 443, D 347, E 144, G 150, H 168, I 443, J 443,
F 383, K 437. They are the same as at 0.149.3.

**Firebase's two figures are one figure.** Its documents say the compiled rules may not pass 250 KB; the live service said "smaller
than 256000 bytes". 250 x 1,024 = 256,000.

### How far off is the estimate?

The estimate is 5.374 bytes for each token, from the one refusal (48,450 tokens, 260,373 bytes). What is known for certain:

- Today's rules (46,101 tokens) **are under 256,000**: run 48960647011 released them on 12 Dec 2026 at 09:59 UTC.
- The helpers of 0.149.3 saved **at least 4,374 real bytes** for 2,356 tokens. So writing a repeated check once does make the compiled
  rules smaller; it is not undone by the compiler.

**The first true reading (12 Dec 2026, after pull request 545; publish run 48983978622):** form V1 is **247,075 bytes** for the
46,101 tokens live (ruleset `606edf73-0b69-4fda-8214-2bb11859e999`, released 14:13 UTC). The estimate, 247,749, is 674 bytes
(0.27%) too high: inside 1%, so the 5.374 bytes for each token stays (the true figure is 5.359). Form V2 does not exist for these
rules (Firebase answered 404, not found), so there is no second form and no sum: **the limit counts V1.**

What was not known when this plan was written: the true figure for any version that published. Reasons the estimate can be wrong:

- 43% of the tokens are brackets, commas, dots and semicolons (19,837 of 46,101). A compiled rule is a tree, which most likely stores
  none of them as such.
- The 3,348 pieces of quoted text hold 18,905 characters and probably cost by their length, not one token each.
- "Compiled executables" is plural. Firebase keeps two compiled forms of every release (section 2) and I do not know yet whether the
  limit counts one, the larger, or both together.

The refused file and today's file are alike in make-up, so I expect the true figure for today's rules to be within about 3% of the
estimate: **between 240,000 and 255,000.** So the real room under Firebase's limit is somewhere between 1,000 and 16,000 bytes.
That is too wide to plan on, which is why step 1 measures it.

## 2. A safe way to learn the real size

**Found: Firebase will hand back the compiled rules of a release.** The Rules service has a read-only request,
`GET https://firebaserules.googleapis.com/v1/projects/<project>/releases/cloud.firestore:getExecutable`, which returns the compiled
rules of what is live now, in either of two forms (`executableVersion=FIREBASE_RULES_EXECUTABLE_V1`, "custom AST for use with Java
clients", or `..._V2`, "CEL-based executable for use with C++ clients"). The length of what comes back is the true compiled size.

- **It changes nothing.** It creates no ruleset and no release. It asks only for a read-only permission, which the publish robot's
  role (Firebase Rules Admin) should already include.
- **It is not an experiment on the live project.** It reads back what the robot has just published. Nothing is tried there.
- **Not run by me**: this session has no key, rightly. Step 1 builds it; its first run is the test. If Firebase refuses the request
  (a missing permission), nothing is lost and step 3 gives the same figure another way.
- **What it cannot settle alone:** which of the two forms, or their sum, Firebase counts against 256,000. The first reading will
  very likely show it (one of them should sit near 247,700). A refusal in the lab (step 3) proves it.
- **Settled by the first reading (12 Dec 2026):** V1 is 247,075 bytes, beside the estimate of 247,749. V2 was not found (404), so
  V1 is the form Firebase counts. A refusal in the lab (step 3) will still prove the edge itself.

**For measuring before a merge: a lab project.** A second, empty Firebase project that holds no church data
(section 4, option E). A pull request's rules are released there for real. If Firebase accepts them, the true size is read back; if it
refuses, its own message gives the "actual" figure. The live project is never touched before the merge.

## 3. Where the size is

Tokens with comments taken out, as `tools/rules-size.mjs` counts them. Bytes are the estimate.

| Part | Tokens | Bytes | Share | Match blocks | Database-level functions |
|---|---|---|---|---|---|
| Rosters (incl. offers, days away, decline notes) | 6,757 | 36,312 | 14.7% | 15 | 13 |
| Pastoral care and visits (between its markers) | 6,674 | 35,866 | 14.5% | 15 | 6 |
| Messages (`match /messages`) | 6,463 | 34,733 | 14.0% | 1 | 0 |
| Petty cash | 5,291 | 28,434 | 11.5% | 5 | 6 |
| Library: books, loans, catalogue, reviews and scores | 3,952 | 21,238 | 8.6% | 9 | 1 |
| Roster reminders (`remindPrefs`, `remindTo`, `turnReminders`, `smsUse`) | 2,847 | 15,300 | 6.2% | 4 | 0 |
| Small parts: leave, Elvanto, translations, leadership, usage, "only what changed", POPIA registers | 1,973 | 10,603 | 4.3% | 18 | 4 |
| People | 1,732 | 9,308 | 3.8% | 19 | 0 |
| Archive | 1,497 | 8,045 | 3.2% | 4 | 7 |
| Who is asking, and the shared checks | 1,472 | 7,911 | 3.2% | 0 | 42 |
| Community board and Marketplace | 1,418 | 7,620 | 3.1% | 3 | 9 |
| Access list, sign-in codes and PINs | 1,401 | 7,529 | 3.0% | 3 | 0 |
| Events | 1,344 | 7,223 | 2.9% | 2 | 4 |
| Settings and brochures | 1,291 | 6,938 | 2.8% | 2 | 0 |
| Care Groups and Midweek Groups | 1,053 | 5,659 | 2.3% | 2 | 0 |
| Version history | 514 | 2,762 | 1.1% | 1 | 0 |
| Message groups | 401 | 2,155 | 0.9% | 3 | 0 |
| **All** | **46,101** | **247,749** | | **106** | **92** |

(The parts add up to 46,080; the other 21 tokens are the first and last lines of the file.)

Petty cash is 11.5%, not the 8% first thought: `match /pettyEntries` alone is 3,474 tokens (7.5%).

**Inside Messages.** 45 functions hold 5,990 of its 6,463 tokens. The largest are the checks of notes that the app or a robot writes for
another part: `okMessage` 524, `pcNote` 464, `mayRosterNote` 381, `robotNote` 364, `pettyEntryNote` 349, `mayWriteTo` 334, `libNote` 300,
`leaderNote` 294, `offNote` 184, `swapNote` 183. **Every part that sends a message has added 300 to 450 tokens here** (1,600 to
2,400 bytes), and push notifications and the service outline will each add another unless notes get one shared shape (step 5).

**Checks still written out many times.** After 0.149.3 the word-for-word repeats are nearly gone. A search for every repeated whole
expression of 7 to 40 tokens, three times or more, found:

| Where | Tokens that could go | The largest |
|---|---|---|
| The open parts (everything outside Messages, "who is asking", Pastoral care, `/settings`, `/remindTo` and `/turnReminders`: about 28,800 tokens) | about 1,290 at the very most; 700 to 1,200 in practice | The address of a record, `/databases/$(database)/documents/...`, written 52 times; repeats inside `/pettyEntries`, `/serveSwaps`, `/libraryStats` and `/eventSignups` |
| Pastoral care | about 250 | The same address, 14 times; `signedIn() && pcTeam(pcWho())` 7 times |
| Messages | about 220 | The same address, 19 times; `m.to.size() == 1` 7 times |

**Rules for things no longer used: almost none.** Every one of the 106 match blocks in the rules is for a collection used by `js/`, a robot or the
office, except `careSent` (19 tokens, waiting for the care robot) and `subscription` (17 tokens, closed until built). The comments
name no rule kept only for an old version. Nothing worth a step.

**Four database-level functions are used once, by one other database-level function**: `inBody`, `seniorId`, `posterChanges` and
`othersChange`. Each can be written into its one caller. That frees four of the 92 places and makes no path dearer.

## 4. The ways to make room, compared

Bytes are the estimate. "Reads" is the cost on the free plan (50,000 a day): none of A to F adds a read.

| | Way | Frees | Risk | How it is proved to decide as before | Rule steps | Who |
|---|---|---|---|---|---|---|
| A | **Repeated checks written once, in the open parts**; single-use database-level helpers written into their caller | 3,800 to 6,400 | Low | `tools/rules-size.mjs --check`: both files, with the helpers put back, are the same tokens (as 0.149.3). The Architect repeats it with separate code and checks grouping, single-value arguments and hidden names | Protected paths: none. Open parts: one to three steps for each call; two new watched paths (a petty cash spend, a board notice) show it | Opus, then the Architect's read |
| B | **One shared shape for the notes in Messages** (and the like in petty cash entries) | 5,000 to 10,000, and it stops Messages growing with every new part | Medium to high: inside Messages, not word for word | Not by tokens. A **side-by-side test**: the old and the new rules run on the emulator against one long list of requests (every existing rules test, plus made-up variants of each note), and every answer must be the same. Design by the Architect first | Path A must stay at 820. Every note path is measured before and after | Architect (design), Opus, Architect's read |
| C | **A deeper tidy of Pastoral care with shared helpers** | about 1,300 | Low for size, but it spends steps on paths B to K | `--check` | Each call adds steps to measured paths. B is at 743 | **Not recommended.** Too little for what it touches |
| D | **Removing rules for things no longer used** | under 200 | Low | Tests | None | Not worth a step |
| E | **A lab project and a true measure** | Nothing by itself. It turns the 6,000 bytes kept between the test and Firebase's limit into known room, and shows before a merge what on 11 Dec 2026 took six refused publishes to learn | Low. An empty project with no church data | – | None | The owner (about 20 minutes of clicks, once), then Sonnet |
| F | **New parts designed lean** (section 6): lists that are not personal kept on a few pages under one small rule, as `libraryCatalogue` is (124 tokens for the whole catalogue); parts that belong together sharing one set of rules; a new note through the shared shape of B | Saves 20,000 to 30,000 that would otherwise be asked for | Low. It is a rule for designs, not a change | Each design's own tests | Each design states its closest path | The Architect, in each design |
| G | **Simpler rules where little is at stake**: for example the Library's star scores, where the rules today prove that every score moves only with its review (`bookReviews` and `libraryStats` are 2,293 tokens, 12,300 bytes) | 5,000 to 7,000 for the scores | **It changes what the rules refuse.** A changed app could spoil the star averages; no private information is involved | Tests of the new, smaller promise | Fewer | **The owner decides** (section 8). Opus, then the Architect |
| H | **A second Firestore database with its own rules** | A fresh 256,000 for whatever moves | High | – | – | **Not recommended** (below) |
| I | Moving the long comments out of the file (roadmap) | **0** compiled bytes | – | – | – | **Drop it from the roadmap.** Comments are not compiled; the text test is not close |

### H: a second database, checked

- **The free plan does not allow it.** Firebase: to create another database "you must upgrade your project's billing plan". Only the
  first database gets the free allowance; every read and write on a second one is charged. At a church's size that is cents a month,
  but it needs a bank card on each church's Google account, and on the paid plan nothing stops at 50,000 reads: a fault like
  November's would be billed. The owner chose on 11 Dec 2026 to stay on the free plan (push notifications, question 2).
- **Its rules cannot see who is asking.** Each database has its own rules, and I found nothing in Firebase's documents that lets one
  database's rules look up a record in another. "Who is asking" is `roles/{email}` in the first database. A second database would
  need its own copy of the access list, kept in step by an Administrator's app. A copy that falls behind is a hole: someone removed
  from the list keeps their access there.
- **One save cannot cover both.** A write that touches both databases is two writes. One can succeed and the other fail.
- **The app.** `js/store.js` opens one database (`fb.firestore()`, the "compat" style) with one offline copy. A second database
  means a second connection, a second offline copy, and `plan()` and offline saving done twice. I have not checked whether the
  compat style can name a second database at all; the data layer may first have to move to Firebase's newer style.
- **The publish workflow** could cope: `firebase.json` takes a list of databases, each with its own rules file, and the robot's key
  is enough. That is the easy part.
- **Every church** setting up its own copy would get a paid plan, a bank card, a budget alert and a second database to create.
  That is against "every church, however big or small".

Also looked at and set aside: a second Firebase project for each church (a second sign-in for every person); Firebase's other
database, which has rules of its own and is free, but again cannot see the access list and saves offline differently; roles carried
in the sign-in itself (it needs a key that can do far more than the robots can today, and it saves steps, not size).

## 5. What is coming, and what each may cost

Compiled bytes (estimate). "Allowance" is the most the change may add; a design that needs more comes back to the Architect.

| Change | Likely cost | Allowance | Notes |
|---|---|---|---|
| **D3: the Seriously ill list's own small record** | 0 to 1,300 | **1,300** | Section 7. It takes a branch out of `care` as well as adding a block |
| Every church: task 012 rules versions | 150 to 250 | **300** | Write the number inside `match /rulesAtLeast`, not as `rulesVersion()` on the database level: no place is spare there |
| Every church: task 011 the public card | 250 to 400 | **400** | Use `onlyKeys` |
| Tasks 013 and 061 | 0 | 0 | No rules |
| Push notifications (`pushTo`, `pushQueue`, the `push` list, `ro_push`) | 2,000 to 3,200 | **3,000** | Its plan said 2,500 bytes of text. `ro_push` is inside Messages: `offNote` only, path A untouched |
| Pastoral care reminders by email (visits steps 7 and 8) | 300 to 1,000 | **800** | |
| The Library's final lock | 100 to 500 | **500** | |
| Small Opus jobs: the step-limit fix and "a PIN sign-in is for one person" (both in Messages), one Church secretary setting, names left on old loans, the reply to a child's Library message | -400 to +1,100 together | **1,100** together | The step-limit fix should make Messages smaller |
| `_at` required on the 19 lists (G4) | -300 to +100 | **0** | It removes a choice from each list |
| App Check for the database | 0 | 0 | A switch in Firebase, not a rule |
| **Service outline** | 10,000 to 15,500 as first budgeted (9,000 of text); 5,000 to 7,000 lean | **6,000** | Section 6 |
| **Song library** | 14,000 to 21,000 as first budgeted (12,000 of text); 1,500 to 3,000 lean | **2,500** | Section 6 |
| **Bible readers** | 6,000 to 8,500 as first budgeted (5,000 of text); 1,000 to 2,000 lean | **2,000** | Section 6 |
| Kept back for fixes found by reads | – | **3,000** | Never planned against |
| **Through service planning** | | **20,900** | |
| Later, no allowance yet: Finances, the membership journey, sending to groups, Life groups steps 2 to 5, the rest of Events, offline saving stage 2, rostering phases 2 and 3 | 3,000 to 10,000 each if written as parts have been so far | – | Each design asks the Architect for its figure |

**Where 20,900 comes from:**

| | Bytes |
|---|---|
| Free under the test today | 2,250 |
| Step 1 (way A) | 3,800 to 6,400 |
| Step 5 (way B) | 5,000 to 10,000 |
| **Together** | **11,050 to 18,650** |
| **Short by** | **2,250 to 9,850** |

The gap closes in one of three ways, and it does not have to be chosen until step 5's real saving is known: the true measure shows
more room than the estimate; way G (the owner's decision); or a part of service planning waits.

**Rules for every design from now on.** A design states: (1) its compiled bytes, measured with `node tools/rules-size.mjs` before
and after, against its allowance here; (2) no new function on the database level; (3) its closest path in steps; (4) its reads on
first opening. A part whose records are not personal information keeps them on a few pages under one small rule. A part that sends
a message uses the shared note shape once step 5 is built.

## 6. The allowance for each part, in compiled bytes

Existing parts are held at what they measure today (section 3); a change to one is paid for from the table in section 5. The lines
that differ from "as measured":

| Part | Today | Allowance | Why |
|---|---|---|---|
| **Pastoral care and visits** (between its markers) | 35,866 | **37,200** | Room for D3. This replaces decision D5's 24,700 bytes of text, which counted the wrong thing |
| Messages | 34,733 | **34,800 until step 5; then what step 5 leaves plus 1,500** | Nothing more goes into `match /messages` without the Architect |
| Roster reminders and push together | 15,300 | **18,300** | Push |
| Every-church records (`rulesAtLeast`, `public`) | 0 | **700** | Tasks 012 and 011 |
| Library | 21,238 | **21,750** | The final lock |
| Service outline | 0 | **6,000** | One collection for a service's outline; the green light and who sees which part decided by the same look-ups the roster already makes; its one message through the shared note shape |
| Song library | 0 | **2,500** | Songs are not personal information. Keep the catalogue on a few pages (as `libraryCatalogue`): signed-in people read, music keepers write, one small rule. The files stay on Google Drive, as decided |
| Bible readers | 0 | **2,000** | A reader's passage is part of their scheduled position; add fields to what exists, not a new collection |

`tests/access.test.js` keeps the whole at 250,000. Step 1 adds a report of the size of each part, so a design can see its own figure.

## 7. The recommendation, in order

Each step is one job on `firestore.rules`, proved and read as 0.149.3 was. Step 6 of Pastoral care (screens, part 2) is not affected.

| Step | Who | What | Frees | Proof and test |
|---|---|---|---|---|
| **1. The true size, and room for D3** (`rules-room-1`) | Opus, high; the Architect reads part B | **Part A, no rule changed:** the publish robot prints the true compiled size after each publish; a "Rules size" run reads it on demand; `rules-size.mjs` reports each part; two more watched paths (a petty cash spend, a Community board notice). **Part B:** way A | 3,800 to 6,400 (aim 5,000) | A: its first run, and a log with nothing secret. B: `--check`; paths A to K exactly as on main; the publish after the merge prints the true size before and after |
| **2. D3** | Opus, high; the Architect reads it; Sonnet for the screens | The small record, and the whole entry closed to the secretary and to other groups' leaders | -1,300 at most | Rules tests for who reads what; paths B to K |
| **3. The lab** | The owner (20 minutes), then Sonnet, medium | An empty Firebase project and a check on every pull request that changes the rules: released there for real, true size printed | 0 | Its first run must refuse a file padded past the limit and print Firebase's "actual" |
| **4. What is waiting in the queue**, each within its allowance | Opus; the Architect reads each | The Library's final lock (from about 16 Dec), tasks 012 and 011, push notifications step 1, the care reminders by email | -5,000 together | As each plan says |
| **5. One shape for notes** | The Architect designs; Opus, high; the Architect reads | Way B, in Messages first, then petty cash entries | 5,000 to 10,000 | The side-by-side test; path A at 820 |
| **6. Service planning, lean** | The Architect designs each part to its allowance | Outline, songs, readers | -10,500 | Each design |

**After step 1** the room under the test is about 6,000 to 8,650 bytes. D3, the lock, the two every-church tasks, push and the
care reminders are allowed 6,300 together. So step 4 fits if step 1 reaches its aim, and step 5 must come before service planning.

**Step 3 can be done at any time.** It is not in D3's way. I recommend it before step 4, because step 4 is four rules changes in a row.

### D3 before 1 March 2027

Yes. What has to happen, in order:

1. Step 1, this week. Part A needs the owner's yes to question 1.
2. D3's own short design by the Architect (half a session). The shape I expect: a record for each person on the list, written **in
   the same save** as the entry by whoever may change the entry, and checked against the entry (`getAfter`) so it can only say what
   the entry says: name, where they are, since when, and the date of the last visit. The secretary and every Care Group leader read
   that record. The `forList` branch then comes **out** of the read rule of `care`. Lines go as well as come, so the net cost may
   be near nothing. Whether the dates of visits to people on the list can move to the small record too (so that `visits` loses its
   own `ill` branch) is for that design to settle.
3. Opus builds it; the Architect reads it; Sonnet changes the Seriously ill list's screen to read the small record.
4. The rules publish themselves. Pastoral care is not switched on at the church yet, so no phone is left behind with an old app.

Aim: built and read by mid-January, live by 31 January 2027. A month to spare.

### The guards in `tests/access.test.js`

| Guard | Change | When |
|---|---|---|
| Compiled size, 250,000 by the estimate | **Stays.** If the first true reading differs from the estimate by more than 1%, the bytes for each token in `tools/rules-size.mjs` and in the test are set from the true reading, so the estimate tracks Firebase's own figure. The 250,000 stays | Step 1, part B |
| 92 functions on the database level | **Stays at 92, and is not raised.** Step 1 folds four single-use helpers into their callers and may add up to three shared ones: 91 or fewer afterwards. It may be raised only after a real release in the lab shows the higher number compiles | – |
| 45 functions in one match block | Stays | – |
| 243,000 bytes of text | Stays as it is. Nothing is planned against it any more | – |
| Pastoral care's section, reported in bytes of text | The report becomes compiled bytes for each part | Step 1, part A |
| Rule steps | Two more watched paths, L and M | Step 1, part A |
| A real release in the lab | A new required check for pull requests that change `firestore.rules` | Step 3 |

### Roadmap lines to change (for the builder of step 1, not this pull request)

- "The rules are at Firebase's ceiling": point to this plan; list steps 1 to 6.
- "Security rules: room to grow": replace with one line pointing to sections 5 and 6 here. Drop "move the long comments out".
- "The Seriously ill list's own small record": the allowance is 1,300 compiled bytes; no decision about text bytes is needed.
- `docs/PASTORAL-VISITS-PLAN.md` section 7.1 and decision D5: add one line that the allowances are now in this plan.

## 8. The owner's decisions

1. **May the publish robot read back the size of the rules it has just published?** It reads; it changes nothing; only two numbers
   are printed in the public log. *Recommended: yes.* Without it, step 1 part A waits for the lab.
2. **A lab project**: an empty Firebase project under the Church & Trellis Google account, about 20 minutes of clicks with a guide,
   as for the rules robot. No church data ever goes into it. *Recommended: yes, before step 4.*
3. **Pastoral care's allowance.** Decision D5 allowed 24,700 bytes of text, and the roadmap says D3 needs that raised. *Recommended:
   replace it with 37,200 compiled bytes for the Pastoral care section (35,866 today, plus 1,300 for D3).* Nothing else changes.
4. **A second database.** *Recommended: no*, for the reasons in section 4.
5. **Not needed today: what gives when the rules are full again.** After service planning there is no room for Finances, the
   membership journey or sending to groups as parts have been written so far. The choices will be: simpler rules where little is at
   stake (way G, which changes what the rules refuse); the paid plan and a second database; or fewer parts. *My leaning: way G
   first, one part at a time, each with its own yes from the owner.* Decide after step 5, when the real figures are known.
6. **The song library on a few pages.** It means songs are added and changed by the music keepers the church names, not by every
   musician. *Recommended: yes*; it is also far fewer reads. The service outline design will ask this again with its other questions.

## Sources for the outside facts

- Firebase's limits (256 KB of text; 250 KB compiled; 1,000 expressions; 10 and 20 look-ups): https://firebase.google.com/docs/firestore/quotas
- Only one free database for each project; more databases need the paid plan: https://firebase.google.com/docs/firestore/pricing and https://cloud.google.com/firestore/pricing
- Each database has its own rules: https://firebase.google.com/docs/firestore/manage-databases
- Reading back a release's compiled rules, and its two forms: https://firebase.google.com/docs/reference/rules/rest/v1/projects.releases/getExecutable

**Not checked by running it** (this session has no Firebase key): the read-back request against a real project; whether the limit
counts one compiled form or both; whether the app's "compat" style can open a named database.
