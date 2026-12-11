# Pastoral care and visits – the screens (for Sonnet, medium effort), in two parts

**Model: Middle (Sonnet).** Screens and styling, following `docs/PASTORAL-VISITS-PLAN.md`. These are steps 5 and 6 of
`claude/pastoral-visits-build-prompts.md` (the project document). **The data layer must be on `main` first** (`visits-opus.md`): the
rules, `js/store.js` and `js/visits.js`. If it is not, stop and say so.

## Ground rules for both parts
- **Do not change** `firestore.rules`, `js/store.js`, `js/access.js` or `js/visits.js`. If a screen needs a change there, stop and write a
  handover for Opus (`MODELS.md` rule 1).
- **Who sees what is never worked out in a screen.** Ask `Hub.can('visits.…')` whether to show a page, and `Visits.canSeeEntry`,
  `canSeeVisit`, `canReadNote`, `canSeeNeed`, `mayRecord`, `mayTouch`, `mayManage` about a record. Counts, due dates, load warnings, the
  measures and every reminder sentence come from `Visits.*` too.
- **No reads beyond what `Store` already loads for that person** (plan section 7.3). A person's visits are fetched when their Care tab is
  opened, through the `Store` function for it. Overviews and totals come from the summary documents, never from a list of visits.
- **Two kinds of level.** Say "Care level 1 to 4" for how ill someone is. For a note ask "Who may read this?" and offer **Team**,
  **Leader and pastors**, **Pastors only** as three big gentle choices, each with one line saying who that is – never numbers, never radio buttons.
- **Initials only, no health details** in anything that leaves the page: the Copy for WhatsApp text, every reminder sentence, every printout
  for Council or the congregation.
- Files: `js/mod-visits.js` (`Hub.register`, off until switched on in Settings → Apps; split it like People if it grows: `js/visits/*.js`),
  `css/visits.css`, `js/i18n/visits.js` and `js/lang/st.js`, `docs/help/pastoral-care.md`, `tests/app/visits.js` (add it to one of the four lists
  in `.github/workflows/tests.yml` and to the default list in `tests/app.test.js`).
- **Design:** elegant and calm, not grey lists. Its own soft-watercolour header (unlike Me, Import, Settings, Languages and Petty cash).
  Tooltips and icons from `js/polish.js`. No "More" tabs and no down-arrows; ☰ where more actions are truly needed. No Save buttons: every
  form saves by itself, with the Undo bar after a change. Friendly pop-up errors. One friendly empty state on each page. Check every screen
  at 390 px wide.
- **In the same pull request** (CLAUDE.md): the words in English, Afrikaans, isiZulu, isiXhosa and Sesotho (not the other 21 languages); a
  What's new line and a Did you know? tip; the help page and `Help.PAGES`; the setup tool (`GROW` item); the brochures, the presentation
  and the public website where they change (generic wording, no other system named, no prices); the version (middle number), `node
  tools/stamp-files.js`, the changelog and the roadmap. Made-up demo data only (`js/sample.js`). Run the full browser test before pushing.
- Before you start, tell the owner your plan in plain English. When every check is green, merge into `main` (after checking against the
  latest `main`) and say in plain words what people will see.

---

## Part 1 – the everyday work (branch `visits-screens-1`)

