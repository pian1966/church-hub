/* TRIAL ONLY (step messages-shared-steps). NEVER FOR MAIN.   node tests/trial/steps.mjs <shard> <of> <label,label...> [regex of ids]
 * Rule steps of messages from shared sign-ins, with the method of tools/rule-steps.mjs, on tests/trial/<label>.rules. Made-up people only. */
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import firebase from 'firebase/compat/app';
import 'firebase/compat/firestore';
firebase.setLogLevel('silent');
const [shard, of] = process.argv.slice(2, 4).map(Number), labels = process.argv[4].split(','), only = new RegExp(process.argv[5] === 'pick' ? '^(LD.*|LR.)$' : process.argv[5] || '.');
const RULES = {}; labels.forEach(l => { RULES[l] = readFileSync(new URL('./' + l + '.rules', import.meta.url), 'utf8'); });
const TERM = 'request.time != null', tree = n => n <= 1 ? TERM : '(' + tree(n >> 1) + ' && ' + tree(n - (n >> 1)) + ')', pad = n => (n >= 1 ? tree(Math.floor(n)) + ' && ' : '') + 'true && '.repeat(Math.round((n % 1) * 100));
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
const CAT = { P: 'Church Partner', A: 'Attender' }, today = new Date().toISOString().slice(0, 10), MA = ['', "      allow create: if anyone() && okAt()\n        && (!id.matches('^(chain|needed|rr|rl"];
const church = { churchName: 'Test church', seniorPastorId: 'r1', careCoordIds: ['c1'], communionIds: [], careConcernIds: ['w1'], secretaryIds: ['s1'], carers: { visits: ['q4'] }, careRemindOn: true, attendeeCan: ['names', 'write'] };
const PATHS = [], FULL = { title: 'x'.repeat(120), audience: 'x'.repeat(120), body: 'x'.repeat(4000), showFrom: 0, some: false, createdAt: 'x', updatedAt: 'x' };
/** o: cats (a letter a person, X no record), by (who sends, 1 to 4: the last), role, a (more on the access entry), st (settings), pin, known (goes by a known-as name), full (every box filled), m (the message) */
const add = (id, what, o) => { const by = 'q' + (o.by || o.cats.length); PATHS.push({ id, what, pin: o.pin, anchor: MA,
  seed: () => { const ids = [...o.cats].map((c, i) => 'q' + (i + 1)), person = c => ({ firstName: 'Made', lastName: 'Up', familyRole: 'adult', active: true, category: c });
    const item = status => ({ kind: 'need', title: 'Made up', body: 'Made up', phone: '', personId: 'x1', name: 'Made', status, endsAt: now + 20 * DAY, renews: 0, note: '', by: '', decidedAt: 0, doneAt: 0, reports: [], createdAt: 'x', updatedAt: 'x' });
    const turn = more => Object.assign({ serviceId: 'k1', positionId: 'kp', personId: 'x1', status: 'accepted', state: 'published', periodId: today.slice(0, 7), teamId: 'kt' }, more);
    const s = { 'settings/church': Object.assign({}, church, o.st), 'people/x1': person('Church Partner'), 'people/r1': Object.assign(person('Staff'), { appRole: 'pastor' }), 'services/k1': { date: today, time: '23:59', name: 'Evening', cancelled: true }, 'services/k2': { date: today, time: '23:59', name: 'Evening' }, 'rosterConfig/main': { draftsOn: true },
      'assignments/k1': turn(), 'assignments/k2': turn({ serviceId: 'k2' }), 'board/w1': item('waiting'), 'market/w2': item('live'), 'board/w3': item('live'), 'market/w4': item('waiting'), 'events/es1': { title: 'x', date: today, who: 'all', status: 'live' }, 'messages/m1': { kind: 'direct', fromId: 'x1', to: [by], body: 'Hello' }, 'messages/m2': { kind: 'direct', fromId: 'r1', to: [by], body: 'Hello' }, 'messages/m3': { kind: 'library', fromId: 'x1', to: ids, body: 'Hello' },
      ['roles/' + (o.pin ? PIN : 'who@example.com')]: Object.assign({ role: o.role || 'member', personId: 'q1' }, ids.length > 1 ? { also: ids.slice(1) } : {}, o.a) };
    Object.assign(s, { 'assignments/k3': (t => { delete t.serviceId; return t; })(turn()), 'assignments/k5': turn({ serviceId: 'k0' }), 'assignments/k6': turn({ status: 'declined' }), 'messages/m4': { kind: 'direct', fromId: 'g9', to: [by], body: 'Hello' },
      'careGroups/lg2': { type: 'life', name: 'T', leaderIds: ['q4'], memberIds: ids.concat('x1') }, 'careGroups/cg': { type: 'care', name: 'T', leaderIds: ['q4'], memberIds: ids.concat('x1') }, 'msgGroups/mg': { name: 'T', leaderIds: ['q4'], memberIds: ids.concat('x1') }, 'leaderBodies/lb': { name: 'T', memberIds: ids.concat('x1') }, 'careGroups/lg': { type: 'life', name: 'Tuesday', leaderIds: ['x1'], memberIds: ids.concat('x1') } });
    ids.forEach((q, i) => { if (o.cats[i] !== 'X') s['people/' + q] = Object.assign(person(CAT[o.cats[i]]), o.known ? { firstName: 'Magdalena', preferredName: 'Made' } : {}); }); if (o.more) Object.assign(s, o.more(by, ids)); return s; },
  run: db => db.doc('messages/n1').set(Object.assign({ kind: 'direct', fromId: by, fromName: 'Made Up', to: ['x1'], body: 'Hello', title: '', groupId: '', audience: '', deliveredBy: [by], readBy: [by] }, o.full ? FULL : {}, o.m)) }); };
