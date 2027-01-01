/* Tests for js/order.js – the order of a service. Made-up people only. Run: node tests/order.test.js */
'use strict';
const O = require('../js/order.js');
let fails = 0;
function ok(c, what) { if (!c) { fails++; console.log('  ✗ ' + what); } else console.log('  ✓ ' + what); }
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const kinds = o => o.map(x => x.k).join();

console.log('An order as it may be kept');
const long = O.clean([{ id: 'a', k: 'song', t: ' Amazing \n Grace ' + 'x'.repeat(100), m: 500, name: 'n'.repeat(70), ref: 'r'.repeat(70), note: 'one\r\ntwo ' + 'y'.repeat(400), key: 'F#m', song: 's1', colour: 'red', team: 'yes' }])[0];
ok(long.t.length === 80 && long.t.startsWith('Amazing Grace x') && long.m === 180 && long.name.length === 60 && long.ref.length === 60 && long.note.length === 300 && long.note.startsWith('one\ntwo'), 'texts and minutes are cut to their limits; only a note keeps its lines');
ok(!('colour' in long) && !('team' in long) && long.key === 'F#m' && long.song === 's1', 'boxes we do not know are dropped; team only when it is true');
const odd = O.clean([{ id: 'a', k: 'dance', m: -3 }, { id: 'a', k: 'constructor', m: 'x' }, { k: 'song', m: '4.6' }, null, 'text', ['x'], { id: '__proto__' }]);
ok(odd.length === 4 && odd.every(x => x.id && !('undefined' in x)) && new Set(odd.map(x => x.id)).size === 4 && odd[0].id === 'a', 'every item has an id of its own; the first keeps a double one');
ok(kinds(odd) === 'other,other,song,other' && odd.map(x => x.m).join() === '0,0,5,0', 'an unknown kind is Other; minutes are whole and never below 0');
ok(O.clean(Array.from({ length: 50 }, () => ({ k: 'song' }))).length === 40 && same(O.clean(null), []) && same(O.clean({ a: 1 }), []), 'at most 40 items; something that is not a list is no order');
ok(same(O.clean([{ id: 'a', pos: 'p', who: 'w', name: 'n' }])[0], { id: 'a', k: 'other', t: '', m: 0, pos: 'p' }) && O.clean([{ who: 'w', name: 'n' }])[0].name === undefined, 'one answer to who leads: the position, else the person, else the typed name; empty boxes are left out');
ok(!/[\uD800-\uDBFF]$/.test(O.clean([{ t: 'x'.repeat(79) + '😀' }])[0].t), 'never half an emoji');
ok(same(O.clean([long]), [long]), 'cleaning twice changes nothing');

console.log('Draft or sent');
const items = [{ id: 'w', k: 'welcome', m: 5, pos: 'pos-host' }, { id: 's1', k: 'song', m: 4, key: 'A' }, { id: 'r', k: 'reading', m: 5, pos: 'pos-reading', ref: 'John 3:16–17' },
  { id: 's2', k: 'song', m: 4 }, { id: 'p', k: 'sermon', t: 'Living hope', m: 25, who: 'p01', note: 'Sipho prays for a family' }, { id: 'x', k: 'other', t: 'Sound check', m: 0, team: true }, { id: 's3', k: 'song', m: 6 }];
const sent = { id: 'svc', order: items, orderOk: { at: 1, by: 'p01' } };
ok(O.state({}) === 'none' && O.state(null) === 'none' && O.state({ order: [], orderOk: { at: 1 } }) === 'none' && O.state({ order: items }) === 'draft' && O.state(sent) === 'ready', 'none, draft, ready');

console.log('Starting a new order (communion: 1st Sunday 10:00, 2nd Sunday 8:00)');
const svc = (date, more) => Object.assign({ id: date + (more && more.id || ''), date, time: '10:00', slot: '10:00' }, more);
const from = (s, list, set) => { const r = O.startFrom(s, list, set || {}); return r.from ? r.from.id : null; };
const list = [svc('2026-10-04', { order: items, pattern: true }), svc('2026-11-01', { order: items }), svc('2026-10-11', { order: items, pattern: true }), svc('2026-11-15', { order: items }), svc('2026-11-22', { order: [] , pattern: true }),
  svc('2026-11-29', { id: 'eight', time: '08:00', slot: '08:00', order: items, pattern: true }), svc('2027-01-03', { order: items, pattern: true }), svc('2027-01-10', { order: items, pattern: true })];
