# Pastoral care screens (5a): what the screens could not do without the data layer

Written by the Sonnet-tier session that built Part 1 (0.149.0). Nothing in `firestore.rules`, `js/store.js`, `js/visits.js` or
`tests/fake-firebase.js` was changed. These are the things the screens would like from them.

1. **Undo for pastoral care.** Care records are deliberately not in Version history (`History.COVER`), so the shared Undo bar cannot
   cover them. The screens carry a small Undo bar of their own (`#v-undo`, `VisitsParts.say` / `change`): it puts back the old values
   of an entry by calling `Store.careSave` again. Closing someone's care and recording a visit have no Undo (a visit can be marked
   "This was a mistake" instead). **Decided 12 Dec 2026: kept like this.** Care records stay out of Version
   history; the screens keep their own Undo bar. Closing has no Undo; a closed care can be reopened (item 11).
2. **Where someone is.** The rules allow only `home`, `hospital`, `carehome`, `church`, `phone`, `other`. The Record a visit screen also
   offers Work, Video call and Not known; they are stored as `other` (Video call also sets the kind to `video`). A real Work / Not known
   value would need the rules and `Visits` to know them.
   **Decided 12 Dec 2026: they stay saved as `other`;** the rules are not changed for them.
3. **A draft of a visit that survives closing the page.** CLAUDE.md says data goes through `Store`, so the draft lives in memory only
   (`VisitsParts.V.draft`). A draft kept on the phone (without the note, which can be sensitive) would need a Store function.
4. **Not built in 5a** (handover items 3, 4, 7, 8, 9, 11, and the Team tab and Add from the paper list of 5b): My people, My group,
   the communion round, Copy for WhatsApp, the Seriously ill list, Settings → Pastoral care. Someone whose only job is
   `visits.ill` (the secretary) therefore does not yet see the Pastoral care page: its `show()` needs `record`, `list` or `concerns`.
5. **Deletion requests.** Done in 0.149.4: an Administrator is told, every time and whether or not the person was on the care list, what a pastor's safeguarding keeps (`PrivacyCareNote`, Privacy and the Bin).
6. **Messages.** `pc_` reminders are shown with their words from `Visits.sentence` (`VisitsUI.note`), derived from the person's entry
   on the reader's phone; a person who cannot see the entry any more gets "This is no longer needed."

## From 5b (0.150.0)
7. ✅ **The monthly return's counts** (done 0.150.1). `Store.careMyCounts(ym)` asks for the visitor's own visits of the month
   (`createdBy` is them, `ym` is the month – a list the rules already allowed; nothing is kept on the phone), adds any visit still waiting
   on the phone, leaves out mistakes, and counts phone and video calls apart. `js/visits/mine.js` fills in a new return's two boxes (never
   one the visitor has typed in), shows how they were counted, and offers **Count again**; **Done** now sends a new return even if nothing
   was typed. A visit recorded by someone else that names the visitor in `by` is not counted (it is asked for by `createdBy` only, so no
   index is needed).
8. ✅ **Saved places** (done 0.150.1). `Store.placeRemove(id)` deletes a `visitPlaces` record and resolves its boxes, so the Undo bar puts it
   back with the same id (`Store.placeSave`); entries and visits that named it find it again. A remove button (bin, on the row) in Settings →
   Pastoral care, which says how many open entries named the place. The rules let only the pastors and the coordinator write places, though
   Settings → Pastoral care opens for Administrators: `visitPlaces` now also allows `admin()` (the one rule change, in the rules and their
   copy), and an Administrator's phone now loads the saved places (`plan()`), which it did not, so the list was empty for them.
9. **Seriously ill list.** It shows only the four things, but the phone of a secretary or Care Group leader still holds whole entries (`care:ill`)
   until the design's D3 trims what that list carries. The screen never shows more than the four things.
10. **Settings writes.** Settings → Pastoral care opens for Administrators (`visits.settings`). The coordinator reaches the same lists only through the Team tab.

