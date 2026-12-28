// Run: node tests/offline.test.js – saving offline (js/offline.js): which changes may wait, and the box-by-box merge. Made-up people only.
const Offline = require('../js/offline.js');
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ✓ ' : '  ✗ ') + msg); if (!cond) fails++; };

console.log('What may be changed offline (stage 1)');
ok(Offline.mayWait('messages', {}, 'me') && Offline.mayWait('blockouts', {}, 'me') && Offline.mayWait('eventSignups', {}, 'me'), 'messages, away dates, event sign-ups');
{ // The roster (the owner's answer of 25 Dec 2026: a signal is needed; a person's own answer still waits)
  const W = (obj, before, gone) => Offline.mayWait('assignments', obj, ['me', 'spouse'], before, gone);
  const mine = { serviceId: 's1', positionId: 'door', personId: 'me', status: 'pending' }, his = { ...mine, personId: 'x' };
  ok(W({ ...mine, status: 'accepted' }, mine) && W({ ...mine, status: 'declined', declinedAt: 'x' }, mine) && W({ ...mine, practised: 'x' }, mine), 'your own answer to a schedule, “I can’t make it” and “I’ve practised it”');
  ok(W({ ...mine, personId: 'spouse', status: 'accepted' }, { ...mine, personId: 'spouse' }), 'and that of someone sharing your sign-in');
  ok(W({ ...his, personId: 'me', status: 'accepted' }, { ...his, status: 'declined' }) && W({ ...mine, status: 'accepted' }, null), 'taking someone’s place, also when this phone doesn’t hold the place yet');
  ok(!W(his, null) && !W({ ...his, status: 'accepted' }, his) && !W(his, his), 'not adding someone, answering for someone else or changing their place');
  ok(!W(mine, null) && !W({ ...mine, source: 'auto' }, null), 'not putting yourself on the roster, by hand or with Suggest');
  ok(!W(his, mine) && !W({ ...mine, positionId: 'sound' }, mine) && !W({ ...mine, serviceId: 's2', status: 'accepted' }, mine), 'not giving your place to someone, nor moving it to another position or service');
  ok(!W(mine, mine, true) && !W(his, his, true) && !W(undefined), 'not taking anyone off, nor a save that doesn’t say what it is about (a whole team)');
}
{ // Leave (the owner's answer of 25 Dec 2026: approving needs a signal)
  const W = (obj, before, gone) => Offline.mayWait('leaveRequests', obj, 'me', before, gone);
  const own = { staffId: 'me', status: 'Pending', decidedBy: '', reason: 'x' }, his = { ...own, staffId: 'x' };
  ok(W(own, null) && W({ ...own, status: 'Approved', decidedBy: 'Auto-approved' }, null), 'asking for your own leave, also of a kind that needs no approval');
  ok(W({ ...own, reason: 'y' }, own) && W({ ...own, status: 'Cancelled', cancelledBy: 'Me' }, own) && W({ ...own, status: 'Cancelled', decidedBy: 'Boss' }, { ...own, status: 'Approved', decidedBy: 'Boss' }), 'changing or cancelling it');
  ok(!W({ ...his, status: 'Approved', decidedBy: 'Me' }, his) && !W({ ...his, status: 'Declined', decidedBy: 'Me' }, his) && !W(his, null) && !W({ ...his, status: 'Cancelled' }, his), 'not approving, declining, booking or cancelling someone else’s');
  ok(!W({ ...own, status: 'Approved', decidedBy: 'Me' }, own) && !W(own, his) && !W(own, own, true) && !W(undefined), 'not approving your own, nor taking a request over');
}
{ // Messages the app writes for the church office beside a change that is refused
  const W = roster => Offline.mayWait('messages', { kind: 'roster', roster }, 'me');
  ok(['ask', 'off', 'cancelled', 'back', 'offer', 'awayask'].every(k => !W(k)), 'not the note about a change of the roster, a service or an offer: the change needs a signal, so its note does too');
  ok(['declined', 'cover', 'covered', 'needed', 'remind', 'lead'].every(W), 'but a volunteer’s own notes, and those that change nothing');
}
{ // Every write made offline is asked: rides
  const all = Object.keys(Offline.WAIT).concat(Object.keys(Offline.RIDES));
  ok(all.every(c => Offline.rides(c)) && ['names', 'pickNames', 'away', 'declineNotes'].every(c => Offline.rides(c)), 'the kinds that wait, and what follows from them, may go on the waiting list');
  ok(Offline.NEVER.length > 25 && Offline.NEVER.every(c => !all.includes(c) && !Offline.rides(c) && !Offline.mayWait(c, { id: 'me', personId: 'me', staffId: 'me', by: 'me' }, 'me')),
    'nothing on the list of what must never wait is in WAIT or RIDES' + Offline.NEVER.filter(c => all.includes(c)).map(c => ': ' + c).join(''));
  ok(!Offline.rides('something new') && !Offline.rides('constructor') && !Offline.mayWait('constructor', {}, 'me'), 'nor may anything nobody has decided about');
  ok(Offline.rides('people', 'me', 'me') && !Offline.rides('people', 'x', 'me') && !Offline.rides('directory', 'x', ['me']) && !Offline.rides('pickNames', 'x', ['me']) && Offline.rides('assignments', 'a1', 'me'), 'of the kinds that are only ever a person’s own, only their own');
}
{ // Who may sign in is never moved by a change that waits
  const card = { email: 'a@example.com', appRole: 'admin', active: true, firstName: 'A', lastName: 'B', mobile: '1' };
  ok(!Offline.signInMoves(card, { ...card, mobile: '2', preferredName: 'C', reviewLangs: [] }) && Offline.signInMoves(card, { ...card, email: 'b@example.com' }) && Offline.signInMoves(card, { ...card, appRole: 'member' }) && Offline.signInMoves(null, card),
    'an email address, a role or a name also changes the access list; a cellphone number doesn’t');
}
ok(Offline.mayWait('visits', { pid: 'x' }, 'me'), 'recording a pastoral visit (Store.visitSave asks this too, so nothing waits on a shared computer)');
ok(Offline.mayWait('people', { id: 'me' }, 'me') && !Offline.mayWait('people', { id: 'someone' }, 'me'), 'your own details, not someone else’s (that is stage 2)');
{ // Staff and someone else's record: contact boxes only (step O3)
  const was = { id: 'x', firstName: 'A', lastName: 'B', preferredName: '', email: 'a@example.com', mobile: '1', category: 'Attendee', active: true, appRole: 'member', familyId: 'f1',
    familyRole: 'adult', birthDate: '1980-01-01', address: { street: '1 Long St', city: 'Howick' }, keyDates: [], updatedAt: '2026-12-01 08:00' };
  const W = (change, staff = true, before = was, gone = false) => Offline.mayWait('people', { ...was, updatedAt: '2026-12-25 08:00', ...change }, 'me', before, gone, staff);
  const boxes = { mobile: '2', mobileUnknown: true, address: { street: '2 Long St', city: 'Howick', lat: -29.4833, lng: 30.2333 }, preferredName: 'C' };
  ok(Offline.CONTACT.slice().sort().join() === Object.keys(boxes).sort().join(), 'the contact boxes are these four, and no others');
  Object.keys(boxes).forEach(k => ok(W({ [k]: boxes[k] }) && !W({ [k]: boxes[k] }, false) && !W({ [k]: boxes[k] }, null), k + ': waits for an Administrator or a Pastor, never for a member'));
  ok(W(boxes) && W({ address: undefined }) && W({ mobile: '' }), 'all of them together, or emptied');
  const other = { email: 'b@example.com', emailUnknown: true, firstName: 'Z', lastName: 'Z', middleName: 'Z', appRole: 'pastor', category: 'Staff', active: false, birthDate: '1981-01-01', keyDates: [{ label: 'Wedding anniversary', date: '2001-01-01' }],
    familyId: 'f2', familyRole: 'child', spouseId: 'y', maritalStatus: 'Married', noCelebrate: true, photo: 'p', medical: 'm', idNumber: '1', staff: { category: 'Office' }, employed: true, serveMany: true, serveDouble: true,
    reviewLangs: ['st'], deceasedAt: '2026-12-01', binnedAt: '2026-12-01', mergedInto: 'y', partnerSince: '2020-01-01', 'something new': 1 };
  Object.keys(other).forEach(k => ok(!W({ [k]: other[k] }) && !W({ mobile: '2', [k]: other[k] }), k + ': needs a signal, and takes a mobile number in the same save with it'));
  ok(!W({ mobile: '2' }, true, null) && !W({ mobile: '2' }, true, { ...was, id: 'y' }) && !W({ mobile: '2' }, true, was, true), 'nor someone new, someone this phone doesn’t know, or a deletion');
  ok(!W({ mobile: '2' }, true, { firstName: 'A', lastName: 'B', mobile: '1' }), 'the whole person compared with only their card: refused');
  ok(Offline.mayWait('details', { id: 'x', address: boxes.address, familyRole: 'adult' }, 'me', { address: was.address, familyRole: 'adult' }, false, true)
    && !Offline.mayWait('details', { id: 'x', address: boxes.address, maritalStatus: 'Married' }, 'me', { address: was.address }, false, true), 'their private part: the address alone');
  ok(['directory', 'contacts', 'pushTo', 'skills', 'roles', 'consents', 'names'].every(c => !Offline.mayWait(c, { id: 'x', mobile: '2' }, 'me', { id: 'x', mobile: '1' }, false, true)), 'and no other kind of record of theirs');
}
ok(Offline.mayWait('people', { id: 'spouse' }, ['me', 'spouse']), 'or someone sharing your sign-in');
ok(Offline.mayWait('pettyEntries', { type: 'spend', by: 'me', status: 'draft' }, 'me') && Offline.mayWait('pettyEntries', { type: 'spend', by: 'me', status: 'cash-out' }, 'me')
  && Offline.mayWait('pettyEntries', { type: 'spend', by: 'me', status: 'waiting' }, 'me'), 'petty cash: your own spend – a draft, cash taken, sent with its slip');
