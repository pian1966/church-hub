// Run: node tests/care-reminders.test.js – the pastoral care reminder robot (robot/care-reminders.js) against stand-in Google servers.
// The stand-in database keeps the parts of firestore.rules "Pastoral care and visits" and remindTo that the robot leans on: it may list
// careDue and the open careFlags, read and write careSent and robotStatus, and open one copy of an address at a time – only after writing
// which timetable it is about, only while that timetable names the person and pastoral care reminders are on, for 10 minutes, and never
// for someone who has left or died. Every other read (the care list, visits, notes, needs, People, messages…) is refused and noted.
// Nothing is really sent (FAKE_MAIL writes it to a file). Made-up people only.
const http = require('http'), { execFile } = require('child_process'), path = require('path'), fs = require('fs'), os = require('os');
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ✓ ' : '  ✗ ') + msg); if (!cond) fails++; };
const R = require('../robot/robot.js');
const V = require('../js/visits.js');
const M = require('../robot/care-reminders.js');
const Phone = require('./fixtures/push-phone.js');   // made-up phones and a made-up church's key
// The church's clock is South Africa (UTC+2): sast(2027, 3, 8, 9) is Monday 8 March 2027, 09:00
const sast = (y, m, d, h, min) => Date.UTC(y, m - 1, d, h - 2, min || 0);
const MON9 = sast(2027, 3, 8, 9);

console.log('Words and the pure parts (js/visits.js)');
ok(V.sentKey('p19', 'late:2027-03-08:vis') === 'p19_late_2027-03-08_vis', 'a note’s key: timetable, code, date and person');
const tt = [{ id: 'p19', items: ['late:2027-03-08:vis', 'late:2027-03-05:vis', 'contact:2027-03-09:vis', 'ccheck:2027-03-08:vis', 'late:2027-03-08:x'], to: ['vis'], ini: 'SP' },
  { id: 'p20', items: ['contact:2027-03-08:vis'], to: ['vis'], ini: 'AK' }, { id: 'p21', items: ['contact:2027-03-08:vis'], to: ['vis'], ini: 'JM' }];
const due = V.robotDue(tt, ['p21_contact_2027-03-08_vis'], '2027-03-08', 2);
ok(due.vis.map(x => x.key).join() === 'p19_late_2027-03-08_vis,p20_contact_2027-03-08_vis' && !due.x,
  'robotDue: what is due today or in the last 2 days, to someone the timetable names, never ccheck, never a key that went – the same code and day about two people are two reminders');
const late = V.robotDue([{ id: 'p30', items: ['help:2027-03-07:h1', 'pray:2027-03-07:co', 'late:2027-03-07:vis', 'help:2027-03-06:h1', 'help:2027-03-08:h2', 'pray:2027-03-08:rec'], to: ['h1', 'co', 'vis', 'h2', 'rec'], ini: 'TM' }], [], '2027-03-08', 2);
ok(!late.h1 && !late.co && late.vis.map(x => x.key).join() === 'p30_late_2027-03-07_vis' && late.h2.length === 1 && late.rec.length === 1,
  'robotDue: the two that say "tomorrow" (help, pray) go only on their own day – a day or two late they are dropped; a late visit from yesterday still goes');
ok(V.visitWeek('vis', [{ id: 'p20', items: ['late:2027-03-10:vis'], to: ['vis'], ini: 'AK', due: '2027-03-09' }, { id: 'p22', items: ['late:2027-03-03:vis'], to: ['vis'], ini: 'OD', due: '2027-03-02' },
  { id: 'p23', items: ['late:2027-03-10:co'], to: ['co'], ini: 'NO', due: '2027-03-09' }], '2027-03-08').map(x => x.ini + x.day).join() === 'AK2027-03-09',
  'visitWeek: this week’s visits of this visitor only, initials and day');
const S0 = { ministers: [{ id: 'rec', name: 'R' }, { id: 'pas2', name: 'P' }], seniorPastorId: 'rec', careConcernIds: ['cw', 'pas2', 'rec'], careCoordIds: ['co', 'dep'] };
ok(V.flagTo('concern', S0).join() === 'rec,pas2' && V.flagTo('minister', S0).join() === 'cw' && V.flagTo('ref', S0).join() === 'co,dep,rec',
  'flagTo: a concern to every pastor; about a minister to the concern contacts who are not pastors; a referral to the coordinator, deputy and Rector');
ok(V.flagTo('minister', Object.assign({}, S0, { ministers: [] })).length === 0, '… and while the list of pastors is missing, a concern about a minister goes to nobody by email');
const t1 = M.texts([{ code: 'late', ini: 'SP' }, { code: 'late', ini: 'BL' }, { code: 'visit' }], [{ ini: 'AK', day: '2027-03-09' }], { name: 'Vera' }, 'St Example’s', 'en');
ok(/^Dear Vera,\n\nYour visits this week: AK \(Tue\)\nA visit is overdue: SP, BL\n/.test(t1.text) && /St Example’s/.test(t1.subject), 'one email: their own lines, initials and days only');
ok(M.texts([{ code: 'visit' }], [], {}, '', 'en') === null, 'a Monday with no visits this week: nothing to say');
ok(/Liewe Vera/.test(M.texts([{ code: 'f_concern' }], [], { name: 'Vera' }, 'X', 'af').text), 'in the person’s language');

