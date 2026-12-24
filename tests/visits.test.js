// Run: node tests/visits.test.js – pastoral care and visits: who sees what, the care list, reminders, counts (js/visits.js). Made-up people.
const V = require('../js/visits.js');
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ✓ ' : '  ✗ ') + msg); if (!cond) fails++; };
const st = { careCoordIds: ['co', 'dep'], communionIds: ['ca'], careConcernIds: ['cw', 'pp'], secretaryIds: ['sec'], carers: { visits: ['vis'] }, seniorPastorId: 'rec' };
const groups = { g1: { leaderIds: ['ld'], memberIds: ['ld', 'x1', 'x2'] }, g2: { leaderIds: ['ld2'], memberIds: ['ld2', 'x3', 'x1'] }, l1: { type: 'life', leaderIds: ['ml'], memberIds: ['ml', 'x1'] } };
const who = (ids, more) => Object.assign({ ids: [].concat(ids), settings: st, groups, careLeads: ['ld', 'ld2'] }, more);
const entry = more => { const e = Object.assign({ id: 'x1', open: true, level: 2, gid: 'g1', visitors: ['vis'], consent: 'person', since: '2026-12-01', levelOn: '2026-12-01', due: '2026-12-02' }, more); return Object.assign(e, V.share(e)); };

console.log('Who sees what (the same answers as firestore.rules)');
{
  const e = entry(), e0 = entry({ consent: 'none' }), e4 = entry({ id: 'x3', level: 4, gid: 'g2' });
  ok(V.share(e).forGroup === 'g1' && V.share(e).forList === true && V.share(e0).forGroup === '' && !V.share(e0).forList && !V.share(entry({ open: false })).forList,
    'forGroup and forList wait for consent; closing empties both');
  ok(V.canSeeEntry(who('p', { pastor: true }), e0) && V.canSeeEntry(who('co'), e0) && V.canSeeEntry(who('vis'), e0) && !V.canSeeEntry(who('ld'), e0),
    'before consent: the pastors, the coordinator and the named visitor – not the group\'s leaders');
  ok(V.canSeeEntry(who('ld'), e) && !V.canSeeEntry(who('ld2'), e) && !V.canSeeEntry(who('ld'), e4) && !V.canSeeEntry(who('sec'), e) && !V.canSeeEntry(who('sec'), e4),
    'the caring group\'s leader sees the entry; another group\'s leader and the secretary do not, even at care levels 1 and 2 (D3)');
  ok(V.canSeeIll(who('ld')) && V.canSeeIll(who('ld2')) && V.canSeeIll(who('sec')) && V.canSeeIll(who('p', { pastor: true })) && V.canSeeIll(who('co'))
    && !V.canSeeIll(who('vis')) && !V.canSeeIll(who('ml')) && !V.canSeeIll(who('ca')) && !V.canSeeIll(who('m')) && !V.canSeeIll(who('ad', { staff: true })),
    'the Seriously ill list\'s small record: the team, the secretary and every Care Group leader; not a named visitor, a Midweek Group leader, a communion assistant, a member or staff');
  const vIll = { pid: 'x1', gid: 'g1', ill: true, createdBy: 'vis', by: ['vis'] };
  ok(V.canSeeVisit(who('ld2'), vIll, e) && V.canSeeVisit(who('sec'), vIll, e) && !V.canSeeVisit(who('sec'), Object.assign({}, vIll, { ill: false }), e),
    'the visits made while someone is on the list stay readable by the secretary and every leader (the owner\'s answer, 12 Dec 2026)');
  const rec = V.illRecord(Object.assign({}, e, { card: { name: 'Ida Ill', ini: 'II' }, where: 'hospital', place: 'pl1', ward: 'Ward 3', why: 'ill', last: '2026-12-10', kin: 'A son' }));
  ok(JSON.stringify(rec) === JSON.stringify({ name: 'Ida Ill', level: 2, where: 'hospital', place: 'pl1', since: '2026-12-01', last: '2026-12-10' }),
    'illRecord: exactly six values from the entry (name, care level as a number, where, place, since, last) – never the ward, the reason or the next of kin');
  const bare = V.illRecord(entry({ level: 1, since: undefined }));
  ok(bare && bare.name === '' && bare.place === '' && bare.since === '' && bare.last === '' && bare.level === 1 && Object.keys(bare).length === 6, 'illRecord: empty texts where the entry has none');
  ok(V.illRecord(e0) === null && V.illRecord(e4) === null && V.illRecord(entry({ open: false })) === null && V.illRecord(entry({ level: 3 })) === null && V.illRecord(null) === null,
    'illRecord: nothing for someone not on the list (no consent, care level 3 or 4, closed)');
  ok(!V.canSeeEntry(who('ml'), e) && !V.canSeeEntry(who('ca'), e) && !V.canSeeEntry(who('m'), e), 'a Midweek Group leader, a communion assistant, a member: nothing');
  const n = (privacy, more) => Object.assign({ pid: 'x1', gid: 'g1', privacy, writerRole: 'other', createdBy: 'vis', about: '' }, more);
  ok(V.canReadNote(who('ld'), n(1), e) && V.canReadNote(who('ld'), n(2), e) && !V.canReadNote(who('ld'), n(3), e) && !V.canReadNote(who('ld'), n(1, { writerRole: 'pastor', createdBy: 'p' }), e),
    'a leader reads Team and Leader and pastors notes by non-pastors – never a pastor\'s note');
  ok(V.canReadNote(who('co'), n(1), e) && !V.canReadNote(who('co'), n(2), e) && V.canReadNote(who('vis', {}), n(1, { createdBy: 'p' }), e) && !V.canReadNote(who('vis'), n(2, { createdBy: 'p' }), e),
    'the coordinator and a named visitor: Team notes only');
  const m = n(3, { about: 'minister' });
  ok(V.canReadNote(who('cw'), m) && !V.canReadNote(who('pp', { pastor: true }), m) && !V.canReadNote(who('p', { pastor: true }), m) && !V.canReadNote(who('co'), m) && V.canReadNote(who('vis'), m),
    'a concern about a minister: the concern contacts who are not pastors, and its writer – no pastor, even one on the list');
  ok(V.mayRecord(who('vis'), 'x1', e) && V.mayRecord(who('ld'), 'x1', e) && !V.mayRecord(who('ld2'), 'x1', e) && V.mayRecord(who('c', { council: true }), 'x1', e) && !V.mayRecord(who('m'), 'x1', e),
    'who may record a visit: a named visitor, the caring group\'s leader, Council – not another group\'s leader or a member');
  ok(V.mayRecord(who('ca'), 'x3', e4, { kind: 'communion', round: { rows: { x3: {} } } }) && !V.mayRecord(who('ca'), 'x1', e, { kind: 'communion', round: { rows: { x3: {} } } }),
    'a communion assistant: only someone on this month\'s round');
  ok(V.mayTouch(who('vis'), e) && !V.mayTouch(who('vis'), entry({ open: false, visitors: ['vis'] })) && V.mayManage(who('co')) && !V.mayManage(who('vis')), 'touching and managing an entry');
  ok(V.visitGroup('x1', e).gid === 'g1' && V.visitGroup('x1', e).ill && V.visitGroup('x2', null, groups).gid === 'g1' && V.visitGroup('x1', null, groups).gid === '',
    'a visit\'s group comes from the entry; without one, the one Care Group they are in (two: none)');
  const closedE = entry({ open: false, visitors: [], forGroup: '', forList: false, closedWhy: 'recovered' });
  ok(V.visitGroup('x2', Object.assign({}, closedE, { id: 'x2' }), groups).gid === 'g1' && !V.visitGroup('x2', closedE, groups).ill && V.visitGroup('x2', closedE, groups).try.join() === 'g1,'
    && V.visitGroup('x1', e).try.join() === 'g1', 'a closed entry counts as none: each Care Group the person is in is tried, then none');
  ok(V.mayRecord(who('ld'), 'x1', closedE) && V.mayRecord(who('ld'), 'x1', entry({ consent: 'none', forGroup: '', forList: false })) && !V.mayRecord(who('ld2'), 'x1', closedE),
    'the caring group\'s leader may record a visit after the entry closes, and before the person agrees');
  ok(V.secondAdult(null, { birthDate: '2010-05-01' }, '2026-12-11') && !V.secondAdult(null, { birthDate: '1990-05-01' }, '2026-12-11') && V.secondAdult({ two: true }, {}, '2026-12-11')
    && V.secondAdult(null, { familyRole: 'child' }, '2026-12-11') && V.secondAdult(null, null, '2026-12-11') && V.under18({ birthDate: '2010-05-01' }, '2026-12-11') && !V.under18(null, '2026-12-11'),
    'a second adult is advised: under 18, when the entry says so, or when this phone doesn\'t know the person (no birth year)');
}