ok(from(svc('2026-12-06'), list) === '2026-10-04', 'a communion Sunday takes the communion pattern, marked, over a newer one that is not marked');
ok(from(svc('2026-12-13'), list) === '2026-10-11', 'an ordinary Sunday takes the ordinary pattern, never the communion one, a later one, an empty one or another service’s');
const unmarked = list.map(x => Object.assign({}, x, { pattern: false }));
ok(from(svc('2026-12-06'), unmarked) === '2026-11-01' && from(svc('2026-12-13'), unmarked) === '2026-11-15', 'nothing marked: the newest earlier one like it');
ok(from(svc('2026-12-13', { communion: true }), list) === '2026-10-04', 'communion switched on for one day counts');
ok(from(svc('2026-12-13'), [svc('2026-12-13', { order: items })]) === null, 'never from itself');
const none = O.startFrom(svc('2026-12-13'), [], {}), noneC = O.startFrom(svc('2026-12-06'), undefined, null);
ok(none.from === null && none.items.length > 5 && !/communion/.test(kinds(none.items)) && /communion/.test(kinds(noneC.items)), 'nothing to go by: the built-in starter, one with communion and one without');
ok(O.starter(true)[0].id !== O.starter(true)[0].id, 'with ids of its own each time');
const funeral = svc('2026-12-05', { id: 'f', special: true, order: items, pattern: true });
ok(from(svc('2026-12-06'), [funeral]) === null, 'a funeral held like the 10am is no pattern for Sunday');
ok(from(svc('2026-12-24', { special: true }), list) === '2026-10-04' && from(svc('2026-12-24', { special: true }), [funeral]) === 'f', 'a special service like the 10am may start from the 10am’s, or from one like itself');
const full = [{ id: 'q', k: 'song', t: 'Amazing Grace', m: 4, song: 's1', key: 'G', ref: 'Ps 1', note: 'n', pos: 'pos-singers', team: true }, { id: 'q2', k: 'sermon', t: 'The lost sheep', m: 20, who: 'p01' }, { id: 'q3', k: 'other', t: 'Team prayer', name: 'Bishop' }];
const again = O.startFrom(svc('2026-12-13'), [svc('2026-11-15', { order: full })], {}).items;
ok(same(again.map(x => Object.assign({}, x, { id: 0 })), [{ id: 0, k: 'song', t: '', m: 4, pos: 'pos-singers', team: true }, { id: 0, k: 'sermon', t: '', m: 20 }, { id: 0, k: 'other', t: 'Team prayer', m: 0 }]), 'kind, title, minutes, position and team stay; song, key, passage, note, person and name are emptied, and so are a song’s and the sermon’s titles');
ok(again.every(x => !['q', 'q2', 'q3'].includes(x.id)), 'and the ids are new');

console.log('Times');
const tm = O.times(items, '10:00');
ok(tm.items.map(x => x.at).join() === '10:00,10:05,10:09,10:14,10:18,10:43,10:43' && tm.end === '10:49' && tm.minutes === 49 && tm.items[2].id === 'r', 'each item’s time and the end');
ok(O.times([{ m: 45 }, { m: 30 }], '23:30').items[1].at === '00:15' && O.times([{ m: 45 }, { m: 30 }], '23:30').end === '00:45', 'past midnight');
ok(O.times(items, '').end === '' && O.times(items, '25:00').items[0].at === '' && O.times([], '8:00').end === '08:00', 'no start time, no clock');