// ---- stand-in Google servers ----
const DB = {}, forbidden = [], pointers = [], deletes = [];
let TIME = MON9, stamp = 0, RACE = null, TROUBLE = null;
// Phones: what reached the notification service (all of it: the address, the headers, the sealed letter opened with that phone's own keys), its answers, whose devices were opened
const SVC = 'https://fcm.googleapis.com/fcm/send/', CH = Phone.church(), OTHER = Phone.church(), PHONES = {};
let pushes = [], ANSWER = {}, opened = [], PUSH_RULES = 200, READS = 0, QUIET_DOWN = false;
const put = (p, data) => { DB[p] = { data, updateTime: 't' + (++stamp) }; };
const docJSON = (p) => ({ name: 'projects/demo/databases/(default)/documents/' + p, fields: R.toValue(DB[p].data).mapValue.fields, updateTime: DB[p].updateTime });
const err = (code, status) => { const e = new Error(status); e.code = code; e.status = status; return e; };
const st = () => (DB['settings/church'] || {}).data || {};
// remindTo: the rules' about() for care_<timetable>, and okCopy's "left or died" (gone) and "matches People" (stale)
const about = (pid, ft) => { const m = /^care_(.+)$/.exec(ft || ''), t = m && DB['careDue/' + m[1]]; return !!t && (t.data.to || []).indexOf(pid) >= 0 && st().careRemindOn === true; };
const MAY_GET = /^(settings\/church|rosterConfig\/main|careSent\/[0-9-]+|remindTo\/[^/]+)$/;
function checkWrite(p, before, after) {
  const [coll, id] = p.split('/');
  if (coll === 'remindTo') {
    if (!before) throw err(400, 'FAILED_PRECONDITION');
    const keys = Object.keys(after).filter(k => JSON.stringify(after[k]) !== JSON.stringify(before[k]));
    if (keys.some(k => ['forTurn', 'forAt'].indexOf(k) < 0) || !about(id, after.forTurn)) throw err(403, 'PERMISSION_DENIED');
    pointers.push(id);
  } else if (coll === 'pushTo') {   // the robot only takes entries out of subs
    const had = (before || {}).subs || [];
    if (!before || Object.keys(after).some(k => k !== 'subs' && JSON.stringify(after[k]) !== JSON.stringify(before[k])) || JSON.stringify(after.subs) !== JSON.stringify(had.filter(x => after.subs.indexOf(x) >= 0))) throw err(403, 'PERMISSION_DENIED');
  } else if (coll === 'careSent') { if (!/^\d{4}-\d{2}$/.test(id)) throw err(403, 'PERMISSION_DENIED'); }
  else if (coll !== 'robotStatus') { forbidden.push('write ' + p); throw err(403, 'PERMISSION_DENIED'); }
}
const srv = http.createServer((req, res) => {
  let body = ''; const bits = []; req.on('data', c => { body += c; bits.push(c); }); req.on('end', () => {
    const u = new URL(req.url, 'http://x'), send = (code, j) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(j)); };
    if (u.pathname.startsWith('/push/')) {
      const to = decodeURIComponent(u.pathname.slice(6)), raw = Buffer.concat(bits); let letter = '?'; try { letter = Phone.open(raw, PHONES[to]); } catch (e) {}
      pushes.push({ to: to.slice(SVC.length), letter, size: raw.length, headers: JSON.stringify(req.headers), mailsBefore: lines(mailFile).length }); res.writeHead(ANSWER[to] || 201); return res.end();
    }
    if (u.pathname.endsWith('/accounts:signInWithPassword')) {
      const b = JSON.parse(body);
      return b.email === 'robot@example.com' && b.password === 'secret' ? send(200, { idToken: 'TOKEN' }) : send(400, { error: { message: 'INVALID_PASSWORD' } });
    }
    if (req.headers.authorization !== 'Bearer TOKEN') return send(403, { error: { status: 'PERMISSION_DENIED' } });
    if (u.pathname.endsWith(':runQuery')) {
      const q = JSON.parse(body).structuredQuery, coll = q.from[0].collectionId, f = (q.where || {}).fieldFilter;
      if (coll !== 'careFlags' || !f || f.field.fieldPath !== 'open' || !R.fromValue(f.value)) { forbidden.push('query ' + coll); return send(403, [{ error: { status: 'PERMISSION_DENIED' } }]); }
      READS++;
      const hits = Object.keys(DB).filter(k => k.startsWith('careFlags/') && DB[k].data.open === true);
      return send(200, hits.length ? hits.map(k => ({ document: docJSON(k) })) : [{ readTime: 'x' }]);
    }
    if (u.pathname.endsWith(':commit')) {
      const writes = JSON.parse(body).writes, plan = [];
      const paths = writes.map(w => decodeURIComponent((w.update ? w.update.name : w.delete).split('/documents/')[1]));
      if (RACE && paths[0] === RACE.path && RACE.left-- === 0) { const d = DB[RACE.path]; put(RACE.path, Object.assign({}, d ? d.data : {}, RACE.data)); RACE = null; }   // another run claimed first
      const trouble = TROUBLE && paths[0].startsWith('careSent/') && writes[0].update && (writes[0].update.fields.sent) && --TROUBLE.n === 0;
      try {
        for (const w of writes) {
          const p = decodeURIComponent((w.update ? w.update.name : w.delete).split('/documents/')[1]), cur = DB[p];
          if (w.currentDocument && w.currentDocument.exists === false && cur) throw err(400, 'FAILED_PRECONDITION');
          if (w.currentDocument && w.currentDocument.exists === true && !cur) throw err(400, 'FAILED_PRECONDITION');
          if (w.currentDocument && w.currentDocument.updateTime && (!cur || cur.updateTime !== w.currentDocument.updateTime)) throw err(400, 'FAILED_PRECONDITION');
          if (w.delete) { if (!p.startsWith('careSent/')) { forbidden.push('delete ' + p); throw err(403, 'PERMISSION_DENIED'); } plan.push([p, null]); continue; }
          const next = Object.assign({}, cur ? cur.data : {});
          (w.updateMask ? w.updateMask.fieldPaths : Object.keys(w.update.fields)).forEach(k => { if (w.update.fields[k]) next[k] = R.fromValue(w.update.fields[k]); else delete next[k]; });
          (w.updateTransforms || []).forEach(t => { if (t.setToServerValue === 'REQUEST_TIME') next[t.fieldPath] = TIME; });
          checkWrite(p, cur ? cur.data : null, next); plan.push([p, next]);
        }
      } catch (e) { return send(e.code, { error: { status: e.status, message: e.message } }); }
      if (trouble && TROUBLE.other) plan.forEach(([p, next]) => {   // another run's claim of the same keys landed instead (its own mark); this one is lost
        const was = ((DB[p] || {}).data || {}).sent || {};
        if (next && next.sent) Object.keys(next.sent).forEach(k => { if (!was[k]) next.sent[k] = TROUBLE.other; });
      });
      const results = plan.map(([p, next]) => { if (next) put(p, next); else { delete DB[p]; deletes.push(p); } return { updateTime: next ? DB[p].updateTime : 'gone' }; });
      if (trouble) { TROUBLE = null; return send(503, { error: { status: 'UNAVAILABLE', message: 'trouble' } }); }   // written, the answer lost
      return send(200, { writeResults: results });
    }
    const m = u.pathname.match(/\/documents\/?(.*)$/), p = m ? decodeURIComponent(m[1]) : '';
    if (req.method === 'GET' && p.split('/').length === 1) {   // a list: only the timetables
      if (p !== 'careDue') { forbidden.push('list ' + p); return send(403, { error: { status: 'PERMISSION_DENIED' } }); }
      return send(200, { documents: Object.keys(DB).filter(k => k.startsWith(p + '/')).map(docJSON) });
    }
    if (req.method === 'GET') {
      READS++;
      if (QUIET_DOWN && p === 'rosterConfig/main') return send(503, { error: { status: 'UNAVAILABLE' } });   // the quiet hours can't be read
      if (p.startsWith('pushTo/')) { opened.push(p.split('/')[1]); if (PUSH_RULES !== 200) return send(PUSH_RULES, { error: { status: PUSH_RULES === 403 ? 'PERMISSION_DENIED' : 'UNAVAILABLE' } }); }
      else if (!MAY_GET.test(p)) { forbidden.push('get ' + p); return send(403, { error: { status: 'PERMISSION_DENIED' } }); }
      if (p.startsWith('remindTo/')) {
        const d = DB[p], id = p.split('/')[1]; if (!d) return send(404, { error: { status: 'NOT_FOUND' } });
        if (!d.data.forTurn || !(TIME < d.data.forAt + 10 * 6e4) || !about(id, d.data.forTurn) || d.data.gone || d.data.stale) return send(403, { error: { status: 'PERMISSION_DENIED' } });
      }
      return DB[p] ? send(200, docJSON(p)) : send(404, { error: { status: 'NOT_FOUND' } });
    }
    send(404, {});
  });
});