const told = (t, more) => Object.assign({ kind: 'roster', roster: 'cancelled', turns: [t || 'k1'] }, more), SEC = { rosterExtra: ['q4'] }, ALL = { rosterExtra: ['q1', 'q2', 'q3', 'q4'] }, LIST = { roles: ['member'] }, MOST = { pin: 1, known: 1, full: 1, a: LIST };
add('S01', 'the secretary alone: cancelled', { cats: 'P', st: { rosterExtra: ['q1'] }, m: told() });
add('S02', 'the secretary, 2nd of a couple', { cats: 'PP', st: { rosterExtra: ['q2'] }, m: told() });
add('S03', 'the secretary, 3rd of three', { cats: 'PPP', st: { rosterExtra: ['q3'] }, m: told() });
add('S04', 'the secretary, 4th of four Church Partners', { cats: 'PPPP', st: SEC, m: told() });
add('S05', 'the secretary, 4th and the only Church Partner', { cats: 'AAAP', st: SEC, m: told() });
add('S06', 'S05, all four named in rosterExtra', { cats: 'AAAP', st: ALL, m: told() });
add('S07', 'S06, the first three with no record', { cats: 'XXXP', st: ALL, m: told() });
add('S08', 'S06, a number and PIN', { cats: 'AAAP', st: ALL, pin: 1, m: told() });
add('S09', 'S06, roles as a list', { cats: 'AAAP', st: ALL, a: LIST, m: told() });
add('S10', 'S06, goes by a known-as name', { cats: 'AAAP', st: ALL, known: 1, m: told() });
add('S11', 'S06, every box filled', { cats: 'AAAP', st: ALL, full: 1, m: told() });
add('S12', 'S06, back on instead of cancelled', { cats: 'AAAP', st: ALL, m: told('k2', { roster: 'back' }) });
add('S13', 'S06 with S08 to S11 at once', Object.assign({ cats: 'AAAP', st: ALL, m: told() }, MOST));
add('S14', 'S07 with S08 to S11 at once', Object.assign({ cats: 'XXXP', st: ALL, m: told() }, MOST));
add('S15', 'S13, the first sends', Object.assign({ cats: 'AAAP', by: 1, st: ALL, m: told() }, MOST));
add('S16', 'S05 with S08 to S11 at once (only the 4th named)', Object.assign({ cats: 'AAAP', st: SEC, m: told() }, MOST));
add('C01', 'a Roster coordinator, 4th of four: cancelled', { cats: 'AAAP', role: 'rosters', m: told() });
add('C02', 'C01, about somebody else\'s position', { cats: 'AAAP', role: 'rosters', m: told('k1', { to: ['r1'] }) });
add('C03', 'C01, the service is not cancelled', { cats: 'AAAP', role: 'rosters', m: told('k2') });
add('C04', 'C01, the position is gone', { cats: 'AAAP', role: 'rosters', m: told('k9') });
add('C05', 'C01, to two people', { cats: 'AAAP', role: 'rosters', m: told('k1', { to: ['x1', 'r1'] }) });
add('C06', 'a Pastor, 4th of four: cancelled', { cats: 'AAAP', role: 'pastor', m: told() });
add('C07', 'a Pastor with the rosters tick, 4th of four, the service is not cancelled', { cats: 'AAAP', role: 'pastor', a: { can: ['rosters'] }, m: told('k2') });
add('C08', 'C07, the position is gone', { cats: 'AAAP', role: 'pastor', a: { can: ['rosters'] }, m: told('k9') });
add('C09', 'an Administrator, 4th of four, the service is not cancelled', { cats: 'AAAP', role: 'admin', m: told('k2') });
add('C10', 'C07, the service is gone, roles as a list, known-as name, every box', { cats: 'AAAP', role: 'pastor', a: { roles: ['pastor'], can: ['rosters'] }, known: 1, full: 1, m: told('k2') });
const re = more => Object.assign({ replyTo: 'm1' }, more), NONE = { attendeeCan: [] };
add('R01', 'a reply, usual ticks, the 4th the only Church Partner sends', { cats: 'AAAP', m: re() });
add('R02', 'a reply, usual ticks, the 3rd the only Church Partner, the 4th sends', { cats: 'AAPA', m: re() });
add('R03', 'a reply, usual ticks, the 4th the only Church Partner, the 1st sends', { cats: 'AAAP', by: 1, m: re() });
add('R04', 'a reply, usual ticks, four Church Partners', { cats: 'PPPP', m: re() });
add('R05', 'R02, the first two with no record', { cats: 'XXPA', m: re() });
add('R06', 'R03, the 2nd and 3rd with no record', { cats: 'AXXP', by: 1, m: re() });
add('R07', 'R03, a number and PIN, roles as a list, known-as name, every box', Object.assign({ cats: 'AAAP', by: 1, m: re() }, MOST));
add('R08', 'R06, the same', Object.assign({ cats: 'AXXP', by: 1, m: re() }, MOST));
add('R09', 'R03, nothing ticked', { cats: 'AAAP', by: 1, st: NONE, m: re() });
add('R10', 'a reply to a minister, usual ticks, four attenders', { cats: 'AAAA', m: { replyTo: 'm2', to: ['r1'] } });
add('R11', 'a first message to a minister, nothing ticked, the 4th the only Church Partner, the 1st sends', { cats: 'AAAP', by: 1, st: NONE, m: { to: ['r1'] } });
add('R12', 'a reply to a message to the librarians, four attenders, nothing ticked', { cats: 'AAAA', st: NONE, m: { replyTo: 'm3' } });
add('R13', 'R01 with a number and PIN, roles as a list, known-as name, every box', Object.assign({ cats: 'AAAP', m: re() }, MOST));
add('R14', 'a reply, reply ticked, four attenders', { cats: 'AAAA', st: { attendeeCan: ['reply'] }, m: re() });
add('W01', 'the secretary (a keeper while none is chosen), 4th and the only Church Partner, about a waiting notice', { cats: 'AAAP', st: SEC, m: { about: 'board', aboutId: 'w1' } });
add('W02', 'an organiser, 4th and the only Church Partner, to everyone coming', { cats: 'AAAP', st: SEC, m: { kind: 'event', about: 'event', aboutId: 'es1' } });