console.log('What changed');
const by = (o, id, patch) => o.map(x => x.id === id ? Object.assign({}, x, patch) : x);
const order = (...ids) => ids.map(id => items.find(x => x.id === id));
const cs = d => d.map(x => x.id + ' ' + x.c).join();
ok(O.diff(items, items).length === 0 && O.diff([], []).length === 0, 'nothing changed: nothing');
const moved = by(order('w', 's1', 's2', 'p', 'r', 'x', 's3'), 's3', { key: 'G' }), d = O.diff(items, moved);
ok(cs(d) === 'r moved,s3 key', 'a move and a new key are two entries');
ok(cs(O.diff(items, by(moved, 'r', { key: 'D' }))).startsWith('r moved,r key'), 'also when both are the same item’s');
ok(O.words(d[0], moved) === 'Reading moved to after Living hope' && O.words(d[1], moved) === 'Song 3 is now in G', '“Reading moved to after…”, “Song 3 is now in G”');
const more = [items[0], { id: 'n', k: 'notices' }].concat(items.slice(1));
ok(cs(O.diff(items, more)) === 'n added' && cs(O.diff(more, items)) === 'n removed', 'the others only shifted: one added, or one taken out, is one entry');
ok(cs(O.diff(items, order('s3', 'w', 's1', 'r', 's2', 'p', 'x'))) === 's3 moved' && O.words(O.diff(items, order('s3', 'w', 's1', 'r', 's2', 'p', 'x'))[0], items) === 'Song 3 moved to the start', 'the last one put first is one move');
ok(cs(O.diff(order('r', 'p'), order('p', 'r'))) === 'r moved', 'two that change places: one of them moved');
ok(same(O.diff(items, by(items, 'p', { who: 'p02', m: 20, t: 'New hope', ref: 'Ruth 1', note: 'secret', song: 'x' })).map(x => x.c), ['title', 'song', 'ref', 'who', 'minutes', 'note']), 'every box is an entry of its own');
ok(!JSON.stringify(O.diff(items, by(items, 'p', { note: 'secret' }))).match(/secret|Sipho/), 'a note’s words never go into the log');
ok(O.diff(items, by(items, 'w', { team: true })).length === 0, 'for the team only or not: not a change for the people serving');
const say = (id, patch, names) => { const a = by(items, id, patch), x = O.diff(items, a); return x.length === 1 ? O.words(x[0], a, names) : x.length + ' changes'; };
ok(say('p', { t: 'New hope' }) === 'Living hope is now called New hope' && say('s1', { k: 'prayer' }) === 'Song is now called Prayer', 'a new title, or another kind for one without');
ok(say('s1', { key: '' }) === 'Song 1 has no set key now' && say('r', { ref: 'Ruth 1' }) === 'The passage for Reading is now Ruth 1' && say('r', { ref: '' }) === 'Reading has no passage now', 'key and passage, set or taken away');
ok(say('s1', { song: 'x' }) === 'The song for Song 1 has changed' && say('s1', { song: 'x' }, (k, id) => k === 'song' && id === 'x' ? 'Be Still' : '') === 'The song for Song 1 is now Be Still', 'a song, with its name when the screen knows it');
ok(say('p', { who: 'p02' }) === 'Who leads Living hope has changed' && say('p', { who: 'p02' }, k => k === 'who' ? 'Ann' : '') === 'Ann now leads Living hope' && say('p', { who: '', name: 'Bishop: Joe' }) === 'Bishop: Joe now leads Living hope' && say('p', { who: '' }) === 'Nobody is named to lead Living hope now', 'who leads');
ok(say('p', { m: 20 }) === 'Living hope is now 20 min long' && say('p', { m: 0 }) === 'Living hope has no set length now' && say('p', { note: 'x' }) === 'The note for Living hope has changed', 'minutes and note');
const out = O.diff(items, order('w', 's1', 'r', 'p', 'x', 's3'))[0];
ok(O.words(out, order('w')) === 'Song 2 was taken out' && O.words(O.diff(items, more)[0], more) === 'Notices was added', 'added and taken out');
ok(O.words(d[0], order('w', 'r')) === 'Reading moved to after Living hope' && O.words(d[1], order('w')) === 'An item since taken out is now in G' && O.words({ c: 'dance' }, items) === '' && O.words(null, null) === '', 'still readable when an item is gone since; an unknown change says nothing');
ok(O.words({ id: 'k', c: 'key', b: 'G' }, [{ id: 'k', t: '{key} $& <b>' }]) === '{key} $& <b> is now in G', 'a title is used just as it was typed');

