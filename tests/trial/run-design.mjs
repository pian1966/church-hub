/* TRIAL ONLY. NEVER FOR MAIN. The design's 132 requests (trial-leader.mjs, unchanged) on tests/trial/<label>.rules. They print; they never fail. */
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import firebase from 'firebase/compat/app';
import 'firebase/compat/firestore';
firebase.setLogLevel('silent');
const label = process.argv[2];
const e = await initializeTestEnvironment({ projectId: 'demo-design-' + label, firestore: { rules: readFileSync(new URL('./' + label + '.rules', import.meta.url), 'utf8') } });
const x = { user: email => e.authenticatedContext('uid-' + email, { email, email_verified: true }).firestore(),
  seed: docs => e.withSecurityRulesDisabled(async ctx => { for (const p of Object.keys(docs)) { const ref = ctx.firestore().doc(p); await (docs[p] === null ? ref.delete() : ref.set(docs[p])); } }),
  now: () => firebase.firestore.FieldValue.serverTimestamp() };
try { await (await import('./trial-leader.mjs')).default(x, 'TRIAL'); console.log('DESIGN done'); } catch (err) { console.log('DESIGN stopped: ' + (err && err.stack || err)); }
await e.cleanup();
await new Promise(go => process.stdout.write('', () => setTimeout(go, 3000))); process.exit(0);
