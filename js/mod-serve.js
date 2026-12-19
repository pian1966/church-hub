/* Church & Trellis – Serve: a card per role, and offering to help (docs/ROSTERING-PLAN.md "Me and Serve").
 * Rules (which cards, open or ask first, the child-protection check) are in js/serving.js; firestore.rules says the same.
 *   open role      → the person goes onto the team at once (skills), the leaders and roster team are told (Messages: joined),
 *                    and the person sees the three things to do next;
 *   anything else  → an offer (serveOffers, kind join, teamId) for the team's leader or the roster coordinator to answer.
 * Answering turns and changing how you serve are on Me. */
(function () {
  'use strict';
  var H = Hub, esc = H.esc, S = Store, T = I18n.t;
  var ICON = 'M3 14h3l4 3h6a2 2 0 0 0 0-4h-4M6 20l-3-1M10 17l5 3 6-5a2 2 0 0 0-2.6-3L16 13M13 9s-4-2.2-4-5a2.2 2.2 0 0 1 4-1.3A2.2 2.2 0 0 1 17 4c0 2.8-4 5-4 5z';

  function me() { return H.user(); }
  function mySkills() { var u = me(); return S.find('skills', function (k) { return k.personId === u.id; }); }
  function myOffers() { var u = me(); return S.find('serveOffers', function (o) { return o.personId === u.id && o.kind !== 'team'; }); }   // a request to join a team is asked and shown by js/teams-ui.js
  function cards() { return Serving.serveCards({ teams: S.list('teams'), positions: S.list('positions'), skills: mySkills(), offers: myOffers(), settings: S.settings() }); }
  function card(id) { return cards().filter(function (c) { return c.pos.id === id; })[0]; }
  /** The names of a team's leaders, where I may see them ('' otherwise). */
  function leaders(team) {
    return (team.leaderIds || []).map(function (id) { var p = S.get('people', id); return p ? H.name(p) : ''; }).filter(Boolean).join(', ');
  }
  function chip(x) { return '<span class="svc-chip" style="' + RosterServices.themeStyle(Serving.themeOf(x)) + '">' + esc(Serving.slotLabel(x.id, S.settings())) + '</span>'; }
  function askedFirst(c) {
    var who = leaders(c.team);
    return who ? T('{name} will be asked first', { name: who }) : T('The church office will be asked first');
  }

  /** Who looks at a request to join first: the leaders if the phone can name them, otherwise the church office. */
  function lookAt(team) {
    var who = leaders(team);
    return who ? T('{name} or the church office will look at your request.', { name: who }) : T('The church office will look at your request.');
  }

  function cardHtml(c) {
    var o = c.asked, waiting = o && o.status === 'waiting';
    return '<article class="panel serve-card" data-role="' + esc(c.pos.id) + '"><h3>' + esc(c.pos.name) + '</h3>' +
      (c.pos.tooltip ? '<p class="serve-what">' + esc(c.pos.tooltip) + '</p>' : '') +
      '<span class="svc-chips">' + c.slots.map(chip).join('') + '</span>' +
      '<p class="serve-line">' + (c.communion ? T('On communion Sundays') : c.special ? T('At special services') : T('You choose how often')) + '</p>' +
      (c.check ? '<p class="serve-line serve-check">' + H.icon(H.ICON.check, 15) + T('Child-protection check first') + '</p>' : '') +
      (c.open && !waiting ? '<p class="serve-line muted">' + T('New to this? You can learn alongside someone.') + '</p>' : '') +
      (c.open && !waiting ? '<p class="serve-line serve-next">' + T('You’ll join the team straight away.') + '</p>' : '') +
      (waiting ? '<div class="serve-foot"><span class="tag warn">' + T('Waiting for an answer') + '</span><button class="btn small" data-act="serve:withdraw" data-id="' + esc(o.id) + '">' + T('Take back') + '</button></div>'
        : '<div class="serve-foot"><button class="btn" data-act="serve:join" data-p="' + esc(c.pos.id) + '">' + (c.open ? T('Offer to join') : T('Ask to join')) + '</button>' +
          (c.open ? '' : '<small class="muted serve-next">' + esc(lookAt(c.team)) + '</small>') + '</div>') + '</article>';
  }

  function render() {
    var list = cards(), mine = mySkills().length;
    var html = '<div class="page-head"><div><h1>' + T('Serve') + '</h1><p class="lead">' + T('See where you could help, and offer to join a team') + '</p></div>' +
      (mine ? '<div class="btns"><a class="btn" href="#/me/serve">' + T('Where I serve') + '</a></div>' : '') + '</div>';
    if (!list.length) return html + '<p class="empty">' + T('Nothing to sign up for yet.') + '</p>';
    var seen = {};
    list.forEach(function (c) {
      if (seen[c.team.id]) return; seen[c.team.id] = true;
      var who = leaders(c.team);
      html += '<section class="block serve-team"><h2>' + esc(c.team.name) + '</h2>' + (who ? '<p class="muted serve-leads">' + esc(T('Led by {name}', { name: who })) + '</p>' : '') + TeamsUI.serveLine(c.team) +
        '<div class="serve-grid">' + list.filter(function (x) { return x.team.id === c.team.id; }).map(cardHtml).join('') + '</div></section>';
    });
    return html;
  }

  /** Two questions, both already answered: how often, and which service. */
  function joinDialog(c) {
    var title = c.open ? T('Offer to join') : T('Ask to join');
    var usual = mySkills().map(function (k) { return k.times && k.times.length === 1 ? k.times[0] : ''; }).filter(function (id) { return id && c.slots.some(function (x) { return x.id === id; }); })[0] || '';
    var opt = function (v, label, on) { return '<option value="' + esc(v) + '"' + (on ? ' selected' : '') + '>' + esc(label) + '</option>'; };   // how often
    H.modal(H.dialogHead(title, c.pos.name + ' · ' + c.team.name) + '<div class="dlg-body">' +
      '<label class="field">' + T('How often could you serve?') + '<select id="sv-f" data-plain>' + Serving.FREQUENCIES.map(function (f) { return opt(f[0], T(f[1]), f[0] === Serving.USUAL_FREQ); }).join('') + '</select></label>' +
      (c.slots.length > 1 ? '<div class="field"><span class="fl">' + T('Which services?') + '</span><div class="pchips" id="sv-t" role="group" aria-label="' + esc(T('Which services?')) + '">' +
        c.slots.map(function (x) { var on = !usual || usual === x.id; return '<button type="button" class="pchip' + (on ? ' on' : '') + '" aria-pressed="' + on + '" data-act="serve:svc" data-v="' + esc(x.id) + '">' + esc(Serving.slotLabel(x.id, S.settings())) + '</button>'; }).join('') +
        '</div><small class="hint">' + T('Tap each service you could serve at.') + '</small></div><p id="sv-err" class="note bad" hidden></p>' : '') +
      (c.open ? '' : '<p class="hint">' + esc(askedFirst(c)) + '</p>') + '</div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn primary" data-act="serve:send" data-p="' + esc(c.pos.id) + '">' + title + '</button></div>', title);
  }

  /** The three things to do after joining a team (also sent as the leader's welcome: js/mod-rosters.js). */
  function checklist() { return '<ol class="welcome-list">' + Serving.WELCOME.map(function (x) { return '<li>' + esc(T(x)) + '</li>'; }).join('') + '</ol>'; }
  function welcome(c) {
    var title = T('Welcome to the department');
    H.modal(H.dialogHead(title, c.pos.name + ' · ' + c.team.name) + '<div class="dlg-body">' + checklist() + '</div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Close') + '</button><button class="btn primary" data-act="rosters:addaway">' + T('Add days away') + '</button></div>', title);
  }

  function send(positionId) {
    var c = card(positionId), u = me(); if (!c) return H.closeModal();
    var f = document.getElementById('sv-f').value, box = document.getElementById('sv-t');
    // The services they ticked: every one of the role's services is kept as [] (as skills and offers have always kept it)
    var chosen = box ? [].map.call(box.querySelectorAll('.pchip[aria-pressed="true"]'), function (x) { return x.dataset.v; }) : [];
    if (box && !chosen.length) { var er = document.getElementById('sv-err'); er.textContent = T('Please tick at least one service.'); er.hidden = false; return; }
    var times = Serving.timesFor(chosen, c.slots);
    // One offer per role: an earlier answer is replaced
    myOffers().filter(function (o) { return o.positionId === positionId; }).forEach(function (o) { S.remove('serveOffers', o.id); });
    var role = c.pos.name + ' · ' + c.team.name;
    if (c.open) {
      // Its id is the person and the role: the rules allow only one for each (firestore.rules joinsTeam)
      var k = S.put('skills', { id: u.id + '_' + positionId, personId: u.id, positionId: positionId, frequency: f, times: times }, 'Joined a team: ' + role);
      if (H.isOn('messages')) {
        var m = Msg.rosterNote('joined', (c.team.leaderIds || []).concat(S.rosterTeam()), [k.id, positionId], u, T('Someone has joined your department'), T('{name} has joined {role}.', { name: Msg.nameOf(u), role: role }));
        if (!m.error) S.put('messages', m, 'Told the leaders someone joined their team');
      }
      H.closeModal(); H.render(); welcome(c);
      return;
    }
    S.put('serveOffers', { personId: u.id, positionId: positionId, teamId: c.team.id, kind: 'join', frequency: f, times: times, note: '', status: 'waiting' }, 'Offered to serve: ' + role);
    var who = leaders(c.team);
    H.closeModal(); H.render();
    H.toast(who ? T('Sent to {name}', { name: who }) : T('Sent – the church office will be in touch'));
  }

  H.register({
    id: 'serve', name: 'Serve', desc: 'See where you could help, and offer to join a team', icon: ICON, tint: '#8B3F72', roles: [], perm: 'serve.view',
    show: function () { return H.isOn('rosters'); },
    render: render,
    actions: {
      join: function (el) { var c = card(el.dataset.p); if (c) joinDialog(c); },
      send: function (el) { send(el.dataset.p); },
      svc: function (el) { var on = el.getAttribute('aria-pressed') !== 'true'; el.setAttribute('aria-pressed', on); el.classList.toggle('on', on); var er = document.getElementById('sv-err'); if (er) er.hidden = true; },
      withdraw: function (el) { S.remove('serveOffers', el.dataset.id); H.render(); }
    }
  });
})();