console.log('The log');
let log = O.logAfter(undefined, d, 'p01', 100);
ok(same(log[1], { at: 100, by: 'p01', id: 's3', c: 'key', a: '', b: 'G' }) && log.length === 2, 'who, when and what');
log = O.logAfter(log, [{ id: 'w', c: 'note', a: '', b: '' }], 'p02', 200);
ok(log[0].at === 200 && log.length === 3, 'newest first');
for (let i = 0; i < 40; i++) log = O.logAfter(log, [{ id: 'w', c: 'minutes', a: i, b: i + 1 }], 'p02', 300 + i);
ok(log.length === 30 && log[0].at === 339 && log[29].at === 310, 'the newest 30');

console.log('Mine');
const turn = (more) => Object.assign({ serviceId: 'svc', positionId: 'pos-reading', personId: 'p05', status: 'accepted' }, more);
const ids = (...a) => O.mine(...a).map(x => x.id).join();
ok(ids(items, [turn()], ['p05']) === 'r' && ids(items, [turn({ status: 'pending' })], 'p05') === 'r', 'the item of the position I am scheduled for');
ok(ids(items, [turn({ status: 'declined' })], ['p05']) === '' && ids(items, [turn({ state: 'draft' })], ['p05']) === '' && ids(items, [turn()], ['p06']) === '', 'not when declined, still a draft roster, or someone else’s');
ok(ids(items, [], ['p01']) === 'p' && ids(items, null, null) === '', 'and one with my own name on it');
ok(ids(items, [turn({ serviceId: 'other' })], ['p05'], 'svc') === '' && ids(items, [turn()], ['p05'], 'svc') === 'r', 'told the service, another one’s positions are left out');

console.log('The congregation');
ok(same(O.forAll({ order: items }), []) && same(O.forAll(null), []), 'nothing of a draft');
const all = O.forAll(sent);
ok(all.length === 6 && !all.some(x => x.id === 'x') && !/note|Sipho|team|"m"|"key"/.test(JSON.stringify(all)), 'sent: no note, no item for the team only, no minutes or keys');
ok(all[2].ref === 'John 3:16–17' && all[4].t === 'Living hope' && O.label(all[1], all) === 'Song 1', 'but the passage, the titles and who leads');

console.log('The Bible');
const af = { code: 'AFR83', name: 'Afrikaans 1983', link: '' };
ok(O.bibleFor({ slot: '17:00' }, { bible: af, bibleAt: { '17:00': { code: 'ESV' } } }).code === 'ESV' && O.bibleFor({ slot: '10:00' }, { bible: af, bibleAt: { '17:00': { code: 'ESV' } } }).code === 'AFR83' && O.bibleFor({ time: '10:00' }, null).code === 'NIV' && O.bibleFor({ slot: '10:00' }, { bible: {}, bibleAt: { '10:00': null } }).code === 'NIV', 'the regular service’s own, else the church’s, else the NIV');
ok(O.bibleFor({ slot: 'constructor' }, { bibleAt: {} }).code === 'NIV' && O.bibleFor({}, { bible: { code: 'ESV' } }).name === 'ESV', 'with a name always');
const u = new URL(O.bibleLink('1 John 3:16–17', O.bibleFor({}, {})));
ok(u.host === 'www.biblegateway.com' && u.pathname === '/passage/' && u.searchParams.get('search') === '1 John 3:16-17' && u.searchParams.get('version') === 'NIV', 'spaces, a colon and a dash make a working link');
ok(O.bibleLink('Ps 1', { link: 'https://bible.example.org/{passage}/read?x={passage}' }) === 'https://bible.example.org/Ps%201/read?x=Ps%201', 'the church’s own link');
ok([{ link: 'javascript:alert("{passage}")' }, { link: 'https://bible.example.org/' }].every(b => O.bibleLink('Ps 1', b).startsWith('https://www.biblegateway.com/')), 'only a web link that says where the passage goes');
ok(O.bibleLink('', af) === '' && O.bibleLink('  ', af) === '' && O.bibleLink(undefined) === '' && O.bibleLink('A&version=X#\'"', af).endsWith('search=A%26version%3DX%23%27%22&version=AFR83'), 'nothing without a reference; odd characters stay inside it');
ok(O.practised({ practised: 'John 3:16–17' }, items[2]) && !O.practised({ practised: 'John 3:16' }, items[2]) && !O.practised({}, { ref: '' }) && !O.practised(null, null) && !O.practised({ practised: '' }, {}), 'practised: until the passage changes');
ok(O.bibleLink('Ps 1', { link: 'http://bible.example.org/{passage}' }).startsWith('https://www.biblegateway.com/'), 'the church’s own link is used only when it is https');

