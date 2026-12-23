# Serving together and Keep apart: who sees what – the design

Written by the Architect (Claude Fable 5.2) on 23 December 2026, against `main` at 0.161.0 (pull request 638 merged).
Thread `serving-together-privacy-design`, parent `rostering-easier`. A design only: it changes no code, rule or test.
The build prompts are in the project document `claude/serving-together-privacy-build-prompts.md`.

**In one line:** today the two people in a Keep apart group can see it, change it and delete it, and so can anyone technical
enough to bypass the screens; a volunteer can also make one. This design moves Keep apart to a place only the church office can
read, gives volunteers a private way to ask, and tells people when someone asks to serve with them.

## 0. The owner's three decisions (23 December 2026)

1. **Keep apart is for the church office only.** A volunteer sees no Keep apart group, also not one they are in, and no box
   explaining Keep apart. Only the church office and roster coordinators see, make or change them.
2. **A volunteer can ask privately not to serve with someone.** A button sends a private request to the church office. The
   office decides. The other person is never told.
3. **"Ask to serve with someone" tells the people named, and they can leave.** It still saves at once. Each person named gets
   a message and can take themselves out.

"The church office" below means the people the rules call `rosterer()`: Administrators, Roster coordinators, and a Pastor who
has the tick **Manage rosters, teams and services** (the owner's D5: exactly what the roster team has, no more).

## 1. What is true today

Checked in `firestore.rules` (`match /groups/{id}`, lines 974 to 995), `plan()` and `extras()` in `js/store.js`, `js/roster.js`
(`teamPool`, `check`, `blocker`, `coverFor`), `js/mod-rosters.js` (`renderTogether`, `groupDialog`, `savegroup`, `delgroup`,
`slotDialog`), `js/mod-me.js` (`availability`), `js/people/profile.js` (`volunteerPanel`) and the tests.

A serving group is a `groups` record: `kind` is `together` or `apart` (a `lineup` is a team and is not part of this design),
with `name`, `strength`, `memberIds` and `note`. For these two kinds the rules check **nothing about the record itself**: only
who is writing.

| Question | Answer today |
|---|---|
| Can a volunteer's phone read a Keep apart group they are in? | **Yes.** The rule is `staff() \|\| (anyone() && meIn(resource.data.memberIds))`, whatever the kind, and `plan()` asks for every group with the person in `memberIds`. The group, its name, the other person and the office's note all arrive on the phone. |
| One they are not in? | No. The rule refuses it and the phone never asks. (`tests/rules.test.mjs` line 470.) |
| Can a volunteer change or delete a Keep apart group, by the rules? | **Yes, both**, if they are in it: the update rule asks only that they are in it before and after, and the delete rule only that they are in it. They can swap the other person for someone else, turn it into a together group, or delete it. The screen offers this too: the group is listed on **Serving together** with **Edit**, and the window has **Delete**. |
| Can a volunteer make a Keep apart group? | **Yes, by the rules**, as long as they put themselves in it. No screen offers it, but `tests/rules-teams-read.mjs` line 103 shows the rules allow it, and the roster would follow it. |
| Can a volunteer change or delete a together group someone else made? | Yes, if they are in it: members, **Always together** or **Together when possible**, the name, the note, or delete the whole group, however many people are in it. |
| Can a volunteer put any person into a together group without that person knowing? | Yes. The rules ask only that the writer is in the group; the other ids are not checked at all. Nobody is sent a message. The person can find it if they look: it shows on their **Me → Serving** and on **Serving together**. |
| Someone who cannot sign in? | Yes. The window lists every adult the phone knows (people who agreed to the church directory), whether or not they can sign in. They never find out. |
| A child? | By the rules, yes (any id is accepted). On a volunteer's own screen a child is not offered: the window lists a child only when the phone holds that child's serving record, which a volunteer's phone does not. The office's window does offer teens who serve. |
| What does a department leader who rosters their own department see? | Their phone gets only the groups they are in themselves, plus the department's teams. But the department's list (`teamPools/{department}`, made by the office's app, `RosterCore.teamPool`) carries every together and apart group that has two or more people of that department in it: kind, strength and the people's ids, with **the name of a Keep apart group left out**. The engine on the leader's phone uses it. So Fill the gaps keeps the two apart, the picker says "kept apart from someone already serving", and the check says "{names} are both serving, but should be kept apart". The leader learns who is kept apart, and the pair is in the data on their phone. A pair in two different departments is not in the list, so a leader's Fill the gaps does not know about it. |
| A Pastor without the roster tick? | Reads **every** group, Keep apart too, by the rules and by `plan()`: a Pastor is `staff()`. So does the Children's ministry role. They cannot change one (unless they are in it), but a person's page shows them "Kept apart from {names}". Pastors (and Administrators) can also read earlier versions of groups in Version history for 90 days. |
| A Pastor with the roster tick? | Everything the roster team has: sees, makes, changes and deletes them. |
| Where else does a Keep apart group show? | **A person's window on the grid** ("Kept apart from {names}", to whoever opens it and holds the group). **A person's page**, in Volunteering ("Kept apart from {names} (always)"): shown to every staff role, and to the volunteer on their own page. **Fill the gaps** and **the picker** (the reason "kept apart from someone already serving"). **The check before publishing** ("{group}: {names} are both serving, but should be kept apart"). **Department lists** (`teamPools`), which the Rector also reads. **Version history** (`history`, Administrators and Pastors). **The audit log** (the words "Created serving group {name}", read by Administrators and Pastors with the privacy tick). Not shown: the printed roster, Messages, the reminder robot's emails and SMS. A deleted group leaves `gone/groups~{id}`, which holds only the id. |
| The people who could take someone's place (**I can't make it**) | That list is noted on the phone of whoever told the volunteer about the place (`setCover`, `RosterCore.coverFor`): the church office's phone, which knows every Keep apart group, or a department leader's, which knows only what the department's list carries. |

So the Volunteer manual step was right on all three points, and the rules are wider than the screens: **a volunteer can really
read, change and delete a Keep apart group they are in, and can make one.**

## 2. The first fix (Step S1): hide it on the screens now

A small step that can go in ahead of everything else. **Screens only: no rule changes, no Store change, no Architect read.**
Claude Sonnet 5.6, effort medium. It edits `js/mod-rosters.js` and `js/people/profile.js`, so it needs `js/mod-rosters.js` to
itself: straight after Step B1c's pull request (639, open on 23 Dec 2026) is merged, and before Step T starts.

1. **Serving together page** (`renderTogether`): the amber **Keep apart** box, and the words "and people who mustn't serve at
   the same time" in the page's lead, are shown only to the church office (`manager()`). Keep apart groups are listed only for
   the church office. Nobody else gets a row or an **Edit** for one.
2. **The group window** (`groupDialog`, `savegroup`, `delgroup`): refuses to open, save or delete a Keep apart group for anyone
   but the church office.
3. **A person's window on the grid** (`slotDialog`) and **a person's page** (`volunteerPanel` in `js/people/profile.js`):
   "Kept apart from {names}" only for the church office. Not for the volunteer on their own page, not for a Pastor without the
   roster tick, not for Children's ministry.
4. The manual page `docs/manual/volunteer/serve-with-and-not-with.md` loses the sentence about a group the office set up being
   listed and the note about the box; its two pictures of the page are taken again. `docs/help/rosters.md` and `docs/help/me.md`
   say what is on the screen.

**What it does not do.** The group still travels to the phones of the two people in it, where a technical person could find
it, and the rules still let them change or delete it. Step S2 closes both. Until S2 is merged the church office should not put
anything sensitive in a Keep apart group's name or note.

## 3. Keep apart, for the church office only (decision 1)

### 3.1 Why hiding is not enough, and why not a rule on `kind`

The group reaches a volunteer's phone because the rule lets a member read any group they are in. The obvious change, "a member
may not read a group whose kind is apart", does not work safely: Firestore refuses a whole question (a query) unless it can
prove that every record it might return is allowed. A volunteer's phone asks "every group I am in". With that rule the question
could return a Keep apart group, so Firestore would refuse the whole question, and every phone still on an older copy of the
app would lose its together groups and its teams until it updated. The same would happen to a Pastor without the roster tick
and to Children's ministry, whose phones ask for every group.

### 3.2 The design: Keep apart moves to its own place

- Keep apart groups move out of `groups` into a new list, **`apart`**, that only the church office can read or write. Nobody
  else: not the people in it, not a department leader, not a Pastor without the roster tick, not Children's ministry, not the
  Rector (assumed; question 3).
- `groups` then holds only together groups and teams. The rules refuse a Keep apart group there from anyone, so a volunteer can
  no longer make one. Reading `groups` does not change, so no question from an older copy of the app is refused.
- **The move.** The first time someone in the church office opens the updated app, it copies each Keep apart group from
  `groups` into `apart` with the same id and deletes the old one, in one write for each group. The delete leaves the usual
  `gone/groups~{id}` note, so the two people's phones drop their copy. The app checks again at each start (it costs nothing: the
  office's phone already holds every group), so a group made on an older copy of the app is moved too. An Administrator's app
  also deletes the Version history entries of those groups.
- **An honest limit.** Until someone in the church office has opened the updated app once, old Keep apart groups stay readable
  by the two people in them, as today. The rules cannot move records by themselves. At Christ Church that is the same day.
- **The engine and the office's screens do not change.** `Store.list('groups')` hands the church office the together groups,
  the teams and the Keep apart groups as one list, in the shape they have today, so `RosterCore` and the office's windows work
  as they are. For everyone else the list simply has no Keep apart groups in it.

### 3.3 Department leaders

The owner's decision is "office and roster coordinators only". A leader's phone can only keep two people apart if the pair is
on that phone, and anything on a phone can be found by its owner. There is no shape that is both truly private and lets a
leader's Fill the gaps know.

**Recommended, and what the build prompts assume: the department list stops carrying Keep apart groups.**
`RosterCore.teamPool` passes on together groups only. Then:

- A leader's **Fill the gaps** and picker no longer know about Keep apart. They may put the two people at the same service.
- **The church office still sees it, before anyone is told.** Only the office publishes. Its phones hold every Keep apart group,
  so the check before publishing lists "{names} are both serving, but should be kept apart" as it does today, and the office
  swaps one of them. Step 8a's summary line for clashes and Step 10's check already plan to show it.
- This is also the only thing that catches a pair in two different departments, today and after.
- The list of people who could take someone's place follows the same rule: made on the office's phone it still honours Keep
  apart; made on a leader's phone it no longer does, and the office's check catches it.
- The cost: the office moves one person by hand now and then, and a leader may wonder why. The office's own Fill the gaps is
  unchanged.

The alternative keeps the pair in the department's list with no name and takes the words "kept apart" off the leader's
screens. The leader's Fill the gaps would still keep them apart, but the pair stays on the leader's phone and the leader can
see that one of the two is never free when the other serves. That is hidden, not private. It is question 1.

### 3.4 What it costs

- **Rules:** about 344 bytes (section 6).
- **Reads:** the office's phones read the `apart` list when the app starts: one read for each Keep apart group and each waiting
  private request, at least 1. For 6 groups and 6 office people opening the app three times a day that is about 110 reads a
  day of the free plan's 50,000. Today the same groups ride in `groups`, which is read again only when something changes.
  Volunteers' phones: no new reads, and one record fewer for the two people in each group.
- **Writes, once:** two for each existing Keep apart group (the copy and the delete), and one for each department list that
  carried one.

## 4. A private request not to serve with someone (decision 2)

### 4.1 Build it now

Recommended: **now, in the same data step.** Once Keep apart is hidden, the manual's advice is to write to the Office in
Messages. That message is read by every Administrator and every Pastor, stays in Messages, and can be seen by anyone who shares
the volunteer's sign-in. The private request costs about 231 bytes of rules and rides on the Architect's read that Step S2
needs anyway. Leaving it for the roadmap would leave volunteers with only the less private way.

### 4.2 Which shape

| Shape | Rule bytes | Reads | Privacy |
|---|---|---|---|
| A message to the Office (exists) | 0 | 0 | Poor. Every Administrator and Pastor can open it; Roster coordinators do not get it at all; it stays in the sender's Messages, where a husband or wife on the same sign-in can read it. |
| A waiting request in `serveOffers`, a new kind | about 200, on a path whose rule steps are measured | 0 | Poor. The sender's own phone reads its requests back and shows them on **Me → Serving** with **Take back**, so a shared sign-in shows it. The Rector reads every request. Hiding one kind from the Rector would break the Rector's question for all of them (section 3.1). |
| **A record in the new `apart` list that the volunteer can send and never read back** | **about 231** | none for volunteers; for the office it is part of the list of section 3.4 | **Good.** Read only by the church office. Not readable by the sender, so nothing shows on a shared sign-in or a shared phone. Not in Messages, Version history or the department lists. |

The third is the design.

### 4.3 How it works

- **The record:** `apart/{id}` with `personId` (who asks), `otherId` (the one person named), `note` (the reason, at most 300
  characters, may be empty) and `createdAt`. A random id. The rules let a signed-in person create one for themselves and
  nothing else: not read, not change, not delete.
- **Who reads it:** the church office, as defined at the top (question 2 asks whether to narrow it to Administrators). Never a
  department leader, never the person named, never a Pastor without the roster tick, never the Rector as such.
- **If the person named is in the church office,** they would read it. The volunteer's phone knows who the roster team is
  (`settings.rosterTeam`). Before sending, the window then says "{name} is part of the church office and would see this
  request. Please speak to a pastor instead." and offers no Send button. (A Pastor with the roster tick is not on that list;
  Step S2 adds them to it, or says in its status document why it could not.)
