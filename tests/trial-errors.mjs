/* TRIAL (NOT FOR MERGING): does an alternative that stops with an error spoil the ones after it? A tiny set of rules of its own. */
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
const none = "get(/databases/$(database)/documents/none/x).data.a == 1";
const RULES = `rules_version = '2';
service cloud.firestore { match /databases/{database}/documents {
  function boom() { return ${none}; }
  match /e1/{id} { allow write: if ${none} || true; }
  match /e2/{id} { allow write: if true || ${none}; }
  match /e3/{id} { allow write: if boom() || request.resource.data.b == 2; }
  match /e4/{id} { allow write: if ${none}; allow write: if true; }
  match /e5/{id} { allow write: if (${none} || false) || true; }
  match /e6/{id} { allow write: if (request.resource.data.b == 2 ? boom() : false) || true; }
  match /e7/{id} { allow write: if [][0] == 1 || true; }
  match /e8/{id} { allow write: if request.resource.data.nothere == 1 || true; }
  match /e9/{id} { allow write: if !(${none}) || true; }
  match /e10/{id} { allow write: if (false && ${none}) || true; }
  match /e11/{id} { allow write: if (${none} && false) || true; }
} }`;
export default async function () {
  const env = await initializeTestEnvironment({ projectId: 'trial-errors', firestore: { rules: RULES } });
  const db = env.authenticatedContext('uid-x', { email: 'x@example.com', email_verified: true }).firestore();
  const WHAT = { e1: 'a missing record || true', e2: 'true || a missing record', e3: 'a function that stops || a true test', e4: 'two allow lines: the first stops, the second is true',
    e5: '(a missing record || false) || true', e6: '(a choice that stops) || true', e7: 'an empty list\'s first item || true', e8: 'a field that is not there || true', e9: '!(a missing record) || true',
    e10: '(false && a missing record) || true', e11: '(a missing record && false) || true' };
  for (const k of Object.keys(WHAT)) {
    let r; try { await db.doc(k + '/x').set({ b: 2 }); r = 'ALLOWED'; } catch (e) { r = 'REFUSED'; }
    console.log('    ERRORS ' + k.padEnd(4) + r + '  ' + WHAT[k]);
  }
  await env.cleanup();
}
