# Handover: "View as librarian" (Opus)

**Model:** Opus. It needs `js/store.js` (the "View as" preview and what a previewing Administrator loads), which Sonnet may not edit
(`docs/architecture/MODELS.md`). Sonnet finished everything else in the Library work (0.136.0); this is the one part left.

## What the Rector asked
"Add a 'view as librarian' option." An Administrator who picks **View as** should be able to choose **Librarian** and see the
Library, Home (including the new **Library checks** card) and the Librarian tools the way a librarian sees them, read-only, like
the other View-as choices (nothing is saved; pastoral and medical notes stay hidden).

## What to change
1. `js/app.js`
   - add `'librarian'` to `VIEW_AS` (line ~57), to `viewLabel` (words: add `T('Librarian')` – there is already a Librarians line in
     `js/i18n/library.js`; add the singular to the same file and to `js/lang/st.js`), to `viewingAs`, to the `viewas` handler and its
     early-return check, and give `homeTags` the `librarian` tag while previewing as a librarian (so What's new and Did you know?
     show librarian lines).
   - A librarian is a Basic-access member who is named in `settings.librarianIds`, so previewing as one behaves like `attendee`/`member`
     for everything except the Library.
2. `js/store.js`
   - `Store.preview(role, careGroup, librarian)` plus a `previewLibrarian()` getter, like `previewCare`; add it to the audit text.
   - What a previewing Administrator loads (`Live.preview`, `extras()`, `lazyRefs`): when previewing as a librarian, load
     `loans:all`, `libraryChecks` and `libraryDuplicateIgnores`, as for a real librarian (today `extras()` skips them while previewing).
3. `js/mod-library.js`
   - `librarian()` (line 25) must return true while `S.previewLibrarian()` is set. Everything else already uses it.
   - No write may happen while previewing: `runChecks()` already stops when `S.preview()` is set, and `previewing()` blocks saves.
4. Tests: `tests/app/records.js` (View as → Librarian shows Librarian tools and the Library checks card; saving is blocked),
   and `tests/rules.test.mjs` / `tests/fake-firebase.js` only if reading rules change (they should not: a previewing Administrator
   already reads everything).
5. Version (fix, last number), What's new line, `docs/help/library.md` ("How do I see the library as a librarian does?"),
   `docs/CHANGELOG.md`.

## Things to know
- Part A (merged, 0.135.4) added `libraryChecks/summary`; Part B (0.136.0) added the Library checks card, Librarian tools,
  merge, Duplicates report and import fill – all in `js/library.js` / `js/mod-library.js`.
- The preview must never write `libraryChecks/summary`.
