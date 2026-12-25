// Run: node tests/office-robot.test.js – the office robot (robot/office.js): each church's dashboard row from the counts its app sends,
// this month's totals and the parts of the app, against stand-in Google servers. Made-up churches and addresses only.
const http = require('http'), crypto = require('crypto'), { execFile } = require('child_process'), path = require('path');
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ✓ ' : '  ✗ ') + msg); if (!cond) fails++; };
const R = require('../robot/office.js');
const Office = require('../office/office-rules.js');
const TODAY = '2026-11-30';

const church = (name, created, extra) => Object.assign({ name, country: 'South Africa', ownerEmail: 'amy@example.com', contactEmail: 'office@example.com', createdAt: created, reg: 'abcdefghij0123456789', verified: true }, extra || {});   // confirmed by the owner
const report = (extra) => Object.assign({ city: 'Durban', setup_status: 'live', plan: 'paying', billing: 'monthly', monthly_zar: 50, members_total: 120, members_on_app: 40,
  days_since_active: 2, version: '0.125.2', prayer_card_current: 'yes', holiday_months: 0, modules_enabled: ['people', 'rosters'], modules_used_7d: ['people'], sentAt: '2026-11-29T08:00:00Z' }, extra || {});

console.log('One church’s row (only the dashboard’s fields)');
{
  const r = R.row(church('Grace Church', '2026-05-10T09:00:00Z'), report(), TODAY);
  ok(JSON.stringify(Object.keys(r)) === JSON.stringify(R.ROW_FIELDS), 'exactly the fields in docs/CREATOR-DASHBOARD.md, in order');
  ok(r.church === 'Grace Church' && r.city === 'Durban' && r.country === 'South Africa' && r.setup_status === 'live' && r.plan === 'paying' && r.members_total === 120 && r.members_on_app === 40, 'the church’s counts as it sent them');
  ok(r.age_months === 6, 'age in whole months since it registered (10 May → 30 Nov = 6)');
  ok(r.days_since_active === 3, 'days since anyone signed in grows by the age of the report (2 + 1 day)');
  ok(!/@/.test(JSON.stringify(r)) && !('ownerEmail' in r) && !('contactEmail' in r) && !('reg' in r) && !('createdAt' in r), 'no email addresses, proof string or dates');
  const odd = R.row(church('X', '2026-11-01T00:00:00Z'), report({ plan: 'free', setup_status: 'gone', members_total: -5, members_on_app: 900, version: '<b>1</b>', billing: 'weekly', prayer_card_current: 'maybe', monthly_zar: 'lots', person: 'Anna', email: 'anna@example.com' }), TODAY);
  ok(odd.plan === 'none' && odd.setup_status === 'setting_up' && odd.members_total === 0 && odd.members_on_app === 0 && odd.version === null && odd.billing === null && odd.prayer_card_current === 'yes' && odd.monthly_zar === 0, 'anything unexpected becomes a safe default');
  ok(!JSON.stringify(odd).includes('Anna') && !JSON.stringify(odd).includes('example.com'), 'extra fields in a report never reach the row');
  const fresh = R.row(church('New', '2026-11-20T00:00:00Z'), null, TODAY), old = R.row(church('Old', '2026-09-01T00:00:00Z'), null, TODAY);
  ok(fresh.setup_status === 'setting_up' && fresh.plan === 'none' && fresh.days_since_active === null, 'registered, no counts yet → setting up');
  ok(old.setup_status === 'stalled', 'registered more than ' + R.SETUP_DAYS + ' days ago and never sent counts → stalled');
}

console.log('This month, and the parts of the app');
{
  const p = R.plan([
    Object.assign(church('A', '2026-01-01T00:00:00Z'), { id: 'church-aaaa' }),
    Object.assign(church('B', '2026-01-01T00:00:00Z'), { id: 'church-bbbb' }),
    Object.assign(church('C', '2026-11-25T00:00:00Z'), { id: 'church-cccc' })
  ], [
    Object.assign(report(), { id: 'church-aaaa' }),
    Object.assign(report({ plan: 'praying', monthly_zar: 0, members_on_app: 10, modules_enabled: ['people', 'Bad id!', 'people', 'thandi-mokoena'], modules_used_7d: ['thandi-mokoena'] }), { id: 'church-bbbb' }),
    Object.assign(report({ setup_status: 'setting_up', modules_enabled: ['library'] }), { id: 'church-cccc' }),
    Object.assign(report(), { id: 'not-registered' })
  ], TODAY);
  ok(Object.keys(p.counts).join() === 'church-aaaa,church-bbbb,church-cccc', 'a row for each registered church only (counts from an unregistered id are ignored)');
  const m = p.monthly['2026-11'];
  ok(m && m.churches_live === 2 && m.paying === 1 && m.members_on_app === 50 && m.income_zar === 50, 'this month: 2 live, 1 paying, 50 people on the app, R50 (the dashboard’s own sums)');
  ok(JSON.stringify(m) === JSON.stringify({ month: '2026-11', churches_live: 2, paying: 1, members_on_app: 50, income_zar: 50 }), 'the month row has the dashboard’s fields only');
  ok(p.modules.people.churches_enabled === 2 && p.modules.people.churches_used_7d === 1 && p.modules.rosters.churches_enabled === 1, 'parts of the app counted once per live church');
  ok(!p.modules.library && !Object.keys(p.modules).some(k => /\W/.test(k.replace(/-/g, ''))), 'churches still setting up and odd part names are left out');
  ok(!p.modules['thandi-mokoena'], 'only the app’s own parts are counted – anything else in a report (a name, say) never reaches the dashboard');
  const three = (extra) => R.plan([Object.assign(church('A', '2026-01-01T00:00:00Z'), { id: 'church-aaaa' }), Object.assign(church('B', '2026-01-01T00:00:00Z', extra), { id: 'church-bbbb' })],
    [Object.assign(report(), { id: 'church-aaaa' }), Object.assign(report({ members_on_app: 9, modules_enabled: ['library'] }), { id: 'church-bbbb' })], TODAY);
  ok(['true', false, undefined, 1, null].every(v => { const q = three({ verified: v }); return Object.keys(q.counts).join() === 'church-aaaa' && q.monthly['2026-11'].churches_live === 1 && q.monthly['2026-11'].members_on_app === 40 && !q.modules.library; }),
    'a church the owner has not confirmed (no tick, or a word in its place) has no row, and is in no total and no part of the app');
  ok(three({}).monthly['2026-11'].churches_live === 2, '… and once confirmed it counts');
  ok(R.moduleRows([{ row: { setup_status: 'live' }, report: report() }], new Set()).length === 0, 'without the list of the app’s own parts, no parts are counted');
  const dove = R.row(church('a'.repeat(119) + '\u{1F54A}', '2026-01-01T00:00:00Z'), report({ city: 'b'.repeat(78) + '\u{1F54A}' }), TODAY);
  ok(dove.church === 'a'.repeat(119) && dove.city === 'b'.repeat(78) + '\u{1F54A}' && dove.church.isWellFormed(), 'a long name is cut by whole characters: an emoji is kept or left out, never cut in two');
  const shown = Office.modules(Object.values(p.modules), Object.values(p.counts));
  ok(shown.length === 2 && shown[0].module === 'people' && shown[0].enabled_pct === 100, 'the dashboard’s sums read the rows as they are');
}


