/*
 * Church & Trellis – data layer. All data goes through Store; modules never touch the browser storage or Firebase directly.
 * Reads come from an in-memory copy (fast, synchronous); writes update the copy at once and are saved in the background.
 *
 * Two modes, same interface:
 *  - Demo: made-up people, saved in this browser. Used when js/firebase-config.js is empty, or with ?demo in the address.
 *  - Live: the church's Firebase project (Firestore in Johannesburg). Sign-in with Google or an email link.
 *
 * In live mode one "person" is stored as several documents, so the database's security rules (firestore.rules)
 * can protect each part separately (POPIA):
 *   people/{id}     name, family and contact details          details/{id}  birthday, key dates, staff details
 *   medical/{id}    children's medical notes (kids only)      directory/{id} name + phone, only with directory consent
 *   notes/{personId} pastoral notes for one person (pastors only)
 *   officeNotes/{personId} church office notes (Administrators and Pastors)   idNumbers/{personId} ID number (Administrators only)
 * Leave is stored as leave/config + leaveRequests + leaveAdjustments, plus away/{id} (approved dates only, for rosters).
 * Store puts these back together, so the modules see exactly the same shapes as in the demo.
 */
var Store = (function () {
  'use strict';
  var KEY = 'church_hub_demo_v1';
  var COLLECTIONS = ['people', 'families', 'consents', 'notes', 'teams', 'positions', 'skills', 'services', 'assignments',
    'groups', 'apart', 'customGroups', 'applicationDocuments', 'blockouts', 'dsr', 'breaches', 'audit', 'elvantoSync', 'robotStatus', 'guardians', 'noCollect', 'serveOffers', 'serveStops', 'serveSwaps', 'awayAsks', 'crews', 'rosterPeriods', 'teamPools', 'declineNotes', 'officeNotes', 'elvantoFound', 'careGroups', 'careShare', 'words', 'wordIdeas', 'detailChanges', 'emailPrompts', 'messages', 'msgGroups', 'partnerApps', 'leaderBodies', 'archive', 'books', 'loans', 'libraryDuplicateIgnores', 'libraryChecks', 'bookReviews', 'libraryStats', 'board', 'market', 'marketPhotos', 'studies', 'events', 'eventSignups', 'appUse', 'history', 'pettyTins', 'pettyEntries', 'pettyMonths', 'pettyNames', 'remindPrefs', 'lifeAsks',
    'care', 'careIll', 'careDue', 'visits', 'visitNotes', 'careNeeds', 'careRefs', 'careFlags', 'careReturns', 'careTeam', 'careRounds', 'careMonth', 'careStats', 'visitPlaces', 'careTally', 'leaveCheck',
    'songs',   // the song library's pages: the demo's only (live: asked for by songsOpen, kept in Live)
    'mailOut', 'mailTo', 'mailRoll'];   // email to a group; mailTo and mailRoll: the demo's only (live: fetched when needed, never kept here)
  var listeners = [], remoteListeners = [], errorListeners = [], leaveHooks = [], user = null, demoFiles = {};
  var leaveSnap = {};   // each leave request as last saved, to tell what changed
  /** "View as": an Administrator looking at Church & Trellis as another role would see it. Nothing is saved while it is on. */
  var previewRole = '', previewCare = '', previewLib = false, PREVIEW_MSG = 'You’re only viewing Church & Trellis as another role – nothing is saved. Switch back to Administrator to make changes.';
  function previewing() { if (!previewRole) return false; tell(PREVIEW_MSG); return true; }
  function tell(msg) { errorListeners.forEach(function (fn) { try { fn(msg); } catch (x) { console.error(x); } }); }
  /** No internet (live mode): Church & Trellis shows the copy kept on this device and is view-only – nothing can be changed,
   *  so nobody's change waits on a phone and later overwrites someone else's. The demo keeps working as normal. */
  var OFFLINE_MSG = 'You’re offline – Church & Trellis is view-only until you’re back online.', toldOffline = 0;
  var OFFLINE_ONE = 'You’re offline – this can only be changed once you’re back online.';   // what js/app.js says for OFFLINE_MSG where changes may wait
  /** The church's free daily allowance of the database is used up (roadmap 031). {time}: when it starts again, in this device's
   *  own time (Store.quotaReset()). The screens show it in the person's language (js/app.js). Wording to be confirmed by the owner. */
  var QUOTA_MSG = 'Church & Trellis has used today’s free data allowance. It starts again at about {time}. Nothing is lost.';
  function offline() { return LIVE && typeof navigator !== 'undefined' && navigator.onLine === false; }
  /** Saving isn't possible now (viewing as another role, or offline): says why (offline: noSignal). */
  function blocked(c, obj, gone) {   // c, obj: the record as it is being saved; gone: it is being deleted
    if (previewing()) return true;
    if (LIVE && Live.quotaView()) { tell(QUOTA_MSG.replace('{time}', Live.quotaReset())); return true; }   // opened from this device's copy: the day's allowance is used up
    if (!offline()) return false;
    if (c && LIVE && Live.waits(c, obj, gone)) return false;   // offline, but this change may wait (js/offline.js; docs/OFFLINE-SAVING-PLAN.md)
    noSignal(c === 'serveSwaps');
    return true;
  }
  /** No signal, and this needs one. Said at once (a window that saves as you go then stays open) and, once for each tap, again at its very end: a screen's
   *  own "Added" or "Saved", said in the same tap, must not be the last word about something that was not saved.
   *  beside: only the request that goes with a person's own answer about a place (serveSwaps). The answer itself waits and will be sent, so then the
   *  screen's own words stand. */
  function noSignal(beside) {
    if (!beside) offlineSure = true;
    if (toldOffline) return;
    var had = keptNow;
    toldOffline = setTimeout(function () { var say = offlineSure || !(had || keptNow); toldOffline = 0; offlineSure = false; if (say) tell(OFFLINE_MSG); }, 0);
    tell(OFFLINE_MSG);
  }
  /** No signal, and somebody was asked to take a place (serveSwaps, which never waits): what can't be done to the request takes its message with it, or
   *  someone would later get "Can you take my place?", "A place is needed" or "… can't take your place" beside a request that says otherwise. True: this
   *  save is dropped without a word – such a message, and the move the app tries by itself when nobody answered in time (moveDue, js/mod-rosters.js:
   *  the request is known by its mode, and the person asked isn't this one). A person's own no is still told that it needs a signal (blocked).
   *  A new request, made with "I can't make it" (askTeam, startChain): that answer waits, the asking is not done, and that is said last, over the screen's
   *  own "we've asked …". (Not on a shared computer, where nothing waits: blocked says so.) */
  var placeNo = {}, ASK_LATER = 'You’re offline, so nobody has been asked to take your place. Your answer is kept, and goes to your leader when you’re back online.';
  function askStays(c, obj) {
    if (c === 'messages') return (obj.roster === 'cover' || obj.roster === 'needed') && (obj.turns || []).some(function (id) { return placeNo[id]; });
    if (c !== 'serveSwaps' || previewRole || !obj.id) return false;
    var was = get(c, obj.id), open = !!was && was.status === 'asked', moves = open && was.mode === 'next' && obj.mode === 'next' && (obj.status === 'asked' || obj.status === 'needed');
    var asks = !moves && obj.status === 'asked' && same((was || {}).nos || [], obj.nos || []);   // not: "not me", beside the others who can't (nos)
    if (!moves && !asks && !(open && obj.status === 'declined')) return false;   // yes, or "can come after all": the answer itself waits, and the request follows it (Live askFollows)
    placeNo[obj.id] = 1; setTimeout(function () { delete placeNo[obj.id]; }, 0);   // for this same moment only
    if (asks && keptNow) { setTimeout(function () { tell(say(ASK_LATER)); }, 0); return true; }
    return moves && myIds().indexOf(was.toId) < 0;
  }
  var offlineSure = false, keptNow = false;   // keptNow: something the person did in this same tap is on the waiting list
  function keptOne() { keptNow = true; setTimeout(function () { keptNow = false; }, 0); }

  var cfg = (typeof window !== 'undefined' && window.CHURCH_HUB_FIREBASE) || {};
  var LIVE = !!(cfg.apiKey && cfg.projectId) && !/[?&]demo(=|&|$)/.test(location.search);
  /** What this device keeps for one church carries its project id (js/church.js Church.key; Gemini review 2026-12-19, item 1), so two
   *  churches signed in on one browser with the same email never share waiting changes, sync cursors or the rest. The demo keeps
   *  today's names. Names from before this are moved first, before anything reads them – only for the church they belong to. */
  var HERE = LIVE && typeof Church !== 'undefined' && Church.validId(cfg.projectId) ? cfg.projectId : '';
  function here(base) { return HERE ? Church.key(base, HERE) : base; }
  if (HERE) { try { Church.moveOldKeys(localStorage, HERE, typeof window !== 'undefined' ? window.CHURCH_HUB_CHURCH : null); } catch (e) { /* private window */ } }

  /** A new record's id: letters for what it is, the time, and 10 random letters or digits. It was 4 until 29 Dec 2026, and "Keep these" makes up to 10
   *  scheduled positions in one millisecond: two of them could get the same id, and the second was then written over the first. Never the same id
   *  twice in one tab, whatever the random source gives. At most 21 characters for most lists: the rules take 40 where one record names another. */
  var ABC = '0123456789abcdefghijklmnopqrstuvwxyz', uidsGiven = {};
  function uid(prefix) {
    var head = (prefix || 'x') + Date.now().toString(36), r = [], i, c = typeof crypto !== 'undefined' && crypto.getRandomValues ? crypto : null;
    if (c) { c = c.getRandomValues(new Uint32Array(10)); for (i = 0; i < 10; i++) r.push(c[i] % 36); }
    else for (i = 0; i < 10; i++) r.push(Math.floor(Math.random() * 36));
    var id = function () { return head + r.map(function (n) { return ABC.charAt(n); }).join(''); };
    while (uidsGiven[id()]) { for (i = 9; i >= 0 && ++r[i] > 35; i--) r[i] = 0; }   // given already: the next one along
    uidsGiven[id()] = 1; return id();
  }
  function now() { return new Date().toISOString().slice(0, 16).replace('T', ' '); }
  function copy(x) { return x === undefined ? undefined : JSON.parse(JSON.stringify(x)); }
  function canon(x) {                    // JSON with sorted keys, so { a, b } equals { b, a }
    if (Array.isArray(x)) return '[' + x.map(canon).join(',') + ']';
    if (x && typeof x === 'object') return '{' + Object.keys(x).sort().filter(function (k) { return x[k] !== undefined; }).map(function (k) { return JSON.stringify(k) + ':' + canon(x[k]); }).join(',') + '}';
    return JSON.stringify(x === undefined ? null : x);
  }
  function same(a, b) { return canon(a) === canon(b); }
  function blank() { var d = { version: 1, settings: null, brochures: {}, leave: null }; COLLECTIONS.forEach(function (c) { d[c] = []; }); return d; }
  var db = LIVE ? blank() : null;

  /* ================= shared interface ================= */
  function save() { if (!LIVE) { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { /* private window: keep in memory */ } } }

  /** The demo keeps its own copy in this browser. It is made afresh when asked (`fresh`: ?demo=fresh, the website's button) or when
   *  the sample data has changed since the copy was made (`mark`). Says true when an older copy was replaced for that reason. */
  function load(sampleFactory, mark, fresh) {
    try { db = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { db = null; }
    var outdated = !!(db && db.version && mark && db.sampleMark !== mark);
    if (!db || !db.version || fresh || outdated) { db = sampleFactory(); db.sampleMark = mark || ''; save(); }
    COLLECTIONS.forEach(function (c) { if (!db[c]) db[c] = []; });
    db.brochures = db.brochures || (db.settings && db.settings.brochures) || {};
    if (db.settings) delete db.settings.brochures;
    snapLeave(); rev++;
    save(); rememberAll();
    return outdated && !fresh;
  }
  function reset(sampleFactory) { if (LIVE) return; clearTried = {}; var mark = db && db.sampleMark; db = sampleFactory(); db.sampleMark = mark || ''; COLLECTIONS.forEach(function (c) { if (!db[c]) db[c] = []; }); snapLeave(); rememberAll(); lateWipe('demo'); noteWipe('demo'); contactNoteWipe('demo'); save(); changed(); }
  function snapLeave() { leaveSnap = {}; ((db && db.leave && db.leave.requests) || []).forEach(function (r) { if (!r.synthetic) leaveSnap[r.id] = JSON.stringify(r); }); }

  function all(c) { return (db && db[c]) || []; }
  /** Care groups and life groups (Bible studies, midweek groups) are kept together in careGroups – a life group has
   *  type 'life' – but handed out as two lists, so each page sees only its own kind; their cards likewise (careShare / lifeShare). */
  var KIND = { careGroups: ['careGroups', false], lifeGroups: ['careGroups', true], careShare: ['careShare', false], lifeShare: ['careShare', true] };
  function isLife(g) { return !!g && g.type === 'life'; }
  function lifeIds() { var m = {}; all('careGroups').forEach(function (g) { if (isLife(g)) m[g.id] = 1; }); return m; }
  function real(c) { return KIND[c] ? KIND[c][0] : c; }
  function archiveWho() {
    var ids = user ? [user.id] : [];
    if (LIVE && Live && Live.household) Live.household().forEach(function (h) { if (h.personId && ids.indexOf(h.personId) < 0) ids.push(h.personId); });
    var bodies = all('leaderBodies').filter(function (b) { return (b.memberIds || []).some(function (pid) { return ids.indexOf(pid) >= 0; }); });
    return { admin: isAdmin(), council: !previewRole && bodies.some(function (b) { return /council/i.test(b.name || ''); }),
      pastor: !previewRole && !!user && user.appRole === 'pastor', senior: !previewRole && !!user && user.appRole === 'pastor' && !!db.settings && db.settings.seniorPastorId === user.id,
      ids: ids, bodies: bodies.map(function (b) { return b.id; }) };
  }
  function archiveSees(record) {
    return !previewRole && !!record && typeof Archive !== 'undefined' && Archive.sees(record, archiveWho());
  }
  function archiveCanManage() {
    var who = archiveWho();
    return !!(who.admin || who.council);
  }
  function list(c) {
    if (c === 'archive') return all(c).filter(archiveSees);
    if (c === 'messages') return messagesNow();   // with the notes this phone works out (workedOut)
    if (c === 'groups') return groupsNow();       // with the Keep apart groups, for the church office only
    if (c === 'apart') return rosterOffice() ? all(c) : [];
    if (c === 'positions') return Serving.orderPositions(all(c));   // each department's in the church's order (dragged), on every screen
    if (c === 'mailOut') return mailSends();      // a Roster coordinator: their own only
    if (c === 'mailTo' || c === 'mailRoll' || c === 'songs') return [];   // songs: Store.songs()
    var k = KIND[c]; if (!k) return all(c);
    if (k[0] === 'careGroups') return all('careGroups').filter(function (g) { return isLife(g) === k[1]; });
    var life = lifeIds(); return all('careShare').filter(function (x) { return !!life[x.groupId] === k[1]; });
  }
  /** One record by id. Pages ask for thousands of these (a household, a position, a person), so each collection keeps a
   *  look-up table, made again when the collection's list is replaced or grows; a hit is checked against the list itself. */
  var byIdCache = {};
  function get(c, id) { return c === 'messages' ? getRaw(c, id) || workedGet(id) : getRaw(c, id); }
  /** One stored record (for messages: never a worked-out note). */
  function getRaw(c, id) {
    if (c === 'archive') return all(c).filter(function (r) { return r.id === id && archiveSees(r); })[0] || null;
    if (KIND[c]) return list(c).filter(function (x) { return x.id === id; })[0] || null;   // care / life groups: small lists, split by kind
    if (c === 'groups') return groupNow(id);
    if (c === 'apart' && !rosterOffice()) return null;
    if (c === 'teamPools' && !LIVE) return held(c, id) || demoPool(id);   // a list that was stored is still kept in step, and emptied of someone deleted, by syncPools
    if (/^(mail(Out|To|Roll)|songs)$/.test(c)) return list(c).filter(function (x) { return x.id === id; })[0] || null;
    return held(c, id);
  }
  /** The demo only: a department's list as the church office's app keeps it in a real church (js/mod-rosters.js syncPools), worked out whenever something
   *  changed, for the church office, the Rector and that department's leaders (firestore.rules teamPools). No app is there to keep it in the demo. */
  var pools = { rev: -1 };
  function demoPool(id) {
    var t = held('teams', id), ids = previewRole ? [] : myIds();
    if (!t || t.rosteredBy !== 'leaders' || !(t.leaderIds || []).length) return null;
    if (!rosterOffice() && !Access.leadsTeam(t, ids) && !(ids.length && Access.seesVolunteers(db.settings, user.appRole, user.id))) return null;
    if (pools.rev !== rev) pools = { rev: rev };
    if (!pools[id]) {
      var short = function (p) { var l = (p.lastName || '').trim(); return ((p.preferredName || p.firstName || '').trim() + (l ? ' ' + l.charAt(0) + '.' : '')).trim(); };
      pools[id] = Object.assign({ id: id }, RosterCore.teamPool({ people: all('people'), positions: all('positions'), skills: all('skills'), blockouts: all('blockouts'), groups: all('groups'), staffIds: staffIds(),
        leave: ((db.leave || {}).requests || []).filter(function (r) { return r.status === 'Approved'; }).map(function (r) { return { personId: r.staffId, from: r.start, to: r.end }; }) }, id, RosterCore.churchDay(Date.now()), short));
    }
    return pools[id];
  }
  /** One record this device holds, whoever is asking. */
  function held(c, id) {
    var arr = all(c), ix = byIdCache[c];
    if (!ix || ix.arr !== arr || ix.len !== arr.length) {
      ix = byIdCache[c] = { arr: arr, len: arr.length, at: Object.create(null) };
      for (var i = 0; i < arr.length; i++) if (arr[i] && !(arr[i].id in ix.at)) ix.at[arr[i].id] = i;
    }
    var k = ix.at[id], x = k === undefined ? null : arr[k];
    if (x && x.id === id) return x;
    if (k === undefined && ix.len === arr.length) return null;
    delete byIdCache[c]; return (c === 'archive' ? list(c) : all(c)).filter(function (y) { return y.id === id; })[0] || null;   // the list changed in place: look the slow way, table made afresh next time
  }
  function find(c, fn) { return list(c).filter(fn); }
  /* Roster changes made after publishing that nobody has been told about yet (js/mod-rosters.js: Send updates / Keep quiet). Kept
   * on this device the same way as the changes waiting to send: for one sign-in and person, never on a shared or public computer
   * (in memory only there, as when the browser has no room), and wiped at sign-out (Live outClear). Ids only, never names.
   * Nothing is kept or shown while viewing as another role. Call with a list to save it; always returns what is kept. */
  var LATE_KEY = here('church_hub_late:'), lateHere = {};
  function lateKey() {
    if (!user || previewRole) return '';
    if (!LIVE) return LATE_KEY + 'demo:' + user.id;
    return Live.session() ? LATE_KEY + Live.session().email + ':' + user.id : '';
  }
  function lateOnDevice() { return !(LIVE && Live.sharedComputer()); }
  function rosterLate(list) {
    var k = lateKey(); if (!k) return [];
    if (arguments.length) {
      lateHere[k] = copy(list);
      if (lateOnDevice()) try { if (list.length) localStorage.setItem(k, JSON.stringify(list)); else localStorage.removeItem(k); delete lateHere[k]; } catch (e) { /* no room: this page keeps it */ }
    }
    if (lateHere[k]) return copy(lateHere[k]);
    if (!lateOnDevice()) return [];
    try { return JSON.parse(localStorage.getItem(k) || '[]') || []; } catch (e) { return []; }
  }
  /** Forget them: for one sign-in (email), or all of them. */
  function lateWipe(email) {
    var start = LATE_KEY + (email ? email + ':' : '');
    Object.keys(lateHere).forEach(function (k) { if (k.indexOf(start) === 0) delete lateHere[k]; });
    try { Object.keys(localStorage).forEach(function (k) { if (k.indexOf(start) === 0) localStorage.removeItem(k); }); } catch (e) { /* private window */ }
  }

  /* ---------- a correction of someone else's contact details, noted with no signal (step O3b; rules: js/offline.js "a correction noted";
   * screens: js/people/contact-note.js; docs/OFFLINE-SAVING-PLAN.md) ----------
   * A note is not a change: it is never on the waiting list, in Firestore's queue, the audit log, the version history or a message, and nothing
   * saves it but the person's own tap (contactNoteSave), which runs the ordinary save. It is kept in this browser's storage for one church, one
   * sign-in and one person on it (as rosterLate), for 30 days at most, and read from there afresh every time, so that open tabs agree. Never on a
   * shared or public computer, never in View as, never in memory. No name in it: the screens look the person up. */
  var CONTACT_KEY = here('church_hub_contact:'), contactOld = 0, contactBusy = {};
  function contactKey() { return LIVE && user && Live.session() && lateOnDevice() ? CONTACT_KEY + Live.session().email + ':' + user.id : ''; }
  /** An Administrator or a Pastor themselves (not View as), on a device of their own. */
  function contactStaff() { return !previewRole && !!contactKey() && ['admin', 'pastor'].indexOf(Live.session().role) >= 0; }
  function contactRead() {
    var l = []; try { l = JSON.parse(localStorage.getItem(contactKey()) || '[]'); } catch (e) { l = []; }
    return (Array.isArray(l) ? l : []).filter(function (n) { return n && n.id && n.boxes; });
  }
  /** False: the device had no room, and holds what it held before. */
  function contactWrite(list) {
    try { if (list.length) localStorage.setItem(contactKey(), JSON.stringify(list)); else localStorage.removeItem(contactKey()); return true; } catch (e) { return false; }
  }
  /** May a correction be noted about this person: by staff, about someone who is not on this sign-in, and whose record is an ordinary one? */
  function contactNoteMay(personId) { return contactStaff() && !!personId && myIds().indexOf(personId) < 0 && Offline.noteState(get('people', personId)) === ''; }
  /** This person's notes, oldest first. Those of more than 30 days ago are removed here (contactNoteTold says how many), and all of them when the
   *  person themselves (never judged in View as) is no longer an Administrator or a Pastor. */
  function contactNotes() {
    if (!contactKey() || previewRole) return [];
    if (!contactStaff()) { contactWrite([]); return []; }
    var l = contactRead(), t = Date.now(), keep = l.filter(function (n) { return !Offline.noteOld(n, t); });
    if (keep.length < l.length && contactWrite(keep)) contactOld += l.length - keep.length;
    return keep.filter(function (n) { return myIds().indexOf(n.id) < 0; }).sort(function (a, b) { return a.at - b.at; });
  }
  /** How many were removed for their age since this was last asked. */
  function contactNoteTold() { var n = contactOld; contactOld = 0; return n; }
  /** For the sign-out question: how many would be forgotten. A number only, so also while viewing as another role. */
  function contactNoteCount() { var t = Date.now(); return contactKey() ? contactRead().filter(function (n) { return !Offline.noteOld(n, t); }).length : 0; }
  /** Keep what was typed ({ box: text }, the six boxes). A second note about the same person takes the place of the first, but goes on from what
   *  the first one started from (`was`, `at`). → true: kept; null: nothing to keep (an earlier note goes); false: refused, or no room for it. */
  function contactNoteKeep(personId, typed) {
    if (!contactNoteMay(personId)) return false;
    var l = contactNotes(), first = l.filter(function (n) { return n.id === personId; })[0], rest = contactRead().filter(function (n) { return n.id !== personId; }), from = copy(get('people', personId));
    if (first) Object.keys(first.was || {}).forEach(function (b) { if (b === 'mobile' || b === 'preferredName') from[b] = first.was[b]; else { from.address = from.address || {}; from.address[b] = first.was[b]; } });
    var note = Offline.noteOf(from, typed, first ? first.at : Date.now());
    if (!note) { if (first) contactWrite(rest); return null; }
    return contactWrite(rest.concat([note]));
  }
  function contactNoteDrop(personId) { if (contactStaff()) contactWrite(contactRead().filter(function (n) { return n.id !== personId; })); }
  /** Forget them: of one sign-in (email), about one person (pid: in every sign-in's notes on this device), or all of them. */
  function contactNoteWipe(email, pid) {
    var start = CONTACT_KEY + (email ? email + ':' : ''); if (!pid) contactOld = 0;
    try {
      Object.keys(localStorage).filter(function (k) { return k.indexOf(start) === 0; }).forEach(function (k) {
        var left = []; if (pid) try { left = JSON.parse(localStorage.getItem(k) || '[]').filter(function (n) { return n && n.id !== pid; }); } catch (e) { left = []; }
        localStorage.removeItem(k); if (left.length) localStorage.setItem(k, JSON.stringify(left));
      });
    } catch (e) { /* private window */ }
  }
  /**
   * The person taps Save, online. Two reads: the card and the private part as the database has them now. Then the ordinary save, put('people', …),
   * or nothing. choices: { box: 'keep' | 'use' }, for boxes somebody changed meanwhile; seen: { box: the value
   * they chose against }, so that one changed once more is asked about again. Promise of what happened; the note stays unless it says it went:
   *   { no } refused (said already: no signal, View as, the day's allowance)   { wait } can't be sure just now: try again in a moment (sent: [boxes] – handed over, no answer yet)
   *   { gone } the record is no longer there; the note went   { merged, typed: boxes } joined with another record; the note went   { died }
   *   { ask: [{ box, now, typed }] } changed meanwhile: a choice is needed for each   { same } nothing to save; the note went
   *   { saved: [boxes], spot: the map spot was taken off, state: 'left' | 'bin' | '' } saved; the note went
   */
  function contactNoteSave(personId, choices, seen) {
    if (contactBusy[personId]) return contactBusy[personId];   // a second tap while the first is on its way
    if (blocked()) return Promise.resolve({ no: true });
    var key = contactKey(), find = function () { return contactStaff() && contactKey() === key ? contactNotes().filter(function (n) { return n.id === personId; })[0] : null; };
    if (!find()) return Promise.resolve({ no: true });
    var done = function (out) { contactNoteDrop(personId); return out; };
    var go = Live.personNow(personId).then(function (r) {
      var note = find(); if (!note || blocked()) return { no: true };   // thrown away in another tab, signed out, or the signal went
      var state = Offline.noteState(r.person);
      if (state === 'gone') return done({ gone: true });
      if (state === 'merged') return done({ merged: true, typed: copy(note.boxes) });
      if (state === 'died') return { died: true };
      if (!Live.dirStands()) return { wait: true };   // the save also writes their directory entry, from this device's copy of the consents, the settings …
      var here = copy(get('people', personId)); if (!here || r.behind(here)) return { wait: true };   // the save writes whole records from this device's copy
      var plan = Offline.notePlan(note, r.person), ask = plan.filter(function (x) { return x.how === 'ask' && (['keep', 'use'].indexOf((choices || {})[x.box]) < 0 || (seen && seen[x.box] !== x.now)); });
      if (ask.length) return { ask: ask.map(function (x) { return { box: x.box, now: x.now, typed: x.typed }; }) };
      var lay = Offline.noteLays(here, note, choices), spot = Offline.noteSpot(here, note, choices); if (!lay.length) return done({ same: true });
      var p = Offline.noteOnto(here, note, choices);
      put('people', p, 'Updated details of ' + p.firstName + ' ' + p.lastName);
      return Live.personKept(personId, function (x) { return lay.every(function (b) { return Offline.noteBox(x, b) === Offline.noteBox(p, b); }); }).then(function (ok) {
        if (!ok) return ok === null ? { wait: true, sent: lay } : { no: true };   // null: handed over, no answer yet; false: the database refused it (said already)
        if (find()) contactNoteDrop(personId);
        return { saved: lay, spot: spot, state: state };
      });
    }).catch(function (e) { console.warn('A noted correction was not saved', e && e.code); return { wait: true }; });
    contactBusy[personId] = go; go.then(function () { delete contactBusy[personId]; });
    return go;
  }

  /** Nothing to write now, and nothing to tell anyone either (a view-only preview, offline, or the day's allowance used up). */
  function quietNo() { return previewing() || offline() || (LIVE && Live.quotaView()); }
  function put(c, obj, auditText) {
    if (LIVE && offline() && askStays(c, obj)) return obj;
    if (blocked(real(c), obj)) { if (c === 'assignments' && LIVE && offline()) Live.putBack(c, obj); return obj; }
    if (/^(mail(Out|To|Roll)|songs)$/.test(c)) { tell('That didn’t work – please try again'); return obj; }   // an email to a group is saved with mailQueue or mailOwn, a song with songSave
    if (c === 'apart') { tell('That didn’t work – please try again'); return obj; }   // a Keep apart group is saved as groups, a request with askApart
    if (c === 'groups' && obj && obj.kind !== 'lineup') { if (obj.kind === 'apart' || (obj.id && held('apart', obj.id))) return putApart(obj); togetherReady(obj); }
    if (c === 'archive' && !archiveCanManage()) { tell('Only Administrators and Council members can manage Archive records.'); return obj; }
    if (c === 'archive' && !isAdmin() && (obj.access === 'church' || (obj.id && (get('archive', obj.id) || {}).access === 'church'))) { tell('Only Administrators can share a record with the whole church or change one that is.'); return obj; }
    if (c === 'blockouts' && !awayReady(obj)) { tell('That didn’t work – please try again'); return obj; }
    if (c === 'assignments' && obj && obj.brief) { console.warn('Not saved: a line of a roster page is not the scheduled position itself', obj.id); return obj; }   // it has no answer, and would wipe the one there is
    var brandNew = !obj.id; if (brandNew) obj.id = (c === 'skills' && skillId(obj)) || uid(c.slice(0, 2));
    if (c === 'lifeGroups') obj.type = 'life';
    c = real(c);
    if (c === 'assignments') turnFields(obj, brandNew);
    if (c === 'skills') tidyHere(obj);   // every write of how someone serves goes through Serving.tidy, whichever screen it came from
    if (c === 'people' && !LIVE) employedMark(obj);   // the employed mark follows the staff details in the same save (live: Live.putPerson)
    var arr = all(c), i = arr.findIndex(function (x) { return x.id === obj.id; }), prev = i >= 0 ? copy(arr[i]) : null;
    var was = keepsHistory(c) ? lastSaved(c, obj.id, prev) : null;   // before Live.put, which changes what "the database holds"
    var had = c === 'assignments' && !brandNew ? lastSaved(c, obj.id, prev) : null;
    obj.updatedAt = now();
    if (i >= 0) arr[i] = obj; else { obj.createdAt = obj.createdAt || now(); arr.push(obj); }
    if (LIVE) Live.put(c, obj, prev);
    if (auditText) audit(auditText, c + '/' + obj.id);
    if (keepsHistory(c)) { versioned(c, was, obj); remember(c, obj); }
    if (c === 'skills') dropStops(stopsOf(obj.personId, obj.positionId));   // they serve there again
    if (had && had.personId !== obj.personId) swapsDrop([obj.id]);   // the church office put someone else there: nobody can swap it any more
    save(); changed();
    remindAfter(c, obj, prev, was);
    if (c === 'people') mailGone(was || prev, obj);   // died, left, in the Bin, merged: out of every email to a group that still waits
    if (c === 'consents' && obj.withdrawnAt) mailLinesSoon();
    if (c === 'careGroups' && careOn() && (isAdmin() || isPastor()) && JSON.stringify((prev || {}).leaderIds || []) !== JSON.stringify(obj.leaderIds || [])) setTimeout(careLeadsSync, 0);   // every Care Group leader (Pastoral care)
    if (c === 'careGroups' && (obj.type === 'life' || (prev && prev.type === 'life')) && (isAdmin() || isPastor())) setTimeout(syncLifeList, 0);   // Find a Midweek Group
    return obj;
  }
  function remove(c, id, auditText, off) {   // off: only from takeOff
    if (c === 'messages' && workedGet(id)) { if (!blocked()) noteHide(id); return; }   // a worked-out note isn't stored: hidden on this device
    if (blocked(real(c), get(c, id), true)) return;
    if (c === 'apart' || /^(mail(Out|To|Roll)|songs)$/.test(c)) { tell('That didn’t work – please try again'); return; }
    if (c === 'groups') { var gr = held('groups', id); if (held('apart', id) || (gr && gr.kind === 'apart')) return removeApart(id); if (gr && gr.kind !== 'lineup' && !groupMay(id).remove) return groupNo(groupMay(id).why); }
    if (c === 'archive' && !archiveCanManage()) { tell('Only Administrators and Council members can manage Archive records.'); return; }
    var prev = get(c, id); c = real(c);
    if (c === 'assignments' && prev && prev.brief) { console.warn('Not deleted: a line of a roster page is not the scheduled position itself', id); return; }
    if (c === 'services' && all('assignments').some(function (a) { return a.serviceId === id; })) {   // never leaves turns behind (Undo of a service just added, too)
      removeServices([id]).catch(function () { tell('Couldn’t delete this. Please try again.'); }); return;
    }
    var was = prev && keepsHistory(c) ? lastSaved(c, id, prev) : null;
    db[c] = all(c).filter(function (x) { return x.id !== id; });
    if (was) { versioned(c, was, null); delete shadow[c + '/' + id]; }
    if (LIVE && prev) Live.remove(c, prev, off);
    if (c === 'skills' && prev) takenOffByOffice(prev);
    if (c === 'people' && prev) mailGone(was || prev, null);
    if (off) db.serveStops = all('serveStops').concat([off]);
    if (c === 'archive') delete demoFiles[id];
    if (c === 'messages' && prev && prev.roster === 'declined') {   // why they couldn't make it goes with the message
      db.declineNotes = all('declineNotes').filter(function (n) { return n.id !== id; });
      if (LIVE) Live.dropDeclineNote(id);
    }
    if (auditText) audit(auditText, c + '/' + id);
    if (c === 'assignments') swapsDrop([id]);
    save(); changed();
    if (c === 'blockouts' && prev && prev.personId) { try { syncAwayDates(prev.personId); } catch (e) { console.error('reminders', e); } }   // their dates away, for reminders
    if (c === 'careGroups' && careOn() && (isAdmin() || isPastor())) setTimeout(careLeadsSync, 0);   // every Care Group leader (Pastoral care)
    if (c === 'careGroups' && prev && prev.type === 'life' && (isAdmin() || isPastor())) {   // Find a Midweek Group: the list, and the group's requests go too
      setTimeout(syncLifeList, 0); lifeAsksDrop(function (a) { return a.groupId !== id; });
    }
  }
  /**
   * Service plan (js/mod-order.js Save): only the plan's own boxes go onto the service – order (the items), orderLog, and orderOk when a plan that was
   * sent is emptied; null takes a box away. So a time, a date or a cancellation someone else changed stays, and is never in the way, whether this
   * device has heard of it or not. → Promise of true once the database has it; false when it could not be saved: then nothing here has changed
   * either, and the page keeps the work.
   */
  function planSave(id, boxes, auditText) {
    var cur = held('services', id), who = user && user.id; if (!cur || blocked('services')) return Promise.resolve(false);
    var was = lastSaved('services', id, copy(cur)), put = { updatedAt: now() };
    ['order', 'orderLog', 'orderOk'].forEach(function (k) { if (boxes[k] !== undefined) put[k] = copy(boxes[k]); });
    var onto = function (rec) { rec = copy(rec); Object.keys(put).forEach(function (k) { if (put[k] === null) delete rec[k]; else rec[k] = copy(put[k]); }); return rec; };
    var done = function () {
      if ((user && user.id) !== who) return true;   // signed out meanwhile: it is saved, and nothing more is to be done here
      db.services = all('services').map(function (x) { return x.id === id ? onto(x) : x; });
      versioned('services', was, onto(was)); remember('services', held('services', id));
      if (auditText) audit(auditText, 'services/' + id);
      save(); changed(); return true;
    };
    return LIVE ? Live.planSave(id, put).then(done, function (e) { console.warn('Service plan not saved', e && e.code); return false; }) : Promise.resolve(done());
  }
  /* ---------- rosters: drafts, publishing and team leaders (docs/ROSTERING-PLAN.md; rules: js/roster.js, js/access.js, firestore.rules) ----------
   * A turn (assignments) is a draft or published; a month (rosterPeriods/{yyyy-mm}) is draft, ready or published, and published when
   * it has no record. Nothing can be a draft until an Administrator has prepared the existing rosters once (backfillAssignmentState):
   * until then everything works as before, whichever of the rules or the app arrives first. */
  function rosterConfig() { return Object.assign({ allowLeaderPostPublishEdits: false, draftsOn: false }, (db && db.rosterConfig) || {}); }
  /** The signed-in person's ids (the others too, when several people share one sign-in – as the rules see it). */
  function myIds() {
    var ids = user ? [user.id] : [];
    if (LIVE && Live.session()) [Live.session().personId].concat(Live.household().map(function (h) { return h.personId; })).forEach(function (x) { if (x && ids.indexOf(x) < 0) ids.push(x); });
    return ids;
  }
  /** Administrators, Roster coordinators and Pastors with the "rosters" tick (firestore.rules rosterer()). */
  function rosterOffice() {
    if (previewRole || !user) return false;
    if (LIVE) return Live.rosterer();
    return user.appRole === 'admin' || user.appRole === 'rosters' || (user.appRole === 'pastor' && Access.pastorTicks(db.settings, user.id).indexOf('rosters') >= 0);
  }
  /* ---------- who could step in for a scheduled position (standIns/{its id}: { ids, names, date, updatedAt }) ----------
   * Noted by the church office's app when it tells or reminds someone (js/mod-rosters.js noteStandIns), and opened only by the person who has that place now,
   * one at a time, when they say they can't make it. Nobody listens to it: it is in no question of plan() and in none of the lists above, so that no phone
   * ever downloads it with the roster. A place told before 29 Dec 2026 may still carry its list itself (cover, coverNames); that list counts, as in
   * firestore.rules (free). Never put a list back on a place. */
  var STANDIN_WAIT = 6000, STANDIN_DAYS = 7, standInDemoTidy = false;
  /** Who could step in for this place: a promise of { ids, names }, or null (nobody noted, not theirs to see, no signal, no answer in time, "View as"). */
  function standIn(id) {
    var a = get('assignments', id), none = Promise.resolve(null); if (!a) return none;
    if ((a.cover || []).length) return Promise.resolve({ ids: a.cover.slice(), names: (a.coverNames || []).slice() });
    if (previewRole || !user || offline() || (LIVE && Live.quotaView())) return none;
    var read = function (x) { return x && Array.isArray(x.ids) ? { ids: x.ids.slice(), names: Array.isArray(x.names) ? x.names.slice() : [] } : null; };
    if (!LIVE) return Promise.resolve(rosterOffice() || myIds().indexOf(a.personId) >= 0 ? read((db.standIns || []).filter(function (x) { return x.id === id; })[0]) : null);
    return new Promise(function (done) {
      var late = setTimeout(function () { done(null); }, STANDIN_WAIT);
      Live.standInGet(id).then(read).then(function (x) { clearTimeout(late); done(x); }, function (e) { clearTimeout(late); console.warn('standIns', e && (e.code || e.message)); done(null); });
    });
  }
  /** The church office notes who could step in: list of { id, ids, names, date }. Written without reading first. A promise of true once the database
   *  has them; 'refused' when it doesn't know them yet (older rules: the caller then does it the old way, for the rest of the session: standInsOld);
   *  false when nothing could be saved now. */
  function standInSet(list) {
    if (!rosterOffice() || offline() || (LIVE && Live.quotaView())) return Promise.resolve(false);
    if (standInsOld()) return Promise.resolve('refused');
    list = (list || []).filter(function (x) { return x && x.id; }).map(function (x) {
      return { id: x.id, ids: (x.ids || []).slice(0, 8), names: (x.names || []).slice(0, 8).map(function (n) { return String(n || '').slice(0, 120); }), date: String(x.date || ''), updatedAt: now() };
    });
    if (!list.length) return Promise.resolve(true);
    if (LIVE) return Live.standInSet(list);
    db.standIns = (db.standIns || []).filter(function (x) { return !list.some(function (y) { return y.id === x.id; }); }).concat(list); save();
    return Promise.resolve(true);
  }
  function standInsOld() { return LIVE && Live.standInsOld(); }
  /** Once in a session, when the church office opens Rosters: those of a date more than 7 days ago go, 200 at most. Also of a place that was deleted. */
  function standInTidy() {
    if (!rosterOffice() || offline()) return;
    var before = Remind.addDays(serveDay(), -STANDIN_DAYS);
    if (LIVE) return Live.standInTidy(before);
    if (standInDemoTidy || !db.standIns) return;
    standInDemoTidy = true; db.standIns = db.standIns.filter(function (x) { return x.date >= before; }); save();
  }
  /** A deletion: the person comes off every such list that names them, id and name together. → Promise of how many; rejects when some couldn't be
   *  changed. Reads: one for each list they are on (at least one). */
  function standInsWithout(personId) {
    if (!rosterOffice()) return Promise.resolve(0);
    var bare = function (x) {
      var keep = function (y, i) { return x.ids[i] !== personId; };
      return { ids: x.ids.filter(keep), names: (x.names || []).filter(keep) };
    };
    if (LIVE) return Live.whenSaved(15000).then(function () { return Live.standInsWithout(personId, bare); });
    var l = (db.standIns || []).filter(function (x) { return x.ids.indexOf(personId) >= 0; }); l.forEach(function (x) { Object.assign(x, bare(x)); });
    if (l.length) save();
    return Promise.resolve(l.length);
  }
  /** Every turn says which team and month it is for and whether it is a draft. Filled in for a new turn, and by the roster team –
   *  never when a volunteer answers or takes someone's place (they may change nothing else). */
  function turnFields(a, brandNew) {
    var office = rosterOffice(), sv = get('services', a.serviceId), po = get('positions', a.positionId);
    if (brandNew || office) {
      if (po && po.teamId) a.teamId = po.teamId;
      if (sv) a.periodId = RosterCore.monthOf(sv.date);
      if (!a.state) a.state = brandNew && rosterConfig().draftsOn && RosterCore.periodState(all('rosterPeriods'), a.periodId) !== 'published' ? 'draft' : 'published';
    }
    // When they said no, so late ones can be counted; the reason is never kept on the turn
    if (a.status !== 'declined') delete a.declinedAt; else if (!a.declinedAt && rosterConfig().draftsOn) a.declinedAt = now();
    // It came by a swap (swapped: the place given for it): someone else put there by the office or a leader has nothing to do with that. A person
    // taking the place over themselves may change nothing else on it (firestore.rules takesOver)
    if (a.swapped && !brandNew && (office || a.status === 'pending')) { var before = lastSaved('assignments', a.id, get('assignments', a.id)); if (before && before.personId !== a.personId) delete a.swapped; }
    whoSet(a, brandNew, office);
    askedWhen(a, brandNew, office);
  }
  /** askedAt: when this person was asked about a published turn (milliseconds) – the 7-day "you haven't answered" reminder counts from it
   *  (js/remind.js askedMs). Set by the roster team or the team's leader when they put someone on a published turn, or ask them again;
   *  publishing a month sets it on every turn it publishes (publishRosterMonth). Never when a person answers or takes someone's place. */
  function askedWhen(a, brandNew, office) {
    if (a.status !== 'pending' || RosterCore.isDraft(a) || !user || previewRole) return;
    if (!(office || Access.leadsTeam(get('teams', a.teamId), myIds()))) return;
    if (brandNew) { a.askedAt = Date.now(); return; }
    var was = lastSaved('assignments', a.id, get('assignments', a.id));
    if (!was || was === a) return;   // the demo keeps no "before" for a record changed in place: then only its answer changed
    if (was.personId !== a.personId || RosterCore.isDraft(was) || was.status !== 'pending') a.askedAt = Date.now();
  }
  /** updatedBy: who last set who serves on this turn – a team leader or someone on the roster team (firestore.rules okLeaderTurn insists
   *  on it from a leader). Left alone when a person answers their own turn or takes someone's place, and by what the app works out
   *  itself (cover, the team and month of an older turn). */
  function whoSet(a, brandNew, office) {
    if (!user || previewRole || !(office || Access.leadsTeam(get('teams', a.teamId), myIds()))) return;
    if (!brandNew) {
      var was = lastSaved('assignments', a.id, get('assignments', a.id)), skip = ['id', 'teamId', 'periodId', 'state', 'cover', 'coverNames', 'declinedAt', 'practised', 'updatedBy', 'createdAt', 'updatedAt'];
      // The demo holds no "before" for a record changed in place: then only its answer changed
      var did = !was || was === a ? ['status'] : Object.keys(Object.assign({}, was, a)).filter(function (k) { return skip.indexOf(k) < 0 && !same(was[k], a[k]); });
      var answer = did.every(function (k) { return k === 'status' || k === 'personId'; }) && a.status !== 'pending' && myIds().indexOf(a.personId) >= 0;
      if (!did.length || answer) return;
    }
    a.updatedBy = user.id;
  }
  function refuse(msg) { return Promise.reject(new Error(msg)); }
  /** What preparing needs from this device: the services and roles it holds, and today on the church's clock. */
  function prepareMore() { return { services: all('services'), positions: all('positions'), today: RosterCore.churchDay(Date.now()) }; }
  /** "Prepare existing rosters" for one turn (RosterCore.prepareFields): what to fill in, from the service and role this device holds. */
  function prepareFill() {
    var m = prepareMore(), sv = {}, po = {};
    m.services.forEach(function (s) { sv[s.id] = s; }); m.positions.forEach(function (p) { po[p.id] = p; });
    return function (a) { return RosterCore.prepareFields(a, sv[a.serviceId], po[a.positionId], m.today); };
  }
  /** By an Administrator, at first once (it turns drafts on), and again whenever needed: every turn without a state becomes published,
   *  and every turn on a service from today on gets its month and team if it lacks them (the reminder robot finds turns by month).
   *  Nothing else on a turn changes and nobody is told anything. Safe to run again. Resolves { count } – how many turns were changed. */
  function backfillAssignmentState() {
    if (blocked()) return refuse('view only');
    if (!isAdmin()) return refuse('Only an Administrator can prepare the rosters.');
    if (!RosterCore.prepareSize(all('assignments'), prepareMore()).fits) return refuse('There are too many scheduled positions to prepare in one day on the free plan.');
    var done = function (n) { audit('Prepared the existing rosters for drafts: ' + n + ' turns', 'assignments'); save(); changed(); return { count: n }; };
    var fill = prepareFill();
    if (LIVE) return Live.backfillTurns(fill).then(done);
    var todo = all('assignments').filter(function (a) { return Object.keys(fill(a)).length > 0; });
    todo.forEach(function (a) { Object.assign(a, fill(a)); });
    all('serveSwaps').forEach(function (x) { if (x.turn && !x.turn.state) x.turn.state = 'published'; });
    db.rosterConfig = Object.assign({}, db.rosterConfig, { draftsOn: true });
    return Promise.resolve(done(todo.length));
  }
  /** The church's switch: may leaders change their own team's roster after it is published? */
  function setLeaderLateEdits(on) {
    if (blocked()) return refuse('view only');
    if (!rosterOffice()) return refuse('Only the roster team can change this.');
    db.rosterConfig = Object.assign({}, db.rosterConfig, { allowLeaderPostPublishEdits: !!on });
    audit('Team leaders may ' + (on ? '' : 'not ') + 'change their roster after it is published', 'rosterConfig/main');
    save(); changed();
    return LIVE ? Live.rosterSwitch({ allowLeaderPostPublishEdits: !!on }) : Promise.resolve();
  }
  /** Draft or Ready for a whole month (the roster team). Turns already published stay published; new ones are drafts. */
  function setRosterMonth(ym, state) {
    if (blocked()) return refuse('view only');
    if (!rosterOffice()) return refuse('Only the roster team can change this.');
    if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(ym) || ['draft', 'ready'].indexOf(state) < 0) return refuse('Not a month or a state: use publishRosterMonth to publish.');
    if (!rosterConfig().draftsOn) return refuse('An Administrator must prepare the existing rosters first.');
    var p = Object.assign({ id: ym, teams: {} }, copy(get('rosterPeriods', ym)), { state: state });
    put('rosterPeriods', p, 'Roster ' + ym + ': ' + state);
    return Promise.resolve(p);
  }
  /** A team's part of a month: 'ready' or 'draft' again. The team's own leaders (a team set to "Team leaders") or the roster team. */
  function markRosterTeam(ym, teamId, state) {
    if (blocked()) return refuse('view only');
    var p = get('rosterPeriods', ym), t = get('teams', teamId);
    if (!p || p.state === 'published' || ['draft', 'ready'].indexOf(state) < 0) return refuse('This month is not a draft.');
    if (!rosterOffice() && !(t && t.rosteredBy === 'leaders' && Access.leadsTeam(t, myIds()) && !previewRole)) return refuse('Only this team’s leaders or the roster team can do this.');
    p = copy(p); p.teams = p.teams || {}; p.teams[teamId] = state; p.lastTeam = teamId;
    localUpsert('rosterPeriods', p);
    audit('Roster ' + ym + ': a team marked ' + state, 'rosterPeriods/' + ym);
    return LIVE ? Live.markTeam(ym, teamId, state) : Promise.resolve();
  }
  /** Publish a month: every draft turn in it, then the month itself. Safe to run again (it picks up anything left as a draft).
   *  Resolves { ids } – the turns that were drafts, for the one message each person gets (RosterCore.byPerson). */
  function publishRosterMonth(ym) {
    if (blocked()) return refuse('view only');
    if (!rosterOffice()) return refuse('Only the roster team can publish a roster.');
    var ids = all('assignments').filter(function (a) { var s = get('services', a.serviceId); return RosterCore.isDraft(a) && s && RosterCore.monthOf(s.date) === ym; }).map(function (a) { return a.id; });
    var p = Object.assign({ id: ym, teams: {} }, copy(get('rosterPeriods', ym)), { state: 'published', publishedAt: now(), publishedBy: user.id });
    return (LIVE ? Live.publishTurns(ids) : Promise.resolve()).then(function () {
      var asked = Date.now();
      ids.forEach(function (id) { var a = get('assignments', id); if (a) { a.state = 'published'; a.askedAt = asked; } });
      put('rosterPeriods', p, 'Published the roster for ' + ym + ': ' + ids.length + ' turns');
      if (LIVE) Live.pagesPublished(ym, ids);   // its page for members' phones, at once; nobody waits for it
      return { ids: ids };
    });
  }
  /* ---------- when a roster is due, and asking for days away first (catch-up plan step 3; RosterCore dueFor, awayPrompts; firestore.rules
   * rosterConfig okRosterMain, awayAsks okTeamAsk; POPIA "Asking a team for days away"). Nothing here reads the database: the rhythm is in
   * rosterConfig/main and the asks are already on the device (the roster team: all; a team's leaders: their teams'; everyone: their own). */
  /** The church's rhythm (the roster team): { every: 'month', 'quarter', 'half' (six months) or 'year', day: due on this day of the month before (1–28), before: the prompt, days earlier (1–28) }. */
  function setRosterDue(o) {
    if (blocked()) return refuse('view only');
    if (!rosterOffice()) return refuse('Only the roster team can change this.');
    var n = function (x) { return typeof x === 'number' && x % 1 === 0 && x >= 1 && x <= 28; }, every = o && o.every, f = { rosterEvery: RosterCore.rosterLength(every) ? every : 'month', dueDay: o && o.day, promptDays: o && o.before };
    if (!n(f.dueDay) || !n(f.promptDays)) return refuse('Choose a number from 1 to 28.');
    db.rosterConfig = Object.assign({}, db.rosterConfig, f);
    audit('Rosters are made ' + { month: 'every month', quarter: 'every quarter', half: 'every six months', year: 'every year' }[f.rosterEvery] + ', due on day ' + f.dueDay + ' of the month before; leaders are reminded ' + f.promptDays + ' days earlier', 'rosterConfig/main');
    save(); changed();
    return LIVE ? Live.rosterSwitch(f, true) : Promise.resolve();
  }
  /** The months one roster covers, from any of its months (a quarterly roster: all three; six months or a year: all of them), for opening and publishing them together. */
  function rosterBlock(ym) { return RosterCore.rosterMonths(rosterConfig(), ym); }
  /** Draft or Ready for every month of the roster ym is part of (one month, a quarter's three, six months or a year). */
  function setRosterBlock(ym, state) {
    var months = rosterBlock(ym); if (!months.length) return refuse('Not a month.');
    return months.reduce(function (p, m) { return p.then(function () { return setRosterMonth(m, state); }); }, Promise.resolve()).then(function () { return { months: months }; });
  }
  /** Publish every month of the roster ym is part of, one after the other. Resolves { months, ids } – every turn that was a draft, for one message each. */
  function publishRosterBlock(ym) {
    var months = rosterBlock(ym), ids = []; if (!months.length) return refuse('Not a month.');
    return months.reduce(function (p, m) { return p.then(function () { return publishRosterMonth(m).then(function (r) { ids = ids.concat(r.ids); }); }); }, Promise.resolve())
      .then(function () { return { months: months, ids: ids }; });
  }
  /* ---------- the roster opens itself; a department's leader opens early; a new church starts with drafts (step B1c, 23 Dec 2026) ----------
   * docs/architecture/handover/per-service-frequency-design.md 10.5. No scheduled job: the church office's own app does it, the first time one
   * of them opens it on or after the reminder date. All three only ever create: a month that has a record is left exactly as it is. */
  function monthData() { return { periods: all('rosterPeriods'), assignments: all('assignments'), services: all('services') }; }
  /** Create the draft record of each of these months that the database has none for (teamId: opened early by that department's leader).
   *  Live: each in a transaction that looks first (one read and one write a month). Resolves the months made: [yyyy-mm]. */
  function makeMonths(months, teamId) {
    var list = months.map(function (ym) {
      var p = { id: ym, state: 'draft', teams: {}, createdAt: now(), updatedAt: now() }; if (teamId) { p.teams[teamId] = 'draft'; p.lastTeam = teamId; }
      return p;
    });
    return (LIVE ? Live.openMonths(list) : Promise.resolve(months.filter(function (ym) { return !get('rosterPeriods', ym); }))).then(function (made) {
      list.forEach(function (p) { if (made.indexOf(p.id) >= 0 && !get('rosterPeriods', p.id)) localUpsert('rosterPeriods', p); });
      return made;
    });
  }
  var opening = false, openTried = {};
  /**
   * The roster opens itself (called by js/mod-rosters.js a moment after anything changes; nothing is read or written unless there is a month to
   * open). When the next roster's reminder date has come (RosterCore.askTime), each of its months that has no record becomes a draft – never one
   * that already holds scheduled positions (it reads as published: the church office decides; RosterCore.openable). Only the church office's own
   * app, online, with drafts on, and only once the database itself has answered every list this is judged by. Nobody is told.
   * Resolves the months it opened.
   */
  function openDue() {
    if (opening || !user || !rosterOffice() || !rosterConfig().draftsOn || offline() || (LIVE && !Live.monthsSure())) return Promise.resolve([]);
    var due = RosterCore.askTime(rosterConfig(), RosterCore.churchDay(Date.now()));
    var months = due ? RosterCore.openable(due.months, monthData()).filter(function (ym) { return !openTried[ym]; }) : []; if (!months.length) return Promise.resolve([]);
    opening = true; months.forEach(function (ym) { openTried[ym] = 1; });   // once a visit
    return makeMonths(months, '').then(function (made) {
      opening = false;
      if (made.length) audit('The roster opened by itself as a draft: ' + made.join(', '), 'rosterPeriods/' + made[0]);
      return made;
    }, function (e) { opening = false; console.warn('The next roster was not opened', e && (e.code || e.message)); return []; });
  }
  /** May this person open that month early for this department? Its leaders while they roster it (or the church office); only a month of the next
   *  roster, and only one with no record and no scheduled position in it that this phone can see. */
  function mayOpenEarly(ym, teamId) {
    var t = get('teams', teamId); if (!user || previewRole || !t || !rosterConfig().draftsOn || (LIVE && !Live.monthsHeld())) return false;
    if (!rosterOffice() && !(t.rosteredBy === 'leaders' && Access.leadsTeam(t, myIds()))) return false;
    var due = RosterCore.nextRoster(rosterConfig(), RosterCore.churchDay(Date.now()));
    return !!due && due.months.indexOf(ym) >= 0 && RosterCore.openable([ym], monthData()).length === 1;
  }
  /** A department's leader opens a month of the next roster early, as a draft (firestore.rules opensOwn). Volunteers see nothing; only the church
   *  office publishes. Live: the database is asked first whether anything is scheduled in that month (one read), because a month with no
   *  record reads as published and must never be turned back into a draft. Resolves the month's record. */
  function openEarly(ym, teamId) {
    if (blocked()) return refuse('view only');
    if (!mayOpenEarly(ym, teamId)) return refuse('This month can’t be opened early. Ask the church office.');
    return (LIVE ? Live.monthEmpty(ym) : Promise.resolve(true)).then(function (empty) {
      if (!empty) return refuse('This month can’t be opened early. Ask the church office.');
      return makeMonths([ym], teamId).then(function (made) {
        if (made.length) audit('Opened ' + ym + ' early as a draft for ' + ((get('teams', teamId) || {}).name || teamId), 'rosterPeriods/' + ym);
        return get('rosterPeriods', ym) || { id: ym, state: 'draft', teams: {} };   // the church office was first: it is open
      });
    });
  }
  var draftsStarted = false;
  /** A new church starts with draft rosters on: the first time an Administrator opens Rosters in a church with no scheduled position at all.
   *  Through "Prepare existing rosters" itself, which stops at once if the database does hold one (that church prepares its rosters when it
   *  chooses to). Resolves true when it switched them on. */
  function startDrafts() {
    if (draftsStarted || !isAdmin() || rosterConfig().draftsOn || all('assignments').length || offline() || (LIVE && !Live.monthsSure())) return Promise.resolve(false);
    draftsStarted = true;
    return (LIVE ? Live.backfillTurns(prepareFill(), true) : Promise.resolve()).then(function () {
      db.rosterConfig = Object.assign({}, db.rosterConfig, { draftsOn: true });
      audit('Draft rosters are on (a church with no scheduled positions yet)', 'rosterConfig/main'); save(); changed(); return true;
    }, function (e) { console.warn('Drafts not switched on', e && (e.code || e.message)); return false; });
  }
  /** "Ask your team for dates they are away" – what this person is prompted about today (church clock): RosterCore.awayPrompts. Never for a roster
   *  that is out; held: whether this phone has every scheduled position and month to judge that by (until then only the months' own records count). */
  function awayPrompts() {
    if (!user || previewRole) return [];
    return RosterCore.awayPrompts(Object.assign(monthData(), { teams: all('teams'), awayAsks: all('awayAsks'), held: !LIVE || Live.monthsHeld() }), { ids: myIds(), office: rosterOffice() }, rosterConfig(), RosterCore.churchDay(Date.now()));
  }
  /** Who would be asked: a team's leader – their team's list (teamPools); the office ('') – everyone on the teams it rosters. day: the last
   *  day asked about (due.to), so someone whose break ends before it is asked; without it, any break counts as one. */
  function awayAskWho(teamId, day) {
    return teamId ? RosterCore.askFromPool(get('teamPools', teamId), myIds(), day, all('positions')) : RosterCore.askForOffice({ teams: all('teams'), people: all('people'), positions: all('positions'), skills: all('skills') }, myIds(), day);
  }
  /**
   * Ask a team about days away for one roster (due: from RosterCore.dueFor or awayPrompts): its own leaders for a team they roster, the
   * roster team for '' (the teams the office rosters) or any team. people: who to ask (default awayAskWho – a screen may leave out people
   * who can't sign in). Reuses the "Are you away soon?" ask (awayAsks): no dates or reasons, nobody answered yet. Returns the saved
   * record, or null (not allowed, or nobody to ask). The message ('awayask', turns = [its id]) is sent by the screen, as before.
   */
  function askAway(teamId, due, people, fromName) {
    if (blocked() || !user || previewRole || !due || !due.from || !due.to) return null;
    var t = teamId ? get('teams', teamId) : null, office = rosterOffice();
    if (teamId && !office && !(t && RosterCore.asksAway(t) === 'leaders' && Access.leadsTeam(t, myIds()))) { tell('Only this team’s leaders or the roster team can do this.'); return null; }
    if (!teamId && !office) { tell('Only the roster team can change this.'); return null; }
    var pool = teamId && !office ? RosterCore.askFromPool(get('teamPools', teamId), [], due.to, all('positions')) : null;
    var ids = (people || awayAskWho(teamId, due.to)).filter(function (id, i, l) { return id && l.indexOf(id) === i && (!pool || pool.indexOf(id) >= 0); }).slice(0, 300);
    if (!ids.length) return null;   // the screen says so first (awayAskWho)
    var q = { from: due.from, to: due.to, people: ids, free: [], away: [], fromId: user.id, fromName: String(fromName || '').slice(0, 120) };
    if (teamId) q.teamId = teamId;
    return put('awayAsks', q, 'Asked ' + ids.length + ' volunteers about days away ' + due.from + ' to ' + due.to);
  }
  /* ---------- roster reminders (catch-up plan step 5; the rules of what is due when: js/remind.js; firestore.rules "Roster reminders";
   * POPIA "Roster reminders"). Messages: each person's own phone works their reminders out (js/notes.js, workedOut; nothing is
   * written since 0.158.5), as event reminders are. Email and SMS: the reminder robot (step 6), which reads the church's settings and everyone's
   * choices (remindPrefs) and opens one person's address at a time (remindTo) – the copy this part keeps in step with People.
   * Nothing at all is sent until the roster team switches reminders on (rosterConfig/main remindOn; Settings → Reminders, step 7). ---------- */
  /** The church's reminder settings, with the defaults filled in (Remind.settings). */
  function reminders() { return Remind.settings(rosterConfig()); }
  var REMIND_KEYS = ['remindOn', 'nudgeOn', 'nudgeBefore', 'nudgeAt', 'firstOn', 'firstBefore', 'firstAt', 'lastOn', 'lastBefore', 'lastAt', 'dayBeforeOn', 'dayBeforeAt', 'quietFrom', 'quietTo'];
  /** The roster team: reminders on or off, and when each kind goes, counted back from the service's own day ({ remindOn, nudgeOn,
   *  nudgeBefore, nudgeAt, firstOn, firstBefore, firstAt, lastOn, lastBefore, lastAt, dayBeforeOn, dayBeforeAt, quietFrom, quietTo }).
   *  The older firstDay, lastDay and nudgeDays are ignored (js/remind.js). */
  function setReminders(o) {
    if (blocked()) return refuse('view only');
    if (!rosterOffice()) return refuse('Only the roster team can change this.');
    var f = {}; REMIND_KEYS.forEach(function (k) { if (o && o[k] !== undefined) f[k] = o[k]; });
    if (!Object.keys(f).length || !Remind.checkSettings(f).ok) return refuse('That isn’t a number of days or a time Church & Trellis can use.');
    db.rosterConfig = Object.assign({}, db.rosterConfig, f);
    var r = reminders(), one = function (on, n, at) { return on ? n + ' days before at ' + at : 'off'; };
    audit('Roster reminders ' + (r.remindOn ? 'on' : 'off') + ': nudge ' + one(r.nudgeOn, r.nudgeBefore, r.nudgeAt) + ', first ' + one(r.firstOn, r.firstBefore, r.firstAt) +
      ', final ' + one(r.lastOn, r.lastBefore, r.lastAt) + ', the day before ' + (r.dayBeforeOn ? 'at ' + r.dayBeforeAt : 'off') + ', quiet ' + r.quietFrom + ' to ' + r.quietTo, 'rosterConfig/main');
    save(); changed();
    return LIVE ? Live.rosterSwitch(f, true) : Promise.resolve();
  }
  /** Administrators only (SMS cost money): SMS on or off ({ smsOn }) and the monthly limit ({ smsLimit }, 0 to 5000). */
  function setSms(o) {
    if (blocked()) return refuse('view only');
    if (!isAdmin()) return refuse('Only an Administrator can change this.');
    var f = {}; if (o && o.smsOn !== undefined) f.smsOn = o.smsOn; if (o && o.smsLimit !== undefined) f.smsLimit = o.smsLimit;
    if (!Object.keys(f).length || !Remind.checkSettings(f).ok) return refuse('Choose a number from 0 to ' + Remind.SMS_MAX + '.');
    db.rosterConfig = Object.assign({}, db.rosterConfig, f);
    var r = reminders();
    audit('Roster reminders by SMS ' + (r.smsOn ? 'on' : 'off') + ', at most ' + r.smsLimit + ' a month', 'rosterConfig/main');
    save(); changed();
    return LIVE ? Live.rosterSwitch(f, true) : Promise.resolve();
  }
  /** Administrators, Pastors and Roster coordinators (firestore.rules remindPrefs office): they see People already. */
  function remindOffice() {
    if (previewRole || !user) return false;
    if (LIVE) return Live.remindOffice();
    return ['admin', 'pastor', 'rosters'].indexOf(user.appRole) >= 0;
  }
  /** How someone wants to be reminded (remindPrefs): {} when they haven't chosen – email on, no SMS. */
  function remindPrefs(pid) { return copy(get('remindPrefs', pid || (user && user.id))) || {}; }
  /**
   * Change how someone is reminded. change: { email: true or false } – the person or the office; { sms: true or false } – the person,
   * the office, or a leader of the team in via ({ teamId, positionId }: the role the person has on that team). An agreement is kept with
   * the server's time, who recorded it and how (on their Me page, told a team leader, told the office); withdrawing it keeps that and adds
   * when and by whom. Then the robot's copy of their address follows (syncRemindCopy). Someone with a coming scheduled position who
   * switches email off or withdraws SMS on their own (not the office or a leader for them) – the roster team is told in Messages, once
   * the database has the change (remindOffNotes; only while reminders are on). Resolves the saved choices.
   */
  function setRemindPrefs(pid, change, via) {
    if (blocked() || !user || previewRole || !pid) return refuse('view only');
    var c = change || {}, was = get('remindPrefs', pid) || {}, f = {};
    var how = myIds().indexOf(pid) >= 0 ? 'me' : remindOffice() ? 'office' : via && via.teamId && via.positionId && Access.leadsTeam(get('teams', via.teamId), myIds()) ? 'leader' : '';
    if (!how) return refuse('Only the person, their team’s leader or the church office can change this.');
    if (c.email !== undefined) { if (how === 'leader') return refuse('Only the person or the church office can change this.'); if ((was.email !== false) !== !!c.email) f.email = !!c.email; }
    if (c.sms !== undefined && !!c.sms !== (was.sms === true)) {
      if (c.sms) Object.assign(f, { sms: true, smsAt: now(), smsBy: how === 'me' ? pid : user.id, smsHow: how, smsTeam: how === 'leader' ? via.teamId : '', smsPos: how === 'leader' ? via.positionId : '' });
      else Object.assign(f, { sms: false, smsOffAt: now(), smsOffBy: user.id });
    }
    if (!Object.keys(f).length) return Promise.resolve(remindPrefs(pid));
    var next = Object.assign({ id: pid }, copy(was), f), off = how === 'me' ? Remind.switchedOff(was, f) : [];
    localUpsert('remindPrefs', next);
    audit('Reminders for ' + personName(pid) + ': ' + (f.email !== undefined ? 'email ' + (f.email ? 'on' : 'off') + ' ' : '') + (f.sms !== undefined ? 'SMS ' + (f.sms ? 'agreed (' + how + ')' : 'withdrawn') : ''), 'remindPrefs/' + pid);
    save(); changed();
    return (LIVE ? Live.remindPrefs(pid, f) : Promise.resolve()).then(function () { syncRemindCopy(pid); remindOffNotes(pid, off); return remindPrefs(pid); });
  }
  /**
   * The roster team is told that this person switched reminders off by email or by SMS (ways), so they can phone them – only while
   * they have a scheduled position still to come (published, not declined, service not cancelled). One note per way and day, from the
   * person, naming them and the way, never a reason (Remind.offNote; firestore.rules offNote checks the change is on the database).
   */
  function remindOffNotes(pid, ways) {
    try {
      if (!(ways || []).length || !reminders().remindOn || ((db.settings || {}).modules || {}).messages === false) return 0;   // nothing to miss while reminders are off
      var turns = Remind.comingTurns(pid, all('assignments').filter(function (a) { return !RosterCore.isDraft(a); }), all('services'), Date.now());
      var name = personName(pid), T = typeof I18n !== 'undefined' ? I18n.t : function (x, v) { return x.replace('{name}', (v || {}).name); }, n = 0;
      ways.forEach(function (w) {
        var words = w === 'push' ? T('{name} has switched off phone notifications about serving.', { name: name }) + mailToo(pid, T)
          : T(w === 'email' ? '{name} has switched off reminders by email.' : '{name} has switched off reminders by SMS.', { name: name });
        var m = Remind.offNote(w, pid, name, turns, rosterTeam(), Date.now(), words);
        if (m && !getRaw('messages', m.id)) { put('messages', m); n++; }
      });
      return n;
    } catch (e) { console.error('reminders', e); return 0; }
  }
  /** Whether email still reaches them, for the church office's note about phone notifications (the owner's answer 8). Nothing about someone
   *  else on a shared sign-in whose choices this phone doesn't hold. */
  function mailToo(pid, T) {
    if (pid !== user.id && !remindOffice()) return '';
    return ' ' + ((get('people', pid) || {}).email && remindPrefs(pid).email !== false ? T('Email still reaches them.') : T('Email doesn’t reach them.'));
  }
  function personName(pid) { var p = get('people', pid); return p ? ((p.preferredName || p.firstName || '') + ' ' + (p.lastName || '')).trim() : pid; }
  /**
   * Keep the robot's copy of this person's address (remindTo) in step with People and their choices (Remind.copyFor): written when it
   * differs from what this device last wrote (live: merged, so the robot's pointer stays), deleted when no email or SMS can go.
   * Only the person themselves and Administrators, Pastors and Roster coordinators may (they see People already).
   */
  function syncRemindCopy(pid, lang) {
    if (!user || previewRole || !pid || offline() || !(myIds().indexOf(pid) >= 0 || remindOffice())) return false;
    var p = get('people', pid); if (!p || p.nameOnly) return false;   // their own record, or People as the office sees it (the rules check it against People)
    var want = Remind.copyFor(p, get('remindPrefs', pid) || {}, lang === undefined ? (copyMemo()[pid] || {}).lang || '' : lang);
    var memo = copyMemo(), key = want ? fingerprint(canon(want)) : '';
    if (memo[pid] && memo[pid].k === key) return false;
    memo[pid] = { k: key, lang: want ? want.lang : '' }; copyMemoSave();
    if (!LIVE) { db.remindTo = (db.remindTo || []).filter(function (x) { return x.id !== pid; }); if (want) db.remindTo.push(Object.assign({ id: pid }, want)); save(); return true; }
    Live.remindCopy(pid, want).catch(function () { delete copyMemo()[pid]; copyMemoSave(); });
    return true;
  }
  /**
   * Someone has left or died (Remind.gone: active false – "Mark as left" and "Record a death" both set it – or the category Deceased or
   * Former member, or a date of death): their copy is deleted at once,
   * whether reminders are on or not, so the robot can never email or text them (roster or pastoral care reminders). Not held back by
   * what this device remembers writing (copyMemo): the delete always goes, and the memory then says "nothing", so this device writes a
   * copy again only if they come back (Undo the death record sets active true). The rules refuse a copy for them too (okCopy).
   */
  function dropRemindCopy(pid) {
    if (!user || previewRole || !pid) return false;
    var memo = copyMemo(); memo[pid] = { k: '', lang: '' }; copyMemoSave();
    if (!LIVE) { db.remindTo = (db.remindTo || []).filter(function (x) { return x.id !== pid; }); save(); return true; }
    Live.remindCopy(pid, null).catch(function () { delete copyMemo()[pid]; copyMemoSave(); });   // refused or offline: the next sync tries again
    return true;
  }
  /** What this device last wrote to each copy ({ personId: { k: a fingerprint – never the address itself, lang } }), per sign-in; kept
   *  with the device's own data and wiped with it at sign-out, never on a shared computer (there it is only for this visit). */
  var copyMemoCache = null;
  function memoKey() { return LIVE && Live.session() ? here('church_hub_remind:') + Live.session().email : ''; }
  function copyMemo() {
    var k = memoKey();
    if (copyMemoCache && copyMemoCache.key === k) return copyMemoCache.v;
    var v = {}; if (k && !Live.sharedComputer()) { try { v = JSON.parse(localStorage.getItem(k) || '{}') || {}; } catch (x) { v = {}; } }
    copyMemoCache = { key: k, v: v }; return v;
  }
  function copyMemoSave() { var k = memoKey(); if (k && !Live.sharedComputer() && copyMemoCache) { try { localStorage.setItem(k, JSON.stringify(copyMemoCache.v)); } catch (x) { /* full: written again next time */ } } }
  function fingerprint(str) { var h = 5381; for (var i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0; return (h >>> 0).toString(36) + ':' + str.length; }
  /** The roster team's app: copies for everyone with a published turn in the next 8 weeks (or asked to take one), once each per device. */
  function syncRemindCopies() {
    if (!rosterOffice() || offline() || (LIVE && Live.sharedComputer())) return 0;
    var today = RosterCore.churchDay(Date.now()), until = RosterCore.addDays(today, 56), who = {};
    all('assignments').forEach(function (a) {
      var sv = get('services', a.serviceId);
      if (a.personId && !RosterCore.isDraft(a) && a.status !== 'declined' && sv && sv.date >= today && sv.date <= until) who[a.personId] = 1;
    });
    all('serveSwaps').forEach(function (w) { if (w.mode === 'next' && w.status === 'asked' && w.toId) who[w.toId] = 1; });
    // Someone who has left or died still on a roster: never a copy (Remind.copyFor gives none, so syncRemindCopy only ever deletes theirs)
    return Object.keys(who).filter(function (pid) { return myIds().indexOf(pid) < 0 && syncRemindCopy(pid); }).length;
  }
  /** A day away about to be saved, made right where it stands (RosterCore.awayTidy: a pattern's from and to become its first time); false
   *  when it makes no sense. A plain one is left exactly as it is. */
  function awayReady(b) {
    var t = RosterCore.awayTidy(b); if (!t || t === b) return !!t;
    Object.keys(b).forEach(function (k) { if (!(k in t)) delete b[k]; }); Object.assign(b, t); return true;
  }
  /**
   * Their dates away, as dates only (never a reason), kept with their choices so the robot doesn't remind them while away: whole days only
   * (one service only is left out), with days that repeat worked out for the next 16 weeks – each time whole, so the list changes only when
   * another time comes into those weeks. At most 40 stretches fit (Remind.AWAY_MAX, firestore.rules okPrefs): with more, the nearest 40.
   * renew: the person's own app was opened (remindTick): only for someone with a day that repeats or a day for one service (an older copy
   * of the app saves neither right here), and only when a time is missing or wrong – times that are over may stay until then, so nobody's app writes just because a day went by.
   */
  var AWAY_WEEKS = 16;
  function syncAwayDates(pid, renew) {
    if (!user || previewRole || !pid || offline() || !(myIds().indexOf(pid) >= 0 || remindOffice())) return false;
    var mine = all('blockouts').filter(function (b) { return b.personId === pid; }), today = RosterCore.churchDay(Date.now());
    if (renew && !mine.some(function (b) { return b.slot || RosterCore.awayRepeats(b); })) return false;
    var was = get('remindPrefs', pid) || {}, want = Remind.awayDates(RosterCore.awayWhole(mine, today, RosterCore.addDays(today, AWAY_WEEKS * 7)), today);
    if (Remind.sameAway(renew ? Remind.awayDates(Remind.awayRanges(was.away), today) : was.away || [], want) || (!was.id && !want.length)) return false;
    localUpsert('remindPrefs', Object.assign({ id: pid }, copy(was), { away: want }));
    if (LIVE) Live.remindPrefs(pid, { away: want });
    save();
    return true;
  }
  /* ---------- phone notifications (step push-data-opus; the rules of it: js/push.js; firestore.rules pushTo, pushQueue; docs/POPIA.md "Phone
   * notifications (push)"; what a screen or the phone's part may call: docs/architecture/handover/push-device-opus.md) ----------
   * Each person's own record (pushTo/{person}): fetched once when it is asked for, never listened to and never kept with the church's records.
   * This device remembers the address it saved (PUSH_KEY, per church and sign-in), so that it can be taken off when they sign out. Nothing at
   * all in the demo, while viewing as someone else, or on a shared or public computer. A device address never goes in the audit log, and
   * neither does which of the three switches was changed: nobody may learn that someone switched the pastoral care ones off. */
  var PUSH_KEY = here('church_hub_push:'), pushRecs = {}, pushAsking = {}, pushGen = 0, pushTimer = null, pushOuts = [], pushHad = { who: '', ids: {} };
  /** The church's settings: { on, key (the public half of the church's key), wait (hours before the email) }. */
  function pushSettings() { return Push.settings(settings()); }
  /** Administrators only: { on, key, wait } – those given are changed. A new key makes every device saved with the old one useless. */
  function setPush(o) {
    if (!LIVE) return refuse('Notifications aren’t part of the demo.');
    if (blocked()) return refuse('view only');
    if (!isAdmin()) return refuse('Only an Administrator can change this.');
    var x = o || {}, p = Object.assign({ on: false, key: '', wait: Push.WAIT }, (settings() || {}).push);
    ['on', 'key', 'wait'].forEach(function (k) { if (x[k] !== undefined) p[k] = x[k]; });
    var ok = Push.settings({ push: p });
    if (typeof p.on !== 'boolean' || (p.key !== '' && !Push.okKey(p.key)) || (p.on && !p.key) || ok.wait !== p.wait) return refuse('That isn’t something Church & Trellis can use.');
    return setSettings({ push: { on: p.on, key: p.key, wait: p.wait }, officeReaders: p.on ? officeReadersNow() : undefined }, 'Notifications on phones ' + (p.on ? 'on' : 'off') + ', an email after ' + p.wait + (p.wait === 1 ? ' hour' : ' hours') + (x.key !== undefined ? ', with a new key' : ''));
  }
  /** Why notifications can't be offered here: '' (they can), 'demo', 'signedOut', 'viewAs', 'shared' (computer) or 'off' (the church's switch). */
  function pushWhy() { return !LIVE ? 'demo' : !user || !Live.session() ? 'signedOut' : previewRole ? 'viewAs' : Live.sharedComputer() ? 'shared' : pushSettings().on ? '' : 'off'; }
  function pushKey() { return LIVE && Live.session() ? PUSH_KEY + Live.session().email : ''; }
  /** The address this device is saved under ('' when it isn't): only this device knows it. */
  function pushHere() { try { return (pushKey() && localStorage.getItem(pushKey())) || ''; } catch (e) { return ''; } }
  function pushKeep(address) { try { localStorage.setItem(pushKey(), address); return true; } catch (e) { return false; } }
  /** fn() is called when this device must stop at once: the phone's part ends the browser's own subscription, so nothing can arrive here even
   *  when the record can't be reached any more (offline, or signed out already). */
  function onPushForget(fn) { pushOuts.push(fn); }
  /** This device forgets its address (every sign-in's, as in a wipe) and stops. */
  function pushForget() {
    var had = false;
    try { Object.keys(localStorage).forEach(function (k) { if (k.indexOf(PUSH_KEY) === 0) { had = true; localStorage.removeItem(k); } }); } catch (e) { /* private window */ }
    pushRecs = {}; pushAsking = {}; pushHad = { who: '', ids: {} }; pushGen++; clearTimeout(pushTimer); pushTimer = null;
    if (had) pushOuts.forEach(function (fn) { try { fn(); } catch (e) { console.error('notifications', e); } });
  }
  /** One person's record on this sign-in: asked for once (one read), then as this device last saw or saved it. */
  function pushRec(pid, fresh) {
    if (!fresh && pushRecs[pid]) return Promise.resolve(pushRecs[pid]);
    if (pushAsking[pid]) return pushAsking[pid];
    var gen = pushGen;
    return (pushAsking[pid] = Live.pushGet(pid).then(function (r) { r = r || { subs: [] }; if (gen === pushGen) { delete pushAsking[pid]; pushRecs[pid] = r; } return r; },
      function (e) { if (gen === pushGen) delete pushAsking[pid]; throw e; }));
  }
  /** The signed-in person's own, for a screen: { r, m, c: true or false, devices: [{ kind, month, here }] } – never an address. fresh: ask again. */
  function pushMine(fresh) {
    var why = pushWhy(); if (why && why !== 'off') return refuse(why);
    return pushRec(user.id, fresh).then(function (r) {
      var at = pushHere();
      return { r: Push.wants(r, 'r'), m: Push.wants(r, 'm'), c: Push.wants(r, 'c'),
        devices: (r.subs || []).map(Push.read).filter(Boolean).map(function (d) { return { kind: d.kind, month: d.month, here: !!at && d.address === at }; }) };
    });
  }
  /** A change that waits, laid on what this page knows of the record – also one made in another tab (Live outLocal). */
  function pushLay(pid, c) { var kept = pushRecs[pid], next = kept && Push.change(kept, c); if (next) pushRecs[pid] = Object.assign({}, kept, next); }
  /** One change to one person's record (Push.change), at once or, offline, when the signal is back. Then the church office is told, if it is that kind. */
  function pushChange(pid, c) {
    if (offline()) {
      pushLay(pid, c);
      return Live.pushQueue(pid, c);
    }
    var gen = pushGen;
    return Live.pushSet(pid, c).then(function (x) { if (gen === pushGen) pushRecs[pid] = x.now; pushTold(pid, x.was, x.now); return x; });
  }
  /** The serving notifications have stopped for someone with a scheduled position still to come: one note to the church office, as for email and SMS. */
  function pushTold(pid, was, now2) {
    try {
      if (!user || previewRole || myIds().indexOf(pid) < 0 || !pushSettings().on) return;   // switched off for the whole church: nothing stops for them
      var turns = Remind.comingTurns(pid, all('assignments').filter(function (a) { return !RosterCore.isDraft(a); }), all('services'), Date.now());
      if (Push.told(was, now2, turns)) remindOffNotes(pid, ['push']);
    } catch (e) { console.error('notifications', e); }
  }
  /** Everyone on this sign-in: a device is theirs together (a couple who share an email address), so each has it in their own record. */
  function pushEach(c) { return Promise.all(myIds().map(function (pid) { return pushChange(pid, c); })); }
  function pushAudit(words, ids) { (ids || myIds()).forEach(function (pid) { audit(words, 'pushTo/' + pid); }); }
  /**
   * Save this device, once the phone itself has said yes: d = { address, p256dh, auth, kind: 'android', 'ios' or 'desk' }. Called again about once
   * a month it only renews the month; with another address (the browser changed it) it takes the old one's place. Resolves true.
   * Never saved for someone on the sign-in who has left or died (Live.pushSet).
   */
  function pushSave(d) {
    var why = pushWhy(); if (why) return refuse(why);
    if (blocked('pushTo', { id: user.id })) return refuse('view only');
    var e = Push.make(d, Date.now()), at = pushHere(), c = { add: e };
    if (!e) return refuse('This device can’t be used for notifications.');
    if (at && at !== Push.addressOf(e)) c.drop = at;
    if (!pushKeep(Push.addressOf(e))) return refuse('This device can’t be used for notifications.');   // kept nowhere: it could never be taken off at sign-out
    var saved = 0, bad = null;
    return Promise.all(myIds().map(function (pid) { return pushChange(pid, c).then(function (x) { if (x && x.gone) return; saved++; if (!at) pushAudit('Notifications on a phone or computer: on', [pid]); }, function (x) { bad = bad || x; }); })).then(function () {
      if (!saved && !bad) { pushForget(); throw new Error('left'); }   // marked as having left, on a phone still signed in: this device stops
      if (!saved && !at) try { localStorage.removeItem(pushKey()); } catch (y) { /* private window */ }   // saved for nobody: nothing to take off later
      if (bad) throw bad;
      return true;
    });
  }
  /** Take this device off, for everyone on the sign-in, and stop here at once. Resolves true when there was one. */
  function pushRemove() {
    var at = pushHere(); if (!at) return Promise.resolve(false);
    if (blocked('pushTo', { id: user && user.id })) return refuse('view only');
    pushAudit('Notifications on a phone or computer: off');
    var done = pushEach({ drop: at }); pushForget();
    return done.then(function () { return true; });
  }
  /** One of the signed-in person's three switches: kind 'r' (serving), 'm' (messages) or 'c' (pastoral care). */
  function pushSwitch(kind, on) {
    var why = pushWhy(); if (why && why !== 'off') return refuse(why);
    if (Push.KINDS.indexOf(kind) < 0) return refuse('No such switch');
    if (blocked('pushTo', { id: user.id })) return refuse('view only');
    var c = {}; c[kind] = !!on;
    return pushChange(user.id, c).then(function (x) { if (!x || x.wrote) pushAudit('Changed which notifications they get', [user.id]); return true; });
  }
  /** This session ends here (signing out, the shared-computer tick): the device goes from the record while it still can, and stops in any case.
   *  Never an error: what stays behind is taken off by the robot, once the browser's subscription has ended (onPushForget). */
  function pushLeave() {
    var at = pushHere(); if (!at) return Promise.resolve();
    var can = !!user && !previewRole && !quietNo(), done = can ? myIds().map(function (pid) { return pushChange(pid, { drop: at }).catch(function () {}); }) : [];
    if (can) pushAudit('Notifications on a phone or computer: off');
    pushForget();
    return Promise.all(done);
  }
  /**
   * A message has arrived while the app is open in front of them: their record says so (seen, the server's time), so that the robot sends no
   * nudge for it. At most once every 5 minutes; one that arrives sooner is noted when the 5 minutes are over, if the app is still in
   * front of them. Only for someone with a device: that costs one read, once, the first time a message arrives after the app is opened.
   */
  function pushSeen(pid) {
    if (pushWhy() || quietNo() || pid !== user.id || pushTimer || hiddenNow()) return;
    var gen = pushGen;
    pushRec(pid).then(function (r) {
      if (gen !== pushGen || !Push.hasDevice(r) || pushTimer) return;
      var go = function () {
        pushTimer = null;
        if (pushWhy() || quietNo() || !user || user.id !== pid || hiddenNow()) return;
        r = pushRecs[pid] || r; r.seenMs = Date.now(); Live.pushSeen(pid);
      };
      var left = Push.SEEN_EVERY - (Date.now() - (r.seenMs || 0));
      if (left <= 0) go(); else pushTimer = setTimeout(go, left);
    }, function () { /* no connection: a nudge too many at most */ });
  }
  /** After anything arrived from the database: is there a message for this person that this page hadn't yet? When the page opens: one that no
   *  device of theirs has noted as received. Looks only at what the page holds already. */
  function pushArrived() {
    if (pushWhy()) return;
    var first = pushHad.who !== user.id, had = first ? {} : pushHad.ids, next = {}, any = false;
    all('messages').forEach(function (m) {
      if ((m.to || []).indexOf(user.id) < 0 || m.fromId === user.id) return;
      next[m.id] = 1;
      if (!had[m.id] && (first ? (m.deliveredBy || []).indexOf(user.id) < 0 && (m.readBy || []).indexOf(user.id) < 0 : true)) any = true;
    });
    pushHad = { who: user.id, ids: next };
    if (any) pushSeen(user.id);
  }
  if (LIVE) remoteListeners.push(function () { try { pushArrived(); } catch (e) { console.error('notifications', e); } });
  function hiddenNow() { return typeof document !== 'undefined' && document.hidden === true; }
  /** Someone has left or died: their devices go at once, without being read and without a word to anyone, whichever Administrator or Pastor records
   *  it (firestore.rules pushTo: once the person's own record says so, and that was sent just before this). Rules older than step push-leavers
   *  refuse it to a Pastor without the "people" tick: quietly. Nothing at a church that has never had notifications on; one that switched
   *  them off again may still hold devices, so there they go too. */
  function pushGone(pid) { if (LIVE && !previewRole && (settings() || {}).push && Live.recordsGone()) Live.pushDelete(pid); }
  /** After any save: someone has left or died (their copy goes at once), a person's address or name changed (their copy), or someone's
   *  days away (theirs, as dates). was: the record as the database held it before (Live.saved – "Mark as left" changes the screen's
   *  copy in place, so prev already says active false). */
  function remindAfter(c, obj, prev, was) {
    if (!obj || previewRole) return;
    try {
      if (c === 'people' && Remind.gone(obj)) {   // left or died: deleted when it changes to that (an import of former members writes nothing)
        var before = was || prev; if (before && !Remind.gone(before)) { dropRemindCopy(obj.id); pushGone(obj.id); }
        // Someone who had left has died (or the other way round): older rules may have kept their devices the first time
        else if (before && ['active', 'category', 'deceasedAt'].some(function (k) { return (before[k] || '') !== (obj[k] || ''); })) pushGone(obj.id);
        return;
      }
      if (c === 'people' && (!prev || ['email', 'mobile', 'firstName', 'preferredName'].some(function (k) { return (prev[k] || '') !== (obj[k] || ''); })) && (reminders().remindOn || (settings() || {}).careRemindOn === true)) syncRemindCopy(obj.id);
      if (c === 'blockouts' && obj.personId) syncAwayDates(obj.personId);
    } catch (e) { console.error('reminders', e); }
  }
  /** The day-before message in this person's language: what and when, every scheduled position of theirs that day (Remind.dayText). */
  function dayBeforeWords(x) {
    var I = typeof I18n !== 'undefined' ? I18n : null, d = x.date.split('-').map(Number), day = new Date(Date.UTC(d[0], d[1] - 1, d[2]));
    var label = I ? I.dow()[day.getUTCDay()] + ' ' + d[2] + ' ' + I.mon()[d[1] - 1] : x.date;
    var items = x.turns.map(function (t) {
      var sv = get('services', t.serviceId) || {}, po = get('positions', t.positionId) || {}, tm = get('teams', t.teamId || po.teamId) || {};
      return { time: sv.time || '', role: po.name || tm.name || '' };
    });
    return Remind.dayText(label, items, I ? I.t : null);
  }
  /**
   * Called by the app every so often (js/mod-rosters.js): this person's own copy for the robot, their days away that repeat, and – the roster team's app – the
   * copies of everyone serving soon. lang: the language the app is in (for the robot's emails). Their own reminders and a leader's
   * "still to answer" are no longer written (one shape for notes, step 2a): this phone works them out from the scheduled positions it
   * holds and shows them in Messages (workedOut, js/notes.js). Returns how many messages it wrote: none. Nothing while reminders are
   * off, offline, or viewing as someone else.
   */
  function remindTick(lang) {
    if (!user || previewRole || offline() || (LIVE && Live.quotaView()) || !reminders().remindOn) return 0;
    syncAwayDates(user.id, true);   // days away that repeat: the next 16 weeks
    syncRemindCopy(user.id, lang === undefined ? undefined : String(lang || '').slice(0, 10));
    syncRemindCopies();
    return 0;
  }
  /** A team's leaders (person ids) and who makes its roster ('office' or 'leaders'): Administrators, Pastors and Roster coordinators. */
  function setTeamLeaders(teamId, ids, rosteredBy, quiet) {
    if (blocked()) return false;
    var t = get('teams', teamId); if (!t || previewRole || !(rosterOffice() || isPastor())) return false;
    t = copy(t); var were = t.leaderIds || []; t.leaderIds = (ids || []).filter(function (x, i) { return x && ids.indexOf(x) === i; });
    leadStamp(t, were, quiet);
    if (rosteredBy) t.rosteredBy = rosteredBy === 'leaders' ? 'leaders' : 'office';
    put('teams', t, 'Team ' + t.name + ': ' + t.leaderIds.length + ' leader(s), rostered by ' + (t.rosteredBy === 'leaders' ? 'its leaders' : 'the office'));
    return true;
  }
  /** Since when someone new leads this department (leadSince: { person id: time }), so their own phone can tell them once (js/notes.js newLeader):
   *  part of the write that appoints them, and gone when they lead it no more, or at the next change of its leaders after 30 days. Never for
   *  who led it already (nobody can tell since when), nor for quiet: a duplicate's other record, which leads on. By whoever appoints them, a Pastor
   *  without the roster tick too (firestore.rules teams); while the database still has the rules from before that, Live.putTeam saves without it. */
  function leadStamp(t, were, quiet) {
    var had = t.leadSince || {}, since = {}, at = now();
    t.leaderIds.forEach(function (id) {
      if (were.indexOf(id) < 0) { if (id !== quiet) since[id] = at; }
      else if (had[id] && Date.now() - Remind.msOf(had[id]) < Notes.LEAD_DAYS * 864e5) since[id] = had[id];
    });
    if (Object.keys(since).length) t.leadSince = since; else delete t.leadSince;
  }
  /** Someone left, died or was deleted: they lead no team any more. keepId: a duplicate's other record, which leads instead.
   *  Also a department they lead no more that still says since when they did (from before a Pastor without the roster tick could take it out). */
  function dropTeamLeader(personId, keepId) {
    all('teams').slice().forEach(function (t) {
      if ((t.leaderIds || []).indexOf(personId) < 0 && !(t.leadSince || {})[personId]) return;
      setTeamLeaders(t.id, (t.leaderIds || []).map(function (x) { return x === personId ? keepId || '' : x; }), '', keepId);
    });
  }
  /** Yes to someone who offered to join a team (the roster team, or that team's leader): the skill and the end of the offer in one
   *  write, so the offer can't go without the person being on the team. The rules look the offer up (offerId). It carries the whole choice
   *  they made (how often, services, a service's own "how often", breaks). Resolves the skill. */
  function acceptJoin(offerId, frequency, auditText) {
    if (blocked()) return refuse('view only');
    var o = get('serveOffers', offerId); if (!o) return refuse('That didn’t work – please try again');
    var one = o.slot && o.slot !== 'any' ? [o.slot] : null;   // asked about one service, and no longer in the position: there
    var k = tidyHere({ id: o.personId + '_' + o.positionId, personId: o.personId, positionId: o.positionId, frequency: o.frequency || frequency || '', times: one || (o.times || []).slice(),
      at: copy(o.at), pause: copy(o.pause), offerId: o.id, createdAt: now(), updatedAt: now() });
    return (LIVE ? Live.joinTeam(k, o.id) : Promise.resolve()).then(function () {
      db.skills = all('skills').filter(function (x) { return x.id !== k.id; }).concat([k]);
      dropOffers([o.id]); dropStops(stopsOf(k.personId, k.positionId));
      if (auditText) audit(auditText, 'serveOffers/' + o.id);
      save(); changed(); return k;
    });
  }
  /* ---------- how someone serves: one record for each person and position (skills; docs/architecture/handover/per-service-frequency-design.md) ----------
   * What the screens may call, and what each answers: docs/architecture/handover/per-service-frequency-screens-sonnet.md. A screen never
   * writes skills itself, and never works out whether something is saved at once or asked for: `how` says it –
   *   'saved'  saved now (it serves no more than before, or anyone may join this position)
   *   'sent'   nothing changed yet: the church office has been asked
   *   'both'   what serves less is saved now, the rest has been asked for
   *   'same'   there was nothing to change.
   * Reading: Serving.choice, RosterCore.freqAt. Never offline: Offline.WAIT has no skills or serveOffers, so blocked() refuses. */
  function serveDay() { return RosterCore.churchDay(Date.now()); }
  /** A new record's id is the person and the position, so there is only ever one (the rules insist on it for everyone but the church office);
   *  '' when that one is there already. */
  function skillId(k) { var id = k.personId && k.positionId ? k.personId + '_' + k.positionId : ''; return id && !get('skills', id) ? id : ''; }
  /** Serving.tidy, laid on the record itself: what is saved is always the tidy form (how often is a known word, no ended breaks, no line for
   *  a service they don't serve at). Nothing is ever rewritten just to bring it up to date. */
  function tidyHere(k) {
    if (typeof Serving === 'undefined') return k;
    var t = Serving.tidy(k, get('positions', k.positionId), settings() || {}, serveDay());
    k.frequency = t.frequency; k.times = t.times;
    ['at', 'pause'].forEach(function (b) { if (t[b]) k[b] = t[b]; else delete k[b]; });
    return k;
  }
  /** Every record someone has for a position: one, but older ones may have more (the first counts: RosterCore.oneEach). */
  function servingOf(personId, positionId) { return all('skills').filter(function (k) { return k.personId === personId && k.positionId === positionId; }); }
  /** Their own requests about a position (never to join a team: teams-design.md 13.1). */
  function askedOf(personId, positionId) { return all('serveOffers').filter(function (o) { return o.personId === personId && o.positionId === positionId && o.kind !== 'team'; }); }
  function dropOffers(ids) { db.serveOffers = all('serveOffers').filter(function (x) { return ids.indexOf(x.id) < 0; }); }
  function idsOf(list) { return list.map(function (x) { return x.id; }); }
  /* The record of a stop (step 11b, 24 Dec 2026): how the church office learns that someone stopped serving by their own choice, also when
   * they had no coming places. The note a deleted record leaves (goneStaff) doesn't say who deleted it, so the person's own app leaves this in
   * the very write that deletes their record: a serveOffers record { personId, positionId, kind: 'stop', status: 'waiting', createdAt,
   * updatedAt } whose id starts with STOP_ID. The rules have always let a person write one, in their own name only; it is read by the person,
   * the roster team and the Rector, never by a department's leaders (it has no teamId). An older app's request to stop has an id of the old
   * kind ("so…") and is still a request. Kept apart from the requests as db.serveStops, so no screen takes one for a request. It goes when they
   * serve there again, and after 30 days (tidyStops; the owner, 24 Dec 2026).
   * The church office taking someone off leaves the same record with byOffice: true, in the write that takes them off (takeOff) – only when
   * they still have coming places, as only then there is a line. A volunteer can't write byOffice (firestore.rules serveOffers okAsk). So the
   * line knows which it was on every phone of the office, also one that was closed. No record (an older version, on either phone): it says
   * only that they no longer serve there. */
  var STOP_ID = 'stopped', STOP_DAYS = 30;
  function isStop(o) { return o.kind === 'stop' && String(o.id).indexOf(STOP_ID) === 0; }
  function stopsOf(personId, positionId) { return all('serveStops').filter(function (o) { return o.personId === personId && o.positionId === positionId; }); }
  /** These stops are over (only those this phone holds: the church office's, and the person's own). Quiet: one that stays behind goes with tidyStops. */
  function dropStops(list) {
    var ids = idsOf(list); if (!ids.length) return;
    db.serveStops = all('serveStops').filter(function (o) { return ids.indexOf(o.id) < 0; });
    if (LIVE) Live.dropStops(ids);
  }
  /** The church office took someone off (k: their record): a stop from before they served there again says nothing about this. */
  function takenOffByOffice(k) { dropStops(stopsOf(k.personId, k.positionId).filter(function (o) { return (k.createdAt || '') >= (o.createdAt || ''); })); }
  /** The church office takes someone off a position (a person's page → Edit volunteering): the record goes, and – when they still have coming
   *  places there – the record that it was the office goes with it, in the same write (STOP_ID). False when nothing was done. */
  function takeOff(personId, positionId, auditText) {
    if (blocked()) return false;
    var list = servingOf(personId, positionId); if (!list.length || !rosterOffice()) return false;
    var left = RosterCore.staleParts({ skills: all('skills').filter(function (k) { return list.indexOf(k) < 0; }), services: all('services'),
      assignments: all('assignments').filter(function (a) { return a.personId === personId && a.positionId === positionId; }) }, serveDay()), t = now();
    var off = left.clear.length + left.stay.length + left.look.length ? { id: uid(STOP_ID), personId: personId, positionId: positionId, kind: 'stop', byOffice: true, status: 'waiting', createdAt: t, updatedAt: t } : null;
    list.slice(1).forEach(function (k) { remove('skills', k.id); });
    remove('skills', list[0].id, auditText, off);
    return true;
  }
  /** Refused by the database (someone else changed it meanwhile, or older rules) or no connection: said plainly, never in the database's words. */
  function serveFail(e) { console.warn('serving', e && (e.code || e.message)); return refuse(e && e.plain ? e.message : 'That didn’t work – please try again'); }
  /** The position, my record there and whether anyone may join it. */
  function myPlace(positionId) {
    var pos = get('positions', positionId), list = user ? servingOf(user.id, positionId) : [];
    return { pos: pos, list: list, k: list[0] || null, open: !!pos && Serving.joinMode(pos) === 'open' };
  }
  /** What serveChange would do with this choice, without doing it (so a screen can say it before the tap): { how, save, ask }. */
  function servePlan(positionId, wanted) {
    var p = myPlace(positionId); if (!p.k) return { how: 'same', save: null, ask: [] };
    var cut = Serving.split(p.k, p.pos, settings(), wanted, serveDay(), p.open);
    return { how: cut.save ? (cut.ask.length ? 'both' : 'saved') : cut.ask.length ? 'sent' : 'same', save: cut.save, ask: cut.ask };
  }
  /**
   * A person's own new choice for a position they serve in. wanted: the whole of it – { frequency, times, at }, and pause only when a break
   * changes with it ({} ends them all). What serves less is saved now; the rest becomes one waiting request for each service (note: the
   * person's own words for the church office, on each). A new request takes the place of the one waiting about the same service; one about a
   * service this choice changes, or an older app's whole answer, goes. Resolves { how, record, requests }. If the first part was saved and a
   * request then couldn't be sent it rejects with a plain message and saved: true.
   */
  function serveChange(positionId, wanted, note) {
    if (blocked()) return refuse('view only');
    var p = myPlace(positionId); if (!p.k || !p.pos) return refuse('That didn’t work – please try again');
    var cut = Serving.split(p.k, p.pos, settings(), wanted, serveDay(), p.open), mine = askedOf(user.id, positionId), whole = cut.touched.length > 0 || cut.ask.length > 0;
    if (!cut.save && !cut.ask.length) return Promise.resolve({ how: 'same', record: p.k, requests: [] });
    var asks = cut.ask.map(function (q) {
      var o = { id: uid('so'), personId: user.id, positionId: positionId, kind: 'change', frequency: q.frequency };
      if (q.slot) o.slot = q.slot; else { o.times = q.times || []; if (q.at) o.at = q.at; }
      o.note = String(note || '').trim().slice(0, 300); o.status = 'waiting'; o.createdAt = now(); o.updatedAt = o.createdAt;
      return o;
    });
    var again = {}; asks.forEach(function (o) { again[o.slot || ''] = 1; });
    var gone = mine.filter(function (o) {   // no longer what they want, and nothing takes its place (that goes first)
      if (o.status !== 'waiting' || again['']) return whole;   // an answer they have seen ("Not now"); or the whole choice is asked for now, in the place of every other
      if (!o.slot) return o.frequency === 'break' ? !!cut.save : whole;
      return cut.touched.indexOf(o.slot) >= 0 && !again[o.slot];
    });
    var out = { how: cut.save ? (asks.length ? 'both' : 'saved') : 'sent', record: p.k, requests: asks };
    var first = cut.save ? serveSave(p.k, cut.save, gone, 'Changed how they serve: ' + p.pos.name) : Promise.resolve(null);
    return first.then(function (k) {
      if (k) out.record = k;
      return asks.reduce(function (before, o) { return before.then(function () { return serveAsk(o, 'Asked to change how they serve: ' + p.pos.name); }); }, Promise.resolve());
    }).then(function () { return cut.save ? null : serveSave(p.k, null, gone.filter(function (o) { return get('serveOffers', o.id); })); }).then(function () { return out; }, function (e) {
      if (out.record === p.k) return serveFail(e);
      var x = new Error('What serves less was saved. The rest couldn’t be sent – please try again.'); x.saved = true; x.plain = true; throw x;
    });
  }
  /** The record as it now is (next: null – unchanged) and the requests that go, in one write. Resolves the saved record, or null. */
  function serveSave(k, next, gone, auditText) {
    var ids = idsOf(gone); if (!next && !ids.length) return Promise.resolve(null);
    if (next) next.updatedAt = now();
    return (LIVE ? Live.serveOwn(next, ids) : Promise.resolve()).then(function () {
      if (next) db.skills = all('skills').map(function (x) { return x.id === k.id ? next : x; });
      dropOffers(ids);
      if (next && auditText) audit(auditText, 'skills/' + k.id);
      save(); changed(); return next || null;
    });
  }
  /** One waiting request, in the place of any about the same service, in one write. */
  function serveAsk(o, auditText) {
    var was = idsOf(askedOf(o.personId, o.positionId).filter(function (x) { return x.status !== 'waiting' || (x.slot || '') === (o.slot || ''); }));
    return (LIVE ? Live.serveAsk(o, was) : Promise.resolve()).then(function () {
      dropOffers(was); db.serveOffers = all('serveOffers').concat([o]);
      if (auditText) audit(auditText, 'serveOffers/' + o.id);
      save(); changed(); return o;
    });
  }
  /**
   * Take a break, at once: slot – one service, or '' ('*') for the whole position; until – its last day (yyyy-mm-dd, today or later), or ''
   * for "until I say". Published scheduled positions stay. Resolves { how, record, requests }: 'saved'; 'same' when the whole position is on a
   * break with no end already; 'sent' only for a record with a word this version doesn't know, on a position where someone looks first.
   */
  function takeBreak(positionId, slot, until, note) {
    if (blocked()) return refuse('view only');
    var p = myPlace(positionId), key = slot && slot !== '*' ? slot : '*', end = until || '', day = serveDay(), k = p.k; if (!k || !p.pos) return refuse('That didn’t work – please try again');
    if (end && (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(end) || end < day)) return refuse('Please choose a day from today on.');
    if (key !== '*' && !Serving.skillSlots(k, p.pos, settings()).some(function (x) { return x.id === key; })) return refuse('That didn’t work – please try again');
    if (k.frequency === 'break' && !p.open) return end ? refuse('You are already taking a break here. Choose Change to say when and how often you can serve again.') : Promise.resolve({ how: 'same', record: k, requests: [] });
    var pause = Object.assign({}, k.pause); pause[key] = end;
    if (!p.open && !Serving.eases(Object.assign({}, k), k)) {   // a word on the record nobody knows: only the church office can change it
      var o = { id: uid('so'), personId: user.id, positionId: positionId, kind: 'change', frequency: 'break', note: [String(note || '').trim(), end].filter(Boolean).join(' · ').slice(0, 300), status: 'waiting', createdAt: now(), updatedAt: now() };
      if (key !== '*') o.slot = key;
      return serveAsk(o, 'Asked for a break: ' + p.pos.name).then(function () { return { how: 'sent', record: k, requests: [o] }; }, serveFail);
    }
    return serveChange(positionId, { frequency: k.frequency, times: k.times, at: k.at, pause: pause });
  }
  /**
   * "I'm back", at once: slot – one service's break, or '' ('*') for the whole position's (breaks of single services stay). A record with the
   * old word "break" has lost how often they served: frequency says it (every 2 weeks if left out), and where someone looks first that is a
   * request ('sent'). Resolves { how, record, requests }.
   */
  function endBreak(positionId, slot, frequency) {
    if (blocked()) return refuse('view only');
    var p = myPlace(positionId), k = p.k, key = slot && slot !== '*' ? slot : '*'; if (!k || !p.pos) return refuse('That didn’t work – please try again');
    var old = k.frequency === 'break', pause = Object.assign({}, k.pause);
    if (!old && !(key in pause)) return Promise.resolve({ how: 'same', record: k, requests: [] });
    delete pause[key];
    return serveChange(positionId, { frequency: old ? frequency || Serving.USUAL_FREQ : k.frequency, times: k.times, at: k.at, pause: pause });
  }
  /** Stop serving in a position, at once: the record goes, and every request about it; the record of the stop, which tells the church office
   *  (STOP_ID), is part of the same write. Published scheduled positions stay until the person
   *  says they can't make it; the church office's app clears drafts (clearDrafts). Where someone looks first they can't put themselves back.
   *  Resolves { how: 'saved', record: null, requests: [] }. */
  function stopServing(positionId) {
    if (blocked()) return refuse('view only');
    var p = myPlace(positionId); if (!p.k) return refuse('That didn’t work – please try again');
    var ids = idsOf(p.list), asks = idsOf(askedOf(user.id, positionId)), old = idsOf(stopsOf(user.id, positionId)), t = now();
    var stop = { id: uid(STOP_ID), personId: user.id, positionId: positionId, kind: 'stop', status: 'waiting', createdAt: t, updatedAt: t };
    return (LIVE ? Live.serveStop(ids, asks.concat(old), stop) : Promise.resolve()).then(function () {
      db.skills = all('skills').filter(function (x) { return ids.indexOf(x.id) < 0; }); dropOffers(asks);
      db.serveStops = all('serveStops').filter(function (x) { return old.indexOf(x.id) < 0; }).concat([stop]);
      audit('Stopped serving: ' + ((p.pos || {}).name || positionId), 'skills/' + ids[0]);
      save(); changed(); return { how: 'saved', record: null, requests: [] };
    }, serveFail);
  }
  /**
   * Join a position with a whole choice: { frequency (left out: Serving.JOIN_FREQ), times, at, pause }. Where anyone may join, the person is on
   * it at once ('saved', record); otherwise the church office and the department's leaders are asked ('sent', requests: [the request]). An
   * earlier request about this position goes. The screen tells the leaders and shows the welcome, as before.
   */
  function joinServing(positionId, wanted, note) {
    if (blocked()) return refuse('view only');
    var p = myPlace(positionId), w = wanted || {}; if (!user || !p.pos || p.k) return refuse('That didn’t work – please try again');
    var k = tidyHere({ id: user.id + '_' + positionId, personId: user.id, positionId: positionId, frequency: w.frequency || Serving.JOIN_FREQ, times: (w.times || []).slice(), at: copy(w.at), pause: copy(w.pause), createdAt: now(), updatedAt: now() });
    var was = askedOf(user.id, positionId), gone = idsOf(was);
    if (p.open) return (LIVE ? Live.serveJoin(k, gone) : Promise.resolve()).then(function () {
      db.skills = all('skills').concat([k]); dropOffers(gone); dropStops(stopsOf(k.personId, k.positionId));
      audit('Joined a team: ' + p.pos.name, 'skills/' + k.id);
      save(); changed(); return { how: 'saved', record: k, requests: [] };
    }, serveFail);
    var o = { id: uid('so'), personId: user.id, positionId: positionId, teamId: p.pos.teamId || '', kind: 'join', frequency: k.frequency, times: k.times, note: String(note || '').trim().slice(0, 300), status: 'waiting', createdAt: now(), updatedAt: now() };
    if (k.at) o.at = k.at;
    was.forEach(function (x) { x.slot = o.slot; });   // every earlier one is replaced, whatever it was about
    return serveAsk(o, 'Offered to serve: ' + p.pos.name).then(function () { return { how: 'sent', record: null, requests: [o] }; }, serveFail);
  }
  /**
   * The church office says yes to a request to change or stop (or to join, for someone already in the position): only what was asked changes –
   * one service, the shared "how often", or an older app's whole answer – on the record as it is now (Serving.applyChange, then tidy), and the
   * request goes, in one write. No longer in the position: they are added with what was asked (acceptJoin). Resolves the record; null for a stop.
   */
  function answerServing(offerId, auditText) {
    if (blocked()) return refuse('view only');
    if (!rosterOffice()) return refuse('Only the roster team can change this.');
    var o = get('serveOffers', offerId); if (!o || o.kind === 'team') return refuse('That didn’t work – please try again');
    var list = servingOf(o.personId, o.positionId), k = list[0], stop = o.kind === 'stop';
    if (!k && !stop) return acceptJoin(offerId, Serving.USUAL_FREQ, auditText);
    var next = stop ? null : tidyHere(Serving.applyChange(copy(k), get('positions', o.positionId), o)), ids = stop ? idsOf(list) : [];
    if (next) next.updatedAt = now();
    var write = !LIVE ? Promise.resolve() : next ? Live.joinTeam(next, o.id) : Live.lineupWrite(null, [], ids.map(function (id) { return 'skills/' + id; }).concat(['serveOffers/' + o.id]));
    return write.then(function () {
      db.skills = all('skills').filter(function (x) { return ids.indexOf(x.id) < 0; }).map(function (x) { return next && x.id === next.id ? next : x; });
      dropOffers([o.id]); if (next) dropStops(stopsOf(o.personId, o.positionId)); else list.forEach(takenOffByOffice);
      if (auditText) audit(auditText, 'serveOffers/' + o.id);
      save(); changed(); return next;
    }, serveFail);
  }
  /** The church office adds people to a position, all with one choice ({ frequency (left out: Serving.JOIN_FREQ), times, at }), in one write.
   *  Someone already there is left as they are. Resolves { added: [person ids], already: [person ids] }. */
  function addServing(positionId, personIds, choice) {
    if (blocked()) return refuse('view only');
    if (!rosterOffice()) return refuse('Only the roster team can change this.');
    var pos = get('positions', positionId), w = choice || {}; if (!pos) return refuse('That didn’t work – please try again');
    var out = { added: [], already: [] }, list = [];
    (personIds || []).filter(function (id, i, a) { return id && a.indexOf(id) === i; }).slice(0, 400).forEach(function (pid) {
      if (servingOf(pid, positionId).length) { out.already.push(pid); return; }
      out.added.push(pid);
      list.push(tidyHere({ id: pid + '_' + positionId, personId: pid, positionId: positionId, frequency: w.frequency || Serving.JOIN_FREQ, times: (w.times || []).slice(), at: copy(w.at), createdAt: now(), updatedAt: now() }));
    });
    if (!list.length) return Promise.resolve(out);
    return (LIVE ? Live.pairWrite('skills', list) : Promise.resolve()).then(function () {
      db.skills = all('skills').concat(list); list.forEach(function (k) { dropStops(stopsOf(k.personId, k.positionId)); });
      audit('Added to a team: ' + list.length + ' in ' + pos.name, 'positions/' + positionId);
      save(); changed(); return out;
    }, serveFail);
  }
  /** The church office changes how someone serves in a position they are in: the whole choice, { frequency, times, at }, saved at once whatever it
   *  is; pause only when the breaks change too. "Still learning" stays. Resolves the record. */
  function setServing(personId, positionId, choice) {
    if (blocked()) return refuse('view only');
    if (!rosterOffice()) return refuse('Only the roster team can change this.');
    var k = copy(servingOf(personId, positionId)[0]), w = choice || {}; if (!k) return refuse('That didn’t work – please try again');
    if (k.frequency === 'break' && !w.pause) k.pause = { '*': '' };   // the old word is a break of the position: it stays one until the office says otherwise
    k.frequency = w.frequency || (k.frequency === 'break' ? Serving.USUAL_FREQ : k.frequency); k.times = (w.times || []).slice(); k.at = copy(w.at); if (w.pause) k.pause = copy(w.pause);
    tidyHere(k); k.updatedAt = now();
    return (LIVE ? Live.pairWrite('skills', [k]) : Promise.resolve()).then(function () {
      db.skills = all('skills').map(function (x) { return x.id === k.id ? k : x; }); dropStops(stopsOf(personId, positionId));
      audit('Changed how someone serves: ' + ((get('positions', positionId) || {}).name || positionId), 'skills/' + k.id);
      save(); changed(); return k;
    }, serveFail);
  }
  /** The church office marks someone as still learning in a position, or signed off (on: true or false). Resolves the record. */
  function setLearning(personId, positionId, on) {
    if (blocked()) return refuse('view only');
    if (!rosterOffice()) return refuse('Only the roster team can change this.');
    var list = servingOf(personId, positionId).map(copy); if (!list.length) return refuse('That didn’t work – please try again');
    list.forEach(function (k) { if (on) k.trainee = true; else delete k.trainee; tidyHere(k); k.updatedAt = now(); });
    return (LIVE ? Live.pairWrite('skills', list) : Promise.resolve()).then(function () {
      db.skills = all('skills').map(function (x) { return list.filter(function (k) { return k.id === x.id; })[0] || x; }); dropStops(stopsOf(personId, positionId));
      audit((on ? 'Still learning: ' : 'Signed off: ') + ((get('positions', positionId) || {}).name || positionId), 'skills/' + list[0].id);
      save(); changed(); return list[0];
    }, serveFail);
  }

  /* ---------- scheduled positions that no longer match (per-service-frequency-design.md 4.6) ----------
   * Someone stopped, dropped a service or took a break. The church office's app clears their draft places (RosterCore.staleParts says which:
   * never a published one, never one put there by hand while they still serve in that position), and says what it cleared and what stays, on
   * the office's own phones only (js/notes.js unmatched): nothing is written for the line. Once a draft is cleared only this device knows
   * there was one, so how many is kept here for 14 days (ids and counts, never names; wiped with the worked-out notes: noteWipe). */
  var CLEARED_KEY = here('church_hub_cleared:'), CLEARED_DAYS = 14, clearing = false, clearTried = {};
  function clearedKey() { return noteKey() ? CLEARED_KEY + noteKey().slice(NOTE_KEY.length) : ''; }
  /** What this device cleared in the last 14 days: [{ p: person, q: position, why, s: [services], n, at (ms) }]; add: one more to keep. */
  function clearedKept(add) {
    var k = clearedKey(), list = []; if (!k) return [];
    if (noteHere[k]) list = copy(noteHere[k]);
    else if (lateOnDevice()) try { list = JSON.parse(localStorage.getItem(k) || '[]'); } catch (e) { list = []; }
    list = (Array.isArray(list) ? list : []).filter(function (x) { return x && x.n > 0 && Date.now() - x.at < CLEARED_DAYS * 864e5; });
    if (add) {
      var same = list.filter(function (x) { return x.p === add.p && x.q === add.q && x.why === add.why; })[0];
      if (same) { same.n += add.n; same.at = add.at; same.s = (same.s || []).concat(add.s).filter(function (x, i, a) { return a.indexOf(x) === i; }); } else list.push(add);
      list = list.slice(-200); noteHere[k] = list; workMemo = null;
      if (lateOnDevice()) try { localStorage.setItem(k, JSON.stringify(list)); delete noteHere[k]; } catch (e) { /* no room: this page keeps it */ }
    }
    return list;
  }
  /** May this app judge what no longer matches? The church office's own app, online, not in View as, and only when skills, services and
   *  scheduled positions have all been answered by the database itself: a half-loaded list, or an old copy from the device, would make
   *  every place look wrong. */
  function staleSure() { return rosterOffice() && !offline() && (!LIVE || Live.rosterSure()); }
  function staleNow() { return RosterCore.staleParts({ skills: all('skills'), services: all('services'), assignments: all('assignments') }, serveDay()); }
  /**
   * Clear the draft places that no longer match (called by js/mod-rosters.js a moment after anything changes). Each person's record, and each
   * place, is checked with the database first, in the transaction that clears them (live: one read for the person's record and one for each
   * place; nothing is read when there is nothing to clear) – so a place published a moment ago, or someone added back, is left alone.
   * Resolves how many were cleared.
   */
  function clearDrafts() {
    if (clearing || previewRole || !user || !staleSure()) return Promise.resolve(0);
    tidyStops();
    var by = {}, day = serveDay(), services = all('services');
    staleNow().clear.forEach(function (x) {
      var k = servingOf(x.personId, x.positionId)[0], tried = x.id + '|' + (k ? k.updatedAt || '' : ''); if (clearTried[tried]) return;
      clearTried[tried] = 1;   // once a visit: if the database says otherwise, its own copy is on its way here
      var g = by[x.personId + '|' + x.positionId] = by[x.personId + '|' + x.positionId] || { p: x.personId, q: x.positionId, rec: k ? k.id : x.personId + '_' + x.positionId, why: x.why, items: [] };
      g.items.push(x);
    });
    var groups = Object.keys(by).map(function (key) { return by[key]; }), total = 0; if (!groups.length) return Promise.resolve(0);
    clearing = true;
    var still = function (rec, a) { return RosterCore.staleParts({ skills: rec ? [rec] : [], services: services, assignments: [a] }, day).clear.length === 1; };
    return groups.reduce(function (before, g) {
      return before.then(function () { return LIVE ? Live.clearDrafts(g.rec, idsOf(g.items), still) : idsOf(g.items); }).then(function (ids) {
        if (!ids.length) return;
        var gone = g.items.filter(function (x) { return ids.indexOf(x.id) >= 0; }), slots = {};
        gone.forEach(function (x) { var sv = get('services', x.serviceId); if (sv) slots[sv.slot || sv.time] = 1; });
        db.assignments = all('assignments').filter(function (a) { return ids.indexOf(a.id) < 0; });
        clearedKept({ p: g.p, q: g.q, why: g.why, s: Object.keys(slots), n: gone.length, at: Date.now() }); total += gone.length;
        audit('Cleared ' + gone.length + ' draft place(s) of someone who ' + (g.why === 'stopped' ? 'no longer serves there' : g.why === 'break' ? 'is taking a break' : 'no longer serves at that service') + ': ' + ((get('positions', g.q) || {}).name || g.q), 'people/' + g.p);
      });
    }, Promise.resolve()).then(function () { clearing = false; if (total) { save(); changed(); } return total; }, function (e) { clearing = false; console.warn('Draft places not cleared', e && (e.code || e.message)); if (total) { save(); changed(); } return total; });
  }
  /** Records of a stop from more than 30 days ago go (the church office's app; one delete each, nothing is read) – but not while places of theirs
   *  still show in that same line, so a line someone deleted in Messages doesn't come back under another id. One that says the office took them off
   *  goes as soon as they serve there again: a department leader's yes can't delete it, and it must say nothing about the next time. */
  function tidyStops() {
    dropStops(all('serveStops').filter(function (o) { return o.byOffice && servingOf(o.personId, o.positionId).some(function (k) { return (k.createdAt || '') >= (o.createdAt || ''); }); }));
    var old = all('serveStops').filter(function (o) { return Date.now() - Remind.msOf(o.createdAt) >= STOP_DAYS * 864e5; }); if (!old.length) return;
    var used = unmatched().map(function (x) { return x.stop; });
    dropStops(old.filter(function (o) { return used.indexOf(o.id) < 0; }));
  }
  /** What the office should know, one for each person and position: [{ personId, positionId, why, slots, cleared, stay, look, at, last, stop, byOffice }] –
   *  stop: the record of how they stopped (its id), if there is one: their own, which with no places is the whole of it, for 30 days; or, with
   *  byOffice, that the office took them off, which has a line only while there are places. Their own wins: they did stop. '' when nobody can
   *  tell (an older version left no record). Never while this app still holds their record there. –
   *  cleared: draft places this device cleared; stay: published ones that stay until the person says they can't make it; look: drafts put
   *  there by hand before the person's record changed. Empty whenever this app can't be sure (staleSure). */
  function unmatched() {
    if (!user || previewRole || !staleSure()) return [];
    var by = {}, order = ['break', 'service', 'stopped'], at = function (p, q, why) {
      var g = by[p + '|' + q] = by[p + '|' + q] || { personId: p, positionId: q, why: why, slots: [], cleared: 0, stay: 0, look: 0, at: 0, last: '', stop: '', byOffice: false };
      if (order.indexOf(why) > order.indexOf(g.why)) g.why = why; return g;
    }, slot = function (g, id) { if (id && g.slots.indexOf(id) < 0) g.slots.push(id); };
    var now2 = staleNow();
    [['stay', now2.stay], ['look', now2.look]].forEach(function (part) {
      part[1].forEach(function (x) {
        var g = at(x.personId, x.positionId, x.why), sv = get('services', x.serviceId) || {}, k = servingOf(x.personId, x.positionId)[0];
        g[part[0]]++; slot(g, sv.slot || sv.time); if (x.date > g.last) g.last = x.date;
        g.at = Math.max(g.at, k ? Remind.msOf(k.updatedAt) || 0 : 0);
      });
    });
    clearedKept().forEach(function (x) {
      if (!get('people', x.p) || !get('positions', x.q) || (x.why === 'stopped' && servingOf(x.p, x.q).length)) return;   // …or they serve there again
      var g = at(x.p, x.q, x.why); g.cleared += x.n; (x.s || []).forEach(function (id) { slot(g, id); }); g.at = Math.max(g.at, x.at);
    });
    var t = Date.now(), when = {}, stops = all('serveStops');
    stops.filter(function (o) { return !o.byOffice; }).forEach(function (o) {
      var key = o.personId + '|' + o.positionId, who = get('people', o.personId), ms = Math.min(Remind.msOf(o.createdAt), t);
      if (servingOf(o.personId, o.positionId).length || ms < (when[key] || 0)) return;   // on it again, or this page hasn't heard yet that their record went (its note comes on its own, a moment before or after the stop: listenGone)
      if (!by[key] && (!who || Remind.gone(who) || !get('positions', o.positionId) || t - ms >= STOP_DAYS * 864e5)) return;
      var g = at(o.personId, o.positionId, 'stopped'); g.stop = o.id; g.at = when[key] = ms;   // one line about one stop, dated when it happened
    });
    stops.filter(function (o) { return o.byOffice; }).forEach(function (o) {
      var key = o.personId + '|' + o.positionId, g = by[key], ms = Math.min(Remind.msOf(o.createdAt), t);
      if (!g || g.why !== 'stopped' || (g.stop && !g.byOffice) || ms < (when[key] || 0)) return;
      g.stop = o.id; g.byOffice = true; g.at = when[key] = ms;
    });
    return Object.keys(by).map(function (key) { return by[key]; }).sort(function (a, b) { return b.at - a.at || (a.personId + a.positionId < b.personId + b.positionId ? -1 : 1); });
  }
  /** The same, as the lines Home's To do and Messages show (js/notes.js unmatched), without those the person deleted in Messages: [notes]. */
  function unmatchedNotes() {
    var d = unmatchedData(), hid = noteSeen().hidden; if (!d) return [];
    return Notes.unmatched(d, Date.now()).filter(function (m) { return hid.indexOf(m.id) < 0; });
  }
  var unmatchedWas = { who: '', items: [] };   // the lines as they were: kept on the screen while a tab that rested catches up, or they would go and come back
  function unmatchedData() {
    var keep = resting() && !!user && !previewRole && unmatchedWas.who === user.id, items = keep ? unmatchedWas.items : unmatched();
    if (!keep) unmatchedWas = { who: user ? user.id : '', items: items };
    if (!items.length || typeof Notes === 'undefined') return null;
    var I = typeof I18n !== 'undefined' ? I18n : null, st = settings() || {}, order = Serving.allSlots(st).map(function (x) { return x.id; });
    return { me: user.id, items: items, T: I ? I.t : null, TN: I ? I.tn : null, nameOf: function (id) { var p = get('people', id); return p ? Msg.nameOf(p) : ''; },
      posName: function (id) { return (get('positions', id) || {}).name || ''; }, slotNames: function (ids) { return ids.slice().sort(function (a, b) { return order.indexOf(a) - order.indexOf(b); }).map(function (id) { return Serving.slotLabel(id, st); }); } };
  }
  /* ---------- two people swap their dates (step 19; docs/architecture/handover/swap-dates-screens-sonnet.md) ----------
   * The rules of it are RosterCore's (swapDates, swapHalf, swapStands) and firestore.rules' (serveSwaps asksCover, assignments trades). Each phone
   * checks its own person only (the owner, 28 Dec 2026): nothing here looks at another person's days away or choices, or at the list of who could
   * step in (cover), and Keep apart is looked at afterwards, on the church office's phones (js/notes.js swapApart). A request is the serveSwaps
   * record of the asker's place, with swap (the other place) and untilMs (when it lapses). It is addressed as one to everyone with a single person in it
   * (toIds; toId and the place itself only with their yes), so that a phone on an app from before swapping can do nothing with a member’s ordinary Yes: the
   * database refuses all of it. A no is that person in nos. Nothing of it waits offline: it needs a signal. */
  /** The church's switch (rosterConfig/main swapOn): on, unless the church office switches it off. */
  function swapOn() { return rosterConfig().swapOn !== false; }
  function setSwapOn(on) {
    if (blocked()) return refuse('view only');
    if (!rosterOffice()) return refuse('Only the roster team can change this.');
    db.rosterConfig = Object.assign({}, db.rosterConfig, { swapOn: !!on });
    audit('Volunteers may ' + (on ? '' : 'not ') + 'swap dates between themselves', 'rosterConfig/main');
    save(); changed();
    return LIVE ? Live.rosterSwitch({ swapOn: !!on }) : Promise.resolve();
  }
  /** Does this phone hold everyone's published places, with names? Not when the church doesn't show who is serving, nor for an attendee who may
   *  not see names. */
  function rosterWhole() {
    if (!user || previewRole || (settings() || {}).crewView === false) return false;
    if (LIVE) return Live.rosterWhole();
    return ['admin', 'pastor', 'rosters', 'kids'].indexOf(user.appRole) >= 0 || Msg.partnerLevel(user) || Msg.attendeeCan(settings()).some(function (x) { return x === 'names' || x === 'directory'; });
  }
  /** Is the roster here that a screen about everybody counts from (Serving today)? In the demo always. */
  function rosterHere() { return !LIVE || Live.rosterHere(); }
  /** What the engine is given: this person's own record, choices, days away and leave – nobody else's, whatever this phone holds – and the roster. */
  function swapData() {
    var me = user.id, mine = function (x) { return x.personId === me; }, ex = rosterExtras(), gone = function (from, to, more) { return Object.assign({ personId: me, from: from, to: to || from, reason: 'Away' }, more); };
    return { people: all('people').filter(function (p) { return p.id === me; }), skills: all('skills').filter(mine), positions: all('positions'), services: all('services'), assignments: all('assignments'),
      away: all('blockouts').filter(mine).map(function (b) { return gone(b.from, b.to, RosterCore.awayMore(b)); }).concat(all('away').filter(mine).map(function (a) { return gone(a.from, a.to); }),
        ((db.leave || {}).requests || []).filter(function (q) { return q.staffId === me && q.status === 'Approved'; }).map(function (q) { return gone(q.start, q.end); })),
      staffIds: ex.staffIds, rosterDouble: ex.rosterDouble, swaps: all('serveSwaps'), whole: rosterWhole() };
  }
  function swapName(id) { var p = get('people', id) || get('pickNames', id); return p ? Msg.nameOf(p) || p.name || '' : ''; }
  /* ---------- everyone's published places, when this phone has them from the roster pages (docs/ARCHITECTURE.md "The roster on small pages") ----------
   * A place that comes from a page is marked brief and has no answer on it: no screen may show one for it, and put refuses it. A phone holds this month's page and
   * the coming ones; a screen that needs more asks here first and draws when the promise is there. true: it is here (at once for the staff, for a phone that
   * holds the whole list, and in the demo); false: not all of it could be had. */
  /** The pages of the n months before this one (12 when left out; at most 24). */
  function rosterBack(n) { return LIVE ? Live.rosterBack(Math.max(1, Math.min(24, n || 12))) : Promise.resolve(true); }
  /** Everyone's places at one service, whole: who said no, who practised. */
  function rosterAt(serviceId) { return LIVE && serviceId ? Live.rosterAt(serviceId) : Promise.resolve(true); }
  /** The pages of these months ['yyyy-mm'], one read each; and whether they are here already. */
  function rosterMonths(list) { return LIVE ? Live.rosterMonths(list || []) : Promise.resolve(true); }
  function rosterHas(list) { return !LIVE || Live.rosterHas(list || []); }
  /** Are the pages of the n months before this one here already (12 when left out; at most 24)? */
  function rosterBackHas(n) { var ym = RosterCore.monthOf(serveDay()), l = []; for (var i = 1; i <= Math.max(1, Math.min(24, n || 12)); i++) l.push(RosterCore.ymAdd(ym, -i)); return rosterHas(l); }
  /** An earlier month of a department, whole, for its leader. */
  function rosterMonthOf(teamId, ym) { return LIVE ? Live.rosterMonthOf(teamId, ym) : Promise.resolve(true); }
  /** Does this phone have the roster from the pages (true), or whole, as the staff do? */
  function rosterOnPages() { return LIVE && Live.onPages(); }
  /** What the dates to swap a place for are worked out from: who is, or said no, at that service, and who served there in the past 12 months. */
  function swapReady(turnId) {
    var a = held('assignments', turnId); if (!rosterOnPages() || !a) return Promise.resolve(true);
    return Promise.all([rosterBack(), rosterAt(a.serviceId)]).then(function (l) { return l[0] && l[1]; });
  }
  /** The church office: look at every page now. Resolves { ok, why, wrote }. */
  function rosterPagesCheck(full) {
    if (blocked()) return refuse('view only');
    if (!rosterOffice()) return refuse('Only the roster team can change this.');
    if (!LIVE) return Promise.resolve({ ok: false, why: 'demo', wrote: 0 });
    return Live.rosterPagesCheck({ full: !!full }).then(function (r) { if (full && r.ok && !r.why) audit('Checked the roster pages: ' + r.wrote + ' lines put right', 'rosterPages/now'); changed(); return r; });
  }
  /** Administrators: off (every phone loads the roster the old way again), or on again. Resolves { ok, why }. */
  function rosterPagesOff(on) {
    if (blocked()) return refuse('view only');
    if (!isAdmin()) return refuse('Only an Administrator can do this.');
    if (!LIVE) return Promise.resolve({ ok: false, why: 'demo' });
    return Live.rosterPagesOff(!!on).then(function (r) { if (r.ok) audit(on ? 'Switched the roster pages off (the old way of loading)' : 'Switched the roster pages on again', 'rosterPages/now'); changed(); return r; });
  }
  /** { on, months: ['yyyy-mm'] that have a page, checked: when this device last looked (ISO, or ''), why they are not in use: 'index', 'rules', 'drafts', 'off' or '' }. */
  function rosterPagesState() { return LIVE ? Live.rosterPagesState() : { on: false, months: [], checked: '', why: '' }; }

  /** The dates the person using the app could swap this place of theirs for: [{ id, personId, name, serviceId, positionId, date }] in date order;
   *  [] when there is nothing to offer. Never a reason for a date that is missing. Reads nothing: it is worked out from what the phone holds. */
  function swapDates(turnId) {
    if (!swapOn() || !partOn('rosters') || !rosterWhole()) return [];
    return RosterCore.swapDates(swapData(), turnId, user.id, Date.now()).map(function (x) { x.name = swapName(x.personId); return x; }).filter(function (x) { return !!x.name; });
  }
  var SWAP_SAYS = { changed: 'That date has just changed. Please choose again.', closed: 'This request is no longer open.', failed: 'That didn’t work – please try again' };
  /** A refusal: e.code – 'changed', 'closed', 'failed', or why the person can't take the date (RosterCore.swapHalf) – and e.message, to show. */
  function swapStop(code) { var e = new Error(say(SWAP_SAYS[code] || 'You can’t take that date.')); e.code = code; return Promise.reject(e); }
  function swapRefused(e) { console.warn('swap', e && (e.code || e.message)); return swapStop(e && (e.code === 'permission-denied' || e.code === 'not-found') ? 'changed' : 'failed'); }
  function swapWaits(x) { return !!x && !!x.swap && x.status === 'asked' && !(x.nos || []).length; }
  function swapTo(x) { return RosterCore.swapTo(x); }
  function swapKeep(x) { db.serveSwaps = all('serveSwaps').filter(function (y) { return y.id !== x.id; }).concat([x]); }
  /** "Welcome · Sun 7 Feb, 10:00 · Morning service" */
  function swapLine(a) {
    var sv = get('services', a.serviceId), po = get('positions', a.positionId); if (!sv || !po) return '';
    return po.name + ' · ' + (typeof Hub !== 'undefined' && Hub.fmt ? Hub.fmt(sv.date, true) : sv.date) + ', ' + sv.time + ' · ' + sv.name;
  }
  /** Who has which date once they have swapped, a line each – the same in every message about it. x, y: the asker's place and the other. */
  function swapLines(q, x, y) { return say('After the swap:') + '\n\n' + q.toName + ': ' + swapLine(x) + '\n' + q.fromName + ': ' + swapLine(y); }
  /** One message, with the roster notes there already are ('cover' between the two, 'covered' to the church office and the leaders). */
  function swapTell(note, to, q, title, body) {
    if (!partOn('messages')) return null;
    var m = Msg.rosterNote(note, to, [q.id], user, title, body); return m.error ? null : put('messages', m);
  }
  /**
   * Ask for a swap: turnId, the person's own place; otherId, the one they want for it (one swapDates gives). The request first, then the message
   * to the person asked: two writes. Resolves the request; rejects with e.code and e.message.
   */
  function swapAsk(turnId, otherId) {
    if (blocked()) return refuse('view only');
    return swapReady(turnId).then(function (ok) { return ok ? swapAskNow(turnId, otherId) : swapStop('failed'); });
  }
  function swapAskNow(turnId, otherId) {
    if (!user || blocked()) return refuse('view only');
    var y = swapDates(turnId).filter(function (d) { return d.id === otherId; })[0], x = held('assignments', turnId), who = user.id, t = now(); if (!x || !y) return swapStop('changed');
    var turn = copy(x); ['id', 'cover', 'coverNames'].forEach(function (k) { delete turn[k]; });   // never who could step in
    var until = RosterCore.swapUntil(Date.now(), RosterCore.serviceMs(get('services', x.serviceId)), RosterCore.serviceMs(get('services', y.serviceId)));
    var q = { id: turnId, fromId: who, fromName: Msg.nameOf(user).slice(0, 120), toId: '', toName: y.name.slice(0, 120), toIds: [y.personId], nos: [], serviceId: x.serviceId, positionId: x.positionId, status: 'asked', turn: turn,
      swap: y.id, untilMs: until, createdAt: t, updatedAt: t };
    return (LIVE ? Live.swapAsk(q) : Promise.resolve()).then(function () {
      if (!user || user.id !== who) return q;
      swapKeep(q); audit('Asked someone to swap dates', 'serveSwaps/' + q.id);
      var at = new Date(until + 120 * 60000).toISOString();   // the church's clock, as RosterCore.serviceMs reads it
      swapTell('cover', [y.personId], q, say('Can we swap dates?'), say('{name} would like to swap dates with you. Please answer by {time}.', { name: q.fromName, time: (typeof Hub !== 'undefined' && Hub.fmt ? Hub.fmt(at.slice(0, 10), true) : at.slice(0, 10)) + ', ' + at.slice(11, 16) }) + '\n\n' + swapLines(q, x, y));
      save(); changed(); return copy(q);
    }, swapRefused);
  }
  /** The request goes, while the database says it is still waiting (Live.swapBack), and its message with it when it wasn't opened yet. Resolves true
   *  when it went. check: what must be true of it as the database has things now. */
  function swapUndo(q, check) {
    var who = user.id;
    return (LIVE ? Live.swapBack(q, check || {}) : Promise.resolve(true)).then(function (gone) {
      if (!gone || !user || user.id !== who) return !!gone;
      db.serveSwaps = all('serveSwaps').filter(function (x) { return x.id !== q.id; });
      all('messages').filter(function (m) { return m.kind === 'roster' && m.roster === 'cover' && m.fromId === who && q.fromId === who && (m.turns || []).join() === q.id && (m.to || []).join() === swapTo(q) && (m.readBy || []).indexOf(swapTo(q)) < 0; })
        .forEach(function (m) { remove('messages', m.id); });
      save(); changed(); return true;
    });
  }
  /** Take back a request of one's own that nobody has answered. Resolves true; rejects with 'closed' when it was answered or is gone. */
  function swapBack(turnId) {
    if (blocked()) return refuse('view only');
    var q = held('serveSwaps', turnId); if (!swapWaits(q) || q.fromId !== user.id) return swapStop('closed');
    return swapUndo(q).then(function (gone) { if (!gone) return swapStop('closed'); audit('Took back a request to swap dates', 'serveSwaps/' + q.id); return true; }, swapRefused);
  }
  /** One request to swap that is about the person using the app (nobody else on their sign-in), for a screen – or null: { id, mine (they asked; else they were asked), otherId, other
   *  (name), status ('declined' once they said no), untilMs, x (the asker's place), y (the other), open (it can still be answered), can, why }. can, why: only when they were asked and
   *  it is open – could they take x; if not the word why (RosterCore.swapHalf), for their own eyes only. */
  function swapSee(turnId) {
    var q = held('serveSwaps', turnId); if (!q || !q.swap || !user || previewRole || [q.fromId, swapTo(q)].indexOf(user.id) < 0) return null;
    var d = swapData(), mine = q.fromId === user.id, open = RosterCore.swapStands(q, d, Date.now()), place = held('assignments', q.id) || Object.assign({}, q.turn, { id: q.id }), other = held('assignments', q.swap);
    var h = open && !mine ? RosterCore.swapHalf(d, place, user.id, q.swap) : { ok: false, why: '' };
    return { id: q.id, mine: mine, otherId: mine ? swapTo(q) : q.fromId, other: (mine ? q.toName : q.fromName) || swapName(mine ? swapTo(q) : q.fromId), status: q.status === 'asked' && !swapWaits(q) ? 'declined' : q.status, untilMs: q.untilMs,
      x: { id: q.id, serviceId: q.serviceId, positionId: q.positionId }, y: { id: q.swap, serviceId: other ? other.serviceId : '', positionId: q.positionId }, open: open, can: h.ok, why: h.why };
  }
  /** Those that are open now, the person's own and the ones sent to them. */
  function swapsOpen() { return all('serveSwaps').filter(swapWaits).map(function (q) { return swapSee(q.id); }).filter(function (v) { return v && v.open; }); }
  /**
   * The person asked says yes. Their own half is looked at again; then one write takes the asker's place for them, gives theirs to the asker and
   * marks the request taken – all or nothing. Then the asker is told, and the church office and the department's leaders with the message 'covered'.
   * Resolves the request; rejects with e.code: a word for why they can't, 'changed' when something is no longer as it was, or 'closed'.
   */
  function swapYes(turnId) {
    if (blocked()) return refuse('view only');
    var v = swapSee(turnId), q = held('serveSwaps', turnId), who = user.id, t = now(); if (!v || v.mine || !swapWaits(q)) return swapStop('closed');
    if (!v.open) return swapStop(Date.now() < q.untilMs ? 'changed' : 'closed');
    if (!v.can) return swapStop(v.why);
    var done = Object.assign({}, q, { status: 'taken', toId: who, toName: Msg.nameOf(user).slice(0, 120), updatedAt: t });
    return (LIVE ? Live.swapYes(done, t) : Promise.resolve()).then(function () {
      if (!user || user.id !== who) return done;
      var had = held('assignments', q.id), x = Object.assign({}, copy(had && !had.brief ? had : q.turn), { id: q.id, personId: who, status: 'accepted', updatedAt: t }), y = Object.assign({}, copy(held('assignments', q.swap)), { id: q.swap, personId: q.fromId, status: 'accepted', swapped: q.id, updatedAt: t });
      db.assignments = all('assignments').filter(function (a) { return a.id !== x.id && a.id !== y.id; }).concat([x, y]); swapKeep(done);
      audit('Swapped dates with someone', 'serveSwaps/' + q.id);
      var names = { name: done.toName, other: q.fromName }, lines = swapLines(done, x, y);
      swapTell('cover', [q.fromId], q, say('{name} has swapped dates with you', names), lines);
      swapTell('covered', RosterCore.hearsDecline(x, all('teams'), rosterTeam()).filter(function (id) { return id !== q.fromId; }), q, say('{name} and {other} have swapped dates', names), lines);
      save(); changed(); return done;
    }, swapRefused);
  }
  /** The person asked says no: they are added to nos, and that is final. No message goes with it (the database takes none from someone who did not take the
   *  place): the asker's own phone works the note out (js/notes.js swapNo), with no reason. Resolves true. */
  function swapNo(turnId) {
    if (blocked()) return refuse('view only');
    var q = held('serveSwaps', turnId), who = user.id, t = now(); if (!swapWaits(q) || swapTo(q) !== who) return swapStop('closed');
    return (LIVE ? Live.swapNo(q, who, t) : Promise.resolve()).then(function () {
      if (!user || user.id !== who) return true;
      swapKeep(Object.assign({}, q, { nos: [who], updatedAt: t })); audit('Said no to swapping dates', 'serveSwaps/' + q.id);
      save(); changed(); return true;
    }, function (e) { return e && e.code === 'permission-denied' ? swapStop('closed') : swapRefused(e); });
  }
  /* A request of one's own that can't go ahead any more is taken back by the asker's own phone: they are away then, on a break, no longer serve there
   * (whatever they changed, here or on another device), said no to their own place, or one of the two places changed hands. A moment after anything
   * changes; nothing is read unless there is one to take back. Told to the screens through swapsBack; kept in memory only. */
  var swapGone = [], swapTimer = null, swapTried = {};
  function swapSoon() {
    if (!user || previewRole || !all('serveSwaps').some(function (q) { return swapWaits(q) && q.fromId === user.id; })) return;
    clearTimeout(swapTimer); swapTimer = setTimeout(function () { awake(swapSweep); }, 3000);
  }
  listeners.push(swapSoon); remoteListeners.push(swapSoon);
  function swapSweep() {
    if (!user || previewRole || offline() || (LIVE && !Live.swapSure())) return;
    var d = swapData(), t = Date.now(), who = user.id;
    all('serveSwaps').filter(function (q) { return swapWaits(q) && q.fromId === who && t < q.untilMs; }).forEach(function (q) {
      var x = held('assignments', q.id), y = held('assignments', q.swap), stands = RosterCore.swapStands(q, d, t), key = q.id + '|' + q.untilMs;
      var why = x && x.personId === who && x.status === 'declined' ? 'declined' : !stands ? 'changed' : y ? RosterCore.swapHalf(d, y, who, q.id).why : '';
      if (!why || swapTried[key + why] >= 3) return; swapTried[key + why] = (swapTried[key + why] || 0) + 1;   // the database may know better than a list still on its way here: asked again after a later change, three times at most
      swapUndo(q, { skill: why === 'position' ? q.positionId : '', still: why === 'changed' ? function (places) { return RosterCore.swapStands(q, { services: all('services'), assignments: places }, Date.now()); } : null }).then(function (gone) {
        if (!gone || !user || user.id !== who) return;
        swapGone.push({ id: q.id, swap: q.swap, toId: swapTo(q), name: q.toName, serviceId: q.serviceId, otherServiceId: y ? y.serviceId : '', why: why, at: Date.now() });
        audit('A request to swap dates was taken back by the app', 'serveSwaps/' + q.id); changed();
      }, function (e) { console.warn('swap not taken back', e && (e.code || e.message)); });
    });
  }
  /** Requests this phone took back by itself, for the screen to say: [{ id, swap, toId, name, serviceId, otherServiceId, why, at }]; why: a word of
   *  RosterCore.swapHalf, 'declined' (they said no to their own place) or 'changed' (someone else has one of the two dates now). */
  function swapsBack() { return user ? swapGone.slice() : []; }
  function swapsBackSeen() { swapGone = []; }
  /** The church office changed who serves (or took them off): a request to swap that waits and names one of these places goes. */
  function swapsDrop(ids) {
    if (!rosterOffice()) return;
    all('serveSwaps').filter(function (q) { return swapWaits(q) && (ids.indexOf(q.id) >= 0 || ids.indexOf(q.swap) >= 0); }).forEach(function (q) { swapUndo(q).catch(function (e) { console.warn('swap request not removed', e && (e.code || e.message)); }); });
  }
  /** What the reader's own phone can add under the message "… have swapped dates" (m, roster 'covered'): who may be overcommitted because of it,
   *  [{ personId, name, why }] (Notes.swapOver). Only on the church office's and the department's leaders' phones; [] otherwise. */
  function swapSays(m) {
    var id = m && m.roster === 'covered' && (m.turns || [])[0], x = id && held('assignments', id), y = x && all('assignments').filter(function (a) { return a.swapped === id; })[0];
    if (!y || !user || previewRole) return [];
    var rest = { positions: all('positions'), services: all('services'), assignments: all('assignments'), groups: all('groups').filter(function (g) { return g.kind === 'lineup'; }) }, pool = get('teamPools', x.teamId);
    var d = rosterOffice() ? Object.assign(rest, { people: all('people'), skills: all('skills'), staffIds: staffIds() }) : pool ? RosterCore.fromPool(pool, rest) : null;
    return d ? Notes.swapOver(d, x, y).map(function (o) { return { personId: o.personId, name: swapName(o.personId), why: o.why }; }) : [];
  }
  /* ---------- conflicts between positions, employed staff, happy to cover, several services a day ----------
   * docs/architecture/handover/roster-conflicts-design.md. Conflicts are kept on the two positions (clash: [ids]); employed staff are worked
   * out, never stored; happy to cover (serveDouble) and several services a day (serveMany) are two yes-or-no boxes on the person's own record
   * (firestore.rules people: the person sets serveMany either way and may only take serveDouble off). Screens ask Hub.can('rosters.conflicts'),
   * ('rosters.cover') and ('rosters.okay', departmentId) and call only these. */
  /** Employed staff: people set up in Leave whose Leave category tracks leave (LeaveCore.tracksLeave decides). Everyone else is a volunteer
   *  on the roster, whatever their access in the app. [person ids]. Only Administrators and Pastors hold the staff details (details/{id}),
   *  so their apps read them; every other phone reads the yes-or-no mark on the person's card (employed), which those two keep true
   *  (employedMark, employedSweep). RosterCore.staffIds makes the choice. */
  function leaveRule() { return typeof LeaveCore !== 'undefined' ? LeaveCore.tracksLeave : null; }
  function holdsStaff() { return isAdmin() || isPastor(); }
  function staffIds() { return RosterCore.staffIds(all('people'), leaveRule(), !holdsStaff()); }
  /** Set or remove the mark on a person's record from their staff details, on an Administrator's or a Pastor's app only (they hold them):
   *  every other writer carries the stored value as it is. Changes the record in place; true when the mark changed. */
  function employedMark(p) {
    if (!p || !holdsStaff()) return false;
    var want = RosterCore.employed(p, leaveRule());
    if (want === null || (p.employed === true) === want) return false;
    if (want) p.employed = true; else delete p.employed;
    return true;
  }
  /** What the roster engine needs besides the roster itself: { staffIds, rosterDouble } (the church's switch, settings.rosterDouble). */
  function rosterExtras() { return { staffIds: staffIds(), rosterDouble: !!(db && db.settings && db.settings.rosterDouble === true) }; }
  /** Set or clear a conflict between two positions, saved on both in one write. Whoever may change positions today (the church office).
   *  Resolves [a, b] as saved. */
  function setConflict(aId, bId, on) {
    if (blocked('positions')) return refuse('view only');
    var a = get('positions', aId), b = get('positions', bId);
    if (!a || !b || aId === bId) return refuse('That didn’t work – please try again');
    if (!rosterOffice()) return refuse('Only the church office can set which positions conflict.');
    var mark = function (p, other) {
      var x = copy(p), l = (x.clash || []).filter(function (id) { return id !== other && !!get('positions', id); });   // positions since deleted drop out too
      if (on) l.push(other);
      if (l.length) x.clash = l; else delete x.clash;
      x.updatedAt = now(); return x;
    };
    var na = mark(a, bId), nb = mark(b, aId);
    var ha = keepsHistory('positions') ? lastSaved('positions', aId, a) : null, hb = keepsHistory('positions') ? lastSaved('positions', bId, b) : null;
    return (LIVE ? Live.pairWrite('positions', [na, nb]) : Promise.resolve()).then(function () {
      db.positions = all('positions').map(function (p) { return p.id === aId ? na : p.id === bId ? nb : p; });
      if (keepsHistory('positions')) { versioned('positions', ha, na); remember('positions', na); versioned('positions', hb, nb); remember('positions', nb); }
      audit((on ? 'Set ' : 'Cleared ') + 'a conflict: ' + (a.name || aId) + ' and ' + (b.name || bId), 'positions/' + aId);
      save(); changed(); return [na, nb];
    });
  }
  /** The signed-in person's own yes (or no) to being scheduled at more than one service on the same day (Me). */
  function setServeMany(on) {
    if (!user) return refuse('That didn’t work – please try again');
    var p = get('people', user.id); if (!p) return refuse('That didn’t work – please try again');
    if ((p.serveMany === true) === !!on) return Promise.resolve(p);
    var x = copy(p); x.serveMany = !!on;
    if (blocked('people', x)) return refuse('view only');
    return Promise.resolve(put('people', x, (on ? 'Said yes to' : 'Said no to') + ' more than one service a day'));
  }
  /** Happy to cover: an Administrator lists a volunteer (on) or takes them off; the person themselves may only take themselves off. */
  function setServeDouble(personId, on) {
    var p = get('people', personId); if (!p) return refuse('That didn’t work – please try again');
    var self = myIds().indexOf(personId) >= 0;
    if (on ? !isAdmin() : !(isAdmin() || self)) return refuse(on ? 'Only an Administrator can list someone as happy to cover.' : 'That didn’t work – please try again');
    if ((p.serveDouble === true) === !!on) return Promise.resolve(p);
    var x = copy(p); x.serveDouble = !!on;
    if (blocked('people', x)) return refuse('view only');
    return Promise.resolve(put('people', x, on ? 'Listed as happy to cover' : self && !isAdmin() ? 'Took themselves off happy to cover' : 'Taken off happy to cover'));
  }

  /* ---------- teams: people who serve together within a department (docs/architecture/handover/teams-design.md) ----------
   * A team is a groups record with kind 'lineup' (js/roster.js says what the roster does with it; firestore.rules who may change it).
   * Its name, and its leader's id, are also kept on its department (lineupNames, lineupLeads) so the roster can say "with Band A" and a
   * volunteer can ask to join without reading the team: always saved in the same write as the team, so the two never drift apart. */
  var LINEUP_KEYS = ['kind', 'name', 'teamId', 'memberIds', 'seats', 'times', 'every', 'weeks', 'ifAway', 'leaderId', 'rest', 'order', 'note', 'createdAt', 'updatedAt'];
  function shortOf(p) { var f = ((p && (p.preferredName || p.firstName)) || '').trim(), l = ((p && p.lastName) || '').trim(); return (f + (l ? ' ' + l.charAt(0) + '.' : '')).trim(); }
  /** May the signed-in person set up and change this department's teams (Access rosters.lineups): the church office, or the department's
   *  leaders while they roster it (firestore.rules groups says the same). */
  function mayLineups(deptId) {
    if (previewRole || !user) return false;
    if (rosterOffice()) return true;
    var t = get('teams', deptId);
    return !!t && t.rosteredBy === 'leaders' && Access.leadsTeam(t, myIds());
  }
  /** A team as the rules accept it: only its own fields, everyone in it once (memberIds from the seats), a leader who is in it. */
  function lineupShape(l) {
    var g = {}; LINEUP_KEYS.forEach(function (k) { if (l[k] !== undefined) g[k] = copy(l[k]); });
    g.kind = 'lineup'; g.name = String(l.name || '').trim().slice(0, 60); g.teamId = l.teamId;
    var seen = {};
    g.seats = (l.seats || []).filter(function (st) { var k = st && st.id && st.p ? st.id + '|' + st.p : ''; if (!k || seen[k]) return false; seen[k] = 1; return true; }).slice(0, 16).map(function (st) {
      var p = get('people', st.id); return { id: st.id, p: st.p, n: String(st.n || (p ? shortOf(p) : '')).slice(0, 60) };
    });
    g.memberIds = g.seats.map(function (st) { return st.id; }).filter(function (id, i, a) { return a.indexOf(id) === i; }).slice(0, 12);
    g.times = (l.times || []).slice(0, 12);
    g.every = RosterCore.LINEUP_EVERY.indexOf(l.every) >= 0 ? l.every : 'fortnightly';
    g.weeks = /^[1-5]{0,5}$/.test(l.weeks || '') ? (l.weeks || '').split('').filter(function (d, i, a) { return a.indexOf(d) === i; }).sort().join('') : '';
    g.ifAway = RosterCore.IF_AWAY.indexOf(l.ifAway) >= 0 ? l.ifAway : 'standin';
    g.leaderId = g.memberIds.indexOf(l.leaderId) >= 0 ? l.leaderId : '';
    if (l.rest === true) g.rest = true; else delete g.rest;
    g.order = typeof l.order === 'number' ? l.order : 0;
    g.note = String(l.note || '').slice(0, 300);
    return g;
  }
  /**
   * Saves that work out a department's lineupNames and lineupLeads run one after the other for that department (saveLineup, removeLineup,
   * answerLineupAsk): each works the names out only when its turn comes, from the department as the earlier save left it. Two at once
   * would each start from the names as they were, and the second would put back what the first took away (someone who was the last in two
   * teams of one department, or led two, leaving: groupsWithout). depts: the departments the save touches; fn: the save. Resolves as fn.
   */
  var lineupQueue = {};
  function lineupTurn(depts, fn) {
    depts = depts.filter(function (d, i, a) { return d && a.indexOf(d) === i; });
    var p = Promise.all(depts.map(function (d) { return lineupQueue[d]; })).then(function () { return fn(); });
    var tail = p.then(function () {}, function () {});
    depts.forEach(function (d) { lineupQueue[d] = tail; });
    tail.then(function () { depts.forEach(function (d) { if (lineupQueue[d] === tail) delete lineupQueue[d]; }); });
    return p;
  }
  /** The department's lineupNames and lineupLeads with this team as it now is (or without it: g null); null when nothing changes. */
  function lineupLabels(deptId, id, g) {
    var t = get('teams', deptId); if (!t) return null;
    var names = Object.assign({}, t.lineupNames || {}), leads = Object.assign({}, t.lineupLeads || {});
    if (g) { names[id] = g.name; if (g.leaderId) leads[id] = g.leaderId; else delete leads[id]; } else { delete names[id]; delete leads[id]; }
    if (JSON.stringify(names) === JSON.stringify(t.lineupNames || {}) && JSON.stringify(leads) === JSON.stringify(t.lineupLeads || {})) return null;
    return { lineupNames: names, lineupLeads: leads };
  }
  /**
   * Save a team (new or changed) with its department's names, in one write (Rosters → Departments; the church office, or the department's
   * leaders while they roster it, with people already serving there). Resolves the saved team. Changing a team never changes what is
   * already on the roster. Only the church office moves a team to another department. Runs after any earlier save to its department(s).
   */
  function saveLineup(l) {
    var at = l && l.id ? get('groups', l.id) : null;
    return lineupTurn([l && l.teamId, at && at.teamId], function () { return saveLineupNow(l); });
  }
  function saveLineupNow(l) {
    if (blocked('groups')) return refuse('view only');
    if (!l || !l.teamId || !get('teams', l.teamId)) return refuse('That didn’t work – please try again');
    if (!mayLineups(l.teamId)) return refuse('Only the church office or this department’s leaders can change its teams.');
    var was = l.id ? get('groups', l.id) : null;
    if (l.id && (!was || was.kind !== 'lineup')) return refuse('That didn’t work – please try again');
    if (was && was.teamId !== l.teamId && !rosterOffice()) return refuse('Only the church office can move a team to another department.');
    var g = lineupShape(l); if (!g.name || !g.memberIds.length) return refuse('A team needs a name and at least one person.');
    g.id = l.id || uid('gr'); g.createdAt = (was && was.createdAt) || now(); g.updatedAt = now();
    var labels = lineupLabels(g.teamId, g.id, g), off = was && was.teamId !== g.teamId ? lineupLabels(was.teamId, g.id, null) : null;
    var hist = keepsHistory('groups') ? lastSaved('groups', g.id, was) : null;
    return (LIVE ? Live.lineupWrite(g, labels ? [{ id: g.teamId, data: labels }].concat(off ? [{ id: was.teamId, data: off }] : []) : off ? [{ id: was.teamId, data: off }] : [], []) : Promise.resolve()).then(function () {
      db.groups = all('groups').filter(function (x) { return x.id !== g.id; }).concat([g]);
      [[g.teamId, labels], [was && was.teamId, off]].forEach(function (x) { var t = x[1] && get('teams', x[0]); if (t) db.teams = all('teams').map(function (y) { return y.id === t.id ? Object.assign({}, y, x[1]) : y; }); });
      if (keepsHistory('groups')) { versioned('groups', hist, g); remember('groups', g); }
      audit((was ? 'Changed the team ' : 'Set up the team ') + g.name, 'groups/' + g.id);
      save(); changed(); return g;
    });
  }
  /** Delete a team: its name leaves its department in the same write, and its waiting requests to join go too. What is already on the roster stays. */
  function removeLineup(id) {
    var at = get('groups', id);
    return lineupTurn([at && at.teamId], function () { return removeLineupNow(id); });
  }
  function removeLineupNow(id) {
    if (blocked('groups')) return refuse('view only');
    var g = get('groups', id); if (!g || g.kind !== 'lineup') return refuse('That didn’t work – please try again');
    if (!mayLineups(g.teamId)) return refuse('Only the church office or this department’s leaders can change its teams.');
    var labels = lineupLabels(g.teamId, id, null), asks = all('serveOffers').filter(function (o) { return o.kind === 'team' && o.lineupId === id; }).map(function (o) { return o.id; });
    var hist = keepsHistory('groups') ? lastSaved('groups', id, g) : null;
    return (LIVE ? Live.lineupWrite(null, labels ? [{ id: g.teamId, data: labels }] : [], ['groups/' + id].concat(asks.map(function (x) { return 'serveOffers/' + x; }))) : Promise.resolve()).then(function () {
      db.groups = all('groups').filter(function (x) { return x.id !== id; });
      db.serveOffers = all('serveOffers').filter(function (o) { return asks.indexOf(o.id) < 0; });
      if (labels) db.teams = all('teams').map(function (y) { return y.id === g.teamId ? Object.assign({}, y, labels) : y; });
      if (hist) { versioned('groups', hist, null); delete shadow['groups/' + id]; }
      audit('Deleted the team ' + g.name, 'groups/' + id);
      save(); changed(); return true;
    });
  }
  /**
   * Put a whole team on one service (the one tap; teams-design.md 3.8): RosterCore.placeLineup by hand – no rhythm, no "half the team" –
   * and the scheduled positions it gives are saved together, each exactly as a single one is today (its department, month and draft or
   * published state, turnFields), so drafts and "changes waiting" behave as they always have. data: the engine data the screen already
   * uses (the office's, or a leader's from their list); left out, this device's own. Resolves { added: [scheduled positions], plan }:
   * the screen tells people (or keeps the change under Send updates) as it does for one person, and says who couldn't be placed.
   * Rejects with a plain message when any of it is refused; nothing of the team then stays on, unless e.left (ids) says some couldn't be
   * taken off again (those stay in this phone's list, so the screen can show them and say so).
   */
  function putLineupOn(lineupId, serviceId, data) {
    if (blocked('assignments')) return refuse('view only');
    var g = get('groups', lineupId), sv = get('services', serviceId); if (!g || g.kind !== 'lineup' || !sv) return refuse('That didn’t work – please try again');
    if (!rosterOffice() && !(mayLineups(g.teamId) && RosterCore.canLeaderEdit(get('teams', g.teamId), rosterConfig(), get('rosterPeriods', RosterCore.monthOf(sv.date)))))
      return refuse('Only the church office or this department’s leaders can change its roster.');
    var d = data || { people: all('people'), positions: all('positions'), skills: all('skills'), services: all('services'), assignments: all('assignments'), groups: list('groups'), away: all('blockouts').map(function (b) { return Object.assign({ personId: b.personId, from: b.from, to: b.to || b.from, reason: 'Away' }, RosterCore.awayMore(b)); }), specialSlots: [], noCommunion: [],
      staffIds: rosterExtras().staffIds, rosterDouble: rosterExtras().rosterDouble };
    var plan = RosterCore.placeLineup(d, g, sv, { byHand: true });
    if (!plan.placed || !plan.add.length) return Promise.resolve({ added: [], plan: plan });
    var turns = plan.add.map(function (a) {
      var t = { id: uid('as'), serviceId: a.serviceId, positionId: a.positionId, personId: a.personId, status: 'pending', source: 'manual', reason: a.reason || '' };
      if (a.trainee) t.trainee = true; if (a.lineupId) t.lineupId = a.lineupId;
      turnFields(t, true); t.createdAt = t.updatedAt = now();
      return t;
    });
    return (LIVE ? Live.turnsWrite(turns) : Promise.resolve()).then(function () {
      db.assignments = all('assignments').concat(turns);
      audit('Put the team ' + g.name + ' on the roster (' + turns.length + ')', 'groups/' + g.id);
      save(); changed();
      turns.forEach(function (t) { remindAfter('assignments', t, null, null); });
      return { added: turns, plan: plan };
    }, function (e) {   // a leader's write was refused: the saved ones were taken off again; any that couldn't be are kept in this phone's list (e.left)
      var left = turns.filter(function (t) { return (e.left || []).indexOf(t.id) >= 0 && !get('assignments', t.id); });   // only those this phone's list doesn't already hold (it heard its own writes: G2)
      if (left.length) { db.assignments = all('assignments').concat(left); save(); changed(); }
      throw e;
    });
  }
  /** Take a team off one service: only the scheduled positions that carry its lineupId there (each leaves its own note, as removeServices). Resolves the turns taken off. */
  function takeLineupOff(lineupId, serviceId) {
    if (blocked('assignments')) return refuse('view only');
    var g = get('groups', lineupId), turns = all('assignments').filter(function (a) { return a.lineupId === lineupId && a.serviceId === serviceId; });
    if (!turns.length) return Promise.resolve([]);
    var ids = turns.map(function (a) { return a.id; });
    return (LIVE ? Live.dropTurns(ids) : Promise.resolve()).then(function () {
      db.assignments = all('assignments').filter(function (a) { return ids.indexOf(a.id) < 0; });
      audit('Took the team ' + ((g && g.name) || '') + ' off the roster (' + ids.length + ')', 'assignments');
      save(); changed(); return turns;
    });
  }
  /**
   * Ask to join a team, or to form one (lineupId '', with the people tapped: withIds, at most 11) – the person's own request
   * (serveOffers kind 'team'; teams-design.md 13.1). The team's leader (from its department's lineupLeads) is named on it, so they read it
   * too. Only the church office or the department's leaders answer. Withdrawing: remove it, as any offer.
   */
  function askLineup(positionId, lineupId, note, withIds) {
    if (blocked('serveOffers') || !user) return refuse('view only');
    var pos = get('positions', positionId); if (!pos || !pos.teamId) return refuse('That didn’t work – please try again');
    var dept = get('teams', pos.teamId) || {}, g = lineupId ? get('groups', lineupId) : null;
    var o = { personId: user.id, positionId: positionId, teamId: pos.teamId, kind: 'team', lineupId: lineupId || '', leadId: lineupId ? ((g && g.leaderId) || (dept.lineupLeads || {})[lineupId] || '') : '',
      note: String(note || '').trim().slice(0, 300), status: 'waiting', frequency: '', times: [] };
    if (!lineupId) o.withIds = (withIds || []).filter(function (x, i, a) { return x && a.indexOf(x) === i && x !== user.id; }).slice(0, 11);
    return Promise.resolve(put('serveOffers', o, lineupId ? 'Asked to join a team' : 'Asked to form a team'));
  }
  /**
   * Answer a request to join a team (the church office, or the department's leaders while they roster it): 'add' puts the person in the
   * team in their position and removes the request, in one write; 'notnow' keeps it, declined, with a short reply (the screen tells the
   * person with the answer-to-an-offer message that exists today). A request to form a new team is answered by setting the team up
   * (saveLineup) and then removing the request. Resolves the team, or the request.
   */
  function answerLineupAsk(offerId, how, reply) {
    if (blocked('serveOffers')) return refuse('view only');
    var o = get('serveOffers', offerId); if (!o || o.kind !== 'team') return refuse('That didn’t work – please try again');
    if (!mayLineups(o.teamId)) return refuse('Only the church office or this department’s leaders can answer this.');
    if (how === 'notnow') return Promise.resolve(put('serveOffers', Object.assign({}, o, { status: 'declined', reply: String(reply || '').trim().slice(0, 500) }), 'Said not now to joining a team'));
    return lineupTurn([o.teamId], function () { return addFromAsk(offerId); });
  }
  /** answerLineupAsk's "Add to the team", in its department's turn: the request and the team as they are by then. */
  function addFromAsk(offerId) {
    var o = get('serveOffers', offerId); if (!o || o.kind !== 'team') return refuse('That didn’t work – please try again');
    var was = get('groups', o.lineupId); if (!was || was.kind !== 'lineup' || was.teamId !== o.teamId) return refuse('That didn’t work – please try again');   // a request filed under another department
    var seats = (was.seats || []).slice();
    if (!seats.some(function (st) { return st.id === o.personId && st.p === o.positionId; })) seats.push({ id: o.personId, p: o.positionId });
    var g = lineupShape(Object.assign({}, was, { seats: seats })); g.id = was.id; g.createdAt = was.createdAt || now(); g.updatedAt = now();
    if (g.memberIds.indexOf(o.personId) < 0) return refuse('A team holds at most 12 people.');
    var hist = keepsHistory('groups') ? lastSaved('groups', g.id, was) : null;
    return (LIVE ? Live.lineupWrite(g, [], ['serveOffers/' + o.id]) : Promise.resolve()).then(function () {
      db.groups = all('groups').filter(function (x) { return x.id !== g.id; }).concat([g]);
      db.serveOffers = all('serveOffers').filter(function (x) { return x.id !== o.id; });
      if (keepsHistory('groups')) { versioned('groups', hist, g); remember('groups', g); }
      audit('Added someone to the team ' + g.name, 'groups/' + g.id);
      save(); changed(); return g;
    });
  }
  /* ---------- serving together, Keep apart and private requests (docs/architecture/handover/serving-together-privacy-design.md; what a
   * screen may call: serving-together-privacy-screens-sonnet.md; firestore.rules groups and apart; POPIA "Serving together, Keep apart and
   * private requests") ----------
   * A together group is a `groups` record that says who asked for it (byId, byName, askedAt). A Keep apart group is an `apart` record, and
   * so is a member's private request not to serve with someone (the one with otherId). Only the church office (rosterOffice) ever holds
   * `apart`. One seam: for the office, list / get / find / put / remove of 'groups' cover together groups, teams and Keep apart groups as one
   * list, each Keep apart group in the shape it always had, so the engine and the office's screens need to know nothing. For everyone else no
   * Keep apart group is ever in it, also not one still lying in `groups` from before (moveApart brings those over). */
  function apartShape(x) {
    var first = function (id) { var p = get('people', id); return p ? p.preferredName || p.firstName || '' : ''; };
    return Object.assign({}, x, { kind: 'apart', strength: 'must', memberIds: (x.memberIds || []).slice(), note: x.note || '',
      name: x.name || (x.memberIds || []).map(first).filter(Boolean).join(' & ') });   // one made from a private request is saved without a name
  }
  function groupsNow() {
    var l = all('groups'), left = l.some(function (g) { return g.kind === 'apart'; });
    if (!rosterOffice()) return left ? l.filter(function (g) { return g.kind !== 'apart'; }) : l;
    var a = all('apart').filter(function (x) { return !x.otherId; }), moved = {}; if (!a.length) return l;
    a.forEach(function (x) { moved[x.id] = 1; });
    return (left ? l.filter(function (g) { return !(g.kind === 'apart' && moved[g.id]); }) : l).concat(a.map(apartShape));
  }
  function groupNow(id) {
    var g = held('groups', id); if (g && g.kind !== 'apart') return g;
    if (!rosterOffice()) return null;
    var a = held('apart', id);
    return a && !a.otherId ? apartShape(a) : g;
  }
  var GROUP_OFFICE = 'Only the church office can do this.', GROUP_NOT_IN = 'You can only ask for a serving group you are in yourself.', GROUP_12 = 'A serving group holds at most 12 people.',
    GROUP_STAY = 'You asked for this group, so you stay in it. You can delete it instead.', GROUP_ASKER = 'Only the person who asked for this group, or the church office, can change it.';
  function say(msg, p) { return typeof I18n !== 'undefined' && I18n.t ? I18n.t(msg, p) : msg.replace(/\{(\w+)\}/g, function (all, k) { return p && p[k] !== undefined ? p[k] : all; }); }
  /** Refused: the person is told why, and the caller is stopped (its window stays open), so no screen says "Saved" when nothing was. */
  function groupNo(msg) { tell(say(msg)); var e = new Error(say(msg)); e.told = true; throw e; }
  /**
   * A together group, for a screen: { asker: { id, name, me } or null (a group from before who asked was kept), askedAt ('yyyy-mm-dd' or ''),
   * office (the church office set it up for others), change (may this person change it), leave (may they take themselves out), remove (may they
   * delete it), why (why not change: a sentence to show, or '') }.
   */
  function groupMay(id) {
    var g = held('groups', id), ids = myIds(), no = { asker: null, askedAt: '', office: false, change: false, leave: false, remove: false, why: '' };
    if (!g || g.kind === 'lineup' || g.kind === 'apart' || !user) return no;
    var office = rosterOffice(), mem = g.memberIds || [], mine = !!g.byId && ids.indexOf(g.byId) >= 0, inIt = mem.some(function (m) { return ids.indexOf(m) >= 0; }), look = !!previewRole;
    return { asker: g.byId ? { id: g.byId, name: g.byName || personName(g.byId), me: mine } : null, askedAt: g.askedAt || '', office: !!g.byId && mem.indexOf(g.byId) < 0 && officeAsked(g),
      change: !look && (office || mine), leave: !look && mem.indexOf(user.id) >= 0, remove: !look && (office || mine || (mem.length < 3 && inIt)), why: office || mine ? '' : say(GROUP_ASKER) };
  }
  /** Was this group set up by the church office for others? Its asker isn't in it – and is known to be the office (someone who asked and then left isn't). */
  function officeAsked(g) { var o = rosterOfficeIds(); return !o.length || o.indexOf(g.byId) >= 0; }
  /** A together group about to be saved: who asked for it is the Store's to say, never a screen's, and a change the rules would refuse is
   *  refused here first (groupNo). keepingAsker: for groupsWithout, which changes who asked itself. */
  var keepAsker = false;
  function keepingAsker(fn) { keepAsker = true; try { return fn(); } finally { keepAsker = false; } }
  function togetherReady(g) {
    if (keepAsker) return;
    var arr = all('groups'), at = g.id ? held('groups', g.id) : null, was = at ? lastSaved('groups', g.id, copy(at)) : null, office = rosterOffice(), ids = myIds();
    if (was && was.kind === 'lineup') return groupNo('That didn’t work – please try again');
    // A screen may have changed this phone's own copy before saving it: put back when it is refused
    var no = function (msg) { if (at) { was.id = g.id; arr[arr.indexOf(at)] = was; } return groupNo(msg); };
    g.kind = 'together';
    if (was) ['byId', 'byName', 'askedAt'].forEach(function (k) { if (was[k] === undefined) delete g[k]; else g[k] = was[k]; });
    else if (!(restoring && g.byId && (office || ids.indexOf(g.byId) >= 0))) { g.byId = user ? user.id : ''; g.byName = (user ? personName(user.id) : '').slice(0, 80); g.askedAt = RosterCore.churchDay(Date.now()); }
    if (office) return;
    if (was && ids.indexOf(was.byId) < 0) return no(GROUP_ASKER);
    if ((g.memberIds || []).indexOf(g.byId) < 0) return no(was ? GROUP_STAY : GROUP_NOT_IN);
    if (g.memberIds.length > 12) return no(GROUP_12);
  }
  /** Leave a together group: the person using the app, and nobody else. A group of two (or fewer) goes. Never waits offline. Nobody is
   *  sent a message. Resolves { gone: true when the group itself is gone }. */
  function leaveGroup(id) {
    if (blocked()) return refuse('view only');
    var g = held('groups', id), me = user && user.id;
    if (!g || g.kind !== 'together' || !me || (g.memberIds || []).indexOf(me) < 0) return refuse(say('You are not in this group.'));
    var left = g.memberIds.filter(function (m) { return m !== me; });
    var here = { gone: left.length < 2, data: Object.assign({}, g, { memberIds: left, updatedAt: now() }) };
    return (LIVE ? Live.groupLeave(id, me) : Promise.resolve(here)).then(function (r) {
      db.groups = all('groups').filter(function (x) { return x.id !== id; }).concat(r.gone ? [] : [Object.assign({}, r.data, { id: id })]);
      if (r.gone) delete shadow['groups/' + id]; else remember('groups', get('groups', id));
      audit('Left a serving group', 'groups/' + id);
      save(); changed(); return { gone: r.gone };
    });
  }

  /** A Keep apart group, saved to apart/{id} (the church office only; no version, and the log names nobody). */
  function putApart(g) {
    if (!rosterOffice()) return groupNo(GROUP_OFFICE);
    var was = g.id ? held('apart', g.id) : null, old = g.id ? held('groups', g.id) : null;
    if (g.kind !== 'apart' || (was && was.otherId) || (old && old.kind !== 'apart')) return groupNo('That didn’t work – please try again');   // a together group never becomes one, nor the other way round
    if (!g.id) g.id = uid('gr');
    var x = { id: g.id, kind: 'apart', name: String(g.name || ''), memberIds: (g.memberIds || []).filter(function (m, i, a) { return m && a.indexOf(m) === i; }), note: String(g.note || ''),
      createdAt: (was || old || {}).createdAt || now(), updatedAt: now() };
    db.apart = all('apart').filter(function (y) { return y.id !== x.id; }).concat([x]);
    if (old) db.groups = all('groups').filter(function (y) { return y.id !== x.id; });
    if (LIVE) Live.apartWrite([x], old ? ['groups/' + x.id] : []).catch(function () {});   // told already
    audit(was || old ? 'Changed a keep-apart group' : 'Set up a keep-apart group', 'apart');
    save(); changed(); return g;
  }
  function removeApart(id) {
    if (!rosterOffice()) return groupNo(GROUP_OFFICE);
    var there = !!held('apart', id), old = held('groups', id);
    db.apart = all('apart').filter(function (y) { return y.id !== id; });
    if (old) db.groups = all('groups').filter(function (y) { return y.id !== id; });
    if (LIVE) Live.apartWrite([], (there ? ['apart/' + id] : []).concat(old ? ['groups/' + id] : [])).catch(function () {});
    audit('Removed a keep-apart group', 'apart'); save(); changed();
  }
  /** groupsWithout's part for Keep apart groups and private requests (the church office's app only: no other holds them). */
  function apartWithout(personId, keepId) {
    if (!rosterOffice()) return;
    all('apart').filter(function (x) { return x.otherId ? x.personId === personId || x.otherId === personId : (x.memberIds || []).indexOf(personId) >= 0; }).forEach(function (x) {
      var m = x.otherId ? [] : x.memberIds.map(function (y) { return y === personId ? keepId || null : y; }).filter(function (y, i, a) { return y && a.indexOf(y) === i; });
      if (m.length > 1) return putApart(Object.assign({}, x, { memberIds: m }));
      if (!x.otherId) return removeApart(x.id);
      dropAsk(x.id); if (LIVE) Live.apartWrite([], ['apart/' + x.id]).catch(function () {});
    });
    all('groups').filter(function (g) { return g.kind === 'apart' && (g.memberIds || []).indexOf(personId) >= 0; }).forEach(function (g) {   // one not moved yet
      var m = g.memberIds.map(function (y) { return y === personId ? keepId || null : y; }).filter(function (y, i, a) { return y && a.indexOf(y) === i; });
      if (m.length > 1) putApart(Object.assign({}, g, { memberIds: m })); else removeApart(g.id);
    });
  }
  /**
   * The move, at each start of the church office's app (whenLoaded; running it again changes nothing): every Keep apart group still in
   * `groups` is copied to apart/{the same id} and deleted there, in one write for each, from the record as the database has it then (one
   * read each). Then, by an Administrator's app: the Version history of Keep apart groups goes – after a move, and once on each
   * Administrator's device, as a Roster coordinator's app may have done the moving but can't delete versions. Resolves how many moved.
   */
  function moveApart() {
    var left = all('groups').filter(function (g) { return g.kind === 'apart'; });
    if (!LIVE || !rosterOffice() || quietNo()) return Promise.resolve(0);   // the demo's records are made in the new shape
    return Live.apartMove(left.map(function (g) { return g.id; })).then(function (n) {
      if (!isAdmin() || all('groups').some(function (g) { return g.kind === 'apart'; })) return n;   // some couldn't be moved (the database still has its older rules): tried again at the next start
      var k = here('church_hub_pref_apartHistory'), done = false; try { done = localStorage.getItem(k) === '1'; } catch (e) { /* private window */ }
      if (done && !n) return n;
      return Live.apartHistory().then(function () { try { localStorage.setItem(k, '1'); } catch (e) { /* private window */ } return n; }, function () { return n; });
    });
  }
  /** At each start of the church office's app: someone who has died or been deleted, still in a serving group, a Keep apart group or a
   *  private request because the app that recorded it may not change those (groupsWithout). Costs nothing when there is nobody. */
  function serveTidy() {
    if (!rosterOffice() || quietNo()) return;
    var ids = {}, add = function (x) { (x || []).forEach(function (id) { if (id) ids[id] = 1; }); };
    all('groups').forEach(function (g) { if (g.kind === 'together') add((g.memberIds || []).concat([g.byId])); });
    all('apart').forEach(function (x) { add((x.memberIds || []).concat([x.personId, x.otherId])); });
    Object.keys(ids).forEach(function (id) { var p = get('people', id); if (p && (p.category === 'Deleted' || p.category === 'Deceased')) groupsWithout(id); });
  }

  /** The church office: Administrators, Roster coordinators, and Pastors with the tick "Manage rosters, teams and services" – who reads a
   *  private request. Kept in Settings by Administrators' apps (settings.rosterOffice, ids only) where rosterTeam is, as a volunteer's phone
   *  can't know who has which access. Not who hears when someone can't make it: that stays rosterTeam. */
  function rosterOfficeNow(st) {
    return all('people').filter(function (p) {
      return p.active !== false && !p.binnedAt && !p.mergedInto && (p.appRole === 'admin' || p.appRole === 'rosters' || (p.appRole === 'pastor' && Access.pastorTicks(st, p.id).indexOf('rosters') >= 0));
    }).map(function (p) { return p.id; }).sort();
  }
  /** Who may read a message to the church office (firestore.rules manager()): the Administrators and the Pastors who can sign in, for the robot that
   *  nudges phones about one, as such a message names nobody (settings.officeReaders, ids only). Kept by Administrators' apps and only while the church
   *  has notifications on; gone with the switch (setPush). Roster coordinators are not in it. */
  function officeReadersNow() {
    return all('people').filter(function (p) { return !Remind.gone(p) && !p.binnedAt && !p.mergedInto && !!(p.email || '').trim() && (p.appRole === 'admin' || p.appRole === 'pastor'); }).map(function (p) { return p.id; }).sort();
  }
  /** Who only shares a sign-in with someone in the church office (a couple with one email address): that sign-in has the access of everyone on
   *  it, so they could read a private request too. Who shares one is Live.signers' to say: the access list, and so the rules, are made from it.
   *  A list of its own (settings.rosterOfficeShares, ids only), kept with rosterOffice and never part of it: these people are not the church
   *  office (officeAsked, Notes.together). */
  function rosterSharesNow(st) {
    var office = rosterOfficeNow(st), out = [];
    office.forEach(function (id) {
      var ids = Live.signers(get('people', id)).map(function (p) { return p.id; });
      if (ids.indexOf(id) >= 0) ids.forEach(function (x) { if (office.indexOf(x) < 0 && out.indexOf(x) < 0) out.push(x); });
    });
    return out.sort();
  }
  /** Who the church office is, for the words about serving groups (officeAsked, Notes); who would see a private request is seesApartAsk.
   *  Until an Administrator's app has kept it once: rosterTeam, which holds the same people and a few more. */
  function rosterOfficeIds() { var st = (db && db.settings) || {}; return LIVE ? (st.rosterOffice || st.rosterTeam || []).slice() : rosterOfficeNow(st); }
  /**
   * Would this person see a private request that names them? { sees, shares, code, why }: sees true (code 'office': they are the church
   * office, or – shares true – only share a sign-in with someone who is), false, or null when this phone can't tell yet (code 'unsure': an
   * Administrator's app has not kept the two lists, or they have not arrived). Only false may be sent; otherwise why is the sentence to
   * show, translated. name: as the screen shows it, for someone this phone has no record of ("This person …" without it).
   */
  function seesApartAsk(otherId, name) {
    var st = (db && db.settings) || {}, office = LIVE ? st.rosterOffice : rosterOfficeNow(st), shares = LIVE ? st.rosterOfficeShares : rosterSharesNow(st);
    var x = { name: name || (get('people', otherId) ? personName(otherId) : '') };
    if (office && office.indexOf(otherId) >= 0) return { sees: true, shares: false, code: 'office', why: x.name ? say('{name} is part of the church office and would see this request. Please speak to a pastor instead.', x) : say('This person is part of the church office and would see this request. Please speak to a pastor instead.') };
    if (shares && shares.indexOf(otherId) >= 0) return { sees: true, shares: true, code: 'office', why: x.name ? say('{name} shares a sign-in with someone in the church office and could see this request. Please speak to a pastor instead.', x) : say('This person shares a sign-in with someone in the church office and could see this request. Please speak to a pastor instead.') };
    if (!office || !shares) return { sees: null, shares: false, code: 'unsure', why: say('This phone can’t check yet who would see this request, so nothing was sent. Please try again later.') };
    return { sees: false, shares: false, code: '', why: '' };
  }
  function askNo(code, msg) { var e = new Error(say(msg)); e.code = code; return Promise.reject(e); }
  /**
   * A private request not to serve with someone (otherId), with a reason if they want to give one (note, at most 300 characters). It goes to
   * the church office and can't be read back by anyone else, the sender included. Only while online: nothing about it is ever kept on this
   * device – not on the list of things that wait, not in this phone's lists, not in the database's own copy here (Live.apartAsk), not in the
   * log. Resolves true; rejects with a message to show and a code: 'nobody', 'self', 'office' (they would read it),
   * 'unsure' (this phone can't tell yet whether they would), 'offline', 'view', 'failed'.
   */
  function askApart(otherId, note) {
    if (previewing() || !user) return askNo('view', PREVIEW_MSG);
    if (!otherId || typeof otherId !== 'string') return askNo('nobody', 'Choose the person first.');
    if (otherId === user.id) return askNo('self', 'Choose someone other than yourself.');
    var would = seesApartAsk(otherId);
    if (would.sees && !would.shares) return askNo('office', 'This person is part of the church office and would see this request. Please speak to a pastor instead.');
    if (would.sees !== false) return askNo(would.code, would.why);
    if (offline()) return askNo('offline', 'This can only be sent while you’re online. Nothing was kept on this device.');
    if (blocked()) return askNo('failed', 'Your request wasn’t sent. Please try again.');
    var x = { personId: user.id, otherId: otherId, note: String(note || '').trim().slice(0, 300), createdAt: now() }, id = randomId();
    if (!LIVE) { db.apart.push(Object.assign({ id: id }, x)); save(); changed(); return Promise.resolve(true); }   // the demo is one browser: its church office reads it there
    return Live.apartAsk(id, x).then(function () { return true; }, function () { return askNo('failed', 'Your request wasn’t sent. Please try again.'); });
  }
  /** A random id that says nothing: not who, not when. Never one made from the two people's ids – a refused second request would then tell
   *  someone on a shared sign-in that there is one. */
  function randomId() {
    var a = new Uint8Array(20), abc = 'abcdefghijkmnpqrstuvwxyz23456789'; (window.crypto || window.msCrypto).getRandomValues(a);
    return Array.prototype.map.call(a, function (n) { return abc.charAt(n % 32); }).join('');
  }
  /** The waiting private requests, oldest first (the church office; nobody else holds any): [{ id, personId, otherId, note, createdAt }]. */
  function apartAsks() {
    if (!rosterOffice()) return [];
    return all('apart').filter(function (x) { return !!x.otherId; }).map(copy).sort(function (a, b) { return (a.createdAt || '') < (b.createdAt || '') ? -1 : 1; });
  }
  function dropAsk(id) { db.apart = all('apart').filter(function (y) { return y.id !== id; }); if (!apartAsks().length) askSeenOff(); }
  /** The note "A private request is waiting" has one id for ever (Notes.apartAskId), so once nothing waits, "read" or "hidden" is
   *  forgotten: the next request shows as new. */
  function askSeenOff() {
    if (!user || typeof Notes === 'undefined') return;
    var id = Notes.apartAskId(user.id), s = noteSeen(), not = function (x) { return x !== id; };
    if (s.read.indexOf(id) >= 0 || s.hidden.indexOf(id) >= 0) noteSeen({ read: s.read.filter(not), hidden: s.hidden.filter(not) });
  }
  /** Answer one: keep – the Keep apart group for the two is made (no name, no note: the reason is never copied) and the request deleted, in
   *  one write; otherwise it is only deleted. Nobody is told anything. Resolves { kept }; { gone: true } when someone else had answered it. */
  function answerApart(id, keep) {
    if (blocked()) return refuse('view only');
    if (!rosterOffice()) return refuse(say(GROUP_OFFICE));
    var q = held('apart', id); if (!q || !q.otherId) return refuse(say('This request has already been answered.'));
    var pair = [q.personId, q.otherId], both = all('apart').some(function (x) { return !x.otherId && pair.every(function (p) { return (x.memberIds || []).indexOf(p) >= 0; }); });
    var g = keep && !both ? { id: uid('gr'), kind: 'apart', name: '', memberIds: pair, note: '', createdAt: now(), updatedAt: now() } : null;   // kept apart already: nothing to make
    return (LIVE ? Live.apartAnswer(id, g) : Promise.resolve(true)).then(function (there) {
      dropAsk(id);
      if (there && g) db.apart = all('apart').filter(function (y) { return y.id !== g.id; }).concat([g]);
      if (there) audit('Answered a private request about serving', 'apart');
      save(); changed(); return there ? { kept: !!keep } : { kept: false, gone: true };
    });
  }
  /**
   * Someone left, died, was deleted or merged into another record (keepId): out of every serving group and team. A serving group with
   * fewer than two left goes, as always. A team: RosterCore.lineupWithout (no longer its leader); a team with nobody left is deleted, one
   * with one person left is kept (its card says so). With keepId the other record takes their place instead. What is left is worked out
   * when the save's turn comes (lineupLeaving), so several people may be removed at the same moment. Resolves once every team's
   * save has finished (they run one after the other within a department: lineupTurn); a refused one is only logged, as before.
   * The church office's app also takes them out of every Keep apart group, deletes every private request they sent or are named in, and
   * takes their name off the groups they asked for. A serving group is changed only by the church office's app: another app that does this
   * (a Pastor without the roster tick recording a death) leaves it, and the office's app does it when it next starts (serveTidy).
   */
  function groupsWithout(personId, keepId) {
    var saves = [];
    apartWithout(personId, keepId);
    all('groups').slice().forEach(function (g) {
      var asked = g.kind === 'together' && g.byId === personId;
      var inIt = asked || (g.memberIds || []).indexOf(personId) >= 0 || (g.seats || []).some(function (st) { return st.id === personId; });
      if (!inIt) return;
      if (g.kind === 'lineup') {   // what is left is worked out when the save's turn comes, from the team as the earlier saves left it (G1)
        saves.push(lineupTurn([g.teamId], function () { return lineupLeaving(g.id, personId, keepId); }).catch(function (e) { console.warn('team', e && e.message); }));
        return;
      }
      if (g.kind === 'apart' || !rosterOffice()) return;
      g = copy(g); g.memberIds = g.memberIds.map(function (m) { return m === personId ? keepId || null : m; }).filter(function (m, i, a) { return m && a.indexOf(m) === i; });
      if (asked) { if (keepId) { g.byId = keepId; g.byName = personName(keepId).slice(0, 80); } else ['byId', 'byName', 'askedAt'].forEach(function (k) { delete g[k]; }); }
      if (g.memberIds.length < 2) remove('groups', g.id); else keepingAsker(function () { put('groups', g); });
    });
    return Promise.all(saves).then(function () {});
  }
  /**
   * groupsWithout's save for one team, in its department's turn: the team read again (gone: nothing to do), then what is left of it
   * (RosterCore.lineupWithout, or with keepId the other record in their seats), saved or deleted straight away. Two people leaving one team
   * at the same moment (Import's unimport) are then both out of it: the second starts from the team the first save left. Never calls
   * saveLineup or removeLineup, which would wait for this very turn.
   */
  function lineupLeaving(id, personId, keepId) {
    var g = get('groups', id); if (!g || g.kind !== 'lineup') return Promise.resolve();
    if ((g.memberIds || []).indexOf(personId) < 0 && !(g.seats || []).some(function (st) { return st.id === personId; })) return Promise.resolve();
    if (keepId) {
      var x = copy(g); x.seats = (x.seats || []).map(function (st) { return st.id === personId ? Object.assign({}, st, { id: keepId, n: shortOf(get('people', keepId)) || st.n }) : st; });
      if (x.leaderId === personId) x.leaderId = keepId;
      return saveLineupNow(x);
    }
    var left = RosterCore.lineupWithout(g, personId);
    return left ? saveLineupNow(left) : removeLineupNow(id);
  }
  /** Delete services (the roster team). Each one's turns go first, drafts too, and the service only once they are all gone – so no turn
   *  is ever left pointing at a service that isn't there. Not one batch: every turn leaves its own note for the other devices
   *  (goneNote), which takes a look-up each, and Firestore allows 20 in a batch. If it stops halfway the service is still there:
   *  press again. Their lines on the month's roster page go in one write in between (Live.pageWithout), or Undo would bring the service
   *  back with people who are no longer on it. Rejects when something couldn't be deleted. */
  function removeServices(ids) {
    if (blocked('services')) return refuse('view only');
    if (!rosterOffice()) return refuse('Only the roster team can change this.');
    var one = function (id) {
      var list = all('assignments').filter(function (a) { return a.serviceId === id; }), turns = list.map(function (a) { return a.id; }), sv = get('services', id);
      if (!turns.length) { remove('services', id, 'Removed a service'); return Promise.resolve(); }
      return (LIVE ? Live.dropTurns(turns, true) : Promise.resolve()).then(function () {
        db.assignments = all('assignments').filter(function (a) { return turns.indexOf(a.id) < 0; }); swapsDrop(turns);
        // also of who said no: their line may still be on the page (it goes when the office's app next looks). A draft never has one
        return LIVE && sv ? Live.pageWithout(sv.date, list.filter(function (a) { return !RosterCore.isDraft(a); }).map(function (a) { return a.id; })) : null;
      }).then(function () { return one(id); });   // someone may have been added meanwhile
    };
    return Promise.all(ids.map(one)).then(function () { return ids.length; });
  }
  /** A message whose id is made from what it is about, so the database refuses it when it was already sent – quietly, as nothing went
   *  wrong (the welcome to a team). Resolves true when it was sent. Never waits on the phone. */
  function noteOnce(m, auditText) {
    if (quietNo() || !m || !m.id || getRaw('messages', m.id)) return Promise.resolve(false);   // stored already (a worked-out note with its id doesn't count)
    var o = copy(m); o.createdAt = now(); o.updatedAt = o.createdAt;
    var keep = function () { db.messages = all('messages').filter(function (x) { return x.id !== o.id; }).concat([o]); if (auditText) audit(auditText, 'messages/' + o.id); save(); changed(); return true; };
    return LIVE ? Live.quietWrite('messages/' + o.id, o).then(function (sent) { return sent ? keep() : false; }) : Promise.resolve(keep());
  }
  /* ---------- a department leader's message (Serving today; js/messages.js ledMessage; docs/POPIA.md "A department leader's message") ---------- */
  var ledTry = null;   // the last message whose answer never came: the same words again are the same message, so it can't arrive twice
  /**
   * A department's leader writes to someone with a published scheduled position there. a = { turnId, name: the person as the screen shows them }.
   * Nothing on this phone says how old anybody is: it sends to the one person, and a no from the database means that somebody else must get it too
   * (firestore.rules ledNote). So the first no is an answer, not a fault: it is told to nobody and leaves no line in the log. copied: true – the leader
   * has seen who else gets it and tapped Send to both. Never waits on the phone, never while viewing as someone else.
   * Always resolves { state }: 'sent' | 'share' (ask again with copied; copy: { extra: which group, n, names: those this phone knows }) | 'nobody'
   * (someone else must get it, and nobody has been chosen) | 'refused' (the database said no to that too) | 'failed' (no answer: try again) |
   * 'offline' | 'view' (said already) | 'notyours' | 'empty' | 'long'.
   */
  function leaderWrite(a, body, copied) {
    var is = function (state, more) { return Promise.resolve(Object.assign({ state: state }, more)); };
    if (previewing() || !user) return is('view');
    if (offline()) return is('offline');
    if (blocked()) return is('view');
    var t = getRaw('assignments', (a || {}).turnId);
    if (!t || !t.personId || RosterCore.isDraft(t) || myIds().indexOf(t.personId) >= 0 || !Access.leadsTeam(get('teams', t.teamId), myIds())) return is('notyours');
    var d = Msg.libraryData(settings(), myIds()), copy_ = Msg.ledCopy(t.personId, user, d);
    var m = Msg.ledMessage({ turnId: t.id, personId: t.personId, name: a.name }, body, user, d, !!copied);
    if (m.error) return is(m.error === 'grownup' ? 'nobody' : m.error === 'nobody' ? 'notyours' : m.error);
    var key = JSON.stringify([m.to, m.aboutId, m.body]);
    m.id = ledTry && ledTry.key === key ? ledTry.id : uid('ms'); ledTry = { key: key, id: m.id };
    m.createdAt = now(); m.updatedAt = m.createdAt;
    var answer = LIVE ? Live.leadSend('messages/' + m.id, m) : Promise.resolve(Access.under18(getRaw('people', t.personId)) === !!copied ? 'sent' : 'no');   // the demo is one browser: it answers as the database would
    return answer.then(function (said) {
      if (said === 'failed') return { state: 'failed' };
      ledTry = null;
      if (said === 'sent') {
        db.messages = all('messages').filter(function (x) { return x.id !== m.id; }).concat([m]);
        audit('Sent a message about a scheduled position in their department', 'messages/' + m.id); save(); changed();
        return { state: 'sent' };
      }
      if (copied) return { state: 'refused' };
      if (copy_.extra === 'none') return { state: 'nobody' };
      return { state: 'share', copy: { extra: copy_.extra, n: copy_.ids.length, names: copy_.ids.map(function (id) { return get('people', id) ? personName(id) : ''; }).filter(Boolean) } };
    });
  }
  /* ---------- Notes this phone works out for itself (js/notes.js; one shape for notes, step 2a; docs/POPIA.md "Messages") ----------
   * Messages, the menu's count and Home all read list('messages'): the stored messages plus the notes this phone works out from
   * records it already holds – own roster and event reminders, a leader's "still to answer", the two Office notices (Administrators
   * and Pastors), and Petty cash's notes – a stored one winning when both have the same id (Notes.merge). Nothing is worked out while
   * viewing as someone else, or while Messages is off. Read or not, and "deleted" (hidden: a worked-out note can't be deleted), are
   * kept on this device for one sign-in and person – ids only – never on a shared or public computer (in memory only there), and
   * cleared with the device's other kept data at sign-out, a wipe, a purge and the shared-computer tick (noteWipe). */
  var NOTE_KEY = here('church_hub_notes:'), REVIEW_KEY = here('church_hub_cardreview:'), THANKS_KEY = here('church_hub_cardthanks:'), noteHere = {}, workMemo = null;
  function noteKey() {
    if (!user || previewRole) return '';
    if (!LIVE) return NOTE_KEY + 'demo:' + user.id;
    return Live.session() ? NOTE_KEY + Live.session().email + ':' + user.id : '';
  }
  /** { read: [ids], hidden: [ids] } for the worked-out notes; call with one to keep it (the newest 300 of each). */
  function noteSeen(next) {
    var k = noteKey(), none = { read: [], hidden: [] }; if (!k) return none;
    if (next) {
      var keep = { read: (next.read || []).slice(-300), hidden: (next.hidden || []).slice(-300) };
      noteHere[k] = keep; workMemo = null;
      if (lateOnDevice()) try { localStorage.setItem(k, JSON.stringify(keep)); delete noteHere[k]; } catch (e) { /* no room: this page keeps it */ }
    }
    if (noteHere[k]) return copy(noteHere[k]);
    if (!lateOnDevice()) return none;
    try { var x = JSON.parse(localStorage.getItem(k) || 'null'); return x && Array.isArray(x.read) && Array.isArray(x.hidden) ? x : none; } catch (e) { return none; }
  }
  /** Forget them: for one sign-in (email), one person (pid), or all of them. */
  function noteWipe(email, pid) {
    var starts = [NOTE_KEY, CLEARED_KEY, REVIEW_KEY, THANKS_KEY].map(function (x) { return x + (email ? email + ':' : ''); }), hit = function (k) { return starts.some(function (s) { return k.indexOf(s) === 0; }) && (!pid || k.slice(-pid.length - 1) === ':' + pid); };
    Object.keys(noteHere).forEach(function (k) { if (hit(k)) delete noteHere[k]; });
    try { Object.keys(localStorage).forEach(function (k) { if (hit(k)) localStorage.removeItem(k); }); } catch (e) { /* private window */ }
    if (LIVE && !email) Live.useForget(pid);   // and what was counted for their usage record and not sent yet
    workMemo = null;
  }
  function partOn(id) {
    if (typeof Hub !== 'undefined' && Hub.isOn) return Hub.isOn(id);
    var on = ((settings() || {}).modules || {}); return id === 'petty' ? on.petty === true : on[id] !== false;
  }
  /** What js/notes.js needs, part by part (a part left out when it, or Messages, is off). */
  function noteData() {
    if (!user || previewRole || typeof Notes === 'undefined' || !db || !partOn('messages')) return null;
    var me = user.id, I = typeof I18n !== 'undefined' ? I18n : null, T = I ? I.t : null, name = personName(me), d = {};
    var fmt = typeof Hub !== 'undefined' && Hub.fmt ? function (x) { return Hub.fmt(x, true); } : null;
    var nameOf = function (id) { var p = get('people', id) || get('pickNames', id), n = get('pettyNames', id); return p ? Msg.nameOf(p) : n ? n.name || '' : ''; };
    if (reminders().remindOn) {
      var day = RosterCore.churchDay(Date.now());   // days away that repeat, for 40 days each way: a reminder is due at most 28 days before its service
      var shown = all('assignments').filter(function (a) { return !RosterCore.isDraft(a); });
      d.roster = { me: me, ids: myIds(), name: name, turns: shown, services: all('services'), periods: all('rosterPeriods'), teams: all('teams'), positions: all('positions'),
        away: RosterCore.awayWhole(all('blockouts').concat(all('away')).filter(function (b) { return b.personId === me; }), RosterCore.addDays(day, -40), RosterCore.addDays(day, 40)), cfg: rosterConfig(), rosterTeam: rosterTeam(), dayWords: dayBeforeWords };
    }
    if (partOn('events')) d.events = { me: me, events: all('events'), signups: all('eventSignups'), T: T, fmtDate: fmt };
    if (isAdmin() || isPastor()) d.office = { me: me, manager: true, partnerApps: all('partnerApps'), lifeAsks: partOn('life') ? all('lifeAsks') : [], groups: list('lifeGroups'), nameOf: nameOf, T: T };
    if (all('serveOffers').some(function (o) { return o.kind === 'team'; })) d.teams = { me: me, ids: myIds(), office: rosterOffice(), teams: all('teams'), offers: all('serveOffers'), nameOf: nameOf, T: T };   // asking to join a team
    if (partOn('rosters')) d.newLeader = { me: me, teams: all('teams'), T: T };   // someone who was made a department leader
    if (partOn('rosters')) d.unmatched = unmatchedData();   // the church office: scheduled positions that no longer match
    if (partOn('rosters') && Notes.TOGETHER_LIVE) d.together = { me: me, office: rosterOffice(), officeIds: rosterOfficeIds(), groups: all('groups').filter(function (g) { return g.kind === 'together'; }),
      waiting: apartAsks().map(function (x) { return { createdAt: x.createdAt }; }), personOf: function (id) { return get('people', id); }, nameOf: nameOf, T: T };   // serving together, and private requests (js/notes.js)
    var isSwap = function (x) { return !!x.swapped || (!!x.swap && x.status === 'taken'); };   // two people swapped: are two now together who are kept apart? The place says so, and the request while it is there
    if (partOn('rosters') && rosterOffice() && (all('assignments').some(isSwap) || all('serveSwaps').some(isSwap))) d.swaps = { me: me, today: serveDay(), asks: all('serveSwaps'), assignments: all('assignments'), services: all('services'), positions: all('positions'), people: all('people'), groups: list('groups').filter(function (g) { return g.kind === 'apart'; }), nameOf: nameOf, T: T, fmtDate: fmt };
    if (partOn('rosters')) d.swapNo = { me: me, today: serveDay(), asks: all('serveSwaps').filter(function (q) { return !!q.swap && q.fromId === me; }), assignments: all('assignments'), services: all('services'), line: swapLine, T: T };   // the person asked can't swap
    var asked = cardReviewAsked(); if (asked) d.cardReview = { me: me, round: asked.round, T: T };   // answers to prayer, in June and December
    if (partOn('petty') && typeof Petty !== 'undefined') {
      var st = settings() || {}, ap = pettyApprovers(), alive = function (p) { return p && p.active !== false && !p.binnedAt && !p.mergedInto && p.category !== 'Deceased'; };
      var add = function (out, ids) { (ids || []).forEach(function (x) { if (x && out.indexOf(x) < 0) out.push(x); }); return out; };
      var admins = add(ap.admins, all('people').filter(function (p) { return p.appRole === 'admin' && alive(p); }).map(function (p) { return p.id; }));   // as js/mod-petty.js finds them
      var council = ap.council; all('leaderBodies').forEach(function (b) { if (/council/i.test(b.name || '')) add(council, b.memberIds); });
      d.petty = { me: me, name: name, entries: all('pettyEntries'), tins: all('pettyTins'), settings: st, keepers: Petty.keepers(st), admins: admins, council: council, nameOf: nameOf, T: T };
    }
    return d;
  }
  /** The worked-out notes as this person has them on this device: read ones carry them in readBy, hidden ones are left out. Kept
   *  until anything changes (or the minute turns, as reminders come due with the clock). */
  function workedOut() {
    var t = Date.now(), lang = typeof I18n !== 'undefined' && I18n.get ? I18n.get() : '', key = rev + ':' + Math.floor(t / 6e4) + ':' + (user ? user.id : '') + ':' + previewRole + ':' + lang;
    if (workMemo && workMemo.key === key) return workMemo.w;
    var d = noteData(), w = d ? Notes.work(d, t) : { notes: [], lowSince: {} };
    if (w.notes.length) {
      var seen = noteSeen(), read = {}, hid = {}, me = user.id;
      seen.read.forEach(function (id) { read[id] = 1; }); seen.hidden.forEach(function (id) { hid[id] = 1; });
      w.notes = w.notes.filter(function (m) { return !hid[m.id]; });
      w.notes.forEach(function (m) { if (read[m.id] && m.readBy.indexOf(me) < 0) m.readBy = m.readBy.concat([me]); });
    }
    workMemo = { key: key, w: w };
    return w;
  }
  var mergeMemo = null;
  /** Stored messages and worked-out notes, as one list (Notes.merge). */
  function messagesNow() {
    var s = all('messages'), w = workedOut();
    if (mergeMemo && mergeMemo.s === s && mergeMemo.len === s.length && mergeMemo.w === w) return mergeMemo.out;
    mergeMemo = { s: s, len: s.length, w: w, out: w.notes.length ? Notes.merge(s, w) : s };
    return mergeMemo.out;
  }
  /** A worked-out note shown now (not one that is stored), or null. */
  function workedGet(id) {
    if (!id || getRaw('messages', id)) return null;
    return messagesNow().filter(function (m) { return m.id === id && m.local; })[0] || null;
  }
  /** Reminders come due with the clock, not with a change: every few minutes, if the worked-out notes are not the ones last shown,
   *  the screens are told (the menu's count, Home, Messages). */
  var noteIdsShown = '';
  function noteClock() {
    try { reviewLook(); } catch (e) { console.error('notes', e); }   // a page left open: once a day at most (it decides itself)
    try { var ids = workedOut().notes.map(function (m) { return m.id; }).sort().join(); if (ids !== noteIdsShown) { var first = noteIdsShown === '' && !ids; noteIdsShown = ids; if (!first) changed(); } } catch (e) { console.error('notes', e); }
  }
  if (typeof window !== 'undefined' && typeof setInterval === 'function') setInterval(function () { awake(noteClock); }, 3 * 6e4);
  /** Does this tab rest (nobody has looked at it for 2 minutes), or is it still catching up after it? Never the same as being offline. */
  function resting() { return LIVE && Live.resting(); }
  /** For what the app does by itself, by the clock or after a change: fn runs now – or once, when a resting tab is back and every list has been
   *  confirmed by the database (Live.awake). Give the same function each time, so that it waits only once. */
  function awake(fn) { if (LIVE) Live.awake(fn); else fn(); }
  /** "Delete" on a worked-out note: hidden on this device. */
  function noteHide(id) { var s = noteSeen(); if (s.hidden.indexOf(id) < 0) { s.hidden.push(id); noteSeen(s); } changed(); }
  /** Why someone can't make a turn, for the people their message went to (Pastors can open every message, so it isn't in it).
   *  Call with the saved 'declined' message. */
  function saveDeclineNote(message, text) {
    text = String(text || '').trim().slice(0, 300); if (!text || !message || !message.id || message.roster !== 'declined') return null;
    return put('declineNotes', { id: message.id, fromId: message.fromId, to: message.to.slice(), text: text });
  }
  /** Delete a person's restricted information (medical and pastoral notes) – used for POPIA deletion requests.
   *  Works even for an Administrator, who cannot read these notes. */
  function purge(personId) {
    if (blocked()) return;
    db.notes = list('notes').filter(function (n) { return n.personId !== personId; });
    db.officeNotes = list('officeNotes').filter(function (n) { return n.personId !== personId; });
    if (db.idNumbers) db.idNumbers = db.idNumbers.filter(function (x) { return x.id !== personId; });
    var p = get('people', personId); if (p) delete p.medical;
    if (db.history) db.history = db.history.filter(function (e) { return !(e.c === 'people' && e.rid === personId); });   // their earlier versions too
    if (LIVE) Live.purge(personId);
    if (!isAdmin()) pushGone(personId);   // a Pastor: Live.purge takes their devices only for an Administrator
    lifeAsksDrop(function (a) { return a.personId !== personId; });   // their requests to join a Midweek Group
    dropStops(all('serveStops').filter(function (o) { return o.personId === personId; }));
    noteWipe('', personId);   // what this device kept about their worked-out notes
    contactNoteWipe('', personId);   // and a correction noted about them, whoever noted it here
    var own = !!user && (user.id === personId || (LIVE && !!Live.session() && Live.session().household.some(function (h) { return h.personId === personId; })));
    if (own) { officeOut(); pushForget(); }
    try { if (own && typeof BioLock !== 'undefined') BioLock.forget(localStorage, 'purge'); } catch (x) {}   // their own deletion: nothing of theirs stays on this device
    save();
  }
  /* ---------- Version history and Undo (rules: js/history.js; screens: js/history-ui.js; POPIA "Version history") ----------
   * Every put / remove of a record in History.COVER, made on this device, becomes a version: kept in `history` (live: history/{id},
   * written only by people the rules let write it, quietly; demo: db.history) and passed to Store.onVersion listeners (the Undo bar).
   * Changes that arrive from other devices are not versions here – their own device wrote them. Nothing while viewing as another
   * role or offline (put/remove stop first). "Before" is what was last saved, not the screen's copy: screens often change a record in place. */
  var versionListeners = [], lastVersion = {}, shadow = {}, restoring = false;
  function keepsHistory(c) { return typeof History !== 'undefined' && History.covered(c); }
  /** The demo: each covered record as last saved (a string, so changing the record in place doesn't change this). */
  function remember(c, rec) { if (!LIVE && rec && rec.id) shadow[c + '/' + rec.id] = JSON.stringify(rec); }
  function rememberAll() {
    shadow = {}; lastVersion = {};
    if (LIVE || typeof History === 'undefined' || !db) return;
    Object.keys(History.COVER).forEach(function (c) { all(c).forEach(function (r) { remember(c, r); }); });
  }
  function lastSaved(c, id, prev) {
    if (LIVE) return Live.saved(c, id) || prev;
    var s = shadow[c + '/' + id]; return s ? JSON.parse(s) : prev;
  }
  function versioned(c, before, after) {
    if (previewRole || !user || erasing) return;
    if (goneOut(c, before, after)) return;   // a deleted person is just being taken out: no version keeps them, and no Undo puts them back (versionsWithout)
    var e = History.entry(c, before, after, { id: user.id, name: ((user.preferredName || user.firstName || '') + ' ' + (user.lastName || '')).trim() }, now(), uid('hv'));
    if (!e) return;
    if (restoring && e.kind === 'edit') e.kind = 'restore';
    var k = c + '/' + e.rid, kept = (e.kind === 'edit' && History.merge(lastVersion[k], e)) || e;   // saving as you type: one version
    if (kept !== e && goneOut(c, kept.before, e.before)) kept = e;   // … never one widened back to before a deletion
    lastVersion[k] = kept;
    if (LIVE) Live.historySave(kept);
    else {
      var h = db.history = db.history || [], i = h.findIndex(function (x) { return x.id === kept.id; });
      if (i >= 0) h[i] = kept; else h.push(kept);
      var gone = History.prune(h, now()); if (gone.length) db.history = h.filter(function (x) { return gone.indexOf(x.id) < 0; });
    }
    versionListeners.forEach(function (fn) { try { fn(kept); } catch (x) { console.error(x); } });
  }
  /* What a deletion does about names kept inside other records' earlier versions and on sent messages (js/mod-privacy.js; POPIA "A request to be
   * deleted"). GONE_NAME: as firestore.rules messages has it. */
  var GONE_NAME = 'Deleted person', erasing = false, homesGone = {}, NAMED_IN = { careGroups: 1, groups: 1, leaderBodies: 1, events: 1, studies: 1 };
  /** Does this record, as a version keeps it, carry the person's name (not only their record number, which reads "Deleted person")? */
  function namesPerson(r, id) {
    if (!r) return false;
    return !!(r.names || {})[id] || (r.byId === id && !!r.byName && r.byName !== GONE_NAME) || (r.fromId === id && !!r.fromName && r.fromName !== GONE_NAME)
      || ['past', 'certs', 'seats'].some(function (k) { return Array.isArray(r[k]) && r[k].some(function (x) { return !!x && (x.personId === id || x.id === id); }); });
  }
  /** Is a deleted person in this record before (by name, or as a member) and not after? Also on another device that tidies up later (serveTidy, syncCerts). */
  function goneOut(c, before, after) {
    var holds = function (r, id) { return namesPerson(r, id) || ((r || {}).memberIds || []).indexOf(id) >= 0; };
    return !!before && !!NAMED_IN[c] && all('people').some(function (p) { return p.category === 'Deleted' && holds(before, p.id) && !holds(after, p.id); });
  }
  /** A deletion: run fn (it changes the records, and gives the ids of the households it deleted) without keeping a version of any of it; then
   *  delete the earlier versions of other records that carry the person's name, and of those households. Versions that only hold their record number
   *  stay. → Promise of how many; rejects when some could not be deleted. Reads: each such version (some twice), those of the groups they are in, those of
   *  the leadership groups, and at least one for each of the 7 questions (one more for each household). Only an Administrator may delete versions. */
  function versionsWithout(personId, fn) {
    erasing = true;
    try { homesGone[personId] = (homesGone[personId] || []).concat(fn() || []); } finally { erasing = false; }
    var homes = homesGone[personId], hit = function (e) { return (e.c === 'families' && homes.indexOf(e.rid) >= 0) || (!!NAMED_IN[e.c] && (namesPerson(e.before, personId) || namesPerson(e.after, personId))); };
    if (!isAdmin()) return Promise.reject(new Error('Administrators only'));
    if (LIVE) return Live.whenSaved(15000).then(function () { return Live.versionsDrop(personId, homes, hit); });
    var h = db.history || []; db.history = h.filter(function (e) { return !hit(e); }); save();
    return Promise.resolve(h.length - db.history.length);
  }
  /** A deletion: the messages the person sent come from "Deleted person", and a title that holds their name (as the message has it) has those words
   *  there instead. What the messages say stays. Call it after their own record is saved: the rules ask it. → Promise of how many; rejects
   *  when some could not be changed. Reads: one for each message they sent (at least one). */
  function messagesUnname(personId) {
    if (!isAdmin()) return Promise.reject(new Error('Administrators only'));
    var bare = function (m) {   // as firestore.rules: every place the name stands in the title
      // A name with a sign of a pattern in it is never used as one (it could keep the browser busy for ever): the title goes as it is. Where the
      // rules, which do read it as a pattern, want another title, the database refuses it and the window says so. A dot ("J.P.") is harmless
      var title = String(m.title || ''); if (!/[\\^$*+?()[\]{}|]/.test(m.fromName)) title = title.replace(new RegExp(m.fromName, 'g'), GONE_NAME);
      return { fromName: GONE_NAME, title: title };
    }, named = function (m) { return m.fromId === personId && !!m.fromName && m.fromName !== GONE_NAME; };
    if (LIVE) return Live.whenSaved(15000).then(function () { return Live.messagesUnname(personId, named, bare); });
    var l = all('messages').filter(named); l.forEach(function (m) { Object.assign(m, bare(m)); });
    if (l.length) { save(); changed(); }
    return Promise.resolve(l.length);
  }
  /** Who may see earlier versions: Administrators and Pastors (as firestore.rules). */
  function historyCan() { return !!user && (isAdmin() || isPastor()); }
  function versions(c, id) {
    if (!historyCan()) return Promise.resolve([]);
    if (!LIVE) return Promise.resolve(History.forRecord(db.history || [], c, id));
    if (offline()) return Promise.reject(new Error('offline'));
    return Live.historyFor(c, id);
  }
  /** Changes made inside fn are marked "Put back" in the history (Undo, Version history). */
  function asRestore(fn) { restoring = true; try { return fn(); } finally { restoring = false; } }
  /** A once-a-day job on this device (e.g. the "new version?" check): has it been done today, and note that it was. Not personal; kept per device. */
  function doneToday(name) { try { return localStorage.getItem('church_hub_pref_' + name) === todaySA(); } catch (e) { return false; } }
  function markToday(name) { try { localStorage.setItem('church_hub_pref_' + name, todaySA()); } catch (e) { /* private window */ } }
  function todaySA() { return new Date(Date.now() + 2 * 3600 * 1000).toISOString().slice(0, 10); }   // the day in South African time
  /** Clearing out versions older than 90 days: once a day, by an Administrator's app (live), quietly. */
  function historyTidy() {
    if (!LIVE || !isAdmin() || previewRole || offline() || typeof History === 'undefined') return Promise.resolve(0);
    var day = now().slice(0, 10), k = here('church_hub_pref_historyTidy');
    try { if (localStorage.getItem(k) === day) return Promise.resolve(0); localStorage.setItem(k, day); } catch (e) { /* private window */ }
    return Live.historyTidy(History.cutoff(now()));
  }

  /** POPIA accountability: who did what to whose information, and when. */
  function auditLine(action, target) {
    return { id: uid('au'), at: now(), who: String(user ? ((user.preferredName || user.firstName) + ' ' + user.lastName) : 'System').slice(0, 200),
      action: String(action).slice(0, 4000), target: String(target || '').slice(0, 500) };   // the sizes the rules allow (firestore.rules, audit)
  }
  function audit(action, target) {
    if (previewRole) action = '(viewing as ' + previewRole + ') ' + action;
    var entry = auditLine(action, target);
    db.audit.unshift(entry);
    if (db.audit.length > 5000) db.audit.length = 5000;
    if (LIVE) Live.audit(entry);
    save();
  }
  function settings() { return db.settings; }
  /** The settings on their way to the database: box -> { was: what the database had, n: how many saves of it are not answered yet }. */
  var settingsSent = {};
  /** A settings change that was not kept. The person has been told already (the store's own words), so `told`: a screen says nothing more. */
  function settingsRefused(code, cause) { var e = new Error('not saved'); e.code = code; e.told = true; if (cause) e.cause = cause; return e; }
  /** Change some of the church's settings: this device's copy at once, as always. Returns a promise, kept when the database has taken the
   *  change (the demo: at once) and refused when it has not (view only, offline, or the database said no) – then the boxes are first put
   *  back as they were. Nobody has to wait for it, and nobody who ignores it hears of it: a refusal is marked as heard here. If the
   *  connection goes in the moment of saving it is answered only once it is back, so never hold a window open for it. */
  function setSettings(patch, auditText) {
    var answer = function (p) { p.catch(function () {}); return p; };
    if (blocked()) return answer(Promise.reject(settingsRefused('not-now')));
    if (Object.prototype.hasOwnProperty.call(patch || {}, 'brochures')) {
      tell('Brochure content must be saved through the Administrator-only brochure editor.');
      return answer(Promise.reject(settingsRefused('not-here')));
    }
    var boxes = LIVE ? Object.keys(patch || {}) : [], sent = {};
    boxes.forEach(function (k) {
      var s = settingsSent[k] || (settingsSent[k] = { was: copy(db.settings[k]), n: 0 });
      s.n++; sent[k] = copy(patch[k]);
    });
    Object.assign(db.settings, patch);
    var p = LIVE ? Live.write('settings/church', db.settings, true) : Promise.resolve();
    if (auditText) audit(auditText, 'settings');
    save(); changed();
    return answer(p.then(function () {
      boxes.forEach(function (k) { var s = settingsSent[k]; s.was = sent[k]; if (!--s.n) delete settingsSent[k]; });
    }, function (e) {
      // Back to what the database has – only a box that still holds what was refused: a newer change, or someone else's, stays
      boxes.forEach(function (k) {
        var s = settingsSent[k]; if (--s.n) return;
        delete settingsSent[k];
        if (!db.settings || canon(db.settings[k]) !== canon(sent[k])) return;
        if (s.was === undefined) delete db.settings[k]; else db.settings[k] = s.was;
      });
      changed();
      throw settingsRefused((e && e.code) || 'failed', e);
    }));
  }
  function isAdmin() {
    if (previewRole) return false;
    if (LIVE) return !!(Live.session() && Live.session().role === 'admin');
    return !!(user && user.appRole === 'admin');
  }
  function isPastor() {
    if (previewRole) return false;
    if (LIVE) return !!(Live.session() && Live.session().role === 'pastor');
    return !!(user && user.appRole === 'pastor');
  }
  /** The Senior Pastor (Rector), signed in as themselves (not "View as"). */
  function isRector() {
    if (previewRole || !isPastor()) return false;
    var id = LIVE ? (Live.session() || {}).personId : (user && user.id), st = db.settings || {};
    return !!id && !!st.seniorPastorId && st.seniorPastorId === id;
  }
  /** The church's brochure wording: Administrators change it; the Rector may read it (to print the brochures). */
  function brochures() { return isAdmin() || isRector() ? db.brochures || {} : null; }
  function setBrochures(value, auditText) {
    if (blocked()) return false;
    if (!isAdmin()) { tell('Only Administrators can change brochure content.'); return false; }
    db.brochures = copy(value) || {};
    if (LIVE) Live.write('brochures/church', db.brochures);
    if (auditText) audit(auditText, 'brochures/church');
    save(); changed();
    return true;
  }
  /** Save the library's librarians and review date, so the Senior Pastor can manage only these settings. */
  function setLibrarians(ids, auditText) {
    if (blocked()) return;
    db.settings.librarianIds = ids.slice();
    db.settings.librarianReviewedAt = new Date().toISOString();
    if (LIVE) Live.patch('settings/church', { librarianIds: ids.slice(), librarianReviewedAt: db.settings.librarianReviewedAt });
    if (auditText) audit(auditText, 'settings');
    save(); changed();
  }
  /** Settings → Attendees: what people on Basic access who aren't Church Partners may do (Administrators and the Rector). */
  function setAttendeeCan(list, auditText) {
    if (blocked()) return;
    db.settings.attendeeCan = list.slice();
    if (LIVE) Live.patch('settings/church', { attendeeCan: list.slice() });
    if (auditText) audit(auditText, 'settings');
    save(); changed();
  }
  /** The ministers (Pastors) everyone may write to: [{ id, name }]. Live, kept in Settings by Administrators (settings.ministers),
   *  as other people can't read who is a Pastor; in the demo, from the people. */
  function ministers() {
    if (LIVE) return ((db.settings || {}).ministers || []).slice();
    return pastorsNow();
  }
  function pastorsNow() {
    return all('people').filter(function (p) { return p.appRole === 'pastor' && p.active !== false && !p.binnedAt && !p.mergedInto; })
      .map(function (p) { return { id: p.id, name: ((p.preferredName || p.firstName || '') + ' ' + (p.lastName || '')).trim() }; })
      .sort(function (a, b) { return a.name < b.name ? -1 : a.name > b.name ? 1 : 0; });
  }
  /** Who hears when someone can't make a roster turn (js/messages.js, kind 'roster'): Administrators, Roster coordinators and
   *  the people chosen under Settings -> Church Services (settings.rosterExtra, e.g. the church secretary). Live, kept in
   *  Settings by Administrators (settings.rosterTeam), as other people can't read who has which access; in the demo, from the people. */
  function rosterTeamNow(st) {
    var out = all('people').filter(function (p) { return (p.appRole === 'admin' || p.appRole === 'rosters') && p.active !== false && !p.binnedAt && !p.mergedInto; }).map(function (p) { return p.id; });
    ((st || {}).rosterExtra || []).forEach(function (id) { var p = all('people').filter(function (x) { return x.id === id; })[0]; if (p && p.active !== false && !p.binnedAt && !p.mergedInto && out.indexOf(id) < 0) out.push(id); });
    return out.sort();
  }
  function rosterTeam() {
    if (LIVE) return ((db.settings || {}).rosterTeam || []).slice();
    return rosterTeamNow(db.settings);
  }
  /** Petty cash's second approvers (js/mod-petty.js tells them when a second approval is needed): { admins, council } person ids –
   *  the Administrators and the Council members (a Leadership group with "council" in its name). Live, kept in Settings by
   *  Administrators (settings.pettyApprovers), as a Keeper who isn't on the staff can't read who is an Administrator; in the demo,
   *  from the people. Ids only. Used by the notes each phone works out (js/notes.js): nothing about petty cash is written to Messages. */
  function pettyApproversNow() {
    var alive = function (p) { return p && p.active !== false && !p.binnedAt && !p.mergedInto && p.category !== 'Deceased'; };
    var admins = all('people').filter(function (p) { return p.appRole === 'admin' && alive(p); }).map(function (p) { return p.id; }).sort();
    var council = [];
    all('leaderBodies').forEach(function (b) { if (/council/i.test(b.name || '')) (b.memberIds || []).forEach(function (id) { if (council.indexOf(id) < 0) council.push(id); }); });
    return { admins: admins, council: council.sort() };
  }
  function pettyApprovers() {
    var x = LIVE ? (db.settings || {}).pettyApprovers || {} : pettyApproversNow();
    return { admins: (x.admins || []).slice(), council: (x.council || []).slice() };
  }
  /** Settings -> Church Services: the extra people who hear about roster replies (Administrators and Pastors with "settings"). */
  function setRosterExtra(ids, auditText) {
    if (blocked()) return;
    db.settings.rosterExtra = ids.slice();
    db.settings.rosterTeam = rosterTeamNow(db.settings);
    if (LIVE) Live.patch('settings/church', { rosterExtra: ids.slice(), rosterTeam: db.settings.rosterTeam.slice() });
    if (auditText) audit(auditText, 'settings');
    save(); changed();
  }
  function localUpsert(collection, record) {
    var records = all(collection), index = records.findIndex(function (x) { return x.id === record.id; });
    if (index >= 0) records[index] = record; else records.push(record);
    save(); changed();
  }
  /** Reserve one available copy for the signed-in borrower; live mode commits the loan and count together. */
  function requestLibraryLoan(bookId, loan) {
    if (blocked()) return Promise.reject(new Error('view only'));
    var book = get('books', bookId);
    if (!LIVE && (!book || book.removed || book.repairing || (+book.out || 0) >= Math.max(1, +book.copies || 1)))
      return Promise.reject(new Error('Every copy is on loan.'));
    var nextLoan = copy(loan), nextBook = copy(book), id = uid('ln');
    nextLoan.id = id; nextLoan.status = 'pending'; nextLoan.requestedAt = new Date().toISOString();
    if (LIVE) return Live.requestLibraryLoan(bookId, id, nextLoan).then(function (result) {
      localUpsert('loans', result.loan); localUpsert('books', result.book); return result.loan;
    });
    nextBook.out = (+book.out || 0) + 1;
    put('loans', nextLoan); put('books', nextBook);
    return Promise.resolve(nextLoan);
  }
  /** Librarians approve a pending request or reject it and return its reserved copy. */
  function verifyLibraryLoan(id, approved, today, verifiedBy) {
    if (blocked()) return Promise.reject(new Error('view only'));
    var loan = get('loans', id);
    if (!loan || (!LIVE && (loan.status !== 'pending' || loan.back))) return Promise.reject(new Error('This checkout is no longer waiting for verification.'));
    var nextLoan = copy(loan), book = get('books', loan.bookId), nextBook = book && copy(book);
    nextLoan.status = approved ? 'approved' : 'rejected';
    nextLoan.verifiedAt = new Date().toISOString(); nextLoan.verifiedBy = verifiedBy || '';
    if (!approved) { nextLoan.back = today; nextLoan.mobile = ''; if (nextBook) nextBook.out = Math.max(0, (+nextBook.out || 0) - 1); }
    if (LIVE) return Live.verifyLibraryLoan(id, approved, today, verifiedBy).then(function (result) {
      localUpsert('loans', result.loan); if (result.book) localUpsert('books', result.book); return result.loan;
    });
    put('loans', nextLoan); if (nextBook) put('books', nextBook);
    if (approved) borrowCount(loan.bookId);
    return Promise.resolve(nextLoan);
  }

  /* ================= the Library: saving books safely, and the catalogue on a few pages =================
   * docs/architecture/handover/library-reads-design.md (job 1). books/{id} stays the real record. Live:
   *  - a catalogue save (put / booksPatch) sends only the boxes that changed – never `out` or `lastClaimId` – with the item's page
   *    (libraryCatalogue/{p0001…}) in the same write while the pages are in use;
   *  - everything that changes how many copies are out (lending, returns, lost, a request, rejecting one, deleting an active loan)
   *    is one transaction that reads the book first, and moves libraryStats/out (the mirror) with it, pages on or off.
   * The demo keeps whole records, as before. Each function below resolves when the database has the change, or rejects with an
   * Error whose message the screens can show (code: 'none' – every copy is on loan; 'gone' – no longer in the library or deleted;
   * 'done' – already returned); offline or "View as": 'view only'. */
  var libPagesHooks = [];
  function libFail(msg, code) { var e = libErr(msg, code); e.told = true; return e; }
  /** Lend a copy: the loan (from Library.lend's loan, or any loan record), the book's number and the times borrowed, in one write.
   *  Refused (nothing written) when no copy is free. Resolves the loan as saved. */
  function libraryLend(bookId, loan, auditText) {
    if (blocked()) return Promise.reject(new Error('view only'));
    var next = copy(loan); next.id = next.id || uid('ln'); next.bookId = bookId; next.createdAt = next.createdAt || now(); next.updatedAt = now();
    var done = function (l) { if (auditText) audit(auditText, 'loans/' + l.id); return l; };
    if (LIVE) return Live.libraryLend(bookId, next.id, next).then(function (r) { localUpsert('loans', r.loan); if (r.book) localUpsert('books', r.book); return done(r.loan); });
    var b = get('books', bookId);
    if (!b || b.removed) return Promise.reject(libFail('This item is no longer in the library.', 'gone'));
    if (b.repairing || (+b.out || 0) >= Math.max(1, +b.copies || 1)) return Promise.reject(libFail('Every copy is on loan.', 'none'));
    var nb = copy(b); nb.out = (+b.out || 0) + 1;
    put('loans', next); put('books', nb); borrowCount(bookId);
    return Promise.resolve(done(next));
  }
  /** An item came back (note: the librarian's note; damaged: off the shelf until it is seen to): the loan, the book's number (and its
   *  damaged mark, on its page too) in one write. Resolves the loan as saved. */
  function libraryReturn(loanId, note, damaged, auditText) {
    if (blocked()) return Promise.reject(new Error('view only'));
    var done = function (l) { if (auditText) audit(auditText, 'loans/' + l.id); return l; };
    if (LIVE) return Live.libraryReturn(loanId, today(), note, !!damaged).then(function (r) { localUpsert('loans', r.loan); if (r.book) localUpsert('books', r.book); return done(r.loan); });
    var l = get('loans', loanId); if (!l) return Promise.reject(libFail('This loan has been deleted.', 'gone'));
    if (l.back) return Promise.reject(libFail('This item has already been returned.', 'done'));
    var r = Library.giveBack(l, get('books', l.bookId), today(), all('loans'), note);
    if (r.book && damaged) r.book = Library.damage(r.book, true);
    put('loans', r.loan); if (r.book) put('books', r.book);
    return Promise.resolve(done(r.loan));
  }
  /** A borrowed item won't come back: the loan closed as lost, the book with one copy fewer (or taken out, when it was the last), in
   *  one write. Resolves the loan as saved. */
  function libraryLost(loanId, auditText) {
    if (blocked()) return Promise.reject(new Error('view only'));
    var done = function (l) { if (auditText) audit(auditText, 'loans/' + l.id); return l; };
    if (LIVE) return Live.libraryLost(loanId, today()).then(function (r) { localUpsert('loans', r.loan); if (r.book) localUpsert('books', r.book); return done(r.loan); });
    var l = get('loans', loanId); if (!l) return Promise.reject(libFail('This loan has been deleted.', 'gone'));
    var r = Library.lose(l, get('books', l.bookId), today(), all('loans'));
    put('loans', r.loan); if (r.book) put('books', r.book);
    return Promise.resolve(done(r.loan));
  }
  /** Delete a loan record for good; one still out gives its copy back to the shelf, in the same write. */
  function libraryLoanPurge(loanId, auditText) {
    if (blocked()) return Promise.reject(new Error('view only'));
    var l = get('loans', loanId); if (!l) return Promise.resolve();
    var done = function () { db.loans = all('loans').filter(function (x) { return x.id !== loanId; }); if (auditText) audit(auditText, 'loans/' + loanId); save(); changed(); };
    if (LIVE) return Live.libraryLoanPurge(loanId).then(function (r) { if (r && r.book) localUpsert('books', r.book); done(); });
    var b = get('books', l.bookId);
    if (Library.isOut(l) && b) { var nb = copy(b); nb.out = Library.outCount(b, all('loans').filter(function (x) { return x.id !== loanId; })); put('books', nb); }
    done();
    return Promise.resolve();
  }
  /** Save many items at once (import, summaries, an author's name, covers, "Same book"): each like put('books', …) – only the boxes
   *  that changed, never `out` – but live in batches of up to 400 items with one write per page per batch. A new item has no id.
   *  Resolves how many were saved. */
  function booksPatch(items, auditText) {
    if (blocked('books')) return Promise.reject(new Error('view only'));
    var work = [];
    (items || []).forEach(function (obj) {
      if (!obj) return;
      if (!obj.id) obj.id = uid('bo');
      var arr = all('books'), i = arr.findIndex(function (x) { return x.id === obj.id; }), prev = i >= 0 ? copy(arr[i]) : null;
      var was = keepsHistory('books') ? lastSaved('books', obj.id, prev) : null;
      obj.updatedAt = now();
      if (i >= 0) arr[i] = obj; else { obj.createdAt = obj.createdAt || now(); arr.push(obj); }
      if (keepsHistory('books')) { versioned('books', was, obj); remember('books', obj); }
      work.push({ obj: copy(obj), prev: prev });
    });
    if (auditText) audit(auditText, 'books');
    save(); changed();
    return LIVE ? Live.booksWrite(work).then(function () { return work.length; }) : Promise.resolve(work.length);
  }
  /** Save several found covers ([{ id, data }]): each picture in its own record (they are large), then every item's cover stamp in one
   *  booksPatch. Resolves the ids saved. */
  function setCovers(list, auditText) {
    if (blocked()) return Promise.reject(new Error('view only'));
    var ok = (list || []).filter(function (x) { return x && x.data && get('books', x.id); });
    var pics = ok.map(function (x) {
      if (LIVE) return Live.coverSet(x.id, x.data);
      db.covers = (db.covers || []).filter(function (o) { return o.id !== x.id; }); db.covers.push({ id: x.id, data: x.data }); return Promise.resolve();
    });
    return Promise.all(pics).then(function () {
      return booksPatch(ok.map(function (x) { var b = copy(get('books', x.id)); b.cover = now() + ' ' + Math.random().toString(36).slice(2, 6); return b; }), auditText);
    }).then(function () { return ok.map(function (x) { return x.id; }); });
  }
  /** After moving loans between items ("Same book"): each item's number on loan, from the loans, on the book and its mirror. */
  function libraryOutSync(ids) {
    if (silentNo()) return Promise.resolve();
    if (!LIVE) return Promise.resolve();   // the demo's records already carry the right numbers
    var o = Library.outFromLoans(all('loans'));
    return Promise.all((ids || []).map(function (id) { return Live.outSet(id, o[id] || 0); }));
  }
  /** The catalogue's pages, for the screens: { on (the Library opens from the pages), mode ('pages' | 'books' | '' not opened yet),
   *  pages, items, off (switched off by an Administrator), checked, full (when the catalogue was last checked) }. */
  function libraryPagesState() {
    if (!LIVE) return { on: false, mode: 'books', pages: 0, items: all('books').length, off: false, checked: '', full: '' };
    return Live.pagesState();
  }
  /** The move (Administrators): the catalogue onto pages, checked by reading it back. Happens by itself the first time an
   *  Administrator opens the Library; this turns the pages on again after they were switched off. Resolves { ok, pages, items }. */
  function libraryPagesBuild() {
    if (blocked()) return Promise.reject(new Error('view only'));
    if (!isAdmin()) return Promise.reject(libFail('Only an Administrator can do this.', 'not-allowed'));
    return LIVE ? Live.pagesBuild(false) : Promise.resolve({ ok: false, demo: true });
  }
  /** "Use the old way of loading" (Administrators): every page switched off in one write; each phone reads `books` again at its next opening. */
  function libraryPagesOff() {
    if (blocked()) return Promise.reject(new Error('view only'));
    if (!isAdmin()) return Promise.reject(libFail('Only an Administrator can do this.', 'not-allowed'));
    return LIVE ? Live.pagesOff('Switched the Library’s catalogue pages off (the old way of loading)') : Promise.resolve({ ok: false, demo: true });
  }
  /** Librarians: put the pages right from the books (full: read every item; otherwise only those saved since the last check), and the
   *  numbers on loan from the loans. Runs by itself (quick) when a librarian opens the Library. Resolves { added, fixed, dropped, out }. */
  function libraryCatalogueCheck(full) {
    if (!librarianNow() || silentNo()) return Promise.resolve(null);
    return LIVE ? Live.catalogueCheck(!!full) : Promise.resolve({ added: 0, fixed: 0, dropped: 0, out: 0, demo: true });
  }
  /** Told of the pages' news: fn({ kind: 'moved' | 'failed' | 'off' | 'checked', pages, items, fixed }) – e.g. to tell the Administrator. */
  function onLibraryPages(fn) { libPagesHooks.push(fn); }
  function libPagesNews(x) { libPagesHooks.forEach(function (fn) { try { fn(x); } catch (e) { console.error(e); } }); }

  /* ================= the Library: reviews (stars with a comment), scores and times borrowed =================
   * docs/architecture/handover/library-ratings-design.md; the rules: js/library.js and firestore.rules (bookReviews, libraryStats).
   * Live, a review and its item's score are saved together (Live.reviewSave…), and a wrong score is put right by the phone that sees it
   * (Live.scoreFix); reviews are fetched when a page asks and kept for the visit; the scores arrive with the books. None of it waits offline, and "View as" saves nothing. Each returns a promise. */
  function libErr(msg, code) { var e = new Error(msg); e.code = code; return e; }
  function today() { return now().slice(0, 10); }
  /** Nothing may be saved now – without telling anyone (for what runs by itself as a page is shown). */
  function silentNo() { return !!previewRole || offline() || (LIVE && Live.quotaView()); }
  /** The scores: { ratings: { b: { bookId: { s, c } }, last, at }, borrows: { n: { bookId: n }, since } } – read them with
   *  Library.rating(stats.ratings, id), Library.rateScore(…) and Library.borrowed(stats.borrows, id). ratings.at changes with every rating. */
  function libraryStats() {
    var r = get('libraryStats', 'ratings'), b = get('libraryStats', 'borrows');
    return { ratings: r ? copy(r) : { b: {} }, borrows: b ? copy(b) : { n: {} } };
  }
  /** Is the signed-in person (or anyone sharing the sign-in) a librarian, as firestore.rules librarian() sees it? */
  function librarianNow() {
    if (previewRole) return !!previewLib;
    var st = (db && db.settings) || {};
    return isAdmin() || myIds().some(function (id) { return (st.librarianIds || []).indexOf(id) >= 0; });
  }
  /** May they edit people (Administrators; Pastors with the "people" tick)? They take a leaver's name off their reviews. */
  function editsPeople() {
    if (previewRole) return false;
    if (LIVE) return Live.mayPeople();
    return !!user && (user.appRole === 'admin' || (user.appRole === 'pastor' && typeof Access !== 'undefined' && Access.pastorTicks(db.settings, user.id).indexOf('people') >= 0));
  }
  /** May this person (the one using Church & Trellis, by default) post a review? An adult on the active list (Library.mayReview). */
  function reviewAllowed(pid) { var p = get('people', pid || (user && user.id)); return Library.mayReview(p, today()); }
  // Live: each item's reviews as last fetched, kept for the visit (bookId: those not hidden; bookId + '*': all, for librarians)
  var reviewCache = {};
  function cacheReview(r, gone) {
    if (!r) return;
    [r.bookId, r.bookId + '*'].forEach(function (k) {
      if (!reviewCache[k]) return;
      var list = reviewCache[k].filter(function (x) { return x.id !== r.id; });
      if (!gone && (k.slice(-1) === '*' || r.hidden !== true)) list.push(copy(r));
      reviewCache[k] = Library.newestFirst(list);
    });
  }
  /** The person has left, died or been deleted (an Administrator holds everyone's record). */
  function personGone(pid) { var p = get('people', pid); return !p || p.active === false; }
  /** An item's reviews, newest first: those not hidden – and, for librarians, the hidden ones too (hidden: true). Live: no question
   *  is asked when nobody has rated it (except by librarians); asked once a visit (fresh: ask again). */
  function reviewsFor(bookId, fresh) {
    var lib = librarianNow(), key = bookId + (lib ? '*' : '');
    if (!LIVE) return Promise.resolve(Library.newestFirst(all('bookReviews').filter(function (r) { return r.bookId === bookId && (lib || r.hidden !== true); })).map(copy));
    if (!lib && !Library.rating(libraryStats().ratings, bookId).count) return Promise.resolve([]);
    if (reviewCache[key] && !fresh) return Promise.resolve(copy(reviewCache[key]));
    if (offline()) return Promise.resolve([]);
    return Live.reviewsFor(bookId, lib).then(function (list) {
      reviewCache[key] = Library.newestFirst(list);
      // The safety net: an Administrator opening an item takes the name off reviews by people who have left (it costs nothing more)
      if (isAdmin() && !offline()) list.filter(function (r) { return r.name && personGone(r.personId); }).forEach(function (r) {
        Live.reviewUnname(r.id).then(function () { r.name = ''; r.former = true; cacheReview(r); changed(); }, function () {});
      });
      return copy(reviewCache[key]);
    }, function (e) { console.warn('reviews', e && e.code); return []; });
  }
  /** One's own review of an item (pid: whose, when several people share the sign-in), hidden or not; null when there is none. */
  function myReview(bookId, pid) {
    pid = pid || (user && user.id);
    var rid = Library.reviewId(pid, bookId);
    if (!LIVE) return Promise.resolve(copy(get('bookReviews', rid)));
    if (offline()) return Promise.resolve(null);
    return Live.reviewGet(rid).catch(function () { return null; });
  }
  // The demo: a review and its item's score change together, as the live app saves them
  function demoReview(rid, bookId, before, after) {
    db.bookReviews = all('bookReviews').filter(function (r) { return r.id !== rid; });
    if (after) db.bookReviews.push(after);
    var mv = Library.rateMove(before, after);
    if (mv.s || mv.c) {
      var st = get('libraryStats', 'ratings');
      if (!st) { st = { id: 'ratings', b: {} }; all('libraryStats').push(st); }
      st.b = st.b || {}; var x = st.b[bookId] = st.b[bookId] || { s: 0, c: 0 };
      x.s += mv.s; x.c += mv.c; st.last = rid; st.at = now();
    }
    save(); changed();
  }
  function libAudit(what, bookId) { var b = get('books', bookId); audit(what + ' “' + (b ? b.title : bookId) + '”', 'books/' + bookId); }   // by title, never a name
  /** Post or change one's own review: input { stars 1–5, text 2–1,000 characters }; pid: whose (the person using it, by default).
   *  The name is taken from their own record. Refused (error.code): 'not-yours', 'gone' (not in the library), 'not-allowed'
   *  (a child, someone under 18 or not on the active list), 'words' (stars or comment missing); offline or "View as": 'view only'. */
  function reviewSave(bookId, input, pid) {
    pid = pid || (user && user.id); input = input || {};
    if (blocked()) return Promise.reject(new Error('view only'));
    var b = get('books', bookId), p = get('people', pid);
    if (!pid || myIds().indexOf(pid) < 0) return Promise.reject(libErr('You can only post your own review.', 'not-yours'));
    if (!b || b.removed) return Promise.reject(libErr('This item is no longer in the library.', 'gone'));
    if (!Library.mayReview(p, today())) return Promise.reject(libErr('Only adults on the church’s list can post a review.', 'not-allowed'));
    if (!Library.reviewOk(input)) return Promise.reject(libErr('Choose the stars and write a comment.', 'words'));
    if (LIVE) return Live.reviewSave(pid, bookId, input).then(function (r) { cacheReview(r); return copy(r); });
    var rid = Library.reviewId(pid, bookId), before = copy(get('bookReviews', rid)) || null;
    var r = Library.review({ bookId: bookId, personId: pid, name: Library.reviewName(p), stars: input.stars, text: input.text });
    var next = before ? Object.assign(copy(before), { stars: r.stars, text: r.text, name: r.name, notice: r.notice, at: now() }) : Object.assign(r, { id: rid, at: now(), hidden: false });
    delete next.former;
    demoReview(rid, bookId, before, next);
    return Promise.resolve(copy(next));
  }
  var HIDDEN_MSG = 'A librarian has hidden this review. You can change it, or ask a librarian to remove it. It is deleted after 90 days.';
  /** Delete a review (the writer, or a librarian – logged by title when it isn't their own), with its score. The writer can't delete
   *  their own review while it is hidden (error.code 'hidden'), unless they are a librarian themselves. */
  function reviewDelete(rid) {
    if (blocked()) return Promise.reject(new Error('view only'));
    var own = myIds().indexOf(String(rid).split('~')[0]) >= 0;
    if (!own && !librarianNow()) return Promise.reject(libErr('Only the writer or a librarian can delete a review.', 'not-allowed'));
    var keepHidden = own && !librarianNow();   // the writer can't delete their own review while a librarian has hidden it (firestore.rules)
    if (LIVE) return Live.reviewDelete(rid, keepHidden).then(function (was) { if (was) { cacheReview(was, true); if (!own) libAudit('Deleted a review of', was.bookId); changed(); } });
    var before = get('bookReviews', rid); if (!before) return Promise.resolve();
    if (keepHidden && before.hidden === true) return Promise.reject(libErr(HIDDEN_MSG, 'hidden'));
    before = copy(before); demoReview(rid, before.bookId, before, null);
    if (!own) libAudit('Deleted a review of', before.bookId);
    return Promise.resolve();
  }
  /** A librarian hides a review (why: a short note for the other librarians, up to 200 characters) or shows it again (hidden false).
   *  Its stars stop counting while it is hidden. Logged by title. Resolves the review as it now is. */
  function reviewHide(rid, hidden, why) {
    if (blocked()) return Promise.reject(new Error('view only'));
    if (!librarianNow() || !user) return Promise.reject(libErr('Only librarians can hide a review.', 'not-allowed'));
    why = String(why || '').trim().slice(0, 200);
    var done = function (r) { libAudit(hidden ? 'Hid a review of' : 'Showed again a review of', r.bookId); return copy(r); };
    if (LIVE) return Live.reviewHide(rid, !!hidden, why, user.id).then(function (r) { cacheReview(r); changed(); return done(r); });
    var before = get('bookReviews', rid); if (!before) return Promise.reject(libErr('This review has been deleted.', 'gone'));
    before = copy(before); var next = copy(before);
    if (hidden) { next.hidden = true; next.hiddenBy = user.id; next.hiddenAt = now(); if (why) next.hiddenWhy = why; else delete next.hiddenWhy; }
    else { next.hidden = false; delete next.hiddenBy; delete next.hiddenAt; delete next.hiddenWhy; }
    demoReview(rid, before.bookId, before, next);
    return Promise.resolve(done(next));
  }
  /** The librarians' Reviews tab: the newest 20 (more: the next 20) → { reviews, more }. */
  var demoShown = 0;
  function reviewsLatest(more) {
    if (!librarianNow()) return Promise.resolve({ reviews: [], more: false });
    if (LIVE) return offline() ? Promise.resolve({ reviews: [], more: false }) : Live.reviewsLatest(!!more);
    var list = Library.newestFirst(all('bookReviews')), from = more ? demoShown : 0;
    demoShown = from + 20;
    return Promise.resolve({ reviews: list.slice(from, from + 20).map(copy), more: list.length > from + 20 });
  }
  /** The librarians' Hidden list. Reviews hidden for more than 90 days (Library.HIDE_DAYS) are deleted as it is opened. */
  function reviewsHidden() {
    if (!librarianNow()) return Promise.resolve([]);
    var got = LIVE ? (offline() ? Promise.resolve([]) : Live.reviewsHidden()) : Promise.resolve(all('bookReviews').filter(function (r) { return r.hidden === true; }).map(copy));
    return got.then(function (list) {
      var old = silentNo() ? [] : Library.hiddenOld(list, today()), ids = old.map(function (r) { return r.id; });
      old.forEach(function (r) { if (LIVE) Live.reviewDrop(r.id).then(function () { cacheReview(r, true); }, function () {}); else demoReview(r.id, r.bookId, r, null); });
      return Library.newestFirst(list.filter(function (r) { return ids.indexOf(r.id) < 0; }));
    });
  }
  /** Someone has been marked as left, recorded as having died, or deleted from the Bin: their name comes off their reviews, which
   *  stay as "A former member" (the owner's decision). Call it after their own record is saved: the rules wait for it. Quiet;
   *  only those who may edit people can do it (otherwise an Administrator's next look at the item does). Resolves how many. */
  function reviewsUnname(pid) {
    if (!pid || silentNo()) return Promise.resolve(0);
    if (!LIVE) {
      var n = 0; all('bookReviews').forEach(function (r) { if (r.personId === pid && r.name) { r.name = ''; r.former = true; n++; } });
      if (n) { save(); changed(); }
      return Promise.resolve(n);
    }
    if (!editsPeople()) return Promise.resolve(0);
    return Live.whenSaved(15000).then(function () { return Live.reviewsWhere('personId', pid); }).then(function (list) {
      return Promise.all(list.filter(function (r) { return r.name; }).map(function (r) { return Live.reviewUnname(r.id).then(function () { r.name = ''; r.former = true; cacheReview(r); return 1; }, function () { return 0; }); }));
    }).then(function (done) { return done.reduce(function (a, b) { return a + b; }, 0); }, function () { return 0; });
  }
  /** Someone asked for their information to be deleted (Privacy): their reviews go, with their scores. After their record is saved. */
  function reviewsForget(pid) {
    if (!pid || silentNo()) return Promise.resolve(0);
    var mine = all('bookReviews').filter(function (r) { return r.personId === pid; });
    if (!LIVE) { mine.forEach(function (r) { demoReview(r.id, r.bookId, copy(r), null); }); return Promise.resolve(mine.length); }
    if (!editsPeople()) return Promise.resolve(0);
    return Live.whenSaved(15000).then(function () { return Live.reviewsWhere('personId', pid); }).then(function (list) {
      var n = 0;
      return list.reduce(function (p, r) { return p.then(function () { return Live.reviewDelete(r.id).then(function () { n++; cacheReview(r, true); }, function () {}); }); }, Promise.resolve()).then(function () { return n; });
    }, function () { return 0; });
  }
  /** A librarian has deleted an item for good (purged): its reviews go too, without touching the score. After the item is deleted. */
  function reviewsDropBook(bookId) {
    if (!bookId || silentNo() || !librarianNow()) return Promise.resolve(0);
    if (!LIVE) { var gone = all('bookReviews').filter(function (r) { return r.bookId === bookId; }); db.bookReviews = all('bookReviews').filter(function (r) { return r.bookId !== bookId; }); if (gone.length) { save(); changed(); } return Promise.resolve(gone.length); }
    return Live.whenSaved(15000).then(function () { return Live.reviewsWhere('bookId', bookId); }).then(function (list) {
      return Promise.all(list.map(function (r) { return Live.reviewDrop(r.id).then(function () { cacheReview(r, true); return 1; }, function () { return 0; }); }));
    }).then(function (d) { return d.length; }, function () { return 0; });
  }
  /** Everything one person has written (for "Download everything held about this person"). */
  function reviewsBy(pid) {
    if (!LIVE) return Promise.resolve(all('bookReviews').filter(function (r) { return r.personId === pid; }).map(copy));
    return offline() ? Promise.resolve([]) : Live.reviewsWhere('personId', pid).catch(function () { return []; });
  }
  /* ---------- the song library (songs/{p0001…}: about 40 songs to a page; js/songs.js says what a song may hold and which page it goes on) ----------
   * Asked for only when songsOpen() is called (the Songs tab, choosing a song, the music stand), never at an opening of the app. Everyone signed in
   * may read them (firestore.rules songs): which screens show them is the screens' own matter. Who keeps them: Hub.can('order.songs').
   * Each refused promise is an Error with .code: 'not-now' (viewing as another role, offline, or the day's allowance used up: the person has been told
   * why), 'not-yours', 'no-title', 'failed' (the database could not be reached or said no: nothing was saved). */
  function songErr(code, msg) { return Object.assign(new Error(msg), { code: code }); }
  function songPages() { return LIVE ? Live.songPages() : all('songs'); }
  var songList = null, songFrom = null;
  /** Every song this device has, by title, each with its id (js/songs.js fromPages). Shared: copy one before changing it. [] until songsOpen has an answer. */
  function songs() {
    var p = songPages(); if (songFrom !== p || !songList) { songFrom = p; songList = Songs.fromPages(p || []); }
    return songList.slice();
  }
  /** Ask for the songs: call it each time a page that needs them opens. All pages the first time on a device and every 14 days; otherwise only the
   *  pages changed since this device last looked, and nothing within 5 minutes. The page is drawn again when something new has come.
   *  → Promise of true (the database has answered), or false (only what this device holds: offline, the day's allowance used up, or refused). Never rejects. */
  function songsOpen() { return LIVE ? Live.songsLook() : Promise.resolve(true); }
  /** Is there anything to show yet (also from this device's copy)? */
  function songsReady() { return !!songPages(); }
  function songNo() {
    if (blocked()) return songErr('not-now', 'This can’t be saved now.');
    return typeof Hub !== 'undefined' && Hub.can('order.songs') ? null : songErr('not-yours', 'You can’t change the songs.');
  }
  /** A change to one song laid on the song as the database holds it: only the boxes (and singers) that differ between `before` and `next`, so
   *  what someone else changed in it meanwhile stays. */
  function songOnto(had, before, next) {
    if (!had || !before) return next;
    var lay = function (h, b, n) {
      var o = copy(h || {}); b = b || {}; n = n || {};
      Object.keys(Object.assign({}, b, n)).forEach(function (k) { if (k === 'keys' || same(b[k], n[k])) return; if (n[k] === undefined) delete o[k]; else o[k] = copy(n[k]); });
      return o;
    };
    var out = lay(had, before, next), keys = lay(had.keys, before.keys, next.keys);
    if (Object.keys(keys).length) out.keys = keys; else delete out.keys;
    return out;
  }
  function songAt(pages, id) { return Songs.fromPages(pages || []).filter(function (s) { return s.id === id; })[0] || null; }
  /** The demo's one song, set on its page (null: taken out). */
  function demoSong(id, song) {
    var pid = Songs.pageFor(all('songs'), id), p = all('songs').filter(function (x) { return x.id === pid; })[0] || { id: pid, v: 1, s: {} };
    p = copy(p); if (song) p.s[id] = song; else delete p.s[id];
    db.songs = all('songs').filter(function (x) { return x.id !== pid; }).concat([p]);
  }
  /**
   * Save one song: a new one (no id), or a change to one. Only that song's entry on its page is written, and of it only the boxes that changed. was: the
   * song as the page had it when the person began (left out: as this device has it now). → Promise of its id. Many at once are saved one after another.
   * Never with a chart whose capo question is still open (js/songs.js ask).
   */
  function songSave(song, was) {
    var no = songNo(), next = Songs.clean(song), id = (song && song.id) || uid('so'); if (no) return Promise.reject(no);
    if (!next.t) return Promise.reject(songErr('no-title', 'Give the song a title.'));
    var before = song.id ? was || songAt(songPages(), id) : null, said = before ? 'Changed the song ' + next.t : 'Added the song ' + next.t;
    if (before) before = Songs.clean(before);
    var done = function () { audit(said, 'songs/' + id); save(); changed(); return id; };
    if (LIVE) return Live.songPut(id, function (had) { return songOnto(had, before, next); }).then(done);
    demoSong(id, songOnto(copy((all('songs').filter(function (p) { return p.s && p.s[id]; })[0] || { s: {} }).s[id]), before, next));
    return Promise.resolve(done());
  }
  /** Take one song out of the library. Services that name it keep its title. → Promise of true (false: it was gone already). */
  function songRemove(id) {
    var no = songNo(), song = no ? null : songAt(songPages(), id); if (no) return Promise.reject(no);
    var done = function (was) { if (was) audit('Took the song ' + ((song || {}).t || id) + ' out of the library', 'songs/' + id); save(); changed(); return was; };
    if (LIVE) return Live.songPut(id, null).then(done);
    if (song) demoSong(id, null);
    return Promise.resolve(done(!!song));
  }
  /** A deleted person (js/mod-privacy.js): the key they sing in goes off every song. → Promise of how many songs named them; rejects when that could not
   *  be done. Reads: one for each page changed since this device last looked, at least one (all pages on a device that has never opened the songs). */
  function songKeysWithout(personId) {
    var no = songNo(); if (no) return Promise.reject(no);
    var end = function (n) { if (n) { save(); changed(); } return n; };
    if (LIVE) return Live.songKeysWithout(personId).then(end);
    var n = 0;
    db.songs = all('songs').map(function (p) { p = copy(p); Object.keys(p.s || {}).forEach(function (id) { var k = p.s[id].keys; if (k && k[personId]) { n++; delete k[personId]; if (!Object.keys(k).length) delete p.s[id].keys; } }); return p; });
    return Promise.resolve(end(n));
  }
  function demoBorrows() { var st = get('libraryStats', 'borrows'); if (!st) { st = { id: 'borrows', n: {} }; all('libraryStats').push(st); } st.n = st.n || {}; return st; }
  /** One more time borrowed: a librarian lent an item (an approved request is counted by verifyLibraryLoan). Never for a request. */
  function borrowCount(bookId) {
    if (!bookId || silentNo()) return;
    if (LIVE) { Live.borrowCount(bookId); return; }
    var st = demoBorrows(); st.n[bookId] = (st.n[bookId] || 0) + 1; st.updatedAt = now(); save();
  }
  /** Set times borrowed ({ bookId: n }) – e.g. two records of one book combined (Library.merge's counts). Librarians only. */
  function borrowsFix(n, since) {
    if (!n || !Object.keys(n).length || silentNo() || !librarianNow()) return;
    var st = demoBorrows(); Object.assign(st.n, n); if (since) st.since = since;   // this device's copy at once, so it isn't saved twice
    if (LIVE) Live.borrowsFix(n, since); else save();
  }
  /** On a librarian's Library page (books, loans and scores here): no item counts fewer times borrowed than the loans still on record
   *  for it (Library.borrowFix). On the first day this fills the counts from the past year's loans; later it repairs a count missed by
   *  an older copy of the app. Saves only when something is wrong. → the counts it raised. */
  function borrowsCheck(loans) {
    if (!librarianNow() || silentNo() || (LIVE && !Live.needed('books'))) return {};
    loans = loans || all('loans');
    var st = libraryStats().borrows, fix = Library.borrowFix(st.n || {}, loans);
    if (!Object.keys(fix).length) return {};
    borrowsFix(fix, st.since ? '' : Library.borrowSince(loans));
    return fix;
  }
  function leave() { return db.leave; }
  /** Save leave. Tells onLeaveChange listeners which requests changed (e.g. to update Elvanto), unless opts.quiet (imports).
   *  With no signal only a person's own request goes on, and waits (Offline.mayWait). Anything else that changed – an approval, someone else's
   *  request, an adjustment, the settings – refuses the whole save, and the screens' copy is put back as it was. A refused request is thrown as
   *  an error in the usual words: Leave's buttons show it, instead of saying "Approved" and offering an email about it. */
  function saveLeave(auditText, opts) {
    var changes = [], off = LIVE && offline();
    ((db.leave && db.leave.requests) || []).forEach(function (r) {
      if (r.synthetic) return;
      var j = JSON.stringify(r), before = leaveSnap[r.id];
      if (j !== before) changes.push({ prev: before ? JSON.parse(before) : null, now: copy(r), j: j });
    });
    if (previewRole || !off || Live.quotaView()) { if (blocked()) return; }
    else if (!changes.length || Live.leaveSetMoved() || changes.some(function (x) { return !Live.waits('leaveRequests', x.now, false, x.prev); })) {
      noSignal(); Live.leaveBack();
      if (!changes.length) return;
      var say = Live.sharedComputer() ? OFFLINE_MSG : OFFLINE_ONE; throw new Error(typeof I18n !== 'undefined' ? I18n.t(say) : say);
    }
    changes.forEach(function (x) { leaveSnap[x.now.id] = x.j; delete x.j; });
    if (LIVE) Live.saveLeave();
    if (auditText) audit(auditText, 'leave');
    if (changes.length && !(opts && opts.quiet)) leaveHooks.forEach(function (fn) { try { fn(changes); } catch (e) { console.error(e); } });
    save(); changed();
  }
  function setUser(u) { user = u; }
  function onChange(fn) { listeners.push(fn); }
  function changed() { rev++; listeners.forEach(function (fn) { try { fn(); } catch (e) { console.error(e); } }); }
  /** A number that goes up whenever anything changes (here or, live, from someone else), so screens can keep work they
   *  worked out (couples, consents by person, duplicates) until it does – see memo() in js/people/core.js. */
  var rev = 0;
  function version() { return rev + ':' + list('people').length + ':' + list('consents').length + ':' + list('families').length; }
  function exportAll() {
    var out = copy(db);
    out.archive = (out.archive || []).filter(archiveSees);
    out.groups = copy(list('groups')); out.apart = copy(apartAsks());   // Keep apart groups and private requests: the church office only
    return out;
  }
  /** Role given to people added from now on: in the demo everyone can sign in; live, an Administrator gives access. */
  function defaultRole() { return LIVE ? 'none' : 'member'; }

  /* ---------- email to a group (sending step 3; POPIA "Group email") ----------
   * Who gets an email is only ever js/mailout.js's answer (MailOut), worked out here from this app's own lists, never from what a screen passes.
   * Records: mailOut/{id} (a send), its lists of 25 (to/{n}) and its attachment in parts (file/{n}); mailOut/day (how many went each day: the
   * robot's, only read here); mailRoll/all (who may be emailed). The robot (robot/mail-out.js) sends what is 'waiting', and leaves 'asked' alone:
   * that is a send this app is still putting together. A list the robot has sent is gone, so a list is only ever changed where it still is
   * (a transaction), never saved so that it could come back. `cur` is the robot's: '' in a new send, and never written here again.
   * Two kinds of sender: 'office' – an Administrator or a Pastor – and 'rosters' – a Roster coordinator who is neither. Never in "View as", and
   * nothing here ever waits offline. Not in version history, and no "gone" notes. The demo keeps the same records in this browser; nothing is sent. */
  var MAIL_KEYS = 400, MAIL_WAIT = 5000, MAIL_PARTS = 40;   // keys given for the list at one opening; how long a change settles; the robot's PARTS_MAX
  var MAIL_KEEP = 90, MAIL_AWAY_KEEP = 30;   // days: a send; the lists of one the robot set aside because Gmail turned it away (POPIA "Group email" says both)
  var mailHad, mailHadAt = 0, mailKeysGiven = 0, mailDealt = {}, mailSaid = {}, mailShut = {}, mailBusy = {}, mailOff = [], mailOffRun = null, mailOffTries = 0, mailRun = null, mailTimer = null, mailTimer2 = null, mailQuick = false;
  // mailHad: mailRoll/all as this app last read or saved it (undefined: not read in this visit; null: there is none)
  function mailForget() {   // another sign-in, person or role: nothing of the last one stays
    clearTimeout(mailTimer); clearTimeout(mailTimer2); mailTimer = mailTimer2 = null; mailQuick = false;
    mailHad = undefined; mailHadAt = 0; mailKeysGiven = 0; mailDealt = {}; mailSaid = {}; mailShut = {}; mailOff = []; mailOffTries = 0; mailRun = null;
  }
  function mailRole() {
    if (previewRole || !user) return '';
    if (isAdmin() || isPastor()) return 'office';
    return (LIVE ? (Live.session() || {}).role : user.appRole) === 'rosters' ? 'rosters' : '';
  }
  function mailErr(code, msg) { var e = new Error(msg); e.code = code; return e; }
  /** Why this can't be done now, as a refused promise; null when it can. sure: only with this app's own lists as the database has them. */
  function mailNot(role, sure) {
    if (blocked()) return Promise.reject(mailErr('not-now', 'This can’t be done now.'));
    if (role ? mailRole() !== role : !mailRole()) return Promise.reject(mailErr('not-yours', 'You can’t send this email.'));
    if (sure && LIVE && !(role === 'office' ? Live.mailSure() : Live.rosterSure())) return Promise.reject(mailErr('loading', 'Church & Trellis is still loading. Please try again in a moment.'));
    return null;
  }
  /** Is this still the same person, in the same role, as when it began? (Between two answers from the database they may have signed out.) */
  function mailStill(me, role) { if (!user || user.id !== me || mailRole() !== role) throw mailErr('not-now', 'This can’t be done now.'); }
  function mailSends() {
    var r = mailRole(); if (!r) return [];
    return r === 'office' ? all('mailOut') : all('mailOut').filter(function (x) { return myIds().indexOf(x.by) >= 0; });
  }
  /**
   * What MailOut works from (its d), from this app's own lists. For an Administrator or a Pastor also what the consent register says:
   * agreed(person, purpose), key(person, purpose), line(person, purpose). Their current answer is the latest line that isn't withdrawn, as
   * everywhere (js/people/core.js) – but never one no newer than a line they stopped by the link in an email: someone whose two records were
   * merged can have two, and the link withdraws the one it names.
   */
  function mailData() {
    var d = { people: list('people'), skills: all('skills'), positions: all('positions'), teams: all('teams'), groups: all('groups').filter(function (g) { return g.kind === 'lineup'; }),
      careGroups: list('careGroups'), lifeGroups: list('lifeGroups'), leaderBodies: all('leaderBodies'), msgGroups: all('msgGroups'), customGroups: all('customGroups'), guardians: all('guardians'),
      rosterIds: all('people').filter(mailCoordinator).map(function (p) { return p.id; }), today: serveDay() };
    if (mailRole() !== 'office') return d;
    var cur = {}, stop = {}, newer = function (a, b) { return (a.date || '') !== (b.date || '') ? (a.date || '') > (b.date || '') : (a.createdAt || '') > (b.createdAt || ''); };
    all('consents').forEach(function (c) {
      if (MailOut.PURPOSES.indexOf(c.purpose) < 0) return;
      var at = c.personId + '|' + c.purpose, was = cur[at];
      if (c.withdrawnAt || mailShut[c.id]) { if ((c.stopKey || mailShut[c.id]) && (!stop[at] || newer(c, stop[at]))) stop[at] = c; }
      else if (!was || !(c.date < was.date)) cur[at] = c;
    });
    d.line = function (id, purpose) { var at = id + '|' + purpose, c = cur[at]; return c && c.given === true && !(stop[at] && !newer(c, stop[at])) ? c : null; };
    d.agreed = function (id, purpose) { return !!d.line(id, purpose); };
    d.key = function (id, purpose) { var c = d.line(id, purpose); return c && c.k ? c.id + '.' + c.k : ''; };
    return d;
  }
  function mailCoordinator(p) { return p.appRole === 'rosters' && p.active !== false; }
  function mailPurpose(kind) { return MailOut.PURPOSES[kind === 'weekly' ? 1 : 0]; }
  function mailUniq(ids) { return (ids || []).filter(function (x, i, a) { return !!x && a.indexOf(x) === i; }); }
  function mailCount(to) { return to.reduce(function (n, x) { return n + 1 + (x.also || []).length; }, 0); }
  /** The people in a group, by the office: those ticked or found (group.ids, or ids), or whoever is in it now. */
  function mailIn(group, d, ids) { var l = ids || (group && (group.kind === 'ids' || group.kind === 'saved') ? group.ids || [] : null); return l ? mailUniq(l) : MailOut.members(group, d); }
  /**
   * For the screens: who would get an email to this group – { of (how many are in it), to, out, shared (as MailOut.audience), rollAt }.
   * An Administrator or a Pastor: opts { purpose or kind: 'weekly', parents }; group may also be { kind: 'ids', ids } (people ticked or found) or
   * { kind: 'saved', id, ids } (a saved search, already run). A Roster coordinator: only people who serve, by the office's list as last read
   * (Store.need('mailOut')); rollAt is when that list was last saved, '' when there is none. Reads nothing.
   */
  function mailWho(group, opts) {
    var r = mailRole(), o = opts || {}, none = { of: 0, to: [], out: { consent: [], address: [], gone: [], minor: [], bounced: [] }, shared: {}, rollAt: '' };
    if (!r) return none;
    var d = mailData(), ids;
    if (r === 'office') {
      ids = mailIn(group, d);
      return Object.assign(none, { of: ids.length }, MailOut.audience(ids, d, { purpose: o.purpose || mailPurpose(o.kind), parents: o.parents === true, who: { manager: true } }));
    }
    var rl = LIVE ? mailHad : held('mailRoll', 'all');
    if (!MailOut.mayChoose({ rosters: true }, group)) return Object.assign(none, { rollAt: (rl && rl.at) || '' });
    ids = MailOut.members(group, d);
    return Object.assign(none, { of: ids.length }, MailOut.byRoll(ids, d, rl), { rollAt: (rl && rl.at) || '' });
  }
  /** How many went on each day (mailOut/day), for MailOut.leftToday: Administrators and Pastors, once Store.need('mailOut') has answered. Null: nothing yet. */
  function mailDay() { return mailRole() === 'office' ? copy(db.mailDay || null) : null; }
  /** The attachment as it goes on the send: null when there is none; false when it can't be used. Its size is added up from the parts that were
   *  given (base64, cut as Archive.split cuts), never taken from the screen. */
  function mailFile(meta, parts) {
    parts = parts || []; if (!meta && !parts.length) return null;
    if (!meta || !parts.length || parts.length > MAIL_PARTS || !parts.every(function (p) { return typeof p === 'string' && p.length > 0 && p.length <= 1000000; })) return false;
    var letters = parts.reduce(function (n, p) { return n + p.length; }, 0), pad = (/=*$/.exec(parts[parts.length - 1]) || [''])[0].length, size = Math.floor((letters - pad) * 3 / 4);
    return size > 0 && size <= MailOut.FILE_MAX ? { name: String(meta.name || 'file').slice(0, 200), type: String(meta.type || '').slice(0, 100), size: size, parts: parts.length } : false;
  }
  var MAIL_WHY = { group: 'You can only email people who serve.', gone: 'This group is no longer there.', who: 'You can’t send this email.', text: 'Write a subject and a message. One of them may be too long.', file: 'This file can’t be sent. It may be bigger than 3 MB.' };
  function mailRefuse(why) { return Promise.reject(mailErr(why, MAIL_WHY[why])); }
  function mailNobody() { return mailErr('nobody', 'Nobody in this group can get an email now.'); }
  /** A new send as it is saved, still 'asked'. */
  function mailRecord(s, group, to, of, file, own) {
    var rec = { kind: s.kind === 'weekly' && !own ? 'weekly' : 'group', subject: String(s.subject).trim(), text: String(s.text || ''), lang: String(s.lang || (typeof I18n !== 'undefined' && I18n.get ? I18n.get() : '') || 'en'),
      group: { kind: group.kind, id: group.id || '', name: group.name || '' }, by: user.id, byName: personName(user.id), n: mailCount(to), of: of, file: file, status: 'asked', why: '', sent: 0, fail: [], days: {}, cur: '',
      createdAt: new Date().toISOString() };
    if (own) rec.rc = true;
    return rec;
  }
  /** Every one of these answered, then the first refusal, if any (so that nothing is still on its way when what was written is taken back). */
  function mailAll(jobs) {
    var bad = null;
    return Promise.all(jobs.map(function (p) { return p.catch(function (e) { bad = bad || e; }); })).then(function () { if (bad) throw bad; });
  }
  /** The send ('asked'), its file, its lists, and only then 'waiting', if it still is 'asked': the robot never sees half of one. Resolves its id.
   *  Something refused: the send is stopped, and (the office) what was written under it deleted. */
  function mailWrite(rec, to, parts) {
    var m = mailDb(), id = uid('ml'), office = !rec.rc, at = 'mailOut/' + id, step = 'send';
    mailBusy[id] = 1;
    return m.set(at, rec).then(function () { step = 'file'; return mailAll((parts || []).map(function (p, i) { return m.set(at + '/file/' + i, { data: p }); })); })
      .then(function () { step = 'lists'; return mailAll(MailOut.lists(to).map(function (l, i) { return m.set(at + '/to/' + i, MailOut.listDoc(l)); })); })
      .then(function () { step = 'go'; return m.status(id, ['asked'], 'waiting'); })
      .then(function (r) { if (!r.ok) throw mailErr('stopped', 'This email was stopped.'); delete mailBusy[id]; return id; })
      .catch(function (e) {
        console.warn('Email to a group: ' + step, e && (e.code || e.message));
        if (step === 'send') { delete mailBusy[id]; throw mailErr('failed', 'This email wasn’t sent. Please try again.'); }
        // Taken back only when it surely is not on its way: this stopped it, or it is gone or stopped already. Found waiting, sending or done (the answer to
        // the last step was lost, and the robot may have begun): nothing is touched, or some would never get it and others twice
        return m.status(id, ['asked'], 'stopped').then(function (r) {
          var off = r.ok || !r.was || r.was === 'stopped';
          return off && office ? m.clear(id, (parts || []).length).then(function () { return m.update(at, { tidied: true }); }).catch(function () {}).then(function () { return true; }) : off;
        }, function () { return false; }).then(function (back) {
            delete mailBusy[id];
            if (back && e && e.code === 'stopped') throw e;
            if (step === 'lists' && !office && e && e.code === 'permission-denied') throw mailErr('changed', 'The list of who may be emailed has just changed. Please send it again.');
            if (step === 'go' && !back) throw mailErr('unsure', 'We can’t tell if this email is on its way. Look under Sent before you send it again.');
            throw mailErr('failed', 'This email wasn’t sent. Please try again.');
          });
      });
  }
  /** A stop key: 16 random bytes from the device's own crypto, as 22 url-safe letters. */
  function mailKey() {
    var a = new Uint8Array(16); (window.crypto || window.msCrypto).getRandomValues(a);
    return btoa(String.fromCharCode.apply(null, a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  /** Gives each of these people's lines its stop key, where the database's own line has none. A line that turns out to be withdrawn or gone gets
   *  none, and counts as withdrawn here until this app is told (mailShut). */
  function mailGiveKeys(d, ids, purpose) {
    var want = ids.map(function (id) { return d.line(id, purpose); }).filter(Boolean).map(function (c) { return { id: c.id, k: mailKey() }; });
    if (!want.length) return Promise.resolve();
    return mailDb().keys(want).then(function (got) {
      want.forEach(function (w) { var c = held('consents', w.id); if (!got[w.id]) mailShut[w.id] = 1; else if (c) c.k = got[w.id]; });
      if (!LIVE) save();
    });
  }
  /**
   * An Administrator's or a Pastor's email to a group. send: { kind ('weekly' or nothing), subject, text, lang, group: { kind, id, name }, parents,
   * file: { name, type }, again }; ids: these people instead of the whole group (people ticked or found, or a second try); fileParts: the file in base64, cut
   * with Archive.split. again: the id of a stopped send these people are left of – once this one is on its way, the lists that one kept go.
   * → Promise { id, n }. Refused: an Error with .code ('not-now', 'not-yours', 'loading', 'gone', 'text', 'file', 'nobody', 'stopped', 'unsure', 'failed') and plain words.
   */
  function mailQueue(send, ids, fileParts) {
    var no = mailNot('office', true); if (no) return no;
    var s = send || {}, g = s.group || {}, me = user.id, d = mailData(), f = mailFile(s.file, fileParts), purpose = mailPurpose(s.kind), opts = { purpose: purpose, parents: s.parents === true, who: { manager: true } };
    if (f === false) return mailRefuse('file');
    var why = MailOut.askOk({ group: { kind: 'serving' }, by: me, subject: s.subject, text: s.text, file: f }, { rosterIds: [me] }).why; if (why) return mailRefuse(why);
    var known = MailOut.groups(d).filter(function (x) { return x.kind === g.kind && x.id === (g.id || ''); })[0];
    if (!known && !ids && !g.ids) return mailRefuse('gone');
    var group = { kind: g.kind, id: g.id, name: known ? known.name : String(g.name || '').slice(0, 200) }, who = mailIn(g, d, ids);
    return mailGiveKeys(d, MailOut.needKeys(who, d, opts), purpose).then(function () {
      mailStill(me, 'office');
      var to = MailOut.audience(who, mailData(), opts).to.filter(MailOut.sendable); if (!to.length) throw mailNobody();
      return mailWrite(mailRecord(s, group, to, who.length, f, false), to, fileParts).then(function (id) {
        audit('Emailed a group: “' + String(s.subject).trim() + '” to ' + (group.name || 'people chosen one by one') + ' (' + mailCount(to) + ')', 'mailOut/' + id);
        if (s.again) mailClear(s.again).catch(function (e) { console.warn('Email to a group: tidy', e && e.code); });
        changed(); return { id: id, n: mailCount(to) };
      });
    }).catch(mailPlain);
  }
  /** Every refusal in plain words: one of ours as it is, anything else as "try again". */
  function mailPlain(e) {
    if (e && /^(not-now|not-yours|loading|group|gone|who|text|file|no-list|nobody|changed|stopped|unsure|failed)$/.test(e.code || '')) throw e;
    console.warn('Email to a group', e && (e.code || e.message)); throw mailErr('failed', 'This email wasn’t sent. Please try again.');
  }
  /**
   * A Roster coordinator's email to people who serve. Nothing in it waits for another app: who serves there is this app's own roster (only the
   * group's kind and id are taken from the screen), who of them may be emailed is the office's list, read afresh, and just before sending each
   * person's own Email line is opened once more (one read each; one the database refuses counts as withdrawn). send and fileParts as in mailQueue.
   * → Promise { id, n, off } – off: how many that last look took out. Codes as in mailQueue, and 'group', 'no-list' and 'changed'.
   */
  function mailOwn(send, fileParts) {
    var no = mailNot('rosters', true); if (no) return no;
    var s = send || {}, g = { kind: (s.group || {}).kind, id: (s.group || {}).id || '' }, me = user.id, f = mailFile(s.file, fileParts), m = mailDb();
    if (!MailOut.mayChoose({ rosters: true }, g)) return mailRefuse('group');
    if (f === false) return mailRefuse('file');
    var why = MailOut.askOk({ group: g, by: me, subject: s.subject, text: s.text, file: f }, Object.assign(mailData(), { rosterIds: [me] })).why; if (why) return mailRefuse(why);
    return mailRollRead().then(function (rl) {
      mailStill(me, 'rosters');
      if (!rl) throw mailErr('no-list', 'An Administrator or a Pastor needs to open Church & Trellis once before you can email the people who serve.');
      var d = mailData(), who = MailOut.members(g, d), to = MailOut.byRoll(who, d, rl).to.filter(MailOut.sendable);
      var lines = mailUniq(to.reduce(function (l, x) { return l.concat(x.k.split('~').map(mailLineOf)); }, []));
      return m.lines(lines).then(function (read) {
        mailStill(me, 'rosters');
        var left = MailOut.stillOn(to, read, d); if (!left.to.length) throw mailNobody();
        var known = MailOut.groups(d).filter(function (x) { return x.kind === g.kind && x.id === g.id; })[0] || {}, group = { kind: g.kind, id: g.id, name: known.name || '' };
        return mailWrite(mailRecord(s, group, left.to, who.length, f, true), left.to, fileParts).then(function (id) {
          audit('Emailed people who serve: “' + String(s.subject).trim() + '” to ' + group.name + ' (' + mailCount(left.to) + ')', 'mailOut/' + id);
          changed(); return { id: id, n: mailCount(left.to), off: left.off.length };
        });
      });
    }).catch(mailPlain);
  }
  /** The number of the consent line in a key ('recordId.k'). */
  function mailLineOf(key) { return String(key || '').split('.')[0]; }
  /** mailRoll/all afresh from the database (one read). */
  function mailRollRead() { return mailDb().roll().then(function (r) { mailHad = r || null; mailHadAt = Date.now(); return mailHad; }); }
  /** With Store.need('mailOut'), for a Roster coordinator: the list, when it was last read more than five minutes ago. Quiet: without it her page says there is none. */
  function mailNeed() {
    if (mailRole() !== 'rosters' || (LIVE && mailHadAt && Date.now() - mailHadAt < 300000)) return Promise.resolve();
    return mailRollRead().then(function () {}, function (e) { console.warn('Who may be emailed: not read', e && e.code); });
  }
  /** Stop a send that hasn't finished: its status, and (Administrators and Pastors) its lists and file deleted. A Roster coordinator only sets the
   *  status of their own; the office's app that next tidies deletes what it left. → Promise true, or false when it had finished or was stopped already. */
  function mailStop(id) {
    var no = mailNot(); if (no) return no;
    var office = mailRole() === 'office', x = get('mailOut', id); if (!x && !office) return Promise.reject(mailErr('not-yours', 'You can’t stop this email.'));
    return mailDb().status(id, ['asked', 'waiting', 'sending'], 'stopped').then(function (r) {
      var ok = r.ok; return (ok && office ? mailClear(id) : Promise.resolve()).then(function () { changed(); return ok; });
    }).catch(function (e) { console.warn('Email to a group: stop', e && (e.code || e.message)); throw mailErr('failed', 'That didn’t work. Please try again.'); });
  }
  /** What is still under a send that will not be sent any more: gone, and noted on it, so that no later visit looks again. */
  function mailClear(id) {
    var x = get('mailOut', id);   // not known here: its file is looked up instead of counted
    return mailDb().clear(id, (((x || {}).file || {}).parts) || 0, !x).then(function () { return mailDb().update('mailOut/' + id, { tidied: true }); });
  }
  /** Administrators and Pastors: the people a send has not been tried for yet, from the lists it still has (one read for each list) –
   *  → Promise [{ i, also, n }], an entry for each email, as in audience().to but with no address and no key. */
  function mailLeft(id) {
    var no = mailNot('office'); if (no) return no;
    return Store.need('mailOut').then(function () { return mailDb().lists(id); }).then(function (ls) {   // the send itself says who was tried (MailOut.undone)
      var x = get('mailOut', id) || {};
      return ls.sort(function (a, b) { return a.id - b.id; }).reduce(function (out, l) { return out.concat(MailOut.undone(x, l.id, l.list || [])); }, [])
        .map(function (e) { var o = { i: e.i, n: e.n }; if (e.also) o.also = e.also.slice(); return o; });
    });
  }
  /** Did the robot set it aside ('!away' in fail), and does it still have its lists? Then they hold everyone who was left. */
  function mailAway(x) { return x.status === 'stopped' && !x.tidied && Array.isArray(x.fail) && x.fail.indexOf('!away') >= 0; }
  /** When a send was last alive, in milliseconds: the newer of when it was made and the last day the robot sent some of it. 0: it says neither. */
  function mailWhen(x) {
    return Object.keys(x.days || {}).filter(function (d) { return /^\d{4}-\d\d-\d\d$/.test(d); }).concat([x.createdAt]).reduce(function (t, d) { return Math.max(t, Date.parse(d) || 0); }, 0);
  }
  /**
   * Once a visit to the Email page, quietly. Administrators and Pastors: sends older than 90 days go, with all that is under them; so does one still
   * 'asked' after an hour; what a finished or stopped send left behind goes once – but a send the robot set aside (mailAway) loses only its file, and
   * keeps its lists until it is sent again (mailQueue, again) or for 30 days, or nobody could tell who was left. A send that rests is still 'sending': left alone.
   * A Roster coordinator: their own send still 'asked' after ten minutes is stopped. mailOut/day is no send (it is never in list('mailOut')).
   */
  function mailTidy() {
    var r = mailRole(); if (!r || previewRole || (LIVE && (offline() || Live.quotaView()))) return Promise.resolve(0);
    return Store.need('mailOut').then(function () {
      if (mailRole() !== r) return 0;
      var m = mailDb(), t = Date.now(), done = 0;
      var jobs = mailSends().filter(function (x) { return !mailBusy[x.id]; }).map(function (x) {
        var age = t - mailWhen(x), asked = x.status === 'asked', over = x.status === 'done' || x.status === 'stopped';
        if (r === 'rosters') return asked && age > 6e5 ? function () { return m.status(x.id, ['asked'], 'stopped'); } : null;
        if (age > MAIL_KEEP * 864e5 || (asked && age > 36e5)) return function () { return m.clear(x.id, (x.file || {}).parts || 0, true).then(function () { return m.drop(x.id); }); };
        if (mailAway(x) && age <= MAIL_AWAY_KEEP * 864e5) return x.file && !x.fileGone ? function () { return m.files(x.id, x.file.parts || 0).then(function () { return m.update('mailOut/' + x.id, { fileGone: true }); }); } : null;
        if (over && !x.tidied) return function () { return mailClear(x.id); };
        return null;
      }).filter(Boolean);
      return jobs.reduce(function (p, job) { return p.then(job).then(function () { done++; }, function (e) { console.warn('Email to a group: tidy', e && e.code); }); }, Promise.resolve())
        .then(function () { if (done) changed(); return done; });
    });
  }
  /**
   * Take people out of every email that still waits, and out of the lists kept of one the robot set aside (mailAway). who: person ids, or { i: person, line: a consent line's number } – then only where their
   * entry rests on that line (its key names it), so that someone who stopped only the weekly notices, or has since agreed again, stays in what
   * they agreed to. What is asked for in one moment goes together: two reads when nothing waits, however many people (two questions: the database can't
   * be asked "waiting, or set aside" in one with the library the app uses), or one while the Email page is open. Tried again when it fails.
   */
  function mailDrop(who) {
    if (mailRole() !== 'office' || !(who.length || mailOff.length)) return Promise.resolve(0);
    mailOff = mailOff.concat(who.map(function (x) { return typeof x === 'string' ? { i: x } : x; }));
    if (mailOffRun) return mailOffRun;
    var run = mailOffRun = new Promise(function (r) { setTimeout(r, 50); }).then(function () {
      var now = mailOff; mailOff = []; mailOffRun = null; if (!now.length) return 0;
      return mailDropNow(now).then(function (n) { mailOffTries = 0; return n; }, function (e) {
        console.warn('Email to a group: not taken out yet', e && (e.code || e.message));
        if (mailRole() === 'office' && ++mailOffTries <= 5) { mailOff = now.concat(mailOff); setTimeout(function () { if (mailOff.length) mailDrop([]); }, 60000); }
        throw e;
      });
    });
    return run;
  }
  function mailDropNow(who) {
    if (LIVE && offline()) return Promise.reject(mailErr('not-now', 'offline'));
    var m = mailDb(), d = { people: list('people') }, n = 0;
    var out = function (entries) {
      return who.reduce(function (l, w) {
        var hit = l.some(function (x) { var at = [x.i].concat(x.also || []).indexOf(w.i); return at >= 0 && (!w.line || mailLineOf(String(x.k || '').split('~')[at]) === w.line); });
        return hit ? MailOut.without(l, w.i, d) : l;
      }, entries);
    };
    return m.going().then(function (sends) {
      return sends.filter(function (x) { return x.status !== 'stopped' || mailAway(x); }).reduce(function (p, x) {
        return p.then(function () { return m.lists(x.id); }).then(function (ls) {
          return Promise.all(ls.filter(function (l) { return !same(out(l.list || []), l.list || []); }).map(function (l) { return m.change(x.id, l.id, out).then(function (did) { if (did) n++; }); }));
        });
      }, Promise.resolve());
    }).then(function () { return n; });
  }
  /** A person was saved (or deleted: now is null): if they could get an email before and never can now – died, left, in the Bin, merged, deleted, or
   *  under 18 after all – they are taken out of what waits. A deletion looks always: they may have been in the Bin since before this was built. */
  function mailGone(before, now) {
    if (typeof MailOut === 'undefined' || !before || mailRole() !== 'office') return;
    var may = function (p) { return !!p && MailOut.members({ kind: 'everyone' }, { people: [p], today: serveDay() }).length > 0; };
    if ((may(before) && !may(now)) || !now || now.category === 'Deleted') { mailDrop([before.id]).catch(function () {}); mailNow(); }
    if (mailCoordinator(before) && !(now && mailCoordinator(now))) mailNow();   // perhaps the last Roster coordinator: then the list goes (mailRollSync)
  }
  /**
   * Lines of the consent register for Email or the weekly notices that were withdrawn in the last three days, or by the link in an email and not
   * noted yet, each once a visit: whoever's email rests on one is taken out of what waits. By the link: someone who isn't signed in can't write to
   * the log, so the first Administrator's or Pastor's app that sees it marks the line (stopSeen) and then writes it. No reads of its own.
   */
  function mailLines() {
    if (typeof MailOut === 'undefined' || mailRole() !== 'office' || (LIVE && !Live.loaded())) return;
    var since = new Date(Date.parse(serveDay()) - 3 * 864e5).toISOString().slice(0, 10), drop = [];
    all('consents').forEach(function (c) {
      if (MailOut.PURPOSES.indexOf(c.purpose) < 0) return;
      if (!c.withdrawnAt) { delete mailDealt[c.id]; return; }
      var link = !!c.stopKey && !c.stopSeen;
      if (c.given === true && !mailDealt[c.id] && (link || String(c.withdrawnAt) >= since)) { mailDealt[c.id] = 1; drop.push({ i: c.personId, line: c.id }); }
      if (!link || mailSaid[c.id] || (LIVE && !Live.mailSure())) return;
      mailSaid[c.id] = 1;
      mailDb().update('consents/' + c.id, { stopSeen: serveDay() }).then(function () {
        audit('Consent withdrawn: ' + c.purpose + ' for ' + personName(c.personId) + ', by the link in an email', 'people/' + c.personId);
      }, function (e) { delete mailSaid[c.id]; console.warn('Consent: not noted', e && e.code); });
    });
    if (drop.length) { mailDrop(drop).catch(function () {}); if (!LIVE) mailNow(); }
  }
  /** Something this app saved itself concerns the list of who may be emailed: in a second, whatever else arrives meanwhile. The demo: only a list
   *  that is there already is kept right. */
  function mailNow() {
    if (LIVE) mailSoon(true);
    else if (held('mailRoll', 'all')) setTimeout(function () { mailRollSync(); }, 0);
  }
  function mailLinesSoon() { if (!mailTimer2 && mailRole() === 'office') mailTimer2 = setTimeout(function () { mailTimer2 = null; mailLines(); }, 50); }
  /** Live: people, their private details or the consent register have arrived or changed (js: Live.arrived, follow, whenLoaded). A few seconds later (at
   *  the opening, and after this app's own change, in a second), once it is quiet, what was withdrawn is dealt with and the list of who may be emailed kept right. */
  function mailSoon(quick) {
    if (!LIVE || typeof MailOut === 'undefined' || !(isAdmin() || isPastor()) || mailQuick) return;
    mailQuick = quick === true;
    clearTimeout(mailTimer); mailTimer = setTimeout(function () { mailTimer = null; mailQuick = false; awake(mailWork); }, mailQuick ? 1000 : MAIL_WAIT);
  }
  function mailWork() { mailLines(); mailRollSync(); }
  /**
   * The list of who may be emailed (mailRoll/all: MailOut.roll), which Roster coordinators' apps read. Kept by Administrators' and Pastors' apps, and
   * only at a church where someone's card has Roster coordinator access (a card has one kind of access, so without Administrator or Pastor). Only from
   * lists the database itself has confirmed, never from this device's older copy. First each adult who agreed gets their stop key, 400 at
   * most at one opening. The stored list is read once at each opening, and written only when it says something else. Whoever is no longer
   * on it is taken out of what waits. When the last Roster coordinator's access goes, so does the list: this app has read it in this visit, so it knows
   * that there is one (no read for a church that never had it). Resolves true when it was written.
   */
  function mailRollSync() {
    if (mailRole() !== 'office' || (LIVE && !Live.mailSure())) return Promise.resolve(false);
    if (!all('people').some(mailCoordinator)) {
      if (!(LIVE ? mailHad : held('mailRoll', 'all'))) return Promise.resolve(false);
      return mailDb().unroll().then(function () { mailHad = null; return true; }, function (e) { console.warn('Who may be emailed: not deleted yet', e && e.code); return false; });
    }
    if (mailRun) return mailRun.then(function () { mailSoon(); return false; });
    var me = user.id, d = mailData(), need = MailOut.needKeys(MailOut.members({ kind: 'everyone' }, d), d).slice(0, Math.max(0, MAIL_KEYS - mailKeysGiven));
    mailKeysGiven += need.length;
    var run = mailRun = mailGiveKeys(d, need, MailOut.PURPOSES[0]).then(function () { return mailHad === undefined || !LIVE ? mailRollRead() : mailHad; }).then(function (had) {
      if (!user || user.id !== me || mailRole() !== 'office' || (LIVE && !Live.mailSure()) || !all('people').some(mailCoordinator)) return false;
      var d2 = mailData(), now = MailOut.roll(d2); if (had && MailOut.sameRoll(had, now)) return false;
      var rec = { k: now.k, e: now.e, at: new Date().toISOString(), by: me };
      return mailDb().set('mailRoll/all', rec).then(function () {
        mailHad = rec;
        var off = Object.keys((had || {}).k || {}).filter(function (id) { return !now.k[id]; }), out = MailOut.audience(off, d2, { purpose: MailOut.PURPOSES[0] }).out;
        var never = out.gone.concat(out.minor, out.address, out.bounced);   // for these no email at all; the others only stopped Email: what rests on that line
        if (off.length) mailDrop(off.map(function (id) { return never.indexOf(id) >= 0 ? { i: id } : { i: id, line: mailLineOf(had.k[id]) }; })).catch(function () {});
        return true;
      });
    }).catch(function (e) { console.warn('Who may be emailed: not brought up to date', e && (e.code || e.message)); return false; }).then(function (did) { if (mailRun === run) mailRun = null; return did; });
    return run;
  }
  /** Where it is kept: live the database (Live.mail), in the demo this browser (a file only until the page is closed: demoFiles). */
  function mailDb() { return LIVE ? Live.mail : mailDemo; }
  var mailDemo = (function () {
    var ok = function (x) { save(); changed(); return Promise.resolve(x); }, drop = function (c, fn) { db[c] = all(c).filter(function (x) { return !fn(x); }); };
    var put1 = function (c, id, data) { drop(c, function (x) { return x.id === id; }); db[c].push(Object.assign({ id: id }, copy(data))); };
    return {
      set: function (path, data) {
        var b = path.split('/');
        if (b[2] === 'file') demoFiles['mail:' + b[1] + '/' + b[3]] = data.data; else if (b[2] === 'to') put1('mailTo', b[1] + '~' + b[3], Object.assign({ send: b[1], no: b[3] }, data)); else put1(b[0], b[1], data);
        return ok();
      },
      update: function (path, fields) { var b = path.split('/'), x = held(b[0], b[1]); if (!x) return Promise.reject(mailErr('not-found', 'gone')); Object.assign(x, copy(fields)); return ok(); },
      status: function (id, from, to) { var x = held('mailOut', id); var was = x ? x.status : ''; if (from.indexOf(was) < 0) return Promise.resolve({ ok: false, was: was }); x.status = to; return ok({ ok: true, was: was }); },
      clear: function (id) { drop('mailTo', function (x) { return x.send === id; }); Object.keys(demoFiles).forEach(function (k) { if (k.indexOf('mail:' + id + '/') === 0) delete demoFiles[k]; }); return ok(); },
      files: function (id) { Object.keys(demoFiles).forEach(function (k) { if (k.indexOf('mail:' + id + '/') === 0) delete demoFiles[k]; }); return ok(); },
      drop: function (id) { drop('mailOut', function (x) { return x.id === id; }); return ok(); },
      lists: function (id) { return Promise.resolve(all('mailTo').filter(function (x) { return x.send === id; }).map(function (x) { return { id: x.no, list: copy(x.list), e: copy(x.e) }; })); },
      going: function () { return Promise.resolve(all('mailOut').filter(function (x) { return x.status === 'waiting' || x.status === 'sending' || mailAway(x); }).map(copy)); },
      change: function (id, n, fn) { var x = held('mailTo', id + '~' + n); if (!x) return Promise.resolve(false); Object.assign(x, MailOut.listDoc(fn(copy(x.list)))); return ok(true); },
      keys: function (want) { var got = {}; want.forEach(function (w) { var c = held('consents', w.id); got[w.id] = !c || c.withdrawnAt || c.given !== true ? '' : (c.k = c.k || w.k); }); return ok(got); },
      lines: function (ids) { var o = {}; ids.forEach(function (id) { var c = held('consents', id); if (c) o[id] = copy(c); }); return Promise.resolve(o); },
      unroll: function () { drop('mailRoll', function () { return true; }); return ok(); },
      // One browser is the whole demo church: the list its office's app would have kept is made when a Roster coordinator asks for it
      roll: function () {
        if (mailRole() === 'rosters') {
          var me = user; user = Object.assign({}, me, { appRole: 'admin' });
          try {
            var d = mailData(); MailOut.needKeys(MailOut.members({ kind: 'everyone' }, d), d).forEach(function (id) { var c = d.line(id, MailOut.PURPOSES[0]); if (c) c.k = mailKey(); });
            var now = MailOut.roll(mailData()), had = held('mailRoll', 'all');
            if (!had || !MailOut.sameRoll(had, now)) put1('mailRoll', 'all', { k: now.k, e: now.e, at: new Date().toISOString(), by: '' });
          } finally { user = me; }
          save();
        }
        return Promise.resolve(copy(held('mailRoll', 'all')));
      }
    };
  })();

  /* ================= live mode: Firebase ================= */
  var Live = (function () {
    var VERSION = '13.1.0';
    var SDK = ['app', 'auth', 'firestore'].map(function (m) { return 'https://www.gstatic.com/firebasejs/' + VERSION + '/firebase-' + m + '-compat.js'; });
    var EMAIL_KEY = here('church_hub_signin_email'), WHO_KEY = here('church_hub_who:'), OWNER_KEY = here('church_hub_offline_owner');
    /** '?c=<projectId>' when this church was chosen by its link or remembered on the device; '' for the built-in church, whose address stays as it is. */
    var OWN_LINK = (function (p) { return HERE && p && p.mode === 'live' && p.config && p.from !== 'built-in' ? '?c=' + HERE : ''; })(typeof window !== 'undefined' && window.CHURCH_HUB_CHURCH);
    // Fields that live in people/{id}; everything else (except medical) goes to details/{id}.
    var CARD = ['firstName', 'lastName', 'preferredName', 'familyId', 'householdIds', 'familyRole', 'category', 'email', 'mobile', 'active', 'appRole',
      'source', 'createdAt', 'updatedAt', 'archivedAt', 'deletedAt', 'photo', 'reviewLangs', 'appFirstSeen', 'noCelebrate',
      'serveMany', 'serveDouble', 'employed'];
    // serveMany, serveDouble (roster-conflicts-design.md): on the person's own record, so their phone and the rules see them (noCelebrate: kept as
    // it is, never saved any more). employed: employed staff, yes or no (present only when true), kept by Administrators' and Pastors' apps from
    // details' staff and read by every other phone (Store.staffIds); the rules let nobody else set or clear it
    var DIRECTORY = 'Church directory';
    var fb = null, auth = null, fs = null, session = null, onState = null, unsubs = [], raw = {}, pending = 0, ready = false, lastWrite = 0;
    /** For About → Speed check (Administrators): how long loading took and how much the database sent and was sent. */
    var stats = { marks: {}, start: 0, loaded: 0, snaps: 0, rebuilds: 0, rebuildMs: 0, slowestRebuild: 0, writes: 0, sizes: {} };
    var savedLeave = { requests: {}, adjustments: {}, config: '' }, remoteTimer = null;
    var MAX_SHARED = 4;   // people who may share one sign-in (one email address); the rules allow the first and 3 others
    var extraSubs = {};   // the Archive and a librarian's loans: asked for once the settings are known (extras())
    var local = {};   // path → what we last wrote (null = deleted), until the server confirms it

    /* ---------- the free daily allowance (Spark plan: 50,000 records read a day; roadmap 031 and 032) ----------
     * Firebase charges one read for every record it sends: a whole list the first time, then only what changed – unless this
     * device was away (asleep, offline, closed) for more than about 30 minutes, when every list is charged again in full.
     * reads: an estimate of what this device has been charged, for About → Speed check (records downloaded this session, per
     * list; today: everything counted on this device since the allowance last started again, useSpend). It starts again at midnight in California. */
    var GAP_MS = 30 * 60000, LIVE_KEY = here('church_hub_last_live:');
    var reads = { total: 0, by: {}, wakes: 0, today: 0, since: 0 }, sizes = {}, wasLive = 0, beat = 0, beatTimer = null;
    function pacificDay(t) {
      try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t)); }
      catch (x) { return new Date(t - 8 * 3600e3).toISOString().slice(0, 10); }
    }
    /** When the allowance starts again, in this device's own time ("10:00" in South Africa). */
    function quotaReset(t) {
      t = t || Date.now(); var day = pacificDay(t), lo = t, hi = t + 26 * 3600e3;
      while (hi - lo > 60000) { var mid = Math.floor((lo + hi) / 2); if (pacificDay(mid) === day) lo = mid; else hi = mid; }
      var d = new Date(hi); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
    }
    function listName(key) { return key.indexOf('share:') === 0 ? 'careShare' : keyColl[key] || key.split(':')[0]; }
    function took(key, n) {
      if (!n) return;
      var c = listName(key); reads.total += n; reads.by[c] = (reads.by[c] || 0) + n;
    }

    /* ---------- counting what the church's free allowance is used for (js/allowance.js; docs/ARCHITECTURE.md "Counting database use") ----------
     * Everything this tab asks of the database, and saves in it, is counted in one place: round fs itself (openDb). took() above only says which
     * lists were downloaded, for About → Speed check. The counts wait on this device, under the person's id ('' = nobody signed in yet), and go with
     * their own usage record at its next save (js/usage-record.js: useTake, then useSent once it is saved) – no write of their own. That also carries
     * the time the allowance ran out over to a day on which it can be saved. On a shared or public computer they wait in memory only. They are
     * thrown away wherever the worked-out notes are: sign-out, a wipe, a purge, the shared-computer tick (noteWipe).
     * Several tabs on one device ask a question once between them (Firebase shares it): the tab that has been open longest counts it (usePays). For
     * that each tab says which questions it has open, as short numbers made from them. */
    var USE_KEY = here('church_hub_reads_day'), ASK_KEY = here('church_hub_asking'), CLAIM = 30000, TAB_GONE = 3 * 60000;
    var useMem = {}, useKept = null, useTimer = null, useAsk = [], tabBorn = Date.now(), waking = null;
    function useDay(t) { var d = pacificDay(t); return useMem[d] || (useMem[d] = {}); }
    function useSpend(x) {
      var t = Date.now(), q = useDay(t), r = x.r || 0; Allowance.add(q, x);
      if (r) { q.h = q.h || [0, 0, 0, 0, 0, 0, 0, 0]; q.h[Math.min(Allowance.SLOTS - 1, Math.floor(Allowance.minute(t) / Allowance.SLOT))] += r; }
      useLater();
    }
    function useOver() { var t = Date.now(), q = useDay(t); if (q.o === undefined) q.o = Allowance.minute(t); useLater(); }
    function useOpened() { useDay(Date.now()).b = (useDay(Date.now()).b || 0) + 1; useLater(); }
    function useLater() { if (!useTimer) useTimer = setTimeout(usePut, 2000); }
    /** What waits: { p: { person: { day: counts } }, c: the tab that is sending it now, day, n: this device's reads that day (About) }. */
    function useRead() {
      if (sharedComputer()) return useKept || (useKept = { p: {} });
      var o = null; try { o = JSON.parse(localStorage.getItem(USE_KEY) || 'null'); } catch (x) {}
      return o && o.p && typeof o.p === 'object' ? o : { p: {} };
    }
    function useWrite(o) {
      if (sharedComputer()) { useKept = o; return; }
      try { localStorage.setItem(USE_KEY, JSON.stringify(o)); } catch (x) {}
    }
    /** What this tab has counted joins what waits on the device (and what was counted before anyone was signed in becomes theirs). */
    function usePut() {
      clearTimeout(useTimer); useTimer = null;
      try {
        var o = useRead(), who = (session && session.personId) || '', mine = o.p[who] = o.p[who] || {}, today = pacificDay(Date.now()), old = Allowance.back(today, 34);
        var join = function (from) { Object.keys(from).forEach(function (d) { if (d >= old) mine[d] = Allowance.add(mine[d] || {}, from[d]); }); };
        if (o.day !== today) { o.day = today; o.n = 0; }
        o.n += (useMem[today] || {}).r || 0; reads.today = Math.round(o.n);
        join(useMem); useMem = {};
        if (who && o.p['']) { join(o.p['']); delete o.p['']; }
        Object.keys(mine).forEach(function (d) { if (d < old) delete mine[d]; });
        useWrite(o); return o;
      } catch (x) {   // what waits can't be read (changed by hand, or by something else): it starts again, and is never in the app's way
        console.warn('Counting', x && x.message); useMem = {}; var none = { p: {} }; useWrite(none); return none;
      }
    }
    /** What may go with this person's usage record now ({ day: whole numbers }), or null: nothing, or another tab is just sending it. */
    function useTake(pid) {
      if (!session || session.personId !== pid) return null;
      var o = usePut(), t = Date.now(), out = {}, mine = o.p[pid] || {};
      if (o.c && o.c.tab !== tabName && t - o.c.at < CLAIM && t >= o.c.at) return null;
      Object.keys(mine).forEach(function (d) { var x = Allowance.whole(mine[d]); if (x) out[d] = x; });
      if (!Object.keys(out).length) return null;
      o.c = { tab: tabName, at: t }; useWrite(o); return out;
    }
    /** Saved (ok): it no longer waits. Not saved: it waits on. */
    function useSent(pid, sent, ok) {
      var o = useRead(), mine = o.p[pid], today = pacificDay(Date.now()); if (o.c && o.c.tab === tabName) delete o.c;
      if (ok && mine) Object.keys(sent).forEach(function (d) { if (!mine[d]) return; Allowance.less(mine[d], sent[d]); if (d < today && !Allowance.whole(mine[d])) delete mine[d]; });
      useWrite(o);
    }
    function useForget(pid) {
      var o = useRead(); useMem = {};
      if (pid) { delete o.p[pid]; useWrite(o); return; }
      useKept = null; try { localStorage.removeItem(USE_KEY); localStorage.removeItem(ASK_KEY); } catch (x) {}
    }
    /* ---------- why a full download happened (docs/ARCHITECTURE.md "Counting database use") ----------
     * An opening in which at least half of the records of the whole lists, and at least 50, came whole from the database itself is one full download, and gets
     * exactly one reason, the first that fits: v View as; c a shared computer; a another account here; s signed in again; r this person's lists are remembered under
     * another role or other ticks; d the last full download is 14 days old; w the copy looked wrong and was thrown away; n none of these (a new device, a cleared
     * browser). It goes with the day's counts (q.y), on no write of its own. To tell s from a, signing out leaves one note on the device: a word and two
     * characters worked out from the email address (about 1,300 different ones, so it names nobody). It goes once it has been used; noteWipe leaves it.
     * fd: this opening – whole, all: records counted; left: the lists that haven't come yet; odd: a copy was thrown away. wholeAt: when this page last had each
     * list whole: within 30 minutes Firebase doesn't charge it again (View as, and back). */
    var LEFT_KEY = here('church_hub_left'), FULL_LEAST = 50, wholeAt = {}, fd = null;
    function twoOf(email) { return ('0' + (parseInt(shortOf(String(email).toLowerCase()), 36) % 1296).toString(36)).slice(-2); }
    function leftNote(email) { if (email && !sharedComputer()) try { localStorage.setItem(LEFT_KEY, 'left ' + twoOf(email)); } catch (x) {} }
    function fullStart() {
      var left = '', pre = SYNC_KEY + session.email + ':' + session.personId + ':', other = false;
      try { left = localStorage.getItem(LEFT_KEY) || ''; other = Object.keys(localStorage).some(function (k) { return k.indexOf(pre) === 0 && k !== syncKey(); }); } catch (x) {}
      var had = Object.keys(syncRecs), old = had.some(function (k) { return !(Math.abs(Date.now() - (syncRecs[k] || {}).full) < FULL_EVERY); });
      fd = { whole: 0, all: 0, left: {}, told: false, odd: false, why: previewRole ? 'v' : sharedComputer() ? 'c' : left ? (left.slice(-2) === twoOf(session.email) ? 's' : 'a') : other && !had.length ? 'r' : old ? 'd' : '' };
    }
    /** A list of this opening: 'wait', then once 'whole' or 'part' (from the copy and what changed) with how many records, or 'none' (refused). */
    function fullOf(k, how, n) {
      if (!fd) return; if (how === 'wait') { fd.left[k] = 1; return; } if (!fd.left[k]) return;
      delete fd.left[k];
      if (how === 'whole') { if (Date.now() - (wholeAt[k] || 0) >= GAP_MS) fd.whole += n; wholeAt[k] = Date.now(); }
      if (how !== 'none') fd.all += n;
      fullLook();
    }
    function fullLook() {
      if (!fd || fd.told || !ready || Object.keys(fd.left).length) return;
      if (!previewRole) try { localStorage.removeItem(LEFT_KEY); } catch (x) {}
      if (quotaLoad || fd.whole < FULL_LEAST || fd.whole * 2 < fd.all) return;
      var y = {}; y[fd.why || (fd.odd ? 'w' : 'n')] = 1; fd.told = true; useSpend({ y: y });
    }
    function shortOf(id) { var h = 2166136261; for (var i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619); return (h >>> 0).toString(36); }
    function askRead() { try { var o = JSON.parse(localStorage.getItem(ASK_KEY) || '{}'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch (x) { return {}; } }
    /** This tab's open questions, for the other tabs; ids: they have changed. Without a copy on the device each tab has its own connection. */
    function askTell(ids) {
      if (ids) useAsk = ids.map(shortOf);
      if (sharedComputer() || noCopy) return;
      var o = askRead(), t = Date.now(); Object.keys(o).forEach(function (k) { if (!(o[k] && t - o[k].t < TAB_GONE)) delete o[k]; });
      if (useAsk.length) o[tabName] = { t: t, s: tabBorn, q: useAsk }; else delete o[tabName];
      try { localStorage.setItem(ASK_KEY, JSON.stringify(o)); } catch (x) {}
    }
    function usePays(id) {
      if (sharedComputer() || noCopy) return true;
      var o = askRead(), t = Date.now(), q = shortOf(id);
      return !Object.keys(o).some(function (k) { var x = o[k]; return !!x && k !== tabName && t - x.t < TAB_GONE && (x.s < tabBorn || (x.s === tabBorn && k < tabName)) && Array.isArray(x.q) && x.q.indexOf(q) >= 0; });
    }
    var use = typeof Allowance === 'undefined' ? null : Allowance.meter({
      spend: useSpend, over: useOver, pays: usePays, open: askTell, online: function () { return !offlineNow(); },
      // Coming back from a rest the same questions go on; otherwise "what changed since" is a new question each time, and a list is sent whole after 30 minutes
      full: function (id) { return waking !== null ? waking : id.indexOf('"_at"') >= 0 || Date.now() - wasLive >= GAP_MS; }
    });
    /** What one answer from the database cost: a list's first answer is charged in full unless this device was here (listening)
     *  less than 30 minutes ago; after that, only the records that changed. A list with nothing in it still costs one read. */
    function size(snap) { return snap && snap.docs ? Math.max(1, snap.docs.length) : 1; }
    var costs = {};   // each list's memory for Offline.cost (reset when its listener starts)
    function answer(snap) {
      var md = (snap && snap.metadata) || {};
      return { cache: !!md.fromCache, docs: snap && snap.docs ? snap.docs.length : 1, pending: !!md.hasPendingWrites,
        changes: snap && typeof snap.docChanges === 'function'
          ? snap.docChanges().map(function (c) { return !!(c && c.doc && c.doc.metadata && c.doc.metadata.hasPendingWrites); }) : null };
    }
    function counted(key, snap, first, full) {
      sizes[key] = snap && snap.docs ? snap.docs.length : snap && snap.exists ? 1 : 0;
      if (first || !costs[key]) costs[key] = {};
      var t = Date.now();
      took(key, Offline.cost(answer(snap), costs[key], full === undefined ? t - wasLive >= GAP_MS : full, t));
    }
    /** A heartbeat while signed in. A gap of more than 30 minutes means this device was asleep or offline that long, so Firebase
     *  sent (and charged) again, when it woke, everything it was listening to: counted as a "re-download after a long break". For a list on
     *  "only what changed" that is what changed since it began to ask that, not the whole list (woke). */
    var cutOff = false;   // the connection went since the last heartbeat: every open question is asked again when it is back
    function heartbeat() {
      if (!session || offlineNow() || resting) return;   // a resting tab listens to nothing: it isn't live, and has not woken
      var t = Date.now();
      if (beat && ready && t - beat > GAP_MS) { reads.wakes++; woke(); if (!backAt && use) { use.again(true); useOpened(); } cutOff = false; }   // back from a rest: wake() asked, and counted it
      if (cutOff) { cutOff = false; if (use) use.again(false); }
      beat = t; if (useAsk.length) askTell();
      if (!sharedComputer()) try { localStorage.setItem(LIVE_KEY + session.email, String(t)); } catch (x) {}
      if (ready && typeof syncSave === 'function') syncSave();
    }
    function woke() {
      Object.keys(sizes).forEach(function (k) { took(k, Math.max(1, mode[k] === 'delta' ? Object.keys(deltaIds[k] || {}).length : sizes[k])); });
      Object.keys(liveGone).forEach(function (t) { took(t, Math.max(1, liveGone[t].size)); });
    }
    function beatStart() {
      if (beatTimer) return;
      beatTimer = setInterval(heartbeat, 60000);
      if (typeof document !== 'undefined') document.addEventListener('visibilitychange', function () { if (document.hidden) restSoon(REST_AFTER); else { wake(); heartbeat(); } });
      if (typeof window !== 'undefined') { window.addEventListener('offline', function () { cutOff = true; }); window.addEventListener('pagehide', function () { usePut(); askTell([]); }); window.addEventListener('online', heartbeat); window.addEventListener('focus', wake); window.addEventListener('pageshow', wake); }
    }

    /* ---------- a tab nobody is looking at rests (step tabs-rest, 28 Dec 2026; docs/ARCHITECTURE.md "A tab nobody is looking at rests") ----------
     * With several tabs open and none on screen, Firebase's library passes the lead from tab to tab all day, and each time every list is asked for
     * again. So a tab that has been hidden for 2 minutes, while another Church & Trellis tab is open (tabOthers), lets go of all its lists (letAllGo) and then of the connection (disableNetwork, which also
     * makes it give up the lead at once: a tab on screen takes it). On screen again it asks the same questions once more (wake) – Firebase sends
     * only what changed – while the page goes on showing what it had.
     * Letting go of the lists is what makes this safe, not only cheap. With the connection off alone, the library doesn't tell a tab that wasn't in
     * the lead that its answers have become old, and tells a tab opened meanwhile that this device's old copy is the database's own answer (both
     * seen with the real library, 13.1.0): rosterSure, dirSure and whenSure would trust lists that are hours old.
     * The person never notices: it isn't being offline (offline(), blocked() and the waiting list ask the browser, not this).
     * lines: every listener of this page (listen). again: it has not been answered by the database since the tab came back; had: its latest answer.
     * stale(): it rests, or is back and not every list has been answered yet – until then nothing may be judged by the lists (rosterSure, mailSure,
     * dirSure, isSure), saved as known (syncSave) or done by the clock (awake).
     * Never where no copy is kept on the device (a shared computer): there each tab has its own connection, so there is no lead to pass on, and
     * coming back would download every list in full. */
    var REST_AFTER = 2 * 60000, REST_QUIET = 10000, SAVE_WAIT = 20000;
    var lines = [], resting = false, netOff = false, restTimer = null, restGen = 0, usedAt = 0, uses = 0, backAt = 0, backJobs = [];
    /** Listen to a question. next(snap, still) – still is only given for the database's first answer after a rest: true when it holds just what the
     *  page has already. Then next isn't called at all, unless every is set. meta: also answers that change no record (metadata). Returns what stops it. */
    function listen(key, q, meta, next, fail, every) {
      var l = { key: key, q: q, off: null, again: false, had: null, run: 0 };
      l.start = function () {
        var run = ++l.run, back = l.again;   // after a rest always with metadata, or the database's word that nothing changed would not reach us
        var got = function (snap) {
          if (run !== l.run) return;
          var was = l.had, still = null;
          if (l.again) {
            if (fromCopy(snap) && !(snap.metadata && snap.metadata.hasPendingWrites)) return;   // this device's copy: the page shows at least that. Not so when something was saved here just now
            still = sameAnswer(was, snap); l.again = fromCopy(snap);
            if (!l.again) seen(key, snap);
          } else if (back && !meta && sameAnswer(was, snap)) { l.had = snap; return; }
          l.had = snap;
          if (still === null) next(snap); else if (!still || every) next(snap, still);
          if (still !== null) caughtUp();
        };
        var bad = function (e) { if (run !== l.run) return; l.stop(); fail(e); caughtUp(); };
        l.off = meta || back ? q.onSnapshot({ includeMetadataChanges: true }, got, bad) : q.onSnapshot(got, bad);
      };
      l.pause = function () { var off = l.off; l.run++; l.off = null; if (off) try { off(); } catch (e) {} };
      l.stop = function () { l.pause(); lines = lines.filter(function (x) { return x !== l; }); };
      lines.push(l); if (!resting) l.start();   // (asked for by a resting tab: when it is back)
      return function () { var was = l.again; l.stop(); if (was) caughtUp(); };
    }
    /** Do two answers to one question hold the same records? (The library compares by version first, so this is quick.) */
    function sameAnswer(a, b) {
      if (!a || !b) return false;
      var one = function (x, y) { return x.id === y.id && (typeof x.isEqual === 'function' ? x.isEqual(y) : canon(x.data() || null) === canon(y.data() || null)); };
      if (!a.docs || !b.docs) return !a.docs && !b.docs && !!a.exists === !!b.exists && one(a, b);
      return a.docs.length === b.docs.length && a.docs.every(function (x, i) { return one(x, b.docs[i]); });
    }
    function catching() { return lines.some(function (l) { return l.again; }); }
    /** Resting, or back and not every list has been confirmed and put together yet: nothing may be judged by the lists. */
    function stale() { return resting || !!backAt; }
    /** Every use of the database by this tab comes past here (openDb): one that rests is connected again first – a save by a timer or an upload is
     *  never held back – and lets go of the connection once it is quiet. Its lists wait for the person. */
    function used() {
      usedAt = Date.now(); uses++;
      if (netOff) connect(true);
      if (resting && !restTimer) restSoon(REST_QUIET * 2);
    }
    /** Never an error: a tab whose copy was wiped by another tab (signing out there) has a library that has stopped. */
    function connect(on) { netOff = !on; try { return (on ? fs.enableNetwork() : fs.disableNetwork()).catch(function () {}); } catch (e) { console.warn('Connection', e && e.code); return Promise.resolve(); } }
    /* Is another Church & Trellis tab of this church open in this browser? Only then is there a lead to pass on, and only then does a tab rest: on its
     * own it would gain nothing, and pay for every question again each time somebody comes back. Each tab holds a lock of its own name for as long as
     * it is open (the browser gives it back when the tab closes or crashes); nobody ever waits for one, so it keeps no tab from being frozen.
     * A browser without locks: yes, as nobody can tell. A tab that still runs a version from before this holds none, and isn't counted. */
    var TAB_KEY = here('church_trellis_tab') + ':', tabName = TAB_KEY + Date.now().toString(36) + Math.random().toString(36).slice(2), tabHeld = false;
    function tabHold() {
      if (tabHeld || typeof navigator === 'undefined' || !navigator.locks) return;
      tabHeld = true; try { navigator.locks.request(tabName, function () { return new Promise(function () {}); }).catch(function () {}); } catch (e) { /* a page that may keep nothing */ }
    }
    function tabOthers() {
      try {
        if (!navigator.locks || !navigator.locks.query) return Promise.resolve(true);
        return navigator.locks.query().then(function (q) { return (q.held || []).some(function (l) { return l.name !== tabName && l.name.indexOf(TAB_KEY) === 0; }); }, function () { return true; });
      } catch (e) { return Promise.resolve(true); }
    }
    /* Firebase's library notes for each question in localStorage that the database has answered it (firestore_targets_<key>_<number>), for the other tabs.
     * When a tab that isn't in the lead is the last to let go of a question, it leaves that note behind (13.1.0); the next tab to ask while
     * another's same question is still unanswered then gets this device's old copy as the database's answer. So the notes of questions that no
     * tab has open (firestore_clients_<key>_<tab>: activeTargetIds) are removed: when this tab has let go, and before it asks anything. The library does
     * the same when the leading tab lets go, and other tabs take no notice of it. A key with a record that can't be read is left alone. */
    function marksTidy() {
      try {
        var C = 'firestore_clients_', M = 'firestore_targets_', open = {}, odd = {}, names = Object.keys(localStorage);
        names.forEach(function (k) {
          if (k.indexOf(C) !== 0) return;
          var key = k.slice(C.length, k.lastIndexOf('_') + 1), ids = null; try { ids = JSON.parse(localStorage.getItem(k)).activeTargetIds; } catch (e) {}
          if (Array.isArray(ids)) ids.forEach(function (id) { open[key + id] = 1; }); else odd[key] = 1;
        });
        names.forEach(function (k) { var x = k.slice(M.length); if (k.indexOf(M) === 0 && !open[x] && !odd[x.slice(0, x.lastIndexOf('_') + 1)]) localStorage.removeItem(k); });
      } catch (e) { /* nothing kept here */ }
    }
    function mayRest() { return !!(fs && fs.disableNetwork && session && ready && !noCopy && !sharedComputer()); }
    function restSoon(ms) { clearTimeout(restTimer); restTimer = hiddenTab() ? setTimeout(function () { restTimer = null; restLook(); }, ms) : null; }
    /** Hidden long enough: once everything on its way has been saved, let go. Without internet nothing is waited for: what couldn't be sent waits on
     *  this device as always, and the connection is left on, so that it goes as soon as it can. */
    function restLook() {
      if (!hiddenTab() || !mayRest() || (resting && netOff)) return;   // still loading: whenLoaded asks again
      if (Date.now() - usedAt < REST_QUIET) return restSoon(REST_QUIET);   // an upload in several steps, a question on its way
      var gen = ++restGen;
      (resting ? Promise.resolve(true) : tabOthers()).then(function (others) {
        if (gen !== restGen || !hiddenTab() || !mayRest()) return;
        if (others) restNow(gen); else restSoon(REST_AFTER);   // on its own: it goes on as it is, and looks again
      });
    }
    function restNow(gen) {
      var n = uses, late = null;
      var saved = offlineNow() ? Promise.resolve(true) : Promise.race([Promise.resolve().then(function () { return fs.waitForPendingWrites(); }).then(function () { return true; }, function () { return false; }), new Promise(function (r) { late = setTimeout(function () { r(false); }, SAVE_WAIT); })]);
      saved.then(function (all) {
        clearTimeout(late);
        if (gen !== restGen || !hiddenTab() || !mayRest()) return;
        if (n !== uses || (!all && !offlineNow())) return restSoon(REST_QUIET);
        if (!resting) letAllGo();
        if (!offlineNow()) connect(false).then(marksTidy);   // once the library has let go too
        else restSoon(REST_AFTER);
      });
    }
    /** Stop listening. What the lists were judged by goes with it: each must be confirmed again by the database itself. */
    function letAllGo() {
      syncSave(); resting = true;
      answered = {}; fromServer = {}; serverSeen = {}; dirDue = null; sureEnd();
      Object.keys(liveGone).forEach(function (t) { liveGone[t].ok = false; });
      lines.forEach(function (l) { l.pause(); l.again = !!l.had; });   // one that never had an answer starts afresh
    }
    /** On screen again (or the page is needed after all): connected at once, and every question asked once more. */
    function wake() {
      if (hiddenTab()) return;
      clearTimeout(restTimer); restTimer = null; restGen++;
      if (netOff) connect(true);
      if (!resting) return;
      resting = false; backAt = Date.now(); marksTidy();
      waking = Date.now() - Math.max(beat, lastLive()) >= GAP_MS; useOpened();
      lines.slice().forEach(function (l) { try { l.start(); } catch (e) { console.warn('Not listening', e && e.code); } });
      waking = null;
      heartbeat(); caughtUp();
    }
    /** Every list has been answered since the tab came back: what waited for that is done, once. */
    function caughtUp() {
      if (resting || catching() || !backAt) return;
      setTimeout(function look() {
        if (resting || catching() || !backAt || !session || !ready) return;
        if (rebuildTimer) return setTimeout(look, 100);   // the answers are about to be put together
        backAt = 0; syncSave(); lookSoon();
        if (outbox.length) sendWaiting();   // changes made offline: the internet may have come back while every tab was hidden
        changed(); leaveOpenSoon(); if (is('admin', 'pastor') && !previewRole) mailSoon(true);
        backJobs.splice(0).forEach(function (fn) { try { fn(); } catch (e) { console.error(e); } });
      }, 0);
    }
    /** Something the app does by the clock, or because a list changed: now – or, while the tab rests or is catching up, once when it is back. */
    function awake(fn) { if (!session || !stale()) return fn(); if (backJobs.indexOf(fn) < 0) backJobs.push(fn); }
    /** The page's lists are gone (signed out, another person, "View as"): nothing rests any more. */
    function restEnd() {
      clearTimeout(restTimer); restTimer = null; restGen++; resting = false; backAt = 0; backJobs = []; lines = [];
      if (netOff) connect(true);
    }
    /** When this device last had Church & Trellis open and listening (this sign-in), to tell a cheap reopen from a full one. */
    function lastLive() {
      if (!session || sharedComputer()) return 0;
      try { return +localStorage.getItem(LIVE_KEY + session.email) || 0; } catch (x) { return 0; }
    }
    /** The database refused because the day's free allowance is used up (Firestore: resource-exhausted; over REST: 429). */
    function overQuota(e) { return !!e && (e.code === 'resource-exhausted' || e.status === 429 || /quota|resource.exhausted/i.test(e.message || '')); }
    var quotaHit = 0;
    function quotaTell() {
      if (Date.now() - quotaHit < 60000) return;
      quotaHit = Date.now();
      var msg = QUOTA_MSG.replace('{time}', quotaReset());
      errorListeners.forEach(function (fn) { try { fn(msg); } catch (x) { console.error(x); } });
    }

    function err(e, what) {
      console.error(what, e);
      if (overQuota(e)) return quotaTell();
      var msg = e && e.code === 'permission-denied' ? 'You don’t have permission to ' + what + '.' :
        e && e.code === 'unavailable' ? 'No connection – ' + what + ' will be tried again when you’re back online.' : 'Couldn’t ' + what + '. Please try again.';
      errorListeners.forEach(function (fn) { try { fn(msg); } catch (x) { console.error(x); } });
    }
    function clean(o) { var c = copy(o); if (c) delete c.id; return c; }
    function doc(path) { return fs.doc(path); }
    /** answer: true – the promise is refused too when the database refuses (Store.setSettings); otherwise the person is told and it is kept. */
    function write(path, data, answer) { if (offlineNow()) return outRides(path) ? queue(path, data) : outNo(answer); lastWrite = Date.now(); local[path] = clean(data); if (path.indexOf('assignments/') === 0) delete rp.gone[path.slice(12)]; return setDoc(path, clean(data)).catch(function (e) { delete local[path]; err(e, 'save this'); if (answer === true) throw e; }); }
    /** Save one record. A message for other people takes its queue note with it (pushQueue/{its id}: who it went to, no words; js/push.js queueNote), in the same
     *  write, while the church has notifications on – so the robot hears of a message exactly when it is in the database, also one that waited
     *  offline. A note the database refuses (older rules) never holds the message up: then the message goes alone. */
    function setDoc(path, d) {
      var alone = function () { return doc(path).set(stamped(path, d)); }, q = queueOf(path, d); if (!q) return alone();
      var b = fs.batch(); b.set(doc(path), stamped(path, d)); queueIn(b, path, q); stats.writes++;
      return b.commit().catch(function (e) { if (e && e.code === 'permission-denied') return alone(); throw e; });
    }
    function queueOf(path, d) { return /^messages\/[^/]+$/.test(path) && d && typeof Push !== 'undefined' ? Push.queueNote(d, settings()) : null; }   // js/push.js not loaded (an older page with this file): the message goes as it always did
    function queueIn(b, path, q) { b.set(doc('pushQueue/' + path.split('/')[1]), { to: q.to, due: q.due, at: serverTime() }); }
    /** A write that may be refused without anyone being told (a Petty cash message already sent, a name already there): it is
     *  only kept on this device once the database has it. Never waits offline. */
    function quietWrite(path, data) {
      if (offlineNow()) return Promise.resolve(false);
      lastWrite = Date.now(); stats.writes++;
      return setDoc(path, clean(data)).then(function () { local[path] = clean(data); return true; }, function (e) { console.warn('Not sent: ' + path.split('/')[0], e && e.code); return false; });
    }
    /** A department leader's message (Store.leaderWrite): in a transaction with nothing to read, so it goes straight to the database or not at all
     *  (an ordinary write could wait in the library's own queue here), its queue note in the same write (setDoc says when the message goes alone).
     *  Resolves 'sent', 'no' (refused: an answer, told to nobody) or 'failed' (no answer came). A try whose answer was lost may have arrived: a
     *  refusal after one is looked into, as a message that is there can't be written again. */
    var ledDoubt = {};
    function leadSend(path, data) {
      if (offlineNow()) return Promise.resolve('failed');
      var d = clean(data), q = queueOf(path, d), denied = function (e) { return !!e && e.code === 'permission-denied'; };
      var go = function (note) { var n = 0; stats.writes++; return fs.runTransaction(function (tx) { if (++n > 1) ledDoubt[path] = true; tx.set(doc(path), stamped(path, d)); if (note) queueIn(tx, path, q); return Promise.resolve(); }); };
      lastWrite = Date.now();
      return go(!!q).catch(function (e) { if (q && denied(e)) return go(false); throw e; }).then(function () { return 'sent'; }, function (e) {
        if (!denied(e)) { ledDoubt[path] = true; console.warn('Not sent: a message', e && e.code); return 'failed'; }
        return ledDoubt[path] ? doc(path).get({ source: 'server' }).then(function (s) { return s.exists ? 'sent' : 'no'; }, function (x) { return denied(x) ? 'no' : 'failed'; }) : 'no';
      }).then(function (said) { if (said === 'sent') local[path] = d; if (said !== 'failed') delete ledDoubt[path]; return said; });
    }
    /** Change only some fields of a document (for someone allowed to change only those, e.g. the Senior Pastor choosing librarians). */

    function patch(path, data) { if (offlineNow()) return outNo(); lastWrite = Date.now(); return doc(path).update(clean(data)).catch(function (e) { err(e, 'save this'); }); }
    /** A service's plan only (Store.planSave): refused, the promise says so and the page tells the person. */
    function planSave(id, boxes) {
      var path = 'services/' + id, set = {}; lastWrite = Date.now(); stats.writes++;
      Object.keys(boxes).forEach(function (k) { set[k] = boxes[k] === null ? fvDel() : boxes[k]; });
      return doc(path).update(stamped(path, set)).then(function () { delete local[path]; }, function (e) { if (overQuota(e)) quotaTell(); throw e; });
    }
    function syncCouncilPreviewMembers(ids) {
      if (!session || previewRole || offlineNow() || !is('admin', 'pastor')) return Promise.resolve();
      var councilIds = {};
      (db.leaderBodies || []).forEach(function (b) {
        if (/council/i.test(b.name || '')) (b.memberIds || []).forEach(function (pid) { councilIds[pid] = councilIds[pid] || b.id; });
      });
      function sync(pid) {
        if (!pid) return Promise.resolve();
        // The rules check the person really is in that Council (bodyId)
        return councilIds[pid] ? write('archivePreviewMembers/' + pid, { personId: pid, bodyId: councilIds[pid] }) :
          (local['archivePreviewMembers/' + pid] === null ? Promise.resolve() : del('archivePreviewMembers/' + pid));
      }
      if (ids) {
        var unique = ids.filter(function (pid, i) { return pid && ids.indexOf(pid) === i; });
        return Promise.all(unique.map(sync));
      }
      if (!is('admin')) return Promise.resolve();
      return fs.collection('archivePreviewMembers').get().then(function (snap) {
        var existing = {};
        snap.docs.forEach(function (d) { existing[d.id] = (d.data() || {}).bodyId || true; });
        // Missing entries, and older ones without the Council's id, are (re)written
        var wanted = Object.keys(councilIds), jobs = wanted.filter(function (pid) { return existing[pid] !== councilIds[pid]; }).map(sync);
        Object.keys(existing).forEach(function (pid) { if (!councilIds[pid]) jobs.push(del('archivePreviewMembers/' + pid)); });
        return Promise.all(jobs);
      }).catch(function (e) { err(e, 'update Council preview access'); });
    }
    function clearLegacyBrochure() {
      var patch = {}; patch.brochures = fb.firestore.FieldValue.delete();
      return doc('settings/church').update(patch).catch(function (e) { err(e, 'move the brochure wording to its private settings'); });
    }
    function migrateBrochure(value) {
      return doc('brochures/church').set(clean(value)).then(clearLegacyBrochure, function (e) { err(e, 'move the brochure wording to its private settings'); });
    }
    /* ---------- rosters: drafts, publishing, team leaders (see the shared part above) ---------- */
    function rosterer() { return !!session && !previewRole && (is('admin', 'rosters') || may('rosters')); }
    /** Many turns, a few fields each, in batches; keeps _at so other devices fetch only these. */
    /** fields: the same for every turn, or a function (id) → that turn's own fields. */
    function patchTurns(ids, fields) {
      var left = ids.slice(), of = function (id) { return typeof fields === 'function' ? fields(id) : fields; }, step = function () {
        var part = left.splice(0, 400); if (!part.length) return Promise.resolve();
        var b = fs.batch(); part.forEach(function (id) { b.update(doc('assignments/' + id), stamped('assignments/' + id, of(id))); });
        lastWrite = Date.now(); stats.writes += part.length;
        return b.commit().then(function () { part.forEach(function (id) { var p = 'assignments/' + id; if (local[p]) local[p] = Object.assign({}, local[p], of(id)); }); return step(); });
      };
      return step();
    }
    /** Every turn that has no state, as the database holds them now, becomes published – and every turn on a service from today on gets
     *  its month and team if it lacks them (fill: Store's prepareFill, RosterCore.prepareFields; one write for each turn that changes);
     *  then drafts are switched on; then once more, for a turn an older app may have added meanwhile (after the switch the rules refuse
     *  turns without a state).
     *  The second full read stays (looked at 8 Dec 2026). A turn left without a state vanishes from its volunteer's list, and nothing
     *  cheaper is sure to find one: Firestore can't ask for records that lack a box; asking for what changed since the first read
     *  needs _at, which older apps don't write (firestore.rules okAt allows that); updatedAt is the phone's own clock; and this
     *  version of the Firebase library can't ask the database to count. */
    /** newOnly: only for a church with no turns at all (Store.startDrafts) – the first look finds one, and nothing is changed. */
    function backfillTurns(fill, newOnly) {
      var n = 0, looked = false, pass = function () {
        return fs.collection('assignments').get({ source: 'server' }).then(function (snap) {
          took('assignments', size(snap));
          if (newOnly && !looked && snap.docs.length) throw new Error('This church has scheduled positions');
          looked = true;
          var want = {};
          snap.docs.forEach(function (d) { var f = fill ? fill(Object.assign({ id: d.id }, d.data() || {})) : (!(d.data() || {}).state ? { state: 'published' } : {}); if (Object.keys(f).length) want[d.id] = f; });
          var ids = Object.keys(want);
          n += ids.length; return patchTurns(ids, function (id) { return want[id]; });
        });
      };
      var swaps = function () {   // an ask to take someone's place carries a copy of the turn
        return fs.collection('serveSwaps').where('status', '==', 'asked').get({ source: 'server' }).then(function (snap) {
          var b = fs.batch(), any = false;
          snap.docs.forEach(function (d) { var t = (d.data() || {}).turn; if (t && !t.state) { any = true; b.update(doc('serveSwaps/' + d.id), { turn: Object.assign({}, t, { state: 'published' }) }); } });
          return any ? b.commit() : null;
        });
      };
      return pass().then(swaps).then(function () { return rosterSwitch({ draftsOn: true }, true); }).then(pass).then(function () { return n; });
    }
    function rosterSwitch(fields, strict) {
      lastWrite = Date.now(); stats.writes++;
      return doc('rosterConfig/main').set(fields, { merge: true }).catch(function (e) { err(e, 'save this'); if (strict) throw e; });
    }
    function publishTurns(ids) { return patchTurns(ids, { state: 'published', askedAt: Date.now() }).catch(function (e) { err(e, 'publish the roster'); throw e; }); }   // askedAt: for the 7-day reminder
    /* ---------- roster reminders (see the shared part: reminders, setRemindPrefs, syncRemindCopy) ---------- */
    function remindOffice() { return !!session && !previewRole && is('admin', 'pastor', 'rosters'); }
    /** Someone's choices, merged (an agreement or its withdrawal carries the server's time: firestore.rules smsOn, smsOff). */
    function remindPrefsSave(pid, fields) {
      var d = copy(fields); ['smsAt', 'smsOffAt'].forEach(function (k) { if (d[k] !== undefined) d[k] = serverTime(); });
      lastWrite = Date.now(); stats.writes++;
      return doc('remindPrefs/' + pid).set(d, { merge: true }).catch(function (e) { err(e, 'save this'); throw e; });
    }
    /** The robot's copy of one address (merged, so its pointer stays), or deleted (null). Quiet when refused – a copy that doesn't match
     *  People exactly as the database has it now is refused by the rules, and is simply written again next time. */
    function remindCopy(pid, fields) {
      lastWrite = Date.now(); stats.writes++;
      var ref = doc('remindTo/' + pid);
      return (fields ? ref.set(fields, { merge: true }) : ref.delete()).catch(function (e) { console.warn('reminder copy', e && (e.code || e.message)); throw e; });
    }
    /* ---------- phone notifications (see the shared part: pushMine, pushSave…; js/push.js) ---------- */
    /** A person's own record: one read. seenMs: when their app last noted a message arriving. */
    function pushGet(pid) {
      return doc('pushTo/' + pid).get().then(function (s) { took('pushTo', 1); var d = s.exists ? s.data() : null; if (d) d.seenMs = Remind.msOf(d.seen); return d; });
    }
    /** One change, laid on the record as the database has it now (two devices of one person don't undo each other): one read, and one write when
     *  something is different. Resolves { was, now, wrote, gone }. gone: there is no record and the person's own card says that they have left or died, so no
     *  device is saved for them. Their record went when that was recorded, and the phone of someone who shares their sign-in, renewed once a month,
     *  must not bring it back. Looked at only when a device is added and there is no record (one read more, when notifications are switched on).
     *  Left or died is what firestore.rules (pushTo: left) and Remind.gone call it, as far as the card says: active false, or the category Deceased or
     *  Former member (the Category box, Change selected and an import can set the category and leave active as it was). */
    function pushSet(pid, c) {
      var ref = doc('pushTo/' + pid), out = null, looked = 0; lastWrite = Date.now();
      return fs.runTransaction(function (tx) {
        return tx.get(ref).then(function (s) {
          if (s.exists || !c.add) return s;
          looked = 1; return tx.get(doc('people/' + pid)).then(function (p) { var x = p.exists ? p.data() : {}; return x.active === false || x.category === 'Deceased' || x.category === 'Former member' ? null : s; });
        }).then(function (s) {
          if (!s) { out = { was: { subs: [] }, now: { subs: [] }, wrote: false, gone: true }; return; }
          var was = s.exists ? s.data() : { subs: [] }, up = Push.change(was, c); was.seenMs = Remind.msOf(was.seen);
          out = { was: was, now: up ? Object.assign({}, was, up) : was, wrote: !!up };
          if (up) tx.set(ref, Object.assign({}, up, { updatedAt: now(), _at: serverTime() }), { merge: true });
        });
      }).then(function () { took('pushTo', 1); if (looked) took('people', 1); if (out.wrote) stats.writes++; return out; });
    }
    /** Offline: the change itself waits (never the record), and is laid on the record as it is then. */
    function pushQueue(pid, c) {
      var path = 'pushTo/' + pid;
      outChange(function (l) {
        var had = Offline.find(l, path);
        return Offline.replace(l, { path: path, push: Push.join(had && had.push, c), at: (had && had.at) || now(), tries: 0, id: uid('w') });
      }, true);
      return Promise.resolve(null);
    }
    function pushSend(x) {
      return pushSet(x.path.split('/')[1], x.push).then(function (o) {
        outSent(x);
        pushTold(x.path.split('/')[1], o.was, o.now);
        return true;
      }, function (e) { return refused(x, e); });
    }
    function pushSeen(pid) {
      stats.writes++;
      return doc('pushTo/' + pid).update({ seen: serverTime(), _at: serverTime() }).catch(function (e) { console.warn('seen', e && e.code); });
    }
    function pushDelete(pid) { stats.writes++; return doc('pushTo/' + pid).delete().catch(function (e) { console.warn('notifications', e && e.code); }); }
    /** Create each of these months unless the database has a record for it already (Store.makeMonths): this version of the Firebase library
     *  can't say "only if it isn't there" in a plain write, so a transaction looks first – one read a month. Resolves the ids made. */
    function openMonths(list) {
      var made = [];
      return list.reduce(function (before, p) {
        return before.then(function () {
          var path = 'rosterPeriods/' + p.id, isNew = false; lastWrite = Date.now();
          return fs.runTransaction(function (tx) {
            isNew = false;   // a transaction may be tried more than once
            return tx.get(doc(path)).then(function (s) { if (s.exists) return; isNew = true; tx.set(doc(path), clean(p)); });
          }).then(function () { took('rosterPeriods', 1); if (!isNew) return; stats.writes++; local[path] = clean(p); made.push(p.id); });
        });
      }, Promise.resolve()).then(function () { return made; }, function (e) { if (made.length) { console.warn('Not every month was opened', e && e.code); return made; } throw e; });
    }
    /** Is nothing scheduled in this month, as the database has it now? (one read) */
    function monthEmpty(ym) {
      return fs.collection('assignments').where('periodId', '==', ym).limit(1).get({ source: 'server' }).then(function (snap) { took('assignments', 1); return !snap.docs.length; });
    }
    /** Does this phone hold the turns and the months (a leader's come a moment after the rest: extras())? */
    function monthsHeld() { return ready && !quotaLoad && leaderHeld() && !!(raw['rosterPeriods:lead'] || raw.rosterPeriods); }
    /** Only this team's mark changes (two leaders at once don't undo each other). */
    function markTeam(ym, teamId, state) {
      var t = {}; t[teamId] = state; lastWrite = Date.now(); stats.writes++;
      return doc('rosterPeriods/' + ym).set({ teams: t, lastTeam: teamId, updatedAt: now() }, { merge: true }).catch(function (e) { err(e, 'mark the team'); throw e; });
    }
    /** A team whose leaders change (or a led team that goes) is saved together with rosterConfig/leaders – the rules insist on it.
     *  Only this team's line there is touched. null: nothing about its leaders changes, so it is saved as any other record.
     *  plain: what a Pastor without the roster tick saves if the database refuses since when someone leads (leadSince; the rules from before it was
     *  theirs to write – the app is published some minutes before its rules, in a church's own copy perhaps longer): the same choice with that left
     *  as it was. The person is told nothing unless that is refused too. */
    function putTeam(id, team) {
      var path = 'teams/' + id, was = known(path), before = ((was || {}).leaderIds || []), after = ((team || {}).leaderIds || []);
      var plain = null; if (team && was && !rosterer() && !same(was.leadSince, team.leadSince)) { plain = copy(team); if (was.leadSince) plain.leadSince = copy(was.leadSince); else delete plain.leadSince; }
      if (same(before, after) && !plain) return null;
      var b = fs.batch(), by = {}; by[id] = after.length ? after.join(' ') : fb.firestore.FieldValue.delete();
      if (team) b.set(doc(path), stamped(path, clean(team))); else b.delete(doc(path));
      if (!team && stamps(path)) b.set(doc(GONE_TIER.teams + '/teams~' + id), { c: 'teams', id: id, _at: serverTime() });
      if (!same(before, after)) b.set(rosterLeadersRef(), { by: by, lastTeam: id }, { merge: true });   // lastTeam: the one team this is about (firestore.rules okLeaders)
      lastWrite = Date.now(); local[path] = team ? clean(team) : null;
      var out = team ? null : takeOut(path);
      return b.commit().then(function () { if (out) out.done(); }, function (e) {
        delete local[path]; if (out) out.back();
        if (plain && e && e.code === 'permission-denied') return putTeam(id, plain) || write(path, plain);
        err(e, 'save this');
      });
    }
    function rosterLeadersRef() { return doc('rosterConfig/leaders'); }
    /** A team and its department's names in one write (saveLineup, removeLineup, answerLineupAsk): g – the team to save (or null);
     *  depts – [{ id, data: { lineupNames, lineupLeads } }]; drop – paths to delete (a team leaves its note for other devices). */
    function lineupWrite(g, depts, drop) {
      var b = fs.batch(), sets = {};
      if (g) { var p = 'groups/' + g.id; sets[p] = clean(g); b.set(doc(p), stamped(p, clean(g))); }
      (depts || []).forEach(function (x) { var p = 'teams/' + x.id; b.update(doc(p), stamped(p, clean(x.data))); });
      (drop || []).forEach(function (p) {
        var c = p.split('/');
        b.delete(doc(p));
        if (stamps(p) && known(p) !== null) b.set(doc(GONE_TIER[c[0]] + '/' + c[0] + '~' + c[1]), { c: c[0], id: c[1], _at: serverTime() });
      });
      lastWrite = Date.now(); stats.writes += (g ? 1 : 0) + (depts || []).length + (drop || []).length;
      return b.commit().then(function () {
        Object.keys(sets).forEach(function (p) { local[p] = sets[p]; });
        (drop || []).forEach(function (p) { local[p] = null; takeOut(p).done(); });
        (depts || []).forEach(function (x) { var p = 'teams/' + x.id; if (local[p]) local[p] = Object.assign({}, local[p], clean(x.data)); });
      }, function (e) { err(e, 'save this'); throw e; });
    }
    /* ---------- Keep apart groups, private requests and leaving a serving group (see the shared part above) ---------- */
    /** Save these apart records and delete these paths (one in groups leaves its note for other devices), in one write. */
    function apartWrite(list, drop) {
      var b = fs.batch();
      list.forEach(function (x) { b.set(doc('apart/' + x.id), clean(x)); });
      drop.forEach(function (p) { b.delete(doc(p)); if (stamps(p) && known(p) !== null) b.set(doc('gone/groups~' + p.split('/')[1]), goneOf(p)); });
      lastWrite = Date.now(); stats.writes += list.length + drop.length;
      return b.commit().then(function () { drop.forEach(offGroups); }, function (e) { err(e, 'save this'); rebuildSoon(true); throw e; });
    }
    function goneOf(p) { return { c: 'groups', id: p.split('/')[1], _at: serverTime() }; }
    /** A group this device has just deleted leaves its copy at once: a list opened from "only what changed" isn't told of one that was old. */
    function offGroups(p) { var id = p.split('/'); if (id[0] === 'groups') { local[p] = null; takeOut(p).done(); if (raw.groups) delete raw.groups[id[1]]; } }
    /** The move of each of these groups (Store.moveApart): read as the database has it, copied and deleted in one write – or left alone
     *  when it is gone already, or refused. Resolves how many moved. */
    function apartMove(ids) {
      var n = 0;
      return ids.reduce(function (before, id) {
        return before.then(function () {
          var p = 'groups/' + id, got = null, there = true; lastWrite = Date.now();
          return fs.runTransaction(function (tx) {
            got = null; there = true;   // a transaction may be tried more than once
            return tx.get(doc(p)).then(function (s) {
              var d = s.exists ? s.data() || {} : null; there = !!d; if (!d || d.kind !== 'apart') return;
              got = { kind: 'apart', name: d.name || '', memberIds: d.memberIds || [], note: d.note || '', createdAt: d.createdAt || now(), updatedAt: now() };
              tx.set(doc('apart/' + id), got); tx.delete(doc(p)); if (stampOn) tx.set(doc('gone/groups~' + id), goneOf(p));
            });
          }).then(function () {
            took('groups', 1); if (there && !got) return;
            if (got) { n++; stats.writes += 2; (raw.apart = raw.apart || {})[id] = got; }
            offGroups(p);
          }, function (e) { console.warn('Keep apart group not moved yet', e && e.code); });
        });
      }, Promise.resolve()).then(function () { if (ids.length && ready) { rebuild(); remoteChanged(); changed(); } return n; });
    }
    /** Administrators: the Version history entries of Keep apart groups, wherever they now are – one question about groups' versions (90 days
     *  of them at most), and a delete for each found. An entry about one change may not say what kind of group it was: another of the same group does. */
    function apartHistory() {
      return fs.collection('history').where('c', '==', 'groups').get().then(function (snap) {
        took('history', size(snap));
        var isOne = {}, rows = snap.docs.map(function (d) { var o = d.data() || {}; return { id: d.id, rid: o.rid, apart: (o.before || {}).kind === 'apart' || (o.after || {}).kind === 'apart' }; });
        Object.keys(raw.apart || {}).forEach(function (id) { isOne[id] = 1; }); rows.forEach(function (r) { if (r.apart) isOne[r.rid] = 1; });
        var gone = rows.filter(function (r) { return isOne[r.rid]; }); stats.writes += gone.length;
        return Promise.all(gone.map(function (r) { return doc('history/' + r.id).delete(); })).then(function () { return gone.length; });
      });
    }
    /** A private request, sent in a transaction with nothing to read: a transaction goes straight to the database, while an ordinary write is
     *  first noted in the database's own copy on this device (IndexedDB) – and nothing about a request may stay here. A second try that is
     *  refused means the first one arrived though its answer was lost. */
    function apartAsk(id, data) {
      var tries = 0; lastWrite = Date.now(); stats.writes++;
      return fs.runTransaction(function (tx) { tries++; tx.set(doc('apart/' + id), data); return Promise.resolve(); })
        .catch(function (e) { if (tries > 1 && e && e.code === 'permission-denied') return; console.warn('Private request not sent', e && e.code); throw e; });
    }
    /** Answer a request (Store.answerApart): the group, if any, made and the request deleted in one write. False when it was answered already. */
    function apartAnswer(id, g) {
      var there = false; lastWrite = Date.now();
      return fs.runTransaction(function (tx) {
        there = false;
        return tx.get(doc('apart/' + id)).then(function (s) { there = s.exists; if (!there) return; if (g) tx.set(doc('apart/' + g.id), clean(g)); tx.delete(doc('apart/' + id)); });
      }).then(function () { took('apart', 1); stats.writes += there ? (g ? 2 : 1) : 0; if (raw.apart) { delete raw.apart[id]; if (there && g) raw.apart[g.id] = clean(g); } return there; }, function (e) { err(e, 'save this'); throw e; });
    }
    /** Leave a together group (Store.leaveGroup): from its people as the database has them now, one person out, or the group deleted when
     *  fewer than two would be left. Resolves { gone, data }. */
    function groupLeave(id, pid) {
      var p = 'groups/' + id, out = null, go = function (note) {
        return fs.runTransaction(function (tx) {
          return tx.get(doc(p)).then(function (s) {
            var d = s.exists ? s.data() || {} : null, was = (d && d.memberIds) || [], left = was.filter(function (m) { return m !== pid; });
            out = { gone: !d || left.length < 2, data: d && Object.assign({}, d, { memberIds: left }) };
            if (!d || left.length === was.length) return;
            if (!out.gone) return void tx.update(doc(p), stamped(p, { memberIds: left, updatedAt: now() }));
            tx.delete(doc(p)); if (note) tx.set(doc('gone/groups~' + id), goneOf(p));
          });
        });
      };
      lastWrite = Date.now();
      return go(stampOn).catch(function (e) { if (stampOn && out && out.gone && e && e.code === 'permission-denied') return go(false); throw e; }).then(function () {
        took('groups', 1); stats.writes++; if (out.data) delete out.data._at;
        if (out.gone) offGroups(p); else { local[p] = clean(out.data); if (raw.groups && raw.groups[id]) raw.groups[id] = clean(out.data); }
        return out;
      }, function (e) { err(e, 'save this'); throw e; });
    }
    /** Two (or a few) whole records of one collection saved together in one write (Store.setConflict: both positions of a conflict). */
    function pairWrite(c, list) {
      var b = fs.batch(), sets = {};
      list.forEach(function (o) { var p = c + '/' + o.id; sets[p] = clean(o); b.set(doc(p), stamped(p, clean(o))); });
      lastWrite = Date.now(); stats.writes += list.length;
      return b.commit().then(function () { Object.keys(sets).forEach(function (p) { local[p] = sets[p]; }); }, function (e) { err(e, 'save this'); throw e; });
    }
    /** Several new scheduled positions (putLineupOn): the church office in one write; a department's leader one write each, so each is
     *  checked alone as today and none comes near Firestore's limits for one request (teams-design.md 7.2). If any of a leader's writes is
     *  refused, the ones that were saved are taken off again, so no half team is left on the date, and it rejects with a plain message.
     *  If taking them off fails too, the error carries left: the ids still on the roster (this phone's list keeps them; putLineupOn). */
    function turnsWrite(turns) {
      if (!rosterer()) {
        var saved = [];
        return Promise.all(turns.map(function (t) {
          var p = 'assignments/' + t.id; lastWrite = Date.now(); stats.writes++;
          return doc(p).set(stamped(p, clean(t))).then(function () { local[p] = clean(t); saved.push(t.id); }, function (e) { return { refused: e }; });
        })).then(function (res) {
          var bad = res.filter(function (r) { return r && r.refused; })[0];
          if (!bad) return;
          err(bad.refused, 'save this');
          return Promise.all(saved.map(function (id) { return dropTurns([id]).then(function () { return ''; }, function () { return id; }); })).then(function (still) {
            var left = still.filter(Boolean), e = new Error(left.length
              ? 'Only part of the team could be put on, and ' + left.length + ' of them couldn’t be taken off again. Please check this service.'
              : 'The whole team couldn’t be put on, so none of it was. Please try again.');
            e.left = left; e.code = bad.refused && bad.refused.code; throw e;
          });
        });
      }
      var b = fs.batch();
      turns.forEach(function (t) { var p = 'assignments/' + t.id; b.set(doc(p), stamped(p, clean(t))); });
      lastWrite = Date.now(); stats.writes += turns.length;
      return b.commit().then(function () { turns.forEach(function (t) { local['assignments/' + t.id] = clean(t); }); }, function (e) { err(e, 'save this'); throw e; });
    }
    /** Someone's offer becomes their place on the team, in one write (acceptJoin). */
    function joinTeam(k, offerId) {
      var p = 'skills/' + k.id, q = 'serveOffers/' + offerId, b = fs.batch();
      b.set(doc(p), stamped(p, clean(k))); b.delete(doc(q));
      lastWrite = Date.now(); stats.writes += 2;
      return b.commit().then(function () { local[p] = clean(k); local[q] = null; });
    }
    /* ---------- a person's own serving record (serveChange, takeBreak, stopServing, joinServing) ----------
     * Only the boxes a person may change are sent (firestore.rules ownChange), so a copy on this phone that is a little old never undoes what
     * the church office changed meanwhile. Requests are sent one write each: each is checked alone, well inside Firestore's limits. */
    function serveOwn(k, dropIds) {
      var b = fs.batch(), p = k && 'skills/' + k.id;
      if (k) {
        var f = { frequency: k.frequency, times: k.times, updatedAt: k.updatedAt };
        ['at', 'pause'].forEach(function (x) { f[x] = k[x] || fvDel(); });
        b.update(doc(p), stamped(p, f));
      }
      dropIds.forEach(function (id) { b.delete(doc('serveOffers/' + id)); });
      lastWrite = Date.now(); stats.writes += (k ? 1 : 0) + dropIds.length;
      return b.commit().then(function () { if (k) local[p] = clean(k); dropIds.forEach(function (id) { local['serveOffers/' + id] = null; }); });
    }
    function serveAsk(o, dropIds) {
      var b = fs.batch(), p = 'serveOffers/' + o.id;
      dropIds.forEach(function (id) { b.delete(doc('serveOffers/' + id)); }); b.set(doc(p), clean(o));
      lastWrite = Date.now(); stats.writes += 1 + dropIds.length;
      return b.commit().then(function () { local[p] = clean(o); dropIds.forEach(function (id) { local['serveOffers/' + id] = null; }); });
    }
    function serveJoin(k, dropIds) {
      var b = fs.batch(), p = 'skills/' + k.id;
      b.set(doc(p), stamped(p, clean(k))); dropIds.forEach(function (id) { b.delete(doc('serveOffers/' + id)); });
      lastWrite = Date.now(); stats.writes += 1 + dropIds.length;
      return b.commit().then(function () { local[p] = clean(k); dropIds.forEach(function (id) { local['serveOffers/' + id] = null; }); });
    }
    /* Two people swap dates (Store.swapAsk, swapYes, swapNo, swapBack). Each is refused as the database refuses it: the shared part says so. */
    function swapDone(p, n) { lastWrite = Date.now(); stats.writes += n; return p.catch(function (e) { if (overQuota(e)) quotaTell(); throw e; }); }
    function swapAsk(q) { var p = 'serveSwaps/' + q.id; return swapDone(doc(p).set(clean(q)), 1).then(function () { local[p] = clean(q); }); }
    function swapNo(q, who, t) { var p = 'serveSwaps/' + q.id; return swapDone(doc(p).update({ nos: [who], updatedAt: t }), 1).then(function () { delete local[p]; }); }
    /** The yes: the asker's place, the other place and the request, in one write (firestore.rules trades looks at all three). q: as it becomes. */
    function swapYes(q, t) {
      var b = fs.batch(), x = 'assignments/' + q.id, y = 'assignments/' + q.swap, s = 'serveSwaps/' + q.id;
      b.update(doc(x), stamped(x, { personId: q.toId, status: 'accepted', updatedAt: t }));
      b.update(doc(y), stamped(y, { personId: q.fromId, status: 'accepted', swapped: q.id, updatedAt: t }));
      b.update(doc(s), { status: 'taken', toId: q.toId, toName: q.toName, updatedAt: t });
      return swapDone(b.commit(), 3).then(function () { [x, y, s].forEach(function (p) { delete local[p]; }); });
    }
    /** A request goes only while the database itself says it is the one meant and still waits – never one answered a moment ago. check.still: also
     *  only when, with both places as the database has them, it no longer stands; check.skill: only when the database holds no record of this
     *  person in that position. Resolves true when it went. One read, or three (still), and their records in positions (skill). */
    function swapBack(q, check) {
      var p = 'serveSwaps/' + q.id, went = false;
      var first = check.skill ? fs.collection('skills').where('personId', '==', q.fromId).get({ source: 'server' }).then(function (l) { took('skills', size(l)); return !l.docs.some(function (k) { return (k.data() || {}).positionId === check.skill; }); }) : Promise.resolve(true);
      return first.then(function (go) {
        if (!go) return false;
        return swapDone(fs.runTransaction(function (tx) {
          went = false;
          return tx.get(doc(p)).then(function (s) {
            took('serveSwaps', 1);
            var d = s.exists ? s.data() || {} : {}; if (!swapWaits(d) || d.swap !== q.swap || swapTo(d) !== swapTo(q) || d.untilMs !== q.untilMs) return null;
            return check.still ? Promise.all([q.id, q.swap].map(function (id) { return tx.get(doc('assignments/' + id)); })) : [];
          }).then(function (l) {
            if (!l) return;
            if (check.still) { took('assignments', l.length); if (check.still(l.map(function (s, i) { return s.exists ? Object.assign({}, s.data(), { id: i ? q.swap : q.id }) : null; }).filter(Boolean))) return; }
            went = true; tx.delete(doc(p));
          });
        }), 1).then(function () { if (went) local[p] = null; return went; }, function (e) { if (e && e.code === 'permission-denied') return false; throw e; });   // gone already: a record that isn't there can't be read
      });
    }
    /** May the app take back a request by itself now? Not while the page is still being filled, or shows a kept copy only. */
    function swapSure() { return !!session && ready && !stale() && !quotaLoad && !offlineNow() && !rebuildTimer; }
    /** Stopping: each record with its note for other devices (delDoc) – the last of them in one write with the record of the stop, which tells the
     *  church office, so neither is ever there without the other – then the requests about it (not needed for the stop to stand). */
    function serveStop(ids, dropIds, stop) {
      lastWrite = Date.now(); stats.writes += ids.length + dropIds.length + 1;
      var off = function (id, also) { var p = 'skills/' + id; return delDoc(p, true, undefined, also).then(function () { local[p] = null; }); }, at = 'serveOffers/' + stop.id;
      return Promise.all(ids.slice(1).map(function (id) { return off(id); })).then(function () {
        return off(ids[0], function (w) { w.set(doc(at), clean(stop)); });
      }).then(function () {
        local[at] = clean(stop);
        if (!dropIds.length) return;
        var b = fs.batch(); dropIds.forEach(function (id) { b.delete(doc('serveOffers/' + id)); });
        return b.commit().then(function () { dropIds.forEach(function (id) { local['serveOffers/' + id] = null; }); }, function (e) { console.warn('Requests not removed', e && e.code); });
      });
    }
    /** Records of a stop that are over (Store.dropStops): one delete each, and never an error on the screen. */
    function dropStops(ids) {
      if (offlineNow()) return;
      lastWrite = Date.now(); stats.writes += ids.length;
      ids.forEach(function (id) { var p = 'serveOffers/' + id; local[p] = null; doc(p).delete().catch(function (e) { delete local[p]; console.warn('stop', e && e.code); }); });
    }
    /** Draft places that no longer match (Store.clearDrafts), as employedCheck does it: the person's record and each place are read from the
     *  database in the transaction that takes them off, and still(record or null, place) decides from those. Five places at a time (Firestore
     *  allows a transaction 20 look-ups by the rules, and each place's note for other devices takes two). Resolves the ids that went. */
    function clearDraftTurns(recId, ids, still) {
      var left = ids.slice(), done = [], step = function () {
        var part = left.splice(0, 5), gone = []; if (!part.length) return Promise.resolve(done);
        lastWrite = Date.now();
        return fs.runTransaction(function (tx) {
          gone = [];   // a transaction may be tried more than once
          return Promise.all([tx.get(doc('skills/' + recId))].concat(part.map(function (id) { return tx.get(doc('assignments/' + id)); }))).then(function (snaps) {
            took('skills', 1); took('assignments', part.length);
            var rec = snaps[0].exists ? Object.assign({}, snaps[0].data(), { id: recId }) : null;
            part.forEach(function (id, i) {
              var a = snaps[i + 1].exists ? Object.assign({}, snaps[i + 1].data(), { id: id }) : null, p = 'assignments/' + id;
              if (!a || !still(rec, a)) return;
              tx.delete(doc(p)); if (stamps(p)) tx.set(doc(GONE_TIER.assignments + '/assignments~' + id), { c: 'assignments', id: id, _at: serverTime() });
              gone.push(id);
            });
          });
        }).then(function () { stats.writes += gone.length; gone.forEach(function (id) { local['assignments/' + id] = null; takeOut('assignments/' + id).done(); done.push(id); }); return step(); });
      };
      return step();
    }
    /** Have the lists that clearing judges by been answered by the database itself, every one, and does that still stand? (follow) */
    function rosterSure() { return rosterer() && ready && !stale() && !quotaLoad && !offlineNow() && Object.keys(SURE).every(function (k) { return fromServer[k] === true; }); }
    /** …and each month's state and the roster's settings too: what opening a month is judged by (Store.openDue, startDrafts). */
    function monthsSure() { return rosterSure() && Object.keys(MONTHS).every(function (k) { return fromServer[k] === true; }); }
    /** Delete these turns, each with its note for other devices; rejects if any is refused or fails (removeServices). */
    function dropTurns(ids, noPage) {
      lastWrite = Date.now();
      return Promise.all(ids.map(function (id) {
        var p = 'assignments/' + id, was = known(p); local[p] = null;
        return delDoc(p, was !== null, was, null, noPage).catch(function (e) { delete local[p]; throw e; });
      }));
    }
    /** The reason that went with a "can't make it" message (there may be none, or this person may not have seen it). */
    function dropDeclineNote(id) { if (offlineNow()) return; local['declineNotes/' + id] = null; doc('declineNotes/' + id).delete().catch(function () {}); }
    /** Administrators, once a day: reasons older than 90 days are cleared. */
    function declineTidy() {
      if (previewRole || !session || !is('admin') || offlineNow()) return;
      var k = here('church_hub_pref_declineTidy'), day = now().slice(0, 10);
      try { if (localStorage.getItem(k) === day) return; localStorage.setItem(k, day); } catch (e) { /* private window */ }
      var cut = new Date(Date.now() - 90 * 864e5).toISOString().slice(0, 10);
      all('declineNotes').slice().forEach(function (n) { if ((n.createdAt || '') < cut) del('declineNotes/' + n.id); });
    }
    /** The employed mark (people/{id}.employed), put right once a session on an Administrator's or a Pastor's app. The phone's own
     *  records only pick the cards that LOOK wrong (the mark differs from what the staff details say, RosterCore.employed): they may be
     *  the older copy kept on the phone (a list's first answer usually comes from it, the database's follows), so nothing is decided or
     *  sent from them. Each card picked is checked with the database in one transaction (employedCheck): its card and staff details are
     *  read there, the mark worked out from those, and only `employed` and `_at` are sent – never the card – and nothing when the
     *  database already agrees. Quietly: no version, no Undo, no line in the log, no other record, nothing left waiting offline; a card
     *  that is gone, a refusal or no signal skips that card (tried again next session). Only once every list has arrived (a list still
     *  on its way must never clear a mark). Returns how many cards it checks (none when every card agrees). */
    var employedSwept = false;
    function employedSweep() {
      if (employedSwept || !session || previewRole || !is('admin', 'pastor') || !ready || quotaLoad || offlineNow() || typeof LeaveCore === 'undefined') return 0;
      employedSwept = true;
      var ids = [];
      all('people').forEach(function (p) {
        var card = known('people/' + p.id); if (!card || !known('details/' + p.id)) return;
        var want = RosterCore.employed(p, LeaveCore.tracksLeave);
        if (want === null || (card.employed === true) === want) return;
        ids.push(p.id);
      });
      ids.forEach(employedCheck);
      return ids.length;
    }
    /** One card the sweep picked: read people/{id} and details/{id} from the database, work out the mark from the database's staff
     *  details, and update only `employed` (true, or taken away) and `_at` when the database's card disagrees. Afterwards this phone's
     *  record carries the mark the database now has (Store.staffIds and the department lists are right at once); no card built from the
     *  phone's copy goes into `local`. Two reads, and at most one write. */
    function employedCheck(id) {
      var pref = doc('people/' + id), dref = doc('details/' + id), has = null, sent = false;
      lastWrite = Date.now();
      return fs.runTransaction(function (tx) {
        has = null; sent = false;   // a transaction may be tried more than once
        return Promise.all([tx.get(pref), tx.get(dref)]).then(function (s) {
          took('people', 1); took('details', 1);
          if (!s[0].exists || !s[1].exists) return;   // gone from the database: never made again
          var card = s[0].data() || {}, want = RosterCore.employed(Object.assign({}, s[1].data() || {}, card, { id: id }), LeaveCore.tracksLeave);
          if (want === null) return;
          has = want;
          if ((card.employed === true) === want) return;   // the database already agrees
          tx.update(pref, { employed: want ? true : fb.firestore.FieldValue.delete(), _at: serverTime() });
          sent = true;
        });
      }).then(function () {
        if (sent) stats.writes++;
        if (has === null || !session) return;
        var mark = function (o) { if (!o) return; if (has) o.employed = true; else delete o.employed; };
        mark(raw.people && raw.people[id]); mark(get('people', id));
      }, function (e) { console.warn('Employed mark not checked: ' + id, e && (e.code || e.message)); });
    }
    /** The teams this person leads, as the rules see it (their sign-in may be shared); none while viewing as another role. */
    function ledTeams(openOnly) {
      var t = raw.teams || {}, me = session && !previewRole ? myIds() : [];
      return Object.keys(t).filter(function (id) { return (t[id].leaderIds || []).some(function (x) { return me.indexOf(x) >= 0; }) && (!openOnly || t[id].rosteredBy === 'leaders'); }).sort();
    }

    /** Delete a record and write another in the same write, so neither is ever there without the other (Store.takeOff). */
    function delWith(path, at, o) {
      lastWrite = Date.now(); stats.writes++; var had = known(path) !== null; local[path] = null; local[at] = clean(o);
      return delDoc(path, had, undefined, function (w) { w.set(doc(at), clean(o)); }).catch(function (e) { delete local[path]; delete local[at]; err(e, 'delete this'); });
    }
    function del(path) { if (offlineNow()) return outRides(path) ? queue(path, null) : outNo(); lastWrite = Date.now(); var was = known(path), had = was !== null; local[path] = null; return delDoc(path, had, was).catch(function (e) { delete local[path]; err(e, 'delete this'); }); }
    /** What the database holds for one document, as far as we know (our own unconfirmed writes count). */
    function known(path) {
      if (path in local) return local[path];
      var s = path.split('/'), from = { people: ['people'], details: ['details', 'detailsMe'], medical: ['medical'], directory: ['directory'], names: ['names'],
        away: ['away', 'away:all'],   // the Rector holds everyone's in a list of its own: without it, taking back somebody's leave left no deletion note (del)
        assignments: Object.keys(raw).filter(function (k) { return k.indexOf('assignments') === 0; }) }[s[0]] || [s[0]];   // never a line of a roster page: that isn't the record
      var v;   // later collections win, as in merged(), but without copying every record just to read one
      from.forEach(function (k) { var m = raw[k]; if (m && m[s[1]] !== undefined) v = m[s[1]]; });
      if (v === undefined && s[0] === 'assignments' && rp.at[s[1]]) v = rp.at[s[1]];   // fetched whole (rosterAt)
      return v === undefined ? null : v;
    }
    /** The same, looked for in every part of its list this device holds (pettyEntries:mine, eventSignups:by, leaveRequests:all, messagesFrom…):
     *  the "before" of a change that waits. Without it, a record saved earlier and changed offline waits as if it were new. */
    function knownAny(path) {
      if (path in local) return local[path];
      var s = path.split('/'), v; if (s.length !== 2) return null;
      Object.keys(raw).forEach(function (k) { var m = raw[k]; if (m && m[s[1]] !== undefined && listName(k) === s[0]) v = m[s[1]]; });
      return v === undefined ? null : v;
    }
    function role() { return session ? previewRole || session.role : ''; }
    function is() { return Array.prototype.indexOf.call(arguments, role()) >= 0; }
    /** What Pastors can do (from their access-list entry, as the rules see it); Administrators may do everything. */
    function may(x) { var r = role(); return r === 'admin' || (r === 'pastor' && !previewRole && (session.can || []).indexOf(x) >= 0); }
    /** The stand-in leave approver, between their dates (on their access-list entry, as the rules see it). */
    function standingIn() { var t = Date.now(); return !previewRole && session.standInFrom <= t && t <= session.standInTo; }
    /** The Rector (Senior Pastor), as the rules see it (firestore.rules rector()); known once the settings are. */
    function rectorNow() { var st = (raw.settings && raw.settings.church) || {}; return is('pastor') && !previewRole && !!session.personId && st.seniorPastorId === session.personId; }
    /** Leave (decided 4 Dec 2026, firestore.rules leaveAll/leaveMay): everyone's leave is seen by Administrators and the Rector;
     *  it is managed by Administrators and by the Rector with the "leave" tick – never by other Pastors. */
    function leaveMay() { return is('admin') || (rectorNow() && may('leave')); }
    /** Midnight at the start of a date, and the last moment of a date, in this computer's time (milliseconds). */
    function dayMs(ds, end) { var p = String(ds).split('-'); return new Date(+p[0], +p[1] - 1, +p[2], end ? 23 : 0, end ? 59 : 0, end ? 59 : 0).getTime(); }
    /** A stand-in approver's dates go on their access-list entry, for the rules; empty dates take them off. */
    function setStandIn(pid, from, to) {
      var p = get('people', pid), email = p && (p.email || '').trim().toLowerCase(); if (!email) return;
      var upd = from && to ? { standInFrom: dayMs(from), standInTo: dayMs(to, true) } : { standInFrom: 0, standInTo: 0 };
      var path = 'roles/' + email; if (local[path]) local[path] = Object.assign({}, local[path], upd);
      return doc(path).update(upd).catch(function (e) { err(e, 'set the stand-in'); });
    }

    /* ---------- loading the Firebase library ---------- */
    function loadSdk(done) {
      if (window.firebase && window.firebase.firestore) return done();
      var i = 0;
      (function next() {
        if (i >= SDK.length) return done();
        var s = document.createElement('script'); s.src = SDK[i++]; s.onload = next;
        s.onerror = function () { done(new Error('Could not load Firebase')); };
        document.head.appendChild(s);
      })();
    }

    /* ---------- Ask in your own words, with AI: Gemini through the church's Firebase project (docs/AI-SEARCH-SETUP.md) ----------
     * Firebase AI Logic only answers apps that prove they are Church & Trellis (App Check, with a reCAPTCHA key in firebase-config.js).
     * The App Check library is loaded the first time someone asks, not before. js/ask-ai.js decides what is sent. */
    var appCheckOn = null;
    function appCheck() {
      if (appCheckOn) return appCheckOn;
      appCheckOn = new Promise(function (ok, no) {
        var key = cfg.appCheckKey; if (!key || !fb) return no(new Error('AI search isn’t set up'));
        var go = function () {
          try {
            var P = fb.appCheck, provider = cfg.appCheckEnterprise ? new P.ReCaptchaEnterpriseProvider(key) : new P.ReCaptchaV3Provider(key);
            var ac = fb.appCheck(); ac.activate(provider, true); ok(ac);
          } catch (e) { no(e); }
        };
        if (fb.appCheck) return go();
        var s = document.createElement('script'); s.src = 'https://www.gstatic.com/firebasejs/' + VERSION + '/firebase-app-check-compat.js';
        s.onload = go; s.onerror = function () { no(new Error('Could not load App Check')); };
        document.head.appendChild(s);
      });
      appCheckOn.catch(function () { appCheckOn = null; });
      return appCheckOn;
    }
    /** Send a request to Gemini's generateContent; resolves with its JSON reply (15 seconds at most, or ms – a photo takes longer). */
    function aiAsk(body, model, ms) {
      if (!session || offlineNow()) return Promise.reject(new Error('offline'));
      var me = auth && auth.currentUser;
      return Promise.all([appCheck().then(function (ac) { return ac.getToken(false); }), me ? me.getIdToken() : Promise.resolve('')]).then(function (t) {
        if (!t[0] || !t[0].token) throw new Error('No App Check token');
        var h = { 'Content-Type': 'application/json', 'x-goog-api-key': cfg.apiKey, 'X-Firebase-AppCheck': t[0].token, 'x-goog-api-client': 'gl-js/' + VERSION + ' fire/' + VERSION };
        if (t[1]) h.Authorization = 'Firebase ' + t[1];
        var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null, timer = ctl ? setTimeout(function () { ctl.abort(); }, ms || 15000) : null;
        var url = 'https://firebasevertexai.googleapis.com/v1beta/projects/' + encodeURIComponent(cfg.projectId) + '/models/' + encodeURIComponent(model) + ':generateContent';
        return fetch(url, { method: 'POST', headers: h, body: JSON.stringify(body), signal: ctl ? ctl.signal : undefined }).then(function (r) {
          clearTimeout(timer);
          if (!r.ok) return r.text().then(function (x) { throw new Error('Gemini ' + r.status + ': ' + String(x).slice(0, 300)); });
          return r.json();
        }, function (e) { clearTimeout(timer); throw e; });
      });
    }

    /* ---------- the copy kept on this device, for when there is no internet ---------- */
    /** Firestore keeps what this person may see on the device (IndexedDB), so Church & Trellis opens and shows it offline.
     *  It is wiped when they sign out, and before someone else signs in on the same device (docs/POPIA.md, Data on devices). */
    var noCopy = false;   // this page has no copy on the device to add to: what it learns of the lists is not remembered either (syncSave)
    function openDb() {
      fs = fb.firestore(); noCopy = sharedComputer(); netOff = false;
      if (!fs.usedNoted) {   // every use of the database wakes a resting tab's connection first (used)
        fs.usedNoted = true;
        if (use) use.reset();
        ['doc', 'collection', 'batch', 'runTransaction'].forEach(function (k) { var f = fs[k]; fs[k] = function () { used(); return use ? use.wrap(k, f, fs, arguments) : f.apply(this, arguments); }; });
      }
      if (noCopy) return;   // a shared or public computer: nothing kept on it
      if (fs.enablePersistence) fs.enablePersistence({ synchronizeTabs: true }).then(function () { stats.marks.copyOpen = Math.round(performance.now()); }, function (e) { noCopy = true; console.warn('No offline copy on this device', e && e.code); });
    }
    function wipe() {
      officeOut(); pushForget();   // and this device gets no more notifications for whoever was here
      try { if (typeof BioLock !== 'undefined') BioLock.forget(localStorage, 'wipe'); } catch (x) {}   // the fingerprint and face lock belongs to this sign-in (js/biolock.js)
      try { localStorage.removeItem(OWNER_KEY); Object.keys(localStorage).forEach(function (k) { if (k.indexOf(here('church_hub_covers:')) === 0 || k.indexOf(here('church_hub_remind:')) === 0) localStorage.removeItem(k); }); } catch (x) {}
      pagesMem = null; wholeAt = {}; try { localStorage.removeItem(PAGES_KEY); } catch (x) {}
      coverSeen = null; photoForget(); songForget(); noteWipe();   // read or hidden worked-out notes (noteSeen) go with the rest
      contactNoteWipe();
      syncForget();   // what this device remembers of each list ("download only what changed") is only true beside the copy
      if (!session) outClear();
      if (!fs || !fs.clearPersistence) return Promise.resolve();
      var old = fs;
      // Another Church & Trellis tab still open keeps the copy in use: it is wiped at the next sign-in instead (OWNER_KEY)
      return old.terminate().then(function () { return old.clearPersistence(); }).catch(function (e) { console.warn('Couldn’t wipe the offline copy yet', e && e.code); })
        .then(function () { openDb(); });
    }
    /** The offline copy belongs to one sign-in: wipe it first if someone else's is still there. */
    function ownCopy(email) {
      var was = ''; try { was = localStorage.getItem(OWNER_KEY) || ''; } catch (x) {}
      return (was && was !== email ? wipe().then(function () { leftNote(was); }) : Promise.resolve()).then(function () { try { localStorage.setItem(OWNER_KEY, email); } catch (x) {} });
    }
    function offlineNow() { return typeof navigator !== 'undefined' && navigator.onLine === false; }

    /* ---------- changes made offline, waiting to send (js/offline.js; docs/OFFLINE-SAVING-PLAN.md) ---------- */
    // A change that may wait (Offline.mayWait) isn't handed to the database while offline: it goes on this device's list, with the
    // record as last seen from the database (before) and as the person left it (mine). The screens show it at once (overlaid()).
    // Back online, each is merged box by box with the record as it is now (Offline.merge); a box both changed differently is a
    // clash, which the person settles (onClash). Kept per sign-in in this browser's storage; wiped at sign-out and never kept on
    // a shared or public computer (no copy at all there, so it stays view-only offline).
    var OUT_KEY = here('church_hub_waiting:'), SHARED_KEY = 'church_hub_shared_computer';
    // Every open tab shares the list, and the list on the device is the only true one. `outbox` is a copy of it for the screens, and
    // outChange is the one place that changes it: it reads the list afresh, does one small operation (Offline.add, replace, takeOut, mark,
    // claim, release) and writes it back, with nothing awaited in between. A tab hears of another tab's change by the browser's `storage`
    // event. Only one tab sends an entry: the one whose claim it carries (sendOne).
    var outbox = [], keyColl = {}, sending = false, clashFn = null, outListeners = [];
    var OUT_TAB = uid('t');        // this tab, as its claims name it
    var outFor = null;             // the sign-in (session) whose list has been loaded: nothing is heard or sent before that
    var outLoose = {}, outAgain = null;   // outLoose: entries the device had no room for: { path: entry }, only in this tab, as long as it is open
    // A tab may read the device a few milliseconds before another tab's last change shows there, and so write back an entry that was
    // sent in that moment – with the claim of the tab that sent it, or without, if it never saw that claim. Every tab knows such an entry by outDone
    // { Offline.idOf(entry): 1 }: what it sent itself, and what other tabs tell it they sent (outTold), by a road that doesn't go through the list.
    var outDone = {}, outRoad = null;
    function outGhost(x) { return !!outDone[Offline.idOf(x)]; }
    function sharedComputer() { try { return localStorage.getItem(SHARED_KEY) === '1'; } catch (x) { return false; } }
    function outboxOn() { return !!session && !previewRole && !sharedComputer() && typeof Offline !== 'undefined'; }
    function myIds() { return session ? [session.personId].concat(session.household.map(function (h) { return h.personId; })) : []; }
    /** May this save wait on the device (Offline.mayWait)? before: left out, what the database held as far as this device knows. */
    function waits(c, obj, gone, before) {
      if (!outboxOn()) return false;
      if (before === undefined) before = obj && obj.id ? knownAny(c + '/' + obj.id) : null;
      // Whoever keeps the access list writes it with the card (syncRole), and that never waits: so neither does a change that would move it
      if (c === 'people' && (is('admin') || may('access')) && Offline.signInMoves(before, obj)) return false;
      return Offline.mayWait(c, obj, myIds(), before, gone);
    }
    /** The safety net under every write made offline: only the kinds that wait, and what follows from them, go on the waiting list … */
    function outRides(path) { var b = path.split('/'); return b.length === 2 && outboxOn() && Offline.rides(b[0], b[1], myIds()); }
    /** … and anything else is refused, and said once: it is never handed to Firestore, whose own queue would send it hours later over whatever is
     *  there by then. (The audit log, "read" marks and version history don't come this way; they only ever add.) */
    function outNo(answer) { noSignal(); return answer === true ? Promise.reject(new Error('offline')) : Promise.resolve(false); }
    /** A save was refused, and the screen had changed its copy first (as screens do): the copy is as the database has it again. */
    function putBack(c, obj) {
      var was = obj && obj.id && held(c, obj.id) === obj ? knownAny(c + '/' + obj.id) : null; if (!was) return;
      Object.keys(obj).forEach(function (k) { if (k !== 'id') delete obj[k]; }); Object.assign(obj, copy(was));
    }
    function outKey() { return OUT_KEY + session.email; }
    /** The list as the device holds it at this moment (with what it had no room for). */
    function outNow() {
      var l = []; if (!session) return l;
      try { l = JSON.parse(localStorage.getItem(outKey()) || '[]'); } catch (x) { l = []; }
      if (!Array.isArray(l)) l = [];
      return l.filter(function (x) { return x && x.path && !outLoose[x.path]; }).concat(Object.keys(outLoose).map(function (p) { return outLoose[p]; }));
    }
    /** Write the list back. False: the device is full – what it couldn't keep stays in this tab (outLoose), as long as it is open. */
    function outWrite(list) {
      try { if (list.length) localStorage.setItem(outKey(), JSON.stringify(list)); else localStorage.removeItem(outKey()); outLoose = {}; return true; }
      catch (x) {
        outLoose = {}; var there = {}; outNow().forEach(function (o) { there[o.path] = JSON.stringify(o); });
        list.forEach(function (o) { if (there[o.path] !== JSON.stringify(o)) outLoose[o.path] = o; });
        return false;
      }
    }
    /** The one line that sets this tab's copy; the bar hears of it when what it shows changed. */
    function outKeep(list) {
      var was = outbox; outbox = list;
      if (was.length !== list.length || list.some(function (x, i) { var o = was[i]; return x.path !== o.path || x.error !== o.error || !!x.clash !== !!o.clash; })) outTell();
    }
    /**
     * Every change to the list goes through here. op(the list as the device holds it) → the new list (the same one: nothing to do), or
     * { list, … }; that answer is given back. Left out: only look what other tabs did. own: a change the person just made – they are told
     * when the device has no room for it.
     */
    function outChange(op, own) {
      if (!session) return op ? op([]) : [];
      var there = outNow(), list = there.some(outGhost) ? there.filter(function (x) { return !outGhost(x); }) : there;
      var heard = outHear(list), r = op ? op(list) : list, next = Array.isArray(r) ? r : r.list;
      var kept = next === there || outWrite(next);
      outKeep(next);
      if (own) keptOne();
      if (!kept && own) err({}, 'keep this change on the device (it is full)');
      if (heard && ready) rebuildSoon(true);
      return r;
    }
    /** What other tabs did since this one last looked: their new changes are laid over what this tab knows, as if made here, and changes that
     *  have left (sent, thrown away, signed out) are let go of, so that the database's own answer shows. True: something is to be drawn. */
    function outHear(list) {
      var was = {}, any = false; outbox.forEach(function (x) { was[x.path] = x; });
      list.forEach(function (x) {
        var o = was[x.path]; delete was[x.path];
        if (!o || !Offline.sameWait(o, x)) { outLocal(x); any = true; } else if (x.error && !o.error) outLet(x);   // refused, seen in another tab
      });
      Object.keys(was).forEach(function (p) { outLet(was[p]); any = true; });
      return any;
    }
    function outLocal(x) { if (x.push) pushLay(x.path.split('/')[1], x.push); else if (x.ops) x.ops.forEach(function (o) { if (o.how !== 'delete') local[o.path] = o.data; }); else local[x.path] = x.mine; }
    function outLet(x) { (x.ops || [x]).forEach(function (o) { delete local[o.path]; }); }
    function outLoad() {
      if (outFor !== session) { outLoose = {}; outDone = {}; }
      outFor = session;
      if (session && !sharedComputer()) outListen();
      outKeep(session && !sharedComputer() ? outNow() : []); outTell();
    }
    function outTell() { var n = outbox.length; outListeners.forEach(function (fn) { try { fn(n); } catch (x) { console.error(x); } }); }
    function outClear(email) {
      try { Object.keys(localStorage).forEach(function (k) { if (k.indexOf(OUT_KEY) === 0 && (!email || k === OUT_KEY + email)) localStorage.removeItem(k); }); } catch (x) {}
      lateWipe(email); noteWipe(email); contactNoteWipe(email);
      outLoose = {}; outDone = {}; outKeep([]); outTell();
    }
    /** Sent: no tab may send these again (ids: Offline.idOf). The other tabs are told at once, well before the lock of this entry is free (LOCK_REST), so a
     *  tab that gets the lock next has heard. A browser with no such word between tabs (BroadcastChannel): this tab still takes the entry out when it
     *  comes back, which its own look at the end of the lock's rest sees to. */
    function outTold(ids) {
      ids.forEach(function (id) { outDone[id] = 1; });
      if (outRoad) try { outRoad.postMessage({ key: Offline.brief(outKey()), ids: ids }); } catch (x) { console.warn('Other tabs not told', x && x.name); }
      outLater();
    }
    /** Look at the list once more in a moment: an entry written back late is taken out (outGhost). Not at once: a tab that hasn't seen the shorter
     *  list yet would write its older one. */
    function outLater() { setTimeout(function () { if (session && outFor === session) outChange(); }, LOCK_REST - 200); }
    /** Hear what other tabs of this sign-in have sent. Which sign-in is said as a short hash: the list's own name ends in their address. */
    function outListen() {
      if (outRoad || typeof BroadcastChannel === 'undefined') return;
      try {
        outRoad = new BroadcastChannel(OUT_KEY + 'sent');   // this church's own; a name to talk by, nothing is kept under it
        outRoad.onmessage = function (e) {
          var m = e.data; if (!session || !m || m.key !== Offline.brief(outKey()) || !Array.isArray(m.ids)) return;
          m.ids.forEach(function (id) { outDone[id] = 1; }); outLater();
        };
      } catch (x) { outRoad = null; }
    }
    if (typeof window !== 'undefined') window.addEventListener('storage', function (e) {   // another tab changed something on this device (key null: everything was cleared)
      if (session && outFor === session && (e.key === null || e.key === outKey())) outChange();
    });
    function queue(path, data) {
      var mine = data === null ? null : clean(data);
      outChange(function (l) { return Offline.add(l, path, knownAny(path), mine, now(), uid('w')); }, true);
      local[path] = mine;
      if (ready) rebuildSoon(false);
      return Promise.resolve();
    }
    /** The raw records with the waiting changes laid on top, so the screens show them (rebuild() uses this while offline). */
    function overlaid(r) {
      var out = Object.assign({}, r), touched = {};
      outbox.forEach(function (x) {
        var bits = x.path.split('/'); if (bits.length !== 2) return;
        var c = bits[0], id = bits[1];
        var keys = Object.keys(out).filter(function (k) { return (keyColl[k] || k.split(':')[0]) === c; });
        var hit = keys.filter(function (k) { return out[k] && out[k][id] !== undefined; });
        (hit.length ? hit : (keys.length ? keys.slice(0, 1) : [c])).forEach(function (k) {
          if (!touched[k]) { out[k] = Object.assign({}, out[k] || {}); touched[k] = 1; }
          if (x.mine === null) delete out[k][id]; else out[k][id] = x.mine;
        });
      });
      return out;
    }
    function hiddenTab() { return typeof document !== 'undefined' && !!document.hidden; }
    /** Back online: send what waited, oldest first. A clash waits for the person; a refusal stays on the list with its reason. An entry that
     *  another open tab is sending is left to that tab, and looked at again when its claim would have run out (a tab that was closed). */
    function sendWaiting() {
      if (sending || !session || outFor !== session || !fs || offlineNow() || sharedComputer()) return Promise.resolve();
      var passed = {}, who = session, none = true;   // passed: tried in this round, and still waiting; none: nothing dealt with, so nothing to draw
      var open = function (x) { return !x.error && !passed[x.path] && !(x.clash && (!clashFn || hiddenTab())); };   // a clash is asked in a tab the person can see
      var todo = function () { var t = Date.now(); return session === who ? outbox.filter(function (x) { return open(x) && !Offline.taken(x, OUT_TAB, t); })[0] : null; };
      outChange();
      if (!todo()) { sendAgain(); return Promise.resolve(); }
      sending = true;
      var step = function () { var x = todo(); return x ? sendOne(x.path).then(function (done) { if (done) none = false; else passed[x.path] = 1; return step(); }) : null; };
      return Promise.resolve().then(step).catch(function (e) { none = false; console.warn('Changes still waiting to send', e && e.code); })
        .then(function () { sending = false; outTell(); sendAgain(); if (ready && !none) rebuildSoon(true); });
    }
    /** Other tabs are sending something: look again when the first of their claims would have run out – or, where another tab has only the
     *  browser's lock (outLock), in two seconds. */
    function sendAgain() {
      clearTimeout(outAgain); outAgain = null;
      var t = Date.now(), ends = outbox.filter(function (x) { return !x.error && Offline.taken(x, OUT_TAB, t); }).map(function (x) { return x.until + 500; });
      Object.keys(outBusy).forEach(function (p) { var x = Offline.find(outbox, p); if (x && !x.error && !Offline.taken(x, OUT_TAB, t)) ends.push(t + 2000); else delete outBusy[p]; });   // a live claim: the tab with the lock works, so the minute before it is taken over starts afresh
      if (ends.length) outAgain = setTimeout(sendWaiting, Math.max(0, Math.min.apply(null, ends) - t));
    }
    /* The claim alone is not enough on a slow device: a browser can take longer than sendOne's short wait to show one tab what the other has
     * kept, and then both send (step O1, third read, finding A: a spend and a visit twice). So an entry is sent under the browser's own lock between
     * tabs (navigator.locks), which only one tab can have, whatever each has seen of the list. Nobody waits for it: a tab that doesn't get it
     * leaves the entry and looks again (sendAgain). It is kept for LOCK_REST after sending, so that the next tab sees the shorter list.
     * It never holds a change back for ever: the browser lets go when a tab is closed or crashes; a tab lets go before it asks the person
     * something (askClash); and when the entry has had no live claim for a minute though the lock is still taken (a frozen tab: one that
     * works renews its claim), the lock is taken over ("steal"). A browser with no such lock, or whose answer fails or doesn't come: the claim
     * alone, as before. */
    var LOCK_REST = 1500, outBusy = {}, outLocks = {};   // outBusy: { path: since when another tab has the lock and no live claim }; outLocks: { path: the lock this tab has }
    /** Do work() under this entry's lock. Resolves with its answer, or false when another tab has the lock. work gets { free() }: let go before the end. */
    function outLock(path, work) {
      var L = typeof navigator !== 'undefined' && navigator.locks, had = outLocks[path], begun = false;
      var run = function (lock) { begun = true; delete outBusy[path]; return Promise.resolve().then(function () { return work(lock || { free: function () {} }); }); };
      var under = function (lock) { return run(lock).then(function (v) { lock.rest(); return v; }, function (e) { lock.rest(); throw e; }); };
      if (had) { had.keep(); return under(had); }   // still this tab's, from a moment ago
      if (!L || typeof L.request !== 'function') return run();
      return new Promise(function (res, rej) {
        var alone = function () { if (!begun) run().then(res, rej); }, late = setTimeout(alone, 3000);
        var since = outBusy[path] || 0, over = !!since && Date.now() - since >= Offline.CLAIM_MS;
        var asked; try {
          asked = L.request(outKey() + ':' + path, over ? { steal: true } : { ifAvailable: true }, function (got) {
            if (begun) return;   // too late: already sent without it
            clearTimeout(late);
            if (!got) { begun = true; outBusy[path] = since || Date.now(); res(false); return; }
            return new Promise(function (letGo) {
              var timer = null, lock = outLocks[path] = {
                keep: function () { clearTimeout(timer); },
                free: function () { clearTimeout(timer); if (outLocks[path] === lock) delete outLocks[path]; letGo(); },
                rest: function () { clearTimeout(timer); timer = setTimeout(lock.free, LOCK_REST); }
              };
              under(lock).then(res, rej);
            });
          });
        } catch (e) { asked = Promise.reject(e); }
        Promise.resolve(asked).catch(function (e) { clearTimeout(late); if (e && e.name !== 'AbortError') console.warn('No lock between tabs', e.name); delete outLocks[path]; alone(); });   // AbortError: another tab took it over; the claim is looked at again before sending
      });
    }
    /** Claim an entry for this tab, or renew the claim. False: another tab's, or no longer on the list. */
    function outClaim(path) {
      return !!session && outChange(function (l) {
        return Offline.claim(l, path, OUT_TAB, Date.now());
      }).ok;
    }
    /** Send one entry, if this tab gets it. → true: dealt with (sent, or refused and marked); false: not by this tab, or not now. */
    function sendOne(path) { return outLock(path, function (lock) { return sendClaimed(path, lock); }); }
    function sendClaimed(path, lock) {
      if (!outClaim(path)) return Promise.resolve(false);
      var hold = { on: true, lock: lock };   // on: this tab has the claim, and renews it (a clash that waits in a hidden tab lets go: askClash)
      var beat = setInterval(function () { if (hold.on) hold.on = outClaim(path); }, 20000);
      var end = function () { clearInterval(beat); outChange(function (l) { return Offline.release(l, path, OUT_TAB); }); };
      // Without the browser's lock two tabs can claim at the very same moment, each before it sees the other's: the last one written stands. So look once more
      return new Promise(function (r) { setTimeout(r, 50 + Math.random() * 100); }).then(function () {
        outChange(); var x = Offline.find(outbox, path);
        if (!Offline.holds(x, OUT_TAB, Date.now())) return false;
        return x.petty ? pettySend(x) : x.care ? careSend(x) : x.push ? pushSend(x) : mergeSend(x, hold);
      }).then(function (done) { end(); return done; }, function (e) { end(); throw e; });
    }
    function mergeSend(x, hold) {
      var fresh = x.before === null && x.mine !== null ? Promise.resolve(null)   // a new record: nothing to compare with
        : doc(x.path).get({ source: 'server' }).then(function (snap) { return snap.exists ? plain('', snap.id, snap.data()) : null; });
      return fresh.then(function (nowDoc) {
        var m = Offline.merge(x.before, x.mine, nowDoc), there = nowDoc !== null;   // there: for a delete, leave a note only for a record that is really there (G2)
        if (!m.clashes.length) return sendDoc(x, m.doc, there);
        if (!clashFn) { outMark(x, { clash: true }); return false; }   // asked when the screens are ready
        return askClash(x, m, there, hold);
      }, function (e) { return refused(x, e); });
    }
    /** Ask the person, in this tab, while it holds the claim. Hidden for more than a minute it lets go, so that a tab they are looking at can
     *  ask; seen again (or answered) it takes the claim back, and when another tab has settled it, or is asking, this window counts no more. */
    function askClash(x, m, there, hold) {
      hold.lock.free();   // an answer can take hours; the claim has long been seen by the other tabs by the time it comes
      return new Promise(function (res) {
        var over = false, timer = null, watch = typeof document !== 'undefined';
        var finish = function (v) { if (over) return; over = true; clearTimeout(timer); if (watch) document.removeEventListener('visibilitychange', look); res(v); };
        var have = function () { hold.on = outClaim(x.path); return hold.on; };
        var look = function () {
          clearTimeout(timer);
          if (!hiddenTab()) { if (!have()) finish(false); return; }
          timer = setTimeout(function () {
            if (over || !hiddenTab()) return;
            hold.on = false; outMark(x, { clash: true }); outChange(function (l) { return Offline.release(l, x.path, OUT_TAB); });
          }, Offline.CLAIM_MS);
        };
        if (watch) { document.addEventListener('visibilitychange', look); if (hiddenTab()) look(); }
        clashFn({ path: x.path, what: Offline.what(x.path), at: x.at, clashes: m.clashes }, function (choices) {
          if (!over) finish(have() ? sendDoc(x, Offline.resolve(m, choices), there) : false);
        });
      });
    }
    function outMark(x, boxes) { outChange(function (l) { return Offline.mark(l, x.path, boxes, x); }); }
    /** Sent: off the list – unless the person changed it again meanwhile: then the newer change stays, and is what this tab shows. */
    function outSent(x) {
      var ids = [Offline.idOf(x)];
      outChange(function (l) {
        var y = Offline.find(l, x.path), left = Offline.takeOut(l, x.path, x);
        if (y && !Offline.find(left, x.path)) ids.push(Offline.idOf(y));   // changed to the very same again while it was being sent: that one is done too
        return left;
      });
      outTold(ids);
      var newer = Offline.find(outbox, x.path); if (newer) outLocal(newer);
      return true;
    }
    function sendDoc(x, d, there) {
      if (!outClaim(x.path)) return Promise.resolve(false);   // the claim ran out while this tab slept, or the person signed out: not this tab's any more
      if (d === undefined) return Promise.resolve(outSent(x));
      lastWrite = Date.now(); stats.writes++;
      local[x.path] = d === null ? null : d;
      return (d === null ? delDoc(x.path, there, x.before) : setDoc(x.path, d)).then(function () { askFollows(x.path, d); return outSent(x); }, function (e) { return refused(x, e); });
    }
    /** An answer that waited is in the database, and somebody was still being asked to take that place: the request follows, as it does at once with a
     *  signal (answerSwap and chainStop, js/mod-rosters.js), so that nobody else is asked. Quiet: the answer is what counts, and the rules may say no. */
    function askFollows(path, d) {
      var id = path.split('/')[1], ids = myIds(), sw = /^assignments\//.test(path) && d && d.status === 'accepted' && ids.indexOf(d.personId) >= 0 ? held('serveSwaps', id) : null, to = null;
      if (!sw || sw.status !== 'asked') return;
      if (sw.fromId === d.personId) { if (sw.mode === 'next') to = { status: 'stopped' }; }                       // they can come after all
      else if (sw.toId === d.personId) to = { status: 'taken' };                                               // the one who was asked
      else if (!sw.toId && (sw.toIds || []).indexOf(d.personId) >= 0) to = { status: 'taken', toId: d.personId, toName: Msg.nameOf(get('people', d.personId) || user) };   // the first of the whole team
      if (to) quietWrite('serveSwaps/' + id, Object.assign({}, sw, to, { updatedAt: now() })).then(function (ok) { if (ok && ready) rebuildSoon(false); });
    }
    function refused(x, e, reason) {
      if (!reason && (offlineNow() || (e && e.code === 'unavailable'))) throw e;   // the signal went again: stop, and try again later
      delete local[x.path];
      var boxes = { error: !reason && e && e.code === 'permission-denied' ? 'not-allowed' : 'failed', clash: false, tries: (x.tries || 0) + 1 };
      if (reason) boxes.reason = reason;
      outMark(x, boxes);
      var newer = Offline.find(outbox, x.path); if (newer && !newer.error) outLocal(newer);   // changed again meanwhile: that one is still to be sent
      return true;
    }
    if (typeof window !== 'undefined') window.addEventListener('online', function () { setTimeout(sendWaiting, hiddenTab() ? 3000 : 1500); });   // the tab the person is looking at first
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', function () { if (!hiddenTab() && outbox.some(function (x) { return x.clash; })) sendWaiting(); });
    /** A shared or public computer: keep no copy of the church's records on it (and so no saving offline). Chosen at sign-in. */
    function setShared(on) {
      try { if (on) localStorage.setItem(SHARED_KEY, '1'); else localStorage.removeItem(SHARED_KEY); } catch (x) {}
      try { if (on && typeof BioLock !== 'undefined') BioLock.forget(localStorage, 'shared'); } catch (x) {}
      if (on) { if (session) pushLeave(); else pushForget(); }   // no notifications on a shared or public computer
      if (on) officeOut();   // the office's sign-in too: on a shared computer it is only ever for one browser tab (Store.officeSignIn)
      if (on) { syncForget(); photoForget(); songForget(); }   // …and what it remembers of each list ("download only what changed"), of the photos and of the songs
      if (on) contactNoteWipe();
      if (on) noteWipe();   // a shared or public computer keeps nothing about worked-out notes (noteSeen keeps them in memory there)   // never a fingerprint and face lock on a shared or public computer
      if (on && auth && auth.setPersistence && fb.auth.Auth && fb.auth.Auth.Persistence) auth.setPersistence(fb.auth.Auth.Persistence.SESSION).catch(function () {});
      var others = on ? othersOut() : null;
      return Promise.all([others, on && !session ? wipe() : null]).then(function () {});   // signed in already: nothing more is kept, and sign-out wipes the copy
    }
    /** The tick is for the whole device: every other church's sign-in, copy and kept names go too, changes that wait included (js/church.js). */
    function othersOut() {
      try {
        if (!session) Object.keys(localStorage).forEach(function (k) { if (k.indexOf(LIVE_KEY) === 0) localStorage.removeItem(k); });   // when each email was last here: this church's
        if (!HERE) return null;
        var ids = Church.known(localStorage, HERE), start = PUSH_KEY.replace(HERE + ':', ''), pushed = Church.others(localStorage, HERE).some(function (k) { return k.indexOf(start) === 0; });
        Church.askLeave(localStorage, HERE, window.CHURCH_HUB_CHURCH);
        Church.wipeOthers(localStorage, HERE); Church.clearOld(localStorage);
        if (pushed) pushOuts.forEach(function (fn) { try { fn(); } catch (e) { console.error('notifications', e); } });   // the browser has one subscription, whichever church it was for
        return Church.dropCopies(ids);
      } catch (x) { console.warn('The other churches on this device', x && x.message); return null; }
    }

    /* ---------- sign-in ---------- */
    function boot(stateFn) {
      onState = stateFn;
      onState({ stage: 'loading', step: 'connecting' });
      loadSdk(function (e) {
        if (e) return onState({ stage: 'error', message: 'Church & Trellis couldn’t connect. Check your internet connection and refresh the page.' });
        stats.marks.sdk = Math.round(performance.now());
        fb = window.firebase;
        if (!fb.apps.length) fb.initializeApp(cfg);
        // App Check for the database too (rules review S1/S2), only when the church switches it on in firebase-config.js
        // (appCheckFirestore: true – docs/FIREBASE-SETUP.md "App Check"): every phone then loads Google's reCAPTCHA, which costs data
        if (cfg.appCheckFirestore && cfg.appCheckKey) appCheck().catch(function (x) { console.warn('App Check', x && x.message); });
        auth = fb.auth(); openDb(); tabHold();
        if (!leaveAsked()) return signInNow();
        // "Shared or public computer" was ticked on another church's page: this church signs out here first, and nothing of it is shown
        signOut().then(function () { Church.left(localStorage, HERE); signInNow(); }, function () { onState({ stage: 'error', message: 'Church & Trellis couldn’t connect. Check your internet connection and refresh the page.' }); });
      });
    }
    /** The tick is one answer for the whole device, so it signs every church out (js/church.js "signing the other churches out"). */
    function leaveAsked() { try { return !!HERE && Church.mustLeave(localStorage, HERE); } catch (x) { return false; } }   // (an older js/church.js)
    function leaveNow() { if (auth && leaveAsked()) location.reload(); }   // open in another tab, or come back to with Back: boot() signs out
    if (typeof window !== 'undefined') { window.addEventListener('storage', leaveNow); window.addEventListener('pageshow', function (e) { if (e.persisted) leaveNow(); }); }
    function signInNow() {
      // A link that names a church this page doesn't talk to (not saved on this device): never used here, nor any email kept here with it
      var asked = OWN_LINK || typeof Church === 'undefined' ? null : Church.param(location.search, 'c'), elsewhere = false;
      if (auth.isSignInWithEmailLink(location.href)) {
        elsewhere = !!asked && Church.validId(asked) && asked !== HERE;
        var email = pendingEmail();
        if (elsewhere) history.replaceState(null, '', location.pathname + '?c=' + asked + location.hash);
        // Opened somewhere that doesn't remember the address (e.g. Gmail's own browser): ask for it.
        else if (!email) { linkStage = 'needEmail'; onState({ stage: 'needEmail' }); } else finishEmailLink(email);
      }
      // "Not signed in yet" must not replace the "Confirm your email" question, or the screen of a link still being checked.
      auth.onAuthStateChanged(function (u) {
        authGen++;
        stop();
        if (!u && session) { leftNote(session.email); officeOut(); pushForget(); syncForget(); photoForget(); songForget(); }   // the sign-in ended by itself (switched off, or signed out in another tab: stop() above saved what that tab had just wiped)
        if (u) { elsewhere = false; startSession(u); }
        else if (elsewhere) { elsewhere = false; onState({ stage: 'signedOut', message: 'That sign-in link didn’t work. Please ask for a new one.' }); }
        else if (linkStage === 'needEmail') onState({ stage: 'needEmail' });
        else if (codeQuiet) codeQuiet = false;   // a sign-in code that didn't go ahead: its message stays on the screen
        else if (!linkStage) onState({ stage: 'signedOut' });
      });
    }
    function google() {
      // In the Android app, Google's sign-in window can't open inside the app: Android's own account picker gives a
      // Google ID token instead (window.ChurchHubApp, see android/), which Firebase accepts for this project.
      if (inApp()) return appGoogle();
      var provider = new fb.auth.GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      return auth.signInWithPopup(provider).catch(function (e) {
        if (e && (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment')) return auth.signInWithRedirect(provider);
        if (e && e.code !== 'auth/popup-closed-by-user' && e.code !== 'auth/cancelled-popup-request') throw e;
      });
    }
    function inApp() { return typeof window !== 'undefined' && !!(window.ChurchHubApp && window.ChurchHubApp.googleSignIn); }
    function appGoogle() {
      var clientId = cfg.googleWebClientId || '';
      if (!clientId) return Promise.reject({ code: 'app/not-set-up', message: 'Sign in with Google isn’t set up in the app yet' });
      return new Promise(function (resolve, reject) {
        window.churchHubGoogle = function (idToken) {
          auth.signInWithCredential(fb.auth.GoogleAuthProvider.credential(idToken)).then(resolve, reject);
        };
        window.churchHubGoogleError = function (msg) { reject({ code: 'app/google', message: msg }); };
        window.churchHubGoogleCancel = function () { resolve(); };
        window.ChurchHubApp.googleSignIn(clientId);
      });
    }
    /** Is this a sign-in link from the email? (Used when someone pastes the link into the app.) */
    function isEmailLink(link) { try { return !!(auth && auth.isSignInWithEmailLink(link)); } catch (e) { return false; } }
    function emailLink(email) {
      return auth.sendSignInLinkToEmail(email, { url: location.origin + location.pathname + OWN_LINK, handleCodeInApp: true })
        .then(function () { keepEmail(email); if (use) useSpend({ l: 1 }); });   // that one was asked for, never by whom
    }
    // The email a sign-in link was sent to is kept with its church, so another church's page never uses it. EMAIL_OLD: its name before that,
    // one for the device, read by the built-in church's page only (Church.moveOldKeys has moved it, unless the device is full)
    var EMAIL_OLD = !OWN_LINK && HERE ? EMAIL_KEY.slice(0, -HERE.length - 1) : '';
    function pendingEmail() { try { return (EMAIL_OLD && localStorage.getItem(EMAIL_OLD)) || localStorage.getItem(EMAIL_KEY) || ''; } catch (x) { return ''; } }
    /** Keep it ('' = it has been used). */
    function keepEmail(email) {
      try { if (EMAIL_OLD) localStorage.removeItem(EMAIL_OLD); if (email) localStorage.setItem(EMAIL_KEY, email); else localStorage.removeItem(EMAIL_KEY); } catch (x) {}
    }
    /* ---------- for contactNoteSave (step O3b) ---------- */
    /** Someone as the database has them this moment: { person: card and private part together (null: no card), behind(p) }. Two reads.
     *  behind: is what this device holds – what it knows of the database (known), or the screens' copy p – not the same? Asked just before saving. */
    function personNow(id) {
      var paths = ['people/' + id, 'details/' + id];
      return Promise.all(paths.map(function (p) { return doc(p).get({ source: 'server' }); })).then(function (s) {
        took('people', 1); took('details', 1);
        var is = s.map(function (x) { return x.exists ? plain('', x.id, x.data()) : null; }), whole = Object.assign({}, is[1] || {}, is[0] || {}, { id: id });
        var differs = function (a, b) { return Object.keys(Offline.changes(a, b)).some(function (k) { return SHARED_BOXES.indexOf(k) < 0; }); };   // stamps aside (Offline.SKIP)
        return { person: is[0] ? whole : null, behind: function (p) {
          var mine = split(p), theirs = split(whole);
          return paths.some(function (x, i) { return Object.keys(Offline.changes(known(x), is[i])).length > 0; }) || differs(mine.card, theirs.card) || differs(mine.det, theirs.det);
        } };
      });
    }
    var SHARED_BOXES = ['shareAddress', 'shareSpouse', 'birthDay', 'weddingDay'];   // laid on the screens' copy from the directory (rebuildAll)
    /** Has the save just made reached the database? right(person): is it as it should be? true; false: refused; null: no answer within 10 seconds. */
    function personKept(id, right) {
      var late = false, timer = null;
      return Promise.race([fs.waitForPendingWrites(), new Promise(function (r) { timer = setTimeout(function () { late = true; r(); }, 10000); })])
        .then(function () { clearTimeout(timer); return new Promise(function (r) { setTimeout(r, 300); }); })   // a refused save has left this device's copy by then
        .then(function () { return late || offlineNow() ? null : right(Object.assign({}, known('details/' + id) || {}, known('people/' + id) || {})); });
    }

    /** Counts every change of who is signed in. A look-up that was started for an earlier sign-in (a slow network, then the person signed out or
     *  switched account) must not open Church & Trellis when it finally answers: it checks its number first. */
    var authGen = 0;
    var linkStage = '';   // '' | 'needEmail' (waiting for them to type it) | 'checking' (sign-in link being checked)
    function finishEmailLink(email, link) {
      linkStage = 'checking';
      return auth.signInWithEmailLink(email, link || location.href).then(function () {
        linkStage = '';
        keepEmail('');
        history.replaceState(null, '', location.pathname + OWN_LINK + location.hash);
      }).catch(function (e) {
        linkStage = '';
        history.replaceState(null, '', location.pathname + OWN_LINK + location.hash);
        onState({ stage: 'signedOut', message: e && e.code === 'auth/invalid-action-code' ? 'That sign-in link has expired or was already used. Ask for a new one.' : 'That sign-in link didn’t work. Please ask for a new one.' });
      });
    }
    function signOut() {
      authGen++;
      var left = pushLeave();   // this device goes from their notifications while it still can (and the church office may have to be told)
      stop();
      officeOut();   // first of all: it needs no connection, and must not wait for the last saves below
      // Let the last saves (e.g. the "Signed out" audit entry) reach the database first – but don't wait forever offline.
      var flushed = fs ? Promise.race([left.then(function () { return fs.waitForPendingWrites(); }).catch(function () {}), new Promise(function (r) { setTimeout(r, 3000); })]) : Promise.resolve();
      // A shared sign-in: the next person signing in on this device chooses again
      try { if (session && session.household.length) localStorage.removeItem(WHO_KEY + session.email); } catch (x) {}
      outClear(session && session.email);   // changes still waiting are lost (the screens warn first)
      // Names from before each church had its own. On someone's own phone, changes in them that were never sent stay for their church
      try { Church.clearOld(localStorage, !sharedComputer()); } catch (x) {}
      var who = session ? session.email : ''; try { who = who || localStorage.getItem(OWNER_KEY) || ''; } catch (x) {}
      return flushed.then(function () { session = null; db = blank(); return auth ? auth.signOut() : null; }).then(wipe).then(function () { leftNote(who); });
    }

    /* ---------- session: who is this, and what may they see ---------- */
    function startSession(u) {
      if (u.isAnonymous || isPin(u)) return startCodeSession(u);   // a number-and-PIN sign-in (or a code being used)
      var email = (u.email || '').toLowerCase(), g = authGen;
      stats.marks.signedIn = Math.round(performance.now());
      onState({ stage: 'loading', email: email, step: 'checking' });
      if (!u.emailVerified) return onState({ stage: 'noAccess', email: email, reason: 'unverified' });
      // Offline: straight from the copy on this device (otherwise Firestore first waits to be sure there's no connection)
      // The day's free allowance used up: the copy on this device still opens Church & Trellis (roadmap 031)
      var role = function () { return offlineNow() ? doc('roles/' + email).get({ source: 'cache' }).catch(function () { return doc('roles/' + email).get(); }) : doc('roles/' + email).get().catch(function (e) { if (overQuota(e)) { quotaTell(); return doc('roles/' + email).get({ source: 'cache' }); } throw e; }); };
      ownCopy(email).then(function () { stats.marks.copyChecked = Math.round(performance.now()); return role(); }).then(function (snap) {
        stats.marks.accessKnown = Math.round(performance.now());
        if (g !== authGen) return;   // signed out or switched account while this was being looked up
        if (!snap.exists) {   // their access was taken away: the copy on this device goes too
          if (!(snap.metadata && snap.metadata.fromCache)) wipe();
          return onState({ stage: 'noAccess', email: email });
        }
        var r = snap.data();
        session = { email: email, role: r.role, personId: r.personId || '', langs: r.langs || [], can: r.can || [], standInFrom: r.standInFrom || 0, standInTo: r.standInTo || 0, household: [] };
        // One sign-in shared by several people (one email address): they choose who is using Church & Trellis (remembered on this device)
        if (session.personId && (r.also || []).length) {
          var ppl = r.people || {};
          session.household = [r.personId].concat(r.also).map(function (pid) {
            var x = ppl[pid] || {};
            return { personId: pid, name: x.name || (pid === r.personId ? r.name : '') || '', role: x.role || r.role, langs: x.langs || [], can: x.can || [] };
          });
          var chosen = ''; try { chosen = localStorage.getItem(WHO_KEY + email) || ''; } catch (x) {}
          var pick = session.household.filter(function (h) { return h.personId === chosen; })[0];
          if (!pick) return onState({ stage: 'choosePerson', email: email, people: session.household.slice() });
          return usePerson(pick);
        }
        if (!session.personId) {
          if (r.role !== 'admin') return onState({ stage: 'noAccess', email: email, reason: 'noPerson' });
          // An Administrator added by hand: set up the church only if nobody has yet, otherwise just their own record.
          return doc('settings/church').get().then(function (st) { if (g === authGen) onState({ stage: 'setup', email: email, needChurch: !st.exists }); });
        }
        subscribe();
      }).catch(function (e) {
        if (g !== authGen) return;
        if (overQuota(e)) return onState({ stage: 'error', reason: 'quota', message: QUOTA_MSG.replace('{time}', quotaReset()) });
        if (e && e.code === 'permission-denied') officeOut();
        onState(e && e.code === 'permission-denied' ? { stage: 'noAccess', email: email } : { stage: 'error', message: offlineNow() ?
          'You’re offline, and this device has no copy of Church & Trellis yet. Connect to the internet once, then it will open offline too.' :
          'Church & Trellis couldn’t load. Check your internet connection and refresh the page.' });
      });
    }

    /* ---------- members with no email: a sign-in code once, then their number and a PIN (firestore.rules: invites, roles,
     * pinLogins). The phone signs in anonymously to read the code, then the person chooses a PIN: the anonymous account gets
     * a made-up address (<number>-<v>@pin.church-hub.invalid) with the PIN as its password, and in one write records
     * roles/{that address} (Member access for the person on the code), pinLogins/{number} and the spent code. From then on they sign
     * in on any phone with their number and PIN. docs/ARCHITECTURE.md "Sign-in codes and PINs". */
    var PIN_DOMAIN = '@pin.church-hub.invalid', PIN_RE = /^c?[0-9]+-[0-9]+@pin\.church-hub\.invalid$/;
    var claim = null;   // the code being used: { code, invite } while the person says who they are and chooses a PIN
    function fail(c) { var e = new Error(c); e.code = c; return e; }
    function cleanCode(s) { return String(s || '').toUpperCase().replace(/[^0-9A-Z]/g, ''); }
    function pinAddress(login, v) { return login + '-' + v + PIN_DOMAIN; }
    /** Is this account a number-and-PIN sign-in? */
    function isPin(u) { return !!(u && u.email && PIN_RE.test(String(u.email).toLowerCase())); }
    /** The number someone signs in with: a cellphone number in international form (digits only), or "c" and a 6-digit
     *  church number. dial = the church's country calling code, for numbers typed the local way (082…). '' = not a number. */
    function pinLogin(raw, dial) {
      var t = String(raw || '').trim(), d = t.replace(/\D/g, ''), code = String(dial || '').replace(/\D/g, '');
      if (/^c/i.test(t) || (/^[1-9][0-9]{5}$/.test(d) && !/^\+/.test(t))) return /^[1-9][0-9]{5}$/.test(d) ? 'c' + d : '';
      if (!/^\+/.test(t)) { if (/^00/.test(d)) d = d.slice(2); else if (/^0/.test(d)) { if (!code) return ''; d = code + d.slice(1); } }
      return d.length >= 8 && d.length <= 15 ? d : '';
    }
    /** Type or open a code: sign in anonymously, fetch the invite → resolves { name, mobile } to ask "is that you?", or rejects
     *  { code: 'codes/unknown' | 'codes/used' | 'codes/expired' | 'codes/off' | 'codes/busy' | … }. */
    function claimCode(raw) {
      var code = cleanCode(raw);
      if (code.length !== 8) return Promise.reject(fail('codes/unknown'));
      claiming = true;
      var signed = auth.currentUser && auth.currentUser.isAnonymous ? Promise.resolve() : (auth.currentUser ? auth.signOut() : Promise.resolve()).then(function () { return auth.signInAnonymously(); });
      return signed.then(function () { return doc('invites/' + code).get(); }, function (e) {
        claiming = false;
        throw fail(e && (e.code === 'auth/admin-restricted-operation' || e.code === 'auth/operation-not-allowed') ? 'codes/off' : e && e.code === 'auth/too-many-requests' ? 'codes/busy' : (e && e.code) || 'codes/error');
      }).then(function (snap) {
        if (!snap.exists) throw fail('codes/unknown');
        var inv = snap.data();
        if (inv.usedBy) throw fail('codes/used');
        if (!(inv.expires > Date.now())) throw fail('codes/expired');
        claim = { code: code, invite: inv };
        return { name: inv.name || '', mobile: inv.mobile || '' };
      }).catch(function (e) {
        var c = e && e.code && /^codes\//.test(e.code) ? e.code : e && e.code === 'permission-denied' ? 'codes/off' : 'codes/error';
        return cancelCode().then(function () { throw fail(c); });
      });
    }
    /** A church number for someone with no number of their own: 6 digits, not used by anyone yet. */
    function newChurchNumber(tries) {
      var a = new Uint32Array(1); (window.crypto || window.msCrypto).getRandomValues(a);
      var login = 'c' + (100000 + a[0] % 900000);
      return doc('pinLogins/' + login).get().then(function (s) { return s.exists && (tries || 0) < 8 ? newChurchNumber((tries || 0) + 1) : login; });
    }
    /** "Yes, that's me", then their number (raw; '' = give them a church number) and a PIN: the account gets its sign-in
     *  address and, in one write, its access entry (roles/{address}), pinLogins/{number} and the spent code. Resolves { login } – the session
     *  starts with begin(). Rejects 'pin/number' | 'pin/taken' | 'pin/off' | 'codes/used' | 'codes/error'. */
    function confirmCode(rawNumber, pin) {
      if (!claim || !auth.currentUser) return Promise.reject(fail('codes/error'));
      var inv = claim.invite, user = auth.currentUser, uid = user.uid, login, v = 1, had = null;
      var pick = rawNumber ? Promise.resolve(pinLogin(rawNumber, inv.dial)) : newChurchNumber();
      return pick.then(function (l) {
        login = l; if (!login) throw fail('pin/number');
        return doc('pinLogins/' + login).get();
      }).then(function (s) {
        // The next version of the address is hard to guess, so nobody can take it first (rules review S3); the rules only ask that it is larger
        var r = new Uint32Array(1); (window.crypto || window.msCrypto).getRandomValues(r);
        had = s.exists ? s.data() : null; v = (had ? (+had.v || 0) : 0) + 1 + (r[0] % 1000000);
        var tries = 0;
        // Link the PIN to this account (the same account id). If someone took that address first, the next version is used.
        var link = function () {
          return user.linkWithCredential(fb.auth.EmailAuthProvider.credential(pinAddress(login, v), pin)).catch(function (e) {
            if (e && e.code === 'auth/email-already-in-use' && ++tries < 5) { v++; return link(); }
            throw fail(e && (e.code === 'auth/operation-not-allowed' || e.code === 'auth/admin-restricted-operation') ? 'pin/off' : e && e.code === 'auth/email-already-in-use' ? 'pin/taken' : (e && e.code) || 'codes/error');
          });
        };
        return link();
      }).then(function () { return user.getIdToken(true); }).then(function () {
        var b = fs.batch();
        b.set(doc('roles/' + pinAddress(login, v)), { role: 'member', roles: ['member'], personId: inv.personId, also: [], people: {}, invite: claim.code, name: inv.name || '', linkedAt: now(), login: login, pinV: v, uid: uid });
        b.set(doc('pinLogins/' + login), { v: v, uid: uid });
        b.set(doc('invites/' + claim.code), Object.assign({}, inv, { usedBy: uid, usedAt: now() }));
        return b.commit().catch(function (e) { throw fail(e && e.code === 'permission-denied' ? (had ? 'pin/taken' : 'codes/used') : (e && e.code) || 'codes/error'); });
      }).then(function () {
        claim = null;
        return { login: login };
      }, function (e) {
        // Nothing was linked: an account that got the address but not the rest is removed (the address is free again), and
        // the phone signs in anonymously again so the person can try once more with the same code
        var u = auth.currentUser, drop = Promise.resolve();
        if (isPin(u)) { codeQuiet = true; drop = u.delete().then(function () { return auth.signInAnonymously(); }).catch(function () {}); }
        return drop.then(function () { throw e && /^(pin|codes)\//.test(e.code || '') ? e : fail('codes/error'); });
      });
    }
    /** After the PIN is chosen (and a church number shown): open Church & Trellis as that member. */
    function begin() { claiming = false; if (auth.currentUser) startSession(auth.currentUser); }
    /** "No, that isn't me" (or the code didn't work): nothing is linked, and the anonymous sign-in is dropped. */
    function cancelCode() {
      claim = null; claiming = false;
      if (!(auth && auth.currentUser && (auth.currentUser.isAnonymous || isPin(auth.currentUser)))) return Promise.resolve();
      codeQuiet = true;
      return auth.signOut().catch(function () {});
    }
    /** Sign in with a number (or church number) and PIN. Rejects 'pin/number' | 'pin/unknown' | 'pin/wrong' | 'pin/busy' | 'pin/off' | … */
    function signInPin(rawNumber, pin) {
      // The number is looked up only once the phone has signed in (anonymously, as for a code): a stranger can't simply ask
      // whether a number belongs to the church (rules review S1). That sign-in opens nothing (claiming) and goes again on a mistake.
      claiming = true;
      var anon = auth.currentUser ? Promise.resolve() : auth.signInAnonymously().catch(function (e) {
        throw fail(e && (e.code === 'auth/admin-restricted-operation' || e.code === 'auth/operation-not-allowed') ? 'pin/off' : e && e.code === 'auth/too-many-requests' ? 'pin/busy' : 'pin/error');
      });
      return anon.then(function () {
        return doc('pinLogins/dial').get().then(function (s) { return s.exists ? s.data().dial : ''; }, function () { return ''; });
      }).then(function (dial) {
        var login = pinLogin(rawNumber, dial); if (!login) throw fail('pin/number');
        return doc('pinLogins/' + login).get().then(function (s) {
          if (!s.exists) throw fail('pin/unknown');
          claiming = false;
          return auth.signInWithEmailAndPassword(pinAddress(login, s.data().v), String(pin || '')).catch(function (e) {
            var c = e && e.code;
            throw fail(c === 'auth/too-many-requests' ? 'pin/busy' : c === 'auth/operation-not-allowed' ? 'pin/off' :
              /wrong-password|invalid-credential|invalid-login-credentials|user-not-found|invalid-password/.test(c || '') ? 'pin/wrong' : c || 'pin/error');
          });
        });
      }).catch(function (e) {
        claiming = false;
        var u = auth.currentUser, out = u && u.isAnonymous ? (codeQuiet = true, auth.signOut().catch(function () {})) : Promise.resolve();
        return out.then(function () { throw e && /^pin\//.test(e.code || '') ? e : fail(e && e.code === 'unavailable' ? 'pin/offline' : 'pin/error'); });
      });
    }
    var claiming = false, codeQuiet = false;   // while a code is being used, its sign-in doesn't open a session yet
    function startCodeSession(u) {
      if (claiming) return;
      if (u.isAnonymous) { codeQuiet = true; return auth.signOut().then(function () { onState({ stage: 'signedOut' }); }); }   // a code left half-used
      var email = String(u.email).toLowerCase(), g = authGen;
      onState({ stage: 'loading', email: '', step: 'checking' });
      var get = function () { return offlineNow() ? doc('roles/' + email).get({ source: 'cache' }).catch(function () { return doc('roles/' + email).get(); }) : doc('roles/' + email).get().catch(function (e) { if (overQuota(e)) { quotaTell(); return doc('roles/' + email).get({ source: 'cache' }); } throw e; }); };
      ownCopy(email).then(get).then(function (snap) {
        if (g !== authGen) return;
        if (!snap.exists) {   // switched off by the church (or never finished): they need a new code
          if (!(snap.metadata && snap.metadata.fromCache)) wipe();
          officeOut(); codeQuiet = true;
          return auth.signOut().then(function () { onState({ stage: 'signedOut', message: 'unlinked' }); });
        }
        var r = snap.data();
        session = { email: email, code: true, login: r.login || '', role: 'member', personId: r.personId || '', langs: [], can: [], standInFrom: 0, standInTo: 0, household: [] };
        subscribe();
      }).catch(function (e) {
        if (g !== authGen) return;
        if (e && e.code === 'permission-denied') { officeOut(); codeQuiet = true; return auth.signOut().then(function () { onState({ stage: 'signedOut', message: 'unlinked' }); }); }
        if (overQuota(e)) return onState({ stage: 'error', reason: 'quota', message: QUOTA_MSG.replace('{time}', quotaReset()) });
        onState({ stage: 'error', message: offlineNow() ? 'You’re offline, and this device has no copy of Church & Trellis yet. Connect to the internet once, then it will open offline too.' :
          'Church & Trellis couldn’t load. Check your internet connection and refresh the page.' });
      });
    }
    /** Signed in with a number and PIN? Resolves to that number ('c…' for a church number), or '' for an email sign-in. */
    function isCodeSession() { return session && session.code ? session.login || 'pin' : ''; }

    /* Administrators: give codes, see and switch off PIN sign-ins */
    var CODE_CHARS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ', CODE_DAYS = 14;
    function newCode() {
      var out = '', a = new Uint32Array(8); (window.crypto || window.msCrypto).getRandomValues(a);
      for (var i = 0; i < 8; i++) out += CODE_CHARS[a[i] % CODE_CHARS.length];
      return out;
    }
    /** A new code for a person: resolves { code, expires }. Their unused older codes go, and so does a PIN sign-in they
     *  already have (a new code is for a forgotten PIN or a new number). mobile = their cellphone number, to fill in. */
    function codeGive(pid, name, mobile, dial) {
      var code = newCode(), expires = Date.now() + CODE_DAYS * 864e5;
      return Promise.all([codesUnused(pid), devicesOf(pid)]).then(function (r) {
        var b = fs.batch();
        r[0].forEach(function (c) { b.delete(doc('invites/' + c)); });
        r[1].forEach(function (d) { b.delete(doc('roles/' + d.id)); });
        var inv = { personId: pid, name: name, role: 'member', expires: expires, by: session.personId || '', createdAt: now() };
        if (mobile) inv.mobile = String(mobile);
        if (dial) { inv.dial = String(dial); b.set(doc('pinLogins/dial'), { dial: String(dial) }); }
        b.set(doc('invites/' + code), inv);
        return b.commit();
      }).then(function () { return { code: code, expires: expires }; });
    }
    function codesUnused(pid) {
      return fs.collection('invites').where('personId', '==', pid).get().then(function (s) { return s.docs.filter(function (d) { return !(d.data() || {}).usedBy; }).map(function (d) { return d.id; }); });
    }
    /** A person's PIN sign-ins: their access entries with a number ([{ id: the address, login, linkedAt }], Administrators). */
    function devicesOf(pid) {
      return fs.collection('roles').where('personId', '==', pid).get().then(function (s) {
        return s.docs.filter(function (d) { return PIN_RE.test(d.id); }).map(function (d) { var x = d.data() || {}; return { id: d.id, login: x.login || '', linkedAt: x.linkedAt || null }; });
      });
    }
    function deviceRemove(id) { if (!PIN_RE.test(id)) return Promise.reject(new Error('not a PIN sign-in')); local['roles/' + id] = null; return doc('roles/' + id).delete(); }
    /** No access, left, or died: every PIN sign-in and unused code of this person goes (Administrators). */
    function codesDrop(pid) {
      return Promise.all([devicesOf(pid), codesUnused(pid)]).then(function (r) {
        if (!r[0].length && !r[1].length) return;
        var b = fs.batch();
        r[0].forEach(function (d) { b.delete(doc('roles/' + d.id)); });
        r[1].forEach(function (c) { b.delete(doc('invites/' + c)); });
        return b.commit();
      }).catch(function (e) { console.error('sign-in codes', e && e.code); });
    }

    /** Someone sharing the sign-in chose who they are (or switched): load Church & Trellis as that person. */
    function usePerson(h) {
      session.role = h.role; session.personId = h.personId; session.langs = h.langs; session.can = h.can;
      try { localStorage.setItem(WHO_KEY + session.email, h.personId); } catch (x) {}
      subscribe();
    }
    function choose(pid) {
      var h = session && session.household.filter(function (x) { return x.personId === pid; })[0]; if (!h) return;
      // Someone else on this shared sign-in: the office's sign-in was the last person's. The last one is who this device remembers – before
      // anybody has chosen, session.personId is only the first name on the list, not the person who was here
      var last = ''; try { last = localStorage.getItem(WHO_KEY + session.email) || ''; } catch (x) {}
      if (pid !== last) officeOut();
      stop(); previewRole = ''; previewCare = ''; previewLib = false;
      onState({ stage: 'loading', email: session.email });
      usePerson(h);
    }
    /** The people sharing this sign-in (empty when it is just one person). */
    function household() { return session ? session.household.slice() : []; }

    /** What to load for each role – mirrors firestore.rules, so no request is refused. */
    var apartSeen = {};   // the ids seen in apart since this load: their copy in groups is an old one
    function plan() {
      var me = session.personId, r = role(), staff = is('admin', 'pastor', 'rosters', 'kids'), p = [];
      var COLL = { leaveConfig: 'leave', detailsMe: 'details', consentsMe: 'consents', consentsMed: 'consents', consentsPhotos: 'consents', messagesTo: 'messages', messagesFrom: 'messages', serveSwapsFrom: 'serveSwaps', serveSwapsTo: 'serveSwaps', serveSwapsTeam: 'serveSwaps', awayAsksMe: 'awayAsks', remindPrefsMe: 'remindPrefs', crewsMe: 'crews', leaderBodiesOpen: 'leaderBodies', leaderBodiesMine: 'leaderBodies', loansMe: 'loans' };
      // whole: a whole list (no condition), which may be opened from the device's copy and what changed (032)
      var add = function (key, ref) { var c = COLL[key] || key; p.push({ key: key, ref: ref, coll: c, whole: wholeRefs.indexOf(ref) >= 0 && !!GONE_LISTS[c] }); };
      var coll = function (c) { var r = fs.collection(c); wholeRefs.push(r); return r; }, own = function (c, field) { return fs.collection(c).where(field || 'personId', '==', me); };
      add('settings', doc('settings/church'));
      if (is('admin') && !previewRole) add('brochure', doc('brochures/church'));
      add('leaveConfig', doc('leave/config'));
      // The church directory; attendees (Basic access, not Church Partners) only when Settings → Attendees lets them, and
      // otherwise at most Church Partners' names (names). The rules decide for a real attendee (what they may not read
      // stays empty); "View as" an attendee follows the settings already loaded.
      // Basic access: asked for once their own record and the settings are known (Church Partner or attendee) – see extras()
      var seenSt = lastSettings || {}, att = r === 'attendee', attCan = window.Msg ? Msg.attendeeCan(seenSt) : ['names'];
      if (r !== 'member' && (!att || attCan.indexOf('directory') >= 0)) add('directory', coll('directory'));
      if (r === 'admin' || r === 'pastor' || (att && (attCan.indexOf('names') >= 0 || attCan.indexOf('directory') >= 0))) add('names', coll('names'));
      // Every adult's name, for Midweek Group leaders adding people (pickNames); who those leaders are (lifeLeaders/all).
      // Administrators and Pastors keep both in step; a leader is given the names in extras(), once their groups are known.
      if (is('admin', 'pastor')) { add('pickNames', coll('pickNames')); add('lifeLeaders', doc('lifeLeaders/all')); }
      if (is('admin')) add('customGroups', coll('customGroups'));
      else {
        add('customGroupsChurch', coll('customGroups').where('visibility', '==', 'church'));
        add('customGroupsMine', coll('customGroups').where('memberIds', 'array-contains', me));
      }
      add('applicationDocuments', coll('applicationDocuments'));
      if (staff) add('contacts', coll('contacts'));   // staff and leaders: home address and spouse of people who agreed to share them
      ['teams', 'positions', 'services'].forEach(function (c) { add(c, coll(c)); });
      add('rosterConfig', doc('rosterConfig/main'));                  // the roster's own switches (one record)
      // Roster reminders (js/remind.js): their own choices; Administrators, Pastors and Roster coordinators everyone's, to keep the robot's
      // copy of each address right (firestore.rules remindPrefs). No address or number is in these.
      if (is('admin', 'pastor', 'rosters')) add('remindPrefs', coll('remindPrefs')); else add('remindPrefsMe', doc('remindPrefs/' + me));
      if (staff) add('rosterPeriods', coll('rosterPeriods'));         // each month's state; team leaders who aren't staff: extras()
      // Dates away (approved leave, dates only): Administrators, the people who make rosters (shown there only as "Away") and the
      // stand-in approver see everyone's; the Rector too, once the settings are known (extras()); everyone else only their own
      add('away', is('admin', 'rosters', 'kids') || may('rosters') || standingIn() ? coll('away') : own('away'));
      if (staff) {
        add('people', coll('people'));
        add('families', coll('families'));
        ['skills', 'assignments', 'groups', 'blockouts'].forEach(function (c) { add(c, coll(c)); });
      } else {
        add('people', doc('people/' + me));
        ['skills', 'blockouts'].forEach(function (c) { add(c, own(c)); });
        // Never drafts: their own published turns. Until the existing rosters are prepared (rosterConfig draftsOn) older turns have no
        // state, so those are asked for as before – see extras(), once that is known
        add('assignments', own('assignments').where('state', '==', 'published'));
        add('groups', coll('groups').where('memberIds', 'array-contains', me));
      }
      // Keep apart groups and private requests: the church office only (firestore.rules apart), never in "View as"
      if (rosterer()) add('apart', fs.collection('apart'));
      // Care groups: Administrators and Pastors see all; everyone else their own group (and its members' cards, loaded
      // once the group is known – see shares())
      add('careGroups', previewCare ? doc('careGroups/' + previewCare) : is('admin', 'pastor') ? coll('careGroups') : coll('careGroups').where('memberIds', 'array-contains', me));   // "View as" a carer: that group
      // Messages (js/messages.js): Administrators and Pastors see them all; everyone else those sent to them and their own.
      // Message groups: Administrators and Pastors all; everyone else the groups they are in.
      if (is('admin', 'pastor')) { add('messages', coll('messages')); add('msgGroups', coll('msgGroups')); }
      else { add('messagesTo', coll('messages').where('to', 'array-contains', me)); add('messagesFrom', own('messages', 'fromId')); add('msgGroups', coll('msgGroups').where('memberIds', 'array-contains', me)); }
      // Leadership groups (js/leaders.js): Administrators and Pastors see them all; everyone else the open ones and their own.
      // The Archive follows from them and from the settings, so it is asked for once those are known – see extras().
      if (is('admin', 'pastor')) add('leaderBodies', coll('leaderBodies'));
      else { add('leaderBodiesOpen', coll('leaderBodies').where('open', '==', true)); add('leaderBodiesMine', coll('leaderBodies').where('memberIds', 'array-contains', me)); }
      // Library (js/library.js): everyone sees the books – asked for only when the Library opens (need('books'), with the
      // librarians' "not a duplicate" list); Administrators every loan, everyone else their own
      // (a librarian who isn't an Administrator: every loan, once the settings say who the librarians are – see extras())
      if (is('admin')) add('loans', coll('loans')); else add('loansMe', own('loans'));
      // Offers to serve: roster coordinators and Administrators answer them all; everyone else sees their own
      // ("View as" by the Rector: everyone's offers only if they may answer them themselves – the rules check their own sign-in)
      var realRoster = !previewRole || session.role === 'admin' || (session.can || []).indexOf('rosters') >= 0;
      add('serveOffers', (is('admin', 'rosters') || may('rosters')) && realRoster ? coll('serveOffers') : own('serveOffers'));
      // Taking someone's place on a turn (serveSwaps, id = the turn's id) and "Are you away?" before planning (awayAsks):
      // the roster team sees them all; everyone else the ones they asked or were asked, and the asks sent to them
      // Who's serving at each service (crews, id = the service's id: names and positions only), for the people serving there
      if ((is('admin', 'rosters') || may('rosters')) && realRoster) { add('serveSwaps', coll('serveSwaps')); add('awayAsks', coll('awayAsks')); add('crews', coll('crews')); add('teamPools', coll('teamPools')); }
      else {
        add('serveSwapsFrom', own('serveSwaps', 'fromId')); add('serveSwapsTo', coll('serveSwaps').where('toId', '==', me)); add('serveSwapsTeam', coll('serveSwaps').where('toIds', 'array-contains', me)); add('awayAsksMe', coll('awayAsks').where('people', 'array-contains', me));
        if ((lastSettings || {}).crewView !== false) add('crewsMe', coll('crews').where('people', 'array-contains', me));
      }
      // Changes to family details people asked for: Administrators check them all; everyone else sees their own
      add('detailChanges', may('people') ? coll('detailChanges') : own('detailChanges'));
      // Applications to become a Church Partner: Administrators and Pastors read them all; everyone else their own
      add('partnerApps', is('admin', 'pastor') ? coll('partnerApps') : own('partnerApps'));
      // Translations: the approved wording for everyone; suggestions – Administrators all, checkers their languages, everyone their own
      add('words', coll('words'));
      if (may('words')) add('wordIdeas', coll('wordIdeas'));
      else {
        add('wordIdeasMe', own('wordIdeas'));
        (previewRole ? [] : session.langs || []).forEach(function (l) { COLL['wordIdeas_' + l] = 'wordIdeas'; add('wordIdeas_' + l, coll('wordIdeas').where('lang', '==', l)); });
      }
      if (is('admin', 'pastor')) { add('details', coll('details')); add('consents', coll('consents')); }
      else {
        add('detailsMe', doc('details/' + me));
        add('consentsMe', own('consents'));
        if (r === 'kids') {
          add('details', coll('details').where('familyRole', '==', 'child'));
          add('consentsMed', coll('consents').where('purpose', '==', 'Children’s medical notes'));
          add('consentsPhotos', coll('consents').where('purpose', '==', 'Photos'));
        }
      }
      if (r === 'kids' && !previewRole) add('medical', coll('medical'));   // "View as": an Administrator may not read these
      // Responsible adults and collection restrictions: Administrators, Pastors, Children's ministry; others only links to themselves
      if (is('admin', 'pastor', 'kids')) { add('guardians', coll('guardians')); add('noCollect', coll('noCollect')); }
      else add('guardians', fs.collection('guardians').where('adultId', '==', me));
      if (r === 'pastor' && !previewRole) add('notes', coll('notes'));
      if (is('admin', 'pastor')) add('officeNotes', coll('officeNotes'));
      if (may('import')) { add('elvantoSync', coll('elvantoSync')); add('robotStatus', coll('robotStatus')); add('elvantoFound', coll('elvantoFound')); }
      else add('elvantoSync', own('elvantoSync'));
      if (may('privacy')) ['dsr', 'breaches'].forEach(function (c) { add(c, coll(c)); });   // the audit log: only when Privacy → Audit log opens, a page at a time (auditPage())
      if (may('settings')) add('emailPrompts', coll('emailPrompts'));
      // Everyone's leave: Administrators; the Rector once the settings are known (extras()); the stand-in approver while standing in
      if (is('admin')) { add('leaveRequests', coll('leaveRequests')); add('leaveAdjustments', coll('leaveAdjustments')); add('leaveCheck', coll('leaveCheck')); }   // and the Leave Manager check (firestore.rules leaveCheck)
      else if (standingIn()) { add('leaveRequests', coll('leaveRequests')); add('leaveAdjustments', own('leaveAdjustments', 'staffId')); }
      else { add('leaveRequests', own('leaveRequests', 'staffId')); add('leaveAdjustments', own('leaveAdjustments', 'staffId')); }
      return p;
    }

    var lastSettings = null;   // the church's settings as last loaded (for "View as" an attendee)
    var quotaLoad = false;     // this load was refused (in part) because the day's free allowance is used up
    /* ---------- "download only what changed" (roadmap 032; docs/architecture/tasks/032-only-what-changed.md) ----------
     * The lists in GONE_LISTS carry _at on every record: the server's time of its last change (firestore.rules okAt). A list that
     * this device has loaded before (same sign-in, person and access) is opened from the device's own copy, and the database is
     * asked only for records with _at after the newest one this device has seen (minus 15 seconds: EARLIER), plus the gone/ records of what
     * was deleted meanwhile. Firebase charges only for those, however long the device was away. A full load as before: the first
     * time, every 14 days (the owner, 23 Dec 2026; it was 3), after any change of access, while viewing as another role, on a shared or
     * public computer, offline, and whenever the copy looks wrong (fewer or more records than last time, or records without _at, which the
     * Administrator's app then stamps – a few thousand a day). Everything here is only about when a list is downloaded, never about who may see it.
     * What the device remembers of a list (syncRecs) changes only on an answer from the database itself, never on one from the device's copy
     * (fromCopy): a full load that is refused (the day's free allowance) or cut off leaves the old one as it was, and that is still true, because
     * the copy can only have become newer. One record per list: { at: the newest change seen, gone: deletions are known up to here, n: how many
     * records, full: when the whole list last came from the database, dead: { id: time } of records deleted since then, v: REC_V }.
     * Deletion notes are read once (reads-gone-notes, 24 Dec 2026). Each of the three places (GONE_TIER) is asked only for the notes since the
     * oldest "gone" of the lists it is asked for (goneFrom), and "gone" moves on to goneUpTo: the newest database time this device had seen, in
     * any list or note, before the opening's questions about deletions were asked – not only the newest change of that one list, which for a
     * list nobody touches is weeks ago – or to the newest note in the answer of the list's own place, if that is later (startDelta). It is kept
     * for each list, not for each place, so that a list which didn't get its own answer from the database (refused, cut off, only from the
     * copy, or not opened at all this time) holds its place back until it does.
     * Pages left open (reads-open-pages, 24 Dec 2026). A page that opened with a full download goes over to "only what changed" as soon as it
     * can (startFull goOver), so that a computer that sleeps and wakes is charged for what changed and not for every list again; and each
     * place's notes are listened to while the page is open (listenGone), so a record someone else deletes leaves the screen at once. */
    var GONE_LISTS = { people: 1, details: 1, directory: 1, names: 1, pickNames: 1, contacts: 1, families: 1, consents: 1, skills: 1,
      assignments: 1, guardians: 1, officeNotes: 1, teams: 1, positions: 1, services: 1, groups: 1, messages: 1, blockouts: 1, away: 1 };
    var SYNC_KEY = here('church_hub_sync:'), STAMP_KEY = here('church_hub_stamps'), FULL_EVERY = 14 * 864e5, EARLIER = 15000, GONE_EARLIER = 60000, REC_V = 2, FULL_EVERY_V1 = 3 * 864e5;   // V1: a record made by an older version is trusted only as long as that version trusted it
    /* How far each question reaches back before the newest time already seen. _at is the database's time for the request, and the record can be read
     * a moment later, when it has been saved: a record can become visible a little after one with a later time. EARLIER, for changed records: 15
     * seconds covers that (each save is one request; one that waited offline, or is tried again, gets its time when it reaches the database), and
     * the full download every 14 days is the net. It was a minute until 24 Dec 2026: after many records of one list had been saved together,
     * every device read them all again at every opening until that list had a later change; now only those of the last 15 seconds before the
     * newest. GONE_EARLIER, for deletion notes, stays a minute: a change that was missed comes right with the record's next change, but a deleted
     * record never changes again and would stay on the screen until the next full download – and the notes of one minute are few. */
    var syncReal = false, stampOn = false, syncRecs = {}, atMax = {}, atOf = {}, noAt = {}, noAtIds = {}, deltaIds = {}, wholeRefs = [], subGen = 0, mode = {};
    /* A database time (never this device's clock) that had passed before this opening asked any place but the public one for its deletions, and
     * before it asked for any list: whatever was deleted up to then is in each place's answer, and in a whole list the database sends now. It
     * is the newest time in this device's memory, or the newest public note (the public place is asked first, alone). Never raised by
     * another place's note (the places are answered one after another: a deletion may lie in between), nor by a change that arrives after the
     * answers: this device hasn't been told of what was deleted in between. */
    var goneUpTo = 0;
    /* While the page is open: heard – every deletion note its listeners have brought ('list~id': time); liveGone – each place listened to: { ok: the
     * database itself has answered, newest: its newest note, size: how many notes the question holds }; knows – the lists for which everything
     * deleted before that question is known, so their mark may move on with it (moveMark); tried – the lists that went over from the whole list
     * to "only what changed", or tried to (true): once each. A list still waiting to: what to call when its place has answered. */
    var heard = {}, liveGone = {}, knows = {}, tried = {};
    try { stampOn = localStorage.getItem(STAMP_KEY) === '1'; } catch (x) {}
    function serverTime() { return fb.firestore.FieldValue.serverTimestamp(); }
    /** Does a save to this path carry _at (and leave a gone/ record when deleted)? Only once the database's rules know them. */
    function stamps(path) { var b = String(path).split('/'); return stampOn && b.length === 2 && !!GONE_LISTS[b[0]]; }
    /* Where a list's deleted-record notes go, so only people who may read the whole list read them (rules review G1; firestore.rules
     * goneNote): gone – anyone; goneStaff – the staff; goneOffice – Administrators and Pastors (person-keyed lists they alone read). */
    var GONE_TIER = { teams: 'gone', positions: 'gone', services: 'gone', away: 'gone', groups: 'gone', directory: 'gone', names: 'gone',
      people: 'goneStaff', families: 'goneStaff', consents: 'goneStaff', skills: 'goneStaff', assignments: 'goneStaff', guardians: 'goneStaff',
      messages: 'goneStaff', blockouts: 'goneStaff', pickNames: 'goneStaff', contacts: 'goneStaff', details: 'goneOffice', officeNotes: 'goneOffice' };
    /* The whole lists asked for in extras(), once the settings and the person's own record are known: the church directory and the names for Basic
     * access, every adult's name for a Midweek Group's leader, everyone's days away for the Rector. They are opened and followed like the whole
     * lists of plan() (startLater) – when the person may read the place of their deletion notes: a group's leader who isn't staff may not read
     * goneStaff, so their pickNames:lead is listened to whole, as before. */
    var LATER = { directory: 1, names: 1, 'pickNames:lead': 1, 'away:all': 1 };
    function laterTier(k) { return GONE_TIER[k.split(':')[0]]; }
    function tierReadable(t) { return t === 'gone' ? true : t === 'goneStaff' ? is('admin', 'pastor', 'rosters', 'kids') : t === 'goneOffice' ? is('admin', 'pastor') : false; }
    function stamped(path, data) { return stamps(path) && data ? Object.assign({}, data, { _at: serverTime() }) : data; }
    /** Delete a record; one of the GONE_LISTS leaves gone/{list}~{id} in the same write, so other devices drop it too. */
    function delDoc(path, had, was, also, noPage) {
      // also(batch): more that must be in the same write, whichever way it goes (serveStop)
      // A note only with a record this device knows exists (the rules allow one only in the write that deletes a real record, G2);
      // if the note is refused anyway, the record is still deleted (other devices catch up at their next full load).
      // had: whether it existed, when the caller has already marked it deleted here (del)
      // was: the record, when the caller has it (a team leader's turn: the note then also says who was on it, see takenOff)
      // noPage: a place of a service that is being deleted: the lines of all its places go together, in a write of their own (pageWithout)
      var there = had === undefined ? known(path) !== null : had, b = path.split('/'), off = there ? takenOff(b, was) : null;
      var withNote = function (more, ym) {
        var w = fs.batch();
        w.delete(doc(path)); w.set(doc(GONE_TIER[b[0]] + '/' + b[0] + '~' + b[1]), Object.assign({ c: b[0], id: b[1], _at: serverTime() }, more));
        if (ym) w.update(doc(PAGES + '/' + ym), fpath('t', b[1]), fvDel(), '_at', serverTime());
        if (also) also(w);
        return w.commit();
      };
      var orElse = function (next) { return function (e) { if (e && e.code === 'permission-denied') return next(); throw e; }; };
      var alone = function () { if (!also) return doc(path).delete(); var w = fs.batch(); w.delete(doc(path)); also(w); return w.commit(); };
      var usual = function () { return there && stamps(path) ? withNote().catch(orElse(alone)) : alone(); };
      var plainly = function () { return off ? withNote(off).catch(orElse(usual)) : usual(); };
      // A published place whose line is on a roster page this phone knows: the line comes off in the same write. A page may never stop a deletion: refused, or
      // no such page, and it goes as it always did; the church office's app then takes the line off (pagesCheck)
      var page = there && stamps(path) && !noPage ? pageWith(b, was) : '';
      if (b.length === 2 && b[0] === 'assignments') rp.gone[b[1]] = 1;
      var out = takeOut(path);
      return (page ? withNote(off, page).catch(function (e) { if (e && (e.code === 'permission-denied' || e.code === 'not-found')) return plainly(); throw e; }) : plainly()).then(function (r) { out.done(); return r; }, function (e) { delete rp.gone[b[1]]; out.back(); throw e; });   // refused with off: the database still has the older rules
    }
    /** A record this device deletes leaves the lists it opened from "only what changed" at once: Firestore doesn't tell such a list of an old
     *  record that goes, so it would be back on the screen when the lists are next drawn. A whole list needs nothing: Firestore takes it out
     *  itself. done: the database has deleted it (remembered, like one deleted elsewhere); back: it was refused, so it is shown again. */
    function takeOut(path) {
      var b = path.split('/'), id = b[1], gen = subGen, was = {};
      if (b.length === 2 && GONE_LISTS[b[0]]) Object.keys(raw).forEach(function (k) {
        if (!mode[k] || listName(k) !== b[0] || !raw[k][id] || !syncRecs[k]) return;
        was[k] = raw[k][id];   // (a whole list: only in case it goes over to "only what changed" before the database has answered)
        if (mode[k] === 'delta') { delete raw[k][id]; syncRecs[k].n--; }
      });
      var each = function (f) { if (gen === subGen) Object.keys(was).forEach(function (k) { if (mode[k] === 'delta' && syncRecs[k] && raw[k] && !raw[k][id]) f(k, syncRecs[k]); }); };   // not when it was saved again meanwhile (Undo)
      return {
        done: function () { each(function (k, r) { (r.dead = r.dead || {})[id] = Math.max((atOf[k] || {})[id] || 0, atMax[k] || 0, r.at); }); },
        back: function () { each(function (k, r) { raw[k][id] = was[k]; r.n++; if (ready) rebuildSoon(true); }); }
      };
    }
    /** A team leader (not the roster team) takes someone off a published turn: who was on it, its team and which leader, so the rules can check the
     *  "no longer needed" message once the turn is gone (firestore.rules goneStaff takenOff). Never a draft, nor someone who said no. */
    function takenOff(b, was) {
      if (b.length !== 2 || b[0] !== 'assignments' || !was || rosterer() || RosterCore.isDraft(was) || was.status === 'declined' || !was.personId || !was.teamId) return null;
      return { personId: was.personId, teamId: was.teamId, by: user ? user.id : session.personId };
    }
    function atMs(v) { return !v ? 0 : typeof v.toMillis === 'function' ? v.toMillis() : typeof v.seconds === 'number' ? Math.round(v.seconds * 1000) : 0; }
    /** A record as the screens see it: without _at (noted per list, for the next "what changed" question). */
    function plain(key, id, d) {
      if (!d || d._at === undefined) { if (d && GONE_LISTS[listName(key)]) { noAt[key] = (noAt[key] || 0) + 1; if ((noAtIds[key] = noAtIds[key] || []).length < 3000) noAtIds[key].push(id); } return d; }
      var t = atMs(d._at); (atOf[key] = atOf[key] || {})[id] = t; if (t > (atMax[key] || 0)) atMax[key] = t;
      var o = {}; Object.keys(d).forEach(function (k) { if (k !== '_at') o[k] = d[k]; }); return o;
    }
    /** All the records of an answer (a list, or one document), without _at. */
    function fromSnap(key, snap) {
      var m = {}; noAt[key] = 0; noAtIds[key] = [];
      if (snap.docs) snap.docs.forEach(function (d) { m[d.id] = plain(key, d.id, d.data()); });
      else if (snap.exists) m[snap.id] = plain(key, snap.id, snap.data());
      return m;
    }
    function syncKey() { return SYNC_KEY + session.email + ':' + session.personId + ':' + session.role + ':' + (session.can || []).slice().sort().join(','); }
    function syncLoad() {
      syncRecs = {};
      if (!session || sharedComputer()) return;
      try { syncRecs = JSON.parse(localStorage.getItem(syncKey()) || '{}') || {}; } catch (x) { syncRecs = {}; }
    }
    function syncSave() {
      // Never what was loaded while viewing as another role, with no copy on the device beside it, or on a day the allowance is used up (quotaLoad)
      if (!session || !syncReal || sharedComputer() || noCopy || !stampOn || quotaLoad) return;
      if (stale()) return;   // what it knew when it let go was saved then; another tab may have written newer marks since
      try {
        // The same person with another role or other Pastor's ticks: not reused. The other people on a shared sign-in keep theirs
        Object.keys(localStorage).forEach(function (k) { if (k.indexOf(SYNC_KEY + session.email + ':' + session.personId + ':') === 0 && k !== syncKey()) localStorage.removeItem(k); });
        localStorage.setItem(syncKey(), JSON.stringify(syncRecs));
      } catch (x) { /* full: what was saved before stays, and is still true of the copy */ }
    }
    /** Forget what this device remembers of the lists, for everyone (sign-out, a wiped copy): the next opening is a full load. */
    function syncForget() {
      syncRecs = {};
      try { Object.keys(localStorage).forEach(function (k) { if (k.indexOf(SYNC_KEY) === 0) localStorage.removeItem(k); }); } catch (x) {}
    }
    /** Did this answer come only from this device's copy (not, or not yet, from the database)? */
    function fromCopy(snap) { return !!(snap && snap.metadata && snap.metadata.fromCache); }
    /** Is it the database's own answer, with nothing of this device's still on its way? */
    function settled(snap) { return !fromCopy(snap) && !(snap.metadata && snap.metadata.hasPendingWrites); }
    /** What a full answer from the database tells us: the newest change, how many records – unless some have no _at yet. full: when this load
     *  was first answered by the database. Never called for an answer from the device's copy (startFull): that tells nothing new.
     *  gone: a whole list from the database holds nothing that was deleted before it was asked for, so it needs none of the older notes (its
     *  place's newest note was asked for before the list was: goneSince). */
    function noteFull(key, full) {
      if (previewRole || !stampOn || noAt[key] || !GONE_LISTS[listName(key)]) { delete syncRecs[key]; return; }
      var at = atMax[key] || 0;
      syncRecs[key] = { at: at, gone: Math.max(at, upToOf(GONE_TIER[listName(key)])), n: Object.keys(raw[key] || {}).length, full: full, dead: {}, v: REC_V };
    }
    /** Up to when every deletion of this place was known before its lists were asked for: goneUpTo, or its own newest note at this opening. */
    var newestGone = {};
    function upToOf(t) { return Math.max(goneUpTo, newestGone[t] || 0); }
    /** May "only what changed" be asked for this list at all? */
    function sinceOk(s) {
      var r = syncRecs[s.key];
      return !!s.whole && stampOn && tierReadable(GONE_TIER[s.coll]) && !previewRole && !sharedComputer() && !offlineNow() && !!r && r.at > 0;
    }
    /** Can this list be opened from the copy on this device and what changed? */
    function deltaOk(s) {
      var r = syncRecs[s.key];
      return sinceOk(s) && Math.abs(Date.now() - r.full) < (r.v === REC_V ? FULL_EVERY : FULL_EVERY_V1);   // abs: a device whose clock was once wrong
    }
    /** From when must this list's deletions be asked for? Not from r.at: that moves on while a page is open, and what others delete meanwhile is
     *  only known up to r.gone (a page of before 24 Dec 2026 never heard of them while open) – so they are asked for from there, less a minute. */
    function goneFrom(r) { return (r.gone === undefined ? r.at : r.gone) - GONE_EARLIER; }
    /** Records of the device's copy without those known to be deleted: by a note in gone/ (notes), or remembered from an earlier look –
     *  unless saved again since. Firestore keeps them in its copy until the whole list is downloaded again. */
    function withoutDead(s, m, notes) {
      var r = syncRecs[s.key], ats = atOf[s.key] || {}; if (!r) return m;
      r.dead = r.dead || {};
      Object.keys(m).forEach(function (id) {
        var g = Math.max((notes && notes[s.coll + '~' + id]) || 0, r.dead[id] || 0);
        if (g && g >= (ats[id] || 0)) { delete m[id]; r.dead[id] = g; }
      });
      return m;
    }
    /** Is the database's newer rules in place (gone/ readable)? Then saves carry _at, and gone/ says what was deleted. since: { place: from when },
     *  only the places a list is opened from "only what changed" for. also: the other places this page will listen to (listenGone); of those only
     *  the newest note is asked for, one read, so that their older notes needn't be. Resolves { notes: { 'list~id': time }, newest: { place: the
     *  newest of its notes' times; none for a place that didn't answer }, sure } – sure: the database itself said so – or null (refused, or not reached). */
    function goneSince(since, also) {
      if (offlineNow()) return Promise.resolve(null);
      var sure = true;   // Firestore answers from the device's copy when it can't reach the database
      var ask = function (t) {
        var q = fs.collection(t);
        q = since[t] ? q.where('_at', '>', fb.firestore.Timestamp.fromMillis(since[t])) : q.orderBy('_at', 'desc').limit(1);   // no list needs its notes: only the newest, one read (goneUpTo, upToOf)
        return q.get().then(function (snap) { if (fromCopy(snap)) sure = false; took(t, size(snap)); return snap.docs.map(function (d) { return d.data() || {}; }); });
      };
      // The public place always (it tells us the newer rules are in place); the others only when a list of theirs is opened this way
      var list = ['gone'].concat(Object.keys(since).filter(function (t) { return t !== 'gone'; }));
      also = also.filter(function (t) { return list.indexOf(t) < 0; });
      return ask('gone').then(function (first) {
        stampOn = true; try { localStorage.setItem(STAMP_KEY, '1'); } catch (x) {}
        return Promise.all(list.slice(1).concat(also).map(function (t) { return ask(t).catch(function () { return null; }); })).then(function (rest) {
          var extra = rest.splice(list.length - 1);
          if (rest.some(function (r) { return r === null; })) return null;   // couldn't read one: load those lists in full
          var m = {}, newest = {};
          [first].concat(rest).forEach(function (notes, i) { var n = 0; notes.forEach(function (g) { var t = atMs(g._at); m[g.c + '~' + g.id] = t; n = Math.max(n, t); }); newest[list[i]] = n; });
          extra.forEach(function (notes, i) { if (notes) newest[also[i]] = notes.reduce(function (n, g) { return Math.max(n, atMs(g._at)); }, 0); });
          return { notes: m, newest: newest, sure: sure };
        });
      }, function (e) {
        if (e && e.code === 'permission-denied') { stampOn = false; syncForget(); try { localStorage.removeItem(STAMP_KEY); } catch (x) {} }   // older rules: as before (and what is saved under them has no _at, so nothing remembered may be used later)
        if (overQuota(e)) quotaTell();
        return null;
      });
    }

    /** Listen to one place's deletion notes for as long as the page is open: a record someone else deletes leaves its lists at once. Asked from the
     *  time of the look just taken (upToOf), less a minute – a time from before any list was asked for, so nothing deleted since a list's own answer
     *  can be missed. One read at an opening (Firebase charges one also when there is nothing), then one for each deletion. An answer from
     *  the device's copy tells nothing new. Refused or cut off: deletions are noticed at the next opening, as they were before, and no list goes over. */
    function listenGone(t, gen) {
      var first = true, me = liveGone[t] = { ok: false, newest: 0, size: 0 };
      var heardIt = function (snap) {
        if (gen !== subGen || fromCopy(snap)) return;
        var gone = false; me.size = snap.docs.length;
        snap.docs.forEach(function (d) {
          var g = d.data() || {}, at = atMs(g._at), k = g.c + '~' + g.id;
          if (!at || heard[k] >= at) return;   // (without a time: this device's own, not yet confirmed by the database)
          heard[k] = at; me.newest = Math.max(me.newest, at);
          Object.keys(raw).forEach(function (key) { if (mode[key] === 'delta' && listName(key) === g.c && letGo(key, g.id, at)) { gone = true; linked(key); } });
        });
        Object.keys(knows).forEach(moveMark);
        if (!me.ok) { me.ok = true; Object.keys(tried).forEach(function (k) { if (typeof tried[k] === 'function') tried[k](); }); }
        if (gone && ready) rebuildSoon(true);
        lookSoon();   // the directory's check, or a screen, may have been waiting for this place (stands)
      };
      unsubs.push(follow({ key: t }, fs.collection(t).where('_at', '>', fb.firestore.Timestamp.fromMillis(upToOf(t) - GONE_EARLIER)), function (snap) {
        if (gen !== subGen) return;
        if (first) costs[t] = {};
        took(t, Offline.cost(answer(snap), costs[t], true, Date.now())); first = false;
        heardIt(snap);
      }, function (e) { if (gen !== subGen) return; delete liveGone[t]; console.warn('Not listening to what is deleted: ' + t, e && e.code); }, heardIt));
    }
    /** A note says that this record was deleted at t: it leaves the list, unless it was saved again since (at) or this device's own save of it is
     *  still on its way (0). Remembered, because Firestore keeps it in the device's copy. True when it was in the list. */
    function letGo(key, id, t) {
      var at = (atOf[key] || {})[id], r = syncRecs[key], had = !!(raw[key] && raw[key][id]);
      if (!r || at === 0 || at === undefined || at > t) return false;
      (r.dead = r.dead || {})[id] = Math.max(r.dead[id] || 0, t);
      delete local[listName(key) + '/' + id];
      if (had) { delete raw[key][id]; r.n = sizes[key] = Object.keys(raw[key]).length; }
      return had;
    }
    /** Every deletion heard of since the page opened, for a list that has just come (from the copy, or from the whole list). */
    function letGoAll(key) {
      var pre = listName(key) + '~', any = false;
      Object.keys(heard).forEach(function (k) { if (k.indexOf(pre) === 0 && letGo(key, k.slice(pre.length), heard[k])) any = true; });
      return any;
    }
    /** Deletions of this list are known up to the newest note its own place's listener has brought – never another place's, and only for a list
     *  that the database itself has answered (knows). */
    function moveMark(key) { var r = syncRecs[key], g = liveGone[GONE_TIER[listName(key)]]; if (r && g && g.ok) r.gone = Math.max(r.gone || 0, g.newest); }

    /** Administrators: records saved before _at existed get one (once; at most STAMP_A_DAY a day, so the change itself – which every
     *  open device receives – stays well inside the day's free allowance). Until a list is done it simply keeps loading in full. */
    var STAMPED_KEY = here('church_hub_stamped_day'), STAMP_A_DAY = 2500, stamping = false;
    function stampOld() {
      if (stamping || !stampOn || previewRole || !session || !is('admin') || offlineNow() || quotaLoad || !ready) return Promise.resolve(0);
      var day = pacificDay(Date.now()), done = { day: day, n: 0 };
      try { done = JSON.parse(localStorage.getItem(STAMPED_KEY) || 'null') || done; } catch (x) {}
      if (done.day !== day) done = { day: day, n: 0 };
      var left = STAMP_A_DAY - done.n, todo = [], have = {};
      if (left <= 0) return Promise.resolve(0);
      Object.keys(noAtIds).forEach(function (key) {
        var c = listName(key); if (!GONE_LISTS[c] || mode[key] !== 'full') return;
        noAtIds[key].forEach(function (id) { var p = c + '/' + id; if (todo.length < left && !have[p] && raw[key] && raw[key][id]) { have[p] = 1; todo.push(p); } });
      });
      if (!todo.length) return Promise.resolve(0);
      stamping = true;
      var n = 0, step = function () {
        var part = todo.splice(0, 200); if (!part.length || !session) return n;
        var w = fs.batch(); part.forEach(function (p) { w.update(doc(p), { _at: serverTime() }); });
        lastWrite = Date.now();
        return w.commit().then(function () {
          n += part.length; done.n += part.length; try { localStorage.setItem(STAMPED_KEY, JSON.stringify(done)); } catch (x) {}
          return step();
        });
      };
      return step().catch(function (e) { console.warn('Stamping older records', e && (e.code || e.message)); return n; }).then(function (x) { stamping = false; return x; });
    }
    /** Administrators, once a day: gone/ records older than 90 days are cleared (every device has looked since, or loads in full). */
    function goneTidy() {
      if (!stampOn || previewRole || !session || !is('admin') || offlineNow()) return Promise.resolve(0);
      var k = here('church_hub_gone_tidy'), day = now().slice(0, 10);
      try { if (localStorage.getItem(k) === day) return Promise.resolve(0); localStorage.setItem(k, day); } catch (x) {}
      var old = fb.firestore.Timestamp.fromMillis(Date.now() - 90 * 864e5), n = 0;
      var drop = function (t, snap, keep) { took(t, size(snap)); snap.docs.forEach(function (d) { if (keep && keep(d.data() || {})) return; n++; doc(t + '/' + d.id).delete().catch(function () {}); }); };
      return Promise.all(['gone', 'goneStaff', 'goneOffice'].map(function (t) {
        return fs.collection(t).where('_at', '<', old).limit(300).get().then(function (snap) { drop(t, snap); }, function () {});
      }).concat([
        // Notes from before the three places (0.128.2–0.134.1) about lists that aren't public: anyone could read them there
        fs.collection('gone').limit(500).get().then(function (snap) { drop('gone', snap, function (g) { return GONE_TIER[g.c] === 'gone'; }); }, function () {})
      ])).then(function () { return n; });
    }
    /** Administrators, once a day: messages sent more than two years ago are deleted, at most 100 a day, quietly (Msg.old says which; docs/POPIA.md
     *  "Messages inside the app"). It reads nothing: the page holds every message, and it goes by them only once the database itself has answered for
     *  that list this session (serverSeen: the whole list; knows: what changed, and every deletion), never by the device's copy alone. One after
     *  another, each as an ordinary delete (delDoc: with its note for other devices, a "can't make it" reason with it), never waiting: with the signal
     *  gone, or another person or "View as" on the page, it stops, and the next day goes on. A refusal, or one that has gone already, stops nothing
     *  else. Resolves how many went. */
    function messagesTidy() {
      var sure = function () { return !previewRole && !!session && is('admin') && ready && !quotaLoad && !offlineNow() && !!(serverSeen.messages || knows.messages); };
      if (!sure() || typeof Msg === 'undefined') return Promise.resolve(0);
      var k = here('church_hub_pref_messagesTidy'), day = now().slice(0, 10);
      try { if (localStorage.getItem(k) === day) return Promise.resolve(0); localStorage.setItem(k, day); } catch (e) { /* private window */ }
      var gen = subGen, ats = atOf.messages || {}, n = 0;
      var dbNow = Object.keys(atMax).reduce(function (t, x) { return Math.max(t, atMax[x] || 0); }, goneUpTo);   // the database's times only, never this device's clock
      var ids = Msg.old(all('messages'), function (id) { return ats[id] === 0 ? Infinity : ats[id]; }, Date.now(), dbNow, 100);   // 0: this device's own change to it is still on its way
      var step = function () {
        if (!ids.length || gen !== subGen || !sure()) return n;
        var id = ids.shift(), p = 'messages/' + id, was = known(p); if (was === null) return step();   // deleted meanwhile, here or elsewhere
        lastWrite = Date.now(); local[p] = null;
        return delDoc(p, true, was).then(function () { n++; if (was.roster === 'declined') dropDeclineNote(id); }, function (e) {
          delete local[p]; if (overQuota(e)) ids = []; console.warn('An old message was not deleted', e && e.code);
        }).then(step);
      };
      return Promise.resolve(step()).then(function () { if (n) { audit('Deleted ' + n + (n === 1 ? ' message' : ' messages') + ' sent more than two years ago', 'messages'); rebuildSoon(true); } return n; });
    }
    if (typeof window !== 'undefined') window.addEventListener('pagehide', function () { if (session && ready) syncSave(); });

    function subscribe() {
      lastSettings = raw.settings && raw.settings.church ? copy(raw.settings.church) : lastSettings;
      rp = rpNew(); clearTimeout(pc.timer); pc = pcNew();
      db = blank(); raw = {}; ready = false; careLeadsSent = null; lifeListSent = null; lifeTried = false; standInNo = false; standInDone = false; local = {}; quotaLoad = false; sizes = {};
      mailForget(); mailGave = {};
      circleForget();   // the prayer circle's copies (js/office.js): a new sign-in or person starts afresh
      atMax = {}; atOf = {}; noAt = {}; noAtIds = {}; deltaIds = {}; wholeRefs = []; mode = {}; fromServer = {}; apartSeen = {};
      heard = {}; liveGone = {}; knows = {}; tried = {}; newestGone = {}; openGone = null; openSmall = {}; inPlan = {}; answered = {}; dirDue = null; dirOver = false; sureEnd(); sureOver = false;
      marksTidy();
      var gen = ++subGen, sources = plan(); pending = sources.length;
      var total = sources.length;
      stats.start = Date.now(); stats.loaded = 0;
      // Here (listening) less than 30 minutes ago: Firebase sends only what changed since, so it isn't charged in full
      wasLive = sharedComputer() ? 0 : Math.max(lastLive(), beat); beatStart(); heartbeat(); if (use) useOpened();   // a shared computer keeps no copy: always a full download
      onState({ stage: 'loading', email: session ? session.email : '', step: 'syncing', done: 0, total: total });
      syncLoad(); syncReal = !previewRole; fullStart(); sources.forEach(function (s) { if (s.whole) fullOf(s.key, 'wait'); });
      goneUpTo = Object.keys(syncRecs).reduce(function (t, k) { var r = syncRecs[k] || {}; return Math.max(t, r.at || 0, r.gone || 0); }, 0);
      var since = {}, small = {};   // each place from the oldest mark of its own lists: one list left behind asks further back, for its own place only
      sources.forEach(function (s) { inPlan[s.key] = 1; });
      // …and the lists that will be asked for a moment later (LATER), as far as this device remembers them: their deletions are asked for here too
      var later = Object.keys(LATER).filter(function (k) { return !inPlan[k] && syncRecs[k]; }).map(function (k) { return { key: k, coll: k.split(':')[0], whole: true }; });
      sources.concat(later).forEach(function (s) { if (deltaOk(s)) { var t = goneFrom(syncRecs[s.key]), g = GONE_TIER[s.coll]; since[g] = since[g] ? Math.min(since[g], t) : t; small[s.key] = 1; } });
      // The places to listen to: of the whole lists this person has, and may be told of the deletions of. Never in "View as" or on a shared computer
      var places = previewRole || sharedComputer() ? [] : sources.filter(function (s) { return s.whole; }).map(function (s) { return GONE_TIER[s.coll]; })
        .filter(function (t, i, a) { return a.indexOf(t) === i && tierReadable(t); });
      goneSince(since, places).then(function (gone) {
        if (gen !== subGen) return;   // stopped meanwhile (signed out, "View as")
        openGone = gone; openSmall = small;
        if (gone) {
          goneUpTo = Math.max(goneUpTo, gone.newest.gone || 0);   // the public place's newest note: it was answered before the other places were asked
          newestGone = gone.newest;
          places.forEach(function (t) { if (newestGone[t] !== undefined) listenGone(t, gen); });
        }
        sources.forEach(function (s) {
          keyColl[s.key] = s.coll;
          if (gone && small[s.key] && deltaOk(s)) startDelta(s, gone, gen, total); else startFull(s, gen, total);
        });
      });
    }
    /** One list has given its first answer (or failed): count it towards "loading…", and open Church & Trellis after the last. A list of
     *  extras() isn't waited for: it is shown when it comes. */
    function firstDone(total, s) {
      if (s.later) { if (ready) rebuildSoon(true); return; }
      var loaded = total - pending;
      if (--pending === 0) whenLoaded();
      else onState({ stage: 'loading', email: session ? session.email : '', step: 'syncing', done: loaded + 1, total: total });
    }
    /** Lists that say what else this person may ask for. */
    function linked(k) { if (k === 'settings' || k === 'people' || k === 'careGroups' || k === 'teams' || k === 'rosterConfig' || k === 'groups' || k.indexOf('leaderBodies') === 0) extras(); }
    /** What happens after any answer about a list (both ways of loading). */
    function arrived(s, m, snap, first, total) {
      stats.snaps++; stats.sizes[s.key] = Object.keys(m).length;
      if (s.key === 'careGroups' && !is('admin', 'pastor')) shares(Object.keys(m));
      linked(s.key);
      if (s.key === 'settings') { careAll(m.church); if (!is('admin', 'pastor') && raw.careGroups) shares(Object.keys(raw.careGroups)); }
      if (!snap.metadata || !snap.metadata.hasPendingWrites) forget(s.coll);
      if (!first && ready && MAILS[s.key]) { if (s.key === 'consents') mailShut = {}; mailSoon(); }
      if (first) firstDone(total, s);
      else if (ready) rebuildSoon(!(snap.metadata && snap.metadata.hasPendingWrites) && !mailOnly(s, snap));
    }
    /** Is this answer nothing but the stop keys this app has just given (mail.keys)? No screen shows them, so no page is drawn again for them:
     *  the first time, a church gets hundreds. */
    var mailGave = {};
    function mailOnly(s, snap) {
      if (s.key !== 'consents' || typeof snap.docChanges !== 'function') return false;
      var l = snap.docChanges();
      return l.length > 0 && l.every(function (c) {
        var g = mailGave[c.doc.id], x = c.type === 'removed' || !g ? {} : c.doc.data() || {};
        return !!g && x.k === g.k && !x.withdrawnAt && Date.now() - g.at < 5000;   // a moment only: a later change to the line is drawn as always
      });
    }
    /** Which of the lists the church office's app judges by (SURE: Store.staleSure) stand as the database has them – false while an answer comes
     *  only from this device's copy. Firestore says so with "metadata" answers, which it sends only when asked; those that change no record
     *  stop here, so everything else sees exactly the answers it always did. Nothing more is downloaded or charged. Everyone's leave
     *  (Administrators' leaveRequests, the Rector's leaveRequests:all) is followed the same way: the Leave Manager check's list of open
     *  bookings is made only from what the database has confirmed (syncLeaveOpen), also when it confirms that nothing changed.
     *  sure (the whole lists): told of an answer from the database that changed no record – so what this device remembers of the list may be
     *  brought up to date. Without it a full load that found nothing new would never count as one, and every opening after it would be full.
     *  aside(answer): true while another listener still answers for this list (goOver): then nothing here says whether the list stands as the
     *  database has it.
     *  The lists the directory is worked out from (DIRS), and those whenSure is asked about, are followed the same way, for `answered`: see stands. */
    var fromServer = {}, SURE = { skills: 1, services: 1, assignments: 1 }, MONTHS = { rosterPeriods: 1, rosterConfig: 1 };   // MONTHS: these too before a month is opened (Store.openDue)
    function follow(s, q, next, fail, sure, aside) {
      var leave = s.key === 'leaveRequests:all' || (s.key === 'leaveRequests' && is('admin'));
      var mails = !!MAILS[s.key] && !previewRole && is('admin', 'pastor');   // mailSure: who may be emailed
      var judged = leave || mails || (!!(SURE[s.key] || MONTHS[s.key]) && rosterer()), dir = tracked(s.key);
      if (!judged && !sure && !dir) return listen(s.key, q, false, next, fail);
      var told = false, last = '';
      return listen(s.key, q, true, function (snap, still) {
        if (dir && !(aside && aside(snap))) { answered[s.key] = settled(snap); lookSoon(); }   // after what this answer changes (next)
        if (judged && !(aside && aside(snap))) {
          var was = rosterSure(), months = monthsSure(), had = fromServer[s.key]; fromServer[s.key] = !fromCopy(snap);
          if (leave && !had && fromServer[s.key]) leaveOpenSoon();
          if (mails && !had && fromServer[s.key] && ready) mailSoon(true);
          if ((!was && rosterSure()) || (!months && monthsSure())) setTimeout(changed, 0);   // the last of them has just been confirmed: what waited for that may go on (clearDrafts, the office's lines, openDue)
        }
        var one = typeof snap.docChanges !== 'function', is1 = one ? canon((snap.exists && snap.data()) || null) : '';   // one record (rosterConfig/main) has no list of changes
        if (told && (still !== undefined ? still : one ? is1 === last : !snap.docChanges().length)) { if (sure && !fromCopy(snap)) sure(snap); return; }
        told = true; last = is1; next(snap);
      }, function (e) { if (!(aside && aside())) { if (judged) fromServer[s.key] = false; if (dir) answered[s.key] = false; } fail(e); }, true);
    }
    /** The whole list, listened to (as before 032): the first time, every 14 days, and whenever the copy can't be trusted. What the device
     *  remembers of the list stays until the database itself has answered (note): on a used-up day, or with the connection lost half-way, it is
     *  all still there at the next opening. Where the copy looked wrong, startDelta has already thrown it away.
     *  Once the database has answered, and every record has a change time, the page goes over to "only what changed" (goOver): a list listened to
     *  whole is charged whole again each time this device has been away for more than 30 minutes. The whole list is still listened to until the
     *  database has answered the new question (listenSince), so there is no moment in which a change could be missed, the screens see nothing
     *  of it, and fromServer stays as it is. Once for each list; a place whose deletions this page isn't told of (listenGone) keeps its lists whole.
     *  A list of extras() that comes from the device's copy while the database can be reached is not shown until the database has answered
     *  or refused, or the connection goes (holdCopy): the copy may still hold someone who was taken out of the directory since, and nothing
     *  here says so. */
    function startFull(s, gen, total, counted1) {
      var first = !counted1, full = 0, off = null, over = false, held = null; mode[s.key] = 'full'; deltaIds[s.key] = {}; delete knows[s.key];
      var mayGo = function () { var g = liveGone[GONE_TIER[s.coll]]; return !!full && !!g && g.ok && sinceOk(s) && !noAt[s.key] && !quotaLoad; };
      var goOver = function () {
        if (past(s, gen) || tried[s.key] !== goOver || !mayGo()) return;
        tried[s.key] = true;
        listenSince(s, gen, total, { whole: function () { if (!mayGo()) return false; over = true; off(); return true; } });
      };
      if (s.whole && !tried[s.key]) tried[s.key] = goOver;
      var note = !s.whole ? null : function (snap) { if (past(s, gen) || over || fromCopy(snap)) return; if (!full) fullOf(s.key, 'whole', snap.docs ? snap.docs.length : 0); full = full || Date.now(); noteFull(s.key, full); laterSave(s); goOver(); };
      var take = function (snap, anyway) {
        if (past(s, gen) || over) return;
        var again = !!held;   // the copy's answer was counted when it came
        if (!anyway && first && fromCopy(snap) && holdCopy(s)) {
          if (!held) { counted(s.key, snap, true); if (typeof window !== 'undefined') window.addEventListener('offline', function () { if (held) take(held, true); }, { once: true }); }   // the connection went: shown, as at an opening without one
          held = snap; return;
        }
        held = null;
        var m = fromSnap(s.key, snap);
        if (note && fromCopy(snap)) withoutDead(s, m, s.later && openGone && openGone.notes);   // from the copy: never a record this device knows is deleted
        raw[s.key] = m; counted(s.key, snap, first && !again); seen(s.key, snap);
        if (note) note(snap);
        var was = first; first = false;
        arrived(s, m, snap, was, total);
      };
      keep(s, off = follow(s, s.ref, function (snap) { take(snap); }, function (e) {
        if (past(s, gen) || over) return;
        held = null; if (!full) fullOf(s.key, 'none', 0);
        if (s.later && !overQuota(e)) return laterFailed(s, e);
        // An attendee isn't allowed the church directory (or names) unless Settings → Attendees says so: expected, not an error
        if (s.key === 'directory' || s.key === 'names') console.warn('Not loaded (not allowed): ' + s.key); else console.error('Could not load ' + s.key, e);
        var gotIt = function () {
          raw[s.key] = raw[s.key] || {};
          if (s.key === 'rosterConfig') extras();   // refused by older database rules: turns are asked for as before drafts
          if (first) { first = false; firstDone(total, s); }
          if (s.later) laterAgain(s);
        };
        if (!overQuota(e)) return gotIt();
        // The day's free allowance is used up: what this device already has is shown (it may still save – writes have their own allowance)
        quotaLoad = true; quotaTell();
        if (!first || raw[s.key]) return gotIt();
        s.ref.get({ source: 'cache' }).then(function (snap) { if (past(s, gen)) return; var m = fromSnap(s.key, snap); raw[s.key] = note ? withoutDead(s, m, s.later && openGone && openGone.notes) : m; }, function () {}).then(function () { if (!s.off) gotIt(); });
      }, note && function (snap) { if (held) take(snap); else note(snap); }));   // held, and the database says it holds the same: now it is shown
    }
    /** The copy on this device, then only the records changed since this device last looked (and what was deleted meanwhile). */
    function startDelta(s, gone, gen, total) {
      // upTo: also the newest note in the answer of this list's own place – never another place's: that answer may have come later, with a
      // record of this place deleted in between
      var rec = syncRecs[s.key], upTo = upToOf(GONE_TIER[s.coll]); rec.dead = rec.dead || {}; if (rec.gone === undefined) rec.gone = rec.at;
      s.ref.get({ source: 'cache' }).then(function (snap) {
        if (past(s, gen)) return;
        var m = fromSnap(s.key, snap), known = Object.assign({}, rec.dead), pre = s.coll + '~', from = goneFrom(rec);
        withoutDead(s, m, gone.notes);
        var n = Object.keys(m).length, lost = Object.keys(gone.notes).filter(function (k) { return k.indexOf(pre) === 0 && gone.notes[k] > from && !known[k.slice(pre.length)] && !m[k.slice(pre.length)]; }).length;
        // The copy looks wrong (records missing or too many, or saved before _at): load the whole list instead. Too few is: nothing at all, or
        // a tenth fewer than last time (as always); and a short list must also have every record it had, less those deleted since (lost) –
        // "a tenth fewer" alone would let a list of two be opened from a copy that was emptied. Never "lost" alone: it also counts records
        // made and deleted elsewhere that this copy never held, so it can make an emptied copy look complete
        var few = !n || n < rec.n * 0.9 - 2 || (rec.n <= 50 && n + lost < rec.n);
        if (noAt[s.key] || few || n > rec.n * 1.1 + 5) { if (fd) fd.odd = true; delete syncRecs[s.key]; return startFull(s, gen, total); }
        raw[s.key] = m; mode[s.key] = 'delta'; fullOf(s.key, 'part', n);
        letGoAll(s.key);   // deleted while the copy was being read
        listenSince(s, gen, total, { upTo: gone.sure ? upTo : 0 });
      }, function () { if (!past(s, gen)) { if (fd) fd.odd = true; delete syncRecs[s.key]; startFull(s, gen, total); } });
    }
    /** Listen only to the records of a list that change from now on (_at after the newest seen, less EARLIER), on top of what the page holds.
     *  o.upTo: opened from the copy (startDelta) – up to when the database itself has told this opening every deletion; 0: it hasn't.
     *  o.whole: the page still listens to the whole list (startFull goOver). Nothing here counts until the database itself has answered this
     *  question; then o.whole() lets go of the whole list – or says no (false), and everything stays as it was. */
    function listenSince(s, gen, total, o) {
      var rec = syncRecs[s.key], aside = !!o.whole, first = !aside, off = null, held = {};   // held: a record as it was before this device's own save, while that is on its way
      // An answer from the database itself: everything up to now is known, and (upTo) every deletion up to this opening
      var note = function () {
        if (past(s, gen)) return;
        rec.at = Math.max(rec.at, atMax[s.key] || 0); rec.n = Object.keys(raw[s.key] || {}).length;
        if (o.upTo) rec.gone = Math.max(rec.gone, o.upTo);
        if (o.upTo || o.whole) { knows[s.key] = 1; moveMark(s.key); }
        laterSave(s);
      };
      var take = function (dsnap) {
        if (past(s, gen)) return;
        var over = false, same = true;
        if (aside) {
          if (!settled(dsnap)) return;   // until then the whole list goes on
          if (!o.whole()) { aside = null; off(); return; }
          aside = false; over = true; mode[s.key] = 'delta'; rec = syncRecs[s.key];
        }
        var ats = atOf[s.key] = atOf[s.key] || {}, all = Object.assign({}, raw[s.key] || {}), seen = {}, before = deltaIds[s.key] || {}, copyOnly = fromCopy(dsnap), pre = s.coll + '~';
        dsnap.docs.forEach(function (d) {
          var was = ats[d.id], had = all[d.id], own = !!(d.metadata && d.metadata.hasPendingWrites), x = plain(s.key, d.id, d.data()), at = ats[d.id], dead = rec.dead[d.id];
          if (copyOnly && dead && dead >= (at || 0)) return;   // still in the copy, but known to be deleted
          if (at && heard[pre + d.id] >= at) { rec.dead[d.id] = Math.max(dead || 0, heard[pre + d.id]); return; }   // its deletion was heard of before this question knew
          if (!own) delete held[d.id]; else if (had && was && !held[d.id]) held[d.id] = { x: had, at: was };
          if (!had || was !== at) same = false;
          seen[d.id] = 1; all[d.id] = x; if (!copyOnly) delete rec.dead[d.id];
        });
        // A record that drops out of "changed since" was deleted while we watched – or this device's own save of it was refused: then it is as it was
        Object.keys(before).forEach(function (id) {
          if (seen[id]) return;
          var h = held[id]; delete held[id];
          if (h && all[id] && !(heard[pre + id] >= h.at)) { all[id] = h.x; ats[id] = h.at; return; }
          delete all[id]; rec.dead[id] = atMax[s.key] || rec.at;
        });
        deltaIds[s.key] = seen; raw[s.key] = all;
        if (over && letGoAll(s.key)) same = false;
        if (!copyOnly) note();
        counted(s.key, dsnap, first || over, true); sizes[s.key] = Object.keys(raw[s.key]).length;   // only what changed since: charged once, however it reaches the screen
        if (Object.keys(rec.dead).length > 2000) rec.full = 0;   // too many deleted records to keep in mind: the next opening is a full load
        if (over && same) return;   // the page holds just this already: nothing to draw
        var was1 = first; first = false;
        arrived(s, raw[s.key], dsnap, was1, total);
      };
      keep(s, off = follow(s, s.ref.where('_at', '>', fb.firestore.Timestamp.fromMillis(rec.at - EARLIER)), take, function (e) {
        if (past(s, gen)) return;
        if (s.later && e && e.code === 'permission-denied') return laterFailed(s, e);   // not allowed the list any more: asking for all of it would be refused too
        console.warn('Only-what-changed didn’t work for ' + s.key + (aside ? ', staying with the whole list' : ', loading it all'), e && e.code);
        if (aside || aside === null) return;   // the whole list is still listened to
        if (overQuota(e)) { quotaLoad = true; quotaTell(); if (first) { first = false; firstDone(total, s); } if (s.later) laterAgain(s); return; }
        delete syncRecs[s.key];
        startFull(s, gen, total, !first); first = false;   // already counted towards "loading…" if it had answered
      }, function (snap) { if (aside) take(snap); else if (aside === false) note(); }, function (snap) { return aside !== false && !(snap && aside && settled(snap)); }));
    }
    /* ---------- the whole lists of extras() (LATER), opened the way plan()'s are ----------
     * openGone: what this opening was told of deletions (goneSince) – these lists' own marks were asked for with it (openSmall). Each has its own
     * record in syncRecs, under its own key. s.off: no longer followed – what still arrives for it is left. */
    var openGone = null, openSmall = {}, inPlan = {};
    function past(s, gen) { return gen !== subGen || !!s.off; }
    function keep(s, off) { (s.subs || unsubs).push(off); }
    /** From the copy and what changed, when everything deleted since is known: this opening's answer covers it, from the database itself, and
     *  the place is listened to since – and has answered, when the page has been open for a while (the settings only now allow the list). */
    function startLater(k, ref) {
      var s = { key: k, ref: ref, coll: k.split(':')[0], whole: true, later: true, off: false, subs: [] }, live = liveGone[laterTier(k)];
      extraSubs[k] = function () { s.off = true; s.subs.splice(0).forEach(function (f) { try { f(); } catch (e) {} }); };
      delete tried[k]; delete knows[k]; deltaIds[k] = {}; fullOf(k, 'wait');
      if (openGone && openGone.sure && openSmall[k] && deltaOk(s) && live && (live.ok || !ready)) startDelta(s, openGone, subGen, 0); else startFull(s, subGen, 0);
    }
    /** An answer from the device's copy waits for the database's (startFull), while that can be reached. */
    function holdCopy(s) { return !!s.later && !previewRole && !!openGone && openGone.sure && !offlineNow(); }
    /** What the device remembers of such a list is saved as soon as the database has answered: the others were saved when the page was ready. */
    function laterSave(s) { if (s.later && ready) syncSave(); }
    /** No more answers will come: extras() asks again when it next looks, as it always did. */
    function laterAgain(s) { if (extraSubs[s.key]) extraSubs[s.key](); delete extraSubs[s.key]; }
    /** Not followed any more, because the person may not have the list (now): nothing of it stays, neither on the page nor in what the device
     *  remembers – a mark that moved on without the list would hide a deletion from it. */
    function laterDrop(k) { delete raw[k]; delete answered[k]; delete mode[k]; delete knows[k]; delete tried[k]; delete deltaIds[k]; delete syncRecs[k]; }
    /** Refused (an attendee whom Settings doesn't give the directory or the names: expected, and quiet), or failed. */
    function laterFailed(s, e) {
      console.warn('Could not load ' + s.key + ' (re-publish the database rules?)', e && e.code);
      laterAgain(s);
      if (!e || e.code !== 'permission-denied') { delete knows[s.key]; return; }
      var had = !!raw[s.key]; laterDrop(s.key); if (had && ready) rebuildSoon(true);
    }
    /** The cards of the people in my care group(s): careGroups/{id}/share, followed as my groups change – with metadata (follow), so that
     *  whenSure can say whether they stand as the database has them; each card on its own is noted under its own name (sureKeys). */
    var shareSubs = {};
    /** Settings → Who can see what → "See who else is in their own care group" switched off (settings.seeCareOwn false):
     *  someone who isn't a carer of the group loads only the carers' cards and their own (one document each). */
    var shareKeys = {};
    function shareIds(g) {
      var st = (raw.settings && raw.settings.church) || {}, grp = (raw.careGroups || {})[g] || {}, leaders = grp.leaderIds || [];
      if (st.seeCareOwn !== false || leaders.indexOf(session.personId) >= 0) return null;   // the whole group
      return leaders.concat([session.personId]).filter(function (x, i, a) { return x && a.indexOf(x) === i; }).sort();
    }
    function shares(gids) {
      var stopOne = function (g) { try { shareSubs[g](); } catch (e) {} delete shareSubs[g]; delete shareKeys[g]; delete raw['share:' + g];
        Object.keys(answered).forEach(function (k) { if (k === 'share:' + g || k.indexOf('share:' + g + '/') === 0) delete answered[k]; }); };
      Object.keys(shareSubs).forEach(function (g) { if (gids.indexOf(g) < 0) stopOne(g); });
      gids.forEach(function (g) {
        var ids = shareIds(g), k = ids ? ids.join() : '*';
        if (shareSubs[g] && shareKeys[g] === k) return;
        if (shareSubs[g]) stopOne(g);
        shareKeys[g] = k;
        var changed = function () { if (ready) rebuildSoon(true); };
        if (!ids) {
          var firstS = true;
          shareSubs[g] = follow({ key: 'share:' + g }, fs.collection('careGroups/' + g + '/share'), function (snap) {
            var m = fromSnap('share:' + g, snap); raw['share:' + g] = m; counted('share:' + g, snap, firstS); firstS = false; changed();
          }, function (e) { console.error('Could not load care group ' + g, e); });
          return;
        }
        raw['share:' + g] = {};
        var offs = ids.map(function (pid) {
          return follow({ key: 'share:' + g + '/' + pid }, doc('careGroups/' + g + '/share/' + pid), function (snap) {
            var m = Object.assign({}, raw['share:' + g] || {}); if (snap.exists) m[pid] = plain('share:' + g, pid, snap.data()); else delete m[pid];
            raw['share:' + g] = m; took('share:' + g, 1); changed();
          }, function (e) { console.error('Could not load a card in care group ' + g, e); });
        });
        shareSubs[g] = function () { offs.forEach(function (o) { try { o(); } catch (e) {} }); };
      });
    }
    /** Settings → Who can see what: Roster coordinators and Children's ministry may see every care group (settings.seeCare).
     *  Known only once the settings have loaded, so followed here (not in plan()); the members' cards stay with the group. */
    var careAllSub = null;
    function careAll(st) {
      var want = (is('rosters') || is('kids')) && !previewCare && ((st && st.seeCare) || []).indexOf(role()) >= 0;
      if (!want && careAllSub) { try { careAllSub(); } catch (e) {} careAllSub = null; delete raw.careGroupsAll; delete answered.careGroupsAll; if (ready) { rebuild(); remoteChanged(); } }
      if (!want || careAllSub) return;
      var firstC = true;
      careAllSub = follow({ key: 'careGroupsAll' }, fs.collection('careGroups'), function (snap) {
        var m = fromSnap('careGroupsAll', snap); raw.careGroupsAll = m; keyColl.careGroupsAll = 'careGroups'; counted('careGroupsAll', snap, firstC); firstC = false;
        if (ready) rebuildSoon(true);
      }, function (e) { console.warn('Could not load every care group (re-publish the database rules?)', e && e.code); careAllSub = null; });
    }
    /** Lists that depend on the church's settings or on my leadership groups, so they can only be asked for once those
     *  are known. Archive records are fetched only for Administrators (all records) and Council members (only records
     *  allowed by the record's existing access setting).
     *  The Library: a librarian who isn't an Administrator sees every loan. Each matches a rule in firestore.rules. */
    var lifeTried = false;   // Find a Midweek Group: the once-a-session rebuild has been tried (syncLifeList)
    function myBodies() {
      var m = merged('leaderBodies', 'leaderBodiesMine'), me = session.personId;
      return Object.keys(m).filter(function (id) { return (m[id].memberIds || []).indexOf(me) >= 0; }).sort();
    }
    function extras() {
      if (!session || !fs) return;
      var st = (raw.settings && raw.settings.church) || {}, me = session.personId, want = {}, c = function (x) { return fs.collection(x); };
      if (((st.modules || {}).archive === true || (st.modules || {}).library === true) && me) {
        var council = !previewRole && myBodies().some(function (id) { var b = get('leaderBodies', id); return b && /council/i.test(b.name || ''); });
        if (is('admin')) want['archive:'] = c('archive');
        else if (council) {
          want['archive:all'] = c('archive').where('access', '==', 'all');
          want['archive:me'] = c('archive').where('shownTo', '==', me);
          if (is('pastor')) want['archive:office'] = c('archive').where('access', '==', 'office');
          if (is('pastor') && st.seniorPastorId === me) want['archive:private'] = c('archive').where('access', '==', 'private');   // staff contracts and appraisals
          myBodies().forEach(function (g) { want['archive:g:' + g] = c('archive').where('bodyId', '==', g); });
        }
      }
      // Rosters: volunteers ask only for published turns once drafts are on (before that, older turns have no state and nothing can
      // be a draft). A team's leader sees every team's turns, drafts too, each month's state, and – for the teams they lead – offers to
      // join and the people they can roster (firestore.rules assignments, rosterPeriods, serveOffers, teamPools) – and who was asked to
      // take someone's place on their teams' turns ("Ask the next free person": serveSwaps with teamId)
      var drafts = ((raw.rosterConfig || {}).main || {}).draftsOn === true, led = ledTeams(), staffNow = is('admin', 'pastor', 'rosters', 'kids');
      var leadHere = led.length > 0 && !!me && !staffNow;
      if (led.length && me) {
        // Everyone's places: on the roster pages once drafts are on (rosterWant); before that the whole list
        if (!staffNow) { if (drafts) rosterWant(want, led); else if (raw.rosterConfig) want['assignments:all'] = c('assignments'); want['rosterPeriods:lead'] = c('rosterPeriods'); }
        if (!rosterer()) {
          led.forEach(function (t) { want['serveOffers:' + t] = c('serveOffers').where('teamId', '==', t); want['serveSwaps:' + t] = c('serveSwaps').where('teamId', '==', t); });
          // …their team's list, and their team's "Are you away soon?" asks (who was asked and who has answered – never dates)
          ledTeams(true).forEach(function (t) { want['teamPools:' + t] = fs.doc('teamPools/' + t); want['awayAsks:' + t] = c('awayAsks').where('teamId', '==', t); });
        }
        // …and the teams (people who serve together) of each department they roster: kind and department both named (firestore.rules groups)
        if (!staffNow) ledTeams(true).forEach(function (t) { want['groups:lineups:' + t] = c('groups').where('kind', '==', 'lineup').where('teamId', '==', t); });
      }
      // A team's own leader, who is neither in the church office nor a leader of its department: the requests to join their team
      // (serveOffers that name them as leadId; teams-design.md 13.1). Known from the teams this phone already holds: one question. Asked
      // only for the person signed in (me), so only when they lead the team – not someone else on a shared sign-in.
      if (me && !rosterer() && !rectorNow() && arr('groups').some(function (g) { return g.kind === 'lineup' && g.leaderId === me && led.indexOf(g.teamId) < 0; }))
        want['serveOffers:lead'] = c('serveOffers').where('leadId', '==', me);
      // Why someone can't make a turn: the people their message went to (Administrators: all, to clear old ones)
      if (me && !previewRole) {
        if (is('admin')) want['declineNotes:all'] = c('declineNotes');
        else if (led.length || is('rosters') || (st.rosterTeam || []).indexOf(me) >= 0) want['declineNotes:to'] = c('declineNotes').where('to', 'array-contains', me);
      }
      // Basic access: Church Partners (and staff) see the church directory; attendees what Settings → Attendees allows
      var mine = (raw.people || {})[me];
      if (role() === 'member' && me && mine && raw.settings) {
        var partner = window.Msg ? Msg.partnerLevel(mine) : true, ac = window.Msg ? Msg.attendeeCan(st) : [];
        if (partner || ac.indexOf('directory') >= 0) want.directory = c('directory');
        if (partner || ac.indexOf('names') >= 0 || ac.indexOf('directory') >= 0) {
          want.names = c('names');
          // A team leader already has every turn (above): never asked for twice
          if (st.crewView !== false && raw.rosterConfig && !leadHere) { if (drafts) rosterWant(want, null); else want['assignments:all'] = c('assignments'); }   // who is serving where, so any volunteer can print the whole roster (names come from names); the same switch as Who's serving with you
        }
      }
      if (!staffNow && me && raw.rosterConfig && !drafts && !leadHere && !want['assignments:all']) want['assignments:own'] = c('assignments').where('personId', '==', me);
      // The Rector: everyone's leave and dates away (decided 4 Dec 2026; firestore.rules leaveAll). Other staff see only their own.
      if (rectorNow()) { want['away:all'] = c('away'); want['leaveRequests:all'] = c('leaveRequests'); want['leaveAdjustments:all'] = c('leaveAdjustments'); want['leaveCheck:all'] = c('leaveCheck'); }   // and the Leave Manager check
      // The Rector also reads everyone's volunteering, and only reads it (15 Dec 2026; firestore.rules teamPools, serveSwaps,
      // crews, awayAsks, serveOffers): offers to serve or stop, who was asked to take someone's place, who is serving at each
      // service, the days-away asks and each team's list. No new power to change any of it - the roster team still does that.
      // Not asked for when they already roster (the "rosters" tick), which plan() has covered.
      if (rectorNow() && !rosterer()) {
        want['serveOffers:all'] = c('serveOffers'); want['serveSwaps:all'] = c('serveSwaps'); want['awayAsks:all'] = c('awayAsks');
        want['teamPools:all'] = c('teamPools'); want.crews = c('crews');
      }
      // A Midweek Group's leader (not an Administrator or Pastor): every adult's name, to add people to their group
      var cgRaw = raw.careGroups || {};
      if (!is('admin', 'pastor') && me && Object.keys(cgRaw).some(function (id) { var g = cgRaw[id] || {}; return g.type === 'life' && (g.leaderIds || []).indexOf(me) >= 0; }))
        want['pickNames:lead'] = c('pickNames');
      if (is('pastor') && !previewRole && me && st.seniorPastorId === me) want['brochure:rector'] = fs.doc('brochures/church');   // the Rector reads the brochure wording
      if (!is('admin') && (previewLib || (!previewRole && me && (st.librarianIds || []).indexOf(me) >= 0))) want['loans:all'] = c('loans');   // their "not a duplicate" list: with the books (lazyRefs)
      // The Library checks note (libraryChecks/summary, one record): Administrators and librarians see it on Home – one read,
      // never the books (those are only fetched when the Library opens, need('books'))
      if ((st.modules || {}).library === true && me && (previewLib || (!previewRole && (is('admin') || (st.librarianIds || []).indexOf(me) >= 0)))) want.libraryChecks = c('libraryChecks');
      // Community board and Marketplace (js/community.js): Church Partners and staff, never attendees, once switched on –
      // what is live or sorted/sold, their own, and everything for keepers (firestore.rules seesItem, keepsPart)
      var partnerHere = role() !== 'attendee' && (role() !== 'member' || (!!mine && (!window.Msg || Msg.partnerLevel(mine))));
      // An attendee with the "board" tick in Settings → Attendees (off until ticked; decided 16 Dec 2026) reads only what is live or sorted on
      // the Community board – never their own (they post nothing), never the Marketplace (firestore.rules seesItem)
      if (me && !partnerHere && role() === 'member' && (st.modules || {}).board === true && window.Msg && Msg.attendeeCan(st).indexOf('board') >= 0) {
        want['board:live'] = c('board').where('status', '==', 'live'); want['board:done'] = c('board').where('status', '==', 'done');
      }
      ['board', 'market'].forEach(function (pt) {
        if (!me || !partnerHere || (st.modules || {})[pt] !== true) return;
        var chosen = (st.keepers || {})[pt], keeps = !previewRole && (Array.isArray(chosen) ? chosen.indexOf(me) >= 0 : is('admin', 'pastor') || (st.rosterExtra || []).indexOf(me) >= 0);
        if (keeps) { want[pt + ':all'] = c(pt); return; }
        want[pt + ':live'] = c(pt).where('status', '==', 'live'); want[pt + ':done'] = c(pt).where('status', '==', 'done'); want[pt + ':mine'] = c(pt).where('personId', '==', me);
      });
      // Midweek Groups online (js/studies.js): once Midweek Groups are switched on – Administrators and Pastors every
      // group's links; everyone else their own groups' and those open to the whole church (firestore.rules studies)
      if (me && (st.modules || {}).life === true) {
        if (is('admin', 'pastor')) want['studies:all'] = c('studies');
        else { want['studies:open'] = c('studies').where('open', '==', true); want['studies:mine'] = c('studies').where('to', 'array-contains', me); }
      }
      // Events (js/events.js): once switched on – the organisers every event and sign-up; Church Partners and staff every
      // event, attendees those for everyone; and everyone their own sign-ups and those that include them (firestore.rules events)
      if (me && (st.modules || {}).events === true) {
        var chosenOrg = (st.organisers || {}).events;
        var organises = !previewRole && (Array.isArray(chosenOrg) ? chosenOrg.indexOf(me) >= 0 && partnerHere : is('admin', 'pastor') || ((st.rosterExtra || []).indexOf(me) >= 0 && partnerHere));
        // Staff (and organisers) see every sign-up, so they can add people from a paper sheet without adding anyone twice
        var staffHere = !previewRole && is('admin', 'pastor', 'rosters', 'kids');
        if (organises || staffHere) { want['events:all'] = c('events'); want['eventSignups:all'] = c('eventSignups'); }
        else {
          if (partnerHere) want['events:all'] = c('events'); else want['events:open'] = c('events').where('who', '==', 'all');
          want['eventSignups:by'] = c('eventSignups').where('by', '==', me);
          want['eventSignups:in'] = c('eventSignups').where('people', 'array-contains', me);
        }
      }
      // Petty cash (js/petty.js; firestore.rules "Petty cash"): once switched on – Keepers, Administrators and Council members every
      // tin and entry, and the names on them (pettyNames); everyone else the tins they use and their own entries. Slip photos are
      // fetched only when opened.
      if (me && (st.modules || {}).petty === true) {
        var pk = (st.keepers || {}).petty, pettyAll = !previewRole && (is('admin') || (Array.isArray(pk) ? pk.indexOf(me) >= 0 : (st.rosterExtra || []).indexOf(me) >= 0)
          || myBodies().some(function (id) { var b = get('leaderBodies', id); return b && /council/i.test(b.name || ''); }));
        if (pettyAll) { want['pettyTins:all'] = c('pettyTins'); want['pettyEntries:all'] = c('pettyEntries'); want['pettyMonths:all'] = c('pettyMonths'); want['pettyNames:all'] = c('pettyNames'); }
        else { want['pettyTins:mine'] = c('pettyTins').where('users', 'array-contains', me); want['pettyEntries:mine'] = c('pettyEntries').where('by', '==', me); }
      }
      // Pastoral care and visits (js/visits.js; firestore.rules "Pastoral care and visits"; docs/PASTORAL-VISITS-PLAN.md 7.3): once switched
      // on, only for the people with a care job – everyone else asks for nothing. Visits and notes are fetched one person at a time
      // (Store.careOpen), never listened to as a whole.
      if (me && (st.modules || {}).visits === true && !previewRole) {
        var ids = myIds(), inL = function (l) { return ids.some(function (x) { return (l || []).indexOf(x) >= 0; }); };
        var pcPastor = is('pastor'), pcCo = inL(st.careCoordIds), pcLed = Object.keys(cgRaw).filter(function (id) { var g = cgRaw[id] || {}; return g.type !== 'life' && inL(g.leaderIds); });
        var pcSec = inL(st.secretaryIds), pcVis = inL((st.carers || {}).visits), pcCom = inL(st.communionIds), pcCc = inL(st.careConcernIds) && !pcPastor, ymNow = new Date().toISOString().slice(0, 7);
        var refsOpen = function () { return c('careRefs').where('state', 'in', ['new', 'contacted']); };   // only those still to be dealt with (not every one ever sent)
        if (pcPastor || pcCo) {
          want['care:open'] = c('care').where('open', '==', true); want['careNeeds:open'] = c('careNeeds').where('done', '==', false);
          want['careRefs:open'] = refsOpen(); want['careTeam:all'] = c('careTeam'); want['careRounds:' + ymNow] = fs.doc('careRounds/' + ymNow);
          // Every Care Group leader, as the rules read it: only so that Church health can compare it with the Care Groups, on a phone that
          // holds all of them (a coordinator may hold only their own). One read a start; anyone signed in may read it, as before
          if (pcPastor || is('admin')) want.careLeads = fs.doc('settings/careLeads');
          want['careFlags:team'] = (pcPastor ? c('careFlags').where('kind', 'in', ['ref', 'concern']) : c('careFlags').where('kind', '==', 'ref')).where('open', '==', true);
        } else {
          if (pcVis) ids.forEach(function (x) { want['care:v:' + x] = c('care').where('visitors', 'array-contains', x); });
          pcLed.forEach(function (g) { want['care:g:' + g] = c('care').where('forGroup', '==', g); want['careNeeds:g:' + g] = c('careNeeds').where('gid', '==', g); });
          // The Seriously ill list: its own small records, never the entries (firestore.rules careIll, decision D3)
          if (pcLed.length || pcSec) want['careIll:all'] = c('careIll');
          if (pcSec) want['careRefs:open'] = refsOpen();
          if (pcCom) want['careRounds:' + ymNow] = fs.doc('careRounds/' + ymNow);
        }
        if (pcVis) { want['careTeam:me'] = fs.doc('careTeam/' + me); want['careReturns:me'] = fs.doc('careReturns/' + ymNow + '_' + me); }
        if (pcCc) want['careFlags:minister'] = c('careFlags').where('kind', '==', 'minister').where('open', '==', true);
        // Saved places: everyone who records a visit, Administrators (Settings → Pastoral care lists them to add, rename and remove) and
        // the secretary (the Seriously ill list names a person's saved place)
        if (pcPastor || pcCo || pcVis || pcLed.length || pcCom || pcSec || is('admin')) want['visitPlaces:all'] = c('visitPlaces');
      }
      // Asking to join a Midweek Group (lifeAsks; firestore.rules lifeAsks, decided 16 Dec 2026): once Midweek Groups are switched on –
      // Administrators, Pastors and the church secretary every request; a group's leaders the requests for the groups they lead; everyone
      // their own. On a shared sign-in, the person using the app (choosing another person asks again). Not while viewing as someone else:
      // the rules check the real sign-in. Cost: one read each at the start (an empty list is one read), then only what changes.
      if (me && (st.modules || {}).life === true && !previewRole) {
        if (is('admin', 'pastor') || (st.secretaryIds || []).indexOf(me) >= 0) want['lifeAsks:all'] = c('lifeAsks');
        else {
          want['lifeAsks:me'] = c('lifeAsks').where('personId', '==', me);
          Object.keys(cgRaw).forEach(function (id) { var g = cgRaw[id] || {}; if (g.type === 'life' && (g.leaderIds || []).indexOf(me) >= 0) want['lifeAsks:g:' + id] = c('lifeAsks').where('groupId', '==', id); });
        }
      }
      var gone = false;
      if (rp.key && !want[PAGES] && !want[rp.key]) { rosterDrop(); gone = true; }   // not given everyone's places any more: nothing of them stays
      Object.keys(extraSubs).forEach(function (k) { if (!want[k]) { try { extraSubs[k](); } catch (e) {} delete extraSubs[k]; delete raw[k]; gone = true; } });
      // A list this person isn't given (any more): its memory goes too, or its old mark would go on asking for the notes since then
      if (raw.settings && raw.people && raw.careGroups) Object.keys(LATER).forEach(function (k) { if (!want[k] && !inPlan[k]) laterDrop(k); });
      if (gone && ready) { rebuild(); remoteChanged(); }
      Object.keys(want).forEach(function (k) {
        if (extraSubs[k]) return;
        if (LATER[k] && !inPlan[k] && tierReadable(laterTier(k))) return startLater(k, want[k]);
        if (rosterStart(k, want[k])) return;
        var firstX = true;
        extraSubs[k] = follow({ key: k }, want[k], function (snap) {
          var m = fromSnap(k, snap); raw[k] = m;   // a collection, or one document
          counted(k, snap, firstX); firstX = false; seen(k, snap);
          if (ready) rebuildSoon(!snap.metadata.hasPendingWrites);
        }, function (e) { console.warn('Could not load ' + k + ' (re-publish the database rules?)', e && e.code); delete extraSubs[k]; if (overQuota(e)) quotaTell(); else if (rosterKey(k)) rosterToWhole('failed'); });
      });
    }
    /* ---------- the published roster on small pages (docs/ARCHITECTURE.md "The roster on small pages"; RosterCore.pageLine, pagesWant) ----------
     * rosterPages/{yyyy-mm} is a copy of the published roster, one line for each place; rosterPages/now says up to when it is right (mark). A phone that
     * used to be given every published place (a member's assignments:pub, a department leader's assignments:all) listens to this month's page and the
     * coming ones, and to the published places changed after mark (assignments:since), laid over them. assignments/{id} stays the real record, and a
     * member's phone never writes a page. The person's own places come only from their own list, so an old page can never show them a date they lost.
     * rp: this opening. mode '' (not known yet), 'pages', or 'whole': as it was before the pages, also whenever the database says there is no `now`,
     * they are switched off, a month's page is missing, they are refused, or the question for what changed fails (no index). Decided once in an opening.
     * keep: over to the whole list, which hasn't answered yet: the pages stay until it has. key, whole: that list. from: the first month listened to.
     * since: the mark the question for what changed was asked from. back: pages of earlier months, fetched when a screen needs them (backFrom: from
     * which month they are all here); at: places fetched whole, by id; gone: places this device deleted, whose line may still be on a page. */
    var rp = rpNew(), PAGES = 'rosterPages', SINCE = 'assignments:since', SINCE_MOST = 20;
    function rpNew() { return { mode: '', why: '', key: '', whole: null, from: '', since: 0, asked: false, sure: false, keep: false, copying: false, drawn: false, back: {}, backFrom: '', at: {}, atWhen: {}, gone: {}, asks: {} }; }
    function monthNow() { return RosterCore.monthOf(RosterCore.churchDay(Date.now())); }
    function timeOf(ms) { return fb.firestore.Timestamp.fromMillis(ms); }
    function pageId() { return fb.firestore.FieldPath.documentId(); }
    function pub() { return fs.collection('assignments').where('state', '==', 'published'); }
    function rosterKey(k) { return k === PAGES || k === SINCE || k === 'assignments:drafts' || k === 'assignments:no' || k.indexOf('assignments:dept:') === 0; }
    /** What extras() asks for, for someone who is given everyone's published places. led: the departments they lead (a leader who isn't staff), or null. */
    function rosterWant(want, led) {
      var key = led ? 'assignments:all' : 'assignments:pub', c = fs.collection('assignments');
      if (rp.key !== key) { rosterDrop(); rp.key = key; rp.whole = led ? c : pub(); rp.from = RosterCore.ymAdd(monthNow(), led ? -1 : 0); }   // a leader: also last month's page
      if (rp.mode === 'whole') want[key] = rp.whole;
      if (rp.mode === 'whole' && !rp.keep) return;
      want[PAGES] = fs.collection(PAGES).where(pageId(), '>=', rp.from);   // `now` sorts after every month: one question brings both
      if (!rp.asked) return;
      want[SINCE] = pub().where('_at', '>', timeOf(rp.since));   // no overlap: mark already allows for it
      if (!led) return;
      // A leader: their own departments' places whole (answers, who was asked), every draft (so that clashes show), and who said no to a coming service
      var months = [], ym = monthNow(); for (var i = 0; i < 14; i++) months.push(RosterCore.ymAdd(ym, i));
      led.forEach(function (t) { want['assignments:dept:' + t] = c.where('teamId', '==', t).where('periodId', 'in', months); });
      want['assignments:drafts'] = c.where('state', '==', 'draft');
      want['assignments:no'] = pub().where('status', '==', 'declined').where('periodId', 'in', months);
    }
    /** Not given it (any more), or a page that starts afresh: nothing of it stays. */
    function rosterDrop() {
      Object.keys(raw).forEach(function (k) { if (rosterKey(k)) { if (extraSubs[k]) { try { extraSubs[k](); } catch (e) {} delete extraSubs[k]; } delete raw[k]; } });
      Object.keys(extraSubs).forEach(function (k) { if (rosterKey(k)) { try { extraSubs[k](); } catch (e) {} delete extraSubs[k]; } });
      if (rp.key && !extraSubs[rp.key]) delete raw[rp.key];   // the device's own copy of the list, shown without a connection
      rp = rpNew();
    }
    /** Listen to one of them (extras()). True when it is one of these. */
    function rosterStart(k, q) {
      if (k === PAGES) {
        var first = true, all = {};
        extraSubs[k] = follow({ key: k }, q, function (snap) { all = fromSnap(k, snap); counted(k, snap, first); first = false; seen(k, snap); pagesHeard(all, fromCopy(snap)); }, function (e) {
          delete extraSubs[k]; console.warn('The roster pages were not loaded', e && e.code);
          if (overQuota(e)) { quotaTell(); if (!raw[PAGES]) rosterCopy(); return; }   // what this device has is shown, as with the list
          rosterToWhole(e && e.code === 'permission-denied' ? 'rules' : 'failed', e && e.code === 'permission-denied');
        }, function () { pagesHeard(all, false, true); });   // the database says it holds just that
        return true;
      }
      if (k === SINCE) {
        var one = true, last = null;
        extraSubs[k] = follow({ key: k }, q, function (snap) {
          if (fromCopy(snap) && raw[k] && !offlineNow()) return;   // asked anew: what the page has stays until the database answers
          sinceHere(last = fromSnap(k, snap)); counted(k, snap, one, true); one = false; seen(k, snap);
          if (ready) rebuildSoon(!(snap.metadata && snap.metadata.hasPendingWrites));
        }, function (e) {
          delete extraSubs[k]; console.warn('What changed on the roster was not loaded', e && e.code);
          if (overQuota(e)) { quotaTell(); if (!raw[k]) { raw[k] = {}; if (ready) rebuildSoon(true); } return; }
          rosterToWhole(e && e.code === 'failed-precondition' ? 'index' : 'failed', e && e.code === 'permission-denied');
        }, function (snap) { if (last && raw[k] === last) return; sinceHere(last = fromSnap(k, snap)); if (ready) rebuildSoon(true); });
        return true;
      }
      if (k !== rp.key || !rp.keep) return false;
      // Over from the pages: they stay until the database itself has given the list
      var was = true, over = function (snap) { if (fromCopy(snap)) return; raw[k] = fromSnap(k, snap); counted(k, snap, was); was = false; seen(k, snap); if (rp.keep) { rp.keep = false; setTimeout(extras, 0); } if (ready) rebuildSoon(true); };
      extraSubs[k] = follow({ key: k }, q, over, function (e) {
        delete extraSubs[k]; console.warn('Could not load ' + k + ' (re-publish the database rules?)', e && e.code); if (overQuota(e)) return quotaTell();
        rp.keep = false; setTimeout(extras, 0);
      }, over);
      return true;
    }
    /** An answer about the pages. copy: only this device's own copy of them, which may be shown but never decides that there are none. */
    function pagesHeard(all, copy, same) {
      if (rp.mode === 'whole') { if (rp.keep && !same && !pagesWrong(all)) { raw[PAGES] = all; if (ready) rebuildSoon(true); } return; }
      var why = pagesWrong(all);
      if (why && copy) { if (offlineNow()) rosterCopy(); return; }
      if (why) return rosterToWhole(why);
      var mark = atMs(all.now.mark), start = !rp.mode;
      raw[PAGES] = all; rp.mode = 'pages'; if (!copy) rp.sure = true;
      if (!extraSubs[rp.key]) delete raw[rp.key];
      if (!rp.asked) {   // what changed is asked for from the database's own mark: an old copy's would fetch again what is on the pages by now
        if (rp.sure || offlineNow()) { rp.asked = true; rp.since = mark; extras(); }
        else if (start) { var mine = rp; setTimeout(function () { if (rp === mine && session && rp.mode === 'pages' && !rp.asked) { rp.asked = true; rp.since = atMs(((raw[PAGES] || {}).now || {}).mark); extras(); } }, 8000); }
      } else if (!copy && mark > rp.since && Object.keys(raw[SINCE] || {}).length > SINCE_MOST) {   // most of what it holds is on the pages now
        sinceOver(); rp.since = mark;
        if (extraSubs[SINCE]) { extraSubs[SINCE](); delete extraSubs[SINCE]; }
        extras();
      }
      if (ready && !same) rebuildSoon(true);
    }
    /** Can't these pages be used? '' or why: 'none' (never made), 'off', 'missing' (one that should be there isn't). */
    function pagesWrong(all) {
      var n = (all || {}).now; if (!n || (!n.off && !atMs(n.mark))) return 'none'; if (n.off === true) return 'off';
      return (n.months || []).some(function (ym) { return ym >= rp.from && !all[ym]; }) ? 'missing' : '';
    }
    /** As it was before the pages, for the rest of this opening. now: refused – nothing of the pages may stay on the screen. */
    function rosterToWhole(why, now) {
      if (rp.mode === 'whole') { if (now && rp.keep) { rp.keep = false; extras(); } return; }
      rp.keep = rp.mode === 'pages' && !!raw[PAGES] && !now; rp.mode = 'whole'; rp.why = why; rp.asked = rp.asked && rp.keep; rp.at = {};
      if (!rp.keep) { rp.back = {}; Object.keys(raw).forEach(function (k) { if (rosterKey(k) && !extraSubs[k]) delete raw[k]; }); }
      extras(); if (ready) rebuildSoon(true);
    }
    /** No connection, or the day's allowance is used up, and this device has no pages yet: the list it kept from before them. Nothing is asked for. */
    function rosterCopy() {
      if (!rp.key || rp.mode || rp.copying || raw[rp.key]) return;
      var mine = rp; rp.copying = true;
      rp.whole.get({ source: 'cache' }).then(function (snap) {
        if (rp !== mine || rp.mode || !snap.docs.length) return;
        raw[rp.key] = fromSnap(rp.key, snap); if (ready) rebuildSoon(true);
      }, function () {});
    }
    if (typeof window !== 'undefined') window.addEventListener('offline', function () { if (session) rosterCopy(); });
    function sinceHere(m) { raw[SINCE] = m; Object.keys(m).forEach(function (id) { delete rp.gone[id]; }); }
    /** Before the question for what changed is asked anew: what it held about earlier months goes onto the pages fetched for those, which aren't listened to. */
    function sinceOver() {
      var old = raw[SINCE] || {};
      Object.keys(old).forEach(function (id) {
        var l = RosterCore.pageLine(old[id]), ym = monthOfTurn(old[id]);
        Object.keys(rp.back).forEach(function (m) { var t = rp.back[m].t || {}; if (m === ym && l) t[id] = l; else delete t[id]; });
      });
    }
    function monthOfTurn(a) { var s = (raw.services || {})[a.serviceId]; return s ? RosterCore.monthOf(s.date) : ''; }
    /** The scheduled positions as this device has them: { id: record }. With the pages: their lines first (marked brief: no answer), then those fetched
     *  whole, then what changed since, then a leader's own lists, and the person's own list last, which always wins. */
    function rosterNow() {
      if (!raw[PAGES] || !(rp.mode === 'pages' || rp.keep)) return merged('assignments', 'assignments:own', 'assignments:pub', 'assignments:all');
      var out = {}, me = session.personId, P = Object.assign({}, rp.back, raw[PAGES]), at = {}, since = raw[SINCE] || {}, pos = raw.positions || {};
      Object.keys(P).sort().forEach(function (ym) {
        if (ym === 'now') return; var t = P[ym].t || {};
        Object.keys(t).forEach(function (id) {   // a service that moved to another month may be on two pages for a moment: that of its own month counts
          var a = at[id] && monthOfTurn(at[id]) === at[id].periodId ? null : RosterCore.pageTurn(id, t[id], ym, pos); if (a) at[id] = a;
        });
      });
      Object.keys(at).forEach(function (id) { if (at[id].personId !== me && !rp.gone[id]) out[id] = at[id]; });
      // Fetched whole a while ago: only while the page says the same of it, or its month's page isn't here
      Object.keys(rp.at).forEach(function (id) {
        var a = rp.at[id], ym = monthOfTurn(a); if (a.personId === me || rp.gone[id]) return;
        if (!P[ym] || RosterCore.pageLine(a) === (at[id] ? RosterCore.pageLine(at[id]) : '')) out[id] = a;
      });
      Object.keys(since).forEach(function (id) { if (since[id].personId === me) delete out[id]; else out[id] = since[id]; });
      Object.keys(raw).forEach(function (k) { if (rosterKey(k) && k !== PAGES && k !== SINCE) Object.assign(out, raw[k]); });
      return Object.assign({}, raw.assignments || {}, out, raw.assignments || {});   // their own first, as in the whole list: two names on one position keep their order
    }
    /** Does this device hold everyone's published places (from this month on, for someone on the pages)? */
    function rosterWhole() {
      if (!session || !ready) return false;
      if (is('admin', 'pastor', 'rosters', 'kids')) return !!raw.assignments;
      if (rp.mode === 'pages' || rp.keep) return !!raw[PAGES] && !!raw[SINCE];
      return !!(raw['assignments:pub'] || raw['assignments:all']);
    }
    function onPages() { return !!session && rp.mode === 'pages'; }
    /** Everything a department leader's page is worked out from is here. */
    function leaderHeld() {
      if (raw['assignments:all'] || !rp.key) return !!(raw['assignments:all'] || raw.assignments);
      return rosterWhole() && !!raw['assignments:drafts'] && !!raw['assignments:no'] && ledTeams().every(function (t) { return !!raw['assignments:dept:' + t]; });
    }
    /** Is everything here that a screen about the whole roster counts from? Until then it says nothing rather than something wrong ("2 places need someone"). */
    function rosterHere() {
      if (!session || !ready) return false;
      if (is('admin', 'pastor', 'rosters', 'kids')) return !!raw.assignments;
      return !rp.key ? !!raw['assignments:all'] : ledTeams().length ? leaderHeld() : rosterWhole();
    }
    /** The roster has just come: the screen is drawn at once (once), as the news of an opening can hold the ordinary redraw back for some seconds. */
    function rosterDraw() { if (rp.drawn || !rp.key || !rosterHere()) return; rp.drawn = true; rebuildWantsRemote = false; clearTimeout(remoteTimer); Promise.resolve().then(function () { if (session) toldRemote(); }); }   // not a timer: at an opening those wait behind everything else
    /** Resolves once the roster is here in one of the two ways, at the latest after 10 seconds. */
    function rosterReady() {
      return new Promise(function (done) { var t = Date.now(); (function look() { if (!session || !rp.key || (rosterWhole() && !rebuildTimer) || Date.now() - t > 10000) return done(!!session && rosterWhole()); setTimeout(look, 60); })(); });
    }
    /** One question of these for each thing asked for, shared while it is on its way. fn: → a promise of true (it is here now) or false (not all of it). */
    function rosterAsk(name, fn) {
      if (rp.asks[name]) return rp.asks[name];
      var mine = null, p = rosterReady().then(function (ok) {
        mine = rp; if (!ok) return false; if (!onPages()) return true;   // the whole list is here
        return Promise.resolve(fn()).then(function (y) { if (rp !== mine || !session) return false; if (ready) rebuild(); return y; });
      }).catch(function (e) { if (overQuota(e)) quotaTell(); console.warn('Roster: ' + name, e && (e.code || e.message)); return false; }).then(function (y) { delete rp.asks[name]; return y; });
      return (rp.asks[name] = p);
    }
    /** The pages of the n months before this one (12), once in an opening: one question. True when they are all here. */
    function rosterBack(n) {
      return rosterAsk('back' + (n || 12), function () {
        var from = RosterCore.ymAdd(monthNow(), -(n || 12)), to = rp.backFrom || rp.from; if (from >= to) return true;
        return fs.collection(PAGES).where(pageId(), '>=', from).where(pageId(), '<', to).get().then(function (snap) {
          took(PAGES, size(snap)); var m = fromSnap(PAGES, snap); Object.keys(m).forEach(function (ym) { rp.back[ym] = m[ym]; });
          var all = !(raw[PAGES].now.months || []).some(function (ym) { return ym >= from && ym < to && !m[ym]; }); if (all) rp.backFrom = from; return all;
        });
      });
    }
    /** Months whose page isn't here yet, though there is one. */
    function monthsMissing(list) { return onPages() ? (list || []).filter(function (ym) { return ym < rp.from && !rp.back[ym] && ((raw[PAGES].now || {}).months || []).indexOf(ym) >= 0; }) : []; }
    /** The pages of these months, one read each. True when they are all here. */
    function rosterMonths(list) {
      return rosterAsk('months ' + list.join(), function () {
        return Promise.all(monthsMissing(list).map(function (ym) { return doc(PAGES + '/' + ym).get().then(function (s) { took(PAGES, 1); if (s.exists) rp.back[ym] = fromSnap(PAGES, s)[ym]; }); })).then(function () { return !monthsMissing(list).length; });
      });
    }
    function rosterHas(list) { return !monthsMissing(list).length; }
    /** Places as the database has them, whole (equal values only: no index). Asked again after 10 minutes. */
    function rosterFetch(name, q) {
      return rosterAsk(name, function () {
        if (Date.now() - (rp.atWhen[name] || 0) < 6e5) return true;
        return q().get().then(function (snap) { took('assignments', size(snap)); var m = fromSnap('assignments:at', snap); Object.assign(rp.at, m); if (!fromCopy(snap)) rp.atWhen[name] = Date.now(); return !fromCopy(snap) || snap.docs.length > 0; });
      });
    }
    /** Everyone's published places at one service, with their answers (who said no, who practised). */
    function rosterAt(sid) { return rosterFetch('service ' + sid, function () { return pub().where('serviceId', '==', sid); }); }
    /** A department's places of an earlier month, for its leader. */
    function rosterMonthOf(teamId, ym) {
      if (ym >= monthNow() || ledTeams().indexOf(teamId) < 0) return Promise.resolve(true);
      return rosterFetch('month ' + teamId + ' ' + ym, function () { return fs.collection('assignments').where('teamId', '==', teamId).where('periodId', '==', ym); });
    }
    /** The month's page that has a line for this published place, as far as this device knows ('' : none), so that the line goes in the same write as the
     *  place. The church office doesn't listen to the pages: it knows which there are from its check. */
    function pageWith(b, was) {
      if (b.length !== 2 || b[0] !== 'assignments' || !RosterCore.pageLine(was)) return '';
      if (rosterer()) { var ym = monthOfTurn(was); return pagesNote().on === true && (pagesNote().months || []).indexOf(ym) >= 0 ? ym : ''; }
      var P = Object.assign({}, rp.back, onPages() ? raw[PAGES] : {});
      return Object.keys(P).filter(function (m) { return m !== 'now' && !!(P[m].t || {})[b[1]]; })[0] || '';
    }
    /** The church office deletes a service (removeServices): its places are gone (dropTurns, noPage), so now their lines go from its month's page, in one
     *  write for all of them. Always resolves: a page that refuses or isn't there never stops the deletion, and the office's next look puts it right. */
    function pageWithout(date, ids) {
      return Promise.resolve().then(function () {
        var ym = RosterCore.monthOf(date); if (!ids.length || pagesNote().on !== true || (pagesNote().months || []).indexOf(ym) < 0) return;
        var ref = doc(PAGES + '/' + ym), args = []; ids.forEach(function (id) { args.push(fpath('t', id), fvDel()); }); args.push('_at', serverTime()); lastWrite = Date.now();
        return ref.update.apply(ref, args).then(function () { stats.writes++; });
      }).catch(function (e) { console.warn('The roster page follows in a moment', e && (e.code || e.message)); });
    }

    /* ---------- the church office's app keeps the pages right ----------
     * Members never write a page, and nothing but a deletion touches one in its own write. So the office's app looks by itself: half a minute after an opening
     * (once an hour on a device), 21 seconds after changes to published places go quiet (2 minutes at the latest), a month at once when it is published,
     * and every page once in 30 days or when asked. One look: `now`, the pages, and what changed since mark, from the database; laid over this phone's own list;
     * only lines that differ are written, one by one, in a transaction in which `now` must still be the one seen.
     * mark moves to the newest change seen, plus one millisecond (this file counts whole milliseconds), and only when that change had been heard of for 20
     * seconds when the question was asked: a save can become visible a moment after one with a later time. So a change may be read twice, never missed.
     * pc: busy – the look on its way; heard – when this page first heard of each newest change; lines – what the page would say now, to notice changes. */
    var PAGES_KEY = here('church_hub_roster_pages'), QUIET = 21000, QUIET_MOST = 120000, HEARD = 20000, PAGES_FULL = 30 * 864e5, PAGE_MOST = 1500, FOLD_AT = 15;
    var pc = pcNew(), pagesMem = null;
    function pcNew() { return { busy: null, timer: null, first: 0, heard: [], lines: null, sure: false, counted: 0, tries: 0, why: '' }; }
    /** What this device remembers of the pages: { at: its last look (ms), months, mark, on, tried: the day the first build didn't check out }. Numbers and months only. */
    function pagesNote(set) {
      if (!pagesMem) { try { pagesMem = JSON.parse(localStorage.getItem(PAGES_KEY) || 'null'); } catch (e) {} if (!pagesMem || typeof pagesMem !== 'object') pagesMem = {}; }
      if (set) { Object.assign(pagesMem, set); if (!sharedComputer()) try { localStorage.setItem(PAGES_KEY, JSON.stringify(pagesMem)); } catch (e) {} }
      return pagesMem;
    }
    function draftsNow() { return ((raw.rosterConfig || {}).main || {}).draftsOn === true; }
    function pagesMay() { return rosterSure() && !outbox.length && stampOn && draftsNow() && !rebuildTimer; }
    /** After the records have been put together (rebuildAll): has something changed that the pages should say, or enough else to move mark on? */
    function pagesLook() {
      if (!rosterer() || !raw.assignments || !raw.services || !draftsNow()) return;
      var top = atMax.assignments || 0, h = pc.heard; if (top && (!h.length || h[h.length - 1].at < top)) { h.push({ at: top, when: Date.now() }); if (h.length > 50) h.shift(); }
      var now = {}, was = pc.lines, moved = false, list = raw.assignments;
      Object.keys(list).forEach(function (id) { var a = list[id], l = RosterCore.pageLine(a); if (l) { now[id] = l + ' ' + monthOfTurn(a); if (was && was[id] !== now[id]) moved = true; } });
      if (was && !moved) moved = Object.keys(was).some(function (id) { return !now[id]; });
      if (!was || !ready || (!pc.sure && !rosterSure())) { pc.lines = now; return; }   // what changed before this opening: the look after it sees to that
      if (!pc.sure) { pc.sure = true; pc.lines = now; return; }
      if (!rosterSure()) return;   // resting, or catching up: compared with what it was before, once every list is sure again
      pc.lines = now;
      var mark = pagesNote().mark || 0, ats = atOf.assignments || {};
      if (!moved && mark && top > pc.counted) moved = Object.keys(list).filter(function (id) { return ats[id] > mark && list[id].state === 'published'; }).length >= FOLD_AT;
      if (moved) { pc.counted = top; pagesSoon(); }
    }
    function pagesSoon() {
      var t = Date.now(); pc.first = pc.first || t; clearTimeout(pc.timer);
      pc.timer = setTimeout(function () { pc.timer = null; pc.first = 0; awake(pagesQuiet); }, Math.max(1000, Math.min(QUIET, pc.first + QUIET_MOST - t)));
    }
    function pagesQuiet() {
      if (!session || !ready || !rosterer()) return;
      if (!pagesMay() || pc.busy) { if (pc.tries++ < 5) pagesSoon(); return; }
      pc.tries = 0; pagesCheck({});
    }
    /** After an opening. */
    function pagesOpening() {
      if (!session || !ready || !rosterer()) return;
      if (!pagesMay()) { if (draftsNow() && pc.tries++ < 5) setTimeout(function () { awake(pagesOpening); }, QUIET); return; }
      pc.tries = 0; var ago = Date.now() - (pagesNote().at || 0); if (ago >= 0 && ago < 3600e3) return;
      pagesCheck({});
    }
    /** One look at a time. o: full – every page there is; on – switch the pages on again (Store.rosterPagesOff(false)). Resolves { ok, why, wrote: how many lines, months }. */
    function pagesCheck(o) {
      if (pc.busy) return pc.busy.then(function () { return o.full || o.on ? pagesCheck(o) : { ok: true, why: '', wrote: 0 }; });
      if (!pagesMay()) return Promise.resolve({ ok: false, why: draftsNow() ? 'later' : 'drafts', wrote: 0 });
      var mine = pc, out = function (r) { mine.busy = null; if (mine === pc) pc.why = r.why; return r; };
      return (pc.busy = pagesCheckNow(o).then(out, function (e) {
        var code = (e && e.code) || ''; if (overQuota(e)) quotaTell(); console.warn('The roster pages were not checked', code || (e && e.message));
        return out({ ok: false, why: code === 'failed-precondition' ? 'index' : code === 'permission-denied' ? 'rules' : 'later', wrote: 0 });
      }));
    }
    function pagesAsk(q) { return q.get({ source: 'server' }).then(function (snap) { took(PAGES, size(snap)); return fromSnap(PAGES, snap); }); }
    /** The published places changed after ms, from the database: { ids: { id: 1 }, newest, n, list: this phone's own list with them laid over it }. */
    function changedSince(ms) {
      return pub().where('_at', '>', timeOf(ms)).get({ source: 'server' }).then(function (snap) {
        took('assignments', size(snap));
        var r = { ids: {}, newest: 0, n: snap.docs.length, list: Object.assign({}, raw.assignments) };
        snap.docs.forEach(function (d) { var x = d.data() || {}; r.newest = Math.max(r.newest, atMs(x._at)); delete x._at; r.ids[d.id] = 1; r.list[d.id] = x; });
        return r;
      });
    }
    function wantOf(list) { return RosterCore.pagesWant(Object.keys(list).map(function (id) { return Object.assign({}, list[id], { id: id }); }), arr('services')); }
    /** Had this page heard of a change of that time (or a later one) 20 seconds before `t`? Then everything up to it could be seen at t. */
    function heardBy(at, t) { var h = pc.heard.filter(function (x) { return x.at >= at; })[0]; return !!h && t - h.when >= HEARD; }
    function pagesCheckNow(o) {
      var from = monthNow(), asked = Date.now(), run = { gen: subGen, asked: asked };
      return pagesAsk(o.full ? fs.collection(PAGES) : fs.collection(PAGES).where(pageId(), '>=', from)).then(function (have) {
        var now = have.now, mark = now ? atMs(now.mark) : 0; if (now) now._seen = (atOf[PAGES] || {}).now || 0;   // when it was last written: nobody else may have written it since (pagesSave)
        if (now && now.off === true && !o.on) { pagesNote({ at: Date.now(), months: now.months || [], mark: 0, on: false }); return { ok: true, why: 'off', wrote: 0 }; }
        if (!mark) return pagesFirst(now || null);
        pagesNote({ months: now.months || [], mark: mark, on: true });
        var full = !!o.full || !(Date.now() - atMs(now.full) < PAGES_FULL); if (full && !o.full) return pagesCheckNow({ full: true });
        run.asked = Date.now();
        return changedSince(mark).then(function (ch) {
          var want = wantOf(ch.list), look = {}, svc = raw.services || {};
          Object.keys(want).concat(Object.keys(have)).forEach(function (ym) { if (ym !== 'now' && (full || ym >= from)) look[ym] = 1; });
          Object.keys(ch.ids).forEach(function (id) { var s = svc[ch.list[id].serviceId]; if (s) look[RosterCore.monthOf(s.date)] = 1; });
          var fetch = Object.keys(look).filter(function (ym) { return !have[ym] && (now.months || []).indexOf(ym) >= 0; });
          return Promise.all(fetch.map(function (ym) { return doc(PAGES + '/' + ym).get({ source: 'server' }).then(function (s) { took(PAGES, 1); if (s.exists) have[ym] = s.data(); }); })).then(function () {
            var w = {}, h = {}; Object.keys(look).forEach(function (ym) { w[ym] = want[ym] || {}; if (have[ym]) h[ym] = have[ym]; });
            return linesSure(RosterCore.pagesDiff(w, h), ch.ids);
          }).then(function (diff) {
            var next = ch.newest && heardBy(ch.newest, run.asked) ? Math.floor(ch.newest) + 1 : 0, gap = Object.keys(have).some(function (ym) { return ym !== 'now' && (now.months || []).indexOf(ym) < 0; });
            if (!diff.length && ch.n < FOLD_AT && !full && !o.on && !gap) { pagesNote({ at: Date.now() }); return { ok: true, why: '', wrote: 0 }; }
            if (!diff.length && !next && !full && !o.on && !gap) { pagesSoon(); return { ok: true, why: '', wrote: 0 }; }
            return pagesSave(now, diff, { mark: next, full: full, on: !!o.on, have: Object.keys(have) }, run).then(function (n) {
              pagesNote({ at: Date.now() }); if (ch.n && !next) pagesSoon();
              return { ok: true, why: '', wrote: n };
            });
          });
        });
      });
    }
    /** Lines that differ though their place has not changed since mark: another phone may just have deleted it, or have written a change this one has not
     *  heard of yet. So the database is asked for the place itself, once, and its answer counts (many of one month: with one question for that month). */
    function linesSure(diff, changedIds) {
      var dead = ((syncRecs.assignments || {}).dead) || {}, list = raw.assignments || {}, ask = {}, by = {}, got = {};
      diff.forEach(function (d) {
        if (changedIds[d.id] || (!d.line && !list[d.id] && (heard['assignments~' + d.id] || dead[d.id]))) return;   // this phone knows
        if (!ask[d.id]) { ask[d.id] = 1; (by[d.ym] = by[d.ym] || []).push(d.id); }
      });
      return Promise.all(Object.keys(by).map(function (ym) {
        if (by[ym].length > 20) return pub().where('periodId', '==', ym).get({ source: 'server' }).then(function (snap) { took('assignments', size(snap)); snap.docs.forEach(function (d) { got[d.id] = d.data(); }); });
        return Promise.all(by[ym].map(function (id) { return doc('assignments/' + id).get({ source: 'server' }).then(function (s) { took('assignments', 1); got[id] = s.exists ? s.data() : null; }); }));
      })).then(function () {
        return diff.filter(function (d) {
          if (!ask[d.id]) return true;
          if (got[d.id] === undefined) return false;   // not in that month's answer: left alone, looked at again the next time
          var a = got[d.id]; d.line = a && monthOfTurn(a) === d.ym ? RosterCore.pageLine(a) : '';
          return d.line !== d.was;
        });
      });
    }
    /** Write the lines, and `now` with them, in one transaction. now: as it was seen; o: { mark: 0 leaves it, full, on, have: the pages seen }. A line
     *  somebody has changed since is left as it is. Not after 45 seconds (a phone that slept in between): then it looks again. Resolves how many lines. */
    function pagesSave(now, diff, o, run) {
      var by = {}, n = 0; diff.forEach(function (d) { (by[d.ym] = by[d.ym] || []).push(d); });
      var months = Object.keys(by), nref = doc(PAGES + '/now'), stop = function (m) { var e = new Error(m); e.code = 'aborted-here'; return e; };
      return fs.runTransaction(function (tx) {
        n = 0; if (run.gen !== subGen || !session || Date.now() - run.asked > 45000) throw stop('too long ago');
        return Promise.all([tx.get(nref)].concat(months.map(function (ym) { return tx.get(doc(PAGES + '/' + ym)); }))).then(function (s) {
          var cur = s[0].exists ? s[0].data() : null, list = {};
          if (!cur || atMs(cur.mark) !== atMs(now.mark) || atMs(cur._at) !== (now._seen || 0) || !!cur.off !== !!now.off) throw stop('another phone was first');
          (cur.months || []).concat(o.have || []).forEach(function (ym) { if (ym !== 'now') list[ym] = 1; });
          months.forEach(function (ym, i) {
            var page = s[i + 1].exists ? s[i + 1].data() : null, t = (page && page.t) || {}, lines = by[ym].filter(function (d) { return (t[d.id] || '') === d.was; });
            if (!lines.length || (!page && !lines.some(function (d) { return d.line; }))) return;
            n += lines.length; list[ym] = 1;
            if (!page) { var all = {}; lines.forEach(function (d) { if (d.line) all[d.id] = d.line; }); tx.set(doc(PAGES + '/' + ym), { v: 1, t: all, _at: serverTime() }); return; }
            var args = [doc(PAGES + '/' + ym)]; lines.forEach(function (d) { args.push(fpath('t', d.id), d.line || fvDel()); }); args.push('_at', serverTime());
            tx.update.apply(tx, args);
          });
          var up = { months: Object.keys(list).sort(), _at: serverTime() }; if (o.mark) up.mark = timeOf(o.mark); if (o.full) up.full = serverTime(); if (o.on) up.off = false;
          tx.update(nref, up);
        });
      }).then(function () { lastWrite = Date.now(); stats.writes += months.length + 1; var set = { on: true }; if (o.mark) set.mark = o.mark; set.months = (now.months || []).concat(months).filter(function (x, i, a) { return a.indexOf(x) === i; }).sort(); pagesNote(set); return n; });
    }
    /** The first time (or switched on again with none there): every page, read back and compared; `now` last, and only when all is right. Until it is there no phone
     *  uses the pages. seen: `now` as it is, without a mark (switched off before there were any), or null. */
    function pagesFirst(seen) {
      var day = now().slice(0, 10), run = { gen: subGen, asked: Date.now() }, no = function (why) { return { ok: false, why: why, wrote: 0 }; }, top = atMax.assignments || 0;
      if (pagesNote().tried === day || noAt.assignments) return Promise.resolve(no('later'));   // noAt: places without a change time yet (stampOld) would each be fetched again by every phone once they have one
      return changedSince(top || 1).then(function (ch) {   // answered: the index is there
        top = Math.max(top, ch.newest); if (top && !heardBy(top, run.asked)) { pagesSoon(); return no('later'); }   // a change of a moment ago: once it is quiet
        var want = wantOf(ch.list), months = Object.keys(want).sort(), places = months.reduce(function (n, ym) { return n + Object.keys(want[ym]).length; }, 0);
        var giveUp = function (why) { pagesNote({ tried: day }); audit('Tried to put the roster on small pages; it didn’t check out, so phones load it as before (' + why + ')', PAGES + '/now'); return no('later'); };
        if (months.some(function (ym) { return Object.keys(want[ym]).length > PAGE_MOST; })) return giveUp('a month is too big');
        return pagesAsk(fs.collection(PAGES)).then(function (had) {
          var sets = months.map(function (ym) { return [ym, want[ym]]; }).concat(Object.keys(had).filter(function (ym) { return ym !== 'now' && !want[ym]; }).map(function (ym) { return [ym, {}]; }));
          var step = function () {
            var part = sets.splice(0, 10); if (!part.length) return null; if (run.gen !== subGen) throw new Error('stopped');
            var b = fs.batch(); part.forEach(function (x) { b.set(doc(PAGES + '/' + x[0]), { v: 1, t: x[1], _at: serverTime() }); }); lastWrite = Date.now(); stats.writes += part.length;
            return b.commit().then(step);
          };
          return Promise.resolve(step()).then(function () { return pagesAsk(fs.collection(PAGES)); });
        }).then(function (back) {
          if (RosterCore.pagesDiff(want, back).length) return giveUp('read back differs');
          var left = Object.keys(back).filter(function (ym) { return ym !== 'now'; }).sort(), nref = doc(PAGES + '/now'), over = {};
          Object.keys(want).forEach(function (ym) { Object.keys(want[ym]).forEach(function (id) { if (raw.assignments && !raw.assignments[id] && !ch.ids[id]) (over[ym] = over[ym] || []).push(id); }); });   // deleted in these seconds
          return fs.runTransaction(function (tx) {
            if (run.gen !== subGen) throw new Error('stopped');
            return tx.get(nref).then(function (s) {
              if (s.exists && (!seen || atMs(s.data().mark))) throw Object.assign(new Error('another phone was first'), { code: 'aborted-here' });
              Object.keys(over).forEach(function (ym) { var args = [doc(PAGES + '/' + ym)]; over[ym].forEach(function (id) { args.push(fpath('t', id), fvDel()); }); args.push('_at', serverTime()); tx.update.apply(tx, args); });
              tx.set(nref, { v: 1, mark: timeOf(Math.floor(top) + 1), months: left, full: serverTime(), _at: serverTime() });
            });
          }).then(function () {
            lastWrite = Date.now(); stats.writes++; pagesNote({ at: Date.now(), months: left, mark: Math.floor(top) + 1, on: true, tried: '' }); pagesSoon();   // once more when it is quiet: what changed meanwhile
            audit('Put the roster on small pages: ' + months.length + (months.length === 1 ? ' month, ' : ' months, ') + places + ' scheduled positions', PAGES + '/now');
            return { ok: true, why: '', wrote: places };
          });
        });
      });
    }
    /** Right after a month was published: its page, at once, for the places just published. mark stays as it was, so the pages' readers get them either way. */
    function pagesPublished(ym, ids) {
      if (!rosterer() || offlineNow() || quotaLoad || !ids.length || !pagesNote().on) return Promise.resolve(false);
      var run = { gen: subGen, asked: Date.now() };
      return Promise.all([doc(PAGES + '/now').get({ source: 'server' }), doc(PAGES + '/' + ym).get({ source: 'server' })]).then(function (s) {
        took(PAGES, 2); var n = s[0].exists ? s[0].data() : null; if (!n || n.off || !atMs(n.mark)) return false; n._seen = atMs(n._at);
        var t = s[1].exists ? s[1].data().t || {} : {}, diff = [];
        ids.forEach(function (id) { var a = get('assignments', id), l = a && monthOfTurn(a) === ym ? RosterCore.pageLine(a) : ''; if (l && l !== t[id]) diff.push({ ym: ym, id: id, line: l, was: t[id] || '' }); });
        return diff.length ? pagesSave(n, diff, {}, run) : 0;
      }).catch(function (e) { console.warn('The page of ' + ym + ' follows in a moment', e && (e.code || e.message)); pagesSoon(); return false; });
    }
    /** Administrators: the pages off (every phone goes back to the whole list at once), or on again after every page has been checked. */
    function rosterPagesOff(on) {
      if (!session || previewRole || !is('admin') || offlineNow()) return Promise.resolve({ ok: false, why: 'later' });
      if (!on) { pagesNote({ tried: '' }); return pagesCheck({ full: true, on: true }); }
      var ref = doc(PAGES + '/now');
      return fs.runTransaction(function (tx) { return tx.get(ref).then(function (s) { if (s.exists) tx.update(ref, { off: true, _at: serverTime() }); else tx.set(ref, { v: 1, months: [], off: true, _at: serverTime() }); }); })
        .then(function () { lastWrite = Date.now(); stats.writes++; pagesNote({ on: false, mark: 0 }); pc.why = 'off'; return { ok: true, why: 'off' }; }, function (e) { err(e, 'save this'); return { ok: false, why: 'later' }; });
    }
    function rosterPagesState() {
      var n = pagesNote(), on = n.on === true && draftsNow();
      return { on: on, months: (n.months || []).slice(), checked: n.at ? new Date(n.at).toISOString() : '', why: !draftsNow() ? 'drafts' : pc.why === 'index' || pc.why === 'rules' ? pc.why : n.on === false ? 'off' : '' };
    }

    function stopExtras() { Object.keys(extraSubs).forEach(function (k) { try { extraSubs[k](); } catch (e) {} }); extraSubs = {}; }
    /** Archive source files remain available to each record's readers; preview copies have stricter read rules. */
    // The file first, then its preview copy: the rules only accept a preview that is an exact copy of a saved part.
    function fileSave(id, parts, had) {
      var extra = []; for (var i = parts.length; i < (had || 0); i++) extra.push(i);
      return Promise.all(parts.map(function (data, i) { return doc('archive/' + id + '/parts/' + i).set({ data: data }); }))
        .then(function () { return Promise.all(parts.map(function (data, i) { return doc('archivePreviews/' + id + '/parts/' + i).set({ data: data }); })); })
        .then(function () {
          return Promise.all(extra.map(function (i) { return doc('archivePreviews/' + id + '/parts/' + i).delete().then(function () { return doc('archive/' + id + '/parts/' + i).delete(); }); }));
        });
    }
    function fileLoad(id, n) {
      var jobs = []; for (var i = 0; i < n; i++) jobs.push(doc('archive/' + id + '/parts/' + i).get());
      return Promise.all(jobs).then(function (snaps) { return snaps.map(function (s) { if (!s.exists) throw new Error('A part of the file is missing'); return s.data().data || ''; }); });
    }
    /** Preview copies are a separate endpoint, limited by Firestore rules to Administrators and Council members. */
    function filePreviewLoad(id, n) {
      if (offlineNow()) return Promise.reject(new Error('Preview requires an online connection'));
      var previews = [];
      for (var i = 0; i < n; i++) previews.push(doc('archivePreviews/' + id + '/parts/' + i).get({ source: 'server' }));
      return Promise.all(previews).then(function (snaps) {
        var missing = [];
        snaps.forEach(function (snap, part) { if (!snap.exists) missing.push(part); });
        if (!missing.length) return snaps.map(function (snap) { return snap.data().data || ''; });
        return Promise.all(missing.map(function (part) {
          return doc('archive/' + id + '/parts/' + part).get({ source: 'server' }).then(function (source) {
            if (!source.exists) throw new Error('A part of the file is missing');
            var data = source.data().data || '';
            return doc('archivePreviews/' + id + '/parts/' + part).set({ data: data }).then(function () { return data; });
          });
        })).then(function (copied) {
          var next = 0;
          return snaps.map(function (snap) { return snap.exists ? snap.data().data || '' : copied[next++]; });
        });
      });
    }
    /** Publish the deliberately limited, Administrator-approved copy used by the membership form. */
    function applicationDocumentSave(id, data, parts, old) {
      var jobs = [];
      var version = data.fileVersion;
      (parts || []).forEach(function (part, i) { jobs.push(doc('applicationDocuments/' + id + '/files/' + version + '/parts/' + i).set({ data: part })); });
      return Promise.all(jobs).then(function () {
        return doc('applicationDocuments/' + id).set(clean(data));
      }).then(function () {
        var stale = [];
        for (var i = 0; old && old.fileVersion && i < (old.parts || 0); i++) {
          stale.push(doc('applicationDocuments/' + id + '/files/' + old.fileVersion + '/parts/' + i).delete());
        }
        return Promise.all(stale);
      }).catch(function (e) { err(e, 'publish the membership application document'); throw e; });
    }
    function applicationDocumentRemove(id, previous) {
      return doc('applicationDocuments/' + id).delete().then(function () {
        var jobs = [];
        var old = previous || {};
        for (var i = 0; i < (old.parts || 0); i++) if (old.fileVersion) jobs.push(doc('applicationDocuments/' + id + '/files/' + old.fileVersion + '/parts/' + i).delete());
        return Promise.all(jobs);
      }).catch(function (e) { err(e, 'remove the membership application document'); throw e; });
    }
    function applicationDocumentFile(id, version, n) {
      var jobs = [];
      for (var i = 0; i < n; i++) jobs.push(doc('applicationDocuments/' + id + '/files/' + version + '/parts/' + i).get());
      return Promise.all(jobs).then(function (snaps) {
        return snaps.map(function (s) { if (!s.exists) throw new Error('A part of the document is missing'); return s.data().data || ''; });
      });
    }
    function forget(coll) { Object.keys(local).forEach(function (k) { if (k.split('/')[0] === coll) delete local[k]; }); }
    function stop() { if (session && ready) syncSave(); subGen++; dirDue = null; sureEnd(); unsubs.forEach(function (u) { try { u(); } catch (e) {} }); unsubs = []; shares([]); careAll(null); stopExtras(); stopLazy(); restEnd(); clearTimeout(pc.timer); pc = pcNew(); rp = rpNew(); clearTimeout(remoteTimer); auditLast = null; auditMore = false; ready = false; clearTimeout(rebuildTimer); rebuildTimer = null; rebuildWantsRemote = false; mailForget(); }
    function remoteChanged() {
      clearTimeout(remoteTimer);
      remoteTimer = setTimeout(toldRemote, 300);
    }
    function toldRemote() { remoteListeners.forEach(function (fn) { try { fn(); } catch (e) { console.error(e); } }); }
    /* ---------- the audit log: only under Privacy → Audit log, a page at a time (it was 1,000 records on every sign-in) ----------
     * auditPage(false): the newest AUDIT_PAGE entries; auditPage(true): the next page ("Load more"). Asked once, not listened to:
     * entries written on this device are added as they are written (auditEntry); others' appear when the page is opened again. */
    var AUDIT_PAGE = 150, auditLast = null, auditMore = false, auditAsking = null;
    function auditPage(more) {
      if (!session || previewRole || !may('privacy')) return Promise.resolve({ more: false });
      if (auditAsking) return auditAsking;
      if (more && !auditLast) more = false;
      var q = fs.collection('audit').orderBy('ts', 'desc');
      if (more) q = q.startAfter(auditLast);
      return (auditAsking = q.limit(AUDIT_PAGE).get().then(function (snap) {
        auditAsking = null;
        var m = more ? Object.assign({}, raw.audit || {}) : {};
        snap.docs.forEach(function (d) { m[d.id] = d.data(); });
        raw.audit = m; took('audit', size(snap));
        if (snap.docs.length) auditLast = snap.docs[snap.docs.length - 1];
        auditMore = snap.docs.length >= AUDIT_PAGE;
        if (ready) { rebuild(); remoteChanged(); }
        return { more: auditMore };
      }, function (e) { auditAsking = null; if (overQuota(e)) quotaTell(); throw e; }));
    }
    /** Every audit entry about one record (e.g. 'people/p12'), for a person's "everything held about them" download. */
    function auditFor(target) {
      if (!session || previewRole || !may('privacy')) return Promise.resolve([]);
      return fs.collection('audit').where('target', '==', target).get().then(function (snap) {
        took('audit', size(snap));
        return snap.docs.map(function (d) { var o = d.data() || {}; o.id = d.id; delete o.ts; return o; }).sort(function (a, b) { return a.at < b.at ? 1 : -1; });
      });
    }

    /* ---------- lists asked for only when a page needs them (need(c)), then kept up to date for the rest of the visit ----------
     * The books (701 at Christ Church Howick) are only shown in the Library, so they aren't part of every sign-in. */
    var lazySubs = {}, lazyWait = {};
    function lazyRefs(c) {
      var st = (raw.settings && raw.settings.church) || {}, me = session.personId, out = {};
      if (c === 'books') {
        out.books = fs.collection('books');
        out.libraryStats = fs.collection('libraryStats');   // the stars and the times borrowed: two small records, only with the books
        // The librarians' "these aren't duplicates" list: Administrators, and librarians (firestore.rules)
        if (is('admin')) out.libraryDuplicateIgnores = fs.collection('libraryDuplicateIgnores');
        else if (previewLib || (!previewRole && me && (st.librarianIds || []).indexOf(me) >= 0)) out['libraryDuplicateIgnores:all'] = fs.collection('libraryDuplicateIgnores');
      }
      // The Archives' "The whole church" documents (access church): every signed-in person reads them (firestore.rules seesRecord), asked for
      // when the Archives page opens and not at every start. Administrators already have every record (extras()). Cost: one query – one read
      // per such document, or one read if there are none – the first time the page opens in a visit; after that only what changes.
      if (c === 'archive' && me && !previewRole && !is('admin') && ((st.modules || {}).archive === true || (st.modules || {}).library === true)) out['archive:church'] = fs.collection('archive').where('access', '==', 'church');
      // Find a Midweek Group (settings/lifeList): one record, read by everyone who signs in (firestore.rules settings), asked for when the
      // Midweek Groups page opens and not at every start. Cost: one read the first time the page opens in a visit (none for a device that
      // already has it and nothing changed), then one read each time it changes while the app stays open.
      if (c === 'lifeList' && me && (st.modules || {}).life === true) out.lifeList = fs.doc('settings/lifeList');
      // Email to a group: the sends (never their lists or files), when the Email page opens. Administrators and Pastors all of them, with
      // mailOut/day; a Roster coordinator only those of the people on their own sign-in, and the list of who may be emailed (need: mailNeed). Cost:
      // one read for each send (they are kept 90 days), or one when there is none.
      if (c === 'mailOut' && me && !previewRole) {
        if (is('admin', 'pastor')) out.mailOut = fs.collection('mailOut');
        else if (is('rosters')) myIds().forEach(function (id) { if (id) out['mailOut:' + id] = fs.collection('mailOut').where('by', '==', id); });
      }
      return out;
    }
    function need(c) {
      if (!session || !fs) return Promise.resolve();
      if (c === 'books' && lazyWait.books) pagesRefresh();
      if (c === 'mailOut' && lazyWait.mailOut) return lazyWait.mailOut.then(mailNeed);
      if (lazyWait[c]) return lazyWait[c];
      var p = lazyWait[c] = (c === 'books' ? booksNeed() : c === 'mailOut' ? Promise.all([listenLazy(c, lazyRefs(c)), mailNeed()]) : listenLazy(c, lazyRefs(c))).then(function () {
        p.ready = true;
        if (ready) { rebuild(); clearTimeout(remoteTimer); remoteListeners.forEach(function (fn) { try { fn(); } catch (e) { console.error(e); } }); }   // the page waiting for it is drawn at once
      });
      return p;
    }
    /** Listen to lists asked for with need(): resolves once each has answered (or been refused). */
    function listenLazy(c, refs) {
      var keys = Object.keys(refs);
      if (!keys.length) return Promise.resolve();
      return new Promise(function (done) {
        var waiting = keys.length, once = {};
        var arrived = function (k) { if (once[k]) return; once[k] = 1; if (--waiting === 0) done(); };
        keys.forEach(function (k) {
          keyColl[k] = k.split(':')[0];
          lazySubs[k] = listen(k, refs[k], false, function (snap) {
            var m = fromSnap(k, snap); raw[k] = m; seen(k, snap);
            counted(k, snap, !once[k]);
            if (once[k]) { if (ready) rebuildSoon(!snap.metadata.hasPendingWrites); } else arrived(k);
          }, function (e) {
            console.warn('Could not load ' + k, e && e.code); if (overQuota(e)) quotaTell();
            raw[k] = raw[k] || {}; delete lazySubs[k]; arrived(k);
          });
        });
      });
    }

    /* ---------- the Library's catalogue on a few pages (docs/architecture/handover/library-reads-design.md, job 1) ----------
     * Opening the Library asks for libraryCatalogue once (get(), never listened to). Pages there and none switched off: the books
     * list is made from them and from libraryStats/out (what is on loan, listened to with the scores), and `books` is not asked for.
     * No pages, a page switched off, or the pages can't be read: `books` is listened to exactly as before. Fetched again on the next
     * opening after 30 minutes (librarians 5), so new and corrected books show then. The librarians' apps keep the pages in step
     * (booksWrite, pagesWrite) and put them right (catalogueCheck); an Administrator's app makes them the first time (pagesBuild). */
    var catSt = { mode: '', at: 0, asking: null, ok: false, auto: false };
    var MEMBER_REFETCH = 30 * 60000, LIBRARIAN_REFETCH = 5 * 60000, LIB_FULL_DAYS = 30, LIB_TRIED = here('church_hub_pref_libraryMove');
    function catOn() { return catSt.mode === 'pages'; }
    function outRec() { return (raw.libraryStats || {}).out || null; }
    function fpath() { var F = fb.firestore.FieldPath, a = Array.prototype.slice.call(arguments); return new (Function.prototype.bind.apply(F, [null].concat(a)))(); }
    function fvDel() { return fb.firestore.FieldValue.delete(); }
    // Which lists have answered from the database itself (not only from this device's copy): the move waits for the books and loans
    var serverSeen = {};
    function seen(k, snap) { if (snap && !(snap.metadata && snap.metadata.fromCache) && !(snap.metadata && snap.metadata.hasPendingWrites)) serverSeen[k] = true; }
    /** Ask for the pages once (from this device's copy when the day's allowance is used up, or offline). Resolves { pageId: page },
     *  or null when they can't be read (older rules, an error). */
    function pagesFetch() {
      if (catSt.asking) return catSt.asking;
      var q = fs.collection('libraryCatalogue'), fromCopy = quotaLoad || offlineNow();
      var got = function (snap) {
        catSt.asking = null; keyColl.libraryCatalogue = 'libraryCatalogue';
        raw.libraryCatalogue = fromSnap('libraryCatalogue', snap); sizes.libraryCatalogue = snap.docs.length; catSt.ok = true;
        if (!(snap.metadata && snap.metadata.fromCache)) { took('libraryCatalogue', size(snap)); catSt.at = Date.now(); }
        return raw.libraryCatalogue;
      };
      return (catSt.asking = (fromCopy ? q.get({ source: 'cache' }) : q.get()).then(got, function (e) {
        if (!overQuota(e)) throw e;
        quotaTell(); return q.get({ source: 'cache' }).then(got);
      }).catch(function (e) { catSt.asking = null; console.warn('Library pages not read', e && e.code); return null; }));
    }
    function pagesUsable(pages) { var l = Library.pageList(pages || {}); return l.length > 0 && !l.some(function (p) { return p.off; }); }
    function booksNeed() {
      return pagesFetch().then(function (pages) {
        catSt.mode = pagesUsable(pages) ? 'pages' : 'books';
        var refs = lazyRefs('books');
        if (catOn()) delete refs.books;   // the pages instead of 701 records
        return listenLazy('books', refs);
      }).then(function () { catSt.auto = false; setTimeout(libAuto, 1500); });
    }
    /* ---------- the song library's pages (Store.songsOpen; js/songs.js) ----------
     * Fetched with get(), never listened to. A device that has them asks only for the pages changed since it last looked: the pages themselves are in its
     * copy of the database (wiped with it), and beside them it keeps one small mark for this sign-in: { at: the newest change seen, n: how many pages,
     * full: when it last fetched them all }. No mark, one older than 14 days, or a copy that holds less than the mark says: all pages. Pages are never
     * deleted (firestore.rules), so there are no deletions to hear about. Reads: one for each page the database gives, at least one for a question. */
    var SONGS_KEY = here('church_hub_songs:'), SONGS_AGAIN = 5 * 60000, songSt = songNew(), songLine = Promise.resolve(), songSoon = null;
    function songNew() { return { pages: null, seen: 0, mark: null, asking: null }; }   // pages: { page: { v, s } }; seen: when the database last answered
    function songPages() { return songSt.pages; }
    /** What this device remembers of them goes, wherever its copy of the database does (wipe, a shared computer, the end of a sign-in). */
    function songForget() {
      songSt = songNew(); clearTimeout(songSoon);
      try { Object.keys(localStorage).forEach(function (k) { if (k.indexOf(SONGS_KEY) === 0) localStorage.removeItem(k); }); } catch (x) {}
    }
    function songMark(m) {
      var keep = !!session && !sharedComputer() && !noCopy;
      if (m) { songSt.mark = m; if (keep) try { localStorage.setItem(SONGS_KEY + session.email, JSON.stringify(m)); } catch (x) { /* full: all pages again next time */ } return m; }
      if (!songSt.mark && keep) try { songSt.mark = JSON.parse(localStorage.getItem(SONGS_KEY + session.email) || 'null'); } catch (x) {}
      m = songSt.mark; return m && m.at > 0 && Math.abs(Date.now() - m.full) < FULL_EVERY ? m : null;
    }
    /** An answer's pages → { pages, at: their newest change }. */
    function songSnap(snap) {
      var out = { pages: {}, at: 0 };
      snap.docs.forEach(function (d) { var x = d.data() || {}; out.at = Math.max(out.at, atMs(x._at)); out.pages[d.id] = { v: x.v, s: x.s || {} }; });
      return out;
    }
    function songShow(pages) {
      var had = songSt.pages; if (had && same(had, pages)) return;
      songSt.pages = pages; rev++;
      if (ready) { clearTimeout(remoteTimer); remoteListeners.forEach(function (fn) { try { fn(); } catch (e) { console.error(e); } }); }   // the page waiting for them is drawn at once
    }
    /** now_: whatever was asked a moment ago (after a save, before a deletion). → true when the database has answered, false when it hasn't. Never rejects. */
    function songsLook(now_) {
      var st = songSt, q; if (!session || !fs) return Promise.resolve(false);
      if (st.asking) return now_ ? st.asking.then(function () { return st === songSt && songsLook(true); }) : st.asking;
      if (!now_ && st.seen && Date.now() - st.seen < SONGS_AGAIN) return Promise.resolve(true);
      q = fs.collection('songs');
      var mine = function () { return st === songSt && !!session; };   // not after signing out or "View as" meanwhile
      var kept = function () { return st.pages ? Promise.resolve(null) : q.get({ source: 'cache' }).then(songSnap, function () { return { pages: {}, at: 0 }; }); };
      var whole = function () {
        return q.get({ source: 'server' }).then(function (snap) {
          took('songs', size(snap)); if (!mine()) return false;
          var x = songSnap(snap); songMark({ at: x.at, n: snap.docs.length, full: Date.now() }); songShow(x.pages); return true;
        });
      };
      var since = function (m) {
        return q.where('_at', '>', fb.firestore.Timestamp.fromMillis(m.at - EARLIER)).get({ source: 'server' }).then(function (snap) {
          took('songs', size(snap)); if (!mine()) return false;
          var x = songSnap(snap), all_ = Object.assign({}, st.pages, x.pages);
          songMark({ at: Math.max(m.at, x.at), n: Object.keys(all_).length, full: m.full }); songShow(all_); return true;
        });
      };
      var ask = kept().then(function (copy_) {
        if (!mine()) return false;
        var m = songMark(), few = copy_ && (!m || Object.keys(copy_.pages).length < m.n || copy_.at < m.at);
        if (offlineNow() || quotaLoad) { if (copy_ && Object.keys(copy_.pages).length) songShow(copy_.pages); return false; }
        if (!m || few) return whole();
        if (copy_) songShow(copy_.pages);
        return since(m);
      }).catch(function (e) {
        console.warn('Songs not read', e && e.code); if (overQuota(e)) quotaTell();
        if (!mine()) return false;
        st.refused = !!e && e.code === 'permission-denied';   // the database still has the rules from before the songs
        return kept().then(function (c) { if (mine() && c && Object.keys(c.pages).length) songShow(c.pages); return false; });
      }).then(function (ok) { st.asking = null; if (ok) { st.seen = Date.now(); st.refused = false; } return ok; });
      return (st.asking = ask);
    }
    /** Changes to the songs, one after another (two at once on one page would get in each other's way). */
    function songNext(fn) {
      var gen = subGen, p = songLine.then(function () { if (gen !== subGen) throw songErr('failed', 'signed out meanwhile'); return fn(); });   // never as the next person here
      songLine = p.catch(function () {}); return p.catch(songFail);
    }
    function songFail(e) { console.warn('Songs not saved', e && (e.code || e.message)); if (overQuota(e)) quotaTell(); throw songErr('failed', 'This could not be saved. Please try again.'); }
    /** One song: make(the song as the database holds it, or undefined) → what it becomes; make null: it is taken out. In one step that reads its page
     *  first (one read; one more for each page that turned out to be full), so nothing anyone else saved on that page is lost. The page is fetched again
     *  a moment later, once for a whole run of saves, so that this device's own copy has it too, for when there is no connection. */
    function songPut(id, make) {
      return songNext(function () {
        return (songSt.pages && songSt.seen ? Promise.resolve(true) : songsLook(true)).then(function (ok) {
          if (!ok) throw songErr('failed', 'not reached');
          var st = songSt, pid = '', page = null, was = false, n = 0;
          return fs.runTransaction(function (tx) {
            var pages = Object.assign({}, st.pages), read = {};
            var find_ = function () {
              pid = Songs.pageFor(pages, id); if (read[pid]) return null;
              return tx.get(doc('songs/' + pid)).then(function (s) { n++; read[pid] = s; var d = s.exists ? s.data() : {}; pages[pid] = { v: 1, s: d.s || {} }; return find_(); });
            };
            return Promise.resolve(find_()).then(function () {
              var had = pages[pid].s[id], ref = doc('songs/' + pid); was = had !== undefined; page = copy(pages[pid]);
              if (!make) { if (!was) return; delete page.s[id]; tx.update(ref, fpath('s', id), fvDel(), '_at', serverTime()); return; }
              page.s[id] = make(had);
              if (was && same(page.s[id], had)) return;   // as it is already
              if (read[pid].exists) tx.update(ref, fpath('s', id), page.s[id], '_at', serverTime());
              else { var s = {}; s[id] = page.s[id]; tx.set(ref, { v: 1, s: s, _at: serverTime() }); }
            });
          }).then(function () {
            took('songs', n); lastWrite = Date.now(); stats.writes++;
            if (st !== songSt) return was;
            var set = {}; set[pid] = page; songSt.pages = Object.assign({}, songSt.pages, set);
            clearTimeout(songSoon); songSoon = setTimeout(function () { if (st === songSt) songsLook(true); }, 1500);
            return was;
          });
        });
      });
    }
    /** Store.songKeysWithout: looked at now, then written in one go, only that person's box on each song. */
    function songKeysWithout(pid) {
      return songNext(function () {
        return songsLook(true).then(function (ok) {
          if (!ok) { if (songSt.refused) return 0; throw songErr('failed', 'not reached'); }   // refused: no such list at this church yet, so nobody is in it
          var b = fs.batch(), pages = Object.assign({}, songSt.pages), n = 0;
          Object.keys(pages).forEach(function (id) {
            var hit = Object.keys(pages[id].s).filter(function (k) { return ((pages[id].s[k] || {}).keys || {})[pid] !== undefined; }); if (!hit.length) return;
            var page = pages[id] = copy(pages[id]), set = [];
            hit.forEach(function (k) { n++; delete page.s[k].keys[pid]; set.push(fpath('s', k, 'keys', pid), fvDel()); });
            b.update.apply(b, [doc('songs/' + id)].concat(set, ['_at', serverTime()])); stats.writes++;
          });
          if (!n) return 0;
          var st = songSt; lastWrite = Date.now();
          return b.commit().then(function () { if (st === songSt) songSt.pages = pages; return n; });
        });
      });
    }
    /** Listen to `books` again (the pages were switched off, or found switched off at a later opening). */
    function booksListen() {
      catSt.mode = 'books';
      if (lazySubs.books) return Promise.resolve();
      return listenLazy('books', { books: fs.collection('books') }).then(function () { if (ready) { rebuild(); remoteChanged(); } });
    }
    /** Back on the Library page later in the visit: fetch the pages again when the last fetch is old enough (members 30 minutes,
     *  librarians 5) – new and corrected books show then. */
    function pagesRefresh() {
      if (!catOn() || catSt.asking || offlineNow() || quotaLoad || !lazyWait.books || !lazyWait.books.ready) return;
      if (Date.now() - catSt.at < (librarianNow() ? LIBRARIAN_REFETCH : MEMBER_REFETCH)) return;
      pagesFetch().then(function (pages) {
        if (!pages) return;
        if (!pagesUsable(pages)) return booksListen();
        if (ready) { rebuild(); remoteChanged(); }
        catSt.auto = false; libAuto();
      });
    }
    /** What happens by itself when the Library opens: the move on an Administrator's phone (no pages yet), or the quick check on a
     *  librarian's. Once each opening; never while viewing as someone else, offline, or with the day's allowance used up. */
    function libAuto() {
      if (catSt.auto || !session || !ready || previewRole || offlineNow() || quotaLoad || !fs) return;
      catSt.auto = true;
      if (catSt.mode === 'books' && catSt.ok && !Library.pageList(raw.libraryCatalogue || {}).length && is('admin')) { pagesBuild(true); return; }
      if (catOn() && librarianNow() && Date.now() - (catSt.checkedAt || 0) > MEMBER_REFETCH) { catSt.checkedAt = Date.now(); catalogueCheck(false); }
    }
    /** Has a list asked for with need() arrived? (Lists that are always loaded: true.) */
    function needed(c) { return !LAZY_LISTS[c] || !!(lazyWait[c] && lazyWait[c].ready); }
    var LAZY_LISTS = { books: 1, archive: 1, lifeList: 1, mailOut: 1 };
    function stopLazy() {
      Object.keys(lazySubs).forEach(function (k) { try { lazySubs[k](); } catch (e) {} delete raw[k]; }); lazySubs = {}; lazyWait = {};
      delete raw.libraryCatalogue; catSt = { mode: '', at: 0, asking: null, ok: false, auto: false, checkedAt: catSt.checkedAt || 0 }; serverSeen = {};
      songSt = songNew(); clearTimeout(songSoon);   // from this device's copy at the next opening of a page that needs them
    }
    function whenLoaded() {
      outLoad();
      rebuild();
      if (outbox.length && !offlineNow()) setTimeout(sendWaiting, 1000);
      var legacySettings = (raw.settings || {}).church;
      if (role() === 'admin' && legacySettings && Object.prototype.hasOwnProperty.call(legacySettings, 'brochures')) {
        var savedBrochure = (raw.brochure || {}).church;
        if (savedBrochure === undefined) Live.migrateBrochure(legacySettings.brochures);
        else Live.clearLegacyBrochure();
      }
      var meP = get('people', session.personId);
      // Refused for the day's allowance, with no copy on this device: say so – never "set up your church" or "no access"
      if (quotaLoad && (!db.settings || !meP)) return onState({ stage: 'error', reason: 'quota', message: QUOTA_MSG.replace('{time}', quotaReset()) });
      if (!db.settings && role() === 'admin') return onState({ stage: 'setup', email: session.email, needChurch: true });
      if (!db.settings) return onState({ stage: 'noAccess', email: session.email, reason: 'notReady' });
      if (!meP) return onState(role() === 'admin' ? { stage: 'setup', email: session.email } : { stage: 'noAccess', email: session.email, reason: 'noPerson' });
      ready = true; fullLook(); restSoon(REST_AFTER); stats.loaded = Date.now(); stats.marks.ready = Math.round(performance.now());
      // Opened from this device's copy because the allowance is used up: some lists may be missing, so nothing is tidied or
      // kept in step automatically (that could take people out of the directory), and changes wait until it starts again (blocked())
      if (quotaLoad) return onState({ stage: 'ready', person: meP, email: session.email, role: role() });
      syncSave();
      if (!previewRole && is('admin')) setTimeout(function () { if (ready && session) { stampOld().then(function () { if (ready && session) messagesTidy(); }); goneTidy(); declineTidy(); startPastors(); } }, 8000);
      if (!previewRole && is('admin', 'pastor')) syncCouncilPreviewMembers();
      // The church office's app: draft places of someone who stopped, dropped that service or is on a break (Store.clearDrafts asks again itself)
      if (rosterer()) setTimeout(function () { if (ready && session) clearDrafts(); }, 1200);
      // …and the roster pages, half a minute after an opening, at most once an hour on a device
      if (rosterer()) setTimeout(function () { if (ready && session) awake(pagesOpening); }, 30000);
      // …and Keep apart groups still in the old place, people who are gone, and a note about private requests when none is waiting any more
      if (rosterer()) setTimeout(function () {
        if (!ready || !session || !rosterer() || offlineNow()) return;
        moveApart().then(function () { if (ready && session && rosterer()) { serveTidy(); if (raw.apart && !apartAsks().length) askSeenOff(); } }).catch(function (e) { console.warn('Keep apart', e && (e.code || e.message)); });
      }, 900);
      // Employed staff, yes or no, on each person's card for the phones that don't hold the staff details (Store.staffIds): put right once a session
      if (!previewRole && !offlineNow() && is('admin', 'pastor')) employedSweep();
      // The prayer circle: this week's card from the office, at most once a day per church (circleFetch decides; members never ask)
      if (!previewRole && is('admin')) setTimeout(function () { if (ready && session) circleFetch(); }, 4000);
      // The church's counts for the office, once a day, from the device of the account that registered it (officeReport decides)
      if (!previewRole && is('admin')) setTimeout(function () { if (ready && session) officeReport(); }, 5000);
      // Answers to prayer (June and December): is this person asked? One read a day at most, only on phones of who may change the card (reviewLook decides)
      if (!previewRole && is('admin', 'pastor')) setTimeout(function () { if (ready && session) reviewLook(); }, 4500);
      // My own directory entry shows my care groups when Settings asks for it (carers may have added me)
      var dirMe = (raw.directory || {})[session.personId];
      var careDir = careForMembers(db.settings) || Object.keys(raw.directory || {}).some(function (id) { return raw.directory[id].care; });
      if (!previewRole && !offlineNow() && (careDir || (dirMe && dirMe.care))) {
        // Administrators and Pastors: everyone's entry, in case a change was missed (e.g. saved before the rules allowed it)
        dirSoon(is('admin', 'pastor') ? '' : session.personId);
      }
      // Birthdays in the directory (0.115): filled in once for the entries written before them (Administrators and Pastors)
      if (!previewRole && !offlineNow() && is('admin', 'pastor') && !careDir && typeof Celebrate !== 'undefined') {
        var dets = merged('details', 'detailsMe'), cardsNow = raw.people || {};
        var behind = Object.keys(raw.directory || {}).some(function (id) {
          var want = Celebrate.forDirectory(Object.assign({}, dets[id] || {}, cardsNow[id] || {}), (dets[id] || {}).lateSpouseId ? { id: 1 } : null), got = raw.directory[id] || {};
          return (want.birthDay || '') !== (got.birthDay || '') || (want.weddingDay || '') !== (got.weddingDay || '');
        });
        if (behind) dirSoon();
      }
      // Church Partners' names for attendees (names/…): written with each directory entry; filled in once for a church
      // that had a directory before (Administrators and Pastors)
      if (!previewRole && !offlineNow() && is('admin', 'pastor') && !careDir && Object.keys(raw.directory || {}).length && !Object.keys(raw.names || {}).length)
        dirSoon();
      // Midweek Group leaders: who they are, and every adult's name filled in once (Administrators and Pastors)
      if (!previewRole && !offlineNow() && is('admin', 'pastor')) setTimeout(function () {
        if (!ready || !session || previewRole || offlineNow() || !is('admin', 'pastor')) return;
        syncLifeLeaders(true);
      }, 1700);
      // Find a Midweek Group: the list rebuilt once a session, in case a leader switched a group on or off (Administrators and Pastors).
      // Only once every list has arrived (syncLifeList checks Live.loaded), never while viewing as someone else.
      if (!previewRole && !offlineNow() && is('admin', 'pastor')) setTimeout(function () {
        if (!ready || !session || previewRole || offlineNow() || !is('admin', 'pastor') || lifeTried) return;
        lifeTried = true; syncLifeList().then(function (ok) { if (!ok) lifeTried = false; });
      }, 2600);
      // Requests to join answered more than 30 days ago are removed, once a session, by anyone who may (once they have arrived: extras())
      if (!previewRole && !offlineNow()) setTimeout(function () {
        if (ready && session && !previewRole && !offlineNow() && Object.keys(raw).some(function (k) { return k.indexOf('lifeAsks:') === 0; })) lifeTidy();
      }, 4000);
      if (!previewRole && !offlineNow() && is('admin')) setTimeout(function () { if (ready && session && !previewRole && !offlineNow() && is('admin')) { syncMinisters(); syncRosterTeam(); syncPettyApprovers(); syncLeaveCard(); syncLeaveOpen(); } }, 2000);
      // What the app does the moment it is ready, nobody has asked for (js/app.js: the day of a first sign-in, upgrades, the Bin): byItself
      byItself = true; try { onState({ stage: 'ready', person: meP, email: session.email, role: role() }); } finally { byItself = false; }
      mailSoon(true);   // email to a group: who may be emailed, and what was withdrawn (Administrators and Pastors; after onState, which says who is signed in)
    }
    /** Administrators: the Leave Manager check robot's card (leaveCheck/card; js/leave-check.js card): the staff (id and email, to match
     *  Leave Manager's Staff tab) and who to tell (every Administrator and the Rector). Written only when it changed, and only while Leave is on. */
    function syncLeaveCard() {
      if (typeof LeaveCheck === 'undefined' || !partOn('leave') || !db.people) return;
      var now = LeaveCheck.card(db.people, ((db.settings || {}).seniorPastorId) || ''), was = (raw.leaveCheck || {}).card || {};
      if (JSON.stringify(now.staff) === JSON.stringify(was.staff || null) && JSON.stringify(now.tell) === JSON.stringify(was.tell || null)) return;
      quietWrite('leaveCheck/card', { staff: now.staff, tell: now.tell, updatedAt: new Date().toISOString() });
    }
    /** Administrators and the Rector (firestore.rules leaveAll): Church & Trellis's open bookings for the Leave Manager check robot, which
     *  can't read leave requests (leaveCheck/open; js/leave-check.js openList: ids, kind of leave, dates, status, the day asked – never a
     *  reason, a note or a name). Quietly, a moment after everyone's leave has loaded or changed (a save on this phone or a change from the
     *  database: rebuildLeave). Written when the list differs from what is stored – and, so the robot can tell it is still true, once a
     *  church day when it was last written on an earlier day. Never offline, never in "View as", never while Leave is off, and never from
     *  leave that is only this device's kept copy so far (fromServer: a phone last online days ago would stamp old bookings with today's
     *  time). Refused by the database (openNo: whose sign-in), it isn't tried again until the app is next opened. */
    var openTimer = null, openSent = '', openNo = '';
    function leaveOpenSoon() { if (openTimer) clearTimeout(openTimer); openTimer = setTimeout(function () { openTimer = null; syncLeaveOpen(); }, 1500); }
    function syncLeaveOpen() {
      if (!ready || !session || stale() || previewRole || offlineNow() || typeof LeaveCheck === 'undefined' || !partOn('leave')) return;
      var admin = is('admin'); if (!admin && !rectorNow()) return;
      var reqKey = admin ? 'leaveRequests' : 'leaveRequests:all', lcKey = admin ? 'leaveCheck' : 'leaveCheck:all';
      if (raw[reqKey] === undefined || raw[lcKey] === undefined) return;   // everyone's leave, and what is stored, haven't arrived yet
      if (fromServer[reqKey] !== true || rebuildTimer || openNo === session.email) return;   // only this device's copy so far, or the database's answer is about to be put together (rebuildLeave asks again)
      var today = LeaveCheck.churchDay(Date.now()), list = LeaveCheck.openList(((db.leave || {}).requests) || [], today);
      var was = (raw[lcKey] || {}).open, wasAt = (atOf[lcKey] || {}).open || 0, sig = JSON.stringify(list);
      if (was && JSON.stringify(was.list || null) === sig && wasAt && LeaveCheck.churchDay(wasAt) === today) return;
      if (openSent === sig + today) return;   // already sent from this phone today (the database's answer may not be back yet)
      var who = session.email; openSent = sig + today; lastWrite = Date.now(); stats.writes++;
      doc('leaveCheck/open').set({ list: list, updatedAt: new Date().toISOString(), _at: serverTime() }).catch(function (e) { openSent = ''; if (e && e.code === 'permission-denied') openNo = who; console.warn('Not sent: leaveCheck', e && e.code); });
    }
    /** Administrators: the ministers' names in Settings (settings.ministers), so everyone may write to them. */
    function syncMinisters() {
      if (!db.settings || ((raw.settings || {}).church || {}).brochures) return;   // older brochure wording is moved first
      var now = pastorsNow(), was = (db.settings || {}).ministers || [];
      if (JSON.stringify(now) === JSON.stringify(was)) return;
      db.settings.ministers = now; patch('settings/church', { ministers: now });
    }

    /** Administrators: Petty cash's second approvers (settings.pettyApprovers), so a Keeper who isn't on the staff can ask them. Only
     *  once Petty cash is switched on. */
    function syncPettyApprovers() {
      if (!db.settings || ((raw.settings || {}).church || {}).brochures || ((db.settings || {}).modules || {}).petty !== true) return;
      var now = pettyApproversNow(), was = (db.settings || {}).pettyApprovers || {};
      if (JSON.stringify(now) === JSON.stringify({ admins: was.admins || [], council: was.council || [] })) return;
      db.settings.pettyApprovers = now; patch('settings/church', { pettyApprovers: now });
    }
    /** Administrators: who hears about roster replies (settings.rosterTeam), so volunteers may tell them – and who is the church office
     *  (settings.rosterOffice) and who shares a sign-in with them (settings.rosterOfficeShares), so a volunteer's phone knows who would read a
     *  private request (seesApartAsk). While notifications are on also who reads a message to the church office (settings.officeReaders),
     *  and that list is taken away once they are off. One write, only when one of them changed; an empty list is kept too, as "nobody" is an answer. */
    function syncRosterTeam() {
      if (!db.settings || ((raw.settings || {}).church || {}).brochures) return;
      var st = db.settings, want = { rosterTeam: rosterTeamNow(st), rosterOffice: rosterOfficeNow(st), rosterOfficeShares: rosterSharesNow(st) }, set = {};
      Object.keys(want).forEach(function (k) { if (JSON.stringify(want[k]) !== JSON.stringify(st[k] || (k === 'rosterTeam' ? [] : null))) set[k] = want[k]; });
      var readers = typeof Push === 'undefined' ? null : Push.settings(st).on ? officeReadersNow() : undefined;   // null: js/push.js not loaded, so leave it as it is
      if (readers && canon(readers) !== canon(st.officeReaders)) set.officeReaders = readers;
      if (readers === undefined && st.officeReaders !== undefined) { delete st.officeReaders; lastWrite = Date.now(); doc('settings/church').update({ officeReaders: fvDel() }).catch(function (e) { console.warn('settings', e && e.code); }); }
      if (!Object.keys(set).length) return;
      Object.assign(st, set); patch('settings/church', set);
    }

    /* ---------- putting the pieces back together ---------- */
    function arr(key) { var m = raw[key] || {}; return Object.keys(m).map(function (id) { var o = copy(m[id]); o.id = id; return o; }); }
    function merged() { var out = {}; Array.prototype.slice.call(arguments).forEach(function (k) { var m = raw[k] || {}; Object.keys(m).forEach(function (id) { out[id] = m[id]; }); }); return out; }
    /** Updates that arrive from the server (each part of the church's records answers a second time once it has been checked
     *  online) are gathered and put together once, a moment later – not once each, which froze the phone just after it looked ready. */
    var rebuildTimer = null, rebuildWantsRemote = false;
    function rebuildSoon(remote) {
      if (remote) rebuildWantsRemote = true;
      // Only the burst of updates just after opening (or coming back to a tab that rested) is gathered; after that, and right after anything this person saves, it is immediate
      var now = Date.now();
      if (!rebuildTimer && (now - lastWrite < 3000 || (now - stats.loaded > 10000 && !backAt))) { rebuild(); if (rebuildWantsRemote) { rebuildWantsRemote = false; remoteChanged(); } return; }
      if (rebuildTimer) return;
      rebuildTimer = setTimeout(function () {
        rebuildTimer = null;
        if (!ready) { rebuildWantsRemote = false; return; }
        rebuild();
        if (rebuildWantsRemote) { rebuildWantsRemote = false; remoteChanged(); }
      }, 100);
    }
    function rebuild() {
      var t0 = Date.now();
      if (outbox.length) { var real = raw; raw = overlaid(real); try { rebuildAll(); } finally { raw = real; } }
      else rebuildAll();
      var ms = Date.now() - t0; stats.rebuilds++; stats.rebuildMs += ms; if (ms > stats.slowestRebuild) stats.slowestRebuild = ms;
      rosterDraw();
      lookSoon();   // the directory's check, or a screen, was waiting for these records to be put together
    }
    function rebuildAll() {
      rev++;
      var details = merged('details', 'detailsMe'), med = raw.medical || {}, dir = raw.directory || {}, cards = raw.people || {}, shared = raw.contacts || {};
      var people = Object.keys(cards).map(function (id) {
        var p = Object.assign({ keyDates: [] }, copy(details[id] || {}), copy(cards[id]));
        if (med[id]) p.medical = copy(med[id]);
        if (dir[id]) p.inDirectory = true;
        // What they agreed to share (Contact details), for roles that can't read their private details
        ['shareAddress', 'shareSpouse'].forEach(function (k) { var v = (shared[id] || {})[k] || (dir[id] || {})[k]; if (v) p[k] = v; });
        // The day of a birthday or wedding from the directory, for roles that can't read details (only when nothing better is known)
        if (dir[id] && dir[id].birthDay && !p.birthDate && !p.birthDay) p.birthDay = dir[id].birthDay;
        if (dir[id] && dir[id].weddingDay && !(p.keyDates || []).length) p.weddingDay = dir[id].weddingDay;
        p.id = id;
        if (id === session.personId) p.appRole = role() === 'attendee' ? 'member' : role();     // the access list is the source of truth (or the role being viewed as)
        return p;
      });
      Object.keys(dir).forEach(function (id) {                     // members: other people come from the directory
        if (cards[id]) return;
        people.push(Object.assign({ id: id, familyId: '', familyRole: 'adult', category: '', email: '', active: true, inDirectory: true, appRole: 'member', keyDates: [] }, copy(dir[id])));
      });
      var names = raw.names || {};
      Object.keys(names).forEach(function (id) {                   // attendees: only Church Partners' names
        if (cards[id] || dir[id]) return;
        var n = names[id] || {};
        people.push({ id: id, firstName: n.firstName || '', lastName: n.lastName || '', preferredName: n.preferredName || '', familyId: '', familyRole: 'adult', category: 'Church Partner', email: '', active: true, nameOnly: true, appRole: 'member', keyDates: [] });
      });
      db.people = people;
      db.settings = raw.settings && raw.settings.church ? copy(raw.settings.church) : null;
      var bro = role() === 'admin' ? raw.brochure : raw['brochure:rector'];   // the Rector's copy is asked for in extras()
      db.brochures = bro && bro.church ? copy(bro.church) : {};
      if (db.settings) delete db.settings.brochures;
      ['families', 'teams', 'positions', 'services', 'skills', 'blockouts', 'dsr', 'breaches', 'elvantoSync', 'robotStatus', 'elvantoFound', 'guardians', 'noCollect', 'serveOffers', 'detailChanges', 'emailPrompts', 'msgGroups', 'partnerApps', 'libraryStats', 'applicationDocuments', 'libraryChecks'].forEach(function (c) { db[c] = arr(c); });
      // The Library: from its pages and what is on loan, while the pages are in use; otherwise the books themselves (catSt)
      var lcAll = merged('leaveCheck', 'leaveCheck:all');   // the Leave Manager check: Administrators and the Rector
      db.leaveCheck = Object.keys(lcAll).map(function (id) { var o = copy(lcAll[id]); o.id = id; return o; });
      db.books = catOn() ? Library.booksFromPages(raw.libraryCatalogue || {}, (outRec() || {}).o) : arr('books');
      db.libraryStats.forEach(function (x) { if (x.at !== undefined) x.at = stampText(x.at); });   // the screens see plain times
      var ignoredDuplicates = merged.apply(null, Object.keys(raw).filter(function (k) { return k.indexOf('libraryDuplicateIgnores') === 0; }));
      db.libraryDuplicateIgnores = Object.keys(ignoredDuplicates).map(function (id) { var o = copy(ignoredDuplicates[id]); o.id = id; return o; });
      ['rosterPeriods', 'teamPools', 'declineNotes', 'serveOffers', 'groups'].forEach(function (c) {   // each may be asked for in parts (plan(), extras())
        var m = merged.apply(null, Object.keys(raw).filter(function (k) { return k === c || k.indexOf(c + ':') === 0; }));
        db[c] = Object.keys(m).map(function (id) { var o = copy(m[id]); o.id = id; return o; });
      });
      db.serveStops = db.serveOffers.filter(isStop); db.serveOffers = db.serveOffers.filter(function (o) { return !isStop(o); });   // the record of a stop is no request
      db.apart = rosterer() ? arr('apart') : [];
      // A Keep apart group still in groups from before (moveApart): never kept for anyone but the church office, and not a stale copy of one already moved
      db.apart.forEach(function (x) { if (!x.otherId) apartSeen[x.id] = 1; });   // a group only: a private request sent to the id of a group not moved yet must not hide the group (it is written over by the move)
      db.groups = db.groups.filter(function (g) { return g.kind !== 'apart' || (rosterer() && !apartSeen[g.id]); });
      if (!rosterer()) db.teamPools.forEach(function (x) { if (x.groups) x.groups = x.groups.filter(function (g) { return g.kind !== 'apart'; }); });   // …nor from a department's list the office's app hasn't written again yet
      db.rosterConfig = copy((raw.rosterConfig || {}).main) || {};
      db.careLeads = copy((raw.careLeads || {}).careLeads) || null;   // every Care Group leader: a pastor's phone only (plan())
      db.lifeList = copy((raw.lifeList || {}).lifeList) || null;   // Find a Midweek Group, once the page has asked for it (need('lifeList'))
      var rps = merged('remindPrefs', 'remindPrefsMe');   // how people want to be reminded: everyone's (the office) or their own
      db.remindPrefs = Object.keys(rps).map(function (id) { var o = copy(rps[id]); o.id = id; return o; });
      var asg = rosterNow();   // staff: all of them; members: their own, and everyone's when they may see names (from the roster pages)
      db.assignments = Object.keys(asg).map(function (id) { var o = copy(asg[id]); o.id = id; return o; });
      var picks = merged('pickNames', 'pickNames:lead');   // every adult's name (Administrators, Pastors, Midweek Group leaders)
      db.pickNames = Object.keys(picks).map(function (id) { var o = copy(picks[id]); o.id = id; return o; });
      var custom = merged.apply(null, Object.keys(raw).filter(function (k) { return k.indexOf('customGroups') === 0; }));
      db.customGroups = Object.keys(custom).map(function (id) { var o = copy(custom[id]); o.id = id; return o; });
      [['leaderBodies', /^leaderBodies/], ['archive', /^archive:/], ['loans', /^loans/]].forEach(function (x) {   // each asked for in parts (plan(), extras())
        var all = merged.apply(null, Object.keys(raw).filter(function (k) { return x[1].test(k); }));
        db[x[0]] = Object.keys(all).map(function (id) { var o = copy(all[id]); o.id = id; return o; });
      });
      [['board', /^board:/], ['market', /^market:/], ['studies', /^studies:/], ['events', /^events:/], ['eventSignups', /^eventSignups:/], ['pettyTins', /^pettyTins:/], ['pettyEntries', /^pettyEntries:/], ['pettyMonths', /^pettyMonths:/], ['pettyNames', /^pettyNames:/], ['lifeAsks', /^lifeAsks:/],
        ['care', /^care:/], ['careIll', /^careIll:/], ['careNeeds', /^careNeeds:/], ['careRefs', /^careRefs:/], ['careFlags', /^careFlags:/], ['careTeam', /^careTeam:/], ['careRounds', /^careRounds:/],
        ['careReturns', /^careReturns:/], ['visitPlaces', /^visitPlaces:/]].forEach(function (x) {   // Pastoral care too (extras())   // Community board, Marketplace, Midweek Group links, Events, Petty cash (extras())
        var all = merged.apply(null, Object.keys(raw).filter(function (k) { return x[1].test(k); }));
        db[x[0]] = Object.keys(all).map(function (id) { var o = copy(all[id]); o.id = id; return o; });
      });
      // An Archive record saved on this device shows straight away, even before (or without) a list that brings it back
      // from the database – e.g. a document only the Senior Pastor may see. A record deleted here stays gone.
      Object.keys(local).forEach(function (k) {
        var bits = k.split('/'); if (bits.length !== 2 || bits[0] !== 'archive') return;
        var there = db.archive.some(function (r) { return r.id === bits[1]; });
        if (local[k] === null) { if (there) db.archive = db.archive.filter(function (r) { return r.id !== bits[1]; }); }
        else if (local[k] && !there) { var o = copy(local[k]); o.id = bits[1]; db.archive.push(o); }
      });
      var cgs = merged('careGroupsAll', 'careGroups');   // my own groups, and every group when Settings allows (careAll)
      db.careGroups = Object.keys(cgs).map(function (id) { var o = copy(cgs[id]); o.id = id; return o; });
      var ledSwaps = Object.keys(raw).filter(function (k) { return k.indexOf('serveSwaps:') === 0; });   // a leader's teams (plan(): extras)
      var ledAsks = Object.keys(raw).filter(function (k) { return k.indexOf('awayAsks:') === 0; });     // the same (days away)
      [['serveSwaps', 'serveSwapsFrom', 'serveSwapsTo', 'serveSwapsTeam'].concat(ledSwaps), ['awayAsks', 'awayAsksMe'].concat(ledAsks), ['crews', 'crews', 'crewsMe']].forEach(function (x) {
        var all = merged.apply(null, x);
        db[x[0]] = Object.keys(all).map(function (id) { var o = copy(all[id]); o.id = id; return o; });
      });
      var msgs = merged('messages', 'messagesTo', 'messagesFrom');
      db.messages = Object.keys(msgs).map(function (id) { var o = copy(msgs[id]); o.id = id; return o; });
      var sends = merged.apply(null, Object.keys(raw).filter(function (k) { return k === 'mailOut' || k.indexOf('mailOut:') === 0; }));   // email to a group, once its page has asked
      db.mailDay = copy(sends.day) || null;   // how many went each day: a count, never a send
      db.mailOut = Object.keys(sends).filter(function (id) { return id !== 'day'; }).map(function (id) { var o = copy(sends[id]); o.id = id; return o; });
      db.words = arr('words');
      var ideas = merged.apply(null, Object.keys(raw).filter(function (k) { return k.indexOf('wordIdeas') === 0; }));
      db.wordIdeas = Object.keys(ideas).map(function (id) { var o = copy(ideas[id]); o.id = id; return o; });
      db.careShare = [];
      Object.keys(raw).forEach(function (k) { if (k.indexOf('share:') === 0) { var g = k.slice(6); Object.keys(raw[k]).forEach(function (pid) { var o = copy(raw[k][pid]); o.id = g + ':' + pid; o.personId = pid; o.groupId = g; db.careShare.push(o); }); } });
      var cons = merged('consents', 'consentsMe', 'consentsMed', 'consentsPhotos');
      db.consents = Object.keys(cons).map(function (id) { var o = copy(cons[id]); o.id = id; return o; });
      db.notes = [];
      Object.keys(raw.notes || {}).forEach(function (pid) { (raw.notes[pid].entries || []).forEach(function (n) { db.notes.push(Object.assign({}, n, { personId: pid })); }); });
      db.officeNotes = [];
      Object.keys(raw.officeNotes || {}).forEach(function (pid) { (raw.officeNotes[pid].entries || []).forEach(function (n) { db.officeNotes.push(Object.assign({}, n, { personId: pid })); }); });
      if (raw.audit) db.audit = arr('audit').sort(function (a, b) { return a.at < b.at ? 1 : -1; });
      pagesLook();   // the church office: has something changed that the roster pages should say?
      rebuildLeave();
    }
    function rebuildLeave() {
      var cfgDoc = raw.leaveConfig && raw.leaveConfig.config ? copy(raw.leaveConfig.config) : { settings: {}, rules: [], terms: [], types: [], levels: [], holidays: [] };
      delete cfgDoc.autoApprove;
      var asList = function (m) { return Object.keys(m).map(function (id) { var o = copy(m[id]); o.id = id; return o; }); };
      var requests = asList(merged('leaveRequests', 'leaveRequests:all')), adjustments = asList(merged('leaveAdjustments', 'leaveAdjustments:all'));
      savedLeave = { requests: {}, adjustments: {}, config: JSON.stringify(cfgDoc) };
      requests.forEach(function (r) { savedLeave.requests[r.id] = JSON.stringify(r); });
      adjustments.forEach(function (a) { savedLeave.adjustments[a.id] = JSON.stringify(a); });
      if (role() !== 'admin') {                // others' approved leave, as dates only (no type or reason)
        var own = {}; requests.forEach(function (r) { own[r.id] = 1; });
        var awayAll = merged('away', 'away:all');
        Object.keys(awayAll).map(function (id) { var o = copy(awayAll[id]); o.id = id; return o; }).forEach(function (a) {
          if (!own[a.id] && a.personId !== session.personId) requests.push({ id: a.id, staffId: a.personId, type: '', start: a.from, end: a.to, half: 'None', status: 'Approved', reason: '', synthetic: true });
        });
      }
      db.leave = Object.assign(cfgDoc, { requests: requests, adjustments: adjustments });
      snapLeave();
      leaveOpenSoon();   // the Leave Manager check's list of open bookings (Administrators and the Rector; syncLeaveOpen decides)
    }

    /* ---------- writing: only the pieces that changed, only where this role may write ---------- */
    function split(p) {
      var card = {}, det = {}, med = null;
      Object.keys(p || {}).forEach(function (k) {
        if (k === 'id' || k === 'inDirectory' || p[k] === undefined) return;
        if (k === 'medical') med = p.medical;
        else if (CARD.indexOf(k) >= 0) card[k] = p[k];
        else det[k] = p[k];
      });
      det.familyRole = (p && p.familyRole) || 'adult';
      return { card: copy(card), det: copy(det), med: copy(med) };
    }
    function putPerson(p) {
      employedMark(p);   // an Administrator's or a Pastor's app sets or removes the employed mark from staff; everyone else carries it as it is
      // Compare with what the database holds (screens often change the record in place before saving it).
      var a = split(p), was = { card: known('people/' + p.id), det: known('details/' + p.id), med: known('medical/' + p.id) }, mine = p.id === session.personId;
      if (session.role === 'admin' && mine && p.appRole !== 'admin') { p.appRole = 'admin'; a.card.appRole = 'admin'; err({}, 'remove your own Administrator access – ask another Administrator'); }
      if (!same(a.card, was.card) && (is('admin', 'pastor') || mine || (is('kids') && p.familyRole === 'child'))) write('people/' + p.id, a.card);   // Children's ministry: a child's photo
      if (!same(a.det, was.det) && is('admin', 'pastor')) write('details/' + p.id, a.det);
      if (!same(a.med, was.med) && is('kids')) { if (a.med) write('medical/' + p.id, a.med); else del('medical/' + p.id); }
      syncDirectory(p.id);
      if (offlineNow()) return;   // their own details, waiting: nothing that follows below moved (waits), and none of it may wait
      if (is('admin') || may('access')) syncRole(p, was.card);
      if (is('admin') && !previewRole && ((was.card || {}).appRole === 'pastor') !== (p.appRole === 'pastor' && p.active !== false)) syncMinisters();
      if (is('admin') && !previewRole) { syncRosterTeam(); syncPettyApprovers(); }
    }
    /** Keep the members' directory in step with consent: name and phone only, adults who agreed. */
    /** Contact details (consent "Church directory", shown as Contact details): what other people may see of someone who agreed.
     *  directory/{id} – everyone signed in: name and photo, plus what Settings lets Church Partners see (mobile, email,
     *  address, spouse). contacts/{id} – staff and leaders only: address and spouse, when Settings lets Roster coordinators
     *  or Children's ministry see them (they already read names, email and mobile from people/{id}). */
    var dirCtx = null;   // set while resyncDirectory() runs: the latest directory consents and the couples, worked out once
    // no: they have just said no themselves, perhaps on a phone that doesn't hold these lists (an attendee isn't given the directory; nobody with
    // Basic access holds contacts; the lists come a moment after the rest), so that known() can't say there is anything to take out: outUnseen
    function syncDirectory(pid, no) {
      if (!(is('admin', 'pastor') || pid === session.personId)) return;
      if (byItself) return dirSoon(pid);
      if (offlineNow() && myIds().indexOf(pid) < 0) return;   // someone else's entry never waits: it is looked at again at an opening online
      var p = get('people', pid), latest = dirCtx ? dirCtx.consent[pid] : find('consents', function (c) { return c.personId === pid && c.purpose === DIRECTORY && !c.withdrawnAt; })
        .sort(function (a, b) { return a.date < b.date ? 1 : -1; })[0];
      var ok = p && p.familyRole !== 'child' && p.active !== false && latest && latest.given, see = (db.settings && db.settings.seeOthers) || {};
      var allows = function (tier, f) { return (see[tier] || []).indexOf(f) >= 0; };
      var addr = ok ? addressOf(p) : '', spouse = ok ? spouseOf(p, known('directory/' + pid), known('contacts/' + pid)) : '';
      var want = ok ? { firstName: p.firstName || '', lastName: p.lastName || '', preferredName: p.preferredName || '' } : null;
      if (want) {
        if (p.photo) want.photo = p.photo;
        if (allows('member', 'mobile') && p.mobile) want.mobile = p.mobile;
        if (allows('member', 'email') && p.email) want.email = p.email;
        if (allows('member', 'address') && addr) want.shareAddress = addr;
        if (allows('member', 'spouse') && spouse) want.shareSpouse = spouse;
        // Settings → Who can see what → Care groups: Church Partners see which group everyone in the directory is in
        // … or which group each person is in, on their page in People (settings.careOnPeople)
        if (careForMembers(db.settings)) { var cg = careOf(pid); if (cg.length) want.care = cg; }
        // Birthday and wedding day (day and month only, never the year), so others can see 🎂 / 💍 on the day –
        // part of the Church directory consent; not for people who turned celebrations off (js/celebrate.js)
        if (typeof Celebrate !== 'undefined') Object.assign(want, Celebrate.forDirectory(p, p.lateSpouseId ? { id: p.lateSpouseId } : null));
      }
      if (!same(want, known('directory/' + pid))) { if (want) write('directory/' + pid, want); else del('directory/' + pid); }
      // Names only, for attendees: Church Partners (and staff) in the directory
      var nm = ok && (p.category === 'Church Partner' || p.category === 'Staff') ? { firstName: p.firstName || '', lastName: p.lastName || '', preferredName: p.preferredName || '' } : null;
      if (!same(nm, known('names/' + pid))) { if (nm) write('names/' + pid, nm); else del('names/' + pid); }
      // Every adult's name, for Midweek Group leaders adding people (Administrators and Pastors keep it)
      if (is('admin', 'pastor') && !previewRole) {
        var pk = pickable(p) ? { firstName: p.firstName || '', lastName: p.lastName || '', preferredName: p.preferredName || '' } : null;
        if (!same(pk, known('pickNames/' + pid))) { if (pk) write('pickNames/' + pid, pk); else del('pickNames/' + pid); }
      }
      var lead = {};
      if (ok && addr && (allows('rosters', 'address') || allows('kids', 'address'))) lead.shareAddress = addr;
      if (ok && spouse && (allows('rosters', 'spouse') || allows('kids', 'spouse'))) lead.shareSpouse = spouse;
      if (!Object.keys(lead).length) lead = null;
      if (!same(lead, known('contacts/' + pid))) { if (lead) write('contacts/' + pid, lead); else del('contacts/' + pid); }
      if (no && pid === session.personId && p && !ok) {
        var home = addressOf(p), may1 = function (f) { return allows('rosters', f) || allows('kids', f); };
        outUnseen('directory/' + pid);
        if (p.category === 'Church Partner' || p.category === 'Staff') outUnseen('names/' + pid);
        if ((home && may1('address')) || may1('spouse')) outUnseen('contacts/' + pid);
      }
    }
    /* ---------- the directory at an opening: only what the database itself has just said (step directory-check-waits, 24 Dec 2026) ----------
     * A list opened from this device's copy is put right in two steps: first what was deleted, a moment later what changed. In between, this
     * device knows that someone's entry is gone and still holds their "yes" (or the other way round), and on a slow connection that lasts. So
     * nothing that runs by itself at an opening saves or deletes an entry in directory, names, pickNames or contacts before every list
     * syncDirectory works from (DIRS) stands as the database has it (dirSure); then it runs, once. No answer within a minute, the connection
     * gone or the day's allowance used up: not in this opening. What a person does themselves never waits.
     * answered: which of those lists' latest answer is the database's own, also when it says that nothing changed (follow).
     * dirDue: what waits, { all, ids: only these people's, go: it may start, until }. dirOver: it has run, or it won't in this opening. */
    var DIRS = { settings: 1, people: 1, details: 1, detailsMe: 1, families: 1, consents: 1, consentsMe: 1, careGroups: 1, careGroupsAll: 1, directory: 1, names: 1, pickNames: 1, contacts: 1 };
    var DIR_OFFICE = ['settings', 'people', 'details', 'families', 'consents', 'careGroups', 'directory', 'names', 'pickNames', 'contacts'], DIR_OWN = ['settings', 'people', 'detailsMe', 'consentsMe', 'careGroups'];
    var answered = {}, dirDue = null, dirOver = false, byItself = false, DIR_WAIT = 60000;
    /** Do all of them stand as the database has them, with nothing of this device's own still to be sent? A list opened with only what changed
     *  also needs every deletion since it was last open, from the database itself (knows) – and those since this opening asked for them: its
     *  place's own listener must have answered (liveGone ok; the Architect's read, 24 Dec 2026). The places answer one after another: with
     *  everyone's notes in and the staff's not yet, somebody deleted for good on another device in those seconds had no entry here and still a
     *  record and a "yes", and was put back in the directory – for good, as the check only goes through the people there are. A person's own
     *  phone: also those of the other lists it is given. stands: one of them. */
    function stands(k) { var g = liveGone[GONE_TIER[listName(k)]]; return answered[k] === true && (mode[k] !== 'delta' || (!!knows[k] && !!g && g.ok)); }
    function dirSure() {
      var office = is('admin', 'pastor');
      return !stale() && (office ? DIR_OFFICE : DIR_OWN).every(stands) && (office || ['directory', 'names', 'contacts', 'careGroupsAll'].every(function (k) { return !(inPlan[k] || extraSubs[k] || raw[k] || (k === 'careGroupsAll' && careAllSub)) || stands(k); }))
        && !outbox.some(function (x) { return DIRS[Offline.collectionOf(x.path)]; });
    }
    /** The same for a correction saved with a tap (contactNoteSave), by the office only: those lists as the database has them, and put together for the
     *  screens. When the signal comes back Firestore says of each list that it is this device's copy until the database has answered again. */
    function dirStands() { return !rebuildTimer && DIR_OFFICE.every(stands); }
    /** Look at the directory in this opening, once it can be sure: one person's entry, or everyone's (the office). */
    function dirSoon(pid) {
      if (dirOver || !session || previewRole || offlineNow() || quotaLoad) return;
      if (!dirDue) {
        var due = dirDue = { all: false, ids: {}, go: false, until: Date.now() + DIR_WAIT };
        setTimeout(function () { if (dirDue === due) { due.go = true; dirLook(); } }, is('admin', 'pastor') ? 1800 : 0);   // everyone's takes a moment: not while the first screen is drawn, and after syncLifeLeaders has looked (1700), so that it is one run
      }
      if (pid) dirDue.ids[pid] = 1; else dirDue.all = true;
    }
    function dirLook() {
      if (!dirDue || !dirDue.go) return;
      var due = dirDue, no = !session || previewRole || offlineNow() || quotaLoad || Date.now() > due.until;
      if (!no && (!ready || rebuildTimer || !dirSure())) return;   // asked again at the next answer, or when the records have been put together
      dirDue = null; dirOver = true;
      if (no) return;
      if (!is('admin', 'pastor')) return ownDirectory();
      if (due.all) resyncDirectory(); else Object.keys(due.ids).forEach(function (id) { syncDirectory(id); });
    }
    if (typeof window !== 'undefined') window.addEventListener('offline', function () { dirDue = null; dirOver = true; sureOver = true; sureEnd(); });
    /** An answer has come, or the records have been put together: may what waits for the database go on now? */
    function lookSoon() { if (dirDue || sureAsks.length) setTimeout(function () { dirLook(); sureLook(); }, 0); }
    /* ---------- the same waiting for what the screens do by themselves at an opening (step bin-cards-wait, 25 Dec 2026) ----------
     * Emptying the Bin (js/people/bin.js) and a person's own cards in their groups (js/mod-care.js, js/mod-life.js) also worked from this
     * device's copy: somebody restored on another device was deleted for good, and details somebody had just said no to went back on their card.
     * isSure(lists): does each stand as the database itself has it in this opening (stands), with nothing of this device's still to be sent, and
     * is it what the screens see (rebuildTimer)? whenSure(lists, ms): wait for that – a promise of true, or of false: after a minute (ms), when
     * the connection goes, on a day the allowance is used up, in "View as", after signing out. Then it is left for the next opening, never
     * done from the copy. sureOver: the connection went in this opening, so nothing is sure any more, also when it is back: Firestore may take
     * a moment to notice, and until then the last answers still look like the database's own. lists: names as the screens know them; the person's own part of a list counts for it (sureKeys). Nothing more is read. */
    var sureAsks = [], sureOver = false, BIN = { assignments: 1, leaveRequests: 1, leaveAdjustments: 1 };   // BIN: what the Bin asks about besides DIRS (an Administrator's app only)
    function tracked(k) { return !!DIRS[k] || k.indexOf('share:') === 0 || (!!BIN[k] && is('admin')); }
    function sureKeys(c) {
      if ((c === 'details' || c === 'consents') && !is('admin', 'pastor')) return [c + 'Me'];
      if (c === 'careGroups' && careAllSub) return ['careGroups', 'careGroupsAll'];
      if (c !== 'careShare') return [c];
      return Object.keys(raw.careGroups || {}).reduce(function (a, g) { return a.concat(!shareKeys[g] || shareKeys[g] === '*' ? ['share:' + g] : shareKeys[g].split(',').map(function (pid) { return 'share:' + g + '/' + pid; })); }, []);
    }
    function sureNever() { return !session || resting || previewRole || sureOver || offlineNow() || quotaLoad; }
    function isSure(lists) {
      return !sureNever() && ready && !stale() && !rebuildTimer && lists.every(function (c) { return sureKeys(c).every(stands); })
        && !outbox.some(function (x) { return lists.indexOf(Offline.collectionOf(x.path)) >= 0; });
    }
    function whenSure(lists, ms) {
      return new Promise(function (done) {
        var ask = { lists: lists, done: done, until: Date.now() + (ms || DIR_WAIT) };
        ask.timer = setTimeout(function () { sureDone(ask, false); }, ms || DIR_WAIT);
        sureAsks.push(ask); sureLook();
      });
    }
    function sureDone(ask, yes) { sureAsks = sureAsks.filter(function (a) { return a !== ask; }); clearTimeout(ask.timer); ask.done(yes); }
    function sureLook() { sureAsks.slice().forEach(function (a) { if (sureNever() || Date.now() > a.until) sureDone(a, false); else if (isSure(a.lists)) sureDone(a, true); }); }
    function sureEnd() { sureAsks.slice().forEach(function (a) { sureDone(a, false); }); }
    /** Something the app does by itself after such a wait (emptying the Bin). The directory entries that follow from it are saved with it when
     *  every list of the directory's stands too; otherwise they wait for that (dirSoon), also when the check of this opening has already run. */
    function byApp(fn) { byItself = !dirSure(); if (byItself) dirOver = false; try { return fn(); } finally { byItself = false; } }
    /** The private part of someone's record (split: where the Bin's boxes are) as the database itself has it now – one read, never this
     *  device's copy. null: there is none. Fails when the database can't be asked, or a save of this device's own is still on its way. */
    function detailsNow(pid) {
      return doc('details/' + pid).get({ source: 'server' }).then(function (s) { took('details', 1); if (!settled(s)) throw new Error('not the database’s own answer'); return s.exists ? s.data() : null; });
    }
    /* An application that was started and never sent (js/people/apply.js, membership 5). Asked over plain requests, as only those give the
     * database's own times: when the record was last written, and when it answered. A mark or a deletion is refused by the database when the
     * record was written since that answer (stamp). One read for a look; the rules decide as always. */
    function draftAsk(what, body) {
      var me = auth && auth.currentUser; if (!me || !session || previewRole || offlineNow() || quotaLoad) return Promise.reject(new Error('not now'));
      var ctl = new AbortController(), timer = setTimeout(function () { ctl.abort(); }, 15000), over = function (x) { clearTimeout(timer); return x; };
      return me.getIdToken().then(function (t) {
        return fetch('https://firestore.googleapis.com/v1/' + draftName('').replace(/\/partnerApps\/$/, '') + ':' + what, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t }, body: JSON.stringify(body), cache: 'no-store', signal: ctl.signal });
      }).then(function (r) {
        return r.json().then(function (j) {
          var bad = ((Array.isArray(j) ? j[0] : j) || {}).error; if (r.ok && !bad) return j;
          var e = new Error('Database ' + ((bad && bad.code) || r.status)), st = (bad || {}).status;
          e.late = st === 'FAILED_PRECONDITION' || st === 'NOT_FOUND' || st === 'ABORTED'; throw e;   // written or deleted since
        });
      }).then(over, function (e) { over(); throw e; });
    }
    function draftName(id) { return 'projects/' + cfg.projectId + '/databases/(default)/documents/partnerApps/' + id; }
    function draftLate(e) { if (e.late) return null; throw e; }
    var draftEnd = {
      look: function (id) {
        return draftAsk('batchGet', { documents: [draftName(id)], mask: { fieldPaths: ['status', 'remind'] } }).then(function (l) {
          took('partnerApps', 1);
          var a = (l || [])[0] || {}, d = a.found; if (!d) return null;
          var f = d.fields || {}, m = f.remind && f.remind.mapValue && (f.remind.mapValue.fields || {}), n = function (v) { return v ? Number(v.integerValue !== undefined ? v.integerValue : v.doubleValue) : NaN; };
          var x = { data: { status: (f.status || {}).stringValue || '' }, changed: Date.parse(d.updateTime), now: Date.parse(a.readTime), stamp: d.updateTime };
          if (m) x.data.remind = { changed: n(m.changed), until: n(m.until), sent: !!(m.sent && m.sent.booleanValue === true) };
          return x;
        });
      },
      mark: function (id, stamp, remind) {
        lastWrite = Date.now(); stats.writes++;
        return draftAsk('commit', { writes: [{ update: { name: draftName(id), fields: { remind: { mapValue: { fields: { changed: { integerValue: String(remind.changed) }, until: { integerValue: String(remind.until) }, sent: { booleanValue: !!remind.sent } } } } } },
          updateMask: { fieldPaths: ['remind'] }, currentDocument: { updateTime: stamp } }] }).then(function (j) { return j.writeResults[0].updateTime; }, draftLate).then(function (t) { return t || ''; });
      },
      /** With its line for the audit log in the same request: the draft never goes without it, and nothing is logged when it stays. */
      drop: function (id, stamp, action, target) {
        lastWrite = Date.now(); stats.writes += 2;
        var line = Object.assign(auditLine(action, target), { byEmail: session.email }), fields = {}; Object.keys(line).forEach(function (k) { fields[k] = { stringValue: line[k] }; });
        return draftAsk('commit', { writes: [{ 'delete': draftName(id), currentDocument: { updateTime: stamp } },
          { update: { name: draftName('').replace(/partnerApps\/$/, 'audit/' + line.id), fields: fields }, updateTransforms: [{ fieldPath: 'ts', setToServerValue: 'REQUEST_TIME' }], currentDocument: { exists: false } }] })
          .then(function () { return true; }, draftLate).then(function (y) { return !!y; });
      }
    };
    /** At an opening a phone only brings its owner's own entry up to date (their Care Groups): it never makes one. So only when their entry is in
     *  the directory as this phone holds it. Somebody whose phone isn't given the directory (an attendee) is kept up to date by an
     *  Administrator's or a Pastor's app, at its next opening (resyncDirectory). */
    function ownDirectory() { if ((raw.directory || {})[session.personId]) syncDirectory(session.personId); }
    /** Take the person's own entry out of a list this device doesn't hold – with its deletion note, so that it leaves every other device's copy
     *  too, not only the database (delDoc; the rules let everyone delete their own). Quiet: there may have been nothing. */
    function outUnseen(path) {
      if (raw[path.split('/')[0]] || path in local || previewRole || offlineNow()) return;
      local[path] = null; lastWrite = Date.now();
      delDoc(path, true).catch(function (e) { delete local[path]; console.warn('Not taken out: ' + path.split('/')[0], e && e.code); });
    }
    /** Someone a Midweek Group's leader may add: an adult who is still at the church. */
    function pickable(p) {
      return !!p && p.active !== false && p.familyRole !== 'child' && p.category !== 'Deceased' && !p.binnedAt && !p.mergedInto && p.firstName !== 'Deleted';
    }
    /** Administrators and Pastors: who leads a Midweek Group (lifeLeaders/all), so the rules let them read every adult's name. */
    function syncLifeLeaders(opening) {
      if (!is('admin', 'pastor') || previewRole) return;
      var ids = [];
      list('lifeGroups').forEach(function (g) { (g.leaderIds || []).forEach(function (id) { if (ids.indexOf(id) < 0) ids.push(id); }); });
      ids.sort();
      var was = known('lifeLeaders/all');
      if (!same(ids, (was && was.ids) || [])) write('lifeLeaders/all', { ids: ids });
      // The first leader: everyone's name is filled in once (afterwards each change to a person keeps it in step)
      if (ids.length && !Object.keys(raw.pickNames || {}).length && !Object.keys(local).some(function (k) { return k.indexOf('pickNames/') === 0; })) { if (opening) dirSoon(); else resyncDirectory(); }
    }
    /** Do Church Partners (Basic access) see anyone's care groups: all groups on the Care groups page, or a person's groups on
     *  their page in People? Then each directory entry carries the person's groups (names only). */
    function careForMembers(st) { st = st || {}; return (st.seeCare || []).indexOf('member') >= 0 || careOnPeople(st); }
    /** Someone's care groups for the directory: [{ id, name, carer }] (names only – the cards stay with the group). */
    function careOf(pid) {
      return list('careGroups').filter(function (g) { return (g.memberIds || []).indexOf(pid) >= 0; }).map(function (g) {
        var c = { id: g.id, name: g.name || '' }; if ((g.leaderIds || []).indexOf(pid) >= 0) c.carer = true; return c;
      }).sort(function (a, b) { return a.name < b.name ? -1 : a.name > b.name ? 1 : 0; });
    }
    /** "12 Oak Street, Howick, 3290" from the home address fields (empty when there is none or it can't be read). */
    function addressOf(p) { return window.PeopleParts && PeopleParts.addressLines ? PeopleParts.addressLines(p).join(', ') : ''; }
    /** Their spouse or partner's name, from their household (Administrators and Pastors can work it out; anyone else keeps what is there). */
    function spouseOf(p, dirWas, leadWas) {
      if (is('admin', 'pastor') && window.Households) {
        var c = dirCtx ? dirCtx.couple[p.id] : Households.couples(list('people'), list('families')).filter(function (x) { return x.a === p.id || x.b === p.id; })[0];
        var o = c && get('people', c.a === p.id ? c.b : c.a);
        return o ? ((o.preferredName || o.firstName || '') + ' ' + (o.lastName || '')).trim() : '';
      }
      return (dirWas && dirWas.shareSpouse) || (leadWas && leadWas.shareSpouse) || '';
    }
    /** Administrators: bring everyone's shared contact details in line with Settings (after changing what each role sees). */
    /** Administrators and Pastors (Ministers): bring everyone's directory entry in line with Settings. Only entries that
     *  differ are written; one unusual record is skipped (and logged) rather than stopping the rest. */
    function resyncDirectory() {
      if (!is('admin', 'pastor') || previewRole) return 0;
      if (byItself) { dirSoon(); return 0; }
      var n = 0, bad = 0;
      // Worked out once for everyone, not again for each person (with a thousand people that froze the phone for seconds)
      var ctx = { consent: {}, couple: {} };
      list('consents').forEach(function (c) {
        if (c.purpose !== DIRECTORY || c.withdrawnAt) return;
        var was = ctx.consent[c.personId]; if (!was || was.date < c.date) ctx.consent[c.personId] = c;
      });
      if (window.Households) Households.couples(list('people'), list('families')).forEach(function (x) { if (!ctx.couple[x.a]) ctx.couple[x.a] = x; if (!ctx.couple[x.b]) ctx.couple[x.b] = x; });
      dirCtx = ctx;
      try {
        list('people').forEach(function (p) { try { syncDirectory(p.id); n++; } catch (e) { bad++; console.warn('Couldn’t update the directory entry of ' + p.id, e); } });
      } finally { dirCtx = null; }
      if (bad) console.warn(bad + ' directory entries couldn’t be updated');
      return n;
    }
    /** Administrators give sign-in access from the person's record: roles/{email} = { role, personId }. */
    function syncRole(p, prev) {
      // No access, left the church or died: the phones linked by sign-in codes go too (Administrators)
      if (is('admin') && prev && roleOf(prev) && !roleOf(p)) codesDrop(p.id);
      var SMALL = ['rosters', 'kids', 'member'], small = function (x) { return !x || SMALL.indexOf(x) >= 0; };
      if (!is('admin') && (!small(p.appRole === 'none' ? '' : p.appRole) || !small(prev && prev.appRole === 'none' ? '' : prev && prev.appRole))) return;   // a Pastor with "access": the smaller roles only
      var email = mailOf(p), was = prev ? mailOf(prev) : '';
      var r = roleOf(p), wasR = prev ? roleOf(prev) : '';
      var langs = (p.reviewLangs || []).slice().sort().join(), wasLangs = ((prev && prev.reviewLangs) || []).slice().sort().join();
      var named = function (x) { return x ? ((x.firstName || '') + ' ' + (x.lastName || '')).trim() : ''; };
      if (r && prev && email === was && r === wasR && langs === wasLangs && named(p) === named(prev)) {
        // Nothing about their sign-in changed – unless what Pastors can do changed since it was written this session
        var had = r === 'pastor' ? local['roles/' + email] : null;
        if (!had || JSON.stringify(had) === JSON.stringify(clean(accessEntry(email, signers(email))))) return;
      }
      // Each address they have or had: write its sign-in again if they sign in with it (or did); otherwise only make sure
      // it isn't theirs – someone else may have ended their access first (e.g. a Pastor recording a death).
      [was, email].forEach(function (e, i) {
        if (!e || (i && e === was)) return;
        if ((r && e === email) || (wasR && e === was)) shareRole(e, p.id);
        else if (local['roles/' + e] !== null) dropRole(e, p.id);
      });
    }
    function mailOf(p) { return ((p && p.email) || '').trim().toLowerCase(); }
    function roleOf(p) { return p && p.appRole && p.appRole !== 'none' && p.active !== false ? p.appRole : ''; }
    /** Everyone who signs in with this email address (a couple often share one): strongest role first, at most 4. */
    var STRENGTH = ['admin', 'pastor', 'kids', 'rosters', 'member'];
    function signers(email) {
      return find('people', function (x) { return !!email && mailOf(x) === email && !!roleOf(x); }).sort(function (a, b) {
        return (STRENGTH.indexOf(roleOf(a)) - STRENGTH.indexOf(roleOf(b))) || (a.id < b.id ? -1 : 1);
      }).slice(0, MAX_SHARED);
    }
    /** The access-list entry for an email address: the first person's role as before; when several people share it,
     *  every role they have (roles, which the rules check), the others (also) and each person's own role (people). */
    function accessEntry(email, ps) {
      var first = ps[0], name = function (x) { return ((x.firstName || '') + ' ' + (x.lastName || '')).trim(); };
      var acc = { role: roleOf(first), personId: first.id, name: name(first) }, langs = [], can = [];
      var ls = (db.leave && db.leave.settings) || {}, people = {};
      ps.forEach(function (x) {
        var mine = { role: roleOf(x), name: name(x) }, l = (x.reviewLangs || []).slice().sort(), c = roleOf(x) === 'pastor' ? pastorCan(x.id) : [];
        if (l.length) mine.langs = l;   // languages they check (translations)
        if (c.length) mine.can = c;     // what Pastors can do (Settings), checked by the rules
        people[x.id] = mine;
        l.forEach(function (y) { if (langs.indexOf(y) < 0) langs.push(y); }); c.forEach(function (y) { if (can.indexOf(y) < 0) can.push(y); });
        if (ls.StandInID === x.id && ls.StandInFrom && ls.StandInTo) { acc.standInFrom = dayMs(ls.StandInFrom); acc.standInTo = dayMs(ls.StandInTo, true); }
      });
      if (langs.length) acc.langs = langs.sort();
      if (can.length) acc.can = can.sort();
      if (ps.length > 1) {
        acc.roles = []; ps.forEach(function (x) { if (acc.roles.indexOf(roleOf(x)) < 0) acc.roles.push(roleOf(x)); });
        acc.also = ps.slice(1).map(function (x) { return x.id; });
        acc.people = people;
      }
      return acc;
    }
    /** Write (or take away) the sign-in of an email address from everyone who uses it. Only removed if it was this
     *  person's, so saving someone without sign-in never removes their spouse's (or fails with "no permission"). */
    function shareRole(email, pid) {
      var ps = signers(email), path = 'roles/' + email;
      if (!ps.length) return dropRole(email, pid);
      writeRole(email, ps);
    }
    function writeRole(email, ps) {
      var path = 'roles/' + email, acc = accessEntry(email, ps);
      if (!is('admin') && (acc.roles || [acc.role]).some(function (x) { return ['admin', 'pastor'].indexOf(x) >= 0; })) {
        return err({ code: 'permission-denied' }, 'change a sign-in shared with a Pastor or Administrator – ask an Administrator');
      }
      if (local[path] && JSON.stringify(local[path]) === JSON.stringify(clean(acc))) return;
      write(path, acc);
    }
    function dropRole(email, pid) {
      var path = 'roles/' + email, ours = function (d) { return !d.personId || d.personId === pid || (d.also || []).indexOf(pid) >= 0; };
      // Theirs: removed – or, if others share it, written again without them
      var drop = function () { var ps = signers(email); if (ps.length) writeRole(email, ps); else del(path); };
      if (local[path]) { if (ours(local[path])) drop(); return; }   // written this session
      doc(path).get().then(function (s) {
        var d = s.exists ? s.data() || {} : null;
        if (d && ours(d)) drop();
      }, function (e) { console.error('check sign-in before removing it', e); });
    }
    /** What a Pastor can do (Settings): the Senior Pastor's own ticks (seniorCan), or the other Pastors' (pastorCan). */
    function pastorCan(pid) { return Access.pastorTicks(db.settings, pid); }   // js/access.js
    /** After an Administrator changes what Pastors can do, or who the Senior Pastor is: every Pastor's access-list entry gets the new ticks. */
    function syncPastors() {
      if (!is('admin')) return;
      var done = {};
      find('people', function (p) { return roleOf(p) === 'pastor' && p.email; }).forEach(function (p) {
        var email = mailOf(p); if (done[email]) return; done[email] = 1;
        write('roles/' + email, accessEntry(email, signers(email)));
      });
      if (!previewRole && ready) syncRosterTeam();   // the roster tick may have changed: who the church office is
    }
    /** A church that has saved no ticks and has no Pastor yet starts with Access.startTicks, saved like any other tick – so the first Pastor's
     *  access entry gets it when an Administrator makes them one. Asked of the database first (one read for a Pastor, one for the settings),
     *  once: a church with a Pastor, or with ticks saved, is left exactly as it is. Administrators only. */
    function startPastors() {
      if (previewRole || offlineNow() || !is('admin') || !Access.startTicks(db.settings, list('people'))) return Promise.resolve(false);
      return fs.collection('people').where('appRole', '==', 'pastor').limit(1).get({ source: 'server' }).then(function (snap) {
        took('people', 1); if (snap.docs.length) return false;
        var ref = doc('settings/church'), ticks = null;
        return fs.runTransaction(function (tx) {
          ticks = null;
          return tx.get(ref).then(function (s) { ticks = s.exists ? Access.startTicks(s.data(), []) : null; if (ticks) tx.update(ref, { pastorCan: ticks }); });
        }).then(function () { took('settings', 1); if (!ticks) return false; stats.writes++; lastWrite = Date.now(); db.settings.pastorCan = ticks; syncPastors(); changed(); return true; });
      }).catch(function (e) { console.warn('Pastors’ first ticks not saved', e && (e.code || e.message)); return false; });
    }
    function putNotes(pid, c) {   // pastoral notes or church office notes: one document per person holding all their notes
      c = c || 'notes';
      var entries = find(c, function (n) { return n.personId === pid; }).map(function (n) { var e = copy(n); delete e.personId; return e; });
      if (entries.length) write(c + '/' + pid, { entries: entries }); else del(c + '/' + pid);
    }
    function put(c, obj, prev) {
      lastWrite = Date.now();
      stats.writes++;
      if (c === 'people') return putPerson(obj);
      if (c === 'careShare') { var d = copy(obj); delete d.groupId; delete d.personId; return write('careGroups/' + obj.groupId + '/share/' + obj.personId, d); }   // one card per group: id = group:person
      if (c === 'notes' || c === 'officeNotes') return putNotes(obj.personId, c);
      if (c === 'teams') return putTeam(obj.id, obj) || write('teams/' + obj.id, obj);
      if (c === 'books') return booksWrite([{ obj: copy(obj), prev: prev }]).catch(function () {});   // only the boxes that changed (told already)
      write(c + '/' + obj.id, obj);
      if (c === 'careGroups') careDirectory(prev, obj);
      if (c === 'leaderBodies') { syncCouncilPreviewMembers(((prev && prev.memberIds) || []).concat(obj.memberIds || [])); if (is('admin') && !previewRole) syncPettyApprovers(); }
      if (c === 'consents' && obj.purpose === DIRECTORY) syncDirectory(obj.personId, obj.given === false && !obj.withdrawnAt);
    }
    function remove(c, prev, off) {
      if (off) return delWith(c + '/' + prev.id, 'serveOffers/' + off.id, off);
      if (c === 'careShare') return del('careGroups/' + prev.groupId + '/share/' + prev.personId);
      if (c === 'notes' || c === 'officeNotes') return putNotes(prev.personId, c);
      if (c === 'teams') return putTeam(prev.id, null) || del('teams/' + prev.id);
      if (c === 'careGroups') { del(c + '/' + prev.id); careDirectory(prev, null); return; }
      if (c === 'people') { ['people', 'details', 'directory', 'pickNames', 'photos', 'officeNotes', 'idNumbers'].forEach(function (x) { del(x + '/' + prev.id); }); return; }
      if (c === 'archive') fileSave(prev.id, [], (prev.file && prev.file.parts) || 0).catch(function (e) { console.error('delete the file', e); });   // its file goes too
      if (c === 'leaderBodies') syncCouncilPreviewMembers(prev.memberIds || []);
      if (c === 'books') return bookDrop(prev);   // with its cover picture, its page entry and its number on loan
      del(c + '/' + prev.id);
    }
    /** A care group changed: its people's directory entries show their groups (only where this person may write them). */
    function careDirectory(prev, now) {
      var ids = ((prev && prev.memberIds) || []).concat((now && now.memberIds) || []);
      ids.filter(function (x, i) { return ids.indexOf(x) === i; }).forEach(function (pid) { if (get('people', pid)) syncDirectory(pid); });
      if ((prev && prev.type === 'life') || (now && now.type === 'life')) syncLifeLeaders();
    }
    /** I opened a message: add me to its readBy (arrayUnion, so two people opening it at once don't undo each other). */
    function markRead(id) {
      var path = 'messages/' + id; if (local[path]) local[path] = Object.assign({}, local[path], { readBy: (local[path].readBy || []).concat([session.personId]) });
      return doc(path).update(stamped(path, { readBy: fb.firestore.FieldValue.arrayUnion(session.personId) })).catch(function (e) { console.error('markRead', e); });
    }
    /** A recipient's inbox received the message on this device. */
    function markDelivered(id) {
      var path = 'messages/' + id; if (local[path]) local[path] = Object.assign({}, local[path], { deliveredBy: (local[path].deliveredBy || []).concat([session.personId]) });
      return doc(path).update(stamped(path, { deliveredBy: fb.firestore.FieldValue.arrayUnion(session.personId) })).catch(function (e) { console.error('markDelivered', e); });
    }
    function unshare(gid, pid) { return del('careGroups/' + gid + '/share/' + pid); }
    /** Version history (history/{id}; firestore.rules okHist). saved(): a record as the database holds it (a person: their card and
     *  details together, never medical notes) – the "before" of a change, whatever the screen did to its copy. */
    function saved(c, id) {
      var o;
      if (c === 'people') { var card = known('people/' + id), det = known('details/' + id); if (!card && !det) return null; o = Object.assign({}, copy(det || {}), copy(card || {})); }
      else { var k = known(c + '/' + id); if (!k) return null; o = copy(k); }
      o.id = id; return o;
    }
    /** Only records the rules let this person keep versions of (Administrators and Pastors; roster coordinators services, positions and
     *  teams; anyone their own person record). Quiet: a version that can't be kept never stops the change itself or shows an error. */
    function historyMay(c, rid) {
      if (!session || previewRole) return false;
      if (is('admin', 'pastor')) return true;
      if (['services', 'positions', 'teams'].indexOf(c) >= 0) return is('rosters') || may('rosters');
      return c === 'people' && !!rid && rid === session.personId;
    }
    function historySave(e) {
      if (!historyMay(e.c, e.rid)) return Promise.resolve();
      lastWrite = Date.now(); stats.writes++;
      return doc('history/' + e.id).set(copy(e)).catch(function (x) { console.warn('history', x && (x.code || x.message)); });
    }
    function historyFor(c, rid) {
      return fs.collection('history').where('c', '==', c).where('rid', '==', rid).get()
        .then(function (snap) { took('history', size(snap)); return snap.docs.map(function (d) { var o = d.data() || {}; o.id = d.id; return o; }); });
    }
    function historyTidy(cut) {
      return fs.collection('history').where('at', '<', cut).limit(300).get().then(function (snap) {
        snap.docs.forEach(function (d) { doc('history/' + d.id).delete().catch(function () {}); }); return snap.docs.length;
      }, function (x) { console.warn('history tidy', x && (x.code || x.message)); return 0; });
    }
    /** All of these done, ten at a time: → how many; rejects at the end when some were refused (the others are done). */
    function inTens(list, fn) {
      var bad = null, n = 0, next = function (i) {
        if (i >= list.length) return bad ? Promise.reject(bad) : Promise.resolve(n);
        return Promise.all(list.slice(i, i + 10).map(function (x) { stats.writes++; return fn(x).then(function () { n++; }, function (e) { bad = e; }); })).then(function () { return next(i + 10); });
      };
      lastWrite = Date.now(); return next(0);
    }
    /** Store.versionsWithout: asked by who is in a version, never every version. A leadership group's lists ("served before", certificates) can't
     *  be asked for by person: all versions of leadership groups (few; 90 days). */
    function versionsDrop(pid, homes, hit) {
      var h = fs.collection('history'), asks = [h.where('c', '==', 'leaderBodies')], found = {};
      ['before', 'after'].forEach(function (k) { asks.push(h.where(k + '.memberIds', 'array-contains', pid), h.where(k + '.byId', '==', pid), h.where(k + '.fromId', '==', pid)); });
      homes.forEach(function (f) { asks.push(h.where('c', '==', 'families').where('rid', '==', f)); });
      return Promise.all(asks.map(function (q) { return q.get({ source: 'server' }); })).then(function (all) {
        all.forEach(function (snap) { took('history', size(snap)); snap.docs.forEach(function (d) { if (hit(d.data() || {})) found[d.id] = 1; }); });
        return inTens(Object.keys(found), function (id) { return doc('history/' + id).delete(); });
      });
    }
    /** Store.messagesUnname: only those they sent. Each in a write of its own: one that is refused stops no other. */
    function messagesUnname(pid, named, bare) {
      return fs.collection('messages').where('fromId', '==', pid).get({ source: 'server' }).then(function (snap) {
        took('messages', size(snap));
        return inTens(snap.docs.filter(function (d) { return named(d.data() || {}); }), function (d) {
          var path = 'messages/' + d.id, to = bare(d.data());
          return doc(path).update(stamped(path, to)).then(function () { if (local[path]) local[path] = Object.assign({}, local[path], to); });
        });
      });
    }
    /* Who could step in (standIns; the shared part above): fetched one at a time, never listened to and never in plan(). */
    var standInNo = false, standInDone = false;   // refused in this session (older rules); the old ones cleared in this session
    function standInsOld() { return standInNo; }
    /** From the database itself: a copy kept on the device could be from before the place changed hands. */
    function standInGet(id) { return doc('standIns/' + id).get({ source: 'server' }).then(function (s) { took('standIns', 1); return s.exists ? s.data() : null; }); }
    function standInSet(list) {
      var left = list.slice(), step = function () {
        var part = left.splice(0, 400); if (!part.length) return true;
        var b = fs.batch(); part.forEach(function (x) { b.set(doc('standIns/' + x.id), clean(x)); });
        lastWrite = Date.now(); stats.writes += part.length;
        return b.commit().then(step);
      };
      return Promise.resolve().then(step).catch(function (e) {
        console.warn('standIns', e && (e.code || e.message));
        if (e && e.code === 'permission-denied') { standInNo = true; return 'refused'; }
        if (overQuota(e)) quotaTell();
        return false;
      });
    }
    function standInTidy(before) {
      if (standInDone || standInNo || quotaLoad || offlineNow()) return;
      standInDone = true;
      fs.collection('standIns').where('date', '<', before).limit(200).get({ source: 'server' }).then(function (snap) {
        took('standIns', size(snap)); if (!snap.docs.length) return;
        var b = fs.batch(); snap.docs.forEach(function (d) { b.delete(doc('standIns/' + d.id)); });
        lastWrite = Date.now(); stats.writes += snap.docs.length;
        return b.commit();
      }).catch(function (e) { console.warn('standIns', e && (e.code || e.message)); });   // older rules, or no answer: another time
    }
    /** Store.standInsWithout. Refused: the church's older rules don't know these lists, so nobody can be on one (only an Administrator deletes a person). */
    function standInsWithout(pid, bare) {
      return fs.collection('standIns').where('ids', 'array-contains', pid).get({ source: 'server' }).then(function (snap) { took('standIns', size(snap)); return snap.docs; },
        function (e) { if (e && e.code === 'permission-denied') return []; throw e; }).then(function (l) {
        return inTens(l, function (d) { return doc('standIns/' + d.id).update(Object.assign(bare(d.data() || {}), { updatedAt: now() })); });
      });
    }
    function purge(pid) {
      ['medical', 'notes', 'directory', 'photos', 'officeNotes', 'idNumbers', 'appUse', 'remindPrefs', 'remindTo'].forEach(function (x) { if (is('admin') || ['medical', 'notes'].indexOf(x) >= 0) del(x + '/' + pid); });
      // Their devices and switches (pushTo), without reading them and without a word: where the database still has the rules from before phone
      // notifications it refuses this, and there is nothing to delete – the Administrator must not be told that something could not be deleted
      if (is('admin')) pushDelete(pid);
      // Roster reminders: the notes of which reminders went to them (POPIA "Roster reminders")
      if (is('admin')) fs.collection('turnReminders').where('personId', '==', pid).get().then(function (snap) { snap.docs.forEach(function (d) { doc('turnReminders/' + d.id).delete().catch(function () {}); }); }, function () {});
      if (is('admin')) historyFor('people', pid).then(function (l) { l.forEach(function (e) { doc('history/' + e.id).delete().catch(function () {}); }); }, function () {});   // their earlier versions
      // Pastoral care (POPIA "Pastoral care and visits"): a deletion request removes their entry, its timetable and their visitor's
      // dates (by id, without reading); a pastor's app also finds and removes their visits, notes and needs – except what is held.
      // A concern about a minister is removed only by the concern contacts (firestore.rules).
      // Never what a pastor keeps for safeguarding: the rules refuse the held entry, its visits and a held note. The rules refuse an entry
      // that isn't there too, so an Administrator (who can't see the list) is told in words that say nothing about this person.
      if (may('privacy')) {
        ['careDue', 'careTeam'].forEach(function (x) { doc(x + '/' + pid).delete().catch(function () {}); });
        var held = (get('care', pid) || {}).hold === true;   // only a phone that can see the entry knows
        // The entry and its small Seriously ill record (careIll) in one write, without reading: the rules refuse to leave the record behind
        var gone = fs.batch(); gone.delete(doc('care/' + pid)); gone.delete(doc('careIll/' + pid)); lastWrite = Date.now(); stats.writes += 2;
        gone.commit().catch(function (e) {
          if (!(e && e.code === 'permission-denied') || ((settings() || {}).modules || {}).visits !== true) return;
          tell(held ? 'Kept for safeguarding: a pastor must release it first.' : 'Anything a pastor has kept for safeguarding in Pastoral care stays until a pastor releases it.');
        });
      }
      if (may('privacy') && is('pastor')) {   // a visit first, then its notes: a held entry's visits are refused, so their notes stay too
        careQuery('visits', [['pid', '==', pid]]).then(function (vs) { vs.forEach(function (v) { doc('visits/' + v.id).delete().then(function () { ['', '_c'].forEach(function (k) { doc('visitNotes/' + v.id + k).delete().catch(function () {}); }); }, function () {}); }); }, function () {});
        careQuery('careNeeds', [['pid', '==', pid]]).then(function (ns) { ns.forEach(function (n) { doc('careNeeds/' + n.id).delete().catch(function () {}); }); }, function () {});
      }
    }
    /** How Church & Trellis is used (appUse/{personId}; js/usage.js, js/usage-record.js; POPIA "Usage").
     *  useAll: everyone's records, for the Usage page – Administrators and Pastors only, fetched when the page asks (never kept
     *  listening, so a busy Sunday doesn't redraw their screens, and nobody else downloads them).
     *  useSave: the person's own record, read and written in one step (two devices of the same person don't lose each other's
     *  counts). build(stored or null) gives the record to write. Quiet: a refusal or no signal is not shown to anyone. */
    function useAll() {
      return fs.collection('appUse').get().then(function (snap) { took('appUse', size(snap)); return snap.docs.map(function (d) { var o = d.data() || {}; o.id = d.id; return o; }); });
    }
    function useSave(pid, build) {
      if (!session || !pid || previewRole) return Promise.resolve(false);
      var ref = doc('appUse/' + pid);
      return fs.runTransaction(function (tx) {
        return tx.get(ref).then(function (snap) { tx.set(ref, build(snap.exists ? snap.data() : null)); });
      }).then(function () { return true; }, function (e) { console.warn('usage', e && (e.code || e.message)); return false; });
    }
    /** ID numbers: Administrators (and the person themself) only, fetched one at a time when someone asks to see one. */
    function idGet(pid) { return doc('idNumbers/' + pid).get().then(function (s) { return s.exists ? (s.data().value || '') : ''; }); }
    /** Every ID number at once, { personId: value } – only for an Administrator's advanced search on ID number (logged there). */
    function idAll() { return fs.collection('idNumbers').get().then(function (s) { var o = {}; s.docs.forEach(function (d) { o[d.id] = (d.data() || {}).value || ''; }); return o; }); }
    function idSet(pid, v) { return v ? write('idNumbers/' + pid, { value: v, updatedAt: now() }) : del('idNumbers/' + pid); }
    /** A person's photo (a small JPEG as a data: address), fetched only when it is shown. '' when there is none or it may not be seen. */
    // A photo is asked for from the database once per version, as a cover is (below): this device remembers which version it holds – ids and
    // versions only, for this sign-in, person and access – and takes an unchanged one from its own copy for 0 reads. Never on a shared or
    // public computer; forgotten with the copy (wipe).
    var PHOTOS_KEY = here('church_hub_photos:'), photoSeen = null;
    function photosWho() { return syncKey().slice(SYNC_KEY.length); }
    function photosKnown() {
      if (!session || sharedComputer()) return {};
      if (photoSeen && photoSeen.who === photosWho()) return photoSeen.v;
      var v = {}; try { v = JSON.parse(localStorage.getItem(PHOTOS_KEY + photosWho()) || '{}') || {}; } catch (x) { v = {}; }
      photoSeen = { who: photosWho(), v: v }; return v;
    }
    function photoNote(pid, version) {
      if (!session || sharedComputer() || noCopy || !version) return;
      var v = photosKnown(), mine = PHOTOS_KEY + session.email + ':' + session.personId + ':'; v[pid] = version;
      try {
        Object.keys(localStorage).forEach(function (k) { if (k.indexOf(mine) === 0 && k !== PHOTOS_KEY + photosWho()) localStorage.removeItem(k); });   // the same person with another access: not reused
        localStorage.setItem(PHOTOS_KEY + photosWho(), JSON.stringify(v));
      } catch (x) { /* full: asked for again next time */ }
    }
    function photoForget() {
      photoSeen = null;
      try { Object.keys(localStorage).forEach(function (k) { if (k.indexOf(PHOTOS_KEY) === 0) localStorage.removeItem(k); }); } catch (x) {}
    }
    /** The version on the record that gives this person the right to the photo (firestore.rules photos): for the staff the person's own record – a
     *  child's only for Administrators, Pastors and Children's ministry – for everyone else their own, and the church directory's. '' otherwise,
     *  and in "View as": then the database is asked, as always, and it decides. So someone who left the directory, but is still on a Care Group's
     *  card here, is never shown from the device's copy. */
    function photoVersion(pid) {
      if (previewRole || !session) return '';
      var card = (raw.people || {})[pid], entry = (raw.directory || {})[pid], from = card && (is('admin', 'pastor', 'rosters', 'kids') || pid === session.personId) ? card : entry;
      if (!from || (card && card.familyRole === 'child' && !is('admin', 'pastor', 'kids'))) return '';
      return from.photo || '';
    }
    function photoGet(pid) {
      var version = photoVersion(pid);
      var fromDb = function () {
        return doc('photos/' + pid).get().then(function (s) {
          var d = s.exists ? (s.data().data || '') : ''; took('photos', 1);
          if (d && !fromCopy(s) && !(s.metadata && s.metadata.hasPendingWrites)) photoNote(pid, version);   // only what the database itself has given
          return d;
        }, function () { return ''; });
      };
      if (!version || photosKnown()[pid] !== version) return fromDb();
      return doc('photos/' + pid).get({ source: 'cache' }).then(function (s) { return (s.exists && s.data().data) || fromDb(); }, fromDb);
    }
    function photoSet(pid, data) { return data ? write('photos/' + pid, { data: data, updatedAt: now() }) : del('photos/' + pid); }
    /** A library item's cover picture (covers/{id}), and the library's policy (libraryPolicy/policy): fetched only when shown. */
    // A cover is fetched from the database once per version (the item's `cover` stamp): this device remembers which version it last
    // fetched and takes an unchanged one from its own copy for 0 reads (section 4.5). Never on a shared or public computer (there is
    // no copy there); forgotten with the copy at sign-out (wipe).
    var COVERS_KEY = here('church_hub_covers:'), coverSeen = null;
    function coversKnown() {
      if (!session || sharedComputer()) return {};
      if (coverSeen && coverSeen.email === session.email) return coverSeen.v;
      var v = {}; try { v = JSON.parse(localStorage.getItem(COVERS_KEY + session.email) || '{}') || {}; } catch (x) { v = {}; }
      coverSeen = { email: session.email, v: v }; return v;
    }
    function coverNote(id, version) {
      if (!session || sharedComputer() || !version) return;
      var v = coversKnown(); v[id] = version;
      try { localStorage.setItem(COVERS_KEY + session.email, JSON.stringify(v)); } catch (x) { /* full: fetched again next time */ }
    }
    function coverGet(id, version) {
      var fromDb = function () { return doc('covers/' + id).get().then(function (s) { took('covers', 1); coverNote(id, version); return s.exists ? (s.data().data || '') : ''; }, function () { return ''; }); };
      if (!version || sharedComputer() || coversKnown()[id] !== version) return fromDb();
      return doc('covers/' + id).get({ source: 'cache' }).then(function (s) { return s.exists ? (s.data().data || '') : fromDb(); }, fromDb);
    }
    /**
     * Petty cash: save an entry, moving the tin's running total with it (js/petty.js tinMove) and adding the slip's photo, all in
     * one transaction – it reads the tin as the database holds it now, so two people spending from one tin at once can't
     * overwrite each other's total (the rules refuse a total that doesn't add up). isNew: the entry isn't in the database yet.
     */
    // expect (a spend sent from the waiting list): the status it had when the person changed it offline ('' for a new one) –
    // if someone has changed it since (voided it, marked its slip lost), nothing is saved and the person is told.
    // A transfer between tins (stage 3) reads and moves both tins in the same transaction (Petty.transferMove).
    function pettySave(id, entry, isNew, slip, allowBelow, expect) {
      lastWrite = Date.now(); stats.writes++;
      var eRef = doc('pettyEntries/' + id), tRef = doc('pettyTins/' + entry.tin), t2Ref = entry.type === 'transfer' ? doc('pettyTins/' + entry.toTin) : null;
      return fs.runTransaction(function (tx) {
        return Promise.all([tx.get(tRef), isNew ? Promise.resolve(null) : tx.get(eRef), t2Ref ? tx.get(t2Ref) : Promise.resolve(null)]).then(function (got) {
          var tin = got[0].exists ? got[0].data() : null; if (!tin) throw pettyFail('This wallet no longer exists.');
          var prev = got[1] && got[1].exists ? got[1].data() : null, next = clean(entry);
          if (expect !== undefined && (prev ? prev.status : '') !== expect) throw pettyFail('Someone else changed this spend while you were offline.');
          if (t2Ref) {
            var to = got[2] && got[2].exists ? got[2].data() : null; if (!to) throw pettyFail('This wallet no longer exists.');
            var mv = Petty.transferMove(tin, to, prev, next, id);
            next.step = mv ? mv.from.steps : (prev ? prev.step || 0 : 0); next.toStep = mv ? mv.to.steps : (prev ? prev.toStep || 0 : 0);
            tx.set(eRef, next);
            if (mv) { tx.update(tRef, Object.assign({ updatedAt: now() }, mv.from)); tx.update(t2Ref, Object.assign({ updatedAt: now() }, mv.to)); }
            return next;
          }
          var move = Petty.tinMove(tin, prev, next, id, allowBelow);
          next.step = move ? move.steps : (prev ? prev.step || 0 : 0);
          if (move && move.cash < 0) next.belowZero = true;
          if (slip) tx.set(doc('pettySlips/' + id), { data: slip, at: now() });
          tx.set(eRef, next);
          if (move) tx.update(tRef, { cash: move.cash, steps: move.steps, lastEntry: id, updatedAt: now() });
          return next;
        });
      });
    }
    /** A tin: a new one starts empty (its float goes in as a top-up); changing one never touches its running total. */
    function pettyTinSave(tin, isNew) {
      lastWrite = Date.now(); stats.writes++;
      var d = clean(tin), ref = doc('pettyTins/' + tin.id);
      if (isNew) { d.cash = 0; d.steps = 0; d.lastEntry = ''; return ref.set(d); }
      var f = {}; ['name', 'kind', 'users', 'float', 'low', 'colour', 'active', 'by', 'updatedAt'].forEach(function (k) { if (d[k] !== undefined) f[k] = d[k]; });
      f.selfApprove = typeof d.selfApprove === 'boolean' ? d.selfApprove : fb.firestore.FieldValue.delete();
      return ref.update(f);
    }
    /** A tin's own-spend switch (stage 3): selfApprove only (true, false, or taken away so the tin follows the church). */
    function pettyTinSwitch(id, value) {
      lastWrite = Date.now(); stats.writes++;
      return doc('pettyTins/' + id).update({ selfApprove: value === null ? fb.firestore.FieldValue.delete() : value, updatedAt: now() });
    }
    function pettySlipGet(id) { var w = pettyWaiting(id); if (w && w.slip) return Promise.resolve(w.slip); return doc('pettySlips/' + id).get().then(function (s) { return s.exists ? (s.data().data || '') : ''; }, function () { return ''; }); }
    function pettyDraftDelete(id, hadSlip) {
      lastWrite = Date.now(); var b = fs.batch();
      if (hadSlip) b.delete(doc('pettySlips/' + id));
      b.delete(doc('pettyEntries/' + id));
      return b.commit();
    }
    /** Close a month (Petty.closeMonth): in one transaction with the tin as the database has it now – its running total is what
     *  the count is compared with – the month's record, the tin's closedTo and, when the count differs, the adjustment. */
    function pettyClose(tinId, make) {
      lastWrite = Date.now(); stats.writes++;
      var tRef = doc('pettyTins/' + tinId);
      return fs.runTransaction(function (tx) {
        return tx.get(tRef).then(function (snap) {
          if (!snap.exists) throw pettyFail('This wallet no longer exists.');
          var tin = Object.assign({ id: tinId }, snap.data()), r = make(tin), adjId = r.adjust ? uid('pa') : '';
          if (adjId) { r.month.adjust = adjId; tx.set(doc('pettyEntries/' + adjId), Object.assign({}, r.adjust, { createdAt: now(), updatedAt: now() })); }
          tx.set(doc('pettyMonths/' + tinId + '_' + r.month.month), Object.assign({}, r.month, { createdAt: now(), updatedAt: now() }));
          tx.update(tRef, { closedTo: r.month.month, updatedAt: now() });
          return { month: r.month, adjust: r.adjust ? Object.assign({ id: adjId }, r.adjust) : null };
        });
      });
    }
    function pettyConfirm(id, confirmedBy) { lastWrite = Date.now(); stats.writes++; return doc('pettyMonths/' + id).update({ confirmedBy: confirmedBy, updatedAt: now() }); }
    function pettyFail(msg) { var e = new Error(msg); e.petty = true; return e; }
    /* A petty cash spend made offline (Offline.mayWait 'pettyEntries'): it waits on this device as a whole – the entry and its
     * slip photo – and is saved with pettySave when back online, so the tin's total is worked out from the database as it is
     * then (one transaction). Waiting items: { path, petty: true, before, mine, slip, at } (mine null: a draft thrown away). */
    function pettyWaiting(id) { var p = 'pettyEntries/' + id; return outbox.filter(function (x) { return x.path === p; })[0] || null; }
    /** What the person's waiting spends do to a tin's cash (Petty.pendingFor), so the tin card shows it at once. */
    function pettyPending(tinId) { return Petty.pendingFor(outbox.filter(function (x) { return x.petty; }), tinId); }
    function pettyQueue(id, entry, slip) {
      outChange();   // what other tabs have waiting counts too
      var path = 'pettyEntries/' + id, was = pettyWaiting(id), mine = clean(entry);
      var before = was ? was.before : knownAny(path), tin = get('pettyTins', mine.tin);
      if (!tin) return Promise.reject(pettyFail('This wallet no longer exists.'));
      try {   // the same sum the database will do, on what this phone knows (the tin's total and what is already waiting)
        Petty.tinMove({ cash: (tin.cash || 0) + pettyPending(mine.tin) - (was ? Petty.effect(was.mine) - Petty.effect(before) : 0) }, before, mine, id, false);
      } catch (x) { return Promise.reject(x); }
      var item = { path: path, petty: true, before: before === undefined ? null : before, mine: mine, slip: slip || (was && was.slip) || '', at: was ? was.at : now(), tries: 0, id: uid('w') };
      outChange(function (l) { return Offline.replace(l, item); }, true);
      local[path] = mine;
      if (ready) rebuildSoon(false);
      return Promise.resolve(mine);
    }
    function pettyQueueDelete(id, hadSlip) {
      outChange();
      var path = 'pettyEntries/' + id, was = pettyWaiting(id), before = was ? was.before : knownAny(path);
      // Made and thrown away offline: nothing to send – unless a tab is sending it just now (as Offline.add)
      if (before || (was && was.tab)) outChange(function (l) { return Offline.replace(l, { path: path, petty: true, before: before || null, mine: null, slip: '', hadSlip: !!hadSlip || !!(before && before.slipAt), at: now(), tries: 0, id: uid('w') }); }, true);
      else outChange(function (l) { return Offline.takeOut(l, path); });
      local[path] = null;
      if (ready) rebuildSoon(false);
      return Promise.resolve();
    }
    function pettySend(x) {
      var id = x.path.split('/')[1];
      var go = x.mine === null ? pettyDraftDelete(id, x.hadSlip) : pettySave(id, x.mine, !x.before, x.slip, false, x.before ? x.before.status : '');   // made offline: new (reading a record that isn't there yet is refused)
      return go.then(function () { return outSent(x); }, function (e) { return refused(x, e, e && e.petty ? e.message : ''); });
    }
    /* ---------- Pastoral care and visits (js/visits.js; firestore.rules "Pastoral care and visits"; docs/PASTORAL-VISITS-PLAN.md) ----------
     * Several records in one write, as the rules check them together: ops [{ how: 'set' | 'update' | 'delete', path, data }]. In data,
     * '__now__' is the server's time and { __inc: n } adds n (update with 'a.b' names a box inside a map). Never a whole record copied
     * back from this device (a time read from the database would come back as plain numbers): always only what changes. */
    function careData(x) {
      if (x === '__now__') return serverTime();
      if (x && typeof x === 'object' && !Array.isArray(x)) {
        if (x.__inc !== undefined) return fb.firestore.FieldValue.increment(x.__inc);
        if (x.__del) return fb.firestore.FieldValue.delete();
        var o = {}; Object.keys(x).forEach(function (k) { if (x[k] !== undefined) o[k] = careData(x[k]); }); return o;
      }
      return Array.isArray(x) ? x.map(careData) : x;
    }
    function careBatch(ops) {
      if (!fs) return Promise.reject(new Error('not signed in'));
      lastWrite = Date.now(); stats.writes += ops.length;
      var told = ops.map(function (o) { return o.how === 'set' && !o.merge ? { path: o.path, q: queueOf(o.path, o.data) } : {}; }).filter(function (x) { return x.q; });   // its messages' queue notes, as setDoc
      var send = function (notes) {
        var b = fs.batch();
        ops.forEach(function (o) {
          var r = doc(o.path);
          if (o.how === 'delete') b.delete(r); else if (o.how === 'update') b.update(r, careData(o.data)); else b.set(r, careData(o.data), o.merge ? { merge: true } : undefined);
        });
        notes.forEach(function (x) { queueIn(b, x.path, x.q); stats.writes++; });
        return b.commit();
      };
      return send(told).catch(function (e) { if (told.length && e && e.code === 'permission-denied') return send([]); throw e; });
    }
    /** One record, or a list asked for exactly as the rules can prove it (rules are not filters). wheres: [[field, op, value]…] */
    // fresh: ask the database itself, never this device's copy (a deciding look: "is there an entry?" must not be answered from an old copy,
    // and fails when there is no connection instead of guessing)
    /** One settings record, from this device's copy when isNew(copy) says it is still the newest (no read is charged), otherwise
     *  from the database (one read). For settings/circle: everyone's phone reads it only when settings/church.circleAt has moved. */
    function cacheFirst(path, isNew) {
      var server = function () { return doc(path).get().then(function (s) { took('settings', 1); return s.exists ? s.data() : null; }); };
      return doc(path).get({ source: 'cache' }).then(function (s) { var d = s.exists ? s.data() : null; return d && isNew(d) ? d : server(); }, server);
    }
    /* ---------- email to a group (Store.mail…): the records of mailOut, mailRoll and the keys in the consent register ----------
     * Straight to the database and only online: never write() or the waiting list, never kept in `local`. */
    var mail = (function () {
      var ref = function (id) { return doc('mailOut/' + id); }, wrote = function () { lastWrite = Date.now(); stats.writes++; };
      var rows = function (q, c) { return q.get({ source: 'server' }).then(function (snap) { took(c || 'mailOut', size(snap)); return snap.docs.map(function (d) { var o = d.data() || {}; o.id = d.id; return o; }); }); };
      var go = function (jobs) { return Promise.all(jobs); };
      return {
        set: function (path, data) { wrote(); return doc(path).set(clean(data)); },
        update: function (path, fields) { wrote(); return doc(path).update(stamped(path, clean(fields))); },
        /** The status, only if it still is one of `from` (one read): { ok, was } – ok: this changed it; was: the status it found, '' when the send is gone. */
        status: function (id, from, to) {
          return fs.runTransaction(function (tx) {
            return tx.get(ref(id)).then(function (s) { return s.exists ? (s.data() || {}).status || '' : ''; }, function (e) { if (e && e.code === 'permission-denied') return ''; throw e; }).then(function (was) {   // refused: a Roster coordinator's own that is gone
              took('mailOut', 1); var ok = from.indexOf(was) >= 0; if (ok) tx.update(ref(id), { status: to }); return { ok: ok, was: was };
            });
          }).then(function (r) { if (r.ok) wrote(); return r; });
        },
        /** Everything under a send: its lists (one read each) and its file's parts, which are not read; all: also parts the send does not name. */
        clear: function (id, parts, all) {
          return rows(fs.collection('mailOut/' + id + '/to')).then(function (ls) {
            var paths = ls.map(function (l) { return 'to/' + l.id; }); for (var i = 0; i < Math.min(parts, MAIL_PARTS); i++) paths.push('file/' + i);
            return go(paths.map(function (p) { wrote(); return doc('mailOut/' + id + '/' + p).delete(); }));
          }).then(function () { return all ? rows(fs.collection('mailOut/' + id + '/file')).then(function (fsLeft) { return go(fsLeft.map(function (f) { wrote(); return doc('mailOut/' + id + '/file/' + f.id).delete(); })); }) : null; });
        },
        files: function (id, parts) { var jobs = []; for (var i = 0; i < Math.min(parts, MAIL_PARTS); i++) { wrote(); jobs.push(doc('mailOut/' + id + '/file/' + i).delete()); } return go(jobs); },
        drop: function (id) { wrote(); return ref(id).delete(); },
        lists: function (id) { return rows(fs.collection('mailOut/' + id + '/to')); },
        /** The sends the robot still has work in, and those it set aside: one read for each question when there are none; the second isn't asked
         *  while this app already follows every send (need('mailOut')). */
        going: function () {
          var c = fs.collection('mailOut');
          return go([rows(c.where('status', 'in', ['waiting', 'sending'])), raw.mailOut && lazySubs.mailOut ? all('mailOut').filter(mailAway).map(copy) : rows(c.where('fail', 'array-contains', '!away'))])
            .then(function (l) { return l[0].concat(l[1].filter(mailAway)); });
        },
        /** Change one waiting list, read again in the same step – and only if it is still there: the robot deletes a list as it sends it, and one
         *  that came back would be sent twice. */
        change: function (id, n, fn) {
          var at = doc('mailOut/' + id + '/to/' + n);
          return fs.runTransaction(function (tx) {
            return tx.get(at).then(function (s) {
              took('mailOut', 1); if (!s.exists) return false;
              var was = (s.data() || {}).list || [], now = fn(was); if (same(now, was)) return false;
              tx.update(at, clean(MailOut.listDoc(now))); return true;
            });
          }).then(function (ok) { if (ok) wrote(); return ok; });
        },
        /** Each line its stop key, 50 in one step: { line's number: its key, '' when it is withdrawn or gone }. Read first (one read each, once
         *  for each line): another office app may have given one a moment ago, and a link already sent must keep working. */
        keys: function (want) {
          var got = {}, step = function (from) {
            var part = want.slice(from, from + 50); if (!part.length) return got;
            return fs.runTransaction(function (tx) {
              return Promise.all(part.map(function (w) { return tx.get(doc('consents/' + w.id)); })).then(function (snaps) {
                var now = {}; took('consents', part.length);
                snaps.forEach(function (s, i) {
                  var w = part[i], x = s.exists ? s.data() || {} : null, has = x && x.k && StopLink.key(w.id + '.' + x.k);
                  now[w.id] = !x || x.withdrawnAt || x.given !== true ? '' : has ? x.k : w.k;
                  if (now[w.id] && !has) { mailGave[w.id] = { k: w.k, at: Date.now() }; tx.update(doc('consents/' + w.id), stamped('consents/' + w.id, { k: w.k })); }
                });
                return now;
              });
            }).then(function (now) {
              Object.keys(now).forEach(function (id) { got[id] = now[id]; if (now[id]) { stats.writes++; if (raw.consents && raw.consents[id]) raw.consents[id].k = now[id]; } });
              lastWrite = Date.now(); return step(from + 50);
            });
          };
          return Promise.resolve(step(0));
        },
        /** These consent lines, opened one at a time, ten side by side: { number: the line }. One the database refuses
         *  (it is gone) is left out; one that couldn't be reached makes the whole look fail: nobody is left out because a connection stumbled. */
        lines: function (ids) {
          var out = {}, i = 0, next = function () {
            if (i >= ids.length) return null; var id = ids[i++];
            return doc('consents/' + id).get({ source: 'server' }).then(function (s) { if (s.exists) out[id] = s.data(); }, function (e) { if (!e || e.code !== 'permission-denied') throw e; }).then(function () { took('consents', 1); return next(); });
          };
          return Promise.all([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(next)).then(function () { return out; });
        },
        unroll: function () { wrote(); return doc('mailRoll/all').delete(); },
        roll: function () { return doc('mailRoll/all').get({ source: 'server' }).then(function (s) { took('mailRoll', 1); return s.exists ? s.data() : null; }); }
      };
    })();
    /** Do people, their private details and the consent register stand as the database has them? (Administrators and Pastors: the list of who may
     *  be emailed is never worked out from a copy on this device that may be days old.) */
    var MAILS = { people: 1, details: 1, consents: 1 };
    function mailSure() { return !!session && !previewRole && is('admin', 'pastor') && ready && !stale() && !quotaLoad && !offlineNow() && Object.keys(MAILS).every(function (k) { return fromServer[k] === true; }); }
    function careGet(path, fresh) { return doc(path).get(fresh ? { source: 'server' } : undefined).then(function (s) { took('care', 1); if (!s.exists) return null; var o = s.data(); o.id = s.id; return o; }); }
    function careQuery(c, wheres, fresh) {   // a value { __ms } is a time; '__name__' is the record's id; fresh: the database itself, as careGet
      var q = fs.collection(c); (wheres || []).forEach(function (w) { q = q.where(w[0], w[1], w[2] && w[2].__ms !== undefined ? fb.firestore.Timestamp.fromMillis(w[2].__ms) : w[2]); });
      return q.get(fresh ? { source: 'server' } : undefined).then(function (snap) { took(c, size(snap)); return snap.docs.map(function (d) { var o = d.data(); o.id = d.id; return o; }); });
    }
    /* A visit recorded offline waits on this device whole (the visit, its note, a Concern and its flag) and is sent box by box when
     * back online; the entry and the counts (writes 2 and 3) are worked out then, from the database as it is. { path, care: true, ops, at } */
    function careQueue(path, ops, alt) {   // alt: the other Care Groups to try (Visits.visitGroup), in turn, if the rules refuse this one
      var item = { path: path, care: true, ops: ops, alt: alt || [], at: now(), tries: 0, id: uid('w') };
      outChange(function (l) { return Offline.replace(l, item); }, true);
      outLocal(item);
      if (ready) rebuildSoon(false);
      return Promise.resolve();
    }
    function careSend(x) {
      return careBatch(x.ops).then(function () {
        outSent(x);
        var v = x.ops.filter(function (o) { return o.path === x.path; })[0];
        if (v && window.Store && Store.careFollow) Store.careFollow(Object.assign({ id: x.path.split('/')[1] }, v.data));
        return true;
      }, function (e) {
        if (e && e.code === 'permission-denied' && (x.alt || []).length) {   // another of the person's Care Groups, or none
          var next = copy(x), g = next.alt.shift(); next.ops.forEach(function (o) { if (o.data && /^(visits|visitNotes)\//.test(o.path)) o.data.gid = g; });
          outMark(x, { ops: next.ops, alt: next.alt });
          var y = Offline.find(outbox, x.path);
          return y && Offline.sameWait(y, next) && outClaim(x.path) ? careSend(next) : false;
        }
        return refused(x, e);
      });
    }
    function picsGet(id) { return doc('marketPhotos/' + id).get().then(function (s) { return s.exists ? (s.data().data || []) : []; }, function () { return []; }); }
    function picsSet(id, list) { return list && list.length ? write('marketPhotos/' + id, { data: list, updatedAt: now() }) : del('marketPhotos/' + id); }
    function coverSet(id, data) { return data ? write('covers/' + id, { data: data, updatedAt: now() }) : del('covers/' + id); }
    function policyGet() { return doc('libraryPolicy/policy').get().then(function (s) { return s.exists ? s.data() : null; }); }
    function policySet(p) { return p ? write('libraryPolicy/policy', p) : del('libraryPolicy/policy'); }
    /** What it takes to become a Church Partner (partnerInfo/requirements): fetched only when shown. */
    function reqGet() { return doc('partnerInfo/requirements').get().then(function (s) { return s.exists ? s.data() : null; }); }
    function reqSet(p) { return p ? write('partnerInfo/requirements', p) : del('partnerInfo/requirements'); }
    function auditEntry(entry) {
      var e = clean(entry); e.byEmail = session ? session.email : ''; e.ts = fb.firestore.FieldValue.serverTimestamp();
      if (raw.audit) { raw.audit = Object.assign({}, raw.audit); raw.audit[entry.id] = clean(entry); }   // an audit page is open: show it there too
      fs.collection('audit').doc(entry.id).set(e).catch(function (x) { console.error('audit', x); });
    }
    function saveLeave() {
      var lv = db.leave; if (!lv) return;
      (lv.requests || []).forEach(function (r) {
        if (r.synthetic) return;
        var j = JSON.stringify(r), before = savedLeave.requests[r.id];
        if (j === before) return;
        savedLeave.requests[r.id] = j;
        write('leaveRequests/' + r.id, r);
        var wasApproved = before && JSON.parse(before).status === 'Approved';
        if (r.status === 'Approved') write('away/' + r.id, { personId: r.staffId, from: r.start, to: r.end });
        else if (wasApproved) del('away/' + r.id);
      });
      if (leaveMay() && !offlineNow()) {   // Administrators, and the Rector with the leave tick; never offline (leaveSetMoved)
        (lv.adjustments || []).forEach(function (a) { var j = JSON.stringify(a); if (j !== savedLeave.adjustments[a.id]) { savedLeave.adjustments[a.id] = j; write('leaveAdjustments/' + a.id, a); } });
        var conf = leaveConfig(lv);
        if (JSON.stringify(conf) !== savedLeave.config) { savedLeave.config = JSON.stringify(conf); write('leave/config', withAutoApprove(conf)); }
      }
    }
    /** Did an adjustment or anything in the leave settings change since it was last saved? (compared box by box: the database gives them in another order) */
    function leaveSetMoved() {
      var lv = db.leave || {}, adj = lv.adjustments || [];
      return adj.length !== Object.keys(savedLeave.adjustments).length || adj.some(function (a) { var was = savedLeave.adjustments[a.id]; return !was || !same(a, JSON.parse(was)); })
        || !same(leaveConfig(lv), leaveConfig(JSON.parse(savedLeave.config || '{}')));
    }
    function leaveConfig(lv) { return { settings: lv.settings, rules: lv.rules, terms: lv.terms, types: lv.types, levels: lv.levels, holidays: lv.holidays }; }
    /** The security rules need to know which leave types are approved automatically. */
    function withAutoApprove(conf) {
      var c = copy(conf); c.autoApprove = (c.types || []).filter(function (t) { return t.needsApproval === false; }).map(function (t) { return t.code; }); return c;
    }

    /** First Administrator: create the church settings, leave rules and their own person record.
     *  No departments: the church adds the short starter set itself, in one tap (Rosters → Volunteers and positions). */
    function setup(info, sampleFactory) {
      var t = sampleFactory(), batch = fs.batch(), pid = session.personId || uid('pe');
      var set = function (path, data) { batch.set(doc(path), stamped(path, clean(data))); };
      if (info.churchName) {
        var st = copy(t.settings); st.demo = false; st.churchName = info.churchName;
        st.pastorCan = Access.startTicks(st, []) || [];   // a new church's Pastors may make rosters until an Administrator unticks it
        st.informationOfficer = { name: '', email: '', phone: '', deputy: '', registered: false };   // no demo placeholders
        st.privacyNotice = st.privacyNotice.replace(/Christ Church Howick/g, info.churchName) +
          ' Sign-in accounts (your email address) are managed by Google, which may store them outside South Africa.';
        set('settings/church', st);
        var lv = leaveConfig(t.leave); lv.settings.CompanyName = info.churchName; lv.terms = [];
        set('leave/config', withAutoApprove(lv));
      }
      var person = { firstName: info.firstName, lastName: info.lastName, preferredName: '', familyId: '', familyRole: 'adult', category: 'Staff',
        email: session.email, mobile: '', active: true, appRole: 'admin', source: 'manual', createdAt: now(), updatedAt: now() };
      set('people/' + pid, person);
      set('details/' + pid, { keyDates: [], familyRole: 'adult' });
      set('roles/' + session.email, { role: 'admin', personId: pid, name: info.firstName + ' ' + info.lastName });
      var e = { at: now(), who: info.firstName + ' ' + info.lastName, action: info.churchName ? 'Set up Church & Trellis' : 'Created own person record', target: 'settings', byEmail: session.email, ts: fb.firestore.FieldValue.serverTimestamp() };
      batch.set(fs.collection('audit').doc(uid('au')), e);
      return batch.commit().then(function () { session.personId = pid; stop(); subscribe(); });
    }

    /** The Elvanto robot's sign-in (Administrators): roles/{email} = { role: 'robot', uid } – it can only use the Elvanto list. */
    function setRobot(email, uid, oldEmail) {
      email = String(email || '').trim().toLowerCase(); oldEmail = String(oldEmail || '').trim().toLowerCase();
      if (oldEmail && oldEmail !== email) del('roles/' + oldEmail);
      if (email && uid) return write('roles/' + email, { role: 'robot', uid: String(uid).trim(), name: 'Elvanto robot' });
      return Promise.resolve();
    }
    /* ---------- the Library: saving books box by box, with their page; one transaction for every change of `out` ----------
     * docs/architecture/handover/library-reads-design.md sections 4.2, 4.3 and 4.6. Field paths inside a page or the mirror are
     * always FieldPath('b', id, box) / FieldPath('o', id) – a book id with a dot or a dash in it is one key, never a path. */
    /** The boxes of a patch (Library.patchOf) as an update: changed boxes set, removed ones deleted. */
    function patchFields(p) { var u = {}; Object.keys(p.set).forEach(function (k) { u[k] = p.set[k]; }); p.unset.forEach(function (k) { u[k] = fvDel(); }); return u; }
    /** Put changes on the pages in `w` (a batch or a transaction): work = [{ id, next: the item (null: take it off), page: only that
     *  page (a second entry found by a check) }]. One write per page touched; a full page sends a new item to a new page. This
     *  phone's own copy of the pages changes at once. → how many writes were added. */
    function pagesWrite(w, work) {
      var pages = raw.libraryCatalogue = raw.libraryCatalogue || {}, ops = {}, fresh = {}, n = 0;
      var op = function (pid, f, v) { (ops[pid] = ops[pid] || []).push(f, v); };
      var holder = function (id) { return Library.pageList(pages).filter(function (p) { return p.b && p.b[id] !== undefined; })[0]; };
      work.forEach(function (it) {
        var id = it.id;
        if (!it.next) {
          var from = it.page ? Object.assign({ id: it.page }, pages[it.page]) : holder(id);
          if (from && from.b && from.b[id] !== undefined) { op(from.id, fpath('b', id), fvDel()); delete pages[from.id].b[id]; }
          return;
        }
        var e = Library.pageEntry(it.next), now = holder(id), to = Library.pageFor(pages, e, id);
        if (to.from) { op(to.from, fpath('b', id), fvDel()); delete pages[to.from].b[id]; now = null; }
        if (to.fresh || fresh[to.id]) {
          fresh[to.id] = fresh[to.id] || { v: 1, b: {} }; fresh[to.id].b[id] = e;
        } else if (!now) op(to.id, fpath('b', id), e);
        else {
          var p = Library.patchOf(now.b[id], e);
          Object.keys(p.set).forEach(function (k) { op(to.id, fpath('b', id, k), p.set[k]); });
          p.unset.forEach(function (k) { op(to.id, fpath('b', id, k), fvDel()); });
        }
        pages[to.id] = pages[to.id] || { v: 1, b: {} }; pages[to.id].b = pages[to.id].b || {}; pages[to.id].b[id] = e;
      });
      Object.keys(ops).forEach(function (pid) { w.update.apply(w, [doc('libraryCatalogue/' + pid)].concat(ops[pid], ['_at', serverTime()])); n++; });
      Object.keys(fresh).forEach(function (pid) { w.set(doc('libraryCatalogue/' + pid), { v: 1, b: fresh[pid].b, _at: serverTime() }); n++; });
      return n;
    }
    /** The pages can't be trusted on this phone (a write was refused): fetch them again. */
    function pagesReload() { if (!catOn()) return; catSt.at = 0; pagesFetch().then(function () { if (ready) { rebuild(); remoteChanged(); } }); }
    /** Save items: [{ obj: the item, prev: as this phone last had it (null: a new one) }]. Each book gets only its changed boxes
     *  (never out or lastClaimId); a new one is created without them. While the pages are in use, the pages change in the same batch.
     *  Batches of 400 items, one write per page per batch. Rejects (after telling) when the database refuses. */
    function booksWrite(items) {
      var parts = []; for (var i = 0; i < items.length; i += 400) parts.push(items.slice(i, i + 400));
      var step = function () {
        var part = parts.shift(); if (!part) return Promise.resolve();
        var b = fs.batch(), n = 0, work = [];
        part.forEach(function (it) {
          var obj = it.obj, ref = doc('books/' + obj.id);
          if (!it.prev) {
            // A new item: nothing of it can be out yet, so it starts at 0 (never a number carried over from the screen)
            var rec = clean(Library.book(obj)); rec.out = 0; delete rec.lastClaimId;
            rec.createdAt = obj.createdAt || now(); rec.updatedAt = obj.updatedAt || now();
            b.set(ref, rec); n++;
          } else {
            var p = Library.patchOf(it.prev, obj);
            if (!Library.patchEmpty(p)) { var u = patchFields(p); u.updatedAt = obj.updatedAt || now(); b.update(ref, u); n++; }
          }
          work.push({ id: obj.id, next: obj });
        });
        if (catOn()) n += pagesWrite(b, work);
        if (!n) return step();
        lastWrite = Date.now(); stats.writes += n;
        return b.commit().then(step);
      };
      return step().catch(function (e) { err(e, 'save this'); pagesReload(); e.told = true; throw e; });
    }
    /** Delete an item for good: the book, its cover picture, its page entry and its number on loan, in one write. */
    function bookDrop(prev) {
      lastWrite = Date.now(); local['books/' + prev.id] = null;
      if (!catOn()) { if (prev.cover) del('covers/' + prev.id); return doc('books/' + prev.id).delete().catch(function (e) { delete local['books/' + prev.id]; err(e, 'delete this'); }); }
      var b = fs.batch(), n = 1;
      b.delete(doc('books/' + prev.id));
      if (prev.cover) { b.delete(doc('covers/' + prev.id)); n++; }
      n += pagesWrite(b, [{ id: prev.id, next: null }]);
      if (outRec()) { b.update(doc('libraryStats/out'), fpath('o', prev.id), fvDel(), 'last', prev.id, 'at', serverTime()); n++; }
      stats.writes += n;
      return b.commit().catch(function (e) { delete local['books/' + prev.id]; err(e, 'delete this'); pagesReload(); });
    }
    /** The mirror's new number for one item, in transaction `tx` (got: the mirror as read in it). Every change of a book's number on loan
     *  goes with it, pages on or off: the database refuses a librarian's change without it (firestore.rules, match /books: outKept).
     *  make: a librarian's save – where there is no mirror yet, it makes one. A member's request may not, and doesn't need to. */
    function mirrorMove(tx, got, bookId, n, make) {
      if (got.exists) tx.update(outRef(), fpath('o', bookId), n > 0 ? n : fvDel(), 'last', bookId, 'at', serverTime());
      else if (make) { var o = {}; if (n > 0) o[bookId] = n; tx.set(outRef(), { o: o, last: bookId, at: serverTime() }); }
    }
    function outRef() { return doc('libraryStats/out'); }
    /** Reads the mirror in the transaction, every time – also when this phone has not heard of it – so it is written from the truth. */
    function mirrorGet(tx) { return tx.get(outRef()); }
    /** The book's own update: its number on loan, and any catalogue boxes that changed (then also its page, and updatedAt). */
    function bookMove(tx, ref, bookId, before, after) {
      var p = Library.patchOf(before, after), u = patchFields(p);
      u.out = Math.max(0, +after.out || 0);
      if (!Library.patchEmpty(p)) { u.updatedAt = now(); if (catOn()) pagesWrite(tx, [{ id: bookId, next: Object.assign({}, after, { id: bookId }) }]); }
      tx.update(ref, u);
    }
    function libDone(what) { return function (e) { if (!e.told && !(e.code && /^(none|gone|done)$/.test(e.code))) err(e, what); throw e; }; }
    function requestLibraryLoan(bookId, id, loan) {
      var bookRef = doc('books/' + bookId), loanRef = doc('loans/' + id);
      lastWrite = Date.now(); stats.writes += 3;
      return fs.runTransaction(function (tx) {
        return Promise.all([tx.get(bookRef), mirrorGet(tx)]).then(function (got) {
          var snap = got[0];
          if (!snap.exists) throw new Error('This item is no longer in the library.');
          var book = snap.data(), copies = Math.max(1, +book.copies || 1), out = Math.max(0, +book.out || 0);
          if (book.removed || book.repairing || out >= copies) throw new Error('Every copy is on loan.');
          tx.set(loanRef, clean(loan));
          tx.update(bookRef, { out: out + 1, lastClaimId: id });
          mirrorMove(tx, got[1], bookId, out + 1);   // to the book's own number: the rules check it
          return { loan: Object.assign({}, clean(loan), { id: id }), book: Object.assign({}, book, { id: bookId, out: out + 1, lastClaimId: id }) };
        });
      }).catch(function (e) { err(e, 'request a library item'); throw e; });
    }
    // noCount: approve without counting the loan (only when the database refused the count – its rules are older than this app;
    // Library.borrowFix puts the count right later)
    function verifyLibraryLoan(id, approved, today, verifiedBy, noCount) {
      var loanRef = doc('loans/' + id);
      lastWrite = Date.now(); stats.writes += 2;
      return fs.runTransaction(function (tx) {
        return tx.get(loanRef).then(function (snap) {
          if (!snap.exists || snap.data().status !== 'pending' || snap.data().back) throw new Error('This checkout is no longer waiting for verification.');
          var loan = snap.data(), bookRef = doc('books/' + loan.bookId);
          if (approved) {
            var accepted = { status: 'approved', verifiedAt: new Date().toISOString(), verifiedBy: verifiedBy || '' };
            tx.update(loanRef, accepted);
            if (!noCount) tx.set(doc('libraryStats/borrows'), borrowInc(loan.bookId), { merge: true });   // it has left the shelf: one more time borrowed
            return { loan: Object.assign({ id: id }, loan, accepted), book: null };
          }
          return Promise.all([tx.get(bookRef), mirrorGet(tx)]).then(function (got) {
            var bookSnap = got[0], rejected = { status: 'rejected', verifiedAt: new Date().toISOString(), verifiedBy: verifiedBy || '', back: today, mobile: '' };
            tx.update(loanRef, rejected);
            var book = bookSnap.exists ? bookSnap.data() : null, updated = null;
            if (book) {
              updated = Object.assign({}, book, { out: Math.max(0, (+book.out || 0) - 1) });
              tx.update(bookRef, { out: updated.out });
              mirrorMove(tx, got[1], loan.bookId, updated.out, true);
            }
            return { loan: Object.assign({ id: id }, loan, rejected), book: updated && Object.assign({ id: loan.bookId }, updated) };
          });
        });
      }).catch(function (e) {
        if (approved && !noCount && e && e.code === 'permission-denied') return verifyLibraryLoan(id, approved, today, verifiedBy, true);
        err(e, 'verify this checkout'); throw e;
      });
    }
    /** A librarian lends a copy: the loan, the book's number, the mirror and the times borrowed – one write, from the book as the
     *  database holds it now. No copy free: nothing is written. */
    function libraryLend(bookId, id, loan) {
      var bookRef = doc('books/' + bookId), res = null;
      lastWrite = Date.now(); stats.writes += 4;
      return fs.runTransaction(function (tx) {
        return Promise.all([tx.get(bookRef), mirrorGet(tx)]).then(function (got) {
          if (!got[0].exists) throw libFail('This item is no longer in the library.', 'gone');
          var book = got[0].data(), copies = Math.max(1, +book.copies || 1), out = Math.max(0, +book.out || 0);
          if (book.removed) throw libFail('This item is no longer in the library.', 'gone');
          if (book.repairing || out >= copies) throw libFail('Every copy is on loan.', 'none');
          tx.set(doc('loans/' + id), clean(loan));
          tx.update(bookRef, { out: out + 1 });
          mirrorMove(tx, got[1], bookId, out + 1, true);
          tx.set(doc('libraryStats/borrows'), borrowInc(bookId), { merge: true });   // one more time borrowed
          res = { loan: Object.assign({}, clean(loan), { id: id }), book: Object.assign({}, book, { id: bookId, out: out + 1 }) };
        });
      }).then(function () { return res; }, libDone('lend this'));
    }
    /** Loan, book (and its page, when marked damaged) and mirror, after reading the loan, then the book. */
    function loanMove(loanId, what, change) {
      var loanRef = doc('loans/' + loanId), res = null;
      lastWrite = Date.now(); stats.writes += 3;
      return fs.runTransaction(function (tx) {
        return tx.get(loanRef).then(function (ls) {
          if (!ls.exists) throw libFail('This loan has been deleted.', 'gone');
          var loan = Object.assign({ id: loanId }, ls.data()), bookRef = doc('books/' + loan.bookId);
          return Promise.all([tx.get(bookRef), mirrorGet(tx)]).then(function (got) {
            var before = got[0].exists ? Object.assign({ id: loan.bookId }, got[0].data()) : null, r = change(loan, before);
            if (r.loan === null) tx.delete(loanRef); else { r.loan.updatedAt = now(); tx.set(loanRef, clean(r.loan)); }
            if (before && r.book) { bookMove(tx, bookRef, loan.bookId, before, r.book); mirrorMove(tx, got[1], loan.bookId, r.book.out, true); }
            res = { loan: r.loan, book: before && r.book ? Object.assign({}, before, r.book, { id: loan.bookId }) : null };
          });
        });
      }).then(function () { return res; }, libDone(what));
    }
    function libraryReturn(loanId, today, note, damaged) {
      return loanMove(loanId, 'mark this as returned', function (loan, book) {
        if (loan.back) throw libFail('This item has already been returned.', 'done');
        var g = Library.giveBack(loan, book, today, null, note);
        if (g.book && damaged) g.book = Library.damage(g.book, true);
        return g;
      });
    }
    function libraryLost(loanId, today) {
      return loanMove(loanId, 'mark this as lost', function (loan, book) {
        if (loan.back) throw libFail('This item has already been returned.', 'done');
        return Library.lose(loan, book, today, null);
      });
    }
    function libraryLoanPurge(loanId) {
      return loanMove(loanId, 'delete this', function (loan, book) {
        if (!Library.isOut(loan) || !book) return { loan: null, book: null };
        var x = copy(book); x.out = Math.max(0, (+book.out || 0) - 1);
        return { loan: null, book: x };
      });
    }
    /** One item's number on loan set to `n` on the book and the mirror, reading both first (the catalogue check, "Same book", the move).
     *  guard(book, mirror's number): false leaves it alone – something changed since this phone looked. Quiet. */
    function outSet(bookId, n, guard) {
      var bookRef = doc('books/' + bookId);
      return fs.runTransaction(function (tx) {
        return Promise.all([tx.get(bookRef), mirrorGet(tx)]).then(function (got) {
          var book = got[0].exists ? got[0].data() : null, o = got[1].exists ? (got[1].data().o || {}) : {};
          if (guard && !guard(book, Math.max(0, +o[bookId] || 0))) return false;
          var moved = !!book && Math.max(0, +book.out || 0) !== n;
          if (moved) tx.update(bookRef, { out: n });
          // With the book's number always the mirror too, even when it was already right (the lock); on its own only when it is wrong
          if (moved || (got[1].exists && (Math.max(0, +o[bookId] || 0) !== n || (!book && o[bookId] !== undefined)))) mirrorMove(tx, got[1], bookId, book ? n : 0, true);
          return true;
        });
      }).then(function (did) { if (did) { lastWrite = Date.now(); stats.writes += 2; } return did; }, function (e) { console.warn('Library on loan', e && e.code); return false; });
    }

    /** The move (docs/architecture/handover/library-reads-design.md section 6): every page and the mirror in one batch, read back and
     *  compared; if anything is off, the pages are switched off again and the Library works as before. auto: by itself, the first
     *  time an Administrator opens the Library (only once the books and loans have come from the database, nothing waiting to send,
     *  and not again the same day after a failure). Nothing is moved away: books/{id} stays the real record. */
    function pagesBuild(auto) {
      var fail = function (why) { return { ok: false, why: why }; };
      if (!session || previewRole || !is('admin') || offlineNow() || quotaLoad) return Promise.resolve(fail('not now'));
      if (auto) {
        var day = ''; try { day = localStorage.getItem(LIB_TRIED) || ''; } catch (x) {}
        if (day === now().slice(0, 10)) return Promise.resolve(fail('tried today'));
        if (!serverSeen.books || !(serverSeen.loans || serverSeen['loans:all']) || outbox.length) return Promise.resolve(fail('not ready'));
      }
      if (catOn()) return Promise.resolve(fail('already on'));
      if (!lazySubs.books || !raw.books) return Promise.resolve(fail('no books'));
      var books = arr('books'), loans = all('loans'), ids = {};
      books.forEach(function (b) { ids[b.id] = 1; });
      var plan = Library.pagesPlan(books), had = Library.pageList(raw.libraryCatalogue || {}), at = now();
      var o = Library.outFromLoans(loans.filter(function (l) { return ids[l.bookId]; }));
      var items = books.length, b = fs.batch(), n = 0;
      if (plan.length + had.length + 1 > 450) return Promise.resolve(fail('too big'));
      plan.forEach(function (p) { b.set(doc('libraryCatalogue/' + p.id), { v: 1, b: p.b, _at: serverTime() }); n++; });
      had.filter(function (p) { return !plan.some(function (q) { return q.id === p.id; }); }).forEach(function (p) { b.set(doc('libraryCatalogue/' + p.id), { v: 1, b: {}, _at: serverTime() }); n++; });   // pages beyond the plan: emptied, never deleted
      b.set(outRef(), { o: o, last: '', at: serverTime(), checked: at, full: at }); n++;
      lastWrite = Date.now(); stats.writes += n;
      var told = function (x) { libPagesNews(x); return x; };
      var giveUp = function (why) {
        try { localStorage.setItem(LIB_TRIED, now().slice(0, 10)); } catch (x) {}
        audit('Tried to put the Library catalogue on pages; it didn’t check out, so the Library works as before (' + why + ')', 'libraryCatalogue');
        return told({ kind: 'failed', ok: false, why: why, pages: plan.length, items: items });
      };
      var offAgain = function (why) {   // written but not as planned: switched off again (and emptied), so every phone reads books
        var list = plan.map(function (p) { return { id: p.id }; }).concat(had.filter(function (p) { return !plan.some(function (q) { return q.id === p.id; }); }));
        return pagesOffWrite(list, true).catch(function () {}).then(function () {
          list.forEach(function (p) { (raw.libraryCatalogue = raw.libraryCatalogue || {})[p.id] = { v: 1, b: {}, off: true }; });
          return giveUp(why);
        });
      };
      return b.commit().then(function () {
        return fs.collection('libraryCatalogue').get({ source: 'server' }).then(function (snap) {
          took('libraryCatalogue', size(snap));
          var back = fromSnap('libraryCatalogue', snap), list = Library.pageList(back);
          var good = list.length >= plan.length && !list.some(function (p) { return p.off; }) && Library.diffEmpty(Library.pagesDiff(books, back)) && Library.booksFromPages(back, o).length === items;
          if (!good) return offAgain('read back differs');
          raw.libraryCatalogue = back; catSt.mode = 'pages'; catSt.at = Date.now(); catSt.ok = true; sizes.libraryCatalogue = list.length;
          if (lazySubs.books) { try { lazySubs.books(); } catch (x) {} delete lazySubs.books; delete raw.books; }   // the pages from now on
          audit('Moved the Library catalogue onto ' + plan.length + ' page' + (plan.length === 1 ? '' : 's') + ' (' + items + ' item' + (items === 1 ? '' : 's') + ')', 'libraryCatalogue');
          if (ready) { rebuild(); remoteChanged(); }
          // A book whose own number disagrees with the loans: put right, one small transaction each, unless it changed meanwhile
          books.forEach(function (bk) { var want = o[bk.id] || 0; if (Math.max(0, +bk.out || 0) !== want) outSet(bk.id, want, function (cur) { return !!cur && (+cur.out || 0) === (+bk.out || 0); }); });
          return told({ kind: 'moved', ok: true, pages: plan.length, items: items });
        }, function (e) { console.warn('Library pages not read back', e && e.code); return offAgain('read back failed'); });
      }, function (e) {
        console.warn('Library pages not made', e && e.code);
        return giveUp(e && e.code || 'refused');   // nothing was written
      });
    }
    /** Every page switched off (and emptied) in one write. */
    function pagesOffWrite(list, quiet) {
      var b = fs.batch(); list.forEach(function (p) { b.set(doc('libraryCatalogue/' + p.id), { v: 1, b: {}, off: true, _at: serverTime() }); });
      lastWrite = Date.now(); stats.writes += list.length;
      return list.length ? b.commit().catch(function (e) { if (!quiet) err(e, 'switch the pages off'); throw e; }) : Promise.resolve();
    }
    /** "Use the old way of loading": the pages off; this phone listens to `books` again at once, every other at its next opening. */
    function pagesOff(auditText) {
      if (!session || previewRole || !is('admin')) return Promise.resolve({ ok: false });
      var list = Library.pageList(raw.libraryCatalogue || {});
      return pagesOffWrite(list).then(function () {
        list.forEach(function (p) { raw.libraryCatalogue[p.id] = { v: 1, b: {}, off: true }; });
        if (auditText) audit(auditText, 'libraryCatalogue');
        libPagesNews({ kind: 'off', ok: true, pages: list.length, items: 0 });
        return booksListen().then(function () { return { ok: true, pages: list.length }; });
      });
    }
    function pagesState() {
      var list = Library.pageList(raw.libraryCatalogue || {}), out = outRec() || {};
      return { on: catOn(), mode: catSt.mode, pages: list.length, items: catOn() ? Library.booksFromPages(raw.libraryCatalogue, {}).length : Object.keys(raw.books || {}).length,
        off: list.some(function (p) { return p.off; }), checked: out.checked || '', full: out.full || '' };
    }
    /** The catalogue check (librarians; section 4.4). Quick: the books saved since the last check (minus 2 hours), each compared with its
     *  page entry – 1 read when nothing was saved. Full (when asked, or when the last full check is missing or 30 days old): every book,
     *  and entries whose book has gone are dropped. Then the numbers on loan are compared with the loans this phone holds, and – full only –
     *  the stars with every review that isn't hidden (scoresRecount: one read for each). */
    function catalogueCheck(full) {
      if (!catOn() || !session || previewRole || offlineNow() || quotaLoad) return Promise.resolve(null);
      var o = outRec() || {}, stamp = function (t) { var ms = Date.parse(String(t || '').replace(' ', 'T') + 'Z'); return isFinite(ms) ? ms : 0; };
      var whole = !!full || !o.checked || !o.full || Date.now() - stamp(o.full) > LIB_FULL_DAYS * 864e5;
      var since = new Date(stamp(o.checked) - 2 * 3600e3).toISOString().slice(0, 16).replace('T', ' ');
      var q = whole ? fs.collection('books') : fs.collection('books').where('updatedAt', '>=', since);
      var res = { added: 0, fixed: 0, dropped: 0, out: 0, stars: 0, full: whole };
      return q.get({ source: 'server' }).then(function (snap) {
        took('books', size(snap));
        var books = snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }), by = {};
        books.forEach(function (bk) { by[bk.id] = bk; });
        var d = Library.pagesDiff(books, raw.libraryCatalogue || {});
        if (!whole) d.drop = [];   // only some books were read: an entry not among them isn't gone
        res.added = d.add.length; res.fixed = d.fix.length; res.dropped = d.drop.length;
        var work = d.add.concat(d.fix).map(function (x) { return { id: x.id, next: by[x.id] }; })
          .concat(d.drop.map(function (x) { return { id: x.id, next: null, page: x.page }; }));
        if (!work.length) return null;
        var b = fs.batch(), n = pagesWrite(b, work);
        lastWrite = Date.now(); stats.writes += n;
        return n ? b.commit() : null;
      }).then(function () {
        // What is on loan: the mirror against the loans (0 reads: this phone already holds them), one small transaction each
        var haveLoans = !!(raw.loans || raw['loans:all']), rec = outRec();
        if (!haveLoans || !rec) return;
        var ids = Library.booksFromPages(raw.libraryCatalogue || {}, {}).map(function (x) { return x.id; });
        var fix = Library.outFix(rec.o || {}, all('loans'), atMs(rec.at), Date.now(), ids.concat(Object.keys(rec.o || {})));
        res.out = Object.keys(fix).length;
        return Promise.all(Object.keys(fix).map(function (id) { var seenN = Math.max(0, +(rec.o || {})[id] || 0); return outSet(id, fix[id], function (bk, mirrorN) { return mirrorN === seenN; }); }));
      }).then(function () { return whole ? scoresRecount(res) : null; }).then(function () {
        var t = now(), u = { checked: t, at: serverTime() }; if (whole) u.full = t;
        lastWrite = Date.now(); stats.writes++;
        return outRef().update(u);
      }).then(function () {
        if (whole && (res.added || res.fixed || res.dropped || res.out || res.stars)) audit('Checked the Library catalogue: ' + res.added + ' added, ' + res.fixed + ' corrected, ' + res.dropped + ' taken off the pages, ' + res.out + ' numbers on loan put right, ' + res.stars + ' star ratings put right', 'libraryCatalogue');
        if (ready) { rebuild(); remoteChanged(); }
        libPagesNews(Object.assign({ kind: 'checked', ok: true }, res));
        return res;
      }, function (e) { console.warn('Library catalogue check', e && e.code); pagesReload(); return null; });
    }

    /* ---------- the Library's reviews (stars with a comment), scores and times borrowed (js/library.js; firestore.rules bookReviews,
     * libraryStats). A review and its item's score are always written together, in one transaction. The rules don't prove the sum: a score
     * that is wrong is put right by the phone that opens the item's reviews, and by the full catalogue check (scoreFix, scoresRecount).
     * Reviews are fetched when asked for (get(), never listened to); the scores arrive with the books (lazyRefs). Nothing here waits
     * offline. ---------- */
    function inc(n) { return fb.firestore.FieldValue.increment(n); }
    function borrowInc(bookId) { var n = {}; n[bookId] = inc(1); return { n: n, updatedAt: now() }; }
    /** A server time as the screens see it: 'YYYY-MM-DD HH:MM' (UTC, like now()). */
    function stampText(v) { var ms = atMs(v); return ms ? new Date(ms).toISOString().slice(0, 16).replace('T', ' ') : typeof v === 'string' ? v : ''; }
    function revOut(id, d) { var o = Object.assign({}, d); o.id = id; ['at', 'hiddenAt'].forEach(function (k) { if (o[k] !== undefined) o[k] = stampText(o[k]); }); return o; }
    function revList(q) { return q.get().then(function (snap) { took('bookReviews', size(snap)); return { docs: snap.docs, copy: fromCopy(snap), reviews: snap.docs.map(function (d) { return revOut(d.id, d.data()); }) }; }); }
    function revFail(msg, code) { var e = new Error(msg); e.code = code; e.told = true; return e; }   // the screen says it in the person's language
    /** One item's reviews: those not hidden (all of them for librarians – all = true), at most 50. When every one of them has come from the
     *  database and they don't add up to the item's score, the score is put right (quietly; nothing is read to notice). */
    var REVIEWS_AT_MOST = 50;
    function reviewsFor(bookId, all) {
      var q = fs.collection('bookReviews').where('bookId', '==', bookId), seen = scoresSeen();   // the scores as they were before asking
      if (!all) q = q.where('hidden', '==', false);
      return revList(q.limit(REVIEWS_AT_MOST)).then(function (r) {
        var want = seen && !r.copy && r.docs.length < REVIEWS_AT_MOST && !silentNo() ? Library.scoreWant(seen, bookId, r.reviews) : null;
        if (want) scoreFix(bookId, want, seen);
        return r.reviews;
      });
    }
    /** The scores as this phone has them now: { b, at (milliseconds; -1: no such record yet) }; null while they haven't come. */
    function scoresSeen() {
      if (!raw.libraryStats) return null;
      var r = raw.libraryStats.ratings;
      return { b: (r && r.b) || {}, at: r ? atMs(r.at) : -1 };
    }
    /** Set one item's score to the right two numbers (want: { s, c }), in a transaction that reads the record first: nothing happens if it has
     *  changed since `seen`, or changed in the last 2 minutes (Library.scoreStill), so two phones never take turns. mine: this phone's own
     *  repair a moment ago (its `last`), after which the recount goes on while nobody else has written. Quiet. Resolves whether it wrote. */
    function scoreFix(bookId, want, seen, mine) {
      var ref = doc('libraryStats/ratings'), wrote = false;
      return fs.runTransaction(function (tx) {
        return tx.get(ref).then(function (s) {
          var d = s.exists ? s.data() : null, last = 'fix~' + bookId, score = { s: want.s, c: want.c };
          took('libraryStats', 1);
          wrote = mine ? !!d && d.last === mine : d ? Library.scoreStill(seen.at, atMs(d.at), Date.now()) : seen.at < 0;
          if (!wrote) return;
          lastWrite = Date.now(); stats.writes++;
          if (d) tx.update(ref, fpath('b', bookId), score, 'last', last, 'at', serverTime());
          else { var b = {}; b[bookId] = score; tx.set(ref, { b: b, last: last, at: serverTime() }); }
        });
      }).then(function () { return wrote; }, function (e) { console.warn('star rating not put right', e && e.code); return false; });
    }
    /** The full catalogue check's recount (librarians): every review that isn't hidden is read, and each item whose score differs is put
     *  right, one at a time; res.stars counts them. It stops when someone else rates something meanwhile (the next look puts the rest right).
     *  It never fails: the rest of the check goes on. */
    function scoresRecount(res) {
      var seen = scoresSeen(); if (!seen) return Promise.resolve();
      return fs.collection('bookReviews').where('hidden', '==', false).get({ source: 'server' }).then(function (snap) {
        took('bookReviews', size(snap));
        var fix = Library.scoreFixes(seen, snap.docs.map(function (d) { return d.data(); })), ids = Object.keys(fix), mine = '';
        var step = function () {
          var id = ids.shift(); if (!id) return;
          return scoreFix(id, fix[id], seen, mine).then(function (ok) { if (!ok) return; res.stars++; mine = 'fix~' + id; return step(); });
        };
        return step();
      }).catch(function (e) { console.warn('star ratings not recounted', e && e.code); });
    }
    function reviewsWhere(field, value) { return revList(fs.collection('bookReviews').where(field, '==', value)).then(function (r) { return r.reviews; }); }
    /** One review by its id (null when there is none – looking for one's own before posting is allowed). */
    function reviewGet(rid) { return doc('bookReviews/' + rid).get().then(function (s) { took('bookReviews', 1); return s.exists ? revOut(s.id, s.data()) : null; }); }
    /** The score move that goes with a review's change, in the same transaction (nothing when the change is worth nothing). */
    function scoreMove(tx, bookId, rid, before, after) {
      var mv = Library.rateMove(before, after);
      if (!mv.s && !mv.c) return;
      var b = {}; b[bookId] = { s: inc(mv.s), c: inc(mv.c) };
      tx.set(doc('libraryStats/ratings'), { b: b, last: rid, at: serverTime() }, { merge: true });
    }
    /** Post or change one's own review. The name comes from the writer's own record as the database holds it now (the rules check
     *  it against that record), so it always matches. Resolves the review as saved. */
    function reviewSave(pid, bookId, input) {
      lastWrite = Date.now(); stats.writes++;
      var rid = Library.reviewId(pid, bookId), ref = doc('bookReviews/' + rid), out = null;
      return fs.runTransaction(function (tx) {
        return Promise.all([tx.get(ref), tx.get(doc('people/' + pid))]).then(function (got) {
          var before = got[0].exists ? got[0].data() : null, p = got[1].exists ? got[1].data() : null;
          if (!p || !Library.mayReview(p)) throw revFail('Only adults on the church’s list can post a review.', 'not-allowed');
          var r = Library.review({ bookId: bookId, personId: pid, name: Library.reviewName(p), stars: input.stars, text: input.text });
          var next = before ? Object.assign({}, before, { stars: r.stars, text: r.text, name: r.name, notice: r.notice, at: serverTime() }) : Object.assign(r, { at: serverTime(), hidden: false });
          delete next.former;   // someone who left and came back: their name is on it again
          tx.set(ref, next);
          scoreMove(tx, bookId, rid, before, next);
          out = Object.assign({}, next, { id: rid, at: now() });
        });
      }).then(function () { return out; }, function (e) { if (!e.told) err(e, 'post this review'); throw e; });
    }
    /** Delete a review, with its score. Resolves the review as it was (null if it had gone already). */
    // keepHidden: the writer's own delete, refused while a librarian has hidden it ('hidden')
    function reviewDelete(rid, keepHidden) {
      lastWrite = Date.now(); stats.writes++;
      var ref = doc('bookReviews/' + rid), was = null;
      return fs.runTransaction(function (tx) {
        return tx.get(ref).then(function (s) {
          if (!s.exists) return;
          var before = s.data();
          if (keepHidden && before.hidden === true) throw revFail(HIDDEN_MSG, 'hidden');
          was = revOut(rid, before);
          tx.delete(ref);
          scoreMove(tx, before.bookId, rid, before, null);
        });
      }).then(function () { return was; }, function (e) { if (!e.told) err(e, 'delete this review'); throw e; });
    }
    /** A librarian hides a review (by: their own person id; why: a note for the other librarians) or shows it again. */
    function reviewHide(rid, hidden, why, by) {
      lastWrite = Date.now(); stats.writes++;
      var ref = doc('bookReviews/' + rid), out = null;
      return fs.runTransaction(function (tx) {
        return tx.get(ref).then(function (s) {
          if (!s.exists) throw revFail('This review has been deleted.', 'gone');
          var before = s.data(), next = Object.assign({}, before);
          if (hidden) { next.hidden = true; next.hiddenBy = by; next.hiddenAt = serverTime(); if (why) next.hiddenWhy = String(why).slice(0, 200); else delete next.hiddenWhy; }
          else { next.hidden = false; delete next.hiddenBy; delete next.hiddenAt; delete next.hiddenWhy; }
          tx.set(ref, next);
          scoreMove(tx, before.bookId, rid, before, next);
          out = revOut(rid, next); if (hidden) out.hiddenAt = now();   // the database's own time arrives with the next look
        });
      }).then(function () { return out; }, function (e) { if (!e.told) err(e, 'change this review'); throw e; });
    }
    /** The writer has left, died or been deleted: their name comes off (the stars and words stay, as "A former member"). Quiet. */
    function reviewUnname(rid) { lastWrite = Date.now(); stats.writes++; return doc('bookReviews/' + rid).update({ name: '', former: true }); }
    /** Delete a review without its score: the item itself has gone (purged), or the review is hidden (it doesn't count). */
    function reviewDrop(rid) { lastWrite = Date.now(); stats.writes++; return doc('bookReviews/' + rid).delete(); }
    /** The librarians' Reviews tab: the newest 20, then the next 20 (more). */
    var latestCursor = null;
    function reviewsLatest(more) {
      var q = fs.collection('bookReviews').orderBy('at', 'desc').limit(20);
      if (more && latestCursor) q = q.startAfter(latestCursor);
      return revList(q).then(function (r) { if (r.docs.length) latestCursor = r.docs[r.docs.length - 1]; return { reviews: r.reviews, more: r.docs.length === 20 }; });
    }
    function reviewsHidden() { return revList(fs.collection('bookReviews').where('hidden', '==', true).limit(200)).then(function (r) { return r.reviews; }); }
    /** One more time borrowed (a librarian lent it). Quiet: a count missed is put right later by Library.borrowFix. */
    function borrowCount(bookId) {
      lastWrite = Date.now(); stats.writes++;
      return doc('libraryStats/borrows').set(borrowInc(bookId), { merge: true }).catch(function (e) { console.warn('borrow count', e && e.code); });
    }
    /** Set times borrowed ({ bookId: n }; a librarian's own count), and the day counting started (since, once). */
    function borrowsFix(n, since) {
      lastWrite = Date.now(); stats.writes++;
      var d = { n: n, updatedAt: now() }; if (since) d.since = since;
      return doc('libraryStats/borrows').set(d, { merge: true }).catch(function (e) { console.warn('borrow counts', e && e.code); });
    }
    return { claimCode: claimCode, confirmCode: confirmCode, begin: begin, signInPin: signInPin, cancelCode: cancelCode, isCodeSession: isCodeSession, codeGive: codeGive, devicesOf: devicesOf, deviceRemove: deviceRemove, codesDrop: codesDrop,
      choose: choose, household: household, boot: boot, google: google, emailLink: emailLink, finishEmailLink: finishEmailLink, isEmailLink: isEmailLink, pendingEmail: pendingEmail, signOut: signOut, setup: setup, setRobot: setRobot,
      stats: function () { if (useTimer) usePut(); var o = JSON.parse(JSON.stringify(stats)); o.reads = JSON.parse(JSON.stringify(reads)); o.reads.reset = quotaReset(); o.reads.lists = JSON.parse(JSON.stringify(sizes)); o.reads.changedOnly = Object.keys(mode).filter(function (k) { return mode[k] === 'delta'; }).sort(); o.reads.stamps = stampOn; return o; },
      stampOld: stampOld, messagesTidy: messagesTidy,
      quotaView: function () { return !!session && quotaLoad; }, quotaReset: quotaReset,
      loaded: function () { return !!session && ready && !quotaLoad; },   // every list plan() asks for has arrived (not opened from the copy for the day's allowance)
      auditPage: auditPage, auditFor: auditFor, auditMore: function () { return auditMore; }, auditLoaded: function () { return !!raw.audit; },
      need: need, needed: needed,
      aiAsk: aiAsk,
      signers: function (p) { return signers(mailOf(p)); }, rosterer: rosterer, rosterSure: rosterSure, monthsSure: monthsSure, monthsHeld: monthsHeld, rosterHere: rosterHere, openMonths: openMonths, monthEmpty: monthEmpty, clearDrafts: clearDraftTurns, serveOwn: serveOwn, serveAsk: serveAsk, serveJoin: serveJoin, serveStop: serveStop, swapAsk: swapAsk, swapYes: swapYes, swapNo: swapNo, swapBack: swapBack, swapSure: swapSure, rosterWhole: rosterWhole, onPages: onPages, rosterBack: rosterBack, rosterAt: rosterAt, rosterMonths: rosterMonths, rosterHas: rosterHas, rosterMonthOf: rosterMonthOf, pagesPublished: pagesPublished, rosterPagesCheck: pagesCheck, rosterPagesOff: rosterPagesOff, rosterPagesState: rosterPagesState, dropStops: dropStops, joinTeam: joinTeam, lineupWrite: lineupWrite, turnsWrite: turnsWrite, dropTurns: dropTurns, pageWithout: pageWithout, backfillTurns: backfillTurns, rosterSwitch: rosterSwitch, publishTurns: publishTurns, markTeam: markTeam, dropDeclineNote: dropDeclineNote,
      remindOffice: remindOffice, remindPrefs: remindPrefsSave, remindCopy: remindCopy,
      pushGet: pushGet, pushSet: pushSet, pushQueue: pushQueue, pushSeen: pushSeen, pushDelete: pushDelete,
      mail: mail, mailSure: mailSure, careBatch: careBatch, careGet: careGet, cacheFirst: cacheFirst, careQuery: careQuery, careQueue: careQueue, careDirectory: careDirectory,
      put: put, planSave: planSave, songPages: songPages, songsLook: songsLook, songPut: songPut, songKeysWithout: songKeysWithout, remove: remove, purge: purge, saved: saved, personNow: personNow, personKept: personKept, dirStands: dirStands, waits: waits, putBack: putBack, leaveSetMoved: leaveSetMoved, leaveBack: function () { rebuild(); }, sendWaiting: sendWaiting, sharedComputer: sharedComputer, setShared: setShared,
      outbox: function () { return outbox.slice(); }, outDrop: function (path) { var x = Offline.find(outbox, path); outChange(function (l) { return Offline.takeOut(l, path); }); if (x) outLet(x); if (ready) rebuildSoon(true); },
      apartWrite: apartWrite, apartMove: apartMove, apartHistory: apartHistory, apartAsk: apartAsk, apartAnswer: apartAnswer, groupLeave: groupLeave,
      onOut: function (fn) { outListeners.push(fn); }, leadSend: leadSend, onClash: function (fn) { clashFn = fn; setTimeout(sendWaiting, 0); }, historySave: historySave, historyFor: historyFor, versionsDrop: versionsDrop, messagesUnname: messagesUnname, pairWrite: pairWrite, historyTidy: historyTidy, useAll: useAll, useSave: useSave, useTake: useTake, useSent: useSent, useForget: useForget, unshare: unshare, markRead: markRead, markDelivered: markDelivered, resyncDirectory: resyncDirectory, syncPastors: syncPastors, setStandIn: setStandIn, audit: auditEntry, saveLeave: saveLeave, write: write, patch: patch, migrateBrochure: migrateBrochure, clearLegacyBrochure: clearLegacyBrochure, photoGet: photoGet, coverGet: coverGet, coverSet: coverSet, standInGet: standInGet, standInSet: standInSet, standInsOld: standInsOld, standInTidy: standInTidy, standInsWithout: standInsWithout, picsGet: picsGet, picsSet: picsSet, pettySave: pettySave, quietWrite: quietWrite, pettyTinSave: pettyTinSave, pettyTinSwitch: pettyTinSwitch, pettySlipGet: pettySlipGet, pettyDraftDelete: pettyDraftDelete, pettyQueue: pettyQueue, pettyQueueDelete: pettyQueueDelete, pettyPending: pettyPending, pettyClose: pettyClose, pettyConfirm: pettyConfirm, policyGet: policyGet, reqGet: reqGet, reqSet: reqSet, policySet: policySet, fileSave: fileSave, fileLoad: fileLoad, filePreviewLoad: filePreviewLoad, applicationDocumentSave: applicationDocumentSave, applicationDocumentRemove: applicationDocumentRemove, applicationDocumentFile: applicationDocumentFile, idAll: idAll, photoSet: photoSet, idGet: idGet, idSet: idSet,
      requestLibraryLoan: requestLibraryLoan, verifyLibraryLoan: verifyLibraryLoan, libraryLend: libraryLend, libraryReturn: libraryReturn, libraryLost: libraryLost,
      libraryLoanPurge: libraryLoanPurge, booksWrite: booksWrite, outSet: outSet, pagesBuild: pagesBuild, pagesOff: pagesOff, pagesState: pagesState, catalogueCheck: catalogueCheck,
      reviewsFor: reviewsFor, reviewsWhere: reviewsWhere, reviewGet: reviewGet, reviewSave: reviewSave, reviewDelete: reviewDelete, reviewHide: reviewHide, reviewUnname: reviewUnname, reviewDrop: reviewDrop,
      reviewsLatest: reviewsLatest, reviewsHidden: reviewsHidden, borrowCount: borrowCount, borrowsFix: borrowsFix, mayPeople: function () { return may('people'); }, recordsGone: function () { return is('admin', 'pastor'); },
      /** Resolves once everything written so far has reached the database (at most `ms` milliseconds, e.g. when offline). */
      /** "View as": load what that role would see (an Administrator only; '' = back to normal). */
      preview: function () { stop(); subscribe(); },
      resting: stale, awake: awake,
      isSure: isSure, whenSure: whenSure, byApp: byApp, detailsNow: detailsNow, draftEnd: draftEnd,
      whenSaved: function (ms) { return fs && !offlineNow() ? Promise.race([fs.waitForPendingWrites().catch(function () {}), new Promise(function (r) { setTimeout(r, ms || 60000); })]) : Promise.resolve(); },
      session: function () { return session; } };
  })();

  /** Administrators, after changing what each role sees of other people: rewrite the shared contact details (live only). */
  function resyncDirectory() { return LIVE ? Live.resyncDirectory() : 0; }
  /** What Pastors can do changed: copy it onto every Pastor's access-list entry (live only; the demo has no rules). */
  function syncPastors() { if (LIVE) Live.syncPastors(); }
  /** The stand-in leave approver's dates, for the database rules (live only). */
  function setStandIn(pid, from, to) { if (LIVE && !blocked()) Live.setStandIn(pid, from, to); }
  /** About → Speed check: loading and update counts (live mode), and how many records each list holds. */
  function stats() {
    var out = LIVE && Live.stats ? Live.stats() : {};
    out.counts = {}; COLLECTIONS.forEach(function (c) { var n = all(c).length; if (n) out.counts[c] = n; });
    return out;
  }
  /** Settings → Who can see what: Church Partners (Basic access) see which care group someone is in, on their page in People.
   *  Not chosen yet (before 0.44): the same as "All groups: see who is in each group", as it was then. */
  function careOnPeople(st) { st = st || {}; return st.careOnPeople === undefined ? (st.seeCare || []).indexOf('member') >= 0 : !!st.careOnPeople; }
  /** Ask in your own words, with AI: switched on in Settings → Apps, set up (a reCAPTCHA key in firebase-config.js), live and online. */
  /* ---------- Pastoral care and visits (docs/PASTORAL-VISITS-PLAN.md; the decisions in js/visits.js; firestore.rules "Pastoral care and
   * visits"; docs/POPIA.md "Pastoral care and visits"). The screens call these; nothing here decides who may see what – the rules do.
   * Records: care/{person} (the care list), careDue (reminder timetables), visits, visitNotes, careNeeds, careRefs, careFlags,
   * careReturns, careTeam, careRounds, careMonth, careStats, visitPlaces, careTally. Version history does not keep any of them (POPIA);
   * each entry keeps its own short log. Writes change only the boxes that change, never a whole record copied back. ---------- */
  function careToday() { return new Date().toISOString().slice(0, 10); }
  function careOn() { return ((settings() || {}).modules || {}).visits === true; }
  function careMe() { return myIds()[0] || ''; }
  function careWho() {
    var st = settings() || {}, ids = myIds(), r = LIVE ? (Live.session() || {}).role : (user || {}).appRole;
    var groups = {}, led = []; all('careGroups').forEach(function (g) { groups[g.id] = { leaderIds: g.leaderIds || [], memberIds: g.memberIds || [], type: g.type || '' }; if (g.type !== 'life') led = led.concat(g.leaderIds || []); });
    // careLeads: the church's list (settings/careLeads) where this phone holds it (a pastor's: plan()); otherwise the leaders of the Care
    // Groups this phone holds – a leader always holds their own group, so Visits.leader() is right about them without a read
    return { ids: ids, pastor: isPastor(), staff: ['admin', 'pastor', 'rosters', 'kids'].indexOf(r) >= 0, settings: st, groups: groups, careLeads: db.careLeads ? db.careLeads.ids || [] : led };
  }
  /** Apply several records' changes as one write (live: one batch the rules check together; demo: this browser's copy). Every write of an
   *  entry (not a delete) carries _at, the server's time: the Seriously ill list's small record may change only beside an entry stamped
   *  now (firestore.rules careIll), and a stamped entry is always stamped again (okAt). */
  function careOps(ops) {
    if (blocked()) return Promise.reject(new Error('view only'));
    ops = ops.map(function (o) { return o.how !== 'delete' && o.path.split('/')[0] === 'care' ? Object.assign({}, o, { data: Object.assign({}, o.data, { _at: '__now__' }) }) : o; });
    if (LIVE) return Live.careBatch(ops);
    careLocal(ops); save(); changed(); return Promise.resolve();
  }
  function careLocal(ops) {
    var merge = false;   // set with merge: maps are merged box by box, as in Firestore
    var val = function (x, was) {
      if (x === '__now__') return new Date().toISOString();
      if (x && typeof x === 'object' && !Array.isArray(x)) {
        if (x.__inc !== undefined) return (typeof was === 'number' ? was : 0) + x.__inc;
        var o = merge && was && typeof was === 'object' && !Array.isArray(was) ? Object.assign({}, was) : {};
        Object.keys(x).forEach(function (k) { o[k] = val(x[k], (was || {})[k]); }); return o;
      }
      return x;
    };
    ops.forEach(function (o) {
      var b = o.path.split('/'), c = b[0], id = b[1];
      merge = !!o.merge;
      if (c === 'settings') {
        if (id === 'careLeads') db.careLeads = o.how === 'delete' ? null : val(o.data);
        else if (id === 'lifeList') db.lifeList = o.how === 'delete' ? null : val(o.data);
        // The prayer circle's records (settings/prayerCards, settings/circle, settings/circleThanks) are records of their own – never merged into the church's settings
        else if (id === 'prayerCards' || id === 'circle' || id === 'circleThanks') db[id] = o.how === 'delete' ? null : val(o.data, o.merge ? db[id] : null);
        else if (id === 'church') Object.assign(db.settings, val(o.data, db.settings));
        return;
      }
      var list = all(c), at = -1; list.forEach(function (r, i) { if (r.id === id) at = i; });
      if (o.how === 'delete') { if (at >= 0) list.splice(at, 1); db[c] = list; return; }
      var rec = o.how === 'set' && !o.merge ? {} : at >= 0 ? list[at] : {};
      Object.keys(o.data).forEach(function (k) {
        var path = k.split('.'), box = rec;
        for (var i = 0; i < path.length - 1; i++) { if (!box[path[i]] || typeof box[path[i]] !== 'object') box[path[i]] = {}; box = box[path[i]]; }
        var last = path[path.length - 1], v = o.data[k];
        if (v && v.__del) delete box[last]; else box[last] = val(v, box[last]);
      });
      rec.id = id;
      if (at >= 0) list[at] = rec; else list.push(rec);
      db[c] = list;
    });
  }
  /** A pc_ message: no words of its own – a code, maybe a record's id, one person (firestore.rules pcNote). */
  function careNote(id, care, to, on) {
    var t = new Date().toISOString(), m = { kind: 'visits', care: care, fromId: careMe(), to: [to], title: '', body: '', fromName: '', audience: '', deliveredBy: [], readBy: [], createdAt: t, updatedAt: t };
    if (on) m.on = on;
    return { how: 'set', path: 'messages/' + id, data: m };
  }
  /** What a timetable needs to know about an entry: the coordinator and deputy, the Rector, the caring group's leaders, its open needs.
   *  needs: that person's open needs when the phone has just asked for them (careFollow); otherwise the ones this phone holds. */
  function careCtx(e, needs) {
    var st = settings() || {}, g = e && e.gid ? get('careGroups', e.gid) : null;
    return { coordIds: st.careCoordIds || [], rector: st.seniorPastorId || '', leaderIds: g && g.type !== 'life' ? g.leaderIds || [] : [],
      needs: (needs || all('careNeeds')).filter(function (n) { return n.pid === (e && e.id) && !n.done; }) };
  }
  function careDueOp(e, needs) { var t = Visits.schedule(e, settings(), careCtx(e, needs)); return t ? { how: 'set', path: 'careDue/' + e.id, data: t } : { how: 'delete', path: 'careDue/' + e.id }; }
  /** The Seriously ill list's small record (careIll/{person}; decision D3), in the same write as every write of its entry: set (whole,
   *  never merged) while the entry is on the list, deleted when it is not. The rules compare it with the entry word for word. */
  function careIllOp(e) { var r = Visits.illRecord(e); return r ? { how: 'set', path: 'careIll/' + e.id, data: r } : { how: 'delete', path: 'careIll/' + e.id }; }
  /** A write that carries the small record is refused when this phone's copy of the entry is behind (someone changed the name, place,
   *  since or last visit a moment ago): the record would not match. Then that one entry is fetched from the database itself
   *  (Live.careGet, fresh), the write built again from it, and tried once more – never twice. attempt(fresh): fresh is undefined the first
   *  time (the phone's copy), then { e: the entry or null }. Only a refusal is tried again; anything else fails at once. */
  function careOnce(pid, attempt) {
    return attempt(undefined).catch(function (x) {
      if (!LIVE || !(x && x.code === 'permission-denied')) throw x;
      return Live.careGet('care/' + pid, true).then(function (e) { return attempt({ e: e }); }, function () { throw x; });
    });
  }
  /** Add or change an entry (the coordinator, the deputy or a pastor): forGroup, forList, the next due date and a log line are worked out
   *  here, and the timetable is written with it. changes: the boxes that change; what: a few words for the log ("care level 2 to 3"). */
  /** A person's entry for the team, when the phone holds only the open ones: the phone's copy, else (live) the one record, fetched once
   *  (the team may read any entry); nothing found here is kept. careSave never decides from it: it asks the database again whenever the
   *  phone has no copy, so an entry reopened by someone else since is not taken as closed (D3, from the read of 0.154.5). Resolves the entry or null (there is none). Rejects with code 'look-failed' when it could not look (no connection, refused):
   *  "could not look" is never "not there", so nobody is added as new over an entry that exists. */
  function careLookFailed(x) { var e = new Error('look-failed'); e.code = 'look-failed'; e.cause = x; return e; }
  function careFind(pid) {
    var e = get('care', pid); if (e) return Promise.resolve(e);
    if (!LIVE) return Promise.resolve(null);
    return Live.careGet('care/' + pid, true).catch(function (x) { throw careLookFailed(x); });
  }
  /** careSave(pid, changes, what, opts). Never a whole entry built from nothing over one that exists: when this phone holds no copy (the
   *  open entries' list has not arrived, or the entry is closed – a team phone holds only open ones), the one record is looked up first
   *  (live; one read, only then). Then:
   *    open    → only the boxes that change (update), as when it is loaded;
   *    closed  → refused, code 'closed' (and closedWhy), unless changes.open === true (Reopen their care);
   *    none    → a new entry (set);
   *    could not look → refused, code 'look-failed'.
   *  opts.add (the Add dialog, Add from the paper list, Add to the care list from a referral): adding someone who is already on the care
   *  list (an open entry) changes nothing about their care – their care level, why, where, visitors and consent stay as they are. A
   *  referral (changes.ref) is linked to the entry and nothing else. Resolves the entry with already: true (the screen opens it). */
  function careSave(pid, changes, what, opts) {
    if (blocked()) return Promise.reject(new Error('view only'));
    // When the phone's list holds no copy, the database is asked every time (never an earlier look remembered here): an entry found
    // closed may have been reopened by someone else since. A refusal while the phone's copy is behind: once more from a fresh copy.
    return careOnce(pid, function (fresh) {
      var have = fresh ? fresh.e : get('care', pid) || null;
      var look = fresh || have || !LIVE ? Promise.resolve(have) : Live.careGet('care/' + pid, true).catch(function (x) { throw careLookFailed(x); });
      return look.then(function (was) {
        if (was && was.open === false && !(changes && changes.open === true)) { var shut = new Error('closed'); shut.code = 'closed'; shut.closedWhy = was.closedWhy || ''; return Promise.reject(shut); }
        // On a phone that holds none of the person's needs (a named visitor: a follow-up day, consent), they are asked for first, so the
        // timetable keeps every helper's "the day before" line; null (can't be had, or not needed) writes it as before – never refused
        // or held up for a reminder. Decided on the entry as it was, which is what this phone's lists were loaded for.
        return careNeedsFor(pid, was).then(function (needs) {
          if (was && was.open !== false && opts && opts.add) return careAlready(pid, was, changes, needs);
          return careWrite(pid, was, changes, what, needs);
        });
      });
    });
  }
  /** An add that met an open entry: a referral is linked (ref, with a log line), nothing else about their care changes. Written with the
   *  entry's timetable and its small record (as every write of an entry is), so it is not refused when the timetable is out of step. */
  function careAlready(pid, was, changes, needs) {
    var out = function () { var e = copy(was); delete e._at; e.id = pid; e.already = true; return e; };
    if (!(changes && changes.ref) || (was.ref && was.ref.id === changes.ref.id)) return Promise.resolve(out());
    var data = { ref: copy(changes.ref), log: Visits.logAdd(was.log, Visits.logLine(careToday(), careMe(), 'referral linked')), updatedAt: now() };
    var e = Object.assign(copy(was), data); e.id = pid;
    return careOps([{ how: 'update', path: 'care/' + pid, data: data }, careDueOp(e, needs), careIllOp(e)]).then(function () {
      var e = out(); e.ref = data.ref; e.log = data.log; e.updatedAt = data.updatedAt; return e;
    });
  }
  function careWrite(pid, was, changes, what, needs) {
    var st = settings() || {}, me = careMe(), today = careToday();
    // open: true on a closed entry reopens it: a new time on the care list (Visits.reopen says what starts again)
    var re = changes && changes.open === true ? Visits.reopen(was, today, changes.level) : null;
    var e = Object.assign({ id: pid, open: true, level: 0, why: 'ill', since: today, levelOn: today, where: 'home', gid: '', visitors: [], consent: 'none', log: [], done: [], createdAt: now() }, was ? copy(was) : {}, re ? re.set : {}, copy(changes || {}));
    if (re) re.drop.forEach(function (k) { delete e[k]; });
    if (changes && changes.level !== undefined && (!was || was.level !== changes.level)) e.levelOn = today;
    if (Visits.under18(get('people', pid), today)) e.two = true;   // a second adult: always for an under-18 (decision 23), never switched off here
    Object.assign(e, Visits.share(e));
    if (!e.dueSet) { var nd = Visits.nextDue(e, st); e.due = nd.due; e.dueKind = nd.kind; }
    e.minDue = Visits.minDue(e, st);
    e.log = Visits.logAdd(e.log, Visits.logLine(today, me, what || (re ? 'reopened' : was ? 'changed' : 'added')));
    e.updatedAt = now();
    var data = {}; Object.keys(e).forEach(function (k) { if (k !== 'id' && (!was || JSON.stringify(was[k]) !== JSON.stringify(e[k]))) data[k] = e[k]; });
    if (was) ['closedAt'].forEach(function (k) { delete data[k]; });
    if (re) re.drop.forEach(function (k) { data[k] = { __del: true }; });
    return careOps([{ how: was ? 'update' : 'set', path: 'care/' + pid, data: data }, careDueOp(e, needs), careIllOp(e)]).then(function () {
      // The audit log names no person and no change (Administrators read it); the entry's own log keeps the detail
      if (re) audit('Pastoral care: an entry was reopened', 'care');
      else if (!was || ['level', 'visitors', 'consent'].some(function (k) { return changes && changes[k] !== undefined; })) audit(was ? 'Pastoral care: an entry was changed' : 'Pastoral care: an entry was added', 'care');
      return careListVisitors(e, was);
    });
  }
  /** A newly named visitor goes on the visitors' list (settings carers.visits), so their phone loads their people. Resolves the entry;
   *  e.unlisted names whoever could not be added (the screen says so: ask the coordinator or a pastor). */
  function careListVisitors(e, was) {
    var st = settings() || {}, have = (st.carers || {}).visits || [];
    var add = (e.visitors || []).filter(function (x) { return ((was && was.visitors) || []).indexOf(x) < 0 && have.indexOf(x) < 0; });
    if (!add.length) return Promise.resolve(e);
    var carers = Object.assign({}, st.carers || {}, { visits: have.concat(add) });
    return careOps([{ how: 'update', path: 'settings/church', data: { carers: carers } }]).then(function () { return e; }, function () { e.unlisted = add; return e; });
  }
  /** Close an entry: its care level ends, its visitors and sharing are emptied, its reminders go (the rules check all of it).
   *  "declined" records the consent as "no" in the same write (the rules accept "declined" only then; it is deleted 30 days on). Unless
   *  Visits.declineWarning is false it is refused with code 'needs-confirm' and kind 'member' or 'check' (which sentence the screen shows)
   *  until whoever closes it confirmed ({ confirmed: true }) – a confirmation only: a person's own "no" is never refused. */
  function careClose(pid, why, opts) {
    var was = get('care', pid); if (!was) return Promise.reject(new Error('not found'));
    var warn = why === 'declined' && Visits.declineWarning(get('people', pid), was);
    if (warn && !(opts && opts.confirmed === true)) { var ask = new Error('needs-confirm'); ask.code = 'needs-confirm'; ask.kind = warn; return Promise.reject(ask); }
    var me = careMe(), today = careToday();
    // Closing takes the person off the Seriously ill list: its small record goes in the same write (a refusal: once more, fresh)
    return careOnce(pid, function (fresh) {
      var e = fresh ? fresh.e : was; if (!e) return Promise.reject(new Error('not found'));
      var data = { open: false, levelEnd: e.level || 0, level: 0, visitors: [], forGroup: '', forList: false, closedWhy: why, closedAt: '__now__', closedBy: me,
        times: (e.times || 0) + 1, log: Visits.logAdd(e.log, Visits.logLine(today, me, 'closed ' + why)), updatedAt: now() };
      if (why === 'declined' && e.consent !== 'no') Object.assign(data, { consent: 'no', consentOn: today, consentBy: me });
      return careOps([{ how: 'update', path: 'care/' + pid, data: data }, { how: 'delete', path: 'careDue/' + pid }, careIllOp(Object.assign({ id: pid }, e, data))]);
    }).then(function () { audit('Pastoral care: an entry was closed', 'care'); });
  }
  /** Keep for safeguarding (a pastor): nothing about the entry is deleted until a pastor releases it. Its small record is written with it,
   *  as with every write of an entry (the rules check it is right). */
  function careHold(pid, on) {
    var d = { hold: !!on, holdBy: on ? careMe() : '' };
    return careOnce(pid, function (fresh) {
      var e = fresh ? fresh.e : get('care', pid);
      return careOps([{ how: 'update', path: 'care/' + pid, data: d }, careIllOp(Object.assign({ id: pid }, e || {}, d))]);
    }).then(function () { audit('Pastoral care: ' + (on ? 'kept for safeguarding' : 'released'), 'care'); });
  }
  /** Record a visit (write 1: the visit, its note, a Concern or a concern about a minister, and its flag), then writes 2 and 3.
   *  v: { pid, day, time, kind, where, place, by, two, paper }; note: { text, privacy } or null; concern: { text, minister: bool } or null.
   *  Offline, write 1 waits on this device whole and is sent when back. Resolves with the visit's id. */
  function visitSave(v, note, concern) {
    var me = careMe(), id = v.id || uid('vi'), e = get('care', v.pid), grp = Visits.visitGroup(v.pid, e, careWho().groups), hh = Visits.household(get('people', v.pid)) || v.pid;
    var by = (v.by || []).slice(0, 6); if (by.indexOf(me) < 0) by.unshift(me);
    // The caring group: an open entry's; otherwise each Care Group the person is in, then none – the first the rules accept (a closed
    // entry, or one waiting for consent, that this phone can't see)
    var tries = v.gid !== undefined && !(e && e.open === true) ? [v.gid].concat(grp.try.filter(function (g) { return g !== v.gid; })) : grp.try;
    var visit = { pid: v.pid, hh: hh, gid: tries[0], day: v.day, time: v.time || '', ym: v.day.slice(0, 7), kind: v.kind, where: v.where || 'home', place: v.place || '',
      by: by.slice(0, 6), createdBy: me, writerRole: isPastor() ? 'pastor' : 'other', createdAt: '__now__',
      ill: grp.ill, two: v.two || '', hasNote: !!(note && note.text), notePrivacy: note && note.text ? note.privacy || 1 : 0, paper: !!v.paper };
    if (v.lat !== undefined) { visit.lat = v.lat; visit.lng = v.lng; }
    var build = function (gid) {
      visit.gid = gid;
      var ops = [{ how: 'set', path: 'visits/' + id, data: copy(visit) }];
      var n = function (nid, privacy, text, about) { return { how: 'set', path: 'visitNotes/' + nid, data: { v: id, pid: visit.pid, gid: gid, privacy: privacy, writerRole: visit.writerRole, createdBy: me, createdAt: '__now__', text: text, about: about || '' } }; };
      if (note && note.text) ops.push(n(id, note.privacy || 1, note.text));
      if (concern && concern.text) {
        ops.push(n(id + (concern.minister ? '_m' : '_c'), 3, concern.text, concern.minister ? 'minister' : ''));
        ops.push({ how: 'set', path: 'careFlags/' + id, data: { kind: concern.minister ? 'minister' : 'concern', at: '__now__', by: me, open: true } });
      }
      return ops;
    };
    // Offline it waits only where changes may wait: never on a shared or public computer, nor while viewing as someone else
    if (LIVE && offline()) return blocked('visits', visit) ? Promise.reject(new Error('offline')) : Live.careQueue('visits/' + id, build(tries[0]), tries.slice(1)).then(function () { return id; });
    var tryAt = function (i) {
      return careOps(build(tries[i])).catch(function (x) { if (x && x.code === 'permission-denied' && i + 1 < tries.length) return tryAt(i + 1); throw x; });
    };
    return tryAt(0).then(function () { var saved = copy(visit); saved.id = id; careFollow(saved); return id; });
  }
  /** That person's open needs, asked for on a phone that holds none of them (a named visitor who is neither on the team nor the leader of
   *  the entry's group: plan() fetches needs only for those): resolves the list, or null when the phone already holds them, in the demo,
   *  or when the question fails (offline, refused) – then the phone's own (none) are used, as before. The rules let a named visitor read
   *  those needs; the list asks by pid, from which they prove it (tests/rules-visits.mjs). Used for the timetable only: nothing found here
   *  is kept on the phone or shown. One read more per visit such a visitor records. */
  function careNeedsFor(pid, e) {
    var w = careWho();
    if (!LIVE || !e || Visits.team(w) || Visits.leads(w, e.forGroup)) return Promise.resolve(null);
    return Live.careQuery('careNeeds', [['pid', '==', pid], ['done', '==', false]]).catch(function () { return null; });
  }
  /** Write 2 of the latest visit to each person, while it is on its way (careFollow): Record a visit waits for it before it saves a need
   *  or a change to the entry, so the last timetable written is one that has seen every need. Resolves when it has landed or given up, and
   *  after ms (5 seconds) at the latest: if the connection goes just then the window must still close. The save itself goes on. */
  var careFollows = {};
  function careFollowed(pid, ms) {
    var on = careFollows[pid]; if (!on) return Promise.resolve();
    return new Promise(function (ok) { var t = setTimeout(ok, ms === undefined ? 5000 : ms); on.then(function () { clearTimeout(t); ok(); }); });
  }
  /** Writes 2 and 3 of a visit (safe to repeat): the entry and its timetable, then the counts. Quiet: a refusal is left for Count again. */
  function careFollow(v) {
    var e = get('care', v.pid), st = settings() || {}, me = careMe(), jobs = [];
    var minister = isPastor() || (st.ministers || []).indexOf(me) >= 0;
    if (e && e.open) {
      // Write 2: the entry, its timetable and its small record (a new last visit); refused while the phone's copy is behind: once more,
      // from a fresh copy; then quiet, as before (Count again puts it right). On a phone that holds none of the person's needs, they are
      // asked for first, so the timetable keeps a helper's "the day before" line; if they can't be had, it is written as before – a
      // visit is never held up or lost for the sake of a reminder (the visit itself is write 1, already saved)
      var w2 = careNeedsFor(v.pid, e).then(function (needs) {
        return careOnce(v.pid, function (fresh) {
          var x = fresh ? fresh.e : e; if (!x || x.open !== true) return Promise.resolve();
          x = Object.assign({}, x, { id: v.pid });
          var ch = Visits.afterVisit(x, v, st, minister); if (!ch) return Promise.resolve();
          ch.updatedAt = now(); var after = Object.assign({}, x, ch);
          return careOps([{ how: 'update', path: 'care/' + v.pid, data: ch }, careDueOp(after, needs), careIllOp(after)]);
        });
      }).catch(function () {});
      careFollows[v.pid] = w2;
      w2.then(function () { if (careFollows[v.pid] === w2) delete careFollows[v.pid]; });
      jobs.push(w2);
    }
    // One set with merge each: it makes the record if there is none and only ever adds one – never a whole record that could replace the
    // month's counts or every household's last visit
    var month = { v: v.id, n: {}, by: {} }; month.n[v.kind] = { __inc: 1 }; month.by[me] = { __inc: 1 };
    var lastOp = { v: v.id, h: {} }; lastOp.h[v.hh] = v.day;
    // A household's date only ever moves on. The rules see to it for a visitor (who can't read this record); they let the team write any
    // date (Count again), so a pastor's or the coordinator's phone looks first: a visit recorded late must not put the date back
    var later = !Visits.team(careWho()) ? Promise.resolve(true) : careFresh('careTally/last').then(function (r) { return !(((r || {}).h || {})[v.hh] >= v.day); }, function () { return true; });
    var tally = careOps([{ how: 'set', merge: true, path: 'careTally/' + v.ym, data: month }]).catch(function () {}).then(function () { return later; }).then(function (ok) {
      return ok ? careOps([{ how: 'set', merge: true, path: 'careTally/last', data: lastOp }]).catch(function () {}) : null;
    });
    jobs.push(tally);
    return Promise.all(jobs);
  }
  /** A mistake is voided with a reason (never deleted from a phone); only a pastor clears a void. */
  function visitVoid(id, why) { return careOps([{ how: 'update', path: 'visits/' + id, data: { void: { by: careMe(), why: String(why || '').slice(0, 300), at: '__now__' } } }]).then(function () { audit('Pastoral care: a visit voided', 'care'); }); }
  function visitUnvoid(id) { return careOps([{ how: 'update', path: 'visits/' + id, data: { void: { __del: true } } }]).then(function () { audit('Pastoral care: a void cleared', 'care'); }); }
  /** A need (a meal, a lift): saved first, then the entry's timetable again; a newly named helper is told (pc_help) once the database has it.
   *  On a phone that holds none of the person's needs (a named visitor), they are asked for once the need itself has landed, so the
   *  timetable has every helper's "the day before" line, this one's too; if they can't be had, the timetable is written as before. */
  function needSave(need) {
    var was = need.id ? get('careNeeds', need.id) : null, id = need.id || uid('nd'), e = get('care', need.pid);
    var d = Object.assign({ pid: need.pid, gid: e ? e.forGroup || '' : '', kind: need.kind, who: need.who || '', by: need.by || '', text: need.text || '', done: !!need.done, createdBy: was ? was.createdBy : careMe(), createdAt: was ? was.createdAt : now() },
      need.to ? { to: need.to } : {}, need.fromVisit ? { fromVisit: need.fromVisit } : {});
    var op = { how: 'set', path: 'careNeeds/' + id, data: d };
    if (need.id) {
      // A need that exists: only the boxes passed that change (update), so those not passed (fromVisit, to, doneBy, doneOn) are kept; who
      // made it and when never change. Its Care Group only from the entry this phone holds (else it stays as it is).
      var ch = {}; Object.keys(d).forEach(function (k) { if (k !== 'createdBy' && k !== 'createdAt' && (!was || JSON.stringify(was[k]) !== JSON.stringify(d[k]))) ch[k] = d[k]; });
      if (!e) delete ch.gid;
      if (!Object.keys(ch).length) return Promise.resolve(id);
      op = { how: 'update', path: 'careNeeds/' + id, data: ch };
    }
    var ops = [op];
    return careOps(ops).then(function () {
      var after = [];
      if (e && e.open) after.push(careNeedsFor(need.pid, e).then(function (needs) { return careOps([careDueOp(e, needs)]); }).catch(function () {}));
      if (d.who && (!was || was.who !== d.who)) after.push(careOps([careNote('pc_help_' + id, 'help', d.who, id)]).catch(function () {}));
      return Promise.all(after).then(function () { return id; });
    });
  }
  /** The helper ticks a need done (only that). */
  function needDone(id) { return careOps([{ how: 'update', path: 'careNeeds/' + id, data: { done: true, doneBy: careMe(), doneOn: careToday() } }]); }
  /** "Someone is unwell": anyone signed in; at most 5 a day (the id says which), the sender reads nothing back. May wait offline. */
  function referSend(ref) {
    var me = careMe(), day = careToday().replace(/-/g, ''), n = 0;
    var r = { name: String(ref.name || '').slice(0, 80), where: String(ref.where || '').slice(0, 80), since: ref.since || '', phone: String(ref.phone || '').slice(0, 20),
      knows: !!ref.knows, wantsVisit: !!ref.wantsVisit, pray: !!ref.pray, urgent: !!ref.urgent, from: me, at: '__now__', state: 'new' };
    if (ref.pid) r.pid = ref.pid;
    var tryOne = function () {
      if (n > 4) return Promise.reject(new Error('You can send 5 a day. Please ring the church office.'));
      var id = me + '_' + day + '_' + n;
      return careOps([{ how: 'set', path: 'careRefs/' + id, data: r }, { how: 'set', path: 'careFlags/' + id, data: { kind: 'ref', at: '__now__', by: me, open: true } }]).then(function () { return id; }, function (e) {
        if (e && e.code === 'permission-denied') { n++; return tryOne(); } throw e; });
    };
    return tryOne();
  }
  /** The team or the secretary: a referral's state; "contacted" tells the sender that contact has been made (pc_ack). */
  function referHandle(id, state, pid) {
    var ch = { state: state, handledBy: careMe(), handledAt: careToday() }; if (pid) ch.pid = pid;
    var r = get('careRefs', id);
    return careOps([{ how: 'update', path: 'careRefs/' + id, data: ch }]).then(function () {
      if (state === 'contacted' && r && r.from) return careOps([careNote('pc_ack_' + id, 'ack', r.from, id)]).catch(function () {});
    });
  }
  /** A flag dealt with; for a Concern, its visitor is told (pc_done – a pastor; never for a concern about a minister). */
  function flagDone(id) {
    var f = get('careFlags', id);
    return careOps([{ how: 'update', path: 'careFlags/' + id, data: { doneAt: '__now__', doneBy: careMe(), open: false } }]).then(function () {
      if (f && f.kind === 'concern' && isPastor()) return careOps([careNote('pc_done_' + id, 'done', f.by, id)]).catch(function () {});
    });
  }
  /** A visitor's monthly return. from: the form as it opened (the screen's copy): only the boxes that differ from it are saved, merged
   *  into the return, so a form that opened before last time's answers reached this phone can't replace them. A first return (none saved
   *  yet: live, looked up when this phone holds no copy) is saved whole; could not look: refused, code 'look-failed'. Without from, the
   *  whole form (as before). */
  function careReturnSave(data, from) {
    var id = careToday().slice(0, 7) + '_' + careMe(), d = copy(data), path = 'careReturns/' + id;
    var whole = function () { d.at = careToday(); return careOps([{ how: 'set', path: path, data: d }]); };
    var changed = function () {
      var ch = {}; Object.keys(d).forEach(function (k) { if (JSON.stringify(d[k]) !== JSON.stringify(from[k])) ch[k] = d[k]; });
      ch.at = careToday();
      return careOps([{ how: 'set', merge: true, path: path, data: ch }]);
    };
    if (!from) return whole();
    if (get('careReturns', id)) return changed();
    if (!LIVE) return whole();   // the demo: this browser's copy is the whole database
    if (blocked()) return Promise.reject(new Error('view only'));
    return Live.careGet(path, true).then(function (x) { return x ? changed() : whole(); }, function (x) { throw careLookFailed(x); });
  }
  /** A visitor's private dates (the Team tab): only the boxes named change; a box given as '' (or null) is removed. Never a whole record,
   *  so a date this phone has not loaded yet is kept, and someone put back on the team keeps their training and safeguarding dates
   *  (owner's decision, 14 Dec 2026). */
  function careTeamSave(pid, changes) {
    var d = {}; Object.keys(changes || {}).forEach(function (k) { var v = changes[k]; if (v !== undefined) d[k] = v === '' || v === null ? { __del: true } : v; });
    return careOps([{ how: 'set', merge: true, path: 'careTeam/' + pid, data: d }]).then(function () { audit('Pastoral care: a visitor’s dates changed', 'care'); });
  }
  /** The month's communion round: everyone at care level 4 and anyone who asked, from the care list (Visits.roundFor). */
  /** Never over a round that exists (one this phone has not loaded yet included): its ticks are kept. Live, with no copy on this phone,
   *  the record is looked up first (refused with code 'look-failed' if it can't be). Resolves true when a round was made, false when
   *  there already is one (the phone's copy follows a moment later).
   *  One exception: a round with nobody on it and no ticks (Visits.roundEmpty – made before the care list had arrived) is made again. That
   *  too is looked up first, and it only ever adds: the people are merged in and the ticks (done) are never written, so a round someone
   *  else filled or ticked in the same moment keeps every person and every tick. Still nobody to add: nothing is written, false. */
  function roundMake(ym) {
    var path = 'careRounds/' + ym, held = get('careRounds', ym);
    if (held && !Visits.roundEmpty(held)) return Promise.resolve(false);
    var look = LIVE ? Live.careGet(path, true).catch(function (x) { throw careLookFailed(x); }) : Promise.resolve(held || null);
    return look.then(function (x) {
      if (x && !Visits.roundEmpty(x)) return false;
      var rows = Visits.roundFor(all('care')); if (x && !Object.keys(rows).length) return false;
      var data = { week: Visits.roundWeek(ym), rows: rows }; if (!x) data.done = {};
      return careOps([x ? { how: 'set', merge: true, path: path, data: data } : { how: 'set', path: path, data: data }]).then(function () { return true; });
    });
  }
  function roundTick(ym, pid) { var d = {}; d['done.' + pid] = { on: careToday(), by: careMe() }; return careOps([{ how: 'update', path: 'careRounds/' + ym, data: d }]); }
  /** The monthly summary: careMonth (with names, the team only) and careStats (numbers only, Council reads them). */
  function careMonthSave(ym, summary, stats) {
    var st = {}; Object.keys(stats || {}).forEach(function (k) { if (Visits.STAT_KEYS.indexOf(k) >= 0) st[k] = stats[k]; });
    return careOps([{ how: 'set', path: 'careMonth/' + ym, data: copy(summary) }, { how: 'set', path: 'careStats/' + ym, data: st }]);
  }
  /** What the monthly summary is worked out from, besides the care list this phone holds (the team): the month's counts, the summary there
   *  already is (for its Undo), and the people whose care ended in that month – a phone holds only open entries, so those are asked for by
   *  the day they were closed. All from the database itself, or refused with code 'counts-failed': counts that could not be read are never
   *  taken for "no visits". A month without counts resolves tally null (nothing was recorded). Someone reopened since is not in ended.
   *  Reads: three records as before, and one for each person whose care ended in the month (at least one). Nothing is kept. */
  function careMonthCounts(ym) {
    var failed = function (x) { var e = new Error('counts-failed'); e.code = 'counts-failed'; e.cause = x; throw e; };
    if (offline()) return Promise.resolve().then(failed);   // the screen says so in its own words
    if (blocked()) return Promise.reject(settingsRefused('not-now'));
    var a = Date.parse(ym + '-01T00:00:00Z'), b = Date.parse(Visits.addMonths(ym + '-01', 1) + 'T00:00:00Z'), day = function (v) { return typeof v === 'string' ? v : v ? new Date(Visits.tsMs(v)).toISOString() : ''; };
    var ended = LIVE ? Live.careQuery('care', [['closedAt', '>=', { __ms: a }], ['closedAt', '<', { __ms: b }]], true) : Promise.resolve(copy(all('care')));
    return Promise.all([careFresh('careTally/' + ym), careFresh('careMonth/' + ym), careFresh('careStats/' + ym), ended]).then(function (r) {
      return { tally: r[0] || null, was: r[1] || null, wasStats: r[2] || null, ended: r[3].filter(function (e) { return e.open === false && day(e.closedAt).slice(0, 7) === ym; }) };
    }, failed);
  }
  /** The Council report's own words and the fuel fund figure (careStats/council-<half>, half: 'yyyy-1' January to June, 'yyyy-2'): what is
   *  typed in, kept beside the months' totals – never a name. Only the boxes passed are written, so two people typing in two boxes keep
   *  both; an empty fuel figure takes it out. Pastors and the coordinator write it (firestore.rules careStats), Council may read it. */
  function careCouncilSave(half, boxes) {
    if (!/^\d{4}-[12]$/.test(half)) return Promise.reject(new Error('Which half-year is this?'));
    var y = half.slice(0, 4), first = half.slice(5) === '1', d = { from: y + (first ? '-01' : '-07'), to: y + (first ? '-06' : '-12') }, b = boxes || {};
    ['well', 'hard', 'ask'].forEach(function (k) { if (b[k] !== undefined) d[k] = String(b[k]).slice(0, 600); });
    if (b.fuel !== undefined) { var f = String(b.fuel).trim() === '' ? NaN : Number(b.fuel); d.fuel = f >= 0 && isFinite(f) ? f : { __del: true }; }
    return careOps([{ how: 'set', merge: true, path: 'careStats/council-' + half, data: d }]);
  }
  /** One care record as the database has it now (never this device's copy); demo: this browser's. */
  function careFresh(path) { var b = path.split('/'); return LIVE ? Live.careGet(path, true) : Promise.resolve(copy(get(b[0], b[1]))); }
  function careTallyMark(t) { var n = (t && t.n) || {}; return ((t && t.v) || '') + ':' + Object.keys(n).reduce(function (a, k) { return a + (n[k] || 0); }, 0); }
  /** Count again (pastors and the coordinator; docs/PASTORAL-VISITS-PLAN.md section 6): a month's counts worked out afresh from its visits
   *  (Visits.recount), mistakes left out, and each household's last visit with them. Writes nothing: resolves what it found, for the screen
   *  to show, then careRecountSave(found) writes it and careRecountUndo(found) puts it back.
   *  Reads: the month's visits once and the two counts; and, only for a household whose last visit was a mistake, that household's visits.
   *  { ym, v, visits, n, by, was: { n, by }, set, drop, back: { key: day or '' }, seen, same: nothing to change, none: no visits to count } */
  function careRecount(ym) {
    if (blocked()) return Promise.reject(new Error('view only'));
    if (!Visits.team(careWho())) { var no = new Error('permission-denied'); no.code = 'permission-denied'; return Promise.reject(no); }
    if (LIVE && offline()) return Promise.reject(careLookFailed(null));
    var ask = function (w) { return LIVE ? Live.careQuery('visits', [w]) : Promise.resolve(copy(all('visits')).filter(function (v) { return w[1] === 'in' ? w[2].indexOf(v[w[0]] || v.pid) >= 0 : (v.day || '').slice(0, 7) === w[2]; })); };
    return Promise.all([ask(['ym', '==', ym]), careFresh('careTally/' + ym), careFresh('careTally/last')]).then(function (r) {
      var t = r[1] || {}, h = (r[2] || {}).h || {}, x = Visits.recount(r[0], ym, r[2], all('people'));
      return Promise.all(x.look.map(function (l) {
        return ask(['hh', 'in', l.keys.slice(0, 10)]).then(function (vs) {
          Visits.lastFix(x, h, l.key, l.keys, vs.filter(function (v) { return !v.void && v.day; }).map(function (v) { return v.day; }).sort().pop() || '');
        });
      })).then(function () {
        var flat = function (o) { return JSON.stringify(Object.keys(o || {}).filter(function (k) { return o[k]; }).sort().map(function (k) { return [k, o[k]]; })); };
        var out = { ym: ym, v: x.v, visits: x.visits, n: x.n, by: x.by, was: { n: t.n || {}, by: t.by || {} }, set: x.set, drop: x.drop, back: {}, seen: careTallyMark(r[1]), none: !x.v };
        Object.keys(x.set).concat(x.drop).forEach(function (k) { out.back[k] = h[k] || ''; });
        out.same = !Object.keys(out.back).length && flat(t.n) === flat(x.n) && flat(t.by) === flat(x.by);
        return out;
      });
    }).catch(function (x) { throw careLookFailed(x); });
  }
  /** Writes one month's counts and the households' dates in one batch. Refused with code 'moved' when a visit was counted since they were
   *  looked at (seen), so nobody's visit is lost; a household's date that has changed since (was) is left as it is. */
  function careRecountPut(ym, v, n, by, seen, days, was) {
    if (blocked()) return Promise.reject(new Error('view only'));
    if (LIVE && offline()) return Promise.reject(careLookFailed(null));
    return Promise.all([careFresh('careTally/' + ym), careFresh('careTally/last')]).catch(function (x) { throw careLookFailed(x); }).then(function (r) {
      if (careTallyMark(r[0]) !== seen) { var e = new Error('moved'); e.code = 'moved'; throw e; }
      var ops = [{ how: 'set', path: 'careTally/' + ym, data: { v: v, n: copy(n), by: copy(by) } }], h = (r[1] || {}).h || {}, d = {}, any = false;
      Object.keys(days).forEach(function (k) { if ((h[k] || '') === (was[k] || '')) { d[k] = days[k] || { __del: true }; any = true; } });
      if (any) ops.push(r[1] ? { how: 'update', path: 'careTally/last', data: Object.keys(d).reduce(function (o, k) { o['h.' + k] = d[k]; return o; }, { v: v }) }
        : { how: 'set', path: 'careTally/last', data: { v: v, h: Object.keys(d).reduce(function (o, k) { if (days[k]) o[k] = days[k]; return o; }, {}) } });
      return careOps(ops);
    }).then(function () { audit('Pastoral care: a month’s counts were worked out again', 'care'); });
  }
  function careRecountDays(x) { var d = {}; x.drop.forEach(function (k) { d[k] = ''; }); Object.keys(x.set).forEach(function (k) { d[k] = x.set[k]; }); return d; }
  function careRecountSave(x) { return careRecountPut(x.ym, x.v, x.n, x.by, x.seen, careRecountDays(x), x.back); }
  function careRecountUndo(x) { return careRecountPut(x.ym, x.v, x.was.n, x.was.by, careTallyMark({ v: x.v, n: x.n }), x.back, careRecountDays(x)); }
  /** A saved place. With an id (renaming, or Undo after removing): the boxes passed are merged in, so those not passed (its area, its map
   *  position) are kept, and a removed place comes back. */
  function placeSave(place) { var id = place.id || uid('pl'), d = copy(place); delete d.id; return careOps([{ how: 'set', merge: !!place.id, path: 'visitPlaces/' + id, data: d }]).then(function () { return id; }); }
  /** Remove a saved place (Settings → Pastoral care). Resolves the place as it was, so Undo can put it back with the same id
   *  (placeSave): an entry or a visit that named it keeps the id. */
  function placeRemove(id) {
    var was = get('visitPlaces', id), keep = null;
    if (was) { keep = { id: id }; ['name', 'kind', 'area', 'lat', 'lng'].forEach(function (k) { if (was[k] !== undefined) keep[k] = was[k]; }); }
    return careOps([{ how: 'delete', path: 'visitPlaces/' + id }]).then(function () { return keep; });
  }
  /** The monthly return's two counts: the visits and the calls (a phone or video call) this person recorded themselves in the month
   *  (yyyy-mm, this month by default), mistakes left out. Live it asks for exactly what the rules already let them read (createdBy is
   *  them, that month) and keeps nothing; a visit still waiting on this phone counts too. Resolves { visits, calls }. */
  function careMyCounts(ym) {
    var me = careMe(); ym = ym || careToday().slice(0, 7);
    var count = function (lists) {
      var seen = {}, c = { visits: 0, calls: 0 };
      lists.forEach(function (l) { (l || []).forEach(function (v) {
        if (!v || seen[v.id] || v.void || v.createdBy !== me || v.ym !== ym) return; seen[v.id] = 1;
        if (v.kind === 'call' || v.kind === 'video') c.calls++; else c.visits++;
      }); });
      return c;
    };
    if (!me) return Promise.resolve({ visits: 0, calls: 0 });
    if (!LIVE) return Promise.resolve(count([all('visits')]));
    return Live.careQuery('visits', [['createdBy', '==', me], ['ym', '==', ym]]).then(function (vs) { return count([vs, all('visits')]); });
  }
  /** Every Care Group leader (settings/careLeads), rebuilt from all Care Groups whenever a Care Group's leaders change (Administrators
   *  and Pastors), and once a session (careTick). Church health counts anyone on it who leads none.
   *  The record must exist even when nobody leads a Care Group: the rules read it (get) for the Seriously ill list (careIll), and with no
   *  record they refuse the secretary too. "Missing" and "not arrived on this phone yet" look the same (only a pastor's phone asks for
   *  it, for Church health), so what this phone holds never decides: until this phone has written it this session (careLeadsSent), it writes it – empty or not – but only once
   *  every list has arrived (Live.loaded: all of careGroups, so an empty list is the truth, never "not loaded yet"). After that, the same
   *  list is not written again. No reads; at most one small write a session, as before at a church with leaders. */
  var careLeadsSent = null;   // the list this phone wrote this session (sorted); null: not yet (every new start of the database's lists clears it)
  function careLeadsSync() {
    if (LIVE && !Live.loaded()) return Promise.resolve(false);
    var ids = []; all('careGroups').forEach(function (g) { if (g.type !== 'life') (g.leaderIds || []).forEach(function (x) { if (ids.indexOf(x) < 0) ids.push(x); }); });
    var known = LIVE ? careLeadsSent : db.careLeads ? (db.careLeads.ids || []).slice().sort() : null, want = ids.slice(0, 200);
    if (known && JSON.stringify(known) === JSON.stringify(want.slice().sort())) return Promise.resolve(true);
    return careOps([{ how: 'set', path: 'settings/careLeads', data: { ids: want, updatedAt: now() } }]).then(function () { careLeadsSent = want.slice().sort(); return true; }, function () { return false; });
  }
  /* ---------- Find a Midweek Group (docs/GROUPS-PLAN.md step 3; decided 16 Dec 2026; firestore.rules settings lifeList, lifeAsks;
   * docs/POPIA.md "Finding a Midweek Group and asking to join") ----------
   * The list (settings/lifeList, Care.findList): every Midweek Group switched on, no members, never a home's street – kept by the apps of
   * Administrators and Pastors whenever a Midweek Group changes on their phone, and once a session (a leader's change shows then).
   * Requests to join (lifeAsks/{groupId_personId}): made by the person, told to the Office with a note in Messages, answered by the
   * group's leaders, Administrators and Pastors (Add to the group, or Not now with a kind sentence), removed 30 days after the answer.
   * The screens call these and Access.answersAsks / seesAsks / mayAskToJoin; nothing here decides who may see what – the rules do. */
  var lifeListSent = null;   // the groups this phone last wrote or found in the list this session; null: not known on this phone yet
  var LIFE_KEEP = 30 * 864e5;   // an answered request is removed 30 days after the answer
  function lifeOn() { return ((settings() || {}).modules || {}).life === true; }
  /** The list's groups ({ groupId: { name, day, time, freq, where, leaders } }), once fetched – need('lifeList') when the page opens. */
  function lifeList() {
    if (!LIVE) return Care.findList(all('careGroups'), function (id) { return get('people', id); });   // the demo: worked out from the groups, so it is there before anyone saves a group
    var l = db.lifeList; return l && l.groups ? copy(l.groups) : {};
  }
  /** Administrators and Pastors: rebuild the list from the Midweek Groups and write it only when it differs. Live: only once every list
   *  has arrived (Live.loaded – an empty list is then the truth), never while viewing as someone else or offline. What is there is known
   *  from the page's own copy when open, otherwise from what this phone wrote this session, otherwise read once (one read a session). */
  function syncLifeList() {
    if (!(isAdmin() || isPastor()) || !lifeOn() || (LIVE && (!Live.loaded() || offline()))) return Promise.resolve(false);
    var have = LIVE && Live.needed('lifeList') && db.lifeList ? Promise.resolve(db.lifeList.groups || {})
      : lifeListSent ? Promise.resolve(lifeListSent)
      : !LIVE ? Promise.resolve(db.lifeList ? db.lifeList.groups || {} : null)
      : Live.careGet('settings/lifeList').then(function (r) { return r ? r.groups || {} : null; }, function () { return null; });
    return have.then(function (was) {
      var want = Care.findList(all('careGroups'), function (id) { return get('people', id); });   // after the read: the newest groups have had time to arrive
      if (was && same(was, want)) { lifeListSent = want; return true; }
      return careOps([{ how: 'set', path: 'settings/lifeList', data: { groups: want, updatedAt: now() } }]).then(function () { lifeListSent = want; return true; }, function () { return false; });
    });
  }
  function lifeAskId(gid, pid) { return gid + '_' + pid; }
  /** The church's own name for someone asking to join: their record (people), or every adult's name (pickNames, on a leader's phone);
   *  the name their own app sent only when this phone holds neither. */
  function lifeName(a) {
    var p = get('people', a.personId) || get('pickNames', a.personId);
    var n = p ? Msg.nameOf(p) : ''; return n || String(a.name || '');
  }
  /** Ask to join a group in the list (the person themself; on a shared sign-in, the one using the app). note: a short note to the leaders.
   *  Refused kindly for someone under 18, a group not in the list, or a request already waiting. An answered one is replaced. */
  function lifeAsk(gid, note) {
    if (blocked()) return Promise.reject(new Error('view only'));
    var me = careMe(), p = get('people', me), g = lifeList()[gid];
    if (!me || !p) return Promise.reject(new Error('Please sign in first.'));
    if (!Access.mayAskToJoin(p, careToday())) return Promise.reject(new Error('Please ask a parent or the church office to help you join a group.'));
    if (!g) return Promise.reject(new Error('This group isn’t taking new people just now.'));
    var id = lifeAskId(gid, me), was = get('lifeAsks', id);
    if (was && was.status === 'asked') return Promise.reject(new Error('You have already asked to join this group.'));
    var name = Msg.nameOf(p), rec = { groupId: gid, personId: me, name: name.slice(0, 100), note: String(note || '').trim().slice(0, 300), status: 'asked', createdAt: now() };
    var clear = was ? careOps([{ how: 'delete', path: 'lifeAsks/' + id }]) : Promise.resolve();   // an answered request makes way for the new one
    return clear.then(function () { return careOps([{ how: 'set', path: 'lifeAsks/' + id, data: rec }]); }).then(function () {
      if (!LIVE) { var a = copy(rec); a.id = id; db.lifeAsks = all('lifeAsks').filter(function (x) { return x.id !== id; }).concat([a]); save(); changed(); }
      audit('Asked to join the midweek group ' + g.name, 'lifeAsks/' + id);
      // the Office (Administrators and Pastors) sees it in Messages: their phones work the note out from the request (js/notes.js);
      // nothing is written to Messages (one shape for notes, step 2b)
      return id;
    });
  }
  /** Withdraw one's own request (the asker). */
  function lifeAskWithdraw(gid) {
    if (blocked()) return Promise.reject(new Error('view only'));
    var id = lifeAskId(gid, careMe());
    return careOps([{ how: 'delete', path: 'lifeAsks/' + id }]).then(function () { if (!LIVE) { db.lifeAsks = all('lifeAsks').filter(function (x) { return x.id !== id; }); save(); changed(); } });
  }
  /** Answer a request (the group's leaders, Administrators and Pastors): 'added' puts the person in the group and marks the request in one
   *  write, with the power a leader already has; 'notnow' sends a kind sentence back (reply). */
  function lifeAnswer(id, status, reply) {
    if (blocked()) return Promise.reject(new Error('view only'));
    var a = get('lifeAsks', id), g = a && get('lifeGroups', a.groupId), me = careMe();
    if (!a || !g) return Promise.reject(new Error('This request is no longer there.'));
    if (['added', 'notnow'].indexOf(status) < 0) return Promise.reject(new Error('Choose Add to the group or Not now.'));
    if (!Access.answersAsks({ kind: isAdmin() ? 'admin' : isPastor() ? 'pastor' : 'member', ids: myIds() }, g)) return Promise.reject(new Error('Only the group’s leaders, an Administrator or a Pastor can answer this.'));
    var mark = { status: status, reply: String(reply || '').trim().slice(0, 300), by: me, updatedAt: now() }, ops = [{ how: 'update', path: 'lifeAsks/' + id, data: mark }], after = null;
    if (status === 'added' && (g.memberIds || []).indexOf(a.personId) < 0) {
      // Who is added is checked against the church's own records, never only the name the asker's app sent (Architect's read of PR 590, fix 1)
      var p = get('people', a.personId), mgr = isAdmin() || isPastor();
      if (p && Access.under18(p, careToday())) return Promise.reject(new Error('Please ask the church office to add this person.'));
      if (LIVE && !mgr) {   // a leader's phone: every adult's name (pickNames), kept by Administrators and Pastors
        if (!all('pickNames').length) return Promise.reject(new Error('The church’s list of names hasn’t arrived yet. Please try again in a moment.'));
        if (!get('pickNames', a.personId)) return Promise.reject(new Error('Please ask the church office to add this person.'));
      }
      after = copy(g); after.memberIds = (after.memberIds || []).concat([a.personId]); after.names = Object.assign({}, after.names || {}); after.names[a.personId] = lifeName(a);
      after.updatedAt = now();
      ops.unshift({ how: 'update', path: 'careGroups/' + g.id, data: { memberIds: after.memberIds, names: after.names, updatedAt: after.updatedAt } });
    }
    return careOps(ops).then(function () {
      if (!LIVE) { Object.assign(a, mark); save(); changed(); }
      else if (after) Live.careDirectory(g, after);   // as any change to a group does: its people's directory entries (where this phone may)
      if (after && (isAdmin() || isPastor())) setTimeout(syncLifeList, 0);
      audit((status === 'added' ? 'Added someone to the midweek group ' : 'Answered “not now” to someone asking to join the midweek group ') + (g.name || ''), 'lifeAsks/' + id);
    });
  }
  /** Requests the screens may show: the ones this phone holds (the rules decide which those are), each with whether it may be answered here. */
  function lifeAsks() {
    var w = { kind: isAdmin() ? 'admin' : isPastor() ? 'pastor' : 'member', ids: myIds() };
    return all('lifeAsks').map(function (a) { var o = copy(a); o.name = lifeName(a); o.canAnswer = Access.answersAsks(w, get('lifeGroups', a.groupId)); return o; });
  }
  /** Nothing left behind: the requests this phone holds for a deleted Midweek Group, or of a person whose information is deleted on
   *  request (purge). Administrators and Pastors (they hold every request and the rules let them delete any). Quiet. */
  function lifeAsksDrop(keep) {
    if (blocked() || !(isAdmin() || isPastor())) return Promise.resolve();
    var gone = all('lifeAsks').filter(function (a) { return !keep(a); });
    if (!gone.length) return Promise.resolve();
    return careOps(gone.map(function (a) { return { how: 'delete', path: 'lifeAsks/' + a.id }; })).catch(function (e) { console.warn('lifeAsks', e && (e.code || e.message)); });
  }
  /** Answered requests older than 30 days are removed by whoever may (the asker, the leaders, the office). Quiet; once a session.
   *  Administrators and Pastors also remove a request whose group no longer exists – checked with the database first, never only from this
   *  phone's copy, which may be older than a group made since. */
  var lifeTidied = false;
  function lifeTidy() {
    if (lifeTidied || blocked() || (LIVE && (!Live.loaded() || offline()))) return Promise.resolve();
    lifeTidied = true;
    var cut = new Date(Date.now() - LIFE_KEEP).toISOString().slice(0, 16).replace('T', ' '), w = { kind: isAdmin() ? 'admin' : isPastor() ? 'pastor' : 'member', ids: myIds() };
    var mgr = w.kind === 'admin' || w.kind === 'pastor', lost = {};
    var old = all('lifeAsks').filter(function (a) {
      if (mgr && !get('lifeGroups', a.groupId)) { lost[a.groupId] = 1; return false; }
      return a.status !== 'asked' && String(a.updatedAt || '') !== '' && String(a.updatedAt) < cut && (w.ids.indexOf(a.personId) >= 0 || Access.answersAsks(w, get('lifeGroups', a.groupId)));
    });
    var gids = Object.keys(lost);
    var gone = !gids.length ? Promise.resolve([]) : !LIVE ? Promise.resolve(gids)
      : Promise.all(gids.map(function (gid) { return Live.careGet('careGroups/' + gid, true).then(function (r) { return r ? null : gid; }, function () { return null; }); }))
        .then(function (l) { return l.filter(Boolean); });
    return gone.then(function (l) {
      old = old.concat(all('lifeAsks').filter(function (a) { return l.indexOf(a.groupId) >= 0; }));   // its group has gone: nobody could answer it
      if (!old.length) return;
      return careOps(old.map(function (a) { return { how: 'delete', path: 'lifeAsks/' + a.id }; })).then(function () {
        if (!LIVE) { var ids = old.map(function (a) { return a.id; }); db.lifeAsks = all('lifeAsks').filter(function (x) { return ids.indexOf(x.id) < 0; }); save(); changed(); }
      }, function () { lifeTidied = false; });
    });
  }
  /** Once a session, a pastor's or the coordinator's app (careTick): the Seriously ill list's small records (careIll, read once) compared
   *  with the open entries this phone holds; where one is missing, different or left over, the entry is saved again with its record (and
   *  its timetable; nothing else changes but _at). Quiet. It puts right entries saved before D3, and anything that ever drifts. */
  function careIllSync() {
    var six = function (r) { return r ? JSON.stringify([r.name, r.level, r.where, r.place, r.since, r.last]) : ''; };
    var have = LIVE ? Live.careQuery('careIll', []).catch(function () { return null; }) : Promise.resolve(all('careIll'));
    return have.then(function (list) {
      if (!list) return;
      var by = {}; list.forEach(function (r) { by[r.id] = r; });
      return Promise.all(all('care').filter(function (e) { return e.open === true && six(Visits.illRecord(e)) !== six(by[e.id]); }).map(function (e) {
        return careOps([{ how: 'update', path: 'care/' + e.id, data: {} }, careDueOp(e), careIllOp(e)]).catch(function () {});
      }));
    });
  }
  /** The concern contacts (Administrators): the list and its check date together; then everyone on the old and new lists is told –
   *  someone taken off once, about their own removal (Visits.concernNotices). */
  function careConcernSave(ids) {
    var st = settings() || {}, before = (st.careConcernIds || []).slice(), list = (ids || []).slice(0, 5), on = Number(careToday().replace(/-/g, ''));
    var t = Date.now(), ops = [{ how: 'update', path: 'settings/church', data: { careConcernIds: list, careConcernOk: { on: on, by: careMe() } } }]
      .concat(Visits.concernNotices(before, list).map(function (x) { return careNote('pc_clist_' + x.kind + '_' + t + '_' + x.person, 'clist', x.person); }));
    return careOps(ops).then(function () { audit('Pastoral care: the concern contacts were changed', 'settings'); });   // one write: no notice can be lost
  }
  /** "This list is right" (Administrators): the yearly check is done. */
  function careConcernOk() { return careOps([{ how: 'update', path: 'settings/church', data: { careConcernOk: { on: Number(careToday().replace(/-/g, '')), by: careMe() } } }]).then(function () { audit('Pastoral care: the concern contacts were checked', 'settings'); }); }
  /** One person's care timeline, when their Care tab is opened: the latest `months` months of visits (3 by default) and the notes this
   *  person may read – each list asked for as the rules can prove it. Resolves { visits, notes }. Opening it is written to the audit log. */
  function careOpen(pid, months) {
    var w = careWho(), e = get('care', pid), me = careMe(), yms = [], d = new Date();
    for (var i = 0; i < (months || 3); i++) { yms.push(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1)).toISOString().slice(0, 7)); }
    audit('Pastoral care: opened a care record', 'care');
    if (!LIVE) {
      var vs = all('visits').filter(function (v) { return v.pid === pid && Visits.canSeeVisit(w, v, e); });
      return Promise.resolve({ visits: vs, notes: all('visitNotes').filter(function (n) { return n.pid === pid && Visits.canReadNote(w, n, e); }) });
    }
    var team = Visits.team(w), named = Visits.named(w, e), leads = e && Visits.leads(w, e.forGroup);
    // On the Seriously ill list: the secretary and every leader hold its small record (careIll), not the entry; they still read the visits
    // made while the person is on the list, as before (the owner's decision, 12 Dec 2026)
    var listed = (e && e.forList) || !!get('careIll', pid);
    var vq = team || named ? [['pid', '==', pid], ['ym', 'in', yms]] : leads ? [['gid', '==', e.forGroup], ['pid', '==', pid], ['ym', 'in', yms]] : listed ? [['ill', '==', true], ['pid', '==', pid], ['ym', 'in', yms]] : null;
    var nqs = [];
    if (w.pastor) nqs.push([['pid', '==', pid], ['about', '==', '']]);
    else {
      if (Visits.coord(w) || named) nqs.push([['pid', '==', pid], ['about', '==', ''], ['privacy', '==', 1]]);
      if (leads) nqs.push([['gid', '==', e.forGroup], ['pid', '==', pid], ['about', '==', ''], ['writerRole', '==', 'other'], ['privacy', 'in', [1, 2]]]);
      nqs.push([['createdBy', '==', me], ['pid', '==', pid], ['about', '==', '']]);
    }
    // One's own concern about a minister: asked for apart, as the rules can prove only a list that says which kind of note it is
    nqs.push([['createdBy', '==', me], ['pid', '==', pid], ['about', '==', 'minister']]);
    var safe = function (p) { return p.catch(function () { return []; }); };
    return Promise.all([vq ? safe(Live.careQuery('visits', vq)) : Promise.resolve([]), Promise.all(nqs.map(function (q) { return safe(Live.careQuery('visitNotes', q)); }))]).then(function (r) {
      var seen = {}, notes = [];
      r[1].forEach(function (l) { l.forEach(function (n) { if (!seen[n.id]) { seen[n.id] = 1; notes.push(n); } }); });
      return { visits: r[0], notes: notes };
    });
  }
  /** One record fetched when opened (a need a helper was told about, a concern about a minister for a concern contact). */
  function careGet(path) {
    if (!LIVE) { var b = path.split('/'), r = get(b[0], b[1]); return Promise.resolve(r ? copy(r) : null); }
    if (/^visitNotes\//.test(path) && !/_m$/.test(path)) audit('Pastoral care: opened a private note', 'care');   // a concern about a minister: its flag's doneAt and doneBy are its record
    return Live.careGet(path).catch(function () { return null; });
  }
  /** With the roster timer (js/mod-rosters.js): this person's own timetable and the church's (the team), kept right – written only when a
   *  fingerprint on this device differs – and today's reminders to themselves in Messages (no words). Quiet: nothing is shown if refused. */
  var careTickedFp = {};
  function careTick(lang) {
    var st = settings() || {}, me = careMe(), today = careToday(), church = null;
    if (!me || (st.modules || {}).visits !== true || previewRole || (LIVE && offline())) return Promise.resolve();
    var w = careWho(), visitor = ((st.carers || {}).visits || []).some(function (x) { return w.ids.indexOf(x) >= 0; });
    var own = Visits.ownSchedule(me, { visitor: visitor, team: get('careTeam', me) }, today), jobs = [];
    var keep = function (path, t) { var fp = JSON.stringify(t); if (careTickedFp[path] === fp) return; careTickedFp[path] = fp; jobs.push(careOps([{ how: 'set', path: path, data: t }]).catch(function () { delete careTickedFp[path]; })); };
    if (own.items.length) keep('careDue/u_' + me, own);
    if (w.pastor && !careTickedFp.leads) { careTickedFp.leads = 1; jobs.push(careLeadsSync().then(function (ok) { if (!ok) delete careTickedFp.leads; })); }   // once a session: every Care Group leader, in case it drifted or was never written (tried again next time if not done)
    if (Visits.team(w) && !careTickedFp.ill) { careTickedFp.ill = 1; jobs.push(careIllSync()); }   // once a session: the Seriously ill list's small records
    if (w.pastor && !careTickedFp.two) {   // once a session: a second adult for every open entry of an under-18 (decision 23)
      careTickedFp.two = 1;
      all('care').filter(function (e) { return e.open && e.two !== true && Visits.under18(get('people', e.id), today); }).forEach(function (e) { jobs.push(careSave(e.id, { two: true }, 'second adult').catch(function () {})); });
    }
    if (Visits.team(w)) {
      var pastors = all('people').filter(function (p) { return p.appRole === 'pastor' && p.active !== false; }).map(function (p) { return p.id; });
      // settings.ministers holds { id, name } (kept by Administrators' apps): only the ids go on a timetable (the rules refuse anything else)
      var mins = (st.ministers || []).map(function (m) { return m && typeof m === 'object' ? m.id : m; }).filter(Boolean);
      church = Visits.churchSchedule(st, today, { pastorIds: pastors, ministerIds: mins.length ? mins : pastors });
      keep('careDue/_church', church);
    }
    var tables = [own].concat(all('care').filter(function (e) { return e.open; }).map(function (e) { return Visits.schedule(e, st, careCtx(e)); }));
    // Pastoral care reminders by email (careRemindOn; robot/care-reminders.js): the robot's copy of this person's address, and – on an app
    // that may keep other people's (Administrators, Pastors, Roster coordinators; never on a shared computer) – the copies of everyone the
    // timetables it can work out name, and of whoever is told about a concern or a referral. Each written only when it differs from what
    // this device last wrote (syncRemindCopy); someone who has left or died never gets one (Remind.copyFor).
    if (st.careRemindOn === true) {
      syncRemindCopy(me, lang === undefined ? undefined : String(lang || '').slice(0, 10));
      if (remindOffice() && !(LIVE && Live.sharedComputer())) {
        var named = {}, mark = function (p) { if (p && typeof p === 'string') named[p] = 1; };
        tables.concat(church ? [church] : []).forEach(function (t) { ((t && t.to) || []).forEach(mark); });
        ['concern', 'minister', 'ref'].forEach(function (k) { Visits.flagTo(k, st).forEach(mark); });
        Object.keys(named).forEach(function (pid) { if (myIds().indexOf(pid) < 0) syncRemindCopy(pid); });
      }
    }
    var have = {}; all('messages').forEach(function (m) { have[m.id] = 1; });
    Visits.remindersFor(me, tables, today).forEach(function (r) { if (!have[r.id]) jobs.push(careOps([careNote(r.id, r.care, me)]).catch(function () {})); });
    var admin = LIVE ? (Live.session() || {}).role === 'admin' : (user || {}).appRole === 'admin';
    var cc = (w.pastor || admin) ? Visits.concernCheckDue(st.careConcernOk, st.careConcernIds, Date.now()) : '';
    if (cc && !have['pc_ccheck_' + cc + '_' + me]) jobs.push(careOps([careNote('pc_ccheck_' + cc + '_' + me, 'ccheck', me)]).catch(function () {}));
    return Promise.all(jobs);
  }
  /** Once a day, by a pastor's or the coordinator's app: what is past its date is deleted (plan section 10; POPIA "Pastoral care and
   *  visits"), and how many goes in the audit log (counts only). Asked for so that each list reads only what may be past its date:
   *  entries closed before the cut-off and refused ones; visits made in or before the cut-off's month (those of someone never listed);
   *  referrals sent before it. An entry past its date goes with its visits, their notes and flags, its needs and referrals (asked for by
   *  person), the entry last; a held one keeps everything. Returns after 12 months; the monthly summary with names (careMonth) and the
   *  round (careRounds) after visitsKeep months, by month. A concern contact's app does the same for concerns about a minister dealt with. */
  var careSweptOn = '';
  function careSweep() {
    var st = settings() || {}, today = careToday(), w = careWho(), team = Visits.team(w), cc = Visits.concernContact(w);
    if (careSweptOn === today || !(team || cc) || (st.modules || {}).visits !== true || previewRole || (LIVE && offline())) return Promise.resolve();
    careSweptOn = today;
    var keep = Math.min(60, Math.max(6, st.visitsKeep || 60)), cut = Visits.cutoffs(today, keep), cutMs = Date.parse(cut.closed + 'T00:00:00Z');
    var day = function (x) { var ms = Visits.tsMs(x); return ms ? new Date(ms).toISOString() : x; };   // a database time as text, for js/visits.js
    var q = function (c, w2) {
      if (LIVE) return Live.careQuery(c, w2).catch(function () { return []; });
      var val = function (r, f) { var x = f === '__name__' ? r.id : r[f]; return typeof x === 'string' && /^\d{4}-\d\d-\d\dT/.test(x) ? Date.parse(x) : Visits.tsMs(x) || x; };
      var lim = function (v) { return v && v.__ms !== undefined ? v.__ms : v; };
      return Promise.resolve(all(c).filter(function (r) {
        return w2.every(function (x) { var v = val(r, x[0]), l = lim(x[2]); return x[1] === '==' ? v === l : x[1] === 'in' ? l.indexOf(v) >= 0 : x[1] === '<' ? v !== undefined && v < l : x[1] === '<=' ? v !== undefined && v <= l : true; });
      }));
    };
    var gone = function (path) { return careOps([{ how: 'delete', path: path }]).then(function () { return 1; }, function () { return 0; }); };   // one at a time: a missing record stops nothing else
    var count = function (l) { return l.reduce(function (a, b) { return a + b; }, 0); };
    if (!team) {   // a concern contact (not a pastor): concerns about a minister, dealt with and past the cut-off
      return q('careFlags', [['kind', '==', 'minister'], ['open', '==', false]]).then(function (fl) {
        return Promise.all(fl.filter(function (f) { return String(day(f.at) || '').slice(0, 10) < cut.closed; }).map(function (f) { return gone('careFlags/' + f.id); }));
      }).then(count);
    }
    return Promise.all([q('care', [['closedAt', '<', { __ms: cutMs }]]), q('care', [['closedWhy', '==', 'declined']]), q('visits', [['ym', '<=', cut.ym]]),
      q('careRefs', [['at', '<', { __ms: cutMs }]])]).then(function (r) {
      var known = {}; all('care').concat(r[0], r[1]).forEach(function (e) { var o = copy(e); o.closedAt = day(e.closedAt); known[e.id] = o; });
      var sw = Visits.sweep(Object.keys(known).map(function (k) { return known[k]; }), r[2].map(function (v) { var o = copy(v); o.createdAt = day(v.createdAt) || v.day; return o; }), today, keep,
        r[3].map(function (x) { var o = copy(x); o.at = day(x.at); return o; }));
      // A visit first (the rules keep its notes until it is gone), then its notes and its flag – each on its own, a missing one ignored
      var visitGone = function (vid) { return gone('visits/' + vid).then(function (ok) { return ok ? Promise.all(['visitNotes/' + vid, 'visitNotes/' + vid + '_c', 'visitNotes/' + vid + '_m', 'careFlags/' + vid].map(gone)).then(function () { return 1; }) : 0; }); };
      var refGone = function (id) { return gone('careRefs/' + id).then(function (ok) { if (ok) gone('careFlags/' + id); return ok; }); };
      var person = function (pid) {
        return Promise.all([q('visits', [['pid', '==', pid]]), q('careNeeds', [['pid', '==', pid]]), q('careRefs', [['pid', '==', pid]])]).then(function (x) {
          return Promise.all(x[0].map(function (v) { return visitGone(v.id); }).concat(x[1].map(function (n) { return gone('careNeeds/' + n.id); }), x[2].map(function (f) { return refGone(f.id); })));
        }).then(function (n) { return gone('care/' + pid).then(function (ok) { return { visits: count(n), entry: ok }; }); });   // the entry last
      };
      var months = function (c, ym) { return q(c, [['__name__', '<', ym]]).then(function (l) { return Promise.all(l.map(function (x) { return gone(c + '/' + x.id); })); }).then(count); };
      return Promise.all([Promise.all(sw.care.map(person)), Promise.all(sw.visits.map(visitGone)).then(count), Promise.all(sw.refs.map(refGone)).then(count),
        months('careReturns', cut.returnsYm), months('careMonth', cut.monthYm), months('careRounds', cut.monthYm)]).then(function (x) {
        var entries = x[0].filter(function (y) { return y.entry; }).length, visits = count(x[0].map(function (y) { return y.visits; })) + x[1];
        var n = entries + visits + x[2] + x[3] + x[4] + x[5];
        if (n) audit('Pastoral care: past their date, deleted: ' + entries + ' entries, ' + visits + ' visits, ' + x[2] + ' referrals, ' + (x[3] + x[4] + x[5]) + ' monthly records', 'care');
        return n;
      });
    });
  }
  /* ---------- The prayer circle through Church & Trellis's office (docs/architecture/handover/prayer-cards-office-design.md; built in step
   * prayer-cards-office-data, no screens yet – what the screens may call: docs/architecture/handover/prayer-cards-office-screens-sonnet.md).
   * Nothing here talks to the office while Coffee.CIRCLE_LIVE is false (decision D12) – its Firebase app is never made. The history of the
   * church's own cards does not wait for that switch (step prayer-cards-history-data, 23 Dec 2026): every card is kept from now on – cardSave, cardCatchUp.
   * In the church's own database – two records of their own, written under the settings rule (prayerCards by who may send the
   * card – cardMay; circle by an Administrator's app), and read only by the up-to-date app (older copies listen to settings/church alone):
   *   settings/prayerCards  { key: the fetch key (32 random characters, made once, never changed), ownerId: who first sent the card,
   *                           cards: { 'yyyy-mm-dd': { place, points, discreet, needsHelp, hadPhoto, by } } – the history, kept for ever:
   *                           an earlier entry is never changed (two saves on one day: the later one is that day's), no old photos (D2);
   *                           by is '' when nobody knows who wrote the card (it was caught up); review (cardReviewSave: { at, by, points: [{ state, thanks, share, sent }] }) stays when its day is saved again,
   *                           sent: { v, sig, at, by, out, vs, vn } – the card last sent (sig: Coffee.cardSig); vs: the day of every card ever sent, vn: of those
   *                           that went with the church's name (the newest 40 of each), updatedAt }
   *   settings/circle       { weeks, need, count, madeAt, sig, triedOn, tOn } – the church's copy of its record in the office (Coffee.circleCopy); tOn: the last day
   *                           an app that knows about answers looked
   *   settings/circleThanks { items, tsig, madeAt } – the answers to prayer other churches shared with this one (Coffee.thanksCopy); settings/church.thanksAt = its tsig
   *   settings/church.circleAt = the copy's stamp (Coffee.circleStamp: its date and its fingerprint) – everyone already has settings/church, so a phone reads settings/circle only when it moved.
   * In the office (js/office.js, office/firestore.rules): churches/{projectId}, cards/{projectId}, cardChecks/{projectId}, turns/{key}, thanks/{projectId}_{day}_{i}.
   * Only the apps of Administrators and of Pastors who may send the card ever talk to the office; members' phones never do. */
  function circleOn() { return typeof Coffee !== 'undefined' && Coffee.CIRCLE_LIVE === true; }
  function pcDay() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function pcFail(code) { var e = new Error(code); e.code = code; return Promise.reject(e); }
  /**
   * Who may send the church's prayer card, take it out and put it back: 'support.manage' in js/access.js (Administrators, and Pastors with the
   * "settings" tick – the same as Hub.can on the page), never while viewing as someone else. The office itself takes one Google account per church.
   */
  function cardMay() {
    if (previewRole || !user) return false;
    return Access.allows('support.manage', { kind: isAdmin() ? 'admin' : isPastor() ? 'pastor' : 'member', ticks: isPastor() ? Access.pastorTicks(db.settings, user.id) : [] }) === true;
  }
  function officeUp() { return typeof OfficeLink !== 'undefined' && OfficeLink.ready(); }
  /**
   * Signs this device out of the office (the prayer circle's own Google sign-in, which Google keeps on the device), so that the next person
   * here can never send as the last one. Called wherever the church's session on this device ends or what is kept here is cleared: signing
   * out, wipe (someone else signs in; access taken away), the shared-computer tick, the automatic sign-outs, another person on a shared
   * sign-in, and the deletion of one's own information. While CIRCLE_LIVE and OfficeReport.LIVE are both false it does nothing – the second app is never made.
   */
  function officeOut() { if ((circleOn() || regOn()) && typeof OfficeLink !== 'undefined') OfficeLink.signOut(); }
  var pcHistory = null, pcGen = 0, pcSaves = 0, pcCaught = false, pcLine = Promise.resolve(), pcReads = 0, reviewTried = '', pcStatus = null, circleCopyNow = null, circleAsked = '', circleTried = '';
  var thanksLine = Promise.resolve(), thanksLooking = null, thanksLooked = false, thanksFixed = false, thanksMem = {}, circleThanksNow = null, thanksAsked = '';
  /** A new sign-in or person: nothing of the last one's is kept. */
  function circleForget() { reportTried = ''; pcHistory = null; pcGen++; pcCaught = false; reviewTried = ''; pcStatus = null; circleCopyNow = null; circleAsked = ''; circleTried = ''; thanksLooking = null; thanksLooked = false; thanksFixed = false; thanksMem = {}; circleThanksNow = null; thanksAsked = ''; }
  function pcCountry() { var st = db.settings || {}; return typeof Countries !== 'undefined' ? Countries.church(st) : { code: st.country || '', name: '', continent: '' }; }
  /** The church's prayer card exactly as it would go to other churches (Coffee.publicCard) – what the page shows before Send. */
  function cardPublic() {
    var st = db.settings || {}, card = st.prayerCard || {}, c = pcCountry();
    var where = typeof ChurchPlace !== 'undefined' ? ChurchPlace.shared(st, Coffee.isDiscreet(card, c.code)) : null;
    return Coffee.publicCard(card, { id: LIVE ? cfg.projectId || '' : 'demo-self', name: st.churchName, town: '', country: c.code, countryName: c.name, continent: c.continent, where: where });
  }
  /** What registering the church with the office sends (task 062: shown to the person first). contactEmail: the office address unless given. */
  function cardRegistration(contactEmail) {
    var st = db.settings || {};
    return { projectId: LIVE ? cfg.projectId || '' : '', name: String(st.churchName || '').trim(), country: pcCountry().name || String(st.country || ''), contactEmail: contactEmail || '' };
  }
  function cardHistoryGet(fresh) {
    if (!LIVE) return Promise.resolve(copy(db.prayerCards || {}));
    if (pcHistory && !fresh) return Promise.resolve(copy(pcHistory));
    var gen = pcGen;
    return Live.careGet('settings/prayerCards', true).then(function (r) { if (r) delete r.id; if (gen === pcGen) { pcHistory = r || {}; pcReads++; reviewKeep(); } return copy(r || {}); });
  }
  /** Maps are merged box by box and everything else is replaced, as the database does with a merge – so the copy here never differs from it. */
  function pcMerge(was, add) {
    var map = function (x) { return !!x && typeof x === 'object' && !Array.isArray(x); }, out = Object.assign({}, map(was) ? was : {});
    Object.keys(add).forEach(function (k) { out[k] = map(add[k]) ? pcMerge(out[k], add[k]) : add[k]; });
    return out;
  }
  function pcWrite(patch) {
    var gen = pcGen;
    return careOps([{ how: 'set', merge: true, path: 'settings/prayerCards', data: Object.assign({}, patch, { updatedAt: now() }) }]).then(function () {
      if (LIVE && gen === pcGen) { pcHistory = pcMerge(pcHistory, copy(patch)); reviewKeep(); }
    });
  }
  /** One job on the history at a time, in the order asked for; a job that fails never stops the next. */
  function pcNext(job) { var p = pcLine.then(job); pcLine = p.catch(function () {}); return p; }
  /** A card as the history keeps it: { entry: its words, whether there was a photo, who wrote it ('' = not known), on: the day it says it was saved or '' }. */
  function pcEntry(card, by) {
    card = card || {};
    return { on: /^\d{4}-\d{2}-\d{2}$/.test(card.updated || '') ? card.updated : '',
      entry: { place: String(card.place || '').trim().slice(0, 120), points: Coffee.points(card.points), discreet: Coffee.isDiscreet(card, pcCountry().code), needsHelp: !!card.needsHelp, hadPhoto: !!card.photo, by: by || '' } };
  }
  function pcNewest(cards) { return Object.keys(cards).sort().pop() || ''; }
  /** Do two entries say the same? (Who wrote it and the review don't count.) */
  function pcSame(a, b) {
    var strip = function (x) { var o = Object.assign({}, x); delete o.by; delete o.review; return o; };
    return !!a && same(strip(a), strip(b));
  }
  /**
   * The day under which a card that was never recorded is added ('' = it needs no adding: it is the newest entry, or it is dated before the
   * newest and its words are there already). Its own date – but an entry of an earlier day is never written over, so when that date is taken
   * or passed, the first free day after the newest entry (today at the latest: then it is today's entry, as with two saves on one day).
   */
  function pcLostDay(cards, x) {
    var newest = pcNewest(cards), today = pcDay(), on = x.on > today ? today : x.on;
    if (pcSame(cards[newest], x.entry)) return '';
    if (on > newest) return on;
    if (!newest) return LeaveCore.iso(LeaveCore.addDays(LeaveCore.parse(today), -1));   // no date at all: before today
    if (on < newest && Object.keys(cards).some(function (d) { return pcSame(cards[d], x.entry); })) return '';
    return newest >= today ? newest : LeaveCore.iso(LeaveCore.addDays(LeaveCore.parse(newest), 1));
  }
  /**
   * Saves the church's prayer card – the one way to save it (Save, Keep us hidden, a photo added or removed; "Keep it as it is" only moves
   * its date and is not a save). card: the whole of settings.prayerCard as it should be. The card is saved at once, as any setting. Then, in
   * one write to the history: the card it replaced, if that has prayer points and was never recorded (under its own date; by '', since
   * somebody else may have written it), and the new card, under today. → Promise of the day the new card was added under, or '' (nothing
   * new to keep, not allowed, or the history could not be written). It never rejects: a history that fails never stops or undoes the save.
   */
  function cardSave(card, auditText) {
    if (blocked()) return Promise.resolve('');
    var was = pcEntry((db.settings || {}).prayerCard), next = pcEntry(card, careMe()), gen = pcGen;
    setSettings({ prayerCard: card }, auditText);
    if (!cardMay()) return Promise.resolve('');
    pcSaves++;
    return pcNext(function () {
      return cardHistoryGet(true).then(function (h) {   // as it is now: another device may have added its card
        if (gen !== pcGen) return '';
        var cards = h.cards || {}, add = {}, day = '';
        if (was.entry.points.length) { var d = pcLostDay(cards, was); if (d) add[d] = was.entry; }
        var all = Object.assign({}, cards, add), newest = pcNewest(all);
        if (next.entry.points.length && !pcSame(all[newest], next.entry)) { day = newest > pcDay() ? newest : pcDay(); add[day] = next.entry; }
        return Object.keys(add).length ? pcWrite({ cards: add }).then(function () { return day; }) : '';
      });
    }).catch(function (e) { console.warn('Prayer card history', e && (e.code || e.message)); return ''; });
  }
  /**
   * Catching up: someone who may change the card opened its page, and the card in use was never recorded (made before the history was kept,
   * changed on an older copy of the app, or its own history write failed): it is added, by ''. One read at most, once a session; nothing
   * offline. → Promise: the day added, or ''. Never rejects.
   */
  function cardCatchUp() {
    if (pcCaught || !db || !db.settings || !cardMay() || offline() || (LIVE && !Live.loaded())) return Promise.resolve('');
    var x = pcEntry(db.settings.prayerCard), gen = pcGen, saves = pcSaves;
    if (!x.entry.points.length) return Promise.resolve('');
    pcCaught = true;
    return pcNext(function () {
      return cardHistoryGet(true).then(function (h) {
        if (gen !== pcGen) return '';
        if (saves === pcSaves) x = pcEntry(db.settings.prayerCard);   // a newer card may have arrived from another device meanwhile; one saved here adds itself
        var day = x.entry.points.length ? pcLostDay(h.cards || {}, x) : '', add = {};
        if (!day) return '';
        add[day] = x.entry;
        return pcWrite({ cards: add }).then(function () { return day; });
      });
    }).catch(function (e) { console.warn('Prayer card history', e && (e.code || e.message)); return ''; });
  }
  /**
   * Every prayer card the church has made, newest first: [{ day, place, points, discreet, needsHelp, hadPhoto, by: a person's id or ''
   * (not known), review: null until the church looked back on it (cardReviewSave) }]. Only for who may change the card (cardMay); everyone else gets an empty
   * list, and nothing is read. Never the key. One read each time it is asked; without a connection, the copy this session already has –
   * and it rejects when there is none.
   */
  function cardHistory() {
    if (!cardMay()) return Promise.resolve([]);
    var gen = pcGen;
    return pcNext(function () { return cardHistoryGet(true).catch(function (e) { if (gen === pcGen && pcHistory) return copy(pcHistory); throw e; }); }).then(function (h) {
      if (gen !== pcGen) return [];
      var cards = h.cards || {};
      return Object.keys(cards).sort().reverse().map(function (d) {
        var c = cards[d] || {};
        return { day: d, place: c.place || '', points: (c.points || []).slice(), discreet: !!c.discreet, needsHelp: !!c.needsHelp, hadPhoto: !!c.hadPhoto, by: c.by || '', review: c.review || null };
      });
    });
  }
  /* ---------- Answers to prayer: twice a year the church looks back on its prayer points (section 11; Coffee.reviewDue decides what is asked) ----------
   * The answers are kept in the history entry they belong to and nowhere else. Who is asked is decided on each phone from what it holds:
   * the newest card's writer, the people's access, the settings. The reminder (js/notes.js cardReview) needs one thing a phone doesn't hold,
   * the history: phones of people who may change the card read it, at most once a day each, only while the round isn't done, and only while
   * Coffee.REVIEW_LIVE is on. What came out is kept on the device (REVIEW_KEY: the round, the day, open or done, the writer's id – never a prayer
   * point) and wiped with the worked-out notes (noteWipe); a shared or public computer keeps it in memory only. */
  function reviewKey() { return LIVE && noteKey() ? REVIEW_KEY + noteKey().slice(NOTE_KEY.length) : ''; }
  /** What this device knows: { round, day (when it looked), state: 'open' | 'done' | 'none' (nothing to ask) | 'wait' (the card in use isn't in the
   *  history yet: look again tomorrow), by } or null; next: one to keep. */
  function reviewKept(next) {
    var k = reviewKey(); if (!k) return null;
    if (next) {
      noteHere[k] = next; workMemo = null;
      if (lateOnDevice()) try { localStorage.setItem(k, JSON.stringify(next)); delete noteHere[k]; } catch (e) { /* no room: this page keeps it */ }
    }
    if (noteHere[k]) return copy(noteHere[k]);
    if (!lateOnDevice()) return null;
    try { var x = JSON.parse(localStorage.getItem(k) || 'null'); return x && typeof x === 'object' && x.round ? x : null; } catch (e) { return null; }
  }
  /** After every read or write of the history on this phone: what it says about the round. */
  function reviewKeep() {
    if (Coffee.REVIEW_LIVE !== true || !cardMay()) return;
    try {
      var cards = (pcHistory || {}).cards || {}, day = pcDay(), due = Coffee.reviewDue(cards, day), inUse = pcEntry((db.settings || {}).prayerCard);
      reviewKept({ round: Coffee.reviewRound(day).round, day: day, by: (cards[pcNewest(cards)] || {}).by || '',
        state: due ? (due.done ? 'done' : 'open') : inUse.entry.points.length && pcLostDay(cards, inUse) ? 'wait' : 'none' });
    } catch (e) { console.error('Prayer card review', e); }   // never in the way of the card itself
  }
  /** Is this person still here, and may they change the card – as far as this phone can see? (Of the signed-in person it knows for certain.) */
  function reviewMay(id) {
    if (myIds().indexOf(id) >= 0) return cardMay();
    var p = get('people', id);
    if (!p || p.active === false || p.binnedAt || p.mergedInto || p.category === 'Deceased') return false;
    return Access.allows('support.manage', { kind: p.appRole === 'admin' ? 'admin' : p.appRole === 'pastor' ? 'pastor' : 'member', ticks: p.appRole === 'pastor' ? Access.pastorTicks(db.settings, id) : [] }) === true;
  }
  /**
   * Is the signed-in person asked to look back on the church's prayer points now? → { round: 'yyyy-mm' } or null. From what the phone holds;
   * nothing is read. The newest card's writer; if not known, gone, or no longer allowed to change the card, the Senior Pastor if allowed to;
   * otherwise every Administrator. Always null while Coffee.REVIEW_LIVE is false, in View as, and once the round is done.
   */
  function cardReviewAsked() {
    if (typeof Coffee === 'undefined' || Coffee.REVIEW_LIVE !== true || !db || !db.settings || !cardMay()) return null;
    var r = Coffee.reviewRound(pcDay()), by = '';
    if (LIVE) {
      var k = reviewKept(); if (!k || k.round !== r.round || k.state !== 'open') return null;
      by = k.by || '';
    } else {
      var cards = (db.prayerCards || {}).cards || {}, due = Coffee.reviewDue(cards, pcDay()); if (!due || due.done) return null;
      by = (cards[pcNewest(cards)] || {}).by || '';
    }
    var who = Coffee.reviewWho(by, db.settings.seniorPastorId || '', reviewMay);
    return (who === 'admins' ? isAdmin() : myIds().indexOf(who) >= 0) ? { round: r.round } : null;
  }
  /** The history for looking back, with the card in use in it (cardCatchUp): one read. */
  function reviewHistory() {
    var n = pcReads;
    return cardCatchUp().then(function () { return pcNext(function () { return cardHistoryGet(pcReads === n); }); });
  }
  /** The day's look, for the reminder: at most one read a day, none once the round is done or there is nothing to ask. */
  function reviewLook() {
    if (!LIVE || typeof Coffee === 'undefined' || Coffee.REVIEW_LIVE !== true || !db || !db.settings || !cardMay() || offline() || !Live.loaded()) return Promise.resolve(false);
    var today = pcDay(), k = reviewKept(), round = Coffee.reviewRound(today).round;
    if (reviewTried === today || (k && k.round === round && (k.day === today || k.state === 'done' || k.state === 'none'))) return Promise.resolve(false);
    reviewTried = today;
    var gen = pcGen, was = !!cardReviewAsked();
    return reviewHistory().then(function () { if (gen === pcGen && !!cardReviewAsked() !== was) changed(); return true; }).catch(function (e) { console.warn('Prayer card review', e && (e.code || e.message)); return false; });
  }
  /** h: the history as it is ({ cards, sent, ownerId }). The parts about sharing are only there while it is switched on (thanksOn). */
  function reviewShape(h) {
    var cards = h.cards || {}, due = Coffee.reviewDue(cards, pcDay()); if (!due) return null;
    due.items.forEach(function (x) { var a = Coffee.reviewAnswer(cards[x.day], x.i); x.answer = a ? { state: a.state, thanks: a.thanks } : null; });
    if (!thanksOn()) return due;
    var hidden = shareHidden(), jobs = thanksJobs(h);
    due.items.forEach(function (x) {
      var a = Coffee.reviewAnswer(cards[x.day], x.i) || {}, sent = a.sent || null, why = Coffee.shareWhy(cards, x.day, x.i, h.sent, hidden);
      x.share = { ticked: a.share === true, may: !why, why: why, stand: thanksStand(cards, x.day, x.i), at: sent ? sent.at || '' : '', went: sent ? sent.went || '' : '', n: sent && typeof sent.n === 'number' ? sent.n : 0 };
    });
    due.share = { max: Coffee.SHARE_MAX, ticked: due.items.filter(function (x) { return x.share.ticked; }).length, hidden: hidden, names: hidden ? shareNames() : [], ownerId: h.ownerId || '',
      toSend: jobs.send.length, toTakeBack: jobs.back.length };
    return due;
  }
  /**
   * What the church is asked to look back on now, for the page → Promise of null (nothing to ask, or this person may not change the card: then
   * nothing is read), or { round: 'yyyy-mm', done, items: [{ day, i, point, answer: null (not yet) | { state: 'yes' | 'part' | 'still' | '', thanks } }] }.
   * Newest card first. One read each time; without a connection, the copy this session has – and it rejects when there is none.
   * While sharing is switched on (thanksOn), also: share: { max: 3, ticked: how many are ticked, hidden: is the church hidden now, names: what its
   * thank-you lines may not hold (only when hidden), ownerId: who first sent the card (whom to ask to tap Send), toSend, toTakeBack: how much thanksSend would do },
   * and on each item share: { ticked, may: may it be ticked, why: if not – Coffee.shareWhy's code, stand: thanksStand's code, at: the day it was sent,
   * went, n: the Monday it went out and to how many churches }. It also has the office put right where it doesn't match (thanksMend).
   */
  function cardReview() {
    if (!cardMay()) return Promise.resolve(null);
    var gen = pcGen;
    return reviewHistory().catch(function (e) { if (gen === pcGen && pcHistory) return copy(pcHistory); throw e; }).then(function (h) {
      if (gen !== pcGen) return null;
      thanksMend();
      return reviewShape(h);
    });
  }
  /**
   * Keeps the answers, in one write, and marks every point of the round as looked at. answers: [{ day, i, state: 'yes' | 'part' | 'still' | '',
   * thanks: at most 160 characters, share: true | false }] – only what the person filled in: a point left out keeps the answer it has, or is kept as blank ('').
   * share is only the church's wish (nothing leaves the church here: thanksSend does that), taken only while sharing is switched on; left out, it stays as
   * it was. The words of the cards don't change. → Promise of what cardReview gives, now done.
   * Rejects, with nothing written: { code } 'review/not-allowed' | 'review/offline' | 'review/changed' (a point is no longer asked about – a new
   * round began, or the cards changed: ask cardReview again) | 'review/unreachable' (try again) | 'review/share' (this answer may not be ticked: day, i, why) |
   * 'review/share-words' (its thank-you line holds something that may not be shared: day, i, found = Coffee.screen's codes) | 'review/share-full' (more than three).
   */
  function cardReviewSave(answers) {
    if (!cardMay()) return pcFail('review/not-allowed');
    if (blocked()) return pcFail('review/offline');
    var gen = pcGen;
    return pcNext(function () {
      return cardHistoryGet(true).then(function (h) {   // as it is now: another device may have answered, or saved a new card
        if (gen !== pcGen) return pcFail('review/not-allowed');
        var cards = h.cards || {}, patch = Coffee.reviewPatch(cards, Coffee.reviewDue(cards, pcDay()), answers, pcDay(), careMe());
        if (!patch) return pcFail('review/changed');
        var no = shareRefused(h, patch.cards, answers); if (no) return Promise.reject(no);
        return pcWrite(patch).then(function () { return reviewShape(Object.assign({}, h, { cards: pcMerge(cards, patch.cards) })); });
      });
    }).then(function (r) {
      audit('Prayer card: looked back on the prayer points of the last six months', 'settings'); changed();
      return r;
    }, function (e) { throw e && /^review\//.test(e.code || '') ? e : Object.assign(new Error('review/unreachable'), { code: 'review/unreachable', cause: e }); });
  }
  /**
   * Sends the church's card to the office (section 5, step 2; section 12 the first time). Needs the Google account that registered the
   * church – or, the first time, the one that will – signed in to the office (OfficeLink.signIn). In this order: register the church if it
   * isn't (exactly the office's existing churches rule), make the fetch key if there is none, write the church's own settings/prayerCards
   * (key and history) BEFORE the office's record – so a failure half-way leaves a key the next try reuses, never two keys – then the
   * office's cards/{projectId} (it waits for the owner), then sent. The photo goes made smaller (at most 60,000 characters).
   * A card that was taken out of the circle stays out: only cardOut(false) puts it back. A lost key (the church's record was deleted, or
   * another device sent for the first time at the same moment) is fetched back from the office, never replaced: the office refuses another.
   * o: { contactEmail } (the first time). → Promise { v, photo: 'sent'|'none'|'too-big', made: true when the church was registered now };
   * rejects with e.code: 'office/off' (CIRCLE_LIVE false), 'office/demo', 'office/not-allowed', 'office/offline', 'office/unreachable',
   * 'office/sign-in', 'office/taken' (another Google account registered this church), 'office/key' (the office holds this church's card under
   * another key), 'office/no-points'.
   */
  function cardSend(o) {
    o = o || {};
    if (!circleOn()) return pcFail('office/off');
    if (!LIVE) return pcFail('office/demo');
    if (!cardMay()) return pcFail('office/not-allowed');
    if (offline() || blocked()) return pcFail('office/offline');
    if (!officeUp()) return pcFail('office/unreachable');
    var pid = cfg.projectId || '', pub = cardPublic(), sig = Coffee.cardSig(pub), made = false, key = '', newKey = false, out = false, v = '', photo = 'none', before = {};
    if (!Coffee.officeCard(pub)) return pcFail('office/no-points');
    return OfficeLink.me().then(function (email) {
      if (!email) throw Object.assign(new Error('office/sign-in'), { code: 'office/sign-in' });
      return OfficeLink.register(Object.assign(cardRegistration(o.contactEmail || email), { projectId: pid }));
    }).then(function (r) {
      made = !!(r && r.made);
      return pcNext(function () { return cardHistoryGet(true); });   // after a card just saved is added; as it is now: another device may have taken the card out, or made the key
    }).then(function (h) {
      return h.key ? { h: h, held: null } : OfficeLink.cardKey(pid).then(function (held) { return { h: h, held: held }; });
    }).then(function (got) {
      var h = got.h, held = got.held || {}, cards = h.cards || {}, newest = pcNewest(cards), x = pcEntry((db.settings || {}).prayerCard), lost = pcLostDay(cards, x), patch = {};
      key = h.key || held.key || ''; before = h.sent || {};
      v = lost || newest;   // the card's date: its entry's (added now, by '', if it was never recorded)
      out = h.sent ? !!h.sent.out : !!held.out;
      if (!key) { key = OfficeLink.newKey(32); newKey = true; }
      if (!h.key) patch.key = key;
      if (!h.ownerId) patch.ownerId = careMe();
      if (lost) { patch.cards = {}; patch.cards[lost] = x.entry; }
      return Object.keys(patch).length ? pcWrite(patch) : null;
    }).then(function () {
      return pub.photo ? OfficeLink.smallPhoto(pub.photo) : '';
    }).then(function (small) {
      var shaped = Coffee.officeCard(Object.assign({}, pub, { photo: small || '' }));
      photo = shaped.photo ? 'sent' : pub.photo ? 'too-big' : 'none';
      var send = function () {
        return OfficeLink.sendCard(pid, { card: shaped.card, photo: shaped.photo, v: v, key: key, out: out }).catch(function (e) {
          if (!e || e.code !== 'permission-denied') throw e;
          return OfficeLink.cardKey(pid).then(function (held) {   // refused: because the office holds our card under another key?
            if (!held.key || held.key === key) throw e;
            if (!newKey) throw Object.assign(new Error('office/key'), { code: 'office/key' });
            newKey = false; key = held.key; out = held.out;   // another device was first, a moment ago: its key is the church's key
            return pcWrite({ key: key }).then(send);
          });
        });
      };
      return send();
    }).then(function () {
      pcStatus = null;
      var add = function (list, day) { return (list || []).concat(day || []).filter(function (d, i, l) { return l.indexOf(d) === i; }).sort().slice(-40); };
      // Every card day ever sent, and those sent with the church's name: what may be shared later is decided by these (Coffee.shareWhy)
      return pcWrite({ sent: { v: v, sig: sig, at: now(), by: careMe(), out: out, vs: add(before.vs, [before.v, v].filter(Boolean)), vn: add(before.vn, pub.discreet ? [] : [v]) } });
    }).then(function () {
      audit('Prayer circle: sent the church’s prayer card to Church & Trellis’s office' + (made ? ' (and registered the church)' : ''), 'settings');
      return { v: v, photo: photo, made: made };
    }, function (e) {
      if (e && /^office\//.test(e.code || '')) throw e;
      throw Object.assign(new Error('office/unreachable'), { code: e && e.code === 'permission-denied' ? 'office/not-allowed' : 'office/unreachable', cause: e });
    });
  }
  /**
   * Take our card out of the circle (on: true), or put it back (false). Never waits for the owner: the robot stops sending it out within a
   * day. Needs the registered account signed in to the office, like cardSend. → Promise true; rejects as cardSend, or 'office/not-sent'.
   */
  function cardOut(on) {
    if (!circleOn()) return pcFail('office/off');
    if (!LIVE) return pcFail('office/demo');
    if (!cardMay()) return pcFail('office/not-allowed');
    if (offline() || blocked()) return pcFail('office/offline');
    if (!officeUp()) return pcFail('office/unreachable');
    var pid = cfg.projectId || '';
    return OfficeLink.me().then(function (email) {
      if (!email) throw Object.assign(new Error('office/sign-in'), { code: 'office/sign-in' });
      return cardHistoryGet();
    }).then(function (h) {
      if (!h.sent) throw Object.assign(new Error('office/not-sent'), { code: 'office/not-sent' });
      return OfficeLink.setOut(pid, !!on).then(function () {
        pcStatus = null;
        return pcWrite({ sent: Object.assign({}, h.sent, { out: !!on, at: now(), by: careMe() }) });
      });
    }).then(function () {
      audit(on ? 'Prayer circle: took the church’s card out of the circle' : 'Prayer circle: put the church’s card back in the circle', 'settings');
      return true;
    }, function (e) {
      if (e && /^office\//.test(e.code || '')) throw e;
      throw Object.assign(new Error('office/unreachable'), { code: e && (e.code === 'not-found' || e.code === 'permission-denied') ? (e.code === 'not-found' ? 'office/not-sent' : 'office/not-allowed') : 'office/unreachable', cause: e });
    });
  }
  /**
   * Where the church's card stands, for Subscription → Prayer card for your church. Only for who may send the card (cardMay); asks the office (cardChecks, one
   * read) at most once a session, and only when the registered account is signed in to the office on this device.
   * → Promise { state, v, why, out, changed, byId, ownerId, email }
   *   state: 'off' (CIRCLE_LIVE false or the demo) | 'never' (never sent) | 'sign-in' (nobody signed in to the office here) |
   *          'other-account' (signed in, but not as the account that registered the church: ask ownerId's person) |
   *          'waiting' (other churches still see the last checked card) | 'ok' (checked, going out) | 'back' (sent back; why says why) |
   *          'unreachable' (the office couldn't be reached – the card will be sent later)
   *   changed: the card differs from the one last sent (offer Send it to the prayer circle); v: the date of the card last sent;
   *   out: taken out of the circle; byId: who last sent it; ownerId: who first sent it; email: the address signed in to the office here
   */
  function cardStatus() {
    var base = { state: 'off', v: '', why: '', out: false, changed: false, byId: '', ownerId: '', email: '' };
    if (!circleOn() || !LIVE || !cardMay()) return Promise.resolve(base);
    return pcNext(function () { return cardHistoryGet(); }).then(function (h) {
      var sent = h.sent || null, r = Object.assign({}, base, { v: sent ? sent.v : '', out: !!(sent && sent.out), byId: sent ? sent.by || '' : '', ownerId: h.ownerId || '',
        changed: !sent || sent.sig !== Coffee.cardSig(cardPublic()) });
      if (!sent) return Object.assign(r, { state: 'never' });
      if (!officeUp() || offline()) return Object.assign(r, { state: 'unreachable' });
      return OfficeLink.me().then(function (email) {
        r.email = email;
        if (!email) return Object.assign(r, { state: 'sign-in' });
        var memo = email + '|' + sent.v + '|' + !!sent.out;
        if (pcStatus && pcStatus.memo === memo) return Object.assign(r, pcStatus.r);
        return OfficeLink.cardStatus(cfg.projectId || '').then(function (c) {
          var got = c && c.v === sent.v ? { state: c.state === 'back' ? 'back' : 'ok', why: c.state === 'back' ? String(c.why || '') : '' } : { state: 'waiting', why: '' };
          pcStatus = { memo: memo, r: got };
          return Object.assign(r, got);
        }, function (e) { return Object.assign(r, { state: e && e.code === 'permission-denied' ? 'other-account' : 'unreachable' }); });
      });
    });
  }
  /* ---------- Registering the church with the office, and its counts once a day (js/office-report.js; step office-counts) ----------
   * Apart from the prayer circle, with a switch of its own (OfficeReport.LIVE). For Administrators only, never in View as. Kept in the church's settings:
   * officeReg { members: its number of official members, at, by: who registered it (a person's id) } – never the Google address, as everyone who signs in may
   * read the settings. Only the Google account that registered the church, signed in to the office on this device, sends anything. */
  var reportTried = '';
  function regOn() { return typeof OfficeReport !== 'undefined' && OfficeReport.LIVE === true; }
  function regMay() { return regOn() && LIVE && !previewRole && !!db && isAdmin(); }
  /** Where the church stands, for Subscription → Register your church (one read in the office each time). → Promise { state, email, entry }; state:
   * 'off' | 'unreachable' | 'sign-in' (nobody signed in to the office here) | 'new' | 'other-account' | 'waiting' (for the owner to confirm it) | 'ok' */
  function officeStatus() {
    var r = { state: 'off', email: '', entry: null };
    if (!regMay()) return Promise.resolve(r);
    if (offline() || !officeUp()) return Promise.resolve(Object.assign(r, { state: 'unreachable' }));
    return OfficeLink.me().then(function (email) {
      r.email = email;
      if (!email) return Object.assign(r, { state: 'sign-in' });
      return OfficeLink.entry(cfg.projectId || '').then(function (e) {
        if (e && e.ownerEmail !== email) return Object.assign(r, { state: 'other-account' });
        return Object.assign(r, { entry: e, state: !e ? 'new' : e.verified === true ? 'ok' : 'waiting' });
      });
    }).catch(function (e) { return Object.assign(r, { state: e && e.code === 'office/taken' ? 'other-account' : 'unreachable' }); });
  }
  /** Registers the church (or finds that this account already did) and keeps its number of official members. o: { members, contactEmail }. → Promise { made };
   * rejects as cardSend does, or 'office/no-number', 'office/no-details' (no church name or country), 'office/contact', 'office/owner' */
  function officeRegister(o) {
    o = o || {};
    if (!regMay()) return pcFail(regOn() ? 'office/not-allowed' : 'office/off');
    if (offline() || blocked()) return pcFail('office/offline');
    if (!officeUp()) return pcFail('office/unreachable');
    var n = OfficeReport.members(o.members), gen = pcGen;
    if (!n) return pcFail('office/no-number');
    return OfficeLink.me().then(function (email) {
      var reg = cardRegistration(String(o.contactEmail || '').trim() || email);
      if (!email) return pcFail('office/sign-in');
      if (!reg.name || !reg.country) return pcFail('office/no-details');
      if (!OfficeReport.okEmail(reg.contactEmail)) return pcFail('office/contact');
      return OfficeLink.register(reg);
    }).then(function (r) {
      if (gen !== pcGen || !regMay()) return pcFail('office/not-allowed');   // somebody else is signed in to the church by now
      return setSettings({ officeReg: { members: n, at: pcDay(), by: careMe() } }, 'Registered the church with Church & Trellis’s office').then(function () { return r; });
    }).catch(function (e) { return e && /^office\//.test(e.code || '') ? Promise.reject(e) : pcFail('office/unreachable'); });
  }
  /** Changes the number of official members of a registered church; it goes with the next counts. → Promise */
  function officeMembers(v) {
    var n = regMay() ? OfficeReport.members(v) : 0, was = regMay() && db.settings.officeReg;
    if (!n || !was) return pcFail(regMay() ? 'office/no-number' : 'office/not-allowed');
    return setSettings({ officeReg: Object.assign({}, was, { members: n }) }, 'Changed the number of official members');
  }
  /** The church's counts (OfficeReport.build), at most once a day on this device: one read (is the church confirmed, and ours?) and one write, both in the
   * office. Quiet: it never rejects and shows nothing. → Promise 'skipped' | 'sign-in' | 'other-account' | 'waiting' | 'sent' | 'unreachable' */
  function officeReport() {
    var today = pcDay(), pid = cfg.projectId || '', mark = today + '|' + pid, gen = pcGen;
    if (!regMay() || !(db.settings.officeReg || {}).members || offline() || !officeUp() || !Live.loaded() || reportTried === today || Store.pref('officeSent') === mark) return Promise.resolve('skipped');
    reportTried = today;
    return OfficeLink.me().then(function (email) {
      var asked = function (state) { Store.pref('officeSent', mark); return state; };   // answered: not asked again today, so one read a day at most
      return !email ? 'sign-in' : OfficeLink.entry(pid).then(function (e) {
        if (!e || e.ownerEmail !== email) return asked('other-account');
        if (e.verified !== true) return asked('waiting');
        var d = gen === pcGen && regMay() ? OfficeReport.build({ people: list('people') }, db.settings, typeof ChurchHubVersion !== 'undefined' ? ChurchHubVersion.version : '', today) : null;
        return !d ? 'skipped' : OfficeLink.sendReport(pid, d).then(function () { return asked('sent'); });
      });
    }).catch(function (e) { if (!e || e.code !== 'office/taken') return 'unreachable'; Store.pref('officeSent', mark); return 'other-account'; });
  }
  /**
   * This week's card from the office, copied into settings/circle for everyone at the church. At most once a day per church (settings/circle
   * .triedOn), only by an Administrator's app, never offline, on a shared or public computer, while viewing as someone else, or before the
   * church has sent its own card (it has no fetch key yet). Store starts it a few seconds after loading. While answers to prayer are shared (thanksOn),
   * the same read brings those too (settings/circleThanks, settings/church.thanksAt); when the app that asked today was an older copy, which doesn't
   * know them (settings/circle.tOn is not today), an up-to-date one asks once more. → Promise { state }:
   * 'skipped' | 'done-today' (another Administrator's app asked today) | 'no-key' | 'nothing' (the office has no record yet) |
   * 'same' (nothing new) | 'copied' | 'unreachable' (the office couldn't be reached; nothing changes on screen)
   */
  function circleFetch() {
    var today = pcDay();
    if (!circleOn() || !LIVE || !isAdmin() || previewRole || offline() || Live.sharedComputer() || !Live.loaded() || circleTried === today || !officeUp()) return Promise.resolve({ state: 'skipped' });
    circleTried = today;
    var have = {}, answers = thanksOn();
    var mend = function (t) {   // an older copy of the app saved settings/church without circleAt: put it back
      var at = (db.settings || {}).circleAt || '', stamp = Coffee.circleStamp(t);
      return stamp && at !== stamp ? careOps([{ how: 'update', path: 'settings/church', data: { circleAt: stamp } }]).catch(function () {}) : null;
    };
    return Live.careGet('settings/circle', true).then(function (got) {
      have = got || {};
      if (have.triedOn === today && (!answers || have.tOn === today)) return Promise.resolve(mend(have)).then(function () { return { state: 'done-today' }; });
      return cardHistoryGet().then(function (h) {
        if (!h.key) return { state: 'no-key' };
        var tried = { triedOn: today }; if (answers) tried.tOn = today;
        return careOps([{ how: 'set', merge: true, path: 'settings/circle', data: tried }]).then(function () {
          return OfficeLink.fetchTurn(h.key).then(function (t) {
            var c = Coffee.circleCopy(t, today), a = answers ? Coffee.thanksCopy(t) : null;
            // The answers other churches shared: written only when they changed. None left: the last ones are not kept.
            if (a && a.tsig !== ((db.settings || {}).thanksAt || '')) a.madeAt = today; else a = null;
            var also = a ? [{ how: 'set', path: 'settings/circleThanks', data: a }] : [];
            var took = function () { if (a) { circleThanksNow = a; thanksAsked = a.tsig; changed(); } };
            var only = function (r) { return a ? careOps(also.concat([{ how: 'update', path: 'settings/church', data: { thanksAt: a.tsig } }])).then(function () { took(); return r; }) : r; };
            if (!c) return only({ state: 'nothing' });
            var stamp = Coffee.circleStamp(c);   // not the date alone: a record changed twice on one day keeps its date
            if (stamp === Coffee.circleStamp(have)) return Promise.resolve(mend(have)).then(function () { return only({ state: 'same' }); });
            var docIn = Object.assign({}, c, tried), marks = { circleAt: stamp }; if (a) marks.thanksAt = a.tsig;
            return careOps([{ how: 'set', path: 'settings/circle', data: docIn }].concat(also, [{ how: 'update', path: 'settings/church', data: marks }])).then(function () {
              circleCopyNow = docIn; circleAsked = stamp; took(); changed();
              return { state: 'copied' };
            });
          }, function () { return { state: 'unreachable' }; });
        });
      });
    }).catch(function (e) { console.warn('Prayer circle', e && e.code); return { state: 'unreachable' }; });
  }
  /**
   * The church's copy, for Home, Churches to pray for and "pay for another church" – every role reads it (settings are readable by everyone
   * signed in); it is read only when settings/church.circleAt has moved since this device last had it (from the device's copy otherwise).
   * Synchronous: null until it has arrived (the page is drawn again when it does), and null while CIRCLE_LIVE is false or in the demo.
   * → { card: this week's card or null, next: next week's or null, need: [cards of churches asking for help, no photos], count, madeAt }
   * Every card is { id: circle id (never a project id), discreet, title, place, region, where, photo, points, needsHelp }.
   */
  function circleNow() {
    if (!circleOn() || !LIVE || !db || !db.settings) return null;
    var want = db.settings.circleAt || '';
    if (!want) return null;
    if (Coffee.circleStamp(circleCopyNow) !== want && circleAsked !== want && Live.loaded()) {
      circleAsked = want;
      Live.cacheFirst('settings/circle', function (d) { return Coffee.circleStamp(d) === want; }).then(function (d) {
        var c = Coffee.circleCopy(d, pcDay());
        if (c && Coffee.circleStamp(circleCopyNow) !== Coffee.circleStamp(c)) { circleCopyNow = c; changed(); }
      }, function (e) { console.warn('Prayer circle copy', e && e.code); });
    }
    if (!circleCopyNow) return null;
    var today = pcDay(), weeks = circleCopyNow.weeks || {}, later = Object.keys(weeks).sort().filter(function (k) { return k > Coffee.weekKey(today); });
    var card = Coffee.circleCard(circleCopyNow, today);
    return { card: card, next: later.length ? weeks[later[0]] : null, need: (circleCopyNow.need || []).slice(), count: circleCopyNow.count || 0, madeAt: circleCopyNow.madeAt };
  }
  /* ---------- Answers to prayer, shared with the churches that prayed (docs/architecture/handover/prayer-cards-thanks-design.md; step
   * prayer-cards-thanks-data, no screens yet – what they may call: docs/architecture/handover/prayer-cards-thanks-screens-sonnet.md) ----------
   * The church ticks an answer (cardReviewSave: share). Nothing leaves the church until the Google account that registered it taps Send (thanksSend); then
   * the owner reads it and the office robot gives it, on a Monday, to the churches that were given that request to pray for. What is in the office is
   * written beside the answer: sent: { at: 'yyyy-mm-dd', by, sig: Coffee.thanksSig, [went: the Monday it went out, n: to how many churches] }.
   * Nothing here talks to the office while Coffee.THANKS_LIVE or CIRCLE_LIVE is false. The log never holds a word of an answer. */
  function thanksOn() { return circleOn() && Coffee.thanksOn(); }
  function shareHidden() { return Coffee.isDiscreet((db.settings || {}).prayerCard, pcCountry().code); }
  /** What a hidden church's thank-you line may not hold: the church's name, and its town as it stands on the card. */
  function shareNames() { var st = db.settings || {}; return [st.churchName, (st.prayerCard || {}).place].filter(Boolean); }
  /** Where an answer stands, as far as the church's own record knows: 'no' (not shared) | 'ready' (ticked, not sent yet) | 'changed' (other words than
   *  were sent: send it again) | 'sent' (in the office: thanksStatus says how far) | 'shared' (gone out: went, n) | 'nobody' (no church had been
   *  given this request) | 'back' (no longer ticked, but still in the office: taken back when the registered person opens the answers – thanksLook – or with the next Send). */
  function thanksStand(cards, day, i) {
    var a = Coffee.reviewAnswer(cards[day], i) || {}, s = a.sent;
    if (!a.share) return s ? 'back' : 'no';
    if (!s) return 'ready';
    if (Coffee.thanksChanged(cards, day, i)) return 'changed';
    return s.went ? (s.n ? 'shared' : 'nobody') : 'sent';
  }
  /** What a Send would do: send – ticked answers of this round that were not sent, or have changed; back – answers of any card that were sent and are no
   *  longer ticked; held – ticked, but not allowed any more: { day, i, why } (Coffee.shareWhy's codes, or 'words'). */
  function thanksJobs(h) {
    var cards = h.cards || {}, due = Coffee.reviewDue(cards, pcDay()), hidden = shareHidden(), out = { send: [], back: [], held: [] };
    Object.keys(cards).sort().forEach(function (day) { (((cards[day] || {}).review || {}).points || []).forEach(function (p, i) { if (thanksStand(cards, day, i) === 'back') out.back.push({ day: day, i: i }); }); });
    ((due && due.items) || []).forEach(function (x) {
      var stand = thanksStand(cards, x.day, x.i); if (stand !== 'ready' && stand !== 'changed') return;
      var why = Coffee.shareWhy(cards, x.day, x.i, h.sent, hidden) || (Coffee.screen(Coffee.reviewAnswer(cards[x.day], x.i).thanks, hidden ? shareNames() : []).length ? 'words' : '');
      if (why) out.held.push({ day: x.day, i: x.i, why: why }); else out.send.push({ day: x.day, i: x.i });
    });
    return out;
  }
  /** Why these answers can't be kept with their ticks – an error with a code – or null. A tick that was there already, with the same words, is left alone. */
  function shareRefused(h, next, answers) {
    if (!thanksOn()) return null;
    var cards = h.cards || {}, hidden = shareHidden(), fail = function (code, x, more) { return Object.assign(new Error(code), { code: code, day: x.day, i: x.i }, more); }, no = null, fresh = false;
    (answers || []).forEach(function (x) {
      var a = Coffee.reviewAnswer(next[x.day], x.i), was = Coffee.reviewAnswer(cards[x.day], x.i) || {}; if (no || !a || !a.share) return;
      var why = was.share ? '' : Coffee.shareWhy(cards, x.day, x.i, h.sent, hidden); if (why) { no = fail('review/share', x, { why: why }); return; }
      var found = was.share && was.thanks === a.thanks ? [] : Coffee.screen(a.thanks, hidden ? shareNames() : []); if (found.length) { no = fail('review/share-words', x, { found: found }); return; }
      if (!was.share) fresh = x;
    });
    if (no || !fresh) return no;
    var n = Coffee.reviewDue(cards, pcDay()).items.filter(function (x) { var a = Coffee.reviewAnswer(next[x.day] || cards[x.day], x.i); return !!a && a.share; }).length;
    return n > Coffee.SHARE_MAX ? fail('review/share-full', fresh) : null;
  }
  /** One job with the office's answers at a time (thanksSend, thanksBack, thanksStatus, thanksMend), in the order asked for. */
  function thanksNext(job) { var p = thanksLine.then(job); thanksLine = p.catch(function () {}); return p; }
  function officeError(e) {
    if (e && /^office\//.test(e.code || '')) return e;
    return Object.assign(new Error('office/unreachable'), { code: e && e.code === 'permission-denied' ? 'office/not-allowed' : 'office/unreachable', cause: e });
  }
  /** Before anything is sent or taken back: is it allowed, online, and is the account that registered the church signed in to the office?
   *  → Promise of the history as it is now. Rejects { code } as cardSend, or 'office/not-sent' (the church has no card in the office). */
  function thanksReady() {
    if (!thanksOn()) return pcFail('office/off');
    if (!LIVE) return pcFail('office/demo');
    if (!cardMay()) return pcFail('office/not-allowed');
    if (offline() || blocked()) return pcFail('office/offline');
    if (!officeUp()) return pcFail('office/unreachable');
    return OfficeLink.me().then(function (email) {
      if (!email) return pcFail('office/sign-in');
      return pcNext(function () { return cardHistoryGet(true); });
    }).then(function (h) {
      if (!h.sent) return pcFail('office/not-sent');
      // Only the registered account may read the church's own card there: any other is told so here, once, and not answer by answer
      return OfficeLink.cardKey(cfg.projectId || '').then(function (held) { return held.key ? h : pcFail('office/not-sent'); }, function (e) { return e && e.code === 'permission-denied' ? pcFail('office/taken') : Promise.reject(e); });
    });
  }
  /** Writes what is in the office beside the answers, in the history as it is now: [{ day, i, sent: the new value, null (not there any more) or left out, share }]. */
  function thanksKeep(list, gen) {
    if (!list.length) return Promise.resolve();
    return pcNext(function () {
      if (gen !== pcGen) return pcFail('office/not-allowed');   // somebody else has signed in here meanwhile
      return cardHistoryGet(true).then(function (h) {
        var cards = h.cards || {}, patch = {};
        list.forEach(function (x) {
          var pts = patch[x.day] ? patch[x.day].review.points : copy((((cards[x.day] || {}).review || {}).points) || []), p = pts[x.i]; if (!p) return;
          if (x.sent) p.sent = x.sent; else if (x.sent === null) delete p.sent;
          if (typeof x.share === 'boolean') p.share = x.share;
          patch[x.day] = { review: { points: pts } };
        });
        return Object.keys(patch).length && gen === pcGen ? pcWrite({ cards: patch }) : null;
      });
    });
  }
  function dayOf(iso) { var d = new Date(iso); return isNaN(d) ? pcDay() : d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function sameWords(there, d) { return !!there && there.state === d.state && there.point === d.point && (there.thanks || '') === d.thanks; }
  /** What to write beside an answer that is in the office. there: the office's record, when it was there already. */
  function sentOf(cards, x, there) {
    var at = there ? dayOf(there.sentAt) : pcDay(), s = { at: at, by: careMe(), sig: Coffee.thanksSig(Coffee.thanksDoc(cards, x.day, x.i, at)) };
    if (there && there.went) { s.went = there.went; s.n = +there.n || 0; }
    return s;
  }
  /** Runs job on each of list in turn; what was done before a failure is kept (keep), then the failure is passed on. */
  function inTurn(list, job, keep) {
    return list.reduce(function (p, x) { return p.then(function () { return job(x); }); }, Promise.resolve()).then(function () { return keep(); }, function (e) { return keep().then(function () { throw e; }); });
  }
  /**
   * Send: every ticked answer that was not sent, or has changed, goes to the office (it waits for the owner); every sent answer that is no longer
   * ticked is taken back; then the church's own record says so. One that is in the office already with the same words (a Send that stopped half-way)
   * is only marked, never sent again – it would wait twice. Needs the account that registered the church, signed in to the office (officeSignIn).
   * → Promise { sent, back, held: [{ day, i, why }] – ticked, but not allowed any more (thanksJobs) }. Rejects { code }: 'office/off' | 'office/demo' |
   * 'office/not-allowed' | 'office/offline' | 'office/unreachable' | 'office/sign-in' | 'office/taken' (another Google account registered the church) |
   * 'office/not-sent' (no card of the church is in the office). What was done before a failure is kept; send again for the rest.
   */
  function thanksSend() {
    return thanksNext(function () {
      var gen = pcGen, pid = cfg.projectId || '', out = { sent: 0, back: 0, held: [] }, done = [];
      return thanksReady().then(function (h) {
        var cards = h.cards || {}, jobs = thanksJobs(h); out.held = jobs.held;
        return inTurn(jobs.back.map(function (x) { return { x: x, back: true }; }).concat(jobs.send.map(function (x) { return { x: x }; })), function (j) {
          var x = j.x, d;
          if (gen !== pcGen) return pcFail('office/not-allowed');
          if (j.back) return OfficeLink.thanksBack(pid, x.day, x.i).then(function () { out.back++; done.push({ day: x.day, i: x.i, sent: null }); });
          d = Coffee.thanksDoc(cards, x.day, x.i);
          return OfficeLink.thanksStatus(pid, x.day, x.i).then(function (there) {
            if (sameWords(there, d)) { done.push({ day: x.day, i: x.i, sent: sentOf(cards, x, there) }); return null; }
            return OfficeLink.sendThanks(pid, d).then(function () { out.sent++; done.push({ day: x.day, i: x.i, sent: sentOf(cards, x) }); });
          });
        }, function () { return thanksKeep(done, gen); });
      }).then(function () { thanksLog(out); return out; }, function (e) { thanksLog(out); throw officeError(e); });
    });
  }
  /** The log: that answers were shared or taken back, and how many – never their words. quiet: the page is not drawn again. */
  function thanksLog(o, quiet) {
    if (o.sent) audit('Prayer circle: shared ' + (o.sent === 1 ? 'an answer' : o.sent + ' answers') + ' to prayer with the churches that prayed', 'settings');
    if (o.back) audit('Prayer circle: took back ' + (o.back === 1 ? 'an answer' : o.back + ' answers') + ' to prayer', 'settings');
    if ((o.sent || o.back) && !quiet) changed();
  }
  /** Takes one answer back: it is no longer ticked, it is deleted from the office, and then the church's record says it is not there. A failure at the
   *  office leaves it unticked, to go with the next Send. → Promise true; rejects as thanksSend. */
  function thanksBack(day, i) {
    return thanksNext(function () {
      var gen = pcGen;
      return thanksReady().then(function () { return thanksKeep([{ day: day, i: i, share: false }], gen); })
        .then(function () { return OfficeLink.thanksBack(cfg.projectId || '', day, i); })
        .then(function () { return thanksKeep([{ day: day, i: i, sent: null }], gen); })
        .then(function () { thanksLog({ back: 1 }); return true; }, function (e) { throw officeError(e); });
    });
  }
  /** What this device was told today: { day, s: { 'card day|i|sig': { state, went, n } } } – no prayer point, no name, no reason. */
  function thanksKept(next) {
    var k = LIVE && noteKey() ? THANKS_KEY + noteKey().slice(NOTE_KEY.length) : ''; if (!k) return {};
    if (next) { noteHere[k] = { day: pcDay(), s: next }; if (lateOnDevice()) try { localStorage.setItem(k, JSON.stringify(noteHere[k])); } catch (e) { /* no room: this page keeps it */ } return next; }
    var x = noteHere[k];
    if (!x && lateOnDevice()) try { x = JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { x = null; }
    return x && x.day === pcDay() && x.s && typeof x.s === 'object' ? x.s : {};
  }
  /**
   * How far the answers that were sent have come. The office is asked at most once a day about each answer, only on a device where the registered
   * account is signed in, and not any more once an answer has gone out (went and n are then copied into the church's own record).
   * → Promise { state: 'off' | 'none' (nothing was sent) | 'ok' | 'sign-in' (nobody signed in to the office here) | 'other-account' | 'unreachable', email,
   *   items: [{ day, i, state: 'waiting' (to be checked) | 'checked' (goes out on Monday) | 'shared' (went, n) | 'nobody' (no church had been given this request) |
   *   'sent-back' (why: the owner's reason) | 'gone' (not in the office any more) | '' (not known here), why, went, n }] }. It never rejects.
   */
  function thanksStatus() {
    var r = { state: 'off', email: '', items: [] };
    if (!thanksOn() || !LIVE || !cardMay()) return Promise.resolve(r);
    var gen = pcGen, pid = cfg.projectId || '';
    return thanksNext(function () {
      return pcNext(function () { return cardHistoryGet(); }).then(function (h) {
        var cards = h.cards || {}, due = Coffee.reviewDue(cards, pcDay()), kept = thanksKept(), mem = thanksMem[pcDay()] = thanksMem[pcDay()] || {}, ask = [], done = [];
        ((due && due.items) || []).forEach(function (x) {
          var stand = thanksStand(cards, x.day, x.i), sent = (Coffee.reviewAnswer(cards[x.day], x.i) || {}).sent; if (['sent', 'shared', 'nobody'].indexOf(stand) < 0) return;
          var k = x.day + '|' + x.i + '|' + sent.sig, it = Object.assign({ day: x.day, i: x.i, state: '', why: '', went: '', n: 0 }, stand !== 'sent' ? { state: stand, went: sent.went, n: sent.n } : mem[k] || kept[k]);
          r.items.push(it); if (!it.state) ask.push({ it: it, k: k, sent: sent });
        });
        r.state = r.items.length ? 'ok' : 'none';
        if (!ask.length) return r;
        if (!officeUp() || offline()) { r.state = 'unreachable'; return r; }
        return OfficeLink.me().then(function (email) {
          r.email = email;
          if (!email) { r.state = 'sign-in'; return r; }
          if (mem.not === email) { r.state = 'other-account'; return r; }
          return OfficeLink.cardKey(pid).then(function () {
            return inTurn(ask, function (q) {
              return OfficeLink.thanksStatus(pid, q.it.day, q.it.i).then(function (d) {
                var s = !d ? { state: 'gone' } : d.wait !== false ? { state: 'waiting' } : d.ok !== true ? { state: 'sent-back', why: String(d.why || '').slice(0, 300) } :
                  d.went ? { state: d.n ? 'shared' : 'nobody', went: d.went, n: +d.n || 0 } : { state: 'checked' };
                Object.assign(q.it, s); mem[q.k] = s;
                if (s.went) done.push({ day: q.it.day, i: q.it.i, sent: Object.assign({}, q.sent, { went: s.went, n: s.n }) });
                if (!s.why) { kept[q.k] = s; thanksKept(kept); }   // the reason stays off the device: asked again next time
              });
            }, function () { return gen === pcGen && !previewRole ? thanksKeep(done, gen).catch(function (e) { console.warn('Answers to prayer', e && e.code); }) : Promise.resolve(); }).then(function () { return r; });
          }, function (e) { if (e && e.code === 'permission-denied') { mem.not = email; r.state = 'other-account'; return r; } throw e; });
        });
      });
    }).catch(function (e) { console.warn('Answers to prayer', e && (e.code || e.message)); r.state = 'unreachable'; return r; });
  }
  /**
   * The mending look (design sections 5.5 and 15): cardReview starts it, on the device where the registered account is signed in. It never sends anything.
   * 1. Every answer that was sent and is no longer ticked (thanksJobs' back: another Administrator unticked it, say) is taken back – each time the answers
   *    are opened, and without asking the office anything while there is none.
   * 2. Once a visit, for each request of the round that the church's record says is not in the office, the office is asked. Found there but not ticked (an
   *    older copy of the app saved over the tick): taken back. Found there, ticked, with the same words (a Send that stopped half-way): only marked as sent.
   * → Promise true when this look put something right, else false; a finished look gives the same answer again, so a screen asks thanksLook, which says it
   * once (thanksFixed: something was put right and no screen was told yet). It never rejects.
   */
  function thanksMend() {
    if (!thanksOn() || !LIVE || !cardMay() || offline() || !officeUp()) return Promise.resolve(false);
    if (thanksLooking && !(thanksLooked && thanksJobs(pcHistory || {}).back.length)) return thanksLooking;
    var gen = pcGen, pid = cfg.projectId || '', out = { back: 0 }, done = [], again = thanksLooked;   // again: this visit the office was asked about the others already
    var open = function (h) { return Coffee.reviewDue(h.cards || {}, pcDay()) || { items: [] }; }, un = function (h, x) { var a = Coffee.reviewAnswer((h.cards || {})[x.day], x.i) || {}; return !a.sent; };
    thanksLooked = false;
    var look = thanksLooking = thanksNext(function () {
      return OfficeLink.me().then(function (email) {
        if (!email) { if (thanksLooking === look) thanksLooking = null; return false; }   // nobody signed in to the office yet: look when somebody is
        return pcNext(function () { return cardHistoryGet(); }).then(function (h) {
          var list = h.sent && !again ? open(h).items.filter(function (x) { return un(h, x); }) : [], back = h.sent ? thanksJobs(h).back : [], found = [];
          if (!list.length && !back.length) return false;
          return OfficeLink.cardKey(pid).then(function () {   // refused for any other account than the registered one: then nothing is taken back
            return inTurn(list, function (x) { return OfficeLink.thanksStatus(pid, x.day, x.i).then(function (d) { if (d) found.push({ x: x, d: d }); }); }, function () { return Promise.resolve(); });
          }).then(function () {
            if (!(found.length || back.length) || gen !== pcGen) return false;
            return pcNext(function () { return cardHistoryGet(true); }).then(function (now1) {   // as it is now: it may have been ticked a moment ago
              return inTurn(thanksJobs(now1).back.map(function (x) { return { x: x, was: true }; }).concat(found.filter(function (f) { return un(now1, f.x); })), function (f) {
                var a = Coffee.reviewAnswer((now1.cards || {})[f.x.day], f.x.i) || {}, d = a.share ? Coffee.thanksDoc(now1.cards, f.x.day, f.x.i) : null;
                if (d) { if (sameWords(f.d, d)) done.push({ day: f.x.day, i: f.x.i, sent: sentOf(now1.cards, f.x, f.d) }); return null; }   // other words: Send sends it again
                if (gen !== pcGen) return null;
                return OfficeLink.thanksBack(pid, f.x.day, f.x.i).then(function () { out.back++; if (f.was) done.push({ day: f.x.day, i: f.x.i, sent: null }); });
              }, function () { return thanksKeep(done, gen); });
            }).then(function () { thanksLog(out); if (done.length && !out.back) changed(); if (gen === pcGen && (done.length || out.back)) thanksFixed = true; return !!(done.length || out.back); });
          });
        });
      }).then(function (r) { if (thanksLooking === look) thanksLooked = true; return r; });
    }).catch(function (e) {   // the next visit, or the next time the answers are opened, looks again
      console.warn('Answers to prayer', e && (e.code || e.message)); if (thanksLooking === look) thanksLooking = null;
      if (gen === pcGen) thanksLog(out, true);   // what was taken back before it failed
      return false;
    });
    return look;
  }
  /**
   * For a screen: waits for the mending look (thanksMend; starts one when there is none) → Promise true when something was put right that no screen was told
   * yet: then ask cardReview again and draw the page afresh, once. True comes once, to the first that asks; after that false, until another look puts
   * something right – so a page that asks again when it is drawn never goes round and round. cardReview's own start doesn't use it up. It never rejects.
   */
  function thanksLook() {
    var gen = pcGen;
    return thanksMend().then(function () { var fixed = gen === pcGen && thanksFixed; if (fixed) thanksFixed = false; return fixed; });
  }
  /**
   * The answers other churches shared with this one, for Home and Churches to pray for – every role. Read only when settings/church.thanksAt has moved since
   * this device last had them (from the device's copy otherwise), and never while it is empty. Synchronous, like circleNow: null until they have
   * arrived (the page is drawn again when they do), and null while sharing is switched off or in the demo.
   * → { all: the answers of the last four Mondays, newest first; home: those that arrived this week – none at a church that turned the weekly card off }.
   * Each: { id, discreet, title, place, region, point, state: 'yes' | 'part', thanks, week: the Monday this church was given the request, from: the Monday the answer came }.
   */
  function thanksNow() {
    if (!thanksOn() || !LIVE || !db || !db.settings) return null;
    var want = db.settings.thanksAt || '', today = pcDay();
    if (!want) return null;
    if ((circleThanksNow || {}).tsig !== want && thanksAsked !== want && Live.loaded()) {
      thanksAsked = want;
      Live.cacheFirst('settings/circleThanks', function (d) { return d.tsig === want; }).then(function (d) {
        var c = Coffee.thanksCopy(d); if (thanksAsked === want && c.tsig) { circleThanksNow = c; changed(); }
      }, function (e) { console.warn('Answers to prayer', e && e.code); });
    }
    if ((circleThanksNow || {}).tsig !== want) return null;   // never the ones before: one of them may have been taken back
    var all = Coffee.thanksCopy(circleThanksNow).items.filter(function (x) { return Coffee.thanksShown(x, today); });
    return { all: all, home: Coffee.showsCards(db.settings.support) ? all.filter(function (x) { return Coffee.thanksNew(x, today); }) : [] };
  }
  function aiReady() { if (!LIVE || !cfg.appCheckKey || !db || offline() || previewRole) return false; var st = settings() || {}; return !!(st.ai && st.ai.on); }
  function ai(body, ms) { var st = settings() || {}; return Live.aiAsk(body, (st.ai && st.ai.model) || (typeof AskAI !== 'undefined' ? AskAI.MODEL : 'gemini-3.5-flash-lite'), ms); }
  return { careOnPeople: function () { return careOnPeople(settings()); }, aiReady: aiReady, ai: ai,
    // The prayer circle through Church & Trellis's office (docs/architecture/handover/prayer-cards-office-screens-sonnet.md)
    cardPublic: cardPublic, cardRegistration: cardRegistration, cardSave: cardSave, cardCatchUp: cardCatchUp, cardHistory: cardHistory, cardReview: cardReview, cardReviewSave: cardReviewSave, cardReviewAsked: cardReviewAsked, cardSend: cardSend, cardOut: cardOut, cardStatus: cardStatus,
    circleFetch: circleFetch, circleNow: circleNow,
    thanksSend: thanksSend, thanksBack: thanksBack, thanksStatus: thanksStatus, thanksLook: thanksLook, thanksNow: thanksNow,   // answers to prayer (prayer-cards-thanks-screens-sonnet.md)
    officeSignIn: function () { return LIVE && ((circleOn() && cardMay()) || regMay()) && officeUp() ? OfficeLink.signIn(Live.sharedComputer()) : pcFail('office/off'); },
    officeEmail: function () { return LIVE && ((circleOn() && cardMay()) || regMay()) && officeUp() ? OfficeLink.me() : Promise.resolve(''); },
    officeStatus: officeStatus, officeRegister: officeRegister, officeMembers: officeMembers, officeReport: officeReport,
    officeCanSignIn: function () { return typeof OfficeLink !== 'undefined' && OfficeLink.canSignIn(); },
    // Pastoral care and visits (js/visits.js decides; firestore.rules enforces)
    careWho: careWho, careSave: careSave, careClose: careClose, careHold: careHold, visitSave: visitSave, careFollow: careFollow, careFollowed: careFollowed, visitVoid: visitVoid, visitUnvoid: visitUnvoid,
    needSave: needSave, needDone: needDone, referSend: referSend, referHandle: referHandle, flagDone: flagDone, careReturnSave: careReturnSave, careTeamSave: careTeamSave,
    roundMake: roundMake, roundTick: roundTick, careMonthCounts: careMonthCounts, careMonthSave: careMonthSave, careCouncilSave: careCouncilSave, careRecount: careRecount, careRecountSave: careRecountSave, careRecountUndo: careRecountUndo, placeSave: placeSave, placeRemove: placeRemove, careMyCounts: careMyCounts, careFind: careFind, careLeadsSync: careLeadsSync, lifeList: lifeList, syncLifeList: syncLifeList, lifeAsk: lifeAsk, lifeAskWithdraw: lifeAskWithdraw, lifeAnswer: lifeAnswer, lifeAsks: lifeAsks, lifeTidy: lifeTidy, careConcernSave: careConcernSave,
    careConcernOk: careConcernOk, careOpen: careOpen, careGet: careGet, careTick: careTick, careSweep: careSweep, stats: stats, resyncDirectory: resyncDirectory, syncPastors: syncPastors, setStandIn: setStandIn, load: load, reset: reset, list: list, get: get, find: find, put: put, planSave: planSave, remove: remove, purge: purge, audit: audit, uid: uid, now: now,
    rosterConfig: rosterConfig, myIds: myIds, setRosterDue: setRosterDue,
    // A correction noted with no signal, saved with one tap (js/people/contact-note.js); never the waiting list
    contactNoteMay: contactNoteMay, contactNotes: contactNotes, contactNoteKeep: contactNoteKeep, contactNoteDrop: contactNoteDrop, contactNoteTold: contactNoteTold, contactNoteCount: contactNoteCount, contactNoteSave: contactNoteSave,
    // Roster reminders (js/remind.js): settings, each person's choices, the robot's copy of addresses, the app's own reminders
    reminders: reminders, setReminders: setReminders, setSms: setSms, remindPrefs: remindPrefs, setRemindPrefs: setRemindPrefs, syncRemindCopy: syncRemindCopy, remindTick: remindTick, openDue: openDue, mayOpenEarly: mayOpenEarly, openEarly: openEarly, startDrafts: startDrafts, rosterBlock: rosterBlock, setRosterBlock: setRosterBlock, publishRosterBlock: publishRosterBlock, awayPrompts: awayPrompts, awayAskWho: awayAskWho, askAway: askAway, backfillAssignmentState: backfillAssignmentState, setLeaderLateEdits: setLeaderLateEdits, setRosterMonth: setRosterMonth, markRosterTeam: markRosterTeam,
    acceptJoin: acceptJoin, removeServices: removeServices,
    // Phone notifications (js/push.js): docs/architecture/handover/push-device-opus.md
    pushSettings: pushSettings, setPush: setPush, pushWhy: pushWhy, pushHere: pushHere, pushMine: pushMine, pushSave: pushSave, pushRemove: pushRemove, pushSwitch: pushSwitch, onPushForget: onPushForget,
    // How someone serves (docs/architecture/handover/per-service-frequency-screens-sonnet.md): a screen never writes skills itself
    servePlan: servePlan, serveChange: serveChange, takeBreak: takeBreak, endBreak: endBreak, stopServing: stopServing, joinServing: joinServing, answerServing: answerServing, addServing: addServing, setServing: setServing, setLearning: setLearning,
    clearDrafts: clearDrafts, unmatched: unmatched, unmatchedNotes: unmatchedNotes,
    // Two people swap their dates (docs/architecture/handover/swap-dates-screens-sonnet.md)
    swapOn: swapOn, setSwapOn: setSwapOn, swapDates: swapDates, swapAsk: swapAsk, swapBack: swapBack, swapSee: swapSee, swapsOpen: swapsOpen, swapYes: swapYes, swapNo: swapNo, swapsBack: swapsBack, swapsBackSeen: swapsBackSeen, swapSays: swapSays,
    // Teams (groups with kind 'lineup'; docs/architecture/handover/teams-design.md, teams-screens-sonnet.md)
    staffIds: staffIds, rosterExtras: rosterExtras, setConflict: setConflict, setServeMany: setServeMany, setServeDouble: setServeDouble, mayLineups: mayLineups, saveLineup: saveLineup, removeLineup: removeLineup, putLineupOn: putLineupOn, takeLineupOff: takeLineupOff, askLineup: askLineup, answerLineupAsk: answerLineupAsk, groupsWithout: groupsWithout,
    // Serving together, Keep apart and private requests (docs/architecture/handover/serving-together-privacy-screens-sonnet.md)
    groupMay: groupMay, leaveGroup: leaveGroup, askApart: askApart, apartAsks: apartAsks, answerApart: answerApart, rosterOfficeIds: rosterOfficeIds, seesApartAsk: seesApartAsk, moveApart: moveApart,
    // Email to a group (js/mailout.js decides who; docs/ARCHITECTURE.md "Group email"). list('mailOut') after need('mailOut'): the sends this person may see
    mailData: mailData, mailWho: mailWho, mailDay: mailDay, mailOwn: mailOwn,
    mailQueue: mailQueue,   // on since the stop page (stop.html) was tried on the live database, 29 Dec 2026: with it the pages offer email to groups
    mailStop: mailStop, mailLeft: mailLeft, mailTidy: mailTidy,
    leaderWrite: leaderWrite, noteOnce: noteOnce, rosterOffice: rosterOffice, rosterLate: rosterLate, rosterLateKept: lateOnDevice, publishRosterMonth: publishRosterMonth, setTeamLeaders: setTeamLeaders, dropTeamLeader: dropTeamLeader, takeOff: takeOff, saveDeclineNote: saveDeclineNote,
    settings: settings, setSettings: setSettings, setAttendeeCan: setAttendeeCan, ministers: ministers, rosterTeam: rosterTeam, pettyApprovers: pettyApprovers, setRosterExtra: setRosterExtra, brochures: brochures, setBrochures: setBrochures, isAdmin: isAdmin, isPastor: isPastor, isRector: isRector, setLibrarians: setLibrarians, requestLibraryLoan: requestLibraryLoan, verifyLibraryLoan: verifyLibraryLoan, leave: leave, saveLeave: saveLeave, setUser: setUser, onChange: onChange, exportAll: exportAll,
    // The Library's reviews, scores and times borrowed (docs/architecture/handover/library-ratings-design.md)
    libraryLend: libraryLend, libraryReturn: libraryReturn, libraryLost: libraryLost, libraryLoanPurge: libraryLoanPurge, booksPatch: booksPatch, setCovers: setCovers, libraryOutSync: libraryOutSync,
    // The published roster on small pages (docs/architecture/handover/roster-pages-design.md; the functions above say what each gives)
    rosterBack: rosterBack, rosterAt: rosterAt, rosterMonths: rosterMonths, rosterHas: rosterHas, rosterBackHas: rosterBackHas, rosterMonthOf: rosterMonthOf, rosterOnPages: rosterOnPages, rosterHere: rosterHere, swapReady: swapReady,
    rosterPagesCheck: rosterPagesCheck, rosterPagesOff: rosterPagesOff, rosterPagesState: rosterPagesState,
    libraryPagesBuild: libraryPagesBuild, libraryPagesOff: libraryPagesOff, libraryCatalogueCheck: libraryCatalogueCheck, libraryPagesState: libraryPagesState, onLibraryPages: onLibraryPages,
    libraryStats: libraryStats, isLibrarian: librarianNow, reviewAllowed: reviewAllowed, reviewsFor: reviewsFor, myReview: myReview, reviewSave: reviewSave, reviewDelete: reviewDelete, reviewHide: reviewHide,
    reviewsLatest: reviewsLatest, reviewsHidden: reviewsHidden, reviewsUnname: reviewsUnname, reviewsForget: reviewsForget, reviewsDropBook: reviewsDropBook, reviewsBy: reviewsBy,
    borrowCount: borrowCount, borrowsFix: borrowsFix, borrowsCheck: borrowsCheck,
    // The song library (js/songs.js)
    songsOpen: songsOpen, songsReady: songsReady, songs: songs, songSave: songSave, songRemove: songRemove, songKeysWithout: songKeysWithout,
    standIn: standIn, standInSet: standInSet, standInsOld: standInsOld, standInTidy: standInTidy, standInsWithout: standInsWithout,
    resting: resting, awake: awake, isLive: function () { return LIVE; }, defaultRole: defaultRole, version: version,
    /** Usage (js/usage-record.js, js/mod-usage.js): everyone's records (live: Administrators and Pastors only; demo: none) and
     *  the signed-in person's own record. Both resolve quietly – null / false when they can't. */
    onVersion: function (fn) { versionListeners.push(fn); }, versions: versions, versionsWithout: versionsWithout, messagesUnname: messagesUnname, historyCan: historyCan, asRestore: asRestore, historyTidy: historyTidy, doneToday: doneToday, markToday: markToday,
    usageAll: function () { return LIVE && !offline() ? Live.useAll().catch(function () { return null; }) : Promise.resolve(null); },
    usageSave: function (pid, build) { return LIVE && !offline() ? Live.useSave(pid, build) : Promise.resolve(false); },
    /** Database use counted on this device, to go with that record (js/usage-record.js): what waits, and whether it was saved. */
    usageCounts: function (pid) { try { return LIVE ? Live.useTake(pid) : null; } catch (e) { console.warn('Counting', e && e.message); return null; } },   // never in the way of the usage record itself
    usageCounted: function (pid, sent, ok) { try { if (LIVE && sent) Live.useSent(pid, sent, ok); } catch (e) { console.warn('Counting', e && e.message); } },
    /** No internet (live mode only): Church & Trellis shows the copy kept on this device. Stage 1's everyday changes may still be
     *  made (they wait on the device and are sent when back online – js/offline.js); everything else is view-only until then. */
    offline: offline, OFFLINE_MSG: OFFLINE_MSG,
    /** The day's free data allowance is used up (roadmap 031): the message (with {time}) and when it starts again, in this
     *  device's own time ("10:00"). quotaView(): opened from this device's copy meanwhile, so it is view-only. */
    QUOTA_MSG: QUOTA_MSG, quotaReset: function () { return LIVE ? Live.quotaReset() : '10:00'; }, quotaView: function () { return LIVE && Live.quotaView(); },
    /** Privacy → Audit log: fetch the newest page of entries (more: the next page, "Load more"). Resolves { more } – are there
     *  older ones? Live, only when the page asks (it used to be 1,000 records on every sign-in); the demo has them all. */
    auditLoad: function (more) { return LIVE ? Live.auditPage(!!more) : Promise.resolve({ more: false }); },
    auditLoaded: function () { return !LIVE || Live.auditLoaded(); },
    auditMore: function () { return LIVE && Live.auditMore(); },
    /** Every audit entry about one record (e.g. 'people/p12'), newest first – for a person's "everything held about them". */
    auditFor: function (target) {
      if (!LIVE) return Promise.resolve(all('audit').filter(function (a) { return a.target === target; }));
      return offline() ? Promise.resolve(all('audit').filter(function (a) { return a.target === target; })) : Live.auditFor(target).catch(function () { return all('audit').filter(function (a) { return a.target === target; }); });
    },
    /** A list that is only fetched when a page needs it (live: 'books' – the Library). need() asks for it (once a visit; resolves when
     *  it has arrived), needed() says whether it has. The demo has everything already. */
    need: function (c) { return LIVE ? Live.need(c) : c === 'mailOut' ? mailNeed() : Promise.resolve(); },
    needed: function (c) { return !LIVE || Live.needed(c); },
    /** Can changes wait on this device while offline? (Not on a shared or public computer, not in the demo.) */
    savesOffline: function () { return LIVE && !Live.sharedComputer(); },
    /** The changes waiting to send: [{ path, what, at, error ('not-allowed' | 'failed'), clash }] (the person's own, on this device). */
    waiting: function () { return LIVE ? Live.outbox().map(function (x) { return { path: x.path, what: Offline.what(x.path), at: x.at, error: x.error || '', reason: x.reason || '', clash: !!x.clash }; }) : []; },
    onWaiting: function (fn) { if (LIVE) Live.onOut(fn); },
    /** Two people changed the same box: fn({ what, at, clashes: [{ key, mine, theirs }] }, answer) – answer({ key: 'mine' | 'theirs' }). */
    onClash: function (fn) { if (LIVE) Live.onClash(fn); },
    /** Throw away a waiting change that couldn't be sent. */
    dropWaiting: function (path) { if (LIVE) Live.outDrop(path); },
    sendWaiting: function () { return LIVE ? Live.sendWaiting() : Promise.resolve(); },
    /** "This is a shared or public computer – don't keep a copy on it" (remembered on this device only). */
    sharedComputer: function () { return LIVE && Live.sharedComputer(); },
    setSharedComputer: function (on) { return LIVE ? Live.setShared(!!on) : Promise.resolve(); },
    /** The languages the signed-in person checks translations for (their access-list entry; none while viewing as someone else). */
    reviewLangs: function () {
      if (previewRole) return [];
      if (LIVE) return ((Live.session() || {}).langs || []).slice();
      var me = user && get('people', user.id); return ((me && me.reviewLangs) || []).slice();
    },
    /** The signed-in person opened these messages (ids): they count as read on every device, and the sender sees it.
     *  Not while viewing as someone else (an Administrator's looking doesn't count as the person reading). */
    markRead: function (ids, pid) {
      if (previewRole || !pid) return;
      var any = false, seen = null, away = LIVE && offline();
      (ids || []).forEach(function (id) {
        var w = workedGet(id);
        if (w) { seen = seen || noteSeen(); if (seen.read.indexOf(id) < 0) seen.read.push(id); return; }   // a worked-out note: read on this device (offline too)
        if (away) return;
        var m = getRaw('messages', id), office = m && m.kind === 'office' && m.fromId !== pid && (isAdmin() || isPastor());
        if (!m || (m.readBy || []).indexOf(pid) >= 0 || ((m.to || []).indexOf(pid) < 0 && !office)) return;
        m.readBy = (m.readBy || []).concat([pid]); any = true;
        if (LIVE) Live.markRead(id);
      });
      if (seen) { noteSeen(seen); if (!any) changed(); }
      if (any) { save(); changed(); }
    },
    /** The signed-in person's device received these messages; only recipients and Office managers may mark them delivered. */
    markDelivered: function (ids, pid) {
      if (previewRole || !pid || (LIVE && offline())) return;
      var any = false;
      (ids || []).forEach(function (id) {
        var m = getRaw('messages', id), office = m && m.kind === 'office' && m.fromId !== pid && (isAdmin() || isPastor());   // a worked-out note has nobody to tell
        if (!m || (m.deliveredBy || []).indexOf(pid) >= 0 || ((m.to || []).indexOf(pid) < 0 && !office)) return;
        m.deliveredBy = (m.deliveredBy || []).concat([pid]); any = true;
        if (LIVE) Live.markDelivered(id);
      });
      if (any) { save(); changed(); }
    },
    /** Someone left a care group: their card there goes (careGroups/{gid}/share/{pid}). */
    careUnshare: function (gid, pid) {
      if (blocked()) return;
      db.careShare = all('careShare').filter(function (x) { return !(x.personId === pid && x.groupId === gid); });
      if (LIVE) Live.unshare(gid, pid); save(); changed();
    },
    /** "View as": an Administrator sees Church & Trellis as another role would (Pastor, Roster coordinator, Children's ministry, Member).
     *  Live, only what that role may load is loaded (less, never more: not pastoral or medical notes, which Administrators may not
     *  read). Nothing can be saved meanwhile. librarian: as a Church Partner who is a librarian (Administrators only). Not remembered: signing in again or refreshing returns to Administrator. */
    preview: function (r, careGroup, librarian) {
      if (arguments.length) {
        var was = previewRole, wasCare = previewCare, wasLib = previewLib; r = r === 'admin' ? '' : r || ''; careGroup = r ? careGroup || '' : '';
        librarian = !!r && !!librarian && !careGroup;
        // Administrators, and the Senior Pastor (Rector, Settings → What Pastors can do) – never as an Administrator
        var real = LIVE ? Live.session() || {} : {}, rector = real.role === 'pastor' && !!real.personId && real.personId === ((db.settings || {}).seniorPastorId || '');
        if (r && LIVE && real.role !== 'admin' && !rector) return previewRole;
        // a librarian sees every loan and the library checks: only someone whose own sign-in may read those (firestore.rules librarian())
        if (librarian && LIVE && real.role !== 'admin' && ((db.settings || {}).librarianIds || []).indexOf(real.personId) < 0) return previewRole;
        if (r !== was || careGroup !== wasCare || librarian !== wasLib) {
          var who = function (x, g, lib) { return g ? 'carer of the care group ' + ((get('careGroups', g) || {}).name || g) : lib ? 'librarian (' + x + ')' : x; };
          if (was) audit('Stopped viewing as ' + who(was, wasCare, wasLib), 'settings');
          previewRole = ''; previewCare = ''; previewLib = false;
          if (r) audit('Started viewing Church & Trellis as ' + who(r, careGroup, librarian) + ' (nothing saved meanwhile)', 'settings');
          previewRole = r; previewCare = careGroup; previewLib = librarian;
          if (LIVE) Live.preview(); else changed();
        }
      }
      return previewRole;
    },
    /** "View as" a carer: the care group being looked at ('' otherwise). */
    previewCare: function () { return previewCare; },
    /** "View as" a librarian: true while an Administrator looks at Church & Trellis as a librarian (a Church Partner named in
     *  settings.librarianIds) would – every loan, Librarian tools, the Library checks card. Read-only like every preview. */
    previewLibrarian: function () { return previewLib; },
    // What a screen does by itself at an opening waits for the database (Live.whenSure); the demo's records are all here
    isSure: function (lists) { return LIVE ? Live.isSure(lists) : !previewRole; },
    whenSure: function (lists, ms) { return LIVE ? Live.whenSure(lists, ms) : Promise.resolve(!previewRole); },
    byApp: function (fn) { return LIVE ? Live.byApp(fn) : fn(); },
    draftEnd: LIVE ? Live.draftEnd : null,   // a started application that is never sent (js/people/apply.js); not in the demo
    detailsNow: function (pid) { return LIVE ? Live.detailsNow(pid) : Promise.resolve(get('people', pid)); },
    whenSaved: function (ms) { return LIVE ? Live.whenSaved(ms) : Promise.resolve(); },
    /** Photos are kept apart from the person (photos/{id}) and fetched only when shown; the person's card says which version there is. */
    photo: function (pid) {
      if (LIVE) return Live.photoGet(pid);
      var x = ((db && db.photos) || []).filter(function (o) { return o.id === pid; })[0]; return Promise.resolve(x ? x.data : '');
    },
    /** A person's ID number (Administrators only; the person may see their own). Kept apart, never loaded with the rest. */
    /** Sign-in codes (Administrators): a new code for a person → { code, expires }; their PIN sign-ins; switch one off.
     *  The demo makes a code that can't be used (there is no sign-in in the demo). */
    codeGive: function (pid, name, mobile, dial) {
      if (blocked()) return Promise.reject(new Error('view only'));
      if (!isAdmin()) return Promise.reject(new Error('Only an Administrator can give sign-in codes.'));
      if (LIVE) return Live.codeGive(pid, name, mobile, dial);
      var A = '23456789ABCDEFGHJKMNPQRSTUVWXYZ', c = ''; for (var i = 0; i < 8; i++) c += A[Math.floor(Math.random() * A.length)];
      return Promise.resolve({ code: c, expires: Date.now() + 14 * 864e5 });
    },
    devicesOf: function (pid) { return LIVE && isAdmin() ? Live.devicesOf(pid) : Promise.resolve([]); },
    deviceRemove: function (uid) { if (blocked()) return Promise.reject(new Error('view only')); return LIVE ? Live.deviceRemove(uid) : Promise.resolve(); },
    idNumber: function (pid) {
      if (LIVE) return Live.idGet(pid);
      var x = ((db && db.idNumbers) || []).filter(function (o) { return o.id === pid; })[0]; return Promise.resolve(x ? x.value : '');
    },
    /** Every ID number, { personId: value }: Administrators only, for an advanced search on ID number – never kept or shown. */
    idNumbers: function () {
      if (LIVE) return Live.idAll();
      var o = {}; ((db && db.idNumbers) || []).forEach(function (x) { o[x.id] = x.value; }); return Promise.resolve(o);
    },
    setIdNumber: function (pid, v, auditText) {
      if (blocked()) return Promise.resolve();
      v = String(v || '').replace(/\s+/g, '');
      if (!LIVE) { db.idNumbers = (db.idNumbers || []).filter(function (o) { return o.id !== pid; }); if (v) db.idNumbers.push({ id: pid, value: v }); save(); }
      if (auditText) audit(auditText, 'people/' + pid);
      return LIVE ? Live.idSet(pid, v) : Promise.resolve();
    },
    setPhoto: function (pid, data, auditText) {
      if (blocked()) return Promise.resolve();
      var p = get('people', pid); if (!p) return Promise.resolve();
      p = copy(p); if (data) p.photo = now() + ' ' + Math.random().toString(36).slice(2, 6); else delete p.photo;
      var done = LIVE ? Live.photoSet(pid, data) : Promise.resolve((function () {
        db.photos = (db.photos || []).filter(function (o) { return o.id !== pid; }); if (data) db.photos.push({ id: pid, data: data });
      })());
      put('people', p, auditText);
      return done;
    },
    /** A library item's cover picture (a small JPEG as a data: address), fetched only when it is shown. '' when there is none. */
    cover: function (id) {
      if (LIVE) return Live.coverGet(id, (get('books', id) || {}).cover || '');
      var x = ((db && db.covers) || []).filter(function (o) { return o.id === id; })[0]; return Promise.resolve(x ? x.data : '');
    },
    /** Change a library item's cover ('' = take it away); the item records which version it has, so phones fetch the new one. */
    setCover: function (id, data, auditText) {
      if (blocked()) return Promise.resolve();
      var b = get('books', id); if (!b) return Promise.resolve();
      b = copy(b); if (data) b.cover = now() + ' ' + Math.random().toString(36).slice(2, 6); else delete b.cover;
      var done = LIVE ? Live.coverSet(id, data) : Promise.resolve((function () {
        db.covers = (db.covers || []).filter(function (o) { return o.id !== id; }); if (data) db.covers.push({ id: id, data: data });
      })());
      put('books', b, auditText);
      return done;
    },
    /**
     * Petty cash (js/petty.js; docs/PETTY-CASH-PLAN.md). The screens make every change with Petty (Petty.submit, Petty.approve…)
     * and save it here. Saving moves the tin's running total in the same write. opts: { slip: the slip's photo (a small JPEG as a
     * data: address, about 300 KB at most), allowBelow: a Keeper lets the tin go below zero }. Resolves with the entry as saved;
     * rejects (with a message to show) when the rules or the tin's cash refuse it. Works only online (as every change does).
     */
    pettySave: function (entry, opts) {
      opts = opts || {};
      // Offline, a spender's own spend (a draft, cash taken, sent with its slip) waits on the phone; anything else needs a connection
      var was = entry.id ? get('pettyEntries', entry.id) : null;
      if (was && ['draft', 'cash-out', 'sent-back'].indexOf(was.status) < 0 ? blocked() : blocked('pettyEntries', entry)) return Promise.reject(new Error('view only'));
      var e = copy(entry), isNew = !e.id || !get('pettyEntries', e.id), tinNow = get('pettyTins', e.tin);
      // a closed month is locked (the rules refuse it too): say so here rather than send it to be refused
      var toNow = e.type === 'transfer' ? get('pettyTins', e.toTin) : null;
      if ((tinNow && (!Petty.isOpen(tinNow, e.date) || (was && was.status !== 'draft' && !Petty.isOpen(tinNow, was.date)))) || (toNow && !Petty.isOpen(toNow, e.date))) {
        var shut = new Error('Its month is closed: put it right in this month instead.'); shut.petty = true; return Promise.reject(shut);
      }
      if (!e.id) e.id = uid('pc');
      e.updatedAt = now(); if (isNew) e.createdAt = e.createdAt || now();
      if (opts.slip) e.slipAt = now();
      if (opts.slip && opts.slip.length > 400000) return Promise.reject(new Error('The photo is too big. Please take it again.'));
      var done = function (saved) {
        var o = copy(saved); o.id = e.id;
        db.pettyEntries = all('pettyEntries').filter(function (x) { return x.id !== e.id; }).concat([o]);
        if (!LIVE && opts.slip) demoFiles['petty:' + e.id] = opts.slip;
        // a transfer is a Keeper's change to two tins: it goes into the audit log (spends carry their own record on the entry)
        if (o.type === 'transfer') audit('Petty cash: a transfer between wallets was ' + (o.status === 'approved' ? 'approved' : o.status === 'voided' ? 'voided' : (was ? 'given its first approval' : 'recorded')), 'pettyEntries/' + e.id);
        save(); changed(); return o;
      };
      if (LIVE && offline()) return Live.pettyQueue(e.id, e, opts.slip || '').then(done);
      // Live: the tin's new total comes back from the database by itself (its listener)
      if (LIVE) return Live.pettySave(e.id, e, isNew, opts.slip || '', !!opts.allowBelow).then(done, function (x) { if (!x || !x.petty) err(x, 'save this'); throw x; });
      try {   // the demo: the same sums on this browser's copy
        var tin = get('pettyTins', e.tin); if (!tin) throw new Error('This wallet no longer exists.');
        if (e.type === 'transfer') {
          var to = get('pettyTins', e.toTin); if (!to) throw new Error('This wallet no longer exists.');
          var old = isNew ? null : get('pettyEntries', e.id), mv = Petty.transferMove(tin, to, old, e, e.id);
          e.step = mv ? mv.from.steps : (old ? old.step || 0 : 0); e.toStep = mv ? mv.to.steps : (old ? old.toStep || 0 : 0);
          if (mv) { Object.assign(tin, mv.from); Object.assign(to, mv.to); }
          return Promise.resolve(done(e));
        }
        var move = Petty.tinMove(tin, isNew ? null : get('pettyEntries', e.id), e, e.id, !!opts.allowBelow);
        e.step = move ? move.steps : (isNew ? 0 : (get('pettyEntries', e.id).step || 0));
        if (move) { if (move.cash < 0) e.belowZero = true; tin.cash = move.cash; tin.steps = move.steps; tin.lastEntry = e.id; }
        return Promise.resolve(done(e));
      } catch (x) { return Promise.reject(x); }
    },
    /** The name shown on petty cash records for a person (pettyNames/{id}): written by the person, or by a Keeper or Administrator. */
    pettyName: function (id, name) {
      name = String(name || '').trim().slice(0, 100);
      var was = get('pettyNames', id); if (!id || !name || quietNo() || (was && was.name === name)) return Promise.resolve(false);
      var o = { id: id, name: name, updatedAt: now() }; if (!was) o.createdAt = o.updatedAt; else o.createdAt = was.createdAt || o.updatedAt;
      var keep = function () { db.pettyNames = all('pettyNames').filter(function (x) { return x.id !== id; }).concat([o]); save(); changed(); return true; };
      return LIVE ? Live.quietWrite('pettyNames/' + id, o).then(function (ok) { return ok ? keep() : false; }) : Promise.resolve(keep());
    },
    /** Create or change a tin (Keepers and Administrators). Its running total is never changed here. */
    pettyTinSave: function (tin, auditText) {
      if (blocked()) return Promise.reject(new Error('view only'));
      var t = copy(tin), old = t.id ? get('pettyTins', t.id) : null;
      if (!t.id) t.id = uid('pt');
      t.updatedAt = now(); if (!old) { t.createdAt = now(); t.cash = 0; t.steps = 0; t.lastEntry = ''; } else { t.cash = old.cash || 0; t.steps = old.steps || 0; t.lastEntry = old.lastEntry || ''; }
      t.by = user ? user.id : '';
      db.pettyTins = all('pettyTins').filter(function (x) { return x.id !== t.id; }).concat([t]);
      audit(auditText || ('Petty cash: ' + (old ? 'changed' : 'added') + ' the wallet "' + t.name + '"'), 'pettyTins/' + t.id);
      save(); changed();
      return LIVE ? Live.pettyTinSave(t, !old).then(function () { return t; }, function (x) { err(x, 'save this wallet'); throw x; }) : Promise.resolve(t);
    },
    /**
     * A tin's own-spend switch (stage 3; Administrators and the Rector – the rules say so too). value: true (allowed on this tin),
     * false (not on this tin) or null (the tin follows the church's setting). Audit-logged. Needs a connection.
     */
    pettyTinSwitch: function (tinId, value) {
      if (blocked()) return Promise.reject(new Error('view only'));
      var t = get('pettyTins', tinId); if (!t) return Promise.reject(new Error('This wallet no longer exists.'));
      var n = copy(t); if (value === null) delete n.selfApprove; else n.selfApprove = !!value; n.updatedAt = now();
      db.pettyTins = all('pettyTins').map(function (x) { return x.id === tinId ? n : x; });
      audit('Petty cash: own-spend approval on the wallet "' + (t.name || '') + '" set to ' + (value === null ? 'the church’s setting' : value ? 'allowed' : 'not allowed'), 'pettyTins/' + tinId);
      save(); changed();
      return LIVE ? Live.pettyTinSwitch(tinId, value === null ? null : !!value).then(function () { return n; }, function (x) { err(x, 'save this'); throw x; }) : Promise.resolve(n);
    },
    /**
     * Close a month on a tin after counting the cash (a Keeper; stage 2). make(tin) is Petty.closeMonth for the tin as the database
     * has it now; resolves to { month, adjust }. Needs a connection.
     */
    pettyClose: function (tinId, make) {
      if (blocked()) return Promise.reject(new Error('view only'));
      var done = function (r) {
        db.pettyMonths = all('pettyMonths').filter(function (x) { return x.id !== r.month.tin + '_' + r.month.month; }).concat([Object.assign({ id: r.month.tin + '_' + r.month.month }, r.month)]);
        if (r.adjust) db.pettyEntries = all('pettyEntries').concat([r.adjust]);
        db.pettyTins = all('pettyTins').map(function (t) { return t.id === tinId ? Object.assign({}, t, { closedTo: r.month.month }) : t; });
        audit('Petty cash: closed ' + r.month.month + ' on a wallet' + (r.month.difference ? ' (the count differed)' : ''), 'pettyTins/' + tinId);
        save(); changed(); return r;
      };
      if (LIVE) return Live.pettyClose(tinId, make).then(done, function (x) { if (!x || !x.petty) err(x, 'close this month'); throw x; });
      try {
        var tin = get('pettyTins', tinId); if (!tin) throw new Error('This wallet no longer exists.');
        var r = make(tin); if (r.adjust) { r.adjust = Object.assign({ id: uid('pa') }, r.adjust); r.month.adjust = r.adjust.id; }
        return Promise.resolve(done(r));
      } catch (x) { return Promise.reject(x); }
    },
    /** The second person confirms a closed month (Petty.confirmMonth gives the record as it becomes). */
    pettyConfirm: function (m) {
      if (blocked()) return Promise.reject(new Error('view only'));
      db.pettyMonths = all('pettyMonths').map(function (x) { return x.id === m.id ? copy(m) : x; });
      audit('Petty cash: confirmed the count for ' + m.month, 'pettyMonths/' + m.id);
      save(); changed();
      return LIVE ? Live.pettyConfirm(m.id, m.confirmedBy).catch(function (x) { err(x, 'confirm this month'); throw x; }) : Promise.resolve();
    },
    /** What this person's spends waiting on the phone will do to a tin's cash (0 when nothing waits). */
    pettyPending: function (tinId) { return LIVE ? Live.pettyPending(tinId) : 0; },
    /** A spend's slip photo (a data: address), fetched only when it is opened; '' when there is none or it may not be seen. */
    pettySlip: function (id) {
      if (LIVE) return Live.pettySlipGet(id);
      return Promise.resolve(demoFiles['petty:' + id] || '');
    },
    /** Throw away one's own draft (and its photo). Anything sent for approval is never deleted – it is voided instead. */
    pettyDeleteDraft: function (id) {
      var e = get('pettyEntries', id);
      if (blocked('pettyEntries', e)) return Promise.reject(new Error('view only'));
      if (!e || e.status !== 'draft') return Promise.reject(new Error('Only a draft can be thrown away.'));
      db.pettyEntries = all('pettyEntries').filter(function (x) { return x.id !== id; }); delete demoFiles['petty:' + id];
      save(); changed();
      if (LIVE && offline()) return Live.pettyQueueDelete(id, !!e.slipAt);
      return LIVE ? Live.pettyDraftDelete(id, !!e.slipAt) : Promise.resolve();
    },
    /** A Marketplace listing's photos (small JPEGs as data: addresses), fetched only when it is opened. [] when there are none. */
    listingPhotos: function (id) {
      if (LIVE) return Live.picsGet(id);
      var x = ((db && db.marketPhotos) || []).filter(function (o) { return o.id === id; })[0]; return Promise.resolve(x ? (x.data || []).slice() : []);
    },
    /** Change a listing's photos ([] = none). Saved after the listing itself (the rules check who posted it). */
    setListingPhotos: function (id, list) {
      if (blocked()) return Promise.resolve();
      if (LIVE) return Live.picsSet(id, list || []);
      db.marketPhotos = (db.marketPhotos || []).filter(function (o) { return o.id !== id; }); if (list && list.length) db.marketPhotos.push({ id: id, data: list.slice() });
      save(); return Promise.resolve();
    },
    /** What it takes to become a Church Partner, for everyone to read: { text, link, name, type, data } or null.
     *  Written by Administrators, Pastors with the "settings" tick and the Senior Pastor (Rector). */
    partnerRequirements: function () {
      if (LIVE) return Live.reqGet().catch(function () { return null; });
      var x = db && db.partnerReq ? copy(db.partnerReq) : null;
      if (x && x.demoFile) { x.data = demoFiles.partnerReq || ''; delete x.demoFile; if (!x.data) { delete x.name; delete x.type; } }
      return Promise.resolve(x);
    },
    setPartnerRequirements: function (p, auditText) {
      if (blocked()) return Promise.reject(new Error('view only'));
      if (p) { p = copy(p); p.updatedAt = now(); p.by = user ? ((user.preferredName || user.firstName) + ' ' + user.lastName) : ''; }
      if (auditText) audit(auditText, 'partnerInfo/requirements');
      if (LIVE) return Live.reqSet(p);
      if (p && p.data && p.data.length > 400000) { demoFiles.partnerReq = p.data; p = copy(p); p.data = ''; p.demoFile = true; } else delete demoFiles.partnerReq;
      db.partnerReq = p; save(); changed(); return Promise.resolve();
    },
    /** The library's policy for everyone to read: { text, name, type, data } (an attached file as base64), or null. */
    libraryPolicy: function () {
      if (LIVE) return Live.policyGet().catch(function () { return null; });
      var x = db && db.libraryPolicy ? copy(db.libraryPolicy) : null;
      if (x && x.demoFile) { x.data = demoFiles.libraryPolicy || ''; delete x.demoFile; if (!x.data) { delete x.name; delete x.type; } }
      return Promise.resolve(x);
    },
    setLibraryPolicy: function (p, auditText) {
      if (blocked()) return Promise.reject(new Error('view only'));
      if (p) { p = copy(p); p.updatedAt = now(); p.by = user ? ((user.preferredName || user.firstName) + ' ' + user.lastName) : ''; }
      if (auditText) audit(auditText, 'libraryPolicy/policy');
      if (LIVE) return Live.policySet(p);
      if (p && p.data && p.data.length > 400000) { demoFiles.libraryPolicy = p.data; p = copy(p); p.data = ''; p.demoFile = true; } else delete demoFiles.libraryPolicy;   // the browser's storage is small
      db.libraryPolicy = p; save(); changed(); return Promise.resolve();
    },
    /** The Archive: a record's file as parts of base64 (js/archive.js). Kept apart from the record and fetched only when opened.
     *  The demo keeps files only until the page is closed (this browser's storage is too small for them). */
    saveFile: function (id, parts, had) {
      if (blocked()) return Promise.reject(new Error('view only'));
      if (!archiveCanManage()) { var denied = new Error('Missing or insufficient permissions.'); denied.code = 'permission-denied'; return Promise.reject(denied); }
      if (LIVE) return Live.fileSave(id, parts, had);
      demoFiles[id] = parts.slice(); if (!parts.length) delete demoFiles[id]; return Promise.resolve();
    },
    loadFile: function (id, n) {
      if (!archiveSees(get('archive', id))) { var denied = new Error('Missing or insufficient permissions.'); denied.code = 'permission-denied'; return Promise.reject(denied); }
      if (LIVE) return Live.fileLoad(id, n);
      return demoFiles[id] ? Promise.resolve(demoFiles[id].slice()) : Promise.reject(new Error('not kept'));
    },
    loadArchivePreview: function (id, n) {
      var record = get('archive', id);
      if (!archiveSees(record)) {
        var denied = new Error('Missing or insufficient permissions.'); denied.code = 'permission-denied'; return Promise.reject(denied);
      }
      if (LIVE) return Live.filePreviewLoad(id, n);
      return demoFiles[id] ? Promise.resolve(demoFiles[id].slice()) : Promise.reject(new Error('not kept'));
    },
    publishApplicationDocument: function (record) {
      if (blocked()) return Promise.reject(new Error('view only'));
      if (!isAdmin()) return Promise.reject(new Error('Only an Administrator can publish a document to the membership form.'));
      var r = copy(record), old = get('applicationDocuments', r.id), data = { title: r.title, date: r.date || '', link: r.link || '',
        fileName: r.file ? r.file.name : '', fileType: r.file ? r.file.type || '' : '', parts: r.file ? +r.file.parts || 0 : 0,
        fileVersion: r.file && r.file.parts ? uid('apv') : '' };
      var loaded = r.file && r.file.parts ? Store.loadFile(r.id, r.file.parts) : Promise.resolve([]);
      return loaded.then(function (parts) {
        if (LIVE) return Live.applicationDocumentSave(r.id, data, parts, old || {});
        db.applicationDocuments = all('applicationDocuments').filter(function (x) { return x.id !== r.id; }).concat([Object.assign({ id: r.id }, data)]);
        save(); changed(); return undefined;
      });
    },
    removeApplicationDocument: function (id, parts) {
      if (blocked()) return Promise.reject(new Error('view only'));
      if (!isAdmin()) return Promise.reject(new Error('Only an Administrator can remove a document from the membership form.'));
      var old = get('applicationDocuments', id) || { parts: parts || 0, fileVersion: '' };
      if (LIVE) return Live.applicationDocumentRemove(id, old);
      db.applicationDocuments = all('applicationDocuments').filter(function (x) { return x.id !== id; });
      save(); changed(); return Promise.resolve();
    },
    loadApplicationDocumentFile: function (id) {
      var doc = get('applicationDocuments', id);
      if (!doc || !doc.parts) return Promise.reject(new Error('This document has no published file.'));
      if (LIVE) {
        if (!doc.fileVersion) return Promise.reject(new Error('The published file is not available.'));
        return Live.applicationDocumentFile(id, doc.fileVersion, doc.parts);
      }
      return demoFiles[id] ? Promise.resolve(demoFiles[id].slice()) : Promise.reject(new Error('The demo keeps files only until you close the page.'));
    },
    /** A small setting kept on this device only (e.g. the language), also before signing in. Not church data. */
    pref: function (k, v) {
      try { if (arguments.length > 1) localStorage.setItem('church_hub_pref_' + k, v); return localStorage.getItem('church_hub_pref_' + k) || ''; } catch (e) { return ''; }
    },
    onRemoteChange: function (fn) { remoteListeners.push(fn); }, onError: function (fn) { errorListeners.push(fn); },
    onLeaveChange: function (fn) { leaveHooks.push(fn); },
    setRobot: function (email, uid, oldEmail) { if (blocked()) return Promise.resolve(); return LIVE ? Live.setRobot(email, uid, oldEmail) : Promise.resolve(); },
    live: { stampOld: function () { return Live.stampOld(); }, messagesTidy: function () { return Live.messagesTidy(); }, claimCode: Live.claimCode, confirmCode: Live.confirmCode, begin: Live.begin, signInPin: Live.signInPin, cancelCode: Live.cancelCode, isCodeSession: Live.isCodeSession,
      choose: Live.choose, household: Live.household, boot: Live.boot, google: Live.google, emailLink: Live.emailLink, finishEmailLink: Live.finishEmailLink, isEmailLink: Live.isEmailLink, pendingEmail: Live.pendingEmail,
      signOut: Live.signOut,
      setup: Live.setup, session: Live.session } };
})();
