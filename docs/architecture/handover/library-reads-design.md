# Library: opening the catalogue for a few reads (F3), and saving books safely (F1) – the design

**Written by the Architect (Fable), 9 Dec 2026. A design only: nothing is built and no code, rule or test was changed.**
**The owner answered the four questions the same day (section 17). Three follow the recommendations; on donors' names he chose
to show them to everyone who opens the book, which adds one screen line for Sonnet (sections 11, 14 and 15).**
Asked for in the project note `claude/library-reads-fable-prompt.md`; findings F1 to F4 are in
`docs/architecture/handover/library-ratings-design.md` section 11; the risk is `docs/architecture/RISKS.md` R5.
Checked against `main` at 0.144.1 (`js/library.js`, `js/mod-library.js`, `js/store.js`, `firestore.rules`, `tests/rules-library.mjs`).

Who does what next (`docs/architecture/MODELS.md`):

| Step | Who | What |
| --- | --- | --- |
| 1 | **The owner** | Done 9 Dec 2026 – his answers are in section 17 |
| 2 | **Senior (Opus), high effort, fresh chat** | Section 13: rules, data layer, the move, tests. Prompt in section 18 |
| 3 | **Architect (Fable), short** | Reads Opus's rules diff before it is merged (section 16 says what will be checked) |
| 4 | **Middle (Sonnet), fresh chat** | Section 14: the few screen lines, five languages, What's new, help, POPIA page, changelog |
| 5 | **Opus, small, about a week later** | Job 2 (section 13): the lock on `out`, and reopening for 1 read. Then Fable reads that rules diff |

---

## 1. In plain English (for the owner)

Today the library is kept like a drawer of 701 index cards, and every phone that opens the Library is handed every card, one
by one. Google counts each card as one "read", and the free plan allows 50,000 a day – so 70 people opening the Library uses
the whole day's allowance for the whole app.

This design keeps the cards, and adds a **printed catalogue of 4 pages** beside them. Members' phones fetch the 4 pages
instead of the 701 cards. Whether a book is in or out is kept on one small separate slip, so the pages only change when a
librarian changes the catalogue. Opening the Library then costs **8 reads instead of about 716** – room for more than 6,000
openings a day instead of 70.

The cards stay the real record. The pages are a copy the librarians' phones keep up to date as they work. That is what makes
this safe: nothing is moved away, so if anything goes wrong the app simply goes back to reading the cards, as it does today.

At the same time it fixes the weakness found earlier (F1): a librarian's save now changes only the boxes that were actually
edited, and lending is one save instead of three, so a member's request to borrow can no longer be undone by a librarian's
phone that had not heard of it yet.

Nothing about who borrowed what moves or changes. Nobody sees less than they see today.

## 2. Is "about 100 books in a record" the right idea?

**Mostly yes – with three changes.** Keeping the catalogue in a few bigger records, written by the librarians' phones as the
Library checks note is, is the right cure. Tested against the code, three things in the plain version do not hold up:

| Plain idea | Problem found | What this design does instead |
| --- | --- | --- |
| The big records *replace* `books/{id}` | The review rules look the book up (`get(bookPath(...))`, `bookGone`), so do the borrow-request rules (`validLibraryClaim`, `validClaimedBook`), Version history covers `books`, and every older copy of the app reads and writes `books`. Replacing them breaks all four at once and cannot be undone quickly | **`books/{id}` stays the real record.** The pages are a copy for reading. Rules for books, loans and reviews do not change in job 1 |
| `out` (copies on loan) sits in the big record | Every loan, return and request would re-send a page of about 180 KB to every phone, and members would have to write into a record holding 200 books – a hard thing for rules to guard | **Availability lives apart**, in one small record (`libraryStats/out`), locked by the rules to the book's own number |
| About 100 books a record | 701 books is 8 records; with the three stats records and the policy that is 12 reads – not under 10 | **About 200 a page** (4 pages today, 8 reads; under 10 up to 1,000 items), with a size limit as well as a count |

Other ways considered, and why not:

| Alternative | Verdict |
| --- | --- |
| Keep one record per book, add "Download only what changed" (032) to `books` | The first opening on every phone still costs 701, and 032 reloads everything every 3 days, so weekly visitors pay 701 each time. 150 members opening the Library on launch Sunday is 105,000 reads. Its idea is reused here, on the pages (section 8) |
| Publish the catalogue as a file on the website | The website's repository is public, so the catalogue (and donors' names in it) would be public. Rejected |
| A server or Cloud Function that hands out the catalogue | Ruled out by `RISKS.md` (no server, free plan) |
| Fetch 50 books at a time, search on the server | Firestore cannot search inside words; the filters that narrow one another, search-as-you-type and "Highest rated" all need the whole list on the phone. People would lose features |
| One record per category | Sizes are uneven (one large category could pass 1 MB) and changing a book's category would move it between records |

## 3. Data shape

One new collection, one new record, nothing existing changes shape.

### 3.1 `books/{id}` – unchanged, and still the real record

Rules, reviews, borrow requests, Version history, Undo and older copies of the app keep using it exactly as today.
What changes is only *how the new app saves to it* (section 4.2) and that phones stop *listening to all of it*.

### 3.2 `libraryCatalogue/{page}` – the catalogue pages (new)

Ids `p0001`, `p0002`, … Each page:

```
{ v: 1,
  b: { <bookId>: { kind, title, author, summary, summaryAi, cat, subcat, copies, acquired, how, from, shelf, isbn, note,
                   cover, removed, why, whyNote, repairing, damaged, mergedInto }, … },
  off: true,          // only while the pages are switched off (section 6); otherwise absent
  _at: <server time of this change> }
```

- An entry is the book exactly as `Library.book()` tidies it, **minus** `id` (it is the key), `out` and `lastClaimId`
  (section 3.3), `createdAt` and `updatedAt` (no screen uses them). Everything a member or librarian sees today is there,
  including items taken out of the library (`removed`), so every tab, filter, report and check works from the pages alone.
