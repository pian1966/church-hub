/*
 * Rules room step 2b (D3), the three proofs asked for before building (claude/rules-room-2-d3-opus-prompt.md "Prove first").
 * A temporary test: it loads a few lines of rules of its own on the emulator (project d3-proofs) and prints PROOF n: yes / no.
 * Run from tests/rules.test.mjs on GitHub. Made-up records only. Removed once the proofs are written into the status.
 */
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import firebase from 'firebase/compat/app';
import 'firebase/compat/firestore';

const RULES = `rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /e/{id} { allow read, write: if true; }
    // 1: the record may be written only when the entry is saved, stamped now, in the same write
    match /r/{id} { allow write: if getAfter(/databases/$(database)/documents/e/$(id)).data._at == request.time; }
    // 2: the entry's own rule compares the whole record with six values taken from the entry
    match /m2/{id} {
      allow write: if getAfter(/databases/$(database)/documents/m/$(id)).data == {'name': request.resource.data.get('card', {}).get('name', ''), 'level': request.resource.data.level,
        'where': request.resource.data.where, 'place': request.resource.data.get('place', ''), 'since': request.resource.data.since, 'last': request.resource.data.get('last', '')};
    }
    match /m/{id} { allow write: if true; }
    // 3: existsAfter is false for a record deleted in the same write
    match /x/{id} { allow read, write: if true; }
    match /y/{id} { allow write: if !existsAfter(/databases/$(database)/documents/x/$(id)); }
  }
}`;

export default async function proofs() {
  const env = await initializeTestEnvironment({ projectId: 'd3-proofs', firestore: { rules: RULES } });
  const db = env.authenticatedContext('uid-p', { email: 'p@example.com', email_verified: true }).firestore();
  const now = () => firebase.firestore.FieldValue.serverTimestamp();
  const ok = p => p.then(() => true, () => false);
  const batch = ops => { const b = db.batch(); ops.forEach(([k, p, d]) => k === 'set' ? b.set(db.doc(p), d) : k === 'update' ? b.update(db.doc(p), d) : b.delete(db.doc(p))); return b.commit(); };
  await env.withSecurityRulesDisabled(async c => { const f = c.firestore();
    await f.doc('e/old').set({ _at: firebase.firestore.Timestamp.fromMillis(Date.now() - 60000) }); await f.doc('x/1').set({ a: 1 }); await f.doc('x/2').set({ a: 1 }); });
  const six = { name: 'Ida Ill', level: 2, where: 'home', place: '', since: '2026-12-01', last: '' };
  const entry = { card: { name: 'Ida Ill' }, level: 2, where: 'home', since: '2026-12-01', open: true };
  const r = {
    '1a entry stamped now, record in the same write: allowed': await ok(batch([['set', 'e/1', { a: 1, _at: now() }], ['set', 'r/1', { b: 1 }]])),
    '1b entry updated with _at now, record in the same write: allowed': await ok(batch([['update', 'e/1', { a: 2, _at: now() }], ['set', 'r/1', { b: 2 }]])),
    '1c record alone, entry stamped earlier: refused': !(await ok(batch([['set', 'r/old', { b: 1 }]]))),
    '1d entry written without _at, record beside it: refused': !(await ok(batch([['set', 'e/2', { a: 1 }], ['set', 'r/2', { b: 1 }]]))),
    '2a record equal to the six values (keys in another order, level a number): allowed': await ok(batch([['set', 'm2/1', entry],
      ['set', 'm/1', { last: '', since: '2026-12-01', place: '', where: 'home', level: 2, name: 'Ida Ill' }]])),
    '2b a seventh field: refused': !(await ok(batch([['set', 'm2/2', entry], ['set', 'm/2', Object.assign({ ward: '3' }, six)]]))),
    '2c a field missing: refused': !(await ok(batch([['set', 'm2/3', entry], ['set', 'm/3', { name: 'Ida Ill', level: 2, where: 'home', place: '', since: '2026-12-01' }]]))),
    '2d a different level: refused': !(await ok(batch([['set', 'm2/4', entry], ['set', 'm/4', Object.assign({}, six, { level: 1 })]]))),
    '2e level as text "2": refused': !(await ok(batch([['set', 'm2/5', entry], ['set', 'm/5', Object.assign({}, six, { level: '2' })]]))),
    '3a x deleted in the same write: existsAfter false, allowed': await ok(batch([['delete', 'x/1'], ['set', 'y/1', { a: 1 }]])),
    '3b x kept: existsAfter true, refused': !(await ok(batch([['set', 'y/2', { a: 1 }]])))
  };
  await env.cleanup();
  let all = true;
  for (const k of Object.keys(r)) { console.log('  PROOF ' + k + ': ' + (r[k] ? 'yes' : 'NO')); if (!r[k]) all = false; }
  console.log(all ? '  PROOFS: all three hold' : '  PROOFS: one does not hold (see NO above)');
}
