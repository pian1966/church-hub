// Run: node tests/service-slides.test.js – the slides robot (robot/service-slides.js): which service, when a file is made again, what goes to
// Google Slides, and what the public log says, against stand-in servers. Nothing real is called. Made-up church, songs and files only.
const http = require('http'), { execFile } = require('child_process'), path = require('path'), fs = require('fs'), os = require('os'), crypto = require('crypto');
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ✓ ' : '  ✗ ') + msg); if (!cond) fails++; };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const R = require('../robot/robot.js'), B = require('../robot/service-slides.js');
const ROBOT = path.join(__dirname, '..', 'robot', 'service-slides.js');

const F8 = 'FileEight_-abcdefghijklmnop', F10 = 'FileTen_-abcdefghijklmnopqr', F17 = 'FileFive_-abcdefghijklmnopq';
const link = (id) => 'https://docs.google.com/presentation/d/' + id + '/edit?usp=sharing#slide=id.p';
const items = [{ id: 'i1', k: 'welcome', t: 'Warm Hello', m: 5, name: 'Visitor Vusi', note: 'Hush secret note' }, { id: 'i2', k: 'song', t: 'Public Tune', m: 5, song: 'pub', key: 'G' },
  { id: 'i3', k: 'song', t: 'Owned Tune', m: 5, song: 'own' }, { id: 'i4', k: 'reading', t: '', m: 5, ref: 'John 1:1-5' }, { id: 'i5', k: 'other', t: 'Sound check', m: 5, team: true }];
const svc = (id, date, time, extra) => Object.assign({ id, date, time, name: 'Morning gathering', order: items, orderOk: { at: 1, by: 'p1' } }, extra);
const settings = { churchName: 'St Example', modules: { order: true }, slides: { '10:00': link(F10) }, serviceSlots: [{ id: '08:00', label: '8am', time: '08:00', day: 0 }, { id: '10:00', label: '10am', time: '10:00', day: 0 }, { id: '17:00', label: '5pm', time: '17:00', day: 0 }] };
const songPage = { v: 1, s: { pub: { t: 'Public Tune', by: 'Old Writer', pd: true, cp: '{sov}\n[G]Praise line one\nPraise line two\n{eov}' }, own: { t: 'Owned Tune', by: 'New Writer', ccli: '1234567', c: '© 2020 Some Music', cp: '{sov}\nOwned line one\n{eov}' } } };
const wed = { date: '2026-12-23', min: 600 };

console.log('A link to a Slides file');
ok(B.fileId(link(F10)) === F10 && B.fileId('https://docs.google.com/presentation/u/0/d/' + F10) === F10, 'the file’s id, also with the account in the address');
ok(!B.fileId('https://docs.google.com/document/d/' + F10 + '/edit') && !B.fileId('https://evil.example/presentation/d/' + F10) && !B.fileId('https://docs.google.com/presentation/d/e/2PACX-abcdefghijklmnopqrstuvwxyz/pub') && !B.fileId('') && !B.fileId(null), 'a document, another website, a published copy or nothing: no');
const screen = fs.readFileSync(path.join(__dirname, '..', 'js', 'mod-order.js'), 'utf8').match(/function slidesFile\(link\) \{ var m = (\/\^https.*?\$\)\/)\.exec/);
ok(screen && fs.readFileSync(ROBOT, 'utf8').includes(screen[1]), 'the app’s Set up reads a link the same way');

