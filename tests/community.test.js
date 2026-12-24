/* Tests for js/community.js – the Community board and the Marketplace, looked after by keepers. Made-up people only.
 * Run: node tests/community.test.js */
'use strict';
const C = require('../js/community.js');
let fails = 0;
function ok(c, what) { if (!c) { fails++; console.log('  ✗ ' + what); } else console.log('  ✓ ' + what); }
const DAY = 864e5, NOW = Date.UTC(2026, 10, 19, 10), tim = { id: 'p14', firstName: 'Timothy', preferredName: 'Tim', lastName: 'Jacobs' }, thandi = { id: 'p02', firstName: 'Thandi', lastName: 'Mokoena' };

console.log('Pinning a notice');
const n = C.make('board', { kind: 'need', title: '  I need a plumber  ', body: 'Leaking geyser', phone: '082 555 0101 (after 5)' }, tim, NOW);
ok(n.status === 'waiting' && n.endsAt === NOW + 30 * DAY && n.renews === 0 && n.personId === 'p14' && n.name === 'Tim', 'waits for a keeper, for 30 days, with only the first name');
ok(n.title === 'I need a plumber' && !/[a-z]/i.test(n.phone) && n.phone.startsWith('082 555 0101') && !('price' in n), 'tidied: the title trimmed, the phone number only digits and signs, no Marketplace fields');
ok(C.make('board', { title: '   ' }, tim, NOW).error === 'title', 'a notice needs a title');
ok(C.make('board', { kind: 'nonsense', title: 'x' }, tim, NOW).kind === 'need', 'an unknown kind becomes "I need help"');
ok(C.make('board', { title: 'x'.repeat(200), body: 'y'.repeat(900) }, tim, NOW).title.length === 80 && C.make('board', { title: 'x', body: 'y'.repeat(900) }, tim, NOW).body.length === 600, 'kept short (as the rules allow)');

console.log('Listing something');
const base = { kind: 'sale', title: 'Pine bookshelf', price: 'R 1 250,50', condition: 'good', category: 'furniture', area: '  Hilton ', rulesOk: true, photos: 5, thumb: 'data:x' };
const l = C.make('market', base, tim, NOW);
ok(l.price === 1250.5 && l.area === 'Hilton' && l.photos === 3 && l.offer === false && !('phone' in l), 'the price read as people type it; at most 3 photos; no phone number');
ok(C.make('market', Object.assign({}, base, { rulesOk: false }), tim, NOW).error === 'rules', 'the Marketplace rules must be accepted');
ok(C.make('market', Object.assign({}, base, { price: '' }), tim, NOW).error === 'price' && !C.make('market', Object.assign({}, base, { price: '', offer: true }), tim, NOW).error, 'something for sale needs a price – or is open to offers');
ok(C.make('market', Object.assign({}, base, { kind: 'free', price: '500' }), tim, NOW).price === 0 && C.make('market', Object.assign({}, base, { kind: 'wanted', price: '' }), tim, NOW).price === 0, 'free things cost nothing; wanted needs no price');
ok(C.make('market', Object.assign({}, base, { condition: 'x', category: 'y' }), tim, NOW).condition === 'good' && C.make('market', Object.assign({}, base, { category: 'y' }), tim, NOW).category === 'other', 'unknown condition and category fall back');
ok(C.parsePrice('1,250.00') === 1250 && C.parsePrice('450') === 450 && C.parsePrice('99,95') === 99.95 && C.parsePrice('free') === -1, 'prices in the ways people write them');

console.log('Keepers decide');
const a = C.decide(Object.assign({ id: 'b1' }, n), 'approve', '', thandi, NOW + DAY);
ok(a.status === 'live' && a.endsAt === NOW + 31 * DAY && a.by === 'Thandi' && a.decidedAt === NOW + DAY && a.note === '', 'approved: live for 30 days from now');
ok(C.decide(n, 'change', '', thandi, NOW).error === 'note' && C.decide(n, 'decline', ' ', thandi, NOW).error === 'note', 'asking for a change or declining needs a kind note');
const ch = C.decide(n, 'change', 'Which suburb?', thandi, NOW);
ok(ch.status === 'change' && ch.note === 'Which suburb?' && C.decide(n, 'decline', 'Not for the board', thandi, NOW).status === 'declined', 'asked for a change, or declined');

