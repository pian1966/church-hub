/*
 * Church & Trellis – talking to Church & Trellis's OFFICE for the prayer circle (docs/architecture/handover/prayer-cards-office-design.md).
 * The office is Church & Trellis's own small Firebase project (docs/OFFICE-SETUP.md); its rules are office/firestore.rules.
 *
 * This is a SECOND Firebase app, named 'office', made from window.CHURCH_TRELLIS_OFFICE (js/office-config.js). Everything here goes
 * through firebase.app('office') – its own sign-in, its own database – and never through the church's own Firebase app, so it can
 * never read or change the church's records, and the church's own sign-in is untouched. It is only made once the church's app
 * exists (js/store.js makes that at start), so firebase.apps never looks empty to the church's start-up. It keeps nothing on the
 * device apart from Google's own sign-in to the office (only for this browser tab on a shared or public computer).
 * Only js/store.js calls this (cardSend, cardOut, cardStatus, circleFetch, officeOut, thanksSend, thanksBack, thanksStatus, officeRegister, officeStatus, officeReport); screens
 * go through the Store, which never makes the office's app while Coffee.CIRCLE_LIVE and OfficeReport.LIVE are both false – not at sign-out either.
 *
 *   ready()              → is the office set up, and the church's Firebase app already running? (false in the demo)
 *   me()                 → Promise: the Google address signed in to the office on this device, exactly as Google gives it (the office's rules compare it so), or ''
 *   canSignIn()          → false inside the Android app (Google's window can't open in it yet – send from a browser)
 *   signIn(shared)       → Promise: Google's window (once per device) → the address, or '' if they closed it
 *   signOut()            → Promise: this device is signed out of the office – also when the office's app has not been made since the page
 *                          loaded (Google keeps a sign-in on the device). It reads and writes nothing in the office
 *   register(o)          → Promise: churches/{projectId} – made when missing, exactly as the office's existing rule allows:
 *                          { made: true|false }; rejects { code: 'office/taken' } when another account registered the church, and
 *                          { code: 'office/owner' } when the address is Church & Trellis's own, which never stands for a church
 *   entry(pid)           → Promise: churches/{projectId} ({ name, country, ownerEmail, contactEmail, verified… }) or null when nobody registered it. One read;
 *                          rejects { code: 'office/taken' } when another account did
 *   sendReport(pid, d)   → Promise: reports/{projectId} = d (OfficeReport.build) + { sentAt: the server's time } – always the whole record. The office refuses
 *                          it until the owner has confirmed the church (entry.verified === true)
 *   sendCard(pid, d)     → Promise: cards/{projectId} = d + { wait: true, sentAt: the server's time }
 *   setOut(pid, on)      → Promise: take the card out of the circle (or put it back); it waits to be checked again
 *   cardKey(pid)         → Promise { key, out }: the fetch key the office holds for this church, and whether its card is out of the circle;
 *                          { key: '', out: false } when the office has no card of ours. Rejects when it can't tell
 *   cardStatus(pid)      → Promise: cardChecks/{projectId} ({ v, state: 'ok'|'back', why, at }) or null
 *   sendThanks(pid, d)   → Promise: thanks/{pid}_{v}_{i} = d (Coffee.thanksDoc) + { pid, wait: true, sentAt: the server's time } – always the whole record,
 *                          so that an answer sent again, changed, waits to be checked again
 *   thanksStatus(pid, v, i) → Promise: that record ({ …, wait, ok, why, went, n }, sentAt as a time in words) or null when it is not there. A refusal
 *                          counts as not there: first make sure that the registered account is signed in (cardKey answers)
 *   thanksBack(pid, v, i) → Promise: it is deleted (also when it was already gone)
 *   fetchTurn(key)       → Promise: turns/{key} ({ weeks, need, count, madeAt, sig, [thanks, tsig] }) or null – needs no sign-in: the key is the permission
 *   newKey(n)            → n random characters (A–Z, a–z, 0–9, _ and -)
 *   smallPhoto(dataUrl)  → Promise: a copy at most 480 pixels on its longest side and 60,000 characters, or '' if it can't be made that small
 */
