/* TRIAL ONLY (step report-steps). NEVER FOR MAIN.   node tests/trial/steps.mjs <shard> <of> <label,label...> [regex of ids]
 * Rule steps of every change to a notice or a listing, with the method of tools/rule-steps.mjs, on tests/trial/<label>.rules. Made-up people only. */
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import firebase from 'firebase/compat/app';
import 'firebase/compat/firestore';
firebase.setLogLevel('silent');
const [shard, of] = process.argv.slice(2, 4).map(Number), labels = process.argv[4].split(','), only = new RegExp(process.argv[5] || '.');
const RULES = {}; labels.forEach(l => { RULES[l] = readFileSync(new URL('./' + l + '.rules', import.meta.url), 'utf8'); });
const TERM = 'request.time != null', tree = n => n <= 1 ? TERM : '(' + tree(n >> 1) + ' && ' + tree(n - (n >> 1)) + ')', pad = n => n ? tree(n) + ' && ' : '';
let runs = 0;
function padded(rules, [from, line], n) { const at = rules.indexOf(line, rules.indexOf(from)); if (at < 0 || rules.indexOf(from) < 0) throw new Error('anchor not found: ' + line); const i = rules.indexOf(': if ', at) + 5; return rules.slice(0, i) + pad(n) + rules.slice(i); }
async function tryOnce(rules, path, n) {
  let env;
  try { env = await initializeTestEnvironment({ projectId: 'demo-rs-' + process.pid + '-' + (++runs), firestore: { rules: padded(rules, path.anchor, n) } }); }
  catch (e) { console.log('  (rules with ' + n + ' terms would not load: ' + String(e.message).slice(0, 200) + ')'); return false; }
  try {
    await env.withSecurityRulesDisabled(async c => { const f = c.firestore(); for (const [p, d] of Object.entries(path.seed())) await f.doc(p).set(d); });
    await path.run(env.authenticatedContext('uid-w', path.pin ? { email: PIN, email_verified: false } : { email: 'who@example.com', email_verified: true }).firestore());
    return true;
  } catch (e) { if (n === 0) path.why = String(e.message).replace(/\s+/g, ' ').trim(); return false; } finally { await env.cleanup(); }
}
async function fits(rules, path, top) {
  if (!(await tryOnce(rules, path, 0))) return -1;
  let lo = 0, hi = top || 700;
  if (!top) while (await tryOnce(rules, path, hi)) { lo = hi; hi += 700; if (hi > 5000) return hi; }
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (await tryOnce(rules, path, mid)) lo = mid; else hi = mid; }
  return lo;
}
async function all(jobs) { const out = new Array(jobs.length); let next = 0; await Promise.all(Array.from({ length: 4 }, async () => { while (next < jobs.length) { const i = next++; out[i] = await jobs[i](); } })); return out; }

const PIN = '0820000000-1@pin.church-hub.invalid', now = Date.now(), DAY = 86400000;
const CAT = { P: 'Church Partner', A: 'Attender', S: 'Staff' };
const church = { churchName: 'Test church', seniorPastorId: 'r1', careCoordIds: ['c1'], communionIds: [], careConcernIds: ['w1'], secretaryIds: ['s1'], carers: { visits: ['q4'] }, careRemindOn: true, attendeeCan: ['names', 'write'] };
const long = n => 'x'.repeat(n);
const NOTICE = { kind: 'thanks', title: long(80), body: long(600), phone: long(30), personId: 'x1', name: long(60), status: 'live', endsAt: now + 20 * DAY, renews: 2, note: long(300), by: long(60), decidedAt: now, doneAt: 0, reports: [], createdAt: 'x', updatedAt: 'x' };
const LISTING = { kind: 'free', title: long(80), body: long(1000), personId: 'x1', name: long(60), status: 'live', endsAt: now + 20 * DAY, renews: 2, note: long(300), by: long(60), decidedAt: now, doneAt: 0, reports: [], createdAt: 'x', updatedAt: 'x', price: 100, offer: true, condition: long(20), category: long(20), area: long(60), photos: 3, thumb: long(60000) };
const KEEP = { board: ['q4'], market: ['q4'] }, OTHERS = { keepers: { board: ['s1'], market: ['s1'] } }, BYNAME = { keepers: KEEP }, SEC = { rosterExtra: ['q4'] };
const ANCH = p => ['match /' + p + '/{id} {', '      allow update: if '];
const PATHS = [];
/** o: cats (one letter a person, X no record), role, st (settings), was / set (the item, the change), pin, a (more on the access entry), del (fields taken off first) */
const add = (id, what, o) => { for (const p of o.on || ['board', 'market']) PATHS.push({ id: id + (p === 'board' ? 'n' : 'l'), what: (p === 'board' ? 'notice: ' : 'listing: ') + what, pin: o.pin, anchor: o.anchor ? o.anchor(p) : ANCH(p),
  seed: () => { const ids = [...o.cats].map((c, i) => 'q' + (i + 1)), it = Object.assign({}, p === 'board' ? NOTICE : LISTING, o.was, (o.plus || {})[p]); (o.del || []).forEach(k => delete it[k]);
    const s = { 'settings/church': Object.assign({}, church, o.st), 'people/s1': { category: 'Church Partner' }, 'people/x1': { category: 'Church Partner' }, ['roles/' + (o.pin ? PIN : 'who@example.com')]: Object.assign({ role: o.role || 'member', personId: 'q1' }, ids.length > 1 ? { also: ids.slice(1) } : {}, o.a), [p + '/b1']: it };
    ids.forEach((q, i) => { if (o.cats[i] !== 'X') s['people/' + q] = { firstName: 'Made', lastName: 'Up', familyRole: 'adult', active: true, category: CAT[o.cats[i]] }; }); return s; },
  run: db => o.run ? o.run(db, p) : db.doc(p + '/b1').update(typeof o.set === 'function' ? o.set(p) : o.set) }); };