console.log('The prayer circle (pure)');
const KEYS = { a: 'A'.repeat(32), b: 'B'.repeat(32), c: 'C'.repeat(32), d: 'D'.repeat(32), e: 'E'.repeat(32) };
const CIDS = { a: 'circleAAAAAAAAAA', b: 'circleBBBBBBBBBB', c: 'circleCCCCCCCCCC', d: 'circleDDDDDDDDDD' };
const PIDS = { a: 'grace-church-ab12', b: 'hope-church-cd34', c: 'third-church-ef90', d: 'quiet-church-gh12', e: 'new-church-ij34' };
const NAMES = { a: 'Grace Church', b: 'Hope Church', c: 'Third Church', d: 'Quiet Church', e: 'New Church' };
const PHOTO = 'data:image/jpeg;base64,' + 'Q'.repeat(64);
const pcard = (k, extra) => Object.assign({ discreet: false, title: NAMES[k], place: 'Durban, South Africa', region: 'Southern Africa', where: { lat: -29.85, lng: 31.02 }, points: ['Rain for the farms ' + k], needsHelp: k === 'c' }, extra || {});
const sentDoc = (k, extra) => Object.assign({ card: pcard(k), photo: PHOTO, v: '2026-11-20', key: KEYS[k], out: false, wait: false, sentAt: '2026-11-20T08:00:00Z' }, extra || {});
const apprDoc = (k, extra) => Object.assign({ cid: CIDS[k], card: pcard(k), photo: PHOTO, v: '2026-11-20', okAt: '2026-11-21T08:00:00Z', by: 'owner@example.org', regAt: '2026-05-10T09:00:00Z' }, extra || {});
{
  const withId = (o, id) => Object.assign({ id }, o);
  const approved = ['a', 'b', 'c'].map(k => withId(apprDoc(k), PIDS[k])).concat([withId(apprDoc('d', { card: pcard('d', { discreet: true }) }), PIDS.d)]);
  const cards = ['a', 'b', 'c'].map(k => withId(sentDoc(k), PIDS[k])).concat([withId(sentDoc('d', { card: pcard('d', { discreet: true, title: '', place: '' }), photo: '' }), PIDS.d), withId(sentDoc('e', { wait: true }), PIDS.e)]);
  const ALL = Object.values(PIDS).concat(['copycat-church-1']);   // the churches the owner has confirmed
  ok(R.circlePlan([], cards, [], {}, TODAY, ALL) === null, 'nothing approved yet → nothing to do');
  let p = R.circlePlan(approved, cards, [], {}, TODAY, ALL);
  ok(p.missing.length === 5 && !Object.keys(p.turns).length, 'the first time, every church’s round is needed first');
  const rounds = {}; p.missing.forEach(id => { rounds[id] = {}; });
  p = R.circlePlan(approved, cards, [], rounds, TODAY, ALL);
  ok(Object.keys(p.turns).length === 5 && p.count === 4 && p.given === 5, 'a record for every church that has sent a card – even one still waiting (E) – with the 4 approved cards going out');
  const all = JSON.stringify(p.turns);
  ok(!Object.values(PIDS).some(id => all.includes(id)), 'no project id anywhere in what churches fetch');
  ok(!all.includes('Quiet Church') && !all.includes('Rain for the farms e'), 'a hidden church’s name never goes out, nor a card that was never approved');
  ok(Object.values(p.turns).every(t => Object.keys(t.weeks).join() === '2026-11-30,2026-12-07'), 'this Monday and next for everyone');
  ok(!Object.values(p.turns.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA.weeks).some(c => c.id === CIDS.a), 'never a church’s own card');
  ok(p.turns[KEYS.a].need.length === 1 && p.turns[KEYS.a].need[0].id === CIDS.c && p.turns[KEYS.a].need[0].photo === '' && !p.turns[KEYS.c].need.length, 'the churches asking for help (without photos), never itself');
  ok(Object.keys(p.rounds).length === 5 && p.rounds[PIDS.a].seen[p.turns[KEYS.a].weeks['2026-11-30'].id] === '2026-11-30', 'each church’s true record is written');
  ok(Object.values(p.turns).every(t => /^[a-f0-9]{12}$/.test(t.sig)), 'each record carries a short fingerprint of what is in it (sig)');
  const again = R.circlePlan(approved, cards, Object.keys(p.turns).map(k => withId(p.turns[k], k)), rounds, '2026-12-01', ALL);
  ok(Object.keys(p.turns).every(k => again.turns[k].sig === p.turns[k].sig && again.turns[k].madeAt === TODAY), 'nothing changed the next day: the same fingerprint and the same date');
  const dup = R.circlePlan(approved, cards.concat([withId(sentDoc('a'), 'copycat-church-1')]), [], rounds, TODAY, ALL);
  ok(!dup.turns[KEYS.a], 'a fetch key claimed by two churches is given to neither');
  const some = Object.values(PIDS).filter(id => id !== PIDS.b && id !== PIDS.e);   // Hope and New are not confirmed
  const less = R.circlePlan(approved, cards.concat([withId(sentDoc('a'), 'copycat-church-1')]), [], rounds, TODAY, some);
  ok(Object.keys(less.turns).sort().join() === [KEYS.a, KEYS.c, KEYS.d].join() && less.count === 3, 'a church that is not confirmed is given no cards – and its card cannot clash with a confirmed church’s key');
  ok(!JSON.stringify(less.turns).includes(CIDS.b) && !JSON.stringify(less.turns).includes('Hope'), '… nor does its card go out to anyone, although it was approved');
  const none = R.circlePlan(approved, cards, [], rounds, TODAY);
  ok(none && !Object.keys(none.turns).length && !none.count && !none.missing.length, 'nobody confirmed: nothing for anyone');

  // An answer's id at a church: made with a secret only the robot has. SECRET here is made up; the real one comes from OFFICE_KEY
  const id = R.itemId, SECRET = 'made-up-secret-for-the-tests', A0 = PIDS.a + '_2026-10-13_0', A1 = PIDS.a + '_2026-10-13_1', B0 = PIDS.b + '_2026-10-13_0';
  const ids = [KEYS.a, KEYS.b, KEYS.c].reduce((l, k) => l.concat([A0, A1, B0].map(a => id(SECRET, k, a))), []);
  ok(ids.every(x => /^[0-9a-f]{12}$/.test(x)) && new Set(ids).size === 9 && id(SECRET, KEYS.a, A0) === ids[0] && id('another-secret', KEYS.a, A0) !== ids[0], 'an answer’s id: another at every church and for every answer, the same each time, and another with another secret');
  ok([undefined, null, ''].every(x => { try { id(x, KEYS.a, A0); return false; } catch (e) { return true; } }), 'without the secret no id is made at all');
  const ansA = { id: A0, pid: PIDS.a, v: '2026-10-13', i: 0, state: 'yes', point: 'A new roof', thanks: '', on: '2026-10-13', wait: false, ok: true, why: '', sentAt: '2026-11-25T08:00:00Z', seen: '2026-11-25T08:00:00Z' };
  const prayed = () => { const x = JSON.parse(JSON.stringify(rounds)); x[PIDS.b] = { seen: {}, log: { '2026-10-19': { c: CIDS.a, v: '2026-10-13', h: false } } }; return x; };
  const given = (secret) => R.circlePlan(approved, cards, [], prayed(), TODAY, ALL, [JSON.parse(JSON.stringify(ansA))], {}, secret).turns[KEYS.b].thanks;
  ok(given(SECRET).length === 1 && given(SECRET)[0].id === id(SECRET, KEYS.b, A0) && given('another-secret')[0].id === id('another-secret', KEYS.b, A0), 'the plan makes them with the secret it is given, and nothing else in it depends on it');
}
/** Every id that could be made from these values alone: joined in every order with the usual signs between, hashed as they are or with one of them as the key. */
function guesses(vals) {
  const orders = (l) => l.length < 2 ? [l] : l.reduce((o, x, n) => o.concat(orders(l.filter((_, m) => m !== n)).map(r => [x].concat(r))), []);
  const some = vals.reduce((o, v) => o.concat(o.map(l => l.concat([v]))), [[]]).filter(l => l.length), texts = new Set(), out = new Set();
  some.forEach(l => orders(l).forEach(o => ['_', '\n', '', '|', ':', '/', ' '].forEach(j => texts.add(o.join(j)))));
  const sha = (t) => crypto.createHash('sha256').update(t);
  const answer = vals.slice(1).join('_'); [vals[0] + '\n' + answer, answer + '\n' + vals[0]].forEach(t => texts.add(t));
  const keys = vals.concat([answer]).reduce((l, v) => l.concat([v, sha(v).digest(), sha(v).digest('hex')]), ['']);
  texts.forEach(t => { out.add(sha(t).digest('hex').slice(0, 12)); keys.forEach(k => out.add(crypto.createHmac('sha256', k).update(t).digest('hex').slice(0, 12))); });
  return out;
}

