# Library: most borrowed, star ratings with comments, and borrowing history – the design

**Written by the Architect (Fable), 9 Dec 2026. A design only: nothing is built and no code, rule or test was changed.**
**Status 9 Dec 2026: rules and data built (0.142.5, 0.142.7); screens and words built (0.143.0).**
**The owner answered the questions the same day (section 2); the design below already follows his answers.**
The owner's decisions and the eight points to settle are in the project note `claude/library-ratings-popularity-plan.md`.
Checked against `main` at 0.142.4 (`js/library.js`, `js/mod-library.js`, `js/store.js`, `firestore.rules`, `docs/POPIA.md`).

Who does what next (`docs/architecture/MODELS.md`):

| Step | Who | What |
| --- | --- | --- |
| 1 | **The owner** | Done 9 Dec 2026 – his answers are in section 2 |
| 2 | **Senior (Opus), high effort, fresh chat** | Section 9: rules, data layer, counters, rules tests. Prompt in section 13 |
| 3 | **Architect (Fable), short** | Reads Opus's rules diff before the owner publishes it (section 12 says what will be checked) |
| 4 | **Middle (Sonnet), fresh chat** | Section 10: the screens, five languages, What's new, help page, version, changelog |

---

## 1. In plain English (for the owner)

**What people will get**

- **Most borrowed.** The Library's "Sort by" row gets **Most borrowed** and **Highest rated**. Each book shows how many times it
  has been borrowed.
- **Stars and comments.** Any adult who is signed in can give a book one to five stars with a comment. Before posting they are told
  plainly that their full name, stars and comment will be shown to others. They can change or delete their review at any time.
  One review per person per book.
- **Librarians keep it tidy.** A librarian can **hide** a comment (kept, but only the librarians and the writer still see it, marked
  "Hidden") or **delete** it (gone). Librarians get a **Reviews** tab showing the newest reviews so nothing slips past them.
- **Borrowing history.** On a book's page, librarians see who borrowed it and when.

**What I settled (the eight points in the note)**

