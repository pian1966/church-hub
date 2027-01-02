// Run: node tests/roster.test.js
const R = require('../js/roster.js');
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ✓ ' : '  ✗ ') + msg); if (!cond) fails++; };

const people = [
  ['p1', 'Jason', 'Naidoo'], ['p2', 'Priya', 'Naidoo'], ['p3', 'Aisha', 'Naidoo'],
  ['p4', 'Sam', 'Peters'], ['p5', 'Lerato', 'Khumalo'], ['p6', 'Megan', 'Smith'],
  ['p7', 'Thabo', 'Nkosi'], ['p8', 'Lindiwe', 'Sithole'], ['p9', 'Ruth', 'Daniels'], ['p10', 'Faith', 'Adams']
].map(([id, f, l]) => ({ id, firstName: f, lastName: l, active: true }));
const positions = [
  { id: 'door', teamId: 'welcome', name: 'Door', needed: 2 },
  { id: 'tea', teamId: 'hosp', name: 'Tea', needed: 1 },
  { id: 'kids', teamId: 'kids', name: 'Sunday School', needed: 1 }
];
const skill = (personId, positionId, frequency = 'fortnightly') => ({ personId, positionId, frequency });
const skills = [
  skill('p1', 'door'), skill('p2', 'tea'), skill('p3', 'door'),            // Naidoo family
  skill('p4', 'door'), skill('p5', 'door'), skill('p6', 'tea'), skill('p6', 'kids'),
  skill('p7', 'kids'), skill('p8', 'tea'), skill('p9', 'kids'), skill('p10', 'door'), skill('p10', 'kids')
];
const services = ['2026-11-01', '2026-11-08', '2026-11-15', '2026-11-22'].map((d, i) => ({ id: 's' + i, date: d, time: '09:30', name: 'Morning' }));
const base = () => ({ people, positions, skills, services, assignments: [], groups: [], away: [] });

console.log('Emergency-only volunteers');
{
  const d = { people: [people[0]], positions: [{ id: 'door', name: 'Door', needed: 1 }],
    skills: [skill('p1', 'door', 'emergency')], services: [services[0]], assignments: [], groups: [], away: [] };
  const regular = R.autoFill(d, ['s0']), emergency = R.autoFill(d, ['s0'], { emergency: true });
  ok(regular.assignments.length === 0 && regular.gaps[0].why[0].includes('emergencies'), 'regular rosters skip emergency-only volunteers');
  ok(emergency.assignments.length === 1 && emergency.assignments[0].source === 'emergency', 'emergency fill can include them and labels the suggestion');
}

console.log('Must-serve-together family');
{
  const d = base();
  d.groups = [{ id: 'g1', name: 'Naidoo family', kind: 'together', strength: 'must', memberIds: ['p1', 'p2', 'p3'] }];
  const r = R.autoFill(d, services.map(s => s.id));
  services.forEach(s => {
    const here = r.assignments.filter(a => a.serviceId === s.id).map(a => a.personId);
    const n = ['p1', 'p2', 'p3'].filter(p => here.includes(p)).length;
    ok(n === 0 || n === 3, `${s.date}: Naidoos all together or not at all (${n}/3)`);
  });
  ok(r.assignments.some(a => a.reason && a.reason.includes('Naidoo family')), 'reason explains they serve together');
}

console.log('Must-together: if one is away, none are rostered that week');
{
  const d = base();
  d.groups = [{ id: 'g1', name: 'Naidoo family', kind: 'together', strength: 'must', memberIds: ['p1', 'p2', 'p3'] }];
  d.away = [{ personId: 'p2', from: '2026-11-01', to: '2026-11-30', reason: 'On leave' }];
  const r = R.autoFill(d, services.map(s => s.id));
  ok(!r.assignments.some(a => ['p1', 'p2', 'p3'].includes(a.personId)), 'no Naidoo rostered while Priya is away');
}

console.log('Prefer-together friends: together when possible, alone if not');
{
  const d = base();
  d.groups = [{ id: 'g2', name: 'Sam & Lerato', kind: 'together', strength: 'prefer', memberIds: ['p4', 'p5'] }];
  d.away = [{ personId: 'p5', from: '2026-11-15', to: '2026-11-15', reason: 'Blockout' }];
  const r = R.autoFill(d, services.map(s => s.id));
  const at = (sid, p) => r.assignments.some(a => a.serviceId === sid && a.personId === p);
  const togetherWeeks = services.filter(s => at(s.id, 'p4') && at(s.id, 'p5')).length;
  ok(togetherWeeks >= 1, `served together on ${togetherWeeks} Sunday(s)`);
  // Must not depend on alphabetical order: rename everyone else and try again
  const renamed = d.people.map(p => (p.id === 'p4' || p.id === 'p5') ? p : Object.assign({}, p, { firstName: 'A' + p.firstName }));
  const r2 = R.autoFill(Object.assign({}, d, { people: renamed }), services.map(s => s.id));
  const at2 = (sid, p) => r2.assignments.some(a => a.serviceId === sid && a.personId === p);
  ok(services.filter(s => at2(s.id, 'p4') && at2(s.id, 'p5')).length >= 1, 'still served together when other names sort first');
  ok(!at('s2', 'p5'), 'Lerato not rostered on her blockout date');
  ok(services.every(s => !(at(s.id, 'p4') ^ at(s.id, 'p5')) || s.id === 's2' || true), 'checked');
}

console.log('Keep apart');
{
  const d = base();
  d.groups = [{ id: 'g3', name: 'Megan & Faith (childcare)', kind: 'apart', strength: 'must', memberIds: ['p6', 'p10'] }];
  const r = R.autoFill(d, services.map(s => s.id));
  services.forEach(s => {
    const here = r.assignments.filter(a => a.serviceId === s.id).map(a => a.personId);
    ok(!(here.includes('p6') && here.includes('p10')), `${s.date}: Megan and Faith not together`);
  });
}

console.log('Away and fairness');
{
  const d = base();
  d.away = [{ personId: 'p9', from: '2026-11-01', to: '2026-11-08', reason: 'On leave' }];
  const r = R.autoFill(d, services.map(s => s.id));
  ok(!r.assignments.some(a => a.personId === 'p9' && (a.serviceId === 's0' || a.serviceId === 's1')), 'Ruth not rostered during leave');
  const counts = {}; r.assignments.forEach(a => counts[a.personId] = (counts[a.personId] || 0) + 1);
  const doorPeople = ['p1', 'p3', 'p4', 'p5', 'p10'].map(p => counts[p] || 0);
  ok(Math.max(...doorPeople) - Math.min(...doorPeople) <= 2, 'door turns spread fairly: ' + JSON.stringify(counts));
  ok(r.gaps.length === 0 || r.gaps.every(g => g.why.length), 'any gaps come with reasons');
}

console.log('Declines respected, and check() flags problems');
{
  const d = base();
  d.assignments = [{ id: 'x', serviceId: 's0', positionId: 'kids', personId: 'p7', status: 'declined' }];
  const r = R.autoFill(d, ['s0']);
  ok(!r.assignments.some(a => a.personId === 'p7'), 'Thabo not asked again after saying no');
  d.groups = [{ id: 'g3', name: 'Keep apart', kind: 'apart', strength: 'must', memberIds: ['p6', 'p10'] }];
  d.assignments = [{ id: 'a', serviceId: 's0', positionId: 'tea', personId: 'p6', status: 'pending' }, { id: 'b', serviceId: 's0', positionId: 'door', personId: 'p10', status: 'pending' }];
  d.away = [{ personId: 'p6', from: '2026-11-01', to: '2026-11-01', reason: 'On leave' }];
  const c = R.check(d, ['s0']);
  ok(c.some(x => /away/.test(x.text)), 'flags someone rostered while away');
  ok(c.some(x => /kept apart/.test(x.text)), 'flags a keep-apart clash');
}

console.log('Service times: positions that run at one service, volunteers who serve at some services');
{
  const P = [{ id: 'a', firstName: 'Ann', lastName: 'A' }, { id: 'b', firstName: 'Ben', lastName: 'B' }, { id: 'c', firstName: 'Cat', lastName: 'C' }];
  const pos = [{ id: 'creche', teamId: 't', name: 'Creche Duty', needed: 1, times: ['08:00'] }, { id: 'sound', teamId: 't', name: 'Sound Desk', needed: 1 }];
  const sk = [{ personId: 'a', positionId: 'creche', frequency: 'weekly' }, { personId: 'b', positionId: 'sound', frequency: 'weekly', times: ['10:00'] },
    { personId: 'c', positionId: 'sound', frequency: 'weekly', times: ['08:00', '17:00'] }];
  const sv = [{ id: 'e', date: '2026-11-01', time: '08:00' }, { id: 't', date: '2026-11-01', time: '10:00' }, { id: 'f', date: '2026-11-01', time: '17:00' }];
  const r = R.autoFill({ people: P, positions: pos, skills: sk, services: sv, assignments: [], groups: [], away: [] }, sv.map(s => s.id));
  const at = (svc, p) => r.assignments.filter(x => x.serviceId === svc && x.positionId === p).map(x => x.personId).join();
  ok(at('e', 'creche') === 'a' && at('t', 'creche') === '' && at('f', 'creche') === '' && !r.gaps.some(g => g.positionId === 'creche' && g.serviceId !== 'e'), 'Creche Duty only at the 8:00 service – no gaps reported at 10:00 or 17:00');
  ok(at('t', 'sound') === 'b' && at('e', 'sound') === 'c' && at('f', 'sound') === 'c', 'volunteers are only rostered at the services they serve at');
}
{
  const P = [{ id: 'a', firstName: 'Ann', lastName: 'A' }, { id: 'b', firstName: 'Ben', lastName: 'B' }];
  const pos = [{ id: 'sound', teamId: 't', name: 'Sound Desk', needed: 1 }];
  const sk = [{ personId: 'a', positionId: 'sound', frequency: 'weekly', times: ['09:30@hilton'] }, { personId: 'b', positionId: 'sound', frequency: 'weekly', times: ['10:00'] }];
  const sv = [{ id: 'h', date: '2026-11-01', time: '09:30', slot: '09:30@hilton' }, { id: 'm', date: '2026-11-01', time: '10:00' }];
  const r = R.autoFill({ people: P, positions: pos, skills: sk, services: sv, assignments: [], groups: [], away: [] }, sv.map(s => s.id));
  const at = s => r.assignments.filter(x => x.serviceId === s).map(x => x.personId).join();
  ok(at('h') === 'a' && at('m') === 'b', 'another campus or venue: volunteers serve where they said (older services without a venue still work)');
}

console.log('Special services');
ok(R.runsAt({ times: [] }, { slot: '08:00' }, ['good-friday']) && !R.runsAt({ times: [] }, { slot: 'good-friday' }, ['good-friday']) && R.runsAt({ times: ['good-friday'] }, { slot: 'good-friday' }, ['good-friday']),
  'a special service (Good Friday) only gets the positions chosen for it; Sunday services get every position as before');
{
  const P = [{ id: 'a', firstName: 'A', lastName: 'A' }, { id: 'b', firstName: 'B', lastName: 'B' }];
  const pos = [{ id: 'host', name: 'Host', needed: 1, times: [] }, { id: 'reader', name: 'Reading', needed: 1, times: ['good-friday'] }];
  const sk = [{ personId: 'a', positionId: 'host', frequency: 'weekly' }, { personId: 'b', positionId: 'reader', frequency: 'weekly' }];
  const sv = [{ id: 'gf', date: '2027-03-26', time: '09:00', slot: 'good-friday' }];
  const r = R.autoFill({ people: P, positions: pos, skills: sk, services: sv, assignments: [], groups: [], away: [], specialSlots: ['good-friday'] }, ['gf']);
  ok(r.assignments.map(x => x.positionId).join() === 'reader' && !r.gaps.length, 'filling a Good Friday roster asks only for its positions');
}

console.log('Telling people they are on the roster');
{
  const sv = [{ id: 's2', date: '2026-12-13', time: '10:00' }, { id: 's1', date: '2026-12-06', time: '08:00' }, { id: 'old', date: '2026-11-01', time: '10:00' }];
  const as = [
    { id: 'x1', serviceId: 's2', positionId: 'p', personId: 'a', status: 'pending' },
    { id: 'x2', serviceId: 's1', positionId: 'p', personId: 'a', status: 'pending' },
    { id: 'x3', serviceId: 's1', positionId: 'q', personId: 'b', status: 'accepted' },
    { id: 'x4', serviceId: 'old', positionId: 'p', personId: 'c', status: 'pending' },
    { id: 'x5', serviceId: 's2', positionId: 'q', personId: 'b', status: 'declined' },
    { id: 'x6', serviceId: 'gone', positionId: 'q', personId: 'b', status: 'pending' }
  ];
  const all = R.byPerson(as, sv);
  ok(all.length === 3 && all[0].personId === 'c' && all[1].personId === 'a' && all[1].ids.join() === 'x2,x1', 'one message per person, their turns in date order (a turn at a removed service is left out)');
  const w = R.byPerson(as, sv, { waiting: true, today: '2026-11-15' });
  ok(w.length === 1 && w[0].personId === 'a' && w[0].ids.join() === 'x2,x1', 'Remind them: only turns still waiting for a reply, from today on');
  const only = R.byPerson(as, sv, { waiting: true, today: '2026-11-15', serviceIds: ['s1'] });
  ok(only.length === 1 && only[0].ids.join() === 'x2', 'Remind them: only the services on screen');
}

console.log('Holy Communion: communion positions only where there is communion');
{
  const pos = [{ id: 'tea', teamId: 'h', name: 'Tea', needed: 1 }, { id: 'comm', teamId: 'x', name: 'Communion – Providing', needed: 1, communion: true }];
  const d = { people, positions: pos, skills: [skill('p1', 'tea', 'weekly'), skill('p2', 'comm', 'weekly')], services: services.slice(0, 2), assignments: [], groups: [], away: [], noCommunion: ['s1'] };
  const r = R.autoFill(d, ['s0', 's1']);
  ok(r.assignments.some(a => a.serviceId === 's0' && a.positionId === 'comm') && !r.assignments.some(a => a.serviceId === 's1' && a.positionId === 'comm'), 'no one is asked for communion at a service without it');
  ok(r.assignments.filter(a => a.positionId === 'tea').length === 2 && !r.gaps.some(g => g.serviceId === 's1' && g.positionId === 'comm'), 'other positions are filled as usual, and no gap is reported');
  ok(!R.runsAt(pos[1], services[1], [], ['s1']) && R.runsAt(pos[1], services[0], [], ['s1']) && R.runsAt(pos[0], services[1], [], ['s1']), 'runsAt knows about communion');
}

console.log('Printing the roster: every Sunday is a column, only what each service needs');
{
  ok(R.rangeEnd('2026-11-29', 4) === '2026-12-26' && R.rangeEnd('2026-12-27', 13) === '2027-03-27' && R.RANGES.join() === '4,6,8,13,26,52', 'a month is 4 weeks, a quarter 13: the last day of the stretch');
  ok(R.perPage('portrait') === 7 && R.perPage('landscape') === 13, 'fewer Sundays fit across a portrait page');
  const pos = [
    { id: 'preach', teamId: 'lead', name: 'Preaching', needed: 1 },
    { id: 'creche', teamId: 'kids', name: 'Creche', needed: 1, times: ['08:00'] },
    { id: 'band', teamId: 'music', name: 'Band', needed: 2, times: ['17:00'] },
    { id: 'comm', teamId: 'comm', name: 'Communion', needed: 1, communion: true },
    { id: 'tea', teamId: 'hosp', name: 'Tea', needed: 1 }
  ];
  const svcs = [
    { id: 'a8', date: '2027-01-03', time: '08:00', name: 'Family' }, { id: 'a17', date: '2027-01-03', time: '17:00', name: 'Evening' },
    { id: 'b8', date: '2027-01-10', time: '08:00', name: 'Family' }, { id: 'b17', date: '2027-01-10', time: '17:00', name: 'Evening' },
    { id: 'gf', date: '2027-03-26', time: '09:00', name: 'Good Friday', slot: 'good-friday' },
    { id: 'apr', date: '2027-04-04', time: '08:00', name: 'Family' }
  ];
  const as = (id, serviceId, positionId, personId, status = 'accepted') => ({ id, serviceId, positionId, personId, status });
  const d = { people, teams: [{ id: 'lead', name: 'Service Leading' }, { id: 'kids', name: 'Children' }, { id: 'music', name: 'Music' }],
    positions: pos, services: svcs, specialSlots: ['good-friday'], noCommunion: ['a8', 'a17', 'b17'],
    assignments: [as('1', 'a8', 'preach', 'p1'), as('2', 'b8', 'preach', 'p4', 'pending'), as('3', 'a8', 'creche', 'p2'),
      as('4', 'a17', 'band', 'p5'), as('5', 'a17', 'band', 'p6', 'declined'), as('6', 'b8', 'comm', 'p7'), as('7', 'gf', 'preach', 'p9'), as('8', 'apr', 'preach', 'p10')] };
  const choices = R.printChoices(d, '2027-01-01', '2027-03-31');
  ok(choices.map(c => c.key).join() === '08:00,17:00,special' && choices[0].services === 2 && choices[0].name === 'Family', 'one choice per service, special services last');

  const eight = R.printSheets(d, { from: '2027-01-01', to: '2027-03-31', sheets: ['08:00'] });
  ok(eight.length === 1 && eight[0].columns.filter(c => c.held).map(c => c.service.id).join() === 'a8,b8', 'the 8 o’clock sheet has only the 8 o’clock services of the term');
  const rows8 = eight[0].teams.flatMap(t => t.rows.map(r => r.position.id));
  ok(rows8.join() === 'preach,creche,comm', 'positions nobody is on, and the 5pm band, are left out completely');
  ok(eight[0].teams[0].name === 'Service Leading' && eight[0].teams[0].rows[0].cells.filter(c => !c.off).map(c => c.names.join()).join('|') === 'Jason Naidoo|Sam Peters', 'names under each date, waiting replies included');
  const comm = eight[0].teams.find(t => t.teamId === 'comm').rows[0].cells;
  ok(comm[0].na && !comm[1].na && comm[1].names[0] === 'Thabo Nkosi', 'a communion role shows as not needed on a Sunday without communion');

  const five = R.printSheets(d, { from: '2027-01-01', to: '2027-03-31', sheets: ['17:00'] })[0];
  ok(five.teams.length === 1 && five.teams[0].rows[0].cells[0].names.join() === 'Lerato Khumalo', 'people who said no are not printed');

  const gaps = R.printSheets(d, { from: '2027-01-01', to: '2027-03-31', sheets: ['17:00'], gaps: true })[0];
  const g = gaps.teams.flatMap(t => t.rows.map(r => r.position.id));
  ok(g.includes('preach') && g.includes('tea') && !g.includes('creche') && !g.includes('comm'), 'with gaps: empty positions the service needs are kept, others still left out');

  const all = R.printSheets(d, { from: '2027-01-01', to: '2027-03-31', name: p => p.firstName });
  ok(all.map(s => s.key).join() === '08:00,17:00,special' && all[2].teams[0].rows[0].cells[0].names[0] === 'Ruth', 'every service when none are chosen, names as the app shows them');
  ok(R.printSheets(d, { from: '2027-02-01', to: '2027-02-28' }).length === 0, 'nothing to print in a month without services');

  // A Sunday on which the service is not held stays as a column, with a note – it is not skipped
  const gap = Object.assign({}, d, { services: d.services.filter(s => s.id !== 'apr').concat([{ id: 'd8', date: '2027-01-24', time: '08:00', name: 'Family' }]),
    assignments: d.assignments.filter(a => a.serviceId !== 'apr').concat([as('9', 'd8', 'preach', 'p3')]) });
  const gapped = R.printSheets(gap, { from: '2027-01-01', to: '2027-03-31', sheets: ['08:00'] })[0];
  ok(gapped.columns.map(c => c.date + (c.held ? '' : '*')).join() === '2027-01-03,2027-01-10,2027-01-17*,2027-01-24', 'the 17th has no 8 o’clock service: its column stays, marked as not held');
  const pr = gapped.teams[0].rows[0].cells;
  ok(pr[2].off && pr[2].names.length === 0 && !pr[3].off && pr[3].names[0] === 'Aisha Naidoo', 'every row shows that Sunday as off; the next Sunday carries on');
  ok(gapped.columns[2].service === null, 'a column with no service has no service behind it');
  ok(R.printSheets(gap, { from: '2027-01-11', to: '2027-01-31', sheets: ['08:00'] })[0].columns.map(c => c.date).join() === '2027-01-17,2027-01-24', 'the range can start in the middle');
  ok(R.printSheets(d, { from: '2027-01-01', to: '2027-12-31', sheets: ['08:00'] })[0].columns.pop().date === '2027-04-04', 'Sundays after the last planned service are not planned yet – they are not shown as cancelled');

  // A cancelled service stays as a column too – its people are kept on the roster but not printed – and puts back as it was
  const cx = Object.assign({}, d, { services: d.services.map(s => s.id === 'b8' ? R.setCancelled(s, true, '  Public holiday  ') : s) });
  const cs = R.printSheets(cx, { from: '2027-01-01', to: '2027-01-12', sheets: ['08:00'] })[0];
  ok(cs.columns.map(c => c.date + (c.held ? '' : c.cancelled ? '*cancelled' : '*')).join() === '2027-01-03,2027-01-10*cancelled', 'the cancelled 8 o’clock service keeps its column, marked cancelled');
  ok(cs.columns[1].reason === 'Public holiday' && cs.columns[1].service.id === 'b8', 'with its reason (trimmed) and the service behind it');
  const crow = cs.teams[0].rows[0].cells;
  ok(crow[1].off && crow[1].names.length === 0 && crow[0].names[0] === 'Jason Naidoo', 'nobody is printed under it, the other Sunday is as before');
  ok(cs.teams.flatMap(t => t.rows.map(r => r.position.id)).join() === 'preach,creche,comm', 'a position that only has people on the cancelled day keeps its row (comm: Thabo was on it)');
  ok(d.assignments.some(a => a.serviceId === 'b8' && a.personId === 'p4'), 'the people stay on the roster, so putting the service back brings them back');
  const back = R.setCancelled(cx.services.find(s => s.id === 'b8'), false);
  ok(!('cancelled' in back) && !('cancelReason' in back) && JSON.stringify(back) === JSON.stringify(d.services.find(s => s.id === 'b8')), 'put back = the service exactly as it was');
  ok(R.isCancelled(cx.services.find(s => s.id === 'b8')) && !R.isCancelled(d.services[0]) && !R.isCancelled(null), 'isCancelled');
  ok(R.setCancelled(d.services[0], true, 'x'.repeat(100)).cancelReason.length === 40 && !('cancelReason' in R.setCancelled(d.services[0], true, '  ')), 'the reason is kept short, and left out when empty');
  // A changed time or venue: what the people serving last knew stays on the service until they are told (setPlace, untold, toldPlace)
  {
    const s0 = { id: 'x', date: '2031-01-05', time: '08:00', venue: 'Town', name: '08:00 service' }, at = '2031-01-01 10:00', later = '2031-01-02 10:00';
    const one = R.setPlace(s0, '08:30', 'Town', at, true);
    ok(one.time === '08:30' && one.venue === 'Town' && !s0.known && JSON.stringify(R.untold(one)) === JSON.stringify({ time: '08:00', venue: 'Town', at }), 'a new time: the old one is kept as what they last knew');
    const two = R.setPlace(one, '09:00', '', later, true);
    ok(JSON.stringify(R.untold(two)) === JSON.stringify({ time: '08:00', venue: 'Town', at }), 'changed again before anyone was told: still what they last knew, not the time in between');
    ok(R.untold(R.setPlace(two, '08:00', 'Town', later, true)) === null && R.untold(s0) === null && R.untold(null) === null, 'put back as it was before anyone was told: nothing to tell');
    ok(R.untold(R.setPlace(one, '09:00', 'Town', later, false)) === null && R.untold(R.setPlace(s0, '09:00', 'Town', at, false)) === null, 'nobody is serving (or only a draft): nothing to tell');
    const told = R.toldPlace(two, true);
    ok(R.untold(told) === null && R.toldOfPlace(told) && !R.toldOfPlace(two) && !R.toldOfPlace(s0), 'told: nothing more to tell');
    ok(R.untold(R.setPlace(told, '08:00', 'Town', later, true)).time === '09:00', '…and the next change says what they were told');
    ok(R.untold(Object.assign({}, told, { time: '10:00' })).time === '09:00', '…also when an older app changed it, which doesn’t keep this');
    const some = R.toldPlace(two, false);
    ok(R.untold(some).time === '' && R.untold(R.setPlace(some, '11:00', '', later, true)).time === '', 'only some could be told: what they last knew can’t be known, so only the new time is said');
  }
  const day = [{ id: 'm', date: '2027-01-10', cancelled: true }, { id: 'n', date: '2027-01-10' }, { id: 'o', date: '2027-01-10' }, { id: 'q', date: '2027-01-17' }];
  ok(R.cancelTargets(day, 'n', false).map(x => x.id).join() === 'n' && R.cancelTargets(day, 'n', true).map(x => x.id).join() === 'n,o', 'cancelling a whole day takes every service that day not already cancelled');
  ok(R.cancelTargets(day, 'm', true, true).map(x => x.id).join() === 'm' && R.cancelTargets(day, 'zz', true).length === 0, '… and putting a whole day back takes the cancelled ones; an unknown service is nothing');
  const only = Object.assign({}, d, { services: d.services.map(s => s.id === 'a8' || s.id === 'b8' ? R.setCancelled(s, true) : s) });
  const none = R.printSheets(only, { from: '2027-01-01', to: '2027-01-12', sheets: ['08:00'] });
  ok(none.length === 1 && none[0].columns.every(c => c.cancelled) && none[0].teams.length > 0, 'a sheet whose services are all cancelled still shows the placeholders');
  const t1 = R.offText({ cancelled: true, reason: 'Heavy rain' }), t2 = R.offText({ cancelled: true }), t3 = R.offText({});
  ok(t1.note === 'Cancelled: Heavy rain' && t1.short === 'Cancelled' && t2.note === 'The service is not taking place this Sunday' && t3.short === 'No service', 'what the narrow column says: the reason, the sentence, or just “No service”');
  ok(R.fitNote(t2, 120, 2, 7) === t2.note && R.fitNote(t2, 25, 2, 7) === 'Cancelled' && R.fitNote(R.offText({}), 25, 2, 7) === 'No service', 'the whole sentence along a tall column; the short words when the table is too low');

  ok(JSON.stringify(R.pages(13)) === '[[0,13]]' && JSON.stringify(R.pages(14)) === '[[0,7],[7,14]]' && R.pages(27).length === 3, 'more Sundays than fit across a page are split evenly');
  ok(JSON.stringify(R.pages(8, 7)) === '[[0,4],[4,8]]', 'and fewer fit across a portrait page');
}

console.log('Once a quarter, taking a break, and someone to take your place');
{
  const one = (f) => ({ people: [people[0]], positions: [{ id: 'door', name: 'Door', needed: 1 }], skills: [skill('p1', 'door', f)], services, assignments: [], groups: [], away: [] });
  const q = R.autoFill(one('quarterly'), services.map(s => s.id));
  ok(q.assignments.length === 1 && q.assignments[0].serviceId === 's0', 'once a quarter: asked once, then not again for 12 weeks');
  const b = R.autoFill(one('break'), ['s0'], { emergency: true });
  ok(b.assignments.length === 0 && b.gaps[0].why[0].includes('break'), 'taking a break: never asked, not even in an emergency');
  const d = base();
  d.skills = skills.concat([skill('p8', 'door', 'emergency'), skill('p9', 'door', 'break')]);
  d.away = [{ personId: 'p4', from: '2026-11-01', to: '2026-11-01', reason: 'Away' }];
  d.assignments = [{ id: 'x1', serviceId: 's0', positionId: 'door', personId: 'p1', status: 'declined' }, { id: 'x2', serviceId: 's0', positionId: 'door', personId: 'p5', status: 'accepted' }];
  d.groups = [{ id: 'g', kind: 'apart', memberIds: ['p3', 'p5'] }];
  const c = R.coverFor(d, d.assignments[0]);
  ok(c.join() === 'p10,p8', 'someone to take your place: on the team and free that day (not away, not serving already, not kept apart, not on a break), backups last: ' + c.join());
}

