- ✅ **Library: a request to borrow can't be saved over by mistake any more, whatever copy of the app sends the save** (30 Dec 2026, branch and thread
  `library-final-lock`, Opus 5.6, effort high): how many copies of an item are on loan is kept on the item and in one small record of what is on loan.
  The database now refuses a librarian's change to the first unless the second is written to the same number in the same save, so a phone that has not
  heard of a request can't put an old number back (`outKept` in `match /books`; design `docs/architecture/handover/library-reads-design.md`, job 2). The app
  writes that record with every change, also with the catalogue pages switched off, and a librarian's first lend makes it where there is none. Asking to
  borrow is as before, from every copy of the app. A librarian's app from before 0.144.7 is refused when it lends until it is closed and opened again.

Roadmap:
- done: ⬜ Library: books saved whole
- done: ⬜ **Library: opening it costs one read per book, per person
- add under Phase 6 – Member app and extras: ⬜ Library: opening it again later in the visit, or another day, for 1 read (today 4: the catalogue's pages are fetched whole each time). `js/store.js` only, no rules; `docs/architecture/handover/library-reads-design.md` section 8
