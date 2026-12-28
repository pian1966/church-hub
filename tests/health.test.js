// Run: node tests/health.test.js – the Church health checks (js/health.js): counts only, never names.
const Health = require('../js/health.js');
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ✓ ' : '  ✗ ') + msg); if (!cond) fails++; };
const today = '2026-11-25';
const P = (id, extra) => Object.assign({ id, firstName: id, familyRole: 'adult', category: 'Church Partner', email: id + '@example.com', mobile: '0821234567' }, extra);

console.log('Rostered but gone');
{
  const people = [P('a'), P('left', { active: false }), P('dead', { deceasedAt: '2026-01-01' }), P('merged', { mergedInto: 'a' })];
  const services = [{ id: 's1', date: '2026-11-29' }, { id: 's2', date: '2026-12-13' }, { id: 's3', date: '2026-12-20' }, { id: 's4', date: '2026-12-06', cancelled: true }, { id: 's0', date: '2026-11-22' }];
  const as = (service, person, status) => ({ serviceId: service, personId: person, status: status || 'accepted' });
  const assignments = [as('s1', 'a'), as('s1', 'left'), as('s2', 'dead', 'pending'), as('s3', 'left'), as('s4', 'left'), as('s0', 'left'), as('s1', 'left', 'declined'), as('s1', 'nobody'), as('s2', 'merged')];
  const g = Health.rosterGone({ today, people, services, assignments });
  ok(g.length === 4, 'turns in the next 3 weeks held by someone who left, died, was merged or is not on the records: 4 (not a cancelled service, a past one, a later one or one already declined)');
  ok(Health.rosterGone({ today, people, services, assignments: [as('s1', 'a')] }).length === 0, 'someone still at the church is fine');
}

console.log('Marriage records that disagree');
{
  const people = [
    P('w', { maritalStatus: 'Widowed', spouseId: 'h' }), P('h', { maritalStatus: 'Married', spouseId: 'w' }),                       // widowed, yet a living spouse is linked (only the widow is flagged)
    P('s', { maritalStatus: 'Single', keyDates: [{ label: 'Wedding anniversary', date: '2010-05-01' }] }),                           // anniversary but single
    P('one', { maritalStatus: 'Married', spouseId: 'two' }), P('two', { maritalStatus: 'Married' }),                                  // link one way only
    P('x', { maritalStatus: 'Married', spouseId: 'y' }), P('y', { maritalStatus: 'Married', spouseId: 'x' }),                        // fine
    P('late', { maritalStatus: 'Widowed', spouseId: 'gone' }), P('gone', { deceasedAt: '2025-01-01', active: false }),               // a late spouse is exactly right
    P('kid', { familyRole: 'child', maritalStatus: 'Single', keyDates: [{ label: 'Wedding anniversary', date: '2010-05-01' }] })
  ];
  const ids = Health.marriage({ people }).map(p => p.id).sort().join();
  ok(ids === 'one,s,w', 'flags: widowed with a living spouse linked, a wedding date on a single person, and a link that goes one way; not a matching pair, a late spouse or a child');
}

console.log('People who cannot be reached');
{
  const people = [P('ok'), P('noMail', { email: '' }), P('none', { email: 'unknown', mobile: '' }), P('child', { familyRole: 'child', email: '', mobile: '' }), P('gone', { active: false, email: '', mobile: '' }), P('visitor', { category: 'Attender', email: '', mobile: ' ' })];
  ok(Health.unreachable({ people }).map(p => p.id).join() === 'none,visitor', 'an adult with neither email nor mobile ("unknown" counts as none); not children, people who left, or anyone with one way to be reached');
}

console.log('Groups with no leader');
ok(Health.noLeader({ careGroups: [{ id: 'g1', leaderIds: ['a'] }, { id: 'g2', leaderIds: [] }, { id: 'g3' }, { id: 'g4', type: 'life', leaderIds: [] }] }).length === 3, 'Care Groups and Midweek Groups with nobody leading');

console.log('Retention');
{
  const people = [
    P('old', { active: false, archivedAt: '2023-01-10' }), P('recent', { active: false, archivedAt: '2026-06-01' }), P('dead', { active: false, deceasedAt: '2020-01-01', archivedAt: '2020-02-01' }),
    P('bin', { active: false, archivedAt: '2022-01-01', binnedAt: '2026-01-01' }), P('del', { active: false, firstName: 'Deleted', archivedAt: '2021-01-01' }), P('here', { archivedAt: '2020-01-01' })
  ];
  ok(Health.retention({ today, people, retentionMonths: 24 }).map(p => p.id).join() === 'old', 'left more than 24 months ago and not yet deleted (not recent leavers, the dead, deleted or binned)');
  ok(Health.retention({ today, people, retentionMonths: 12 }).map(p => p.id).join() === 'old', '12 months: the same here');
  ok(Health.retention({ today, people: [P('r', { active: false, archivedAt: '2025-06-01' })], retentionMonths: 12 }).length === 1 && Health.retention({ today, people: [P('r', { active: false, archivedAt: '2025-06-01' })] }).length === 0, 'the church’s retention period decides (24 months if not chosen)');
}