ok(!Offline.mayWait('pettyEntries', { type: 'spend', by: 'someone', status: 'waiting' }, 'me') && !Offline.mayWait('pettyEntries', { type: 'spend', by: 'me', status: 'approved' }, 'me')
  && !Offline.mayWait('pettyEntries', { type: 'topup', by: 'me', status: 'approved' }, 'me') && !Offline.mayWait('pettyEntries', { type: 'spend', by: 'me', status: 'voided' }, 'me')
  && !Offline.mayWait('pettyTins', {}, 'me') && !Offline.mayWait('pettySlips', {}, 'me'),
  'but not someone else’s spend, an approval, a top-up, a void or a tin: those need a connection');
ok(!Offline.mayWait('pettyEntries', { type: 'transfer', tin: 't1', toTin: 't2', by: 'me', status: 'waiting' }, 'me'),
  'a transfer between tins never waits on the phone (stage 3: it is a Keeper’s change to two tins, approved by someone else – it needs a connection)');
ok(!Offline.mayWait('families', {}, 'me') && !Offline.mayWait('services', {}, 'me') && !Offline.mayWait('settings', {}, 'me') && !Offline.mayWait('archive', {}, 'me'),
  'not households, services, settings or the Archive yet');
ok(Offline.what('assignments/a1') === 'A scheduled position' && Offline.what('people/p1') === 'Your details', 'each says what it is about');

