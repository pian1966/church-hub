/* Church & Trellis – which church? (docs/architecture/TARGET.md section 2; task 010)
 *
 * One website can serve any church. Each church keeps its own Firebase project; this file decides, before js/store.js
 * loads, which church's project this page talks to. A church's own link carries its project id: …/?c=<projectId>.
 * The device remembers the choice, so the link is only needed once.
 *
 * Order (the first that gives a church wins):
 *   1. ?demo                          → the demo, as today (js/store.js already handles it).
 *   2. ?c=<projectId>                 → that church's saved connection, which also becomes this device's church.
 *                                       Not saved yet → "pending": a later step (task 011) fetches the church's public card.
 *                                       Until then the page falls through to the built-in connection.
 *   3. this device's church           → its saved connection.
 *   4. the built-in connection        → js/firebase-config.js (Christ Church Howick), so today's address and the
 *                                       installed Android app keep working unchanged.
 *   5. none                           → not live (later: the landing screen, task 014).
 *
 * The connection values are not passwords (see js/firebase-config.js). This is the only file that reads or writes the
 * church_hub_church:, church_hub_current, church_hub_keys_owner, church_hub_old_seen and church_hub_leave keys, and it names what
 * js/store.js keeps per church (key). Pure functions take the address's search part and a storage object, so tests/church.test.js runs them in Node.
 */