1. One review per person per book – yes. The writer can edit or delete it.
2. A hidden comment's **stars stop counting** until a librarian shows it again. What counts is exactly what readers can see.
3. Children: they see the stars and reviews but **cannot post** in this first version (the owner's answer 1).
4. When someone leaves or dies, their reviews **stay, with the name taken off** ("A former member"); when a person asks for
   their information to be deleted, their reviews are **removed** (the owner's answer 3).
5. Reads: the scores are kept in **two small records beside the books**, not inside each book (the reason is in section 3).
   Opening the Library costs 2 more reads than today. Comments load only when a book that has some is opened.
   Nothing new loads outside the Library.
6. Returned loans are kept only for a year, and members cannot see other people's loans, so the borrow count is a **counter**,
   raised when a librarian lends a book or approves a request. It starts from the loans still on record (about a year back).
7. Two people rating at the same moment cannot spoil the average: the database itself does the adding, and the security rules
   refuse any rating that does not move the score by exactly the right amount. Section 6 says what the rules can and cannot check.
8. Borrowing history: librarians see **names and dates for the loans still on record** (out now, or returned in the past year –
   exactly what they can already see in Reports today), and the all-time count after that. Nothing new is kept, and nobody new
   sees it. Everyone else sees only the count.

**Things I found on the way** (section 11): existing weak spots worth fixing, one of them about the 50,000 reads a day.

## 2. The owner's decisions (answered 9 Dec 2026)

Numbers 1 to 3 change who sees or may do what, which is why they were his to make.

1. **Children and under-18s: read only.** They see the stars and reviews but cannot post (a full name shown to the whole church
   needs a parent's or guardian's consent, POPIA s35). A parent's switch, shown as first name and initial, may come later.
2. **Attendees follow the existing switch.** Where a church has switched off "See the names of Church Partners", attendees see
   the stars and how many ratings, but not the reviews. With the switch on (the usual setting) they see reviews like everyone
   else. Attendees can post either way.
3. **When someone leaves or dies: the review stays, without the name** – shown as "A former member", its stars still counting.
   This was not the Architect's recommendation (a comment can identify its writer, who can no longer take it down), so two
   things go with it, both agreed: the notice says so before anyone posts, and **when a person asks for their information to
   be deleted (Privacy), their reviews are removed.** A librarian can also delete any review when asked.
4. **Borrowing history: names and dates** for loans still on record (a year after return, as librarians already see in
   Reports), then only the count.
5. **The notice people see before posting** (approved; the last sentence follows from answer 3):
   > Your full name, your stars and your comment will be shown to everyone who signs in to Church & Trellis at {church}.
   > You can change or delete your review at any time. A librarian may hide or remove a review that is unhelpful or inappropriate.
   > If you leave the church, your review stays but your name is taken off it.

   The Post button itself reads **Post with my name**.

Settled without asking, but say so if you disagree: a review needs both stars and a comment (2 to 1,000 characters); a hidden
review's stars do not count; the writer of a hidden review sees "Hidden by a librarian" on their own review but gets no message;
"Most borrowed" counts from the loans still on record when the feature is switched on (about a year back), not from the very beginning.

---

## 3. Where the numbers live, and why not on the book

The note asked for the average, the number of ratings and the borrow count to sit on the book record so the list shows them for
free. The aim is right; the place is not safe today:

- **Every librarian save rewrites the whole book.** `Store.put('books', …)` ends in `doc.set(whole record)` (`Live.put` →
  `write()`), from 17 places in `js/mod-library.js` (edit, lend, return, repair, damage, lost, merge, import, summaries,
  author standardising). Seven of them first pass the record through `Library.book()`, which keeps only the fields it knows –
  it already drops `lastClaimId`. A counter on the book would be wiped, or put back to an old value, by the next librarian save.
- **Older copies of the app.** A phone still running the version before this feature would do the same, and there is no
  "you must update first" check between the rules and the app. Rules can only accept or refuse a whole save: refusing would
  break lending for that librarian; accepting would wipe the numbers.
- **Undo and Version history** cover `books` (`History.COVER`). "Put back" on a book would restore old counters.

So the numbers go in a new, tiny collection, `libraryStats`, loaded with the books and only with the books. Existing book saves,
merges, imports, history and older app versions are untouched, and the rules can then guarantee the rating totals outright
(section 6). The price is 2 reads when the Library opens.

## 4. Data shape

Nothing existing changes shape. Three additions.

### 4.1 `bookReviews/{personId}~{bookId}` – one review

| Field | Type | Notes |
| --- | --- | --- |
| `bookId`, `personId` | string | The id is `personId + '~' + bookId`, so one review per person per book. Ids are letters and digits (`uid()`), never `~` |
| `name` | string, 1–100 | The writer's full name **as the rules read it from their own record**: preferred name (or first name) and surname, trimmed – as `H.name()` and loans write it. Nobody can post under another name. A copy, so it shows without the reader loading `people` |
| `stars` | whole number 1–5 | |
| `text` | string, 2–1,000 | Plain text. Screens show it through `esc()` with `data-own-words` – never as HTML, never sent to AI |
| `agreed` | `true` | They pressed "Post with my name" under the notice |
| `notice` | whole number | Which wording of the notice they saw (starts at 1; raise it if the words change) |
| `at` | server time | Set by the database on posting and on each edit by the writer (`request.time`), so it cannot be back-dated |
| `hidden` | true / false | Always present; `false` when posted. Only a librarian changes it |
| `hiddenBy`, `hiddenAt`, `hiddenWhy` | person id, server time, string up to 200 | Present only while hidden. `hiddenWhy` is a note for the other librarians |
| `former` | `true` | Present only once the writer has left or died: `name` is then empty and screens show "A former member". The stars and words stay and still count. `personId` stays on the record (never shown) so that a later request to be deleted can still find it |

A review **counts** when it exists and `hidden == false`.

### 4.2 `libraryStats/ratings` – the scores (one record)

```
{ b: { <bookId>: { s: <sum of the stars that count>, c: <how many count> }, … },
  last: <id of the review this change goes with>,
  at:   <server time of this change> }
```

The average is `s / c`, worked out on the phone. Keeping the sum and the count (not the average) keeps the sums exact.
`last` works like `books.lastClaimId` and the petty-cash tin's `lastEntry`: it tells the rules which review to check the change against.
`at` lets a librarian's phone show a dot on the Reviews tab when something changed since they last looked – at no cost.

### 4.3 `libraryStats/borrows` – times borrowed (one record)

```
{ n: { <bookId>: <times lent> , … }, since: 'yyyy-mm-dd', updatedAt }
```

`since` is the date of the oldest loan on record when counting started ("Counted since March 2026").
Only librarians write it. A missing book means 0.

Size: about 50 bytes a book in each record. Each has room for roughly 10,000 to 20,000 titles before Firestore's limits (1 MB,
40,000 index entries a record) come near – far beyond a church library. If a church ever gets there, split by first letter.

### 4.4 Pure helpers (`js/library.js`, tested in `tests/library.test.js`)

`reviewId(personId, bookId)` · `review(d)` (tidies a review for saving: trims, clamps stars 1–5, cuts text at 1,000) ·
`counts(r)` · `rateMove(before, after)` → `{ s, c }` (what the change does to the score) · `rating(stats, bookId)` →
`{ avg, count }` · `rateScore(stats, bookId)` (for sorting, below) · `borrowed(stats, bookId)` · `borrowFix(nMap, loans)` →
the corrections needed · `mayReview(person, today)` (an adult on the active list) · `history(loans, bookId)` (rows for the
librarians' history, newest first) · `leftShelf(loan)` (a loan that really left the shelf: not `pending`, not `rejected`).

## 5. How each feature works

### 5.1 Most borrowed, highest rated (sorting)

- `borrows.n[bookId]` goes up by one, using the database's own `increment(1)`, when a loan becomes real: a librarian lends
  (`doLend` in `js/mod-library.js`), or a librarian approves a request (`Live.verifyLibraryLoan`, inside its transaction).
  **Not** when a member asks (so nobody can push a book up the list by asking), and not for a rejected request.
  Purging a loan, marking it lost or returning it never lowers the count.
- **Starting numbers and self-repair – one routine.** Whenever a librarian's Library page has the loans and the stats,
  `Library.borrowFix` compares each book's count with the loans still on record for it that left the shelf. A count lower than
  those loans is raised to match, in one save. On day one that fills every count from the past year's loans; afterwards it
  quietly repairs a count missed by an older copy of the app or a failed save. It never lowers a count (loans are removed after
  a year; the count is not).
- **Merging two records** ("Same book"): the kept record's count becomes the two added together (librarian save).
- Sort buttons: **Most borrowed** – `n` highest first, never-borrowed books last, then by title. **Highest rated** – by
  `rateScore = (s + 7) / (c + 2)` (the same as mixing in two imaginary 3.5-star ratings), so one lone 5-star does not outrank a
  book with twenty ratings averaging 4.6; unrated books last. The stars shown are always the true average.
- Both sorts use records already on the phone: **no reads**.

### 5.2 Reviews

**Posting or editing** (the writer; needs a connection – tell the person kindly when offline):

1. The form shows the notice (section 2, number 5), five stars, the comment box and **Post with my name**. For a shared sign-in
   it says whose name: "Posting as {name}".
2. `Store.reviewSave` runs one transaction: read the writer's own review (if any), then write the review and
   `libraryStats/ratings` together – `b.<bookId>.s` and `.c` changed with `increment(…)` by `Library.rateMove(before, after)`,
   plus `last` and `at`. Use `set(…, { merge: true })` so the first ever rating creates the record, and
   `new FieldPath('b', bookId, 's')` rather than a dotted string.
3. The rules check the sums (section 6). If two people rate at once both land, because `increment` is applied by the database,
   not worked out on the phone. If the writer's own review changed elsewhere in the meantime, the transaction runs again with the fresh copy.

**Reading** (when a book's page opens – `bookInfoDialog`):

- Stars and count come from the stats: no read.
- If the book has no ratings and the reader is not a librarian: **no query at all**.
- Otherwise one `get()` (not a listener): `where('bookId', '==', id).where('hidden', '==', false).limit(50)`, sorted newest
  first on the phone. Two "equals" filters need no special index, so the owner has nothing to click in the Firebase console.
  Librarians leave out the `hidden` filter and see hidden ones marked.
- The reader's own review, when it is not in that list (none yet, or hidden): looked up only when they tap **Write a review**
  – `where('bookId', '==', id).where('personId', '==', me).limit(1)`. The form then opens filled in, and says so if it is hidden.
- Kept in memory for the visit, so reopening the same book costs nothing.

**Hiding and deleting** (librarians):

- Hide: `hidden: true` with who, when and an optional note; the score drops by that review's stars in the same write. Show
  again: the reverse. Delete: the review goes and, if it was counting, so do its stars.
- The writer still sees their hidden review ("Hidden by a librarian") and may change it, but **not delete it** while it is hidden
  (otherwise deleting and posting again would undo the hiding – tightened 9 Dec 2026 after the Architect's final read, agreed by the
  owner). A librarian can delete it, a deletion request under Privacy removes it, and it is deleted by itself after 90 days (below).
  Editing does not un-hide it; the librarians see it again on their Reviews tab because its `at` is new.
- Each hide, show-again and delete by a librarian is written in the audit log by title ("Hid a review of 'Knowing God'") –
  no names, as with library reminders.
- **Reviews tab** (librarians only): the newest 20 (`orderBy('at', 'desc').limit(20)`, "Load more" for the next 20), and a
  **Hidden** filter (`where('hidden', '==', true)`). When the Hidden list is loaded, reviews hidden for more than 90 days are
  deleted (a new `Library.HIDE_DAYS`), so hidden words are not kept for ever.

**Books that change**

- Taken out of the library (`removed`): its reviews stay, unseen, and return with it if it is put back. No new review on a removed book.
- Purged for good: its reviews are deleted in the same go (the rules let a librarian delete a review whose book is gone
  without touching the score; the leftover line in `ratings` is harmless and never shown).
- "Same book" (merge): reviews do **not** move – a librarian cannot write a review in someone else's name. `Library.merge`
  should therefore prefer to keep the record that has ratings; if both have some, the dialog says how many reviews will no
  longer show, before the librarian confirms.

**People who change**

- **Marked as left, recorded as having died, or deleted for good from the Bin:** `Store.reviewsUnname(personId)` finds their
  reviews (`where('personId', '==', id)`) and takes the name off each (`name: ''`, `former: true`). Nothing else changes and
  the score does not move. Called from `archive` and the death record in `js/people/edit.js` and from `deleteForever` in
  `js/people/bin.js`.
- **The person asks for their information to be deleted** (the Privacy page's `erase` action in `js/mod-privacy.js`):
  `Store.reviewsForget(personId)` deletes each review with its score move. `erase()` is also what the Bin calls for someone
  with roster or leave history, so it needs to be told which it is (for example `erase(p, true)` from the Privacy page only).
- Safety net: when an Administrator opens a book, any review whose writer is no longer an active person, and still shows a
  name, has the name taken off then (Administrators already hold the people list, so it costs nothing).
- Someone who comes back (marked as left by mistake, or returns): their reviews stay "A former member" until they edit them,
  which puts their name back.
- A duplicate person merged into another: the old record's reviews stay until that record is deleted; the person can write afresh.
- A changed name (marriage, a correction): the review shows the old name until the writer next edits it. Accepted for now.
- "Download everything held about this person" (`exportPerson` in `js/people/profile.js`) includes their reviews.

### 5.3 Borrowing history (librarians)

On the book's page, librarians see **Borrowing history**: for each loan still on record – date out, date back (or "Out now",
"Lost"), the borrower's name ("Visitor" marked) – newest first, then "Borrowed n times since {date}. Names are kept for a year
after an item comes back." Built by `Library.history(loans, bookId)` from loans the librarian's phone already holds:
**no reads, no rule change, nothing new stored, nobody new sees anything.** Waiting and rejected requests are left out.
Everyone else sees only "Borrowed n times".

## 6. Security rules – sketch

> **Changed 24 Dec 2026 (thread `library-stars-simpler`): the proof of the averages has been taken out,** by the owner's decision, to
> make room in the rules (design: the project document `claude/library-room-and-lock-design-fable.md`, sections 2 to 5). Everything about
> who may post, change, hide, show, delete and read a review stays as below. Gone: `moved` and `rateMove` with their helpers, "How the two
> halves lock together", and the promise under "They **can** guarantee" that `s` and `c` are exactly the sum and number of the reviews.
> In their place (`okStars`): one write may change one item's score, the item named in `last` (`personId~bookId`, or `fix~bookId` for a
> repair), to exactly two whole numbers, with the server's time and nothing else in the record. The apps keep the sum right: a review and
> its score are still saved together, the phone that opens an item's reviews puts a wrong score right (`Live.scoreFix`), and the full
> catalogue check recounts every item (`scoresRecount`). So there is now a repair door, and a score changed by hand mends itself.

For Opus to finish and test; the emulator is the judge. Plain keyboard characters only. Helper functions go **inside** the two
`match` blocks (the file has 125 top-level functions; Firebase refuses too many and `tests/access.test.js` counts them).
At most 10 `let` lines in a function, and at most 10 document look-ups per write (20 per transaction) – count them.
`librarian()`, `anyone()`, `mine()`, `isMe()`, `may()`, `attendee()`, `attendeeCan()` are the existing helpers.

```
// ---------- the Library: reviews and scores ----------
match /bookReviews/{rid} {
  function ratingsPath() { return /databases/$(database)/documents/libraryStats/ratings; }
  function was() { return exists(ratingsPath()) ? get(ratingsPath()).data.get('b', {}) : {}; }
  function now() { return existsAfter(ratingsPath()) ? getAfter(ratingsPath()).data.get('b', {}) : {}; }
  function val(r) { return r != null && r.hidden == false ? r.stars : 0; }
  function one(r) { return r != null && r.hidden == false ? 1 : 0; }
  // Every change to a review moves its book's score by exactly the right amount, in the same write
  function moved(bid, before, after) {
    return now().get(bid, {}).get('s', 0) == was().get(bid, {}).get('s', 0) + val(after) - val(before)
        && now().get(bid, {}).get('c', 0) == was().get(bid, {}).get('c', 0) + one(after) - one(before);
  }
  function bookPath(bid) { return /databases/$(database)/documents/books/$(bid); }
  function bookGone(bid) { return !existsAfter(bookPath(bid)); }
  // The writer: an adult on the active list, under their own full name as their record has it
  function okWriter(pid, name) {
    let p = get(/databases/$(database)/documents/people/$(pid)).data;
    let first = p.get('preferredName', '') != '' ? p.preferredName : p.get('firstName', '');
    return p.get('familyRole', '') != 'child' && p.get('active', true) != false
      && name == (first + ' ' + p.get('lastName', '')).trim();
  }
  function okReview(d) {
    return d.keys().hasOnly(['bookId', 'personId', 'name', 'stars', 'text', 'agreed', 'notice', 'at',
                             'hidden', 'hiddenBy', 'hiddenAt', 'hiddenWhy', 'former'])
      && rid == d.personId + '~' + d.bookId
      && d.stars is int && d.stars >= 1 && d.stars <= 5
      && d.text is string && d.text.size() >= 2 && d.text.size() <= 1000
      && d.name is string && d.name.size() <= 100 && (d.name.size() > 0 || d.get('former', false) == true)
      && d.agreed == true && d.notice is int && d.hidden is bool;
  }
  function seesNames() { return !attendee() || attendeeCan('names'); }        // the owner's answer 2
  function goneOrLeft(pid) {
    let ref = /databases/$(database)/documents/people/$(pid);
    return !exists(ref) || get(ref).data.get('active', true) == false;
  }

  allow read: if (anyone() && resource.data.hidden == false && seesNames())
    || mine(resource.data.personId) || librarian() || may('people');
  // "I have not reviewed this yet": the transaction that posts a review first looks for the writer's own, which may not exist
  allow get: if resource == null && anyone() && isMe(rid.split('~')[0]);

  allow create: if anyone() && isMe(request.resource.data.personId) && okReview(request.resource.data)
    && request.resource.data.hidden == false
    && !request.resource.data.keys().hasAny(['hiddenBy', 'hiddenAt', 'hiddenWhy', 'former'])
    && request.resource.data.at == request.time
    && okWriter(request.resource.data.personId, request.resource.data.name)
    && exists(bookPath(request.resource.data.bookId))
    && get(bookPath(request.resource.data.bookId)).data.get('removed', '') == ''
    && moved(request.resource.data.bookId, null, request.resource.data);

  // The writer: stars and words only. A hidden review stays hidden. (Someone who has come back gets their name back.)
  allow update: if mine(resource.data.personId) && okReview(request.resource.data)
    && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['stars', 'text', 'name', 'notice', 'at', 'former'])
    && !('former' in request.resource.data)
    && request.resource.data.at == request.time
    && okWriter(resource.data.personId, request.resource.data.name)
    && moved(resource.data.bookId, resource.data, request.resource.data);

  // A librarian: hide, or show again - nothing else
  allow update: if librarian()
    && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['hidden', 'hiddenBy', 'hiddenAt', 'hiddenWhy'])
    && request.resource.data.hidden is bool
    && (request.resource.data.hidden
        ? (isMe(request.resource.data.hiddenBy) && request.resource.data.hiddenAt == request.time
           && request.resource.data.get('hiddenWhy', '') is string && request.resource.data.get('hiddenWhy', '').size() <= 200)
        : !request.resource.data.keys().hasAny(['hiddenBy', 'hiddenAt', 'hiddenWhy']))
    && moved(resource.data.bookId, resource.data, request.resource.data);

  // The writer has left or died: the name comes off, nothing else (the stars and hidden cannot change here, so the score stays)
  allow update: if may('people') && goneOrLeft(resource.data.personId)
    && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['name', 'former'])
    && request.resource.data.name == '' && request.resource.data.former == true;

  // Delete: the writer, but not while it is hidden (tightened 9 Dec 2026); a librarian; or whoever may edit people, once the
  // writer has left or been deleted (a person's own request to have their information deleted)
  allow delete: if ((mine(resource.data.personId) && (resource.data.hidden == false || bookGone(resource.data.bookId)))
      || librarian() || (may('people') && goneOrLeft(resource.data.personId)))
    && (bookGone(resource.data.bookId) || moved(resource.data.bookId, resource.data, null));
}

match /libraryStats/{doc} {
  allow read: if anyone();
  allow delete: if false;

  // ratings: changes only together with the one review named in `last`, and only by what that review's change is worth
  function val(r) { return r != null && r.hidden == false ? r.stars : 0; }
  function one(r) { return r != null && r.hidden == false ? 1 : 0; }
  function rateMove() {
    let d = request.resource.data;
    let path = /databases/$(database)/documents/bookReviews/$(d.last);
    let before = exists(path) ? get(path).data : null;
    let after = existsAfter(path) ? getAfter(path).data : null;
    let bid = after != null ? after.bookId : before.bookId;
    let prev = resource == null ? {} : resource.data.get('b', {});
    let next = d.get('b', {});
    return d.keys().hasOnly(['b', 'last', 'at']) && d.at == request.time && d.last is string
      && before != after                                   // the review really changes in this write
      && next.diff(prev).affectedKeys().hasOnly([bid])     // no other book's score is touched
      && next.get(bid, {}).keys().hasOnly(['s', 'c'])
      && next.get(bid, {}).get('s', 0) == prev.get(bid, {}).get('s', 0) + val(after) - val(before)
      && next.get(bid, {}).get('c', 0) == prev.get(bid, {}).get('c', 0) + one(after) - one(before)
      && next.get(bid, {}).get('c', 0) >= 0 && next.get(bid, {}).get('s', 0) >= 0;
  }
  allow create, update: if doc == 'ratings' && anyone() && rateMove();

  // borrows: librarians only
  allow create, update: if doc == 'borrows' && librarian()
    && request.resource.data.keys().hasOnly(['n', 'since', 'updatedAt'])
    && request.resource.data.n is map
    && request.resource.data.get('since', '') is string && request.resource.data.get('since', '').size() <= 10;
}
```

A sketch: it has not been run. For Opus to settle by testing: whether `get()` on a record that does not exist gives nothing
or an error (hence the `exists()` guards); that `request.resource` already shows the result of `increment` and of the server
time; and the look-up count, which is close to the limit on two paths (posting: about 9 in the review's own check; a Pastor's
tidy-up delete: about 10) – trim it, for example by dropping an `exists()` where the record must be there.

**How the two halves lock together.** Who may change a review is decided on the review (`bookReviews`). The score
(`libraryStats/ratings`) does not ask who you are, only "does this change equal what the named review's change is worth?".
A review cannot change without its score move (`moved`), and the score cannot move without its review (`rateMove`). Two
reviews of one book in a single write are refused (one `last`); the app never does that.

**No change** to the rules for `books`, `loans`, `covers`, `libraryChecks` or `libraryPolicy`.

### What the rules can and cannot check

They **can** guarantee:

- One review per person per book, written only by that person, under the name on their own record, by someone who is not a
  child record and is on the active list, on a book that is in the library.
- Starting from nothing, each book's `s` and `c` are **exactly** the sum and number of its reviews that count – for every
  write by anyone, librarians and Administrators included. Nobody can type an average in.
- Only librarians hide or show; a writer cannot un-hide their own review, nor delete it while it is hidden; nobody can back-date a review.
- Who reads what: everyone signed in reads reviews that are not hidden (attendees only where they may see names); the
  writer reads their own; librarians (and those who may edit people, for tidying) read all.

They **cannot**:

- **Count.** The guarantee holds step by step from an empty start, so never add or edit reviews or the `ratings` record by
  hand in the Firebase console – that is the one way to make the average wrong, and there is deliberately no "repair" door.
- Judge what a comment says. That is the librarians' job, after posting (there is no approval step, as decided).
- Know someone's age when their record is not marked as a child (the birth date lives in `details`, which the review rule
  does not read). The screen also refuses anyone whose own birth date says under 18.
- Tell that two person records are one human being (a duplicate could post twice).
- Check the **borrow counts**: only librarians can write them, but there is nothing older than a year to check them against.
  They are a helpful number, not an audited one.
- Filter a list. A member's query must itself say `hidden == false`, or the whole query is refused.

One small thing to know: `ratings.last` names the review that changed most recently (a person id and a book id, no words),
and everyone signed in can read that record. It can therefore show that a person's review of a book was just hidden or
deleted – though not what it said – until the next rating replaces it. Accepted; say so in `docs/POPIA.md`.

## 7. Read cost (free plan: 50,000 a day)

| When | New reads | Notes |
| --- | --- | --- |
| Signing in, Home, any page but the Library | **0** | `libraryStats` is asked for only inside `need('books')`. No new Home card |
| Opening the Library | **+2** | The two stats records, beside today's 701 books (unchanged) |
| Library open while someone rates or a book is lent | +1 each time | The changed stats record arrives again (about 35 KB at most) |
| Sorting by Most borrowed or Highest rated | 0 | |
| Opening a book with no ratings (not a librarian) | 0 | No query is sent |
| Opening a book with ratings | 1 to 50 | One per review shown; a second look in the same visit is free |
| Tapping Write a review | 1 | Looks for the person's own review |
| Posting, editing or deleting a review | about 6, and 2 writes | 1 in the transaction, the rest are the rules' own look-ups (access entry, person, book, stats), which Firebase also charges |
| Librarians' Reviews tab | up to 20 a page | Only when opened |
| Borrowing history | 0 | From loans the librarian already holds |
| Counting a loan | 0 reads, 1 write | |

A busy day – 30 people open the Library, 20 rated books are opened with three reviews each, 5 reviews are posted, a librarian
checks the Reviews tab twice – adds about **200 reads**. The 30 Library openings themselves are 21,000 (see finding F3).

## 8. POPIA

To go into `docs/POPIA.md` under "Library" when built (Sonnet, from these lines):

- **What is new:** a review – the writer's full name, their stars, their comment, and when. Nothing else.
- **Purpose:** helping one another choose what to read. **Basis:** consent – the person chooses to post after a notice that
  says who will see their name; the review records that they agreed and which wording they saw (`agreed`, `notice`).
  Withdrawing is deleting the review, which they can do themselves at any time.
- **What someone reads can say something about them** (the existing Library note), and in a church a comment may show what
  they believe. Here it is the person's own choice to make it known. Who borrowed what stays as private as before.
- **Who sees it:** everyone signed in at that church (attendees only where the church lets them see names); never the public
  website, never another church, never AI, never the office. Hidden reviews: the librarians and the writer.
- **Children:** no reviews from a child's record (rules), nor from anyone the app knows to be under 18.
- **How long:** while the book is in the catalogue. When the writer is marked as left or has died, the name is taken off and the
  stars and words stay as "A former member" – they were told so in the notice before posting. Removed when the writer deletes
  it, when they ask for their information to be deleted, when the book is purged, and 90 days after being hidden.
- **After the name is off** the review still carries the writer's person id (never shown on a screen) so that a later request to
  be deleted can find it, and the words themselves may still point to who wrote them. So it is nameless, not anonymous: a
  request to delete it is always honoured, by the person's deletion under Privacy or by a librarian deleting that review.
- **Their rights:** see it (it is on the book, and in "everything held about them"), correct it (edit), delete it (themselves, or on request).
- **Librarians' actions** on a review are in the audit log by book title, without names.
- **Borrow counts** are a number per book, not personal information. **Borrowing history** shows librarians nothing they cannot
  already see, and keeps nothing longer than today's one year.

## 9. Opus must do (rules, data layer, counters, tests)

Anything in `firestore.rules`, `js/store.js`, `tests/fake-firebase.js` or `tests/rules*.mjs` is Opus's alone (`MODELS.md` rule 1).

1. **Rules:** the two `match` blocks of section 6, finished and proved on the emulator. `tests/access.test.js` still passes.
2. **The copy for the browser test:** `bookReviews` and `libraryStats` in the POLICY of `tests/fake-firebase.js`, behaving the same.
3. **`js/store.js`:** `bookReviews` and `libraryStats` in the collection lists; `libraryStats` added to `lazyRefs('books')`
   for everyone (so it loads with the books and never otherwise). New functions, live and demo (names are suggestions):
   `reviewsFor(bookId)`, `myReview(bookId)`, `reviewSave(bookId, { stars, text })`, `reviewDelete(id)`,
   `reviewHide(id, hidden, why)`, `reviewsLatest(after)`, `reviewsHidden()`, `reviewsForget(personId)`,
   `reviewsDropBook(bookId)`, `borrowCount(bookId)` (the `increment`), `borrowsFix(changes)`.
   Reviews are fetched with `get()`, counted in Speed check (`took`), never listened to. None of this may wait offline
   (`Offline.WAIT` unchanged); `blocked()` and "View as" stop writes as elsewhere. Server times become plain date strings before a screen sees them.
4. **Counting loans:** `increment(1)` in `Live.verifyLibraryLoan` when approved (inside the transaction), and from the lend
   path; the merge adds the two counts. Opus adds the one-line calls in `js/mod-library.js` where a save needs them
   (`doLend`, `duplicatemerge`, `purgeconfirm`), or gives Sonnet a single `Store` call to place.
5. **Pure helpers** that the data layer depends on (section 4.4) in `js/library.js`, with tests; `Library.merge` preferring the rated record.
6. **People who leave, and people who ask to be deleted** (section 5.2 "People who change"): `reviewsUnname` from `archive` and
   the death record (`js/people/edit.js`) and from `deleteForever` (`js/people/bin.js`); `reviewsForget` only from the Privacy
   page's own delete action (`js/mod-privacy.js`) – both **after** the person's own record is saved, because the rules refuse
   while the writer still counts as active; reviews in `exportPerson` (`js/people/profile.js`).
7. **`docs/POPIA.md`** "Library" and **`docs/ARCHITECTURE.md`** "Library": the data and rules part.
8. Hand the owner **both rules links** (below) and say the rules must be published **before** the screens are released.
   Finish with a note for Sonnet of the `Store` functions as built.

Standing links for the rules:
- the rules file: https://raw.githubusercontent.com/pian1966/church-hub/main/firestore.rules
- the Firebase rules page: https://console.firebase.google.com/project/church-hub-7ec02/firestore/databases/-default-/security/rules

### Tests that would prove it

**Rules, on the emulator (in `tests/rules.test.mjs`, or a file of its own run the way `tests/rules-rostering.mjs` is):**

- A member posts a review of a book with the matching score move: allowed. Without the score move, with the wrong amount,
  with another book's score touched, or with a second book changed in the same write: refused.
- A score move with no review change; with `last` naming a review that does not change; `at` not the server's time: refused.
- The transaction that posts a first review reads the writer's own review before it exists: allowed; reading someone else's
  missing review: refused.
- Posting as someone else; under a name that is not on their record; for a child record; for someone marked as left; on a
  removed book; on a book that does not exist; with 0 or 6 stars; with an empty or 1,001-character comment; without `agreed`;
  already `hidden`; with an extra field; with an id that is not `personId~bookId`: all refused.
- A couple on a shared sign-in each post their own review (two writes): allowed. Both in one write: refused.
- Edit: 3 stars to 5 moves `s` by 2 and `c` by 0; a comment-only edit moves nothing; the writer cannot change `bookId`,
  `personId` or anything `hidden…`; editing a hidden review moves nothing and it stays hidden.
- Hide moves `-stars, -1`; show again `+stars, +1`; hiding twice moves nothing the second time. A member, a Pastor who is not a
  librarian, and the writer cannot hide or show. A librarian cannot change stars, words or name.
- Delete by the writer, by a librarian, and by someone who may edit people once the writer is inactive or gone: allowed with
  the score move. By another member, or by a Pastor while the writer is active: refused. Deleting a hidden review moves nothing.
- Taking the name off: by someone who may edit people, once the writer is inactive or gone – allowed, and the score does not
  move. While the writer is active; by a member or a librarian who may not edit people; with the stars, words or `hidden`
  changed in the same write; with `former` but the name left on, or the name blanked without `former`: all refused. Nobody can
  post a new review with `former` or an empty name. A writer who is active again edits their review: the name is back and
  `former` is gone; they cannot keep `former`.
- A librarian purges a book and its reviews in one write: allowed without a score move.
- Two members rate one book at the same time with `increment`: both land and `s`, `c` are right.
- Reading: a member's query with `hidden == false` passes and without it is refused; a member reads their own hidden review
  and not another's; a librarian lists everything; an attendee with names switched off reads nothing but their own, and with
  names on reads like a member; a stranger and someone not signed in read nothing.
- `libraryStats`: everyone signed in reads both; a member cannot write `borrows` nor `ratings` on its own; a librarian writes
  `borrows` but not `ratings` on its own; nobody deletes either.
- The worst case for look-ups (a shared sign-in of four, an attendee) stays inside Firestore's limits.

**Pure (`tests/library.test.js`):** `rateMove` for every pair of before/after (none, counting, hidden) · `rating` and
`rateScore` (a lone 5 star ranks below ten ratings averaging 4.6; unrated last) · `borrowFix` raises, never lowers, ignores
`pending` and `rejected`, and gives nothing to do when run twice · `review()` trims and clamps · `mayReview` for a child, an
under-18 by birth date, someone marked as left · `history` order and labels · `merge` keeps the rated record and adds the counts.

**Browser (`tests/app/records.js`):** a member opens the Library, sees stars on the list, sorts by Most borrowed and Highest
rated, posts a review after seeing the notice, edits it, deletes it; a librarian hides one (the stars change), shows it again,
deletes one, sees the Reviews tab and the borrowing history; a member sees no history and no hidden review; a child sees no
Write a review button; phone width (390px); and, with the Speed check, that Home reads no `libraryStats` or `bookReviews`.

## 10. Sonnet can do (screens and words – after Opus's branch is merged)

No file from section 9. If a screen needs a change there, stop and hand it up.

- **List:** stars and count on each row ("4.3 (12)", nothing when unrated), "Borrowed n times" where it helps; **Most borrowed**
  and **Highest rated** in the "Sort by" row (`sortFields`, `sortFieldsValid`, `itemSortValue`).
- **Book page** (`bookInfoDialog`): the average and count; **Write a review** / **Change my review**; the reviews (name, stars,
  date, words); for librarians the **Hidden** mark with ⋯ actions (Hide, Show again, Delete through `Hub.menu('⋯', …)`, delete
  with `H.confirmBtn`), and **Borrowing history**.
- **The review form:** stars as five large tappable stars (never radio buttons), the comment box with a character count, the
  notice, **Post with my name**; "Posting as {name}" on a shared sign-in; a kind message when offline; nothing for a child.
- **Reviews tab** for librarians, with the dot from `ratings.at`, "Load more" and the Hidden filter.
- The merge dialog's warning; "A former member" wherever a review has `former`; the notice's four sentences exactly as in section 2.
- Pure display helpers and their tests (`history`, star text), `js/sample.js` / `js/sample-books.js` demo reviews and counts
  with made-up names (the demo's 500 books should show the sorts off).
- Words in `js/i18n/library.js` and `js/lang/st.js` (five languages), then `docs/architecture/handover/library-ratings-words.md`
  for the other languages; `docs/help/` Library pages; What's new and a Did you know? tip (`js/tips.js`); Settings → Access and
  roles wording if the Library is described there (confirm the words with the owner); brochure and presentation if they
  mention the Library; version (middle number), `node tools/stamp-files.js`, `docs/CHANGELOG.md`, and tick the three Library
  items off `docs/ROADMAP.md`.
- Follow CLAUDE.md "Screen layout": one main button, sentence case, tooltips and icons from `js/polish.js`, one friendly empty
  state ("No reviews yet – be the first"), and the owner's wish that it feel elegant rather than a grey list.

## 11. Found on the way (not part of this job unless the owner says so)

- **F1 – Book saves overwrite the whole record.** Besides ruling out counters on the book (section 3), this already puts
  `books.out` at risk: a member's request (a transaction that adds one) can be undone by a librarian's save from a phone that
  had not yet heard of it, and lending is two separate saves (the loan, then the book). Librarians' own screens recount from
  the loans, so it mostly heals itself; members could briefly see "Available" for a book that is out. Worth a small Opus job:
  save only the boxes that changed, and lend in one write.
- **F2 – Erasing a person leaves their name on their library loans.** `erase` and `deleteForever` clear many lists but not
  `loans`; a returned loan keeps the name for up to a year, and `exportPerson` leaves loans out. Suggested: on erase, delete
  their returned loans and keep only loans still out (the church's property); add loans to the export.
- **F3 – Opening the Library costs one read per book, per person (701 today).** Not new, and not made worse by this design,
  but ratings will bring more people into the Library: 70 openings in a day is the whole free allowance. "Download only what
  changed" does not cover `books`, and would not help people who visit weekly. The cure is the one `RISKS.md` R5 names: the
  catalogue kept in a few bigger records (about 100 books each, written by the librarians' phones as with the Library checks
  note), so that opening the Library costs under 10 reads. **Recommended before Church & Trellis is opened to the whole
  congregation**; a design task for the Architect, then Opus. The stats records in this design fit that plan unchanged.
- **F4 – Older copies of the app.** There is no way yet for the rules to say "update first". This design is safe with old
  copies (they simply do not see ratings and may miss counting a loan, which `borrowFix` repairs). Worth keeping in mind for future designs.

## 12. What the Architect will check in the final read

The diff of `firestore.rules` only, against section 6: the two-way lock (`moved` and `rateMove`) with no third door to the
`ratings` record; no change to the `books` or `loans` rules; `read` for attendees following the names switch (answer 2); the name coming off only for a writer who has left or died, by
someone who may edit people, with nothing else changed (answer 3); children and
inactive writers refused in the rules, not only on screen; helper functions inside the match blocks; look-ups within limits;
plain characters; and that the emulator tests above exist and pass.

## 13. Prompts

**For Opus (paste into a new Opus chat, high effort):**

> You are the Senior (Opus) for Church & Trellis (repository pian1966/church-hub). Say which model tier you are running at. Read
> `CLAUDE.md`, `docs/architecture/MODELS.md` and `docs/architecture/handover/library-ratings-design.md`, then `js/library.js`, the
> Library parts of `js/store.js` (`plan()`, `lazyRefs`, `requestLibraryLoan`, `verifyLibraryLoan`), `firestore.rules` ("the Library")
> and `tests/fake-firebase.js`. Build section 9 of the design exactly – rules, data layer, counters, pure helpers and every test
> listed under "Tests that would prove it". The owner's answers are in its section 2 and already worked into the design: children
> read only; attendees follow the names switch; a leaver's review stays with the name taken off, and is removed only when the
> person asks for their information to be deleted; borrowing history shows names and dates. Do not build screens beyond the
> one-line calls section 9 names, and do not change the rules for `books` or `loans`. If the emulator shows the sketch cannot work
> as written, keep the two-way lock and say what you changed and why. Work on a branch from the latest `main`, run the full tests,
> open a pull request, give the owner both rules links, and finish with a plain-English summary and a note for Sonnet of the
> `Store` functions as built.

**For Sonnet (a new chat, after Opus's pull request is merged and the rules are published):**

> You are the Middle model (Sonnet) for Church & Trellis (repository pian1966/church-hub). Say which model tier you are running at.
> Read `CLAUDE.md` and `docs/architecture/handover/library-ratings-design.md` (sections 1, 5, 8 and 10) and Opus's note of the `Store`
> functions. Build section 10: the screens, five languages, help, What's new, version and changelog. Do not touch `firestore.rules`,
> `js/store.js`, `tests/fake-firebase.js` or the rules tests – stop and say so if you need a change there. Confirm public wording
> (the notice, What's new) with the owner before it goes in. Work on a branch from the latest `main` and open a pull request.