- **A page is full** at 200 items or about 600 KB, whichever comes first. A new item goes to the lowest-numbered page with
  room, otherwise to a new page. An item never moves, except when an edit would take its page past about 900 KB (then it
  moves to a page with room, in the same write). Both limits are soft and worked out on the phone; the rules allow 250 and
  Firestore itself refuses a record over 1 MB (section 9).
- **Pages are never deleted** (an empty page stays). That keeps "only what changed" simple: there are no deletions to hear about.
- **Only librarians write pages** (their phones, in the same write as the book itself). Members never write to a page.
- **Nobody listens to the pages live.** A phone fetches them when the Library opens and applies its own changes to its own
  copy. Otherwise every catalogue edit would re-send about 180 KB to every phone with the Library open – 9 MB of somebody's
  data for a librarian tidying 50 books. New and corrected books therefore reach other phones the next time the Library
  is opened (agreed by the owner, decision 2). Availability and ratings stay live.

### 3.3 `libraryStats/out` – what is on loan (new, one small record)

```
{ o: { <bookId>: <copies out>, … },     // only items with something out; a missing item means 0
  last: <bookId this change is about>,
  at: <server time of this change>,
  checked: 'yyyy-mm-dd hh:mm', full: 'yyyy-mm-dd hh:mm' }   // when the catalogue check last ran (section 4.4); librarians only
```