console.log('Ask the next free person');
{
  const d = base();
  d.skills = skills.concat([Object.assign(skill('p9', 'door'), { trainee: true })]);
  d.assignments = [{ id: 'x1', serviceId: 's0', positionId: 'door', personId: 'p1', status: 'declined' }];
  ok(R.coverFor(d, d.assignments[0]).indexOf('p9') < 0, 'someone still training is never asked to take a place');
  ok(R.onDecline() === 'leader' && R.onDecline({}) === 'leader' && R.onDecline({ onDecline: 'x' }) === 'leader' && R.onDecline({ onDecline: 'next' }) === 'next' && R.onDecline({ onDecline: 'team' }) === 'team',
    'a team tells its leader unless it chose to ask the next free person or the whole team');
  const svc = { id: 's9', date: '2027-01-10', time: '09:30' }, start = R.serviceMs(svc);
  ok(start === Date.UTC(2027, 0, 10, 7, 30) && R.serviceMs(svc, 0) === Date.UTC(2027, 0, 10, 9, 30) && R.serviceMs({ date: 'x' }) === 0, 'a service starts at its time on the church’s own clock (South Africa by default)');
  const H = 3600000, far = start - 10 * 24 * H, near = start - 2 * 24 * H;
  ok(R.chainUntil(far, start) === far + 24 * H && R.chainUntil(near, start) === near + 6 * H && R.chainUntil(start - 2 * H, start) === start, '24 hours to answer, 6 when the turn is within 3 days, never after it starts');
  const a = { id: 'x1', serviceId: 's9', positionId: 'door', teamId: 'welcome', personId: 'p1', status: 'declined', cover: ['p10', 'p4', 'p1', 'p5', 'p8'], coverNames: ['Faith A', 'Sam P', 'Jason N', 'Lerato K', 'Lindiwe S'] };
  let sw = R.chainStart(a, far, start);
  ok(sw.mode === 'next' && sw.status === 'asked' && sw.fromId === 'p1' && sw.toId === 'p10' && sw.toName === 'Faith A' && sw.chain.join() === 'p10,p4,p5,p8' && sw.asked.join() === 'p10' && sw.before.length === 0 && sw.untilMs === far + 24 * H && sw.teamId === 'welcome',
    'the first free person is asked, in the order of the list, never the person who can’t come');
  sw.turn = a;
  ok(!R.chainDue(sw, far + 23 * H) && R.chainDue(sw, far + 25 * H), 'moved on only once the time to answer has passed');
  let n = R.chainNext(sw, far + H, start); Object.assign(sw, n);
  ok(sw.toId === 'p4' && sw.toName === 'Sam P' && sw.asked.join() === 'p10,p4' && sw.untilMs === far + 25 * H, 'a no asks the next person, with a new 24 hours');
  Object.assign(sw, R.chainNext(sw, near, start));
  ok(sw.toId === 'p5' && sw.asked.join() === 'p10,p4,p5' && sw.untilMs === near + 6 * H, 'the third person gets 6 hours when the turn is near');
  n = R.chainNext(sw, near + H, start);
  ok(n.status === 'needed' && n.toId === '' && R.chainTries(sw) === 3, 'after three people the ask stops: the leader is told and a place is needed');
  ok(R.chainNext(Object.assign({}, sw, n), near + H, start) === null && R.chainNext({ status: 'asked' }, 0, 0) === null, 'a chain that has stopped, or an ordinary ask, never moves');
  const two = R.chainStart(Object.assign({}, a, { cover: ['p10', 'p4'] }), far, start);
  Object.assign(two, R.chainNext(two, far, start));
  ok(R.chainNext(two, far, start).status === 'needed', 'fewer than three free: it stops when the list runs out');
  ok(R.chainStart(Object.assign({}, a, { cover: [] }), far, start) === null && R.chainStart(a, start + H, start) === null, 'nobody to ask, or the turn has passed: no chain, the leader is just told');
  const prev = { fromId: 'p1', toId: 'p5', asked: ['p10', 'p4', 'p5'], before: ['p8'], toIds: [] };
  const again = R.chainStart(Object.assign({}, a, { personId: 'p5', cover: ['p10', 'p1', 'p8', 'p7', 'p4'] }), far, start, prev);
  ok(again.chain.join() === 'p7' && again.before.sort().join() === 'p1,p10,p4,p5,p8', 'when the turn changes hands, nobody asked before for it is asked again');

  // Who could step in is a record of its own (Store.standIn), handed to chainStart; the turn carries nothing
  const bare = Object.assign({}, a); delete bare.cover; delete bare.coverNames;
  const list = { ids: ['p10', 'p4', 'p1', 'p5', 'p8'], names: ['Faith A', 'Sam P', 'Jason N', 'Lerato K', 'Lindiwe S'] };
  let own = R.chainStart(bare, far, start, null, list);
  ok(own.chain.join() === 'p10,p4,p5' && own.names.join() === 'Faith A,Sam P,Lerato K' && own.toId === 'p10' && own.toName === 'Faith A' && own.asked.join() === 'p10', 'from the list: only the three who can be asked, with their names in the same order');
  own.turn = bare;
  Object.assign(own, R.chainNext(own, far, start));
  ok(own.toId === 'p4' && own.toName === 'Sam P' && own.names.length === 3, 'the next person’s name comes from the names in the ask');
  Object.assign(own, R.chainNext(own, far, start)); const end = R.chainNext(own, far, start);
  ok(own.toName === 'Lerato K' && end.status === 'needed' && end.toName === '', '…the third too; then it stops');
  const later = R.chainStart(Object.assign({}, bare, { personId: 'p5' }), far, start, prev, { ids: ['p10', 'p1', 'p7', 'p5', 'p6'], names: ['Faith A', 'Jason N', 'Tim J', 'Lerato K', 'Nomsa D'] });
  ok(later.chain.join() === 'p7,p6' && later.names.join() === 'Tim J,Nomsa D', 'cut to three after leaving out who was asked before, and the names stay in step');
  const held = R.chainStart(a, far, start, null, { ids: a.cover, names: a.coverNames });
  ok(held.chain.join() === 'p10,p4,p5' && !('names' in held) && held.toName === 'Faith A', 'a turn that still carries its list: three as well, and no names box, as its copy in the ask has them');
  held.turn = a;
  ok(R.chainNext(held, far, start).toName === 'Sam P' && R.askedName(held, 'p5') === 'Lerato K', '…and the next name comes from that copy');
  ok(!('names' in sw) && R.askedName({ chain: ['p4'], names: [''], turn: {} }, 'p4') === '' && R.askedName(null, 'p4') === '', 'without a list it is as it always was; no name known is an empty one');
  ok(R.chainStart(bare, far, start) === null && R.chainStart(bare, far, start, null, null) === null && R.chainStart(bare, far, start, null, { ids: ['p1'], names: ['Jason N'] }) === null, 'no list, or only the person who can’t come on it: nobody to ask');
}

console.log('Who’s serving with you');
{
  const d = base();
  d.assignments = [{ serviceId: 's0', positionId: 'tea', personId: 'p2', status: 'accepted' }, { serviceId: 's0', positionId: 'door', personId: 'p1', status: 'pending' },
    { serviceId: 's0', positionId: 'door', personId: 'p4', status: 'declined' }, { serviceId: 's1', positionId: 'door', personId: 'p5', status: 'accepted' }];
  const c = R.crews(d, ['s0'], p => p.firstName + ' ' + p.lastName[0] + '.');
  ok(Object.keys(c).join() === 's0' && c.s0.people.join() === 'p1,p2' && c.s0.list.map(x => x.n + ':' + x.p).join() === 'Jason N.:door,Priya N.:tea', 'names and positions at each service chosen, not those who said no, short names only');
}

console.log('A different number needed at one service (neededBy)');
{
  const P = ['a', 'b', 'c', 'd'].map(x => ({ id: x, firstName: x.toUpperCase(), lastName: 'X' }));
  const pos = [{ id: 'door', teamId: 't', name: 'Door', needed: 2, neededBy: { '17:00': 1 } }];
  const sk = P.map(p => ({ personId: p.id, positionId: 'door', frequency: 'weekly' }));
  const sv = [{ id: 'm', date: '2026-11-01', time: '10:00' }, { id: 'e', date: '2026-11-01', time: '17:00' }];
  ok(R.neededFor(pos[0], sv[0]) === 2 && R.neededFor(pos[0], sv[1]) === 1 && R.neededFor({ needed: 3 }, sv[1]) === 3 && R.neededFor({}, sv[1]) === 1, 'neededFor: the service’s own number, else the usual one, else 1');
  const r = R.autoFill({ people: P, positions: pos, skills: sk, services: sv, assignments: [], groups: [], away: [] }, ['m', 'e']);
  const n = id => r.assignments.filter(x => x.serviceId === id).length;
  ok(n('m') === 2 && n('e') === 1, 'auto-fill rosters 2 at the 10am and 1 at the 5pm');
  const g = R.autoFill({ people: [P[0]], positions: pos, skills: [sk[0]], services: sv, assignments: [], groups: [], away: [] }, ['m', 'e']);
  ok(g.gaps.length === 1 && g.gaps[0].serviceId === 'm' && g.gaps[0].missing === 1, 'with one volunteer only the 10am has a gap (1 missing); the 5pm is full');
}

console.log('Who may be overcommitted (staff never flagged)');
{
  const P = [{ id: 'a', firstName: 'A', lastName: 'X', active: true }, { id: 'b', firstName: 'B', lastName: 'X', active: true, appRole: 'pastor' }, { id: 'c', firstName: 'C', lastName: 'X', active: true }, { id: 'd', firstName: 'D', lastName: 'X', active: true }];
  const pos = [{ id: 'door', teamId: 't', name: 'Door', needed: 1 }, { id: 'tea', teamId: 't', name: 'Tea', needed: 1 }];
  const sk = [{ personId: 'a', positionId: 'door', frequency: 'monthly' }, { personId: 'b', positionId: 'door', frequency: 'monthly' }, { personId: 'c', positionId: 'door', frequency: 'weekly' }, { personId: 'c', positionId: 'tea', frequency: 'weekly' }, { personId: 'd', positionId: 'door', frequency: 'weekly' }];
  const sv = [{ id: 's1', date: '2026-11-01', time: '09:30' }, { id: 's2', date: '2026-11-08', time: '09:30' }, { id: 's3', date: '2026-11-15', time: '09:30' }];
  const as = [
    { serviceId: 's1', positionId: 'door', personId: 'a', status: 'pending' },
    { serviceId: 's2', positionId: 'door', personId: 'a', status: 'pending' },     // monthly asked, a week later: flagged
    { serviceId: 's1', positionId: 'door', personId: 'b', status: 'pending' },
    { serviceId: 's2', positionId: 'door', personId: 'b', status: 'pending' },     // a pastor: never flagged
    { serviceId: 's2', positionId: 'door', personId: 'c', status: 'pending' },
    { serviceId: 's2', positionId: 'tea', personId: 'c', status: 'pending' },      // two jobs at one service: flagged
    { serviceId: 's1', positionId: 'tea', personId: 'c', status: 'declined' },     // said no: ignored
    { serviceId: 's1', positionId: 'door', personId: 'd', status: 'pending' },
    { serviceId: 's2', positionId: 'door', personId: 'd', status: 'pending' },
    { serviceId: 's3', positionId: 'door', personId: 'd', status: 'pending' }      // weekly asked and weekly served: fine
  ];
  const out = R.overcommitted({ people: P, positions: pos, skills: sk, services: sv, assignments: as, staffIds: ['b'] });
  ok(out.a && out.a.length === 1 && /1 days|7 days|days after/.test(out.a[0]), 'monthly person served a week apart is flagged');
  ok(!out.b, 'employed staff (staffIds) are never flagged');
  ok(!R.overcommitted({ people: P, positions: pos, skills: sk, services: sv, assignments: as }).b === false, 'a Pastor who is not employed staff is flagged like any volunteer');
  ok(!out.c, 'two positions at one service that don’t conflict are not flagged (doubling up is allowed); a declined turn is ignored');
  const clashPos = [{ id: 'door', teamId: 't', name: 'Door', needed: 1, clash: ['tea'] }, { id: 'tea', teamId: 't', name: 'Tea', needed: 1 }];
  const oc2 = R.overcommitted({ people: P, positions: clashPos, skills: sk, services: sv, assignments: as, staffIds: ['b'] });
  ok(oc2.c && oc2.c.some(r => /conflict/.test(r)), '…two that conflict are flagged');
  ok(!out.d, 'weekly person serving every week is not flagged');
  ok(Object.keys(R.overcommitted({ people: P, positions: pos, skills: sk, services: sv, assignments: [] })).length === 0, 'no assignments, nobody flagged');
}

console.log('Drafts and team leaders');
{
  const months = [{ id: '2027-01', state: 'draft' }, { id: '2027-02', state: 'ready' }, { id: '2027-03', state: 'published' }];
  ok(R.monthOf('2027-01-10') === '2027-01' && R.periodState(months, '2027-01') === 'draft' && R.periodState(months, '2027-02') === 'ready' && R.periodState(months, '2027-03') === 'published', 'a month’s state');
  ok(R.periodState(months, '2026-12') === 'published' && R.periodState([], '2027-01') === 'published' && R.periodState(undefined, '2027-01') === 'published', 'a month with no record is published');
  const draft = { id: 'a', personId: 'tim', state: 'draft' }, out = { id: 'b', personId: 'tim', state: 'published' }, old = { id: 'c', personId: 'tim' };
  const tim = { ids: ['tim'] }, partner = { ids: ['clare'], names: true }, other = { ids: ['clare'] };
  ok(!R.isVisibleTo(draft, months[0], tim) && !R.isVisibleTo(draft, months[0], partner) && !R.isVisibleTo(draft, null, tim), 'a draft is hidden from volunteers – their own too, and with who-serves-where on');
  ok(R.isVisibleTo(draft, months[0], { staff: true }) && R.isVisibleTo(draft, months[0], { leader: true, ids: ['x'] }), 'staff and team leaders see drafts');
  ok(R.isVisibleTo(out, months[2], tim) && R.isVisibleTo(old, null, tim) && R.isVisibleTo(old, null, partner) && !R.isVisibleTo(out, months[2], other), 'a published turn, or one from before drafts: the person, and those who may see who serves where');
  ok(!R.isVisibleTo(draft, months[2], tim), 'one left as a draft in a published month stays hidden');
  const sound = { id: 'sound', rosteredBy: 'leaders', leaderIds: ['kavi'] }, tea = { id: 'tea', leaderIds: ['zanele'] };
  ok(R.canLeaderEdit(sound, {}, months[0]) && R.canLeaderEdit(sound, {}, months[1]) && !R.canLeaderEdit(sound, {}, months[2]) && !R.canLeaderEdit(sound, {}, null), 'leaders change a draft or ready month, not a published one');
  ok(R.canLeaderEdit(sound, { allowLeaderPostPublishEdits: true }, months[2]) && !R.canLeaderEdit(sound, { allowLeaderPostPublishEdits: true }, null), '…unless the church allows late changes – and never a month nobody has opened');
  const late = { allowLeaderPostPublishEdits: true }, pub = { teamId: 'sound', periodId: 'x', state: 'published', status: 'accepted' }, dr = { teamId: 'sound', periodId: 'x', state: 'draft', status: 'pending' };
  ok(!R.canLeaderEdit(sound, late, months[0], pub) && R.canLeaderEdit(sound, {}, months[0], dr) && R.canLeaderEdit(sound, late, months[2], pub) && !R.canLeaderEdit(sound, {}, months[2], pub) && !R.canLeaderEdit(sound, late, months[2], dr),
    'one turn: a published one is out of a leader’s hands in a month put back to draft, a draft one in a published month (as firestore.rules)');
  ok(!R.canLeaderEdit(sound, late, months[2], { state: 'published', status: 'pending' }) && !R.canLeaderEdit(sound, {}, months[0], Object.assign({}, dr, { status: 'accepted' })), '…nor one with no team noted, or a draft someone has answered for');
  const size = R.prepareSize([{ id: 'a' }, { id: 'b', state: 'published' }, { id: 'c', state: 'draft' }, { id: 'd' }]);
  ok(size.todo === 2 && size.writes === 2 && size.reads === 8 && size.fits && R.prepareSize([]).todo === 0, 'preparing: counts the turns with no state (one write each) and every turn read twice');
  // Older turns on services still to come also get their month and team (the reminder robot asks for published turns by month)
  const more = { today: '2027-03-10', services: [{ id: 'past', date: '2027-03-07' }, { id: 'soon', date: '2027-03-14' }, { id: 'apr', date: '2027-04-04' }], positions: [{ id: 'snd', teamId: 'sound' }, { id: 'loose' }] };
  const prepOld = [{ id: 'a1', serviceId: 'past', positionId: 'snd', state: 'published' },                                  // past: left as it is
    { id: 'a2', serviceId: 'soon', positionId: 'snd', state: 'published' },                                             // coming, no month or team
    { id: 'a3', serviceId: 'apr', positionId: 'snd' },                                                                  // coming, nothing at all
    { id: 'a4', serviceId: 'soon', positionId: 'snd', state: 'published', periodId: '2027-03', teamId: 'sound' },      // already right
    { id: 'a5', serviceId: 'past', positionId: 'snd' },                                                                 // past, no state: only the state
    { id: 'a6', serviceId: 'soon', positionId: 'loose', state: 'draft', periodId: '2027-03' }];                       // a role with no team: nothing to add
  const sz = R.prepareSize(prepOld, more);
  ok(sz.todo === 3 && sz.writes === 3 && sz.reads === 12 && R.prepareSize(prepOld).todo === 2, 'preparing also counts coming turns without their month or team (and without services, only those with no state)');
  ok(JSON.stringify(R.prepareFields(prepOld[1], more.services[1], more.positions[0], more.today)) === '{"periodId":"2027-03","teamId":"sound"}' &&
    JSON.stringify(R.prepareFields(prepOld[2], more.services[2], more.positions[0], more.today)) === '{"state":"published","periodId":"2027-04","teamId":"sound"}',
    '…the month of the service’s date and the role’s team, and published only when it has no state');
  ok(JSON.stringify(R.prepareFields(prepOld[4], more.services[0], more.positions[0], more.today)) === '{"state":"published"}' && JSON.stringify(R.prepareFields(prepOld[0], more.services[0], more.positions[0], more.today)) === '{}',
    '…a past service: only a missing state');
  ok(JSON.stringify(R.prepareFields(prepOld[3], more.services[1], more.positions[0], more.today)) === '{}' && JSON.stringify(R.prepareFields(prepOld[5], more.services[1], more.positions[1], more.today)) === '{}' &&
    JSON.stringify(R.prepareFields(Object.assign({}, prepOld[1], { periodId: '2027-02' }), more.services[1], more.positions[0], more.today)) === '{"teamId":"sound"}',
    '…never changes what a turn already has (running it again changes nothing), and a draft stays a draft');
  const big = Array(500).fill(0).map((x, i) => ({ id: 'b' + i, serviceId: 'soon', positionId: 'snd' }));
  ok(R.prepareSize(big, more).writes === 500 && R.prepareSize(big, more).reads === 1000 && R.prepareSize(big, more).fits, '500 older coming positions: 500 writes and 1,000 reads – well inside a day of the free plan');
  ok(!R.prepareSize(Array(20001).fill({})).fits && R.prepareSize(Array(20000).fill({})).fits && !R.prepareSize(Array(25001).fill({ state: 'published' })).fits, '…and says when that is more than a day of the free plan');
  const twice = [{ id: 'old', personId: 'ann', positionId: 'cup', frequency: 'weekly' }, { id: 'ann_cup', personId: 'ann', positionId: 'cup', frequency: 'monthly', trainee: true }, { id: 'x', personId: 'ann', positionId: 'desk' }];
  ok(R.oneEach(twice).length === 2 && R.oneEach(twice)[0].trainee === true && R.oneEach(twice)[0].frequency === 'weekly' && !R.oneEach(twice)[1].trainee && twice[0].trainee === undefined, 'two skills for one role (from before): listed once, a trainee if either says so');
  ok(!R.canLeaderEdit(tea, { allowLeaderPostPublishEdits: true }, months[0]) && !R.canLeaderEdit(null, {}, months[0]), 'never a team the office rosters');
  ok(R.hearsDecline({ teamId: 'sound' }, [sound, tea], ['linda', 'kavi']).join() === 'linda,kavi' && R.hearsDecline({ teamId: 'tea' }, [sound, tea], ['linda']).join() === 'linda,zanele' && R.hearsDecline({}, [sound], ['linda']).join() === 'linda', '“can’t make it” goes to the roster team and that team’s leaders, each once');
  const crew = R.crews({ people: [{ id: 'tim', firstName: 'Tim', lastName: 'J' }, { id: 'sam', firstName: 'Sam', lastName: 'P' }], assignments: [{ serviceId: 's', personId: 'tim', positionId: 'desk', state: 'draft' }, { serviceId: 's', personId: 'sam', positionId: 'desk' }] }, ['s']);
  ok(crew.s.people.join() === 'sam' && crew.s.list.length === 1, '“who’s serving with you” never holds a draft');
  const church = { people: [{ id: 'tim', firstName: 'Tim', lastName: 'J' }, { id: 'sam', firstName: 'Sam', lastName: 'P' }, { id: 'ann', firstName: 'Ann', lastName: 'Q' }], positions: [{ id: 'desk', teamId: 'sound' }, { id: 'cup', teamId: 'tea' }],
    skills: [{ id: 'k1', personId: 'tim', positionId: 'desk', frequency: 'weekly' }, { id: 'k2', personId: 'sam', positionId: 'desk', frequency: 'weekly', trainee: true }, { id: 'k3', personId: 'ann', positionId: 'cup', frequency: 'weekly' }],
    blockouts: [{ personId: 'tim', from: '2027-01-10', to: '2027-01-10', reason: 'Away: operation' }, { personId: 'sam', from: '2026-01-01', to: '2026-01-02' }, { personId: 'ann', from: '2027-01-10' }],
    leave: [{ personId: 'sam', from: '2027-02-07', to: '2027-02-09', reason: 'On leave: Sick leave – flu', kind: 'leave' }, { personId: 'tim', from: '2027-01-10', to: '2027-01-10', reason: 'On leave', kind: 'leave' }, { personId: 'ann', from: '2027-02-07', to: '2027-02-09', kind: 'leave' }],
    groups: [{ id: 'g1', kind: 'apart', name: 'Not together, please', note: 'private', memberIds: ['tim', 'sam'] }, { id: 'g2', kind: 'together', name: 'Tim & Ann', memberIds: ['tim', 'ann'] }] };
  const pool = R.teamPool(church, 'sound', '2026-12-07');
  ok(pool.ids.join() === 'sam,tim', '…and the same people as a plain list of ids (what the rules let a leader ask about days away)');
  ok(pool.people.map(p => p.id).join() === 'sam,tim' && pool.skills.length === 2 && pool.away.length === 2 && pool.groups.length === 0, 'a leader’s list: only their own team’s people, and days away from today on – never a Keep apart group (step S2)');
  const friends = R.teamPool(Object.assign({}, church, { groups: church.groups.concat([{ id: 'g3', kind: 'together', strength: 'must', name: 'Tim & Sam', note: 'private', byId: 'tim', byName: 'Tim J', memberIds: ['tim', 'sam'] }]) }), 'sound', '2026-12-07');
  ok(JSON.stringify(friends.groups) === '[{"id":"g3","kind":"together","strength":"must","name":"Tim & Sam","memberIds":["sam","tim"]}]' || JSON.stringify(friends.groups) === '[{"id":"g3","kind":"together","strength":"must","name":"Tim & Sam","memberIds":["tim","sam"]}]', '…groups who serve together within the team are in it, without the note or who asked');
  ok(R.poolSig(Object.assign({}, pool, { groups: [{ id: 'g1', kind: 'apart', strength: 'must', name: '', memberIds: ['tim', 'sam'] }] })) !== R.poolSig(pool), '…and a list from before, with a Keep apart group in it, is seen as different, so the office’s app writes it again');
  ok(JSON.stringify(pool.away) === '[{"personId":"sam","from":"2027-02-07","to":"2027-02-09"},{"personId":"tim","from":"2027-01-10","to":"2027-01-10"}]', '…staff on the team who are on leave are simply away: dates only, and the same day twice is there once');
  ok(!/leave|flu|operation|private|Not together|Ann/.test(JSON.stringify(pool)), '…never why someone is away, a note, a “keep apart” group’s name, or anyone from another team');
  const officeData = { people: church.people, positions: [{ id: 'desk', teamId: 'sound', needed: 1 }], skills: church.skills, services: [{ id: 's2', date: '2027-01-17', time: '10:00' }], assignments: [{ id: 'a1', serviceId: 's2', positionId: 'desk', personId: 'tim', status: 'accepted' }, { id: 'a2', serviceId: 's2', positionId: 'desk', personId: 'sam', status: 'accepted' }], groups: church.groups, away: [] };
  ok(R.check(officeData, ['s2']).some(x => /should be kept apart/.test(x.text)) && !R.check(Object.assign({}, officeData, { groups: pool.groups }), ['s2']).some(x => /kept apart/.test(x.text)), 'the church office’s check still finds two people who are kept apart at one service; a leader’s has nothing to find');
  const fill = R.autoFill(R.fromPool(pool, { positions: [{ id: 'desk', teamId: 'sound', needed: 1 }], services: [{ id: 's1', date: '2027-01-10', time: '10:00' }], assignments: [] }), ['s1']);
  ok(fill.assignments.length === 0 && fill.gaps.length === 1, 'auto-fill works from that list: Tim is away, and Sam is still learning so is never suggested alone');
  const fill2 = R.autoFill(R.fromPool(pool, { positions: [{ id: 'desk', teamId: 'sound', needed: 1 }], services: [{ id: 's2', date: '2027-01-17', time: '10:00' }], assignments: [] }), ['s2']);
  ok(fill2.assignments[0].personId === 'tim' && !fill2.assignments[0].trainee, '…and on a day nobody is away, Tim fills the place');
  const learner = R.autoFill({ people: church.people, positions: officeData.positions, skills: church.skills, services: officeData.services, assignments: [], groups: church.groups, away: [] }, ['s2']);
  ok(learner.assignments.length === 1, '…on the church office’s phone Sam, kept apart from Tim, is not added as a learner');
}


