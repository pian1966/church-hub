/* Church & Trellis – Pastoral care: the Reports tab. The Monthly summary (the coordinator prepares it by the 10th: the seven measures with their targets,
 * the names at care levels 1 and 2, the team's load and any problems; saved by Store.careMonthSave as careMonth with names and careStats with numbers only),
 * the Council report (every six months, beside the six before) and the Yearly report: totals only, no names, printed or downloaded as a PDF.
 * The sums are Visits.measures / statsOf / council / yearly (js/visits.js); the page reads the 12 careStats months it needs and nothing else.
 * Who may open it: Hub.can('visits.totals'). The three boxes of the Council report and the fuel fund figure are typed in and save by themselves
 * with that half-year (Store.careCouncilSave); only the team (pastors, the coordinator) may type in them. Count again (the team) works a month's
 * counts out from its visits, shows the difference first, then saves it with an Undo (Store.careRecount). */
var VisitsReports = (function () {
  'use strict';
  var H = Hub, S = Store, T = I18n.t, TN = I18n.tn, esc = H.esc, P = VisitsParts, O = VisitsOverview, G = VisitsGraphs;
  var R = { month: '', half: '', year: '', typed: {}, count: null, busy: false };   // typed: { half: { box: what was typed and is not saved yet } }

  function st() { return S.settings() || {}; }
  function ymNow() { return P.day().slice(0, 7); }
  function addM(ym, n) { return Visits.addMonths(ym + '-01', n).slice(0, 7); }
  function monthName(ym) { try { return new Date(ym + '-01T00:00:00Z').toLocaleDateString(I18n.get(), { month: 'long', year: 'numeric', timeZone: 'UTC' }); } catch (x) { return ym; } }
  /** By the 10th the coordinator is still working on last month's summary. */
  function defaultMonth() { return P.day().slice(8, 10) <= '10' ? addM(ymNow(), -1) : ymNow(); }
  function month() { return R.month || (R.month = defaultMonth()); }
  /** A half-year as 'yyyy-1' (January to June) or 'yyyy-2'. The newest one that has ended, or the one in progress in its first month. */
  function halfMonths(h) { var y = h.slice(0, 4), s = h.slice(5) === '1' ? 1 : 7; return [0, 1, 2, 3, 4, 5].map(function (i) { return y + '-' + String(s + i).padStart(2, '0'); }); }
  function halfBefore(h) { return h.slice(5) === '2' ? h.slice(0, 4) + '-1' : (Number(h.slice(0, 4)) - 1) + '-2'; }
  function halves() {
    var y = Number(ymNow().slice(0, 4)), cur = y + (Number(ymNow().slice(5)) <= 6 ? '-1' : '-2'), out = [cur], h = cur;
    for (var i = 0; i < 3; i++) { h = halfBefore(h); out.push(h); }
    return out;
  }
  function half() { return R.half || (R.half = halfBefore(halves()[0])); }
  function halfName(h) { return (h.slice(5) === '1' ? T('January to June') : T('July to December')) + ' ' + h.slice(0, 4); }
  function year() { return R.year || (R.year = String(Number(ymNow().slice(0, 4)) - (ymNow().slice(5) === '01' ? 1 : 0))); }
  function yearMonths(y) { return [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(function (m) { return y + '-' + String(m).padStart(2, '0'); }); }

  /** Who sees names in the summary: the Rector, the ministers and the coordinator. */
  function mayNames() {
    var me = P.me().id, ids = ((S.settings() || {}).ministers || []).concat((S.ministers ? S.ministers() : []).map(function (m) { return m.id || m; }));
    return !!(S.isRector && S.isRector()) || ids.indexOf(me) >= 0 || Visits.coord(S.careWho());
  }
  function isMinister(id) { return (S.ministers ? S.ministers() : []).some(function (m) { return (m.id || m) === id; }); }

  /* ---------- the seven measures ---------- */
  var LABELS = {
    onTime: function () { return T('First contact on time'); }, overdue: function () { return T('Overdue visits at care levels 1 and 2'); }, needsMet: function () { return T('Needs met by their date'); },
    people: function () { return T('People on the care list'); }, communion: function () { return T('Housebound people given communion'); }, load5: function () { return T('Visitors with more people than the limit'); },
    bereave: function () { return T('Bereavement contacts made'); }
  };
  function pct(v) { return Math.round((v || 0) * 100) + '%'; }
  function measureText(m) {
    if (m.kind === 'levels') return [1, 2, 3, 4].map(function (l) { return l + ': ' + ((m.value || {})[l] || 0); }).join(' · ');
    if (m.kind === 'share') return pct(m.value) + (m.of !== undefined ? ' (' + T('of {n}', { n: m.of }) + ')' : '');
    return String(m.value);
  }
  function measureOk(m) { return m.kind === 'share' ? m.value >= m.target : m.kind === 'count' ? m.value <= m.target : null; }
  function targetText(m) { return m.kind === 'share' ? T('Target {n}', { n: pct(m.target) }) : m.kind === 'count' ? T('Target {n}', { n: m.target }) : ''; }
  function measureRows(ms) {
    return (ms || []).map(function (m) {
      var ok = measureOk(m), icon = ok === null ? 'heart' : ok ? 'ok' : 'alert';
      return '<li class="' + (ok === false ? 'warn' : '') + '">' + P.ico(icon, 18) + '<span class="v-m-l"><b>' + esc((LABELS[m.id] || function () { return m.id; })()) + '</b><small>' + esc(targetText(m)) + (ok === null ? '' : ' · ' + esc(ok ? T('On target') : T('Needs a look'))) + '</small></span><span class="v-m-v">' + esc(measureText(m)) + '</span></li>';
    }).join('');
  }

  /* ---------- Prepare this month's summary ---------- */
  function prepare() {
    if (R.busy) return; R.busy = true; var ym = month(), today = P.day(), es = S.list('care') || [], needs = S.list('careNeeds') || [], round = S.get('careRounds', ym);
    var ms = Visits.measures(es, needs, round, ym, today, st(), isMinister);
    // The month's counts, and the people whose care ended in it (this phone holds only open entries). Not to be read: refused, and nothing is prepared
    S.careMonthCounts(ym).then(function (r) {
      var tally = r.tally || { n: {}, by: {} }, was = r.was, wasStats = r.wasStats, inMonth = function (d) { return String(d || '').slice(0, 7) === ym; }, gone = {};
      r.ended.forEach(function (e) { gone[e.id] = 1; });
      var here = es.filter(function (e) { return !gone[e.id]; });   // everyone once: someone who came on the list and left it in the same month counts in both
      var extra = { joined: here.concat(r.ended).filter(function (e) { return inMonth(e.since); }).length, left: r.ended.length,
        help: needs.filter(function (n) { return n.done && inMonth(n.doneOn || n.by); }).length, housebound: es.filter(function (e) { return e.open && e.level === 4; }).length, visitors: Object.keys(tally.by || {}).length };
      var stats = Visits.statsOf(ym, ms, tally, extra);
      var names = es.filter(function (e) { return e.open && (e.level === 1 || e.level === 2); }).map(function (e) { return { id: e.id, level: e.level, name: P.nameOf(e.id, e) }; });
      var vis = {}; es.forEach(function (e) { if (e.open) (e.visitors || []).forEach(function (v) { vis[v] = 1; }); });
      var load = Object.keys(vis).map(function (v) { var l = Visits.load(v, es, st(), isMinister(v)); return { id: v, name: P.nameOf(v), count: l.count, level2: l.level2, warn: l.warn }; });
      var problems = O.healthLines().map(function (l) { return { id: l.id, n: l.n }; });
      var summary = { ym: ym, measures: ms, names: names, load: load, problems: problems, at: today, by: P.me().id };
      return S.careMonthSave(ym, summary, stats).then(function () {
        O.forget();
        P.say(T('The summary for {month} is ready.', { month: monthName(ym) }), was ? function () { return S.careMonthSave(ym, was, wasStats || {}).then(function () { O.forget(); }); } : null);
        return P.whenHeld(function () { return true; }, 300);
      });
    }).then(function () { R.busy = false; H.render(); }, function (e) { R.busy = false; P.fail(e); H.render(); });
  }
  function summarySection() {
    var ym = month(), sum = O.doc('careMonth/' + ym), opts = [0, 1, 2, 3, 4, 5].map(function (i) { var m = addM(ymNow(), -i); return '<option value="' + m + '"' + (m === ym ? ' selected' : '') + '>' + esc(monthName(m)) + '</option>'; }).join('');
    var head = '<div class="v-rep-head"><div><h2>' + esc(T('Monthly summary')) + '</h2><p class="hint">' + esc(T('The coordinator prepares it by the 10th. It works out the seven measures from the care list, then keeps it.')) + '</p></div>' +
      '<div class="btns"><select data-vrep="month" data-plain aria-label="' + esc(T('Month')) + '">' + opts + '</select>' + (team() ? '<button type="button" class="btn" data-act="visits:recount">' + esc(T('Count again')) + '</button>' : '') + '<button type="button" class="btn primary" data-act="visits:prep"' + (R.busy ? ' disabled' : '') + '>' + P.ico('check', 16) + esc(T('Prepare this month’s summary')) + '</button></div></div>';
    if (sum === undefined) return '<section class="panel v-rep">' + head + '<p class="hint">' + esc(T('Loading…')) + '</p></section>';
    if (!sum) return '<section class="panel v-rep">' + head + '<p class="hint">' + esc(T('No summary for {month} yet.', { month: monthName(ym) })) + '</p></section>';
    var names = mayNames(), by = { 1: [], 2: [] }; (sum.names || []).forEach(function (n) { if (by[n.level]) by[n.level].push(n.name); });
    return '<section class="panel v-rep">' + head + '<ul class="v-measures">' + measureRows(sum.measures) + '</ul>' +
      (names ? '<h3 class="v-h3">' + esc(T('People at care levels 1 and 2')) + '</h3><p class="hint">' + esc(T('Names are shown to the Rector, the ministers and the coordinator only.')) + '</p>' +
        [1, 2].map(function (l) { return '<p><b>' + esc(P.levelName(l)) + ' · ' + esc(P.levelWord(l)) + ':</b> ' + (by[l].length ? esc(by[l].join(', ')) : esc(T('Nobody'))) + '</p>'; }).join('') : '') +
      ((sum.load || []).length ? '<h3 class="v-h3">' + esc(T('The team’s load')) + '</h3>' + G.bars((sum.load || []).map(function (x) { return { name: x.name, value: x.count, warn: (x.warn || []).length > 0 }; }).sort(function (a, b) { return b.value - a.value; })) : '') +
      '<h3 class="v-h3">' + esc(T('Problems')) + '</h3>' + ((sum.problems || []).length ? '<ul class="v-ov-list">' + sum.problems.map(function (l) { return '<li>' + P.ico('alert', 16) + '<span>' + esc(O.healthWords(l)) + '</span></li>'; }).join('') + '</ul>' : '<p class="hint">' + esc(T('None this month.')) + '</p>') +
      '<div class="btns"><button type="button" class="btn" data-act="visits:printsum">' + P.ico('check', 16) + esc(T('Print')) + '</button></div></section>';
  }

  /* ---------- Count again: the difference first, then the save, with an Undo ---------- */
  function team() { return Visits.team(S.careWho()); }
  function countTable(c) {
    var add = function (o) { return Object.keys(o).reduce(function (a, k) { return a + (o[k] || 0); }, 0); };
    var rows = Visits.KINDS.filter(function (k) { return c.was.n[k] || c.n[k]; }).map(function (k) { return [P.kindWord(k), c.was.n[k] || 0, c.n[k] || 0]; });
    return table(rows.concat([[T('Visits, calls and prayers recorded'), add(c.was.n), add(c.n)]]), T('Before'), T('Counted now'));
  }
  function countDialog() {
    var c = R.count, m = monthName(month()), body, go = false;
    if (!c) body = '<p class="hint">' + esc(T('Counting the visits…')) + '</p>';
    else if (c.none) body = '<p>' + esc(T('No visits are recorded for {month}, so there is nothing to count.', { month: m })) + '</p>';
    else if (c.same) body = '<p class="note info">' + P.ico('ok', 16) + ' ' + esc(T('The counts for {month} are right. Nothing needs changing.', { month: m })) + '</p>';
    else {
      go = true; var days = Object.keys(c.back).length;
      body = countTable(c) + (days ? '<p>' + esc(T('The date of the last visit is put right for some households too.')) + '</p>' : '') +
        '<p class="hint">' + esc(T('Visits marked as a mistake are left out, and so are visits that have been deleted since.')) + '</p>' +
        (O.doc('careMonth/' + c.ym) ? '<p class="hint">' + esc(T('Prepare this month’s summary again afterwards, so that it uses the new counts.')) + '</p>' : '');
    }
    H.modal(H.dialogHead(T('Count again'), m) + '<div class="dlg-body v-recount">' + body + '</div><div class="dlg-foot"><button type="button" class="btn" data-act="hub:close">' + esc(go ? T('Cancel') : T('Close')) + '</button>' +
      (go ? '<button type="button" class="btn primary" data-act="visits:recountgo">' + esc(T('Use the new counts')) + '</button>' : '') + '</div>', T('Count again'));
  }
  function recount() {
    var ym = month(); if (R.busy) return; R.busy = true; R.count = null; countDialog();
    S.careRecount(ym).then(function (c) { R.busy = false; R.count = c; if (document.querySelector('.v-recount')) countDialog(); }, function (e) { R.busy = false; H.closeModal(); P.fail(e); });
  }
  function recountGo(el) {
    var c = R.count; if (!c || R.busy) return; R.busy = true; el.disabled = true;
    S.careRecountSave(c).then(function () {
      R.busy = false; R.count = null; H.closeModal(); O.forget(); H.render();
      P.say(T('The counts for {month} were put right.', { month: monthName(c.ym) }), function () { return S.careRecountUndo(c).then(function () { O.forget(); }); });
    }, function (e) { R.busy = false; H.closeModal(); P.fail(e); });
  }

  /* ---------- Council and Yearly: totals only ---------- */
  function statsOf(months) { return months.map(function (m) { return O.doc('careStats/' + m); }); }
  function loading(months) { return statsOf(months).some(function (d) { return d === undefined; }); }
  function sums(t) { var g = G.groupOf(t.kinds); return { visits: t.visits || 0, g: g, joined: t.joined || 0, left: t.left || 0, communions: t.communions || 0, help: t.help || 0, bereave: t.bereave || 0, people: t.people || {} }; }
  function rowsFor(now, before, yearlyOnly) {
    var a = sums(now), b = before ? sums(before) : null, rows = [[T('Visits, calls and prayers recorded'), a.visits, b && b.visits]];
    G.GROUPS.forEach(function (g) { rows.push(['   ' + G.groupWord(g[0]), a.g[g[0]], b && b.g[g[0]]]); });
    rows.push([T('Joined the care list'), a.joined, b && b.joined], [T('Left the care list'), a.left, b && b.left], [T('Communion visits'), a.communions, b && b.communions], [T('Needs met'), a.help, b && b.help], [T('Bereavement contacts due'), a.bereave, b && b.bereave]);
    if (!yearlyOnly) [1, 2, 3, 4].forEach(function (l) { rows.push([T('Care level {n} at the end', { n: l }) + ' · ' + P.levelWord(l), a.people[l] || 0, b && (b.people[l] || 0)]); });
    return rows;
  }
  function table(rows, c1, c2) {
    return '<table class="vg-table v-rep-table"><thead><tr><th></th><th>' + esc(c1) + '</th>' + (c2 ? '<th>' + esc(c2) + '</th>' : '') + '</tr></thead><tbody>' + rows.map(function (r) {
      return '<tr><th>' + esc(r[0]) + '</th><td>' + r[1] + '</td>' + (c2 ? '<td>' + (r[2] === null || r[2] === undefined ? '' : r[2]) + '</td>' : '') + '</tr>';
    }).join('') + '</tbody></table>';
  }
  function counted(months) { return statsOf(months).filter(Boolean).length; }
  function councilModel() {
    var h = half(), now = halfMonths(h), before = halfMonths(halfBefore(h));
    if (loading(now.concat(before)) || O.doc(boxPath(h)) === undefined) return null;
    var c = Visits.council(statsOf(now).filter(Boolean), statsOf(before).filter(Boolean));
    return { h: h, c: c, rows: rowsFor(c.now, c.before), n: counted(now), nb: counted(before) };
  }
  /* The boxes typed in: what is typed and not saved yet, otherwise what is kept with the half-year. Offline they can only be read: what is
   * kept may not have reached this phone, and typing would replace words nobody can see. */
  function boxPath(h) { return 'careStats/council-' + h; }
  function boxOf(h, k) { var t = (R.typed[h] || {})[k], d = O.doc(boxPath(h)) || {}; return t !== undefined ? t : d[k] === undefined ? '' : String(d[k]); }
  function mayType() { return team() && !S.offline(); }
  function box(k, label) { return P.field(label, '<textarea rows="3" maxlength="600" data-vrep="' + k + '"' + (mayType() ? '' : ' readonly') + '>' + esc(boxOf(half(), k)) + '</textarea>'); }
  var boxTimer = 0;
  function typed(k, v) { var h = half(); (R.typed[h] = R.typed[h] || {})[k] = v; boxSaid(''); clearTimeout(boxTimer); boxTimer = setTimeout(boxSave, 800); }
  function boxSaid(words) { var el = document.getElementById('v-council-saved'); if (el) el.textContent = words; }
  function boxSave() {
    clearTimeout(boxTimer);
    Object.keys(R.typed).forEach(function (h) {
      var sent = Object.assign({}, R.typed[h]); if (!Object.keys(sent).length) return;
      S.careCouncilSave(h, sent).then(function () {
        O.put(boxPath(h), Object.assign({}, O.doc(boxPath(h)) || {}, sent));
        Object.keys(sent).forEach(function (k) { if (R.typed[h][k] === sent[k]) delete R.typed[h][k]; });   // typed on since: kept until its own save
        if (!Object.keys(R.typed[h]).length) boxSaid(T('Saved.'));
      }, P.fail);
    });
  }
  function councilSection() {
    var h = half(), m = councilModel(), opts = halves().map(function (x) { return '<option value="' + x + '"' + (x === h ? ' selected' : '') + '>' + esc(halfName(x)) + '</option>'; }).join('');
    var head = '<div class="v-rep-head"><div><h2>' + esc(T('Council report')) + '</h2><p class="hint">' + esc(T('Every six months. Totals only, with no names, beside the six months before.')) + '</p></div><div class="btns"><select data-vrep="half" data-plain aria-label="' + esc(T('Period')) + '">' + opts + '</select></div></div>';
    if (!m) return '<section class="panel v-rep">' + head + '<p class="hint">' + esc(T('Loading…')) + '</p></section>';
    return '<section class="panel v-rep">' + head + (m.n ? '' : '<p class="note info">' + P.ico('quiet', 16) + ' ' + esc(T('No monthly summaries have been prepared for this period yet. Prepare them above and the totals appear here.')) + '</p>') +
      (m.n && m.n < 6 ? '<p class="hint">' + esc(T('Only {n} of the 6 months have a summary; the others count as nothing.', { n: m.n })) + '</p>' : '') + table(m.rows, halfName(m.h), halfName(halfBefore(m.h))) +
      '<div class="two">' + P.field(T('Fuel fund (rand)'), '<input type="number" min="0" step="1" data-vrep="fuel" value="' + esc(boxOf(h, 'fuel')) + '"' + (mayType() ? '' : ' readonly') + '>', '', T('The figure from the treasurer. It is typed in, not worked out.')) + '</div>' +
      '<p class="note warn v-nonames">' + P.ico('lock', 16) + ' ' + esc(T('Please leave out names and anything about one person’s health in these three boxes. Council and the congregation may read this report.')) + '</p>' +
      box('well', T('What went well')) + box('hard', T('What is hard')) + box('ask', T('What we ask of Council')) +
      (mayType() ? '<p class="hint">' + esc(T('What you type here saves by itself, with this report.')) + ' <span id="v-council-saved" aria-live="polite"></span></p>' : '') +
      '<div class="btns"><button type="button" class="btn primary" data-act="visits:council" data-v="print">' + esc(T('Print')) + '</button><button type="button" class="btn" data-act="visits:council" data-v="pdf">' + esc(T('Download as a PDF')) + '</button></div></section>';
  }
  function yearModel() {
    var y = year(), months = yearMonths(y); if (loading(months)) return null;
    var t = Visits.yearly(statsOf(months).filter(Boolean));
    return { y: y, rows: rowsFor(t, null, true), n: counted(months) };
  }
  function yearlySection() {
    var y = year(), m = yearModel(), cy = Number(ymNow().slice(0, 4)), opts = [cy, cy - 1, cy - 2].map(function (x) { return '<option value="' + x + '"' + (String(x) === y ? ' selected' : '') + '>' + x + '</option>'; }).join('');
    var head = '<div class="v-rep-head"><div><h2>' + esc(T('Yearly report')) + '</h2><p class="hint">' + esc(T('The year’s totals only: no names, and no people by care level.')) + '</p></div><div class="btns"><select data-vrep="year" data-plain aria-label="' + esc(T('Year')) + '">' + opts + '</select></div></div>';
    if (!m) return '<section class="panel v-rep">' + head + '<p class="hint">' + esc(T('Loading…')) + '</p></section>';
    return '<section class="panel v-rep">' + head + (m.n ? '' : '<p class="note info">' + P.ico('quiet', 16) + ' ' + esc(T('No monthly summaries have been prepared for {year} yet.', { year: y })) + '</p>') + table(m.rows, y) +
      '<div class="btns"><button type="button" class="btn primary" data-act="visits:yearly" data-v="print">' + esc(T('Print')) + '</button><button type="button" class="btn" data-act="visits:yearly" data-v="pdf">' + esc(T('Download as a PDF')) + '</button></div></section>';
  }
  function page() { return '<div class="v-reports">' + summarySection() + councilSection() + yearlySection() + '</div>'; }

  /* ---------- print and PDF: the same blocks written two ways ---------- */
  function church() { return st().churchName || ''; }
  function councilBlocks(m) {
    var b = [{ h: T('Pastoral care: report to Council') }, { p: church() + ' · ' + halfName(m.h) }, { rows: m.rows, c1: halfName(m.h), c2: halfName(halfBefore(m.h)) }];
    var fuel = boxOf(m.h, 'fuel'); if (fuel !== '') b.push({ p: T('Fuel fund (rand)') + ': ' + fuel });
    [['well', T('What went well')], ['hard', T('What is hard')], ['ask', T('What we ask of Council')]].forEach(function (x) { var w = boxOf(m.h, x[0]).trim(); if (w) b.push({ h2: x[1] }, { p: w }); });
    b.push({ small: T('Totals only. No names.') + ' · Church & Trellis' });
    return b;
  }
  function yearBlocks(m) { return [{ h: T('Pastoral care: the year {year}', { year: m.y }) }, { p: church() }, { rows: m.rows, c1: m.y }, { small: T('Totals only. No names.') + ' · Church & Trellis' }]; }
  function summaryBlocks(sum) {
    var b = [{ h: T('Pastoral care: summary for {month}', { month: monthName(sum.ym) }) }, { p: church() },
      { rows: (sum.measures || []).map(function (m) { return [(LABELS[m.id] || function () { return m.id; })(), measureText(m), targetText(m)]; }), c1: T('This month'), c2: T('Target') }];
    if (mayNames()) {
      b.push({ h2: T('People at care levels 1 and 2') });
      [1, 2].forEach(function (l) { b.push({ p: P.levelName(l) + ' · ' + P.levelWord(l) + ': ' + ((sum.names || []).filter(function (n) { return n.level === l; }).map(function (n) { return n.name; }).join(', ') || T('Nobody')) }); });
      b.push({ small: T('Names are shown to the Rector, the ministers and the coordinator only. Please keep this page safe.') });
    }
    b.push({ h2: T('Problems') }); (sum.problems || []).length ? sum.problems.forEach(function (l) { b.push({ p: '• ' + O.healthWords(l) }); }) : b.push({ p: T('None this month.') });
    return b;
  }
  function blocksHtml(blocks) {
    return blocks.map(function (x) {
      if (x.h) return '<h1>' + esc(x.h) + '</h1>'; if (x.h2) return '<h2>' + esc(x.h2) + '</h2>'; if (x.p) return '<p>' + esc(x.p).replace(/\n/g, '<br>') + '</p>'; if (x.small) return '<p class="s">' + esc(x.small) + '</p>';
      return '<table><thead><tr><th></th><th>' + esc(x.c1 || '') + '</th>' + (x.c2 ? '<th>' + esc(x.c2) + '</th>' : '') + '</tr></thead><tbody>' + x.rows.map(function (r) { return '<tr><td>' + esc(r[0]) + '</td><td>' + esc(r[1]) + '</td>' + (x.c2 ? '<td>' + esc(r[2] === null || r[2] === undefined ? '' : r[2]) + '</td>' : '') + '</tr>'; }).join('') + '</tbody></table>';
    }).join('');
  }
  function printBlocks(title, blocks) {
    var w = window.open('', '_blank'); if (!w) { H.toast(T('Please allow pop-ups to print.'), true); return; }
    w.document.write('<!doctype html><meta charset="utf-8"><title>' + esc(title) + '</title><style>body{font:14px/1.5 system-ui,sans-serif;margin:28px;color:#222;max-width:760px}h1{font-size:22px;margin:0 0 4px}h2{font-size:16px;margin:18px 0 4px}p{margin:4px 0 8px}.s{color:#666;font-size:12px}' +
      'table{border-collapse:collapse;width:100%;margin:10px 0}th,td{text-align:left;padding:5px 8px;border-bottom:1px solid #ddd}thead th{border-bottom:2px solid #999;font-size:12px}td+td,th+th{text-align:right}</style><body>' + blocksHtml(blocks) + '<script>window.onload=function(){setTimeout(function(){window.print()},200)}<\/script></body>');
    w.document.close();
  }
  /** A small PDF writer for a page of headings, lines and tables (Helvetica, A4). The file is plain ASCII: other letters are written as escapes. */
  function pdfEnc(s) { return String(s === null || s === undefined ? '' : s).replace(/[\\()]/g, '\\$&').replace(/[^\x20-\x7E]/g, function (c) { var n = c.charCodeAt(0); return n < 256 ? '\\' + ('00' + n.toString(8)).slice(-3) : '?'; }); }
  function pdf(blocks) {
    var PW = 595, PH = 842, M = 50, pages = [], cur, top;
    var np = function () { cur = []; pages.push(cur); top = M; };
    var need = function (h) { if (!cur || top + h > PH - M) np(); };
    var put = function (s, x, size, bold) { cur.push('BT /' + (bold ? 'F2' : 'F1') + ' ' + size + ' Tf ' + x + ' ' + (PH - top - size) + ' Td (' + pdfEnc(s) + ') Tj ET'); };
    var para = function (s, size, bold, gap) { RosterPDF.wrap(s, size, PW - 2 * M, bold).forEach(function (l) { need(size * 1.4); put(l, M, size, bold); top += size * 1.4; }); top += gap || 0; };
    np();
    blocks.forEach(function (x) {
      if (x.h) para(x.h, 18, true, 6); else if (x.h2) { top += 8; para(x.h2, 13, true, 2); } else if (x.p) para(x.p, 11, false, 3); else if (x.small) para(x.small, 9, false, 3);
      else {
        var c2 = x.c2 !== undefined, xs = c2 ? [M, 340, 450] : [M, 400];
        need(20); put('', xs[0], 10, true); put(x.c1 || '', xs[1], 10, true); if (c2) put(x.c2 || '', xs[2], 10, true); top += 16;
        x.rows.forEach(function (r) { need(16); put(r[0], xs[0], 10, false); put(r[1], xs[1], 10, false); if (c2) put(r[2] === null || r[2] === undefined ? '' : r[2], xs[2], 10, false); top += 15; });
        top += 6;
      }
    });
    var objs = [], add = function (s) { objs.push(s); return objs.length; };
    add('<< /Type /Catalog /Pages 2 0 R >>'); add('');
    add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'); add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    var kids = pages.map(function (p) {
      var body = p.join('\n'), c = add('<< /Length ' + body.length + ' >>\nstream\n' + body + '\nendstream');
      return add('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + PW + ' ' + PH + '] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ' + c + ' 0 R >>');
    });
    objs[1] = '<< /Type /Pages /Kids [' + kids.map(function (k) { return k + ' 0 R'; }).join(' ') + '] /Count ' + kids.length + ' >>';
    var out = '%PDF-1.4\n', at = [];
    objs.forEach(function (o, i) { at.push(out.length); out += (i + 1) + ' 0 obj\n' + o + '\nendobj\n'; });
    var xref = out.length;
    return out + 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n' + at.map(function (a) { return ('0000000000' + a).slice(-10) + ' 00000 n \n'; }).join('') + 'trailer\n<< /Size ' + (objs.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n';
  }
  function deliver(how, name, blocks) {
    if (how === 'pdf') { H.download(name.replace(/[^\w\- ]+/g, '').replace(/\s+/g, '-') + '.pdf', pdf(blocks), 'application/pdf'); try { S.audit('Pastoral care: downloaded a report (totals only)', 'care'); } catch (e) { /* the audit is best effort */ } }
    else printBlocks(name, blocks);
  }

  var actions = {
    prep: function () { prepare(); },
    recount: function () { recount(); }, recountgo: function (el) { recountGo(el); },
    printsum: function () { var s = O.doc('careMonth/' + month()); if (s) printBlocks(T('Pastoral care: summary for {month}', { month: monthName(s.ym) }), summaryBlocks(s)); },
    council: function (el) { var m = councilModel(); if (m) deliver(el.dataset.v, T('Pastoral care report to Council') + ' ' + m.h, councilBlocks(m)); },
    yearly: function (el) { var m = yearModel(); if (m) deliver(el.dataset.v, T('Pastoral care report') + ' ' + m.y, yearBlocks(m)); }
  };
  if (typeof document !== 'undefined') {
    document.addEventListener('change', function (ev) {
      var t = ev.target, k = t && t.getAttribute && t.getAttribute('data-vrep'); if (!k) return;
      if (k === 'month') { R.month = t.value; H.render(); } else if (k === 'half') { R.half = t.value; H.render(); } else if (k === 'year') { R.year = t.value; H.render(); } else boxSave();   // leaving a box saves it at once
    });
    document.addEventListener('input', function (ev) { var t = ev.target, k = t && t.getAttribute && t.getAttribute('data-vrep'); if (k && (k === 'well' || k === 'hard' || k === 'ask' || k === 'fuel')) typed(k, t.value); });
  }
  return { page: page, actions: actions, pdf: pdf, councilBlocks: councilBlocks, summaryBlocks: summaryBlocks, measureRows: measureRows, defaultMonth: defaultMonth, halves: halves };
})();
