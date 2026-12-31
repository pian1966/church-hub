/*
 * The Architect's read of pull request 808 (report-steps): the requests, made the same way for the real rules (trials/diff.mjs, on
 * GitHub's emulator) and for the copy (tests/fake-firebase.js, run on the reader's own computer). Made-up people only.
 * A sign-in is one to four people, each a Church Partner (P), an attender (A), someone with no record (N) or on the staff (S).
 * One of them acts (a): as poster (rel 1), keeper (rel 2), both (3) or neither (0). Whether "keeper" means by name or the church
 * secretary while none is chosen is the church's settings (the variant): the acting person's id is on both lists' candidates.
 */
export const DAY = 86400000;
export const DEL = { __del: true }, NOW = { __now: true };
export const K_IDS = ['kP', 'kA', 'kN', 'kS'];
export const VARIANTS = ['none', 'named', 'mixed'];
/** The church's settings: nobody chosen (the secretary keeps), keepers chosen by name, or chosen for the Marketplace only (somebody else). */
export function settings(v) {
  const base = { churchName: 'Test church', attendeeCan: ['names', 'write', 'board'], rosterTeam: [] };
  if (v === 'none') return Object.assign(base, { rosterExtra: K_IDS });
  if (v === 'named') return Object.assign(base, { rosterExtra: ['zs'], keepers: { board: K_IDS, market: K_IDS } });
  return Object.assign(base, { rosterExtra: K_IDS, keepers: { market: ['zs'] } });
}
const CAT = { P: 'Church Partner', A: 'Attender', S: 'Staff' };
/** Every person's record (a kind N has none). */
export function people() {
  const out = {};
  for (const k of ['P', 'A', 'S']) {
    for (let i = 1; i <= 4; i++) out['people/g' + k + i] = { firstName: 'G', lastName: k + i, familyRole: 'adult', category: CAT[k] };
    out['people/k' + k] = { firstName: 'K', lastName: k, familyRole: 'adult', category: CAT[k] };
  }
  return out;
}
const comps = (kinds, n) => n === 0 ? [''] : comps(kinds, n - 1).flatMap(s => kinds.map(k => s + k));
/** Every sign-in asked about. i is its number; email and role record are worked out from it. */
export function contexts() {
  const list = [];
  const add = (who, a, rel, more) => {
    const i = list.length, pin = !!(more && more.pin);
    const ids = who.split('').map((k, j) => (j === a && (rel & 2)) ? 'k' + k : 'g' + k + (j + 1));
    const c = Object.assign({ i, who, a, rel, role: 'member', pin, verified: !pin, ids, me: ids[a], tag: '' }, more || {});
    c.email = pin ? (1000 + i) + '-1@pin.church-hub.invalid' : 'c' + i + '@example.com';
    if (c.roleDoc === undefined) c.roleDoc = Object.assign({ role: c.role, personId: ids[0] }, ids.length > 1 ? { also: ids.slice(1) } : {});
    list.push(c);
  };
  // 1. Church Partner, attender, no record: every sign-in of one to four, each acting person, each relation
  let n = 0;
  for (let len = 1; len <= 4; len++) for (const who of comps(['P', 'A', 'N'], len)) for (let a = 0; a < len; a++) for (let rel = 0; rel < 4; rel++) {
    add(who, a, rel);
    if (n++ % 3 === 0 || (len === 4 && a === 3 && who.indexOf('P') === 3)) add(who, a, rel, { pin: true });   // a number and PIN: every third, and every four whose last is the only Church Partner
  }
  // 2. Someone on the staff (by category) on the sign-in
  for (const who of ['S', 'SA', 'AS', 'SN', 'NS', 'SP', 'PS', 'SS', 'AAAS', 'SAAA', 'ANSA', 'NNNS', 'SNNN']) for (let a = 0; a < who.length; a++) for (let rel = 0; rel < 4; rel++) add(who, a, rel);
  // 3. A staff role on the sign-in
  for (const role of ['admin', 'pastor', 'rosters', 'kids']) for (const who of ['A', 'P', 'N', 'AN', 'AAAA', 'AAAP', 'NNNN'])
    for (const a of new Set([0, who.length - 1])) for (let rel = 0; rel < 4; rel++) add(who, a, rel, { role, pin: role === 'kids' && who.length === 4 });
  // 4. Odd ones: nobody's sign-in, an address not verified, no access, two roles, no first person, a role record with nothing
  for (let rel = 0; rel < 4; rel++) {
    add('P', 0, rel, { roleDoc: null, tag: 'no access entry' });
    add('P', 0, rel, { verified: false, tag: 'address not verified' });
    add('P', 0, rel, { role: 'none', tag: 'role none' });
    add('AA', 1, rel, { roleDoc: { role: 'member', roles: ['member', 'kids'], personId: 'gA1', also: [rel & 2 ? 'kA' : 'gA2'] }, tag: 'two roles' });
    add('PP', 1, rel, { roleDoc: { role: 'member', also: [rel & 2 ? 'kP' : 'gP2'] }, tag: 'no first person' });
    add('PP', 1, rel, { roleDoc: { role: 'member', personId: '', also: [rel & 2 ? 'kP' : 'gP2'] }, tag: 'first person empty' });
    add('P', 0, rel, { roleDoc: { role: 'robot', personId: rel & 2 ? 'kP' : 'gP1' }, tag: 'robot role' });
  }
  return list;
}
/** Which settings a sign-in is asked under: all of them as a keeper; otherwise "none", and a quarter of them the others too. */
export function wants(c, v) {
  const h = (Math.imul(c.i + 1, 2654435761) >>> 16) & 3;
  if (c.rel & 2) return v !== 'mixed' || h === 0;
  return v === 'none' || h === 1;
}
/** A notice or listing with every box filled. */
export function item(p, poster, now, more) {
  const d = { title: 'A title', body: 'Body', personId: poster, name: 'Name', status: 'live', endsAt: now + 20 * DAY, renews: 0, note: 'A note', by: 'Keeper', decidedAt: 5, doneAt: 0,
    reports: [], createdAt: 'x', updatedAt: 'x' };
  Object.assign(d, p === 'board' ? { kind: 'thanks', phone: '012' } : { kind: 'free', price: 100, offer: true, condition: 'good', category: 'books', area: 'Howick', photos: 1, thumb: 't' });
  return Object.assign(d, more || {});
}
const OTHERS = n => Array.from({ length: n }, (z, i) => 'zo' + i);
/** What one sign-in asks about a notice (p = board) or a listing (market). k: u change, c make, g read, d delete. */
export function scenarios(c, p, now) {
  const me = c.me, poster = (c.rel & 1) ? me : 'zo', out = [];
  const u = (was, set) => out.push({ k: 'u', was: item(p, poster, now, was), set });
  const W = { status: 'waiting', by: '', decidedAt: 0 };   // waiting for a keeper, no decision on it
  // --- reports
  u({}, { reports: [me], updatedAt: 'y' });
  u({}, { reports: [me] });
  u({ reports: ['zq'] }, { reports: ['zq', me], updatedAt: 'y' });
  u({}, { reports: c.ids.slice(), updatedAt: 'y' });
  u({}, { reports: ['zq'], updatedAt: 'y' });
  u({ reports: ['zq', 'zr'] }, { reports: ['zq', me], updatedAt: 'y' });
  u({ reports: ['zq'] }, { reports: [], updatedAt: 'y' });
  u({ reports: ['zq'] }, { reports: [], by: 'K2', decidedAt: 6, note: '', updatedAt: 'y' });
  u({ reports: ['zq'] }, { reports: DEL });
  u({ reports: ['zq'] }, { reports: DEL, updatedAt: 'y', by: 'K2' });
  u({ reports: 'zq' }, { reports: [], updatedAt: 'y' });
  u({ reports: 'zq' }, { reports: [me] });
  u({ reports: 'zq' }, { reports: [me], by: 'K2' });
  u({}, { reports: [me], note: 'x' });
  u({}, { reports: [me], title: 'x' });
  u({}, { reports: [me], status: 'declined' });
  u({}, { reports: [me], by: 'K2', decidedAt: 6, updatedAt: 'y' });
  u({}, { reports: me });
  u({}, { reports: { a: me } });
  u({ status: 'waiting' }, { reports: [me] });
  u({ status: 'done' }, { reports: [me] });
  u({ status: 'change' }, { reports: [me] });
  u({ status: 'declined' }, { reports: [me], updatedAt: 'y' });
  u({}, { updatedAt: 'y' });
  u({}, { reports: [me], _at: 'x' });
  u({}, { reports: [me], _at: NOW });
  u({ _at: 'old' }, { reports: [me], updatedAt: 'y' });
  u({ _at: 'old' }, { reports: [me], _at: DEL });
  u({ _at: 'old' }, { status: 'done', doneAt: now, updatedAt: 'y', _at: DEL });
  u({ _at: 'old' }, { reports: [], by: 'K2', decidedAt: 6, _at: DEL });
  u({ reports: OTHERS(49) }, { reports: OTHERS(49).concat(me) });
  u({ reports: OTHERS(50) }, { reports: OTHERS(50).concat(me) });
  u({ reports: [me] }, { reports: [me, me], updatedAt: 'y' });
  u({ reports: ['zq'] }, { reports: [me, 'zq'] });
  u({}, { reports: ['zq', 'zr'], updatedAt: 'y' });
  u({ title: 'x'.repeat(81) }, { reports: [me] });
  // --- the poster's ways
  u({}, Object.assign({ title: 'Other', reports: [], updatedAt: 'y' }, W));
  u({ status: 'change', by: '', decidedAt: 0 }, { status: 'waiting', title: 'New', updatedAt: 'y' });
  u(W, { title: 'Edit', updatedAt: 'y' });
  u({}, { status: 'waiting' });
  u({ reports: ['zq'] }, { status: 'waiting', by: '', decidedAt: 0 });
  u({}, { status: 'done', doneAt: now, updatedAt: 'y' });
  u({ reports: ['zq'] }, { status: 'done', doneAt: now, updatedAt: 'y' });
  u({ reports: ['zq'] }, { status: 'done', doneAt: now, reports: [] });
  u(W, { status: 'done', doneAt: now, updatedAt: 'y' });
  u({}, { renews: 1, endsAt: now + 30 * DAY, updatedAt: 'y' });
  u({ renews: 2 }, { renews: 3, endsAt: now + 30 * DAY, updatedAt: 'y' });
  u({}, { renews: 1, endsAt: now + 40 * DAY, updatedAt: 'y' });
  u({}, { renews: 2, endsAt: now + 30 * DAY });
  u({ reports: ['zq'] }, { renews: 1, endsAt: now + 30 * DAY, reports: [] });
  u({}, { price: 50, updatedAt: 'y' });
  u({}, { price: 150, updatedAt: 'y' });
  u({ reports: ['zq'] }, { price: 50, reports: [] });
  u(W, { price: 50 });
  u({}, { personId: 'zq' });
  u({}, { personId: me, updatedAt: 'y' });
  u({}, { kind: p === 'board' ? 'need' : 'sale', updatedAt: 'y' });
  // --- a keeper's decisions
  u(W, { status: 'live', by: 'K2', decidedAt: 7, endsAt: now + 30 * DAY, updatedAt: 'y' });
  u(W, { status: 'change', note: 'Please mend', by: 'K2', decidedAt: 7, updatedAt: 'y' });
  u(W, { status: 'declined', note: 'Sorry', by: 'K2', decidedAt: 7, updatedAt: 'y' });
  u({ reports: ['zq'] }, { status: 'declined', reports: [], by: 'K2', decidedAt: 7, note: 'Sorry' });
  u({}, { status: 'live', endsAt: now + 40 * DAY });
  u({}, { note: 'x', title: 'y' });
  u({ status: 'done' }, { status: 'live', updatedAt: 'y' });
  u({}, { status: 'done', by: 'K2' });
  u({}, { note: 'x'.repeat(301) });
  u({}, { endsAt: now + 25 * DAY, updatedAt: 'y' });
  u({}, { title: '', reports: [me] });
  u({}, { secret: 1, reports: [me] });
  // --- making, reading, deleting
  const mk = more => out.push({ k: 'c', doc: item(p, me, now, Object.assign({ note: '' }, W, more)) });
  mk({}); mk({ personId: 'zq' }); mk({ status: 'live' }); mk({ reports: ['zq'] }); mk({ endsAt: now + 40 * DAY });
  for (const k of ['g', 'd']) {
    out.push({ k, was: item(p, poster, now, {}) }); out.push({ k, was: item(p, poster, now, W) }); out.push({ k, was: item(p, poster, now, { status: 'done' }) });
    out.push({ k, was: item(p, 'zo', now, { status: 'declined' }) });
  }
  return out;
}
