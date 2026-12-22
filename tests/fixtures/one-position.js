/*
 * Made-up churches in which every person serves in ONE position, for test 7 of docs/architecture/handover/per-service-frequency-design.md:
 * "for a person with one position, auto-fill gives exactly the roster it gives today". Everything is worked out from a fixed seed, so it
 * is the same on every computer. one-position-rosters.json holds what auto-fill gave for each on main at 1805bb1 (version 0.160.16),
 * before "how often" was read for each service. Never make that file again from a newer engine: it is the "before" of the comparison.
 *   node tests/fixtures/one-position.js <path to an old js/roster.js> > tests/fixtures/one-position-rosters.json
 */
const crypto = require('crypto');
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const addDays = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const FREQS = ['weekly', 'fortnightly', 'monthly', 'monthly', 'occasional', 'quarterly', 'emergency', 'break', '', undefined];
const FIRST = ['Anna', 'Ben', 'Cele', 'Dudu', 'Ethan', 'Faith', 'Gugu', 'Hope', 'Isaac', 'Jabu'], LAST = ['Adams', 'Brown', 'Cele', 'Dube'];

/** One church: { data, ids (the services to fill), opts }. */
function church(seed) {
  const r = rng(seed * 7919 + 13), pick = l => l[Math.floor(r() * l.length)], chance = p => r() < p;
  const slots = seed % 3 === 0 ? ['08:00'] : seed % 3 === 1 ? ['08:00', '10:00'] : ['08:00', '10:00', '17:00'];
  const positions = ['door', 'tea', 'reader', 'sound', 'creche'].slice(0, 3 + seed % 3).map((id, i) => {
    const p = { id, teamId: i % 2 ? 'hosp' : 'sunday', name: id[0].toUpperCase() + id.slice(1), needed: 1 + Math.floor(r() * 2) };
    if (chance(0.3)) p.times = slots.filter(() => chance(0.7));
    if (chance(0.2)) p.neededBy = { [slots[0]]: 2 };
    if (id === 'reader' && chance(0.3)) p.communion = true;
    return p;
  });
  const people = [], skills = [], n = 12 + Math.floor(r() * 16);
  for (let i = 0; i < n; i++) {
    const p = { id: 'p' + i, firstName: pick(FIRST), lastName: pick(LAST), active: !chance(0.04) };
    if (chance(0.15)) p.serveMany = true;
    people.push(p);
    const k = { personId: p.id, positionId: pick(positions).id, frequency: pick(FREQS) };
    if (k.frequency === undefined) delete k.frequency;
    if (chance(0.5)) k.times = slots.filter(() => chance(0.6));
    if (chance(0.08)) k.trainee = true;
    skills.push(k);
  }
  const services = [], start = '2027-01-03';
  for (let w = -10; w < 13; w++) slots.forEach(t => services.push({ id: 's' + (w + 10) + '-' + t, date: addDays(start, w * 7), time: t, name: t, slot: t }));
  if (chance(0.4)) services.push({ id: 'gf', date: '2027-03-26', time: '09:00', name: 'Good Friday', slot: 'good-friday' });
  if (chance(0.3)) services.push({ id: 'odd', date: '2027-02-10', time: '', name: 'A Wednesday' });
  if (services.some(s => s.id === 'gf')) positions[0].times = (positions[0].times || slots).concat(['good-friday']);
  const assignments = [];
  services.forEach(s => skills.forEach(k => {
    const past = s.date < start;
    if (!chance(past ? 0.10 : 0.02)) return;
    if (k.times && k.times.length && s.slot && !k.times.includes(s.slot)) return;
    if (assignments.some(a => a.serviceId === s.id && a.personId === k.personId)) return;
    const a = { id: 'h' + assignments.length, serviceId: s.id, positionId: k.positionId, personId: k.personId, status: chance(0.12) ? 'declined' : past ? 'accepted' : 'pending' };
    if (k.trainee) a.trainee = true;
    assignments.push(a);
  }));
  const groups = [], some = m => people.slice().sort((a, b) => (a.id + seed < b.id + seed ? -1 : 1)).filter(() => chance(0.25)).slice(0, m).map(p => p.id);
  if (chance(0.5)) groups.push({ id: 'g1', name: 'A family', kind: 'together', strength: chance(0.5) ? 'must' : 'prefer', memberIds: some(3) });
  if (chance(0.5)) groups.push({ id: 'g2', name: 'Apart', kind: 'apart', memberIds: some(2) });
  if (seed % 4 === 0) {   // two teams that serve together
    const seat = skills.filter(k => !k.trainee).slice(0, 6);
    [seat.slice(0, 3), seat.slice(3, 6)].forEach((l, i) => l.length && groups.push({ id: 'L' + i, kind: 'lineup', name: 'Team ' + 'AB'[i], teamId: positions.find(p => p.id === l[0].positionId).teamId, order: i,
      memberIds: l.map(k => k.personId), seats: l.map(k => ({ id: k.personId, p: k.positionId, n: '' })), times: [slots[0]], every: i ? 'monthly' : 'fortnightly', ifAway: 'standin' }));
  }
  const away = people.filter(() => chance(0.2)).map(p => { const from = addDays(start, Math.floor(r() * 80)); return { personId: p.id, from, to: addDays(from, Math.floor(r() * 21)), reason: 'Away' }; });
  const data = { people, positions, skills, services, assignments, groups, away, specialSlots: ['good-friday'], noCommunion: services.filter(s => +s.date.slice(8) > 7).map(s => s.id),
    staffIds: people.filter(() => chance(0.1)).map(p => p.id), rosterDouble: seed % 2 === 1 };
  return { data, ids: services.filter(s => s.date >= start).map(s => s.id), opts: seed % 5 === 0 ? { emergency: true } : {} };
}
/** What auto-fill gives, short enough to read, with a fingerprint of the whole answer (reasons, gaps and teams included). */
function rosterOf(R, seed) {
  const c = church(seed), out = R.autoFill(c.data, c.ids, c.opts);
  return { seed, places: out.assignments.map(a => a.serviceId + ' ' + a.positionId + ' ' + a.personId + (a.trainee ? ' learning' : '') + (a.lineupId ? ' ' + a.lineupId : '')).join('; '),
    gaps: out.gaps.length, print: crypto.createHash('sha256').update(JSON.stringify(out)).digest('hex').slice(0, 24) };
}
const SEEDS = 20;
module.exports = { church, rosterOf, SEEDS };
if (require.main === module) {
  const R = require(require('path').resolve(process.argv[2])), l = [];
  for (let i = 1; i <= SEEDS; i++) l.push(rosterOf(R, i));
  console.log('[\n' + l.map(x => JSON.stringify(x)).join(',\n') + '\n]');
}
