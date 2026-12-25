/*
 * Church & Trellis – saving changes offline (docs/OFFLINE-SAVING-PLAN.md). Pure: no DOM, no Store. Tested: tests/offline.test.js.
 *
 * While there is no signal, a change that may wait is kept on the device's list of changes waiting to send (js/store.js), with
 * the record as it was *before* (the version last seen from the database) and as the person changed it. Back online, each one
 * is compared box by box (field by field) with the record as the database holds it *now*:
 *   - a box only I changed → mine is sent;  a box only someone else changed → theirs stays;
 *   - a box we both changed to the same thing → nothing to do;  changed differently → a clash: the person chooses.
 * A new record (a message, a sign-up, a leave request) can't clash. A record I deleted that someone else changed meanwhile is a
 * clash too (keep theirs, or delete it after all).
 */
var Offline = (function () {
  'use strict';
  var TX = function (s) { return s; };   // a text kept in a list, translated where it is shown (the language test checks it)

  /** Stage 1 (decided 1 Dec 2026): the everyday things that may be changed offline. 'own': only the person's own record. */
  var WAIT = {
    assignments: 'any',    // saying yes or no to a roster turn
    blockouts: 'any',      // away dates
    messages: 'any',       // writing and replying
    declineNotes: 'any',   // why they can't make a turn (goes with the message)
    leaveRequests: 'any', away: 'any',   // asking for leave (and the away dates of leave approved at once)
    eventSignups: 'any',   // signing up for an event
    people: 'own', details: 'own', directory: 'own', contacts: 'own',   // Me: a person's own details (and what follows from them)
    pettyEntries: 'spend', // a petty cash spend of one's own: filling it in, cash taken, sending it with its slip (it waits as a whole)
    pushTo: 'own',         // phone notifications: a person's own devices and switches (the change itself waits, not the record; Store pushChange)
    visits: 'any'          // recording a pastoral visit (it waits whole, with its note; Store.visitSave)
  };
  /** The petty cash statuses a spender may leave a spend in while offline (approving, paying back and voiding need a connection). */
  var PETTY_OWN = ['draft', 'cash-out', 'waiting', 'sent-back'];
  /** What a waiting change is about, for the person to read (translated where shown). */
  var WHAT = { assignments: TX('A scheduled position'), blockouts: TX('Away dates'), messages: TX('A message'), declineNotes: TX('A message'), leaveRequests: TX('A leave request'), away: TX('Away dates'),
    eventSignups: TX('An event sign-up'), pettyEntries: TX('A petty cash spend'), visits: TX('A visit'), people: TX('Your details'), details: TX('Your details'), directory: TX('Your details'), contacts: TX('Your details'), pushTo: TX('Your details') };
  /** Boxes never shown or compared (worked out again on each phone, or only bookkeeping). */
  var SKIP = ['updatedAt', 'createdAt', 'inDirectory', 'nameOnly', 'deliveredBy', 'readBy'];

  /** May this change wait while offline? c: the collection, obj: the record, me: the person's id (and others on their sign-in). */
  function mayWait(c, obj, me) {
    var how = WAIT[c]; if (!how) return false;
    if (how === 'any') return true;
    if (how === 'spend') return !!obj && obj.type === 'spend' && PETTY_OWN.indexOf(obj.status) >= 0 && [].concat(me || []).indexOf(obj.by) >= 0;
    var ids = [].concat(me || []).filter(Boolean), id = obj && (c === 'people' || c === 'details' || c === 'directory' || c === 'contacts' || c === 'pushTo') ? obj.id : obj && obj.personId;
    return !!id && ids.indexOf(id) >= 0;
  }
  /** The collection of a database path ('people/p14' → 'people'). */
  function collectionOf(path) { return String(path || '').split('/')[0]; }
  function what(path) { return WHAT[collectionOf(path)] || TX('A change'); }

  /* ---------- comparing ---------- */
  function canon(x) {                    // JSON with sorted keys, so { a, b } equals { b, a }
    if (Array.isArray(x)) return '[' + x.map(canon).join(',') + ']';
    if (x && typeof x === 'object') return '{' + Object.keys(x).sort().filter(function (k) { return x[k] !== undefined; }).map(function (k) { return JSON.stringify(k) + ':' + canon(x[k]); }).join(',') + '}';
    return JSON.stringify(x === undefined ? null : x);
  }
  /** Nothing, '', [] and {} all mean "not filled in". */
  function empty(v) { return v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length) || (typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length); }
  function same(a, b) { return (empty(a) && empty(b)) || canon(a) === canon(b); }
  function copy(x) { return x === undefined || x === null ? x : JSON.parse(JSON.stringify(x)); }
  function keysOf() { var k = {}; for (var i = 0; i < arguments.length; i++) Object.keys(arguments[i] || {}).forEach(function (x) { k[x] = 1; }); return Object.keys(k).filter(function (x) { return SKIP.indexOf(x) < 0; }).sort(); }

  /** The boxes I changed: { key: my value } (undefined = I emptied it). */
  function changes(before, mine) {
    var out = {};
    keysOf(before, mine).forEach(function (k) { if (!same((before || {})[k], (mine || {})[k])) out[k] = (mine || {})[k]; });
    return out;
  }

  /**
   * Put my waiting change together with the record as it is now.
   * before: as I last saw it (null = I made a new record); mine: as I left it (null = I deleted it); now: in the database now (null = gone).
   * Returns { doc: what to write (null = delete it; undefined = nothing to write), clashes: [{ key, mine, theirs }], gone: true when
   * someone else deleted it }. With clashes, resolve() finishes the job once the person has chosen.
   */
  function merge(before, mine, now) {
    // A record I deleted
    if (mine === null) {
      if (!now) return { doc: undefined, clashes: [] };                      // already gone
      if (!before || same(strip(now), strip(before))) return { doc: null, clashes: [] };
      return { doc: undefined, clashes: [{ key: '*', mine: null, theirs: copy(now) }] };   // changed meanwhile: delete it after all?
    }
    if (!before) return { doc: copy(mine), clashes: [] };                     // a new record: just send it
    if (!now) return { doc: undefined, clashes: [], gone: true };            // someone else deleted it: nothing to change
    var mineCh = changes(before, mine), theirs = changes(before, now), out = copy(now), clashes = [];
    Object.keys(mineCh).forEach(function (k) {
      if (!(k in theirs) || same(theirs[k], mineCh[k])) { if (mineCh[k] === undefined) delete out[k]; else out[k] = copy(mineCh[k]); }
      else clashes.push({ key: k, mine: copy(mineCh[k]), theirs: copy(now[k]) });
    });
    var nothing = !Object.keys(mineCh).some(function (k) { return !same(out[k], now[k]); });
    return { doc: nothing && !clashes.length ? undefined : out, clashes: clashes };
  }
  /** The record without the bookkeeping boxes. */
  function strip(d) { var o = copy(d) || {}; SKIP.forEach(function (k) { delete o[k]; }); return o; }
  /**
   * After a clash: the person's choices { key: 'mine' | 'theirs' } (a deleted record: { '*': 'mine' } deletes it).
   * Returns what to write (null = delete; undefined = nothing to write).
   */
  function resolve(merged, choices) {
    var c = choices || {}, doc = merged.doc === undefined ? undefined : copy(merged.doc), changed = false;
    merged.clashes.forEach(function (x) {
      if (x.key === '*') { if (c['*'] === 'mine') { doc = null; changed = true; } return; }
      if (c[x.key] !== 'mine') return;
      if (doc === undefined) doc = {};
      if (x.mine === undefined) delete doc[x.key]; else doc[x.key] = copy(x.mine);
      changed = true;
    });
    if (doc === null) return null;
    return doc === undefined || (!changed && merged.doc === undefined) ? undefined : doc;
  }

  /* ---------- the list of waiting changes ---------- */
  // [{ path, before, mine, at, tries, error }] – one per record: a second change to a waiting record replaces `mine`, keeping the
  // first `before` (what the database had when the person first changed it offline).
  function add(list, path, before, mine, at) {
    var out = (list || []).slice(), i = -1;
    out.forEach(function (x, n) { if (x.path === path) i = n; });
    if (i >= 0) {
      var was = out[i];
      if (was.before === null && mine === null) { out.splice(i, 1); return out; }   // made and thrown away offline: nothing to send
      out[i] = { path: path, before: was.before, mine: copy(mine), at: was.at, tries: 0 };
    } else out.push({ path: path, before: copy(before === undefined ? null : before), mine: copy(mine), at: at || '', tries: 0 });
    return out;
  }
  /** How long the oldest change has waited, in days (for Home's reminder after 7). */
  function oldestDays(list, today) {
    var ats = (list || []).map(function (x) { return x.at; }).filter(Boolean).sort();
    return ats.length ? Math.floor((Date.parse(String(today).slice(0, 10)) - Date.parse(ats[0].slice(0, 10))) / 86400000) : 0;
  }

  /**
   * About → Speed check: how many reads Firebase charged for one answer to a list this device is listening to (an estimate).
   *   a:    { cache: the answer came from this device's own copy (metadata.fromCache), docs: records in it,
   *           changes: for each changed record, whether it is this device's own unsent change (docChanges → doc.metadata.hasPendingWrites),
   *                    or null for a single document, pending: that document is this device's own unsent change }
   *   st:   this list's memory ({} for a new listener).  full: Firebase sends the whole list when it starts listening (this
   *         device was away more than 30 minutes).  now: the time in ms.
   * Firebase charges a whole list once when a listener starts after a long break, however it reaches the screen. With an offline
   * copy the screen first gets the copy (free) and then the database's answer, which lists every record that differs from the copy
   * – after records were re-stamped, every record. Counting both made lists look twice their size (1 Dec 2026: pickNames 2,034 of
   * 1,017). So: the whole list once, at its first answer; the database's catching-up answer within 2 minutes after a copy is part
   * of that; later, only records changed by the database (this device's own unsent changes and answers from the copy are free).
   */
  function cost(a, st, full, now) {
    a = a || {};
    if (!st.seen) {
      st.seen = true;
      if (!full) return 0;   // back within 30 minutes: Firebase resumes and sends only what changed (counted when it arrives)
      if (a.cache) st.owe = now;
      return Math.max(1, a.docs || 0);   // an empty list still costs one read
    }
    if (a.cache) return 0;
    var n = a.changes ? a.changes.filter(function (mine) { return !mine; }).length : (a.pending ? 0 : 1);
    if (st.owe) { var catching = now - st.owe < 120000; st.owe = 0; if (catching) return 0; }
    return n;
  }

  return { WAIT: WAIT, WHAT: WHAT, SKIP: SKIP, mayWait: mayWait, collectionOf: collectionOf, what: what,
    same: same, changes: changes, merge: merge, resolve: resolve, add: add, oldestDays: oldestDays, cost: cost };
})();
if (typeof module !== 'undefined') module.exports = Offline;