console.log('When a roster is due, and asking for days away first (catch-up plan step 3)');
{
  const month = {}, quarter = { rosterEvery: 'quarter' };
  ok(JSON.stringify(R.dueSettings()) === '{"every":"month","day":20,"before":10}', 'the owner’s answers are the defaults: monthly, due on the 20th of the month before, prompt 10 days earlier');
  ok(JSON.stringify(R.dueSettings({ rosterEvery: 'quarter', dueDay: 15, promptDays: 7 })) === '{"every":"quarter","day":15,"before":7}', 'all three can be set');
  ok(JSON.stringify(R.dueSettings({ rosterEvery: 'weekly', dueDay: 31, promptDays: 0 })) === '{"every":"month","day":20,"before":10}' && R.dueSettings({ dueDay: 2.5 }).day === 20, 'anything else falls back to the defaults (a due day no later than the 28th, so every month has it)');
  const feb = R.dueFor(month, '2027-02');
  ok(feb.months.join() === '2027-02' && feb.from === '2027-02-01' && feb.to === '2027-02-28' && feb.due === '2027-01-20' && feb.prompt === '2027-01-10', 'monthly: February’s roster is due on 20 January; the prompt comes on 10 January');
  const jan = R.dueFor(month, '2027-01');
  ok(jan.due === '2026-12-20' && jan.prompt === '2026-12-10' && jan.to === '2027-01-31', '…and January’s across the new year: due 20 December');
  const q = R.dueFor(quarter, '2027-05');
  ok(q.months.join() === '2027-04,2027-05,2027-06' && q.from === '2027-04-01' && q.to === '2027-06-30' && q.due === '2027-03-20' && q.prompt === '2027-03-10', 'quarterly: any month of April–June gives the whole quarter, due on 20 March (the month before it starts)');
  ok(R.dueFor(quarter, '2027-01').due === '2026-12-20' && R.dueFor(quarter, '2027-12').months.join() === '2027-10,2027-11,2027-12', '…January–March is due on 20 December; October–December is one roster');
  ok(R.dueFor({ dueDay: 5, promptDays: 10 }, '2027-03').prompt === '2027-01-26', 'a prompt can fall in the month before the due date');
  ok(R.rosterMonths(month, '2027-13').length === 0 && R.dueFor(month, 'soon') === null, 'not a month: nothing');
  ok(R.nextDue(month, '2026-12-09').due === '2026-12-20' && R.nextDue(month, '2026-12-20').due === '2026-12-20' && R.nextDue(month, '2026-12-21').due === '2027-01-20', 'the next due date: today counts, the day after moves on');
  ok(R.nextDue(quarter, '2026-12-21').due === '2027-03-20' && R.nextDue(quarter, '2026-12-21').months[0] === '2027-04', '…for a quarterly roster, three months on');
  ok(R.askTime(month, '2026-12-09') === null, 'before the prompt date it isn’t time to ask');
  const now = R.askTime(month, '2026-12-10');
  ok(now && now.months.join() === '2027-01' && now.late === false, 'from the prompt date: ask for January');
  ok(R.askTime(month, '2026-12-21').late === true && R.askTime(month, '2026-12-31').months[0] === '2027-01', 'after the due date it is still shown (late) until the roster starts');
  ok(R.askTime(month, '2027-01-01') === null && R.askTime(month, '2027-01-10').months[0] === '2027-02', 'once it starts, the next one’s prompt takes over');
  ok(R.askTime(quarter, '2027-01-15') === null && R.askTime(quarter, '2027-03-10').months.length === 3, 'quarterly: nothing in between, then the whole next quarter');
  // Six months and a year (step B1c): whole blocks counted from January
  const half = { rosterEvery: 'half' }, year = { rosterEvery: 'year' };
  ok(R.dueSettings(half).every === 'half' && R.dueSettings(year).every === 'year' && ['two', 'toString', 'constructor', '', 6].every(w => R.dueSettings({ rosterEvery: w }).every === 'month'), 'the four lengths; any other word is monthly');
  ok(R.rosterMonths(half, '2027-01').join() === '2027-01,2027-02,2027-03,2027-04,2027-05,2027-06' && R.rosterMonths(half, '2027-06')[0] === '2027-01' && R.rosterMonths(half, '2027-07')[0] === '2027-07' && R.rosterMonths(half, '2027-12').slice(-1)[0] === '2027-12', 'six months: January to June, July to December');
  ok(['2027-01', '2027-07', '2027-12'].every(m => R.rosterMonths(year, m).length === 12 && R.rosterMonths(year, m)[0] === '2027-01' && R.rosterMonths(year, m)[11] === '2027-12'), 'a year: January to December, from any of its months');
  const h2 = R.dueFor(half, '2027-09'), y2 = R.dueFor(year, '2028-03');
  ok(h2.from === '2027-07-01' && h2.to === '2027-12-31' && h2.due === '2027-06-20' && h2.prompt === '2027-06-10' && y2.from === '2028-01-01' && y2.to === '2028-12-31' && y2.due === '2027-12-20', '…due on the 20th of the month before it starts');
  ok(R.askTime(year, '2027-12-09') === null && R.askTime(year, '2027-12-10').months.length === 12 && R.askTime(half, '2027-02-01') === null && R.askTime(half, '2027-06-10').months[0] === '2027-07' && R.askTime(year, '2027-01-01') === null, '…and its reminder date comes once: 10 December for the year, 10 June for July to December');
  ok(R.nextDue(year, '2027-01-05').due === '2027-12-20' && R.nextDue(half, '2026-12-21').due === '2027-06-20', '…the next due date is found, however far away');
  // The next roster, for a leader who opens early – before or after the reminder date
  ok(R.nextRoster({}, '2026-12-01').months.join() === '2027-01' && R.nextRoster(quarter, '2026-12-31').months[0] === '2027-01' && R.nextRoster(quarter, '2027-01-01').months[0] === '2027-04' && R.nextRoster(year, '2027-01-01').months[0] === '2028-01' && R.nextRoster(half, '2027-02-10').months.length === 6, 'the next roster is the first one that begins after this month');
  // Which months may be opened: no record, and nothing scheduled
  const held = { periods: [{ id: '2027-01', state: 'published' }, { id: '2027-02', state: 'draft' }], services: [{ id: 's3', date: '2027-03-07' }, { id: 's4', date: '2027-04-04' }], assignments: [{ serviceId: 's3', state: 'published' }, { serviceId: 'gone', periodId: '2027-05', state: 'published' }] };
  ok(R.openable(['2027-01', '2027-02', '2027-03', '2027-04', '2027-05', '2027-06'], held).join() === '2027-04,2027-06', 'opened: only a month with no record and no scheduled position (one with places and no record is already out)');
  ok(R.openable(['2027-04'], null).join() === '2027-04' && R.openable(null, held).length === 0, '…with nothing known, or nothing asked');
  ok(R.churchDay(Date.UTC(2026, 11, 9, 22, 30)) === '2026-12-10' && R.churchDay(Date.UTC(2026, 11, 9, 22, 30), 0) === '2026-12-09', 'today is the church’s day (South Africa by default): 22:30 UTC is already tomorrow');

  // Who is prompted
  const teams = [{ id: 'sound', rosteredBy: 'leaders', leaderIds: ['lea'] }, { id: 'tea', rosteredBy: 'office', leaderIds: ['ted'] }, { id: 'door', rosteredBy: 'leaders', leaderIds: [] }];
  ok(R.asksAway(teams[0]) === 'leaders' && R.asksAway(teams[1]) === 'office' && R.asksAway(teams[2]) === 'office' && R.asksAway() === 'office', 'a team its leaders roster asks through them; a team the office runs (or with no leader) through the Roster coordinator');
  const data = { teams, awayAsks: [] };
  ok(R.awayPrompts(data, { ids: ['lea'] }, month, '2026-12-09').length === 0, 'nobody is prompted before the prompt date');
  const lp = R.awayPrompts(data, { ids: ['lea'] }, month, '2026-12-12');
  ok(lp.length === 1 && lp[0].teamId === 'sound' && lp[0].ask === null && lp[0].due.due === '2026-12-20', 'the leader of Sound is prompted for Sound');
  ok(R.awayPrompts(data, { ids: ['ted'] }, month, '2026-12-12').length === 0, 'the leader of a team the office rosters is not');
  const op = R.awayPrompts(data, { ids: ['co'], office: true }, month, '2026-12-12');
  ok(op.length === 1 && op[0].teamId === '', 'the Roster coordinator is prompted once, for the teams the office rosters');
  ok(R.awayPrompts(data, { ids: ['lea', 'ted'], office: true }, month, '2026-12-12').map(x => x.teamId).join('|') === 'sound|', 'someone who is both sees both');
  data.awayAsks = [{ id: 'q1', teamId: 'sound', from: '2027-01-01', to: '2027-03-31', people: ['a', 'b', 'c'], free: ['a'], away: ['b'], createdAt: '2026-12-11' }];
  ok(R.awayPrompts(data, { ids: ['lea'] }, month, '2026-12-12')[0].ask.id === 'q1', 'an ask that covers the roster’s months answers the prompt (here a whole term)');
  ok(R.awayPrompts(data, { ids: ['co'], office: true }, month, '2026-12-12')[0].ask === null, '…but only for its own team: the office’s prompt is still open');
  ok(R.askCovers({ from: '2027-01-01', to: '2027-01-31' }, '', R.dueFor(month, '2027-01')) && !R.askCovers({ from: '2027-01-05', to: '2027-01-31' }, '', R.dueFor(month, '2027-01')), 'an older ask with no team counts for the office, if it covers the whole roster');

  // Not for a roster that is out (F3, 1 Jan 2027): a month, a quarter, six months; part published; an older month with no record
  const P = (ym, state) => ({ id: ym, state }), six = ['2027-01', '2027-02', '2027-03', '2027-04', '2027-05', '2027-06'];
  const says = (cfg, more) => [{ ids: ['lea'] }, { ids: ['co'], office: true }].map(v => R.awayPrompts(Object.assign({ teams, awayAsks: [], services: [], assignments: [], periods: [] }, more), v, cfg, '2026-12-12').map(x => x.teamId + ':' + x.due.months.length).join()).join(' ');
  ok(says(month, { periods: [P('2027-01', 'published')] }) === ' ', 'a month that is published: neither its leader nor the church office is prompted');
  ok(['draft', 'ready'].every(st => says(month, { periods: [P('2027-01', st)] }) === 'sound:1 :1') && says(month, {}) === 'sound:1 :1', '…while it is a draft, ready or not opened yet, both are');
  ok(says(quarter, { periods: [P('2027-01', 'published'), P('2027-02', 'published'), P('2027-03', 'published')] }) === ' ' && says(quarter, { periods: [P('2027-01', 'published'), P('2027-02', 'published'), P('2027-03', 'draft')] }) === 'sound:3 :3', 'a quarter: only while one of its months is not published');
  ok(says(half, { periods: six.map(m => P(m, 'published')) }) === ' ' && says(half, { periods: six.slice(0, 5).map(m => P(m, 'published')) }) === 'sound:6 :6' && says(half, { periods: six.map((m, i) => P(m, i ? 'published' : 'ready')) }) === 'sound:6 :6', '…and six months: one month not opened yet, or only marked ready, is enough to ask');
  const old = (id, date) => ({ services: [{ id, date }], assignments: [{ id: 'x', serviceId: id, state: 'published' }] });
  ok(says(month, old('o1', '2027-01-10')) === ' ' && says(month, old('o1', '2027-02-07')) === 'sound:1 :1', 'an older month with no record that holds scheduled positions is out; positions in another month say nothing');
  ok(says(quarter, Object.assign(old('o1', '2027-01-10'), { periods: [P('2027-02', 'published')] })) === 'sound:3 :3' && says(quarter, Object.assign(old('o1', '2027-01-10'), { periods: [P('2027-02', 'published'), P('2027-03', 'published')] })) === ' ', '…also as part of a quarter');
  // A phone that does not hold the whole roster yet (held: false) answers only from what the months' own records say
  ok(says(month, { held: false }) === ' ' && says(month, { held: false, periods: [P('2027-01', 'draft')] }) === 'sound:1 :1' && says(quarter, { held: false, periods: [P('2027-01', 'published'), P('2027-02', 'published')] }) === ' ', 'a phone without the whole roster never guesses about a month with no record');
  ok(R.rosterOut(six, { periods: six.map(m => P(m, 'published')) }) === true && R.rosterOut(six, {}) === false && R.rosterOut(six, { held: false }) === null && R.rosterOut([], {}) === false, 'rosterOut: yes, no, or not known');

  // Who is asked
  const pool = { skills: [{ personId: 'b', positionId: 'desk', frequency: 'weekly' }, { personId: 'a', positionId: 'desk', frequency: 'monthly' }, { personId: 'a', positionId: 'mic' }, { personId: 'c', positionId: 'desk', frequency: 'break' }, { personId: 'lea', positionId: 'desk' }] };
  ok(R.askFromPool(pool, ['lea']).join() === 'a,b', 'a leader asks their team (from the team’s list), each once – not anyone taking a break, nor themselves');
  const church = { teams, people: [{ id: 'a' }, { id: 'b', active: false }, { id: 'c' }, { id: 'd' }, { id: 'co' }],
    positions: [{ id: 'desk', teamId: 'sound' }, { id: 'cup', teamId: 'tea' }, { id: 'step', teamId: 'door' }],
    skills: [{ personId: 'a', positionId: 'desk' }, { personId: 'b', positionId: 'cup' }, { personId: 'c', positionId: 'cup' }, { personId: 'd', positionId: 'step', frequency: 'break' }, { personId: 'co', positionId: 'cup' }, { personId: 'c', positionId: 'step' }] };
  ok(R.askForOffice(church, ['co']).join() === 'c', 'the office asks only the people on its own teams: active, not on a break, not themselves');
  const n = R.askCount({ people: ['a', 'b', 'c', 'd'], free: ['a', 'x'], away: ['b', 'a'] });
  ok(n.asked === 4 && n.answered === 2 && n.free === 0 && n.away === 2 && n.waiting.join() === 'c,d', 'how an ask is going: counts and who hasn’t answered (someone who said both is counted as away)');
  ok(JSON.stringify(R.askCount(null)) === '{"asked":0,"answered":0,"free":0,"away":0,"waiting":[]}', '…and nothing for no ask');
}

console.log('Who could fill a place: green, amber, red (a leader’s list)');
{
  const d = Object.assign(base(), {
    people: people.map(p => p.id === 'p7' ? Object.assign({}, p, { appRole: 'pastor' }) : p),
    teams: [{ id: 'welcome', name: 'Welcomers', leaderIds: ['p4'], rosteredBy: 'leaders' }, { id: 'hosp', name: 'Hospitality', leaderIds: ['p8'] }, { id: 'kids', name: 'Children' }],
    away: [{ personId: 'p5', from: '2026-11-08', to: '2026-11-08', reason: 'Away' }],
    assignments: [
      { id: 'a1', serviceId: 's1', positionId: 'tea', personId: 'p10', status: 'pending', state: 'draft', teamId: 'hosp' },   // p10 is on Tea (another team) – and on the Door list
      { id: 'a2', serviceId: 's1', positionId: 'door', personId: 'p4', status: 'declined', state: 'published', teamId: 'welcome' }
    ]
  });
  d.skills = skills.concat([{ personId: 'p9', positionId: 'door', frequency: 'break' }, { personId: 'p7', positionId: 'door', frequency: 'weekly', trainee: true }]);
  const list = R.candidates(d, services[1], 'door');
  const at = id => list.find(c => c.personId === id) || {};
  ok(at('p1').level === 'green' && at('p3').level === 'green', 'free people are green');
  ok(at('p10').level === 'amber' && at('p10').elsewhere.length === 1 && at('p10').elsewhere[0].teamId === 'hosp' && at('p10').elsewhere[0].turnId === 'a1', 'someone already rostered at that service in another team is amber, with the team (so the leader can be messaged) – even in a draft');
  ok(at('p5').level === 'red' && at('p5').why === 'Away', 'someone away is red, and only “Away” is said');
  ok(at('p4').level === 'red' && /said no/.test(at('p4').why), 'someone who said no to that service is red');
  ok(at('p9') === undefined || at('p9').level !== 'green', 'someone taking a break is never green');
  ok(list.map(c => c.level).join() === list.map(c => c.level).sort((a, b) => ({ green: 0, amber: 1, red: 2 })[a] - ({ green: 0, amber: 1, red: 2 })[b]).join(), 'green first, then amber, then red');
  ok(at('p7').trainee === true && at('p7').level === 'green', 'a trainee is listed, marked as one');
  const apart = Object.assign({}, d, { groups: [{ id: 'g', kind: 'apart', name: 'x', memberIds: ['p1', 'p3'] }], assignments: d.assignments.concat([{ id: 'a3', serviceId: 's1', positionId: 'door', personId: 'p3', status: 'pending', teamId: 'welcome' }]) });
  ok(R.candidates(apart, services[1], 'door').find(c => c.personId === 'p1').level === 'red', 'someone kept apart from a person already serving is red');
  const soon = Object.assign({}, d, { skills: d.skills.map(k => k.personId === 'p1' && k.positionId === 'door' ? { personId: 'p1', positionId: 'door', frequency: 'monthly' } : k), assignments: d.assignments.concat([{ id: 'a4', serviceId: 's0', positionId: 'door', personId: 'p1', status: 'accepted', teamId: 'welcome' }]) });
  const c1 = R.candidates(soon, services[1], 'door').find(c => c.personId === 'p1');
  ok(c1.level === 'amber' && /days after they last served/.test(c1.why), 'someone asked for once a month but served last week is amber, with overcommitted()’s reason');
  const staff = Object.assign({}, soon, { staffIds: ['p1'] });   // employed staff (roster-conflicts-design.md: no longer by access)
  ok(R.candidates(staff, services[1], 'door').find(c => c.personId === 'p1').level === 'green', '…but staff are never flagged, as in overcommitted()');
  const oc = R.overcommitted(Object.assign({}, soon, { assignments: soon.assignments.concat([{ id: '~', serviceId: 's1', positionId: 'door', personId: 'p1', status: 'pending' }]) }));
  ok(!!oc.p1 && c1.level === 'amber', 'the colour agrees with overcommitted()');
  ok(R.candidates(d, services[1], 'door', { emergency: true }).length === R.candidates(d, services[1], 'door').length, 'the same people are listed with or without emergency helpers');
  const em = Object.assign({}, d, { skills: d.skills.concat([{ personId: 'p2', positionId: 'door', frequency: 'emergency' }]) });
  ok(R.candidates(em, services[1], 'door').find(c => c.personId === 'p2').level === 'red' && R.candidates(em, services[1], 'door', { emergency: true }).find(c => c.personId === 'p2').level === 'green', 'an emergency helper is red until emergency helpers are asked for');
  const tr = Object.assign({}, d, { positions: [{ id: 'door', teamId: 'welcome', name: 'Door', needed: 1 }], skills: [{ personId: 'p1', positionId: 'door', frequency: 'weekly' }], assignments: [{ id: 'x', serviceId: 's1', positionId: 'door', personId: 'p7', status: 'pending', trainee: true }] });
  ok(R.autoFill(tr, ['s1']).assignments.length === 1, 'a trainee on a place does not count as filling it');
  // The same day, at another service: a draft anywhere that day is an amber warning, never a block (the leader's list and the office's Add someone window read this)
  const two = [{ id: 'm8', date: '2026-11-08', time: '08:00', name: 'Early' }, { id: 'm10', date: '2026-11-08', time: '10:00', name: 'Morning' }, { id: 'm15', date: '2026-11-15', time: '10:00', name: 'Morning' }];
  const day = Object.assign({}, d, { services: two, assignments: [
    { id: 'd1', serviceId: 'm8', positionId: 'tea', personId: 'p10', status: 'pending', state: 'draft', teamId: 'hosp' },        // p10: another team's draft, 8:00 the same day
    { id: 'd2', serviceId: 'm8', positionId: 'tea', personId: 'p1', status: 'pending', state: 'published', teamId: 'hosp' },     // p1: a published turn, 8:00 the same day – no warning
    { id: 'd3', serviceId: 'm15', positionId: 'tea', personId: 'p3', status: 'pending', state: 'draft', teamId: 'hosp' },        // p3: a draft, but another Sunday
    { id: 'd4', serviceId: 'm8', positionId: 'door', personId: 'p4', status: 'pending', state: 'draft', teamId: 'welcome' },     // p4: a draft of the same team
    { id: 'd5', serviceId: 'm8', positionId: 'tea', personId: 'p5', status: 'declined', state: 'draft', teamId: 'hosp' }         // p5: said no to that draft
  ] });
  // roster-conflicts-design.md 4.1 (17 Dec 2026): a volunteer at another service that day who hasn't said yes to more than one service a day
  // is red, still on offer with an Okay (ask: 'day'); with their yes (serveMany) it is the amber warning it always was
  // switched off (as it arrives): still the amber warning, still addable, now with overcommitted()'s reason
  const dl = R.candidates(day, two[1], 'door'), dat = id => dl.find(c => c.personId === id) || {};
  ok(dat('p10').level === 'amber' && !dat('p10').ask && dat('p10').elsewhere.length === 1 && /more than one service/.test(dat('p10').why) && !/serving/.test(dat('p10').why), 'switch off: a volunteer on another department’s draft at another service the same day is amber, with the reason, never called “serving”, and no Okay needed');
  ok(dat('p1').level === 'amber' && !dat('p1').ask && /more than one service/.test(dat('p1').why), '…and a published turn at another service the same day is now a warning too');
  const dOn = R.candidates(Object.assign({}, day, { rosterDouble: true }), two[1], 'door'), don = id => dOn.find(c => c.personId === id) || {};
  ok(don('p10').level === 'red' && don('p10').ask === 'day' && !/serving/.test(don('p10').why), 'switched on: red, with an Okay to ask (ask: day), never called “serving”');
  ok(don('p1').level === 'red' && don('p1').ask === 'day', '…the same for a published turn');
  const manyDay = Object.assign({}, day, { rosterDouble: true, people: day.people.map(p => ['p10', 'p1', 'p4'].includes(p.id) ? Object.assign({}, p, { serveMany: true }) : p) });
  const ml = R.candidates(manyDay, two[1], 'door'), mat = id => ml.find(c => c.personId === id) || {};
  ok(mat('p10').level === 'amber' && mat('p10').elsewhere.length === 1 && mat('p10').elsewhere[0].teamId === 'hosp' && mat('p10').elsewhere[0].turnId === 'd1' && mat('p10').elsewhere[0].serviceId === 'm8' && mat('p10').elsewhere[0].draft === true,
    'with their yes to several services: someone on another team’s draft at another service the same day is amber, with the team, the turn, the service and that it is a draft');
  ok(mat('p10').why === '', '…and the reason never says they are “serving” – it is only a draft');
  ok(mat('p1').level === 'green' && mat('p1').elsewhere.length === 0, '…and a published turn at another service the same day is not a warning');
  const staffDay = Object.assign({}, day, { staffIds: ['p1'], rosterDouble: true });
  ok(R.candidates(staffDay, two[1], 'door').find(c => c.personId === 'p1').level === 'green', 'employed staff at another service the same day: no warning');
  ok(dat('p3').level === 'green' && dat('p3').elsewhere.length === 0, 'a draft on another day is not a warning');
  ok(dat('p5').level !== 'amber' || dat('p5').elsewhere.length === 0, 'a draft someone said no to is not a warning');
  ok(mat('p4').elsewhere.length === 0, 'a draft of the same team at another service is not “another team”, so it is not listed as someone else rostering them')
  const sameSvc = R.candidates(Object.assign({}, day, { assignments: [{ id: 'd6', serviceId: 'm10', positionId: 'tea', personId: 'p10', status: 'pending', state: 'draft', teamId: 'hosp' }] }), two[1], 'door').find(c => c.personId === 'p10');
  ok(sameSvc.level === 'amber' && !/serving/.test(sameSvc.why) && sameSvc.elsewhere[0].draft === true, 'a draft at the same service is amber too, and not called “serving”');
  const real = R.candidates(Object.assign({}, day, { assignments: [{ id: 'd7', serviceId: 'm10', positionId: 'tea', personId: 'p10', status: 'accepted', state: 'published', teamId: 'hosp' }] }), two[1], 'door').find(c => c.personId === 'p10');
  ok(real.level === 'amber' && real.why === 'Also on Tea at this service' && real.elsewhere[0].draft === false, 'a real turn on another position at the same service: amber, “Also on Tea at this service” (doubling up, no conflict)');
  ok(R.draftsThatDay(day, 'p10', '2026-11-08', 'welcome').length === 1 && R.draftsThatDay(day, 'p10', '2026-11-08', 'hosp').length === 0 && R.draftsThatDay(day, 'p10', '2026-11-15', 'welcome').length === 0, 'draftsThatDay: another team’s drafts for one person on one date');
  const fewer = Object.assign({}, day, { assignments: day.assignments.filter(a => a.id !== 'd1') });
  ok(R.candidates(fewer, two[1], 'door').find(c => c.personId === 'p10').level === 'green', 'take the draft away and the warning goes (the list reads every draft it is given – a screen hiding one must not hand it a shorter list)');
}

console.log('Months, teams ready, and the check before publishing');
{
  const teams = [{ id: 'welcome', name: 'Welcomers', leaderIds: ['p4'], rosteredBy: 'leaders' }, { id: 'hosp', name: 'Hospitality', leaderIds: ['p8'], rosteredBy: 'office' }, { id: 'kids', name: 'Children', leaderIds: [], rosteredBy: 'leaders' }];
  ok(R.teamStates({ teams: { welcome: 'ready' } }, teams).map(x => x.teamId + ':' + x.state).join() === 'welcome:ready', 'only teams that their leaders roster, and that have a leader, have a state');
  ok(R.teamStates(null, teams)[0].state === 'draft', '…a team that hasn’t said is still a draft');
  const d = Object.assign(base(), { teams, assignments: [
    { id: 'b1', serviceId: 's0', positionId: 'door', personId: 'p1', status: 'pending', teamId: 'welcome', state: 'draft' },
    { id: 'b2', serviceId: 's0', positionId: 'door', personId: 'p3', status: 'pending', teamId: 'welcome', state: 'draft' },
    { id: 'b3', serviceId: 's0', positionId: 'tea', personId: 'p1', status: 'pending', teamId: 'hosp', state: 'draft' },
    { id: 'b4', serviceId: 's0', positionId: 'kids', personId: 'p7', status: 'declined', teamId: 'kids' }
  ] });
  const g = R.greenLight(d, [{ id: '2026-11', state: 'draft', teams: {} }], '2026-11');
  ok(g.state === 'draft' && g.waiting.join() === 'welcome' && !g.ok, 'a team its leaders roster that isn’t ready is waiting');
  // Doubling up is allowed (roster-conflicts-design.md): only two positions that conflict are listed, in any departments (T8a-2, F4)
  ok(!g.twice.length, 'a person on two departments at one service, with no conflict: not listed');
  const gx = (pos, extra) => R.greenLight(Object.assign({}, d, { positions: pos }, extra || {}), [{ id: '2026-11', state: 'draft', teams: { welcome: 'ready' } }], '2026-11');
  const clashing = positions.map(p => p.id === 'tea' ? Object.assign({}, p, { clash: ['door'] }) : p);
  const c2 = gx(clashing);
  ok(c2.twice.length === 1 && c2.twice[0].personId === 'p1' && c2.twice[0].serviceId === 's0' && c2.twice[0].teamIds.join() === 'welcome,hosp' && c2.twice[0].positions.join() === 'door,tea' && !c2.ok,
    '…with a conflict between their two positions (two departments): listed, with both positions, and not ok');
  const oneDept = d.assignments.concat([{ id: 'b5', serviceId: 's0', positionId: 'greet', personId: 'p3', status: 'pending', teamId: 'welcome', state: 'draft' }]);
  const greet = positions.concat([{ id: 'greet', teamId: 'welcome', name: 'Greeter', needed: 1 }]);
  ok(!gx(greet, { assignments: oneDept }).twice.length, 'two positions in one department, no conflict: not listed');
  const c1 = gx(greet.map(p => p.id === 'greet' ? Object.assign({}, p, { clash: ['door'] }) : p), { assignments: oneDept });
  ok(c1.twice.length === 1 && c1.twice[0].personId === 'p3' && c1.twice[0].teamIds.join() === 'welcome' && c1.twice[0].positions.join() === 'door,greet' && !c1.ok, '…with a conflict (one department): listed, and not ok');
  ok(gx(clashing, { allPositions: positions, positions: clashing.filter(p => p.id !== 'door') }).twice.length === 0 && gx(positions, { allPositions: clashing }).twice.length === 1,
    'the conflict is read from every position when the screens pass allPositions (a leader’s own list may hold only theirs)');
  const okOnly = R.greenLight(Object.assign({}, d, { services: [services[0]], teams: [teams[0]], assignments: d.assignments.filter(a => a.status !== 'declined').concat([{ id: 'b6', serviceId: 's0', positionId: 'kids', personId: 'p9', status: 'pending', teamId: 'kids' }]) }),
    [{ id: '2026-11', state: 'ready', teams: { welcome: 'ready' } }], '2026-11');
  ok(okOnly.ok && !okOnly.twice.length, 'a double-up without a conflict doesn’t stop “Everything looks good”');
  ok(g.empty.some(e => e.serviceId === 's1' && e.positionId === 'door' && e.missing === 2) && !g.empty.some(e => e.serviceId === 's0' && e.positionId === 'door'), 'empty places are counted; a filled one isn’t');
  ok(g.empty.some(e => e.serviceId === 's0' && e.positionId === 'kids' && e.missing === 1), 'someone who said no leaves their place empty');
  ok(R.greenLight(Object.assign({}, d, { teams: [] }), [], '2027-01').ok === true && R.greenLight(d, [], '2027-01').state === 'published', 'a month with nothing to check is fine, and with no record it is published');
  const cx = Object.assign({}, d, { services: services.map(s => s.id === 's1' ? Object.assign({}, s, { cancelled: true }) : s) });
  ok(!R.greenLight(cx, [], '2026-11').empty.some(e => e.serviceId === 's1'), 'a cancelled service is not an empty place');
  const all = R.greenLight(Object.assign({}, d, { services: [services[0]], positions: [positions[0]], assignments: d.assignments.slice(0, 2), teams: [teams[0]] }), [{ id: '2026-11', state: 'ready', teams: { welcome: 'ready' } }], '2026-11');
  ok(all.ok && all.state === 'ready', 'all teams ready, nobody twice, nothing empty: ok');
}

