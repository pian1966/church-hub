/* TRIAL ONLY (the Architect's read). NEVER FOR MAIN.   node tests/trial/queue.mjs main,head
 * The app never saves a message alone: its queue note (pushQueue) goes in the same write. Here the dear replies and the secretary's note are sent that
 * way, as one batch, on each copy of the rules. Made-up people only. */
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import firebase from 'firebase/compat/app';
import 'firebase/compat/firestore';
firebase.setLogLevel('silent');
const PIN = '0820000000-1@pin.church-hub.invalid', today = new Date().toISOString().slice(0, 10), CAT = { P: 'Church Partner', A: 'Attender' };
const FULL = { title: 'x'.repeat(120), audience: 'x'.repeat(120), body: 'x'.repeat(4000), showFrom: 0, some: false, createdAt: 'x', updatedAt: 'x' };
const CASES = [
  ['Q1 a reply, usual ticks, the 4th the only Church Partner, the 1st sends', { cats: 'AAAP', by: 1, m: { replyTo: 'm1' } }],
  ['Q2 Q1 with a number and PIN, roles as a list, known-as name, every box', { cats: 'AAAP', by: 1, most: 1, m: { replyTo: 'm1' } }],
  ['Q3 Q2, the 2nd and 3rd with no record', { cats: 'AXXP', by: 1, most: 1, m: { replyTo: 'm1' } }],
  ['Q4 a reply, the 3rd the only Church Partner, the 4th sends', { cats: 'AAPA', by: 4, m: { replyTo: 'm1' } }],
  ['Q5 a reply, four Church Partners, the 4th sends', { cats: 'PPPP', by: 4, m: { replyTo: 'm1' } }],
  ['Q6 a reply to someone whose record is gone, as Q2', { cats: 'AAAP', by: 1, most: 1, m: { replyTo: 'm4', to: ['g9'] } }],
  ['Q7 the secretary, 4th and only Church Partner, all four named, every box: cancelled', { cats: 'AAAP', by: 4, most: 1, st: { rosterExtra: ['q1', 'q2', 'q3', 'q4'] }, m: { kind: 'roster', roster: 'cancelled', turns: ['k1'] } }],
  ['Q8 the secretary alone: cancelled', { cats: 'P', by: 1, st: { rosterExtra: ['q1'] }, m: { kind: 'roster', roster: 'cancelled', turns: ['k1'] } }],
  ['Q9 a Roster coordinator, 4th of four: cancelled', { cats: 'AAAP', by: 4, role: 'rosters', m: { kind: 'roster', roster: 'cancelled', turns: ['k1'] } }],
  ['Q10 a Pastor with the rosters tick, 4th of four, the position is gone, every box', { cats: 'AAAP', by: 4, most: 1, role: 'pastor', a: { roles: ['pastor'], can: ['rosters'] }, m: { kind: 'roster', roster: 'cancelled', turns: ['k9'] } }],
];
let n = 0;
for (const label of process.argv[2].split(',')) {
  const rules = readFileSync(new URL('./' + label + '.rules', import.meta.url), 'utf8');
  for (const [what, o] of CASES) {
    const env = await initializeTestEnvironment({ projectId: 'demo-q-' + process.pid + '-' + (++n), firestore: { rules } });
    const ids = [...o.cats].map((c, i) => 'q' + (i + 1)), by = 'q' + o.by, email = o.most ? PIN : 'who@example.com';
    const person = c => Object.assign({ firstName: 'Made', lastName: 'Up', familyRole: 'adult', active: true, category: c }, o.most ? { firstName: 'Magdalena', preferredName: 'Made' } : {});
    const turn = { serviceId: 'k1', positionId: 'kp', personId: 'x1', status: 'accepted', state: 'published', periodId: today.slice(0, 7), teamId: 'kt' };
    const s = { 'settings/church': Object.assign({ churchName: 'Test church', seniorPastorId: 'r1', secretaryIds: ['s1'], attendeeCan: ['names', 'write'] }, o.st), 'people/x1': { firstName: 'Made', lastName: 'Up', familyRole: 'adult', active: true, category: 'Church Partner' },
      'services/k1': { date: today, time: '23:59', name: 'Evening', cancelled: true }, 'rosterConfig/main': { draftsOn: true }, 'assignments/k1': turn, 'messages/m1': { kind: 'direct', fromId: 'x1', to: ids, body: 'Hello' }, 'messages/m4': { kind: 'direct', fromId: 'g9', to: ids, body: 'Hello' },
      ['roles/' + email]: Object.assign({ role: o.role || 'member', personId: 'q1' }, ids.length > 1 ? { also: ids.slice(1) } : {}, o.most ? { roles: ['member'] } : {}, o.a) };
    ids.forEach((q, i) => { if (o.cats[i] !== 'X') s['people/' + q] = person(CAT[o.cats[i]]); });
    await env.withSecurityRulesDisabled(async c => { const f = c.firestore(); for (const [p, d] of Object.entries(s)) await f.doc(p).set(d); });
    const db = env.authenticatedContext('uid-w', { email, email_verified: !o.most }).firestore();
    const m = Object.assign({ kind: 'direct', fromId: by, fromName: 'Made Up', to: ['x1'], body: 'Hello', title: '', groupId: '', audience: '', deliveredBy: [by], readBy: [by] }, o.most ? FULL : {}, o.m);
    const b = db.batch(); b.set(db.doc('messages/n1'), m); b.set(db.doc('pushQueue/n1'), { to: m.to, due: 0, at: firebase.firestore.FieldValue.serverTimestamp() });
    let got = 'ALLOWED'; try { await b.commit(); } catch (e) { const t = String(e.message).replace(/\s+/g, ' '); got = 'REFUSED (' + (/maximum of 1000/.test(t) ? 'steps' : '') + (/Service call error/.test(t) ? ' look-ups' : '') + (/Null value/.test(t) ? ' null' : '') + ') ' + t.slice(0, 160); }
    console.log('QB\t' + label + '\t' + what + '\t' + got);
    await env.cleanup();
  }
}
console.log('QB done');
await new Promise(go => process.stdout.write('', () => setTimeout(go, 3000))); process.exit(0);