console.log('The care list');
{
  const e = entry({ level: 2, first: '', due: '' });
  ok(V.nextDue(e, {}).due === '2026-12-02' && V.nextDue(e, {}).kind === 'call', 'care level 2: a call within a day of being listed');
  ok(V.nextDue(entry({ level: 2, first: '2026-12-02', last: '2026-12-05' }), {}).due === '2026-12-12', '…then a visit every week from the last');
  ok(V.nextDue(entry({ level: 4, first: '' }), {}).due === '2026-12-08' && V.nextDue(entry({ level: 1, first: '' }), {}).due === '2026-12-01', 'care level 4 within a week; care level 1 the same day');
  ok(V.nextDue(entry({ level: 3, first: '' }), { careTimes: { 3: { first: 5 } } }).due === '2026-12-06', 'a church may change the times');
  ok(V.nextDue(entry({ dueSet: true, due: '2027-02-01' }), {}).due === '2027-02-01' && V.nextDue(entry({ open: false }), {}).due === '', 'a date set by hand stays; a closed entry has none');
  ok(V.minDue(entry({ level: 2, lastMin: '2026-12-03' }), {}) === '2026-12-17' && V.minDue(entry({ level: 3 }), {}) === '', 'a minister every 2 weeks at level 2; when asked at level 3');
  const ch = V.afterVisit(entry({ level: 2, first: '' }), { day: '2026-12-02', kind: 'visit', createdBy: 'vis' }, {}, false);
  ok(ch.first === '2026-12-02' && ch.onTime === true && ch.due === '2026-12-09' && ch.last === '2026-12-02' && ch.lastMin === undefined, 'a visit sets the first contact (on time: within a day), the next due date');
  ok(V.afterVisit(entry({ level: 2, first: '' }), { day: '2026-12-04', kind: 'visit', createdBy: 'vis' }, {}, false).onTime === false, '…3 days after being listed is late at care level 2');
  ok(V.afterVisit(entry({ level: 2, first: '' }), { day: '2026-12-02', kind: 'call', createdBy: 'p' }, {}, true).lastMin === '2026-12-02', 'a minister\'s visit is remembered');
  ok(V.overdue(entry({ due: '2026-12-01' }), '2026-12-09', 7) && !V.overdue(entry({ due: '2026-12-01' }), '2026-12-08', 7), 'overdue by more than a week');
  const f = V.followUps({ op: '2027-01-10', out: '2027-01-15', loss: '2026-12-20', done: ['b7'] }).map(x => x.code + '@' + x.day);
  ok(f.indexOf('op-1@2027-01-09') >= 0 && f.indexOf('op+3@2027-01-13') >= 0 && f.indexOf('out+7@2027-01-22') >= 0 && f.indexOf('meal3@2027-01-17') >= 0,
    'an operation: prayer the day before and a call 3 days after; a discharge: contact within a week and three meals');
  ok(f.indexOf('b30@2027-01-20') >= 0 && f.indexOf('b365@2027-12-20') >= 0 && f.indexOf('xmas@2027-12-25') >= 0 && !f.some(x => x.indexOf('b7@') === 0),
    'a death: 1 week, 1, 3 and 6 months, the first Christmas at least 14 days after, the anniversary; what was done is left out');
  ok(V.followUps({ loss: '2026-11-01' }).some(x => x.code === 'xmas' && x.day === '2026-12-25'), '…a death in November: that Christmas');
  const es = ['a', 'b', 'c', 'd', 'e', 'f'].map((id, i) => entry({ id, level: i === 0 ? 2 : i === 1 ? 2 : 4 }));
  const l = V.load('vis', es, {}, false);
  ok(l.count === 6 && l.warn.join() === 'many,level2', 'a visitor carrying 6, two at care level 2: warned (never blocked)');
  ok(V.load('vis', [entry({ level: 1 })], {}, false).warn.join() === 'level1' && V.load('vis', [entry({ level: 1 })], {}, true).warn.length === 0, 'care level 1 is for ministers');
  ok(V.logLine('2026-12-11T10:00', 'co', 'care level 2 > 3 (Ann’s)') === '2026-12-11 co care level 2 > 3 Anns' && /^[A-Za-z0-9 :>_|.-]*$/.test(V.logAdd(Array(35).fill('x'), 'y').join('|'))
    && V.logAdd(Array(35).fill('x'), 'y').length === 30, 'the log: plain letters, the last 30 lines');
  ok(V.initials('Ida Marié van der Berg-Smith') === 'IMVD' && V.initials('') === '' && V.initialsFor(['John May', 'Jane Mills', 'Ann Bo']).join() === 'JM1,JM2,AB', 'initials: at most 4 letters; two alike get a number when shown');
}