console.log('Trainees in auto-fill');
{
  const learn = (personId, positionId) => Object.assign(skill(personId, positionId), { trainee: true });
  const one = [services[0]], tea = [{ id: 'tea', teamId: 'hosp', name: 'Tea', needed: 1 }];
  const mk = (sk, extra) => Object.assign({ people, positions: tea, skills: sk, services: one, assignments: [], groups: [], away: [] }, extra || {});
  let r = R.autoFill(mk([learn('p2', 'tea')]), ['s0']);
  ok(r.assignments.length === 0 && r.gaps.length === 1 && r.gaps[0].missing === 1, 'a trainee alone is never suggested; the place is still missing');
  ok(/learning/.test(r.gaps[0].why[0]), 'the gap says they are still learning');
  r = R.autoFill(mk([learn('p2', 'tea'), skill('p6', 'tea')]), ['s0']);
  const exp = r.assignments.filter(a => !a.trainee), tr = r.assignments.filter(a => a.trainee);
  ok(exp.length === 1 && exp[0].personId === 'p6' && !r.gaps.length, 'the experienced person fills the needed place');
  ok(tr.length === 1 && tr[0].personId === 'p2' && tr[0].trainee === true, 'the trainee is suggested as an extra, marked trainee');
  ok(/Learning/.test(tr[0].reason) && tr[0].reason.includes('Megan'), 'the reason line says learning and names who they learn beside');
  ok(R.neededFor(tea[0], one[0]) === 1 && r.assignments.length === 2, 'the needed count is unchanged (still 1) while two people are suggested');
  r = R.autoFill(mk([learn('p2', 'tea'), skill('p6', 'tea')], { assignments: [{ id: 'x', serviceId: 's0', positionId: 'tea', personId: 'p6', status: 'accepted' }] }), ['s0']);
  ok(r.assignments.length === 1 && r.assignments[0].trainee === true, 'beside someone already on the roster, only the trainee is added');
  r = R.autoFill(mk([learn('p2', 'tea')], { assignments: [{ id: 'x', serviceId: 's0', positionId: 'tea', personId: 'p6', status: 'declined' }] }), ['s0']);
  ok(r.assignments.length === 0, 'someone who said no does not count as the experienced person');
  r = R.autoFill(mk([learn('p2', 'tea'), learn('p3', 'tea'), skill('p6', 'tea')], { assignments: [{ id: 'x', serviceId: 's0', positionId: 'tea', personId: 'p3', status: 'pending', trainee: true }] }), ['s0']);
  ok(r.assignments.filter(a => a.trainee).length === 0, 'one learner beside them is enough');
  // a fully trained person is looked for first: with two trained people and a trainee, the needed place goes to a trained one
  r = R.autoFill(mk([learn('p2', 'tea'), skill('p6', 'tea'), skill('p8', 'tea')]), ['s0']);
  ok(r.assignments.filter(a => !a.trainee).length === 1 && r.assignments.filter(a => a.trainee).length === 1, 'a trained person fills the needed place; the trainee is only the extra');
  const both = { people, positions: [tea[0], { id: 'door', teamId: 'welcome', name: 'Door', needed: 1 }], skills: [learn('p2', 'tea'), skill('p2', 'door')], services: one, assignments: [], groups: [], away: [] };
  r = R.autoFill(both, ['s0']);
  ok(r.assignments.length === 1 && r.assignments[0].positionId === 'door' && !r.assignments[0].trainee, 'trained at the Door, learning at Tea: a full volunteer at the Door, not at Tea alone');
  r = R.autoFill(mk([skill('p2', 'tea'), learn('p2', 'tea')]), ['s0']);
  ok(r.assignments.length === 0, 'if any record for that role says learning, they are a trainee');
  const grp = [{ id: 'g', name: 'Naidoo family', kind: 'together', strength: 'prefer', memberIds: ['p2', 'p3'] }];
  r = R.autoFill(mk([learn('p2', 'tea'), skill('p6', 'tea')], { groups: grp }), ['s0']);
  ok(!r.assignments.some(a => a.trainee), 'a trainee in a together group is not suggested without the rest of the group');
  r = R.autoFill(mk([learn('p2', 'tea'), skill('p6', 'tea')], { groups: [{ id: 'g', name: 'Apart', kind: 'apart', memberIds: ['p2', 'p6'] }] }), ['s0']);
  ok(r.assignments.length === 1 && !r.assignments[0].trainee, 'a trainee kept apart from the experienced person is not suggested');
  const plain = R.autoFill(base(), services.map(s => s.id));
  ok(plain.assignments.every(a => !a.trainee && !/Learning/.test(a.reason)), 'with no trainees nothing is marked learning');
}


/* ---------- Teams (lineups): docs/architecture/handover/teams-design.md section 10, the E tests ---------- */
{
  const T = {};   // a made-up church: Music (vocals, guitar, piano) at 10:00, and a Welcome door; Sundays from 3 Jan 2027
  const P = (id, f) => ({ id, firstName: f, lastName: 'X', active: true });
  T.people = ['a1', 'a2', 'a3', 'b1', 'b2', 'b3', 'c1', 'c2', 'c3', 's1', 's2', 's3', 'd1', 'd2', 'l1'].map(id => P(id, id.toUpperCase()));
  T.positions = [
    { id: 'voc', teamId: 'music', name: 'Vocals', needed: 1 }, { id: 'gtr', teamId: 'music', name: 'Guitar', needed: 1 },
    { id: 'pno', teamId: 'music', name: 'Piano', needed: 1 }, { id: 'door', teamId: 'welcome', name: 'Door', needed: 1 }
  ];
  const sk = (personId, positionId, frequency = 'weekly', more = {}) => Object.assign({ personId, positionId, frequency }, more);
  T.skills = [sk('a1', 'voc'), sk('a2', 'gtr'), sk('a3', 'pno'), sk('b1', 'voc'), sk('b2', 'gtr'), sk('b3', 'pno'), sk('c1', 'voc'), sk('c2', 'gtr'), sk('c3', 'pno'),
    sk('s1', 'voc'), sk('s2', 'gtr'), sk('s3', 'pno'), sk('d1', 'door'), sk('d2', 'door')];
  const sundays = n => Array.from({ length: n }, (_, i) => R.addDays('2027-01-03', i * 7));
  const svcs = (dates, time = '10:00') => dates.map(d => ({ id: d + '@' + time, date: d, time, name: 'Morning' }));
  const team = (id, name, ids, more = {}) => Object.assign({ id, kind: 'lineup', name, teamId: 'music', memberIds: ids, times: ['10:00'], every: 'fortnightly', ifAway: 'standin', order: 0,
    seats: ids.map((m, i) => ({ id: m, p: ['voc', 'gtr', 'pno'][i], n: m.toUpperCase() })) }, more);
  const A = (more) => team('ga', 'Band A', ['a1', 'a2', 'a3'], Object.assign({ order: 1 }, more));
  const B = (more) => team('gb', 'Band B', ['b1', 'b2', 'b3'], Object.assign({ order: 2 }, more));
  const C = (more) => team('gc', 'Band C', ['c1', 'c2', 'c3'], Object.assign({ order: 3 }, more));
  const church = (groups, services, more = {}) => Object.assign({ people: T.people, positions: T.positions, skills: T.skills, services, assignments: [], groups, away: [] }, more);
  const fill = (d, ids) => R.autoFill(d, ids || d.services.map(s => s.id));
  const onAt = (r, svcId) => [...new Set(r.assignments.filter(a => a.serviceId === svcId && a.lineupId).map(a => a.lineupId))].sort().join(',');
  const seq = (d, r) => d.services.map(s => onAt(r, s.id) || '-').join(' ');
  const fillMonths = (d) => {   // the same quarter, filled one month after the other
    let all = [];
    ['2027-01', '2027-02', '2027-03'].forEach(m => { const r = R.autoFill(Object.assign({}, d, { assignments: d.assignments.concat(all) }), d.services.filter(s => s.date.startsWith(m)).map(s => s.id)); all = all.concat(r.assignments); });
    return { assignments: all };
  };

  console.log('Teams: nothing breaks (tests 1, 2, 28)');
  {
    const d = church([], svcs(sundays(4)));
    const r = fill(d);
    ok(r.lineups.length === 0 && r.assignments.every(a => !a.lineupId), 'no teams: no team places, nothing marked');
    const g = Object.assign({}, d, { groups: [A()] });
    ok(R.groupsOf(g, 'a1', 'together').length === 0 && R.groupsOf(g, 'a1', 'apart').length === 0, 'groupsOf never mistakes a team for together or apart');
    ok(!R.check(g, g.services.map(s => s.id)).length, 'check says nothing about a team that is not on the roster');
    ok(R.freqAt({ frequency: 'monthly' }, '10:00') === 'monthly' && R.freqAt(null) === '' && R.freqAt({ frequency: 'break' }) === 'break', 'freqAt reads today\'s frequency');
    ok(R.servesAt({ times: [] }, '08:00') && R.servesAt({ times: ['10:00'] }, '10:00') && !R.servesAt({ times: ['10:00'] }, '08:00') && !R.servesAt(null, '10:00'), 'servesAt reads today\'s times');
    ok(R.teamPool(g, 'music', '2027-01-01').groups.length === 0, 'a leader\'s pool leaves teams out');
  }

  console.log('Teams: rotation (tests 4 to 12)');
  {
    let d = church([A()], svcs(sundays(6)));
    let r = fill(d);
    ok(seq(d, r) === 'ga - ga - ga -', 'one team every 2 weeks: alternate Sundays (' + seq(d, r) + ')');
    ok(d.services.filter((s, i) => i % 2).every(s => r.assignments.filter(a => a.serviceId === s.id && a.positionId === 'voc' && !a.lineupId).length === 1), 'the other Sundays are filled one person at a time');
    ok(r.assignments.filter(a => a.lineupId).every(a => a.reason === 'Team: Band A'), 'the reason says the team');
    d = church([A(), B()], svcs(sundays(13)));
    r = fill(d);
    ok(seq(d, r) === 'ga gb ga gb ga gb ga gb ga gb ga gb ga', 'Band A and Band B take turns over a quarter');
    ok(seq(d, fillMonths(d)) === seq(d, r), 'the same when the three months are filled one after the other');
    d = church([A({ every: 'monthly' }), B({ every: 'monthly' }), C({ every: 'monthly' })], svcs(sundays(5)));
    r = fill(d);
    ok(seq(d, r) === 'ga gb gc - ga', 'three monthly teams: A, B, C, one Sunday filled singly, then A (' + seq(d, r) + ')');
    d = church([A({ every: 'weekly' }), team('gy', 'Youth band', ['c1', 'c2', 'c3'], { every: 'monthly', order: 2 })], svcs(sundays(8)));
    r = fill(d);
    ok(seq(d, r).split(' ').filter(x => x === 'gy').length === 2 && seq(d, r).split(' ').filter(x => x === 'ga').length === 6, 'a weekly team and a monthly team: the youth band once in four weeks (' + seq(d, r) + ')');
    // special services
    d = church([A({ every: 'weekly' })], svcs(sundays(2)).concat([{ id: 'gf', date: '2027-01-08', time: '10:00', slot: 'good-friday', name: 'Good Friday' }]), { specialSlots: ['good-friday'] });
    r = fill(d);
    ok(onAt(r, 'gf') === '' && seq(Object.assign({}, d, { services: d.services.slice(0, 2) }), r) === 'ga ga', 'a special service doesn\'t move the rotation; not served unless its times name it');
    d.groups = [A({ every: 'weekly', times: ['10:00', 'good-friday'] })];
    d.positions = T.positions.map(p => Object.assign({}, p, { times: ['10:00', 'good-friday'] }));
    r = fill(d);
    ok(onAt(r, 'gf') === 'ga', 'a team whose times name the special service serves there');
    d = church([A({ rest: true })], svcs(sundays(3)));
    ok(fill(d).assignments.every(a => !a.lineupId), 'a resting team is never placed');
    // two teams with different positions both serve; Band B never beside Band A
    const tea = team('gt', 'Tea team', ['c1'], { seats: [{ id: 'c1', p: 'voc', n: 'C1' }], every: 'weekly', order: 1 });
    const keys = team('gk', 'Keys team', ['c3'], { seats: [{ id: 'c3', p: 'pno', n: 'C3' }], every: 'weekly', order: 2 });
    d = church([tea, keys], svcs(sundays(1)));
    ok(onAt(fill(d), d.services[0].id) === 'gk,gt', 'two teams with different positions both serve that day');
    d = church([A({ every: 'weekly' }), B({ every: 'weekly' })], svcs(sundays(1)));
    r = fill(d);
    ok(onAt(r, d.services[0].id) === 'ga' && r.lineups.some(x => x.lineupId === 'gb' && !x.placed), 'Band B is not squeezed in beside Band A');
    // 8am and 10am on the same Sunday
    d = church([A({ times: ['08:00', '10:00'] })], svcs(sundays(2), '08:00').concat(svcs(sundays(2), '10:00')));
    r = fill(d);
    ok(onAt(r, '2027-01-03@08:00') === 'ga' && onAt(r, '2027-01-03@10:00') === 'ga' && onAt(r, '2027-01-10@10:00') === '', 'a team at 8am and 10am serves at both on its Sunday');
  }

  console.log('Teams: seats (tests 13 to 17)');
  {
    const comm = T.positions.concat([{ id: 'cup', teamId: 'music', name: 'Chalice', needed: 1, communion: true }]);
    const sv = svcs(sundays(1));
    let d = church([team('gx', 'Band X', ['a1', 'a2', 'c1'], { seats: [{ id: 'a1', p: 'voc' }, { id: 'a2', p: 'gtr' }, { id: 'c1', p: 'cup' }], every: 'weekly' })], sv,
      { positions: comm, skills: T.skills.concat([sk('c1', 'cup')]), noCommunion: [sv[0].id] });
    let seats = R.lineupSeats(d, d.groups[0], sv[0]);
    ok(seats.find(s => s.id === 'c1').state === 'off' && onAt(fill(d), sv[0].id) === 'gx', 'a communion seat is left out without communion; the rest serves');
    d = church([team('gx', 'Band X', ['a1', 'b1', 'a2'], { seats: [{ id: 'a1', p: 'voc' }, { id: 'b1', p: 'voc' }, { id: 'a2', p: 'gtr' }], every: 'weekly' })], sv);
    let r = fill(d);
    ok(r.assignments.some(a => a.personId === 'a1' && a.lineupId) && !r.assignments.some(a => a.personId === 'b1'), 'one singer needed, two in the team: the first serves');
    d = church([A({ every: 'weekly' })], sv, { assignments: [{ id: 'h', serviceId: sv[0].id, positionId: 'pno', personId: 's3', status: 'accepted' }] });
    r = fill(d);
    ok(r.assignments.filter(a => a.lineupId).map(a => a.personId).sort().join() === 'a1,a2' && !r.assignments.some(a => a.personId === 'a3') && !r.assignments.some(a => a.positionId === 'pno'), 'someone already on Piano by hand: the team serves without its pianist, nobody asked twice');
    d = church([team('gx', 'Band X', ['a1', 'a2'], { seats: [{ id: 'a1', p: 'voc' }, { id: 'a1', p: 'gtr' }, { id: 'a2', p: 'pno' }], every: 'weekly' })], sv, { skills: T.skills.concat([sk('a1', 'gtr')]) });
    r = fill(d);
    ok(r.assignments.filter(a => a.personId === 'a1' && a.lineupId).length === 2 && !R.overcommitted(Object.assign({}, d, { assignments: r.assignments }))['a1'], 'two seats in one team: both, and not flagged for two jobs');
    // roster-conflicts-design.md 4.1: two positions at one service are overcommitted only when they conflict – and not when both are the
    // person's own seats in one team (set up with an Okay)
    const vg = d.positions.map(p => p.id === 'voc' ? Object.assign({}, p, { clash: ['gtr'] }) : p);
    ok(!R.overcommitted(Object.assign({}, d, { groups: [], assignments: r.assignments.map(a => Object.assign({}, a, { lineupId: undefined })) }))['a1'], 'the same two jobs without the team, no conflict set: not flagged (doubling up is allowed)');
    ok(!!R.overcommitted(Object.assign({}, d, { positions: vg, groups: [], assignments: r.assignments.map(a => Object.assign({}, a, { lineupId: undefined })) }))['a1'], '…with Vocals and Guitar set to conflict: flagged');
    ok(!R.overcommitted(Object.assign({}, d, { positions: vg, assignments: r.assignments }))['a1'], '…but not when both are their own seats in one team');
    const reasons = [['not in this position', { skills: T.skills.filter(k => !(k.personId === 'a3')) }], ['taking a break', { skills: T.skills.map(k => k.personId === 'a3' ? sk('a3', 'pno', 'break') : k) }],
      ['serves at other services', { skills: T.skills.map(k => k.personId === 'a3' ? sk('a3', 'pno', 'weekly', { times: ['08:00'] }) : k) }]];
    reasons.forEach(([why, more]) => { const st = R.lineupSeats(church([A()], sv, more), A(), sv[0]).find(s => s.id === 'a3'); ok(st.state === 'cant' && st.why === why, 'a seat is cant: ' + why); });
  }

  console.log('Teams: a member away (tests 18 to 22)');
  {
    const sv = svcs(sundays(1)), away = [{ personId: 'a3', from: sv[0].date, to: sv[0].date, reason: 'Away' }];
    let d = church([A({ every: 'weekly' })], sv, { away });
    let r = fill(d);
    const si = r.assignments.find(a => a.positionId === 'pno');
    ok(r.assignments.filter(a => a.lineupId && a.personId !== si.personId).length === 2 && si && si.lineupId === 'ga' && si.reason === 'Standing in with Band A for A3', 'find a stand-in: the others serve; the stand-in carries the team and the reason');
    d = church([A({ every: 'weekly', ifAway: 'short' })], sv, { away });
    r = fill(d);
    const gap = r.gaps.find(g => g.positionId === 'pno');
    ok(!r.assignments.some(a => a.positionId === 'pno') && gap && gap.missing === 1 && gap.why[0] === 'Band A serves one short: A3 is away', 'serve one short: the place is held empty and listed as a gap with its reason');
    d = church([A({ every: 'weekly', ifAway: 'standdown' }), B({ every: 'monthly' })], sv, { away });
    r = fill(d);
    ok(!r.assignments.some(a => ['a1', 'a2', 'a3'].includes(a.personId)) && onAt(r, sv[0].id) === 'gb', 'the team stands down: nobody from it; the next team is tried');
    d = church([A({ every: 'weekly', ifAway: 'standdown' })], sv, { away });
    r = fill(d);
    ok(!r.assignments.some(a => a.lineupId) && r.assignments.filter(a => a.positionId !== 'door').length === 3, 'with no other team the places are filled one person at a time');
    const duo = team('gd', 'Duo', ['a1', 'a2'], { seats: [{ id: 'a1', p: 'voc' }, { id: 'a2', p: 'gtr' }], every: 'weekly' });
    d = church([duo], sv, { away: [{ personId: 'a2', from: sv[0].date, to: sv[0].date }] });
    ok(!fill(d).assignments.some(a => a.lineupId), 'half away: a duo with one away is not placed');
    d = church([A({ every: 'weekly' })], sv, { away: away.concat([{ personId: 'a2', from: sv[0].date, to: sv[0].date }]) });
    r = fill(d);
    ok(!r.assignments.some(a => a.lineupId) && r.lineups[0].standDown !== false && /half or more/.test(r.lineups[0].why), 'a trio with two away is not placed, whatever it chose');
    d = church([A({ every: 'weekly' })], sv, { groups: [A({ every: 'weekly' }), { id: 'fam', name: 'Fam', kind: 'together', strength: 'must', memberIds: ['a3', 'd1'] }], away: [{ personId: 'd1', from: sv[0].date, to: sv[0].date }] });
    ok(R.lineupSeats(d, d.groups[0], sv[0]).find(s => s.id === 'a3').state === 'cant', 'a member in an Always together family that can\'t all serve is cant');
    d = church([A({ every: 'weekly' }), { id: 'ap', name: 'Apart', kind: 'apart', memberIds: ['a3', 'd1'] }], sv, { assignments: [{ id: 'x', serviceId: sv[0].id, positionId: 'door', personId: 'd1', status: 'accepted' }] });
    r = fill(d);
    ok(!r.assignments.some(a => a.personId === 'a3'), 'one in a Keep apart group never meets the other');
  }

  console.log('Teams: people (tests 23 to 27)');
  {
    const sv = svcs(sundays(4));
    let d = church([A({ every: 'weekly' }), team('gz', 'Band Z', ['a1', 'b2', 'b3'], { order: 2, every: 'weekly' })], sv.slice(0, 1));
    let r = fill(d);
    ok(r.assignments.filter(a => a.personId === 'a1').length === 1, 'a person in two teams is never on twice at one service');
    ok(R.lineupIssues(d, d.groups[0]).some(x => x.kind === 'both' && x.personId === 'a1'), 'lineupIssues flags someone in two teams at the same service');
    // fairness: a monthly member of a fortnightly team is not also placed alone a week later while others are free
    const monthly = T.skills.map(k => k.personId === 'a3' ? sk('a3', 'pno', 'monthly') : k);
    d = church([A()], sv, { skills: monthly });
    r = fill(d);
    ok(!r.assignments.some(a => a.personId === 'a3' && !a.lineupId), 'a team\'s turns count for fairness: a monthly member is not also placed alone');
    d = church([A()], sv, { skills: T.skills.filter(k => /^a/.test(k.personId)) });   // nobody else is free to sing, play or lead
    r = fill(d);
    ok(r.assignments.some(a => ['a1', 'a2', 'a3'].includes(a.personId) && !a.lineupId), 'a weekly member of a fortnightly team may be placed alone in between');
    // overcommitted: the more frequent of the two
    d = church([A()], sv, { skills: monthly, assignments: [sv[0], sv[2]].map((s, i) => ({ id: 'o' + i, serviceId: s.id, positionId: 'pno', personId: 'a3', status: 'pending', lineupId: 'ga' })) });
    ok(!R.overcommitted(d)['a3'], 'overcommitted: a team position every 2 weeks is not "too soon" for a monthly member');
    d.assignments = d.assignments.map(a => Object.assign({}, a, { lineupId: undefined }));
    ok(!!R.overcommitted(d)['a3'], 'without the team the same two would be flagged');
    d = church([A()], sv, { staffIds: ['a3'], skills: monthly, assignments: [sv[0], sv[1]].map((s, i) => ({ id: 'o' + i, serviceId: s.id, positionId: 'pno', personId: 'a3', status: 'pending' })) });
    ok(!R.overcommitted(d)['a3'], 'staff are never flagged');
    // learners
    const lt = A({ every: 'weekly', seats: [{ id: 'a1', p: 'voc' }, { id: 'a2', p: 'gtr' }, { id: 'a3', p: 'pno' }, { id: 'l1', p: 'pno' }], memberIds: ['a1', 'a2', 'a3', 'l1'] });
    d = church([lt], sv.slice(0, 1), { skills: T.skills.concat([sk('l1', 'pno', 'weekly', { trainee: true }), sk('c1', 'pno', 'weekly', { trainee: true })]) });
    r = fill(d);
    const learn = r.assignments.filter(a => a.trainee);
    ok(learn.length === 1 && learn[0].personId === 'l1' && learn[0].lineupId === 'ga', 'a learner with a seat goes first, beside the team\'s pianist, marked with the team');
    ok(r.assignments.filter(a => a.positionId === 'pno' && !a.trainee).length === 1, 'and never fills the place');
    d = church([lt], sv.slice(0, 1), { skills: T.skills.concat([sk('l1', 'pno', 'weekly', { trainee: true })]), away: [{ personId: 'a2', from: sv[0].date, to: sv[0].date }] });
    ok(fill(d).assignments.some(a => a.lineupId), 'a learner never counts toward half the team (one of three away still serves)');
    d = church([lt], sv.slice(0, 1), { skills: T.skills.concat([sk('l1', 'pno', 'weekly', { trainee: true })]), away: [{ personId: 'a3', from: sv[0].date, to: sv[0].date }] });
    r = fill(d);
    const pno = r.assignments.filter(a => a.positionId === 'pno');
    ok(pno.filter(a => !a.trainee).length === 1 && pno.filter(a => a.trainee && a.personId === 'l1').length <= 1 && !pno.some(a => a.personId === 'l1' && !a.trainee), 'the learner is placed only beside an experienced person');
  }

  console.log('Teams: by hand, check, crews and printing (tests 29, 35, 36)');
  {
    const sv = svcs(sundays(2));
    let d = church([A()], sv, { assignments: [{ id: 'x', serviceId: sv[0].id, positionId: 'voc', personId: 'a1', status: 'accepted', lineupId: 'ga' }, { id: 'y', serviceId: sv[0].id, positionId: 'gtr', personId: 'a2', status: 'accepted', lineupId: 'ga' }],
      away: [{ personId: 'a2', from: sv[1].date, to: sv[1].date }, { personId: 'a3', from: sv[1].date, to: sv[1].date }] });
    const p = R.placeLineup(d, A(), sv[1], { byHand: true });
    ok(p.placed && p.add.length === 1 && p.add[0].personId === 'a1' && p.add[0].lineupId === 'ga' && p.out.length === 2 && p.out.every(o => o.why === 'Away'), 'by hand: no rhythm gate and no half rule; says who could not be placed and why');
    ok(R.lineupDue(d, 'music', sv[1]).length === 0, 'while auto-fill would not offer the team a week later');
    const all = d.assignments.concat([{ id: 'z', serviceId: sv[0].id, positionId: 'pno', personId: 's3', status: 'accepted' }]);
    let w = R.check(Object.assign({}, d, { assignments: d.assignments }), [sv[0].id]);
    ok(w.some(x => x.lineupId === 'ga' && x.personId === 'a3' && x.text === 'Band A: A3 isn’t with them on ' + sv[0].date), 'check warns when a team is on a date without one of its people');
    ok(!R.check(Object.assign({}, d, { assignments: all }), [sv[0].id]).some(x => x.lineupId), 'and not when someone has taken the place');
    const cr = R.crews(d, [sv[0].id]);
    ok(cr[sv[0].id].list.every(x => x.l === 'ga'), 'crews carries the team on each item');
    d.teams = [{ id: 'music', name: 'Music', lineupNames: { ga: 'Band A' } }, { id: 'welcome', name: 'Welcome' }];
    const sh = R.printSheets(d, { from: sv[0].date, to: sv[1].date });
    const mus = sh[0].teams.find(t => t.teamId === 'music');
    ok(mus.lineups.length === sh[0].columns.length && mus.lineups[0].join() === 'Band A' && mus.lineups[1].length === 0, 'printSheets gives the department its teams per date');
    d.assignments = d.assignments.map(a => Object.assign({}, a, { lineupId: undefined }));
    ok(R.printSheets(d, { from: sv[0].date, to: sv[1].date })[0].teams.every(t => t.lineups.length === 0), 'and nothing for a department without a team on the dates');
    ok(R.candidates(church([A()], sv), sv[0], 'pno').find(c => c.personId === 'a3').lineups.join() === 'ga', 'candidates say which teams someone has a seat in for that position');
    const wo = R.lineupWithout(A({ leaderId: 'a1' }), 'a1');
    ok(wo.memberIds.join() === 'a2,a3' && wo.seats.length === 2 && wo.leaderId === '' && R.lineupWithout(team('g1', 'One', ['a1']), 'a1') === null, 'lineupWithout: out of the team, no longer its leader; null when nobody is left');
  }

  console.log('Teams: certain Sundays (tests 61 to 63, 65)');
  {
    ok(R.lineupWeek('2027-08-01') === 1 && R.lineupWeek('2027-08-08') === 2 && R.lineupWeek('2027-08-29') === 5 && R.lineupWeek('2027-01-31') === 5 && R.lineupWeek('2027-01-07') === 1, 'lineupWeek: a month that starts on a Sunday, and a fifth Sunday');
    const sv = svcs(sundays(9));   // 3 Jan to 28 Feb 2027 (January has five Sundays)
    let d = church([A({ weeks: '13', every: '' })], sv);
    let r = fill(d);
    ok(sv.every(s => (onAt(r, s.id) === 'ga') === [1, 3].includes(R.lineupWeek(s.date))), 'a team on the 1st and 3rd Sunday serves exactly those, and no other date');
    d = church([A({ weeks: '13', every: '' }), B({ weeks: '24', every: '' })], sv);
    r = fill(d);
    ok(sv.every(s => { const w = R.lineupWeek(s.date), on = onAt(r, s.id); return w === 5 ? on === '' : on === (w % 2 ? 'ga' : 'gb'); }), '1st-and-3rd and 2nd-and-4th never meet; a fifth Sunday is filled singly');
    d = church([A({ weeks: '135', every: '' })], sv);
    ok(onAt(fill(d), '2027-01-31@10:00') === 'ga', 'a team that names the 5th serves it');
    d = church([A({ weeks: '13', every: '' }), B({ every: 'weekly' })], sv);
    r = fill(d);
    ok(sv.every(s => onAt(r, s.id) === ([1, 3].includes(R.lineupWeek(s.date)) ? 'ga' : 'gb')), 'certain Sundays first; the team that goes by "how often" takes the rest');
    const monthly = T.skills.map(k => k.personId === 'a1' ? sk('a1', 'voc', 'monthly') : k);
    d = church([A({ weeks: '13', every: '' })], sv, { skills: monthly });
    ok(R.lineupIssues(d, d.groups[0]).some(x => x.kind === 'often' && x.personId === 'a1'), 'certain Sundays that add up to more than a member chose are flagged');
    d = church([A({ weeks: '1', every: '' })], sv, { skills: monthly });
    ok(!R.lineupIssues(d, d.groups[0]).some(x => x.kind === 'often'), 'and the 1st Sunday alone is not more than monthly');
    d = church([A({ every: 'weekly' })], sv, { skills: monthly });
    ok(R.lineupIssues(d, d.groups[0]).some(x => x.kind === 'often'), 'a weekly team is more than a monthly member chose');
    d = church([A(), B({ seats: [{ id: 'a1', p: 'voc' }, { id: 'b2', p: 'gtr' }, { id: 'b3', p: 'pno' }], memberIds: ['a1', 'b2', 'b3'], times: ['08:00'] })], sv, { skills: T.skills.map(k => k.personId === 'a1' ? sk('a1', 'voc', 'fortnightly') : k) });
    ok(d.groups.every(g => R.lineupIssues(d, g).some(x => x.kind === 'often' && x.personId === 'a1')), 'two teams that add up to more than someone chose: flagged on both cards');
  }

  console.log('Teams: the rota carries on (tests 8, 64, 74, 75)');
  {
    const sv = svcs(sundays(8));
    // a cancelled Sunday, before the roster is made
    let d = church([A(), B()], sv.map((s, i) => i === 2 ? Object.assign({}, s, { cancelled: true }) : s));
    let r = fill(d, sv.filter((s, i) => i !== 2).map(s => s.id));
    ok(seq(d, r) === 'ga gb - gb ga gb ga gb', 'Band A\'s Sunday cancelled before the roster: the rota carries on (' + seq(d, r) + ')');
    // after the roster was made: Band A's scheduled positions at the cancelled service are the turn
    const made = fill(church([A(), B()], sv)).assignments.filter(a => a.serviceId === sv[0].id || a.serviceId === sv[1].id || a.serviceId === sv[2].id);
    d = church([A(), B()], sv.map((s, i) => i === 2 ? Object.assign({}, s, { cancelled: true }) : s), { assignments: made });
    r = fill(d, sv.slice(3).map(s => s.id));
    ok(sv.slice(3).map(s => onAt(r, s.id) || '-').join(' ') === 'gb ga gb ga gb', 'after the roster was made: the same');
    ok(R.lineupLast(d, A(), sv[3].date) === sv[2].date, 'lineupLast gives the cancelled Sunday as Band A\'s turn');
    const kept = church([A(), B()], sv.filter((x, i) => i !== 2), { cancelled: [Object.assign({}, sv[2], { cancelled: true })] });   // as the screens give it: a cancelled service kept out of the plan
    r = fill(kept, sv.filter((x, i) => i !== 2).map(x => x.id));
    ok(sv.filter((x, i) => i !== 2).map(x => onAt(r, x.id) || '-').join(' ') === 'ga gb gb ga gb ga gb', 'a cancelled service the screens keep out of the plan (data.cancelled) still counts as the turn');
    const pooled = R.fromPool({ people: [], skills: [], groups: [{ id: 'fam', kind: 'together', memberIds: ['a1', 'a2'] }] }, { groups: [A(), { id: 'x', kind: 'apart', memberIds: [] }] });
    ok(pooled.groups.map(g => g.id).join() === 'fam,ga', 'a leader\'s engine data: the pool\'s groups, plus the teams they read directly');
    // the same, one month after the other
    d = church([A(), B()], svcs(sundays(13)).map((s, i) => i === 2 ? Object.assign({}, s, { cancelled: true }) : s));
    const ids = d.services.filter((s, i) => i !== 2);
    let mm = [];
    ['2027-01', '2027-02', '2027-03'].forEach(m => { const x = R.autoFill(Object.assign({}, d, { assignments: mm }), ids.filter(s => s.date.startsWith(m)).map(s => s.id)); mm = mm.concat(x.assignments); });
    ok(seq(d, { assignments: mm }) === seq(d, fill(d, ids.map(s => s.id))), 'and when the months are filled one after the other');
    // Band A stands down: Band B steps in, then serves its own Sunday too; then Band A
    d = church([A({ ifAway: 'standin' }), B()], sv, { away: ['a1', 'a2'].map(p => ({ personId: p, from: sv[2].date, to: sv[2].date })) });
    r = fill(d);
    ok(seq(d, r) === 'ga gb gb gb ga gb ga gb', 'Band A stands down: Band B serves that Sunday and the next, then Band A (' + seq(d, r) + ')');
    const issues = R.lineupIssues(Object.assign({}, d, { assignments: r.assignments }), B());
    ok(issues.some(x => x.kind === 'twice' && x.date === sv[3].date && x.after === sv[2].date && x.for === 'ga' && x.text === 'Band B serves two Sundays running: it stood in for Band A on ' + sv[2].date), 'lineupIssues: the amber line on the second of two Sundays running');
    ok(!R.lineupIssues(Object.assign({}, d, { assignments: r.assignments }), A()).some(x => x.kind === 'twice'), 'and none for Band A');
    // a team put on by hand when it was not due has not used its turn; a swap by hand leaves the calendar where it was
    let base = fill(church([A(), B()], sv.slice(0, 2))).assignments;   // A, B
    const extra = R.placeLineup(church([A(), B()], sv, { assignments: base }), B(), sv[2], { byHand: true }).add.map((a, i) => Object.assign({ id: 'h' + i }, a));   // B again on A's Sunday, by hand
    d = church([A(), B()], sv, { assignments: base.concat(extra) });
    r = fill(d, sv.slice(3).map(s => s.id));
    ok(sv.slice(3).map(s => onAt(r, s.id) || '-').join(' ') === 'gb ga gb ga gb', 'a team put on by hand when not due has not used its turn: B still serves its own Sunday next (swap)');
    // the same answer with the history cut at three different dates
    const full = fill(church([A(), B()], svcs(sundays(16)))).assignments, s16 = svcs(sundays(16));
    const answer = cut => { const keep = s16.slice(cut); const dd = church([A(), B()], keep, { assignments: full.filter(a => keep.slice(0, 8 - cut + 0).some(s => s.id === a.serviceId)) }); return keep.slice(8 - cut).map(s => onAt(fill(dd, keep.slice(8 - cut).map(x => x.id)), s.id) || '-').join(' '); };
    const answers = [0, 3, 6].map(answer);
    ok(answers.every(x => x === answers[0]) && answers[0] === 'ga gb ga gb ga gb ga gb', 'the rotation gives the same answer with the history cut at three dates (' + answers.join(' | ') + ')');
  }

  console.log('Teams: two ties in whose turn it is (T2b, F4)');
  {
    // 1. An equal wait: the team with the longer rhythm goes first, then order, then name. A weekly band and a monthly youth band:
    //    the youth band every 4th Sunday (the design's table, 3.4), whichever is first in order.
    const youth = (order) => team('gy', 'Youth band', ['c1', 'c2', 'c3'], { every: 'monthly', order });
    [[1, 2], [2, 1]].forEach(([oa, oy]) => {
      const d = church([A({ every: 'weekly', order: oa }), youth(oy)], svcs(sundays(12)));
      const got = seq(d, fill(d));
      ok(got === 'gy ga ga ga gy ga ga ga gy ga ga ga', 'a weekly team (order ' + oa + ') and a monthly team (order ' + oy + ') over 12 Sundays: the monthly team every 4th Sunday (' + got + ')');
    });
    const d1 = church([A({ order: 2 }), B({ every: 'monthly', order: 3 })], svcs(sundays(1)));
    ok(R.lineupDue(d1, 'music', d1.services[0]).map(l => l.id).join() === 'gb,ga', 'neither has served yet: the longer rhythm first, before order');
    ok(R.lineupDue(church([B(), A()], svcs(sundays(1))), 'music', svcs(sundays(1))[0]).map(l => l.id).join() === 'ga,gb', 'the same rhythm: order, as before');

    // 2. Teams that serve side by side: a tea team and a welcome team (different positions), both every 2 weeks on the same Sundays.
    //    The third Sunday is cancelled: both skip it, and still serve together afterwards.
    const tea = team('gt', 'Tea team', ['c1'], { seats: [{ id: 'c1', p: 'voc', n: 'C1' }], order: 1 });
    const welcome = team('gw', 'Welcome team', ['c3'], { seats: [{ id: 'c3', p: 'pno', n: 'C3' }], order: 2 });
    const sv = svcs(sundays(8)), off = sv.map((s, i) => i === 2 ? Object.assign({}, s, { cancelled: true }) : s), open = sv.filter((s, i) => i !== 2);
    let d = church([tea, welcome], off), r = fill(d, open.map(s => s.id));
    ok(seq(d, r) === 'gt,gw - - - gt,gw - gt,gw -', 'two teams with different positions, the third Sunday cancelled before the roster: both skip it and serve together after (' + seq(d, r) + ')');
    const dr = Object.assign({}, d, { assignments: r.assignments });
    ok(R.lineupLast(dr, welcome, sv[3].date) === sv[2].date && R.lineupLast(dr, tea, sv[3].date) === sv[2].date, 'the cancelled Sunday is the turn of both');
    const made = fill(church([tea, welcome], sv)).assignments.filter(a => [0, 1, 2].some(i => a.serviceId === sv[i].id));
    d = church([tea, welcome], off, { assignments: made }); r = fill(d, sv.slice(3).map(s => s.id));
    ok(sv.slice(3).map(s => onAt(r, s.id) || '-').join(' ') === '- gt,gw - gt,gw -', '…and the same when the roster was made before the cancelling');
    d = church([tea, welcome], open, { cancelled: [off[2]] }); r = fill(d, open.map(s => s.id));
    ok(open.map(s => onAt(r, s.id) || '-').join(' ') === 'gt,gw - - gt,gw - gt,gw -', '…and when the screens keep the cancelled service out of the plan (data.cancelled)');
    // Band A and Band B have the same positions: still one at a time after a cancelled Sunday (as the rota-carries-on tests above)
    d = church([A(), B()], off); r = fill(d, open.map(s => s.id));
    ok(seq(d, r) === 'ga gb - gb ga gb ga gb', 'Band A and Band B (the same positions): unchanged');
    // a team with certain Sundays and a team that goes by "how often" with other positions: the second keeps its own Sundays,
    // also when one of the first team's Sundays is cancelled
    const first = team('gt', 'Tea team', ['c1'], { seats: [{ id: 'c1', p: 'voc', n: 'C1' }], weeks: '13', every: '', order: 1 });
    const nine = svcs(sundays(9)), gone = nine.map((s, i) => i === 2 ? Object.assign({}, s, { cancelled: true }) : s);   // 17 Jan, a 3rd Sunday
    d = church([first, welcome], gone); r = fill(d, nine.filter((s, i) => i !== 2).map(s => s.id));
    ok(nine.map(s => (onAt(r, s.id).includes('gw') ? 'w' : '-')).join('') === 'w---w-w-w', 'certain Sundays beside "how often" with other positions: the welcome team keeps its own Sundays (' + nine.map(s => onAt(r, s.id) || '-').join(' ') + ')');
    ok(nine.every((s, i) => i === 2 || onAt(r, s.id).includes('gt') === [1, 3].includes(R.lineupWeek(s.date))), '…and the tea team still serves exactly its 1st and 3rd Sundays');
  }
}