// The reader's own shapes (the Architect's read)
const PT = { role: 'pastor', a: { roles: ['pastor'], can: ['rosters'] }, pin: 1, known: 1, full: 1 }, EV = (o, more) => Object.assign({}, o, more);
add('MC01', 'a Pastor with the rosters tick, 4th of four, a number and PIN, roles as a list, known-as name, every box: the position is gone', EV(PT, { cats: 'AAAP', m: told('k9') }));
add('MC02', 'MC01, the service is not cancelled', EV(PT, { cats: 'AAAP', m: told('k2') }));
add('MC03', 'MC01, the position names no service', EV(PT, { cats: 'AAAP', m: told('k3') }));
add('MC04', 'MC01, the service is gone', EV(PT, { cats: 'AAAP', m: told('k5') }));
add('MC05', 'MC01, true: the service is cancelled', EV(PT, { cats: 'AAAP', m: told() }));
add('MC06', 'MC01, the first sends', EV(PT, { cats: 'AAAP', by: 1, m: told('k9') }));
add('MC07', 'MC01, the first three with no record', EV(PT, { cats: 'XXXP', m: told('k9') }));
add('MC08', 'MC01, they said no to the position', EV(PT, { cats: 'AAAP', m: told('k6') }));
add('MC09', 'a Roster coordinator, as MC01', EV(PT, { cats: 'AAAP', role: 'rosters', a: { roles: ['rosters'] }, m: told('k9') }));
add('MC10', 'a member who is also Roster coordinator (roles as a list), as MC01', EV(PT, { cats: 'AAAP', role: 'member', a: { roles: ['member', 'rosters'] }, m: told('k9') }));
add('MC11', 'an Administrator, as MC01', EV(PT, { cats: 'AAAP', role: 'admin', a: { roles: ['admin'] }, m: told('k9') }));
add('MC12', 'MC01, back on about a cancelled service', EV(PT, { cats: 'AAAP', m: told('k1', { roster: 'back' }) }));
add('MC13', 'a Pastor without the rosters tick, 4th of four, a number and PIN, roles as a list, known-as name, every box: cancelled, true', EV(PT, { cats: 'AAAP', a: { roles: ['pastor'] }, m: told() }));
add('MC14', 'MC01 with three roles in the list', EV(PT, { cats: 'AAAP', a: { roles: ['member', 'kids', 'pastor'], can: ['settings', 'access', 'people', 'idnumbers', 'leave', 'privacy', 'import', 'words', 'rosters'] }, m: told('k9') }));
add('MS01', 'S13 with 40 names in rosterExtra, the secretary the last', Object.assign({ cats: 'AAAP', st: { rosterExtra: Array.from({ length: 36 }, (v, i) => 'z' + i).concat(['q1', 'q2', 'q3', 'q4']) }, m: told() }, MOST));
add('MS02', 'S13, back on', Object.assign({ cats: 'AAAP', st: ALL, m: told('k2', { roster: 'back' }) }, MOST));
add('MS03', 'S14, back on', Object.assign({ cats: 'XXXP', st: ALL, m: told('k2', { roster: 'back' }) }, MOST));
add('MR01', 'R07, to someone whose record is gone (their message is still there)', Object.assign({ cats: 'AAAP', by: 1, m: { replyTo: 'm4', to: ['g9'] } }, MOST));
add('MR02', 'R07, the 3rd with no record', Object.assign({ cats: 'AAXP', by: 1, m: re() }, MOST));
add('MR03', 'R07, nothing ticked', Object.assign({ cats: 'AAAP', by: 1, st: NONE, m: re() }, MOST));
add('MR04', 'a first message to a Midweek Group leader, nothing ticked, the 4th the only Church Partner, the 1st sends, every box', Object.assign({ cats: 'AAAP', by: 1, st: NONE, m: { groupId: 'lg' } }, MOST));
add('MR05', 'R07, the 2nd sends', Object.assign({ cats: 'AAAP', by: 2, m: re() }, MOST));
add('MW01', 'W01 with a number and PIN, roles as a list, known-as name, every box', Object.assign({ cats: 'AAAP', st: SEC, m: { about: 'board', aboutId: 'w1' } }, MOST));
add('MW02', 'W02, the same', Object.assign({ cats: 'AAAP', st: SEC, m: { kind: 'event', about: 'event', aboutId: 'es1' } }, MOST));

