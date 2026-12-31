/* The Architect's read of pull request 808: tools/rule-steps.mjs with the reader's own paths (made by a script; path A is kept for the tool's last lines). */
/*
 * Church & Trellis – how many of Firestore's 1,000 rule steps a request takes (the kept measuring tool the roadmap asked for).
 * Firestore stops a request that evaluates more than 1,000 expressions, and says nothing about how many it used. So: put a padding of
 * known cost in front of the rule line a request passes through, and find the largest padding with which the request still succeeds.
 * Firestore counts the 1,000 for each record of a write, not for the write as a whole: a path's figure is that of the one record whose rule
 * line is padded (its anchor), never the sum of the records written with it.
 * The padding's cost is calibrated first on a collection of its own (stepPad). steps = 1000 - padding that fits (about +/- 3).
 *
 * Run (Java 21, Node 22; on GitHub in .github/workflows/tests.yml after the rules tests, only when firestore.rules, firebase.json,
 * js/visits.js, this file or tests.yml changes - if this tool starts reading another file, add it to the list there):
 *   npm i --no-save firebase-tools@15 @firebase/rules-unit-testing@6 firebase@13
 *   npx firebase emulators:exec --only firestore --project demo-church-hub "node tools/rule-steps.mjs"
 * It fails (exit 1) when a path takes more than 900 steps, or when the pastoral care line makes an ordinary reply in Messages dearer by
 * more than 5 (docs/PASTORAL-VISITS-PLAN.md section 7.2). Made-up people only. Add a path to PATHS for a new closest path.
 * L (a petty cash spend) and M (a Community board notice) were added by rules-room step 1a (docs/architecture/handover/rules-room-plan.md).
 * C and D carry the Seriously ill list's small record since rules-room step 2b (D3): the seeded person is on the list, so each write
 * stamps the entry (_at) and sets (C, a new last visit) or deletes (D, care level 3) careIll/x1 beside it, as Store.careOps does.
 * N (asking to join a Midweek Group, the fourth person on one sign-in) was added by find-group-opus-55 (docs/GROUPS-PLAN.md step 3).
 * X (sending a petty cash spend with its slip), Y (a Keeper approving a transfer between tins) and Z (posting a Library review), each on the
 * sign-in shared by four, were added by rule-steps-open-paths (step R3 of claude/rules-room-3-plan-fable.md).
 * W (a person's own record: "more than one service a day" and happy to cover) was added by roster-conflicts-data
 * (docs/architecture/handover/roster-conflicts-design.md 6): the fourth person on one sign-in, whose record still holds the old noCelebrate.
 * R to V were added by teams-data (docs/architecture/handover/teams-design.md 7.4): a department's leader saving a team, one of a team's scheduled
 * positions, a member reading their own team, asking to join a team, and a team's own leader asking for the requests that name them.
 * O, P and Q were added by one-shape-notes-1 (docs/architecture/handover/one-shape-notes-design.md), which sends their addresses through
 * pettyRef and writes the "no words" check (bare) and today's date (dayOf) once: a pastoral care "help" note and a message to the librarians
 * from someone under 18, each from the fourth person on one sign-in, and the robot's "can you take this place" note.
 * LA (a librarian, the fourth person on one sign-in, hides a Library review) was added by shared-sign-in-steps, which made "is this one of
 * us?" (isMe, meIn) open the access entry at most twice instead of up to eight times.
 * SA to SC (a person serving less at once, stopping, and asking to serve more at one service; the fourth on one sign-in) were added by
 * per-service-frequency-data (docs/architecture/handover/per-service-frequency-design.md 6.3). SD (the same record, but every line of its own
 * taken away while the services stay: the longest way through the check stays()) was added by roster-opens-itself.
 * GL and GA (leaving a together group, and asking for one; the fourth person on one sign-in) were added by serving-together-privacy-data
 * (docs/architecture/handover/serving-together-privacy-design.md 6.4).
 * PL (a service planner's save) and VA (a volunteer's answer with a reading ticked), each the fourth person on one sign-in, were added by
 * order-planners (step 20.3: Service plan).
 * PA and PQ (an ordinary reply sent together with its queue note: the message, then the note) and PO (the note to the church office that someone
 * switched the serving notifications off), each the fourth person on one sign-in, were added by push-data-opus (js/push.js). Measured once then and far
 * from the limit, so not kept: a person saving five devices and their switches (281) and the robot taking one off (186).
 * PD (a Pastor's app takes the devices of someone marked as left off notifications) was added by push-leavers.
 * SW (the yes to a swap of dates) and NX ("Ask the next free person" started over one's own earlier ask), each the fourth person on one sign-in,
 * were added by swap-dates-data (step 19). Measured once then (29 Dec 2026), so not kept: an event sign-up of
 * twelve people changed by the staff member who added it, the fourth person on one sign-in: 952, above this tool's 900 and under Firestore's 1,000.
 * ES (that same sign-up) and KP (the Senior Pastor with the "settings" tick chooses the petty cash Keepers, 961), each the fourth person on one
 * sign-in, were added by rule-steps-margin (30 Dec 2026), which made both lighter. Each is a write of one record, so that record is the anchor.
 * OW (an organiser's own event sign-up once the ordinary way for one's own says no: it is tried first, then the organiser's) was added by
 * signin-four-lookups (30 Dec 2026), the dearest shape found: the last thing the ordinary way asks before "may they see the event" says no, and the
 * organiser is the only Church Partner of four. It goes through the same rule as ES and is dearer than every way of the staff member who added it.
 * RB and RM (reporting a Community board notice and a Marketplace listing) and RK (a keeper keeps a reported listing up, as the app saves it: the dearest
 * of a keeper's decisions there)
 * were added by report-steps (30 Dec 2026), which asks the report first: a listing took 988 for one person and ran out for four, a notice up to 964.
 *   node tools/rule-steps.mjs [base.rules]   with another copy of the rules (main's, say), every path is measured on both, side by side
 */
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import firebase from 'firebase/compat/app';
import 'firebase/compat/firestore';
import { createRequire } from 'node:module';
const Visits = createRequire(import.meta.url)('../js/visits.js');

