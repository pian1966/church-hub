/*
 * TRIAL of the Architect's design for a leader's message (NOT FOR MERGING): how many of Firestore's 1,000 rule steps the ways through
 * match /messages take, on the trial rules (firestore.rules), on main's (tests/trial-main.rules) and on other trial files. The method is tools/rule-steps.mjs's own.
 */
import { readFileSync, existsSync } from 'node:fs';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import firebase from 'firebase/compat/app';
import 'firebase/compat/firestore';
const at = () => firebase.firestore.FieldValue.serverTimestamp();
const file = f => readFileSync(new URL(f, import.meta.url), 'utf8');
const SETS = [['trial', file('../firestore.rules')], ['main', file('./trial-main.rules')]];
['trial-b.rules', 'trial-c.rules'].forEach(f => { if (existsSync(new URL('./' + f, import.meta.url))) SETS.push([f.replace('.rules', ''), file('./' + f)]); });
let TERM = 'true';
const tree = n => n <= 1 ? TERM : '(' + tree(n >> 1) + ' && ' + tree(n - (n >> 1)) + ')';
// k extra "!" marks in a term of their own (true either way): a finer measure than one term
const marks = k => k ? '!'.repeat(k) + (k % 2 ? 'false' : 'true') : '';
const pad = (n, k) => (n ? tree(n) + ' && ' : '') + (k ? marks(k) + ' && ' : '');
let runs = 0, told = false;
function padded(rules, anchor, n, k) {
  const at = rules.indexOf(anchor); if (at < 0) throw new Error('anchor not found: ' + anchor);
  const ifAt = rules.indexOf(': if ', at) + 5;
  return rules.slice(0, ifAt) + pad(n, k) + rules.slice(ifAt);
}
async function tryOnce(rules, path, n, k) {
  let env;
  try { env = await initializeTestEnvironment({ projectId: 'leadsteps-' + (++runs), firestore: { rules: padded(rules, path.anchor, n, k) } }); }
  catch (e) { if (!told) { told = true; console.log('  (the rules with ' + n + ' terms would not load: ' + String(e.message).slice(0, 200) + ')'); } return false; }
  try {
    await env.withSecurityRulesDisabled(async c => { const f = c.firestore(); for (const [p, d] of Object.entries(path.seed())) await f.doc(p).set(d); });
    const db = email => env.authenticatedContext('uid-' + email, { email, email_verified: true }).firestore();
    await path.run(db);
    return true;
  } catch (e) { return false; } finally { await env.cleanup(); }
}
async function fits(rules, path, top) {
  if (!(await tryOnce(rules, path, 0))) return -1;
  let lo = 0, hi = top || 700;
  if (!top) while (await tryOnce(rules, path, hi)) { lo = hi; hi += 700; if (hi > 5000) return hi; }
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (await tryOnce(rules, path, mid)) lo = mid; else hi = mid; }
  return lo;
}
/** n: the most terms that fit; k: with n - 1 terms, the most "!" marks that fit in one more term (up to 12). */
async function fine(rules, path, top) {
  const n = await fits(rules, path, top); if (n < 1) return { n, k: -1 };
  let k = 0; while (k < 12 && await tryOnce(rules, path, n - 1, k + 1)) k++;
  return { n, k };
}
async function all(jobs) {
  const out = new Array(jobs.length); let next = 0;
  await Promise.all(Array.from({ length: Math.min(4, jobs.length) }, async () => { while (next < jobs.length) { const i = next++; out[i] = await jobs[i](); } }));
  return out;
}
const today = new Date().toISOString().slice(0, 10), yr = new Date().getUTCFullYear();
const P = (first, last, more) => Object.assign({ firstName: first, lastName: last, familyRole: 'adult', category: 'Church Partner', active: true }, more);
// The fourth person on one shared sign-in, as tools/rule-steps.mjs has them
const FOUR = { 'roles/four@example.com': { role: 'member', personId: 'q1', also: ['q2', 'q3', 'q4'] },
  'people/q1': P('Ada', 'Four'), 'people/q2': P('Bo', 'Four'), 'people/q3': P('Cy', 'Four'), 'people/q4': P('Di', 'Four') };
