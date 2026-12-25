// Run: node tests/roster-reminders.test.js – the roster reminder robot (robot/roster-reminders.js) against stand-in Google and BulkSMS
// servers. The stand-in database keeps the parts of firestore.rules "Roster reminders" the robot leans on (a note's v goes up by one, an
// SMS is counted in the same write, never past the limit, a chain moves only once its time is up, the copy opens only after the pointer).
// Nothing is really sent (FAKE_MAIL and FAKE_SMS write it to files; one run uses the stand-in BulkSMS). Made-up people only.
const http = require('http'), { execFile } = require('child_process'), path = require('path'), fs = require('fs'), os = require('os');
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ✓ ' : '  ✗ ') + msg); if (!cond) fails++; };
const R = require('../robot/robot.js');
const Remind = require('../js/remind.js');
const M = require('../robot/roster-reminders.js');
const HOUR = 36e5;
// The church's clock is South Africa (UTC+2): sast(2027, 3, 10, 10, 30) is Wednesday 10 March 2027, 10:30
const sast = (y, m, d, h, min) => Date.UTC(y, m - 1, d, h - 2, min || 0);
const WED = sast(2027, 3, 10, 10, 30);   // the first reminder for Sunday 14 March is due (4 days before: Wednesday 10:00)

console.log('Words');
const one = M.texts([{ kind: 'first', svc: { date: '2027-03-14', time: '10:00' }, role: 'Sound desk' }], { name: 'Anna' }, 'St Example’s', 'en');
ok(one.sms === "St Example's: You are serving on Sound desk, Sun 14 Mar, 10am. Please open Church & Trellis to answer or change.", 'the SMS: the church, the role, the day and time, and "open Church & Trellis"');
const long = M.texts([{ kind: 'last', svc: { date: '2027-03-14', time: '09:30' }, role: 'The person who looks after the projector, the slides and the live stream' },
  { kind: 'first', svc: { date: '2027-03-21', time: '09:30' }, role: 'Welcome' }], {}, 'The Anglican Church of Christ the King in a Very Long Place', 'zu');