// ---- made-up church: care subjects with full names, a hospital and a ward (in records the robot may never read) ----
function reset(o) {
  Object.keys(DB).forEach(k => delete DB[k]); forbidden.length = 0; pointers.length = 0; deletes.length = 0; RACE = null; TROUBLE = null; ANSWER = {}; PUSH_RULES = 200; QUIET_DOWN = false;
  put('settings/church', Object.assign({ churchName: 'St Example’s', modules: { visits: true, messages: true }, careRemindOn: true, careCoordIds: ['co', 'dep'], seniorPastorId: 'rec',
    careConcernIds: ['cw', 'pas2'], ministers: [{ id: 'rec', name: 'Rhoda Rector' }, { id: 'pas2', name: 'Paul Pastor' }], carePrayGroup: 'gPray', secretaryIds: ['sec'] }, (o || {}).st));
  put('rosterConfig/main', Object.assign({ remindOn: false }, (o || {}).cfg));
  put('people/p19', { firstName: 'Samuel', lastName: 'Peterson', email: 'samuel@example.org' });
  put('care/p19', { level: 2, why: 'ill', place: 'St Mary Hospital', ward: 'Ward 7', card: { name: 'Samuel Peterson' }, visitors: ['vis'] });
  put('visitNotes/n1', { pid: 'p19', text: 'Operation on Tuesday at St Mary Hospital, Ward 7' });
  put('careNeeds/nd1', { pid: 'p19', who: 'h1', text: 'Meals for Samuel' });
  // Timetables (careDue): codes, dates, ids and initials only – as Visits.schedule writes them
  put('careDue/p19', { items: ['late:2027-03-08:vis', 'help:2027-03-08:h1', 'contact:2027-03-12:vis'], to: ['vis', 'h1', 'co'], ini: 'SP', due: '2027-03-07' });
  put('careDue/p25', { items: ['late:2027-03-06:vis', 'late3:2027-03-08:ld', 'late3:2027-03-08:co'], to: ['vis', 'ld', 'co'], ini: 'BL', due: '2027-03-05' });
  put('careDue/p20', { items: ['late:2027-03-10:vis'], to: ['vis'], ini: 'AK', due: '2027-03-09' });
  put('careDue/p22', { items: ['late:2027-03-03:vis'], to: ['vis'], ini: 'OD', due: '2027-03-02' });   // 5 days ago: dropped, never sent late
  put('careDue/p21', { items: ['late:2027-03-08:gone'], to: ['gone'], ini: 'GG', due: '2027-03-07' });   // a carer marked as left
  put('careDue/p23', { items: ['late:2027-03-08:ghost'], to: [], ini: 'GH', due: '2027-03-07' });    // names nobody: never opens ghost's address
  put('careDue/u_vis', { items: ['visit:2027-03-08:vis'], to: ['vis'], ini: '', due: '' });
  put('careDue/u_v2', { items: ['visit:2027-03-08:v2'], to: ['v2'], ini: '', due: '' });                 // no visits this week
  put('careDue/_church', { items: ['list:2027-03-08:co', 'list:2027-03-08:rec', 'round:2027-03-08:pas2', 'ccheck:2027-03-08:rec'], to: ['co', 'dep', 'rec', 'pas2', 'cw', 'sec'], ini: '', due: '' });
  // Flags: a concern, a concern about a minister, a referral; one dealt with, one from long ago
  const at = (days) => new Date(MON9 - days * 864e5).toISOString();
  put('careFlags/f1', { kind: 'concern', open: true, at: at(0.5), by: 'vis' });
  put('careFlags/f2', { kind: 'minister', open: true, at: at(0.2), by: 'vis' });
  put('careFlags/f3', { kind: 'ref', open: true, at: at(1), by: 'm9' });
  put('careFlags/f4', { kind: 'concern', open: false, at: at(2), by: 'vis', doneAt: at(1) });
  put('careFlags/f5', { kind: 'concern', open: true, at: at(40), by: 'vis' });
  // Copies of an address (what People says)
  const copy = (pid, name, lang, extra) => put('remindTo/' + pid, Object.assign({ email: pid + '@example.org', mobile: '', name, lang: lang || 'en' }, extra));
  copy('vis', 'Vera', 'af'); copy('ld', 'Leo'); copy('co', 'Cora'); copy('dep', 'Dina'); copy('rec', 'Rhoda'); copy('pas2', 'Paul'); copy('cw', 'Carl'); copy('h1', 'Hope', 'zu');
  copy('gone', 'Gail', 'en', { gone: true }); copy('ghost', 'Gus'); copy('pt', 'Pria'); copy('v2', 'Val'); copy('sec', 'Sue');
  put('careSent/2026-12', { sent: { old: 1 } }); put('careSent/2027-01', { sent: { older: 1 } }); put('careSent/2027-02', { sent: {} });
}