## From 5c (0.150.1)
11. **Reopening a closed care.** `Store.careOpen` does not reopen anything: it fetches a person's visits and notes (the timeline). Before
   0.150.1 a closed care could not be reopened: "Add to the care list" saved over a closed entry the team's phone did not hold (it loads
   open entries only), losing its log and count, and refused if a pastor was keeping it. Now `Store.careSave(pid, { open: true, … })` on a
   closed entry reopens it (`Visits.reopen`: the level asked for, else the one it ended at; since and levelOn today; first, onTime, plan and
   the closing deleted; the last visit, follow-ups, consent, times and log kept; audit line "an entry was reopened"), and `Store.careFind(pid)`
   fetches a closed entry once when someone is picked, so the dialog becomes **Reopen their care** (with a second look when they had died or
   asked not to be listed – `Visits.reopenWarning`). On a person's page and in a closed entry: **Reopen their care**. No rule change.
12. **The Seriously ill list's own record (D3)** is still to do as its own step, after the rules' size allowance is raised (the compiled
   estimate was 247,749 of 250,000 after 5c).

## From 6 (0.151.0)
13. ✅ **Count again** (done 23 Dec 2026, `visits-screens-data-leftovers`). `Store.careRecount(ym)` reads the month's visits once and the two counts, and works
    out the month and each household's last visit (`Visits.recount`, mistakes left out); it writes nothing. The Reports tab shows the difference, then
    `Store.careRecountSave` writes it and `careRecountUndo` puts it back (both refuse with code `moved` when a visit was counted in between). For a
    household whose last visit was a mistake, that household's own visits are read too (`hh`, one question each). The team only; the rules already allowed it.
14. ✅ **The Council report's three boxes and the fuel figure** (done 23 Dec 2026): `Store.careCouncilSave(half, boxes)` keeps them in `careStats/council-<yyyy-1 or 2>`
    (`from`, `to`, `well`, `hard`, `ask`, `fuel`), box by box, as they are typed. The rules for `careStats` already allowed it: every pastor and the
    coordinator write, Council may read. A record of its own, so preparing a month's summary again never clears it.
15. ✅ **`careTally/last` is keyed by household** (done 23 Dec 2026): `Visits.household` (`familyId`, then `householdId`, then the person) is the one place. Dates kept under a
    person before that stay and are still read (`VisitsOverview.lastDays`); Count again tidies the ones it meets. As several people now share one date, the
    team's phones look before they write it, so a visit recorded late never puts it back (one read for each visit a pastor or the coordinator records).
15a. ✅ **Who leads a Care Group, on a phone** (done 23 Dec 2026): `Store.careWho().careLeads` is the church's list (`settings/careLeads`) on a pastor's phone, which now loads
    it (one read a start) so that Church health can compare it with the Care Groups; every other phone works it out from the Care Groups it
    holds. Before, Church health counted every leader as wrong and `Visits.leader()` always said no. Nobody reads more than the rules allowed already.
15b. ⬜ **Record a visit offers "the others in the household" by `householdId`** (`VisitsParts.household`), which real records don't carry, so it offers nobody. It should
    use `Visits.household`, as the overview does.
16. **Church health lines** (`careLate`, `careLoad`, `careCheck`, `careReturn`, `careLeads`) are worked out only on an Administrator's phone that holds care entries. An Administrator who is not on the care team sees none of them. Counts come from `Visits.healthLines`.
17. **Council members cannot open the reports.** `show()` in `js/mod-visits.js` offers Reports to `visits.totals` only through the Pastoral care page; a Council member who is neither pastor nor coordinator has no way in. The Council report is a printout today.
18. **The PDF** is a small writer of our own (Latin-1, plain text blocks, no fonts to embed). Names in other scripts would be lost; it is meant for totals only.
19. **The map** uses OpenStreetMap tiles (attribution shown, newest 400 kept for offline). Households with no `address.lat`/`lng` are not on the map; there is no geocoding. Area-only mode uses `Visits.fuzz`.
20. **Translations** of the new words in isiZulu, isiXhosa and Sesotho were written by Claude and need a native reader. Demo data has no `careMonth` sample.