console.log('Merging box by box');
const before = { firstName: 'Tim', mobile: '082 111', email: 'tim@example.com', address: '1 Main Rd', updatedAt: '1' };
{ // I changed the mobile; someone else changed the email meanwhile
  const m = Offline.merge(before, { ...before, mobile: '083 222' }, { ...before, email: 'tim@new.example.com', updatedAt: '2' });
  ok(!m.clashes.length && m.doc.mobile === '083 222' && m.doc.email === 'tim@new.example.com', 'different boxes: both changes survive');
}
{ // both changed the mobile, differently
  const m = Offline.merge(before, { ...before, mobile: '083 222', address: '2 Hill St' }, { ...before, mobile: '084 333' });
  ok(m.clashes.length === 1 && m.clashes[0].key === 'mobile' && m.clashes[0].mine === '083 222' && m.clashes[0].theirs === '084 333', 'the same box changed differently: a clash');
  ok(m.doc.address === '2 Hill St' && m.doc.mobile === '084 333', 'the rest of my change is ready meanwhile');
  ok(Offline.resolve(m, { mobile: 'mine' }).mobile === '083 222', 'keep mine');
  const t = Offline.resolve(m, { mobile: 'theirs' }); ok(t.mobile === '084 333' && t.address === '2 Hill St', 'keep theirs (my other change still goes)');
}
{ // both made the same change
  const m = Offline.merge(before, { ...before, mobile: '083 222' }, { ...before, mobile: '083 222', updatedAt: '9' });
  ok(!m.clashes.length && m.doc === undefined, 'the same change by both: nothing to send');
}
ok(Offline.merge(before, { ...before }, { ...before, email: 'x' }).doc === undefined, 'nothing changed by me: nothing to send');
ok(Offline.merge(before, { ...before, updatedAt: '5' }, before).doc === undefined, 'only bookkeeping changed: nothing to send');
{ // emptying a box
  const m = Offline.merge(before, { ...before, address: '' }, before);
  ok(!m.clashes.length && (m.doc.address === '' || m.doc.address === undefined), 'emptying a box is a change too');
  const gone = { ...before }; delete gone.address;
  ok(Offline.merge(before, gone, before).doc.address === undefined, 'and taking a box away');
}
ok(Offline.merge(null, { body: 'Hello' }, null).doc.body === 'Hello', 'a new record (a message) is simply sent');
ok(Offline.merge(before, { ...before, mobile: '1' }, null).gone === true, 'someone else deleted it meanwhile: nothing to change');
{ // lists and nested boxes compare as a whole
  const b = { status: 'pending', tags: ['a', 'b'], home: { town: 'Howick' } };
  const m = Offline.merge(b, { ...b, status: 'accepted' }, { ...b, tags: ['a', 'b', 'c'] });
  ok(!m.clashes.length && m.doc.status === 'accepted' && m.doc.tags.length === 3, 'a roster reply and someone else’s list change both survive');
  ok(Offline.merge(b, { ...b, home: { town: 'Hilton' } }, { ...b, home: { town: 'Merrivale' } }).clashes[0].key === 'home', 'nested boxes clash as a whole');
}

