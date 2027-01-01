// Run: node tests/history.test.js – Undo and Version history rules (js/history.js). Made-up data only.
const History = require('../js/history.js');
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ✓ ' : '  ✗ ') + msg); if (!cond) fails++; };
const who = { id: 'u1', name: 'Test Person' };
const P = (extra) => Object.assign({ id: 'p1', firstName: 'Ann', lastName: 'Example', details: { email: 'ann@example.test', cell: '000' }, updatedAt: '2026-11-01 08:00' }, extra);

console.log('What changed');
{
  ok(History.changed(P(), P({ updatedAt: 'later' })).length === 0, 'updatedAt alone is not a change');
  ok(History.changed(P(), P({ firstName: 'Anne' })).join() === 'firstName', 'a changed field');
  ok(History.changed(P(), P({ details: { email: 'new@example.test', cell: '000' } })).join() === 'details.email', 'one level into details');
  ok(History.changed(P(), P({ medical: 'x' })).length === 0, 'private fields are never compared');
  ok(History.changed(P({ tags: ['a', 'b'] }), P({ tags: ['a', 'b'] })).length === 0, 'equal arrays are equal');
  ok(History.changed(P(), P({ details: { cell: '000', email: 'ann@example.test' } })).length === 0, 'key order does not matter');
  ok(History.changed(P(), P({ keyDates: [], nickname: '', inDirectory: true, appRole: 'member' })).length === 0, 'empty values and worked-out fields are not changes');
}

console.log('Making a version');
{
  const e = History.entry('people', P(), P({ firstName: 'Anne' }), who, '2026-11-25 10:00');
  ok(e && e.kind === 'edit' && e.rid === 'p1' && e.fields.join() === 'firstName' && e.by === 'u1', 'an edit');
  ok(e.before.firstName === 'Ann' && e.after.firstName === 'Anne', 'keeps before and after');
  ok(History.entry('people', P(), P(), who, '2026-11-25 10:00') === null, 'nothing changed, nothing kept');
  ok(History.entry('audit', null, { id: 'x' }, who, '2026-11-25 10:00') === null, 'collections without history are skipped');
  ok(History.entry('people', null, P(), who, '2026-11-25 10:00').kind === 'add', 'an addition');
  ok(History.entry('people', P(), null, who, '2026-11-25 10:00').kind === 'remove', 'a removal');
  const m = History.entry('people', P({ medical: 'secret', photo: 'data:x' }), P({ medical: 'secret', photo: 'data:x', firstName: 'B' }), who, '2026-11-25 10:00');
  ok(!('medical' in m.before) && !('photo' in m.after), 'medical notes and the photo are never copied into a version');
}

console.log('Saving as you type becomes one version');
{
  const a = History.entry('people', P(), P({ firstName: 'An' }), who, '2026-11-25 10:00', 'h1');
  const b = History.entry('people', P({ firstName: 'An' }), P({ firstName: 'Anne' }), who, '2026-11-25 10:04');
  const m = History.merge(a, b);
  ok(m.id === 'h1' && m.before.firstName === 'Ann' && m.after.firstName === 'Anne' && m.at === '2026-11-25 10:04', 'same person, within 10 minutes: one version from the first before to the last after');
  const late = History.entry('people', P({ firstName: 'An' }), P({ firstName: 'Anne' }), who, '2026-11-25 10:30');
  ok(History.merge(a, late) === late, 'later than 10 minutes: kept apart');
  const other = History.entry('people', P({ firstName: 'An' }), P({ firstName: 'Anne' }), { id: 'u2', name: 'Other' }, '2026-11-25 10:02');
  ok(History.merge(a, other) === other, 'a different person: kept apart');
  const back = History.entry('people', P({ firstName: 'An' }), P(), who, '2026-11-25 10:03');
  ok(History.merge(a, back) === null, 'changed and changed back: nothing to keep');
  const rm = History.entry('people', P(), null, who, '2026-11-25 10:01');
  ok(History.merge(a, rm) === rm, 'a removal is never folded into an edit');
}

