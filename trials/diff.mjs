/*
 * The Architect's read of pull request 808 (report-steps): the same requests against main's rules and the pull request's, on the
 * Firestore emulator, and - where the two differ, and for one in ten of the rest - against main's three ways each on its own (the
 * poster's, a keeper's, a report), which says what main's own words mean when main itself runs out of steps.
 * Plain requests to the emulator (the REST door), so that hundreds of thousands fit in one job; shard 0 first asks a few hundred through
 * the ordinary library too and stops if the two doors ever disagree.
 *   SHARD, SHARDS: which part of the sign-ins; LIMIT: at most so many sign-ins per settings (a trial run)
 */
import { readFileSync } from 'node:fs';
import { contexts, scenarios, people, settings, wants, VARIANTS } from './gen.mjs';

const HOST = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
const SHARD = +(process.env.SHARD || 0), SHARDS = +(process.env.SHARDS || 1), LIMIT = +(process.env.LIMIT || 0), CONC = +(process.env.CONC || 24);
const read = f => readFileSync(new URL(f, import.meta.url), 'utf8');
const MAIN = read('./main.rules'), PR = read('../firestore.rules');
// Main's three ways, each alone, in main's own words
const from = MAIN.indexOf('    function changesItem(p, b, d) {\n'), to = MAIN.indexOf('        && okCommunity(p, d);\n', from);
if (from < 0 || to < 0) throw new Error('changesItem not found in main');
const body = MAIN.slice(MAIN.indexOf('\n', from) + 1, to);
const iK = body.indexOf("        || (onlyChanges(['status', 'note'"), iR = body.indexOf("        || (b.status == 'live' && onlyChanges(['reports', 'updatedAt'])");
if (iK < 0 || iR < 0 || !body.startsWith('      return (d.personId == b.personId')) throw new Error('main changesItem is not as expected');
const only = text => MAIN.slice(0, MAIN.indexOf('\n', from) + 1) + text + MAIN.slice(to);
const RULES = { m: MAIN, r: PR,
  P: only(body.slice(0, iK).replace(/\n$/, '') + ')\n'),
  K: only('      return (' + body.slice(iK).slice(0, iR - iK).replace('        || (', '(').replace(/\n$/, '') + ')\n'),
  R: only('      return (' + body.slice(iR).replace('        || (', '(')) };
if (process.env.SHOW) { for (const k of ['P', 'K', 'R']) console.log(k + ':\n' + RULES[k].slice(from, RULES[k].indexOf('    match /board/{id}', from))); process.exit(0); }

const run = Date.now().toString(36);
const pid = (rs, v) => 't' + run + '-' + rs.toLowerCase() + (rs === rs.toUpperCase() ? 'x' : '') + '-' + v;
const docsUrl = p => 'http://' + HOST + '/v1/projects/' + p + '/databases/(default)/documents';
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const token = (p, c) => [b64({ alg: 'none', type: 'JWT' }), b64({ iss: 'https://securetoken.google.com/' + p, aud: p, iat: 0, exp: 3600, auth_time: 0, sub: 'uid-' + c.email, user_id: 'uid-' + c.email,
  firebase: { sign_in_provider: 'custom', identities: {} }, email: c.email, email_verified: c.verified }), ''].join('.');
const enc = v => typeof v === 'string' ? { stringValue: v } : typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'number' ? (Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v })
  : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : v === null ? { nullValue: null } : { mapValue: { fields: fields(v) } };
