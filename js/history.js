/* Church & Trellis – Undo and Version history: the rules (pure, no screens; tested in tests/history.test.js).
 * Screens: js/history-ui.js. The data layer (where versions are kept, who may read them) is Opus's part:
 * docs/architecture/handover/history-opus.md.
 *
 * Two things, both built on one "version" record:
 *   - Undo: the last few changes made on THIS device, undone with one tap ("Undo" beside the toast).
 *   - Version history: every earlier version of a record (a person, a household, a service…), kept for 90 days, like Google Docs –
 *     see what changed and who changed it, and put the record back as it was.
 *
 * A version ("entry"):
 *   { id, c: 'people', rid: <record id>, at: 'YYYY-MM-DD HH:MM', by: <person id>, byName: 'Name', kind: 'edit' | 'add' | 'remove' | 'restore',
 *     before: <the record as it was, or null for 'add'>, after: <the record as it became, or null for 'remove'>,
 *     fields: ['firstName', 'details.email'] }       // what changed, so the list can say it without opening both records
 *
 * Privacy: the snapshot never carries what the record keeps private (SKIP below: medical notes, ID, photo). Administrators and Pastors
 * read versions; whoever makes a change writes its version (firestore.rules, history). Kept 90 days (POPIA "Version history").
 */
var History = (function () {
  'use strict';
  var TX = function (s) { return s; };   // a text kept in a list, translated where it is shown (the language test checks it)
  var KEEP_DAYS = 90, KEEP_LAST = 50, MERGE_MIN = 10, UNDO_MAX = 20, UNDO_MIN = 30;

  /** The collections whose records have a history, and the plain word for one of them. */
  var COVER = {
    people: 'person', families: 'household', careGroups: 'group', services: 'service', positions: 'position', teams: 'department',
    groups: 'group', customGroups: 'group', leaderBodies: 'leadership group', events: 'event', books: 'book', studies: 'study'
  };
  /** Never copied into a version. */
  var SKIP = ['updatedAt', 'createdAt', 'medical', 'photo', 'idNumber', 'pin', 'pinHash'];
  /** Worked out on the phone from other records (the directory, the access list), not changed by anyone: never copied or compared.
   *  leadSince: when a department's new leader was chosen, only for the message on their own phone (Store.setTeamLeaders).
   *  known: what the people serving at a service were told of its time and venue (js/roster.js setPlace): an Undo of the time doesn't change that. */
  var NOISE = ['known', 'inDirectory', 'nameOnly', 'appRole', 'shareAddress', 'shareSpouse', 'birthDay', 'weddingDay', 'employed', 'leadSince'];   // employed: from the staff details (js/roster.js employed)

  function covered(c) { return Object.prototype.hasOwnProperty.call(COVER, c); }
  function copy(x) { return x === undefined ? undefined : JSON.parse(JSON.stringify(x)); }
  /** Nothing, '', [] and {} all mean "not filled in" (a record saved on one phone and read back on another may carry either). */
  function empty(v) { return v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length) || (typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).some(function (k) { return !empty(v[k]); })); }
  function canon(x) {
    if (empty(x)) return 'null';
    if (typeof x !== 'object') return JSON.stringify(x);
    if (Array.isArray(x)) return '[' + x.map(canon).join(',') + ']';
    return '{' + Object.keys(x).sort().filter(function (k) { return !empty(x[k]); }).map(function (k) { return JSON.stringify(k) + ':' + canon(x[k]); }).join(',') + '}';
  }
  function same(a, b) { return canon(a) === canon(b); }
  function minutes(at) { return Date.parse(String(at).replace(' ', 'T') + 'Z') / 60000; }

  /** The record as it goes into a version: a copy without the private parts. */
  function strip(rec) {
    if (!rec) return null;
    var out = copy(rec);
    SKIP.concat(NOISE).forEach(function (k) { delete out[k]; });
    return out;
  }

  /** What changed between two records, as field names ('firstName', 'details.email'). One level into `details`; arrays and other objects count as one field. */
  function changed(before, after) {
    var a = strip(before) || {}, b = strip(after) || {}, out = [];
    Object.keys(Object.assign({}, a, b)).sort().forEach(function (k) {
      if (k === 'details' && a[k] && b[k] && typeof a[k] === 'object' && typeof b[k] === 'object') {
        Object.keys(Object.assign({}, a[k], b[k])).sort().forEach(function (d) { if (!same(a[k][d], b[k][d])) out.push('details.' + d); });
      } else if (!same(a[k], b[k])) out.push(k);
    });
    return out;
  }

  /** The version to keep for a change – or null when nothing that matters changed (or the collection has no history). */
  function entry(c, before, after, who, at, id) {
    if (!covered(c) || (!before && !after)) return null;
    var kind = !before ? 'add' : !after ? 'remove' : 'edit';
    var fields = kind === 'edit' ? changed(before, after) : [];
    if (kind === 'edit' && !fields.length) return null;
    var rid = (after || before).id;
    return { id: id || ('h' + minutes(at) + '-' + rid), c: c, rid: rid, at: at, by: (who && who.id) || '', byName: (who && who.name) || '',
      kind: kind, before: strip(before), after: strip(after), fields: fields };
  }

  /** The parts of a service that are its Service plan (js/order.js): the items, the green light, what changed since it was sent. */
  var PLAN = ['order', 'orderOk', 'orderLog'];
  function plans(c, fields) { return c === 'services' && (fields || []).some(function (f) { return PLAN.indexOf(f) >= 0; }); }

  /** Saving as you type makes many small changes: the same person changing the same record within 10 minutes becomes one version.
   *  Returns the entry to keep – `prev` (the latest kept for this record) widened to cover `next` – or `next` itself when they should stay apart.
   *  A Service plan and the rest of its service (date, time, cancelled) never join: a plan has no Undo (mayUndo), the rest keeps its own,
   *  and that Undo must not carry an older plan. So two changes of the time stay apart too when someone else saved the plan in between. */
  function merge(prev, next) {
    if (!prev || !next || prev.c !== next.c || prev.rid !== next.rid || prev.by !== next.by) return next;
    if (prev.kind !== 'edit' || next.kind !== 'edit') return next;
    if (minutes(next.at) - minutes(prev.at) > MERGE_MIN) return next;
    var fields = changed(prev.before, next.after), plan = plans(next.c, next.fields);
    if (plans(prev.c, prev.fields) !== plan || (!plan && plans(next.c, fields))) return next;
    if (!fields.length) return null;   // changed and changed back: nothing to keep (and prev should go)
    return { id: prev.id, c: prev.c, rid: prev.rid, at: next.at, by: prev.by, byName: prev.byName, kind: 'edit', before: prev.before, after: next.after, fields: fields };
  }

  /** The versions of one record, newest first. */
  function forRecord(entries, c, rid) {
    return (entries || []).filter(function (e) { return e && e.c === c && e.rid === rid; })
      .sort(function (a, b) { return a.at < b.at ? 1 : a.at > b.at ? -1 : a.id < b.id ? 1 : -1; });
  }

  /** The oldest moment still kept: 90 days before `nowAt`, written the same way ('YYYY-MM-DD HH:MM'), so the database can be asked for older ones. */
  function cutoff(nowAt) { return new Date((minutes(nowAt) - KEEP_DAYS * 1440) * 60000).toISOString().slice(0, 16).replace('T', ' '); }
  /** What to throw away: every version older than 90 days, and a busy record's versions beyond its newest 50 (so one record can't fill
   *  the church's database). Returns the ids to delete. */
  function prune(entries, nowAt) {
    var cut = cutoff(nowAt), rank = {}, out = [];
    (entries || []).slice().sort(function (a, b) { return a.at < b.at ? 1 : -1; }).forEach(function (e) {
      var k = e.c + '/' + e.rid; rank[k] = (rank[k] || 0) + 1;
      if (e.at < cut || rank[k] > KEEP_LAST) out.push(e.id);
    });
    return out;
  }

  /** Has someone changed the record since this version was made? Then putting it back would undo their work too. */
  function moved(current, e) { return same(strip(current), strip(e.after)); }

  /** Putting a version back. Returns { action: 'put' | 'remove' | 'none', record, newer }.
   *  - an edit: the fields that change changed go back to their `before` (the rest stays as it is now)
   *  - a removal: the record comes back as its `before`
   *  - an addition: the record is taken out again
   *  `fields` (optional) puts back only those fields, leaving the rest as they are now – "just the phone number".
   *  `newer` is true when the record has been changed since that version (the screen says so, and asks). */
  function restore(current, e, fields) {
    var newer = e.kind !== 'remove' && !!current && !moved(current, e);
    if (e.kind === 'add') return current ? { action: 'remove', record: current, newer: newer } : { action: 'none', record: null, newer: false };
    if (!e.before) return { action: 'none', record: null, newer: newer };
    var rec;
    // An edit puts back only what that change changed (its `fields`), never the rest of `before`: a version a member
    // kept of their own change can't slip anything else in when an Administrator goes back to it.
    if (!(fields && fields.length) && e.kind === 'edit' && current) {
      fields = Array.isArray(e.fields) ? e.fields : [];
      if (!fields.length) return { action: 'none', record: null, newer: newer };
    }
    if (fields && fields.length && current) {
      rec = copy(current);
      fields.forEach(function (f) {
        var p = f.split('.');
        if (p.length === 2) {
          rec[p[0]] = rec[p[0]] || {};
          if (e.before[p[0]] && p[1] in e.before[p[0]]) rec[p[0]][p[1]] = copy(e.before[p[0]][p[1]]); else delete rec[p[0]][p[1]];
        } else if (p[0] in e.before) rec[p[0]] = copy(e.before[p[0]]); else delete rec[p[0]];
      });
    } else {
      rec = copy(e.before);
      if (current) SKIP.concat(NOISE).forEach(function (k) { if (k in current) rec[k] = copy(current[k]); });   // private and worked-out parts stay as they are now (they aren't in the version)
    }
    rec.id = e.rid;
    return { action: 'put', record: rec, newer: newer };
  }

  /* ---------- Undo: this device, this session ---------- */
  var stack = [];
  function undoPush(e, nowMs) {
    if (!e) return;
    var top = stack[stack.length - 1];
    if (top && top.e.id === e.id) stack.pop();   // saving as you type: the version grew – Undo takes back the whole of it at once
    stack.push({ e: e, ms: nowMs === undefined ? Date.now() : nowMs });
    if (stack.length > UNDO_MAX) stack.shift();
  }
  /** The change an Undo button would take back (the latest, within 30 minutes), or null. */
  function undoPeek(nowMs) {
    var t = stack[stack.length - 1]; nowMs = nowMs === undefined ? Date.now() : nowMs;
    return t && nowMs - t.ms <= UNDO_MIN * 60000 ? t.e : null;
  }
  /** May this device take the change back? office: the signed-in person is an Administrator or a Pastor. A change to a person's record
   *  that names happy to cover (serveDouble) only for them: the person may take themselves off but never put themselves back on
   *  (firestore.rules people), so an Undo would only be refused (roster-conflicts-design.md 7.2). A Service plan (Save, Send, Tell the people serving):
   *  nobody – an Undo would throw the plan away, or take back what the people serving were told; it is changed on its own page. A new time or venue
   *  the people serving, or some of them, were told (known): nobody either – change it again, and they can be told again. `current`
   *  (optional) is the record as it is now: a service just added is not taken out again once it has a plan. The Council's list of certificates
   *  still to give: nobody – the app keeps it in step with the applications, and an Undo would put a name back. Every other change: yes. */
  function mayUndo(e, office, current) {
    if (!e || plans(e.c, e.fields)) return false;
    if (e.c === 'leaderBodies' && (e.fields || []).join() === 'certs') return false;   // js/people/apply.js syncCerts
    if (e.c === 'services' && current && current.known && (current.known.told || !current.known.time) && /(^|,)(time|venue)(,|$)/.test((e.fields || []).join())) return false;
    if (e.c === 'services' && e.kind === 'add' && current && !empty(current.order)) return false;
    if (e.c === 'services' && (e.fields || []).join() === 'ended') return false;   // Stop holding a regular service: that can't be undone
    return !(e.c === 'people' && (e.fields || []).indexOf('serveDouble') >= 0 && !office);
  }
  /** Take a version off the Undo list (a change that may not be undone joined it: the same id, saved minutes apart). */
  function undoDrop(id) { stack = stack.filter(function (t) { return t.e.id !== id; }); }
  function undoPop() { var t = stack.pop(); return t ? t.e : null; }
  function undoClear() { stack = []; }
  function undoSize() { return stack.length; }

  /* ---------- words ---------- */
  /** A plain one-line label for a field: 'details.homePhone' → 'Home phone'. */
  /** Fields whose own name says too little: the plain words (translated where shown). roster-conflicts-design.md: the two roster boxes. */
  var LABELS = { serveMany: TX('More than one service a day'), serveDouble: TX('Happy to cover') };
  function fieldLabel(f) {
    var key = String(f).split('.').pop(); if (Object.prototype.hasOwnProperty.call(LABELS, key)) return LABELS[key];
    var last = key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').toLowerCase();
    return last.charAt(0).toUpperCase() + last.slice(1);
  }
  /** 'Changed First name and Email' – the English the screens translate piece by piece; kept for tests and the log. */
  function listFields(fields, max) {
    max = max || 3; var l = (fields || []).map(fieldLabel).filter(function (x, i, a) { return a.indexOf(x) === i; });
    if (l.length <= max) return l.length > 1 ? l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1] : l.join('');
    return l.slice(0, max).join(', ') + ' and ' + (l.length - max) + ' more';
  }

  return { COVER: COVER, SKIP: SKIP, NOISE: NOISE, cutoff: cutoff, KEEP_DAYS: KEEP_DAYS, KEEP_LAST: KEEP_LAST, MERGE_MIN: MERGE_MIN, UNDO_MIN: UNDO_MIN, covered: covered, strip: strip, changed: changed,
    entry: entry, merge: merge, forRecord: forRecord, prune: prune, moved: moved, restore: restore,
    undoPush: undoPush, undoPeek: undoPeek, undoPop: undoPop, mayUndo: mayUndo, undoDrop: undoDrop, undoClear: undoClear, undoSize: undoSize, fieldLabel: fieldLabel, listFields: listFields };
})();
if (typeof module !== 'undefined') module.exports = History;
