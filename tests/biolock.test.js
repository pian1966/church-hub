// Run: node tests/biolock.test.js – the fingerprint and face lock (js/biolock.js): when it is offered, the time-away rule, what is kept on the
// device and what clears it, and how a failure is told. The pure parts only; the browser's own prompt is tested in tests/app/biolock.js.
const BioLock = require('../js/biolock.js');
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ✓ ' : '  ✗ ') + msg); if (!cond) fails++; };
const memory = () => { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; }, all: () => m }; };
const broken = { getItem() { throw new Error('no storage'); }, setItem() { throw new Error('no storage'); }, removeItem() { throw new Error('no storage'); } };
const capable = { live: true, shared: false, webview: false, webauthn: true, platform: true };

console.log('Offering it');
ok(BioLock.availability(capable).ok, 'offered where the device can check a fingerprint, face or screen lock');
ok(BioLock.availability(Object.assign({}, capable, { platform: false })).why === 'unsupported', 'hidden when the device cannot');
ok(BioLock.availability(Object.assign({}, capable, { webauthn: false })).why === 'unsupported', 'hidden when the browser has no WebAuthn');
ok(BioLock.availability(Object.assign({}, capable, { platform: null })).why === 'checking' && !BioLock.availability(Object.assign({}, capable, { platform: null })).ok, 'not offered until the device has answered');
ok(BioLock.availability(Object.assign({}, capable, { webview: true })).why === 'webview', 'today’s Android app is told apart (a one-line explanation, not a switch)');
ok(BioLock.availability(Object.assign({}, capable, { shared: true })).why === 'shared', 'never on a shared or public computer');
ok(BioLock.availability(Object.assign({}, capable, { shared: true, webview: true, platform: false })).why === 'shared', '…whatever else is true');
ok(BioLock.availability(Object.assign({}, capable, { live: false })).why === 'demo', 'never in the demo');
ok(BioLock.availability().ok === false, 'no answer from the browser means no');
let m = memory();
ok(BioLock.offerOnHome(capable, m), 'the card on Home is offered once someone is signed in on a capable device');
ok(!BioLock.offerOnHome(Object.assign({}, capable, { preview: true }), m), '…not while viewing as someone else');
BioLock.say(m, 'no', false);
ok(!BioLock.offerOnHome(capable, m), '“No thanks” means never again');
m = memory(); BioLock.turnOn(m, 'abc', false, 1);
ok(!BioLock.offerOnHome(capable, m), 'not offered when it is on already');
m = memory(); ok(BioLock.say(m, 'no', true) === false && Object.keys(m.all()).length === 0, 'on a shared computer even “No thanks” is not written down');

console.log('What is kept on the device');
m = memory(); const on = BioLock.turnOn(m, 'cred-1', false, 1000);
ok(on && on.id === 'cred-1' && on.on === true && on.last === 1000 && on.away === '1', 'the credential id, the switch, the last unlock and the time away (1 minute is the default)');
ok(Object.keys(m.all()).length === 1 && Object.keys(JSON.parse(m.all().church_hub_biolock)).sort().join() === 'away,id,last,on,v', 'nothing else is kept – no name, email or person');
ok(BioLock.read(m).id === 'cred-1', 'it is read back');
ok(BioLock.setAway(m, '15').away === '15' && BioLock.read(m).away === '15', 'the time away is saved');
ok(BioLock.setAway(m, 'sometime').away === '1', 'an unknown choice falls back to 1 minute');
ok(BioLock.markUnlocked(m, 5000).last === 5000, 'the time of the last unlock is kept');
ok(BioLock.turnOn(memory(), 'x', true, 1) === null, 'switching it on is refused on a shared or public computer, and nothing is kept');
const sh = memory(); BioLock.turnOn(sh, 'x', true, 1); ok(Object.keys(sh.all()).length === 0, '…the storage stays empty');
ok(BioLock.turnOn(memory(), '', false, 1) === null, 'no credential, no lock');
ok(BioLock.turnOn(broken, 'abc', false, 1) === null && BioLock.read(broken) === null, 'a browser with no storage simply has no lock (and nothing breaks)');
m = memory(); m.setItem('church_hub_biolock', '{not json'); ok(BioLock.read(m) === null, 'a damaged record counts as no lock');
m.setItem('church_hub_biolock', JSON.stringify({ v: 1, id: 'a', on: false })); ok(BioLock.read(m) === null, 'a record that is switched off counts as no lock');

console.log('What removes it');
BioLock.CLEARED_BY.forEach(why => {
  const s = memory(); BioLock.turnOn(s, 'cred', false, 1); BioLock.forget(s, why);
  ok(BioLock.read(s) === null && s.getItem('church_hub_biolock') === null, why + ' removes the device’s record and turns the lock off');
});
ok(BioLock.CLEARED_BY.join() === 'sign-out,wipe,purge,shared,off', 'the list is sign-out, wipe, purge, shared computer and switching off');
m = memory(); BioLock.say(m, 'no', false); BioLock.turnOn(m, 'cred', false, 1); BioLock.forget(m, 'sign-out');
ok(BioLock.asked(m) === 'no', 'signing out keeps “No thanks” (it is asked once, not after every sign-in)');
m = memory(); BioLock.say(m, 'no', false); BioLock.forget(m, 'shared'); ok(Object.keys(m.all()).length === 0, 'the shared computer tick leaves nothing at all on the device');
ok(BioLock.forget(broken, 'wipe') === null, 'clearing never throws, even with no storage');

