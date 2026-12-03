# Library checks note – handover to Sonnet (Part B)

**Model:** Middle (Sonnet). Part A (Opus, 0.135.4) is done: the rules, the data layer and the rules tests. Don't change
`firestore.rules`, `plan()`/`extras()` in `js/store.js` or `tests/fake-firebase.js` – if Part B seems to need it, stop and hand it back up.
The full brief for Part B is the owner's prompt (project doc `library-librarian-tools-prompt.md`, Part B); this note is only what
Part A built and how to use it.

## What exists now

- **One record: `libraryChecks/summary`.** Read and written only by librarians (`settings.librarianIds`) and Administrators
  (`firestore.rules`, `match /libraryChecks/{id}`; any other id is refused).
- **Its shape** (nothing else is allowed, and all five of the first fields are required):

  | Field | Type | Limit |
  |---|---|---|
  | `checkedAt` | string, ISO time (`new Date().toISOString()`) | 10–40 characters |
  | `duplicateCount` | whole number | 0–999 |
  | `authorCount` | whole number | 0–999 |
  | `duplicates` | list of plain strings, one per possible duplicate, e.g. `"Mere Christianity · Mere christianity"` | at most 10, each ≤ 400 characters |
  | `authors` | list of plain strings, one per author group, e.g. `"C.S. Lewis · CS Lewis · C S Lewis"` | at most 10, each ≤ 400 characters |
  | `createdAt`, `updatedAt` | added by `Store.put` | ≤ 40 characters |

  The lists are flat strings (not maps) because Firestore rules can't check the inside of a list of maps. Join titles or names
  with `' · '`, and cut each line to 400 characters before saving.
- **Loading:** it is a normal Store list, `libraryChecks`. For an Administrator or a librarian (signed in as themselves, not
  "View as", with the Library switched on), `extras()` subscribes to it at sign-in. That costs one read, and never fetches the
  books. Read it with `Store.get('libraryChecks', 'summary')`, which gives `undefined` until the first save.
- **Saving:** `Store.put('libraryChecks', { id: 'summary', checkedAt, duplicateCount, authorCount, duplicates, authors })`.
  Give no audit text, since it is not about a person. It isn't versioned (not in `History.COVER`) and isn't in `GONE_LISTS`,
  so no `_at` is added.

## How to use it (Part B)

- Work the checks out only where the books are already loaded, which is the Library page after `Store.need('books')`. Use
  `L.duplicatePairs(books, ignored)` (leaving out pairs confirmed or merged as "same", as `duplicateDialog()` does) and
  `L.authorVariants(books, ignored)`. The counts are the full numbers; the lists hold only the first 10.
- Save when a librarian adds, edits or imports a book, merges, standardizes or ignores a suggestion, or opens the Library while
  `checkedAt` is more than 7 days old. **Don't write when nothing changed:** compare the counts and the two lists with what is
  stored first. Every write counts against the free daily allowance.
- **Home:** the "Library checks" card is shown to `L.isLibrarian(settings, me, isAdmin)` people only, and reads only the note.
  Never call `Store.need('books')` from Home.
- **"View as Librarian":** while previewing, `extras()` doesn't load the note, as with every other librarian-only list. The
  Administrator's own copy (loaded before they switched) stays in `Store.list('libraryChecks')`, so the preview card can show it.
  Nothing is saved while previewing (`Store` refuses it).
- **Demo:** the demo has an empty `libraryChecks` list. The first time the Library opens there, the checks run and save it,
  so the card shows on the next visit to Home.

## Tests

- `tests/rules.test.mjs`: "library: the Library checks note …" covers who may read and write it, the single id, the fields
  and the limits.
- The same rule is copied into `tests/fake-firebase.js` (`libraryChecks`) for the browser tests.