const mailFile = path.join(os.tmpdir(), 'care-mail-' + process.pid + '.jsonl'), cfgPath = path.join(os.tmpdir(), 'care-reminders-config-' + process.pid + '.js');
const lines = f => { try { return fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse); } catch (e) { return []; } };
function run(now, extraEnv) {
  TIME = now; pushes = []; opened = []; READS = 0; try { fs.unlinkSync(mailFile); } catch (e) {}
  const port = srv.address().port;
  return new Promise(resolve => execFile(process.execPath, [path.join(__dirname, '..', 'robot', 'care-reminders.js')], {
    env: Object.assign({}, process.env, { ROBOT_EMAIL: 'robot@example.com', ROBOT_PASSWORD: 'secret', FAKE_MAIL: mailFile, NOW: String(now), GMAIL_USER: '', GMAIL_APP_PASSWORD: '',
      GITHUB_EVENT_NAME: '', PUSH_KEY: '', PUSH_PAUSE: '5', PUSH_URL: 'http://127.0.0.1:' + port + '/push', FAKE_MAIL_SIGNIN: '', AUTH_URL: 'http://127.0.0.1:' + port + '/v1', FS_URL: 'http://127.0.0.1:' + port + '/v1', FIREBASE_CONFIG_FILE: cfgPath }, extraEnv || {})
  }, (e, stdout) => resolve({ err: e, stdout, mails: lines(mailFile), pushes: pushes.slice(), opened: opened.slice(), asked: READS })));
}
const doc = p => (DB[p] || {}).data;
const to = (r, pid) => r.mails.filter(m => m.to === pid + '@example.org');
const reads = (r) => +((/about (\d+)\./.exec(r.stdout) || [])[1]);
// Never in an email or the log: a care subject's name, a place, a care level or a word about health
const NEVER = /Samuel|Peterson|St Mary|Hospital|Ward|\bill\b|unwell|operation|death|bereave|level|Meals/i;
// Never in the public log: anyone's name, an address, initials, a date or an id
const LOG_PRIVATE = /Vera|Leo|Cora|Dina|Rhoda|Paul|Carl|Hope|Gail|Gus|Pria|Val|Sue|example\.org|2027-|\b(SP|BL|AK|OD|GG|GH)\b|\bp(19|2[0-5])\b|\bf[1-5]\b|St Example/;

