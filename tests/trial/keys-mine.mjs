/* The keys of mine.mjs for one part, in order, from the copy (tests/fake-firebase.js): node keys-mine.mjs <fake-firebase.js> <part> <out.json> */
import fs from 'node:fs'; import vm from 'node:vm'; import mine from './mine.mjs';
const [file, part, outFile] = process.argv.slice(2);
const window = {}, ctx = vm.createContext({ window, console, setTimeout, Promise }); vm.runInContext(fs.readFileSync(file, 'utf8'), ctx);
const F = window.__fake, db = window.firebase.firestore();
const wrap = (email, o) => new Proxy(o, { get: (x, k) => typeof x[k] !== 'function' ? x[k] : (...a) => { F.setUser({ email, emailVerified: true, uid: 'uid-' + email }); const r = x[k](...a.map(v => (v && v.__raw) || v)); return r && typeof r === 'object' && typeof r.then !== 'function' ? wrap(email, r) : r; }, has: (x, k) => k === '__raw' || k in x });
const user = email => ({ doc: p => wrap(email, db.doc(p)), collection: c => wrap(email, db.collection(c)) });
const out = await mine({ user, seed: async d => F.seed(d), why: () => '0' }, +part);
const keys = Object.keys(out).sort();
console.log('part', part, 'requests', keys.length, 'allowed', keys.filter(k => out[k] === '1').length, 'odd', keys.filter(k => out[k][0] === 'X').slice(0, 5).map(k => k + ' ' + out[k]));
if (outFile) fs.writeFileSync(outFile, JSON.stringify({ keys, vals: keys.map(k => out[k]) }));
