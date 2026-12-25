/*
 * Church & Trellis – works without the internet (view only).
 *
 * This "service worker" keeps a copy of Church & Trellis's own files (pages, scripts, styles, icons, the Firebase library and
 * the font) on the phone or computer, so Church & Trellis still opens when there is no connection. The church's information
 * itself is kept by Firebase's offline copy (js/store.js), which is wiped when someone signs out.
 *
 * Online, every file is fetched fresh first (so a new version shows at once) and the copy is updated; only when that
 * fails, or takes too long on a weak signal, is the copy used. Nothing else is touched: the database, sign-in and
 * GitHub go straight to the internet as before.
 *
 * The page sends the list of files it has loaded (js/app.js, keepFiles) so they are kept even after the very first visit.
 *
 * It also shows phone notifications while the app is closed (at the end of this file; js/push-device.js is the app's side).
 */
'use strict';
var CACHE = 'church-hub-files';
var SLOW_MS = 7000;   // a weak signal: after this long, use the copy (if there is one) and let the download finish in the background
var OUTSIDE = [/^https:\/\/www\.gstatic\.com\/firebasejs\//, /^https:\/\/fonts\.googleapis\.com\//, /^https:\/\/fonts\.gstatic\.com\//,
  /^https:\/\/tile\.openstreetmap\.org\//];   // the pastoral care map's tiles (kept for offline, the newest 400)

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return Promise.all(['./', 'manifest.webmanifest'].map(function (u) { return keep(c, new URL(u, self.registration.scope).href); }));
  }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

/** One copy per file: Church & Trellis's own files without their ?v=…, the start page as index.html. */
function key(url) {
  var u = new URL(url);
  if (u.origin !== self.location.origin) return u.href;
  var p = u.pathname; if (/\/$/.test(p)) p += 'index.html';
  return u.origin + p;
}
function ours(url) { return new URL(url).origin === self.location.origin; }
function wanted(url) { return ours(url) || OUTSIDE.some(function (r) { return r.test(url); }); }
/** One of our own script or style files asked for without a fingerprint (?v=): a copy that tools/publish-site.js didn't make (a
 *  developer's computer, or a site still published from a branch) or a page outside the app. The browser must then ask the
 *  server each time, so that an old file isn't mixed with a new page. Until this worker is in charge (a first visit), an old
 *  file can still linger for up to 10 minutes. (Not when the file itself is opened as a page.) */
function unstamped(req) { var u = new URL(req.url); return req.mode !== 'navigate' && ours(req.url) && /\.(js|css)$/.test(u.pathname) && !u.searchParams.has('v'); }
/** Keep a downloaded file. Our own files are read to the end first and only then swapped in: putting a file that is still
 *  downloading takes the old copy away at once, and if the connection drops halfway the file would be lost for offline use. */