// ---- stand-in Google servers: the token server checks the robot's signed note with the made-up key's public half ----
const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const KEY = JSON.stringify({ type: 'service_account', project_id: 'demo-office', client_email: 'robot@demo-office.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) });
const DB = {}, calls = [];
// Records Google refuses to write, delete or read, by path; its message repeats what was sent, as Google's may
let FAIL = {}, ODD = false, onlyWrites = false;
let grants = 0;
const ROBOT_SECRET = crypto.createHash('sha256').update(JSON.parse(KEY).private_key).digest('hex');   // what the robot makes the ids of answers with
const enc = (v) => require('../robot/robot.js').toValue(v);
const docJSON = (p) => ({ name: 'projects/demo-office/databases/(default)/documents/' + p, fields: enc(DB[p]).mapValue.fields, updateTime: timeOf(p) });
// When a record was last changed, as Google says it: another time whenever its contents are other than when it was last asked for
const TIMES = {}; let tick = 0;
function timeOf(p) { const now = JSON.stringify(DB[p]); if (!TIMES[p] || TIMES[p].is !== now) TIMES[p] = { is: now, at: 't' + (++tick) }; return TIMES[p].at; }
let beforeWrite = null;   // a test changes something between the robot's reading and its writing
function reset() {
  Object.keys(DB).forEach(k => delete DB[k]); calls.length = 0; FAIL = {}; ODD = false;
  DB['churches/grace-church-ab12'] = church('Grace Church', '2026-05-10T09:00:00Z');
  DB['churches/hope-church-cd34'] = church('Hope Church', '2026-09-01T09:00:00Z', { ownerEmail: 'ben@example.com' });
  DB['reports/grace-church-ab12'] = report();
  DB['counts/gone-church-ef56'] = { church: 'Gone', setup_status: 'live' };
  DB['monthly/2026-10'] = { month: '2026-10', churches_live: 7, paying: 3, members_on_app: 99, income_zar: 150 };
  DB['modules/old-part'] = { module: 'old-part', churches_enabled: 1, churches_used_7d: 0 };
}
const srv = http.createServer((req, res) => {
  let body = ''; req.on('data', c => body += c); req.on('end', () => {
    const u = new URL(req.url, 'http://x'), send = (code, j) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(j)); };
    const asks = u.pathname.endsWith(':runQuery');   // a question: it only reads, although Google wants it sent as a POST
    calls.push({ method: asks ? 'GET' : req.method, path: decodeURIComponent(u.pathname), asks });
    if (u.pathname === '/token') {
      const jwt = new URLSearchParams(body).get('assertion') || '', [h, c, s] = jwt.split('.');
      const good = s && crypto.createVerify('RSA-SHA256').update(h + '.' + c).verify(publicKey, Buffer.from(s, 'base64url'));
      const claim = good ? JSON.parse(Buffer.from(c, 'base64url')) : {};
      if (!good || claim.iss !== 'robot@demo-office.iam.gserviceaccount.com' || !/datastore/.test(claim.scope)) return send(400, { error: 'invalid_grant' });
      grants++; return send(200, { access_token: 'ACCESS', expires_in: 3600 });
    }
    if (req.headers.authorization !== 'Bearer ACCESS') return send(403, { error: { message: 'PERMISSION_DENIED' } });
    if (asks) {   // like Google: only records whose field holds exactly that value (true is not 'true')
      const q = JSON.parse(body).structuredQuery, f = q.where.fieldFilter, want = JSON.stringify(f.value);
      const hits = Object.keys(DB).filter(k => k.startsWith(q.from[0].collectionId + '/') && f.op === 'EQUAL' && JSON.stringify(enc(DB[k][f.field.fieldPath])) === want).map(k => ({ document: docJSON(k), readTime: 'x' }));
      return send(200, hits.length ? hits : [{ readTime: 'x' }]);
    }
    const m = u.pathname.match(/\/projects\/demo-office\/databases\/\(default\)\/documents\/(.*)$/);
    if (!m) return send(404, { error: { message: 'NOT_FOUND' } });
    const p = decodeURIComponent(m[1]);
    if (req.method === 'GET' && !p.includes('/')) {   // a collection, one at a time to test paging
      const all = Object.keys(DB).filter(k => k.startsWith(p + '/')).sort(), from = Number(u.searchParams.get('pageToken') || 0);
      const docs = all.slice(from, from + 1).map(docJSON);
      if (ODD && p === 'reports' && !from) docs.unshift({ name: 'projects/demo-office/databases/(default)/documents/reports/%E0%A4%A', fields: {} });   // a name that cannot be read
      return send(200, Object.assign(docs.length ? { documents: docs } : {}, from + 1 < all.length ? { nextPageToken: String(from + 1) } : {}));
    }
    if (FAIL[p] && !(onlyWrites && req.method === 'GET')) return send(FAIL[p].code || 400, { error: { code: FAIL[p].code || 400, message: 'Invalid value at ' + p + ': ' + body, status: FAIL[p].status || 'INVALID_ARGUMENT' } });
    if (req.method === 'GET') return DB[p] ? send(200, docJSON(p)) : send(404, { error: { message: 'NOT_FOUND' } });   // one record
    if (req.method !== 'GET') {   // Google's conditions: the record is there, or is still the one that was read
      if (beforeWrite) beforeWrite(p, req.method);
      const since = u.searchParams.get('currentDocument.updateTime');
      if (u.searchParams.get('currentDocument.exists') === 'true' && !DB[p]) return send(404, { error: { code: 404, message: 'No document to update: ' + p, status: 'NOT_FOUND' } });
      if (since && (!DB[p] || timeOf(p) !== since)) return send(400, { error: { code: 400, message: 'the stored version does not match: ' + p, status: 'FAILED_PRECONDITION' } });
    }
    const mask = u.searchParams.getAll('updateMask.fieldPaths');
    if (req.method === 'PATCH' && mask.length) {   // only these fields; the rest of the record stays
      const from = require('../robot/robot.js').fromValue({ mapValue: { fields: JSON.parse(body).fields } }), rec = DB[p] = JSON.parse(JSON.stringify(DB[p] || {}));
      mask.forEach(m => {
        const parts = m.match(/`[^`]+`|[^.`]+/g); if (parts.some(x => !/^(`[^`]+`|[A-Za-z_]\w*)$/.test(x))) throw new Error('a field path Google refuses');
        const ks = parts.map(x => x.replace(/`/g, '')), last = ks.pop(); let a = rec, b = from; ks.forEach(k => { a = a[k] = a[k] || {}; b = b[k]; }); a[last] = b[last];
      });
      return send(200, docJSON(p));
    }
    if (req.method === 'PATCH') { const f = JSON.parse(body).fields, o = {}; Object.keys(f).forEach(k => { o[k] = require('../robot/robot.js').fromValue(f[k]); }); DB[p] = o; return send(200, docJSON(p)); }
    if (req.method === 'DELETE') { delete DB[p]; return send(200, {}); }
    send(404, {});
  });
});
function runRobot(env) {
  const port = srv.address().port;
  return new Promise(resolve => execFile(process.execPath, [path.join(__dirname, '..', 'robot', 'office.js')], {
    env: Object.assign({}, process.env, { OFFICE_KEY: KEY, TOKEN_URL: 'http://127.0.0.1:' + port + '/token', FS_URL: 'http://127.0.0.1:' + port + '/v1', TODAY }, env || {})
  }, (err, stdout) => resolve({ err, stdout })));
}