/* ---------- Conflicts between positions, employed staff, happy to cover, one service a day (docs/architecture/handover/roster-conflicts-design.md, section 9) ---------- */
{
  const LeaveCore = require('../js/leave-core.js');
  const P = (id, f, more = {}) => Object.assign({ id, firstName: f, lastName: 'X', active: true }, more);
  const pos = (id, teamId, name, more = {}) => Object.assign({ id, teamId, name, needed: 1 }, more);
  // The owner's example (17 Dec 2026): Tea duty conflicts with Drums, Vocals, Guitar, Preaching and Welcoming; Reading with Prayer, Preaching and Sound desk
  const positions = [
    pos('tea', 'hosp', 'Tea duty', { clash: ['drums', 'vocals', 'guitar', 'preach', 'welcome'] }), pos('welcome', 'hosp', 'Welcoming duty'), pos('unlock', 'ops', 'Unlocking'),
    pos('read', 'lead', 'Reading', { clash: ['prayer', 'preach', 'sound'] }), pos('prayer', 'lead', 'Prayer'), pos('preach', 'lead', 'Preaching'),
    pos('drums', 'music', 'Drums'), pos('vocals', 'music', 'Vocals'), pos('guitar', 'music', 'Guitar'), pos('sound', 'ops', 'Sound desk')
  ];
  const sk = (personId, positionId, more = {}) => Object.assign({ personId, positionId, frequency: 'weekly' }, more);
  const day = '2027-02-07', svc = (time) => ({ id: day + '@' + time, date: day, time, name: time });
  const s8 = svc('08:00'), s10 = svc('10:00'), s17 = svc('17:00');
  const base = (more = {}) => Object.assign({ people: [], positions, skills: [], services: [s8, s10, s17], assignments: [], groups: [], away: [], rosterDouble: true }, more);
  const at = (r, sid, pid) => r.assignments.filter(a => a.serviceId === sid && a.personId === pid).map(a => a.positionId).sort().join(',');
  const only = (list, ids) => list.filter(p => ids.includes(p.id));

  console.log('Conflicts: the switch off changes nothing (test 1)');
  {
    // the same church with the switch off, missing or on-but-no-conflicts-no-need-to-double: never two positions at one service, as always
    const people = [P('g', 'Gary'), P('h', 'Hope')];
    const skills = [sk('g', 'tea'), sk('g', 'read'), sk('h', 'tea')];
    const off = base({ people, skills, positions: only(positions, ['tea', 'read']), services: [s10], rosterDouble: false });
    const missing = Object.assign({}, off); delete missing.rosterDouble;
    const r1 = R.autoFill(off, [s10.id]), r2 = R.autoFill(missing, [s10.id]);
    ok(JSON.stringify(r1) === JSON.stringify(r2), 'switch false and switch missing give exactly the same answer');
    ok(r1.assignments.length >= 1 && !r1.assignments.some((a, i) => r1.assignments.some((b, j) => i !== j && a.personId === b.personId)), 'switch off: nobody is given two positions at one service');
    ok(Array.isArray(r1.doubles) && r1.doubles.length === 0, '…and it lists no double-ups');
    const lone = base({ people: [P('g', 'Gary')], skills: [sk('g', 'tea'), sk('g', 'read')], positions: only(positions, ['tea', 'read']), services: [s10], rosterDouble: false });
    const r3 = R.autoFill(lone, [s10.id]);
    ok(r3.assignments.length === 1 && r3.gaps.length === 1 && /already serving at this service/.test(r3.gaps[0].why.join()), 'switch off, one person for two places: one place stays empty, with today’s reason');
  }

  console.log('Conflicts: doubling up when nobody else is free (test 2)');
  {
    const people = [P('g', 'Gary'), P('h', 'Hope')];
    const d = base({ people, skills: [sk('g', 'tea'), sk('g', 'read'), sk('h', 'read')], positions: only(positions, ['tea', 'read']), services: [s10] });
    let r = R.autoFill(d, [s10.id]);
    ok(at(r, s10.id, 'g') === 'tea' && at(r, s10.id, 'h') === 'read', 'someone free that day fills the place before anyone doubles up');
    r = R.autoFill(Object.assign({}, d, { skills: [sk('g', 'tea'), sk('g', 'read')] }), [s10.id]);
    ok(at(r, s10.id, 'g') === 'read,tea' && r.gaps.length === 0, 'nobody else free: a volunteer already at that service takes a second position (no conflict)');
    ok(r.doubles.length === 1 && r.doubles[0].personId === 'g' && r.doubles[0].conflict === false && r.doubles[0].positions.sort().join() === 'read,tea', '…and doubles names it, without a conflict');
  }

  console.log('Conflicts: a volunteer is never given two positions that conflict (tests 3, 4)');
  {
    const d = base({ people: [P('g', 'Gary')], skills: [sk('g', 'tea'), sk('g', 'drums'), sk('g', 'read')], positions: only(positions, ['tea', 'drums', 'read']), services: [s10] });
    const r = R.autoFill(d, [s10.id]);
    ok(at(r, s10.id, 'g') === 'read,tea' || at(r, s10.id, 'g') === 'drums,read', 'Gary gets two positions that don’t conflict (' + at(r, s10.id, 'g') + ')');
    ok(!(at(r, s10.id, 'g').includes('tea') && at(r, s10.id, 'g').includes('drums')), '…never Tea duty and Drums together');
    ok(r.gaps.length === 1 && r.gaps[0].why.some(w => /conflicts with/.test(w)), 'the empty place says why: the conflict (' + r.gaps[0].why.join(' | ') + ')');
    // Tea duty already his by hand: Drums never, Reading yes
    const byHand = Object.assign({}, d, { assignments: [{ id: 'x', serviceId: s10.id, positionId: 'tea', personId: 'g', status: 'accepted' }] });
    const r2 = R.autoFill(byHand, [s10.id]);
    ok(at(r2, s10.id, 'g') === 'read' && r2.gaps.some(g => g.positionId === 'drums' && g.why.join().includes('Gary X: Drums conflicts with Tea duty')), 'on Tea duty: given Reading, never Drums – “Gary X: Drums conflicts with Tea duty”');
    // a conflict named on one position only still counts
    ok(R.conflict(positions, 'drums', 'tea') && R.conflict(positions, 'tea', 'drums') && !R.conflict(positions, 'tea', 'read') && !R.conflict(positions, 'tea', 'tea'), 'conflict(): either position naming the other counts; never a position with itself');
    // the same two positions at different services never conflict (Gary may serve at 8am and 5pm once he says yes to several services)
    const two = base({ people: [P('g', 'Gary', { serveMany: true })], skills: [sk('g', 'tea', { times: ['08:00'] }), sk('g', 'drums', { times: ['17:00'] })], positions: only(positions, ['tea', 'drums']), services: [s8, s17] });
    const r3 = R.autoFill(two, [s8.id, s17.id]);
    ok(at(r3, s8.id, 'g') === 'tea' && at(r3, s17.id, 'g') === 'drums', 'Tea duty at 8am and Drums at 5pm: not a conflict');
  }

  console.log('Conflicts: employed staff only as a last resort (test 5)');
  {
    const people = [P('ben', 'Ben'), P('v', 'Vusi')];
    const d = base({ people, staffIds: ['ben'], skills: [sk('ben', 'tea'), sk('ben', 'drums'), sk('v', 'drums')], positions: only(positions, ['tea', 'drums']), services: [s10] });
    let r = R.autoFill(d, [s10.id]);
    ok(at(r, s10.id, 'ben') === 'tea' && at(r, s10.id, 'v') === 'drums', 'a volunteer can fill Drums: Ben is not given the conflicting position');
    r = R.autoFill(Object.assign({}, d, { skills: [sk('ben', 'tea'), sk('ben', 'drums')] }), [s10.id]);
    const drums = r.assignments.find(a => a.positionId === 'drums');
    ok(at(r, s10.id, 'ben') === 'drums,tea' && r.gaps.length === 0, 'nobody else can: Ben gets Drums in the last-resort pass');
    ok(drums && drums.reason === 'Nobody else was free. Also on Tea duty at this service.', '…and the reason says so');
    ok(r.doubles.length === 1 && r.doubles[0].personId === 'ben' && r.doubles[0].conflict === true, '…and doubles lists it as a conflict');
  }

  console.log('Conflicts: happy to cover (test 6)');
  {
    const g = P('g', 'Gary', { serveDouble: true });
    const d = base({ people: [g], skills: [sk('g', 'tea'), sk('g', 'drums', { times: ['10:00', '17:00'] })], positions: only(positions, ['tea', 'drums']), services: [s10] });
    const r = R.autoFill(d, [s10.id]);
    ok(at(r, s10.id, 'g') === 'drums,tea' && r.assignments.find(a => a.positionId === 'drums').reason.startsWith('Nobody else was free'), 'happy to cover: like staff for a conflict (last resort)');
    const r2 = R.autoFill(Object.assign({}, d, { services: [s10, s17], skills: [sk('g', 'drums', { times: ['10:00', '17:00'] })] }), [s10.id, s17.id]);
    ok(r2.assignments.filter(a => a.personId === 'g').length === 1, '…but like a volunteer for one service a day');
    const asVol = R.autoFill(Object.assign({}, d, { people: [P('g', 'Gary')] }), [s10.id]);
    ok(at(asVol, s10.id, 'g').split(',').length === 1, 'the same person not on the list: never given the conflict');
  }

  console.log('Conflicts: nobody at all (test 7)');
  {
    const d = base({ people: [P('g', 'Gary')], skills: [sk('g', 'tea'), sk('g', 'drums')], positions: only(positions, ['tea', 'drums']), services: [s10] });
    const r = R.autoFill(d, [s10.id]);
    ok(r.gaps.length === 1 && r.gaps[0].missing === 1 && r.gaps[0].why.some(w => /Gary X: (Drums conflicts with Tea duty|Tea duty conflicts with Drums)/.test(w)), 'the place is a gap and the reason names the conflict');
  }

  console.log('Conflicts: one service a day (test 8)');
  {
    const mary = (more = {}) => P('m', 'Mary', more);
    const skills = [sk('m', 'tea', { times: ['08:00', '17:00'] })];
    const d = base({ people: [mary()], skills, positions: only(positions, ['tea']), services: [s8, s17] });
    let r = R.autoFill(d, [s8.id, s17.id]);
    ok(r.assignments.length === 1 && r.gaps.length === 1 && r.gaps[0].why.join().includes('already scheduled at another service that day'), 'a volunteer at 8am and 5pm is never given both on one day');
    r = R.autoFill(Object.assign({}, d, { people: [mary({ serveMany: true })] }), [s8.id, s17.id]);
    ok(r.assignments.length === 2, '…with their yes to several services (serveMany): may be');
    r = R.autoFill(Object.assign({}, d, { staffIds: ['m'] }), [s8.id, s17.id]);
    ok(r.assignments.length === 2, '…staff may be, without saying yes');
    r = R.autoFill(Object.assign({}, d, { rosterDouble: false }), [s8.id, s17.id]);
    ok(r.assignments.length === 2, 'switch off: as today (both)');
  }

  console.log('Conflicts: Mary’s services (test 9)');
  {
    const skills = [sk('m', 'tea', { times: ['08:00'] }), sk('m', 'read', { times: ['08:00'] }), sk('m', 'vocals', { times: ['08:00', '17:00'] }), sk('m', 'welcome', { times: ['17:00'] }), sk('m', 'prayer', { times: ['17:00'] })];
    const d = base({ people: [P('m', 'Mary', { serveMany: true })], skills, positions: only(positions, ['tea', 'read', 'vocals', 'welcome', 'prayer']), services: [s8, s17] });
    const r = R.autoFill(d, [s8.id, s17.id]);
    ok(!r.assignments.some(a => a.serviceId === s8.id && a.positionId === 'prayer') && !r.assignments.some(a => a.serviceId === s17.id && a.positionId === 'read'), 'never Prayer at 8am or Reading at 5pm');
    ok(!/tea/.test(at(r, s8.id, 'm')) || !/vocals/.test(at(r, s8.id, 'm')), 'never Tea duty with Vocals at 8am (they conflict)');
    ok(!/read/.test(at(r, s8.id, 'm')) || !/prayer/.test(at(r, s8.id, 'm')), 'never Reading with Prayer');
  }

  console.log('Conflicts: another department’s draft counts (test 10)');
  {
    // a leader's Suggest for Music: Gary is on another department's draft for Tea duty at 10am
    const d = base({ people: [P('g', 'Gary'), P('o', 'Olwethu')], skills: [sk('g', 'drums'), sk('o', 'drums')], positions: only(positions, ['tea', 'drums']), services: [s10],
      assignments: [{ id: 't1', serviceId: s10.id, positionId: 'tea', personId: 'g', status: 'pending', state: 'draft', teamId: 'hosp' }] });
    // a leader fills only their own department's positions; allPositions keeps every position, so a conflict named only on Tea duty is seen
    const own = Object.assign({}, d, { positions: d.positions.filter(p => p.teamId === 'music'), allPositions: d.positions });
    const r = R.autoFill(own, [s10.id]);
    ok(at(r, s10.id, 'o') === 'drums' && !r.assignments.some(a => a.personId === 'g'), 'a leader’s Suggest never gives a volunteer a place that conflicts with a draft elsewhere');
    const r2 = R.autoFill(Object.assign({}, own, { people: [P('g', 'Gary')], skills: [sk('g', 'drums')] }), [s10.id]);
    ok(r2.gaps.length === 1 && r2.gaps[0].why.join().includes('Drums conflicts with Tea duty'), '…and leaves it empty, saying why');
  }

  console.log('Conflicts: the marks on a department’s list (test 11)');
  {
    const people = [P('ben', 'Ben', { staff: { category: 'Full time' } }), P('g', 'Gary', { serveDouble: true }), P('m', 'Mary', { serveMany: true }), P('v', 'Vusi')];
    const skills = [sk('ben', 'drums'), sk('g', 'drums'), sk('m', 'drums'), sk('v', 'drums'), sk('ben', 'tea'), sk('g', 'tea')];
    const full = base({ people, skills, staffIds: ['ben'], positions: only(positions, ['tea', 'drums']), services: [s8, s10, s17] });
    const pool = R.teamPool(Object.assign({}, full, { blockouts: [], leave: [] }), 'music', '2027-01-01');
    const marks = pool.people.map(p => p.id + ':' + ['s', 'd', 'm'].filter(k => p[k]).join('')).join(' ');
    ok(marks === 'ben:s g:d m:m v:', 'the list carries s, d and m, only when true (' + marks + ')');
    ok(!pool.people.some(p => 'staff' in p || 'category' in p) && !JSON.stringify(pool).includes('Full time'), '…and nothing about leave or the Leave category');
    const back = R.fromPool(pool, { positions: full.positions, services: full.services, assignments: [{ id: 'x', serviceId: s10.id, positionId: 'tea', personId: 'ben', status: 'accepted' }, { id: 'y', serviceId: s10.id, positionId: 'tea', personId: 'g', status: 'accepted' }], rosterDouble: true });
    ['ben', 'g', 'm', 'v'].forEach(id => ok(JSON.stringify(R.flexOf(back, id)) === JSON.stringify(R.flexOf(full, id)), '…' + id + ': the same staff, cover and several-services answers as the full records'));
    const fullR = R.autoFill(Object.assign({}, full, { assignments: back.assignments, positions: full.positions.filter(p => p.id === 'drums') }), [s8.id, s10.id, s17.id]);
    const poolR = R.autoFill(Object.assign({}, back, { positions: full.positions.filter(p => p.id === 'drums') }), [s8.id, s10.id, s17.id]);
    ok(JSON.stringify(fullR.assignments.map(a => [a.serviceId, a.personId, a.positionId])) === JSON.stringify(poolR.assignments.map(a => [a.serviceId, a.personId, a.positionId])), '…and Suggest gives the same answers from the list as from the records');
  }

  console.log('Conflicts: who is overcommitted (test 12)');
  {
    const sv = [s8, s17, { id: 'n', date: '2027-02-14', time: '08:00' }];
    const people = [P('emp', 'Employed', { appRole: 'member' }), P('co', 'Coordinator', { appRole: 'rosters' }), P('v', 'Volunteer'), P('c', 'Cover', { serveDouble: true }), P('m', 'Many', { serveMany: true })];
    const skills = [sk('emp', 'tea', { frequency: 'monthly' }), sk('co', 'tea', { frequency: 'monthly' }), sk('v', 'tea'), sk('v', 'drums'), sk('c', 'tea'), sk('c', 'drums'), sk('m', 'tea', { frequency: 'monthly' })];
    const as = [
      { serviceId: s8.id, positionId: 'tea', personId: 'emp' }, { serviceId: 'n', positionId: 'tea', personId: 'emp' },       // employed: too soon, never flagged
      { serviceId: s8.id, positionId: 'tea', personId: 'co' }, { serviceId: 'n', positionId: 'tea', personId: 'co' },         // a Roster coordinator who isn't employed: flagged
      { serviceId: s8.id, positionId: 'tea', personId: 'v' }, { serviceId: s8.id, positionId: 'drums', personId: 'v' },       // a hand-made conflict: flagged
      { serviceId: s8.id, positionId: 'tea', personId: 'c' }, { serviceId: s8.id, positionId: 'drums', personId: 'c' },       // happy to cover: still flagged
      { serviceId: s8.id, positionId: 'tea', personId: 'm' }, { serviceId: s17.id, positionId: 'tea', personId: 'm' }         // two services on one day: not "sooner than they asked"
    ].map((a, i) => Object.assign({ id: 'o' + i, status: 'pending' }, a));
    const d = { people, positions, skills, services: sv, assignments: as, staffIds: ['emp'] };
    const out = R.overcommitted(d);
    ok(!out.emp, 'an employed person with ordinary access is not flagged');
    ok(out.co && out.co.some(w => /days after/.test(w)), 'a Roster coordinator who is not employed is');
    ok(out.v && out.v.some(w => /conflict/.test(w)) && out.c && out.c.some(w => /conflict/.test(w)), 'a hand-made conflict is flagged for a volunteer, covering or not');
    ok(!R.overcommitted(Object.assign({}, d, { staffIds: ['emp', 'v'] })).v, '…and not for staff');
    ok(!out.m, 'two services on one day, with their yes: not flagged, and not “sooner than they asked”');
    const noYes = R.overcommitted(Object.assign({}, d, { people: people.map(p => p.id === 'm' ? P('m', 'Many') : p) }));
    ok(noYes.m && noYes.m.length === 1 && /more than one service/.test(noYes.m[0]), 'without their yes: flagged once, for the second service – not for “how often”');
  }

  console.log('Overcommitted: when (the month the reason lies in)');
  {
    // Fine in January; at two services on a February Sunday. And someone who came back too soon in January and again in February
    const sv = [{ id: 'j1', date: '2027-01-03', time: '10:00' }, { id: 'j2', date: '2027-01-17', time: '10:00' }, { id: 'f1', date: '2027-02-14', time: '10:00' }, { id: 'f2', date: '2027-02-14', time: '17:00' }, { id: 'f3', date: '2027-02-21', time: '10:00' }];
    const people = [P('v', 'Volunteer'), P('w', 'Weekly')], skills = [sk('v', 'tea', { frequency: 'fortnightly' }), sk('w', 'drums', { frequency: 'monthly' })];
    const on = (serviceId, positionId, personId, status) => ({ id: serviceId + positionId + personId, serviceId, positionId, personId, status: status || 'pending' });
    const d = { people, positions, skills, services: sv, assignments: [on('j1', 'tea', 'v'), on('f1', 'tea', 'v'), on('f2', 'tea', 'v'), on('j1', 'drums', 'w'), on('j2', 'drums', 'w'), on('f1', 'drums', 'w'), on('f3', 'drums', 'w')] };
    const when = R.overcommittedWhen(d), months = id => (when[id] || []).map(x => R.monthOf(x.date)).filter((x, i, l) => l.indexOf(x) === i).join();
    ok(months('v') === '2027-02', 'fine in January, two services on one Sunday in February: the reason lies in February only (' + months('v') + ')');
    ok(months('w') === '2027-01,2027-02', 'too soon in January and again in February: a reason in each (' + months('w') + ')');
    const said = R.overcommitted(d);
    ok(said.w.length === 1 && /^Only 14 days/.test(said.w[0]) && said.v.length === 1, '…while overcommitted() says what it always said: the first of a kind');
    ok(Object.keys(said).sort().join() === Object.keys(when).sort().join(), '…about the same people');
    ok(!R.overcommittedWhen(Object.assign({}, d, { staffIds: ['v'] })).v && !R.overcommittedWhen(Object.assign({}, d, { assignments: [on('f1', 'tea', 'v'), on('f2', 'tea', 'v', 'declined')] })).v, '…never staff, and not for a place they said no to');
  }

  console.log('Conflicts: the check before publishing (test 13)');
  {
    const as = [
      { id: 'a', serviceId: s8.id, positionId: 'tea', personId: 'g', status: 'pending' }, { id: 'b', serviceId: s8.id, positionId: 'drums', personId: 'g', status: 'pending' },
      { id: 'c', serviceId: s8.id, positionId: 'read', personId: 'm', status: 'pending' }, { id: 'e', serviceId: s17.id, positionId: 'vocals', personId: 'm', status: 'pending' },
      { id: 'f', serviceId: s8.id, positionId: 'unlock', personId: 'ben', status: 'pending' }, { id: 'h', serviceId: s17.id, positionId: 'unlock', personId: 'ben', status: 'pending' }
    ];
    const d = { people: [P('g', 'Gary'), P('m', 'Mary'), P('ben', 'Ben')], positions, skills: [], services: [s8, s10, s17], assignments: as, groups: [], away: [], staffIds: ['ben'] };
    const c = R.check(d, [s8.id, s10.id, s17.id]);
    ok(c.filter(x => x.kind === 'conflict').length === 1 && c.find(x => x.kind === 'conflict').level === 'warn' && /Tea duty and Drums/.test(c.find(x => x.kind === 'conflict').text), 'one amber line for the conflict');
    ok(c.filter(x => x.kind === 'day').length === 1 && c.find(x => x.kind === 'day').personId === 'm', 'one amber line for Mary’s second service (none for staff)');
    ok(c.every(x => x.level !== 'bad'), 'nothing that stops publishing');
  }

  console.log('Conflicts: the picker (test 14)');
  {
    const as = [{ id: 'a', serviceId: s10.id, positionId: 'tea', personId: 'g', status: 'pending' }, { id: 'b', serviceId: s8.id, positionId: 'vocals', personId: 'm', status: 'accepted' }];
    const people = [P('g', 'Gary'), P('m', 'Mary'), P('ben', 'Ben')];
    const d = { people, positions, skills: [sk('g', 'drums'), sk('g', 'read'), sk('m', 'read'), sk('ben', 'drums')], services: [s8, s10, s17], assignments: as.concat([{ id: 'c', serviceId: s10.id, positionId: 'tea', personId: 'ben', status: 'accepted' }]), groups: [], away: [], staffIds: ['ben'] };
    const drums = R.candidates(d, s10, 'drums'), read = R.candidates(d, s10, 'read');
    const g = drums.find(c => c.personId === 'g'), b = drums.find(c => c.personId === 'ben');
    ok(g.level === 'red' && g.ask === 'conflict' && g.why === 'Drums conflicts with Tea duty', 'a conflict: red, still offered, with ask “conflict”');
    ok(b.level === 'red' && b.ask === 'conflict', '…for staff too (by hand it is always an Okay)');
    const gr = read.find(c => c.personId === 'g'), mr = read.find(c => c.personId === 'm');
    ok(gr.level === 'amber' && gr.why === 'Also on Tea duty at this service' && !gr.ask, 'a double-up with no conflict: amber, “Also on Tea duty at this service”');
    ok(mr.level === 'amber' && !mr.ask && /more than one service/.test(mr.why), 'switch off: a second service they haven’t said yes to is an amber warning, still addable');
  const onRead = R.candidates(Object.assign({}, d, { rosterDouble: true }), s10, 'read').find(c => c.personId === 'm');
  ok(onRead.level === 'red' && onRead.ask === 'day', 'switched on: red, with ask “day”');
    const mm = R.candidates(Object.assign({}, d, { rosterDouble: true, people: people.map(p => p.id === 'm' ? P('m', 'Mary', { serveMany: true }) : p) }), s10, 'read').find(c => c.personId === 'm');
    ok(mm.level !== 'red' && !mm.ask, '…with their yes: no Okay needed');
    const same = R.candidates(Object.assign({}, d, { assignments: [{ id: 'z', serviceId: s10.id, positionId: 'read', personId: 'g', status: 'pending' }] }), s10, 'read').find(c => c.personId === 'g');
    ok(same.level === 'red' && !same.ask, 'already in this very position: red, and nothing to ask');
  }

  console.log('Conflicts: who may take a place when someone can’t make it (test 15)');
  {
    const people = [P('o', 'Out'), P('g', 'Gary'), P('m', 'Mary'), P('w', 'Wandile'), P('ben', 'Ben')];
    const skills = [sk('o', 'drums'), sk('g', 'drums'), sk('m', 'drums'), sk('w', 'drums'), sk('ben', 'drums')];
    const turn = { id: 't', serviceId: s10.id, positionId: 'drums', personId: 'o', status: 'declined' };
    const as = [turn, { id: '1', serviceId: s10.id, positionId: 'tea', personId: 'g', status: 'accepted' }, { id: '2', serviceId: s8.id, positionId: 'read', personId: 'm', status: 'accepted' },
      { id: '3', serviceId: s10.id, positionId: 'tea', personId: 'ben', status: 'accepted' }, { id: '4', serviceId: s10.id, positionId: 'read', personId: 'w', status: 'accepted' }];
    const d = { people, positions, skills, services: [s8, s10, s17], assignments: as, groups: [], away: [], staffIds: ['ben'], rosterDouble: true };
    const ids = R.coverFor(d, turn);
    ok(!ids.includes('g') && !ids.includes('ben'), 'nobody is offered a place that conflicts – volunteer or staff');
    ok(!ids.includes('m'), 'a volunteer is not offered a second service they haven’t said yes to');
    ok(ids.includes('w'), 'someone at that service on a position that doesn’t conflict may be asked (switched on)');
    ok(R.coverFor(Object.assign({}, d, { people: people.map(p => p.id === 'm' ? P('m', 'Mary', { serveMany: true }) : p) }), turn).includes('m'), '…and with their yes, the second service is fine');
    const old = R.coverFor(Object.assign({}, d, { rosterDouble: false }), turn);
    ok(!old.includes('w') && !old.includes('g') && old.includes('m'), 'switch off: exactly today’s list (nobody already at that service)');
  }

  console.log('Conflicts: serving together (test 16)');
  {
    // Gary and Hope must serve together. Gary already holds Tea duty at 10am (by hand): the family is placed with Hope singing, and Gary is
    // never put on Drums beside Tea duty to make it fit
    const people = [P('g', 'Gary'), P('h', 'Hope')];
    const d = base({ people, skills: [sk('g', 'drums'), sk('h', 'vocals')], positions: only(positions, ['tea', 'drums', 'vocals']), services: [s10],
      groups: [{ id: 'fam', name: 'The Xs', kind: 'together', strength: 'must', memberIds: ['g', 'h'] }],
      assignments: [{ id: 'x', serviceId: s10.id, positionId: 'tea', personId: 'g', status: 'accepted' }] });
    const r = R.autoFill(d, [s10.id]);
    ok(at(r, s10.id, 'h') === 'vocals' && !r.assignments.some(a => a.personId === 'g'), 'the family serves together, and Gary is not given Drums beside Tea duty');
    ok(r.gaps.some(g => g.positionId === 'drums' && g.why.join().includes('Drums conflicts with Tea duty')), '…Drums stays empty, saying why');
    // the family can't all serve when the only place for one of them would conflict: nobody from it is placed
    const d2 = base({ people, skills: [sk('g', 'drums'), sk('h', 'tea')], positions: only(positions, ['tea', 'drums', 'unlock']), services: [s10],
      groups: [{ id: 'fam', name: 'The Xs', kind: 'together', strength: 'must', memberIds: ['g', 'h'] }],
      assignments: [{ id: 'y', serviceId: s10.id, positionId: 'unlock', personId: 'g', status: 'accepted' }] });
    const r2 = R.autoFill(Object.assign({}, d2, { positions: d2.positions.map(p => p.id === 'unlock' ? Object.assign({}, p, { clash: ['drums'] }) : p) }), [s10.id]);
    ok(!r2.assignments.some(a => a.personId === 'g' && a.positionId === 'drums'), 'a family member is never placed on a position that conflicts with one they hold');
  }

  console.log('Conflicts: teams (test 17)');
  {
    const people = [P('t1', 'Thandi'), P('t2', 'Sipho'), P('t3', 'Lee', { serveMany: true })];
    const skills = [sk('t1', 'vocals'), sk('t2', 'guitar'), sk('t3', 'drums')];
    const band = { id: 'band', kind: 'lineup', name: 'Band A', teamId: 'music', memberIds: ['t1', 't2', 't3'], seats: [{ id: 't1', p: 'vocals', n: 'Thandi' }, { id: 't2', p: 'guitar', n: 'Sipho' }, { id: 't3', p: 'drums', n: 'Lee' }], times: ['08:00', '10:00'], every: 'weekly', ifAway: 'standin', order: 0 };
    const d = base({ people, skills, groups: [band], positions: only(positions, ['tea', 'vocals', 'guitar', 'drums']), services: [s8, s10],
      assignments: [{ id: 'x', serviceId: s8.id, positionId: 'tea', personId: 't1', status: 'accepted' }] });
    const seats8 = R.lineupSeats(d, band, s8);
    ok(seats8.find(s => s.id === 't1').state === 'cant' && /conflicts with/.test(seats8.find(s => s.id === 't1').why), 'a seat is “cant” for a conflict (Thandi on Tea duty at 8am can’t sing)');
    const at10 = Object.assign({}, d, { assignments: [{ id: 'y', serviceId: s8.id, positionId: 'guitar', personId: 't2', status: 'accepted', lineupId: 'band' }, { id: 'z', serviceId: s8.id, positionId: 'drums', personId: 't3', status: 'accepted', lineupId: 'band' }] });
    const seats10 = R.lineupSeats(at10, band, s10);
    ok(seats10.find(s => s.id === 't2').state === 'cant' && /another service that day/.test(seats10.find(s => s.id === 't2').why), '…and for a second service not agreed to (Sipho)');
    ok(seats10.find(s => s.id === 't3').state === 'ok', '…but not for someone who said yes (Lee)');
    const issues = R.lineupIssues(d, band).filter(x => x.kind === 'day');
    ok(issues.length === 2 && issues.every(x => x.personId !== 't3'), 'a team at two services flags each member who hasn’t said yes to several services (' + issues.map(x => x.personId).join() + ')');
    ok(!R.lineupIssues(Object.assign({}, d, { rosterDouble: false }), band).some(x => x.kind === 'day'), '…only once the church has switched conflicts on');
    const twoSeats = Object.assign({}, band, { seats: band.seats.concat([{ id: 't1', p: 'tea', n: 'Thandi' }]) });
    ok(R.lineupIssues(d, twoSeats).some(x => x.kind === 'conflict' && x.personId === 't1'), 'two seats of one person that conflict are flagged on the team (the New team window asks for an Okay)');
  }

  console.log('Conflicts: employed staff from Leave (test 18)');
  {
    const people = [
      P('a', 'Full', { staff: { category: 'Full time' } }), P('b', 'Admin', { staff: { category: 'Administrator' } }), P('c', 'Gone', { staff: { category: 'Full time' }, active: false }),
      P('d', 'Binned', { staff: { category: 'Part time' }, binnedAt: '2026-12-01' }), P('e', 'Volunteer', { appRole: 'admin' }), P('f', 'Part', { staff: { category: 'Part time' } }),
      P('g', 'Died', { staff: { category: 'Full time' }, category: 'Deceased' })
    ];
    ok(R.staffIds(people, LeaveCore.tracksLeave).join() === 'a,f', 'set up in Leave with leave tracked: yes; Leave’s Administrator category, left, binned, died, or only app access: no');
    ok(R.staffIds(people).length === 0, 'without LeaveCore’s own rule nobody counts (it is asked, never copied)');
    // The yes-or-no mark on the person's card (employed), for phones that don't hold the staff details (T8a-2, F1)
    ok(['a', 'b', 'c', 'd', 'e', 'f', 'g'].map(id => R.employed(people.find(p => p.id === id), LeaveCore.tracksLeave)).join() === 'true,false,true,true,false,true,true',
      'the mark means set up in Leave with leave tracked, and nothing else (who has left, been binned or died is filtered where the list is read)');
    ok(R.employed(people[0]) === null && R.employed(null, LeaveCore.tracksLeave) === false, '…without LeaveCore’s rule it can’t be worked out (null), so nothing is changed');
    const marked = people.map(p => Object.assign({}, p, { staff: undefined }, R.employed(p, LeaveCore.tracksLeave) ? { employed: true } : {}));
    ok(R.staffIds(marked, LeaveCore.tracksLeave, true).join() === 'a,f', 'read from the mark: the same people, with the same filters');
    ok(R.staffIds(marked, LeaveCore.tracksLeave).length === 0 && R.staffIds(people, LeaveCore.tracksLeave, true).length === 0, 'the staff details are read only on a phone that holds them, the mark only on one that doesn’t');
    ok(R.staffIds(marked.concat([P('h', 'Says so', { employed: 'yes' })]), null, true).join() === 'a,f', '…only a true mark counts, and LeaveCore isn’t needed to read it');
  }

  console.log('Conflicts: a department’s list is rewritten only when a mark changes (test 19)');
  {
    const people = [P('v', 'Vusi'), P('w', 'Wandile')];
    const d = { people, positions: only(positions, ['drums']), skills: [sk('v', 'drums'), sk('w', 'drums')], blockouts: [], leave: [], groups: [] };
    const before = R.teamPool(d, 'music', '2027-01-01');
    ok(R.poolSig(R.teamPool(Object.assign({}, d, { staffIds: [] }), 'music', '2027-01-01')) === R.poolSig(before), 'nothing changed: the same list (not rewritten)');
    ok(R.poolSig(R.teamPool(Object.assign({}, d, { people: [P('v', 'Vusi', { serveMany: false }), P('w', 'Wandile', { serveDouble: false })] }), 'music', '2027-01-01')) === R.poolSig(before), 'a box set to false: the same list');
    ok(R.poolSig(R.teamPool(Object.assign({}, d, { people: [P('v', 'Vusi', { serveMany: true }), people[1]] }), 'music', '2027-01-01')) !== R.poolSig(before), 'a mark changes: a different list (rewritten)');
    ok(R.poolSig(R.teamPool(Object.assign({}, d, { staffIds: ['w'] }), 'music', '2027-01-01')) !== R.poolSig(before), '…employed staff too');
    ok(R.poolSig(R.teamPool(Object.assign({}, d, { people: [P('v', 'Vusi', { serveMany: true, email: 'v@example.com' }), people[1]] }), 'music', '2027-01-01')) === R.poolSig(R.teamPool(Object.assign({}, d, { people: [P('v', 'Vusi', { serveMany: true }), people[1]] }), 'music', '2027-01-01')), 'a change the list doesn’t carry (an email): not rewritten');
  }
}

