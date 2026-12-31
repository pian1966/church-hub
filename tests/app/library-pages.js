/* Church & Trellis – browser test, part: the Library's catalogue on a few pages, and saving books safely
 * (docs/architecture/handover/library-reads-design.md, job 1 – section 12's browser checks). 701 made-up items: the demo's 500 and 201 more.
 * Each person signs in afresh; what one leaves in the (stand-in) database is where the next one starts. */
'use strict';
module.exports = async function ({ seedDocs, session, check, finish, ROOT, path }) {
  const L = require(path.join(ROOT, 'js/library.js')), demo = require(path.join(ROOT, 'js/sample-books.js'))();
  const ADMIN = 'linda.pillay@example.com', MEMBER = 'tim.jacobs@example.com', ATTENDEE = 'jason.naidoo@example.com', LIBRARIAN = 'megan.smith@example.com';
  const COVER = 'data:image/jpeg;base64,' + Buffer.from('a cover').toString('base64'), COVER2 = 'data:image/jpeg;base64,' + Buffer.from('a new cover').toString('base64');
  function libSeed() {
    const seed = seedDocs(), st = seed['settings/church'];
    st.modules = Object.assign({}, st.modules, { library: true });
    st.librarianIds = ['p17']; st.librarianReviewedAt = new Date().toISOString();
    const made = demo.books.map(b => Object.assign({}, b));
    for (let i = 0; i < 201; i++) made.push({ id: 'xb' + String(i).padStart(3, '0'), kind: 'Book', title: 'Extra title ' + i, author: 'Writer ' + (i % 17), cat: 'Theology', subcat: 'Salvation',
      copies: i === 2 ? 2 : 1, acquired: '2025-01-01', how: 'Bought', from: 'Book fair', shelf: 'Z' + (i % 5), isbn: '', note: 'Extra.', out: i === 1 ? 1 : 0 });
    made.forEach((b, i) => {
      const x = Object.assign({}, b); delete x.id;
      x.createdAt = '2026-0' + (1 + i % 9) + '-1' + (i % 10) + ' 08:00'; x.updatedAt = '2026-10-01 08:00';
      if (b.id === 'xb010') x.cover = 'v1';
      seed['books/' + b.id] = x;
    });
    seed['covers/xb010'] = { data: COVER };
    demo.loans.forEach(l => { const x = Object.assign({}, l); delete x.id; seed['loans/' + l.id] = x; });   // the demo's own loans: its books' numbers on loan match them
    seed['loans/la1'] = { bookId: 'xb001', title: 'Extra title 1', personId: 'p15', name: 'Clare Jacobs', mobile: '082 000 1555', visitor: false, out: '2026-12-01', due: '2026-12-22', back: '' };
    return seed;
  }
  const ev = (s, fn, arg) => s.page.evaluate(fn, arg);
  const open = async s => { await s.go('library/all'); await s.page.waitForFunction(() => Store.needed('books'), null, { timeout: 15000 }); await s.page.waitForSelector('.lib-book', { state: 'attached', timeout: 15000 }); await s.settle(); };
  const reads = s => ev(s, () => { const r = Store.stats().reads; return { by: r.by || {}, lists: r.lists || {} }; });
  // What a person sees: the items as the screens get them (catalogue boxes and the number on loan), the status tabs and their counts, the rows
  const view = s => ev(s, () => ({
    items: JSON.stringify(Store.list('books').map(b => Object.assign(Library.pageEntry(b), { id: b.id, out: +b.out || 0 })).sort((a, b) => a.id < b.id ? -1 : 1)),
    tabs: [...document.querySelectorAll('#lib-filter-status option')].map(o => o.value + ':' + ((o.textContent.match(/\((\d+)\)$/) || [])[1] || '')).join(','),
    rows: +(document.getElementById('lib-count').textContent.match(/\d+/) || [0])[0], drawn: document.querySelectorAll('.lib-book').length,   // how many items the list holds, and how many of them are on the page
    sorted: (() => { const b = document.getElementById('lib-sort'); if (b) { b.value = 'author'; b.dispatchEvent(new Event('change', { bubbles: true })); } return [...document.querySelectorAll('.lib-book')].slice(0, 30).map(r => r.dataset.title).join('|'); })()
  }));
  const listed = s => ev(s, () => +(document.getElementById('lib-count').textContent.match(/\d+/) || [0])[0]);
  const find = async (s, words) => { await s.page.fill('#lib-filter-q', words); await s.page.waitForTimeout(50); };   // an item further down is found by the search
  const pagesOf = docs => Object.keys(docs).filter(k => /^libraryCatalogue\/p\d{4}$/.test(k)).sort();
  const entriesOf = (docs, id) => pagesOf(docs).filter(k => docs[k].b && docs[k].b[id]).map(k => docs[k].b[id]);
  const openHash = async s => { await s.page.evaluate(() => { location.hash = '#/library/all'; }); await s.page.waitForFunction(() => Store.needed('books'), null, { timeout: 15000 }); await s.page.waitForSelector('.lib-book', { state: 'attached', timeout: 15000 }); await s.settle(); };
  const outOf = (docs, id) => (((docs['libraryStats/out'] || {}).o || {})[id]) || 0;

  console.log('Library on a few pages – before any pages:');
  const start = libSeed(), before = {};
  let s = await session(MEMBER, start); await open(s);
  let r = await reads(s);
  check(r.by.books === 701 && (await ev(s, () => Store.libraryPagesState().mode)) === 'books', 'before any pages: the Library opens from books, as today (701 read)');
  before.member = await view(s);
  check(before.member.rows > 600 && before.member.items.split('"id":').length - 1 === 701 && before.member.items.includes('"id":"xb001","out":1'), '…every item is there, with what is on loan');
  check(before.member.drawn === 20, 'only the first 20 are drawn');
  await finish(s);
  s = await session(ATTENDEE, start); await open(s); before.attendee = await view(s); await finish(s);
  s = await session(LIBRARIAN, start); await open(s); await s.page.waitForTimeout(1800); await s.settle();
  before.librarian = await view(s);
  check(!pagesOf(await s.docsNow()).length, 'a librarian who is not an Administrator never makes the pages');
  await finish(s);

  console.log('Library on a few pages – the move (an Administrator opens the Library):');
  s = await session(ADMIN, start);
  await ev(s, () => { window.__news = []; Store.onLibraryPages(x => window.__news.push(x)); });
  await open(s);
  await s.page.waitForFunction(() => window.__news.some(x => x.kind === 'moved' || x.kind === 'failed'), null, { timeout: 15000 }); await s.settle();
  let docs = await s.docsNow(), news = await ev(s, () => window.__news);
  const writes = await ev(s, () => window.__fake.writes);
  const move = writes.find(w => w.some(p => /^libraryCatalogue\//.test(p)));
  check(news.length === 1 && news[0].kind === 'moved' && news[0].pages === 4 && news[0].items === 701, 'the move happens by itself on the Administrator’s phone: 701 items on 4 pages');
  check(!!move && move.length === 5 && move.filter(p => /^libraryCatalogue\/p000[1-4]$/.test(p)).length === 4 && move.includes('libraryStats/out'), '…the 4 pages and what is on loan in one write');
  const sizes = pagesOf(docs).map(k => Object.keys(docs[k].b).length);
  check(sizes.join() === '200,200,200,101' && pagesOf(docs).every(k => docs[k].v === 1 && !docs[k].off && docs[k]._at) && JSON.stringify(docs['libraryStats/out'].o) === JSON.stringify(L.outFromLoans(Object.keys(start).filter(k => /^loans\//.test(k)).map(k => start[k]))) && docs['libraryStats/out'].o.xb001 === 1, '…200 to a page, and the mirror made from the loans');
  check(L.diffEmpty(L.pagesDiff(Object.keys(docs).filter(k => /^books\//.test(k)).map(k => Object.assign({ id: k.slice(6) }, docs[k])), pagesOf(docs).reduce((m, k) => (m[k.slice(17)] = docs[k], m), {}))), '…read back: the pages say exactly what the books say');
  check(Object.values(docs).some(a => a && a.action === 'Moved the Library catalogue onto 4 pages (701 items)'), '…and the audit log says so (counts only, no names)');
  check(Object.keys(docs).filter(k => /^books\//.test(k)).every(k => !('_at' in docs[k])) && Object.keys(docs).filter(k => /^books\//.test(k)).length === 701, 'books/{id} stays the real record: all 701 still there, none given _at');
  check((await ev(s, () => Store.libraryPagesState())).on && (await ev(s, () => Store.list('books').length)) === 701, 'the Administrator’s own Library carries on from the pages');
  await finish(s);
  const paged = docs;

  console.log('Library on a few pages – opening it afterwards:');
  s = await session(MEMBER, paged); await open(s); r = await reads(s);
  const memberCost = (r.by.libraryCatalogue || 0) + (r.by.libraryStats || 0) + (r.by.libraryPolicy || 0);
  check(!r.by.books && r.by.libraryCatalogue === 4 && memberCost <= 8, 'a member opening the Library is charged ' + memberCost + ' records (8 or fewer), none from books');
  check(r.lists.libraryCatalogue === 4, 'Speed details: libraryCatalogue 4');
  let after = await view(s);
  check(after.items === before.member.items && after.tabs === before.member.tabs && after.rows === before.member.rows && after.sorted === before.member.sorted, 'a member sees the same items, tabs, counts, rows and sort order as before the move');
  await finish(s);
  s = await session(ATTENDEE, paged); await open(s); after = await view(s);
  check(after.items === before.attendee.items && after.tabs === before.attendee.tabs && after.rows === before.attendee.rows && after.sorted === before.attendee.sorted, 'an attendee sees the same as before the move');
  await finish(s);
  s = await session(LIBRARIAN, paged); await open(s); await s.page.waitForTimeout(1800); await s.settle();
  r = await reads(s);
  const libCost = (r.by.libraryCatalogue || 0) + (r.by.libraryStats || 0) + (r.by.libraryPolicy || 0) + (r.by.libraryDuplicateIgnores || 0) + (r.by.books || 0);
  check((r.by.books || 0) <= 1 && libCost <= 11, 'a librarian opening the Library is charged about 10 (' + libCost + '), the quick check 1 read when nothing was saved since');
  after = await view(s);
  check(after.items === before.librarian.items && after.tabs === before.librarian.tabs && after.rows === before.librarian.rows && after.sorted === before.librarian.sorted, 'a librarian sees the same as before the move');

  console.log('Library on a few pages – saving safely (a librarian):');
  // F1: a member asks to borrow while this phone holds the older record; the librarian then changes the title
  const older = await ev(s, () => JSON.parse(JSON.stringify(Store.get('books', 'xb000'))));
  await ev(s, async () => {
    const F = window.__fake, db = firebase.firestore(), me = firebase.auth().currentUser, b = db.batch();
    F.setUser({ email: 'tim.jacobs@example.com', emailVerified: true });
    b.set(db.doc('loans/lnF1'), { bookId: 'xb000', title: 'Extra title 0', personId: 'p14', name: 'Tim Jacobs', mobile: '082 000 1518', visitor: false, out: '2026-12-09', due: '2026-12-30', back: '', note: '', status: 'pending', requestedAt: '2026-12-09T10:00:00Z' });
    b.update(db.doc('books/xb000'), { out: 1, lastClaimId: 'lnF1' });
    b.update(db.doc('libraryStats/out'), new firebase.firestore.FieldPath('o', 'xb000'), 1, 'last', 'xb000', 'at', firebase.firestore.FieldValue.serverTimestamp());
    const done = b.commit(); F.setUser(me); await done;
  });
  await ev(s, x => { Store.put('books', Object.assign(x, { title: 'Extra title 0 (revised)' })); }, older); await s.settle();
  docs = await s.docsNow();
  check(docs['loans/lnF1'].status === 'pending' && docs['books/xb000'].out === 1 && docs['books/xb000'].lastClaimId === 'lnF1' && outOf(docs, 'xb000') === 1 &&
    docs['books/xb000'].title === 'Extra title 0 (revised)' && entriesOf(docs, 'xb000').map(e => e.title).join() === 'Extra title 0 (revised)',
    'F1: a member’s request made while the librarian’s phone held the older record is still pending after the librarian changes the title – out is 1 on the book and the mirror, the new title on both');
  const lastSave = (await ev(s, () => window.__fake.writes)).filter(w => w.includes('books/xb000')).pop();
  check(!!lastSave && lastSave.length === 2 && lastSave.some(p => /^libraryCatalogue\//.test(p)), '…the title went to the book and its page in one write');

  // Lending: one write of four records; no free copy: nothing written
  const lend = (bid, name) => ev(s, async ([b, n]) => {
    const r = Library.lend(Store.get('books', b), Library.borrower(null, { name: n, mobile: '072 555 0101' }), Hub.today(), '', Store.list('loans'));
    try { const l = await Store.libraryLend(b, r ? r.loan : { bookId: b, title: 'x', personId: '', name: n, mobile: '072 555 0101', visitor: true, out: Hub.today(), due: Hub.today(), back: '' }); return l.id; } catch (e) { return 'refused:' + (e.code || e.message); }
  }, [bid, name]);
  const n0 = (await ev(s, () => window.__fake.writes)).length;
  const l1 = await lend('xb002', 'Jane Visitor'); await s.settle(); docs = await s.docsNow();
  const w1 = (await ev(s, () => window.__fake.writes)).slice(n0).find(w => w.includes('loans/' + l1));
  check(!!w1 && w1.length === 4 && ['books/xb002', 'libraryStats/out', 'libraryStats/borrows'].every(p => w1.includes(p)) && docs['books/xb002'].out === 1 && outOf(docs, 'xb002') === 1 && docs['libraryStats/borrows'].n.xb002 === 1,
    'lending is one write of four records: the loan, the book, the mirror and the times borrowed');
  const nW = (await ev(s, () => window.__fake.writes)).length, nL = Object.keys(docs).filter(k => /^loans\//.test(k)).length;
  const none = await lend('xb001', 'Too Late'); await s.settle(); docs = await s.docsNow();
  check(none === 'refused:none' && (await ev(s, () => window.__fake.writes)).length === nW && Object.keys(docs).filter(k => /^loans\//.test(k)).length === nL && docs['books/xb001'].out === 1, '…a lend with no free copy writes nothing (no loan left behind)');
  const l2 = await lend('xb002', 'Second Visitor'); await s.settle();
  await ev(s, id => Store.libraryReturn(id, 'Cover torn', true, ''), l1); await s.settle(); docs = await s.docsNow();
  const entry = id => entriesOf(docs, id)[0] || {};
  check(docs['loans/' + l1].back && docs['loans/' + l1].returnNote === 'Cover torn' && docs['books/xb002'].out === 1 && outOf(docs, 'xb002') === 1 && docs['books/xb002'].damaged === true && entry('xb002').damaged === true && entry('xb002').repairing === true,
    'a return moves the book and the mirror together (and “damaged” reaches the page too)');
  await ev(s, id => Store.libraryLost(id, ''), l2); await s.settle(); docs = await s.docsNow();
  check(docs['loans/' + l2].lost === true && docs['books/xb002'].out === 0 && docs['books/xb002'].copies === 1 && entry('xb002').copies === 1 && outOf(docs, 'xb002') === 0, 'lost: the book has one copy fewer and nothing out, on the book, its page and the mirror');
  await ev(s, () => { Store.put('books', Library.damage(Store.get('books', 'xb002'), false)); }); await s.settle();
  const l3 = await lend('xb002', 'Third Visitor'); await s.settle();
  await ev(s, id => Store.libraryLoanPurge(id, ''), l3); await s.settle(); docs = await s.docsNow();
  check(!docs['loans/' + l3] && docs['books/xb002'].out === 0 && outOf(docs, 'xb002') === 0, 'deleting a loan still out gives its copy back on the book and the mirror');
  await ev(s, () => Store.verifyLibraryLoan('lnF1', false, Hub.today(), 'p17')); await s.settle(); docs = await s.docsNow();
  check(docs['loans/lnF1'].status === 'rejected' && docs['books/xb000'].out === 0 && outOf(docs, 'xb000') === 0, 'a request turned down gives its copy back on the book and the mirror');
  check(Object.keys(docs).filter(k => /^books\//.test(k)).every(k => !('_at' in docs[k])), 'still no _at on any book');

  // An import: one write per page per batch; a full page sends the rest to a new page
  const nI = (await ev(s, () => window.__fake.writes)).length;
  await ev(s, () => Store.booksPatch(Array.from({ length: 250 }, (_, i) => Library.book({ title: 'Imported ' + i, author: 'Someone', copies: 1, acquired: Hub.today() })), 'Imported 250 items'));
  await s.settle(); docs = await s.docsNow();
  const imp = (await ev(s, () => window.__fake.writes)).slice(nI).filter(w => w.some(p => /^books\//.test(p)));
  check(imp.length === 1 && imp[0].filter(p => /^libraryCatalogue\//.test(p)).length === 2 && Object.keys(docs['libraryCatalogue/p0004'].b).length === 200 && Object.keys(docs['libraryCatalogue/p0005'].b).length === 151,
    'an import of 250 items: 2 page writes in its batch – page 4 filled to 200, and the next item opens page 5');
  await finish(s);

  console.log('Library on a few pages – behind the app’s back:');
  // An older copy of the app saves a whole book (books/{id} only); another deletes one
  docs = JSON.parse(JSON.stringify(docs));
  docs['books/xb003'] = Object.assign({}, docs['books/xb003'], { title: 'Changed by an older app', updatedAt: new Date().toISOString().slice(0, 16).replace('T', ' ') });
  delete docs['books/xb004'];
  s = await session(MEMBER, docs); await open(s);
  const gone = await ev(s, async () => { try { await Store.requestLibraryLoan('xb004', { bookId: 'xb004', title: 'Extra title 4', personId: 'p14', name: 'Tim Jacobs', mobile: '082 000 1518', visitor: false, out: Hub.today(), due: Hub.today(), back: '', note: '' }); return 'requested'; } catch (e) { return e.message; } });
  check(gone === 'This item is no longer in the library.', 'asking to borrow an item deleted behind the app’s back says it is no longer in the library');
  s.errs.length = 0;   // that refusal is reported on purpose
  await finish(s);
  s = await session(LIBRARIAN, docs); await open(s); await s.page.waitForTimeout(1800); await s.settle();
  let d2 = await s.docsNow();
  check(entriesOf(d2, 'xb003').map(e => e.title).join() === 'Changed by an older app', 'an older copy’s save reaches the page at the next librarian visit (the quick check)');
  const full = await ev(s, () => Store.libraryCatalogueCheck(true)); await s.settle(); d2 = await s.docsNow();
  check(!!full && full.full && full.dropped === 1 && !entriesOf(d2, 'xb004').length && !!d2['libraryStats/out'].full, 'the full check drops the entry of a book deleted behind the app’s back');
  await finish(s);

  // The full check also adds up every item's stars again (library-stars-simpler): the database doesn't prove the averages
  console.log('Library on a few pages – the full check recounts the stars:');
  const starDocs = JSON.parse(JSON.stringify(d2)), secs = n => ({ seconds: Math.round(Date.now() / 1000) - n, nanoseconds: 0 });
  const rev = (pid, bid, stars, hidden) => { starDocs['bookReviews/' + pid + '~' + bid] = { bookId: bid, personId: pid, name: 'Made Up', stars, text: 'A good read', agreed: true, notice: 1, hidden: !!hidden, at: secs(9000) }; };
  rev('p15', 'xb010', 4); rev('p18', 'xb010', 5); rev('p19', 'xb010', 1, true); rev('p15', 'xb011', 3); rev('p18', 'xb013', 2);
  starDocs['libraryStats/ratings'] = { b: { xb010: { s: 50, c: 10 }, xb012: { s: 5, c: 1 }, xb013: { s: 2, c: 1 } }, last: 'p15~xb010', at: secs(900) };   // xb010 wrong, xb011 wiped, xb012 with no review, xb013 right
  const recounts = docs => Object.values(docs).filter(a => a && /^Checked the Library catalogue/.test(a.action || '')).map(a => a.action);
  const was0 = recounts(starDocs).length, RIGHT = '{"xb010":{"s":9,"c":2},"xb012":{"s":0,"c":0},"xb013":{"s":2,"c":1},"xb011":{"s":3,"c":1}}';
  const starsOf = async x => JSON.stringify((await x.docsNow())['libraryStats/ratings'].b);
  s = await session(LIBRARIAN, starDocs); await open(s); await s.page.waitForTimeout(1800); await s.settle();
  check(await starsOf(s) === JSON.stringify(starDocs['libraryStats/ratings'].b) && !(await reads(s)).by.bookReviews, 'the quick check, when a librarian opens the Library, reads no reviews and leaves the stars');
  let sr = (await reads(s)).by, f1 = await ev(s, () => Store.libraryCatalogueCheck(true)); await s.settle(); let sd = await s.docsNow(), sr2 = (await reads(s)).by;
  check(f1.stars === 3 && await starsOf(s) === RIGHT, 'the full check puts right every item whose stars differ: one nobody opened, one that was wiped, one with no reviews left');
  check(recounts(sd).length === was0 + 1 && / 3 star ratings put right$/.test(recounts(sd).pop()), '…and the audit log says how many (a count only, no names)');
  check(sr2.bookReviews === 4, '…for one read for each review that isn’t hidden (' + sr2.bookReviews + ')');
  f1 = await ev(s, () => Store.libraryCatalogueCheck(true)); await s.settle(); sd = await s.docsNow();
  check(f1.stars === 0 && recounts(sd).length === was0 + 1 && await starsOf(s) === RIGHT, 'checked again: nothing to put right, and nothing in the audit log');
  await finish(s);
  s = await session(LIBRARIAN, starDocs); await open(s); await s.page.waitForTimeout(1800); await s.settle();
  await ev(s, () => {   // someone rates an item just after the first one is put right
    const F = window.__fake; let once = false;
    F.afterApply = ops => { if (once || !ops.some(o => o.path === 'libraryStats/ratings')) return; once = true; const r = F.docs['libraryStats/ratings']; r.b.xb020 = { s: 5, c: 1 }; r.last = 'p20~xb020'; };
  });
  f1 = await ev(s, () => Store.libraryCatalogueCheck(true)); await s.settle();
  check(f1.stars === 1 && JSON.stringify((await s.docsNow())['libraryStats/ratings'].b.xb020) === '{"s":5,"c":1}', 'someone rates an item in the middle: the recount stops there and touches nothing of theirs');
  await finish(s);
  s = await session(LIBRARIAN, starDocs); await open(s); await s.page.waitForTimeout(1800); await s.settle();
  const fullBefore = (await s.docsNow())['libraryStats/out'].at.seconds;
  await ev(s, () => { window.__fake.failWrite = /libraryStats\/ratings/; }); f1 = await ev(s, () => Store.libraryCatalogueCheck(true)); await s.settle();
  check(!!f1 && f1.stars === 0 && (await s.docsNow())['libraryStats/out'].at.seconds > fullBefore, 'a recount that fails doesn’t stop the rest of the check');
  await finish(s);

  console.log('Library on a few pages – switched off, and on again:');
  s = await session(ADMIN, d2); await open(s);
  await ev(s, () => Store.libraryPagesOff()); await s.settle(); let d3 = await s.docsNow();
  check(pagesOf(d3).every(k => d3[k].off === true && !Object.keys(d3[k].b).length) && (await ev(s, () => Store.libraryPagesState().mode)) === 'books' && (await ev(s, () => Store.list('books').length)) === d2Count(d2),
    '“Use the old way of loading”: every page switched off in one go, and the Administrator’s Library reads books again');
  await finish(s);
  s = await session(MEMBER, d3); await open(s); r = await reads(s);
  check(r.by.books > 900 && (await ev(s, () => Store.libraryPagesState().mode)) === 'books', 'switched off: the next opening reads books');
  await finish(s);
  d3 = JSON.parse(JSON.stringify(d3)); d3['books/xb005'].out = 1;   // a number on loan with no loan behind it (an older copy's mistake)
  s = await session(ADMIN, d3); await open(s); await s.page.waitForTimeout(1800);
  const still = await s.docsNow();
  check(pagesOf(still).length && pagesOf(still).every(k => still[k].off === true), 'pages switched off are not turned on again by themselves');
  const on = await ev(s, () => Store.libraryPagesBuild()); await s.settle(); d3 = await s.docsNow();
  check(on.ok && pagesOf(d3).every(k => !d3[k].off) && (await ev(s, () => Store.libraryPagesState().on)), 'an Administrator turns them on again');
  check(d3['books/xb005'].out === 0 && outOf(d3, 'xb005') === 0, '…and a book whose number on loan disagrees with the loans is put right');
  await finish(s);
  s = await session(MEMBER, d3); await open(s); r = await reads(s);
  check(!r.by.books && (await ev(s, () => Store.libraryPagesState().on)), 'switched on again: the next opening reads the pages');
  await finish(s);

  // The final lock (job 2): the database lets a librarian change a book's number on loan only together with the mirror, in the same write
  console.log('Library on a few pages – the lock on the number on loan:');
  const wrote = (s, n, p) => ev(s, ([from, path]) => window.__fake.writes.slice(from).filter(w => w.includes(path)), [n, p]);
  const count = s => ev(s, () => window.__fake.writes.length);
  const gave = (s, id) => ev(s, i => Store.libraryReturn(i, '', false, ''), id);
  // A member asks to borrow, behind this page's back (as an older copy of the app sends it: no mirror)
  const asked = (s, bid, lid) => ev(s, async ([b, l]) => {
    const F = window.__fake, db = firebase.firestore(), me = firebase.auth().currentUser, w = db.batch();
    F.setUser({ email: 'tim.jacobs@example.com', emailVerified: true });
    w.set(db.doc('loans/' + l), { bookId: b, title: 'A book', personId: 'p14', name: 'Tim Jacobs', mobile: '082 000 1518', visitor: false, out: '2026-12-30', due: '2027-01-20', back: '', note: '', status: 'pending', requestedAt: '2026-12-30T10:00:00Z' });
    w.update(db.doc('books/' + b), { out: 1, lastClaimId: l });
    const done = w.commit(); F.setUser(me); await done;
  }, [bid, lid]);
  const ld = JSON.parse(JSON.stringify(d3)), loanOf = (bid, name) => ({ bookId: bid, title: 'A book', personId: '', name, mobile: '072 555 0101', visitor: true, out: '2026-12-20', due: '2027-01-10', back: '' });
  ld['libraryStats/out'].at = secs(900); ld['libraryStats/out'].o = Object.assign({}, ld['libraryStats/out'].o, { xb007: 1, xb008: 1 });
  ld['loans/lk6'] = loanOf('xb006', 'Made Up One');                                          // on loan, but neither the book nor the mirror says so
  ld['books/xb007'].out = 1;                                                                  // nothing on loan, but both say 1
  ld['loans/lk8'] = loanOf('xb008', 'Made Up Two'); ld['books/xb008'].out = 0;               // the mirror is right, the book is not
  // (one item at a time: the stand-in's transactions don't start again when two of them meet, as the database's do)
  for (const [id, want] of [['xb006', 1], ['xb007', 0]]) {
    const one = JSON.parse(JSON.stringify(ld)); if (!want) delete one['loans/lk6']; else { delete one['libraryStats/out'].o.xb007; one['books/xb007'].out = 0; }
    s = await session(LIBRARIAN, one); await open(s); await s.page.waitForTimeout(1800); await s.settle(); docs = await s.docsNow();
    check(docs['books/' + id].out === want && outOf(docs, id) === want, 'the catalogue check still puts a book and the mirror right together, ' + (want ? 'up' : 'down'));
    if (want) await finish(s);
  }
  let nK = await count(s);
  await ev(s, () => Store.libraryOutSync(['xb008'])); await s.settle(); docs = await s.docsNow();
  let wK = await wrote(s, nK, 'books/xb008');
  check(docs['books/xb008'].out === 1 && outOf(docs, 'xb008') === 1 && wK.length === 1 && wK[0].join() === 'books/xb008,libraryStats/out', '“Same book”: a book’s number is put right although the mirror was right already – the mirror goes with it in the same write');
  nK = await count(s); await ev(s, () => Store.libraryOutSync(['xb008'])); await s.settle();
  check(!(await wrote(s, nK, 'books/xb008')).length && !(await wrote(s, nK, 'libraryStats/out')).length, '…and with both right nothing is written');
  // An older copy of the app: a whole record with the number it remembers, and a lend in separate saves without the mirror
  const oldRec = JSON.parse(JSON.stringify(docs['books/xb009']));
  await asked(s, 'xb009', 'lnK9');
  const oldSave = await ev(s, async ([rec]) => {
    const db = firebase.firestore(), tell = p => p.then(() => 'saved', e => e.code);
    return [await tell(db.doc('books/xb009').set(Object.assign({}, rec, { title: 'From an older copy' }))), await tell(db.doc('books/xb011').update({ out: 1 }))];
  }, [oldRec]);
  await s.settle(); docs = await s.docsNow();
  check(oldSave.join() === 'permission-denied,permission-denied' && docs['books/xb009'].out === 1 && docs['books/xb009'].lastClaimId === 'lnK9' && docs['books/xb009'].title === oldRec.title && docs['loans/lnK9'].status === 'pending' && docs['books/xb011'].out === 0,
    'an older copy’s whole record with an old number is refused, and the member’s request is still there; so is its lend without the mirror');
  await ev(s, () => { window.__fake.denied.length = 0; });   // those two refusals are on purpose
  // Each change reads the mirror once, as it did when this phone already held it
  const outGets = () => ev(s, () => window.__fake.serverGets['libraryStats/out'] || 0), g0 = await outGets(), lk1 = await lend('xb012', 'Read Once'); await s.settle();
  check((await outGets()) - g0 === 1, 'lending reads the mirror once (no read more than before)');
  await gave(s, lk1); await s.settle(); await finish(s);

  // The pages switched off: the mirror is still kept
  s = await session(ADMIN, docs); await open(s); await ev(s, () => Store.libraryPagesOff()); await s.settle();
  const lk2 = await lend('xb012', 'Old Way'); await s.settle(); docs = await s.docsNow();
  check(!/^refused/.test(lk2) && (await ev(s, () => Store.libraryPagesState().mode)) === 'books' && docs['books/xb012'].out === 1 && outOf(docs, 'xb012') === 1, 'with the pages switched off, lending still writes the mirror');
  await gave(s, lk2); await s.settle(); docs = await s.docsNow();
  check(docs['books/xb012'].out === 0 && outOf(docs, 'xb012') === 0, '…and so does a return');
  await finish(s);

  // No mirror yet (a church whose catalogue was never put on pages): a member's request does without; a librarian's change makes it
  s = await session(MEMBER, libSeed()); await open(s);
  const req = await ev(s, async () => { try { await Store.requestLibraryLoan('xb013', { bookId: 'xb013', title: 'Extra title 13', personId: 'p14', name: 'Tim Jacobs', mobile: '082 000 1518', visitor: false, out: Hub.today(), due: Hub.today(), back: '', note: '' }); return 'requested'; } catch (e) { return e.code || e.message; } });
  await s.settle(); docs = await s.docsNow();
  check(req === 'requested' && docs['books/xb013'].out === 1 && !docs['libraryStats/out'], 'no mirror yet: a member can ask to borrow, and doesn’t make one');
  await finish(s);
  const noMirror = docs, pend = Object.keys(docs).filter(k => /^loans\//.test(k) && docs[k].bookId === 'xb013')[0].slice(6);
  s = await session(LIBRARIAN, noMirror); await open(s); nK = await count(s);
  const lk3 = await lend('xb014', 'First Ever'); await s.settle(); docs = await s.docsNow(); wK = await wrote(s, nK, 'books/xb014');
  check(!/^refused/.test(lk3) && docs['books/xb014'].out === 1 && JSON.stringify(docs['libraryStats/out'].o) === '{"xb014":1}' && docs['libraryStats/out'].last === 'xb014' && !!docs['libraryStats/out'].at && wK.length === 1 && wK[0].length === 4 && wK[0].includes('libraryStats/out'),
    'no mirror yet: the first lend makes it, in the same write');
  await gave(s, lk3); await s.settle(); docs = await s.docsNow();
  check(docs['books/xb014'].out === 0 && outOf(docs, 'xb014') === 0 && !pagesOf(docs).length, '…a return moves it, and the Library still opens the old way');
  await finish(s);
  for (const [what, id, fn] of [['a request turned down', 'xb013', i => Store.verifyLibraryLoan(i, false, Hub.today(), 'p17')], ['a return', 'xb001', () => Store.libraryReturn('la1', '', false, '')],
    ['a lost item', 'xb001', () => Store.libraryLost('la1', '')], ['deleting a loan', 'xb001', () => Store.libraryLoanPurge('la1', '')], ['“Same book”', 'xb013', () => Store.libraryOutSync(['xb013'])]]) {
    const seed = JSON.parse(JSON.stringify(noMirror)); if (what === '“Same book”') seed['books/xb013'].out = 0;   // its loan is there, its number is not
    s = await session(LIBRARIAN, seed); await open(s); await ev(s, fn, pend); await s.settle(); docs = await s.docsNow();
    const want = what === '“Same book”' ? 1 : 0;
    check(docs['books/' + id].out === want && !!docs['libraryStats/out'] && outOf(docs, id) === want && docs['libraryStats/out'].last === id, 'no mirror yet: ' + what + ' makes it too');
    await finish(s);
  }

  console.log('Library on a few pages – a move that doesn’t check out:');
  s = await session(ADMIN, libSeed());
  await ev(s, () => {
    window.__news = []; Store.onLibraryPages(x => window.__news.push(x));
    let once = false;
    window.__fake.afterApply = ops => { if (once || !ops.some(o => /^libraryCatalogue\//.test(o.path))) return; once = true; const p = window.__fake.docs['libraryCatalogue/p0002']; delete p.b[Object.keys(p.b)[3]]; };
  });
  await open(s);
  await s.page.waitForFunction(() => window.__news.some(x => x.kind === 'failed'), null, { timeout: 15000 }); await s.settle();
  docs = await s.docsNow();
  check(pagesOf(docs).length === 4 && pagesOf(docs).every(k => docs[k].off === true && !Object.keys(docs[k].b).length) && Object.values(docs).some(a => a && /^Tried to put the Library catalogue on pages/.test(a.action || '')),
    'a read-back that differs: the pages are switched off again, and the audit log says so');
  check((await ev(s, () => window.__news.find(x => x.kind === 'failed'))).items === 701 && (await ev(s, () => Store.libraryPagesState().mode)) === 'books' && (await ev(s, () => Store.list('books').length)) === 701 && (await listed(s)) >= before.member.rows,
    '…the Administrator is told (for the screen to say “Nothing has changed”), and the Library works as before');
  await finish(s);

  console.log('Library on a few pages – offline, and with the day’s allowance used up:');
  s = await session(MEMBER, paged); await s.go('home'); await s.settle();
  await s.page.context().setOffline(true);
  await openHash(s);
  check((await ev(s, () => Store.libraryPagesState().on)) && (await listed(s)) === before.member.rows, 'offline: the Library opens from the phone’s copy of the pages');
  await s.page.context().setOffline(false);
  await finish(s);
  s = await session(MEMBER, paged); await s.go('home'); await s.settle();
  await ev(s, () => {
    const Q = firebase.firestore().collection('x').constructor.prototype, get = Q.get;
    Q.get = function (o) { if (this.coll === 'libraryCatalogue' && !(o && o.source === 'cache')) { const e = new Error('Quota exceeded'); e.code = 'resource-exhausted'; return Promise.reject(e); } return get.call(this, o); };
  });
  await open(s);
  check((await ev(s, () => Store.libraryPagesState().on)) && (await listed(s)) === before.member.rows, 'the day’s allowance used up: the Library opens from the phone’s copy of the pages');
  await finish(s);

  console.log('Library on a few pages – covers:');
  s = await session(MEMBER, paged); await open(s);
  const pic = () => ev(s, () => Store.cover('xb010'));
  const gets = () => ev(s, () => window.__fake.serverGets['covers/xb010'] || 0);
  check((await pic()) === COVER && (await gets()) >= 1, 'a cover is fetched from the database the first time');
  await s.page.reload(); await s.page.waitForSelector('.app'); await open(s); await s.page.waitForTimeout(300);
  check((await pic()) === COVER && (await gets()) === 0, 'a second visit fetches none: the unchanged cover comes from the phone’s own copy');
  await s.go('home'); await s.page.reload(); await s.page.waitForSelector('.app');   // from Home, so the Library is opened afresh below
  await ev(s, c => { const F = window.__fake; Object.keys(F.docs).filter(k => /^libraryCatalogue\//.test(k)).forEach(k => { if (F.docs[k].b.xb010) F.docs[k].b.xb010.cover = 'v2'; }); F.docs['covers/xb010'] = { data: c }; }, COVER2);
  await open(s); await s.page.waitForTimeout(300);
  check((await pic()) === COVER2 && (await gets()) === 1 && (await pic()) === COVER2 && (await gets()) === 1, 'a changed cover is fetched once');
  await finish(s);

  console.log('Library on a few pages – the screen lines (section 14):');
  const sc = libSeed(); sc['books/xb020'].how = 'Donated'; sc['books/xb020'].from = 'Mrs Dube'; sc['books/xb021'].how = 'Bought'; sc['books/xb021'].from = 'Book fair';
  const click = (s, sel) => ev(s, q => { const b = document.querySelector(q); if (b) b.click(); return !!b; }, sel);
  const has = (s, sel) => ev(s, q => !!document.querySelector(q), sel);
  const say = async (s, text) => { try { await s.page.waitForFunction(t => document.body.innerText.includes(t), text, { timeout: 6000 }); return true; } catch (e) { return false; } };
  s = await session(ADMIN, sc);
  await open(s);
  check(await say(s, 'is now on 4 pages'), 'the Administrator is told, in words, that the catalogue was put on pages');
  await s.settle();
  check(await has(s, '[data-act="library:cataloguecheck"]') && await has(s, '[data-act="library:pagesoff"]') && !(await has(s, '[data-act="library:pageson"]')), 'Check the catalogue is under Librarian tools and so is Use the old way of loading');
  await click(s, '[data-act="library:cataloguecheck"]');
  check(await has(s, '[data-act="library:cataloguego"]'), '“Check the catalogue” asks first');
  await click(s, '[data-act="library:cataloguego"]');
  check(await say(s, 'The catalogue is already right.'), '…then says the catalogue is already right');
  await click(s, '[data-act="library:pagesoff"]');
  check(await has(s, '[data-act="library:pagesgo"][data-way="off"]'), '“Use the old way of loading” asks first');
  await click(s, '[data-act="library:pagesgo"]'); await s.settle();
  check((await ev(s, () => Store.libraryPagesState().mode)) === 'books' && await say(s, 'Each phone loads the Library the old way'), '…then switches the pages off and says so');
  check(await has(s, '[data-act="library:pageson"]') && !(await has(s, '[data-act="library:pagesoff"]')) && !(await has(s, '[data-act="library:cataloguecheck"]')), 'while off: Use the catalogue pages again is offered, and the check is not');
  await click(s, '[data-act="library:pageson"]'); await click(s, '[data-act="library:pagesgo"]'); await s.settle();
  check((await ev(s, () => Store.libraryPagesState().on)) && await say(s, 'The catalogue is back on pages'), '…and turns them on again');
  const sent = await s.docsNow();
  await finish(s);
  s = await session(LIBRARIAN, sent); await open(s); await s.page.waitForTimeout(800);
  check(await has(s, '[data-act="library:cataloguecheck"]') && !(await has(s, '[data-act="library:pagesoff"]')), 'a librarian who is not an Administrator has the check but not the switch');
  check(!(await has(s, '.lib-book[data-id="xb021"]')), 'an item further down is not drawn yet…'); await find(s, 'extra title 21');
  check(await has(s, '.lib-book[data-id="xb021"]') && (await listed(s)) < 30, '…and the search finds it');
  await click(s, '[data-act="library:edit"][data-id="xb021"]');
  check(await has(s, '#lib-from-hint') && (await ev(s, () => document.getElementById('lib-from-hint').hidden)), 'the librarians’ form: no donor note while the item is Bought');
  await ev(s, () => { const h = document.getElementById('lib-how'); h.value = 'Donated'; h.dispatchEvent(new Event('change', { bubbles: true })); });
  check(!(await ev(s, () => document.getElementById('lib-from-hint').hidden)) && (await ev(s, () => document.getElementById('lib-from-hint').textContent)).includes('Shown to everyone who opens this item'), '…and the note appears when it is marked Donated');
  await finish(s);
  // 20 at a time: Show more adds 20, a book opened and closed leaves the place as it was, a new question starts again at 20
  const rowsNow = () => ev(s, () => document.querySelectorAll('.lib-book').length), titles = () => s.page.$$eval('.lib-book', r => r.map(x => x.dataset.title));
  s = await session(LIBRARIAN, sent); await s.page.setViewportSize({ width: 390, height: 844 });
  await s.page.route(/googleapis\.com|openlibrary\.org|google\.com\/books/, r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' })); await open(s);
  const all = await listed(s), first20 = await titles();
  check(first20.length === 20 && all > 600 && /Show 20 more\s*20 of /.test(await s.page.textContent('#lib-more')), '20 items at first, with Show 20 more; the count still says all of them');
  check((await s.page.$$eval('main .page-head .btns .btn', b => b.filter(x => x.offsetParent && !x.closest('.menu-list')).length)) === 2, 'a librarian’s header has two buttons');
  await s.page.click('[data-act="library:more"]'); const forty = await titles();
  check(forty.length === 40 && forty.slice(0, 20).join('|') === first20.join('|') && new Set(await s.page.$$eval('.lib-book', r => r.map(x => x.dataset.id))).size === 40, 'Show more adds the next 20, under the ones already there');
  await s.page.locator('.lib-book').nth(35).scrollIntoViewIfNeeded(); await s.page.waitForTimeout(150);
  const at = await ev(s, () => window.scrollY); await s.page.locator('.lib-book').nth(35).locator('.lib-title').click(); await s.page.waitForSelector('#rv-box'); await ev(s, () => { Hub.closeModal(); Hub.render(); });
  check(await rowsNow() === 40 && Math.abs(await ev(s, () => window.scrollY) - at) < 60, 'a book opened and closed: the same place in the list');
  await s.page.selectOption('#lib-sort', 'author'); check(await rowsNow() === 20, 'another order starts again at 20');
  await click(s, '[data-act="library:more"]'); await s.page.selectOption('#lib-filter-status', 'available'); check(await rowsNow() === 20 && (await listed(s)) > 600, '…and so does another tab, its count still the full number');
  await find(s, 'zzz'); check(await rowsNow() === 0 && await s.page.isVisible('#lib-none') && await s.page.isHidden('#lib-more'), 'nothing found: it says so, without Show more');
  await finish(s);
  s = await session(MEMBER, sent); await s.page.route(/googleapis\.com|openlibrary\.org|google\.com\/books/, r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' })); await open(s);
  check(!(await has(s, '[data-act="library:cataloguecheck"]')) && !(await has(s, '[data-act="library:pagesoff"]')), 'a member sees neither');
  await find(s, 'extra title 20'); await click(s, '[data-act="library:bookinfo"][data-id="xb020"]');
  check(await say(s, 'Donated by Mrs Dube'), 'a member opening a donated item sees “Donated by …”');
  await ev(s, () => Hub.closeModal());
  await click(s, '[data-act="library:bookinfo"][data-id="xb021"]'); await s.page.waitForTimeout(300);
  check(!(await ev(s, () => document.body.innerText.includes('Book fair'))) && !(await ev(s, () => document.body.innerText.includes('Donated by'))), 'a shop’s name on a bought item is not shown to a member');
  await finish(s);


  // Message the librarians (js/messages.js kind library): an attendee writes from the Library page – no names shown, nothing more read –
  // a librarian has it in Messages and replies to them alone; someone else never sees it
  console.log('Message the librarians:');
  const ms = libSeed(); ms['settings/church'].attendeeCan = [];   // this attendee may not even write to the Office
  s = await session(ATTENDEE, ms); await open(s);
  const r0 = await reads(s);
  check(await has(s, '[data-act="library:asklibs"]') && !(await ev(s, () => document.body.innerText.includes('Megan'))), 'an attendee sees Message the librarians on the Library page (even when they may not write to the Office), and no librarian’s name');
  await click(s, '[data-act="library:asklibs"]'); await s.page.waitForSelector('#lib-msg-body');
  check((await ev(s, () => document.getElementById('modal').innerText)).includes('any of them can read it and reply to you') && !(await ev(s, () => document.getElementById('modal').innerText.includes('Megan'))), 'a small window says the librarians will read it and reply – naming nobody');
  await click(s, '[data-act="library:asklibssend"]');
  check(!(await ev(s, () => document.getElementById('lib-msg-err').hidden)), 'an empty message isn’t sent');
  await s.page.fill('#lib-msg-title', 'Knowing God'); await s.page.fill('#lib-msg-body', 'Is there a second copy?');
  await click(s, '[data-act="library:asklibssend"]'); await s.settle();
  check(await say(s, 'Sent to the librarians. Their reply will come to your Messages.'), 'it says it was sent, and where the reply will come');
  let md = await s.docsNow();
  const lm = Object.keys(md).filter(k => /^messages\//.test(k) && md[k].kind === 'library'), lmId = (lm[0] || '/').split('/')[1];
  check(lm.length === 1 && md[lm[0]].to.join() === 'p17' && md[lm[0]].fromId === 'p10' && md[lm[0]].fromName === 'Jason Naidoo' && md[lm[0]].audience === '', 'one message, from Jason, to every librarian – no names written on it');
  const r1 = await reads(s), grew = Object.keys(r1.by).filter(k => !(k in r0.by) && !/^messages/.test(k));
  check(!grew.length && (r1.by.books || 0) === (r0.by.books || 0) && !r1.by.loans === !r0.by.loans, 'writing to the librarians loads nothing new (no books again, no loans, no other list): ' + (grew.join() || 'none'));
  await s.go('messages/sent'); await s.settle();
  check(await say(s, 'To the librarians') && !(await ev(s, () => document.body.innerText.includes('Megan'))) && !(await has(s, '.msg-read')), 'Sent shows it went to the librarians – no names, no Read by list');
  await finish(s);
  s = await session(LIBRARIAN, md); await s.go('messages'); await s.settle();
  check(await say(s, 'Is there a second copy?'), 'the librarian has it in Messages');
  await click(s, '[data-act="messages:reply"][data-id="' + lmId + '"]'); await s.page.waitForSelector('#ms-reply');
  await s.page.fill('#ms-reply', 'Yes – ask for it on Sunday.'); await click(s, '[data-act="messages:replysend"]'); await s.settle(); md = await s.docsNow();
  check(Object.values(md).some(d => d && d.kind === 'direct' && (d.to || []).join() === 'p10' && d.replyTo === lmId && d.fromId === 'p17'), 'the librarian replies privately to Jason');
  await finish(s);
  s = await session(MEMBER, md); await s.go('messages'); await s.settle();
  check(!(await ev(s, () => document.body.innerText.includes('Is there a second copy?'))), 'someone else (not a librarian) never sees it');
  await finish(s);

  // Someone under 18 (decided 10 Dec 2026): the librarians and the children's minister, named as a group on the window; with nobody
  // to send it with (no children's minister, secretary or Rector), nothing can be sent
  const asChild = d => { d['people/p10'] = Object.assign({}, d['people/p10'], { familyRole: 'child' }); delete d['settings/church'].seniorPastorId; return d; };
  const kd = asChild(libSeed()); kd['settings/church'].childMinisterIds = ['p14'];
  s = await session(ATTENDEE, kd); await open(s);
  await click(s, '[data-act="library:asklibs"]'); await s.page.waitForSelector('#lib-msg-body');
  check((await ev(s, () => document.getElementById('modal').innerText)).includes('Sent to the librarians and the children’s minister; any of them can read it and reply to you.') && !(await ev(s, () => document.getElementById('modal').innerText.includes('Tim'))), 'a child is told it goes to the librarians and the children’s minister – naming nobody');
  await s.page.fill('#lib-msg-body', 'Is there a children’s Bible?'); await click(s, '[data-act="library:asklibssend"]'); await s.settle();
  check(await say(s, 'Sent to the librarians and the children’s minister. Their reply will come to your Messages.'), 'it says who it went to');
  const kmd = await s.docsNow(), km = Object.values(kmd).filter(d => d && d.kind === 'library')[0];
  check(!!km && km.to.slice().sort().join() === 'p14,p17' && km.audience === 'children', 'it goes to the librarian and the children’s minister, and names the group (not the people)');
  await finish(s);
  s = await session(ATTENDEE, asChild(libSeed())); await open(s);
  await click(s, '[data-act="library:asklibs"]'); await s.page.waitForSelector('#lib-msg-grownup');
  check(!(await has(s, '#lib-msg-body')) && (await ev(s, () => document.getElementById('modal').innerText)).includes('Please speak to a parent or a leader at church about this.'), 'with nobody to send it with, nothing can be sent: the child is asked to speak to a parent or a leader');
  await finish(s);

  // A 17-year-old marked as an adult (the Architect's second read, finding 1): the birth date only in details/, where the app keeps it,
  // on a sign-in shared with a parent – the person chosen is the sender, and their own birth date decides (the database rules agree)
  const ago17 = (() => { const d = new Date().toISOString().slice(0, 10); return String(Number(d.slice(0, 4)) - 17) + d.slice(4); })();
  const td = libSeed(), jr = td['roles/' + ATTENDEE];
  td['settings/church'].childMinisterIds = ['p14']; delete td['settings/church'].seniorPastorId;
  td['details/p10'] = Object.assign({}, td['details/p10'], { birthDate: ago17, familyRole: 'adult' });
  check(td['people/p10'].familyRole === 'adult' && !('birthDate' in td['people/p10']), '(set-up) Jason is marked as an adult, and his people record carries no birth date');
  td['roles/' + ATTENDEE] = { role: jr.role, personId: 'p11', also: ['p10'], people: { p11: { name: 'Priya Naidoo', role: jr.role }, p10: { name: 'Jason Naidoo', role: jr.role } } };
  s = await session(ATTENDEE, td);
  await s.page.click('[data-act="hub:choose"][data-id="p10"]'); await s.page.waitForSelector('.app'); await s.settle(); await open(s);
  check((await ev(s, () => (Store.get('people', 'p10') || {}).birthDate)) === ago17, 'on a shared sign-in, the person chosen has their own birth date in the app');
  await click(s, '[data-act="library:asklibs"]'); await s.page.waitForSelector('#lib-msg-body');
  check((await ev(s, () => document.getElementById('modal').innerText)).includes('Sent to the librarians and the children’s minister'), 'a 17-year-old marked as an adult is told it goes to the librarians and the children’s minister');
  await s.page.fill('#lib-msg-body', 'Is there a book about exams?'); await click(s, '[data-act="library:asklibssend"]'); await s.settle();
  const tmd = await s.docsNow(), tm = Object.values(tmd).filter(d => d && d.kind === 'library' && d.fromId === 'p10');
  check(tm.length === 1 && tm[0].to.slice().sort().join() === 'p14,p17' && tm[0].audience === 'children',
    'the database accepts it: to the librarian and the children’s minister, named as that group');
  await finish(s);

  function d2Count(d) { return Object.keys(d).filter(k => /^books\//.test(k)).length; }
};
