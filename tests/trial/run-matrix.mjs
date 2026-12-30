/* TRIAL ONLY (the Architect's read of pull request 805). NEVER FOR MAIN. Runs the Architect's requests against one copy of the rules on
 * the Firestore emulator and prints the answers.   node tests/trial/run-matrix.mjs <label> <rules file> */
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import firebase from 'firebase/compat/app';
import 'firebase/compat/firestore';
import matrix from './matrix.mjs';
import pastor from './pastor.mjs';
firebase.setLogLevel('silent');
const [label, file] = process.argv.slice(2);
const env = await initializeTestEnvironment({ projectId: 'demo-read-' + label, firestore: { rules: readFileSync(file, 'utf8') } });
let open; await new Promise(go => { env.withSecurityRulesDisabled(ctx => { open = ctx.firestore(); go(); return new Promise(() => {}); }); });
const seed = async docs => { for (const p of Object.keys(docs)) { const ref = open.doc(p); await (docs[p] === null ? ref.delete() : ref.set(docs[p])); } };
const known = {}, user = email => known[email] = known[email] || env.authenticatedContext('uid-' + email, { email, email_verified: true }).firestore();
const MSG = new Map();
const why = e => { const m = String(e.message).replace(/\s+/g, ' ').replace(/^7 PERMISSION_DENIED: ?/, '').trim(); if (!MSG.has(m)) MSG.set(m, MSG.size); return 'm' + MSG.get(m); };
const hash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };
const t0 = Date.now();
const out = await matrix({ user, seed, del: () => firebase.firestore.FieldValue.delete(), why });
const keys = Object.keys(out).sort();
console.log('TQ ' + label + ' requests ' + keys.length + ' keyhash ' + hash(keys.join('|')) + ' allowed ' + keys.filter(k => out[k] === '1').length + ' seconds ' + Math.round((Date.now() - t0) / 1000));
for (const [m, n] of MSG) console.log('TM ' + label + ' m' + n + ' ' + m.replace(/[{}]/g, '#'));
for (let i = 0; i < keys.length; i += 400) console.log('TR ' + label + ' ' + i + ' ' + keys.slice(i, i + 400).map(k => out[k]).join(' '));
const odd = keys.filter(k => out[k].startsWith('X:')); odd.slice(0, 40).forEach(k => console.log('TX ' + label + ' ' + k + ' ' + out[k]));
// the earlier read's own requests about who is told why (pull request 800), unchanged
await pastor({ user, seed, del: () => firebase.firestore.FieldValue.delete(), union: (...v) => firebase.firestore.FieldValue.arrayUnion(...v) }, 'TP ' + label);
console.log('TQ ' + label + ' done');
await env.cleanup();
await new Promise(go => process.stdout.write('', () => setTimeout(go, 3000))); process.exit(0);
