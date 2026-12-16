/* Church & Trellis – Pastoral care: the Communion round (the month's list by area, a tick each, printable; a communion assistant sees only this),
 * Copy for WhatsApp (one text for each visitor's week, from Visits.sentence: initials and days only) and the Seriously ill list (the secretary's
 * and every Care Group leader's door: name, where they are, since when and the date of the last visit – nothing else, and nothing to open).
 * Who may see a page is Hub.can('visits.…'); the Seriously ill list is its own small records (careIll) for the secretary and leaders, the entries
 * for the team; ticks are Store.roundTick. */
(function () {
  'use strict';
  var H = Hub, S = Store, T = I18n.t, TN = I18n.tn, esc = H.esc, P = VisitsParts;

  /* ---------- the Communion round ---------- */
  function ym() { return P.day().slice(0, 7); }
  function roundOf() { return S.get('careRounds', ym()); }
  function byArea(rows) {
    var g = {}; Object.keys(rows || {}).forEach(function (id) { var r = rows[id], a = r.area || ''; (g[a] = g[a] || []).push(Object.assign({ id: id }, r)); });
    return Object.keys(g).sort(function (a, b) { return (a || '￿').localeCompare(b || '￿'); }).map(function (a) { return [a, g[a].sort(function (x, y) { return String(x.name).localeCompare(String(y.name)); })]; });
  }
  function rowHtml(r, done) {
    var d = done && done[r.id];
    return '<div class="v-round-row' + (d ? ' done' : '') + '"><button type="button" class="v-tick' + (d ? ' on' : '') + '" role="checkbox" aria-checked="' + (!!d) + '" data-act="visits:roundtick" data-id="' + esc(r.id) + '"' + (d ? ' disabled' : '') + ' aria-label="' + esc(T('Taken communion: {name}', { name: r.name || T('Someone') })) + '">' + (d ? P.ico('check', 18) : '') + '</button>' +
      '<span class="grow"><b>' + esc(r.name || T('Someone')) + '</b>' + (r.addr ? '<small>' + P.ico('pin', 13) + esc(r.addr) + '</small>' : '') + (r.place ? '<small>' + esc(r.place) + '</small>' : '') + '</span>' +
      (d ? '<span class="v-round-on">' + esc(H.fmt(d.on, true)) + '</span>' : '') + '</div>';
  }
  function roundPage() {
    var r = roundOf();
    if (!r) {
      var mk = H.can('visits.list') ? '<button type="button" class="btn primary" data-act="visits:roundmake">' + P.ico('plus', 18) + esc(T('Make this month’s list')) + '</button>' : '';
      return P.empty(T('No communion round for this month yet'), H.can('visits.list') ? T('The list is made from everyone at care level 4 and anyone who asked for communion, once they have agreed to be on the care list.') : T('The coordinator or a minister will make this month’s list. It will appear here.'), mk);
    }
    var groups = byArea(r.rows), n = Object.keys(r.rows || {}).length, done = Object.keys(r.done || {}).length;
    if (!n) return P.empty(T('Nobody is on this month’s round'), T('People at care level 4, and anyone who asked for communion, appear here once they have agreed to be on the care list.'), '');
    return '<div class="v-round"><p class="v-round-top">' + P.ico('church', 18) + '<span>' + esc(r.week ? T('The round starts in the week of {d}.', { d: H.fmt(r.week, true) }) : T('This month’s round')) + ' · ' + esc(T('{a} of {b} done', { a: done, b: n })) + '</span>' +
      '<button type="button" class="btn small" data-act="visits:roundprint">' + esc(T('Print')) + '</button></p>' +
      groups.map(function (g) { return '<section class="v-group"><h2>' + esc(g[0] || T('Other')) + ' <span class="v-count">' + g[1].length + '</span></h2><div class="v-round-list">' + g[1].map(function (x) { return rowHtml(x, r.done); }).join('') + '</div></section>'; }).join('') + '</div>';
  }
  function printRound() {
    var r = roundOf(); if (!r) return; var w = window.open('', '_blank'); if (!w) { H.toast(T('Please allow pop-ups to print.'), true); return; }
    var rows = byArea(r.rows).map(function (g) {
      return '<h2>' + esc(g[0] || T('Other')) + '</h2>' + g[1].map(function (x) { return '<div class="r"><span class="b"></span><div><b>' + esc(x.name || '') + '</b><br>' + esc([x.addr, x.place].filter(Boolean).join(' · ')) + '</div></div>'; }).join('');
    }).join('');
    w.document.write('<!doctype html><meta charset="utf-8"><title>' + esc(T('Communion round')) + '</title><style>body{font:15px/1.5 system-ui,sans-serif;margin:24px;color:#222}h1{font-size:22px;margin:0 0 4px}h2{font-size:16px;margin:18px 0 6px;border-bottom:1px solid #ccc}.r{display:flex;gap:12px;align-items:flex-start;margin:8px 0}.b{width:18px;height:18px;border:2px solid #444;border-radius:4px;flex:0 0 auto;margin-top:2px}p{color:#666;margin:0}</style><h1>' + esc(T('Communion round')) + '</h1><p>' + esc(r.week ? T('The week of {d}', { d: H.fmt(r.week, true) }) : '') + '</p>' + rows + '<script>window.onload=function(){window.print()}<\/script>');
    w.document.close();
  }

  /* ---------- Copy for WhatsApp ---------- */
  function dayWord(e) {
    if (!e.due) return T('when you can');
    if (Visits.overdue(e, P.day(), 0)) return T('overdue');
    if (e.due <= P.day()) return T('today');
    try { return new Date(e.due + 'T00:00:00Z').toLocaleDateString(I18n.get(), { weekday: 'short', timeZone: 'UTC' }); } catch (x) { return e.due; }
  }
  function textFor(visitor) {
    var es = P.openEntries().filter(function (e) { return (e.visitors || []).indexOf(visitor) >= 0; }).sort(function (a, b) { return (a.due || '9') < (b.due || '9') ? -1 : 1; });
    if (!es.length) return '';
    var inis = Visits.initialsFor(es.map(function (e) { return P.nameOf(e.id, e); })), list = es.map(function (e, i) { return inis[i] + ' (' + dayWord(e) + ')'; });
    var s = Visits.sentence('visit', list); return T(s.text, { list: s.list });
  }
  function whatsDialog() {
    var team = ((S.settings() || {}).carers || {}).visits || [];
    var rows = team.map(function (id) { return { id: id, text: textFor(id) }; }).filter(function (x) { return x.text; });
    var html = H.dialogHead(T('Copy for WhatsApp'), T('One short text for each visitor. It has initials and days only: no names, places or reasons.')) + '<div class="dlg-body">' +
      (rows.length ? rows.map(function (x, i) {
        return '<div class="v-whats"><b>' + esc(P.nameOf(x.id)) + '</b><textarea rows="2" readonly id="vw-' + i + '">' + esc(x.text) + '</textarea><button type="button" class="btn small" data-act="visits:whatscopy" data-i="' + i + '">' + P.ico('check', 16) + esc(T('Copy')) + '</button></div>';
      }).join('') : '<p class="hint">' + esc(T('No visitor has anyone on their list this week.')) + '</p>') + '</div><div class="dlg-foot"><button type="button" class="btn" data-act="hub:close">' + esc(T('Close')) + '</button></div>';
    H.modal(html, T('Copy for WhatsApp'));
  }

  /* ---------- the Seriously ill list ---------- */
  // The team works from the entries it holds; the secretary and every Care Group leader from the list's own small records (careIll, D3),
  // handed to the rows in the shape they read. Urgent first, then by name.
  function illList() {
    var w = S.careWho();
    var rows = Visits.team(w) ? P.openEntries().filter(function (e) { return (e.level === 1 || e.level === 2) && Visits.canSeeEntry(w, e); })
      : (S.list('careIll') || []).map(function (r) { return { id: r.id, level: r.level, where: r.where, place: r.place, since: r.since, last: r.last, card: { name: r.name } }; });
    return rows.sort(function (a, b) { return a.level - b.level || P.nameOf(a.id, a).localeCompare(P.nameOf(b.id, b)); });
  }
  function illRow(e) {
    var pl = e.place ? (S.get('visitPlaces', e.place) || {}).name : '';
    return '<div class="v-ill-row"><span class="v-ill-name">' + H.avatar(P.person(e.id) || { firstName: P.nameOf(e.id, e) }, 36) + '<b>' + esc(P.nameOf(e.id, e)) + '</b></span>' +
      '<span class="v-ill-where">' + P.ico(e.where === 'hospital' ? 'hospital' : 'home', 14) + esc(P.whereWord(e.where || 'home')) + (pl ? ' · ' + esc(pl) : '') + '</span>' +
      '<span class="v-ill-since">' + esc(e.since ? T('Since {d}', { d: H.fmt(e.since, true) }) : '') + '</span>' +
      '<span class="v-ill-last">' + esc(e.last ? T('Last visited {d}', { d: H.fmt(e.last, true) }) : T('Not visited yet')) + '</span></div>';
  }
  function illPage() {
    var l = illList();
    if (!l.length) return P.empty(T('Nobody is seriously ill on the list'), T('People at care levels 1 and 2 who have agreed to be on the care list appear here, so the church can pray and remember them.'), '');
    return '<p class="hint">' + esc(T('Only the name, where they are, since when and the date of the last visit. Please keep this to yourself.')) + '</p><div class="v-ill">' + l.map(illRow).join('') + '</div>';
  }

  var actions = {
    roundmake: function () { S.roundMake(ym()).then(function () { return P.whenHeld(function () { return !!roundOf(); }, 4000); }).then(function () { H.render(); }, P.fail); },
    roundtick: function (el) {
      var id = el.dataset.id; el.disabled = true;
      S.roundTick(ym(), id).then(function () { return P.whenHeld(function () { return !!((roundOf() || {}).done || {})[id]; }, 3000); }).then(function () { H.render(); }, function (e) { el.disabled = false; P.fail(e); });
    },
    roundprint: printRound,
    whats: whatsDialog,
    whatscopy: function (el) {
      var t = document.getElementById('vw-' + el.dataset.i); if (!t) return; t.select();
      (navigator.clipboard ? navigator.clipboard.writeText(t.value) : Promise.reject()).then(function () { H.toast(T('Copied.')); }, function () { try { document.execCommand('copy'); H.toast(T('Copied.')); } catch (x) {} });
    }
  };
  window.VisitsRound = { roundPage: roundPage, illPage: illPage, illList: illList, textFor: textFor, actions: actions, roundCount: function () { var r = roundOf(); return r ? Object.keys(r.rows || {}).length - Object.keys(r.done || {}).length : 0; } };
})();
