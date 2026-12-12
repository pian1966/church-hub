# Pastoral care screens (5a): what the screens could not do without the data layer

Written by the Sonnet-tier session that built Part 1 (0.149.0). Nothing in `firestore.rules`, `js/store.js`, `js/visits.js` or
`tests/fake-firebase.js` was changed. These are the things the screens would like from them.

1. **Undo for pastoral care.** Care records are deliberately not in Version history (`History.COVER`), so the shared Undo bar cannot
   cover them. The screens carry a small Undo bar of their own (`#v-undo`, `VisitsParts.say` / `change`): it puts back the old values
   of an entry by calling `Store.careSave` again. Closing someone's care and recording a visit have no Undo (a visit can be marked
   "This was a mistake" instead). Decision wanted: keep it like this, or give the care data a short Undo in `Store`.
2. **Where someone is.** The rules allow only `home`, `hospital`, `carehome`, `church`, `phone`, `other`. The Record a visit screen also
   offers Work, Video call and Not known; they are stored as `other` (Video call also sets the kind to `video`). A real Work / Not known
   value would need the rules and `Visits` to know them.
3. **A draft of a visit that survives closing the page.** CLAUDE.md says data goes through `Store`, so the draft lives in memory only
   (`VisitsParts.V.draft`). A draft kept on the phone (without the note, which can be sensitive) would need a Store function.
4. **Not built in 5a** (handover items 3, 4, 7, 8, 9, 11, and the Team tab and Add from the paper list of 5b): My people, My group,
   the communion round, Copy for WhatsApp, the Seriously ill list, Settings → Pastoral care. Someone whose only job is
   `visits.ill` (the secretary) therefore does not yet see the Pastoral care page: its `show()` needs `record`, `list` or `concerns`.
5. **Deletion requests.** Done in 0.149.4: an Administrator is told, every time and whether or not the person was on the care list, what a pastor's safeguarding keeps (`PrivacyCareNote`, Privacy and the Bin).
6. **Messages.** `pc_` reminders are shown with their words from `Visits.sentence` (`VisitsUI.note`), derived from the person's entry
   on the reader's phone; a person who cannot see the entry any more gets "This is no longer needed."

## From 5b (0.150.0)
7. **The monthly return's counts.** A visitor's phone does not list visits, so the visits and calls boxes of the monthly return start empty
   (or from what is on the phone) and the visitor types them. A `Store` function that counts a visitor's own visits for the month would fill them in.
8. **Saved places** (Settings → Pastoral care) can be added and renamed but not removed: no `Store` function deletes a `visitPlaces` record.
9. **Seriously ill list.** It shows only the four things, but the phone of a secretary or Care Group leader still holds whole entries (`care:ill`)
   until the design's D3 trims what that list carries. The screen never shows more than the four things.
10. **Settings writes.** Settings → Pastoral care opens for Administrators (`visits.settings`). The coordinator reaches the same lists only through the Team tab.

## From 6 (0.151.0)
11. **Count again (the coordinator's recount) is not built.** No `Store` function reads one month's visits for the whole church (only `careOpen`, one person at a time) or writes `careTally`. A function that
    recounts a month from the visits and writes `careTally/<ym>` is needed; then the Reports tab can offer **Count again** (show the difference first, then an Undo bar).
12. **The Council report's three boxes and the fuel figure are not stored.** `Store.careMonthSave` writes `careMonth` and `careStats` for the same month only. They live on the page and go into the print or PDF, and the screen says "Nothing here is stored". A `Store` function (and a rule) for a small report document would let them be kept.
13. **`careTally/last` is keyed by person, not household.** `Store.visitSave` uses `people.householdId || pid`, but real people carry `familyId`. The screens fold by `familyId` (`VisitsOverview.lastDays`); the data layer should write `familyId` first.
14. **Church health lines** (`careLate`, `careLoad`, `careCheck`, `careReturn`, `careLeads`) are worked out only on an Administrator's phone that holds care entries. An Administrator who is not on the care team sees none of them. Counts come from `Visits.healthLines`.
15. **Council members cannot open the reports.** `show()` in `js/mod-visits.js` offers Reports to `visits.totals` only through the Pastoral care page; a Council member who is neither pastor nor coordinator has no way in. The Council report is a printout today.
16. **The PDF** is a small writer of our own (Latin-1, plain text blocks, no fonts to embed). Names in other scripts would be lost; it is meant for totals only.
17. **The map** uses OpenStreetMap tiles (attribution shown, newest 400 kept for offline). Households with no `address.lat`/`lng` are not on the map; there is no geocoding. Area-only mode uses `Visits.fuzz`.
18. **Translations** of the new words in isiZulu, isiXhosa and Sesotho were written by Claude and need a native reader. Demo data has no `careMonth` sample.

