/* Church & Trellis – Privacy (the church's country's law: POPIA, GDPR, … – js/privacy-law.js): Information Officer, checklist, data-subject requests, retention, breaches, audit log. */
(function () {
  'use strict';
  var H = Hub, esc = H.esc, S = Store, T = I18n.t, TN = I18n.tn;
  var TX = function (s) { return s; };   // a text kept in a list, translated where it is shown (the language test checks it)
  var KINDS = [TX('Access (copy of their information)'), TX('Correction'), TX('Deletion'), TX('Objection to processing')];

  function tabs(a) {
    return '<nav class="seg" aria-label="' + esc(T('Privacy')) + '" style="margin-bottom:18px">' + [['', T('Overview')], ['requests', T('Requests')], ['retention', T('Retention')], ['breaches', T('Breaches')], ['audit', T('Audit log')]].map(function (x) {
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
      '<div class="btns" style="margin-top:12px"><button class="btn small" data-act="privacy:io">' + T('Edit') + '</button></div></section>' +
      '<section class="panel"><h2>' + T('Privacy notice') + '</h2><p class="hint" style="margin-top:0">' + T('Plain words: what the church collects, why, how long, and how to ask for it to be corrected or deleted.') + '</p><label class="field"><span class="sr">' + T('Privacy notice') + '</span><textarea id="pv-notice" rows="7">' + esc(st.privacyNotice) + '</textarea></label><button class="btn small" data-autosave data-act="privacy:notice">' + T('Save notice') + '</button></section>' +
      '<section class="panel"><h2>' + T('How long we keep information') + '</h2><label class="field">' + T('Review people who have left or been inactive after') + '<select id="pv-ret">' + [12, 24, 36, 60].map(function (m) { return '<option value="' + m + '"' + (st.retentionMonths === m ? ' selected' : '') + '>' + T('{n} months', { n: m }) + '</option>'; }).join('') + '</select></label><button class="btn small" data-autosave data-act="privacy:ret">' + T('Save') + '</button><p class="hint">' + T('Staff leave records are kept as employment records.') + '</p></section></div>';
  }

  function renderRequests() {
    var list = S.list('dsr').slice().sort(function (a, b) { return a.received < b.received ? 1 : -1; });
    return head() + tabs('requests') + '<div class="row" style="margin-bottom:12px"><p class="muted grow" style="margin:0">' + T('When someone asks to see, correct or delete their information, or objects to how it’s used.') + '</p><button class="btn primary" data-act="privacy:newreq">' + H.icon(H.ICON.plus, 18) + T('Log a request') + '</button></div>' +
      (list.length ? '<div class="list">' + list.map(function (d) {
        var p = S.get('people', d.personId), late = d.status !== 'Done' && d.due < H.today();
        return '<div class="item" style="align-items:flex-start"><span class="grow"><b>' + esc(H.name(p) || T('Deleted person')) + ' · ' + esc(T(d.kind)) + '</b><small>' + esc(T('Received {date}', { date: H.fmt(d.received, true) })) + ' · ' + esc(T('respond by {date}', { date: H.fmt(d.due, true) })) + (d.notes ? ' · ' + esc(d.notes) : '') + '</small></span>' +
          '<span class="tag ' + (d.status === 'Done' ? 'ok' : late ? 'bad' : 'warn') + '">' + T(d.status === 'Done' ? 'Done' : late ? 'Overdue' : 'Open') + '</span>' +
          (d.status !== 'Done' ? '<span class="btns">' + (p && /^Access/.test(d.kind) ? '<button class="btn small" data-act="privacy:export" data-id="' + p.id + '">' + H.icon(H.ICON.download, 16) + T('Export their data') + '</button>' : '') +
            (p && /^Deletion/.test(d.kind) ? '<button class="btn small" data-act="privacy:erase" data-id="' + p.id + '">' + T('Delete their information') + '</button>' : '') +
            '<button class="btn small ok" data-act="privacy:done" data-id="' + d.id + '">' + T('Mark done') + '</button></span>' : '') + '</div>';
      }).join('') + '</div>' : '<p class="empty">' + T('No requests logged.') + '</p>');
  }

  function renderRetention() {
    var months = S.settings().retentionMonths || 24, cutoff = addDays(H.today(), -Math.round(months * 30.4));
    var left = S.find('people', function (p) { return p.active === false && p.firstName !== 'Deleted' && !p.binnedAt; });
    var stale = S.find('people', function (p) { return p.active !== false && (p.updatedAt || p.createdAt || '9') < cutoff && !S.find('assignments', function (a) { return a.personId === p.id; }).length; });
    var row = function (p, why) { return '<div class="item">' + H.avatar(p, 32) + '<span class="grow">' + '<a class="name-chip" href="#/people/p/' + esc(p.id) + '">' + esc(H.name(p)) + '</a>' + '<small>' + esc(why) + '</small></span><button class="btn small" data-act="privacy:erase" data-id="' + p.id + '">' + T('Delete their information') + '</button></div>'; };
    return head() + tabs('retention') + '<p class="muted">' + T('{law} says information should not be kept longer than needed. Review these people: delete their information, or keep them if they’re still connected.', { law: esc(law().short) }) + '</p>' +
      '<section class="block"><h2>' + T('People who have left or died') + '</h2>' + (left.length ? '<div class="list">' + left.slice().sort(H.byName).map(function (p) { return row(p, p.deceasedAt ? T('Died {date}', { date: H.fmt(p.deceasedAt, true) }) : T('Marked as left {date}', { date: p.archivedAt ? H.fmt(p.archivedAt, true) : '' }).trim()); }).join('') + '</div>' : '<p class="empty">' + T('No one has been marked as left.') + '</p>') + '</section>' +
      '<section class="block"><h2>' + T('No activity for {n} months', { n: months }) + '</h2>' + (stale.length ? '<div class="list">' + stale.slice().sort(H.byName).map(function (p) { return row(p, T('Last updated {date}', { date: (p.updatedAt || '').slice(0, 10) })); }).join('') + '</div>' : '<p class="empty">' + T('No one is overdue for review.') + '</p>') + '</section>';
  }

  function renderBreaches() {
    var list = S.list('breaches');
    return head() + tabs('breaches') + '<div class="row" style="margin-bottom:12px"><p class="muted grow" style="margin:0">' + T('If personal information is lost, stolen or seen by someone who shouldn’t (e.g. a lost phone, a wrong email), record it here.') + ' ' + esc(law().breach) + '</p><button class="btn primary" data-act="privacy:newbreach">' + H.icon(H.ICON.plus, 18) + T('Record an incident') + '</button></div>' +
      (list.length ? '<div class="list">' + list.map(function (b) { return '<div class="item"><span class="grow"><b>' + esc(H.fmt(b.date, true) + ' · ' + b.what) + '</b><small>' + esc(T('People affected: {n}', { n: b.affected || '?' }) + ' · ' + T('Regulator told: {when}', { when: b.regulator || T('not yet') }) + ' · ' + T('People told: {when}', { when: b.told || T('not yet') })) + '</small></span></div>'; }).join('') + '</div>' : '<p class="empty">' + T('No incidents recorded.') + '</p>');
  }

  /* The audit log is fetched only when this page opens, a page at a time (Store.auditLoad; it used to be 1,000 records on every
   * sign-in). The demo has every entry: shown AUDIT_STEP at a time. Loading state and styling: Sonnet (docs/architecture/handover/reads-quota-sonnet.md). */
  var AUDIT_STEP = 150, auditShown = AUDIT_STEP, auditAsked = false, onAudit = false;
  function renderAudit(fresh) {
    var live = S.isLive(), loading = live && !S.auditLoaded();
    // Each time the page is opened: the newest entries (what is already shown stays while they come)
    if (live && (loading || fresh) && !auditAsked) { auditAsked = true; S.auditLoad(false).then(function () { auditAsked = false; if (/^#\/privacy\/audit/.test(location.hash)) H.render(); }, function () { auditAsked = false; }); }
    var all = S.list('audit'), list = live ? all : all.slice(0, auditShown), more = live ? S.auditMore() : all.length > auditShown;
    return head() + tabs('audit') + '<p class="muted">' + T('Who did what, and when – including every view of pastoral and children’s medical notes.') + '</p>' +
      (loading ? '<div class="quiet-load" role="status" data-audit-loading><svg class="busy-cross" viewBox="0 0 48 48" aria-hidden="true"><rect x="22.6" y="3" width="2.8" height="42" rx="1.4"/><rect x="11" y="15.6" width="26" height="2.8" rx="1.4"/></svg><p>' + T('Getting the audit log…') + '</p><p class="muted small">' + T('This only takes a moment.') + '</p></div>' :
      '<div class="panel table-wrap"><table class="simple"><thead><tr><th>' + T('When') + '</th><th>' + T('Who') + '</th><th>' + T('What') + '</th></tr></thead><tbody>' + list.map(function (a) { return '<tr><td class="small">' + esc(a.at) + '</td><td>' + esc(a.who) + '</td><td>' + esc(a.action) + '</td></tr>'; }).join('') + '</tbody></table></div>' +
      '<p class="muted small" data-audit-count style="margin-top:10px">' + esc(TN('Showing {n} entry', 'Showing {n} entries', list.length)) + '</p>' +
      (more ? '<div class="btns" style="margin-top:12px"><button class="btn" data-act="privacy:auditmore">' + T('Load more') + '</button></div>' : ''));
  }

  /** Delete someone's personal information, keeping only anonymous numbers (e.g. how many served). */
  window.PrivacyErase = function (p) { erase(p); };   // also used by People → Bin
  /** For an Administrator, when Pastoral care is on: what a deletion leaves alone. Said every time, whether or not the person was on the care list, so that its absence tells nothing (js/visits.js). */
  window.PrivacyCareNote = function () { return H.can('privacy.manage') && ((S.settings() || {}).modules || {}).visits === true ? ' ' + T('Anything a pastor has kept for safeguarding in Pastoral care stays until a pastor releases it.') : ''; };
  // forget: the person asked for their information to be deleted (this page's own button) – their library reviews go too. From the
  // Bin (someone who served or took leave) they stay, without the name.
  function erase(p, forget) {
    var name = H.name(p);
    S.purge(p.id);                                   // medical and pastoral notes, even though Administrators can't read them
    S.find('guardians', function (l) { return l.childId === p.id || l.adultId === p.id; }).forEach(function (l) { S.remove('guardians', l.id); });
    S.find('noCollect', function (x) { return x.childId === p.id || x.personId === p.id; }).forEach(function (x) { S.remove('noCollect', x.id); });
    S.find('consents', function (c) { return c.personId === p.id; }).forEach(function (c) { S.remove('consents', c.id); });
    S.find('notes', function (n) { return n.personId === p.id; }).forEach(function (n) { S.remove('notes', n.id); });
    S.dropTeamLeader(p.id);   // serving teams they led, and the reasons they gave for turns they couldn't make
    S.find('declineNotes', function (n) { return n.fromId === p.id; }).forEach(function (n) { S.remove('declineNotes', n.id); });
    S.find('skills', function (k) { return k.personId === p.id; }).forEach(function (k) { S.remove('skills', k.id); });
    S.find('blockouts', function (b) { return b.personId === p.id; }).forEach(function (b) { S.remove('blockouts', b.id); });
    S.find('serveOffers', function (o) { return o.personId === p.id; }).forEach(function (o) { S.remove('serveOffers', o.id); });
    // Taking someone's place and "Are you away?": the asks they made or were sent, and their answers (0.108.0)
    S.find('serveSwaps', function (x) { return x.fromId === p.id || x.toId === p.id || (x.toIds || []).indexOf(p.id) >= 0; }).forEach(function (x) { S.remove('serveSwaps', x.id); });
    S.find('awayAsks', function (q) { return ['people', 'free', 'away'].some(function (k) { return (q[k] || []).indexOf(p.id) >= 0; }); }).forEach(function (q) {
      q = JSON.parse(JSON.stringify(q)); ['people', 'free', 'away'].forEach(function (k) { q[k] = (q[k] || []).filter(function (m) { return m !== p.id; }); }); S.put('awayAsks', q);
    });
    S.find('remindPrefs', function (r) { return r.id === p.id; }).forEach(function (r) { S.remove('remindPrefs', r.id); });   // how they wanted roster reminders (the robot's copy goes in Store.purge)
    S.find('detailChanges', function (c) { return c.personId === p.id; }).forEach(function (c) { S.remove('detailChanges', c.id); });   // changes they asked for
    S.find('wordIdeas', function (w) { return w.personId === p.id; }).forEach(function (w) { S.remove('wordIdeas', w.id); });   // translation suggestions
    S.find('partnerApps', function (a) { return a.personId === p.id; }).forEach(function (a) { S.remove('partnerApps', a.id); });   // partnership applications
    S.list('groups').forEach(function (g) { if (g.memberIds.indexOf(p.id) >= 0) { g.memberIds = g.memberIds.filter(function (m) { return m !== p.id; }); if (g.memberIds.length < 2) S.remove('groups', g.id); else S.put('groups', g); } });
    S.put('people', { id: p.id, firstName: 'Deleted', lastName: 'person', active: false, appRole: 'member', familyRole: p.familyRole, category: 'Deleted', deletedAt: H.today(), staff: p.staff ? { category: p.staff.category, start: p.staff.start } : undefined },
      'Deleted the personal information of ' + name + ' (kept anonymous serving and leave statistics)');
    if (forget) S.reviewsForget(p.id); else S.reviewsUnname(p.id);   // after their record is saved: the rules wait for it
  }

  H.register({
    id: 'privacy', name: 'Privacy', desc: 'Consent, requests and safeguards', icon: H.ICON.privacy, tint: '#0F766E', roles: ['admin'], perm: 'privacy.manage',
    stat: function () { var c = checks().filter(function (x) { return !x[0]; }).length; return c ? TN('{n} thing to sort out', '{n} things to sort out', c) : T('All in order'); },
    todos: function () {
      var o = openRequests(); if (!H.can('privacy.manage')) return [];
      return o.length ? [{ text: TN('{n} privacy request to answer', '{n} privacy requests to answer', o.length), href: '#/privacy/requests', tag: law().short }] : [];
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
          '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn save" data-act="privacy:saveio">' + T('Save') + '</button></div>', law().officer);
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
          '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn save" data-act="privacy:savereq">' + T('Save') + '</button></div>', T('Log a request'));
      },
      savereq: function () {
        var d = document.getElementById('rq-d').value || H.today();
        S.put('dsr', { personId: document.getElementById('rq-p').value, kind: document.getElementById('rq-k').value.split(' (')[0], received: d, due: addDays(d, law().days), status: 'Open', notes: document.getElementById('rq-n').value.trim() }, 'Logged a privacy request');
        H.closeModal(); H.render(); H.toast(T('Logged – respond by {date}', { date: H.fmt(addDays(d, law().days), true) }));
      },
      done: function (el) { var d = S.get('dsr', el.dataset.id); d.status = 'Done'; d.doneAt = H.today(); S.put('dsr', d, 'Completed a privacy request'); H.render(); },
      export: function (el) { PeopleHelpers.exportPerson(S.get('people', el.dataset.id)); },
      erase: function (el) {
        if (!H.confirmBtn(el, T('Click again: delete permanently'))) return;
        var p = S.get('people', el.dataset.id); erase(p, true); H.render(); H.toast(T('Their personal information has been deleted') + window.PrivacyCareNote());
      },
      newbreach: function () {
        H.modal(H.dialogHead(T('Record an incident'), T('What happened to whose information.')) + '<div class="dlg-body"><label class="field req">' + T('Date') + '<input type="date" id="br-d" value="' + H.today() + '"></label><label class="field req">' + T('What happened') + '<textarea id="br-w" rows="3" placeholder="' + esc(T('e.g. A printed roster with phone numbers was left at the coffee shop')) + '"></textarea></label>' +
          '<div class="two"><label class="field">' + T('People affected') + '<input id="br-a" placeholder="' + esc(T('e.g. 14 volunteers')) + '"></label><label class="field">' + T('Regulator told on') + '<input type="date" id="br-r"></label></div><label class="field">' + T('People affected told on') + '<input type="date" id="br-t"></label></div>' +
          '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn save" data-act="privacy:savebreach">' + T('Save') + '</button></div>', T('Record an incident'));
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
