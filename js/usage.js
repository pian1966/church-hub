/* Church & Trellis – Usage: how many people are using the app, who is on right now, which versions, which parts are used most
 * (pure rules, no screens; tested in tests/usage.test.js). The page is js/mod-usage.js.
 *
 * What it reads – one record per person who has opened the app, in the collection `appUse` (the record's id is the person's id):
 *   { id, firstSeen: 'YYYY-MM-DD', lastSeen: 'YYYY-MM-DDTHH:MM:SSZ', version: '0.117.13', platform: 'android' | 'app' | 'browser',
 *     days: { 'YYYY-MM-DD': { n: sessions that day, v: { <part id>: times it was opened }, q: database use } } }      (the writer keeps the last 35 days)
 * q is what the person's app asked of the database that day (js/allowance.js; its day is Google's, from midnight in California), for Usage → Database use;
 * a version from before 29 Dec 2026 doesn't write it, and takes it off the record again when the same person uses both.
 * plus the people records (category, active, appFirstSeen, details.appInvited). Each person's own app writes their record
 * (js/usage-record.js, through merge() below); only Administrators and Pastors may read everyone's (firestore.rules, appUse).
 *
 * Privacy: every number except `onNow` and `notOn` is a count. The part counts never say who used what.
 * `onNow` and `notOn` carry person ids – the page shows them to Administrators and Pastors only.
 */
