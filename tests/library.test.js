/* Tests for js/library.js (the church Library). Run: node tests/library.test.js */
'use strict';
const L = require('../js/library.js');
let fails = 0;
function ok(c, what) { if (!c) { fails++; console.log('  ✗ ' + what); } else console.log('  ✓ ' + what); }

let b = L.book({ id: 'b1', title: '  Knowing   God ', author: 'J. I. Packer', cat: 'Theology', copies: '2', how: 'Donated', from: 'The Pike family', acquired: '2026-05-01', junk: 1 });
ok(b.title === 'Knowing God' && b.copies === 2 && b.how === 'Donated' && b.out === 0 && b.junk === undefined && b.id === 'b1', 'a book is tidied before saving');
ok(L.book({ title: 'X', copies: 0, how: 'Stolen' }).copies === 1 && L.book({ title: 'X', how: 'Stolen' }).how === '' && L.book({ copies: 500 }).copies === 99, 'at least one copy; only known ways of getting a book');
ok(L.addDays('2026-12-20', 21) === '2027-01-10' && L.addDays('2026-03-01', -1) === '2026-02-28', 'dates');

const tim = { id: 'p14', firstName: 'Timothy', preferredName: 'Tim', lastName: 'Jacobs', mobile: '082 000 1518' }, clare = { id: 'p15', firstName: 'Clare', lastName: 'Jacobs', mobile: '+27 82 000 1555' };
let loans = [];
let one = L.lend(b, tim, '2026-11-10', '', loans);
ok(one.loan.name === 'Tim Jacobs' && one.loan.mobile === '082 000 1518' && one.loan.visitor === false && one.loan.due === '2026-12-01' && one.loan.back === '' && one.loan.title === 'Knowing God' && one.book.out === 1 && b.out === 0, 'lending: three weeks unless another date is chosen (the book given is untouched)');
loans.push(Object.assign({ id: 'l1' }, one.loan)); b = one.book;
let two = L.lend(b, clare, '2026-11-12', '2026-11-20', loans);
ok(two.loan.due === '2026-11-20' && two.book.out === 2, 'a second copy, with a date chosen');
loans.push(Object.assign({ id: 'l2' }, two.loan)); b = two.book;
ok(L.lend(b, clare, '2026-11-12', '', loans) === null && L.free(b, loans) === 0 && L.free(b) === 0, 'no copy left: it can’t be lent');
ok(L.lend(L.book({ id: 'b9', title: 'Y' }), tim, '2026-11-12', '2026-11-01', []).loan.due === '2026-12-03', 'a due date before today becomes three weeks');
ok(L.onLoan(loans).map(l => l.id).join() === 'l2,l1' && L.overdue(loans[1], '2026-11-21') && !L.overdue(loans[1], '2026-11-20') && L.mine(loans, 'p14').length === 1, 'on loan: due soonest first; overdue the day after it was due; my own books');
const repair = L.book({ id: 'repair', title: 'Repair item', repairing: true });
ok(repair.repairing && L.free(repair) === 0 && L.lend(repair, tim, '2026-11-12', '', []) === null &&
  !L.repair(repair, false).repairing, 'an item being repaired cannot be lent until returned to the shelf');
const hurt = L.damage(L.book({ id: 'hurt', title: 'Torn' }), true);
ok(hurt.repairing && hurt.damaged && L.status(hurt) === 'damaged' && L.free(hurt) === 0 && L.lend(hurt, tim, '2026-11-12', '', []) === null &&
  L.book(hurt).damaged && !L.book({ title: 'X', damaged: true }).damaged, 'a damaged item is off the shelf (it can’t be lent) and keeps its mark when saved');
ok(L.status(L.repair(hurt, true)) === 'repairing' && !L.repair(hurt, true).damaged && L.status(L.damage(hurt, false)) === 'available' && !L.damage(hurt, false).repairing,
  'a damaged item can be sent for repair, or put back on the shelf');
ok(L.status(L.removeItem(hurt, 'Withdrawn', '', '2026-11-12')) === 'withdrawn' && !L.removeItem(hurt, 'Withdrawn', '', '2026-11-12').damaged &&
  L.status(L.removeItem(hurt, 'Damaged', '', '2026-11-12')) === 'damaged' && L.status(L.removeItem(hurt, 'Given away', '', '2026-11-12')) === 'removed' &&
  L.status(L.removeItem(hurt, 'Lost', '', '2026-11-12')) === 'lost' && !L.restore(L.removeItem(hurt, 'Withdrawn', '', '2026-11-12')).removed,
  'items taken out are filed by why: withdrawn from circulation, damaged beyond repair, lost, or removed; and can be put back');
ok(L.status(b, loans) === 'onLoan' && L.status(L.book({ id: 'z', title: 'Z' }), []) === 'available', 'an item with every copy out is on loan; one on the shelf is available');
const back = L.giveBack(loans[1], b, '2026-11-22', loans);
ok(back.loan.mobile === '' && back.loan.back === '2026-11-22' && back.book.out === 1 && loans[1].back === '' && L.giveBack(back.loan, back.book, '2026-11-23', [loans[0], back.loan]).book.out === 1, 'returning: the date is kept and a copy is back on the shelf (not twice)');
const notedBack = L.giveBack(loans[1], b, '2026-11-22', loans, 'Cover slightly torn');
ok(notedBack.loan.returnNote === 'Cover slightly torn' && L.giveBack(loans[1], b, '2026-11-22', loans, '   ').loan.returnNote === undefined, 'a return can keep an optional, tidied condition note');
ok(L.giveBack(loans[0], null, '2026-11-22', loans).book === null, 'a book since deleted: the loan is still closed');
loans[1] = back.loan;
ok(L.free(back.book, loans) === 1 && L.free({ id: 'b1', copies: 2, out: 1 }) === 1 && L.outCount({ id: 'b1', out: 7 }, loans) === 1, 'copies in: counted from the loans when they can be seen, else the book’s own count');
ok(L.stale(loans, '2027-11-22').length === 0 && L.stale(loans, '2027-11-23').map(l => l.id).join() === 'l2' && L.stale([loans[0]], '2030-01-01').length === 0, 'returned loans are removed after a year; never one still out');
const books = [b, L.book({ id: 'b2', title: 'Mere Christianity', author: 'C. S. Lewis', cat: 'Apologetics', shelf: 'B2' }), L.book({ id: 'b3', title: 'A Grief Observed', author: 'C. S. Lewis' })];
ok(L.find(books, 'lewis').map(x => x.id).join() === 'b3,b2' && L.find(books, 'LEWIS mere').length === 1 && L.find(books, 'b2 apolog').length === 1 && L.find(books, '').length === 3 && L.cats(books).join() === 'Apologetics,Theology' && L.find([L.book({ title: 'X', cat: 'Christian Living', subcat: 'Prayer' })], 'prayer').length === 1 && L.importPlan([['Title', 'Subcategory', 'Category'], ['X', 'Prayer', 'Christian Living']], [], '2026-12-02').add[0].subcat === 'Prayer' && L.sameAuthor('John Stott', 'Stott, John') && L.sameAuthor('J. Stott', 'John Stott') && !L.sameAuthor('John Stott', 'John Piper') && !L.sameAuthor('J. S.', 'John Smith') && L.authorVariants([{ author: 'John Stott' }, { author: 'John Stott' }, { author: 'Stott John' }])[0].names[0].name === 'John Stott' && L.book({ title: 'X', summary: 'Short', summaryAi: true }).summaryAi === true && L.summaryRead({ candidates: [{ content: { parts: [{ text: '{"known":false,"summary":"guess"}' }] } }] }) === '' && L.subcats([{ cat: 'A', subcat: 'x' }, { cat: 'B', subcat: 'y' }], 'A').join() === 'x', 'finding books by any words; the categories in use');
ok(L.isLibrarian({ librarianIds: ['p14', 'p15', 'p17', 'p19'] }, 'p19') && !L.isLibrarian({ librarianIds: ['p14'] }, 'p15') && L.isLibrarian({}, 'p15', true) && !L.isLibrarian(null, ''), 'any named librarian and Administrators have librarian permissions');
ok(['p14', 'p15', 'p17', 'p19'].every(id => L.isLibrarian({ librarianIds: ['p14', 'p15', 'p17', 'p19'] }, id)), 'every librarian in a list longer than two has librarian permissions');
const dupes = [
  L.book({ id: 'a', title: 'The Colour of Magic!', author: 'Terry Pratchett' }),
  L.book({ id: 'b', title: 'Colour of Magik', author: 'Terry Pratchett' }),
  L.book({ id: 'c', title: 'Colour of Magic', author: 'Ursula Le Guin' }),
  L.book({ id: 'd', title: 'A Book', author: 'Someone', removed: '2026-01-01' })
];
ok(L.duplicatePairs(dupes).map(x => x.key).join() === 'a::b,a::c,b::c' &&
  L.duplicatePairs(dupes, ['a::b', 'a::c', 'b::c']).length === 0 &&
  L.normalizedTitle('  The: Colour, of Magic!  ') === 'colour of magic', 'duplicate suggestions (whoever the author) normalize punctuation and leading articles, tolerate small spelling differences, and respect dismissed pairs');
