// Run: node tests/push-send.test.js – the sender of phone notifications (robot/push-send.js): the seal against the example published with the standard
// (RFC 8291, section 5 and Appendix A), the church's pass (RFC 8292), what a service's answer means, and one signal a device. Then the Google timer
// (tools/robot-timer.gs) with stand-ins for Google's services. Made-up keys and addresses only; nothing is really sent.
const crypto = require('crypto'), http = require('http'), fs = require('fs'), path = require('path'), vm = require('vm');
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ✓ ' : '  ✗ ') + msg); if (!cond) fails++; };
const { phone, entry, open, church, raw, b64 } = require('./fixtures/push-phone.js');   // open: what a phone does with the signal
process.env.PUSH_PAUSE = '5';
const S = require('../robot/push-send.js'), Push = require('../js/push.js');
const NOW = Date.UTC(2027, 2, 10, 8, 0);

console.log('The standard’s own example (RFC 8291)');
const EX = { p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg',
  priv: raw('yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw'), salt: raw('DGv6ra1nlYgDCS1FRnbzlw'),
  body: 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN' };
ok(b64(S.seal('When I grow up, I want to be a watermelon', EX.p256dh, EX.auth, EX)) === EX.body, 'the same words, keys and salt give exactly the published bytes');
ok(open(raw(EX.body), { priv: 'q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94', auth: EX.auth }) === 'When I grow up, I want to be a watermelon', 'and the phone’s private key opens it');
const A = phone(), one = S.seal('r', A.p256dh, A.auth), two = S.seal('r', A.p256dh, A.auth), care = S.seal('c', A.p256dh, A.auth);
ok(open(one, A) === 'r' && open(care, A) === 'c', 'a letter comes out as it went in');
ok(!one.equals(two) && one.length === care.length && one.length === 104, 'the same letter never looks the same twice, and every kind has the same length (' + one.length + ' bytes): the service can’t tell them apart');
let threw = 0; [['x', A.auth], [A.p256dh, 'x'], [b64(Buffer.alloc(65, 4)), A.auth]].forEach(k => { try { S.seal('r', k[0], k[1]); } catch (e) { threw++; } });
ok(threw === 3, 'keys that are no keys: refused');

console.log('The church’s key and its pass (RFC 8292)');
const { secret: SECRET, key: PUBLIC } = church(), key = S.churchKey(' ' + SECRET + '\n', PUBLIC);
ok(key.ok && Push.okKey(PUBLIC), 'the private half fits the public half in Settings (spaces around it don’t matter)');
ok([['', 'missing'], [undefined, 'missing'], ['abc', 'unreadable'], [PUBLIC, 'unreadable'], [b64(Buffer.alloc(32)), 'unreadable'], [b64(crypto.createHash('sha256').update('x').digest()), 'other']].every(x => S.churchKey(x[0], PUBLIC).why === x[1]),
  'no secret, not a key, the public half by mistake, or another church’s: said which, and never used');
const pass = S.pass('https://fcm.googleapis.com', key, NOW), m = /^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/.exec(pass), claims = JSON.parse(raw(m[2]));
const pub = crypto.createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: b64(raw(PUBLIC).subarray(1, 33)), y: b64(raw(PUBLIC).subarray(33)) } });
ok(m[4] === PUBLIC && crypto.verify('sha256', Buffer.from(m[1] + '.' + m[2]), { key: pub, dsaEncoding: 'ieee-p1363' }, raw(m[3])), 'signed with the church’s key, and anyone can check it with the public half');
ok(JSON.parse(raw(m[1])).alg === 'ES256' && claims.aud === 'https://fcm.googleapis.com' && claims.exp > NOW / 1000 && claims.exp - NOW / 1000 < 86400 && /^https:/.test(claims.sub) && Object.keys(claims).length === 3,
  'for one service, for less than a day, with the app’s website as contact – nothing about the church or the person');