console.log('Which service');
const list = [svc('a', '2026-12-27', '10:00'), svc('b', '2026-12-30', '10:00'), svc('c', '2026-12-27', '08:00')];
ok(B.nextFor('10:00', list, wed.date).id === 'a' && B.nextFor('08:00', list, wed.date).id === 'c' && B.nextFor('17:00', list, wed.date) === null, 'the next one of its regular service');
ok(B.nextFor('10:00', [svc('a', '2026-12-27', '10:00', { cancelled: true }), list[1]], wed.date).id === 'b', 'a cancelled service is skipped');
ok(B.nextFor('10:00', [svc('a', '2026-12-27', '10:00', { orderOk: null }), svc('z', '2026-12-28', '10:00', { special: true }), svc('y', '2026-12-31', '10:00'), svc('x', '2026-12-22', '10:00')], wed.date) === null, 'never a draft, a special service, one more than a week ahead or one that is past');
const at = (s, date, min) => B.resting(s, { date, min }), sun = '2026-12-27', long = svc('a', sun, '10:00', { order: items.concat({ id: 'i6', k: 'sermon', t: 'S', m: 70 }) });   // 95 minutes
ok(!at(list[0], sun, 539) && at(list[0], sun, 540) && at(list[0], sun, 541), 'left alone from an hour before it starts: not 61 minutes before, but 60 and 59');
ok(at(list[0], sun, 600) && at(list[0], sun, 659) && !at(list[0], sun, 660) && at(long, sun, 694) && !at(long, sun, 695) && !B.resting(list[0], wed), 'and while it is on, as long as its plan says and an hour at least; not just after');
const late = svc('a', '2026-12-31', '23:30'), early = svc('a', '2027-01-01', '00:30');
ok(!at(late, '2026-12-31', 1349) && at(late, '2026-12-31', 1351) && at(late, '2027-01-01', 29) && !at(late, '2027-01-01', 30), 'one that runs past midnight, into the new year');
ok(!at(early, '2026-12-31', 1409) && at(early, '2026-12-31', 1411) && at(early, '2027-01-01', 89) && !at(early, '2027-01-01', 90), 'one just after midnight: from the evening before');
ok(['', undefined, 'ten', '25:00'].every(t => at(svc('a', sun, t), sun, 0) && at(svc('a', sun, t), sun, 1439) && !at(svc('a', sun, t), '2026-12-26', 1439) && !at(svc('a', sun, t), '2026-12-28', 0)), 'no time, or not a time: all of its day');
let p = B.plan(Object.assign({}, settings, { slides: { '08:00': 'https://example.org/x', '10:00': link(F10), '17:00': link(F10), gone: link(F8) } }), list, wed);
ok(p.jobs.length === 1 && p.jobs[0].id === F10 && p.links === 3 && p.bad === 1 && p.twice === 1, 'a wrong link, and the same file for two services, are counted and hide nothing else; a service taken away is not looked at');
ok(B.plan(settings, [], wed).none === 1 && B.plan(settings, list, { date: '2026-12-27', min: 610 }).busy === 1 && B.plan({}, list, wed).links === 0, 'nothing sent; under way; no links at all');

const both = Object.assign({}, settings, { slides: { '08:00': link(F10), '10:00': link(F10) } }), looks = (set, l, min) => { const x = B.plan(set, l, { date: sun, min }); return x.jobs.length + ',' + x.busy; };
ok(looks(both, list, 419) === '1,0' && looks(both, list, 421) === '0,1' && looks(both, list, 539) === '0,1' && looks(both, list, 541) === '0,1' && looks(both, list, 659) === '0,1' && looks(both, list, 661) === '1,0', 'two regular services with one file: left alone around both');
const pair = [list[0], svc('a2', sun, '15:00', { slot: '10:00' })];
ok(looks(settings, pair, 700) === '1,0' && looks(settings, pair, 841) === '0,1' && looks(settings, pair, 961) === '1,0', 'the same regular service twice in one day: the same');
ok(looks(settings, [svc('a', sun, '', { slot: '10:00' })], 60) === '0,1', 'no time: its file is left alone that day');
ok([{ cancelled: true }, { orderOk: null }, { order: [] }].every(f => looks(settings, [Object.assign({}, list[0], f), list[1]], 541) === '0,1' && looks(settings, [Object.assign({}, list[0], f), list[1]], 661) === '1,0'), 'cancelled, taken back or emptied in the last hour: the next service’s slides wait until it would have been over');
ok(looks(settings, [Object.assign({}, list[0], { special: true, slot: 'easter' }), list[1]], 541) === '1,0' && looks(settings, [list[2], list[1]], 421) === '1,0', 'a special service, or one with another file, holds nothing back');

