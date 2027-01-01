/* Tests for js/getting-started.js (the steps to a church's first roster). Run: node tests/getting-started.test.js */
'use strict';
const G = require('../js/getting-started.js');
let fails = 0;
function ok(c, what) { if (!c) { fails++; console.log('  ✗ ' + what); } else console.log('  ✓ ' + what); }

const TODAY = '2026-12-23';
const data = more => Object.assign({ today: TODAY, draftsOn: true, admin: true, services: [], teams: [], positions: [], skills: [], people: [], assignments: [], rosterPeriods: [], awayAsks: [] }, more);
const state = (d, id) => (G.steps(d).filter(s => s.id === id)[0] || {}).state;
const ids = d => G.steps(d).map(s => s.id).join();
const nextId = d => (G.next(G.steps(d)) || {}).id;
const soon = { id: 's1', date: '2027-01-03' }, team = { id: 't1' }, pos = { id: 'p1', teamId: 't1' }, person = { id: 'a' };
const draft = { id: 'x', serviceId: 's1', positionId: 'p1', personId: 'a', status: 'pending', state: 'draft' };

console.log('An empty church');
const empty = data();
ok(ids(empty) === 'services,departments,people,who,away,fill,publish', 'the seven steps, in order, and no Prepare');
ok(G.steps(empty).map(s => s.n).join('') === '1234567' && G.TOTAL === 7, 'numbered 1 to 7');
ok(G.steps(empty).map(s => s.state).join() === 'todo,todo,todo,confirm,todo,todo,todo', 'nothing is ticked, and Who rosters says Confirm');
ok(G.done(G.steps(empty)) === 0 && nextId(empty) === 'services' && G.show(empty), '0 of 7, Services next, the card shows');
ok(G.steps(empty).filter(s => s.optional).map(s => s.id).join() === 'who,away', 'Who rosters and Ask who’s away are optional');
ok(G.steps(empty).every(s => !!s.to !== !!s.act), 'every step has one place to go');

console.log('Each state');
ok(state(data({ services: [soon] }), 'services') === 'done', 'a coming service date');
ok(state(data({ services: [{ id: 's', date: TODAY }] }), 'services') === 'done', '…today counts');
ok(state(data({ services: [{ id: 's', date: '2026-12-20' }] }), 'services') === 'todo', '…a past one doesn’t');
ok(state(data({ services: [Object.assign({ cancelled: true }, soon)] }), 'services') === 'todo', '…nor a cancelled one');
ok(state(data({ teams: [team] }), 'departments') === 'todo' && state(data({ positions: [pos] }), 'departments') === 'todo' && state(data({ teams: [team], positions: [pos] }), 'departments') === 'done', 'a department and a position in it');
const full = { teams: [team], positions: [pos], people: [person] };
ok(state(data(Object.assign({ skills: [{ personId: 'a', positionId: 'p1' }] }, full)), 'people') === 'done', 'someone in a position');
ok(state(data(Object.assign({ skills: [{ personId: 'gone', positionId: 'p1' }] }, full)), 'people') === 'todo', '…not someone who is no longer there');
ok(state(data(Object.assign({}, full, { skills: [{ personId: 'a', positionId: 'p1' }], people: [{ id: 'a', active: false }] })), 'people') === 'todo', '…nor someone who has left');
ok(state(data(Object.assign({ skills: [{ personId: 'a', positionId: 'other' }] }, full)), 'people') === 'todo', '…nor in a position that was deleted');
ok(state(data({ teams: [{ id: 't1', rosteredBy: 'leaders', leaderIds: ['a'] }] }), 'who') === 'done', 'a department with a leader who rosters it');
ok(state(data({ teams: [{ id: 't1', rosteredBy: 'leaders', leaderIds: [] }] }), 'who') === 'confirm' && state(data({ teams: [{ id: 't1', rosteredBy: 'office', leaderIds: ['a'] }] }), 'who') === 'confirm', '…otherwise Confirm, never a tick');
ok(state(data({ awayAsks: [{ to: '2027-03-31' }] }), 'away') === 'done' && state(data({ awayAsks: [{ to: '2026-09-30' }] }), 'away') === 'todo', 'a days-away ask for dates still to come');
ok(state(data({ services: [soon], assignments: [draft] }), 'fill') === 'done' && state(data({ services: [soon], assignments: [draft] }), 'publish') === 'todo', 'a draft with someone in it: filled, not published');
ok(state(data({ services: [soon], assignments: [Object.assign({}, draft, { status: 'declined' })] }), 'fill') === 'todo', '…someone who said no doesn’t fill it');
ok(state(data({ services: [{ id: 's1', date: '2026-12-06' }], assignments: [draft] }), 'fill') === 'todo', '…nor a draft of dates gone by');
ok(state(data({ rosterPeriods: [{ id: '2027-01', state: 'draft' }] }), 'fill') === 'todo', 'an empty draft month isn’t filled');

