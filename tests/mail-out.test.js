// Run: node tests/mail-out.test.js – the robot that sends email to a group (robot/mail-out.js) against stand-in Google servers. The stand-in
// database keeps the rules for mailOut (the design, section 4.4): the robot changes only sent, fail, days, status and cur, makes nothing but the
// day's count, and reads nothing but the sends, the settings and that count. Nothing is really sent (FAKE_MAIL). Made-up people only.
// Each case prints what it cost: reads as Firestore charges them, and records written or deleted.
process.env.TZ = 'Africa/Johannesburg';
const http = require('http'), { execFile } = require('child_process'), path = require('path'), fs = require('fs'), os = require('os');
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ✓ ' : '  ✗ ') + msg); if (!cond) fails++; };
const same = (a, b, msg) => { const x = JSON.stringify(a), y = JSON.stringify(b); ok(x === y, msg + (x === y ? '' : '\n      got  ' + x + '\n      want ' + y)); };
const R = require('../robot/robot.js'), M = require('../robot/mail-out.js'), MailOut = require('../js/mailout.js'), StopLink = require('../js/stoplink.js'), I18n = require('../js/i18n.js');
require('../js/lang/st.js');
const DAY = 864e5, TUE = Date.UTC(2027, 2, 9, 8, 0);   // Tuesday 9 March 2027, 10:00 in South Africa

console.log('The robot’s own small decisions');
same([M.churchId('https://app.churchandtrellis.com/', 'church-hub-7ec02'), M.churchId('https://app.example.org/', 'st-example'), M.churchId('https://app.churchandtrellis.com', 'st-example')], ['', '', 'st-example'],
  'the link names the church only when the shared site would open another one');
ok(M.linksWork({ site: 'https://app.example.org/', id: '' }) && ['', undefined, 'http://app.example.org/', 'http://localhost/', 'app.example.org', 'https://'].every(s => !M.linksWork({ site: s, id: '' })), 'a site that isn’t https can carry no link');
{
  const g = (code, response, rc) => M.gmailStop({ code, response, responseCode: rc || (response ? +response.slice(0, 3) : undefined) });
  same([g('EENVELOPE', '550-5.4.5 Daily user sending limit exceeded.'), g('EMESSAGE', '421-4.7.0 Try again later, closing connection.'), g('EMESSAGE', '550-5.7.0 Email sending denied.'), g('EMESSAGE', '421-4.7.28 unusual rate')], ['day', 'day', 'day', 'day'], 'Gmail takes nothing more from this account: stop for the day');
  same([g('EAUTH', '535-5.7.8 Username and Password not accepted.'), g('EAUTH', '454 4.7.0 Too many login attempts'), g('EAUTH')], ['now', 'now', 'now'], 'the sign-in: stop this run');
  same([g('ETIMEDOUT'), g('ECONNECTION'), g('EDNS'), g('ESOCKET'), g('ECONNECTION', '421 4.4.5 Server busy')], Array(5).fill('line'), 'the connection: stop when the next one breaks too');
  same([g('EENVELOPE', '550-5.1.1 The email account that you tried to reach does not exist.'), g('EENVELOPE', '452-4.2.2 out of storage space'), g('EMESSAGE', '552-5.7.0 blocked because its content presents a potential security issue'), g('EENVELOPE'), M.gmailStop(null)], ['', '', '', '', ''], 'one person’s address, a full inbox, one email: only that email');
  const p = (response, rc) => M.passing({ code: 'EMESSAGE', response, responseCode: rc });
  same([p('451-4.3.0 Try later', 451), p('450 4.2.1 x', 450), p('452-4.2.2 x', 452), p('451 x'), p('552-5.7.0 x', 552), p('550 4 x', 550), p(''), M.passing(null)], [true, true, true, true, false, false, false, false], 'an answer that begins with 4 passes; one that begins with 5, or none, does not');
  const a = M.attachment({ name: '../Roster\r\nBcc: x.pdf', type: 'application/pdf\r\nX: y' }, 'c');
  ok(a.filename === '..-Roster Bcc: x.pdf' && a.contentType === 'application/octet-stream' && M.attachment({ name: '', type: 'application/pdf' }, 'c').filename === 'file' && M.attachment({ name: 'a', type: 'application/pdf' }, 'c').contentType === 'application/pdf', 'an attachment’s name is one line and holds no folder; its kind is a plain one');
}