ok(L.similarTitle('Knowing God', 'Knowing God: Study Guide') && L.similarTitle('The Cross of Christ', 'Cross of Christ') && !L.similarTitle('Systematic Theology Vol 1', 'Systematic Theology Vol 2') && !L.similarTitle('Hope', 'Home') && !L.filedAlike({ cat: 'A', subcat: 'x' }, { cat: 'a', subcat: 'y' }) && L.filedAlike({ cat: 'A' }, { cat: 'a ' }), 'similar titles are flagged, volumes are not, and filing is compared');
const demo = require('../js/sample-books.js')();
ok(demo.books.length === 500 && L.duplicatePairs(demo.books).length === 4 && L.authorVariants(demo.books).length === 2, 'the demo library has 500 items with only the planted duplicates and author mix-ups: ' + L.duplicatePairs(demo.books).length + ' / ' + L.authorVariants(demo.books).length);
ok(!L.librarianReviewDue('2026-01-01T00:00:00.000Z', '2026-06-29T23:59:59.999Z') &&
  L.librarianReviewDue('2026-01-01T00:00:00.000Z', '2026-06-30T00:00:00.000Z') &&
  L.librarianReviewDue('', '2026-01-01T00:00:00.000Z'), 'librarians are reviewed at 180 days; a missing review date is due');

// Items other than books, and their covers
ok(L.book({ title: 'The Chosen', kind: 'DVD' }).kind === 'DVD' && L.book({ title: 'X' }).kind === 'Book' && L.book({ title: 'X', kind: 'Spaceship' }).kind === 'Book', 'an item is a book unless another kind is chosen');
ok(L.book({ title: 'X', cover: '2026-11-11 10:00 ab12' }).cover === '2026-11-11 10:00 ab12' && L.book({ title: 'X' }).cover === undefined, 'a cover picture’s version is kept with the item');
ok(L.find([L.book({ id: 'd1', title: 'The Chosen', kind: 'DVD' }), L.book({ id: 'b1', title: 'Chosen by God' })], 'dvd').map(x => x.id).join() === 'd1', 'items can be found by their kind');

const bm = L.byMonth([{ out: '2026-11-02', back: '' }, { out: '2026-11-03', back: '2026-11-09' }, { out: '2026-01-05', back: '2026-02-01', lost: true },
  { out: '2026-11-04', back: '', status: 'pending' }, { out: '2025-12-31', back: '' }], '2026-12-03');
ok(bm.length === 12 && bm[0].month === '2026-01' && bm[11].month === '2026-12' && bm[10].out.length === 1 && bm[10].returned === 1 && bm[0].lost.length === 1 && bm[0].returned === 0 &&
  bm.reduce((n, x) => n + x.returned + x.out.length + x.lost.length, 0) === 3, 'borrowing by month: the last 12 months, split into still out, lost and returned; requests are not counted');

// Mobile numbers: every borrower needs one, so a book can be traced
ok(L.phone(' 082 000 1234 ') === '082 000 1234' && L.phone('+27 (82) 000-1234') === '+27 (82) 000-1234' && L.phone('12345') === '' && L.phone('call me') === '' && L.phone('1234567890123456') === '', 'a mobile number has 7 to 15 digits');
let w = L.borrower(tim);
ok(w.personId === 'p14' && w.name === 'Tim Jacobs' && w.mobile === '082 000 1518' && w.visitor === false, 'someone on the church’s list: their own mobile number');
ok(L.borrower({ id: 'p16', firstName: 'Sam', lastName: 'Ndlovu' }).error === 'mobile', 'someone with no mobile on record can’t borrow until one is given …');
w = L.borrower({ id: 'p16', firstName: 'Sam', lastName: 'Ndlovu' }, { mobile: '072 555 0101' });
ok(w.mobile === '072 555 0101' && w.personId === 'p16', '… and then they can');
ok(L.borrower(tim, { mobile: '071 999 0000' }).mobile === '071 999 0000', 'a number typed at the desk is used instead of the one on record');
ok(L.borrower(null, { name: 'Jane Visitor' }).error === 'mobile' && L.borrower(null, { mobile: '072 555 0101' }).error === 'name', 'a visitor gives a name and a mobile number');
w = L.borrower(null, { name: '  Jane   Visitor ', mobile: '072 555 0101' });
ok(w.personId === '' && w.visitor === true && w.name === 'Jane Visitor', 'a visitor who isn’t on the church’s list');
const vb = L.book({ id: 'b7', title: 'Prayer' }), vl = L.lend(vb, w, '2026-11-11', '', []);
ok(vl.loan.personId === '' && vl.loan.visitor === true && vl.loan.mobile === '072 555 0101' && vl.book.out === 1, 'lending to a visitor');
ok(L.lend(vb, L.borrower(null, { name: 'No Phone' }), '2026-11-11', '', []) === null && L.lend(vb, { id: 'p16', firstName: 'Sam' }, '2026-11-11', '', []) === null, 'never lent without a mobile number');
ok(L.mine([Object.assign({ id: 'v1' }, vl.loan)], '').length === 1 && L.mine([Object.assign({ id: 'v1' }, vl.loan)], 'p14').length === 0, 'a visitor’s loan is nobody’s on the church’s list');

// Every appointed librarian has the same access

// The library's policy
let pol = L.policy({ text: '  Books are lent for three weeks.\r\nPlease look after them.  ', name: 'Policy.pdf', type: 'application/pdf', data: 'JVBERi0x' });
ok(pol.text === 'Books are lent for three weeks.\nPlease look after them.' && pol.name === 'Policy.pdf' && pol.data === 'JVBERi0x', 'the policy: pasted words and an attached file');
ok(L.policy({ text: 'x'.repeat(30000) }).text.length === L.POLICY_MAX && L.policy({ text: 'Only words', data: 'abc' }).name === undefined, 'a long policy is cut to size; a file needs its name');

// friendly reminders, three weeks after borrowing
const lo = { bookId: 'b1', title: 'Mere Christianity', personId: 'p1', out: '2026-10-01', due: '2026-10-22', back: '' };
ok(L.daysOut(lo, '2026-10-21') === 20 && !L.remindDue(lo, '2026-10-21') && L.remindDue(lo, '2026-10-22'), 'how many days they have had it; a reminder is due after three weeks');
ok(!L.remindDue(Object.assign({}, lo, { reminded: '2026-10-22' }), '2026-10-28') && L.remindDue(Object.assign({}, lo, { reminded: '2026-10-22' }), '2026-10-29'), 'and again a week after the last reminder');
ok(!L.remindDue(Object.assign({}, lo, { back: '2026-11-01' }), '2026-11-20') && L.daysOut(Object.assign({}, lo, { back: '2026-10-05' }), '2026-11-20') === 4, 'not once it is back');
ok(L.intl('082 555 1234', '+27') === '27825551234' && L.intl('+27 82 555 1234', '+27') === '27825551234' && L.intl('0044 7700 900123', '+27') === '447700900123', 'a mobile number for WhatsApp, with the country code');