console.log('The fingerprint');
const base = B.fingerprint(list[0], settings), order = (f) => B.fingerprint(svc('a', '2026-12-27', '10:00', { order: items.map(x => Object.assign({}, x, x.id === 'i2' ? f : {})) }), settings);
ok(/^[0-9a-f]{32}$/.test(base) && base === order({}), 'the same plan, the same fingerprint');
ok(new Set([base, order({ song: 'own' }), order({ t: 'X' }), B.fingerprint(list[0], Object.assign({ ccli: { licence: '7' } }, settings)), B.fingerprint(list[0], Object.assign({ bible: { code: 'X', name: 'X Bible' } }, settings)), B.fingerprint(svc('a', '2026-12-27', '09:30'), settings)]).size === 6, 'another song, title, licence, translation or time changes it');
ok(base === order({ key: 'A' }) && base === order({ key: '' }), 'another key of a song does not: no key is on the slides');
ok(base === order({ note: 'n', m: 9, pos: 'x' }) && base === B.fingerprint(svc('a', '2026-12-27', '10:00', { order: items.slice(0, 4) }), settings), 'a note, who leads, the minutes and an item for the team do not');
const only = (list, more) => B.fingerprint(svc('a', '2026-12-27', '10:00', { order: list }), Object.assign({}, settings, more)), read = { id: 'x', k: 'reading', t: 'Lesson', ref: 'John 1' }, pray = { id: 'y', k: 'prayer', t: 'Let us pray' };
ok(only([read]) === only([Object.assign({}, read, { t: 'Second lesson' })]) && only([pray]) === only([Object.assign({}, pray, { ref: 'Ps 1', k: 'other' })]), 'nor a title or a passage that its slide doesn’t show, or another kind with the same title');
ok(only([read]) === only([read], { ccli: { licence: '7' } }) && only([pray]) === only([pray], { bible: { code: 'X', name: 'X Bible' } }) && only([read]) !== only([read], { bible: { code: 'X', name: 'X Bible' } }), 'nor the licence without a song, or the translation without a passage');
ok(base === B.fingerprint(svc('b', '2026-12-27', '10:00'), settings), 'nor the service’s record made anew with the same plan');
const OLD = '3c36f69e3fb82a31aa5ae7d4ded7abdd';   // the same plan’s fingerprint as the robot made it before step 21.5b
const d = B.describe('Our own words\nabout this file', 'abc1');
ok(B.printIn(d) === 'abc1' && /^Our own words\nabout this file\n\n/.test(d) && B.describe(d, 'def2') === B.describe('Our own words\nabout this file', 'def2') && B.printIn(B.describe('', 'x9')) === 'x9' && !B.printIn('Our own') && !B.printIn(undefined), 'kept in the file’s description, beside what people wrote there');

console.log('A file with one slide');
const hole = (id, type) => ({ objectId: id, shape: { placeholder: { type } } });
const typed = (id, type, content) => ({ objectId: id, shape: { placeholder: { type }, text: { textElements: [{}, { textRun: { content } }] } } });
const GOOGLES = { objectId: 'p', pageElements: [hole('i0', 'CENTERED_TITLE'), hole('i1', 'SUBTITLE')] };
ok(B.blank([]) && B.blank(undefined) && B.blank([{ objectId: 'p' }]) && B.blank([GOOGLES]) && B.blank([{ objectId: 'p', pageElements: [typed('i0', 'TITLE', '\n'), { objectId: 'i2', shape: { placeholder: { type: 'SLIDE_NUMBER' }, text: { textElements: [{ autoText: {} }] } } }] }]), 'none, an empty one, or the one Google makes for a new file');
ok(B.blank([Object.assign({ pageProperties: { pageBackgroundFill: { propertyState: 'INHERIT', stretchedPictureFill: {} } }, slideProperties: { notesPage: { pageElements: [hole('n', 'BODY')] } } }, GOOGLES)]), 'also with the theme’s own picture behind it, and empty notes');
const TAKEN = { 'a title': { pageElements: [typed('i0', 'CENTERED_TITLE', 'Easter tea\n')] }, 'a text box, still empty': { pageElements: [{ objectId: 'b', shape: {} }] }, 'a picture': { pageElements: [hole('i0', 'TITLE'), { objectId: 'pic' }] },
  'speaker notes': { pageElements: [], slideProperties: { notesPage: { pageElements: [typed('n', 'BODY', 'Say hello')] } } }, 'a picture as its background': { pageProperties: { pageBackgroundFill: { stretchedPictureFill: { size: {} } } } } };