srv.listen(0, '127.0.0.1', async () => {
  fs.writeFileSync(cfgPath, "window.CHURCH_HUB_FIREBASE = { apiKey: 'test-key', authDomain: 'x', projectId: 'demo', appId: 'x' };\n");
  try {
    console.log('A Monday morning');
    reset();
    let r = await run(MON9);
    ok(!r.err, 'the run succeeds');
    ok(r.mails.length === 11, 'eleven emails: five about something waiting, six with the day’s reminders (' + r.mails.length + ')');
    ok(r.mails.every(m => !NEVER.test(m.subject + ' ' + m.text)) && !NEVER.test(r.stdout), 'no care subject’s name, place, care level or health word in any email or in the log – only initials');
    ok(!LOG_PRIVATE.test(r.stdout), 'the public log: counts only – no names, addresses, initials, dates or ids');
    ok(forbidden.length === 0, 'it never asked for the care list, visits, notes, needs, People or messages, and never listed the copies (' + forbidden.join(', ') + ')');
    const vis = to(r, 'vis');
    ok(vis.length === 1 && /Liewe Vera/.test(vis[0].text) && /AK \(/.test(vis[0].text) && /BL, SP/.test(vis[0].text) && !/OD/.test(vis[0].text) && !/GH|GG/.test(vis[0].text),
      'the visitor: one email in Afrikaans – this week’s visit (AK, Tuesday), the overdue ones (BL two days late, SP today), not the one 5 days old');
    ok(to(r, 'ld').length === 1 && /Still overdue \(3 days\): BL/.test(to(r, 'ld')[0].text), 'the group’s leader: still overdue, initials only, not who should have gone');
    ok(to(r, 'h1').length === 1 && /SP/.test(to(r, 'h1')[0].text), 'the helper: the day before, in their language');
    ok(to(r, 'co').length === 2 && to(r, 'co').some(m => /make contact with a person/.test(m.text)) && to(r, 'co').some(m => /BL/.test(m.text) && /list is ready/.test(m.text)),
      'the coordinator: the referral (at once) and the day’s email (still overdue, the Monday list)');
    const rec = to(r, 'rec');
    ok(rec.length === 2 && rec.some(m => /A concern is waiting/.test(m.text) && /make contact with a person/.test(m.text)) && !rec.some(m => /concern contacts/.test(m.text)),
      'the Rector: one email for the concern and the referral, one for the Monday list; the yearly check is Messages only');
    ok(to(r, 'cw').length === 1 && /A concern is waiting/.test(to(r, 'cw')[0].text), 'a concern about a minister: the concern contact who is not a pastor');
    const sent = Object.keys(doc('careSent/2027-03').sent || {});
    ok(sent.indexOf('flag_f2_cw') >= 0 && !sent.some(k => /^flag_f2_(pas2|rec)$/.test(k)) && to(r, 'pas2').filter(m => /A concern is waiting/.test(m.text)).length === 1,
      '… never to a pastor, even one on the concern list (the pastor hears only of the ordinary concern)');
    ok(!sent.some(k => /f4|f5/.test(k)), 'a concern dealt with, or one from long ago, is not emailed');
    ok(to(r, 'gone').length === 0 && sent.indexOf('p21_late_2027-03-08_gone') < 0, 'someone marked as left gets nothing (the rules refuse their copy), and it is not marked as sent');
    ok(pointers.indexOf('ghost') < 0 && to(r, 'ghost').length === 0, 'a timetable that does not name a person never opens that person’s address');
    ok(to(r, 'pt').length === 0 && to(r, 'sec').length === 0, 'the prayer team and anyone else not named: nothing');
    ok(to(r, 'v2').length === 0 && pointers.indexOf('v2') < 0 && sent.indexOf('u_v2_visit_2027-03-08_v2') >= 0, 'a visitor with no visits this week: no email, no address opened, noted so it isn’t tried again');
    ok(r.mails.every(m => m.fromName === 'St Example’s') && new Set(r.mails.map(m => m.to)).size === 8 && r.mails.every(m => !/,/.test(m.to)), 'from the church’s name, each to one person – never a group');
    ok(doc('careSent/2027-03').day === '2027-03-08', 'today’s reminders are noted as done');
    ok(!DB['careSent/2026-12'] && DB['careSent/2027-01'] && DB['careSent/2027-02'], 'its own notes more than 2 months old are deleted; the last two months stay');
    ok(/Also: [^\n]*\b1 old note deleted\b/.test(r.stdout), 'the log says how many old notes were really deleted (there was one)');
    const rs = doc('robotStatus/care');
    ok(rs && rs.sentMail === 11 && rs.noCopy === 1 && rs.flags === 3 && typeof rs.reads === 'number' && !LOG_PRIVATE.test(JSON.stringify(Object.assign({}, rs, { lastRun: '' }))), 'robotStatus/care: counts only');

    console.log('Again');
    r = await run(MON9 + 5 * 6e4);
    ok(r.mails.length === 0, 'run again in the same hour: nothing goes twice');
    r = await run(sast(2027, 3, 8, 15));
    ok(r.mails.length === 0, 'later the same day: nothing goes twice');
    ['f1', 'f2', 'f3', 'f5'].forEach(f => { DB['careFlags/' + f].data.open = false; });
    r = await run(sast(2027, 3, 8, 16));
    ok(r.mails.length === 0 && reads(r) <= 3, 'no flags open and today’s reminders gone: 3 reads or fewer (' + reads(r) + ')');
    put('careFlags/f6', { kind: 'concern', open: true, at: new Date(sast(2027, 3, 8, 16, 30)).toISOString(), by: 'vis' });
    r = await run(sast(2027, 3, 8, 22));
    ok(r.mails.length === 2 && to(r, 'rec').length === 1 && to(r, 'pas2').length === 1, 'a new concern at night is emailed to the pastors at once: quiet hours hold back the day’s reminders, never a flag');

    console.log('Quiet hours, the switch, the time of day');
    reset({ cfg: { quietFrom: '08:00', quietTo: '10:00' } });
    r = await run(MON9);
    ok(r.mails.length === 5 && !(doc('careSent/2027-03') || {}).day, 'inside the church’s quiet hours: the flags go, the day’s reminders wait');
    r = await run(sast(2027, 3, 8, 10, 30));
    ok(r.mails.length === 6 && doc('careSent/2027-03').day === '2027-03-08', '… and go once quiet hours end');
    reset();
    r = await run(sast(2027, 3, 8, 6, 30), {});
    ok(r.mails.length === 5 && !(doc('careSent/2027-03') || {}).day, 'before 07:00 (with no quiet hours): only the flags');
    reset(); delete DB['careSent/2026-12'];
    r = await run(MON9);
    ok(!r.err && doc('careSent/2027-03').day === '2027-03-08' && !/old note/.test(r.stdout) && deletes.length === 0, 'with no old notes the log says nothing about them, and the day is done all the same');
    reset(); put('careSent/2026-11', { sent: {} });
    r = await run(MON9);
    ok(/\b2 old notes deleted\b/.test(r.stdout) && !DB['careSent/2026-11'] && !DB['careSent/2026-12'], '… two old ones are two');
    reset({ st: { careRemindOn: false } });
    r = await run(MON9);
    ok(r.mails.length === 0 && reads(r) === 1 && pointers.length === 0, 'the switch off: nothing is read beyond the settings, nothing sent');
    reset({ st: { modules: { visits: false }, careRemindOn: true } });
    r = await run(MON9);
    ok(r.mails.length === 0 && pointers.length === 0, 'the Pastoral care app switched off: nothing');
    reset({ st: { ministers: [] } });
    r = await run(MON9);
    ok(!r.err && !to(r, 'cw').some(m => /A concern is waiting/.test(m.text)) && /The list of pastors isn’t in Settings yet/.test(r.stdout) && !/minister|concern/i.test(r.stdout),
      'the list of pastors not in Settings yet: a concern about a minister goes to nobody, and the public log says neither "minister" nor "concern"');
    // The log speaks about the settings, never about what is waiting (visits-robot-second-read-fable.md V6): with the list empty, one
    // concern about a minister open and one ordinary concern open print exactly the same log – and so does a run with no flag open
    const onlyFlag = async (kind) => {
      reset({ st: { ministers: [] } }); ['f1', 'f2', 'f3', 'f4', 'f5'].forEach(k => delete DB['careFlags/' + k]);
      if (kind) put('careFlags/f9', { kind, open: true, at: new Date(MON9 - 0.1 * 864e5).toISOString(), by: 'vis' });
      return run(sast(2027, 3, 8, 6, 30));   // flags only, so the day's reminders don't differ
    };
    const rMin = await onlyFlag('minister'), rCon = await onlyFlag('concern'), rNone = await onlyFlag('');
    ok(!rMin.err && !rCon.err && rMin.stdout === rCon.stdout && rMin.mails.length === 0 && rCon.mails.length === 0 && !/minister|concern/i.test(rMin.stdout),
      '… with the list empty, a run with a concern about a minister open and a run with an ordinary concern open print exactly the same log' + (rMin.stdout === rCon.stdout ? '' : ' (' + JSON.stringify([rMin.stdout, rCon.stdout]) + ')'));
    ok(/The list of pastors isn’t in Settings yet/.test(rNone.stdout) && /The list of pastors isn’t in Settings yet/.test(rMin.stdout),
      '… and the line about the list of pastors is printed with no flag open too: it tells nothing about what is waiting');
    reset(); r = await run(MON9);
    ok(!/list of pastors/.test(r.stdout), '… and not once the list of pastors is in Settings');
    reset(); put('careDue/p30', { items: ['help:2027-03-07:h1', 'pray:2027-03-07:co', 'late:2027-03-07:vis', 'help:2027-03-08:h2', 'pray:2027-03-08:rec'], to: ['h1', 'co', 'vis', 'h2', 'rec'], ini: 'TM', due: '2027-03-06' });
    put('remindTo/h2', { email: 'h2@example.org', mobile: '', name: 'Hal', lang: 'en' });
    r = await run(MON9);
    const sentLate = Object.keys(doc('careSent/2027-03').sent || {});
    ok(!to(r, 'h1').some(m => /TM/.test(m.text)) && !to(r, 'co').some(m => /TM/.test(m.text)) && sentLate.indexOf('p30_help_2027-03-07_h1') < 0 && sentLate.indexOf('p30_pray_2027-03-07_co') < 0,
      '"tomorrow" a day late: the helper and the coordinator are not told, and it is not noted as sent');
    ok(to(r, 'h2').some(m => /You are helping tomorrow: TM/.test(m.text)) && to(r, 'rec').some(m => /Please pray and make contact tomorrow: TM/.test(m.text)) && to(r, 'vis').some(m => /TM/.test(m.text)),
      '… the same lines dated today go, and a late visit from yesterday still goes');
    reset(); delete DB['careDue/p19'];
    r = await run(MON9);
    ok(r.mails.every(m => !/\bSP\b/.test(m.text)) && to(r, 'h1').length === 0, 'a closed entry (its timetable is gone) sends nothing');

    console.log('Claims');
    reset();
    RACE = { path: 'careSent/2027-03', left: 5, data: { sent: { 'u_vis_visit_2027-03-08_vis': 1, 'p19_late_2027-03-08_vis': 1, 'p25_late_2027-03-06_vis': 1 } } };
    r = await run(MON9);
    ok(!r.err && to(r, 'vis').length === 0 && /already claimed \(not sent twice\)/.test(r.stdout) && r.mails.length === 10,
      'two runs racing on the claim: the one whose note changed under it is refused, looks again and sends nothing that the other claimed');
    reset(); TROUBLE = { n: 2 };
    r = await run(MON9);
    const first = r.mails.length;
    ok(r.err && /stopped early/.test(r.stdout) && /claimed although the database’s answer was lost \(sent\)/.test(r.stdout), 'a claim written but answered with a server error: read back once, sent, and the run ends as failed');
    const firstMails = r.mails;
    r = await run(MON9 + 6e4);
    const both = firstMails.concat(r.mails).map(m => m.to + '|' + m.text);
    ok(first >= 1 && first + r.mails.length === 11 && new Set(both).size === both.length, '… the next run sends the rest, nobody twice (' + first + ' + ' + r.mails.length + ')');

    reset(); TROUBLE = { n: 1, other: 42 };
    r = await run(MON9);
    const marks = Object.values(doc('careSent/2027-03').sent || {});
    ok(r.err && r.mails.length === 0 && /stopped early/.test(r.stdout) && /already claimed \(not sent twice\)/.test(r.stdout) && !/answer was lost \(sent\)/.test(r.stdout) && marks.indexOf(42) >= 0,
      'the answer is lost and the note read back holds the keys with another run’s mark: nothing is sent, and the run ends as stopped');
    reset(); TROUBLE = { n: 1 };
    r = await run(MON9);
    const own = Object.values(doc('careSent/2027-03').sent || {}).filter(v => v !== 1);
    ok(r.mails.length >= 1 && own.length >= 1 && own.every(v => typeof v === 'number' && v > 1e12) && own.every(v => v === own[0]),
      '… while its own claim, read back with its own mark (the run’s start time), is sent');

    console.log('Gmail');
    reset();
    r = await run(MON9, { FAKE_MAIL: '' });
    ok(!r.err && r.mails.length === 0 && Object.keys((doc('careSent/2027-03') || {}).sent || {}).length === 0 && pointers.length === 0 && /waiting for email to be set up/.test(r.stdout),
      'missing Gmail secrets: nothing is claimed or opened, the log counts what waited, nothing breaks');
    reset();
    r = await run(MON9, { FAKE_MAIL_SIGNIN: 'fail' });
    ok(r.err && r.mails.length === 0 && Object.keys((doc('careSent/2027-03') || {}).sent || {}).length === 0 && /Gmail refused/.test(r.stdout) && !(doc('careSent/2027-03') || {}).day,
      'Gmail refuses the sign-in: nothing is claimed, the run fails so GitHub tells the owner, and the day is tried again');
    reset();
    r = await run(MON9, { FAKE_MAIL_SIGNIN: 'down' });
    ok(!r.err && r.mails.length === 0 && /didn’t answer/.test(r.stdout) && !(doc('careSent/2027-03') || {}).day, 'Gmail doesn’t answer: nothing claimed, tried again at the next run (a run on the timetable doesn’t fail)');
    r = await run(MON9 + 3600e3);
    ok(r.mails.length === 11, '… and the next run sends it all');
    reset({ st: { careRemindOn: false } });
    r = await run(MON9, { GITHUB_EVENT_NAME: 'workflow_dispatch' });
    ok(!r.err && /Gmail sign-in: it works/.test(r.stdout), 'a run started by hand checks the Gmail sign-in even while switched off');

    console.log('Phone notifications (step push-care)');
    const KEY = { PUSH_KEY: CH.secret }, nudged = x => x.pushes.map(p => p.to + ':' + p.letter).sort().join(), sentNow = () => Object.keys((doc('careSent/2027-03') || {}).sent || {});
    const device = (pid, o, addr) => { const a = SVC + (addr || 'dev-' + pid); PHONES[a] = PHONES[a] || Phone.phone(); put('pushTo/' + pid, Object.assign({ subs: [Phone.entry(a, PHONES[a])], updatedAt: 'x' }, o)); return a; };
    const church = (push, o) => { reset(Object.assign({}, o, { st: Object.assign({ push: Object.assign({ on: true, key: CH.key, wait: 3 }, push) }, (o || {}).st) })); ['vis', 'rec', 'gone', 'ghost', 'pt', 'v2'].forEach(p => device(p)); };
    const flagsOnly = () => { Object.keys(DB).forEach(k => { if (/^careDue\//.test(k) && k !== 'careDue/_church') delete DB[k]; }); DB['careDue/_church'].data.items = []; };
    reset(); const base = await run(MON9);
    church(); r = await run(MON9, KEY);
    ok(!r.err && nudged(r) === 'dev-rec:c,dev-vis:c', 'the visitor and the Rector are nudged, each once – the Rector gets two emails in this run and one nudge (' + nudged(r) + ')');
    ok(JSON.stringify(r.mails) === JSON.stringify(base.mails), '… and every email goes in the same run, word for word as without notifications');
    ok(r.pushes[0].mailsBefore < r.mails.findIndex(m => m.to === (r.pushes[0].to === 'dev-vis' ? 'vis' : 'rec') + '@example.org') + 1, '… the nudge before the email');
    ok(r.pushes.every(p => p.letter === 'c') && new Set(r.pushes.map(p => p.size)).size === 1 && r.pushes.every(p => !NEVER.test(p.headers) && !/Vera|Rhoda|example\.org|topic|St Example|p19|careDue/i.test(p.headers)),
      'a signal is the one letter c, sealed, always the same length; no word, name, initials, id or topic in its headers');
    ok(!LOG_PRIVATE.test(r.stdout) && !NEVER.test(r.stdout) && !/dev-|fcm|googleapis/.test(r.stdout) && /Phone notifications: 2 people nudged, 0 not reached; 0 devices taken off\./.test(r.stdout), 'the public log: how many, nothing more');
    const ps = doc('robotStatus/care');
    ok(ps.nudged === 2 && ps.nudgeFailed === 0 && ps.devicesOff === 0 && !LOG_PRIVATE.test(JSON.stringify(Object.assign({}, ps, { lastRun: '' }))), 'robotStatus/care: counts only');
    ok(r.opened.slice().sort().join() === 'cw,co,dep,h1,ld,pas2,rec,vis'.split(',').sort().join() && forbidden.length === 0, 'devices opened: only of the 8 people emailed, once each – never of someone who has left (gone), nor of anyone with nothing to be told');
    ok(r.asked === base.asked + 8, 'reads: one more for each person emailed, and no other (' + base.asked + ' → ' + r.asked + ')');
    r = await run(MON9 + 5 * 6e4, KEY); ok(!r.pushes.length && !r.mails.length && !r.opened.length, 'run again: nobody a second nudge, no device opened');

    const same = async (name, push, env, st) => { church(push, { st }); const x = await run(MON9, env); const s = doc('robotStatus/care'); ok(!x.err && !x.pushes.length && !x.opened.length && x.asked === base.asked && x.stdout === base.stdout && JSON.stringify(x.mails) === JSON.stringify(base.mails) && s.nudged === undefined && !sentNow().some(k => /^held_/.test(k)), name); };
    await same('notifications off in Settings: the same emails, log and reads as today', { on: false }, KEY);
    await same('no PUSH_KEY: the same emails, log and reads as today', {}, {});
    church(); r = await run(MON9, { PUSH_KEY: OTHER.secret }); ok(!r.err && !r.pushes.length && !r.opened.length && r.mails.length === 11 && /isn’t the church’s key/.test(r.stdout), 'a key that isn’t the church’s: nobody nudged, no device opened, every email');
    church({}, { st: { careRemindOn: false } }); r = await run(MON9, KEY); ok(!r.pushes.length && !r.opened.length && r.asked === 1, 'pastoral care reminders off: nothing, for one read');
    church(); r = await run(MON9, Object.assign({}, KEY, { FAKE_MAIL_SIGNIN: 'fail' })); ok(!r.pushes.length && !r.opened.length, 'Gmail refuses the sign-in: nothing is claimed, so nobody is nudged – nor again at every run');

    church(); device('vis', { c: false }); device('rec', { r: false, m: false }); r = await run(MON9, KEY);
    ok(nudged(r) === 'dev-rec:c' && to(r, 'vis').length === 1 && !/switch/i.test(r.stdout), 'the pastoral care switch off: no nudge, the email as ever, and nothing says so; the other two switches don’t count');
    church(); put('pushTo/vis', { subs: ['', 'words'] }); r = await run(MON9, KEY); ok(nudged(r) === 'dev-rec:c' && to(r, 'vis').length === 1 && doc('pushTo/vis').subs.length === 2, 'an entry that is no device: no nudge, and it is left alone');
    church(); const deadOne = SVC + 'dev-dead'; PHONES[deadOne] = Phone.phone(); DB['pushTo/vis'].data.subs.push(Phone.entry(deadOne, PHONES[deadOne])); ANSWER[deadOne] = 410; r = await run(MON9, KEY);
    ok(doc('pushTo/vis').subs.length === 1 && /dev-vis\|/.test(doc('pushTo/vis').subs[0]) && doc('robotStatus/care').devicesOff === 1 && doc('robotStatus/care').nudged === 2 && r.mails.length === 11, 'a phone that no longer accepts is taken off; the person’s other phone stays and was nudged');
    church(); ANSWER[SVC + 'dev-vis'] = 503; r = await run(MON9, KEY); ok(!r.err && doc('robotStatus/care').nudgeFailed === 1 && doc('pushTo/vis').subs.length === 1 && r.mails.length === 11, 'a service that is busy: counted, the phone kept, the email goes');
    church(); device('rec', {}, 'dev-vis'); r = await run(MON9, KEY); ok(nudged(r) === 'dev-vis:c' && r.mails.length === 11, 'a phone two people share: one nudge');
    church(); PUSH_RULES = 403; r = await run(MON9, KEY); ok(!r.err && !r.pushes.length && r.opened.length === 1 && r.mails.length === 11 && /latest rules published/.test(r.stdout), 'the rules for devices not published yet: asked once, every email goes');
    church(); PUSH_RULES = 503; r = await run(MON9, KEY); const heldBack = r.mails; PUSH_RULES = 200; r = await run(MON9 + 36e5, KEY);
    ok(heldBack.length === 1 && heldBack.length + r.mails.length === 11 && new Set(heldBack.concat(r.mails).map(m => m.to + m.text)).size === 11, 'database trouble at the devices: the email already claimed goes, the rest at the next run, nobody twice');

    church(); RACE = { path: 'careSent/2027-03', left: 5, data: { sent: { 'u_vis_visit_2027-03-08_vis': 1, 'p19_late_2027-03-08_vis': 1, 'p25_late_2027-03-06_vis': 1 } } };
    r = await run(MON9, KEY); ok(!to(r, 'vis').length && nudged(r) === 'dev-rec:c' && r.opened.indexOf('vis') < 0, 'another run claimed the visitor’s reminders first: no second email and no second nudge');
    church(); TROUBLE = { n: 2 }; r = await run(MON9, KEY); const a1 = nudged(r); r = await run(MON9 + 6e4, KEY);
    ok(a1.split(',').concat(nudged(r).split(',')).filter(x => x === 'dev-vis:c').length === 1, 'a claim whose answer was lost: over two runs the visitor is nudged once');

    // Quiet hours: a flag's email goes at once, its notification waits
    const NIGHT = sast(2027, 3, 8, 23), quiet = { cfg: { quietFrom: '21:00', quietTo: '07:00' } };
    church({}, quiet); flagsOnly(); r = await run(NIGHT, KEY);
    ok(!r.pushes.length && !r.opened.length && r.mails.length === 5 && sentNow().filter(k => /^held_flag_/.test(k)).length === 6, 'a concern at night: the emails at once, no phone makes a sound (the notifications are noted as waiting)');
    r = await run(NIGHT + 36e5, KEY); ok(!r.pushes.length && !r.mails.length && !r.opened.length, '… nor an hour later');
    r = await run(sast(2027, 3, 9, 7, 5), KEY); ok(nudged(r) === 'dev-rec:c' && !to(r, 'rec').length && !sentNow().some(k => /^held_/.test(k)), '… and once quiet hours end the Rector is nudged, once for the concern and the referral, with no second email');
    r = await run(sast(2027, 3, 9, 8, 5), KEY); ok(!r.pushes.length && !r.mails.length, '… once');
    church({}, quiet); flagsOnly(); await run(NIGHT, KEY); ['f1', 'f3'].forEach(f => { DB['careFlags/' + f].data.open = false; }); r = await run(sast(2027, 3, 9, 7, 5), KEY);
    ok(!r.pushes.length, 'dealt with during the night: no nudge in the morning');
    church({}, quiet); flagsOnly(); await run(NIGHT, KEY); r = await run(sast(2027, 3, 9, 6, 59), KEY);
    ok(!r.pushes.length, 'a minute before quiet hours end: still nothing');
    const all = doc('careSent/2027-03').sent, left = {}; Object.keys(all).forEach(k => { if (!/^held_/.test(k)) left[k] = all[k]; });
    RACE = { path: 'careSent/2027-03', left: 0, data: { sent: left } }; r = await run(sast(2027, 3, 9, 7, 5), KEY);
    ok(!RACE && !r.pushes.length && !r.opened.length, 'another run took the waiting notifications off the note first: they are its to send, never twice');
    // The quiet hours can't be read (database trouble at that one record): no email waits for a notification
    church({}, quiet); flagsOnly(); QUIET_DOWN = true; r = await run(sast(2027, 3, 9, 1), KEY);
    ok(!r.err && r.mails.length === 5 && !r.pushes.length && !r.opened.length && sentNow().filter(k => /^held_flag_/.test(k)).length === 6, 'the quiet hours can’t be read: every email goes all the same, and the notifications wait');
    put('careFlags/f6', { kind: 'concern', open: true, at: new Date(sast(2027, 3, 9, 1, 30)).toISOString(), by: 'vis' }); r = await run(sast(2027, 3, 9, 2), KEY);
    ok(!r.err && r.mails.map(m => m.to).sort().join() === 'pas2@example.org,rec@example.org' && !r.pushes.length && !r.opened.length, '… nor does a new concern wait for the notifications that are waiting');
    QUIET_DOWN = false; r = await run(sast(2027, 3, 9, 7, 5), KEY);
    ok(nudged(r) === 'dev-rec:c' && !r.mails.some(m => /waiting|asked the church/.test(m.text)) && !sentNow().some(k => /^held_/.test(k)), '… and they are sent once the quiet hours can be read and are over, once');
    // A concern about a minister: a pastor's phone stays as silent as their email, and the log says no more than for any concern
    church(); flagsOnly(); device('cw'); device('pas2'); ['f1', 'f3'].forEach(f => delete DB['careFlags/' + f]); r = await run(MON9, KEY);
    ok(nudged(r) === 'dev-cw:c' && r.opened.join() === 'cw' && !/minister|concern/i.test(r.stdout), 'a concern about a minister: only the concern contact who is no pastor is nudged; no pastor’s device is even opened');
  } catch (e) { console.log(e); fails++; }
  srv.close();
  console.log(fails ? '\n' + fails + ' care reminder robot test(s) failed' : '\nAll care reminder robot tests passed');
  process.exit(fails ? 1 : 0);
});
