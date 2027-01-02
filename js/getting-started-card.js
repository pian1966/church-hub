/*
 * Church & Trellis – the "Getting started with rosters" card on Home, for Administrators and Roster coordinators until the
 * church's first roster is published. It shows the next thing to do; See all steps opens the whole list, the Make a roster page
 * (#/rosters/make, drawn by js/mod-rosters.js from the same list and words). The steps and their states are js/getting-started.js. Hiding it is each person's own choice, kept on this device (Store.pref);
 * Help brings it back. Nothing is read from the database for it: these roles' phones already hold every list it looks at.
 */
(function () {
  'use strict';
  var H = Hub, S = Store, G = GettingStarted, T = I18n.t, esc = H.esc;
  var TX = function (s) { return s; };
  // For each step: its name, why it matters, and the words on its button (a screen's or a button's own name)
  var WORDS = {
    prepare: [TX('Prepare existing rosters'), TX('Run this once to turn on drafts. Every scheduled position already on the roster stays as it is, and nobody is told anything.'), TX('Prepare existing rosters')],
    services: [TX('Services'), TX('A roster needs dates: add the services that are coming.'), TX('Service dates')],
    departments: [TX('Departments and positions'), TX('These are the jobs on the roster, such as welcoming or sound.'), TX('Departments and positions')],
    people: [TX('Volunteers'), TX('Only people in a position can be put on the roster.'), TX('Departments and positions')],
    who: [TX('Who rosters'), TX('The office makes every roster unless you choose a leader.'), TX('Set up')],
    away: [TX('Ask who’s away'), TX('Ask before you fill the roster, so nobody is put on a day they are away.'), TX('Ask who’s away…')],
    fill: [TX('Fill the roster'), TX('Start a draft and put names on it. Volunteers don’t see a draft.'), TX('Open the roster')],
    publish: [TX('Check and publish'), TX('Volunteers are told only when it is published.'), TX('Open the roster')]
  };

  function role() { var u = H.user(); return S.preview() || (u && u.appRole) || ''; }
  function mine() { return !!H.user() && H.isOn('rosters') && (H.can('*') || role() === 'rosters') && !(S.quotaView && S.quotaView()); }
  function data() {
    return { today: H.today(), draftsOn: S.rosterConfig().draftsOn === true, admin: H.can('*'), services: S.list('services'), teams: S.list('teams'), positions: S.list('positions'),
      skills: S.list('skills'), people: S.list('people'), assignments: S.list('assignments'), rosterPeriods: S.list('rosterPeriods'), awayAsks: S.list('awayAsks'), blockOf: S.rosterBlock, slots: Serving.slots(S.settings()).map(function (x) { return x.id; }) };
  }
  function key() { return 'gettingStartedHidden:' + (H.user() || {}).id; }
  function hidden() { return S.pref(key()) === '1'; }

  var DAYS = [TX('Sunday'), TX('Monday'), TX('Tuesday'), TX('Wednesday'), TX('Thursday'), TX('Friday'), TX('Saturday')];
  function shortWords(step) {
    var x = step.slot && Serving.slots(S.settings()).filter(function (y) { return y.id === step.slot; })[0];
    return x ? T('No {service} services after {date}', { service: T(DAYS[x.day || 0]) + ' ' + x.label + (x.venue ? ' · ' + x.venue : ''), date: H.fmt(step.until, true) })
      : T('Dates until {date} only', { date: H.fmt(step.until, true) });
  }
  /** A link to the step's screen, or the button that opens its window. */
  function go(s, cls, inner) {
    return s.act ? '<button type="button" class="' + cls + '" data-act="' + s.act + '">' + inner + '</button>' : '<a class="' + cls + '" href="#/' + s.to + '">' + inner + '</a>';
  }
  function card() {
    try {
      if (!mine() || hidden()) return '';
      var d = data(); if (!G.show(d)) return '';
      var rows = G.steps(d), next = G.next(rows), done = G.done(rows), w = next && WORDS[next.id];
      return '<section class="panel gs-card" id="gs-card" aria-labelledby="gs-title">' +
        '<div class="gs-head"><h2 id="gs-title">' + T('Getting started with rosters') + '</h2><span class="gs-count">' + T('{n} of 7 done', { n: done }) + '</span></div>' +
        '<div class="gs-bar" aria-hidden="true"><i style="width:' + Math.round(done / G.TOTAL * 100) + '%"></i></div>' +
        (next ? '<div class="gs-next" data-step="' + next.id + '"><p class="gs-eyebrow">' + T('Next step') + '</p><h3>' + esc(T(w[0])) + '</h3><p>' + esc(T(w[1])) + '</p>' + (next.until ? '<p>' + esc(shortWords(next)) + '</p>' : '') + go(next, 'btn primary', esc(T(w[2]))) + '</div>' : '') +
        '<p class="gs-all"><a class="link" id="gs-all" href="#/rosters/make">' + T('See all steps') + '</a></p>' +
        (S.preview() ? '' : '<p class="gs-foot"><button type="button" class="link" data-gs="hide">' + T('Hide this card') + '</button></p>') + '</section>';
    } catch (e) { console.error('getting started', e); return ''; }
  }
  /** On Help, only while this person has hidden a card that would otherwise be on their Home. */
  function helpRow() {
    if (!mine() || S.preview() || !hidden() || !G.show(data())) return '';
    return '<section class="panel gs-back" id="gs-back"><p>' + T('You hid the Getting started with rosters card.') + '</p><button type="button" class="btn" data-gs="show">' + T('Show it on Home again') + '</button></section>';
  }
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest && ev.target.closest('[data-gs]'); if (!b || !H.user()) return;
    if (b.dataset.gs === 'hide') { S.pref(key(), '1'); H.render(); H.toast(T('Hidden. You can bring it back from Help.')); }
    else { S.pref(key(), ''); H.go('home'); }
  });

  window.GettingStartedCard = { card: card, helpRow: helpRow, data: data, words: WORDS };
})();
