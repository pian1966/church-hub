/* Church & Trellis – People: the list of people (sort, filters) and Church at a glance (Administrators). */
(function (P) {
  'use strict';
  var H = Hub, esc = H.esc, S = Store, T = I18n.t, TN = I18n.tn;
  var TX = function (s) { return s; };   // a text kept in a list, translated where it is shown (the language test checks it)
  var MARITAL = P.MARITAL, SORTS = P.SORTS, state = P.state;
  // From the other People files (each looked up when called)
  function addressLines() { return P.addressLines.apply(this, arguments); }
  function age() { return P.age.apply(this, arguments); }
  function canBasic() { return P.canBasic.apply(this, arguments); }
  function canDup() { return P.canDup.apply(this, arguments); }
  function canSeeAll() { return P.canSeeAll.apply(this, arguments); }
  function catTags() { return P.catTags.apply(this, arguments); }
  function deceased() { return P.deceased.apply(this, arguments); }
  function familyOf() { return P.familyOf.apply(this, arguments); }
  function hasConsent() { return P.hasConsent.apply(this, arguments); }
  function householdNames() { return P.householdNames.apply(this, arguments); }
  function isMe() { return P.isMe.apply(this, arguments); }
  function known() { return P.known.apply(this, arguments); }
  function lateSuggestions() { return P.lateSuggestions.apply(this, arguments); }
  function visiblePeople() { return P.visiblePeople.apply(this, arguments); }

  /* ---------- church at a glance (Administrators): numbers only, no names ---------- */
  var AGE_BANDS = [[0, 5, '0–5'], [6, 12, '6–12'], [13, 17, '13–17'], [18, 29, '18–29'], [30, 44, '30–44'], [45, 59, '45–59'], [60, 74, '60–74'], [75, 200, '75+']];
  function pct(n, of) { return of ? Math.round(n / of * 100) : 0; }
  /** One bar per row: label, bar (length = share of the largest), number and share written out. */
  function bars(title, rows, total, note) {
    var max = Math.max.apply(null, rows.map(function (r) { return r[1]; }).concat([1]));
    title = T(title);
    return '<section class="panel glance"><h3>' + esc(title) + '</h3><div class="sbars" role="table" aria-label="' + esc(title) + '">' + rows.map(function (r) {
      var w = Math.round(r[1] / max * 100), tip = T(r[0]) + ': ' + r[1] + (total ? ' (' + pct(r[1], total) + '%)' : '');
      return '<div class="sbar" role="row" title="' + esc(tip) + '"><span role="cell" class="sbar-l">' + esc(T(r[0])) + '</span><span role="cell" class="sbar-t" aria-hidden="true"><i style="width:' + (r[1] ? Math.max(w, 2) : 0) + '%"></i></span>' +
        '<span role="cell" class="sbar-v">' + r[1] + (total ? ' <small>' + pct(r[1], total) + '%</small>' : '') + '</span></div>';
    }).join('') + '</div>' + (note ? '<p class="hint">' + note + '</p>' : '') + '</section>';
  }
  function renderStats() {
    var t = H.today(), yearAgo = LeaveCore.iso(LeaveCore.addDays(LeaveCore.parse(t), -365)), weeks8 = LeaveCore.iso(LeaveCore.addDays(LeaveCore.parse(t), -56));
    var all = S.find('people', function (p) { return p.firstName !== 'Deleted'; }), act = all.filter(function (p) { return p.active !== false; });
    var adults = act.filter(function (p) { return p.familyRole !== 'child'; }), kids = act.filter(function (p) { return p.familyRole === 'child'; });
    var count = function (list, fn) { return list.filter(fn).length; };
    // families with at least one active person
    var famSize = {}; act.forEach(function (p) { if (p.familyId) famSize[p.familyId] = (famSize[p.familyId] || 0) + 1; });
    var fams = Object.keys(famSize), withKids = fams.filter(function (f) { return kids.some(function (k) { return k.familyId === f; }); }).length;
    var newPeople = count(act, function (p) { return (p.createdAt || '').slice(0, 10) >= yearAgo; });
    var left = count(all, function (p) { return p.active === false && !p.deceasedAt && !p.binnedAt && (p.archivedAt || '') >= yearAgo; }), died = count(all, function (p) { return (p.deceasedAt || '') >= yearAgo; });
    // ages
    var ages = AGE_BANDS.map(function (b) { return [b[2], 0]; }), noAge = 0;
    act.forEach(function (p) { var a = age(p); if (a === '') { noAge++; return; } AGE_BANDS.forEach(function (b, i) { if (a >= b[0] && a <= b[1]) ages[i][1]++; }); });
    var withAge = act.length - noAge;
    // categories, marital status
    var cats = ['Church Partner', 'Attender', 'Visiting Minister', 'Staff'].map(function (c) { return [c, count(act, function (p) { return p.category === c; })]; });
    var mar = MARITAL.map(function (m) { return [m, count(adults, function (p) { return p.maritalStatus === m; })]; }).filter(function (r) { return r[1] || r[0] === 'Married' || r[0] === 'Single'; });
    mar.push([TX('Not recorded'), count(adults, function (p) { return !p.maritalStatus; })]);
    // family sizes
    var sizes = [[TX('1 person'), 0], ['2', 0], ['3', 0], ['4', 0], [TX('5 or more'), 0]];
    fams.forEach(function (f) { var n = famSize[f]; sizes[Math.min(n, 5) - 1][1]++; });
    var single = count(adults, function (p) { return !p.familyId; });
    // consent (POPIA)
    var cons = ['Church records', 'Email', 'SMS', 'Church directory', 'Photos'].map(function (pur) {
      var who = pur === 'Church records' || pur === 'Photos' ? act : adults;
      return [P.purposeName(pur), count(who, function (p) { return hasConsent(p.id, pur); }), who.length];
    });
    // serving
    var onTeam = {}; S.list('skills').forEach(function (k) { onTeam[k.personId] = 1; });
    var served = {}; S.list('assignments').forEach(function (a) { var sv = S.get('services', a.serviceId); if (sv && sv.date >= weeks8 && sv.date <= t && a.status !== 'declined') served[a.personId] = 1; });
    var serving = [[TX('In a serving department'), count(adults, function (p) { return onTeam[p.id]; })], [TX('Served in the last 8 weeks'), count(adults, function (p) { return served[p.id]; })], [TX('Not in a department'), count(adults, function (p) { return !onTeam[p.id]; })]];

    var tile = function (label, n, sub) { return '<div class="stat"><span>' + esc(T(label)) + '</span><b>' + n + '</b>' + (sub ? '<span>' + esc(sub) + '</span>' : '') + '</div>'; };
    return '<details class="glance-wrap" id="pp-stats"' + (state.statsOpen ? ' open' : '') + '><summary><b>' + T('Church at a glance') + '</b> <span class="muted small">' + T('· Administrators only · numbers, no names') + '</span></summary>' +
      '<div class="stats" style="margin-top:12px">' + tile(TX('People'), act.length, TN('{n} adult', '{n} adults', adults.length) + ' · ' + TN('{n} child', '{n} children', kids.length)) + tile(TX('Households'), fams.length, T('{n} with children', { n: withKids })) +
      tile(TX('Added in the last 12 months'), newPeople, '') + tile(TX('Left or died (12 months)'), left + died, T('{n} left', { n: left }) + ' · ' + T('{n} died', { n: died })) + '</div>' +
      '<div class="glance-grid">' +
      bars(TX('Age groups'), ages, withAge, noAge ? TN('{n} person has no birthday recorded and isn’t counted here.', '{n} people have no birthday recorded and aren’t counted here.', noAge) : '') +
      bars(TX('Church partners, attenders, visiting ministers and staff'), cats, act.length) +
      bars(TX('Marital status (adults)'), mar, adults.length) +
      bars(TX('Household size'), sizes, fams.length, single ? TN('{n} adult isn’t in a household.', '{n} adults aren’t in a household.', single) : '') +
      '<section class="panel glance"><h3>' + esc(T('Consent ({law})', { law: PrivacyLaw.forChurch(S.settings()).short })) + '</h3><div class="sbars">' + cons.map(function (c) {
        var w = pct(c[1], c[2]);
        return '<div class="sbar" title="' + esc(T(c[0]) + ': ' + T('{n} of {total}', { n: c[1], total: c[2] }) + ' (' + w + '%)') + '"><span class="sbar-l">' + esc(T(c[0])) + '</span><span class="sbar-t" aria-hidden="true"><i style="width:' + w + '%"></i></span><span class="sbar-v">' + w + '% <small>' + c[1] + '/' + c[2] + '</small></span></div>';
      }).join('') + '</div><p class="hint">' + T('Share of people who agreed. Email, SMS and directory: adults only.') + '</p></section>' +
      bars(TX('Serving (adults)'), serving, adults.length) +
      '</div>' + (window.HealthUI ? HealthUI.card(true) : '') + '<p class="hint" style="margin:4px 0 18px">' + T('Active people only. Counts update as records change.') + '</p></details>';
  }

  /** People who died, with the date typed in front of their name ("2024-08-22-Mike Andrew"): the name is tidied and the date
   *  becomes the date they died – unless a different date of death was already recorded on purpose (not just the import day). */
  function tidyDeathDates() {
    var E = window.ElvantoImport, n = 0;
    if (!E || !E.datedName) return 0;
    S.list('people').slice().forEach(function (p) {
      if (!(deceased(p) || p.category === 'Deceased')) return;
      var q = null, date = '';
      ['firstName', 'preferredName', 'lastName'].forEach(function (k) {
        var dn = E.datedName(p[k]); if (!dn || (!dn.name && k === 'firstName' && !p.lastName)) return;
        q = q || JSON.parse(JSON.stringify(p)); q[k] = dn.name; date = date || dn.date;
      });
      if (!q) return;
      if (!q.firstName && q.lastName) { var parts = q.lastName.split(' '); if (parts.length > 1) { q.firstName = parts.shift(); q.lastName = parts.join(' '); } }
      if (!q.deceasedAt || q.deceasedAt === (q.createdAt || '').slice(0, 10) || q.deceasedAt >= date) q.deceasedAt = date;
      S.put('people', q); n++;
    });
    return n;
  }

  /** ID numbers typed into a name ("5710210087085 Thomson"): taken out of the name (and a household's own name) and kept as the
   *  person's ID number, which only Administrators see. Runs once, when an Administrator signs in. */
  function tidyIdNames() {
    var E = window.ElvantoImport, n = 0;
    if (!E || !E.idInName || !H.can('idnumbers')) return 0;
    S.list('people').slice().forEach(function (p) {
      var q = null, id = '';
      ['firstName', 'preferredName', 'lastName'].forEach(function (k) { var m = E.idInName(p[k]); if (m) { q = q || JSON.parse(JSON.stringify(p)); q[k] = m.name; id = id || m.id; } });
      if (!q) return;
      if (!q.firstName && q.preferredName) q.firstName = q.preferredName;
      Store.setIdNumber(p.id, id); S.put('people', q); n++;
    });
    S.list('families').slice().forEach(function (f) { var m = f.custom && E.idInName(f.name); if (m) { f = JSON.parse(JSON.stringify(f)); f.name = m.name; S.put('families', f); } });
    return n;
  }

  function sortKey() { if (!state.sort) state.sort = SORTS[Store.pref('peopleSort')] ? Store.pref('peopleSort') : 'last'; return state.sort; }
  function option(v, label, on) { return '<option value="' + esc(v) + '"' + (on ? ' selected' : '') + '>' + esc(label) + '</option>'; }
  function sortSwitch() {
    return '<div class="pp-sort"><span class="muted small">' + T('Sort by') + '</span><select class="pp-sortsel" aria-label="' + esc(T('Sort by')) + '">' +
      Object.keys(SORTS).map(function (k) { return option(k, T(SORTS[k].label), sortKey() === k); }).join('') + '</select></div>';
  }
  /** The list and Advanced search share the sort box. */
  function sortBy(k) { state.sort = k; Store.pref('peopleSort', state.sort); if (state.adv) { state.adv.sort = 'name'; state.adv.dir = 1; } H.render(); }

  /* ---------- 30 people at a time, and back to the same place ---------- */
  var PAGE = 30;   // then Show more, as the Library does (docs/DESIGN-SYSTEM.md "Lists")
  var LIST = /#\/people\/?$/, PERSON = /#\/people\/p\//;
  if (typeof window !== 'undefined' && window.addEventListener) {
    // Leaving the list for a person: remember how far down the list was
    document.addEventListener('click', function (ev) {
      var a = ev.target.closest && ev.target.closest('a[href^="#/people/p/"]');
      if (a && LIST.test(location.hash)) state.place = { y: window.scrollY };
    }, true);
    // …and coming back from them (or from someone else in their household) goes there; from anywhere else the list starts at the top again
    window.addEventListener('hashchange', function (ev) {
      var from = String(ev.oldURL || ''), to = String(ev.newURL || '');
      if (PERSON.test(to)) return;
      if (LIST.test(to)) {
        if (PERSON.test(from) && state.place) { var y = state.place.y; setTimeout(function () { window.scrollTo(0, y); }, 0); }   // after the app has gone to the top
        else state.limit = 0;
      }
      state.place = null;
    });
  }
  /** The name as the list is sorted, with the other first name in brackets when they go by a different one. */
  function listName(p) {
    var other = p.preferredName && p.preferredName.toLowerCase() !== (p.firstName || '').toLowerCase(), k = sortKey();
    var main = k === 'first' ? p.firstName + ' ' + p.lastName : k === 'known' ? known(p) + ' ' + p.lastName : p.lastName + ', ' + known(p);
    return esc(main) + (other ? ' <span class="muted">(' + esc(k === 'first' ? p.preferredName : p.firstName) + ')</span>' : '');
  }
  /** Whether a person matches a search query against names, contact and personal information they may share. */
  function matchesPerson(p, q) {
    if (!q) return true;
    var open = P.seeTier() !== 'member' || isMe(p);
    var parts = H.names(p);
    var mob = (open || P.tierSees('mobile')) && P.mayShare(p, 'mobile') ? (p.mobile || '') : '';
    var em = (open || P.tierSees('email')) && P.mayShare(p, 'email') ? (p.email || '') : '';
    var addr = (open || P.tierSees('address')) && P.mayShare(p, 'address') ? (p.shareAddress || (addressLines(p) || []).join(' ')) : '';
    if (em) parts.push(em);
    if (open && p.maidenName) parts.push(p.maidenName);   // found by the surname she had before she married
    if (mob) {
      parts.push(mob);
      var digits = mob.replace(/\D/g, '');
      if (digits && digits !== mob) parts.push(digits);
    }
    if (canBasic()) parts = parts.concat(householdNames(p));
    if (addr) parts.push(addr);
    var text = parts.join(' | ');   // a quoted phrase must sit within one part (a name, the address…)
    if (H.matches(text, q)) return true;
    // A phone number typed with its digits only, and "+27 82…" and "082…" finding each other (the church's own country)
    var qDigits = localDigits(q);
    return !!mob && /^[\d\s()+.\-]+$/.test(String(q).trim()) && qDigits.replace(/^0/, '').length >= 3 && localDigits(mob).indexOf(qDigits) >= 0;
  }
  /** A phone number's digits as written at home: "+27 82 555 1234" → "0825551234" for a church in South Africa. */
  function localDigits(s) {
    var raw = String(s || '').trim(), d = raw.replace(/\D/g, ''), intl = raw.charAt(0) === '+' || /^00/.test(d);
    if (/^00/.test(d)) d = d.slice(2);
    var dial = window.Countries ? String(window.Countries.church(S.settings()).dial || '') : '';
    return intl && dial && d.indexOf(dial) === 0 ? '0' + d.slice(dial.length) : d;
  }
  /** Administrators and the Senior Pastor (Rector) can tick people on the list – across several searches – for name badges,
   * an invitation to apply, or (Administrators) one change for all of them. */
  function canPick() { var me = H.user() && S.get('people', H.user().id); return H.can('*') || (H.can('people.edit') && H.isSenior(me)); }
  /** The bar for the people ticked: shown once someone is ticked (it stays put at the top while scrolling). */
  function pickBar() {
    var n = Object.keys(state.pick || {}).length;
    return '<div class="pick-bar" id="pp-pickbar" role="region" aria-label="' + esc(T('Selected people')) + '"' + (n ? '' : ' hidden') + '><span class="pick-n" id="pp-pickn">' + TN('{n} person selected', '{n} people selected', n) + '</span>' +
      '<div class="btns"><button class="btn small" data-act="people:pickclear">' + T('Clear') + '</button>' +
      '<button class="btn small" data-act="people:pickbadges">' + T('Add to name badges') + '</button>' +
      (P.inviteApp && (H.can('*') || H.can('people.edit')) ? '<button class="btn small" data-act="people:pickapp">' + T('Invite to Church & Trellis') + '</button>' : '') +
      (P.invite && window.QR ? '<button class="btn small" data-act="people:pickinvite">' + T('Invite to apply') + '</button>' : '') +
      (P.canBulk && P.canBulk() ? '<button class="btn small" data-act="people:pickchange">' + T('Change selected…') + '</button>' : '') + '</div></div>';
  }
  /** Names that sound like what was searched for (said with the microphone, or spelt by ear) – tap one to open them. */
  function soundsLike(list, shown, bare) {
    var q = state.q.trim(); if (bare || q.length < 3 || shown.length >= 5 || !window.NameList || /[@\d]/.test(q)) return '';
    var have = {}; shown.forEach(function (p) { have[p.id] = 1; });
    var spoken = state.spoken && state.spoken.split('|')[0] === q ? state.spoken : q;
    var like = NameList.rank(spoken, list.filter(function (p) { return !have[p.id]; })).slice(0, 5).map(function (h) { return S.get('people', h.id); }).filter(Boolean);
    if (!like.length) return '';
    return '<div class="pp-like"><span class="muted small">' + T('Sounds like') + ':</span> ' + like.map(function (p) {
      return '<a class="pp-like-p" href="#/people/p/' + encodeURIComponent(p.id) + '">' + H.avatar(p, 24) + '<span>' + esc(H.name(p)) + '</span></a>';
    }).join('') + '</div>';
  }
  /** The page's buttons: Add person, and everything else behind one ☰ (up to three show as buttons for whoever has no more than that).
   * A number waiting stands beside its name in the menu; the ☰ then has a dot, and its tooltip says what is waiting. */
  function headButtons() {
    var office = H.can('*') || H.can('people.edit'), waiting = [], items = [];
    function link(to, name, n) {
      if (n) waiting.push(name + ': ' + n);
      items.push('<a class="btn ghost" href="#/people/' + to + '">' + name + (n ? ' <span class="count">' + n + '</span>' : '') + '</a>');
    }
    if (canSeeAll()) {
      link('families', T('Households'));
      if (canDup()) link('duplicates', T('Find duplicates'));
      if (H.can('*')) link('late', T('Late spouses'), lateSuggestions().length);
      if (P.binLink()) items.push(P.binLink());   // what is in the Bin is not waiting for anyone: no dot
      if (office) {
        link('badges', T('Name badges'), P.badgesWaiting().length);
        link('applications', T('Partnership applications'), P.appsWaiting().length);
        link('welcome', T('Invitations to Church & Trellis'), P.appWaiting ? P.appWaiting().length : 0);
        link('renewal', T('Membership renewal'));
        if (window.NameScan && !S.preview()) items.push('<button class="btn ghost" data-act="people:scan">' + T('From a photo') + '</button>');
      }
    }
    if (P.mailItem()) items.push(P.mailItem());   // Email a group, while email is switched on (js/people/mail.js)
    if (canPick() && !state.choosing && state.f !== 'deceased') items.push('<button class="btn ghost" data-act="people:choosemany">' + H.icon(H.ICON.check, 16) + T('Choose several') + '</button>');
    // More than one thing: always ☰ ('keep'). Someone with only one action keeps it as a plain button
    var cls = [items.length > 1 ? 'keep' : '', waiting.length ? 'has-dot' : ''].join(' ').trim();
    var more = !items.length ? '' : H.menu(T('More'), items, cls, waiting.length ? T('More') + ' – ' + waiting.join(', ') : '');
    return (canSeeAll() ? '<button class="btn primary" data-act="people:add">' + H.icon(H.ICON.plus, 18) + T('Add person') + '</button>' : '<a class="btn" href="#/people/p/' + H.user().id + '">' + T('My details') + '</a>') + more;
  }
  function renderList() {
    var filters = [['all', 'Everyone'], ['Church Partner', 'Church Partners'], ['Attender', 'Attenders'], ['roster', 'Roster Volunteers'], ['Staff', 'Staff'], ['child', 'Children']];
    if (canSeeAll()) filters.push(['deceased', 'Deceased']);   // people who have died are kept for the records, out of the other lists
    if (!canBasic()) filters = [['all', T('Directory')]];
    var bare = P.namesOnly();   // an attendee: Church Partners' names only (Settings → Attendees)
    if (!filters.some(function (f) { return f[0] === state.f; })) state.f = 'all';
    // Administrators and the Senior Pastor: tick boxes, only after "Choose several" in ☰. The ticks are kept until Done
    if (!canPick()) { state.pick = null; state.choosing = false; } else if (!state.pick) state.pick = {};
    var dead = state.f === 'deceased', q = state.q.trim().toLowerCase(), pick = dead || !state.choosing ? null : state.pick;
    var list = dead ? S.find('people', function (p) { return (deceased(p) || p.category === 'Deceased') && !p.mergedInto && !p.binnedAt; }) : visiblePeople();
    var onRoster = {}; if (state.f === 'roster') S.list('skills').forEach(function (k) { onRoster[k.personId] = 1; });   // Roster Volunteers: the people on the serving teams, who appear on the rosters
    var shown = list.filter(function (p) {
      if (!dead && (state.f === 'child' ? p.familyRole !== 'child' : state.f === 'roster' ? !onRoster[p.id] : state.f === 'Staff' ? !(p.staff || p.category === 'Staff') : (state.f !== 'all' && p.category !== state.f))) return false;
      return matchesPerson(p, q);
    }).sort(SORTS[sortKey()].cmp);
    var asked = [state.f, q, sortKey()].join('|');
    if (state.asked !== asked) { state.asked = asked; state.limit = 0; }   // another filter, search or order: from the first 30 again
    var drawn = shown.slice(0, Math.max(PAGE, state.limit || 0)), left = shown.length - drawn.length;
    state.found = shown.map(function (p) { return p.id; });   // "Tick everyone shown" means everyone found, drawn or not
    return '<div class="page-head"><div><h1>' + T('People') + '</h1><p class="lead">' + (canBasic() ? T('Everyone connected to the church: partners, attenders, staff and children.') : bare ? T('The names of the church’s Church Partners.') : T('People who agreed to be in the church directory.')) + '</p></div>' +
      '<div class="btns">' + headButtons() + '</div></div>' +
      (H.can('*') ? renderStats() : '') +
      '<div class="row pp-searchrow" style="margin-bottom:14px"><div class="pp-searchcol"><label class="search">' + H.icon(H.ICON.search, 18) + '<span class="sr">' + T('Search people') + '</span><input id="pp-q" type="search" placeholder="' + (bare ? T('Type part of their name') : T('Search people')) + '" value="' + esc(state.q) + '">' + (window.Voice ? Voice.button('#pp-q') : '') + '</label>' +
        (canBasic() ? '<a class="adv-link" href="#/people/search">' + T('Advanced search') + '</a>' : '') + '</div></div>' +
      '<div class="pp-filters">' + (filters.length > 1 ? '<select id="pp-filter" aria-label="' + esc(T('Show')) + '">' + filters.map(function (f) { return option(f[0], T(f[1]), state.f === f[0]); }).join('') + '</select>' : '') + sortSwitch() + '</div>' +
      '<div class="pp-countrow"><p class="muted small" id="pp-count">' + (pick && shown.length ? '<label class="pp-tick pp-tickall"><input type="checkbox" id="pp-selall" aria-label="' + esc(T('Tick everyone shown')) + '"' + (shown.every(function (p) { return pick[p.id]; }) ? ' checked' : '') + '></label>' : '') + TN('{n} person', '{n} people', shown.length) + '</p>' +
        (pick ? '<button type="button" class="btn quiet small" data-act="people:choosedone">' + T('Done') + '</button>' : '') + '</div>' +
      (pick ? (P.bulkUndoNote ? P.bulkUndoNote() : '') + pickBar() : '') + soundsLike(list, shown, bare) +
      (shown.length ? '<div class="list" id="pp-list">' + drawn.map(function (p) {
        if (bare && !isMe(p)) return '<div class="item pp-row pp-name"><span class="grow"><b>' + listName(p) + '</b></span></div>';   // a name, nothing more
        var fam = familyOf(p), tags = '';
        if (p.familyRole === 'child') tags += '<span class="tag" style="--c:#0E7490">' + T('Child') + (age(p) !== '' ? ', ' + age(p) : '') + '</span>';
        else if (dead) tags += '<span class="tag grey">' + esc(p.deceasedAt ? T('Died {date}', { date: H.fmt(p.deceasedAt, true) }) : T('Deceased')) + '</span>';
        else tags += catTags(p, true);
        if (canSeeAll() && !hasConsent(p.id, 'Church records')) tags += ' <span class="tag bad">' + T('No consent') + '</span>';
        var party = window.CelebrateUI && (canSeeAll() || isMe(p) || (p.familyRole !== 'child' && p.inDirectory)) ? CelebrateUI.tag(p) : '';   // 🎂 / 💍 on the day
        if (party) tags += ' ' + party;
        var inner = H.avatar(p) + '<span class="grow"><b>' + listName(p) + '</b><small>' + esc([canBasic() || isMe(p) ? householdNames(p).join(' + ') : '', (P.seeTier() !== 'member' || isMe(p)) && P.mayShare(p, 'mobile') ? p.mobile : ''].filter(Boolean).join(' · ')) + '</small></span>' + (tags ? '<span class="pp-tags">' + tags + '</span>' : '');
        if (pick) return '<div class="item pp-row pickable' + (pick[p.id] ? ' on' : '') + '"><label class="pp-tick"><input type="checkbox" class="pp-sel" value="' + p.id + '"' + (pick[p.id] ? ' checked' : '') + ' aria-label="' + esc(T('Tick {name}', { name: H.name(p) })) + '"></label><a class="pp-link" href="#/people/p/' + p.id + '">' + inner + '</a></div>';
        return '<a class="item pp-row" href="#/people/p/' + p.id + '">' + inner + '</a>';
      }).join('') + '</div>' + (left > 0 ? '<p class="pp-showmore"><button type="button" class="btn quiet" data-act="people:more">' + T('Show {n} more', { n: Math.min(PAGE, left) }) + '</button></p>' : '') :
        '<p class="empty">' + T('No one matches. Try another name, or clear the search.') + '</p>');
  }

  Object.assign(P.actions, {
    more: function () { state.limit = Math.max(PAGE, state.limit || 0) + PAGE; H.render(); },
    choosemany: function () { state.choosing = true; state.pick = {}; H.render(); },
    choosedone: function () { state.choosing = false; state.pick = {}; H.render(); },
    pickclear: function () { if (state.pick) { state.pick = {}; H.render(); } },
    pickbadges: function () {
      var list = picked(); if (!list.length) return;
      var n = P.addBadges(list, 'People list'); state.pick = {}; H.render();
      H.toast(TN('{n} added to the name badges to print', '{n} added to the name badges to print', n));
    },
    pickapp: function () { var list = picked(); if (list.length && P.inviteApp) P.inviteApp(list.map(function (p) { return p.id; })); },
    pickinvite: function () { var list = picked(); if (list.length && P.invite) P.invite(list.map(function (p) { return p.id; })); },
    pickchange: function () { var list = picked(); if (list.length && P.canBulk && P.canBulk()) P.bulkDialog(list.map(function (p) { return p.id; })); },
  });

  /** The people ticked on the list (still at the church or not – whoever was ticked). */
  function picked() { return Object.keys(state.pick || {}).map(function (id) { return S.get('people', id); }).filter(Boolean); }
  /** A tick on the list (or Tick everyone shown): keep it, and update the bar without redrawing (the search box keeps its place). */
  function pickChanged(box) {
    var sel = state.pick; if (!sel) return;
    var boxes = [].slice.call(document.querySelectorAll('.pp-sel')), every = state.found || [];
    if (box.id === 'pp-selall') every.forEach(function (id) { if (box.checked) sel[id] = 1; else delete sel[id]; });   // everyone found, also below Show more
    else if (box.checked) sel[box.value] = 1; else delete sel[box.value];
    boxes.forEach(function (b) { b.checked = !!sel[b.value]; b.closest('.pp-row').classList.toggle('on', b.checked); });
    var n = Object.keys(sel).length, c = document.getElementById('pp-pickn'), bar = document.getElementById('pp-pickbar'), all = document.getElementById('pp-selall');
    if (c) c.textContent = TN('{n} person selected', '{n} people selected', n);
    if (bar) bar.hidden = !n;
    if (all) all.checked = every.length > 0 && every.every(function (id) { return sel[id]; });
  }
  Object.assign(P, { pickChanged: pickChanged, canPick: canPick, AGE_BANDS: AGE_BANDS, bars: bars, listName: listName, matchesPerson: matchesPerson, pct: pct, renderList: renderList, renderStats: renderStats, sortKey: sortKey, sortSwitch: sortSwitch, sortBy: sortBy, tidyDeathDates: tidyDeathDates, tidyIdNames: tidyIdNames });
})(PeopleParts);
