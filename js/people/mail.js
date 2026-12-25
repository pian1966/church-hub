/* Church & Trellis – People: Email a group (Administrators and Pastors) and Email volunteers (Roster coordinators).
 *
 * #/people/mail is Write, #/people/mail/sent is Sent. Email to groups is switched off until the stop link has been
 * tried on the live database: the Store holds back `mailQueue`, and everything here shows only while it exists (on()).
 *
 * This file never works out who gets an email: every number and name comes from Store.mailWho, and sending is
 * Store.mailQueue (the church office) or Store.mailOwn (a Roster coordinator). It never writes mailOut or mailRoll. */
(function (P) {
  'use strict';
  var H = Hub, esc = H.esc, S = Store, T = I18n.t, TN = I18n.tn;
  var TX = function (s) { return s; };   // a text kept in a list, translated where it is shown (the language test checks it)
  // group names that come from the rules (MailOut.groups) and not from the church: translated where shown
  var BUILTIN = [TX('Church Partners'), TX('Everyone who comes (adults)'), TX('Staff'), TX('Everyone who serves')];
  // the kinds with many groups behind one chip: [kind, label, the app that must be on]
  var MANY = [['volunteers', TX('Volunteers'), 'rosters'], ['care', TX('Care Groups'), 'care'], ['life', TX('Midweek Groups'), 'life'], ['leaders', TX('Leadership'), 'leaders'],
    ['group', TX('Message groups'), 'messages'], ['custom', TX('Church groups'), 'customgroups'], ['saved', TX('Saved searches'), '']];
  var WHY = [['consent', TX('Did not agree to email')], ['address', TX('No working email address')], ['bounced', TX('Email came back')], ['minor', TX('Under 18')], ['gone', TX('Died or left')]];
  // Check this one: why a Roster coordinator's send is worth a look (MailOut.askOk; 'many' is the count)
  var CHECK = { group: TX('A Roster coordinator may only email people who serve.'), who: TX('It was sent by someone who is not a Roster coordinator now.'),
    text: TX('The subject or the message is missing or too long.'), file: TX('The attachment is too big.'), many: TX('It goes to more people than serve there now.') };

  var APP_WEEKLY = 'Weekly Church Notices (in Church & Trellis)';   // the choice for a Message (js/people/core.js RECEIVE)
  var NOTICE_MAX = 6000, NOTICE_KEEP = 8, FOLLOW_DAYS = 14;
  var GROUP_MESSAGES = ['care', 'life', 'group', 'leaders', 'staff', 'partners', 'people'];
  var draft = fresh(), week = freshWeek(), owner = '', loaded = false, asked = false, failedLoad = false, sending = false;
  function freshWeek() { return { items: null, err: '', unsure: false }; }
  function fresh() { return { group: null, parents: false, subject: '', text: '', file: null, again: null, kind: 'group', open: '', dept: '', why: '', err: '', unsure: false }; }

  /* ---------- who may ---------- */
  function on() { return !!(window.MailOut && S.mailQueue); }
  function who() { return { manager: H.can('*') || H.can('people.edit'), rosters: H.can('rosters.manage') }; }
  function may() { return on() && !!H.user() && !S.preview() && MailOut.maySend(who()); }
  function office() { return who().manager; }
  function title() { return office() ? T('Email a group') : T('Email volunteers'); }
  /** Someone else signed in on this device, or the role changed: nothing of the last one's email is kept. */
  function sync() {
    var u = H.user(), key = u ? u.id + '|' + (office() ? 'o' : 'r') : '';
    if (key !== owner) { owner = key; draft = fresh(); week = freshWeek(); loaded = asked = failedLoad = sending = false; }
  }

  function settings() { return S.settings() || {}; }
  function noOfficeAddress() { return !MailOut.address(settings().emailOffice); }
  /** H.busy gives back what the saving gives, not what the work does: this gives back what the work does. */
  function busy(msg, work) { var out; return H.busy(msg, function () { return work().then(function (v) { out = v; }); }).then(function () { return out; }); }
  var WAITS_HERS = TX('This email is waiting. The church office has no email address in Settings yet, and it gets a copy of every email you send. Ask an Administrator to fill it in.');
  var WAITS_OFFICE = TX('1 email by a Roster coordinator is waiting for the church office’s email address. Fill it in under Settings → Templates → Church email address.');
  function waitingForAddress(s) { return MailOut.hers(s) && s.status === 'waiting' && noOfficeAddress(); }
  function sends() { return S.list('mailOut').slice().sort(function (a, b) { return String(b.createdAt || '').localeCompare(String(a.createdAt || '')); }); }

  /* ---------- the groups ---------- */
  function data() {
    var d = S.mailData();
    if (office()) d.saved = P.savedSearches ? P.savedSearches() : [];
    return d;
  }
  function groups() { return P.memo('mailGroups|' + (office() ? 'o' : 'r'), function () { return MailOut.groups(data(), who()); }); }
  function gname(name) { return !name ? T('People chosen one by one') : BUILTIN.indexOf(name) >= 0 ? T(name) : name; }
  /** The group as Store.mailWho and Store.mailQueue take it. A saved search is run again each time. */
  function chosen() {
    var g = draft.group; if (!g) return null;
    if (g.kind === 'ids') return g;
    var now = groups().filter(function (x) { return x.kind === g.kind && x.id === g.id; })[0];
    if (!now) return null;
    return g.kind === 'saved' ? { kind: 'saved', id: now.id, name: now.name, ids: (data().saved.filter(function (x) { return x.id === g.id; })[0] || {}).ids || [] } : now;
  }
  function counted(parents) { var g = chosen(); return g ? S.mailWho(g, { parents: !!parents, kind: draft.kind }) : null; }
  function people(to) { return to.reduce(function (n, x) { return n + 1 + (x.also || []).length; }, 0); }

  function chip(label, act, attrs, isOn, own) {
    return '<button type="button" class="pchip' + (isOn ? ' on' : '') + '" data-act="people:' + act + '"' + attrs + ' aria-pressed="' + !!isOn + '"' + (own ? ' data-own-words' : '') + '>' + label + '</button>';
  }
  function pickChip(g, label) {
    var sel = draft.group && draft.group.kind === g.kind && draft.group.id === g.id;
    return chip(label !== undefined ? label : g.own ? esc(g.name) : esc(T(g.name)), 'mailpick', ' data-k="' + esc(g.kind) + '" data-id="' + esc(g.id) + '"', sel, g.own);
  }
  function openChip(key, label, isOn) {
    var open = draft.open === key;
    return '<button type="button" class="pchip em-more' + (isOn ? ' on' : '') + '" data-act="people:mailopen" data-k="' + key + '" aria-expanded="' + open + '">' + label + ' <span aria-hidden="true">' + (open ? '▴' : '▾') + '</span></button>';
  }
  var row = function (chips, label) { return chips.length ? '<div class="pchips" role="group" aria-label="' + esc(label) + '">' + chips.join('') + '</div>' : ''; };
  function volunteerRows(all) {
    var of = function (kind) { return all.filter(function (g) { return g.kind === kind; }); };
    var serving = of('serving'), depts = of('department');
    var first = serving.map(function (g) { return pickChip(g); }).concat(depts.map(function (g) { return pickChip(g); }));
    var dept = depts.filter(function (g) { return g.id === draft.dept; })[0], second = '';
    if (dept) {
      var d = data(), teamOf = {};
      (d.positions || []).forEach(function (p) { teamOf['position|' + p.id] = p.teamId; });
      (d.groups || []).forEach(function (t) { teamOf['team|' + t.id] = t.teamId; });
      second = row(of('position').concat(of('team')).filter(function (g) { return teamOf[g.kind + '|' + g.id] === dept.id; }).map(function (g) { return pickChip(g); }), dept.name);
    }
    return row(first, T('Volunteers')) + second;
  }
  function chips() {
    var all = groups();
    if (!office()) return volunteerRows(all);
    var html = all.filter(function (g) { return g.kind === 'partners' || g.kind === 'everyone' || g.kind === 'staff'; }).map(function (g) { return pickChip(g); });
    var under = '';
    MANY.forEach(function (m) {
      var vol = m[0] === 'volunteers';
      if (m[2] && !H.isOn(m[2])) return;
      var mine = all.filter(function (g) { return vol ? MailOut.VOLUNTEER_KINDS.indexOf(g.kind) >= 0 : g.kind === m[0]; });
      if (!mine.length) return;
      var sel = !!draft.group && mine.some(function (g) { return g.kind === draft.group.kind && g.id === draft.group.id; });
      html.push(openChip(m[0], T(m[1]), sel));
      if (draft.open === m[0]) under = vol ? volunteerRows(all) : row(mine.map(function (g) { return pickChip(g); }), T(m[1]));
    });
    if (draft.group && draft.group.kind === 'ids') html.unshift(chip(esc(T('{n} people you chose', { n: draft.group.ids.length })), 'mailpick', ' data-k="ids" data-id=""', true));
    return row(html, T('Who gets it')) + under;
  }

  /* ---------- who will get it ---------- */
  function nameList(ids) {
    return '<ul class="em-names">' + ids.map(function (id) { return S.get('people', id); }).filter(Boolean).sort(H.byName).map(function (p) {
      return '<li><a href="#/people/p/' + esc(p.id) + '">' + esc(H.name(p)) + '</a></li>';
    }).join('') + '</ul>';
  }
  function officeCounts(w) {
    if (!w) return '<p class="hint">' + T('Choose who gets it.') + '</p>';
    var n = people(w.to), left = 0, out = [];
    WHY.forEach(function (r) {
      var ids = w.out[r[0]] || []; if (!ids.length) return;
      left += ids.length;
      out.push('<button type="button" class="pchip' + (draft.why === r[0] ? ' on' : '') + '" data-act="people:mailwhy" data-k="' + r[0] + '" aria-expanded="' + (draft.why === r[0]) + '">' + T(r[1]) + ' · ' + ids.length + '</button>');
    });
    var minors = draft.parents || (w.out.minor || []).length;
    var html = '<p class="em-count" id="em-count"><b>' + T('{n} will get it', { n: n }) + '</b>' + (left ? ' · ' + T('{n} left out', { n: left }) : '') + '</p>' + row(out, T('Left out'));
    if (draft.why && (w.out[draft.why] || []).length) html += nameList(w.out[draft.why]);
    if (minors) html += row([chip(T('Send to their parents instead'), 'mailparents', '', draft.parents)], T('Under 18'));
    return html;
  }
  function daysSince(at) { return Math.round((Date.parse(H.today()) - Date.parse(String(at).slice(0, 10))) / 864e5); }
  function hersCounts(w) {
    if (!w) return '<p class="hint">' + T('Choose who gets it.') + '</p>';
    return '<p class="em-count" id="em-count"><b>' + TN('{n} person serves here', '{n} people serve here', w.of) + ' · ' + T('{n} will get this email', { n: people(w.to) }) + '</b></p>' +
      '<p class="hint">' + T('Only people who are 18 or older, agreed to email and have a working address get it. For someone under 18, ask the church office: it can email their parents instead.') + '</p>';
  }
  /** A Roster coordinator's list of who may be emailed, as the Store last read it ('' when there is none). */
  function rollAt() { return S.mailWho({ kind: 'serving', id: '' }).rollAt; }

  /* ---------- Write ---------- */
  function rtLabels() { return { bar: T('Formatting'), b: T('Bold'), i: T('Italic'), u: T('Underline'), h: T('Heading'), ul: T('Bulleted list'), ol: T('Numbered list') }; }
  function archived() {
    return office() && H.isOn('archive') ? S.list('archive').filter(function (r) { return r.file && r.file.parts && r.file.size > 0 && r.file.size <= MailOut.FILE_MAX; }) : [];
  }
  function filePart() {
    var f = draft.file;
    return '<div class="field"><span>' + T('Attach a file') + '</span>' +
      (f ? '<div class="em-file"><span data-own-words>' + esc(f.name) + '</span> <span class="muted">' + esc(Archive.sizeText(f.size)) + '</span> <button type="button" class="btn small" data-act="people:mailunfile">' + T('Remove') + '</button></div>'
        : '<input type="file" id="em-file">' + (archived().length ? '<div class="btns"><button type="button" class="btn small" data-act="people:mailarchive">' + T('From the Archive') + '</button></div>' : '') +
          '<small class="muted">' + T('One file, 3 MB at most.') + '</small>') +
      '<p id="em-fileerr" class="note bad" hidden></p></div>';
  }
  function writeView() {
    var mine = !office();
    if (mine && !loaded) return '<p class="empty">' + (failedLoad ? T('That didn’t work. Please try again.') : T('Loading…')) + '</p>';
    if (mine && !rollAt()) return '<div class="panel"><p class="empty">' + T('An Administrator or a Pastor needs to open Church & Trellis once before you can email the people who serve.') + '</p></div>';
    var w = counted(draft.parents), n = w ? people(w.to) : 0, offline = S.offline() || S.quotaView();
    var html = '';
    if (draft.again) html += '<p class="note info">' + T('This goes only to those the last one did not reach.') + (draft.again.file ? ' ' + T('Attach the file again.') : '') + '</p>';
    html += '<section class="panel"><h2>' + T('Who gets it') + '</h2>' + chips() + (mine ? hersCounts(w) : officeCounts(w)) +
      (mine && daysSince(rollAt()) > 7 ? '<p class="note warn">' + esc(T('The list of who may be emailed was last brought up to date on {date}. Someone who agreed since then is missed until an Administrator or a Pastor opens Church & Trellis.', { date: H.fmt(String(rollAt()).slice(0, 10), true) })) + '</p>' : '') +
      '</section>';
    html += '<section class="panel"><label class="field req">' + T('Subject') + '<input id="em-subject" maxlength="' + MailOut.SUBJECT_MAX + '" value="' + esc(draft.subject) + '"></label>' +
      '<div class="field req"><label for="em-text">' + T('Message') + '</label>' + RichText.tools('em-text', rtLabels()) +
      '<textarea id="em-text" rows="10" maxlength="' + MailOut.TEXT_MAX + '">' + esc(draft.text) + '</textarea>' +
      '<small class="muted">' + T('{firstName} becomes each person’s first name.', { firstName: '{firstName}' }) + '</small></div>' + filePart() + '</section>';
    if (mine && noOfficeAddress()) html += '<p class="note warn">' + T(WAITS_HERS) + '</p>';
    if (offline) html += '<p class="note warn" id="em-offline">' + T('You are offline. You can write, and send when you are online again.') + '</p>';
    if (draft.err) html += '<p class="note bad" id="em-err" role="alert">' + T(draft.err) + '</p>';
    html += '<div class="btns em-send">' + (draft.unsure ? '<a class="btn primary" href="#/people/mail/sent">' + T('Look under Sent') + '</a>'
      : '<button type="button" class="btn primary" data-act="people:mailsend"' + (!n || offline || sending ? ' disabled' : '') + '>' + (w ? TN('Send to {n} person', 'Send to {n} people', n) : T('Send')) + '</button>') +
      '<button type="button" class="btn" data-act="people:mailpreview">' + T('Preview') + '</button></div>';
    return html;
  }

  /* ---------- Sent ---------- */
  function failed(s) { return (s.fail || []).filter(function (x) { return x && x.charAt(0) !== '!'; }); }
  function mark(s, m) { return (s.fail || []).indexOf(m) >= 0; }
  function local(at) {
    var d = new Date(at); if (isNaN(d)) return '';
    var two = function (n) { return (n < 10 ? '0' : '') + n; };
    return H.fmt(d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()), true) + ' ' + two(d.getHours()) + ':' + two(d.getMinutes());
  }
  function sofar(s) { return T('{sent} of {n} sent', { sent: s.sent || 0, n: s.n }); }
  function state(s) {
    var p = function (text, cls) { return '<p class="' + (cls ? 'note ' + cls : 'em-state') + '">' + text + '</p>'; };
    if (s.status === 'asked') return p(T('Being put together'));
    if (s.status === 'waiting') {
      if (waitingForAddress(s)) return p(T(office() ? WAITS_OFFICE : WAITS_HERS), 'warn');
      return p(office() ? T('Waiting for the robot – usually within a few hours') : T('Waiting for the robot'));
    }
    if (s.status === 'sending') {
      var html = p(sofar(s));
      if (MailOut.rests(s)) html += p(failed(s).length >= 5 ? T('Gmail is turning this one away. The robot tries again later. You can stop it.') : T('Gmail stopped the robot part of the way. It carries on with its next run.'), 'warn');
      return html;
    }
    if (s.status === 'done') return p(T('Done'));
    if (mark(s, '!file')) return p(T('Not sent: its file could not be used'), 'bad');
    if (mark(s, '!away')) return p(T('Stopped: Gmail did not accept this email. Often it is the attachment, or a link in the text. Write it again without it.'), 'bad') + p(sofar(s)) +
      (office() ? '' : p(T('The church office can send it to those who are left.')));
    return p(T('Stopped') + (s.sent ? ' · ' + sofar(s) : ''));
  }
  function checkWhy(s) {
    if (!office() || !MailOut.hers(s)) return '';
    if (!S.list('skills').length || !S.list('positions').length || !S.list('teams').length) return '';   // not all here yet
    var d = data(), r = MailOut.askOk(s, d);
    if (!r.ok) return r.why === 'gone' ? '' : r.why;
    return s.n > S.mailWho(s.group || {}).of ? 'many' : '';
  }
  function refused(s) {
    var list = failed(s); if (!list.length) return '';
    var items = list.map(function (x) {
      var maybe = x.charAt(0) === '?', id = maybe ? x.slice(1) : x, p = S.get('people', id);
      return '<li><span>' + esc(p ? H.name(p) : T('Someone')) + '</span>' + (maybe ? ' <span class="muted">' + T('may not have received it') + '</span>' : '') +
        (p && office() ? ' <a href="#/people/p/' + esc(id) + '">' + T('Open their page') + '</a>' : '') + '</li>';
    });
    return '<details class="em-failed" id="em-failed-' + esc(s.id) + '"><summary>' + TN('{n} email was not sent', '{n} emails were not sent', list.length) + '</summary><ul class="em-names">' + items.join('') + '</ul></details>';
  }
  function againOk(s) { return office() && (s.status === 'done' || s.status === 'stopped') && !!(failed(s).length || (mark(s, '!away') && !s.tidied)); }
  function card(s) {
    var mine = !office(), hers = MailOut.hers(s), g = s.group || {}, why = checkWhy(s), going = s.status === 'asked' || s.status === 'waiting' || s.status === 'sending';
    return '<article class="panel em-card" data-id="' + esc(s.id) + '">' +
      '<div class="em-head"><h2 data-own-words>' + esc(s.subject) + '</h2>' +
      (going ? H.menu(T('More'), ['<button type="button" class="btn ghost" data-act="people:mailstop" data-id="' + esc(s.id) + '">' + T('Stop sending') + '</button>'], 'row-menu keep') : '') + '</div>' +
      '<p class="muted em-meta">' + esc(gname(g.name)) + (mine ? '' : ' · ' + esc(s.byName || (S.get('people', s.by) ? H.name(S.get('people', s.by)) : ''))) + ' · ' + esc(local(s.createdAt)) + '</p>' +
      (mine ? '<p>' + T('{of} serve here · {n} will get it', { of: s.of, n: s.n }) + '</p>'
        : '<p>' + (hers ? T('{n} people · {of} serve there', { n: s.n, of: s.of }) : TN('{n} person', '{n} people', s.n)) + '</p>') +
      (why ? '<p class="em-check"><span class="tag warn">' + T('Check this one') + '</span> ' + T(CHECK[why]) + '</p>' : '') +
      state(s) + refused(s) +
      (againOk(s) ? '<div class="btns"><button type="button" class="btn small" data-act="people:mailagain" data-id="' + esc(s.id) + '">' + T('Send to these again') + '</button></div>' : '') +
      '</article>';
  }
  function sentView() {
    if (!loaded) return '<p class="empty">' + (failedLoad ? T('That didn’t work. Please try again.') : T('Loading…')) + '</p>';
    var list = sends();
    if (!list.length) return '<div class="panel"><p class="empty">' + (office() ? T('No emails to a group yet.') : T('You haven’t emailed the people who serve yet.')) + '</p><div class="btns"><a class="btn primary" href="#/people/mail">' + T('Write an email') + '</a></div></div>';
    return list.map(card).join('');
  }

  /* ---------- This week's notices: an email to those who chose email, a Message to those who chose the app, and Archives ---------- */
  function maySendNotices() { return office() && (H.can('*') || H.can('settings.manage')); }
  function sentNotices() { return settings().notices || []; }
  /** The template, with last week's words under each heading that is still there. */
  function weekNow() {
    var t = P.templateOf('notices');
    if (!week.items) {
      var last = ((sentNotices()[0] || {}).items) || [];
      week.items = {};
      t.headings.forEach(function (h) { var x = last.filter(function (i) { return i.heading === h; })[0]; week.items[h] = x ? x.text : ''; });
    }
    return t;
  }
  function weekItems(t) { return t.headings.map(function (h) { return { heading: h, text: String(week.items[h] || '').trim() }; }).filter(function (i) { return i.text; }); }
  /** The notices as one email: the title, and the words with the headings that have something under them. */
  function composed() {
    var t = weekNow(), day = H.fmt(H.today(), true).replace(/^\S+ /, '');
    var parts = [t.above].concat(weekItems(t).map(function (i) { return '## ' + i.heading + '\n' + i.text; }), [t.below]);
    return { title: String(t.title).split('{date}').join(day).trim(), text: parts.map(function (x) { return String(x || '').trim(); }).filter(Boolean).join('\n\n') };
  }
  /** For Archives and Messages, where nobody's name is filled in. */
  function unnamed(s) { return String(s).split('{firstName}').join(T('friends')); }
  function emailWeekly() { return S.mailWho({ kind: 'everyone', id: '' }, { kind: 'weekly' }); }
  /** Who gets the notices as a Message: those who chose it and can sign in. */
  function appWeekly() {
    if (!H.isOn('messages')) return [];
    return S.find('people', function (p) {
      return living(p) && p.familyRole !== 'child' && !!p.appRole && p.appRole !== 'none' && (!!p.email || !!p.appFirstSeen) && P.hasConsent(p.id, APP_WEEKLY);
    }).map(function (p) { return p.id; });
  }
  function noticesView() {
    var t = weekNow(), offline = S.offline() || S.quotaView(), w = emailWeekly(), last = sentNotices()[0];
    var html = '';
    if (last && last.date === H.today()) html += '<p class="note warn">' + T('Notices were already sent today.') + '</p>';
    html += '<section class="panel"><h2 data-own-words>' + esc(composed().title) + '</h2>' + (t.above ? '<div class="rich" data-own-words>' + RichText.html(t.above) + '</div>' : '') +
      t.headings.map(function (h, i) {
        return '<div class="field em-item"><label for="em-item' + i + '" data-own-words>' + esc(h) + '</label><textarea id="em-item' + i + '" data-h="' + esc(h) + '" rows="4" maxlength="' + NOTICE_MAX + '">' + esc(week.items[h] || '') + '</textarea>' +
          (week.items[h] ? '<div class="btns"><button type="button" class="btn small" data-act="people:mailclear" data-i="' + i + '">' + T('Clear') + '</button></div>' : '') + '</div>';
      }).join('') +
      (t.below ? '<div class="rich" data-own-words>' + RichText.html(t.below) + '</div>' : '') +
      '<p class="hint"><a href="#/settings/emails">' + T('Change the title, headings or standing words') + '</a></p></section>';
    html += '<p class="em-count" id="em-count">' + T('{n} get them by email, {m} as a Message.', { n: people(w.to), m: appWeekly().length }) + '</p>';
    if (offline) html += '<p class="note warn" id="em-offline">' + T('You are offline. You can write, and send when you are online again.') + '</p>';
    if (week.err) html += '<p class="note bad" id="em-err" role="alert">' + esc(week.err) + '</p>';
    return html + '<div class="btns em-send">' + (week.unsure ? '<a class="btn primary" href="#/people/mail/sent">' + T('Look under Sent') + '</a>'
      : '<button type="button" class="btn primary" data-act="people:mailweek"' + (offline || sending ? ' disabled' : '') + '>' + T('Send this week’s notices') + '</button>') +
      '<button type="button" class="btn" data-act="people:mailweekpreview">' + T('Preview') + '</button></div>';
  }
  /** The Message's words: plain, and when too long for a Message the beginning, with where the rest is. */
  function messageBody(text) {
    var body = unnamed(MailOut.plain(text));
    if (body.length <= Msg.MAX_BODY) return body;
    var more = '\n\n' + T('The whole notices are under Library → Archives.');
    return body.slice(0, Msg.MAX_BODY - more.length - 1).replace(/\s+\S*$/, '') + '…' + more;
  }
  /** Why they can't be sent yet, '' when they can. */
  function weekProblem() {
    var t = weekNow(), c = composed();
    if (!weekItems(t).length) return T('Write something under at least one heading.');
    if (c.text.length > NOTICE_MAX) return T('These notices are too long: {n} letters, and {max} at most.', { n: c.text.length, max: NOTICE_MAX });
    if (appWeekly().length && !H.isOn('archive') && unnamed(MailOut.plain(c.text)).length > Msg.MAX_BODY) return T('These notices are too long to go as a Message: {max} letters at most.', { max: Msg.MAX_BODY });
    return '';
  }
  function weekAsk() {
    if (!may() || !maySendNotices() || sending) return;
    week.err = weekProblem();
    if (week.err) return H.render();
    var n = people(emailWeekly().to), m = appWeekly().length, c = composed();
    confirmSend('<p id="em-plan">' + T('{n} get them by email, {m} as a Message.', { n: n, m: m }) + ' ' + T('They are also kept under Library → Archives.') + '</p>' +
      (m && unnamed(MailOut.plain(c.text)).length > Msg.MAX_BODY ? '<p class="note warn">' + T('They are long, so the Message holds the beginning and says where to read the rest.') + '</p>' : ''), 'mailweekgo');
  }
  function weekSend() {
    H.closeModal();
    if (!may() || !maySendNotices() || sending || S.offline() || weekProblem()) return;
    var me = week, c = composed(), items = weekItems(weekNow()), app = appWeekly(), n = people(emailWeekly().to), u = H.user();
    sending = true;
    var email = n ? S.mailQueue({ kind: 'weekly', subject: c.title, text: c.text, lang: I18n.get(), group: { kind: 'everyone', id: '', name: 'Everyone who comes (adults)' } }, null, []) : Promise.resolve();
    busy(null, function () { return email; }).then(function () {
      if (me !== week) return;
      var entry = { date: H.today(), title: unnamed(c.title), text: unnamed(c.text), items: items };
      // only the newest keeps its words heading by heading, for next week's page
      var kept = [entry].concat(sentNotices().filter(function (x) { return x.date !== entry.date; }).map(function (x) { return { date: x.date, title: x.title, text: x.text }; })).slice(0, NOTICE_KEEP);
      var saved = S.setSettings({ notices: kept }, 'Sent the weekly notices (' + n + ' by email, ' + app.length + ' as a Message)');
      if (app.length) {
        var m = Msg.make({ kind: 'people', groupId: '', name: '' }, unnamed(c.title), messageBody(c.text), S.get('people', u.id) || u, { people: S.list('people') }, app);
        if (!m.error) S.put('messages', m, 'Sent the weekly notices as a Message (' + m.to.length + ')');
      }
      return saved.then(function () {
        sending = false; week = freshWeek(); H.toast(T('This week’s notices are sent.'));
        if (n) H.go('people/mail/sent'); else H.render();
      }, function () {
        sending = false; week.err = T('The notices went out, but they could not be saved under Archives.'); H.render();
      });
    }).catch(function (e) {
      sending = false; if (me !== week) return;
      week.err = T((e && e.code && e.message) || TX('This email wasn’t sent. Please try again.'));
      week.unsure = !!e && e.code === 'unsure';
      H.render();
    });
  }

  /* ---------- Follow up a message: an email to those who have not opened it ---------- */
  function followList() {
    var u = H.user(), since = Date.now() - FOLLOW_DAYS * 864e5;
    return Msg.sent(S.list('messages'), u.id).filter(function (m) {
      return GROUP_MESSAGES.indexOf(m.kind) >= 0 && Msg.arrived(m, '', Date.now()) && Remind.msOf(m.createdAt) >= since &&
        (m.to || []).filter(function (x) { return x !== m.fromId; }).length > (m.kind === 'people' ? 1 : 0);
    });
  }
  function subjectOf(m) { return (m.title || MailOut.plain(m.body).split('\n')[0]).slice(0, MailOut.SUBJECT_MAX); }
  function followView() {
    var list = followList();
    var lead = '<p class="hint">' + T('Messages you sent to a group in the last 14 days. People who can’t sign in yet count as not having opened it.') + '</p>';
    if (!list.length) return lead + '<div class="panel"><p class="empty">' + T('No group messages in the last 14 days.') + '</p></div>';
    return lead + list.map(function (m) {
      var left = MailOut.notOpened(m).length, of = Msg.seen(m).of;
      return '<article class="panel em-card" data-id="' + esc(m.id) + '"><div class="em-head"><h2 data-own-words>' + esc(subjectOf(m)) + '</h2></div>' +
        '<p class="muted em-meta">' + esc(gname(m.audience)) + ' · ' + esc(local(Remind.msOf(m.createdAt))) + '</p>' +
        '<p>' + T('{n} of {of} have not opened it', { n: left, of: of }) + '</p>' +
        (left ? '<div class="btns"><button type="button" class="btn small" data-act="people:mailfollow" data-id="' + esc(m.id) + '">' + T('Email them') + '</button></div>' : '') + '</article>';
    }).join('');
  }
  function follow(id) {
    if (!may() || !office()) return;
    var m = followList().filter(function (x) { return x.id === id; })[0]; if (!m) return;
    var ids = MailOut.notOpened(m); if (!ids.length) return;
    draft = fresh();
    draft.group = { kind: 'ids', id: '', name: m.audience || '', ids: ids };
    draft.subject = subjectOf(m); draft.text = m.body || ''; draft.kind = 'followup';
    H.go('people/mail');
  }

  function renderMail(tab) {
    sync();
    if (!may()) return '<div class="page-head"><div><h1>' + T('Email a group') + '</h1></div></div><p class="empty">' + T('This page is for Administrators, Pastors and Roster coordinators.') + '</p>';
    var sent = tab === 'sent', views = [['', T('Write'), writeView]];
    if (maySendNotices()) views.push(['notices', T('This week’s notices'), noticesView]);
    if (office() && H.isOn('messages')) views.push(['follow', T('Follow up a message'), followView]);
    views.push(['sent', T('Sent'), sentView]);
    var view = views.filter(function (v) { return v[0] === (tab || ''); })[0] || views[0];
    if (sent && draft.unsure) { draft.unsure = false; draft.err = ''; }   // they have looked: sending again is their own choice
    if (sent && week.unsure) { week.unsure = false; week.err = ''; }
    return '<div class="page-head"><div><h1>' + title() + '</h1><p class="lead">' + (office() ? T('One email to each person in a group who agreed to email.') : T('One email to each person who serves and agreed to email.')) + '</p></div></div>' +
      '<nav class="seg em-tabs" aria-label="' + esc(title()) + '">' + views.map(function (v) {
        return '<a href="#/people/mail' + (v[0] ? '/' + v[0] : '') + '"' + (v === view ? ' class="on"' : '') + '>' + v[1] + '</a>';
      }).join('') + '</nav>' +
      '<div id="em-page">' + view[2]() + '</div>';
  }

  /* ---------- loading and the boxes ---------- */
  function onPage() { return String(location.hash).indexOf('#/people/mail') === 0; }
  /** Draw again, keeping the box being typed in. */
  function redraw() {
    if (!onPage() || document.querySelector('#modal > *')) return;
    var a = document.activeElement, id = a && a.id, from = a && a.selectionStart, to = a && a.selectionEnd;
    H.render();
    var b = id && document.getElementById(id);
    if (b) { b.focus(); try { b.setSelectionRange(from, to); } catch (e) { /* not a box for words */ } }
  }
  /** Once a visit: the sends (and, for a Roster coordinator, who may be emailed), then the tidying. */
  function load() {
    if (asked || !may()) return;
    asked = true;
    var me = owner;
    S.need('mailOut').then(function () {
      if (me !== owner) return;
      loaded = true; failedLoad = false; redraw();
      return S.mailTidy();
    }).catch(function (e) { if (me !== owner) return; console.warn('Email to a group', e && (e.code || e.message)); failedLoad = !loaded; redraw(); });
  }
  if (typeof window !== 'undefined') window.addEventListener('hashchange', function () { if (!onPage()) asked = false; });
  function after() {
    if (!onPage() || !may()) return;
    var s = document.getElementById('em-subject'), t = document.getElementById('em-text'), f = document.getElementById('em-file');
    if (s) s.addEventListener('input', function () { draft.subject = s.value; });
    if (t) t.addEventListener('input', function () { draft.text = t.value; });
    if (f) f.addEventListener('change', function () { if (f.files[0]) take(f.files[0]); });
    [].forEach.call(document.querySelectorAll('.em-item textarea'), function (box) { box.addEventListener('input', function () { week.items[box.dataset.h] = box.value; }); });
    load();
  }

  /* ---------- the attachment ---------- */
  function fileError(msg) { var p = document.getElementById('em-fileerr'); if (p) { p.textContent = msg; p.hidden = false; } }
  function take(file) {
    var f = document.getElementById('em-file');
    if (!file.size || file.size > MailOut.FILE_MAX) { if (f) f.value = ''; return fileError(file.size ? T('This file is too big. It may be 3 MB at most.') : T('That file couldn’t be read.')); }
    var r = new FileReader(), me = draft;
    r.onload = function () {
      if (draft !== me) return;
      var url = String(r.result), at = url.indexOf(',');
      draft.file = { name: file.name, type: file.type || 'application/octet-stream', size: file.size, b64: url.slice(at + 1) };
      redraw();
    };
    r.onerror = function () { fileError(T('That file couldn’t be read.')); };
    r.readAsDataURL(file);
  }
  function fromArchive() {
    H.modal(H.dialogHead(T('From the Archive'), T('A copy goes with the email.')) + '<div class="dlg-body"><div class="em-pick">' + archived().map(function (r) {
      return '<button type="button" class="btn ghost" data-own-words data-act="people:mailcopy" data-id="' + esc(r.id) + '">' + esc(r.title || r.file.name) + ' <span class="muted">' + esc(Archive.sizeText(r.file.size)) + '</span></button>';
    }).join('') + '</div></div>', T('From the Archive'));
  }
  function copyFrom(id) {
    var r = archived().filter(function (x) { return x.id === id; })[0], me = draft; H.closeModal(); if (!r) return;
    busy(T('Fetching the file…'), function () { return S.loadFile(r.id, r.file.parts); }).then(function (parts) {
      if (draft !== me) return;
      var b64 = Archive.join(parts);
      draft.file = { name: r.file.name || r.title, type: r.file.type || 'application/octet-stream', size: r.file.size, b64: b64 };
      if (r.access !== 'all' && r.access !== 'church') S.audit('Attached an Archive record to an email: “' + r.title + '”', 'archive/' + r.id);
      redraw();
    }, function () { H.toast(T('Couldn’t fetch the file. Please try again.'), true); });
  }

  /* ---------- preview and send ---------- */
  function church() { return { name: settings().churchName, email: settings().emailOffice }; }
  /** The email's last lines, in the sender's language and then English, with a place where each person's own stop link will stand. */
  function lastLines(send) {
    var one = function (words, mark) {
      var parts = MailOut.lastLines(send, words, church(), {});
      parts[1][1] = mark;
      return parts.map(function (f) { return '<p>' + f.map(esc).join('<br>') + '</p>'; }).join('');
    };
    var place = TX('[Stop these emails – each person gets their own link here]'), theirs = one(function (s, v) { return T(s, v); }, T(place)),
      english = one(null, place);
    return theirs === english ? theirs : theirs + '<hr>' + english;
  }
  function preview() { showPreview({ kind: draft.kind, subject: draft.subject, text: draft.text }, draft.file); }
  function showPreview(send, file) {
    var u = H.user(), first = u.preferredName || u.firstName || T('friend');
    H.modal(H.dialogHead(T('Preview'), T('As you would receive it.')) + '<div class="dlg-body em-preview" data-own-words>' +
      '<p><b>' + esc(send.subject.split('{firstName}').join(first)) + '</b></p>' +
      '<div class="em-body">' + RichText.html(send.text).split('{firstName}').join(esc(first)) + '</div>' +
      (file ? '<p class="em-file">📎 ' + esc(file.name) + '</p>' : '') +
      '<div class="em-last">' + lastLines(send) + '</div></div>' +
      '<div class="dlg-foot"><button type="button" class="btn" data-act="hub:close">' + T('Close') + '</button></div>', T('Preview'), true);
  }
  /** How many emails still wait ahead of this one: what is left in the lists, not what each send was for. */
  function ahead() {
    var open = MailOut.open(S.list('mailOut'));
    return Promise.all(open.map(function (s) { return S.mailLeft(s.id).then(function (l) { return l.length; }, function () { return 0; }); }))
      .then(function (ns) { return ns.reduce(function (a, b) { return a + b; }, 0); });
  }
  function confirmSend(text, go) {
    H.modal(H.dialogHead(T('Send this email?')) + '<div class="dlg-body">' + text + '</div>' +
      '<div class="dlg-foot"><button type="button" class="btn" data-act="hub:close">' + T('Cancel') + '</button><button type="button" class="btn primary" data-act="people:' + (go || 'mailgo') + '">' + T('Send') + '</button></div>', T('Send this email?'));
  }
  function ask() {
    var w = counted(draft.parents);
    if (!w) return H.toast(T('Choose who gets it.'), true);
    if (!draft.subject.trim() || !draft.text.trim()) { draft.err = TX('Write a subject and a message.'); return H.render(); }
    draft.err = '';
    if (!office()) return confirmSend('<p>' + T('It goes with the robot’s next run, usually within a few hours. The church office gets a copy. Send?') + '</p>' + (noOfficeAddress() ? '<p class="note warn">' + T(WAITS_HERS) + '</p>' : ''));
    var me = draft;
    busy(null, ahead).then(function (waiting) {
      if (draft !== me || !onPage()) return;
      var day = S.mailDay(), cap = MailOut.cap(settings()), plan = MailOut.plan(w.to.length, cap, cap - MailOut.leftToday(day, settings(), H.today()), waiting), parts = [];
      if (plan.today) parts.push(T('{n} today', { n: plan.today }));
      if (plan.tomorrow) parts.push(T('{n} tomorrow', { n: plan.tomorrow }));
      if (plan.after) parts.push(T('{n} on later days', { n: plan.after }));
      confirmSend('<p id="em-plan">' + parts.join(', ') + '. ' + T('Send?') + '</p>');
    });
  }
  function sendNow() {
    H.closeModal();
    var g = chosen(); if (!g || sending) return;
    var me = draft, mine = !office(), f = draft.file, fileParts = f ? Archive.split(f.b64) : [];
    var send = { kind: draft.kind, subject: draft.subject, text: draft.text, lang: I18n.get(), group: { kind: g.kind, id: g.id || '', name: g.name || '' }, file: f ? { name: f.name, type: f.type } : null };
    if (!mine) { send.parents = draft.parents; if (draft.again) send.again = draft.again.id; if (g.ids) send.group.ids = g.ids; }
    sending = true;
    busy(mine ? T('Checking who still wants email…') : null, function () {
      return mine ? S.mailOwn(send, fileParts) : S.mailQueue(send, g.ids || null, fileParts);
    }).then(function () {
      sending = false; if (draft !== me) return;
      draft = fresh(); H.toast(T('Your email is waiting for the robot.')); H.go('people/mail/sent');
    }, function (e) {
      sending = false; if (draft !== me) return;
      draft.err = (e && e.code && e.message) || TX('This email wasn’t sent. Please try again.');   // the Store's words, each with its line in every language
      draft.unsure = !!e && e.code === 'unsure';
      H.render();
    });
  }
  function sendAgain(id) {
    var s = S.get('mailOut', id); if (!s || !againOk(s)) return;
    var told = failed(s).map(function (x) { return x.charAt(0) === '?' ? x.slice(1) : x; });
    busy(null, function () {
      return s.status === 'stopped' && !s.tidied ? S.mailLeft(id) : Promise.resolve([]);
    }).then(function (left) {
      var ids = left.reduce(function (l, e) { return l.concat([e.i], e.also || []); }, told).filter(function (x, i, a) { return !!x && a.indexOf(x) === i; });
      if (!ids.length) return H.toast(T('Nobody is left to send to.'), true);
      draft = fresh();
      draft.group = { kind: 'ids', id: '', name: (s.group || {}).name || '', ids: ids };
      draft.subject = s.subject || ''; draft.text = s.text || ''; draft.kind = s.kind === 'weekly' ? 'weekly' : 'group';
      draft.again = { id: id, file: !!s.file };
      H.go('people/mail');
    }, function (e) { H.toast(T((e && e.message) || TX('That didn’t work. Please try again.')), true); });
  }
  function stopAsk(id) {
    var s = S.get('mailOut', id); if (!s) return;
    H.modal(H.dialogHead(T('Stop sending?')) + '<div class="dlg-body"><p data-own-words>' + esc(s.subject) + '</p><p>' + T('Emails already sent cannot be taken back.') + '</p></div>' +
      '<div class="dlg-foot"><button type="button" class="btn" data-act="hub:close">' + T('Cancel') + '</button><button type="button" class="btn primary" data-act="people:mailstopyes" data-id="' + esc(id) + '">' + T('Stop sending') + '</button></div>', T('Stop sending?'));
  }
  function stop(id) {
    H.closeModal();
    busy(null, function () { return S.mailStop(id); }).then(function (ok) {
      H.toast(ok ? T('Stopped') : T('It had already finished.'), !ok); H.render();
    }, function (e) { H.toast(T((e && e.message) || TX('That didn’t work. Please try again.')), true); });
  }

  /* ---------- the other ways in ---------- */
  /** People's list: a ☰ at the end of the heading's buttons (nothing in that box is a div, so its end is the first of these two). */
  function headLink(html) {
    sync();
    return may() ? html.replace('</div></div>', H.menu(T('More'), ['<a class="btn ghost" data-act="people:mailopenpage" href="#/people/mail">' + title() + '</a>'], 'keep') + '</div></div>') : html;
  }
  /** Advanced search: those ticked, or everyone found. */
  function searchButton() { return may() && office() ? '<button type="button" class="btn small" data-act="people:advmail">' + T('Email these people') + '</button>' : ''; }
  function these(ids) {
    if (!ids.length || !may() || !office()) return;
    sync(); draft = fresh();
    draft.group = { kind: 'ids', id: '', name: '', ids: ids.slice() };
    H.go('people/mail');
  }
  function bounced(p) { return !!p.emailBounced && String(p.emailBounced).trim().toLowerCase() === String(p.email || '').trim().toLowerCase(); }
  function living(p) { return p.active !== false && !P.deceased(p); }
  /** A person's ☰: their email came back, or is working again. */
  function personButton(p) {
    if (!may() || !office() || !p.email || p.familyRole === 'child' || !living(p)) return '';
    var back = bounced(p);
    return H.menu(T('More'), ['<button type="button" class="btn ghost" data-act="people:' + (back ? 'mailworks' : 'mailbounce') + '" data-id="' + esc(p.id) + '">' + (back ? T('Email is working again') : T('Email came back')) + '</button>'], 'keep');
  }
  function setBounced(id, back) {
    var p = S.get('people', id); if (!p || !may() || !office()) return;
    S.put('people', Object.assign({}, p, { emailBounced: back ? String(p.email || '').trim() : '' }));
    S.audit((back ? 'Marked an email address as came back: ' : 'Marked an email address as working again: ') + H.name(p), 'people/' + id);
    H.toast(T('Saved')); H.render();
  }
  function todo() {
    if (!may() || !office()) return [];
    var out = [], back = S.find('people', function (p) { return bounced(p) && living(p); });
    if (back.length) out.push({ text: TN('{n} email address came back', '{n} email addresses came back', back.length), href: '#/people/p/' + back[0].id });
    if (S.list('mailOut').some(waitingForAddress)) out.push({ text: T(WAITS_OFFICE), href: '#/settings/emails' });
    return out;
  }
  /** After sign-in: read the sends only when one could be waiting for the church's address (nothing is read otherwise). */
  function soon() {
    if (!may() || !office() || !noOfficeAddress()) return;
    if (!S.find('people', function (p) { return p.appRole === 'rosters'; }).length) return;
    S.need('mailOut').then(function () { if (S.list('mailOut').some(waitingForAddress) && !onPage()) H.render(); }, function () { /* the To do line waits for the next visit */ });
  }

  Object.assign(P, { mailOn: on, renderMail: renderMail, mailAfter: after, mailLink: headLink, mailSearchButton: searchButton, mailThese: these, mailPersonButton: personButton, mailTodo: todo, mailSoon: soon });
  Object.assign(P.actions, {
    mailopenpage: function () { /* the link itself opens the page */ },
    mailpick: function (el) {
      var k = el.dataset.k, id = el.dataset.id;
      if (k === 'ids') return;
      draft.group = { kind: k, id: id }; draft.why = ''; draft.err = '';
      if (k === 'department') draft.dept = id;
      draft.again = null;
      H.render();
    },
    mailopen: function (el) { draft.open = draft.open === el.dataset.k ? '' : el.dataset.k; H.render(); },
    mailwhy: function (el) { draft.why = draft.why === el.dataset.k ? '' : el.dataset.k; H.render(); },
    mailparents: function () { draft.parents = !draft.parents; draft.why = ''; H.render(); },
    mailunfile: function () { draft.file = null; H.render(); },
    mailarchive: fromArchive,
    mailcopy: function (el) { copyFrom(el.dataset.id); },
    mailpreview: preview,
    mailsend: ask,
    mailgo: sendNow,
    mailweek: weekAsk,
    mailweekgo: weekSend,
    mailweekpreview: function () { var c = composed(); showPreview({ kind: 'weekly', subject: c.title, text: c.text }); },
    mailclear: function (el) { var t = weekNow(); week.items[t.headings[+el.dataset.i]] = ''; H.render(); },
    mailfollow: function (el) { follow(el.dataset.id); },
    mailagain: function (el) { sendAgain(el.dataset.id); },
    mailstop: function (el) { stopAsk(el.dataset.id); },
    mailstopyes: function (el) { stop(el.dataset.id); },
    mailbounce: function (el) { setBounced(el.dataset.id, true); },
    mailworks: function (el) { setBounced(el.dataset.id, false); }
  });
})(PeopleParts);