console.log('Listing and clearing out');
{
  const es = [
    { id: 'a', c: 'people', rid: 'p1', at: '2026-11-20 09:00' }, { id: 'b', c: 'people', rid: 'p1', at: '2026-11-25 09:00' },
    { id: 'c', c: 'families', rid: 'p1', at: '2026-11-26 09:00' }, { id: 'd', c: 'people', rid: 'p2', at: '2026-11-27 09:00' }];
  ok(History.forRecord(es, 'people', 'p1').map(e => e.id).join() === 'b,a', 'one record, newest first, not another collection or record');
  ok(History.cutoff('2026-11-25 10:00') === '2026-08-27 10:00', '90 days back, written the same way');
  const mixed = [{ id: 'old', c: 'people', rid: 'p1', at: '2026-08-27 09:59' }, { id: 'edge', c: 'people', rid: 'p1', at: '2026-08-27 10:00' }, { id: 'new', c: 'people', rid: 'p1', at: '2026-11-20 09:00' }];
  ok(History.prune(mixed, '2026-11-25 10:00').join() === 'old', 'older than 90 days goes; the rest stays');
  const busy = []; for (let i = 0; i < 55; i++) busy.push({ id: 'b' + i, c: 'people', rid: 'busy', at: '2026-11-20 ' + String(Math.floor(i / 60)).padStart(2, '0') + ':' + String(i % 60).padStart(2, '0') });
  ok(History.prune(busy, '2026-11-25 10:00').sort().join() === 'b0,b1,b2,b3,b4', 'a busy record keeps its newest 50');
}

console.log('Putting a version back');
{
  const edit = History.entry('people', P(), P({ firstName: 'Wrong' }), who, '2026-11-25 10:00');
  let r = History.restore(P({ firstName: 'Wrong' }), edit);
  ok(r.action === 'put' && r.record.firstName === 'Ann' && r.record.id === 'p1' && !r.newer, 'an edit goes back to before');
  r = History.restore(P({ firstName: 'Wrong', details: { email: 'someone@else.test', cell: '000' } }), edit);
  ok(r.newer, 'if the record changed again since, the screen is told');
  const rm = History.entry('people', P(), null, who, '2026-11-25 10:00');
  r = History.restore(null, rm);
  ok(r.action === 'put' && r.record.firstName === 'Ann' && !r.newer, 'a deleted record comes back');
  const add = History.entry('people', null, P(), who, '2026-11-25 10:00');
  ok(History.restore(P(), add).action === 'remove', 'undoing an addition takes it out');
  ok(History.restore(null, add).action === 'none', 'already gone: nothing to do');
  const two = History.entry('people', P(), P({ firstName: 'Zed', details: { email: 'z@example.test', cell: '999' } }), who, '2026-11-25 10:00');
  r = History.restore(P({ firstName: 'Zed', details: { email: 'z@example.test', cell: '999' } }), two, ['details.cell']);
  ok(r.record.details.cell === '000' && r.record.details.email === 'z@example.test' && r.record.firstName === 'Zed', 'just one field goes back');
  r = History.restore(P({ firstName: 'Wrong', medical: 'kept' }), edit);
  ok(r.record.medical === 'kept', 'private parts are left as they are now');
  const made = Object.assign({}, edit, { before: P({ firstName: 'Ann', category: 'Staff', mobile: '011' }) });
  r = History.restore(P({ firstName: 'Wrong', category: 'Church Partner', mobile: '022' }), made);
  ok(r.record.firstName === 'Ann' && r.record.category === 'Church Partner' && r.record.mobile === '022', 'going back to an edit puts back only what that change changed – nothing else slips in');
  ok(History.restore(P(), Object.assign({}, edit, { fields: [] })).action === 'none', 'an edit that names nothing changes nothing');
}

