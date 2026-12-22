/* Church & Trellis – Me: a person's own details, days away and where they'd like to serve.
 * The members' part of the Android app (and of the website on a phone). It reuses the People and Rosters dialogs
 * (edit my details, consent, add away dates, accept a turn), so those rules stay in one place.
 *
 * Answering a turn is the top of Me: one card, Yes / I can't make it (and Yes to all for a month). Finding somewhere new to
 * help is the Serve page (js/mod-serve.js).
 * Serving less, a break or stopping is saved at once; serving more is an offer (collection serveOffers), as is joining where someone looks first.
 * The roster coordinator (or the team's leader) answers under Rosters: Yes changes the team; "Not now" sends a short reply back.
 *   { personId, positionId, kind: join|change|stop, frequency, note, status: waiting|declined, reply }
 */
(function () {
  'use strict';
  var H = Hub, esc = H.esc, S = Store, T = I18n.t, TN = I18n.tn;
  var PURPOSES = ['Church records', 'Email', 'SMS', 'Church directory', 'Care group', 'Photos'];
  var APK = 'https://github.com/pian1966/church-hub/releases/download/android/ChurchHub.apk';   // built by .github/workflows/build-android.yml

  function me() { return H.user(); }
  function pos(id) { return S.get('positions', id); }
  function team(id) { return S.get('teams', id); }
  function posName(id) { var p = pos(id); return p ? p.name + ' · ' + ((team(p.teamId) || {}).name || '') : T('A role that has been removed'); }
  function freqText(f) { return T(Serving.freqShort(f)); }
  function myOffers() { var u = me(); return u ? S.find('serveOffers', function (o) { return o.personId === u.id && o.kind !== 'team'; }) : []; }   // a request to join a team has its own card (js/teams-ui.js)
  function mySkills() { var u = me(); return S.find('skills', function (k) { return k.personId === u.id && pos(k.positionId); }); }
  function service(id) { return S.get('services', id); }
  function upcomingTurns() {
    var u = me(), t = H.today();
    return S.find('assignments', function (a) { var s = service(a.serviceId); return a.personId === u.id && s && s.date >= t && !RosterCore.isDraft(a); })
      .sort(function (a, b) { return Serving.byWhen(service(a.serviceId), service(b.serviceId)); });
  }
  function myAway() {
    var u = me(), t = H.today(), all = window.RosterHelpers ? RosterHelpers.awayList() : [];
    return all.filter(function (a) { return a.personId === u.id && a.to >= t; }).sort(function (a, b) { return a.from < b.from ? -1 : 1; });
  }
  /** "Away: holiday" → the word Away in the chosen language; what people typed stays as typed. */
  function reasonText(r) { var m = /^(Away|On leave)(.*)$/.exec(r || ''); return m ? (m[1] === 'Away' ? T('Away') : T('On leave')) + m[2] : r; }
  function dates(a) { return H.fmt(a.from, a.to === a.from) + (a.to !== a.from ? ' – ' + H.fmt(a.to, true) : ''); }

  function tabs(active) {
    var t = [['', T('My details')], ['consent', T('Consent')], ['away', T('Days away')], ['serve', T('Serving')], ['themes', T('Appearance')]];
    return '<nav class="seg me-tabs" aria-label="' + T('Me') + '">' + t.map(function (x) {
      var on = x[0] === active;
      return '<a href="#/me' + (x[0] ? '/' + x[0] : '') + '" class="' + (on ? 'on' : '') + '"' + (on ? ' aria-current="page"' : '') + '>' + esc(x[1]) + '</a>';
    }).join('') + '</nav>';
  }
  function head(title, lead, btns, active) {
    return '<div class="page-head me-head"><div><h1>' + esc(title) + '</h1><p class="lead">' + lead + '</p></div>' + (btns ? '<div class="btns">' + btns + '</div>' : '') + '</div>' + tabs(active);
  }

  /* ---------- my details ---------- */
  function renderDetails() {
    var u = me(), p = S.get('people', u.id) || u, child = p.familyRole === 'child';
    var none = function (unknown) { return '<span class="muted">' + (unknown ? T('Not known') : '—') + '</span>'; };
    // The same chips staff see on their profile: Church Partner, staff, their care group(s) – not where the record came from
    var chips = (window.PeopleParts ? PeopleParts.catTags(p) : '') +
      (mySkills().length ? '<a class="tag ok vol-chip" href="#/me/serve">' + T('Volunteer') + '</a>' : '') +
      (window.LibraryUI ? LibraryUI.chip() + LibraryUI.roleChip() : '');
    var html = '<div class="me-who">' + H.avatar(p, 56) + '<div><h1>' + esc(H.name(p)) + '</h1>' + (chips ? '<div class="row me-chips">' + chips + '</div>' : '') +
      '<p class="lead">' + T('Keep your details up to date, so the church can reach you.') + '</p></div></div>' + tabs('') +
      (window.CelebrateUI ? CelebrateUI.card(p) : '');
    var top = (window.LifeUI ? LifeUI.answers() : '') + (H.isOn('rosters') ? serveTop() + soon() : ''), answering = H.isOn('rosters') && pending().length;   // an answer to asking to join a Midweek Group comes first
    html += top + '<div class="grid2">';
    // Contact details: the person can change these themselves (security rules allow name, email and mobile)
    html += '<section class="panel"><h2>' + T('Contact details') + '</h2><dl class="kv">' +
      '<dt>' + T('First name') + '</dt><dd>' + esc(p.firstName) + '</dd><dt>' + T('Last name') + '</dt><dd>' + esc(p.lastName) + '</dd>' +
      '<dt>' + T('Known as') + '</dt><dd>' + (p.preferredName ? esc(p.preferredName) : none()) + '</dd>' +
      (!child ? '<dt>' + T('Email') + '</dt><dd>' + (p.email ? esc(p.email) : none(p.emailUnknown)) + '</dd>' +
        '<dt>' + T('Mobile') + '</dt><dd>' + (p.mobile ? esc(p.mobile) : none(p.mobileUnknown)) + '</dd>' : '') +
      '</dl><div class="btns" style="margin-top:12px"><button class="btn' + (answering ? '' : ' primary') + '" data-act="people:edit" data-id="' + esc(p.id) + '">' + T('Change my details') + '</button></div>' +
      (Store.isLive() ? '<p class="hint">' + T('You sign in with your email address, so if you change it, sign in with the new one next time.') + '</p>' : '') + '</section>';
    // Kept by the church office: shown so people can check them, changed by the office
    var office = '';
    if (p.birthDate) office += '<dt>' + T('Birthday') + '</dt><dd>' + esc(H.fmt(p.birthDate, true)) + '</dd>';
    else if (p.birthDay) office += '<dt>' + T('Birthday') + '</dt><dd>' + esc(+p.birthDay.slice(3) + ' ' + H.mon()[+p.birthDay.slice(0, 2) - 1]) + '</dd>';
    if (!child) office += '<dt>' + T('Marital status') + '</dt><dd>' + (p.maritalStatus ? esc(T(p.maritalStatus)) : '<span class="muted">' + T('Not recorded') + '</span>') + '</dd>';
    var wed = !child && window.PeopleParts ? PeopleParts.keyDate(p, PeopleParts.WEDDING) : '';
    if (wed) office += '<dt>' + T('Wedding anniversary') + '</dt><dd>' + esc(H.fmt(wed, true)) + '</dd>';
    var fam = p.familyId ? S.get('families', p.familyId) : null;
    if (fam) office += '<dt>' + T('Household') + '</dt><dd>' + esc(H.familyName(fam)) + '</dd>';
    office += '<dt>' + T('App access') + '</dt><dd>' + esc(H.personRole(p)) + '</dd>';
    html += '<section class="panel"><h2>' + T('Kept by the church office') + '</h2>' + (office ? '<dl class="kv">' + office + '</dl>' : '') +
      '<p class="hint">' + T(child ? 'Something wrong or missing here? Please tell the church office and they will change it.' : 'Something wrong or missing, such as your marriage or children? Ask to change it, and the church office will check it.') + '</p>' +
      (window.PeopleParts ? PeopleParts.changesMePanel() : '') + '</section>';
    html += window.PeopleParts && PeopleParts.applyMePanel ? PeopleParts.applyMePanel() : '';   // apply to become a Church Partner
    if (window.LeaveUI && !H.attendee()) html += LeaveUI.meCard();   // staff: what they have left this leave year
    if (window.BoardUI) html += BoardUI.card();   // the latest 3 notices on the Community board (js/mod-board.js)
    if (window.VisitsUI) html += VisitsUI.mePanel();   // "Someone is unwell" (Pastoral care, when it is switched on)
    html += H.bioCard();   // Keep it private on this phone: the fingerprint and face lock (js/biolock.js; nothing at all where the device can't do it)
    // Signing out and the language are in the menu (left on a computer, ☰ on a phone); here only notes about this device
    var device = (I18n.isDraft() ? '<p class="hint">' + T('This language was translated by computer and is still being checked. If something reads oddly, please tell the church office.') + '</p>' : '') +
      (window.ChurchHubApp ? '<p class="hint">' + T('Church & Trellis app, version {v}', { v: esc(appVersion()) }) + '</p>' :
        /Android/i.test(navigator.userAgent) ? '<p class="hint"><a href="' + APK + '" target="_blank" rel="noopener">' + T('Get the Church & Trellis app for Android') + '</a></p>' : '');
    if (device) html += '<section class="panel"><h2>' + T('This phone or computer') + '</h2>' + device + '</section>';
    html += '</div>';
    // My details come first; the groups come last, under their own headings, so nothing floats off to the side
    var care = window.CareUI ? CareUI.mePanel() : '';   // their care group, if they are in one
    if (care) html += '<div class="grid2 me-groups" style="margin-top:16px">' + care + '</div>';
    return html + (window.LifeUI ? LifeUI.mePanel() : '');   // their life groups (Bible studies, midweek groups)
  }
  /* ---------- consent (its own tab, so it's easy to find) ---------- */
  function renderConsent() {
    var u = me(), p = S.get('people', u.id) || u, child = p.familyRole === 'child', PP = window.PeopleParts;
    var cf = window.PeopleHelpers ? PeopleHelpers.consentFor : function () { return null; };
    var html = head(T('Consent'), esc(T('What you have agreed to, as {law} requires.', { law: PrivacyLaw.forChurch(S.settings()).short })),
      '<button class="btn primary" data-act="people:consent" data-id="' + esc(p.id) + '">' + T('Change my choices') + '</button>' +
      H.menu(T('More'), ['<button class="btn" data-act="hub:notice">' + T('Privacy notice') + '</button>']), 'consent');
    var purposes = child ? ['Church records', 'Photos', 'Children’s medical notes'] : PURPOSES;
    html += '<div class="list">' + purposes.map(function (pur) {
      var c = cf(p.id, pur), no = c && !c.given;
      return '<div class="item"><span class="grow"><b>' + esc(T(PP ? PP.purposeName(pur) : pur)) + '</b> ' + (PP ? PP.purposeTip(pur) : '') +
        (no && PP ? '<small class="muted">' + esc(PP.purposeWithout(pur)) + '</small>' : '') + '</span>' +
        (c ? (c.given ? '<span class="tag ok">' + T('Yes') + '</span>' : '<span class="tag grey">' + T('No') + '</span>') : '<span class="tag grey">' + T('Not asked yet') + '</span>') + '</div>';
    }).join('') + '</div><p class="hint" style="margin-top:12px">' + T('If you untick something, Church & Trellis tells you what it means before anything is saved.') + '</p>';
    return html;
  }
  function appVersion() { try { return window.ChurchHubApp.version(); } catch (e) { return ''; } }

  /* ---------- days away ---------- */
  function renderAway() {
    var u = me(), list = myAway();
    var clashes = upcomingTurns().filter(function (a) {
      var d = service(a.serviceId).date;
      return a.status !== 'declined' && !RosterCore.isCancelled(service(a.serviceId)) && list.some(function (w) { return w.from <= d && w.to >= d; });
    });
    var html = head(T('Days away'), T('Days you can’t serve. You won’t be put on the roster on them.'),
      '<button class="btn primary" data-act="rosters:addaway">' + H.icon(H.ICON.plus, 18) + T('Add days away') + '</button>', 'away');
    if (clashes.length) html += '<div class="note warn"><b>' + TN('You’re on the roster on {n} day you’re away', 'You’re on the roster on {n} days you’re away', clashes.length) + '</b><div class="list" style="margin-top:8px">' + clashes.map(function (a) {
      var s = service(a.serviceId);
      return '<div class="item"><span class="grow"><b>' + esc(posName(a.positionId)) + '</b><small>' + esc(H.fmt(s.date, true) + ', ' + s.time) + '</small></span><button class="btn small" data-act="rosters:reply" data-id="' + esc(a.id) + '" data-s="declined">' + T('I can’t make it') + '</button></div>';
    }).join('') + '</div></div>';
    html += list.length ? '<div class="list">' + list.map(function (a) {
      return '<div class="item"><span class="me-cal" aria-hidden="true"><b>' + LeaveCore.parse(a.from).getDate() + '</b>' + esc(H.mon()[LeaveCore.parse(a.from).getMonth()]) + '</span>' +
        '<span class="grow"><b>' + esc(dates(a)) + '</b><small>' + esc(reasonText(a.reason)) + '</small></span>' +
        (a.kind === 'leave' ? '<span class="tag" style="--c:#E8590C">' + T('From Leave') + '</span>' :
          '<button class="icon-btn ghost" data-act="rosters:delaway" data-id="' + esc(a.id) + '" aria-label="' + T('Remove away dates') + ': ' + esc(dates(a)) + '">' + H.icon(H.ICON.trash, 18) + '</button>') + '</div>';
    }).join('') + '</div>' : '<p class="empty">' + T('No days away coming up. Going on holiday? Add the dates here so you’re not put on the roster.') + '</p>';
    if (u.staff && !H.attendee()) html += '<p class="hint" style="margin-top:12px">' + T('Approved leave is added here automatically.') + ' <a href="#/leave">' + T('Leave') + '</a></p>';
    return html;
  }

  /* ---------- serving: answering turns (the top of Me and of Me → Serving) ----------
   * One card for the next turn waiting for an answer, requests to take someone's place, the answer to an offer, and
   * "Are you away?". Volunteers never see drafts (upcomingTurns leaves them out). */
  function chip(x) { return '<span class="svc-chip" style="' + RosterServices.themeStyle(Serving.themeOf(x)) + '">' + esc(Serving.slotLabel(x.id, S.settings())) + '</span>'; }
  function slotOfTurn(s) { var id = Serving.slotOf(s); return Serving.savedSlots(S.settings()).filter(function (x) { return x.id === id; })[0] || { id: id, label: s.time || id, time: s.time }; }
  /** Requests to take someone else's place that are for me. */
  function asksMe() {
    var RH = window.RosterHelpers, td = H.today();
    return S.find('serveSwaps', function (x) { var sv = service(x.serviceId); return RH && RH.swapFor(x) && (x.status === 'asked' || x.status === 'taken') && sv && sv.date >= td; })
      .sort(function (a, b) { return Serving.byWhen(service(a.serviceId), service(b.serviceId)); });
  }
  /** My turns still waiting for an answer, soonest first. */
  function pending() {
    var swaps = asksMe().map(function (x) { return x.id; });
    return upcomingTurns().filter(function (a) { return a.status === 'pending' && !RosterCore.isCancelled(service(a.serviceId)) && swaps.indexOf(a.id) < 0; });
  }
  /** The turns the card answers: the first one waiting, and the others in the same month. */
  function cardTurns() {
    var list = pending(); if (!list.length) return [];
    var ym = RosterCore.monthOf(service(list[0].serviceId).date);
    return list.filter(function (a) { return RosterCore.monthOf(service(a.serviceId).date) === ym; });
  }
  /** A trainee's turn says who they are learning with (from the turns I may see, else the service's crew). */
  function learnLine(a) {
    if (!a.trainee) return '';
    var crew = S.get('crews', a.serviceId) || {}, list = crew.list || [];
    var others = S.find('assignments', function (x) { return x.serviceId === a.serviceId && !RosterCore.isDraft(x); })
      .concat(list.map(function (x) { return { personId: x.id, positionId: x.p, trainee: !!x.t, status: 'accepted' }; }));
    var id = Serving.learningWith(a, others), p = id && S.get('people', id), c = list.filter(function (x) { return x.id === id; })[0];
    var name = p ? H.name(p) : c ? c.n : '';
    return '<small class="learning">' + esc(name ? T('You’re learning with {name}.', { name: name }) : T('You’re learning this role.')) + '</small>';
  }
  function turnWhen(a) { var s = service(a.serviceId); return H.fmt(s.date, true) + ', ' + s.time + ' · ' + s.name; }
  function answerBtn(a, to, cls, label) { return '<button class="' + cls + '" data-act="rosters:reply" data-id="' + esc(a.id) + '" data-s="' + to + '">' + label + '</button>'; }
  function answerCard() {
    var list = cardTurns(); if (!list.length) return '';
    var a = list[0], s = service(a.serviceId), p = pos(a.positionId), tm = p && team(p.teamId), month = H.mon()[LeaveCore.parse(s.date).getMonth()];
    return '<section class="panel answer-card svc-tint" style="' + RosterServices.svcStyle(s) + '"><h2>' + T('Can you serve?') + '</h2>' +
      '<p class="answer-what"><b>' + esc(p ? p.name : T('A role that has been removed')) + '</b>' + (tm ? ' <span class="muted">' + esc(tm.name) + '</span>' : '') + TeamsUI.withLine(a) + '<br>' + esc(turnWhen(a)) + '</p>' + learnLine(a) +
      '<div class="btns answer-btns">' + answerBtn(a, 'accepted', 'btn primary', T('Yes')) + answerBtn(a, 'declined', 'btn', T('I can’t make it')) + '</div>' + (window.RosterHelpers ? RosterHelpers.crewCard(a) : '') +
      (list.length > 1 ? '<div class="answer-more"><p class="muted">' + T('Also waiting in {month}', { month: esc(month) }) + '</p>' + list.slice(1).map(function (b) {
        return '<div class="answer-row"><span><b>' + esc((pos(b.positionId) || {}).name || '') + '</b> <small>' + esc(turnWhen(b)) + '</small>' + learnLine(b) + '</span>' + answerBtn(b, 'declined', 'link', T('I can’t make it')) + '</div>';
      }).join('') + '<button class="btn" data-act="me:yesall">' + esc(T('Yes to all in {month}', { month: month })) + '</button><p class="hint">' + esc(T('Answers your requests in {month} only.', { month: month })) + '</p></div>' : '') + '</section>';
  }
  /** One calm note when an offer was answered "Not now", with what they wrote. */
  function declinedCard() {
    var list = myOffers().filter(function (o) { return o.status === 'declined'; }); if (!list.length) return '';
    var o = list[0];
    return '<div class="note info offer-answer"><b>' + esc(T('Not now: {role}', { role: posName(o.positionId) })) + '</b>' +
      (o.reply ? '<p>' + esc(T('Reply: “{text}”', { text: o.reply })) + '</p>' : '<p>' + T('Thank you for offering. There isn’t a place there just now.') + '</p>') +
      '<span class="btns"><button class="btn small" data-act="me:withdraw" data-id="' + esc(o.id) + '">' + T('OK') + '</button>' +
      (list.length > 1 ? ' <span class="muted small">' + esc(TN('and {n} more', 'and {n} more', list.length - 1)) + '</span>' : '') + '</span></div>';
  }
  function serveTop() {
    var RH = window.RosterHelpers, swaps = asksMe();
    return answerCard() + (swaps.length && RH ? '<div class="list" style="margin-bottom:14px">' + swaps.map(RH.swapCard).join('') + '</div>' : '') +
      declinedCard() + (RH ? RH.myAsks().slice(0, 1).map(RH.askCard).join('') : '');
  }
  /** Under Coming up on Me: all of my serving, days away, and somewhere new to help – each one tap away. */
  function soonLinks() {
    var mine = mySkills().length || upcomingTurns().length;
    return '<p class="soon-all">' + (mine ? '<a href="#/me/serve">' + T('All my serving') + '</a><button class="link" data-act="rosters:addaway">' + T('Add days away') + '</button>' : '') +
      (H.can('serve.view') ? '<a href="#/serve">' + T('See where you could help') + '</a>' : '') + '</p>';
  }
  /** On Me: the next few turns that aren't in the card, and the way to the rest. */
  function soon() {
    var inCard = cardTurns().concat(asksMe()).map(function (a) { return a.id; });
    var list = upcomingTurns().filter(function (a) { return a.status !== 'declined' && inCard.indexOf(a.id) < 0; });
    if (!list.length) return soonLinks();
    return '<section class="block soon"><h2>' + T('Coming up') + '</h2><div class="list">' + list.slice(0, 3).map(function (a) {
      var s = service(a.serviceId), d = LeaveCore.parse(s.date);
      return '<div class="item svc-tint turn" style="' + RosterServices.svcStyle(s) + '"><span class="me-cal" aria-hidden="true"><b>' + d.getDate() + '</b>' + esc(H.mon()[d.getMonth()]) + '</span>' +
        '<span class="grow"><b>' + esc((pos(a.positionId) || {}).name || T('A role that has been removed')) + '</b><small>' + esc(turnWhen(a)) + '</small>' + TeamsUI.withLine(a) + learnLine(a) + '</span>' +
        (RosterCore.isCancelled(s) ? '<span class="tag grey">' + T('Cancelled') + '</span>' : a.status === 'accepted' ? '<span class="tag ok">' + T('Accepted') + '</span>' : '<span class="tag warn">' + T('To answer') + '</span>') + '</div>';
    }).join('') + '</div>' + soonLinks() + '</section>';
  }

  /* ---------- serving: the one place for a person's own serving ----------
   * The cards above, then Coming up, Where I serve (each position with its services and how often) and When I can serve. */
  function renderServe() {
    var turns = upcomingTurns(), sk = mySkills(), skillPos = sk.map(function (k) { return k.positionId; }), st = S.settings();
    var print = window.RosterHelpers && RosterHelpers.canPrint() ? '<button class="btn" data-act="rosters:print">' + T('Print or download the roster') + '</button>' : '';
    var html = head(T('Serving'), T('Your schedule, where you serve, and when you can serve.'), print, 'serve') + serveTop() + TeamsUI.meCards();
    var RH = window.RosterHelpers, u = me(), td = H.today();
    var inCard = cardTurns().concat(asksMe()).map(function (a) { return a.id; });
    var rest = turns.filter(function (a) { return inCard.indexOf(a.id) < 0; });
    // My own turns that someone else is now taking (they are theirs now, so they aren't in my list any more)
    var passed = S.find('serveSwaps', function (x) { var sv = service(x.serviceId); return x.fromId === u.id && x.status === 'taken' && sv && sv.date >= td; });
    var why = !sk.length ? T('You’re not serving in a department yet.')
      : sk.every(function (k) { return k.frequency === 'emergency'; }) ? T('You’re a backup, so you’ll only be asked when someone is needed.')
      : T('You’re not on the roster in the coming weeks.');
    if (rest.length || passed.length || !inCard.length) html += '<section class="block"><h2>' + T('Coming up') + '</h2>' +
      (rest.length || passed.length ? '<div class="list">' + rest.map(function (a) {
        var s = service(a.serviceId), x = slotOfTurn(s), p = pos(a.positionId), d = LeaveCore.parse(s.date);
        return '<div class="item svc-tint turn" style="' + RosterServices.svcStyle(s) + '"><span class="me-cal" aria-hidden="true"><b>' + d.getDate() + '</b>' + esc(H.mon()[d.getMonth()]) + '</span>' +
          '<span class="grow"><b>' + esc(p ? p.name : T('A role that has been removed')) + '</b><small>' + esc(H.fmt(s.date, true)) + '</small><span class="svc-chips">' + chip(x) + (p && team(p.teamId) ? '<span class="svc-note">' + esc(team(p.teamId).name) + '</span>' : '') + '</span>' + TeamsUI.withLine(a) + learnLine(a) + '</span>' +
          (RosterCore.isCancelled(s) ? '<span class="tag grey" title="' + esc(s.cancelReason || T('The service is not taking place this Sunday')) + '">' + T('Cancelled') + '</span>' :
            a.status === 'pending' ? '<span class="btns">' + answerBtn(a, 'declined', 'btn small', T('I can’t make it')) + answerBtn(a, 'accepted', 'btn small ok', T('Yes')) + '</span>' :
            '<span class="tag ' + (a.status === 'accepted' ? 'ok' : 'grey') + '">' + (a.status === 'accepted' ? T('Accepted') : T('You can’t make it')) + '</span>') +
          (RosterCore.isCancelled(s) ? (s.cancelReason ? '<small class="muted" style="flex-basis:100%">' + esc(s.cancelReason) + '</small>' : '') : swapBit(a) + (RH ? RH.crewCard(a) : '')) + '</div>';
      }).join('') + passed.map(function (x) {
        var sv = service(x.serviceId), p = pos(x.positionId);
        return '<div class="item svc-tint turn passed" style="' + RosterServices.svcStyle(sv) + '"><span class="grow"><b>' + esc(p ? p.name : '') + '</b><small>' + esc(H.fmt(sv.date, true)) + '</small><small class="me-offer">' + esc(RH.swapLine(x)) + '</small></span><span class="tag ok">' + T('Someone else is serving') + '</span></div>';
      }).join('') + '</div>' : '<p class="empty">' + esc(why) + '</p>') + '</section>';
    // Where I serve: every position names its services – never a blank that means "all". "Not now" is the note at the top.
    if (sk.length) html += '<section class="block"><h2>' + T('Where I serve') + '</h2><div class="list">' + sk.map(function (k) {
      var asks = myOffers().filter(function (o) { return o.positionId === k.positionId && o.status !== 'declined'; }), pp = pos(k.positionId), at = Serving.skillSlots(k, pp, st), tm = pp && team(pp.teamId);   // one request for each service
      return '<div class="item my-pos"><span class="grow"><b>' + esc(pp.name) + '</b>' + (pp.tooltip ? ' ' + H.tip(pp.tooltip) : '') + (tm ? ' <span class="muted small">' + esc(tm.name) + '</span>' : '') +
        '<span class="svc-chips">' + (at.length ? at.map(chip).join('') : '<span class="tag grey">' + T('Not at any service at the moment') + '</span>') + '<span class="svc-note">' + esc(Serving.shortly(k, pp, st, td, function (x) { return H.fmt(x, true); })) + '</span></span>' + asks.map(offerLine).join('') + '</span>' +
        '<span class="btns">' + asks.map(function (o) { return '<button class="btn small" data-act="me:withdraw" data-id="' + esc(o.id) + '">' + T('Take back') + '</button>'; }).join('') +
        '<button class="btn small" data-act="me:change" data-p="' + esc(k.positionId) + '">' + T('Change') + '</button></span></div>';
    }).join('') + '</div></section>';
    html += ConflictsUI.meBlocks();   // By service, more than one service a day, happy to cover (js/conflicts-ui.js)
    // Offers to join a team that are still waiting
    var asked = myOffers().filter(function (o) { return o.status === 'waiting' && skillPos.indexOf(o.positionId) < 0; });
    if (asked.length) html += '<section class="block"><h2>' + T('Waiting for an answer') + '</h2><div class="list">' + asked.map(function (o) {
      return '<div class="item"><span class="grow"><b>' + esc(posName(o.positionId)) + '</b>' + offerLine(o) + '</span><button class="btn small" data-act="me:withdraw" data-id="' + esc(o.id) + '">' + T('Take back') + '</button></div>';
    }).join('') + '</div></section>';
    // How should we remind you? (roster reminders; only for someone who serves)
    if (sk.length || turns.length) html += remindCard();
    // When I can serve: days away and serving with family or friends, side by side
    html += availability();
    if (H.can('serve.view')) html += '<section class="panel serve-link"><p style="margin-top:0">' + T('Would you like to help somewhere new?') + '</p><a class="btn" href="#/serve">' + T('See where you could help') + '</a></section>';
    return html;
  }
  /* ---------- how should we remind you? (roster reminders, catch-up plan step 7; the choices are Store.setRemindPrefs) ----------
   * Messages are always on. Email: on unless they switch it off (the roster team is told, by the store, so they can phone). SMS: only for someone
   * with no email address on People, once they agree; the number is the one on their record and is never shown to anyone else. */
  function smsHowText(how) { return how === 'leader' ? T('through your department leader') : how === 'office' ? T('through the church office') : T('on this page'); }
  function remindCard() {
    var u = me(), per = S.get('people', u.id) || {}, pr = S.remindPrefs(u.id), mail = !!per.email, mailOn = pr.email !== false, sms = pr.sms === true;
    var row = function (title, line, tail) { return '<div class="item"><span class="grow"><b>' + esc(title) + '</b><small>' + line + '</small></span>' + (tail || '') + '</div>'; };
    var html = '<section class="panel" id="me-remind"><h2>' + T('How should we remind you?') + '</h2>' +
      '<p class="hint" style="margin-top:0">' + T('When you are serving soon, Church & Trellis reminds you. Choose how.') + '</p><div class="list">' +
      row(T('In Messages'), esc(T('Always on, so you never miss a reminder.')), '<span class="tag ok">' + T('Always on') + '</span>');
    if (mail) html += row(T('By email'), esc(mailOn ? T('Sent to {email}.', { email: per.email }) : T('Switched off. We won’t email you reminders.')),
      '<button class="btn small" data-act="me:remindemail" data-v="' + (mailOn ? 'off' : 'on') + '">' + (mailOn ? T('Switch off') : T('Switch on')) + '</button>');
    else html += row(T('By email'), esc(T('We don’t have an email address for you. Ask the office to add it.')));
    if (mail) html += row(T('By SMS'), esc(T('SMS reminders are only for people without an email address.')));
    else if (!per.mobile) html += row(T('By SMS'), esc(T('Ask the office to add your cellphone number, then you can choose SMS reminders.')));
    else if (sms) html += row(T('By SMS'), esc(T('You agreed on {date}, {how}.', { date: H.fmt(String(pr.smsAt || '').slice(0, 10), true), how: smsHowText(pr.smsHow) }) + ' ' +
      T('It goes to the cellphone number the church has for you. The church pays for each one, and you can stop at any time here.')),
      '<button class="btn small" data-act="me:remindsms" data-v="off">' + T('Stop SMS reminders') + '</button>');
    else html += row(T('By SMS'), esc(T('An SMS goes to the cellphone number the church has for you. The church pays for each one, and you can stop at any time here.')),
      '<button class="btn small" data-act="me:remindsms" data-v="on">' + T('Send me an SMS reminder') + '</button>');
    html += '</div>' + (mail && mailOn ? '<p class="hint">' + T('If you switch email off, the church office will know, so they can phone you.') + '</p>' : '') + '</section>';
    return html;
  }
  /** Under a turn I can't make: whom I asked to take my place, and how it is going. */
  function swapBit(a) {
    var RH = window.RosterHelpers, sw = RH && RH.swapOf(a.id);
    if (a.status !== 'declined') return '';
    if (!sw) return '';
    if (sw.mode === 'next') {
      if (RH.scheduleDue) RH.scheduleDue();
      var line = RH.swapLine(sw), before = Math.max(0, (sw.asked || []).length - 1);
      // While someone is being asked: how many were asked before them, and that the place is still mine until someone says yes
      if (line && sw.status === 'asked') line += (before ? ' · ' + T('{n} asked before', { n: before }) : '') + ' · ' + T('This is still your place until someone says yes.');
      return line ? '<span class="turn-more"><small class="me-offer">' + esc(line) + '</small>' + (sw.status === 'asked' ? ' <button class="link" data-act="rosters:chainstop" data-id="' + esc(a.id) + '">' + T('I can come after all') + '</button>' : '') + '</span>' : '';
    }   // "Ask the next free person": how it is going, and a way to stop it
    return '<span class="turn-more"><small class="me-offer">' + esc(RH.swapLine(sw)) + '</small></span>';
  }
  /** When I can serve: my next days away, and who I serve with – with a way to change each. */
  function availability() {
    var u = me(), away = myAway(), gs = S.find('groups', function (g) { return g.kind === 'together' && (g.memberIds || []).indexOf(u.id) >= 0; });
    return '<section class="block"><h2>' + T('When I can serve') + '</h2><div class="grid2">' +
      '<div class="panel" style="margin:0"><h3 style="margin-top:0">' + T('Days away') + '</h3>' + (away.length ? '<div class="list">' + away.slice(0, 3).map(function (a) {
        return '<div class="item"><span class="grow"><b>' + esc(dates(a)) + '</b><small>' + esc(reasonText(a.reason)) + '</small></span></div>';
      }).join('') + '</div>' + (away.length > 3 ? '<p class="hint">' + esc(TN('and {n} more', 'and {n} more', away.length - 3)) + '</p>' : '') : '<p class="muted" style="margin-top:0">' + T('None – you can be asked on any Sunday you serve.') + '</p>') +
      '<p style="margin:10px 0 0"><button class="btn small" data-act="rosters:addaway">' + H.icon(H.ICON.plus, 16) + T('Add days away') + '</button> ' + (away.length ? '<a class="btn small" href="#/me/away">' + T('See all') + '</a>' : '') + '</p></div>' +
      '<div class="panel" style="margin:0"><h3 style="margin-top:0">' + T('Serve with family or friends') + '</h3>' + (gs.length ? '<div class="list">' + gs.map(function (g) {
        return '<div class="item"><span class="grow"><b>' + esc(g.name) + '</b><small>' + esc(g.memberIds.filter(function (m) { return m !== u.id; }).map(function (m) { return H.name(S.get('people', m)); }).filter(Boolean).join(', ')) + '</small></span><span class="tag">' + T(g.strength === 'must' ? 'Always together' : 'Together when possible') + '</span></div>';
      }).join('') + '</div>' : '<p class="muted" style="margin-top:0">' + T('Tell us who you’d like to serve with, and the roster will keep you together.') + '</p>') +
      '<p style="margin:10px 0 0"><a class="btn small" href="#/rosters/together">' + (gs.length ? T('Change') : T('Serving together')) + '</a></p></div></div></section>';
  }
  /** Under a position: what the person asked for and what the roster coordinator said. */
  /** Who looks at a request first: the team's leaders if this phone can name them, otherwise the church office. */
  function lookLine(o) {
    var p = pos(o.positionId), tm = team(o.teamId || (p || {}).teamId);
    var who = ((tm && tm.leaderIds) || []).map(function (id) { var x = S.get('people', id); return x ? H.name(x) : ''; }).filter(Boolean).join(', ');
    return who ? T('{name} or the church office will look at your request.', { name: who }) : T('The church office will look at your request.');
  }
  /** Under a waiting request: who is looking at it, when it was sent and the services asked for. */
  function waitLine(o) {
    var parts = [lookLine(o)], sent = (o.createdAt || '').slice(0, 10), st = S.settings();
    if (sent) parts.push(T('Sent on {date}', { date: H.fmt(sent, true) }));
    var at = o.slot ? (o.slot === 'any' ? [] : [o.slot]) : o.times || [];
    if (at.length) parts.push(T('At {services}', { services: at.map(function (id) { return Serving.slotLabel(id, st); }).join(', ') }));
    return '<small class="me-offer muted wait-line">' + esc(parts.join(' · ')) + '</small>';
  }
  function offerLine(o) {
    if (!o) return '';
    var asked = o.kind === 'stop' ? T('You asked to stop serving here.') : o.frequency === 'break' ? T('You asked for a break here.') : o.kind === 'change' && !o.frequency ? T('You asked to serve at one more service.') : o.kind === 'change' ? T('You asked to serve: {how}.', { how: freqText(o.frequency).toLowerCase() }) : T('You offered to help: {how}.', { how: freqText(o.frequency).toLowerCase() });
    return '<small class="me-offer">' + esc(asked) + ' <span class="tag warn">' + T('Waiting for an answer') + '</span></small>' + (o.status === 'waiting' ? waitLine(o) : '');
  }

  function remindSave(change) {
    var u = me(); if (!u) return;
    S.setRemindPrefs(u.id, change).then(function () { H.render(); H.toast(T('Saved')); }, function (e) { H.toast(e && e.message || T('Couldn’t save it. Please try again.')); });
  }

  /** The services this position runs at (all the church's regular services when it isn't narrowed down). */
  function slotsFor(positionId) {
    var p = pos(positionId);
    return p ? Serving.allSlots(S.settings()).filter(function (x) { return Serving.runsAtSlot(p, x); }) : [];
  }
  /** Change how I serve in a role I already have (joining a new one is on the Serve page). */
  function offerDialog(positionId, current) {
    // On a break from the whole position: that is how they serve now, and any other answer ends it. What an answer does – saved now, or a request –
    // is only ever the Store's to say (S.serveChange, takeBreak, stopServing)
    var now = Serving.wholeBreak(current, H.today()) ? 'break' : current.frequency, open = Serving.joinMode(pos(positionId)) === 'open';
    var title = T('Change how you serve'), sl = slotsFor(positionId), onList = Serving.FREQUENCIES.some(function (f) { return f[0] === now; });
    var mine = current.times && current.times.length ? current.times.slice() : sl.map(function (x) { return x.id; });
    H.modal(H.dialogHead(title, posName(positionId)) + '<div class="dlg-body">' +
      (sl.length > 1 ? '<fieldset class="field" style="border:0;padding:0;margin:0 0 12px" id="mo-slots"><legend style="margin-bottom:6px">' + T('At which services?') + '</legend>' +
        sl.map(function (x) { return '<label class="check"><input type="checkbox" class="mo-t" value="' + esc(x.id) + '"' + (mine.indexOf(x.id) >= 0 ? ' checked' : '') + '><span>' + esc(Serving.slotLabel(x.id, S.settings())) + '</span></label>'; }).join('') + '</fieldset>' : '') +
      '<fieldset class="field" style="border:0;padding:0;margin:0 0 12px"><legend style="margin-bottom:6px">' + T('How often could you serve?') + '</legend>' +
      (onList ? '' : '<label class="check"><input type="radio" name="mo-f" value="' + esc(now) + '" checked><span>' + T('Keep your current preference: {how}', { how: freqText(now) }) + '</span></label>') +
      Serving.FREQUENCIES.map(function (f) {
        return '<label class="check"><input type="radio" name="mo-f" value="' + f[0] + '"' + (now === f[0] ? ' checked' : '') + '><span>' + esc(T(f[1])) + (now === f[0] ? ' <span class="muted small">' + T('(now)') + '</span>' : '') + '</span></label>';
      }).join('') +
      '<p class="hint">' + T('Add any days you’re unavailable under Days away. You won’t be asked or scheduled to serve then.') + '</p>' +
      (now !== 'break' ? '<label class="check"><input type="radio" name="mo-f" value="break"><span><b>' + T('I’d like a break for now') + '</b><br><span class="muted small">' + T('You stay in the department, but aren’t asked until you change this back.') + '</span></span></label>' : '') +
      '<label class="check"><input type="radio" name="mo-f" value="stop"><span><b>' + T('I’d like to stop serving here') + '</b><br><span class="muted small">' + (open ? T('You can join again whenever you like.') : T('To serve here again you would need to ask to join.')) + '</span></span></label></fieldset>' +
      '<p class="note info" id="mo-when">' + (open ? T('Your change starts as soon as you tap Save.') : T('Serving less often, a break or stopping starts as soon as you tap Save. Anything more is sent to the church office first.')) + ' ' + T('Places already on the published roster stay yours until you tap “I can’t make it”.') + '</p>' +
      '<label class="field">' + T('Anything you’d like to add?') + '<textarea id="mo-note" rows="2" maxlength="300" placeholder="' + T('e.g. busy with exams until June') + '"></textarea><small>' + T('It goes with a request, and only the church office sees it. A change that starts at once has no note.') + '</small></label>' +
      '<p id="mo-err" class="note bad" hidden></p></div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn primary" data-act="me:send" data-p="' + esc(positionId) + '">' + T('Save') + '</button></div>', title);
  }

  /* ---------- module ---------- */
  /** Appearance: each person's own colour and page pictures, kept on this device (like Light / Dark). Until they choose, they see the church's. */
  function renderThemes() {
    var st = S.settings() || {}, TP = window.ThemePicker, own = H.myColor() || H.myLook();
    return head(T('Appearance'), T('Choose your own colour and page pictures. Only you see them, on this device.'), '', 'themes') +
      (TP ? TP.theme(st, true) + TP.look(st, true) : '') +
      '<section class="panel"><p class="hint" style="margin-top:0">' + (own ? T('You are using your own theme.') : T('You are using the church’s theme.')) + '</p>' +
      '<button class="btn" data-act="me:mytheme-reset"' + (own ? '' : ' disabled') + '>' + T('Use the church’s theme') + '</button></section>';
  }

  H.register({
    id: 'me', name: 'Me', desc: 'Your details, days away and serving', icon: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0', tint: '#0F766E',
    stat: function (u) {
      var t = H.today(), next = S.find('assignments', function (a) { var s = service(a.serviceId); return a.personId === u.id && a.status !== 'declined' && !RosterCore.isDraft(a) && s && s.date >= t && !RosterCore.isCancelled(s); })
        .map(function (a) { return service(a.serviceId).date; }).sort()[0];
      return next ? T('Serving next on {date}', { date: H.fmt(next) }) : T('Your details, days away and serving');
    },
    todos: function (u) {
      var n = S.find('serveOffers', function (o) { return o.personId === u.id && o.status === 'declined' && o.kind !== 'team'; }).length;
      return n ? [{ text: TN('You have an answer to {n} of your offers to help', 'You have an answer to {n} of your offers to help', n), href: '#/me', tag: T('Me') }] : [];
    },
    render: function (p) {
      if (p[0] === 'consent') return renderConsent();
      if (p[0] === 'away') return renderAway();
      if (p[0] === 'serve') return renderServe();
      if (p[0] === 'themes') return renderThemes();
      return renderDetails();
    },
    actions: {
      mytheme: function () {
        var hex = (document.getElementById('th-hex').textContent || '').trim().toUpperCase(); if (!/^#[0-9A-F]{6}$/.test(hex)) return;
        S.pref('myColor', hex); H.applyTheme(H.themeFor(S.settings())); H.render(); H.toast(T('Saved'));
      },
      mylook: function (el) {
        var d = el && el.dataset && el.dataset.v, v = d === 'plain' || d === 'line' ? d : 'watercolour';
        S.pref('myLook', v); H.render(); H.toast(T('Saved'));
      },
      'mytheme-reset': function () { S.pref('myColor', ''); S.pref('myLook', ''); H.applyTheme(H.themeFor(S.settings())); H.render(); H.toast(T('Saved')); },
      change: function (el) { var k = mySkills().filter(function (k) { return k.positionId === el.dataset.p; })[0]; if (k) offerDialog(el.dataset.p, k); },
      yesall: function () {
        var list = cardTurns(); if (!list.length) return;
        list.forEach(function (a) { var c = JSON.parse(JSON.stringify(a)); c.status = 'accepted'; S.put('assignments', c, 'Accepted a serving turn'); });
        H.render(); H.toast(T('Thank you!'));
      },
      send: function (el) {
        var u = me(), pid = el.dataset.p, f = document.querySelector('input[name=mo-f]:checked'), err = document.getElementById('mo-err');
        var current = mySkills().filter(function (k) { return k.positionId === pid; })[0];
        if (!f) { err.textContent = T('Please choose how often.'); err.hidden = false; return; }
        var note = document.getElementById('mo-note').value.trim().slice(0, 300), sl = slotsFor(pid), resting = !!Serving.wholeBreak(current, H.today()), now = resting ? 'break' : (current || {}).frequency;
        var bad = function (words) { err.textContent = words; err.hidden = false; };
        // Saved now, or sent as a request: the Store decides and says which (r.how)
        var go = function (job) {
          el.disabled = true;
          job.then(function (r) {
            if (r.how === 'same') { el.disabled = false; bad(T('That’s how you serve now. Choose another answer, or Cancel.')); return; }
            H.closeModal(); H.render();
            H.toast(r.how === 'saved' ? T('Saved. This starts now.') : r.how === 'both' ? T('What serves less is saved and starts now. The rest was sent to the church office.') : T('Sent – the church office will be in touch'));
          }, function (e) { el.disabled = false; if (e && e.saved) H.render(); if (!e || e.message !== 'view only') bad(T((e && e.message) || 'That didn’t work – please try again')); });
        };
        if (f.value === 'stop') return go(S.stopServing(pid));
        if (f.value === 'break' && !resting) return go(S.takeBreak(pid, '', '', note));
        var times = sl.length > 1 ? [].map.call(document.querySelectorAll('.mo-t:checked'), function (x) { return x.value; }) : [];
        if (sl.length > 1 && !times.length) return bad(T('Please tick at least one service.'));
        if (times.length === sl.length) times = [];   // every service
        var sameTimes = current && JSON.stringify((current.times || []).slice().sort()) === JSON.stringify(times.slice().sort());
        if (f.value === 'break' || (now === f.value && sameTimes)) return bad(T('That’s how you serve now. Choose another answer, or Cancel.'));
        // This window has one answer for every service: a service's own "how often" stays only when that answer wasn't changed (js/serving.js split)
        var wanted = { frequency: f.value, times: times, at: now === f.value ? current.at : {} };
        if (resting) { wanted.pause = Object.assign({}, current.pause); delete wanted.pause['*']; }   // back from the break; one of a single service stays
        go(S.serveChange(pid, wanted, note));
      },
      withdraw: function (el) { S.remove('serveOffers', el.dataset.id); H.closeModal(); H.render(); },
      remindemail: function (el) { remindSave({ email: el.dataset.v === 'on' }); },
      remindsms: function (el) { remindSave({ sms: el.dataset.v === 'on' }); }
    }
  });
})();