var OfficeLink = (function () {
  'use strict';
  var NAME = 'office', app = null, authKnown = null;
  var cfg = (typeof window !== 'undefined' && window.CHURCH_TRELLIS_OFFICE) || {};
  var KEY_RE = /^[A-Za-z0-9_-]{32}$/, PID_RE = /^[a-z][a-z0-9-]{4,29}$/;
  function fb() { return typeof window !== 'undefined' ? window.firebase : null; }
  function fail(code, message) { var e = new Error(message || code); e.code = code; return e; }

  function ready() {
    var f = fb();
    if (!cfg.projectId || !cfg.apiKey || !f || !f.initializeApp || !f.apps) return false;
    // The church's own app first, always: Store starts it, and starts it only while firebase.apps is empty
    return f.apps.some(function (a) { return a && a.name === '[DEFAULT]'; });
  }
  function get() {
    if (app) return app;
    if (!ready()) throw fail('office/not-ready', 'The office isn’t available here.');
    var f = fb();
    try { app = f.app(NAME); } catch (e) { app = f.initializeApp({ apiKey: cfg.apiKey, authDomain: cfg.authDomain, projectId: cfg.projectId, appId: cfg.appId }, NAME); }
    return app;
  }
  function db() { return get().firestore(); }
  function auth() { return get().auth(); }
  function stamp() { return fb().firestore.FieldValue.serverTimestamp(); }

  function emailOf(u) {
    if (!u || !u.email || u.emailVerified === false) return '';
    var google = !u.providerData || !u.providerData.length || u.providerData.some(function (p) { return p && p.providerId === 'google.com'; });
    return google ? String(u.email) : '';
  }
  /** The address signed in to the office here. Google keeps the office's sign-in apart from the church's (it is another app). */
  function me() {
    try { auth(); } catch (e) { return Promise.resolve(''); }
    if (!authKnown) authKnown = new Promise(function (done) {
      var off = auth().onAuthStateChanged(function () { if (typeof off === 'function') off(); done(); });
    });
    return authKnown.then(function () { return emailOf(auth().currentUser); });
  }
  function canSignIn() { return !(typeof window !== 'undefined' && window.ChurchHubApp); }
  function signIn(shared) {
    if (!canSignIn()) return Promise.reject(fail('office/in-app', 'Send it from a browser.'));
    var a = auth(), A = fb().auth;
    var keep = shared && a.setPersistence && A.Auth && A.Auth.Persistence ? a.setPersistence(A.Auth.Persistence.SESSION) : Promise.resolve();
    return keep.then(function () {
      var p = new A.GoogleAuthProvider();
      if (p.setCustomParameters) p.setCustomParameters({ prompt: 'select_account' });
      return a.signInWithPopup(p);
    }).then(function () { authKnown = Promise.resolve(); return emailOf(a.currentUser); }, function (e) {
      if (e && (e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request')) return '';
      throw e;
    });
  }
  function signOut() {
    authKnown = null;
    if (!ready()) return Promise.resolve();
    try { return auth().signOut().catch(function () {}); } catch (e) { return Promise.resolve(); }
  }

  function newKey(n) {
    var abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-', out = '', bytes = new Uint8Array(n || 32);
    (window.crypto || window.msCrypto).getRandomValues(bytes);
    for (var i = 0; i < bytes.length; i++) out += abc[bytes[i] & 63];
    return out;
  }
  /** At most max long, never cut through the middle of a character that takes two places (an emoji): the office counts it as two, as here. */
  function cut(v, max) { return String(v || '').trim().slice(0, max).replace(/[\uD800-\uDBFF]$/, '').trim(); }
  function refused(e) { return !!e && e.code === 'permission-denied'; }
  /** The church's own entry. The rule only lets an account read its own church's entry (or "not there yet"). */
  function entry(pid) {
    if (!PID_RE.test(pid || '')) return Promise.reject(fail('office/bad-id'));
    return db().doc('churches/' + pid).get().then(function (s) { return s.exists ? s.data() : null; }, function (e) { throw refused(e) ? fail('office/taken') : e; });
  }
  /** Is this address one of Church & Trellis's own? Asked only after a refusal: an account may look itself up there, and nobody else. */
  function isOwners(email) { return db().doc('owners/' + email).get().then(function (s) { return s.exists; }, function () { return false; }); }
  /** o: { projectId, name, country, contactEmail }. Only what the office's churches rule allows – shown to the person first. */
  function register(o) {
    o = o || {};
    if (!PID_RE.test(o.projectId || '')) return Promise.reject(fail('office/bad-id'));
    return me().then(function (email) {
      if (!email) throw fail('office/sign-in');
      return entry(o.projectId).then(function (was) {
        if (was && was.ownerEmail !== email) throw fail('office/taken');   // the owner's address may read every church's entry
        if (was) return { made: false };
        return db().doc('churches/' + o.projectId).set({ name: cut(o.name, 120), country: cut(o.country, 60), ownerEmail: email,
          contactEmail: String(o.contactEmail || email).trim().slice(0, 254), createdAt: stamp(), reg: newKey(20) }).then(function () { return { made: true }; }, function (e) {
          if (!refused(e)) throw e;
          return isOwners(email).then(function (yes) { throw yes ? fail('office/owner') : e; });
        });
      });
    });
  }
  function sendReport(pid, d) { return db().doc('reports/' + pid).set(Object.assign({}, d, { sentAt: stamp() })); }
  function sendCard(pid, d) {
    return db().doc('cards/' + pid).set({ card: d.card, photo: d.photo || '', v: d.v, key: d.key, out: !!d.out, wait: true, sentAt: stamp() });
  }
  function setOut(pid, on) { return db().doc('cards/' + pid).update({ out: !!on, wait: true, sentAt: stamp() }); }
  function cardKey(pid) { return db().doc('cards/' + pid).get().then(function (s) { var d = (s.exists && s.data()) || {}; return { key: KEY_RE.test(d.key || '') ? d.key : '', out: d.out === true }; }); }
  function cardStatus(pid) { return db().doc('cardChecks/' + pid).get().then(function (s) { return s.exists ? s.data() : null; }); }
  function thanksRef(pid, v, i) { return db().doc('thanks/' + pid + '_' + v + '_' + i); }
  function sendThanks(pid, d) {
    return thanksRef(pid, d.v, d.i).set({ pid: pid, v: d.v, i: d.i, state: d.state, point: d.point, thanks: d.thanks || '', on: d.on, wait: true, sentAt: stamp() });
  }
  function thanksStatus(pid, v, i) {
    return thanksRef(pid, v, i).get().then(function (s) {
      if (!s.exists) return null;
      var d = s.data(), at = d.sentAt; d.sentAt = at && at.toDate ? at.toDate().toISOString() : String(at || '');
      return d;
    }, function (e) { if (e && e.code === 'permission-denied') return null; throw e; });
  }
  function thanksBack(pid, v, i) { return thanksRef(pid, v, i).delete(); }
  function fetchTurn(key) {
    if (!KEY_RE.test(key || '')) return Promise.reject(fail('office/bad-key'));
    return db().doc('turns/' + key).get().then(function (s) { return s.exists ? s.data() : null; });
  }

  /** The photo made smaller for the office (decision D11). The church's own copy is not changed. */
  function smallPhoto(dataUrl) {
    var max = Coffee.PHOTO_MAX, asIs = Coffee.officePhoto(dataUrl);   // when it can't be drawn again: as it is, if the office would show it
    if (!dataUrl || String(dataUrl).indexOf('data:image/') !== 0) return Promise.resolve('');
    return new Promise(function (done) {
      var img = new Image();
      img.onerror = function () { done(''); };
      img.onload = function () {
        try {
          var size = Coffee.photoSize(img.naturalWidth || img.width, img.naturalHeight || img.height);
          if (!size.w) return done(asIs);
          for (var scale = 1; scale >= 0.5; scale -= 0.25) {
            var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(size.w * scale)); c.height = Math.max(1, Math.round(size.h * scale));
            var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
            for (var q = 0.82; q >= 0.45; q -= 0.12) { var out = c.toDataURL('image/jpeg', q); if (out.length <= max && out.indexOf('data:image/jpeg') === 0) return done(out); }
          }
          done(asIs);
        } catch (e) { done(asIs); }
      };
      img.src = dataUrl;
    });
  }

  return { ready: ready, me: me, canSignIn: canSignIn, signIn: signIn, signOut: signOut, register: register, entry: entry, sendReport: sendReport, sendCard: sendCard, setOut: setOut,
    cardKey: cardKey, cardStatus: cardStatus, sendThanks: sendThanks, thanksStatus: thanksStatus, thanksBack: thanksBack, fetchTurn: fetchTurn, newKey: newKey, smallPhoto: smallPhoto };
})();