Object.keys(TAKEN).forEach(k => ok(!B.blank([Object.assign({ objectId: 'p' }, TAKEN[k])]), 'somebody’s own: ' + k));
ok(!B.blank([GOOGLES, GOOGLES]), 'two slides, though empty: refused as before');

console.log('What goes to Google Slides');
const LAYOUTS = [{ objectId: 'L0', layoutProperties: { name: 'TITLE' }, pageElements: [hole('L0a', 'CENTERED_TITLE'), hole('L0b', 'SUBTITLE'), hole('L0c', 'SLIDE_NUMBER')] },
  { objectId: 'L1', layoutProperties: { name: 'TITLE_AND_TWO_COLUMNS' }, pageElements: [hole('L1a', 'TITLE'), hole('L1b', 'BODY'), hole('L1c', 'BODY')] },
  { objectId: 'L2', layoutProperties: { name: 'TITLE_AND_BODY' }, pageElements: [hole('L2a', 'TITLE'), hole('L2b', 'BODY')] }, { objectId: 'L3', layoutProperties: { name: 'BLANK' } }];
ok(same(B.layouts({ layouts: LAYOUTS }), { title: { id: 'L0', top: 'L0a', under: 'L0b' }, body: { id: 'L2', text: 'L2b' } }), 'the theme’s own title layout, and its title and body layout');
ok(same(B.layouts({ layouts: [LAYOUTS[2]] }), { title: { id: 'L2', top: 'L2a', under: 'L2b' }, body: { id: 'L2', text: 'L2b' } }) && B.layouts({ layouts: [LAYOUTS[1], LAYOUTS[3]] }) === null && B.requests([], {}, 'x') === null, 'only one that has both boxes will do for both; none: nothing is sent');
const q = B.requests([{ kind: 'song', title: 'T', lines: ['W'], foot: ['F'] }, { kind: 'words', title: '', lines: ['One', 'Two'], foot: [] }, { kind: 'item', title: 'I', lines: [], foot: [] }], { layouts: LAYOUTS, slides: [{ objectId: 'old1' }, { objectId: 'old2' }] }, 'r1');
ok(same(q[0], { createSlide: { objectId: 'ctr1_0', slideLayoutReference: { layoutId: 'L0' }, placeholderIdMappings: [{ layoutPlaceholderObjectId: 'L0a', objectId: 'ctr1_0_0' }, { layoutPlaceholderObjectId: 'L0b', objectId: 'ctr1_0_1' }] } }) &&
  q[1].insertText.text === 'T' && q[2].insertText.text === 'W\nF', 'a song’s first slide: its title, then the writers and the copyright line');
ok(q[3].createSlide.slideLayoutReference.layoutId === 'L2' && q[4].insertText.text === 'One\nTwo' && q[5].deleteParagraphBullets && q[6].updateParagraphStyle, 'its words on the body layout, without bullets');
ok(q[7].createSlide && q[8].insertText.text === 'I' && !q.some(x => x.insertText && !x.insertText.text) && same(q.slice(9), [{ deleteObject: { objectId: 'old1' } }, { deleteObject: { objectId: 'old2' } }]), 'no empty text is sent; the old slides go last');
ok(!/Google said docs/.test(B.why(new Error('Google said docs.google.com/…'))) && B.why(Object.assign(new Error('x'), { status: 500 })) === 'HTTP 500' && B.why(new B.Plain('ours')) === 'ours', 'an error is told by its number or in our own words, never in Google’s');

