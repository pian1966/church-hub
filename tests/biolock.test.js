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
ok(!BioLock.shouldLock(st, Object.assign({}, ctx, { cold: true, preview: true })), 'not while viewing as someone else');
ok(!BioLock.shouldLock(st, Object.assign({}, ctx, { cold: true, shared: true })), 'not on a shared or public computer, even if a record were left behind');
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

console.log(fails ? '\n' + fails + ' check(s) FAILED' : '\nAll checks passed');
process.exit(fails ? 1 : 0);