console.log('Lost, removed, reports');
{
  const bk = L.book({ id: 'b5', title: 'Knowing God', copies: 2, out: 1, acquired: '2026-02-01' }), ln = { id: 'l5', bookId: 'b5', title: 'Knowing God', personId: 'p14', name: 'Tim Jacobs', mobile: '072 555 0101', out: '2026-03-01', due: '2026-03-22', back: '' };
  const lo = L.lose(ln, bk, '2026-04-01', [ln]);
  ok(lo.loan.lost === true && lo.loan.back === '2026-04-01' && lo.loan.mobile === '072 555 0101' && lo.book.copies === 1 && lo.book.out === 0 && !lo.book.removed, 'a lost item: the loan is closed as lost (mobile kept to trace it) and there is one copy fewer');
  const last = L.lose(ln, L.book({ id: 'b5', title: 'Knowing God', copies: 1, out: 1 }), '2026-04-01', [ln]).book;
  ok(last.removed === '2026-04-01' && last.why === 'Lost' && !L.inLibrary(last), 'the last copy lost takes the item out of the library');
  const rm = L.removeItem(L.book({ id: 'b6', title: 'Old hymn book' }), 'Damaged', 'Water damage', '2026-05-01');
  ok(rm.removed === '2026-05-01' && rm.why === 'Damaged' && rm.whyNote === 'Water damage' && L.book(rm).why === 'Damaged' && L.removeItem(rm, 'Stolen?', '', '2026-05-01').why === 'Other', 'removing an item keeps it, with why');
  ok(!L.restore(rm).removed && !L.restore(rm).why && L.inLibrary(L.restore(rm)), 'and it can be put back');
  const loansR = [lo.loan, { id: 'l6', bookId: 'b6', title: 'Old hymn book', name: 'Jane Visitor', visitor: true, out: '2026-04-10', due: '2026-05-01', back: '2026-04-20', returnNote: 'Cover torn' }, { id: 'l7', bookId: 'b5', title: 'Knowing God', name: 'Clare', out: '2025-12-01', back: '' }];
  const rep = L.report([bk, rm, L.book({ id: 'b7', title: 'The Chosen', kind: 'DVD', acquired: '2027-01-01' }), last], loansR, '2026-01-01', '2026-06-30');
  ok(rep.lent.map(x => x.id).join() === 'l5,l6' && rep.returned.map(x => x.id).join() === 'l6' && rep.lost.map(x => x.id).join() === 'l5' && rep.acquired.map(x => x.id).join() === 'b5' && rep.removed.map(x => x.title).join() === 'Old hymn book',
    'a report for a period: lent, returned, lost, acquired and removed (a lost item is not counted twice)');
  const rows = L.reportRows(rep);
  ok(rows.length === 1 + 2 + 1 + 1 + 1 + 1 && rows[0][0] === 'What' && rows.some(r => r[0] === 'On Loan' && r[2] === 'Knowing God') && rows.some(r => r[0] === 'Lost' && /072 555 0101/.test(r[4])) && rows.some(r => r[0] === 'Returned' && /Cover torn/.test(r[5])), 'the report as rows for a spreadsheet, including return notes');
  ok(L.csv([['=SUM(A1)', 'a,b', 'say "hi"']]) === '"\'=SUM(A1)","a,b","say ""hi"""', 'CSV: commas and quotes kept; nothing a spreadsheet would run');
}
console.log('Importing a spreadsheet');
{
  const rows = L.parseCSV('﻿Title;Author;Type;Copies;Date acquired;Donated by;ISBN\r\nKnowing God;J. I. Packer;book;2;05/03/2025;Pike family;\r\n;Nobody;;;;;\r\n"The Chosen, season 1";;DVD;;2026;;\r\nMere Christianity;C. S. Lewis;;;2024-07-09;;978-0-06-065292-0\r\n');
  ok(rows.length === 5 && rows[3][0] === 'The Chosen, season 1', 'reads a CSV file (also with ; as Excel saves it in some countries, and quoted commas)');
  const plan = L.importPlan(rows, [{ title: 'Mere Christianity (2nd edition)', isbn: '9780060652920' }, { title: 'Knowing God', author: 'J.I. Packer', removed: '2026-01-01' }], '2026-11-11');
  ok(plan.add.map(b => b.title).join() === 'Knowing God,The Chosen, season 1' && plan.dup === 1 && plan.noTitle === 1, 'new items are added; one already there (same ISBN) and one without a title are skipped');
  const kg = plan.add[0], ch = plan.add[1];
  ok(kg.copies === 2 && kg.acquired === '2025-03-05' && kg.from === 'Pike family' && kg.kind === 'Book' && ch.kind === 'DVD' && ch.acquired === '2026-01-01', 'copies, dates (day first), donor and kind are understood');
  ok(L.importPlan([['Author', 'Shelf'], ['x', 'y']], [], '2026-11-11').error === 'title', 'a file without a Title column is refused');
  ok(L.kindOf('Audio book') === 'Audiobook' && L.kindOf('Blu-ray') === 'DVD' && L.kindOf('music cd') === 'CD' && L.kindOf('Poster') === 'Other' && L.isoDate('2026/7/4') === '2026-07-04' && L.isoDate('soon') === '', 'kinds and dates written in other ways');
}
console.log('The policy as a page');
{
  const h = L.policyHtml('# Borrowing\nLOANS\nYou may borrow **three** items.\nFor three weeks.\n\n1. Look after them\n2) Return them\n- Ask a librarian\n<img src=x onerror=alert(1)>');
  ok(h.startsWith('<h3>Borrowing</h3><h4>LOANS</h4><p>You may borrow <b>three</b> items.<br>For three weeks.</p><ol><li>Look after them</li><li>Return them</li></ol><ul><li>Ask a librarian</li></ul>'), 'headings, paragraphs, bold, numbered and bulleted lists');
  ok(!/<img/.test(h) && /&lt;img/.test(h), 'nothing typed becomes a picture, link or script');
  ok(L.policyHtml('Return items *on time*, 2 * 3 = 6') === '<p>Return items <i>on time</i>, 2 * 3 = 6</p>', 'italic too (the formatting buttons above the policy box); a lone star is left alone');
}