const RULES = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
// Another copy of the rules to measure beside these (node tools/rule-steps.mjs <file>), e.g. git show main:firestore.rules > /tmp/main.rules
const BASE_FILE = process.argv[2] || '';
const BASE = BASE_FILE ? readFileSync(BASE_FILE, 'utf8') : '';
const TERM = 'request.time != null';
// A balanced tree of "&&" (Firebase refuses a long flat chain as too complex to evaluate safely)
const tree = n => n <= 1 ? TERM : '(' + tree(n >> 1) + ' && ' + tree(n - (n >> 1)) + ')';
const pad = n => n ? tree(n) + ' && ' : '';
let told = false;
let runs = 0;
/** Put the padding after "allow …: if " on the first line that starts with anchor. */
function padded(rules, anchor, n) {
  const [from, line] = Array.isArray(anchor) ? anchor : ['', anchor];   // [a line before it, the line] when the line itself isn't unique
  const at = rules.indexOf(line, rules.indexOf(from)); if (at < 0 || rules.indexOf(from) < 0) throw new Error('anchor not found: ' + line);
  const ifAt = rules.indexOf(': if ', at) + 5;
  return rules.slice(0, ifAt) + pad(n) + rules.slice(ifAt);
}
async function tryOnce(rules, path, n) {
  let env;
  try { env = await initializeTestEnvironment({ projectId: 'steps-' + (++runs), firestore: { rules: padded(rules, path.anchor, n) } }); }
  catch (e) { if (!told) { told = true; console.log('  (the rules with ' + n + ' terms would not load: ' + String(e.message).slice(0, 200) + ')'); } return false; }
  try {
    await env.withSecurityRulesDisabled(async c => { const f = c.firestore(); for (const [p, d] of Object.entries(path.seed())) await f.doc(p).set(d); });
    const db = email => env.authenticatedContext('uid-' + email, { email, email_verified: true }).firestore();
    const pin = email => env.authenticatedContext('uid-' + email, { email, email_verified: false }).firestore();   // a number and PIN: never a verified address
    await path.run(db, pin);
    return true;
  } catch (e) { return false; } finally { await env.cleanup(); }
}
/** The largest padding with which the request still goes through (-1: it fails even without padding). top: a padding known to be too
 * much (no request fits more than the calibration's own, so a path's search stops there: fewer tries, the same answer). */
