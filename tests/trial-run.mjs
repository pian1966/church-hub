/* TRIAL (NOT FOR MERGING): runs the Architect's trials for a leader's message in a process of its own. They print; they never fail. */
import { readFileSync, existsSync } from 'node:fs';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import firebase from 'firebase/compat/app';
import 'firebase/compat/firestore';
const file = f => readFileSync(new URL(f, import.meta.url), 'utf8');
const mk = e => ({ user: email => e.authenticatedContext('uid-' + email, { email, email_verified: true }).firestore(),
  seed: docs => e.withSecurityRulesDisabled(async ctx => { for (const p of Object.keys(docs)) { const ref = ctx.firestore().doc(p); await (docs[p] === null ? ref.delete() : ref.set(docs[p])); } }),
  now: () => firebase.firestore.FieldValue.serverTimestamp() });
const part = async (name, fn) => { try { await fn(); } catch (e) { console.log('TRIAL ' + name + ' stopped: ' + (e && e.stack || e)); } };
const trial = (await import('./trial-leader.mjs')).default;
const sets = [['TRIAL', '../firestore.rules'], ['MAIN', './trial-main.rules'], ['B', './trial-b.rules'], ['C', './trial-c.rules']].filter(s => existsSync(new URL(s[1], import.meta.url)));
for (const [tag, f] of sets) await part(tag, async () => {
  const env = await initializeTestEnvironment({ projectId: 'trial-' + tag.toLowerCase(), firestore: { rules: file(f) } });
  console.log('TRIALS on ' + tag + ' (' + f + ')'); await trial(mk(env), tag); await env.cleanup();
});
await part('errors', async () => { console.log('TRIAL errors'); await (await import('./trial-errors.mjs')).default(); });
await part('steps', async () => { console.log('TRIAL steps'); await (await import('./trial-leader-steps.mjs')).default(); });
process.exit(0);
