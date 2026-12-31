/* The draft-roster and team-leader checks (tests/rules-rostering.mjs) against tests/fake-firebase.js, the copy of firestore.rules the
 * browser test uses. tests/rules.test.mjs runs the same checks against the real rules. Run: node tests/rules-rostering.test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const window = {}, ctx = vm.createContext({ window, console, setTimeout, Promise });
vm.runInContext(fs.readFileSync(path.join(__dirname, 'fake-firebase.js'), 'utf8'), ctx);
const F = window.__fake, db = window.firebase.firestore();
// Every call is made as the person whose database it is
const wrap = (email, o) => new Proxy(o, { get: (x, k) => typeof x[k] !== 'function' ? x[k] : (...a) => {
  F.setUser({ email, emailVerified: true, uid: 'uid-' + email });
  const r = x[k](...a.map(v => (v && v.__raw) || v));
  return r && typeof r === 'object' && typeof r.then !== 'function' ? wrap(email, r) : r;
}, has: (x, k) => k === '__raw' || k in x });
const user = email => ({ doc: p => wrap(email, db.doc(p)), collection: c => wrap(email, db.collection(c)), batch: () => wrap(email, db.batch()) });
let fails = 0, here = 0;
const settled = p => Promise.resolve(p).then(() => true, e => { if (e.code !== 'permission-denied') throw e; return false; });
const where = () => ((new Error().stack.split('\n').find(l => /rules-(rostering|teams-read|conflicts-read|employed|employed-read|serving-read|opens-read|together-read|push|margin|four|report|messages-shared|leader-message)\.mjs/.test(l)) || '').match(/mjs:(\d+)/) || [])[1];
const expect = want => p => { const at = where(); return settled(p).then(got => { here++; if (got !== want) { fails++; console.log('    ✗ line ' + at + ': ' + (want ? 'refused, but should be allowed' : 'allowed, but should be refused')); } }); };
(async () => {
  const people = { admin: ['linda@example.com', 'p01'], pastor: ['thandi@example.com', 'p02'], kids: ['grace@example.com', 'p04'], rosters: ['sipho@example.com', 'p05'] }, as = {};
  for (const r of Object.keys(people)) { const [email, pid] = people[r]; F.seed({ ['roles/' + email]: { role: r, personId: pid }, ['people/' + pid]: { firstName: 'A', lastName: pid, category: 'Staff' } }); as[r] = user(email); }
  const t = async (name, fn) => { const was = fails; here = 0; await fn(); console.log((fails > was ? '  ✗ ' : '  ✓ ') + name + ' (' + here + ')'); };
  const x = { t, can: expect(true), cannot: expect(false), user, seed: async d => F.seed(d), time: ms => window.firebase.firestore.Timestamp.fromMillis(ms), at: () => window.firebase.firestore.FieldValue.serverTimestamp(), del: () => window.firebase.firestore.FieldValue.delete(), FieldPath: window.firebase.firestore.FieldPath, docId: window.firebase.firestore.FieldPath.documentId(), as };
  await (await import('./rules-rostering.mjs')).default(x);
  await (await import('./rules-teams-read.mjs')).default(x);   // the Architect's own requests about teams (the read of step T2)
  await (await import('./rules-conflicts-read.mjs')).default(x);   // the Architect's own requests about roster conflicts (the read of step T8a)
  await (await import('./rules-employed.mjs')).default(x);   // the employed mark on a person's card (T8a-2, F1)
  await (await import('./rules-employed-read.mjs')).default(x);   // the Architect's own requests about the employed mark (the second read, T8b-2)
  await (await import('./rules-serving-read.mjs')).default(x);   // the Architect's own requests about serving less at once (the read of step B1b)
  await (await import('./rules-opens-read.mjs')).default(x);   // the Architect's own requests about a month opened early and the roster opening itself (the read of step B1c)
  await (await import('./rules-together-read.mjs')).default(x);   // the Architect's own requests about Keep apart, a private request and leaving a serving group (the read of step S2)
  await (await import('./rules-push.mjs')).default(x);   // phone notifications (step push-data-opus): pushTo, pushQueue, and the note about them
  await (await import('./rules-margin.mjs')).default(x);   // event sign-ups and the church's settings, every kind of person (step rule-steps-margin)
  await (await import('./rules-four.mjs')).default(x);   // a sign-in shared by four people (step signin-four-lookups)
  await (await import('./rules-report.mjs')).default(x);   // reporting a listing or a notice from a shared sign-in (step report-steps)
  await (await import('./rules-messages-shared.mjs')).default(x);   // a reply and the secretary's "cancelled" from a shared sign-in (step messages-shared-steps)
  await (await import('./rules-leader-message.mjs')).default(x);   // a department leader's message, who else gets it, and the answers (step leader-message)
  console.log(fails ? `\n${fails} FAILED` : '\nAll draft-roster and team-leader checks passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