console.log('Reminders');
{
  const e = entry({ due: '2026-12-10', plan: '2026-12-12', op: '2026-12-20', card: { name: 'Ida Ill' } });
  const s = V.schedule(e, {}, { coordIds: ['co'], rector: 'rec', leaderIds: ['ld'], needs: [{ who: 'h1', by: '2026-12-14', done: false }] });
  ok(s.items.indexOf('late:2026-12-11:vis') >= 0 && s.items.indexOf('late3:2026-12-13:ld') >= 0 && s.items.indexOf('late3:2026-12-13:rec') >= 0 && s.items.indexOf('late3:2026-12-13:co') >= 0,
    'overdue: the visitor the day after; 3 days after, the leaders, and at care levels 1 and 2 the coordinator and the Rector');
  ok(s.items.indexOf('record:2026-12-14:vis') >= 0 && s.items.indexOf('pray:2026-12-19:rec') >= 0 && s.items.indexOf('help:2026-12-13:h1') >= 0, 'a missing record, prayer the day before an operation, help booked');
  ok(s.due === '2026-12-10' && s.ini === 'II' && s.to.indexOf('h1') >= 0 && s.items.every(x => /^[A-Za-z0-9:_-]+$/.test(x)), 'codes, dates and ids only; the same due date as the entry');
  ok(V.schedule(entry({ open: false }), {}, {}) === null, 'a closed entry has no timetable');
  const ch = V.churchSchedule(st, '2026-12-11', { pastorIds: ['p1'], ministerIds: ['p1'] });
  ok(ch.items.indexOf('list:2026-12-14:co') >= 0 && ch.items.indexOf('list:2026-12-14:rec') >= 0 && ch.to.indexOf('cw') >= 0 && ch.to.indexOf('p1') >= 0,
    'the church\'s: the Monday list to the coordinator and the Rector; the robot may reach the pastors and the concern contacts');
  ok(ch.items.some(x => /^round:[0-9-]+:ca$/.test(x)), '…the communion round, to the assistants and ministers, the week before');
  const own = V.ownSchedule('vis', { visitor: true, team: { renew: '2027-03-01' } }, '2026-12-11');
  ok(own.items.indexOf('visit:2026-12-14:vis') >= 0 && own.items.indexOf('return:2027-01-01:vis') >= 0 && own.items.indexOf('check:2027-01-30:vis') >= 0 && own.to.join() === 'vis',
    'a visitor\'s own: their week on Monday, the return on the 1st and the 4th, the check a month before');
  const r = V.remindersFor('vis', [s, own], '2026-12-11');
  ok(r.length === 1 && r[0].id === 'pc_late_20261211_vis' && r[0].care === 'late', 'their own app writes what is due today, to them: one message a kind a day');
  const w = V.robotWork([s, own], ['late:2026-12-11:vis'], '2026-12-13');
  ok(!w.vis && w.ld.indexOf('late3:2026-12-13:ld') >= 0 && w.h1.indexOf('help:2026-12-13:h1') >= 0, 'the robot: what is due, to each person, never twice');
  const rd = V.robotDue([Object.assign({ id: 'p1' }, s), Object.assign({ id: 'u_vis' }, own)], [V.sentKey('p1', 'late:2026-12-11:vis')], '2026-12-13');
  ok(!rd.vis && rd.ld.some(x => x.key === 'p1_late3_2026-12-13_ld' && x.ini === s.ini) && rd.h1.some(x => x.code === 'help'), 'the email robot: the same, keyed by timetable, with its initials');
  const late = V.robotDue([{ id: 'p2', items: ['help:2026-12-12:h1', 'pray:2026-12-12:co', 'late:2026-12-12:vis', 'help:2026-12-13:h2', 'pray:2026-12-13:co2'], to: ['h1', 'co', 'vis', 'h2', 'co2'], ini: 'AB' }], [], '2026-12-13');
  ok(!late.h1 && !late.co && late.vis.some(x => x.code === 'late') && late.h2.some(x => x.code === 'help') && late.co2.some(x => x.code === 'pray'),
    'the email robot: "tomorrow" (help, pray) only on its own day – dated yesterday it is dropped; a late visit from yesterday still goes');
  ok(V.flagTo('minister', { ministers: [{ id: 'p1' }], careConcernIds: ['p1', 'cw'] }).join() === 'cw', 'a concern about a minister is never emailed to a pastor');
  ok(V.sentence('late', ['II', 'JM']).text === 'A visit is overdue: {list}' && V.sentence('late', ['II', 'JM']).list === 'II, JM' && !/\b(level|hospital|ill|sick)\b/i.test(Object.values(V.SENTENCES).join(' ').replace('Care levels 1 and 2', '')),
    'the words: initials only, no care level, place or reason');
}

