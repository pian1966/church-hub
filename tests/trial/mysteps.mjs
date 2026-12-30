/*
 * TRIAL ONLY (the Architect's read of pull request 806: the earlier paths and the builder's, and the read's own, R..). NEVER FOR MAIN.
 * Rule steps of the Architect's own ways through the event sign-up and settings rules, with the method of tools/rule-steps.mjs
 * (a padding of known cost in front of the rule line; the largest padding that still fits), on these rules (H), on main's (M), and on
 * cut-down copies that measure one part of a rule at a time.   node tests/trial/run-steps.mjs <shard> <of>
 */
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import firebase from 'firebase/compat/app';
import 'firebase/compat/firestore';
firebase.setLogLevel('silent');
const H = readFileSync(new URL('./head.rules', import.meta.url), 'utf8');
const NUL = readFileSync(new URL('./null.rules', import.meta.url), 'utf8');
const M = readFileSync(new URL('./main.rules', import.meta.url), 'utf8');
const swap = (rules, from, to) => { if (rules.indexOf(from) < 0) throw new Error('not found: ' + from.slice(0, 60)); return rules.replace(from, to); };
const RULES = { H, M, N: NUL };

const TERM = 'request.time != null';
const tree = n => n <= 1 ? TERM : '(' + tree(n >> 1) + ' && ' + tree(n - (n >> 1)) + ')';
const pad = n => n ? tree(n) + ' && ' : '';
let runs = 0;
function padded(rules, anchor, n) {
  const [from, line] = Array.isArray(anchor) ? anchor : ['', anchor];
  const at = rules.indexOf(line, rules.indexOf(from)); if (at < 0 || rules.indexOf(from) < 0) throw new Error('anchor not found: ' + line);
  const ifAt = rules.indexOf(': if ', at) + 5;
  return rules.slice(0, ifAt) + pad(n) + rules.slice(ifAt);
}
let lastWhy = '';
async function tryOnce(rules, path, n) {
  let env;
  try { env = await initializeTestEnvironment({ projectId: 'demo-st-' + process.pid + '-' + (++runs), firestore: { rules: padded(rules, path.anchor, n) } }); }
  catch (e) { console.log('  (rules with ' + n + ' terms would not load: ' + String(e.message).slice(0, 200) + ')'); return false; }
  try {
    await env.withSecurityRulesDisabled(async c => { const f = c.firestore(); for (const [p, d] of Object.entries(path.seed())) await f.doc(p).set(d); });
    const db = email => env.authenticatedContext('uid-' + email, { email, email_verified: true }).firestore();
    await path.run(db);
    return true;
  } catch (e) { if (n === 0) path.why = String(e.message).replace(/\s+/g, ' ').replace(/^7 PERMISSION_DENIED: ?/, '').trim(); return false; } finally { await env.cleanup(); }
}
async function fits(rules, path, top) {
  if (!(await tryOnce(rules, path, 0))) return -1;
  let lo = 0, hi = top || 700;
  if (!top) while (await tryOnce(rules, path, hi)) { lo = hi; hi += 700; if (hi > 5000) return hi; }
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (await tryOnce(rules, path, mid)) lo = mid; else hi = mid; }
  return lo;
}
const AT_ONCE = 4;
async function all(jobs) {
  const out = new Array(jobs.length); let next = 0;
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, jobs.length) }, async () => { while (next < jobs.length) { const i = next++; out[i] = await jobs[i](); } }));
  return out;
}

const today = new Date().toISOString().slice(0, 10);
const P = cat => ({ firstName: 'Made', lastName: 'Up', familyRole: 'adult', category: cat || 'Church Partner', active: true });
const PT = 'Church Partner', AT = 'Attender';
const church = { churchName: 'Test church', seniorPastorId: 'r1', careCoordIds: ['c1'], communionIds: [], careConcernIds: ['w1'], secretaryIds: ['s1'], carers: { visits: ['q4'] }, careRemindOn: true, attendeeCan: ['names', 'write'] };
const base = st => ({ 'settings/church': Object.assign({}, church, st), 'roles/robot@example.com': { role: 'robot', uid: 'uid-robot@example.com' }, 'people/s1': P(), 'people/x1': P() });
// the sign-in: who@example.com for n people q1..qn with these categories (role, more: on the access entry)
const sign = (role, cats, more) => { const ids = cats.map((c, i) => 'q' + (i + 1)), o = { 'roles/who@example.com': Object.assign({ role, personId: ids[0] }, ids.length > 1 ? { also: ids.slice(1) } : {}, more) };
  ids.forEach((id, i) => { o['people/' + id] = P(cats[i]); }); return o; };
const FOURP = [PT, PT, PT, PT], LASTP = [AT, AT, AT, PT];
const eventOn = more => Object.assign({ title: 'Breakfast', date: today, time: '07:30', who: 'all', signup: true, guests: 5, email: true, status: 'live', byId: 'c1', byName: 'Made up', createdAt: today, updatedAt: today }, more);
const ELEVEN = ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8', 'm9', 'm10', 'm11'];
const up = (by, more, n) => Object.assign({ eventId: 'es1', by, people: (n === 1 ? [] : ELEVEN).concat(by), names: (n === 1 ? [] : ELEVEN).concat(by).map(() => 'Made up'), guests: 1, email: '', lang: 'en', mailed: [], createdAt: today, updatedAt: today }, more);
const EU = ['match /eventSignups/{id}', '      allow update: if '], ECR = ['match /eventSignups/{id}', '      allow create: if '], KA = ['match /settings/{doc}', '      allow update: if (admin()'];
const who = db => db('who@example.com');
// an update of the sign-up of `by` (as it was: was) with `set`; ev: the event (null: deleted since); st: more settings
const U = (id, on, what, o) => ({ id, on, what, anchor: EU,
  seed: () => Object.assign(base(o.st), sign(o.role, o.cats, o.more), o.ev === null ? {} : { 'events/es1': eventOn(o.ev) }, { ['eventSignups/es1_' + o.by]: up(o.by, o.was, o.n) }),
  run: db => who(db).doc('eventSignups/es1_' + o.by).update(o.set) });
