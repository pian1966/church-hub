/* The members-see-more checks (the Community board tick for attendees, "The whole church" in the Archives; tests/rules-members.mjs) against tests/fake-firebase.js, the copy of firestore.rules the
 * browser test uses. tests/rules.test.mjs runs the same checks against the real rules. Run: node tests/rules-members.test.js */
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
const where = () => ((new Error().stack.split('\n').find(l => /rules-members\.mjs/.test(l)) || '').match(/mjs:(\d+)/) || [])[1];
const expect = want => p => { const at = where(); return settled(p).then(got => { here++; if (got !== want) { fails++; console.log('    ✗ line ' + at + ': ' + (want ? 'refused, but should be allowed' : 'allowed, but should be refused')); } }); };
(async () => {
  const people = { admin: ['linda@example.com', 'p01'], pastor: ['thandi@example.com', 'p02'], kids: ['grace@example.com', 'p04'], rosters: ['sipho@example.com', 'p05'] }, as = {};
  for (const r of Object.keys(people)) { const [email, pid] = people[r]; F.seed({ ['roles/' + email]: { role: r, personId: pid }, ['people/' + pid]: { firstName: 'A', lastName: pid, category: 'Staff' } }); as[r] = user(email); }
  const t = async (name, fn) => { const was = fails; here = 0; await fn(); console.log((fails > was ? '  ✗ ' : '  ✓ ') + name + ' (' + here + ')'); };
  await (await import('./rules-members.mjs')).default({ t, can: expect(true), cannot: expect(false), user, seed: async d => F.seed(d), at: () => window.firebase.firestore.FieldValue.serverTimestamp(), as });
  console.log(fails ? `\n${fails} FAILED` : '\nAll members-see-more checks passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