It sits in `libraryStats`, which the Library already listens to, so it arrives with the scores at no extra code. It is a
**mirror of `books/{id}.out`**, which stays where it is (the rules for requests check it, and older apps read it). The rules
tie the mirror to the book: a member can only change one item's number, only to what the book itself says after the same
write, and only in the write that makes their own valid request (section 5). It is created with the first page (by the move, or with a new
church's first book). Holding about 20 bytes an item, it has room for tens of thousands of items.

### 3.4 Unchanged

`libraryStats/ratings`, `libraryStats/borrows`, `bookReviews`, `loans`, `covers/{id}`, `libraryPolicy/policy`,
`libraryChecks/summary`, `libraryDuplicateIgnores`. Book ids do not change, so the scores, the borrow counts and the reviews
fit as they are – the ratings design said they would (its F3), and they do.

### 3.5 Pure helpers (`js/library.js`, tested in `tests/library.test.js`)

`pageEntry(book)` (the entry above) · `pageBytes(entry)` and `pageSize(page)` (Firestore's own way of counting: name and
value bytes in UTF-8, never less than the true size) · `pagesPlan(books)` → the pages for a first build (oldest first, by
`createdAt` then id, so two phones make the same plan) · `pageFor(pages, entry)` → the page a new item goes to ·
`booksFromPages(pages, out)` → the list the screens use today (`id`, the entry, `out`) · `pagesDiff(books, pages)` →
`{ add, fix, drop }` (what a check must put right) · `patchOf(before, after)` → `{ set, unset }`, the catalogue boxes that changed –
**never `out` or `lastClaimId`** (nor `id`, `createdAt`, `updatedAt`) · `outFix(o, loans, at, now)` → the items whose number disagrees with the loans (nothing
while `at` is less than 2 minutes old, so a request made a moment ago is not "corrected" away).

## 4. How each thing works

### 4.1 Opening the Library

1. `need('books')` asks for `libraryCatalogue` with one `get()` (not a listener), and listens to `libraryStats` as today.
2. **Pages there, and none marked `off`:** the books list is `Library.booksFromPages(pages, out.o)`. `books` is not asked for.
   Members and librarians alike. Screens keep calling `Store.list('books')` and notice no difference.
3. **No pages, any page `off`, or the pages cannot be read** (older rules, an error): the app listens to `books` exactly as
   today. This fallback is the safety net behind "nobody loses access": the old way is never removed.
4. Librarians also get their "not a duplicate" list as today, and the quick catalogue check runs once (section 4.4).
5. Coming back to the Library page later in the same visit: members' phones fetch again only if the last fetch is more than
   30 minutes old, librarians' if more than 5 minutes old (job 2 makes that fetch cost 1 read; section 8).

### 4.2 Saving a book – only the boxes that changed (F1, first half)

`Store.put('books', b)` keeps its name and all 17 callers in `js/mod-library.js`, but in live mode it no longer writes the
whole record:

- It works out `Library.patchOf(what this phone last had, b)` and sends **one batch**: `books/{id}` updated with only those
  boxes (and `updatedAt`), and the page updated with the same boxes under `b.<id>` (and `_at`). A box the librarian did not
  touch is not sent, so a stale phone cannot put an old value back.
- `out` and `lastClaimId` are never part of a catalogue save, whatever the caller passes. They move only in section 4.3.
- A new item: the book is created and added to its page in one batch. A purged item: the book (and cover) deleted, its entry
  and its `out` number taken away, in one batch.
- **Field paths are built with `FieldPath('b', id, box)`, never by joining strings**: a book id with a dot or a dash in it
  (the demo's are `demo-b001`) would otherwise be read as a path.
- When the pages are not in use (fallback), the same box-by-box update goes to the book alone. So F1's first half is fixed
  even before the move, and stays fixed if the church ever goes back.
- Version history and Undo are unaffected: they compare the record before and after on the phone, as now. "Put back" goes
  through the same save, so it restores the catalogue boxes and can no longer disturb `out`.

### 4.3 Lending, returning, requests – one write each (F1, second half; `out`)

Every action that changes how many copies are out becomes **one transaction that first reads the book as the database
holds it now**, so it starts from the truth and not from what the phone remembers:

| Action | New `Store` function | Written together |
| --- | --- | --- |
| Member asks to borrow | `requestLibraryLoan` (exists) | the pending loan, `books/{id}` (`out` + 1, `lastClaimId`), `libraryStats/out` |
| Librarian lends | `libraryLend` (new) | the loan, the book's `out`, `libraryStats/out`, `libraryStats/borrows` (+1) |
| Returned (and "damaged when it came back") | `libraryReturn` (new) | the loan, the book's `out` (and `repairing`/`damaged`), the page if a catalogue box changed, `libraryStats/out` |
| Lost | `libraryLost` (new) | the loan, the book (`out`, `copies` or `removed`), the page, `libraryStats/out` |
| Request rejected | `verifyLibraryLoan` (exists) | the loan, the book's `out`, `libraryStats/out` |
| Request approved | `verifyLibraryLoan` (exists) | the loan, `libraryStats/borrows` – unchanged |
| An active loan purged | `libraryLoanPurge` (new) | the loan deleted, the book's `out`, `libraryStats/out` |

If no copy is free the whole transaction is refused and nothing is written – today a refused second save can leave a loan
without its book. In job 1 the mirror is written while the pages are in use; from job 2 it is written always, pages on or
off, because the lock below needs it.

**Why a member's request can no longer be overwritten:**
1. The request is one write of three records; the rules refuse any of them alone (existing claim rules, plus the mirror rule).
2. A librarian's catalogue save never contains `out` (section 4.2).
3. Every librarian action that does change `out` reads the book inside the transaction first, so it counts the request.
4. Job 2 adds a **lock in the rules**: a librarian's write may change a book's `out` only if the mirror is written to the
   same number in the same write. A whole-record save from a phone that had not heard of the request is then refused
   outright, whatever app sent it. It waits for job 2 because older copies of the app lend without the mirror (section 7).

### 4.4 Keeping the pages true – the catalogue check (librarians' phones)

The pages can fall behind the books in three ways: an older copy of the app saved a book, someone edited the database by
hand, or a phone had not yet learned the pages were in use. A librarian's phone puts it right:

- **Quick check**, once each time a librarian opens the Library (online, not "View as"): ask for
  `books where updatedAt >= (out.checked - 2 hours)` – 1 read when nothing was saved since, otherwise 1 for each book saved
  since – and fix the page entry of any book that differs (a book saved by the new app already matches). Then `Library.outFix`: compare `out.o` with the loans the librarian already holds (0 reads) and correct the
  book and the mirror, one small transaction each. Then set `out.checked`.
- **Full check**, when `out.full` is missing or 30 days old, and from **Librarian tools → Check the catalogue**: read every
  book once (701 reads), apply `Library.pagesDiff` (add what is missing, fix what differs, drop entries whose book is gone),
  set `out.full`.
- Corrections are grouped: at most one write per page touched.

A member is never harmed by a page that is behind: asking to borrow always reads the real book, so the worst case is
"Every copy is on loan" or "This item is no longer in the library" for something the page still showed.

### 4.5 Cover pictures

Found while counting: a cover costs 1 read each time it scrolls into view, **again on every visit** (they are remembered only
until the app reloads) – about 12 on the first screen alone. Covers stay in `covers/{id}` (a page cannot hold them, section 9),
but the phone remembers which version of each cover it last fetched (`cover` on the book is already a version stamp) and
takes an unchanged cover from its own copy for 0 reads. Not on a shared or public computer; forgotten with the offline
copy at sign-out. No rules change.

### 4.6 Bulk jobs

Import, Write missing summaries, standardising an author, saving found covers, "Same book" and the catalogue check must go
through one `Store.booksPatch([{ id, book }…])`: up to 400 books a batch, **one page write per page per batch** – never one
page write per book. 500 summaries are then 500 book writes and about 8 page writes.

## 5. Security rules – sketch

Job 1 **adds two things and changes nothing else**: no line of the `books`, `loans`, `bookReviews`, `libraryStats/ratings` or
`libraryStats/borrows` rules moves. So the new rules work with every copy of the app, old or new, and the app and the rules
can go live in either order (as with 032).

```
// ---------- the Library: the catalogue on a few pages (docs/architecture/handover/library-reads-design.md) ----------
// A copy of the items for reading, about 200 to a page, kept in step with books/{id} by the librarians' apps in the same write.
// Everyone signed in reads it (exactly who reads books today). Never deleted: switched off with `off` instead.
match /libraryCatalogue/{page} {
  allow read: if anyone();
  allow create, update: if librarian() && page.matches('^p[0-9]{4}$')
    && request.resource.data.keys().hasOnly(['v', 'b', 'off', '_at'])
    && request.resource.data.v == 1
    && request.resource.data.b is map && request.resource.data.b.size() <= 250
    && request.resource.data.get('off', false) is bool
    && request.resource.data._at == request.time;
  allow delete: if false;
}
```

Inside the existing `match /libraryStats/{doc}` block (helpers stay inside the block), a third branch:

```
// out: copies on loan, a mirror of books/{id}.out. A librarian keeps it; anyone else may move one item's number, only to what
// the book itself says after this write, and only in the write that makes their own valid request (the book rule checks that).
function prevOut() { return resource == null ? {} : resource.data.get('o', {}); }
function bookRef(bid) { return /databases/$(database)/documents/books/$(bid); }
function claimedNow(bid) {
  return exists(bookRef(bid)) && existsAfter(bookRef(bid))
    && getAfter(bookRef(bid)).data.get('lastClaimId', '') != get(bookRef(bid)).data.get('lastClaimId', '')
    && request.resource.data.o.get(bid, 0) == getAfter(bookRef(bid)).data.get('out', 0)
    && request.resource.data.o.get(bid, 0) is int && request.resource.data.o.get(bid, 0) >= 1;
}
allow create, update: if doc == 'out'
  && request.resource.data.keys().hasOnly(['o', 'last', 'at', 'checked', 'full'])
  && request.resource.data.get('o', null) is map && request.resource.data.get('last', null) is string
  && request.resource.data.get('at', null) == request.time
  && request.resource.data.get('checked', '') is string && request.resource.data.get('checked', '').size() <= 40
  && request.resource.data.get('full', '') is string && request.resource.data.get('full', '').size() <= 40
  && (librarian()
    || (anyone() && resource != null
      && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['o', 'last', 'at'])
      && request.resource.data.o.diff(prevOut()).affectedKeys().hasOnly([request.resource.data.last])
      && claimedNow(request.resource.data.last)));
```

The existing `allow delete: if false` on `libraryStats` already covers the new record.

**What the rules can and cannot check**

- They cannot look inside 200 entries, so the *content* of a page is the librarians' responsibility – as the content of a
  book already is (today's rule checks only the title's length). A librarian gains no power they do not have now.
- The mirror cannot be moved by a member except with a real request, and then only to the true number. A librarian can
  set it freely, as they can set `books/{id}.out` today; the check in section 4.4 corrects it from the loans.
- Look-ups in a member's request (three records in one write): the access entry, the book, the loan – well inside
  Firestore's limits. Opus proves it on the emulator with the four-people-on-one-sign-in case that `tests/rules-library.mjs` already has.

**Job 2 – the lock** (a later, separate rules change; sketch only):

```
// in match /books/{id}: a librarian's write may change `out` only together with the mirror
function outMirrored(id) {
  let s = getAfter(/databases/$(database)/documents/libraryStats/out).data;
  return s.at == request.time && s.o.get(id, 0) == request.resource.data.get('out', 0);
}
// librarian branch of update gains:  && (request.resource.data.get('out', 0) == resource.data.get('out', 0) || outMirrored(id))
// create gains:                       && (request.resource.data.get('out', 0) == 0 || outMirrored(id))
```

The members' branch (`onlyChanges(['out', 'lastClaimId']) && validLibraryClaim(id)`) stays as it is, so a member on an
older copy can always still ask to borrow.

> **As built, 30 Dec 2026 (branch `library-final-lock`).** The sketch above used names the rules no longer have. The lock is `outKept(was)` inside
> `match /books/{id}`: a librarian's write leaves the number as it was (`was`: 0 for a new item), or the mirror is written in the same write, at
> that write's own time, to the same number. The look-up of the mirror comes only after the "or", so a save that leaves the number alone never
> needs it, also where there is no mirror. The members' branch, reading and deleting did not change. An item taken off the mirror counts as 0.
> **The mirror is now written always** (section 4.3): every change of a book's number reads it inside the transaction (`mirrorGet`), pages on or
> off, and a librarian's change makes the record where there is none yet (`mirrorMove`, `make`); a member's request never makes it and needs no
> mirror. `outSet` writes the mirror with every change of the book's number, also when the mirror was already right.
> **Still to do from this job: reopening the Library for 1 read** (section 8; `js/store.js` only, no rules).

## 6. Moving the existing data once, safely – and going back

**Nothing is moved away.** The move only *adds* the pages and the mirror; `books/{id}` is not changed (apart from
correcting an `out` number that disagrees with the loans). That is why going back is safe at every step.

The order:

1. **Rules first.** Merge and publish the rules. No app, old or new, behaves differently yet.
2. **The new app** goes live. Until pages exist it reads `books` as today. (Its box-by-box saves and one-write lending
   already work.)
3. **The move**, on an Administrator's phone when they open the Library (owner's decision 1: by itself, no button).
   Only when online, not "View as", the day's allowance not used up, and the phone's books and loans have come from the
   database (not from its own copy) with nothing waiting to be sent:
   1. `Library.pagesPlan(books)` → 4 pages; the mirror from the loans (`Library.outCount`).
   2. **One batch** writes every page and the mirror together – all of it appears at once or none of it. 5 writes, 0 extra
      reads (the Administrator's Library already holds the 701 books).
   3. **Read back and compare:** fetch the 4 pages from the database (4 reads) and check `Library.pagesDiff(books, pages)` is
      empty and the count is 701. If not, the pages are switched off in one write (`off: true`, entries emptied), the audit
      log gets a line, the Administrator is told "Nothing has changed – the Library works as before", and it is not tried
      again that day.
   4. Audit log: "Moved the Library catalogue onto 4 pages (701 items)". No names.
4. From then on every new app that opens the Library uses the pages. Two Administrators doing it at once is harmless: both
   write the same plan, and each batch is complete in itself.

**Going back**, from mildest to strongest – none loses anything, because the books never stopped being the real record:

| If | Do | Effect |
| --- | --- | --- |
| A page looks wrong | Librarian tools → **Check the catalogue** | Full check: pages rebuilt from the books where they differ (701 reads) |
| The pages cannot be trusted | Library → More → **Use the old way of loading** (Administrators) | Every page gets `off: true` in one write. Each phone falls back to `books` the next time it opens the Library. "Move the catalogue" turns them on again |
| The new app itself misbehaves | Revert the release on GitHub (one pull request) | The previous app reads and writes `books` as it always did. Job 1's rules can stay: they only added things. (Once job 2's lock is in, going back to an app from before job 1 means reverting the lock too – the same pull request does both) |
| The rules must go back too | Revert that pull request; the rules publish by themselves | As before this design. Pages and mirror are left in the database, unread and harmless |

New churches never need the move: their first book creates the first page.

## 7. Older copies of the app (F4)

The app fetches itself fresh whenever it is online, and the Android app reloads after 10 minutes in the background, so an
older copy is a tab or app left open since before the release – hours, at most a few days. Usage → Which version people
have counts who is behind.

- **They keep working, fully.** They read and write `books/{id}` as before, and job 1 does not touch those rules. An older
  member's copy pays 701 reads to open the Library, as today, until it reloads.
- **What an older librarian's copy saves reaches the pages at the next quick check** (section 4.4): minutes to a day or two.
- **What an older copy lends or requests** changes the book but not the mirror, so newer phones may show "Available" for a
  book that has just gone out, until the next librarian visit corrects it from the loans. Never a double booking: asking to
  borrow reads the real book.
- **F1 itself** stays possible from an older *librarian's* copy for those few days (it still saves whole books). Job 2's lock
  ends that for good. **Before job 2 is merged**, the librarians each open the app once so that it updates itself, and an
  Administrator looks at Usage → Which version people have (owner's decision 4); after it, an older librarian's copy is
  refused when it lends, and reopening the app puts that right.
- There is still no general "update first" signal between rules and app. This design does not need one: job 1's rules only
  add, and the pages switch themselves on by existing.

## 8. "Download only what changed" (032), the Speed check and offline copies

- **032 is not changed.** `books` stays outside `GONE_LISTS` (adding `_at` to books would make older copies' saves be
  refused). The pages carry `_at` from the first day, set by the server and required by the rules.
- **Job 1:** each fetch of the pages is the whole 4 (within 30 minutes on the same phone: nothing is fetched).
- **Job 2 – reopening for 1 read:** the phone shows its own copy of the pages (`get({ source: 'cache' })`) and asks only
  `where('_at', '>', newest seen - 1 minute)`. Nothing changed: 1 read and almost no data instead of 4 reads and about
  630 KB. Because pages are never deleted and everyone may read them all, none of 032's harder cases arise (no `gone/` notes,
  no change of access). The same guards as 032: a full fetch the first time, every 3 days, on a shared or public computer,
  and whenever the copy looks wrong (a different number of pages, a page without `_at`). Switching the pages off is an
  ordinary change to each page, so it is heard this way too.
- **Speed check:** fetching pages is counted as it is charged (`took('libraryCatalogue', pages)`, at least 1); the list sizes
  show `libraryCatalogue 4`. A phone still on the old way shows `books 701` – the quickest way to spot an older copy or a
  fallback. Cover reads keep their own line and drop to 0 on later visits. Sonnet adds one plain line under Speed details:
  "Library: 701 items on 4 pages".
- **Offline:** the pages and the stats are in the phone's offline copy, so the Library opens offline as it does today, view
  only (no Library change waits offline – unchanged). When the day's allowance is used up, the Library opens from the phone's
  copy of the pages, as the other lists already do (`need()` does not do this for books today). On a shared or public
  computer there is no copy: it needs to be online, as today.

## 9. The size limit of a record (1 MB)

Measured with `Library.book()` on the demo's 500 items, counting bytes the way Firestore does:

| | Bytes an item | A page of 200 | All 701 |
| --- | --- | --- | --- |
| No summary | about 225 | 44 KB | 154 KB |
| A 100-word summary (as the AI writes them) | about 915 | 179 KB | 627 KB |
| Every box filled to its limit, plain letters | 3,158 | 617 KB | – |
| The same in a script of 3 bytes a letter (Amharic, Chinese, Korean) | 8,818 | 1.7 MB – over | – |

- A normal page is under a fifth of the limit. Summaries are the bulk of it and are counted in.
- The last row is why a page is "full" by **size as well as by count**: at 600 KB new items go elsewhere, and at about
  900 KB an edit moves its item, so no page reaches 1 MB (1,048,576 bytes) even in such a script. If Firestore ever does
  refuse a write for size, the whole batch is refused (the book too, so nothing is half saved); the app fetches the pages
  afresh and tries again on a page with room.
- **Covers are not in the pages and cannot be**: one cover is up to 190 KB, so five would fill a page. A page holds only the
  cover's version stamp (40 characters).
- The other limit, 40,000 index entries a record: 200 items of at most 21 boxes is about 8,400. No index settings are needed
  (the repository publishes rules only).
- `libraryStats/out`, `ratings` and `borrows` are 20 to 50 bytes an item: no concern below tens of thousands of items.

## 10. Cost – reads and writes, with real numbers

Free plan: 50,000 reads and 20,000 writes a day. Reads marked "about" include the rules' own look-ups, which Firebase also
charges and does not itemise.

**A member opening the Library** (701 items)

| When | Today | After job 1 | After job 2 |
| --- | --- | --- | --- |
| First time on a phone | 701 books + 2 stats + 1 policy + about 12 covers = **about 716** | 4 pages + 3 stats + 1 policy = **8**, + about 12 covers once | the same |
| Later, after more than 30 minutes | about 716 again (covers too) | **8** | **5** (1 + 3 + 1) |
| Again within 30 minutes | about 0, + covers | 0 to 1 | 0 to 1 |
| Openings the day's allowance covers | **70** | **6,250** | 10,000 |

At 1,000 items: 5 pages, 9 reads. At 3,000 items: 15 pages, 19 reads (today 3,000).

**A librarian opening the Library:** 4 pages + 3 stats + 1 policy + the "not a duplicate" list + 1 quick check = **about 10**,
plus 1 for each book saved since the last check (today about 705). The full check is 701 reads once every 30 days for the whole church.

**Each action**

| Action | Reads | Writes today | Writes new |
| --- | --- | --- | --- |
| Edit, add, take out, put back, repair, damaged | about 2 | 1 (+1 version) | 2 (+1 version), one batch |
| Lend | about 4 | 3, in three saves | 4, in one |
| Return | about 4 | 2, in two saves | 3, in one |
| Lost | about 4 | 2 | 4, in one |
| Member asks to borrow | about 5 | 2 | 3, in one |
| Approve a request | about 4 | 2 | 2 (unchanged) |
| Reject a request | about 4 | 2 | 3 |
| Save a cover | about 2 | 2 | 3 |
| Combine two items | about 2 | 2 + their loans | 3 or 4 + their loans |
| Import 200 items | about 2 a batch | 200 | 201 or 202 |
| Write 500 summaries | about 2 a batch | 500 | about 508 |
| The move (once) | 4 | – | 5 |
| Each availability or score change, for every phone with the Library open at that moment | 1 | 1 (the book) | 1 (the small record) |

**A full Sunday with the whole congregation on the app:** 300 openings (150 phones for the first time), 20 requests,
20 approvals, 15 returns, 10 catalogue edits, 5 librarian visits.

| | Today | New |
| --- | --- | --- |
| Openings | 300 × 716 = **214,800** – over the limit four times | 150 × 20 + 150 × 8 = 4,200 |
| Requests, approvals, returns, edits | about 240 | about 260 |
| Changes reaching about 20 open phones (55 changes) | 1,100 | 1,100 |
| Librarians | 5 × 705 = 3,525 | 50 |
| **Reads** | **about 220,000** | **about 5,600 (11% of the day)** |
| **Writes** | about 130 | about 175 (under 1%) |

The heaviest writing day imaginable – importing 700 items, 500 summaries and 50 loans – is about 1,400 writes of 20,000.

## 11. POPIA

- **Nothing about who borrowed what moves.** Loans stay in `loans`, read only by the librarians and the borrower. The pages
  hold catalogue details; the mirror holds a number per item and the id of the item last changed – what `books/{id}.out`
  already shows everyone today. No person's name or id is in either. `lastClaimId` (a loan's id) is *not* copied to the pages.