console.log('I’ve practised it');
{
  const two = O.clean([{ id: 'r1', k: 'reading', pos: 'read', ref: 'Isaiah 9:2-7' }, { id: 'r2', k: 'reading', pos: 'read', ref: 'Luke 2:1-14' }, { id: 'r3', k: 'reading', pos: 'other', ref: 'Psalm 96' }]);
  const t = { personId: 'p05', positionId: 'read' }, tick = (a, x, on, order) => Object.assign({}, a, { practised: O.ticked(a, x, order || two, on !== false) });
  const one = tick(t, two[0]), both = tick(one, two[1]);
  ok(one.practised === 'Isaiah 9:2-7 ~p05' && O.practised(one, two[0]) && !O.practised(one, two[1]), 'a tick keeps the passage, and whose it is');
  ok(O.practised(both, two[0]) && O.practised(both, two[1]), 'one reader with two readings ticks each');
  ok(tick(both, two[0], false).practised === 'Luke 2:1-14 ~p05' && tick(one, two[0], false).practised === '', 'a tick can be taken back');
  ok(!O.practised(both, { ref: 'Luke 2:1-20' }), 'a changed passage is not ticked');
  ok(!O.practised(Object.assign({}, both, { personId: 'p06' }), two[0]) && tick(Object.assign({}, both, { personId: 'p06' }), two[1]).practised === 'Luke 2:1-14 ~p06', 'someone who takes the place over starts without a tick');
  ok(tick(both, two[1], true, [two[1]]).practised === 'Luke 2:1-14 ~p05', 'a passage no longer in the order is dropped');
  const long = 'x'.repeat(59) + 'y', far = { personId: 'pe' + 'k3x9ab12', positionId: 'read' }, big = O.clean([{ id: 'a', k: 'reading', pos: 'read', ref: long }, { id: 'b', k: 'reading', pos: 'read', ref: 'z'.repeat(40) }]);
  const l1 = tick(far, big[0], true, big), l2 = tick(l1, big[1], true, big);
  ok(l1.practised.length <= 60 && O.practised(l1, big[0]) && l2.practised.length <= 60 && O.practised(l2, big[1]) && !O.practised(l2, big[0]), 'never more than 60 characters: without room for both, the newest stays');
  ok(O.ticked(null, two[0], two, true).length <= 60 && O.ticked(t, {}, two, true) === '' && O.ticked(t, null, null, true) === '', 'nothing to tick: nothing kept');
}

console.log('Who has the button “I’ve practised it”');
{
  const item = { id: 'r1', k: 'reading', t: '', m: 5, pos: 'read', ref: 'Luke 2:1-14' }, svc = { id: 's1', order: [item], orderOk: { at: 1, by: 'p02' } };
  const turn = { id: 'a1', serviceId: 's1', positionId: 'read', personId: 'p05', status: 'accepted' };
  const may = (t, x, s) => O.mayTick(Object.assign({}, turn, t), Object.assign({}, item, x), Object.assign({}, svc, s));
  ok(may() && may({ teamId: 'word' }), 'their own reading in a sent plan, once they said yes');
  ok(!may({ status: 'pending' }) && !may({ status: 'declined' }) && !may({ state: 'draft' }) && !may({ serviceId: 's2' }) && !may({ positionId: 'door' }), 'not before a yes, on a draft roster, or for another service or position');
  ok(!may({}, { k: 'sermon' }) && !may({}, { ref: '' }) && !may({}, { pos: '', who: 'p05' }), 'only a reading, with a passage, from the roster');
  ok(!may({}, {}, { orderOk: null }) && !may({}, {}, { cancelled: true }) && !may({}, {}, { order: [] }), 'not for a draft plan, a cancelled service or an empty plan');
  ok(O.mayTick(Object.assign({ updatedBy: 'p01' }, turn), item, svc, { me: 'p05', positions: [{ id: 'read', teamId: 'word' }], teams: [{ id: 'word', rosteredBy: 'leaders' }], publish: false, leads: () => true }), 'also in a department whose leaders make its roster, and for its leader');
  ok(!O.mayTick(null, item, svc) && !O.mayTick(turn, null, svc) && !O.mayTick(turn, item, null), 'nothing given: no button, no error');
}