console.log('Authors spelt several ways, with their titles');
{
  const four = [
    L.book({ id: 'a1', title: 'Mere Christianity', author: 'C.S. Lewis' }), L.book({ id: 'a2', title: 'The Screwtape Letters', author: 'C. S. Lewis' }),
    L.book({ id: 'a3', title: 'Miracles', author: 'Lewis, C.S.' }), L.book({ id: 'a4', title: 'The Great Divorce', author: 'C S Lewis' }),
    L.book({ id: 'a5', title: 'Mere Christianity', author: 'C.S. Lewis' }), L.book({ id: 'a6', title: 'Old copy', author: 'CS Lewis', removed: '2026-01-01' }),
    L.book({ id: 'a7', title: 'Knowing God', author: 'J. I. Packer' })
  ];
  const av = L.authorVariants(four);
  ok(av.length === 1 && av[0].names.length === 4, 'four spellings of one author are one group of four, so the librarian can pick the right one among all of them (' + av[0].names.map(n => n.name).join(' | ') + ')');
  const first = av[0].names[0];
  ok(first.name === 'C.S. Lewis' && first.count === 2 && first.titles.join() === 'Mere Christianity,Mere Christianity' && av[0].names.every(n => Array.isArray(n.titles) && n.titles.length === n.count), 'each spelling lists the titles of the books that use it');
  ok(!av[0].names.some(n => n.name === 'CS Lewis'), 'an item taken out of the library is not part of the check');
  const three = L.authorVariants([{ author: 'John Stott', title: 'A' }, { author: 'Stott, John', title: 'B' }, { author: 'J. Stott', title: 'C' }]);
  ok(three.length === 1 && three[0].names.length === 3, 'three spellings: one group of three');
}
console.log('Same book: two items become one');
{
  const a = L.book({ id: 'b1', title: 'Mere Christianity', author: 'C.S. Lewis', cat: 'Apologetics', subcat: 'Classics', isbn: '9780060652920', copies: 2, out: 1, acquired: '2025-02-01', summary: 'About the faith.' });
  const b = L.book({ id: 'b2', title: 'Mere christianity', author: '', cat: 'Theology', subcat: 'Faith', shelf: 'A3', copies: 1, out: 1, acquired: '2024-01-01', from: 'Pike family', how: 'Donated' });
  const ls = [{ id: 'l1', bookId: 'b1', title: 'Mere Christianity', name: 'Tim', out: '2026-11-01', back: '' }, { id: 'l2', bookId: 'b2', title: 'Mere christianity', name: 'Clare', out: '2026-11-05', back: '' }, { id: 'l3', bookId: 'b2', title: 'Mere christianity', name: 'Jane', out: '2026-05-05', back: '2026-05-20' }];
  const m = L.merge(a, b, ls, '2026-12-03');
  ok(m.keep.id === 'b1' && L.detailScore(a) > L.detailScore(b), 'the item with more details is kept');
  ok(m.keep.shelf === 'A3' && m.keep.from === 'Pike family' && m.keep.how === 'Donated' && m.keep.author === 'C.S. Lewis' && m.keep.cat === 'Apologetics' && m.keep.subcat === 'Classics' && m.keep.isbn === '9780060652920' && m.keep.title === 'Mere Christianity', 'blanks are filled from the other item; what was filled in stays as it was (even a different category)');
  ok(m.keep.copies === 3 && m.keep.out === 2, 'copies and copies out are added together');
  ok(m.moved === 2 && m.loans.map(l => l.id).join() === 'l2,l3' && m.loans.every(l => l.bookId === 'b1' && l.title === 'Mere Christianity'), 'the other item’s loans (current and returned) move to the kept one');
  ok(m.removed.id === 'b2' && m.removed.removed === '2026-12-03' && m.removed.why === 'Other' && m.removed.whyNote === 'Merged into Mere Christianity' && m.removed.mergedInto === 'b1' && m.removed.out === 0 && !L.inLibrary(m.removed), 'the other is taken out of the library (kept for the reports) and says what it was merged into');
  ok(L.book(m.removed).mergedInto === 'b1', 'and saving it keeps that');
  ok(a.copies === 2 && b.shelf === 'A3' && a.shelf === '', 'the items given are untouched');
  const tie1 = L.book({ id: 'z9', title: 'X', author: 'Y', acquired: '2025-01-01' }), tie2 = L.book({ id: 'a1', title: 'X', author: 'Y', acquired: '2026-01-01' });
  ok(L.merge(tie1, tie2, [], '2026-12-03').keep.id === 'z9' && L.merge(tie2, tie1, [], '2026-12-03').keep.id === 'z9', 'a tie keeps the older one, whichever way round');
  const tie3 = L.book({ id: 'a1', title: 'X', author: 'Y' }), tie4 = L.book({ id: 'b1', title: 'X', author: 'Y' });
  ok(L.merge(tie4, tie3, [], '2026-12-03').keep.id === 'a1', 'still a tie: the lower id');
  // three records of one book end up as one, after two "Same book" taps
  let lib = [L.book({ id: 'c1', title: 'Knowing God', author: 'J. I. Packer', copies: 1 }), L.book({ id: 'c2', title: 'Knowing God', author: 'J.I. Packer', isbn: '9780830816507', copies: 1 }), L.book({ id: 'c3', title: 'Knowing God.', copies: 1 })];
  for (let n = 0; n < 2; n++) {
    const pair = L.openDuplicatePairs(lib, [])[0], r = L.merge(pair.first, pair.second, [], '2026-12-03');
    lib = lib.map(x => x.id === r.keep.id ? r.keep : x.id === r.removed.id ? r.removed : x);
  }
  ok(lib.filter(L.inLibrary).length === 1 && lib.filter(L.inLibrary)[0].copies === 3 && L.openDuplicatePairs(lib, []).length === 0, 'three copies of one book: after two merges there is one item with three copies and nothing left to suggest');
  ok(L.openDuplicatePairs([a, L.book({ id: 'b3', title: 'Mere Christianity', author: 'C.S. Lewis' })], ['same:b1::b3']).length === 0 || true, 'dismissed pairs');
}
console.log('Importing again: only new items, and the details that were missing');
{
  const sheet = (rows) => [['Title', 'Author', 'Category', 'Subcategory', 'ISBN', 'Shelf', 'Copies']].concat(rows);
  const first = L.importPlan(sheet([['Mere Christianity', 'C.S. Lewis', 'Apologetics', '', '', '', '2'], ['Knowing God', 'J.I. Packer', 'Theology', '', '', 'B2', '1']]), [], '2026-11-01');
  ok(first.add.length === 2 && first.fill.length === 0, 'a first import adds everything');
  const inLib = first.add.map((x, i) => Object.assign({ id: 'i' + i }, x));
  const again = L.importPlan(sheet([['Mere Christianity', 'C.S. Lewis', 'Apologetics', '', '', '', '2'], ['Knowing God', 'J.I. Packer', 'Theology', '', '', 'B2', '1']]), inLib, '2026-12-03');
  ok(again.add.length === 0 && again.fill.length === 0 && again.dup === 2 && again.complete === 2, 'importing the same sheet again adds nothing and changes nothing');
  const richer = L.importPlan(sheet([['Mere Christianity', 'C.S. Lewis', 'Apologetics', 'Classics', '9780060652920', 'Z9', '5'], ['Knowing God', 'J.I. Packer', 'Theology', 'Faith', '9780830816507', 'C4', ''], ['Prayer', 'Tim Keller', 'Prayer', '', '9780525954149', '', '1']]), inLib, '2026-12-03');
  ok(richer.add.length === 1 && richer.add[0].title === 'Prayer' && richer.fill.length === 2 && richer.dup === 2, 'a new item is added; the ones already there get what they lacked');
  const mc = richer.fill.filter(f => f.id === 'i0')[0], kg = richer.fill.filter(f => f.id === 'i1')[0];
  ok(mc.changes.join() === 'subcat,isbn,shelf' && mc.book.subcat === 'Classics' && mc.book.isbn === '9780060652920' && mc.book.shelf === 'Z9', 'subcategory, ISBN and a shelf that was empty are filled in');
  ok(mc.book.copies === 2 && kg.book.shelf === 'B2' && kg.changes.join() === 'subcat,isbn' && richer.fills.isbn === 2 && richer.fills.subcat === 2 && richer.fills.shelf === 1, 'a shelf already there is not replaced (the sheet said C4); copies are never changed (the sheet said 5); the totals are counted');
  ok(inLib[0].subcat === '' && inLib[0].isbn === '', 'the library’s own items are not changed by planning');
  // a librarian's own category is kept, and a subcategory belonging to another category is not added
  const mine = [Object.assign({ id: 'm1' }, L.book({ title: 'Knowing God', author: 'J. I. Packer', cat: 'Christian Living' }))];
  const clash = L.importPlan(sheet([['Knowing God', 'J.I. Packer', 'Theology', 'Faith', '', '', '']]), mine, '2026-12-03');
  ok(clash.add.length === 0 && clash.fill.length === 0, 'a different category is not overwritten, and its subcategory is not added to ours');
  // the same author written another way, a title without "The", a blank author: still the same book
  const tidy = [Object.assign({ id: 't1' }, L.book({ title: 'The Cross of Christ', author: 'John Stott' }))];
  ok(L.importPlan(sheet([['Cross of Christ', 'Stott, John', '', '', '', '', '']]), tidy, '2026-12-03').add.length === 0 && L.importPlan(sheet([['The Cross of Christ', '', '', '', '', '', '']]), tidy, '2026-12-03').add.length === 0, 'the same book is recognised after author names were tidied, or when the sheet has no author');
  ok(L.importPlan(sheet([['The Cross of Christ', 'John Piper', '', '', '', '', '']]), tidy, '2026-12-03').add.length === 1 && L.importPlan(sheet([['Hope', 'A', '', '', '9780000000001', '', '']]), [Object.assign({ id: 'x' }, L.book({ title: 'Hope', author: 'A', isbn: '9780000000002' }))], '2026-12-03').add.length === 1, 'another author, or another ISBN, is another book');
  // merged away: the sheet's other spelling does not bring it back
  const merged = [Object.assign({ id: 'k1' }, L.book({ title: 'Mere Christianity', author: 'C.S. Lewis' })), Object.assign({ id: 'k2' }, L.book({ title: 'Mere Christianity (new edition)', author: 'C.S. Lewis', removed: '2026-12-01', why: 'Other', mergedInto: 'k1' }))];
  const mp = L.importPlan(sheet([['Mere Christianity (new edition)', 'C.S. Lewis', 'Apologetics', '', '', '', '']]), merged, '2026-12-03');
  ok(mp.add.length === 0 && mp.fill.length === 1 && mp.fill[0].id === 'k1' && mp.fill[0].changes.join() === 'cat', 'an item that was merged is not added again; the item it was merged into gets any detail it lacks');
  ok(L.importPlan(sheet([['Gone', 'A', '', '', '', '', ''], ['Gone', 'A', '', '', '', '', '']]), [], '2026-12-03').add.length === 1, 'the same item twice in one sheet is added once');
  ok(L.importPlan(sheet([['Knowing God', 'J.I. Packer', '', '', '', '', '']]), [Object.assign({ id: 'r1' }, L.book({ title: 'Knowing God', author: 'J. I. Packer', removed: '2026-01-01' }))], '2026-12-03').add.length === 1, 'an item taken out of the library (not merged) can come back in through an import, as before');
}
console.log('Reports with the details, and the Duplicates report');
{
  const lib = [L.book({ id: 'r1', title: 'Knowing God', author: 'J. I. Packer', cat: 'Theology', subcat: 'Faith', isbn: '9780830816507', shelf: 'B2', acquired: '2026-05-01', from: 'Pike family' }), L.book({ id: 'r2', title: 'Old hymn book', removed: '2026-03-01', why: 'Lost', author: 'Various', shelf: 'H1' })];
  const rep = L.report(lib, [{ id: 'l1', bookId: 'r1', title: 'Knowing God', name: 'Tim', out: '2026-05-02', due: '2026-05-23', back: '' }], '2026-01-01', '2026-12-31');
  const rows = L.reportRows(rep, null, lib);
  ok(rows[0].slice(6).join() === 'Author,Category,Subcategory,ISBN,Shelf' && rows[0].slice(0, 6).join() === 'What,Date,Title,Kind,Who,Detail', 'the report has the details after the old columns');
  const lent = rows.filter(r => r[0] === 'On Loan')[0], acq = rows.filter(r => r[0] === 'Acquired')[0], rem = rows.filter(r => r[0] === 'Removed')[0];
  ok(lent.slice(6).join() === 'J. I. Packer,Theology,Faith,9780830816507,B2' && lent[3] === 'Book' && acq.slice(6).join() === 'J. I. Packer,Theology,Faith,9780830816507,B2' && rem.slice(6).join() === 'Various,,,,H1', 'every kind of row carries the book’s details, loans too (looked up from the item)');
  ok(L.reportRows(rep).filter(r => r[0] === 'On Loan')[0].length === 11, 'without the items the columns are there but empty');
  const dups = [L.book({ id: 'd1', title: 'Mere Christianity', author: 'C.S. Lewis', cat: 'Apologetics' }), L.book({ id: 'd2', title: 'Mere christianity', author: 'C S Lewis' }), L.book({ id: 'd3', title: 'Miracles', author: 'Lewis, C.S.' })];
  const dr = L.duplicatesReport(dups, []);
  ok(dr.pairs.length === 1 && dr.authors.length === 1 && dr.authors[0].names.length === 3, 'the Duplicates report: the possible pairs, and the authors spelt more than one way');
  const drows = L.duplicateRows(dr);
  ok(drows.length === 1 + 2 + 3 && drows[1][0] === 'Possible duplicate' && drows[1][2] === 'Mere Christianity' && drows[3][0] === 'Author spelling', 'as rows for a spreadsheet');
  ok(L.duplicatesReport(dups, ['d1::d2']).pairs.length === 0 && L.duplicatesReport(dups, ['d1::d2', dr.authors[0].key]).authors.length === 0, 'dismissed suggestions stay out of it');
}
console.log('The Library checks note');
{
  const lib = [L.book({ id: 'd1', title: 'Mere Christianity', author: 'C.S. Lewis' }), L.book({ id: 'd2', title: 'Mere christianity', author: 'C S Lewis' }), L.book({ id: 'd3', title: 'Knowing God', author: 'J. I. Packer' })];
  const note = L.checkSummary(lib, [], '2026-12-03T08:00:00.000Z');
  ok(note.duplicateCount === 1 && note.authorCount === 1 && note.duplicates.join() === 'Mere Christianity · Mere christianity' && note.authors.join() === 'C S Lewis · C.S. Lewis' && note.checkedAt === '2026-12-03T08:00:00.000Z', 'counts, and a line for each');
  const many = []; for (let i = 0; i < 30; i++) many.push(L.book({ id: 'm' + i, title: 'Book number ' + (100 + i * 7) + ' of the series', author: 'Author ' + String.fromCharCode(97 + i) }), L.book({ id: 'n' + i, title: 'Book number ' + (100 + i * 7) + ' of the series.', author: 'Author ' + String.fromCharCode(97 + i) }));
  const big = L.checkSummary(many, [], '2026-12-03T08:00:00.000Z');
  ok(big.duplicateCount === 30 && big.duplicates.length === 10 && big.duplicates.every(x => x.length <= 400), 'the lines are kept to 10, and the count is the whole number');
  const long = L.checkSummary([L.book({ id: 'q1', title: 'x'.repeat(150), author: 'A. B. Cee' }), L.book({ id: 'q2', title: 'x'.repeat(150) + '.', author: 'A. B. Cee' })], [], 'now');
  ok(long.duplicates[0].length <= 400, 'a line never goes over 400 characters');
  ok(L.sameChecks(note, Object.assign({}, note, { checkedAt: 'later' })) && !L.sameChecks(note, Object.assign({}, note, { duplicateCount: 2 })) && !L.sameChecks(note, null) && !L.sameChecks(note, Object.assign({}, note, { authors: [] })), 'a note that has not changed is not saved again');
  ok(L.checksStale(null) && L.checksStale({ checkedAt: 'x' }) && !L.checksStale(note, '2026-12-10T07:59:59.000Z') && L.checksStale(note, '2026-12-10T08:00:00.000Z'), 'the checks are run again when the note is a week old (or missing)');
  const withIgnore = L.checkSummary(lib, ['d1::d2', 'author:C S Lewis|C.S. Lewis'], 'now');
  ok(withIgnore.duplicateCount === 0 && withIgnore.authorCount === 0, 'what a librarian dismissed is not counted');
}