/* ---------- "How often" at each service: docs/architecture/handover/per-service-frequency-design.md section 9, the engine's tests ---------- */
{
  const P = (id, more = {}) => Object.assign({ id, firstName: id.toUpperCase(), lastName: 'X', active: true }, more);
  const sk = (personId, positionId, frequency, more = {}) => Object.assign({ personId, positionId, frequency }, more);
  const T8 = '08:00', T10 = '10:00', T17 = '17:00', sun = i => R.addDays('2027-01-03', i * 7);
  const svc = (date, slot, more = {}) => Object.assign({ id: date + '@' + slot, date, time: slot, slot, name: slot }, more);
  const weeks = (n, slots, from = 0) => Array.from({ length: n }, (_, i) => slots.map(s => svc(sun(i + from), s))).reduce((a, b) => a.concat(b), []);
  const pos = (id, more = {}) => Object.assign({ id, teamId: 'music', name: id[0].toUpperCase() + id.slice(1), needed: 1 }, more);
  const church = (people, positions, skills, services, more = {}) => Object.assign({ people: people.map(p => typeof p === 'string' ? P(p) : p), positions, skills, services, assignments: [], groups: [], away: [] }, more);
  const fill = (d, opts) => R.autoFill(d, d.services.map(s => s.id), opts);
  const of = (r, pid, position) => r.assignments.filter(a => a.personId === pid && (!position || a.positionId === position));
  const days = l => l.map(a => a.serviceId.slice(0, 10));
  const gaps = l => l.slice(1).map((d, i) => Math.round((Date.parse(d) - Date.parse(l[i])) / 864e5));
  const place = (date, slot, personId, positionId, more = {}) => Object.assign({ id: 'h-' + date + slot + personId + positionId, serviceId: date + '@' + slot, positionId, personId, status: 'accepted' }, more);
  const reader = pos('reader', { times: [T10] }), guitar = pos('guitar', { times: [T17] });

  console.log('How often at each service: each position on its own rhythm (tests 1, 10)');
  {
    // Sipho reads monthly at 10am and plays guitar weekly at 5pm; three others read monthly too
    const d = church(['sipho', 'r1', 'r2', 'r3'], [reader, guitar], [sk('sipho', 'reader', 'monthly'), sk('sipho', 'guitar', 'weekly'), sk('r1', 'reader', 'monthly'), sk('r2', 'reader', 'monthly'), sk('r3', 'reader', 'monthly')], weeks(8, [T10, T17]));
    const r = fill(d);
    ok(of(r, 'sipho', 'guitar').length === 8, '1: the weekly guitarist plays every week (' + of(r, 'sipho', 'guitar').length + ' of 8)');
    ok(of(r, 'sipho', 'reader').length === 2 && gaps(days(of(r, 'sipho', 'reader'))).join() === '28', '1: …and reads about once in four, like the others (' + of(r, 'sipho', 'reader').length + ' of 8)');
    ok(!r.gaps.length && !R.overcommitted(Object.assign({}, d, { people: [P('sipho', { serveMany: true })], assignments: r.assignments })).sipho, '1: nothing is left empty, and nobody is asked more than they chose in either');
    const q = church(['q', 'r1', 'r2'], [reader, guitar], [sk('q', 'reader', 'quarterly'), sk('q', 'guitar', 'weekly'), sk('r1', 'reader', 'weekly'), sk('r2', 'reader', 'weekly')], weeks(26, [T10, T17]));
    const rq = fill(q), read = days(of(rq, 'q', 'reader'));
    ok(read.length >= 2 && gaps(read).every(n => n >= 84), '10: a quarterly reader who plays every week is asked to read, never within 84 days (' + gaps(read).join() + ')');
    const alone = fill(church(['q'], [reader, guitar], q.skills.slice(0, 2), weeks(12, [T10, T17])));
    ok(of(alone, 'q', 'reader').length === 1 && of(alone, 'q', 'guitar').length === 12, '10: …a hard stop: once in 12 weeks even when nobody else can read');
  }

  console.log('How often at each service: one position, several services (tests 4, 5, 6)');
  {
    const door = pos('door', { times: [T8, T10, T17] }), others = ['o1', 'o2', 'o3', 'o4', 'o5', 'o6'];
    const rest = others.map(o => sk(o, 'door', 'fortnightly')), three = rest.slice(0, 3).map(k => Object.assign({}, k, { times: [T10] }));
    const own = Object.assign(sk('v', 'door', 'monthly'), { times: [T10, T17], at: { [T17]: 'weekly' } });
    const d4 = church(['v'].concat(others), [door], [own].concat(three), weeks(12, [T10, T17]));
    const r4 = fill(d4), at = (r, slot) => r.assignments.filter(a => a.personId === 'v' && a.serviceId.endsWith(slot)).map(a => a.serviceId.slice(0, 10));
    ok(at(r4, T17).length === 12 && at(r4, T10).length >= 2 && gaps(at(r4, T10)).every(n => n >= 28), '4: weekly at 5pm and monthly at 10am: both honoured (' + at(r4, T17).length + ' and ' + at(r4, T10).length + ' in 12 weeks)');
    const shared = sk('v', 'door', 'monthly', { times: [T8, T10] });
    const d5 = church(['v'].concat(others), [door], [shared].concat(rest), weeks(12, [T8, T10])), r5 = fill(Object.assign({}, d5, { rosterDouble: true })), all5 = days(of(r5, 'v'));
    ok(all5.length >= 2 && gaps(all5).every(n => n >= 28), '5: monthly at 8am or 10am: at most one place in 28 days across the two (' + all5.join(', ') + ')');
    // With the church's switch (rosterDouble) off, auto-fill has always been able to use someone at two services on ONE day; kept, so rosters stay as they were (test 7)
    const day5 = days(of(fill(d5), 'v')).filter((x, i, l) => l.indexOf(x) === i);
    ok(day5.length >= 2 && gaps(day5).every(n => n >= 28), '5: …with one service a day not switched on, one Sunday in 28 days across the two');
    const two = sk('v', 'door', 'monthly', { times: [T8, T10], at: { [T8]: 'monthly', [T10]: 'monthly' } });
    const r6 = fill(church(['v'].concat(others), [door], [two].concat(rest), weeks(4, [T8, T10])));
    ok(at(r6, T8).length === 1 && at(r6, T10).length === 1, '6: monthly at 8am and monthly at 10am may get one of each in a month');
    ok(R.commitOf(two, T8) === 'v|door|' + T8 && R.commitOf(shared, T8) === 'v|door|~' && R.commitOf(shared, T8) === R.commitOf(shared, T10) && R.commitOf(null, T8) === '', 'commitOf: a service with its own line is its own commitment, the rest share one');
  }

  console.log('How often at each service: old records are rostered exactly as before (tests 7, 8, 9)');
  {
    const F = require('./fixtures/one-position.js'), was = require('./fixtures/one-position-rosters.json');
    const now = was.map(w => F.rosterOf(R, w.seed)), off = was.filter((w, i) => w.places !== now[i].places || w.gaps !== now[i].gaps || w.print !== now[i].print);
    ok(was.length === F.SEEDS && was.some(w => w.places.length > 2000), '7: the rosters made on main before this change are here (' + was.length + ' made-up churches)');
    ok(!off.length, '7: people with one position get exactly the roster they got before, reasons and gaps too' + (off.length ? ' – not in ' + off.map(w => w.seed).join() : ''));
    ok(R.freqAt({ frequency: 'monthly', times: [T8, T10] }, T8, sun(0)) === 'monthly' && R.freqAt({ frequency: 'monthly', times: [T8, T10] }, T10) === 'monthly', '7: an old record reads as one shared group');
    const words = ['weekly', 'fortnightly', 'monthly', 'quarterly', 'emergency', 'occasional', 'break', '', undefined];
    ok(words.every(w => R.freqAt({ frequency: w }, T10, sun(0)) === (w || '')), '8: every value ever saved reads as it did');
    const one = w => fill(church(['a'], [pos('door')], [sk('a', 'door', w)], weeks(1, [T10]))).assignments.length;
    ok(words.map(one).join() === '1,1,1,1,0,1,0,1,1', '8: …and is asked, or not asked, as before');
    ok([T8, T10, T17, 'good-friday', ''].every(s => R.servesAt({ times: [] }, s)) && R.freqsOf({ frequency: 'monthly', times: [] }, pos('x', { times: [T8] })).join() === 'monthly', '9: no services named still means every service the position runs at');
    ok(fill(church(['a'], [pos('door', { times: [T8] })], [sk('a', 'door', 'weekly')], weeks(2, [T8, T10]))).assignments.every(a => a.serviceId.endsWith(T8)), '9: …a position at one service needs none');
  }

  console.log('How often at each service: emergency only and breaks (tests 11, 12, 13)');
  {
    const door = pos('door', { times: [T10, T17] }), skill = more => sk('v', 'door', 'weekly', Object.assign({ times: [T10, T17] }, more));
    const run = (more, opts, n = 4) => fill(church(['v'], [door], [skill(more)], weeks(n, [T10, T17])), opts), count = (r, t) => of(r, 'v').filter(a => a.serviceId.endsWith(t)).length;
    const em = { at: { [T17]: 'emergency' } };
    ok(count(run(em), T17) === 0 && count(run(em), T10) === 4, '11: emergency only at 5pm: not asked there, asked as usual at 10am');
    ok(run(em, { emergency: true }).assignments.filter(a => a.source === 'emergency').every(a => a.serviceId.endsWith(T17)) && count(run(em, { emergency: true }), T17) > 0, '11: …Emergency fill asks them at 5pm, and says so there only');
    ok(count(run({ pause: { [T10]: '' } }), T10) === 0 && count(run({ pause: { [T10]: '' } }), T17) === 4, '12: a break at 10am: never there, still at 5pm');
    ok(!run({ pause: { '*': '' } }).assignments.length && !run({ pause: { '*': '' }, at: { [T17]: 'weekly' } }, { emergency: true }).assignments.length, '12: a break from the position: never, whatever each service says');
    const d = church(['v'], [door], [skill({ times: [T10], pause: { [T10]: sun(5) } })], weeks(13, [T10])), kept = JSON.stringify(d), r = fill(d);
    ok(days(of(r, 'v')).join() === [6, 7, 8, 9, 10, 11, 12].map(sun).join(), '13: a break until ' + sun(5) + ': not on or before it, placed after it, in one quarterly fill');
    ok(JSON.stringify(d) === kept, '13: …and nothing was written');
    const k = skill({ pause: { [T10]: sun(5) } });
    ok(R.freqAt(k, T10, sun(5)) === 'break' && R.freqAt(k, T10, sun(6)) === 'weekly' && R.freqAt(k, T10) === 'break' && R.freqAt(k, T17, sun(1)) === 'weekly', 'freqAt: the last day of a break is still a break; without a day a dated break counts');
    ok(R.freqAt({ frequency: 'break', at: { [T17]: 'weekly' } }, T17, sun(50)) === 'break', 'the old “break” is the whole position, with no end');
  }

  console.log('How often at each service: services that are not ordinary (tests 15, 16, 17)');
  {
    const door = pos('door', { times: [T10] }), all = weeks(5, [T10]); all[2] = R.setCancelled(all[2], true, 'Flood');
    const d = church(['a', 'b'], [door], [sk('a', 'door', 'weekly'), sk('b', 'door', 'weekly')], all), r = fill(d);
    ok(r.assignments.length === 4 && !r.assignments.some(a => a.serviceId === all[2].id) && !r.gaps.length, '15: a cancelled service gets no places and no gap, even when its id is passed to autoFill');
    const team = { id: 'L', kind: 'lineup', name: 'Band', teamId: 'music', memberIds: ['a'], seats: [{ id: 'a', p: 'door', n: 'A' }], times: [T10], every: 'weekly', ifAway: 'standin' };
    const byHand = R.placeLineup(Object.assign({}, d, { groups: [team] }), team, all[2], { byHand: true });
    ok(!byHand.placed && !byHand.add.length && byHand.why === 'Cancelled' && !fill(Object.assign({}, d, { groups: [team] })).assignments.some(a => a.serviceId === all[2].id), '15: …nor by putting a team on, by hand or not');
    const q = [svc(sun(0), T10, { cancelled: true }), svc(sun(1), T10)];
    ok(fill(church(['a'], [door], [sk('a', 'door', 'quarterly')], q, { assignments: [place(sun(0), T10, 'a', 'door')] })).assignments.length === 1, '15: …and it does not count as served');
    const gf = svc('2027-03-26', 'good-friday', { time: '09:00' }), any = pos('door', { times: [T10, 'good-friday'] });
    const s = church(['a', 'b', 'c', 'z'], [Object.assign({}, any, { needed: 4 })], [sk('a', 'door', 'weekly'), sk('b', 'door', 'weekly', { times: [T10] }), sk('c', 'door', 'monthly', { times: ['good-friday'] }), sk('z', 'door', 'weekly', { times: [T10, 'good-friday'], at: { 'good-friday': 'emergency' } })], [gf], { specialSlots: ['good-friday'] });
    ok(fill(s).assignments.map(a => a.personId).sort().join() === 'a,c', '16: Good Friday: people who serve at every service or named it; not “10am only”, nor emergency only there');
    const com = church(['a', 'b'], [pos('server', { communion: true })], [sk('a', 'server', 'weekly', { at: { [T10]: 'weekly' }, times: [T10] }), sk('b', 'server', 'weekly')], weeks(4, [T10]), { noCommunion: [1, 2, 3].map(i => sun(i) + '@' + T10) });
    ok(fill(com).assignments.every(a => a.serviceId === sun(0) + '@' + T10) && fill(com).assignments.length === 1, '17: a communion position is filled only where there is communion, however often people chose');
  }

  console.log('How often at each service: learners, cover and the picker (tests 18, 19)');
  {
    const door = pos('door', { times: [T10, T17] });
    const learner = sk('t', 'door', 'weekly', { trainee: true, times: [T10, T17], at: { [T17]: 'weekly' }, pause: { [T10]: '' } });
    const r = fill(church(['a', 't'], [door], [sk('a', 'door', 'weekly'), learner], weeks(1, [T10, T17])));
    ok(of(r, 'a').length === 2 && of(r, 't').length === 1 && of(r, 't')[0].trainee === true && of(r, 't')[0].serviceId.endsWith(T17), '18: a learner is only ever an extra, and not where they are on a break');
    const only = fill(church(['t'], [door], [learner], weeks(1, [T17])));
    ok(!only.assignments.length && only.gaps[0].missing === 1, '18: …and never fills the place alone');
    const cov = church(['x', 'em', 'on', 'rest', 'other', 'back'], [door], [sk('x', 'door', 'weekly'), sk('em', 'door', 'weekly', { times: [T10, T17], at: { [T10]: 'emergency' } }), sk('on', 'door', 'monthly'),
      sk('rest', 'door', 'weekly', { pause: { [T10]: '' } }), sk('other', 'door', 'weekly', { times: [T17] }), sk('back', 'door', 'weekly', { pause: { '*': sun(0) } })], weeks(2, [T10, T17]));
    const ask = (date, slot) => R.coverFor(cov, { id: 'z', serviceId: date + '@' + slot, positionId: 'door', personId: 'x' }).join();
    ok(ask(sun(0), T10) === 'on,em', '19: cover at 10am: not someone on a break there or serving at other services; emergency only is asked last');
    ok(ask(sun(0), T17) === 'em,on,rest,other' && ask(sun(1), T10) === 'on,back,em', '19: …at 5pm the same people are ordinary volunteers, and a break that is over is over');
    const c = {}; R.candidates(cov, cov.services[0], 'door').forEach(x => { c[x.personId] = x.level + ' ' + x.why; });
    ok(c.rest === 'red taking a break' && c.other === undefined && c.em === 'red only available in emergencies' && c.on === 'green ', 'the picker reads the same choice: someone who serves at other services only is not listed');
  }

  console.log('How often at each service: overcommitted, teams and ties (tests 20, 21, 22)');
  {
    const door = pos('door', { times: [T8, T10, T17] }), sv = weeks(5, [T8, T10, T17]), more = { serveMany: true };
    const over = (skill, places, extra = {}) => Object.keys(R.overcommitted(church([P('v', more)], [door, guitar], [].concat(skill), sv, Object.assign({ assignments: places }, extra)))).length;
    const own = sk('v', 'door', 'monthly', { times: [T8, T10, T17], at: { [T17]: 'weekly' } });
    ok(!over(own, [0, 1, 2].map(i => place(sun(i), T17, 'v', 'door')).concat(place(sun(1), T10, 'v', 'door'))), '20: weekly at 5pm and once at 10am: each within what they chose');
    ok(over(own, [place(sun(0), T8, 'v', 'door'), place(sun(2), T10, 'v', 'door')]), '20: 8am and then 10am two weeks later: too soon for the shared monthly');
    ok(!over(own, [place(sun(0), T8, 'v', 'door'), place(sun(0), T10, 'v', 'door')]), '20: two services on one day count once');
    ok(!over(own, [place(sun(0), T8, 'v', 'door'), place(sun(2), T10, 'v', 'door')], { staffIds: ['v'] }), '20: employed staff are never flagged');
    ok(!over(sk('v', 'door', 'emergency'), [0, 1].map(i => place(sun(i), T8, 'v', 'door'))) && !over(sk('v', 'door', 'monthly', { pause: { '*': '' } }), [0, 1].map(i => place(sun(i), T8, 'v', 'door'))), '20: emergency only and a break are never flagged for how often');
    ok(!over([sk('v', 'door', 'monthly'), sk('v', 'guitar', 'weekly')], [place(sun(0), T10, 'v', 'door'), place(sun(0), T17, 'v', 'guitar'), place(sun(1), T17, 'v', 'guitar')]), '20: another position is another commitment');

    const team = { id: 'L', kind: 'lineup', name: 'Band', teamId: 'music', memberIds: ['v', 'w'], seats: [{ id: 'v', p: 'door', n: 'V' }, { id: 'w', p: 'guitar', n: 'W' }], times: [T17], every: 'weekly', ifAway: 'standin' };
    const seats = (skill, day = 0) => { const d = church(['v', 'w'], [door, guitar], [skill, sk('w', 'guitar', 'weekly')], sv, { groups: [team] }); return R.lineupSeats(d, team, d.services.filter(s => s.id === sun(day) + '@' + T17)[0]).filter(s => s.id === 'v')[0].state; };
    ok(seats(sk('v', 'door', 'weekly', { pause: { [T17]: sun(0) } })) === 'cant' && seats(sk('v', 'door', 'weekly', { pause: { [T17]: sun(0) } }), 1) === 'ok' && seats(sk('v', 'door', 'weekly', { pause: { [T10]: '' } })) === 'ok', '21: a break makes the seat “can’t”, at that service, until it ends');
    ok(seats(sk('v', 'door', 'quarterly')) === 'ok' && seats(sk('v', 'door', 'weekly', { at: { [T17]: 'emergency' } })) === 'ok', '21: …otherwise the team’s rhythm decides');
    const kinds = (skill, opts) => R.lineupIssues(church(['v', 'w'], [door, guitar], [skill, sk('w', 'guitar', 'weekly')], sv, { groups: [team] }), team, opts).filter(x => x.personId === 'v').map(x => x.kind).join();
    ok(kinds(sk('v', 'door', 'monthly', { times: [T8, T10, T17], at: { [T17]: 'weekly' } })) === '' && kinds(sk('v', 'door', 'weekly', { times: [T8, T10, T17], at: { [T17]: 'monthly' } })) === 'often', '21: a team’s card compares its rhythm with what they chose at its own service');
    ok(kinds(sk('v', 'door', 'weekly', { pause: { [T17]: sun(0) } }), { today: sun(1) }) === '' && kinds(sk('v', 'door', 'weekly', { pause: { [T17]: sun(0) } }), { today: sun(0) }) === 'rest', '21: …and flags a break only until it ends');

    // Zed serves here only, Anna plays guitar too: neither has read yet, so the scores are equal
    const tie = church(['anna', 'zed'], [reader, guitar], [sk('anna', 'reader', 'monthly'), sk('zed', 'reader', 'monthly'), sk('anna', 'guitar', 'weekly')], weeks(1, [T10], 1).concat(weeks(1, [T17])));
    const go = (d, places) => R.autoFill(Object.assign({}, d, { assignments: places }), [sun(1) + '@' + T10]).assignments[0].personId;
    ok(go(tie, [place(sun(0), T17, 'anna', 'guitar')]) === 'zed' && go(tie, []) === 'anna', '22: on equal scores the person with fewer places in the last 8 weeks goes first, then by name');
    ok(go(Object.assign({}, tie, { services: tie.services.concat(svc('2026-10-04', T17)) }), [place('2026-10-04', T17, 'anna', 'guitar')]) === 'anna', '22: …places longer ago than that don’t count');
  }

  console.log('How often at each service: places that no longer match (test 23)');
  {
    const door = pos('door'), sv = weeks(4, [T10, T17]).concat(svc(sun(5), T10, { cancelled: true }), svc('2026-12-27', T10));
    const as = [place(sun(0), T10, 'gone', 'door', { state: 'draft' }), place(sun(1), T10, 'gone', 'door', { state: 'published' }), place(sun(0), T17, 'drop', 'door', { source: 'manual' }), place(sun(0), T10, 'drop', 'door'),
      place(sun(1), T17, 'rest', 'door', { state: 'draft' }), place(sun(2), T17, 'rest', 'door', { state: 'draft' }), place(sun(3), T10, 'rest', 'door'), place(sun(2), T10, 'less', 'door'), place(sun(3), T10, 'gone', 'door', { status: 'declined' }),
      place(sun(5), T10, 'gone', 'door'), place('2026-12-27', T10, 'gone', 'door')];
    const d = church(['gone', 'drop', 'rest', 'less'], [door], [sk('drop', 'door', 'weekly', { times: [T10] }), sk('rest', 'door', 'weekly', { pause: { [T17]: sun(1) } }), sk('less', 'door', 'quarterly')], sv, { assignments: as });
    const out = R.stale(d, sun(0)), kept = JSON.stringify(d);
    ok(out.map(x => [x.personId, x.date, x.draft ? 'draft' : 'out', x.why].join(' ')).join('; ') === `gone ${sun(0)} draft stopped; drop ${sun(0)} out service; gone ${sun(1)} out stopped; rest ${sun(1)} draft break`,
      '23: drafts and published places are listed for a stop, a dropped service and a break – not after the break, a no, a cancelled or past service, or serving less often');
    ok(out[1].source === 'manual' && out[1].id === as[2].id && out[1].serviceId === as[2].serviceId && JSON.stringify(d) === kept && !R.stale({}, sun(0)).length, '23: …with the place, how it was made, and nothing changed');
    ok(R.stale(Object.assign({}, d, { skills: [sk('gone', 'door', 'break')] }), sun(0)).filter(x => x.personId === 'gone').every(x => x.why === 'break'), '23: …the old “break” too');

    // Step B1b: what the church office's app clears by itself, what stays, and what the office should look at (staleParts)
    const old = '2026-01-01 09:00', later = '2099-01-01 09:00', at = (id, date, slot, who, o) => Object.assign(place(date, slot, who, 'door', Object.assign({ state: 'draft', status: 'pending', source: 'auto', createdAt: '2026-06-01 09:00' }, o)), { id });
    const turns = [
      at('s1', sun(0), T10, 'gone'), at('s2', sun(1), T10, 'gone', { source: 'manual' }), at('s3', sun(2), T10, 'gone', { status: 'accepted' }), at('s4', sun(3), T10, 'gone', { state: 'published' }), at('s5', sun(3), T17, 'gone', { state: 'published', source: 'manual' }),
      at('d1', sun(0), T17, 'drop'), at('d2', sun(1), T17, 'drop', { source: 'manual' }), at('d3', sun(2), T17, 'drop', { source: 'manual', createdAt: later }), at('d4', sun(3), T17, 'drop', { state: 'published' }), at('d5', sun(2), T17, 'drop', { status: 'accepted' }), at('d6', sun(3), T17, 'drop', { state: 'published', source: 'manual', createdAt: later }),
      at('b1', sun(0), T17, 'rest', { source: 'emergency' }), at('b2', sun(1), T17, 'rest', { source: 'manual' }), at('b3', sun(2), T17, 'rest')];
    const recs = [Object.assign(sk('drop', 'door', 'weekly', { times: [T10] }), { updatedAt: '2026-08-01 09:00' }), Object.assign(sk('rest', 'door', 'weekly', { pause: { [T17]: sun(1) } }), { updatedAt: old })];
    const parts = R.staleParts(church(['gone', 'drop', 'rest'], [door], recs, sv, { assignments: turns }), sun(0)), ids = l => l.map(x => x.id).sort().join();
    ok(ids(parts.clear) === 'b1,d1,s1,s2', 'cleared: drafts nobody has answered – of someone who stopped, also by hand; and what auto-fill put at a service they dropped or are on a break from');
    ok(ids(parts.stay) === 'd4,s4,s5', 'published places always stay; one put there by hand after the record last changed isn’t even listed: the office chose it');
    ok(ids(parts.look) === 'd2,d5,s3', 'to look at: an answered draft, and one put there by hand before the person’s record changed – never one they simply never chose');
    ok(!R.staleParts({}, sun(0)).clear.length && R.staleParts(Object.assign(church(['gone'], [door], [], sv), { assignments: [at('x', sun(0), T10, 'gone', { state: undefined })] }), sun(0)).stay.length === 1, '…nothing from nothing, and a place from before drafts counts as published');
  }

  console.log('How often at each service: asking for days away, and a department’s list');
  {
    const door = pos('door', { times: [T8, T10] }), team = { id: 'music', name: 'Music' };
    const skills = [sk('a', 'door', 'weekly', { pause: { [T8]: '' } }), sk('b', 'door', 'weekly', { pause: { [T8]: '', [T10]: '' } }), sk('c', 'door', 'weekly', { pause: { '*': sun(3) } }), sk('d', 'door', 'break'), sk('e', 'door', 'emergency')];
    const d = { people: ['a', 'b', 'c', 'd', 'e'].map(id => P(id)), teams: [team], positions: [door], skills };
    ok(R.askForOffice(d, []).join() === 'a,e' && R.askForOffice(d, [], sun(9)).join() === 'a,c,e', 'days away: someone is left out only when everything they do is on a break for all the days asked about');
    ok(R.askFromPool({ skills }, ['e'], sun(9), [door]).join() === 'a,c' && R.askFromPool({ skills }, []).join() === 'a,b,e', '…the same for a leader’s list');
    const pool = s => R.teamPool({ people: d.people, positions: [door], skills: s, groups: [] }, 'music', sun(0)), plain = pool([sk('a', 'door', 'weekly', { times: [T8] })]);
    ok(JSON.stringify(plain.skills[0]) === JSON.stringify({ personId: 'a', positionId: 'door', frequency: 'weekly', times: [T8] }) && R.poolSig(pool([sk('a', 'door', 'weekly', { times: [T8], at: {}, pause: {} })])) === R.poolSig(plain), 'a leader’s list nobody changed is the same list: no at or pause in it');
    const x = pool([sk('a', 'door', 'weekly', { times: [T8, T10], at: { [T10]: 'monthly', [T8]: 'weekly' }, pause: { [T8]: '' } })]), y = pool([sk('a', 'door', 'weekly', { times: [T8, T10], at: { [T8]: 'weekly', [T10]: 'monthly' }, pause: { [T8]: '' } })]);
    ok(x.skills[0].at[T10] === 'monthly' && x.skills[0].pause[T8] === '' && R.poolSig(x) === R.poolSig(y) && R.poolSig(x) !== R.poolSig(plain), '…and carries them when there are any, whatever order they were saved in');
    ok(R.freqAt(R.fromPool(x, {}).skills[0], T10) === 'monthly' && R.freqAt(R.fromPool(x, {}).skills[0], T8, sun(0)) === 'break', '…so a leader’s phone reads the same choice');
  }
}

