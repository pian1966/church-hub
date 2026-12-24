/*
 * Church & Trellis – the fingerprint and face lock on this phone or computer (docs/help/private-on-this-phone.md, docs/POPIA.md
 * "Fingerprint and face unlock"). No server: nothing about it is written to Firestore, to People or to any log.
 *
 * What it is: once someone is signed in and has switched it on (Me → Keep it private on this phone), Church & Trellis asks the
 * device's own screen lock, fingerprint or face (WebAuthn, a platform authenticator, user verification required) when it is opened,
 * or comes back after the time away they chose. The phone does the checking: the app never receives or sees a fingerprint or a face,
 * only "the owner of this device said yes". It is a lock on the app, not a vault: whoever is expert and holds the phone for long
 * enough is not stopped, and it does not protect the church's records on the device any better than before.
 *
 * What is kept, on this device only (localStorage): for each church used on it one record { v, id, on, last, away } – the credential's
 * id (random, made by the phone, not a person's id, name or email), the switched-on flag, the time of the last unlock and the time-away
 * choice – and, when someone says "No thanks" to the offer on Home, a "no" (one for the device) so it is never offered again. This
 * church's record is removed at sign-out, a wipe, a purge of the signed-in person and switching it off; the shared-or-public-computer
 * tick removes every church's. A lock switched on before 24 Dec 2026 is also kept under the name it had then, and goes with it.
 *
 * Two layers: the pure rules (everything above `device`: offering rules, the time-away rule, clearing – tested: tests/biolock.test.js)
 * and `device`, the one thin layer that talks to the browser (WebAuthn) – or, inside the Android app, to Android's own fingerprint,
 * face and screen-lock window through the app's bridge (window.ChurchHubApp.unlock; android/.../AppLock.java), because a WebView has no
 * WebAuthn. In the app there is no key at all: the record keeps APP_ID where a browser keeps the credential's id. Storage is passed in,
 * so the rules run without a browser.
 */
