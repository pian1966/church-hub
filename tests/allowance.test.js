// Run: node tests/allowance.test.js – database use: the allowance day, counting, the verdicts (js/allowance.js), and the counts in a usage record. Made-up data only.
'use strict';
const A = require('../js/allowance.js'), Usage = require('../js/usage.js');
let fails = 0; const ok = (c, what) => { if (!c) fails++; console.log((c ? '  ✓ ' : '  ✗ ') + what); };
const at = s => Date.parse(s), L = A.LOOKUPS, near = (a, b) => Math.abs(a - b) < 1e-6;

console.log('The allowance day (midnight in California)');
ok(A.day(at('2026-12-29T07:59:00Z')) === '2026-12-28' && A.day(at('2026-12-29T08:00:00Z')) === '2026-12-29', 'winter there: it starts again at 08:00 UTC, 10:00 in South Africa');
ok(A.day(at('2026-07-01T06:59:00Z')) === '2026-06-30' && A.day(at('2026-07-01T07:00:00Z')) === '2026-07-01', 'summer there: at 07:00 UTC, 09:00 in South Africa');
const len = d => (A.start(A.back(d, -1)) - A.start(d)) / 3600e3;
ok(len('2027-03-14') === 23 && len('2027-03-13') === 24 && len('2027-03-15') === 24, 'the day the clocks go forward has 23 hours');
ok(len('2026-11-01') === 25 && len('2026-10-31') === 24 && len('2026-11-02') === 24, 'the day they go back has 25');
ok(A.start('2027-03-14') === at('2027-03-14T08:00:00Z') && A.start('2027-03-15') === at('2027-03-15T07:00:00Z') && A.start('2026-11-02') === at('2026-11-02T08:00:00Z'), 'it starts at the right moment on both sides of each change');
ok(A.minute(at('2026-12-29T08:00:00Z')) === 0 && A.minute(at('2026-12-29T18:30:00Z')) === 630, 'minutes since it started');

console.log('A day’s counts');
const q = A.add(A.add({}, { r: 1.15, h: [1.15] }), { r: 2.15, w: 1, o: 700, h: [0, 2.15] });
ok(near(q.r, 3.3) && q.w === 1 && q.o === 700 && near(q.h[1], 2.15), 'added up');
ok(A.add({ o: 700 }, { o: 900 }).o === 700 && A.add({ o: 700 }, { o: 90 }).o === 90, 'the first time it ran out is kept');
const sent = A.whole(q); ok(JSON.stringify(sent) === JSON.stringify({ r: 3, w: 1, h: [1, 2, 0, 0, 0, 0, 0, 0], o: 700 }), 'only whole numbers are sent');
A.less(q, sent); ok(near(q.r, 0.3) && q.w === 0 && A.whole(q) === null, 'what was sent is taken off, the rest waits, and nothing is sent twice (nor the time it ran out)');
ok(A.whole({ r: 0.5 }) === null && A.whole({}) === null, 'nothing whole yet: nothing to send');

console.log('In the usage record');
const c = { id: 'p1', today: '2026-12-29', now: '2026-12-29T10:00:00Z', version: '0.165.1', platform: 'browser' };
let rec = Usage.merge(null, { '2026-12-28': { q: { r: 100, w: 2, h: [100, 0, 0, 0, 0, 0, 0, 0], email: 'x@example.com' } }, '2026-12-29': { n: 1, v: { people: 1 }, q: { r: 5, o: 60 } } }, c);
ok(rec.days['2026-12-28'].q.r === 100 && rec.days['2026-12-28'].q.x === '0.165.1' && rec.days['2026-12-29'].q.o === 60 && !JSON.stringify(rec).includes('@'), 'the counts go with the day and the version, and nothing else does');
rec = Usage.merge(rec, { '2026-12-28': { q: { r: 11, h: [0, 11] } } }, Object.assign({}, c, { version: '0.166.0' }));
ok(rec.days['2026-12-28'].q.r === 111 && rec.days['2026-12-28'].q.h.join() === '100,11,0,0,0,0,0,0' && rec.days['2026-12-29'].q.r === 5 && rec.days['2026-12-29'].q.x === '0.165.1', 'a second device adds to them');
ok(rec.days['2026-12-28'].n === 0 && Usage.active([rec], '2026-12-29', 7) === 1 && Usage.daily([rec], '2026-12-29', 2)[0].n === 0, 'a day with counts only is not a day on which the app was opened');
let long = null; for (let i = 60; i >= 0; i--) { const d = A.back('2026-12-29', i); long = Usage.merge(long, { [d]: { n: 1, v: {}, q: { r: 9, h: [9] } } }, Object.assign({}, c, { today: d })); }
long = Usage.merge(long, { '2026-12-30': { q: { r: 1 } } }, c);
ok(Object.keys(long.days).length === 35 && !!long.days['2026-12-30'] && !long.days['2026-12-01'].q.h && !!long.days['2026-12-20'].q.h, 'never more than 35 days (the rules allow no more), also when Google’s day is ahead of the church’s; the hours for two weeks');
ok(Usage.merge(null, { '2026-12-28': { n: 2, v: {} } }, c).days['2026-12-28'].q === undefined, 'no counts: none made up');