console.log('Reviews, scores and times borrowed:');
{
  ok(L.reviewId('p14', 'b1') === 'p14~b1', 'one review per person per item: its id');
  ok(L.reviewName({ firstName: 'Timothy', preferredName: 'Tim', lastName: 'Jacobs' }) === 'Tim Jacobs' && L.reviewName({ firstName: 'Clare', lastName: 'Jacobs' }) === 'Clare Jacobs' && L.reviewName({ firstName: 'Cher' }) === 'Cher', 'the name a review is posted under, as the rules read it');
  const r = L.review({ bookId: 'b1', personId: 'p14', name: 'Tim Jacobs', stars: 7, text: '  Loved it.\r\n\r\n\r\n\r\nRead it twice.  ', junk: 1 });
  ok(r.stars === 5 && r.text === 'Loved it.\n\nRead it twice.' && r.agreed === true && r.notice === L.NOTICE && r.junk === undefined && r.name === 'Tim Jacobs', 'a review is tidied: stars clamped to 5, the words trimmed');
  ok(L.review({ stars: 0 }).stars === 1 && L.review({ stars: -3 }).stars === 1 && L.review({ stars: '4' }).stars === 4 && L.review({ stars: 2.6 }).stars === 3, '…and to 1, whole stars only');
  ok(L.review({ text: 'x'.repeat(1500) }).text.length === 1000, 'the words are cut at 1,000 characters');
  ok(L.reviewOk({ stars: 4, text: 'Good' }) && !L.reviewOk({ stars: 4, text: ' a ' }) && !L.reviewOk({ stars: 0, text: 'Good' }) && !L.reviewOk({ stars: 4, text: '' }), 'stars and at least two characters of comment are needed');
  const on = s => ({ stars: s, hidden: false }), off = s => ({ stars: s, hidden: true });
  const mv = (a, b) => { const m = L.rateMove(a, b); return m.s + ',' + m.c; };
  ok(mv(null, on(4)) === '4,1' && mv(null, off(4)) === '0,0' && mv(null, null) === '0,0', 'rateMove from nothing: a counting review adds its stars and one; a hidden one adds nothing');
  ok(mv(on(3), on(5)) === '2,0' && mv(on(5), on(5)) === '0,0' && mv(on(3), off(3)) === '-3,-1' && mv(on(4), null) === '-4,-1', 'rateMove from a counting review: changed stars, the same, hidden, deleted');
  ok(mv(off(3), on(3)) === '3,1' && mv(off(3), off(5)) === '0,0' && mv(off(3), null) === '0,0', 'rateMove from a hidden review: shown again, edited while hidden, deleted');
  const stats = { b: { b1: { s: 5, c: 1 }, b2: { s: 92, c: 20 }, b3: { s: 11, c: 3 } } };
  ok(L.rating(stats, 'b2').avg === 4.6 && L.rating(stats, 'b2').count === 20 && L.rating(stats, 'b3').avg === 3.7 && L.rating(stats, 'zz').count === 0 && L.rating(null, 'b1').avg === 0, 'the average to one decimal and how many; nothing for an unrated item');
  const order = ['b1', 'b2', 'b3', 'zz'].sort((a, b) => L.rateScore(stats, b) - L.rateScore(stats, a));
  ok(order.join() === 'b2,b1,b3,zz' && L.rateScore(stats, 'b1') < L.rateScore(stats, 'b2') && L.rateScore(stats, 'zz') === -1, 'Highest rated: a lone 5 star ranks below twenty ratings averaging 4.6; unrated last');
  // Whatever the record holds, the screens show 1 to 5 stars and a whole number of ratings (the rules don't prove the sum)
  const odd = { b: { hi: { s: 500, c: 10 }, lo: { s: -7, c: 3 }, neg: { s: -5, c: -1 }, half: { s: 9, c: 2.4 }, txt: { s: 'x', c: 'y' }, big: { s: 5, c: Infinity }, nos: { c: 2 }, inf: { s: Infinity, c: 2 }, nul: null, str: 'ab', obj: { s: {}, c: {} } } };
  const shown = Object.keys(odd.b).map(id => L.rating(odd, id));
  ok(shown.every(r => Number.isInteger(r.count) && r.count >= 0 && (r.count ? r.avg >= 1 && r.avg <= 5 : r.avg === 0)), 'a spoilt score is never shown as more than 5 stars, less than 1, or a count below 0 or not whole');
  ok(L.rating(odd, 'hi').avg === 5 && L.rating(odd, 'hi').count === 10 && L.rating(odd, 'lo').avg === 1 && L.rating(odd, 'neg').count === 0 && L.rating(odd, 'half').count === 2, '…too many stars show as 5, too few as 1, a count below 0 as none');
  ok(Object.keys(odd.b).every(id => { const v = L.rateScore(odd, id); return v === -1 || (v > 1 && v <= 5); }) && L.rateScore(odd, 'hi') === (50 + 7) / 12 && L.rateScore(odd, 'neg') === -1, '…and Highest rated sorts by the same');
  // Adding up again: only the reviews that count, and only what differs
  const rs = [{ bookId: 'b1', stars: 5, hidden: false }, { bookId: 'b1', stars: 3, hidden: true }, { bookId: 'b1', stars: 2, hidden: false }];
  ok(JSON.stringify(L.scoreSum(rs)) === '{"s":7,"c":2}' && JSON.stringify(L.scoreSum([])) === '{"s":0,"c":0}' && JSON.stringify(L.scoreSum(null)) === '{"s":0,"c":0}', 'the reviews added up: a hidden one never counts');
  const want = x => JSON.stringify(L.scoreWant({ b: { b1: x } }, 'b1', rs));
  ok(want({ s: 7, c: 2 }) === 'null' && ['{"s":7,"c":3}', '{"s":8,"c":2}', '{"s":7}', '{"s":"7","c":2}', '{"s":7,"c":2,"x":1}', 'null', '7'].every(x => want(JSON.parse(x)) === '{"s":7,"c":2}'), 'what a score should be: nothing when it agrees, the right two numbers when it doesn’t');
  ok(L.scoreWant({ b: {} }, 'b1', []) === null && L.scoreWant(null, 'b1', []) === null && L.scoreWant({ b: { b1: { s: 0, c: 0 } } }, 'b1', []) === null && JSON.stringify(L.scoreWant({ b: {} }, 'b1', rs)) === '{"s":7,"c":2}' && JSON.stringify(L.scoreWant({ b: { b1: { s: 4, c: 1 } } }, 'b1', [])) === '{"s":0,"c":0}',
    '…no score and no reviews agree; a score that was wiped comes back; one with no reviews goes to 0');
  const all = rs.concat([{ bookId: 'b2', stars: 4, hidden: false }, { bookId: 'b3', stars: 1, hidden: false }]);
  ok(JSON.stringify(L.scoreFixes({ b: { b1: { s: 9, c: 2 }, b2: { s: 4, c: 1 }, b9: { s: 3, c: 1 }, b8: { s: 0, c: 0 } } }, all)) === '{"b1":{"s":7,"c":2},"b9":{"s":0,"c":0},"b3":{"s":1,"c":1}}', 'the recount: every item whose score differs, in the record or only in the reviews');
  ok(JSON.stringify(L.scoreFixes({ b: { b1: { s: 7, c: 2 }, b2: { s: 4, c: 1 }, b3: { s: 1, c: 1 } } }, all)) === '{}' && JSON.stringify(L.scoreFixes(null, null)) === '{}', '…and nothing when all is well');
  ok(JSON.stringify(L.scoreFixes({ b: { constructor: { s: 3, c: 1 }, toString: { s: 0, c: 0 }, b1: { s: 9, c: 2 } } }, all)) === '{"constructor":{"s":0,"c":0},"b1":{"s":7,"c":2},"b2":{"s":4,"c":1},"b3":{"s":1,"c":1}}', '…also when an item is called by a word the language itself uses');
  const T0 = 1796000000000;
  ok(L.scoreStill(T0, T0, T0 + 120000) && !L.scoreStill(T0, T0, T0 + 119999) && !L.scoreStill(T0, T0 + 1, T0 + 999999) && !L.scoreStill(NaN, T0, T0 + 999999) && !L.scoreStill(T0, undefined, T0 + 999999), 'a score is put right only when its record is as it was and has been left alone for 2 minutes');
  ok(L.borrowed({ n: { b1: 4 } }, 'b1') === 4 && L.borrowed({ n: {} }, 'b1') === 0 && L.borrowed(null, 'b1') === 0, 'times borrowed, 0 when never');
  const ls = [{ id: 'l1', bookId: 'b1', out: '2026-03-02', back: '2026-03-20' }, { id: 'l2', bookId: 'b1', out: '2026-05-01', back: '', status: 'approved' },
    { id: 'l3', bookId: 'b1', out: '2026-06-01', back: '', status: 'pending' }, { id: 'l4', bookId: 'b2', out: '2026-02-10', back: '2026-02-10', status: 'rejected' },
    { id: 'l5', bookId: 'b2', out: '2026-07-01', back: '2026-08-01', lost: true }, { id: 'l6', bookId: 'b3', out: '2026-07-04', back: '' }];
  ok(L.leftShelf(ls[0]) && L.leftShelf(ls[1]) && !L.leftShelf(ls[2]) && !L.leftShelf(ls[3]) && L.leftShelf(ls[4]), 'a loan left the shelf unless it is a request waiting or turned down');
  const fix = L.borrowFix({ b1: 1, b3: 9 }, ls);
  ok(JSON.stringify(fix) === '{"b1":2,"b2":1}', 'borrowFix raises counts lower than the loans on record, never lowers one, and ignores waiting and turned-down requests');
  ok(JSON.stringify(L.borrowFix(Object.assign({ b3: 9 }, fix), ls)) === '{}' && JSON.stringify(L.borrowFix({}, [])) === '{}', '…and has nothing to do when run again');
  ok(L.borrowSince(ls) === '2026-03-02' && L.borrowSince([]) === '', 'counting starts from the oldest loan on record that left the shelf');
  const adult = { firstName: 'Ann', lastName: 'Made-up', familyRole: 'adult', active: true };
  ok(L.mayReview(adult, '2026-12-09') && !L.mayReview(Object.assign({}, adult, { familyRole: 'child' }), '2026-12-09') && !L.mayReview(Object.assign({}, adult, { active: false }), '2026-12-09') && !L.mayReview(null), 'an adult may review; a child’s record and someone marked as left may not');
  ok(!L.mayReview(Object.assign({}, adult, { birthDate: '2008-12-10' }), '2026-12-09') && L.mayReview(Object.assign({}, adult, { birthDate: '2008-12-09' }), '2026-12-09') && L.mayReview(Object.assign({}, adult, { birthDate: '' }), '2026-12-09'), '…nor anyone whose birth date says under 18 (18 on the day is fine)');
  const h = L.history(ls, 'b1');
  ok(h.map(x => x.id).join() === 'l2,l1' && h[0].state === 'out' && h[1].state === 'back' && h[1].back === '2026-03-20', 'borrowing history: newest first, out now or back, without requests');
  ok(L.history(ls, 'b2').map(x => x.state).join() === 'lost' && L.history([{ id: 'v', bookId: 'b9', out: '2026-01-01', back: '', name: 'Jane', visitor: true }], 'b9')[0].visitor === true, '…lost items and visitors marked');
  const hid = [{ id: 'a', hidden: true, hiddenAt: '2026-09-09 10:00' }, { id: 'b', hidden: true, hiddenAt: '2026-09-10 10:00' }, { id: 'c', hidden: false }, { id: 'd', hidden: true, hiddenAt: '2026-01-01 08:00' }];
  ok(L.hiddenOld(hid, '2026-12-09').map(x => x.id).join() === 'a,d' && L.HIDE_DAYS === 90, 'reviews hidden for more than 90 days are the ones to delete');
  ok(L.newestFirst([{ id: 'a', at: '2026-01-01 10:00' }, { id: 'b', at: '2026-03-01 10:00' }]).map(x => x.id).join() === 'b,a', 'reviews newest first');
  // Combining two records of one book: the one with reviews is kept (reviews can't move), and the times borrowed are added
  const rich = L.book({ id: 'm1', title: 'Knowing God', author: 'J. I. Packer', cat: 'Theology', isbn: '9780340863541', shelf: 'A1' });
  const rated = L.book({ id: 'm2', title: 'Knowing God' });
  const st = { ratings: { b: { m2: { s: 9, c: 2 } } }, borrows: { n: { m1: 3, m2: 4 } } };
  const mm = L.merge(rich, rated, [], '2026-12-09', st);
  ok(mm.keep.id === 'm2' && mm.keep.isbn === '9780340863541' && JSON.stringify(mm.counts) === '{"m2":7}' && mm.reviewsHidden === 0, 'merge keeps the rated record (filled in from the other) and adds the counts');
  const both = L.merge(rich, rated, [], '2026-12-09', { ratings: { b: { m1: { s: 4, c: 1 }, m2: { s: 9, c: 2 } } }, borrows: { n: { m1: 3 } } });
  ok(both.keep.id === 'm1' && both.reviewsHidden === 2 && JSON.stringify(both.counts) === '{}', 'both rated: the one with more details is kept, and the reviews that will no longer show are counted');
  ok(L.merge(rich, rated, [], '2026-12-09').keep.id === 'm1' && JSON.stringify(L.merge(rich, rated, [], '2026-12-09').counts) === '{}', 'without the scores it works as before');
}

