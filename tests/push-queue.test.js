// Run: node tests/push-queue.test.js – the robot that nudges phones when a message has gone (robot/push-queue.js), against stand-ins for Google's servers and
// the browsers' notification services. The stand-in database keeps what firestore.rules says of pushTo and pushQueue for the robot: a list of pushTo only
// with a limit of 30, only subs changed and only entries taken out, pushQueue read and deleted, robotStatus written; everything else refused.
// Every signal that arrives is opened with the made-up phone's own key. Made-up people only.
const http = require('http'), { execFile } = require('child_process'), path = require('path'), fs = require('fs'), os = require('os');
const { phone, entry, open, church } = require('./fixtures/push-phone.js'), R = require('../robot/robot.js');
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ✓ ' : '  ✗ ') + msg); if (!cond) fails++; };
const same = (a, b, msg) => { const x = JSON.stringify(a), y = JSON.stringify(b); ok(x === y, msg + (x === y ? '' : '\n      got  ' + x + '\n      want ' + y)); };
const MIN = 6e4, HOUR = 36e5, DAY = 864e5, sast = (d, h, m) => Date.UTC(2027, 2, d, h - 2, m || 0), TUE = sast(9, 11, 27), CH = church(), OTHER = church();

const DB = {}, PH = {}, G = 'https://fcm.googleapis.com/fcm/send/'; let stamp = 0, READS = 0, REQS = 0, asked = [], commits = [], pushes = [], order = [], ANSWER = {}, TROUBLE = null, onOpen = null, CHECK_TIME = 0;
const put = (p, data) => { DB[p] = { data: JSON.parse(JSON.stringify(data)), updateTime: 't' + (++stamp) }; };
const TIMES = { at: 1, seen: 1 };   // kept as the server's time
const fields = (d) => { const f = R.toValue(d).mapValue.fields; Object.keys(TIMES).forEach(k => { if (typeof d[k] === 'number') f[k] = { timestampValue: new Date(d[k]).toISOString() }; }); return f; };
const docJSON = (p) => ({ name: 'projects/demo-church/databases/(default)/documents/' + p, fields: fields(DB[p].data), updateTime: DB[p].updateTime });
const err = (code, status) => Object.assign(new Error(status), { code, status }), deny = () => err(403, 'PERMISSION_DENIED');
function mayWrite(p, before, after) {
  const coll = p.split('/')[0];
  if (coll === 'robotStatus') return;
  if (coll === 'pushQueue' && !after) return;
  if (coll === 'pushTo' && before && after) {
    const was = before.subs, now = after.subs, gone = was.filter(x => now.indexOf(x) < 0);
    if (Object.keys(Object.assign({}, before, after)).every(k => k === 'subs' || JSON.stringify(before[k]) === JSON.stringify(after[k])) && JSON.stringify(now) === JSON.stringify(was.filter(x => gone.indexOf(x) < 0))) return;
  }
  throw deny();
}
const srv = http.createServer((req, res) => {
  const parts = []; req.on('data', c => parts.push(c)); req.on('end', () => {
    const buf = Buffer.concat(parts), u = new URL(req.url, 'http://x'), send = (code, j) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(j)); };
    if (u.pathname.startsWith('/push/')) {
      const to = decodeURIComponent(u.pathname.slice(6)); let a = ANSWER[to] || 201; if (Array.isArray(a)) a = a.length ? a.shift() : 201;
      let letter = '?'; try { letter = open(buf, PH[to]); } catch (e) {}
      pushes.push(to.slice(G.length) + ':' + letter + (a === 201 ? '' : ':' + a)); order.push('push'); res.writeHead(a); return res.end();
    }
    const no = (e) => send(e.code || 500, { error: { status: e.status || 'INTERNAL', message: 'denied for pushTo/p1 anna' } });
    if (u.pathname.endsWith('/accounts:signInWithPassword')) return send(200, { idToken: 'TOKEN' });
    if (req.headers.authorization !== 'Bearer TOKEN') return no(deny());
    REQS++;
    if (TROUBLE && TROUBLE.when(u.pathname, buf.toString())) return no(err(TROUBLE.code, TROUBLE.status));
    if (u.pathname.endsWith(':runQuery')) {
      const q = JSON.parse(buf).structuredQuery, f = q.where.fieldFilter, coll = q.from[0].collectionId, name = f.field.fieldPath, vals = f.value.arrayValue ? f.value.arrayValue.values.map(x => x.referenceValue.split('/').pop()) : null, max = f.value.integerValue ? +f.value.integerValue : 0;
      asked.push(coll); if (coll === 'pushTo') { if (!(q.limit <= 30) || vals.length > 30) return no(deny()); asked.push(...vals); } else if (coll !== 'pushQueue') return no(deny());
      let hits = Object.keys(DB).filter(k => k.startsWith(coll + '/') && (vals ? vals.indexOf(k.split('/')[1]) >= 0 : name === 'due' && f.op === 'LESS_THAN_OR_EQUAL' && DB[k].data.due <= max));
      if (q.limit) hits = hits.slice(0, q.limit);
      READS += Math.max(1, hits.length); return send(200, hits.length ? hits.map(k => ({ document: docJSON(k) })) : [{ readTime: 'x' }]);
    }
    if (u.pathname.endsWith(':commit')) {
      const plan = [];
      try {
        JSON.parse(buf).writes.forEach(w => {
          const p = (w.update ? w.update.name : w.delete).split('/documents/')[1], cur = DB[p], d = w.currentDocument;
          if (d && d.updateTime && (!cur || cur.updateTime !== d.updateTime)) throw err(400, 'FAILED_PRECONDITION');
          const next = w.delete ? null : Object.assign({}, cur ? cur.data : {}); if (next) w.updateMask.fieldPaths.forEach(k => { next[k] = R.fromValue(w.update.fields[k]); });
          mayWrite(p, cur && cur.data, next); plan.push([p, next]);
        });
      } catch (e) { return no(e); }
      plan.forEach(([p, next]) => { commits.push((next ? '' : '-') + p); order.push((next ? '' : '-') + p.split('/')[0]); if (next) put(p, next); else delete DB[p]; });
      return send(200, { writeResults: plan.map(([p]) => ({ updateTime: DB[p] ? DB[p].updateTime : 'x' })) });
    }
    const p = decodeURIComponent(u.pathname.split('/documents/')[1] || ''); asked.push(p); READS++;
    if (['settings/church', 'rosterConfig/main'].indexOf(p) < 0 && !/^pushTo\/\w+$/.test(p)) return no(deny());
    if (onOpen) onOpen(p);
    return DB[p] ? send(200, docJSON(p)) : no(err(404, 'NOT_FOUND'));
  });
});
const cfg = path.join(os.tmpdir(), 'push-queue-config-' + process.pid + '.js');
function run(now, env) {
  READS = REQS = 0; asked = []; commits = []; pushes = []; order = []; const base = 'http://127.0.0.1:' + srv.address().port;
  return new Promise(resolve => execFile(process.execPath, [path.join(__dirname, '..', 'robot', 'push-queue.js')], { env: Object.assign({}, process.env, { ROBOT_EMAIL: 'robot@example.com', ROBOT_PASSWORD: 'secret', PUSH_KEY: CH.secret,
    GITHUB_EVENT_NAME: 'schedule', STARTED_BY: '', NOW: String(now), AUTH_URL: base + '/v1', FS_URL: base + '/v1', PUSH_URL: base + '/push', PUSH_PAUSE: '5', FIREBASE_CONFIG_FILE: cfg }, env || {}) },
  (e, out) => resolve({ code: e ? e.code || 1 : 0, out, reads: READS, reqs: REQS, pushes: pushes.slice().sort() })));
}
const status = () => (DB['robotStatus/push'] || {}).data, notes = () => Object.keys(DB).filter(k => k.startsWith('pushQueue/')).map(k => k.slice(10));
const device = (pid, o, addr) => { const a = G + (addr || 'dev-' + pid); PH[a] = PH[a] || phone(); put('pushTo/' + pid, Object.assign({ subs: [entry(a, PH[a])], updatedAt: 'x' }, o)); return a; };
const note = (id, to, o) => put('pushQueue/' + id, Object.assign({ to, due: 0, at: TUE - 5 * MIN }, o));
function reset(push) {
  Object.keys(DB).forEach(k => delete DB[k]); ANSWER = {}; TROUBLE = null; onOpen = null;
  put('settings/church', { churchName: 'St Example’s', push: Object.assign({ on: true, key: CH.key, wait: 3 }, push) }); put('rosterConfig/main', { quietFrom: '19:00' });
  ['p1', 'p2', 'p3', 'p4'].forEach(p => device(p));   // p5 has no device
}
const PRIVATE = /\bp\d+\b|dev-|m\d\b|pc_|fcm|google|https?:|20\d\d-\d\d|anna|St Example|pastoral|care/i;
let logs = '';