console.log('What comes next');
const ready = Object.assign({ services: [soon], skills: [{ personId: 'a', positionId: 'p1' }] }, full);
ok(nextId(data({ services: [soon] })) === 'departments' && nextId(data({ services: [soon], teams: [team], positions: [pos] })) === 'people', 'one step after another');
ok(nextId(data(ready)) === 'fill', 'the optional steps are passed over');
const january = ['03', '10', '17', '24', '31'].map((d, i) => ({ id: 's' + (i + 1), date: '2027-01-' + d }));   // every Sunday: the open roster has its dates
const filled = data(Object.assign({}, ready, { services: january, assignments: [draft], rosterPeriods: [{ id: '2027-01', state: 'ready' }] }));
ok(nextId(filled) === 'publish' && G.done(G.steps(filled)) === 4 && G.show(filled), 'then Check and publish: 4 of 7');

console.log('Services: the open roster has dates to its end');
const Q1 = ['2027-01', '2027-02', '2027-03'], blockOf = ym => Q1.indexOf(ym) >= 0 ? Q1 : [ym];
const drafts = Q1.map(id => ({ id, state: 'draft' }));
const sundays = (from, to) => { const out = []; for (let t = Date.parse(from + 'T00:00:00Z'); t <= Date.parse(to + 'T00:00:00Z'); t += 7 * 864e5) { const d = new Date(t).toISOString().slice(0, 10); out.push({ id: 's' + d, date: d }); } return out; };
const quarter = services => data({ today: '2026-12-12', services, rosterPeriods: drafts, blockOf });
const step = d => G.steps(d).filter(s => s.id === 'services')[0];
const part = quarter(sundays('2026-12-13', '2027-03-07'));
ok(step(part).state === 'todo' && step(part).until === '2027-03-07', 'a quarter with dates until 7 March only: not done, and says until when');
ok(G.datesShort(part).from === '2027-01-01' && G.datesShort(part).to === '2027-03-31', '…from the roster’s first day to its last');
const all = quarter(sundays('2026-12-13', '2027-03-28'));
ok(step(all).state === 'done' && !step(all).until && !G.datesShort(all), 'every week to the end has a date: done');
ok(step(quarter(sundays('2026-12-13', '2027-03-28').filter(s => s.date !== '2027-02-07'))).until === '2027-01-31', 'a week with none in the middle: until the date before it');
ok(state(quarter(sundays('2026-12-13', '2027-03-28').map(s => Object.assign(s, { cancelled: s.date === '2027-02-07' }))), 'services') === 'done', '…a cancelled service is still a date');
ok(state(quarter(sundays('2027-01-02', '2027-03-27').concat({ id: 'x', date: '2027-03-28' })), 'services') === 'done', 'a Saturday service is that week’s date');
ok(step(quarter(sundays('2026-12-13', '2026-12-27'))).until === '2026-12-27', 'no dates in the roster at all: until the last one before it');
ok(state(data({ today: '2026-12-12', services: sundays('2026-12-13', '2026-12-20'), rosterPeriods: [{ id: '2027-01', state: 'published' }], blockOf }), 'services') === 'done', 'no open roster: a coming date is enough');
ok(state(data({ draftsOn: false, today: '2026-12-12', services: [soon], rosterPeriods: drafts, blockOf }), 'services') === 'done', '…as with drafts off');
ok(state(data({ services: [soon], rosterPeriods: [{ id: '2026-11', state: 'draft' }] }), 'services') === 'done', 'a draft month already gone by doesn’t count');

console.log('Published');
const out = data(Object.assign({ assignments: [Object.assign({}, draft, { state: 'published' })], rosterPeriods: [{ id: '2027-01', state: 'published' }] }, ready));
ok(G.released(out) && !G.show(out) && state(out, 'publish') === 'done' && state(out, 'fill') === 'done', 'a published month: the card goes');
ok(!G.show(data({ rosterPeriods: [{ id: '2027-01', state: 'published' }] })), '…even with its people taken off since');
ok(!G.show(data({ assignments: [{ id: 'y', serviceId: 's1', status: 'pending' }] })), 'a month with no record reads as published: volunteers see it');