const C = (id, on, what, o) => ({ id, on, what, anchor: ECR,
  seed: () => Object.assign(base(o.st), sign(o.role, o.cats, o.more), { 'events/es1': eventOn(o.ev) }),
  run: db => who(db).doc('eventSignups/es1_' + o.by).set(up(o.by, o.was, o.n)) });
const SEN = { seniorPastorId: 'q4', rosterExtra: ['s1'], rosterTeam: ['c1', 's1'], keepers: { petty: ['s1'] } };
const K = (id, on, what, o) => ({ id, on, what, anchor: KA,
  seed: () => Object.assign(base(Object.assign({}, SEN, o.st)), sign('pastor', o.cats || FOURP, o.more), o.docs),
  run: db => who(db).doc('settings/church').update(o.set) });
const G2 = { guests: 2, updatedAt: today + ' 11:00' }, tick = { can: ['settings'] }, SEC = { rosterExtra: ['q4'] }, SEC1 = { rosterExtra: ['q1'] };
const at24 = '2027-01-02T10:00:00.000Z';
const PATHS = [
  // --- the watched way and its neighbours ---
  { id: 'E01', on: ['H', 'M'], what: 'ES as the tool has it: staff, 4th, not an organiser, change a sign-up of 12 they added (whole record written)', anchor: EU,
    seed: () => Object.assign(base(), sign('rosters', FOURP), { 'events/es1': eventOn(), 'eventSignups/es1_x1': up('x1', { addedBy: 'q4' }) }),
    run: db => who(db).doc('eventSignups/es1_x1').set(Object.assign(up('x1', { addedBy: 'q4' }), G2)) },
  U('E02', ['H'], 'ES, but Children\'s ministry with two roles, three secretaries named, every box of the sign-up filled', { role: 'kids', more: { roles: ['kids', 'member'] }, cats: FOURP, st: { rosterExtra: ['s1', 's2', 's3'] }, by: 'x1', was: { addedBy: 'q4' }, set: Object.assign({ people: ELEVEN.concat('x1'), names: ELEVEN.concat('x1') }, G2) }),
  U('E03', ['H'], 'ES, with 30 organisers chosen by name (not them)', { role: 'rosters', cats: FOURP, st: { organisers: { events: Array.from({ length: 30 }, (x, i) => 'o' + i) } }, by: 'x1', was: { addedBy: 'q4' }, set: G2 }),
  U('E04', ['H'], 'ES, added by the first on the sign-in and handed to the fourth', { role: 'rosters', cats: FOURP, by: 'x1', was: { addedBy: 'q1' }, set: Object.assign({ addedBy: 'q4' }, G2) }),
  // --- the staff member who added it, their own sign-up, clearing the marks (the own way fails late) ---
  U('E05', ['H', 'M'], 'staff, 4th, own sign-up of 12 added by themselves: clears the reminder marks', { role: 'rosters', cats: FOURP, by: 'q4', was: { addedBy: 'q4', mailed: ['3'] }, set: { mailed: [], updatedAt: 'y' } }),
  U('E06', ['H'], 'the same, three secretaries named', { role: 'rosters', cats: FOURP, st: { rosterExtra: ['s1', 's2', 's3'] }, by: 'q4', was: { addedBy: 'q4', mailed: ['3', '1'] }, set: { mailed: [], updatedAt: 'y' } }),
  U('E07', ['H', 'M', 'Mrab', 'Mc'], 'staff alone on the sign-in, own sign-up (1 person) added by themselves: clears the marks', { role: 'rosters', cats: [PT], by: 'q1', n: 1, was: { addedBy: 'q1', mailed: ['3'] }, set: { mailed: [], updatedAt: 'y' } }),
  // --- an organiser's own sign-up ---
  U('E08', ['H', 'M', 'Mra', 'Mb'], 'an Administrator alone, own sign-up (1 person), the event deleted since', { role: 'admin', cats: [PT], by: 'q1', n: 1, ev: null, set: G2 }),
  U('E09', ['H', 'M', 'Mra', 'Mb'], 'the church secretary alone (a member), own sign-up (1 person), the event deleted since', { role: 'member', cats: [PT], st: SEC1, by: 'q1', n: 1, ev: null, set: G2 }),
  U('E10', ['H', 'M', 'Mra', 'Mb'], 'the secretary alone, own sign-up, an event for Church Partners, more guests than it allows', { role: 'member', cats: [PT], st: SEC1, by: 'q1', n: 1, ev: { who: 'partners' }, set: { guests: 7, updatedAt: 'y' } }),
  U('E11', ['H', 'M'], 'the secretary alone, own sign-up of 12, the event cancelled', { role: 'member', cats: [PT], st: SEC1, by: 'q1', ev: { status: 'cancelled' }, set: G2 }),
  U('E12', ['H', 'M'], 'the secretary, 4th and the only Church Partner of four, own sign-up of 12, the event cancelled', { role: 'member', cats: LASTP, st: SEC, by: 'q4', ev: { status: 'cancelled' }, set: G2 }),
  U('E13', ['H', 'M', 'Hs'], 'the secretary, 4th and the only Church Partner of four, own sign-up of 12, an event for Church Partners without email: asks for email', { role: 'member', cats: LASTP, st: SEC, by: 'q4', ev: { who: 'partners', email: false }, set: { email: 'made@example.com', updatedAt: 'y' } }),
  U('E14', ['H', 'M'], 'the secretary, 4th and the only Church Partner of four, changes someone else\'s sign-up of 12', { role: 'member', cats: LASTP, st: SEC, by: 'x1', set: G2 }),
  U('E15', ['H'], 'an organiser by name, 4th and the only Church Partner of four, changes someone else\'s sign-up of 12', { role: 'member', cats: LASTP, st: { organisers: { events: ['s1', 'q4'] } }, by: 'x1', set: G2 }),
  U('E16', ['H', 'M'], 'the secretary, 4th of four Church Partners, own sign-up of 12, the event deleted since', { role: 'member', cats: FOURP, st: SEC, by: 'q4', ev: null, set: G2 }),
  // --- a member's own sign-up for an event for Church Partners: where the first Church Partner stands on the sign-in ---
  U('E17a', ['H'], 'a member, four on the sign-in, the 1st the only Church Partner: own sign-up of 12, event for Church Partners', { role: 'member', cats: [PT, AT, AT, AT], by: 'q1', ev: { who: 'partners' }, set: G2 }),
  U('E17b', ['H'], 'the same, the 2nd the only Church Partner', { role: 'member', cats: [AT, PT, AT, AT], by: 'q2', ev: { who: 'partners' }, set: G2 }),
  U('E17c', ['H', 'M'], 'the same, the 3rd the only Church Partner', { role: 'member', cats: [AT, AT, PT, AT], by: 'q3', ev: { who: 'partners' }, set: G2 }),
  U('E17d', ['H', 'M', 'Hs', 'Hr'], 'the same, the 4th the only Church Partner (the builder\'s E4)', { role: 'member', cats: LASTP, by: 'q4', ev: { who: 'partners' }, set: G2 }),
  U('E18', ['H', 'Hs'], 'E17d with one person on the sign-up', { role: 'member', cats: LASTP, by: 'q4', n: 1, ev: { who: 'partners' }, set: G2 }),
  U('E19', ['H'], 'three on the sign-in, the 3rd the only Church Partner: own sign-up of 12, event for Church Partners', { role: 'member', cats: [AT, AT, PT], by: 'q3', ev: { who: 'partners' }, set: G2 }),
  U('E20', ['H'], 'two on the sign-in, the 2nd the only Church Partner: the same', { role: 'member', cats: [AT, PT], by: 'q2', ev: { who: 'partners' }, set: G2 }),
  U('E21', ['H', 'M', 'Hs'], 'a member, 4th of four Church Partners, own sign-up of 12, an event for everyone', { role: 'member', cats: FOURP, by: 'q4', set: G2 }),
  U('E22', ['H'], 'an attendee alone, own sign-up of 12, an event for everyone', { role: 'member', cats: [AT], by: 'q1', set: G2 }),
  U('E23', ['H', 'M'], 'four attendees on one sign-in, the 4th changes their own sign-up of 12, an event for everyone', { role: 'member', cats: [AT, AT, AT, AT], by: 'q4', set: G2 }),
  U('E27', ['H', 'M'], 'a member, 4th of four Church Partners, own sign-up of 12, event for Church Partners', { role: 'member', cats: FOURP, by: 'q4', ev: { who: 'partners' }, set: G2 }),
  // --- making a sign-up ---
  C('E24a', ['H'], 'making one: four on the sign-in, the 1st the only Church Partner, 12 people, event for Church Partners', { role: 'member', cats: [PT, AT, AT, AT], by: 'q1', ev: { who: 'partners' } }),
  C('E24c', ['H', 'M'], 'making one: the 3rd the only Church Partner', { role: 'member', cats: [AT, AT, PT, AT], by: 'q3', ev: { who: 'partners' } }),
  C('E24d', ['H', 'M', 'Hcs'], 'making one: the 4th the only Church Partner', { role: 'member', cats: LASTP, by: 'q4', ev: { who: 'partners' } }),
  C('E25', ['H', 'M'], 'making one: staff, 4th, add someone with 11 others from a paper sheet', { role: 'rosters', cats: FOURP, by: 'x1', was: { addedBy: 'q4' } }),
  C('E26', ['H', 'M', 'Hcs'], 'making one: a member, 4th of four Church Partners, 12 people, an event for everyone', { role: 'member', cats: FOURP, by: 'q4' }),
  // --- the church's settings ---
  K('K01', ['H', 'M'], 'KP as the tool has it: the Senior Pastor with the tick, 4th, chooses the petty cash Keepers', { more: tick, set: { keepers: { petty: ['c1'] } } }),
  K('K02', ['H'], 'KP, with the level and the own-spend switch too, beside Keepers of the board, old care boxes filled', { more: tick, st: { keepers: { board: ['s1'], petty: ['s1'] }, pettyLevel: 50000, pettySelfApprove: false, visitsKeep: 24, pastorCan: ['settings'], seniorCan: ['leave'] },
    set: { keepers: { board: ['s1'], petty: ['c1'] }, pettyLevel: 60000, pettySelfApprove: true } }),
  K('K03', ['H', 'M'], 'the Senior Pastor with the tick, 4th: the librarians and the date', { more: tick, set: { librarianIds: ['c1'], librarianReviewedAt: at24 } }),
  K('K04', ['H', 'M'], 'the Senior Pastor without the tick, 4th: what attendees may do', { set: { attendeeCan: ['names', 'board'] } }),
  K('K05', ['H', 'M'], 'the Senior Pastor without the tick, 4th: the librarians and the date', { set: { librarianIds: ['c1'], librarianReviewedAt: at24 } }),
  K('K06', ['H', 'M'], 'a Pastor with the tick, 4th: adds the secretary to those told why, the saved team lacks two coordinators', { more: tick, st: { seniorPastorId: 'r1', rosterExtra: [], rosterTeam: ['c1'] },
    docs: { 'people/t1': Object.assign(P(), { appRole: 'member' }), 'people/t2': Object.assign(P(), { appRole: 'rosters' }), 'people/t3': Object.assign(P(), { appRole: 'admin' }) }, set: { rosterExtra: ['t1'], rosterTeam: ['c1', 't1', 't2', 't3'] } }),
  K('K07', ['H'], 'the same, the Pastor alone on the sign-in', { more: tick, cats: [PT], st: { seniorPastorId: 'r1', rosterExtra: [], rosterTeam: ['c1'] },
    docs: { 'people/t1': Object.assign(P(), { appRole: 'member' }), 'people/t2': Object.assign(P(), { appRole: 'rosters' }), 'people/t3': Object.assign(P(), { appRole: 'admin' }) }, set: { rosterExtra: ['t1'], rosterTeam: ['c1', 't1', 't2', 't3'] } }),
  K('K08', ['H', 'M'], 'the Senior Pastor with the tick, 4th: the petty cash level', { more: tick, set: { pettyLevel: 20000 } }),
  K('K09', ['H', 'M'], 'the Senior Pastor without the tick, 4th: the Keepers', { set: { keepers: { petty: ['c1'] } } }),
  K('K10', ['H', 'M'], 'the Senior Pastor with the tick, 1st of four: the Keepers', { more: tick, st: { seniorPastorId: 'q1' }, set: { keepers: { petty: ['c1'] } } }),
  K('K11', ['H', 'M'], 'the Senior Pastor with the tick, 4th: what attendees may do', { more: tick, set: { attendeeCan: ['names', 'board'] } }),
  K('K12', ['H', 'M'], 'the Senior Pastor with the tick, 4th: the church\'s name', { more: tick, set: { churchName: 'Other' } })
];