console.log('Undo on this device');
{
  History.undoClear();
  const e1 = History.entry('people', P(), P({ firstName: 'B' }), who, '2026-11-25 10:00');
  const e2 = History.entry('people', P(), P({ firstName: 'C' }), who, '2026-11-25 10:05');
  History.undoPush(e1, 1000); History.undoPush(e2, 2000);
  ok(History.undoPeek(3000) === e2 && History.undoSize() === 2, 'the latest change is offered');
  ok(History.undoPop() === e2 && History.undoPeek(3000) === e1, 'then the one before');
  ok(History.undoPeek(1000 + 31 * 60000) === null, 'after 30 minutes it is no longer offered');
  History.undoClear(); History.undoPush(e1, 1); History.undoPush(Object.assign({}, e1, { at: 'later' }), 2);
  ok(History.undoSize() === 1 && History.undoPeek(3).at === 'later', 'a version that grew replaces itself, so one Undo takes back all of it');
  History.undoClear(); for (let i = 0; i < 30; i++) History.undoPush(Object.assign({}, e1, { id: 'u' + i }), 1);
  ok(History.undoSize() === 20, 'only the last 20 are kept');
  History.undoClear();
  // Happy to cover (T8a-2, F3): a person can never put themselves back on, so a change that names serveDouble is undone only by the church office
  const off = History.entry('people', P({ serveDouble: true }), P({ serveDouble: false }), who, '2026-11-25 11:00');
  ok(History.mayUndo(off, true) && !History.mayUndo(off, false), 'a change to happy to cover: Undo for an Administrator or a Pastor, never for anyone else');
  ok(History.mayUndo(e1, false) && History.mayUndo(History.entry('people', P(), P({ serveMany: true }), who, '2026-11-25 11:00'), false), '…every other change of a person’s, “more than one service a day” too, as before');
  ok(History.mayUndo(History.entry('positions', { id: 'x', name: 'A', serveDouble: true }, { id: 'x', name: 'B' }, who, '2026-11-25 11:00'), false) && !History.mayUndo(null, true), '…only a person’s record counts');
  const mobile = History.entry('people', P({ serveDouble: true }), P({ serveDouble: true, mobile: '099' }), who, '2026-11-25 11:00');
  History.undoPush(e1, 1); History.undoPush(mobile, 2);
  const grown = History.merge(mobile, History.entry('people', P({ serveDouble: true, mobile: '099' }), P({ serveDouble: false, mobile: '099' }), who, '2026-11-25 11:04'));
  ok(grown.id === mobile.id && !History.mayUndo(grown, false), 'their own correction, then taking themselves off minutes later: one version, which they may not undo');
  History.undoDrop(grown.id);
  ok(History.undoSize() === 1 && History.undoPeek(3) === e1, '…so that entry leaves the Undo list too (nothing is left that would try to put them back); the one before stays');
  History.undoDrop('nothing'); ok(History.undoSize() === 1, '…and dropping a version that isn’t there changes nothing');
  History.undoClear();
}

console.log('The Council’s list of certificates still to give has no Undo (membership-accepted)');
{
  const B = (extra) => Object.assign({ id: 'cc', name: 'Church Council', open: false, memberIds: ['p1'] }, extra), one = [{ personId: 'p9', name: 'Jason Naidoo', on: '2026-12-24' }];
  const make = (a, b, c) => History.entry(c || 'leaderBodies', a, b, who, '2026-12-24 10:00');
  ok(!History.mayUndo(make(B({ certs: one }), B()), true) && !History.mayUndo(make(B(), B({ certs: one })), true), 'a name added or taken off by the app: no Undo, for the church office either (it would put the name back)');
  ok(History.mayUndo(make(B(), B({ name: 'Council' })), true) && History.mayUndo(make(B(), B({ memberIds: ['p1', 'p2'] })), true) && History.mayUndo(make(null, B()), true), 'a change somebody made to the group: Undo as before');
  ok(History.mayUndo(make(B(), B({ certs: one }), 'groups'), true), '…and only on a leadership group');
}