/* ---------- whole runs, against stand-in servers ---------- */
const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
const KEY = JSON.stringify({ client_email: 'slides-robot@made-up.example', private_key: privateKey });
const DB = {}, FILES = {}, calls = [];
let broken = {};
const doc = (p, o) => { const f = Object.assign({}, o); delete f.id; return { name: 'projects/demo/databases/(default)/documents/' + p, fields: R.toValue(f).mapValue.fields, updateTime: 'x' }; };
const newFile = (over) => Object.assign({ mimeType: 'application/vnd.google-apps.presentation', trashed: false, description: 'Our words', capabilities: { canEdit: true }, slides: [Object.assign({}, GOOGLES, { objectId: 'first' })] }, over);
function reset(over) {
  calls.length = 0; broken = {}; Object.keys(FILES).forEach(k => delete FILES[k]);
  Object.assign(DB, { settings: Object.assign({}, settings), services: [svc('a', '2026-12-27', '10:00')], songs: [Object.assign({ id: 'p0001' }, songPage)] }, over); FILES[F10] = newFile();
}
const srv = http.createServer((req, res) => {
  let body = ''; req.on('data', c => body += c); req.on('end', () => {
    const u = new URL(req.url, 'http://x'), send = (code, j) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(j)); };
    const loud = (id) => ({ error: { message: 'See https://docs.google.com/presentation/d/' + id + '/edit (Owned Tune)' } }), what = u.pathname;
    calls.push(req.method + ' ' + what);
    if (what === '/token') return broken.token ? send(400, { error_description: 'bad ' + KEY.slice(0, 40) }) : send(200, { access_token: 'google-pass-1' });
    if (what.endsWith('/accounts:signInWithPassword')) return broken.signin ? send(400, { error: { message: 'robot@example.com' } }) : send(200, { idToken: 'TOKEN' });
    if (what.startsWith('/fs/')) {
      if (req.headers.authorization !== 'Bearer TOKEN' || (req.method !== 'GET' && !what.endsWith(':runQuery'))) return send(403, {});
      if (what.endsWith(':runQuery')) {
        const f = JSON.parse(body).structuredQuery.where.compositeFilter.filters.map(x => x.fieldFilter.value.stringValue);
        return send(200, DB.services.filter(s => s.date >= f[0] && s.date <= f[1]).map(s => ({ document: doc('services/' + s.id, s) })));
      }
      if (what.endsWith('/settings/church')) return send(200, doc('settings/church', DB.settings));
      return what.endsWith('/songs') ? send(200, { documents: DB.songs.map(s => doc('songs/' + s.id, s)) }) : send(404, {});
    }
    if (req.headers.authorization !== 'Bearer google-pass-1') return send(401, {});
    const m = what.match(/^\/(drive\/files|slides\/presentations)\/([\w-]+)(:batchUpdate)?$/), id = m && m[2], f = FILES[id];
    if (!f) return send(404, loud(id));
    if (broken[req.method + ' ' + m[1]]) return send(broken[req.method + ' ' + m[1]], loud(id));
    if (m[1] === 'drive/files') { if (req.method === 'PATCH') Object.assign(f, JSON.parse(body)); return send(200, f); }
    if (!m[3]) return send(200, { slides: /\bpageElements\(.*text.*\blayouts\(/.test(u.searchParams.get('fields')) ? f.slides : f.slides.map(s => ({ objectId: s.objectId })), layouts: f.layouts || LAYOUTS });   // what is on a slide only when it is asked for
    f.sent = JSON.parse(body).requests;
    f.sent.forEach(r => { if (r.createSlide) f.slides.push({ objectId: r.createSlide.objectId }); if (r.deleteObject) f.slides = f.slides.filter(s => s.objectId !== r.deleteObject.objectId); });
    send(200, { replies: [] });
  });
});
const cfg = path.join(os.tmpdir(), 'service-slides-config-' + process.pid + '.js');
let base0 = '';
const run = (extra) => new Promise(resolve => { calls.length = 0; execFile(process.execPath, [ROBOT], { env: Object.assign({}, process.env, { ROBOT_EMAIL: 'robot@example.com', ROBOT_PASSWORD: 'secret-pass', SERVICE_SLIDES_KEY: KEY,
  NOW: String(Date.UTC(2026, 11, 23, 8)), AUTH_URL: base0 + '/auth', FS_URL: base0 + '/fs', TOKEN_URL: base0 + '/token', DRIVE_URL: base0 + '/drive', SLIDES_URL: base0 + '/slides', FIREBASE_CONFIG_FILE: cfg }, extra) },
  (err, out, errOut) => { logs.push(out + errOut); resolve({ code: err ? err.code : 0, out: out + errOut, calls: calls.slice() }); }); });
const logs = [], did = (r, part) => r.calls.filter(c => c.includes(part)).length;
const quiet = (r) => !/::/.test(r.out) && r.out.trim().split('\n').length === 1;   // one plain line
const words = (id) => FILES[id].sent.filter(x => x.insertText).map(x => x.insertText.text).join('\n');