const NA = ['match /names/{id}', '      allow read: if '];
const N = (id, on, what, cats) => ({ id, on, what, anchor: NA, seed: () => Object.assign(base(), sign('member', cats), { 'names/x1': { firstName: 'Made', lastName: 'Up' } }), run: db => who(db).doc('names/x1').get() });
const AT4 = [AT, AT, AT, AT];
const PATHS2 = [
  U('F01', ['H'], 'the secretary, 4th of four, the 2nd the first Church Partner, own sign-up of 12, the event deleted since', { role: 'member', cats: [AT, PT, PT, PT], st: SEC, by: 'q4', ev: null, set: G2 }),
  U('F02', ['H'], 'the same, the 3rd the first Church Partner', { role: 'member', cats: [AT, AT, PT, PT], st: SEC, by: 'q4', ev: null, set: G2 }),
  U('F03', ['H', 'M'], 'the secretary, 4th of four Church Partners, takes one person off her own sign-up of 12 for a cancelled event', { role: 'member', cats: FOURP, st: SEC, by: 'q4', ev: { status: 'cancelled' }, set: { people: ELEVEN.slice(1).concat('q4'), names: ELEVEN.slice(1).concat('q4') } }),
  U('F04', ['H'], 'the secretary, 4th of four Church Partners, own sign-up of 12, event for Church Partners, more guests than it allows', { role: 'member', cats: FOURP, st: SEC, by: 'q4', ev: { who: 'partners' }, set: { guests: 7, updatedAt: 'y' } }),
  U('F05', ['H', 'M'], 'the pull request\'s own check (line 60): an organiser by name, 4th of four Church Partners, a sign-up of another on the sign-in, the event deleted since', { role: 'member', cats: FOURP, st: { rosterExtra: [], organisers: { events: ['q4'] } }, by: 'q2', n: 1, ev: null, set: { guests: 7, updatedAt: 'y' } }),
  U('F06', ['H'], 'the secretary, 2nd of two Church Partners on a sign-in, own sign-up of 12, the event deleted since', { role: 'member', cats: [PT, PT], st: { rosterExtra: ['q2'] }, by: 'q2', ev: null, set: G2 }),
  U('F07', ['H'], 'the secretary alone, own sign-up of 12, the event deleted since', { role: 'member', cats: [PT], st: SEC1, by: 'q1', ev: null, set: G2 }),
  U('F09', ['H', 'M'], 'an organiser by name alone (a member), own sign-up of 12, the event deleted since', { role: 'member', cats: [PT], st: { organisers: { events: ['q1'] } }, by: 'q1', ev: null, set: G2 }),
  U('F10', ['H', 'M'], 'the secretary, 4th of four Church Partners, changes someone else\'s sign-up of 12', { role: 'member', cats: FOURP, st: SEC, by: 'x1', set: G2 }),
  U('F11', ['H', 'M'], 'the secretary alone changes someone else\'s sign-up of 12', { role: 'member', cats: [PT], st: SEC1, by: 'x1', set: G2 }),
  U('F12', ['Hp'], 'one look-up a person: a member, 4th and the only Church Partner of four, own sign-up of 12, event for Church Partners (E17d)', { role: 'member', cats: LASTP, by: 'q4', ev: { who: 'partners' }, set: G2 }),
  C('F13', ['Hp'], 'one look-up a person: making that sign-up (E24d)', { role: 'member', cats: LASTP, by: 'q4', ev: { who: 'partners' } }),
  U('F14', ['Hp'], 'one look-up a person: the secretary, 4th and the only Church Partner of four, changes someone else\'s sign-up (E14)', { role: 'member', cats: LASTP, st: SEC, by: 'x1', set: G2 }),
  U('F15', ['Hp'], 'one look-up a person: E13 (her own, event for Church Partners without email: asks for email)', { role: 'member', cats: LASTP, st: SEC, by: 'q4', ev: { who: 'partners', email: false }, set: { email: 'made@example.com', updatedAt: 'y' } }),
  U('F16', ['Hp'], 'one look-up a person: E12 (her own, the event cancelled)', { role: 'member', cats: LASTP, st: SEC, by: 'q4', ev: { status: 'cancelled' }, set: G2 }),
  U('F21', ['Hp'], 'one look-up a person: E17c (the 3rd the only Church Partner)', { role: 'member', cats: [AT, AT, PT, AT], by: 'q3', ev: { who: 'partners' }, set: G2 }),
  N('F17', ['H', 'M', 'Hp'], 'four attendees on one sign-in read a name (Settings lets attendees see names)', AT4),
  N('F18', ['H'], 'three attendees on one sign-in read a name', [AT, AT, AT]),
  N('F19', ['H'], 'one attendee reads a name', [AT]),
  N('F20', ['H'], 'four on one sign-in, the 4th the only Church Partner, read a name', LASTP),
  U('F22', ['H'], 'four attendees on one sign-in, the 4th changes their own sign-up for an event for Church Partners (the rules refuse it)', { role: 'member', cats: AT4, by: 'q4', ev: { who: 'partners' }, set: G2 })
];
const LAST = LASTP, own = (id, what, o) => U(id, [], what, Object.assign({ role: 'member', cats: LAST, st: SEC, by: 'q4', set: G2 }, o)), BYNAME = { organisers: { events: ['q4'] } };
const MA = "      allow create: if anyone() && okAt()\n        && (!id.matches('^(chain|needed|rr|rl";
const item = (by, status) => ({ kind: 'need', title: 'Made up', body: 'Made up', phone: '', personId: by, name: 'Made', status, endsAt: Date.now() + 20 * 86400000, renews: 0, note: '', by: '', decidedAt: 0, doneAt: 0, reports: [], createdAt: 'x', updatedAt: 'x' });
const MSG = (id, what, o) => ({ id, on: [], what, anchor: MA, seed: () => Object.assign(base(o.st), sign(o.role || 'member', o.cats || LAST), { 'events/es1': eventOn(), 'board/b1': item('x1', o.status || 'live'), 'services/k1': { date: today, time: '23:59', name: 'Evening', cancelled: true }, 'rosterConfig/main': { draftsOn: true },
    'people/r1': Object.assign(P('Staff'), { appRole: 'pastor' }), 'assignments/k1': { serviceId: 'k1', positionId: 'kp', personId: 'x1', status: 'accepted', state: 'published', periodId: today.slice(0, 7), teamId: 'kt' }, 'messages/m1': { kind: 'direct', fromId: 'x1', to: ['q4'], body: 'Hello' } }),
  run: db => who(db).doc('messages/n1').set(Object.assign({ kind: 'direct', fromId: 'q4', fromName: 'Made Up', to: ['x1'], body: 'Hello', title: '', groupId: '', audience: '', deliveredBy: ['q4'], readBy: ['q4'] }, o.m)) });
