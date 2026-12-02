// Run: node tests/office-robot.test.js – the office robot (robot/office.js): each church's dashboard row from the counts its app sends,
// this month's totals and the parts of the app, against stand-in Google servers. Made-up churches and addresses only.
const http = require('http'), crypto = require('crypto'), { execFile } = require('child_process'), path = require('path');
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ✓ ' : '  ✗ ') + msg); if (!cond) fails++; };
const R = require('../robot/office.js');
const Office = require('../office/office-rules.js');
const TODAY = '2026-11-30';

const church = (name, created, extra) => Object.assign({ name, country: 'South Africa', ownerEmail: 'amy@example.com', contactEmail: 'office@example.com', createdAt: created, reg: 'abcdefghij0123456789' }, extra || {});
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
  const shown = Office.modules(Object.values(p.modules), Object.values(p.counts));
  ok(shown.length === 2 && shown[0].module === 'people' && shown[0].enabled_pct === 100, 'the dashboard’s sums read the rows as they are');
}

// ---- stand-in Google servers: the token server checks the robot's signed note with the made-up key's public half ----
const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const KEY = JSON.stringify({ type: 'service_account', project_id: 'demo-office', client_email: 'robot@demo-office.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) });
const DB = {}, calls = [];
let grants = 0;
const enc = (v) => require('../robot/robot.js').toValue(v);
const docJSON = (p) => ({ name: 'projects/demo-office/databases/(default)/documents/' + p, fields: enc(DB[p]).mapValue.fields, updateTime: 'x' });
function reset() {
  Object.keys(DB).forEach(k => delete DB[k]); calls.length = 0;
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
    calls.push({ method: req.method, path: decodeURIComponent(u.pathname) });
    if (u.pathname === '/token') {
      const jwt = new URLSearchParams(body).get('assertion') || '', [h, c, s] = jwt.split('.');
      const good = s && crypto.createVerify('RSA-SHA256').update(h + '.' + c).verify(publicKey, Buffer.from(s, 'base64url'));
      const claim = good ? JSON.parse(Buffer.from(c, 'base64url')) : {};
      if (!good || claim.iss !== 'robot@demo-office.iam.gserviceaccount.com' || !/datastore/.test(claim.scope)) return send(400, { error: 'invalid_grant' });
      grants++; return send(200, { access_token: 'ACCESS', expires_in: 3600 });
    }
    if (req.headers.authorization !== 'Bearer ACCESS') return send(403, { error: { message: 'PERMISSION_DENIED' } });
    const m = u.pathname.match(/\/projects\/demo-office\/databases\/\(default\)\/documents\/(.*)$/);
    if (!m) return send(404, { error: { message: 'NOT_FOUND' } });
    const p = decodeURIComponent(m[1]);
    if (req.method === 'GET' && !p.includes('/')) {   // a collection, one at a time to test paging
      const all = Object.keys(DB).filter(k => k.startsWith(p + '/')).sort(), from = Number(u.searchParams.get('pageToken') || 0);
      const docs = all.slice(from, from + 1).map(docJSON);
      return send(200, Object.assign(docs.length ? { documents: docs } : {}, from + 1 < all.length ? { nextPageToken: String(from + 1) } : {}));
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
    ok(/Live: 1 · paying: 1 · people on the app: 40/.test(r.stdout), 'the log gives counts');
    ok(!/@|Grace|Hope|Durban|grace-church|hope-church|2026-/.test(r.stdout), 'the public log has no names, places, project ids, emails or dates');

    console.log('A second run the same day');
    calls.length = 0; r = await runRobot();
    ok(!r.err && !calls.some(c => c.method !== 'GET' && c.path !== '/token'), 'changes nothing');

    console.log('When something is wrong');
    r = await runRobot({ OFFICE_KEY: '' });
    ok(r.err && /OFFICE_KEY is missing/.test(r.stdout), 'no key → says so plainly');
    const wrong = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' });
    r = await runRobot({ OFFICE_KEY: JSON.stringify(Object.assign(JSON.parse(KEY), { private_key: wrong })) });
    ok(r.err && /couldn’t sign in to the office/.test(r.stdout) && !/PRIVATE KEY|robot@/.test(r.stdout), 'a wrong key → a plain message, and the key is never printed');
  } finally {
    srv.close();
    console.log(fails ? '\n' + fails + ' FAILED' : '\nAll office robot tests passed');
    process.exit(fails ? 1 : 0);
  }
});
