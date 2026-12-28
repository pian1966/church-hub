/* Tests for js/today.js (the page for the day of a service: who is on, who said no, what is empty). Run: node tests/today.test.js */
'use strict';
const fs = require('fs'), path = require('path');
const Today = require('../js/today.js');
let fails = 0;
function ok(c, what) { if (!c) { fails++; console.log('  ✗ ' + what); } else console.log('  ✓ ' + what); }

const DAY = '2027-01-03';
const svc = (id, more) => Object.assign({ id, date: DAY, time: '10:00', name: 'Morning' }, more);
const teams = [{ id: 'welcome', name: 'Welcome' }, { id: 'tech', name: 'Tech' }];
const positions = [{ id: 'door', teamId: 'welcome', name: 'Door', needed: 2 }, { id: 'sound', teamId: 'tech', name: 'Sound', needed: 1 }, { id: 'proj', teamId: 'tech', name: 'Projection', needed: 1 }];
const put = (id, serviceId, positionId, personId, status, more) => Object.assign({ id, serviceId, positionId, personId, status, askedAt: 1 }, more);
const data = more => Object.assign({ services: [svc('s1')], teams, positions, assignments: [], periods: [{ id: '2027-01', state: 'published' }], specialSlots: [], noCommunion: [] }, more);
const all = { all: true };
const dept = (res, id, i) => res.services[i || 0].departments.filter(d => d.id === id)[0];
const pos = (res, d, p) => dept(res, d).positions.filter(x => x.id === p)[0];

console.log('Which day, which services');
let r = Today.page(data(), DAY, all);
ok(r.services.length === 1 && r.services[0].state === 'on' && r.need === 4 && r.mine === 3, 'an empty published day: four places to fill in three positions');
ok(Today.page(data(), '2027-01-04', all).services.length === 0, 'the day after has no service');
ok(Today.page(data({ services: [svc('s1', { cancelled: true })] }), DAY, all).services.length === 0, 'a cancelled service is left out');
r = Today.page(data({ services: [svc('late', { time: '18:00' }), svc('early', { time: '08:00' })] }), DAY, all);
ok(r.services.map(e => e.service.id).join() === 'early,late' && r.need === 8, 'two services, the earlier first, and their places added up');
ok(Today.page(data(), DAY, null).services.length === 0, 'nobody to see it: nothing is worked out');

console.log('Published only');
const one = [put('a1', 's1', 'sound', 'p1', 'accepted')];
ok(Today.page(data({ periods: [{ id: '2027-01', state: 'draft' }], assignments: one }), DAY, all).services[0].state === 'draft', 'a draft month shows no roster');
r = Today.page(data({ periods: [{ id: '2027-01', state: 'ready' }], assignments: one }), DAY, all);
ok(r.services[0].state === 'draft' && !r.services[0].departments.length && r.need === 0, 'nor a month that is ready but not published');
ok(Today.page(data({ periods: [] }), DAY, all).services[0].state === 'none', 'a month with no record and nobody on it: nothing rostered, so nothing is "empty"');
ok(Today.page(data({ periods: [], assignments: one }), DAY, all).services[0].state === 'on', 'a month with no record and somebody on it is published (as before drafts)');
r = Today.page(data({ assignments: [put('a1', 's1', 'sound', 'p1', 'pending', { state: 'draft' })] }), DAY, all);
ok(pos(r, 'tech', 'sound').people.length === 0 && pos(r, 'tech', 'sound').open.length === 1, 'a draft scheduled position is not shown');

console.log('Answers and empty places');
r = Today.page(data({ assignments: [put('a1', 's1', 'door', 'p1', 'accepted'), put('a2', 's1', 'door', 'p2', 'pending'), put('a3', 's1', 'sound', 'p3', 'declined', { reason: 'ill', note: 'ill' }),
  put('a4', 's1', 'proj', 'p4', 'pending', { askedAt: Today.NOT_ASKED })] }), DAY, all);