const ONE = (id, what, anchor, path, o) => ({ id, on: [], what, anchor, seed: () => Object.assign(base(o.st), sign('member', o.cats || LAST), { 'events/es1': eventOn({ who: 'partners' }), 'board/b1': item('x1', o.status || 'live'), 'market/b1': Object.assign(item('x1', o.status || 'live'), { kind: 'sale' }), 'marketPhotos/b1': { data: ['x'] }, 'eventSignups/es1_x1': up('x1'), 'directory/x1': { firstName: 'Made' }, 'photos/x1': { data: 'x' }, 'names/x1': { firstName: 'Made' }, 'visitPlaces/v1': { name: 'x' }, 'bookReviews/x1~b': { hidden: false, personId: 'x1' } }), run: db => o.run(who(db).doc(path)) });
const rd = d => d.get(), OFF = { attendeeCan: [] }, KEEPS = { keepers: { board: ['q4'], market: ['q4'] } };
PATHS2.push(
  own('G01', 'the secretary, 4th and the only Church Partner, own sign-up of 12, the event deleted since', { ev: null }),
  own('G02', 'the same, event for Church Partners, more guests than it allows', { ev: { who: 'partners' }, set: { guests: 7, updatedAt: 'y' } }),
  own('G03', 'the same, event for Church Partners, cancelled', { ev: { who: 'partners', status: 'cancelled' } }),
  own('G04', 'an organiser by name, 4th and the only Church Partner, own sign-up of 12, the event deleted since', { st: BYNAME, ev: null }),
  own('G05', 'the same organiser, event for everyone without email: asks for email', { st: BYNAME, ev: { email: false }, set: { email: 'made@example.com' } }),
  own('G06', 'the secretary, 4th and the only Church Partner, own sign-up they added, clears the marks', { was: { addedBy: 'q4', mailed: ['3'] }, set: { mailed: [], updatedAt: 'y' } }),
  own('G07', 'the same, event deleted, a sign-up of the first person on the sign-in', { by: 'q1', ev: null }),
  own('G08', 'an Administrator, 4th of four, own sign-up of 12, the event deleted since', { role: 'admin', ev: null }),
  own('G09', 'the secretary, 4th and the only Church Partner, own sign-up of 12, every box filled, event without email: asks for email', { was: { addedBy: 'x1', mailed: ['3', '1'], guests: 2 }, ev: { who: 'partners', email: false }, set: { email: 'made@example.com', updatedAt: 'y' } }),
  MSG('G20', 'a message about a live notice, the 4th the only Church Partner', { m: { about: 'board', aboutId: 'b1' } }),
  MSG('G21', 'a keeper by name, 4th and the only Church Partner, about a waiting notice', { st: KEEPS, status: 'waiting', m: { about: 'board', aboutId: 'b1' } }),
  MSG('G22', 'an organiser, 4th and the only Church Partner, writes to everyone coming', { st: SEC, m: { kind: 'event', about: 'event', aboutId: 'es1' } }),
  MSG('G23', 'the secretary, 4th and the only Church Partner, tells someone their service is cancelled', { st: SEC, m: { kind: 'roster', roster: 'cancelled', turns: ['k1'] } }),
  MSG('G24', 'a reply, nothing ticked for attendees, the 4th the only Church Partner', { st: OFF, m: { replyTo: 'm1' } }),
  MSG('G25', 'a first message to a minister, nothing ticked, the 4th the only Church Partner', { st: OFF, m: { to: ['r1'] } }),
  MSG('G26', 'a message to the office, nothing ticked, the 4th the only Church Partner', { st: OFF, m: { kind: 'office', to: [] } }),
  ONE('G30', 'the directory, four attendees, ticked', ['match /directory/{id}', '      allow read: if '], 'directory/x1', { cats: AT4, st: { attendeeCan: ['directory'] }, run: rd }),
  ONE('G31', 'a photo of someone in the directory, four attendees, ticked', ['match /photos/{id}', '      allow read: if '], 'photos/x1', { cats: AT4, st: { attendeeCan: ['directory'] }, run: rd }),
  ONE('G32', 'an event for Church Partners read, the 4th the only one', ['match /events/{id}', '      allow read: if '], 'events/es1', { run: rd }),
  ONE('G33', 'an organiser, 4th and the only Church Partner, reads a sign-up', ['match /eventSignups/{id}', '      allow read: if '], 'eventSignups/es1_x1', { st: SEC, run: rd }),
  ONE('G34', 'the same, deletes one', ['match /eventSignups/{id}', '      allow delete: if '], 'eventSignups/es1_x1', { st: SEC, run: d => d.delete() }),
  ONE('G35', 'the same, changes an event', ['match /events/{id}', '      allow create, update: if '], 'events/es1', { st: SEC, run: d => d.update({ place: 'x' }) }),
  ONE('G36', 'a keeper by name, 4th and the only Church Partner, approves a notice', ['match /board/{id}', '      allow update: if '], 'board/b1', { st: KEEPS, status: 'waiting', run: d => d.update({ status: 'live', by: 'x', decidedAt: 5 }) }),
  ONE('G37', 'the same reads a waiting notice', ['match /board/{id}', '      allow read: if '], 'board/b1', { st: KEEPS, status: 'waiting', run: rd }),
  ONE('G38', 'the same deletes the photos of a waiting listing', ['match /marketPhotos/{id}', '      allow delete: if '], 'marketPhotos/b1', { st: KEEPS, status: 'waiting', run: d => d.delete() }),
  ONE('G39', 'someone reports a notice, the 4th the only Church Partner', ['match /board/{id}', '      allow update: if '], 'board/b1', { run: d => d.update({ reports: ['q4'] }) }),
  ONE('G40', 'a Library review read, nothing ticked, the 4th the only Church Partner', ['match /bookReviews/{rid}', '      allow read: if '], 'bookReviews/x1~b', { st: OFF, run: rd }),
  ONE('G41', 'a visiting place read, the 4th the only Church Partner', ['match /visitPlaces/{id}', '      allow read: if '], 'visitPlaces/v1', { run: rd })
);