console.log('Deleting offline');
ok(Offline.merge(before, null, before).doc === null, 'unchanged meanwhile: deleted');
ok(Offline.merge(before, null, null).doc === undefined, 'already gone: nothing to do');
{
  const m = Offline.merge(before, null, { ...before, mobile: 'changed' });
  ok(m.clashes.length === 1 && m.clashes[0].key === '*', 'changed by someone meanwhile: ask');
  ok(Offline.resolve(m, { '*': 'mine' }) === null && Offline.resolve(m, { '*': 'theirs' }) === undefined, 'delete after all, or keep theirs');
}

console.log('The list of changes waiting to send');
let list = Offline.add([], 'people/p1', before, { ...before, mobile: '1' }, '2026-12-01 08:00');
list = Offline.add(list, 'people/p1', { ...before, mobile: '1' }, { ...before, mobile: '2' }, '2026-12-01 09:00');
ok(list.length === 1 && list[0].before.mobile === '082 111' && list[0].mine.mobile === '2' && list[0].at === '2026-12-01 08:00',
  'a second change to the same record keeps the first "before" (what the database had)');
list = Offline.add(list, 'messages/m1', null, { body: 'Hi' }, '2026-12-02 10:00');
ok(list.length === 2, 'another record: another line');
list = Offline.add(list, 'messages/m1', { body: 'Hi' }, null, '2026-12-02 10:05');
ok(list.length === 1, 'written and thrown away offline: nothing left to send');
ok(Offline.oldestDays(list, '2026-12-09') === 8 && Offline.oldestDays([], '2026-12-09') === 0, 'how long the oldest has waited (Home reminds after 7 days)');

