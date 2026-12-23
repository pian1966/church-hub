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
 * church_hub_church:, church_hub_current and church_hub_keys_owner keys, and it names what js/store.js keeps per church (key). Pure functions take the address's search part and a storage object,
 * so tests/church.test.js runs them in Node.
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

  /** Remember a church's connection on this device and make it this device's church. */
  function save(storage, projectId, config) {
    if (!validId(projectId) || !usable(config) || config.projectId !== projectId) return false;
    set(storage, PREFIX + projectId, JSON.stringify(config));
    set(storage, CURRENT, projectId);
    return true;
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
   * here only (key). Names kept for the whole device on purpose are not in this list: the sign-in email being checked, the
   * "shared or public computer" tick, the display choices (church_hub_pref_ via Store.pref) and the once-a-day update check
   * (the website's version, not a church's). The demo keeps today's names (js/store.js asks only in live mode). */
  var PER_CHURCH = ['church_hub_who:', 'church_hub_last_live:', 'church_hub_waiting:', 'church_hub_sync:', 'church_hub_late:',
    'church_hub_notes:', 'church_hub_cleared:', 'church_hub_cardreview:', 'church_hub_remind:', 'church_hub_covers:',
    'church_hub_offline_owner', 'church_hub_reads_day', 'church_hub_stamps', 'church_hub_stamped_day', 'church_hub_gone_tidy',
    'church_hub_pref_historyTidy', 'church_hub_pref_declineTidy', 'church_hub_pref_apartHistory', 'church_hub_pref_libraryMove'];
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
  /**
   * Whose are the old names? Decided once, the first time this version opens on the device, from the church this device was on
   * before that page (church_hub_current then), or the built-in church when it had never chosen one. Kept, never changed.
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
   * A name already in use keeps its value – except waiting changes, which are joined (joinWaiting) so none is lost or doubled.
   * Safe to run on every opening: once moved there is nothing left to move. Returns how many names were moved.
   */
  function moveOldKeys(storage, projectId, page, owner) {
    if (!storage || !validId(projectId) || !ownsOldKeys(owner === undefined ? get(storage, OWNER) : owner, page, projectId)) return 0;
    var names = [];
    try { for (var i = 0; i < storage.length; i++) { var k = storage.key(i); if (k) names.push(k); } } catch (e) { return 0; }
    var moved = 0;
    names.forEach(function (k) {
      var base = PER_CHURCH.filter(function (b) { return oldName(k, b); })[0];
      if (!base) return;
      var value = get(storage, k); if (value === null) return;
      var to = base.charAt(base.length - 1) === ':' ? key(base, projectId) + k.slice(base.length) : key(base, projectId);
      var there = get(storage, to), next = there === null ? value : base === 'church_hub_waiting:' ? joinWaiting(there, value) : there;
      if (next !== there) { set(storage, to, next); if (get(storage, to) !== next) return; }   // couldn't write it (full): keep the old name
      del(storage, k); moved++;
    });
    return moved;
  }

  var Church = { resolve: resolve, save: save, forget: forget, current: current, remembered: remembered, link: link, validId: validId, param: param,
    key: key, PER_CHURCH: PER_CHURCH, oldKeysOwner: oldKeysOwner, ownsOldKeys: ownsOldKeys, moveOldKeys: moveOldKeys, joinWaiting: joinWaiting };

  if (typeof module !== 'undefined' && module.exports) { module.exports = Church; return; }
  root.Church = Church;

  /* In the browser, before js/firebase-config.js: a saved church wins over the built-in connection (which keeps its ||).
   * The built-in connection isn't loaded yet, so it isn't passed in here: when nothing is saved, it simply takes over. */
  var store = null; try { store = root.localStorage; } catch (e) { store = null; }
  oldKeysOwner(store, get(store, CURRENT));   // before resolve() changes this device's church: whose the old names are (js/store.js moves them)
  var r = resolve(root.location ? root.location.search : '', store, null);
  root.CHURCH_HUB_CHURCH = r;
  if (r.mode === 'live' && r.config) root.CHURCH_HUB_FIREBASE = r.config;
  else if (r.mode === 'pending') root.CHURCH_HUB_PENDING = r.projectId;
})(typeof window !== 'undefined' ? window : this);
