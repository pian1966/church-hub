/* Church & Trellis – Serve: a card per role, and offering to help (docs/ROSTERING-PLAN.md "Me and Serve").
 * Rules (which cards, open or ask first, the child-protection check) are in js/serving.js; firestore.rules says the same.
 *   open role      → the person goes onto the team at once, the leaders and roster team are told (Messages: joined), and the person
 *                    sees the three things to do next (the first time in a visit; after that a line with Add days away);
 *   anything else  → a request for the team's leader or the church office to answer.
 * Joining is one window with one question at most (which services, js/serve-choice.js); Store.joinServing does the writing.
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
  /** Who looks at a request to join first: the leaders if the phone can name them, otherwise the church office. */
  function lookAt(team) {
    var who = leaders(team);
    return who ? T('{name} or the church office will look at your request.', { name: who }) : T('The church office will look at your request.');
  }

  /** The top of a card, the same for a role I could join and one I'm in: its name, what it is and when it is needed. */
  function cardTop(c) {
    return '<article class="panel serve-card" data-role="' + esc(c.pos.id) + '"><h3>' + esc(c.pos.name) + '</h3>' +
      (c.pos.tooltip ? '<p class="serve-what">' + esc(c.pos.tooltip) + '</p>' : '') +
      '<span class="svc-chips">' + c.slots.map(chip).join('') + '</span>' +
      (c.communion || c.special ? '<p class="serve-line">' + (c.communion ? T('On communion Sundays') : T('At special services')) + '</p>' : '');
  }

  /** A role I'm in: which services and how often, each break with I’m back, and Change – the same actions as on Me → Serving (js/mod-me.js). */
  function mineHtml(c) {
    var how = Serving.choice(c.mine, c.pos, S.settings(), RosterCore.churchDay(Date.now()), function (d) { return H.fmt(d, true); });
    return cardTop(c) +
      '<p class="serve-mine"><span class="tag ok">' + T('You serve here') + '</span>' + (c.asked ? ' <span class="tag warn">' + T('Waiting for an answer') + '</span>' : '') + '</p>' +
      (how.commits.length ? '<p class="serve-line serve-how">' + esc(how.lines.slice(0, how.commits.length).join(' · ')) + '</p>' : '') +
      how.breaks.map(function (b, i) {
        return '<p class="serve-line serve-break"><span>' + esc(how.lines[how.commits.length + i]) + '</span> <button class="btn small" data-act="me:back" data-p="' + esc(c.pos.id) + '" data-s="' + esc(b.slot) + '">' + T('I’m back') + '</button></p>';
      }).join('') +
      (how.served.length ? '' : '<p class="serve-line"><span class="tag grey">' + T('Not at any service at the moment') + '</span></p>') +
      '<div class="serve-foot"><button class="btn small quiet" data-act="me:change" data-p="' + esc(c.pos.id) + '">' + T('Change') + '</button></div></article>';
  }

  function cardHtml(c) {
    if (c.mine) return mineHtml(c);
    var o = c.asked, waiting = o && o.status === 'waiting';
    return cardTop(c) +
      (c.check ? '<p class="serve-line serve-check">' + H.icon(H.ICON.check, 15) + T('Child-protection check first') + '</p>' : '') +
      (c.open && !waiting ? '<p class="serve-line muted">' + T('New to this? You can learn alongside someone.') + '</p>' : '') +
      (c.open && !waiting ? '<p class="serve-line serve-next">' + T('You’ll join straight away.') + '</p>' : '') +
      (waiting ? '<div class="serve-foot"><span class="tag warn">' + T('Waiting for an answer') + '</span><button class="btn small quiet" data-act="serve:withdraw" data-id="' + esc(o.id) + '">' + T('Take back') + '</button></div>'
        : '<div class="serve-foot"><button class="btn soft" data-act="serve:join" data-p="' + esc(c.pos.id) + '">' + (c.open ? T('Join') : T('Ask to join')) + '</button>' +
          (c.open ? '' : '<small class="muted serve-next">' + esc(lookAt(c.team)) + '</small>') + '</div>') + '</article>';
  }

  function render() {
    var list = cards(), mine = mySkills().length;
    var html = '<div class="page-head"><div><h1>' + T('Serve') + '</h1><p class="lead">' + T('See where you could help, and join in') + '</p></div>' +
      (mine ? '<div class="btns"><a class="btn" href="#/me/serve">' + T('How I serve') + '</a></div>' : '') + '</div>';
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

  var joining = null;   // { card, st }: the window that is open
  function joinDialog(c) {
    var title = c.open ? T('Join') : T('Ask to join');
    joining = { card: c, st: ServeChoice.start({ pos: c.pos, folded: true }) };
    H.modal(H.dialogHead(title, c.pos.name + ' · ' + c.team.name) + '<div class="dlg-body sc-win">' +
      '<div id="sv-choice">' + ServeChoice.html(joining.st, 'serve') + '</div>' +
      '<p id="sv-why" class="note warn" role="alert" hidden></p>' +
      '<p id="sv-sum" class="sc-sum" aria-live="polite">' + esc(ServeChoice.summary(joining.st, c.pos.name)) + '</p>' +
      '<p class="sc-next">' + (c.open ? T('You’ll join straight away.') : esc(lookAt(c.team))) + '</p>' +
      '<p id="sv-err" class="note bad" hidden></p></div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn main" data-act="serve:send" data-p="' + esc(c.pos.id) + '">' + title + '</button></div>', title);
    joinState();
  }
  /** Nothing is ticked at the start: the button is off, with the reason, until a service is chosen. */
  function joinState() {
    var why = ServeChoice.problem(joining.st), line = document.getElementById('sv-why'), go = document.querySelector('#modal [data-act="serve:send"]');
    if (line) { line.textContent = why; line.hidden = !why; }
    if (go) go.disabled = !!why || !!joining.sending;
  }

  /** The three things to do after joining a team (also sent as the leader's welcome: js/mod-rosters.js). */
  function checklist() { return '<ol class="welcome-list">' + Serving.WELCOME.map(function (x) { return '<li>' + esc(T(x)) + '</li>'; }).join('') + '</ol>'; }
  function welcome(c) {
    var title = T('Welcome to the department');
    H.modal(H.dialogHead(title, c.pos.name + ' · ' + c.team.name) + '<div class="dlg-body">' + checklist() + '</div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Close') + '</button><button class="btn main" data-act="rosters:addaway">' + T('Add days away') + '</button></div>', title);
  }

  /* The welcome shows for the first join of a visit; after that a line at the foot of the screen with Add days away. */
  var welcomed = '', popTimer = null;
  function popClose() { var x = document.getElementById('sv-pop'); if (x) x.remove(); clearTimeout(popTimer); }
  function pop(c) {
    popClose();
    var x = document.createElement('div'); x.id = 'sv-pop'; x.className = 'serve-pop'; x.setAttribute('role', 'status');
    x.innerHTML = '<span>' + esc(T('You’ve joined {role}.', { role: c.pos.name })) + '</span><button type="button" class="btn small" data-act="rosters:addaway">' + T('Add days away') + '</button>';
    x.addEventListener('click', function (e) { if (e.target.closest('button')) setTimeout(popClose, 0); });   // after the app has had the tap
    document.body.appendChild(x); popTimer = setTimeout(popClose, 9000);
  }
  function problem(words) { var er = document.getElementById('sv-err'); if (er) { er.textContent = words; er.hidden = false; } }

  function send(positionId, button) {
    var j = joining, u = me(); if (!j || j.card.pos.id !== positionId) return H.closeModal();
    var c = j.card, why = ServeChoice.problem(j.st); if (why) return problem(why);
    j.sending = true; if (button) button.disabled = true;
    S.joinServing(positionId, ServeChoice.value(j.st)).then(function (r) {
      joining = null;
      if (r.how === 'saved') {
        if (H.isOn('messages')) {
          var role = c.pos.name + ' · ' + c.team.name;
          var m = Msg.rosterNote('joined', (c.team.leaderIds || []).concat(S.rosterTeam()), [r.record.id, positionId], u, T('Someone has joined your department'), T('{name} has joined {role}.', { name: Msg.nameOf(u), role: role }));
          if (!m.error) S.put('messages', m, 'Told the leaders someone joined their team');
        }
        H.closeModal(); H.render();
        if (welcomed === u.id) pop(c); else { welcomed = u.id; welcome(c); }
        return;
      }
      var who = leaders(c.team);
      H.closeModal(); H.render();
      H.toast(who ? T('Sent to {name}', { name: who }) : T('Sent – the church office will be in touch'));
    }, function (e) {
      j.sending = false; if (button) button.disabled = false;
      if (!e || e.message !== 'view only') problem(T((e && e.message) || 'That didn’t work – please try again'));
    });
  }

  H.register({
    id: 'serve', name: 'Serve', desc: 'See where you could help, and join in', icon: ICON, tint: '#8B3F72', roles: [], perm: 'serve.view',
    show: function () { return H.isOn('rosters'); },
    render: render,
    actions: {
      join: function (el) { var c = card(el.dataset.p); if (c && !c.mine) joinDialog(c); },
      send: function (el) { send(el.dataset.p, el); },
      choose: function (el) {
        var box = document.getElementById('sv-choice'); if (!joining || !box) return;
        ServeChoice.redraw(joining.st, el, box, 'serve');
        joinState();
        document.getElementById('sv-sum').textContent = ServeChoice.summary(joining.st, joining.card.pos.name);
        document.getElementById('sv-err').hidden = true;
      },
      withdraw: function (el) { S.remove('serveOffers', el.dataset.id); H.render(); H.toast(T('Your request is taken back.')); }
    }
  });
})();
