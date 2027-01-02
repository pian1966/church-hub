/*
 * Church & Trellis – How often people serve (2 Jan 2027): who may be serving too much, and who too little, in one month or one quarter.
 * The screen is js/serve-load-ui.js.
 *
 * It works only from the lists the church office's phone already holds (the same data the roster engine gets: engineData in
 * js/mod-rosters.js), and keeps and writes nothing. A "no", a cancelled service and a break never count.
 *
 * What is counted for each person: the days they serve on (two services on one day is one day). It is held against two things:
 *   1. what they said themselves ("how often", for each commitment: RosterCore.commitOf), worked out over the services their position
 *      really runs at, without the days they are away;
 *   2. everybody else: the service days of the months that have a roster, and the middle person (the median).
 * The groups, in this order – a person is in one only:
 *   over    more often than they asked in a position; at two services on a day without a yes to that; or on most of the days
 *           (MOST) although they never said every week;
 *   busy    on most of the days, as they asked; or more than twice as often as the middle person. Worth a look, not wrong;
 *   little  on less than half of the days they said they could, or none;
 *   fine    everyone else who serves.
 * Employed staff are left out, as RosterCore.overcommitted does. Someone still learning, new in the period, on a break or for
 * emergencies only is never "too little". A position nobody is rostered on in a month asks nothing of anyone in that month.
 *
 * Pure: no DOM, no Store. Tested with node: tests/serve-load.test.js.
 */
