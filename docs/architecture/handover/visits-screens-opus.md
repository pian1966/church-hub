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

