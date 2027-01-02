/*
 * Church & Trellis – How often people serve: the page #/rosters/load (2 Jan 2027). Who may be serving too much, and who too little, in a month or a
 * quarter; the sums are js/serve-load.js. Nothing is saved or sent, and nobody in the lists is told.
 *
 * Only the church office has it ('rosters.manage' or '*', as on the Roster tab): its phones hold every scheduled position already.
 * js/mod-rosters.js hands over its module with ServeLoadUI.join, and what it shares: { data, monthName, head, tabs, nobody }.
 */
(function () {
  'use strict';
  var H = Hub, S = Store, T = I18n.t, TN = I18n.tn, esc = H.esc, L = ServeLoad;
  var SHOWN = 10;
  var share = null, state = { kind: 'month', ym: '', all: {} };

  function may() { return H.can('rosters.manage') || H.can('*'); }
  function short(ym) { return share.monthName(ym); }
  function title(list) { return list.length < 2 ? short(list[0]) : T('{first} to {last}', { first: I18n.mon()[+list[0].slice(5) - 1], last: short(list[list.length - 1]) }); }
  function times(n) { return TN('{n} day', '{n} days', n); }
  function posName(id) { return (S.get('positions', id) || {}).name || ''; }
  function freqWord(f) { return T(Serving.freqShort(f)).toLowerCase(); }

  /** Why someone is in their group, in one plain sentence each. */
  function why(r) {
    return r.why.map(function (w) {
      if (w.k === 'asked') return T('{position}: {days}, but asked for {often}', { position: posName(w.position), days: times(w.n), often: freqWord(w.freq) });
      if (w.k === 'twice') return TN('At two services on one day, {n} time', 'At two services on one day, {n} times', w.n);
      if (w.k === 'most') return T('On {n} of the {of} service days', { n: w.n, of: w.of });
      if (w.k === 'typical') return T('More than twice as often as most people');
      if (w.k === 'none') return T('Not scheduled at all. Could do {days}', { days: times(w.asked) });
      return T('Could do {days}', { days: times(w.asked) });
    });
  }
  /** One mark for each service day: filled when they serve, with a number when it is more than one service. */
  function marks(r, days) {
    return '<span class="sl-days" aria-hidden="true">' + days.map(function (d) {
      var n = r.on[d] || 0; return '<i class="' + (n ? 'on' : '') + '" title="' + esc(H.fmt(d)) + '">' + (n > 1 ? n : '') + '</i>';
    }).join('') + '</span>';
  }
  function row(r, res) {
    var p = S.get('people', r.id), name = p ? H.name(p) : ''; if (!name) return '';
    var said = why(r), where = r.positions.map(posName).filter(Boolean).join(', ');
    return '<a class="sl-row" href="#/people/p/' + esc(r.id) + '"><span class="sl-who"><b>' + esc(name) + '</b>' + (where ? '<small class="muted">' + esc(where) + '</small>' : '') +
      said.map(function (x) { return '<small class="sl-why">' + esc(x) + '</small>'; }).join('') + marks(r, res.days) + '</span>' +
      '<span class="sl-n"><b>' + r.n + '</b><small>' + (r.n === 1 ? T('day') : T('days')) + '</small></span></a>';
  }
  var GROUPS = [
    ['over', function () { return T('May be serving too much'); }, function () { return T('More than they asked for, or on most service days.'); }],
    ['busy', function () { return T('Serving a lot'); }, function () { return T('It fits what they asked for, but is worth a look.'); }],
    ['little', function () { return T('Could serve more'); }, function () { return T('On less than half of the days they said they could.'); }],
    ['fine', function () { return T('About right'); }, function () { return ''; }]
  ];
  function group(g, res) {
    var list = res.groups[g[0]]; if (!list.length) return '';
    var all = state.all[g[0]], shown = all || g[0] === 'over' ? list : list.slice(0, SHOWN);
    var body = (g[2]() ? '<p class="hint">' + g[2]() + '</p>' : '') + '<div class="sl-list">' + shown.map(function (r) { return row(r, res); }).join('') + '</div>' +
      (shown.length < list.length ? '<button type="button" class="btn quiet" data-act="rosters:loadall" data-g="' + g[0] + '">' + T('Show all {n}', { n: list.length }) + '</button>' : '');
    if (g[0] === 'fine') return '<details class="panel sl-group sl-fine" id="sl-fine"' + (all ? ' open' : '') + '><summary>' + g[1]() + ' (' + list.length + ')</summary>' + body + '</details>';
    return '<section class="panel sl-group sl-' + g[0] + '" id="sl-' + g[0] + '"><h2>' + g[1]() + ' (' + list.length + ')</h2>' + body + '</section>';
  }
  /** How many people serve on one day, two days …: a bar each. */
  function spread(res) {
    var top = Math.max.apply(null, res.spread.map(function (x) { return x.people; }));
    return '<section class="panel sl-spread"><h2>' + T('How it is shared out') + '</h2><p class="hint">' +
      esc(T('{people} serve. The middle person serves on {middle} and the average is {average}.', { people: TN('{n} person', '{n} people', res.serving), middle: times(res.median), average: String(res.average) })) + '</p>' +
      res.spread.map(function (x) {
        return '<div class="sl-bar"><span>' + times(x.n) + '</span><span class="sl-track"><i style="width:' + Math.max(3, Math.round(x.people / top * 100)) + '%"></i></span><b>' + TN('{n} person', '{n} people', x.people) + '</b></div>';
      }).join('') + '</section>';
  }
  function page() {
    var ym = state.ym || RosterCore.monthOf(H.today()), list = L.months(state.kind, ym), res = L.analyse(share.data(), list);
    var kind = function (k, text) { return '<button type="button" class="chip-pill' + (state.kind === k ? ' on' : '') + '" aria-pressed="' + (state.kind === k) + '" data-act="rosters:loadkind" data-k="' + k + '">' + text + '</button>'; };
    var html = share.head(T('How often people serve'), T('See at a glance who may be doing too much, and who could do more.'), '', H.back('#/rosters/teams', T('Departments and positions'))) + share.tabs('teams') +
      '<div class="sl-pick"><div class="sl-kinds" role="group" aria-label="' + esc(T('How long')) + '">' + kind('month', T('A month')) + kind('quarter', T('A quarter')) + '</div>' +
      '<div class="sl-when"><button type="button" class="icon-btn" data-act="rosters:loadstep" data-d="-1" aria-label="' + esc(T('Earlier')) + '">' + H.icon(H.ICON.back, 18) + '</button><b role="status">' + esc(title(list)) + '</b>' +
      '<button type="button" class="icon-btn sl-next" data-act="rosters:loadstep" data-d="1" aria-label="' + esc(T('Later')) + '">' + H.icon(H.ICON.back, 18) + '</button></div></div>';
    if (!res.serving) return html + '<div class="empty"><p>' + T('Nobody is on the roster in this period.') + '</p></div>';
    var tile = function (g, text) { var n = res.groups[g].length; return '<button type="button" class="sl-tile sl-' + g + '" data-act="rosters:loadgo" data-g="' + g + '"' + (n ? '' : ' disabled') + '><b>' + n + '</b><span>' + text + '</span></button>'; };
    html += '<div class="sl-tiles">' + tile('over', T('May be serving too much')) + tile('busy', T('Serving a lot')) + tile('little', T('Could serve more')) + tile('fine', T('About right')) + '</div>' +
      (res.drafts ? '<p class="note info">' + T('Draft places are counted too, so this can still change.') + '</p>' : '');
    return html + GROUPS.slice(0, 3).map(function (g) { return group(g, res); }).join('') + spread(res) + group(GROUPS[3], res) +
      '<p class="hint">' + T('Each mark is a service day. A “no”, a break and days away don’t count against anyone, and employed staff are left out. Only the church office sees this page.') + '</p>';
  }

  function join(mod, shared) {
    share = shared;
    var render = mod.render;
    mod.render = function (p) { return p[0] === 'load' && may() ? page() : render.call(this, p); };   // anyone else gets what they had before
    mod.actions.loadkind = function (el) { state.kind = el.dataset.k === 'quarter' ? 'quarter' : 'month'; state.all = {}; H.render(); };
    mod.actions.loadstep = function (el) { state.ym = L.step(state.kind, state.ym || RosterCore.monthOf(H.today()), +el.dataset.d); state.all = {}; H.render(); };
    mod.actions.loadall = function (el) { state.all[el.dataset.g] = true; H.render(); };
    mod.actions.loadgo = function (el) {
      var x = document.getElementById('sl-' + el.dataset.g); if (!x) return;
      if (x.tagName === 'DETAILS') x.open = true;
      x.scrollIntoView({ block: 'start' });
    };
  }
  window.ServeLoadUI = { join: join };
})();
