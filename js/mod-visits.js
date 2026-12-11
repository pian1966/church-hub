/* Church & Trellis – Pastoral care: the page (#/visits). Its own watercolour header and only the tabs this person may open. The parts are in
 * js/visits/ (core: shared pieces, record: Record a visit, list: the care list and Referrals, person: a person's Care panel, "Someone is
 * unwell", concerns, the words of the messages). Off until an Administrator switches it on in Settings → Apps. Who sees what: Hub.can('visits.…')
 * for a page, Visits.* for a record (js/visits.js) – never worked out here. Plan: docs/PASTORAL-VISITS-PLAN.md. Words: js/i18n/visits.js. */
(function () {
  'use strict';
  var H = Hub, S = Store, T = I18n.t, TN = I18n.tn, esc = H.esc, P = VisitsParts;
  var HEART = P.IC.heart;
  function can(k) { return H.can('visits.' + k); }
  function tabs() {
    var t = [];
    if (can('list')) { t.push(['', T('Care list')]); t.push(['referrals', T('Referrals'), VisitsList.refCount()]); }
    if (can('concerns') || can('list')) t.push(['concerns', T('Concerns'), VisitsUI.flagsOf().length]);
    return t;
  }
  function show() { return can('record') || can('list') || can('concerns'); }
  function render(p) {
    var tab = p[0] || '', ts = tabs(), mine = !ts.length || (tab && !ts.some(function (x) { return x[0] === tab; }));
    if (mine) tab = '';
    var primary = can('record') ? '<button type="button" class="btn primary" data-act="visits:record">' + P.ico('plus', 18) + T('Record a visit') + '</button>' : '';
    var more = can('list') && (tab || S.list('care').length) ? H.menu(T('More'), ['<button type="button" class="btn" data-act="visits:add">' + T('Add someone') + '</button>']) : '';
    var html = '<div class="page-head v-head"><div><h1>' + T('Pastoral care') + '</h1><p class="lead">' + T('Caring for one another, quietly and well.') + '</p></div><div class="btns">' + primary + more + '</div></div>';
    if (VisitsRecord.started() && !document.getElementById('v-rec')) html += '<div class="note info v-draftnote">' + T('You have a visit you started.') + ' <button type="button" class="link" data-act="visits:record">' + T('Carry on') + '</button></div>';
    if (ts.length > 1) html += '<nav class="seg">' + ts.map(function (x) { return '<a href="#/visits' + (x[0] ? '/' + x[0] : '') + '"' + (tab === x[0] ? ' class="on"' : '') + '>' + esc(x[1]) + (x[2] ? ' <span class="badge">' + x[2] + '</span>' : '') + '</a>'; }).join('') + '</nav>';
    var body = !ts.length ? P.empty(T('Record a visit in about thirty seconds'), T('Who you visited, where, and a short note on who may read it. If you are offline it waits and is sent when you are back.'), '') : tab === 'referrals' ? VisitsList.refsPage() : tab === 'concerns' ? VisitsUI.concernsPage() : VisitsList.listPage();
    return html + '<div class="v-page">' + body + '</div>';
  }
  var actions = {};
  [VisitsRecord.actions, VisitsList.actions, VisitsUI.actions].forEach(function (a) { Object.keys(a).forEach(function (k) { actions[k] = a[k]; }); });
  H.register({
    id: 'visits', name: 'Pastoral care', desc: 'The care list, visits and their notes, needs, and the communion round', icon: HEART, tint: '#A8496B', optIn: true, show: show,
    render: render, actions: actions,
    // Everyone signed in may say "Someone is unwell"; the card is on Home and on Me
    homeCard: function () { return VisitsUI.homeCard(); },
    stat: function () { var n = P.openEntries().length; return can('list') ? (n ? TN('{n} person on the care list', '{n} people on the care list', n) : T('Nobody on the care list yet')) : T('Record a visit'); }
  });
})();