// ---- stand-in Google servers, with the rules for mailOut ----
const DB = {}; let stamp = 0, READS = 0, WRITES = 0, asked = [], commits = [], RULES = true, DAY_OK = true, TROUBLE = null, onCommit = null;
const put = (p, data) => { DB[p] = { data: JSON.parse(JSON.stringify(data)), updateTime: 't' + (++stamp) }; };
const kids = (coll) => Object.keys(DB).filter(k => k.startsWith(coll + '/') && k.split('/').length === coll.split('/').length + 1);
const docJSON = (p) => ({ name: 'projects/demo-church/databases/(default)/documents/' + p, fields: R.toValue(DB[p].data).mapValue.fields, updateTime: DB[p].updateTime });
const err = (code, status) => Object.assign(new Error(status), { code, status });
const deny = () => err(403, 'PERMISSION_DENIED');
function mayWrite(p, before, after) {
  if (!RULES || !/^mailOut\//.test(p)) throw deny();
  if (!after) return;
  if (!before) { if (p !== 'mailOut/day' || !DAY_OK) throw deny(); return; }
  if (Object.keys(Object.assign({}, before, after)).some(k => JSON.stringify(before[k]) !== JSON.stringify(after[k]) && ['sent', 'fail', 'days', 'status', 'cur'].indexOf(k) < 0)) throw deny();
}
const srv = http.createServer((req, res) => {
  let body = ''; req.on('data', c => body += c); req.on('end', () => {
    const u = new URL(req.url, 'http://x'), send = (code, j) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(j)); };
    const no = (e) => send(e.code || 500, { error: { status: e.status || 'INTERNAL', message: 'denied for mailOut/s1 anna@example.org' } });
    if (u.pathname.endsWith('/accounts:signInWithPassword')) return send(200, { idToken: 'TOKEN' });
    if (req.headers.authorization !== 'Bearer TOKEN') return no(deny());
    if (u.pathname.endsWith(':runQuery')) {
      const q = JSON.parse(body).structuredQuery, f = q.where.fieldFilter, coll = q.from[0].collectionId, want = f.value.arrayValue.values.map(R.fromValue);
      asked.push('?' + coll + ' ' + f.field.fieldPath + ' ' + want.join());
      if (coll !== 'mailOut' || !RULES || q.from[0].allDescendants) return no(deny());
      const hits = kids(coll).filter(k => want.indexOf(DB[k].data[f.field.fieldPath]) >= 0);
      READS += Math.max(1, hits.length);
      return send(200, hits.length ? hits.map(k => ({ document: docJSON(k) })) : [{ readTime: 'x' }]);
    }
    if (u.pathname.endsWith(':commit')) {
      const writes = JSON.parse(body).writes, plan = [];
      if (onCommit) onCommit(writes);
      const t = TROUBLE && TROUBLE.when(writes) ? TROUBLE : null; if (t) { if (!t.always) TROUBLE = null; if (!t.after) return no(err(t.code || 503, t.status || 'UNAVAILABLE')); }
      try {
        writes.forEach(w => {
          const p = (w.update ? w.update.name : w.delete).split('/documents/')[1], cur = DB[p], d = w.currentDocument;
          if (d && ((d.exists === false && cur) || (d.updateTime && (!cur || cur.updateTime !== d.updateTime)))) throw err(400, 'FAILED_PRECONDITION');
          if (w.delete) { mayWrite(p, cur && cur.data, null); return plan.push([p, null]); }
          const next = Object.assign({}, cur ? cur.data : {}); w.updateMask.fieldPaths.forEach(k => { next[k] = R.fromValue(w.update.fields[k]); });
          mayWrite(p, cur && cur.data, next); plan.push([p, next]);
        });
      } catch (e) { return no(e); }
      WRITES += plan.length; commits.push(plan.map(x => (x[1] ? '' : '-') + x[0]));
      const out = plan.map(([p, next]) => { if (next) put(p, next); else delete DB[p]; return { updateTime: next ? DB[p].updateTime : 'gone' }; });
      return t ? no(err(503, 'UNAVAILABLE')) : send(200, { writeResults: out });   // after: written, the answer lost
    }
    const p = decodeURIComponent(u.pathname.split('/documents/')[1] || ''), list = p.split('/').length % 2 === 1;
    asked.push(p);
    if (!(p === 'settings/church' || /^mailOut\//.test(p)) || req.method !== 'GET') return no(deny());
    if (list) { const l = kids(p); READS += Math.max(1, l.length); return send(200, { documents: l.map(docJSON) }); }
    READS++; return DB[p] ? send(200, docJSON(p)) : no(err(404, 'NOT_FOUND'));
  });
});

// ---- a made-up church ----
const KEY = (n) => 'cons' + n + '.' + ('k' + n + 'xxxxxxxxxxxxxxxxxxxxxxxxx').slice(0, 24);
const person = (n, o) => Object.assign({ i: 'pers' + n, e: 'Someone' + n + '@example.org', n: 'Name' + n, k: KEY(n) }, o);
const people = (n, from) => Array.from({ length: n }, (_, i) => person(i + (from || 1)));
const OFFICE = 'office@example.org';
function reset(settings) {
  Object.keys(DB).forEach(k => delete DB[k]); RULES = true; DAY_OK = true; TROUBLE = null; onCommit = null;
  put('settings/church', Object.assign({ churchName: 'St Example’s', emailOffice: OFFICE }, settings)); put('mailOut/day', { days: {} });
}
/** A send as sending 3's Store makes it. */
function add(id, to, o, lists) {
  put('mailOut/' + id, Object.assign({ kind: 'group', subject: 'Easter camp', text: 'Dear {firstName},\n\n**Bring** a tent: https://camp.example.org/a_b_c', lang: 'en', group: { kind: 'care', id: 'grp1', name: 'Hillside' }, by: 'pastorX', byName: 'Pat Made-up',
    n: to.length, of: to.length, status: 'waiting', createdAt: '2027-03-09 08:00' }, o));
  (lists || MailOut.lists(to)).forEach((l, i) => put('mailOut/' + id + '/to/' + i, MailOut.listDoc(l)));
}
const hers = (o) => Object.assign({ rc: true, by: 'coordX', byName: 'Rose Made-up', group: { kind: 'serving', id: '', name: 'Everyone who serves' } }, o);
const S = (id) => (DB['mailOut/' + id] || {}).data, listsOf = (id) => kids('mailOut/' + id + '/to').length, today = (n) => ((DB['mailOut/day'] || { data: {} }).data.days || {})[n || '2027-03-09'];
const mailFile = path.join(os.tmpdir(), 'mail-out-' + process.pid + '.jsonl'), cfgPath = path.join(os.tmpdir(), 'mail-out-config-' + process.pid + '.js');
let mail = [], logs = [], port = 0;
/** One run. mail: what this run sent. */
function run(when, env, label) {
  const from = { r: READS, w: WRITES }; asked = []; commits = []; try { fs.unlinkSync(mailFile); } catch (e) {}
  return new Promise(resolve => execFile(process.execPath, [path.join(__dirname, '..', 'robot', 'mail-out.js')], {
    env: Object.assign({}, process.env, { ROBOT_EMAIL: 'robot@example.com', ROBOT_PASSWORD: 'secret', FAKE_MAIL: mailFile, FAKE_MAIL_REFUSE: '', FAKE_MAIL_SIGNIN: '', NOW: String(when), MAIL_PACE: '0', RUN_MINUTES: '', GITHUB_EVENT_NAME: '',
      GMAIL_USER: '', GMAIL_APP_PASSWORD: '', MAIL_FROM_NAME: '', SITE_URL: 'https://app.example.org/', AUTH_URL: 'http://127.0.0.1:' + port + '/v1', FS_URL: 'http://127.0.0.1:' + port + '/v1', FIREBASE_CONFIG_FILE: cfgPath }, env)
  }, (e, stdout, stderr) => {
    const text = fs.existsSync(mailFile) ? fs.readFileSync(mailFile, 'utf8') : '';
    mail = text.split('\n').filter(Boolean).map(l => JSON.parse(l)); logs.push(stdout + stderr);
    if (label) console.log('    · ' + label + ': ' + (READS - from.r) + ' reads, ' + (WRITES - from.w) + ' writes, ' + mail.length + ' emails');
    resolve({ code: e ? e.code : 0, out: stdout + stderr, reads: READS - from.r, writes: WRITES - from.w });
  }));
}
const to = () => mail.map(m => m.to), copies = () => mail.filter(m => m.to === OFFICE), hold = (n) => JSON.stringify({ ['Someone' + n + '@example.org']: { code: 'EENVELOPE', responseCode: 550, response: '550-5.1.1 no such address' } });

(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); port = srv.address().port;
  fs.writeFileSync(cfgPath, "window.CHURCH_HUB_FIREBASE = { apiKey: 'k', projectId: 'demo-church' };");
  let r, d;

  console.log('Nothing to do');
  reset(); add('s0', people(3), { status: 'asked' }); add('s9', people(3), { status: 'stopped' }); r = await run(TUE, {}, 'nothing waiting');
  ok(r.code === 0 && r.reads === 1 && r.writes === 0 && !mail.length && /nothing waiting, 1 read\./.test(r.out) && r.out.trim().split('\n').length === 1, 'nothing waiting: one read, one line, nothing sent; an "asked" send and a stopped one are left alone');
  same(asked, ['?mailOut status waiting,sending'], 'it asks for the sends themselves, never for the day’s count, first');
  RULES = false; r = await run(TUE); ok(r.code === 0 && /let the robot look yet/.test(r.out) && r.out.trim().split('\n').length === 1, 'the rules aren’t published yet: one line, and green');
  r = await run(TUE, { FAKE_MAIL: '' }); ok(r.code === 0 && /isn’t set up yet/.test(r.out) && r.reads === 0, 'no Gmail secrets: it says so, reads nothing, and is green');

  console.log('A send');
  reset(); add('s1', people(60)); r = await run(TUE, {}, '60 people');
  ok(r.code === 0 && mail.length === 60 && new Set(to()).size === 60 && listsOf('s1') === 0 && /1 send, 60 sent, 0 failed, 0 waiting, \d+ reads\./.test(r.out), '60 people in three lists, one email each; the lists are gone');
  same([S('s1').status, S('s1').sent, S('s1').days, S('s1').cur, S('s1').fail, today()], ['done', 60, { '2027-03-09': 60 }, '', [], 60], 'the send is done and counted, the day too');
  ok(commits.filter(c => c.length === 3 && c.includes('mailOut/s1') && c.includes('mailOut/day') && c.some(x => /^-mailOut\/s1\/to\//.test(x))).length === 3, 'each list: deleted, the send and the day added up, in one commit');
  ok(asked.every(p => /^\?mailOut|^mailOut\/(day|s1)(\/|$)|^settings\/church$/.test(p)), 'it reads the sends, the settings and the day’s count, and nothing else: no People, no consent, not mailRoll');
  ok(S('s1').subject === 'Easter camp' && S('s1').n === 60 && DB['mailOut/day'].data.status === undefined, 'nothing else in the send changed, and the day has no status');
  ok(mail[0].text.startsWith('Dear Name1,') && mail[1].html.includes('Dear Name2,') && mail[0].subject === 'Easter camp' && mail[0].fromName === 'St Example’s' && mail[0].replyTo === OFFICE && !mail[0].files.length, '{firstName}, the subject, the church as the sender, answers to the office');
  ok(mail.every((m, i) => { const l = StopLink.make('https://app.example.org/', 'e', [KEY(i + 1)], 'en', ''); return m.to === 'Someone' + (i + 1) + '@example.org' && l && m.text.includes('\n' + l + '\n') && m.html.includes('href="' + l + '"') && JSON.stringify(m.headers) === JSON.stringify({ 'List-Unsubscribe': '<' + l + '>' }); }),
    'every email has its own person’s link in the text, the HTML and List-Unsubscribe; no mailto, no List-Unsubscribe-Post');
  r = await run(TUE + 2 * 36e5); ok(!mail.length && r.reads === 1, 'and the next run finds nothing');

  reset(); add('s1', people(650)); const got = [];
  for (const [i, n] of [[0, 300], [1, 300], [2, 50]]) {
    r = await run(TUE + i * DAY, {}, '650 people, day ' + (i + 1)); got.push(...to());
    ok(mail.length === n && today('2027-03-' + ('0' + (9 + i)).slice(-2)) === n && S('s1').status === (i < 2 ? 'sending' : 'done') && new RegExp(' ' + (350 - 300 * i > 0 ? 350 - 300 * i : 0) + ' waiting').test(r.out), n + ' go on day ' + (i + 1));
    if (!i) { r = await run(TUE + 5 * 36e5, {}, 'the day is full'); ok(!mail.length && r.code === 0 && r.writes === 0, 'a second run that day sends nothing and writes nothing'); }
  }
  ok(got.length === 650 && new Set(got).size === 650, 'all 650 got it, each once');
  reset({ mailDaily: 60 }); put('mailOut/day', { days: { '2027-03-09': 20 } }); add('s2', people(25, 101), { createdAt: '2027-03-09 09:00' }); add('s1', people(25)); await run(TUE);
  ok(mail.length === 25 && to()[0] === 'Someone1@example.org' && S('s1').status === 'done' && S('s2').status === 'waiting', 'the church’s own limit and what went earlier today count; the oldest send goes first');

  console.log('What is never sent');
  reset(); add('s1', people(50), { status: 'sending', cur: '0' }); r = await run(TUE, {}, 'a list that was broken off');
  ok(mail.length === 25 && to()[0] === 'Someone26@example.org' && S('s1').sent === 25 && S('s1').fail.length === 25 && S('s1').fail[0] === '?pers1' && today() === 50 && S('s1').status === 'done', 'a list already claimed is not sent again: its people "may not have received it", and count for the day');
  reset(); add('s1', [], {}, [people(26), people(4, 101)]); r = await run(TUE, {}, 'a list of 26');
  ok(mail.length === 4 && S('s1').fail.length === 26 && today() === 4 && listsOf('s1') === 0, 'a list of 26 is not sent; nothing of it went, so it doesn’t count for the day');
  {
    const l = people(5); delete l[0].k; l[1].k = 'cons2.short'; l[2] = person(3, { also: ['pers33'] }); reset(); add('s1', l);
    d = DB['mailOut/s1/to/0'].data; d.e = d.e.filter(x => x !== 'someone4@example.org'); d.list.push(person(6, { e: 'a@example.org, b@example.org' })); d.e.push('a@example.org, b@example.org'); r = await run(TUE);
    same([to(), S('s1').fail.slice().sort(), S('s1').sent, today()], [['Someone5@example.org'], ['pers1', 'pers2', 'pers3', 'pers4', 'pers6'], 1, 1], 'no key, a key that isn’t one, a shared address with one key missing, an address its list doesn’t name, two addresses in one: not sent, and in fail');
  }
  for (const [site, why] of [['http://app.example.org/', 'isn’t https'], [' ', 'is missing']]) {
    reset(); add('s1', people(3)); r = await run(TUE, { SITE_URL: site }); ok(!mail.length && r.writes === 0 && S('s1').status === 'waiting' && r.code === 1 && /SITE_URL/.test(r.out) && r.out.trim().split('\n').length === 1, 'the app’s address ' + why + ': nothing is claimed, one line says so');
  }
  reset(); add('s1', people(2)); await run(TUE, { SITE_URL: '' }); ok(mail.length === 2 && mail[0].text.includes('https://app.churchandtrellis.com/stop.html?c=demo-church#e/en/' + KEY(1) + '/z'), 'a church still on the shared address is named in the link');
  reset(); delete DB['mailOut/day']; DAY_OK = false; add('s1', people(3)); r = await run(TUE); ok(!mail.length && S('s1').status === 'waiting' && r.code === 1 && /keep the day’s count/.test(r.out), 'the day’s count can’t be made: nothing goes');
  reset(); delete DB['mailOut/day']; add('s1', people(3)); r = await run(TUE); ok(mail.length === 3 && today() === 3, 'and where it can, the first run makes it');
  reset(); put('mailOut/day', { days: {}, status: 'waiting' }); r = await run(TUE); ok(/nothing waiting/.test(r.out) && r.writes === 0, 'the day’s count is never taken for a send');

  console.log('Stopped meanwhile');
  const stopAt = (id, p) => { onCommit = (ws) => { if (!p(ws)) return; onCommit = null; const s = S(id); put('mailOut/' + id, Object.assign({}, s, { status: 'stopped' })); }; };
  const claims = (ws) => ws.length === 1 && ws[0].update && ws[0].update.fields.status && ws[0].update.fields.status.stringValue === 'sending', settles = (ws) => ws.some(w => w.delete);
  reset(); add('s1', people(50)); stopAt('s1', settles); r = await run(TUE); ok(mail.length === 25 && S('s1').status === 'stopped' && S('s1').sent === 25 && today() === 25 && listsOf('s1') === 1 && r.code === 0, 'stopped while the first list goes: that list is counted, the second doesn’t go, and it stays stopped');
  reset(); add('s1', people(50)); stopAt('s1', claims); r = await run(TUE); ok(!mail.length && S('s1').status === 'stopped' && r.code === 0, 'stopped in the moment before the first email: nothing goes, and "stopped" is not written over');
  reset(); add('s1', people(30)); onCommit = (ws) => { if (!settles(ws)) return; onCommit = null; put('mailOut/s1/to/1', MailOut.listDoc(people(4, 27))); }; await run(TUE); ok(mail.length === 29 && !to().includes('Someone26@example.org'), 'someone the office takes out of a later list while an earlier one goes gets no email');
  reset(); add('s1', people(30)); onCommit = (ws) => { if (!settles(ws)) return; onCommit = null; Object.keys(DB).filter(k => /^mailOut\/s1/.test(k)).forEach(k => delete DB[k]); }; r = await run(TUE); ok(mail.length === 25 && !S('s1') && today() === 25 && r.code === 0, 'a send that was deleted meanwhile: the day is still counted, and nothing is made again');

  console.log('Gmail');
  reset(); add('s1', people(30)); r = await run(TUE, { FAKE_MAIL_REFUSE: hold(2) }); ok(mail.length === 29 && S('s1').sent === 29 && S('s1').fail.join() === 'pers2' && S('s1').status === 'done' && /29 sent, 1 failed/.test(r.out) && r.code === 0, 'one address refused: in fail, the others go, never tried again');
  const limit = JSON.stringify({ 'Someone10@example.org': { code: 'EENVELOPE', responseCode: 550, response: '550-5.4.5 Daily user sending limit exceeded.' } });
  reset(); add('s1', people(60)); add('s2', people(5, 101), { createdAt: '2027-03-09 09:00' }); r = await run(TUE, { FAKE_MAIL_REFUSE: limit }, 'Gmail’s own daily limit');
  ok(mail.length === 9 && S('s1').sent === 9 && S('s1').fail.length === 16 && listsOf('s1') === 2 && S('s1').status === 'sending' && S('s1').cur === '' && S('s2').status === 'waiting' && today() === 300 && r.code === 1, 'the account’s limit: the rest of that list is in fail, the run ends, the day counts as full');
  r = await run(TUE + 4 * 36e5); ok(!mail.length && S('s1').fail.length === 16, 'so a later run that day doesn’t use up another 25 people'); await run(TUE + DAY); ok(mail.length === 40 && S('s1').status === 'done' && S('s2').status === 'done', 'and the rest goes the next day');
  const broken = (...l) => ({ FAKE_MAIL_REFUSE: JSON.stringify(Object.fromEntries(l.map(i => ['Someone' + i + '@example.org', { code: 'ETIMEDOUT' }]))) });
  reset(); add('s1', people(30)); r = await run(TUE, broken(3, 5)); ok(mail.length === 28 && S('s1').fail.join() === 'pers3,pers5' && r.code === 0, 'the connection breaks once: that one person is in fail (it may have gone, so it isn’t tried again), the others go');
  reset(); add('s1', people(30)); r = await run(TUE, broken(3, 4)); ok(mail.length === 2 && today() === 2 && S('s1').fail.length === 23 && r.code === 1 && /rest goes at the next run/.test(r.out), 'it breaks twice in a row: the rest of that list is in fail, the day isn’t full');
  for (const [how, code] of [['fail', 1], ['down', 0]]) { reset(); add('s1', people(3)); r = await run(TUE, { FAKE_MAIL_SIGNIN: how }); ok(!mail.length && r.writes === 0 && r.code === code && S('s1').status === 'waiting', 'the sign-in ' + (how === 'fail' ? 'refused' : 'not answered') + ': nothing sent, nothing claimed'); }
  r = await run(TUE, { FAKE_MAIL_SIGNIN: 'down', GITHUB_EVENT_NAME: 'workflow_dispatch' }); ok(r.code === 1, 'not answered in a run started by hand: a red cross');
  r = await run(TUE, { RUN_MINUTES: '-1' }); ok(!mail.length && r.writes === 0 && /1 send, 0 sent, 0 failed, 3 waiting/.test(r.out) && r.code === 0, 'its time is up: no new list is begun');

  console.log('Gmail turns away five in a row, each for a reason of its own');
  const away = (...l) => ({ FAKE_MAIL_REFUSE: JSON.stringify(Object.fromEntries(l.map(i => ['Someone' + i + '@example.org', { code: 'EMESSAGE', responseCode: 552, response: '552-5.7.0 blocked because its content presents a potential security issue' }]))) });
  const nos = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i), ids = (a, b) => nos(a, b).map(i => 'pers' + i), five = /turned away 5 emails in a row/;
  reset(); add('s1', people(60)); add('s2', people(5, 101), { createdAt: '2027-03-09 09:00' }); r = await run(TUE, away(...nos(1, 60)), 'every email turned away');
  ok(!mail.length && r.code === 1 && five.test(r.out) && /2 sends, 0 sent, 5 failed, 55 waiting/.test(r.out) && /Not looked at in this run: 1 send\./.test(r.out), 'the run stops, red, with a count; the next send is not begun');
  same([S('s1').fail, S('s1').sent, S('s1').status, listsOf('s1'), today()], [ids(1, 5), 0, 'sending', 3, undefined], 'only those five are marked as not sent; everyone else still waits');
  r = await run(TUE + 2 * 36e5, {}, 'the next run'); ok(mail.length === 60 && new Set(to()).size === 60 && to()[0] === 'Someone6@example.org' && !to().includes('Someone5@example.org') && S('s1').status === 'done' && S('s1').cur === '' && S('s1').sent === 55 && S('s1').fail.length === 5 && today() === 60 && r.code === 0, 'the next run sends to the rest, once each, and not to the five again');

  const pair = person(16, { also: ['pers99'], k: KEY(16) + '~' + KEY(99), n: 'Name16 & Name99' }), pairs = people(30); pairs[15] = pair;
  reset(); add('s1', pairs); r = await run(TUE, away(...nos(11, 15))); ok(mail.length === 10 && S('s1').sent === 10 && today() === 10 && /10 sent, 5 failed, 15 waiting/.test(r.out) && listsOf('s1') === 2, 'ten go, then five in a row are turned away: ten counted, five not sent, fifteen wait');
  put('mailOut/s1/to/0', MailOut.listDoc(MailOut.without(MailOut.without(DB['mailOut/s1/to/0'].data.list, 'pers16', { people: [] }), 'pers3', { people: [] }))); await run(TUE + 36e5);
  same([to(), S('s1').sent, S('s1').status, today()], [nos(16, 30).map(i => 'Someone' + i + '@example.org'), 25, 'done', 25], 'also when the office takes people out of that list meanwhile: nobody gets it twice, nobody is passed over');
  reset(); add('s1', people(60)); r = await run(TUE, away(...nos(23, 27))); ok(mail.length === 22 && S('s1').fail.join() === ids(23, 27).join() && listsOf('s1') === 2 && r.code === 1, 'five in a row over two lists count as well'); await run(TUE + 36e5); ok(mail.length === 33 && S('s1').sent === 55 && S('s1').status === 'done', '…and the rest goes next time');
  reset(); add('s1', people(30)); r = await run(TUE, away(1, 2, 3, 4, 6, 7, 8, 9)); ok(mail.length === 22 && S('s1').fail.length === 8 && S('s1').status === 'done' && r.code === 0 && !five.test(r.out), 'four, one that goes, and four more: not five in a row, the others go');
  reset(); add('s1', people(30)); r = await run(TUE, away(...nos(21, 25))); ok(mail.length === 20 && listsOf('s1') === 1 && S('s1').cur === '' && /5 waiting/.test(r.out) && r.code === 1, 'the last five of a list: that list is finished, the next is not begun');
  reset(); add('s1', people(30)); TROUBLE = { when: (ws) => ws.length === 2, after: true }; r = await run(TUE, away(...nos(3, 7))); ok(mail.length === 2 && S('s1').sent === 2 && today() === 2 && S('s1').fail.length === 5 && !/Trouble/.test(r.out), 'written, but the answer was lost: counted once');
  TROUBLE = { always: true, when: settles }; r = await run(TUE + 36e5); TROUBLE = null; ok(mail.length === 18 && r.code === 1, 'the next run breaks off in what was left of that list…'); await run(TUE + 2 * 36e5);
  same([to().length, S('s1').sent, S('s1').fail, today()], [5, 7, ids(3, 7).concat(ids(8, 25).map(x => '?' + x)), 25], '…and only the people of that run "may not have received it"');
  reset(); add('s1', people(30), hers()); r = await run(TUE, away(...nos(1, 5))); ok(mail.length === 1 && copies().length === 1 && S('s1').status === 'sending' && today() === 1, 'a Roster coordinator’s send: the copy went…'); await run(TUE + 36e5); ok(mail.length === 25 && !copies().length && S('s1').status === 'done', '…and doesn’t go again');

  console.log('Turned away again at the next run: set aside');
  const aside = /Set aside, because Gmail turned away its first 5 emails again: 1 send\./, left = (id) => [].concat(...kids('mailOut/' + id + '/to').map(k => MailOut.undone(S(id), k.split('/').pop(), DB[k].data.list))).map(x => x.i);
  const both = (a, b) => ({ FAKE_MAIL_REFUSE: JSON.stringify(Object.assign({}, JSON.parse(a.FAKE_MAIL_REFUSE), JSON.parse(b.FAKE_MAIL_REFUSE))) });
  reset(); add('s1', people(60), { file: { name: 'a.pdf', type: 'application/pdf', size: 3, parts: 1 } }); put('mailOut/s1/file/0', { data: 'AAAA' }); add('s2', people(30, 101), { createdAt: '2027-03-09 09:00' });
  r = await run(TUE, away(...nos(1, 60))); ok(!mail.length && S('s1').status === 'sending' && !aside.test(r.out) && r.code === 1, 'the first time it only rests');
  r = await run(TUE + 2 * 36e5, away(...nos(1, 60), ...nos(101, 104)), 'every email of the first send turned away again');
  same([S('s1').status, S('s1').fail, S('s1').sent, listsOf('s1'), left('s1')], ['stopped', ids(1, 5).concat('!away'), 0, 3, ids(6, 60)], 'the send is stopped, with its reason; nobody more is marked as not sent, and its lists stay');
  ok(mail.length === 26 && to()[0] === 'Someone105@example.org' && S('s2').status === 'done' && S('s2').fail.length === 4, 'the next send goes in the same run, and its own refusals are counted from nought');
  ok(r.code === 1 && aside.test(r.out) && !five.test(r.out) && /2 sends, 26 sent, 4 failed, 0 waiting/.test(r.out), 'that run is red, with a count');
  r = await run(TUE + 4 * 36e5); ok(!mail.length && r.code === 0 && /nothing waiting/.test(r.out), 'once: the next run is green, and leaves it alone');

  reset(); add('s1', people(60)); add('s2', people(30, 101), { createdAt: '2027-03-09 09:00' }); await run(TUE, away(...nos(1, 5))); r = await run(TUE + 36e5, away(...nos(1, 60), ...nos(101, 130)));
  ok(!mail.length && S('s1').status === 'stopped' && S('s2').status === 'sending' && S('s2').fail.join() === ids(101, 105).join() && aside.test(r.out) && five.test(r.out), 'the next send is turned away as well: that one rests, as the first did');
  reset(); add('s1', people(60)); await run(TUE, away(...nos(1, 5))); r = await run(TUE + 36e5, away(6, 7, ...nos(9, 13)));
  ok(to().join() === 'Someone8@example.org' && S('s1').status === 'sending' && S('s1').fail.join() === [6, 7, 9, 10, 11, 12, 13].reduce((l, i) => l.concat('pers' + i), ids(1, 5)).join() && !aside.test(r.out) && five.test(r.out), 'even one that goes out in between: it rests again, counted afresh…');
  r = await run(TUE + 2 * 36e5, away(...nos(14, 18))); ok(!mail.length && S('s1').status === 'stopped' && left('s1').join() === ids(14, 60).join() && aside.test(r.out), '…and is set aside when the next five are turned away at once');
  reset(); add('s1', people(60)); await run(TUE, away(...nos(18, 22))); r = await run(TUE + 36e5, away(...nos(23, 27)));
  same([mail.length, S('s1').status, S('s1').fail, left('s1')], [0, 'stopped', ids(18, 25).concat('!away'), ids(26, 60)], 'its first five over two lists: everyone is either marked or still in a list');
  reset(); add('s1', people(60)); await run(TUE, away(...nos(1, 5))); r = await run(TUE + 36e5, both(away(6, 8, 9, 10, 11), broken(7)));
  same([S('s1').status, S('s1').fail, left('s1')], ['stopped', ids(1, 5).concat('pers7', '!away'), ['pers6'].concat(ids(8, 60))], 'an email whose connection broke may have gone: that person is marked, and is not among those still to be sent to');
  reset(); add('s2', people(3, 101), { createdAt: '2027-03-09 07:00' }); add('s1', people(60), { status: 'sending', cur: '["0",["pers1"],"rest"]' }); r = await run(TUE, away(101, 102, 103, ...nos(2, 6)));
  ok(S('s2').status === 'done' && S('s1').status === 'stopped' && left('s1').join() === ids(2, 60).join(), 'refusals of an earlier send are not counted among its five');
  reset(); add('s1', people(30), hers()); await run(TUE, away(...nos(1, 5))); r = await run(TUE + 36e5, away(...nos(6, 10))); ok(!mail.length && S('s1').status === 'stopped' && aside.test(r.out) && today() === 1, 'a Roster coordinator’s send too, with no second copy');

  const asides = (ws) => ws.some(w => w.update && w.update.fields.cur && /"rest"/.test(w.update.fields.cur.stringValue));
  const second = async () => { reset(); add('s1', people(30)); add('s2', people(2, 101), { createdAt: '2027-03-09 09:00' }); await run(TUE, away(...nos(1, 5))); };
  await second(); stopAt('s1', asides); r = await run(TUE + 36e5, away(...nos(6, 10))); ok(S('s1').status === 'stopped' && S('s1').fail.join() === ids(1, 5).join() && mail.length === 2 && r.code === 0 && !aside.test(r.out), 'stopped by the office in that very moment: it is the office’s stop, not the robot’s');
  await second(); TROUBLE = { when: asides, after: true }; r = await run(TUE + 36e5, away(...nos(6, 10))); ok(S('s1').status === 'stopped' && S('s1').fail.join() === ids(1, 5).concat('!away').join() && mail.length === 2 && aside.test(r.out) && !/Trouble/.test(r.out), 'written, but the answer was lost: all the same');

  console.log('Gmail says "try again later": the send rests, and is never set aside for it');
  const refuse = (response, code, l) => ({ FAKE_MAIL_REFUSE: JSON.stringify(Object.fromEntries(l.map(i => ['Someone' + i + '@example.org', { code, responseCode: +response.slice(0, 3), response }]))) });
  const later = (...l) => refuse('451-4.3.0 Mail server temporarily rejected message.', 'EMESSAGE', l);
  for (const [response, code] of [['451-4.3.0 Mail server temporarily rejected message.', 'EMESSAGE'], ['450-4.2.1 The user is receiving mail too quickly.', 'EENVELOPE'], ['452-4.5.3 Too many recipients.', 'EENVELOPE'], ['451 Try later', 'EMESSAGE']]) {
    reset(); add('s1', people(60)); const seen = []; for (let i = 0; i < 5; i++) { r = await run(TUE + i * 2 * 36e5, refuse(response, code, nos(1, 60))); seen.push([S('s1').status, S('s1').fail.length, r.code, aside.test(r.out), five.test(r.out)]); }
    same(seen, [5, 10, 15, 20, 25].map(n => ['sending', n, 1, false, true]), response.slice(0, 9) + ', five runs long: it rests each time, as at the first, and is not stopped');
    await run(TUE + DAY); ok(mail.length === 35 && new Set(to()).size === 35 && S('s1').status === 'done' && S('s1').sent === 35 && S('s1').fail.length === 25, '…and once it has passed, everyone not tried yet gets it, once');
  }
  reset(); add('s1', people(60)); await run(TUE, away(...nos(1, 5))); r = await run(TUE + 36e5, both(away(...nos(6, 9)), later(10)));
  ok(S('s1').status === 'sending' && !aside.test(r.out) && five.test(r.out) && S('s1').fail.join() === ids(1, 10).join(), 'a mix in one run, one "later" among four that are final: it rests, whichever comes last…');
  r = await run(TUE + 2 * 36e5, both(away(...nos(12, 15)), later(11))); ok(S('s1').status === 'sending' && !aside.test(r.out) && five.test(r.out), '…or first');
  r = await run(TUE + 3 * 36e5, away(...nos(16, 60))); ok(S('s1').status === 'sending' && !aside.test(r.out), 'a run that rested for a "later" doesn’t count as the first time: five that are final, and it only rests…');
  r = await run(TUE + 4 * 36e5, away(...nos(16, 60))); ok(S('s1').status === 'stopped' && aside.test(r.out) && left('s1').join() === ids(21, 60).join(), '…and is set aside when five more are turned away for good at the next run');
  reset(); add('s1', people(60)); await run(TUE, both(later(1), away(...nos(3, 7)))); r = await run(TUE + 36e5, away(...nos(8, 60)));
  ok(S('s1').sent === 1 && S('s1').status === 'stopped' && aside.test(r.out), 'a "later" from before an email that went out is not part of the five');
  reset(); add('s2', people(3, 101), { createdAt: '2027-03-09 07:00' }); add('s1', people(60), { status: 'sending', cur: '["0",["pers1"],"rest"]' }); r = await run(TUE, both(later(101), away(102, 103, ...nos(2, 6))));
  ok(S('s2').status === 'done' && S('s1').status === 'stopped', 'nor is a "later" of an earlier send');
  reset(); add('s1', people(60)); await run(TUE, away(...nos(1, 5))); add('s2', people(30, 101), { createdAt: '2027-03-09 09:00' }); r = await run(TUE + 36e5, both(away(...nos(6, 10)), later(...nos(101, 130))));
  ok(S('s1').status === 'stopped' && S('s2').status === 'sending' && S('s2').fail.length === 5, 'the send behind one that is set aside: a "later" only lets it rest');

  console.log('The connection to Gmail');
  {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mail-out-stub-')), seen = path.join(dir, 'seen.jsonl'); fs.mkdirSync(path.join(dir, 'nodemailer'));
    fs.writeFileSync(path.join(dir, 'nodemailer', 'index.js'), 'exports.createTransport = (o) => ({ verify: async () => true, close() {}, sendMail: async () => { require("fs").appendFileSync(' + JSON.stringify(seen) + ', JSON.stringify([o.socketTimeout, o.maxRequeues, o.pool]) + "\\n"); } });');
    reset(); add('s1', people(1)); r = await run(TUE, { FAKE_MAIL: '', GMAIL_USER: 'church', GMAIL_APP_PASSWORD: 'x', NODE_PATH: dir });
    same(fs.existsSync(seen) ? fs.readFileSync(seen, 'utf8') : r.out, '[120000,0,true]\n', 'an email that gets no answer is given up after two minutes, and never sent again by itself'); fs.rmSync(dir, { recursive: true });
  }

  console.log('The attachment');
  const pdf = Buffer.from('%PDF made-up ' + 'x'.repeat(4000)), b64 = pdf.toString('base64'), file = { name: 'Roster January.pdf', type: 'application/pdf', size: pdf.length, parts: 2 };
  const parts = (id, l) => l.forEach((x, i) => put('mailOut/' + id + '/file/' + i, { data: x })), cut = [b64.slice(0, 3000), b64.slice(3000)];
  reset(); add('s1', people(30), { file }); parts('s1', cut); r = await run(TUE, {}, '30 people and an attachment in two parts');
  ok(mail.length === 30 && mail.every(m => m.files.length === 1 && m.files[0].name === 'Roster January.pdf' && m.files[0].type === 'application/pdf' && m.files[0].data === b64) && asked.filter(p => /\/file\//.test(p)).length === 2 && !kids('mailOut/s1/file').length, 'joined from its parts, read once, on every email, and deleted at the end');
  reset(); add('s1', people(2), { file }); parts('s1', cut.concat(['AAAA'])); await run(TUE); ok(mail.length === 2 && mail[0].files[0].data === b64 && !asked.some(p => /file\/2$/.test(p)), 'a part the send doesn’t name is ignored');
  reset(); add('s1', people(2)); parts('s1', cut); await run(TUE); ok(mail.length === 2 && !mail[0].files.length && !asked.some(p => /\/file\//.test(p)), 'a send that names no file has none, whatever is stored under it');
  for (const [f, l, msg] of [[{ size: 99 }, cut, 'parts that don’t add up'], [{}, cut.slice(0, 1), 'a part that isn’t there'], [{ size: MailOut.FILE_MAX + 1 }, cut, 'over 3 MB'], [{ size: 'big' }, cut, 'a size that isn’t a number'], [{ parts: 1e9 }, cut, 'a billion parts']]) {
    reset(); add('s1', people(2), { file: Object.assign({}, file, f) }); parts('s1', l); add('s2', people(2, 101), { createdAt: '2027-03-09 09:00' }); r = await run(TUE);
    ok(mail.length === 2 && to()[0] === 'Someone101@example.org' && S('s1').status === 'stopped' && S('s1').fail.join() === '!file' && r.reads < 20, msg + ': the send is stopped, nothing of it goes, the next one does');
  }

  console.log('A Roster coordinator’s send');
  reset(); add('s1', people(30), hers({ file })); parts('s1', cut); r = await run(TUE, {}, 'a Roster coordinator’s send to 30');
  ok(mail.length === 31 && mail[0].to === OFFICE && copies().length === 1 && today() === 31 && S('s1').sent === 30 && S('s1').status === 'done' && /30 sent/.test(r.out) && /Copies to the church office: 1\./.test(r.out), 'the church office’s copy goes first, once, and counts for the day');
  ok(mail[0].text.startsWith('Rose Made-up is sending this email. People: 30. Group: Everyone who serves.') && mail[0].text.includes('{firstName}') && !/stop\.html/.test(mail[0].text) && !mail[0].headers['List-Unsubscribe'] && mail[0].files.length === 1, 'it says who, how many and which group, has the attachment, and no stop link');
  reset(); add('s1', people(30)); await run(TUE); ok(!copies().length && mail.length === 30, 'an Administrator’s send makes no copy');
  for (const o of ['', undefined, 'not an address']) {
    reset({ emailOffice: o }); add('s1', people(30), hers()); add('s2', people(2, 101), { createdAt: '2027-03-09 09:00' }); const was = JSON.stringify([S('s1'), listsOf('s1')]); r = await run(TUE, {}, 'no usable office address (' + JSON.stringify(o) + ')');
    ok(to().join() === 'Someone101@example.org,Someone102@example.org' && JSON.stringify([S('s1'), listsOf('s1')]) === was && r.code === 0 && /own email address: 1 send by a Roster coordinator/.test(r.out) && !asked.some(p => /s1/.test(p)), 'her send waits, untouched, and the log counts it; the Administrator’s goes');
  }
  reset({ emailOffice: '' }); add('s1', people(3), hers()); r = await run(TUE, {}, 'only such a send'); ok(r.reads === 2 && r.writes === 0 && !mail.length, 'only such a send: two reads, nothing written');
  put('settings/church', { churchName: 'St Example’s', emailOffice: OFFICE }); await run(TUE + 36e5); ok(mail.length === 4 && mail[0].to === OFFICE && S('s1').status === 'done', 'once there is an address, the next run sends it, the copy first');
  reset({ emailOffice: '' }); add('s1', people(3), hers({ status: 'sending', sent: 25 })); await run(TUE); ok(mail.length === 3, 'a send whose copy went before the address was taken away is finished');
  reset(); add('s1', people(60), hers()); let n = 0; TROUBLE = { always: true, when: (ws) => settles(ws) && ++n > 1 }; r = await run(TUE); ok(mail.length === 51 && copies().length === 1 && r.code === 1 && /Trouble: it stopped early/.test(r.out) && S('s1').cur === '1', 'the run breaks off in the second list…');
  TROUBLE = null; r = await run(TUE + 36e5); ok(mail.length === 10 && !copies().length && S('s1').status === 'done' && S('s1').fail.length === 25 && S('s1').fail.every(x => x[0] === '?'), '…and starts again: no second copy, that list isn’t sent again, the third is');
  reset(); add('s1', people(30), hers()); TROUBLE = { when: claims }; r = await run(TUE); ok(copies().length === 1 && mail.length === 1 && S('s1').status === 'waiting', 'broken off between the copy and the first email: nobody else has it yet…');
  await run(TUE + 36e5); ok(copies().length === 1 && mail.length === 31, '…so the copy goes again with the next run, never not at all');
  reset(); add('s1', people(30), hers()); r = await run(TUE, { FAKE_MAIL_REFUSE: JSON.stringify({ [OFFICE]: { code: 'EENVELOPE', responseCode: 550, response: '550-5.1.1 no such address' } }) }); ok(!mail.length && S('s1').status === 'waiting' && listsOf('s1') === 2 && /refused the church office’s copy/.test(r.out), 'Gmail refuses the copy: her email doesn’t go without it');
  ok(r.code === 1, '…and the run ends red, so that someone is told');
  reset({ mailDaily: 50 }); put('mailOut/day', { days: { '2027-03-09': 25 } }); add('s1', people(25), hers()); await run(TUE); ok(!mail.length && S('s1').status === 'waiting', 'the copy and the list must both fit in the day: otherwise both wait');

  console.log('The database');
  reset(); add('s1', people(30)); TROUBLE = { when: settles, after: true }; r = await run(TUE); ok(mail.length === 30 && S('s1').sent === 30 && today() === 30 && S('s1').fail.length === 0 && r.code === 0, 'written, but the answer was lost: counted once, nobody twice');
  reset(); add('s1', people(30)); TROUBLE = { when: claims, after: true }; r = await run(TUE); ok(mail.length === 30 && S('s1').fail.length === 0 && r.code === 0, 'the same for a claim');
  reset(); add('s1', people(3), { fail: 'x', days: 7 }); add('a/b c?d#e%', people(2, 101), { createdAt: '2027-03-09 09:00' }); delete DB['mailOut/a/b c?d#e%'];
  Object.keys(DB).filter(k => /a\/b/.test(k)).forEach(k => delete DB[k]); add('b c?d#e%', people(2, 101), { createdAt: '2027-03-09 09:00' }); r = await run(TUE);
  ok(mail.length === 2 && /isn’t in order: 1 send/.test(r.out) && r.code === 1 && S('b c?d#e%').status === 'done', 'a send no app could have made is left alone and doesn’t stop the next; an odd record number is no trouble');

  console.log('Languages');
  reset(); add('s1', [person(1, { also: ['pers2'], k: KEY(1) + '~' + KEY(2), n: 'Name1 & Name2' })], { lang: 'st' }); await run(TUE);
  ok(mail[0].text.includes(I18n.word('st', MailOut.WORDS.stop)) && I18n.word('st', MailOut.WORDS.stop) && mail[0].text.includes(MailOut.WORDS.stop) && mail[0].text.includes(MailOut.WORDS.shared) && StopLink.parse(mail[0].headers['List-Unsubscribe'].slice(1, -1).split('#')[1]).keys.length === 2 && /#e\/st\//.test(mail[0].text), 'written in Sesotho: the last lines in Sesotho and in English; two people on one address, one link that stops both');

  const all = logs.join('\n');
  ok(!/@|stop\.html|https?:|Easter|camp|Someone\d|Name\d|Rose|Made-up|Hillside|Roster January|\bpers\d|\bcons\d|\bs[12]\b|mailOut|grp1|St Example/.test(all), 'the log of every run: no address, name, subject, record number, key or link');
  srv.close(); [mailFile, cfgPath].forEach(f => { try { fs.unlinkSync(f); } catch (e) {} });
  console.log(fails ? '\n' + fails + ' FAILED' : '\nAll good.'); process.exit(fails ? 1 : 0);
})();