console.log('When it locks');
const st = { v: 1, id: 'c', on: true, last: 0, away: '1' }, ctx = { signedIn: true, live: true, preview: false, shared: false, cold: false, hiddenAt: 1000, now: 1000 };
ok(BioLock.shouldLock(st, Object.assign({}, ctx, { cold: true, hiddenAt: null })), 'on a cold start');
ok(!BioLock.shouldLock(st, Object.assign({}, ctx, { now: 1000 + 59999 })), 'coming back inside the chosen minute: not locked');
ok(BioLock.shouldLock(st, Object.assign({}, ctx, { now: 1000 + 60000 })), '…at the minute: locked');
ok(BioLock.shouldLock(Object.assign({}, st, { away: 'now' }), Object.assign({}, ctx, { now: 1000 })), 'straight away: locked on any return');
ok(!BioLock.shouldLock(Object.assign({}, st, { away: '5' }), Object.assign({}, ctx, { now: 1000 + 299999 })) && BioLock.shouldLock(Object.assign({}, st, { away: '5' }), Object.assign({}, ctx, { now: 1000 + 300000 })), '5 minutes');
ok(!BioLock.shouldLock(Object.assign({}, st, { away: '15' }), Object.assign({}, ctx, { now: 1000 + 899999 })) && BioLock.shouldLock(Object.assign({}, st, { away: '15' }), Object.assign({}, ctx, { now: 1000 + 900000 })), '15 minutes');
ok(BioLock.shouldLock(st, Object.assign({}, ctx, { now: 500 })), 'a clock put back counts as long enough (the safe side)');
ok(!BioLock.shouldLock(st, Object.assign({}, ctx, { hiddenAt: null })), 'never went away: not locked');
ok(!BioLock.shouldLock(null, Object.assign({}, ctx, { cold: true })), 'no lock set up: never');
ok(!BioLock.shouldLock(st, Object.assign({}, ctx, { cold: true, signedIn: false })), 'not for someone who is not signed in (the sign-in screen is never locked)');
ok(!BioLock.shouldLock(st, Object.assign({}, ctx, { cold: true, live: false })), 'not in the demo');
ok(BioLock.shouldLock(st, Object.assign({}, ctx, { cold: true, preview: true })) && BioLock.shouldLock(st, Object.assign({}, ctx, { preview: true, now: 1000 + 60000 })), 'viewing as someone else still locks: an Administrator viewing as a member is looking at the church’s real records');
ok(!BioLock.shouldLock(st, Object.assign({}, ctx, { cold: true, shared: true })), 'not on a shared or public computer, even if a record were left behind');

console.log('A computer left in view (no touch, key or mouse)');
const idle = { signedIn: true, live: true, shared: false, lastActive: 0, now: 0 };
ok(BioLock.idleMs({ away: 'now' }) === 300000 && BioLock.idleMs({ away: '1' }) === 300000, 'never sooner than 5 minutes, even when the chosen time away is shorter');
ok(BioLock.idleMs({ away: '5' }) === 300000 && BioLock.idleMs({ away: '15' }) === 900000, '…and the chosen time when that is longer');
ok(!BioLock.shouldLockIdle(st, Object.assign({}, idle, { now: 299999 })) && BioLock.shouldLockIdle(st, Object.assign({}, idle, { now: 300000 })), '1 minute chosen: locks after 5 minutes with no touch, not before');
ok(!BioLock.shouldLockIdle(Object.assign({}, st, { away: '15' }), Object.assign({}, idle, { now: 899999 })) && BioLock.shouldLockIdle(Object.assign({}, st, { away: '15' }), Object.assign({}, idle, { now: 900000 })), '15 minutes chosen: 15 minutes');
ok(BioLock.shouldLockIdle(st, Object.assign({}, idle, { lastActive: 5000, now: 100 })), 'a clock put back counts as long enough (the safe side)');
ok(!BioLock.shouldLockIdle(null, Object.assign({}, idle, { now: 9e6 })) && !BioLock.shouldLockIdle(st, Object.assign({}, idle, { now: 9e6, signedIn: false })) && !BioLock.shouldLockIdle(st, Object.assign({}, idle, { now: 9e6, live: false })) && !BioLock.shouldLockIdle(st, Object.assign({}, idle, { now: 9e6, shared: true })), 'never with no lock, signed out, in the demo or on a shared computer');
ok(BioLock.shouldLockIdle(st, Object.assign({}, idle, { now: 9e6, preview: true })), 'viewing as someone else: locks the same');
ok(BioLock.idleLeft(st, 1000, 1000 + 100000) === 200000 && BioLock.idleLeft(st, 1000, 1000 + 400000) <= 0, 'how long is left before it would lock (for the one timer)');
ok(BioLock.AWAY.map(a => a.id).join() === 'now,1,5,15' && BioLock.DEFAULT_AWAY === '1', 'the choices are straight away, 1, 5 and 15 minutes; 1 minute is the default');