var BioLock = (function () {
  'use strict';
  var TX = function (s) { return s; };   // a text kept in a list, translated where it is shown (the language test checks it)
  var KEY = 'church_hub_biolock', ASKED_KEY = 'church_hub_biolock_asked';
  /** The name the phone's own password store shows for the key (nothing about the person). */
  var LOCK_NAME = 'Church & Trellis lock';

  /** How long away before the lock shows again (only while it is on). The words are translated where shown. */
  var AWAY = [{ id: 'now', ms: 0, label: TX('Straight away') }, { id: '1', ms: 60000, label: TX('After 1 minute') },
    { id: '5', ms: 300000, label: TX('After 5 minutes') }, { id: '15', ms: 900000, label: TX('After 15 minutes') }];
  var DEFAULT_AWAY = '1';
  /** What clears the device's record (each one has its own test). */
  var CLEARED_BY = ['sign-out', 'wipe', 'purge', 'shared', 'off'];

  function awayMs(id) { for (var i = 0; i < AWAY.length; i++) if (AWAY[i].id === id) return AWAY[i].ms; return 60000; }
  function awayId(id) { for (var i = 0; i < AWAY.length; i++) if (AWAY[i].id === id) return id; return DEFAULT_AWAY; }

  /* ---------- which church's record? ----------
   * Each church has its own, named by Church.key (js/church.js) for the church this page talks to, so signing out of one church never
   * takes the lock off for another. The demo, and a page with no church, use the plain name (KEY).
   * Before 24 Dec 2026 there was one record for the device, under the plain name. It belongs to the church that owns the device's other
   * old names (the same test js/store.js uses) and is asked for from there until write() puts it under that church's own name: after an
   * unlock, never before one. The plain name is then kept in step, not removed: a page of the older version, still open in another tab,
   * knows only that name, and without a record there it would open by itself and never lock again. It goes when the lock goes (forget).
   * A lock switched on when there was no plain name never gets one. On a full device the record stays in use where it is. */
  function inDemo() { return typeof location !== 'undefined' && /[?&]demo(=|&|$)/.test(location.search || ''); }
  /** js/church.js, or null when it can't say whose the old names are: a copy from before 19 Dec 2026, which a phone with a weak signal
   *  can still have beside a newer copy of this file. Nothing here may throw: the page is drawn first and locked after. */
  function churches() { return typeof Church !== 'undefined' && Church.validId && Church.key && Church.oldKeysOwner && Church.ownsOldKeys ? Church : null; }
  /** The project id of the church this page talks to, decided as js/store.js does (HERE); '' in the demo and when there is none. */
  function church() {
    var cfg = (typeof window !== 'undefined' && window.CHURCH_HUB_FIREBASE) || {}, c = churches();
    return cfg.apiKey && cfg.projectId && !inDemo() && (!c || c.validId(cfg.projectId)) ? cfg.projectId : '';
  }
  /** Are these two records one lock (the plain name kept in step with a church's own)? A key's id is random, so the same id is the same
   *  lock; in the Android app every id is the same word (APP_ID), so there the last unlock must be the same too. */
  function sameLock(a, b) { return !!a && !!b && a.id === b.id && (a.id !== APP_ID || a.last === b.last); }
  /** → { name: this church's own name, old: is the plain-name record this church's too?, move: may write() put it under `name`, and keep
   *  the two in step? }. When it can't be known whose it is (js/church.js could not write that down: a full device; or it is an older
   *  copy), it stays what it was, the one lock of the device: every church's page asks for it, a sign-out removes it, and it is not
   *  moved. One that is this church's own record kept in step is always this church's, so a sign-out never leaves it behind. */
  function place(store) {
    var id = church(); if (!id) return { name: KEY, old: false, move: false };
    var c = churches(), name = c ? c.key(KEY, id) : KEY + ':' + id;
    if (sameLock(readAt(store, KEY), readAt(store, name))) return { name: name, old: true, move: true };
    if (!c) return { name: name, old: true, move: false };
    var known = true;   // oldKeysOwner tries to write only when nothing is written down; here nothing is ever written
    var owner = c.oldKeysOwner({ getItem: function (k) { return store.getItem(k); }, setItem: function () { known = false; } }, id);
    var mine = !known || c.ownsOldKeys(owner, window.CHURCH_HUB_CHURCH, id);
    return { name: name, old: mine, move: mine && known };
  }

  /* ---------- the record on this device ---------- */
  /** The record of the church this page talks to, or null. Changes nothing. */
  function read(store) { var at = place(store); return readAt(store, at.name) || (at.old ? readAt(store, KEY) : null); }
  function readAt(store, name) {
    try {
      var s = JSON.parse(store.getItem(name) || 'null');
      if (!s || s.v !== 1 || s.on !== true || typeof s.id !== 'string' || !s.id) return null;   // anything else is as if there were none
      return { v: 1, id: s.id, on: true, last: +s.last || 0, away: awayId(s.away) };
    } catch (e) { return null; }
  }
  function put(store, name, text) { try { store.setItem(name, text); return store.getItem(name) === text; } catch (e) { return false; } }
  /** Keep this church's record. A record from before (plain name) is written over with the same, once the church's own is really there. */
  function write(store, st) {
    var at = place(store), text = JSON.stringify(st), before = at.old ? readAt(store, KEY) : null;
    if (before && !at.move && !readAt(store, at.name)) return put(store, KEY, text);   // not known whose it is: it stays the device's one lock
    if (!put(store, at.name, text)) return !!before && !readAt(store, at.name) && put(store, KEY, text);   // no room for a new name: the old one stays in use
    if (before && at.move && put(store, KEY, text) && before.id !== st.id) device.signalGone(before.id);   // could not be written over: that key is still asked for there
    return true;
  }
  function remove(store, names) { names.forEach(function (k) { try { store.removeItem(k); } catch (e) {} }); }
  /** The names of every church's record on this device ([] when the storage can't be listed). */
  function everyName(store) {
    var out = [];
    try { for (var i = 0; i < store.length; i++) { var k = store.key(i); if (k && k.indexOf(KEY + ':') === 0) out.push(k); } } catch (e) {}
    return out;
  }
  /** Remove this church's record (its lock is off; another church's stays) and tell the browser, where it can be told, that the phone's
   *  key is no longer used. `why` is one of CLEARED_BY. 'shared' removes every church's: nothing is kept on a shared computer. The "No
   *  thanks" to the offer stays: it is not a secret, and asking again after every sign-out would be nagging – except on a shared computer. */
  function forget(store, why) {
    var at = place(store), names = [at.name];
    if (why === 'shared') names = names.concat(KEY, everyName(store));
    else if (at.old) names.push(KEY);
    else if (inDemo()) return null;   // the demo has no lock of its own: the plain name can only be a church's record (still to be moved, or kept in step)
    var ids = names.map(function (k) { var st = readAt(store, k); return st && st.id; }).filter(function (id, i, a) { return id && a.indexOf(id) === i; });
    remove(store, why === 'shared' ? names.concat(ASKED_KEY) : names);
    ids.forEach(device.signalGone);   // the device layer does the call; it never throws and never waits
    return null;
  }
  /** Switch it on: the credential the phone made. Never on a shared or public computer (nothing is kept there). */
  function turnOn(store, credentialId, shared, now) {
    if (shared || !credentialId) return null;
    var st = { v: 1, id: String(credentialId), on: true, last: now || Date.now(), away: DEFAULT_AWAY };
    return write(store, st) ? st : null;
  }
  function setAway(store, id) {
    var st = read(store); if (!st) return null;
    st.away = awayId(id); return write(store, st) ? st : null;
  }
  function markUnlocked(store, now) {
    var st = read(store); if (!st) return null;
    st.last = now || Date.now(); return write(store, st) ? st : null;
  }
  /** "No thanks" to the offer on Home: never again (on this device). Nothing is written on a shared or public computer. */
  function say(store, answer, shared) {
    if (shared) return false;
    try { store.setItem(ASKED_KEY, answer === 'no' ? 'no' : 'yes'); return true; } catch (e) { return false; }
  }
  function asked(store) { try { return store.getItem(ASKED_KEY) || ''; } catch (e) { return ''; } }

  /* ---------- may it be offered here? ---------- */
  /** env: { live, shared, webview, webauthn (the browser has WebAuthn), platform (true / false / null: not known yet) }.
   *  → { ok, why } where why, when not ok, is 'demo' | 'shared' | 'webview' | 'unsupported' | 'checking'.
   *  Me hides the whole card for demo, shared, unsupported and checking; for 'webview' it shows one line of explanation. */
  function availability(env) {
    env = env || {};
    if (!env.live) return { ok: false, why: 'demo' };
    if (env.shared) return { ok: false, why: 'shared' };
    if (env.webview) return { ok: false, why: 'webview' };
    if (!env.webauthn) return { ok: false, why: 'unsupported' };
    if (env.platform === null || env.platform === undefined) return { ok: false, why: 'checking' };
    return env.platform ? { ok: true, why: '' } : { ok: false, why: 'unsupported' };
  }
  /** The gentle card on Home after a first sign-in on a device that can do it: not when it is on already, not after "No thanks". */
  function offerOnHome(env, store) {
    return availability(env).ok && !read(store) && asked(store) !== 'no' && !env.preview;
  }

  /* ---------- when does it lock? ---------- */
  /** Is there a lock to apply at all? Not signed out, not in the demo, not on a shared computer. "View as" is NOT an exception: an
   *  Administrator viewing as a member is still looking at the church's real records. */
  function armed(st, ctx) {
    return !!(st && st.on === true && st.id && ctx && ctx.signedIn && ctx.live && !ctx.shared);
  }
  /** ctx: { signedIn, live, shared, cold (the app has just been opened), hiddenAt (when it went to the background, or null), now }.
   *  Locked on a cold start, and on coming back after the chosen time away; never signed out, in the demo or on a shared computer. */
  function shouldLock(st, ctx) {
    if (!armed(st, ctx)) return false;
    if (ctx.cold) return true;
    if (ctx.hiddenAt === null || ctx.hiddenAt === undefined) return false;
    var gone = (ctx.now === undefined ? Date.now() : ctx.now) - ctx.hiddenAt;
    return gone < 0 || gone >= awayMs(st.away);   // a clock put back counts as long enough: the safe side
  }

  /* ---------- a computer left in view ---------- */
  var MIN_IDLE = 300000;   // never sooner than 5 minutes with no touch, key, mouse movement or scrolling
  /** How long with no touch, key or mouse before it locks: the chosen time away, but never less than 5 minutes. */
  function idleMs(st) { return Math.max(awayMs(st && st.away), MIN_IDLE); }
  /** Milliseconds left before the idle lock (0 or less: now). A clock put back counts as long enough: the safe side. */
  function idleLeft(st, lastActive, now) {
    var idle = now - lastActive;
    return idle < 0 ? 0 : idleMs(st) - idle;
  }
  /** ctx: { signedIn, live, shared, lastActive, now } – the same cases as shouldLock; nothing is written anywhere. */
  function shouldLockIdle(st, ctx) {
    return armed(st, ctx) && idleLeft(st, ctx.lastActive, ctx.now === undefined ? Date.now() : ctx.now) <= 0;
  }

  /* ---------- what went wrong, in a kind way ---------- */
  /** err: what the browser threw. → { kind, tooMany } – kind: 'again' (cancelled, a finger or face it didn't know, too many tries, timed
   *  out: the browser doesn't say which), 'gone' (no fingerprint, face or screen lock is set up any more, or the device's own ones changed
   *  so the key no longer opens), 'busy' (something else is still asking). tooMany: three tries in a row without luck. */
  function failure(err, tries) {
    var n = err && err.name || '', kind = 'again';
    if (n === 'NotSupportedError' || n === 'InvalidStateError' || n === 'SecurityError' || n === 'UnknownError') kind = 'gone';
    else if (n === 'AbortError') kind = 'busy';
    return { kind: kind, tooMany: (tries || 0) >= 3 };
  }

  /* ---------- small pure helpers for WebAuthn ---------- */
  function b64url(bytes) {
    var s = '', i; bytes = new Uint8Array(bytes);
    for (i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function fromB64url(text) {
    var s = String(text).replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '=';
    var raw = atob(s), out = new Uint8Array(raw.length), i; for (i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }
  /** Did the phone say the owner was verified (fingerprint, face or screen lock)? The "user verified" flag of the authenticator data. */
  function userVerified(authData) {
    var a = new Uint8Array(authData || []); return a.length > 32 && (a[32] & 0x04) === 0x04;
  }
  /** An Android WebView (the app's own bridge, or any other): it has no WebAuthn. Today's Android app can still ask for the lock through its
   *  bridge (appCanLock); the app as it was before that, and any other WebView, can't – Me says so in one line. */
  function isWebView(userAgent, hasBridge) { return !!hasBridge || /Android/i.test(userAgent || '') && /; wv\)/.test(userAgent || ''); }
  /** The record's id in the Android app: there is no key there (Android's own window does the asking), so it is a fixed word. */
  var APP_ID = 'android-app';
  /** Does this app bridge (window.ChurchHubApp) know how to ask for the lock itself? Today's Android app does; older ones have neither function. */
  function appCanLock(app) { return !!app && typeof app.unlock === 'function' && typeof app.unlockAvailable === 'function'; }
  /** What the Android app answered ('ok' is not a failure) → an error with a name that `failure` understands, or null when it said yes.
   *  'cancel': closed it / a finger or face it didn't know / too many tries (the same kind words as a browser's "no"); 'none': nothing set up on
   *  the phone any more; 'busy': it is already asking; anything else: it didn't work (try again). */
  function appFailure(result) {
    if (result === 'ok') return null;
    var name = result === 'none' ? 'NotSupportedError' : result === 'busy' ? 'AbortError' : 'NotAllowedError';
    return Object.assign(new Error('app: ' + result), { name: name });
  }
  /** An IP address can't be a relying party id (WebAuthn wants a domain), so the id is left out and the browser decides. */
  function rpId(hostname) { return !hostname || /^[\d.]+$/.test(hostname) || hostname.indexOf(':') >= 0 ? undefined : hostname; }

  /* ---------- the one thin layer that talks to the browser (not tested without a browser) ---------- */
  var device = (function () {
    var busy = false;
    function random(n) { var a = new Uint8Array(n); crypto.getRandomValues(a); return a; }
    function supported() {
      return typeof window !== 'undefined' && !!window.PublicKeyCredential && !!navigator.credentials && !!window.isSecureContext;
    }
    var known = null, asking = false;   // what the device answered (null: not asked yet)
    /* The Android app: Android's own window, through the app's bridge. The app answers a question later, by its token (window.churchHubUnlocked). */
    function app() { return typeof window !== 'undefined' ? window.ChurchHubApp : null; }
    function viaApp() { return appCanLock(app()); }
    var waiting = {};   // questions the app has not answered yet, by token
    if (typeof window !== 'undefined') {
      window.churchHubUnlocked = function (token, result) {
        var w = waiting[token]; if (!w) return;
        delete waiting[token]; clearTimeout(w.timer);
        var err = appFailure(result); if (err) w.reject(err); else w.resolve(true);
      };
    }
    function askApp(words) {
      return run(function () {
        return new Promise(function (resolve, reject) {
          var token = b64url(random(12)), w = { resolve: resolve, reject: reject };
          // A question the app never answers must not leave the screen waiting for ever: after two minutes it is "didn't work, try again".
          w.timer = setTimeout(function () { if (waiting[token]) { delete waiting[token]; reject(appFailure('error')); } }, 120000);
          waiting[token] = w;
          try { app().unlock(token, (words && words.title) || '', (words && words.subtitle) || ''); }
          catch (e) { delete waiting[token]; clearTimeout(w.timer); reject(appFailure('error')); }
        });
      });
    }
    /** Can this device check a fingerprint, face or screen lock itself? (Decides whether to offer it at all.) */
    function available() {
      if (viaApp()) { try { return Promise.resolve(!!app().unlockAvailable()); } catch (e) { return Promise.resolve(false); } }
      if (!supported() || !PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable) return Promise.resolve(false);
      return PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable().then(function (ok) { return !!ok; }, function () { return false; });
    }
    /** Ask the device once; when it has answered, fn() runs (the screens redraw). Later calls do nothing. */
    function ready(fn) {
      if (known !== null || asking) return;
      asking = true;
      available().then(function (ok) { known = ok; asking = false; if (fn) fn(); });
    }
    /** What the screens need to decide whether to offer it (see availability). */
    function env(live, shared, preview) {
      var inApp = viaApp();   // today's Android app can ask for the lock itself; an older one can't (Me then says so in one line)
      return { live: !!live, shared: !!shared, preview: !!preview, webview: !inApp && isWebView(navigator.userAgent, !!window.ChurchHubApp), webauthn: inApp || supported(), platform: known };
    }
    function run(fn) {
      if (busy) { var e = new Error('busy'); e.name = 'AbortError'; return Promise.reject(e); }
      busy = true;
      return fn().then(function (v) { busy = false; return v; }, function (e) { busy = false; throw e; });
    }
    /** Ask the phone to set up a key for this app on this device (its own set-up prompt). Resolves with the credential's id.
     *  In the Android app there is no key: Android's window asks once (words: { title, subtitle }, already translated) and APP_ID is the answer. */
    function create(appName, words) {
      if (viaApp()) return askApp(words).then(function () { return APP_ID; });
      return run(function () {
        var rp = { name: appName || 'Church & Trellis' }, id = rpId(location.hostname); if (id) rp.id = id;
        return navigator.credentials.create({ publicKey: {
          rp: rp,
          user: { id: random(16), name: LOCK_NAME, displayName: LOCK_NAME },   // random id and a plain name: nothing about the person
          challenge: random(32),
          pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
          authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged', requireResidentKey: false },
          attestation: 'none', timeout: 60000
        } }).then(function (cred) {
          if (!cred || !cred.rawId) throw Object.assign(new Error('no credential'), { name: 'NotAllowedError' });
          return b64url(cred.rawId);
        });
      });
    }
    /** Ask the phone for the owner's fingerprint, face or screen lock, with this key. Resolves when the owner was verified.
     *  In the Android app Android's window asks (words: { title, subtitle }, already translated); there is no key to give. */
    function verify(credentialId, words) {
      if (viaApp()) return askApp(words);
      return run(function () {
        var pk = { challenge: random(32), allowCredentials: [{ type: 'public-key', id: fromB64url(credentialId), transports: ['internal'] }], userVerification: 'required', timeout: 60000 };
        var id = rpId(location.hostname); if (id) pk.rpId = id;
        return navigator.credentials.get({ publicKey: pk }).then(function (cred) {
          var data = cred && cred.response && cred.response.authenticatorData;
          if (!userVerified(data)) throw Object.assign(new Error('not verified'), { name: 'NotAllowedError' });
          return true;
        });
      });
    }
    /** Tell the browser that this key is no longer used, so it can tidy its password store (Chrome 132+, Safari 26+; elsewhere nothing
     *  happens). Never throws, never waits: it must not hold up a sign-out. */
    function signalGone(credentialId) {
      try {
        if (typeof PublicKeyCredential === 'undefined' || typeof PublicKeyCredential.signalUnknownCredential !== 'function' || typeof location === 'undefined') return;
        var id = rpId(location.hostname); if (!id || !credentialId || credentialId === APP_ID) return;   // the app has no key to tidy
        var r = PublicKeyCredential.signalUnknownCredential({ rpId: id, credentialId: credentialId });
        if (r && typeof r.then === 'function') r.then(null, function () {});
      } catch (e) {}
    }
    return { supported: supported, viaApp: viaApp, available: available, ready: ready, env: env, create: create, verify: verify, signalGone: signalGone };
  })();

  return { AWAY: AWAY, DEFAULT_AWAY: DEFAULT_AWAY, CLEARED_BY: CLEARED_BY, awayMs: awayMs, read: read, write: write, forget: forget, turnOn: turnOn,
    setAway: setAway, markUnlocked: markUnlocked, say: say, asked: asked, availability: availability, offerOnHome: offerOnHome, shouldLock: shouldLock,
    idleMs: idleMs, idleLeft: idleLeft, shouldLockIdle: shouldLockIdle, LOCK_NAME: LOCK_NAME, failure: failure, b64url: b64url, fromB64url: fromB64url, userVerified: userVerified, isWebView: isWebView, APP_ID: APP_ID, appCanLock: appCanLock, appFailure: appFailure, rpId: rpId, device: device };
})();
if (typeof module !== 'undefined') module.exports = BioLock;