console.log('The whole list');
{
  const r = Health.run({ today, people: [P('a')], services: [], assignments: [], careGroups: [], addressMismatches: 2 });
  ok(r.map(x => x.id).join() === 'rosterGone,addresses,location,marriage,unreachable,noLeader,lateDeclines,thinTeams,trainees,retention', 'always the same checks in the same order');
  ok(r.find(x => x.id === 'location').count === 0 && Health.run({ today, people: [], location: 'missing' }).find(x => x.id === 'location').count === 1 && Health.run({ today, people: [], location: 'review' }).find(x => x.id === 'location').kind === 'review', 'the church’s location: nothing to look at unless it is missing or a hidden one is due for review');
  ok(r.find(x => x.id === 'addresses').count === 2 && r.every(x => ['weekly', 'fortnightly', 'monthly'].includes(x.cadence)), 'each has a count and how often to look');
  const q = Health.run({ today, people: [P('n1', { email: '', mobile: '' }), P('n2', { email: '', mobile: '' })] });
  const u = q.find(x => x.id === 'unreachable');
  ok(u.count === 2 && u.first === 'n1' && !JSON.stringify(u).includes('firstName'), 'it gives a count and the first person to open, not names');
  ok(Health.run().every(x => x.count === 0), 'no data: nothing flagged, no errors');
}


console.log('Roster health: late declines, thin teams, trainees');
{
  const svc = [{ id: 'old', date: '2026-11-22' }, { id: 'older', date: '2026-09-01' }, { id: 'next', date: '2026-12-13' }, { id: 'far', date: '2027-03-01' }, { id: 'cx', date: '2026-11-29', cancelled: true }];
  const dec = (id, serviceId, at) => ({ id, serviceId, status: 'declined', declinedAt: at });
  const a = [dec('l1', 'old', '2026-11-21 18:00'), dec('l2', 'old', '2026-11-22 07:00'), dec('e1', 'old', '2026-11-10 09:00'), dec('o1', 'older', '2026-08-31 09:00'),
    dec('c1', 'cx', '2026-11-28 09:00'), { id: 'n', serviceId: 'old', status: 'pending' }, { id: 'f', serviceId: 'next', status: 'declined', declinedAt: '2026-12-07 09:00' }];
  ok(Health.lateDeclines({ today, services: svc, assignments: a }).map(x => x.id).join() === 'l1,l2', 'late: the day before or the day of; not an early one, one older than 8 weeks, a cancelled service, a coming one, or a turn nobody gave up');
  const people = [P('a'), P('b'), P('c'), P('d', { active: false })];
  const pos = [{ id: 'door', needed: 1 }, { id: 'sound', needed: 2 }, { id: 'tea', needed: 1 }, { id: 'unused', needed: 1 }];
  const sk = (p, k, f, t) => ({ personId: p, positionId: k, frequency: f || 'weekly', trainee: t });
  const skills = [sk('a', 'door'), sk('b', 'door'), sk('a', 'sound'), sk('b', 'sound'), sk('c', 'sound', 'break'), sk('d', 'sound'), sk('a', 'tea', 'weekly', true), sk('b', 'tea', 'emergency')];
  const as = ['door', 'sound', 'tea'].map((positionId, i) => ({ id: 'x' + i, serviceId: 'next', positionId, status: 'pending' }));
  ok(Health.thinTeams({ today, services: svc, assignments: as, positions: pos, skills, people }).map(x => x.id).join() === 'sound,tea', 'thin: fewer regular volunteers than twice what it needs (a break, an emergency helper, a trainee or someone who left does not count); a role with no turns soon is left out');
  ok(Health.thinTeams({ today, services: svc, assignments: [{ id: 'z', serviceId: 'far', positionId: 'sound' }], positions: pos, skills, people }).length === 0, '…and turns more than 4 weeks away do not count');
  const thin = more => Health.thinTeams({ today, services: svc, assignments: as.slice(0, 1), positions: [{ id: 'door', needed: 1, times: ['08:00', '10:00'] }], skills: [sk('a', 'door'), Object.assign(sk('b', 'door'), more)], people }).length;
  ok(thin({ pause: { '08:00': '' } }) === 0 && thin({ at: { '08:00': 'emergency' } }) === 0 && thin({ pause: { '*': '2020-01-01' } }) === 0, 'thin: a break or emergency only at one service doesn’t leave someone out, nor a break that is over');
  ok(thin({ pause: { '08:00': '' }, at: { '10:00': 'emergency' } }) === 1 && thin({ pause: { '*': '' } }) === 1, '…only when everything they do in the position is one or the other');
  ok(Health.trainees({ skills }).length === 1, 'people still training are counted');
  const r = Health.run({ today, people, services: svc, assignments: a.concat(as), positions: pos, skills });
  ok(r.find(x => x.id === 'lateDeclines').count === 2 && r.find(x => x.id === 'lateDeclines').href === '#/rosters' && r.find(x => x.id === 'thinTeams').count === 2 && r.find(x => x.id === 'trainees').count === 1, 'the three lines are on the list with how many, and where to look');
  ok(!/"(a|b|c)"/.test(JSON.stringify(r.filter(x => /late|thin|trainees/.test(x.id)))), '…counts only, never a name');
}