ok(pos(r, 'welcome', 'door').people.map(x => x.answer).join() === 'yes,waiting' && !pos(r, 'welcome', 'door').open.length, 'yes and not answered, both places filled');
const sound = pos(r, 'tech', 'sound');
ok(sound.people.length === 0 && sound.open.length === 1 && sound.open[0].declined.personId === 'p3' && sound.open[0].declined.answer === 'no', 'a place someone said no to is open, with who it was');
ok(pos(r, 'tech', 'proj').people[0].answer === 'untold' && r.untold.length === 1 && r.untold[0].aid === 'a4' && r.untold[0].teamId === 'tech', 'someone added and not told yet');
ok(r.need === 1 && dept(r, 'tech').need === 1 && dept(r, 'welcome').need === 0, 'one place to fill, in Tech');
ok(!/ill|reason|note/.test(JSON.stringify(r.services[0].departments)), 'why they said no is never passed on');

r = Today.page(data({ assignments: [put('a1', 's1', 'sound', 'p3', 'declined'), put('a2', 's1', 'sound', 'p4', 'accepted'), put('a3', 's1', 'door', 'p5', 'accepted', { trainee: true })] }), DAY, all);
ok(pos(r, 'tech', 'sound').people.map(x => x.answer).join() === 'no,yes' && !pos(r, 'tech', 'sound').open.length, 'someone who said no and has been replaced is listed, with no open place');
ok(pos(r, 'welcome', 'door').people[0].learning === true && pos(r, 'welcome', 'door').open.length === 2, 'someone learning doesn’t fill a place');

console.log('Positions that only run sometimes');
const special = [{ id: 'bread', teamId: 'welcome', name: 'Communion', needed: 1, communion: true }];
ok(Today.page(data({ positions: special, noCommunion: ['s1'] }), DAY, all).need === 0, 'a communion position at a service without communion needs nobody');
ok(Today.page(data({ positions: special }), DAY, all).need === 1, 'and needs someone at a service with it');
ok(Today.page(data({ positions: [{ id: 'x', teamId: 'welcome', name: 'Crèche', needed: 1, times: ['08:00'] }] }), DAY, all).need === 0, 'a position of the 8:00 service is not empty at 10:00');

console.log('A department’s leader');
const roster = [put('a1', 's1', 'door', 'p1', 'declined', { reason: 'ill' }), put('a2', 's1', 'door', 'p2', 'pending'), put('a3', 's1', 'sound', 'p3', 'pending', { askedAt: Today.NOT_ASKED })];
r = Today.page(data({ assignments: roster }), DAY, { all: false, led: ['tech'] });
ok(r.services[0].departments.map(d => d.id).join() === 'tech,welcome' && dept(r, 'tech').answers && !dept(r, 'welcome').answers, 'their own department first, with answers; the other without');
ok(JSON.stringify(dept(r, 'welcome').positions) === JSON.stringify([{ id: 'door', name: 'Door', people: [{ personId: 'p2' }] }]), 'the other department is names only: who is on, never who said no, an answer or an empty place');
ok(r.need === 1 && r.mine === 2 && r.untold.length === 1, 'only their own places are counted (projection is empty)');
r = Today.page(data({ assignments: roster }), DAY, { all: false, led: [] });
ok(r.services[0].departments.every(d => !d.answers) && r.need === 0, 'someone who leads nothing gets no answers and no empty places');

console.log('The same "not told yet" mark as the roster');
ok(new RegExp('NOT_ASKED = ' + Today.NOT_ASKED + '\\b').test(fs.readFileSync(path.join(__dirname, '../js/mod-rosters.js'), 'utf8')), 'js/mod-rosters.js writes the same value');

console.log(fails ? `\n${fails} test(s) FAILED` : '\nAll Serving today tests passed');
process.exit(fails ? 1 : 0);