const fields = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, enc(v)]));
const nameOf = (p, path) => 'projects/' + p + '/databases/(default)/documents/' + path;
let asked = 0;
async function http(url, opt, tries = 5) {
  for (let i = 0; ; i++) {
    try { const r = await fetch(url, opt); const t = await r.text(); return { s: r.status, t }; }
    catch (e) { if (i >= tries) throw e; await new Promise(z => setTimeout(z, 200 * (i + 1))); }
  }
}
/** true: done; false: refused by the rules; an emulator fault (500) is asked again, up to six times, and told. Anything else stops the run. */
let faults = 0;
async function ask(url, opt, what) {
  asked++;
  for (let i = 0; ; i++) {
    const r = await http(url, opt);
    if (r.s === 200) return true;
    if (r.s === 403 && /PERMISSION_DENIED/.test(r.t)) return false;
    if (r.s >= 500 && i < 6) { faults++; console.log('FAULT ' + what + ' try ' + (i + 1) + ': ' + r.s + ' ' + r.t.slice(0, 120) + ' | ' + String(opt.body || url).slice(0, 400)); await new Promise(z => setTimeout(z, 500 * (i + 1))); continue; }
    throw new Error(what + ': ' + r.s + ' ' + r.t.slice(0, 300) + ' | ' + String(opt.body || url).slice(0, 600));
  }
}
const head = tok => ({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok });
const commit = (p, writes, tok, what) => ask(docsUrl(p) + ':commit', { method: 'POST', headers: head(tok), body: JSON.stringify({ writes }) }, what);
async function seed(p, docs) {
  const all = Object.entries(docs).filter(([, d]) => d !== null);
  for (let i = 0; i < all.length; i += 200) {
    const ok = await commit(p, all.slice(i, i + 200).map(([path, d]) => ({ update: { name: nameOf(p, path), fields: fields(d) } })), 'owner', 'seed');
    if (!ok) throw new Error('a seed was refused');
  }
}
/** Take records away again (the emulator keeps everything in memory). */
async function unseed(p, paths) {
  for (let i = 0; i < paths.length; i += 200) await commit(p, paths.slice(i, i + 200).map(path => ({ delete: nameOf(p, path) })), 'owner', 'tidy');
}
async function clearAll(p) {
  const r = await http('http://' + HOST + '/emulator/v1/projects/' + p + '/databases/(default)/documents', { method: 'DELETE' });
  if (r.s !== 200) console.log('could not clear ' + p + ': ' + r.s);
}
async function loadRules(p, rules) {
  const r = await http('http://' + HOST + '/emulator/v1/projects/' + p + ':securityRules', { method: 'PUT', body: JSON.stringify({ rules: { files: [{ content: rules }] } }) });
  if (r.s !== 200) throw new Error('rules for ' + p + ': ' + r.s + ' ' + r.t.slice(0, 400));
}
/** One request, as the sign-in c, on project p. */
function send(p, c, path, s) {
  const tok = token(p, c);
  if (s.k === 'g') return ask(docsUrl(p) + '/' + path, { headers: head(tok) }, 'get');
  if (s.k === 'd') return ask(docsUrl(p) + '/' + path, { method: 'DELETE', headers: head(tok) }, 'delete');
  if (s.k === 'c') return commit(p, [{ update: { name: nameOf(p, path), fields: fields(s.doc) } }], tok, 'create');
  const set = {}, mask = [], tf = [];
  for (const [k, v] of Object.entries(s.set)) { if (v && v.__now) tf.push({ fieldPath: k, setToServerValue: 'REQUEST_TIME' }); else { mask.push(k); if (!(v && v.__del)) set[k] = v; } }
  const w = { update: { name: nameOf(p, path), fields: fields(set) }, updateMask: { fieldPaths: mask }, currentDocument: { exists: true } };
  if (tf.length) w.updateTransforms = tf;
  return commit(p, [w], tok, 'update');
}
async function pool(items, n, fn) {
  const out = new Array(items.length); let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (next < items.length) { const i = next++; out[i] = await fn(items[i], i); } }));
  return out;
}

const now = Date.now(), ALL = contexts(), started = Date.now();
const count = {}, notes = [];
const bump = k => { count[k] = (count[k] || 0) + 1; };
const note = (kind, v, c, p, j, s, extra) => { if (notes.filter(n => n.startsWith(kind)).length < 60) notes.push(kind + ' ' + v + ' ctx ' + c.i + ' ' + c.who + ' a' + c.a + ' rel' + c.rel + ' ' + c.role + (c.pin ? ' pin' : '') + (c.tag ? ' [' + c.tag + ']' : '') + ' ' + p + ' #' + j + ' ' + s.k + ' ' + JSON.stringify(s.set || s.doc || {}).slice(0, 160) + (extra || '')); };
const CH = '0123456789abcdefghijklmnopqrstuvwxyzAB';   // one letter a request: main, the pull request, and main's ways alone (or not asked)
const sample = (c, p, j) => ((Math.imul(c.i * 164 + j * 2 + (p === 'board' ? 0 : 1) + 7, 2246822519) >>> 13) % 10) === 0;

