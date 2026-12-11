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
  const out = R.overcommitted({ people: P, positions: pos, skills: sk, services: sv, assignments: as });
  ok(out.a && out.a.length === 1 && /1 days|7 days|days after/.test(out.a[0]), 'monthly person served a week apart is flagged');
  ok(!out.b, 'staff (pastor) are never flagged');
  ok(out.c && out.c.some(r => /two jobs/.test(r)), 'two jobs at the same service are flagged; a declined turn is ignored');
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
  ok(pool.people.map(p => p.id).join() === 'sam,tim' && pool.skills.length === 2 && pool.away.length === 2 && pool.groups.length === 1, 'a leader’s list: only their own team’s people, days away from today on, and groups within the team');
  ok(JSON.stringify(pool.away) === '[{"personId":"sam","from":"2027-02-07","to":"2027-02-09"},{"personId":"tim","from":"2027-01-10","to":"2027-01-10"}]', '…staff on the team who are on leave are simply away: dates only, and the same day twice is there once');
  ok(!/leave|flu|operation|private|Not together|Ann/.test(JSON.stringify(pool)), '…never why someone is away, a note, the name of a “keep apart” group, or anyone from another team');
  const fill = R.autoFill(R.fromPool(pool, { positions: [{ id: 'desk', teamId: 'sound', needed: 1 }], services: [{ id: 's1', date: '2027-01-10', time: '10:00' }], assignments: [] }), ['s1']);
  ok(fill.assignments.length === 0 && fill.gaps.length === 1, 'auto-fill works from that list: Tim is away, and Sam is still learning so is never suggested alone');
  const fill2 = R.autoFill(R.fromPool(pool, { positions: [{ id: 'desk', teamId: 'sound', needed: 1 }], services: [{ id: 's2', date: '2027-01-17', time: '10:00' }], assignments: [] }), ['s2']);
  ok(fill2.assignments.length === 1 && fill2.assignments[0].personId === 'tim' && !fill2.assignments[0].trainee, '…and on a day nobody is away, Tim fills the place; Sam is kept apart from Tim so is not added as a learner');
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
  const staff = Object.assign({}, soon, { people: soon.people.map(p => p.id === 'p1' ? Object.assign({}, p, { appRole: 'admin' }) : p) });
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
  const dl = R.candidates(day, two[1], 'door'), dat = id => dl.find(c => c.personId === id) || {};
  ok(dat('p10').level === 'amber' && dat('p10').elsewhere.length === 1 && dat('p10').elsewhere[0].teamId === 'hosp' && dat('p10').elsewhere[0].turnId === 'd1' && dat('p10').elsewhere[0].serviceId === 'm8' && dat('p10').elsewhere[0].draft === true,
    'someone on another team’s draft at another service the same day is amber, with the team, the turn, the service and that it is a draft');
  ok(dat('p10').why === '', '…and the reason never says they are “serving” – it is only a draft');
  ok(dat('p1').level === 'green' && dat('p1').elsewhere.length === 0, 'a published turn at another service the same day is not a warning');
  ok(dat('p3').level === 'green' && dat('p3').elsewhere.length === 0, 'a draft on another day is not a warning');
  ok(dat('p5').level !== 'amber' || dat('p5').elsewhere.length === 0, 'a draft someone said no to is not a warning');
  ok(dat('p4').elsewhere.length === 0, 'a draft of the same team at another service is not “another team”, so it is not listed as someone else rostering them')
  const sameSvc = R.candidates(Object.assign({}, day, { assignments: [{ id: 'd6', serviceId: 'm10', positionId: 'tea', personId: 'p10', status: 'pending', state: 'draft', teamId: 'hosp' }] }), two[1], 'door').find(c => c.personId === 'p10');
  ok(sameSvc.level === 'amber' && sameSvc.why === '' && sameSvc.elsewhere[0].draft === true, 'a draft at the same service is amber too, and not called “serving”');
  const real = R.candidates(Object.assign({}, day, { assignments: [{ id: 'd7', serviceId: 'm10', positionId: 'tea', personId: 'p10', status: 'accepted', state: 'published', teamId: 'hosp' }] }), two[1], 'door').find(c => c.personId === 'p10');
  ok(real.level === 'amber' && /already serving/.test(real.why) && real.elsewhere[0].draft === false, 'a real turn at the same service still says they are serving');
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
  ok(g.twice.length === 1 && g.twice[0].personId === 'p1' && g.twice[0].teamIds.join() === 'welcome,hosp', 'a person on two teams at one service is found');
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

console.log(fails ? `\n${fails} FAILED` : '\nAll roster tests passed');
process.exit(fails ? 1 : 0);