ok(long.sms.length <= 160 && /^[A-Za-z0-9 .,:;!?'"()&+\-\/@#%*=]+$/.test(long.sms), 'always one message of plain letters (160 at most), in any language');
const band = M.texts([{ kind: 'first', svc: { date: '2027-03-14', time: '10:00' }, role: 'Guitar', lineup: 'Band A' }, { kind: 'first', svc: { date: '2027-03-21', time: '10:00' }, role: 'Guitar', lineup: 'Band A' }], { name: 'Anna' }, 'St Example’s', 'en');
ok(/You are serving on Guitar with Band A, Sun 14 Mar, 10am\./.test(band.text) && /Guitar with Band A, Sun 14 Mar/.test(band.sms) && band.sms.length <= 160, 'part of a team: the email and the SMS say "with Band A" (the department’s name for it)');
ok(!/with/.test(one.text), 'and nothing extra for an ordinary turn');
{
  const dept = { lineupNames: { gl: 'Band A\nClick here: example.org\r\n' + 'x'.repeat(80), gn: 42, go: { a: 1 }, gs: '  Youth\tband  ' } };
  const nm = M.lineupName(dept, 'gl'), long2 = M.texts([{ kind: 'first', svc: { date: '2027-03-14', time: '10:00' }, role: 'Guitar', lineup: nm }], { name: 'Anna' }, 'St Example’s', 'en');
  ok(nm.length <= 60 && !/[\r\n]/.test(nm) && nm.startsWith('Band A Click here') && M.lineupName(dept, 'gn') === '' && M.lineupName(dept, 'go') === '' && M.lineupName(dept, 'gx') === '' && M.lineupName({}, 'gl') === '' && M.lineupName(dept, 'gs') === 'Youth band'
    && /serving on Guitar with Band A Click here: example\.org x+, Sun 14 Mar/.test(long2.text) && long2.sms.length <= 160, 'a team’s name in the email and SMS (a department’s leader writes it): only text, one line, at most 60 characters (T2b F5)');
}
ok(/Liewe Anna/.test(M.texts([{ kind: 'first', svc: { date: '2027-03-14', time: '10:00' }, role: 'Klank' }], { name: 'Anna' }, 'X', 'af').text), 'the email in the person’s language');
ok(M.intl('082 111 0002', '27') === '+27821110002' && M.intl('+27 82 111 0002', '27') === '+27821110002' && M.intl('0027821110002', '27') === '+27821110002' && M.intl('12345', '27') === '', 'mobile numbers in +27 form; anything else is not used');
ok(!/\d{7}|@/.test(M.safe(new Error('x 082 111 0002 anna@example.org'))), 'an error in the log never shows a number or an address');

// ---- stand-in Google servers, with the rules that matter here ----
const DB = {}, calls = [], commits = [], queries = [];
let TIME = WED, stamp = 0, INDEX = true, REFUSE = {}, smsCalls = [], SMS_FAIL = false, SMS_AUTH = 200, smsChecks = [];
// Database trouble on the n-th claim (a write of turnReminders) or the n-th pointer (remindTo): { claim | pointer: n, code, status };
// after: true makes the write and then answers with the error (the answer lost); readBack: true also fails a get of one note
let READS = 0, NO_STATUS = false, NO_SERVICE_IN = false;   // reads as Firestore charges them; the rule for robotStatus not published yet; the question by service refused
let TROUBLE = null, claimsSeen = 0, pointersSeen = 0, troubleAt = [], readBacks = [];
const put = (p, data) => { DB[p] = { data, updateTime: 't' + (++stamp) }; };
const docJSON = (p) => ({ name: 'projects/demo/databases/(default)/documents/' + p, fields: R.toValue(DB[p].data).mapValue.fields, updateTime: DB[p].updateTime });
const deny = () => { const e = new Error('denied'); e.code = 403; e.status = 'PERMISSION_DENIED'; return e; };
const pre = () => { const e = new Error('precondition'); e.code = 400; e.status = 'FAILED_PRECONDITION'; return e; };
const cfg = () => (DB['rosterConfig/main'] || {}).data || {};
const month = () => new Date(TIME).toISOString().slice(0, 7);
function checkWrite(p, before, after, all) {
  const [coll, id] = p.split('/');
  if (REFUSE[p]) { delete REFUSE[p]; throw deny(); }
  if (coll === 'turnReminders') {
    if (!after) { if (Date.parse(before.date) + 30 * 864e5 >= TIME) throw deny(); return; }
    const was = before || {}, grow = k => (after[k] || []).every((x, i, l) => l.indexOf(x) === i) && (was[k] || []).every(x => (after[k] || []).indexOf(x) >= 0);
    if (after.v !== (was.v || 0) + 1 || !grow('mail') || !grow('sms') || !grow('fail') || (after.mail || []).some(x => (after.sms || []).indexOf(x) >= 0)) throw deny();
    const t = (DB['assignments/' + id] || {}).data; if (!t || t.state !== 'published' || after.personId !== t.personId) throw deny();
    const k = (after.sms || []).length - (was.sms || []).length, u = 'smsUse/' + month();
    if (k && (!all[u] || all[u].sent !== (((DB[u] || {}).data || {}).sent || 0) + k)) throw deny();   // each note on its own, as the rules do
  } else if (coll === 'smsUse') {
    if (id !== month() || cfg().smsOn !== true || !(after.sent > ((before || {}).sent || 0)) || after.sent > (cfg().smsLimit === undefined ? 100 : cfg().smsLimit)) throw deny();
  } else if (coll === 'serveSwaps') {
    if (!(before && before.mode === 'next' && before.status === 'asked' && TIME > before.untilMs)) throw deny();
  } else if (coll === 'messages') {
    if (before || after.fromId !== 'robot' || after.body !== '' || after.fromName !== '') throw deny();
  } else if (coll === 'remindTo') {
    if (!before) throw pre();
  } else if (coll !== 'robotStatus') throw deny();
}
const match = (d, f) => {
  const ff = f.fieldFilter, k = ff.field.fieldPath, val = x => x.referenceValue || R.fromValue(x), want = ff.value.arrayValue ? ff.value.arrayValue.values.map(val) : val(ff.value);
  const v = k === '__name__' ? 'projects/demo/databases/(default)/documents/' + d : DB[d].data[k];
  if (v === undefined) return false;
  if (ff.op === 'IN') return want.length > 0 && want.length <= 30 && want.indexOf(v) >= 0;
  if (typeof v !== typeof want) return false;
  return ff.op === 'EQUAL' ? v === want : ff.op === 'GREATER_THAN_OR_EQUAL' ? v >= want : ff.op === 'GREATER_THAN' ? v > want : ff.op === 'LESS_THAN' ? v < want : ff.op === 'LESS_THAN_OR_EQUAL' ? v <= want : false;
};
const srv = http.createServer((req, res) => {
  let body = ''; req.on('data', c => body += c); req.on('end', () => {
    const u = new URL(req.url, 'http://x'), send = (code, j) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(j)); };
    if (u.pathname.startsWith('/sms/') && req.method === 'GET' && u.pathname.endsWith('/profile')) {   // BulkSMS "Get profile": sends nothing
      smsChecks.push({ auth: req.headers.authorization });
      return SMS_AUTH === 200 ? send(200, { id: 'x', username: 'x', credits: { balance: 10 } }) : send(SMS_AUTH, { title: 'Unauthorized' });
    }
    if (u.pathname.startsWith('/sms/')) {   // BulkSMS
      smsCalls.push({ auth: req.headers.authorization, body: JSON.parse(body) });
      if (SMS_FAIL) return send(500, { title: 'oops' });
      return send(201, JSON.parse(body).map(() => ({ status: { type: 'ACCEPTED' } })));
    }
    calls.push({ method: req.method, path: u.pathname, referer: req.headers.referer });
    if (u.pathname.endsWith('/accounts:signInWithPassword')) {
      const b = JSON.parse(body);
      return b.email === 'robot@example.com' && b.password === 'secret' ? send(200, { idToken: 'TOKEN' }) : send(400, { error: { message: 'INVALID_PASSWORD' } });
    }
    if (req.headers.authorization !== 'Bearer TOKEN') return send(403, { error: { status: 'PERMISSION_DENIED' } });
    if (u.pathname.endsWith(':runQuery')) {
      const q = JSON.parse(body).structuredQuery, coll = q.from[0].collectionId, w = q.where, filters = w.compositeFilter ? w.compositeFilter.filters : [w];
      queries.push({ coll, filters: filters.map(f => f.fieldFilter.field.fieldPath + ' ' + f.fieldFilter.op + ' ' + JSON.stringify(R.fromValue(f.fieldFilter.value))) });
      if (coll === 'assignments' && !filters.some(f => f.fieldFilter.field.fieldPath === 'state')) return send(403, [{ error: { status: 'PERMISSION_DENIED' } }]);
      if (coll === 'serveSwaps' && !filters.some(f => f.fieldFilter.field.fieldPath === 'mode')) return send(403, [{ error: { status: 'PERMISSION_DENIED' } }]);
      if (coll === 'assignments' && filters.length > 1 && !INDEX) return send(400, [{ error: { status: 'FAILED_PRECONDITION', message: 'The query requires an index. You can create it here: https://console.firebase.google.com/...' } }]);
      if (coll === 'assignments' && NO_SERVICE_IN && filters.some(f => f.fieldFilter.field.fieldPath === 'serviceId')) return send(400, [{ error: { status: 'FAILED_PRECONDITION', message: 'The query requires an index.' } }]);
      const hits = Object.keys(DB).filter(k => k.startsWith(coll + '/') && k.split('/').length === 2 && filters.every(f => match(k, f)));
      READS += Math.max(1, hits.length);
      return send(200, hits.length ? hits.map(k => ({ document: docJSON(k) })) : [{ readTime: 'x' }]);
    }
    if (u.pathname.endsWith(':commit')) {
      const writes = JSON.parse(body).writes, after = {}, plan = [];
      const paths = writes.map(w => decodeURIComponent((w.update ? w.update.name : w.delete).split('/documents/')[1]));
      const isClaim = paths.some(x => x.startsWith('turnReminders/')) && writes.every(w => w.update) && !writes.some(w => (w.update.fields.fail || {}).arrayValue && ((w.update.fields.fail.arrayValue.values || []).length > ((DB[decodeURIComponent(w.update.name.split('/documents/')[1])] || { data: {} }).data.fail || []).length));
      const isPointer = paths.length === 1 && paths[0].startsWith('remindTo/');
      const trouble = !!TROUBLE && ((isClaim && ++claimsSeen === TROUBLE.claim) || (isPointer && ++pointersSeen === TROUBLE.pointer));
      if (trouble && !TROUBLE.after) {
        troubleAt.push(paths); return send(TROUBLE.code, { error: { status: TROUBLE.status, message: 'trouble' } });
      }
      try {
        for (const w of writes) {
          const p = decodeURIComponent((w.update ? w.update.name : w.delete).split('/documents/')[1]), cur = DB[p];
          if (w.currentDocument && w.currentDocument.exists === false && cur) throw pre();
          if (w.currentDocument && w.currentDocument.exists === true && !cur) throw pre();
          if (w.currentDocument && w.currentDocument.updateTime && (!cur || cur.updateTime !== w.currentDocument.updateTime)) throw pre();
          if (w.delete) { plan.push([p, null]); continue; }
          const next = Object.assign({}, cur ? cur.data : {});
          (w.updateMask ? w.updateMask.fieldPaths : Object.keys(w.update.fields)).forEach(k => { if (w.update.fields[k]) next[k] = R.fromValue(w.update.fields[k]); else delete next[k]; });
          (w.updateTransforms || []).forEach(t => { if (t.setToServerValue === 'REQUEST_TIME') next[t.fieldPath] = TIME; });
          after[p] = next; plan.push([p, next]);
        }
        plan.forEach(([p, next]) => checkWrite(p, DB[p] ? DB[p].data : null, next, after));
      } catch (e) { return send(e.code, { error: { status: e.status, message: e.message } }); }
      commits.push(plan.map(x => x[0]));
      const results = plan.map(([p, next]) => { if (next) put(p, next); else delete DB[p]; return { updateTime: next ? DB[p].updateTime : 'gone' }; });
      if (trouble) { troubleAt.push(paths); return send(TROUBLE.code, { error: { status: TROUBLE.status, message: 'trouble' } }); }   // written, the answer lost
      return send(200, { writeResults: results });
    }
    const m = u.pathname.match(/\/documents\/?(.*)$/), p = m ? decodeURIComponent(m[1]) : '';
    if (req.method === 'GET' && p.split('/').length === 1) {
      if (['people', 'blockouts', 'declineNotes', 'remindTo', 'serveSwaps', 'assignments', 'rosterConfig'].indexOf(p) >= 0) return send(403, { error: { status: 'PERMISSION_DENIED' } });   // never a list
      const list = Object.keys(DB).filter(k => k.startsWith(p + '/')); READS += Math.max(1, list.length);
      return send(200, { documents: list.map(docJSON) });
    }
    if (req.method === 'GET') {
      READS++;
      if (p.startsWith('robotStatus/') && (NO_STATUS || p !== 'robotStatus/reminders')) return send(403, { error: { status: 'PERMISSION_DENIED' } });
      if (/^(people|blockouts|declineNotes|contacts|directory)\//.test(p) || p === 'rosterConfig/leaders') return send(403, { error: { status: 'PERMISSION_DENIED' } });
      if (p.startsWith('remindTo/')) {   // only after the pointer, within 10 minutes, and while it still matches People
        const d = DB[p]; if (!d) return send(404, { error: { status: 'NOT_FOUND' } });
        if (!d.data.forTurn || !(TIME < d.data.forAt + 10 * 6e4) || d.data.stale) return send(403, { error: { status: 'PERMISSION_DENIED' } });
      }
      if (p.startsWith('messages/') && DB[p] && DB[p].data.fromId !== 'robot') return send(403, { error: { status: 'PERMISSION_DENIED' } });
      if (p.startsWith('turnReminders/') && TROUBLE && TROUBLE.readBack) { readBacks.push(p); return send(503, { error: { status: 'UNAVAILABLE' } }); }
      if (p.startsWith('turnReminders/')) readBacks.push(p);
      return DB[p] ? send(200, docJSON(p)) : send(404, { error: { status: 'NOT_FOUND' } });
    }
    send(404, {});
  });
});

// ---- made-up church ----
const turn = (pid, o) => Object.assign({ serviceId: 's14', positionId: 'pSound', teamId: 'tSound', personId: pid, status: 'accepted', state: 'published', periodId: '2027-03', askedAt: '2027-02-20 08:00' }, o);
function reset(o) {
  Object.keys(DB).forEach(k => delete DB[k]); calls.length = 0; commits.length = 0; queries.length = 0; smsCalls = []; REFUSE = {}; SMS_FAIL = false; INDEX = true; NO_STATUS = false; NO_SERVICE_IN = false;
  SMS_AUTH = 200; smsChecks = []; TROUBLE = null; claimsSeen = 0; pointersSeen = 0; troubleAt = []; readBacks = [];
  put('settings/church', { churchName: 'St Example’s', rosterTeam: ['p09'], modules: { messages: true } });
  put('rosterConfig/main', Object.assign({ remindOn: true, smsOn: true, smsLimit: 5 }, (o || {}).cfg));
  put('services/s14', { date: '2027-03-14', time: '10:00', name: 'Morning' });
  put('services/s28', { date: '2027-03-28', time: '10:00', name: 'Morning' });
  put('services/sOld', { date: '2027-02-21', time: '10:00', name: 'Morning' });
  put('teams/tSound', { name: 'Sound', leaderIds: ['p08'], rosteredBy: 'office' });
  put('positions/pSound', { teamId: 'tSound', name: 'Sound desk' });
  put('rosterPeriods/2027-03', { state: 'published', publishedAt: '2027-02-20 08:00' });
  put('assignments/tnAnna', turn('p1'));
  put('assignments/tnBen', turn('p2'));
  put('assignments/tnCara', turn('p3'));
  put('assignments/tnDan', turn('p4', { status: 'pending' }));   // hasn't said yes yet
  put('assignments/tnEve', turn('p5'));
  put('assignments/tnEve28', turn('p5', { serviceId: 's28' }));      // later: not due yet
  put('assignments/tnGus', turn('p7'));
  put('assignments/tnFay', turn('p6', { status: 'declined', declinedAt: '2027-03-01 08:00' }));
  put('assignments/tnHal', turn('p13', { status: 'declined', declinedAt: '2027-03-01 08:00' }));
  put('assignments/tnDraft', turn('p1', { state: 'draft', serviceId: 's28' }));
  put('assignments/tnOld', turn('p1', { serviceId: 'sOld', periodId: '2027-02' }));
  // "Ask the next free person": Fay can't come; Zed was asked and didn't answer in time. Hal's chain has asked three people already.
  const cover = { cover: ['p10', 'p11', 'p12'], coverNames: ['Zed Example', 'Yan Example', 'Xia Example'], teamId: 'tSound' };
  put('serveSwaps/tnFay', { mode: 'next', status: 'asked', fromId: 'p6', fromName: 'Fay Example', toId: 'p10', toName: 'Zed Example', toIds: [], nos: [], chain: ['p10', 'p11', 'p12'], asked: ['p10'],
    before: [], untilMs: WED - HOUR, teamId: 'tSound', serviceId: 's14', positionId: 'pSound', turn: cover });
  put('serveSwaps/tnHal', { mode: 'next', status: 'asked', fromId: 'p13', fromName: 'Hal Example', toId: 'p12', toName: 'Xia Example', toIds: [], nos: [], chain: ['p10', 'p11', 'p12'], asked: ['p10', 'p11', 'p12'],
    before: [], untilMs: WED - HOUR, teamId: 'tSound', serviceId: 's14', positionId: 'pSound', turn: cover });
  // Choices and copies of an address (what People says, as the person's own app wrote it)
  put('remindPrefs/p2', { sms: true, smsHow: 'me' }); put('remindPrefs/p3', { sms: false }); put('remindPrefs/p4', { sms: true }); put('remindPrefs/p5', { sms: true, smsHow: 'leader' });
  put('remindTo/p1', { email: 'anna@example.org', mobile: '', name: 'Anna', lang: 'af' });
  put('remindTo/p2', { email: '', mobile: '082 111 0002', name: 'Ben', lang: 'en' });
  put('remindTo/p3', { email: '', mobile: '082 111 0003', name: 'Cara', lang: 'en' });       // no agreement: never SMS
  put('remindTo/p4', { email: 'dan@example.org', mobile: '082 111 0004', name: 'Dan', lang: 'en' });   // an email address: never SMS
  put('remindTo/p5', { email: '', mobile: '082 111 0005', name: 'Eve', lang: 'zu' });
  put('remindTo/p7', { email: 'gus@example.org', mobile: '', name: 'Gus', lang: 'en', stale: true });   // no longer matches People
  put('remindTo/p11', { email: 'yan@example.org', mobile: '', name: 'Yan', lang: 'en' });
  put('turnReminders/tnGone', { personId: 'p1', teamId: 'tSound', date: '2027-01-31', mail: ['first:p1'], sms: [], fail: [], v: 1 });   // 38 days ago
  put('turnReminders/tnRecent', { personId: 'p1', teamId: 'tSound', date: '2027-03-07', mail: ['first:p1'], sms: [], fail: [], v: 1 });
}

/** A made-up church of 500: 250 people serving, 24 at each of three services a week (Sunday 08:00 and 10:00, Wednesday 18:00), January to March. */
function big() {
  reset(); Object.keys(DB).filter(k => /^(assignments|services|serveSwaps|remindPrefs|remindTo|turnReminders|positions|teams|rosterPeriods)\//.test(k)).forEach(k => delete DB[k]);
  for (let i = 0; i < 12; i++) put('teams/gt' + i, { name: 'Team ' + i, leaderIds: ['q' + i], rosteredBy: 'office' });
  for (let i = 0; i < 40; i++) put('positions/gp' + i, { teamId: 'gt' + i % 12, name: 'Position ' + i });
  for (let i = 0; i < 250; i++) { put('remindPrefs/q' + i, { email: true }); if (i % 25) put('remindTo/q' + i, { email: 'q' + i + '@example.org', mobile: '', name: 'Q', lang: 'en' }); }
  for (let i = 0; i < 25; i++) put('away/g' + i, { personId: 'q' + i * 9, from: '2027-03-' + (10 + i % 18), to: '2027-03-' + (12 + i % 18) });
  [1, 2, 3].forEach(m => put('rosterPeriods/2027-0' + m, { state: 'published', publishedAt: '2026-12-15 08:00' }));
  let n = 0;
  for (let d = '2027-01-01'; d <= '2027-03-31'; d = Remind.addDays(d, 1)) {
    const dow = new Date(d + 'T00:00:00Z').getUTCDay(), times = dow === 0 ? ['08:00', '10:00'] : dow === 3 ? ['18:00'] : [];
    times.forEach(time => {
      const s = 'g' + d.replace(/-/g, '') + time.slice(0, 2); put('services/' + s, { date: d, time, name: 'Service' });
      for (let i = 0; i < 24; i++, n++) {
        const pid = 'q' + n % 250, status = n % 5 ? 'accepted' : 'pending', id = 'ga' + n;
        put('assignments/' + id, { serviceId: s, positionId: 'gp' + i, teamId: 'gt' + i % 12, personId: pid, status, state: 'published', periodId: d.slice(0, 7), askedAt: '2026-12-15 08:00' });
        if (d >= '2027-02-08' && d <= '2027-03-13') put('turnReminders/' + id, { personId: pid, teamId: 'gt' + i % 12, date: d, mail: ['first:' + pid], sms: [], fail: [], v: 1 });
      }
    });
  }
}

// Files of this run only (its process number): with shared names a second run on the same computer lost its settings when the first one ended
const mailFile = path.join(os.tmpdir(), 'roster-mail-' + process.pid + '.jsonl'), smsFile = path.join(os.tmpdir(), 'roster-sms-' + process.pid + '.jsonl');
const cfgPath = path.join(os.tmpdir(), 'roster-reminders-config-' + process.pid + '.js');
const lines = f => { try { return fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse); } catch (e) { return []; } };
function run(now, extraEnv) {
  TIME = now; READS = 0; queries.length = 0;
  [mailFile, smsFile].forEach(f => { try { fs.unlinkSync(f); } catch (e) {} });
  const claimed = commits.length;
  const port = srv.address().port;
  return new Promise(resolve => execFile(process.execPath, [path.join(__dirname, '..', 'robot', 'roster-reminders.js')], {
    env: Object.assign({}, process.env, { ROBOT_EMAIL: 'robot@example.com', ROBOT_PASSWORD: 'secret', FAKE_MAIL: mailFile, FAKE_SMS: smsFile, NOW: String(now),
      GMAIL_USER: '', GMAIL_APP_PASSWORD: '', BULKSMS_TOKEN_ID: '', BULKSMS_TOKEN_SECRET: '', SMS_SENDER: '', GITHUB_EVENT_NAME: '', FAKE_MAIL_SIGNIN: '',
      AUTH_URL: 'http://127.0.0.1:' + port + '/v1', FS_URL: 'http://127.0.0.1:' + port + '/v1', SMS_URL: 'http://127.0.0.1:' + port + '/sms/v1', FIREBASE_CONFIG_FILE: cfgPath }, extraEnv || {})
  }, (err, stdout) => resolve({ err, stdout, mails: lines(mailFile), sms: lines(smsFile), reads: READS, wrote: commits.slice(claimed) })));
}
const doc = p => (DB[p] || {}).data;
// Nothing in the public log that names a person or a turn: names (also those inside turns and chains), addresses, numbers, dates, ids
const PRIVATE = /Anna|Ben|Cara|Dan|Eve|Gus|Fay|Hal|Zed|Yan|Xia|example\.org|082|\+27|2027-|tn[A-Z]|p1[0-3]\b|Sound desk|St Example/;

srv.listen(0, '127.0.0.1', async () => {
  fs.writeFileSync(cfgPath, "window.CHURCH_HUB_FIREBASE = { apiKey: 'test-key', authDomain: 'x', projectId: 'demo', appId: 'x' };\n");
  try {
    console.log('Not set up yet');
    let r = await new Promise(resolve => execFile(process.execPath, [path.join(__dirname, '..', 'robot', 'roster-reminders.js')], { env: Object.assign({}, process.env, { ROBOT_EMAIL: '', ROBOT_PASSWORD: '' }) }, (err, stdout) => resolve({ err, stdout })));
    ok(!r.err && /no Church & Trellis sign-in yet/.test(r.stdout), 'without the robot’s sign-in it says so and stops – nothing breaks');

    console.log('A run on Wednesday at 10:30');
    reset();
    r = await run(WED);
    if (process.env.SHOW_LOG) console.log(r.stdout);
    ok(!r.err, 'the run succeeds');
    const to = r.mails.map(m => m.to).sort(), smsTo = r.sms.map(m => m.to).sort();
    ok(JSON.stringify(to) === '["anna@example.org","dan@example.org","yan@example.org"]', 'email: Anna and Dan (their first reminder) and Yan (asked to take a place) – not Gus, whose copy is out of date');
    ok(JSON.stringify(smsTo) === '["+27821110002","+27821110005"]', 'SMS: only Ben and Eve, who have no email address and agreed');
    ok(!smsTo.some(n => /0003|0004/.test(n)), 'never SMS to someone with an email address (Dan), nor to someone who didn’t agree (Cara)');
    const anna = r.mails.find(m => m.to === 'anna@example.org'), yan = r.mails.find(m => m.to === 'yan@example.org');
    ok(/^Herinnering: Dien – St Example’s$/.test(anna.subject) && /Liewe Anna/.test(anna.text) && /Sound desk, So 14 Mrt, 10:00/.test(anna.text) && anna.fromName === 'St Example’s', 'in her language (Afrikaans), with the role, the day and time, from the church');
    ok(/Can you take a place serving on Sound desk, Sun 14 Mar, 10am\?/.test(yan.text) && !/Fay|Zed|Hal|Xia/.test(yan.text), '"Can you take a place?" – and nothing about who can’t come, or why');
    ok(r.sms.every(m => m.body.length <= 160 && /^St Example's: /.test(m.body) && /Church & Trellis/.test(m.body)), 'each SMS: one message, from the church, pointing to Church & Trellis');
    ok(r.sms.find(m => /0002$/.test(m.to)).body === "St Example's: You are serving on Sound desk, Sun 14 Mar, 10am. Please open Church & Trellis to answer or change." &&
      /^St Example's: Ukhonza: Sound desk, Son 14 Mas, 10:00\./.test(r.sms.find(m => /0005$/.test(m.to)).body), 'in each person’s language (Ben English, Eve isiZulu)');
    ok(JSON.stringify(doc('turnReminders/tnAnna').mail) === '["first:p1"]' && doc('turnReminders/tnAnna').v === 1 && doc('turnReminders/tnAnna').date === '2027-03-14' && doc('turnReminders/tnAnna').personId === 'p1',
      'each reminder is noted on its turn before it is sent');
    ok(JSON.stringify(doc('turnReminders/tnBen').sms) === '["first:p2"]' && JSON.stringify(doc('turnReminders/tnFay').mail) === '["ask:p11"]', 'SMS noted as SMS; the ask noted on the turn it is about');
    // One SMS, one person, one write: two people by SMS are two writes, and the month's count rises by two
    const smsWrites = commits.filter(c => c.indexOf('smsUse/2027-03') >= 0);
    ok(smsWrites.length === 2 && smsWrites.every(c => c.filter(p => p.startsWith('turnReminders/')).length === 1) && doc('smsUse/2027-03').sent === 2,
      'two people’s SMS: two writes, each claiming one person, and this month’s count is 2');
    ok(!doc('turnReminders/tnCara') && !doc('turnReminders/tnGus'), 'no copy, or one out of date: nothing claimed, nothing sent');
    // The chains
    ok(doc('serveSwaps/tnFay').toId === 'p11' && JSON.stringify(doc('serveSwaps/tnFay').asked) === '["p10","p11"]' && doc('serveSwaps/tnFay').untilMs > WED, 'a chain nobody answered moves on to the next person');
    const cover = doc('messages/chain_tnFay_2');
    ok(cover && cover.roster === 'cover' && JSON.stringify(cover.to) === '["p11"]' && cover.body === '' && cover.title === '' && cover.fromId === 'robot' && /^[0-9T:.Z+-]+$/.test(cover.createdAt),
      'and the person now asked gets the robot’s note in Messages (no words of its own)');
    ok(doc('serveSwaps/tnHal').status === 'needed' && JSON.stringify(doc('messages/needed_tnHal').to.slice().sort()) === '["p08","p09"]', 'after three, it stops as needed: the team’s leaders and the roster team are told');
    ok(cover._at === TIME && doc('messages/needed_tnHal')._at === TIME, 'both messages carry the database’s own time (_at), so Administrators’ and Pastors’ devices, which ask only for what changed, get them at once');
    ok(!doc('turnReminders/tnGone') && doc('turnReminders/tnRecent'), 'notes of services more than 30 days ago are deleted, newer ones kept');
    const st = doc('robotStatus/reminders');
    ok(st && st.sentMail === 3 && st.sentSms === 2 && st.failed === 0 && st.noCopy === 1 && st.smsLeft === 3 && st.chainsMoved === 2, 'records the counts (and only counts) for Church health');
    ok(!PRIVATE.test(r.stdout) && /3 by email, 2 by SMS/.test(r.stdout), 'the public log: counts only – no names, numbers, addresses, dates or turn ids');
    ok(!PRIVATE.test(JSON.stringify(Object.assign({}, st, { lastRun: '' }))), 'and so is the status record (only the time of the run)');
    const aq = queries.find(q => q.coll === 'assignments');
    ok(aq && aq.filters.join() === 'state EQUAL "published",serviceId IN ["s14"]' && queries.filter(q => q.coll === 'assignments').length === 1, 'asks only for published turns, and only of the services a reminder can be due for');
    ok(queries.find(q => q.coll === 'services').filters.join() === 'date GREATER_THAN_OR_EQUAL "2027-03-10",date LESS_THAN_OR_EQUAL "2027-03-18"' && queries.find(q => q.coll === 'away').filters.join() === 'to GREATER_THAN_OR_EQUAL "2027-03-10"',
      'and only services from today to the furthest day a reminder can be due (7 days and one more), and days away from today on');
    ok(!calls.some(c => /\/documents\/(people|blockouts|declineNotes|contacts|directory)|rosterConfig\/leaders/.test(c.path)) && !calls.some(c => /\/documents\/remindTo$/.test(c.path)),
      'never reads People, blockouts or reasons, and never lists the copies');
    ok(calls.every(c => c.referer === 'https://app.churchandtrellis.com/'), 'says it comes from the church’s website');

    console.log('Never twice');
    r = await run(WED + HOUR);
    ok(!r.mails.length && !r.sms.length && doc('smsUse/2027-03').sent === 2, 'the next run sends nothing again');
    ok(doc('serveSwaps/tnFay').toId === 'p11', 'and doesn’t move a chain whose new time isn’t up');
    r = await run(sast(2027, 3, 12, 10, 30));
    ok(r.mails.length === 1 && r.mails[0].to === 'dan@example.org' && /You haven’t answered yet: you are on the roster for Sound desk, Sun 14 Mar, 10am\./.test(r.mails[0].text) && !r.sms.length,
      'Friday: the last reminder, only to Dan, who hasn’t said yes');
    ok(JSON.stringify(doc('turnReminders/tnDan').mail) === '["first:p4","last:p4"]' && doc('turnReminders/tnDan').v === 2, 'noted after the first, with v one up');
    reset(); REFUSE['turnReminders/tnAnna'] = true;
    r = await run(WED);
    ok(!r.mails.some(m => m.to === 'anna@example.org') && r.mails.length === 2, 'a claim the database refuses (another run got there first) is not sent');

    console.log('Quiet hours, reminders off');
    reset(); r = await run(sast(2027, 3, 10, 21, 0));
    ok(!r.mails.length && !r.sms.length && /quiet hours/.test(r.stdout), 'nothing between 20:00 and 07:00');
    ok(doc('serveSwaps/tnFay').toId === 'p11', 'but a chain whose time is up still moves on');
    reset({ cfg: { remindOn: false } }); r = await run(WED);
    ok(!r.mails.length && !r.sms.length && /reminders are off/.test(r.stdout) && doc('messages/needed_tnHal'), 'nothing while reminders are off – the chains still move on');

    console.log('The monthly SMS limit');
    reset({ cfg: { smsLimit: 1 } }); r = await run(WED);
    ok(r.sms.length === 1 && doc('smsUse/2027-03').sent === 1 && /SMS limit is reached/.test(r.stdout) && r.mails.length === 3, 'at the limit SMS stops (email carries on)');
    reset(); put('smsUse/2027-03', { sent: 5 }); r = await run(WED);
    ok(!r.sms.length && doc('smsUse/2027-03').sent === 5, 'a month already at its limit sends no SMS');
    reset({ cfg: { smsOn: false } }); r = await run(WED);
    ok(!r.sms.length && r.mails.length === 3, 'no SMS while the church has SMS off');

    console.log('Missing secrets');
    reset(); r = await run(WED, { FAKE_MAIL: '', FAKE_SMS: '' });
    ok(!r.err && !r.mails.length && !r.sms.length && /3 waiting for email to be set up/.test(r.stdout) && /2 waiting for SMS to be set up/.test(r.stdout), 'no Gmail and no BulkSMS: both skipped, the log counts what waited, the run succeeds');
    ok(!doc('turnReminders/tnAnna') && !doc('turnReminders/tnBen') && !doc('smsUse/2027-03'), 'and nothing is claimed, so it goes once they are set up');
    ok(doc('messages/chain_tnFay_2'), 'the chains still move on');
    reset(); r = await run(WED, { FAKE_MAIL: '' });
    ok(!r.err && !r.mails.length && r.sms.length === 2 && /3 waiting for email/.test(r.stdout), 'no Gmail: SMS still goes');

    console.log('BulkSMS');
    reset(); r = await run(WED, { FAKE_SMS: '', BULKSMS_TOKEN_ID: 'tok-id', BULKSMS_TOKEN_SECRET: 'tok-secret', SMS_SENDER: 'StExample' });
    ok(smsCalls.length === 1 && smsCalls[0].body.length === 2 && smsCalls[0].auth === 'Basic ' + Buffer.from('tok-id:tok-secret').toString('base64'), 'several SMS in one request, with the API token (HTTP Basic)');
    ok(smsCalls[0].body.every(m => /^\+27\d{9}$/.test(m.to) && m.from === 'StExample'), 'numbers in +27 form, from the church’s sender name');
    ok(!/tok-|StExample/.test(r.stdout), 'the token never shows in the log');
    reset(); SMS_FAIL = true; r = await run(WED, { FAKE_SMS: '', BULKSMS_TOKEN_ID: 'tok-id', BULKSMS_TOKEN_SECRET: 'tok-secret' });
    ok(JSON.stringify(doc('turnReminders/tnBen').fail) === '["first:p2:sms"]' && doc('turnReminders/tnBen').v === 2 && doc('robotStatus/reminders').failed === 2 && !r.err,
      'a send that failed is noted on the turn (kind:person:way) and counted; email still went');

    console.log('Counted from the service’s own day');
    reset(); put('services/sGF', { date: '2027-03-26', time: '09:00', name: 'Good Friday' }); put('assignments/tnAnnaGF', turn('p1', { serviceId: 'sGF' }));
    r = await run(sast(2027, 3, 21, 10, 30));
    ok(!r.mails.some(m => m.to === 'anna@example.org'), 'Good Friday: nothing on the Sunday before for someone who said yes');
    r = await run(sast(2027, 3, 22, 10, 30));
    ok(r.mails.length === 1 && r.mails[0].to === 'anna@example.org' && /Vr 26 Mrt, 09:00/.test(r.mails[0].text), 'Good Friday: the first reminder on the Monday (4 days before), not on a Wednesday');
    reset(); put('services/sXmas', { date: '2027-12-25', time: '08:00', name: 'Christmas Day' }); put('assignments/tnAnnaX', turn('p1', { serviceId: 'sXmas', periodId: '2027-12', askedAt: '2027-11-20 08:00' }));
    put('assignments/tnDanX', turn('p4', { serviceId: 'sXmas', periodId: '2027-12', status: 'pending', askedAt: '2027-11-20 08:00' }));
    r = await run(sast(2027, 12, 18, 10, 30));
    ok(r.mails.length === 1 && r.mails[0].to === 'dan@example.org' && /You haven’t answered yet/.test(r.mails[0].text) && JSON.stringify(doc('turnReminders/tnDanX').mail) === '["nudge:p4"]',
      'Christmas Day (a Saturday): the nudge a week before, only to Dan, who hasn’t answered');
    r = await run(sast(2027, 12, 21, 10, 30));
    ok(r.mails.map(m => m.to).sort().join() === 'anna@example.org,dan@example.org' && /Sa 25 Des, 08:00/.test(r.mails.find(m => m.to === 'anna@example.org').text), 'and the first reminder on the Tuesday, to both');
    r = await run(sast(2027, 12, 23, 10, 30));
    ok(r.mails.map(m => m.to).join() === 'dan@example.org', 'Thursday: the final one, to Dan');
    r = await run(sast(2027, 12, 24, 16, 30));
    ok(!r.mails.length && !r.sms.length, 'Christmas Eve at 16:00 is the day-before message: in Messages only, never by email or SMS');

    console.log('Asked 3 days before, two jobs on one day, a missed time, kinds switched off');
    reset(); put('assignments/tnDan28', turn('p4', { serviceId: 's28', periodId: '2027-03', status: 'pending', askedAt: '2027-03-25 06:00' }));
    r = await run(sast(2027, 3, 25, 12, 0));
    const dan = r.mails.find(m => m.to === 'dan@example.org');
    ok(dan && /You are serving on Sound desk/.test(dan.text) && !/haven’t answered/.test(dan.text) && JSON.stringify(doc('turnReminders/tnDan28').mail) === '["first:p4"]', 'asked 3 days before the service: no nudge (the first reminder, already due, goes)');
    reset(); put('services/s14early', { date: '2027-03-14', time: '08:00', name: 'Early' }); put('assignments/tnAnna8', turn('p1', { serviceId: 's14early' }));
    r = await run(WED);
    const annas = r.mails.filter(m => m.to === 'anna@example.org');
    ok(annas.length === 1 && /So 14 Mrt, 08:00[\s\S]*So 14 Mrt, 10:00/.test(annas[0].text) && JSON.stringify(doc('turnReminders/tnAnna8').mail) === '["first:p1"]',
      'serving at 8:00 and 10:00 the same day: one email listing both, each noted');
    reset(); r = await run(sast(2027, 3, 12, 10, 30));   // the robot was down from Wednesday to Friday morning
    ok(JSON.stringify(doc('turnReminders/tnDan').mail) === '["last:p4"]' && /You haven’t answered yet/.test(r.mails.find(m => m.to === 'dan@example.org').text), 'a missed time: only the latest kind goes (Dan: the final one, never Wednesday’s as well)');
    r = await run(sast(2027, 3, 13, 10, 30));
    ok(!r.mails.length && !r.sms.length, 'and it never goes back to an earlier one');
    reset({ cfg: { firstOn: false } }); r = await run(WED);
    ok(r.mails.every(m => !/You are serving on/.test(m.text)) && !r.sms.length && r.mails.some(m => m.to === 'yan@example.org'), 'the first reminder switched off: none goes (asking someone to take a place still does)');
    reset({ cfg: { nudgeOn: false, lastOn: false } }); r = await run(WED); r = await run(sast(2027, 3, 12, 10, 30));
    ok(!r.mails.length && JSON.stringify(doc('turnReminders/tnDan').mail) === '["first:p4"]', 'the nudge and the final reminder switched off: only Wednesday’s, nothing on Friday');
    ok(!PRIVATE.test(r.stdout), 'the log is still counts only');

    console.log('Database trouble half-way: what was claimed is still sent, the rest goes next time');
    // The robot works through Anna (email), Ben (SMS), Cara (no way), Dan (email), Eve (SMS), Gus (copy out of date), Yan (email)
    const ALL5 = 'anna@example.org,dan@example.org,yan@example.org,+27821110002,+27821110005';
    const reached = x => x.mails.map(m => m.to).concat(x.sms.map(m => m.to));
    reset(); TROUBLE = { claim: 3, code: 503, status: 'UNAVAILABLE' };   // Dan's claim: a server error
    r = await run(WED);
    ok(r.err && r.err.code === 1, 'a server error while claiming the third person: the run ends as failed, so GitHub tells the owner');
    ok(reached(r).sort().join() === '+27821110002,anna@example.org' && JSON.stringify(doc('turnReminders/tnAnna').mail) === '["first:p1"]' && JSON.stringify(doc('turnReminders/tnBen').sms) === '["first:p2"]',
      'the first two (Anna by email, Ben by SMS) get theirs, each noted on the turn');
    ok(JSON.stringify(troubleAt) === '[["turnReminders/tnDan"]]' && !doc('turnReminders/tnDan') && !doc('turnReminders/tnEve') && !doc('turnReminders/tnFay'), 'the third (Dan) is not claimed, and nobody after him is');
    ok(doc('smsUse/2027-03').sent === 1 && doc('robotStatus/reminders').state === 'stopped early' && doc('robotStatus/reminders').sentMail === 1 && doc('robotStatus/reminders').sentSms === 1,
      'the counts are written (one email, one SMS) and the run is marked as stopped early');
    if (process.env.SHOW_LOG) console.log(r.stdout);
    ok(/stopped early: the database didn’t answer \(HTTP 503\)/.test(r.stdout) && /the rest goes at the next run/.test(r.stdout) && !PRIVATE.test(r.stdout), 'the log says so in plain words – counts only');
    ok(doc('turnReminders/tnGone'), 'old notes wait for a run without trouble');
    let later = await run(WED + 15 * 6e4);
    ok(!later.err && reached(later).sort().join() === '+27821110005,dan@example.org,yan@example.org' && JSON.stringify(doc('turnReminders/tnDan').mail) === '["first:p4"]',
      'the next run sends Dan’s, and the others not reached');
    ok(reached(r).concat(reached(later)).sort().join() === ALL5.split(',').sort().join() && doc('smsUse/2027-03').sent === 2, 'over the two runs: everyone once, nobody twice');
    // The claim is written but its answer is lost (Architect's F2): read back once, and sent if it landed
    reset(); TROUBLE = { claim: 3, code: 503, status: 'UNAVAILABLE', after: true };   // Dan's claim is made, then the server answers 503
    r = await run(WED);
    ok(r.err && r.err.code === 1 && JSON.stringify(troubleAt) === '[["turnReminders/tnDan"]]' && JSON.stringify(readBacks) === '["turnReminders/tnDan"]',
      'a claim written but answered with a server error: the robot reads that note back once, and the run still ends as failed');
    ok(reached(r).sort().join() === '+27821110002,anna@example.org,dan@example.org' && JSON.stringify(doc('turnReminders/tnDan').mail) === '["first:p4"]' && !doc('turnReminders/tnEve'),
      '…the claim had landed, so Dan gets his email in this run; nobody after him is claimed');
    ok(doc('robotStatus/reminders').sentMail === 2 && doc('robotStatus/reminders').state === 'stopped early' && !/may have been claimed/.test(r.stdout) && !PRIVATE.test(r.stdout), '…counted as sent; the log is counts only');
    later = await run(WED + 15 * 6e4);
    ok(!later.err && reached(later).sort().join() === '+27821110005,yan@example.org' && reached(r).concat(reached(later)).sort().join() === ALL5.split(',').sort().join(),
      '…the next run sends the rest: everyone once, Dan not twice');
    reset(); TROUBLE = { claim: 2, code: 503, status: 'UNAVAILABLE', after: true };   // Ben's SMS claim (with the month's count) is made, then 503
    r = await run(WED);
    ok(r.err && reached(r).sort().join() === '+27821110002,anna@example.org' && doc('smsUse/2027-03').sent === 1 && doc('robotStatus/reminders').sentSms === 1 && doc('robotStatus/reminders').smsLeft === Remind.smsLeft(Remind.settings(cfg()), 1),
      'the same for an SMS: it goes with the others at the end, and the month’s count is one up (in the database and in the run’s figures)');
    later = await run(WED + 15 * 6e4);
    ok(reached(r).concat(reached(later)).sort().join() === ALL5.split(',').sort().join() && doc('smsUse/2027-03').sent === 2, '…and over the two runs everyone once, nobody twice');
    reset(); TROUBLE = { claim: 3, code: 503, status: 'UNAVAILABLE', after: true, readBack: true };   // and the read back fails too
    r = await run(WED);
    ok(r.err && reached(r).sort().join() === '+27821110002,anna@example.org' && JSON.stringify(doc('turnReminders/tnDan').mail) === '["first:p4"]',
      'if the read back fails too, nobody can know: Dan’s is not sent (his claim is there)');
    ok(/Also: .*1 reminder may have been claimed but not sent/.test(r.stdout) && !PRIVATE.test(r.stdout), '…and the log says “1 reminder may have been claimed but not sent” – counts only');
    later = await run(WED + 15 * 6e4);
    ok(!reached(later).includes('dan@example.org') && reached(later).sort().join() === '+27821110005,yan@example.org', '…the later run does not send it again (never twice), and sends the rest');
    reset(); TROUBLE = { pointer: 4, code: 429, status: 'RESOURCE_EXHAUSTED' };   // the day's allowance runs out while opening Dan's copy
    r = await run(WED);
    ok(r.err && reached(r).sort().join() === '+27821110002,anna@example.org' && JSON.stringify(troubleAt) === '[["remindTo/p4"]]' && !doc('turnReminders/tnDan'),
      'the daily allowance used up while opening a copy: the same – Anna and Ben get theirs, Dan is not claimed, the run fails');
    ok(/daily allowance is used up/.test(r.stdout) && !PRIVATE.test(r.stdout) && doc('robotStatus/reminders').state === 'stopped early', 'and the log says the allowance is used up');
    later = await run(WED + 15 * 6e4);
    ok(reached(later).sort().join() === '+27821110005,dan@example.org,yan@example.org', 'the next run sends the rest');

    console.log('The sign-ins are checked before anything is claimed');
    reset(); r = await run(WED, { FAKE_MAIL_SIGNIN: 'fail' });
    ok(!r.mails.length && !doc('turnReminders/tnAnna') && !doc('turnReminders/tnDan') && !doc('turnReminders/tnFay'), 'a Gmail sign-in that fails: nothing is claimed by email');
    ok(r.sms.length === 2 && doc('smsUse/2027-03').sent === 2, 'SMS still goes');
    ok(/Gmail refused the robot’s sign-in/.test(r.stdout) && /GMAIL_USER/.test(r.stdout) && /GMAIL_APP_PASSWORD/.test(r.stdout) && /3 waiting for the Gmail sign-in to work/.test(r.stdout) && r.err && !PRIVATE.test(r.stdout),
      'the log says so, names the secrets to check, counts the 3 as waiting, and the run fails so the owner hears of it');
    ok(doc('robotStatus/reminders').state === 'reminders are on' && doc('robotStatus/reminders').sentSms === 2, 'the counts are written');
    r = await run(WED + 15 * 6e4);
    ok(r.mails.map(m => m.to).sort().join() === 'anna@example.org,dan@example.org,yan@example.org' && !r.sms.length, 'once the password is right, the waiting emails go (and the SMS are not sent again)');
    // Gmail didn't answer (Architect's F3): not a wrong password
    ok(M.mailCheck(Object.assign(new Error('Invalid login: 535-5.7.8 Username and Password not accepted'), { code: 'EAUTH', responseCode: 535 })) === 'refused',
      'nodemailer marks a refused sign-in with code EAUTH (its error reference): that is a wrong password');
    ok(['ETIMEDOUT', 'ECONNECTION', 'EDNS', 'ESOCKET', 'ETLS', undefined].every(code => M.mailCheck(Object.assign(new Error('x'), code ? { code } : {})) === 'down'),
      'a time-out, a dropped connection, DNS, the socket, TLS or no code at all: Gmail didn’t answer');
    reset(); r = await run(WED, { FAKE_MAIL_SIGNIN: 'down' });
    ok(!r.err && !r.mails.length && !doc('turnReminders/tnAnna') && !doc('turnReminders/tnDan') && r.sms.length === 2,
      'Gmail didn’t answer the sign-in check (a run on the timetable): nothing claimed by email, SMS still goes, and the run does not fail');
    ok(/Gmail didn’t answer the sign-in check, so no email was sent this run\. It is tried again at the next run\./.test(r.stdout) && /3 waiting for Gmail to answer/.test(r.stdout) &&
      !/Gmail refused|GMAIL_APP_PASSWORD/.test(r.stdout) && !PRIVATE.test(r.stdout), '…the log says Gmail didn’t answer, counts the 3 as waiting, and does not send the owner to the password');
    r = await run(WED + 15 * 6e4);
    ok(r.mails.map(m => m.to).sort().join() === 'anna@example.org,dan@example.org,yan@example.org' && !r.sms.length, '…the next run sends the waiting emails');
    reset(); SMS_AUTH = 401; put('smsUse/2027-03', { sent: 1 });
    r = await run(WED, { FAKE_SMS: '', BULKSMS_TOKEN_ID: 'tok-id', BULKSMS_TOKEN_SECRET: 'tok-secret' });
    ok(smsChecks.length === 1 && !smsCalls.length && !doc('turnReminders/tnBen') && !doc('turnReminders/tnEve'), 'a BulkSMS token that fails: checked once, nothing claimed by SMS, nothing sent');
    ok(doc('smsUse/2027-03').sent === 1, 'and the month’s SMS count does not move');
    ok(r.mails.length === 3, 'email still goes');
    ok(/BulkSMS refused the API token/.test(r.stdout) && /BULKSMS_TOKEN_ID/.test(r.stdout) && /BULKSMS_TOKEN_SECRET/.test(r.stdout) && /2 waiting for the BulkSMS token to work/.test(r.stdout) && r.err && !/tok-/.test(r.stdout) && !PRIVATE.test(r.stdout),
      'the log says so, names the secrets (never the token), and the run fails');
    reset(); r = await run(WED, { FAKE_SMS: '', BULKSMS_TOKEN_ID: 'tok-id', BULKSMS_TOKEN_SECRET: 'tok-secret' });
    ok(smsChecks.length === 1 && smsCalls.length === 1 && !r.err && !/it works/.test(r.stdout), 'a token that works: checked once per run, then the SMS go in one request (a run on the timetable doesn’t say “it works”)');

    console.log('The trial run (started by hand)');
    reset({ cfg: { remindOn: false } });
    r = await run(WED, { GITHUB_EVENT_NAME: 'workflow_dispatch', FAKE_SMS: '', BULKSMS_TOKEN_ID: 'tok-id', BULKSMS_TOKEN_SECRET: 'tok-secret' });
    ok(!r.err && !r.mails.length && !r.sms.length && !smsCalls.length && smsChecks.length === 1 && /reminders are off/.test(r.stdout), 'with reminders off: both checks are made, and nothing is sent');
    ok(/Gmail sign-in: it works/.test(r.stdout) && /BulkSMS token: it works/.test(r.stdout) && !PRIVATE.test(r.stdout), 'and the log says each works');
    reset(); SMS_AUTH = 401;
    r = await run(sast(2027, 3, 10, 21, 0), { GITHUB_EVENT_NAME: 'workflow_dispatch', FAKE_MAIL_SIGNIN: 'down' });
    ok(r.err && /Gmail didn’t answer the sign-in check/.test(r.stdout) && !/Gmail refused|Gmail sign-in: it works/.test(r.stdout) && !r.mails.length && !PRIVATE.test(r.stdout),
      'a run started by hand while Gmail doesn’t answer: it fails (the trial hasn’t proved the password) and says Gmail didn’t answer');
    r = await run(sast(2027, 3, 10, 21, 0), { GITHUB_EVENT_NAME: 'workflow_dispatch', FAKE_MAIL_SIGNIN: 'fail', FAKE_SMS: '', BULKSMS_TOKEN_ID: 'tok-id', BULKSMS_TOKEN_SECRET: 'tok-secret' });
    ok(r.err && /quiet hours/.test(r.stdout) && /Gmail refused/.test(r.stdout) && /BulkSMS refused/.test(r.stdout) && !r.mails.length && !smsCalls.length && !PRIVATE.test(r.stdout),
      'in quiet hours with a wrong password and a wrong token: both found, said plainly, and the run fails');
    reset({ cfg: { remindOn: false } }); r = await run(WED, { FAKE_SMS: '', BULKSMS_TOKEN_ID: 'tok-id', BULKSMS_TOKEN_SECRET: 'tok-secret' });
    ok(!smsChecks.length && !/it works/.test(r.stdout), 'an hourly run while reminders are off checks nothing');
    reset({ cfg: { remindOn: false } }); r = await run(WED, { GITHUB_EVENT_NAME: 'workflow_dispatch', FAKE_MAIL: '', FAKE_SMS: '' });
    ok(!r.err && !smsChecks.length && /email isn’t set up/.test(r.stdout) && /SMS isn’t set up/.test(r.stdout), 'a trial run without the secrets: nothing to check, and it says they aren’t set up');

    console.log('Older scheduled positions (made before drafts) and the index');
    const RC = require('../js/roster.js'), older = turn('p1'); delete older.periodId; delete older.teamId;   // before 0.138.2, prepared once already: published, but no month or team
    reset(); put('assignments/tnAnna', older); INDEX = true;
    r = await run(WED);
    ok(!r.mails.some(m => m.to === 'anna@example.org') && r.mails.length === 2, 'with the index made, an older position with no month is never found: no email');
    const prepared = Object.assign({}, older, RC.prepareFields(older, doc('services/s14'), doc('positions/pSound'), '2027-03-09'));   // what "Prepare the rosters" writes
    ok(prepared.state === 'published' && prepared.periodId === '2027-03' && prepared.teamId === 'tSound', 'preparing gives it its state, its month and its team');
    reset(); put('assignments/tnAnna', prepared); INDEX = true;
    r = await run(WED);
    ok(r.mails.some(m => m.to === 'anna@example.org') && JSON.stringify(doc('turnReminders/tnAnna').mail) === '["first:p1"]' && !/index for published turns/.test(r.stdout),
      'once prepared, the robot finds it through the index, and the reminder goes');

    console.log('Before the index is made');
    reset(); INDEX = false; r = await run(WED);
    ok(!r.err && r.mails.length === 3 && /index for published turns isn’t made yet/.test(r.stdout), 'it reads every published turn instead, and says so');

    console.log('Reading less: a full reading only when a reminder can have become due');
    // The church as it is most hours: everyone told, no chain asking
    const settle = async (o) => { reset(o); delete DB['serveSwaps/tnFay']; delete DB['serveSwaps/tnHal']; put('remindTo/p3', { email: 'cara@example.org', mobile: '', name: 'Cara', lang: 'en' }); put('remindTo/p7', { email: 'gus@example.org', mobile: '', name: 'Gus', lang: 'en' }); return run(WED); };
    const sent = x => x.mails.length + x.sms.length, state = () => doc('robotStatus/reminders').state, fullAt = () => doc('robotStatus/reminders').fullAt;
    const noted = () => Object.keys(DB).filter(k => k.startsWith('turnReminders/')).map(k => k + JSON.stringify([DB[k].data.mail, DB[k].data.sms])).sort().join();
    r = await settle();
    ok(!r.err && sent(r) === 6 && fullAt() === WED && state() === 'reminders are on', 'the first run reads fully and keeps when');
    r = await run(WED + HOUR);
    ok(!sent(r) && r.reads <= 6 && doc('robotStatus/reminders').reads === r.reads && fullAt() === WED && /nothing new due/.test(r.stdout), 'nothing can have become due: ' + r.reads + ' reads (6 or fewer), and nothing sent');
    ok(!queries.some(q => ['services', 'assignments', 'teams', 'positions', 'remindPrefs', 'turnReminders', 'away'].indexOf(q.coll) >= 0) && !calls.slice(-8).some(c => /smsUse|services|teams/.test(c.path)), '…no service, team, scheduled position, choice, note or SMS count is read');
    ok(!PRIVATE.test(r.stdout) && doc('robotStatus/reminders').noCopy === 0, '…and the log is counts only');
    r = await run(sast(2027, 3, 11, 7, 17)); const morning = fullAt();
    let day = 0; for (let h = 8; h <= 9; h++) { r = await run(sast(2027, 3, 11, h, 17)); day += fullAt() !== morning; }
    r = await run(sast(2027, 3, 11, 10, 17)); const ten = fullAt();
    for (let h = 11; h <= 19; h++) { r = await run(sast(2027, 3, 11, h, 17)); day += fullAt() !== ten; }
    ok(morning === sast(2027, 3, 11, 7, 17) && ten === sast(2027, 3, 11, 10, 17) && day === 0, 'over a day: one full reading after quiet hours and one after the reminder times (10:00), none in between');
    r = await run(sast(2027, 3, 11, 21, 17));
    ok(r.reads <= 4 && /quiet hours/.test(r.stdout) && fullAt() === ten, 'quiet hours: ' + r.reads + ' reads, and nothing counts as read');
    // A missed run
    reset(); put('assignments/tnAnna', turn('p1', { status: 'pending' })); r = await run(sast(2027, 3, 12, 9, 17));
    ok(JSON.stringify(doc('turnReminders/tnDan').mail) === '["first:p4"]', 'before a missed run: Dan has had Wednesday’s');
    r = await run(sast(2027, 3, 12, 13, 17));   // 10:17, 11:17 and 12:17 never ran
    ok(r.mails.map(m => m.to).sort().join() === 'anna@example.org,dan@example.org' && JSON.stringify(doc('turnReminders/tnDan').mail) === '["first:p4","last:p4"]' && fullAt() === sast(2027, 3, 12, 13, 17), 'the runs of 10:17 to 12:17 are missed: the run at 13:17 catches up');
    // A month published at 11:00
    await settle(); put('services/s2may', { date: '2027-04-01', time: '10:00', name: 'April' });
    const may = (o) => put('assignments/tnAnnaApr', turn('p1', Object.assign({ serviceId: 's2may', periodId: '2027-04', state: 'draft', askedAt: undefined }, o)));
    may(); put('rosterPeriods/2027-04', { state: 'draft', teams: {} });
    r = await run(sast(2027, 3, 30, 10, 17));
    ok(!r.mails.some(m => /1 Apr/.test(m.text)) && !doc('turnReminders/tnAnnaApr') && fullAt() === sast(2027, 3, 30, 10, 17), 'a draft month: nothing');
    may({ state: 'published', askedAt: sast(2027, 3, 30, 11, 0) }); put('rosterPeriods/2027-04', { state: 'published', publishedAt: '2027-03-30 09:00' });
    r = await run(sast(2027, 3, 30, 11, 17));
    ok(r.mails.length === 1 && r.mails[0].to === 'anna@example.org' && JSON.stringify(doc('turnReminders/tnAnnaApr').mail) === '["first:p1"]' && fullAt() === sast(2027, 3, 30, 11, 17), 'a month published at 11:00 is picked up at the next run (11:17)');
    r = await run(sast(2027, 3, 30, 12, 17));
    ok(!sent(r) && r.reads <= 6 && fullAt() === sast(2027, 3, 30, 11, 17), '…once: the run after it reads nothing more (' + r.reads + ' reads)');
    put('rosterPeriods/2027-04', { state: 'published', publishedAt: '2027-03-30 09:05' });   // written late by a phone whose clock is behind
    r = await run(sast(2027, 3, 30, 13, 17));
    ok(fullAt() === sast(2027, 3, 30, 13, 17), 'published again, by a clock an hour behind: read fully again');
    // Someone added after the day's reminder time: at the next reading, never too late for the service
    await settle(); await run(sast(2027, 3, 13, 10, 17));
    put('assignments/tnYan', turn('p11'));
    r = await run(sast(2027, 3, 13, 14, 17)); ok(!sent(r) && r.reads <= 6, 'put on Sunday 10:00’s roster on Saturday at 14:00: not within the hour (the known cost)');
    r = await run(sast(2027, 3, 14, 7, 17)); ok(r.mails.map(m => m.to).join() === 'yan@example.org', '…but at the next reading, before the service (Sunday 07:17)');
    for (const [time, when, what] of [['08:00', sast(2027, 3, 13, 14, 17), 'a service at 08:00 on Sunday: put on it on Saturday at 14:00'], ['18:00', sast(2027, 3, 14, 14, 17), 'a service at 18:00 today: put on it at 14:00']]) {
      await settle(); put('services/s14', { date: '2027-03-14', time, name: 'Other' }); await run(sast(2027, 3, 13, 10, 17)); await run(sast(2027, 3, 14, 10, 17) > when ? when - 3 * HOUR : sast(2027, 3, 14, 10, 17));
      put('assignments/tnYan', turn('p11')); const before = fullAt();
      r = await run(when);
      ok(r.mails.map(m => m.to).join() === 'yan@example.org' && fullAt() === before && /a service is near/.test(r.stdout) && !queries.some(q => q.coll === 'services' && !/LESS_THAN_OR_EQUAL "2027-03-14"/.test(q.filters.join())), what + ' – the next reading would be too late, so within the hour, reading only the services up to then');
    }
    // Settings, switching on, the ways, copies made a moment later
    await settle({ cfg: { firstBefore: 3 } }); ok(!r.err && !doc('turnReminders/tnAnna'), 'the first reminder set to 3 days before: nothing on Wednesday');
    put('rosterConfig/main', { remindOn: true, smsOn: true, smsLimit: 5, firstBefore: 4 }); r = await run(WED + HOUR);
    ok(sent(r) === 6, '…set back to 4: a change of the settings is read at the next run');
    await settle({ cfg: { remindOn: false } }); r = await run(WED + HOUR); ok(!sent(r) && r.reads <= 5, 'reminders off: ' + r.reads + ' reads');
    put('rosterConfig/main', { remindOn: true, smsOn: true, smsLimit: 5 }); const copy1 = DB['remindTo/p1']; delete DB['remindTo/p1'];
    r = await run(WED + 2 * HOUR); ok(sent(r) === 5 && !r.mails.some(m => m.to === 'anna@example.org'), 'switched on: everything already due goes at the next run, except to someone whose copy of an address isn’t made yet');
    DB['remindTo/p1'] = copy1; r = await run(WED + 3 * HOUR); ok(r.mails.map(m => m.to).join() === 'anna@example.org', '…who gets it an hour later, once an app has made the copy');
    r = await run(WED + 4 * HOUR); ok(r.reads <= 6, '…and then it reads little again (' + r.reads + ')');
    r = await settle(); await run(WED + HOUR, { FAKE_MAIL: '' }); r = await run(WED + 2 * HOUR); ok(fullAt() === WED + 2 * HOUR, 'a way set up or taken away: read fully at the next run');
    // A chain, with reminders off and on
    reset({ cfg: { remindOn: false } }); r = await run(WED);
    ok(doc('serveSwaps/tnFay').toId === 'p11' && doc('messages/chain_tnFay_2') && doc('serveSwaps/tnHal').status === 'needed' && JSON.stringify(doc('messages/needed_tnHal').to.slice().sort()) === '["p08","p09"]' && r.reads <= 12, 'reminders off: chains still move on, and the leaders are told (' + r.reads + ' reads)');
    reset(); await run(WED - 20 * 6e4);   // 10:10: full; both chains moved on, Yan asked by email
    ok(doc('turnReminders/tnFay'), 'Yan is asked');
    put('serveSwaps/tnFay', Object.assign({}, doc('serveSwaps/tnFay'), { untilMs: WED + HOUR })); const f0 = (doc('robotStatus/reminders').again = 0, fullAt());
    put('remindTo/p12', { email: 'xia@example.org', mobile: '', name: 'Xia', lang: 'en' });
    r = await run(WED + 2 * HOUR);
    ok(r.mails.length === 1 && r.mails[0].to === 'xia@example.org' && /Can you take a place/.test(r.mails[0].text) && fullAt() === f0, 'a chain that moves on between full readings: the next person is asked by email in the same run');
    r = await run(WED + 3 * HOUR); ok(!sent(r) && r.reads <= 7, '…once; while they are asked, a run costs ' + r.reads + ' reads');
    // Its own note can't be read
    await settle(); NO_STATUS = true; put('assignments/tnYan', turn('p11'));
    r = await run(WED + HOUR); ok(!r.err && r.mails.map(m => m.to).join() === 'yan@example.org' && state() === 'reminders are on' && /can’t read its own note/.test(r.stdout) && !PRIVATE.test(r.stdout), 'the rule not published yet: every run reads fully, sends what is due, and says why');
    r = await run(WED + 2 * HOUR); ok(!r.err && !sent(r) && fullAt() === WED + 2 * HOUR, '…and nobody gets anything twice');
    reset(); NO_SERVICE_IN = true; r = await run(WED); ok(!r.err && r.mails.length === 3 && r.sms.length === 2 && /read by month/.test(r.stdout), 'the question by service refused: it asks by month as before, and says so');
    await settle(); r = await run(WED + HOUR, { GITHUB_EVENT_NAME: 'workflow_dispatch' }); ok(fullAt() === WED + HOUR, 'a run started by hand reads fully');

    // Phone notifications: the data is there (step push-data-opus), the robot doesn't send them yet (step 5)
    reset(); put('settings/church', Object.assign({}, DB['settings/church'].data, { push: { on: true, key: 'B' + 'x'.repeat(86), wait: 3 } })); put('pushTo/p1', { subs: ['made up'] }); calls.length = 0;
    r = await run(WED); ok(!r.err && r.mails.length === 3 && r.sms.length === 2 && !queries.some(q => /^push/.test(q.coll)) && !calls.some(c => /push(To|Queue)/.test(c.path)) && !/"p(nudge|first|last|ask):/.test(JSON.stringify(r.wrote)), 'with phone notifications switched on: the same emails and SMS as before, and no one’s devices are looked at');

    console.log('A church of 500: 250 serving, three services a week, a quarter published');
    big(); for (let h = 15; h <= 19; h++) r = await run(sast(2027, 3, 9, h, 17));
    let total = 0, most = 0, fulls = 0, told = 0; const start = sast(2027, 3, 10, 0, 17);
    for (let h = 0; h < 24; h++) { const f = fullAt(); r = await run(start + h * HOUR); total += r.reads; told += sent(r); if (fullAt() !== f) { fulls++; most = Math.max(most, r.reads); } }
    console.log('    Wednesday: ' + total + ' reads in 24 runs; ' + fulls + ' full readings, the dearest ' + most + '; ' + told + ' emails');
    ok(told > 0 && fulls === 2 && total < 1300, 'a Wednesday, with a service at 18:00, costs ' + total + ' reads (the robot before this step: about 13,400)');
  } finally {
    [cfgPath, mailFile, smsFile].forEach(f => { try { fs.unlinkSync(f); } catch (e) {} });
    srv.close();
    console.log(fails ? '\n' + fails + ' FAILED' : '\nAll roster reminder robot tests passed');
    process.exit(fails ? 1 : 0);
  }
});