async function sdkCheck() {
  // The ordinary library and the plain door must give the same answers (the pull request's rules, a handful of sign-ins)
  const { initializeTestEnvironment } = await import('@firebase/rules-unit-testing');
  const firebase = (await import('firebase/compat/app')).default; await import('firebase/compat/firestore');
  const proj = 'sdk-' + run, plain = pid('r', 'none');
  const env = await initializeTestEnvironment({ projectId: proj, firestore: { rules: PR } });
  const picked = [0, 5, 61, 333, 334, 801, 1502, 1503, 2001, 2300, 2500, 2610].map(i => ALL[i]).filter(Boolean);
  const base = Object.assign({ 'settings/church': settings('none') }, people());
  picked.forEach(c => { if (c.roleDoc) base['roles/' + c.email.toLowerCase()] = c.roleDoc; });
  await seed(proj, base);
  const roles = {}; picked.forEach(c => { if (c.roleDoc) roles['roles/' + c.email.toLowerCase()] = c.roleDoc; });
  await seed(plain, roles);
  let n = 0, bad = 0;
  for (const c of picked) {
    const db = env.authenticatedContext('uid-' + c.email, { email: c.email, email_verified: c.verified }).firestore();
    for (const p of ['board', 'market']) {
      const list = scenarios(c, p, now), items = {};
      list.forEach((s, j) => { if (s.k !== 'c') { items[p + '/q' + c.i + '_' + j] = s.was; } });
      await seed(proj, items); await seed(plain, items);
      for (let j = 0; j < list.length; j++) {
        const s = list[j], path = p + '/q' + c.i + '_' + j, ref = db.doc(path);
        const conv = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v && v.__del ? firebase.firestore.FieldValue.delete() : v && v.__now ? firebase.firestore.FieldValue.serverTimestamp() : v]));
        const a = await (s.k === 'g' ? ref.get() : s.k === 'd' ? ref.delete() : s.k === 'c' ? ref.set(s.doc) : ref.update(conv(s.set))).then(() => true, e => { if (e.code !== 'permission-denied') throw e; return false; });
        const b = await send(plain, c, path, s);
        n++; if (a !== b) { bad++; console.log('DOORS DIFFER ctx ' + c.i + ' ' + p + ' #' + j + ' library ' + a + ' plain ' + b + ' ' + JSON.stringify(s.set || s.doc || {}).slice(0, 200)); }
      }
    }
  }
  await env.cleanup();
  console.log('The two doors: ' + n + ' requests asked through both, ' + bad + ' different');
  if (bad) process.exit(2);
}

