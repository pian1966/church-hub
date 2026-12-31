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
 * LL (a librarian, the fourth person on one sign-in, lends an item: the loan, the book, the mirror of what is on loan and the times borrowed in
 * one write, counted on the book) was added by library-final-lock (docs/architecture/handover/library-reads-design.md, job 2).
 * RP (an attendee, the fourth person on one sign-in, asks for the roster pages) and RL (a department's leader, the fourth person on theirs, takes
 * someone off a published position: the position, its note and its line on the month's page in one write) were added by roster-pages-data
 * (docs/architecture/handover/roster-pages-design.md). RL's anchor is the page's own line; the position and its note pass theirs in the same write.
 * RE (a reply, with what a church lets attendees do as it is at first, when the fourth person is the only Church Partner of four and the first one replies)
 * and SN (the church secretary, the fourth of four and their only Church Partner, tells someone their service is cancelled) were added by
 * messages-shared-steps (31 Dec 2026): before it RE was refused for its look-ups (11 of the 10) and SN for its steps. Both in the dearest shape found: a
 * number and PIN, a sender who goes by a known-as name, and for SN all four named in Settings (rosterExtra), so that each one's record is looked up.
 * LM (a department's leader, the fourth leader and the fourth person on one sign-in, writes to someone under 18 by birth date; no children's minister and no
 * church secretary, so the Senior Pastor gets it too; with its queue note) and LR (the leader's answer to everyone in that shared conversation) were added
 * by leader-message (31 Dec 2026): the dearest of each, also with a number and PIN and a known-as name. LM's anchor is the message.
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

// A month's page of the roster (RP, RL): 1,200 lines, far more than a month has
const rosterPage = () => ({ v: 1, t: Object.fromEntries([['rl1', 'tsv|tp1|m1']].concat(Array.from({ length: 1199 }, (_, i) => ['rx' + i, 'tsv|tp1|m2']))), _at: at() });
// A department's leader's message (LM, LR): s1 is under 18 by birth date and has a published position there
const ledTo = more => Object.assign({ kind: 'direct', fromId: 'q4', fromName: 'Di Four', to: ['s1', 'r1'], body: 'Can you come at 8:30?', title: '', groupId: '', audience: 'Sam Sender', deliveredBy: ['q4'], readBy: ['q4'] }, more);
const ledSeed = () => Object.assign(base(), { ['roles/' + PIN4]: FOUR['roles/four@example.com'], 'people/q4': P('Diana', 'Four', { preferredName: 'Di' }), 'settings/church': Object.assign({}, church, { childMinisterIds: [], secretaryIds: [] }),
  'details/s1': { birthDate: (new Date().getUTCFullYear() - 12) + today.slice(4) }, 'teams/tdept': { name: 'Music', rosteredBy: 'office', leaderIds: ['m1', 'm2', 'm3', 'q4'] }, 'assignments/lm1': readerTurn({ personId: 's1' }),
  'messages/lm0': { kind: 'direct', replyTo: 'lm00', fromId: 's1', fromName: 'Sam Sender', to: ['q4', 'r1'], body: 'Yes', title: '', groupId: '', audience: '', deliveredBy: ['s1'], readBy: ['s1'] } });
const PATHS = [
  { id: 'A', what: 'an ordinary reply in Messages, the fourth person on one sign-in', anchor: "      allow create: if anyone() && okAt()\n        && (!id.matches('^(chain|needed|rr|rl",
    seed: () => Object.assign(base(), { 'messages/m1': { kind: 'direct', fromId: 's1', fromName: 'Sam Sender', to: ['q4'], body: 'Hello', title: '', audience: '', deliveredBy: [], readBy: [] } }),
    run: db => db('four@example.com').doc('messages/r1').set({ kind: 'direct', replyTo: 'm1', fromId: 'q4', fromName: 'Di Four', to: ['s1'], body: 'Thank you', title: '', groupId: '', audience: '',
      deliveredBy: ['q4'], readBy: ['q4'] }) },
  { id: 'RE', what: 'a reply from the first person on one sign-in of four (a number and PIN), the fourth the only Church Partner', anchor: "      allow create: if anyone() && okAt()\n        && (!id.matches('^(chain|needed|rr|rl",
    seed: () => Object.assign(base(), LAST_ONLY, { ['roles/' + PIN4]: FOUR['roles/four@example.com'], 'people/q1': P('Adaline', 'Four', { preferredName: 'Ada', category: 'Attender' }),
      'messages/m1': { kind: 'direct', fromId: 's1', fromName: 'Sam Sender', to: ['q1'], body: 'Hello', title: '', audience: '', deliveredBy: [], readBy: [] } }),
    run: (db, pin) => pin(PIN4).doc('messages/r1').set({ kind: 'direct', replyTo: 'm1', fromId: 'q1', fromName: 'Ada Four', to: ['s1'], body: 'Thank you', title: '', groupId: '', audience: '',
      deliveredBy: ['q1'], readBy: ['q1'] }) },
  { id: 'SN', what: 'the church secretary, the fourth and only Church Partner on one sign-in (a number and PIN), tells someone their service is cancelled', anchor: "      allow create: if anyone() && okAt()\n        && (!id.matches('^(chain|needed|rr|rl",
    seed: () => Object.assign(base(), LAST_ONLY, { ['roles/' + PIN4]: FOUR['roles/four@example.com'], 'people/q4': P('Diana', 'Four', { preferredName: 'Di' }), 'settings/church': Object.assign({}, church, { rosterExtra: ['q1', 'q2', 'q3', 'q4'] }),
      'services/sn': { date: today, time: '10:00', name: 'Morning', cancelled: true }, 'assignments/sn': readerTurn({ serviceId: 'sn', personId: 's1' }) }),
    run: (db, pin) => pin(PIN4).doc('messages/sn1').set({ kind: 'roster', roster: 'cancelled', turns: ['sn'], fromId: 'q4', fromName: 'Di Four', to: ['s1'], body: 'The service is cancelled', title: '', groupId: '', audience: '',
      deliveredBy: ['q4'], readBy: ['q4'] }) },
  { id: 'LM', what: 'a department’s leader (the fourth person on one sign-in, a number and PIN) to someone under 18 and the Senior Pastor, with its queue note', anchor: "      allow create: if anyone() && okAt()\n        && (!id.matches('^(chain|needed|rr|rl",
    seed: () => ledSeed(), run: (db, pin) => batch(pin(PIN4), [['set', 'messages/lm1', ledTo({ about: 'turn', aboutId: 'lm1', groupId: 'rector' })], ['set', 'pushQueue/lm1', { to: ['s1', 'r1'], due: 0, at: at() }]]) },
  { id: 'LR', what: 'an answer to everyone in a shared conversation, the same leader', anchor: "      allow create: if anyone() && okAt()\n        && (!id.matches('^(chain|needed|rr|rl",
    seed: () => ledSeed(), run: (db, pin) => pin(PIN4).doc('messages/lr1').set(ledTo({ replyTo: 'lm0' })) },
  { id: 'B', what: 'write 1 by a Council member (the fourth on one sign-in): the visit, its note, a Concern and its flag', anchor: '      allow create: if signedIn() && okAt() && okNew(',
    seed: () => Object.assign(base(), { 'care/x1': entry({ visitors: ['v1'] }), 'careGroups/g1': { name: 'Hilltop', leaderIds: ['l1'], memberIds: ['l1', 'x1'] },
      'archivePreviewMembers/q4': { name: 'Di Four' } }),
    run: db => batch(db('four@example.com'), [['set', 'visits/b1', visit('q4')], ['set', 'visitNotes/b1', note('b1', 1)], ['set', 'visitNotes/b1_c', note('b1', 3)],
      ['set', 'careFlags/b1', { kind: 'concern', at: at(), by: 'q4', open: true }]]) },
  { id: 'C', what: 'write 2 by a named visitor (the fourth on one sign-in): the entry, its timetable and its small record (a new last visit)', anchor: '      allow create, update: if signedIn() && okAt() && wr(',
    seed: () => Object.assign(base(), { 'care/x1': entry({ visitors: ['q4'] }), 'careDue/x1': { items: [], to: ['q4'], ini: 'II', due: '2027-01-05' } }),
    run: db => batch(db('four@example.com'), [['update', 'care/x1', { last: today, lastKind: 'visit', lastBy: 'q4', due: '2027-01-12', _at: at() }],
      ['set', 'careDue/x1', { items: ['late:2027-01-13:q4'], to: ['q4'], ini: 'II', due: '2027-01-12' }], ['set', 'careIll/x1', ill(entry(), { last: today })]]) },
  { id: 'D', what: 'the coordinator changes an entry (care level 2 to 3): the entry, its timetable, and its small record removed', anchor: '      allow create, update: if signedIn() && okAt() && wr(',
    seed: () => base(),
    run: db => batch(db('coord@example.com'), [['update', 'care/x1', { level: 3, forList: false, levelOn: today, due: '2027-01-20', log: ['2026-12-11 c1 added', '2026-12-12 c1 level 2>3'], _at: at() }],
      ['set', 'careDue/x1', { items: ['late:2027-01-21:v1'], to: ['v1', 'q4'], ini: 'II', due: '2027-01-20' }], ['delete', 'careIll/x1']]) },
  { id: 'E', what: 'a Care Group leader (the fourth on one sign-in) lists the notes about one person', anchor: ['match /visitNotes/{id}', '      allow read: if signedIn() && rd('],
    seed: () => Object.assign(base(), { 'visits/e1': visit('v1'), 'visitNotes/e1': note('e1', 1, { createdBy: 'v1' }) }),
    run: db => db('four@example.com').collection('visitNotes').where('gid', '==', 'g1').where('about', '==', '').where('writerRole', '==', 'other').where('privacy', 'in', [1, 2]).get() },
  { id: 'G', what: 'the Rector chooses the coordinator (settings)', anchor: "      allow update: if signedIn() && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['carers'",
    seed: () => Object.assign(base(), { 'roles/rector@example.com': { role: 'pastor', personId: 'r1' }, 'people/r1': P('Rev', 'Rector', { category: 'Staff', appRole: 'pastor' }) }),
    run: db => db('rector@example.com').doc('settings/church').update({ careCoordIds: ['c1', 'q1'] }) },
  { id: 'H', what: 'the coordinator chooses the visitors (settings)', anchor: "      allow update: if signedIn() && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['carers'",
    seed: () => base(), run: db => db('coord@example.com').doc('settings/church').update({ carers: { visits: ['q4', 'v1'] } }) },
  { id: 'I', what: 'a named visitor (the fourth on one sign-in) records a visit and its note', anchor: '      allow create: if signedIn() && okAt() && okNew(',
    seed: () => Object.assign(base(), { 'care/x1': entry({ visitors: ['q4'] }), 'careGroups/g1': { name: 'Hilltop', leaderIds: ['l1'], memberIds: ['l1', 'x1'] } }),
    run: db => batch(db('four@example.com'), [['set', 'visits/i1', visit('q4')], ['set', 'visitNotes/i1', note('i1', 1)]]) },
  { id: 'J', what: 'the same visit without a note', anchor: '      allow create: if signedIn() && okAt() && okNew(',
    seed: () => Object.assign(base(), { 'care/x1': entry({ visitors: ['q4'] }), 'careGroups/g1': { name: 'Hilltop', leaderIds: ['l1'], memberIds: ['l1', 'x1'] } }),
    run: db => db('four@example.com').doc('visits/j1').set(visit('q4', { hasNote: false, notePrivacy: 0 })) },
  { id: 'F', what: 'the robot opens one address for a care reminder', anchor: "      allow get: if robot() && resource.data.get('forTurn', '') != ''",
    seed: () => Object.assign(base(), { 'people/q4': P('Di', 'Four', { email: 'di@example.com' }), 'remindPrefs/q4': { email: true },
      'remindTo/q4': { email: 'di@example.com', mobile: '', name: 'Di', lang: 'en', forTurn: 'care_x1', forAt: at() } }),
    run: db => db('robot@example.com').doc('remindTo/q4').get() },
  { id: 'K', what: 'the robot opens one address for a roster reminder (a turn of theirs coming up)', anchor: "      allow get: if robot() && resource.data.get('forTurn', '') != ''",
    seed: () => Object.assign(base(), { 'people/q4': P('Di', 'Four', { email: 'di@example.com' }), 'remindPrefs/q4': { email: true },
      'services/k1': { date: today, time: '23:59', name: 'Evening' }, 'assignments/k1': { serviceId: 'k1', positionId: 'kp', personId: 'q4', status: 'accepted', state: 'published', periodId: ym, teamId: 'kt' },
      'remindTo/q4': { email: 'di@example.com', mobile: '', name: 'Di', lang: 'en', forTurn: 'k1', forAt: at() } }),
    run: db => db('robot@example.com').doc('remindTo/q4').get() },
  // L: petty cash keeps "who spent it" to the sign-in's own person (me(); rules review P2), so the spend is recorded by q1, on the
  // sign-in shared by four (also: q2, q3, q4). Saved as Store.pettySave saves it: the entry and the tin's new total in one write.
  { id: 'L', what: 'a petty cash spend ("I took cash") on a sign-in shared by four: the entry and the tin\'s total in one write', anchor: '      allow create: if anyone() && pettyCreate(id,',
    seed: () => Object.assign(base(), { 'pettyTins/lt': { name: 'Office tin', kind: 'shared', users: ['q1', 'q4'], float: 200000, low: 50000, colour: 'sage', active: true,
      cash: 200000, steps: 1, lastEntry: 'ltop' } }),
    run: db => batch(db('four@example.com'), [
      ['set', 'pettyEntries/pcl1', { tin: 'lt', type: 'spend', kind: 'cash', taken: 3000, amount: 3000, what: 'Tea and milk', category: 'Refreshments', date: today, by: 'q1',
        status: 'cash-out', keeperOk: '', secondOk: '', note: '', step: 2, createdAt: today + ' 10:00', updatedAt: today + ' 10:00' }],
      ['update', 'pettyTins/lt', { cash: 197000, steps: 2, lastEntry: 'pcl1', updatedAt: today + ' 10:00' }]]) },
  { id: 'M', what: 'a Community board notice posted by the fourth person on one sign-in', anchor: "      allow create: if newItem('board',",
    seed: () => base(),
    run: db => db('four@example.com').doc('board/m1').set({ kind: 'need', title: 'Looking for a plumber', body: 'A dripping tap, made-up notice', phone: '',
      personId: 'q4', name: 'Di', status: 'waiting', endsAt: Date.now() + 30 * 86400000, renews: 0, note: '', by: '', decidedAt: 0, doneAt: 0, reports: [],
      createdAt: today + ' 10:00', updatedAt: today + ' 10:00' }) },
  { id: 'RB', what: 'the only Church Partner of four on one sign-in (a number and PIN) reports a Community board notice', anchor: ['match /board/{id}', '      allow update: if changesItem('],
    seed: () => Object.assign(base(), LAST_ONLY, { ['roles/' + PIN4]: FOUR['roles/four@example.com'], 'board/r1': noticeUp() }), run: reported('board/r1') },
  { id: 'RM', what: 'the same person reports a Marketplace listing with every box filled', anchor: ['match /market/{id}', '      allow update: if changesItem('],
    seed: () => Object.assign(base(), LAST_ONLY, { ['roles/' + PIN4]: FOUR['roles/four@example.com'], 'market/r1': listingUp() }), run: reported('market/r1') },
  { id: 'RK', what: 'the church secretary (a keeper while none is chosen), the only Church Partner of four on one sign-in, keeps a reported listing up', anchor: ['match /market/{id}', '      allow update: if changesItem('],
    seed: () => Object.assign(base(), LAST_ONLY, { 'settings/church': Object.assign({}, church, { rosterExtra: ['q4'] }), 'market/r1': listingUp() }),
    run: db => db('four@example.com').doc('market/r1').update({ reports: [], note: '', by: 'Di', decidedAt: 2, updatedAt: today + ' 11:00' }) },
  // N: Find a Midweek Group (find-group-opus-55): the fourth person on one sign-in asks to join a group in the list
  { id: 'N', what: 'the fourth person on one sign-in asks to join a Midweek Group in the list', anchor: "      allow create: if mine(request.resource.data.personId) && onlyKeys(['groupId'",
    seed: () => Object.assign(base(), { 'settings/lifeList': { groups: { lg1: { name: 'Tuesday group', day: 2, time: '19:00', freq: 'weekly', where: { home: true, town: 'Hilton' }, leaders: 'Lee' } }, updatedAt: today },
      'careGroups/lg1': { type: 'life', name: 'Tuesday group', leaderIds: ['l1'], memberIds: ['l1'], listed: true } }),
    run: db => db('four@example.com').doc('lifeAsks/lg1_q4').set({ groupId: 'lg1', personId: 'q4', name: 'Di Four', note: 'May I come?', status: 'asked', createdAt: today + ' 10:00' }) },
  // O to Q (one-shape-notes-1). O: a Care Group leader (the fourth on one sign-in; not on the care team, not the need's writer, not a named
  // visitor, so every way in pcHelp is asked and the last one, leading the group, says yes) asks the need's helper to help
  { id: 'O', what: 'a pastoral care "help" note from a Care Group leader, the fourth person on one sign-in', anchor: "      allow create: if id.matches('pc_[a-z0-9]+_.+') && anyone() && okAt() && pcNote(",
    seed: () => Object.assign(base(), { 'careNeeds/n5': { pid: 'x1', gid: 'g1', kind: 'meal', who: 'v1', by: '2027-01-10', text: 'Made-up', done: false, createdBy: 'c1', createdAt: today } }),
    run: db => db('four@example.com').doc('messages/pc_help_n5').set({ kind: 'visits', care: 'help', on: 'n5', fromId: 'q4', to: ['v1'], title: '', body: '', fromName: '', audience: '',
      deliveredBy: [], readBy: [] }) },
  // P: under 18 by a birth date in their details record (the dearer way: not marked as a child), no children's minister named, so the
  // librarians and the church secretary
  { id: 'P', what: 'a message to the librarians from someone under 18, the fourth person on one sign-in', anchor: "      allow create: if anyone() && okAt()\n        && (!id.matches('^(chain|needed|rr|rl",
    seed: () => Object.assign(base(), { 'settings/church': Object.assign({}, church, { librarianIds: ['lb1'] }),
      'details/q4': { birthDate: (new Date().getUTCFullYear() - 12) + today.slice(4) } }),
    run: db => db('four@example.com').doc('messages/p1').set({ kind: 'library', fromId: 'q4', fromName: 'Di Four', to: ['lb1', 's1'], title: '', body: 'Is the book back yet?',
      audience: 'secretary', deliveredBy: ['q4'], readBy: ['q4'] }) },
  // Q: the robot moves a chain on and asks the next person (here the fourth person on one sign-in)
  { id: 'Q', what: 'the robot\'s "can you take this place" note', anchor: '      allow create: if robot() && okAt() && robotNote(',
    seed: () => Object.assign(base(), { 'serveSwaps/qa1': { mode: 'next', status: 'asked', fromId: 's1', toId: 'q4', asked: ['p1'], teamId: 'kt', serviceId: 'k1', positionId: 'kp' } }),
    run: db => db('robot@example.com').doc('messages/chain_qa1_1').set({ kind: 'roster', roster: 'cover', turns: ['qa1'], fromId: 'robot', to: ['q4'], title: '', body: '', fromName: '',
      audience: '', deliveredBy: [], readBy: [] }) },
  // R to V (teams-data, teams-design.md 7.4 and 14): a department's leader (the fourth person on one sign-in, the department set to
  // Department leaders) saves a team with people on its list; puts one of a team's scheduled positions on a date (a team of 8 is 8 such
  // writes, each checked alone); a member reads their own team; the fourth person asks to join a team; a team's own leader asks for the
  // requests that name them
  { id: 'R', what: 'a department\'s leader (the fourth on one sign-in) sets up a team of 8 with people on its list', anchor: "      allow create: if okAt() && (lineup(request.resource.data) ? setsLineup(",
    seed: () => Object.assign(base(), teamSeed()),
    run: db => db('four@example.com').doc('groups/ln1').set(lineupDoc()) },
  { id: 'S', what: 'the same leader puts one of the team\'s scheduled positions on a date (one of 8)', anchor: "      allow create: if anyone() && okAt() && okTurnState(request.resource.data)",
    seed: () => Object.assign(base(), teamSeed(), { 'groups/ln1': lineupDoc() }),
    run: db => db('four@example.com').doc('assignments/t1').set({ serviceId: 'tsv', positionId: 'tp1', personId: 'm1', status: 'pending', source: 'manual', reason: 'Team: Band A', state: 'draft',
      periodId: ym, teamId: 'tdept', updatedBy: 'q4', lineupId: 'ln1' }) },
  { id: 'T', what: 'a member (the fourth on one sign-in) reads the team they are in', anchor: ['match /groups/{id}', '      allow read: if staff()'],
    seed: () => Object.assign(base(), teamSeed(), { 'groups/ln2': lineupDoc({ teamId: 'tother', memberIds: ['m1', 'q4'], seats: [{ id: 'm1', p: 'tp1', n: 'M.' }, { id: 'q4', p: 'tp1', n: 'D.' }] }) }),
    run: db => db('four@example.com').doc('groups/ln2').get() },
  { id: 'U', what: 'the fourth person on one sign-in asks to join a team', anchor: "      allow create: if rosterer() || (mine(request.resource.data.personId) && okAsk(",
    seed: () => Object.assign(base(), teamSeed(), { 'groups/ln1': lineupDoc() }),
    run: db => db('four@example.com').doc('serveOffers/ta1').set({ personId: 'q4', positionId: 'tp1', teamId: 'tdept', kind: 'team', lineupId: 'ln1', leadId: 'm1', note: 'May I join?', status: 'waiting', frequency: '', times: [] }) },
  { id: 'V', what: 'a team\'s own leader (the fourth on one sign-in) asks for the requests that name them', anchor: ['match /serveOffers/{id}', '      allow read: if rosterer()'],
    seed: () => Object.assign(base(), teamSeed(), { 'serveOffers/ta2': { personId: 'm1', positionId: 'tp1', teamId: 'tdept', kind: 'team', lineupId: 'ln1', leadId: 'q4', status: 'waiting' } }),
    run: db => db('four@example.com').collection('serveOffers').where('leadId', '==', 'q4').get() },
  { id: 'W', what: 'the fourth person on one sign-in ticks "more than one service a day" on their own record (and takes themselves off happy to cover)', anchor: ['match /people/{id}', '      allow update: if (manager()'],
    seed: () => Object.assign(base(), { 'people/q4': P('Di', 'Four', { serveDouble: true, noCelebrate: true }) }),
    run: db => db('four@example.com').doc('people/q4').update({ serveMany: true, serveDouble: false, updatedAt: '2026-12-18 09:00' }) },
  // Serving together (serving-together-privacy-data): a group of twelve, the most a member may ask for. GL: neither the church office nor the
  // asker, so the check for leaving is the last one tried
  { id: 'GL', what: 'the fourth person on one sign-in takes themselves out of a together group of 12 that someone else asked for', anchor: ['match /groups/{id}', '      allow update: if okAt() && (lineup(resource.data)'],
    seed: () => Object.assign(base(), { 'groups/tg1': togetherDoc({ byId: 'm1', byName: 'Mo One' }) }),
    run: db => db('four@example.com').doc('groups/tg1').update({ memberIds: TWELVE.slice(0, 11), updatedAt: today, _at: at() }) },
  { id: 'GA', what: 'the fourth person on one sign-in asks to serve with 11 people', anchor: "      allow create: if okAt() && (lineup(request.resource.data) ? setsLineup(",
    seed: () => base(), run: db => db('four@example.com').doc('groups/tg2').set(togetherDoc({ _at: at() })) },
  // Serving less at once (per-service-frequency-data): the dearest record there may be – six services with their own "how often" and seven
  // breaks, the last line looked at the one that decides – and one request about a service, with the shape check
  { id: 'SA', what: 'the fourth person on one sign-in serves less in a position where someone looks first: six services with their own how often, seven breaks', anchor: "      allow update: if (anyone() && resource.data.personId in myIds() && ownChange(",
    seed: () => Object.assign(base(), { 'teams/sdept': { name: 'Readings' }, 'positions/spos': { teamId: 'sdept', name: 'Reading' }, 'skills/q4_spos': serveRec('weekly') }),
    run: db => db('four@example.com').doc('skills/q4_spos').update({ frequency: 'monthly', times: SLOTS7, at: serveRec('monthly').at, pause: Object.fromEntries(SLOTS7.map(k => [k, '2027-03-31'])), updatedAt: today, _at: at() }) },
  { id: 'SD', what: 'the same person gives up all six services\' own how often and keeps the services (each line taken away is compared with the shared word)', anchor: "      allow update: if (anyone() && resource.data.personId in myIds() && ownChange(",
    seed: () => Object.assign(base(), { 'teams/sdept': { name: 'Readings' }, 'positions/spos': { teamId: 'sdept', name: 'Reading' }, 'skills/q4_spos': serveRec('weekly') }),
    run: db => db('four@example.com').doc('skills/q4_spos').set(Object.assign(serveRec('monthly'), { at: {}, pause: Object.fromEntries(SLOTS7.map(k => [k, '2027-03-31'])), _at: at() })) },
  { id: 'SB', what: 'the same person stops serving there (their record, and the note other phones read)', anchor: ['match /skills/{id}', '      allow delete: if rosterer()'],
    seed: () => Object.assign(base(), { 'teams/sdept': { name: 'Readings' }, 'positions/spos': { teamId: 'sdept', name: 'Reading' }, 'skills/q4_spos': serveRec('weekly') }),
    run: db => batch(db('four@example.com'), [['delete', 'skills/q4_spos'], ['set', 'goneStaff/skills~q4_spos', { c: 'skills', id: 'q4_spos', _at: at() }]]) },
  { id: 'SC', what: 'the same person asks to serve more often at one service', anchor: "      allow create: if rosterer() || (mine(request.resource.data.personId) && okAsk(",
    seed: () => Object.assign(base(), { 'teams/sdept': { name: 'Readings' }, 'positions/spos': { teamId: 'sdept', name: 'Reading' } }),
    run: db => db('four@example.com').doc('serveOffers/sq1').set({ personId: 'q4', positionId: 'spos', kind: 'change', slot: '17:00', frequency: 'weekly', note: 'We moved closer', status: 'waiting', createdAt: today, updatedAt: today }) },
  // X to Z (rule-steps-open-paths). X: "I took cash", then later the slip: the spend is sent for approval with R2.50 change going back into
  // the tin, so the entry, its slip and the tin's total go in one write (as Store.pettySave saves it)
  { id: 'X', what: 'the person who took petty cash sends the spend with its slip, on a sign-in shared by four: entry, slip and tin in one write', anchor: '      allow update: if anyone() && pettyUpdate(id,',
    seed: () => Object.assign(base(), { 'pettyTins/lt': officeTin({ cash: 197000, steps: 2, lastEntry: 'pcl1' }), 'pettyEntries/pcl1': cashOut }),
    run: db => batch(db('four@example.com'), [
      ['set', 'pettySlips/pcl1', { data: 'data:image/jpeg;base64,AAAA', at: today + ' 11:00' }],
      ['set', 'pettyEntries/pcl1', Object.assign({}, cashOut, { status: 'waiting', amount: 2750, slipAt: 'x', step: 3 })],
      ['update', 'pettyTins/lt', { cash: 197250, steps: 3, lastEntry: 'pcl1', updatedAt: today + ' 11:00' }]]) },
  { id: 'Y', what: 'a Keeper (not an Administrator) on a sign-in shared by four approves a transfer: the entry and both tins in one write', anchor: '      allow update: if anyone() && pettyUpdate(id,',
    seed: () => Object.assign(base(), { 'settings/church': Object.assign({}, church, { keepers: { petty: ['q1'] } }), 'pettyTins/lt': officeTin(),
      'pettyTins/lt2': { name: 'Youth tin', kind: 'personal', users: ['v1'], float: 100000, active: true, cash: 50000, steps: 1, lastEntry: 'ltop2' }, 'pettyEntries/x1': waitingMove }),
    run: db => batch(db('four@example.com'), [
      ['update', 'pettyTins/lt', { cash: 180000, steps: 2, lastEntry: 'x1' }],
      ['update', 'pettyTins/lt2', { cash: 70000, steps: 2, lastEntry: 'x1' }],
      ['set', 'pettyEntries/x1', Object.assign({}, waitingMove, { keeperOk: 'q1', status: 'approved', step: 2, toStep: 2 })]]) },
  { id: 'Z', what: 'the fourth person on one sign-in posts a Library review: the review and its score in one write', anchor: ['match /bookReviews/{rid}', '      allow create: if mineNew() && okReview('],
    seed: () => libSeed(),
    run: db => { const d = db('four@example.com'); return scored(d, b => b.set(d.doc('bookReviews/q4~bk2'), reviewOf('q4', 'Di Four', 5)), 5, 1, 'q4~bk2'); } },
  { id: 'LA', what: 'a librarian, the fourth person on one sign-in, hides a review: the review and its score in one write', anchor: ['match /bookReviews/{rid}', '      allow update: if librarian()'],
    seed: () => libSeed({ 'settings/church': Object.assign({}, church, { librarianIds: ['q4'] }), 'people/w1': P('Wes', 'Writer'), 'bookReviews/w1~bk2': reviewOf('w1', 'Wes Writer', 4) }),
    run: db => { const d = db('four@example.com'); return scored(d, b => b.update(d.doc('bookReviews/w1~bk2'), { hidden: true, hiddenBy: 'q4', hiddenAt: at() }), -4, -1, 'w1~bk2'); } },
  { id: 'LL', what: 'a librarian, the fourth person on one sign-in, lends an item: the loan, the book, the mirror and the times borrowed in one write', anchor: ['match /books/{id}', '      allow update: if (librarian()'],
    seed: () => libSeed({ 'settings/church': Object.assign({}, church, { librarianIds: ['q4'] }), 'libraryStats/out': { o: { bk7: 1 }, last: 'bk7', at: at() }, 'libraryStats/borrows': { n: { bk2: 3 }, since: today } }),
    run: db => { const d = db('four@example.com'), b = d.batch();
      b.set(d.doc('loans/ll1'), { bookId: 'bk2', title: 'Mere Christianity', personId: 's1', name: 'Sam Sender', mobile: '082 000 0001', visitor: false, out: today, due: today, back: '', note: '', createdAt: today, updatedAt: today });
      b.update(d.doc('books/bk2'), { out: 1 });
      b.update(d.doc('libraryStats/out'), new firebase.firestore.FieldPath('o', 'bk2'), 1, 'last', 'bk2', 'at', at());
      b.set(d.doc('libraryStats/borrows'), { n: { bk2: inc(1) }, updatedAt: today }, { merge: true }); return b.commit(); } },
  { id: 'PL', what: 'a service planner, the fourth person on one sign-in, saves a plan of 40 items with its log of changes', anchor: ['match /services/{id}', '      allow update: if anyone() && meIn('],
    seed: () => Object.assign(base(), { 'settings/church': Object.assign({}, church, { rosterExtra: ['s1'], keepers: { order: ['q4'] } }), 'services/tsv': planned(0) }),
    run: db => db('four@example.com').doc('services/tsv').set(planned(1)) },
  { id: 'VA', what: 'a volunteer, the fourth person on one sign-in, ticks the reading of their scheduled position (as an answer is saved)', anchor: ['match /assignments/{id}', '      allow update: if anyone() && okAt() && changesTurn('],
    seed: () => Object.assign(base(), { 'rosterConfig/main': { draftsOn: true }, 'assignments/va1': readerTurn() }),
    run: db => db('four@example.com').doc('assignments/va1').set(readerTurn({ practised: 'Luke 2:1-14 ~q4', updatedAt: today + ' 11:00' })) },
  // SW (swap-dates-data; 19b swap-dates-fixes): the one write of a yes – the asker's position (taken over), the other one (handed over) and the ask. Both
  // positions pass the line of the anchor, so the figure is the dearer of the two: the asker's, sw1. The dearest way there is: the asker (q3) is on the same
  // sign-in, and the person asked (q4) also leads the department and was the last to change who serves. Measured one by one (29 Dec 2026): sw1 772, sw2 731;
  // an asker on another sign-in 731 and 731; the ask itself 521
  { id: 'SW', what: 'the fourth person on one sign-in says yes to a swap of dates with the third: both scheduled positions and the request in one write', anchor: ['match /assignments/{id}', '      allow update: if anyone() && okAt() && changesTurn('],
    seed: () => Object.assign(base(), teamSeed(), { 'services/tsv2': { date: today, time: '18:00', name: 'Evening' }, 'assignments/sw1': readerTurn({ personId: 'q3', updatedBy: 'q4' }), 'assignments/sw2': readerTurn({ serviceId: 'tsv2', updatedBy: 'q4' }),
      'serveSwaps/sw1': { fromId: 'q3', fromName: 'Cy Four', toId: '', toName: 'Di Four', toIds: ['q4'], nos: [], serviceId: 'tsv', positionId: 'tp1', status: 'asked', turn: readerTurn({ personId: 'q3' }), swap: 'sw2',
        untilMs: Date.now() + 2 * 86400000, createdAt: today, updatedAt: today } }),
    run: db => batch(db('four@example.com'), [['update', 'assignments/sw1', { personId: 'q4', status: 'accepted', updatedAt: today, _at: at() }],
      ['update', 'assignments/sw2', { personId: 'q3', status: 'accepted', swapped: 'sw1', updatedAt: today, _at: at() }], ['update', 'serveSwaps/sw1', { status: 'taken', toId: 'q4', toName: 'Di Four', updatedAt: today }]]) },
  { id: 'NX', what: 'the fourth person on one sign-in starts "Ask the next free person" over their own earlier ask that still waits, with eight people free', anchor: ['match /serveSwaps/{id}', '      allow update: if anyone() && (rosterer() || (chainAsking('],
    seed: () => Object.assign(base(), teamSeed(), { 'teams/tdept': { name: 'Music', rosteredBy: 'office', onDecline: 'next' }, 'assignments/nx1': readerTurn({ status: 'declined', cover: ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8'] }),
      'serveSwaps/nx1': { fromId: 'q4', fromName: 'Di Four', toId: 's1', toName: 'Sam Sender', serviceId: 'tsv', positionId: 'tp1', status: 'asked', createdAt: today, updatedAt: today } }),
    run: db => db('four@example.com').doc('serveSwaps/nx1').set(askNext()) },
  { id: 'NXS', what: 'path NX with the list of who could step in where it is kept now (standIns): eight on it, three in the chain, and their names in the request', anchor: ['match /serveSwaps/{id}', '      allow update: if anyone() && (rosterer() || (chainAsking('],
    seed: () => Object.assign(base(), teamSeed(), { 'teams/tdept': { name: 'Music', rosteredBy: 'office', onDecline: 'next' }, 'assignments/nx1': readerTurn({ status: 'declined' }),
      'standIns/nx1': { ids: ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8'], names: ['Mo One', 'Mo Two', 'Mo Three', 'Mo Four', 'Mo Five', 'Mo Six', 'Mo Seven', 'Mo Eight'], date: today, updatedAt: today },
      'serveSwaps/nx1': { fromId: 'q4', fromName: 'Di Four', toId: 's1', toName: 'Sam Sender', serviceId: 'tsv', positionId: 'tp1', status: 'asked', createdAt: today, updatedAt: today } }),
    run: db => db('four@example.com').doc('serveSwaps/nx1').set(askNext({ chain: ['m1', 'm2', 'm3'], names: ['Mo One', 'Mo Two', 'Mo Three'] })) },
  // Phone notifications (push-data-opus): the same reply as A, with its queue note in the same write (each record's rule line is counted alone)
  { id: 'PA', what: 'the ordinary reply of path A, sent together with its queue note: the message', anchor: "      allow create: if anyone() && okAt()\n        && (!id.matches('^(chain|needed|rr|rl",
    seed: () => pushSeed(), run: db => replyQueued(db('four@example.com')) },
  { id: 'PQ', what: 'the same write: its queue note', anchor: "      allow create: if anyone() && onlyKeys(['to', 'due', 'at'])",
    seed: () => pushSeed(), run: db => replyQueued(db('four@example.com')) },
  { id: 'PD', what: 'a Pastor without the "people" tick, the fourth person on one sign-in, has marked someone as left: their devices go', anchor: "      allow delete: if mine(pid) || may('people') || (manager()",
    seed: () => Object.assign(base(), { 'roles/four@example.com': { role: 'pastor', personId: 'q1', also: ['q2', 'q3', 'q4'] }, 'people/s1': { firstName: 'Sam', lastName: 'Sender', active: false, category: 'Former member' }, 'pushTo/s1': { subs: [] } }),
    run: db => db('four@example.com').doc('pushTo/s1').delete() },
  // ES, KP (rule-steps-margin). ES's anchor: the sign-up, eventSignups/es1_x1. KP's: settings/church, on the line after the pastoral care one
  { id: 'ES', what: 'staff (not an organiser), the fourth person on one sign-in, change an event sign-up of 12 people that they added', anchor: ['match /eventSignups/{id}', '      allow update: if (robot()'],
    seed: () => Object.assign(base(), { 'roles/four@example.com': { role: 'rosters', personId: 'q1', also: ['q2', 'q3', 'q4'] }, 'events/es1': eventOn, 'eventSignups/es1_x1': signedUp }),
    run: db => db('four@example.com').doc('eventSignups/es1_x1').set(Object.assign({}, signedUp, { guests: 2, updatedAt: today + ' 11:00' })) },
  { id: 'OW', what: 'the church secretary, the fourth person on one sign-in and its only Church Partner, asks for emails on her own sign-up of 12 people, for an event without them', anchor: ['match /eventSignups/{id}', '      allow update: if (robot()'],
    seed: () => Object.assign(base(), { 'settings/church': Object.assign({}, church, { rosterExtra: ['q4'] }), 'people/q1': P('Ada', 'Four', { category: 'Attender' }), 'people/q2': P('Bo', 'Four', { category: 'Attender' }),
      'people/q3': P('Cy', 'Four', { category: 'Attender' }), 'events/es1': Object.assign({}, eventOn, { who: 'partners', email: false }), 'eventSignups/es1_q4': ownSignUp }),
    run: db => db('four@example.com').doc('eventSignups/es1_q4').set(Object.assign({}, ownSignUp, { email: 'di@example.com', updatedAt: today + ' 11:00' })) },
  { id: 'KP', what: 'the Senior Pastor with the "settings" tick, the fourth person on one sign-in, chooses the petty cash Keepers', anchor: ['match /settings/{doc}', '      allow update: if (admin()'],
    seed: () => Object.assign(base(), { 'roles/four@example.com': { role: 'pastor', personId: 'q1', also: ['q2', 'q3', 'q4'], can: ['settings'] },
      'settings/church': Object.assign({}, church, { seniorPastorId: 'q4', rosterExtra: ['s1'], rosterTeam: ['c1', 's1'], keepers: { petty: ['s1'] } }) }),
    run: db => db('four@example.com').doc('settings/church').update({ keepers: { petty: ['c1'] } }) },
  // The published roster on small pages (roster-pages-data)
  { id: 'RP', what: 'an attendee, the fourth person on one sign-in, asks for the roster pages from this month on', anchor: ['match /rosterPages/{id}', '      allow read: if staff()'],
    seed: () => Object.assign(base(), { 'people/q1': P('Ada', 'Four', { category: 'Attender' }), 'people/q2': P('Bo', 'Four', { category: 'Attender' }), 'people/q3': P('Cy', 'Four', { category: 'Attender' }),
      'people/q4': P('Di', 'Four', { category: 'Attender' }), ['rosterPages/' + ym]: rosterPage(), 'rosterPages/now': { v: 1, mark: at(), months: [ym], full: at(), _at: at() } }),
    run: db => db('four@example.com').collection('rosterPages').where(firebase.firestore.FieldPath.documentId(), '>=', ym).get() },
  { id: 'RL', what: 'a department’s leader, the fourth person on one sign-in, takes someone off a published position: the position, its note and its line on the page of 1,200', anchor: ['match /rosterPages/{id}', '      allow update: if anyone() && changed()'],
    seed: () => Object.assign(base(), teamSeed(), { 'rosterConfig/main': { draftsOn: true, allowLeaderPostPublishEdits: true }, ['rosterPeriods/' + ym]: { state: 'published', teams: {} },
      'services/tsv': { date: today, time: '23:59', name: 'Evening' }, 'assignments/rl1': readerTurn({ personId: 'm1' }), ['rosterPages/' + ym]: rosterPage() }),
    run: db => { const d = db('four@example.com'), b = d.batch(); b.delete(d.doc('assignments/rl1')); b.set(d.doc('goneStaff/assignments~rl1'), { c: 'assignments', id: 'rl1', personId: 'm1', teamId: 'tdept', by: 'q4', _at: at() });
      b.update(d.doc('rosterPages/' + ym), new firebase.firestore.FieldPath('t', 'rl1'), firebase.firestore.FieldValue.delete(), '_at', at()); return b.commit(); } },
  { id: 'PO', what: 'the note that the fourth person on one sign-in switched the serving notifications off', anchor: "      allow create: if anyone() && okAt()\n        && (!id.matches('^(chain|needed|rr|rl",
    seed: () => Object.assign(base(), { 'settings/church': Object.assign({}, church, { rosterTeam: ['c1', 's1'] }), 'pushTo/q4': { subs: [], r: false }, 'rosterConfig/main': { draftsOn: true },
      'services/tsv': { date: today, time: '23:59', name: 'Evening' }, 'assignments/po1': readerTurn() }),
    run: db => db('four@example.com').doc('messages/ro_push_q4_' + today).set({ kind: 'roster', roster: 'remindoff', turns: ['po1'], fromId: 'q4', fromName: 'Di Four', to: ['c1', 's1'], title: '', audience: '',
      body: 'Di Four has switched off phone notifications about serving.', deliveredBy: [], readBy: [] }) }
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
process.exit(bad ? 1 : 0);
