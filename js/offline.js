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

  /** The everyday things that may be changed offline (stage 1, decided 1 Dec 2026; made tighter 25 Dec 2026, step O2). 'own': only the person's own record. */
  var WAIT = {
    assignments: 'answer', // a person's own answer to a schedule, taking someone's place, "I've practised it" – never a change of the roster (myAnswer)
    blockouts: 'any',      // away dates
    messages: 'message',   // writing and replying – but not the church office's note about a change that itself needs a signal (WITH_CHANGE)
    declineNotes: 'any',   // why they can't make a turn (goes with the message)
    leaveRequests: 'request', // a person's own leave: asking, changing, cancelling – never approving or declining (myLeave)
    eventSignups: 'any',   // signing up for an event
    people: 'own', details: 'own', directory: 'own', contacts: 'own',   // Me: a person's own details (and what follows from them)
    pettyEntries: 'spend', // a petty cash spend of one's own: filling it in, cash taken, sending it with its slip (it waits as a whole)
    pushTo: 'own',         // phone notifications: a person's own devices and switches (the change itself waits, not the record; Store pushChange)
    visits: 'any'          // recording a pastoral visit (it waits whole, with its note; Store.visitSave)
  };
  /** Records that aren't saved by themselves but follow from one that waits: the names from a person's own details, and the away dates of leave
   *  approved at once. Every other record needs a signal: rides() is asked for each write made offline (js/store.js write, del, patch). */
  var RIDES = { names: 'own', pickNames: 'own', away: 'any' };
  /** What must never wait on a device (docs/OFFLINE-SAVING-PLAN.md "What never waits"): what two people decide, what is counted, who may see
   *  what, and what must not sit on a phone. Only here to be tested: none of these may be put in WAIT or RIDES (tests/offline.test.js). */
  var NEVER = ['songs', 'services', 'rosterPeriods', 'rosterConfig', 'teams', 'positions', 'skills', 'groups', 'apart', 'crews', 'teamPools', 'serveOffers',
    'pettyTins', 'pettyMonths', 'consents', 'dsr', 'detailChanges', 'families', 'guardians', 'noCollect', 'mailOut', 'mailRoll',
    'roles', 'invites', 'settings', 'leave', 'leaveAdjustments', 'books', 'loans', 'archive', 'partnerApps', 'notes', 'officeNotes', 'medical', 'idNumbers'];
  /** Messages the app writes for the church office beside a change of the roster, a service, an offer to serve or an ask for days away. The change
   *  is refused with no signal, so they are too: nobody is told "you're no longer needed" for a place that is still theirs. */
  var WITH_CHANGE = ['ask', 'off', 'cancelled', 'back', 'offer', 'awayask'];
  /** The petty cash statuses a spender may leave a spend in while offline (approving, paying back and voiding need a connection). */
  var PETTY_OWN = ['draft', 'cash-out', 'waiting', 'sent-back'];
  /** What a waiting change is about, for the person to read (translated where shown). */
  var WHAT = { assignments: TX('A scheduled position'), blockouts: TX('Away dates'), messages: TX('A message'), declineNotes: TX('A message'), leaveRequests: TX('A leave request'), away: TX('Away dates'),
    eventSignups: TX('An event sign-up'), pettyEntries: TX('A petty cash spend'), visits: TX('A visit'), people: TX('Your details'), details: TX('Your details'), directory: TX('Your details'), contacts: TX('Your details'), pushTo: TX('Your details') };
  /** Boxes never shown or compared (worked out again on each phone, or only bookkeeping). */
  var SKIP = ['updatedAt', 'createdAt', 'inDirectory', 'nameOnly', 'deliveredBy', 'readBy'];

  /**
   * May this change wait while offline? c: the collection, obj: the record as it is being saved (gone: true – it is being deleted), me: the
   * person's id (and others on their sign-in), before: the record as last seen from the database (null: new, or not known here).
   */
  function mayWait(c, obj, me, before, gone) {
    var how = WAIT[c]; if (!how || !Object.prototype.hasOwnProperty.call(WAIT, c)) return false;
    var ids = [].concat(me || []).filter(Boolean), mine = function (id) { return !!id && ids.indexOf(id) >= 0; };
    if (how === 'any') return true;
    if (how === 'message') return !obj || WITH_CHANGE.indexOf(obj.roster) < 0;
    if (how === 'spend') return !!obj && obj.type === 'spend' && PETTY_OWN.indexOf(obj.status) >= 0 && mine(obj.by);
    if (how === 'answer') return !!obj && !gone && myAnswer(obj, before, mine);
    if (how === 'request') return !!obj && !gone && myLeave(obj, before, mine);
    return mine(obj && (BY_ID[c] ? obj.id : obj.personId));
  }
  var BY_ID = { people: 1, details: 1, directory: 1, contacts: 1, names: 1, pickNames: 1, pushTo: 1 };   // records named after the person they are about
  /** A person's own answer: the place is theirs, or (saying yes to an ask) becomes theirs, accepted; it is still the same place at the same service. */
  function myAnswer(obj, before, mine) {
    if (!mine(obj.personId)) return false;
    if (before && (before.serviceId !== obj.serviceId || before.positionId !== obj.positionId)) return false;
    return !!before && mine(before.personId) || obj.status === 'accepted';
  }
  /** A person's own leave, and nobody has just decided it (leave of a kind that needs no approval is approved as it is asked for). */
  function myLeave(obj, before, mine) {
    if (!mine(obj.staffId) || (before && !mine(before.staffId))) return false;
    return !before || !obj.decidedBy || obj.decidedBy === before.decidedBy;
  }
  /** Does saving someone's card also change who may sign in, and as whom (roles/{email})? For whoever keeps the access list (Store waits). */
  function signInMoves(before, obj) {
    return ['email', 'appRole', 'active', 'reviewLangs', 'firstName', 'lastName'].some(function (k) { return !same((before || {})[k], (obj || {})[k]); });
  }
  /** May this record go on the waiting list at all: a kind that waits, or one that follows from it? id, me: of the kinds that are only ever a person's
   *  own, only their own. */
  function rides(c, id, me) {
    var has = function (o) { return Object.prototype.hasOwnProperty.call(o, c); }, how = has(WAIT) ? WAIT[c] : has(RIDES) ? RIDES[c] : '';
    return !!how && (how !== 'own' || id === undefined || [].concat(me || []).indexOf(id) >= 0);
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
  // [{ path, before, mine, at, tries, error, id }] – one per record: a second change to a waiting record replaces `mine`, keeping the
  // first `before` (what the database had when the person first changed it offline). `id` is new with every change the person makes (idOf).
  // The list on the device is shared by every open tab of this sign-in: each change to it is one of the small operations below, made on
  // the list as the device holds it at that moment (js/store.js outChange). Each returns a new list, or the very same one when there was
  // nothing to do. While a tab sends an entry, the entry carries that tab's claim: `tab` (which) and `until` (when it runs out, in ms).
  var CLAIM_MS = 60000;
  function find(list, path) { return (list || []).filter(function (x) { return x.path === path; })[0] || null; }
  function without(x, keys) { var o = Object.assign({}, x); keys.forEach(function (k) { delete o[k]; }); return o; }
  function swap(list, was, x) { return list.map(function (o) { return o === was ? x : o; }); }
  /** Do two entries hold the same change (whatever their claim, error or `before`)? */
  function sameWait(a, b) {
    return ['mine', 'slip', 'hadSlip', 'ops', 'push'].every(function (k) { return a[k] === b[k] || canon(a[k]) === canon(b[k]); });
  }
  /** Which change is this? An entry sent already is known again by it, whatever a tab that saw it too late writes back (js/store.js outGhost); a
   *  change made afterwards has another, even if it says the same. An entry an older version of the app left waiting has none: a short hash of what it
   *  holds, and when. The tabs tell each other these ids, so never the content itself. */
  function idOf(x) { return x.id || brief(canon([x.path, x.at, x.mine, x.slip, x.hadSlip, x.ops, x.push])); }
  /** A short hash of a text (53 bits, cyrb53): to tell things apart without saying what they are. Not a secret: never use it to protect anything. */
  function brief(text) {
    var a = 0xdeadbeef, b = 0x41c6ce57, s = String(text), i, c;
    for (i = 0; i < s.length; i++) { c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return 'h' + (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
  }
  function add(list, path, before, mine, at, id) {
    var out = (list || []).slice(), i = -1;
    out.forEach(function (x, n) { if (x.path === path) i = n; });
    if (i >= 0) {
      var was = out[i];
      // Made and thrown away offline: nothing to send – unless a tab is sending it just now: then it stays, so that it is deleted again (takeOut)
      if (was.before === null && mine === null && !was.tab) { out.splice(i, 1); return out; }
      out[i] = claimOf(was, { path: path, before: was.before, mine: copy(mine), at: was.at, tries: 0, id: id });
    } else out.push({ path: path, before: copy(before === undefined ? null : before), mine: copy(mine), at: at || '', tries: 0, id: id });
    return out;
  }
  /** x with the claim that `was` carries (the tab that is sending the older version still is). */
  function claimOf(was, x) { if (was && was.tab) { x.tab = was.tab; x.until = was.until; } return x; }
  /** A whole entry (a petty cash spend, a pastoral visit) in place of the one for the same record, at the end of the list. */
  function replace(list, item) {
    return (list || []).filter(function (x) { return x.path !== item.path; }).concat([claimOf(find(list, item.path), Object.assign({}, item))]);
  }
  /**
   * Take an entry out. sent: the entry as it was sent (left out: whatever it holds, for "Throw away"). When the person changed the record
   * again meanwhile, in any tab, the entry stays with the newer change, and what was just sent becomes its `before`: the person's own
   * version, not the merged record, so that somebody else's boxes, which the person never saw, don't look like changes of theirs.
   */
  function takeOut(list, path, sent) {
    var x = find(list, path); if (!x) return list;
    if (!sent || sameWait(x, sent)) return list.filter(function (o) { return o !== x; });
    var o = without(x, ['tab', 'until', 'error', 'reason', 'clash']);
    if (!x.ops && !x.push) o.before = copy(sent.mine === undefined ? null : sent.mine);
    return swap(list, x, o);
  }
  /**
   * Note something on an entry: { error, reason, clash, tries } (a pastoral visit: ops and alt too, for its next Care Group). sent: the
   * entry this is about; when the person changed the record again meanwhile, it isn't about the newer change, which is left to be sent.
   * Refused, and new and thrown away meanwhile: it never reached the database, so there is nothing left to do.
   */
  function mark(list, path, boxes, sent) {
    var x = find(list, path); if (!x || (sent && !sameWait(x, sent))) return list;
    if (boxes.error && x.before === null && x.mine === null) return list.filter(function (o) { return o !== x; });
    return swap(list, x, Object.assign({}, x, copy(boxes)));
  }
  /** Is this entry claimed, now? (One that ends more than a minute from now was made before the device's clock was put back: run out.) */
  function claimed(x, now) { return !!x && !!x.tab && x.until > now && x.until - now <= CLAIM_MS; }
  function holds(x, tab, now) { return claimed(x, now) && x.tab === tab; }
  function taken(x, tab, now) { return claimed(x, now) && x.tab !== tab; }
  /** A tab claims an entry for a minute, or renews its claim → { list, ok }. ok false: not yours (another tab's claim is alive, or it is gone). */
  function claim(list, path, tab, now) {
    var x = find(list, path);
    if (!x || taken(x, tab, now)) return { list: list, ok: false };
    return { list: swap(list, x, Object.assign({}, x, { tab: tab, until: now + CLAIM_MS })), ok: true };
  }
  /** Let go of an entry – only by the tab whose claim it carries. */
  function release(list, path, tab) {
    var x = find(list, path);
    return x && x.tab === tab ? swap(list, x, without(x, ['tab', 'until'])) : list;
  }
  /** How long the oldest change has waited, in days (for Home's reminder after 7). */
  function oldestDays(list, today) {
    var ats = (list || []).map(function (x) { return x.at; }).filter(Boolean).sort();
    return ats.length ? Math.floor((Date.parse(String(today).slice(0, 10)) - Date.parse(ats[0].slice(0, 10))) / 86400000) : 0;
  }

  /* ---------- a correction noted with no signal (step O3b; js/people/contact-note.js; Store.contactNote…) ----------
   * An Administrator or a Pastor types someone else's new number where there is no signal. That is a note, not a change: it never goes on the
   * list above. It is kept apart, on this device, until the person taps Save with a signal; then the ordinary save runs.
   * A note: { id: the person's record, at: when typed (ms), boxes: { box: what was typed }, was: { box: what this device showed then } }.
   * Never a name in it, never another box than these six, and never an emptied one. */
  var NOTE_CARD = ['preferredName', 'mobile'], NOTE_HOME = ['street', 'street2', 'city', 'postcode'], NOTE_BOXES = NOTE_CARD.concat(NOTE_HOME), NOTE_DAYS = 30;
  function trimmed(v) { return String(v === undefined || v === null ? '' : v).trim(); }
  /** One of the six boxes of a person, as text ('' when it isn't filled in). */
  function noteBox(p, box) { return trimmed(NOTE_HOME.indexOf(box) >= 0 ? ((p || {}).address || {})[box] : (p || {})[box]); }
  /** The note for what was typed ({ box: text }), or null when nothing in it is new. A mobile number needs three digits in a row, as in Edit details. */
  function noteOf(person, typed, at) {
    if (!person || !person.id) return null;
    var n = { id: person.id, at: at, boxes: {}, was: {} };
    NOTE_BOXES.forEach(function (b) {
      var v = trimmed((typed || {})[b]), was = noteBox(person, b);
      if (!v || v === was || (b === 'mobile' && !/\d{3}/.test(v))) return;
      n.boxes[b] = v; n.was[b] = was;
    });
    return Object.keys(n.boxes).length ? n : null;
  }
  /** Typed more than 30 days ago (a note that doesn't say when counts as old). */
  function noteOld(note, now) { return !(note && now - note.at <= NOTE_DAYS * 864e5); }
  /** What has become of the person: 'gone', 'merged', 'died', 'bin', 'left', or '' (nothing). In the Bin comes before left: someone there is always marked as left too. */
  function noteState(card) {
    if (!card || card.category === 'Deleted') return 'gone';
    if (card.mergedInto) return 'merged';
    if (card.deceased || card.deceasedAt || card.category === 'Deceased') return 'died';
    return card.binnedAt ? 'bin' : card.active === false ? 'left' : '';
  }
  /** The boxes of a note, only the six, in their order. */
  function noteBoxes(note) { return NOTE_BOXES.filter(function (b) { return !!trimmed(((note || {}).boxes || {})[b]); }); }
  /** Each box against the person as just read: [{ box, how: 'save' (nobody touched it) | 'done' (it is what was typed already) | 'ask', now, typed }]. */
  function notePlan(note, person) {
    return noteBoxes(note).map(function (b) {
      var is = noteBox(person, b), typed = trimmed(note.boxes[b]);
      return { box: b, how: is === typed ? 'done' : is === trimmed((note.was || {})[b]) ? 'save' : 'ask', now: is, typed: typed };
    });
  }
  /** Will a box be laid on? choices: { box: 'keep' | 'use' }; only 'keep' leaves it as it is. */
  function noteLays(person, note, choices) { return noteBoxes(note).filter(function (b) { return (choices || {})[b] !== 'keep' && noteBox(person, b) !== trimmed(note.boxes[b]); }); }
  /** Does the map spot of the old address go: another street or town, and there is one? */
  function noteSpot(person, note, choices) {
    var a = (person || {}).address || {};
    return (!empty(a.lat) || !empty(a.lng)) && noteLays(person, note, choices).some(function (b) { return b === 'street' || b === 'city'; });
  }
  /** A copy of the person with the note's boxes on it (those not kept as they are); every other box as it was, except the map spot (noteSpot)
   *  and, when a mobile number is laid on, the “Mobile not known” tick. */
  function noteOnto(person, note, choices) {
    var p = copy(person), lay = noteLays(person, note, choices), spot = noteSpot(person, note, choices);
    lay.forEach(function (b) {
      if (NOTE_HOME.indexOf(b) < 0) p[b] = trimmed(note.boxes[b]);
      else { p.address = p.address || {}; p.address[b] = trimmed(note.boxes[b]); }
    });
    if (spot) { delete p.address.lat; delete p.address.lng; }
    if (lay.indexOf('mobile') >= 0) delete p.mobileUnknown;   // “Mobile not known” is no longer true (as in Edit details)
    return p;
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

  return {
    NOTE_BOXES: NOTE_BOXES, NOTE_DAYS: NOTE_DAYS, noteBox: noteBox, noteOf: noteOf, noteOld: noteOld, noteState: noteState, notePlan: notePlan, noteLays: noteLays, noteOnto: noteOnto, noteSpot: noteSpot,
    WAIT: WAIT, RIDES: RIDES, NEVER: NEVER, WHAT: WHAT, SKIP: SKIP, mayWait: mayWait, rides: rides, signInMoves: signInMoves, collectionOf: collectionOf, what: what,
    same: same, changes: changes, merge: merge, resolve: resolve, add: add, replace: replace, takeOut: takeOut, mark: mark, claim: claim, release: release,
    find: find, sameWait: sameWait, idOf: idOf, brief: brief, holds: holds, taken: taken, CLAIM_MS: CLAIM_MS, oldestDays: oldestDays, cost: cost };
})();
if (typeof module !== 'undefined') module.exports = Offline;