console.log('What people see');
const who = { id: 'p15', ids: ['p15'] }, me = { id: 'p14', ids: ['p14'] };
const items = [
  Object.assign({}, a, { id: 'live' }),
  Object.assign({}, n, { id: 'wait' }),
  Object.assign({}, a, { id: 'old', endsAt: NOW - DAY }),
  Object.assign({}, a, { id: 'sorted', status: 'done', doneAt: NOW + DAY - 3600e3 }),
  Object.assign({}, a, { id: 'sortedLong', status: 'done', doneAt: NOW - 5 * DAY }),
  Object.assign({}, ch, { id: 'change' })
];
const t = NOW + DAY;
ok(C.shown(items, who, t).map(x => x.id).sort().join() === 'live,sorted', 'others see what is live and what was sorted today (with its stamp)');
ok(C.shown(items, me, t).map(x => x.id).sort().join() === 'change,live,sorted,wait', 'the poster also sees their own, waiting or not – but not an ended one, which is under My notices');
ok(C.own(items, me, t).slice(0, 2).map(x => x.id).sort().join() === 'change,old' && C.own(items, me, t).length === 6 && C.own(items, who, t).length === 0, 'My notices: all their own, the ones that need them first (a change, an ended one)');
ok(C.waiting(items).map(x => x.id).join() === 'wait', 'the keepers’ list: waiting ones');
ok(C.latest(items, t, 3).map(x => x.id).join() === 'live', 'the latest on Home: live ones only');
ok(C.needsMe(items, me, t).map(x => x.id).join() === 'change' && C.needsMe(items, who, t).length === 0, 'the poster is told what needs them');
const soon = Object.assign({}, a, { id: 'soon', endsAt: t + 2 * DAY });
ok(C.ending(soon, t) && !C.ending(a, t) && C.daysLeft(soon, t) === 2, 'ending within a few days');
ok(C.tidy(items.concat([Object.assign({}, a, { id: 'gone', endsAt: t - 31 * DAY }), Object.assign({}, a, { id: 'gone2', status: 'done', doneAt: t - 40 * DAY }), Object.assign({}, a, { id: 'gone3', status: 'declined', decidedAt: t - 40 * DAY })]), t).join() === 'gone,gone2,gone3',
  'ended, sorted or declined more than 30 days ago: deleted (POPIA)');

console.log('A last day of their own (an event)');
const eod = (y, m, d) => new Date(y, m, d, 23, 59, 59, 999).getTime(), ev = Object.assign({ id: 'ev' }, C.make('board', { title: 'Carol service', until: '2026-12-06' }, tim, NOW));
ok(ev.endsAt === eod(2026, 11, 6) && C.chosen(ev) && !C.chosen(n) && !C.chosen(a), 'up to the end of the day they chose; one with no day chosen has 30 days as before');
ok(C.make('board', { title: 'x', until: '2026-11-18' }, tim, NOW).error === 'until' && C.make('board', { title: 'x', until: '2026-12-20' }, tim, NOW).error === 'until' && C.make('board', { title: 'x', until: 'soon' }, tim, NOW).error === 'until' && !C.make('board', { title: 'x', until: '2026-11-19' }, tim, NOW).error && !C.make('board', { title: 'x', until: '2026-12-19' }, tim, NOW).error, 'from today to 30 days ahead, as the rules allow');
const evUp = C.decide(ev, 'approve', '', thandi, NOW + 3 * DAY);
ok(evUp.status === 'live' && evUp.endsAt === ev.endsAt && C.decide(ev, 'approve', '', thandi, ev.endsAt + 1).error === 'over', 'approving keeps that day; once it has passed a keeper is told to ask for a change');
ok(!C.ending(evUp, ev.endsAt - DAY) && C.needsMe([evUp], me, ev.endsAt - DAY).length === 0 && C.ended(evUp, ev.endsAt + 1) && C.endedLately([evUp], me, ev.endsAt + 1).length === 0 && C.shown([evUp], who, ev.endsAt + 1).length === 0, 'it comes down by itself after that day, and nobody is asked to renew it');
ok(C.edit('board', evUp, { title: 'Carols', until: '2026-12-08' }, tim, NOW + 4 * DAY).endsAt === eod(2026, 11, 8) && C.edit('board', evUp, { title: 'Carols', until: '' }, tim, NOW + 4 * DAY).endsAt === NOW + 34 * DAY && C.edit('board', a, { title: 'Now an event', until: '2026-12-01' }, tim, t).endsAt === eod(2026, 11, 1), 'a change can move the day, take it away or add one');
ok(!C.chosen(C.renew(Object.assign({}, evUp), ev.endsAt + 1)) && C.renew(evUp, ev.endsAt + 1).endsAt === ev.endsAt + 1 + 30 * DAY, 'put up again: 30 days, like any other');

