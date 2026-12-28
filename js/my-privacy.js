/* Church & Trellis – Me → My information: who looks after people's information at the church, and asking for one's own to be deleted.
 * A request is a detailChanges record (js/people/changes.js) whose id says what it is: 'del_' + the person's id. It holds only
 *   { personId, note, status: waiting|checked, createdAt, updatedAt }
 * waiting – sent; checked – an Administrator logged it under Privacy → Requests ("Received", js/mod-privacy.js).
 * A request deletes nothing by itself: only "Delete their information" on the Privacy page does, and that takes the request with it.
 * Nobody but the person (or someone on their own sign-in) and those who check changes can read it: docs/POPIA.md "Asking to be deleted". */
(function (P) {
  'use strict';
  var H = Hub, esc = H.esc, S = Store, T = I18n.t, MARK = 'del_', WORDS = 500;

  /** Is this detailChanges record a request to be deleted? */
  function is(c) { return String((c || {}).id || '').indexOf(MARK) === 0; }
  function law() { return PrivacyLaw.forChurch(S.settings()); }
  /** The day someone asked, here (the Store writes the time in UTC). Never after today: a phone's clock may be wrong. */
  function dayOf(c) {
    var d = new Date(String((c || {}).createdAt || '').replace(' ', 'T') + 'Z'), today = H.today();
    var day = isNaN(d.getTime()) ? today : LeaveCore.iso(d);
    return day > today ? today : day;
  }
  function dueOf(c) { return LeaveCore.iso(LeaveCore.addDays(LeaveCore.parse(dayOf(c)), law().days)); }
  function mine() { var u = H.user(); return u ? S.find('detailChanges', function (c) { return is(c) && c.personId === u.id; })[0] || null : null; }
  /** For the Privacy page: the requests of everyone, oldest first. Empty for someone who may not check changes. */
  function all() {
    if (!H.can('people.changes')) return [];
    return S.find('detailChanges', function (c) { return is(c) && !!S.get('people', c.personId); }).sort(function (a, b) { return (a.createdAt || '') < (b.createdAt || '') ? -1 : 1; });
  }
  /** Nothing can be saved now (offline, View as, the day's allowance used up). */
  function closed() { return S.preview() || S.offline() || S.quotaView(); }

  /** Me → My details: the card. */
  function mePanel() {
    var u = H.user(); if (!u) return '';
    var p = S.get('people', u.id) || u, io = S.settings().informationOfficer || {}, c = mine(), off = S.offline();
    var set = function (x) { return x && !/^\[/.test(x) ? String(x) : ''; }, name = set(io.name), mail = set(io.email), phone = set(io.phone);
    var html = '<section class="panel" id="me-info"><h2>' + T('My information') + '</h2>' +
      (name ? '<p style="margin-top:0">' + T('Questions about what the church keeps about you? Ask:') + '</p><dl class="kv"><dt>' + esc(T(law().officer)) + '</dt><dd>' + esc(name) + '</dd>' +
        (mail ? '<dt>' + T('Email') + '</dt><dd style="overflow-wrap:anywhere"><a href="mailto:' + esc(mail) + '">' + esc(mail) + '</a></dd>' : '') +
        (phone ? '<dt>' + T('Phone') + '</dt><dd><a href="tel:' + esc(phone.replace(/[^\d+]/g, '')) + '">' + esc(phone) + '</a></dd>' : '') + '</dl>'
        : '<p style="margin-top:0">' + T('Questions about what the church keeps about you? Speak to the church office.') + '</p>');
    var no = off ? ' disabled' : '', why = off ? '<p class="hint">' + T('You need a connection for this. Try again when you are back online.') + '</p>' : '';
    if (c) {
      var got = c.status !== 'waiting';
      html += '<div class="note" style="margin-top:12px"><b>' + T('You asked for your information to be deleted') + '</b> <span class="tag ' + (got ? 'ok' : 'warn') + '">' + T(got ? 'Received' : 'Sent') + '</span>' +
        '<p style="margin:6px 0">' + esc(T('Asked on {date}', { date: H.fmt(dayOf(c), true) })) + '<br>' + esc(T('The church office must answer by {date}', { date: H.fmt(dueOf(c), true) })) + '</p>' +
        '<p style="margin:6px 0">' + T('Nothing has been deleted yet. The church office will contact you.') + '</p>' +
        '<button class="btn small" data-act="people:privwithdraw"' + no + '>' + T('Withdraw') + '</button></div>' + why;
    } else if (p.familyRole === 'child') html += '<p class="hint">' + T('To have your information deleted, speak to the church office together with your parent or guardian.') + '</p>';
    else html += '<div class="btns" style="margin-top:12px"><button class="btn small pi-ask" data-act="people:privask"' + no + '>' + T('Ask for my information to be deleted') + '</button></div>' + why;
    return html + '</section>';
  }

  /** What stays, in short: docs/POPIA.md "A request to be deleted: what goes and what stays". Change them together. */
  function stays() {
    return [T('Past rosters, leave and library loans, without your name'), T('Petty cash records, with your name, because the law asks for them'),
      T('Minutes and other church documents that name you, and the log of who did what'), T('What is needed to protect someone else, such as a child'),
      T('If you are or were on the staff: your kind of post and the date you started'), T('Messages you sent, without your name as the sender'), T('That you asked, and when it was done')];
  }
  function askDialog() {
    H.modal(H.dialogHead(T('Ask for my information to be deleted'), T('Nothing is deleted now.')) + '<div class="dlg-body">' +
      '<p style="margin-top:0">' + T('The church office will contact you first. By law they must answer within {n} days.', { n: law().days }) + '</p>' +
      '<p>' + T('Once your information is deleted it can’t be brought back, and you can’t use Church & Trellis any more.') + '</p>' +
      '<p style="margin-bottom:4px"><b>' + T('What the church must keep') + '</b></p><ul style="margin:0 0 14px;padding-left:20px">' + stays().map(function (t) { return '<li style="margin:0 0 4px">' + esc(t) + '</li>'; }).join('') + '</ul>' +
      '<label class="field">' + T('Anything you want to tell the church office?') + '<textarea id="dl-note" rows="3" maxlength="' + WORDS + '"></textarea></label></div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn primary" data-act="people:privsend">' + T('Send') + '</button></div>', T('Ask for my information to be deleted'));
  }

  Object.assign(P.actions, {
    privask: function () { askDialog(); },
    privsend: function () {
      var u = H.user(), p = u && (S.get('people', u.id) || u), box = document.getElementById('dl-note'); if (!p || !box || p.familyRole === 'child') return;
      var c = { id: MARK + p.id, personId: p.id, note: box.value.trim().slice(0, WORDS), status: 'waiting' };
      if (closed()) { S.put('detailChanges', c); return; }   // nothing is saved, and the Store says why; what they typed stays in the window
      if (!mine()) S.put('detailChanges', c, 'Asked for their information to be deleted');
      H.closeModal(); H.render(); H.toast(T('Sent – the church office will contact you'));
    },
    privwithdraw: function () {
      var c = mine(); if (!c) return;
      if (closed()) { S.remove('detailChanges', c.id); return; }
      S.remove('detailChanges', c.id, 'Withdrew their request to be deleted'); H.render(); H.toast(T('Your request is withdrawn'));
    }
  });

  window.MyPrivacy = { mePanel: mePanel, is: is, all: all, dayOf: dayOf, dueOf: dueOf };
})(PeopleParts);
