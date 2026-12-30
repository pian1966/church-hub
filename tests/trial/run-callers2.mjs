/* TRIAL ONLY. NEVER FOR MAIN.   node tests/trial/run-callers.mjs <label> <rules file> [0|1 of 2 shards]: prints every answer with the kind of refusal */
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import firebase from 'firebase/compat/app';
import 'firebase/compat/firestore';
import callers from './callers.mjs';
// the Architect's variant: on the sign-in, a Church Partner becomes staff by category, an attender a record without a category
firebase.setLogLevel('silent');
const [label, file] = process.argv.slice(2);
const env = await initializeTestEnvironment({ projectId: 'demo-call2-' + label, firestore: { rules: readFileSync(file, 'utf8') } });
let open; await new Promise(go => { env.withSecurityRulesDisabled(ctx => { open = ctx.firestore(); go(); return new Promise(() => {}); }); });
const swap = (p, d) => d && /^people\/w[1-4]$/.test(p) ? (d.category === 'Church Partner' ? Object.assign({}, d, { category: 'Staff' }) : (({ category, ...rest }) => rest)(d)) : d;
const seed = async docs => { const b = open.batch(); for (const p of Object.keys(docs)) docs[p] === null ? b.delete(open.doc(p)) : b.set(open.doc(p), swap(p, docs[p])); await b.commit(); };
const known = {}, user = email => known[email] = known[email] || env.authenticatedContext('uid-' + email, { email, email_verified: true }).firestore();
const MSG = new Map();
const why = e => { const m = String(e.message).replace(/\s+/g, ' ').replace(/^7 PERMISSION_DENIED: ?/, '').trim(); const k = m.replace(/w[1-4]\b/g, 'w#'); if (!MSG.has(k)) MSG.set(k, MSG.size); return 'm' + MSG.get(k); };
const hash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };
const t0 = Date.now();
const out = await callers({ user, seed, why, at: () => firebase.firestore.FieldValue.serverTimestamp() });
const keys = Object.keys(out).sort();
console.log('DQ ' + label + ' requests ' + keys.length + ' keyhash ' + hash(keys.join('|')) + ' allowed ' + keys.filter(k => out[k] === '1').length + ' seconds ' + Math.round((Date.now() - t0) / 1000));
for (const [m, n] of MSG) console.log('DM ' + label + ' m' + n + ' ' + m.replace(/[{}]/g, '#'));
for (let i = 0; i < keys.length; i += 400) console.log('DR ' + label + ' ' + i + ' ' + keys.slice(i, i + 400).map(k => out[k]).join(' '));
keys.filter(k => out[k].startsWith('X:')).slice(0, 40).forEach(k => console.log('DX ' + label + ' ' + k + ' ' + out[k]));
console.log('DQ ' + label + ' done');
await env.cleanup();
await new Promise(go => process.stdout.write('', () => setTimeout(go, 3000))); process.exit(0);
