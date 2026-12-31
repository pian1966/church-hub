/* TRIAL ONLY. NEVER FOR MAIN.   node tests/trial/run-asks.mjs <label> <part> <parts> */
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import firebase from 'firebase/compat/app';
import 'firebase/compat/firestore';
import asks from './asks.mjs';
firebase.setLogLevel('silent');
const [label, part, parts] = process.argv.slice(2);
const env = await initializeTestEnvironment({ projectId: 'demo-asks-' + label + part, firestore: { rules: readFileSync(new URL('./' + label + '.rules', import.meta.url), 'utf8') } });
let open; await new Promise(go => { env.withSecurityRulesDisabled(ctx => { open = ctx.firestore(); go(); return new Promise(() => {}); }); });
const seed = async docs => { const b = open.batch(); for (const p of Object.keys(docs)) docs[p] === null ? b.delete(open.doc(p)) : b.set(open.doc(p), docs[p]); await b.commit(); };
const known = {}, user = email => known[email] = known[email] || env.authenticatedContext('uid-' + email, { email, email_verified: !/@pin/.test(email) }).firestore();
// 1 allowed; L out of steps, S out of look-ups, B both; E stopped by an error, 0 a plain no (the first of each message is printed)
const MSG = {}, why = e => { const m = String(e.message).replace(/\s+/g, ' '), l = /maximum of 1000/.test(m), s = /Service call error/.test(m);
  const k = l && s ? 'B' : l ? 'L' : s ? 'S' : /evaluation error|undefined|Null value|error\./i.test(m.replace(/evaluation error at L\d+:\d+ for '\w+' @ L\d+,?/g, '')) ? 'E' : '0'; if (!MSG[k]) MSG[k] = m; return k; };
const t0 = Date.now(), FV = firebase.firestore.FieldValue;
const out = await asks({ user, seed, why, at: () => FV.serverTimestamp(), del: () => FV.delete() }, +part, +parts);
const keys = Object.keys(out).sort(), hash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };
console.log('AQ ' + label + ' requests ' + keys.length + ' keyhash ' + hash(keys.join('|')) + ' allowed ' + keys.filter(k => out[k] === '1').length + ' seconds ' + Math.round((Date.now() - t0) / 1000));
for (const k of Object.keys(MSG)) console.log('AM ' + label + ' ' + k + ' ' + MSG[k].replace(/[{}]/g, '#').slice(0, 900));
for (let i = 0; i < keys.length; i += 4000) console.log('AR ' + label + ' ' + i + ' ' + keys.slice(i, i + 4000).map(k => out[k].startsWith('X:') ? 'X' : out[k]).join(''));
keys.filter(k => out[k].startsWith('X:')).slice(0, 40).forEach(k => console.log('AX ' + label + ' ' + k + ' ' + out[k]));
console.log('AQ ' + label + ' done');
await env.cleanup();
await new Promise(go => process.stdout.write('', () => setTimeout(go, 3000))); process.exit(0);