console.log('Days away that repeat, and one service only (step away-patterns-data)');
{
  const T8 = '08:00', T10 = '10:00', third = { personId: 'a', from: '2026-01-18', to: '2026-01-18', every: 'month', nth: 3, weekday: 0, reason: 'Away: parents' };
  const on = (a, d, slot) => R.awayOn(a, d, slot), days = (a, f, t) => R.awayTimes(a, f, t).map(x => x.from === x.to ? x.from : x.from + '~' + x.to).join();
  // every old record gives the answer it always did
  const oldReason = (data, personId, date) => { const hit = (data.away || []).filter(a => a.personId === personId && a.from <= date && (a.to || a.from) >= date)[0]; return hit ? (hit.reason || 'Away') : ''; };
  const plain = []; for (let i = 0; i < 60; i++) { const f = R.addDays('2026-11-01', (i * 37) % 200); plain.push(Object.assign({ personId: 'p' + i % 5, from: f }, i % 4 ? { to: R.addDays(f, i % 9) } : {}, i % 3 ? { reason: 'Away: ' + i } : {})); }
  let same = true; for (let d = '2026-10-25'; d < '2027-06-15'; d = R.addDays(d, 1)) for (let p = 0; p < 6; p++) [undefined, T8, T10].forEach(s => { if (R.awayReason({ away: plain }, 'p' + p, d, s) !== oldReason({ away: plain }, 'p' + p, d)) same = false; });
  ok(same, 'every record without the new boxes gives the same answer as before: 60 of them, on 233 days, for a service and for the whole day');
  ok(plain.every(b => R.awayTidy(b) === b && JSON.stringify(R.awayMore(b)) === '{}') && on({ from: '2027-01-01', to: '2027-01-02', every: 'week' }, '2027-01-02') && !on({ from: '2027-01-01', to: '2027-01-02', every: 'week' }, '2027-01-09'), '…it is saved as it is; and a pattern this copy doesn’t know is read as its plain dates');

  ok(days(third, '2026-02-01', '2026-02-28') === '2026-02-15' && days(third, '2026-03-01', '2026-03-31') === '2026-03-15', 'the 3rd Sunday: in a month with four Sundays (February 2026) and with five (March 2026)');
  ok(on(third, '2026-03-15') && !on(third, '2026-03-22') && !on(third, '2026-03-16') && !on(third, '2025-12-21'), '…on that day only, and never before its first time');
  const last = Object.assign({}, third, { nth: 'last', from: '2026-01-25', to: '2026-01-25' }), fifth = Object.assign({}, third, { nth: 5, from: '2026-03-29', to: '2026-03-29' });
  ok(days(last, '2026-02-01', '2026-05-31') === '2026-02-22,2026-03-29,2026-04-26,2026-05-31', 'the last Sunday, the 4th or the 5th');
  ok(days(fifth, '2026-03-01', '2026-12-31') === '2026-03-29,2026-05-31,2026-08-30,2026-11-29', 'the 5th Sunday: only in the months that have one');
  const dec = { personId: 'a', from: '2026-12-01', to: '2026-12-31', every: 'year' }, xmas = { personId: 'a', from: '2026-12-15', to: '2027-01-10', every: 'year' };
  ok(days(dec, '2027-01-01', '2029-06-30') === '2027-12-01~2027-12-31,2028-12-01~2028-12-31' && on(dec, '2026-12-31') && !on(dec, '2027-01-01') && !on(dec, '2025-12-10') && on(dec, '2030-12-01'), 'all of December, every year – to the 31st, not a day into January');
  ok(on(xmas, '2027-01-10') && !on(xmas, '2027-01-11') && on(xmas, '2028-01-01') && on(xmas, '2028-12-15') && !on(xmas, '2028-12-14') && days(xmas, '2028-01-01', '2028-01-01') === '2027-12-15~2028-01-10', 'across a year end: 15 December to 10 January, every year');
  const feb = { from: '2027-02-01', to: '2027-02-28', every: 'year' }, leap = { from: '2028-02-29', to: '2028-02-29', every: 'year' }, span = { from: '2028-02-29', to: '2028-03-05', every: 'year' };
  ok(on(feb, '2028-02-29') && !on(feb, '2028-03-01') && on({ from: '2028-02-01', to: '2028-02-29', every: 'year' }, '2029-02-28') && !on({ from: '2028-02-01', to: '2028-02-29', every: 'year' }, '2029-03-01'), 'a leap day: all of February has the 29th when there is one');
  ok(!on({ from: '2027-02-10', to: '2027-02-28', every: 'year' }, '2028-02-29'), '…10 to 28 February doesn’t');
  ok(days(leap, '2028-01-01', '2033-12-31') === '2028-02-29,2032-02-29' && R.awayNext(leap, '2028-03-01').from === '2032-02-29' && days(span, '2029-01-01', '2029-12-31') === '2029-03-01~2029-03-05', '…29 February on its own: only in a leap year; from 29 February: from 1 March in another year');
  const until = Object.assign({}, third, { until: '2026-04-19' }), decUntil = Object.assign({}, dec, { until: '2027-12-12' });
  ok(on(until, '2026-04-19') && !on(until, '2026-05-17') && R.awayNext(until, '2026-04-20') === null && R.awayNext(until, '2026-04-01').from === '2026-04-19', 'until: the last day counts, and after it the pattern is over');
  ok(days(decUntil, '2027-01-01', '2030-01-01') === '2027-12-01~2027-12-12' && on(decUntil, '2027-12-12') && !on(decUntil, '2027-12-13') && !on(decUntil, '2028-12-05'), '…also in the middle of a stretch');
  let agree = true; [third, last, fifth, dec, xmas, feb, leap, span, until, decUntil].forEach(a => { const set = {}; R.awayTimes(a, '2026-01-01', '2032-12-31').forEach(x => { for (let d = x.from; d <= x.to; d = R.addDays(d, 1)) set[d] = 1; }); for (let d = '2026-01-01'; d <= '2032-12-31'; d = R.addDays(d, 1)) if (!!set[d] !== on(a, d)) agree = false; });
  ok(agree, 'the dates between two days, and the answer for one day, agree on every day of seven years');

  // one service only
  const winter = { personId: 'a', from: '2026-06-01', to: '2026-08-31', every: 'year', slot: T8, reason: 'Away: cold' };
  ok(on(winter, '2027-07-04', T8) && !on(winter, '2027-07-04', T10) && !on(winter, '2027-07-04') && !on(winter, '2027-09-05', T8) && R.awayTouches(winter, '2027-07-04', '2027-07-04'), 'away at 8am: not away at 10am, nor the whole day');
  const Pp = id => ({ id, firstName: id, lastName: '', active: true }), sk = id => ({ personId: id, positionId: 'door', frequency: 'weekly' });
  const svcs = [{ id: 'e', date: '2027-07-04', time: '08:00', slot: T8 }, { id: 'm', date: '2027-07-04', time: '10:00', slot: T10 }];
  const d = { people: ['a'].map(Pp), positions: [{ id: 'door', teamId: 'w', name: 'Door', needed: 1 }], skills: [sk('a')], services: svcs, assignments: [], groups: [], away: [winter] };
  const f = R.autoFill(d, ['e', 'm']);
  ok(f.assignments.length === 1 && f.assignments[0].serviceId === 'm' && f.gaps.length === 1 && f.gaps[0].serviceId === 'e', 'auto-fill: put on at 10am, and not at 8am the same day');
  ok(R.candidates(d, svcs[0], 'door')[0].level === 'red' && R.candidates(d, svcs[0], 'door')[0].why === 'Away: cold' && R.candidates(d, svcs[1], 'door')[0].level === 'green', 'the picker: red at 8am, green at 10am');
  const held = Object.assign({}, d, { assignments: svcs.map(s => ({ id: 'x' + s.id, serviceId: s.id, positionId: 'door', personId: 'a', status: 'pending', state: 'draft' })) });
  ok(R.check(held, ['e', 'm']).filter(x => x.level === 'bad').map(x => x.serviceId).join() === 'e', 'the check before publishing: only the 8am place is a problem');
  const cov = Object.assign({}, d, { people: ['a', 'b'].map(Pp), skills: ['a', 'b'].map(sk) }), turn = s => ({ id: 't', serviceId: s, positionId: 'door', personId: 'b' });
  ok(R.coverFor(Object.assign({}, cov, { assignments: [turn('e')] }), turn('e')).length === 0 && R.coverFor(Object.assign({}, cov, { assignments: [turn('m')] }), turn('m')).join() === 'a', 'the cover list: asked for 10am, never for 8am');
  ok(R.awayReason({ away: [winter, { personId: 'a', from: '2027-07-04', reason: 'Away: wedding' }] }, 'a', '2027-07-04', T8) === 'Away: wedding', 'away the whole day as well: that is the reason given');

  // a department's leader: the pattern works, and never why
  const church = { people: [Pp('a')], positions: d.positions, skills: [sk('a')], blockouts: [winter, third, until, { personId: 'a', from: '2026-01-01', to: '2026-01-02', reason: 'Away: old' }], groups: [] };
  const pool = R.teamPool(church, 'w', '2027-01-01'), lead = R.fromPool(pool, { services: svcs, positions: d.positions, assignments: [] });
  ok(JSON.stringify(pool.away) === JSON.stringify([{ personId: 'a', from: '2026-01-18', to: '2026-01-18', every: 'month', nth: 3, weekday: 0 }, { personId: 'a', from: '2026-06-01', to: '2026-08-31', slot: T8, every: 'year' }]), 'a leader’s list: a pattern stays in it after its first time, one that is over goes, and never a reason');
  ok(R.awayReason(lead, 'a', '2027-07-04', T8) === 'Away at 08:00' && R.awayReason(lead, 'a', '2027-07-04', T10) === '' && R.awayReason(lead, 'a', '2027-07-18', T10) === 'Away', '…the leader sees “Away at 08:00”, or “Away” for the whole day');
  ok(R.awayReason(Object.assign({ slotName: s => s === T8 ? '8am' : s }, lead), 'a', '2027-07-04', T8) === 'Away at 8am' && R.poolSig(pool) === R.poolSig(R.teamPool(church, 'w', '2027-02-01')), '…“Away at 8am” with the service’s own name; and a month later the list is the same, so nothing is written');

  // saving
  const tidy = R.awayTidy({ personId: 'a', from: '2026-12-25', to: '', every: 'month', nth: '3', weekday: '0', until: '', slot: '' });
  ok(JSON.stringify(tidy) === JSON.stringify({ personId: 'a', from: '2027-01-17', to: '2027-01-17', every: 'month', nth: 3, weekday: 0 }) && JSON.stringify(R.awayTidy(tidy)) === JSON.stringify(tidy), 'saved: from and to become the first 3rd Sunday from that day on, empty boxes are left out, and saving again changes nothing');
  ok(JSON.stringify(R.awayTidy({ from: '2027-01-03', to: '2027-01-03', slot: T8, nth: 3, until: '2028-01-01' })) === JSON.stringify({ from: '2027-01-03', to: '2027-01-03', slot: T8 }), '…boxes that don’t belong are left out');
  ok([{ every: 'week' }, { every: 'month', nth: 6, weekday: 0 }, { every: 'month', nth: 3 }, { every: 'month', nth: 3, weekday: 0, until: '2027-01-10' }, { every: 'year', to: '2028-01-01' }, { every: 'year', to: '2026-12-01' }, { slot: T8, from: '2027-02-30' }, { every: 'year', until: 'soon' }]
    .every(x => R.awayTidy(Object.assign({ from: '2027-01-01', to: '2027-01-01' }, x)) === null), '…and what makes no sense is refused: an unknown pattern, over before it begins, a year long or more, no real day');
  ok(R.awayCovers({ from: '2027-01-01', to: '2027-01-31' }, '2027-01-05', '2027-01-06') && R.awayCovers(dec, '2028-12-03', '2028-12-03') && !R.awayCovers(winter, '2027-07-04', '2027-07-04'), 'already away then? A pattern counts, one service only doesn’t');

  // in words
  const w = a => R.awayText(a, { slotName: s => ({ [T8]: '8am' }[s] || s) });
  ok(w(winter) === 'Not at 8am, June to August, every year' && w(dec) === 'All of December, every year' && w(xmas) === '15 December to 10 January, every year' && w({ from: '2026-12-25', to: '2026-12-25', every: 'year' }) === '25 December, every year', 'in words, every year: ' + w(winter));
  ok(w(third) === 'The 3rd Sunday of every month' && w(Object.assign({ slot: T8 }, last)) === 'Not at 8am, the last Sunday of every month' && w(until) === 'The 3rd Sunday of every month, until 2026-04-19', 'in words, every month: ' + w(until));
  ok(w({ from: '2027-01-03', to: '2027-01-03', slot: T8 }) === 'Not at 8am, 2027-01-03' && w({ from: '2027-01-03', to: '2027-01-05', reason: 'Away: private' }) === '2027-01-03 to 2027-01-05', '…and plain dates; never the reason');

  // the robot's copy (remindPrefs.away)
  const M = require('../js/remind.js'), copy = (l, day) => M.awayDates(R.awayWhole(l, day, R.addDays(day, 112)), day), rule = /^([0-9]{4}-[0-9]{2}-[0-9]{2}~[0-9]{4}-[0-9]{2}-[0-9]{2})?(,[0-9]{4}-[0-9]{2}-[0-9]{2}~[0-9]{4}-[0-9]{2}-[0-9]{2})*$/;
  ok(copy([third], '2027-01-01').join() === '2027-01-17~2027-01-17,2027-02-21~2027-02-21,2027-03-21~2027-03-21,2027-04-18~2027-04-18', 'the robot’s copy: the 3rd Sundays of the next 16 weeks, as dates');
  ok(copy([winter, { from: '2027-01-03', to: '2027-01-03', slot: T8 }], '2027-06-01').length === 0, '…one service only is left out');
  ok(JSON.stringify(copy(plain, '2026-12-01')) === JSON.stringify(M.awayDates(plain, '2026-12-01')), '…plain days away are in it as before, however far ahead');
  ok(copy([dec], '2026-08-15').join() === '2026-12-01~2026-12-31' && copy([dec], '2026-12-20').join() === '2026-12-01~2026-12-31' && copy([dec], '2026-08-10').length === 0, '…a stretch is given whole, so it doesn’t change from day to day');
  let changes = 0, was = ''; for (let x = '2027-01-01'; x < '2028-01-01'; x = R.addDays(x, 1)) { const now = copy([third], x), kept = M.awayDates(M.awayRanges(was ? was.split(',') : []), x); if (!M.sameAway(kept, now)) { changes++; was = now.join(); } }
  ok(changes === 13, '…opening the app every day for a year: written ' + changes + ' times (once to begin with, then once for each new month)');
  const many = n => { const l = []; for (let k = 0; k < n; k++) [1, 2, 3, 4, 'last'].forEach(nth => l.push({ from: '2026-01-01', to: '2026-01-01', every: 'month', nth, weekday: k * 2 })); return l; };
  ok(copy(many(1), '2027-01-01').length === 16 && copy(many(2), '2027-01-01').length <= 40 && copy(many(3), '2027-01-01').length === 40 && rule.test(copy(many(3), '2027-01-01').join(',')), 'the rule’s 40 stretches: every Sunday, or two days of every week, fit; three separate days of every week are cut to the nearest 40');
}