async function fits(rules, path, top) {
  if (!(await tryOnce(rules, path, 0))) return -1;
  let lo = 0, hi = top || 700;
  if (!top) while (await tryOnce(rules, path, hi)) { lo = hi; hi += 700; if (hi > 5000) return hi; }
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (await tryOnce(rules, path, mid)) lo = mid; else hi = mid; }
  return lo;
}
// Several searches at once (one-shape-notes-1: three more paths took the GitHub job past its 20 minutes). Each try has a project of its
// own on the emulator, so they never meet, and a step count doesn't depend on how fast the emulator is: the same answers, sooner.
const AT_ONCE = 4;
async function all(jobs) {
  const out = new Array(jobs.length); let next = 0;
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, jobs.length) }, async () => { while (next < jobs.length) { const i = next++; out[i] = await jobs[i](); } }));
  return out;
}

const at = () => firebase.firestore.FieldValue.serverTimestamp();
const today = new Date().toISOString().slice(0, 10), ym = today.slice(0, 7);
const P = (first, last, more) => Object.assign({ firstName: first, lastName: last, familyRole: 'adult', category: 'Church Partner', active: true }, more);
// The fourth person on one shared sign-in: every check that looks at "us" looks at all four (the dearest case)
const FOUR = { 'roles/four@example.com': { role: 'member', personId: 'q1', also: ['q2', 'q3', 'q4'] },
  'people/q1': P('Ada', 'Four'), 'people/q2': P('Bo', 'Four'), 'people/q3': P('Cy', 'Four'), 'people/q4': P('Di', 'Four') };
const church = { churchName: 'Test church', seniorPastorId: 'r1', careCoordIds: ['c1'], communionIds: [], careConcernIds: ['w1'], secretaryIds: ['s1'],
  carers: { visits: ['q4'] }, careRemindOn: true, attendeeCan: ['names', 'write'] };
const entry = more => Object.assign({ open: true, level: 2, why: 'ill', since: '2026-12-01', where: 'home', gid: 'g1', visitors: ['v1'], consent: 'person', forGroup: 'g1', forList: true,
  due: '2027-01-05', card: { name: 'Ida Ill', ini: 'II' }, log: ['2026-12-11 c1 added'] }, more);
const ill = (e, ch) => Visits.illRecord(Object.assign({}, e, ch));   // the small record beside an entry on the list (D3)
const base = () => Object.assign({ 'settings/church': church, 'settings/careLeads': { ids: ['l1'] }, 'roles/coord@example.com': { role: 'member', personId: 'c1' },
  'roles/robot@example.com': { role: 'robot', uid: 'uid-robot@example.com' }, 'people/s1': P('Sam', 'Sender'), 'people/x1': P('Ida', 'Ill', { email: 'ida@example.com' }),
  'careGroups/g1': { name: 'Hilltop', leaderIds: ['l1', 'q4'], memberIds: ['l1', 'q4', 'x1'] }, 'care/x1': entry(), 'careIll/x1': ill(entry()), 'careDue/x1': { items: ['late:2027-01-06:v1'], to: ['v1', 'q4'], ini: 'II', due: '2027-01-05' } }, FOUR);
const visit = (by, more) => Object.assign({ pid: 'x1', hh: 'hx1', gid: 'g1', day: today, ym, kind: 'visit', where: 'home', by: [by], createdBy: by, writerRole: 'other', createdAt: at(),
  ill: true, hasNote: true, notePrivacy: 1 }, more);