- **Who can read what does not change in either direction.** The pages are read by exactly the people who read `books` today.
- **Donors' names (F5, section 15; owner's decision 3):** a book's `from` box may hold a donor's name. Today it is in `books`,
  which every signed-in phone downloads although only librarians' screens show it. The pages are a faithful copy, so who can
  *read* it does not change. What changes is what is *shown*: the owner chose to show the donor's name to everyone who opens
  the book. Purpose: thanking the people who gave. A donor who would rather not be named is left out by a librarian
  leaving the box empty – the box will say so – and the librarians are asked to look through the names already there before
  the screen line goes live (section 14). No rules change.
- **Audit log:** the move, switching the pages off or on, and a full check that changed something – by counts and titles, never names.
- **Deletion requests, "everything held about them":** unaffected; there is nothing about a person in the new records.
- For `docs/POPIA.md` under "Library" (Sonnet): "The catalogue is also kept as a few larger records (`libraryCatalogue`) and
  what is on loan as a number per item (`libraryStats/out`), so that opening the Library uses less data. They hold what the
  item records already hold, for the same people, and nothing about who borrowed what."

## 12. Tests that would prove it

**Pure (`tests/library.test.js`)**
- `pageEntry` equals `Library.book()` without `id`, `out`, `lastClaimId`, `createdAt`, `updatedAt`.
- `booksFromPages(pagesPlan(books), out)` gives back the same 500 demo items, box for box.
- `pagesPlan`: every item once; no page over 200 items or 600 KB; the same answer whatever order the books arrive in; items
  filled to the limit in a 3-byte script still give pages under 1 MB.