- **The reason** is sensitive. It is not asked for ("You don't have to say why"), is read only by the church office, is never
  copied into the Keep apart group, a message or the audit log, and is deleted with the request when the office answers.
- **What the volunteer is told:** on the screen, at once, and nothing afterwards in the app: "Sent privately to the church
  office. They will decide, and will speak to you if they need to. {name} is not told. To keep this private, nothing more about
  it shows in the app." The office tells the person the outcome themselves. A note in Messages was considered and left out: every
  Administrator and Pastor can open any message, and so can anyone who shares the volunteer's sign-in.
- **It is only sent while online.** It never waits on the phone, so nothing about it is kept on the device.
- **What the office does:** a card at the top of **Serving together** for the church office, **Private requests**, with a line
  for each: "{asker} would rather not serve with {other}", the reason if there is one, and the date. Two buttons:
  **Keep them apart** (makes the Keep apart group for the two and deletes the request, in one write) and **Not now** (deletes
  the request). Under them: "Tell {asker} yourself, in person or by phone. Nothing is sent." While a request waits, the office's
  people have one line in Home's To do and in Messages, worked out on their own phones: "A private request about serving is
  waiting." It names nobody.
- **The other person is never told,** by the app or by anything the app writes.

## 5. Serve with: tell them, and they can leave (decision 3)