console.log('Counting round the database');
/** A stand-in for Firestore: listeners answered by hand. */
function world(over) {
  const got = { r: 0, w: 0, d: 0, a: 0, f: 0 }, w = { got, outs: 0, on: true, full: true, pays: true, ls: [], open: [] };
  const m = A.meter(Object.assign({ spend: x => Object.keys(x).forEach(k => { got[k] = (got[k] || 0) + x[k]; }), over: () => w.outs++, online: () => w.on, full: () => w.full, pays: () => w.pays, open: l => { w.open = l; } }, over));
  const ref = isDoc => ({ get: () => w.answer(), onSnapshot(...a) { w.ls.push(a.filter(f => typeof f === 'function')); return () => { w.stopped = true; }; }, where() { return ref(); }, set: () => w.save(), delete: () => w.save(), ...(isDoc ? {} : { doc: () => ref(true) }) });
  const fs = { doc: () => ref(true), collection: () => ref(), batch: () => ({ set() {}, delete() {}, update() {}, commit: () => w.save() }),
    runTransaction: async fn => { for (let i = 0; i < (w.tries || 1); i++) await fn({ get: r => r.get(), set() {}, delete() {} }); return w.save(); } };
  w.answer = () => Promise.resolve(snap(3)); w.save = () => Promise.resolve();
  w.m = m; w.fs = (k, ...a) => m.wrap(k, fs[k], fs, a);
  w.is = (r, looks, what) => ok(near(got.r, r + looks * L), what + ' (' + r + ' records, ' + looks + ' look-ups' + (near(got.r, r + looks * L) ? '' : '; got ' + got.r) + ')');
  return w;
}
const docs = (n, own) => Array.from({ length: n }, (_, i) => ({ id: 'd' + i, metadata: { hasPendingWrites: !!own } }));
const snap = (n, o = {}) => ({ docs: docs(n), docChanges: () => (o.changed || docs(n)).map(doc => ({ type: 'added', doc })), metadata: { fromCache: !!o.cache, hasPendingWrites: !!o.own } });
const wait = () => new Promise(r => setTimeout(r, 5));
(async () => {
  let w = world(); await w.fs('collection', 'people').get(); await wait(); w.is(3, 1, 'a list asked for once');
  w = world(); w.answer = () => Promise.resolve(snap(0)); await w.fs('collection', 'people').where('a', '==', 1).get(); await wait(); w.is(1, 1, 'an empty answer costs one');
  w = world(); w.answer = () => Promise.resolve(snap(9, { cache: true })); await w.fs('collection', 'people').get({ source: 'cache' }); await wait(); w.is(0, 0, 'the copy on the device costs nothing');
  w = world(); w.answer = () => Promise.reject(Object.assign(new Error('x'), { code: 'resource-exhausted' })); await w.fs('doc', 'a/b').get().catch(() => {}); await wait(); ok(w.outs === 1 && w.got.r === 0, 'refused because the allowance ran out: noted, and not counted as a read');

  w = world(); let seen = 0; let off = w.fs('collection', 'people').onSnapshot(() => seen++, () => {}); w.is(1, 1, 'a question that stays open: one at once');
  w.ls[0][0](snap(500, { cache: true })); w.is(500, 1, 'after a long time away the whole list, though the screen has it from the copy first');
  w.ls[0][0](snap(500, { changed: docs(2) })); w.is(500, 1, '…and the database’s own answer is part of that'); ok(w.got.f === 500 && seen === 2, '…noted as a big download; the app had both answers');
  w.ls[0][0](snap(500, { changed: docs(1) })); w.is(501, 2, 'a change that arrives later: one, and a look-up');
  w.ls[0][0](snap(500, { changed: docs(1, true), own: true })); w.ls[0][0](snap(500, { changed: docs(1) })); w.is(502, 3, 'this device’s own save comes back once, not twice');
  w.m.again(false); w.is(503, 4, 'the connection was gone for a moment: the question is asked again');
  w.ls[0][0](snap(500, { changed: [] })); w.m.again(true); w.is(1003, 5, 'gone for more than 30 minutes: the whole answer again'); off(); ok(w.stopped && w.m.questions() === 0 && w.open.length === 0, 'and it stops');
  w = world(); w.full = false; w.fs('collection', 'people').onSnapshot({ includeMetadataChanges: true }, () => {}, () => {}); w.ls[0][0](snap(500, { cache: true })); w.ls[0][0](snap(500, { changed: docs(4) })); w.is(4, 1, 'back within 30 minutes: only what changed');
  w = world(); w.pays = false; w.fs('collection', 'people').onSnapshot(() => {}, () => {}); w.ls[0][0](snap(500)); w.ls[0][0](snap(500, { changed: docs(1) })); w.is(0, 0, 'another tab on this device has the same question open: that tab counts it');
  w = world(); w.on = false; w.fs('collection', 'people').onSnapshot(() => {}, () => {}); w.ls[0][0](snap(500, { cache: true })); w.is(0, 0, 'without internet nothing is counted'); w.on = true; w.m.again(true); w.is(500, 1, '…until it is back');
  w = world(); w.fs('collection', 'people').onSnapshot(() => {}, () => {}); w.ls[0][1](Object.assign(new Error('x'), { code: 'resource-exhausted' })); ok(near(w.got.r, 0) && w.outs === 1 && w.got.a === 0, 'an open question refused because the allowance ran out is taken off again');
  const used = () => Object.assign(new Error('Quota exceeded.'), { code: 'resource-exhausted' });
  w = world(); w.fs('collection', 'people').onSnapshot(() => {}, () => {}); w.ls[0][0](snap(500, { cache: true })); w.ls[0][1](used());
  ok(near(w.got.r, 0) && w.got.a === 0 && w.got.f === 0 && w.outs === 1, 'opened on a used-up day after a long time away: the screen had the whole list from the copy, the database refused, and nothing is counted');
  const clock = Date.now; w = world(); w.fs('collection', 'people').onSnapshot(() => {}, () => {}); w.ls[0][0](snap(500, { cache: true }));
  Date.now = () => clock() + 3 * 60000; w.ls[0][1](used()); Date.now = clock;
  w.is(500, 1, 'the allowance runs out long after a question was asked and answered: what it cost then stays counted'); ok(w.outs === 1 && w.got.f === 500, '…and that it ran out is noted');

  w = world(); let go; w.save = () => new Promise(r => { go = r; }); w.fs('doc', 'a/b').set({}); await wait(); ok(w.got.w === 0, 'a save that waits for the signal isn’t counted yet'); go(); await wait(); ok(w.got.w === 1, '…but once, when the database has it');
  w = world(); const b = w.fs('batch'); b.set({}); b.update({}); b.delete({}); await b.commit(); await wait(); ok(w.got.w === 2 && w.got.d === 1 && near(w.got.r, L), 'a batch: one for each record, one look-up');
  w = world(); w.tries = 2; await w.fs('runTransaction', tx => tx.get(w.fs('doc', 'a/b')).then(() => tx.set({}))); await wait(); ok(w.got.w === 1 && near(w.got.r, 2 * 3 + 3 * L), 'a transaction that had to start over: read twice, saved once');
  w = world(); w.save = () => Promise.reject(new Error('no')); await w.fs('doc', 'a/b').set({}).catch(() => {}); await wait(); ok(w.got.w === 0, 'a refused save isn’t one');
  w = world({ spend: () => { throw new Error('broken'); } }); const warn = console.warn; console.warn = () => {}; seen = 0; w.fs('collection', 'people').onSnapshot(() => seen++, () => {}); w.ls[0][0](snap(1)); console.warn = warn; ok(seen === 1, 'a mistake in the counting never keeps an answer from the app');

  console.log('What it says');
  const now = at('2026-12-29T18:00:00Z'), today = '2026-12-29';
  const person = (id, days, o = {}) => ({ id, version: o.version || '1.0.0', days: Object.fromEntries(days.map((r, i) => [A.back(today, i), r === null ? { n: 1, v: {} } : { n: 1, v: {}, q: Object.assign({ r, h: [r] }, typeof o.q === 'function' ? o.q(r, i) : o.q) }])) });
  const people = (n, days, o) => Array.from({ length: n }, (_, i) => person('p' + i, days, o));
  const flat = r => Array(10).fill(r);
  let l = A.look([], now); ok(l.level === 'little' && l.steps.join() === 'wait' && l.days.length === 14 && l.cause === null && l.busiest === null, 'nothing recorded: no verdict');
  l = A.look(people(5, [900, 900, 900]), now); ok(l.level === 'little' && l.full === 2 && !l.cause, 'two whole days: too early to say, and no cause given');
  l = A.look(people(5, [900, 900, 900, 900]), now); ok(l.level === 'ok' && l.ordinary === 4500 && l.steps.join() === 'nothing', 'three whole days, well below: enough, nothing to do');
  l = A.look(people(2, flat(900)).concat(Array.from({ length: 3 }, (_, i) => person('o' + i, [null, null, null, null]))), now); ok(l.level === 'little' && l.older === 3 && l.counted === 2, 'most people’s apps are an older version: counted as such, never as zero, and no verdict');
  l = A.look(people(3, flat(900)).concat(person('o', [null])), now); ok(l.level === 'ok' && l.older === 1, 'a few older ones: a verdict, and how many aren’t counted');
  l = A.look(people(5, [1000, 9000, 1000, 1000, 1000]), now); ok(l.level === 'near' && l.busiest.r === 45000 && l.busiest.date === '2026-12-28' && l.steps.length === 1, 'the busiest day above 80%: close');
  l = A.look(people(5, flat(6200)), now); ok(l.level === 'near' && l.ordinary === 31000, 'an ordinary day above 60%: close');
  l = A.look(people(5, flat(11000), { q: (r, i) => (i === 2 ? { o: 600 } : i === 3 ? { o: 500 } : {}) }), now); ok(l.level === 'out' && l.outs.length === 2 && l.outs[1].o === 600 && l.outs[1].date === '2026-12-27' && l.steps.includes('plan') && l.steps.length === 2, 'it ran out this week: said so, with the days and the times, and two steps');
  l = A.look([person('p', [100], { q: { o: 60 } })], now); ok(l.level === 'out', 'that it ran out is said, however little else is known');
  l = A.look(people(5, flat(900), { q: (r, i) => (i === 9 ? { o: 600 } : {}) }), now); ok(l.level === 'better', 'it ran out, but not in the last week');
  l = A.look(people(4, flat(500)).concat(person('big', flat(20000), { q: r => ({ a: r * 0.3 }) })), now); ok(l.cause.kind === 'person' && l.cause.id === 'big' && l.cause.why === 'returns' && l.steps[0] === (l.level === 'ok' ? 'nothing' : 'tabs'), 'one person’s app stands out: it asks again and again');
  l = A.look(people(4, flat(500)).concat(person('big', flat(45000), { q: r => ({ f: r * 0.8 }) })), now); ok(l.level === 'near' && l.cause.why === 'downloads' && l.steps[0] === 'signout', '…or downloads everything again');
  l = A.look(people(9, flat(500), { q: { x: '2.0.0' } }).concat(...['x1', 'x2', 'x3'].map(id => person(id, flat(6000), { q: { x: '1.0.0' } }))), now); ok(l.cause.kind === 'version' && l.cause.id === '1.0.0' && l.versions[0].people === 3, 'a version that few people have stands out');
  l = A.look(people(9, flat(900), { q: r => ({ f: r * 0.6 }) }), now); ok(l.cause.kind === 'downloads', 'big downloads everywhere');
  l = A.look(people(9, flat(900)), now); ok(l.cause.kind === 'many', 'spread over everyone: nothing stands out');
  l = A.look(people(2, flat(900), { q: { l: 2, w: 9000 } }), now); ok(l.also.join() === 'w,l' && l.steps.join() === 'links', 'saves and sign-in links have limits of their own');
  const moved = { id: 'm', version: '1.0.0', days: { [today]: { n: 1, v: {}, q: { r: 10, x: '3.0.0' } }, [A.back(today, 2)]: { n: 1, v: {}, q: { r: 20, x: '2.0.0' } }, [A.back(today, 1)]: { n: 1, v: {}, q: { r: 30, x: '2.0.0' } } } };
  l = A.look([moved], now); ok(l.people[0].version === '3.0.0' && l.people[0].r === 60 && l.versions.map(v => v.version + ' ' + v.r).join() === '2.0.0 50,3.0.0 10', 'someone who updated this week: the version beside their name is the one they have now, in whatever order the days are kept; each day’s reads stay with the version of that day');
  l = A.look(people(1, [100, 50]), now); ok(A.climb(l.days[13], now).length === 4 && A.climb(l.days[12], now).length === 8 && A.climb({ h: null }, now) === null, 'the climb: today only up to now');
  const demo = Usage.demo(Array.from({ length: 60 }, (_, i) => ({ id: 'q' + i, category: 'Church Partner' })), today, now, '0.164.0'); l = A.look(demo, now);
  ok(l.level !== 'little' && l.outs.length === 1 && l.older > 0 && l.busiest.r < 90000, 'the demo has something to show');
  ok(l.people.length > 2 && l.people.every(p => { const r = demo.find(x => x.id === p.id), k = Object.keys(r.days).filter(d => r.days[d].q && d > A.back(today, 7)).sort().pop(); return p.version === r.days[k].q.x; }) && l.versions.reduce((n, v) => n + v.r, 0) === l.people.reduce((n, p) => n + p.r, 0),
    '…and in it the version beside each name is that of their newest day, and the versions add up to the same reads as the people');

  console.log('Why everything was downloaded again');
  {
  let q = A.add(A.add({}, { y: { s: 1 } }), { r: 3, y: { s: 1, n: 1, zz: 4, x: 2 } }); ok(JSON.stringify(q.y) === '{"s":2,"n":1}', 'counted by reason; only the eight letters');
  let w = A.whole(q); ok(JSON.stringify(w) === '{"r":3,"y":{"s":2,"n":1}}' && JSON.stringify(A.whole({ y: { d: 1 } })) === '{"y":{"d":1}}' && A.whole({ y: {} }) === null && A.whole({ y: { s: 0 } }) === null, 'it goes with the day’s counts, also alone; nothing that is 0');
  A.add(q, { y: { s: 1, v: 1 } }); A.less(q, w); ok(JSON.stringify(q.y) === '{"s":1,"v":1}', 'what was sent is taken off; what came meanwhile waits on'); A.less(q, A.whole(q)); ok(!('y' in q) && A.whole(q) === null, '…until nothing waits');
  ok(JSON.stringify(A.tidy({ r: 1, y: { s: 5000, a: 1.9, w: -3, n: 'x', zz: 9, v: 0 } })) === '{"r":1,"y":{"a":1,"s":999}}' && JSON.stringify(A.tidy({ r: 1, y: 'x' })) === '{"r":1}' && A.tidy({ y: { q: 1 } }) === null, 'as it is kept: whole numbers, at most 999, no other letters');
  ok(A.FULLS.join('') === 'vcasrdwn', 'the eight reasons, in the order in which the first that fits is taken');
  const u = Usage.merge({ days: { [today]: { n: 1, v: {}, q: { r: 5, y: { s: 1 } } } } }, { [today]: { n: 0, v: {}, q: { r: 2, y: { s: 1, a: 1 } } } }, { id: 'p1', today, now: '2026-12-29T18:00:00Z', version: '1.0.0' }); ok(JSON.stringify(u.days[today].q.y) === '{"a":1,"s":2}', 'in the person’s usage record: added to what is there');
  const y = (id, l) => ({ id, version: '1.0.0', days: Object.fromEntries(l.map((v, i) => [A.back(today, i), { n: 1, v: {}, q: Object.assign({ r: 10 }, v && { y: v }) }])) });
  l = A.look([y('p1', [{ s: 2 }, null, { s: 1 }]), y('p2', [{ n: 1 }, null, null, null, null, null, null, { a: 9 }]), y('p3', [null])], now);
  ok(JSON.stringify(l.fulls) === '{"today":{"n":3,"by":{"s":2,"n":1}},"week":{"n":4,"by":{"s":3,"n":1}}}', 'everyone together: today, and the last 7 days');
  const of = id => JSON.stringify(l.people.find(p => p.id === id).fulls); ok(of('p1') === '{"n":3,"by":{"s":3}}' && of('p2') === '{"n":1,"by":{"n":1}}' && of('p3') === '{"n":0,"by":{}}', '…and each person’s own last 7 days');
  l = A.look([], now); ok(l.fulls.today.n === 0 && l.fulls.week.n === 0, 'nothing recorded: none');
  }
  console.log(fails ? fails + ' failed' : 'All passed'); process.exit(fails ? 1 : 0);
})();
