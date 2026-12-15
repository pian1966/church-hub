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

console.log('Both sides of the Android bridge use the same names (the Java can’t be run here, so this keeps them in step)');
const fsA = require('fs'), pathA = require('path');
const read = f => fsA.readFileSync(pathA.join(__dirname, '..', f), 'utf8');
const java = read('android/app/src/main/java/org/christchurchhowick/churchhub/MainActivity.java'), lockJava = read('android/app/src/main/java/org/christchurchhowick/churchhub/AppLock.java');
const web = read('js/biolock.js'), shell = read('js/app.js'), manifest = read('android/app/src/main/AndroidManifest.xml');
ok(/public boolean unlockAvailable\(\)/.test(java) && /public void unlock\(String token, String title, String subtitle\)/.test(java), 'the app has the two bridge functions the page asks for (unlockAvailable, unlock(token, title, subtitle))');
ok(/app\(\)\.unlockAvailable\(\)/.test(web) && /app\(\)\.unlock\(token, /.test(web), 'the page calls them with that shape');
ok(/window\.churchHubUnlocked\(" \+ JSONObject\.quote\(token\) \+ "," \+ JSONObject\.quote\(result\)/.test(java) && /window\.churchHubUnlocked = function \(token, result\)/.test(web), 'the app answers by token and the page listens for it (window.churchHubUnlocked)');
ok(/churchHubAway\(\)/.test(java) && /churchHubReturn\(\)/.test(java) && /window\.churchHubAway = /.test(shell) && /window\.churchHubReturn = /.test(shell), 'the app tells the page when it is left and come back to, and the page has both');
const answers = (lockJava.match(/return "(\w+)";|answer\.done\("(\w+)"\)/g) || []).map(x => x.replace(/.*"(\w+)".*/, '$1'));
ok(['ok', 'cancel', 'none', 'error'].every(a => answers.indexOf(a) >= 0) && answers.every(a => ['ok', 'cancel', 'none', 'error'].indexOf(a) >= 0), 'the app only ever answers ok, cancel, none or error (and the page knows each)');
ok(/android\.permission\.USE_BIOMETRIC/.test(manifest), 'the app asks for Android’s ordinary USE_BIOMETRIC permission (nobody is asked)');
ok(!/FLAG_SECURE|getSharedPreferences|SharedPreferences|openFileOutput|KeyStore|KeyGenParameterSpec|Cipher/.test(java + lockJava), 'the app keeps nothing and makes no key for this lock');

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
process.on('unhandledRejection', e => { console.log('  ✗ an unhandled rejection: ' + e); fails++; });

console.log(fails ? '\n' + fails + ' check(s) FAILED' : '\nAll checks passed');
process.exit(fails ? 1 : 0);
