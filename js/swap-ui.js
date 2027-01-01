/* Church & Trellis – two people swap their dates: the screens (js/swap-ui.js).
 * Swap on a person's own scheduled position, and I can't make it on one they said Yes to (takeBack: every screen that shows that button after a Yes
 * takes it from here), the list of dates, the question before it is sent, the card for the person asked, the request that
 * waits (Take back), what the app took back by itself, and the notes to the church office and the department leaders.
 * Which dates, who may answer and why not are the Store's (docs/architecture/handover/swap-dates-screens-sonnet.md): nothing is worked out here,
 * and no screen ever says who is free or why someone else is not. The answer buttons are the ordinary rosters:takeyes / takeno (js/mod-rosters.js
 * answerSwap hands a swap to the Store). Loaded before js/mod-rosters.js, which takes these actions in.
 */
(function () {
  'use strict';
  var H = Hub, esc = H.esc, S = Store, T = I18n.t, TN = I18n.tn;
  var help = {};   // from js/mod-rosters.js: cant (I can't make it, on that date), open (that date on the roster)

  function svc(id) { return S.get('services', id); }
  function posName(id) { return (S.get('positions', id) || {}).name || ''; }
  /** "Sun 8 Feb 10:00": the year only when it isn't this one. */
  function day(d) { return H.fmt(d, String(d).slice(0, 4) !== H.today().slice(0, 4)); }
  function when(sv) { return sv ? day(sv.date) + ' ' + sv.time : ''; }
  function tint(sv) { return sv ? ' svc-tint" style="' + RosterServices.svcStyle(sv) : ''; }
  function manager() { return H.can('rosters.manage') || H.can('*'); }
  /** The church's clock, as RosterCore.serviceMs reads it (South Africa, +2): "Tue 8 Dec, 14:30". */
  function untilText(ms) { var iso = new Date(ms + 120 * 60000).toISOString(); return day(iso.slice(0, 10)) + ' ' + iso.slice(11, 16); }
  function said(text) { H.render(); H.toast(text); }
  /** A promise of the Store was refused: its own words. view only: the app has said why. */
  function refused(e) { if (!e || e.message !== 'view only') H.toast((e && e.message) || T('That didn’t work – please try again'), true); }

  /* ---------- Swap, beside I can't make it ---------- */
  /** Only where the Store has a date to offer (none: no button, and never why); never on a date that was itself got by a swap. */
  function may(a) { var u = H.user(); return !!a && !!u && a.personId === u.id && !a.swapped && !(S.preview && S.preview()) && S.swapDates(a.id).length > 0; }
  function button(a, cls) { return may(a) ? '<button class="' + cls + ' sw-go" data-act="rosters:swapopen" data-id="' + esc(a.id) + '">' + T('Swap') + '</button>' : ''; }

  /* ---------- I can't make it, after a Yes (step take-back-yes) ---------- */
  /** Does the ordinary window (rosters:reply) fit? Not where it would ask others and the database would refuse the request: it keeps one record for
   *  each place, and a new request may not go over the record by which the place came to this person, nor over one that ended with nobody
   *  (firestore.rules serveSwaps). Then only the leader and the church office are told. And not for whoever rosters the church: for them nobody is ever
   *  asked and the ordinary button has no window, so one tap by mistake would take back their Yes and tell the leader. */
  function ordinary(a) {
    var q = S.get('serveSwaps', a.id), mode = a.teamId ? RosterCore.onDecline(S.get('teams', a.teamId)) : 'leader', own = !!q && q.fromId === a.personId;
    if (!H.isOn('messages')) return true;
    if (manager()) return false;
    if (!q || mode === 'leader') return true;
    if (own && q.mode !== 'next') return q.status === 'asked' || q.status === 'declined';
    return mode === 'next' && (own ? q.status === 'stopped' : q.status === 'taken' && q.toId === a.personId);
  }
  /** The button on a place this person said Yes to, until the service starts; '' on any other. It opens the same window as before answering. */
  function takeBack(a, cls) {
    var u = H.user(), sv = a && svc(a.serviceId);
    if (!u || !sv || a.personId !== u.id || a.status !== 'accepted' || RosterCore.isDraft(a) || RosterCore.isCancelled(sv) || RosterCore.serviceMs(sv) <= Date.now()) return '';
    return '<button class="' + cls + '" data-act="rosters:' + (ordinary(a) ? 'reply' : 'canttell') + '" data-id="' + esc(a.id) + '" data-s="declined">' + T('I can’t make it') + '</button>';
  }
  /** The window where nobody can be asked: who is told, one line for them if they like, and Send (rosters:declinego, which then asks nobody). */
  function plainWindow(a) {
    var tm = a.teamId ? S.get('teams', a.teamId) : null, sv = svc(a.serviceId), title = T('Can’t make it?'), crew = TeamsUI.withTeam(a);
    var lead = ((tm || {}).leaderIds || []).map(function (id) { var p = S.get('people', id); return p ? H.name(p) : ''; }).filter(Boolean).join(', ');
    H.modal(H.dialogHead(title, posName(a.positionId) + ' · ' + when(sv) + ' · ' + sv.name + (crew ? ' · ' + crew : '')) + '<div class="dlg-body"><p>' +
      esc(!tm ? T('Your department leader and the church office will be told, and will find someone.') : lead ? T('Your department leader, {name}, will be told and will find someone.', { name: lead }) : T('The church office will be told and will find someone.')) + '</p>' +
      '<label class="field">' + T('Anything to tell your leader? (only your leader and the church office see it)') + '<input type="text" id="cv-note" maxlength="300"></label></div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn main" data-act="rosters:declinego" data-id="' + esc(a.id) + '">' + T('Send') + '</button></div>', title);
  }

  /* ---------- which date, then one question ---------- */
  function listWindow(turnId) {
    var a = S.get('assignments', turnId), sv = a && svc(a.serviceId); if (!sv) { H.closeModal(); H.render(); return; }
    var list = S.swapDates(turnId), title = T('Which date could you do instead?');
    H.modal(H.dialogHead(title, T('Your date: {date}', { date: posName(a.positionId) + ' · ' + when(sv) })) + '<div class="dlg-body">' +
      (list.length ? '<div class="list sw-list">' + list.map(function (x) {
        var s = svc(x.serviceId);
        return '<button type="button" class="item sw-date' + tint(s) + '" data-act="rosters:swappick" data-id="' + esc(turnId) + '" data-with="' + esc(x.id) + '"><span class="grow"><b>' + esc(when(s)) + '</b><small>' +
          esc((s ? s.name + ' · ' : '') + x.name) + '</small></span><span class="sw-arrow" aria-hidden="true">›</span></button>';
      }).join('') + '</div>' : '<p class="sw-said">' + T('Nobody can swap with you for this date. Tap I can’t make it instead.') + '</p>') + '</div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button>' +
      (list.length ? '' : '<button class="btn main" data-act="rosters:swapcant" data-id="' + esc(turnId) + '">' + T('I can’t make it') + '</button>') + '</div>', title);
  }
  function confirmWindow(turnId, otherId) {
    var a = S.get('assignments', turnId), y = S.swapDates(turnId).filter(function (d) { return d.id === otherId; })[0];
    if (!a || !y) { H.toast(T('That date has just changed. Please choose again.'), true); listWindow(turnId); return; }
    var words = { name: y.name, yours: when(svc(y.serviceId)), mine: when(svc(a.serviceId)) }, title = T('Swap with {name}?', words);
    H.modal(H.dialogHead(title, posName(a.positionId)) + '<div class="dlg-body"><p class="sw-said">' +
      esc(T('{name} will be asked. If {name} says yes, you serve on {yours} and {name} serves on {mine}.', words)) + '</p><p class="sw-said">' +
      esc(T('Then your department leader and the church office are told.')) + '</p></div>' +
      '<div class="dlg-foot"><button class="btn" data-act="rosters:swaplist" data-id="' + esc(turnId) + '">' + T('Back') + '</button>' +
      '<button class="btn main" data-act="rosters:swapask" data-id="' + esc(turnId) + '" data-with="' + esc(otherId) + '">' + esc(T('Ask {name}', words)) + '</button></div>', title);
  }

  /* ---------- the person asked ---------- */
  /** Why they can't take the date: for their own eyes only, never in a message or on anyone else's screen. */
  function why(code, sv) {
    if (code === 'away') return T('You are away that day.');
    if (code === 'break') return T('You are taking a break from this position.');
    if (code === 'service') return T('You don’t serve at the {time} service.', { time: (sv || {}).time || '' });
    if (code === 'serving') return T('You are already serving at that service.');
    if (code === 'day') return T('You are already serving that day.');
    if (code === 'learning') return T('You are still learning this position.');
    if (code === 'position') return T('You no longer serve in this position.');
    if (code === 'no') return T('You said you can’t come to that service.');
    if (code === 'gone') return T('That service is not taking place.');
    return T('You can’t take that date.');
  }
  function closedLine(v) {
    if (v.status === 'taken') return T('Done. You now serve on {date}.', { date: when(svc(v.x.serviceId)) });
    return v.status === 'declined' ? T('You said no thanks.') : T('This request is no longer open.');
  }
  /** The request, on Me and in Messages. Never Yes where their own phone says they can't. */
  function card(turnId) {
    var v = S.swapSee(turnId); if (!v || v.mine) return '';
    var x = svc(v.x.serviceId), y = svc(v.y.serviceId);
    var head = '<span class="grow"><b>' + esc(y ? T('{name} asks to swap: you take {theirs}, {name} takes your {yours}.', { name: v.other, theirs: when(x), yours: when(y) })
      : T('{name} would like to swap dates with you.', { name: v.other })) + '</b><small>' + esc(posName(v.x.positionId) + (x ? ' · ' + x.name : '')) + '</small>' +
      (v.open && v.can ? '<small class="sw-by">' + esc(T('Please answer by {time}.', { time: untilText(v.untilMs) })) + '</small>' : '') +
      (v.open && !v.can ? '<span class="sw-why">' + esc(why(v.why, x)) + '</span>' : '') + '</span>';
    var foot = !v.open ? '<p class="sw-done">' + esc(closedLine(v)) + '</p>' : '<span class="btns sw-answer"><button class="btn small" data-act="rosters:takeno" data-id="' + esc(v.id) + '">' + T('No thanks') + '</button>' +
      (v.can ? '<button class="btn small ok" data-act="rosters:takeyes" data-id="' + esc(v.id) + '">' + T('Yes, swap') + '</button>' : '') + '</span>';
    return '<div class="item swap-card sw-card' + tint(x) + '" data-swap="' + esc(v.id) + '">' + head + foot + '</div>';
  }
  /** Is there a request to me that can still be answered? (Me shows a card for those only.) */
  function askedOpen(turnId) { var v = S.swapSee(turnId); return !!v && !v.mine && v.open; }
  /** Is this person's own request about that date still waiting? */
  function askedWaits(turnId) { var v = S.swapSee(turnId); return !!v && v.mine && v.open; }
  /** What the person reads after Yes, swap. */
  function doneWords(turnId) { var v = S.swapSee(turnId); return v ? T('Done. You now serve on {date}.', { date: when(svc(v.x.serviceId)) }) : T('Thank you!'); }

  /* ---------- the person who asked ---------- */
  /** Their requests that wait, each with Take back. A lapsed or answered one is not here. */
  function waiting() {
    return S.swapsOpen().filter(function (v) { return v.mine; }).map(function (v) {
      var x = svc(v.x.serviceId), y = svc(v.y.serviceId);
      return '<div class="item swap-card sw-card sw-mine' + tint(x) + '" data-swap="' + esc(v.id) + '"><span class="grow"><b>' + esc(T('You asked {name} to swap – waiting for an answer.', { name: v.other })) + '</b><small>' +
        esc(posName(v.x.positionId)) + '</small><small>' + esc(T('Your {yours} for {theirs}', { yours: when(x), theirs: when(y) })) + '</small></span>' +
        '<button class="btn small" data-act="rosters:swapback" data-id="' + esc(v.id) + '">' + T('Take back') + '</button></div>';
    }).join('');
  }
  /** Why the app took a request back by itself, in one sentence. */
  function takenBack(x) {
    var y = svc(x.otherServiceId), w = { name: x.name, date: y ? day(y.date) : '' };
    if (x.why === 'away' && y) return T('Your swap request to {name} was taken back, because you are now away on {date}.', w);
    if ((x.why === 'serving' || x.why === 'day') && y) return T('Your swap request to {name} was taken back, because you are already serving on {date}.', w);
    if (x.why === 'break') return T('Your swap request to {name} was taken back, because you are now taking a break.', w);
    if (x.why === 'service') return T('Your swap request to {name} was taken back, because you don’t serve at that service.', w);
    if (x.why === 'position') return T('Your swap request to {name} was taken back, because you no longer serve in that position.', w);
    if (x.why === 'learning') return T('Your swap request to {name} was taken back, because you are still learning that position.', w);
    if (x.why === 'no') return T('Your swap request to {name} was taken back, because you said you can’t come to that service.', w);
    if (x.why === 'gone') return T('Your swap request to {name} was taken back, because that service is not taking place.', w);
    if (x.why === 'declined') return T('Your swap request to {name} was taken back, because you said you can’t make your own date.', w);
    if (x.why === 'changed') return T('Your swap request to {name} was taken back, because someone else has one of the two dates now.', w);
    return T('Your swap request to {name} was taken back.', w);
  }
  /** Said once: it stays until OK, then the Store forgets it. */
  function lost() {
    var l = S.swapsBack(); if (!l.length) return '';
    return '<div class="note warn sw-lost"><div class="grow">' + l.map(function (x) { return '<p>' + esc(takenBack(x)) + '</p>'; }).join('') + '</div><button class="btn small" data-act="rosters:swapseen">' + T('OK') + '</button></div>';
  }
  /** At the top of Me and of Me → Serving: what was taken back, and what still waits. */
  function top() { var w = waiting(); return lost() + (w ? '<div class="list sw-waiting">' + w + '</div>' : ''); }
  /** The line under a date of theirs that they swapped away. sw: the answered request. */
  function passedLine(sw) { return T('You swapped this date with {name}.', { name: (sw.fromId === (H.user() || {}).id ? sw.toName : sw.fromName) || T('Someone') }); }
  /** A waiting request of theirs goes before "I can't make it" on the same date is sent, so that it is never left standing beside it. */
  function clearFirst(turnId, el, then) {
    if (!askedWaits(turnId) || S.offline()) return then();
    if (el) el.disabled = true;
    S.swapBack(turnId).then(then, then);
  }

  /* ---------- Messages ---------- */
  function para(text) { return '<p class="msg-body">' + esc(text) + '</p>'; }
  function body(m) { return '<p class="msg-body">' + esc(m.body || '') + '</p>'; }
  /** A 'cover' message about a swap, or one whose request is gone. '' for every other (js/mod-messages.js shows it as before). */
  function message(m) {
    var u = H.user(), id = (m.turns || [])[0], sw = id && S.get('serveSwaps', id); if (!u || (m.to || []).indexOf(u.id) < 0 || m.fromId === u.id) return '';
    if (!sw) { var a = S.get('assignments', id); return a && a.personId === m.fromId ? body(m) + para(T('This request is no longer open.')) : ''; }
    if (!sw.swap || m.fromId !== sw.fromId) return '';
    var v = S.swapSee(id); if (!v || v.mine) return '';
    return v.open ? '<div class="list msg-turns">' + card(id) + '</div>' : body(m) + para(closedLine(v));
  }
  /** The other place of a swap that happened: the one that says it was given for turnId. */
  function otherOf(turnId) { return S.find('assignments', function (a) { return a.swapped === turnId; })[0]; }
  /** May this person open that date on a roster: the roster team, or the leader of its department. */
  function mayOpen(a) { return !!a && !!svc(a.serviceId) && (manager() || H.can('rosters.lead', a.teamId || (S.get('positions', a.positionId) || {}).teamId)); }
  function openButton(a) { return mayOpen(a) ? '<button class="btn small" data-act="rosters:swapsee" data-id="' + esc(a.id) + '">' + esc(T('Open {date}', { date: day(svc(a.serviceId).date) })) + '</button>' : ''; }
  /** "… have swapped dates" (to the church office and the department leaders): who may be overcommitted because of it, and the way to each date.
   *  '' for a 'covered' message that is not about a swap. */
  function covered(m) {
    var id = (m.turns || [])[0], sw = id && S.get('serveSwaps', id), x = id && S.get('assignments', id), y = id && (otherOf(id) || (sw && sw.swap && sw.status === 'taken' && S.get('assignments', sw.swap)));
    if (!y) return '';
    var over = S.swapSays(m).map(function (o) { return '<p class="sw-over">⚠ ' + esc(T('{name} may be overcommitted: {why}', { name: o.name, why: o.why })) + '</p>'; }).join('');
    var go = [x, y].filter(mayOpen).sort(function (a, b) { return Serving.byWhen(svc(a.serviceId), svc(b.serviceId)); }).map(openButton).join('');
    return body(m) + over + (go ? '<p class="sw-open">' + go + '</p>' : '');
  }
  /** The asker's own phone: the other person said no (js/notes.js swapNo). No reason: nobody has one. */
  function noNote(m) { return body(m) + '<p class="sw-open"><button class="btn small" data-act="rosters:swapmine" data-id="' + esc(m.aboutId) + '">' + T('See the date') + '</button></p>'; }
  /** The church office's phones only (js/notes.js swapApart): in red, with the way to the roster on that day. */
  function apartNote(m) { var go = openButton(S.get('assignments', m.aboutId)); return '<p class="msg-body sw-red">' + esc(m.body || '') + '</p>' + (go ? '<p class="sw-open">' + go + '</p>' : ''); }

  /* ---------- Home: To do ---------- */
  function todos() {
    var out = [], n = S.swapsOpen().filter(function (v) { return !v.mine; }).length;
    if (n) out.push({ text: TN('{n} person asks to swap dates with you', '{n} people ask to swap dates with you', n), href: H.isOn('me') ? '#/me/serve' : '#/messages' });
    // only the church office's phones ever work this note out
    if (manager() && H.isOn('messages') && S.list('messages').some(function (m) { return m.about === 'swapApart'; })) out.push({ text: T('Please check a swap: two people to keep apart'), href: '#/messages' });
    return out;
  }

  /* ---------- the church's switch (Rosters → Set up) ---------- */
  function switchRow() {
    if (!S.rosterOffice()) return '';
    return '<label class="set-row"><span class="set-l"><b>' + T('People may swap dates between themselves') + '</b><small>' +
      T('Someone can ask another person in the same position to swap dates. It happens when that person says yes, and the department leader and the church office are told.') + '</small></span>' +
      '<span class="set-c sw"><input type="checkbox" role="switch" id="rs-swap" data-act="rosters:swapswitch"' + (S.swapOn() ? ' checked' : '') + ' aria-label="' + esc(T('People may swap dates between themselves')) + '"></span></label>';
  }

  /** To my own date (from the note that the other person can't swap). */
  function showMine(id) {
    var path = H.isOn('me') ? 'me/serve' : 'rosters/mine';
    var find = function () { var el = document.querySelector('#main [data-turn="' + id + '"]'); if (el) el.scrollIntoView({ block: 'center' }); };
    if (location.hash === '#/' + path) return find();
    window.addEventListener('hashchange', function () { setTimeout(find, 30); }, { once: true });
    H.go(path);
  }

  var actions = {
    // First who said no at that service and who served there before: a phone on the roster pages asks for that only now (Store.swapReady)
    swapopen: function (el) {
      var id = el.dataset.id; if (!S.rosterOnPages()) return listWindow(id);
      el.disabled = true;
      if (!S.rosterBackHas() && !S.offline()) H.toast(T('Fetching earlier months …'));
      S.swapReady(id).then(function (ok) { el.disabled = false; if (ok) listWindow(id); else H.toast(S.offline() ? T('This month isn’t on your phone. Connect to the internet and try again.') : T('That didn’t work – please try again'), true); });
    },
    swaplist: function (el) { listWindow(el.dataset.id); },   // Back, from the question
    swappick: function (el) { confirmWindow(el.dataset.id, el.dataset.with); },
    swapask: function (el) {
      var id = el.dataset.id; el.disabled = true;
      S.swapAsk(id, el.dataset.with).then(function (q) { H.closeModal(); said(T('Thanks – we’ve asked {name}', { name: q.toName })); }, function (e) {
        if (e && e.code === 'changed') { H.render(); refused(e); listWindow(id); return; }   // "Please choose again": the list as it is now
        H.closeModal(); H.render(); refused(e);
      });
    },
    canttell: function (el) { var a = S.get('assignments', el.dataset.id); if (a && a.status !== 'declined') plainWindow(a); },
    swapcant: function (el) { H.closeModal(); help.cant(el.dataset.id); },
    swapback: function (el) {
      el.disabled = true;
      S.swapBack(el.dataset.id).then(function () { said(T('Your request was taken back.')); }, function (e) { el.disabled = false; H.render(); refused(e); });
    },
    swapseen: function () { S.swapsBackSeen(); H.render(); },
    swapsee: function (el) { help.open(el.dataset.id); },
    swapmine: function (el) { showMine(el.dataset.id); },
    swapswitch: function (el) {
      Promise.resolve(S.setSwapOn(!!el.checked)).then(function () { said(T('Saved')); }, function (e) { H.render(); refused(e); });
    }
  };

  // The Store takes a request back by itself a moment after something changes: the page is drawn again, so that it says so
  var seen = 0;
  S.onChange(function () {
    var n = S.swapsBack().length, more = n > seen; seen = n;
    if (more) setTimeout(function () {
      var a = document.activeElement;
      if (H.user() && !document.querySelector('#modal .overlay') && !(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) H.render();
    }, 0);
  });

  window.SwapUI = {
    actions: actions, button: button, takeBack: takeBack, ordinary: ordinary, card: card, askedOpen: askedOpen, askedWaits: askedWaits, doneWords: doneWords, top: top, lost: lost, passedLine: passedLine, clearFirst: clearFirst,
    message: message, covered: covered, noNote: noNote, apartNote: apartNote, todos: todos, switchRow: switchRow,
    setHelpers: function (h) { help = h || {}; }
  };
})();