const W = more => Object.assign({ cats: 'AAAP', st: SEC, m: { about: 'board', aboutId: 'w1' } }, more);
add('LW1', 'W01, a number and PIN', W({ pin: 1 })); add('LW2', 'W01, a known-as name', W({ known: 1 })); add('LW3', 'W01, a number and PIN, and a known-as name', W({ pin: 1, known: 1 }));
add('LW4', 'W01, roles as a list', W({ a: LIST })); add('LW5', 'W01, every box', W({ full: 1 })); add('LW6', 'W01, a number and PIN, roles as a list', W({ pin: 1, a: LIST })); add('LW7', 'W01, a number and PIN, every box', W({ pin: 1, full: 1 })); add('LW8', 'W01, known-as name, every box', W({ known: 1, full: 1 }));
const live = o => Object.assign({ cats: 'AAAP', by: 1, m: { about: 'market', aboutId: 'w2' } }, o);
add('LN1', 'the first of four, the 4th the only Church Partner, about a live listing', live({})); add('LN2', 'LN1 with everything', live(MOST)); add('LN3', 'the 4th, about a live listing, everything', live(Object.assign({ by: 4 }, MOST)));
add('LK1', 'a keeper the church chose, 4th of four, about a waiting notice, everything', Object.assign({ cats: 'AAAP', st: { keepers: { board: ['q4'] } }, m: { about: 'board', aboutId: 'w1' } }, MOST));
add('LK2', 'an Administrator, 4th of four, about a waiting notice, everything', Object.assign({ cats: 'AAAP', role: 'admin', m: { about: 'board', aboutId: 'w1' } }, { pin: 1, known: 1, full: 1 }));
add('LK3', 'W01, the notice live, the secretary the 4th', W({ m: { about: 'board', aboutId: 'w3' } })); add('LK4', 'W01, the listing waiting', W({ m: { about: 'market', aboutId: 'w4' } })); add('LK5', 'LK4, a number and PIN', W({ pin: 1, m: { about: 'market', aboutId: 'w4' } }));
add('LK6', 'W01, a number and PIN, all four in rosterExtra', W({ pin: 1, st: ALL })); add('LK7', 'W01, the first three with no record, a number and PIN', W({ cats: 'XXXP', pin: 1 })); add('LK8', 'W01 three on the sign-in, everything', W(Object.assign({ cats: 'AAP', st: { rosterExtra: ['q3'] } }, MOST)));
add('LS1', 'a leader of a Midweek Group, 4th of four: the links of this week', { cats: 'AAAP', m: { kind: 'life', about: 'study', aboutId: 'st1', groupId: 'lg2' } });
add('LS2', 'LS1 with everything', Object.assign({ cats: 'AAAP', m: { kind: 'life', about: 'study', aboutId: 'st1', groupId: 'lg2' } }, MOST));
add('LC1', 'a carer, 4th of four, to their Care Group, everything', Object.assign({ cats: 'AAAP', m: { kind: 'care', groupId: 'cg' } }, MOST));
add('LG1', 'a leader of a message group, 4th of four, everything', Object.assign({ cats: 'AAAP', m: { kind: 'group', groupId: 'mg' } }, MOST));
add('LL1', 'someone on the Council, 4th of four, to it, everything', Object.assign({ cats: 'AAAP', m: { kind: 'leaders', groupId: 'lb' } }, MOST));
// The reader's shapes for a department leader's message (the Architect's read of leader-message)
const yr = new Date().getUTCFullYear(), pp = (c, more) => Object.assign({ firstName: 'Made', lastName: 'Up', familyRole: 'adult', active: true, category: c }, more);
const lt = pid => ({ serviceId: 'k1', positionId: 'kp', personId: pid, status: 'accepted', state: 'published', periodId: today.slice(0, 7), teamId: 'kt' });
const LEAD = by => ({ 'people/k1': pp('Attender'), 'details/k1': { birthDate: (yr - 12) + today.slice(4) }, 'people/a1': pp('Church Partner'), 'details/a1': { birthDate: '1980-05-05' }, 'people/c1': pp('Child', { familyRole: 'child' }),
  'teams/kt': { name: 'Music', rosteredBy: 'office', leaderIds: ['m1', 'm2', 'm3', by] }, 'assignments/lk': lt('k1'), 'assignments/la': lt('a1'), 'assignments/lc': lt('c1'),
  'messages/lm0': { kind: 'direct', replyTo: 'lm00', fromId: 'k1', fromName: 'Made Up', to: [by, 'r1'], body: 'Yes', title: '', groupId: '', audience: '', deliveredBy: ['k1'], readBy: ['k1'] },
  'messages/lm1': { kind: 'direct', about: 'turn', aboutId: 'lk', groupId: 'rector', fromId: 'x1', fromName: 'Made Up', to: [by, 'r1'], body: 'Hello', title: '', audience: 'Made Up', deliveredBy: ['x1'], readBy: ['x1'] } });