const rep = (...ids) => ({ reports: ids }), OLD = Array.from({ length: 46 }, (x, i) => 'o' + i);
const del = firebase.firestore.FieldValue.delete();
// WHY 1 and 2
add('A1', 'a Church Partner alone reports', { cats: 'P', set: rep('q1') });
add('A2', 'a couple, both Church Partners: the second reports', { cats: 'PP', set: rep('q2') });
add('A3', 'a couple, the 2nd the only Church Partner, reports', { cats: 'AP', set: rep('q2') });
add('A4', 'three Church Partners: the third reports', { cats: 'PPP', set: rep('q3') });
add('A5', 'four Church Partners: the fourth reports', { cats: 'PPPP', set: rep('q4') });
add('A6', 'the 4th the only Church Partner reports', { cats: 'AAAP', set: rep('q4') });
add('A7', 'the same, keepers chosen by name (not them)', { cats: 'AAAP', st: OTHERS, set: rep('q4') });
add('A8', 'the 3rd of three the only Church Partner reports', { cats: 'AAP', set: rep('q3') });
// looking for the dearest report
add('B1', 'A6, the first three with no record', { cats: 'XXXP', set: rep('q4') });
add('B2', 'A6, 46 others reported it, all four put their names in, updatedAt too', { cats: 'AAAP', was: { reports: OLD }, set: { reports: OLD.concat(['q1', 'q2', 'q3', 'q4']), updatedAt: 'y' } });
add('B3', 'A6, signed in with a number and PIN', { cats: 'AAAP', pin: 1, set: rep('q4') });
add('B4', 'A6 with roles written as a list', { cats: 'AAAP', a: { roles: ['member'] }, set: rep('q4') });
add('B5', 'A6, three church secretaries named, none of them', { cats: 'AAAP', st: { rosterExtra: ['s1', 's2', 's3'] }, set: rep('q4') });
add('B6', 'A6, the 4th is the secretary (a keeper while none is chosen)', { cats: 'AAAP', st: SEC, set: rep('q4') });
add('B7', 'A6, their own item', { cats: 'AAAP', was: { personId: 'q4' }, set: rep('q4') });
add('B8', 'B7, the item of the first on the sign-in', { cats: 'AAAP', was: { personId: 'q1' }, set: rep('q4') });
add('B9', 'A6, only updatedAt changed', { cats: 'AAAP', set: { updatedAt: 'y' } });
add('B10', 'A6, item with only the boxes it must have', { cats: 'AAAP', del: ['body', 'phone', 'name', 'renews', 'note', 'by', 'decidedAt', 'doneAt', 'reports', 'price', 'offer', 'condition', 'category', 'area', 'photos', 'thumb', 'createdAt', 'updatedAt'], set: rep('q4') });
add('B11', 'B3 with 46 reports, everything at once', { cats: 'XXXP', pin: 1, was: { reports: OLD }, a: { roles: ['member'] }, set: { reports: OLD.concat(['q1', 'q2', 'q3', 'q4']), updatedAt: 'y' } });
add('B12', 'signed in with a number and PIN, alone', { cats: 'P', pin: 1, set: rep('q1') });
add('B13', 'a Roster coordinator, 4th of four, reports', { cats: 'AAAP', role: 'rosters', set: rep('q4') });
add('B14', 'an Administrator, 4th of four, reports', { cats: 'AAAP', role: 'admin', set: rep('q4') });
// the keeper
for (const [k, st, w] of [['K', BYNAME, 'a keeper by name'], ['S', SEC, 'the secretary (no keepers chosen)']]) {
  add(k + '1', w + ', 4th and the only Church Partner, approves', { cats: 'AAAP', st, was: { status: 'waiting' }, set: { status: 'live', by: 'x', decidedAt: 5, note: '', reports: [], endsAt: now + 30 * DAY, updatedAt: 'y' } });
  add(k + '2', w + ', the same, declines a reported one', { cats: 'AAAP', st, was: { reports: ['s1', 'x9'] }, set: { status: 'declined', by: 'x', decidedAt: 5, note: 'Sorry', reports: [], updatedAt: 'y' } });
  add(k + '3', w + ', the same, keeps a reported one up (as the app: reports cleared, decidedAt)', { cats: 'AAAP', st, was: { reports: ['s1', 'x9'] }, set: { by: 'x', decidedAt: 5, note: '', reports: [], updatedAt: 'y' } });
  add(k + '4', w + ', the same, only clears the reports', { cats: 'AAAP', st, was: { reports: ['s1', 'x9'] }, set: { reports: [], updatedAt: 'y' } });
  add(k + '5', w + ', the same, takes the reports box off', { cats: 'AAAP', st, was: { reports: ['s1', 'x9'] }, set: { reports: del, updatedAt: 'y' } });
  add(k + '6', w + ', K1 with a number and PIN', { cats: 'AAAP', pin: 1, st, was: { status: 'waiting' }, set: { status: 'live', by: 'x', decidedAt: 5, updatedAt: 'y' } });
  add(k + '7', w + ', K4 with no record for the first three', { cats: 'XXXP', st, was: { reports: ['s1', 'x9'] }, set: { reports: [], updatedAt: 'y' } });
  add(k + '8', w + ', takes one report off and puts their own on', { cats: 'AAAP', st, was: { reports: ['s1', 'x9'] }, set: { reports: ['s1', 'q4'], updatedAt: 'y' } });
}
add('D1', 'an Administrator alone approves', { cats: 'P', role: 'admin', was: { status: 'waiting' }, set: { status: 'live', by: 'x', decidedAt: 5, updatedAt: 'y' } });
add('D2', 'a Pastor, 4th of four, only clears the reports', { cats: 'AAAP', role: 'pastor', was: { reports: ['s1'] }, set: { reports: [], updatedAt: 'y' } });
// the poster
const OWN = { personId: 'q4', renews: 0 };
add('P1', 'the 4th changes their own: back to a keeper', { cats: 'AAAP', was: OWN, set: { status: 'waiting', title: 'Other', by: '', decidedAt: 0, updatedAt: 'y' } });
add('P2', 'the 4th: sorted / sold', { cats: 'AAAP', was: OWN, set: { status: 'done', doneAt: 5, updatedAt: 'y' } });
add('P3', 'the 4th renews it', { cats: 'AAAP', was: OWN, set: { renews: 1, endsAt: now + 30 * DAY, updatedAt: 'y' } });
add('P4', 'the 4th lowers the price', { on: ['market'], cats: 'AAAP', was: OWN, set: { price: 50, updatedAt: 'y' } });
add('P5', 'P1 with a number and PIN', { cats: 'AAAP', pin: 1, was: OWN, set: { status: 'waiting', title: 'Other', by: '', decidedAt: 0, updatedAt: 'y' } });
add('P6', 'P4 with a number and PIN', { on: ['market'], cats: 'AAAP', pin: 1, was: OWN, set: { price: 50, updatedAt: 'y' } });