for (const v of VARIANTS) {
  let mine = ALL.filter(c => wants(c, v) && c.i % SHARDS === SHARD);
  if (LIMIT) { const step = Math.max(1, Math.floor(mine.length / LIMIT)); mine = mine.filter((c, k) => k % step === 0).slice(0, LIMIT); }
  const base = Object.assign({ 'settings/church': settings(v) }, people());
  mine.forEach(c => { if (c.roleDoc) base['roles/' + c.email.toLowerCase()] = c.roleDoc; });
  for (const rs of ['m', 'r', 'P', 'K', 'R']) { await loadRules(pid(rs, v), RULES[rs]); await seed(pid(rs, v), base); }
  if (v === 'none' && SHARD === 0) await sdkCheck();
  for (let at = 0; at < mine.length; at += 12) {
    const jobs = [];
    for (const c of mine.slice(at, at + 12)) for (const p of ['board', 'market']) scenarios(c, p, now).forEach((s, j) => jobs.push({ c, p, j, s, path: p + '/' + (s.k === 'c' ? 'n' : 'x') + c.i + '_' + j }));
    const items = {}; jobs.forEach(o => { if (o.s.k !== 'c') items[o.path] = o.s.was; });
    await Promise.all([seed(pid('m', v), items), seed(pid('r', v), items)]);
    const [m, r] = await Promise.all(['m', 'r'].map(rs => pool(jobs, CONC, o => send(pid(rs, v), o.c, o.path, o.s))));
    const more = jobs.map((o, k) => k).filter(k => jobs[k].s.k === 'u' && (m[k] !== r[k] || sample(jobs[k].c, jobs[k].p, jobs[k].j)));
    const alt = {};
    if (more.length) {
      const it = {}; more.forEach(k => { it[jobs[k].path] = jobs[k].s.was; });
      await Promise.all(['P', 'K', 'R'].map(rs => seed(pid(rs, v), it)));
      const got = await Promise.all(['P', 'K', 'R'].map(rs => pool(more, CONC, k => send(pid(rs, v), jobs[k].c, jobs[k].path, jobs[k].s))));
      more.forEach((k, x) => { alt[k] = (got[0][x] ? 1 : 0) | (got[1][x] ? 2 : 0) | (got[2][x] ? 4 : 0); });
    }
    const lines = {};
    jobs.forEach((o, k) => {
      const a = alt[k], key = o.c.i + ' ' + o.p;
      (lines[key] = lines[key] || []).push(CH[(m[k] ? 1 : 0) + (r[k] ? 2 : 0) + 4 * (a === undefined ? 0 : a + 1)]);
      const kind = o.s.k === 'u' ? 'change' : o.s.k === 'c' ? 'make' : o.s.k === 'g' ? 'read' : 'delete';
      bump(kind + ' main ' + (m[k] ? 'yes' : 'no') + ' / pull request ' + (r[k] ? 'yes' : 'no'));
      if (m[k] && !r[k]) note('LOST', v, o.c, o.p, o.j, o.s);
      if (o.s.k !== 'u' && m[k] !== r[k]) note('NOT-A-CHANGE-DIFFERS', v, o.c, o.p, o.j, o.s);
      if (a !== undefined) {
        const means = a > 0;
        bump('asked of main\'s ways alone');
        if (!m[k] && r[k]) { bump('new: main\'s own words say ' + (means ? 'yes (' + (a & 4 ? 'report' : a & 2 ? 'keeper' : 'poster') + ')' : 'NO')); if (!means) note('NEW-BUT-MAIN-MEANS-NO', v, o.c, o.p, o.j, o.s); }
        else if (m[k] && !means) { bump('main yes but none of its ways alone'); note('MAIN-YES-WAYS-NO', v, o.c, o.p, o.j, o.s, ' ways ' + a); }
        else if (r[k] !== means) { bump('pull request ' + (r[k] ? 'yes' : 'no') + ' but main\'s words say ' + (means ? 'yes' : 'no')); note('PR-AGAINST-MAINS-WORDS', v, o.c, o.p, o.j, o.s, ' ways ' + a + ' main ' + m[k]); }
        else bump('sample agrees with main\'s words');
      }
    });
    for (const [key, chars] of Object.entries(lines)) console.log('D ' + v + ' ' + key + ' ' + chars.join(''));
    const paths = jobs.map(o => o.path);
    await Promise.all(['m', 'r'].map(rs => unseed(pid(rs, v), paths)).concat(more.length ? ['P', 'K', 'R'].map(rs => unseed(pid(rs, v), more.map(k => jobs[k].path))) : []));
  }
  for (const rs of ['m', 'r', 'P', 'K', 'R']) await clearAll(pid(rs, v));
  console.log('# settings ' + v + ': ' + mine.length + ' sign-ins, ' + asked + ' requests so far, ' + Math.round((Date.now() - started) / 1000) + ' s');
}
console.log('SUMMARY shard ' + SHARD + '/' + SHARDS + ' ' + JSON.stringify(count, null, 1));
notes.forEach(n => console.log('NOTE ' + n));
console.log('emulator faults asked again: ' + faults);
console.log('requests ' + asked + ', seconds ' + Math.round((Date.now() - started) / 1000));