// ---------- the read of pull request 806: its own shapes ----------
const signX = (role, cats, more) => { const o = sign(role, cats.map(c => c === 'X' ? AT : c), more); cats.forEach((c, i) => { if (c === 'X') delete o['people/q' + (i + 1)]; }); return o; };
const UX = (id, what, o) => ({ id, on: [], what, anchor: EU,
  seed: () => Object.assign(base(o.st), signX(o.role || 'member', o.cats, o.more), o.ev === null ? {} : { 'events/es1': eventOn(o.ev) }, { ['eventSignups/es1_' + o.by]: up(o.by, o.was, o.n) }),
  run: db => who(db).doc('eventSignups/es1_' + o.by).update(o.set) });
const ONE2 = (id, what, anchor, path, o) => ({ id, on: [], what, anchor, seed: () => Object.assign(base(o.st), signX(o.role || 'member', o.cats || LAST, o.more), { 'events/es1': eventOn(o.ev || { who: 'partners' }), 'board/b1': item('x1', o.status || 'live'), 'market/b1': Object.assign(item('x1', o.status || 'live'), { kind: 'sale' }), 'marketPhotos/b1': { data: ['x'] }, 'eventSignups/es1_x1': up('x1'), 'names/x1': { firstName: 'Made' } }), run: db => o.run(who(db).doc(path)) });
const MAIL = { email: 'made@example.com', updatedAt: 'y' }, NOMAIL = { who: 'partners', email: false }, XL = ['X', 'X', 'X', PT];
const EVU = ['match /events/{id}', '      allow create, update: if '], SUR = ['match /eventSignups/{id}', '      allow read: if '], SUD = ['match /eventSignups/{id}', '      allow delete: if '];
const MKU = ['match /market/{id}', '      allow update: if '], BDU = ['match /board/{id}', '      allow update: if '];
const rep1 = d => d.update({ reports: ['q1'] });
PATHS2.push(
  ONE2('R01', 'an Administrator alone changes an event', EVU, 'events/es1', { role: 'admin', cats: [PT], run: d => d.update({ place: 'x' }) }),
  ONE2('R02', 'an Administrator, 4th of four, changes an event', EVU, 'events/es1', { role: 'admin', cats: FOURP, run: d => d.update({ place: 'x' }) }),
  ONE2('R03', 'an Administrator alone reads someone else\'s sign-up', SUR, 'eventSignups/es1_x1', { role: 'admin', cats: [PT], run: rd }),
  ONE2('R04', 'an Administrator alone deletes someone else\'s sign-up', SUD, 'eventSignups/es1_x1', { role: 'admin', cats: [PT], run: d => d.delete() }),
  UX('R05', 'an Administrator, 4th of four, changes someone else\'s sign-up of 12', { role: 'admin', cats: FOURP, by: 'x1', set: G2 }),
  UX('R06', 'an Administrator alone, own sign-up of 12, event for everyone without email: asks for email', { role: 'admin', cats: [PT], by: 'q1', ev: { email: false }, set: MAIL }),
  UX('R07', 'a Pastor, 4th of four, own sign-up of 12, event for Church Partners without email: asks for email', { role: 'pastor', cats: FOURP, by: 'q4', ev: NOMAIL, set: MAIL }),
  MSG('R08', 'an Administrator alone writes to everyone coming', { role: 'admin', cats: [PT], m: { fromId: 'q1', deliveredBy: ['q1'], readBy: ['q1'], kind: 'event', about: 'event', aboutId: 'es1' } }),
  MSG('R09', 'a Pastor, 4th of four, writes to everyone coming', { role: 'pastor', cats: FOURP, m: { kind: 'event', about: 'event', aboutId: 'es1' } }),
  UX('R10', 'OW, but the first three on the sign-in have no record', { cats: XL, st: SEC, by: 'q4', ev: NOMAIL, set: MAIL }),
  UX('R11', 'OW, but the second on the sign-in has no record', { cats: [AT, 'X', AT, PT], st: SEC, by: 'q4', ev: NOMAIL, set: MAIL }),
  ONE2('R12', 'four people with no record on one sign-in read a name (names ticked)', NA, 'names/x1', { cats: ['X', 'X', 'X', 'X'], run: rd }),
  ONE2('R13', 'three with no record and a Church Partner read a name, nothing ticked', NA, 'names/x1', { cats: XL, st: OFF, run: rd }),
  UX('R14', 'OW, but the sign-up is that of the first person on the sign-in', { cats: LAST, st: SEC, by: 'q1', ev: NOMAIL, set: MAIL }),
  UX('R15', 'OW, but an organiser by name, the last of 30 named', { cats: LAST, st: { organisers: { events: Array.from({ length: 29 }, (x, i) => 'o' + i).concat('q4') } }, by: 'q4', ev: NOMAIL, set: MAIL }),
  UX('R16', 'OW, but the last of three secretaries named', { cats: LAST, st: { rosterExtra: ['s1', 's2', 'q4'] }, by: 'q4', ev: NOMAIL, set: MAIL }),
  UX('R17', 'OW, every box filled and two marks kept, the people changed too', { cats: LAST, st: SEC, by: 'q4', was: { addedBy: 'x1', mailed: ['3', '1'], guests: 2 }, ev: NOMAIL, set: Object.assign({ people: ELEVEN.slice(1).concat(['q4', 'q1']), names: ELEVEN.concat('q4') }, MAIL) }),
  UX('R18', 'OW, but more guests than the event allows and an email it does not take', { cats: LAST, st: SEC, by: 'q4', ev: NOMAIL, set: Object.assign({ guests: 9 }, MAIL) }),
  UX('R19', 'OW, but organisers are chosen and she is not one (refused)', { cats: LAST, st: { rosterExtra: ['q4'], organisers: { events: ['s1'] } }, by: 'q4', ev: NOMAIL, set: MAIL }),
  MSG('R20', 'the secretary (a keeper while none is chosen), 4th and the only Church Partner, about a waiting notice', { st: SEC, status: 'waiting', m: { about: 'board', aboutId: 'b1' } }),
  MSG('R21', 'a reply to someone who is not a minister, the usual ticks (names, write), the 4th the only Church Partner', { m: { replyTo: 'm1' } }),
  MSG('R22', 'the same, the 3rd of four the first Church Partner', { cats: [AT, AT, PT, AT], m: { replyTo: 'm1' } }),
  MSG('R23', 'the same, four Church Partners', { cats: FOURP, m: { replyTo: 'm1' } }),
  MSG('R24', 'the secretary, 4th of four Church Partners, tells someone their service is cancelled', { cats: FOURP, st: SEC, m: { kind: 'roster', roster: 'cancelled', turns: ['k1'] } }),
  MSG('R25', 'the secretary alone tells someone their service is cancelled', { cats: [PT], st: SEC1, m: { fromId: 'q1', deliveredBy: ['q1'], readBy: ['q1'], kind: 'roster', roster: 'cancelled', turns: ['k1'] } }),
  MSG('R26', 'the secretary, 2nd of a couple, tells someone their service is cancelled', { cats: [PT, PT], st: { rosterExtra: ['q2'] }, m: { fromId: 'q2', deliveredBy: ['q2'], readBy: ['q2'], kind: 'roster', roster: 'cancelled', turns: ['k1'] } }),
  MSG('R27', 'the secretary, 3rd of three Church Partners, tells someone their service is cancelled', { cats: [PT, PT, PT], st: { rosterExtra: ['q3'] }, m: { fromId: 'q3', deliveredBy: ['q3'], readBy: ['q3'], kind: 'roster', roster: 'cancelled', turns: ['k1'] } }),
  ONE2('R30', 'a Church Partner alone reports a Marketplace listing', MKU, 'market/b1', { cats: [PT], run: rep1 }),
  ONE2('R31', 'a couple, both Church Partners: one reports a Marketplace listing', MKU, 'market/b1', { cats: [PT, PT], run: rep1 }),
  ONE2('R32', 'four Church Partners on one sign-in: one reports a Marketplace listing', MKU, 'market/b1', { cats: FOURP, run: rep1 }),
  ONE2('R33', 'a Church Partner alone reports a Community board notice', BDU, 'board/b1', { cats: [PT], run: rep1 }),
  ONE2('R34', 'a couple, both Church Partners: one reports a notice', BDU, 'board/b1', { cats: [PT, PT], run: rep1 }),
  ONE2('R35', 'four Church Partners on one sign-in: one reports a notice', BDU, 'board/b1', { cats: FOURP, run: rep1 }),
  ONE2('R36', 'a couple, the 2nd the only Church Partner: reports a notice', BDU, 'board/b1', { cats: [AT, PT], run: rep1 }),
  ONE2('R37', 'a couple, the 2nd the only Church Partner: reports a Marketplace listing', MKU, 'market/b1', { cats: [AT, PT], run: rep1 })
);