- `pageBytes` is never less than Firestore's own count (plain, accented and 3-byte text).
- `pageFor`: the lowest page with room; a new page when all are full; an edit that would pass 900 KB moves.
- `patchOf`: only changed boxes; a removed box is an unset; **never `out` or `lastClaimId`**, even when they differ.
- `pagesDiff`: finds a missing item, a differing one and an entry whose book has gone; empty when in step.
- `outFix`: corrects from the loans (pending requests count); silent while `at` is under 2 minutes old.

**Rules (`tests/rules-library.mjs`, so they run on the emulator and against `tests/fake-firebase.js`)**
- Pages: a member, an attendee and a librarian read; someone not signed in or with no access entry cannot.
- Pages: a member cannot create, change or delete one; a librarian can write with `_at` as the server's time; refused
  without `_at`, with another time, an extra box, a bad id, more than 250 entries; **nobody deletes a page**, an Administrator included.
- Mirror: a member's request (loan + book + mirror) is accepted; the mirror alone, the wrong number, a second item touched,
  an item with no request in this write, a lower number, `checked`/`full` changed, or a time that is not the server's: refused.
- Mirror: a librarian sets it with a lend and a return; nobody deletes it.
- **Older apps:** a member's request *without* the mirror is still accepted; a librarian's whole-record save still accepted (job 1).
- Four people on one sign-in making a request with the mirror stays within the look-up limit.
- Every existing review, score and request test passes untouched; the diff of `firestore.rules` shows no changed line under
  `books`, `loans`, `bookReviews`, `ratings` or `borrows`.
