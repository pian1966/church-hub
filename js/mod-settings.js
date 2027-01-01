/* Church & Trellis – Settings: church details, apps on/off, who has access, service times. */
(function () {
  'use strict';
  var H = Hub, esc = H.esc, S = Store, T = I18n.t, TN = I18n.tn;
  var TX = function (s) { return s; };   // a text kept in a list, translated where it is shown (the language test checks it)
  /** Settings → Apps: the parts that can be switched on or off – kept with who can see what, in js/access.js. */
  function mods() { return Access.apps(); }

  /** The number of people with an access level; point at it (or tap it) to see who they are. Long lists (e.g. "No access") stay a number. */
  function whoHas(ps, role) {
    if (!ps.length || ps.length > 40) return String(ps.length);
    ps = ps.slice().sort(function (a, b) { return (a.lastName + ' ' + a.firstName).localeCompare(b.lastName + ' ' + b.firstName); });
    return '<details class="who-has" data-role="' + role + '"><summary title="' + esc(ps.map(H.name).join(', ')) + '">' + ps.length + '</summary><div class="who-list">' +
      ps.map(function (p) { return '<a href="#/people/p/' + p.id + '">' + esc(H.name(p)) + '</a>'; }).join('') + '</div></details>';
  }

  var DAYS = [TX('Sunday'), TX('Monday'), TX('Tuesday'), TX('Wednesday'), TX('Thursday'), TX('Friday'), TX('Saturday')];
  /** The church's regular services: times and campuses/venues. Volunteers say which ones they serve at. */
  function renderSlots() {
    var sl = Serving.slots(S.settings()), used = {};
    S.list('skills').forEach(function (k) { (k.times || []).forEach(function (t) { used[t] = (used[t] || 0) + 1; }); });
    return '<section class="panel"><h2>' + T('Church Services and venues') + '</h2><p class="hint" style="margin-top:0">' + T('The church’s regular services. Volunteers say which of these they can serve at, and rostering keeps to it. Add another time, or another campus or venue, when the church starts one.') + '</p>' +
      '<div class="list">' + sl.map(function (x) {
        return '<div class="item"><span class="grow"><b>' + esc(x.label) + '</b><small>' + esc(T(DAYS[x.day || 0]) + ' ' + x.time + (x.venue ? ' · ' + x.venue : '')) + (used[x.id] ? ' · ' + TN('{n} volunteer place', '{n} volunteer places', used[x.id]) : '') + '</small></span>' +
          (sl.length > 1 ? '<button class="icon-btn ghost" data-act="settings:delslot" data-id="' + esc(x.id) + '" aria-label="' + esc(T('Remove {name}', { name: x.label })) + '">' + H.icon(H.ICON.trash, 18) + '</button>' : '') + '</div>';
      }).join('') + '</div>' +
      '<div class="two" style="margin-top:12px"><label class="field">' + T('Day') + '<select id="sl-day">' + DAYS.map(function (d, i) { return '<option value="' + i + '">' + esc(T(d)) + '</option>'; }).join('') + '</select></label>' +
      '<label class="field req">' + T('Time') + '<input id="sl-time" type="time" value="09:30"></label></div>' +
      '<div class="two"><label class="field req">' + T('Name') + '<input id="sl-label" placeholder="' + esc(T('e.g. 9:30am, or Youth service')) + '"></label><label class="field">' + T('Campus or venue') + '<input id="sl-venue" placeholder="' + esc(T('Leave empty for the church itself')) + '"></label></div>' +
      '<button class="btn small soft" data-act="settings:addslot">' + H.icon(H.ICON.plus, 16) + T('Add a service') + '</button></section>';
  }

  /** Pastors see only counts of who can't make it, never the reason – unless they are chosen here (Andy, 28 Dec 2026: allowed, but
   *  only an Administrator may add one, is told first, and the list says so beside their name). A Pastor with the "settings" tick adds
   *  no Pastor, themselves included. The database refuses it too (firestore.rules, settings: hearersOk). */
  function isPastor(p) { return !!p && p.appRole === 'pastor'; }
  function mayHear(p) { return !isPastor(p) || H.can('*'); }
  /** Who hears when a volunteer can't make a turn (a message in Messages): Administrators and Roster coordinators always,
   *  plus the people chosen here – e.g. the church secretary – without giving them the right to change the rosters. */
  function renderRosterTeam(st) {
    var always = S.find('people', function (p) { return (p.appRole === 'admin' || p.appRole === 'rosters') && p.active !== false && !p.binnedAt && !p.mergedInto; })
      .sort(function (a, b) { return H.name(a).localeCompare(H.name(b)); });
    var extra = (st.rosterExtra || []).slice(), finder = window.CareUI && CareUI.finder;
    var row = function (p, id) {
      var name = p ? H.name(p) : T('Someone');
      return '<div class="item">' + (p ? H.avatar(p, 32) : '') + '<span class="grow"><b>' + esc(name) + '</b>' + (id ? (isPastor(p) ? '<small>' + T('Pastor – can read the reasons people give') + '</small>' : '') : '<small>' + esc(H.roleLabel(p.appRole)) + '</small>') + '</span>' +
        (id ? '<button class="icon-btn ghost" data-act="settings:rtout" data-id="' + esc(id) + '" aria-label="' + esc(T('Take {name} out', { name: name })) + '" title="' + esc(T('Delete')) + '">' + H.icon(H.ICON.x, 16) + '</button>' : '') + '</div>';
    };
    var pick = S.find('people', function (p) { return p.active !== false && p.familyRole !== 'child' && !p.binnedAt && !p.mergedInto && p.appRole !== 'admin' && p.appRole !== 'rosters' && extra.indexOf(p.id) < 0 && mayHear(p); });
    return '<section class="panel" id="st-rteam"><h2>' + T('Who hears about roster replies') + '</h2>' +
      '<p class="hint" style="margin-top:0">' + T('When someone is put on the roster, they get a message in Messages. When they say they can’t make it, these people get a message. Administrators and Roster coordinators always do; add others, such as the church secretary.') + ' ' + T('Those you add can also set service dates (Rosters → Dates).') + '</p>' +
      '<div class="list">' + always.map(function (p) { return row(p, ''); }).join('') + extra.map(function (id) { return row(S.get('people', id), id); }).join('') + '</div>' +
      (finder ? '<div style="margin-top:10px">' + finder('st-rteam', pick, 'settings:rtadd', {}, null, T('Add someone: type part of their name')) + '</div>' : '') +
      (H.can('*') ? '' : '<p class="hint">' + T('Only an Administrator can add a Pastor here.') + '</p>') + '</section>';
  }

  /** Whether volunteers see who else is serving at their services (Me → Serving): names and positions only (settings.crewView). */
  function renderCrewView(st) {
    return '<section class="panel" id="st-crew"><h2>' + T('Who’s serving with you') + '</h2>' +
      '<label class="check"><input type="checkbox" id="st-crewview" data-act="settings:crewview"' + (st.crewView !== false ? ' checked' : '') + '><span><b>' + T('Volunteers see who else is serving at their services') + '</b><br>' +
      '<span class="muted small">' + T('Names and jobs only, under each of their scheduled positions on Me → Serving – like the printed roster. No contact details.') + '</span></span></label></section>';
  }

  /** The dated services (adding, changing, cancelling) live under Rosters → Service dates; only a pointer stays here. */
  function renderDatesPointer() {
    if (!H.isOn('rosters')) return '';
    return '<section class="panel" id="st-dates"><h2>' + T('Service dates') + '</h2><p class="hint" style="margin-top:0">' + T('Upcoming Sundays and special services are added, changed and cancelled under Rosters → Dates.') + '</p>' +
      '<a class="btn soft" href="#/rosters/dates">' + T('Open Service dates') + '</a></section>';
  }
  /** Settings is a set of pages, one per topic, with the list of topics (and a search) down the left – on phones a strip
   *  across the top. Each: [id, title, short description, group, icon, extra words the search finds it by]. */
  var GROUPS = [['church', TX('Church')], ['features', TX('Features')], ['access', TX('People and access')], ['comms', TX('Communication')]];
  var SECTIONS = [
    ['general', TX('General'), TX('Name and country'), 'church', 'M3 21h18M5 21V8l7-5 7 5v13M10 21v-6h4v6', 'church name country address province state county privacy law'],
    ['colours', TX('Appearance'), TX('The church’s colour and page pictures'), 'church', 'M12 3a9 9 0 1 0 0 18c1.1 0 1.5-.8 1.5-1.5 0-.9-.7-1.2-.7-2 0-.8.7-1.5 1.5-1.5H17a4 4 0 0 0 4-4c0-5-4-9-9-9zM7.5 11h.01M10 7.5h.01M14 7.5h.01', 'appearance themes theme colour colours color pictures page pictures watercolour line art plain brand logo cross buttons'],
    ['terminology', TX('Terminology (Church Words)'), TX('The words your church uses'), 'church', 'M4 7V5h16v2M9 19h6M12 5v14', 'words wording terms names music worship praise leader'],
    ['apps', TX('Apps'), TX('Switch parts of Church & Trellis on or off'), 'features', 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z', 'modules switch on off people rosters leave care groups messages privacy import translations ai gemini artificial intelligence ask photo handwriting sign-up sheet visitor cards'],
    ['services', TX('Church Services'), TX('Service times, venues and rosters'), 'features', 'M3 5h18v16H3zM3 10h18M8 3v4M16 3v4', 'service services times venue campus roster special good friday christmas easter weekly'],
    ['application', TX('Membership application'), TX('What it takes and the documents to read'), 'features', 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h5', 'partner partnership membership member application form declaration constitution statement of faith denomination affiliation loyalty links documents'],
    // Who can see what, attendees and what Pastors can do are one page (asked for 19 Nov 2026): the old addresses still open it
    ['access', TX('Access and roles'), TX('Who can see what, and what each kind of person can do'), 'access', 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', 'who can see what access roles see contact details directory care groups consent level basic church partner roster children attendee attendees attender visitor newcomer names reply write messages office pastor pastors senior rector assistant minister abilities permissions keepers librarians leaders view as designated jobs children’s minister childrens minister church secretary under 18'],
    ['reminders', TX('Reminders'), TX('Roster and pastoral care reminders by Messages, email and SMS'), 'comms', 'M6 16V11a6 6 0 1 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0', 'reminders reminder roster nudge sms text email gmail bulksms quiet hours days before good friday messages monthly limit pastoral care visits notifications phones push key'],
    ['visits', TX('Pastoral care'), TX('How often people are visited, the team and the concern contacts'), 'features', 'M12 20S3 14 3 8.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 9 1.5C21 14 12 20 12 20z', 'pastoral care visits visiting care list concern contacts communion safeguarding prayer team load'],
    ['emails', TX('Templates'), TX('Certificate, membership form, letters, notices and emails'), 'comms', 'M3 5h18v14H3zM3 6l9 7 9-7', 'email emails template templates certificate declaration loyalty renewal letter weekly notices badge birthday anniversary welcome newcomer gmail signed sign off']
  ];
  /** The Senior Pastor (Rector) without the "settings" tick: only what attendees may do and the membership application. */
  var RECTOR_SECTIONS = ['access', 'application'];
  /** The addresses the three pages had before they became one, and the panel each now opens at. */
  var MERGED = { attendees: 'st-att', pastors: 'pastor-can' };
  function limited() { return !H.can('*') && !H.can('settings.manage'); }
  /** Reminders (Settings → Reminders): the roster team (Administrators, Roster coordinators), whether or not they may change the rest of Settings. */
  function remindOk() { return H.isOn('rosters') && H.can('rosters.reminders'); }
  /** Pastoral care reminders by email (careRemindOn; robot/care-reminders.js): whoever may change Pastoral care's settings (the rules agree). */
  function careRemindOk() { return H.isOn('visits') && H.can('visits.settings'); }
  function visitsOk() { return H.isOn('visits') && H.can('visits.settings') && window.VisitsSettings; }
  function shown() { return SECTIONS.filter(function (x) { return x[0] === 'reminders' ? remindOk() || careRemindOk() || !!(window.PushUI && PushUI.admin()) : x[0] === 'visits' ? visitsOk() : !limited() || (H.isRector() && RECTOR_SECTIONS.indexOf(x[0]) >= 0); }); }
  function sectionOf(id) { var all = shown(); if (MERGED[id]) id = 'access'; return all.filter(function (x) { return x[0] === id; })[0] || all[0]; }
  /** Settings → Attendees: what people on Basic access who aren't Church Partners (or staff) may see and do (settings.attendeeCan). */
  var ATTENDEE_ROWS = Access.ATTENDEE_ROWS;   // js/access.js
  /** "See the Community board" is offered only while the Community board is switched on in Settings → Apps. */
  function attRowShown(r) { return r[0] !== 'board' || H.isOn('board'); }
  /** How many notices are on the board now (live or sorted) – what attendees would start to read. */
  function boardNotices() { return S.list('board').filter(function (x) { return x.status === 'live' || x.status === 'done'; }).length; }
  function renderAttendees(st) {
    var on = Msg.attendeeCan(st), ppl = S.find('people', function (p) { return p.active !== false && p.familyRole !== 'child' && (p.appRole || 'member') === 'member' && !!p.email; });
    var att = ppl.filter(function (p) { return !Msg.partnerLevel(p); }).length, par = ppl.length - att;
    return '<section class="panel" id="st-att" data-noauto><h2>' + T('Attendees') + '</h2>' +
      '<p class="hint" style="margin-top:0">' + esc(T('People on Basic access who aren’t Church Partners or staff – usually people who come to church and have the app. Church Partners on Basic access get {access} automatically: they see the church directory and can reply to messages.', { access: H.partnerAccess() })) + '</p>' +
      (S.find('people', function () { return true; }).some(function (p) { return p.appRole; }) ? '<p class="hint">' + esc(T('Now: {a} attendees and {p} Church Partners on Basic access who can sign in.', { a: att, p: par })) + '</p>' : '') +
      '<div class="set-rows">' + ATTENDEE_ROWS.filter(attRowShown).map(function (r) {
        return '<label class="set-row"><span class="set-l"><b>' + esc(T(r[1])) + '</b><small>' + esc(T(r[2])) + '</small></span><span class="set-c sw"><input type="checkbox" role="switch" class="st-att" value="' + r[0] + '"' + (on.indexOf(r[0]) >= 0 ? ' checked' : '') + ' aria-label="' + esc(T(r[1])) + '"></span></label>';
      }).join('') + '</div>' +
      '<p class="hint">' + T('Everyone always sees their own details, the rosters they are on and the messages sent to them.') + '</p>' +
      '<p class="hint">' + T('Whatever is ticked here, attendees can always write to the librarians, tell the church office when they can’t make a service they are scheduled for, and apply to become a Church Partner.') + '</p>' +
      '<button class="btn soft" data-act="settings:attendees">' + T('Save') + '</button></section>';
  }
  var SEARCH_ICON = 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4';
  /** What the search looks through for one section: its name and line, in English and in the person's language, and its extra words. */
  function searchWords(x) { return [x[1], x[2], T(x[1]), T(x[2]), x[5]].join(' ').toLowerCase(); }
  /** The list of topics: grouped, with a search box that narrows it as you type (Enter opens the first one). */
  function setNav(a) {
    return '<nav class="set-nav" aria-label="' + esc(T('Settings')) + '"><label class="set-q"><span class="sr">' + T('Search settings') + '</span>' + H.icon(SEARCH_ICON, 16) +
      '<input id="set-q" type="search" autocomplete="off" placeholder="' + esc(T('Search settings')) + '"></label>' +
      GROUPS.map(function (g) {
        var mine = shown().filter(function (x) { return x[3] === g[0]; }); if (!mine.length) return '';
        return '<div class="set-grp"><p class="set-gl">' + esc(T(g[1])) + '</p>' + mine.map(function (x) {
          var k = searchWords(x);
          return '<a href="#/settings/' + x[0] + '" class="set-link' + (x[0] === a ? ' on' : '') + '"' + (x[0] === a ? ' aria-current="page"' : '') + ' data-k="' + esc(k) + '">' + H.icon(x[4], 18) + '<span>' + esc(T(x[1])) + '</span></a>';
        }).join('') + '</div>';
      }).join('') + '<p class="set-none muted small" hidden>' + T('No settings match that.') + '</p></nav>';
  }
  /** A phone (700px and under) at #/settings: only this list of the sections, as docs/DESIGN-SYSTEM.md "A list of sections" says.
   *  It is in the page beside the topic list and General, and css/hub.css shows the one or the other by the window's width, so that
   *  turning the phone draws nothing again and nothing typed is lost. Each section keeps one of the theme colours, in order. */
  function setList() {
    var mine = shown(), order = [];
    GROUPS.forEach(function (g) { order = order.concat(SECTIONS.filter(function (x) { return x[3] === g[0]; })); });
    return '<div class="set-phone"><label class="set-q"><span class="sr">' + T('Search settings') + '</span>' + H.icon(SEARCH_ICON, 16) +
      '<input type="search" autocomplete="off" placeholder="' + esc(T('Search settings')) + '"></label>' +
      GROUPS.map(function (g) {
        var here = mine.filter(function (x) { return x[3] === g[0]; }); if (!here.length) return '';
        return '<div class="set-grp"><p class="sec-gl">' + esc(T(g[1])) + '</p><div class="list sections">' + here.map(function (x) {
          return '<a class="item" href="#/settings/' + x[0] + '" data-k="' + esc(searchWords(x)) + '"><span class="sec-ico" style="--c:' + H.THEMES[order.indexOf(x) % H.THEMES.length].accent + '">' + H.icon(x[4], 20) + '</span>' +
            '<span class="grow"><b>' + esc(T(x[1])) + '</b><small>' + esc(T(x[2])) + '</small></span><svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></a>';
        }).join('') + '</div></div>';
      }).join('') + '<p class="set-none muted small" hidden>' + T('No settings match that.') + '</p></div>';
  }
  /** One topic's page: the topic list, then its title, what it's for, and its panels. A topic with one panel shows the
   *  title once (the panel's own heading is dropped). home: the address names no topic, so a phone shows the list instead. */
  function layout(a, body, home) {
    var x = sectionOf(a), one = (body.match(/<section class="panel/g) || []).length === 1;
    if (one) body = body.replace(/<h2>[\s\S]*?<\/h2>/, '');
    return '<div class="set-page' + (home ? ' set-home' : '') + '">' + (home ? '' : '<a class="crumb set-back" href="#/settings">' + H.icon(H.ICON.back, 16) + T('Settings') + '</a>') +
      '<div class="page-head"><div><h1>' + T('Settings') + '</h1></div></div>' +
      (home ? setList() : '') +
      '<div class="set-wrap">' + setNav(x[0]) + '<div class="set-main" id="set-' + x[0] + '"><header class="set-head"><h2>' + esc(T(x[1])) + '</h2><p>' + esc(T(x[2])) + '</p></header>' + body + '</div></div></div>';
  }
  if (typeof document !== 'undefined') {
    // the search of either list: the topics down the left (.set-link) or the phone's sections (.item)
    var listOf = function (el) { return el && el.matches && el.matches('.set-q input') ? el.closest('.set-nav, .set-phone') : null; };
    document.addEventListener('input', function (ev) {
      var list = listOf(ev.target);
      if (!list) {
        // something typed on General at #/settings: from now on that is the page open, so a phone turned upright keeps it in sight
        var home = ev.target && ev.target.closest && ev.target.closest('.set-home .set-main');
        if (home) { home.closest('.set-home').classList.remove('set-home'); history.replaceState(null, '', '#/settings/general'); }
        return;
      }
      var q = ev.target.value.trim().toLowerCase().split(/\s+/).filter(Boolean), any = false;
      [].forEach.call(list.querySelectorAll('.set-grp'), function (g) {
        var shown = 0;
        [].forEach.call(g.querySelectorAll('[data-k]'), function (l) { var k = l.dataset.k, hit = q.every(function (w) { return k.indexOf(w) >= 0; }); l.hidden = !hit; if (hit) shown++; });
        g.hidden = !shown; if (shown) any = true;
      });
      var none = list.querySelector('.set-none'); if (none) none.hidden = any;
    });
    document.addEventListener('keydown', function (ev) {
      var list = ev.key === 'Enter' && listOf(ev.target); if (!list) return;
      var first = list.querySelector('[data-k]:not([hidden])'); if (first) { ev.preventDefault(); location.hash = first.getAttribute('href'); }
    });
  }
  /** Terminology (Church Words): a ready-made set for the kind of church, and any word renamed (js/wording.js). Full-width page. */
  /** The ministry roles of the church's tradition (moved here from "What Pastors can do": they are words, not access). */
  function rolesPanel(st) {
    var roles = Wording.ministerRoles((st.wording || {}).set), on = Array.isArray(st.ministerRoles) ? st.ministerRoles : roles.map(function (r) { return r.id; });
    return '<section class="panel" id="minister-roles"><h2>' + T('Ministry roles the church uses') + '</h2><p class="hint" style="margin-top:0">' +
      T('These role names are suggested for the selected church tradition. They do not give app access; set access separately.') + '</p>' +
      '<div class="pc-list">' + roles.map(function (r) {
        return '<label class="check"><input type="checkbox" class="st-minister-role" value="' + esc(r.id) + '"' + (on.indexOf(r.id) >= 0 ? ' checked' : '') + '><span>' + esc(T(r.name)) + '</span></label>';
      }).join('') + '</div><button class="btn small soft" data-autosave data-act="settings:ministerroles">' + T('Save') + '</button></section>';
  }
  function renderTerminology(st) {
    var w = st.wording || {}, cur = Wording.SETS[w.set] ? w.set : 'general', words = Wording.words(st);
    return '<section class="panel" data-own-words><h2>' + T('Terminology (Church Words)') + '</h2><p class="hint" style="margin-top:0">' + T('The words your church uses for people and roles.') + ' ' +
      T('The screens change (in English – the other languages keep their own words); everyone’s records stay as they are.') + '</p>' +
      '<div class="two"><label class="field">' + T('Kind of church') + '<select id="wd-set">' + Object.keys(Wording.SETS).map(function (k) { return '<option value="' + k + '"' + (k === cur ? ' selected' : '') + '>' + esc(Wording.SETS[k].name) + '</option>'; }).join('') + '</select><small>' + T('Choosing one fills in its words below; you can still change any of them.') + '</small></label>' +
      '<label class="field">' + T('Music in services is called') + '<select id="wd-music"><option value="">–</option>' + Object.keys(Wording.MUSIC).map(function (k) {
        return '<option value="' + k + '"' + (Wording.MUSIC[k].worship[0] === words.worship[0] && Wording.MUSIC[k].worshipTeam[0] === words.worshipTeam[0] && Wording.MUSIC[k].worshipLeader[0] === words.worshipLeader[0] ? ' selected' : '') + '>' + esc(k + ' / ' + Wording.MUSIC[k].worshipTeam[0] + ' / ' + Wording.MUSIC[k].worshipLeader[0]) + '</option>';
      }).join('') + '</select><small>' + T('Fills in the three words below; you can still change each one.') + '</small></label></div>' +
      '<div class="two"><label class="field">' + T('The church’s meetings are called') + '<select id="wd-service">' + Object.keys(Wording.SERVICE).map(function (k) {
        return '<option value="' + k + '"' + (Wording.SERVICE[k][0] === words.service[0] ? ' selected' : '') + '>' + esc('Church ' + Wording.SERVICE[k][1]) + '</option>'; }).join('') +
        (Wording.SERVICE[words.service[0]] ? '' : '<option value="" selected>' + esc('Church ' + words.service[1]) + '</option>') + '</select><small>' + T('For example “Church Services” in Settings, and “a service” on the rosters.') + '</small></label></div>' +
      '<div class="table-wrap"><table class="simple stack-phone"><thead><tr><th>' + T('Church & Trellis says') + '</th><th>' + T('Your word') + '</th><th>' + T('More than one') + '</th></tr></thead><tbody>' +
      Wording.TERMS.map(function (t) {
        var adminChoice = t[0] === 'admin' ? '<select class="wd-admin-preset" aria-label="' + esc(T('Administrator title')) + '">' +
          [['Administrator', 'Administrator'], ['Church Administrator', 'Church Administrator'], ['Operations Manager', 'Operations Manager'], ['Secretary', 'Secretary'], ['', 'Custom wording']].map(function (x) {
            return '<option value="' + esc(x[0]) + '"' + ((x[0] === words.admin[0] || (!x[0] && words.admin[0] !== 'Administrator' && words.admin[0] !== 'Church Administrator' && words.admin[0] !== 'Operations Manager' && words.admin[0] !== 'Secretary')) ? ' selected' : '') + '>' + esc(T(x[1])) + '</option>';
          }).join('') + '</select>' : '';
        return '<tr><td><b>' + esc(t[1][0]) + '</b><br><span class="muted small">' + esc(T(t[2])) + '</span></td>' +
          '<td data-label="' + esc(T('Your word')) + '">' + adminChoice + '<input class="wd-1" data-k="' + t[0] + '" value="' + esc(words[t[0]][0]) + '" aria-label="' + esc(T('Your word for {word}', { word: t[1][0] })) + '"></td>' +
          '<td data-label="' + esc(T('More than one')) + '"><input class="wd-2" data-k="' + t[0] + '" value="' + esc(words[t[0]][1]) + '" aria-label="' + esc(T('Your word for {word}', { word: t[1][1] })) + '"></td></tr>';
      }).join('') + '</tbody></table></div><button class="btn small soft" data-autosave data-act="settings:savewords">' + T('Save wording') + '</button></section>' + rolesPanel(st);
  }
  /* ---------- Settings → Templates: the certificate, the membership form, the renewal letter and the weekly notices ----------
   * Each is a card with its own window; the emails below them are as they were. The certificate, renewal letter and notices are
   * kept in settings.templates (their defaults in js/people/apply.js, PeopleParts.templateOf), the form's words in settings.partnerApp. */
  function maySaveTemplates() { return H.can('*') || H.can('settings.manage'); }
  function tplCard(id, title, say, body) {
    return '<section class="panel" id="tpl-' + id + '"><h2>' + esc(title) + '</h2><p class="hint" style="margin-top:0">' + esc(say) + '</p>' + body + '</section>';
  }
  function tplEdit(kind) { return '<button class="btn small soft" data-act="settings:tpl" data-k="' + kind + '">' + T('Change the wording') + '</button>'; }
  function renderTemplates() {
    var P = window.PeopleParts; if (!P || !P.templateOf) return '';
    var st = S.settings() || {}, own = function (x) { return '<p data-own-words>' + x + '</p>'; };
    var cert = P.templateOf('certificate'), ren = P.templateOf('renewal'), news = P.templateOf('notices');
    var html = tplCard('certificate', T('Certificate of membership'), T('Printed for a new member, with their name and the date they were accepted.'), own('<b>' + esc(cert.heading) + '</b>') + tplEdit('certificate'));
    if (H.can('*')) {
      var pa = st.partnerApp || {};
      html += tplCard('form', T('Membership form'), T('The declaration and the declaration of loyalty that people agree to when they apply.'),
        '<p><span class="tag grey">' + (pa.loyalty ? T('With a declaration of loyalty') : T('No declaration of loyalty')) + '</span></p><div class="btns">' + tplEdit('form') +
        '<button class="btn small quiet" data-ic="" data-act="settings:tplgo" data-to="ap-req">' + T('What it takes') + '</button>' +
        '<button class="btn small quiet" data-ic="" data-act="settings:tplgo" data-to="ap-docs">' + T('Documents to read') + '</button></div>');
    }
    html += tplCard('renewal', T('Membership renewal letter'), T('The yearly letter asking members to renew.'), own('<b>' + esc(ren.subject) + '</b>') + tplEdit('renewal'));
    html += tplCard('notices', T('Weekly notices'), T('The title, headings and words that stay the same each week.'),
      '<p data-own-words>' + news.headings.map(function (h) { return '<span class="tag grey">' + esc(h) + '</span> '; }).join('') + '</p>' + tplEdit('notices'));
    if (H.can('*') && H.isOn('people')) html += tplCard('badges', T('Name badges'), T('The size of each badge and how they sit on the page.'), '<a class="btn small soft" href="#/people/badges/layout">' + T('Badge layout') + '</a>');
    return html;
  }
  function formatBox(id, label, value, rows, max, hint) {
    var words = { bar: T('Formatting'), b: T('Bold'), i: T('Italic'), h: T('Heading'), ul: T('Bulleted list'), ol: T('Numbered list') };
    return '<div class="field"><label for="' + id + '">' + esc(label) + '</label>' + RichText.tools(id, words, ['b', 'i', 'h', 'ul', 'ol']) +
      '<textarea id="' + id + '" rows="' + rows + '" maxlength="' + max + '" data-own-words>' + esc(value) + '</textarea>' + (hint ? '<small>' + esc(hint) + '</small>' : '') + '</div>';
  }
  function textBox(id, label, value, max, hint) {
    return '<label class="field">' + esc(label) + '<input id="' + id + '" maxlength="' + max + '" value="' + esc(value) + '" data-own-words>' + (hint ? '<small>' + esc(hint) + '</small>' : '') + '</label>';
  }
  function tplWindow(kind, title, body) {
    H.modal(H.dialogHead(title) + '<div class="dlg-body">' + body + '<p id="tpl-err" class="note bad" role="alert" hidden></p></div>' +
      '<div class="dlg-foot"><button class="btn quiet" data-act="hub:close">' + T('Cancel') + '</button><button class="btn main" data-act="settings:tplsave" data-k="' + kind + '">' + T('Save') + '</button></div>', title, kind === 'certificate');
  }
  /** What the certificate window holds now (saved or not), for the preview and for Save. */
  function certTyped() {
    var v = function (id) { return document.getElementById(id).value.trim(); };
    return { heading: v('tpl-heading'), text: v('tpl-text'), signatures: [v('tpl-sig0'), v('tpl-sig1'), v('tpl-sig2')] };
  }
  function openTemplate(kind) {
    var P = window.PeopleParts;
    if (kind === 'form') {
      var pa = (S.settings() || {}).partnerApp || {};
      tplWindow(kind, T('Membership form'),
        '<p class="hint" style="margin-top:0">' + T('{church} becomes your church’s name.') + '</p><div class="btns" style="margin-bottom:8px"><button type="button" class="btn small" data-act="settings:tpldecl" data-k="general">' + T('General wording') + '</button>' +
        '<button type="button" class="btn small" data-act="settings:tpldecl" data-k="reach">REACH South Africa</button></div>' +
        '<label class="field">' + T('Declaration on the form') + '<textarea id="tpl-decl" rows="7" maxlength="3000" data-own-words>' + esc(pa.declaration || P.DECL.general) + '</textarea></label>' +
        '<label class="field">' + T('Declaration of loyalty') + '<textarea id="tpl-loyalty" rows="4" maxlength="3000" data-own-words>' + esc(pa.loyalty || '') + '</textarea><small>' + T('Leave it empty if your church does not ask for one.') + '</small></label>');
      return;
    }
    var t = P.templateOf(kind);
    if (kind === 'certificate') {
      tplWindow(kind, T('Certificate of membership'), textBox('tpl-heading', T('Heading'), t.heading, 120) +
        formatBox('tpl-text', T('Wording'), t.text, 6, 2000, T('{name}, {date} and {church} are filled in for each person.')) +
        [0, 1, 2].map(function (i) { return textBox('tpl-sig' + i, T('Signature line {n}', { n: i + 1 }), t.signatures[i] || '', 80); }).join('') +
        '<div class="field"><span>' + T('Preview') + '</span><div class="cert-prev" id="tpl-prev"></div></div>');
      var draw = function () { var box = document.getElementById('tpl-prev'); if (box) box.innerHTML = P.certificateHtml('Sam Example', H.today(), certTyped()); };
      draw();
      ['tpl-heading', 'tpl-text', 'tpl-sig0', 'tpl-sig1', 'tpl-sig2'].forEach(function (id) { document.getElementById(id).addEventListener('input', H.pause(draw, 200)); });
    } else if (kind === 'renewal') {
      tplWindow(kind, T('Membership renewal letter'), textBox('tpl-subject', T('Subject'), t.subject, 200) +
        formatBox('tpl-text', T('Letter'), t.text, 10, 3000, T('{firstName}, {year} and {church} are filled in for each person.')));
    } else if (kind === 'notices') {
      tplWindow(kind, T('Weekly notices'), textBox('tpl-title', T('Title'), t.title, 200, T('{date} becomes the date of the notices.')) +
        formatBox('tpl-above', T('Words above'), t.above, 4, 2000) +
        '<label class="field">' + T('Headings, one on each line') + '<textarea id="tpl-headings" rows="5" maxlength="800" data-own-words>' + esc(t.headings.join('\n')) + '</textarea></label>' +
        formatBox('tpl-below', T('Words below'), t.below, 4, 2000));
    }
  }
  function saveTemplate(kind) {
    var st = S.settings() || {}, v = function (id) { return document.getElementById(id).value.replace(/\r\n?/g, '\n').trim(); };
    var bad = function (m) { var e = document.getElementById('tpl-err'); e.textContent = m; e.hidden = false; };
    if (kind === 'form') {
      if (!H.can('*')) return;
      S.setSettings({ partnerApp: Object.assign({}, st.partnerApp, { declaration: v('tpl-decl'), loyalty: v('tpl-loyalty') }) }, 'Partnership applications: changed the declarations');
    } else {
      if (!maySaveTemplates()) return;
      var t;
      if (kind === 'certificate') {
        t = certTyped();
        if (!t.heading || !t.text) return bad(T('Please give a heading and the wording.'));
      } else if (kind === 'renewal') {
        t = { subject: v('tpl-subject'), text: v('tpl-text') };
        if (!t.subject || !t.text) return bad(T('Please give a subject and the letter.'));
      } else if (kind === 'notices') {
        t = { title: v('tpl-title'), above: v('tpl-above'), headings: v('tpl-headings').split('\n').map(function (h) { return h.trim().slice(0, 80); }).filter(Boolean).slice(0, 12), below: v('tpl-below') };
        if (!t.title || !t.headings.length) return bad(T('Please give a title and at least one heading.'));
      } else return;
      var all = Object.assign({}, st.templates); all[kind] = t;
      S.setSettings({ templates: all }, 'Changed a template: ' + { certificate: 'certificate of membership', renewal: 'membership renewal letter', notices: 'weekly notices' }[kind]);
    }
    H.closeModal(); H.render(); H.toast(T('Saved'));
  }
  /** Email templates for anniversaries, birthdays, death days of spouses, and welcome messages. */
  /** The choice of how to open emails: the email program (church address) or Gmail in the browser. */
  function methodSelect(id, cur, st) {
    return '<select id="' + id + '"><option value="mail"' + (cur !== 'gmail' ? ' selected' : '') + '>' + esc(T('Your email program ({email})', { email: st.emailOffice || '–' })) + '</option>' +
      '<option value="gmail"' + (cur === 'gmail' ? ' selected' : '') + '>' + esc(T('Gmail in the browser ({email})', { email: st.emailGmail || '–' })) + '</option></select>';
  }
  function renderEmailTemplates(st) {
    var E = window.Emails || (typeof require !== 'undefined' ? require('./emails.js') : null);
    var templates = E ? E.getTemplates(st) : {};
    var curMethod = E ? E.getMethod(st) : 'mail';
    var keys = ['birthday', 'anniversary', 'spouseDeath', 'welcomeFirst', 'welcomeThreeWeeks'];
    var hints = {
      birthday: TX('Sent on a member’s birthday. Placeholders: {firstName}, {lastName}, {fullName}, {churchName}, {yearsText}.'),
      anniversary: TX('Sent on a wedding anniversary. Placeholders: {firstName}, {lastName}, {fullName}, {churchName}, {yearsText}.'),
      spouseDeath: TX('Sent on the death day of a spouse. Placeholders: {firstName}, {lastName}, {fullName}, {spouseName}, {churchName}, {yearsText}.'),
      welcomeFirst: TX('Sent to a newcomer on their first visit. Placeholders: {firstName}, {lastName}, {fullName}, {churchName}.'),
      welcomeThreeWeeks: TX('Sent to a newcomer 3 weeks after their first visit. Placeholders: {firstName}, {lastName}, {fullName}, {churchName}.')
    };

    return renderTemplates() + '<div data-autoscope><h3 class="band-head set-band">' + T('Birthday, anniversary and welcome emails') + '</h3>' +
      '<p class="hint set-lead">' + T('Editable email templates for birthdays, anniversaries, late spouse remembrance, and newcomer welcome messages.') + '</p>' +
      '<section class="panel"><h2>' + T('Sending email') + '</h2>' +
      '<p class="hint" style="margin-top:0">' + T('Choose how Church & Trellis opens emails to send.') + '</p>' +
      '<div class="two"><label class="field">' + T('Church email address') + '<input id="em-office" type="email" value="' + esc(st.emailOffice || '') + '"></label>' +
      '<label class="field">' + T('Church Gmail address') + '<input id="em-gmail" type="email" value="' + esc(st.emailGmail || '') + '"></label></div>' +
      '<div class="two"><label class="field">' + T('Send emails using') + methodSelect('em-method', curMethod, st) +
      '<small>' + T('Your email program opens with the message ready. Gmail opens in the browser: be signed in there with the church’s Gmail account.') + '</small></label>' +
      '<label class="field">' + T('Signed by') + '<input id="em-sign" value="' + esc(st.emailSignOff || '') + '" placeholder="' + esc(st.churchName || '') + '"></label></div>' +
      '<p class="hint">' + T('Only people who agreed to receive email (consent “Email”) are suggested; a married couple gets one anniversary email together. {signOff} in a message is the “Signed by” name.') + '</p>' +
      '</section>' +
      keys.map(function (k) {
        var tmpl = templates[k] || {};
        return '<section class="panel"><h2>' + esc(T(tmpl.name)) + '</h2>' +
          '<p class="hint" style="margin-top:0">' + esc(T(hints[k])) + '</p>' +
          '<label class="field req">' + T('Subject') + '<input id="em-sub-' + k + '" value="' + esc(tmpl.subject) + '"></label>' +
          '<label class="field req">' + T('Message body') + '<textarea id="em-body-' + k + '" rows="5">' + esc(tmpl.body) + '</textarea></label>' +
          '</section>';
      }).join('') +
      '<div class="btns" style="margin-top:16px"><button class="btn soft" data-autosave data-act="settings:saveemails">' + T('Save email templates') + '</button>' +
      '<button class="btn" data-act="settings:resetemails">' + T('Reset to defaults') + '</button></div></div>';
  }

  /** The currency a church has confirmed (Settings), or – until it confirms one – the suggestion for its country: { code, sym, confirmed }. */
  function currencyRow(st) {
    var confirmed = window.Coffee && Coffee.confirmed(st);
    var suggested = window.Coffee ? Coffee.currency(Coffee.currencyFor(Countries.church(st).code)) : { code: 'ZAR', sym: 'R' };
    return { code: confirmed || suggested.code, sym: (confirmed ? Coffee.currency(confirmed) : suggested).sym.trim(), confirmed: !!confirmed, suggested: suggested };
  }
  /** General: the church's name, country and currency, as label-and-box rows. */
  function renderGeneral(st) {
    var cur = currencyRow(st);
    return '<section class="panel"><h2>' + T('Church') + '</h2><div class="set-rows">' +
      '<div class="set-row"><label class="set-l req" for="st-name"><b>' + T('Church name') + '</b></label><div class="set-c"><input id="st-name" aria-required="true" value="' + esc(st.churchName) + '"></div></div>' +
      '<div class="set-row"><label class="set-l req" for="st-country"><b>' + T('Country') + '</b><small>' + T('Sets the usual country for addresses (with its provinces, states or counties) and which privacy law the Privacy pages follow.') + '</small></label>' +
        '<div class="set-c"><select id="st-country" required aria-required="true">' + Countries.grouped().map(function (g) {
          return '<optgroup label="' + esc(g.continent) + '">' + g.countries.map(function (x) { return '<option value="' + x.code + '"' + (x.code === Countries.church(st).code ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('') + '</optgroup>';
        }).join('') + '</select></div></div>' +
      '<div class="set-row"><label class="set-l" for="st-currency"><b>' + T('Currency') + '</b><small>' + T('Shows before every amount in Church & Trellis – Petty cash, the Subscription page and reports.') + '</small></label>' +
        '<div class="set-c"><select id="st-currency">' +
        (cur.confirmed ? '' : '<option value="" selected disabled>' + esc(T('Choose a currency…')) + '</option>') +
        (window.Coffee ? Coffee.allCurrencies() : [cur]).map(function (c) {
          return '<option value="' + c.code + '"' + (c.code === cur.code && cur.confirmed ? ' selected' : '') + '>' + esc(c.code + ' (' + c.sym.trim() + ')') + '</option>';
        }).join('') + '</select>' +
        (cur.confirmed ? '' : '<p class="hint">' + T('We suggest {symbol} ({code}) for {country}, based on the country above. Choose it below to confirm, or pick a different one.', { symbol: cur.suggested.sym.trim(), code: cur.suggested.code, country: Countries.church(st).name }) + '</p>') +
        '</div></div></div>' +
      '<button class="btn small soft" data-autosave data-act="settings:name">' + T('Save') + '</button></section>' + renderPlace(st);
  }
  var hiding = false;
  var pendingPlace = null;   // a spot OpenStreetMap accepted, waiting for the church to look at it on the map and confirm   // the "are you sure?" panel for keeping the location from other churches is open
  // The numbers typed and not saved yet, and the last thing said under them: a change from elsewhere draws the page again
  var placeTyped = null, placeSaid = null;   // placeSaid: { text, bad }
  if (typeof window !== 'undefined') {
    document.addEventListener('input', function (ev) { if (ev.target.id === 'st-gps') { placeTyped = ev.target.value; placeSaid = null; } });
    window.addEventListener('hashchange', function () { placeTyped = null; placeSaid = null; });
  }
  /** General → Where your church is: the spot as latitude and longitude, checked with OpenStreetMap (js/church-place.js).
   *  Every church gives one – many small rural churches have no street address – so other churches can pray knowing the place.
   *  Keeping it from other churches is a deliberate choice for safety, with a reason and a review every 90 days; it is never the easy way out. */
  function renderPlace(st) {
    var P = ChurchPlace, loc = P.current(st), today = H.today(), co = Countries.church(st);
    var cardHidden = window.Coffee && Coffee.isDiscreet(st.prayerCard || {}, co.code) && !!(st.prayerCard && st.prayerCard.discreet);
    var say = loc ? T('Checked with OpenStreetMap: {place}.', { place: loc.place || co.name }) + ' <a href="' + esc(P.mapUrl(loc.lat, loc.lng)) + '" target="_blank" rel="noopener">' + T('See it on OpenStreetMap') + '</a>' : '';
    var privacy = '';
    if (loc) {
      var why = loc.hidden ? '<small>' + esc(T('Other churches see only the wide region, not where you are. Kept since {date}: {reason}.', { date: loc.hiddenSince || '', reason: T(P.REASONS[loc.hiddenReason] || P.REASONS.safety) })) + '</small>' : '<small>' + T('Other churches praying for you can see roughly where you are (to about 1 km, never the exact numbers). Keep it hidden only if being found could put people at risk.') + '</small>';
      privacy = '<div class="set-rows"><label class="set-row"><span class="set-l"><b>' + T('Keep our location from other churches') + '</b>' + why + '</span><span class="set-c sw"><input type="checkbox" role="switch" id="st-place-hide"' + (loc.hidden || hiding ? ' checked' : '') + ' aria-label="' + esc(T('Keep our location from other churches')) + '"></span></label></div>';
      if (hiding && !loc.hidden) {
        privacy += '<div class="note warn" id="st-place-ask"><b>' + T('Before you hide where you are') + '</b><p>' + T('Churches pray best when they know your place – the area, the distance, what life is like there. Please keep your location hidden only where being found could put people in danger.') + '</p><p>' + T('You will be asked again every 90 days whether it is still needed. Why does your church need this?') + '</p><div class="btns">' +
          Object.keys(P.REASONS).map(function (k) { return '<button class="btn" data-act="settings:placehide" data-reason="' + k + '">' + T(P.REASONS[k]) + '</button>'; }).join('') +
          '<button class="btn quiet" data-act="settings:placehidecancel">' + T('Cancel – keep sharing') + '</button></div></div>';
      }
      if (loc.hidden && P.reviewDue(st, today)) privacy += '<div class="note warn"><b>' + T('Is this still needed?') + '</b><p>' + T('It is 90 days since this was last looked at. Does your church still need to keep its location from other churches?') + '</p><div class="btns"><button class="btn" data-act="settings:placekeep">' + T('Yes, keep it hidden') + '</button><button class="btn soft" data-act="settings:placeshare">' + T('Share it again') + '</button></div></div>';
      if (cardHidden && !loc.hidden) privacy += '<p class="hint">' + T('Your whole prayer card is kept hidden, so your location is not shown to other churches either.') + '</p>';
    }
    return '<section class="panel" id="set-place"><h2>' + T('Where your church is') + '</h2>' +
      '<p class="hint" style="margin-top:0">' + T('Many churches – especially small rural ones – have no street address. Give the spot where your church meets as two numbers (latitude and longitude). Church & Trellis checks it with OpenStreetMap, so that other churches can pray for you knowing your place and your area.') + '</p>' +
      '<div class="set-rows"><div class="set-row"><label class="set-l req" for="st-gps"><b>' + T('Latitude and longitude') + '</b><small>' + T('e.g. -29.4833, 30.2333') + '</small></label>' +
        '<div class="set-c"><input id="st-gps" aria-required="true" value="' + esc(placeTyped !== null ? placeTyped : loc ? Countries.gpsText(loc.lat, loc.lng) : '') + '" placeholder="' + esc(T('e.g. -29.4833, 30.2333')) + '" inputmode="text" autocapitalize="off" autocomplete="off" spellcheck="false"></div></div></div>' +
      '<p class="hint' + (placeSaid && placeSaid.bad ? ' bad' : '') + '" id="st-gps-say" role="status">' + (placeSaid ? esc(placeSaid.text) : say) + '</p>' +
      '<p class="hint">' + H.tip(T('Latitude and longitude are two numbers that mark an exact spot on the map, like -29.4833, 30.2333. In Google Maps, press and hold on the church (or the gate, or the tree where you meet) and tap the numbers at the top to copy them. In Apple Maps, press and hold to drop a pin, swipe up and tap Copy Coordinates. If you are standing there, tap the blue dot first. South of the equator the first number has a minus sign, and west of Greenwich the second one does. A church with no building can use the place where people gather.')) + ' ' + T('How do I find these numbers?') + '</p>' +
      (pendingPlace ? confirmPanel(pendingPlace) : '<button class="btn small soft" data-act="settings:saveplace">' + T('Check and save') + '</button>') + privacy + '</section>';
  }
  /** The window for the church to confirm the pin by eye (OpenStreetMap, shown in the app). Nothing is saved until it is confirmed. */
  function confirmPanel(p) {
    return '<div class="note" id="st-place-confirm"><b>' + T('Is this where your church is?') + '</b>' +
      '<p class="hint">' + T('Look at the map. The pin should be on your church – or on the gate or the tree where you meet. If it is not, change the numbers.') + '</p>' +
      '<iframe id="st-place-map" title="' + esc(T('Map of where your church is')) + '" src="' + esc(ChurchPlace.embedUrl(p.lat, p.lng)) + '" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" style="width:100%;height:260px;border:1px solid var(--line-2);border-radius:12px"></iframe>' +
      '<p class="hint">' + T('Map: OpenStreetMap') + ' · <a href="' + esc(ChurchPlace.mapUrl(p.lat, p.lng)) + '" target="_blank" rel="noopener">' + T('Open it larger') + '</a></p>' +
      '<div class="btns"><button class="btn soft" data-act="settings:placeconfirm">' + T('Yes, that’s our church – save it') + '</button>' +
      '<button class="btn" data-act="settings:placeundo">' + T('No, change the numbers') + '</button></div></div>';
  }
  /** Apps: each part of Church & Trellis with a switch. Switching off hides it for everyone; nothing is deleted. */
  function renderApps(st) {
    return '<section class="panel"><h2>' + T('Apps') + '</h2><p class="hint" style="margin-top:0">' + T('Switch off what you don’t use – its card disappears for everyone. Nothing is deleted.') + '</p>' + Access.MENU.map(function (band) {
      var list = mods().filter(function (m) { return Access.MENU[Access.bandOf(m[0])[0]] === band; });
      return !list.length ? '' : '<h3 class="band-head set-band">' + esc(T(band.name)) + '</h3><div class="set-rows">' + list.map(function (m) {
        return '<label class="set-row"><span class="set-l"><b>' + esc(T(m[1])) + '</b><small>' + esc(T(m[2])) + '</small></span><span class="set-c sw"><input type="checkbox" role="switch" class="st-mod" value="' + m[0] + '"' + (H.isOn(m[0]) ? ' checked' : '') + ' aria-label="' + esc(T(m[1])) + '"></span></label>';
      }).join('') + '</div>';
    }).join('') + '<p class="hint">' + T('More apps (groups, check-in, messages, calendar) arrive in later phases.') + '</p></section>' + renderAi(st);
  }
  /** Ask in your own words, with AI (Gemini through the church's Firebase project). In English, like other Administrator-only
   *  settings. Needs the one-time setup in docs/AI-SEARCH-SETUP.md (a reCAPTCHA key in js/firebase-config.js). */
  function renderAi(st) {
    var ai = st.ai || {}, cfg = window.CHURCH_HUB_FIREBASE || {}, live = S.isLive(), ready = !!cfg.appCheckKey;
    var guide = 'https://github.com/pian1966/church-hub/blob/main/docs/AI-SEARCH-SETUP.md';
    return '<section class="panel" id="set-ai"><h2>AI for “Ask in your own words”, Help answers and reading photos of names</h2>' +
      '<p class="hint" style="margin-top:0">People → Advanced search understands questions much better with AI: the question (and the list of search fields – never anyone’s records) goes to Google’s Gemini, which turns it into filters. Church & Trellis checks them and runs the search as usual. If the AI can’t be reached, Church & Trellis’s own rules are used.</p>' +
      '<p class="hint">The same switch lets staff take a photo of a paper sign-up sheet (Events → From a sheet) or of visitor cards (People → From a photo): Gemini reads the handwriting, and each name is checked before anyone is added. Without AI, names are typed or said instead.</p>' +
      '<p class="hint">Librarians can also have it write short summaries of library books: only the book’s own details go to Gemini.</p>' +
      '<p class="hint">And it lets Help write an answer to a question about using Church & Trellis, from the church’s help pages: the question, a few help pages and the person’s kind of access go to Gemini – never anyone’s records. Without AI, Help shows the matching help pages.</p>' +
      '<div class="set-rows"><label class="set-row"><span class="set-l"><b>Use AI to understand questions</b><small>' +
        (!live ? 'Only when Church & Trellis is connected to the church’s Firebase project (not in the demo).' : ready ? 'Set up – switch on to use it.' : 'Not set up yet – follow the setup guide first (about 15 minutes).') +
      '</small></span><span class="set-c sw"><input type="checkbox" role="switch" id="st-ai"' + (ai.on ? ' checked' : '') + (live ? '' : ' disabled') + '></span></label>' +
      '<div class="set-row"><label class="set-l" for="st-ai-model"><b>Model</b><small>Change only if Google retires this one (the setup guide says how to check).</small></label><span class="set-c"><input id="st-ai-model" value="' + esc(ai.model || AskAI.MODEL) + '" style="max-width:220px"></span></div></div>' +
      '<p class="hint"><a href="' + guide + '" target="_blank" rel="noopener">Setup guide (docs/AI-SEARCH-SETUP.md)</a> · Before switching on, the Information Officer should agree and the privacy notice should say questions, and photos of sign-up sheets and visitor cards, go to Google’s Gemini.</p></section>';
  }

  /* ---------- Reminders (roster reminders, catch-up plan step 7; the rules are js/remind.js, saved by Store.setReminders / setSms) ----------
   * Every time counts back from the service's own day, so there are never weekdays here. Switched off until the roster team switches it on. */
  var RM_KINDS = [
    ['nudge', TX('A nudge'), TX('To people who haven’t answered yet, if they were asked before then.'), 'nudgeOn', 'nudgeBefore', 'nudgeAt', 28],
    ['first', TX('The first reminder'), TX('To everyone serving.'), 'firstOn', 'firstBefore', 'firstAt', 7],
    ['last', TX('The final reminder'), TX('To people who haven’t said yes. Then their department’s leader is told.'), 'lastOn', 'lastBefore', 'lastAt', 7],
    ['day', TX('The day before'), TX('To everyone serving, in Messages only (never email or SMS).'), 'dayBeforeOn', '', 'dayBeforeAt', 1]
  ];
  /** Good Friday of this year, or next year's once it has passed (Easter by the usual calendar rule, two days back). */
  function goodFriday(today) {
    var y = +today.slice(0, 4), g = function (y) {
      var a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), gg = Math.floor((b - f + 1) / 3),
        h = (19 * a + b - d - gg + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451),
        month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
      return Remind.addDays(y + '-' + (month < 10 ? '0' : '') + month + '-' + (day < 10 ? '0' : '') + day, -2);
    };
    return g(y) >= today ? g(y) : g(y + 1);
  }
  function nextSunday(today) { var d = today; while (new Date(d + 'T12:00:00Z').getUTCDay() !== 0) d = Remind.addDays(d, 1); return d; }
  /** What would happen for a service on this day, from the saved settings: one line for each reminder that is on. */
  function remindExample(svcDate, cfg) {
    var s = Remind.settings(cfg), m = Remind.moments({ date: svcDate, time: '10:00' }, cfg), say = {
      nudge: TX('{day} at {time}: a nudge to anyone who hasn’t answered yet'), first: TX('{day} at {time}: a reminder to everyone serving'),
      last: TX('{day} at {time}: a reminder to anyone who hasn’t said yes, and their leader is told'), day: TX('{day} at {time}: a note in Messages to everyone serving') };
    var lines = RM_KINDS.filter(function (k) { return s[k[3]]; }).map(function (k) { return '<li>' + esc(T(say[k[0]], { day: H.fmt(Remind.local(m[k[0]]).date), time: s[k[5]] })) + '</li>'; });
    return '<p style="margin:10px 0 4px"><b>' + esc(T('A service on {day}', { day: H.fmt(svcDate) })) + '</b></p>' + (lines.length ? '<ul class="rm-eg">' + lines.join('') + '</ul>' : '<p class="muted small">' + T('Every reminder is switched off.') + '</p>');
  }
  /** Settings → Reminders → Pastoral care: the one switch (careRemindOn, off until switched on). What goes, to whom and when is decided
   *  in js/visits.js and the robot; nothing here can name anyone. */
  function renderCareRemind() {
    if (!careRemindOk()) return '';
    var on = (S.settings() || {}).careRemindOn === true;
    return '<section class="panel" id="rm-care"><h2>' + T('Pastoral care reminders') + '</h2>' +
      '<p class="hint" style="margin-top:0">' + T('Church & Trellis emails each person the pastoral care reminders that are theirs, once a day, with initials only – never a name, a place or a reason. A concern or a referral is emailed at any hour, saying only that something is waiting. Reminders in Messages don’t need this.') + '</p>' +
      '<p style="margin:0 0 8px"><span class="tag ' + (on ? 'ok' : 'grey') + '">' + (on ? T('On') : T('Off')) + '</span> ' +
      '<button class="btn small soft" data-act="settings:careremind" data-v="' + (on ? 'off' : 'on') + '">' + (on ? T('Switch reminders off') : T('Switch reminders on')) + '</button></p>' +
      '<p class="hint">' + T('Before you switch this on, the robot must be set up as in ROSTER-REMINDERS.md: its sign-in and the Gmail secrets.') + '</p></section>';
  }
  /** Settings → Reminders → Notifications on phones (js/push-ui.js; Administrators). */
  function pushPanel() { return window.PushUI ? PushUI.settingsPanel() : ''; }
  function renderReminders() {
    if (!remindOk()) return pushPanel() + renderCareRemind();   // the coordinator or the Rector: only the pastoral care switch
    var cfg = S.reminders(), on = cfg.remindOn, today = H.today(), rs = S.get('robotStatus', 'reminders');
    var html = '<section class="panel" id="rm-on"><h2>' + T('Roster reminders') + '</h2>' +
      '<p class="hint" style="margin-top:0">' + T('Church & Trellis reminds people who are serving: in Messages always, and by email or SMS when they have chosen it on their Me page.') + '</p>' +
      '<p style="margin:0 0 8px"><span class="tag ' + (on ? 'ok' : 'grey') + '">' + (on ? T('On') : T('Off')) + '</span> ' +
      '<button class="btn small soft" data-act="settings:remindtoggle" data-v="' + (on ? 'off' : 'on') + '">' + (on ? T('Switch reminders off') : T('Switch reminders on')) + '</button></p>' +
      '<p class="hint">' + T('Before you switch this on, the church’s setup steps in ROSTER-REMINDERS.md must be done: the database index, and the Gmail and BulkSMS secrets.') + '</p></section>';
    var num = function (id, v, max) { return '<label class="field req">' + T('Days before the service') + '<input id="' + id + '" type="number" inputmode="numeric" min="1" max="' + max + '" value="' + v + '"></label>'; };
    var tm = function (id, v, lab) { return '<label class="field req">' + lab + '<input id="' + id + '" type="time" value="' + esc(v) + '"></label>'; };
    html += '<section class="panel" id="rm-when"><h2>' + T('When reminders go') + '</h2><p class="hint" style="margin-top:0">' + T('Every reminder counts back from the service’s own day, so Good Friday and Christmas Day work like a Sunday.') + '</p>' +
      RM_KINDS.map(function (k) {
        return '<div class="rm-kind"><label class="check"><input type="checkbox" id="rm-' + k[3] + '"' + (cfg[k[3]] ? ' checked' : '') + '><span><b>' + esc(T(k[1])) + '</b><br><span class="muted small">' + esc(T(k[2])) + '</span></span></label>' +
          '<div class="two">' + (k[4] ? num('rm-' + k[4], cfg[k[4]], k[6]) : '<p class="muted small" style="align-self:end;margin:0 0 10px">' + T('Always the day before.') + '</p>') + tm('rm-' + k[5], cfg[k[5]], T('At')) + '</div></div>';
      }).join('') +
      '<h3 style="margin:14px 0 4px">' + T('Quiet hours') + '</h3><div class="two">' + tm('rm-quietFrom', cfg.quietFrom, T('No reminders from')) + tm('rm-quietTo', cfg.quietTo, T('until')) + '</div>' +
      '<p class="hint">' + T('A reminder that falls in quiet hours waits until they end.') + ' ' + T('Someone who never answers can get up to four messages for one service.') + '</p>' +
      '<p id="rm-err" class="note bad" hidden></p><p style="margin:10px 0 0"><button class="btn soft" data-act="settings:remindsave">' + T('Save') + '</button></p></section>';
    html += '<section class="panel" id="rm-eg"><h2>' + T('What this does') + '</h2><p class="hint" style="margin-top:0">' + T('From what is saved, for a service at 10:00.') + '</p>' +
      remindExample(nextSunday(today), cfg) + remindExample(goodFriday(today), cfg) + '</section>';
    if (H.can('rosters.sms')) {
      var left = rs && typeof rs.smsLeft === 'number' ? rs.smsLeft : null;
      html += '<section class="panel" id="rm-sms"><h2>' + T('Reminders by SMS') + '</h2><p class="hint" style="margin-top:0">' +
        T('Each SMS costs the church money. SMS goes only to people with no email address who agreed to it, and never more than the limit below each month.') + '</p>' +
        '<label class="check"><input type="checkbox" id="rm-smsOn"' + (cfg.smsOn ? ' checked' : '') + '><span><b>' + T('Send reminders by SMS') + '</b></span></label>' +
        '<label class="field req">' + T('Most SMS each month') + '<input id="rm-smsLimit" type="number" inputmode="numeric" min="0" max="' + Remind.SMS_MAX + '" value="' + cfg.smsLimit + '"></label>' +
        (left !== null ? '<p class="hint">' + esc(TN('{n} SMS left this month, at the robot’s last run.', '{n} SMS left this month, at the robot’s last run.', left)) + '</p>' : '') +
        '<p id="rm-sms-err" class="note bad" hidden></p><p style="margin:10px 0 0"><button class="btn small soft" data-act="settings:smssave">' + T('Save SMS settings') + '</button></p></section>';
    }
    return html + pushPanel() + renderCareRemind();
  }
  function remindRead() {
    var f = {}, v = function (id) { return document.getElementById(id); };
    RM_KINDS.forEach(function (k) {
      f[k[3]] = v('rm-' + k[3]).checked; f[k[5]] = v('rm-' + k[5]).value;
      if (k[4]) f[k[4]] = v('rm-' + k[4]).value === '' ? NaN : Number(v('rm-' + k[4]).value);
    });
    f.quietFrom = v('rm-quietFrom').value; f.quietTo = v('rm-quietTo').value;
    return f;
  }
  function remindTry(f, errId) {
    var ok = Remind.checkSettings(f), err = document.getElementById(errId);
    if (!ok.ok) {
      err.textContent = ok.why === 'days' ? T('Days before must be a whole number: from 1 to 28 for a nudge, and from 1 to 7 for the others.') : ok.why === 'time' ? T('Please give each time as hours and minutes, like 10:00.') : ok.why === 'smsLimit' ? T('Choose a number from 0 to {max}.', { max: Remind.SMS_MAX }) : T('That isn’t a number of days or a time Church & Trellis can use.');
      err.hidden = false; return false;
    }
    err.hidden = true; return true;
  }
  function remindDone(p) { p.then(function () { H.render(); H.toast(T('Saved')); }, function (e) { H.toast(e && e.message || T('Couldn’t save it. Please try again.'), true); }); }

  function render(parts) {
    var st = S.settings(), a = sectionOf((parts && parts[0]) || 'general')[0];
    var body;
    if (a === 'terminology') body = renderTerminology(st);
    else if (a === 'emails') body = renderEmailTemplates(st);
    else if (a === 'reminders') body = renderReminders();
    else if (a === 'visits') body = VisitsSettings.page();
    else if (a === 'colours') body = renderTheme(st) + renderLook(st);
    else if (a === 'apps') body = renderApps(st);
    else if (a === 'application') body = window.PeopleParts && PeopleParts.formSettings ? PeopleParts.formSettings() : '';
    else if (a === 'access') body = renderAccessPage(st, parts && MERGED[parts[0]]); else if (a === 'services') {
      body = renderSlots() + renderDatesPointer() + renderRosterTeam(st) + renderCrewView(st);
    } else body = renderGeneral(st);
    return layout(a, body, !(parts && parts[0]));
  }

  /** Who can see what: each access level, what it can use, which of other people's contact details it sees
   *  (only adults who agreed to be in the directory; name only unless ticked), and who has it. Administrators and
   *  Pastors always see everything; No access can't sign in. Saved as settings.seeOthers = { member, rosters, kids }. */
  /** The church's colours (settings.theme = { id: 'custom', color } – older choices { id } still work): buttons, links,
   *  the turning cross, the logo and the menu, for everyone. Like Leave Manager's "My colour": a live sample at the top,
   *  round swatches, any colour by its code, and a Save button – nothing changes for anyone until it is saved. */
  // Bright colours that well-known churches use for their buttons and logos (Nov 2026: Alpha, Life.Church, Elevation, The Creek,
  // UCC, Jesus People and others), with Church & Trellis's own orange first. Light ones get dark writing on buttons (Hub.themeFrom).
  var SWATCHES = ['#E8590C', '#F49A0D', '#F8A91F', '#FDC830', '#E42312', '#A6192E', '#E84A8A', '#6D3FC0', '#27375E',
    '#007EA9', '#00A8D8', '#2ABACC', '#71C5E8', '#9ECDC9', '#598D7F', '#2E7D4F', '#606951', '#1E1F23'];
  var CROSS_SVG = '<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="22.6" y="3" width="2.8" height="42" rx="1.4"/><rect x="11" y="15.6" width="26" height="2.8" rx="1.4"/></svg>';
  function themeVars(t) { return '--a:' + t.accent + ';--ao:' + (t.on || '#FFFFFF') + ';--ai:' + t.ink + ';--as:' + t.soft + ';--s:' + t.side + ';--s2:' + t.side2; }
  /** Page pictures: the soft watercolour picture behind every page's heading, or Plain (settings.look = 'plain'). */
  function renderLook(st, mine) {
    var own = mine && H.myLook(), cur = window.Banners ? Banners.look(mine ? { look: own || st.look } : st) : 'watercolour', art = window.Banners ? '<span class="hero-bg">' + Banners.svg('library') + '</span>' : '';
    function opt(v, title, inner) { return '<button type="button" class="look-opt" role="radio" aria-checked="' + (cur === v) + '" data-act="' + (mine ? 'me:mylook' : 'settings:look') + '" data-v="' + v + '">' + inner + '<b>' + title + '</b></button>'; }
    return '<section class="panel" id="st-look"><h2>' + T('Page pictures') + '</h2>' +
      '<p class="hint" style="margin-top:0">' + (mine ? T('A picture at the top of every page, in the colours of that part of the app. This is your own choice, on this device.') : T('A picture at the top of every page, in the colours of that part of the app. Everyone sees the choice the church makes here.')) + '</p>' +
      '<div class="look-pick" role="radiogroup" aria-label="' + esc(T('Page pictures')) + '">' +
        opt('watercolour', T('Soft watercolour'), '<span class="look-prev wash">' + art + '<i>' + T('Library') + '</i><u></u><u></u></span>') +
        opt('line', T('Warm line art'), '<span class="look-prev hero line">' + art + '<i>' + T('Library') + '</i><u></u><u></u></span>') +
        opt('plain', T('Plain (original)'), '<span class="look-prev"><i>' + T('Library') + '</i><u></u><u></u></span>') +
      '</div></section>' + (window.Seasons ? renderSeasons(st, mine) : '');
  }
  /** Pictures for the church year (js/seasons.js): the church has a tick for each season (only the ones switched off are kept, in
   *  settings.seasonsOff, so a season added later is on by itself); each person has one switch for this device. */
  function renderSeasons(st, mine) {
    var head = '<section class="panel" id="st-seasons" data-noauto><h2>' + T('Pictures for the church year') + '</h2>';
    function row(label, small, box, before) { return '<label class="set-row">' + (before || '') + '<span class="set-l"><b>' + label + '</b><small>' + small + '</small></span><span class="set-c sw">' + box + '</span></label>'; }
    if (mine) return head + '<div class="set-rows">' + row(T('Show them on this device'), T('On the church’s special days and seasons, a picture for the season takes the place of each page’s own picture. Plain pages never have one.'),
      '<input type="checkbox" role="switch" data-act="me:myseasons"' + (S.pref('mySeasons') === 'off' ? '' : ' checked') + ' aria-label="' + esc(T('Pictures for the church year')) + '">') + '</div></section>';
    var off = Array.isArray(st.seasonsOff) ? st.seasonsOff : [], today = H.today();
    return head + '<p class="hint" style="margin-top:0">' + T('On the church’s special days and seasons, a picture for the season takes the place of each page’s own picture. Switch off any your church doesn’t mark. Plain pages never have one.') + '</p>' +
      '<div class="set-rows sn-list">' + Seasons.LIST.map(function (s) {
        var d = Seasons.dates(s[0], today, st), when = d.from === d.to ? H.fmt(d.from, true) : H.fmt(d.from, d.from.slice(0, 4) !== d.to.slice(0, 4)) + ' – ' + H.fmt(d.to, true);
        return row(esc(T(s[1])), esc(when), '<input type="checkbox" role="switch" data-act="settings:season" data-v="' + s[0] + '"' + (off.indexOf(s[0]) >= 0 ? '' : ' checked') + ' aria-label="' + esc(T(s[1])) + '">',
          '<span class="sn-prev sn-' + s[0] + '" aria-hidden="true">' + Seasons.svg(s[0]) + '</span>');
      }).join('') + '</div></section>';
  }
  function renderTheme(st, mine) {
    var t = H.themeOf(st), hex = (mine && H.myColor()) || ((st.theme || {}).id === 'custom' ? st.theme.color : t.accent).toUpperCase(), shown = H.themeFrom(hex), hsv = toHsv(hex);
    pick = { h: hsv.h, s: hsv.s, v: hsv.v };
    return '<section class="panel" id="st-theme" data-noauto><h2>' + T('Colours') + '</h2>' +
      '<p class="hint" style="margin-top:0">' + (mine ? T('Your own colour for buttons, links, the turning cross and the menu. Only you see it, on this device.') : T('The church’s colour for buttons, links, the turning cross and the menu – everyone sees it.')) + '</p>' +
      // The live sample: the menu with the logo, a button, a sample button (not a real Save), a link and the turning cross
      '<div class="th-prev" id="th-prev" style="' + themeVars(shown) + '">' +
        '<div class="th-pside"><span class="th-pmark">' + H.brandMark(18) + '</span><span class="th-pnav"></span><span class="th-pnav on"></span><span class="th-pnav"></span></div>' +
        '<div class="th-pmain"><p class="th-phead">' + T('This is what it will look like') + '</p><div class="th-prow"><span class="th-pbtn">' + H.icon(H.ICON.plus, 16) + T('Add') + '</span><span class="th-psave">' + T('Sample') + '</span>' +
        '<span class="th-plink">Church & Trellis</span><span class="th-pcross">' + CROSS_SVG + '</span></div></div></div>' +
      '<div class="th-sws" role="radiogroup" aria-label="' + esc(T('Colours')) + '">' + SWATCHES.map(function (c) {
        return '<button type="button" class="th-sw' + (c === hex ? ' on' : '') + '" data-c="' + c + '" style="--c:' + c + '" role="radio" aria-checked="' + (c === hex) + '" aria-label="' + c + '"></button>';
      }).join('') + '</div>' +
      // "Or pick any colour": our own picker (the phones' built-in colour windows look rough) – a colour area to drag
      // across, a rainbow bar for the shade, and the colour's code to type in
      '<div class="th-any"><label for="st-th-c">' + T('Or pick any colour') + '</label>' +
        '<div class="th-pick" id="th-pick" style="--h:' + Math.round(hsv.h) + '">' +
          '<div class="th-sv" id="th-sv" tabindex="0" role="slider" aria-label="' + esc(T('Or pick any colour')) + '" aria-valuetext="' + esc(hex) + '">' +
            '<span class="th-svk" id="th-svk" style="left:' + (hsv.s * 100).toFixed(1) + '%;top:' + ((1 - hsv.v) * 100).toFixed(1) + '%;background:' + esc(hex) + '"></span></div>' +
          '<input type="range" class="th-hue" id="th-hue" min="0" max="359" step="1" value="' + Math.round(hsv.h) + '" aria-label="' + esc(T('Colours')) + '">' +
          '<div class="th-hexrow"><span class="th-chip" id="th-chip" style="background:' + esc(hex) + '"></span>' +
            '<input id="st-th-c" class="th-hexin" value="' + esc(hex) + '" maxlength="7" spellcheck="false" autocomplete="off" autocapitalize="characters" inputmode="text"></div>' +
        '</div><code id="th-hex" hidden>' + esc(hex) + '</code></div>' +
      '<p class="hint" id="th-dark"' + (shown.light ? '' : ' hidden') + '>' + T('Writing on buttons will be dark, so it stays easy to read.') + '</p>' +
      (mine ? '<button class="btn soft" data-act="me:mytheme">' + T('Save my colour') + '</button>' : '<button class="btn soft" data-act="settings:theme">' + T('Save the church’s colour') + '</button>') + '</section>';
  }
  /** Colours as hue (0–360), saturation and brightness (0–1), for the picker. */
  function toHsv(hex) {
    var n = parseInt(String(hex).slice(1), 16), r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, h = 0;
    if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return { h: (h * 60 + 360) % 360, s: mx ? d / mx : 0, v: mx };
  }
  function fromHsv(h, s, v) {
    var f = function (n) { var k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
    return '#' + [f(5), f(3), f(1)].map(function (x) { return ('0' + Math.round(x * 255).toString(16)).slice(-2); }).join('').toUpperCase();
  }
  var pick = { h: 0, s: 0, v: 0 };   // where the picker is (kept, so a grey doesn't lose its hue)
  function cleanHex(v) { v = String(v || '').trim().toUpperCase(); if (v[0] !== '#') v = '#' + v; return /^#[0-9A-F]{6}$/.test(v) ? v : ''; }
  /** Trying a colour: only the sample changes, until Save. from: what was used ('sv', 'hue', 'code'), so it isn't moved under the finger. */
  function themeTry(hex, from) {
    hex = cleanHex(hex); var prev = document.getElementById('th-prev'); if (!hex || !prev) return;
    var t = H.themeFrom(hex);
    prev.setAttribute('style', themeVars(t)); prev.setAttribute('data-keep', '1');   // not saved yet: a change from elsewhere doesn't redraw over it (js/app.js)
    document.getElementById('th-hex').textContent = hex;
    document.getElementById('th-dark').hidden = !t.light;
    [].forEach.call(document.querySelectorAll('.th-sw'), function (b) { var on = b.dataset.c === hex; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
    if (from !== 'sv' && from !== 'hue') { var p = toHsv(hex); pick.s = p.s; pick.v = p.v; if (p.s && p.v) pick.h = p.h; }
    var box = document.getElementById('st-th-c'), area = document.getElementById('th-pick'), knob = document.getElementById('th-svk'), hue = document.getElementById('th-hue');
    if (from !== 'code' && box) box.value = hex;
    if (area) area.style.setProperty('--h', Math.round(pick.h));
    if (hue && from !== 'hue') hue.value = Math.round(pick.h);
    if (knob) { knob.style.left = (pick.s * 100).toFixed(1) + '%'; knob.style.top = ((1 - pick.v) * 100).toFixed(1) + '%'; knob.style.background = hex; }
    var chip = document.getElementById('th-chip'); if (chip) chip.style.background = hex;
    var sv = document.getElementById('th-sv'); if (sv) sv.setAttribute('aria-valuetext', hex);
  }
  function svAt(el, x, y) {
    var r = el.getBoundingClientRect();
    pick.s = Math.max(0, Math.min(1, (x - r.left) / r.width)); pick.v = 1 - Math.max(0, Math.min(1, (y - r.top) / r.height));
    themeTry(fromHsv(pick.h, pick.s, pick.v), 'sv');
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('click', function (ev) { var b = ev.target.closest && ev.target.closest('.th-sw'); if (b) themeTry(b.dataset.c); });
    // The colour area: press and drag (finger or mouse); the page doesn't scroll while dragging (touch-action: none)
    var dragging = null;
    document.addEventListener('pointerdown', function (ev) {
      var el = ev.target.closest && ev.target.closest('#th-sv'); if (!el) return;
      pick.h = +document.getElementById('th-hue').value;
      dragging = el; try { el.setPointerCapture(ev.pointerId); } catch (e) { /* older browsers */ }
      ev.preventDefault(); svAt(el, ev.clientX, ev.clientY);
    });
    document.addEventListener('pointermove', function (ev) { if (dragging) { ev.preventDefault(); svAt(dragging, ev.clientX, ev.clientY); } });
    ['pointerup', 'pointercancel'].forEach(function (k) { document.addEventListener(k, function () { dragging = null; }); });
    document.addEventListener('keydown', function (ev) {   // arrows on the colour area: lighter, darker, softer, stronger
      if (!ev.target || ev.target.id !== 'th-sv') return;
      var d = { ArrowLeft: [-0.05, 0], ArrowRight: [0.05, 0], ArrowUp: [0, 0.05], ArrowDown: [0, -0.05] }[ev.key]; if (!d) return;
      ev.preventDefault(); pick.h = +document.getElementById('th-hue').value;
      pick.s = Math.max(0, Math.min(1, pick.s + d[0])); pick.v = Math.max(0, Math.min(1, pick.v + d[1]));
      themeTry(fromHsv(pick.h, pick.s, pick.v), 'sv');
    });
    ['input', 'change'].forEach(function (k) {
      document.addEventListener(k, function (ev) {
        var t = ev.target; if (!t) return;
        if (t.id === 'th-hue') { pick.h = +t.value; if (!pick.s && !pick.v) pick.v = 1; if (!pick.s) pick.s = 1; themeTry(fromHsv(pick.h, pick.s, pick.v), 'hue'); }
        else if (t.id === 'st-th-c') { var h = cleanHex(t.value); if (h) themeTry(h, k === 'change' ? '' : 'code'); else if (k === 'change') t.value = document.getElementById('th-hex').textContent; }
      });
    });
  }
  function renderAccess(st) {
    var P = window.PeopleParts, see = st.seeOthers || {}, care = st.seeCare || [];
    var roleHead = function (r) { return '<th scope="col" class="c">' + esc(H.roleLabel(r)) + '</th>'; };
    var always = '<p class="hint" style="margin:6px 0 0">' + T('Administrators and Pastors always see everything.') + '</p>';
    var box = function (cls, val, on, label) { return '<td class="c" data-label="' + esc(String(label).split(': ')[0]) + '"><input type="checkbox" class="' + cls + '"' + (val ? ' value="' + val + '"' : '') + (on ? ' checked' : '') + ' aria-label="' + esc(label) + '"></td>'; };
    var none = '<td class="c muted">–</td>';
    var html = '';
    if (!P) return html;
    // 2. Contact details of people in the church directory
    html += '<div data-autoscope>' +   // both panels below save together, by themselves
      '<section class="panel" id="see-others"><h2>' + T('Other people’s contact details') + ' ' + H.tip(T('Only people who agreed to “Church directory” are shown to others. People with Basic access see contact details as pictures: they can read them, but can’t tap or copy them.')) + '</h2>' +
      '<p class="hint" style="margin-top:0">' + T('Everyone who signs in sees the name and photo of people in the church directory. Tick which of their contact details each kind of access may also see.') + '</p>' +
      '<div class="table-wrap"><table class="simple see-grid stack-phone"><thead><tr><th>' + T('Contact detail') + '</th>' + P.TIERS.map(function (t) { return roleHead(t[0]); }).join('') + '</tr></thead><tbody>' +
      P.SHARE.map(function (f) {
        return '<tr><td>' + esc(T(f[1])) + (f[0] === 'spouse' ? ' ' + H.tip(T('The name of their husband, wife or partner, when both are in Church & Trellis.')) : '') + '</td>' + P.TIERS.map(function (t) {
          return box('st-see" data-t="' + t[0], f[0], (see[t[0]] || []).indexOf(f[0]) >= 0, H.roleLabel(t[0]) + ': ' + T(f[1]));
        }).join('') + '</tr>';
      }).join('') + '</tbody></table></div>' + always +
      (function (n) {   // Church Partners never asked about the church directory: they agreed when they became Church Partners
        return n && H.can('*') ? '<p class="hint">' + TN('{n} Church Partner has no Church directory answer recorded. If they agreed when they became a Church Partner, record it here.', '{n} Church Partners have no Church directory answer recorded. If they agreed when they became Church Partners, record it here.', n) +
          ' <button class="btn small" data-act="settings:partnersagree">' + T('Record that they agreed') + '</button></p>' : '';
      })(P.partnersUnrecorded ? P.partnersUnrecorded().length : 0) + '</section>';
    // 3. Care groups
    var row = function (label, tip, cells) { return '<tr><td>' + esc(label) + ' ' + H.tip(tip) + '</td>' + cells + '</tr>'; };
    html += '<section class="panel" id="see-care"><h2>' + T('Care Groups') + '</h2>' +
      '<p class="hint" style="margin-top:0">' + T('What each kind of access sees of the Care Groups. Carers always see everyone in their own group.') + '</p>' +
      '<div class="table-wrap"><table class="simple see-grid stack-phone"><thead><tr><th>' + T('They may') + '</th>' + P.TIERS.map(function (t) { return roleHead(t[0]); }).join('') + '</tr></thead><tbody>' +
      row(T('See all Care Groups and who is in each'), T('Names only, on the Care Groups page. Church Partners see only people who are in the church directory.'),
        P.TIERS.map(function (t) { return box('st-care', t[0], care.indexOf(t[0]) >= 0, H.roleLabel(t[0]) + ': ' + T('See all Care Groups and who is in each')); }).join('')) +
      row(T('See which Care Group someone is in, on their page in People'), T('A “Care Group member” or “Carer” tag with the group’s name, on the person’s page and in the directory.'),
        box('st-careppl', '', S.careOnPeople(), H.roleLabel('member') + ': ' + T('See which Care Group someone is in, on their page in People')) + '<td class="c muted" colspan="' + (P.TIERS.length - 1) + '">' + T('when they may see all Care Groups') + '</td>') +
      row(T('See everyone in their own Care Group, not just the carers'), T('Members of a Care Group see each other’s cards (photo, phone, email, address, birthday) if each one agreed to “Care Group”.'),
        box('st-careown', '', st.seeCareOwn !== false, H.roleLabel('member') + ': ' + T('See everyone in their own Care Group, not just the carers')) + '<td class="c muted dash" colspan="' + (P.TIERS.length - 1) + '">–</td>') +
      '</tbody></table></div>' + always +
      (function (n) {   // "All groups" for Church Partners shows only people in the church directory: say how many are left out
        return n ? '<p class="hint care-hidden">' + TN('{n} person in a Care Group isn’t in the church directory, so Church Partners don’t see them on the Care Groups page.', '{n} people in Care Groups aren’t in the church directory, so Church Partners don’t see them on the Care Groups page.', n) +
          ' <button class="btn small" data-act="settings:carehidden">' + T('Show them') + '</button></p>' : '';
      })((H.can('*') || H.can('settings.manage')) && care.indexOf('member') >= 0 ? careHidden().length : 0) +
      '<button class="btn small soft" data-autosave data-act="settings:see">' + T('Save') + '</button></section></div>';
    return html;
  }

  /* ---------- Access and roles: everything about who can see what, on one page ---------- */
  var KIND_ICON = { admin: 'M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z', senior: 'M12 2v6M9 5h6M5 21V11l7-3 7 3v10z', pastor: 'M12 2v6M9 5h6M6 21v-9h12v9', rosters: 'M3 5h18v16H3zM3 10h18M8 3v4M16 3v4',
    kids: 'M12 7a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8 22v-7l-2-4 6 2 6-2-2 4v7', partner: 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8', attendee: 'M16 19v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 8v6M16 11h6' };
  var KIND_TINT = { admin: '#E8590C', senior: '#7A4FD1', pastor: '#6D3FC0', rosters: '#007EA9', kids: '#E84A8A', partner: '#2E7D4F', attendee: '#B7791F' };
  /** Where each kind is changed on this page, and which "View as" shows it. */
  var KIND_PANEL = { senior: 'pastor-can', pastor: 'pastor-can', rosters: 'see-others', kids: 'see-others', partner: 'see-others', attendee: 'st-att' };
  var KIND_VIEW = { pastor: 'pastor', rosters: 'rosters', kids: 'kids', partner: 'member', attendee: 'attendee' };
  /** The people of each kind (active adults), for the counts. */
  function peopleByKind(st) {
    var out = {}, add = function (k, p) { (out[k] = out[k] || []).push(p); };
    S.find('people', function (p) { return p.active !== false && p.familyRole !== 'child' && p.category !== 'Deceased' && !p.binnedAt && !p.mergedInto && p.firstName !== 'Deleted'; }).forEach(function (p) {
      var r = p.appRole || ''; if (!r || r === 'none') return;
      if (r === 'member') { if (!p.email) return; add(Msg.partnerLevel(p) ? 'partner' : 'attendee', p); return; }
      if (r === 'pastor' && st.seniorPastorId === p.id) add('senior', p); else add(r, p);
    });
    return out;
  }
  function kindLabel(k) { return k === 'senior' ? T('Senior Pastor') : k === 'partner' ? H.partnerAccess() : k === 'attendee' ? T('Attendees') : H.roleLabel(k); }
  function lines(list) {
    return '<ul class="acc-lines">' + list.map(function (l) { return '<li>' + esc(T(l.t, l.list ? { list: l.list.map(function (x) { return T(x); }).join(', ') } : undefined)) + '</li>'; }).join('') + '</ul>';
  }
  /** One card per kind of person: who, how many, what they see and can do – and View as, one tap away. */
  function overview(st) {
    var byKind = peopleByKind(st), share = (window.PeopleParts && PeopleParts.SHARE) || [], view = H.canViewAs && H.canViewAs();
    var edit = !limited();
    return '<section class="panel acc-over" id="access-kinds"><h2>' + T('Who can do what') + '</h2><p class="hint" style="margin-top:0">' +
      T('Every kind of person who signs in, what they see and what they can do. Change someone’s access from their page in People (Edit details).') + '</p>' +
      '<div class="acc-grid">' + Access.overviewKinds(st).map(function (k) {
        var x = Access.summary(k, st, share), ps = byKind[k] || [], v = KIND_VIEW[k];
        return '<article class="acc-card" style="--c:' + KIND_TINT[k] + '" data-k="' + k + '"><header><span class="acc-ic">' + H.icon(KIND_ICON[k], 18) + '</span><b>' + esc(kindLabel(k)) + '</b><span class="acc-n">' + whoHas(ps, k) + '</span></header>' +
          '<p class="acc-h">' + T('Sees') + '</p>' + lines(x.see) + '<p class="acc-h">' + T('Can') + '</p>' + lines(x.can) +
          '<div class="acc-act">' + (view && v && H.viewChoices().indexOf(v) >= 0 ? '<button class="btn small quiet" data-act="hub:viewas" data-r="' + v + '">' + H.icon(H.ICON.eye, 14) + T('View as') + '</button>' : '') +
          (edit && KIND_PANEL[k] ? '<button class="btn small quiet" data-act="settings:jump" data-to="' + KIND_PANEL[k] + '">' + T('Change') + '</button>' : '') + '</div></article>';
      }).join('') + '</div></section>';
  }
  /** People with a job in one part of the app – chosen in that part, listed here so everything about access is in one place. */
  function jobs(st) {
    var on = function (m) { return H.isOn(m); }, rows = [], ppl = function (ids) { return ids.map(function (id) { return S.get('people', id); }).filter(Boolean); };
    var uniqIds = function (list, f) { var o = []; list.forEach(function (g) { f(g).forEach(function (id) { if (o.indexOf(id) < 0) o.push(id); }); }); return o; };
    if (on('care')) rows.push(['carers', T('Care Group carers'), T('See everyone in their Care Group and message them'), ppl(uniqIds(S.list('careGroups'), function (g) { return g.leaderIds || []; })), '#/care', T('Groups → Care Groups')]);
    if (on('life')) rows.push(['lifelead', T('Midweek Group leaders and co-leaders'), T('Add people to their group, message it and post the week’s links'), ppl(uniqIds(S.list('lifeGroups'), function (g) { return (g.leaderIds || []).concat(Object.keys(g.roles || {}).filter(function (id) { return g.roles[id] === 'coleader'; })); })), '#/life', T('Groups → Midweek Groups')]);
    ['board', 'market'].forEach(function (pt) { if (on(pt)) rows.push(['keepers-' + pt, T(pt === 'board' ? 'Keepers of the Community board' : 'Keepers of the Marketplace'), T('Check every notice or listing before anyone sees it'), ppl(Access.jobHolders('keepers', pt, st, S.list('people').filter(function (p) { return p.active !== false; }))), '#/' + pt, T(pt === 'board' ? 'Community board → More → Keepers' : 'Marketplace → More → Keepers')]); });
    if (on('visits')) rows.push(['carecoord', T('Pastoral care coordinator and deputy'), T('Look after the whole care list'), ppl(Access.holders('careCoord', st)), '#/settings/visits', T('Settings → Pastoral care')],
      ['visitors', T('Pastoral visitors'), T('Visit the people they are named for'), ppl((st.carers || {}).visits || []), '#/settings/visits', T('Settings → Pastoral care')]);
    if (on('library')) rows.push(['librarians', T('Librarians'), T('Lend items and see who has what'), ppl(st.librarianIds || []), '#/library', T('Library')]);
    if (on('rosters')) rows.push(['rosterteam', T('Also told when someone can’t serve'), T('Besides Administrators and Roster coordinators – e.g. the church secretary'), ppl(st.rosterExtra || []), '#/settings/services', T('Settings → Church Services')]);
    if (on('leaders')) rows.push(['council', T('Council members'), T('Open the Archive (minutes, plans, contracts)'), ppl(uniqIds(S.list('leaderBodies').filter(function (b) { return /council/i.test(b.name || ''); }), function (b) { return b.memberIds || []; })), '#/leaders', T('Groups → Leadership')]);
    if (!rows.length) return '';
    return '<section class="panel" id="access-jobs"><h2>' + T('Jobs in one part of the app') + '</h2><p class="hint" style="margin-top:0">' + T('Chosen people, whatever their access. Each is chosen where the job is done.') + '</p>' +
      '<div class="list">' + rows.map(function (r) {
        return '<div class="item acc-job" data-job="' + r[0] + '"><div class="acc-job-top"><b>' + esc(r[1]) + '</b><span class="acc-n">' + whoHas(r[3], r[0]) + '</span></div><small>' + esc(r[2]) + '</small>' +
          (limited() ? '' : '<a class="acc-where" href="' + r[4] + '"><span>' + T('Where:') + '</span> ' + esc(r[5]) + '</a>') + '</div>';
      }).join('') + '</div></section>';
  }
  /** Designated jobs (js/access.js POSITIONS; decided 10 Dec 2026): the children's ministers and the church secretary, chosen here
   *  by name – settings.childMinisterIds and settings.secretaryIds, which the database rules read. Nothing is guessed from roles.
   *  Today they matter for one thing: a message to the librarians from someone under 18 also goes to the first of the children's
   *  ministers, the church secretary and the Senior Pastor (Rector) that has anyone in it (Msg.libraryTo, firestore.rules libNote). */
  function positions(st) {
    var edit = !limited(), finder = window.CareUI && CareUI.finder;
    var one = function (pos) {
      var j = Access.POSITIONS[pos], ids = Access.holders(pos, st);
      var row = function (id) {
        var p = S.get('people', id), name = p ? H.name(p) : T('Someone');
        return '<div class="item">' + (p ? H.avatar(p, 32) : '') + '<span class="grow"><b>' + esc(name) + '</b></span>' +
          (edit ? '<button class="icon-btn ghost" data-act="settings:posout" data-pos="' + pos + '" data-id="' + esc(id) + '" aria-label="' + esc(T('Take {name} out', { name: name })) + '" title="' + esc(T('Delete')) + '">' + H.icon(H.ICON.x, 16) + '</button>' : '') + '</div>';
      };
      var pick = S.find('people', function (p) { return p.active !== false && p.familyRole !== 'child' && !p.binnedAt && !p.mergedInto && ids.indexOf(p.id) < 0; });
      return '<div class="acc-pos" data-pos="' + pos + '"><h3>' + esc(T(j.label)) + '</h3>' +
        (ids.length ? '<div class="list">' + ids.map(row).join('') + '</div>' : '<p class="muted small">' + T('No one yet.') + '</p>') +
        (edit && finder ? '<div style="margin-top:8px">' + finder('pos-' + pos, pick, 'settings:posadd', { pos: pos }, null, T('Add someone: type part of their name')) + '</div>' : '') + '</div>';
    };
    return '<section class="panel" id="access-positions"><h2>' + T('Designated jobs') + '</h2><p class="hint" style="margin-top:0">' +
      T('Chosen people, whatever their access. When someone under 18 writes to the librarians, it also goes to the children’s ministers – or, if there are none, the church secretary; if neither, the Senior Pastor.') + '</p>' +
      one('childMinisters') + one('secretary') + '</section>';
  }
  /** The page: the overview, the jobs, then each choice once – contact details and Care Groups, what Pastors can do, attendees.
   *  The Senior Pastor without the Settings tick sees the overview and the Attendees panel (as before). at: a panel to open at. */
  function renderAccessPage(st, at) {
    if (at) setTimeout(function () { var e = document.getElementById(at); if (e && e.scrollIntoView) e.scrollIntoView({ block: 'start' }); }, 60);
    var chips = limited() ? '' : '<nav class="acc-jump" aria-label="' + esc(T('On this page')) + '">' + [['access-kinds', T('Who can do what')], ['access-jobs', T('Jobs')], ['access-positions', T('Designated jobs')], ['see-others', T('Contact details')], ['see-care', T('Care Groups')], ['pastor-can', T('What Pastors can do')], ['st-att', T('Attendees')]].map(function (c) {
      return '<button type="button" data-act="settings:jump" data-to="' + c[0] + '">' + esc(c[1]) + '</button>'; }).join('') + '</nav>';
    if (limited()) return overview(st) + renderAttendees(st);
    return chips + overview(st) + jobs(st) + positions(st) + renderAccess(st) + renderPastorCan(st) + renderAttendees(st);
  }

  /** People in a care group whom Church Partners don't see on the Care groups page (it lists only the church directory),
   *  and why: [{ p, why: 'notAsked' | 'saidNo' | 'inactive' | 'child' }]. */
  function careHidden() {
    var P = window.PeopleParts, ids = {}, out = [];
    S.list('careGroups').forEach(function (g) { (g.memberIds || []).forEach(function (id) { ids[id] = 1; }); });
    Object.keys(ids).forEach(function (id) {
      var p = S.get('people', id); if (!p || p.firstName === 'Deleted' || p.mergedInto) return;
      var c = P.consentFor(p.id, 'Church directory');
      var why = p.familyRole === 'child' ? 'child' : p.active === false ? 'inactive' : !c ? 'notAsked' : !c.given ? 'saidNo' : '';
      if (why) out.push({ p: p, why: why });
    });
    return out.sort(function (a, b) { return H.name(a.p).localeCompare(H.name(b.p)); });
  }

  /** What Pastors can do: an Administrator ticks the Administrator abilities Pastors may have (settings.pastorCan).
   *  They may also choose the Senior Pastor (Rector, settings.seniorPastorId), who gets their own ticks (settings.seniorCan);
   *  the other Pastors are then shown as Assistant Pastors (Assistant Ministers). Church & Trellis copies the ticks onto each
   *  Pastor's access-list entry, and the database rules check them there. */
  function renderPastorCan(st) {
    var on = st.pastorCan || [], son = st.seniorCan || [], admin = H.can('*'), dis = admin ? '' : ' disabled';
    var pastors = S.find('people', function (p) { return p.appRole === 'pastor' && p.active !== false; }).sort(function (x, y) { return H.name(x) < H.name(y) ? -1 : 1; });
    var sid = st.seniorPastorId || '', senior = sid && pastors.some(function (p) { return p.id === sid; }) ? sid : '';
    var box = function (cls, a, list, label) {
      return '<input type="checkbox" class="' + cls + '" value="' + a[0] + '"' + (list.indexOf(a[0]) >= 0 ? ' checked' : '') + dis + ' aria-label="' + esc(label + ': ' + T(a[1])) + '">';
    };
    var ticks = senior
      ? '<div class="table-wrap"><table class="simple"><thead><tr><th></th><th>' + T('Senior Pastor') + '</th><th>' + T('Assistant Pastors') + '</th></tr></thead><tbody>' +
        H.PASTOR_CAN.map(function (a) {
          return '<tr><td>' + esc(T(a[1])) + '</td><td>' + box('st-sc', a, son, T('Senior Pastor')) + '</td><td>' + (Access.SENIOR_ONLY.indexOf(a[0]) >= 0 ? '<span class="muted">–</span>' : box('st-pc', a, on, T('Assistant Pastors'))) + '</td></tr>';
        }).join('') + '</tbody></table></div>'
      : '<div class="pc-list">' + H.PASTOR_CAN.filter(function (a) { return Access.SENIOR_ONLY.indexOf(a[0]) < 0; }).map(function (a) {
        return '<label class="check"><input type="checkbox" class="st-pc" value="' + a[0] + '"' + (on.indexOf(a[0]) >= 0 ? ' checked' : '') + dis + '><span>' + esc(T(a[1])) + '</span></label>';
      }).join('') + '</div>';
    return '<section class="panel" id="pastor-can"><h2>' + T('What Pastors can do') + '</h2>' +
      '<p class="hint" style="margin-top:0">' + T('Pastors always see and edit everyone’s details, households, children and pastoral notes. Tick what else they may do – up to everything an Administrator does. Medical notes stay with Children’s ministry.') + '</p>' +
      '<label class="field" style="max-width:420px">' + T('Senior Pastor') + '<select id="st-senior"' + dis + '><option value="">' + T('Nobody – all Pastors the same') + '</option>' +
        pastors.map(function (p) { return '<option value="' + esc(p.id) + '"' + (p.id === senior ? ' selected' : '') + '>' + esc(H.name(p)) + '</option>'; }).join('') + '</select>' +
        '<small>' + T('The Pastor who leads the church can have more than the others. The other Pastors are then called Assistant Pastors.') + '</small></label>' +
      ticks + '<p class="hint">' + T('Approving leave can be ticked for the Senior Pastor only: everyone’s leave is seen only by Administrators and the Senior Pastor.') + '</p>' +
      (admin ? '<div class="btns"><button class="btn small soft" data-autosave data-act="settings:pastorcan">' + T('Save') + '</button><button class="btn small quiet" data-act="settings:pastorall">' + T('Tick everything') + '</button></div>' +
        '<p class="hint">' + T('Pastors get the change the next time they open Church & Trellis.') + (Store.isLive() ? ' ' + T('If you have changed the database rules file, publish it again first (FIREBASE-SETUP step 7).') : '') + '</p>'
        : '<p class="hint">' + T('Only an Administrator can change this.') + '</p>') + '</section>';
  }

  /** Today's email suggestions: only people who agreed to email; couples together; late spouses as the People page finds them. */
  function todaysEmails() {
    var E = window.Emails, P = window.PeopleParts; if (!E) return [];
    var today = H.today(), done = {};
    S.list('emailPrompts').forEach(function (r) { if (r.date === today) done[r.id] = true; });
    return E.findEvents(S.list('people'), today, done, {
      canEmail: function (p) { return P ? P.hasConsent(p.id, 'Email') : false; },
      spouseOf: function (p) { var c = P && P.coupleOf(p.id); return c ? S.get('people', c.a === p.id ? c.b : c.a) : null; },
      lateSpouse: function (p) { return P ? P.lateSpouse(p) : null; }
    });
  }
  /** Set a prompt aside for today (sent or not sending); yesterday's are cleared away. */
  function promptDone(evId, why) {
    var E = window.Emails, today = H.today();
    if (E) E.stale(S.list('emailPrompts'), today).forEach(function (r) { S.remove('emailPrompts', r.id); });
    S.put('emailPrompts', { id: evId, date: today, done: why }, why === 'sent' ? 'Opened an email from the day’s prompts' : 'Set aside an email prompt for today');
  }

  function dailyEmailTodos() {
    if (!H.can('settings.manage')) return [];
    var E = window.Emails; if (!E) return [];
    var events = todaysEmails();
    var labels = {
      birthday: TX('Send birthday email to {name}'),
      anniversary: TX('Send wedding anniversary email to {name}'),
      spouseDeath: TX('Send comforting email to {name} (spouse’s death anniversary)'),
      welcomeFirst: TX('Send welcome email to {name} (first visit)'),
      welcomeThreeWeeks: TX('Send 3-week welcome email to {name}')
    };

    return events.map(function (ev) {
      return {
        text: T(labels[ev.type], { name: ev.data.fullName || H.name(ev.person) }),
        href: '#/settings/sendemail/' + encodeURIComponent(ev.id),
        tag: 'Email',
        ev: ev
      };
    });
  }

  function showSendDialog(evId) {
    var E = window.Emails; if (!E) return;
    var st = S.settings();
    var ev = todaysEmails().filter(function (x) { return x.id === evId; })[0];
    if (!ev) {
      H.toast(T('That email prompt is no longer needed or already sent'));
      H.go('home');
      return;
    }

    var templates = E.getTemplates(st);
    var tmpl = templates[ev.type] || {};
    var data = Object.assign({}, ev.data, {
      churchName: st.churchName || '', signOff: st.emailSignOff || st.churchName || ''
    });
    var subject = E.interpolate(tmpl.subject, data);
    var body = E.interpolate(tmpl.body, data);
    var curMethod = E.getMethod(st);

    var html = H.dialogHead(T('Send email to {name}', { name: ev.data.fullName || H.name(ev.person) })) +
      '<div class="dlg-body">' +
      '<div class="two"><label class="field">' + T('To') + '<input id="em-send-to" value="' + esc(ev.recipientEmail) + '" readonly></label>' +
      '<label class="field">' + T('Send using') + methodSelect('em-send-method', curMethod, st) + '</label></div>' +
      '<label class="field req">' + T('Subject') + '<input id="em-send-sub" value="' + esc(subject) + '"></label>' +
      '<label class="field req">' + T('Message') + '<textarea id="em-send-body" rows="10">' + esc(body) + '</textarea></label>' +
      '</div>' +
      '<div class="dlg-foot" style="justify-content:space-between">' +
      '<button class="btn quiet" data-act="settings:dismissemail" data-id="' + esc(ev.id) + '">' + T('Don’t send today') + '</button>' +
      '<div><button class="btn quiet" data-act="hub:close">' + T('Cancel') + '</button> ' +
      '<button class="btn main" data-act="settings:sendemailnow" data-id="' + esc(ev.id) + '">' + T('Open email') + '</button></div>' +
      '</div>';

    H.modal(html, T('Send email'));
  }

  window.ThemePicker = { theme: renderTheme, look: renderLook };   // also drawn on Me → Appearance, for each person's own choice

  H.register({
    id: 'settings', name: 'Settings', desc: 'Church details, apps and access', icon: H.ICON.settings, tint: '#6B625A', roles: ['admin'], perm: 'settings.manage',
    also: function () { return H.isRector() || remindOk() || visitsOk(); },   // the Senior Pastor (Rector): Attendees and the membership application; the roster team: Reminders; Pastoral care's settings: Pastoral care and its reminders
    todos: function (u) {
      return dailyEmailTodos();
    },
    render: function (parts) {
      if (parts && parts[0] === 'sendemail' && parts[1]) {
        setTimeout(function () { showSendDialog(decodeURIComponent(parts[1])); }, 50);
        return render(['emails']);
      }
      return H.can('settings.manage') || H.isRector() || remindOk() || careRemindOk() ? render(parts) : '<p class="empty">' + T('Only Administrators can change settings.') + '</p>';
    },
    after: function () {
      // the box a list is chosen in (findables) stands in for its select: it says "required" too
      [].forEach.call(document.querySelectorAll('.set-c select[required]'), function (s) { var i = s.parentNode.querySelector('.find-in'); if (i) i.setAttribute('aria-required', 'true'); });
      var on = document.querySelector('.set-link.on');   // phones: the topic strip shows the open topic
      if (on && window.matchMedia && matchMedia('(max-width: 860px)').matches && on.scrollIntoView) on.scrollIntoView({ block: 'nearest', inline: 'center' });
      var ws = document.getElementById('wd-set');
      if (ws) ws.addEventListener('change', function () {   // fill in the set's words, to save or change
        var w = Wording.words({ wording: { set: ws.value } });
        document.querySelectorAll('.wd-1').forEach(function (i) { i.value = w[i.dataset.k][0]; });
        document.querySelectorAll('.wd-2').forEach(function (i) { i.value = w[i.dataset.k][1]; });
        var ap = document.querySelector('.wd-admin-preset'); if (ap) ap.value = w.admin[0];
      });
      var adminPreset = document.querySelector('.wd-admin-preset');
      if (adminPreset) adminPreset.addEventListener('change', function () {
        if (!adminPreset.value) return;
        var a = document.querySelector('.wd-1[data-k="admin"]'), b = document.querySelector('.wd-2[data-k="admin"]');
        if (a) a.value = adminPreset.value;
        if (b) b.value = adminPreset.value === 'Administrator' ? 'Administrators' : adminPreset.value + 's';
      });
      var wsv = document.getElementById('wd-service');
      if (wsv) wsv.addEventListener('change', function () {   // Service / Meeting / Gathering
        var m = Wording.SERVICE[wsv.value]; if (!m) return;
        var a = document.querySelector('.wd-1[data-k="service"]'), b = document.querySelector('.wd-2[data-k="service"]'); if (a) a.value = m[0]; if (b) b.value = m[1];
      });
      var wm = document.getElementById('wd-music');
      if (wm) wm.addEventListener('change', function () {   // Worship / Music / Praise: fill in the three words
        var m = Wording.MUSIC[wm.value]; if (!m) return;
        Object.keys(m).forEach(function (k) { var a = document.querySelector('.wd-1[data-k="' + k + '"]'), b = document.querySelector('.wd-2[data-k="' + k + '"]'); if (a) a.value = m[k][0]; if (b) b.value = m[k][1]; });
      });
      var plHide = document.getElementById('st-place-hide');
      if (plHide) plHide.addEventListener('change', function () {   // off is one tap; on asks for a reason first (a deliberate choice, not a default)
        var cur = ChurchPlace.current(S.settings());
        if (!cur) return;
        if (cur.hidden && !plHide.checked) { S.setSettings({ location: ChurchPlace.unhide(S.settings()) }, 'Location: shared with other churches again'); hiding = false; H.render(); H.toast(T('Saved')); }
        else { hiding = plHide.checked; H.render(); }
      });
      var aiOn = document.getElementById('st-ai'), aiModel = document.getElementById('st-ai-model');
      var saveAi = function () {
        var m = String(aiModel.value || '').trim(); if (!/^[a-z0-9][a-z0-9.\-]{2,60}$/i.test(m)) { aiModel.value = (S.settings().ai || {}).model || AskAI.MODEL; return; }
        S.setSettings({ ai: { on: aiOn.checked, model: m } }, (aiOn.checked ? 'AI for Ask switched on' : 'AI for Ask switched off') + ' (' + m + ')'); H.toast(aiOn.checked ? 'AI switched on' : 'AI switched off');
      };
      if (aiOn) aiOn.addEventListener('change', saveAi);
      if (aiModel) aiModel.addEventListener('change', saveAi);
      document.querySelectorAll('.st-mod').forEach(function (b) {
        b.addEventListener('change', function () {
          var m = Object.assign({}, S.settings().modules); m[b.value] = b.checked;
          if (b.value === 'library') m.archive = b.checked;
          S.setSettings({ modules: m }, (b.checked ? 'Switched on ' : 'Switched off ') + b.value);
          H.toast(T(b.checked ? 'Switched on' : 'Switched off – its card is hidden')); H.render();
        });
      });
    },
    actions: {
      tpl: function (el) { if (maySaveTemplates()) openTemplate(el.dataset.k); },
      tplsave: function (el) { saveTemplate(el.dataset.k); },
      tpldecl: function (el) { var t = document.getElementById('tpl-decl'); if (t) t.value = window.PeopleParts.DECL[el.dataset.k]; },
      /** From the Membership form card to its panel on Settings → Membership application. */
      tplgo: function (el) {
        var to = el.dataset.to; location.hash = '#/settings/application';
        setTimeout(function () { var e = document.getElementById(to); if (e && e.scrollIntoView) e.scrollIntoView({ block: 'start' }); }, 150);
      },
      saveemails: function () {
        var E = window.Emails; if (!E) return;
        var keys = ['birthday', 'anniversary', 'spouseDeath', 'welcomeFirst', 'welcomeThreeWeeks'];
        var templates = {};
        keys.forEach(function (k) {
          var subEl = document.getElementById('em-sub-' + k);
          var bodyEl = document.getElementById('em-body-' + k);
          templates[k] = {
            subject: subEl ? subEl.value.trim() : '',
            body: bodyEl ? bodyEl.value.trim() : ''
          };
        });
        var methEl = document.getElementById('em-method');
        var method = methEl ? methEl.value : 'mail', val = function (id) { var e = document.getElementById(id); return e ? e.value.trim() : ''; };
        S.setSettings({ emailTemplates: templates, emailMethod: method, emailOffice: val('em-office'), emailGmail: val('em-gmail'), emailSignOff: val('em-sign') }, 'Saved email templates');
        H.render(); H.toast(T('Email templates saved'));
      },
      resetemails: function () {
        var E = window.Emails; if (!E) return;
        S.setSettings({ emailTemplates: null }, 'Reset email templates to defaults');
        H.render(); H.toast(T('Reset to defaults'));
      },
      dismissemail: function (el) {
        var evId = el.dataset.id; if (!evId) return;
        promptDone(evId, 'skipped');
        H.closeModal();
        H.render();
        H.toast(T('Prompt dismissed for today'));
      },
      sendemailnow: function (el) {
        var evId = el.dataset.id; if (!evId) return;
        var E = window.Emails; if (!E) return;
        var to = (document.getElementById('em-send-to') || {}).value || '';
        var method = (document.getElementById('em-send-method') || {}).value || 'mail';
        var subject = (document.getElementById('em-send-sub') || {}).value || '';
        var body = (document.getElementById('em-send-body') || {}).value || '';

        var url = E.makeSendUrl(method, {
          to: to,
          subject: subject,
          body: body,
          from: (S.settings() || {}).emailGmail || ''
        });

        promptDone(evId, 'sent');   // the prompt goes for today

        H.closeModal();
        H.render();

        if (method === 'gmail') {
          window.open(url, '_blank', 'noopener,noreferrer');
        } else {
          location.href = url;
        }
        H.toast(T('Opening email…'));
      },
      /** Access and roles: go to one of its panels (a button, so the address stays on the page). */
      jump: function (el) { var e = document.getElementById(el.dataset.to); if (e && e.scrollIntoView) e.scrollIntoView({ behavior: 'smooth', block: 'start' }); },
      pastorcan: function () {
        if (!H.can('*')) return;
        var ticked = function (cls) {
          var on = [].slice.call(document.querySelectorAll('.' + cls + ':checked')).map(function (c) { return c.value; });
          return H.PASTOR_CAN.filter(function (a) { return on.indexOf(a[0]) >= 0; }).map(function (a) { return a[0]; });
        };
        var st = S.settings() || {}, sel = document.getElementById('st-senior'), sid = sel ? sel.value : '', names = ticked('st-pc');
        var upd = { pastorCan: names, seniorPastorId: sid }, say = (sid ? 'Assistant Pastors' : 'What Pastors can do') + ': ' + (names.join(', ') || 'nothing extra');
        if (sid) {
          // A Senior Pastor just chosen starts with what the Pastors could already do; after that, their own ticks
          upd.seniorCan = document.querySelector('.st-sc') ? ticked('st-sc') : (st.seniorCan && st.seniorPastorId ? st.seniorCan : names).slice();
          var sp = S.get('people', sid);
          say = 'Senior Pastor: ' + (sp ? H.name(sp) : sid) + ' (' + (upd.seniorCan.join(', ') || 'nothing extra') + '); ' + say;
        } else upd.seniorCan = [];
        S.setSettings(upd, say);
        S.syncPastors(); H.render(); H.toast(T('Saved'));
      },
      attendees: function () {
        if (limited() && !H.isRector()) return;
        var on = [].map.call(document.querySelectorAll('.st-att:checked'), function (c) { return c.value; }), was = Msg.attendeeCan(S.settings());
        if (!document.querySelector('.st-att[value="board"]') && was.indexOf('board') >= 0) on.push('board');   // the row is hidden while the board is off: keep what was chosen
        var n = on.indexOf('board') >= 0 && was.indexOf('board') < 0 ? boardNotices() : 0;
        if (n) {   // switching the board on for attendees: say what they will be able to read, and let the church think again
          H.modal(H.dialogHead(T('Let attendees see the board?'), '') + '<div class="dlg-body"><p>' + esc(T('{n} notices are on the board now. They were pinned when only Church Partners could see them. Attendees will be able to read them, with the names and any phone numbers on them.', { n: n })) + '</p></div>' +
            '<div class="dlg-foot"><button class="btn quiet" data-act="hub:close">' + T('Cancel') + '</button><button class="btn main" data-act="settings:attendeesgo" data-on="' + esc(on.join(',')) + '">' + T('Let attendees see the board') + '</button></div>', T('Let attendees see the board?'));
          return;
        }
        S.setAttendeeCan(on, 'What attendees may do: ' + (on.join(', ') || 'nothing beyond their own page and messages'));
        H.render(); H.toast(T('Saved'));
      },
      /** The warning's "Let attendees see the board": save the ticks that were chosen. */
      attendeesgo: function (el) {
        if (limited() && !H.isRector()) return;
        var on = (el.dataset.on || '').split(',').filter(function (v) { return Access.ATTENDEE_OPTIONS.indexOf(v) >= 0; });
        S.setAttendeeCan(on, 'What attendees may do: ' + (on.join(', ') || 'nothing beyond their own page and messages') + ' (the church was told how many notices they would read)');
        H.closeModal(); H.render(); H.toast(T('Saved'));
      },
      ministerroles: function () {
        if (!H.can('*') && !H.can('settings.manage')) return;
        var on = [].map.call(document.querySelectorAll('.st-minister-role:checked'), function (c) { return c.value; });
        S.setSettings({ ministerRoles: on }, 'Ministry roles the church uses: ' + (on.join(', ') || 'none'));
      },
      pastorall: function () { document.querySelectorAll('.st-pc, .st-sc').forEach(function (c) { c.checked = true; }); var c = document.querySelector('.st-pc'); if (c) c.dispatchEvent(new Event('change', { bubbles: true })); },
      /** Who is in a care group but not in the church directory, by reason, with a link to each. */
      carehidden: function () {
        var all = careHidden();
        var groups = [['notAsked', TX('Church directory not asked yet'), TX('“Record that they agreed” records it for Church Partners; for anyone else, record their answer on their profile (Consent).')],
          ['saidNo', TX('Said no to sharing their contact details'), TX('They stay hidden unless they change their mind (their profile → Consent).')],
          ['inactive', TX('No longer active'), TX('Take them out of their Care Group, or mark them active again.')],
          ['child', TX('Children'), TX('Children are never shown to other members.')]];
        H.modal(H.dialogHead(T('In Care Groups, but not in the church directory'), TN('{n} person', '{n} people', all.length)) + '<div class="dlg-body">' + groups.map(function (gr) {
          var ps = all.filter(function (x) { return x.why === gr[0]; }); if (!ps.length) return '';
          return '<h3 style="margin:14px 0 4px">' + esc(T(gr[1])) + ' (' + ps.length + ')</h3><p class="hint" style="margin:0 0 6px">' + esc(T(gr[2])) + '</p><div class="list">' +
            ps.map(function (x) { return '<a class="item" href="#/people/p/' + esc(x.p.id) + '" data-act="hub:close">' + H.avatar(x.p, 28) + '<span class="grow"><b>' + esc(H.name(x.p)) + '</b>' + (x.p.category ? '<small>' + esc(T(x.p.category)) + '</small>' : '') + '</span></a>'; }).join('') + '</div>';
        }).join('') + '</div>', T('In Care Groups, but not in the church directory'));
      },
      /** Church Partners with no Contact details answer recorded: they agreed when they became Church Partners. */
      partnersagree: function (el) {
        var ps = window.PeopleParts.partnersUnrecorded(); if (!ps.length) return;
        if (!H.confirmBtn(el, T('Click again: record it for them'))) return;
        ps.forEach(function (p) { window.PeopleParts.partnerAgrees(p, ''); });
        H.render(); H.toast(T('Recorded.'));
      },
      see: function () {
        var see = {}; window.PeopleParts.TIERS.forEach(function (t) { see[t[0]] = []; });
        document.querySelectorAll('.st-see').forEach(function (b) { if (b.checked) see[b.dataset.t].push(b.value); });
        var say = window.PeopleParts.TIERS.map(function (t) { return t[0] + ': ' + (see[t[0]].length ? see[t[0]].join(', ') : 'name only'); }).join('; ');
        var care = [].slice.call(document.querySelectorAll('.st-care:checked')).map(function (b) { return b.value; });
        var ownBox = document.querySelector('.st-careown'), own = ownBox ? ownBox.checked : (S.settings() || {}).seeCareOwn !== false;
        var pplBox = document.querySelector('.st-careppl'), ppl = pplBox ? pplBox.checked : S.careOnPeople();
        S.setSettings({ seeOthers: see, seeCare: care, seeCareOwn: own, careOnPeople: ppl }, 'Who can see what (contact details): ' + say + '. Care groups: ' + (care.join(', ') || 'Administrators and Pastors only') +
          '; members see ' + (own ? 'everyone in their own group' : 'only the carers of their own group') + '; members ' + (ppl ? 'see' : 'don’t see') + ' a person’s care group on their page');
        S.resyncDirectory();   // everyone's shared contact details, as now allowed
        H.render(); H.toast(T('Saved'));
      },
      season: function (el) {
        var id = el.dataset.v, off = (S.settings().seasonsOff || []).filter(function (x) { return x !== id; });
        if (!el.checked) off.push(id);
        S.setSettings({ seasonsOff: off }, 'Appearance: pictures for the church year – ' + Seasons.nameOf(id) + (el.checked ? ' on' : ' off'));
        H.render(); H.toast(T('Saved'));
      },
      look: function (el) {
        var d = el && el.dataset && el.dataset.v, v = d === 'plain' || d === 'line' ? d : 'watercolour';
        if ((window.Banners ? Banners.look(S.settings()) : 'watercolour') === v) { H.toast(T('Saved')); return; }
        S.setSettings({ look: v }, 'Appearance: page pictures – ' + (v === 'plain' ? 'plain (the original look)' : v === 'line' ? 'warm line art' : 'soft watercolour'));
        H.render(); H.toast(T('Saved'));
      },
      theme: function () {
        var hex = (document.getElementById('th-hex').textContent || '').trim().toUpperCase(); if (!/^#[0-9A-F]{6}$/.test(hex)) return;
        var cur = S.settings().theme || {};
        if (cur.id === 'custom' && String(cur.color).toUpperCase() === hex) { H.toast(T('Saved')); return; }
        S.setSettings({ theme: { id: 'custom', color: hex } }, 'Appearance: the church’s colour is now ' + hex);
        H.applyTheme(H.themeFor(S.settings())); H.render(); H.toast(T('Saved'));
      },
      name: function () {
        var st = S.settings(), n = document.getElementById('st-name').value.trim(), c = document.getElementById('st-country').value, say = [];
        var curEl = document.getElementById('st-currency'), newCur = curEl ? curEl.value : '', patch = { churchName: n, country: c };
        if (!n) { H.toast(T('Give the church a name'), true); return; }
        if (n !== st.churchName) say.push('Renamed the church');
        if (c !== Countries.church(st).code) say.push('Country: ' + Countries.find(c).name);
        if (newCur && window.Coffee && newCur !== Coffee.confirmed(st)) {
          patch.currency = newCur; say.push('Currency confirmed: ' + newCur + ' (' + Coffee.currency(newCur).sym.trim() + ')');
        }
        if (say.length) S.setSettings(patch, say.join('; '));
        H.render(); H.toast(T('Saved'));
      },
      saveplace: function () {
        var st = S.settings(), box = document.getElementById('st-gps'), co = Countries.church(st);
        // the page may have been drawn again while OpenStreetMap was asked: find the line afresh
        var tell = function (m, bad) { placeSaid = { text: m, bad: !!bad }; var el = document.getElementById('st-gps-say'); if (el) { el.textContent = m; el.classList.toggle('bad', !!bad); } };
        var oops = function (m) { tell(m, true); H.toast(m, true); };
        placeTyped = box.value; placeSaid = null;
        var gt = (box.value || '').replace(/\s+/g, ' ').trim(), gp = Countries.parseGps(gt);
        if (gp.error === 'empty') { oops(T('Please give the latitude and longitude of your church.')); return; }
        if (gp.error) {
          oops(T(gp.error === 'minutes' ? 'Please use decimal numbers, like -29.4833, 30.2333 – not degrees and minutes. In Google Maps, press and hold the spot and tap the numbers to copy them.' :
            gp.error === 'range' ? 'Latitude (the first number) can only be between -90 and 90, and longitude (the second) between -180 and 180.' :
            gp.error === 'swapped' ? 'The two numbers look the wrong way round: latitude (north or south) comes first, then longitude (east or west).' :
            'Please type the latitude and longitude as two numbers, like -29.4833, 30.2333.')); return;
        }
        var chk = Countries.gpsCheck(gp.lat, gp.lng, co.code);
        if (chk && chk.kind === 'flip') { oops(T('That spot isn’t in {country}. Did you mean {fix}? South of the equator and west of Greenwich the number has a minus sign.', { country: co.name, fix: Countries.gpsText(chk.lat, chk.lng) })); return; }
        tell(T('Checking with OpenStreetMap…'));
        ChurchPlace.check(gp.lat, gp.lng, co.code, function (u) { return fetch(u, { headers: { Accept: 'application/json' }, cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }); }).then(function (res) {
          if (!res.ok) {
            oops(res.kind === 'offline' ? T('Church & Trellis could not reach OpenStreetMap just now, so the spot could not be checked. Please try again when you have a signal.') :
              res.kind === 'country' ? T('OpenStreetMap places that spot in {found}, but your church’s country above is {country}. Check the numbers and their minus signs, or change the country and save it first.', { found: res.found, country: co.name }) :
              res.kind === 'sea' ? T('OpenStreetMap does not place that spot on land. Please check the numbers and their minus signs (south and west are negative).') :
              T('OpenStreetMap gave an answer that could not be used. Please try again.'));
            return;
          }
          placeSaid = null; pendingPlace = { lat: gp.lat, lng: gp.lng, place: res.place };   // not saved yet: the church confirms the pin on the map first
          H.render(); H.toast(T('Look at the map and confirm it'));
        });
      },
      placehide: function (b) {
        var l = ChurchPlace.hide(S.settings(), b && b.dataset && b.dataset.reason, H.today()); if (!l) return;
        S.setSettings({ location: l }, 'Location: kept from other churches (' + l.hiddenReason + ')'); hiding = false; H.render(); H.toast(T('Saved'));
      },
      placeconfirm: function () {
        if (!pendingPlace) return;
        var p = pendingPlace; pendingPlace = null; placeTyped = null; placeSaid = null;
        S.setSettings({ location: ChurchPlace.save(S.settings(), p, H.today()) }, 'Church location set (' + p.place + ')');
        H.render(); H.toast(T('Saved'));
      },
      placeundo: function () { pendingPlace = null; H.render(); },
      placehidecancel: function () { hiding = false; H.render(); },
      placekeep: function () { S.setSettings({ location: ChurchPlace.reviewed(S.settings(), H.today()) }, 'Location: still kept from other churches'); H.render(); H.toast(T('Saved')); },
      placeshare: function () { S.setSettings({ location: ChurchPlace.unhide(S.settings()) }, 'Location: shared with other churches again'); H.render(); H.toast(T('Saved')); },
      savewords: function () {
        var set = document.getElementById('wd-set').value, base = Wording.words({ wording: { set: set } }), custom = {}, renamed = [];
        document.querySelectorAll('.wd-1').forEach(function (i) {
          var k = i.dataset.k, one = i.value.trim(), many = (document.querySelector('.wd-2[data-k="' + k + '"]').value || '').trim() || one;
          if (!one) { one = base[k][0]; many = base[k][1]; }
          if (one !== base[k][0] || many !== base[k][1]) { custom[k] = [one, many]; renamed.push(one); }
        });
        S.setSettings({ wording: { set: set, custom: custom } }, 'Terminology (Church Words): ' + Wording.SETS[set].name + (renamed.length ? ' (own words: ' + renamed.join(', ') + ')' : ''));
        H.render(); H.toast(T('Wording saved'));
      },
      addslot: function () {
        var sl = Serving.savedSlots(S.settings()), time = document.getElementById('sl-time').value, label = document.getElementById('sl-label').value.trim(), venue = document.getElementById('sl-venue').value.trim(), day = +document.getElementById('sl-day').value;
        if (!time || !label) { H.toast(T('Give the service a time and a name'), true); return; }
        if (sl.some(function (x) { return !x.removed && x.time === time && (x.day || 0) === day && (x.venue || '').toLowerCase() === venue.toLowerCase(); })) { H.toast(T('That service is already there'), true); return; }
        sl.push({ id: Serving.newSlotId(time, venue, sl), label: label, day: day, time: time, venue: venue });
        S.setSettings({ serviceSlots: sl }, 'Added a regular service: ' + label + (venue ? ' at ' + venue : ''));
        H.render(); H.toast(T('Service added'));
      },
      // Switched on: everyone's copy of an address that this app may keep is made now (Store.careTick), not at the next 15-minute tick
      pushkey: function (el) { PushUI.settingsActions.pushkey(el); }, pushkeyyes: function (el) { PushUI.settingsActions.pushkeyyes(el); }, pushcopy: function (el) { PushUI.settingsActions.pushcopy(el); },
      pushtoggle: function (el) { PushUI.settingsActions.pushtoggle(el); }, pushwait: function (el) { PushUI.settingsActions.pushwait(el); },
      careremind: function (el) {
        var on = el.dataset.v === 'on';   // "Saved" only once it is; refused, the store has said so and the switch shows its true state again
        S.setSettings({ careRemindOn: on }, 'Pastoral care: careRemindOn changed').then(function () {
          H.render(); H.toast(T('Saved'));
          if (on) try { S.careTick(I18n.get()); } catch (e) { console.error('care reminders', e); }
        }, function () { H.render(); });
      },
      remindtoggle: function (el) { var on = el.dataset.v === 'on', p = S.setReminders({ remindOn: on }); remindDone(p); if (on) p.then(function () { try { S.remindTick(I18n.get()); } catch (e) { console.error('reminders', e); } }, function () {}); },   // switched on: the robot's copies are made now, not at the next 15-minute tick
      remindsave: function () { var f = remindRead(); if (remindTry(f, 'rm-err')) remindDone(S.setReminders(f)); },
      smssave: function () {
        var lim = document.getElementById('rm-smsLimit').value, f = { smsOn: document.getElementById('rm-smsOn').checked, smsLimit: lim === '' ? NaN : Number(lim) };
        if (remindTry(f, 'rm-sms-err')) remindDone(S.setSms(f));
      },
      delslot: function (el) {
        var sl = Serving.savedSlots(S.settings()), x = sl.filter(function (y) { return y.id === el.dataset.id; })[0]; if (!x) return;
        if (!H.confirmBtn(el, '✕?')) return;
        S.setSettings({ serviceSlots: sl.filter(function (y) { return y.id !== x.id; }) }, 'Removed the regular service ' + x.label + (x.venue ? ' at ' + x.venue : '') + ' (rosters already made stay)');
        H.render(); H.toast(T('Removed'));
      },
      crewview: function (el) { S.setSettings({ crewView: !!el.checked }, 'Volunteers see who else is serving at their services: ' + (el.checked ? 'on' : 'off')); H.toast(T('Saved')); },
      rtadd: function (el) {
        var p = S.get('people', el.dataset.id), ids = ((S.settings() || {}).rosterExtra || []).slice(); if (!p || ids.indexOf(p.id) >= 0) return;
        if (!mayHear(p)) { H.toast(T('Only an Administrator can add a Pastor here.')); return; }
        if (isPastor(p) && !el.dataset.sure) {   // a Pastor would read the reasons people give: say so first
          var ask = T('{name} is a Pastor', { name: H.name(p) });
          H.modal(H.dialogHead(ask, '') + '<div class="dlg-body"><p>' + esc(T('If you add them, they are told when someone can’t serve, and can read the reason that person gives. It may be about health or family.')) + '</p><p>' + esc(T('Pastors don’t see these reasons otherwise.')) + '</p></div>' +
            '<div class="dlg-foot"><button class="btn quiet" data-act="hub:close">' + T('Cancel') + '</button><button class="btn main" data-act="settings:rtadd" data-sure="1" data-id="' + esc(p.id) + '">' + esc(T('Add {name}', { name: H.name(p) })) + '</button></div>', ask);
          return;
        }
        if (el.dataset.sure) H.closeModal();
        ids.push(p.id); S.setRosterExtra(ids, H.name(p) + ' now hears about roster replies'); H.render(); H.toast(T('{name} added', { name: H.name(p) }));
      },
      // Designated jobs (Access.POSITIONS): an Administrator (or whoever may change Settings) chooses who holds them
      posadd: function (el) {
        var j = Access.POSITIONS[el.dataset.pos], p = S.get('people', el.dataset.id), st = S.settings() || {}; if (!j || !p || limited()) return;
        var ids = Access.holders(el.dataset.pos, st); if (ids.indexOf(p.id) >= 0) return;
        var ch = {}; ch[j.key] = ids.concat([p.id]); S.setSettings(ch, H.name(p) + ' is now a ' + j.one);
        H.render(); H.toast(T('{name} added', { name: H.name(p) }));
      },
      posout: function (el) {
        var j = Access.POSITIONS[el.dataset.pos], p = S.get('people', el.dataset.id), st = S.settings() || {}; if (!j || limited()) return;
        var ch = {}; ch[j.key] = Access.holders(el.dataset.pos, st).filter(function (x) { return x !== el.dataset.id; });
        S.setSettings(ch, (p ? H.name(p) : 'Someone') + ' is no longer a ' + j.one); H.render();
      },
      rtout: function (el) {
        var p = S.get('people', el.dataset.id), ids = ((S.settings() || {}).rosterExtra || []).filter(function (x) { return x !== el.dataset.id; });
        S.setRosterExtra(ids, (p ? H.name(p) : 'Someone') + ' no longer hears about roster replies'); H.render();
      }
    }
  });
})();