1. **Record a visit** – about 30 seconds, offline, saves itself as a draft.
   - Who (search as you type; for a household, tick who was there – each ticked person becomes their own visit).
   - When (now). Where (Home, Hospital, Care home, Work, Church, Phone call, Video call, Other, Not known; saved places for hospitals and
     care homes; an optional **I'm here** button that stores plain latitude and longitude).
   - Visited by (you, plus others). Kind. The note, and who may read it.
   - A follow-up: a date, and needs (meal, lift, errand, a minister, communion, other), each with who is responsible and a done-by date.
   - **Concern**: a quiet button that opens its own short note. Say plainly: "Only the ministers will read this. They are told straight away."
     A switch **This is about a minister** sends it instead to the concern contacts (both churchwardens, the Council chair unless the chair
     is a minister, the safeguarding officer), named on the screen; then say: "No minister will see this."
   - For someone under 18, or when the entry says a second adult is advised: "Was a second adult present?" (a prompt, never a block).
   - For someone on the care list, the first visit asks for **consent** if it is "not yet asked": given by the person, by next of kin
     (their name), or they said no – and what the prayer team may be told.
2. **Care list** (coordinator, deputy, pastors) – the Care board.
   - A calm board grouped by care level, then Bereaved and Other. Each card: name, where they are, named visitors, consent (an icon and a
     word), next due (overdue stands out by colour **and** icon), open needs.
   - Add someone; set the care level; where they are; name visitors, with the load warning from `Visits.load` (it warns, never blocks);
     the caring Care Group; the switches (communion round, a second adult is advised); **Keep for safeguarding** (pastors only).
   - **Dates** on the card: planned operation, discharged, a death in the family. Each shows the follow-ups it makes (`Visits.followUps`),
     which are ticked off as they are done. After "discharged", offer three meal needs for the first 3 days.
   - **Needs**: add, give to a helper, tick off. Late ones stand out.
   - **Referrals** tab: incoming "Someone is unwell" notes; **Contact made** (this tells the sender), **Add to the care list**, Close.
   - **Close** with a reason: recovered, moved, died, asked not to be listed, other. Say what closing does: the reminders stop, the visitors
     no longer see the entry, and the notes are deleted after the time in Settings.
   - **Tell the prayer team**: only when consent allows it; shows the agreed wording and sends it to the group chosen in Settings.
   - **Add from the paper list**: a short grid (person, care level, where, visitor, consent, last visited) for the pilot's paper list.
   - **Team** tab: the pastoral visitors – appoint, their load, trained, safeguarding check and renewal date, taking a break.
3. **My people** (each pastoral visitor) – who is due this week, each person's card and needs, **I visited** and **I plan to go on…**,
   their own load, and the **monthly return**: visits and calls filled in already; anyone getting worse; any unmet need; anyone ready to
   come off the list; how you are doing, and whether you need a break.
4. **My group** (Care Group leaders) – each person in the group with "last visited 3 weeks ago" and a one-tap **I visited**; the group's
   people on the care list, their needs, and anything still overdue.
5. **Care tab** on a person's page – their time on the care list and their visits as a timeline, showing only what the viewer may read
   (the latest 3 months, then **Show earlier**).
6. **Someone is unwell** – for everyone signed in, on Home and Me. Their name (or pick them), where they are, since when, whether the
   person knows, whether they would like a visit, whether the prayer team may be told, your phone number. Say: "This goes to the pastoral
   care coordinator and the ministers. You won't see it again here. If it is urgent, phone the church." Afterwards a thank-you; later, a
   message "Contact has been made".
7. **Communion round** (ministers, coordinator, communion assistants) – the month's list grouped by area, a tick for each person,
   printable. An assistant sees only this page.
8. **Copy for WhatsApp** – for the coordinator, one text for each visitor's week, from `Visits.sentence`: initials and days only.
9. **Seriously ill list** (the secretary's and every Care Group leader's door, `visits.ill`) – name, where they are, since when, and the date
   of the last visit.
   Nothing else.
10. **Messages** – show the `visits` kind: each message carries no words, so make its sentence when it is shown (`Visits.sentence`),
    with a link to the page it is about. If its entry is closed, say it is no longer needed.
11. **Settings → Pastoral care** – the times for each care level; the visitor load; saved places; communion assistants; the minister on
    the prayer team's message group; not visited in N months; the map (on, area only, off);
    how many months records are kept (up to 60). The coordinator and deputy, and the concern contacts (Administrators only), are chosen under **Access and roles → Designated jobs**. Beside the concern contacts: the date the list was last confirmed and a button
    **This list is right** (Administrators); a change asks "Everyone on the old and the new list will be told. Go ahead?". On Home, for pastors
    and Administrators once the list is 12 months old: a card "Is the list of concern contacts still right?" (Administrators: **This list is
    right** and **Change the list**; pastors: the question and "Please tell an Administrator if it is not"). Church health shows the same as a count. One line under
    each setting says what it does.
12. **Help** (`docs/help/pastoral-care.md`) – including the Older Persons Act duty to report suspected abuse of an older person (women
    60 and over, men 65 and over), and what to do about a concern that involves a minister: use **This is about a minister**, or go in
    person to a churchwarden, the Council chair or the safeguarding officer.

Browser tests (`tests/app/visits.js`), at least: a visit is recorded in a few taps and shows on the Care tab; a Care Group leader does not see a
pastor's note; a named visitor sees their people and nobody else's; a member sends "Someone is unwell" and finds nothing to open afterwards;
the load warning shows at a sixth person; closing asks for a reason; every screen at 390 px.

---

## Part 2 – the overview and reports (branch `visits-screens-2`, after part 1 is merged)

1. **Pastoral care home** (pastors and the coordinator) – cards: *Visited this month*, *Follow-ups due*, *Seriously ill*, *Not visited in a
   while*. From the open entries and `careTally` only.
2. **Map** – OpenStreetMap with Leaflet **kept in the repository** (not from a CDN), the attribution shown, tiles loaded only when the map
   is opened and kept for offline. One pin for each household from `careTally/last`; colour **and** icon show how recent. Filters. Tap a
   pin for the last visit (fetched then). A **Gaps** layer; **Plan a round** (pick households, open the route in Google or Apple Maps).
   Honour the church's setting: area-only pins (`Visits.fuzz`) or no map at all.
3. **Graphs** in plain SVG, no libraries, in the calm style of the Usage page: visits for each month by kind; the coverage ring (also by
   Care Group); load by visitor; a person's care timeline.
4. **Monthly summary** (the coordinator prepares it, by the 10th) – **Prepare this month's summary** works out the seven measures with
   their targets (`Visits.measures`), lists the names at care levels 1 and 2, the team's load and any problems, and saves it. Printable.
   The names are shown to the Rector, the ministers and the coordinator only.
5. **Council report** (every 6 months) – totals only, beside the period before, with three short boxes: "What went well", "What is hard",
   "What we ask of Council", and the fuel fund figure typed in. Print or download as a PDF. Remind the writer: no names in the boxes.
   **Yearly report**: totals for the year only.
6. **The coordinator's weekly checklist** on Home – what `Visits.healthLines` and the entries say needs doing this week: overdue visits,
   consent not yet asked, needs with nobody responsible, returns still to come, the communion list to prepare, a prayer request to pass on.
7. **Church health** lines from the plan (counts only, never names).
8. **Count again** – for the coordinator, on the month's graph: reads that month's visits once and puts the counts right.

The words, help, What's new, setup tool, brochures, version, changelog and browser tests go in this pull request too.

---

## From the data layer's fixes (11 Dec 2026, 0.147.1; `claude/visits-data-final-read-fable.md`)
Read these before part 1; each is something a screen must say or do.
- **Who may read a note** (decision D1): where a pastor chooses a note's privacy, the **Team** line says that Team includes the person's
  named visitors (and so a Care Group leader who is also their named visitor, or the coordinator).
- **The second adult** (finding 9): Record a visit shows the reminder from `Visits.secondAdult(entry, person, today)` only – it is true
  when the entry says so, when the person is under 18, and when this phone doesn't know the person (a member's phone has no birth dates).
  Never work it out again in the screen. The entry's switch is always on for an under-18 (`Store.careSave` and a pastor's app set it).
