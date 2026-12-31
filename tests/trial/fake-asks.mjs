/* The same requests against the copy.   node fake-asks.mjs <fake-firebase.js> <part> <parts> <out.json> */
import fs from 'node:fs'; import vm from 'node:vm'; import asks from './asks.mjs';
const [file, part, parts, outFile] = process.argv.slice(2);
const window = {}, ctx = vm.createContext({ window, console, setTimeout: (f, ms) => ms ? setTimeout(f, ms) : setImmediate(f), Promise });
// quicker, the same answers: one copy of the list of records for each write, not of every record in it
const text = fs.readFileSync(file, 'utf8'), quick = text.replace('var afterDocs = JSON.parse(JSON.stringify(docs));', 'var afterDocs = Object.assign({}, docs);'); if (quick === text) throw new Error('not found'); vm.runInContext(quick, ctx);
const F = window.__fake, db = window.firebase.firestore(), FV = window.firebase.firestore.FieldValue;
const wrap = (email, o) => new Proxy(o, { get: (x, k) => typeof x[k] !== 'function' ? x[k] : (...a) => { F.setUser({ email, emailVerified: true, uid: 'uid-' + email }); const r = x[k](...a.map(v => (v && v.__raw) || v)); return r && typeof r === 'object' && typeof r.then !== 'function' ? wrap(email, r) : r; }, has: (x, k) => k === '__raw' || k in x });
const out = await asks({ user: email => ({ doc: p => wrap(email, db.doc(p)), collection: c => wrap(email, db.collection(c)) }), seed: async d => F.seed(d), why: () => '0', at: () => FV.serverTimestamp(), del: () => FV.delete() }, +part, +parts);
const keys = Object.keys(out).sort(), hash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };
console.log('requests', keys.length, 'keyhash', hash(keys.join('|')), 'allowed', keys.filter(k => out[k] === '1').length, 'odd', [...new Set(keys.filter(k => out[k][0] === 'X').map(k => out[k]))].slice(0, 5));
const by = {}; keys.forEach(k => { const p = k.split(' '), g = p[5] === 'make' || p[5] === 'get' || p[5] === 'delete' || p[5] === 'list' || p[5] === 'photos' ? p[4] + ' ' + p[5] + ' ' + p[p.length - 1] : p[4] + ' ' + (p[5] === 'zo' ? 'zo' : 'own') + ' ' + p[6]; by[g] = by[g] || [0, 0]; by[g][out[k] === '1' ? 0 : 1]++; }); console.log(Object.keys(by).map(g => g + ' ' + by[g].join('/')).join('; '));
fs.writeFileSync(outFile, JSON.stringify({ keys, vals: keys.map(k => out[k][0]).join('') }));
