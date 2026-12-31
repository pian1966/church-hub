/* Church & Trellis – how much of the free database allowance the church uses (pure rules, no screens; tested in tests/allowance.test.js).
 * Usage → Database use (js/mod-usage.js) shows it; docs/ARCHITECTURE.md "Counting database use" says how it hangs together.
 *
 * Google has no way for an app to ask how much of the allowance is gone, so each open app counts what it asks for itself:
 *   meter()            goes round the database (js/store.js openDb), the one place where every question, answer and save is counted
 *   add(), whole()…    the counts of one allowance day, small enough to go with the person's own usage record (Usage.merge, `q`)
 *   look()             what all those records say together: the days, who, which version, and the verdict – by fixed rules, never AI
 *
 * A day's counts, q: { r: reads, w: writes, d: deletes, l: sign-in links emailed, a: questions asked, b: times opened or come back to,
 *   f: reads that were big downloads (BIG records or more in one answer), h: [reads in each 3 hours of the allowance day, 8 numbers],
 *   o: minutes after the start of the allowance day when the database first refused because the allowance had run out, x: version,
 *   y: how often everything was downloaded again, by reason: { letter: times } (FULLS) }
 * Counts only: never which record or page, never an address. The day is Google's (midnight in California), not the church's. */
var Allowance = (function () {
  'use strict';
  // Google's free (Spark) plan, a day: firebase.google.com/docs/firestore/quotas; links: firebase.google.com/docs/auth/limits (checked 29 Dec 2026)
  var LIMITS = { r: 50000, w: 20000, d: 20000, l: 5 };
  /* The database's rules look up the person's own access for each request, and Google charges for that too: once for a question, again when an answer
   * changes, once for a save – now and then a second look-up (a group, a department). Measured at 1 to 1.3; this is the estimate used everywhere. */
  var LOOKUPS = 1.15;
  /* Why a full download happened (js/store.js fullStart): v View as, c a shared computer, a another account on this device, s signed in again, r a changed role,
   * d 14 days since the last, w the copy looked wrong, n a new device or a cleared browser. */
  var FULLS = ['v', 'c', 'a', 's', 'r', 'd', 'w', 'n'];
  var BIG = 200, SLOT = 180, SLOTS = 8, CATCH_UP = 120000, NUMS = ['r', 'w', 'd', 'l', 'a', 'b', 'f'];

  /* ---------- the allowance day: from midnight to midnight in California, summer and winter ---------- */
  var clock = null;
  try { clock = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }); } catch (e) { clock = null; }
  function day(ms) {
    if (clock) { var p = {}; clock.formatToParts(new Date(ms)).forEach(function (x) { p[x.type] = x.value; }); return p.year + '-' + p.month + '-' + p.day; }
    return new Date(ms - 8 * 3600e3).toISOString().slice(0, 10);
  }
  function back(d, n) { return new Date(Date.parse(d + 'T00:00:00Z') - n * 864e5).toISOString().slice(0, 10); }
  /** When this allowance day began. The clocks there change at two in the morning, so midnight is always one of these two. */
  function start(d) { var t = Date.parse(d + 'T07:00:00Z'); return day(t) === d ? t : t + 3600e3; }
  /** Minutes since the allowance day began. */
  function minute(ms) { return Math.max(0, Math.floor((ms - start(day(ms))) / 60000)); }

  /* ---------- a day's counts ---------- */
  function num(x) { x = Number(x); return x > 0 && isFinite(x) ? x : 0; }
  /** The full downloads by reason, as whole numbers of at most 999, only the letters of FULLS and nothing that is 0; null: none. */
  function fulls(y) {
    var out = null; if (y && typeof y === 'object') FULLS.forEach(function (k) { var n = Math.min(999, Math.floor(num(y[k]) + 1e-6)); if (n) (out = out || {})[k] = n; });
    return out;
  }
  /** b added to a (a is changed and returned). The time it ran out: the earlier. */
  function add(a, b) {
    if (!b) return a;
    NUMS.forEach(function (k) { if (b[k]) a[k] = (a[k] || 0) + b[k]; });
    if (b.h) { a.h = a.h || []; for (var i = 0; i < SLOTS; i++) a.h[i] = (a.h[i] || 0) + (b.h[i] || 0); }
    if (b.o !== undefined) a.o = a.o === undefined ? b.o : Math.min(a.o, b.o);
    if (b.y) { a.y = a.y || {}; FULLS.forEach(function (k) { if (num(b.y[k])) a.y[k] = num(a.y[k]) + num(b.y[k]); }); }
    if (b.x) a.x = b.x;
    return a;
  }
  /** The whole numbers in a day's counts, to be sent (the parts of a look-up stay behind until they make a whole one); null: nothing to send. */
  function whole(q) {
    var out = {}, any = false;
    NUMS.forEach(function (k) { var n = Math.floor(num(q[k]) + 1e-6); if (n) { out[k] = n; any = true; } });
    if (q.h) { var h = []; for (var i = 0; i < SLOTS; i++) h[i] = Math.floor(num(q.h[i]) + 1e-6); if (h.some(Boolean)) out.h = h; }
    if (q.o !== undefined && !q.told) { out.o = q.o; any = true; }
    var y = fulls(q.y); if (y) { out.y = y; any = true; }
    return any ? out : null;
  }
  /** What is left after `sent` (from whole) has been saved. The time it ran out stays known, and isn't sent again. */
  function less(q, sent) {
    NUMS.forEach(function (k) { if (sent[k]) q[k] = Math.max(0, (q[k] || 0) - sent[k]); });
    if (sent.h && q.h) sent.h.forEach(function (n, i) { q.h[i] = Math.max(0, (q.h[i] || 0) - n); });
    if (sent.o !== undefined && q.o === sent.o) q.told = 1;
    if (sent.y && q.y) { FULLS.forEach(function (k) { if (sent.y[k]) { q.y[k] = Math.max(0, num(q.y[k]) - sent.y[k]); if (!q.y[k]) delete q.y[k]; } }); if (!Object.keys(q.y).length) delete q.y; }
    return q;
  }
  /** One day as it goes into a usage record: whole numbers, nothing that is 0, nothing else. */
  function tidy(q) {
    var out = whole(Object.assign({}, q, { told: 0 })) || {};
    NUMS.forEach(function (k) { if (out[k] > 9999999) out[k] = 9999999; });
    if (out.o !== undefined) out.o = Math.max(0, Math.min(1500, Math.floor(num(out.o))));
    if (/^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(q.x || '')) out.x = q.x;
    return Object.keys(out).some(function (k) { return k !== 'x'; }) ? out : null;
  }

  /* ---------- counting: round the database ----------
   * o: { spend(counts, collection): add these; over(): the database refused because the allowance has run out; online(): is there a connection;
   *      full(id): would the database send this question's whole answer (away for more than 30 minutes, or a new question), not only what changed;
   *      pays(id): is this the tab that counts this question (several tabs on one device share one connection, and the question is asked once);
   *      open(ids): the questions this tab has open now }.
   * What Google charges (firebase.google.com/docs/firestore/pricing): every record sent; at least one for each question, also when nothing is sent; for a listener that was cut off
   * for more than 30 minutes, the whole answer again; the rules' look-ups. An answer from this device's own copy costs nothing.
   * Nothing here may ever get in the way of the app: what is counted goes on the side, and a mistake in it stays here. */
  function meter(o) {
    var open = [], inside = false;
    function safe(f) { return function () { try { return f.apply(null, arguments); } catch (e) { if (typeof console !== 'undefined') console.warn('Counting', e && e.message); } }; }
    function over(e) { return !!e && (e.code === 'resource-exhausted' || e.status === 429); }
    function fromDb(s) { return !(s && s.metadata && s.metadata.fromCache); }
    function size(s) { return s && s.docs ? s.docs.length : 1; }
    function spend(x, id) { o.spend(x, String(id).split(/[|/]/)[0]); }
    function reads(n, id, looks) { var x = { r: n + (looks || 0) * LOOKUPS }; if (n >= BIG) x.f = n; spend(x, id); }

    /* ----- one question at a time ----- */
    var got = safe(function (s, id) { if (!fromDb(s)) return; spend({ a: 1 }, id); reads(Math.max(1, size(s)), id, 1); });
    var failed = safe(function (e, id) { if (over(e)) o.over(); else if (e && e.code === 'permission-denied') reads(0, id, 1); });
    function once(p, id) { if (p && p.then) p.then(function (s) { got(s, id); }, function (e) { failed(e, id); }); return p; }

    /* ----- a question that stays open ----- */
    var tell = function () { o.open(open.map(function (l) { return l.id; })); };
    /** Asked (again): one read at least, and the rules' look-up. paid: what of the answer has been counted already. */
    var ask = safe(function (l, full) {
      l.round = null; if (!o.online() || !o.pays(l.id)) return;
      l.round = { at: Date.now(), full: full, copy: false }; l.paid = 1; spend({ a: 1 }, l.id); reads(1, l.id, 1);
    });
    function top(l, n) { if (n > l.paid) { var x = { r: n - l.paid }; if (n >= BIG) x.f = n - (l.paid >= BIG ? l.paid : 0); spend(x, l.id); l.paid = n; } }
    /** The records in an answer that the database sent. This device's own save is seen twice: before it is sent, and when the database has it, which is
     *  the one that is charged – but not every listener is told of that, so the first is counted and the second isn't. */
    function sent(l, s) {
      var list = s && s.docs ? (typeof s.docChanges === 'function' ? s.docChanges() : []) : null, now = Date.now(), n = 0;
      if (!list) { var j = JSON.stringify((s && s.exists && s.data()) || null); list = j === l.last ? [] : [{ doc: { id: '', metadata: s && s.metadata } }]; l.last = j; }
      list.forEach(function (c) {
        if (c.type === 'removed') return;
        var id = c.doc.id, own = !!(c.doc.metadata && c.doc.metadata.hasPendingWrites), was = l.mine[id] && now - l.mine[id] < 30000;
        if (own) { if (!was) n++; l.mine[id] = now; } else { if (!was) n++; delete l.mine[id]; }
      });
      return n;
    }
    var answer = safe(function (l, s) {
      var n = sent(l, s), all = size(s), r = l.round; l.n = all;
      if (r && Date.now() - r.at > CATCH_UP) r = l.round = null;
      if (!o.online() || !o.pays(l.id)) { l.round = null; return; }
      if (r) {
        if (!fromDb(s)) { r.copy = true; if (r.full) top(l, all); return; }   // the screen has the copy first; the database may say no more when nothing changed
        top(l, r.full || !r.copy ? all : n); l.round = null; return;
      }
      if (n) reads(n, l.id, 1);   // also when it says it is from the copy: so it does of this device's own save, which the database has just sent back
    });
    var gone = safe(function (l, e) {
      // Refused: nothing was sent, so nothing of this asking is charged – also not what the screen had from the copy meanwhile (top). A question asked
      // long ago was answered then, and that stays counted: the database says nothing more when nothing changed, so its round is still open
      if (over(e)) { if (l.round && Date.now() - l.round.at <= CATCH_UP) spend({ a: -1, r: -l.paid - LOOKUPS, f: l.paid >= BIG ? -l.paid : 0 }, l.id); o.over(); }
      open = open.filter(function (x) { return x !== l; }); tell();
    });
    function follow(ref, f, args) {
      var i = typeof args[0] === 'function' ? 0 : 1, next = args[i], bad = args[i + 1];
      if (typeof next !== 'function') return f.apply(ref, args);
      var l = { id: ref.counted, n: 0, mine: {}, paid: 0, round: null };
      open.push(l); safe(function () { ask(l, o.full(l.id)); tell(); })();
      args[i] = function (s) { answer(l, s); return next.apply(this, arguments); };
      args[i + 1] = function (e) { gone(l, e); if (typeof bad === 'function') return bad.apply(this, arguments); };
      var off = f.apply(ref, args);
      return function () { if (open.indexOf(l) >= 0) { open = open.filter(function (x) { return x !== l; }); safe(tell)(); } return off.apply(this, arguments); };
    }

    /* ----- saves: counted when the database has taken them, so one that waits for the signal is counted once ----- */
    function saved(p, w, d, id) {
      if (p && p.then) p.then(safe(function () { var x = { r: LOOKUPS }; if (w) x.w = w; if (d) x.d = d; spend(x, id); }), function (e) { failed(e, id); });
      return p;
    }

    /** A place in the database (a record, a list, a question): the same object, with its own ways to ask and to save counted. */
    function mark(ref, id) {
      if (!ref || ref.counted !== undefined) return ref;
      ref.counted = id;
      var own = function (k, make) { var f = ref[k]; if (typeof f === 'function') ref[k] = function () { return make(f, Array.prototype.slice.call(arguments)); }; };
      own('get', function (f, a) { var p = f.apply(ref, a); return inside ? p : once(p, id); });
      own('onSnapshot', function (f, a) { return follow(ref, f, a); });
      ['where', 'orderBy', 'limit', 'limitToLast', 'startAt', 'startAfter', 'endAt', 'endBefore'].forEach(function (k) {
        own(k, function (f, a) { var x = ''; try { x = JSON.stringify(a.map(function (v) { return v && v.id && v.data ? v.id : v; })); } catch (e) { x = '?'; } return mark(f.apply(ref, a), id + '|' + k + x); });
      });
      own('doc', function (f, a) { return mark(f.apply(ref, a), id + '/' + a[0]); });
      own('collection', function (f, a) { return mark(f.apply(ref, a), id + '/' + a[0]); });
      ['set', 'update'].forEach(function (k) { own(k, function (f, a) { return saved(f.apply(ref, a), 1, 0, id); }); });
      own('delete', function (f, a) { return saved(f.apply(ref, a), 0, 1, id); });
      return ref;
    }
    /** A batch or a transaction: what it saves, one for each record. */
    function tally(b) {
      var n = { w: 0, d: 0, id: '' };
      ['set', 'update', 'delete'].forEach(function (k) {
        var f = b[k]; if (typeof f !== 'function') return;
        b[k] = function (ref) { n[k === 'delete' ? 'd' : 'w']++; n.id = n.id || (ref && ref.counted) || ''; return f.apply(b, arguments); };
      });
      return n;
    }
    return {
      /** What fs.doc, collection, batch or runTransaction gives (name k, asked with args), counted. */
      wrap: function (k, f, fs, args) {
        if (k === 'doc' || k === 'collection') return mark(f.apply(fs, args), String(args[0]));
        if (k === 'batch') {
          var b = f.apply(fs, args), n = tally(b), c = b.commit;
          b.commit = function () { return saved(c.apply(b, arguments), n.w, n.d, n.id); };
          return b;
        }
        // A transaction reads again each time it has to start over, and each time is charged; its saves count once, from the try that went through
        var fn = args[0], last = null;
        var p = f.call(fs, function (tx) {
          last = tally(tx); var g = tx.get;
          tx.get = function (ref) { inside = true; try { return once(g.apply(tx, arguments), (ref && ref.counted) || ''); } finally { inside = false; } };
          return fn.apply(this, arguments);
        }, args[1]);
        if (p && p.then) p.then(safe(function () { if (last && (last.w || last.d)) spend(Object.assign({ r: LOOKUPS }, last.w ? { w: last.w } : {}, last.d ? { d: last.d } : {}), last.id); }), function (e) { failed(e, (last || {}).id || ''); });
        return p;
      },
      /** The connection was gone and is back: every open question is asked again by itself. full: it was gone for more than 30 minutes. */
      again: safe(function (full) { open.forEach(function (l) { ask(l, full); if (l.round) { l.round.copy = true; if (full) top(l, l.n); } }); }),
      reset: function () { open = []; safe(tell)(); },
      questions: function () { return open.length; }
    };
  }

  /* ---------- what the records say together ---------- */
  var SPAN = 14, WEEK = 7;
  function median(l) { var s = l.slice().sort(function (a, b) { return a - b; }), m = s.length >> 1; return !s.length ? 0 : s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2); }
  function tell(y) { var by = fulls(y) || {}; return { n: Object.keys(by).reduce(function (n, k) { return n + by[k]; }, 0), by: by }; }
  function reason(q) {   // what most of these reads were: asking again and again, big downloads, or neither
    if (!q.r) return '';
    if ((q.f || 0) >= q.r * 0.5) return 'downloads';
    return (q.a || 0) * (1 + LOOKUPS) >= q.r * 0.5 ? 'returns' : '';
  }
  /**
   * records: everyone's usage records; now: the time in ms. Returns
   *  { days: [{ date, r, w, d, l, people, o (minute it ran out, or undefined), h, today }] the last 14 allowance days, oldest first,
   *    people: [{ id, r, a, b, f, version, share }] and versions: [{ version, r, people, share }] – the last 7 days, most reads first,
   *    week: the last 7 days together, counted: people whose apps count, older: how many people opened an app that doesn't count yet,
   *    level: 'little' | 'ok' | 'near' | 'better' | 'out', ordinary, busiest: { date, r }, outs: [{ date, o }], full: whole days counted,
   *    cause: null or { kind: 'person' | 'version' | 'returns' | 'downloads' | 'many', id, share, why }, also: ['w', 'd', 'l'] the others close to their limits,
   *    fulls: { today: { n, by }, week: { n, by } } the full downloads of everyone together, today and the last 7 days, by reason (FULLS); each of people has
   *    its own for the last 7 days: fulls: { n, by },
   *    steps: what to do next, one or two of 'nothing' 'tabs' 'signout' 'update' 'watch' 'plan' 'wait' 'links' }
   */
  function look(records, now) {
    var today = day(now), days = [], at = {}, who = [], ver = {}, week = {}, older = 0, i, from7 = back(today, WEEK - 1), day1 = {};
    for (i = SPAN - 1; i >= 0; i--) { var d = { date: back(today, i), r: 0, w: 0, d: 0, l: 0, people: 0, h: null, today: i === 0 }; at[d.date] = d; days.push(d); }
    (records || []).forEach(function (rec) {
      var all = (rec && rec.days) || {}, mine = {}, seen = false, opened = false, newest = '', has = '';
      Object.keys(all).forEach(function (k) {
        var q = all[k] && all[k].q; if (k >= from7 && all[k] && all[k].n > 0) opened = true;
        if (!q || !at[k]) return;
        var x = at[k]; x.r += num(q.r); x.w += num(q.w); x.d += num(q.d); x.l += num(q.l); x.people++;
        if (q.h) { x.h = x.h || [0, 0, 0, 0, 0, 0, 0, 0]; q.h.forEach(function (n, j) { if (j < SLOTS) x.h[j] += num(n); }); }
        if (typeof q.o === 'number' && (x.o === undefined || q.o < x.o)) x.o = q.o;
        if (k === today) add(day1, { y: q.y });
        if (k < from7) return;
        seen = true; add(mine, q); add(week, q); if (k >= newest) { newest = k; has = q.x || ''; }   // the version they have: that of the newest day, in whatever order the days come
        var v = q.x || rec.version || ''; ver[v] = ver[v] || { version: v, r: 0, people: 0, by: {} }; ver[v].r += num(q.r); if (!ver[v].by[rec.id]) { ver[v].by[rec.id] = 1; ver[v].people++; }
      });
      if (seen) who.push({ id: rec.id, r: mine.r || 0, a: mine.a || 0, b: mine.b || 0, f: mine.f || 0, version: has || rec.version || '', fulls: tell(mine.y) });
      else if (opened) older++;
    });
    var sum = week.r || 0, share = function (x) { x.share = sum ? x.r / sum : 0; return x; }, most = function (a, b) { return b.r - a.r || (String(a.id || a.version) < String(b.id || b.version) ? -1 : 1); };
    who = who.map(share).sort(most);
    var versions = Object.keys(ver).map(function (k) { delete ver[k].by; return share(ver[k]); }).sort(most);
    var past = days.filter(function (x) { return !x.today && x.people; }), any = days.filter(function (x) { return x.people; });
    var outs = days.filter(function (x) { return x.o !== undefined; }).map(function (x) { return { date: x.date, o: x.o }; });
    var out = { days: days, people: who, versions: versions, week: week, counted: who.length, older: older, full: past.length, outs: outs, fulls: { today: tell(day1.y), week: tell(week.y) },
      ordinary: median(past.map(function (x) { return x.r; })), busiest: any.reduce(function (b, x) { return !b || x.r > b.r ? { date: x.date, r: x.r } : b; }, null), cause: null, also: [], steps: [] };
    // The verdict. That it ran out is a fact, however little else is known; everything else needs three whole days, and at least half the people's apps counting
    var recent = outs.filter(function (x) { return x.date >= from7; }).length, top = Math.max(out.busiest ? out.busiest.r : 0, 0);
    out.level = recent || outs.length >= 3 ? 'out' : past.length < 3 || who.length < older ? 'little' : outs.length ? 'better' : top >= LIMITS.r * 0.8 || out.ordinary >= LIMITS.r * 0.6 ? 'near' : 'ok';
    ['w', 'd', 'l'].forEach(function (k) { if (any.some(function (x) { return x[k] >= LIMITS[k] * 0.8; })) out.also.push(k); });
    // What stands out: only when there is enough to say so, and it matters
    if (out.level !== 'little' && sum >= 5000) {
      var p = who[0], v = versions[0], n = versions.reduce(function (a, x) { return a + x.people; }, 0), w = reason(week);
      if (who.length >= 3 && p.share >= 0.4) out.cause = { kind: 'person', id: p.id, share: p.share, why: reason(p) };
      else if (versions.length > 1 && v.version && v.share >= 0.5 && v.share >= 2 * v.people / n) out.cause = { kind: 'version', id: v.version, share: v.share, why: '' };
      else out.cause = { kind: w || 'many', id: '', share: w === 'downloads' ? week.f / sum : w ? Math.min(1, week.a * (1 + LOOKUPS) / sum) : 1, why: '' };
    }
    var c = out.cause, why = c && (c.why || c.kind);
    if (out.level === 'little') out.steps = ['wait'];
    else if (out.level === 'ok') out.steps = ['nothing'];
    else if (out.level === 'better') out.steps = [why === 'returns' ? 'tabs' : why === 'version' ? 'update' : 'nothing'];
    else {
      out.steps.push(why === 'returns' || why === 'person' ? 'tabs' : why === 'downloads' ? 'signout' : why === 'version' ? 'update' : 'watch');
      if (out.level === 'out') out.steps.push('plan');
    }
    if (out.also.indexOf('l') >= 0 && out.steps.length < 2) out.steps = out.steps.filter(function (x) { return x !== 'nothing'; }).concat('links');
    return out;
  }
  /** How the reads of a day climbed: [reads so far at the end of each 3 hours]; for today only up to now. Null: not known. */
  function climb(d, now) {
    if (!d || !d.h) return null;
    var n = d.today ? Math.min(SLOTS, Math.floor(minute(now) / SLOT) + 1) : SLOTS, t = 0;
    return d.h.slice(0, n).map(function (x) { return (t += x); });
  }

  /* ---------- made-up counts for the demo: an ordinary church, one busy computer, and one day on which it ran out ---------- */
  function demo(records, now, hash, latest) {
    var today = day(now), left = minute(now) / 1440, shape = [0.10, 0.17, 0.14, 0.13, 0.15, 0.04, 0.03, 0.24];
    var most = records.slice().sort(function (a, b) { return Object.keys(b.days || {}).length - Object.keys(a.days || {}).length; })[0];
    var v = String(latest).split('.'), before = [v[0], Math.max(0, v[1] - 1), 0].join('.');
    records.forEach(function (r) {
      if (r !== most && r.version !== latest) return;   // an older app, that doesn't count yet
      Object.keys(r.days || {}).forEach(function (d) {
        if (d > today || d < back(today, 13)) return;
        var x = hash('q' + r.id + d), big = r === most, n = big ? 9000 + x * 9000 : 250 + x * 900; if (big && d === back(today, 9)) n = 46000;
        if (d === today) n *= left;
        var q = { r: n, w: 3 + x * 30 + (big ? 60 : 0), d: x * 5, a: n * (big ? 0.31 : 0.2), b: 1 + x * 5 + (big ? 14 : 0), f: big ? n * 0.12 : n * 0.3, x: d < back(today, 3) ? before : latest, h: shape.map(function (s) { return n * s; }) };
        if (hash('l' + r.id + d) < 0.05) q.l = 1;
        if (big && d === back(today, 9)) q.o = 1130;
        r.days[d].q = tidy(q);
      });
    });
    return records;
  }

  return { LIMITS: LIMITS, LOOKUPS: LOOKUPS, BIG: BIG, FULLS: FULLS, SLOTS: SLOTS, SLOT: SLOT, day: day, start: start, minute: minute, back: back, add: add, whole: whole, less: less, tidy: tidy, meter: meter, look: look, climb: climb, demo: demo };
})();
if (typeof module !== 'undefined') module.exports = Allowance;