- **Naming a visitor** (finding 12): `Store.careSave` puts a newly named visitor on the visitors' list itself. If it could not, the entry
  it resolves has `unlisted` (their ids): say so plainly ("… isn't on the visitors' list yet – ask the coordinator or a pastor").
- **The concern contacts** (decision D2): an Administrator who also has the Pastor role cannot change them or press "This list is right"
  (`Access.POSITIONS.careConcern.not` is `['pastor']`; the rules refuse it). Don't offer the buttons to them; say that a church whose only
  Administrator is a minister needs a second Administrator for this list.
- **Offline** (finding 7): on a computer ticked "shared or public", `Store.visitSave` refuses offline (it rejects with `offline` and the
  usual notice shows); on one's own phone the visit waits. Say nothing more.
- **Messages from a deletion request** (finding 4): `Store.purge` may show "Kept for safeguarding: a pastor must release it first." (a
  pastor who can see the entry) or "Anything a pastor has kept for safeguarding in Pastoral care stays until a pastor releases it." (anyone
  else – it says nothing about whether this person was on the list). They are shown as Store's other messages are, in English; give them
  words in the five languages when the screens are built, if Store's messages are translated by then.
- **Lists** (finding 13): flags come only while open, referrals only while new or contacted. A flag is dealt with by `Store.flagDone`
  (it closes it); a referral by `Store.referHandle`.
- **Left for the screens by the Architect's read:** a visit by someone not named on the entry (a Council member, a communion assistant) does
  not move the entry's next-due date – show it, and let the coordinator decide; `Store.careOpen` does not load a Council member's or staff
  member's own visits to someone (they see them in their own list); **the reason a visit was voided is seen by everyone who sees the visit**,
  so say so beside the box.


## Closing as "declined" (11 Dec 2026, 0.148.1; `claude/declined-consent-opus-prompt.md`)
"Asked not to be listed" (`declined`) deletes the entry, its visits, notes, needs and referrals 30 days later, so it is tied to consent.
- `Store.careClose(pid, 'declined')` records the consent as "no" (with `consentOn` and `consentBy`) in the same write; the rules accept
  "declined" only then. The screen does not set the consent itself.
- Unless `Visits.declineWarning(person, entry)` is false (never work it out in the screen) it rejects with code `needs-confirm` and
  `kind` `'member'` or `'check'` (0.148.2). Show the sentence for that `kind`, then call `Store.careClose(pid, 'declined', { confirmed: true })`
  on Confirm. `'member'` (an adult Church Partner still at the church):
  > This person is a current member. Closing their care as declined deletes their records after 30 days. Please check that they really want this.

  `'check'` (staff, a child, or someone this phone cannot tell about – on Basic access that is nearly everyone):
  > Closing this person's care as declined deletes their records after 30 days. Please check that this is really what they want.

  For a child (`familyRole === 'child'`, when the phone knows it) add "(or their parent or guardian)" after "they want". Buttons for both:
  **Cancel** and **Confirm** (Confirm is the main button). Whoever closes the entry confirms – a pastor, the coordinator or the deputy.
  Nothing is shown for someone known to have left or died, or known to be an Attender, Visiting Minister or Former member: it closes at once.
- It is a warning and a confirmation only: no second person, no reason box, and never a refusal – a person's own "no" is always honoured.
- Give the sentence and both buttons words in the five languages when the screens are built.
