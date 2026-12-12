# D3: the Seriously ill list's own small record – the design (the Architect, 12 Dec 2026)

Tier: **Architect, Claude Fable 5.2** (the effort setting this session shows looks lower than "high"; every figure below is measured
by a tool or marked as an estimate). Read at `main` `0e12649` (0.152.1, pull request 548). **A design only: no code, rule or test was
changed.** Rules room step 2a (`rules-room-2-design`); the plan is `rules-room-plan.md` (sections 5 to 7).

**The owner answered the three questions on 12 Dec 2026 (section 11), and this document now follows his answers:** the secretary and
Care Group leaders keep the visits as today, the list shows the care level with Urgent first, and a reminder about people who have
died or left comes as a later step.

**Not proved here:** this session could not download Firebase's emulator (the network refused it), so the rule sketch in section 10
has been counted but never compiled or run. Opus's first job is to prove it (section 10, "Prove first").

## In short

- Each person on the Seriously ill list gets one small record, `careIll/{person}`: **name, care level (Urgent or Seriously ill),
  where they are, since when, the date of the last visit**. Nothing else can be put in it.
- It is written, changed and removed **only in the same save as the care entry**. The entry's own rule compares the record with the
  entry word for word, so the record can never say anything the entry does not, and can never outlive the person's place on the list.
- The secretary and every Care Group leader read the small records. **The entry is closed to them** (a leader keeps their own
  group's people, as today). **The visits stay open to them as today** (the owner's answer to question 1).
- Cost: **+229 tokens, about +1,231 compiled bytes** of the 1,300 allowed. No new function on the database level. No new watched path.
- The owner's three answers are in section 11. The prompts follow them.

## 1. The record

| | |
|---|---|
| Collection and id | `careIll/{pid}`: the person's id, the same id as their entry `care/{pid}`. One at most for each person |
| `name` | the entry's `card.name` (the name the coordinator's or a pastor's app copied from People) |
| `level` | the entry's care level: 1 (Urgent) or 2 (Seriously ill). The owner's answer to question 2 |
| `where` | the entry's `where`: `home`, `hospital`, `carehome` or `other` |
| `place` | the entry's `place`: the id of a saved place (`visitPlaces`), or empty. The screen looks the place's name up; saved places are not personal information |
| `since` | the entry's `since` (a date) |
| `last` | the entry's `last`: the date of the last visit, or empty (section 4) |

Exactly these six: five texts and the care level, a number. No `_at`, no `updatedAt`: the list is a handful of records and is always loaded whole.

**It must never hold:** the reason (`why`), the ward, the address, phone or household, the next of kin,
consent details, the prayer wording, the caring group or the visitors, the operation, discharge or bereavement dates, whether it is
kept for safeguarding, the log, anything from a note or a need, who visited, or what kind of visit it was. The rule compares the whole
record with a fixed list of six values, so a seventh field is refused whatever it is called.

**The care level** (decided by the owner, 12 Dec 2026): the list puts Urgent first, as today, and each row now says "Urgent" or
"Seriously ill". The secretary and leaders already see the care level today on the person's Care panel.

**Why the place and not the ward:** "in hospital, at Hilltop Clinic" is what the church office is asked; the ward is for whoever
visits, and they read the entry. The screen never showed the ward.

## 2. Who writes it, and when

**Whoever may change the entry, in the same save, and nobody at any other time.** `Store` adds one operation for the small record to
every write of an entry (as it adds the timetable, `careDue`, today): "set" when the entry is on the list after the save, "delete"
when it is not.

How the rules hold it there:

- **The entry's rule checks the record** (`okI`, inside `match /care/{pid}`, called from `okE` and from the "keep for safeguarding"
  line): after the save, if the entry has `forList` true, the record must exist and equal exactly the six values taken from the
  entry; if `forList` is false, the record must not exist. `forList` itself stays as it is: open, consent recorded, care level 1 or 2.
- **The record's rule checks only that the entry is being saved in this same write**: the entry after the write carries `_at` equal to
  the server's time of this request, or the entry is being deleted in this write. So the record cannot be written or removed alone,
  by anyone, a pastor included; and who may write is decided once, by the entry's own rule.
