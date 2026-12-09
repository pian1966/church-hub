# Library reads, job 1: the `Store` functions as built – a note for Sonnet

*Written by the Senior (Opus), 9 Dec 2026, with job 1 of `library-reads-design.md` (pull request #505, 0.144.7). For section 14 of that design.*

- `Store.libraryPagesState()` → `{ on, mode ('pages' | 'books' | ''), pages, items, off, checked, full }`.
- `Store.onLibraryPages(fn)` → `fn({ kind: 'moved' | 'failed' | 'off' | 'checked', ok, pages, items, … })`. Use `moved` for the Administrator's short "done" message and `failed` for "Nothing has changed – the Library works as before". The move itself needs no button.
- `Store.libraryCatalogueCheck(true)` → **Check the catalogue** (Librarian tools). Resolves `{ added, fixed, dropped, out, full }` or `null` (offline, View as, not a librarian).
- `Store.libraryPagesOff()` → **Use the old way of loading** (Administrators). `Store.libraryPagesBuild()` turns the pages on again; resolves `{ ok, pages, items }`.
- `Store.libraryLend(bookId, loan, auditText)`, `Store.libraryReturn(loanId, note, damaged, auditText)`, `Store.libraryLost(loanId, auditText)`, `Store.libraryLoanPurge(loanId, auditText)`: each returns a promise. Refusals have `error.code`: `none` (every copy is on loan), `gone` (no longer in the library, or the loan was deleted), `done` (already returned); `error.message` is English for `T()`.
- `Store.booksPatch(items, auditText)` for any save of several items; `Store.setCovers([{ id, data }], auditText)` for several covers; `Store.put('books', …)` for one item, as before.
- Words still to translate (they reach the screen through `T(e.message)`): "This item is no longer in the library.", "This loan has been deleted.", "This item has already been returned.", "Only an Administrator can do this."
- The Speed check already counts `libraryCatalogue` (reads and list size); the line "Library: 701 items on 4 pages" can come from `libraryPagesState()`.
- Don't touch `firestore.rules`, `js/store.js`, `tests/fake-firebase.js` or the rules tests.