var Usage = (function () {
  'use strict';
  var A = typeof Allowance !== 'undefined' ? Allowance : require('./allowance.js');
  var DAY = 864e5, ONLINE_MS = 5 * 60 * 1000, KEEP = 35;

  function iso(ms) { return new Date(ms).toISOString().slice(0, 10); }
  function dayMs(d) { return Date.parse(d + 'T00:00:00Z'); }
  function back(today, n) { return iso(dayMs(today) - n * DAY); }
  function days(r) { return (r && r.days) || {}; }

  /* ---------- who counts ---------- */
  /** Adults still at the church. Children, people who have left or died, and merged duplicates are not counted either way. */
  function eligible(p) {
    return !!p && p.active !== false && !p.binnedAt && !p.deceasedAt && !p.mergedInto && p.category !== 'Deceased' && p.familyRole !== 'child';
  }
  function partner(p) { return p.category === 'Church Partner'; }
  function invited(p) { return !!(p.appInvited || (p.details && p.details.appInvited)); }
  function index(records) { var by = {}; (records || []).forEach(function (r) { if (r && r.id) by[r.id] = r; }); return by; }

  /** 'on' (has opened the app), 'invited' (invited, hasn't yet) or 'none' (not invited yet). */
  function state(p, by) { return by[p.id] || p.appFirstSeen ? 'on' : invited(p) ? 'invited' : 'none'; }

  /** The church's adults, split three ways, for Church Partners and for everyone else. */
  function adoption(people, records) {
    var by = index(records), out = { partners: blank(), others: blank(), all: blank() }, onList = [];
    function blank() { return { total: 0, on: 0, invited: 0, none: 0, pct: 0 }; }
    (people || []).forEach(function (p) {
      if (!eligible(p)) return;
      var s = state(p, by);
      [partner(p) ? out.partners : out.others, out.all].forEach(function (g) { g.total++; g[s]++; });
      if (s === 'on') onList.push({ id: p.id, partner: partner(p) });
    });
    Object.keys(out).forEach(function (k) { var g = out[k]; g.pct = g.total ? Math.round(100 * g.on / g.total) : 0; });
    out.onList = onList;   // everyone on the app: { id, partner }, for the names list on Usage
    return out;
  }
  /** The people not on the app yet (ids), Church Partners first, those already invited last. For Administrators and Pastors only. */
  function notOn(people, records) {
    var by = index(records), rank = { none: 0, invited: 1 };
    return (people || []).filter(function (p) { return eligible(p) && state(p, by) !== 'on'; })
      .map(function (p) { return { id: p.id, partner: partner(p), state: state(p, by) }; })
      .sort(function (a, b) { return (b.partner - a.partner) || (rank[a.state] - rank[b.state]); });
  }

  /* ---------- right now, today, this week ---------- */
  /** Ids of the people who opened the app in the last 5 minutes (each open app tells the church every few minutes). */
  function onNow(records, nowMs) {
    return (records || []).filter(function (r) { var t = Date.parse(r.lastSeen); return t && nowMs - t <= ONLINE_MS && nowMs >= t - ONLINE_MS; }).map(function (r) { return r.id; });
  }
  /** How many people opened the app on any of the last n days (today included). */
  function active(records, today, n) {
    var from = back(today, n - 1);
    return (records || []).filter(function (r) { return Object.keys(days(r)).some(function (d) { return d >= from && d <= today && (days(r)[d].n || 0) > 0; }); }).length;
  }
  /** [{ date, n }] for each of the last n days, oldest first: how many people opened the app that day. */
  function daily(records, today, n) {
    var out = [], i, d;
    for (i = n - 1; i >= 0; i--) {
      d = back(today, i);
      out.push({ date: d, n: (records || []).filter(function (r) { return (days(r)[d] || {}).n > 0; }).length });
    }
    return out;
  }
  /** How many sessions on each day of the week over the last n days: [Sun … Sat]. */
  function weekdays(records, today, n) {
    var out = [0, 0, 0, 0, 0, 0, 0], from = back(today, n - 1);
    (records || []).forEach(function (r) {
      Object.keys(days(r)).forEach(function (d) { if (d >= from && d <= today) out[new Date(dayMs(d)).getUTCDay()] += days(r)[d].n || 0; });
    });
    return out;
  }

  /* ---------- growth ---------- */
  /** The day a person first opened the app: the earlier of their record and their People record. */
  function startedOn(p, rec) {
    var a = (rec && rec.firstSeen) || '', b = p.appFirstSeen || '';
    return a && b ? (a < b ? a : b) : a || b || '';
  }
  /** [{ date, total }] the last `weeks` weeks (each ending on its date, oldest first): how many adults had started by then. */
  function growth(people, records, today, weeks) {
    var by = index(records), starts = [], out = [], w, end;
    (people || []).forEach(function (p) { if (eligible(p)) { var s = startedOn(p, by[p.id]); if (s) starts.push(s); } });
    for (w = weeks - 1; w >= 0; w--) {
      end = back(today, w * 7);
      out.push({ date: end, total: starts.filter(function (s) { return s <= end; }).length });
    }
    return out;
  }

  /* ---------- versions and platforms ---------- */
  function parse(v) { return String(v || '').split('.').map(function (x) { return parseInt(x, 10) || 0; }); }
  /** -1, 0 or 1, like a version number should be compared (0.9.0 is older than 0.10.0). */
  function compare(a, b) {
    var x = parse(a), y = parse(b), i;
    for (i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0) ? -1 : 1; }
    return 0;
  }
  /** [{ version, n, latest }] newest first. `latest` is the version the website is on; people on it are "up to date". */
  function versions(records, latest) {
    var c = {};
    (records || []).forEach(function (r) { if (r.version) c[r.version] = (c[r.version] || 0) + 1; });
    return Object.keys(c).sort(function (a, b) { return compare(b, a); }).map(function (v) { return { version: v, n: c[v], latest: compare(v, latest) >= 0 }; });
  }
  /** Who is on which version, for the clickable version list on Usage (Administrators and Pastors only; made from records the page already holds).
   *  Returns { groups: [{ version, latest, people: [{ id, lastSeen }] }] newest first (only people still at the church),
   *            unknown: [id] – on the app but no version recorded yet (not counted as old),
   *            notLatest: [{ id, version, lastSeen }] – everyone on an older version, oldest version first, then the longest unseen first }. */
  function whoOnVersions(people, records, latest) {
    var by = index(records), groups = {}, unknown = [], notLatest = [];
    (people || []).forEach(function (p) {
      if (!eligible(p)) return;
      var r = by[p.id];
      if (!r || !r.version) { if (r || p.appFirstSeen) unknown.push(p.id); return; }
      var g = groups[r.version] || (groups[r.version] = { version: r.version, latest: compare(r.version, latest) >= 0, people: [] });
      g.people.push({ id: p.id, lastSeen: r.lastSeen || '' });
      if (!g.latest) notLatest.push({ id: p.id, version: r.version, lastSeen: r.lastSeen || '' });
    });
    var list = Object.keys(groups).sort(function (a, b) { return compare(b, a); }).map(function (v) { return groups[v]; });
    notLatest.sort(function (a, b) { return compare(a.version, b.version) || (a.lastSeen < b.lastSeen ? -1 : a.lastSeen > b.lastSeen ? 1 : 0); });
    return { groups: list, unknown: unknown, notLatest: notLatest };
  }
  var PLATFORMS = ['android', 'app', 'browser'];
  /** [{ id, n }] for the Android app, the web app added to the home screen, and a web browser (in that order, all three always there). */
  function platforms(records) {
    var c = { android: 0, app: 0, browser: 0 };
    (records || []).forEach(function (r) { c[PLATFORMS.indexOf(r.platform) >= 0 ? r.platform : 'browser']++; });
    return PLATFORMS.map(function (id) { return { id: id, n: c[id] }; });
  }

  /* ---------- which parts are used ---------- */
  /** [{ id, views, people }] most-opened first, over the last n days: how many times each part was opened and by how many different
   *  people. Only counts – never who. `skip` lists parts that don't count (Home is opened by everyone, every time). */
  function sections(records, today, n, skip) {
    var from = back(today, n - 1), tot = {};
    (records || []).forEach(function (r) {
      var mine = {};
      Object.keys(days(r)).forEach(function (d) {
        if (d < from || d > today) return;
        var v = days(r)[d].v || {};
        Object.keys(v).forEach(function (id) { if ((skip || []).indexOf(id) >= 0 || !(v[id] > 0)) return; tot[id] = tot[id] || { id: id, views: 0, people: 0 }; tot[id].views += v[id]; mine[id] = 1; });
      });
      Object.keys(mine).forEach(function (id) { tot[id].people++; });
    });
    return Object.keys(tot).map(function (k) { return tot[k]; }).sort(function (a, b) { return (b.views - a.views) || (b.people - a.people) || (a.id < b.id ? -1 : 1); });
  }


  /* ---------- how much each person uses it: Not on the app yet … Power user ---------- */
  // [id, English label]. 0 = not on the app; 1–5 are shown as a five-dot meter with the word. The words are translated where they are shown.
  var TX = function (x) { return x; };
  var LEVELS = [['none', TX('Not on the app yet')], ['started', TX('Just started')], ['going', TX('Getting going')], ['regular', TX('Regular')], ['keen', TX('Keen')], ['power', TX('Power user')]];
  var WINDOW = 28;   // days looked at
  /** { n: 0–5 (null when no usage has been recorded at all, so we only know they are on the app), id, on, days, parts, slipping }.
   *  From how many of the last 28 days the person opened the app, and how many different parts they use:
   *    opened on 0–1 days → 1 · 2–3 → 2 · 4–7 (about weekly) → 3 · 8–15 → 4 · 16 or more → 5
   *    fewer than 2 parts caps it at 3, fewer than 4 parts caps a 5 at 4, and someone who first opened the app in the last 14 days is "Just started".
   *  `slipping`: was using it, but has not opened it for 3 weeks or more. `tracking` says whether the church has any usage records yet. */
  function level(p, rec, today, tracking, skip) {
    var from = back(today, WINDOW - 1), d = days(rec), on = !!rec || !!(p && p.appFirstSeen);
    if (!on) return { n: 0, id: 'none', on: false, days: 0, parts: 0, slipping: false };
    if (!tracking) return { n: null, id: 'on', on: true, days: 0, parts: 0, slipping: false };
    var act = 0, seen = {}, n;
    Object.keys(d).forEach(function (k) {
      if (k < from || k > today || !(d[k].n > 0)) return;
      act++; Object.keys(d[k].v || {}).forEach(function (id) { if ((skip || ['home']).indexOf(id) < 0 && d[k].v[id] > 0) seen[id] = 1; });
    });
    var parts = Object.keys(seen).length, start = startedOn(p, rec), tenure = start ? Math.round((dayMs(today) - dayMs(start)) / DAY) : 999;
    n = act <= 1 ? 1 : act <= 3 ? 2 : act <= 7 ? 3 : act <= 15 ? 4 : 5;
    if (parts < 2 && n > 3) n = 3;
    if (parts < 4 && n === 5) n = 4;
    if (tenure <= 14) n = 1;
    var last = rec && rec.lastSeen ? rec.lastSeen.slice(0, 10) : '';
    return { n: n, id: LEVELS[n][0], on: true, days: act, parts: parts, slipping: tenure > WINDOW && (!last || last < back(today, 21)) };
  }
  /** { personId: level } for every adult still at the church. */
  function levels(people, records, today) {
    var by = index(records), out = {}, tracking = (records || []).length > 0;
    (people || []).forEach(function (p) { if (eligible(p)) out[p.id] = level(p, by[p.id], today, tracking); });
    return out;
  }
  /** How many adults are at each level 0–5 (and `on` for those on the app when no usage is recorded yet). */
  function spread(lv) {
    var c = [0, 0, 0, 0, 0, 0], on = 0, slipping = 0;
    Object.keys(lv).forEach(function (id) { var l = lv[id]; if (l.n === null) on++; else c[l.n]++; if (l.slipping) slipping++; });
    return { counts: c, on: on, slipping: slipping };
  }


  /* ---------- the record each person's own app keeps (written by js/usage-record.js) ---------- */
  /** The parts that are counted: the first part of the address (#/rosters/... → rosters). Anything else (a typo, an old link) is not. */
  var PART_IDS = ['home', 'me', 'people', 'rosters', 'leave', 'groups', 'care', 'life', 'leaders', 'messages', 'events', 'board', 'market',
    'library', 'archive', 'help', 'about', 'settings', 'privacy', 'import', 'words', 'support', 'usage'];
  var MAX_COUNT = 9999;
  /** The part an address opens: 'rosters' for '#/rosters/2026-11', 'home' for '' or '#/', '' if it isn't one that is counted. */
  function partOf(hash) {
    var id = String(hash || '').replace(/^#\/?/, '').split(/[/?]/)[0] || 'home';
    return PART_IDS.indexOf(id) >= 0 ? id : '';
  }
  /** How it was opened: the Android app, the web app on the home screen, or a browser tab. */
  function platformOf(o) { return o && o.android ? 'android' : o && o.standalone ? 'app' : 'browser'; }
  /** A whole number between 0 and MAX_COUNT. */
  function count(x) { x = Math.floor(Number(x) || 0); return x < 0 ? 0 : x > MAX_COUNT ? MAX_COUNT : x; }
  /** The record after adding what this device gathered since its last write.
   *  prev: the record as stored (or null); add: { 'YYYY-MM-DD': { n: sessions, v: { part: times }, q: database use } };
   *  c: { id, today, now (ISO time), version, platform }. Only counted parts, whole numbers and the last KEEP days are kept –
   *  the same shape the database rules check (firestore.rules okUse). */
  function merge(prev, add, c) {
    var from = back(c.today, KEEP - 1), out = { id: c.id, firstSeen: (prev && /^\d{4}-\d{2}-\d{2}$/.test(prev.firstSeen || '') && prev.firstSeen <= c.today) ? prev.firstSeen : c.today,
      lastSeen: c.now, version: String(c.version || '0.0.0'), platform: platformOf({ android: c.platform === 'android', standalone: c.platform === 'app' }), days: {} };
    function put(src) {
      Object.keys(src || {}).forEach(function (d) {
        // A day of the allowance may be a day ahead of the church's (west of California)
        if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d < from || (d > c.today && !((src[d] || {}).q && d === back(c.today, -1)))) return;
        var x = src[d] || {}, o = out.days[d] || (out.days[d] = { n: 0, v: {} });
        if (x.q) o.q = A.add(o.q || {}, src === add ? Object.assign({}, x.q, { x: out.version }) : x.q);
        o.n = count(o.n + count(x.n));
        Object.keys(x.v || {}).forEach(function (id) { if (PART_IDS.indexOf(id) >= 0) o.v[id] = count((o.v[id] || 0) + count(x.v[id])); });
      });
    }
    put(prev && prev.days); put(add);
    Object.keys(out.days).forEach(function (d) { var o = out.days[d]; if (!o.q) return; o.q = A.tidy(o.q); if (!o.q) delete o.q; else if (d < back(c.today, 14)) delete o.q.h; });   // when in the day: two weeks is enough
    Object.keys(out.days).sort().slice(0, -KEEP).forEach(function (d) { delete out.days[d]; });   // the rules allow KEEP days
    return out;
  }

  /* ---------- everything the page needs ---------- */
  function summary(d) {
    var rec = d.records || [], today = d.today, lv = levels(d.people, rec, d.today), a = adoption(d.people, rec), act7 = active(rec, today, 7), act30 = active(rec, today, 30);
    return {
      adoption: a, notOn: notOn(d.people, rec), onNow: onNow(rec, d.now),
      activeToday: active(rec, today, 1), active7: act7, active30: act30,
      stickiness: act30 ? Math.round(100 * act7 / act30) : 0,           // of those who used it this month, how many also this week
      daily: daily(rec, today, 14), weekdays: weekdays(rec, today, 28), growth: growth(d.people, rec, today, 12),
      versions: versions(rec, d.latest), platforms: platforms(rec), sections: sections(rec, today, 30, d.skip || ['home']),
      levels: lv, spread: spread(lv), recorded: rec.length
    };
  }

  /* ---------- made-up usage for the demo (so the page can be seen before a church has any) ---------- */
  function hash(s) { var h = 2166136261, i; s = String(s); for (i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    h ^= h >>> 16; h = Math.imul(h, 2246822507); h ^= h >>> 13; h = Math.imul(h, 3266489909); h ^= h >>> 16;   // mix, so ids that look alike don't land alike
    return (h >>> 0) / 4294967296; }
  var DEMO_PARTS = ['people', 'rosters', 'messages', 'events', 'care', 'life', 'leave', 'library', 'board', 'me'];
  function demo(people, today, nowMs, latest) {
    var out = [], old = ['0.115.2', '0.116.0', '0.117.4'];
    (people || []).forEach(function (p) {
      if (!eligible(p)) return;
      var h = hash(p.id), keen = partner(p) ? 0.68 : 0.3;
      if (h > keen) return;
      var r = { id: p.id, firstSeen: back(today, Math.floor(hash('f' + p.id) * 84)), version: hash('v' + p.id) < 0.7 ? latest : old[Math.floor(hash('o' + p.id) * old.length)],
        platform: hash('p' + p.id) < 0.45 ? 'android' : hash('q' + p.id) < 0.5 ? 'app' : 'browser', days: {}, lastSeen: '' };
      var i, last = '';
      for (i = 0; i < 30; i++) {
        var d = back(today, i), wd = new Date(dayMs(d)).getUTCDay(), chance = (wd === 0 ? 0.7 : wd === 3 ? 0.45 : 0.25) * (0.4 + 1.2 * (h / keen));
        if (d < r.firstSeen || hash(p.id + d) > chance) continue;
        var v = {}; DEMO_PARTS.forEach(function (id, k) { var x = hash(p.id + d + id) * (1 - k * 0.08); if (x > 0.35) v[id] = 1 + Math.floor(x * 4); });
        r.days[d] = { n: 1 + Math.floor(hash('n' + p.id + d) * 3), v: v }; if (!last) last = d;
      }
      r.lastSeen = last === today && hash('now' + p.id) < 0.12 ? new Date(nowMs - Math.floor(hash('m' + p.id) * 240000)).toISOString() : (last || r.firstSeen) + 'T09:00:00Z';
      out.push(r);
    });
    // why everything was downloaded again, made up too (Usage → Database use): a busy computer that keeps signing out, and one new device
    A.demo(out, nowMs, hash, latest);
    var today = A.day(nowMs), counted = out.filter(function (r) { return r.days && r.days[today] && r.days[today].q; });
    counted.sort(function (a, b) { return b.days[today].q.r - a.days[today].q.r || (a.id < b.id ? -1 : 1); }).slice(0, 2).forEach(function (r, i) { r.days[today].q.y = i ? { n: 1 } : { s: 2 }; });
    return out;
  }

  return { PART_IDS: PART_IDS, partOf: partOf, platformOf: platformOf, merge: merge, LEVELS: LEVELS, WINDOW: WINDOW, level: level, levels: levels, spread: spread, eligible: eligible, adoption: adoption, notOn: notOn, onNow: onNow, active: active, daily: daily, weekdays: weekdays, growth: growth,
    compare: compare, versions: versions, whoOnVersions: whoOnVersions, platforms: platforms, sections: sections, summary: summary, demo: demo, ONLINE_MS: ONLINE_MS, KEEP: KEEP };
})();
if (typeof module !== 'undefined') module.exports = Usage;