console.log('The concern contacts');
{
  const D = 864e5, at = Date.UTC(2026, 0, 10), ok1 = { on: 20260110, by: 'a' };
  ok(V.concernCheckDue(ok1, ['cw'], at + 364 * D) === '' && V.concernCheckDue(ok1, ['cw'], at + 365 * D) === '20270110', 'asked 12 months after the list was confirmed');
  ok(V.concernCheckDue(ok1, ['cw'], at + 379 * D) === '20270124' && V.concernCheckDue(ok1, ['cw'], at + 378 * D) === '20270110', '…again every 14 days until it is');
  ok(V.concernCheckDue(ok1, [], at + 400 * D) === '' && V.concernCheckDue(null, ['cw'], at) !== '', 'never with an empty list (Church health says so); at once if never confirmed');
  const t = V.concernNotices(['cw', 'old'], ['cw', 'new']);
  ok(JSON.stringify(t) === JSON.stringify([{ person: 'cw', kind: 'same' }, { person: 'new', kind: 'in' }, { person: 'old', kind: 'out' }]), 'a change: everyone on the old and new lists told; the one taken off once');
}

console.log('Counts and reports');
{
  const es = [entry({ id: 'a', level: 2, first: '2026-11-03', onTime: true, due: '2026-11-10' }), entry({ id: 'b', level: 4, first: '2026-11-20', onTime: false }), entry({ id: 'c', level: 4, comm: true }),
    entry({ id: 'd', level: 0, loss: '2026-10-25', done: ['b7'] })];
  const m = V.measures(es, [{ by: '2026-11-15', done: true, doneOn: '2026-11-14' }, { by: '2026-11-20', done: false }], { rows: { b: {} } }, '2026-11', '2026-12-01', {}, () => false);
  const g = id => m.find(x => x.id === id);
  ok(m.length === 7 && g('onTime').value === 0.5 && g('onTime').target === 0.9 && g('overdue').value === 1 && g('needsMet').value === 0.5 && g('communion').value === 0.5,
    'the seven measures: on time, overdue at levels 1 and 2, needs met, communion offered');
  ok(g('people').value[4] === 2 && g('people').value[2] === 1 && g('load5').value === 0 && g('bereave').of === 2 && g('bereave').value === 0.5, '…people by level, visitors over 5, bereavement contacts');
  const sx = V.statsOf('2026-11', m, { n: { visit: 5, communion: 2 } }, { fuel: 300, well: 'Good' });
  ok(Object.keys(sx).every(k => V.STAT_KEYS.indexOf(k) >= 0) && sx.visits === 7 && sx.communions === 2 && sx.onTime === 50 && !JSON.stringify(sx).match(/"[a-d]"/),
    'careStats: numbers only (and the coordinator\'s boxes), keys the rules allow');
  const c = V.council([{ visits: 3, kinds: { visit: 3 }, people: { 2: 1 } }, { visits: 4, kinds: { visit: 2, call: 2 }, people: { 2: 2 } }], [{ visits: 1 }]);
  ok(c.now.visits === 7 && c.now.kinds.call === 2 && c.before.visits === 1 && c.now.people[2] === 2 && V.yearly([{ visits: 1, people: { 1: 1 } }]).people === undefined,
    'Council: this period and the last; the yearly report never shows people by level');
  ok(V.notVisited({ h: { h1: '2026-11-01', h2: '2026-01-01' } }, ['h1', 'h2', 'h3'], 3, '2026-12-11').join() === 'h2,h3' && V.coverage({ h: { h1: '2026-11-01' } }, ['h1', 'h2'], 3, '2026-12-11') === 0.5,
    'not visited in N months, and the coverage ring, from one record');
  ok(V.roundWeek('2026-12') === '2026-12-07' && V.roundWeek('2027-08') === '2027-08-02', 'the round: the week after the first Sunday');
  ok(Object.keys(V.roundFor([entry({ id: 'a', level: 4, card: { name: 'A' } }), entry({ id: 'b', level: 2, comm: true }), entry({ id: 'c', level: 4, consent: 'none' }), entry({ id: 'd', level: 2 })])).join() === 'a,b',
    'the month\'s list: care level 4 and anyone who asked, once they agreed');
  ok(V.roundEmpty({ week: '2026-12-07', rows: {}, done: {} }) && V.roundEmpty({}) && !V.roundEmpty({ rows: { a: {} }, done: {} }) && !V.roundEmpty({ rows: {}, done: { a: {} } }) && !V.roundEmpty(null),
    'only a round with nobody on it and no ticks is empty (it may be made again)');
  ok(JSON.stringify(V.fuzz(-29.48731, 30.23109)) === '{"lat":-29.49,"lng":30.23}', 'area-only pins');
  const sw = V.sweep([{ id: 'a', open: false, closedAt: '2021-01-01' }, { id: 'b', open: false, closedAt: '2021-01-01', hold: true }, { id: 'c', open: false, closedWhy: 'declined', closedAt: '2026-11-01' },
    { id: 'd', open: true }], [{ id: 'v1', pid: 'a' }, { id: 'v2', pid: 'b' }, { id: 'v3', pid: 'z', createdAt: '2020-01-01' }, { id: 'v4', pid: 'd', createdAt: '2020-01-01' }], '2026-12-11', 60);
  ok(sw.care.join() === 'a,c' && sw.visits.join() === 'v3', 'past its date: 60 months after care ended (30 days after a refusal); never held; kept while still cared for; '
    + 'a listed person\'s visits go with their entry (asked for by person), a visit to someone never listed on its own');
  const sw2 = V.sweep([{ id: 'd', open: true }], [], '2026-12-11', 60, [{ id: 'r1', at: '2020-01-01' }, { id: 'r2', pid: 'd', at: '2020-01-01' }, { id: 'r3', at: '2026-01-01' }, { id: 'r4', pid: 'z', at: '2020-01-01' }]);
  ok(sw2.refs.join() === 'r1,r4', 'a referral about nobody on the list goes 60 months after it was sent; one about someone listed goes with them');
  const cut = V.cutoffs('2026-12-11', 60);
  ok(cut.closed === '2022-01-06' && cut.ym === '2022-01' && cut.returnsYm === '2025-12' && cut.monthYm === '2021-12' && V.cutoffs('2026-12-11', 6).returnsYm === '2025-12',
    'the clean-up\'s dates: entries closed before the cut-off, returns 12 months, the monthly summary and the round visitsKeep months');
  const h = V.healthLines({ entries: [entry({ due: '2026-12-01' })], settings: { careConcernIds: [] }, careLeads: ['ld', 'gone'], leaderIds: ['ld'], visitors: ['vis'], returns: {}, team: [{ renew: '2026-11-01' }] }, '2026-12-11');
  ok(['careLate', 'careCheck', 'careReturn', 'careLeads', 'careConcernEmpty'].every(id => h.some(x => x.id === id)) && h.every(x => typeof x.n === 'number'), 'Church health: counts only');
}
console.log('Count again: a month\'s counts and each household\'s last visit, worked out from its visits');
{
  const people = [{ id: 'a1', familyId: 'fa' }, { id: 'a2', familyId: 'fa' }, { id: 'b1' }, { id: 'c1', familyId: 'fc' }, { id: 'd1', familyId: 'fd' }];
  ok(V.household(people[0]) === 'fa' && V.household(people[2]) === 'b1' && V.household({ id: 'x', householdId: 'hx' }) === 'hx' && V.household(null) === '', 'a household is its family record; a person with none is their own');
  const v = (id, pid, day, more) => Object.assign({ id, pid, hh: pid, day, kind: 'visit', createdBy: 'w1', createdAt: { seconds: Date.parse(day) / 1000 } }, more);
  const vs = [v('1', 'a1', '2026-12-02'), v('2', 'a2', '2026-12-09', { hh: 'fa', kind: 'call', createdBy: 'w2' }), v('3', 'b1', '2026-12-05'), v('4', 'b1', '2026-12-20', { void: { why: 'wrong day' } }),
    v('5', 'c1', '2026-12-11', { void: { why: 'nobody home' } }), v('6', 'd1', '2026-12-03', { hh: 'fd' }), v('7', 'b1', '2026-11-30')];
  const h = { a1: '2026-12-02', a2: '2026-12-15', b1: '2026-12-20', c1: '2026-12-11', fd: '2027-01-04', zz: '2026-12-01' }, r = V.recount(vs, '2026-12', { h }, people);
  ok(r.visits === 4 && r.n.visit === 3 && r.n.call === 1 && r.by.w1 === 3 && r.by.w2 === 1, 'mistakes and other months are left out: by kind, and by who recorded it');
  ok(r.v === '4', '… it names the newest visit, a mistake too: the rules want a visit that exists');
  ok(r.set.fa === '2026-12-09' && r.drop.join() === 'a2' && r.set.b1 === '2026-12-05', 'a last visit under an older key (the person) that is too late goes, and the household\'s own is put right');
  ok(!('fd' in r.set) && !('zz' in r.set) && r.drop.indexOf('zz') < 0, 'a visit in a later month stays the last one; a household with no visit in this month is left alone');
  ok(r.look.length === 1 && r.look[0].key === 'fc' && r.look[0].keys.slice().sort().join() === 'c1,fc', 'a household whose only visit was a mistake: its earlier visits must be looked up');
  const none = V.lastFix({ set: {}, drop: [] }, h, 'fc', ['c1', 'fc'], ''), old = V.lastFix({ set: {}, drop: [] }, h, 'fc', ['c1', 'fc'], '2026-08-01');
  ok(none.drop.join() === 'c1' && !Object.keys(none.set).length && old.set.fc === '2026-08-01' && old.drop.join() === 'c1', '… none left: the date goes; an earlier one: that is the date');
  const e = V.recount([], '2026-12', null, people); ok(e.v === '' && e.visits === 0 && !e.look.length && !Object.keys(e.set).length, 'no visits: nothing to count');
}
console.log('Closing as declined: a confirmation for a current member, staff, a child or anyone the phone can\'t tell about; never a refusal');
{
  const p = more => Object.assign({ id: 'x1', category: 'Church Partner', familyRole: 'adult', active: true }, more), e = entry(), W = (x, en) => V.declineWarning(x, en || e);
  ok(W(p()) === 'member', 'a current member (an adult Church Partner who hasn\'t left): "member"');
  ok(W(p({ active: false, category: 'Former member' })) === false && W(p({ active: false })) === false && W(p({ category: 'Former member' })) === false, '… not someone who has left or been marked inactive');
  ok(W(p({ category: 'Deceased', active: false, deceasedAt: '2026-12-01' })) === false && W(p({ deceasedAt: '2026-12-01' })) === false && W(p({ category: 'Deceased' })) === false, '… nor someone who has died');
  ok(W(p({ category: 'Attender' })) === false && W(p({ category: 'Visiting Minister' })) === false, '… nor an Attender or a Visiting Minister');
  ok(W(p({ mergedInto: 'x9' })) === false && W(p({ binnedAt: '2026-12-01' })) === false && W(p(), entry({ open: false })) === false && W(null, entry({ open: false })) === false,
    '… nor a merged or binned record, or an entry already closed');
  ok(W(p({ category: 'Staff' })) === 'check' && W(p({ category: 'Staff', active: false })) === false, 'staff still at the church: "check"');
  ok(W(p({ familyRole: 'child' })) === 'check' && W(p({ familyRole: 'child', category: 'Staff' })) === 'check' && W(p({ familyRole: 'child', category: '' })) === 'check',
    'a child (Church Partner, Staff or unknown): "check"');
  ok(W(p({ familyRole: 'child', active: false })) === false && W(p({ familyRole: 'child', deceasedAt: '2026-12-01' })) === false && W(p({ familyRole: 'child', category: 'Attender' })) === false,
    '… but not a child who has left or died, or is an Attender');
  ok(W(null) === 'check' && W(undefined) === 'check', 'someone this phone doesn\'t know at all: "check"');
  ok(W({ id: 'x2', category: '', active: true, inDirectory: true }) === 'check' && W({ id: 'x3', active: true }) === 'check', 'a record from the church directory (no category): "check"');
  ok(W(p({ nameOnly: true })) === 'check' && W(p({ nameOnly: true, category: 'Attender' })) === 'check', 'a record from the names list, whatever category it filled in: "check"');
}
console.log('Reopening a closed entry (0.150.1)');
{
  const closed = entry({ open: false, level: 0, levelEnd: 2, visitors: [], first: '2026-10-01', onTime: true, plan: '2026-10-09', last: '2026-11-20', closedWhy: 'recovered',
    closedAt: '2026-11-25T10:00:00Z', closedBy: 'co', done: ['op+3'], op: '2026-10-05', consent: 'person', times: 1, log: ['2026-11-25 co closed recovered'] });
  const r = V.reopen(closed, '2026-12-12');
  ok(r && r.set.open === true && r.set.level === 2 && r.set.since === '2026-12-12' && r.set.levelOn === '2026-12-12' && r.set.dueSet === false,
    'open again from today, at the care level it ended at');
  ok(V.reopen(closed, '2026-12-12', 4).set.level === 4 && V.reopen(entry({ open: false, levelEnd: 0, why: 'bereaved' }), '2026-12-12').set.level === 0, '… or the level asked for (0 for Bereaved or Other)');
  ok(['first', 'onTime', 'plan', 'closedAt', 'closedWhy', 'closedBy'].every(k => r.drop.indexOf(k) >= 0) && r.drop.length === 6,
    'the first contact is measured again; the closing and an old plan go');
  ok(['last', 'done', 'op', 'consent', 'times', 'log'].every(k => r.drop.indexOf(k) < 0 && !(k in r.set)), 'kept: the last visit, the follow-ups and their dates, consent, times, the log');
  ok(V.reopen(entry({ open: false }), '2026-12-12').drop.length === 0, 'only boxes it has are dropped');
  ok(V.reopen(entry(), '2026-12-12') === null && V.reopen(null, '2026-12-12') === null, 'an open entry, or none: nothing to reopen');
  const e2 = Object.assign({}, closed, r.set); r.drop.forEach(k => delete e2[k]);
  ok(V.nextDue(e2, {}).due === V.add('2026-12-12', V.TIMES[2].first), 'its next date counts from today, as for someone new at that level');
  ok(V.share(e2).forGroup === 'g1' && V.share(e2).forList === true && V.share(Object.assign({}, e2, { consent: 'no' })).forGroup === '', 'shared again only with consent (a "no" stays "no")');
  ok(V.reopenWarning(Object.assign({}, closed, { closedWhy: 'died' })) === 'died' && V.reopenWarning(Object.assign({}, closed, { closedWhy: 'declined' })) === 'declined'
    && V.reopenWarning(closed) === '' && V.reopenWarning(entry({ closedWhy: 'died' })) === '', 'a second look for someone who died or asked not to be listed');
}
console.log('Who may choose who does what (Settings → Pastoral care; as firestore.rules allows for settings/church)');
{
  const can = me => ['coord', 'visitors', 'secretary'].filter(job => V.mayChoose(job, me)).join();
  ok(can({ admin: true }) === 'coord,visitors,secretary', 'an Administrator, with or without a care job: all three');
  ok(can({ pastor: true, rector: true }) === 'coord,visitors', 'the Rector: the coordinator and deputy and the visitors – the secretary only with the settings tick');
  ok(can({ pastor: true, rector: true, settingsTick: true }) === 'coord,visitors,secretary', '… the Rector with the settings tick: all three');
  ok(can({ pastor: true }) === 'visitors' && can({ pastor: true, settingsTick: true }) === 'visitors,secretary', 'another Pastor: the visitors, and with the settings tick the secretary – never the coordinator');
  ok(can({ coord: true }) === 'visitors', 'the coordinator or deputy: the visitors only');
  ok(can({}) === '' && can(null) === '' && can({ settingsTick: true }) === '' && !V.mayChoose('communion', { admin: true }), 'anyone else, and a job this does not know: none');
}
console.log(fails ? `\n${fails} FAILED` : '\nAll passed');
process.exit(fails ? 1 : 0);