### 5.1 Telling the people named

- A new together group carries **who asked**: `byId`, `byName` (so the note can always say who, also when the asker is not in
  the reader's directory) and `askedAt` (the day).
- It still saves at once. The asker's screen then says: "Saved. {names} will see a note the next time they open Church &
  Trellis, and can leave the group if they would rather not."
- **Each person named sees a note, worked out on their own phone** (`js/notes.js`, the pattern of the other worked-out notes),
  because the group already reaches their phone. Nothing new is stored and no message is written.
  - Title: "{asker} would like to serve with you"
  - Body: "{asker} asked to serve at the same service as you{ and {others}}: {Always together | Together when possible}. The
    roster will keep you together from now on. If you would rather not, open Me → Serving and tap Leave this group."
  - When the church office made the group: "The church office has put you in a serving group with {names}." and the same last
    sentence.
  - Where: **Messages** (so it also counts in the menu's number and on Home), and always on **Me → Serving**, where the group
    is listed with who asked and **Leave this group**. No separate To do line: there is nothing the person must do.
  - Shown for 30 days after `askedAt`. Read or hidden is kept on the device, as for every worked-out note.
- **No flood on the day it is built.** Groups that exist today have no `byId`, so no note is made for them. They are listed on
  **Me → Serving** with **Leave this group**, and one What's new line says so.

### 5.2 Leave this group

- A person may take **only themselves** out, of any together group they are in, whoever made it. The rules check that exactly
  one person left and that it is someone on this sign-in, and that nothing else changed.
- **A group left with one person is removed:** in a group of two, leaving deletes the group.
- **Who else may change a together group:** the person who asked (their own group: who is in it, how important, the name, the
  note, or delete it) and the church office. Today any member can change or delete the whole group; after this, the others can
  only leave. A group from before this build has no asker, so its members can leave, and the church office can change it.
- **Who is told when someone leaves: nobody is sent a message** (recommended and assumed). The person who asked sees on their
  own **Me → Serving** that the group is smaller or gone. A message would put pressure on the person leaving, which defeats
  "they can leave". The leave window says it honestly: "{asker} is not sent a message. They will see on their own Me page that
  you are no longer in the group." The church office is not told either; it sees every group on **Serving together**.
- Places already on a roster stay as they are. Leaving changes only what the roster does from then on.

### 5.3 People nobody can tell

A person who cannot sign in, or a child, never sees the note. A volunteer's phone cannot know who can sign in, so the asker's
window cannot warn them. **The church office sees these:** for each group a volunteer made in the last 30 days in which someone
cannot sign in yet or is a child, the office's people get one worked-out note: "{asker} asked to serve with {name}. {name}
can't be told in the app. Please check with them or their family." It opens the group, which the office can change or remove.
Nothing is stored for it. A volunteer's window still offers only adults; under the list it says "To serve with a child, ask
the church office."

## 6. Data and rules

### 6.1 The records

| Record | Fields | Who writes | Who reads |
|---|---|---|---|
| `groups/{id}`, kind `together` | as today, plus `byId`, `byName` (at most 80), `askedAt` | the church office; a member for a group they ask for (`byId` is them, they are in it, at most 12 people) and later change; any member to take only themselves out | as today: staff, and the people in it |
| `apart/{id}`, a Keep apart group | `kind: 'apart'`, `name`, `memberIds`, `note`, `createdAt`, `updatedAt` | the church office | the church office |
| `apart/{id}`, a private request | `personId`, `otherId`, `note` (at most 300), `createdAt` | the person themselves, create only | the church office |

The Store tells the two kinds of `apart` record apart by `otherId`. A member cannot fake a group: the rules let them write only
the four request fields. Neither kind is kept in Version history (`History.COVER` does not list `apart`), and the audit log
says only "Set up a keep-apart group", "Changed a keep-apart group", "Removed a keep-apart group" and "Answered a private
request about serving", with no names.

### 6.2 The draft rules

Not run on the emulator (see section 11). The lines of `match /groups/{id}` that are not shown stay as they are.

```
    match /groups/{id} {
      // (lineup, okLineup, setsLineup and allow read: unchanged)
      // A member asks to serve with people: byId is the asker, who is in it; at most 12 people
      function asks(d) { return mine(d.get('byId', '')) && d.byId in d.memberIds && listUpTo(d.memberIds, 12) && okStr(d, 'byName', 80); }
      // Leave this group: exactly one of us is taken out, and nothing else changes
      function leaves() {
        let was = resource.data.memberIds;
        let now = request.resource.data.memberIds;
        return anyone() && changed().hasOnly(['memberIds', 'updatedAt', '_at']) && was.hasAll(now) && now.size() == was.size() - 1 && meIn(was.removeAll(now));
      }
      allow create: if okAt() && (lineup(request.resource.data) ? setsLineup(request.resource.data)
        : request.resource.data.kind == 'together' && (rosterer() || asks(request.resource.data)));
      allow update: if okAt() && (lineup(resource.data)
        ? lineup(request.resource.data) && (rosterer() || request.resource.data.teamId == resource.data.teamId) && setsLineup(request.resource.data)
        : request.resource.data.kind == 'together' && (rosterer() || (kept('byId', '') && asks(request.resource.data)) || leaves()));
      allow delete: if rosterer() || (anyone() && (lineup(resource.data) ? rostersTeam(resource.data.teamId)
        : resource.data.kind == 'together' && (isMe(resource.data.get('byId', '')) || (resource.data.memberIds.size() < 3 && meIn(resource.data.memberIds)))));
    }
    // Keep apart: the church office only; nobody else reads one, not even the people in it. A member's private request not to
    // serve with someone (otherId) is made here too: they can send it, and never read, change or remove it.
    match /apart/{id} {
      allow read, update, delete: if rosterer();
      allow create: if rosterer() || (mineNew() && onlyKeys(['personId', 'otherId', 'note', 'createdAt'])
        && okReqStr(request.resource.data.otherId, 40) && okNewStr('note', 300));
    }
```

Why each line is safe:
- `kind == 'together'` on every write of a serving group in `groups`: nobody can make or keep a Keep apart group there, and a
  group cannot become a team (as today).
- `kept('byId', '') && asks(...)`: only the asker changes their own group, and nobody can make themselves the asker of an
  existing group, because `byId` may not change.
- `leaves()`: the list after is the list before with one id missing, and that id is one of the people on this sign-in. On a
  shared sign-in one of a couple can leave while the other stays.
- A request has a random id and cannot be read back, so nobody on a shared sign-in can find out whether one exists. This is why
  the id is not made from the two people's ids: a refused second request would give it away.

### 6.3 Rule size

Measured with `node tools/rules-size.mjs` on drafts of `main` at 0.161.0 (the estimate; only the Rules lab gives the true size).

| Part | Tokens | Bytes (estimate) |
|---|---|---|
| 1. Keep apart, office only (the `apart` list; only together groups in `groups`) | +64 | about 344 |
| 2. A private request (a member may create one) | +43 | about 231 |
| 3. Tell them, and they can leave (`asks`, `leaves`, the asker's own group, delete) | +140 | about 752 |
| **All three** | **+247** | **about 1,330 (allow 1,500)** |

The Ground rules of 23 Dec 2026 give a true size of 240,552 with pull request 638 merged, so 6,448 left under our 247,000 stop
sign. Step B1c may take about 1,750, leaving about 4,700. This thread takes about 1,330 of that, **leaving about 3,370** for
the Library's final lock, tasks 012 and 011, push notifications and the service outline. **All three fit.** If the Rules lab
shows less room than this, the order is: part 1 first (it closes what is open today), then part 3, then part 2; whatever does
not fit waits, and the status document says so.

**The test's own guard is tighter than the true room.** `tests/access.test.js` holds the stop sign by the estimate, which reads
about 2,000 high. Step B1c's branch (pull request 639, open on 23 Dec 2026) measures 244,471 by the estimate. With this thread
on top that is about 245,800: about 1,200 under the test's 247,000, while the true room is about 3,300. So this thread fits
both, but the next rules step after it will meet the test's guard first. That is for the owner and the Architect to settle
then (the Ground rules say: never raise the number yourself).

Functions on the database level: no change (97 of 100): `asks` and `leaves` stand inside the `groups` block. One new `match`
block.

### 6.4 Rule steps

No path that `tools/rule-steps.mjs` measures gets dearer: the lineup branches it measures in `groups` (a leader creating and
changing a team, path T's read of a team) are unchanged, and `serveOffers` is not touched. Step S2 adds two paths, both for the
fourth person on a shared sign-in, because `meIn` and `changed()` cost the most there: **leaving a together group**, and
**asking to serve with someone**. It reports their steps.

### 6.5 Reads and writes

- Volunteers: no new reads on any day. The private request is a write that is never read back.
- The church office: the `apart` list at each start of the app (section 3.4), about 110 reads a day in the example.
- No new reads for the notes of section 5: they are worked out from groups the phone already holds.
- Once: the move (two writes for each Keep apart group, one for each department list that carried one).

## 7. The screens, in words

Every screen is checked at 390px in English, isiXhosa and Sesotho. Volunteers read "church office", never "roster coordinator".

**Serving together, for a volunteer** (Rosters → Serving together, and from Me)
- Lead: "Families and friends who would like to serve at the same service." One blue box about serving together. No Keep apart
  box, no Keep apart rows.
- Main button: **Ask to serve with someone**.
- Each group they are in: its name, the people, **Always together** or **Together when possible**, and a small line "{asker}
  asked on {date}" or "Set up by the church office". Their own group has **Edit**; every other group has **Leave this group**.
- A quiet link under the list: **Rather not serve with someone?** It opens the private request window.

**The window Ask to serve with someone** (as today, plus): under the list of people, "To serve with a child, ask the church
office." Above the button: "{names} will see a note in the app and can leave the group." The button stays **Save**.

**Leave this group** (one confirmation): "Leave {group}? The roster will no longer keep you with {names}. Places already on a
roster stay. {asker} is not sent a message. They will see on their own Me page that you are no longer in the group." Buttons:
**Cancel**, **Leave this group**. For a group of two: "This removes the group."

**The private request window: Ask not to serve with someone**
- Lead: "This goes only to the church office. They decide. The other person is never told."
- **Who**: one person, from a find box.
- **Why**: one box, not required. Hint: "You don't have to say why. Only the church office reads this. If you feel unsafe,
  please speak to a pastor."
- One button: **Send privately**. Then the words of section 4.3.
- If the person named is in the church office: the words of section 4.3, and no Send button.

**Me → Serving → Serve with family or friends** (under **More options** once Step 6 is built): each group with who asked and
**Leave this group** (or **Edit** for their own); the link **Rather not serve with someone?**

**Serving together, for the church office**
- As today: **Serve together** and **Keep apart** buttons, both boxes, every group with **Edit**.
- On top, only while there are any: the card **Private requests** of section 4.3.
- A together group a volunteer asked for shows "{asker} asked on {date}".

**Messages and Home**
- A person named: the note of section 5.1.
- The church office: the note of section 5.3, and the To do line and note of section 4.3.

**Department leaders:** nothing about Keep apart anywhere: no reason in the picker, no line in the check, nothing in Fill the
gaps.

## 8. Tests

**Rules** (`tests/rules-rostering.mjs`, against the real rules and the copy in `tests/fake-firebase.js`). Each line is a
request that must be refused unless it says "allowed".

Keep apart
- A member reads `apart/{id}` of a group they are in; of one they are not in; lists `apart`; asks for `apart` where `memberIds`
  holds them.
- A department leader who rosters the department, a Pastor without the roster tick, Children's ministry and the Rector without
  the tick each read or list `apart`.
- A member creates, changes or deletes a Keep apart group in `apart`.
- A member, a leader, a Roster coordinator and an Administrator each create a `groups` record with kind `apart`; each change a
  together group's kind to `apart`.
- Allowed: an Administrator, a Roster coordinator and a Pastor with the roster tick read, create, change and delete in `apart`.
- Allowed, unchanged: a member's question for every group they are in; a Pastor's question for every group.

A private request
- Allowed: a member creates one for themselves with `otherId`, with and without a reason.
- For someone else (`personId` not theirs); with a fifth field; with `memberIds` or `kind`; with a 301-character reason; with no
  `otherId`.
- The sender reads it back, lists their own, changes it, deletes it; writes again over an id that exists.
- The person named reads it. A leader, a Pastor without the tick and the Rector read it.
- Allowed: the church office reads and deletes it, and in one write creates the Keep apart group and deletes the request.

Serve with
- Allowed: a member creates a together group with `byId` theirs and themselves in it.
- With `byId` someone else's; without `byId`; not in it themselves; with 13 people; with an 81-character `byName`.
- Allowed: the asker changes who is in it, how important it is, and deletes it.
- The asker changes `byId`. Another member changes the name, the strength, adds someone, removes someone else, removes two
  people, or sets `byId` to themselves.
- Allowed: a member who did not ask takes only themselves out; the second person on a shared sign-in does while the first
  stays; a member of a group of two deletes it; a member of a group from before the build (no `byId`) leaves.
- A member of a group of three who did not ask deletes it. A person not in the group leaves it or deletes it.
- Allowed, unchanged: everything `tests/rules-rostering.mjs` and `tests/rules-teams-read.mjs` check about teams, except line
  103 of `rules-teams-read.mjs` (a member making and deleting a Keep apart group), which now must be refused.

**Pure tests**
- `tests/roster.test.js`: `teamPool` carries together groups and never a Keep apart group; the office's `check`, `blocker` and
  `autoFill` still honour one; a leader's data from `fromPool` has none.
- `tests/notes.test.js`: the note for a person named (asked by a member, set up by the office, 30 days, none for a group without
  `byId`, none for the asker); the office's note for someone who can't be told; the office's line for a waiting request, which
  names nobody; nothing for a reader whose phone does not hold the record.

**Store tests:** the move (copied with the same id, the old one deleted, run twice changes nothing, Version history entries
removed by an Administrator's app); `Store.list('groups')` for the office and for a volunteer; a Keep apart group saved through
today's window lands in `apart`; a new together group carries `byId`, `byName` and `askedAt`; leaving a group of three and a
group of two; a request is refused while offline and nothing is kept on the device; answering one both ways; a person who is
deleted or merged leaves every group and every request (`groupsWithout`).

**Browser tests** (a new part, `tests/app/together.js`, added to one list in `tests.yml` and to `tests/app.test.js`): a
volunteer in a Keep apart group sees no sign of it on Serving together, Me, their own page or the grid; a volunteer sees no Keep
apart box; a department leader's picker and check never say "kept apart"; the office sees the clash in the check before
publishing; asking to serve with someone, and the note the other person sees; **Leave this group** from a group of three and of
two, with Cancel leaving everything as it was; the private request from Me and from Serving together, the words afterwards, and
that nothing about it shows for the sender afterwards; the office's card, **Keep them apart** and **Not now**; a request naming
someone in the church office is not sent; 390px in isiXhosa and Sesotho.

## 9. POPIA, the manual and help

**`docs/POPIA.md`** gets a new section, "Serving together, Keep apart and private requests":
- *Serving together:* purpose (rostering family and friends at the same service); who asked is kept so the people named can be
  told; read by the people in the group and the staff; a person can take themselves out at any time.
- *Keep apart:* purpose (so two people are not rostered at the same service); lawful basis: the church's legitimate interest
  in arranging services safely and considerately; read and written only by Administrators, Roster coordinators and a Pastor with
  the roster tick; never sent to the two people's phones, to department leaders or into the department lists; not in Version
  history; the audit log names nobody; the office keeps the name and note free of anything sensitive.
- *A private request:* purpose (letting a volunteer ask without telling the other person); basis: the person's own request;
  it holds who asks, who is named and an optional reason, which may be sensitive, so it is written only if the person chooses,
  read only by the church office, never copied anywhere, and deleted when the office answers; the sender cannot read it back,
  so it does not show on a shared sign-in; it is never kept on the device; the person named is not told, and may ask the church
  what it holds about them in the ordinary way (the Information Officer answers).
- *Deleting a person* removes them from every serving group and Keep apart group and deletes every request they sent or are
  named in.
- The line in "Rostering: drafts, decline reasons and leaders" that says a department's list carries who serves "together or
  apart" changes to "together".

**`docs/manual/volunteer/serve-with-and-not-with.md`** then says:
- You can ask to serve with people. It saves at once. The people you named see a note in the app and can leave. Tell them
  yourself too, above all someone who does not use the app.
- If someone named you: where the note is, and how to **Leave this group**. Nobody is sent a message when you leave.
- Not serving with someone: the link **Rather not serve with someone?**, what to fill in, that only the church office reads it,
  that the other person is never told, and that nothing more shows in the app, so ask the church office what was decided.
- Nothing about Keep apart groups being listed, and no note about a Keep apart box.
- Pictures taken again; the last line names the version it was checked against.

**Help:** `docs/help/me.md` ("Can I serve with my family or friends?" gains the note, leaving and the private request);
`docs/help/rosters.md` ("How do I keep people together, or apart?": Keep apart is seen only by the church office, the people
in it are not shown it, department leaders are not shown it and the office checks before publishing; the **Private requests**
card and its two buttons). The coordinator manual's new pages (rostering Step 12) describe the card.

## 10. The build steps and where they fit

| Step | What | Model, effort | Needs first | Holds | Can run beside |
|---|---|---|---|---|---|
| S1 keep-apart-hide | The first fix of section 2 | Sonnet 5.6, medium | `js/mod-rosters.js` free: Step B1c's pull request 639 merged (it is open on 23 Dec 2026 and edits that file) | `js/mod-rosters.js`, `js/people/profile.js` | anything that edits neither |
| S2 serving-together-privacy-data | Rules, Store, engine, notes, demo data, POPIA for all three parts. No screen changes | Opus 5.6, high | B1c merged and its rules published (Step B3 said safe) | `firestore.rules`, `js/store.js`, `js/roster.js`, `js/notes.js`, `js/sample.js` | T, Step 6, P, Step 7 and later rostering steps: none of them edits these files |
| S3 serving-together-privacy-read | The Architect's read of S2 | Fable 5.2, high | S2's pull request open | – | – |
| S4 serving-together-privacy-screens | The screens of section 7, help, the manual | Sonnet 5.6, high | S2 merged; Step T and Step 6 merged | `js/mod-rosters.js`, `js/mod-me.js`, `js/people/profile.js` | Step 7. It takes one turn in the `js/mod-rosters.js` queue: best between Step 6 and Step P |

After S2 and before S4 the app is safe but plain: Keep apart is private, the office's windows work as before, a volunteer who
asks to serve with someone is recorded as the asker, and the note and the buttons are not there yet. The worked-out notes switch
on only when the screens of S4 exist, so no note ever points to a button that is not there.

## 11. Open questions, assumptions, and what could not be checked

**Yes-or-no questions for the owner** (the build prompts assume the answer in brackets)
1. May a department leader's Fill the gaps put two kept-apart people at the same service, with the church office swapping one
   before publishing? (Yes: it is the only truly private shape. No means the pair stays, hidden, on the leader's phone.)
2. Should Roster coordinators read private requests as well as Administrators? (Yes: the same people who can make a Keep apart
   group. No means Administrators only.)
3. Should the Rector see Keep apart groups and private requests without the roster tick? (No.)

**Assumed** (each build step lists the ones it used)
- The private request is built now, not left for the roadmap.
- Nobody is sent a message when someone leaves a group.
- The volunteer hears the outcome of a private request from the church office in person, not in the app.
- A Pastor with the roster tick reads private requests and their reasons, as the roster team does.
- A together group has at most 12 people. A private request names one person.
- A group from before the build can be changed only by the church office; its members can leave.

**Could not be checked here**
- The draft rules were measured for size but **not run**: the Firestore emulator could not be downloaded in this session. Step
  S2 proves them on the emulator and in the Rules lab before relying on them, above all `was.removeAll(now)`, `allow read,
  update, delete` on one line, and that a volunteer's and a Pastor's questions on `groups` are still answered.
- The sizes are the estimate, which reads about 2,000 bytes high in total; the differences between drafts are what matter.
- The reads in section 3.4 are worked out, not measured.
- Whether real volunteers at any church hold a Keep apart group on their phones today.