console.log('Telling a failure kindly');
const f = (name, n) => BioLock.failure({ name }, n);
ok(f('NotAllowedError', 1).kind === 'again', 'cancelled, a wrong finger or face, timed out: try again');
ok(f('NotSupportedError', 1).kind === 'gone' && f('InvalidStateError', 1).kind === 'gone', 'no fingerprint, face or screen lock any more, or they changed: say so');
ok(f('AbortError', 1).kind === 'busy', 'something else is still asking: wait');
ok(f('NotAllowedError', 2).tooMany === false && f('NotAllowedError', 3).tooMany === true, 'after three tries it also points to another way to sign in');
ok(BioLock.failure(null, 0).kind === 'again', 'an odd failure is still just “try again”');

console.log('Small helpers');
const bytes = new Uint8Array([251, 255, 0, 1, 62, 63]);
ok(BioLock.fromB64url(BioLock.b64url(bytes)).join() === bytes.join() && !/[+/=]/.test(BioLock.b64url(bytes)), 'the credential id goes to text and back (URL-safe)');
const auth = new Uint8Array(37); auth[32] = 0x01;
ok(!BioLock.userVerified(auth), 'a phone that only noticed someone was there (user present) does not count');
auth[32] = 0x05; ok(BioLock.userVerified(auth.buffer), 'the owner verified (fingerprint, face or screen lock) counts');
ok(!BioLock.userVerified(new Uint8Array(10)) && !BioLock.userVerified(null), 'too short or missing does not');
ok(BioLock.isWebView('Mozilla/5.0 (Linux; Android 13; Pixel 6 Build/TQ3A; wv) AppleWebKit/537.36', false), 'an Android WebView is told apart');
ok(BioLock.isWebView('Mozilla/5.0 (Linux; Android 13; Pixel 6) Chrome/120 Mobile Safari/537.36', true), 'today’s app (its bridge is there)');
ok(!BioLock.isWebView('Mozilla/5.0 (Linux; Android 13; Pixel 6) Chrome/120 Mobile Safari/537.36', false), 'Chrome on Android is not');
ok(BioLock.rpId('church.example.org') === 'church.example.org' && BioLock.rpId('localhost') === 'localhost' && BioLock.rpId('127.0.0.1') === undefined && BioLock.rpId('[::1]') === undefined, 'the app’s own address is the relying party (never an IP address)');