const NOBODY = { childMinisterIds: [], secretaryIds: [] }, ledm = (to, t, label, more) => Object.assign({ about: 'turn', aboutId: t, groupId: label, to }, more);
const LD = (id, what, o) => add(id, what, Object.assign({ cats: 'AAAP', more: LEAD }, o));
LD('LD1', 'a leader, 4th of four and 4th leader, to someone under 18 by birth date and the Senior Pastor', { st: NOBODY, m: ledm(['k1', 'r1'], 'lk', 'rector') });
LD('LD2', 'LD1, a number and PIN and a known-as name (the tool\'s LM without its queue note)', { st: NOBODY, pin: 1, known: 1, m: ledm(['k1', 'r1'], 'lk', 'rector') });
LD('LD3', 'LD1 with everything', Object.assign({ st: NOBODY, m: ledm(['k1', 'r1'], 'lk', 'rector') }, MOST));
LD('LD4', 'LD3, the first sends', Object.assign({ st: NOBODY, by: 1, m: ledm(['k1', 'r1'], 'lk', 'rector') }, MOST));
LD('LD5', 'LD3, four attenders', Object.assign({ cats: 'AAAA', st: NOBODY, m: ledm(['k1', 'r1'], 'lk', 'rector') }, MOST));
LD('LD6', 'LD3, the first three with no record', Object.assign({ cats: 'XXXP', st: NOBODY, m: ledm(['k1', 'r1'], 'lk', 'rector') }, MOST));
LD('LD7', 'LD3, four children\'s ministers of whom three are on the sign-in', Object.assign({ st: { childMinisterIds: ['q1', 'q2', 'q3', 'c9'] }, m: ledm(['k1', 'c9'], 'lk', 'children') }, MOST));
LD('LD8', 'LD3, no children\'s minister, three secretaries of whom two are on the sign-in', Object.assign({ st: { childMinisterIds: [], secretaryIds: ['q1', 'q2', 's1'] }, m: ledm(['k1', 's1'], 'lk', 'secretary') }, MOST));
LD('LD9', 'LD3, to an adult who has a birth date, alone', Object.assign({ st: NOBODY, m: ledm(['a1'], 'la', '') }, MOST));
LD('LD10', 'LD3, to someone marked as a child (no details) and the Senior Pastor', Object.assign({ st: NOBODY, m: ledm(['c1', 'r1'], 'lc', 'rector') }, MOST));
LD('LD11', 'LD3, sent by a Pastor who leads', Object.assign({ st: Object.assign({ seniorPastorId: 'r1' }, NOBODY), m: ledm(['k1', 'r1'], 'lk', 'rector') }, MOST, { role: 'pastor', a: { roles: ['pastor'], can: ['rosters'] } }));
LD('LD12', 'LD3, carrying a replyTo as well', Object.assign({ st: NOBODY, m: ledm(['k1', 'r1'], 'lk', 'rector', { replyTo: 'lm0' }) }, MOST));
LD('LD13', 'LD3, all four on the sign-in named as children\'s ministers and as secretaries', Object.assign({ st: { childMinisterIds: ['q1', 'q2', 'q3', 'q4'], secretaryIds: ['q1', 'q2', 'q3', 'q4'] }, m: ledm(['k1', 'r1'], 'lk', 'rector') }, MOST));
LD('LD14', 'LD13, the young person named in both lists too', Object.assign({ st: { childMinisterIds: ['q1', 'q2', 'q3', 'q4', 'k1'], secretaryIds: ['q4', 'q3', 'q2', 'q1', 'k1'] }, m: ledm(['k1', 'r1'], 'lk', 'rector') }, MOST));
LD('LR1', 'the leader\'s answer to everyone in a shared conversation, everything', Object.assign({ st: NOBODY, m: { replyTo: 'lm0', to: ['k1', 'r1'] } }, MOST));
LD('LR2', 'LR1, the first sends', Object.assign({ st: NOBODY, by: 1, m: { replyTo: 'lm0', to: ['k1', 'r1'] } }, MOST));
LD('LR3', 'the young person, 4th of four attenders, nothing ticked, answers the leader and the Senior Pastor, everything', Object.assign({ cats: 'AAAA', st: { attendeeCan: [] }, m: { replyTo: 'lm1', to: ['x1', 'r1'] } }, MOST));
LD('LR4', 'LR3, the first three with no record', Object.assign({ cats: 'XXXA', st: { attendeeCan: [] }, m: { replyTo: 'lm1', to: ['x1', 'r1'] } }, MOST));
const jobs = []; PATHS.filter(p => only.test(p.id)).forEach(p => labels.forEach(l => jobs.push({ p, l }))); const mine = jobs.filter((j, i) => i % of === shard);
const cal = await fits(RULES[labels[0]].replace('    match /audit/{id} {', '    match /stepPad/{id} { allow write: if true; }\n    match /audit/{id} {'),
  { anchor: ['match /stepPad/{id}', '{ allow write'], seed: () => ({}), run: db => db.doc('stepPad/x').set({ a: 1 }) });
const per = 1000 / (cal + 1), top = cal + 1;
console.log('RS calibration ' + cal + ' terms, ' + per.toFixed(2) + ' steps each; shard ' + shard + ' of ' + of + ': ' + mine.length + ' of ' + jobs.length);
const got = await all(mine.map(j => async () => { const q = Object.assign({}, j.p); let n = await fits(RULES[j.l], q, top); if (n >= 0) { let k = 0; while (k < 12 && await tryOnce(RULES[j.l], q, n + (k + 1) / 100)) k++; q.k = k; } return { n, k: q.k, why: q.why }; }));
mine.forEach((j, i) => { const g = got[i]; console.log('RS\t' + j.p.id + '\t' + j.l + '\t' + (g.n < 0 ? (/maximum of 1000/.test(g.why) ? 'OUT' : /Service call/.test(g.why) ? 'LOOKUPS' : 'NO') : g.n + ' terms + ' + g.k + ' marks, ' + Math.round(1000 - g.n * per)) + '\t' + j.p.what); });
console.log('RS done');
await new Promise(go => process.stdout.write('', () => setTimeout(go, 3000))); process.exit(0);
