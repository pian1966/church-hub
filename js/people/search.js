/* Church & Trellis – People: Advanced search (filters, columns, CSV download) and Change selected… for many people at once. */
(function (P) {
  'use strict';
  var H = Hub, esc = H.esc, S = Store, T = I18n.t, TN = I18n.tn;
  var GRIP = '<svg width="10" height="16" viewBox="0 0 10 16" fill="currentColor"><circle cx="2.5" cy="3" r="1.5"/><circle cx="7.5" cy="3" r="1.5"/><circle cx="2.5" cy="8" r="1.5"/><circle cx="7.5" cy="8" r="1.5"/><circle cx="2.5" cy="13" r="1.5"/><circle cx="7.5" cy="13" r="1.5"/></svg>';
  var TX = function (s) { return s; };   // a text kept in a list, translated where it is shown (the language test checks it)
  var CATS = P.CATS, GENDERS = P.GENDERS, HS = P.HS, MARITAL = P.MARITAL, PS = P.PS, PURPOSES = P.PURPOSES, RECEIVE_P = P.RECEIVE_P, SORTS = P.SORTS, state = P.state;
  // From the other People files (each looked up when called)
  function addressLines() { return P.addressLines.apply(this, arguments); }
  function age() { return P.age.apply(this, arguments); }
  function canBasic() { return P.canBasic.apply(this, arguments); }
  function canChildren() { return P.canChildren.apply(this, arguments); }
  function canSeeAll() { return P.canSeeAll.apply(this, arguments); }
  function deceased() { return P.deceased.apply(this, arguments); }
  function first() { return P.first.apply(this, arguments); }
  function hasConsent() { return P.hasConsent.apply(this, arguments); }
  function isDead() { return P.isDead.apply(this, arguments); }
  function householdNames() { return P.householdNames.apply(this, arguments); }
  function keyDate() { return P.keyDate.apply(this, arguments); }
  function lateSpouse() { return P.lateSpouse.apply(this, arguments); }
  function linkName() { return P.linkName.apply(this, arguments); }
  function links() { return P.links.apply(this, arguments); }
  function listName() { return P.listName.apply(this, arguments); }
  function serveTimes() { return P.serveTimes.apply(this, arguments); }
  function slotIds() { return P.slotIds.apply(this, arguments); }
  function slotName() { return P.slotName.apply(this, arguments); }
  function sortKey() { return P.sortKey.apply(this, arguments); }
  function sortSwitch() { return P.sortSwitch.apply(this, arguments); }
  function uniq() { return P.uniq.apply(this, arguments); }
  function visiblePeople() { return P.visiblePeople.apply(this, arguments); }

  function emptyAdv() { return { match: 'all', logic: '', filters: [{ field: 'name', op: 'has', value: '' }], cols: ['household', 'mobile', 'email', 'category'], ran: false, sort: 'name', dir: 1 }; }
  function servingInfo() {
    var pos = {}, teams = {}, out = {}, t = H.today();
    S.list('teams').forEach(function (x) { teams[x.id] = x.name; });
    S.list('positions').forEach(function (x) { pos[x.id] = x; });
    var o = function (id) { return out[id] || (out[id] = { pos: [], teams: [], last: '', next: '' }); };
    S.list('skills').forEach(function (k) {
      var x = pos[k.positionId]; if (!x) return; var r = o(k.personId);
      if (r.pos.indexOf(x.name) < 0) r.pos.push(x.name);
      if (teams[x.teamId] && r.teams.indexOf(teams[x.teamId]) < 0) r.teams.push(teams[x.teamId]);
    });
    S.list('assignments').forEach(function (a) {
      var sv = a.status === 'declined' ? null : S.get('services', a.serviceId); if (!sv) return; var r = o(a.personId);
      if (sv.date <= t) { if (sv.date > r.last) r.last = sv.date; } else if (!r.next || sv.date < r.next) r.next = sv.date;
    });
    return out;
  }
  /** What this person may search on, and how to read it. Only what their role may see – never medical or pastoral notes. */
  function searchFields() {
    var all = canSeeAll(), roster = H.can('*') || H.can('rosters.view'), kids = canChildren(), birth = all || H.can('children');
    var serve = roster ? servingInfo() : {}, sv = function (p) { return serve[p.id] || { pos: [], teams: [], last: '', next: '' }; };
    var F = [], add = function (ok, group, key, label, type, get, options, alts, more) { if (ok) F.push(Object.assign({ group: T(group), key: key, label: T(label), en: label, type: type, get: get, options: options, alts: alts }, more)); };
    add(true, TX('Name and contact'), 'name', TX('Name'), 'text', function (p) { return H.name(p); }, null, function (p) { return H.names(p); });   // also finds Douglas when known as Doug
    add(true, TX('Name and contact'), 'firstName', TX('First name'), 'text', function (p) { return p.firstName; }, null, function (p) { return p.preferredName ? [p.preferredName] : []; });
    add(true, TX('Name and contact'), 'lastName', TX('Last name'), 'text', function (p) { return p.lastName; });
    add(true, TX('Name and contact'), 'preferredName', TX('Preferred name'), 'text', function (p) { return p.preferredName; });
    add(P.tierSees('email'), TX('Name and contact'), 'email', TX('Email'), 'text', function (p) { return P.mayShare(p, 'email') ? p.email : ''; });   // only what their role may see
    add(P.tierSees('mobile'), TX('Name and contact'), 'mobile', TX('Mobile'), 'text', function (p) { return P.mayShare(p, 'mobile') ? p.mobile : ''; });
    add(true, TX('Church'), 'household', TX('Household'), 'list', function (p) { return householdNames(p); }, uniq(S.list('families').map(function (f) { return H.familyName(f); })));
    add(true, TX('Church'), 'category', TX('Category'), 'choice', function (p) { return p.category; }, CATS);
    add(true, TX('Church'), 'adultChild', TX('Adult or child'), 'choice', function (p) { return p.familyRole === 'child' ? 'Child' : 'Adult'; }, ['Adult', 'Child']);
    add(true, TX('Church'), 'added', TX('Date added'), 'date', function (p) { return p.createdAt; });
    add(true, TX('Church'), 'fromElvanto', TX('Brought in from Elvanto'), 'yesno', function (p) { return p.source === 'elvanto'; });
    add(all, TX('Church'), 'status', TX('Status'), 'choice', function (p) { return p.deceasedAt ? 'Deceased' : p.active === false ? 'Left' : 'Active'; }, [TX('Active'), TX('Left'), TX('Deceased')]);
    add(all, TX('Church'), 'died', TX('Date of death'), 'date', function (p) { return p.deceasedAt; });
    add(all, TX('Church'), 'diedYear', TX('Year of death'), 'number', function (p) { return p.deceasedAt ? Number(p.deceasedAt.slice(0, 4)) : ''; });
    add(birth, TX('Personal'), 'birthDate', TX('Date of birth'), 'date', function (p) { return p.birthDate; });
    add(birth, TX('Personal'), 'birthday', TX('Birthday'), 'anniv', function (p) { return p.birthDate || p.birthDay; });
    add(birth, TX('Personal'), 'age', TX('Age'), 'number', function (p) { return age(p); });
    add(all, TX('Personal'), 'gender', TX('Gender'), 'choice', function (p) { return p.gender || ''; }, GENDERS);
    add(all, TX('Personal'), 'middleName', TX('Middle name'), 'text', function (p) { return p.middleName || ''; });
    add(all, TX('Personal'), 'maidenName', TX('Maiden name'), 'text', function (p) { return p.maidenName || ''; });
    add(all, TX('Name and contact'), 'town', TX('Town or city'), 'text', function (p) { return (p.address || {}).city || ''; });
    add(all, TX('Name and contact'), 'address', TX('Home address'), 'text', function (p) { return addressLines(p).join(', '); });
    add(all, TX('Church'), 'partnerSince', TX('Date accepted as Church Partner'), 'date', function (p) { return p.partnerSince || ''; });
    add(all, TX('Church'), 'attendingSince', TX('Coming to the church since'), 'date', function (p) { return p.attendingSince ? (p.attendingSince.length === 7 ? p.attendingSince + '-01' : p.attendingSince) : ''; });
    add(all, TX('Church'), 'partnerUpdated', TX('Partnership last updated'), 'date', function (p) { return p.partnerUpdated || ''; });
    add(all, TX('Personal'), 'marital', TX('Marital status'), 'choice', function (p) { return p.familyRole === 'child' ? '' : p.maritalStatus; }, MARITAL);
    add(all, TX('Personal'), 'wedding', TX('Wedding anniversary'), 'anniv', function (p) { return keyDate(p, /wedding/i); });
    add(roster, TX('Serving'), 'positions', TX('Serving position'), 'list', function (p) { return sv(p).pos; }, uniq(S.list('positions').map(function (x) { return x.name; })));
    add(roster, TX('Serving'), 'teams', TX('Serving department'), 'list', function (p) { return sv(p).teams; }, uniq(S.list('teams').map(function (x) { return x.name; })));
    add(roster, TX('Serving'), 'lastServed', TX('Last served'), 'date', function (p) { return sv(p).last; });
    add(roster, TX('Serving'), 'nextServing', TX('Next serving'), 'date', function (p) { return sv(p).next; });
    add(kids, TX('Children'), 'guardians', TX('Parents and guardians'), 'list', function (p) { return links(p.id).map(linkName); });
    add(kids, TX('Children'), 'consenter', TX('Has a parent or guardian who can give consent'), 'yesno', function (p) { return p.familyRole === 'child' && HS.consentAdults(p.id, S.list('guardians')).length > 0; });
    add(all, TX('Privacy'), 'consents', TX('Consent given for'), 'list', function (p) { return PURPOSES.filter(function (x) { return hasConsent(p.id, x); }); }, PURPOSES);
    add(all, TX('Privacy'), 'receive', TX('Would like to receive'), 'list', function (p) { return RECEIVE_P.filter(function (x) { return hasConsent(p.id, x); }); }, RECEIVE_P);
    add(all, TX('Privacy'), 'directory', TX('Shares contact details'), 'yesno', function (p) { return hasConsent(p.id, 'Church directory'); });
    add(H.can('access.manage'), TX('Privacy'), 'access', TX('App access'), 'choice', function (p) { return (H.ROLES[p.appRole || 'member'] || {}).label; }, Object.keys(H.ROLES).map(function (r) { return H.ROLES[r].label; }));
    // Usage: who has been invited to Church & Trellis, who has signed in, and how much they use it (Administrators and Pastors; the same people who see Usage and People → Invitations)
    var usage = H.can('*') || H.can('people.edit'), appUse = function (p) { return p.appFirstSeen ? 'Signed in' : p.appInvited ? 'Invited, not signed in yet' : 'Not invited yet'; };
    var lvl = function (p) { var l = usageInfo && usageInfo.levels[p.id]; return l && l.on ? (l.n === null ? 'On the app' : Usage.LEVELS[l.n][1]) : l ? Usage.LEVELS[0][1] : ''; };
    add(usage, TX('Usage'), 'appUse', TX('Using Church & Trellis'), 'choice', appUse, [TX('Signed in'), TX('Invited, not signed in yet'), TX('Not invited yet')]);
    add(usage, TX('Usage'), 'appInvitedYes', TX('Has been invited'), 'yesno', function (p) { return !!p.appInvited; });
    add(usage, TX('Usage'), 'appInvited', TX('Date invited'), 'date', function (p) { return p.appInvited || ''; });
    add(usage, TX('Usage'), 'appFirstSeen', TX('First signed in'), 'date', function (p) { return p.appFirstSeen || ''; });
    add(usage && window.UsageUI, TX('Usage'), 'usageLevel', TX('How much they use it'), 'choice', lvl, Usage.LEVELS.map(function (l) { return l[1]; }));
    add(usage && window.UsageUI, TX('Usage'), 'usageSlipping', TX('Slipping away'), 'yesno', function (p) { var l = usageInfo && usageInfo.levels[p.id]; return !!(l && l.slipping); });
    add(usage && window.UsageUI, TX('Usage'), 'usageLast', TX('Last opened the app'), 'date', function (p) { return (usageInfo && usageInfo.last[p.id]) || ''; });
    add(all, TX('Staff'), 'staff', TX('Church staff member'), 'yesno', function (p) { return !!p.staff; });
    add(all, TX('Staff'), 'staffCategory', TX('Staff category'), 'text', function (p) { return p.staff ? p.staff.category : ''; });
    add(all, TX('Staff'), 'staffStart', TX('Started working'), 'date', function (p) { return p.staff ? p.staff.start : ''; });
    // Church office notes (Administrators and Pastors). Pastoral and medical notes are never searchable.
    var office = {}; if (H.can('*') || H.can('people.edit')) S.list('officeNotes').forEach(function (n) { (office[n.personId] = office[n.personId] || []).push(n.text); });
    add(H.can('*') || H.can('people.edit'), TX('Notes'), 'officeNotes', TX('Church office notes'), 'text', function (p) { return (office[p.id] || []).join(' · '); });
    add(roster, TX('Serving'), 'volunteer', TX('Volunteer'), 'yesno', function (p) { return sv(p).pos.length > 0; });
    add(roster, TX('Serving'), 'serviceTimes', TX('Volunteers at service'), 'list', function (p) { return serveInfoTimes(p.id); }, slotIds().map(slotName));
    add(roster, TX('Serving'), 'awaySoon', TX('Away in the next 8 weeks'), 'yesno', function (p) { return awaySoon(p.id); });
    // Their spouse or partner (couples worked out from each household, as on their page): "partners whose wives' names begin with A"
    var mate = {};
    if (all) HS.couples(S.list('people'), S.list('families')).forEach(function (c) { var a = S.get('people', c.a), b = S.get('people', c.b); if (a && b) { mate[a.id] = mate[a.id] || b; mate[b.id] = mate[b.id] || a; } });
    add(all, TX('Personal'), 'spouse', TX('Spouse or partner'), 'text', function (p) { return mate[p.id] ? H.name(mate[p.id]) : ''; }, null, function (p) { return mate[p.id] ? H.names(mate[p.id]) : []; });
    add(all, TX('Personal'), 'spouseCategory', TX('Spouse or partner’s category'), 'choice', function (p) { return mate[p.id] ? mate[p.id].category || '' : ''; }, CATS);
    add(all, TX('Personal'), 'spouseGender', TX('Spouse or partner’s gender'), 'choice', function (p) { return mate[p.id] ? mate[p.id].gender || '' : ''; }, GENDERS);
    add(all, TX('Personal'), 'spouseAge', TX('Spouse or partner’s age'), 'number', function (p) { return mate[p.id] ? age(mate[p.id]) : ''; });
    // Their care groups and midweek groups (names), for those who may see the groups: "Church Partners who aren't in a care group"
    var groupsOf = function (kind) {
      var m = {}; S.list(kind).forEach(function (g) { (g.memberIds || []).concat(g.leaderIds || []).forEach(function (id) { var l = m[id] = m[id] || []; if (l.indexOf(g.name) < 0) l.push(g.name); }); });
      return m;
    };
    var seesCare = all || H.can('care.view'), care = seesCare && H.isOn('care') ? groupsOf('careGroups') : null, life = all && H.isOn('life') ? groupsOf('lifeGroups') : null;
    add(!!care, TX('Church'), 'careGroup', TX('Care Group'), 'list', function (p) { return care[p.id] || []; }, care ? uniq(S.list('careGroups').map(function (g) { return g.name; })) : []);
    add(!!life, TX('Church'), 'midweekGroup', TX('Midweek Group'), 'list', function (p) { return life[p.id] || []; }, life ? uniq(S.list('lifeGroups').map(function (g) { return g.name; })) : []);
    add(all, TX('Personal'), 'lateSpouse', TX('Late spouse'), 'text', function (p) { var l = lateSpouse(p); return l ? H.name(l) : p.lateSpouseName || ''; });
    add(all, TX('Name and contact'), 'postcode', TX('Postcode'), 'text', function (p) { return (p.address || {}).postcode || ''; });
    add(all, TX('Name and contact'), 'province', TX('Province'), 'text', function (p) { return (p.address || {}).province || ''; });
    add(all, TX('Name and contact'), 'country', TX('Country'), 'choice', function (p) { return String((p.address || {}).country || '').trim(); },
      uniq([Countries.church(S.settings()).name].concat(S.list('people').map(function (p) { return String((p.address || {}).country || '').trim(); }).filter(Boolean))).sort());
    add(H.can('*'), TX('Church'), 'elvantoId', TX('Elvanto ID'), 'text', function (p) { return p.elvantoId || ''; });
    // ID numbers (Administrators): a filter only – never a column, a download or on screen. Fetched when Search is pressed.
    add(H.can('idnumbers'), TX('Privacy'), 'idNumber', TX('ID number'), 'text', function (p) { return idNums ? idNums[p.id] || '' : ''; }, null, null, { noCol: true });
    return F;
  }
  /** The services someone volunteers at, as 8am / 10am / 5pm (every service when not narrowed down). */
  function serveInfoTimes(pid) {
    var sk = S.find('skills', function (k) { return k.personId === pid; }); if (!sk.length) return [];
    return serveTimes(sk).map(slotName);
  }
  function awaySoon(pid) {
    var t = H.today(), end = LeaveCore.iso(LeaveCore.addDays(LeaveCore.parse(t), 56));
    return S.find('blockouts', function (b) { return b.personId === pid && RosterCore.awayTouches(b, t, end); }).length > 0 ||
      ((S.leave() || {}).requests || []).some(function (r) { return r.staffId === pid && r.status === 'Approved' && r.end >= t && r.start <= end; });
  }
  function advShow(f, v) {
    if (v == null || v === '' || (Array.isArray(v) && !v.length)) return '';
    if (Array.isArray(v)) return v.join(', ');
    if (f.type === 'yesno') return v ? T('Yes') : T('No');
    if (f.type === 'choice') return T(String(v));
    if (f.type === 'date') return H.fmt(String(v).slice(0, 10), true);
    if (f.type === 'anniv') { var m = PS.md(v); return m ? (+m.slice(3)) + ' ' + H.mon()[+m.slice(0, 2) - 1] : ''; }
    return String(v);
  }
  /** ID numbers fetched for an advanced search on them ({ personId: value }); only in memory, dropped on Start again. */
  var idNums = null;
  /** How much each person uses the app ({ levels, last }), read when a search or column uses it; only in memory, dropped on Start again. */
  var usageInfo = null, USAGE_KEYS = ['usageLevel', 'usageSlipping', 'usageLast'];
  function usesUsage() { return state.adv.filters.some(function (f) { return USAGE_KEYS.indexOf(f.field) >= 0; }) || (state.adv.cols || []).some(function (k) { return USAGE_KEYS.indexOf(k) >= 0; }); }
  function idFilters() { return state.adv.filters.filter(function (f) { return f.field === 'idNumber'; }); }
  function idTooShort() { return idFilters().some(function (f) { return ['eq', 'ne', 'has', 'nhas', 'starts'].indexOf(f.op) >= 0 && String(f.value || '').replace(/\s+/g, '').length < 4; }); }
  /** Everyone this person's searches look through, and each of them as a record of what they may see. */
  function searchPeople() { return canSeeAll() ? S.find('people', function (p) { return !p.deletedAt && p.firstName !== 'Deleted' && !p.binnedAt; }) : visiblePeople(); }
  function records(F, people) {
    return people.map(function (p) { var v = {}, al = {}; F.forEach(function (f) { v[f.key] = f.get(p); if (f.alts) al[f.key] = f.alts(p); }); return { id: p.id, p: p, values: v, alts: al }; });
  }

  /* ---------- saved searches (settings.smartLists; rules in js/people-search.js) ---------- */
  function maySaveSearch() { return H.can('*') || H.can('settings.manage'); }
  function smartLists() { return S.settings().smartLists || []; }
  function smartList(id) { return smartLists().filter(function (x) { return x.id === id; })[0]; }
  function keysOf(F) { var o = {}; F.forEach(function (f) { o[f.key] = f; }); return o; }
  /** The saved searches this person may run: they may see every field each one uses. */
  function usableSearches(byKey) { return canBasic() ? smartLists().filter(function (l) { return !PS.cantRun(l, byKey); }) : []; }
  /** [{ id, name, ids }] for the person signed in, run now; people who have died or left are never in it (for group email).
   *  A search on ID numbers or on how much people use the app is left out until those have been looked up on the screen. */
  function savedSearches() {
    var F = searchFields(), byKey = keysOf(F), lists = usableSearches(byKey);
    var uses = function (l, keys) { return l.filters.some(function (f) { return keys.indexOf(f.field) >= 0; }); };
    lists = lists.filter(function (l) { return !(uses(l, ['idNumber']) && !idNums) && !(uses(l, USAGE_KEYS) && !usageInfo); });
    if (!lists.length) return [];
    var recs = records(F, searchPeople().filter(function (p) { return p.active !== false && !isDead(p) && p.category !== 'Former member'; }));
    return lists.map(function (l) { return { id: l.id, name: l.name, ids: PS.run(recs, l, byKey, H.today()).ids || [] }; });
  }
  function savedPanel(byKey) {
    var lists = usableSearches(byKey), edit = maySaveSearch();
    if (!lists.length) return '';
    // One to a line, the ☰ at the right-hand end: its list opens leftwards, so it stays on a phone's screen
    return '<section class="panel" id="adv-saved"><h2>' + T('Saved searches') + '</h2><div style="max-width:420px;display:grid;gap:6px">' + lists.map(function (l) {
      return '<div class="row" style="justify-content:space-between;flex-wrap:nowrap;gap:8px">' +
        '<button type="button" class="pchip" data-act="people:savedrun" data-id="' + esc(l.id) + '" style="border-style:solid;text-align:left;min-width:0;overflow-wrap:anywhere">' + esc(l.name) + '</button>' +
        (edit ? H.menu('⋯', ['<button data-act="people:savedrename" data-id="' + esc(l.id) + '">' + T('Rename') + '</button>',
          '<button class="menu-danger" data-act="people:savedask" data-id="' + esc(l.id) + '">' + H.icon(H.ICON.trash, 16) + T('Delete') + '</button>'], 'row-menu keep', T('More') + ': ' + l.name) : '') + '</div>';
    }).join('') + '</div></section>';
  }
  /** The name box, for a new saved search (no id) or a new name for one. */
  function nameDialog(l) {
    var title = l ? T('Rename the saved search') : T('Save this search');
    H.modal(H.dialogHead(title) + '<form onsubmit="return false"><div class="dlg-body"><label class="field req">' + T('Name') +
      '<input id="ss-name" maxlength="' + PS.NAME_MAX + '" autocomplete="off" value="' + esc(l ? l.name : '') + '"></label>' +
      '<p class="hint">' + T('Everyone who signs in could read this name. Don’t put a person’s name in it.') + '</p><p id="ss-err" class="note bad" role="alert" hidden></p></div>' +
      '<div class="dlg-foot"><button type="button" class="btn" data-act="hub:close">' + T('Cancel') + '</button>' +
      '<button type="submit" class="btn primary" data-act="people:savedsave" data-id="' + esc(l ? l.id : '') + '">' + T('Save') + '</button></div></form>', title);
    H.markRequired();
  }
  /** Keep the new list, with its one line in the audit log. False when nothing could be saved (offline, View as). */
  function keepLists(next, what, done) {
    S.setSettings({ smartLists: next }, what);
    if (S.settings().smartLists !== next) return false;
    H.closeModal(); H.render(); H.toast(done);
    return true;
  }
  function advRun(F) {
    var A = state.adv, byKey = {}; F.forEach(function (f) { byKey[f.key] = f; });
    if (byKey.idNumber && idFilters().length) {
      if (idTooShort()) return { error: T('Type at least 4 digits of the ID number.') };
      if (!idNums) return { error: T('Press Search to look up ID numbers.') };
    }
    if (usesUsage() && !usageInfo) return { error: T('Press Search to look up how much people use the app.') };
    var usesStatus = A.filters.some(function (f) { return f.field === 'status' || f.field === 'died' || f.field === 'diedYear'; });
    var people = searchPeople();
    if (!usesStatus) people = people.filter(function (p) { return p.active !== false; });
    var recs = records(F, people);
    var r = PS.run(recs, A, byKey, H.today());
    if (r.error) return r;
    var hit = {}; r.ids.forEach(function (id) { hit[id] = 1; });
    var rows = recs.filter(function (x) { return hit[x.id]; }), k = byKey[A.sort] ? A.sort : 'name';
    rows.sort(function (a, b) {
      if (k === 'name') return A.dir * SORTS[sortKey()].cmp(a.p, b.p);   // by first name, known as or surname (the switch above the results)
      var c = PS.compare(a.values[k], b.values[k]); if (!c) return SORTS[sortKey()].cmp(a.p, b.p);
      var ea = a.values[k] === '' || a.values[k] == null || (Array.isArray(a.values[k]) && !a.values[k].length), eb = b.values[k] === '' || b.values[k] == null || (Array.isArray(b.values[k]) && !b.values[k].length);
      return ea || eb ? c : A.dir * c;   // empty values stay at the bottom either way
    });
    return { rows: rows, byKey: byKey };
  }
  function valueBox(f, def, i) {
    var kind = PS.valueKind(def.type, f.op), ia = ' class="adv-v" data-i="' + i + '"';
    var one = function (k, v) {
      var lab = ' aria-label="' + esc(T(k === 'value2' ? 'Filter {n} second value' : 'Filter {n} value', { n: i + 1 })) + '"';
      if (def.options && (def.type === 'choice' || def.type === 'list')) return '<select' + ia + ' data-k="' + k + '"' + lab + '><option value="">' + T('Choose…') + '</option>' + def.options.map(function (o) { return '<option value="' + esc(o) + '"' + (String(v) === String(o) ? ' selected' : '') + '>' + esc(T(String(o))) + '</option>'; }).join('') + '</select>';
      var type = def.type === 'number' ? 'number' : def.type === 'date' || def.type === 'anniv' ? 'date' : 'text';
      return '<input type="' + type + '"' + ia + ' data-k="' + k + '"' + lab + ' value="' + esc(v || '') + '"' + (type === 'number' ? ' min="0" inputmode="numeric"' : '') + '>';
    };
    if (kind === 'none') return '<span class="adv-none muted small">' + T('No value needed') + '</span>';
    if (kind === 'two') return '<span class="adv-two">' + one('value', f.value) + '<span class="muted">' + T('and') + '</span>' + one('value2', f.value2) + '</span>';
    if (kind === 'month') return '<select' + ia + ' data-k="value" aria-label="' + esc(T('Month')) + '"><option value="">' + T('Choose a month…') + '</option>' + PS.MONTHS.map(function (m, j) { return '<option value="' + (j + 1) + '"' + (String(f.value) === String(j + 1) ? ' selected' : '') + '>' + esc(T(m)) + '</option>'; }).join('') + '</select>';
    if (kind === 'span') return '<span class="adv-two"><input type="number" min="0" inputmode="numeric"' + ia + ' data-k="value" aria-label="' + esc(T('How many')) + '" value="' + esc(f.value || '') + '">' +
      '<select' + ia + ' data-k="unit" aria-label="' + esc(T('Days, weeks, months or years')) + '">' + PS.UNITS.map(function (u) { return '<option value="' + u[0] + '"' + ((f.unit || 'days') === u[0] ? ' selected' : '') + '>' + esc(T(u[1])) + '</option>'; }).join('') + '</select></span>';
    return one('value', f.value);
  }
  /* ---------- search in your own words (js/ask.js): typed or spoken, turned into the filters below or into a list of services ---------- */
  // Examples in English: the rules understand English (the church's own words too, e.g. Parishioners)
  var ASK_EX = ['Church Partners who are men, with birthdays in April', 'People without an ID number who are volunteers and have a home address',
    '10am services between 12 November and 2 February that don’t have all positions filled', 'Women over 60 who live in Howick'];
  function canRoster() { return H.can('*') || H.can('rosters.view'); }
  function timeOf(sv) { var id = Serving.slotOf(sv), x = Serving.savedSlots(S.settings()).filter(function (y) { return y.id === id; })[0]; return (x && x.time) || sv.time || ''; }
  function askCtx(F) {
    var st = S.settings(), fields = {}; F.forEach(function (f) { fields[f.key] = true; });
    var roster = canRoster();
    return { today: H.today(), fields: fields, services: roster, words: Wording.words(st), slotLabel: function (id) { return Serving.slotLabel(id, st); },
      slots: Serving.allSlots(st).map(function (x) { return { id: x.id, label: x.label, time: x.time }; }),
      positions: roster ? uniq(S.list('positions').map(function (x) { return x.name; })) : [], teams: roster ? uniq(S.list('teams').map(function (x) { return x.name; })) : [],
      careGroups: fields.careGroup ? uniq(S.list('careGroups').map(function (g) { return g.name; })) : [],
      midweekGroups: fields.midweekGroup ? uniq(S.list('lifeGroups').map(function (g) { return g.name; })) : [],
      towns: fields.town ? uniq(S.list('people').map(function (p) { return String((p.address || {}).city || '').trim(); }).filter(Boolean)) : [],
      people: roster ? S.list('people').filter(function (p) { return !p.deletedAt; }).map(function (p) { return { id: p.id, names: H.names(p) }; }) : [] };
  }
  /** Ask: understand the question, then fill in the filters and search (people) or list the services. */
  /** Ask: with AI when it is switched on (Settings → Apps), otherwise – or if the AI can't be reached – Church & Trellis's own rules. */
  var askTurn = 0;
  function ask(text) {
    text = String(text || '').trim(); if (!text) return;
    var F = searchFields(), ctx = askCtx(F);
    if (!(S.aiReady && S.aiReady() && window.AskAI)) return useAnswer(text, Ask.parse(text, ctx), F);
    var turn = ++askTurn;
    state.ask = { text: text, thinking: true, r: state.ask && state.ask.r }; H.render();
    S.ai(AskAI.request(text, F, ctx)).then(function (resp) {
      var r = AskAI.check(AskAI.read(resp), F, ctx);
      if (r.failed) throw new Error('No answer from the AI');
      return r;
    }).then(function (r) { if (turn === askTurn) useAnswer(text, r, F); }, function (e) {
      if (turn !== askTurn) return;
      console.warn('Ask with AI', e);
      var r = Ask.parse(text, ctx); r.aiFailed = true; useAnswer(text, r, F);
    });
  }
  function useAnswer(text, r, F) {
    var byKey = {}; F.forEach(function (f) { byKey[f.key] = f; });
    state.ask = { text: text, r: r };
    if (r.kind === 'people' && r.filters.length) {
      var A = state.adv = emptyAdv();
      A.filters = r.filters.map(function (f) { return { field: f.field, op: f.op, value: f.value, value2: f.value2 || '', unit: f.unit || '' }; });
      A.match = r.match; A.logic = r.logic || '';
      r.filters.forEach(function (f) { if (f.field !== 'name' && byKey[f.field] && !byKey[f.field].noCol && A.cols.indexOf(f.field) < 0) A.cols.push(f.field); });
      S.audit('Searched in their own words' + (r.ai ? ' (AI)' : '') + ': ' + text, 'people');
      return P.actions.advrun();
    }
    H.render();
    var el = document.getElementById('ask-result'); if (el) el.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
  function fieldNames(keys, byKey) { return keys.map(function (k) { return k === 'services' ? T('Rosters') : byKey[k] ? byKey[k].label : T(Ask.THING_LABEL[k] || k); }).join(', '); }
  function askPanel(F, byKey) {
    var a = state.ask, r = a && a.r, mic = askMicOk();
    var html = '<section class="panel ask" id="ask" data-noauto><h2>' + T('Ask in your own words') + '</h2>' +
      '<form class="ask-row" onsubmit="return false"><input type="search" id="ask-q" value="' + esc(a ? a.text : '') + '" placeholder="' + esc('e.g. ' + ASK_EX[0]) + '" autocomplete="off" enterkeyhint="search" aria-label="' + esc(T('Ask in your own words')) + '">' +
        (mic ? '<button type="button" class="icon-btn ask-mic" id="ask-mic" data-act="people:askmic" aria-label="' + esc(T('Speak your question – your phone or browser’s speech service turns it into text')) + '" title="' + esc(T('Speak your question – your phone or browser’s speech service turns it into text')) + '">' +
          H.icon('M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM19 11a7 7 0 0 1-14 0M12 18v3', 20) + '</button>' : '') +
        '<button type="submit" class="btn primary" data-act="people:ask">' + H.icon(H.ICON.search, 18) + T('Ask') + '</button></form>' +
      '<p class="ask-live" id="ask-live" role="status" aria-live="polite"' + (a && a.thinking ? '>' + T('Asking the AI…') : ' hidden>') + '</p>' +
      (S.aiReady && S.aiReady() ? '<p class="hint ask-ai-note">' + T('Your question is sent to Google’s Gemini AI to be understood. No church records are sent.') +
        ' <small>Protected by reCAPTCHA: Google’s <a href="https://policies.google.com/privacy" target="_blank" rel="noopener">Privacy Policy</a> and <a href="https://policies.google.com/terms" target="_blank" rel="noopener">Terms</a> apply.</small></p>' : '') +
      // The examples: open until something has been asked, then folded away (tap to open again)
      '<details class="ask-exw"' + (a ? '' : ' open') + '><summary class="hint">' + T('Type or say what you’re looking for, in English. Tap an example to try it:') + '</summary><div class="ask-ex">' +
        ASK_EX.filter(function (x, i) { return i !== 2 || canRoster(); }).map(function (x) { return '<button type="button" class="ask-chip" data-act="people:askex">' + esc(x) + '</button>'; }).join('') + '</div></details>';
    if (r) {
      var said = r.kind === 'people' ? state.adv.filters.map(function (f) { return PS.describe(f, byKey[f.field], function (v) { return advShow({ type: byKey[f.field] && byKey[f.field].type === 'date' ? 'date' : 'text' }, v); }); })
        : (r.said || []).map(function (x) { return T(x[0], x[1] || undefined); });
      var none = r.kind === 'people' ? !r.filters.length : false;
      html += '<div class="ask-said" id="ask-said">' + (none ? '<p class="note bad" role="alert">' + T('Nothing in that was understood. Try one of the examples.') + '</p>' :
        (r.aiFailed ? '<p class="hint">' + T('The AI couldn’t be reached, so Church & Trellis’s own rules were used.') + '</p>' : '') +
        '<p><b>' + T(r.ai ? 'Understood by AI as' : 'Understood as') + ':</b> ' + said.map(function (x) { return '<span class="tag">' + esc(x) + '</span>'; }).join(r.kind === 'people' && state.adv.match === 'logic' ? ' ' : ' ') +
        (r.kind === 'people' && state.adv.match === 'logic' ? ' <span class="muted small">(' + esc(state.adv.logic) + ')</span>' : '') + '</p>') +
        (r.noPerson ? '<p class="note bad">' + T('No one called “{name}” was found.', { name: esc(r.noPerson) }) + '</p>' : '') +
        (r.refused.length ? '<p class="note bad">' + (r.refused.indexOf('services') >= 0 ? T('You can’t see the rosters, so services can’t be searched.') : T('Your role can’t search on: {fields}', { fields: esc(fieldNames(r.refused, byKey)) })) + '</p>' : '') +
        (r.unknown.length ? '<p class="hint">' + T('Not understood: {words}', { words: esc(r.unknown.join(' ')) }) + '</p>' : '') + '</div>';
      if (r.kind === 'services' && r.q && canRoster() && !r.noPerson) html += servicesResult(r.q);
    }
    return html + '</section>';
  }
  function servicesResult(q) {
    var st = S.settings(), special = Serving.specialSlots(st).map(function (x) { return x.id; });
    var rows = Ask.services({ services: S.list('services'), assignments: S.list('assignments'), positions: S.list('positions'), timeOf: timeOf,
      runsAt: function (p, s) { return RosterCore.runsAt(p, s, special) && !(Serving.isCommunion(p) && !Serving.hasCommunion(s, st)); } }, q);
    return '<div id="ask-result"><h3 style="margin:16px 0 8px">' + TN('{n} service found', '{n} services found', rows.length) + '</h3>' + (rows.length ? '<div class="table-wrap"><table class="simple"><thead><tr><th>' + T('Date') + '</th><th>' + T('Service') + '</th>' +
      (q.personId ? '<th>' + T('Serving') + '</th>' : '') + '<th>' + T('Still needed') + '</th></tr></thead><tbody>' + rows.map(function (x) {
        var s = x.service;
        return '<tr><td><a href="#/rosters">' + esc(H.fmt(s.date)) + '</a></td><td>' + esc(Serving.slotLabel(Serving.slotOf(s), st)) + '</td>' +
          (q.personId ? '<td>' + esc(x.mine.map(function (p) { return p.name; }).join(', ')) + '</td>' : '') +
          '<td>' + (x.gaps.length ? esc(x.gaps.map(function (g) { return g.position.name + (g.missing > 1 ? ' ×' + g.missing : ''); }).join(', ')) : '<span class="muted">' + T('All filled') + '</span>') + '</td></tr>';
      }).join('') + '</tbody></table></div>' : '<p class="empty">' + T('No services match.') + '</p>') + '</div>';
  }
  /* ---------- the microphone: the browser's own speech-to-text, or the Android app's (ChurchHubApp.listen) ---------- */
  function speechApi() { return typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition); }
  function appListens() { return typeof window !== 'undefined' && window.ChurchHubApp && typeof window.ChurchHubApp.listen === 'function'; }
  function askMicOk() { return !!(appListens() || speechApi()); }
  function speechLang() { return 'en-' + (Countries.church(S.settings()).code || 'ZA'); }
  var rec = null;
  function micState(on, msg) {
    var b = document.getElementById('ask-mic'), live = document.getElementById('ask-live');
    if (b) { b.classList.toggle('on', !!on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }
    if (live) { live.textContent = msg || ''; live.hidden = !msg; }
  }
  /** What was heard: into the box, then asked (the Android app calls this too, with null when nothing was heard). */
  window.churchHubHeard = function (text, final) {
    var box = document.getElementById('ask-q');
    if (text == null) { micState(false, T('Couldn’t hear that – try again.')); return; }
    if (box) box.value = text;
    if (final !== false) { micState(false, ''); ask(text); }
  };
  function listen() {
    if (rec) { try { rec.stop(); } catch (e) { /* already stopped */ } return; }
    if (appListens()) { micState(true, T('Listening… speak now')); window.ChurchHubApp.listen(speechLang()); return; }
    var SR = speechApi(); if (!SR) return;
    var got = '', r = rec = new SR();
    r.lang = speechLang(); r.interimResults = true; r.maxAlternatives = 1; r.continuous = false;
    r.onresult = function (ev) {
      var t = ''; for (var i = 0; i < ev.results.length; i++) t += ev.results[i][0].transcript;
      got = t; window.churchHubHeard(t, false);
    };
    r.onerror = function (ev) { rec = null; micState(false, ev.error === 'not-allowed' || ev.error === 'service-not-allowed' ? T('Allow the microphone for Church & Trellis in your browser’s settings.') : T('Couldn’t hear that – try again.')); };
    r.onend = function () { var had = rec; rec = null; if (had && got.trim()) window.churchHubHeard(got.trim(), true); else if (had) micState(false, ''); };
    micState(true, T('Listening… speak now'));
    try { r.start(); } catch (e) { rec = null; micState(false, T('Couldn’t hear that – try again.')); }
  }
  function renderSearch() {
    var crumb = '<a class="crumb" href="#/people">' + H.icon(H.ICON.back, 16) + T('People') + '</a>';
    if (!canBasic()) return crumb + '<p class="empty">' + T('Advanced search isn’t available to you.') + '</p>';
    var A = state.adv, F = searchFields(), byKey = {}, groups = [];
    F.forEach(function (f) { byKey[f.key] = f; if (groups.indexOf(f.group) < 0) groups.push(f.group); });
    A.cols = A.cols.filter(function (k) { return byKey[k] && !byKey[k].noCol && k !== 'name'; });
    // like Elvanto: open the list, then type part of a field's name ("marit") to narrow it down. Also for Add a column (i = 'col').
    var fieldSelect = function (f, i, list, label) {
      var cur = byKey[f.field], col = i === 'col', FL = list || F;
      return '<span class="adv-fpick" data-i="' + i + '">' +
        '<button type="button" class="adv-fbtn" data-i="' + i + '" aria-haspopup="listbox" aria-expanded="false" aria-label="' + esc(col ? T('Add a column') : T('Filter {n}: search on {field}', { n: i + 1, field: cur ? cur.label : T('nothing yet') })) + '">' +
          '<span>' + esc(label || (cur ? cur.label : T('Choose a field…'))) + '</span></button>' +
        '<span class="adv-fpop" hidden><input type="search" class="adv-ff" data-i="' + i + '" placeholder="' + esc(T('Type to find a field…')) + '" autocomplete="off" aria-label="' + esc(T('Type to find a field')) + '" aria-controls="adv-fl' + i + '">' +
          '<span class="adv-flist" id="adv-fl' + i + '" role="listbox">' + groups.filter(function (g) { return FL.some(function (x) { return x.group === g; }); }).map(function (g) {
            return '<span class="adv-fg" role="group" aria-label="' + esc(g) + '"><span class="adv-fgh">' + esc(g) + '</span>' + FL.filter(function (x) { return x.group === g; }).map(function (x) {
              return '<button type="button" class="adv-fo' + (x.key === f.field ? ' on' : '') + '" role="option" aria-selected="' + (x.key === f.field) + '" data-i="' + i + '" data-key="' + x.key + '" data-text="' + esc(x.label) + '">' + esc(x.label) + '</button>';
            }).join('') + '</span>';
          }).join('') + '<span class="adv-fnone muted" hidden>' + T('No field matches') + '</span></span></span>' +
        '<select class="' + (col ? '' : 'adv-field ') + 'sr-only"' + (col ? ' id="adv-addcol"' : '') + ' data-i="' + i + '" tabindex="-1" aria-hidden="true">' + (cur ? '' : '<option value="">' + T('Choose…') + '</option>') + groups.map(function (g) {   // the same list, for the tests and screen readers
          return '<optgroup label="' + esc(g) + '">' + FL.filter(function (x) { return x.group === g; }).map(function (x) { return '<option value="' + x.key + '"' + (x.key === f.field ? ' selected' : '') + '>' + esc(x.label) + '</option>'; }).join('') + '</optgroup>';
        }).join('') + '</select></span>';
    };
    var word = A.match === 'any' ? 'OR' : 'AND', logicNote = '';
    if (A.match === 'logic' && A.logic.trim()) { var pl = PS.parseLogic(A.logic, A.filters.length); if (!pl.error && pl.unused.length) logicNote = '<p class="hint">' + T('Not used in your logic: filter {list}.', { list: pl.unused.join(', ') }) + '</p>'; }
    var html = crumb + '<div class="page-head"><div><h1>' + T('Advanced search') + '</h1><p class="lead">' + T('Find people by any mix of details. You can only search on what your role may see.') + '</p></div></div>' +
      askPanel(F, byKey) +
      '<div id="adv">' + savedPanel(byKey) + '<section class="panel"><h2>' + T('Filters') + '</h2>' +
      '<label class="field" style="max-width:420px">' + T('Match') + '<select id="adv-match">' + [['all', TX('All of the following filters')], ['any', TX('Any of the following filters')], ['logic', TX('Advanced: your own logic')]].map(function (m) {
        return '<option value="' + m[0] + '"' + (A.match === m[0] ? ' selected' : '') + '>' + esc(T(m[1])) + '</option>'; }).join('') + '</select></label>' +
      (A.match === 'logic' ? '<label class="field">' + T('Your own logic') + '<input id="adv-logic" value="' + esc(A.logic) + '" placeholder="' + esc(T('e.g. (1 AND 2) OR (3 AND 4)')) + '" autocomplete="off"><small>' + T('Use the filter numbers with AND, OR, NOT and brackets. AND is worked out before OR, so use brackets to be clear.') + '</small></label>' + logicNote : '') +
      (A.filters.length ? '<div class="adv-rows">' + A.filters.map(function (f, i) {
        var def = byKey[f.field];
        var ops = def ? PS.opsFor(def.type) : [];
        return (i && A.match !== 'logic' ? '<div class="adv-join"><span>' + word + '</span></div>' : '') +
          '<div class="adv-row' + (i === A.fresh ? ' adv-new' : '') + '">' + (A.match === 'logic' ? '<span class="adv-n">' + (i + 1) + '.</span>' : '') + fieldSelect(f, i) +
          '<select class="adv-op" data-i="' + i + '" aria-label="' + esc(T('Filter {n}: how to compare', { n: i + 1 })) + '"' + (def ? '' : ' disabled') + '>' + ops.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === f.op ? ' selected' : '') + '>' + esc(T(o[1])) + '</option>'; }).join('') + '</select>' +
          (def ? valueBox(f, def, i) : '<span></span>') +
          '<button type="button" class="adv-x" data-act="people:advdel" data-i="' + i + '" aria-label="' + esc(T('Remove filter {n}', { n: i + 1 })) + '" title="' + esc(T('Remove this filter')) + '">' + H.icon(H.ICON.x, 16) + '</button></div>';
      }).join('') + '</div>' +
        '<button type="button" class="adv-add" data-act="people:advadd" data-i="' + (A.filters.length - 1) + '">' + H.icon(H.ICON.plus, 18) + '<span>' + T('Add a filter') + '</span></button>' : '<p class="muted">' + T('No filters: Search finds everyone.') + ' <button class="btn small" data-act="people:advadd" data-i="-1">' + H.icon(H.ICON.plus, 16) + T('Add a filter') + '</button></p>') +
      '</section>' +
      '<section class="panel"><h2>' + T('Columns to show') + '</h2><p class="hint" style="margin-top:0">' + T('Name always comes first. Drag a column to change the order.') + '</p><div class="adv-cols">' +
      '<span class="adv-col fixed">' + T('Name') + '</span>' + A.cols.map(function (k, i) {
        // Drag a column to move it (finger or mouse); with the keyboard, the arrow keys move it (colDrag below)
        return '<span class="adv-col" data-k="' + k + '" tabindex="0" aria-label="' + esc(T('{column}: drag, or use the arrow keys, to move it', { column: byKey[k].label })) + '">' +
          '<span class="adv-grip" aria-hidden="true">' + GRIP + '</span>' + esc(byKey[k].label) +
          '<button class="icon-btn ghost" data-act="people:advcol" data-k="' + k + '" data-m="0" aria-label="' + esc(T('Remove column {column}', { column: byKey[k].label })) + '">' + H.icon(H.ICON.x, 14) + '</button></span>';
      }).join('') + '</div>' +
      '<div class="field adv-addcol-w" style="max-width:320px;margin-top:12px"><span>' + T('Add a column') + '</span>' +
        fieldSelect({ field: '' }, 'col', F.filter(function (x) { return x.key !== 'name' && !x.noCol && A.cols.indexOf(x.key) < 0; }), T('Type or choose a field…')) + '</div></section>' +
      '<div class="btns" style="margin:4px 0 18px"><button class="btn primary" data-act="people:advrun">' + H.icon(H.ICON.search, 18) + T('Search') + '</button><button class="btn" data-act="people:advreset">' + T('Start again') + '</button></div></div>';
    if (!A.ran) return html;
    var r = advRun(F);
    if (r.error) return html + '<p class="note bad" role="alert" id="adv-result">' + esc(r.error) + '</p>';
    var cols = ['name'].concat(A.cols), what = A.filters.map(function (f, i) { return (A.match === 'logic' ? (i + 1) + '. ' : '') + PS.describe(f, byKey[f.field], function (v) { return advShow({ type: byKey[f.field].type === 'anniv' ? 'anniv' : byKey[f.field].type === 'date' ? 'date' : 'text' }, v); }); });
    var bulk = canBulk(), sel = A.sel || (A.sel = {}), ids = r.rows.map(function (x) { return x.id; });
    Object.keys(sel).forEach(function (id) { if (ids.indexOf(id) < 0) delete sel[id]; });   // only people in these results can stay ticked
    var nSel = Object.keys(sel).length;
    return html + '<section class="panel" id="adv-result">' + bulkUndoNote() + '<div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:8px"><h2 style="margin:0">' + TN('{n} person found', '{n} people found', r.rows.length) + '</h2>' +
      '<div class="btns"' + (maySaveSearch() ? ' style="flex-grow:1"' : '') + '>' + (bulk && r.rows.length ? '<button class="btn small' + (nSel ? ' primary' : '') + '" data-act="people:bulk"' + (nSel ? '' : ' disabled') + ' id="adv-bulk">' + (nSel ? T('Change {n} selected…', { n: nSel }) : T('Change selected…')) + '</button>' : '') +
      (r.rows.length ? '<button class="btn small" data-act="people:advcsv">' + H.icon(H.ICON.download, 16) + T('Download (CSV)') + '</button>' : '') +
      // For the ticked people, or everyone found: name badges to print, and an invitation to become a Church Partner
      (r.rows.length && P.mailSearchButton ? P.mailSearchButton() : '') +   // Email these people: only while email is switched on
      (r.rows.length && (H.can('*') || H.can('people.edit')) ? '<button class="btn small" data-act="people:advbadges">' + (nSel ? T('Add {n} ticked to name badges', { n: nSel }) : T('Add everyone found to name badges')) + '</button>' +
        (P.inviteApp ? '<button class="btn small" data-act="people:advapp">' + (nSel ? T('Invite {n} ticked to Church & Trellis', { n: nSel }) : T('Invite everyone found to Church & Trellis')) + '</button>' : '') +
        (P.invite && window.QR ? '<button class="btn small" data-act="people:advinvite">' + (nSel ? T('Invite {n} ticked to apply', { n: nSel }) : T('Invite everyone found to apply')) + '</button>' : '') : '') +
      (maySaveSearch() ? '<span style="margin-left:auto">' + H.menu(T('More'), ['<button class="btn ghost" data-act="people:savesearch">' + T('Save this search') + '</button>'], 'keep') + '</span>' : '') + '</div></div>' +
      (r.rows.length > 1 ? '<div style="margin-top:8px">' + sortSwitch() + '</div>' : '') +
      '<p class="hint">' + (what.length ? esc(what.join(A.match === 'all' ? ' · ' + T('and') + ' ' : A.match === 'any' ? ' · ' + T('or') + ' ' : ' · ')) + (A.match === 'logic' ? ' · ' + esc(T('Logic: {logic}', { logic: A.logic })) : '') : T('Everyone')) +
      (A.filters.some(function (f) { return f.field === 'status' || f.field === 'died' || f.field === 'diedYear'; }) ? '' : ' · ' + T('people who have left or died are left out unless you search on Status')) + '</p>' +
      (r.rows.length ? '<div class="table-wrap"><table class="simple adv-table"><thead><tr>' +
        (bulk ? '<th class="sel"><input type="checkbox" id="adv-selall" aria-label="' + esc(T('Tick everyone found')) + '"' + (nSel && nSel === ids.length ? ' checked' : '') + '></th>' : '') + cols.map(function (k) {
        var on = (A.sort || 'name') === k;
        return '<th' + (on ? ' aria-sort="' + (A.dir > 0 ? 'ascending' : 'descending') + '"' : '') + '><button class="th-sort" data-act="people:advsort" data-k="' + k + '">' + esc(r.byKey[k].label) + (on ? (A.dir > 0 ? ' ▲' : ' ▼') : '') + '</button></th>';
      }).join('') + '</tr></thead><tbody>' + r.rows.map(function (x) {
        return '<tr>' + (bulk ? '<td class="sel"><input type="checkbox" class="adv-sel" value="' + x.id + '" aria-label="' + esc(T('Tick {name}', { name: H.name(x.p) })) + '"' + (sel[x.id] ? ' checked' : '') + '></td>' : '') + cols.map(function (k) { return k === 'name' ? '<td><a href="#/people/p/' + x.id + '">' + listName(x.p) + '</a></td>' : k === 'email' && x.values.email ? '<td><a href="mailto:' + esc(x.values.email) + '" target="_blank" rel="noopener">' + esc(x.values.email) + '</a></td>' : '<td>' + esc(advShow(r.byKey[k], x.values[k])) + '</td>'; }).join('') + '</tr>';
      }).join('') + '</tbody></table></div><p class="hint">' + T('Downloads hold personal information: keep them on church computers and delete them when you’re done ({law}).', { law: esc(PrivacyLaw.forChurch(S.settings()).short) }) + '</p>' : '<p class="empty">' + T('No one matches these filters.') + '</p>') + '</section>';
  }
  /* ---------- changing many people at once (Administrators): tick people in the results, then one field for all of them ---------- */
  function canBulk() { return H.can('*'); }
  /** The people an action on the results is for: those ticked, or everyone found. */
  function advPicked() {
    var r = advRun(searchFields()); if (r.error) return [];
    var sel = state.adv.sel || {}, ticked = r.rows.filter(function (x) { return sel[x.id]; });
    return (ticked.length ? ticked : r.rows).map(function (x) { return x.p; });
  }
  /** What can be changed for many people at once. Things with their own steps (a death, sign-in access, households) can't. */
  /** What can be changed for many people at once. Each says which people it leaves alone (skip) and how it changes a person (set). */
  function bulkFields() {
    var dead = function (p) { return deceased(p) || p.category === 'Deceased'; };
    var plain = function (key) { return function (q, v) { if (v) q[key] = v; else delete q[key]; }; };
    var noHome = function (p) { var a = p.address || {}; return !(a.street || a.street2 || a.city || a.postcode); };
    /** One part of the home address. A country or province on its own isn't an address, so people with none are left out of those. */
    function addr(part, label, o) {
      return Object.assign({ key: 'addr-' + part, label: label, keys: ['address'], get: function (p) { return (p.address || {})[part]; },
        set: function (q, v) { var a = Object.assign({}, q.address || {}); if (v) a[part] = v; else delete a[part]; if (Object.keys(a).some(function (k) { return a[k]; })) q.address = a; else delete q.address; },
        skip: o.needs ? function (p) { return noHome(p) && TX('people with no home address'); } : null, note: o.needs ? TX('People with no home address are left out.') : '' }, o);
    }
    return [
      { key: 'maritalStatus', label: TX('Marital status'), options: MARITAL, keys: ['maritalStatus'], set: plain('maritalStatus'), get: function (p) { return p.maritalStatus; },
        skip: function (p) { return p.familyRole === 'child' && TX('children'); }, note: TX('Children are left out: they have no marital status.') },
      { key: 'category', label: TX('Category'), options: CATS.filter(function (c) { return c !== 'Deceased'; }), keys: ['category'], set: plain('category'), get: function (p) { return p.category; },
        skip: function (p) { return dead(p) && TX('people who have died'); } },
      { key: 'gender', label: TX('Gender'), options: GENDERS, blank: TX('Not recorded'), keys: ['gender'], set: plain('gender'), get: function (p) { return p.gender; } },
      { key: 'partnerSince', label: TX('Date accepted as Church Partner'), date: true, keys: ['partnerSince'], set: plain('partnerSince'), get: function (p) { return p.partnerSince; } },
      { key: 'partnerUpdated', label: TX('Partnership last updated'), date: true, keys: ['partnerUpdated'], set: plain('partnerUpdated'), get: function (p) { return p.partnerUpdated; } },
      { key: 'email', label: TX('Email (where it’s missing)'), options: [TX('Not known')], keys: ['emailUnknown'], set: function (q) { q.emailUnknown = true; },
        skip: function (p) { return p.email ? TX('already have an email address') : p.familyRole === 'child' ? TX('children') : ''; }, note: TX('Only for adults with no email address. Anyone who has one is left alone.') },
      { key: 'mobile', label: TX('Mobile (where it’s missing)'), options: [TX('Not known')], keys: ['mobileUnknown'], set: function (q) { q.mobileUnknown = true; },
        skip: function (p) { return p.mobile ? TX('already have a mobile number') : p.familyRole === 'child' ? TX('children') : ''; }, note: TX('Only for adults with no mobile number. Anyone who has one is left alone.') },
      addr('city', TX('Town or city'), { text: true }),
      addr('postcode', TX('Postcode'), { text: true }),
      addr('province', TX('Province, state or region'), { text: true, list: (Countries.church(S.settings()).regions || []).slice(), needs: true }),
      addr('country', TX('Country'), { options: [Countries.church(S.settings()).name].concat(Countries.all().map(function (c) { return c.name; }).filter(function (n) { return n !== Countries.church(S.settings()).name; })), raw: true, needs: true }),
      { key: 'appRole', label: TX('App access'), options: ['none', 'member', 'rosters', 'kids', 'pastor', 'admin'], optLabel: function (o) { return o === 'none' ? T('No access') : H.roleLabel(o); }, keys: ['appRole'],
        set: function (q, v) { q.appRole = v; }, get: null,
        skip: function (p, v) { var u = H.user(); return u && p.id === u.id ? TX('you (change your own access under App access)') : p.familyRole === 'child' ? TX('children') : dead(p) ? TX('people who have died') : v !== 'none' && !p.email ? TX('people with no email address') : ''; },
        note: TX('People sign in with their email address, so anyone without one is left out. Children and your own access are left out too.') },
      { key: 'household', label: TX('Household (where it’s missing)'), options: [TX('+ New household for each person')], keys: ['familyId'],
        skip: function (p) { return (p.familyId || (p.householdIds || []).length) ? TX('already in a household') : ''; },
        set: function (q, v, made) { var f = S.put('families', { name: q.lastName + ' family', custom: false }); made.push(f.id); q.familyId = f.id; if (!q.familyRole) q.familyRole = 'adult'; },
        note: TX('Each person with no household gets one of their own, named after their surname. People who live together can be moved into one household afterwards.') }
    ].concat(CONSENT_BULK.map(function (pur) {
      // Consent (POPIA): a new record for each person – today's date, how it was given, who recorded it – never a change to an old one
      return { key: 'consent-' + pur, consent: pur, label: 'Consent: ' + pur, show: function () { return T('Consent') + ': ' + T(P.purposeName(pur)); },
        options: [TX('Yes'), TX('No')], keys: [], get: function (p) { var c = P.consentFor(p.id, pur); return c ? (c.given ? 'Yes' : 'No') : ''; },
        skip: function (p) { return p.familyRole === 'child' ? TX('children') : dead(p) ? TX('people who have died') : ''; },
        note: TX('A new consent record for each person, dated today, with how it was given (POPIA). Children are left out: a parent or guardian answers for them on the child’s page.') };
    }));
  }
  /** Consents an Administrator may record for many adults at once (Children's medical notes stay with Children's ministry). */
  var CONSENT_BULK = ['Church records', 'Email', 'SMS', 'Church directory', 'Care group', 'Photos'];
  var CONSENT_HOW = [TX('Paper connect card'), TX('Online form'), TX('In person (verbal)'), TX('Email')];
  function fieldName(x) { return x.show ? x.show() : T(x.label); }
  function bulkUndoNote() {
    var u = state.bulkUndo; if (!u) return '';
    var why = Object.keys(u.skipped || {}).map(function (k) { return u.skipped[k] + ' ' + T(k); });
    var what = u.changes.length === 1 ? TN('Changed {field} to {value} for {n} person', 'Changed {field} to {value} for {n} people', u.items.length, { field: '<b>' + esc(u.changes[0].show) + '</b>', value: '<b>' + esc(u.changes[0].shown) + '</b>' }) :
      TN('Made {c} changes for {n} person', 'Made {c} changes for {n} people', u.items.length, { c: u.changes.length }) + ': ' + u.changes.map(function (c) { return '<b>' + esc(c.show) + '</b> → ' + esc(c.shown); }).join(', ');
    return '<div class="note ok" role="status" style="margin-bottom:12px">' + what + (why.length ? ' (' + esc(T('left out: {who}', { who: why.join(', ') })) + ')' : '') + '. <button class="link" data-act="people:bulkundo">' + T('Undo') + '</button></div>';
  }
  function bulkValueBox(fd, i) {
    var id = 'bk-v-' + i;
    return fd.date ? '<input type="date" class="bk-v" id="' + id + '" data-i="' + i + '" max="' + H.today() + '">' :
      fd.text ? '<input class="bk-v" id="' + id + '" data-i="' + i + '" autocomplete="off"' + (fd.list && fd.list.length ? ' list="bk-list-' + i + '"><datalist id="bk-list-' + i + '">' + fd.list.map(function (o) { return '<option value="' + esc(o) + '">'; }).join('') + '</datalist>' : '>') :
      '<select class="bk-v" id="' + id + '" data-i="' + i + '">' + (fd.blank ? '<option value="">' + esc(T(fd.blank)) + '</option>' : '<option value="">' + T('Choose…') + '</option>') +
        fd.options.map(function (o) { return '<option value="' + esc(o) + '">' + esc(fd.optLabel ? fd.optLabel(o) : fd.raw ? o : T(o)) + '</option>'; }).join('') + '</select>';
  }
  /** One change in the dialog: what to change, the new value, and what goes with it. */
  function bulkRow(F, fd, i) {
    return '<div class="bk-row" data-i="' + i + '"><div class="two"><label class="field req">' + T('What to change') + '<select class="bk-f" data-i="' + i + '">' + F.map(function (x) { return '<option value="' + x.key + '"' + (x.key === fd.key ? ' selected' : '') + '>' + esc(fieldName(x)) + '</option>'; }).join('') + '</select></label>' +
      '<label class="field' + (fd.blank ? '' : ' req') + '" id="bk-v-f-' + i + '">' + T('New value') + bulkValueBox(fd, i) + '</label></div>' +
      '<label class="field req" id="bk-m-f-' + i + '"' + (fd.consent ? '' : ' hidden') + '>' + T('How it was given') + '<select id="bk-m-' + i + '"><option value="">' + T('Choose…') + '</option>' + CONSENT_HOW.map(function (m) { return '<option value="' + esc(m) + '">' + esc(T(m)) + '</option>'; }).join('') + '</select></label>' +
      '<p class="hint" id="bk-note-' + i + '">' + esc(fd.note ? T(fd.note) : '') + '</p>' +
      '<div class="row" style="justify-content:space-between;gap:8px;flex-wrap:wrap"><label class="check" id="bk-empty-w-' + i + '"' + (fd.get ? '' : ' hidden') + '><input type="checkbox" id="bk-empty-' + i + '"><span>' + T('Only where it’s empty – leave anything already filled in') + '</span></label>' +
      (i ? '<button type="button" class="link" data-act="people:bulkless" data-i="' + i + '">' + T('Remove this change') + '</button>' : '') + '</div></div>';
  }
  /** ids: the people to change (Advanced search's ticked people, or those ticked on the People list). Several changes at once. */
  function bulkDialog(ids) {
    state.bulkFrom = ids ? 'list' : 'adv'; ids = ids || Object.keys((state.adv && state.adv.sel) || {}); state.bulkIds = ids;
    var F = bulkFields();
    if (!ids.length) return;
    state.bulkRows = 1;
    H.modal(H.dialogHead(TN('Change {n} person', 'Change {n} people', ids.length), T('The same changes for everyone you ticked. You can undo them straight after.')) + '<div class="dlg-body" id="bk-body">' +
      '<div id="bk-rows">' + bulkRow(F, F[0], 0) + '</div>' +
      '<button type="button" class="btn small" data-act="people:bulkmore" style="margin:4px 0 12px">' + H.icon(H.ICON.plus, 16) + T('Add another change') + '</button>' +
      '<details><summary class="small">' + T('Who will change ({n})', { n: ids.length }) + '</summary><p class="small muted" style="margin:6px 0 0">' + esc(ids.map(function (id) { return H.name(S.get('people', id)); }).join(', ')) + '</p></details>' +
      '<p id="bk-err" class="note bad" hidden></p></div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn primary" data-act="people:bulksave">' + TN('Change {n} person', 'Change {n} people', ids.length) + '</button></div>', T('Change many people'));
    document.getElementById('bk-body').addEventListener('change', function (ev) {
      var fs = ev.target; if (!fs.classList || !fs.classList.contains('bk-f')) return;
      var i = fs.dataset.i, fd = F.filter(function (x) { return x.key === fs.value; })[0], box = document.getElementById('bk-v-f-' + i);
      box.innerHTML = T('New value') + bulkValueBox(fd, i); box.classList.toggle('req', !fd.blank);
      document.getElementById('bk-note-' + i).textContent = fd.note ? T(fd.note) : '';
      document.getElementById('bk-empty-w-' + i).hidden = !fd.get; if (!fd.get) document.getElementById('bk-empty-' + i).checked = false;
      document.getElementById('bk-m-f-' + i).hidden = !fd.consent;
      H.markRequired();
    });
    H.markRequired();
  }
  /** The changes as chosen in the dialog, checked: [{ fd, v, how, onlyEmpty }], or { error }. */
  function bulkRead() {
    var F = bulkFields(), out = [], seen = {}, err = '';
    Array.prototype.forEach.call(document.querySelectorAll('.bk-row'), function (row) {
      if (err) return;
      var i = row.dataset.i, fd = F.filter(function (x) { return x.key === row.querySelector('.bk-f').value; })[0], v = document.getElementById('bk-v-' + i).value.trim();
      if (seen[fd.key]) { err = T('{field} is chosen twice.', { field: fieldName(fd) }); return; } seen[fd.key] = 1;
      if (fd.key === 'addr-province' && v) v = Countries.region(v, Countries.church(S.settings()).code);   // "kzn" → KwaZulu-Natal
      if (!v && !fd.blank) { err = T('Choose the new value.') + ' (' + fieldName(fd) + ')'; return; }
      var how = fd.consent ? document.getElementById('bk-m-' + i).value : '';
      if (fd.consent && !how) { err = T('Choose how it was given.') + ' (' + fieldName(fd) + ')'; return; }
      out.push({ fd: fd, v: v, how: how, onlyEmpty: !!fd.get && document.getElementById('bk-empty-' + i).checked });
    });
    return err ? { error: err } : out;
  }
  function advCsv() {
    var F = searchFields(), r = advRun(F); if (r.error) return;
    var cols = ['name'].concat(state.adv.cols);
    var raw = function (f, v) { if (Array.isArray(v)) return v.join('; '); if (f.type === 'yesno') return v ? 'Yes' : 'No'; if (f.type === 'date') return String(v || '').slice(0, 10); if (f.type === 'anniv') return advShow(f, v); return v == null ? '' : v; };
    var rows = [cols.map(function (k) { return r.byKey[k].en || r.byKey[k].label; })].concat(r.rows.map(function (x) { return cols.map(function (k) { return k === 'name' ? H.name(x.p) : raw(r.byKey[k], x.values[k]); }); }));
    var text = rows.map(function (row) { return row.map(function (v) { v = String(v == null ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(','); }).join('\r\n');
    S.audit('Downloaded an advanced search: ' + r.rows.length + ' people (' + cols.map(function (k) { return r.byKey[k].en || r.byKey[k].label; }).join(', ') + ')', 'people');
    H.download('people-search-' + H.today() + '.csv', text, 'text/csv');
  }
  function fieldClose() {
    document.querySelectorAll('.adv-fpop').forEach(function (p) { p.hidden = true; });
    document.querySelectorAll('.adv-fbtn').forEach(function (b) { b.setAttribute('aria-expanded', 'false'); });
  }
  function fieldActive(pop, o) {
    pop.querySelectorAll('.adv-fo.act').forEach(function (x) { x.classList.remove('act'); });
    if (o) { o.classList.add('act'); try { o.scrollIntoView({ block: 'nearest' }); } catch (e) {} }
  }
  function fieldOpen(b) {   // returns the box to type in
    var pick = b.closest('.adv-fpick'), pop = pick.querySelector('.adv-fpop'), inp = pop.querySelector('.adv-ff');
    pop.hidden = false; b.setAttribute('aria-expanded', 'true'); inp.value = ''; fieldFilter(inp);
    fieldActive(pop, pop.querySelector('.adv-fo.on') || pop.querySelector('.adv-fo')); inp.focus();
    return inp;
  }
  function fieldFilter(inp) {   // narrow the list to the fields whose name has every word typed, even part-words
    var pop = inp.closest('.adv-fpop'), q = inp.value.trim(), first = null;
    pop.querySelectorAll('.adv-fg').forEach(function (g) {
      var any = false;
      g.querySelectorAll('.adv-fo').forEach(function (o) { var ok = !q || H.matches(o.dataset.text, q); o.hidden = !ok; if (ok) { any = true; if (!first) first = o; } });
      g.hidden = !any;
    });
    pop.querySelector('.adv-fnone').hidden = !!first;
    fieldActive(pop, q ? first : pop.querySelector('.adv-fo.on') || first);
  }
  function fieldPick(o) {
    var i = o.dataset.i;
    if (i === 'col') { fieldClose(); state.adv.cols.push(o.dataset.key); H.render(); var cb = document.querySelector('.adv-fbtn[data-i="col"]'); if (cb) cb.focus(); return; }
    var sel = document.querySelector('.adv-field[data-i="' + i + '"]'); if (!sel) return;
    fieldClose();
    if (sel.value !== o.dataset.key) { sel.value = o.dataset.key; advSync(sel); H.render(); }
    var b = document.querySelector('.adv-fbtn[data-i="' + i + '"]'); if (b) b.focus();
  }
  function advSync(el) {   // keep what is typed in the state, so a refresh never loses it
    var A = state.adv, i = +el.dataset.i, f = A.filters[i];
    if (el.classList.contains('adv-v') && f) { f[el.dataset.k] = el.value; return false; }
    if (el.classList.contains('adv-field') && f) { f.field = el.value; var d = searchFields().filter(function (x) { return x.key === el.value; })[0]; f.op = d ? (d.type === 'text' ? 'has' : PS.opsFor(d.type)[0][0]) : ''; /* text: "contains" is what people expect */ f.value = f.value2 = ''; f.unit = 'days'; return true; }
    if (el.classList.contains('adv-op') && f) { var k1 = PS.valueKind('', f.op); f.op = el.value; if (PS.valueKind('', f.op) !== k1) { f.value = f.value2 = ''; } f.unit = f.unit || 'days'; return true; }
    if (el.id === 'adv-match') { A.match = el.value; return true; }
    if (el.id === 'adv-logic') { A.logic = el.value; return false; }
    if (el.id === 'adv-addcol' && el.value) { A.cols.push(el.value); return true; }
    return false;
  }


  Object.assign(P.actions, {
    advadd: function (el) { var i = +el.dataset.i, prev = state.adv.filters[i]; state.adv.filters.splice(i + 1, 0, { field: prev ? prev.field : 'name', op: prev ? prev.op : 'has', value: '', value2: '', unit: 'days' }); state.adv.fresh = i + 1; H.render(); delete state.adv.fresh; var s2 = document.querySelectorAll('.adv-fbtn')[i + 1]; if (s2) s2.focus(); },
    advdel: function (el) {
      // The row folds away gently first (at once if the phone asks for less movement), then the list is drawn again.
      var row = el.closest('.adv-row'), go = function () { state.adv.filters.splice(+el.dataset.i, 1); H.render(); };
      if (!row || !window.matchMedia || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return go();
      row.classList.add('adv-gone'); setTimeout(go, 180);
    },
    advcol: function (el) {
        var c = state.adv.cols, i = c.indexOf(el.dataset.k), m = +el.dataset.m;
        if (i < 0) return;
        if (!m) c.splice(i, 1); else if (c[i + m]) { c[i] = c[i + m]; c[i + m] = el.dataset.k; }
        H.render();
      },
    ask: function () { var b = document.getElementById('ask-q'); if (b) ask(b.value); },
    askex: function (el) { var b = document.getElementById('ask-q'); if (b) b.value = el.textContent; ask(el.textContent); },
    askmic: function () { listen(); },
    advrun: function () {
      var go = function () { state.adv.ran = true; H.render(); var r = document.getElementById('adv-result'); if (r) r.scrollIntoView({ block: 'start', behavior: 'smooth' }); };
      var idf = idFilters(); idf.forEach(function (f) { f.value = String(f.value || '').replace(/\s+/g, ''); });
      if (usesUsage() && window.UsageUI && UsageUI.forSearch) {   // fresh each time Search is pressed
        UsageUI.forSearch().then(function (u) { usageInfo = u; go(); }, function () { H.toast(T('Couldn’t load how much people use the app'), true); });
        return;
      }
      if (!idf.length || !H.can('idnumbers') || idTooShort()) return go();
      Store.idNumbers().then(function (all) {   // fresh each time Search is pressed, and logged with who was found
        idNums = all; go();
        var r = advRun(searchFields()); if (r.error) return;
        var names = r.rows.map(function (x) { return H.name(x.p); });
        S.audit('Searched by ID number (advanced search): ' + (names.length ? names.length + ' found – ' + names.slice(0, 10).join(', ') + (names.length > 10 ? ', …' : '') : 'nobody found'), 'people');
      }, function () { H.toast(T('Couldn’t load the ID numbers'), true); });
    },
    savesearch: function () {
      if (!maySaveSearch()) return;
      var byKey = keysOf(searchFields()), why = PS.cantSave(state.adv, byKey, smartLists());
      if (!why) return nameDialog();
      H.modal(H.dialogHead(T('Save this search')) + '<div class="dlg-body"><p class="note bad" id="ss-no" style="margin:0">' + esc(why) + '</p></div>' +
        '<div class="dlg-foot"><button class="btn primary" data-act="hub:close">' + T('Close') + '</button></div>', T('Save this search'));
    },
    savedrename: function (el) { var l = smartList(el.dataset.id); if (l && maySaveSearch()) nameDialog(l); },
    savedsave: function (el) {
      if (!maySaveSearch()) return;
      var id = el.dataset.id, old = id && smartList(id), lists = smartLists(), others = lists.filter(function (x) { return x.id !== id; });
      if (id && !old) { H.closeModal(); H.render(); return; }   // deleted on another device meanwhile
      var name = PS.cleanName((document.getElementById('ss-name') || {}).value), byKey = keysOf(searchFields());
      var why = PS.nameProblem(name, others) || (old ? '' : PS.cantSave(state.adv, byKey, lists));
      if (why) { var err = document.getElementById('ss-err'); err.textContent = why; err.hidden = false; return; }
      if (old) return keepLists(lists.map(function (x) { return x.id === id ? Object.assign({}, x, { name: name }) : x; }), 'Renamed the saved search ' + old.name + ' to ' + name, T('Search renamed'));
      var add = Object.assign({ id: 'sl_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: name }, PS.tidy(state.adv, byKey), { by: (H.user() || {}).id || '' });
      keepLists(lists.concat([add]), 'Saved a search: ' + name, T('Search saved'));
    },
    savedask: function (el) {
      var l = smartList(el.dataset.id); if (!l || !maySaveSearch()) return;
      var title = T('Delete the saved search “{name}”?', { name: l.name });
      H.modal(H.dialogHead(title) + '<div class="dlg-body"><p style="margin:0">' + T('Only the saved search is removed. No one’s details change.') + '</p></div>' +
        '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn danger" data-act="people:saveddel" data-id="' + esc(l.id) + '">' + T('Delete') + '</button></div>', title);
    },
    saveddel: function (el) {
      var l = smartList(el.dataset.id); if (!l || !maySaveSearch()) return;
      keepLists(smartLists().filter(function (x) { return x.id !== l.id; }), 'Deleted the saved search ' + l.name, T('Search deleted'));
    },
    savedrun: function (el) {
      var byKey = keysOf(searchFields()), l = smartList(el.dataset.id); if (!l || PS.cantRun(l, byKey)) return;
      var A = state.adv = emptyAdv(); state.ask = null; idNums = null; usageInfo = null;
      A.filters = l.filters.map(function (f) { return { field: f.field, op: f.op, value: f.value || '', value2: f.value2 || '', unit: f.unit || 'days' }; });
      A.match = l.match; A.logic = l.logic || '';
      A.filters.forEach(function (f) { if (f.field !== 'name' && !byKey[f.field].noCol && A.cols.indexOf(f.field) < 0) A.cols.push(f.field); });
      P.actions.advrun();
    },
    advreset: function () { state.adv = emptyAdv(); state.ask = null; idNums = null; usageInfo = null; H.render(); },
    advsort: function (el) { var A = state.adv; if (A.sort === el.dataset.k) A.dir = -A.dir; else { A.sort = el.dataset.k; A.dir = 1; } H.render(); },
    /** Advanced search → Name badges / Invite: the ticked people, or everyone found. */
    advbadges: function () {
      var list = advPicked(); if (!list.length) return;
      var n = P.addBadges(list, 'Advanced search');
      H.toast(TN('{n} added to the name badges to print', '{n} added to the name badges to print', n));
    },
    advapp: function () { var list = advPicked(); if (list.length) P.inviteApp(list.map(function (p) { return p.id; })); },
    advinvite: function () { var list = advPicked(); if (list.length) P.invite(list.map(function (p) { return p.id; })); },
    advmail: function () { var list = advPicked(); if (list.length) P.mailThese(list.map(function (p) { return p.id; })); },
    advcsv: function () { advCsv(); },
    bulk: function () { if (canBulk()) bulkDialog(); },
    bulkmore: function () {
      var F = bulkFields(), i = state.bulkRows = (state.bulkRows || 1) + 1, used = Array.prototype.map.call(document.querySelectorAll('.bk-f'), function (x) { return x.value; });
      var fd = F.filter(function (x) { return used.indexOf(x.key) < 0; })[0] || F[0];
      document.getElementById('bk-rows').insertAdjacentHTML('beforeend', bulkRow(F, fd, i - 1)); H.markRequired();
    },
    bulkless: function (el) { var r = document.querySelector('.bk-row[data-i="' + el.dataset.i + '"]'); if (r) r.remove(); },
    bulksave: function (el) {
        if (!canBulk()) return;
        var ch = bulkRead(), err = document.getElementById('bk-err');
        if (ch.error) { err.textContent = ch.error; err.hidden = false; return; }
        var ids = state.bulkIds || [], from = state.bulkFrom === 'list' ? 'People list' : 'Advanced search', items = [], skipped = {}, made = [];
        if (!H.confirmBtn(el, TN('Click again to change {n} person', 'Click again to change {n} people', ids.length))) return;
        H.closeModal();
        var shown = function (c) { return c.fd.optLabel ? c.fd.optLabel(c.v) : c.v ? (c.fd.raw ? c.v : T(c.v)) : T('nothing'); };
        var label = function (c) { return c.fd.label.toLowerCase() + ' to ' + (c.v || 'nothing'); };
        H.busy('Changing ' + ids.length + (ids.length === 1 ? ' person' : ' people') + '…', function () {
          ids.forEach(function (id) {
            var p = S.get('people', id); if (!p) return;
            var it = { id: id, before: {}, consents: [] }, q = JSON.parse(JSON.stringify(p)), did = [];
            ch.forEach(function (c) {
              var fd = c.fd, v = c.v;
              var why = (fd.skip && fd.skip(p, v)) || (c.onlyEmpty && String(fd.get(p) || '').trim() && TX('already filled in')); if (why) { skipped[why] = (skipped[why] || 0) + 1; return; }
              if (fd.consent) {   // a new consent record; the old answer is kept, marked as replaced (withdrawnAt), for the audit trail
                var old = P.consentFor(p.id, fd.consent), want = v === 'Yes';
                if (old && !!old.given === want) { skipped[TX('already recorded')] = (skipped[TX('already recorded')] || 0) + 1; return; }
                if (old) { old = JSON.parse(JSON.stringify(old)); old.withdrawnAt = H.today(); S.put('consents', old); }
                var cr = S.put('consents', { personId: p.id, purpose: fd.consent, given: want, date: H.today(), method: c.how, recordedBy: H.name(H.user()), guardianId: '' },
                  'Consent ' + fd.consent + ': ' + (want ? 'agreed' : 'declined') + ' – ' + H.name(p) + ' (' + c.how + ', changing many people at once)');
                it.consents.push({ newId: cr.id, oldId: old ? old.id : '', purpose: fd.consent });
                if (window.CareUI && fd.consent === 'Care group') CareUI.sync(id);   // their care group card follows their consent
                if (window.LifeUI && fd.consent === 'Church directory') LifeUI.sync(id);   // their life group cards follow Contact details
                return;
              }
              var was = {}; fd.keys.forEach(function (k) { was[k] = JSON.stringify(q[k]); });
              fd.set(q, v, made);
              if (fd.keys.every(function (k) { return JSON.stringify(q[k]) === was[k]; })) return;   // nothing to change
              fd.keys.forEach(function (k) { if (!(k in it.before)) it.before[k] = p.hasOwnProperty(k) ? { v: p[k] } : null; });
              did.push(label(c));
            });
            if (did.length) {
              S.put('people', q, 'Changed ' + did.join(', ') + ' for ' + H.name(q) + ' (changing many people at once)');
              if (q.category !== p.category) P.partnerAgrees(q, p.category);   // becoming a Church Partner: Contact details agreed
            }
            if (did.length || it.consents.length) items.push(it);
          });
          S.audit('Changed ' + ch.map(label).join('; ') + ' for ' + items.length + ' people at once (' + from + ')' + (made.length ? '; ' + made.length + ' households created' : ''), 'people');
          state.bulkUndo = { changes: ch.map(function (c) { return { label: c.fd.label, show: fieldName(c.fd), shown: shown(c) }; }), items: items, skipped: skipped, made: made };
          if (state.bulkFrom === 'list') { if (state.pick) state.pick = {}; } else if (state.adv) state.adv.sel = {}; state.bulkIds = null; H.render(); H.toast(TN('{n} person changed', '{n} people changed', items.length));
        });
      },
    bulkundo: function () {
        var u = state.bulkUndo; if (!u || !canBulk()) return;
        H.busy(T('Undoing…'), function () {
          u.items.forEach(function (it) {
            (it.consents || []).forEach(function (c) {   // take the new record away and bring the old answer back
              S.remove('consents', c.newId, 'Undid consent ' + c.purpose + ' for ' + H.name(S.get('people', it.id)));
              var o = c.oldId && S.get('consents', c.oldId); if (o) { o = JSON.parse(JSON.stringify(o)); delete o.withdrawnAt; S.put('consents', o); }
              if (window.CareUI && c.purpose === 'Care group') CareUI.sync(it.id);
              if (window.LifeUI && c.purpose === 'Church directory') LifeUI.sync(it.id);
            });
            var keys = Object.keys(it.before || {}); if (!keys.length) return;
            var p = S.get('people', it.id); if (!p) return;
            var q = JSON.parse(JSON.stringify(p));
            keys.forEach(function (k) { if (it.before[k]) q[k] = it.before[k].v; else delete q[k]; });
            S.put('people', q, 'Undid changing many people at once: ' + H.name(q));
          });
          (u.made || []).forEach(function (fid) { if (!S.find('people', function (p) { return p.familyId === fid || (p.householdIds || []).indexOf(fid) >= 0; }).length) S.remove('families', fid); });
          S.audit('Undid changing ' + u.changes.map(function (c) { return c.label.toLowerCase(); }).join(', ') + ' for ' + u.items.length + ' people', 'people');
          state.bulkUndo = null; H.render(); H.toast(T('Undone'));
        });
      }
  });

  /* ---------- Columns to show: drag a column to a new place ---------- */
  /** Pick a column up (finger or mouse), move it, let go: the others make room as it passes. The arrow keys do the same
   *  for the keyboard. Name stays first. Set up once; it works on whatever the page has drawn. */
  (function colDrag() {
    if (typeof document === 'undefined') return;
    var d = null;
    function order(box) { return [].map.call(box.querySelectorAll('.adv-col[data-k]'), function (c) { return c.dataset.k; }); }
    function save(cols, focusKey) {
      state.adv.cols = cols; H.render();
      if (focusKey) { var c = document.querySelector('.adv-col[data-k="' + focusKey + '"]'); if (c) c.focus(); }
    }
    document.addEventListener('pointerdown', function (e) {
      var chip = e.target.closest && e.target.closest('.adv-col[data-k]');
      if (!chip || e.target.closest('button') || e.button > 0) return;
      d = { chip: chip, box: chip.parentNode, x: e.clientX, y: e.clientY, id: e.pointerId, on: false };
    });
    document.addEventListener('pointermove', function (e) {
      if (!d || e.pointerId !== d.id) return;
      var dx = e.clientX - d.x, dy = e.clientY - d.y;
      if (!d.on) {
        if (Math.abs(dx) + Math.abs(dy) < 6) return;
        var r = d.chip.getBoundingClientRect();
        d.on = true; d.hole = document.createElement('span'); d.hole.className = 'adv-col adv-hole'; d.hole.style.width = r.width + 'px'; d.hole.style.height = r.height + 'px';
        d.box.insertBefore(d.hole, d.chip); d.box.setAttribute('data-keep', '1');   // a change from elsewhere doesn't redraw the page from under the finger (js/app.js)
        d.chip.classList.add('adv-lift'); d.chip.style.left = r.left + 'px'; d.chip.style.top = r.top + 'px'; d.chip.style.width = r.width + 'px';
      }
      e.preventDefault();
      d.chip.style.transform = 'translate(' + dx + 'px,' + dy + 'px) rotate(-1.5deg)';
      var under = document.elementFromPoint(e.clientX, e.clientY), t = under && under.closest('.adv-col[data-k]');
      if (!t || t === d.chip || t.parentNode !== d.box) return;
      var tr = t.getBoundingClientRect(), after = e.clientX > tr.left + tr.width / 2;
      d.box.insertBefore(d.hole, after ? t.nextSibling : t);
    }, { passive: false });
    function drop(e) {
      if (!d || (e && e.pointerId !== d.id)) return;
      var x = d; d = null; if (!x.on) return;
      x.box.insertBefore(x.chip, x.hole); x.hole.remove();
      x.chip.classList.remove('adv-lift'); x.chip.removeAttribute('style');
      save(order(x.box));
    }
    document.addEventListener('pointerup', drop); document.addEventListener('pointercancel', drop);
    document.addEventListener('keydown', function (e) {
      var chip = e.target.closest && e.target.closest('.adv-col[data-k]');
      if (!chip || e.target !== chip || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
      var cols = order(chip.parentNode), i = cols.indexOf(chip.dataset.k), j = i + (e.key === 'ArrowLeft' ? -1 : 1);
      if (j < 0 || j >= cols.length) return;
      e.preventDefault(); cols.splice(j, 0, cols.splice(i, 1)[0]); save(cols, chip.dataset.k);
    });
  })();

  Object.assign(P, { advCsv: advCsv, advRun: advRun, advShow: advShow, advSync: advSync, awaySoon: awaySoon, bulkDialog: bulkDialog, bulkFields: bulkFields, bulkUndoNote: bulkUndoNote, canBulk: canBulk, emptyAdv: emptyAdv, fieldActive: fieldActive, fieldClose: fieldClose, fieldFilter: fieldFilter, fieldOpen: fieldOpen, fieldPick: fieldPick, renderSearch: renderSearch, savedSearches: savedSearches, searchFields: searchFields, serveInfoTimes: serveInfoTimes, servingInfo: servingInfo, valueBox: valueBox });
})(PeopleParts);
