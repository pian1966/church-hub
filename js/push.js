/*
 * Church & Trellis – phone notifications: a person's devices, their three switches, and what is said to whom (step push-data-opus;
 * the owner's 12 answers of 11 Dec 2026). Pure: nothing here reads or writes the database, or asks the phone anything. Used by js/store.js
 * (Store.push…), later by the phone's part (js/push-device.js, step 4) and the robot (step 5). firestore.rules says the same in pushTo and
 * pushQueue; docs/POPIA.md "Phone notifications (push)". Tested: tests/push.test.js.
 *
 * pushTo/{person} = { subs: [entry…] (at most 5), r, m, c (the switches: on unless false), seen (the server's time), updatedAt, _at }.
 * An entry is one device as one string, address|key|key|kind|yyyy-mm: the address the browser gave for that one device, its two short
 * keys (p256dh and auth, for sealing), the kind of device (android, ios or desk) and the month it was last confirmed. Never a name or a word.
 *
 * Only the person and the robot may read a record, so nobody else can see the switches: that someone switched the pastoral care ones off
 * must never be told to anyone. So told() looks only at serving, and the audit log says "which notifications", never which one.
 */
var Push = (function () {
  'use strict';
  var MAX = 5, SIZE = 4000, STALE_MONTHS = 12, WAIT = 3, WAIT_MAX = 12, SEEN_EVERY = 5 * 6e4;
  /** The three switches: r – reminders about serving, m – messages, c – pastoral care. */
  var KINDS = ['r', 'm', 'c'], DEVICES = ['android', 'ios', 'desk'];
  var ADDRESS = /^https:\/\/[A-Za-z0-9:\/._~%?&=+-]+$/, KEY = /^[A-Za-z0-9_-]+$/, MONTH = /^20\d{2}-(0[1-9]|1[0-2])$/;
  /** The notification services of the browsers (Google, Apple, Mozilla, Microsoft). The robot posts to the address a person's own app saved, so
   *  an entry for any other computer is no entry: nobody can point the robot at one. */
  var SERVICES = ['fcm.googleapis.com', 'android.googleapis.com', 'jmt17.google.com', '.push.apple.com', '.push.services.mozilla.com', '.notify.windows.com'];

  /* ---------- one device ---------- */
  function serviceOf(address) {
    var host = (/^https:\/\/([A-Za-z0-9.-]+)\//.exec(address) || [])[1] || '';
    return SERVICES.some(function (s) { return s.charAt(0) === '.' ? host.slice(-s.length) === s : host === s; }) ? host : '';
  }
  /** An entry as the parts it is made of, { address, p256dh, auth, kind, month }, or null when it isn't one. */
  function read(entry) {
    var b = typeof entry === 'string' ? entry.split('|') : [];
    if (b.length !== 5 || !ADDRESS.test(b[0]) || !serviceOf(b[0]) || !KEY.test(b[1]) || !KEY.test(b[2]) || DEVICES.indexOf(b[3]) < 0 || !MONTH.test(b[4])) return null;
    return { address: b[0], p256dh: b[1], auth: b[2], kind: b[3], month: b[4] };
  }
  function ok(entry) { return !!read(entry); }
  /** The entry for a device (d: { address, p256dh, auth, kind }), confirmed in the month of now; '' when a part is missing or wrong. */
  function make(d, now) {
    var x = d || {}, e = [x.address, x.p256dh, x.auth, x.kind, monthOf(now)].join('|');
    return ok(e) && e.length <= SIZE ? e : '';
  }
  function monthOf(now) { return new Date(now === undefined ? Date.now() : now).toISOString().slice(0, 7); }
  function addressOf(entry) { return String(entry || '').split('|')[0]; }
  /** Not confirmed by its device for 12 months: the robot takes it off without a word. */
  function stale(entry, now) {
    var d = read(entry), m = function (s) { return +s.slice(0, 4) * 12 + +s.slice(5, 7); };
    return !!d && m(monthOf(now)) - m(d.month) >= STALE_MONTHS;
  }

  /* ---------- a person's devices ---------- */
  function drop(list, address) { return (list || []).filter(function (e) { return addressOf(e) !== address; }); }
  /** This device added: the same address replaces the old entry; at most 5, and what the rules accept (4,000 letters): the one confirmed
   *  longest ago goes, of two from one month the one added first. */
  function add(list, entry) {
    if (!ok(entry)) return (list || []).slice();
    var out = drop(list, addressOf(entry)).filter(ok);
    while (out.length >= MAX || out.concat([entry]).join(',').length > SIZE) {
      var old = 0; out.forEach(function (e, i) { if (read(e).month < read(out[old]).month) old = i; });
      out.splice(old, 1);
    }
    return out.concat([entry]);
  }
  /** Does this person want this kind (r, m, c) on their devices? On unless switched off. */
  function wants(rec, kind) { return KINDS.indexOf(kind) >= 0 && (rec || {})[kind] !== false; }
  function hasDevice(rec) { return ((rec || {}).subs || []).length > 0; }
  /**
   * The record after a change: { subs, r, m, c } – only the boxes the change may touch. change = { add: an entry, drop: an address, r, m, c:
   * true or false }. drop goes first, so a device whose address changed is one change. null when nothing would be different. One rule for a
   * save at once and one that waited offline: it is always laid on the record as the database has it now.
   */
  function change(rec, c) {
    var was = rec || {}, x = c || {}, subs = (was.subs || []).slice(), out = {}, any = false;
    if (x.drop) subs = drop(subs, x.drop);
    if (x.add) subs = add(subs, x.add);
    if (JSON.stringify(subs) !== JSON.stringify(was.subs || [])) any = true;
    out.subs = subs;
    KINDS.forEach(function (k) { if (typeof x[k] === 'boolean' && x[k] !== wants(was, k)) { out[k] = x[k]; any = true; } });
    return any ? out : null;
  }
  /** Two changes that wait offline, as one: the later one wins; a device added and dropped again is only dropped. */
  function join(a, b) {
    var out = Object.assign({}, a, b);
    if (a && b && a.add && b.drop && addressOf(a.add) === b.drop && !b.add) delete out.add;
    if (a && b && a.drop && b.add && !b.drop && addressOf(b.add) === a.drop) delete out.drop;
    return out;
  }
  /**
   * Is this a change the church office is told about (one note, as for email and SMS)? Only that serving notifications stop: they were
   * coming (a device, and the serving switch on) and now they aren't – while the person has a published scheduled position still to come
   * (coming: Remind.comingTurns). Never anything about the other two switches.
   */
  function told(was, now, coming) {
    var on = function (r) { return hasDevice(r) && wants(r, 'r'); };
    return on(was) && !on(now) && (coming || []).length > 0;
  }

  /* ---------- a message has gone to people ---------- */
  /** The church's settings (settings.push): { on, key: the public half of the church's key, wait: hours before the email }. */
  function settings(st) {
    var p = (st || {}).push || {}, w = p.wait;
    return { on: p.on === true && okKey(p.key), key: okKey(p.key) ? p.key : '', wait: typeof w === 'number' && w % 1 === 0 && w >= 1 && w <= WAIT_MAX ? w : WAIT };
  }
  /** The public half of the church's key: 65 bytes, as the browser wants it (base64url, 87 letters, the first always B). */
  function okKey(k) { return typeof k === 'string' && /^B[A-Za-z0-9_-]{86}$/.test(k); }
  /**
   * The queue note that goes with a message (pushQueue/{the message's id}): { to, due }, or null – notifications are off, or the message goes
   * to nobody but its sender. A message to the church office lists no people, and neither does its note: an empty to means "the church office"
   * to the robot, and the rules let no other message have one. The caller adds at, the server's time.
   */
  function queueNote(m, st) {
    var x = m || {}, to = x.to;
    if (!settings(st).on || !Array.isArray(to) || !(x.kind === 'office' ? !to.length : to.some(function (id) { return id !== x.fromId; }))) return null;
    return { to: to.slice(), due: typeof x.showFrom === 'number' ? x.showFrom : 0 };
  }
  /** Which switch a message's nudge falls under, from its id alone (a queue note says nothing else): pastoral care's own (pc_…), else a message. */
  function kindOf(messageId) { return /^pc_/.test(String(messageId || '')) ? 'c' : 'm'; }
  /** Is this message's nudge skipped, because the person's app was open and had it already? at: when it could first be seen (the queue note's
   *  time, or its due if later); seen: when their app last noted a message arriving. Both the server's time, in milliseconds. */
  function skipped(at, seen) { return typeof seen === 'number' && seen > 0 && seen >= at; }

  return { MAX: MAX, SIZE: SIZE, WAIT: WAIT, WAIT_MAX: WAIT_MAX, STALE_MONTHS: STALE_MONTHS, SEEN_EVERY: SEEN_EVERY, KINDS: KINDS, DEVICES: DEVICES, SERVICES: SERVICES,
    make: make, read: read, ok: ok, monthOf: monthOf, addressOf: addressOf, serviceOf: serviceOf, stale: stale, add: add, drop: drop, wants: wants, hasDevice: hasDevice,
    change: change, join: join, told: told, settings: settings, okKey: okKey, queueNote: queueNote, kindOf: kindOf, skipped: skipped };
})();
if (typeof module !== 'undefined') module.exports = Push;