var ServeLoad = (function () {
  'use strict';
  var R = typeof RosterCore !== 'undefined' ? RosterCore : require('./roster.js');
  var MOST = 0.75, FEW_DAYS = 3;   // "most of the days": three quarters of them, and three at least

  /** The months of a period: 'month' → [ym]; 'quarter' → the calendar quarter ym is in. */
  function months(kind, ym) {
    if (kind !== 'quarter') return [ym];
    var first = ym.slice(0, 5) + ('0' + (Math.floor((+ym.slice(5, 7) - 1) / 3) * 3 + 1)).slice(-2);
    return [first, R.ymAdd(first, 1), R.ymAdd(first, 2)];
  }
  /** The period before or after (n = -1 or 1), as a month in it. */
  function step(kind, ym, n) { return R.ymAdd(months(kind, ym)[0], n * (kind === 'quarter' ? 3 : 1)); }

  /** How many days a "how often" means, when there are n days to choose from in m months. */
  function share(freq, n, m) {
    if (!n || freq === 'break' || freq === 'emergency') return 0;
    if (freq === 'weekly') return n;
    if (freq === 'monthly') return Math.min(n, m);
    if (freq === 'quarterly' || freq === 'occasional') return 1;
    return Math.ceil(n / 2);   // every 2 weeks, also for a record with no word
  }
  /** Were any two of these days closer together than the "how often"? Monthly on 3 and 31 January is four weeks apart: as asked, though it is twice in January. */
  var GAP = { weekly: 7, fortnightly: 14, monthly: 28, occasional: 56, quarterly: 84 };
  function tooSoon(days, gap) {
    return Object.keys(days).sort().some(function (d, i, l) { return i > 0 && (Date.parse(d) - Date.parse(l[i - 1])) / 864e5 < gap; });
  }
  function middle(list) {
    if (!list.length) return 0;
    var l = list.slice().sort(function (a, b) { return a - b; }), i = Math.floor(l.length / 2);
    return l.length % 2 ? l[i] : (l[i - 1] + l[i]) / 2;
  }
  function size(o) { return Object.keys(o).length; }

  /**
   * data: as the roster engine gets it. list: the months ['yyyy-mm'].
   * → { days: [the service days of the months that have a roster], people: [row], groups: { over, busy, little, fine: [row] }, serving, median, average, spread: [{ n, people }], drafts }
   * row: { id, level, n (days), places, on: { date: services that day }, asked (days they said they could), positions: [ids], why: [{ k, … }] }
   *   why: { k: 'asked', position, n, freq, limit } | { k: 'twice', n } | { k: 'most', n, of } | { k: 'typical', n } | { k: 'none', asked } | { k: 'few', n, asked }
   */
  function analyse(data, list) {
    var staff = data.staffIds || [], posById = {}, svcById = {}, people = {}, on = {};
    (data.positions || []).forEach(function (p) { posById[p.id] = p; });
    (data.services || []).forEach(function (s) { if (list.indexOf(R.monthOf(s.date)) >= 0 && !R.isCancelled(s)) svcById[s.id] = s; });
    (data.people || []).forEach(function (p) { if (p.active !== false && staff.indexOf(p.id) < 0) people[p.id] = p; });
    var live = (data.assignments || []).filter(function (a) { return a.personId && a.status !== 'declined' && svcById[a.serviceId]; });
    var days = {}, busy = {}, rostered = {}, drafts = false;
    live.forEach(function (a) {
      var s = svcById[a.serviceId]; busy[R.monthOf(s.date)] = 1; rostered[a.positionId + '|' + R.monthOf(s.date)] = 1;
      if (R.isDraft(a)) drafts = true;
    });
    Object.keys(svcById).forEach(function (id) { var d = svcById[id].date; if (busy[R.monthOf(d)]) days[d] = 1; });   // every service day of a month that has a roster
    var start = list[0] + '-01';
    function row(id) { return on[id] = on[id] || { id: id, n: 0, places: 0, on: {}, asked: 0, positions: [], why: [] }; }
    var did = {};   // the days served, by commitment
    var skills = R.oneEach(data.skills || []), skillOf = {};
    skills.forEach(function (k) { skillOf[k.personId + '|' + k.positionId] = k; });
    live.forEach(function (a) {
      if (!people[a.personId]) return;
      var s = svcById[a.serviceId], r = row(a.personId), at = r.on[s.date] = r.on[s.date] || {};
      at[s.id] = 1; r.places++;
      if (r.positions.indexOf(a.positionId) < 0) r.positions.push(a.positionId);
      var k = skillOf[a.personId + '|' + a.positionId], c = k && R.commitOf(k, R.slotOf(s));
      if (c) (did[c] = did[c] || {})[s.date] = 1;
    });
    // what each person said they could do, for each commitment
    var said = {};
    skills.forEach(function (k) {
      var p = posById[k.positionId]; if (!p || !people[k.personId]) return;
      Object.keys(svcById).forEach(function (id) {
        var s = svcById[id], slot = R.slotOf(s);
        if (!rostered[p.id + '|' + R.monthOf(s.date)] || !R.runsAt(p, s, data.specialSlots, data.noCommunion) || !R.servesAt(k, slot)) return;
        var f = R.freqAt(k, slot, s.date), c = R.commitOf(k, slot);
        var x = said[c] = said[c] || { k: k, f: '', all: {}, free: {}, months: {}, freeMonths: {} };
        if (f === 'break' || f === 'emergency') return;
        x.f = f || 'fortnightly'; x.all[s.date] = 1; x.months[R.monthOf(s.date)] = 1;
        if (!R.awayReason(data, k.personId, s.date, slot)) { x.free[s.date] = 1; x.freeMonths[R.monthOf(s.date)] = 1; }
      });
    });
    var could = {}, weekly = {};
    Object.keys(said).forEach(function (c) {
      var x = said[c], id = x.k.personId; if (!x.f) return;
      if (x.f === 'weekly') weekly[id] = 1;
      var limit = share(x.f, size(x.all), size(x.months)), n = size(did[c] || {});
      if (n > limit && tooSoon(did[c], GAP[x.f] || 14)) {
        var r = row(id), had = r.why.filter(function (w) { return w.k === 'asked' && w.position === x.k.positionId; })[0];
        if (!had) r.why.push({ k: 'asked', position: x.k.positionId, n: n, freq: x.f, limit: limit });
      }
      if (x.k.trainee || String(x.k.createdAt || '').slice(0, 10) > start) return;   // still learning, or new: never "too little"
      var y = could[id] = could[id] || { n: 0, free: {} };
      y.n += share(x.f, size(x.free), size(x.freeMonths)); Object.keys(x.free).forEach(function (d) { y.free[d] = 1; });
    });
    Object.keys(could).forEach(function (id) { var n = Math.min(could[id].n, size(could[id].free)); if (n) row(id).asked = n; });

    var total = size(days), rows = Object.keys(on).map(function (id) {
      var r = on[id]; r.n = size(r.on);
      Object.keys(r.on).forEach(function (d) { r.on[d] = size(r.on[d]); });
      return r;
    });
    var counts = rows.filter(function (r) { return r.n; }).map(function (r) { return r.n; }), median = middle(counts);
    var groups = { over: [], busy: [], little: [], fine: [] };
    rows.forEach(function (r) {
      var twice = Object.keys(r.on).filter(function (d) { return r.on[d] > 1; }).length, most = r.n >= FEW_DAYS && r.n >= total * MOST;
      if (twice && people[r.id].serveMany !== true) r.why.push({ k: 'twice', n: twice });
      if (most) r.why.push({ k: 'most', n: r.n, of: total });
      var over = r.why.some(function (w) { return w.k === 'asked' || w.k === 'twice'; }) || (most && !weekly[r.id]);
      if (!over && !most && r.n >= FEW_DAYS && r.n > median * 2) r.why.push({ k: 'typical', n: r.n });
      if (!r.why.length && r.asked && r.n * 2 < r.asked) r.why.push(r.n ? { k: 'few', n: r.n, asked: r.asked } : { k: 'none', asked: r.asked });
      r.level = over ? 'over' : !r.why.length ? (r.n ? 'fine' : '') : r.why[0].k === 'few' || r.why[0].k === 'none' ? 'little' : 'busy';
      if (r.level) groups[r.level].push(r);
    });
    ['over', 'busy', 'fine'].forEach(function (g) { groups[g].sort(function (a, b) { return b.n - a.n || b.places - a.places; }); });
    groups.little.sort(function (a, b) { return (b.asked - b.n) - (a.asked - a.n) || a.n - b.n; });
    var by = {}; counts.forEach(function (n) { by[n] = (by[n] || 0) + 1; });
    var spread = Object.keys(by).map(Number).sort(function (a, b) { return a - b; }).map(function (n) { return { n: n, people: by[n] }; });
    return { days: Object.keys(days).sort(), people: rows.filter(function (r) { return r.level; }), groups: groups, serving: counts.length, median: median,
      average: counts.length ? Math.round(counts.reduce(function (a, b) { return a + b; }, 0) / counts.length * 10) / 10 : 0, spread: spread, drafts: drafts };
  }

  return { months: months, step: step, share: share, middle: middle, analyse: analyse };
})();
if (typeof module !== 'undefined') module.exports = ServeLoad;