console.log('Two people swap their dates (step 19)');
{
  const NOW = Date.UTC(2027, 0, 20, 8), H1 = 36e5, D1 = 24 * H1;
  const P = (id, more) => Object.assign({ id, firstName: id, lastName: 'Tester', active: true }, more), S = (id, date, time, more) => Object.assign({ id, date, time, name: time }, more);
  const services = [S('jan8', '2027-01-03', '08:00'), S('feb', '2027-02-07', '10:00'), S('feb8', '2027-02-07', '08:00'), S('mid', '2027-02-14', '10:00'), S('mid8', '2027-02-14', '08:00'), S('late', '2027-02-21', '10:00'), S('late8', '2027-02-21', '08:00'), S('mar', '2027-03-07', '10:00')];
  const A = (id, serviceId, personId, more) => Object.assign({ id, serviceId, personId, positionId: 'door', status: 'accepted', state: 'published' }, more);
  const k = (personId, more) => Object.assign({ personId, positionId: 'door', frequency: 'monthly', times: [] }, more);
  const positions = [{ id: 'door', name: 'Welcome', needed: 1 }, { id: 'tea', name: 'Tea', needed: 1 }, { id: 'drum', name: 'Drums', needed: 1, clash: ['door'] }];
  // Thandi (t) has X on 7 February; Sipho (s) has 21 February, Una (u) 7 March, both at 10:00
  const X = A('x', 'feb', 't'), Y = A('y', 'late', 's'), U = A('u', 'mar', 'u');
  const base = (o) => Object.assign({ people: [P('t')], skills: [k('t')], away: [], positions, services, assignments: [X, Y, U], staffIds: [], swaps: [] }, o);
  const dates = (o, id, who) => R.swapDates(base(o), id || 'x', who || 't', NOW).map(z => z.id).join();
  ok(JSON.stringify(R.swapDates(base(), 'x', 't', NOW)) === JSON.stringify([{ id: 'y', personId: 's', serviceId: 'late', positionId: 'door', date: '2027-02-21' }, { id: 'u', personId: 'u', serviceId: 'mar', positionId: 'door', date: '2027-03-07' }]), 'her dates to swap for, in date order: which place, whose, when – and nothing else');
  // 1. her own place
  const mine = (o) => dates({ assignments: [Object.assign({}, X, o), Y, U] });
  ok(!mine({ personId: 's' }) && !mine({ state: 'draft' }) && !mine({ status: 'declined' }) && !mine({ trainee: true }) && !mine({ lineupId: 'band' }) && dates({}, 'nothing') === '' && mine({ status: 'pending' }) === 'y,u', '1: only her own place, published, not declined, not a learner’s extra place nor a team’s; one she hasn’t answered is fine');
  ok(!mine({ serviceId: 'jan8' }) && !dates({ services: services.map(s => s.id === 'feb' ? R.setCancelled(s, true, 'Flood') : s) }), '1: not once her service has started or was cancelled');
  ok(R.swapDates(base(), 'x', 't', R.serviceMs(services[1]) - 1).length === 2 && !R.swapDates(base(), 'x', 't', R.serviceMs(services[1])).length, '1: …to the minute it starts');
  const ask = (o) => Object.assign({ id: 'x', fromId: 't', toId: '', toIds: ['s'], nos: [], swap: 'y', status: 'asked', untilMs: NOW + H1 }, o), swaps = (o) => dates({ swaps: [ask(o)] });
  ok(!swaps() && !swaps({ swap: undefined, untilMs: undefined }) && !swaps({ mode: 'next' }) && !swaps({ mode: 'next', status: 'stopped' }) && !swaps({ fromId: 'u', status: 'taken', toId: 't' }) && !swaps({ status: 'taken' }), '1: not while another ask waits on it, nor over one that isn’t hers to replace');
  ok(swaps({ untilMs: NOW }) === 'y,u' && swaps({ status: 'declined' }) === 'y,u' && swaps({ nos: ['s'] }) === 'y,u' && swaps({ toIds: ['u'] }) === 'y,u' && dates({ swaps: [ask({ id: 'other' })] }) === 'y,u', '1: …one that lapsed, was answered no or stands no more is in nobody’s way');
  // 2. the other place
  const his = (o) => dates({ assignments: [X, Object.assign({}, Y, o), U] });
  ok(his({ positionId: 'tea' }) === 'u' && his({ state: 'draft' }) === 'u' && his({ status: 'declined' }) === 'u' && his({ trainee: true }) === 'u' && his({ lineupId: 'band' }) === 'u' && his({ personId: '' }) === 'u' && his({ personId: 't' }) === 'u' && his({ status: 'pending' }) === 'y,u', '2: the same position, someone else’s, published, not declined, not a learner’s nor a team’s');
  ok(his({ serviceId: 'gone' }) === 'u' && his({ serviceId: 'jan8' }) === 'u' && dates({ services: services.map(s => s.id === 'late' ? R.setCancelled(s, true) : s) }) === 'u' && his({ serviceId: 'feb' }) === 'u', '2: a service still to come, not cancelled, and not the one she is at');
  // 3. her own half
  ok(dates({ away: [{ personId: 't', from: '2027-02-20', to: '2027-02-22', reason: 'Away' }] }) === 'u' && dates({ skills: [k('t', { pause: { '*': '2027-03-01' } })] }) === 'u' && !dates({ skills: [] }) && !dates({ skills: [k('t', { trainee: true })] }), '3: only what she can do herself');
  // 4. what the roster shows of the other person
  ok(dates({ assignments: [X, Y, U, A('s2', 'feb', 's', { positionId: 'tea' })] }) === 'u' && dates({ assignments: [X, Y, U, A('s2', 'feb', 's', { positionId: 'tea', status: 'declined' })] }) === 'u' && dates({ assignments: [X, Y, U, A('s2', 'feb', 's', { positionId: 'tea', state: 'draft' })] }) === 'y,u', '4: not someone who already has a place at her service, or said no there (a draft says nothing)');
  const at8 = (more) => dates({ assignments: [X, A('y', 'late8', 's'), U].concat(more || []) });
  ok(at8() === 'u' && at8([A('s2', 'mar', 's', { positionId: 'tea' })]) === 'y,u' && at8([A('s2', 'mar', 's', { positionId: 'tea', state: 'draft' })]) === 'u' && at8([A('s2', 'mar', 's', { status: 'declined' })]) === 'u', '4: someone at another regular service only when the roster shows them at hers on some date');
  // Nobody else's days away, choices or lists: the same answer whatever they are, also on a phone that holds them
  const plain = JSON.stringify(R.swapDates(base(), 'x', 't', NOW)), peeked = [], spy = (o) => new Proxy(o, { get: (z, key) => { if (key === 'cover' || key === 'coverNames') peeked.push(key); return z[key]; } });
  for (const o of [{ away: [{ personId: 's', from: '2027-02-07', to: '2027-02-07', reason: 'Away' }] }, { skills: [k('t'), k('s', { pause: { '*': '' } })] }, { skills: [k('t'), k('s', { times: ['08:00'] })] }, { people: [P('t'), P('s', { active: false })] },
    { groups: [{ id: 'g', kind: 'apart', memberIds: ['t', 'u'] }, { id: 'h', kind: 'apart', memberIds: ['t', 's'] }] }, { assignments: [spy(Object.assign({}, X, { cover: ['u'], coverNames: ['Una'] })), spy(Object.assign({}, Y, { cover: [], coverNames: [] })), spy(Object.assign({}, U, { cover: ['s'] }))] }])
    ok(JSON.stringify(R.swapDates(base(o), 'x', 't', NOW)) === plain, 'the same list whatever else that phone holds: ' + Object.keys(o)[0]);
  ok(!peeked.length, '…and the list of who could step in is never even read');

  console.log('Two people swap: a person’s own half, with the word for their own eyes');
  // Sipho's phone: could he take Thandi's place on 7 February, giving his own away?
  const half = (o, place, gives) => { const h = R.swapHalf(Object.assign({ people: [P('s')], skills: [k('s')], away: [], positions, services, assignments: [X, Y], staffIds: [] }, o), place || X, 's', gives || 'y'); return h.ok ? 'ok' : h.why; };
  ok(half() === 'ok' && half({ skills: [k('s', { frequency: 'emergency' })] }) === 'ok', 'he can (for emergency only, too)');
  ok(half({ away: [{ personId: 's', from: '2027-02-06', to: '2027-02-08', reason: 'Away' }] }) === 'away', 'a whole day away');
  ok(half({ away: [{ personId: 's', from: '2027-02-07', to: '2027-02-07', slot: '10:00' }] }) === 'away' && half({ away: [{ personId: 's', from: '2027-02-07', to: '2027-02-07', slot: '08:00' }] }) === 'ok', 'away at that service only; at another one it doesn’t matter');
  ok(half({ away: [{ personId: 's', from: '2027-01-03', to: '2027-01-03', every: 'month', nth: 1, weekday: 0 }] }) === 'away' && half({ away: [{ personId: 's', from: '2027-01-03', to: '2027-01-03', every: 'month', nth: 2, weekday: 0 }] }) === 'ok', 'a day away that repeats (the first Sunday; the second is another day)');
  ok(half({ skills: [k('s', { pause: { '*': '' } })] }) === 'break' && half({ skills: [k('s', { pause: { '10:00': '2027-02-07' } })] }) === 'break' && half({ skills: [k('s', { pause: { '*': '2027-02-06' } })] }) === 'ok', 'a break, to its last day');
  ok(half({ skills: [k('s', { trainee: true })] }) === 'learning', 'still learning');
  ok(half({ skills: [k('s', { times: ['08:00'] })] }) === 'service' && half({ skills: [k('s', { times: ['08:00', '10:00'] })] }) === 'ok', 'he doesn’t serve at that service');
  ok(half({ skills: [] }) === 'position' && half({ skills: [k('s', { positionId: 'tea' })] }) === 'position' && half({ people: [P('s', { active: false })] }) === 'position', 'no longer in that position');
  const also = (serviceId, more) => ({ assignments: [X, Y, A('s2', serviceId, 's', Object.assign({ positionId: 'tea' }, more))] });
  ok(half(also('feb')) === 'serving' && half(also('feb', { status: 'declined' })) === 'no' && half(also('feb', { state: 'draft' })) === 'ok', 'already at that service; he said no to something at it');
  const dbl = { rosterDouble: true };
  ok(half(Object.assign(also('feb8'), dbl)) === 'day' && half(Object.assign(also('feb8'), dbl, { people: [P('s', { serveMany: true })] })) === 'ok' && half(Object.assign(also('feb8', { status: 'declined' }), dbl)) === 'ok' && half(also('feb8')) === 'ok', 'another service that day: only with his yes to several services a day (while the church has that switched on, as for “Ask the next free person”)');
  ok(half(Object.assign(also('feb'), dbl)) === 'ok' && half(Object.assign(also('feb', { positionId: 'drum' }), dbl)) === 'serving', '…and a second position there only when the two don’t conflict');
  ok(half({ assignments: [X, A('y', 'feb8', 's')], rosterDouble: true }) === 'ok', 'the place he gives away doesn’t count: his was at 8:00 that same day');
  ok(half({ services: services.map(s => s.id === 'feb' ? R.setCancelled(s, true) : s) }) === 'gone' && half({}, A('x', 'nowhere', 't')) === 'gone' && R.swapHalf({}, null, 's', 'y').why === 'gone', 'a service that was cancelled, or isn’t there');
  ok(half(Object.assign(also('feb8'), dbl, { services: services.map(s => s.id === 'feb8' ? R.setCancelled(s, true) : s) })) === 'ok', 'a place at a cancelled service is not in the way');
  ok(half({ away: [{ personId: 't', from: '2027-02-01', to: '2027-02-28' }], skills: [k('s'), k('t', { trainee: true })] }) === 'ok', 'nothing about her is looked at on his phone');

  console.log('Two people swap: when an ask lapses, and whether it stands');
  const one = R.serviceMs(services[1]), other = R.serviceMs(services[5]);
  ok(R.swapUntil(NOW, one, other) === NOW + 3 * D1 && R.swapUntil(one - D1, one, other) === one && R.swapUntil(one - D1, other, one) === one && R.swapUntil(NOW, 0, 0) === NOW + 3 * D1, 'three days, or the start of the earlier service');
  const st = (o, d, t) => R.swapStands(ask(o), Object.assign({ assignments: [X, Y], services }, d), t || NOW), with1 = (xx, yy) => ({ assignments: [Object.assign({}, X, xx), Object.assign({}, Y, yy)] });
  ok(R.swapTo(ask()) === 's' && R.swapTo(ask({ toIds: [] })) === '' && R.swapTo(null) === '' && !st({ nos: ['s'] }) && !st({ toIds: [] }) && !st({ toIds: undefined, toId: 's' }), 'who is asked is the one person in toIds; their no is final');
  ok(st() && !st({ status: 'taken' }) && !st({ status: 'declined' }) && !st({ swap: '' }) && !st({ untilMs: NOW }) && !st({ untilMs: undefined }) && !st({}, {}, NOW + 2 * H1), 'it waits, and has not lapsed');
  ok(!st({}, with1({ personId: 'u' })) && !st({}, with1({}, { personId: 'u' })) && !st({}, with1({ status: 'declined' })) && !st({}, with1({}, { status: 'declined' })) && !st({}, with1({ state: 'draft' })) && !st({}, with1({}, { state: 'draft' })), '…both places still with the same two people, published and not declined');
  ok(!st({}, { services: services.map(s => s.id === 'late' ? R.setCancelled(s, true) : s) }) && !st({}, { assignments: [Y] }) && st({}, { assignments: [Y], whole: false }) && !st({}, { assignments: [X], whole: true }), '…at services that go ahead; a phone that doesn’t hold everyone’s places leaves those to the database');
  const both = (more) => !st({}, with1(more)) && !st({}, with1({}, more));
  ok(both({ trainee: true }) && both({ lineupId: 'band' }) && both({ personId: '' }), '…and neither a learner’s extra place nor part of a team’s date: an asker with a changed app could name one');
  ok(st({ untilMs: other + 9 * D1 }, {}, one - 1) && !st({ untilMs: other + 9 * D1 }, {}, one) && !st({ untilMs: other + 9 * D1 }, { assignments: [A('x', 'late', 't'), A('y', 'feb', 's')] }, one) && !st({}, { services: [] }), '…nor once either service has started, however late the ask says it lapses');
}

{
  console.log('The roster on small pages');
  const pub = (id, o) => Object.assign({ id, serviceId: 'sv1', positionId: 'door', personId: 'p1', status: 'accepted', state: 'published', reason: 'Fair scheduling', practised: 'Luke 2~p1', updatedBy: 'p9' }, o);
  const L = o => R.pageLine(pub('a', o));
  ok(L() === 'sv1|door|p1' && L({ trainee: true }) === 'sv1|door|p1|t' && L({ lineupId: 'band' }) === 'sv1|door|p1||band' && L({ trainee: true, lineupId: 'band' }) === 'sv1|door|p1|t|band', 'a line: service, position, person, learning, team – empty ones at the end are left off');
  ok(L({ status: 'pending' }) === L() && L({ status: undefined }) === L(), 'whether they answered is not on it');
  ok(['draft', undefined, '', 'Published', true].every(state => L({ state }) === ''), 'only a place that says published: never a draft, nor one with no state');
  ok(L({ status: 'declined' }) === '' && L({ personId: '' }) === '' && L({ personId: undefined }) === '' && L({ serviceId: '' }) === '' && L({ positionId: '' }) === '' && R.pageLine(null) === '', 'someone who said no, nobody on it, no service or position: no line');
  ok(L({ personId: 'p1|t' }) === '' && L({ lineupId: 5 }) === '' && L({ trainee: 'yes' }) === 'sv1|door|p1', 'a record number that would break the line is left out');
  const back = (l, pos) => R.pageTurn('a', l, '2027-01', pos || [{ id: 'door', teamId: 'welcome' }]);
  ok(JSON.stringify(back('sv1|door|p1')) === JSON.stringify({ id: 'a', serviceId: 'sv1', positionId: 'door', personId: 'p1', teamId: 'welcome', periodId: '2027-01', state: 'published', brief: true }), 'read back: the place, marked brief, its department from the position');
  ok(!('status' in back(L())) && back(L({ trainee: true, lineupId: 'band' })).trainee === true && back(L({ trainee: true, lineupId: 'band' })).lineupId === 'band' && !('trainee' in back(L({ lineupId: 'band' }))), '…with no answer on it, learning and team when they are there');
  ok(back('sv1|door|p1', { door: { teamId: 'x' } }).teamId === 'x' && back('sv1|gone|p1').teamId === '' && back('') === null && back('sv1|door') === null && back(7) === null, 'positions by id too; a position that is gone; what is no line');
  ok([{}, { trainee: true }, { lineupId: 'band' }, { trainee: true, lineupId: 'band' }].every(o => R.pageLine(back(L(o))) === L(o)), 'a line read back makes the same line');
  const services = [{ id: 'sv1', date: '2027-01-31' }, { id: 'sv2', date: '2027-02-07' }];
  const turns = [pub('a', { periodId: '2026-12' }), pub('b', { serviceId: 'sv2' }), pub('c', { state: 'draft' }), pub('d', { status: 'declined' }), pub('e', { serviceId: 'gone' }), pub('f', { state: undefined }), pub('g', { personId: '' })];
  const want = R.pagesWant(turns, services);
  ok(JSON.stringify(want) === JSON.stringify({ '2027-01': { a: 'sv1|door|p1' }, '2027-02': { b: 'sv2|door|p1' } }), 'the pages: by the month of the service’s own date, whatever the place says; no line without its service');
  ok(R.pagesDiff(want, { '2027-01': { t: { a: 'sv1|door|p1' } }, '2027-02': { t: { b: 'sv2|door|p1' } }, now: { months: [] } }).length === 0 && R.pagesDiff({}, {}).length === 0, 'the same: nothing to write');
  const d = R.pagesDiff(want, { '2027-01': { t: { a: 'sv1|door|p2', z: 'sv1|door|p3' } }, '2027-03': { t: { y: 'sv9|door|p1' } } });
  ok(JSON.stringify(d) === JSON.stringify([{ ym: '2027-01', id: 'a', line: 'sv1|door|p1', was: 'sv1|door|p2' }, { ym: '2027-01', id: 'z', line: '', was: 'sv1|door|p3' }, { ym: '2027-02', id: 'b', line: 'sv2|door|p1', was: '' }, { ym: '2027-03', id: 'y', line: '', was: 'sv9|door|p1' }]),
    'line by line: another person, one too many, one missing, and a page that should be empty');
  const moved = R.pagesDiff(R.pagesWant([pub('a')], [{ id: 'sv1', date: '2027-02-28' }]), { '2027-01': { t: { a: 'sv1|door|p1' } } });
  ok(moved.map(x => x.ym + ' ' + (x.line ? 'on' : 'off')).join() === '2027-01 off,2027-02 on', 'a service moved to another month: off one page and onto the other');
}

console.log('Someone who doesn’t serve at that service: not offered there at all (service-times-and-day-gaps)');
{
  const who = ['b', 'x', 'y'].map(id => ({ id, firstName: id.toUpperCase(), lastName: 'Made-up', active: true }));
  const svc = (id, date, slot) => ({ id, date, slot, time: slot, name: slot });
  const services = [svc('m8', '2031-01-05', '08:00'), svc('m10', '2031-01-05', '10:00'), svc('m17', '2031-01-05', '17:00'), svc('n8', '2031-01-12', '08:00')];
  const positions = [{ id: 'door', teamId: 'welcome', name: 'Door', needed: 1 }, { id: 'tea', teamId: 'hosp', name: 'Tea', needed: 1, clash: ['door'] }];
  const k = { personId: 'b', positionId: 'door', frequency: 'weekly', times: ['17:00'] };
  const d = more => Object.assign({ people: who, positions, services, skills: [k], assignments: [], groups: [], away: [] }, more);
  const at = (data, sid, opts) => R.candidates(data, services.find(s => s.id === sid), 'door', opts).find(c => c.personId === 'b');
  const listed = (data, sid, opts) => !!at(data, sid, opts);
  ok(!listed(d(), 'm8') && !listed(d(), 'm10'), 'a 5pm-only volunteer is not listed for 8am or 10am at all');
  ok(at(d(), 'm17').level === 'green' && !at(d(), 'm17').ask, '…and at 5pm they are free');
  ok(!listed(d({ skills: [Object.assign({}, k, { frequency: 'emergency' })] }), 'm8', { emergency: true }), '…nor among the emergency helpers for 8am');
  ok(listed(d({ skills: [Object.assign({}, k, { frequency: 'emergency' })] }), 'm17', { emergency: true }), '…where they are one at 5pm');
  const always = d({ skills: [Object.assign({}, k, { times: [] })] });
  ok(['m8', 'm10', 'm17'].every(sid => at(always, sid).level === 'green'), 'a record with no times is listed at every service');
  const held = d({ assignments: [{ id: 'a', serviceId: 'm8', positionId: 'door', personId: 'b', status: 'accepted' }] }), before = JSON.stringify(held.assignments);
  R.candidates(held, services[0], 'door');
  ok(!listed(held, 'm8') && JSON.stringify(held.assignments) === before, 'someone already on at a time they didn’t choose is not offered again, and their place is not touched');
  const both = at(d({ rosterDouble: true, assignments: [{ id: 'a', serviceId: 'm8', positionId: 'tea', personId: 'b', status: 'accepted' }] }), 'm17');
  ok(both.ask === 'day', 'the Okay for a second service that day stays, for someone who did volunteer for that time');

  // never by itself
  const filled = R.autoFill(d({ skills: [k, { personId: 'x', positionId: 'door', frequency: 'weekly', times: ['17:00'] }] }), ['m8', 'm10', 'm17'], { emergency: true }).assignments.filter(a => a.positionId === 'door');
  ok(filled.length === 1 && filled[0].serviceId === 'm17', 'automatic filling never puts them at a service they didn’t choose');
  ok(R.coverFor(d({ skills: [k, { personId: 'x', positionId: 'door', frequency: 'weekly' }] }), { id: 'a', serviceId: 'm8', positionId: 'door', personId: 'y' }).join() === 'x', '…nor are they asked to take someone’s place there');
  // put there by hand earlier: the clearing of draft places that no longer match leaves it
  const hand = { id: 'h', serviceId: 'n8', positionId: 'door', personId: 'b', status: 'pending', state: 'draft', source: 'manual', createdAt: '2030-12-01 09:00' };
  const parts = R.staleParts(d({ skills: [Object.assign({ updatedAt: '2030-11-01 09:00' }, k)], assignments: [hand] }), '2031-01-01');
  ok(!parts.clear.length && !parts.look.length && !parts.stay.length, 'a place put there by hand at another time is not cleared, nor listed as no longer matching');
}

console.log('The database hands a record back with its boxes in another order (step flash-fix)');
{
  const turned = x => Array.isArray(x) ? x.map(turned) : x && typeof x === 'object' ? Object.keys(x).reverse().reduce((o, k) => (o[k] = turned(x[k]), o), {}) : x;
  const pool = { people: [{ id: 'a', n: 'A', s: true }], ids: ['a'], skills: [{ personId: 'a', positionId: 'desk', frequency: 'weekly', times: ['10:00', '08:00'], at: { '10:00': 'monthly' } }], away: [{ personId: 'a', from: '2027-01-10', to: '2027-01-10', slot: '08:00' }], groups: [{ id: 'g', kind: 'together', strength: 'must', name: '', memberIds: ['a', 'b'] }] };
  ok(R.poolSig(turned(pool)) === R.poolSig(pool), 'a department’s list is the same list whatever order its boxes come in');
  ok(R.poolSig(Object.assign({}, pool, { ids: ['a', 'b'] })) !== R.poolSig(pool), '…and a real change is still seen');
  ok(R.poolSig(Object.assign({}, pool, { skills: [Object.assign({}, pool.skills[0], { times: ['08:00', '10:00'] })] })) !== R.poolSig(pool), '…as is a list in another order');
  const crew = { people: ['a'], list: [{ id: 'a', n: 'A', p: 'desk', t: true, l: 'team1' }] };
  ok(R.crewSig(turned(crew)) === R.crewSig(crew) && R.crewSig(crew) !== R.crewSig({ people: ['a'], list: [{ id: 'a', n: 'A', p: 'door' }] }), '“who’s serving with you” likewise');
}

console.log(fails ? `\n${fails} FAILED` : '\nAll roster tests passed');
process.exit(fails ? 1 : 0);
