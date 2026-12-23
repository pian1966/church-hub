/* Church & Trellis – Pastoral care: the Overview (cards, graphs, Church health lines) for pastors and the coordinator, and the coordinator's weekly
 * checklist on Home. It uses the open entries the phone already holds and the summary documents (careTally/last, careTally/<month>) – never a
 * list of visits (docs/PASTORAL-VISITS-PLAN.md 7.4). Who may open it is Hub.can('visits.overview'); the sums are Visits.* (js/visits.js). */
var VisitsOverview = (function () {
  'use strict';
  var H = Hub, S = Store, T = I18n.t, TN = I18n.tn, esc = H.esc, P = VisitsParts, G = VisitsGraphs;
  var cache = {};   // path -> { v, at, busy }: a summary document, asked for once a minute at most (v undefined: still loading; null: none)

  /** A summary document: returns what is held (undefined while it is being fetched, null when there is none). The page draws again when it lands. */
  function doc(path) {
    var c = cache[path];
    if (c && (c.busy || Date.now() - c.at < 60000)) return c.v;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return c ? c.v : null;   // offline: nothing to fetch, and no error
    cache[path] = { v: c ? c.v : undefined, at: c ? c.at : 0, busy: true };
    S.careGet(path).then(function (v) { return v; }, function () { return null; }).then(function (v) {
      cache[path] = { v: v || null, at: Date.now(), busy: false };
      if (/^#\/visits/.test(location.hash || '') || /^#\/home/.test(location.hash || '')) H.render();
    });
    return cache[path].v;
  }
  function forget() { cache = {}; }
  /** What was just saved, so the page shows it without asking for it again. */
  function put(path, v) { cache[path] = { v: v, at: Date.now(), busy: false }; }
  function st() { return S.settings() || {}; }
  function monthsBack(n) {
    var out = [], t = P.day(), y = Number(t.slice(0, 4)), m = Number(t.slice(5, 7));
    for (var i = n - 1; i >= 0; i--) { var mm = m - i, yy = y; while (mm < 1) { mm += 12; yy--; } out.push(yy + '-' + String(mm).padStart(2, '0')); }
    return out;
  }
  /** A household is a family record (Visits.household). Before 23 Dec 2026 a visit was counted under the person, and those dates stay, so the last
   *  visit of a household is the latest of every key its people could be held under. */
  var hhOf = Visits.household;
  function lastDays(last) {
    var h = (last && last.h) || {}, out = {};
    O_people().forEach(function (p) {
      var k = hhOf(p), d = [h[k], h[p.id], p.householdId && h[p.householdId]].filter(Boolean).sort().pop();
      if (d && (!out[k] || d > out[k])) out[k] = d;
    });
    return { h: out };
  }
  function O_people() { return P.people(); }
  /** Households: one id for each (a person with no household counts as their own). */
  function households() {
    var seen = {}; P.people().forEach(function (p) { seen[hhOf(p)] = 1; }); return Object.keys(seen);
  }
  function hhLabel(hid) {
    var m = S.find('people', function (p) { return hhOf(p) === hid && p.active !== false; })[0];
    return m ? T('{name} household', { name: m.lastName || H.name(m) }) : T('A household');
  }
  function hhPeople(hid) { return S.find('people', function (p) { return hhOf(p) === hid && p.active !== false && !p.binnedAt && !p.mergedInto; }); }
  function notMonths() { return Math.max(1, Math.min(36, Number(st().visitsMonths) || 6)); }
  function entries() { return P.openEntries(); }

  /* ---------- the four cards ---------- */
  function names(list, n) { return list.slice(0, n).map(function (x) { return esc(x); }).join(', ') + (list.length > n ? ' …' : ''); }
  function card(cls, icon, title, big, line, who, href) {
    return '<a class="v-ov-card ' + cls + '" href="' + href + '"><span class="v-ov-ico">' + P.ico(icon, 22) + '</span><span class="v-ov-t">' + esc(title) + '</span><b class="v-ov-n">' + big + '</b>' +
      '<span class="v-ov-l">' + esc(line) + '</span>' + (who ? '<small>' + who + '</small>' : '') + '</a>';
  }
  function cards() {
    var today = P.day(), es = entries(), ym = today.slice(0, 7), last = doc('careTally/last'), mon = doc('careTally/' + ym), out = [];
    // Visited this month
    var lh = last ? lastDays(last) : null, hs = lh ? Object.keys(lh.h).filter(function (h) { return lh.h[h] >= ym + '-01'; }) : [], total = mon && mon.n ? Object.keys(mon.n).reduce(function (a, k) { return a + (mon.n[k] || 0); }, 0) : 0;
    out.push(card('good', 'check', T('Visited this month'), last === undefined ? '…' : hs.length, last === undefined ? T('Loading…') : TN('{n} household visited', '{n} households visited', hs.length) + (total ? ' · ' + TN('{n} visit', '{n} visits', total) : ''), '', '#/visits/overview'));
    // Follow-ups due: overdue, or due within a week
    var soon = Visits.add(today, 7), due = es.filter(function (e) { return e.due && e.due <= soon; }).sort(function (a, b) { return a.due < b.due ? -1 : 1; }), late = due.filter(function (e) { return Visits.overdue(e, today, 0); }).length;
    out.push(card(late ? 'late' : 'calm', late ? 'alert' : 'clock', T('Follow-ups due'), due.length, late ? TN('{n} is overdue', '{n} are overdue', late) : T('Within the next 7 days'), names(due.map(function (e) { return P.nameOf(e.id, e); }), 3), '#/visits'));
    // Seriously ill
    var ill = es.filter(function (e) { return e.level === 1 || e.level === 2; });
    out.push(card('ill', 'heart', T('Seriously ill'), ill.length, ill.length ? T('At care level 1 or 2') : T('Nobody just now'), names(ill.map(function (e) { return P.nameOf(e.id, e); }), 3), '#/visits'));
    // Not visited in a while
    var nv = last === undefined ? null : Visits.notVisited(lastDays(last), households(), notMonths(), today);
    out.push(card('quiet', 'quiet', T('Not visited in a while'), nv ? nv.length : '…', nv ? T('Households with no visit in {n} months', { n: notMonths() }) : T('Loading…'), nv ? names(nv.map(hhLabel), 3) : '', '#/visits/map'));
    return '<div class="v-ov-cards">' + out.join('') + '</div>';
  }

  /* ---------- the graphs ---------- */
  function visitorRows() {
    var es = entries(), ids = {}, mins = (S.ministers ? S.ministers() : []).map(function (m) { return m.id || m; });
    es.forEach(function (e) { (e.visitors || []).forEach(function (v) { ids[v] = 1; }); });
    return Object.keys(ids).map(function (v) {
      var l = Visits.load(v, es, st(), mins.indexOf(v) >= 0), w = [];
      if (l.warn.indexOf('many') >= 0) w.push(T('More than the church’s limit.')); if (l.warn.indexOf('level2') >= 0) w.push(T('Several seriously ill.'));
      return { name: P.nameOf(v), value: l.count, warn: w.length > 0, note: w.join(' ') };
    }).sort(function (a, b) { return b.value - a.value; });
  }
  function groupRows(last) {
    var today = P.day(), n = notMonths(), out = [];
    (S.list('careGroups') || []).filter(function (g) { return g.type !== 'life'; }).forEach(function (g) {
      var hs = {}; (g.memberIds || []).forEach(function (id) { var p = P.person(id); if (p) hs[hhOf(p)] = 1; });
      var l = Object.keys(hs); if (l.length) out.push({ name: g.name || T('Care Group'), value: Math.round(Visits.coverage(last, l, n, today) * 100), of: 100, note: TN('{n} household', '{n} households', l.length) });
    });
    return out;
  }
  function graphs() {
    var today = P.day(), last = doc('careTally/last'), yms = monthsBack(6), ms = yms.map(function (ym) { return { ym: ym, n: (doc('careTally/' + ym) || {}).n || {} }; }), hh = households(), n = notMonths();
    var lh = lastDays(last), share = last ? Visits.coverage(lh, hh, n, today) : 0, groups = last ? groupRows(lh) : [], vr = visitorRows();
    return '<div class="v-ov-graphs">' +
      '<section class="panel"><h2>' + esc(T('Visits for each month')) + '</h2><p class="hint">' + esc(T('Every visit, call and prayer recorded, by month.')) + '</p>' + (yms.some(function (y) { return doc('careTally/' + y) === undefined; }) ? '<p class="hint">' + esc(T('Loading…')) + '</p>' : G.monthly(ms)) + '</section>' +
      '<section class="panel"><h2>' + esc(T('Who we have visited')) + '</h2><p class="hint">' + esc(T('Households visited in the last {n} months.', { n: n })) + '</p>' +
        (last === undefined ? '<p class="hint">' + esc(T('Loading…')) + '</p>' : G.ring(share, TN('{a} of {b} household', '{a} of {b} households', hh.length, { a: hh.length - Visits.notVisited(lh, hh, n, today).length, b: hh.length }))) +
        (groups.length ? '<h3 class="v-h3">' + esc(T('By Care Group')) + '</h3>' + G.bars(groups, '%') : '') + '</section>' +
      '<section class="panel"><h2>' + esc(T('Load by visitor')) + '</h2><p class="hint">' + esc(T('How many people each visitor looks after.')) + '</p>' + (vr.length ? G.bars(vr) : '<p class="hint">' + esc(T('No visitors are named yet.')) + '</p>') + '</section></div>';
  }

  /* ---------- Church health lines (counts only, never names) ---------- */
  function healthData() {
    var gs = (S.list('careGroups') || []).filter(function (g) { return g.type !== 'life'; }), ret = {};
    (S.list('careReturns') || []).forEach(function (r) { ret[r.id] = 1; });
    var leaderIds = []; gs.forEach(function (g) { (g.leaderIds || []).forEach(function (x) { if (leaderIds.indexOf(x) < 0) leaderIds.push(x); }); });
    return { entries: entries(), visitors: (st().carers || {}).visits || [], returns: ret, team: S.list('careTeam') || [], careLeads: S.careWho().careLeads, leaderIds: leaderIds, settings: st() };
  }
  function healthWords(l) {
    var n = l.n, w = {
      careLate: function () { return TN('{n} seriously ill or urgent person is more than 3 days overdue for a visit', '{n} seriously ill or urgent people are more than 3 days overdue for a visit', n); },
      careLoad: function () { return TN('{n} visitor has more people than the church’s limit', '{n} visitors have more people than the church’s limit', n); },
      careCheck: function () { return TN('{n} safeguarding check is past its renewal date', '{n} safeguarding checks are past their renewal date', n); },
      careReturn: function () { return TN('{n} visitor has not sent this month’s return', '{n} visitors have not sent this month’s return', n); },
      careLeads: function () { return TN('{n} Care Group leader’s list needs putting right', '{n} Care Group leaders’ lists need putting right', n); },
      careConcernEmpty: function () { return T('Pastoral care has no concern contacts yet (Settings → Pastoral care)'); },
      careConcernCheck: function () { return T('Is the list of concern contacts in Pastoral care still right? Please confirm it (Settings → Pastoral care)'); }
    }[l.id];
    return w ? w() : '';
  }
  function healthLines() { return Visits.healthLines(healthData(), P.day()).filter(function (l) { return healthWords(l); }); }
  function healthStrip() {
    var ls = healthLines(), every = { week: T('Weekly'), month: T('Monthly') };
    if (!ls.length) return '<section class="panel v-ov-health"><h2>' + P.ico('ok', 20) + ' ' + esc(T('Church health')) + '</h2><p class="hint">' + esc(T('Nothing in pastoral care needs a look this week.')) + '</p></section>';
    return '<section class="panel v-ov-health"><h2>' + P.ico('alert', 20) + ' ' + esc(T('Church health')) + '</h2><ul class="v-ov-list">' + ls.map(function (l) {
      return '<li>' + P.ico('quiet', 16) + '<span>' + esc(healthWords(l)) + '</span><small class="tag">' + esc(every[l.every] || '') + '</small></li>';
    }).join('') + '</ul><p class="hint">' + esc(T('Counts only: no names.')) + '</p></section>';
  }

  function page() {
    if (!entries().length && !households().length) return P.empty(T('Nothing to show yet'), T('When people are on the care list and visits are recorded, the overview shows who has been visited and who has not.'), '');
    return '<div class="v-over">' + cards() + graphs() + healthStrip() + '</div>';
  }

  /* ---------- the coordinator's weekly checklist on Home ---------- */
  function checklist() {
    var today = P.day(), es = entries(), ym = today.slice(0, 7), lines = [];
    var add = function (icon, text, href) { lines.push({ icon: icon, text: text, href: href }); };
    var late = es.filter(function (e) { return Visits.overdue(e, today, 0); }).length;
    if (late) add('alert', TN('{n} visit is overdue', '{n} visits are overdue', late), '#/visits');
    var noc = es.filter(function (e) { return e.consent === 'none' || !e.consent; }).length;
    if (noc) add('quiet', TN('{n} person has not been asked about consent yet', '{n} people have not been asked about consent yet', noc), '#/visits');
    var free = (S.list('careNeeds') || []).filter(function (n) { return !n.done && !n.who; }).length;
    if (free) add('plus', TN('{n} need has nobody responsible yet', '{n} needs have nobody responsible yet', free), '#/visits');
    var visitors = (st().carers || {}).visits || [], ret = {}; (S.list('careReturns') || []).forEach(function (r) { ret[r.id] = 1; });
    var miss = visitors.filter(function (v) { return !ret[ym + '_' + v]; }).length;
    if (miss) add('cal', TN('{n} monthly return is still to come', '{n} monthly returns are still to come', miss), '#/visits/team');
    var round = Visits.roundWeek(ym);
    if (!S.get('careRounds', ym) && today >= Visits.add(round, -7) && today <= Visits.add(round, 14) && Object.keys(Visits.roundFor(es)).length) add('church', T('Prepare this month’s communion list'), '#/visits/round');
    var pray = es.filter(function (e) { return (e.consent === 'person' || e.consent === 'kin') && Visits.followUps(e).some(function (f) { return f.kind === 'pray' && f.day >= today && f.day <= Visits.add(today, 2); }); });
    if (pray.length) add('heart', T('A prayer request to pass on: {list}', { list: Visits.initialsFor(pray.map(function (e) { return P.nameOf(e.id, e); })).join(', ') }), '#/visits');
    return lines;
  }
  function homeCard() {
    if (!H.isOn('visits') || !Visits.coord(S.careWho()) || (S.preview && S.preview())) return '';
    var ls = checklist();
    return '<section class="panel v-check-card"><h2>' + P.ico('ok', 20) + ' ' + esc(T('Pastoral care this week')) + '</h2>' +
      (ls.length ? '<ul class="v-ov-list">' + ls.map(function (l) { return '<li><a href="' + l.href + '">' + P.ico(l.icon, 16) + '<span>' + esc(l.text) + '</span></a></li>'; }).join('') + '</ul>' : '<p class="hint">' + esc(T('All clear this week. Thank you.')) + '</p>') + '</section>';
  }
  return { page: page, homeCard: homeCard, checklist: checklist, healthLines: healthLines, healthWords: healthWords, doc: doc, forget: forget, put: put, households: households, hhLabel: hhLabel, hhPeople: hhPeople, hhOf: hhOf, lastDays: lastDays, notMonths: notMonths, monthsBack: monthsBack };
})();