const jobs = []; PATHS.filter(p => only.test(p.id)).forEach(p => labels.forEach(l => jobs.push({ p, l }))); const mine = jobs.filter((j, i) => i % of === shard);
const cal = await fits(RULES[labels[0]].replace('    match /audit/{id} {', '    match /stepPad/{id} { allow write: if true; }\n    match /audit/{id} {'),
  { anchor: ['match /stepPad/{id}', '{ allow write'], seed: () => ({}), run: db => db.doc('stepPad/x').set({ a: 1 }) });
const per = 1000 / (cal + 1), top = cal + 1;
console.log('RS calibration ' + cal + ' terms, ' + per.toFixed(2) + ' steps each; shard ' + shard + ' of ' + of + ': ' + mine.length + ' of ' + jobs.length);
const got = await all(mine.map(j => async () => { const q = Object.assign({}, j.p); const n = await fits(RULES[j.l], q, top); return { n, why: q.why }; }));
mine.forEach((j, i) => { const g = got[i]; console.log('RS\t' + j.p.id + '\t' + j.l + '\t' + (g.n < 0 ? (/maximum of 1000/.test(g.why) ? 'OUT' : /Service call/.test(g.why) ? 'LOOKUPS' : 'NO') : Math.round(1000 - g.n * per)) + '\t' + j.p.what); });
console.log('RS done');
await new Promise(go => process.stdout.write('', () => setTimeout(go, 3000))); process.exit(0);
