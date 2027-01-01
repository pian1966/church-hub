/* Church & Trellis – Usage: how many people use the app, who is on right now, which versions people have, which parts are used most,
 * and how many Church Partners are not on it yet. For Administrators and Pastors. Rules and numbers: js/usage.js (tested in
 * tests/usage.test.js); words: js/i18n/usage.js; look: css/usage.css; the records are in `appUse` (docs/architecture/handover/usage-opus.md).
 * Until a church has records, the page still shows who is on the app from People (appFirstSeen) and says the rest builds up as people
 * open the app. The demo shows made-up usage so the page can be seen. Part counts never say who used what; names are shown only
 * under "On right now" and "Not on the app yet". */
(function () {
  'use strict';
  var H = Hub, esc = H.esc, S = Store, T = I18n.t, TN = I18n.tn;
  var ICON = 'M4 20V10M10 20V4M16 20v-8M22 20H2';
  var NAMES = {   // the parts people open, as the menu names them
    people: T('People'), rosters: T('Rosters'), messages: T('Messages'), events: T('Events'), care: T('Care Groups'), life: T('Midweek Groups'),
    leave: T('Leave'), library: T('Library'), archive: T('Archives'), board: T('Community board'), market: T('Marketplace'), leaders: T('Leadership'),
    me: T('Me'), help: T('Help'), support: T('Subscription'), settings: T('Settings'), words: T('Translations'), privacy: T('Privacy'), import: T('Import'), about: T('About')
  };
  var memo = { v: null, out: null };
  var live = { list: null, at: 0, asking: false, failed: false };   // everyone's records (Administrators and Pastors), fetched when needed

  function partName(id) { return NAMES[id] || id.charAt(0).toUpperCase() + id.slice(1); }
  /** Fetches everyone's records when the page (or a person's page) needs them, then redraws. Each time costs a read for every record, so it is asked again
   *  only after 5 minutes on Usage and after 30 on a person's page (it was every minute until 29 Dec 2026); Refresh asks at once. */
  function fetch(force) {
    var keep = (/^#\/usage/.test(location.hash) ? 5 : 30) * 60000;
    if (live.asking || (!force && live.list && Date.now() - live.at < keep) || (!force && live.failed && Date.now() - live.at < 60000)) return;
    live.asking = true;
    (window.UsageRecord ? UsageRecord.saved() : Promise.resolve()).then(function () { return S.usageAll(); }).then(function (list) {
      live.asking = false; live.at = Date.now(); live.failed = !list; if (list) live.list = list;
      memo = { v: null, out: null };
      if (/^#\/(usage|people\/p\/)/.test(location.hash)) H.render();   // only the pages that show it
    });
  }
  function records(ask) {
    if (!S.isLive()) return Usage.demo(S.list('people'), H.today(), Date.now(), ChurchHubVersion.version);
    if (ask) fetch(false); return live.list || [];
  }
  function data(ask) {
    var v = S.version ? S.version() : '';
    if (memo.out && memo.v === v && Date.now() - memo.at < 60000 && (!S.isLive() || memo.list === live.list)) return memo.out;
    var rec = records(ask), out = { rec: rec, sum: Usage.summary({ people: S.list('people'), records: rec, today: H.today(), now: Date.now(), latest: ChurchHubVersion.version }),
      who: Usage.whoOnVersions(S.list('people'), rec, ChurchHubVersion.version) };   // who is on which version – from the records already held, nothing more is read
    memo = { v: v, at: Date.now(), out: out, list: live.list }; return out;
  }

  /* ---------- small pieces ---------- */
  function card(title, lead, body) {
    return '<section class="panel u-card"><h2>' + esc(title) + '</h2>' + (lead ? '<p class="hint u-lead">' + esc(lead) + '</p>' : '') + body + '</section>';
  }
  function none(text) { return '<p class="empty">' + esc(text) + '</p>'; }
  function waiting() { return none(S.isLive() && !live.list && !live.failed ? T('Loading…') : T('Nothing recorded yet. This fills in as people open Church & Trellis.')); }
  function stat(label, value, hint) { return '<div class="stat"><span>' + esc(label) + '</span><b>' + esc(value) + '</b>' + (hint ? '<small class="muted">' + esc(hint) + '</small>' : '') + '</div>'; }

  /** A horizontal bar for each item: [{ label, n, cls, note }]. The widest bar fills the track. */
  function bars(items, max) {
    max = max || Math.max.apply(null, items.map(function (i) { return i.n; }).concat([1]));
    return '<ul class="u-bars">' + items.map(function (i) {
      return '<li title="' + esc(i.label + ': ' + i.n) + '"><span class="u-name">' + esc(i.label) + '</span><span class="u-track"><i class="' + (i.cls || '') + '" style="width:' + Math.max(i.n ? 2 : 0, Math.round(100 * i.n / max)) + '%"></i></span><b>' + i.n + '</b>' + (i.note ? '<small>' + esc(i.note) + '</small>' : '') + '</li>';
    }).join('') + '</ul>';
  }
  /** Upright columns for a run of days: [{ label, n, hi }]. Only the busiest is labelled with its number. */
  function columns(items, label) {
    var max = Math.max.apply(null, items.map(function (i) { return i.n; }).concat([1])), top = items.reduce(function (b, i) { return i.n > b.n ? i : b; }, { n: 0 });
    return '<div class="u-cols" role="img" aria-label="' + esc(label) + '">' + items.map(function (i) {
      return '<div class="u-col' + (i.hi ? ' hi' : '') + '" title="' + esc(i.title + ': ' + i.n) + '"><span class="u-val">' + (i === top && i.n ? i.n : '') + '</span><i style="height:' + Math.round(100 * i.n / max) + '%"></i><small>' + esc(i.label) + '</small></div>';
    }).join('') + '</div>';
  }
  /** A line for [{ date, total }], with its last value named at the end. */
  function line(points) {
    var W = 320, Hh = 110, pad = 8, max = Math.max.apply(null, points.map(function (p) { return p.total; }).concat([1])), n = points.length;
    var xy = points.map(function (p, i) { return [pad + (W - 2 * pad - 28) * (n > 1 ? i / (n - 1) : 1), Hh - pad - (Hh - 2 * pad) * p.total / max]; });
    var last = xy[xy.length - 1];
    return '<svg class="u-line" viewBox="0 0 ' + W + ' ' + Hh + '" role="img" aria-label="' + esc(T('People on the app, week by week')) + '"><line x1="' + pad + '" y1="' + (Hh - pad) + '" x2="' + (W - pad) + '" y2="' + (Hh - pad) + '" class="u-axis"/>' +
      '<polyline points="' + xy.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' ') + '" class="u-ln"/>' +
      xy.map(function (p, i) { return '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="' + (i === n - 1 ? 4.5 : 3) + '" class="u-dot"><title>' + esc(H.fmt(points[i].date, true) + ': ' + points[i].total) + '</title></circle>'; }).join('') +
      '<text x="' + (last[0] + 8) + '" y="' + (last[1] + 4) + '" class="u-end">' + points[n - 1].total + '</text></svg>';
  }
  function dayLabel(iso) { return String(parseInt(iso.slice(8), 10)); }

  /* ---------- the cards ---------- */
  /** Who is on the app: the names of everyone on the app (names only – contact details are on each person's page). */
  function namesBody(a) {
    var by = peopleById(), list = a.onList.filter(function (x) { return by[x.id]; });
    if (!list.length) return none(T('Nobody is on the app yet.'));
    function block(title, items, empty) {
      var ids = items.map(function (x) { return x.id; }).sort(nameSort(by));
      return '<h3 class="u-sub">' + esc(title) + '</h3>' + (ids.length ? '<ul class="u-people u-names">' + ids.map(function (id) {
        var p = by[id];
        return '<li><a href="#/people/p/' + esc(id) + '">' + H.avatar(p, 32) + '<span class="grow">' + esc(H.name(p)) + '</span></a></li>';
      }).join('') + '</ul>' : none(empty));
    }
    return '<p class="hint">' + esc(T('Each person on the app. Open a name to see their contact details.')) + '</p>' +
      block(T('Church Partners'), list.filter(function (x) { return x.partner; }), T('No Church Partners are on the app yet.')) +
      (list.some(function (x) { return !x.partner; }) ? block(T('Everyone else'), list.filter(function (x) { return !x.partner; }), '') : '');
  }
  /** Who is on the app: the numbers (as before) or the names; the choice is kept while Usage is open. */
  var whoView = 'numbers';
  function adoptionCard(a) {
    function row(title, g) {
      var w = function (n) { return g.total ? (100 * n / g.total).toFixed(2) : 0; };
      return '<div class="u-adopt"><div class="u-hero"><b>' + g.pct + '%</b><span>' + esc(TN('{a} of {b} is on the app', '{a} of {b} are on the app', g.total, { a: g.on, b: g.total })) + '</span></div><div class="u-stack" role="img" aria-label="' + esc(title) + '">' +
        '<i class="on" style="width:' + w(g.on) + '%"></i><i class="invited" style="width:' + w(g.invited) + '%"></i><i class="none" style="width:' + w(g.none) + '%"></i></div>' +
        '<p class="u-legend"><span class="on">' + T('On the app') + ' <b>' + g.on + '</b></span><span class="invited">' + T('Invited, not on yet') + ' <b>' + g.invited + '</b></span><span class="none">' + T('Not invited yet') + ' <b>' + g.none + '</b></span></p></div>';
    }
    if (!a.all.total) return card(T('Who is on the app'), '', none(T('No adults on the records yet.')));
    var numbers = '<h3 class="u-sub">' + T('Church Partners') + '</h3>' + (a.partners.total ? row(T('Church Partners'), a.partners) : none(T('No Church Partners on the records yet.'))) +
      (a.others.total ? '<h3 class="u-sub">' + T('Everyone else') + '</h3>' + row(T('Everyone else'), a.others) : ''); 
    var toggle = '<nav class="seg" role="group" aria-label="' + esc(T('Show')) + '">' + [['numbers', T('See the numbers')], ['names', T('See the names')]].map(function (v) {
      return '<button type="button" data-act="usage:who" data-v="' + v[0] + '" aria-pressed="' + (whoView === v[0]) + '">' + esc(v[1]) + '</button>';
    }).join('') + '</nav>';
    return card(T('Who is on the app'), T('Adults at the church. Children are not counted.'), toggle + (whoView === 'names' ? namesBody(a) : numbers));
  }
  function nowCard(s) {
    var by = {}; S.list('people').forEach(function (p) { by[p.id] = p; });
    var list = s.onNow.map(function (id) { return by[id]; }).filter(Boolean);
    return card(T('On right now'), T('Opened Church & Trellis in the last 5 minutes.'), list.length ?
      '<p class="u-big"><b>' + list.length + '</b> ' + esc(TN('person on right now', 'people on right now', list.length)) + '</p><ul class="u-people">' + list.map(function (p) {
        return '<li><a href="#/people/p/' + esc(p.id) + '">' + H.avatar(p, 32) + '<span>' + esc(H.name(p)) + '</span></a></li>'; }).join('') + '</ul>' : none(T('Nobody is on right now.')));
  }
  function activeCard(s) {
    if (!s.recorded) return card(T('How often it is used'), '', waiting());
    var days = s.daily.map(function (d) { var wd = new Date(d.date + 'T00:00:00Z').getUTCDay(); return { label: dayLabel(d.date), n: d.n, title: H.fmt(d.date, true), hi: wd === 0 }; });
    return card(T('How often it is used'), T('People who opened Church & Trellis each day. Sundays are darker.'),
      '<div class="stats u-stats">' + stat(T('Today'), s.activeToday) + stat(T('This week'), s.active7) + stat(T('This month'), s.active30) + '</div><p class="hint">' + esc(T('In the last 7 and 30 days.')) + '</p>' +
      columns(days, T('People who opened the app each day, the last 14 days')) +
      '<p class="hint">' + esc(T('{n}% of this month’s users came back this week.', { n: s.stickiness })) + '</p>');
  }
  function growthCard(s) {
    var g = s.growth, start = g[0].total, end = g[g.length - 1].total;
    if (!end) return card(T('Growth'), '', none(T('Nobody has signed in yet.')));
    return card(T('Growth'), T('People who have started using the app, week by week (the last 12 weeks).'), line(g) +
      '<p class="hint">' + esc(end - start > 0 ? TN('{n} person started in the last 12 weeks.', '{n} people started in the last 12 weeks.', end - start) : T('No one new in the last 12 weeks.')) + '</p>');
  }
  function partsCard(s) {
    var top = s.sections.slice(0, 10);
    if (!top.length) return card(T('Most used parts'), '', waiting());
    return card(T('Most used parts'), T('How often each part was opened in the last 30 days, and by how many different people. It never shows who.'),
      bars(top.map(function (x) { return { label: partName(x.id), n: x.views, note: TN('{n} person', '{n} people', x.people) }; })));
  }
  function daysCard(s) {
    var total = s.weekdays.reduce(function (a, b) { return a + b; }, 0);
    if (!total) return '';
    var dow = (I18n.dow && I18n.dow()) || H.DOW || [], cols = s.weekdays.map(function (n, i) { return { label: String(dow[i] || i).slice(0, 3), title: String(dow[i] || i), n: n, hi: i === 0 }; });
    return card(T('Busiest days'), T('Sessions on each day of the week, the last 4 weeks.'), columns(cols, T('Sessions on each day of the week')));
  }
  /* ---------- which version people have; tap a version to see who is on it (Administrators and Pastors only) ---------- */
  var verView = '', verSkip = {};   // what is open: '' (none), a version, '*old' (everyone not on the latest) or '*unknown'; people un-ticked for a message
  var USERS = 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c0-4 3-6 7-6s7 2 7 6M16 4a4 4 0 0 1 0 7M18 15c3 1 4 3 4 6';
  /** The sign-in email, or else the cell number, as People holds it (never a "not known" word). */
  function signInOf(p) {
    var bad = function (v) { return !v || (window.PeopleParts && PeopleParts.isUnknownWord && PeopleParts.isUnknownWord(v)); };
    return !bad(p.email) ? p.email : !bad(p.mobile) ? p.mobile : '';
  }
  function seen(iso) { return iso ? T('Last seen {d}', { d: H.fmt(String(iso).slice(0, 10), true) }) : T('Not seen yet'); }
  function versionRow(label, n, max, cls, tag, key, tip) {
    return '<li><button type="button" class="u-vrow' + (cls ? ' ' + cls : '') + (verView === key ? ' open' : '') + '" data-act="usage:version" data-v="' + esc(key) + '" aria-pressed="' + (verView === key) + '" title="' + esc(tip) + '">' +
      '<span class="u-name">' + esc(label) + (tag ? ' <span class="tag ' + (cls === 'unk' ? 'grey' : 'ok') + '">' + esc(tag) + '</span>' : '') + '</span>' +
      '<span class="u-track"><i class="' + (cls === 'old' ? 'old' : cls === 'unk' ? 'unk' : '') + '" style="width:' + Math.max(n ? 2 : 0, Math.round(100 * n / max)) + '%"></i></span><b>' + n + '</b></button></li>';
  }
  /** One person in a version list: their name with the sign-in under it, when they were last seen, and (on the combined list) a tick and their version. */
  function whoRow(x, by, combined) {
    var p = by[x.id], line = signInOf(p), on = !verSkip[x.id];
    return '<li class="u-vp">' + (combined ? '<label class="u-pick" title="' + esc(T('Include {name} in the message', { name: H.name(p) })) + '"><input type="checkbox" data-act="usage:pick" data-id="' + esc(x.id) + '"' + (on ? ' checked' : '') + '><span class="sr">' + esc(H.name(p)) + '</span></label>' : '') +
      '<a href="#/people/p/' + esc(x.id) + '">' + H.avatar(p, 36) + '<span class="u-who"><b>' + esc(H.name(p)) + '</b>' + (line ? '<small class="muted">' + esc(line) + '</small>' : '') + '</span>' +
      '<span class="u-seen">' + (combined ? '<span class="tag warn">' + esc(x.version) + '</span>' : '') + '<small class="muted">' + esc(x.lastSeen === undefined ? '' : seen(x.lastSeen)) + '</small></span></a></li>';
  }
  function whoPanel(who) {
    var by = peopleById(), items = [], title = '', lead = '', combined = false;
    if (verView === '*old') { items = who.notLatest; title = T('Not on the latest version'); lead = T('Oldest version first. Tick the people to follow up with, then send them a message.'); combined = true; }
    else if (verView === '*unknown') { items = who.unknown.map(function (id) { return { id: id }; }); title = T('Version not known yet'); lead = T('They are on the app but have not opened it since versions were recorded. They are not counted as old.'); }
    else { var g = who.groups.filter(function (x) { return x.version === verView; })[0]; if (!g) return ''; items = g.people.slice().sort(function (a, b) { return a.lastSeen < b.lastSeen ? -1 : 1; }); title = T('On version {v}', { v: verView }); lead = g.latest ? T('Up to date.') : T('Still on an older version. Ask them to close the app and open it again.'); }
    items = items.filter(function (x) { return by[x.id]; });
    if (!items.length) return '';
    var pickedIds = combined ? items.filter(function (x) { return !verSkip[x.id]; }).map(function (x) { return x.id; }) : [], me = H.user && H.user(), mine = me && me.id;
    var sendTo = pickedIds.filter(function (id) { return id !== mine; });
    return '<div class="u-vpanel" id="u-vpanel"><div class="u-vhead"><h3 class="u-sub">' + esc(title) + ' · ' + items.length + '</h3><button type="button" class="btn small" data-act="usage:vclose" title="' + esc(T('Close this list')) + '">' + esc(T('Close')) + '</button></div>' +
      '<p class="hint">' + esc(lead) + '</p><ul class="u-vlist">' + items.map(function (x) { return whoRow(x, by, combined); }).join('') + '</ul>' +
      (combined ? '<p class="u-vsend">' + (sendTo.length ? '<a class="btn soft" id="u-vsend" href="#/messages/send/people/' + sendTo.map(esc).join(',') + '/update" title="' + esc(T('Open Messages with a ready-made note for the people ticked')) + '">' + esc(TN('Send a message to {n} person', 'Send a message to {n} people', sendTo.length)) + '</a>'
        : '<span class="hint">' + esc(T('Tick at least one person to send a message.')) + '</span>') + '</p>' : '') + '</div>';
  }
  function versionsCard(s, who) {
    who = who || data().who;
    if (!who.groups.length && !who.unknown.length) return card(T('Which version people have'), '', waiting());
    var max = Math.max.apply(null, who.groups.map(function (g) { return g.people.length; }).concat([who.unknown.length, 1])), old = who.notLatest.length;
    var rows = who.groups.slice(0, 12).map(function (g) { return versionRow(g.version, g.people.length, max, g.latest ? '' : 'old', g.latest ? T('Latest') : '', g.version, T('See who is on {v}', { v: g.version })); }).join('') +
      (who.unknown.length ? versionRow(T('Version not known yet'), who.unknown.length, max, 'unk', '', '*unknown', T('People on the app with no version recorded yet')) : '');
    return card(T('Which version people have'), T('The newest version is {v}. Tap a version to see who is on it.', { v: ChurchHubVersion.version }),
      '<ul class="u-bars u-vers">' + rows + '</ul>' +
      '<p class="hint">' + esc(old ? TN('{n} person is on an older version. Opening the app, or About → Check for updates, brings it up to date.', '{n} people are on an older version. Opening the app, or About → Check for updates, brings them up to date.', old) : T('Everyone is on the newest version.')) + '</p>' +
      (old ? '<p class="u-old"><button type="button" class="btn' + (verView === '*old' ? ' soft' : '') + '" data-act="usage:vold" aria-pressed="' + (verView === '*old') + '" title="' + esc(T('One list of everyone on an older version, oldest first')) + '">' + H.icon(USERS, 16) + esc(T('Show everyone not on the latest version')) + '</button></p>' : '') +
      whoPanel(who));
  }
  function platformCard(s) {
    if (!s.recorded) return '';
    var name = { android: T('Android app'), app: T('Added to the home screen'), browser: T('In a web browser') };
    return card(T('How people open it'), '', bars(s.platforms.map(function (p) { return { label: name[p.id], n: p.n }; })));
  }
  var notQ = '';   // what is typed in the "not on the app yet" search box
  /** The rows of the "not on the app yet" list that match what was typed (all of them are searched; 12 are shown until then). */
  function notOnRows(list, by) {
    var q = String(notQ || '').trim(), shown = q ? list.filter(function (x) { return H.matches(H.names(by[x.id]).join(' | '), q); }) : list;
    var cut = q ? shown : shown.slice(0, 12);
    return '<ul class="todo u-notOn">' + cut.map(function (x) {
      return '<li><a href="#/people/p/' + esc(x.id) + '"><span class="grow">' + esc(H.name(by[x.id])) + '</span><span class="tag ' + (x.state === 'invited' ? 'warn' : 'grey') + '">' + esc(x.state === 'invited' ? T('Invited, not on yet') : T('Not invited yet')) + '</span></a></li>'; }).join('') + '</ul>' +
      (!shown.length ? '<p class="empty">' + esc(T('No one matches. Try another name, or clear the search.')) + '</p>' : '') +
      (!q && list.length > 12 ? '<p class="hint">' + esc(T('and {n} more', { n: list.length - 12 })) + ' ' + esc(T('Type a name above to find them.')) + '</p>' : '');
  }
  function notOnList() {
    var by = peopleById(), s = data().sum;
    return notOnRows(s.notOn.filter(function (x) { return x.partner && by[x.id]; }), by);
  }
  function notOnCard(s) {
    var by = peopleById();
    var list = s.notOn.filter(function (x) { return x.partner && by[x.id]; });
    if (!list.length) return '';
    return card(T('Church Partners not on the app yet'), T('Only Administrators and Pastors see these names.'),
      (list.length > 5 ? '<div class="row" style="margin-bottom:12px"><label class="search">' + H.icon(H.ICON.search, 18) + '<span class="sr">' + T('Search these names') + '</span><input id="u-notq" type="search" placeholder="' + esc(T('Type part of their name')) + '" value="' + esc(notQ) + '">' + (window.Voice ? Voice.button('#u-notq') : '') + '</label></div>' : '') +
      '<div id="u-notlist">' + notOnRows(list, by) + '</div>' +
      '<p><a class="btn soft" href="#/people/welcome">' + T('Invite them') + '</a></p>');
  }

  /* ---------- how much each person uses it (Administrators and Pastors only) ---------- */
  function allowed() { return !!(H.can('*') || H.can('people.view')); }
  /** Five dots and the word: "●●●○○ Regular". The dots are decoration – the word and the sentence carry the meaning. */
  function meter(l) {
    if (!l) return '';
    var label = l.n === null ? T('On the app') : T(Usage.LEVELS[l.n][1]), tip = l.n ? T('Opened on {d} of the last 28 days', { d: l.days }) : label, dots = '';
    for (var i = 1; i <= 5; i++) dots += '<i' + (l.n !== null && i <= l.n ? ' class="f"' : '') + '></i>';
    return '<span class="u-lv l' + (l.n === null ? 'x' : l.n) + '" title="' + esc(tip) + '">' + (l.n === null ? '' : '<span class="u-meter" aria-hidden="true">' + dots + '</span>') + '<span class="u-lbl">' + (l.n === 5 ? '★ ' : '') + esc(label) + '</span>' +
      (l.slipping ? ' <span class="tag warn">' + esc(T('Slipping away')) + '</span>' : '') + '</span>';
  }
  /** For a person's own page: their level, only for Administrators and Pastors, only for adults at the church. */
  function personMeter(p) {
    if (!allowed() || !p || !Usage.eligible(p)) return '';
    var l = data(true).sum.levels[p.id]; return l && l.on ? meter(l) : '';
  }
  function peopleById() { var by = {}; S.list('people').forEach(function (p) { by[p.id] = p; }); return by; }
  function nameSort(by) { return function (a, b) { return H.name(by[a]).localeCompare(H.name(by[b])); }; }
  function levelsCard(s) {
    if (!s.recorded) return card(T('How much people use it'), '', waiting());
    var sp = s.spread, by = peopleById(), ids = Object.keys(s.levels).filter(function (id) { return by[id]; });
    var rows = Usage.LEVELS.map(function (l, i) { return { label: T(l[1]), n: sp.counts[i], cls: i === 0 ? 'old' : '' }; });
    var slip = ids.filter(function (id) { return s.levels[id].slipping; }).sort(nameSort(by));
    var all = ids.filter(function (id) { return s.levels[id].on; }).sort(function (a, b) { return (s.levels[b].n - s.levels[a].n) || nameSort(by)(a, b); });
    function li(id) { return '<li><a href="#/people/p/' + esc(id) + '"><span class="grow">' + esc(H.name(by[id])) + '</span>' + meter(s.levels[id]) + '</a></li>'; }
    return card(T('How much people use it'), T('From how many days in the last 4 weeks each person opened the app, and how many parts they use. Only Administrators and Pastors see this.'),
      bars(rows) + (slip.length ? '<h3 class="u-sub">' + esc(T('Might need a nudge')) + '</h3><p class="hint">' + esc(T('Were using it, but haven’t opened it for 3 weeks or more.')) + '</p><ul class="todo u-notOn">' + slip.slice(0, 12).map(li).join('') + '</ul>' +
        (slip.length > 12 ? '<p class="hint">' + esc(T('and {n} more', { n: slip.length - 12 })) + '</p>' : '') : '') +
      (all.length ? '<details class="u-nums"><summary>' + T('See everyone') + '</summary><ul class="todo u-notOn" style="margin-top:8px">' + all.slice(0, 200).map(li).join('') + '</ul></details>' : ''));
  }

  /** Two tabs: the people who use the app, and what the app uses of the free database allowance (js/usage-database.js). */
  function tabs(db) {
    return '<nav class="seg u-tabs"><a href="#/usage"' + (db ? '' : ' class="on" aria-current="page"') + '>' + T('People') + '</a><a href="#/usage/database"' + (db ? ' class="on" aria-current="page"' : '') + '>' + T('Database use') + '</a></nav>';
  }
  function render(parts) {
    var d = data(true), s = d.sum, db = !!parts && parts[0] === 'database';
    return '<div class="page-head"><div><h1>' + T('Usage') + '</h1><p class="lead">' + T('How many people use Church & Trellis, who is on right now, and what they use most.') + '</p></div>' +
      '<div class="btns"><button class="btn" data-act="usage:refresh">' + T('Refresh') + '</button></div></div>' + tabs(db) +
      (S.isLive() ? '' : '<p class="note info">' + T('This is made-up usage, to show what the page looks like. A real church sees its own numbers.') + '</p>') +
      (db ? (S.isLive() && !live.list ? (live.failed ? none(T('This could not be fetched. Tap Refresh to try again.')) : none(T('Loading…'))) : UsageDatabase.render(d.rec, Date.now())) :
      '<div class="u-grid">' + adoptionCard(s.adoption) + nowCard(s) + activeCard(s) + levelsCard(s) + growthCard(s) + partsCard(s) + versionsCard(s, d.who) + daysCard(s) + platformCard(s) + notOnCard(s) + '</div>' +
      '<p class="hint">' + T('Only counts are kept for each part. Names appear only here, for Administrators and Pastors, to help the church care for people and invite them.') + '</p>');
  }

  /** For Advanced search (Usage fields): everyone's level and the day each last opened the app, read fresh. Administrators and Pastors only. */
  function forSearch() {
    var done = function (list) {
      var people = S.list('people'), last = {};
      (list || []).forEach(function (r) { if (r && r.id && r.lastSeen) last[r.id] = String(r.lastSeen).slice(0, 10); });
      return { levels: Usage.levels(people, list || [], H.today()), last: last };
    };
    if (!allowed()) return Promise.reject(new Error('not allowed'));
    if (!S.isLive()) return Promise.resolve(done(records(false)));
    return S.usageAll().then(function (list) { if (!list) throw new Error('no usage'); live.list = list; live.at = Date.now(); memo = { v: null, out: null }; return done(list); });
  }
  /** How many people are still on an older version, from the figures this device already holds (never fetched for this); null: none held. */
  function olderHeld() {
    if (!allowed() || (S.isLive() && !live.list)) return null;
    return Usage.versions(records(false), ChurchHubVersion.version).reduce(function (n, v) { return n + (v.latest ? 0 : v.n); }, 0);
  }
  window.UsageUI = { meter: personMeter, forSearch: forSearch, olderHeld: olderHeld };
  H.register({
    id: 'usage', name: 'Usage', desc: 'Who uses Church & Trellis, how often and what for', icon: ICON, tint: '#0F766E', roles: ['admin', 'pastor'],
    stat: function () { var a = data().sum.adoption.partners; return a.total ? T('{n}% of Church Partners are on the app', { n: a.pct }) : T(this.desc); },
    render: render,
    // Searching the list redraws only the list, so the box keeps its place while typing
    after: function () {
      var q = document.getElementById('u-notq'); if (!q) return;
      q.addEventListener('input', H.pause(function () { var n = document.getElementById('u-notq'), l = document.getElementById('u-notlist'); if (!n || !l) return; notQ = n.value; l.innerHTML = notOnList(); }, 250));
    },
    // Each person's own app notes which parts they open (js/usage-record.js) – everyone, not only those who may see this page
    signedIn: function (u) { if (window.UsageRecord) UsageRecord.start(u); },
    actions: {
      version: function (el) { if (!allowed()) return; verView = verView === el.dataset.v ? '' : el.dataset.v; verSkip = {}; H.render(); },
      vold: function () { if (!allowed()) return; verView = verView === '*old' ? '' : '*old'; verSkip = {}; H.render(); },
      dbday: function (el) { if (!allowed()) return; UsageDatabase.pick(el.dataset.v); H.render(); },
      vclose: function () { verView = ''; verSkip = {}; H.render(); },
      pick: function (el) { if (el.checked) delete verSkip[el.dataset.id]; else verSkip[el.dataset.id] = true; var d = data(), pn = document.getElementById('u-vpanel'); if (pn && d) { var t = document.createElement('div'); t.innerHTML = whoPanel(d.who); if (t.firstChild) pn.replaceWith(t.firstChild); } },
      who: function (el) { whoView = el.dataset.v; if (whoView === 'names' && S.audit) S.audit('Looked at the names on Usage', 'people'); H.render(); }, refresh: function () { memo = { v: null, out: null }; if (S.isLive()) fetch(true); else H.render(); } }
  });
})();
