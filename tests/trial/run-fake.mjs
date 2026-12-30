/* The Architect's requests against the copy (tests/fake-firebase.js).   node run-fake.mjs <label> <fake-firebase.js> [out.json] */
import fs from 'node:fs'; import vm from 'node:vm';
import matrix from './matrix.mjs';
import pastor from './pastor.mjs';
const [label, file, outFile] = process.argv.slice(2);
const window = {}, ctx = vm.createContext({ window, console, setTimeout, Promise });
vm.runInContext(fs.readFileSync(file, 'utf8'), ctx);
const F = window.__fake, db = window.firebase.firestore();
const wrap = (email, o) => new Proxy(o, { get: (x, k) => typeof x[k] !== 'function' ? x[k] : (...a) => {
  F.setUser({ email, emailVerified: true, uid: 'uid-' + email });
  const r = x[k](...a.map(v => (v && v.__raw) || v));
  return r && typeof r === 'object' && typeof r.then !== 'function' ? wrap(email, r) : r;
}, has: (x, k) => k === '__raw' || k in x });
const user = email => ({ doc: p => wrap(email, db.doc(p)), collection: c => wrap(email, db.collection(c)), batch: () => wrap(email, db.batch()) });
const seed = async d => F.seed(d);
const hash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };
const del = () => window.firebase.firestore.FieldValue.delete();
const out = await matrix({ user, seed, del, why: () => '0' });
const keys = Object.keys(out).sort();
console.log('TQ ' + label + ' requests ' + keys.length + ' keyhash ' + hash(keys.join('|')) + ' allowed ' + keys.filter(k => out[k] === '1').length);
keys.filter(k => out[k].startsWith('X:')).slice(0, 20).forEach(k => console.log('TX ' + k + ' ' + out[k]));
if (outFile) fs.writeFileSync(outFile, JSON.stringify({ keys, vals: keys.map(k => out[k]) }));
const lines = []; const log = console.log; console.log = (...a) => lines.push(a.join(' '));
await pastor({ user, seed, del, union: window.firebase.firestore.FieldValue.arrayUnion ? (...v) => window.firebase.firestore.FieldValue.arrayUnion(...v) : undefined }, 'TP ' + label);
console.log = log; if (outFile) fs.writeFileSync(outFile.replace(/\.json$/, '-pastor.txt'), lines.join('\n') + '\n'); console.log('pastor lines ' + lines.length);