srv.listen(0, '127.0.0.1', async () => {
  try {
    console.log('A run against the office');
    reset();
    let r = await runRobot();
    ok(!r.err && grants === 1, 'signs in with the service-account key (a signed note the token server accepts)');
    const g = DB['counts/grace-church-ab12'], h = DB['counts/hope-church-cd34'];
    ok(g && g.setup_status === 'live' && g.members_on_app === 40 && g.days_since_active === 3 && g.age_months === 6, 'writes a dashboard row for a church that sent its counts');
    ok(h && h.setup_status === 'stalled' && h.plan === 'none', 'and one for a church that never did (registered in September → stalled)');
    ok(Object.keys(g).sort().join() === R.ROW_FIELDS.slice().sort().join(), 'the row holds only the dashboard’s fields');
    ok(!DB['counts/gone-church-ef56'] && !DB['modules/old-part'], 'rows for churches (and parts) no longer there are removed');
    ok(DB['monthly/2026-11'] && DB['monthly/2026-11'].churches_live === 1 && DB['monthly/2026-11'].income_zar === 50, 'writes this month’s totals');
    ok(DB['monthly/2026-10'].churches_live === 7, 'earlier months are left as they were');
    ok(DB['modules/people'] && DB['modules/people'].churches_enabled === 1, 'writes the parts of the app');
    ok(!calls.some(c => c.method !== 'GET' && /\/(churches|reports|licences|payments|grants|owners)\//.test(c.path)), 'changes nothing but its own dashboard rows (never a church’s entry, report, licence or payment)');
    ok(calls.every(c => c.path === '/token' || c.path.startsWith('/v1/projects/demo-office/')), 'talks only to the office project – never to a church’s own project');
    const all = JSON.stringify(Object.keys(DB).filter(k => !/^(churches|reports)\//.test(k)).map(k => DB[k]));
    ok(!/@|abcdefghij|2026-05-10|2026-11-29/.test(all), 'nothing it writes holds an email address, proof string or date');
    ok(/Confirmed churches: 2\n/.test(r.stdout) && /Reports read: 1 · dashboard rows written: 2 · removed: 1 · this month written: 1 · parts of the app written: 2 · removed: 1/.test(r.stdout), 'the log says how much work was done');
    ok(!/Live|paying|people on the app/i.test(r.stdout) && !/Failures/.test(r.stdout), '… and no church’s own figures (changed on purpose, 24 Dec 2026)');
    ok(calls.some(c => c.asks) && !calls.some(c => /\/documents\/churches(\/|$)/.test(c.path)), 'it asks for the confirmed churches only, and never reads the whole list');
    ok(!/@|Grace|Hope|Durban|grace-church|hope-church|2026-/.test(r.stdout), 'the public log has no names, places, project ids, emails or dates');

    console.log('A second run the same day');
    calls.length = 0; r = await runRobot();
    ok(!r.err && !calls.some(c => c.method !== 'GET' && c.path !== '/token'), 'changes nothing');


    console.log('Only the churches the owner has confirmed');
    reset();
    DB['churches/new-church-ij34'] = church('New Church', '2026-05-10T09:00:00Z', { verified: undefined }); delete DB['churches/new-church-ij34'].verified;
    DB['churches/word-church-kl56'] = church('Word Church', '2026-05-10T09:00:00Z', { verified: 'true' });
    DB['reports/new-church-ij34'] = report({ members_on_app: 97531, modules_enabled: ['library'], country: 'Kenya' });
    DB['reports/word-church-kl56'] = report({ members_on_app: 86420 });
    DB['counts/new-church-ij34'] = { church: 'New Church', setup_status: 'live' };   // from when every church was counted
    r = await runRobot();
    ok(!r.err && /Confirmed churches: 2\n/.test(r.stdout) && !DB['counts/new-church-ij34'] && !DB['counts/word-church-kl56'] && DB['counts/grace-church-ab12'], 'a registration that is not confirmed gets no row, and a row it had is removed');
    ok(DB['monthly/2026-11'].churches_live === 1 && DB['monthly/2026-11'].members_on_app === 40 && !DB['modules/library'], '… and it is in no total and no part of the app');
    DB['churches/grace-church-ab12'].verified = false; r = await runRobot();
    ok(!r.err && !DB['counts/grace-church-ab12'] && DB['monthly/2026-11'].churches_live === 0, 'when the owner takes the tick away, its row goes at the next run');

    console.log('One record that fails does not stop the rest');
    reset(); ODD = true;
    FAIL = { 'counts/grace-church-ab12': {}, 'counts/gone-church-ef56': { code: 503, status: 'UNAVAILABLE' }, 'modules/people': {} };
    r = await runRobot();
    ok(r.err && r.err.code === 1, 'the run ends red (exit code 1)');
    ok(DB['counts/hope-church-cd34'] && !DB['counts/grace-church-ab12'] && DB['monthly/2026-11'].churches_live === 1 && DB['modules/rosters'] && !DB['modules/old-part'], 'the other churches’ rows, this month and the other parts are still written, and old rows still removed');
    ok(/Prayer circle: no cards approved yet/.test(r.stdout), '… and the prayer circle still has its run');
    ok(/Failures: 4 \(/.test(r.stdout) && /HTTP 400 INVALID_ARGUMENT/.test(r.stdout) && /HTTP 503 UNAVAILABLE/.test(r.stdout) && /a record whose name cannot be read/.test(r.stdout), 'the log counts the failures: Google’s number and status word');
    ok(!/Invalid value|@|Grace|Hope|Durban|grace-church|hope-church|gone-church|2026-|fields|120|E0%A4/.test(r.stdout), '… and never its message, which can repeat what was being written');
    FAIL = {}; ODD = false; r = await runRobot();
    ok(!r.err && DB['counts/grace-church-ab12'] && DB['modules/people'], 'the next run writes what was missing');

    console.log('Without the list of the app’s own parts');
    const os = require('os'), fs = require('fs'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'office-robot-'));
    const without = async (what) => {   // the robot is started with js/access.js replaced
      const f = path.join(dir, 'pre.js');
      fs.writeFileSync(f, "const M = require('module'), load = M._load; M._load = function (p) { if (/js\\/access\\.js$/.test(p)) { " + what + " } return load.apply(this, arguments); };");
      return runRobot({ NODE_OPTIONS: '--require ' + f });
    };
    for (const [name, what] of [['it cannot be loaded', "throw new Error('no such file');"], ['it is empty', 'return { APPS: [], PARTS: [] };']]) {
      reset(); r = await without(what);
      ok(r.err && r.err.code === 1 && /no parts were counted/.test(r.stdout) && !DB['modules/people'] && DB['counts/grace-church-ab12'] && DB['monthly/2026-11'], name + ': no parts are counted, the log says so and the run ends red; the churches’ rows are still written');
      ok(!!DB['modules/old-part'], '… and the rows of the last good run stay as they are');
    }
    fs.rmSync(dir, { recursive: true, force: true });

    console.log('The prayer circle: a run against the office');
    reset(); calls.length = 0;
    r = await runRobot();
    ok(!r.err && /no cards approved yet/.test(r.stdout) && !calls.some(c => /\/(cards|turns|rounds)/.test(c.path)) && !Object.keys(DB).some(k => /^(turns|rounds)\//.test(k)), 'while nothing is approved it does nothing – it does not even read the cards');
    const seedCircle = () => {
      Object.keys(PIDS).forEach(k => { DB['churches/' + PIDS[k]] = church(NAMES[k], '2026-05-10T09:00:00Z'); });
      ['a', 'b', 'c'].forEach(k => { DB['cards/' + PIDS[k]] = sentDoc(k); DB['approved/' + PIDS[k]] = apprDoc(k); });
      DB['cards/' + PIDS.d] = sentDoc('d', { card: pcard('d', { discreet: true, title: '', place: '' }), photo: '' });
      DB['approved/' + PIDS.d] = apprDoc('d', { card: pcard('d', { discreet: true, title: 'Quiet Church' }) });   // even if a name slipped into an approved hidden card
      DB['cards/' + PIDS.e] = sentDoc('e', { wait: true });
    };
    seedCircle(); calls.length = 0;
    r = await runRobot();
    const turnsNow = () => { const o = {}; Object.keys(DB).filter(k => k.startsWith('turns/')).forEach(k => { o[k.slice(6)] = DB[k]; }); return o; };
    let tn = turnsNow();
    ok(!r.err && Object.keys(tn).length === 5 && Object.values(tn).every(t => Object.keys(t.weeks).join() === '2026-11-30,2026-12-07'), 'writes each church’s record (named by its key) for this Monday and next');
    ok(Object.keys(DB).filter(k => k.startsWith('rounds/')).length === 5, '… and each church’s true record of what it was shown');
    const dumped = JSON.stringify(tn);
    ok(!Object.values(PIDS).some(id => dumped.includes(id)) && !dumped.includes('Quiet Church'), 'no project id, and no hidden church’s name, in any record a church fetches');
    const out = r.stdout;
    ok(/Prayer circle: cards approved: 4 · going out: 4 · churches given cards: 5/.test(out), 'the log gives counts');
    ok(![].concat(Object.values(PIDS), Object.values(NAMES), Object.values(CIDS), Object.values(KEYS), ['Rain for', 'Durban']).some(x => out.includes(x)), 'the log has no church name, project id, circle id, key or prayer point');
    calls.length = 0; r = await runRobot();
    ok(!r.err && !calls.some(c => c.method !== 'GET' && c.path !== '/token'), 'a second run the same day writes nothing');
    ok(!calls.some(c => /\/rounds\//.test(c.path)), '… and does not even read the rounds');
    // Twice on one day, with a card going hidden in between (Architect's read F2): the date is the same, the fingerprint is not
    const morning = turnsNow(), hopeSent = DB['cards/' + PIDS.b];
    const givenHope = Object.keys(morning).filter(k => Object.values(morning[k].weeks).some(c => c.id === CIDS.b));
    DB['cards/' + PIDS.b] = sentDoc('b', { card: pcard('b', { discreet: true, title: '', place: '', where: null }), photo: '', wait: true });
    r = await runRobot(); let later = turnsNow();
    ok(!r.err && givenHope.length && givenHope.every(k => later[k].madeAt === morning[k].madeAt && later[k].sig !== morning[k].sig && !JSON.stringify(later[k]).includes('Hope Church')),
      'two runs on one day, a card gone hidden between them: the second record has another fingerprint, so a church that fetched in the morning copies it again');
    ok(Object.keys(morning).filter(k => !givenHope.includes(k)).every(k => later[k].sig === morning[k].sig), '… and a record that did not change keeps its own');
    DB['cards/' + PIDS.b] = hopeSent; r = await runRobot(); later = turnsNow();
    ok(givenHope.every(k => later[k].sig === morning[k].sig), '… put back as it was: the first fingerprint again');
    const before = turnsNow(), thisWeekOf = (key) => before[key].weeks['2026-11-30'].id;
    // The next day: Grace takes its card out, Hope goes hidden, Third removes its photo and sends new prayer points (waiting)
    DB['cards/' + PIDS.a] = sentDoc('a', { out: true, wait: true });
    DB['cards/' + PIDS.b] = sentDoc('b', { card: pcard('b', { discreet: true, title: '', place: '', where: null }), photo: '', wait: true });
    DB['cards/' + PIDS.c] = sentDoc('c', { card: pcard('c', { points: ['A new point, not checked yet'] }), photo: '', wait: true });
    calls.length = 0; r = await runRobot({ TODAY: '2026-12-01' });
    tn = turnsNow();
    const every = [].concat(...Object.values(tn).map(t => Object.values(t.weeks)));
    ok(!every.some(c => c.id === CIDS.a), 'a card taken out of the circle leaves every record – without waiting for the owner');
    const hope = every.filter(c => c.id === CIDS.b);
    ok(hope.length && hope.every(c => c.discreet && c.title === '' && c.place === '' && c.photo === '' && c.where === null), 'a card gone hidden goes out hidden at once');
    const third = every.filter(c => c.id === CIDS.c);
    ok(third.length && third.every(c => c.photo === '' && c.points[0] === 'Rain for the farms c'), 'a removed photo is removed; the new, unchecked prayer points do not go out – the last approved ones do');
    const keptSame = Object.keys(before).filter(k => thisWeekOf(k) !== CIDS.a);
    ok(keptSame.length && keptSame.every(k => tn[k].weeks['2026-11-30'].id === thisWeekOf(k)), 'this week’s church is not swapped mid-week');
    const swapped = Object.keys(before).filter(k => thisWeekOf(k) === CIDS.a);
    ok(swapped.every(k => tn[k].weeks['2026-11-30'] && tn[k].weeks['2026-11-30'].id !== CIDS.a), '… unless its card was taken out: then it is replaced');
    ok(calls.filter(c => c.method === 'GET' && /\/rounds\//.test(c.path)).length <= Object.keys(before).filter(k => thisWeekOf(k) === CIDS.a || before[k].weeks['2026-12-07'].id === CIDS.a).length, 'rounds are read only for churches whose card had to be replaced');
    ok(!calls.some(c => c.method !== 'GET' && /\/(approved|cards|cardChecks|churches)\//.test(c.path)), 'it never changes a church’s card, an approval or what a church was told');
    // A church's card is removed from the office: its record goes
    delete DB['cards/' + PIDS.e];
    r = await runRobot({ TODAY: '2026-12-01' });
    ok(!DB['turns/' + KEYS.e], 'when a church’s card is removed from the office, the record it fetched goes too');

    console.log('The prayer circle: failures, and churches that are not confirmed');
    reset(); seedCircle();
    FAIL = { ['rounds/' + PIDS.a]: {}, ['turns/' + KEYS.b]: { code: 503, status: 'UNAVAILABLE' }, 'counts/grace-church-ab12': {} };
    r = await runRobot(); tn = turnsNow();
    ok(r.err && r.err.code === 1 && Object.keys(tn).sort().join() === [KEYS.c, KEYS.d, KEYS.e].join(), 'a church whose true record could not be read or written gets no new record this run; the others do, and the run ends red');
    ok(/Prayer circle: records written: 3/.test(r.stdout) && ![].concat(Object.values(PIDS), Object.values(NAMES), Object.values(CIDS), Object.values(KEYS), ['Rain for', 'Durban', 'Invalid value']).some(x => r.stdout.includes(x)), 'the log says how much was done and never what was in it');
    FAIL = {}; r = await runRobot(); tn = turnsNow();
    ok(!r.err && Object.keys(tn).length === 5, 'the next run gives every church its record');
    DB['churches/' + PIDS.b].verified = false; r = await runRobot(); tn = turnsNow();
    ok(!r.err && !tn[KEYS.b] && Object.keys(tn).length === 4 && !JSON.stringify(tn).includes(CIDS.b), 'a church no longer confirmed: its record goes, and its card leaves every other church’s');
    Object.values(PIDS).forEach(id => { DB['churches/' + id].verified = false; }); r = await runRobot();
    ok(!r.err && !Object.keys(turnsNow()).length, '… and with nobody confirmed no record is left');
    // The write that fails when the round could be read
    reset(); seedCircle(); onlyWrites = true; FAIL = { ['rounds/' + PIDS.a]: {} };
    r = await runRobot(); tn = turnsNow(); onlyWrites = false;
    ok(r.err && !tn[KEYS.a] && Object.keys(tn).length === 4 && !DB['rounds/' + PIDS.a], 'its true record refused only when written: still no new record for that church');

    console.log('Answers to prayer: with none, nothing is new');
    reset(); seedCircle(); r = await runRobot();
    const sigs = Object.fromEntries(Object.keys(turnsNow()).map(k => [k, turnsNow()[k].sig]));
    ok(Object.values(turnsNow()).every(t => Object.keys(t).sort().join() === 'count,madeAt,need,sig,weeks') && Object.values(DB).every(d => !d.got), 'with no answers, a church’s record holds exactly what it always did');
    ok(Object.keys(PIDS).every(k => { const x = DB['rounds/' + PIDS[k]], e = (x.log || {})['2026-11-30'], c = turnsNow()[KEYS[k]].weeks['2026-11-30'];
      return Object.keys(x).sort().join() === 'from,last,log,seen,since' && JSON.stringify(Object.keys(x.log)) === '["2026-11-30"]' && e.c === c.id && e.v === '2026-11-20' && e.h === c.discreet; }), '… and its true record gains only this week’s entry: which card, of which date, hidden or not');
    ok(/Answers to prayer: waiting: 0 · sent back: 0 · held back: 0 · going out: 0 · given this run: 0 · taken down: 0 · marked: 0 · deleted: 0/.test(r.stdout), 'the log says so, in counts');
    // Midweek: a hidden church shows its name – this week's entry is put right without reading the record
    reset(); seedCircle(); DB['rounds/' + PIDS.b] = { seen: { [CIDS.a]: '2026-11-23', [CIDS.c]: '2026-11-16' }, last: CIDS.a, since: '2026-11-16', from: '2026-11-09' }; await runRobot();   // Quiet Church's card is the one Hope Church has not seen
    DB['cards/' + PIDS.d] = sentDoc('d', { v: '2026-12-02' }); DB['approved/' + PIDS.d] = apprDoc('d', { v: '2026-12-02' });
    const hasD = Object.keys(PIDS).filter(k => turnsNow()[KEYS[k]].weeks['2026-11-30'].id === CIDS.d), was = JSON.parse(JSON.stringify(DB));
    calls.length = 0; r = await runRobot({ TODAY: '2026-12-02' });
    ok(!r.err && hasD.length && !calls.some(c => c.method === 'GET' && /\/rounds\//.test(c.path)) && Object.keys(PIDS).every(k => {
      const x = DB['rounds/' + PIDS[k]], y = JSON.parse(JSON.stringify(was['rounds/' + PIDS[k]]));
      if (hasD.includes(k)) Object.assign(y.log['2026-11-30'], { h: false, v2: '2026-12-02' });
      return JSON.stringify(enc(x)) === JSON.stringify(enc(y)); }), 'a hidden church’s name goes out on a Wednesday: this week’s entry says so at every church that holds its card, nothing else in the record changes, and no record is read');
    calls.length = 0; r = await runRobot({ TODAY: '2026-12-02' });
    ok(!r.err && !calls.some(c => c.method !== 'GET' && c.path !== '/token'), '… once');

    console.log('Answers to prayer: from the church, through the robot, to the churches that prayed');
    // Four churches' cards, each shown by hand: a church's true record says it was given Grace's card with this request in October
    const AT = '2026-11-25T08:00:00Z', tid = (k, v, i) => PIDS[k] + '_' + (v || '2026-10-13') + '_' + (i || 0), TID = tid('a');
    const thank = (k, x) => Object.assign({ pid: PIDS[k], v: '2026-10-13', i: 0, state: 'yes', point: 'A new roof for the hall', thanks: 'It is on!', on: '2026-10-13', wait: false, ok: true, why: '', okAt: '2026-11-26T08:00:00Z', by: 'owner@example.org', sentAt: AT, seen: AT }, x || {});
    const oct = (k, h) => ({ '2026-10-19': { c: CIDS[k], v: '2026-10-13', h: !!h } });
    const seedThanks = (list) => { reset(); seedCircle(); ['b', 'c', 'd'].forEach(k => { DB['rounds/' + PIDS[k]] = { seen: { [CIDS.a]: '2026-10-19' }, last: CIDS.a, since: '2026-10-19', from: '2026-10-12', log: oct('a', k === 'd') }; }); Object.assign(DB, list || { ['thanks/' + TID]: thank('a') }); };
    const holding = () => Object.keys(KEYS).filter(k => ((DB['turns/' + KEYS[k]] || {}).thanks || []).length).join('');
    const got = () => Object.keys(PIDS).filter(k => ((DB['rounds/' + PIDS[k]] || {}).got || {})[TID]).join('');
    const quiet = (t) => ![].concat(Object.values(PIDS), Object.values(NAMES), Object.values(CIDS), Object.values(KEYS), ['Rain for', 'Durban', 'roof', 'It is on', '2026-', 'Invalid value', 'stored version']).some(x => t.includes(x));
    seedThanks(); calls.length = 0; r = await runRobot();
    ok(!r.err && holding() === 'bcd' && !turnsNow()[KEYS.e].thanks && got() === 'bcd', 'on the first run of the week a checked answer goes to the churches that prayed for it, and to no other');
    const th = DB['thanks/' + TID], itB = DB['turns/' + KEYS.b].thanks[0], itD = DB['turns/' + KEYS.d].thanks[0];
    ok(th.went === '2026-11-30' && th.n === 3 && th.nm === true && JSON.stringify(Object.assign({}, th, { went: undefined, n: undefined, nm: undefined })) === JSON.stringify(thank('a')), 'then went, n and nm are written on the answer – and nothing else of it changes');
    const wrote = calls.filter(c => c.method === 'PATCH').map(c => c.path.replace(/.*documents\//, '').split('/')[0]).filter(c => ['rounds', 'turns', 'thanks'].includes(c));
    ok(wrote.lastIndexOf('rounds') < wrote.indexOf('turns') && wrote.lastIndexOf('turns') < wrote.indexOf('thanks'), 'in that order: the true records, what the churches fetch, and last the answer');
    ok(itB.title === 'Grace Church' && itB.week === '2026-10-19' && itB.from === '2026-11-30' && itB.id === R.itemId(ROBOT_SECRET, KEYS.b, TID) && itD.id === crypto.createHmac('sha256', ROBOT_SECRET).update(KEYS.d + '\n' + TID).digest('hex').slice(0, 12) && itD.discreet && itD.title === '' && itD.place === '' && itD.id !== itB.id, 'with the church’s name where it was seen, in hidden form where it was not; another id at each church');
    // Everyone at a receiving church can know its fetch key; a hidden church's project id, a day and the number of a point can be guessed
    const tries = guesses([KEYS.d, PIDS.a, '2026-10-13', '0']);
    ok(crypto.createHmac('sha256', KEYS.d).update(TID).digest('hex').slice(0, 12) !== itD.id && tries.size > 1000 && tries.has(crypto.createHmac('sha256', KEYS.d).update(TID).digest('hex').slice(0, 12)) && !tries.has(itD.id),
      'a church that has its own key and guesses who sent it, the card’s day and the point can’t make the id, so it can’t test the guess');
    ok(![r.stdout, JSON.stringify(DB)].some(t => [ROBOT_SECRET, crypto.createHash('sha256').update(JSON.parse(KEY).private_key).digest('base64'), 'PRIVATE KEY'].some(x => t.includes(x))), 'the robot’s secret is in no record and not in the log');
    ok(Object.values(turnsNow()).filter(t => t.thanks).every(t => /^[0-9a-f]{12}$/.test(t.tsig)) && Object.keys(sigs).every(k => /^[0-9a-f]{12}$/.test(turnsNow()[k].sig)), 'tsig, a fingerprint of the answers, beside sig');
    ok(![TID, PIDS.a, CIDS.a, '2026-10-13', '2026-11-25', '2026-11-26'].some(x => JSON.stringify(Object.values(turnsNow()).map(t => t.thanks || [])).includes(x)), 'no project id, circle id or date of the card, and not when it was sent or checked, in what a church is given');
    ok(/given this run: 3 · taken down: 0 · marked: 1 · deleted: 0/.test(r.stdout) && quiet(r.stdout), 'the log says how many, and no name, id, key, prayer point or thank-you line');
    const plainRun = turnsNow(); seedThanks({}); await runRobot();
    ok(Object.keys(plainRun).every(k => turnsNow()[k].sig === plainRun[k].sig && turnsNow()[k].madeAt === plainRun[k].madeAt), 'sig and madeAt are the same with answers and without: an older copy of the app notices nothing');
    seedThanks(); await runRobot(); calls.length = 0; r = await runRobot();
    ok(!r.err && !calls.some(c => c.method !== 'GET' && c.path !== '/token') && !calls.some(c => /\/rounds\//.test(c.path)), 'a second run writes nothing and reads no true record');
    // A new service-account key: here the same key written another way, so that it still signs in. The ids change with it
    const newKey = JSON.stringify(Object.assign(JSON.parse(KEY), { private_key: privateKey.export({ type: 'pkcs1', format: 'pem' }) })), idWas = DB['turns/' + KEYS.b].thanks[0].id;
    r = await runRobot({ OFFICE_KEY: newKey, TODAY: '2026-12-01' }); const between = holding();
    r = await runRobot({ OFFICE_KEY: newKey, TODAY: '2026-12-07' });
    ok(!r.err && between === '' && holding() === 'bcd' && DB['turns/' + KEYS.b].thanks.length === 1 && DB['turns/' + KEYS.b].thanks[0].id !== idWas && DB['turns/' + KEYS.b].thanks[0].from === '2026-11-30' && DB['thanks/' + TID].went === '2026-11-30' && DB['thanks/' + TID].n === 3,
      'a new service-account key: the answers leave the churches’ records until the next Monday’s full run, which puts them back – once, under a new id, as given on their own Monday');

    console.log('Answers to prayer: what does not go out');
    seedThanks({ ['thanks/' + TID]: thank('a', { wait: true }), ['thanks/' + tid('a', '', 1)]: thank('a', { i: 1, ok: false, why: 'No names, please' }), ['thanks/' + tid('b')]: thank('b', { sentAt: '2026-11-27T08:00:00Z' }), ['thanks/' + tid('c')]: thank('c', { thanks: 'Phone 031 555 01 23' }) });
    r = await runRobot();
    ok(!r.err && holding() === '' && !Object.keys(DB).some(k => /^thanks\//.test(k) && DB[k].went) && /waiting: 1 · sent back: 1 · held back: 2/.test(r.stdout), 'one that waits, one sent back, one changed since it was checked, one with a phone number');
    seedThanks({}); await runRobot(); DB['thanks/' + TID] = thank('a'); r = await runRobot({ TODAY: '2026-12-01' });
    ok(!r.err && holding() === '' && !DB['thanks/' + TID].went, 'checked after the week’s first run: not on a later day of that week');
    r = await runRobot({ TODAY: '2026-12-07' });
    ok(!r.err && holding() === 'bcd' && DB['thanks/' + TID].went === '2026-12-07', '… but on the next Monday');
    seedThanks(); FAIL = { ['rounds/' + PIDS.e]: { code: 503, status: 'UNAVAILABLE' } }; r = await runRobot();
    ok(r.err && holding() === '' && !DB['thanks/' + TID].went, 'when one church’s true record can’t be read, no new answer goes out that day');
    FAIL = {}; await runRobot({ TODAY: '2026-12-01' }); r = await runRobot({ TODAY: '2026-12-07' });
    ok(!r.err && holding() === 'bcd', '… and the next full run gives it');

    console.log('Answers to prayer: a run that stops half-way');
    const weekLater = async (msg) => {
      FAIL = {}; onlyWrites = false; r = await runRobot({ TODAY: '2026-12-01' }); const tue = holding(); await runRobot({ TODAY: '2026-12-07' });
      ok(holding() === 'bcd' && ['b', 'c', 'd'].every(k => { const t = DB['turns/' + KEYS[k]].thanks; return t.length === 1; }) && DB['thanks/' + TID].n === 3, msg);
      return tue;
    };
    onlyWrites = true; seedThanks(); FAIL = Object.fromEntries(Object.values(KEYS).map(k => ['turns/' + k, { code: 503, status: 'UNAVAILABLE' }])); r = await runRobot(); FAIL['thanks/' + TID] = {};
    // … as if it had stopped there: nothing after the true records
    delete DB['thanks/' + TID].went; delete DB['thanks/' + TID].n; delete DB['thanks/' + TID].nm;
    ok(r.err && got() === 'bcd' && holding() === '', 'stopped after the true records: no church has it yet');
    ok(await weekLater('… the next runs give every receiver the answer, once') === 'bcd' && DB['turns/' + KEYS.b].thanks[0].from === '2026-11-30', '… the very next day already, dated the Monday it was given');
    seedThanks(); onlyWrites = true; FAIL = { ['thanks/' + TID]: { code: 503, status: 'UNAVAILABLE' } }; r = await runRobot();
    ok(r.err && holding() === 'bcd' && !DB['thanks/' + TID].went, 'stopped before the answer was marked: the churches have it');
    ok(await weekLater('… it stays, is marked by the next full run, and nobody is given it twice') === 'bcd' && DB['rounds/' + PIDS.b].got[TID].w === '2026-11-30' && DB['thanks/' + TID].went === '2026-12-07', '… its own Monday stays the one it was given');
    seedThanks(); onlyWrites = true; FAIL = { ['rounds/' + PIDS.b]: {} }; r = await runRobot();
    ok(r.err && holding() === 'cd' && !DB['thanks/' + TID].went, 'one church’s true record could not be written: that church has nothing yet, and the answer is not marked');
    await weekLater('… it is given it at the next full run');
    FAIL = {}; onlyWrites = false;
    // The church takes the answer back, or sends it again, while the robot is at work
    seedThanks(); beforeWrite = (p) => { if (/^turns\//.test(p)) delete DB['thanks/' + TID]; }; r = await runRobot(); beforeWrite = null;
    ok(!r.err && !DB['thanks/' + TID] && /marked: 0/.test(r.stdout), 'taken back while the robot is at work: the robot does not make the record again');
    seedThanks(); beforeWrite = (p) => { if (/^turns\//.test(p)) DB['thanks/' + TID] = { pid: PIDS.a, v: '2026-10-13', i: 0, state: 'yes', point: 'A new roof for the hall', thanks: 'Changed', on: '2026-10-13', wait: true, sentAt: '2026-11-30T07:00:00Z' }; };
    r = await runRobot(); beforeWrite = null;
    ok(!r.err && !('went' in DB['thanks/' + TID]) && DB['thanks/' + TID].wait === true, '… sent again meanwhile: the new record is left alone and waits');
    r = await runRobot({ TODAY: '2026-12-01' });
    ok(!r.err && holding() === '', '… and the old words are gone the next day');

    console.log('Answers to prayer: taking down never waits, and reads no true record');
    const down = async (name, change, left) => {
      seedThanks(); await runRobot(); change(); calls.length = 0; r = await runRobot({ TODAY: '2026-12-01' });
      ok(!r.err && holding() === (left || '') && Object.values(turnsNow()).every(t => t.thanks || !('tsig' in t)) && quiet(r.stdout), name);
      return calls.filter(c => c.method === 'GET' && /\/rounds\//.test(c.path)).length;
    };
    ok(await down('an answer taken back is gone from every church’s record the next day', () => { delete DB['thanks/' + TID]; }) === 0, '… without reading one true record');
    ok(await down('a church gone hidden, whose name was out with the answer', () => { DB['cards/' + PIDS.a] = sentDoc('a', { card: pcard('a', { discreet: true, title: '', place: '', where: null }), photo: '', wait: true }); }) === 0, '… the same');
    await down('a church out of the circle', () => { DB['cards/' + PIDS.a] = sentDoc('a', { out: true, wait: true }); });
    ok(!!DB['thanks/' + TID], '… its answer stays in the office, not shown');
    await down('a church no longer confirmed', () => { DB['churches/' + PIDS.a].verified = false; });
    ok(!!DB['thanks/' + TID], '… the same');
    await down('a church whose card was removed', () => { ['cards', 'approved', 'cardChecks'].forEach(c => { delete DB[c + '/' + PIDS.a]; }); });
    ok(!DB['thanks/' + TID] && /deleted: 1/.test(r.stdout), '… and its answers are deleted from the office');
    await down('all answers deleted by hand in the console', () => { Object.keys(DB).filter(k => /^thanks\//.test(k)).forEach(k => { delete DB[k]; }); });
    seedThanks(); await runRobot(); delete DB['thanks/' + TID];
    const given = DB['turns/' + KEYS.b].weeks, whose = Object.keys(CIDS).find(k => CIDS[k] === given['2026-11-30'].id);   // the card Hope Church has this week is taken out: another must be picked, so its true record is needed
    DB['cards/' + PIDS[whose]] = sentDoc(whose, { out: true, wait: true }); FAIL = { ['rounds/' + PIDS.b]: { code: 503, status: 'UNAVAILABLE' } }; r = await runRobot({ TODAY: '2026-12-01' });
    ok(r.err && holding() === '' && JSON.stringify(enc(DB['turns/' + KEYS.b].weeks)) === JSON.stringify(enc(given)) && !('id' in DB['turns/' + KEYS.b]), 'also at a church whose true record can’t be read that day, so that it gets no new record');
    FAIL = {};
    // The last church leaves: no card is approved any more, and an answer is still there
    reset(); DB['thanks/' + TID] = thank('a'); r = await runRobot();
    ok(!r.err && !DB['thanks/' + TID], 'no approved card left at all: an answer whose church has no card is still deleted');

    console.log('Answers to prayer: how long');
    seedThanks(); await runRobot();
    for (const d of ['2026-12-07', '2026-12-14', '2026-12-21']) await runRobot({ TODAY: d });
    ok(holding() === 'bcd' && DB['turns/' + KEYS.b].thanks[0].from === '2026-11-30', 'for four Mondays it is in the record');
    await runRobot({ TODAY: '2026-12-28' });
    ok(holding() === '' && !!DB['thanks/' + TID], 'on the fifth it is not; the office still has it');
    await runRobot({ TODAY: '2027-01-03' }); const still = !!DB['thanks/' + TID]; await runRobot({ TODAY: '2027-01-04' });
    ok(still && !DB['thanks/' + TID], 'five weeks after it went out it is deleted');
    // … but not when the church sends it again between the robot's reading and its delete
    seedThanks(); await runRobot(); const anew = thank('a', { thanks: 'Changed', wait: true, sentAt: '2027-01-04T07:00:00Z' }); ['ok', 'why', 'okAt', 'by', 'seen'].forEach(k => { delete anew[k]; }); let asked = 0;
    beforeWrite = (p, method) => { if (p === 'thanks/' + TID && method === 'DELETE') { asked++; DB[p] = JSON.parse(JSON.stringify(anew)); } }; r = await runRobot({ TODAY: '2027-01-04' }); beforeWrite = null;
    ok(!r.err && asked === 1 && JSON.stringify(DB['thanks/' + TID]) === JSON.stringify(anew) && /deleted: 0/.test(r.stdout), 'about to be deleted, and sent again by the church at that very moment: the new record is left alone');
    seedThanks({ ['thanks/' + TID]: thank('a', { wait: true }) }); await runRobot({ TODAY: '2027-06-12' }); const waits = !!DB['thanks/' + TID]; await runRobot({ TODAY: '2027-06-13' });
    ok(waits && !DB['thanks/' + TID], 'one that never went out: 200 days after it was sent');
    // Two churches, one of them out of the circle: the other has no card to be given, but what it was shown still counts
    reset(); ['a', 'b'].forEach(k => { DB['cards/' + PIDS[k]] = sentDoc(k); DB['approved/' + PIDS[k]] = apprDoc(k); DB['churches/' + PIDS[k]] = church(NAMES[k], '2026-05-10T09:00:00Z'); });
    DB['cards/' + PIDS.b] = sentDoc('b', { out: true }); DB['rounds/' + PIDS.b] = { seen: {}, log: oct('a') }; DB['thanks/' + TID] = thank('a'); r = await runRobot();
    ok(!r.err && holding() === 'b', 'a circle of two, one of them out: it is still given the answer to what it prayed for');

    console.log('When something is wrong');
    r = await runRobot({ OFFICE_KEY: '' });
    ok(r.err && /OFFICE_KEY is missing/.test(r.stdout), 'no key → says so plainly');
    const wrong = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' });
    r = await runRobot({ OFFICE_KEY: JSON.stringify(Object.assign(JSON.parse(KEY), { private_key: wrong })) });
    ok(r.err && /couldn’t sign in to the office/.test(r.stdout) && !/PRIVATE KEY|robot@/.test(r.stdout), 'a wrong key → a plain message, and the key is never printed');
    const said = R.hide('Document "projects/office-1/databases/(default)/documents/turns/' + 'k'.repeat(32) + '" is too large; projects/office-1/databases/(default)/documents/rounds/grace-church-ab12 (amy@example.com)');
    ok(!/k{32}|grace-church|office-1|amy@/.test(said) && /documents\/<record>/.test(said), 'an error from the office never puts a church’s key, project id or an address in the log');
    ok(R.why(Object.assign(new Error('Grace Church is wrong'), { status: 400, word: 'INVALID_ARGUMENT' })) === 'HTTP 400 INVALID_ARGUMENT' && R.why(Object.assign(new Error('x'), { status: 500, word: 'Grace Church' })) === 'HTTP 500'
      && !/Grace/.test(R.why(new TypeError('cannot read Grace Church'))), 'an error is its number and Google’s status word, never a message');
  } finally {
    srv.close();
    console.log(fails ? '\n' + fails + ' FAILED' : '\nAll office robot tests passed');
    process.exit(fails ? 1 : 0);
  }
});