const note = (v, privacy, more) => Object.assign({ v, pid: 'x1', gid: 'g1', privacy, writerRole: 'other', createdBy: 'q4', createdAt: at(), text: 'Made-up', about: '' }, more);
// Teams (R to V): a department set to Department leaders, led by the fourth person on one sign-in, with its list (teamPools ids)
const teamSeed = () => ({ 'teams/tdept': { name: 'Music', rosteredBy: 'leaders', leaderIds: ['q4'] }, 'rosterConfig/leaders': { by: { tdept: 'q4' }, lastTeam: 'tdept' },
  'teamPools/tdept': { ids: ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8', 'q4'] }, 'positions/tp1': { teamId: 'tdept', name: 'Vocals' },
  'rosterConfig/main': { draftsOn: true }, ['rosterPeriods/' + ym]: { state: 'draft', teams: {} }, 'services/tsv': { date: today, time: '10:00', name: 'Morning' } });
const lineupDoc = more => Object.assign({ kind: 'lineup', name: 'Band A', teamId: 'tdept', memberIds: ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8'],
  seats: ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8'].map(id => ({ id, p: 'tp1', n: id.toUpperCase() + '.' })), times: ['10:00'], every: 'fortnightly', weeks: '', ifAway: 'standin', leaderId: 'm1', order: 1, note: '' }, more);
// Serving together (GL, GA): twelve people, the fourth on one sign-in the last of them
const TWELVE = ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8', 'm9', 'm10', 'm11', 'q4'];
const togetherDoc = more => Object.assign({ kind: 'together', name: 'Friends', strength: 'prefer', memberIds: TWELVE, note: '', byId: 'q4', byName: 'Di Four', askedAt: today, createdAt: today, updatedAt: today }, more);
const batch = (d, ops) => { const b = d.batch(); ops.forEach(([k, p, x]) => k === 'set' ? b.set(d.doc(p), x) : k === 'update' ? b.update(d.doc(p), x) : b.delete(d.doc(p))); return b.commit(); };

// A person's serving record (SA to SC): seven services, six of them with their own "how often"
const SLOTS7 = ['08:00', '10:00', '12:00', '15:00', '17:00', '19:00', '20:00'];
const serveRec = f => ({ personId: 'q4', positionId: 'spos', frequency: f, times: SLOTS7, at: Object.fromEntries(SLOTS7.slice(1).map(k => [k, f])), createdAt: today, updatedAt: today });
// The Library (Z): the review and its item's score go in one write, the score as a merge (which batch() above doesn't do)
const inc = n => firebase.firestore.FieldValue.increment(n);
const reviewOf = (pid, name, stars, more) => Object.assign({ bookId: 'bk2', personId: pid, name, stars, text: 'A good read', agreed: true, notice: 1, at: at(), hidden: false }, more);
const scored = (d, review, s, c, last) => { const b = d.batch(); review(b);
  b.set(d.doc('libraryStats/ratings'), { b: { bk2: { s: inc(s), c: inc(c) } }, last, at: at() }, { merge: true }); return b.commit(); };
// Four attendees on one sign-in (the fourth, Di, writes), an item others have already rated
const libSeed = more => Object.assign(base(), { 'settings/church': Object.assign({}, church, { librarianIds: ['lb1'] }),
  'people/q1': P('Ada', 'Four', { category: 'Attender' }), 'people/q2': P('Bo', 'Four', { category: 'Attender' }), 'people/q3': P('Cy', 'Four', { category: 'Attender' }),
  'people/q4': P('Di', 'Four', { category: 'Attender' }), 'books/bk2': { title: 'Mere Christianity', copies: 1, out: 0 },
  'libraryStats/ratings': { b: { bk2: { s: 14, c: 4 } }, last: 'q1~bk2', at: at() } }, more);
// Petty cash (X): the entry path L leaves behind – cash out of the tin, no slip yet
const cashOut = { tin: 'lt', type: 'spend', kind: 'cash', taken: 3000, amount: 3000, what: 'Tea and milk', category: 'Refreshments', date: today, by: 'q1',
  status: 'cash-out', keeperOk: '', secondOk: '', note: '', step: 2, createdAt: today + ' 10:00', updatedAt: today + ' 10:00' };
const officeTin = more => Object.assign({ name: 'Office tin', kind: 'shared', users: ['q1', 'q4'], float: 200000, low: 50000, colour: 'sage', active: true,
  cash: 200000, steps: 1, lastEntry: 'ltop' }, more);
// (Y): R200 from the office tin to another, recorded by an Administrator, waiting
const waitingMove = { tin: 'lt', toTin: 'lt2', type: 'transfer', amount: 20000, by: 'a1', status: 'waiting', keeperOk: '', secondOk: '', note: 'Cash for the youth camp',
  date: today, what: '', category: '', step: 0, toStep: 0 };

// Service plan (PL, VA): a sent plan with as many items as it may have, and a reader's scheduled position
const planned = n => ({ date: today, time: '10:00', slot: '10:00', name: 'Morning', orderOk: { at: 1, by: 'r1' }, updatedAt: today + ' 1' + n + ':00',
  order: Array.from({ length: 40 }, (_, i) => ({ id: 'o' + i, k: 'song', t: 'Song ' + i, m: 5 + n, pos: 'tp1', key: 'G' })),
  orderLog: Array.from({ length: 30 * n }, (_, i) => ({ at: i, by: 'q4', id: 'o' + i, c: 'minutes', a: 5, b: 6 })) });
const readerTurn = more => Object.assign({ serviceId: 'tsv', positionId: 'tp1', personId: 'q4', status: 'accepted', source: 'manual', state: 'published', periodId: ym, teamId: 'tdept', createdAt: today, updatedAt: today }, more);

// Swapping dates (SW): q4 has sw2 and is asked by q3, who has sw1. Asking the next free person (NX): q4 can't come, and asked s1 before
const askNext = more => Object.assign({ mode: 'next', status: 'asked', fromId: 'q4', fromName: 'Di Four', toId: 'm1', toName: 'Mo One', toIds: [], nos: [], chain: ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8'], asked: ['m1'], before: ['s1', 'q4'],
  untilMs: Date.now() + 20 * 3600000, teamId: 'tdept', serviceId: 'tsv', positionId: 'tp1', turn: readerTurn({ status: 'declined' }), createdAt: today, updatedAt: today }, more);

// Phone notifications (PA, PQ): a reply with its queue note
const pushSeed = () => Object.assign(base(), { 'messages/m1': { kind: 'direct', fromId: 's1', fromName: 'Sam Sender', to: ['q4'], body: 'Hello', title: '', audience: '', deliveredBy: [], readBy: [] } });
const replyQueued = d => batch(d, [['set', 'messages/r1', { kind: 'direct', replyTo: 'm1', fromId: 'q4', fromName: 'Di Four', to: ['s1'], body: 'Thank you', title: '', groupId: '', audience: '', deliveredBy: ['q4'], readBy: ['q4'] }],
  ['set', 'pushQueue/r1', { to: ['s1'], due: 0, at: at() }]]);

// Event sign-ups (ES): twelve people, the most one sign-up may hold, added by q4 from a paper sheet
const eventOn = { title: 'Breakfast', date: today, time: '07:30', who: 'all', signup: true, guests: 5, email: true, status: 'live', byId: 'c1', byName: 'Made up', createdAt: today, updatedAt: today };
const signedUp = { eventId: 'es1', by: 'x1', people: TWELVE.slice(0, 11).concat('x1'), names: TWELVE.map(() => 'Made up'), guests: 1, email: '', lang: 'en', mailed: [], addedBy: 'q4', createdAt: today, updatedAt: today };
const ownSignUp = Object.assign({}, signedUp, { by: 'q4', people: TWELVE, addedBy: '' });   // OW

// A notice and a listing of somebody else's with every box filled (RB, RM, RK), and a sign-in of four on which the fourth is the only Church Partner. The
// report is sent from a sign-in with a number and PIN, the dearest kind of "signed in".
const PIN4 = '0820000000-1@pin.church-hub.invalid', x = n => 'x'.repeat(n);
const LAST_ONLY = { 'people/q1': P('Ada', 'Four', { category: 'Attender' }), 'people/q2': P('Bo', 'Four', { category: 'Attender' }), 'people/q3': P('Cy', 'Four', { category: 'Attender' }) };
const pinned = more => Object.assign({ title: x(80), personId: 'x1', name: x(60), status: 'live', endsAt: Date.now() + 20 * 86400000, renews: 2, note: x(300), by: x(60), decidedAt: 1, doneAt: 0, reports: ['s1'],
  createdAt: today, updatedAt: today }, more);
const noticeUp = () => pinned({ kind: 'thanks', body: x(600), phone: x(30) });
const listingUp = () => pinned({ kind: 'free', body: x(1000), price: 100, offer: true, condition: x(20), category: x(20), area: x(60), photos: 3, thumb: x(60000) });
const reported = path => (db, pin) => pin(PIN4).doc(path).update({ reports: ['s1', 'q4'], updatedAt: today + ' 11:00' });

// ----- the reader's own shapes -----
const A_M = ['match /market/{id}', '      allow update: if changesItem('], A_B = ['match /board/{id}', '      allow update: if changesItem('];
const without = (o, keys) => { const r = Object.assign({}, o); keys.forEach(k => delete r[k]); return r; };
const role4 = { ['roles/' + PIN4]: FOUR['roles/four@example.com'] };
const sec = { 'settings/church': Object.assign({}, church, { rosterExtra: ['q4'] }) };
const named = { 'settings/church': Object.assign({}, church, { keepers: { board: ['q4'], market: ['q4'] } }) };
const sd = (...parts) => () => Object.assign(base(), LAST_ONLY, role4, ...parts);                                          // three attenders, then the only Church Partner
const sdN = (gone, ...parts) => () => without(Object.assign(base(), LAST_ONLY, role4, ...parts), gone.map(q => 'people/' + q));   // some of the three with no record
const up = (who, path, set) => (db, pin) => (who === 'pin' ? pin(PIN4) : db('four@example.com')).doc(path).update(set);
const fifty = n => Array.from({ length: n }, (z, i) => 'o' + i);
const L = more => ({ 'market/r1': Object.assign(listingUp(), more) }), N = more => ({ 'board/r1': Object.assign(noticeUp(), more) });
const REP = { reports: ['s1', 'q4'], updatedAt: today + ' 11:00' }, KEEP = { reports: [], note: '', by: 'Di', decidedAt: 2, updatedAt: today + ' 11:00' }, ODD = { reports: ['s1', 'zz1'], updatedAt: today + ' 11:00' };
const NONE3 = ['q1', 'q2', 'q3'];
const PATHS = [
  { id: 'A', what: 'an ordinary reply in Messages, the fourth person on one sign-in', anchor: "      allow create: if anyone() && okAt()\n        && (!id.matches('^(chain|needed|rr|rl",
    seed: () => Object.assign(base(), { 'messages/m1': { kind: 'direct', fromId: 's1', fromName: 'Sam Sender', to: ['q4'], body: 'Hello', title: '', audience: '', deliveredBy: [], readBy: [] } }),
    run: db => db('four@example.com').doc('messages/r1').set({ kind: 'direct', replyTo: 'm1', fromId: 'q4', fromName: 'Di Four', to: ['s1'], body: 'Thank you', title: '', groupId: '', audience: '',
      deliveredBy: ['q4'], readBy: ['q4'] }) },

  { id: 'RM', what: 'CONTROL the tool\'s RM: only Church Partner of four, number and PIN, reports a listing', anchor: A_M, seed: sd(L()), run: up('pin', 'market/r1', REP) },
  { id: 'RMe', what: 'the same with an email sign-in', anchor: A_M, seed: sd(L()), run: up('email', 'market/r1', REP) },
  { id: 'R1', what: 'report, PIN, the first three have NO record', anchor: A_M, seed: sdN(NONE3, L()), run: up('pin', 'market/r1', REP) },
  { id: 'R1b', what: 'report, PIN, the second has no record', anchor: A_M, seed: sdN(['q2'], L()), run: up('pin', 'market/r1', REP) },
  { id: 'R1c', what: 'report, PIN, the first has no record', anchor: A_M, seed: sdN(['q1'], L()), run: up('pin', 'market/r1', REP) },
  { id: 'R2', what: 'report, PIN, 49 reported before them', anchor: A_M, seed: sd(L({ reports: fifty(49) })), run: up('pin', 'market/r1', { reports: fifty(49).concat('q4'), updatedAt: today + ' 11:00' }) },
  { id: 'R3', what: 'report, PIN, all four names at once', anchor: A_M, seed: sd(L({ reports: [] })), run: up('pin', 'market/r1', { reports: ['q1', 'q2', 'q3', 'q4'], updatedAt: today + ' 11:00' }) },
  { id: 'R4', what: 'report, PIN, of their own listing', anchor: A_M, seed: sd(L({ personId: 'q4' })), run: up('pin', 'market/r1', REP) },
  { id: 'R5', what: 'PIN, only the date of change (nobody added)', anchor: A_M, seed: sd(L()), run: up('pin', 'market/r1', { updatedAt: today + ' 11:00' }) },
  { id: 'R6', what: 'report, PIN, while they are also the secretary-keeper', anchor: A_M, seed: sd(sec, L()), run: up('pin', 'market/r1', REP) },
  { id: 'RB', what: 'CONTROL the tool\'s RB: the same person reports a notice', anchor: A_B, seed: sd(N()), run: up('pin', 'board/r1', REP) },
  { id: 'RB1', what: 'report of a notice, PIN, the first three have no record', anchor: A_B, seed: sdN(NONE3, N()), run: up('pin', 'board/r1', REP) },
  { id: 'RK', what: 'CONTROL the tool\'s RK: secretary-keeper, email, keeps a reported listing up', anchor: A_M, seed: sd(sec, L()), run: up('email', 'market/r1', KEEP) },
  { id: 'K1', what: 'the same with a number and PIN', anchor: A_M, seed: sd(sec, L()), run: up('pin', 'market/r1', KEEP) },
  { id: 'K2', what: 'the same, PIN, the first three have no record', anchor: A_M, seed: sdN(NONE3, sec, L()), run: up('pin', 'market/r1', KEEP) },
  { id: 'K3', what: 'secretary-keeper, PIN, changes only the reports: adds a name that is not theirs', anchor: A_M, seed: sd(sec, L()), run: up('pin', 'market/r1', ODD) },
  { id: 'K3e', what: 'the same with an email sign-in', anchor: A_M, seed: sd(sec, L()), run: up('email', 'market/r1', ODD) },
  { id: 'K4', what: 'the same, PIN, the first three have no record', anchor: A_M, seed: sdN(NONE3, sec, L()), run: up('pin', 'market/r1', ODD) },
  { id: 'K5', what: 'keeper by name, PIN, adds a name that is not theirs', anchor: A_M, seed: sd(named, L()), run: up('pin', 'market/r1', ODD) },
  { id: 'K5k', what: 'keeper by name, PIN, keeps a reported listing up', anchor: A_M, seed: sd(named, L()), run: up('pin', 'market/r1', KEEP) },
  { id: 'K6', what: 'secretary-keeper, PIN, only clears the reports', anchor: A_M, seed: sd(sec, L()), run: up('pin', 'market/r1', { reports: [], updatedAt: today + ' 11:00' }) },
  { id: 'K7', what: 'secretary-keeper, PIN, approves a waiting listing', anchor: A_M, seed: sd(sec, L({ status: 'waiting', by: '', decidedAt: 0, reports: [] })),
    run: up('pin', 'market/r1', { status: 'live', by: 'Di', decidedAt: 2, endsAt: Date.now() + 30 * 86400000, updatedAt: today + ' 11:00' }) },
  { id: 'K8', what: 'secretary-keeper, PIN, takes the reports box off', anchor: A_M, seed: sd(sec, L()), run: up('pin', 'market/r1', { reports: firebase.firestore.FieldValue.delete() }) },
  { id: 'K9', what: 'secretary-keeper, PIN, mends a reports box that held text', anchor: A_M, seed: sd(sec, L({ reports: 's1' })), run: up('pin', 'market/r1', { reports: [], updatedAt: today + ' 11:00' }) },
  { id: 'K10', what: 'secretary-keeper, PIN, a NOTICE: adds a name that is not theirs', anchor: A_B, seed: sd(sec, N()), run: up('pin', 'board/r1', ODD) },
  { id: 'K11', what: 'secretary-keeper, PIN, a notice kept up', anchor: A_B, seed: sd(sec, N()), run: up('pin', 'board/r1', KEEP) },
  { id: 'K12', what: 'secretary-keeper, PIN, declines a reported listing with a long note', anchor: A_M, seed: sd(sec, L()),
    run: up('pin', 'market/r1', { status: 'declined', reports: [], note: x(300), by: 'Di', decidedAt: 2, updatedAt: today + ' 11:00' }) },
  { id: 'K13', what: 'secretary-keeper, PIN, their own listing: adds a name that is not theirs', anchor: A_M, seed: sd(sec, L({ personId: 'q4' })), run: up('pin', 'market/r1', ODD) },
  { id: 'K14', what: 'secretary-keeper, PIN, adds a name that is not theirs AND their own', anchor: A_M, seed: sd(sec, L()), run: up('pin', 'market/r1', { reports: ['s1', 'zz1', 'q4'], updatedAt: today + ' 11:00' }) },
  { id: 'P1', what: 'the poster (fourth, PIN) lowers the price', anchor: A_M, seed: sd(L({ personId: 'q4' })), run: up('pin', 'market/r1', { price: 50, updatedAt: today + ' 11:00' }) },
  { id: 'P2', what: 'the poster (fourth, PIN) changes it: back to the keepers', anchor: A_M, seed: sd(L({ personId: 'q4' })),
    run: up('pin', 'market/r1', { status: 'waiting', title: 'New', by: '', decidedAt: 0, reports: [], updatedAt: today + ' 11:00' }) },
  { id: 'P3', what: 'the poster (fourth, PIN) renews', anchor: A_M, seed: sd(L({ personId: 'q4', renews: 1 })), run: up('pin', 'market/r1', { renews: 2, endsAt: Date.now() + 30 * 86400000, updatedAt: today + ' 11:00' }) },
  { id: 'P4', what: 'the poster (fourth, PIN) marks it sold', anchor: A_M, seed: sd(L({ personId: 'q4' })), run: up('pin', 'market/r1', { status: 'done', doneAt: 5, updatedAt: today + ' 11:00' }) },

];

const cal = await fits(RULES.replace('    match /audit/{id} {', '    match /stepPad/{id} { allow write: if true; }\n    match /audit/{id} {'),
  { anchor: '    match /stepPad/{id} { allow write', seed: () => ({}), run: db => db('anyone@example.com').doc('stepPad/x').set({ a: 1 }) });
const per = 1000 / (cal + 1);   // the cost of one term (the request itself costs next to nothing)
console.log('Calibration: ' + cal + ' terms fit, about ' + per.toFixed(2) + ' steps each');
let bad = 0;
const steps = n => n < 0 ? 'FAILS without padding' : Math.round(1000 - n * per);
const top = cal + 1;
// Path A without the pastoral care line in Messages: what that line costs an ordinary reply (at most 5); measured with the rest
const before = RULES.replace(/      allow create: if id\.matches\('pc_\[a-z0-9\]\+_\.\+'\)[^\n]*\n/, '').replace("^(chain|needed|rr|rl|ro|pc)_", "^(chain|needed|rr|rl|ro)_");
const ours = all(PATHS.map(p => () => fits(RULES, p, top)).concat(BASE ? PATHS.map(p => () => fits(BASE, p, top)) : [], [() => fits(before, PATHS[0], top)]));
const got = await ours, mine = got.slice(0, PATHS.length), theirs = BASE ? got.slice(PATHS.length, 2 * PATHS.length) : [], a0 = got[got.length - 1];
if (BASE) console.log('Each path on the other rules (' + String(BASE_FILE).split('/').pop() + '), then on these, and the change:');
PATHS.forEach((p, i) => {
  const n = mine[i], s = steps(n);
  if (BASE) { const b = steps(theirs[i]); console.log(p.id + '  ' + String(b).padStart(5) + ' ' + String(s).padStart(5) + (typeof b === 'number' && typeof s === 'number' ? String((s - b > 0 ? '+' : '') + (s - b)).padStart(5) : '') + '  ' + p.what); }
  else console.log(p.id + '  ' + String(s).padStart(5) + '  ' + p.what);
  if (n < 0 || s > 900) bad++;
});
const grew = Math.round((a0 - mine[0]) * per);
console.log('A without the pastoral care line: ' + steps(a0) + ' – the line adds about ' + grew + ' steps (limit 5)');
if (grew > 5) bad++;
console.log(bad ? '\nA path is too close to the limit (or failed): see docs/PASTORAL-VISITS-PLAN.md section 7.2' : '\nEvery path is within its limit');
process.exit(0);
