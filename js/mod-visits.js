/* Church & Trellis – Pastoral care: the page (#/visits). Its own watercolour header and only the tabs this person may open (four at most;
 * Overview, Map, Reports and Team are behind ☰, each a page with a way back). The parts are in
 * js/visits/ (core: shared pieces, record: Record a visit, list: the care list and Referrals, person: a person's Care panel, "Someone is
 * unwell", concerns, the words of the messages). Off until an Administrator switches it on in Settings → Apps. Who sees what: Hub.can('visits.…')
 * for a page, Visits.* for a record (js/visits.js) – never worked out here. Plan: docs/PASTORAL-VISITS-PLAN.md. Words: js/i18n/visits.js. */
(function () {
  'use strict';
  var H = Hub, S = Store, T = I18n.t, TN = I18n.tn, esc = H.esc, P = VisitsParts;
  var HEART = P.IC.heart;
  function can(k) { return H.can('visits.' + k); }
  /** The pages this person may open, in order, as [address, name, number waiting]. */
  function tabs() {
    var t = [];
    if (can('list')) { t.push(['list', T('Care list')]);
      if (can('overview')) { t.push(['overview', T('Overview')]); if (VisitsMap.available()) t.push(['map', T('Map')]); }
      if (can('totals')) t.push(['reports', T('Reports')]);
      t.push(['referrals', T('Referrals'), VisitsList.refCount()]); t.push(['team', T('Team')]); }
    else if (can('overview')) { t.push(['overview', T('Overview')]); if (VisitsMap.available()) t.push(['map', T('Map')]); if (can('totals')) t.push(['reports', T('Reports')]); }
    if (can('mine')) t.push(['mine', T('My people')]);
    if (can('group')) t.push(['group', T('My group')]);
    if (can('ill') && !can('list')) t.push(['ill', T('Seriously ill')]);
    if (can('round')) t.push(['round', T('Communion round'), VisitsRound.roundCount()]);
    if (can('concerns') || can('list')) t.push(['concerns', T('Concerns'), VisitsUI.flagsOf().length]);
    return t;
  }
  function show() { return ['record', 'list', 'concerns', 'mine', 'group', 'ill', 'round', 'overview', 'totals'].some(can); }
  /** A communion assistant, or the secretary: the page is only what their tab shows – no Record a visit, no board. */
  function onlyOne() { return !can('list') && !can('mine') && !can('group'); }
  /** Which of them are tabs and which are behind ☰: Overview, Map, Reports and Team always are; never more than four tabs,
   *  so someone with several parts of their own as well (seriously ill, my group, my people) finds those behind ☰ too. */
  function split(all) {
    var pages = ['overview', 'map', 'reports', 'team'], row = all.filter(function (x) { return pages.indexOf(x[0]) < 0; });
    ['ill', 'group', 'mine'].forEach(function (k) { if (row.length > 4) row = row.filter(function (x) { return x[0] !== k; }); });
    return { row: row, behind: all.filter(function (x) { return row.indexOf(x) < 0; }) };
  }
  function render(p) {
    var ts = tabs(), s = split(ts), first = (s.row[0] || s.behind[0] || [''])[0], tab = p[0] || first;
    if (ts.length && !ts.some(function (x) { return x[0] === tab; })) tab = first;
    var address = function (id) { return '#/visits' + (id === first ? '' : '/' + id); };
    var inner = tab !== first ? s.behind.filter(function (x) { return x[0] === tab; })[0] : null;   // a page opened from ☰
    var primary = can('record') && !onlyOne() ? '<button type="button" class="btn main" data-act="visits:record">' + P.ico('plus', 18) + T('Record a visit') + '</button>' : '';
    var items = s.behind.map(function (x) { return '<a class="btn" href="' + address(x[0]) + '">' + esc(x[1]) + '</a>'; });
    // Add someone is in ☰, except while the empty care list shows its own Add someone button
    if (can('list') && !(tab === 'list' && !P.openEntries().length)) items.push('<button type="button" class="btn" data-act="visits:add">' + P.ico('plus', 18) + T('Add someone') + '</button>');
    if (can('list')) { items.push('<button type="button" class="btn" data-act="visits:paper">' + T('Add from the paper list') + '</button>'); items.push('<button type="button" class="btn" data-act="visits:whats">' + T('Copy for WhatsApp') + '</button>'); }
    if (can('settings') && H.isOn('visits')) items.push('<a class="btn" href="#/settings/visits">' + T('Settings') + '</a>');
    var more = items.length ? H.menu(T('More'), items, 'keep') : '';
    var html = inner ? '<a class="crumb v-crumb" href="#/visits">' + H.icon(H.ICON.back, 16) + T('Pastoral care') + '</a><div class="page-head v-head"><div><h1>' + esc(inner[1]) + '</h1></div></div>'
      : '<div class="page-head v-head"><div><h1>' + T('Pastoral care') + '</h1><p class="lead">' + T('Caring for one another, quietly and well.') + '</p></div><div class="btns">' + primary + more + '</div></div>';
    if (!inner && s.row.length > 1) html += '<nav class="seg v-tabs">' + s.row.map(function (x) { return '<a href="' + address(x[0]) + '"' + (tab === x[0] ? ' class="on"' : '') + '>' + esc(x[1]) + (x[2] ? ' <span class="badge">' + x[2] + '</span>' : '') + '</a>'; }).join('') + '</nav>';
    if (VisitsRecord.started() && !document.getElementById('v-rec')) html += '<div class="note info v-draftnote">' + T('You have a visit you started.') + ' <button type="button" class="link" data-act="visits:record">' + T('Carry on') + '</button></div>';
    // No tab at all (an Administrator, say, with no part in it; this page has no Record a visit button for them): say what the page is and who it is for
    var body = !ts.length ? P.empty(T('Care for people who are unwell or in need'), T('This page holds the care list, visits and needs, for pastors, the pastoral care coordinator, pastoral visitors and Care Group leaders.') + ' ' +
        (can('record') ? T('You can record a visit from a person’s own page, under Care.') + ' ' : '') +
        (can('settings') ? T('You can choose the coordinator and the visitors under Settings → Pastoral care, Who does what.') : T('An Administrator chooses who the visitors are.')), '') :
      tab === 'overview' ? VisitsOverview.page() : tab === 'map' ? VisitsMap.page() : tab === 'reports' ? VisitsReports.page() : tab === 'referrals' ? VisitsList.refsPage() : tab === 'team' ? VisitsTeam.teamPage() : tab === 'mine' ? VisitsMine.myPage() : tab === 'group' ? VisitsMine.groupPage() :
      tab === 'ill' ? VisitsRound.illPage() : tab === 'round' ? VisitsRound.roundPage() : tab === 'concerns' ? VisitsUI.concernsPage() : VisitsList.listPage();
    return html + '<div class="v-page">' + body + '</div>';
  }
  var actions = {};
  [VisitsRecord.actions, VisitsList.actions, VisitsUI.actions, VisitsTeam.actions, VisitsMine.actions, VisitsRound.actions, VisitsSettings.actions, VisitsMap.actions, VisitsReports.actions].forEach(function (a) { Object.keys(a).forEach(function (k) { actions[k] = a[k]; }); });
  H.register({
    id: 'visits', name: 'Pastoral care', desc: 'The care list, visits and their notes, needs, and the communion round', icon: HEART, tint: '#A8496B', optIn: true, show: show,
    render: render, actions: actions, after: function (p) { VisitsMap.after(p); },
    // Everyone signed in may say "Someone is unwell"; the card is on Home and on Me
    homeOrder: 30,
    homeCard: function () { return VisitsOverview.homeCard() + VisitsUI.homeCard() + VisitsSettings.homeCard(); },
    stat: function () { var n = P.openEntries().length; return can('list') ? (n ? TN('{n} person on the care list', '{n} people on the care list', n) : T('Nobody on the care list yet')) : onlyOne() && can('round') ? T('Communion round') : onlyOne() && can('ill') ? T('Seriously ill') : can('record') && !onlyOne() ? T('Record a visit') : T('The care list, visits and their notes, needs, and the communion round'); }   // Record a visit only where the page has that button
  });
})();
