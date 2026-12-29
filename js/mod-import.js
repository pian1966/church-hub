/* Church & Trellis – Import: people from Elvanto (People export as CSV; rules in js/elvanto-import.js) and leave from Leave Manager (js/leave-import.js). */
(function () {
  'use strict';
  var H = Hub, esc = H.esc, S = Store, T = I18n.t, TN = I18n.tn;
  var E = ElvantoImport;
  var st = { rows: null, head: null, map: {}, fileName: '', done: null, cats: {} };
  /* ---------- photos from Elvanto: downloaded one at a time after the import, for people who have none yet ---------- */
  var pics = null;   // { todo, done, failed, running }
  function photoNote() {
    if (!pics || !pics.todo) return '';
    return '<div class="note ' + (pics.running ? 'info' : 'ok') + '" id="im-pics" role="status">' + (pics.running
      ? '<svg class="busy-cross" viewBox="0 0 48 48" aria-hidden="true"><rect x="22.6" y="3" width="2.8" height="42" rx="1.4"/><rect x="11" y="15.6" width="26" height="2.8" rx="1.4"/></svg>' + T('Bringing in photos from Elvanto: {n} of {total}. Please keep this page open.', { n: pics.done + pics.failed, total: pics.todo })
      : '<b>' + T('Photos:') + '</b> ' + T('{n} brought in from Elvanto', { n: pics.done }) + (pics.failed ? ', ' + T('{n} couldn’t be downloaded (they can be added by hand on each person’s page)', { n: pics.failed }) : '') + '.') + '</div>';
  }
  function fetchPhotos(queue) {
    pics = { todo: queue.length, done: 0, failed: 0, running: true };
    var show = function () { var el = document.getElementById('im-pics'); if (el) el.outerHTML = photoNote(); };
    var next = function (i) {
      if (i >= queue.length) {
        pics.running = false; show();
        S.audit('Imported ' + pics.done + ' photos from Elvanto' + (pics.failed ? ' (' + pics.failed + ' could not be downloaded)' : ''), 'people');
        return;
      }
      var q = queue[i];
      fetch(q.url).then(function (r) { if (!r.ok) throw new Error(r.status); return r.blob(); })
        .catch(function () { if (q.url.indexOf('_thumb') >= 0 || !q.thumb) throw new Error('no picture'); return fetch(q.thumb).then(function (r) { if (!r.ok) throw new Error(r.status); return r.blob(); }); })
        .then(H.shrinkPhoto)
        .then(function (data) { var p = S.get('people', q.pid); if (p && !p.photo) return S.setPhoto(q.pid, data); })
        .then(function () { pics.done++; }, function () { pics.failed++; })
        .then(function () { show(); next(i + 1); });
    };
    next(0);
  }
  /** Elvanto's department positions ("10:00 Reading") → this person's serving, with the services they serve at.
   *  Adds to what they already have; never takes anything away. */
  function servingFrom(pid, list, out) {
    var want = {}, sl = Serving.slots(S.settings()), nSlots = sl.length;
    var slotFor = function (time) { var x = sl.filter(function (y) { return y.time === time && !y.venue; })[0] || sl.filter(function (y) { return y.time === time; })[0]; return x ? x.id : time; };
    list.forEach(function (x) {
      var pos = Serving.findPosition(x.name, S.list('positions'));
      if (!pos) { out.unknown[x.name] = 1; return; }
      var w = want[pos.id] = want[pos.id] || {};
      if (/^\d\d:\d\d$/.test(x.time)) w[slotFor(x.time)] = 1;
    });
    Object.keys(want).forEach(function (posId) {
      var times = Object.keys(want[posId]).sort(), k = S.find('skills', function (s) { return s.personId === pid && s.positionId === posId; })[0];
      if (k) {
        if (!k.times || !k.times.length) return;   // already serves at any service
        var u = k.times.concat(times).filter(function (t, i, a) { return a.indexOf(t) === i; }).sort();
        if (u.length === k.times.length) return;
        k = JSON.parse(JSON.stringify(k)); k.times = u.length >= nSlots ? [] : u;
      } else k = { personId: pid, positionId: posId, frequency: 'fortnightly', times: times.length >= nSlots ? [] : times };
      S.put('skills', k); out.serving++;
    });
  }
  /* ---------- unavailable dates the robot read in Elvanto (Leave → Elvanto: "Read Elvanto's unavailable dates") ---------- */
  var un = { pick: {}, skip: {} };   // choices for names that need one; entries left out
  function unKey(x, i) { return i + '|' + x.from; }
  function renderUnavailable() {
    var h = '<div class="page-head"><div><h1>' + T('Unavailable dates from Elvanto') + '</h1><p class="lead">' + T('Who is unavailable in Elvanto, read by the robot every day. Check them and add them to Church & Trellis as away dates, so rosters here know too. Nothing is changed in Elvanto.') + '</p></div></div>' + tabs('unavailable');
    var f = S.get('elvantoFound', 'unavailable'), el = (S.settings() || {}).elvanto || {};
    if (!f) return h + '<p class="empty">' + (el.read ? T('The robot hasn’t read Elvanto yet – it does so every day at about 10:37.') : T('Switch this on under {link} (“Read Elvanto’s unavailable dates every day”). The robot needs to be set up first – see the guide in docs/ELVANTO-ROBOT.md.', { link: '<a href="#/leave/elvanto">' + T('Leave → Elvanto') + '</a>' })) + '</p>';
    var rows = E.matchFound(f.entries || [], S.list('people'), S.list('blockouts'));
    var name = function (id) { var p = S.get('people', id); return p ? H.name(p) : ''; };
    var when = function (x) { return H.fmt(x.from, true) + (x.to && x.to !== x.from ? ' – ' + H.fmt(x.to, true) : ''); };
    var groups = { new: [], pick: [], have: [], leave: [] };
    rows.forEach(function (x, i) { x.key = unKey(x, i); if (x.status === 'new') groups.new.push(x); else if (x.status === 'several' || x.status === 'nomatch') groups.pick.push(x); else groups[x.status].push(x); });
    var ready = groups.new.filter(function (x) { return !un.skip[x.key]; }).length + groups.pick.filter(function (x) { return un.pick[x.key] && !un.skip[x.key]; }).length;
    h += '<p class="muted small">' + esc(T('Read {when}', { when: f.readAt ? new Date(f.readAt).toLocaleString('en-ZA', { dateStyle: 'medium', timeStyle: 'short' }) : '' })) + ' · ' + T('{n} entries from today on', { n: (f.entries || []).length }) + (f.unread ? ' · ' + T('{n} row(s) the robot couldn’t read – check those in Elvanto', { n: f.unread }) : '') + '</p>';
    if (groups.new.length || groups.pick.length) h += '<div class="btns" style="margin:0 0 14px"><button class="btn primary" data-act="import:unapply"' + (ready ? '' : ' disabled') + '>' + TN('Add {n} away date', 'Add {n} away dates', ready) + '</button></div>';
    var tick = function (x) { return '<input type="checkbox" class="un-on" data-k="' + esc(x.key) + '"' + (un.skip[x.key] ? '' : ' checked') + ' aria-label="' + esc(T('Add this')) + '">'; };
    if (groups.new.length) h += '<section class="panel"><h2>' + T('Ready to add ({n})', { n: groups.new.length }) + '</h2><div class="list">' + groups.new.map(function (x) {
      return '<label class="item">' + tick(x) + '<span class="grow"><b>' + esc(name(x.personId)) + '</b><small>' + esc(when(x)) + (x.name.toLowerCase() !== name(x.personId).toLowerCase() ? ' · <span style="color:var(--bad)">' + esc(T('in Elvanto: {name}', { name: x.name })) + '</span>' : '') + '</small></span></label>';
    }).join('') + '</div></section>';
    if (groups.pick.length) h += '<section class="panel"><h2>' + T('Choose who it is ({n})', { n: groups.pick.length }) + '</h2><p class="hint" style="margin-top:0">' + T('The name in Elvanto matches more than one person in Church & Trellis, or no one exactly.') + '</p><div class="list">' + groups.pick.map(function (x) {
      return '<div class="item" style="flex-wrap:wrap">' + tick(x) + '<span class="grow" style="min-width:180px"><b>' + esc(x.name) + '</b><small>' + esc(when(x)) + ' · ' + T(x.status === 'several' ? 'several people with this name' : 'no one with this exact name') + '</small></span>' +
        '<select class="un-pick" data-k="' + esc(x.key) + '" aria-label="' + esc(T('Who is {name}?', { name: x.name })) + '"><option value="">' + T('Choose…') + '</option>' + x.choices.map(function (id) { return '<option value="' + id + '"' + (un.pick[x.key] === id ? ' selected' : '') + '>' + esc(name(id)) + '</option>'; }).join('') + '</select></div>';
    }).join('') + '</div></section>';
    if (groups.have.length || groups.leave.length) {
      // one row per person, name first, their away dates as small tags beside it – A to Z, so a name is quick to find
      var who = {}, order = [];
      groups.have.concat(groups.leave).forEach(function (x) {
        var nm = (x.status === 'have' && x.personId ? name(x.personId) : x.name) || x.name, k = nm.toLowerCase();
        if (!who[k]) { who[k] = { name: nm, dates: [] }; order.push(k); }
        who[k].dates.push({ from: x.from, text: when(x) + (x.status === 'leave' ? ' (' + T('leave') + ')' : '') });
      });
      order.sort(function (a, b) { return who[a].name.localeCompare(who[b].name); });
      h += '<details class="panel"><summary><b>' + T('Already in Church & Trellis ({n})', { n: groups.have.length + groups.leave.length }) + '</b></summary><div class="list" style="margin-top:10px">' + order.map(function (k) {
        var w = who[k]; w.dates.sort(function (a, b) { return a.from < b.from ? -1 : 1; });
        return '<div class="item" style="flex-wrap:wrap;gap:6px 10px"><b class="grow" style="min-width:150px">' + esc(w.name) + '</b><span style="display:flex;flex-wrap:wrap;gap:6px">' +
          w.dates.map(function (d) { return '<span class="tag ok" style="white-space:nowrap">' + esc(d.text) + '</span>'; }).join('') + '</span></div>';
      }).join('') + '</div></details>';
    }
    if (!rows.length) h += '<p class="empty">' + T('No one is unavailable in Elvanto from today on.') + '</p>';
    return h;
  }
  function recs() { return E.records(st.rows, st.map, H.today()); }
  /** A short, stable family reference from Elvanto's family key (which may be names). */
  function famRef(key) { var h = 5381; for (var i = 0; i < key.length; i++) h = ((h * 33) ^ key.charCodeAt(i)) >>> 0; return /^[\w-]{1,40}$/.test(key) && !/\s/.test(key) ? key : 'EF-' + h.toString(36); }
  function fromElvanto() { return S.find('people', function (p) { return p.source === 'elvanto' && p.firstName !== 'Deleted'; }); }

  function tabs(active) {
    return '<nav class="seg" aria-label="' + esc(T('Import from')) + '" style="margin-bottom:18px"><a href="#/import" class="' + (active === 'elvanto' ? 'on' : '') + '">' + T('From Elvanto') + '</a><a href="#/import/leave" class="' + (active === 'leave' ? 'on' : '') + '">' + T('From Leave Manager') + '</a><a href="#/import/unavailable" class="' + (active === 'unavailable' ? 'on' : '') + '">' + T('Unavailable dates from Elvanto') + '</a></nav>';
  }

  function render() {
    var h = '<div class="page-head"><div><h1>' + T('Import from Elvanto') + '</h1><p class="lead">' + T('Bring your people and households (Elvanto’s “families”) across from Elvanto. Nothing is changed in Elvanto.') + '</p></div></div>' + tabs('elvanto');
    var already = fromElvanto().length;
    if (st.done) {
      h += photoNote() + '<div class="note ok"><b>' + T('Imported.') + '</b> ' + T('{a} added, {u} updated, {f} households created.', { a: st.done.added, u: st.done.updated, f: st.done.families }) + (st.done.serving ? ' ' + T('{n} volunteering positions.', { n: st.done.serving }) : '') + (st.done.receive ? ' ' + T('{n} “would like to receive” choices.', { n: st.done.receive }) : '') +
        (st.done.unknown && st.done.unknown.length ? ' ' + T('Positions Church & Trellis doesn’t have (left out): {list}.', { list: esc(st.done.unknown.join(', ')) }) : '') + (st.done.links ? ' ' + T('{n} children linked to their parents – please confirm them (see Home).', { n: st.done.links }) : '') + (st.done.noConsent ? ' ' + T('{n} people need consent recorded – see the to-do list on Home.', { n: st.done.noConsent }) : '') + '</div><div class="btns"><a class="btn primary" href="#/people">' + T('Open People') + '</a><button class="btn" data-act="import:again">' + T('Import another file') + '</button></div>';
      return h;
    }
    if (!st.rows) {
      return h + '<div class="grid2"><section class="panel"><h2>' + T('1. Export from Elvanto') + '</h2><ol style="margin:0;padding-left:20px;line-height:1.7"><li>' + T('In Elvanto, open {people} and clear the filters so everyone is listed.', { people: '<b>' + T('People') + '</b>' }) + '</li><li>' + T('Choose {export} → {csv}.', { export: '<b>' + T('Export') + '</b>', csv: '<b>CSV</b>' }) + '</li></ol>' +
        '<p class="hint">' + T('Church & Trellis reads only:') + ' <b>' + T('Member ID') + '</b> ' + T('(please include it – it stops people being doubled when you import again)') + ', Date Added, First Name, Last Name, Preferred Name, Middle Name, Email Address, Cellphone Number, Date of Birth, Gender, Family Relationship, Primary &amp; Spouse Full Names, Marital Status, Anniversary, People Category, Membership Date and Membership last renewed on, Archived, Deceased, <b>' + T('Photo') + '</b> ' + T('(downloaded from Elvanto and made small), ID Number (Administrators only), Notes (church office notes), Checklist of what to receive, Department Positions (volunteering) and the home address. Everything else (groups, giving, security codes…) is ignored – but it’s safer to leave those columns out of the export.') + '</p>' +
        '<p class="hint">' + T('Keep the file on the church computer and delete it once imported – it contains personal information.') + '</p></section>' +
        '<section class="panel"><h2>' + T('2. Choose the file') + '</h2><label class="field">' + T('Elvanto export (.csv)') + '<input type="file" id="im-file" accept=".csv,text/csv"></label><p class="hint">' + T('Or {link}.', { link: '<button class="link" data-act="import:sample">' + T('try it with a made-up sample file') + '</button>' }) + '</p></section></div>' +
        (already ? '<section class="panel" style="margin-top:16px"><h2>' + T('Start again') + '</h2><p style="margin-top:0">' + TN('{n} person was brought in from Elvanto.', '{n} people were brought in from Elvanto.', already) + ' ' + (S.isAdmin() ? T('If an import went wrong, remove them and import again. People who have been given app access, are staff, or are you, are kept.') + '</p>' +
          '<button class="btn" data-act="import:unimport">' + T('Remove everyone brought in from Elvanto') + '</button></section>' :
          '<span id="im-back">' + T('If an import went wrong, ask an Administrator. Only an Administrator can remove the people it brought in.') + '</span></p></section>') : '');
    }
    var r = recs(), pl = E.plan(r, S.list('people'));
    Object.keys(pl.categories).forEach(function (c) { if (!st.cats[c]) st.cats[c] = E.guessCategory(c); });
    h += '<div class="note info">' + T('File: {file} – {n} rows. Check the matching below, then import.', { file: '<b>' + esc(st.fileName) + '</b>', n: st.rows.length }) + '</div>';
    h += '<div class="grid2"><section class="panel"><h2>' + T('Match the columns') + '</h2>' + E.FIELDS.map(function (f) {
      return '<label class="field">' + esc(T(f[1])) + '<select class="im-map" data-f="' + f[0] + '"><option value="">' + T('— not in the file —') + '</option>' + st.head.map(function (c, i) { return '<option value="' + i + '"' + (st.map[f[0]] === i ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select></label>';
    }).join('') + '</section><div>' +
      '<section class="panel"><h2>' + T('What will happen') + '</h2><div class="stats"><div class="stat"><span>' + T('New people') + '</span><b>' + pl.added + '</b></div><div class="stat"><span>' + T('Already here (updated)') + '</span><b>' + pl.updated + '</b></div><div class="stat"><span>' + T('Children') + '</span><b>' + pl.children + '</b></div><div class="stat"><span>' + T('Households') + '</span><b>' + pl.families + '</b></div></div>' +
      (pl.sharedEmails ? '<p class="hint">' + TN('{n} email address is shared by more than one person (e.g. a couple). They stay separate people.', '{n} email addresses are shared by more than one person (e.g. a couple). They stay separate people.', pl.sharedEmails) + '</p>' : '') +
      '<div class="table-wrap"><table class="simple"><thead><tr><th>' + T('Name') + '</th><th>' + T('Email') + '</th><th>' + T('In Church & Trellis') + '</th></tr></thead><tbody>' + pl.items.slice(0, 8).map(function (x) {
        var o = x.rec; return '<tr><td>' + esc(o.firstName + ' ' + o.lastName) + (o.child ? ' <span class="tag" style="--c:#0E7490">' + T('Child') + '</span>' : '') + '</td><td>' + esc(o.email) + '</td><td>' + (x.personId ? esc(T('Update (matched by {how})', { how: T(x.how) })) : T('New')) + '</td></tr>';
      }).join('') + '</tbody></table></div>' + (r.length > 8 ? '<p class="hint">' + T('…and {n} more.', { n: r.length - 8 }) + '</p>' : '') + '</section>' +
      '<section class="panel"><h2>' + T('Categories') + '</h2><p class="hint" style="margin-top:0">' + T('What each Elvanto category becomes in Church & Trellis.') + '</p>' + Object.keys(pl.categories).map(function (c) {
        return '<label class="field">' + esc(c || T('(no category)')) + ' <small>(' + pl.categories[c] + ')</small><select class="im-cat" data-c="' + esc(c) + '">' + E.CATEGORIES.map(function (x) { return '<option value="' + esc(x) + '"' + (st.cats[c] === x ? ' selected' : '') + '>' + esc(T(x)) + '</option>'; }).join('') + '</select></label>';
      }).join('') + '</section>' +
      '<section class="panel"><label class="check"><input type="checkbox" id="im-consent"><span>' + T('Elvanto records show these people agreed to the church keeping their details.') + ' <span class="muted small">' + T('Only tick if that’s true – otherwise you’ll be reminded to ask them ({law}).', { law: esc(PrivacyLaw.forChurch(S.settings()).short) }) + '</span></span></label>' +
      '<div class="btns" style="margin-top:12px"><button class="btn primary" data-act="import:go"' + (st.map.firstName == null || st.map.lastName == null ? ' disabled' : '') + '>' + TN('Import {n} person', 'Import {n} people', r.length) + '</button><button class="btn" data-act="import:again">' + T('Start again') + '</button></div></section></div></div>';
    return h;
  }

  function load(name, text) {
    var rows = E.parseCSV(text);
    if (rows.length < 2) { H.toast(T('That file has no rows to import'), true); return; }
    st.head = rows[0]; st.rows = rows.slice(1); st.map = E.guess(st.head); st.fileName = name; st.done = null; st.cats = {}; H.render();
  }

  /* ================= Leave Manager (its Google Sheet, downloaded) ================= */
  var LI = LeaveImport, lst = { tables: null, files: [], choice: {}, opt: { settings: true, details: true }, done: null, busy: false };
  var KIND_NAMES = { staff: 'Staff', requests: 'Requests', adjustments: 'Adjustments', levels: 'Categories', types: 'Leave Types', terms: 'School Terms', holidays: 'Public Holidays', settings: 'Settings', rules: 'Cover Rules', history: 'History (not needed)' };

  function adults() { return S.find('people', function (p) { return p.familyRole !== 'child' && p.firstName !== 'Deleted'; }).sort(function (a, b) { return H.name(a).localeCompare(H.name(b)); }); }
  function currentPlan() {
    var pl = LI.plan(lst.tables, adults());
    pl.matches.forEach(function (m) { if (lst.choice[m.lm.id] === undefined) lst.choice[m.lm.id] = m.personId || '__new'; });
    return pl;
  }
  /** The sheet's staff as Church & Trellis staff (for previewing balances) – new people get a stand-in id. */
  function previewData(pl) {
    var lv = JSON.parse(JSON.stringify(S.leave())), map = {};
    pl.matches.forEach(function (m) { var c = lst.choice[m.lm.id]; if (c && c !== '__skip') map[m.lm.id] = c === '__new' ? 'new-' + m.lm.id : c; });
    LI.applyLeave(lv, pl, map, lst.opt.settings);
    var staff = pl.matches.filter(function (m) { return map[m.lm.id]; }).map(function (m) {
      var p = map[m.lm.id].indexOf('new-') === 0 ? null : S.get('people', map[m.lm.id]), useSheet = lst.opt.details || !p || !p.staff;
      return { id: map[m.lm.id], name: p ? H.name(p) : m.lm.name, level: useSheet ? m.lm.level : p.staff.category, workDays: useSheet ? m.lm.workDays : (p.staff.workDays || ''),
        start: useSheet ? m.lm.start : p.staff.start, active: m.lm.active, role: 'Staff' };
    });
    return { data: Object.assign(lv, { staff: staff }), map: map };
  }

  function renderLeave() {
    var h = '<div class="page-head"><div><h1>' + T('Import from Leave Manager') + '</h1><p class="lead">' + T('Bring staff leave across from the Leave Manager Google Sheet: booked and past leave, carried-over days and the leave settings. Nothing is changed in the sheet.') + '</p></div></div>' + tabs('leave');
    if (lst.done) {
      var d = lst.done;
      return h + '<div class="note ok"><b>' + T('Imported.') + '</b> ' + T('{a} leave requests added, {u} updated, {j} adjustments', { a: d.added, u: d.updated, j: d.adjustments }) + (d.newPeople ? ', ' + T('{n} new staff added to People', { n: d.newPeople }) : '') + (d.skipped ? '. ' + T('{n} requests skipped (staff not brought across).', { n: d.skipped }) : '.') + '</div>' +
        '<p>' + T('Check {link} against Leave Manager. You can run the import again just before switching over: leave already brought in is updated, not doubled.', { link: '<a href="#/leave/team">' + T('Leave → Team balances') + '</a>' }) + '</p>' +
        '<div class="btns"><a class="btn primary" href="#/leave/team">' + T('Team balances') + '</a><button class="btn" data-act="import:lagain">' + T('Import again') + '</button></div>';
    }
    if (!lst.tables) {
      return h + '<div class="grid2"><section class="panel"><h2>' + T('1. Download the sheet') + '</h2><ol style="margin:0;padding-left:20px;line-height:1.7">' +
        '<li>' + T('Open the {sheet} Google Sheet.', { sheet: '<b>Leave Manager</b>' }) + '</li><li>' + T('Click {menu}.', { menu: '<b>' + T('File → Download → Microsoft Excel (.xlsx)') + '</b>' }) + '</li><li>' + T('Come back here and choose that file.') + '</li></ol>' +
        '<p class="hint">' + T('Or download each tab as {csv} (File → Download → Comma-separated values) and choose them all at once. PINs are never brought across.', { csv: '<b>CSV</b>' }) + '</p>' +
        '<p class="hint">' + T('The file holds staff leave and reasons – keep it on the church computer and delete it once imported.') + '</p></section>' +
        '<section class="panel"><h2>' + T('2. Choose the file') + '</h2><label class="field">' + T('Leave Manager download (.xlsx or .csv files)') + '<input type="file" id="lm-file" accept=".xlsx,.csv,text/csv" multiple></label>' +
        (lst.busy ? '<p class="muted">' + T('Reading…') + '</p>' : '') + '<p class="hint">' + T('Or {link}.', { link: '<button class="link" data-act="import:lsample">' + T('try it with a made-up Leave Manager sheet') + '</button>' }) + '</p></section></div>';
    }
    var pl = currentPlan(), pv = previewData(pl), lv = pv.data, kinds = Object.keys(lst.tables);
    var y = LeaveCore.lyOf(H.today(), LeaveCore.ctx(lv).S), ded = (lv.types || []).filter(function (t) { return t.deducts && t.active !== false && lv.staff.some(function (st) { var x = LeaveCore.balances(lv, st.id, y)[t.code]; return x && x.entitled != null; }); });
    var status = {}; pl.requests.forEach(function (r) { status[r.status] = (status[r.status] || 0) + 1; });
    h += '<div class="note info">' + T('Read: {files} – found {tabs}.', { files: '<b>' + esc(lst.files.join(', ')) + '</b>', tabs: kinds.map(function (k) { return esc(T(KIND_NAMES[k] || k)); }).join(', ') }) + '</div>';
    if (pl.missing.length) h += '<p class="note bad">' + T('Missing tabs: {tabs}. Download the whole sheet as Excel, or include those CSV files.', { tabs: pl.missing.map(function (k) { return T(KIND_NAMES[k]); }).join(', ') }) + '</p>';
    if (pl.unknownTypes.length) h += '<p class="note warn">Some leave uses kinds of leave that aren’t in the Leave Types tab: ' + esc(pl.unknownTypes.join(', ')) + '.</p>';
    if (pl.skipped.requests.length) h += '<p class="note warn">' + pl.skipped.requests.length + ' request(s) have dates that can’t be read and will be left out.</p>';
    var people = adults();
    h += '<section class="panel"><h2>' + T('Staff') + '</h2><p class="hint" style="margin-top:0">Each Leave Manager staff member is matched to their person in Church & Trellis (by email, then by name). Check the matches; people not found can be added as new people (without app access).</p>' +
      '<div class="table-wrap"><table class="simple"><thead><tr><th>' + T('In Leave Manager') + '</th><th>' + T('Category') + '</th><th>' + T('Church & Trellis person') + '</th></tr></thead><tbody>' + pl.matches.map(function (m) {
        var c = lst.choice[m.lm.id];
        return '<tr><td><b>' + esc(m.lm.name) + '</b><br><span class="muted small">' + esc(m.lm.email || 'no email') + (m.lm.active ? '' : ' · not active') + '</span></td><td>' + esc(m.lm.level) + '</td><td>' +
          '<select class="lm-who findable" data-id="' + esc(m.lm.id) + '" aria-label="Church & Trellis person for ' + esc(m.lm.name) + '"><option value="__new"' + (c === '__new' ? ' selected' : '') + '>' + T('+ Add as a new person') + '</option><option value="__skip"' + (c === '__skip' ? ' selected' : '') + '>' + T('Don’t bring across') + '</option>' +
          people.map(function (p) { return '<option value="' + p.id + '"' + (c === p.id ? ' selected' : '') + '>' + esc(H.name(p)) + '</option>'; }).join('') + '</select>' +
          (m.personId && c === m.personId ? '<br><span class="muted small">Matched by ' + m.by + '</span>' : '') + '</td></tr>';
      }).join('') + '</tbody></table></div></section>';
    h += '<div class="grid2" style="margin-top:16px"><section class="panel"><h2>' + T('What will happen') + '</h2><div class="stats">' +
      '<div class="stat"><span>' + T('Leave requests') + '</span><b>' + pl.requests.length + '</b></div><div class="stat"><span>' + T('Approved') + '</span><b>' + (status.Approved || 0) + '</b></div><div class="stat"><span>' + T('Waiting') + '</span><b>' + (status.Pending || 0) + '</b></div><div class="stat"><span>' + T('Adjustments') + '</span><b>' + pl.adjustments.length + '</b></div></div>' +
      '<label class="check" style="margin-top:10px"><input type="checkbox" id="lm-set"' + (lst.opt.settings ? ' checked' : '') + '><span>' + T('Use the sheet’s settings: kinds of leave, categories and allowances, school terms, public holidays and cover rules') + ' <span class="muted small">' + T('(replaces what’s in Leave → Settings)') + '</span></span></label>' +
      '<label class="check"><input type="checkbox" id="lm-det"' + (lst.opt.details ? ' checked' : '') + '><span>' + T('Update staff details (category, start date, working days) from the sheet') + '</span></label>' +
      '<p class="hint">' + T('Leave already in Church & Trellis stays. Running this again later updates what was brought in, without doubling it.') + '</p>' +
      '<div class="btns"><button class="btn primary" data-act="import:lgo"' + (pl.missing.length ? ' disabled' : '') + '>' + T('Import leave') + '</button><button class="btn" data-act="import:lagain">' + T('Start again') + '</button></div></section>' +
      '<section class="panel"><h2>' + esc(T('Balances after importing ({year})', { year: LeaveCore.lyLabel(y, LeaveCore.ctx(lv).S) })) + '</h2>' + '<p class="hint" style="margin-top:0">' + T('Compare these with {team} in Leave Manager – they should be the same, apart from any leave already booked in Church & Trellis itself.', { team: '<b>' + T('Team') + '</b>' }) + '</p><div class="table-wrap"><table class="simple"><thead><tr><th>' + T('Staff') + '</th>' +
      ded.map(function (t) { return '<th class="lt">' + esc(t.name) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      lv.staff.filter(function (st) { return LeaveCore.tracksLeave({ level: st.level }); }).map(function (st) {
        var b = LeaveCore.balances(lv, st.id, y);
        return '<tr><td>' + esc(st.name) + '</td>' + ded.map(function (t) { var x = b[t.code]; return '<td class="lt">' + (x && x.entitled != null ? LeaveCore.fmtDays(x.available) : '<span class="muted">–</span>') + '</td>'; }).join('') + '</tr>';
      }).join('') + '</tbody></table></div></section></div>';
    return h;
  }

  function readFiles(files) {
    lst.busy = true; H.render();
    var lists = [], names = [];
    Promise.all(files.map(function (f) {
      names.push(f.name);
      return new Promise(function (res, rej) {
        var rd = new FileReader();
        rd.onerror = function () { rej(new Error(T('Could not read {file}', { file: f.name }))); };
        if (/\.xlsx$/i.test(f.name)) {
          rd.onload = function () { XlsxLite.read(rd.result).then(function (sheets) { sheets.forEach(function (x) { lists.push(x); }); res(); }, rej); };
          rd.readAsArrayBuffer(f);
        } else { rd.onload = function () { lists.push(LI.parseCSV(rd.result)); res(); }; rd.readAsText(f); }
      });
    })).then(function () { loaded(lists, names); })
      .catch(function (e) { lst.busy = false; H.render(); H.toast(e.message + '. ' + T('You can also download the tabs as CSV files instead.'), true); });
  }
  function loaded(lists, names) {
    lst.busy = false;
    var t = LI.collect(lists);
    if (!Object.keys(t).length) { H.render(); H.toast(T('That doesn’t look like a Leave Manager sheet – no Leave Manager tabs found.'), true); return; }
    lst.tables = t; lst.files = names; lst.choice = {}; lst.done = null; H.render();
  }

  function applyLeaveImport() {
    var pl = currentPlan(), map = {}, newPeople = 0;
    pl.matches.forEach(function (m) {
      var c = lst.choice[m.lm.id], sd = { category: m.lm.level, start: m.lm.start, workDays: m.lm.workDays };
      if (!c || c === '__skip') return;
      if (c === '__new') {
        var nm = LI.splitName(m.lm.name);
        var p = S.put('people', { firstName: nm.firstName, lastName: nm.lastName, preferredName: '', email: m.lm.email, mobile: '', familyId: '', familyRole: 'adult', category: 'Staff',
          active: m.lm.active, appRole: S.defaultRole() === 'none' ? 'none' : 'member', keyDates: [], source: 'leave-manager', staff: sd }, 'Added ' + m.lm.name + ' from Leave Manager');
        map[m.lm.id] = p.id; newPeople++;
      } else {
        map[m.lm.id] = c;
        var q = S.get('people', c);
        if (q && (lst.opt.details || !q.staff)) { q = JSON.parse(JSON.stringify(q)); q.staff = sd; if (!q.category) q.category = 'Staff'; /* a Church Partner who works for the church stays a Church Partner */ S.put('people', q); }
      }
    });
    var n = LI.applyLeave(S.leave(), pl, map, lst.opt.settings);
    S.saveLeave('Imported leave from Leave Manager (' + lst.files.join(', ') + '): ' + n.added + ' added, ' + n.updated + ' updated, ' + n.adjustments + ' adjustments' + (lst.opt.settings ? ', settings replaced' : ''), { quiet: true });   // Leave Manager already put its approved leave into Elvanto
    n.newPeople = newPeople; lst.done = n; lst.tables = null; H.render(); H.toast(T('Leave imported'));
  }

  H.register({
    id: 'import', name: 'Import', desc: 'Bring people across from Elvanto, and leave from Leave Manager', icon: H.ICON.import, tint: '#A16207', roles: ['admin'], perm: 'import.manage',
    render: function (parts) { return !H.can('import.manage') ? '<p class="empty">' + T('Only Administrators can import.') + '</p>' : parts && parts[0] === 'leave' ? renderLeave() : parts && parts[0] === 'unavailable' ? renderUnavailable() : render(); },
    after: function () {
      document.querySelectorAll('.un-on').forEach(function (b) { b.addEventListener('change', function () { if (b.checked) delete un.skip[b.dataset.k]; else un.skip[b.dataset.k] = 1; H.render(); }); });
      document.querySelectorAll('.un-pick').forEach(function (s) { s.addEventListener('change', function () { if (s.value) un.pick[s.dataset.k] = s.value; else delete un.pick[s.dataset.k]; H.render(); }); });
      var lf = document.getElementById('lm-file');
      if (lf) lf.addEventListener('change', function () { if (lf.files.length) readFiles(Array.prototype.slice.call(lf.files)); });
      document.querySelectorAll('.lm-who').forEach(function (s) { s.addEventListener('change', function () { lst.choice[s.dataset.id] = s.value; H.render(); }); });
      ['lm-set', 'lm-det'].forEach(function (id) { var b = document.getElementById(id); if (b) b.addEventListener('change', function () { lst.opt[id === 'lm-set' ? 'settings' : 'details'] = b.checked; H.render(); }); });
      var f = document.getElementById('im-file');
      if (f) f.addEventListener('change', function () { var file = f.files[0]; if (!file) return; var rd = new FileReader(); rd.onload = function () { load(file.name, rd.result); }; rd.readAsText(file); });
      document.querySelectorAll('.im-map').forEach(function (s) { s.addEventListener('change', function () { st.map[s.dataset.f] = s.value === '' ? null : +s.value; H.render(); }); });
      document.querySelectorAll('.im-cat').forEach(function (s) { s.addEventListener('change', function () { st.cats[s.dataset.c] = s.value; }); });
    },
    actions: {
      unapply: function () {
        var f = S.get('elvantoFound', 'unavailable'); if (!f) return;
        var rows = E.matchFound(f.entries || [], S.list('people'), S.list('blockouts')), todo = [];
        rows.forEach(function (x, i) {
          var k = unKey(x, i); if (un.skip[k]) return;
          var pid = x.status === 'new' ? x.personId : (x.status === 'several' || x.status === 'nomatch') ? un.pick[k] : '';
          if (pid && !S.find('blockouts', function (b) { return b.personId === pid && !b.slot && !b.every && b.from === x.from && (b.to || b.from) === x.to; }).length) todo.push({ personId: pid, from: x.from, to: x.to });
        });
        if (!todo.length) return;
        H.busy(TN('Adding {n} away date…', 'Adding {n} away dates…', todo.length), function () {
          todo.forEach(function (b) { S.put('blockouts', { personId: b.personId, from: b.from, to: b.to, reason: 'Unavailable in Elvanto', source: 'elvanto' }); });
          S.audit('Added ' + todo.length + ' away dates from Elvanto’s Unavailable Volunteers', 'blockouts');
          un = { pick: {}, skip: {} }; H.render(); H.toast(TN('{n} away date added', '{n} away dates added', todo.length));
        });
      },
      lgo: function (el) { if (!H.confirmBtn(el, T('Click again to import'))) return; H.busy(T('Importing from Leave Manager…'), applyLeaveImport); },
      lagain: function () { lst = { tables: null, files: [], choice: {}, opt: { settings: true, details: true }, done: null, busy: false }; H.render(); },
      lsample: function () {
        var names = ['Staff', 'Requests', 'Adjustments', 'Categories', 'Leave Types', 'School Terms', 'Public Holidays', 'Settings'];
        Promise.all(names.map(function (n) { return fetch('tests/fixtures/leave-manager/' + encodeURIComponent(n) + '.csv').then(function (r) { if (!r.ok) throw new Error(); return r.text(); }); }))
          .then(function (texts) { loaded(texts.map(LI.parseCSV), ['made-up Leave Manager sheet']); })
          .catch(function () { H.toast(T('Couldn’t load the made-up sheet'), true); });
      },
      sample: function () {
        load('elvanto-people-sample.csv', 'Member ID,First Name,Last Name,Preferred Name,Email Address,Cellphone Number,Date of Birth,Primary & Spouse Full Names,Family Relationship,Marital Status,People Category,Archived,Deceased\n' +
          'e101,Brian,Fourie,,fourie.family@example.com,083 111 2222,"12 March, 1975",Brian & Karen Fourie,Primary,Married,Member,No,No\n' +
          'e102,Karen,Fourie,,fourie.family@example.com,083 111 3333,"1 July, 1978",Brian & Karen Fourie,Spouse,Married,Member,No,No\n' +
          'e103,Mia,Fourie,,fourie.family@example.com,,"12 May, 2014",Brian & Karen Fourie,Child,,Member,No,No\n' +
          'e104,Sipho,Mahlangu,Sips,sipho.m@example.com,072 555 1234,4 June,Sipho Mahlangu,,Single,Regular attender,No,No\n' +
          'e105,Jason,Naidoo,,jason.naidoo@example.com,082 000 1370,,Jason & Priya Naidoo,Primary,Married,Visiting Preacher,No,No\n');
      },
      again: function () { st = { rows: null, head: null, map: {}, fileName: '', done: null, cats: {} }; H.render(); },
      go: function (el) {
        if (!H.confirmBtn(el, T('Click again to import'))) return;
        H.busy(T('Importing people from Elvanto…'), function () {
        var r = recs(), pl = E.plan(r, S.list('people')), famIds = {}, ids = {}, out = { added: 0, updated: 0, families: 0, noConsent: 0, links: 0, ids: 0, notes: 0, receive: 0, serving: 0, unknown: {} };
        // Volunteering needs the church's departments and positions: add any that are missing first
        if (r.some(function (o) { return o.positions && o.positions.length; }) && window.Serving) {
          var addD = Serving.missing(S.list('teams'), S.list('positions'));
          if (addD.positions.length) {
            addD.teams.forEach(function (t) { S.put('teams', t); }); addD.positions.forEach(function (x) { S.put('positions', x); });
            addD.renames.forEach(function (r) { var q = S.get('positions', r.id); if (q) S.put('positions', Object.assign(JSON.parse(JSON.stringify(q)), { name: r.to })); });
            S.audit('Set up the church’s departments for the Elvanto import: ' + addD.teams.length + ' departments and ' + addD.positions.length + ' positions added', 'teams');
          }
        }
        var consent = document.getElementById('im-consent').checked, today = H.today(), photoQueue = [];
        pl.items.forEach(function (x) {
          var o = x.rec, fid = '';
          if (o.family) {
            var ref = famRef(o.family);
            if (!famIds[ref]) {
              var ex = S.find('families', function (f) { return f.elvantoId === ref; })[0];
              if (!ex) { ex = S.put('families', { name: o.lastName + ' family', custom: false, elvantoId: ref }); out.families++; }
              famIds[ref] = ex.id;
            }
            fid = famIds[ref];
          }
          var p = E.toPerson(o, x.personId ? S.get('people', x.personId) : null, st.cats, fid, today);
          if (!x.personId) p.appRole = Store.defaultRole();
          S.put('people', p);
          if (consent && !PeopleHelpers.hasConsent(p.id, 'Church records')) S.put('consents', { personId: p.id, purpose: 'Church records', given: true, date: today, method: 'Carried over from Elvanto', recordedBy: H.name(H.user()), guardianId: '' });
          if (!PeopleHelpers.hasConsent(p.id, 'Church records')) out.noConsent++;
          if (x.personId) out.updated++; else out.added++;
          ids[o.row] = p.id;
          if (o.photo && !p.photo && !p.mergedInto) photoQueue.push({ pid: p.id, url: o.photo, thumb: o.photoThumb });
          if (o.idNumber) { Store.setIdNumber(p.id, o.idNumber); out.ids++; }
          if (o.notes && !S.find('officeNotes', function (n) { return n.personId === p.id && n.text === o.notes; }).length) {
            S.put('officeNotes', { personId: p.id, text: o.notes, by: 'Elvanto', at: today }); out.notes++;
          }
          (o.receive || []).forEach(function (pur) {   // what they'd like to receive, into the consent register
            if (PeopleHelpers.consentFor(p.id, pur)) return;
            S.put('consents', { personId: p.id, purpose: pur, given: true, date: today, method: 'Carried over from Elvanto', recordedBy: H.name(H.user()), guardianId: '' }); out.receive++;
          });
          servingFrom(p.id, o.positions || [], out);
        });
        // Children's parents from Elvanto's family relationships (unconfirmed, so someone checks them)
        E.guardianLinks(r, ids).forEach(function (l) {
          if (!S.find('guardians', function (g) { return g.childId === l.childId && g.adultId === l.adultId; }).length) { S.put('guardians', l); out.links++; }
        });
        S.audit('Imported ' + r.length + ' people from Elvanto (' + st.fileName + '): ' + out.added + ' added, ' + out.updated + ' updated' + (out.ids ? ', ' + out.ids + ' ID numbers' : '') + (out.notes ? ', ' + out.notes + ' notes' : '') +
          (out.receive ? ', ' + out.receive + ' “would like to receive” choices' : '') + (out.serving ? ', ' + out.serving + ' volunteering positions' : ''), 'people');
        out.unknown = Object.keys(out.unknown);
        st.done = out; st.rows = null; pics = null; H.render(); H.toast(T('Import finished'));
        if (photoQueue.length) { fetchPhotos(photoQueue); H.render(); }
        });
      },
      unimport: function (el) {
        if (!S.isAdmin()) { H.toast(T('If an import went wrong, ask an Administrator. Only an Administrator can remove the people it brought in.'), true); return; }   // deletes people for good (the owner, 28 Dec 2026); firestore.rules people says the same
        if (S.offline()) { H.toast(T('You’re offline – this can only be changed once you’re back online.'), true); return; }   // before anything, also before “Click again”
        var me = H.user(), all = fromElvanto();
        var keep = all.filter(function (p) { return p.id === me.id || p.staff || ['admin', 'pastor', 'rosters', 'kids'].indexOf(p.appRole) >= 0; });
        var go = all.filter(function (p) { return keep.indexOf(p) < 0; });
        if (!H.confirmBtn(el, TN('Click again: remove {n} person', 'Click again: remove {n} people', go.length))) return;
        H.busy('Removing ' + go.length + ' people…', function () {
        go.forEach(function (p) {
          S.find('consents', function (c) { return c.personId === p.id; }).forEach(function (c) { S.remove('consents', c.id); });
          ['skills', 'blockouts', 'serveOffers', 'detailChanges', 'partnerApps'].forEach(function (c) { S.find(c, function (x) { return x.personId === p.id; }).forEach(function (x) { S.remove(c, x.id); }); });
          S.find('assignments', function (a) { return a.personId === p.id; }).forEach(function (a) { S.remove('assignments', a.id); });
          S.purge(p.id);
          S.find('guardians', function (l) { return l.childId === p.id || l.adultId === p.id; }).forEach(function (l) { S.remove('guardians', l.id); });
          S.find('noCollect', function (x) { return x.childId === p.id || x.personId === p.id; }).forEach(function (x) { S.remove('noCollect', x.id); });
          S.remove('people', p.id);
        });
        var gone = {}; go.forEach(function (p) { gone[p.id] = 1; });
        Object.keys(gone).forEach(function (id) { S.groupsWithout(id); });   // serving groups, and teams
        S.find('families', function (f) { return f.elvantoId && !S.find('people', function (p) { return p.familyId === f.id; }).length; }).forEach(function (f) { S.remove('families', f.id); });
        S.audit('Removed ' + go.length + ' people brought in from Elvanto, to import again' + (keep.length ? ' (kept ' + keep.length + ' with app access or staff details)' : ''), 'people');
        H.render(); H.toast((keep.length ? T('{n} removed, {k} kept – now import the file again', { n: go.length, k: keep.length }) : T('{n} removed – now import the file again', { n: go.length })));
        });
      }
    }
  });
})();