- Job 2: a librarian's save that changes `out` without the mirror is refused; with it, accepted; a save that leaves `out`
  alone is accepted; a member's request is unaffected.

**Browser (`tests/app/` – a new file `library-pages.js`, added to one of the four lists in `tests.yml` and to `tests/app.test.js`)**
- Before any pages: the Library opens from `books`, as today.
- The move with 701 seeded items: 4 pages and the mirror in one write; read back equal; the audit line.
- **The number that matters:** after the move a member opening the Library is charged 8 records or fewer and none from
  `books` (the Speed check's own counters); a librarian about 10.
- The same rows, tags, filters, sorts and counts before and after the move for a member, an attendee and a librarian.
- **F1:** a member requests a book while a librarian's phone holds the older record; the librarian edits the title; the
  request is still pending and `out` is still 1 on the book and the mirror.
- **Lend is one write** of four records; a lend with no free copy writes nothing (no loan left behind).
- Return, lost, reject and purge each move the book and the mirror together.
- An older copy's save (a whole `books/{id}` written directly): the next librarian visit corrects the page.
- A book deleted behind the app's back: the full check drops its entry; asking to borrow it says it is no longer in the library.
- An import of 250 items writes at most 2 page writes a batch; the 201st item opens a new page.
- Switched off: the next opening reads `books`; switched on again: the pages.
- A failed read-back (forced): pages switched off, the Administrator told, the Library still works.
- Offline, and with the allowance used up: the Library opens from the phone's copy.
- Covers: a second visit fetches none; a changed cover is fetched once.
- Job 2: reopening after 31 minutes with nothing changed is charged 1 for the pages; a changed page arrives; a full fetch after 3 days.

## 13. Opus must do (rules, data layer, the move, tests)

**Job 1** – one pull request:
1. `firestore.rules`: the two additions in section 5, nothing else; the copy in `tests/fake-firebase.js`; the function count
   that `tests/access.test.js` checks.
2. `js/library.js`: the pure helpers in section 3.5, with their tests.
3. `js/store.js`:
   - `lazyRefs('books')` / `need('books')`: pages by `get()`, the fallback to `books`, the 30-minute and 5-minute refetch,
     the quota path; `rebuild()` makes `db.books` from the pages and the mirror.
   - Live `put('books')` / `remove('books')`: box-by-box, book and page in one batch, never `out` (section 4.2);
     `booksPatch` for bulk (section 4.6); `setCover` through the same path.
   - `requestLibraryLoan`, `verifyLibraryLoan` with the mirror; new `libraryLend`, `libraryReturn`, `libraryLost`,
     `libraryLoanPurge` (section 4.3), each also working in the demo and in the fallback.
   - `libraryPagesBuild` (the move, with the read-back), `libraryPagesOff`, `libraryCatalogueCheck(full)` (section 4.4), and
     `libraryPagesState()` → `{ on, pages, items }` for the screens.
   - Covers from the phone's copy by version (section 4.5).
   - Speed check counting (section 8).
4. `js/mod-library.js` – only the call swaps F1 depends on, no new screens: `doLend`, `backsave`, `lost`, the loan branch of
   `purgeconfirm`, and the bulk callers (import, summaries, authors, covers, "Same book") onto `booksPatch`.
5. Every test in section 12 except those marked job 2.
6. Give the owner both rules links, and a note for Sonnet of the `Store` functions as built.

**Job 2** – a small pull request about a week later, after the check in owner's decision 4:
the lock on `out` (section 5) with its tests and fake copy, the mirror written always (section 4.3); reopening for 1 read
(section 8) with its tests. F2 from the
ratings design (erasing a person and their returned loans) may ride along.

> **30 Dec 2026:** the lock is built, with its tests, and the mirror is written always (the note under "Job 2 – the lock" in section 5). Not built, each
> a job of its own: reopening for 1 read, and F2.

Not to be done: no change to how reviews, scores or borrow counts work; no `_at` on `books`; no deleting of `books/{id}`.

## 14. Sonnet can do (after Opus's job 1 is merged and the rules are published)

- The move happens by itself (decision 1), so no card or button for it: only the short message to the Administrator when it
  is done. **Check the catalogue** under Librarian tools, **Use the old way of loading** under More (Administrators), their
  confirmations and toasts, in the house layout. Each calls one `Store` function.
- **The donor's name, for everyone (decision 3):** on the item's own window (Book / Media Information, `bookInfoDialog`), a
  line "Donated by {name}" where the item's "How it was acquired" is Donated and the "From" box is filled in – shown to
  everyone who can open the item, not only librarians. A shop's name on a bought item stays for librarians only, unless the
  owner asks for that too (confirm with him when showing the wording). Under the "From" box in the librarians' form, a hint:
  "Shown to everyone who opens this item. Leave it empty if the giver would rather not be named." A What's new line for
  librarians only, a few days *before* the line goes live or in the same release with the hint, asking them to look through
  the names already there. Shown through `esc()` with `data-own-words`, never as HTML.
- The line under About → Speed details.
- Words in five languages (`js/i18n/library.js`, `js/lang/st.js`) and the list for the other 21.
- What's new on Home, with the owner's wording; a Did you know? tip is not needed.
- `docs/help/` Library answer: new and corrected books show the next time the Library is opened; who sees a donor's name.
- `docs/POPIA.md` (the paragraph in section 11, and the donors' names: what is shown, why, and how a giver is left out),
  `docs/ARCHITECTURE.md` "Library", changelog, roadmap, version.
- Nothing for the brochures, the setup tool or the presentation unless the owner wants "opens with very little data" said there.

Sonnet does not touch `firestore.rules`, `js/store.js`, `tests/fake-firebase.js` or the rules tests.

## 15. Found on the way (not part of this job unless the owner says so)

- **F5 – A donor's name is on every phone.** The book's `from` box ("the donor or the shop") is readable by everyone signed
  in, though only librarians' screens show it. **Decided by the owner, 9 Dec 2026: show it** – everyone who opens the book
  sees who gave it (section 14). So nothing is tightened, and no rules change is needed.
- **F6 – The library's policy is downloaded again on every visit**, up to 900 KB if a PDF is attached: 1 read, but a lot of a
  member's data. The cover trick (section 4.5) would cure it with a version stamp. A small Opus job.
- **F7 – Covers were re-read on every visit** (about 12 reads a visit). Cured in this design (section 4.5).
- **F8 – A refused second save can leave a loan without its book** (lending is three separate saves today). Cured by section 4.3.

## 16. What the Architect will check in the final read

Job 1, the diff of `firestore.rules` only: exactly two additions; no changed line under `books`, `loans`, `bookReviews`,
`ratings` or `borrows`; pages readable by `anyone()` and nobody else, written only by `librarian()`, `_at` always the
server's time, never deletable; the mirror's member branch tied to a request in the same write, one item, the true number,
`checked`/`full` out of members' reach; helpers inside the match blocks; plain keyboard characters; look-ups within limits;
the copy in `tests/fake-firebase.js` matching; the tests in section 12 present and passing on the emulator.
Job 2: the lock leaves the members' branch alone and cannot be satisfied by a mirror written at another time.

## 17. Decisions for the owner

**Answered by the owner, 9 Dec 2026.**

1. **How the catalogue is moved onto pages.** *Answer:* by itself, the first time an Administrator opens the Library after
   the update, with a short message saying it was done. It checks its own work and undoes itself if anything is off.
2. **New and corrected books show the next time someone opens the Library**, not while they are looking at it. Whether a book
   is in or out, and the ratings, still change live. *Answer: yes.*
3. **Donors' names (F5).** *Answer:* show the donor's name to everyone who opens the book (not the recommended "leave as it
   is", and not a tightening). Built by Sonnet as one screen line (section 14). Still to confirm with him when the wording is
   shown: "Donated by …" only where the item is marked Donated, with shop names staying for librarians.
4. **The final lock, about a week later.** *Answer: yes.* The owner sends the librarians one line first ("Please close and
   reopen Church & Trellis") so that each app updates itself; Usage → Which version people have shows who is still behind.

Still to come: the What's new sentence, when Sonnet proposes it.

## 18. Prompts

**For Opus, job 1 (paste into a new Opus chat, high effort):**

> You are the Senior (Opus) for Church & Trellis (repository pian1966/church-hub). Say which model tier you are running at. Read
> `CLAUDE.md`, `docs/architecture/MODELS.md` and `docs/architecture/handover/library-reads-design.md` (all of it), then `js/library.js`,
> the Library parts of `js/store.js` (`lazyRefs`, `need`, `put`, `remove`, `setCover`, `requestLibraryLoan`, `verifyLibraryLoan`,
> `coverGet`, `took`, `counted`), `firestore.rules` ("the Library" down to `libraryStats`), `tests/rules-library.mjs` and
> `tests/fake-firebase.js`. Build **job 1** of section 13 exactly: the two rules additions of section 5 and nothing else in the
> rules; the pure helpers; the data layer; the move with its read-back; the catalogue check; the call swaps in
> `js/mod-library.js`; and every test in section 12 not marked job 2. The owner's answers are in section 17 and already
> worked into the design: the move happens by itself on an Administrator's phone, with no button; new and corrected books show
> at the next opening; the donor's name is a screen line for Sonnet, not yours; the lock is job 2. Hold to these: `books/{id}` stays the real record and is never deleted or given `_at`; a catalogue save
> sends only the boxes that changed and never `out` or `lastClaimId`; everything that changes `out` is one transaction that
> reads the book first; nobody listens to the pages live; field paths are built with `FieldPath`, never joined strings; bulk
> jobs write one page write per page per batch; with no pages, or pages switched off, the app reads `books` exactly as today.
> Do not change the rules for `books`, `loans`, `bookReviews`, `ratings` or `borrows`, and do not build job 2. If the
> emulator shows a sketch cannot work as written, keep the intent (members never write a page; the mirror moves for a member
> only with their own valid request, to the true number) and say what you changed and why. Work on a branch from the latest
> `main` (check it is up to date first), run the full tests, open a pull request, give the owner both rules links, and
> finish with a plain-English summary and a note for Sonnet of the `Store` functions as built.

**For Fable, after Opus's pull request is open:**

> You are the Architect (Fable) for Church & Trellis. Say which model tier you are running at. Read
> `docs/architecture/handover/library-reads-design.md` sections 5 and 16, then the diff of `firestore.rules` in Opus's pull
> request. Check it against section 16 and say plainly whether the owner can merge.

**For Sonnet (a new chat, after job 1 is merged and the rules are published):**

> You are the Middle model (Sonnet) for Church & Trellis (repository pian1966/church-hub). Say which model tier you are running at.
> Read `CLAUDE.md`, `docs/architecture/handover/library-reads-design.md` (sections 1, 8, 11, 14 and 17) and Opus's note of the
> `Store` functions (`docs/architecture/handover/library-reads-store-note.md`). Build section 14, including the donor's name shown to everyone who opens an item (the owner's decision 3:
> show him the wording, and ask whether shop names should show too, before it goes in). Do not touch `firestore.rules`, `js/store.js`, `tests/fake-firebase.js` or the rules
> tests – stop and say so if you need a change there. Confirm the What's new wording with the owner before it goes in. Work on
> a branch from the latest `main` and open a pull request.

**For Opus, job 2 (about a week later, once the librarians have each opened the updated app):**

> You are the Senior (Opus) for Church & Trellis (repository pian1966/church-hub). Say which model tier you are running at. Read
> `CLAUDE.md` and `docs/architecture/handover/library-reads-design.md` (sections 4.3, 5 "Job 2", 7, 8 and 12). Build job 2 of
> section 13: the lock on `out` in the `books` rule (the members' branch untouched), its copy in `tests/fake-firebase.js` and
> its tests; and reopening the pages for 1 read, with its tests. Work on a branch from the latest `main`, run the full tests,
> open a pull request, give the owner both rules links and a plain-English summary. The Architect reads the rules diff before it is merged.

## 19. Plain-English summary

- **The problem:** opening the Library hands every phone all 701 book cards, one "read" each. Seventy openings use up the
  free day for the whole app.
- **The cure:** keep the cards as the real record, and add a 4-page catalogue beside them that phones read instead. A
  separate small slip says what is on loan. Opening the Library drops from about 716 reads to 8 – and to 5 after a small
  second job. A busy Sunday with everyone on the app would use about a tenth of the free allowance instead of four times all of it.
- **Was the original idea right?** Yes in the main: a few big records written by the librarians' phones. Changed in three
  ways: the big records are a copy and not a replacement; "in or out" is kept apart from them; and 200 books a page, not 100.
- **The earlier weakness (F1) is fixed with it:** a librarian's save changes only what was edited, and lending is one save,
  so a member's request to borrow cannot be undone by accident. A final lock in the rules follows a week later.
- **Safety:** nothing is moved away or deleted. The move checks its own work. If anything looks wrong the app goes back to
  reading the cards by itself, and an Administrator can switch the pages off with one tap.
- **Older copies of the app** carry on working as they do today until they reload.
- **Privacy:** nothing about who borrowed what moves, and nobody can see more or less than today.
- **What members will notice:** the Library opens quickly and uses far less data. A newly added book appears the next time
  they open the Library.
- **What the owner does:** his four answers are in (section 17). Next: hand section 18's first prompt to Opus. Later: tell
  the librarians that donors' names will be shown, and, before job 2, ask them to close and reopen the app.