console.log('Renewing, sorted, reports');
const r1 = C.renew(soon, t), r2 = C.renew(r1, t), r3 = C.renew(r2, t);
ok(r1.renews === 1 && r1.endsAt === t + 30 * DAY && r2.renews === 2 && r3 === null, 'renewed twice at most');
const over = n => Object.assign({}, a, { id: 'o' + n, endsAt: t - 1, renews: n }), up0 = C.renew(over(0), t), up1 = C.renew(over(1), t);
ok(C.ended(over(0), t) && !C.ended(a, t) && !C.ended(null, t) && C.goneAt(over(0)) === t - 1 + 30 * DAY, 'ended: its 30 days are over; it is deleted 30 days later');
ok(up0.status === 'live' && up0.renews === 1 && up0.endsAt === t + 30 * DAY && up0.decidedAt === a.decidedAt && up0.title === a.title && up1.renews === 2 && C.isLive(up1, t), 'an ended one, renewed never or once: straight back up for 30 days, which counts as a renewal');
ok(C.renew(over(2), t) === null && C.askAgain(over(0), t) === null && C.askAgain(over(1), t) === null, 'renewed twice already: not by themselves');
const asked = C.askAgain(Object.assign(over(2), { reports: ['p15'], photos: 2, thumb: 'data:x' }), t);
ok(asked.status === 'waiting' && asked.by === '' && asked.decidedAt === 0 && asked.note === '' && !asked.reports.length && asked.renews === 2 && asked.endsAt === t + 30 * DAY && asked.title === a.title && asked.photos === 2 && asked.thumb === 'data:x', '…it goes to the keepers unchanged, its photos too, with no earlier approval left on it');
ok(C.askAgain(Object.assign({}, a, { renews: 2 }), t) === null && C.renew(n, t) === null && C.renew(ch, t) === null && C.renew(C.done(a, t), t) === null, 'only an ended one is sent again; one that waits, needs a change or is sorted can’t be renewed');
const day = k => C.endedLately([Object.assign({}, a, { endsAt: t - (k - 1) * DAY })], me, t).length;
ok(day(1) === 1 && day(14) === 1 && day(15) === 0 && C.endedLately([over(0)], who, t).length === 0 && C.endedLately([a], me, t).length === 0, 'its poster is told from day 1 to day 14, not on day 15; nobody else is');
ok(C.done(a, t).status === 'done' && C.done(a, t).doneAt === t && C.stamped(C.done(a, t), t + 3600e3) && !C.stamped(C.done(a, t), t + 2 * DAY), 'sorted: a stamp for a day');
const rep = C.report(a, 'p15', t);
ok(rep.reports.join() === 'p15' && C.report(rep, 'p15', t) === null && C.report(n, 'p15', t) === null, 'reported once each, and only when live');
ok(C.reported([Object.assign({}, rep, { id: 'r' }), a], t).map(x => x.id).join() === 'r', 'the keepers see what was reported');

console.log('Changing it');
const live = Object.assign({ id: 'L1', createdAt: '2026-11-01 08:00' }, C.decide(l, 'approve', '', thandi, NOW));
const cheaper = C.edit('market', live, Object.assign({}, base, { price: '900' }), tim, t);
ok(cheaper.status === 'live' && cheaper.price === 900 && cheaper.endsAt === live.endsAt, 'a lower price stays up');
ok(C.edit('market', Object.assign({}, live, { endsAt: t - DAY }), Object.assign({}, base, { price: '900' }), tim, t).status === 'waiting', '…but not on one that has ended: that goes to a keeper like any other change');
const changed = C.edit('market', live, Object.assign({}, base, { title: 'Oak bookshelf' }), tim, t);
ok(changed.status === 'waiting' && changed.id === 'L1' && changed.createdAt === '2026-11-01 08:00' && changed.endsAt === live.endsAt, 'any other change goes back to a keeper');
ok(C.edit('market', live, Object.assign({}, base, { price: '2000' }), tim, t).status === 'waiting', 'a higher price too');

console.log('Messages to the poster');
const m = C.message('board', Object.assign({ id: 'b1' }, a), thandi, 'About your notice', ' I can recommend someone ');
ok(m.kind === 'direct' && m.about === 'board' && m.aboutId === 'b1' && m.to.join() === 'p14' && m.fromId === 'p02' && m.body === 'I can recommend someone' && m.readBy.join() === 'p02', 'a private message, about this notice');
ok(C.message('board', a, tim, 'x', 'hello').error === 'nobody' && C.message('board', a, thandi, 'x', '  ').error === 'empty', 'never to yourself; never empty');

console.log('The look');
ok(C.tilt('b1') === C.tilt('b1') && [...'abcdefghijklmnop'].every(c => Math.abs(C.tilt(c)) <= 3), 'each note keeps its own slant, never more than 3°');
ok(C.BOARD_KINDS.every(k => /^#[0-9A-F]{6}$/i.test(k[3])) && C.BOARD_KINDS.length === 4, 'four kinds of notice, each its own colour');

console.log(fails ? `\n${fails} FAILED` : '\nAll passed');
process.exit(fails ? 1 : 0);
