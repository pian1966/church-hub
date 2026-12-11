// Run: node tests/offline.test.js – saving offline (js/offline.js): which changes may wait, and the box-by-box merge. Made-up people only.
const Offline = require('../js/offline.js');
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ✓ ' : '  ✗ ') + msg); if (!cond) fails++; };

console.log('What may be changed offline (stage 1)');
ok(Offline.mayWait('assignments', { personId: 'x' }, 'me') && Offline.mayWait('messages', {}, 'me') && Offline.mayWait('leaveRequests', {}, 'me')
  && Offline.mayWait('blockouts', {}, 'me') && Offline.mayWait('eventSignups', {}, 'me'), 'roster replies, messages, leave requests, away dates, event sign-ups');
ok(Offline.mayWait('visits', { pid: 'x' }, 'me'), 'recording a pastoral visit (Store.visitSave asks this too, so nothing waits on a shared computer)');
ok(Offline.mayWait('people', { id: 'me' }, 'me') && !Offline.mayWait('people', { id: 'someone' }, 'me'), 'your own details, not someone else’s (that is stage 2)');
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
