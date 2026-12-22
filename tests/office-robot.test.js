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
  ok(R.circlePlan([], cards, [], {}, TODAY) === null, 'nothing approved yet → nothing to do');
  let p = R.circlePlan(approved, cards, [], {}, TODAY);
  ok(p.missing.length === 5 && !Object.keys(p.turns).length, 'the first time, every church’s round is needed first');
  const rounds = {}; p.missing.forEach(id => { rounds[id] = {}; });
  p = R.circlePlan(approved, cards, [], rounds, TODAY);
  ok(Object.keys(p.turns).length === 5 && p.count === 4 && p.given === 5, 'a record for every church that has sent a card – even one still waiting (E) – with the 4 approved cards going out');
  const all = JSON.stringify(p.turns);
  ok(!Object.values(PIDS).some(id => all.includes(id)), 'no project id anywhere in what churches fetch');
  ok(!all.includes('Quiet Church') && !all.includes('Rain for the farms e'), 'a hidden church’s name never goes out, nor a card that was never approved');
  ok(Object.values(p.turns).every(t => Object.keys(t.weeks).join() === '2026-11-30,2026-12-07'), 'this Monday and next for everyone');
  ok(!Object.values(p.turns.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA.weeks).some(c => c.id === CIDS.a), 'never a church’s own card');
  ok(p.turns[KEYS.a].need.length === 1 && p.turns[KEYS.a].need[0].id === CIDS.c && p.turns[KEYS.a].need[0].photo === '' && !p.turns[KEYS.c].need.length, 'the churches asking for help (without photos), never itself');
  ok(Object.keys(p.rounds).length === 5 && p.rounds[PIDS.a].seen[p.turns[KEYS.a].weeks['2026-11-30'].id] === '2026-11-30', 'each church’s true record is written');
  ok(Object.values(p.turns).every(t => /^[a-f0-9]{12}$/.test(t.sig)), 'each record carries a short fingerprint of what is in it (sig)');
  const again = R.circlePlan(approved, cards, Object.keys(p.turns).map(k => withId(p.turns[k], k)), rounds, '2026-12-01');
  ok(Object.keys(p.turns).every(k => again.turns[k].sig === p.turns[k].sig && again.turns[k].madeAt === TODAY), 'nothing changed the next day: the same fingerprint and the same date');
  const dup = R.circlePlan(approved, cards.concat([withId(sentDoc('a'), 'copycat-church-1')]), [], rounds, TODAY);
  ok(!dup.turns[KEYS.a], 'a fetch key claimed by two churches is given to neither');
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
    if (req.method === 'GET') return DB[p] ? send(200, docJSON(p)) : send(404, { error: { message: 'NOT_FOUND' } });   // one record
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


    console.log('The prayer circle: a run against the office');
    reset(); calls.length = 0;
    r = await runRobot();
    ok(!r.err && /no cards approved yet/.test(r.stdout) && !calls.some(c => /\/(cards|turns|rounds)/.test(c.path)) && !Object.keys(DB).some(k => /^(turns|rounds)\//.test(k)), 'while nothing is approved it does nothing – it does not even read the cards');
    const seedCircle = () => {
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

    console.log('When something is wrong');
    r = await runRobot({ OFFICE_KEY: '' });
    ok(r.err && /OFFICE_KEY is missing/.test(r.stdout), 'no key → says so plainly');
    const wrong = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' });
    r = await runRobot({ OFFICE_KEY: JSON.stringify(Object.assign(JSON.parse(KEY), { private_key: wrong })) });
    ok(r.err && /couldn’t sign in to the office/.test(r.stdout) && !/PRIVATE KEY|robot@/.test(r.stdout), 'a wrong key → a plain message, and the key is never printed');
    const said = R.hide('Document "projects/office-1/databases/(default)/documents/turns/' + 'k'.repeat(32) + '" is too large; projects/office-1/databases/(default)/documents/rounds/grace-church-ab12 (amy@example.com)');
    ok(!/k{32}|grace-church|office-1|amy@/.test(said) && /documents\/<record>/.test(said), 'an error from the office never puts a church’s key, project id or an address in the log');
  } finally {
    srv.close();
    console.log(fails ? '\n' + fails + ' FAILED' : '\nAll office robot tests passed');
    process.exit(fails ? 1 : 0);
  }
});