const church = more => Object.assign({ churchName: 'Test church', seniorPastorId: 'r1', secretaryIds: ['s1'], childMinisterIds: ['cm1'], librarianIds: ['lb1'], attendeeCan: ['names', 'write'] }, more);
const ym = today.slice(0, 7);
const turn = (pid, more) => Object.assign({ serviceId: 'tsv', positionId: 'tp1', personId: pid, status: 'accepted', source: 'manual', state: 'published', periodId: ym, teamId: 'tdept', createdAt: today, updatedAt: today }, more);
const base = more => Object.assign({ 'settings/church': church(), 'people/s1': P('Sam', 'Sender'), 'people/a1': P('Al', 'Adult'), 'details/a1': { birthDate: '1980-01-01' },
  'people/y1': P('Yo', 'Young', { category: 'Attender' }), 'details/y1': { birthDate: (yr - 12) + today.slice(4) }, 'people/cm1': P('Kay', 'Kidsmin'),
  'teams/tdept': { name: 'Music', rosteredBy: 'office', leaderIds: ['m1', 'm2', 'm3', 'q4'] }, 'assignments/ta': turn('a1'), 'assignments/ty': turn('y1') }, FOUR, more);
const ANCHOR = "      allow create: if anyone() && okAt()\n        && (!id.matches('^(chain|needed|rr|rl";
const M = (from, name, to, more) => Object.assign({ kind: 'direct', groupId: '', fromId: from, fromName: name, to, body: 'Hello', title: '', audience: '', deliveredBy: [from], readBy: [from] }, more);
const led = (to, t, label) => M('q4', 'Di Four', to, { about: 'turn', aboutId: t, groupId: label || '', audience: 'Yo Y.' });
const four = db => db('four@example.com');
const PATHS = [
  { id: 'A', what: 'the tool\'s path A: an ordinary reply, the fourth person on one sign-in', seed: () => base({ 'messages/m1': M('s1', 'Sam Sender', ['q4']) }),
    run: db => four(db).doc('messages/r1').set(M('q4', 'Di Four', ['s1'], { replyTo: 'm1' })) },
  { id: 'P', what: 'the tool\'s path P: under 18 (the fourth on one sign-in) to the librarians and the children\'s minister', seed: () => base({ 'details/q4': { birthDate: (yr - 12) + today.slice(4) } }),
    run: db => four(db).doc('messages/p1').set({ kind: 'library', fromId: 'q4', fromName: 'Di Four', to: ['lb1', 'cm1'], title: '', body: 'Is the book back yet?', audience: 'children', deliveredBy: ['q4'], readBy: ['q4'] }) },
  { id: 'P2', what: 'the tool\'s path P as the tool has it: no children\'s minister, so the librarians and the secretary', seed: () => base({ 'settings/church': church({ childMinisterIds: [] }), 'details/q4': { birthDate: (yr - 12) + today.slice(4) } }),
    run: db => four(db).doc('messages/p1').set({ kind: 'library', fromId: 'q4', fromName: 'Di Four', to: ['lb1', 's1'], title: '', body: 'Is the book back yet?', audience: 'secretary', deliveredBy: ['q4'], readBy: ['q4'] }) },
  { id: 'PO', what: 'the tool\'s path PO: the note that the fourth person on one sign-in switched the serving notifications off', seed: () => base({ 'settings/church': church({ rosterTeam: ['c1', 's1'] }), 'pushTo/q4': { subs: [], r: false }, 'rosterConfig/main': { draftsOn: true },
      'services/tsv': { date: today, time: '23:59', name: 'Evening' }, 'assignments/po1': turn('q4') }),
    run: db => four(db).doc('messages/ro_push_q4_' + today).set({ kind: 'roster', roster: 'remindoff', turns: ['po1'], fromId: 'q4', fromName: 'Di Four', to: ['c1', 's1'], title: '', audience: '',
      body: 'Di Four has switched off phone notifications about serving.', deliveredBy: [], readBy: [] }) },
  { id: 'MI', what: 'a new message to a minister, the fourth person on one sign-in', seed: () => base({ 'people/r1': P('Rev', 'Rector', { appRole: 'pastor', category: 'Staff' }) }),
    run: db => four(db).doc('messages/mi1').set(M('q4', 'Di Four', ['r1'])) },
  { id: 'BM', what: 'a message about a Community board notice to the person who pinned it (the fourth on one sign-in)', seed: () => base({ 'board/b1': { personId: 's1', status: 'live', title: 'Help' } }),
    run: db => four(db).doc('messages/bm1').set(M('q4', 'Di Four', ['s1'], { about: 'board', aboutId: 'b1' })) },
  { id: 'LA', what: 'NEW: a leader (the fourth on one sign-in, the fourth leader) to an adult with a place (who has a birth date)', seed: () => base(),
    run: db => four(db).doc('messages/la1').set(led(['a1'], 'ta')) },
  { id: 'LY', what: 'NEW: the same leader to someone under 18 (by birth date) and the children\'s minister', seed: () => base(),
    run: db => four(db).doc('messages/ly1').set(led(['y1', 'cm1'], 'ty', 'children')) },
  { id: 'LF', what: 'NEW: the same, no children\'s minister or secretary: and the Rector', seed: () => base({ 'settings/church': church({ childMinisterIds: [], secretaryIds: [] }) }),
    run: db => four(db).doc('messages/lf1').set(led(['y1', 'r1'], 'ty', 'rector')) },
  { id: 'LQ', what: 'NEW: LF sent with its queue note in one write (the message)', seed: () => base({ 'settings/church': church({ childMinisterIds: [], secretaryIds: [] }) }),
    run: db => { const d = four(db), b = d.batch(); b.set(d.doc('messages/lq1'), led(['y1', 'r1'], 'ty', 'rector')); b.set(d.doc('pushQueue/lq1'), { to: ['y1', 'r1'], due: 0, at: at() }); return b.commit(); } },
  { id: 'YR', what: 'NEW: a reply to a copied message by the fourth person on one sign-in, to its sender and the other person', seed: () => base({ 'messages/m1': M('s1', 'Sam Sender', ['q4', 'cm1'], { about: 'turn', aboutId: 'ty', groupId: 'children' }) }),
    run: db => four(db).doc('messages/r1').set(M('q4', 'Di Four', ['s1', 'cm1'], { replyTo: 'm1' })) },
  { id: 'LR', what: 'NEW: the leader (fourth on one sign-in) answers a young person\'s reply, with the children\'s minister', seed: () => base({ 'messages/r0': M('y1', 'Yo Young', ['q4', 'cm1'], { replyTo: 'm0' }) }),
    run: db => four(db).doc('messages/r1').set(M('q4', 'Di Four', ['y1', 'cm1'], { replyTo: 'r0' })) }
];
PATHS.forEach(p => { p.anchor = ANCHOR; });
export default async function () {
  const first = SETS[0][1];
  const calOf = () => fits(first.replace('    match /audit/{id} {', '    match /stepPad/{id} { allow write: if true; }\n    match /audit/{id} {'),
    { anchor: '    match /stepPad/{id} { allow write', seed: () => ({}), run: db => db('anyone@example.com').doc('stepPad/x').set({ a: 1 }) });
  let cal = await calOf();
  console.log('  STEPS calibration with the small term: ' + cal + ' terms fit');
  if (cal < 0 || cal > 2500) { TERM = 'request.time != null'; cal = await calOf(); console.log('  STEPS calibration with the tool\'s own term: ' + cal + ' terms fit'); }
  const per = 1000 / (cal + 1), top = cal + 1;
  console.log('  STEPS about ' + per.toFixed(2) + ' steps each');
  const steps = n => n < 0 ? 'FAILS' : Math.round(1000 - n * per);
  // main's rules only for the paths named (the others are known from run 2: A 802, P 641, P2 656, MI 674, BM 614)
  const ONLY = { main: [], trial: ['LA', 'LY', 'LF', 'LQ'] };   // run 6: only the leader's own message changed   // A, P2 and PO: the finer measure below; main: A 802, P 641, P2 656, PO 680, MI 674, BM 614 (runs 2 and 4)
  const jobs = [], at = {}; SETS.forEach(([name, rules]) => PATHS.forEach(p => { if (!ONLY[name] || ONLY[name].includes(p.id)) { at[name + p.id] = jobs.length; jobs.push(() => fits(rules, p, top)); } }));
  const got = await all(jobs);
  PATHS.forEach(p => console.log('  STEPS ' + p.id.padEnd(3) + SETS.map(([name]) => ' ' + name + ' ' + String(name + p.id in at ? steps(got[at[name + p.id]]) : '-').padStart(5)).join(' ') + '  ' + p.what));
  // the finer measure: terms and marks, for the paths that must not get dearer by more than 10, and for the calibration itself
  const calPath = { anchor: '    match /stepPad/{id} { allow write', seed: () => ({}), run: db => db('anyone@example.com').doc('stepPad/x').set({ a: 1 }) };
  const calRules = first.replace('    match /audit/{id} {', '    match /stepPad/{id} { allow write: if true; }\n    match /audit/{id} {');
  const FINE = [], fj = [() => fine(calRules, calPath, top)];
  SETS.forEach(([, rules]) => PATHS.forEach(p => { if (FINE.includes(p.id)) fj.push(() => fine(rules, p, top)); }));
  const fg = await all(fj); let fi = 1;
  console.log('  FINE calibration: ' + fg[0].n + ' terms fit; with one fewer, ' + fg[0].k + ' marks fit in a term of their own');
  SETS.forEach(([name]) => PATHS.forEach(p => { if (FINE.includes(p.id)) { const g = fg[fi++]; console.log('  FINE ' + name.padEnd(6) + p.id.padEnd(3) + ' terms ' + g.n + ' marks ' + g.k); } }));
}