console.log('One list for every open tab: each change is one operation on the list as the device holds it');
{
  const T = 1e12, MIN = Offline.CLAIM_MS, at = '2026-12-25 08:00', find = Offline.find, copy = x => JSON.parse(JSON.stringify(x));
  // Two tabs: each operation is done on what the device holds then, whatever the tab itself remembers
  const ops = [
    l => Offline.add(l, 'blockouts/b1', null, { from: '2030-01-01' }, at),
    l => Offline.add(l, 'messages/m1', null, { body: 'Hi' }, at),
    l => Offline.replace(l, { path: 'pettyEntries/e1', petty: true, before: null, mine: { what: 'Milk' }, slip: '', at, tries: 0 }),
    l => Offline.replace(l, { path: 'visits/v1', care: true, ops: [{ how: 'set', path: 'visits/v1', data: { pid: 'p1' } }], alt: [], at, tries: 0 }),
  ];
  const orders = a => a.length < 2 ? [a] : a.flatMap((x, i) => orders([...a.slice(0, i), ...a.slice(i + 1)]).map(r => [x, ...r]));
  ok(orders(ops).every(o => { let l = []; o.forEach(f => { l = copy(f(l)); }); return ['blockouts/b1', 'messages/m1', 'pettyEntries/e1', 'visits/v1'].every(p => find(l, p)) && l.length === 4; }),
    'four changes made in different tabs, in any order: none is lost');
  // …and none is lost while another tab claims, sends, marks and lets go of its own
  const more = [
    l => Offline.add(l, 'blockouts/b2', null, { from: '2031-01-01' }, at),
    l => Offline.claim(l, 'messages/m1', 'A', T).list,
    l => Offline.takeOut(l, 'messages/m1', { mine: { body: 'Hi' } }),
    l => Offline.mark(l, 'blockouts/b1', { error: 'failed' }),
    l => Offline.release(l, 'messages/m1', 'A'),
  ], start = ops.reduce((l, f) => f(l), []);
  ok(orders(more).every(o => { let l = copy(start); o.forEach(f => { l = copy(f(l)); }); return !!find(l, 'blockouts/b1').error && !!find(l, 'blockouts/b2') && !find(l, 'messages/m1') && l.length === 4; }),
    'one tab adds while another claims, sends and marks, in any order: only what was sent leaves');

  // Claims
  let l = ops[1]([]), r = Offline.claim(l, 'messages/m1', 'A', T);
  ok(r.ok && find(r.list, 'messages/m1').until === T + MIN && MIN === 60000 && !find(l, 'messages/m1').tab, 'a tab claims an entry for a minute');
  l = r.list;
  ok(!Offline.claim(l, 'messages/m1', 'B', T + 1000).ok && Offline.claim(l, 'messages/m1', 'B', T + 1000).list === l, 'another tab is told "not yours", and nothing changes');
  ok(Offline.taken(find(l, 'messages/m1'), 'B', T + 1000) && Offline.holds(find(l, 'messages/m1'), 'A', T + 1000), 'taken for the one, held by the other');
  r = Offline.claim(l, 'messages/m1', 'A', T + 20000);
  ok(r.ok && find(r.list, 'messages/m1').until === T + 20000 + MIN, 'renewed while sending');
  r = Offline.claim(l, 'messages/m1', 'B', T + MIN);
  ok(r.ok && find(r.list, 'messages/m1').tab === 'B' && !Offline.holds(find(l, 'messages/m1'), 'A', T + MIN), 'run out (a tab that was closed): taken over');
  ok(!Offline.claim(r.list, 'messages/m1', 'A', T + MIN + 1).ok, '…and the first tab, waking up, no longer has it');
  ok(Offline.claim(l, 'messages/m1', 'B', T - 864e5).ok, 'the device’s clock was put back a day: the old claim doesn’t hold the change for a day');
  ok(Offline.release(l, 'messages/m1', 'B') === l && !find(Offline.release(l, 'messages/m1', 'A'), 'messages/m1').tab, 'only the tab that has it lets go');
  ok(!Offline.claim(l, 'messages/gone', 'A', T).ok, 'an entry that has left can’t be claimed');

  // Taking out after sending
  const was = { mobile: '1', lastName: 'Jacobs' };
  l = Offline.claim(Offline.add([], 'people/p1', was, { ...was, mobile: '2' }, at), 'people/p1', 'A', T).list;
  const sent = copy(l[0]);
  ok(Offline.takeOut(l, 'people/p1', sent).length === 0, 'sent: it leaves the list');
  let l2 = Offline.add(l, 'people/p1', null, { ...was, mobile: '3' }, at);
  ok(l2[0].tab === 'A', 'changed again while it is being sent: the claim stays, so no other tab sends beside it');
  l2 = Offline.takeOut(l2, 'people/p1', sent);
  ok(l2.length === 1 && l2[0].mine.mobile === '3' && l2[0].before.mobile === '2' && !l2[0].tab, 'then the newer change stays, and starts from what was just sent');
  const m = Offline.merge(l2[0].before, l2[0].mine, { mobile: '2', lastName: 'Jacobs-Smith' });
  ok(!m.clashes.length && m.doc.mobile === '3' && m.doc.lastName === 'Jacobs-Smith', '…so a box someone else changed meanwhile is not put back');
  ok(Offline.takeOut(l2, 'people/p1').length === 0 && Offline.takeOut(l2, 'people/zz') === l2, '"Throw away" takes out whatever it holds; one that isn’t there changes nothing');
  // A new record thrown away while a tab is sending it
  l = Offline.claim(ops[1]([]), 'messages/m1', 'A', T).list; const msg = copy(l[0]);
  l = Offline.add(l, 'messages/m1', null, null, at);
  ok(l.length === 1 && l[0].mine === null, 'a new message thrown away while it is being sent stays on the list');
  const sentIt = Offline.takeOut(l, 'messages/m1', msg);
  ok(sentIt.length === 1 && Offline.merge(sentIt[0].before, sentIt[0].mine, { body: 'Hi' }).doc === null, '…it was sent: so it is deleted again');
  ok(Offline.mark(l, 'messages/m1', { error: 'failed' }).length === 0, '…it was refused: nothing left to do');
  // A spend: its slip photo counts as part of the change
  l = ops[2]([]); const spend = copy(l[0]);
  l = Offline.replace(l, { ...spend, slip: 'data:image/png;base64,AA' });
  ok(Offline.takeOut(l, 'pettyEntries/e1', spend).length === 1, 'a slip photo added while the spend is sent: it still waits');
  ok(Offline.takeOut(ops[3]([]), 'visits/v1', ops[3]([])[0]).length === 0, 'a visit, sent: it leaves the list');

  // A notification switch or device waits as the change itself (js/store.js pushQueue): push, and no mine
  l = Offline.claim([{ path: 'pushTo/p1', push: { m: false }, at, tries: 0 }], 'pushTo/p1', 'A', T).list; const swi = copy(l[0]);
  l = Offline.replace(l, { path: 'pushTo/p1', push: { m: false, c: false }, at, tries: 0 });
  ok(l[0].tab === 'A' && !Offline.sameWait(l[0], swi), 'a second switch while the first is sent: another change, under the same claim');
  ok(JSON.stringify(Offline.takeOut(l, 'pushTo/p1', swi)) === JSON.stringify([{ path: 'pushTo/p1', push: { m: false, c: false }, at, tries: 0 }]), '…it still waits, as it was made');
  ok(Offline.takeOut([swi], 'pushTo/p1', swi).length === 0 && Offline.mark(l, 'pushTo/p1', { error: 'failed' }, swi) === l, 'sent: it leaves the list; a refusal of the first says nothing about the second');

  // Marks
  l = ops[0]([]);
  ok(Offline.mark(l, 'blockouts/b1', { error: 'failed', reason: 'Why', tries: 1 }, l[0])[0].reason === 'Why', 'refused: marked, with the reason');
  const newer = Offline.add(l, 'blockouts/b1', null, { from: '2032-01-01' }, at);
  ok(Offline.mark(newer, 'blockouts/b1', { error: 'failed' }, l[0]) === newer, 'changed again meanwhile: the refusal was about the older change');
  ok(!Offline.add(Offline.mark(l, 'blockouts/b1', { error: 'failed' }), 'blockouts/b1', null, { from: '2033-01-01' }, at)[0].error, 'a refused change made again is tried again');
}