console.log('Several people on one item (also)');
{
  const two = O.clean([{ id: 'r', k: 'reading', pos: 'read', also: [{ who: 'p02' }, { name: ' Bishop ' }, { pos: 'read' }, { who: 'p02' }, { pos: 'x', who: 'w', name: 'n' }, { who: 'w2', name: 'n' }, {}, null, 'x', ['y']] }])[0];
  ok(two.pos === 'read' && same(two.also, [{ who: 'p02' }, { name: 'Bishop' }, { pos: 'x' }, { who: 'w2' }]), 'each further one is exactly a position, a person or a name; doubles and empty ones are dropped');
  ok(!('also' in O.clean([{ pos: 'p', also: [] }])[0]) && !('also' in O.clean([{ pos: 'p', also: [{ pos: 'p' }] }])[0]) && !('also' in O.clean([{ pos: 'p', also: 'q' }])[0]), 'no box when there is nobody else');
  const up = O.clean([{ id: 'r', also: [{ who: 'p02' }, { pos: 'q' }] }])[0];
  ok(up.who === 'p02' && same(up.also, [{ pos: 'q' }]) && !('pos' in up), 'the first taken away: the next moves up');
  ok(O.clean([{ pos: 'p0', also: Array.from({ length: 20 }, (_, i) => ({ who: 'w' + i })) }])[0].also.length === 11, 'at most 12 in all');
  ok(same(O.clean([two]), [two]), 'cleaning twice changes nothing');
  ok(same(O.leaders(two), [{ pos: 'read' }, { who: 'p02' }, { name: 'Bishop' }, { pos: 'x' }, { who: 'w2' }]) && same(O.leaders({ who: 'a' }), [{ who: 'a' }]) && same(O.leaders({}), []) && same(O.leaders(null), []), 'leaders() gives them all, the first first');

  const plan = [{ id: 'a', k: 'offering', pos: 'stew', also: [{ pos: 'more' }] }, { id: 'b', k: 'other', who: 'p01', also: [{ who: 'p02' }] }, { id: 'c', k: 'reading', who: 'p09', also: [{ pos: 'read' }] }];
  const turn = { serviceId: 'svc', positionId: 'more', personId: 'p05', status: 'accepted' };
  const m = (t, who) => O.mine(plan, t, who, 'svc').map(x => x.id).join();
  ok(m([turn], 'p05') === 'a' && m([], 'p02') === 'b' && m([Object.assign({}, turn, { positionId: 'read' })], 'p05') === 'c' && m([], 'p09') === 'c' && m([Object.assign({}, turn, { status: 'declined' })], 'p05') === '', 'mine: also the further positions and people');
  const fa = O.forAll({ order: plan.concat({ id: 't', k: 'other', who: 'p01', also: [{ who: 'p03' }], team: true, note: 'private' }), orderOk: { at: 1 } });
  ok(fa.length === 3 && same(fa[0].also, [{ pos: 'more' }]) && !JSON.stringify(fa).match(/p03|private/), 'forAll keeps them, and still nothing of a team item or a note');
  const re = O.reuse([{ id: 'a', k: 'offering', pos: 'stew', also: [{ who: 'p01' }, { pos: 'more' }, { name: 'Joe' }] }, { id: 'b', k: 'other', who: 'p01', also: [{ pos: 'read' }] }, { id: 'c', k: 'other', who: 'p01', also: [{ who: 'p02' }] }]);
  ok(re[0].pos === 'stew' && same(re[0].also, [{ pos: 'more' }]) && re[1].pos === 'read' && !re[1].who && !re[1].also && !re[2].who && !re[2].also, 'reuse keeps the positions and drops people and visitors');

  const one = [{ id: 'r', k: 'reading', pos: 'read' }], more = [{ id: 'r', k: 'reading', pos: 'read', also: [{ who: 'p02' }, { name: 'Joe' }] }];
  const j = O.diff(one, more), l = O.diff(more, one);
  ok(same(j.map(x => x.c + ' ' + x.b), ['joined who:p02', 'joined name:Joe']) && same(l.map(x => x.c + ' ' + x.a), ['left who:p02', 'left name:Joe']), 'one entry for each one added or taken off');
  const who = (k, id) => k === 'who' && id === 'p02' ? 'Ann' : k === 'pos' ? 'Thandi, John' : '';
  ok(O.words(j[0], more, who) === 'Ann was added to Reading' && O.words(j[1], more) === 'Joe was added to Reading' && O.words(l[0], one, who) === 'Ann was taken off Reading', 'in words');
  ok(O.words(j[0], more) === 'Someone was added to Reading' && O.words(l[0], one) === 'Someone was taken off Reading', 'still readable without the name');
  const swap = O.diff(more, [{ id: 'r', k: 'reading', pos: 'read', also: [{ who: 'p03' }, { name: 'Joe' }] }]);
  ok(same(swap.map(x => x.c), ['left', 'joined']), 'one of several changed: one taken off, one added');
  ok(O.diff(more, [{ id: 'r', k: 'reading', who: 'p02', also: [{ pos: 'read' }, { name: 'Joe' }] }]).length === 0, 'the same ones in another order: no change');
  ok(O.diff([{ id: 'r', who: 'p01' }], [{ id: 'r', who: 'p02' }])[0].c === 'who' && O.diff(one, [{ id: 'r', k: 'reading' }])[0].c === 'who', 'one person for one person stays “who”, as before');
  ok(O.words({ id: 'r', c: 'who', a: 'pos:read', b: 'who:p02' }, more, who) === 'Ann now leads Reading', 'an old entry still reads');

  const svc = { id: 'svc', order: [{ id: 'r', k: 'reading', who: 'p09', also: [{ pos: 'read' }], ref: 'Ruth 1' }], orderOk: { at: 1 } };
  const t1 = { serviceId: 'svc', positionId: 'read', personId: 'p05', status: 'accepted' }, t2 = { serviceId: 'svc', positionId: 'read', personId: 'p06', status: 'accepted' };
  const it = svc.order[0];
  ok(O.mayTick(t1, it, svc) && O.mayTick(t2, it, svc), 'both readers of a position have the button, also when it is not the first one named');
  const done = Object.assign({}, t1, { practised: O.ticked(t1, it, svc.order, true) });
  ok(O.practised(done, it) && !O.practised(t2, it), 'each ticks for themselves');
  const two2 = [it, { id: 'r2', k: 'reading', pos: 'read', ref: 'Ps 1' }];
  const b1 = Object.assign({}, done, { practised: O.ticked(done, two2[1], two2, true) });
  ok(O.practised(b1, two2[0]) && O.practised(b1, two2[1]), 'and keeps the tick of a reading where the position is a further one');

  const del = O.without([{ id: 'a', k: 'other', t: '', m: 0, who: 'p01', also: [{ pos: 'q' }, { who: 'p02' }] }, { id: 'b', pos: 'x', also: [{ who: 'p01' }], extra: 1 }, { id: 'c', who: 'p01' }, { id: 'd', who: 'p09' }], 'p01');
  ok(!JSON.stringify(del).includes('p01') && del[0].pos === 'q' && same(del[0].also, [{ who: 'p02' }]) && del[1].extra === 1 && !del[1].also && same(del[2], { id: 'c' }) && same(del[3], { id: 'd', who: 'p09' }), 'a deleted person is taken out of also too, and the next moves up');
  ok(O.firstWho({ pos: 'a', also: [{ name: 'n' }, { who: 'p03' }, { who: 'p04' }] }) === 'p03' && O.firstWho({ pos: 'a' }) === '', 'the first person named');
}

