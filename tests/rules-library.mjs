/*
 * Church & Trellis – the Library's reviews (stars with a comment) and scores: who may post, edit, hide, take the name off and delete,
 * and what the score record may hold: one item's score a write, two whole numbers (docs/architecture/handover/library-ratings-design.md,
 * sections 6 and 9). The sum itself is not proved by the rules (the owner's decision, 24 Dec 2026): the apps keep it right.
 * One list of checks, run twice so firestore.rules and its copy can't drift apart:
 *   tests/rules.test.mjs             against Google's Firestore emulator (the real rules; on GitHub)
 *   tests/rules-library.test.js      against tests/fake-firebase.js (the copy the browser test uses; a quick test)
 *
 * x: { t(name, fn), can(promise), cannot(promise), user(email) → a database as that person, seed({ path: data }) without rules,
 *      peek(path) → the record as stored (or null), at() the server's time, inc(n) the database's own adding, del() a field taken away,
 *      as: { admin }, nobody (optional: a database for someone not signed in), keep(name) a sender's name written as given (the
 *      emulator's wrapper otherwise puts the person's own name on every message) }. Made-up people only.
 */
import { readFileSync } from 'node:fs';
// The fields the app keeps in people/{id} (js/store.js CARD); everything else, the birth date included, goes to details/{id}
const CARD = JSON.parse(readFileSync(new URL('../js/store.js', import.meta.url), 'utf8').match(/var CARD = (\[[^\]]*\])/)[1].replace(/'/g, '"'));

export default async function (x) {
  const { t, can, cannot, user, seed, peek, at, inc, del, fp } = x, admin = x.as.admin;
  const NAMES = { p70: 'Ann Reader', p71: 'Ben Other', p72: 'Kid Child', p73: 'Lee Left', p74: 'Sam Visitor', p75: 'Cat Couple', p76: 'Dan Couple',
    p77: 'Lyn Librarian', p78: 'Pat Pastor', p79: 'Pip Pastor', p80: 'Ada Four', p81: 'Bo Four', p82: 'Cy Four', p83: 'Di Four', p84: 'Zoe Second',
    p85: 'Kay Kidsmin', p86: 'Sue Secretary', p87: 'May Family', p88: 'Tom Teen', p89: 'Ivy Teen' };   // p85-p88: a family on one sign-in (under-18s' messages to the librarians); p89 on her own
  // A people record as the app stores it (js/store.js split): only the CARD fields – anything else (a birth date) belongs in details()
  const person = (pid, cat, more) => {
    const [first, last] = NAMES[pid].split(' '), p = Object.assign({ firstName: first, lastName: last, familyRole: 'adult', category: cat || 'Church Partner', active: true }, more);
    const stray = Object.keys(p).filter(k => !CARD.includes(k));
    if (stray.length) throw new Error('people/' + pid + ' would carry ' + stray.join(', ') + ', which the app keeps in details/' + pid);
    return p;
  };
  const details = (born, role) => ({ birthDate: born, familyRole: role || 'adult', keyDates: [] });   // details/{id}, as split() writes it
  // A birth date n years ago (UTC, the database's clock), and the day after it
  const ago = (n, plus) => { const d = new Date(Date.now() + (plus || 0) * 86400000).toISOString().slice(0, 10); return String(Number(d.slice(0, 4)) - n) + d.slice(4); };
  const church = { churchName: 'Test church', librarianIds: ['p77'], attendeeCan: ['names', 'write'] };
  await seed({
    'settings/church': church,
    'people/p70': person('p70'), 'people/p71': person('p71'), 'people/p72': person('p72', 'Church Partner', { familyRole: 'child' }),
    'people/p73': person('p73', 'Former member', { active: false }), 'people/p74': person('p74', 'Attender'),
    'people/p75': person('p75'), 'people/p76': person('p76'), 'people/p77': person('p77'), 'people/p78': person('p78', 'Staff'), 'people/p79': person('p79', 'Staff'),
    'people/p80': person('p80', 'Attender'), 'people/p81': person('p81', 'Attender'), 'people/p82': person('p82', 'Attender'), 'people/p83': person('p83', 'Attender'),
    'people/p84': person('p84', 'Church Partner', { preferredName: '' }),
    // A family on one sign-in: the children's minister, the church secretary, a parent and a 17-year-old marked as an adult –
    // the birth dates in details/, where the app keeps them; p89 a 17-year-old marked as an adult on her own sign-in
    'people/p85': person('p85'), 'people/p86': person('p86', 'Staff'), 'people/p87': person('p87', 'Attender'), 'details/p87': details('1980-01-01'),
    'people/p88': person('p88', 'Attender'), 'details/p88': details(ago(17)),
    'roles/fam4@example.com': { role: 'member', personId: 'p87', also: ['p85', 'p86', 'p88'] },
    'people/p89': person('p89', 'Attender'), 'details/p89': details(ago(17)), 'roles/teen@example.com': { role: 'member', personId: 'p89' },
    'roles/reader@example.com': { role: 'member', personId: 'p70' }, 'roles/other@example.com': { role: 'member', personId: 'p71' },
    'roles/kid@example.com': { role: 'member', personId: 'p72' }, 'roles/left@example.com': { role: 'member', personId: 'p73' },
    'roles/att@example.com': { role: 'member', personId: 'p74' }, 'roles/couple7@example.com': { role: 'member', personId: 'p75', also: ['p76'] },
    'roles/lib@example.com': { role: 'member', personId: 'p77' }, 'roles/pastor7@example.com': { role: 'pastor', personId: 'p78' },
    'roles/pastorp@example.com': { role: 'pastor', personId: 'p79', can: ['people'] },
    'roles/four7@example.com': { role: 'member', personId: 'p80', also: ['p81', 'p82', 'p83'] },   // four attendees on one sign-in: the most look-ups
    'roles/zoe@example.com': { role: 'member', personId: 'p84' },
    'books/bk1': { title: 'Knowing God', copies: 1, out: 0 }, 'books/bk2': { title: 'Mere Christianity', copies: 1, out: 0 },
    'books/bk3': { title: 'The Cost of Discipleship', copies: 1, out: 0 }, 'books/bkOld': { title: 'An old one', copies: 1, out: 0, removed: '2026-01-05', why: 'Withdrawn' }
  });
  const reader = user('reader@example.com'), other = user('other@example.com'), kid = user('kid@example.com'), left = user('left@example.com'), att = user('att@example.com'),
    couple = user('couple7@example.com'), lib = user('lib@example.com'), pastor = user('pastor7@example.com'), pastorPeople = user('pastorp@example.com'),
    four = user('four7@example.com'), zoe = user('zoe@example.com'), fam4 = user('fam4@example.com'), teen = user('teen@example.com'), stranger = user('stranger7@example.com');
  const rid = (pid, bid) => pid + '~' + bid;
  const R = (pid, bid, stars, more) => Object.assign({ bookId: bid, personId: pid, name: NAMES[pid], stars, text: 'A good read', agreed: true, notice: 1, at: at(), hidden: false }, more);
  const move = (bid, s, c, last, more) => Object.assign({ b: { [bid]: { s: inc(s), c: inc(c) } }, last, at: at() }, more);
  // One write of several records, as the app sends a review and its score: [['set', path, data], ['merge', path, data], ['update', path, fields], ['delete', path]]
  // ['paths', path, [field, value, field, value…]]: an update by field path (FieldPath for a box inside a map, as the app writes them)
  const write = (db, ops) => { const b = db.batch(); ops.forEach(([k, p, d]) => { const ref = db.doc(p); if (k === 'set') b.set(ref, d); else if (k === 'merge') b.set(ref, d, { merge: true }); else if (k === 'update') b.update(ref, d); else if (k === 'paths') b.update(ref, ...d); else b.delete(ref); }); return b.commit(); };
  const post = (db, pid, bid, stars, more) => write(db, [['set', 'bookReviews/' + rid(pid, bid), R(pid, bid, stars, more)], ['merge', 'libraryStats/ratings', move(bid, stars, 1, rid(pid, bid))]]);
  const score = async bid => { const r = await peek('libraryStats/ratings'), x = ((r || {}).b || {})[bid] || {}; return (x.s || 0) + ',' + (x.c || 0); };
  const same = async (bid, want, what) => { const got = await score(bid); if (got !== want) throw new Error('the score of ' + bid + ' is ' + got + ', not ' + want + (what ? ' (' + what + ')' : '')); };
  // An item's stars put right, as the app writes a repair (js/store.js scoreFix): any signed-in person may
  const fix = (db, bid, s, c) => write(db, [['paths', 'libraryStats/ratings', [fp('b', bid), { s, c }, 'last', 'fix~' + bid, 'at', at()]]]);
  const drop = p => write(lib, [['delete', p]]);   // a librarian takes a review away again, without touching the score
  const reviews = (db, bid) => db.collection('bookReviews').where('bookId', '==', bid);

  await t('library reviews: a member posts with the matching score move; another item’s score, or two items’ in one write: refused; no move or a wrong one: the database doesn’t prove the sum', async () => {
    const r = R('p70', 'bk1', 3), path = 'bookReviews/' + rid('p70', 'bk1');
    await cannot(write(reader, [['set', path, r], ['merge', 'libraryStats/ratings', { b: { bk1: { s: inc(3), c: inc(1) }, bk2: { s: inc(1), c: inc(0) } }, last: rid('p70', 'bk1'), at: at() }]]));   // another item's score
    await cannot(write(reader, [['set', path, r], ['set', 'bookReviews/' + rid('p70', 'bk2'), R('p70', 'bk2', 2)],   // two items in one write
      ['merge', 'libraryStats/ratings', { b: { bk1: { s: inc(3), c: inc(1) }, bk2: { s: inc(2), c: inc(1) } }, last: rid('p70', 'bk1'), at: at() }]]));
    await can(write(reader, [['set', path, r]]));                                                           // no score move
    await same('bk1', '0,0'); await can(drop(path));
    await can(write(reader, [['set', path, r], ['merge', 'libraryStats/ratings', move('bk1', 5, 1, rid('p70', 'bk1'))]]));   // the wrong stars
    await same('bk1', '5,1'); await can(drop(path)); await can(fix(reader, 'bk1', 0, 0));
    await can(write(reader, [['set', path, r], ['merge', 'libraryStats/ratings', move('bk1', 3, 2, rid('p70', 'bk1'))]]));   // the wrong count
    await same('bk1', '3,2'); await can(drop(path)); await can(fix(reader, 'bk1', 0, 0));
    await can(post(reader, 'p70', 'bk1', 3));
    await same('bk1', '3,1');
  });

  await t('library scores: one item’s score may be written on its own – but never another item than the one named, nor without the server’s time; and no back-dated review', async () => {
    await can(write(reader, [['merge', 'libraryStats/ratings', move('bk1', 1, 0, rid('p70', 'bk1'))]]));        // the named review doesn't change
    await same('bk1', '4,1'); await can(fix(reader, 'bk1', 3, 1));
    await can(write(reader, [['merge', 'libraryStats/ratings', move('bk1', 0, 0, rid('p70', 'bk1'))]]));
    await can(write(reader, [['merge', 'libraryStats/ratings', move('bk2', 4, 1, rid('p71', 'bk2'))]]));        // a review that doesn't exist
    await same('bk2', '4,1'); await can(fix(reader, 'bk2', 0, 0));
    await cannot(write(reader, [['set', 'bookReviews/' + rid('p70', 'bk2'), R('p70', 'bk2', 4)], ['merge', 'libraryStats/ratings', move('bk2', 4, 1, rid('p70', 'bk1'))]]));   // names another review
    await cannot(write(reader, [['set', 'bookReviews/' + rid('p70', 'bk2'), R('p70', 'bk2', 4)], ['merge', 'libraryStats/ratings', move('bk2', 4, 1, rid('p70', 'bk2'), { at: '2026-01-01' })]]));
    await cannot(write(reader, [['set', 'bookReviews/' + rid('p70', 'bk2'), R('p70', 'bk2', 4, { at: '2026-01-01' })], ['merge', 'libraryStats/ratings', move('bk2', 4, 1, rid('p70', 'bk2'))]]));   // a back-dated review
    await same('bk1', '3,1'); await same('bk2', '0,0');
  });

  await t('library reviews: posting a first review – looking for one’s own before it exists is allowed, someone else’s is not', async () => {
    await can(reader.doc('bookReviews/' + rid('p70', 'bk2')).get());
    await cannot(reader.doc('bookReviews/' + rid('p71', 'bk2')).get());
    await cannot(stranger.doc('bookReviews/' + rid('p70', 'bk2')).get());
  });

  await t('library reviews: refused as someone else, under another name, for a child, someone who has left, a removed or missing item, bad stars or words, no agreement, hidden, extra fields, a wrong id', async () => {
    const bad = (db, pid, bid, stars, more, path) => write(db, [['set', path || 'bookReviews/' + rid(pid, bid), R(pid, bid, stars, more)], ['merge', 'libraryStats/ratings', move(bid, stars, 1, path ? path.split('/')[1] : rid(pid, bid))]]);
    await cannot(bad(reader, 'p71', 'bk2', 4));                                    // as someone else
    await cannot(bad(reader, 'p70', 'bk2', 4, { name: 'Annie Reader' }));          // a name not on their record
    await cannot(bad(kid, 'p72', 'bk2', 4));                                        // a child's record
    await cannot(bad(left, 'p73', 'bk2', 4));                                       // marked as left
    await cannot(bad(reader, 'p70', 'bkOld', 4));                                   // taken out of the library
    await cannot(bad(reader, 'p70', 'bkNone', 4));                                  // no such item
    await cannot(bad(reader, 'p70', 'bk2', 0)); await cannot(bad(reader, 'p70', 'bk2', 6)); await cannot(bad(reader, 'p70', 'bk2', 3.5));
    await cannot(bad(reader, 'p70', 'bk2', 4, { text: '' })); await cannot(bad(reader, 'p70', 'bk2', 4, { text: 'x' })); await cannot(bad(reader, 'p70', 'bk2', 4, { text: 'x'.repeat(1001) }));
    await cannot(bad(reader, 'p70', 'bk2', 4, { agreed: false })); await cannot(bad(reader, 'p70', 'bk2', 4, { notice: 'one' }));
    await cannot(write(reader, [['set', 'bookReviews/' + rid('p70', 'bk2'), R('p70', 'bk2', 4, { hidden: true })], ['merge', 'libraryStats/ratings', move('bk2', 0, 0, rid('p70', 'bk2'))]]));
    await cannot(write(reader, [['set', 'bookReviews/' + rid('p70', 'bk2'), R('p70', 'bk2', 4, { hidden: true })]]));
    await cannot(bad(reader, 'p70', 'bk2', 4, { junk: 1 }));
    await cannot(bad(reader, 'p70', 'bk2', 4, {}, 'bookReviews/p70-bk2'));          // not personId~bookId
    await cannot(bad(reader, 'p70', 'bk2', 4, { name: '', former: true }));        // nobody posts as "a former member"…
    await cannot(bad(reader, 'p70', 'bk2', 4, { name: '' }));                       // …or without a name
    await same('bk2', '0,0');
    await can(write(reader, [['set', 'bookReviews/p70~bk2', R('p70', 'bk2', 1, { text: 'Ok' })], ['merge', 'libraryStats/ratings', move('bk2', 1, 1, 'p70~bk2')]]));   // two characters are enough
    await can(write(reader, [['delete', 'bookReviews/p70~bk2'], ['merge', 'libraryStats/ratings', move('bk2', -1, -1, 'p70~bk2')]]));
    await same('bk2', '0,0');
  });

  await t('library reviews: a couple on one sign-in each post their own, in two writes or in one', async () => {
    await can(post(couple, 'p75', 'bk2', 5)); await can(post(couple, 'p76', 'bk2', 3));
    await same('bk2', '8,2');
    await can(write(couple, [['set', 'bookReviews/' + rid('p75', 'bk3'), R('p75', 'bk3', 4)], ['set', 'bookReviews/' + rid('p76', 'bk3'), R('p76', 'bk3', 2)],
      ['merge', 'libraryStats/ratings', move('bk3', 6, 2, rid('p75', 'bk3'))]]));
    await same('bk3', '6,2');
    await can(drop('bookReviews/' + rid('p75', 'bk3'))); await can(drop('bookReviews/' + rid('p76', 'bk3'))); await can(fix(lib, 'bk3', 0, 0));
    await same('bk3', '0,0');
  });

  await t('library reviews: editing – 3 stars to 5 moves the sum by 2 and the count by 0; words only move nothing; the writer can’t hide their own', async () => {
    const path = 'bookReviews/' + rid('p70', 'bk1');
    await can(write(reader, [['set', path, R('p70', 'bk1', 5)]]));                                                       // stars changed, score not
    await same('bk1', '3,1'); await can(write(reader, [['set', path, R('p70', 'bk1', 3)]]));                              // (and back to 3)
    await can(write(reader, [['set', path, R('p70', 'bk1', 5)], ['merge', 'libraryStats/ratings', move('bk1', 2, 1, rid('p70', 'bk1'))]]));
    await same('bk1', '5,2'); await can(write(reader, [['set', path, R('p70', 'bk1', 3)]])); await can(fix(reader, 'bk1', 3, 1));
    await can(write(reader, [['set', path, R('p70', 'bk1', 5)], ['merge', 'libraryStats/ratings', move('bk1', 2, 0, rid('p70', 'bk1'))]]));
    await same('bk1', '5,1');
    await can(write(reader, [['set', path, R('p70', 'bk1', 5, { text: 'Even better the second time' })]]));                // words only
    await same('bk1', '5,1');
    await cannot(write(reader, [['set', path, R('p70', 'bk1', 5, { hidden: true, hiddenBy: 'p70', hiddenAt: at() })], ['merge', 'libraryStats/ratings', move('bk1', -5, -1, rid('p70', 'bk1'))]]));
    await cannot(write(reader, [['set', path, R('p70', 'bk1', 5, { personId: 'p71' })]]));
    await cannot(write(reader, [['set', path, R('p70', 'bk1', 5, { bookId: 'bk2' })]]));
    await cannot(write(other, [['set', path, R('p70', 'bk1', 1)], ['merge', 'libraryStats/ratings', move('bk1', -4, 0, rid('p70', 'bk1'))]]));   // someone else
  });

  await t('library reviews: hiding moves -stars, -1 and showing again +stars, +1; only librarians, and only that', async () => {
    const path = 'bookReviews/' + rid('p70', 'bk1'), last = rid('p70', 'bk1');
    const hide = (db, by, s, c) => write(db, [['update', path, { hidden: true, hiddenBy: by, hiddenAt: at(), hiddenWhy: 'Off the subject' }], ['merge', 'libraryStats/ratings', move('bk1', s, c, last)]]);
    for (const [db, by] of [[reader, 'p70'], [other, 'p71'], [pastor, 'p78']]) await cannot(hide(db, by, -5, -1));   // the writer, a member, a Pastor who is not a librarian
    await cannot(hide(lib, 'p70', -5, -1));                                                                         // in someone else's name
    await can(hide(lib, 'p77', 0, 0));                                                                              // without the score move
    await can(write(lib, [['update', path, { hidden: false, hiddenBy: del(), hiddenAt: del(), hiddenWhy: del() }]]));   // …and shown again without it
    await same('bk1', '5,1');
    await can(hide(lib, 'p77', -5, -1));
    await same('bk1', '0,0');
    await can(write(lib, [['update', path, { hiddenAt: at(), hiddenWhy: 'Still off the subject' }]]));            // hiding twice moves nothing
    await can(write(lib, [['update', path, { hiddenAt: at() }], ['merge', 'libraryStats/ratings', move('bk1', -5, -1, last)]]));   // moved twice: no range, so a wrong score never blocks a change
    await same('bk1', '-5,-1'); await can(fix(reader, 'bk1', 0, 0));
    await cannot(write(lib, [['update', path, { stars: 1 }]])); await cannot(write(lib, [['update', path, { text: 'Rubbish' }]])); await cannot(write(lib, [['update', path, { name: 'Someone' }]]));
    // The writer edits a hidden review: it stays hidden and moves nothing
    const kept = await peek(path);
    await can(write(reader, [['set', path, Object.assign({}, kept, { stars: 2, text: 'Changed my mind', at: at() })]]));
    await same('bk1', '0,0');
    await cannot(write(reader, [['update', path, { hidden: false, hiddenBy: del(), hiddenAt: del(), hiddenWhy: del() }], ['merge', 'libraryStats/ratings', move('bk1', 2, 1, last)]]));   // not un-hidden by the writer
    const show = db => write(db, [['update', path, { hidden: false, hiddenBy: del(), hiddenAt: del(), hiddenWhy: del() }], ['merge', 'libraryStats/ratings', move('bk1', 2, 1, last)]]);
    await cannot(show(other)); await cannot(show(pastor));
    await cannot(write(lib, [['update', path, { hidden: false }], ['merge', 'libraryStats/ratings', move('bk1', 2, 1, last)]]));   // the hidden marks must go
    await can(show(lib));
    await same('bk1', '2,1');
  });

  await t('library reviews: deleting – by the writer or a librarian; whoever may edit people once the writer has left; never anyone else', async () => {
    const path = 'bookReviews/' + rid('p70', 'bk1'), gone = (db, p, s, c) => write(db, [['delete', p], ['merge', 'libraryStats/ratings', move('bk1', s, c, p.split('/')[1])]]);
    await cannot(gone(other, path, -2, -1)); await cannot(gone(pastor, path, -2, -1)); await cannot(gone(pastorPeople, path, -2, -1));   // the writer is active
    await can(gone(reader, path, -2, -1));
    await same('bk1', '0,0');
    await can(post(reader, 'p70', 'bk1', 2)); await can(write(reader, [['delete', path]]));                         // without the score move
    await same('bk1', '2,1'); await can(fix(reader, 'bk1', 0, 0));
    const theirs = 'bookReviews/' + rid('p71', 'bk1');
    await can(post(other, 'p71', 'bk1', 4)); await can(gone(lib, theirs, -4, -1));                                   // a librarian
    await can(post(other, 'p71', 'bk1', 4));
    await can(write(lib, [['update', theirs, { hidden: true, hiddenBy: 'p77', hiddenAt: at() }], ['merge', 'libraryStats/ratings', move('bk1', -4, -1, rid('p71', 'bk1'))]]));
    await can(write(lib, [['delete', theirs]]));                                                                    // a hidden review: nothing to move
    await same('bk1', '0,0');
    await can(post(other, 'p71', 'bk1', 4));
    await seed({ 'people/p71': person('p71', 'Former member', { active: false }) });                                // Ben has left
    await cannot(gone(pastor, theirs, -4, -1)); await cannot(gone(reader, theirs, -4, -1));
    const kept = await peek(theirs);
    await can(write(pastorPeople, [['delete', theirs]]));                                                           // without the score move
    await same('bk1', '4,1'); await seed({ [theirs]: kept });
    await can(gone(pastorPeople, theirs, -4, -1));
    await same('bk1', '0,0');
    await seed({ 'people/p71': person('p71') });
  });

  await t('library reviews: the name comes off once the writer has left – by whoever may edit people, nothing else changed, and the score stays', async () => {
    const path = 'bookReviews/' + rid('p75', 'bk2');
    await cannot(write(admin, [['update', path, { name: '', former: true }]]));                                    // Cat is still active
    await seed({ 'people/p75': person('p75', 'Former member', { active: false }) });
    await cannot(write(lib, [['update', path, { name: '', former: true }]])); await cannot(write(other, [['update', path, { name: '', former: true }]])); await cannot(write(pastor, [['update', path, { name: '', former: true }]]));
    await cannot(write(admin, [['update', path, { name: '', former: true, stars: 1 }], ['merge', 'libraryStats/ratings', move('bk2', -4, 0, rid('p75', 'bk2'))]]));
    await cannot(write(admin, [['update', path, { name: '', former: true, text: 'Changed' }]]));
    await cannot(write(admin, [['update', path, { name: '', former: true, hidden: true, hiddenBy: 'p01', hiddenAt: at() }], ['merge', 'libraryStats/ratings', move('bk2', -5, -1, rid('p75', 'bk2'))]]));
    await cannot(write(admin, [['update', path, { former: true }]])); await cannot(write(admin, [['update', path, { name: '' }]]));
    await can(write(pastorPeople, [['update', path, { name: '', former: true }]]));
    await same('bk2', '8,2');
    // Cat comes back: an edit puts her name back, and "a former member" goes – she can't keep it
    await seed({ 'people/p75': person('p75') });
    const kept = await peek(path);
    await cannot(write(couple, [['set', path, Object.assign({}, kept, { text: 'Still love it', at: at() })]]));
    await cannot(write(couple, [['set', path, Object.assign({}, kept, { text: 'Still love it', name: 'Cat Couple', at: at() })]]));
    const back = Object.assign({}, kept, { text: 'Still love it', name: 'Cat Couple', at: at() }); delete back.former;
    await can(write(couple, [['set', path, back]]));
    await same('bk2', '8,2');
  });

  await t('library reviews: a librarian deletes a review without a score move, and an item for good with its reviews in one write', async () => {
    await can(post(reader, 'p70', 'bk3', 4));
    await can(write(lib, [['delete', 'bookReviews/' + rid('p70', 'bk3')]]));                                        // the item is still there
    await same('bk3', '4,1'); await can(fix(lib, 'bk3', 0, 0)); await can(post(reader, 'p70', 'bk3', 4));
    await can(write(lib, [['delete', 'books/bk3'], ['delete', 'bookReviews/' + rid('p70', 'bk3')]]));
  });

  await t('library reviews: two people rating one item at the same moment both land, and the score is right', async () => {
    await Promise.all([can(post(reader, 'p70', 'bk2', 4)), can(post(zoe, 'p84', 'bk2', 2))]);
    await same('bk2', '14,4');
  });

  await t('library reviews: who reads what – members ask for what isn’t hidden; the writer sees their own hidden one; librarians everything; attendees follow the names switch', async () => {
    await can(write(lib, [['update', 'bookReviews/' + rid('p70', 'bk2'), { hidden: true, hiddenBy: 'p77', hiddenAt: at() }], ['merge', 'libraryStats/ratings', move('bk2', -4, -1, rid('p70', 'bk2'))]]));
    await can(reviews(other, 'bk2').where('hidden', '==', false).get());
    await cannot(reviews(other, 'bk2').get());                                                                       // the query must say hidden == false
    await can(reader.doc('bookReviews/' + rid('p70', 'bk2')).get());                                               // my own hidden review
    await cannot(other.doc('bookReviews/' + rid('p70', 'bk2')).get()); await cannot(zoe.doc('bookReviews/' + rid('p70', 'bk2')).get());
    await can(other.doc('bookReviews/' + rid('p84', 'bk2')).get());
    await can(reviews(lib, 'bk2').get()); await can(lib.collection('bookReviews').get()); await can(lib.collection('bookReviews').where('hidden', '==', true).get());
    await can(pastorPeople.collection('bookReviews').where('personId', '==', 'p75').get());                         // tidying after someone leaves
    await cannot(pastor.collection('bookReviews').where('personId', '==', 'p75').get());
    await can(reader.collection('bookReviews').where('personId', '==', 'p70').get());                               // my own
    await can(reviews(att, 'bk2').where('hidden', '==', false).get());                                             // names on (the usual)
    await can(post(att, 'p74', 'bk1', 5));                                                                          // attendees may post
    await seed({ 'settings/church': Object.assign({}, church, { attendeeCan: ['write'] }) });
    await cannot(reviews(att, 'bk2').where('hidden', '==', false).get()); await cannot(att.doc('bookReviews/' + rid('p84', 'bk2')).get());
    await can(att.doc('bookReviews/' + rid('p74', 'bk1')).get());                                                  // their own
    await can(reviews(other, 'bk2').where('hidden', '==', false).get());                                           // Church Partners still do
    await seed({ 'settings/church': church });
    await cannot(stranger.doc('bookReviews/' + rid('p84', 'bk2')).get()); await cannot(reviews(stranger, 'bk2').where('hidden', '==', false).get());
    if (x.nobody) await cannot(x.nobody.doc('bookReviews/' + rid('p84', 'bk2')).get());
  });

  await t('library scores: everyone signed in reads them; only librarians write the times borrowed; one item’s stars may be set on their own; nobody deletes either', async () => {
    const lent = { n: { bk1: inc(1) }, updatedAt: '2026-12-09 10:00' };
    await cannot(write(reader, [['merge', 'libraryStats/borrows', lent]])); await cannot(write(pastor, [['merge', 'libraryStats/borrows', lent]]));
    await can(write(lib, [['merge', 'libraryStats/borrows', lent]])); await can(write(lib, [['merge', 'libraryStats/borrows', { n: { bk2: 3 }, since: '2026-03-02', updatedAt: '2026-12-09 10:01' }]]));
    await cannot(write(lib, [['merge', 'libraryStats/borrows', { n: { bk2: 4 }, junk: 1 }]]));
    await can(write(lib, [['merge', 'libraryStats/ratings', move('bk1', 1, 1, rid('p70', 'bk1'))]]));
    await can(write(admin, [['merge', 'libraryStats/ratings', { b: { bk1: { s: 50, c: 10 } }, last: rid('p70', 'bk1'), at: at() }]]));
    await same('bk1', '50,10'); await can(fix(lib, 'bk1', 5, 1));
    for (const db of [reader, att, lib, pastor]) { await can(db.doc('libraryStats/ratings').get()); await can(db.doc('libraryStats/borrows').get()); }
    await can(reader.collection('libraryStats').get());
    await cannot(stranger.doc('libraryStats/ratings').get());
    await cannot(write(admin, [['delete', 'libraryStats/ratings']])); await cannot(write(lib, [['delete', 'libraryStats/borrows']]));
    const b = await peek('libraryStats/borrows');
    if (((b || {}).n || {}).bk1 !== 1 || b.n.bk2 !== 3) throw new Error('the times borrowed are ' + JSON.stringify((b || {}).n));
  });

  await t('library reviews: the most look-ups – four attendees on one sign-in – stay inside the database’s limits', async () => {
    await can(post(four, 'p83', 'bk2', 5));
    await can(reviews(four, 'bk2').where('hidden', '==', false).get());
    await can(write(four, [['set', 'bookReviews/' + rid('p83', 'bk2'), R('p83', 'bk2', 3)], ['merge', 'libraryStats/ratings', move('bk2', -2, 0, rid('p83', 'bk2'))]]));
    await can(write(four, [['delete', 'bookReviews/' + rid('p83', 'bk2')], ['merge', 'libraryStats/ratings', move('bk2', -3, -1, rid('p83', 'bk2'))]]));
    await same('bk2', '10,3');
  });

  await t('library reviews: while a librarian has hidden a review its writer may change it but not delete it (nor delete and post again) – librarians, a deletion request, and showing it again still can', async () => {
    const hide = (bid, pid, s) => write(lib, [['update', 'bookReviews/' + rid(pid, bid), { hidden: true, hiddenBy: 'p77', hiddenAt: at() }], ['merge', 'libraryStats/ratings', move(bid, -s, -1, rid(pid, bid))]]);
    const del1 = (db, pid, bid) => write(db, [['delete', 'bookReviews/' + rid(pid, bid)]]);   // a hidden review doesn't count: nothing to move
    await same('bk1', '5,1');
    // The writer: no delete, no delete-and-post-again; an edit is fine and it stays hidden
    await can(post(reader, 'p70', 'bk1', 4)); await can(hide('bk1', 'p70', 4));
    await cannot(del1(reader, 'p70', 'bk1'));
    await cannot(write(reader, [['delete', 'bookReviews/' + rid('p70', 'bk1')], ['merge', 'libraryStats/ratings', move('bk1', -4, -1, rid('p70', 'bk1'))]]));
    await cannot(write(reader, [['delete', 'bookReviews/' + rid('p70', 'bk1')], ['set', 'bookReviews/' + rid('p70', 'bk1'), R('p70', 'bk1', 5)], ['merge', 'libraryStats/ratings', move('bk1', 5, 1, rid('p70', 'bk1'))]]));
    const kept = await peek('bookReviews/' + rid('p70', 'bk1'));
    await can(write(reader, [['set', 'bookReviews/' + rid('p70', 'bk1'), Object.assign({}, kept, { stars: 2, text: 'Thought again', at: at() })]]));
    const now = await peek('bookReviews/' + rid('p70', 'bk1'));
    if (!now || now.hidden !== true || now.stars !== 2) throw new Error('the edited review should stay hidden');
    await same('bk1', '5,1');
    await can(del1(lib, 'p70', 'bk1'));                                                                              // a librarian can
    // Whoever may edit people, once the writer has left (their request to be deleted)
    await can(post(other, 'p71', 'bk1', 3)); await can(hide('bk1', 'p71', 3));
    await cannot(del1(other, 'p71', 'bk1')); await cannot(del1(pastorPeople, 'p71', 'bk1'));
    await seed({ 'people/p71': person('p71', 'Former member', { active: false }) });
    await can(del1(pastorPeople, 'p71', 'bk1'));
    await seed({ 'people/p71': person('p71') });
    // A writer who is a librarian deletes their own hidden review
    await can(post(lib, 'p77', 'bk1', 4)); await can(hide('bk1', 'p77', 4)); await can(del1(lib, 'p77', 'bk1'));
    // Shown again: the writer can delete it, with its stars
    await can(post(zoe, 'p84', 'bk1', 2)); await can(hide('bk1', 'p84', 2));
    await cannot(del1(zoe, 'p84', 'bk1'));
    await can(write(lib, [['update', 'bookReviews/' + rid('p84', 'bk1'), { hidden: false, hiddenBy: del(), hiddenAt: del(), hiddenWhy: del() }], ['merge', 'libraryStats/ratings', move('bk1', 2, 1, rid('p84', 'bk1'))]]));
    await can(write(zoe, [['delete', 'bookReviews/' + rid('p84', 'bk1')], ['merge', 'libraryStats/ratings', move('bk1', -2, -1, rid('p84', 'bk1'))]]));
    await same('bk1', '5,1');
    // The item is gone for good: its writer may delete their hidden review
    await seed({ 'books/bk4': { title: 'Life Together', copies: 1, out: 0 } });
    await can(post(reader, 'p70', 'bk4', 3)); await can(hide('bk4', 'p70', 3));
    await cannot(del1(reader, 'p70', 'bk4'));
    await can(write(lib, [['delete', 'books/bk4']]));
    await can(del1(reader, 'p70', 'bk4'));
  });

  /* ---------- the stars since library-stars-simpler: the smaller promise (okStars in firestore.rules) ----------
   * The database no longer proves the sum. One write changes one item's score, the item named by `last`, to exactly two whole numbers, with
   * the server's time and nothing else in the record. Who may post, change, hide, show, delete and read a review is as it was. */
  const stars0 = () => ({ b: { bk1: { s: 5, c: 1 }, bk2: { s: 14, c: 4 } }, last: 'p70~bk1', at: at() });
  await t('library scores: refused – two items at once, a third name in a score, not whole numbers, one missing, a fourth name in the record, `last` that names no item or another, a time not the server’s, deleting it, not signed in', async () => {
    await seed({ 'libraryStats/ratings': stars0() });
    const set = (b, last, more) => ['merge', 'libraryStats/ratings', Object.assign({ b, last, at: at() }, more)];
    const whole = (db, x, more) => write(db, [['paths', 'libraryStats/ratings', [fp('b', 'bk1'), x, 'last', 'fix~bk1', 'at', at()].concat(more || [])]]);   // the item's score replaced, as a repair does
    await cannot(write(reader, [set({ bk1: { s: 4, c: 1 }, bk2: { s: 4, c: 1 } }, 'fix~bk1')]));                       // two items' scores
    await cannot(write(lib, [set({ bk1: { s: 4, c: 1 }, bk2: { s: 4, c: 1 } }, 'fix~bk1')]));                          // …a librarian neither
    await cannot(write(reader, [['set', 'libraryStats/ratings', { b: { bk1: { s: 4, c: 1 } }, last: 'fix~bk1', at: at() }]]));   // every other item wiped
    await cannot(whole(reader, { s: 4, c: 1, note: 'x' })); await cannot(write(reader, [set({ bk1: { note: 1 } }, 'fix~bk1')]));   // a third name
    for (const x of [{ s: 4.5, c: 1 }, { s: 4, c: 1.5 }, { s: '4', c: 1 }, { s: 4, c: '1' }, { s: null, c: 1 }, { s: { a: 1 }, c: 1 }, { s: [4], c: 1 }, { s: 4, c: true }]) await cannot(whole(reader, x));   // not whole numbers
    for (const x of [{ s: 4 }, { c: 1 }, {}, { s: 4, d: 1 }, 'ab', [4, 1], 41, null]) await cannot(whole(reader, x));   // one missing, or not a score at all
    await cannot(write(reader, [['paths', 'libraryStats/ratings', [fp('b', 'bk1'), del(), 'last', 'fix~bk1', 'at', at()]]]));   // the item taken out
    await cannot(whole(reader, { s: 4, c: 1 }, ['note', 'x'])); await cannot(write(lib, [set({ bk1: { s: 4, c: 1 } }, 'fix~bk1', { by: 'p77' })]));   // a fourth name in the record
    for (const last of ['fix', 'bk1', '', 'fix~', 'fix~bk2', 'p70~bk2', 'bk1~fix', 7, null]) await cannot(write(reader, [set({ bk1: { s: 4, c: 1 } }, last)]));   // no "~", or another item
    for (const when of ['2026-12-24 10:00', new Date(Date.now() - 3600000), null]) await cannot(write(reader, [['paths', 'libraryStats/ratings', [fp('b', 'bk1'), { s: 4, c: 1 }, 'last', 'fix~bk1', 'at', when]]]));   // not the server's time
    await cannot(write(reader, [['paths', 'libraryStats/ratings', ['b', 'x', 'last', 'fix~bk1', 'at', at()]]]));        // the whole map something else
    for (const db of [reader, lib, admin]) await cannot(write(db, [['delete', 'libraryStats/ratings']]));
    for (const db of [stranger].concat(x.nobody ? [x.nobody] : [])) await cannot(whole(db, { s: 4, c: 1 }));             // no place at this church; not signed in
    await cannot(write(reader, [['set', 'libraryStats/scores', { b: { bk1: { s: 4, c: 1 } }, last: 'fix~bk1', at: at() }]]));   // a record of another name
    await same('bk1', '5,1'); await same('bk2', '14,4');
  });

  await t('library scores: accepted – what the app sends today (added to, `last` the review’s id), a member’s and an attendee’s repair, and the first score when the record isn’t there', async () => {
    await seed({ 'libraryStats/ratings': stars0() });
    await can(write(zoe, [['set', 'bookReviews/' + rid('p84', 'bk1'), R('p84', 'bk1', 3)], ['merge', 'libraryStats/ratings', move('bk1', 3, 1, rid('p84', 'bk1'))]]));   // every copy of the app
    await same('bk1', '8,2'); await same('bk2', '14,4');
    await can(write(zoe, [['delete', 'bookReviews/' + rid('p84', 'bk1')], ['merge', 'libraryStats/ratings', move('bk1', -3, -1, rid('p84', 'bk1'))]]));
    await can(fix(reader, 'bk1', 9, 2)); await same('bk1', '9,2');
    await cannot(write(reader, [['paths', 'libraryStats/ratings', [fp('b', 'bk1'), { s: 4, c: 1 }, 'last', 'fix~bk1']]]));   // the time left as it was: not this write's
    await can(fix(att, 'bk1', 0, 0)); await same('bk1', '0,0'); await same('bk2', '14,4');
    await can(fix(lib, 'bkNew', 4, 1)); await same('bkNew', '4,1');                                                  // an item with no score yet
    // `last` is at most 100 characters (the app's own are about 35), and so is the item's name, which is part of it
    const named = (who, bid) => write(reader, [['paths', 'libraryStats/ratings', [fp('b', bid), { s: 4, c: 1 }, 'last', who + '~' + bid, 'at', at()]]]);
    await cannot(named('p70', 'k'.repeat(97))); await cannot(named('p'.repeat(97), 'bk1')); await can(named('p'.repeat(96), 'bk1'));   // 101, 101 and 100
    await cannot(named('p70', 'k'.repeat(1000))); await same('bk1', '4,1'); await can(fix(reader, 'bkNew', 4, 1));   // …and an ordinary save goes on
    const got = await peek('libraryStats/ratings');
    if (got.last !== 'fix~bkNew' || Object.keys(got).sort().join() !== 'at,b,last') throw new Error('the record holds ' + JSON.stringify(got));
  });

  await t('library reviews: with no score in the write, still refused – showing, deleting or re-posting one’s own hidden review; another’s name, for someone else, for a child, by someone who has left; hiding by anyone but a librarian', async () => {
    const mine = 'bookReviews/' + rid('p70', 'bk1');
    await seed({ [mine]: R('p70', 'bk1', 4, { hidden: true, hiddenBy: 'p77', hiddenAt: at() }), ['bookReviews/' + rid('p84', 'bk2')]: R('p84', 'bk2', 4) });
    const show = { hidden: false, hiddenBy: del(), hiddenAt: del() };
    await cannot(write(reader, [['update', mine, show]])); await cannot(write(reader, [['set', mine, R('p70', 'bk1', 4)]]));   // shown by its writer
    await cannot(write(other, [['update', mine, show]])); await cannot(write(pastor, [['update', mine, show]]));
    await cannot(write(reader, [['delete', mine]]));                                                                  // deleted while hidden
    await cannot(write(reader, [['delete', mine], ['set', mine, R('p70', 'bk1', 5)]]));                               // deleted and posted again
    const post1 = (db, pid, more) => write(db, [['set', 'bookReviews/' + rid(pid, 'bk1'), R(pid, 'bk1', 4, more)]]);
    await cannot(post1(other, 'p71', { name: 'Ann Reader' })); await cannot(post1(other, 'p71', { name: '' }));         // another name, or none
    await cannot(post1(other, 'p84')); await cannot(post1(lib, 'p84')); await cannot(post1(admin, 'p84'));              // for someone else
    await cannot(post1(kid, 'p72')); await cannot(post1(left, 'p73')); await cannot(post1(stranger, 'p71'));            // a child; someone who has left; no place here
    const theirs = 'bookReviews/' + rid('p84', 'bk2'), hide = by => ({ hidden: true, hiddenBy: by, hiddenAt: at() });
    await cannot(write(zoe, [['update', theirs, hide('p84')]])); await cannot(write(other, [['update', theirs, hide('p71')]])); await cannot(write(pastorPeople, [['update', theirs, hide('p79')]]));
    for (const db of [other, pastor, pastorPeople, stranger]) await cannot(write(db, [['delete', theirs]]));            // the writer is on the active list
    for (const db of [other, lib, admin, pastorPeople]) await cannot(write(db, [['update', theirs, { stars: 1 }]]));    // nobody changes another's stars or words
    await can(write(lib, [['update', mine, show]])); await can(write(reader, [['delete', mine]]));                    // shown by a librarian: then its writer may
    await seed({ 'libraryStats/ratings': stars0() });
  });

  /* ---------- a sign-in shared by four: is this one of us? (step shared-sign-in-steps) ----------
   * Firestore stops a check at 1,000 steps, counted for each record of a write. "Is this one of us?" (isMe, meIn in firestore.rules) used to
   * open the access entry up to eight times for the fourth person on a sign-in, who then ran out of steps hiding a review. Each check
   * below stands on its own (it seeds the review and the score it starts from), so a list of what fails is the list of what is refused. */
  const OURS = ['p80', 'p81', 'p82', 'p83'], ORD = ['first', 'second', 'third', 'fourth'];   // four7@example.com
  await seed({ 'books/bk5': { title: 'The Pilgrim’s Progress', copies: 1, out: 0 }, 'books/bk9': { title: 'Not reviewed yet', copies: 1, out: 0 } });
  // A review of bk5 by pid as it stands before the check, with the score that goes with it (4 stars, and another person's 3)
  const stand = async (pid, name, hiddenBy) => {
    const r = Object.assign({}, await peek('libraryStats/ratings'));
    r.b = Object.assign({}, r.b, { bk5: hiddenBy ? { s: 3, c: 1 } : { s: 7, c: 2 } });
    await seed({ 'libraryStats/ratings': r, ['bookReviews/' + rid(pid, 'bk5')]: Object.assign({ bookId: 'bk5', personId: pid, name, stars: 4, text: 'A good read', agreed: true, notice: 1, at: '2026-12-20', hidden: !!hiddenBy },
      hiddenBy ? { hiddenBy, hiddenAt: '2026-12-21', hiddenWhy: 'Off the subject' } : {}) });
  };
  const path5 = 'bookReviews/' + rid('p70', 'bk5');
  const hide5 = (db, by, more) => write(db, [['update', path5, Object.assign({ hidden: true, hiddenBy: by, hiddenAt: at() }, more)], ['merge', 'libraryStats/ratings', move('bk5', -4, -1, rid('p70', 'bk5'))]]);
  for (const [i, pid] of OURS.entries()) {
    const who = 'library, a librarian who is the ' + ORD[i] + ' of four on one sign-in: ';
    await seed({ 'settings/church': Object.assign({}, church, { librarianIds: [pid] }) });
    await t(who + 'hides someone else’s review', async () => {
      await stand('p70', NAMES.p70);
      await can(hide5(four, pid));
      await same('bk5', '3,1');
    });
    await t(who + 'shows it again', async () => {
      await stand('p70', NAMES.p70, pid);
      await can(write(four, [['update', path5, { hidden: false, hiddenBy: del(), hiddenAt: del(), hiddenWhy: del() }], ['merge', 'libraryStats/ratings', move('bk5', 4, 1, rid('p70', 'bk5'))]]));
      await same('bk5', '7,2');
    });
    await t(who + 'hides it with a reason', async () => {
      await stand('p70', NAMES.p70);
      await can(hide5(four, pid, { hiddenWhy: 'Off the subject' }));
      await same('bk5', '3,1');
    });
    await t(who + 'deletes it, shown or hidden', async () => {
      await stand('p70', NAMES.p70);
      await can(write(four, [['delete', path5], ['merge', 'libraryStats/ratings', move('bk5', -4, -1, rid('p70', 'bk5'))]]));
      await same('bk5', '3,1');
      await stand('p70', NAMES.p70, pid);
      await can(write(four, [['delete', path5]]));                                                                 // hidden: nothing to move
      await same('bk5', '3,1');
    });
    await t(who + 'can’t hide in the name of someone who is not on the sign-in, nor in nobody’s name', async () => {
      await stand('p70', NAMES.p70);
      await cannot(hide5(four, 'p77')); await cannot(hide5(four, 'p70')); await cannot(hide5(four, ''));
      await same('bk5', '7,2');
    });
  }
  await seed({ 'settings/church': church, [path5]: null });

  for (const [i, pid] of OURS.entries()) await t('library reviews: the ' + ORD[i] + ' of four attendees on one sign-in looks for their own review before it exists', async () => {
    await can(four.doc('bookReviews/' + rid(pid, 'bk9')).get());
  });
  await t('library reviews: four on one sign-in can’t look for someone else’s review, nor for one with no writer', async () => {
    await cannot(four.doc('bookReviews/' + rid('p70', 'bk9')).get()); await cannot(four.doc('bookReviews/' + rid('', 'bk9')).get());
  });

  await t('library checks: a sign-in of four reads the note when any one of the four is a librarian, not when only a stranger is', async () => {
    for (const pid of OURS) {
      await seed({ 'settings/church': Object.assign({}, church, { librarianIds: [pid] }) });
      await can(four.doc('libraryChecks/summary').get());
    }
    await seed({ 'settings/church': Object.assign({}, church, { librarianIds: ['p77'] }) });
    await cannot(four.doc('libraryChecks/summary').get());
    await seed({ 'settings/church': church });
  });

  await t('library: a sign-in with no person of its own is nobody – not the empty name in the librarians’ list, nor the writer of a review with no writer', async () => {
    const nameless = user('nameless7@example.com');
    await seed({ 'roles/nameless7@example.com': { role: 'member', personId: '' }, 'settings/church': Object.assign({}, church, { librarianIds: [''] }) });
    await cannot(nameless.doc('libraryChecks/summary').get());
    await cannot(nameless.doc('bookReviews/' + rid('', 'bk9')).get());
    await seed({ 'settings/church': church, 'roles/nameless7@example.com': null });
  });

  // The same "is one of us in this list?" answers whole questions too (where … array-contains): the database must be able to tell from the
  // question alone that every answer is ours, whichever of the four it is asked for. These are the twelve lists the app asks for that way
  // (js/store.js, plan() and the wants after it), then three of a person's own records (where … ==). None of the four is a librarian here.
  const asks = async (coll, box, op, rec) => {
    const docs = Object.fromEntries(OURS.map((pid, i) => [coll + '/us' + i, rec(op === '==' ? pid : [pid, 'p70'])]));
    docs[coll + '/usX'] = rec(op === '==' ? 'p70' : ['p70', 'p71']);   // someone else's: none of the four is in it
    await seed(Object.assign({ 'settings/church': church }, docs));
    for (const [i, pid] of OURS.entries()) {
      let got = null;
      await can(four.collection(coll).where(box, op, pid).get().then(s => { got = s.docs.map(d => d.id); }));
      if (got && !got.includes('us' + i)) throw new Error(coll + ': the ' + ORD[i] + ' of four did not get their own record');
    }
    await cannot(four.collection(coll).where(box, op, 'p70').get()); await cannot(four.collection(coll).get());
    await seed(Object.fromEntries(Object.keys(docs).map(p => [p, null])));
  };
  const LISTS = [
    ['customGroups', 'memberIds', l => ({ name: 'A', description: '', memberIds: l, visibility: 'members', createdAt: 'x', updatedAt: 'x' })],
    ['groups', 'memberIds', l => ({ memberIds: l, kind: 'together' })],
    ['careGroups', 'memberIds', l => ({ name: 'A', memberIds: l, leaderIds: ['p71'] })],
    ['msgGroups', 'memberIds', l => ({ name: 'A', memberIds: l, leaderIds: ['p71'] })],
    ['leaderBodies', 'memberIds', l => ({ name: 'A', open: false, memberIds: l, names: {}, seats: {}, past: [] })],
    ['messages', 'to', l => ({ kind: 'direct', to: l, fromId: 'p71', fromName: 'Ben Other', body: 'Hello', readBy: [] })],
    ['declineNotes', 'to', l => ({ fromId: 'p71', to: l, text: 'Away that week', createdAt: 'x' })],
    ['studies', 'to', l => ({ groupId: 'lgX', groupName: 'A', date: '2026-12-23', open: false, to: l, fromId: 'p71', fromName: 'Ben Other' })],
    ['serveSwaps', 'toIds', l => ({ fromId: 'p71', fromName: 'Ben Other', toId: '', toName: '', toIds: l, serviceId: 'svX', positionId: 'poX', status: 'asked', createdAt: 'x', updatedAt: 'x' })],
    ['awayAsks', 'people', l => ({ from: '2027-01-01', to: '2027-03-31', people: l, free: [], away: [], fromId: 'p71' })],
    ['crews', 'people', l => ({ people: l, list: [] })],
    ['eventSignups', 'people', l => ({ eventId: 'evX', by: 'p71', people: l, createdAt: 'x' })]
  ];
  for (const [coll, box, rec] of LISTS) await t('a shared sign-in: each of the four asks for the ' + coll + ' they are in (' + box + '); for someone else’s, or everything, refused', () => asks(coll, box, 'array-contains', rec));
  const OWN = [
    ['loans', 'personId', id => ({ bookId: 'bk5', personId: id, borrower: 'A', out: '2026-12-01', due: '2026-12-29', back: '' })],
    ['messages', 'fromId', id => ({ kind: 'direct', to: ['p71'], fromId: id, fromName: NAMES[id], body: 'Hello', readBy: [] })],
    // hidden: a review that is shown is read by everyone who may see names, one at a time
    ['bookReviews', 'personId', id => ({ bookId: 'bk5', personId: id, name: NAMES[id], stars: 4, text: 'A good read', agreed: true, notice: 1, at: '2026-12-20', hidden: true, hiddenBy: 'p77', hiddenAt: '2026-12-21', hiddenWhy: '' })]
  ];
  for (const [coll, box, rec] of OWN) await t('a shared sign-in: each of the four asks for their own ' + coll + ' (' + box + '); for someone else’s, or everything, refused', () => asks(coll, box, '==', rec));

  // A deletion request, or tidying after someone leaves: a Pastor with the "people" tick, sharing one sign-in with three others
  Object.assign(NAMES, { pf1: 'Paul Shared', pf2: 'Mia Shared', pf3: 'Ned Shared', pf4: 'Ola Shared', pw1: 'Una Gone' });
  const pastorFour = user('pastorfour7@example.com');
  await seed({ 'people/pf1': person('pf1', 'Staff'), 'people/pf2': person('pf2'), 'people/pf3': person('pf3'), 'people/pf4': person('pf4'), 'people/pw1': person('pw1', 'Former member', { active: false }),
    'roles/pastorfour7@example.com': { role: 'pastor', personId: 'pf1', also: ['pf2', 'pf3', 'pf4'], can: ['people'] } });
  await t('library reviews: a Pastor with the “people” tick on a sign-in shared by four deletes the review of someone who has left', async () => {
    await stand('pw1', NAMES.pw1);
    await can(write(pastorFour, [['delete', 'bookReviews/' + rid('pw1', 'bk5')], ['merge', 'libraryStats/ratings', move('bk5', -4, -1, rid('pw1', 'bk5'))]]));
    await same('bk5', '3,1');
  });
  await t('library reviews: the same Pastor takes the name off a review of someone who has left', async () => {
    await stand('pw1', NAMES.pw1);
    await can(write(pastorFour, [['update', 'bookReviews/' + rid('pw1', 'bk5'), { name: '', former: true }]]));
    await same('bk5', '7,2');
  });
  await seed({ ['bookReviews/' + rid('pw1', 'bk5')]: null });

  await t('library checks: the fourth of four on one sign-in, a librarian, saves the note with ten lines of each', async () => {
    const ten = what => Array.from({ length: 10 }, (_, i) => what + ' ' + (i + 1) + ': The Pilgrim’s Progress / Pilgrims Progress, The');
    await seed({ 'settings/church': Object.assign({}, church, { librarianIds: ['p83'] }) });
    await can(four.doc('libraryChecks/summary').set({ checkedAt: '2026-12-23 08:00', duplicateCount: 12, authorCount: 11, duplicates: ten('Duplicate'), authors: ten('Author'), updatedAt: '2026-12-23 08:00' }));
    await seed({ 'settings/church': church });
  });

  // What the note's two lists may hold, line by line: up to ten lines, each text of at most 400 characters (step library-checks-note-steps).
  // Saved by the fourth of four on one sign-in, a librarian: the most look-ups.
  const checkLines = (n, what) => Array.from({ length: n }, (_, i) => (what || 'Pair') + ' ' + (i + 1) + ': A Made-up Title / A Made up Title');
  const saveChecks = more => four.doc('libraryChecks/summary').set(Object.assign({ checkedAt: '2026-12-23 08:00', duplicateCount: 12, authorCount: 11,
    duplicates: checkLines(1), authors: checkLines(1), updatedAt: '2026-12-23 08:00' }, more));
  // The line as the last of a list that ends there, and in the same place of a full list of ten
  const inPlace = (place, line) => [place, 10].map(n => { const l = checkLines(n); l[place - 1] = line; return l; });
  const PLACES = [[1, 'first'], [5, 'fifth'], [10, 'tenth']], BOTH = ['duplicates', 'authors'];
  await seed({ 'settings/church': Object.assign({}, church, { librarianIds: ['p83'] }) });
  for (const [n, what] of [[0, 'no lines at all'], [1, 'one line of each'], [9, 'nine lines of each'], [10, 'ten lines of each']]) {
    await t('library checks: a note with ' + what + ' is saved', async () => { await can(saveChecks({ duplicates: checkLines(n, 'Duplicate'), authors: checkLines(n, 'Author') })); });
  }
  await t('library checks: a note with ten lines in one list and none in the other is saved', async () => {
    await can(saveChecks({ duplicates: checkLines(10), authors: [] })); await can(saveChecks({ duplicates: [], authors: checkLines(10) }));
  });
  for (const box of BOTH) for (const [place, word] of PLACES) await t('library checks: ' + box + ', the ' + word + ' line: 400 characters are saved, 401 are refused', async () => {
    for (const l of inPlace(place, 'x'.repeat(400))) await can(saveChecks({ [box]: l }));
    for (const l of inPlace(place, 'x'.repeat(401))) await cannot(saveChecks({ [box]: l }));
  });
  for (const box of BOTH) for (const [what, line] of [['a number', 5], ['true', true], ['null', null], ['a map', { titles: 'A - B' }]]) {
    await t('library checks: ' + box + ' with ' + what + ' for a line (the first, the fifth, the tenth) is refused', async () => {
      for (const [place] of PLACES) for (const l of inPlace(place, line)) await cannot(saveChecks({ [box]: l }));
    });
  }
  // A list inside a list never reaches the real rules: Firestore's own library refuses it first (invalid-argument). The copy refuses it itself.
  for (const box of BOTH) await t('library checks: ' + box + ' with a list for a line (the first, the fifth, the tenth) is refused', async () => {
    for (const [place] of PLACES) for (const l of inPlace(place, ['A - B'])) {
      let said = 'saved';
      try { await saveChecks({ [box]: l }); } catch (e) { said = e.code; }
      if (said !== 'invalid-argument' && said !== 'permission-denied') throw new Error('a list as line ' + place + ' of ' + l.length + ': ' + said);
    }
  });
  for (const box of BOTH) await t('library checks: ' + box + ' that is not a list (a text, a number, null, a map), or has eleven lines, is refused', async () => {
    for (const v of ['A - B', 5, null, { 0: 'A - B' }]) await cannot(saveChecks({ [box]: v }));
    await cannot(saveChecks({ [box]: checkLines(11) }));
  });
  await seed({ 'settings/church': church, 'libraryChecks/summary': null });

  /* ---------- the catalogue on a few pages and what is on loan (docs/architecture/handover/library-reads-design.md, sections 5 and 12) ---------- */
  await seed({
    'settings/church': church,
    'books/bkA': { title: 'The Pursuit of God', copies: 3, out: 0 }, 'books/bkB': { title: 'Celebration of Discipline', copies: 1, out: 0 },
    'books/bk.dot': { title: 'A title with a dot in its id', copies: 1, out: 0 },
    'libraryStats/out': { o: {}, last: '', at: '2026-12-09 08:00', checked: '2026-12-09 08:00', full: '2026-12-09 08:00' }
  });
  const page = (more, b) => Object.assign({ v: 1, b: b || { bkA: { title: 'The Pursuit of God', copies: 3, kind: 'Book' } }, _at: at() }, more);
  const ask = (pid, bid, lid, n) => [['set', 'loans/' + lid, { bookId: bid, title: 'A book', personId: pid, name: NAMES[pid], mobile: '082 000 0000', visitor: false, out: '2026-12-09', due: '2026-12-30', back: '', note: '', status: 'pending', requestedAt: '2026-12-09T10:00:00Z' }],
    ['update', 'books/' + bid, { out: n, lastClaimId: lid }]];
  const mirror = (bid, n, more) => ['paths', 'libraryStats/out', [fp('o', bid), n, 'last', bid, 'at', at()].concat(more || [])];
  const outOf = async bid => (((await peek('libraryStats/out')) || {}).o || {})[bid];

  await t('library pages: everyone signed in reads them (a member, an attendee, a librarian); someone with no access entry, or not signed in, cannot', async () => {
    await can(write(lib, [['set', 'libraryCatalogue/p0001', page()]]));
    for (const db of [reader, att, lib, four]) { await can(db.doc('libraryCatalogue/p0001').get()); await can(db.collection('libraryCatalogue').get()); }
    await cannot(stranger.doc('libraryCatalogue/p0001').get()); await cannot(stranger.collection('libraryCatalogue').get());
    if (x.nobody) await cannot(x.nobody.doc('libraryCatalogue/p0001').get());
  });

  await t('library pages: only librarians write them, always with the server’s time; never an extra box, a bad id or more than 250 entries; nobody deletes one', async () => {
    await cannot(write(reader, [['set', 'libraryCatalogue/p0002', page()]])); await cannot(write(att, [['set', 'libraryCatalogue/p0002', page()]]));
    await cannot(write(pastor, [['set', 'libraryCatalogue/p0002', page()]]));                                   // a Pastor who is not a librarian
    await cannot(write(reader, [['paths', 'libraryCatalogue/p0001', [fp('b', 'bkA', 'title'), 'Mine now', '_at', at()]]]));
    await cannot(write(lib, [['set', 'libraryCatalogue/p0002', { v: 1, b: {} }]]));                             // no _at
    await cannot(write(lib, [['set', 'libraryCatalogue/p0002', page({ _at: '2026-12-09 10:00' })]]));          // not the server's time
    await cannot(write(lib, [['set', 'libraryCatalogue/p0002', page({ junk: 1 })]]));                         // an extra box
    await cannot(write(lib, [['set', 'libraryCatalogue/p0002', page({ v: 2 })]]));
    await cannot(write(lib, [['set', 'libraryCatalogue/p0002', page({ off: 'yes' })]]));
    for (const bad of ['page2', 'p02', 'p00021', 'P0002']) await cannot(write(lib, [['set', 'libraryCatalogue/' + bad, page()]]));
    const many = {}; for (let i = 0; i < 251; i++) many['b' + i] = { title: 'x' };
    await cannot(write(lib, [['set', 'libraryCatalogue/p0002', page({}, many)]]));                            // more than 250 entries
    delete many.b250; await can(write(lib, [['set', 'libraryCatalogue/p0002', page({}, many)]]));             // 250 is the most
    await can(write(admin, [['set', 'libraryCatalogue/p0003', page({ off: true }, {})]]));                    // an Administrator is a librarian; switched off
    // One box of one entry, by field path: a book id with a dot in it is one key, not a path
    await can(write(lib, [['paths', 'libraryCatalogue/p0001', [fp('b', 'bk.dot'), { title: 'A title with a dot in its id' }, '_at', at()]]]));
    await can(write(lib, [['paths', 'libraryCatalogue/p0001', [fp('b', 'bk.dot', 'title'), 'Changed', fp('b', 'bkA', 'author'), 'A. W. Tozer', '_at', at()]]]));
    const p1 = await peek('libraryCatalogue/p0001');
    if (!p1 || p1.b['bk.dot'].title !== 'Changed' || p1.b.bkA.author !== 'A. W. Tozer' || p1.b.bk) throw new Error('a field path with a dotted id should change that entry alone: ' + JSON.stringify(p1 && p1.b));
    await cannot(write(lib, [['paths', 'libraryCatalogue/p0001', [fp('b', 'bkA', 'title'), 'No time']]]));      // an edit without _at
    for (const db of [reader, lib, admin]) await cannot(write(db, [['delete', 'libraryCatalogue/p0003']]));
    await can(write(lib, [['set', 'libraryCatalogue/p0002', page({}, {})]]));                                   // emptied, never deleted
  });

  await t('library on loan: a member’s request writes the loan, the book and the mirror together, to the true number', async () => {
    await can(write(reader, ask('p70', 'bkA', 'lnA1', 1).concat([mirror('bkA', 1)])));
    if (await outOf('bkA') !== 1) throw new Error('the mirror should say 1 copy of bkA is out');
  });

  await t('library on loan: the mirror alone, the wrong number, a lower one, two items, an item with no request, checked/full, or not the server’s time: refused', async () => {
    await cannot(write(reader, [mirror('bkA', 2)]));                                                            // alone
    await cannot(write(reader, [mirror('bkB', 1)]));
    await cannot(write(reader, ask('p70', 'bkA', 'lnA2', 2).concat([mirror('bkA', 3)])));                      // not what the book says
    await cannot(write(reader, ask('p70', 'bkA', 'lnA2', 2).concat([mirror('bkA', 1)])));                      // lower than the book
    await cannot(write(reader, ask('p70', 'bkA', 'lnA2', 2).concat([['paths', 'libraryStats/out', [fp('o', 'bkA'), 2, fp('o', 'bkB'), 1, 'last', 'bkA', 'at', at()]]])));   // a second item touched
    await cannot(write(reader, ask('p70', 'bkA', 'lnA2', 2).concat([mirror('bkB', 1)])));                      // an item with no request in this write
    await cannot(write(reader, ask('p70', 'bkA', 'lnA2', 2).concat([mirror('bkA', 2, ['checked', '2026-12-09 11:00'])])));
    await cannot(write(reader, ask('p70', 'bkA', 'lnA2', 2).concat([mirror('bkA', 2, ['full', '2026-12-09 11:00'])])));
    await cannot(write(reader, ask('p70', 'bkA', 'lnA2', 2).concat([['paths', 'libraryStats/out', [fp('o', 'bkA'), 2, 'last', 'bkA', 'at', '2026-12-09 11:00']]])));
    await cannot(write(reader, ask('p70', 'bkA', 'lnA2', 2).concat([['paths', 'libraryStats/out', [fp('o', 'bkA'), 2, 'last', 'bkA', 'at', at(), 'extra', 1]]])));
    await cannot(write(other, ask('p70', 'bkA', 'lnA2', 2).concat([mirror('bkA', 2)])));                       // a request in someone else's name
    if (await outOf('bkA') !== 1 || await outOf('bkB') !== undefined) throw new Error('nothing should have moved');
    await can(write(reader, ask('p70', 'bkA', 'lnA2', 2).concat([mirror('bkA', 2)])));
  });

  await t('library on loan: only a librarian creates it or changes it freely (with a lend and a return); nobody deletes it', async () => {
    const now = await peek('libraryStats/out');
    await cannot(write(reader, [['set', 'libraryStats/out', Object.assign({}, now, { at: at() })]]));                  // a member's whole-record write
    await cannot(write(pastor, [['paths', 'libraryStats/out', [fp('o', 'bkA'), 0, 'last', 'bkA', 'at', at()]]]));
    // A librarian lends a copy: the loan, the book's number and the mirror in one write
    await can(write(lib, [['set', 'loans/lnL1', { bookId: 'bkA', title: 'The Pursuit of God', personId: 'p71', name: 'Ben Other', mobile: '082 000 0001', visitor: false, out: '2026-12-09', due: '2026-12-30', back: '' }],
      ['update', 'books/bkA', { out: 3 }], mirror('bkA', 3)]));
    // …and takes it back
    await can(write(lib, [['update', 'loans/lnL1', { back: '2026-12-10', mobile: '' }], ['update', 'books/bkA', { out: 2 }], mirror('bkA', 2)]));
    await can(write(lib, [['paths', 'libraryStats/out', ['checked', '2026-12-10 09:00', 'full', '2026-12-10 09:00', 'at', at()]]]));   // the catalogue check
    await cannot(write(lib, [['paths', 'libraryStats/out', ['checked', '2026-12-10 09:00']]]));                    // without the server's time
    await cannot(write(lib, [['paths', 'libraryStats/out', ['at', at(), 'junk', 1]]]));
    for (const db of [reader, lib, admin]) await cannot(write(db, [['delete', 'libraryStats/out']]));
    if (await outOf('bkA') !== 2) throw new Error('the mirror should say 2 copies of bkA are out');
  });

  await t('library on loan: a member can’t create the mirror (only with an existing one) – a librarian can', async () => {
    await seed({ 'libraryStats/out': null });
    await cannot(write(reader, ask('p70', 'bkB', 'lnB1', 1).concat([['set', 'libraryStats/out', { o: { bkB: 1 }, last: 'bkB', at: at() }]])));
    await can(write(lib, [['set', 'libraryStats/out', { o: { bkA: 2 }, last: '', at: at(), checked: '', full: '' }]]));
  });

  await t('library, older copies of the app: a member’s request without the mirror, and a librarian’s whole-record save, are still accepted', async () => {
    await can(write(reader, ask('p70', 'bkB', 'lnB1', 1)));
    const bk = await peek('books/bkB');
    await can(write(lib, [['set', 'books/bkB', Object.assign({}, bk, { title: 'Celebration of Discipline (older app)' })]]));
    if ((await peek('books/bkB')).out !== 1) throw new Error('the whole-record save should still carry the number on loan');
  });

  await t('library on loan: four people on one sign-in making a request with the mirror stay inside the database’s limits', async () => {
    await can(write(four, ask('p83', 'bkA', 'lnF1', 3).concat([mirror('bkA', 3)])));
    if (await outOf('bkA') !== 3) throw new Error('the mirror should say 3 copies of bkA are out');
  });

  // One request raises the number on loan once (the Architect's final read of pull request 505): a request that is already
  // in the database can't raise it again – not by naming it a second time, nor by pointing the book back to an older one.
  await t('library on loan: one request raises the number once – the same request again, or an older one of one’s own pointed to again, is refused (with and without the mirror); honest requests still land', async () => {
    await seed({ 'books/bkC': { title: 'Morning and Evening', copies: 8, out: 0 } });
    const book = async () => { const b = await peek('books/bkC'); return b.out + ',' + b.lastClaimId; };
    const want = async (b, m, what) => { const got = await book(), o = await outOf('bkC'); if (got !== b || o !== m) throw new Error('bkC is ' + got + ' with the mirror at ' + o + ', not ' + b + ' / ' + m + ' (' + what + ')'); };
    const raise = (lid, n) => ['update', 'books/bkC', { out: n, lastClaimId: lid }];
    // An honest request as an older copy of the app sends it (the loan and the book, no mirror)
    await can(write(reader, ask('p70', 'bkC', 'lnC1', 1)));
    await want('1,lnC1', undefined, 'the first request');
    // The same request again: the book alone with the same lastClaimId, and with the mirror
    await cannot(write(reader, [raise('lnC1', 2)]));
    await cannot(write(reader, [raise('lnC1', 2), mirror('bkC', 2)]));
    await want('1,lnC1', undefined, 'the same request again');
    // An honest request as today's app sends it (the loan, the book and the mirror)
    await can(write(reader, ask('p70', 'bkC', 'lnC2', 2).concat([mirror('bkC', 2)])));
    await want('2,lnC2', 2, 'the second request');
    // Pointing the book back to the older request (still pending, still Ann's): without the mirror, and with it
    await cannot(write(reader, [raise('lnC1', 3)]));
    await cannot(write(reader, [raise('lnC1', 3), mirror('bkC', 3)]));
    // …nor the latest one named again, with the mirror
    await cannot(write(reader, [raise('lnC2', 3), mirror('bkC', 3)]));
    // …nor an existing request written again whole in the same write (it was in the database before this write)
    await cannot(write(reader, ask('p70', 'bkC', 'lnC1', 3)));
    await cannot(write(reader, ask('p70', 'bkC', 'lnC1', 3).concat([mirror('bkC', 3)])));
    await want('2,lnC2', 2, 'pointing back');
    // A new request still lands, both ways
    await can(write(reader, ask('p70', 'bkC', 'lnC3', 3)));
    await can(write(other, ask('p71', 'bkC', 'lnC4', 4).concat([mirror('bkC', 4)])));
    await want('4,lnC4', 4, 'new requests after the refusals');
  });

  await t('library on loan: four people on one sign-in – a new request with the mirror still fits the database’s limits, and pointing back to it is refused', async () => {
    await can(write(four, ask('p82', 'bkC', 'lnF2', 5).concat([mirror('bkC', 5)])));
    await can(write(four, ask('p81', 'bkC', 'lnF3', 6).concat([mirror('bkC', 6)])));
    await cannot(write(four, [['update', 'books/bkC', { out: 7, lastClaimId: 'lnF2' }], mirror('bkC', 7)]));   // the older request on this sign-in
    await cannot(write(four, [['update', 'books/bkC', { out: 7, lastClaimId: 'lnF2' }]]));
    if (await outOf('bkC') !== 6 || (await peek('books/bkC')).out !== 6) throw new Error('bkC should have 6 copies out');
  });

  /* The final lock (library-reads-design.md, job 2; firestore.rules match /books, outKept): a librarian's write sets or changes the number on
     loan only together with the mirror, written in the same write to the same number. A member's request is as before. */
  const lent = (lid, bid, more) => ['set', 'loans/' + lid, Object.assign({ bookId: bid, title: 'A book', personId: 'p71', name: 'Ben Other', mobile: '082 000 0001', visitor: false, out: '2026-12-30', due: '2027-01-20', back: '' }, more)];
  const outTo = (bid, n) => ['update', 'books/' + bid, { out: n }];
  const once = bid => ['merge', 'libraryStats/borrows', { n: { [bid]: inc(1) }, updatedAt: '2026-12-30 10:00' }];   // one more time borrowed, as the app sends it with a lend
  const made = (bid, n) => ['set', 'libraryStats/out', { o: n ? { [bid]: n } : {}, last: bid, at: at() }];             // the mirror where there was none yet
  const both = async (bid, book, mir, what) => { const b = await peek('books/' + bid), o = await outOf(bid); if (((b || {}).out || 0) !== book || o !== mir) throw new Error(bid + ' is ' + (b || {}).out + ' with the mirror at ' + o + ', not ' + book + ' / ' + mir + ' (' + what + ')'); };
  await seed({ 'settings/church': church, 'books/bkL': { title: 'Holiness', copies: 5, out: 0 }, 'books/bkM': { title: 'Desiring God', copies: 5, out: 0 }, 'books/bkN': { title: 'A book with no number yet', copies: 2 } });

  await t('library, the lock: a librarian’s save that changes the number on loan without the mirror is refused – a lend, a whole record with an old number, one that drops the number', async () => {
    await cannot(write(lib, [outTo('bkL', 1)])); await cannot(write(admin, [outTo('bkL', 1)]));
    await cannot(write(lib, [lent('lnK1', 'bkL'), outTo('bkL', 1), once('bkL')]));                                          // a lend, as a copy without the mirror sends it
    if (await peek('loans/lnK1')) throw new Error('a refused lend left its loan behind');
    // A member asks to borrow; a librarian's phone that has not heard of it saves the whole record it holds, with the old number
    await can(write(reader, ask('p70', 'bkL', 'lnK2', 1).concat([mirror('bkL', 1)])));
    await cannot(write(lib, [['set', 'books/bkL', { title: 'Holiness (a new title)', copies: 5, out: 0 }]]));
    await cannot(write(lib, [['set', 'books/bkL', { title: 'Holiness (a new title)', copies: 5 }]]));                       // no number at all counts as 0
    await cannot(write(lib, [['update', 'books/bkL', { out: del() }]]));
    await both('bkL', 1, 1, 'the request is still there');
    if ((await peek('books/bkL')).lastClaimId !== 'lnK2') throw new Error('the request should still be named on the book');
  });

  await t('library, the lock: with the mirror in the same write at the same number it is accepted; at another number, for another item, or at another time, refused', async () => {
    await cannot(write(lib, [outTo('bkL', 2), mirror('bkL', 3)])); await cannot(write(lib, [outTo('bkL', 2), mirror('bkL', 1)]));
    await cannot(write(lib, [outTo('bkL', 2), mirror('bkM', 2)]));                                                         // another item's number
    await cannot(write(lib, [outTo('bkL', 2), ['paths', 'libraryStats/out', [fp('o', 'bkL'), 2, 'last', 'bkL', 'at', '2026-12-30 10:00']]]));
    await cannot(write(lib, [outTo('bkL', 0), mirror('bkL', 1)]));
    await cannot(write(lib, [outTo('bkL', 2), outTo('bkM', 1), mirror('bkL', 2)]));                                        // two items, one of them not in the mirror
    await can(write(lib, [outTo('bkL', 2), mirror('bkL', 2)]));
    await both('bkL', 2, 2, 'both moved');
    await can(write(lib, [outTo('bkL', 0), mirror('bkL', del())]));                                                        // nothing out: its entry goes, and counts as 0
    await both('bkL', 0, undefined, 'back to none');
    await can(write(admin, [outTo('bkL', 2), outTo('bkM', 1), ['paths', 'libraryStats/out', [fp('o', 'bkL'), 2, fp('o', 'bkM'), 1, 'last', 'bkM', 'at', at()]]]));   // two items at once, both in the mirror
    await both('bkM', 1, 1, 'two at once');
  });

  await t('library, the lock: a mirror already at that number, but written at another time, doesn’t open it', async () => {
    await can(write(lib, [mirror('bkL', 3)]));                                                                             // the mirror alone, a moment before
    await cannot(write(lib, [outTo('bkL', 3)])); await cannot(write(lib, [lent('lnK3', 'bkL'), outTo('bkL', 3), once('bkL')]));
    await both('bkL', 2, 3, 'only the mirror moved');
    await can(write(lib, [outTo('bkL', 3), mirror('bkL', 3)]));                                                            // the catalogue check puts the book right: the mirror again, at the number it had
    await both('bkL', 3, 3, 'put right');
  });

  await t('library, the lock: lending, a return and a request turned down, as the app sends them, are accepted', async () => {
    await can(write(lib, [lent('lnK4', 'bkM'), outTo('bkM', 2), mirror('bkM', 2), once('bkM')]));
    await can(write(lib, [lent('lnK4', 'bkM', { back: '2026-12-30', mobile: '' }), outTo('bkM', 1), mirror('bkM', 1)]));
    await can(write(reader, ask('p70', 'bkM', 'lnK5', 2).concat([mirror('bkM', 2)])));
    await can(write(lib, [['update', 'loans/lnK5', { status: 'rejected', verifiedAt: '2026-12-30T10:00:00Z', verifiedBy: 'p77', back: '2026-12-30', mobile: '' }], outTo('bkM', 1), mirror('bkM', 1)]));
    // The last copy lost: the loan, the book taken out, and its entry in the mirror gone
    await can(write(lib, [lent('lnK4', 'bkM', { back: '2026-12-30', lost: true }), ['update', 'books/bkM', { out: 0, copies: 4 }], mirror('bkM', del())]));
    await both('bkM', 0, undefined, 'after all of them');
  });

  await t('library, the lock: a member’s request is as before – with the mirror, and without it from an older copy; a librarian’s own older one too; nothing else opens for a member', async () => {
    await can(write(reader, ask('p70', 'bkM', 'lnK6', 1).concat([mirror('bkM', 1)])));
    await can(write(reader, ask('p70', 'bkM', 'lnK7', 2)));                                                                // an older copy: no mirror
    await both('bkM', 2, 1, 'the older copy’s request');
    await can(write(lib, ask('p77', 'bkM', 'lnK8', 3)));                                                                   // Lyn, a librarian, asks for herself from an older copy
    await cannot(write(reader, [outTo('bkM', 0)])); await cannot(write(reader, [outTo('bkM', 0), mirror('bkM', 0)])); await cannot(write(reader, [outTo('bkM', 4), mirror('bkM', 4)]));
    await cannot(write(pastor, [outTo('bkM', 2), mirror('bkM', 2)]));                                                      // a Pastor who is not a librarian
    await cannot(write(lib, [['set', 'loans/lnK9', ask('p77', 'bkM', 'lnK9', 4)[0][2]], ['update', 'books/bkM', { out: 4, lastClaimId: 'lnK9', title: 'Another title' }]]));   // a request and a librarian's save in one
    await both('bkM', 3, 1, 'after the refusals');
  });

  await t('library, the lock: a save that leaves the number alone is accepted without the mirror; so is a new item at 0, or with no number – at 1 it is refused, but with the mirror', async () => {
    const saves = async odd => {
      await can(write(lib, [['update', 'books/bkM', { title: 'Desiring God (revised)' }]]));
      await can(write(lib, [['set', 'books/bkM', Object.assign({}, await peek('books/bkM'), { title: 'Desiring God' })]]));    // the whole record, the number as it is
      await can(write(lib, [['update', 'books/bkN', { title: 'Still no number' }]])); await can(write(lib, [outTo('bkN', 0)]));
      await can(write(lib, [['update', 'books/bkN', { out: del() }]]));
      await can(write(lib, [['set', 'books/bkNew', { title: 'A new one', copies: 1, out: 0 }], ['set', 'books/bkNew2', { title: 'Another new one', copies: 1 }]]));
      await cannot(write(lib, [['set', 'books/' + odd, { title: 'New, and out already', copies: 1, out: 1 }]]));
      await can(write(lib, [['delete', 'books/bkNew'], ['delete', 'books/bkNew2']]));
    };
    await saves('bkNew3');
    await can(write(lib, [['set', 'books/bkNew3', { title: 'New, and out already', copies: 1, out: 1 }], mirror('bkNew3', 1)]));
    await seed({ 'libraryStats/out': null }); await saves('bkNew4');                                                               // the same where there is no mirror at all
  });

  await t('library, the lock: where there is no mirror yet, a librarian’s first lend makes it; without it the lend is refused; a member can still ask to borrow', async () => {
    await seed({ 'libraryStats/out': null, 'books/bkL': { title: 'Holiness', copies: 5, out: 0 } });
    await cannot(write(lib, [lent('lnM1', 'bkL'), outTo('bkL', 1), once('bkL')]));
    await cannot(write(lib, [lent('lnM1', 'bkL'), outTo('bkL', 1), made('bkL', 0), once('bkL')])); await cannot(write(lib, [lent('lnM1', 'bkL'), outTo('bkL', 1), made('bkM', 1), once('bkL')]));
    await can(write(reader, ask('p70', 'bkL', 'lnM2', 1)));                                                                // the app sends no mirror with a member's request here
    if (await peek('libraryStats/out')) throw new Error('a member’s request should not have made the mirror');
    await can(write(lib, [lent('lnM1', 'bkL'), outTo('bkL', 2), made('bkL', 2), once('bkL')]));
    await both('bkL', 2, 2, 'the first lend');
    await seed({ 'libraryStats/out': null });
    await can(write(lib, [outTo('bkL', 0), made('bkL', 0)]));                                                              // the first change is to none: an empty mirror
    await both('bkL', 0, undefined, 'the first change is a return');
  });

  await t('library, the lock: deleting an item is as before – a librarian may, on loan or not, without the mirror; a member may not', async () => {
    await can(write(lib, [outTo('bkL', 1), mirror('bkL', 1)]));
    await cannot(write(reader, [['delete', 'books/bkL']])); await can(write(lib, [['delete', 'books/bkL']]));
    await cannot(write(lib, [['set', 'books/bkL', { title: 'Holiness', copies: 5, out: 1 }]]));                            // made again: at 0, or with the mirror
    await can(write(lib, [['set', 'books/bkL', { title: 'Holiness', copies: 5, out: 0 }], mirror('bkL', del())]));
  });

  await t('library, the lock: four people on one sign-in, the fourth a librarian, lend, take back and turn a request down inside the database’s limits', async () => {
    await seed({ 'settings/church': Object.assign({}, church, { librarianIds: ['p83'] }) });
    await cannot(write(four, [lent('lnQ1', 'bkL'), outTo('bkL', 1), once('bkL')]));
    await can(write(four, [lent('lnQ1', 'bkL'), outTo('bkL', 1), mirror('bkL', 1), once('bkL')]));
    await can(write(four, [lent('lnQ1', 'bkL', { back: '2026-12-30', mobile: '' }), outTo('bkL', 0), mirror('bkL', del())]));
    await can(write(reader, ask('p70', 'bkL', 'lnQ2', 1).concat([mirror('bkL', 1)])));
    await can(write(four, [['update', 'loans/lnQ2', { status: 'rejected', back: '2026-12-30', mobile: '' }], outTo('bkL', 0), mirror('bkL', del())]));
    await can(write(four, ask('p81', 'bkL', 'lnQ3', 1)));                                                                  // one of the four asks from an older copy: the librarian's half says no first
    await both('bkL', 1, undefined, 'after all of them');
    await seed({ 'settings/church': church });
  });

  // Messages to the librarians (kind library; js/messages.js, firestore.rules libNote): anyone signed in writes to exactly the librarians
  // in the settings (the sender's own sign-in left out); only they, the sender, Administrators and Pastors read it; a librarian it reached
  // answers the sender privately. Librarians here: Lyn (p77), Zoe (p84) and Di (p83, an attendee on the four-person sign-in).
  const keep = x.keep || (n => n);
  const LIB = ['p77', 'p84', 'p83'];
  const note = (pid, to, more) => Object.assign({ kind: 'library', groupId: '', audience: '', title: 'A question', body: 'Do you have Knowing God?',
    fromId: pid, fromName: NAMES[pid], to, deliveredBy: [pid], readBy: [pid], createdAt: '2026-12-10T08:00:00.000Z', updatedAt: '2026-12-10T08:00:00.000Z' }, more);
  const libChurch = Object.assign({}, church, { librarianIds: LIB, attendeeCan: [] });   // attendees may not even write to the Office

  await t('messages to the librarians: anyone signed in (an attendee too) writes to exactly the librarians – nobody left out, nobody else, nothing riding on it', async () => {
    await seed({ 'settings/church': libChurch });
    await can(att.doc('messages/lm1').set(note('p74', LIB)));                                                        // an attendee
    await can(reader.doc('messages/lm2').set(note('p70', ['p83', 'p77', 'p84'])));                                   // any order
    await cannot(att.doc('messages/lm3').set(note('p74', ['p77', 'p84'])));                                          // one left out
    await cannot(att.doc('messages/lm4').set(note('p74', LIB.concat(['p71']))));                                     // someone else added
    await cannot(att.doc('messages/lm5').set(note('p74', ['p71'])));                                                 // someone else instead
    await cannot(att.doc('messages/lm6').set(note('p74', LIB, { groupId: 'mg1' })));
    await cannot(att.doc('messages/lm7').set(note('p74', LIB, { replyTo: 'lm2' })));
    await cannot(att.doc('messages/lm8').set(note('p74', LIB, { aboutId: 'bk1' })));
    await cannot(att.doc('messages/lm9').set(note('p74', LIB, { some: true })));
    await cannot(att.doc('messages/lm10').set(note('p74', LIB, { showFrom: 1 })));
    await cannot(att.doc('messages/lm11').set(note('p74', LIB, { about: 'petty', petty: 'low' })));
    await cannot(att.doc('messages/lm12').set(note('p74', LIB, { roster: 'ask', turns: ['x1'] })));
    await cannot(att.doc('messages/lm13').set(note('p74', [])));
    if (x.nobody) await cannot(x.nobody.doc('messages/lm14').set(note('p74', LIB)));
    await cannot(stranger.doc('messages/lm15').set(note('p74', LIB)));
    // A librarian writes to the others; four people on one sign-in leave out the librarian among them (and stay inside the limits)
    await can(lib.doc('messages/lm16').set(note('p77', ['p84', 'p83'])));
    await cannot(lib.doc('messages/lm17').set(note('p77', LIB)));
    await can(four.doc('messages/lm18').set(note('p80', ['p77', 'p84'])));
    await cannot(four.doc('messages/lm19').set(note('p80', LIB)));
  });

  await t('messages to the librarians: never with a forged sender', async () => {
    await cannot(att.doc('messages/lf1').set(note('p71', LIB)));                                                     // someone else's id
    await cannot(att.doc('messages/lf2').set(note('p74', LIB, { fromName: keep('Lyn Librarian') })));                // someone else's name
    await cannot(att.doc('messages/lf3').set(note('p74', LIB, { deliveredBy: ['p74', 'p77'] })));                   // marked as delivered for a librarian
    await cannot(att.doc('messages/lf4').set(note('p74', LIB, { readBy: ['p74', 'p84'] })));
  });

  await t('messages to the librarians: read by the librarians it went to and the sender – not by anyone else', async () => {
    await can(lib.doc('messages/lm1').get()); await can(zoe.doc('messages/lm1').get()); await can(four.doc('messages/lm1').get());
    await can(att.doc('messages/lm1').get());                                                                         // the sender, their own
    await cannot(other.doc('messages/lm1').get()); await cannot(reader.doc('messages/lm1').get()); await cannot(stranger.doc('messages/lm1').get());
    await can(lib.collection('messages').where('to', 'array-contains', 'p77').get());
    await cannot(other.collection('messages').where('kind', '==', 'library').get());
    if (x.nobody) await cannot(x.nobody.doc('messages/lm1').get());
    // Marking it delivered and read: the librarians it went to, each for themselves
    await can(lib.doc('messages/lm1').update({ readBy: ['p74', 'p77'], deliveredBy: ['p74', 'p77'] }));
    await cannot(other.doc('messages/lm1').update({ readBy: ['p74', 'p77', 'p71'] }));
    await cannot(zoe.doc('messages/lm1').update({ readBy: ['p74', 'p77', 'p83'] }));
  });

  await t('messages to the librarians: a librarian it reached answers the sender privately (an attendee librarian too) – nobody else is reached that way', async () => {
    const re = (pid, to, rt, more) => Object.assign({ kind: 'direct', groupId: '', audience: NAMES.p74, title: 'Re: A question', body: 'Yes – come by on Sunday',
      fromId: pid, fromName: NAMES[pid], to, replyTo: rt, deliveredBy: [pid], readBy: [pid], createdAt: '2026-12-10T09:00:00.000Z', updatedAt: '2026-12-10T09:00:00.000Z' }, more);
    await can(lib.doc('messages/lr1').set(re('p77', ['p74'], 'lm1')));
    await cannot(lib.doc('messages/lr6').set(re('p77', ['p77'], 'lm16')));                                           // not to oneself (their own message)
    await cannot(lib.doc('messages/lr3').set(re('p77', ['p71'], 'lm1')));                                            // not to anyone but the sender
    await cannot(other.doc('messages/lr4').set(re('p71', ['p74'], 'lm1')));                                          // only those it reached
    await cannot(att.doc('messages/lr5').set(re('p74', ['p77'], 'lm1')));                                            // the sender can't use it to reach a librarian
  });

  await t('messages to the librarians: a librarian with Basic access on a sign-in shared by four people replies too, inside the database’s limits', async () => {
    const re = Object.assign({ kind: 'direct', groupId: '', audience: NAMES.p74, title: 'Re: A question', body: 'Yes – come by on Sunday', fromId: 'p83', fromName: NAMES.p83, to: ['p74'], replyTo: 'lm1',
      deliveredBy: ['p83'], readBy: ['p83'], createdAt: '2026-12-10T09:00:00.000Z', updatedAt: '2026-12-10T09:00:00.000Z' });
    await can(four.doc('messages/lr2').set(re));
  });

  // The Architect's read of 10 Dec 2026 (claude/message-librarians-final-read-fable.md, finding 3): the gaps closed
  await t('messages to the librarians: an Administrator and a Pastor reach only the librarians with it – never anyone else (it is decided before what they may otherwise send)', async () => {
    await seed({ 'settings/church': libChurch });
    const linda = (to, more) => note('p01', to, Object.assign({ fromName: 'Linda Admin' }, more));   // the emulator's wrapper puts p01's own name on it
    await cannot(admin.doc('messages/la1').set(linda(['p71'])));
    await cannot(admin.doc('messages/la2').set(linda(LIB.concat(['p71']))));
    await cannot(pastor.doc('messages/la3').set(note('p78', ['p71'])));
    await cannot(pastor.doc('messages/la4').set(note('p78', LIB.concat(['p70']))));
    await cannot(pastorPeople.doc('messages/la5').set(note('p79', ['p77'])));                                        // one librarian left out
    await can(admin.doc('messages/la6').set(linda(LIB)));
    await can(pastor.doc('messages/la7').set(note('p78', LIB)));
  });

  await t('messages to the librarians: a librarian named twice is refused (the list is never longer than the librarians)', async () => {
    await cannot(att.doc('messages/ld1').set(note('p74', ['p77', 'p77', 'p84', 'p83'])));
    await cannot(att.doc('messages/ld2').set(note('p74', LIB.concat(LIB))));
  });

  await t('messages to the librarians: no librarians at all, or the only librarian on the sender’s own sign-in – refused', async () => {
    await seed({ 'settings/church': Object.assign({}, libChurch, { librarianIds: [] }) });
    await cannot(att.doc('messages/le1').set(note('p74', [])));
    await cannot(att.doc('messages/le2').set(note('p74', ['p77'])));
    await seed({ 'settings/church': Object.assign({}, libChurch, { librarianIds: ['p83'] }) });
    await cannot(four.doc('messages/le3').set(note('p80', [])));
    await cannot(four.doc('messages/le4').set(note('p80', ['p83'])));
    await can(att.doc('messages/le5').set(note('p74', ['p83'])));                                                     // anyone else still can
    await seed({ 'settings/church': libChurch });
  });

  await t('messages to the librarians: someone taken off the list keeps, and may answer, what they received – and gets nothing new', async () => {
    await seed({ 'settings/church': Object.assign({}, libChurch, { librarianIds: ['p77', 'p83'] }) });   // Zoe (p84) is no longer a librarian
    await can(att.doc('messages/lo1').set(note('p74', ['p77', 'p83'])));
    await cannot(zoe.doc('messages/lo1').get());                                                                      // the new one: not hers
    await can(zoe.doc('messages/lm1').get());                                                                         // the one she received before: still hers
    await can(zoe.doc('messages/lo2').set({ kind: 'direct', groupId: '', audience: NAMES.p74, title: 'Re: A question', body: 'It is back on the shelf', fromId: 'p84', fromName: NAMES.p84,
      to: ['p74'], replyTo: 'lm1', deliveredBy: ['p84'], readBy: ['p84'], createdAt: '2026-12-10T10:00:00.000Z', updatedAt: '2026-12-10T10:00:00.000Z' }));
    await seed({ 'settings/church': libChurch });
  });

  await t('messages to the librarians: Administrators and Pastors who are not librarians read it, but cannot mark it delivered or read', async () => {
    await can(admin.doc('messages/lm1').get()); await can(pastor.doc('messages/lm1').get());
    await cannot(admin.doc('messages/lm1').update({ readBy: ['p74', 'p77', 'p01'] }));
    await cannot(pastor.doc('messages/lm1').update({ readBy: ['p74', 'p77', 'p78'] }));
    await cannot(pastor.doc('messages/lm1').update({ deliveredBy: ['p74', 'p77', 'p78'] }));
  });

  // Finding 1: an ordinary reply from the fourth person on a four-attendee sign-in must stay inside Firestore's 1,000 steps now that
  // the library reply is looked at first. The longest path: the default Attendees settings (write, no reply), so a reply is allowed
  // only to a minister, who is looked up.
  await t('messages: Di (the fourth attendee on a shared sign-in) replies to ordinary messages – to a Pastor by default, to anyone with “reply” ticked', async () => {
    const msg = (from, to) => ({ kind: 'people', groupId: '', audience: '', title: 'Sunday', body: 'See you on Sunday', fromId: from, fromName: NAMES[from], to,
      deliveredBy: [from], readBy: [from], createdAt: '2026-12-10T07:00:00.000Z', updatedAt: '2026-12-10T07:00:00.000Z' });
    const re = (to, rt, id) => four.doc('messages/' + id).set({ kind: 'direct', groupId: '', audience: NAMES[to], title: 'Re: Sunday', body: 'Thank you', fromId: 'p83', fromName: NAMES.p83,
      to: [to], replyTo: rt, deliveredBy: ['p83'], readBy: ['p83'], createdAt: '2026-12-10T08:00:00.000Z', updatedAt: '2026-12-10T08:00:00.000Z' });
    const noAtt = Object.assign({}, libChurch); delete noAtt.attendeeCan;   // the default: write, no reply
    await seed({ 'settings/church': noAtt, 'people/p78': person('p78', 'Staff', { appRole: 'pastor' }),
      'messages/om1': msg('p78', ['p83']), 'messages/om2': msg('p70', ['p83']) });   // seeded as they would arrive (p70 is not a minister)
    await can(re('p78', 'om1', 'or1'));                                                                               // to a Pastor's message: the longest path
    await cannot(re('p70', 'om2', 'or2'));                                                                            // to a non-minister: only with "reply"
    await seed({ 'settings/church': Object.assign({}, libChurch, { attendeeCan: ['names', 'write', 'reply'] }) });
    await can(re('p70', 'om2', 'or3'));                                                                              // with "reply" ticked
    await can(re('p78', 'om1', 'or4'));
    // The most look-ups left: four on one sign-in, only the fourth a Church Partner (so not an attendee sign-in), answering a
    // non-minister with "reply" not ticked – whether they are attendees must be worked out, all four people looked up
    await seed({ 'settings/church': noAtt, 'roles/four8@example.com': { role: 'member', personId: 'p80', also: ['p81', 'p82', 'p70'] }, 'messages/om3': msg('p74', ['p70']) });
    await can(user('four8@example.com').doc('messages/or5').set({ kind: 'direct', groupId: '', audience: NAMES.p74, title: 'Re: Sunday', body: 'Thank you', fromId: 'p70', fromName: NAMES.p70,
      to: ['p74'], replyTo: 'om3', deliveredBy: ['p70'], readBy: ['p70'], createdAt: '2026-12-10T08:00:00.000Z', updatedAt: '2026-12-10T08:00:00.000Z' }));
    await seed({ 'settings/church': church, 'people/p78': person('p78', 'Staff') });
  });

  // Under 18 (decided 10 Dec 2026; firestore.rules minor, libNote): the librarians and the first group that has anyone in it once the
  // sender's sign-in is left out – the children's ministers (Kay, p85), the church secretary (Sue, p86), the Rector (Pat, p78) –
  // and the message names that group in audience ('children', 'secretary', 'rector'; '' for an adult), as js/messages.js writes it
  const kidChurch = Object.assign({}, libChurch, { childMinisterIds: ['p85'], secretaryIds: ['p86'], seniorPastorId: 'p78' });
  const kn = (pid, to, aud, more) => note(pid, to, Object.assign({ audience: aud }, more));
  await t('messages to the librarians from a child: the librarians and the children’s ministers – not alone, not another group, nobody twice; an adult never adds one', async () => {
    await seed({ 'settings/church': kidChurch });
    await can(kid.doc('messages/lk1').set(kn('p72', LIB.concat(['p85']), 'children')));
    await cannot(kid.doc('messages/lk2').set(kn('p72', LIB, 'children')));                                          // the librarians alone
    await cannot(kid.doc('messages/lk3').set(kn('p72', LIB.concat(['p86']), 'secretary')));                         // the secretary while a children's minister exists
    await cannot(kid.doc('messages/lk4').set(kn('p72', LIB.concat(['p78']), 'rector')));                            // the Rector, likewise
    await cannot(kid.doc('messages/lk5').set(kn('p72', LIB.concat(['p85', 'p86']), 'children')));                   // more than one group
    await cannot(kid.doc('messages/lk6').set(kn('p72', LIB.concat(['p71']), 'children')));                          // someone else
    await cannot(kid.doc('messages/lk7').set(kn('p72', LIB.concat(['p85', 'p85']), 'children')));                  // twice
    await cannot(kid.doc('messages/lk8').set(kn('p72', ['p85'], 'children')));                                      // the children's minister alone
    await cannot(att.doc('messages/lk9').set(kn('p74', LIB.concat(['p85']), 'children')));                          // an adult adding the group
    await cannot(att.doc('messages/lk10').set(kn('p74', LIB.concat(['p86']), 'secretary')));
    await can(att.doc('messages/lk11').set(note('p74', LIB)));                                                       // an adult: exactly the librarians
    // The children's minister it reached reads it (and may answer the child, as a librarian may); someone it didn't reach does not
    await can(fam4.doc('messages/lk1').get());
    await cannot(other.doc('messages/lk1').get());
  });

  await t('messages to the librarians: the group named on it (audience) is the group it went to – "" for an adult, never a group that didn’t get it', async () => {
    await seed({ 'settings/church': kidChurch });
    await cannot(kid.doc('messages/lu1').set(note('p72', LIB.concat(['p85']))));                                     // a child's, labelled as to the librarians alone
    await cannot(kid.doc('messages/lu2').set(kn('p72', LIB.concat(['p85']), 'secretary')));                         // labelled with another group
    await cannot(kid.doc('messages/lu3').set(kn('p72', LIB.concat(['p85']), 'the children’s minister')));
    await cannot(att.doc('messages/lu4').set(kn('p74', LIB, 'children')));                                          // an adult's, labelled as if a group had it
    await cannot(att.doc('messages/lu5').set(kn('p74', LIB, 'rector')));
    await seed({ 'settings/church': Object.assign({}, kidChurch, { childMinisterIds: [] }) });
    await cannot(kid.doc('messages/lu6').set(kn('p72', LIB.concat(['p86']), 'children')));                          // the secretary has it: not "children"
    await can(kid.doc('messages/lu7').set(kn('p72', LIB.concat(['p86']), 'secretary')));
    await seed({ 'settings/church': kidChurch });
  });

  await t('messages to the librarians from a child: no children’s ministers – the church secretary; neither – the Rector; none of the three – refused', async () => {
    await seed({ 'settings/church': Object.assign({}, kidChurch, { childMinisterIds: [] }) });
    await can(kid.doc('messages/lk20').set(kn('p72', LIB.concat(['p86']), 'secretary')));
    await cannot(kid.doc('messages/lk21').set(kn('p72', LIB.concat(['p78']), 'rector')));
    await seed({ 'settings/church': Object.assign({}, kidChurch, { childMinisterIds: [], secretaryIds: [] }) });
    await can(kid.doc('messages/lk22').set(kn('p72', LIB.concat(['p78']), 'rector')));
    await cannot(kid.doc('messages/lk23').set(kn('p72', LIB.concat(['p86']), 'secretary')));
    await cannot(kid.doc('messages/lk24').set(kn('p72', LIB, 'rector')));
    await seed({ 'settings/church': Object.assign({}, kidChurch, { childMinisterIds: [], secretaryIds: [], seniorPastorId: '' }) });
    await cannot(kid.doc('messages/lk25').set(note('p72', LIB)));                                                     // nobody to send it with: not sent
    await cannot(kid.doc('messages/lk26').set(kn('p72', LIB.concat(['p78']), 'rector')));
    await can(att.doc('messages/lk27').set(note('p74', LIB)));                                                       // adults are not affected
    // None of the three in the settings at all (a church that never opened Designated jobs): a child refused, an adult not
    await seed({ 'settings/church': libChurch });
    await cannot(kid.doc('messages/lk28').set(note('p72', LIB)));
    await cannot(kid.doc('messages/lk29').set(kn('p72', LIB.concat(['p85']), 'children')));
    await can(att.doc('messages/lk29a').set(note('p74', LIB)));
    await seed({ 'settings/church': kidChurch });
  });

  // The Architect's second read (claude/message-librarians-second-read-fable.md, findings 1 and 6): the birth date is in details/,
  // where the app keeps it (js/store.js split) – never on the people record
  await t('messages to the librarians from a 17-year-old marked as an adult (the birth date in details/ only): with the group, never the librarians alone', async () => {
    await seed({ 'settings/church': kidChurch });
    await can(teen.doc('messages/lt1').set(kn('p89', LIB.concat(['p85']), 'children')));
    await cannot(teen.doc('messages/lt2').set(note('p89', LIB)));                                                    // the librarians alone
    await cannot(teen.doc('messages/lt3').set(kn('p89', LIB, 'children')));
    // No details record at all (Sam, p74, has none): an adult, and no error
    if (await peek('details/p74')) throw new Error('details/p74 should not exist here');
    await can(att.doc('messages/lt4').set(note('p74', LIB)));
    await cannot(att.doc('messages/lt5').set(kn('p74', LIB.concat(['p85']), 'children')));
  });

  await t('messages to the librarians: the 18th birthday by the database’s clock – born 18 years ago today an adult, 18 years ago tomorrow under 18; a time after the date counts, 2012-5-1 does not', async () => {
    await seed({ 'settings/church': kidChurch });
    const born = async b => { await seed({ 'details/p89': details(b) }); };
    await born(ago(18));                                                                                              // 18 today: an adult
    await can(teen.doc('messages/lb1').set(note('p89', LIB)));
    await cannot(teen.doc('messages/lb2').set(kn('p89', LIB.concat(['p85']), 'children')));
    await born(ago(18, 1));                                                                                           // 18 tomorrow: still under 18
    await cannot(teen.doc('messages/lb3').set(note('p89', LIB)));
    await can(teen.doc('messages/lb4').set(kn('p89', LIB.concat(['p85']), 'children')));
    await born(ago(18, 1) + 'T10:00:00');                                                                             // a time after the date: the date counts
    await cannot(teen.doc('messages/lb5').set(note('p89', LIB)));
    await can(teen.doc('messages/lb6').set(kn('p89', LIB.concat(['p85']), 'children')));
    await born('2012-5-1');                                                                                           // not YYYY-MM-DD: not a birth date, so an adult
    await can(teen.doc('messages/lb7').set(note('p89', LIB)));
    await cannot(teen.doc('messages/lb8').set(kn('p89', LIB.concat(['p85']), 'children')));
    await born(ago(17));
  });

  await t('messages to the librarians from a child when a librarian is also the children’s minister: the librarians, each once', async () => {
    await seed({ 'settings/church': Object.assign({}, kidChurch, { childMinisterIds: ['p77'] }) });
    await can(kid.doc('messages/lw1').set(kn('p72', LIB, 'children')));
    await cannot(kid.doc('messages/lw2').set(kn('p72', LIB.concat(['p77']), 'children')));                          // Lyn twice
    await cannot(kid.doc('messages/lw3').set(kn('p72', LIB.concat(['p86']), 'secretary')));                         // not on to the secretary
    await cannot(kid.doc('messages/lw4').set(note('p72', LIB)));                                                     // still labelled with the group
    await seed({ 'settings/church': kidChurch });
  });

  await t('messages to the librarians from a 17-year-old marked as an adult, on a four-person sign-in with the children’s minister and the secretary: the Rector – inside the limits', async () => {
    await seed({ 'settings/church': kidChurch });
    await can(fam4.doc('messages/lk30').set(kn('p88', LIB.concat(['p78']), 'rector')));                              // both groups are on the sign-in: left out, so the Rector
    await cannot(fam4.doc('messages/lk31').set(kn('p88', LIB.concat(['p85']), 'children')));
    await cannot(fam4.doc('messages/lk32').set(kn('p88', LIB.concat(['p86']), 'secretary')));
    await cannot(fam4.doc('messages/lk33').set(note('p88', LIB)));
    await can(fam4.doc('messages/lk34').set(note('p87', LIB)));                                                      // the parent on the same sign-in: an adult
    await cannot(fam4.doc('messages/lk35').set(kn('p87', LIB.concat(['p78']), 'rector')));
    await seed({ 'settings/church': Object.assign({}, kidChurch, { seniorPastorId: 'p85' }) });                       // the Rector on the sign-in too: nobody left
    await cannot(fam4.doc('messages/lk36').set(note('p88', LIB)));
    await cannot(fam4.doc('messages/lk37').set(kn('p88', LIB.concat(['p85']), 'rector')));
    await seed({ 'settings/church': church });
  });

  await t('messages to the librarians: the list follows the settings at once – someone taken off is no longer reached, someone added is', async () => {
    await seed({ 'settings/church': Object.assign({}, libChurch, { librarianIds: ['p77', 'p71'] }) });
    await cannot(att.doc('messages/lc1').set(note('p74', LIB)));
    await can(att.doc('messages/lc2').set(note('p74', ['p77', 'p71'])));
    await can(other.doc('messages/lc2').get());
    await seed({ 'settings/church': church });
  });
}