console.log('A Service plan has no Undo, and an Undo of its service never touches it (order-undo)');
{
  const V = (extra) => Object.assign({ id: 's1', date: '2031-01-05', time: '09:30', name: 'Morning service' }, extra);
  const make = (a, b, min, by) => History.entry('services', a, b, by || who, '2026-12-24 10:' + (min < 10 ? '0' : '') + min, 'v' + min);
  const A = [{ id: 'i1', kind: 'song', t: 'Old song' }], B = [{ id: 'i1', kind: 'song', t: 'New song' }], ready = { at: 5, by: 'u1' };
  const save = make(V(), V({ order: A }), 0), send = make(V({ order: A }), V({ order: A, orderOk: ready, orderLog: [] }), 3);
  ok(!History.mayUndo(save, true) && !History.mayUndo(send, true) && !History.mayUndo(History.merge(save, send), true), 'Save, Send, and the two joined: no Undo, for the church office either');
  const tell = make(V({ order: A, orderOk: ready }), V({ order: B, orderOk: ready, orderLog: [{ id: 'i1', c: 't' }] }), 5);
  ok(!History.mayUndo(tell, true) && !History.mayUndo(Object.assign({}, tell, { fields: ['orderLog'] }), true) && !History.mayUndo(Object.assign({}, tell, { fields: ['orderOk'] }), true), 'Tell the people serving: no Undo; the green light or the change log alone neither');
  ok(History.merge(save, send).id === save.id && History.merge(save, send).after.orderOk.at === 5, '…and the versions are still kept, joined as before');
  const time = make(V({ order: A }), V({ order: A, time: '10:00' }), 1), off = make(V({ order: A }), V({ order: A, cancelled: true, cancelReason: 'Storm' }), 1), date = make(V({ order: A }), V({ order: A, date: '2031-01-06' }), 1);
  ok([time, off, date].every(e => History.mayUndo(e, false)), 'only the date, the time or a cancellation: Undo as before');
  // The people serving were told the new time: an Undo would leave them with a time that isn't true
  ok(!History.mayUndo(time, true, { known: { time: '11:00', venue: '', told: true } }) && History.mayUndo(time, true, { known: { time: '10:00', venue: '' } }) && History.mayUndo(off, true, { known: { time: '11:00', venue: '', told: true } }), 'a new time the people serving were told: no Undo; not told: Undo as before');
  ok(!History.mayUndo(time, true, { known: { time: '', venue: '' } }), '…nor when only some of them could be told');
  ok(History.NOISE.indexOf('known') >= 0, '…and what they were told never goes into a version, nor back with an Undo');
  ok(History.mayUndo(Object.assign({}, save, { c: 'events' }), false), '…and only a service has a plan: the same word on another record changes nothing');
  let r = History.restore(V({ order: B, orderOk: ready, time: '10:00' }), time);
  ok(r.record.time === '09:30' && r.record.order[0].t === 'New song' && r.record.orderOk.at === 5, 'undoing the time puts back the time only: a plan saved since stays');
  // Joining within 10 minutes
  const after = make(V({ order: A }), V({ order: A, cancelled: true }), 4);
  ok(History.merge(save, after) === after && History.mayUndo(after, false), 'a plan saved, then the service cancelled minutes later: kept apart, so the cancellation keeps its Undo');
  r = History.restore(V({ order: A, cancelled: true }), after);
  ok(!r.record.cancelled && r.record.order[0].t === 'Old song', '…which leaves the plan as it is');
  const plan2 = make(V({ order: A, time: '10:00' }), V({ order: B, time: '10:00' }), 4);
  ok(History.merge(time, plan2) === plan2, 'the time changed, then the plan saved: kept apart too');
  const venue = make(V({ order: B, time: '10:00' }), V({ order: B, time: '10:00', venue: 'Hall' }), 6);
  ok(History.merge(time, venue) === venue, 'the time, then the venue, with somebody else’s plan saved in between: kept apart…');
  r = History.restore(V({ order: B, time: '10:00', venue: 'Hall' }), venue);
  ok(r.record.order[0].t === 'New song' && !r.record.venue && r.record.time === '10:00', '…so the Undo never puts the older plan back over the newer one');
  const venue2 = make(V({ order: A, time: '10:00' }), V({ order: A, time: '10:00', venue: 'Hall' }), 6);
  ok(History.merge(time, venue2).id === time.id, 'the time, then the venue, with no plan in between: one version, as before');
  const add = History.entry('services', null, V(), who, '2026-12-24 10:00', 'a1');
  ok(History.mayUndo(add, true, V()) && History.mayUndo(add, true, V({ order: [] })) && !History.mayUndo(add, true, V({ order: A })), 'a service just added can be taken out again, until it has a plan');
}

console.log('Words');
{
  ok(History.fieldLabel('details.homePhone') === 'Home phone', 'field label');
  ok(History.fieldLabel('serveMany') === 'More than one service a day' && History.fieldLabel('serveDouble') === 'Happy to cover', 'the two roster boxes have plain words (roster-conflicts-design.md)');
  ok(History.listFields(['firstName', 'details.email']) === 'First name and Email', 'two fields');
  ok(History.listFields(['a', 'b', 'c', 'd', 'e']) === 'A, B, C and 2 more', 'many fields');
}

console.log(fails ? '\n' + fails + ' FAILED' : '\nAll passed');
process.exit(fails ? 1 : 0);