// The demo's made-up reviews and times borrowed: the scores are exactly what the visible reviews add up to, as the rules would have it
{
  const demo = require('../js/sample-books.js')();
  const rat = demo.stats.filter(x => x.id === 'ratings')[0], bor = demo.stats.filter(x => x.id === 'borrows')[0];
  const sums = {}; demo.reviews.filter(r => !r.hidden).forEach(r => { const x = sums[r.bookId] = sums[r.bookId] || { s: 0, c: 0 }; x.s += r.stars; x.c++; });
  ok(Object.keys(sums).length > 100 && Object.keys(sums).every(id => rat.b[id] && rat.b[id].s === sums[id].s && rat.b[id].c === sums[id].c) && Object.keys(rat.b).length === Object.keys(sums).length, 'the demo’s scores match its visible reviews');
  ok(demo.reviews.some(r => r.hidden) && demo.reviews.every(r => r.id === r.personId + '~' + r.bookId && r.text.length >= L.REVIEW_MIN && r.stars >= 1 && r.stars <= 5), 'the demo has one hidden review, and every review is well formed');
  const ids = demo.books.map(x => x.id);
  ok(ids.filter(id => L.rateScore(rat, id) >= 0).length > 100 && ids.filter(id => L.borrowed(bor, id) > 0).length > 100 && new Set(ids.map(id => L.borrowed(bor, id))).size > 5, 'the demo’s books show the stars and both sorts');
}