srv.listen(0, '127.0.0.1', async () => {
  fs.writeFileSync(cfg, "window.CHURCH_HUB_FIREBASE = { apiKey: 'test-key', projectId: 'demo-church' };\n");
  try {
    console.log('Nothing to do');
    reset(); let r = await run(TUE); logs += r.out;
    ok(r.code === 0 && r.reads === 1 && r.reqs === 1 && !r.pushes.length && !commits.length, 'no note waiting: one read, and nothing written (between the hours)');
    r = await run(sast(9, 11, 7)); logs += r.out; ok(r.reads === 1 && commits.join() === 'robotStatus/push', '…in the first ten minutes of an hour it also notes that it runs');
    for (const [h, m] of [[6, 57], [20, 7], [2, 0]]) { r = await run(sast(9, h, m)); logs += r.out; ok(r.reqs === 0 && r.code === 0, h + ':' + String(m).padStart(2, '0') + ': nothing is asked at all'); }
    note('m1', ['p1']); r = await run(TUE, { PUSH_KEY: '' }); logs += r.out;
    ok(r.code === 0 && r.reqs === 0 && !r.pushes.length && notes().length === 1 && /PUSH_KEY isn’t there/.test(r.out), 'without PUSH_KEY: nothing read, nothing sent, the note stays');
    r = await run(TUE, { ROBOT_EMAIL: '' }); ok(r.code === 0 && r.reqs === 0, 'without the robot’s sign-in the same');

    console.log('A message has gone');
    reset(); note('m1', ['p1', 'p2', 'p5']); r = await run(TUE); logs += r.out;
    same(r.pushes, ['dev-p1:m', 'dev-p2:m'], 'the people it went to who have a device, each one signal: the letter m, sealed for that phone');
    ok(!notes().length && order.join() === 'robotStatus,push,push,-pushQueue,robotStatus', 'the note is deleted, and only after sending');
    ok(asked.filter(x => /^p\d$/.test(x)).sort().join() === 'p1,p2,p5', 'only the devices of the people it went to are opened');
    ok(r.reads === 6, 'reads: the note twice, settings, quiet hours, two people’s devices (' + r.reads + ')');
    same([status().nudged, status().nudgeFailed, status().devicesOff, status().waiting], [2, 0, 0, 0], 'the record holds counts');
    r = await run(TUE + MIN); ok(!r.pushes.length && r.reads === 1, 'a run that follows closely finds nothing: nobody is nudged twice');

    reset(); note('m1', ['p1']); note('m2', ['p1', 'p2'], { at: TUE - MIN }); note('pc_ack_x1', ['p1']); note('pc_help_n1', ['p3']); r = await run(TUE); logs += r.out;
    ok(r.pushes.filter(x => /p1/.test(x)).length === 1 && r.pushes.length === 3 && r.pushes.indexOf('dev-p3:c') >= 0 && !notes().length, 'three messages for one person: one nudge in the run; pastoral care’s own has its own letter');
    reset(); device('p1', { m: false }); device('p2', { c: false }); note('m1', ['p1', 'p2']); note('pc_help_n1', ['p1']); note('pc_help_n2', ['p2']); r = await run(TUE); logs += r.out;
    same(r.pushes, ['dev-p1:c', 'dev-p2:m'], 'the switches: messages off, or pastoral care off, is obeyed – and the other still comes');
    ok(!notes().length, '…and the notes are done with');
    reset(); device('p1', { seen: TUE - 4 * MIN }); device('p2', { seen: TUE - 6 * MIN }); note('m1', ['p1', 'p2']); r = await run(TUE); logs += r.out;
    same(r.pushes, ['dev-p2:m'], 'someone whose app was open and had the message already isn’t nudged');
    reset(); note('m1', ['p1'], { at: TUE - 3 * DAY, due: TUE + HOUR }); r = await run(TUE); logs += r.out; ok(!r.pushes.length && notes().length === 1 && r.reads === 1, 'a message to be shown later: its note waits, and costs nothing');
    r = await run(TUE + HOUR); logs += r.out; ok(r.pushes.length === 1 && !notes().length, '…and goes when its time has come, however long ago it was written');
    reset(); note('old', ['p1'], { at: TUE - DAY - MIN }); note('m1', ['p2'], { at: TUE - DAY + MIN }); r = await run(TUE); logs += r.out;
    ok(r.pushes.join() === 'dev-p2:m' && !notes().length && status().tooOld === 1 && asked.indexOf('p1') < 0, 'a note more than a day old: deleted, nobody nudged, no device opened');
    reset(); device('p2', {}, 'dev-p1'); note('m1', ['p1', 'p2']); r = await run(TUE); ok(r.pushes.length === 1 && !notes().length, 'a couple with one phone: one signal');

    console.log('A message to the church office: its note names nobody');
    const readers = (x) => { DB['settings/church'].data.officeReaders = x; };
    reset(); readers(['p1', 'p3', 'p5', 'p1']); note('o1', []); r = await run(TUE); logs += r.out;
    same(r.pushes, ['dev-p1:m', 'dev-p3:m'], 'it nudges those in settings.officeReaders who have a device, each once');
    ok(!notes().length && asked.filter(x => /^p\d$/.test(x)).sort().join() === 'p1,p3,p5' && r.reads === 6, 'opens only their devices, for no read more than any other message (' + r.reads + '); the note is done');
    reset(); readers(['p1', 'p2', 'p3']); device('p1', { m: false }); device('p2', { seen: TUE }); note('o1', []); note('m1', ['p3'], { at: TUE - 6 * MIN }); r = await run(TUE); logs += r.out;
    same(r.pushes, ['dev-p3:m'], 'messages switched off, the app already open, or nudged for another message in this run: as for every message');
    for (const [x, what] of [[undefined, 'no such list'], ['p1', 'a word instead of a list'], [{ p1: true }, 'no list'], [[], 'an empty list']]) {
      reset(); if (x !== undefined) readers(x); note('o1', []); r = await run(TUE); logs += r.out;
      ok(!r.pushes.length && !notes().length && asked.indexOf('pushTo') < 0 && /1 note done/.test(r.out) && r.code === 0, what + ': nobody, no device opened, and the note is done and counted');
    }
    reset(); readers([null, 7, '', 'p1/x', '../p2', { id: 'p2' }, ['p3'], 'p 4', 'x'.repeat(200), 'p1']); note('o1', []); r = await run(TUE); logs += r.out;
    ok(r.pushes.join() === 'dev-p1:m' && !notes().length && r.code === 0, 'junk in the list is left out, the person beside it is nudged');
    reset(); readers(['p5', 'p6']); note('o1', []); r = await run(TUE); logs += r.out; ok(!r.pushes.length && !notes().length && status().nudged === 0, 'nobody on it has a phone: nothing sent, the note is done');
    reset(); readers(['p1', 'p2']); note('m1', ['p3']); note('m2', ['p5']); note('m3', ['p 4']); DB['pushQueue/m4'] = { data: { due: 0, at: TUE - MIN }, updateTime: 'x' }; r = await run(TUE); logs += r.out;
    ok(r.pushes.join() === 'dev-p3:m' && !notes().length && asked.indexOf('p1') < 0 && asked.indexOf('p2') < 0, 'a note with people in it never uses the list – not when they have no phone, nor when what it holds is no record number; nor does a note without any list');

    console.log('When a phone or a service says no');
    reset(); const dead = device('p1'), alive = G + 'dev-p1b'; PH[alive] = phone(); DB['pushTo/p1'].data.subs.push(entry(alive, PH[alive])); ANSWER[dead] = 410; note('m1', ['p1']); r = await run(TUE); logs += r.out;
    ok(DB['pushTo/p1'].data.subs.length === 1 && DB['pushTo/p1'].data.subs[0].startsWith(alive) && status().devicesOff === 1 && status().nudged === 1, 'a device that no longer accepts is taken off; the other got it');
    reset(); ANSWER[G + 'dev-p1'] = 410; note('m1', ['p1']);
    let once = true; onOpen = null; const added = G + 'new'; PH[added] = phone(); TROUBLE = { when: (u, b) => { if (once && /:commit$/.test(u) && /pushTo/.test(b)) { once = false; DB['pushTo/p1'].data.subs.push(entry(added, PH[added])); DB['pushTo/p1'].updateTime = 'later'; } return false; } };
    r = await run(TUE); logs += r.out; ok(DB['pushTo/p1'].data.subs.length === 1 && DB['pushTo/p1'].data.subs[0].startsWith(added), 'a device added at that very moment is not lost: read again, once');
    reset(); ANSWER[G + 'dev-p1'] = [503, 503]; note('m1', ['p1']); r = await run(TUE); logs += r.out; ok(r.pushes.length === 2 && notes().length === 1 && status().waiting === 1 && r.code === 0, 'the service busy, tried twice: the note stays for the next run');
    r = await run(TUE + 10 * MIN); ok(r.pushes.join() === 'dev-p1:m' && !notes().length, '…which sends it');
    reset(); ANSWER[G + 'dev-p1'] = 503; note('m1', ['p1', 'p2']); r = await run(TUE); ok(!notes().length, 'one got it and the other’s service was busy: the note goes, so that nobody is nudged twice');
    reset(); ANSWER[G + 'dev-p1'] = 403; note('m1', ['p1']); r = await run(TUE); ok(!notes().length && DB['pushTo/p1'].data.subs.length === 1 && status().nudgeFailed === 1, 'a device registered with an older key: counted, not taken off, not tried for ever');
    reset(); DB['pushTo/p1'].data.subs = [entry(G + 'dev-p1', PH[G + 'dev-p1'], '2026-03')]; DB['pushTo/p2'].data.subs = ['', 'words']; note('m1', ['p1', 'p2']); r = await run(TUE); logs += r.out;
    ok(!r.pushes.length && !DB['pushTo/p1'].data.subs.length && DB['pushTo/p2'].data.subs.length === 2 && !notes().length, 'a device not confirmed for 12 months is taken off without a word; what is no device is left alone');

    console.log('Held, or off');
    reset(); note('m1', ['p1']); r = await run(sast(9, 19, 27)); logs += r.out; ok(!r.pushes.length && notes().length === 1 && r.reads === 3, 'the church’s quiet hours (here from 19:00): held, for 3 reads');
    DB['pushQueue/m1'].data.at = sast(9, 19, 20); r = await run(sast(10, 7, 7)); logs += r.out; ok(r.pushes.length === 1 && !notes().length, '…and sent the next morning');
    reset({ on: false }); note('m1', ['p1']); note('old', ['p1'], { at: TUE - 2 * DAY }); r = await run(TUE); logs += r.out; ok(!r.pushes.length && notes().length === 2 && r.reads === 3, 'notifications off: nothing');
    r = await run(sast(9, 12, 7)); logs += r.out; ok(!r.pushes.length && notes().join() === 'm1', '…once an hour a note more than a day old is cleared away');
    reset(); note('m1', ['p1']); r = await run(TUE, { PUSH_KEY: OTHER.secret }); logs += r.out; ok(!r.pushes.length && notes().length === 1 && r.code === 0 && /belongs to another key/.test(r.out), 'a key that isn’t the church’s: nothing sent, the notes stay, the log says so');
    r = await run(sast(9, 10, 7), { PUSH_KEY: OTHER.secret }); ok(r.code === 1, '…red once a day');
    r = await run(TUE, { PUSH_KEY: OTHER.secret, GITHUB_EVENT_NAME: 'workflow_dispatch', STARTED_BY: 'hand' }); ok(r.code === 1 && !r.pushes.length, '…and by hand');
    r = await run(TUE, { PUSH_KEY: OTHER.secret, GITHUB_EVENT_NAME: 'workflow_dispatch', STARTED_BY: 'timer' }); ok(r.code === 0, 'started by the timer isn’t “by hand”');
    reset(); r = await run(sast(9, 21, 0), { GITHUB_EVENT_NAME: 'workflow_dispatch', STARTED_BY: 'hand' }); logs += r.out; ok(r.code === 0 && /PUSH_KEY: it works/.test(r.out) && !r.pushes.length, 'a trial by hand, at any hour: says whether the key works');
    reset({ modules: 1 }); DB['settings/church'].data.modules = { messages: false }; note('m1', ['p1']); r = await run(TUE); ok(!r.pushes.length, 'Messages switched off for the church: nothing');

    console.log('Database trouble');
    reset(); note('m1', ['p1']); note('m2', ['p2'], { at: TUE - MIN }); let n = 0; TROUBLE = { code: 503, status: 'UNAVAILABLE', when: (u, b) => /:commit$/.test(u) && /pushQueue/.test(b) && ++n <= 2 }; r = await run(TUE); logs += r.out;
    ok(r.pushes.length === 2 && !notes().length, 'a delete that gets no answer is tried again: both sent, both gone');
    reset(); note('m1', ['p1']); note('m2', ['p2'], { at: TUE - MIN }); TROUBLE = { code: 503, status: 'UNAVAILABLE', when: (u, b) => /:commit$/.test(u) && /pushQueue/.test(b) }; r = await run(TUE); logs += r.out;
    ok(r.pushes.join() === 'dev-p1:m' && notes().length === 2 && /stopped early/.test(r.out) && r.code === 0, 'a note that can’t be deleted: the run stops there, so at most that one is ever sent again');
    reset(); note('m1', ['p1']); TROUBLE = { code: 503, status: 'UNAVAILABLE', when: (u) => /:commit$/.test(u) }; r = await run(TUE); logs += r.out; ok(!r.pushes.length && notes().length === 1 && /stopped early/.test(r.out), 'a database that takes no writes: nobody is nudged at all (they would be again at every run)');
    reset(); TROUBLE = { code: 429, status: 'RESOURCE_EXHAUSTED', when: () => true }; r = await run(TUE); logs += r.out; ok(r.code === 0 && /daily allowance is used up/.test(r.out) && !r.pushes.length, 'the day’s allowance used up: says so, red only once a day');
    reset(); note('m1', ['p1']); TROUBLE = { code: 403, status: 'PERMISSION_DENIED', when: (u, b) => /:runQuery$/.test(u) && /pushTo/.test(b) }; r = await run(TUE); logs += r.out; ok(!r.pushes.length && notes().length === 1 && /latest rules published/.test(r.out), 'the rules not published yet: nothing sent, the note stays');

    console.log('A message to 300 people, 120 with a device');
    reset(); const all = []; for (let i = 100; i < 400; i++) { all.push('p' + i); if (i % 5 < 2) device('p' + i); } note('big', all); r = await run(TUE); logs += r.out;
    ok(r.pushes.length === 120 && !notes().length && r.reads === 124, '120 nudged for ' + r.reads + ' reads');
    console.log('The log');
    ok(!PRIVATE.test(logs.replace(/\(HTTP \d+\)/g, '')) || (console.log('      ' + PRIVATE.exec(logs)), false), 'no name, number, address, date or kind in any log of these runs');
    ok(!/"(p\d|dev-|https)/.test(JSON.stringify(status())), 'nor in the record');
    let day = 0, reqs = 0; reset(); for (let t = sast(9, 7, 7); t <= sast(9, 19, 57); t += 10 * MIN) { r = await run(t); day += r.reads; reqs += r.reqs; }
    console.log('    A day of 78 runs with nothing waiting: ' + day + ' reads, ' + reqs + ' requests'); ok(day === 78, 'one read a run');
  } catch (e) { console.log(e); fails++; }
  srv.close(); try { fs.unlinkSync(cfg); } catch (e) {}
  console.log(fails ? '\n' + fails + ' FAILED' : '\nAll message notification robot tests passed');
  process.exit(fails ? 1 : 0);
});
