/* TRIAL ONLY. NEVER FOR MAIN. What Firestore's emulator does with a record that is not there, with an error beside a true answer, and with look-ups. */
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import firebase from 'firebase/compat/app';
import 'firebase/compat/firestore';
firebase.setLogLevel('silent');
const T = {
  'get(missing) == null': 'get(R("no")) == null', 'get(missing) != null': 'get(R("no")) != null', 'get(there) != null': 'get(R("a")) != null',
  'let p = get(missing); p != null && ...': 'one("no")', 'let p = get(there); p != null && ...': 'one("a")', '!one(missing)': '!one("no")',
  'get(missing).data.get(...) alone (an error)': 'bad("no")', 'error || true': 'bad("no") || true', 'true || error': 'true || bad("no")', '!(error)': '!bad("no")',
  '!(!error && !true) = negated and': '!(!bad("no") && !bad("a"))', '!(!true && !error)': '!(!bad("a") && !bad("no"))', 'error && false, negated': '!(bad("no") && false)', 'false || error || true': 'false || bad("no") || true',
  '(error ? true : true)': '(bad("no") ? true : true)', '(true ? error || true : false)': '(true ? bad("no") || true : false)'
};
// how many look-ups fit: n people looked up one way
const ids = n => Array.from({ length: n }, (_, i) => 'p' + i);
for (const n of [5, 6, 9, 10, 11]) { T['exists and get of ' + n + ' records'] = ids(n).map(i => 'two("' + i + '")').join(' || ') + ' || true'; T['one get of ' + n + ' records'] = ids(n).map(i => 'one("' + i + '")').join(' || ') + ' || true';
  T['one get of ' + n + ' records, none there'] = ids(n).map(i => 'one("no' + i + '")').join(' || ') + ' || true'; T['one get twice of ' + n + ' records'] = ids(n).map(i => '(one("' + i + '") || one("' + i + '"))').join(' || ') + ' || true'; }
const names = Object.keys(T);
const rules = `rules_version = '2';
service cloud.firestore { match /databases/{database}/documents {
  function R(id) { return /databases/$(database)/documents/people/$(id); }
  function one(id) { let p = get(R(id)); return p != null && p.data.get('c', '') == 'P'; }
  function two(id) { return exists(R(id)) && get(R(id)).data.get('c', '') == 'P'; }
  function bad(id) { return get(R(id)).data.get('c', '') == 'P'; }
${names.map((k, i) => '  match /t' + i + '/{x} { allow read: if ' + T[k].replace(/R\("/g, "R('").replace(/"/g, "'") + '; }').join('\n')}
} }`.replace(/\("([a-z0-9]+)"\)/g, "('$1')");
const env = await initializeTestEnvironment({ projectId: 'demo-prim', firestore: { rules } });
await env.withSecurityRulesDisabled(async c => { const f = c.firestore(); await f.doc('people/a').set({ c: 'P' }); for (const i of ids(12)) await f.doc('people/' + i).set({ c: 'A' }); });
const d = env.unauthenticatedContext().firestore();
for (let i = 0; i < names.length; i++) { let r; try { await d.doc('t' + i + '/x').get(); r = 'yes'; } catch (e) { r = 'no   ' + String(e.message).replace(/\s+/g, ' ').replace(/[{}]/g, '#').slice(0, 260); } console.log('PR ' + names[i].padEnd(46) + ' ' + r); }
await env.cleanup(); process.exit(0);