- `Store` therefore stamps `_at` (the server's time) on every write of an entry. `_at` is already an allowed field of an entry.

| What happens | What the small record does | Held by |
|---|---|---|
| Added at care level 1 or 2 with consent; consent recorded later (often by the named visitor); care level 3 or 4 changed to 1 or 2 | created in that save | `okI` |
| Name, place or "since" changed; care level 1 to 2 or 2 to 1; a visit moves `last` (write 2 of a visit) | changed in that save | `okI` |
| Care level changed to 3, 4 or "other"; consent withdrawn | deleted in that save | `okI` |
| Care ends for any reason (recovered, moved, **died**, asked not to be listed, other) | deleted in that save: closing sets `forList` false | `okI` |
| Reopened | created again if the new care level is 1 or 2 and consent stands | `okI` |
| Kept for safeguarding switched on or off | unchanged; the rule still checks it is right | `okI` on that line |
| A deletion request (an Administrator, without reading) | deleted in the same write as the entry | the entry's delete rule refuses to leave a record behind |
| The clean-up after 60 months (or 30 days after a "no") | nothing to do: the entry was closed, so the record went then | the same line |

**Someone who has died or left the church** comes off the list when a pastor or the coordinator closes their care. Nothing closes
an entry by itself today: an Administrator who records a death cannot see the care list. That is how the entry works now and D3 does
not change it. The owner chose a reminder to the team as a later step (question 3; on the roadmap).

## 3. Who reads it

- **The church secretary** (`settings.secretaryIds`) and **every Care Group leader** (`settings/careLeads`), as today.
- **The pastors, the coordinator and the deputy.** They do not need it on screen (they have the entries), but their app keeps the
  list right (section 6).
- Nobody else. A named visitor who leads no Care Group does not see the list today and will not.

`js/access.js` does not change: `visits.ill` already names exactly these people.

**What comes out of the rules** (line numbers at `0e12649`):

- `care`, the read rule `rd`, lines 2444 and 2445: the whole last branch goes, from `|| (e.forList == true` to the end of line 2445.
  `rd` becomes `return pcTeam(w) || pcNamed(w, e) || pcLeads(w, e.forGroup);`.
- **Nothing comes out of `visits`.** Its read rule keeps the `ill` branch (the owner's answer to question 1).

In the app: `plan()` stops asking for `care` where `forList` is true and asks for the whole of `careIll` instead (the secretary and
leaders); `careOpen` keeps its `ill` list of visits but asks for it when the person has a small record (it can no longer look at the
entry's `forList`); `Visits.canSeeEntry` loses its list branch and `Visits.canSeeVisit` keeps its own; the copy in
`tests/fake-firebase.js` the same.

## 4. The dates of visits

**Decided by the owner, 12 Dec 2026: the visits stay as today.** The secretary and every Care Group leader keep reading the visits
made to someone while that person was on the list (the `ill` branch of `visits`' read rule): the date, the kind of visit, where, who
went, whether a second adult was there, and the reason if a visit was marked as a mistake. Never a note, never a need. That is what
decisions 7 and 10 of 11 Dec 2026 gave them. (The Architect had recommended the last date only; the owner chose to keep it.)

**The small record still carries `last`**, the date of the last visit, because the list shows it on every row and the entry it came
from is now closed to them. Reading every visit to draw one date on a row would cost a read for each visit.

So after D3 they reach the visits the way they do today: on the person's page, the Care panel, **Show their visits**. The panel can
no longer take its first line from the entry; it takes the care level and the place from the small record (Sonnet's step).

The field `ill` on a visit stays, written and checked as today (`okV`, `okNew`), and goes on deciding who reads the visit. A visit
recorded by someone who may not change the entry (staff who are not named, a Council member) does not move the entry's `last` today,
so it does not move the record's either. The two always agree.

## 5. Offline

**The small record never waits offline, because the entry never does.** Only write 1 of a visit waits (`Offline.WAIT.visits`).
Changing an entry needs a connection today, and so does write 2 of a visit, which `Store` works out when the phone is back. Nothing is
added to `Offline.WAIT`, and there is no box-by-box clash to ask anyone about.

**The one new way a save can be refused:** `Store` builds the record from the entry as the phone holds it. If someone else changed
the name, place, "since" or `last` a moment earlier and this phone has not heard yet, the record will not match and the rules refuse
the whole save, rather than accept a record that disagrees with its entry. `Store` then fetches that one entry fresh and tries **once**
more. If that is refused too: `careSave` and `careClose` tell the person as any refusal does; write 2 of a visit stays quiet, as today.

## 6. Entries already on the list

Pastoral care is not switched on at the church, so there are none to move. For any that exist (a test church, a later upgrade):

- **Once a session, a pastor's or the coordinator's app** reads the small list (a handful of reads) and compares it with the open
  entries it already holds. Where an entry on the list has no record, or a different one, it saves the entry again (nothing changed
  but `_at`) with the right record. It sits beside `careLeadsSync` in `careTick`, and also heals anything that ever drifts.
- Until that has run, any change to such an entry carries the record anyway.
- **Demo data:** `js/sample.js` gets its `careIll` records from the same pure function the app uses (`Visits.illRecord`), so they
  cannot disagree. Its entry `p24` says care level 4 with `forList: true`; that is put right (false). Saved demo copies refresh by
  themselves when the sample data changes.

## 7. The cost

Measured with `node tools/rules-size.mjs` on `main` and on the sketch in section 10.

| | Tokens | Estimated compiled bytes |
|---|---|---|
| Added: `ill()` and `okI` in `care` (six values) | 125 | 672 |
| Added: three calls (`okE`, the safeguarding line, the delete line) | 25 | 134 |
| Added: the block `careIll` | 146 | 785 |
| Removed: the list branch of `care`'s read rule | -67 | -360 |
| **Net** | **+229** | **about +1,231** (allowance 1,300; 69 spare) |

- Whole file: 45,178 tokens to 45,407; estimate 242,789 to 244,020 (the test stops at 250,000). True size expected: about 243,500 of
  256,000 (242,282 today; step 1b measured 5.19 true bytes a token).
- Pastoral care's section: 35,866 to 37,097 (allowance 37,200; 103 spare).
- **It is a close fit.** The owner's two answers cost 73 tokens (the `ill` branch of `visits` stays: 67; the care level: 6). If the
  second form of proof 1 is needed (section 10) the total is 240 tokens, about 1,290 bytes: still inside. **A way to win back 10
  tokens if needed:** write `d.where` and `d.since` in `okI` in place of `d.get('where', '')` and `d.get('since', '')`; `Store`
  always writes both, and the test entries must then carry `since`.
- **Functions on the database level: none added** (86 stays 86). In blocks: `care` gains `ill` and `okI`; `careIll` has `c` and `rd`.
  The fullest block stays Messages at 45.
- One more match block (110 `match` lines become 111).
- **Reads:** the secretary and leaders read the small records in place of the entries: the same number, each smaller. The team's
  once-a-session check: one read for each person on the list.

**Rule steps** (estimates: nothing could be run here; the pull request's `checks` job gives the real figures).

| Path | Today | Expected | Why |
|---|---|---|---|
| A, B, E, F, G, H, I, J, K, L, M | 820, 743, 144, 383, 150, 168, 443, 443, 437, 611, 617 | **unchanged** | None passes through a changed line. B, I and J create a visit: `okNew` is not touched |
| C: write 2 by a named visitor | 443 | **about 500** | The seeded person is on the list, so the write becomes three records: the entry, its timetable and the small record with the new `last` |
| D: the coordinator changes an entry | 347 | **about 375** | Care level 2 to 3: the write gains the record's removal |

- **No new watched path.** C and D already seed a person on the list (care level 2, consent recorded), so they measure the dearest
  form. Their runs gain the record's operation and `_at` on the entry, and their descriptions say so. Their anchor line does not change.
- **Limits for the builder:** C at or under 560, D at or under 460. Above either, stop.
- Look-ups: C goes from 4 different records to 5 (of 20 for a write of several; 10 for one record).

## 8. The tests

In `tests/rules-visits.mjs`, which runs against the real rules and against the copy:

1. **Who reads.** The secretary and another group's leader list `careIll` whole and get one record. Both are refused the entry (a
   get, and the list `forList == true`). Both still read a visit made while the person was on the list (a get, and the list
   `ill == true` with the person), and are refused its note.
2. The caring group's own leader still reads the entry and its visits, and reads the small list too.
3. A named visitor who leads no group reads their person's entry and is refused `careIll`.
4. Refused `careIll`: a member, an attendee, a communion assistant, a Council member, an Administrator with no care job, a Roster
   coordinator, someone not signed in.
5. **The record says only what the entry says.** In one write with the entry, each of these is refused: a different `name`, `level`,
   `where`, `place`, `since` or `last`; a seventh field (`ward`, `why`); a missing field.
6. **Never alone.** Creating, changing or deleting a record without its entry in the same write is refused for a pastor, the
   coordinator, the secretary, a leader and a member.
7. **Never left behind, never missing.** Refused: changing the place on a listed entry without the record; care level 2 to 3 without
   removing it; closing without removing it; consent recorded at care level 2 by the named visitor without creating it (allowed with
   it); a "keep for safeguarding" change beside a wrong record; an Administrator's deletion of a listed entry that leaves the record.
8. **Nothing to learn from a refusal.** A member's delete of `careIll/<id>` is refused the same way when that person has an open
   entry, a closed entry and no entry.
9. `tests/visits.test.js`: `Visits.illRecord` gives exactly six fields for a listed entry and nothing otherwise; `canSeeEntry` is
   false for the secretary and another group's leader and `canSeeVisit` is still true for a visit marked `ill`; the new `canSeeIll`.
10. `tests/app/visits.js` (the app's own `Store`): saving at care level 2 with consent writes the record; a change of care level, a
    close and a deletion request remove it; write 2 of a visit moves `last`; a stale phone is refused once and then succeeds; the
    once-a-session check repairs a missing record; the secretary's `careOpen` for someone on the list still returns their visits.

## 9. POPIA

- **Purpose:** so that the church office and the Care Group leaders know who is seriously ill, and where, and can see that they are
  being visited. The same purpose the list has today.
- **Lawful basis:** the consent already recorded on the entry (section 27: the person, or next of kin). No new consent: the record
  exists only while that consent stands, and goes in the same write in which it is withdrawn.
- **Access:** the church secretary, every Care Group leader, the pastors, the coordinator and deputy. Enforced by the rules and tested.
- **Minimum:** name, care level (1 or 2), where they are (and a saved place), since when, the date of the last visit. No reason, no
  ward, no contact details.
- **Kept:** only while the person is on the list (open, consent recorded, care level 1 or 2). No history of it is kept. Not in
  Version history. On a phone it is in the offline copy like every record its owner may read, and leaves when the record goes.
- **Logged:** nothing new. Opening the list is not an audit-log line today; changes to the entry are logged as now.

**Wording to change in `docs/POPIA.md`, "Pastoral care and visits"** (Opus, in the same pull request):

- In **Who sees what**, replace from "Every Care Group leader and the church secretary see the Seriously ill list" to "(...a small
  "Seriously ill" record of its own is split off before the pilot on 1 March 2027)." with:

  > Every Care Group leader and the church secretary see the Seriously ill list (care levels 1 and 2, after consent) as a small record
  > of its own for each person (`careIll`): the name, the care level (Urgent or Seriously ill), where they are (home, hospital, a
  > care home, and a saved place), since when, and the date of the last visit. They cannot open the entry unless they are that
  > person's Care Group leader or named visitor (changed at D3; before it they could open the whole entry). They still read the
  > visits made to someone while on the list (when, where, what kind, who went), and no notes and no needs (the owner's decision,
  > 12 Dec 2026). The rules allow the small record to be written only in the same save as the entry and only with those six values
  > taken from the entry, and remove it in the save in which the person leaves the list, their consent is withdrawn, their care ends
  > or their entry is deleted.

- In **Basis for health information**, after "(the rules check `forGroup` and `forList`, which wait for consent)" add: "; the small
  Seriously ill record exists only while `forList` is true".
- In **Rights**, "A deletion request removes their entry, its timetable and their visitor's dates" gains "and their small Seriously
  ill record, in the same write".
- In **Reads**, add `careIll` to what the secretary and leaders download.

Also `docs/PASTORAL-VISITS-PLAN.md`: section 4 (the table's two rows and the paragraph "The Seriously ill list today"), the table in
section 5 (a row for `careIll`; `care` no longer names the secretary) and decision D3 ("built", with this document).

## 10. The sketch, and what Opus must not touch

The changes that were counted. The diff is against `0e12649`.

```
   match /care/{pid}
+      function ill() { return /databases/$(database)/documents/careIll/$(pid); }
+      function okI(d) {
+        return d.forList ? getAfter(ill()).data == {'name': d.get('card', {}).get('name', ''), 'level': d.level, 'where': d.get('where', ''), 'place': d.get('place', ''),
+          'since': d.get('since', ''), 'last': d.get('last', '')} : !existsAfter(ill());
+      }
   okE:     ... && d.forList == (sh && d.level in [1, 2]) && okI(d) && d.get('hold', false) == ...
   rd:      return pcTeam(w) || pcNamed(w, e) || pcLeads(w, e.forGroup);
   hold:    allow update: if isRole(['pastor']) && onlyChanges(['hold', 'holdBy']) && request.resource.data.hold is bool && okI(request.resource.data);
   delete:  allow delete: if resource.data.get('hold', false) != true && !existsAfter(ill()) && (may('privacy') || ...

+    match /careIll/{pid} {
+      function c() { return /databases/$(database)/documents/care/$(pid); }
+      function rd(w) { return pcTeam(w) || w.ids.hasAny(w.st.get('secretaryIds', []).concat(get(/databases/$(database)/documents/settings/careLeads).data.get('ids', []))); }
+      allow read: if signedIn() && rd(pcWho());
+      allow write: if existsAfter(c()) ? getAfter(c()).data._at == request.time : exists(c());
+    }

   match /visits/{id}: no change
```

Why `allow write` on `careIll` needs no "who": when the entry exists after the write, the record may be written or removed only if
the entry is stamped now, which means the entry is in this write and its own rule has passed (who may, and `okI`). When the entry does
not exist after the write, the record may be touched only if the entry existed before, which means it is being deleted in this write
by someone its delete rule allows, and that rule refuses to leave a record. A request that touches the record alone is refused
whether or not the person has an entry, so a refusal tells nothing.

**Prove first** (Opus, on the emulator, before building anything else). Stop and report if 2 or 3 fails; 1 has a second form:

1. In one write, an entry saved with `_at` as the server's time makes `getAfter(<entry>).data._at == request.time` true in the rule
   of the other record. (The rules already read a server time through `getAfter` for a note and its visit, but with "less than", not
   "equals".) **If it is not true:** use `!exists(c()) || getAfter(c()).data != get(c()).data` in its place (the entry is new or
   changed in this write); 11 tokens more, still inside the allowance (section 7). Then nothing needs `_at`.
2. A whole record compares equal to a map written out in the rule (`.data == {...}`), and is unequal with a seventh field.
3. `existsAfter` is false for a record deleted in the same write.
4. The file compiles and releases in the lab if step 3 of the plan is built by then; otherwise the publish run after the merge is the
   test, as for step 1b.

**What Opus must not touch**

- `match /messages`, `match /settings`, `match /remindTo`, `match /turnReminders`, the "who is asking" section, and every function on
  the database level: none added, none changed, none removed.
- In Pastoral care, everything but the lines in the sketch: `careDue`, `visitNotes`, `careNeeds`, `careRefs`, `careFlags`,
  `careReturns`, `careTeam`, `careRounds`, `careMonth`, `careStats`, `visitPlaces`, `careSent`, `careTally`; in `care`, the write rule
  `wr` and its list of fields, `okG`, and the rest of `okE`; **the whole of `match /visits/{id}`** (its read rule keeps the `ill`
  branch).
- `forGroup` and `forList`: what they mean and how they are worked out (`Visits.share`).
- `js/access.js` (`visits.ill` is already right), `Offline.WAIT`, Version history (`History.COVER`), the audit log's words.
- The screens, with one exception: `illList()` in `js/visits/round.js` may hand the rows the small records in the shape they read
  today, because the browser test of the list would otherwise fail. Everything else on screen is Sonnet's step.
- The 250,000 and 243,000 guards, the 92 and the 45, and the bytes for each token in `tools/rules-size.mjs`.

## 11. The owner's answers (12 Dec 2026)

1. **How much about visits should the secretary and Care Group leaders see?** *Answer: keep it as today.* They go on reading the
   visits made to someone while on the list. (The Architect recommended the last date only.) Section 4.
2. **How should the list be ordered?** *Answer: Urgent first, and shown.* Each row says "Urgent" or "Seriously ill"; the care level is
   on the small record. (The Architect recommended name order with no care level.) Section 1.
3. **Someone who has died or left stays on the list until their care is closed. What should happen?** *Answer: remind the team, as a
   later step* (the recommendation). D3 goes ahead as designed; the roadmap has the step: the pastors' and the coordinator's Home
   says "N people on the care list are marked as having died or left", with a way to close their care.

## Who does what next

| Step | Who | What |
|---|---|---|
| 2b | **Opus, high** | Rules, data, tests, POPIA: project document `claude/rules-room-2-d3-opus-prompt.md`. A pull request, not merged |
| 2c | **The Architect** | Reads it (the prompt ends with what the read checks), merges, notes the true size after the publish |
| 2d | **Sonnet, medium** | The list's screen reads the small record and shows the care level; the Care panel still opens the visits: `claude/rules-room-2-d3-screens-sonnet-prompt.md`. Only after 2c |
