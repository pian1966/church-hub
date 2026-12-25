/*
 * Church & Trellis – phone notifications: this phone or computer's own part (step push-device). What it can do, switching it on and off,
 * keeping it fresh, the number on the app's icon, and making the church's key. No screens (step 7) and no rules of its own: who may have what is
 * js/push.js and js/store.js (Store.push…; docs/architecture/handover/push-device-opus.md). The notification itself is shown by sw.js, which works
 * while the app is closed and so can't ask the app anything. For it this file keeps one small record on the device (IndexedDB, DB below):
 *   { c: the church's project id, name: the church's name, l: the language, w: { m, r, x } the three sentences in it, n: the number on the icon,
 *     k: the public half of the church's key, month: when the device was last confirmed }
 * – no person, no message and no device address. It is there only while notifications are on here, and goes with them (Store.onPushForget:
 * switched off, signed out, a wipe, a shared computer). docs/POPIA.md "Phone notifications (push)". Tested: tests/app/push.js.
 */
var PushDevice = (function () {
  'use strict';
  // The words for sw.js, not for a screen: so not I18n.t, which notes what a page shows (Translations)
  var T = function (en) { return I18n.word(I18n.get(), en) || en; }, DB = 'church-hub-push', CHURCH = (window.CHURCH_HUB_FIREBASE || {}).projectId || '';
  var unreadFn = null, last = '', timer = null, freshFor = '', gen = 0, busy = Promise.resolve();

  /* ---------- what this device can do ---------- */
  function iPhone() { var u = navigator.userAgent || ''; return /iPhone|iPad|iPod/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1); }
  function homeScreen() {
    try { return navigator.standalone === true || !!(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches); } catch (e) { return false; }
  }
  function supported() { return /^https?:$/.test(location.protocol) && 'serviceWorker' in navigator && !!window.PushManager && !!window.Notification; }
  function kind() { return iPhone() ? 'ios' : /Android/i.test(navigator.userAgent || '') ? 'android' : 'desk'; }
  /**
   * Why notifications can't be switched on here, or '' when they can. Store.pushWhy's words (demo, signedOut, viewAs, shared, off), then: oldApp (the
   * older Android app: the new one is needed), iphone (add Church & Trellis to the Home Screen first), browser (it has no notifications),
   * blocked (the person said no to the phone's own question: only the phone's or browser's settings can change that).
   */
  function why() {
    var w = Store.pushWhy(); if (w) return w;
    if (window.ChurchHubApp) return 'oldApp';
    if (iPhone() && !homeScreen()) return 'iphone';
    if (!supported()) return 'browser';
    return Notification.permission === 'denied' ? 'blocked' : '';
  }
  /** Are notifications on, on this device, for whoever is signed in? */
  function isOn() { return !Store.pushWhy() && !!Store.pushHere() && supported() && Notification.permission === 'granted'; }

  /* ---------- the record sw.js reads ---------- */
  /** fn(the record or null) gives the record to keep instead, null to delete it, or undefined to leave it. Resolves what is there then; never an error. */
  function kept(fn) {
    return new Promise(function (done) {
      var q; try { q = indexedDB.open(DB, 1); } catch (e) { return done(null); }   // a private window
      q.onupgradeneeded = function () { q.result.createObjectStore('kv'); };
      q.onerror = q.onblocked = function () { done(null); };
      q.onsuccess = function () {
        var db = q.result, out = null, tx, box;
        try { tx = db.transaction('kv', 'readwrite'); box = tx.objectStore('kv'); } catch (e) { db.close(); return done(null); }
        tx.oncomplete = function () { db.close(); done(out); };
        tx.onerror = tx.onabort = function () { db.close(); done(null); };
        var g = box.get('push');
        g.onsuccess = function () {
          var was = g.result || null, next = fn ? fn(was) : undefined;
          out = next === undefined ? was : next;
          if (next === null) box.delete('push'); else if (next !== undefined) box.put(next, 'push');
        };
      };
    });
  }
  /** What a notification may say, in the language chosen here. x: everything else, and always pastoral care. */
  function words() { return { m: T('A message is waiting for you.'), r: T('A reminder about serving is waiting for you.'), x: T('Something is waiting for you.') }; }
  function month() { return Push.monthOf(Date.now()); }

  /* ---------- the browser's own subscription ---------- */
  function worker() { return navigator.serviceWorker.getRegistration().then(function (reg) { return reg ? navigator.serviceWorker.ready : null; }); }
  function b64(buf) { return btoa(String.fromCharCode.apply(null, new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function bytes(s) { return Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), function (c) { return c.charCodeAt(0); }); }
  /** The church's key as the browser writes it, so that the two can be compared. */
  function churchKey() { return b64(bytes(Store.pushSettings().key)); }
  function keyOf(sub, st) { var k = sub.options && sub.options.applicationServerKey; return k ? b64(k) : (st && st.k) || ''; }
  /** One at a time: switching on, keeping fresh and stopping each ask the browser more than one thing. */
  function inTurn(fn) { busy = busy.then(fn, fn); return busy; }
  /**
   * This device subscribed with the church's key (again, if it was with another one), saved for the person, and written down for sw.js.
   * Rejects when that didn't work; the address is then tried again at a later opening, or the browser's subscription is ended if it was saved for nobody.
   */
  function register(reg, sub, st) {
    var key = churchKey(), mine = gen, had = sub && keyOf(sub, st) === key ? sub : null;
    var ready = had ? Promise.resolve(had) : (sub ? sub.unsubscribe() : Promise.resolve()).then(function () { return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) }); });
    return ready.then(function (s) {
      var j = s.toJSON(), k = j.keys || {}, d = { address: s.endpoint, p256dh: k.p256dh, auth: k.auth, kind: kind() };
      if (mine !== gen) throw new Error('stopped');
      if (!Push.make(d, Date.now())) throw new Error('service');   // a browser whose notifications don't come from a service we know
      var note = function (m) { return kept(function (was) { return mine === gen ? Object.assign({ n: 0 }, was && was.c === CHURCH ? was : {}, { c: CHURCH, k: key, month: m }, says()) : undefined; }); };
      // The month is written only when it is saved: until then the next opening tries again
      return note('').then(function () { return Store.pushSave(d); }).then(function () { return note(month()); }).then(function () { if (mine !== gen) throw new Error('stopped'); last = ''; sync(); });
    }).catch(function (e) {
      if (Store.pushHere()) throw e;
      return stop().then(function () { throw e; });   // saved for nobody (or signed out meanwhile): the browser's subscription ends too
    });
  }
  function says() { return { name: (Store.settings() || {}).churchName || '', l: I18n.get(), w: words() }; }

  /**
   * Switch on, from a tap: the phone's own question is asked at once, and only then (a browser may refuse, or remember it as a nuisance, when nobody
   * tapped). Resolves 'on', or why not: a word of why(), 'tap' (not called from a tap), 'offline', 'dismissed' (the question was closed
   * without an answer: may be asked again), 'failed' (try again later). Never rejects.
   */
  function on() {
    var w = why(); if (w) return Promise.resolve(w);
    if (navigator.userActivation && !navigator.userActivation.isActive) return Promise.resolve('tap');
    if (Store.offline()) return Promise.resolve('offline');
    var asked; try { asked = Promise.resolve(Notification.requestPermission()); } catch (e) { return Promise.resolve('browser'); }
    return asked.then(function (p) {
      if (p !== 'granted') return p === 'denied' ? 'blocked' : 'dismissed';
      return inTurn(function () {
        return worker().then(function (reg) {
          if (!reg || !reg.pushManager) return 'browser';
          return Promise.all([reg.pushManager.getSubscription(), kept()]).then(function (r) { return register(reg, r[0], r[1]); }).then(function () { return 'on'; });
        });
      });
    }).catch(function (e) { if (e && e.message === 'service') return 'browser'; console.warn('notifications', e && e.name); return 'failed'; });   // never the address
  }
  /** Switch off on this device (the Store takes it off the record, and calls stop). Resolves true when it was on. */
  function off() { return Store.pushRemove(); }

  /**
   * Once a day at most, when the app is opened by someone with notifications on: the device is renewed when a month has begun, when the browser changed
   * its address, and when the church has a new key; it is taken off when the phone's settings no longer allow notifications. Otherwise nothing
   * is asked of the database. A subscription nobody here has any more is ended.
   */
  function fresh() {
    if (Store.pushWhy() || !supported() || Store.offline() || (Store.quotaView && Store.quotaView())) return Promise.resolve();
    var who = Hub.user().id + '|' + new Date().toDateString(); if (freshFor === who) return Promise.resolve();
    freshFor = who;
    return inTurn(function () {
      if (Store.pushWhy()) return null;
      var at = Store.pushHere();
      if (at && Notification.permission !== 'granted') return Store.pushRemove();
      return worker().then(function (reg) {
        if (!reg || !reg.pushManager) return null;
        return Promise.all([reg.pushManager.getSubscription(), kept()]).then(function (r) {
          var sub = r[0], st = r[1], other = !!st && st.c !== CHURCH;
          if (!at) return (sub || st) && !other ? stop() : null;
          if (other) return Store.pushRemove();   // this device gets another church's now: one church at a time
          if (sub && sub.endpoint === at && st && st.month === month() && keyOf(sub, st) === churchKey()) return null;
          return register(reg, sub, st);
        });
      });
    }).catch(function (e) { freshFor = ''; console.warn('notifications', e && e.name); });
  }

  /** This device stops at once, also offline: the number, what waits on the screen, sw.js's record and the browser's own subscription.
   *  Not when the record is another church's: then those are its. */
  function stop() {
    gen++; last = ''; freshFor = ''; clearTimeout(timer);
    var others = false;
    return kept(function (st) { others = !!st && st.c !== CHURCH; return others ? undefined : null; }).then(function () {
      if (others) return null;
      number(0);
      if (!supported()) return null;
      return worker().then(function (reg) {
        if (!reg) return null;
        clearShown(reg);
        return reg.pushManager ? reg.pushManager.getSubscription().then(function (s) { return s ? s.unsubscribe() : null; }) : null;
      });
    }).catch(function (e) { console.warn('notifications', e && e.name); });
  }

  /* ---------- the number on the icon, and what waits on the screen ---------- */
  function number(n) {
    try {
      var p = n > 0 ? navigator.setAppBadge && navigator.setAppBadge(n) : navigator.clearAppBadge && navigator.clearAppBadge();
      if (p && p.catch) p.catch(function () { /* not an installed app: no icon to write on */ });
    } catch (e) { /* this browser has no numbers */ }
  }
  function clearShown(reg) {
    if (!reg.getNotifications) return;
    reg.getNotifications().then(function (list) { list.forEach(function (n) { if (/^ct-/.test(n.tag)) n.close(); }); }).catch(function () {});
  }
  /** The icon gets the number of unread Messages (stored and worked-out ones, as the menu shows it), and sw.js the church's name and the sentences
   *  as they are now. Only while notifications are on here; asked for after every redraw and change, done once, and only what is different. */
  function sync() {
    if (!Store.pushHere()) return;
    clearTimeout(timer); timer = setTimeout(function () {
      if (Store.pushWhy() === 'off') { if (last !== 'off') { last = 'off'; number(0); } return; }   // the church switched them off
      if (!isOn() || !unreadFn) return;
      var n = 0; try { n = unreadFn() || 0; } catch (e) { return; }
      var now = Object.assign({ n: n }, says()), sig = JSON.stringify(now), mine = gen; if (sig === last) return;
      last = sig;
      kept(function (st) { return st && st.c === CHURCH && mine === gen ? Object.assign({}, st, now) : undefined; }).then(function (st) { if (st && st.c === CHURCH && mine === gen) number(n); });
    }, 250);
  }
  /** The app is opened, or in front again: the true number, and nothing left waiting on the screen. */
  function shown() {
    if (!Hub.user() || document.hidden || !isOn()) return;
    last = ''; sync();
    worker().then(function (reg) { if (reg) clearShown(reg); }).catch(function () {});
  }
  /** Someone is signed in and their information is here (js/app.js). */
  function opened() { shown(); setTimeout(function () { if (Hub.user()) fresh(); }, 3000); }

  /* ---------- the church's key (an Administrator; Settings, step 7) ---------- */
  /**
   * A new pair: { key: the public half, for Store.setPush({ key }), secret: the private half, 43 letters, for the church's GitHub secret PUSH_KEY }. The
   * private half is given to the caller this once: it is not kept, saved, logged or sent anywhere, and can't be made again from the public half.
   */
  function makeKeys() {
    if (!Store.isLive() || Store.preview() || !Store.isAdmin()) return Promise.reject(new Error('Only an Administrator can change this.'));
    if (!window.crypto || !crypto.subtle) return Promise.reject(new Error('This browser can’t make a key.'));
    return crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign']).then(function (p) {
      return Promise.all([crypto.subtle.exportKey('raw', p.publicKey), crypto.subtle.exportKey('jwk', p.privateKey)]);
    }).then(function (r) { return { key: b64(r[0]), secret: r[1].d }; });
  }

  Store.onPushForget(stop);
  Store.onChange(sync);
  if (Store.isLive()) Store.onRemoteChange(sync);   // also while someone is typing, when the page isn't drawn again
  document.addEventListener('visibilitychange', function () { if (!document.hidden && Hub.user()) { shown(); fresh(); } });
  if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', function (ev) {
    var d = ev.data || {};
    if (d.open === 'messages') location.hash = '#/messages';        // a notification was tapped
    if (d.nudged) { last = ''; sync(); }                             // one came while this page was open behind others: the true number again
  });

  return { why: why, isOn: isOn, on: on, off: off, makeKeys: makeKeys, opened: opened, sync: sync, unread: function (fn) { unreadFn = fn; } };
})();
