- ✅ **Simpler rules for the Library's star ratings** (24 Dec 2026, branch and thread `library-stars-simpler`, run sheet 3 step 18.1,
  Opus 5.6, effort high; the owner's decision): the security rules no longer prove every star average, which makes room for other parts of
  the app. Who may post, change, hide, show, delete and read a review is exactly as before. A write may change one item's score, to two
  whole numbers. The apps keep the stars right instead: the phone that opens an item's reviews puts a wrong score right, the full
  **Check the catalogue** recounts every item, and the screens never show more than 5 stars or fewer than 1. Rules change (45,421 tokens
  to 44,744); nobody sees more or less than before. The rules and the app may go live in either order.

Roadmap:
- add under Phase 6 – Member app and extras: ⬜ Library: switching on "View as" while the Library is open can leave it on "Fetching the books…" until another page is opened (found while building `library-stars-simpler`; it was there before)
- add under Phase 6 – Member app and extras: ⬜ Library: when **Check the catalogue** only put star ratings right, its message still says the catalogue was already right (`js/mod-library.js`; the check returns how many as `stars`)