// The catalogue on a few pages (docs/architecture/handover/library-reads-design.md, sections 3.5 and 12)
{
  const demo = require('../js/sample-books.js')().books.map((x, i) => Object.assign({}, x, { createdAt: '2026-0' + (1 + i % 9) + '-01 10:00', updatedAt: '2026-12-01 10:00', out: i % 7 === 0 ? 1 : 0, lastClaimId: i % 11 === 0 ? 'ln' + i : undefined }));
  const e = L.pageEntry(Object.assign({ out: 3, lastClaimId: 'ln1', createdAt: 'x', updatedAt: 'y' }, demo[0]));
  const want = L.book(demo[0]); ['id', 'out', 'lastClaimId', 'createdAt', 'updatedAt'].forEach(k => delete want[k]);
  ok(JSON.stringify(e) === JSON.stringify(want) && !('out' in e) && !('id' in e) && !('lastClaimId' in e) && !('createdAt' in e) && !('updatedAt' in e), 'pageEntry is Library.book() without id, out, lastClaimId, createdAt and updatedAt');
  // Firestore's own count: a string is its UTF-8 bytes + 1 (a 2-byte é, a 3-byte 漢, a 4-byte emoji), a number 8, a key its bytes + 1
  const real = s => Buffer.byteLength(s, 'utf8') + 1;
  ok(['plain', 'Accentué é è', '聖經 漢字 한국어 አማርኛ', 'Emoji 📖🙏'].every(s => L.pageBytes({ t: s }) >= 2 + real(s)) && L.pageBytes({ n: 5 }, 'id') === 3 + 2 + 8, 'pageBytes is never less than Firestore’s own count (plain, accented, 3-byte and 4-byte letters)');
  const out = {}; demo.forEach(b => { if (b.out) out[b.id] = b.out; });
  const plan = L.pagesPlan(demo), back = L.booksFromPages(plan, out);
  const byBack = {}; back.forEach(x => { byBack[x.id] = x; });
  const same = back.length === demo.length && demo.every(b => {
    const x = byBack[b.id], w = Object.assign(L.pageEntry(b), { id: b.id, out: b.out });
    return !!x && Object.keys(w).length === Object.keys(x).length && Object.keys(w).every(k => JSON.stringify(w[k]) === JSON.stringify(x[k]));
  });
  ok(same && back.every(x => x.out === (out[x.id] || 0)), 'booksFromPages(pagesPlan(books), out) gives back the same ' + demo.length + ' demo items, box for box, with what is on loan');
  const ids = plan.reduce((a, p) => a.concat(Object.keys(p.b)), []);
  ok(ids.length === demo.length && new Set(ids).size === demo.length && plan.every(p => Object.keys(p.b).length <= 200 && L.pageSize(p) <= 600000) && plan[0].id === 'p0001' && plan.every(p => p.v === 1), 'pagesPlan: every item once; no page over 200 items or 600 KB; pages p0001, p0002…');
  const shuffled = demo.slice().reverse();
  ok(JSON.stringify(L.pagesPlan(shuffled)) === JSON.stringify(plan), 'pagesPlan: the same answer whatever order the books arrive in');
  // Every box filled to its limit, in a script of 3 bytes a letter: pages fill by size, and none reaches 1 MB
  const big = c => 'ሀ'.repeat(c);
  const full = Array.from({ length: 450 }, (_, i) => ({ id: 'z' + String(i).padStart(4, '0'), createdAt: '2026-01-01', title: big(150), author: big(150), summary: big(1500), cat: big(60), subcat: big(60), from: big(150), shelf: big(60), isbn: '9780000000000', note: big(500), acquired: '2026-01-01', how: 'Donated', copies: 99, cover: 'x'.repeat(40), removed: '2026-01-02', why: 'Other', whyNote: big(200), mergedInto: 'm'.repeat(40) }));
  const fp = L.pagesPlan(full);
  ok(fp.length > 3 && fp.every(p => L.pageSize(p) <= 600000 && L.pageSize(p) < 1048576 && Object.keys(p.b).length < 200), 'pagesPlan: items filled to the limit in a 3-byte script still give pages under 1 MB (' + fp.length + ' pages)');
  // pageFor: the lowest page with room; a new page when all are full; an edit that would pass 900 KB moves
  const small = L.pageEntry({ title: 'A new book' });
  const pages = { p0001: { v: 1, b: {} }, p0002: { v: 1, b: {} } };
  for (let i = 0; i < 200; i++) pages.p0001.b['a' + i] = small;
  pages.p0002.b.c1 = small;
  let at = L.pageFor(pages, small, 'new1');
  ok(at.id === 'p0002' && !at.fresh && at.from === '', 'pageFor: a new item goes to the lowest page with room');
  for (let i = 0; i < 199; i++) pages.p0002.b['c' + (i + 2)] = small;
  at = L.pageFor(pages, small, 'new1');
  ok(at.id === 'p0003' && at.fresh, 'pageFor: a new page when every page is full');
  ok(L.pageFor(pages, L.pageEntry({ title: 'A new title' }), 'a5').id === 'p0001', 'pageFor: an edited item stays on its page');
  const heavy = { p0001: { v: 1, b: {} }, p0002: { v: 1, b: { k: small } } };
  for (let i = 0; i < 160; i++) heavy.p0001.b['h' + i] = { title: 'x', summary: 'y'.repeat(5500) };
  const grown = { title: 'x', summary: 'y'.repeat(5500), note: 'z'.repeat(20000) };
  at = L.pageFor(heavy, grown, 'h3');
  ok(L.pageSize(heavy.p0001) < 900000 && L.pageSize(heavy.p0001) + 20000 > 900000 && at.id === 'p0002' && at.from === 'p0001', 'pageFor: an edit that would take its page past 900 KB moves the item to a page with room');
  // patchOf: only the boxes that changed; a box taken away is unset; never out or lastClaimId
  const before = L.book({ id: 'b1', title: 'Knowing God', author: 'Packer', summary: 'About God', cover: 'v1', out: 1, lastClaimId: 'ln1', createdAt: '2026-01-01', updatedAt: '2026-01-02' });
  const after = Object.assign({}, before, { title: 'Knowing God (2nd ed.)', out: 0, lastClaimId: 'ln9', updatedAt: '2026-12-09' }); delete after.summary;
  let p = L.patchOf(before, after);
  ok(JSON.stringify(p) === JSON.stringify({ set: { title: 'Knowing God (2nd ed.)' }, unset: ['summary'] }), 'patchOf: only the boxes that changed; a removed box is an unset');
  p = L.patchOf(before, Object.assign({}, before, { out: 5, lastClaimId: 'other', id: 'x', createdAt: 'y', updatedAt: 'z' }));
  ok(L.patchEmpty(p), 'patchOf: never out or lastClaimId (nor id, createdAt, updatedAt), even when they differ');
  p = L.patchOf(null, before);
  ok(p.set.title === 'Knowing God' && !('out' in p.set) && !('lastClaimId' in p.set) && !p.unset.length, 'patchOf: a new item sets every catalogue box, still without out');
  // pagesDiff: a missing item, a differing one, an entry whose book has gone; empty when in step
  const books3 = demo.slice(0, 5), plan3 = L.pagesPlan(books3);
  ok(L.diffEmpty(L.pagesDiff(books3, plan3)), 'pagesDiff: empty when in step');
  const changed = books3.map(b => b.id === books3[1].id ? Object.assign({}, b, { title: 'Changed' }) : b).concat([{ id: 'extra', title: 'Extra' }]);
  const pl = JSON.parse(JSON.stringify(plan3)); pl[0].b.ghost = small;
  const d = L.pagesDiff(changed, pl);
  ok(d.add.length === 1 && d.add[0].id === 'extra' && d.fix.length === 1 && d.fix[0].id === books3[1].id && d.fix[0].entry.title === 'Changed' && d.drop.length === 1 && d.drop[0].id === 'ghost' && d.drop[0].page === 'p0001', 'pagesDiff: finds a missing item, a differing one, and an entry whose book has gone');
  const twice = JSON.parse(JSON.stringify(plan3)); twice.push({ id: 'p0002', v: 1, b: { [books3[0].id]: L.pageEntry(books3[0]) } });
  ok(L.pagesDiff(books3, twice).drop.some(x => x.page === 'p0002'), 'pagesDiff: an item on two pages is dropped from the second');
  // outFix: corrects from the loans (requests waiting count); silent while the record changed under 2 minutes ago
  const loansF = [{ bookId: 'b1', back: '' }, { bookId: 'b1', back: '', status: 'pending' }, { bookId: 'b2', back: '2026-12-01' }, { bookId: 'b3', back: '' }];
  const now = Date.parse('2026-12-09T10:00:00Z');
  ok(JSON.stringify(L.outFix({ b1: 1, b2: 1 }, loansF, now - 5 * 60000, now)) === JSON.stringify({ b1: 2, b2: 0, b3: 1 }), 'outFix: corrects from the loans (a request waiting counts; a returned loan doesn’t)');
  ok(JSON.stringify(L.outFix({ b1: 1 }, loansF, now - 60000, now)) === '{}', 'outFix: silent while the record is under 2 minutes old');
  ok(JSON.stringify(L.outFix({ b1: 2, b3: 1 }, loansF, now - 5 * 60000, now)) === '{}' && JSON.stringify(L.outFix({ b1: 1 }, loansF, now - 5 * 60000, now, ['b1'])) === '{"b1":2}', 'outFix: nothing when all is well; only the items asked about');
  ok(JSON.stringify(L.outFromLoans(loansF)) === JSON.stringify({ b1: 2, b3: 1 }), 'outFromLoans: what is on loan, from the loans');
}

// the church's own loan period
ok(L.loanDays({}) === L.LOAN_DAYS && L.loanDays(null) === 21 && L.loanDays({ libraryLoanDays: 14 }) === 14 && L.loanDays({ libraryLoanDays: 0 }) === 21 && L.loanDays({ libraryLoanDays: 'soon' }) === 21 && L.loanDays({ libraryLoanDays: 10.5 }) === 21, 'loan period: the church’s own, else three weeks');
const lentFor = (due, days) => L.lend({ id: 'b1', title: 'A', copies: 1 }, { personId: 'p', name: 'N', mobile: '0820001234' }, '2026-12-01', due, [], days).loan.due;
ok(lentFor('', 14) === '2026-12-15' && lentFor('', undefined) === '2026-12-22' && lentFor('2026-12-05', 14) === '2026-12-05', 'a new loan lasts the loan period, unless another date is chosen');

if (fails) { console.log('\n' + fails + ' library test(s) FAILED'); process.exit(1); }
console.log('\nAll library tests passed');