console.log('Where it sits (above everything else the app draws)');
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..');
const zs = [];
const walk = d => fs.readdirSync(d, { withFileTypes: true }).forEach(e => {
  const f = path.join(d, e.name);
  if (e.isDirectory()) { if (!/node_modules|\.git|assets|docs|robot|site/.test(e.name)) walk(f); return; }
  if (!/\.(css|js)$/.test(e.name) || f.endsWith('biolock.css')) return;
  (fs.readFileSync(f, 'utf8').match(/z-index\s*:\s*\d+/g) || []).forEach(m => zs.push(+m.replace(/\D+/g, '')));
});
walk(path.join(ROOT, 'css')); walk(path.join(ROOT, 'js'));
const lockZ = +(fs.readFileSync(path.join(ROOT, 'css/biolock.css'), 'utf8').match(/\.biolock\s*\{[^}]*z-index:\s*(\d+)/) || [0, 0])[1];
ok(zs.length > 10 && lockZ > Math.max.apply(null, zs), 'the lock’s layer (' + lockZ + ') is above every other layer in css/ and js/ (the highest is ' + Math.max.apply(null, zs) + ')');
const biocss = fs.readFileSync(path.join(ROOT, 'css/biolock.css'), 'utf8');
ok(/body\.bio-locked > :not\(#biolock\)[^{]*\{[^}]*visibility:\s*hidden\s*!important/.test(biocss), 'while locked everything else on the page is hidden');
ok(/@media print[^{]*\{[^}]*body\.bio-locked > :not\(#biolock\)[^}]*display:\s*none\s*!important/.test(biocss), 'and in print too');

console.log('The Android app (Android’s own window instead of the browser’s)');
const fullBridge = { unlock() {}, unlockAvailable() {}, version() {} };
ok(BioLock.appCanLock(fullBridge), 'an app with both bridge functions can ask for the lock itself');
ok(!BioLock.appCanLock({ version() {}, googleSignIn() {} }) && !BioLock.appCanLock({ unlock() {} }) && !BioLock.appCanLock(null) && !BioLock.appCanLock(undefined), 'an older app (or one with only half of it), or no app at all, can’t');
ok(BioLock.appFailure('ok') === null, 'a yes from the app is not a failure');
const nameOf = r => BioLock.appFailure(r).name;
ok(nameOf('cancel') === 'NotAllowedError' && BioLock.failure(BioLock.appFailure('cancel'), 0).kind === 'again', 'closing Android’s window is a kind “try again”');
ok(nameOf('none') === 'NotSupportedError' && BioLock.failure(BioLock.appFailure('none'), 0).kind === 'gone', 'nothing set up on the phone any more leaves a way in (“gone”)');
ok(nameOf('busy') === 'AbortError' && BioLock.failure(BioLock.appFailure('busy'), 0).kind === 'busy', 'a question while another is open is “busy”');
ok(['error', 'something else', undefined, ''].every(r => BioLock.failure(BioLock.appFailure(r), 0).kind === 'again'), 'anything else is “try again”');
ok(BioLock.APP_ID === 'android-app' && BioLock.turnOn(memory(), BioLock.APP_ID, false, 1).id === 'android-app', 'the app’s record holds a plain word where a browser holds its key’s id');
global.window = { ChurchHubApp: fullBridge }; global.navigator = { userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) Chrome/126' };
ok(BioLock.device.viaApp() && BioLock.device.env(true, false, false).webview === false && BioLock.device.env(true, false, false).webauthn === true, 'in the app that has it the page is not told “not in this version”');
global.window = { ChurchHubApp: { version() {} } };
ok(!BioLock.device.viaApp() && BioLock.device.env(true, false, false).webview === true, 'in an older app it still is');
delete global.window; delete global.navigator;
ok(!BioLock.device.viaApp(), 'a browser (no window.ChurchHubApp) never goes through the app');
let signalledApp = [];
global.location = { hostname: 'church.example.org' };
global.PublicKeyCredential = { signalUnknownCredential: o => { signalledApp.push(o); return Promise.resolve(); } };
{ const s6 = memory(); BioLock.turnOn(s6, BioLock.APP_ID, false, 1); BioLock.forget(s6, 'off'); ok(signalledApp.length === 0 && BioLock.read(s6) === null, 'switching it off in the app tells no browser anything (there is no key), and removes the record'); }
delete global.PublicKeyCredential;

console.log('The old app’s side of the bridge (phones keep that app until they update), and the new app');
const fsA = require('fs'), pathA = require('path');
const read = f => fsA.readFileSync(pathA.join(__dirname, '..', f), 'utf8');
const web = read('js/biolock.js'), shell = read('js/app.js'), manifest = read('android/app/src/main/AndroidManifest.xml');
ok(/app\(\)\.unlockAvailable\(\)/.test(web) && /app\(\)\.unlock\(token, /.test(web), 'the page still calls the old app’s two functions with their shape');
ok(/window\.churchHubUnlocked = function \(token, result\)/.test(web), 'and still listens for its answer (window.churchHubUnlocked)');
ok(/window\.churchHubAway = /.test(shell) && /window\.churchHubReturn = /.test(shell), 'and still has what it calls when it is left and come back to');
const javaDir = 'android/app/src/main/java/org/christchurchhowick/churchhub';
const java = fsA.readdirSync(pathA.join(__dirname, '..', javaDir)).map(f => read(javaDir + '/' + f)).join('\n');
ok(!/android\.webkit|JavascriptInterface|biometric/i.test(java) && !/USE_BIOMETRIC|WebView/i.test(manifest.replace(/<!--[\s\S]*?-->/g, '')) &&
  /com\.google\.androidbrowserhelper\.trusted\.LauncherActivity/.test(manifest), 'the new app is the website in the phone’s browser, with no bridge of its own, so the browser’s lock is used');

console.log('Telling the browser a key is gone (where it can)');
global.location = { hostname: 'church.example.org' };
let signalled = [];
global.PublicKeyCredential = { signalUnknownCredential: o => { signalled.push(o); return Promise.resolve(); } };
BioLock.CLEARED_BY.forEach(why => {
  signalled = []; const s2 = memory(); BioLock.turnOn(s2, 'cred-xyz', false, 1); BioLock.forget(s2, why);
  ok(signalled.length === 1 && signalled[0].rpId === 'church.example.org' && signalled[0].credentialId === 'cred-xyz', why + ': the browser is told the key is no longer used');
});
signalled = []; BioLock.forget(memory(), 'off'); ok(signalled.length === 0, 'nothing to tell when there was no lock');
global.PublicKeyCredential = { signalUnknownCredential: () => { throw new Error('boom'); } };
const s3 = memory(); BioLock.turnOn(s3, 'c', false, 1);
let thrown = false; try { BioLock.forget(s3, 'sign-out'); } catch (e) { thrown = true; }
ok(!thrown && BioLock.read(s3) === null, 'a browser that throws never holds up signing out');
global.PublicKeyCredential = { signalUnknownCredential: () => Promise.reject(new Error('no')) };
const s4 = memory(); BioLock.turnOn(s4, 'c', false, 1); BioLock.forget(s4, 'wipe'); ok(BioLock.read(s4) === null, '…nor one whose answer is a refusal');
delete global.PublicKeyCredential; const s5 = memory(); BioLock.turnOn(s5, 'c', false, 1); BioLock.forget(s5, 'off'); ok(BioLock.read(s5) === null, 'a browser without it does nothing');
/* One lock per church (24 Dec 2026): the record carries the church's project id, as every other per-church name does (js/church.js key). */
{
  const Church = global.Church = require('../js/church.js');
  const KEY = 'church_hub_biolock', ASKED = 'church_hub_biolock_asked', OWNER = 'church_hub_keys_owner';
  const A = 'demo-first-church', B = 'demo-second-church', KA = KEY + ':' + A, KB = KEY + ':' + B;
  /** A stand-in for the browser's localStorage. room(k): may this name be written? (a full device: names already there can be written over) */
  const device = (init, room) => {
    const m = new Map(Object.entries(init || {}));
    return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { if (room && !m.has(k) && !room(k)) throw new Error('QuotaExceededError'); m.set(k, String(v)); },
      removeItem: k => { m.delete(k); }, key: i => Array.from(m.keys())[i] || null, get length() { return m.size; }, names: () => Array.from(m.keys()).filter(k => /biolock/.test(k)).sort().join(' '), dump: () => JSON.stringify(Array.from(m)) };
  };
  const full = init => device(init, () => false);
  const cfgOf = id => ({ apiKey: 'k', projectId: id });
  /** Open a page: search is the address's ?…; A is the built-in church. Church.resolve decides, as in the browser. */
  const open = (store, search) => {
    if (store.getItem(OWNER) === null) Church.oldKeysOwner(store, store.getItem('church_hub_current') || '');
    const page = Church.resolve(search || '', store, null);
    global.window = { CHURCH_HUB_FIREBASE: page.mode === 'live' && page.config ? page.config : cfgOf(A), CHURCH_HUB_CHURCH: page };
    global.location = { hostname: 'church.example.org', search: search || '' };
  };
  const old = (id, more) => JSON.stringify(Object.assign({ v: 1, id: id, on: true, last: 5, away: '15' }, more));
  const cold = { signedIn: true, live: true, shared: false, cold: true };
  const BOTH = KEY + ' ' + KA, twins = store => store.getItem(KEY) !== null && store.getItem(KEY) === store.getItem(KA);
  const locksHere = store => BioLock.shouldLock(BioLock.read(store), cold);
  let told = [];
  global.PublicKeyCredential = { signalUnknownCredential: o => { told.push(o.credentialId); return Promise.resolve(); } };
  /** Two churches on one device, each with its own lock. */
  const two = () => { const d = device(); open(d); Church.save(d, B, cfgOf(B), A); open(d, '?c=' + A); BioLock.turnOn(d, 'key-a', false, 1); open(d, '?c=' + B); BioLock.turnOn(d, 'key-b', false, 1); return d; };

  console.log('One lock per church');
  let d = device(); open(d);
  BioLock.turnOn(d, 'key-a', false, 1);
  ok(d.names() === KA && KA === Church.key(KEY, A), 'the record is kept under the church’s own name: ' + d.names());
  d = two();
  ok(d.names() === KA + ' ' + KB, 'two churches on one device: two records');
  ok(BioLock.read(d).id === 'key-b' && (BioLock.setAway(d, '5'), BioLock.markUnlocked(d, 9), open(d, '?c=' + A), BioLock.read(d).id === 'key-a' && BioLock.read(d).away === '1' && BioLock.read(d).last === 1), 'each reads its own; the time away and the last unlock of one change nothing for the other');
  ['sign-out', 'wipe', 'purge', 'off'].forEach(why => {
    d = two(); open(d, '?c=' + B); told = []; BioLock.forget(d, why);
    ok(d.names() === KA && BioLock.read(d) === null && told.join() === 'key-b', why + ' at the second church removes its own lock, and tells the browser about that key only');
    open(d, '?c=' + A); ok(locksHere(d), '… and the first church is still locked');
    d = two(); open(d, '?c=' + A); BioLock.forget(d, why); open(d, '?c=' + B);
    ok(d.names() === KB && locksHere(d), '… and the other way round');
  });
  d = two(); d.setItem(KEY, old('key-old')); d.setItem(KEY + ':demo-third-church', '{damaged'); BioLock.say(d, 'no', false); told = [];
  BioLock.forget(d, 'shared');
  ok(d.names() === '' && told.sort().join() === 'key-a,key-b,key-old', 'the shared-computer tick leaves no record of any church, old or damaged, and tells the browser about every key');
  d = device({ [KEY + ':abc-def']: old('x'), [KEY + ':abc-def-2']: old('y') }); global.window = { CHURCH_HUB_FIREBASE: cfgOf('abc-def'), CHURCH_HUB_CHURCH: null };
  BioLock.forget(d, 'sign-out'); ok(d.names() === KEY + ':abc-def-2', 'a church whose id begins with another’s keeps its own');
  d = device(); open(d); BioLock.say(d, 'no', false); Church.save(d, B, cfgOf(B), A); open(d, '?c=' + B);
  ok(!BioLock.offerOnHome(capable, d) && d.names() === ASKED, '“No thanks” is one answer for the device, whichever church is open');

  console.log('The lock from before (one for the device)');
  d = device({ [KEY]: old('key-1') }); open(d);
  let before = d.dump();
  ok(locksHere(d) && BioLock.read(d).id === 'key-1' && BioLock.read(d).away === '15' && !BioLock.offerOnHome(capable, d), 'it is on at once, with the same key and time away: nobody sets it up again');
  ok(d.dump() === before, 'reading it changes nothing: before an unlock, a page of the older version in another tab still finds its lock');
  told = []; ok(BioLock.markUnlocked(d, 77).id === 'key-1' && d.names() === BOTH && twins(d) && BioLock.read(d).last === 77 && BioLock.read(d).away === '15' && told.length === 0, 'the first unlock puts it under the church’s own name, and keeps the old name in step (the same record); the phone’s key stays in use');
  before = d.dump(); BioLock.markUnlocked(d, 77); ok(d.dump() === before, 'it is moved once');
  d = device({ [KEY]: old('key-1') }); open(d); ok(BioLock.setAway(d, '5').away === '5' && d.names() === BOTH && twins(d), 'so does a change of the time away');
  ['sign-out', 'wipe', 'purge', 'off'].forEach(why => {
    d = device({ [KEY]: old('key-1') }); open(d); told = []; BioLock.forget(d, why);
    ok(d.names() === '' && told.join() === 'key-1', why + ' before it was moved removes it');
  });
  d = device({ [KEY]: old('key-1'), [KA]: '{damaged' }); open(d); ok(locksHere(d) && BioLock.markUnlocked(d, 8) && d.names() === BOTH && twins(d) && BioLock.read(d).id === 'key-1', 'a damaged record under the new name does not hide it');
  d = device({ [KEY]: old('key-1'), [KA]: old('key-2') }); open(d); told = []; BioLock.markUnlocked(d, 8);
  ok(BioLock.read(d).id === 'key-2' && d.names() === BOTH && twins(d) && told.join() === 'key-1', 'when there are both, the church’s own is used, and the old key is given up at the next unlock');

  console.log('Another church’s link never takes a lock off');
  d = device({ [KEY]: old('key-1') }); open(d); Church.save(d, B, cfgOf(B), A);
  open(d, '?c=' + B);
  ok(BioLock.read(d) === null && BioLock.setAway(d, '5') === null && BioLock.markUnlocked(d) === null && d.names() === KEY, 'the second church does not take the first church’s old lock');
  BioLock.turnOn(d, 'key-b', false, 1); ok(d.names() === KEY + ' ' + KB, '… its own is kept beside it');
  ['sign-out', 'wipe', 'purge', 'off'].forEach(why => BioLock.forget(d, why));
  ok(d.names() === KEY, '… and nothing done at the second church removes it');
  open(d, '?c=' + A); ok(locksHere(d) && BioLock.markUnlocked(d, 3) && d.names() === BOTH && twins(d), 'back at the first church it is still locked, and an unlock moves it');
  d = device({ [KEY]: old('key-1') }); open(d); BioLock.markUnlocked(d, 2);
  ok(['?c=demo-unknown-church', '?c=' + A, '?c=', '?c=NOT%20ONE', '?x=1', ''].every(q => { open(d, q); return locksHere(d); }), 'a link to a church this device does not know (the page then still shows the built-in church), or an odd address: locked');
  d = device({ [KEY]: old('key-1') }); ok(['?c=demo-unknown-church', '?c=' + A, '?c=', '?x=1', ''].every(q => { open(d, q); return locksHere(d); }), '… also before the old record was moved');
  d = device({ [KEY]: old('key-1'), [OWNER]: '@built-in' }); d.setItem('church_hub_church:' + B, JSON.stringify(cfgOf(B))); open(d, '?c=' + B); BioLock.forget(d, 'sign-out');
  ok(d.names() === KEY && BioLock.read(d) === null, 'also when only “the built-in church” is written down as the owner');
  open(d); Church.forget(d, B); open(d); ok(locksHere(d), '… whose page still asks for it');

  console.log('A full device');
  d = full({ [KEY]: old('key-1'), [OWNER]: '@built-in' }); open(d);
  ok(locksHere(d) && BioLock.markUnlocked(d, 50).last === 50 && d.names() === KEY && locksHere(d), 'the old record can’t be moved: it stays in use where it is, still locked');
  ok(BioLock.setAway(d, '5').away === '5' && BioLock.read(d).away === '5', '… and the time away can still be changed');
  told = []; BioLock.forget(d, 'sign-out'); ok(d.names() === '' && told.join() === 'key-1', '… and a sign-out still removes it');
  ok(BioLock.turnOn(d, 'key-2', false, 1) === null && d.names() === '', 'with no room for a record the lock is not switched on (and says so)');
  d = device({ [KEY]: old('key-1'), [OWNER]: '@built-in' }); d.setItem = () => {}; open(d);
  BioLock.markUnlocked(d, 50); ok(d.names() === KEY && locksHere(d), 'a browser that drops what is written without saying so: the old record is not removed');
  // It could not even be written down whose the old names are
  d = full({ [KEY]: old('key-1') }); open(d);
  ok(d.getItem(OWNER) === null && locksHere(d) && BioLock.markUnlocked(d, 60).last === 60 && d.names() === KEY, 'not known whose it is: still locked, and not moved');
  BioLock.forget(d, 'sign-out'); ok(d.names() === '', '… a sign-out removes it');
  d = device({ [KEY]: old('key-1'), ['church_hub_church:' + B]: JSON.stringify(cfgOf(B)) }, k => k !== OWNER); open(d, '?c=' + B);
  ok(locksHere(d) && BioLock.markUnlocked(d, 60) && d.names() === KEY, '… on another church’s page it is asked for too (the safe side), and is not taken over by it');
  open(d); ok(locksHere(d), '… so its own church still finds it');
  ok(d.getItem(OWNER) === null, 'this file never writes down whose the old names are (only js/church.js does)');

  /* The old name kept in step with the church's own (24 Dec 2026), for a page of the older version that is still open: Older is js/biolock.js as
   * it was, on the same storage. An older page locks, asks and covers by its own read() of the old name (js/app.js bioStart, bioBack, bioUnlock). */
  console.log('A page of the older version still open beside this one');
  const Older = require('./fixtures/biolock-one-per-device.js');
  /** Would the older page still lock when opened and after time away or left in view, and ask the phone for this key (not just open)? */
  const olderLocks = (store, id) => { const st = Older.read(store), away = { signedIn: true, live: true, shared: false };
    return !!st && st.id === id && Older.shouldLock(st, cold) && Older.shouldLock(st, Object.assign({ hiddenAt: 0, now: 9e6 }, away)) && Older.shouldLockIdle(st, Object.assign({ lastActive: 0, now: 9e6 }, away)); };
  const moved = store => { const x = store || device(); open(x); Older.turnOn(x, 'key-1', false, 1); Older.setAway(x, '15'); BioLock.markUnlocked(x, 10); return x; };
  d = device(); open(d); Older.turnOn(d, 'key-1', false, 1);
  ok(olderLocks(d, 'key-1') && locksHere(d), 'a lock switched on in the older version: both ask');
  BioLock.markUnlocked(d, 10);
  ok(d.names() === BOTH && olderLocks(d, 'key-1'), 'after the unlock on this version the older page still finds its lock, switched on and with the same key');
  BioLock.markUnlocked(d, 11); BioLock.setAway(d, 'now');
  ok(olderLocks(d, 'key-1') && Older.read(d).away === 'now' && Older.read(d).last === 11, '… after the next ones too, and a new time away counts there as well');
  Older.markUnlocked(d, 20); ok(locksHere(d) && BioLock.read(d).id === 'key-1' && olderLocks(d, 'key-1'), 'an unlock on the older page takes nothing off here');
  ['sign-out', 'wipe', 'purge', 'off'].forEach(why => {
    d = moved(); told = []; BioLock.forget(d, why);
    ok(d.names() === '' && told.join() === 'key-1' && !locksHere(d) && Older.read(d) === null, why + ' here leaves nothing behind under either name, and tells the browser once');
    d = moved(); Older.markUnlocked(d, 30); BioLock.forget(d, why); ok(d.names() === '', '… also when the older page wrote last');
    d = moved(); Older.forget(d, why); BioLock.markUnlocked(d, 40); ok(d.getItem(KEY) === null && locksHere(d), '… done on the older page, an unlock here does not bring the old name back (this page still asks)');
  });
  d = moved(); BioLock.say(d, 'no', false); BioLock.forget(d, 'shared'); ok(d.names() === '', 'the shared-computer tick leaves nothing behind under either name');
  d = moved(); Church.save(d, B, cfgOf(B), A); open(d, '?c=' + B); BioLock.forget(d, 'shared'); ok(d.names() === '', '… ticked at another church too');
  d = device(); open(d); BioLock.turnOn(d, 'key-2', false, 1); BioLock.markUnlocked(d, 2); BioLock.setAway(d, '5');
  ok(d.names() === KA, 'a lock first switched on in this version never gets the old name');
  // another church on the same device
  ['sign-out', 'wipe', 'purge', 'off'].forEach(why => {
    d = moved(); Church.save(d, B, cfgOf(B), A); open(d, '?c=' + B); BioLock.turnOn(d, 'key-b', false, 1); const was = d.getItem(KEY) + d.getItem(KA);
    BioLock.setAway(d, '5'); BioLock.markUnlocked(d, 50); told = []; BioLock.forget(d, why);
    ok(d.names() === BOTH && d.getItem(KEY) + d.getItem(KA) === was && told.join() === 'key-b' && olderLocks(d, 'key-1'), 'another church’s time away, unlock and ' + why + ' change nothing of it, under either name');
    open(d, '?c=' + B); BioLock.turnOn(d, 'key-b', false, 1); open(d, '?c=' + A); BioLock.forget(d, why);
    ok(d.names() === KB, '… and ' + why + ' at its own church takes both its names and leaves the other church’s lock');
  });
  // the owner is written down only as "the built-in church", and the built-in church is then opened as a saved one: the record beside it says whose it is
  const savedA = ids => { const x = device({ [OWNER]: '@built-in' }); open(x); Older.turnOn(x, ids, false, 1); BioLock.markUnlocked(x, 10); x.setItem('church_hub_church:' + A, JSON.stringify(cfgOf(A))); x.setItem('church_hub_church:' + B, JSON.stringify(cfgOf(B))); return x; };
  d = savedA('key-1'); open(d, '?c=' + A); BioLock.setAway(d, 'now'); ok(twins(d) && Older.read(d).away === 'now', 'a church opened by its own link keeps its two names in step');
  BioLock.forget(d, 'sign-out'); ok(d.names() === '', '… and its sign-out leaves neither behind');
  d = savedA(BioLock.APP_ID); open(d, '?c=' + B); BioLock.turnOn(d, BioLock.APP_ID, false, 60); BioLock.forget(d, 'sign-out');
  ok(d.names() === BOTH && olderLocks(d, BioLock.APP_ID), 'in the older Android app, where every record has the same word for its id, another church’s sign-out still leaves it alone');
  open(d, '?c=' + A); BioLock.forget(d, 'sign-out'); ok(d.names() === '', '… and its own takes both');
  // the old name could not be written over (a device that is quite full)
  d = device({ [KEY]: old('key-1'), [KA]: old('key-2') }); open(d); { const set = d.setItem; d.setItem = (k, v) => { if (k === KEY) throw new Error('QuotaExceededError'); set(k, v); }; }
  told = []; ok(BioLock.markUnlocked(d, 8) && olderLocks(d, 'key-1') && told.length === 0, 'when the old name can’t be written over it stays a lock, and its key is not given up');
  BioLock.forget(d, 'off'); ok(d.names() === '' && told.sort().join() === 'key-1,key-2', '… until it is switched off: then both go');

  console.log('Beside an older js/church.js (from before 19 Dec 2026: it can’t say whose the old names are)');
  const now = global.Church, oldChurch = { resolve: now.resolve, save: now.save, forget: now.forget, current: now.current, remembered: now.remembered, link: now.link, validId: now.validId, param: now.param };
  [['an older js/church.js', oldChurch], ['no js/church.js at all', undefined]].forEach(([what, church]) => {
    const beside = (store, search) => { global.Church = now; open(store, search); if (church) global.Church = church; else delete global.Church; };
    const movedBeside = () => { global.Church = now; const x = moved(); beside(x); return x; };   // moved while js/church.js was up to date
    d = device({ [KEY]: old('key-1') }); beside(d); let threw = false, was = null; try { was = BioLock.read(d); } catch (e) { threw = true; }
    ok(!threw && was && was.id === 'key-1' && locksHere(d), what + ': a lock from before is found, and nothing throws');
    ok(BioLock.markUnlocked(d, 70).last === 70 && BioLock.setAway(d, '5').away === '5' && d.names() === KEY && olderLocks(d, 'key-1'), '… it stays under its old name');
    BioLock.forget(d, 'sign-out'); ok(d.names() === '', '… and a sign-out removes it');
    d = movedBeside(); ok(d.names() === BOTH && locksHere(d) && BioLock.setAway(d, 'now') && twins(d), '… after the move it is found, and the two names stay in step');
    ['sign-out', 'wipe', 'purge', 'off', 'shared'].forEach(why => { d = movedBeside(); BioLock.forget(d, why); ok(d.names() === '', '… ' + why + ' leaves neither name behind'); });
    d = device(); global.Church = now; open(d); BioLock.turnOn(d, 'key-2', false, 1); beside(d); ok(locksHere(d) && BioLock.read(d).id === 'key-2', '… a lock switched on in this version is found too');
    ok(BioLock.turnOn(broken, 'a', false, 1) === null && BioLock.read(broken) === null && BioLock.forget(broken, 'sign-out') === null, '… and no storage at all breaks nothing');
    d = device({ [KEY]: old('key-1') }); beside(d, '?demo'); BioLock.forget(d, 'sign-out'); ok(d.names() === KEY, '… nor does signing out of the demo take it off');
    global.Church = now;
  });

  console.log('The demo');
  d = device({ [KEY]: old('key-1'), [KA]: old('key-2') }); open(d, '?demo');
  BioLock.forget(d, 'sign-out'); BioLock.forget(d, 'off'); ok(d.names() === KEY + ' ' + KA, 'signing out of the demo takes off nobody’s lock');
  d = device(); open(d, '?demo=fresh'); BioLock.turnOn(d, 'x', false, 1); ok(d.names() === KEY && BioLock.read(d).id === 'x', 'the demo keeps today’s name');
  BioLock.forget(d, 'shared'); ok(d.names() === '', 'the shared-computer tick clears it');
  ok(BioLock.forget(broken, 'shared') === null && (open(device()), BioLock.read(broken) === null && BioLock.turnOn(broken, 'a', false, 1) === null && BioLock.forget(broken, 'shared') === null && BioLock.forget(broken, 'sign-out') === null), 'no storage at all: nothing breaks');
  delete global.window; delete global.PublicKeyCredential; delete global.Church;
}
process.on('unhandledRejection', e => { console.log('  ✗ an unhandled rejection: ' + e); fails++; });

console.log(fails ? '\n' + fails + ' check(s) FAILED' : '\nAll checks passed');
process.exit(fails ? 1 : 0);