function trimTiles(c) {
  return c.keys().then(function (ks) {
    var t = ks.filter(function (q) { return /^https:\/\/tile\.openstreetmap\.org\//.test(q.url); });
    return Promise.all(t.slice(0, Math.max(0, t.length - 400)).map(function (q) { return c.delete(q); }));
  }).catch(function () {});
}
function store(c, k, r) {
  if (r.type === 'opaque') return c.put(k, r).then(function () { return /^https:\/\/tile\.openstreetmap\.org\//.test(k) ? trimTiles(c) : null; }).catch(function () {});
  if (!r.ok || r.redirected) return Promise.resolve();
  return r.blob().then(function (b) {
    return c.put(k, new Response(b, { status: r.status, statusText: r.statusText, headers: r.headers }));
  }).catch(function () {});
}
/** Fetch a file and keep it (outside files as the browser fetched them). Each file once at a time: the page may ask twice
 *  in quick succession, and two copies of the same file being swapped in at once can leave a gap. */
var keeping = {};
function keep(c, url) {
  var k = key(url); if (keeping[k]) return keeping[k];
  var req = ours(url) ? new Request(url, { cache: 'no-cache' }) : new Request(url, { mode: 'no-cors' });
  return (keeping[k] = fetch(req).then(function (r) { return store(c, k, r); }).catch(function () {})
    .then(function () { delete keeping[k]; }));
}

self.addEventListener('message', function (e) {
  var urls = (e.data && e.data.keep) || [];
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return Promise.all(urls.filter(wanted).map(function (u) {
      // Only what isn't kept yet (the first visit): after that, every visit refreshes what it uses
      return c.match(key(u)).then(function (have) { return have ? null : keep(c, u); });
    }));
  }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET' || req.cache === 'no-store' || !wanted(req.url)) return;   // e.g. "Check for updates": always the internet
  var k = key(req.url);
  e.respondWith(caches.open(CACHE).then(function (c) {
    return c.match(k).then(function (have) {
      // Outside files (the Firebase library, the font) don't change at the same address: the kept copy is used straight away
      if (have && !ours(req.url)) return have;
      var net = (unstamped(req) ? fetch(req, { cache: 'no-cache' }) : fetch(req)).then(function (r) { if (!keeping[k]) e.waitUntil(store(c, k, r.clone())); return r; });
      // No copy found: while the download is on its way (offline it may fail, or simply hang), keep looking in the copy –
      // one being swapped in is briefly missing – and use whichever comes first
      if (!have) return new Promise(function (resolve, reject) {
        var done = false, failed = null, left = 50;
        var use = function (r) { if (!done && r) { done = true; resolve(r); } };
        net.then(use, function (err) { failed = err; });
        (function look() {
          setTimeout(function () {
            if (done) return;
            c.match(k).then(function (r) {
              if (r) return use(r);
              if (--left > 0 && !(failed && left < 42)) return look();   // after a failed download, look for about 3 more seconds
              if (!done) { done = true; reject(failed || new Error('offline')); }
            });
          }, 400);
        })();
      });
      var slow = new Promise(function (res) { setTimeout(function () { res(have); }, SLOW_MS); });
      e.waitUntil(net.catch(function () {}));
      return Promise.race([net.catch(function () { return have; }), slow]);
    });
  }));
});

/* ---------- phone notifications (step push-device; js/push-device.js; docs/POPIA.md "Phone notifications (push)") ----------
 * The signal holds one letter for the kind and nothing else: m, a message; r, a reminder about serving; anything else, also pastoral care's,
 * gets the plain sentence. The sentences in the person's language, the church's name and the number on the icon come from the small record that
 * js/push-device.js keeps on this device (its shape is described there). Something is shown for every signal, whatever goes wrong: an iPhone takes the
 * permission away from an app that stays silent. */
var PUSH_DB = 'church-hub-push', PLAIN = 'Something is waiting for you.';

/** The app's record, with one more on the icon when add is true; null when there is none (or this takes too long: a sentence is always shown). */
function pushKept(add) {
  var read = new Promise(function (done) {
    var q = indexedDB.open(PUSH_DB, 1);
    q.onupgradeneeded = function () { q.result.createObjectStore('kv'); };
    q.onerror = q.onblocked = function () { done(null); };
    q.onsuccess = function () {
      var db = q.result, tx = db.transaction('kv', 'readwrite'), box = tx.objectStore('kv'), g = box.get('push'), st = null;
      g.onsuccess = function () { st = g.result || null; if (st && add) { st.n = (st.n || 0) + 1; box.put(st, 'push'); } };
      tx.oncomplete = function () { db.close(); done(st); };
      tx.onerror = tx.onabort = function () { db.close(); done(null); };
    };
  }).catch(function () { return null; });
  return Promise.race([read, new Promise(function (done) { setTimeout(function () { done(null); }, 3000); })]);
}
/** The open windows that are the app itself: not the demo, a brochure, the manual or another page beside it. */
function appWindows() {
  var home = new URL(self.registration.scope).pathname;
  return self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    return list.filter(function (c) { var u = new URL(c.url); return (u.pathname === home || u.pathname === home + 'index.html') && !/[?&]demo(=|&|$)/.test(u.search); });
  }).catch(function () { return []; });
}

self.addEventListener('push', function (e) {
  var kind = 'x'; try { kind = e.data ? e.data.text() : 'x'; } catch (x) { /* the plain sentence */ }
  if (kind !== 'm' && kind !== 'r') kind = 'x';
  e.waitUntil(appWindows().then(function (list) {
    // In front of the person: the app sets the number itself. Open behind others: it is told below, and puts the true number back
    var inFront = list.some(function (c) { return c.visibilityState === 'visible'; });
    return pushKept(!inFront).then(function (st) {
      var icon = function (f) { return new URL('assets/icons/' + f, self.registration.scope).href; };
      var count = function () {
        if (st && !inFront && self.navigator.setAppBadge) self.navigator.setAppBadge(st.n).catch(function () {});
        list.forEach(function (c) { if (c.visibilityState !== 'visible') c.postMessage({ nudged: true }); });
      };
      // One of each kind on the screen: a second takes the first one's place, and sounds again
      return self.registration.showNotification((st && st.name) || 'Church & Trellis', { body: (st && st.w && st.w[kind]) || PLAIN, lang: (st && st.l) || 'en', dir: 'auto',
        tag: 'ct-' + kind, renotify: true, icon: icon('icon-192.png'), badge: icon('badge-96.png') }).then(count);
    });
  }));
});

/** A tap: the app at Messages – the window that is open, or a new one. */
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  e.waitUntil(appWindows().then(function (list) {
    var open = function () { return self.clients.openWindow(new URL('./#/messages', self.registration.scope).href); };
    var c = list.filter(function (x) { return x.visibilityState === 'visible'; })[0] || list[0]; if (!c) return open();
    c.postMessage({ open: 'messages' });
    return c.focus().catch(open);
  }));
});
