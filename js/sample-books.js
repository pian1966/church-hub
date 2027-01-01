/* Church & Trellis – the demo's library: 500 made-up books and other items, with a few deliberate mistakes so the Library's
 * checks can be tried (one author written several ways, near-identical titles, copies filed differently, a shared ISBN).
 * Only for the demo: never used when setting up a real church. No covers. Also made-up reviews and borrow counts. */
function makeDemoData() {
  'use strict';
  var data = makeSampleData(), made = demoBooks();
  data.settings.modules.library = true;
  data.books = made.books; data.loans = made.loans;
  data.bookReviews = made.reviews; data.libraryStats = made.stats;   // made-up stars, comments and times borrowed, so the stars and both sorts show
  // The demo's scheduled positions as a real church's are once its rosters are prepared (js/store.js backfillAssignmentState): published, with their
  // department and month. Here and not in sample.js, whose places the tests also use as those of a church that has not prepared them yet.
  data.assignments.forEach(function (a) {
    var of = function (list, id) { return list.filter(function (x) { return x.id === id; })[0]; };
    a.state = 'published'; a.teamId = of(data.positions, a.positionId).teamId; a.periodId = of(data.services, a.serviceId).date.slice(0, 7);
  });
  return data;
}
function demoBooks() {
  'use strict';
  var firsts = ['Amahle', 'Bernard', 'Chipo', 'Dorothea', 'Ephraim', 'Francesca', 'Gideon', 'Henrietta', 'Ignatius', 'Josephine'];
  var lasts = ['Abernethy', 'Buthelezi', 'Carmichael', 'Dlamini', 'Esterhuizen', 'Fairweather', 'Govender', 'Hollingworth'];
  var starts = ['Anchored', 'Brave', 'Courageous', 'Daily', 'Enduring', 'Forgiven', 'Generous', 'Humble', 'Intentional', 'Joyful', 'Kingdom', 'Listening', 'Merciful', 'Neighbourly', 'Ordinary', 'Patient', 'Restored', 'Steadfast', 'Thankful', 'Unshaken', 'Watchful', 'Wholehearted', 'Everlasting', 'Sacrificial', 'Prayerful'];
  var ends = ['Discipleship', 'Friendship', 'Marriage', 'Leadership', 'Worship', 'Parenting', 'Stewardship', 'Beginnings', 'Questions', 'Journeys', 'Promises', 'Conversations', 'Foundations', 'Reflections', 'Witness', 'Fellowship', 'Obedience', 'Devotion', 'Hospitality', 'Perseverance'];
  var shelves = [['Christian Living', ['Prayer', 'Marriage and family', 'Discipleship']], ['Theology', ['Doctrine of God', 'Salvation', 'The church']],
    ['Bible study', ['Old Testament', 'New Testament', 'Study guides']], ['Biography', ['Missionaries', 'Church history']], ['Children', ['Story books', 'Activity books']], ['Mission', ['Evangelism', 'Cross-cultural']]];
  var kinds = ['Book', 'Book', 'Book', 'Book', 'Book', 'Book', 'DVD', 'CD', 'Audiobook', 'Magazine', 'Game', 'Other'];
  var books = [], loans = [], pad = function (n, w) { return ('000000' + n).slice(-w); };
  function add(x) {
    var i = books.length, s = shelves[i % shelves.length];
    var b = Object.assign({ id: 'demo-b' + pad(i + 1, 3), kind: 'Book', cat: s[0], subcat: s[1][i % s[1].length], copies: i % 11 === 0 ? 3 : 1,
      acquired: (2020 + i % 7) + '-' + pad(1 + i % 11, 2) + '-' + pad(1 + i % 28, 2), how: ['Bought', 'Donated', 'Other'][i % 3],
      from: ['Howick Book Corner', 'A church family', 'Book fair'][i % 3], shelf: 'ABCDEF'[i % 6] + (1 + i % 5), isbn: '978-0-00-' + pad(i + 1, 6) + '-0',
      note: i % 9 === 0 ? 'Some pencil notes inside.' : 'Demo item.', out: 0 }, x);
    if (!b.summary) { b.summary = 'A made-up summary for the demo: ' + b.title + ' looks at ' + b.subcat.toLowerCase() + ' in everyday church life.'; if (i % 4 === 0) b.summaryAi = true; }
    books.push(b); return b;
  }
  // The deliberate mistakes
  add({ title: 'The Cross of Christ', author: 'John Stott', cat: 'Theology', subcat: 'Salvation' });
  add({ title: 'Cross of Christ', author: 'Stott John', cat: 'Christian Living', subcat: 'Discipleship' });
  add({ title: 'Basic Christianity', author: 'John Stott', cat: 'Theology', subcat: 'Salvation' });
  add({ title: 'Basic Christianity: Study Edition', author: 'Stott, J.', cat: 'Bible study', subcat: 'Study guides' });
  add({ title: 'Walking in Hope', author: 'Mary Ndlovu', cat: 'Christian Living', subcat: 'Prayer' });
  add({ title: 'Walking in Hopes', author: 'Ndlovu Mary', cat: 'Christian Living', subcat: 'Prayer' });
  add({ title: 'Letters to a Young Elder', author: 'Peter Mokoena', cat: 'Theology', subcat: 'The church', isbn: '978-0-00-999999-0' });
  add({ title: 'Elders: A Handbook', author: 'Peter Mokoena', cat: 'Christian Living', subcat: 'Discipleship', isbn: '978-0-00-999999-0' });
  for (var n = 0; books.length < 500; n++) {
    // every pairing of a first and last word once, in a scattered order
    var k = (n * 7) % (starts.length * ends.length), i = books.length;
    add({ title: starts[k % starts.length] + ' ' + ends[Math.floor(k / starts.length)], author: firsts[i % firsts.length] + ' ' + lasts[(i * 3) % lasts.length], kind: kinds[i % kinds.length] });
  }
  // A few in other states, so every tab has something
  books.slice(20, 26).forEach(function (b) { b.repairing = true; });
  books.slice(20, 23).forEach(function (b) { b.damaged = true; });
  ['Withdrawn', 'Lost', 'Damaged', 'Given away', 'Other'].forEach(function (why, j) { var b = books[30 + j]; b.removed = '2026-10-0' + (j + 1); b.why = why; b.whyNote = 'Demo note'; });
  var today = new Date(), day = function (d) { var x = new Date(today.getFullYear(), today.getMonth(), today.getDate() + d, 12); return x.toISOString().slice(0, 10); };
  books.slice(40, 52).forEach(function (b, j) {
    b.out = 1;
    loans.push({ id: 'demo-l' + j, bookId: b.id, title: b.title, personId: '', name: 'Demo visitor ' + (j + 1), mobile: '000 000 0000', visitor: true, out: day(-30 + j * 2), due: day(-9 + j * 2), back: '', note: '' });
  });
  // Made-up reviews (by people in the sample list; one is hidden, which does not count) and times borrowed
  var who = [['p14', 'Tim Jacobs'], ['p15', 'Clare Jacobs'], ['p17', 'Megan Smith'], ['p18', 'David Smith'], ['p19', 'Sam Peters'], ['p20', 'Kavi Govender'], ['p21', 'Thabo Nkosi'], ['p22', 'Ayanda Nkosi'], ['p25', 'Faith Adams'], ['p27', 'Ruth Daniels']];
  var words = ['Clear and kind. I read it twice.', 'Helpful for our home group.', 'A bit slow at the start, then it opened up.', 'Gave me a lot to pray about.', 'Short chapters, easy to pick up again.', 'Not for me, but others may like it.', 'Honest and encouraging.', 'I lent my own copy to a friend afterwards.'];
  var reviews = [], ratings = { id: 'ratings', b: {}, last: '', at: '' }, borrows = { id: 'borrows', n: {}, since: '2025-12-01' };
  books.forEach(function (b, i) {
    if (b.removed || i < 8) return;
    var count = i % 7 === 0 ? 0 : 1 + (i * 3) % 6;   // how many reviews it has (some none)
    for (var k = 0; k < count && k < who.length; k++) {
      var w = who[(i + k * 3) % who.length], stars = 1 + ((i * 5 + k * 3) % 5);
      if (stars < 3 && (i + k) % 4) stars += 2;
      var r = { id: w[0] + '~' + b.id, bookId: b.id, personId: w[0], name: w[1], stars: stars, text: words[(i + k) % words.length], agreed: true, notice: 1, hidden: false,
        at: '2026-11-' + pad(1 + (i + k) % 28, 2) + ' 1' + (k % 10) + ':' + pad((i * 7) % 60, 2) };
      if (i === 17 && k === 1) { r.hidden = true; r.hiddenBy = 'p14'; r.hiddenAt = '2026-12-01 09:00'; r.text = 'Hidden in the demo, so the librarians can see how that looks.'; }
      reviews.push(r);
      if (!r.hidden) { var x = ratings.b[b.id] = ratings.b[b.id] || { s: 0, c: 0 }; x.s += stars; x.c++; ratings.last = r.id; ratings.at = r.at; }
    }
    var times = (i * 13) % 17; if (i % 5 === 0) times += 9;
    if (times > 3) borrows.n[b.id] = times;
  });
  loans.forEach(function (l) { borrows.n[l.bookId] = Math.max(borrows.n[l.bookId] || 0, 1); });
  return { books: books, loans: loans, reviews: reviews, stats: [ratings, borrows] };
}
if (typeof module !== 'undefined') module.exports = demoBooks;