console.log('Speed check: reads charged per list (Offline.cost)');
{
  const ch = (n, mine = 0) => Array(n).fill(false).concat(Array(mine).fill(true));
  // After a long break, with an offline copy: the copy first, then the database's answer listing every re-stamped record
  let st = {}, t = 1e9, n = Offline.cost({ cache: true, docs: 1017, changes: ch(1017) }, st, true, t);
  n += Offline.cost({ cache: false, docs: 1017, changes: ch(1017) }, st, true, t + 3000);
  ok(n === 1017, 'a list shown from the copy and then caught up by the database counts once, not twice (1,017 not 2,034)');
  ok(Offline.cost({ cache: false, docs: 1017, changes: ch(3) }, st, true, t + 600000) === 3, 'after that, only the records that changed');
  ok(Offline.cost({ cache: false, docs: 1017, changes: ch(0, 2) }, st, true, t + 700000) === 0, 'this device’s own unsent changes are not reads');
  ok(Offline.cost({ cache: true, docs: 1017, changes: ch(5) }, st, true, t + 800000) === 0, 'answers from the copy are free');
  st = {}; n = Offline.cost({ cache: false, docs: 171, changes: ch(171) }, st, true, t);
  n += Offline.cost({ cache: false, docs: 171, changes: ch(2) }, st, true, t + 1000);
  ok(n === 173, 'no copy: the whole list from the database, then each change');
  st = {}; ok(Offline.cost({ cache: true, docs: 500, changes: ch(500) }, st, false, t) === 0
    && Offline.cost({ cache: false, docs: 500, changes: ch(4) }, st, false, t + 2000) === 4, 'back within 30 minutes: only what changed');
  st = {}; Offline.cost({ cache: true, docs: 50, changes: ch(50) }, st, true, t);
  ok(Offline.cost({ cache: false, docs: 50, changes: ch(1) }, st, true, t + 300000) === 1, 'a change long after an unchanged copy still counts');
  ok(Offline.cost({ cache: false, docs: 0, changes: [] }, {}, true, t) === 1, 'an empty list still costs one read');
  st = {}; ok(Offline.cost({ cache: false, docs: 1, changes: null }, st, true, t) === 1 && Offline.cost({ cache: false, docs: 1, changes: null, pending: true }, st, true, t + 1) === 0
    && Offline.cost({ cache: false, docs: 1, changes: null }, st, true, t + 2) === 1, 'a single document: 1 per change from the database');
}

console.log(fails ? '\n' + fails + ' FAILED' : '\nAll offline saving tests passed');
process.exit(fails ? 1 : 0);