srv.listen(0, '127.0.0.1', async () => {
  base0 = 'http://127.0.0.1:' + srv.address().port;
  fs.writeFileSync(cfg, "window.CHURCH_HUB_FIREBASE = { apiKey: 'test-key', projectId: 'demo' };\n");
  try {
    console.log('Whole runs');
    reset(); let r = await run({ SERVICE_SLIDES_KEY: '' });
    ok(r.code === 0 && quiet(r) && /SERVICE_SLIDES_KEY is missing/.test(r.out) && !r.calls.length, 'no key yet: one plain line, no warning, and nothing is asked');
    r = await run({ ROBOT_PASSWORD: '' }); ok(r.code === 0 && quiet(r) && /ROBOT_EMAIL and ROBOT_PASSWORD/.test(r.out) && !r.calls.length, 'no sign-in yet: the same');
    reset({ services: [svc('a', '2026-12-27', '10:00', { orderOk: null })] }); r = await run();
    ok(r.code === 0 && !did(r, '/songs') && !did(r, '/token') && !did(r, '/drive') && /0 made again.*1 with no plan sent/.test(r.out), 'nothing sent: nothing built, no songs read, Google not even asked');

    reset(); r = await run();
    ok(r.code === 0 && /1 file linked; 1 made again with 6 slides/.test(r.out) && did(r, '/songs') === 1 && did(r, ':batchUpdate') === 1 && FILES[F10].slides.length === 6 && !FILES[F10].slides.some(s => s.objectId === 'first'), 'a plan that was sent: the file is made, in one request');
    ok(/Praise line one\nPraise line two/.test(words(F10)) && /Owned Tune/.test(words(F10)) && !/Owned line/.test(words(F10)) && /1 songs show their title only/.test(r.out), 'no licence number: only the public-domain words; the other song shows its title');
    ok(/John 1:1-5/.test(words(F10)) && !/Hush|Vusi|Sound check/.test(words(F10)), 'never a note, a name or an item for the team');
    const first = FILES[F10].description;
    ok(/^Our words\n\n\[Church & Trellis slides: [0-9a-f]{32}-[0-9a-f]{32}\]$/.test(first), 'the fingerprint is in the description');
    ok(!r.calls.some(c => /^(PATCH|PUT|DELETE|POST) \/fs/.test(c) && !c.endsWith(':runQuery')), 'nothing is written to the church’s database');

    r = await run();
    ok(/0 made again.*1 unchanged/.test(r.out) && !did(r, '/songs') && !did(r, '/slides/') && !did(r, 'PATCH') && /Database reads: about 2\./.test(r.out), 'the same fingerprint: no songs read, the file not touched; 2 reads');
    const changed = (id, f) => { DB.services = DB.services.map(v => Object.assign({}, v, { order: v.order.map(x => x.id === id ? Object.assign({}, x, f) : x) })); };
    changed('i2', { key: 'A' }); FILES[F10].slides.push({ objectId: 'by-hand' }); r = await run();
    ok(/0 made again.*1 unchanged/.test(r.out) && FILES[F10].description === first && FILES[F10].slides.length === 7 && !did(r, '/songs'), 'only the key of a song changed: a change by hand is kept');
    changed('i2', { t: 'Our own name for it' }); r = await run({ DRY_RUN: 'true' });
    ok(/0 would be made again.*1 unchanged/.test(r.out) && !did(r, 'PATCH'), 'a title that the song’s own hides: a dry run says unchanged and writes nothing');
    r = await run();
    ok(/0 made again with 0 slides, 1 unchanged/.test(r.out) && !did(r, ':batchUpdate') && FILES[F10].slides.length === 7 && FILES[F10].description !== first, '…and a real one compares the slides themselves, keeps the file and notes the new plan');
    r = await run(); ok(/1 unchanged/.test(r.out) && !did(r, '/songs') && !did(r, 'PATCH'), '…so that the next run reads no songs');
    changed('i1', { t: 'Warm Hello all' }); r = await run();
    ok(/1 made again/.test(r.out) && FILES[F10].slides.length === 6 && /reads: about 3\./.test(r.out), 'a title that is shown changed: made again, the old slides gone');
    DB.settings.ccli = { licence: '7654321' }; r = await run();
    ok(/1 made again with 7 slides/.test(r.out) && /Owned line one/.test(words(F10)) && /© 2020 Some Music\nCCLI Song # 1234567\nCCLI Licence # 7654321/.test(words(F10)), 'with a licence number: every song’s words, with its copyright and CCLI lines');
    r = await run({ REBUILD: 'true' }); ok(/1 made again/.test(r.out), 'Run workflow with the box ticked makes it again, although nothing changed');
    r = await run({ REBUILD: 'true', DRY_RUN: 'true' }); ok(/1 would be made again/.test(r.out) && !did(r, 'PATCH') && !did(r, ':batchUpdate'), 'a dry run writes nothing');
    r = await run({ REBUILD: 'true', NOW: String(Date.UTC(2026, 11, 27, 8, 30)) }); ok(/1 left alone just before or during a service/.test(r.out) && !did(r, '/drive'), 'during the service its file is left alone, also with the box ticked');
    changed('i1', { t: 'Warm Hello again' }); const kept = JSON.stringify(FILES[F10]), utc = (d, h, m) => String(Date.UTC(2026, 11, d, h, m));   // 10:00 in South Africa is 8:00 UTC
    for (const TZ of ['UTC', 'America/Los_Angeles', 'Pacific/Auckland']) {
      r = await run({ TZ, NOW: utc(27, 7, 1) }); ok(/0 made again.*1 left alone just before/.test(r.out) && !did(r, '/drive') && !did(r, '/songs') && JSON.stringify(FILES[F10]) === kept, '59 minutes before, the robot’s computer on ' + TZ + ' time: the plan changed, the file is not touched');
      r = await run({ TZ, NOW: utc(27, 6, 59), DRY_RUN: 'true' }); ok(/1 would be made again.*0 left alone just before/.test(r.out), '…and 61 minutes before it would be made');
    }
    r = await run({ NOW: utc(27, 6, 59) }); ok(/1 made again/.test(r.out), '61 minutes before: made');
    changed('i1', { t: 'Warm Hello after' }); r = await run({ NOW: utc(27, 9, 0) }); ok(/1 made again.*0 left alone just before/.test(r.out), 'just after the service: everything goes on as before');
    reset({ settings: Object.assign({}, settings, { slides: { '17:00': link(F10) } }), services: [svc('n', '2026-12-24', '23:30', { slot: '17:00' }), svc('m', '2026-12-31', '17:00')] });
    r = await run({ NOW: utc(24, 22, 20) }); ok(/1 left alone just before/.test(r.out) && !did(r, '/drive'), 'twenty past midnight, a service that began at half past eleven: next week’s slides wait');
    r = await run({ NOW: utc(24, 22, 30) }); ok(/1 made again/.test(r.out), '…and go in when it is over');

    console.log('A file from before the fingerprint changed (step 21.5b)');
    reset(); const old = B.describe('Our words', OLD); FILES[F10] = newFile({ description: old, slides: [{ objectId: 'a' }, { objectId: 'b' }] });
    r = await run({ DRY_RUN: 'true' }); ok(/0 would be made again.*1 unchanged/.test(r.out) && FILES[F10].description === old, 'a dry run: unchanged');
    r = await run(); ok(/0 made again.*1 unchanged/.test(r.out) && !did(r, ':batchUpdate') && !did(r, '/songs') && FILES[F10].slides.length === 2 && FILES[F10].description !== old, 'the first run leaves its slides alone and only writes the new fingerprint');
    changed('i2', { key: 'A' }); r = await run(); ok(/0 made again.*1 unchanged/.test(r.out) && !did(r, 'PATCH'), '…so that a changed key after that is left alone too');
    changed('i1', { t: 'Hello' }); r = await run(); ok(/1 made again/.test(r.out) && FILES[F10].slides.length === 6, '…and a real change is still seen');

    console.log('What goes wrong');
    reset(); FILES[F10] = newFile({ slides: [{ objectId: 'a' }, { objectId: 'b' }] }); r = await run();
    ok(/::warning::.*slides of their own/.test(r.out) && FILES[F10].slides.length === 2 && FILES[F10].description === 'Our words', 'somebody’s own presentation is never emptied');
    reset(); FILES[F10] = newFile({ slides: [{ objectId: 'mine', pageElements: [typed('i0', 'TITLE', 'Easter tea')] }] }); r = await run({ REBUILD: 'true' });
    ok(/::warning::.*slides of their own/.test(r.out) && !FILES[F10].sent && FILES[F10].description === 'Our words', 'nor one with a single slide that has something on it');
    reset(); broken['POST slides/presentations'] = 400; r = await run();
    ok(r.code === 0 && /could not be made \(HTTP 400\)/.test(r.out) && FILES[F10].slides[0].objectId === 'first' && /slides: started\]/.test(FILES[F10].description), 'Google refuses: a warning with its number');
    broken = {}; FILES[F10].slides.push({ objectId: 'half' }); r = await run(); ok(/1 made again/.test(r.out), '…and the next run makes it after all');
    reset(); broken['PATCH drive/files'] = 500; await run(); ok(!FILES[F10].sent, 'the file is not written in before it is marked as the robot’s own');
    reset({ services: ['08:00', '10:00', '17:00'].map((t, i) => svc('s' + i, '2026-12-27', t)), settings: Object.assign({}, settings, { slides: { '08:00': link(F8), '10:00': link(F10), '17:00': link(F17) } }) });
    FILES[F17] = newFile({ capabilities: { canEdit: false } }); r = await run();
    ok(r.code === 0 && /can’t open/.test(r.out) && /only look at/.test(r.out) && /3 files linked; 1 made again/.test(r.out), 'one file closed, one to look at only: a warning for each, and the third is still made');
    FILES[F17] = newFile({ mimeType: 'text/plain' }); FILES[F8] = newFile({ layouts: [] }); r = await run();
    ok(/not Google Slides files/.test(r.out) && /no title layout/.test(r.out) && !FILES[F8].sent, 'another kind of file; a theme without the layouts');
    reset(); r = await run({ SERVICE_SLIDES_KEY: '{"private_key":"-----SECRETPIECE' }); ok(r.code === 1 && /not the whole \.json key file/.test(r.out), 'half a key: said plainly');
    reset(); broken.token = 1; r = await run(); ok(r.code === 1 && /could not sign in to Google \(HTTP 400\)/.test(r.out), 'a key Google refuses');
    reset(); broken.signin = 1; r = await run(); ok(r.code === 1 && /could not sign in to Church & Trellis/.test(r.out), 'the robot’s own sign-in refused');
    reset(); r = await run({ DRIVE_URL: 'http://127.0.0.1:1' }); ok(r.code === 0 && /no answer/.test(r.out), 'no answer from Google: a warning');
    reset(); DB.settings.modules = {}; r = await run(); ok(/switched off/.test(r.out) && !did(r, 'runQuery'), 'Service plan switched off: it stops there');
    reset(); DB.settings.slides = {}; r = await run(); ok(r.code === 0 && quiet(r) && /no regular service has a link/.test(r.out) && !did(r, 'runQuery'), 'no link: one plain line, one read');

    console.log('The public log');
    const said = logs.join('\n'), secret = [F8, F10, F17, 'docs.google.com', 'made-up.example', 'robot@example.com', 'secret-pass', 'SECRETPIECE', 'BEGIN', 'google-pass-1', 'TOKEN', 'St Example', 'Morning gathering', 'Warm Hello', 'Tune', 'Writer', 'Vusi', 'Hush', 'Praise', 'John 1', '1234567', '7654321', '2026', '10:00', '10am', 'Our words'].filter(x => said.includes(x));
    ok(logs.length > 18 && !secret.length, 'no title, name, date, link, file id, licence or key in any line of any run' + (secret.length ? ': ' + secret.join(', ') : ''));
    ok(!/\n\s+at |node:/.test(said) && !/[0-9a-f]{32}/.test(said), 'no error’s own words, and no fingerprint');
  } catch (e) { console.log('  ✗ ' + (e && e.stack || e)); fails++; }
  srv.close(); try { fs.unlinkSync(cfg); } catch (e) {}
  console.log(fails ? fails + ' FAILED' : 'All service slides tests passed'); process.exitCode = fails ? 1 : 0;
});