console.log('Filling in positions from the roster');
{
  const P = (id, name, more) => Object.assign({ id, name }, more);
  const all = [P('read', 'Reading'), P('pray', 'Prayer'), P('preach', 'Preacher'), P('stew', 'Collection stewards'), P('wine', 'Communion wine'), P('bread', 'Communion bread'), P('vox', 'Vocals'), P('lead', 'Service leader'),
    P('door', 'Door'), P('greet', 'Welcome team'), P('sound', 'Sound desk'), P('ss', 'Sunday School'), P('tea', 'Tea & coffee'), P('keys', 'Keyboard'), P('min', 'Prayer ministry')];
  const plan = O.starter(true), out = O.fill(plan, all), at = (k, list) => (list || out).filter(x => x.k === k).map(x => O.leaders(x).map(l => l.pos).join('+'));
  ok(at('reading').join() === 'read' && at('prayer').join() === 'pray,pray' && at('sermon').join() === 'preach' && at('welcome').join() === 'lead' && at('communion').join() === 'wine+bread' && at('song').every(x => x === 'vox') && at('notices').join() === '', 'reading, prayer, sermon, welcome, communion (all of them) and song each get their position; notices none');
  ok(at('offering', O.fill(O.starter(false), all)).join() === 'stew', 'offering the collection stewards');
  ok(out.every((x, i) => x.id === plan[i].id && x.m === plan[i].m), 'nothing else changes');
  const kept = O.fill([{ id: 'a', k: 'reading', who: 'p1' }, { id: 'b', k: 'reading', name: 'Joe' }, { id: 'c', k: 'sermon', pos: 'door' }], all);
  ok(kept[0].who === 'p1' && !kept[0].pos && kept[1].name === 'Joe' && !kept[1].pos && kept[2].pos === 'door' && !kept[2].also, 'only items nobody leads');
  ok(at('reading', O.fill(plan, [P('a', 'Old Testament reader'), P('b', 'New Testament reader')])).join() === '' && at('welcome', O.fill(plan, [P('g', 'Welcome team'), P('d', 'Door')])).join() === '', 'no clear match: left empty, never guessed');
  ok(at('reading', O.fill(plan, [P('k', 'Children’s reading'), P('p', 'Reading slides'), P('r', 'Reader')])).join() === 'r', 'never a children’s or a screen position');
  ok(at('song', O.fill(plan, [P('w', 'Worship leader'), P('v', 'Singers')]))[0] === 'v' && at('song', O.fill(plan, [P('w', 'Worship leader'), P('g', 'Guitar')]))[0] === 'w' && at('song', O.fill(plan, [P('v', 'Vocals'), P('c', 'Choir')]))[0] === '', 'songs: the singers, else the worship leader; two kinds of singers: neither');
  ok(at('prayer', O.fill(plan, [P('i', 'Intercessors'), P('y', 'Prayer')]))[0] === 'i' && at('prayer', O.fill(plan, [P('m', 'Prayer ministry')]))[0] === '' && at('prayer', O.fill(plan, [P('c', 'Communion prayer', {})]))[0] === '', 'prayer: the intercessors first, never the prayer ministry or a communion position');
  ok(at('offering', O.fill(O.starter(false), [P('c', 'Offering counters'), P('s', 'Collection')])).join() === 's' && at('communion', O.fill(plan, [P('c', 'Chalice'), P('x', 'Bread', { communion: true }), P('n', 'Communion rota', { communion: false })])).join() === 'c+x', 'not the counters; communion positions by their tick or name');
  const words = [['reading', ['Leser', 'Skriflesing', 'Abafundi', 'Umfundi', 'Babadi', 'Mmadi']], ['prayer', ['Voorbidding', 'Gebed', 'Umkhuleko', 'Umthandazo', 'Thapelo']], ['sermon', ['Prediker', 'Umshumayeli', 'Moboleri']],
    ['offering', ['Kollekte', 'Umnikelo', 'Iminikelo', 'Nyehelo']], ['song', ['Sangers', 'Koor', 'Abaculi', 'Ikwayala', 'Khwaere']], ['welcome', ['Diensleier', 'Umholi wenkonzo', 'Inkokeli yenkonzo', 'Moetapele wa tshebeletso']]];
  const missed = []; words.forEach(([k, names]) => names.forEach(n => { if (at(k, O.fill(O.starter(false), [P('z', n)]))[0] !== 'z') missed.push(k + ' ' + n); }));
  ok(!missed.length, 'the usual words in Afrikaans, isiZulu, isiXhosa and Sesotho' + (missed.length ? ': ' + missed.join(', ') : ''));
  ok(at('reading', O.fill(plan, [P('m', 'Umfundisi')]))[0] === '', 'a minister (umfundisi) is no reader');
}

if (fails) { console.log('\n' + fails + ' order-of-service test(s) FAILED'); process.exit(1); }
console.log('\nAll order-of-service tests passed');
