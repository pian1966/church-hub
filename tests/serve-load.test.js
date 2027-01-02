/* Tests for js/serve-load.js (how often people serve: too much, too little). Run: node tests/serve-load.test.js */
'use strict';
const L = require('../js/serve-load.js');
let fails = 0;
function ok(c, what) { if (!c) { fails++; console.log('  ✗ ' + what); } else console.log('  ✓ ' + what); }
const SUN = ['2027-01-03', '2027-01-10', '2027-01-17', '2027-01-24', '2027-01-31'];
const services = []; SUN.forEach((d, i) => ['08:00', '10:00'].forEach(t => services.push({ id: 's' + i + t.slice(0, 2), date: d, time: t })));
const positions = [{ id: 'door', name: 'Door' }, { id: 'tea', name: 'Tea' }];
const who = (id, frequency, more, pos) => Object.assign({ personId: id, positionId: pos || 'door', frequency, times: [], createdAt: '2026-01-01' }, more);
let n = 0;
const on = (id, days, t, pos, more) => days.map(i => Object.assign({ id: 'a' + n++, serviceId: 's' + i + (t || '08'), positionId: pos || 'door', personId: id, status: 'accepted' }, more));
const run = (skills, assignments, more, list) => L.analyse(Object.assign({ people: [...new Set(skills.map(k => k.personId).concat(assignments.map(a => a.personId)))].map(id => ({ id })), positions, services, skills, assignments }, more), list || ['2027-01']);
const at = (r, id) => (r.people.filter(x => x.id === id)[0] || { level: '', why: [] });
const fill = on('zz', [0]);   // somebody, so that Door has a roster

console.log('Periods');
ok(L.months('month', '2027-02').join() === '2027-02' && L.months('quarter', '2027-02').join() === '2027-01,2027-02,2027-03', 'a month, and the quarter it is in');
ok(L.step('quarter', '2027-02', -1) === '2026-10' && L.step('month', '2027-01', -1) === '2026-12' && L.step('quarter', '2027-12', 1) === '2028-01', 'back and forward, over a new year');
ok(L.middle([1, 1, 2, 9]) === 1.5 && L.middle([3]) === 3 && L.middle([]) === 0, 'the middle person');

console.log('Too much');
let r = run([who('p1', 'monthly')], on('p1', [0, 2]));
ok(at(r, 'p1').level === 'over' && at(r, 'p1').why[0].k === 'asked' && at(r, 'p1').why[0].limit === 1, 'monthly, and serving twice in a month');
ok(at(run([who('p1', 'monthly')], on('p1', [0, 4])), 'p1').level === 'fine', 'monthly on 3 and 31 January is four weeks apart: as asked');
r = run([who('p1', 'fortnightly')], on('p1', [0, 2, 4]));
ok(at(r, 'p1').level === 'fine', 'every 2 weeks in a month with five Sundays: three times is what they asked');
r = run([who('p1', 'fortnightly'), who('p1', 'fortnightly', {}, 'tea')], on('p1', [0, 2]).concat(on('p1', [1, 3], '08', 'tea')));
ok(at(r, 'p1').level === 'over' && at(r, 'p1').why[0].k === 'most' && at(r, 'p1').why[0].n === 4, 'two positions within what they asked, but together nearly every Sunday');
r = run([who('p1', 'fortnightly')], on('p1', [0]).concat(on('p1', [0], '10')));
ok(at(r, 'p1').level === 'over' && at(r, 'p1').why[0].k === 'twice' && at(r, 'p1').n === 1, 'two services on a day without a yes: one day, and flagged');
r = run([who('p1', 'monthly')], on('p1', [0]).concat(on('p1', [0], '10')), { people: [{ id: 'p1', serveMany: true }] });
ok(at(r, 'p1').level === 'fine', '…not with their yes');
r = run([who('p1', 'monthly', { times: ['08:00', '10:00'], at: { '10:00': 'monthly' } })], on('p1', [0]).concat(on('p1', [2], '10')));
ok(at(r, 'p1').level === 'fine', 'monthly at each of two services: once at each is what they asked');
r = run([who('p1', 'monthly')], on('p1', [0, 2]), { staffIds: ['p1'] });
ok(!at(r, 'p1').level, 'employed staff are left out');

console.log('Worth a look');
r = run([who('p1', 'weekly')], on('p1', [0, 1, 2, 3, 4]));
ok(at(r, 'p1').level === 'busy' && at(r, 'p1').why[0].k === 'most', 'every week, as they asked');
const calm = ['a', 'b', 'c', 'd'].map(x => who(x, 'monthly'));
r = run([who('p1', 'weekly')].concat(calm), on('p1', [0, 1, 2]).concat(...['a', 'b', 'c', 'd'].map((x, i) => on(x, [i + 1]))));
ok(at(r, 'p1').level === 'busy' && at(r, 'p1').why[0].k === 'typical' && r.median === 1, 'more than twice as often as the middle person');

console.log('Too little');
r = run([who('p1', 'fortnightly')], fill);
ok(at(r, 'p1').level === 'little' && at(r, 'p1').why[0].k === 'none' && at(r, 'p1').asked === 3, 'every 2 weeks, and not once');
r = run([who('p1', 'fortnightly')], on('p1', [0]));
ok(at(r, 'p1').level === 'little' && at(r, 'p1').why[0].k === 'few', 'once of three');
const none = (k, more) => at(run([k], fill, more), 'p1').level;
ok(!none(who('p1', 'emergency')) && !none(who('p1', 'monthly', { pause: { '*': '' } })) && !none(who('p1', 'monthly', { trainee: true })) && !none(who('p1', 'monthly', { createdAt: '2027-01-09' })), 'never for emergencies only, on a break, still learning or new');
ok(!none(who('p1', 'monthly'), { away: [{ personId: 'p1', from: '2027-01-01', to: '2027-01-31' }] }), 'nor away all month');
ok(!at(run([who('p1', 'monthly', {}, 'tea')], fill), 'p1').level, 'nor in a position nobody is rostered on yet');
r = run([who('p1', 'monthly')], on('p1', [0], '08', 'door', { status: 'declined' }).concat(fill));
ok(at(r, 'p1').level === 'little' && at(r, 'p1').n === 0, 'a “no” is not serving');

console.log('The numbers');
r = run(calm, on('a', [0]).concat(on('b', [1]), on('c', [2]), on('d', [0, 1])));
ok(r.serving === 4 && r.median === 1 && r.average === 1.3 && JSON.stringify(r.spread) === '[{"n":1,"people":3},{"n":2,"people":1}]', 'how many serve, the middle, the average and the spread');
ok(r.days.length === 5 && run(calm, on('a', [0]), {}, ['2027-01', '2027-02', '2027-03']).days.length === 5, 'every service day of a month with a roster, and no other month');
ok(run([], []).days.length === 0, 'no roster: nothing to show');
r = run([who('p1', 'monthly')], on('p1', [0]), { services: services.map(s => Object.assign({}, s, { cancelled: true })) });
ok(!r.people.length, 'a cancelled service does not count');
console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