(function (root) {
  'use strict';
  var PREFIX = 'church_hub_church:', CURRENT = 'church_hub_current';
  var ID = /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/;   // a Firebase project id; anything else is ignored

  function validId(id) { return typeof id === 'string' && ID.test(id); }
  function usable(cfg) { return !!(cfg && typeof cfg === 'object' && cfg.apiKey && cfg.projectId); }

  function get(storage, key) { try { return storage ? storage.getItem(key) : null; } catch (e) { return null; } }
  function set(storage, key, value) { try { if (storage) storage.setItem(key, value); } catch (e) { /* private window */ } }
  function del(storage, key) { try { if (storage) storage.removeItem(key); } catch (e) { /* private window */ } }

  /** The value of one name in an address's search part ("?c=abc&x=1"), or null. */
  function param(search, name) {
    var parts = String(search || '').replace(/^\?/, '').split('&');
    for (var i = 0; i < parts.length; i++) {
      var kv = parts[i].split('='), k = kv[0];
      try { k = decodeURIComponent(k); } catch (e) { /* keep as it is */ }
      if (k !== name) continue;
      var v = kv.slice(1).join('=');
      try { v = decodeURIComponent(v.replace(/\+/g, ' ')); } catch (e) { /* keep as it is */ }
      return v;
    }
    return null;
  }
  function isDemo(search) { return /[?&]demo(=|&|$)/.test(String(search || '')); }

  /** A church's saved connection, or null. */
  function saved(storage, projectId) {
    if (!validId(projectId)) return null;
    var cfg = null;
    try { cfg = JSON.parse(get(storage, PREFIX + projectId) || 'null'); } catch (e) { cfg = null; }
    return usable(cfg) && cfg.projectId === projectId ? cfg : null;
  }

  /**
   * Remember a church's connection on this device and make it this device's church. False = nothing was saved (also when the device
   * has no room for it: what was there before is put back).
   * Refused while names from before key() are on the device and it is not written down whose they are (oldKeysOwner: a full device
   * could not keep it): a later opening would then take them for the church saved here. The next opening tries to write it again.
   * builtIn: the built-in connection's project id, when the page knows it (the browser fills it in, below). '@built-in' then becomes
   * that id, so that later pages, which no longer see the built-in connection, still know exactly whose the old names are.
   */
  function save(storage, projectId, config, builtIn) {
    if (!validId(projectId) || !usable(config) || config.projectId !== projectId) return false;
    if (hasOldNames(storage) && !get(storage, OWNER)) return false;
    if (validId(builtIn) && get(storage, OWNER) === BUILT_IN) set(storage, OWNER, builtIn);
    var name = PREFIX + projectId, was = get(storage, name), text = JSON.stringify(config);
    set(storage, name, text);
    if (get(storage, name) === text) set(storage, CURRENT, projectId);
    if (get(storage, name) === text && get(storage, CURRENT) === projectId) return true;
    if (was === null) del(storage, name); else if (get(storage, name) !== was) set(storage, name, was);
    return false;
  }

  /** Forget a church on this device (and stop opening it by itself). */
  function forget(storage, projectId) {
    if (!validId(projectId)) return;
    del(storage, PREFIX + projectId);
    if (get(storage, CURRENT) === projectId) del(storage, CURRENT);
  }

  /** This device's church: its project id, or '' if none (or its connection is gone). */
  function current(storage) {
    var id = get(storage, CURRENT) || '';
    return saved(storage, id) ? id : '';
  }

  /** The churches remembered on this device (project ids, this device's church first). */
  function remembered(storage) {
    var out = [], cur = current(storage);
    if (cur) out.push(cur);
    try {
      for (var i = 0; storage && i < storage.length; i++) {
        var k = storage.key(i);
        if (k && k.indexOf(PREFIX) === 0) { var id = k.slice(PREFIX.length); if (id !== cur && saved(storage, id)) out.push(id); }
      }
    } catch (e) { /* storage closed */ }
    return out;
  }

  /** A church's own link: the website's address with ?c=<projectId>. */
  function link(origin, path, projectId) {
    if (!validId(projectId)) return '';
    return String(origin || '') + String(path || '/') + '?c=' + projectId;
  }

  /**
   * Which church this page should talk to.
   * → { mode: 'demo'|'live'|'pending'|'none', config, projectId, from }
   *   from: 'link' (?c= and saved), 'device' (this device's church), 'built-in' (js/firebase-config.js).
   */
  function resolve(search, storage, builtIn) {
    if (isDemo(search)) return { mode: 'demo', config: null, projectId: '', from: '' };
    var asked = param(search, 'c');
    if (asked !== null && validId(asked)) {
      var cfg = saved(storage, asked);
      if (cfg) { set(storage, CURRENT, asked); return { mode: 'live', config: cfg, projectId: asked, from: 'link' }; }
      if (usable(builtIn) && builtIn.projectId === asked) return { mode: 'live', config: builtIn, projectId: asked, from: 'built-in' };
      return { mode: 'pending', config: null, projectId: asked, from: '' };
    }
    var cur = current(storage);
    if (cur) return { mode: 'live', config: saved(storage, cur), projectId: cur, from: 'device' };
    if (usable(builtIn)) return { mode: 'live', config: builtIn, projectId: builtIn.projectId, from: 'built-in' };
    return { mode: 'none', config: null, projectId: '', from: '' };
  }

  /* ---------- what a device keeps for one church (Gemini review 2026-12-19, item 1) ----------
   * The waiting changes, sync cursors and the other things js/store.js keeps on the device belong to one church: two churches
   * signed in on one browser with the same email must never share them. Every such name carries the church's project id, made
   * here only (key). Names kept for the whole device on purpose are not in this list: the
   * "shared or public computer" tick, the display choices (church_hub_pref_ via Store.pref) and the once-a-day update check
   * (the website's version, not a church's). The demo keeps today's names (js/store.js asks only in live mode). */
  var PER_CHURCH = ['church_hub_who:', 'church_hub_last_live:', 'church_hub_waiting:', 'church_hub_sync:', 'church_hub_late:', 'church_hub_contact:',
    'church_hub_notes:', 'church_hub_cleared:', 'church_hub_cardreview:', 'church_hub_cardthanks:', 'church_hub_remind:', 'church_hub_push:', 'church_hub_covers:', 'church_hub_photos:', 'church_hub_songs:',
    'church_hub_signin_email', 'church_hub_offline_owner', 'church_hub_reads_day', 'church_hub_asking', 'church_hub_stamps', 'church_hub_stamped_day', 'church_hub_gone_tidy', 'church_hub_roster_pages', 'church_hub_left',
    'church_hub_pref_historyTidy', 'church_hub_pref_declineTidy', 'church_hub_pref_messagesTidy', 'church_hub_pref_apartHistory', 'church_hub_pref_libraryMove'];
  var OWNER = 'church_hub_keys_owner', BUILT_IN = '@built-in';

  /** One church's name for something kept on the device: 'church_hub_waiting:' → 'church_hub_waiting:<projectId>:',
   *  'church_hub_stamps' → 'church_hub_stamps:<projectId>'. No valid project id → the name as it was. */
  function key(base, projectId) {
    if (!validId(projectId)) return base;
    return base.charAt(base.length - 1) === ':' ? base + projectId + ':' : base + ':' + projectId;
  }
  /** Is this a name from before key() (no church in it)? Demo names ('…:demo:…') are left alone. */
  function oldName(k, base) {
    if (base.charAt(base.length - 1) !== ':') return k === base;
    if (k.indexOf(base) !== 0) return false;
    var rest = k.slice(base.length), first = rest.split(':')[0];
    if (!rest || first === 'demo') return false;
    return !(validId(first) && rest.length > first.length + 1);   // '<projectId>:…' is already a church's name
  }
  /** Every name on the device ([] when the storage is closed). Listed first, so that names can be removed while going through them. */
  function allNames(storage) {
    var out = [];
    try { for (var i = 0; storage && i < storage.length; i++) { var k = storage.key(i); if (k) out.push(k); } } catch (e) { return []; }
    return out;
  }
  /** Which of PER_CHURCH an old name is, or undefined when it isn't one. */
  function oldBase(k) { return PER_CHURCH.filter(function (b) { return oldName(k, b); })[0]; }
  function oldNames(storage) { return allNames(storage).filter(oldBase); }
  /** Are names from before key() (no church in them) still on the device? */
  function hasOldNames(storage) { return oldNames(storage).length > 0; }
  /** Remove these names; returns how many are really gone. */
  function drop(storage, names) {
    return names.filter(function (k) { del(storage, k); return get(storage, k) === null; }).length;
  }
  /**
   * Whose are the old names? Decided once, the first time this version opens on the device, from the church this device was on
   * before that page (church_hub_current then), or the built-in church when it had never chosen one. Kept, never given to another
   * church (save() only writes the built-in church's own id in place of '@built-in').
   */
  function oldKeysOwner(storage, before) {
    var was = get(storage, OWNER);
    if (was) return was;
    var who = validId(before) ? before : BUILT_IN;
    set(storage, OWNER, who);
    return get(storage, OWNER) || who;
  }
  /** Does this page talk to the church that owns the old names? page: the resolve() answer (CHURCH_HUB_CHURCH). In the browser the
   *  built-in connection is used whenever church.js didn't choose a saved one ('none', 'pending'). */
  function ownsOldKeys(owner, page, projectId) {
    if (!owner || !validId(projectId)) return false;
    if (owner === BUILT_IN) return !page || !(page.mode === 'live' && page.config && page.from !== 'built-in');
    return owner === projectId;
  }
  /** Two lists of waiting changes joined: one entry per record (path), the newer list's entry kept. */
  function joinWaiting(newer, older) {
    var a = [], b = [];
    try { a = JSON.parse(newer || '[]') || []; } catch (e) { a = []; }
    try { b = JSON.parse(older || '[]') || []; } catch (e) { b = []; }
    if (!Array.isArray(a)) a = []; if (!Array.isArray(b)) b = [];
    var seen = {}; a.forEach(function (x) { if (x && x.path) seen[x.path] = 1; });
    return JSON.stringify(a.concat(b.filter(function (x) { return x && !(x.path && seen[x.path]); })));
  }
  /**
   * Move what an older version kept under names with no church in them to this church's names, then remove the old ones.
   * Only when this page talks to the church they belong to (oldKeysOwner); otherwise they stay until that church is opened.
   * A name already in use keeps its value – except waiting changes, which are joined (joinWaiting) so none is lost or doubled, and the
   * email a sign-in link was sent to: js/store.js removes the old name when it writes the new one, so an old one is always the later.
   * Safe to run on every opening: once moved there is nothing left to move. Returns how many names were moved.
   */
  function moveOldKeys(storage, projectId, page, owner) {
    if (!storage || !validId(projectId) || !ownsOldKeys(owner === undefined ? get(storage, OWNER) : owner, page, projectId)) return 0;
    var moved = 0;
    allNames(storage).forEach(function (k) {
      var base = oldBase(k);
      if (!base) return;
      var value = get(storage, k); if (value === null) return;
      var to = base.charAt(base.length - 1) === ':' ? key(base, projectId) + k.slice(base.length) : key(base, projectId);
      var there = get(storage, to), next = there === null ? value : base === 'church_hub_waiting:' ? joinWaiting(there, value)
        : base === 'church_hub_signin_email' ? value : there;
      if (next !== there) { set(storage, to, next); if (get(storage, to) !== next) return; }   // couldn't write it (full): keep the old name
      del(storage, k); moved++;
    });
    return moved;
  }

  /* ---------- old names whose church is never opened again ----------
   * moveOldKeys leaves them for their own church. If that church is never opened again, they would stay for ever, with people's
   * details in them. So the wait is counted, and after more than 56 days they are removed (clearWaited).
   * THEY CAN HOLD CHANGES THAT WERE NEVER SENT (church_hub_waiting:): removing them loses those changes for good.
   * So the count can only be too long, never too short, whatever the device's clock does:
   *   - only days between two openings on another church's page count, and one gap counts for 7 days at most. A clock that jumps
   *     from 2020 to today, or years ahead, adds a week, not 56 days;
   *   - a clock that goes back a day or more starts the count again, and so does any difference in the waiting changes;
   *   - so does a page that is, or may be, their own church's;
   *   - nothing is counted while the note can't be written (a full device, a private window). */
  var OLD_SEEN = 'church_hub_old_seen', DAY = 864e5, WAIT_DAYS = 56, GAP_DAYS = 7;

  /** A short mark of the old waiting changes: another mark = something was added or sent. */
  function waitingMark(storage) {
    var text = oldNames(storage).filter(function (k) { return oldBase(k) === 'church_hub_waiting:'; }).sort()
      .map(function (k) { return k + '=' + get(storage, k); }).join('\n'), h = 5381;
    for (var i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
    return text.length + '.' + h.toString(36);
  }
  /** Does this page certainly talk to another church than the old names' own? Only a saved church's page can say so: on the built-in
   *  connection its id isn't known here, and '@built-in' names may be the saved church's own (save() writes the id when it can). */
  function anotherChurch(storage, page) {
    var owner = get(storage, OWNER);
    return !!(page && page.mode === 'live' && page.config && page.from !== 'built-in' && validId(page.projectId) && validId(owner) && owner !== page.projectId);
  }
  /**
   * Count how long old names have waited for a church this device no longer opens, and remove them once that is more than 56 days.
   * Run at every opening, with page: the resolve() answer and now: the time in milliseconds. Returns how many names were removed.
   */
  function clearWaited(storage, page, now) {
    if (!page || page.mode === 'demo' || !(now > 0)) return 0;   // the demo says nothing about which church this device uses
    var text = get(storage, OLD_SEEN), note = null;
    if (!anotherChurch(storage, page) || !hasOldNames(storage)) { if (text !== null) del(storage, OLD_SEEN); return 0; }
    try { note = JSON.parse(text || 'null'); } catch (e) { note = null; }
    var mark = waitingMark(storage), fine = note && note.mark === mark
      && [note.first, note.last, note.days].every(function (x) { return typeof x === 'number'; })   // "50" as text would be joined to, not added to
      && note.first > 0 && note.last >= note.first && note.days >= 0;
    if (!fine || now <= note.last - DAY) { set(storage, OLD_SEEN, JSON.stringify({ first: now, last: now, days: 0, mark: mark })); return 0; }
    var gap = (now - note.last) / DAY;
    if (gap < 1) return 0;                                       // opened again the same day: counted at the next one
    var next = JSON.stringify({ first: note.first, last: now, days: note.days + Math.min(gap, GAP_DAYS), mark: mark });
    set(storage, OLD_SEEN, next);
    if (get(storage, OLD_SEEN) !== next || JSON.parse(next).days <= WAIT_DAYS) return 0;
    return clearOld(storage);
  }
  /**
   * Remove every name from before key() at once, whichever church they belong to; returns how many. For a sign-out (js/store.js).
   * Changes in them that were never sent are lost, unless keepWaiting: those lists then stay for their own church (or the 56 days).
   * The demo's names, names that carry a church, and names for the whole device stay.
   */
  function clearOld(storage, keepWaiting) {
    var n = drop(storage, oldNames(storage).filter(function (k) { return !keepWaiting || oldBase(k) !== 'church_hub_waiting:'; }));
    if (!hasOldNames(storage) && get(storage, OLD_SEEN) !== null) del(storage, OLD_SEEN);
    return n;
  }

  /* ---------- the other churches' names (a shared or public computer) ---------- */
  /** The church in a name made by key(), or '' (an old name, the demo's, or one for the whole device). */
  function churchIn(k) {
    for (var i = 0; i < PER_CHURCH.length; i++) {
      var base = PER_CHURCH[i], list = base.charAt(base.length - 1) === ':';
      if (k.indexOf(list ? base : base + ':') !== 0) continue;
      var rest = k.slice(list ? base.length : base.length + 1), id = list ? rest.split(':')[0] : rest;
      if (validId(id) && (!list || rest.length > id.length)) return id;
    }
    return '';
  }
  /** The names kept on this device for every church but this one. No valid projectId → none, so this church's can't be among them.
   *  Not in the list: the saved connections (forget) and old names (clearOld). */
  function others(storage, projectId) {
    if (!validId(projectId)) return [];
    return allNames(storage).filter(function (k) { var id = churchIn(k); return !!id && id !== projectId; });
  }
  /** Remove them, waiting changes included; returns how many. */
  function wipeOthers(storage, projectId) { return drop(storage, others(storage, projectId)); }

  /* ---------- signing the other churches out (a shared or public computer) ----------
   * The tick is one answer for the whole device, and no fingerprint or face lock applies on a shared computer. So every other church
   * still signed in here must be signed out as well, or its page would stand open. This page is connected to one church only, so:
   *   - askLeave writes a note: which churches have nothing to leave. Any other church's page signs out and wipes its copy before it
   *     shows anything (js/store.js: mustLeave when it opens, or at once when it is open in another tab), and then notes that (left);
   *   - dropCopies removes, now, what Firebase itself keeps here for those churches: the sign-in and the offline copy.
   * A device that has only ever used one church never gets the note. */
  var LEAVE = 'church_hub_leave', AUTH = 'firebase:authUser:';

  /** The other churches this device knows of: remembered, with names kept here, or the owner of the old names. */
  function known(storage, projectId) {
    var ids = remembered(storage).concat(allNames(storage).map(churchIn), get(storage, OWNER) || '');
    return ids.filter(function (id, i) { return validId(id) && id !== projectId && ids.indexOf(id) === i; });
  }
  function leaveNote(storage) {
    var a = null; try { a = JSON.parse(get(storage, LEAVE) || 'null'); } catch (e) { a = null; }
    return Array.isArray(a) ? a : null;
  }
  /** Ask every church but this one to sign out here. page: the resolve() answer – a saved church's page can't tell whether the built-in
   *  church was ever used, so it always asks; the built-in church's page only when another church is known. */
  function askLeave(storage, projectId, page) {
    if (!validId(projectId)) return;
    if (known(storage, projectId).length || (page && page.mode === 'live' && page.config && page.from !== 'built-in')) set(storage, LEAVE, JSON.stringify([projectId]));
  }
  /** Must this church's page sign out before it shows anything? */
  function mustLeave(storage, projectId) { var a = leaveNote(storage); return !!a && validId(projectId) && a.indexOf(projectId) < 0; }
  /** This church has signed out. No room to note it: the note goes, or its page would sign people out at every opening. */
  function left(storage, projectId) {
    if (!mustLeave(storage, projectId)) return;
    set(storage, LEAVE, JSON.stringify(leaveNote(storage).concat(projectId)));
    if (mustLeave(storage, projectId)) del(storage, LEAVE);
  }

  /** The project a kept Firebase sign-in belongs to: the "aud" of its token. '' = can't be read. */
  function signInOf(value) {
    try {
      var t = (typeof value === 'string' ? JSON.parse(value) : value).stsTokenManager.accessToken.split('.')[1];
      return String(JSON.parse(root.atob(t.replace(/-/g, '+').replace(/_/g, '/'))).aud || '');
    } catch (e) { return ''; }
  }
  /**
   * Remove what Firebase keeps in this browser for these churches (project ids; never this page's own): the sign-in and the offline copy.
   * The library has no call for a church the page isn't connected to, so its own names are used (13.1.0, js/store.js VERSION). Should a
   * later version name them otherwise, nothing is found, nothing breaks, and they go when that church is next opened (mustLeave).
   * An open page of such a church lets go of them by itself. Always resolves, within 3 seconds.
   */
  function dropCopies(ids) {
    var idb = null; try { idb = root.indexedDB; } catch (e) { idb = null; }
    ids = ids.filter(validId);
    if (!ids.length) return Promise.resolve();
    ['localStorage', 'sessionStorage'].forEach(function (s) {
      var st = null; try { st = root[s]; } catch (e) { st = null; }
      drop(st, allNames(st).filter(function (k) {   // the second kind: how the copy's open tabs keep in touch (no records in them)
        return k.indexOf(AUTH) === 0 ? ids.indexOf(signInOf(get(st, k))) >= 0
          : k.indexOf('firestore_') === 0 && ids.some(function (id) { return k.indexOf('/[DEFAULT]/' + id + '/') > 0; });
      }));
    });
    if (!idb) return Promise.resolve();
    var jobs = ids.map(function (id) {
      return new Promise(function (done) { var q = idb.deleteDatabase('firestore/[DEFAULT]/' + id + '/main'); q.onsuccess = q.onerror = q.onblocked = done; });
    });
    jobs.push(new Promise(function (done) {
      var q = idb.open('firebaseLocalStorageDb');
      q.onupgradeneeded = function () { q.transaction.abort(); };   // not there: never made here, or the library would find it without its list
      q.onerror = q.onblocked = done;
      q.onsuccess = function () {
        var d = q.result, end = function () { d.close(); done(); };
        try {
          var tx = d.transaction('firebaseLocalStorage', 'readwrite'), c = tx.objectStore('firebaseLocalStorage').openCursor();
          tx.oncomplete = tx.onerror = tx.onabort = end;
          c.onsuccess = function () {
            var at = c.result; if (!at) return;
            if (String(at.key).indexOf(AUTH) === 0 && ids.indexOf(signInOf((at.value || {}).value)) >= 0) at.delete();
            at.continue();
          };
        } catch (e) { end(); }
      };
    }));
    return Promise.race([Promise.all(jobs), new Promise(function (r) { setTimeout(r, 3000); })]).then(function () {}, function () {});
  }

  var Church = { resolve: resolve, save: save, forget: forget, current: current, remembered: remembered, link: link, validId: validId, param: param,
    key: key, PER_CHURCH: PER_CHURCH, oldKeysOwner: oldKeysOwner, ownsOldKeys: ownsOldKeys, moveOldKeys: moveOldKeys, joinWaiting: joinWaiting,
    hasOldNames: hasOldNames, clearWaited: clearWaited, clearOld: clearOld, others: others, wipeOthers: wipeOthers,
    known: known, askLeave: askLeave, mustLeave: mustLeave, left: left, dropCopies: dropCopies };

  if (typeof module !== 'undefined' && module.exports) { module.exports = Church; return; }
  root.Church = Church;

  /* In the browser, before js/firebase-config.js: a saved church wins over the built-in connection (which keeps its ||).
   * The built-in connection isn't loaded yet, so it isn't passed in here: when nothing is saved, it simply takes over. */
  var store = null; try { store = root.localStorage; } catch (e) { store = null; }
  oldKeysOwner(store, get(store, CURRENT));   // before resolve() changes this device's church: whose the old names are (js/store.js moves them)
  var r = resolve(root.location ? root.location.search : '', store, null);
  root.CHURCH_HUB_CHURCH = r;
  clearWaited(store, r, Date.now());   // old names whose church this device no longer opens (nothing to do on the built-in church's page)
  /* A church saved from this page: when church.js chose no saved church, js/firebase-config.js gave the built-in connection
   * (so a page must never put another church's connection in CHURCH_HUB_FIREBASE before it saves that church: save, then open it again). */
  Church.save = function (storage, projectId, config, builtIn) {
    var own = r.mode === 'live' && r.config ? null : root.CHURCH_HUB_FIREBASE;
    return save(storage, projectId, config, builtIn || (own && own.projectId));
  };
  if (r.mode === 'live' && r.config) root.CHURCH_HUB_FIREBASE = r.config;
  else if (r.mode === 'pending') root.CHURCH_HUB_PENDING = r.projectId;
})(typeof window !== 'undefined' ? window : this);