// second round: a Marketplace listing as the app saves it (no phone box; a price, a photo count), reported
const listing = (by, status) => ({ kind: 'sale', title: 'Made up', body: 'Made up', personId: by, name: 'Made', status, endsAt: Date.now() + 20 * 86400000, renews: 0, note: '', by: '', decidedAt: 0, doneAt: 0, reports: [], createdAt: 'x', updatedAt: 'x', price: 100, photos: 1 });
const MK = (id, what, cats, me, more) => ({ id, on: [], what, anchor: MKU, seed: () => Object.assign(base(more), signX('member', cats), { 'market/b1': listing('x1', 'live') }), run: db => who(db).doc('market/b1').update({ reports: [me] }) });
const BD = (id, what, cats, me, more) => ({ id, on: [], what, anchor: BDU, seed: () => Object.assign(base(more), signX('member', cats), { 'board/b1': item('x1', 'live') }), run: db => who(db).doc('board/b1').update({ reports: [me] }) });
PATHS2.push(
  MK('S01', 'a Church Partner alone reports a Marketplace listing', [PT], 'q1'),
  MK('S02', 'a couple, both Church Partners: the first reports a Marketplace listing', [PT, PT], 'q1'),
  MK('S03', 'the same couple: the second reports it', [PT, PT], 'q2'),
  MK('S04', 'a couple, the 2nd the only Church Partner: she reports it', [AT, PT], 'q2'),
  MK('S05', 'three Church Partners on one sign-in: the third reports it', [PT, PT, PT], 'q3'),
  MK('S06', 'four Church Partners on one sign-in: the fourth reports it', FOURP, 'q4'),
  MK('S07', 'an attender alone reports a Marketplace listing (refused)', [AT], 'q1'),
  BD('S08', 'a couple, both Church Partners: the second reports a notice', [PT, PT], 'q2'),
  BD('S09', 'four Church Partners: the fourth reports a notice', FOURP, 'q4'),
  BD('S10', 'the 4th the only Church Partner reports a notice (the builder\'s 964)', LAST, 'q4'),
  BD('S11', 'the same, keepers chosen by name (not them)', LAST, 'q4', { keepers: { board: ['s1'], market: ['s1'] } })
);
PATHS.push(...PATHS2); for (let i = PATHS.length; i--;) if (/^(K|F1[2-6]|F21)/.test(PATHS[i].id)) PATHS.splice(i, 1);
PATHS.forEach(p => { p.on = ['H', 'M', 'N']; });
if (process.argv[4]) for (let i = PATHS.length; i--;) if (!new RegExp(process.argv[4]).test(PATHS[i].id)) PATHS.splice(i, 1);
const [shard, of] = process.argv.slice(2, 4).map(Number);
const jobs = []; PATHS.forEach(p => p.on.forEach(r => jobs.push({ p, r })));
const mine = jobs.filter((j, i) => i % (of || 1) === (shard || 0));
const cal = await fits(H.replace('    match /audit/{id} {', '    match /stepPad/{id} { allow write: if true; }\n    match /audit/{id} {'),
  { anchor: '    match /stepPad/{id} { allow write', seed: () => ({}), run: db => db('anyone@example.com').doc('stepPad/x').set({ a: 1 }) });
const per = 1000 / (cal + 1), top = cal + 1;
console.log('TS calibration ' + cal + ' terms fit, about ' + per.toFixed(2) + ' steps each; shard ' + shard + ' of ' + of + ': ' + mine.length + ' of ' + jobs.length + ' measurements');
const got = await all(mine.map(j => async () => { const q = Object.assign({}, j.p); const n = await fits(RULES[j.r], q, top); return { n, why: q.why }; }));
mine.forEach((j, i) => { const g = got[i]; console.log('TS ' + j.p.id.padEnd(5) + j.r.padEnd(5) + String(g.n < 0 ? 'FAILS' : Math.round(1000 - g.n * per)).padStart(6) + '  ' + j.p.what + (g.n < 0 ? '  [' + String(g.why).replace(/[{}]/g, '#').slice(-330) + ']' : '')); });
console.log('TS done');
await new Promise(go => process.stdout.write('', () => setTimeout(go, 3000))); process.exit(0);
