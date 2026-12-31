/*
 * Church & Trellis – Serving today (Rostering step 17): the page #/rosters/today, its card on Home and the link on the Roster tab.
 * What the page holds is js/today.js. Nothing here saves anything: Find someone opens the picker Rosters already has, and Message (step leader-message)
 * sends only through Store.leaderWrite.
 *
 * Who sees what is only ever asked of Hub.can, with permissions that were there before this page:
 *   'rosters.manage' or '*'      the church office, as on the Roster tab (manager() in js/mod-rosters.js): everything, with Call and
 *                               WhatsApp where People would show this person that cellphone number (PeopleParts.mayShare);
 *   'rosters.lead' (a department) anyone else who leads a department: that department with answers, the others as names only, no phone buttons;
 *   'rosters.leaderEdit' (a department, a month): who of those leaders has Find someone (the church office always has it);
 *   'rosters.message' (a department): whoever leads it has Message beside each person there, whoever rosters it.
 * The leader's screen never says how old anybody is, and this phone doesn't know: when the database wants somebody else on the message
 * too, the window says who, before anything is sent.
 * Anyone else has no page, no card and no link. js/mod-rosters.js hands over its module with TodayUI.join.
 */
(function () {
  'use strict';
  var H = Hub, S = Store, R = RosterCore, T = I18n.t, TN = I18n.tn, esc = H.esc;
  var PHONE = 'M5 4h4l2 5-3 2a11 11 0 0 0 5 5l2-3 5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2';
  var CHAT = 'M12 3a9 9 0 0 0-7.8 13.5L3 21l4.6-1.2A9 9 0 1 0 12 3z';
  var rosters = null;   // the Rosters module: its pickers are what Find someone opens

  function manages() { return H.can('rosters.manage') || H.can('*'); }
  function leads() { return S.list('teams').filter(function (t) { return H.can('rosters.lead', t.id); }).map(function (t) { return t.id; }); }
  /** What this person may see here (js/today.js view), or null: no page. */
  function viewer() {
    if (manages()) return { all: true };
    var led = H.can('rosters.lead') ? leads() : [];
    return led.length ? { all: false, led: led } : null;
  }

  function data() {
    var st = S.settings(), svcs = S.list('services');
    return { services: svcs, teams: Serving.orderTeams(S.list('teams')), periods: S.list('rosterPeriods'), assignments: S.list('assignments'),
      positions: S.list('positions').map(function (p) { return Object.assign({}, p, { communion: Serving.isCommunion(p) }); }),
      specialSlots: Serving.specialSlots(st).map(function (x) { return x.id; }),
      noCommunion: svcs.filter(function (s) { return !Serving.hasCommunion(s, st); }).map(function (s) { return s.id; }) };
  }

  /** A department's leader reads the short names on their own list, as on My department; the church office reads People. */
  function nameOf(pid, teamId) {
    var pool = !manages() && H.can('rosters.lead', teamId) && S.get('teamPools', teamId);
    var x = pool && (pool.people || []).filter(function (q) { return q.id === pid; })[0];
    if (x) return x.n;
    var p = S.get('people', pid);
    return (p && H.name(p)) || '';
  }
  var MSG = 'M4 5h16v11H9l-5 4z';
  /** Message: only inside the app, to somebody else than the reader and anyone on their sign-in, and only to someone whose name this phone knows. */
  function writeTo(x, teamId, name) {
    if (!name || !x.aid || !H.can('rosters.message', teamId) || S.myIds().indexOf(x.personId) >= 0) return '';
    return '<button type="button" class="btn small td-msg" data-act="rosters:todaymsg" data-id="' + esc(x.aid) + '" data-t="' + esc(teamId) + '" aria-label="' + esc(T('Message {name}', { name: name })) + '">' + H.icon(MSG, 16) + T('Message') + '</button>';
  }
  /** Call and WhatsApp, with the phone's own apps: only for the church office, only a number this phone already holds, and only where
   *  People would show them that number. Holding it is not enough: a Roster coordinator's phone holds every number. */
  function contact(pid, name) {
    if (!manages() || pid === (H.user() || {}).id) return '';
    var p = S.get('people', pid), number = p && p.mobile ? String(p.mobile).replace(/[^\d+]/g, '') : '';
    if (!number || !(window.PeopleParts && PeopleParts.mayShare(p, 'mobile'))) return '';
    var wa = Library.intl(p.mobile, ((window.Countries && Countries.church(S.settings())) || {}).dial);
    return '<a class="btn small td-call" href="tel:' + esc(number) + '" aria-label="' + esc(T('Call {name}', { name: name })) + '">' + H.icon(PHONE, 16) + T('Call') + '</a>' +
      '<a class="btn small td-wa" href="https://wa.me/' + esc(wa) + '" target="_blank" rel="noopener" aria-label="' + esc(T('Send {name} a WhatsApp', { name: name })) + '">' + H.icon(CHAT, 16) + T('WhatsApp') + '</a>';
  }

  var ANSWER = {
    yes: function () { return '<span class="tag ok">' + T('Yes') + '</span>'; },
    no: function () { return '<span class="tag warn">' + T('Said no') + '</span>'; },
    waiting: function () { return '<span class="tag grey">' + T('Not answered') + '</span>'; },
    untold: function () { return '<span class="tag grey">' + T('Not told yet') + '</span>'; }
  };
  function row(cls, who, btns) { return '<div class="td-row' + cls + '"><span class="td-who">' + who + '</span>' + (btns ? '<span class="td-btns">' + btns + '</span>' : '') + '</div>'; }
  function personRow(x, teamId, amber) {
    var known = nameOf(x.personId, teamId), name = known || T('Someone');
    return { name: name, who: '<b>' + esc(name) + '</b>' + (x.learning ? ' <span class="small muted">' + esc(T('learning')) + '</span>' : '') + (x.answer ? ' ' + ANSWER[x.answer]() : ''), btns: contact(x.personId, name) + writeTo(x, teamId, known), cls: amber ? ' td-gap' : '' };
  }
  function positionHtml(p, dept, svc) {
    var ym = R.monthOf(svc.date), fill = dept.answers && (manages() || H.can('rosters.leaderEdit', dept.id, ym));
    var rows = p.people.map(function (x) { var r = personRow(x, dept.id, false); return row(r.cls, r.who, r.btns); });
    (p.open || []).forEach(function (o) {
      var r = o.declined ? personRow(o.declined, dept.id, true) : { who: '<b>' + esc(T('Needs someone')) + '</b>', btns: '' };
      var find = fill ? '<button type="button" class="btn small td-find" data-act="rosters:todayfind" data-s="' + esc(svc.id) + '" data-p="' + esc(p.id) + '" data-t="' + esc(dept.id) + '" aria-label="' +
        esc(T('Find someone for {position}', { position: p.name })) + '">' + T('Find someone') + '</button>' : '';
      rows.push(row(' td-gap', r.who, r.btns + find));
    });
    return '<div class="td-pos" data-p="' + esc(p.id) + '"><h4>' + esc(p.name) + '</h4>' + (rows.join('') || '<p class="muted small">–</p>') + '</div>';
  }
  function serviceHtml(entry) {
    var s = entry.service, th = Serving.themeOfService(s, S.settings());
    var body = entry.state === 'draft' ? '<p class="hint">' + T('The roster for this service hasn’t been published yet.') + '</p>'
      : entry.state === 'none' ? '<p class="hint">' + T('Nobody is on the roster for this service yet.') + '</p>'
      : entry.departments.map(function (d) {
        return '<div class="td-dept' + (d.answers ? '' : ' names') + '" data-t="' + esc(d.id) + '"><h3>' + esc(d.name) + '</h3>' + d.positions.map(function (p) { return positionHtml(p, d, s); }).join('') + '</div>';
      }).join('') || '<p class="hint">' + T('Nobody is on the roster for this service yet.') + '</p>';
    return '<section class="panel td-svc" data-s="' + esc(s.id) + '" style="--svc-ink:' + th.ink + ';--svc-line:' + th.line + ';--svc-soft:' + th.soft + '"><h2 class="team-h"><span class="grow">' + esc(s.time) + '</span><small class="muted">' +
      esc(s.name + (s.venue && String(s.name).indexOf(s.venue) < 0 ? ' · ' + s.venue : '')) + '</small></h2>' + body + '</section>';
  }

  /** Someone this device added to a published month and hasn't told yet: the way to Send updates, which is on the roster itself. */
  function untoldNote(res) {
    var waiting = {}; (S.rosterLate ? S.rosterLate() : []).forEach(function (q) { waiting[q.id] = true; });
    var mine = res.untold.filter(function (x) { return waiting[x.aid]; });
    if (!mine.length) return '';
    var to = manages() ? '#/rosters' : '#/rosters/team/' + encodeURIComponent(mine[0].teamId);
    return '<div class="note warn td-untold"><p>' + T('Someone you added hasn’t been told yet. Open the roster and use Send updates.') + '</p><a class="btn small" href="' + to + '">' + T('Open the roster') + '</a></div>';
  }
  function page() {
    var v = viewer(), today = H.today(), res = Today.page(data(), today, v);
    var back = '<a href="#/rosters">‹ ' + T('Roster') + '</a>';
    var html = '<div class="page-head"><div><h1>' + T('Serving today') + '</h1><p class="lead">' + esc(H.fmt(today, true)) + ' · ' +
      (v.all ? T('Who is on, who said no and what is empty.') : T('Your department with its answers; other departments as names only.')) + '</p></div></div><p class="td-back">' + back + '</p>';
    if (!res.services.length) return html + '<p class="empty">' + T('There’s no service today.') + '</p>';
    if (!S.rosterHere()) return html + '<p class="hint">' + T('Loading…') + '</p>';
    // A leader who may not change today's roster is told why there is no button
    var locked = !v.all && res.services.some(function (e) { return e.departments.some(function (d) { return d.answers && d.need && !H.can('rosters.leaderEdit', d.id, R.monthOf(e.service.date)); }); });
    return html + untoldNote(res) + (locked ? '<p class="hint td-locked">' + T('This month’s roster is already out. Ask the church office if something needs to change.') + '</p>' : '') +
      res.services.map(serviceHtml).join('');
  }

  /* ---------- the card on Home, on a day with a published roster; Hide for today is kept on this device ---------- */
  function key() { return 'servingTodayHidden:' + (H.user() || {}).id; }
  function card() {
    try {
      var today = H.today(), v = viewer();
      if (!v || S.pref(key()) === today || !S.list('services').some(function (x) { return x.date === today; })) return '';   // most days: nothing to work out
      if (!S.rosterHere()) return '';   // the roster is still coming: no card rather than a wrong number
      var res = Today.page(data(), H.today(), v);
      if (!res.services.some(function (e) { return e.state === 'on'; })) return '';
      var line = res.need ? TN('Serving today: {n} place needs someone', 'Serving today: {n} places need someone', res.need)
        : res.mine ? T('Serving today: every place is filled') : T('Serving today: see who is serving');
      return '<section class="panel td-card' + (res.need ? ' need' : '') + '" id="td-card"><a class="td-go" href="#/rosters/today"><b>' + esc(line) + '</b><span aria-hidden="true">›</span></a>' +
        '<button type="button" class="link td-hide" data-act="rosters:todayhide">' + T('Hide for today') + '</button></section>';
    } catch (e) { console.error('serving today', e); return ''; }
  }

  /** The way in from the roster: under the tabs (the office), or under the title and the way back (My department, Service dates). */
  function link(v) {
    if (['', 'team', 'dates'].indexOf(v) < 0 || !viewer()) return;
    var main = document.querySelector('main'); if (!main || main.querySelector('.td-link')) return;
    var back = main.querySelector('.page-head + p > a[href="#/me/serve"]');   // a leader's page: under the way back, not above it
    var at = main.querySelector('nav.seg') || (back && back.parentNode) || main.querySelector('.page-head'); if (at) at.insertAdjacentHTML('afterend', '<p class="td-link"><a href="#/rosters/today">' + esc(T('Serving today')) + ' ›</a></p>');
  }

  /** Find someone: the office's picker for that place, or a department leader's own, exactly as from the roster. */
  function find(el) {
    var d = el.dataset, sv = S.get('services', d.s);
    if (!sv || !rosters) return;
    if (manages()) rosters.actions.assign({ dataset: { s: d.s, p: d.p } });
    else if (H.can('rosters.leaderEdit', d.t, R.monthOf(sv.date))) {
      rosters.actions.lteam({ dataset: { id: d.t } });   // which of their departments the picker is for
      rosters.actions.lassign({ dataset: { s: d.s, p: d.p } });
    }
  }

  /* ---------- a leader's message: one box; who else gets it is said before anything is sent ---------- */
  function write(el) {
    var t = S.get('assignments', el.dataset.id), name = t && nameOf(t.personId, el.dataset.t); if (!name) return;
    H.modal(H.dialogHead(T('Message {name}', { name: esc(name) }), T('{name} reads it in Messages, inside the app.', { name: esc(name) })) +
      '<div class="dlg-body"><label class="field req">' + T('Your message') + '<textarea id="td-words" rows="5" maxlength="' + Msg.MAX_BODY + '"></textarea></label>' +
      '<div id="td-say" role="status" aria-live="polite"></div></div>' +
      '<div class="dlg-foot"><button type="button" class="btn" data-act="hub:close">' + T('Cancel') + '</button><button type="button" class="btn primary" id="td-send" data-act="rosters:todaysend" data-id="' + esc(t.id) + '" data-name="' + esc(name) + '">' +
      H.icon(MSG, 16) + '<span>' + T('Send') + '</span></button></div>', T('Message {name}', { name: name }));
    var box = document.getElementById('td-words'); if (box) box.focus();
  }
  var SAID = {
    empty: function () { return T('Write the message first.'); },
    long: function () { return T('The message is too long – please shorten it.'); },
    offline: function () { return T('You’re offline, so nothing was sent. Keep this window open and send it once you’re back online.'); },
    failed: function () { return T('This message could not be sent. Please try again.'); },
    nobody: function () { return T('This message can’t be sent from here yet. The church office first has to choose who else receives messages like this one (Settings → Access and roles → Designated jobs). Please ask the church office.'); }
  };
  function send(el) {
    var box = document.getElementById('td-words'), say = document.getElementById('td-say'); if (!box || !say || el.disabled) return;
    var copied = el.dataset.copied === '1';
    el.disabled = true;
    S.leaderWrite({ turnId: el.dataset.id, name: el.dataset.name }, box.value, copied).then(function (res) {
      var open = document.getElementById('td-send') === el;   // the window may have been closed meanwhile
      if (res.state === 'sent') { if (open) H.closeModal(); H.toast(T('Message sent')); return; }
      if (!open) { if (res.state !== 'share' && res.state !== 'view') H.toast((SAID[res.state] || refused)(), true); return; }
      el.disabled = false;
      if (res.state === 'view') return;   // said already
      if (res.state === 'share') {
        var c = res.copy, who = Msg.copyWho(c.extra, c.n, T) + (c.names.length ? ' (' + c.names.join(', ') + ')' : '');
        say.innerHTML = '<p class="note warn td-share">' + esc(T('This message also goes to {who}.', { who: who })) + ' <span class="muted">' + T('Nothing has been sent yet.') + '</span></p>';
        el.dataset.copied = '1'; el.querySelector('span').textContent = c.n > 1 ? T('Send to all of them') : T('Send to both');
        el.focus(); return;
      }
      say.innerHTML = '<p class="note bad">' + esc((SAID[res.state] || refused)()) + '</p>';
    });
  }
  function refused() { return T('This message could not be sent. Please ask the church office.'); }

  function hide() { S.pref(key(), H.today()); H.render(); H.toast(T('Hidden until tomorrow.')); }

  /** Rosters hands over its module: the page, the link and the card are added to what it already does. */
  function join(mod) {
    rosters = mod;
    var render = mod.render, after = mod.after, homeCard = mod.homeCard;
    mod.render = function (p) { return p[0] === 'today' && viewer() ? page() : render.call(this, p); };   // anyone else gets what they had before
    mod.after = function (p) { if (after) after.call(this, p); link(p[0] || ''); };
    mod.homeOrder = 10;   // serving today, and asking for days away: right after To do
    mod.homeCard = function (u) { return card() + ((homeCard && homeCard.call(this, u)) || ''); };
    mod.actions.todayfind = find;
    mod.actions.todayhide = hide;
    mod.actions.todaymsg = write;
    mod.actions.todaysend = send;
  }

  window.TodayUI = { join: join };
})();
