# Library reviews and Most borrowed – for Sonnet: the `Store` functions as built

**Written by the Senior (Opus), 9 Dec 2026, with 0.142.5 (pull request #491).** Read with the design
(`library-ratings-design.md`, sections 1, 5, 8 and 10). The rules, the data layer and the counters are built and tested; you build
the screens (section 10). Don't change `firestore.rules`, `js/store.js`, `tests/fake-firebase.js` or `tests/rules*.mjs` – if a screen
needs something there, stop and hand it up. Nothing here is translated yet: every error below has an English message and a `code`;
show your own `T('…')` words by the code.

## Reading (no saves)

| Call | Gives | Notes |
| --- | --- | --- |
| `Store.libraryStats()` | `{ ratings: { b: { bookId: { s, c } }, last, at }, borrows: { n: { bookId: n }, since } }` | Synchronous, a copy. Live it arrives with the books (`Store.need('books')`); empty maps until then. `ratings.at` is a plain `'YYYY-MM-DD HH:MM'` that changes with every rating – the librarians' dot on the Reviews tab (compare with the time they last looked, kept on the device) |
| `Library.rating(stats.ratings, id)` | `{ avg, count }` | avg to one decimal; `{ 0, 0 }` unrated – show nothing then |
| `Library.rateScore(stats.ratings, id)` | a number | **Highest rated** sort (higher first); `-1` unrated, so unrated sort last |
| `Library.borrowed(stats.borrows, id)` | times lent | **Most borrowed** sort; 0 when never. "Counted since {month}" from `stats.borrows.since` |
| `Store.reviewsFor(bookId, fresh)` | promise → reviews, newest first | Not hidden; **librarians also get hidden ones** (`hidden: true`). Live: no question at all when nobody has rated the item (except for librarians), at most 50, kept for the visit (`fresh` asks again). Each: `{ id, bookId, personId, name, stars, text, at, hidden, hiddenBy?, hiddenAt?, hiddenWhy?, former? }`, times as plain strings |
| `Store.myReview(bookId, pid)` | promise → their own review or `null` | Hidden ones too. `pid` only for a shared sign-in ("Posting as …"); default the person using it. Call it when they tap **Write a review** (1 read), not when the page opens |
| `Store.reviewAllowed(pid)` | true / false | Synchronous: an adult on the active list, not a child, not under 18 by birth date. No **Write a review** button when false |
| `Store.isLibrarian()` | true / false | As the rules see it (shared sign-ins, "View as" a librarian) |
| `Store.reviewsLatest(more)` | promise → `{ reviews, more }` | Librarians' **Reviews** tab: the newest 20; `true` for the next 20 (**Load more**) |
| `Store.reviewsHidden()` | promise → hidden reviews | The tab's **Hidden** filter. Opening it deletes reviews hidden for more than 90 days (`Library.HIDE_DAYS`) – say so in its lead line |
| `Library.history(Store.list('loans'), bookId)` | `[{ id, name, visitor, out, back, state: 'out' \| 'back' \| 'lost' }]` | **Borrowing history**, newest first, librarians only (they hold the loans). Waiting and rejected requests are left out |

## Saving (each returns a promise; offline and "View as" reject with `'view only'` – Store already shows the usual message)

| Call | Does | Refused with `error.code` |
| --- | --- | --- |
| `Store.reviewSave(bookId, { stars, text }, pid)` | Posts or changes one's own review; the name comes from their record; the score moves with it. Resolves the review | `'words'` (no stars, or comment under 2 characters – check `Library.reviewOk` first), `'not-allowed'` (child, under 18, left), `'gone'` (item taken out), `'not-yours'`; a refusal by the database shows the usual "You don't have permission" toast |
| `Store.reviewDelete(id)` | The writer, or a librarian (logged by title). Not the writer while it is hidden (0.142.7) | `'not-allowed'`, `'hidden'` (their own hidden review, and they are not a librarian) |
| `Store.reviewHide(id, true, why)` / `Store.reviewHide(id, false)` | A librarian hides (why: note for the other librarians, up to 200 characters) or shows again. Logged by title | `'not-allowed'`, `'gone'` |

Editing a hidden review keeps it hidden (the writer sees "Hidden by a librarian"). While a review is hidden its writer can change
it but not delete it: a librarian can delete it, a deletion request under Privacy removes it, and it is deleted by itself after 90
days. So **no Delete button on one's own hidden review** (unless they are a librarian), and the message shown there reads: "A librarian
has hidden this review. You can change it, or ask a librarian to remove it. It is deleted after 90 days." The comment box: `Library.REVIEW_MAX` (1,000)
for the character count, `Library.reviewText` is how it will be saved. The notice's wording version is `Library.NOTICE` (1) – raise
it there if the words change. Show `text` through `esc()` with `data-own-words`; never as HTML.

`name === ''` with `former: true` means **A former member**.

## Already wired (nothing for you to add)

- Lending (`doLend`) counts one more time borrowed; approving a request counts it inside the approval; a rejected request never.
- A librarian's Library page fills and repairs the counts (`Store.borrowsCheck`, in `after`).
- **Same book** (combining two records): `Library.merge(…, Store.libraryStats())` keeps the record people rated and adds the counts.
  `m.reviewsHidden` is how many reviews of the other record will no longer show – **the dialog must say so before the librarian
  confirms** when it is more than 0 (that wording is yours; work it out with `Library.merge` on the pair before showing the dialog).
- Purging an item deletes its reviews. Marking as left, a death and the Bin take the name off; Privacy's own delete removes them;
  "Download everything held about this person" includes `libraryReviews`.

## Browser checks still to write (they need your screens)

From the design's list (`tests/app/records.js`): a member sees stars on the list, sorts by Most borrowed and Highest rated, posts after
seeing the notice, edits, deletes; a librarian hides one (the stars change), shows it again, deletes one, sees the Reviews tab and the
borrowing history; a member sees no history; a child sees no Write a review button; phone width (390px). The data-layer checks are
already there ("Library reviews, scores and times borrowed"), including that Home reads no `libraryStats` or `bookReviews`.


## Built (0.143.0, 9 Dec 2026)
The screens and words are built (`js/library-reviews-ui.js`, `css/library-reviews.css`, `js/mod-library.js`, `js/polish.js`, `js/sample-books.js`) with the browser checks in `tests/app/records.js` ("Library stars, reviews and the Reviews tab"). No change was needed to `Store`, the rules or the fake Firebase. Words for the other 21 languages: `library-ratings-words.md`. The What's new lines, tips and brochure sentences were drafted for the owner's approval before merging.