console.log('Petty cash lines');
{
  const Petty = require('../js/petty.js');
  const tins = [{ id: 't', cash: 5, selfApprove: true, active: true }];
  const es = [{ id: 'x', tin: 't', toTin: 'u', type: 'transfer', amount: 100, status: 'waiting', date: '2026-11-01', by: 'a' }];
  const r = Health.run({ today, people: [], petty: Petty.health(tins, es, {}, today, [{ tin: 't', month: '2026-10' }]) });
  const n = id => (r.find(x => x.id === id) || {}).count;
  ok(!Health.run({ today }).some(x => /^petty/.test(x.id)), 'no petty cash lines unless the counts are given (switched off, or not every entry)');
  ok(r.filter(x => /^petty/.test(x.id)).length === 12, 'twelve petty cash checks with the counts');
  ok(n('pettyWaiting') === 1, 'a transfer waiting over a week is counted once');
  ok(n('pettyMismatch') === 1 && n('pettySelfTins') === 1 && n('pettyNotConfirmed') === 1, 'totals that don’t match, tins with their own approval, months to confirm');
  ok(r.find(x => x.id === 'pettyNotConfirmed').href === '#/petty/month' && r.find(x => x.id === 'pettyWaiting').href === '#/petty/waiting', 'each opens the page to put it right');
  const order = r.map(x => ['weekly', 'fortnightly', 'monthly'].indexOf(x.cadence));
  ok(order.every((v, i) => !i || v >= order[i - 1]), 'weekly first, then every 2 weeks, then monthly');
  ok(Petty.yearStart({}, '2026-12-02') === '2026-05-01' && Petty.yearStart({}, '2027-04-30') === '2026-05-01' && Petty.yearStart({ financeYearStart: 1 }, '2026-12-02') === '2026-01-01', 'the financial year starts in May unless set');
}

console.log('Pastoral care reminders by email');
{
  const l = Health.careMail({ failed: 2, noCopy: 1, sentMail: 5, flags: 3, mailWaiting: 0, state: 'reminders are on' });
  ok(l.length === 2 && l[0].id === 'careMailFailed' && l[0].count === 2 && l[0].href === '#/settings/reminders' && l[1].id === 'careMailAddress' && l[1].count === 1 && l[1].href === '#/people' && l.every(x => x.cadence === 'weekly' && !x.first),
    'the care robot’s two counts: could not be sent, address missing – each opens the page to put it right, and names nobody');
  ok(!/flags|3/.test(JSON.stringify(l)), '… never how many concerns or referrals are open');
  ok(Health.careMail(null).length === 0 && Health.careMail({ failed: 'x', noCopy: -1 }).every(x => x.count === 0), 'no lines before the robot has run, and only real counts');
}

{
  const l = Health.run({ today: '2026-12-12', people: [], careConcern: 'empty' }).filter(x => x.id === 'careConcern');
  ok(l.length === 1 && l[0].count === 1 && l[0].cadence === 'monthly' && l[0].href === '#/settings/visits', 'the concern contacts line is a monthly count that opens Settings → Pastoral care');
  ok(!Health.run({ today: '2026-12-12', people: [] }).some(x => x.id === 'careConcern' && x.count), 'no concern line when the list is right');
}
{
  const now = Date.parse('2027-03-10T12:00:00Z'), ago = d => new Date(now - d * 864e5).toISOString(), by = l => Object.fromEntries(l.map(x => [x.id, x.count]));
  ok(Health.push(undefined, undefined, now).every(x => x.count === 0), 'phone notifications: nothing before there is a record');
  const l = by(Health.push({ lastRun: ago(2), lastWork: ago(1), nudgeFailed: 2, devicesOff: 1 }, { lastRun: ago(0), nudgeFailed: 1, devicesOff: 0 }, now));
  ok(l.pushFailed === 3 && l.pushGone === 1 && l.pushStopped === 1, '…failed and taken off are added up, and a robot not seen for a day is said');
  const old = by(Health.push({ lastRun: ago(0.5), lastWork: ago(9), nudgeFailed: 2, devicesOff: 2 }, { lastRun: ago(9), nudgeFailed: 4 }, now));
  ok(old.pushFailed === 0 && old.pushGone === 0 && old.pushStopped === 0, '…old counts are not repeated, and a robot seen today is running');
}

console.log(fails ? '\n' + fails + ' FAILED' : '\nAll health tests passed');
process.exit(fails ? 1 : 0);