console.log('Prepare existing rosters');
const old = data(Object.assign({ draftsOn: false, assignments: [{ id: 'x', serviceId: 's1', status: 'accepted' }] }, ready));
ok(ids(old).split(',')[0] === 'prepare' && G.steps(old).length === 8 && G.steps(old)[0].n === 0, 'first, for an Administrator with rosters and no drafts');
ok(nextId(old) === 'prepare' && G.show(old), '…and it is the next step');
ok(state(old, 'publish') === 'confirm' && !G.released(old), '…publishing can’t be told yet: Confirm');
ok(G.done(G.steps(old)) === 4, '…and it isn’t counted among the seven (4 done)');
const coordinator = Object.assign({}, old, { admin: false });
ok(ids(coordinator).indexOf('prepare') < 0 && !G.show(coordinator), 'a Roster coordinator there: no Prepare, and no card');
ok(ids(data({ draftsOn: false })).indexOf('prepare') < 0 && G.show(data({ draftsOn: false, admin: false })), 'a new church with nothing scheduled never sees it, and the card shows');
ok(ids(data({ assignments: [draft] })).indexOf('prepare') < 0, 'nor a church with drafts on');

console.log('Make a roster: the office rosters, its leaders do, or both');
const office = { id: 't1', rosteredBy: 'office' }, led = { id: 't2', rosteredBy: 'leaders', leaderIds: ['a'] };
ok(state(data({ teams: [office, Object.assign({}, office, { id: 't2' })] }), 'who') === 'confirm', 'the office rosters every department: Confirm');
ok(state(data({ teams: [led] }), 'who') === 'done' && state(data({ teams: [office, led] }), 'who') === 'done', 'leaders, or a mix: ticked');
ok(G.done(G.steps(data(Object.assign({}, ready, { teams: [team, led] })))) === 4, 'half-way: services, departments, people and who rosters – 4 of 7');
ok(G.steps(data({ teams: [led] })).map(s => s.id).join() === ids(data()), '…the same seven steps whoever rosters');

console.log('Each regular service: one that runs out is spoken for (walk-through 2, F1)');
{
  const week = (first, last, slot, more) => { const out = []; for (let t = Date.parse(first + 'T00:00:00Z'); t <= Date.parse(last + 'T00:00:00Z'); t += 7 * 864e5) { const d = new Date(t).toISOString().slice(0, 10); out.push(Object.assign({ id: slot + d, date: d, time: slot, slot: slot }, more)); } return out; };
  const march = (services, more) => data(Object.assign({ today: '2027-01-27', services: services, rosterPeriods: [{ id: '2027-03', state: 'draft' }], slots: ['10:00', '17:00'] }, more));
  const both = week('2027-01-03', '2027-03-28', '10:00').concat(week('2027-01-03', '2027-02-21', '17:00'));
  let short = G.datesShort(march(both));
  ok(short && short.until === '2027-02-21' && short.slot === '17:00', 'the 17:00 services stop before March: ' + JSON.stringify(short));
  ok(state(march(both), 'services') === 'todo', '…so the Services step is not ticked');
  ok(G.datesShort(march(week('2027-01-03', '2027-03-28', '10:00').concat(week('2027-01-03', '2027-03-14', '17:00')))).until === '2027-03-14', '…also when they stop inside the open roster');
  ok(G.datesShort(march(week('2027-01-03', '2027-03-28', '10:00').concat(week('2027-01-03', '2027-03-28', '17:00')))) === null, 'both to the end: nothing said');
  ok(G.datesShort(march(both, { today: '2027-03-25' })) === null, 'not held in the last four weeks: nothing said');
  ok(G.datesShort(march(both, { slots: ['10:00'] })) === null, 'no longer a regular service in Settings: nothing said');
  const stopped = both.map(s => s.id === '17:002027-02-21' ? Object.assign({}, s, { ended: true }) : s);
  ok(G.datesShort(march(stopped)) === null, 'Stop holding a regular service marked the last one: nothing said');
  ok(G.datesShort(march(stopped.concat(week('2027-03-07', '2027-03-07', '17:00')))).slot === '17:00', '…and it is spoken for again once dates are added after it');
  ok(G.datesShort(march(week('2027-01-03', '2027-03-28', '10:00').concat(week('2027-01-03', '2027-02-21', '17:00', { special: true })))) === null, 'a special service is not a regular one');
  const all = G.datesShort(march(week('2027-01-03', '2027-02-21', '10:00').concat(week('2027-01-03', '2027-02-21', '17:00'))));
  ok(all.until === '2027-02-21' && !all.slot, 'all of them stop together: one line, naming none');
}
if (fails) { console.log('\n' + fails + ' getting started test(s) FAILED'); process.exit(1); }
console.log('\nAll getting started tests passed');
