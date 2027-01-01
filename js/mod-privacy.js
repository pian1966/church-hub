/* Church & Trellis – Privacy (the church's country's law: POPIA, GDPR, … – js/privacy-law.js): Information Officer, checklist, data-subject requests, retention, breaches, audit log. */
(function () {
  'use strict';
  var H = Hub, esc = H.esc, S = Store, T = I18n.t, TN = I18n.tn;
  var TX = function (s) { return s; };   // a text kept in a list, translated where it is shown (the language test checks it)
  var KINDS = [TX('Access (copy of their information)'), TX('Correction'), TX('Deletion'), TX('Objection to processing')];

  function tabs(a) {
    return '<nav class="seg pv-tabs" aria-label="' + esc(T('Privacy')) + '">' + [['', T('Overview')], ['requests', T('Requests')], ['breaches', T('Breaches')], ['audit', T('Audit log')]].map(function (x) {
      return '<a href="#/privacy' + (x[0] ? '/' + x[0] : '') + '" class="' + (x[0] === a ? 'on' : '') + '">' + x[1] + '</a>'; }).join('') + '</nav>';
  }
  /** The privacy law of the church's country (Settings → Country): POPIA in South Africa, GDPR in Europe, … */
  function law() { return PrivacyLaw.forChurch(S.settings()); }
  function head() { var L = law(); return '<div class="page-head"><div><h1>' + T('Privacy ({law})', { law: esc(L.short) }) + '</h1><p class="lead">' + T('Keeping the church on the right side of the {law}: who is responsible, what people agreed to, and every request and incident.', { law: esc(L.name) }) + '</p></div></div>'; }
  function addDays(iso, n) { return LeaveCore.iso(LeaveCore.addDays(LeaveCore.parse(iso), n)); }
  function openRequests() { return S.find('dsr', function (d) { return d.status !== 'Done'; }); }

  function checks() {
    var st = S.settings(), io = st.informationOfficer || {}, people = S.find('people', function (p) { return p.active !== false; });
    var noConsent = people.filter(function (p) { return !PeopleHelpers.hasConsent(p.id, 'Church records'); });
    var kidsNoMed = people.filter(function (p) { return p.familyRole === 'child' && p.medical && !PeopleHelpers.hasConsent(p.id, 'Children’s medical notes'); });
    var overdue = openRequests().filter(function (d) { return d.due < H.today(); }), L = law();
    return [
      [io.name && !/^\[/.test(io.name), T('{role} named', { role: L.officer }), T('Name the person responsible (usually the senior pastor or church administrator).')],
      L.register ? [!!io.registered, T('Registered with the {regulator}', { regulator: L.regulator }), L.register + ' ' + T('Then tick it here.')] : null,
      [!!(st.privacyNotice && st.privacyNotice.length > 80), T('Privacy notice written'), T('Shown when people are added and in the app.')],
      [noConsent.length === 0, noConsent.length ? TN('{n} person without recorded consent', '{n} people without recorded consent', noConsent.length) : T('Everyone has recorded consent'), T('Record consent from their profile (People).')],
      [kidsNoMed.length === 0, kidsNoMed.length ? TN('{n} child with medical notes but no guardian consent', '{n} children with medical notes but no guardian consent', kidsNoMed.length) : T('Children’s medical notes have guardian consent'), T('Ask a parent or guardian.')],
      [overdue.length === 0, overdue.length ? TN('{n} request overdue', '{n} requests overdue', overdue.length) : T('No overdue requests'), T('Respond within {n} days ({law}).', { n: L.days, law: L.short })]
    ].filter(Boolean);
  }

  function renderOverview() {
    var st = S.settings(), io = st.informationOfficer || {};
    return head() + tabs('') + '<div class="grid2"><section class="panel"><h2>' + T('Checklist') + '</h2><div class="list">' + checks().map(function (c) {
      return '<div class="item"><span style="width:28px;height:28px;border-radius:50%;display:grid;place-items:center;background:' + (c[0] ? 'var(--ok-soft);color:var(--ok)' : 'var(--warn-soft);color:var(--warn)') + '">' + (c[0] ? H.icon(H.ICON.check, 16) : '<b aria-hidden="true">!</b>') + '<span class="sr">' + T(c[0] ? 'Done' : 'To do') + '</span></span><span class="grow"><b>' + esc(c[1]) + '</b>' + (c[0] ? '' : '<small>' + esc(c[2]) + '</small>') + '</span></div>';
    }).join('') + '</div></section>' +
      '<section class="panel"><h2>' + esc(law().officer) + '</h2><dl class="kv"><dt>' + T('Name') + '</dt><dd>' + esc(io.name) + '</dd><dt>' + T('Email') + '</dt><dd>' + esc(io.email) + '</dd><dt>' + T('Phone') + '</dt><dd>' + esc(io.phone) + '</dd><dt>' + T('Deputy') + '</dt><dd>' + esc(io.deputy || '—') + '</dd>' + (law().register ? '<dt>' + T('Registered') + '</dt><dd>' + (io.registered ? '<span class="tag ok">' + T('Yes') + '</span>' : '<span class="tag warn">' + T('Not yet') + '</span>') + '</dd>' : '') + '<dt>' + T('Regulator') + '</dt><dd>' + esc(law().regulator) + '</dd></dl>' +
      '<div class="btns" style="margin-top:12px"><button class="btn soft small" data-act="privacy:io">' + T('Edit') + '</button></div></section>' +
      '<section class="panel"><h2>' + T('Privacy notice') + '</h2><p class="hint" style="margin-top:0">' + T('Plain words: what the church collects, why, how long, and how to ask for it to be corrected or deleted.') + '</p><label class="field"><span class="sr">' + T('Privacy notice') + '</span><textarea id="pv-notice" rows="7">' + esc(st.privacyNotice) + '</textarea></label><button class="btn small" data-autosave data-act="privacy:notice">' + T('Save notice') + '</button></section>' +
      '<section class="panel"><h2>' + T('How long we keep information') + '</h2><label class="field">' + T('Review people who have left or been inactive after') + '<select id="pv-ret">' + [12, 24, 36, 60].map(function (m) { return '<option value="' + m + '"' + (st.retentionMonths === m ? ' selected' : '') + '>' + T('{n} months', { n: m }) + '</option>'; }).join('') + '</select></label><button class="btn small" data-autosave data-act="privacy:ret">' + T('Save') + '</button><p class="hint">' + T('Staff leave records are kept as employment records.') + '</p><div class="btns"><a class="btn soft" href="#/privacy/retention">' + T('Retention') + '</a></div></section></div>';
  }

  /** Only an Administrator deletes someone's information (the owner, 24 Dec 2026): the database lets nobody else do all of it. A Pastor with
   *  the Privacy tick reads who does; "View as" shows what the other role sees. While the request is open it can be run again: it finishes what stopped half-way. */
  function eraseBtn(p) { return '<button class="btn small" data-act="privacy:erase" data-id="' + p.id + '">' + (p.category === 'Deleted' ? T('Run the deletion again') : T('Delete their information')) + '</button>'; }
  function adminDeletes() { return T('Only an Administrator can delete their information: ask one to do it here.'); }

  /** Asked in the app (Me → My information, js/my-privacy.js) and not logged yet. */
  function askedInApp() { return MyPrivacy.all().filter(function (c) { return c.status === 'waiting'; }); }
  function askedBlock() {
    var list = askedInApp(); if (!list.length) return '';
    return '<section class="block" id="pv-asked"><h2>' + T('Asked in the app') + '</h2><p class="muted">' + T('They asked for their information to be deleted. Nothing has been deleted. Log the request, then speak to them.') + '</p><div class="list">' + list.map(function (c) {
      var p = S.get('people', c.personId), due = MyPrivacy.dueOf(c);
      return '<div class="item" style="align-items:flex-start;flex-wrap:wrap;gap:8px"><span class="grow" style="min-width:220px"><b>' + esc(H.name(p)) + '</b><small>' + esc(T('Asked on {date}', { date: H.fmt(MyPrivacy.dayOf(c), true) })) + ' · ' + esc(T('respond by {date}', { date: H.fmt(due, true) })) + '</small>' +
        (c.note ? '<small style="white-space:pre-wrap;overflow-wrap:anywhere">' + esc(c.note) + '</small>' : '') + '</span>' + (due < H.today() ? '<span class="tag bad">' + T('Overdue') + '</span>' : '') +
        '<button class="btn small" data-act="privacy:logasked" data-id="' + esc(c.id) + '">' + T('Log this request') + '</button></div>';
    }).join('') + '</div></section>';
  }
  /** A logged request that was asked in the app and has been withdrawn there since. `asked` is when they asked, so that asking again is a new
   *  request. Only said by someone who can read those requests, and never once the deletion has run (it takes the request with it). */
  function withdrawn(d, p) {
    if (!d.asked || d.status === 'Done' || !p || p.category === 'Deleted' || S.preview() || !H.can('people.changes')) return false;
    return !MyPrivacy.all().some(function (c) { return c.personId === d.personId && c.createdAt === d.asked; });
  }

  function renderRequests() {
    var list = S.list('dsr').slice().sort(function (a, b) { return a.received < b.received ? 1 : -1; });
    return head() + tabs('requests') + '<div class="row" style="margin-bottom:12px"><p class="muted grow" style="margin:0">' + T('When someone asks to see, correct or delete their information, or objects to how it’s used.') + '</p><button class="btn main" data-act="privacy:newreq">' + H.icon(H.ICON.plus, 18) + T('Log a request') + '</button></div>' + askedBlock() +
      (list.length ? '<div class="list">' + list.map(function (d) {
        var p = S.get('people', d.personId), late = d.status !== 'Done' && d.due < H.today(), back = withdrawn(d, p);
        return '<div class="item" style="align-items:flex-start;flex-wrap:wrap;gap:8px"><span class="grow" style="min-width:220px"><b>' + esc(H.name(p) || T('Deleted person')) + ' · ' + esc(T(d.kind)) + '</b><small>' + esc(T('Received {date}', { date: H.fmt(d.received, true) })) + ' · ' + esc(T('respond by {date}', { date: H.fmt(d.due, true) })) + (d.notes ? ' · ' + esc(d.notes) : '') + '</small></span>' +
          '<span class="tag ' + (d.status === 'Done' ? 'ok' : late ? 'bad' : 'warn') + '">' + T(d.status === 'Done' ? 'Done' : late ? 'Overdue' : 'Open') + '</span>' +
          (d.status !== 'Done' ? '<span class="btns">' + (p && /^Access/.test(d.kind) ? '<button class="btn small" data-act="privacy:export" data-id="' + p.id + '">' + H.icon(H.ICON.download, 16) + T('Export their data') + '</button>' : '') +
            (p && !back && S.isAdmin() && /^Deletion/.test(d.kind) ? eraseBtn(p) : '') +
            '<button class="btn small ok" data-act="privacy:done" data-id="' + d.id + '">' + T('Mark done') + '</button></span>' : '') + (back ? '<p class="small pv-back" style="flex-basis:100%;margin:0;color:var(--warn)">' + T('They have withdrawn this request in the app, so don’t delete anything. Mark it as done.') + '</p>' : p && d.status !== 'Done' && /^Deletion/.test(d.kind) ? S.isAdmin() ? thinkFirst(p) : p.category === 'Deleted' ? '' : '<p class="small muted pv-who" style="flex-basis:100%;margin:0">' + esc(adminDeletes()) + '</p>' : '') + '</div>';
      }).join('') + '</div>' : '<p class="empty">' + T('No requests logged.') + '</p>');
  }

  function renderRetention() {
    var months = S.settings().retentionMonths || 24, cutoff = addDays(H.today(), -Math.round(months * 30.4));
    var left = S.find('people', function (p) { return p.active === false && p.firstName !== 'Deleted' && !p.binnedAt; });
    var stale = S.find('people', function (p) { return p.active !== false && (p.updatedAt || p.createdAt || '9') < cutoff && !S.find('assignments', function (a) { return a.personId === p.id; }).length; });
    var row = function (p, why) { return '<div class="item" style="flex-wrap:wrap">' + H.avatar(p, 32) + '<span class="grow">' + '<a class="name-chip" href="#/people/p/' + esc(p.id) + '">' + esc(H.name(p)) + '</a>' + '<small>' + esc(why) + '</small></span>' + (S.isAdmin() ? eraseBtn(p) + thinkFirst(p) : '') + '</div>'; };
    // Opened from its card on Overview (and from To do): not a tab, so it has a way back
    return '<a class="crumb pv-crumb" href="#/privacy">' + H.icon(H.ICON.back, 16) + T('Privacy') + '</a><div class="page-head"><div><h1>' + T('Retention') + '</h1></div></div>' +
      '<p class="muted">' + T('{law} says information should not be kept longer than needed. Review these people: delete their information, or keep them if they’re still connected.', { law: esc(law().short) }) + '</p>' +
      '<p class="hint" id="pv-messages">' + T('Messages are deleted two years after they were sent, except a welcome to a department.') + '</p>' +
      (S.isAdmin() ? '' : '<p class="note pv-who">' + esc(adminDeletes()) + '</p>') +
      unfinishedBlock() +
      // No empty sections: with nobody in either list, one line says so
      (left.length ? '<section class="block"><h2>' + T('People who have left or died') + '</h2><div class="list">' + left.slice().sort(H.byName).map(function (p) { return row(p, p.deceasedAt ? T('Died {date}', { date: H.fmt(p.deceasedAt, true) }) : T('Marked as left {date}', { date: p.archivedAt ? H.fmt(p.archivedAt, true) : '' }).trim()); }).join('') + '</div></section>' : '') +
      (stale.length ? '<section class="block"><h2>' + T('No activity for {n} months', { n: months }) + '</h2><div class="list">' + stale.slice().sort(H.byName).map(function (p) { return row(p, T('Last updated {date}', { date: (p.updatedAt || '').slice(0, 10) })); }).join('') + '</div></section>' : '') +
      (left.length || stale.length ? '' : '<p class="empty">' + T('No one has been marked as left.') + ' ' + T('No one is overdue for review.') + '</p>');
  }

  /** Deletions that are not finished (erasure on the record, see erase): for Administrators, from the lists the phone holds. Not one that is running now. */
  function unfinished() { return !S.isAdmin() ? [] : S.find('people', function (p) { return p.category === 'Deleted' && !!p.erasure && !running[p.id]; }); }
  /** … and the way back once their window is closed. */
  function unfinishedBlock() {
    var list = unfinished();
    return !list.length ? '' : '<section class="block" id="pv-unfinished"><h2>' + T('Deletions that are not finished') + '</h2><p class="muted">' + T('Something may still name them: a part that stopped, notices or events that somebody else must delete first, or leave that still has to go to Elvanto. Run the deletion again: the window then says what is left.') + '</p><div class="list">' +
      list.map(function (p) { return '<div class="item" style="flex-wrap:wrap"><span class="grow"><b>' + esc(T('Deleted person')) + '</b><small>' + esc(H.fmt(p.deletedAt, true)) + '</small></span>' + eraseBtn(p) + '</div>'; }).join('') + '</div></section>';
  }

  function renderBreaches() {
    var list = S.list('breaches');
    return head() + tabs('breaches') + '<div class="row" style="margin-bottom:12px"><p class="muted grow" style="margin:0">' + T('If personal information is lost, stolen or seen by someone who shouldn’t (e.g. a lost phone, a wrong email), record it here.') + ' ' + esc(law().breach) + '</p><button class="btn main" data-act="privacy:newbreach">' + H.icon(H.ICON.plus, 18) + T('Record an incident') + '</button></div>' +
      (list.length ? '<div class="list">' + list.map(function (b) { return '<div class="item"><span class="grow"><b>' + esc(H.fmt(b.date, true) + ' · ' + b.what) + '</b><small>' + esc(T('People affected: {n}', { n: b.affected || '?' }) + ' · ' + T('Regulator told: {when}', { when: b.regulator || T('not yet') }) + ' · ' + T('People told: {when}', { when: b.told || T('not yet') })) + '</small></span></div>'; }).join('') + '</div>' : '<p class="empty">' + T('No incidents recorded.') + '</p>');
  }

  /* The audit log is fetched only when this page opens, a page at a time (Store.auditLoad; it used to be 1,000 records on every
   * sign-in). The demo has every entry: shown AUDIT_STEP at a time. Loading state and styling: Sonnet (docs/architecture/handover/reads-quota-sonnet.md). */
  /** A stored time ('yyyy-mm-dd HH:MM', UTC) on the clock of whoever is reading, as Version history shows it. */
  function localWhen(at) {
    var d = new Date(String(at).replace(' ', 'T') + ':00Z'); if (isNaN(d)) return String(at);
    var two = function (n) { return (n < 10 ? '0' : '') + n; };
    return H.fmt(d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()), true) + ' · ' + two(d.getHours()) + ':' + two(d.getMinutes());
  }
  var AUDIT_STEP = 150, auditShown = AUDIT_STEP, auditAsked = false, onAudit = false;
  function renderAudit(fresh) {
    var live = S.isLive(), loading = live && !S.auditLoaded();
    // Each time the page is opened: the newest entries (what is already shown stays while they come)
    if (live && (loading || fresh) && !auditAsked) { auditAsked = true; S.auditLoad(false).then(function () { auditAsked = false; if (/^#\/privacy\/audit/.test(location.hash)) H.render(); }, function () { auditAsked = false; }); }
    var all = S.list('audit'), list = live ? all : all.slice(0, auditShown), more = live ? S.auditMore() : all.length > auditShown;
    return head() + tabs('audit') + '<p class="muted">' + T('Who did what, and when – including every view of pastoral and children’s medical notes.') + '</p>' +
      (loading ? '<div class="quiet-load" role="status" data-audit-loading><svg class="busy-cross" viewBox="0 0 48 48" aria-hidden="true"><rect x="22.6" y="3" width="2.8" height="42" rx="1.4"/><rect x="11" y="15.6" width="26" height="2.8" rx="1.4"/></svg><p>' + T('Getting the audit log…') + '</p><p class="muted small">' + T('This only takes a moment.') + '</p></div>' :
      '<div class="panel table-wrap"><table class="simple"><thead><tr><th>' + T('When') + '</th><th>' + T('Who') + '</th><th>' + T('What') + '</th></tr></thead><tbody>' + list.map(function (a) { return '<tr><td class="small">' + esc(localWhen(a.at)) + '</td><td>' + esc(a.who) + '</td><td>' + esc(a.action) + '</td></tr>'; }).join('') + '</tbody></table></div>' +
      '<p class="muted small" data-audit-count style="margin-top:10px">' + esc(TN('Showing {n} entry', 'Showing {n} entries', list.length)) + '</p>' +
      (more ? '<div class="btns" style="margin-top:12px"><button class="btn" data-act="privacy:auditmore">' + T('Load more') + '</button></div>' : ''));
  }

  /** Delete someone's personal information, keeping only anonymous numbers (e.g. how many served). What goes and what stays, list by list:
   *  docs/POPIA.md "A request to be deleted: what goes and what stays"; tests/app/privacy.js puts a person in every list and checks it.
   *  Everything People → Bin does to the lists is done here too, so the Bin can call this alone. */
  // For People → Bin. how: { goes – they never served or took leave, so in the end the record itself goes too; quiet – the Bin emptying itself }
  window.PrivacyErase = function (p, how) { return erase(p, false, Object.assign({ bin: true }, how)); };
  /** After a deletion from the Bin by hand: the window, only when something is left. */
  window.PrivacyLeft = function (p, done) { tellLeft(p, done, false); };
  window.PrivacyManyMessages = function (p) { return manyMessages(p); };
  /** For an Administrator, when Pastoral care is on: what a deletion leaves alone. Said every time, whether or not the person was on the care list, so that its absence tells nothing (js/visits.js). */
  window.PrivacyCareNote = function () { return H.can('privacy.manage') && ((S.settings() || {}).modules || {}).visits === true ? ' ' + T('Anything a pastor has kept for safeguarding in Pastoral care stays until a pastor releases it.') : ''; };
  var NOBODY = 'Deleted person';   // the name on a record that stays: as their own record says it (firstName, lastName)
  function copy(x) { return JSON.parse(JSON.stringify(x)); }
  function has(list, id) { return (list || []).indexOf(id) >= 0; }
  function drop(list, id) { return (list || []).filter(function (x) { return x !== id; }); }
  /** A group they are in or lead (Care Group, Midweek Group, leadership, message or church group): the group as it is without them, or null when they aren't in it. */
  function groupWithout(g, id) {
    var named = function (k) { return (g[k] || []).some(function (x) { return x.personId === id; }); }, past = named('past'), certs = named('certs');
    if (!has(g.memberIds, id) && !has(g.leaderIds, id) && !past && !certs) return null;
    g = copy(g);
    ['memberIds', 'leaderIds'].forEach(function (k) { if (g[k]) g[k] = drop(g[k], id); });
    ['names', 'roles', 'seats'].forEach(function (k) { if (g[k]) delete g[k][id]; });
    if (past) g.past = g.past.filter(function (x) { return x.personId !== id; });   // "served before" on a leadership group
    if (certs) { g.certs = g.certs.filter(function (x) { return x.personId !== id; }); if (!g.certs.length) delete g.certs; }   // the Council's list of certificates still to give
    return g;
  }
  function leaveGroups(id) {
    // Their card in the group goes first. By its id, not looked up: an Administrator's phone holds the cards of a group only once it is opened
    ['careGroups', 'lifeGroups'].forEach(function (c) { S.find(c, function (g) { return has(g.memberIds, id) || has(g.leaderIds, id); }).forEach(function (g) { S.careUnshare(g.id, id); }); });
    ['careGroups', 'lifeGroups', 'leaderBodies', 'msgGroups'].concat(S.isAdmin() ? ['customGroups'] : []).forEach(function (c) {   // church groups: only an Administrator may change one
      S.list(c).slice().forEach(function (g) { g = groupWithout(g, id); if (g) S.put(c, g); });
    });
  }
  /** On the list of people who could take someone else's place that a turn told before 29 Dec 2026 still carries (cover, with their names): out of it.
   *  The turn as it is without them. The lists of later turns are records of their own (S.standInsWithout). */
  function coverWithout(a, id) {
    var i = (a.cover || []).indexOf(id); if (i < 0) return a;
    a = copy(a); a.cover.splice(i, 1); if (a.coverNames) a.coverNames.splice(i, 1);
    return a;
  }
  /** Rosters: places from today on go; past ones stay, on their nameless record. Their name goes wherever a roster record keeps a copy of it. */
  function leaveRosters(id) {
    if (!S.rosterOffice()) return;
    var today = H.today(), dayOf = function (sid) { return (S.get('services', sid) || {}).date || ''; };
    S.find('assignments', function (a) { return a.personId === id && dayOf(a.serviceId) >= today; }).forEach(function (a) { S.remove('assignments', a.id); });
    S.find('assignments', function (a) { return has(a.cover, id); }).forEach(function (a) { S.put('assignments', coverWithout(a, id)); });
    // "I've practised it" on a reader's place, which ends in a piece of their record number (js/order.js tickEnd): off past places, and off one someone else took over
    var end = ' ~' + String(id).slice(-6);
    S.find('assignments', function (a) { return typeof a.practised === 'string' && (a.personId === id || a.practised.slice(-end.length) === end); }).forEach(function (a) { a = copy(a); delete a.practised; S.put('assignments', a); });
    S.find('serveSwaps', function (x) { return has(x.chain, id) || has(x.nos, id) || has(x.before, id) || has((x.turn || {}).cover, id); }).forEach(function (x) {   // other people's asks (their own are gone by now)
      x = copy(x); var at = (x.chain || []).indexOf(id); if (x.names && at >= 0) x.names.splice(at, 1);   // names: theirs, in chain's order
      ['chain', 'asked', 'nos', 'before'].forEach(function (k) { if (x[k]) x[k] = drop(x[k], id); });
      if (x.turn) x.turn = coverWithout(x.turn, id);
      S.put('serveSwaps', x);
    });
    // A coming service's plan (js/order.js: who = a person's id) names nobody for what they were to lead; its planners choose again
    S.find('services', function (v) { return v.date >= today && (v.order || []).some(function (x) { return x.who === id; }); }).forEach(function (v) {
      v = copy(v); v.order.forEach(function (x) { if (x.who === id) delete x.who; }); S.put('services', v);
    });
    // Who serves with whom, kept with each service for the people serving there
    S.find('crews', function (c) { return has(c.people, id); }).forEach(function (c) {
      var coming = dayOf(c.id) >= today; c = copy(c);
      if (coming) { c.people = drop(c.people, id); c.list = (c.list || []).filter(function (x) { return x.id !== id; }); }
      else (c.list || []).forEach(function (x) { if (x.id === id) x.n = NOBODY; });
      S.put('crews', c);
    });
  }
  /** Events: off the lists of what is still to come (someone else on the same sign-up stays on it); on a past one, and on events they
   *  put up, the name goes. False when some of it needs an event organiser (settings.organisers). */
  function leaveEvents(id) {
    var ups = S.find('eventSignups', function (s) { return s.by === id || has(s.people, id); }), mine = S.find('events', function (e) { return e.byId === id && e.byName !== NOBODY; });
    if (!ups.length && !mine.length) return true;
    if (!H.can('events.organise')) return false;
    var today = H.today();
    ups.forEach(function (s) {
      var coming = ((S.get('events', s.eventId) || {}).date || '') >= today, names = (s.names || []).slice(), people = [], kept = [];
      s.people.forEach(function (x, i) {
        if (x === id && coming) return;
        people.push(x); kept.push(x === id ? NOBODY : names[i] || '');
      });
      if (!people.length) return S.remove('eventSignups', s.id);
      s = Object.assign(copy(s), { people: people, names: kept }); if (s.by === id) s.email = '';
      S.put('eventSignups', s);
    });
    mine.forEach(function (e) { S.put('events', Object.assign(copy(e), { byName: NOBODY })); });
    return true;
  }
  /** Their own notices and listings, with the photos. False when some of it needs a keeper (settings.keepers). */
  function leaveBoards(id) {
    var ok = true;
    ['board', 'market'].forEach(function (part) {
      S.find(part, function (x) { return x.personId === id; }).forEach(function (x) {
        if (!H.can(part + '.keep')) { ok = false; return; }
        if (part === 'market') S.setListingPhotos(x.id, []);
        S.remove(part, x.id);
      });
    });
    return ok;
  }
  /** Records that stay, without the name (and the number). Library loans: */
  function namelessLoans(id) {
    if (H.can('*') || has((S.settings() || {}).librarianIds, (H.user() || {}).id)) S.find('loans', function (l) { return l.personId === id; }).forEach(function (l) { S.put('loans', Object.assign(copy(l), { name: NOBODY, mobile: '' })); });
  }
  /** … the links a Midweek Group's leader posted. False when their name has to stay on one. */
  function namelessLinks(id) {
    var ok = true;
    S.find('studies', function (x) { return x.fromId === id || has(x.to, id); }).forEach(function (x) {
      var members = (S.get('lifeGroups', x.groupId) || {}).memberIds || [], to = drop(x.to, id);
      // someone else on it has left the group since: the database takes no change to it. It is deleted a year after its date
      if (!to.every(function (m) { return has(members, m); })) { if (x.fromId === id && x.fromName !== NOBODY) ok = false; return; }
      x = Object.assign(copy(x), { to: to }); if (x.fromId === id) x.fromName = NOBODY;
      S.put('studies', x);
    });
    return ok;
  }
  /** … and what was sent to Elvanto about past leave. False while the robot still has to find them in Elvanto by name. */
  function namelessLeave(id) {
    var ok = true;
    if (H.can('import.manage')) S.find('elvantoSync', function (x) { return x.personId === id && x.name !== NOBODY; }).forEach(function (x) {
      if (x.status === 'Done') S.put('elvantoSync', Object.assign(copy(x), { name: NOBODY })); else ok = false;
    });
    return ok;
  }
  /** Their household, when nobody else is or was in it: it carries their surname. Returns the ones that couldn't be deleted: they stay on
   *  the person's record, so that running the deletion again finds them (and never touches a household that wasn't theirs). gone: gets the ones deleted. */
  function leaveHomes(p, gone) {
    return [p.familyId].concat(p.householdIds || []).filter(function (f, i, all) { return f && all.indexOf(f) === i && S.get('families', f); }).filter(function (f) {
      if (S.find('people', function (x) { return x.id !== p.id && (x.familyId === f || has(x.householdIds, f)); }).length) return false;
      try { S.remove('families', f); gone.push(f); return false; } catch (e) { console.error('deletion', e); return true; }
    });
  }
  /** "Must not collect" on someone else's child that names them: it stays, with the name and nothing else of theirs, not even their record
   *  number (the owner, 24 Dec 2026: it protects the child; Children's ministry removes it). Returns how many. */
  function keepCollect(p) {
    if (p.category === 'Deleted') return 0;   // run again: the name was written the first time
    return S.find('noCollect', function (x) { return x.personId === p.id && x.childId !== p.id; }).map(function (x) { S.put('noCollect', Object.assign(copy(x), { personId: '', name: H.name(p) })); }).length;
  }
  /** What still holds them although the deletion took it out: the database refused it. Names of parts of the app, for byHand. */
  function stillIn(id, done) {
    var by = function (k) { return function (x) { return x[k] === id; }; }, any = function (lists, test) { return lists.some(function (c) { return S.find(c, test).length > 0; }); };
    var out = [], today = H.today(), rec = S.get('people', id);
    if ((rec && rec.category !== 'Deleted') || any(['consents', 'skills', 'blockouts', 'serveOffers', 'detailChanges', 'partnerApps'], by('personId')) || any(['guardians'], function (l) { return l.childId === id || l.adultId === id; })) out.push('People');
    if (S.find('assignments', function (a) { return has(a.cover, id) || (a.personId === id && ((S.get('services', a.serviceId) || {}).date || '') >= today); }).length) out.push('Rosters');
    if (any(['careGroups', 'lifeGroups', 'leaderBodies', 'msgGroups', 'customGroups'], function (g) { return !!groupWithout(g, id); })) out.push('Groups');
    if (S.find('loans', function (l) { return l.personId === id && l.name !== NOBODY; }).length) out.push('Library');
    if (done.events !== false && S.find('events', function (e) { return e.byId === id && e.byName !== NOBODY; }).length) out.push('Events');
    if (done.board !== false && any(['board', 'market'], by('personId'))) out.push('Community board');
    return out;
  }
  /** Changes made by the deletion can't be taken back with Undo (its list holds the records as they were), and its bar goes. */
  function noUndo() {
    if (typeof History === 'undefined') return;
    var hide = function () { if (!History.undoPeek() && window.HistoryUI) HistoryUI.undo(); };   // nothing to undo: only hides the bar
    History.undoClear(); hide(); setTimeout(hide, 2500);   // the bar of an edit comes up 2.5 seconds after it
  }
  // forget: the person asked for their information to be deleted (this page's own button) – their library reviews go too. From the
  // Bin (someone who served or took leave) they stay, without the name. Says what is left:
  // { board, events } – false where someone else must; { studies, elvanto } – false where the name stays for now; left – the parts of the
  // app where something stopped it; collect – how many "must not collect" instructions stay. Null when nothing can be saved now.
  // later – a promise of the parts that the database refused or that stopped, once it has answered (messages, earlier versions).
  // ended – a promise of what else turned out to be left once the database has answered everything (done.left has it then too).
  // Safe to run again: everything is found by the person's id.
  // how: see PrivacyErase. Until everything is done their record says so: erasure = { again: something stopped, or the app was closed too early;
  // others: only waits for a keeper, an organiser or Elvanto; bin: started from the Bin; goes: the record goes too, at the very end – the rules
  // for messages ask it; tries: how often the Bin has run it again by itself }. Retention lists those (To do says so), and the Bin tries its own
  // again at the next sign-in, 5 times at most (js/people/bin.js).
  var running = {};
  function erase(p, forget, how) {
    if (!S.isAdmin() && !S.preview()) return null;   // whatever road led here: only an Administrator deletes for good
    how = Object.assign({}, how, p.category === 'Deleted' ? p.erasure : null); if (how.bin) forget = false;
    if (S.preview() || S.offline() || S.quotaView()) { S.put('people', p); return null; }   // nothing is saved now, and the Store says why. Asked here once: not every part below asks by itself
    var name = H.name(p), again = p.category === 'Deleted', done = { left: [] }, homes = [], gone = [], waits = [];
    p = copy(p);   // as it was: S.purge and S.put change the record itself
    done.how = { bin: how.bin ? true : undefined, goes: how.goes ? true : undefined, tries: (how.tries || 0) + (how.byItself ? 1 : 0) || undefined };
    done.collect = keepCollect(p);   // first, and not in a part: should it stop, nothing is deleted yet and the name is not lost
    /** One part of the deletion: should it stop half-way, the others still run, and the window names it. */
    var part = function (title, fn) { try { fn(); } catch (e) { console.error('deletion', e); if (!has(done.left, title)) done.left.push(title); } };
    /** A part that asks the database first: what stops it is known a moment later (done.later). */
    var wait = function (title, promise) { waits.push(promise.then(function () { return ''; }, function (e) { console.warn('deletion', title, e && (e.code || e.message)); return title; })); };
    // No version of a group, event, household… is kept of what the deletion does to it, and the earlier ones with their name go (js/store.js)
    wait('Version history', S.versionsWithout(p.id, function () { eraseParts(p, forget, { name: name, again: again, quiet: !!how.quiet, done: done, part: part, wait: wait, homes: homes, gone: gone }); return gone; }));
    done.later = Promise.all(waits).then(function (l) { return l.filter(Boolean); });
    running[p.id] = (running[p.id] || 0) + 1;
    done.ended = ended(p.id, done).catch(function (e) { console.error('deletion', e); return []; }).then(function (more) {
      if (!--running[p.id]) delete running[p.id];
      if (/^#\/privacy\/retention/.test(location.hash)) H.render();
      return more;
    });
    noUndo();
    return done;
  }
  /** Once the database has answered: what it refused is added to done.left, and their record says what is still to do, or nothing more, or goes. */
  function ended(id, done) {
    var pause = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
    // whenSaved also answers when its time is up: only an answer before that counts
    var saved = function () { return Promise.race([S.whenSaved(20000).then(function () { return !S.offline(); }), pause(15000).then(function () { return false; })]); };
    // A page just opened may still show its own older copy of these lists, with the person in it: judged once the database has answered them. No answer
    // in a minute, or the connection went: by what the page holds – but then the record itself doesn't go (leave or a roster may have arrived): next time
    var lists = ['people', 'details', 'consents', 'assignments', 'families', 'careGroups', 'leaveRequests', 'leaveAdjustments'], certain = false;
    return saved().then(function () { return S.whenSure(lists); }).then(function (yes) { certain = yes; return pause(S.isLive() ? 300 : 0); }).then(function () { return done.later; }).then(function (later) {
      if (done.how.goes && !S.get('people', id)) { done.left = []; return []; }   // another Administrator's app has finished it meanwhile
      var more = (S.isLive() ? stillIn(id, done) : []).concat(later).filter(function (x, i, all) { return !has(done.left, x) && all.indexOf(x) === i; });
      done.left = done.left.concat(more);
      if (done.left.length) return more;   // their record says: again
      return saved().then(function (sure) {
        var rec = S.get('people', id), others = ['board', 'events', 'elvanto'].some(function (k) { return done[k] === false; });
        if (!sure || !rec || rec.category !== 'Deleted' || !S.isAdmin() || S.offline() || S.quotaView() || (done.how.goes && !certain)) return more;
        // In versionsWithout, so that no earlier version is kept of this either. PeopleParts.hasHistory: a roster or leave may have arrived since
        return S.versionsWithout(id, function () {
          if (done.how.goes && !others && !PeopleParts.hasHistory(rec)) return S.remove('people', id);
          rec = copy(rec); if (others) rec.erasure = Object.assign({ others: true }, done.how); else delete rec.erasure;
          S.put('people', rec);
        }).then(function () { return more; }, function (e) { console.warn('deletion', e && (e.code || e.message)); return more; });
      });
    });
  }
  /** erase's parts, in their order. */
  function eraseParts(p, forget, x) {
    var name = x.name, again = x.again, done = x.done, part = x.part, homes = x.homes;
    part('People', function () {
      S.find('guardians', function (l) { return l.childId === p.id || l.adultId === p.id; }).forEach(function (l) { S.remove('guardians', l.id); });
      S.find('noCollect', function (x) { return x.childId === p.id; }).forEach(function (x) { S.remove('noCollect', x.id); });
      S.find('consents', function (c) { return c.personId === p.id; }).forEach(function (c) { S.remove('consents', c.id); });
      S.find('notes', function (n) { return n.personId === p.id; }).forEach(function (n) { S.remove('notes', n.id); });
      S.dropTeamLeader(p.id);   // serving teams they led, and the reasons they gave for turns they couldn't make
      S.find('declineNotes', function (n) { return n.fromId === p.id; }).forEach(function (n) { S.remove('declineNotes', n.id); });
      S.find('skills', function (k) { return k.personId === p.id; }).forEach(function (k) { S.remove('skills', k.id); });
      S.find('blockouts', function (b) { return b.personId === p.id; }).forEach(function (b) { S.remove('blockouts', b.id); });
      S.find('serveOffers', function (o) { return o.personId === p.id; }).forEach(function (o) { S.remove('serveOffers', o.id); });
      // Taking someone's place and "Are you away?": the asks they made or were sent, and their answers (0.108.0)
      S.find('serveSwaps', function (x) { return x.fromId === p.id || x.toId === p.id || (x.toIds || []).indexOf(p.id) >= 0; }).forEach(function (x) { S.remove('serveSwaps', x.id); });
      S.find('awayAsks', function (q) { return q.fromId === p.id || ['people', 'free', 'away'].some(function (k) { return (q[k] || []).indexOf(p.id) >= 0; }); }).forEach(function (q) {
        q = copy(q); ['people', 'free', 'away'].forEach(function (k) { q[k] = drop(q[k], p.id); }); if (q.fromId === p.id) q.fromName = ''; S.put('awayAsks', q);   // no name: "the church office" asks
      });
      S.find('remindPrefs', function (r) { return r.id === p.id; }).forEach(function (r) { S.remove('remindPrefs', r.id); });   // how they wanted roster reminders (the robot's copy goes in Store.purge)
      S.find('detailChanges', function (c) { return c.personId === p.id; }).forEach(function (c) { S.remove('detailChanges', c.id); });   // changes they asked for
      S.find('dsr', function (d) { return d.personId === p.id && d.asked && d.notes; }).forEach(function (d) { S.put('dsr', Object.assign(copy(d), { notes: '' })); });   // the request stays (the date, the kind, done), without what they wrote on Me
      S.find('wordIdeas', function (w) { return w.personId === p.id; }).forEach(function (w) { S.remove('wordIdeas', w.id); });   // translation suggestions
      S.find('partnerApps', function (a) { return a.personId === p.id; }).forEach(function (a) { S.remove('partnerApps', a.id); });   // partnership applications
      S.groupsWithout(p.id).then(noUndo);   // serving groups, and teams
    });
    part('Households', function () { homes = leaveHomes(p, x.gone); if (homes.length) done.left.push('Households'); });   // before their record is saved without its household
    part('People', function () {
      S.put('people', { id: p.id, firstName: 'Deleted', lastName: 'person', active: false, appRole: 'member', familyRole: p.familyRole, category: 'Deleted', deletedAt: p.deletedAt || H.today(), householdIds: homes.length ? homes : undefined, erasure: Object.assign({ again: true }, done.how), staff: p.staff ? { category: p.staff.category, start: p.staff.start } : undefined },
        x.quiet || done.how.goes ? '' : again ? 'Ran the deletion of a deleted person’s information again' : 'Deleted the personal information of ' + name + ' (kept anonymous serving and leave statistics)');
      // Medical and pastoral notes, even though Administrators can't read them, and their earlier versions. After their record is saved: saving
      // it keeps a version too, with everything they had in it, and that one must go with the others.
      S.purge(p.id);
      // A husband's or wife's directory entry and contacts carry their name as text: at once, not when that person's record is next saved. No reads;
      // it writes only entries that differ (one or two documents)
      S.resyncDirectory();
      // Looked at once more when everything has reached the database: a version saved at the last moment goes too (one read; only an Administrator may delete versions)
      if (S.isLive() && S.isAdmin()) S.whenSaved(15000).then(function () { return S.versions('people', p.id); }).then(function (l) { if (l.length) S.purge(p.id); }).catch(function (e) { console.warn('history', e && (e.code || e.message)); });
      if (forget) S.reviewsForget(p.id); else S.reviewsUnname(p.id);   // after their record is saved: the rules wait for it
    });
    // Then wherever else they are or their name is kept – last, so that nothing in someone else's record can hold up what is above
    part('Rosters', function () { x.wait('Rosters', S.standInsWithout(p.id)); leaveRosters(p.id); });   // the lists of who could step in are asked of the database first
    part('Service plan', function () {   // the key they sing in, on the songs (js/songs.js). It is asked of the database first, so what stops it is said a moment later
      x.wait('Service plan', S.songKeysWithout(p.id));
    });
    part('Groups', function () { leaveGroups(p.id); });
    part('Events', function () { done.events = leaveEvents(p.id); });
    part('Community board', function () { done.board = leaveBoards(p.id); });
    part('Library', function () { namelessLoans(p.id); });
    part('Midweek Groups', function () { done.studies = namelessLinks(p.id); });
    part('Leave', function () { done.elvanto = namelessLeave(p.id); });
    part('Messages', function () { x.wait('Messages', S.messagesUnname(p.id)); });   // the name off those they sent
  }
  /** Every message they sent is read once more by every phone it went to, and the free allowance is 50,000 a day: said above MANY. An
   *  Administrator's phone holds every message, so nothing is asked of the database. Counted once for a whole page. */
  var MANY = 10000, sentTo = null;
  function manyMessages(p) {
    if (!S.isAdmin() || p.category === 'Deleted') return '';
    if (!sentTo) {
      sentTo = {}; setTimeout(function () { sentTo = null; }, 0);
      S.list('messages').forEach(function (m) { if (!m.local && m.fromId) sentTo[m.fromId] = (sentTo[m.fromId] || 0) + (m.to || []).length; });
    }
    return (sentTo[p.id] || 0) > MANY ? '<p class="small pv-first pv-many" style="flex-basis:100%;margin:0;color:var(--warn)">' + esc(T('They sent many messages. Many phones will download these messages again. Best done in the evening.')) + '</p>' : '';
  }
  /** Under their name, before anything is deleted: what to think of first. A warning, never a block. */
  function thinkFirst(p) {
    if (p.category === 'Deleted') return '';
    var out = [], n = S.find('loans', function (l) { return l.personId === p.id && Library.isOut(l) && !Library.isPending(l); }).length;
    if (p.staff) out.push(T('They are or were on the staff. Employment records must be kept for some years after someone leaves: check with whoever does the church’s books before you delete.'));
    if (n) out.push(TN('{n} library item is still out in their name. Ask for it back first: deleting takes their name and number off the loan.', '{n} library items are still out in their name. Ask for them back first: deleting takes their name and number off the loans.', n));
    return manyMessages(p) + out.map(function (t) { return '<p class="small pv-first" style="flex-basis:100%;margin:0;color:var(--warn)">' + esc(t) + '</p>'; }).join('');
  }
  /** The jobs in Settings they still hold, as recorded there (an id in a list): someone new must be chosen. */
  function jobsOf(id) {
    var st = S.settings() || {}, out = [];
    Object.keys(Access.JOBS).forEach(function (k) {
      var j = Access.JOBS[k];
      j.parts.forEach(function (x) { if (has((st[j.key] || {})[x], id)) out.push(T(j.one) + (j.parts.length > 1 ? ' (' + T(Access.part(x).name) + ')' : '')); });
    });
    Object.keys(Access.POSITIONS).forEach(function (k) { if (has(st[Access.POSITIONS[k].key], id)) out.push(T(Access.POSITIONS[k].one)); });
    if (has(st.librarianIds, id)) out.push(T('Librarian'));
    if (st.seniorPastorId === id) out.push(T('Senior Pastor'));
    if (has(st.rosterExtra, id)) out.push(T('Also told when someone can’t serve'));
    return out;
  }
  /** Parts that are switched off and whose records the deletion would change: a phone doesn't hold them then (plan() in js/store.js). */
  function notLooked() {
    var on = (S.settings() || {}).modules || {};
    return [['board', 'Community board'], ['market', 'Marketplace'], ['events', 'Events'], ['life', 'Midweek Groups']].filter(function (x) { return on[x[0]] !== true; }).map(function (x) { return T(x[1]); });
  }
  /** After the deletion: what is left, and what Church & Trellis can't do itself. p: the person as they were (only to name the sign-in account, on this screen). */
  function byHand(p, done) {
    var mail = String(p.email || '').trim().toLowerCase(), el = (S.settings() || {}).elvanto || {}, jobs = jobsOf(p.id), off = notLooked();
    var shared = !!mail && S.find('people', function (x) { return x.id !== p.id && x.active !== false && String(x.email || '').trim().toLowerCase() === mail; }).length > 0;
    var left = [   // of what a deletion takes out: what it could not
      done.left.length ? T('Something stopped before it was finished, so they may still be named in: {list}. Run the deletion again.', { list: done.left.map(function (x) { return T(x); }).join(', ') }) : '',
      done.board === false ? T('Ask a keeper to delete their notices and listings (Community board, Marketplace).') : '',
      done.events === false ? T('Ask an event organiser to take them off the lists of events.') : '',
      done.studies === false ? T('A link they posted for a Midweek Group keeps their name until a year after its date.') : '',
      done.elvanto === false ? T('Leave that still has to go to Elvanto keeps their name until it has been sent and the deletion is run again.') : ''
    ].filter(Boolean);
    var list = left.concat([
      shared ? '' : mail ? T('Remove their sign-in account: in the Firebase console, open Authentication → Users, find {email} and delete the account.', { email: p.email })
        : T('Remove their sign-in account, if they had one: in the Firebase console, open Authentication → Users and delete the account.'),
      T('Destroy paper copies and downloads that name them: printed lists and rosters, spreadsheets, exported files.'),
      jobs.length ? T('Choose someone else under Settings for the job they had: {list}.', { list: jobs.join(', ') }) : '',
      has(done.left, 'Messages') ? '' : T('Messages they sent stay, as from “Deleted person”. What a message says stays too, also where it names them: an Administrator or Pastor can delete one under Messages.'),
      off.length ? T('These parts of the app are switched off, so they were not looked at: {list}. If the church used one, switch it on under Settings → Apps and look there too.', { list: off.join(', ') }) : '',
      done.collect ? T('The instruction that they must not collect a child stays, with their name, to protect the child. Children’s ministry removes it when it is no longer needed.') : '',
      p.elvantoId || el.on || el.read ? T('Delete them in Elvanto too, or an import may bring them back.') : ''
    ].filter(Boolean)), care = window.PrivacyCareNote().trim();
    H.modal(H.dialogHead(T('Still to do by hand'), left.length ? T('Not everything could be deleted. What is left comes first:') : T('Their information has been deleted from Church & Trellis. These it can’t do for you:')) + '<div class="dlg-body"><ul id="pv-hand" data-id="' + esc(p.id) + '">' +
      list.map(function (t) { return '<li style="margin:0 0 10px;overflow-wrap:anywhere">' + esc(t) + '</li>'; }).join('') + '</ul>' + (care ? '<p class="hint">' + esc(care) + '</p>' : '') + '</div>' +
      '<div class="dlg-foot">' + (done.left.length ? '<button class="btn" data-act="privacy:erase" data-id="' + esc(p.id) + '">' + T('Run the deletion again') + '</button>' : '') + '<button class="btn main" data-act="hub:close">' + T('Close') + '</button></div>', T('Still to do by hand'));
  }

  /** After a deletion: the window, now and again when the database has answered. always: also when nothing is left (Privacy, where someone asked). */
  function tellLeft(p, done, always) {
    var all = function () { return !done.left.length && ['board', 'events', 'studies', 'elvanto'].every(function (k) { return done[k] !== false; }); }, care = window.PrivacyCareNote();
    H.toast((!all() ? T('Not everything could be deleted') : always ? T('Their personal information has been deleted') : T('Deleted forever')) + (care ? '.' + care : ''));
    if (always || !all()) byHand(p, done);
    // The database answers later: what it refused is named too, while the window is still open
    done.ended.then(function (more) {
      var open = document.getElementById('pv-hand'), free = !document.getElementById('modal').firstChild;
      if (!more.length) return;
      if ((open && open.dataset.id === p.id) || (!always && free)) byHand(p, done);
      else H.toast(T('Something stopped before it was finished, so they may still be named in: {list}. Run the deletion again.', { list: more.map(function (x) { return T(x); }).join(', ') }), true);   // the window was closed meanwhile
    });
  }

  H.register({
    id: 'privacy', name: 'Privacy', desc: 'Consent, requests and safeguards', icon: H.ICON.privacy, tint: '#0F766E', roles: ['admin'], perm: 'privacy.manage',
    stat: function () { var c = checks().filter(function (x) { return !x[0]; }).length; return c ? TN('{n} thing to sort out', '{n} things to sort out', c) : T('All in order'); },
    todos: function () {
      var o = openRequests(); if (!H.can('privacy.manage')) return [];
      var out = [], asked = askedInApp();
      if (asked.length) out.push({ text: TN('{n} person asked for their information to be deleted', '{n} people asked for their information to be deleted', asked.length), href: '#/privacy/requests', tag: law().short, priority: true });   // the law sets a date, and Home shows only the first 8
      var half = unfinished().length;
      if (half) out.push({ text: TN('{n} deletion is not finished', '{n} deletions are not finished', half), href: '#/privacy/retention', tag: law().short, priority: true });   // Home shows only the first 8
      if (o.length) out.push({ text: TN('{n} privacy request to answer', '{n} privacy requests to answer', o.length), href: '#/privacy/requests', tag: law().short });
      return out;
    },
    render: function (p) {
      if (!H.can('privacy.manage')) return '<p class="empty">' + T('Only Administrators can open Privacy.') + '</p>';
      var opened = p[0] === 'audit' && !onAudit; onAudit = p[0] === 'audit';
      return p[0] === 'requests' ? renderRequests() : p[0] === 'retention' ? renderRetention() : p[0] === 'breaches' ? renderBreaches() : p[0] === 'audit' ? renderAudit(opened) : renderOverview();
    },
    actions: {
      auditmore: function (el) {
        if (!S.isLive()) { auditShown += AUDIT_STEP; H.render(); return; }
        el.disabled = true; el.classList.add('is-busy'); el.textContent = T('Loading more…'); S.auditLoad(true).then(function () { H.render(); }, function () { el.disabled = false; el.classList.remove('is-busy'); el.textContent = T('Load more'); H.toast(T('That didn’t work. Check your internet connection and try again.'), true); });
      },
      io: function () {
        var io = S.settings().informationOfficer;
        H.modal(H.dialogHead(law().officer, T('The person responsible for {law} at the church.', { law: law().short })) + '<div class="dlg-body"><label class="field req">' + T('Name') + '<input id="io-n" value="' + esc(io.name) + '"></label><div class="two"><label class="field req">' + T('Email') + '<input id="io-e" type="email" value="' + esc(io.email) + '"></label><label class="field">' + T('Phone') + '<input id="io-p" value="' + esc(io.phone) + '"></label></div>' +
          '<label class="field">' + T('Deputy') + '<input id="io-d" value="' + esc(io.deputy || '') + '"></label><label class="check"><input type="checkbox" id="io-r"' + (io.registered ? ' checked' : '') + '>' + esc(T('Registered with the {regulator}', { regulator: law().regulator })) + '</label></div>' +
          '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn main" data-act="privacy:saveio">' + T('Save') + '</button></div>', law().officer);
      },
      saveio: function () {
        var v = function (id) { return document.getElementById(id).value.trim(); };
        S.setSettings({ informationOfficer: { name: v('io-n'), email: v('io-e'), phone: v('io-p'), deputy: v('io-d'), registered: document.getElementById('io-r').checked } }, 'Updated ' + law().officer + ' details');
        H.closeModal(); H.render(); H.toast(T('Saved'));
      },
      notice: function () { S.setSettings({ privacyNotice: document.getElementById('pv-notice').value.trim() }, 'Updated the privacy notice'); H.toast(T('Privacy notice saved')); H.render(); },
      ret: function () { S.setSettings({ retentionMonths: +document.getElementById('pv-ret').value }, 'Changed the retention period'); H.toast(T('Saved')); H.render(); },
      newreq: function () {
        var people = S.find('people', function (p) { return p.firstName !== 'Deleted'; }).sort(function (a, b) { return H.name(a).localeCompare(H.name(b)); });
        H.modal(H.dialogHead(T('Log a request')) + '<div class="dlg-body"><label class="field req">' + T('From') + '<select class="findable" id="rq-p">' + people.map(function (p) { return '<option value="' + p.id + '">' + esc(H.name(p)) + '</option>'; }).join('') + '</select></label>' +
          '<label class="field req">' + T('They asked for') + '<select id="rq-k">' + KINDS.map(function (k) { return '<option value="' + esc(k) + '">' + esc(T(k)) + '</option>'; }).join('') + '</select></label><label class="field req">' + T('Received') + '<input type="date" id="rq-d" value="' + H.today() + '"></label><label class="field">' + T('Notes') + '<input id="rq-n"></label></div>' +
          '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn main" data-act="privacy:savereq">' + T('Save') + '</button></div>', T('Log a request'));
      },
      savereq: function () {
        var d = document.getElementById('rq-d').value || H.today();
        S.put('dsr', { personId: document.getElementById('rq-p').value, kind: document.getElementById('rq-k').value.split(' (')[0], received: d, due: addDays(d, law().days), status: 'Open', notes: document.getElementById('rq-n').value.trim() }, 'Logged a privacy request');
        H.closeModal(); H.render(); H.toast(T('Logged – respond by {date}', { date: H.fmt(addDays(d, law().days), true) }));
      },
      /** "Asked in the app" → the usual record, received on the day they asked. Its id comes from the request, so that two taps make one. */
      logasked: function (el) {
        var c = askedInApp().filter(function (x) { return x.id === el.dataset.id; })[0]; if (!c || !H.can('privacy.manage')) return;
        if (S.preview() || S.offline() || S.quotaView()) { S.put('detailChanges', c); return; }   // nothing is saved now, and the Store says why
        var id = c.id + '_' + String(c.createdAt || '').replace(/\D/g, ''), due = MyPrivacy.dueOf(c);
        if (!S.get('dsr', id)) S.put('dsr', { id: id, personId: c.personId, kind: 'Deletion', received: MyPrivacy.dayOf(c), due: due, status: 'Open', notes: String(c.note || '').slice(0, 500), asked: c.createdAt || '' }, 'Logged a privacy request');
        S.put('detailChanges', Object.assign(copy(c), { status: 'checked' }));   // the person reads "Received"
        H.render(); H.toast(T('Logged – respond by {date}', { date: H.fmt(due, true) }));
      },
      done: function (el) {
        var d = S.get('dsr', el.dataset.id); d.status = 'Done'; d.doneAt = H.today(); S.put('dsr', d, 'Completed a privacy request');
        // Answered without a deletion: what they asked on Me is dealt with too, so that they can ask again
        if (d.asked) MyPrivacy.all().forEach(function (c) { if (c.personId === d.personId && c.createdAt === d.asked) S.remove('detailChanges', c.id); });
        H.render();
      },
      export: function (el) { PeopleHelpers.exportPerson(S.get('people', el.dataset.id)); },
      erase: function (el) {
        if (!S.isAdmin()) { H.toast(adminDeletes(), true); return; }   // whatever brought them here
        if (!H.confirmBtn(el, T('Click again: delete permanently'))) return;
        var p = S.get('people', el.dataset.id); if (!p) return;
        p = copy(p); var done = erase(p, true); if (!done) return;
        H.render(); tellLeft(p, done, true);
      },
      newbreach: function () {
        H.modal(H.dialogHead(T('Record an incident'), T('What happened to whose information.')) + '<div class="dlg-body"><label class="field req">' + T('Date') + '<input type="date" id="br-d" value="' + H.today() + '"></label><label class="field req">' + T('What happened') + '<textarea id="br-w" rows="3" placeholder="' + esc(T('e.g. A printed roster with phone numbers was left at the coffee shop')) + '"></textarea></label>' +
          '<div class="two"><label class="field">' + T('People affected') + '<input id="br-a" placeholder="' + esc(T('e.g. 14 volunteers')) + '"></label><label class="field">' + T('Regulator told on') + '<input type="date" id="br-r"></label></div><label class="field">' + T('People affected told on') + '<input type="date" id="br-t"></label></div>' +
          '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn main" data-act="privacy:savebreach">' + T('Save') + '</button></div>', T('Record an incident'));
      },
      savebreach: function () {
        var v = function (id) { return document.getElementById(id).value.trim(); };
        if (!v('br-w')) return;
        S.put('breaches', { date: v('br-d'), what: v('br-w'), affected: v('br-a'), regulator: v('br-r'), told: v('br-t') }, 'Recorded a security incident');
        H.closeModal(); H.render();
      }
    }
  });
})();
