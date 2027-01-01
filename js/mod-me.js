/* Church & Trellis – Me: a person's own details, days away and where they'd like to serve.
 * The members' part of the Android app (and of the website on a phone). It reuses the People and Rosters dialogs
 * (edit my details, consent, add away dates, accept a turn), so those rules stay in one place.
 *
 * Answering a turn is the top of Me: one card, Yes / I can't make it (and Yes to all for a month). Finding somewhere new to
 * help is the Serve page (js/mod-serve.js).
 * Serving less, a break or stopping is saved at once; serving more is a request (collection serveOffers), as is joining where someone looks first.
 * The church office (or, for joining, the team's leader) answers under Rosters: Yes changes the team; "Not now" sends a short reply back.
 *   { personId, positionId, kind: join|change|stop, slot, frequency, note, status: waiting|declined, reply }
 * The Store decides and writes all of it (docs/architecture/handover/per-service-frequency-screens-sonnet.md); nothing here writes skills.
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
  function day() { return RosterCore.churchDay(Date.now()); }
  function fmtDay(d) { return H.fmt(d, true); }
  function slotName(id) { return Serving.slotLabel(id, S.settings()); }
  /** The words of a choice, for a request: "Monthly, at 8am or 10am". */
  function choiceWords(positionId, c) {
    return Serving.choice({ positionId: positionId, frequency: c.frequency, times: c.times, at: c.at }, pos(positionId), S.settings(), day()).lines.join(' · ');
  }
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
    return all.filter(function (a) { return a.personId === u.id && RosterCore.awayNext(a, t); }).sort(function (a, b) { return RosterCore.awayNext(a, t).from < RosterCore.awayNext(b, t).from ? -1 : 1; });
  }
  /** "Away: holiday" → the word Away in the chosen language; what people typed stays as typed. */
  function reasonText(r) { var m = /^(Away|On leave)(.*)$/.exec(r || ''); return m ? (m[1] === 'Away' ? T('Away') : T('On leave')) + m[2] : r; }
  function dates(a) { return RosterHelpers.awayWords(a) || H.fmt(a.from, a.to === a.from) + (a.to !== a.from ? ' – ' + H.fmt(a.to, true) : ''); }

  // Three tabs (docs/DESIGN-SYSTEM.md "Me"). Days away is part of Serving; Appearance is behind the ☰ on My details.
  function tabs(active) {
    var t = [['', T('My details')], ['serve', T('Serving')], ['consent', T('Consent')]];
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
      '<p class="lead">' + T('Keep your details up to date, so the church can reach you.') + '</p></div>' +
      '<div class="btns">' + H.menu(T('More'), ['<a class="btn" href="#/me/themes">' + T('Appearance') + '</a>'], 'keep') + '</div></div>' + tabs('') +
      (window.CelebrateUI ? CelebrateUI.card(p) : '');
    var top = (window.LifeUI ? LifeUI.answers() : '') + (H.isOn('rosters') ? serveTop() + stillRight() + soon() : ''), answering = H.isOn('rosters') && pending().length;   // an answer to asking to join a Midweek Group comes first
    html += top + '<div class="grid2">';
    // Contact details: the person can change these themselves (security rules allow name, email and mobile)
    html += '<section class="panel"><h2>' + T('Contact details') + '</h2><dl class="kv">' +
      '<dt>' + T('First name') + '</dt><dd>' + esc(p.firstName) + '</dd><dt>' + T('Last name') + '</dt><dd>' + esc(p.lastName) + '</dd>' +
      '<dt>' + T('Known as') + '</dt><dd>' + (p.preferredName ? esc(p.preferredName) : none()) + '</dd>' +
      (!child ? '<dt>' + T('Email') + '</dt><dd>' + (p.email ? esc(p.email) : none(p.emailUnknown)) + '</dd>' +
        '<dt>' + T('Mobile') + '</dt><dd>' + (p.mobile ? esc(p.mobile) : none(p.mobileUnknown)) + '</dd>' : '') +
      '</dl><div class="btns" style="margin-top:12px"><button class="btn' + (answering ? '' : ' soft') + '" data-act="people:edit" data-id="' + esc(p.id) + '">' + T('Change my details') + '</button></div>' +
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
    html += MyPrivacy.mePanel();   // who looks after their information, and asking for it to be deleted (js/my-privacy.js)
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
      '<button class="btn main" data-act="people:consent" data-id="' + esc(p.id) + '">' + T('Change my choices') + '</button>' +
      H.menu(T('More'), ['<button class="btn" data-act="hub:notice">' + T('Privacy notice') + '</button>'], 'keep'), 'consent');
    var purposes = child ? ['Church records', 'Photos', 'Children’s medical notes'] : PURPOSES;
    html += '<div class="list">' + purposes.map(function (pur) {
      var c = cf(p.id, pur), no = c && !c.given, st = window.PeopleHelpers && PeopleHelpers.stoppedBy(p.id, pur);
      if (st) return '<div class="item"><span class="grow"><b>' + esc(T(PP ? PP.purposeName(pur) : pur)) + '</b> ' + (PP ? PP.purposeTip(pur) : '') +
        '<small class="muted">' + esc(PeopleHelpers.stoppedWords(st)) + '</small></span><span class="tag grey">' + T('No') + '</span></div>';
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
      var s = service(a.serviceId);
      return a.status !== 'declined' && !RosterCore.isCancelled(s) && list.some(function (w) { return RosterCore.awayOn(w, s.date, Serving.slotOf(s)); });
    });
    var html = head(T('Days away'), T('Days you can’t serve. You won’t be put on the roster on them.'),
      '<button class="btn main" data-act="rosters:addaway">' + H.icon(H.ICON.plus, 18) + T('Add days away') + '</button>', 'serve') + (H.isOn('rosters') ? SwapUI.lost() : '');
    if (clashes.length) html += '<div class="note warn"><div class="grow"><b>' + TN('You’re on the roster on {n} day you’re away', 'You’re on the roster on {n} days you’re away', clashes.length) + '</b><div class="list" style="margin-top:8px">' + clashes.map(function (a) {
      var s = service(a.serviceId);
      return '<div class="item turn me-turn"><span class="grow"><b>' + esc(posName(a.positionId)) + '</b><small>' + esc(H.fmt(s.date, true) + ', ' + s.time) + '</small></span><span class="btns turn-ask">' + (SwapUI.takeBack(a, 'btn small') || answerBtn(a, 'declined', 'btn small', T('I can’t make it'))) + '</span></div>';
    }).join('') + '</div></div></div>';
    html += list.length ? '<div class="list">' + list.map(function (a) {
      var first = LeaveCore.parse(a.every ? RosterCore.awayNext(a, H.today()).from : a.from);   // a day that repeats: the next time
      return '<div class="item"><span class="me-cal" aria-hidden="true"><b>' + first.getDate() + '</b>' + esc(H.mon()[first.getMonth()]) + '</span>' +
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
  /** s: a service of its own, whose time or venue may not be the usual one (Rosters → Dates, Change time or venue): then it says its own. */
  function chip(x, s) {
    var label = Serving.slotLabel(x.id, S.settings()), usual = Serving.savedSlots(S.settings()).filter(function (y) { return y.id === x.id; })[0] || { time: x.id, venue: '' };
    if (s && !s.special && s.time && (s.time !== usual.time || (s.venue || '') !== (usual.venue || ''))) label = s.time + (s.venue ? ' · ' + s.venue : usual.venue ? ' · ' + T('the church') : '');
    return '<span class="svc-chip" style="' + RosterServices.themeStyle(Serving.themeOf(x)) + '">' + esc(label) + '</span>';
  }
  function slotOfTurn(s) { var id = Serving.slotOf(s); return Serving.savedSlots(S.settings()).filter(function (x) { return x.id === id; })[0] || { id: id, label: s.time || id, time: s.time }; }
  /** Requests to take someone else's place that are for me. Once the place is mine it is in Coming up, like any other. */
  function asksMe() {
    var RH = window.RosterHelpers, td = H.today(), u = me();
    var mineNow = function (x) { var a = x.status === 'taken' ? S.get('assignments', x.id) : null; return !!a && a.personId === u.id; };
    return S.find('serveSwaps', function (x) { var sv = service(x.serviceId); return !mineNow(x) && RH && RH.swapFor(x) && (x.swap ? SwapUI.askedOpen(x.id) : x.status === 'asked' || x.status === 'taken') && sv && sv.date >= td; })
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
  /** The way to the plan of a service I serve at, once it was sent (Service plan, js/mod-order.js; not when I said no, or it is cancelled). */
  function planLink(a) {
    var s = service(a.serviceId);
    if (!H.isOn('order') || !H.can('order.view') || a.status === 'declined' || RosterCore.isCancelled(s) || Order.state(s) !== 'ready') return '';
    return '<span class="me-offer"><a class="btn small me-plan" href="#/order/' + encodeURIComponent(s.id) + '">' + T('Service plan') + '</a></span>';
  }
  function turnWhen(a) { var s = service(a.serviceId); return H.fmt(s.date, true) + ', ' + s.time + ' · ' + s.name; }
  function answerBtn(a, to, cls, label) { return '<button class="' + cls + '" data-act="rosters:reply" data-id="' + esc(a.id) + '" data-s="' + to + '">' + label + '</button>'; }
  /** On a place they said Yes to: I can't make it, and Swap where there is one – together, so that they stay side by side under the tag on a narrow phone. */
  function afterYes(a) { var b = SwapUI.takeBack(a, 'btn small') + SwapUI.button(a, 'btn small'); return b ? '<span class="btns">' + b + '</span>' : ''; }
  function answerCard() {
    var list = cardTurns(); if (!list.length) return '';
    var a = list[0], s = service(a.serviceId), p = pos(a.positionId), tm = p && team(p.teamId), month = H.mon()[LeaveCore.parse(s.date).getMonth()];
    return '<section class="panel answer-card svc-tint" style="' + RosterServices.svcStyle(s) + '"><h2>' + T('Can you serve?') + '</h2>' +
      '<p class="answer-what"><b>' + esc(p ? p.name : T('A role that has been removed')) + '</b>' + (tm ? ' <span class="muted">' + esc(tm.name) + '</span>' : '') + TeamsUI.withLine(a) + '<br>' + esc(turnWhen(a)) + '</p>' + learnLine(a) + planLink(a) +
      '<div class="btns answer-btns">' + answerBtn(a, 'accepted', 'btn ok', T('Yes')) + answerBtn(a, 'declined', 'btn', T('I can’t make it')) + SwapUI.button(a, 'btn') + '</div>' + (window.RosterHelpers ? RosterHelpers.crewCard(a) : '') +
      (list.length > 1 ? '<div class="answer-more"><p class="muted">' + T('Also waiting in {month}', { month: esc(month) }) + '</p>' + list.slice(1).map(function (b) {
        return '<div class="answer-row"><span><b>' + esc((pos(b.positionId) || {}).name || '') + '</b> <small>' + esc(turnWhen(b)) + '</small>' + learnLine(b) + planLink(b) + '</span><span class="btns">' + answerBtn(b, 'declined', 'btn small', T('I can’t make it')) + SwapUI.button(b, 'btn small') + '</span></div>';
      }).join('') + '<button class="btn soft" data-act="me:yesall">' + esc(T('Yes to all in {month}', { month: month })) + '</button><p class="hint">' + esc(T('Answers your requests in {month} only.', { month: month })) + '</p></div>' : '') + '</section>';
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
      SwapUI.top() + declinedCard() + (RH ? RH.myAsks().slice(0, 1).map(RH.askCard).join('') : '');
  }
  /* ---------- "Still right?" once a year for days away that repeat ----------
   * A year after it was saved, or after this person last said Yes on this device (Store.pref: nothing new is kept in the database). One at a time. */
  function stillKey(b) { return 'awayStill_' + b.id; }
  function stillDue(b, today) {
    var since = [String(b.updatedAt || b.createdAt || b.from).slice(0, 10), S.pref(stillKey(b))].sort()[1];
    return today >= (+since.slice(0, 4) + 1) + since.slice(4);
  }
  function stillRight() {
    var u = me(), today = H.today();
    var b = S.find('blockouts', function (x) { return x.personId === u.id && RosterCore.awayRepeats(x) && RosterCore.awayNext(x, today) && stillDue(x, today); })[0];
    if (!b) return '';
    var what = RosterCore.awayText(b, { slotName: slotName, fmt: fmtDay });
    return '<div class="note info aw-still"><p class="grow">' + esc(T('Still right? {what}', { what: what })) + '</p><span class="btns">' +
      '<button class="btn small ok" data-act="me:stillyes" data-id="' + esc(b.id) + '">' + T('Yes') + '</button>' +
      '<button class="btn small" data-act="me:stillremove" data-id="' + esc(b.id) + '">' + T('Remove') + '</button></span></div>';
  }
  /** Under Coming up on Me: all of my serving, days away, and somewhere new to help – each one tap away. */
  function soonLinks() {
    var mine = mySkills().length || upcomingTurns().length;
    return '<p class="soon-all">' + (mine ? '<a class="btn small quiet" href="#/me/serve">' + T('All my serving') + '</a><button class="btn small quiet" data-act="rosters:addaway">' + T('Add days away') + '</button>' : '') +
      (H.can('serve.view') ? '<a class="btn small quiet" href="#/serve">' + T('See where you could help') + '</a>' : '') + '</p>';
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
   * The cards above, then Coming up, days away and How I serve (each position in plain lines); the rest is under More options. */
  function renderServe() {
    var turns = upcomingTurns(), sk = mySkills(), skillPos = sk.map(function (k) { return k.positionId; }), st = S.settings();
    var print = window.RosterHelpers && RosterHelpers.canPrint() ? '<button class="btn" data-act="rosters:print">' + T('Print or download the roster') + '</button>' : '';
    var html = head(T('Serving'), T('Your schedule, where you serve, and when you can serve.'), print ? H.menu(T('More'), [print], 'keep') : '', 'serve') + serveTop();
    var RH = window.RosterHelpers, u = me(), td = H.today();
    var inCard = cardTurns().concat(asksMe()).map(function (a) { return a.id; });
    var rest = turns.filter(function (a) { return inCard.indexOf(a.id) < 0; });
    var passed = passedOn();
    var why = !sk.length ? T('You’re not serving in a department yet.')
      : sk.every(function (k) { return RosterCore.freqsOf(k, pos(k.positionId), td).every(function (f) { return f === 'emergency'; }); }) ? T('You’re a backup, so you’ll only be asked when someone is needed.')
      : T('You’re not on the roster in the coming weeks.');
    if (rest.length || passed.length || !inCard.length) html += '<section class="block"><h2>' + T('Coming up') + '</h2>' +
      (rest.length || passed.length ? '<div class="list">' + rest.map(function (a) {
        var s = service(a.serviceId), x = slotOfTurn(s), p = pos(a.positionId), d = LeaveCore.parse(s.date);
        return '<div class="item svc-tint turn me-turn" data-turn="' + esc(a.id) + '" style="' + RosterServices.svcStyle(s) + '"><span class="me-cal" aria-hidden="true"><b>' + d.getDate() + '</b>' + esc(H.mon()[d.getMonth()]) + '</span>' +
          '<span class="grow"><b>' + esc(p ? p.name : T('A role that has been removed')) + '</b><small>' + esc(H.fmt(s.date, true)) + '</small><span class="svc-chips">' + chip(x, s) + (p && team(p.teamId) ? '<span class="svc-note">' + esc(team(p.teamId).name) + '</span>' : '') + '</span>' + TeamsUI.withLine(a) + learnLine(a) + planLink(a) + '</span>' +
          (RosterCore.isCancelled(s) ? '<span class="tag grey" title="' + esc(s.cancelReason || T('The service is not taking place this Sunday')) + '">' + T('Cancelled') + '</span>' :
            a.status === 'pending' ? '<span class="btns turn-ask">' + answerBtn(a, 'accepted', 'btn small ok', T('Yes')) + answerBtn(a, 'declined', 'btn small', T('I can’t make it')) + SwapUI.button(a, 'btn small') + '</span>' :
            '<span class="sw-row"><span class="tag ' + (a.status === 'accepted' ? 'ok' : 'grey') + '">' + (a.status === 'accepted' ? T('Accepted') : T('You can’t make it')) + '</span>' + afterYes(a) + '</span>') +
          (RosterCore.isCancelled(s) ? (s.cancelReason ? '<small class="muted" style="flex-basis:100%">' + esc(s.cancelReason) + '</small>' : '') : swapBit(a) + (RH ? RH.crewCard(a) : '')) + '</div>';
      }).join('') + passed.map(function (x) {
        var sv = service(x.serviceId), p = pos(x.positionId);
        return '<div class="item svc-tint turn passed" style="' + RosterServices.svcStyle(sv) + '"><span class="grow"><b>' + esc(p ? p.name : '') + '</b><small>' + esc(H.fmt(sv.date, true)) + '</small><small class="me-offer">' + esc(RH.swapLine(x.sw)) + '</small></span><span class="tag ok">' + T('Someone else is serving') + '</span></div>';
      }).join('') + '</div>' : '<p class="empty">' + esc(why) + '</p>') + '</section>';
    html += calendarBit(turns, passed) + daysAway() + howIServe(sk, skillPos) + TeamsUI.meCards();
    // More options: by service, reminders, serving with family, more than one service a day, happy to cover
    var more = ConflictsUI.meBlocks((sk.length || turns.length ? remindCard() : window.PushUI ? PushUI.aloneCard(moreOpen) : '') + TogetherUI.meBlock());   // js/conflicts-ui.js, js/together-ui.js
    html += '<details class="me-more" id="me-more"' + (moreOpen ? ' open' : '') + '><summary>' + T('More options') + '</summary>' + more + '</details>';
    if (H.can('serve.view')) html += '<section class="panel serve-link"><p style="margin-top:0">' + T('Would you like to help somewhere new?') + '</p><a class="btn" href="#/serve">' + T('See where you could help') + '</a></section>';
    return html;
  }
  /** My own dates that are someone else's now, from today: taken off me, or swapped away (the person who asked, and the person who said yes). */
  function passedOn() {
    var u = me(), t = H.today(), out = [];
    S.list('serveSwaps').forEach(function (x) {
      if (x.status !== 'taken') return;
      var y = x.swap && x.toId === u.id ? S.get('assignments', x.swap) : null;
      var give = x.fromId === u.id ? { id: x.id, serviceId: x.serviceId, positionId: x.positionId, sw: x } : y && y.personId !== u.id ? { id: x.swap, serviceId: y.serviceId, positionId: y.positionId, sw: x } : null;
      var now = give && x.swap ? S.get('assignments', give.id) : null, sv = give && service(give.serviceId);
      if (give && sv && sv.date >= t && !(now && now.personId === u.id)) out.push(give);
    });
    return out;
  }
  /* ----- Add to my calendar ----- */
  /** What goes in the calendar: my published scheduled positions from today, and, as said no to, those someone else took from me. */
  function calendarTurns(turns, passed) {
    return turns.concat(passed.map(function (x) { return { id: x.id, serviceId: x.serviceId, positionId: x.positionId, status: 'declined' }; }));
  }
  /** The button under Coming up. Not when an Administrator views as someone else: a calendar is the person's own. */
  function calendarBit(turns, passed) {
    if (S.preview() || !calendarTurns(turns, passed).length) return '';
    return '<div class="block" id="me-calendar"><button class="btn" data-act="me:calendar">' + H.icon('M3 5h18v16H3zM3 10h18M8 3v4M16 3v4', 16) + ' ' + T('Add to my calendar') + '</button>' +
      '<p class="hint">' + T('Your calendar does not update by itself. Tap again after a new roster.') + '</p></div>';
  }
  /** The file is made here, from what the phone already holds, and handed to it (a download in the calendar's own file type). */
  function addToCalendar() {
    var u = me(); if (!u || S.preview()) return;
    var text = Ics.file({ turns: calendarTurns(upcomingTurns(), passedOn()), services: S.list('services'), positions: S.list('positions'),
      church: (S.settings() || {}).churchName, cancelled: T('Cancelled'), now: Date.now() });
    if (text) H.download('serving.ics', text, 'text/calendar');
  }

  var moreOpen = false;   // stays open while the page is drawn again (a reminder switched off, say)
  document.addEventListener('toggle', function (ev) { if (ev.target && ev.target.id === 'me-more') { moreOpen = ev.target.open; if (moreOpen && window.PushUI) PushUI.load(); } }, true);

  /** How I serve: each position in plain lines (Serving.choice), a break with I’m back, and what is waiting for an answer. */
  function howIServe(sk, skillPos) {
    var st = S.settings(), td = day(), seen = {};
    var mine = sk.filter(function (k) { if (seen[k.positionId]) return false; seen[k.positionId] = true; return true; });
    var asked = myOffers().filter(function (o) { return o.status === 'waiting' && skillPos.indexOf(o.positionId) < 0; });
    if (!mine.length && !asked.length) return '';
    var rows = mine.map(function (k) {
      var pp = pos(k.positionId), tm = pp && team(pp.teamId), c = Serving.choice(k, pp, st, td, fmtDay);
      var lines = c.lines.slice(0, c.commits.length).map(function (l) { return '<span class="my-line">' + esc(l) + '</span>'; }).join('') +
        c.breaks.map(function (b) {
          var words = b.slot === '*' ? (b.until ? T('Taking a break until {date}', { date: fmtDay(b.until) }) : T('Taking a break until I say'))
            : b.until ? T('Taking a break from {service} until {date}', { service: slotName(b.slot), date: fmtDay(b.until) }) : T('Taking a break from {service} until I say', { service: slotName(b.slot) });
          return '<span class="my-line my-break"><span>' + esc(words) + '</span> <button class="btn small" data-act="me:back" data-p="' + esc(k.positionId) + '" data-s="' + esc(b.slot) + '">' + T('I’m back') + '</button></span>';
        }).join('');
      var asks = myOffers().filter(function (o) { return o.positionId === k.positionId && o.status !== 'declined'; });   // one request for each service
      return '<div class="item my-pos" data-pos="' + esc(k.positionId) + '"><span class="grow"><b>' + esc(pp.name) + '</b>' + (pp.tooltip ? ' ' + H.tip(pp.tooltip) : '') + (tm ? ' <span class="muted small">' + esc(tm.name) + '</span>' : '') +
        lines + (c.served.length ? '' : '<span class="my-line"><span class="tag grey">' + T('Not at any service at the moment') + '</span></span>') + asks.map(askBlock).join('') + '</span>' +
        '<span class="btns"><button class="btn small" data-act="me:change" data-p="' + esc(k.positionId) + '">' + T('Change') + '</button></span></div>';
    }).join('');
    var waiting = asked.map(function (o) {
      return '<div class="item my-wait"><span class="grow"><b>' + esc(posName(o.positionId)) + '</b>' + askBlock(o) + '</span></div>';
    }).join('');
    return '<section class="block how-serve"><h2>' + T('How I serve') + '</h2><div class="list">' + rows + waiting + '</div></section>';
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
    html += '</div>' + (mail && mailOn ? '<p class="hint">' + T('If you switch email off, the church office will know, so they can phone you.') + '</p>' : '') + (window.PushUI ? PushUI.meBlock(moreOpen) : '') + '</section>';
    return html;
  }
  /** Under a turn I can't make: whom I asked to take my place, and how it is going. */
  function swapBit(a) {
    var RH = window.RosterHelpers, sw = RH && RH.swapOf(a.id);
    if (a.status !== 'declined') return '';
    if (!sw || sw.swap || sw.status === 'taken') return '';   // a request to swap has its own card at the top (js/swap-ui.js); taken: how this place came to me, or went and came back – over
    if (sw.mode === 'next') {
      if (RH.scheduleDue) RH.scheduleDue();
      var line = RH.swapLine(sw), before = Math.max(0, (sw.asked || []).length - 1);
      // While someone is being asked: how many were asked before them, and that the place is still mine until someone says yes
      if (line && sw.status === 'asked') line += (before ? ' · ' + T('{n} asked before', { n: before }) : '') + ' · ' + T('This is still your place until someone says yes.');
      return line ? '<span class="turn-more"><small class="me-offer">' + esc(line) + '</small>' + (sw.status === 'asked' ? ' <button class="btn small" data-act="rosters:chainstop" data-id="' + esc(a.id) + '">' + T('I can come after all') + '</button>' : '') + '</span>' : '';
    }   // "Ask the next free person": how it is going, and a way to stop it
    return '<span class="turn-more"><small class="me-offer">' + esc(RH.swapLine(sw)) + '</small></span>';
  }
  /** When I can serve: my next days away, with a way to add one. */
  function daysAway() {
    var away = myAway();
    return '<section class="block"><h2>' + T('When I can serve') + '</h2><div class="panel" style="margin:0"><h3 style="margin-top:0">' + T('Days away') + '</h3>' + (away.length ? '<div class="list">' + away.slice(0, 3).map(function (a) {
      return '<div class="item"><span class="grow"><b>' + esc(dates(a)) + '</b><small>' + esc(reasonText(a.reason)) + '</small></span></div>';
    }).join('') + '</div>' + (away.length > 3 ? '<p class="hint">' + esc(TN('and {n} more', 'and {n} more', away.length - 3)) + '</p>' : '') : '<p class="muted" style="margin-top:0">' + T('None – you can be asked on any Sunday you serve.') + '</p>') +
    '<p style="margin:10px 0 0"><button class="btn small" data-act="rosters:addaway">' + H.icon(H.ICON.plus, 16) + T('Add days away') + '</button> ' + (away.length ? '<a class="btn small" href="#/me/away">' + T('See all') + '</a>' : '') + '</p></div></section>';
  }
  /** Who looks at a request: a change – the church office; joining – the team's leaders too, if this phone can name them. */
  function lookLine(o) {
    var p = pos(o.positionId), tm = team(o.teamId || (p || {}).teamId);
    var who = o.kind === 'join' ? ((tm && tm.leaderIds) || []).map(function (id) { var x = S.get('people', id); return x ? H.name(x) : ''; }).filter(Boolean).join(', ') : '';
    return who ? T('{name} or the church office will look at your request.', { name: who }) : T('The church office will look at your request.');
  }
  /** Where the services that share one "how often" are only one service, its name (so a request can say it), otherwise ''. */
  function onlyShared(positionId, c) {
    var m = Serving.choice(Object.assign({}, c, { pause: null }), pos(positionId), S.settings(), day()).commits.filter(function (x) { return !x.slot; })[0];
    return m && m.slots.length === 1 ? slotName(m.slots[0]) : '';
  }
  /** What was asked for, in words, with the service it is about. */
  function askedWords(o) {
    if (o.kind === 'stop') return T('You asked to stop serving here.');
    var one = o.slot && o.slot !== 'any' ? slotName(o.slot) : '';
    if (o.slot === 'any' && o.frequency && o.frequency !== 'break' && record(o.positionId)) one = onlyShared(o.positionId, record(o.positionId));
    if (o.frequency === 'break') return one ? T('You asked for a break from {service}.', { service: one }) : T('You asked for a break here.');
    if (o.kind === 'change' && o.slot) {
      if (!o.frequency) return T('You asked to serve at {service} too.', { service: one || T('one more service') });
      return T('You asked to serve: {how}.', { how: one ? T('{how}, at {services}', { how: freqText(o.frequency), services: one }) : T('{how}, at whichever service suits', { how: freqText(o.frequency) }) });
    }
    if (o.kind === 'change' && !o.frequency) return T('You asked to serve at one more service.');
    return T(o.kind === 'change' ? 'You asked to serve: {how}.' : 'You asked to join: {how}.', { how: choiceWords(o.positionId, o) });
  }
  /** A waiting request: the service it is about, who is looking at it, when it was sent, and Take back. */
  function askBlock(o) {
    var sent = String(o.createdAt || '').slice(0, 10), line = [lookLine(o)];
    if (sent) line.push(T('Sent on {date}', { date: fmtDay(sent) }));
    return '<span class="my-ask"><small class="me-offer">' + esc(askedWords(o)) + ' <span class="tag warn">' + T('Waiting for an answer') + '</span></small>' +
      '<small class="me-offer muted wait-line">' + esc(line.join(' · ')) + '</small>' +
      '<button class="btn small" data-act="me:withdraw" data-id="' + esc(o.id) + '">' + T('Take back') + '</button></span>';
  }

  function remindSave(change) {
    var u = me(); if (!u) return;
    S.setRemindPrefs(u.id, change).then(function () { H.render(); H.toast(T('Saved')); }, function (e) { H.toast(e && e.message || T('Couldn’t save it. Please try again.')); });
  }

  /* ---------- Change: how often or where, a break, or stopping (Serve is where someone joins a new position) ----------
   * What happens – saved now, or a request – is only ever the Store's to say (servePlan, serveChange, takeBreak, endBreak, stopServing). */
  function record(positionId) { return mySkills().filter(function (k) { return k.positionId === positionId; })[0]; }
  function openRole(positionId) { return Serving.joinMode(pos(positionId)) === 'open'; }
  /** A record that still has the old word "break": how often they served was lost, so coming back means saying it again. */
  function oldBreak(k) { return RosterCore.freqAt(Object.assign({}, k, { pause: null }), '', day()) === 'break'; }
  /** My scheduled positions already published in a position (at one service, up to a day), which stay mine. */
  function published(positionId, slot, until) {
    return upcomingTurns().filter(function (a) {
      var s = service(a.serviceId);
      return a.positionId === positionId && a.status !== 'declined' && !RosterCore.isCancelled(s) && (!slot || Serving.slotOf(s) === slot) && (!until || s.date <= until);
    }).length;
  }
  function staysLine(n) {
    return TN('{n} scheduled position already published stays yours until you tap I can’t make it.', '{n} scheduled positions already published stay yours until you tap I can’t make it.', n);
  }
  function problem(words) { var er = document.getElementById('mo-err'); if (er) { er.textContent = words; er.hidden = false; } }
  function toastHow(how) {
    H.toast(how === 'saved' ? T('Saved. This starts now.') : how === 'both' ? T('What serves less is saved and starts now. The rest was sent to the church office.') : T('Sent to the church office'));
  }
  /** Run a Store job from a window: say what happened, or why not. then(r) after a change that was made or sent. */
  function run(button, job, then) {
    if (button) button.disabled = true;
    job.then(function (r) {
      if (r.how === 'same') { if (button) button.disabled = false; problem(T('That’s how you serve now.')); return; }
      H.closeModal(); H.render(); toastHow(r.how);
      if (then) then(r);
    }, function (e) {
      if (button) button.disabled = false;
      if (e && e.saved) H.render();
      if (e && e.message === 'view only') return;   // the app has already said why
      var words = T((e && e.message) || 'That didn’t work – please try again');
      if (document.getElementById('mo-err')) problem(words); else H.toast(words, true);
    });
  }
  function foot(primary) { return '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button>' + primary + '</div>'; }
  var ERR = '<p id="mo-err" class="note bad" hidden></p>';

  function changeWindow(positionId) {
    var k = record(positionId); if (!k || !pos(positionId)) return;
    var title = T('Change'), card = function (act, name, line) {
      return '<button class="btn choice" data-act="me:' + act + '" data-p="' + esc(positionId) + '"><b>' + name + '</b><span class="small muted">' + line + '</span></button>';
    };
    H.modal(H.dialogHead(title, posName(positionId)) + '<div class="dlg-body"><div class="choices">' +
      card('how', T('Change how often or where'), T('Your services, and how often you serve.')) +
      (oldBreak(k) ? '' : card('rest', T('Take a break'), T('For a few weeks, or until you say.'))) +
      card('stop', T('Stop serving here'), openRole(positionId) ? T('You can join again whenever you like.') : T('To serve here again you would need to ask to join.')) +
      '</div></div>' + foot(''), title);
  }

  /* ----- change how often or where ----- */
  var how = null;   // { pid, st (ServeChoice), note }
  function howWanted() {
    var k = record(how.pid), wanted = ServeChoice.value(how.st);
    if (oldBreak(k)) { wanted.pause = Object.assign({}, k.pause); delete wanted.pause['*']; }   // choosing how often ends the old "break"
    return wanted;
  }
  /** What the Store would do with what is chosen now, or null while something is still missing. */
  function howPlan() { return ServeChoice.problem(how.st) ? null : S.servePlan(how.pid, howWanted()); }
  /** The lines of what starts now and what goes to the church office. */
  function planLines(plan) {
    var pid = how.pid, out = '';
    if (plan.save) out += '<p class="sc-plan"><b>' + T('Starts now') + '</b><br>' + esc(choiceWords(pid, plan.save)) + '</p>';
    if (plan.ask.length) out += '<p class="sc-plan"><b>' + T('Sent to the church office first') + '</b><br>' + plan.ask.map(function (q) {
      var one = q.slot && q.slot !== 'any' ? slotName(q.slot) : q.slot ? onlyShared(pid, Object.assign({ positionId: pid }, howWanted())) : '';
      return esc(!q.slot ? choiceWords(pid, q) : one ? (q.frequency ? T('{how}, at {services}', { how: freqText(q.frequency), services: one }) : T('{service} too, at whichever service suits', { service: one }))
        : T('{how}, at whichever service suits', { how: freqText(q.frequency) }));
    }).join('<br>') + '</p>';
    return out;
  }
  function howAfter(plan) {
    var name = (pos(how.pid) || {}).name, sum = ServeChoice.summary(how.st, name);
    var html = '<p class="sc-sum">' + esc(sum) + '</p>';
    if (!plan) return html;
    if (plan.how === 'same') return html + '<p class="hint">' + T('That’s how you serve now.') + '</p>';
    if (plan.how === 'saved') html += '<p class="sc-next">' + T('This starts as soon as you tap Save.') + '</p>';
    else if (plan.how === 'sent') html += '<p class="sc-next">' + T('The church office will be asked first. You serve as before until they answer.') + '</p>';
    else html += planLines(plan);
    var n = published(how.pid);
    return html + (plan.save && n ? '<p class="hint">' + staysLine(n) + '</p>' : '');
  }
  function howButton(plan) { return !plan || plan.how === 'saved' || plan.how === 'same' ? T('Save') : plan.how === 'sent' ? T('Send') : T('Save and send'); }
  function howWindow() {
    var title = T('Change how often or where'), plan = howPlan();
    H.modal(H.dialogHead(title, posName(how.pid)) + '<div class="dlg-body sc-win"><div id="mo-choice">' + ServeChoice.html(how.st, 'me') + '</div>' +
      '<div id="mo-after" aria-live="polite">' + howAfter(plan) + '</div>' +
      '<label class="field" id="mo-note-f"' + (plan && plan.ask.length ? '' : ' hidden') + '>' + T('Anything you’d like to add?') + '<textarea id="mo-note" rows="2" maxlength="300" placeholder="' + esc(T('e.g. busy with exams until June')) + '">' + esc(how.note) + '</textarea>' +
      '<small>' + T('It goes with a request, and only the church office sees it.') + '</small></label>' + ERR + '</div>' +
      foot('<button class="btn main" id="mo-save" data-act="me:howsave">' + howButton(plan) + '</button>'), title);
  }
  function howRedraw() {
    var plan = howPlan(), b = document.getElementById('mo-save');
    document.getElementById('mo-after').innerHTML = howAfter(plan);
    document.getElementById('mo-note-f').hidden = !(plan && plan.ask.length);
    b.textContent = howButton(plan); document.getElementById('mo-err').hidden = true;
  }
  function howSend(button) { run(button, S.serveChange(how.pid, howWanted(), how.note)); }
  function howSave(button) {
    var why = ServeChoice.problem(how.st); if (why) return problem(why);
    var box = document.getElementById('mo-note'), plan = howPlan();
    how.note = box ? box.value.trim().slice(0, 300) : '';
    if (plan.how === 'same') return problem(T('That’s how you serve now.'));
    // Serving less where someone looks first can't be undone by the person: asked once, before it is saved
    if (!openRole(how.pid) && plan.save) {
      var title = T('Serve less?');
      H.modal(H.dialogHead(title, posName(how.pid)) + '<div class="dlg-body sc-win"><p>' + T('Going back to more often will need a yes from the church office.') + '</p>' + planLines(plan) + ERR + '</div>' +
        '<div class="dlg-foot"><button class="btn" data-act="me:howback">' + T('Back') + '</button><button class="btn main" data-act="me:howgo">' + howButton(plan) + '</button></div>', title);
      return;
    }
    howSend(button);
  }

  /* ----- take a break ----- */
  var rest = null;   // { pid, slot ('' = all of the position), len: 'say' | '4w' | '3m' | 'date', date }
  function addDays(d, n) { return new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10); }
  function addMonths(d, n) {
    var x = new Date(Date.parse(d + 'T12:00:00Z')), dd = x.getUTCDate(); x.setUTCDate(1); x.setUTCMonth(x.getUTCMonth() + n);
    x.setUTCDate(Math.min(dd, new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0)).getUTCDate()));
    return x.toISOString().slice(0, 10);
  }
  function restUntil() { return rest.len === '4w' ? addDays(day(), 28) : rest.len === '3m' ? addMonths(day(), 3) : rest.len === 'date' ? rest.date : ''; }
  function pick(data, on, text) {
    return '<button type="button" class="pchip' + (on ? ' on' : '') + '" aria-pressed="' + on + '" data-act="me:restpick" data-k="' + data[0] + '" data-v="' + esc(data[1]) + '">' + esc(text) + '</button>';
  }
  function restSay() {
    var n = published(rest.pid, rest.slot, restUntil());
    return T('Starts now.') + (n ? ' ' + staysLine(n) : '');
  }
  function restBody() {
    var k = record(rest.pid), name = (pos(rest.pid) || {}).name, served = Serving.choice(k, pos(rest.pid), S.settings(), day()).served;
    var html = '';
    if (served.length > 1) html += '<div class="sc-part"><span class="fl">' + T('From where?') + '</span><div class="pchips" role="group" aria-label="' + esc(T('From where?')) + '">' +
      pick(['slot', ''], !rest.slot, T('All of {position}', { position: name })) + served.map(function (id) { return pick(['slot', id], rest.slot === id, T('Just the {service} service', { service: slotName(id) })); }).join('') + '</div></div>';
    html += '<div class="sc-part"><span class="fl">' + T('For how long?') + '</span><div class="pchips" role="group" aria-label="' + esc(T('For how long?')) + '">' +
      pick(['len', '4w'], rest.len === '4w', T('4 weeks')) + pick(['len', '3m'], rest.len === '3m', T('3 months')) + pick(['len', 'say'], rest.len === 'say', T('Until I say')) + '</div>' +
      (rest.len === 'date' ? '<label class="field">' + T('Last day of the break') + '<input type="date" id="mo-until" min="' + day() + '" value="' + esc(rest.date) + '"></label>'
        : '<button type="button" class="link sc-link" data-act="me:restpick" data-k="len" data-v="date">' + T('Another date') + '</button>') + '</div>';
    return html + '<p class="sc-next" id="mo-say" aria-live="polite">' + esc(restSay()) + '</p>';
  }
  function restWindow(positionId) {
    rest = { pid: positionId, slot: '', len: 'say', date: '' };
    var title = T('Take a break');
    H.modal(H.dialogHead(title, posName(positionId)) + '<div class="dlg-body sc-win"><div id="mo-rest">' + restBody() + '</div>' + ERR + '</div>' +
      foot('<button class="btn main" data-act="me:restgo">' + title + '</button>'), title);
  }
  function restDraw() {
    document.getElementById('mo-rest').innerHTML = restBody(); document.getElementById('mo-err').hidden = true;
    var d = document.getElementById('mo-until');
    if (d) d.addEventListener('input', function () { rest.date = d.value; document.getElementById('mo-say').textContent = restSay(); });
  }
  /** Once, after a break: the other positions they serve in that aren't on a break. After a break from one service (slot), only the positions
   *  they serve in at that service. */
  function othersToRest(positionId, slot) {
    var td = day(), seen = {};
    return mySkills().filter(function (k) {
      if (k.positionId === positionId || seen[k.positionId]) return false; seen[k.positionId] = true;
      if (oldBreak(k) || RosterCore.onBreak(k, pos(k.positionId), td)) return false;
      return !slot || (Serving.choice(k, pos(k.positionId), S.settings(), td).served.indexOf(slot) >= 0 && RosterCore.freqAt(k, slot, td) !== 'break');
    }).map(function (k) { return k.positionId; });
  }
  var also = null;   // { pids, slot ('' = all of each position), until }
  function alsoWindow(positionId, slot, until) {
    var pids = othersToRest(positionId, slot); if (!pids.length) return;
    also = { pids: pids, slot: slot, until: until };
    var names = pids.map(function (id) { return pos(id).name; }).join(', ');
    var title = slot ? T('Take a break from {other} at the {service} service too?', { other: names, service: slotName(slot) }) : T('Take a break from all of {other} too?', { other: names });
    var n = pids.reduce(function (sum, id) { return sum + published(id, slot, until); }, 0);
    H.modal(H.dialogHead(title) + '<div class="dlg-body sc-win"><p>' + esc((until ? T('The same break, until {date}.', { date: fmtDay(until) }) : T('The same break, until you say.')) + (n ? ' ' + staysLine(n) : '')) + '</p>' + ERR + '</div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('No, thank you') + '</button><button class="btn main" data-act="me:restalso">' + T('Yes, take a break') + '</button></div>', title);
  }

  /* ----- stopping ----- */
  function stopWindow(positionId) {
    if (!record(positionId)) return;
    var title = T('Stop serving here?'), n = published(positionId);
    H.modal(H.dialogHead(title, posName(positionId)) + '<div class="dlg-body sc-win"><p>' +
      (n ? staysLine(n) + ' ' : '') + T('The church office is told.') + '</p><p class="hint">' +
      (openRole(positionId) ? T('You can join again whenever you like.') : T('To serve here again you would need to ask to join.')) + '</p>' + ERR + '</div>' +
      foot('<button class="btn main" data-act="me:stopgo" data-p="' + esc(positionId) + '">' + T('Stop serving here') + '</button>'), title);
  }

  /* ----- "I'm back" for a record with the old word "break" ----- */
  var back = null;   // { pid, f }
  function backBody() {
    var q = T('How often');
    return '<div class="sc-part"><span class="fl">' + q + '</span>' + ServeChoice.freqRow('me', back.f, '', q) + '</div>';
  }
  function backWindow(positionId) {
    back = { pid: positionId, f: Serving.JOIN_FREQ };
    var title = T('I’m back');
    H.modal(H.dialogHead(title, posName(positionId)) + '<div class="dlg-body sc-win"><div id="mo-back">' + backBody() + '</div>' +
      (openRole(positionId) ? '' : '<p class="sc-next">' + T('The church office will be asked first. Until they answer, you stay on a break.') + '</p>') + ERR + '</div>' +
      foot('<button class="btn main" data-act="me:backgo">' + title + '</button>'), title);
  }

  /* ---------- module ---------- */
  /** Appearance: each person's own colour and page pictures, kept on this device (like Light / Dark). Until they choose, they see the church's. */
  function renderThemes() {
    var st = S.settings() || {}, TP = window.ThemePicker, own = H.myColor() || H.myLook() || S.pref('mySeasons');
    return '<a class="crumb me-crumb" href="#/me">' + H.icon(H.ICON.back, 16) + T('Me') + '</a><div class="page-head me-head"><div><h1>' + esc(T('Appearance')) + '</h1><p class="lead">' + T('Choose your own colour and page pictures. Only you see them, on this device.') + '</p></div></div>' +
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
      myseasons: function (el) { S.pref('mySeasons', el.checked ? '' : 'off'); H.render(); H.toast(T('Saved')); },
      'mytheme-reset': function () { S.pref('myColor', ''); S.pref('myLook', ''); S.pref('mySeasons', ''); H.applyTheme(H.themeFor(S.settings())); H.render(); H.toast(T('Saved')); },
      change: function (el) { changeWindow(el.dataset.p); },
      how: function (el) { var k = record(el.dataset.p); if (!k) return; how = { pid: el.dataset.p, st: ServeChoice.start({ pos: pos(el.dataset.p), skill: k }), note: '' }; howWindow(); },
      choose: function (el) {
        if (el.closest('#mo-back')) { if (back) { back.f = el.dataset.v; document.getElementById('mo-back').innerHTML = backBody(); } return; }
        var box = document.getElementById('mo-choice'); if (!how || !box) return;
        ServeChoice.redraw(how.st, el, box, 'me'); howRedraw();
      },
      howsave: function (el) { if (how && record(how.pid)) howSave(el); },
      howback: function () { if (how && record(how.pid)) howWindow(); },
      howgo: function (el) { if (how && record(how.pid)) howSend(el); },
      rest: function (el) { if (record(el.dataset.p)) restWindow(el.dataset.p); },
      restpick: function (el) {
        var k = el.dataset.k, v = el.dataset.v; if (!rest || !record(rest.pid)) return;
        rest[k] = v; restDraw();
        var on = document.getElementById('mo-until') || [].filter.call(document.querySelectorAll('#mo-rest [data-k="' + k + '"]'), function (b) { return b.dataset.v === v; })[0];
        if (on) on.focus();
      },
      restgo: function (el) {
        if (!rest || !record(rest.pid)) return;
        var until = restUntil(), pid = rest.pid, slot = rest.slot;
        if (rest.len === 'date' && (!until || until < day())) return problem(T('Please choose a day from today on.'));
        run(el, S.takeBreak(pid, slot, until), function (r) { if (r.how === 'saved') alsoWindow(pid, slot, until); });
      },
      restalso: function (el) {
        if (!also) return;
        var list = also.pids, slot = also.slot, until = also.until;
        run(el, list.reduce(function (before, id) { return before.then(function () { return S.takeBreak(id, slot, until); }); }, Promise.resolve()).then(function () { return { how: 'saved' }; }));
      },
      stop: function (el) { stopWindow(el.dataset.p); },
      stopgo: function (el) { run(el, S.stopServing(el.dataset.p)); },
      back: function (el) {
        var pid = el.dataset.p, k = record(pid); if (!k) return;
        if (oldBreak(k)) return backWindow(pid);
        run(el, S.endBreak(pid, el.dataset.s === '*' ? '' : el.dataset.s));
      },
      backgo: function (el) { if (back && record(back.pid)) run(el, S.endBreak(back.pid, '', back.f)); },
      calendar: addToCalendar,
      yesall: function () {
        var list = cardTurns(); if (!list.length) return;
        list.forEach(function (a) { var c = JSON.parse(JSON.stringify(a)); c.status = 'accepted'; S.put('assignments', c, 'Accepted a serving turn'); });
        H.render(); H.toast(T('Thank you!'));
      },
      withdraw: function (el) {
        var o = S.get('serveOffers', el.dataset.id), waiting = !!o && o.status === 'waiting';   // not the OK that closes a "Not now"
        S.remove('serveOffers', el.dataset.id); H.closeModal(); H.render();
        if (waiting) H.toast(T('Your request is taken back.'));
      },
      stillyes: function (el) { var b = S.get('blockouts', el.dataset.id); if (b) S.pref(stillKey(b), H.today()); H.render(); H.toast(T('Saved')); },
      stillremove: function (el) { if (!H.confirmBtn(el, T('Tap again to remove'))) return; S.remove('blockouts', el.dataset.id, 'Removed away dates'); H.render(); },
      pushon: function (el) { PushUI.meActions.pushon(el); }, pushoff: function (el) { PushUI.meActions.pushoff(el); }, pushkind: function (el) { PushUI.meActions.pushkind(el); },
      remindemail: function (el) { remindSave({ email: el.dataset.v === 'on' }); },
      remindsms: function (el) { remindSave({ sms: el.dataset.v === 'on' }); }
    }
  });
})();