console.log('Sending, against a stand-in for the services');
let ANSWER = {}, got = [], stop = false;
const srv = http.createServer((req, res) => { const parts = []; req.on('data', x => parts.push(x)); req.on('end', () => {
  const to = decodeURIComponent(req.url.slice(1)); got.push({ to, headers: req.headers, body: Buffer.concat(parts), method: req.method });
  let a = ANSWER[to] || 201; if (Array.isArray(a)) a = a.shift() || 201; if (a === 'cut') return req.socket.destroy();
  res.writeHead(a, a === 302 ? { Location: 'http://127.0.0.1:' + srv.address().port + '/elsewhere' } : {}); res.end('made-up words'); }); });
const G = 'https://fcm.googleapis.com/fcm/send/', M = 'https://updates.push.services.mozilla.com/wpush/v2/';
srv.listen(0, '127.0.0.1', async () => {
  process.env.PUSH_URL = 'http://127.0.0.1:' + srv.address().port;
  const B = phone(), a = entry(G + 'a', A), b = entry(M + 'b', B), rec = { id: 'p1', subs: [a, b] };
  let r = await S.sender(key, NOW)(rec, 'r');
  ok(r.how === 'sent' && !r.dead.length && got.length === 2 && open(got.find(x => x.to === G + 'a').body, A) === 'r' && open(got.find(x => x.to === M + 'b').body, B) === 'r', 'two devices: each its own seal');
  const h = got[0].headers;
  ok(got[0].method === 'POST' && h['content-encoding'] === 'aes128gcm' && h.ttl === '86400' && h.urgency === 'high' && /^vapid t=/.test(h.authorization) && h.topic === undefined && !/church|howick/i.test(JSON.stringify(Object.assign({}, h, { authorization: '' }))), 'the headers the standard asks for; no Topic, nothing that names the church or the kind');
  const say = async (ans, list, letter) => { ANSWER = ans; got = []; return S.sender(key, NOW)({ id: 'p1', subs: list || [a, b] }, letter || 'm'); };
  r = await say({ [G + 'a']: 410 }); ok(r.how === 'sent' && r.dead.join() === a, 'one no longer accepts (410), the other does: sent, and the first is to be taken off');
  r = await say({ [G + 'a']: 410, [M + 'b']: 404 }); ok(r.how === 'gone' && r.dead.length === 2, 'neither accepts any more (410, 404): gone');
  r = await say({ [G + 'a']: 403, [M + 'b']: 401 }); ok(r.how === 'failed' && !r.dead.length && got.length === 2, 'the pass refused (a device registered with an older key): failed, never taken off');
  r = await say({ [G + 'a']: [503, 201] }, [a]); ok(r.how === 'sent' && got.length === 2, 'busy once: tried a second time, and sent');
  r = await say({ [G + 'a']: [429, 429, 201] }, [a]); ok(r.how === 'later' && got.length === 2 && !r.dead.length, 'busy twice: later, no third try');
  r = await say({ [G + 'a']: ['cut', 'cut'] }, [a]); ok(r.how === 'later', 'no answer: later');
  r = await say({ [G + 'a']: 302 }, [a]); ok(r.how === 'failed' && got.length === 1, 'sent on to another address: not followed');
  r = await say({}, ['https://example.org/x|' + A.p256dh + '|' + A.auth + '|android|2027-03', '', a + b, a + ',' + b, 'words']); ok(r.how === 'none' && !got.length && !r.dead.length, 'another computer, an empty entry, two glued together, words: no device, nothing sent, left alone');
  r = await say({}, [entry(G + 'a', A, '2026-03'), b]); ok(r.how === 'sent' && got.length === 1 && got[0].to === M + 'b' && r.dead.length === 1, 'not confirmed for 12 months: to be taken off, nothing sent to it');
  r = await say({}, [[G + 'a', 'x', A.auth, 'ios', '2027-03'].join('|')]); ok(r.how === 'failed' && !got.length, 'an entry whose keys are no keys: failed, nothing sent');
  ANSWER = {}; got = []; const deliver = S.sender(key, NOW), both = await Promise.all([deliver({ id: 'p1', subs: [a] }, 'm'), deliver({ id: 'p2', subs: [a] }, 'c')]);
  ok(both.every(x => x.how === 'sent') && got.length === 1, 'one phone that two people share (a couple with one sign-in): one signal in a run');
  srv.close();

  console.log('The Google timer (tools/robot-timer.gs), with stand-ins for Google');
  const src = fs.readFileSync(path.join(__dirname, '..', 'tools', 'robot-timer.gs'), 'utf8');
  ok(!/github_pat_\w|ghp_\w/.test(src), 'no key in the file');
  const props = {}, calls = [], mails = [], made = []; let code = 204, at = 0, header = {};
  const FakeDate = class extends Date { constructor(...x) { if (x.length) super(...x); else super(at); } static now() { return at; } };
  const local = (d, f) => { const s = new Date(+d + 72e5).toISOString(); return f === 'H' ? String(+s.slice(11, 13)) : s.slice(0, 13).replace('T', ' '); };
  const box = vm.createContext({ Date: FakeDate, Logger: { log() {} }, Session: { getEffectiveUser: () => ({ getEmail: () => 'owner@example.org' }) }, MailApp: { sendEmail: (...x) => mails.push(x) }, Utilities: { formatDate: (d, z, f) => local(d, f) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] === undefined ? null : props[k], setProperty: (k, v) => { props[k] = v; } }) },
    ScriptApp: { getProjectTriggers: () => made.slice(), deleteTrigger: t => made.splice(made.indexOf(t), 1), newTrigger: f => ({ timeBased: () => ({ everyMinutes: n => ({ create: () => made.push({ n, getHandlerFunction: () => f }) }) }) }) },
    UrlFetchApp: { fetch: (url, o) => { if (code === 0) throw new Error('x'); calls.push({ url, o }); return { getResponseCode: () => code, getHeaders: () => header }; } } });
  vm.runInContext(src, box);
  let why = ''; try { box.setUp(); } catch (e) { why = e.message; }
  ok(/GITHUB_TOKEN/.test(why) && !calls.length, 'without the key: says where to put it');
  props.GITHUB_TOKEN = 'made-up'; at = Date.UTC(2027, 2, 9, 22, 0); box.setUp(); box.setUp();
  ok(made.length === 1 && made[0].n === 10, 'set up, also twice: one timer, every 10 minutes');
  calls.length = 0; for (let i = 0; i < 144; i++) { at = Date.UTC(2027, 2, 9, 22, 3) + i * 6e5; box.tick(); }
  const n = (f) => calls.filter(x => x.url.endsWith('/actions/workflows/' + f + '/dispatches')).length;
  ok(n('push.yml') === 78 && n('roster-reminders.yml') === 24, 'in a day: Phone notifications 78 times (07:00 to 20:00), Roster reminders 24 times');
  ok(calls.every(x => { const b = JSON.parse(x.o.payload); return b.ref === 'main' && b.inputs.by === 'timer' && x.o.headers.Authorization === 'Bearer made-up'; }), 'each says that the timer started it');
  for (const f of ['push.yml', 'roster-reminders.yml']) {
    const y = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', f), 'utf8');
    ok(/workflow_dispatch:\s+inputs:\s+by:/.test(y) && /STARTED_BY: \$\{\{ inputs\.by \}\}/.test(y) && /cancel-in-progress: false/.test(y) && /PUSH_KEY: \$\{\{ secrets\.PUSH_KEY \}\}/.test(y), f + ' knows it, runs one at a time, and has the key');
  }
  code = 401; for (let i = 0; i < 6; i++) { at += 6e5; box.tick(); }
  ok(mails.length === 1 && !/made-up/.test(JSON.stringify(mails)), 'GitHub refuses the key: one email that day, without the key in it');
  code = 204; header = { 'GitHub-Authentication-Token-Expiration': '2027-03-20 10:00:00 UTC' }; mails.length = 0; for (let i = 0; i < 20; i++) { at += 6e5; box.tick(); }
  ok(mails.length === 1 && /ends in 9 days/.test(mails[0][1]), 'and one in good time before it ends');
  console.log(fails ? '\n' + fails + ' FAILED' : '\nAll notification sender tests passed');
  process.exit(fails ? 1 : 0);
});
