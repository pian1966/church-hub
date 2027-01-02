/* Church & Trellis – People: a person's page: details, photo, consent, notes, ID number, serving, parents and guardians, homes, a death. */
(function (P) {
  'use strict';
  var H = Hub, esc = H.esc, S = Store, T = I18n.t, TN = I18n.tn;
  var TX = function (s) { return s; };   // a text kept in a list, translated where it is shown (the language test checks it)
  var F = P.F, HS = P.HS, PURPOSES = P.PURPOSES, RECEIVE_P = P.RECEIVE_P, WEDDING = P.WEDDING, state = P.state;
  // From the other People files (each looked up when called)
  function addressLines() { return P.addressLines.apply(this, arguments); }
  /** Small line icons for the buttons on a person's page (the same style as H.ICON). */
  var IC = {
    edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z',
    camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
    calendar: 'M8 3v4M16 3v4M3 9h18M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z',
    candle: 'M12 2c1.4 1.8 1.6 2.8 0 4-1.6-1.2-1.4-2.2 0-4zM9 10h6v11H9z'
  };
  /** The latitude and longitude kept with the home address, as { lat, lng }, or null. */
  function gps(p) { var a = p && p.address; return a && typeof a.lat === 'number' && typeof a.lng === 'number' ? { lat: a.lat, lng: a.lng } : null; }
  /** The spot as "-29.4833, 30.2333" with two small links that open it in Google Maps and in Apple Maps (new tabs; the map company is only contacted when one is tapped). */
  function gpsLink(p, afterLines) {
    var g = gps(p); if (!g) return '';
    var q = g.lat + ',' + g.lng, pin = H.icon('M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21zM12 7a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z', 14);
    return (afterLines ? '<br>' : '') + '<span class="gps">' + pin + ' ' + esc(Countries.gpsText(g.lat, g.lng)) + ' <a class="plus-code" href="https://www.google.com/maps/search/?api=1&amp;query=' + esc(encodeURIComponent(q)) + '" target="_blank" rel="noopener noreferrer">' + esc(T('Google Maps')) + '</a> · ' +
      '<a class="plus-code" href="https://maps.apple.com/?ll=' + esc(encodeURIComponent(q)) + '&amp;q=' + esc(encodeURIComponent(T('Home'))) + '" target="_blank" rel="noopener noreferrer">' + esc(T('Apple Maps')) + '</a></span>';
  }
  function age() { return P.age.apply(this, arguments); }
  function canBasic() { return P.canBasic.apply(this, arguments); }
  function canChildren() { return P.canChildren.apply(this, arguments); }
  function canRecordDeath() { return P.canRecordDeath.apply(this, arguments); }
  function canSeeAll() { return P.canSeeAll.apply(this, arguments); }
  function canVolunteer() { return P.canVolunteer.apply(this, arguments); }
  function canVolunteerView() { return P.canVolunteerView.apply(this, arguments); }
  function catTags() { return P.catTags.apply(this, arguments); }
  function consentFor() { return P.consentFor.apply(this, arguments); }
  function coupleOf() { return P.coupleOf.apply(this, arguments); }
  function deceased() { return P.deceased.apply(this, arguments); }
  function familyOf() { return P.familyOf.apply(this, arguments); }
  function first() { return P.first.apply(this, arguments); }
  function hasConsent() { return P.hasConsent.apply(this, arguments); }
  function isMe() { return P.isMe.apply(this, arguments); }
  function keyDate() { return P.keyDate.apply(this, arguments); }
  function known() { return P.known.apply(this, arguments); }
  function lateSpouse() { return P.lateSpouse.apply(this, arguments); }
  function linkName() { return P.linkName.apply(this, arguments); }
  function links() { return P.links.apply(this, arguments); }
  function members() { return P.members.apply(this, arguments); }
  function serveTimes() { return P.serveTimes.apply(this, arguments); }
  function slotName() { return P.slotName.apply(this, arguments); }
  function survivingSpouses() { return P.survivingSpouses.apply(this, arguments); }
  function visiblePeople() { return P.visiblePeople.apply(this, arguments); }
  function yearsSince() { return P.yearsSince.apply(this, arguments); }

  /** What a couple needs, in words, and the button that does it. */
  function coupleTodo(c) {
    var lines = [], did = [];
    if (c.copy) { lines.push(esc(T('Wedding anniversary of {a}: {date}. {b} has none recorded.', { a: first(c.copy.from), date: H.fmt(c.copy.date, true), b: first(c.copy.to) }))); did.push(T('add {date} as the anniversary of {name}', { date: H.fmt(c.copy.date, true), name: first(c.copy.to) })); }
    if (c.mark) { lines.push(esc(T('The marital status of {name} isn’t recorded.', { name: first(c.mark.id) }))); did.push(T(c.mark.status === 'Married' ? 'mark {name} as married' : 'mark {name} as a partner', { name: first(c.mark.id) })); }
    if (c.differ) lines.push(esc(T('Their wedding anniversaries differ: {a} and {b}. Open each person to correct the wrong one.', { a: H.fmt(wedOf(c.a), true), b: H.fmt(wedOf(c.b), true) })));
    var who = []; if (c.copy) who.push(first(c.copy.to)); if (c.mark && who.indexOf(first(c.mark.id)) < 0) who.push(first(c.mark.id));
    var label = did.length ? T(c.kind === 'spouse' ? 'Yes, married: update {names}' : 'Yes, partners: update {names}', { names: who.join(' & ') }) : T(c.kind === 'spouse' ? 'Yes, married to each other' : 'Yes, partners');
    var fix = did.length || !c.confirmed ? '<button class="btn small primary" style="white-space:normal" data-act="people:couplefix" data-a="' + c.a + '" data-b="' + c.b + '"' + (did.length ? ' title="' + esc(did.join('; ')) + '"' : '') + '>' + esc(label) + '</button>' : '';
    return { lines: lines, fix: fix };
  }
  function wedOf(id) { var q = S.get('people', id); return q ? keyDate(q, WEDDING) : ''; }
  function coupleWord(c) { return T(c.confirmed ? (c.kind === 'spouse' ? 'Married (confirmed)' : 'Partners (confirmed)') : c.kind === 'spouse' ? (c.sure ? 'Looks married to each other' : 'Probably married to each other') : (c.sure ? 'Look like partners' : 'Probably partners')); }

  /** Person page: "Spouse" or "Partner", going by their household, with any suggested change for this person. */
  function coupleLine(p) {
    var c = coupleOf(p.id); if (!c) return '';
    var o = S.get('people', c.a === p.id ? c.b : c.a), t = coupleTodo(c), mine = (c.copy && c.copy.to === p.id) || (c.mark && c.mark.id === p.id) || c.differ;
    if (!mine) t.lines = [];
    var apart = HS.differentAddress(p, o) ? '<span class="kv-sub">' + T(c.kind === 'spouse' ? 'Different address from their spouse' : 'Different address from their partner') + '</span>' : '';
    return '<dt>' + F(c.kind === 'spouse' ? 'Spouse' : 'Partner') + '</dt><dd><a href="#/people/p/' + o.id + '">' + esc(H.name(o)) + '</a>' +
      apart + (c.confirmed ? '' : '<span class="kv-sub">' + T(c.sure ? 'Going by their household – not confirmed yet' : 'Probably – going by their household') + '</span>') +
      (mine || !c.confirmed ? '<span class="kv-sub">' + t.lines.join(' ') + '</span>' + (t.fix ? '<span style="display:block;margin-top:6px">' + t.fix + '</span>' : '') : '') + '</dd>';
  }

  /* ---------- sign-in codes (Administrators): for members with no email – with the code they choose a PIN ---------- */
  /** May this person be given a sign-in code? An adult, still at church, with Member access (codes never give more). */
  function codeable(p) {
    return H.can('*') && !S.preview() && p && p.familyRole !== 'child' && p.active !== false && !deceased(p) && p.category !== 'Deceased' && (p.appRole || 'member') === 'member';
  }
  var slip = '';   // the code just made, for Print (kept only until the next one)
  function codeLink(code) { return location.origin + location.pathname + '?j=' + code; }
  function showCode(code) { return code.slice(0, 4) + '-' + code.slice(4); }

  /* ---------- photos: Administrators and Pastors for anyone, Children's ministry for children, adults their own ---------- */
  /** The kinds of group someone can be put in from their page (Administrators and Pastors): Care Groups (adults), Midweek Groups. */
  function groupKinds(p) {
    if (!p || !(H.can('*') || H.can('people.edit')) || p.active === false || deceased(p)) return [];
    var out = [];
    if (window.CareUI && H.isOn('care') && p.familyRole !== 'child') out.push({ k: 'care', coll: 'careGroups', title: T('Care Groups'), lead: T('Carer (leader)') });
    if (window.LifeUI && LifeUI.setGroups && H.isOn('life')) out.push({ k: 'life', coll: 'lifeGroups', title: T('Midweek Groups'), lead: T('Group leader') });
    return out;
  }
  /** Which groups someone is in, all kinds together, ticked on one list – the same as adding them from a group's page. */
  function groupsDialog(p) {
    var kinds = groupKinds(p); if (!kinds.length) return;
    // Saved as you go (data-autoscope + the hidden data-autosave button, like Edit details); Done closes
    H.modal(H.dialogHead(T('Groups'), H.name(p) + ' · ' + T('Changes are saved as you go.')) + '<div class="dlg-body" data-autoscope><button type="button" data-autosave data-act="people:autogroups" data-id="' + p.id + '" tabindex="-1">' + T('Save') + '</button>' + kinds.map(function (kd) {
      var gs = S.list(kd.coll).slice().sort(function (a, b) { return String(a.name || '').localeCompare(String(b.name || '')); });
      return '<h3 style="margin:10px 0 6px">' + esc(kd.title) + '</h3>' + (gs.length ? '<div class="list">' + gs.map(function (g) {
        var inIt = (g.memberIds || []).indexOf(p.id) >= 0, isL = (g.leaderIds || []).indexOf(p.id) >= 0;
        return '<div class="item" style="gap:12px;flex-wrap:wrap"><label class="check grow" style="margin:0"><input type="checkbox" class="pg-in" data-k="' + kd.k + '" value="' + esc(g.id) + '"' + (inIt ? ' checked' : '') + '><span data-own-words>' + esc(g.name) + '</span></label>' +
          '<label class="check" style="margin:0"><input type="checkbox" class="pg-lead" data-k="' + kd.k + '" data-g="' + esc(g.id) + '"' + (isL ? ' checked' : '') + '><span class="small">' + esc(kd.lead) + '</span></label></div>';
      }).join('') + '</div>' : '<p class="muted small">' + T('None yet.') + ' <a href="#/' + kd.k + '">' + esc(kd.title) + '</a></p>');
    }).join('') + '</div><div class="dlg-foot"><button class="btn primary save" data-act="people:groupssave" data-id="' + p.id + '">' + T('Done') + '</button></div>', T('Groups'));
  }
  /** Which groups someone is in (the Groups window). quiet = saving as you go: the window stays open. */
  function saveGroups(el, quiet) {
    var p = S.get('people', el.dataset.id); if (!p || !groupKinds(p).length) return;
    var want = { care: {}, life: {} };
    Array.prototype.forEach.call(document.querySelectorAll('.pg-lead:checked'), function (c) { var b = document.querySelector('.pg-in[data-k="' + c.dataset.k + '"][value="' + c.dataset.g + '"]'); if (b) b.checked = true; });   // a leader is in the group
    Array.prototype.forEach.call(document.querySelectorAll('.pg-in:checked'), function (c) { var l = document.querySelector('.pg-lead[data-k="' + c.dataset.k + '"][data-g="' + c.value + '"]'); want[c.dataset.k][c.value] = !!(l && l.checked); });
    groupKinds(p).forEach(function (kd) {
      if (kd.k === 'care') CareUI.setFrom(p, { want: want.care });
      else LifeUI.setGroups(p, want.life, 'From their page: ');
    });
    if (quiet) { H.render(); H.toast(T('Saved')); return; }   // saving as you go: the window stays open
    H.closeModal(); H.render(); H.toast(T('Saved'));
  }
  function canPhoto(p) {
    if (!p || p.mergedInto) return false;
    if (H.can('*') || H.can('people.edit')) return true;
    return p.familyRole === 'child' ? H.can('medical') : isMe(p);
  }
  /** The photo at the top of their page. For those who may change it, a picture can also be dragged onto it. */
  function photoSpot(p) {
    var av = H.avatar(p, 48);
    return canPhoto(p) ? '<span class="photo-drop" data-id="' + esc(p.id) + '">' + av + '</span>' : av;
  }
  /** The photo under the files being dragged (null for anything else, such as dragged text). */
  function photoUnder(ev) {
    var t = ev.target && ev.target.nodeType === 3 ? ev.target.parentNode : ev.target, types = ev.dataTransfer && ev.dataTransfer.types;
    return t && t.closest && types && Array.prototype.indexOf.call(types, 'Files') >= 0 ? t.closest('.photo-drop') : null;
  }
  ['dragenter', 'dragover'].forEach(function (type) {
    document.addEventListener(type, function (ev) {
      var z = photoUnder(ev); if (!z) return;
      ev.preventDefault(); ev.dataTransfer.dropEffect = 'copy'; z.classList.add('drag');
    });
  });
  document.addEventListener('dragleave', function (ev) {
    var z = photoUnder(ev); if (z && !z.contains(ev.relatedTarget)) z.classList.remove('drag');
  });
  document.addEventListener('drop', function (ev) {
    var z = photoUnder(ev); if (!z) return;
    ev.preventDefault(); z.classList.remove('drag');
    var p = S.get('people', z.dataset.id), f = document.getElementById('pp-photo');
    if (!p || !canPhoto(p) || !f || f.dataset.id !== p.id || !ev.dataTransfer.files.length) return;
    f.files = ev.dataTransfer.files;   // handed to the upload button's own box, so the same checks, window and save follow
    f.dispatchEvent(new Event('change', { bubbles: true }));
  });
  /** Administrators: go straight to a staff member's leave, or set it up if they're marked Staff but not yet in Leave. */
  function leaveButton(p) {
    var leaveOn = ((S.settings() || {}).modules || {}).leave !== false;
    if (!H.can('leave.manage') || !leaveOn || deceased(p) || p.active === false) return '';
    if (p.staff) return '<a class="btn" href="#/leave/staff/' + p.id + '">' + H.icon(IC.calendar, 18) + T('Leave') + '</a>';
    if (p.category === 'Staff') return '<button class="btn" data-act="people:edit" data-id="' + p.id + '" data-focus="pf-staff">' + H.icon(IC.calendar, 18) + T('Set up leave') + '</button>';
    return '';
  }

  /* ---------- profile ---------- */
  function renderPerson(id) {
    var p = S.get('people', id), me = isMe(p);
    if (!p || (!canBasic() && !me && (visiblePeople().indexOf(p) < 0 || P.namesOnly()))) return '<a class="crumb" href="#/people">' + H.icon(H.ICON.back, 16) + T('People') + '</a><p class="empty">' + T('This person isn’t available to you.') + '</p>';
    var full = canSeeAll() || me, fam = familyOf(p), child = p.familyRole === 'child';
    var seeMedical = child && H.can('medical');     // Children's ministry only (POPIA: special personal information)
    var seeNotes = H.can('notes');                   // Pastors only
    if (state.audited !== id && (seeMedical && p.medical || seeNotes)) {     // POPIA: log who viewed restricted information
      state.audited = id;
      if (seeNotes) S.audit('Viewed pastoral notes of ' + H.name(p), 'people/' + id);
      if (seeMedical && p.medical) S.audit('Viewed children’s medical notes of ' + H.name(p), 'people/' + id);
    }
    var tags = catTags(p) + (child ? ' <span class="tag" style="--c:#0E7490">' + T('Child') + (age(p) !== '' ? ', ' + age(p) : '') + '</span>' : '') +
      (p.source === 'elvanto' && H.can('*') ? ' <span class="tag" style="--c:#7C3AED">' + T('From Elvanto') + '</span>' : '') +   // where the record came from: Administrators only
      (deceased(p) ? ' <span class="tag grey">' + esc(T('Died {date}', { date: H.fmt(p.deceasedAt, true) })) + '</span>' : '') +
      // 🎂 / 💍 only where this page already shows the birthday or the anniversary (see the rows below)
      (window.CelebrateUI ? ' ' + (full ? CelebrateUI.tag(p, { birthday: !!(p.birthDate || p.birthDay), anniversary: !child }) : child && canChildren() && p.birthDate ? CelebrateUI.tag(p, { anniversary: false }) :
        !child && p.inDirectory ? CelebrateUI.tag(p) : '') : '');   // the directory carries the day only for those who agreed
    // The heading (docs/DESIGN-SYSTEM.md "A person's page"): photo or initials, name and tags; Edit details, Message, and ☰ with everything else
    var edit = full || H.can('people.edit') ? '<button class="btn main edit-main" data-act="people:edit" data-id="' + p.id + '">' + H.icon(IC.edit, 18) + T('Edit details') + '</button>' : '';
    // Messages: Administrators and Pastors write to this one person (adults still in the church)
    var message = window.Msg && (H.can('*') || H.can('people.edit')) && p.familyRole !== 'child' && p.active !== false && p.category !== 'Deceased' && p.id !== (H.user() || {}).id ?
      '<a class="btn" href="#/messages/send/people/' + esc(p.id) + '">' + H.icon('M4 5h16v11H9l-5 4z', 18) + T('Message') + '</a>' : '';
    // What the badge, invitation and welcome lines say goes in the first card; their buttons go behind ☰
    var lines = [P.badgeLine && P.badgeLine(p), P.inviteLine && P.inviteLine(p), P.welcomeLine && P.welcomeLine(p)].filter(Boolean);
    var says = lines.map(function (l) { return l.say ? '<p class="badge-line">' + l.say + '</p>' : ''; }).join('');
    var rest = [groupKinds(p).length ? '<button class="btn" data-act="people:groups" data-id="' + p.id + '">' + H.icon(H.ICON.people, 18) + T('Groups') + '</button>' : '',
      canPhoto(p) ? '<button class="btn" data-act="people:photo" data-id="' + p.id + '">' + H.icon(IC.camera, 18) + T(p.photo ? 'Change photo' : 'Add photo') + '</button>' : '',
      canPhoto(p) && p.photo ? '<button class="btn" data-act="people:nophoto" data-id="' + p.id + '">' + H.icon(H.ICON.trash, 18) + T('Remove photo') + '</button>' : '',
      leaveButton(p)
    ].concat(lines.map(function (l) { return l.act; }), [
      window.HistoryUI && (full || H.can('people.edit')) ? HistoryUI.button('people', p.id, H.name(p)) : '',
      H.can('privacy.manage') ? '<button class="btn" data-act="people:export" data-id="' + p.id + '">' + H.icon(H.ICON.download, 18) + T('Export their data') + '</button>' : '',
      canRecordDeath() && !deceased(p) && !me ? '<button class="btn" data-act="people:death" data-id="' + p.id + '">' + H.icon(IC.candle, 18) + T('Record a death') + '</button>' : '',
      P.mailPersonButton ? P.mailPersonButton(p) : ''
    ]).filter(Boolean);
    // Someone's only action stays a plain button; otherwise it is all behind ☰
    var more = !rest.length ? '' : rest.length === 1 && !message ? rest[0] : H.menu(T('More'), rest, 'keep');
    var html = '<div class="crumb-bar"><a class="crumb" href="#/people">' + H.icon(H.ICON.back, 16) + T('People') + '</a>' +
      '</div>' +
      '<div class="page-head"><div class="row">' + photoSpot(p) + '<div><div class="name-row"><h1>' + esc(H.name(p)) + '</h1></div><div class="row pp-head-tags">' + tags + '</div></div></div>' +
      '<div class="btns profile-btns">' + edit + message + more + '</div>' +
      // outside ☰, so that a dropped picture and the menu's button both find it
      (canPhoto(p) ? '<input type="file" id="pp-photo" data-id="' + p.id + '" accept="image/*" hidden>' : '') + '</div>';
    html += P.contactNoteCard(p.id);   // a correction noted with no signal, not saved yet (js/people/contact-note.js)
    if (p.mergedInto && S.get('people', p.mergedInto)) html += '<div class="note info" style="margin-bottom:16px">' + T('This was a duplicate record. It was merged into {link} and is kept only for the church’s records.', { link: '<a href="#/people/p/' + p.mergedInto + '">' + esc(H.name(S.get('people', p.mergedInto))) + '</a>' }) + '</div>';
    if (deceased(p) && canRecordDeath()) {
      html += '<div class="note info" style="margin-bottom:16px"><b>' + esc(T('{name} died on {date}.', { name: p.firstName, date: H.fmt(p.deceasedAt, true) })) + '</b> ' + T(!needsTidy(p) ? 'They are no longer on rosters or in departments, in the directory or able to sign in, and won’t receive messages.' : 'They are out of the directory and won’t receive messages.') +
        (!needsTidy(p) ? '' : H.can('*') ? ' <button class="btn small" data-act="people:tidydeath" data-id="' + p.id + '">' + T('Finish: take off rosters, departments, leave and sign-in') + '</button>' : ' ' + T('The church office will finish taking them off rosters and sign-in.')) +
        ' <button class="link" data-act="people:undodeath" data-id="' + p.id + '">' + T('Recorded by mistake?') + '</button></div>';
    }

    // The blocks go in three columns (css/hub.css, .person-cols), each stacking its own blocks, so short blocks sit under
    // each other instead of leaving gaps beside a long one: (a) details and household, (b) notes and volunteering,
    // (c) the long Consent block. Two columns on a smaller screen (Consent across the bottom), one on a phone.
    // Just added: the next person in the same household (js/people/edit.js sets this; it goes when another page is opened)
    if (state.another && state.another !== id) state.another = '';
    if (state.another === id && p.familyId && canSeeAll()) html += '<section class="panel prompt" id="pp-another"><h2>' + T('Add another person to this household?') + '</h2>' +
      '<div class="btns"><button class="btn primary" data-act="people:anotheryes" data-id="' + esc(p.id) + '">' + T('Yes') + '</button><button class="btn" data-act="people:anotherno">' + T('Not now') + '</button></div></section>';
    var head = html, col = { a: '', b: '', c: '' }; html = '';
    // Contact (left out when there's nothing this person may see, e.g. a young child for Children's ministry)
    var contact = '<section class="panel"><h2>' + T('Contact and details') + '</h2>' + says + '<dl class="kv">' +
      (p.preferredName ? '<dt>' + F('Known as') + '</dt><dd>' + esc(p.preferredName) + '</dd>' : '') +
      (full && p.middleName ? '<dt>' + F('Middle name') + '</dt><dd>' + esc(p.middleName) + '</dd>' : '') +
      (full && p.maidenName ? '<dt>' + F('Maiden name') + '</dt><dd>' + esc(p.maidenName) + '</dd>' : '') +
      (full && (addressLines(p).length || gps(p)) ? '<dt>' + F('Home address') + '</dt><dd>' + addressLines(p).map(esc).join('<br>') + (addressLines(p).length && !gps(p) ? ' ' + H.mapLink(addressLines(p).join(', ')) : '') + gpsLink(p, addressLines(p).length) + '</dd>' :
        !full && P.contactHtml(p, 'address') ? '<dt>' + F('Home address') + '</dt><dd>' + P.contactHtml(p, 'address') + '</dd>' : sameAddress(p)) +
      (!child && (canSeeAll() || me) ? '<dt>' + F('Email') + '</dt><dd>' + (p.email ? P.contactHtml(p, 'email') : '<span class="muted">' + (p.emailUnknown ? T('Not known') : '—') + '</span>') + '</dd>' +
        '<dt>' + F('Mobile') + '</dt><dd>' + (p.mobile ? P.contactHtml(p, 'mobile') : '<span class="muted">' + (p.mobileUnknown ? T('Not known') : '—') + '</span>') + '</dd>' : '') +
      // Everyone else: only what Settings shares with their role, of people who agreed (Contact details)
      (!child && !canSeeAll() && !me ? ['email', 'mobile', 'spouse'].map(function (f) { var v = P.contactHtml(p, f); return v ? '<dt>' + T(f === 'email' ? 'Email' : f === 'mobile' ? 'Mobile' : 'Spouse or partner') + '</dt><dd>' + v + '</dd>' : ''; }).join('') : '') +
      ((full || (child && canChildren())) && p.birthDate ? '<dt>' + F('Birthday') + '</dt><dd>' + esc(H.fmt(p.birthDate, true)) + (age(p) !== '' && !deceased(p) ? '<span class="kv-sub">' + esc(T('Age {n}', { n: age(p) })) + '</span>' : '') + '</dd>' : '') +
      (full && !p.birthDate && p.birthDay ? '<dt>' + F('Birthday') + '</dt><dd>' + esc(+p.birthDay.slice(3) + ' ' + H.mon()[+p.birthDay.slice(0, 2) - 1]) + ' <span class="muted small">' + T('(year not known)') + '</span></dd>' : '') +
      ((full || (child && canChildren())) ? '<dt>' + F('Gender') + '</dt><dd>' + (p.gender ? esc(T(p.gender)) : '<span class="muted">' + T('Not recorded') + '</span>') + '</dd>' : '') +
      (full && (p.category === 'Church Partner' || p.partnerSince || p.partnerUpdated) ? '<dt>' + F('Church Partner') + '</dt><dd>' +
        (p.partnerSince ? esc(T('Accepted {date}', { date: H.fmt(p.partnerSince, true) })) : '<span class="muted">' + T('Date accepted not recorded') + '</span>') +
        (p.partnerUpdated ? '<span class="kv-sub">' + esc(T('Partnership last updated {date}', { date: /^\d{4}$/.test(p.partnerUpdated) ? p.partnerUpdated : H.fmt(p.partnerUpdated, true) })) + '</span>' : '') + (P.renewedLine ? P.renewedLine(p) : '') + '</dd>' : '') +
      (full && p.attendingSince ? '<dt>' + F('Coming to the church since') + '</dt><dd>' + esc(P.monthYear(p.attendingSince)) + '</dd>' : '') +
      (full && !child ? '<dt>' + F('Marital status') + '</dt><dd>' + (p.maritalStatus ? esc(T(p.maritalStatus)) : '<span class="muted">' + T('Not recorded') + '</span>') + '</dd>' : '') +
      (!child ? coupleLine(p) : '') +
      (!child && lateSpouse(p) ? '<dt>' + F('Late spouse') + '</dt><dd>' + T('Was married to {name}', { name: '<a href="#/people/p/' + lateSpouse(p).id + '">' + esc(H.name(lateSpouse(p))) + '</a>' }) +
        (lateSpouse(p).deceasedAt ? '<span class="kv-sub">' + esc(T('Died {date}', { date: H.fmt(lateSpouse(p).deceasedAt, true) })) + '</span>' : '') + '</dd>' :
        !child && p.lateSpouseName ? '<dt>' + F('Late spouse') + '</dt><dd>' + esc(T('Was married to {name}', { name: p.lateSpouseName })) + '</dd>' : '') +
      (H.can('idnumbers') || me ? '<dt>' + F('ID number') + '</dt><dd id="pp-idn"><button class="link" data-act="people:showid" data-id="' + p.id + '">' + T('Show') + '</button>' +
        (H.can('idnumbers') ? ' · <button class="link" data-act="people:editid" data-id="' + p.id + '">' + T('Change') + '</button>' : '') + '<span class="kv-sub">' + (me && !H.can('*') ? T('Only you and the church Administrators can see it.') : T('Administrators only · views are logged')) + '</span></dd>' : '') +
      (!child && survivingSpouses(p).length ? '<dt>' + F('Spouse') + '</dt><dd>' + survivingSpouses(p).map(function (s) { return T('Was married to {name}', { name: '<a href="#/people/p/' + s.id + '">' + esc(H.name(s)) + '</a>' }); }).join('<br>') + '</dd>' : '') +
      // Wedding anniversary straight after marital status: the date, or "Not recorded" with an Add link, for anyone ever married
      (full && !child && !keyDate(p, WEDDING) && /^(Married|Separated|Divorced|Widowed)$/.test(p.maritalStatus || '') ? '<dt>' + F('Wedding anniversary') + '</dt><dd><span class="muted">' + T('Not recorded') + '</span>' +
        ((!me || H.can('*')) && (full || H.can('people.edit')) ? ' · <button class="link" data-act="people:edit" data-id="' + p.id + '" data-focus="pf-wed">' + T('Add') + '</button>' : '') + '</dd>' : '') +
      (full ? (p.keyDates || []).slice().sort(function (a, b) { return WEDDING.test(b.label || '') - WEDDING.test(a.label || ''); }).map(function (k) {
        if (!WEDDING.test(k.label || '')) return '<dt>' + F(k.label, 'calendar') + '</dt><dd>' + esc(H.fmt(k.date, true)) + '</dd>';
        var n = yearsSince(k.date);     // years married: only while still married (not after a death or divorce)
        return '<dt>' + F('Wedding anniversary') + '</dt><dd>' + esc(H.fmt(k.date, true)) + (n !== '' && n > 0 && p.maritalStatus === 'Married' && !deceased(p) ? '<span class="kv-sub">' + esc(TN('Married {n} year', 'Married {n} years', n)) + '</span>' : '') + '</dd>';
      }).join('') : '') +
      (p.staff && full ? '<dt>' + F('Staff') + '</dt><dd>' + esc(p.staff.category) + (p.staff.start ? ', ' + esc(T('since {date}', { date: H.fmt(p.staff.start, true) })) : '') + ' · <a href="#/leave' + (H.can('*') ? '/staff/' + p.id : '') + '">' + T('Leave') + '</a></dd>' : '') +
      (H.can('access.manage') ? '<dt>' + F('App access') + '</dt><dd>' + esc(H.personRole(p)) + (codeable(p) && !me ?
        '<span class="kv-sub"><button class="link" data-act="people:givecode" data-id="' + p.id + '">' + T('Give a sign-in code') + '</button> · ' +
        '<button class="link" data-act="people:phones" data-id="' + p.id + '">' + T('Cellphone sign-in') + '</button></span>' : '') + '</dd>' : '') +
      '</dl></section>';
    if (says || /<dt>/.test(contact)) html += contact;
    // Households (where they live) – a child can live in more than one
    var hs = HS.householdsOf(p), canEditHomes = H.can('*') || H.can('people.edit');
    if ((canBasic() || me) && (hs.length || canEditHomes)) {
      html += '<section class="panel"><h2>' + (hs.length > 1 ? T('Lives in {n} households', { n: hs.length }) : T('Household')) + '</h2>' + hs.map(function (hid, i) {
        var f = S.get('families', hid); if (!f) return '';
        return '<div style="margin-top:' + (i ? 14 : 0) + 'px"><div class="row"><b class="grow">' + esc(H.familyName(f)) + (i === 0 && hs.length > 1 ? ' <span class="muted small">' + T('(main)') + '</span>' : '') + '</b>' +
          (i > 0 && canEditHomes ? '<button class="btn small" data-act="people:unhome" data-id="' + p.id + '" data-f="' + hid + '">' + T('Remove') + '</button>' : '') + '</div><div class="list" style="margin-top:6px">' +
          members(hid).filter(function (m) { return m.id !== p.id; }).map(function (m) {
            return '<a class="item" href="#/people/p/' + m.id + '">' + H.avatar(m, 32) + '<span class="grow"><b>' + esc(H.name(m)) + '</b><small>' + (m.familyRole === 'child' ? T('Child') + (age(m) !== '' ? ', ' + age(m) : '') : T('Adult')) + '</small></span></a>';
          }).join('') + '</div></div>';
      }).join('') + (!hs.length ? '<p class="muted" style="margin-top:0">' + T('Not in a household yet – choose one under Edit details.') + '</p>' : '') +
        (canEditHomes && hs.length ? '<div class="btns" style="margin-top:10px"><button class="btn small" data-act="people:addhome" data-id="' + p.id + '">' + H.icon(H.ICON.plus, 16) + T('Also lives in another household') + '</button></div>' : '') +
        (H.can('rosters.manage') || H.can('*') ? '<p class="hint">' + T('Want them to serve together?') + ' <a href="#/rosters/together">' + T('Set up a serving group') + '</a>.</p>' : '') + '</section>';
    }
    col.a += html; html = '';
    // Church office notes (Administrators and Pastors), e.g. the notes brought across from Elvanto. Near the top, so an
    // Administrator finds them (and adding one) straight after the person's details and household.
    if ((H.can('*') || H.can('people.edit')) && !me) {
      var onotes = S.find('officeNotes', function (n) { return n.personId === p.id; });
      html += '<section class="panel"><div class="row" style="flex-wrap:wrap;row-gap:4px"><h2 class="grow" style="margin:0;min-width:200px">' + T('Church office notes') + '</h2><span class="locked">' + H.icon(H.ICON.lock, 14) + T('Administrators and Pastors') + '</span></div>' +
        (onotes.length ? onotes.map(function (n) { return '<div style="margin-top:12px"><p style="margin:0;white-space:pre-line" data-own-words>' + esc(n.text) + '</p><p class="hint">' + esc((n.by === 'Elvanto' ? T('From Elvanto') : n.by) + ', ' + H.fmt(n.at, true)) +
          ' · <button class="link" data-act="people:delonote" data-id="' + n.id + '">' + T('Delete') + '</button></p></div>'; }).join('') : '<p class="muted">' + T('No notes.') + '</p>') +
        '<label class="field" style="margin-top:12px">' + T('Add a note') + '<textarea id="on-text" rows="2" placeholder="' + esc(T('Administrators and Pastors can see this. Pastoral matters go in pastoral notes.')) + '"></textarea></label><button class="btn small save" data-act="people:onote" data-id="' + p.id + '">' + T('Save note') + '</button></section>';
    }
    // Volunteering: services, departments and positions (Rosters teams and positions); roster coordinators and Administrators change it
    html += volunteerPanel(p, me);
    col.b += html; html = '';
    // Adults responsible for a child, and who may not collect them (Administrators, Pastors, Children's ministry)
    if (child && canChildren()) html += guardiansPanel(p);
    if (!child && canChildren()) {
      var resp = HS.childrenOf(p.id, S.list('guardians'));
      if (resp.length) html += '<section class="panel"><h2>' + T('Responsible for') + '</h2><div class="list">' + resp.map(function (l) {
        var c = S.get('people', l.childId); if (!c) return '';
        return '<a class="item" href="#/people/p/' + c.id + '">' + H.avatar(c, 32) + '<span class="grow"><b>' + esc(H.name(c)) + '</b><small>' + esc(T(l.relationship) + (l.canConsent ? ' · ' + T('can give consent') : '') + (l.mayCollect ? ' · ' + T('may collect') : '')) + '</small></span></a>';
      }).join('') + '</div></section>';
    }
    col.a += html; html = '';
    // Medical (children)
    if (seeMedical) {
      html += '<section class="panel"><div class="row"><h2 class="grow" style="margin:0">' + T('Medical and allergies') + '</h2><span class="locked">' + H.icon(H.ICON.lock, 14) + T('Children’s ministry only') + '</span></div>' +
        (p.medical && (p.medical.allergies || p.medical.notes) ? '<dl class="kv" style="margin-top:12px">' + (p.medical.allergies ? '<dt>' + F('Allergies') + '</dt><dd><span class="tag bad">' + esc(p.medical.allergies) + '</span></dd>' : '') + (p.medical.notes ? '<dt>' + F('Notes') + '</dt><dd>' + esc(p.medical.notes) + '</dd>' : '') + '</dl>' : '<p class="muted">' + T('None recorded.') + '</p>') +
        (hasConsent(p.id, 'Children’s medical notes') ? '' : '<p class="note warn" style="margin-top:10px">' + T('No guardian consent for medical notes yet.') + '</p>') +
        '<div class="btns" style="margin-top:10px"><button class="btn small" data-act="people:medical" data-id="' + p.id + '">' + T('Edit medical notes') + '</button></div></section>';
    }
    // Pastoral notes
    if (seeNotes && !me) {
      var notes = S.find('notes', function (n) { return n.personId === p.id; });
      html += '<section class="panel"><div class="row"><h2 class="grow" style="margin:0">' + T('Pastoral notes') + '</h2><span class="locked">' + H.icon(H.ICON.lock, 14) + T('Pastors only · views are logged') + '</span></div>' +
        (notes.length ? notes.map(function (n) { return '<div style="margin-top:12px"><p style="margin:0" data-own-words>' + esc(n.text) + '</p><p class="hint">' + esc(n.by + ', ' + H.fmt(n.at, true)) + '</p></div>'; }).join('') : '<p class="muted">' + T('No notes.') + '</p>') +
        '<label class="field" style="margin-top:12px">' + T('Add a note') + '<textarea id="pn-text" rows="2" placeholder="' + esc(T('Only pastors can see this')) + '"></textarea></label><button class="btn small save" data-act="people:note" data-id="' + p.id + '">' + T('Save note') + '</button></section>';
    }
    if (window.VisitsUI && !me) html += VisitsUI.personPanel(p);   // Pastoral care: their time on the care list and their visits (when it is switched on, and for those who care for them)
    col.b += html; html = '';
    // Consent (POPIA)
    if (full) {
      html += '<section class="panel"><div class="row"><h2 class="grow" style="margin:0">' + T('Consent') + '</h2>' + H.icon(H.ICON.privacy, 18) + '</div><p class="hint" style="margin:4px 0 10px">' + (me ? T('What you have agreed to, as {law} requires.', { law: PrivacyLaw.forChurch(S.settings()).short }) : esc(T('What {name} has agreed to, as {law} requires.', { name: p.firstName, law: PrivacyLaw.forChurch(S.settings()).short }))) + (child ? ' ' + T('A parent or guardian gives consent for children.') : '') + '</p>' +
        '<div class="list">' + PURPOSES.filter(function (x) { return child ? (x === 'Church records' || x === 'Photos' || x === 'Children’s medical notes') : x !== 'Children’s medical notes'; }).map(function (pur) {
          var c = consentFor(p.id, pur), st = P.stoppedBy(p.id, pur);
          if (st) return '<div class="item"><span class="grow"><b>' + esc(T(P.purposeName(pur))) + '</b> ' + P.purposeTip(pur) + '<small>' + esc(P.stoppedWords(st)) + '</small></span><span class="tag grey">' + T('No') + '</span></div>';
          return '<div class="item"><span class="grow"><b>' + esc(T(P.purposeName(pur))) + '</b> ' + P.purposeTip(pur) + '<small>' + (c ? esc(T(c.given ? 'Agreed {date}' : 'Declined {date}', { date: H.fmt(c.date, true) }) + ' · ' + T(c.method) + (c.guardianId ? ' · ' + T('by {name}', { name: H.name(S.get('people', c.guardianId)) }) : '')) : T('Not asked yet')) + '</small></span>' +
            (c ? (c.given ? '<span class="tag ok">' + T('Yes') + '</span>' : '<span class="tag grey">' + T('No') + '</span>') : '<span class="tag bad">' + T('Missing') + '</span>') + '</div>';
        }).join('') + '</div>' +
        (child ? '' : '<h3 style="margin:16px 0 6px;font-size:.95rem">' + T('Would like to receive') + '</h3><div class="list">' + RECEIVE_P.map(function (pur) {
          var c = consentFor(p.id, pur), st = P.stoppedBy(p.id, pur);
          if (st) return '<div class="item"><span class="grow"><b>' + esc(T(P.purposeName(pur))) + '</b> ' + P.purposeTip(pur) + '<small>' + esc(P.stoppedWords(st)) + '</small></span><span class="tag grey">' + T('No') + '</span></div>';
          return '<div class="item"><span class="grow"><b>' + esc(T(P.purposeName(pur))) + '</b> ' + P.purposeTip(pur) + '' + (c ? '<small>' + esc(T(c.given ? 'Agreed {date}' : 'Declined {date}', { date: H.fmt(c.date, true) })) + '</small>' : '') + '</span>' +
            (c && c.given ? '<span class="tag ok">' + T('Yes') + '</span>' : c ? '<span class="tag grey">' + T('No') + '</span>' : '<span class="tag grey">' + T('Not asked yet') + '</span>') + '</div>';
        }).join('') + '</div>') +
        '<div class="btns" style="margin-top:12px"><button class="btn small" data-act="people:consent" data-id="' + p.id + '">' + T(me ? 'Change my choices' : 'Record consent') + '</button></div></section>';
    }
    col.c += html;
    var cols = ['a', 'b', 'c'].filter(function (k) { return col[k]; });
    html = head + '<div class="person-cols cols-' + cols.length + '">' + cols.map(function (k) { return '<div class="pcol ' + k + '">' + col[k] + '</div>'; }).join('') + '</div>';
    // Someone who has died: their information blocks turn grey (css/hub.css, .deceased), so it's clear at a glance
    return deceased(p) ? '<div class="deceased">' + html + '</div>' : html;
  }

  /** Only for the person and the staff. Everyone else's phone holds no serving but their own (firestore.rules skills), a department leader's too, so a real
   *  church never showed them more; the demo, one browser with everything in it, did. */
  function volunteerPanel(p, me) {
    if (!me && !H.can('*') && !H.can('rosters.view')) return '';
    var sk = S.find('skills', function (k) { return k.personId === p.id; }), pos = {};
    S.list('positions').forEach(function (x) { pos[x.id] = x; });
    var office = Hub.can('rosters.manage') || Hub.can('*');   // Keep apart is for the church office only, also on your own page
    var gr = S.find('groups', function (g) { return (g.kind === 'together' || (g.kind === 'apart' && office)) && g.memberIds.indexOf(p.id) >= 0; });   // a team (kind lineup) is listed under them by TeamsUI.personTeams
    var byTeam = {}; sk.forEach(function (k) { var x = pos[k.positionId]; if (x) (byTeam[x.teamId] = byTeam[x.teamId] || []).push('<b>' + esc(x.name) + '</b>: ' + RosterHelpers.serveChips(k, x) + (k.trainee ? ' (' + esc(T('Still learning')) + ')' : '')); });
    var teams = S.list('teams').filter(function (t) { return byTeam[t.id]; });
    if (!sk.length && !canVolunteerView() && !me) return '';
    return '<section class="panel"><h2>' + T('Volunteering') + '</h2><dl class="kv">' +
      '<dt>' + F('Volunteer') + '</dt><dd>' + (sk.length ? T('Yes') : T('No')) + '</dd>' +
      (sk.length ? '<dt>' + F('Services') + '</dt><dd><span class="svc-chips">' + serveTimes(sk).map(RosterHelpers.timeChip).join('') + '</span></dd>' +
        teams.map(function (t) { return '<dt>' + esc(t.name) + '</dt><dd>' + byTeam[t.id].join('<br>') + '</dd>'; }).join('') : '') + '</dl>' +
      gr.map(function (g) { var names = esc(g.memberIds.filter(function (m) { return m !== p.id; }).map(function (m) { return H.name(S.get('people', m)); }).join(', ')); return '<p class="hint">' + H.icon(g.kind === 'together' ? H.ICON.link : H.ICON.split, 14) + ' ' + T(g.kind === 'together' ? 'Serves together with {names}' : 'Kept apart from {names}', { names: names }) + ' (' + esc(T(g.strength === 'must' ? 'always' : 'when possible')) + ')</p>'; }).join('') +
      TeamsUI.personTeams(p) +
      (sk.length && !me ? smsRecord(p) : '') +
      '<div class="btns" style="margin-top:10px">' + (canVolunteer() ? '<button class="btn small" data-act="people:volunteer" data-id="' + p.id + '">' + T('Edit volunteering') + '</button>' : '') +
      (me ? '<a class="btn small" href="#/rosters/mine">' + T('My serving') + '</a>' : canVolunteerView() ? '<a class="btn small" href="#/rosters/teams">' + T('Departments and positions') + '</a>' : '') + '</div></section>';
  }
  /** Roster reminders by SMS (catch-up plan step 7): for someone with no email address, the office records that they agreed – or no longer
   *  want it. Administrators, Pastors and Roster coordinators only (the store checks too); the number is never shown here. */
  function smsRecord(p) {
    if (!(H.can('*') || H.can('rosters.appoint'))) return '';
    var pr = S.remindPrefs(p.id), how = pr.smsHow === 'leader' ? T('through their department leader') : pr.smsHow === 'office' ? T('through the church office') : T('by themselves'), line, btn = '';
    if (p.email) line = T('They have an email address, so reminders go by email.');
    else if (!p.mobile) line = T('Add their cellphone number first (Edit details), then record their agreement.');
    else if (pr.sms === true) { line = T('They agreed to SMS reminders on {date}, {how}.', { date: H.fmt(String(pr.smsAt || '').slice(0, 10), true), how: how }); btn = '<button class="btn small" data-act="people:smsstop" data-id="' + esc(p.id) + '">' + T('They no longer want SMS reminders') + '</button>'; }
    else { line = T('Not set up for SMS reminders.'); btn = '<button class="btn small" data-act="people:smsagree" data-id="' + esc(p.id) + '">' + T('They agreed to SMS reminders') + '</button>'; }
    return '<p class="hint" style="margin-top:10px"><b>' + T('Reminders by SMS') + '</b> · ' + esc(line) + '</p>' + (btn ? '<p style="margin:6px 0 0">' + btn + '</p>' : '');
  }
  function smsSave(id, on) { S.setRemindPrefs(id, { sms: on }).then(function () { H.render(); H.toast(T('Saved')); }, function (e) { H.toast(e && e.message || T('Couldn’t save it. Please try again.')); }); }
  /* ---------- Edit volunteering: each position has its own line and its own Change, so one never changes another ----------
   * The chips are the same as on Serve and Me (js/serve-choice.js); what is saved goes through Store.addServing and setServing. */
  var vol = null;   // { person, pos, st } while one position is being chosen or changed
  function servingPos(pid) { return S.find('skills', function (k) { return k.personId === pid && S.get('positions', k.positionId); }); }
  function volunteerDialog(p) {
    var sk = servingPos(p.id), teams = Serving.orderTeams(S.list('teams')), have = {};
    sk.forEach(function (k) { have[k.positionId] = k; });
    var mine = '', add = '';
    teams.forEach(function (t) {
      var free = [];
      S.find('positions', function (x) { return x.teamId === t.id; }).forEach(function (x) {
        var k = have[x.id];
        if (!k) { free.push(x); return; }
        mine += '<div class="item vol-row" data-p="' + esc(x.id) + '"><span class="grow"><b>' + esc(x.name) + '</b>' + (k.trainee ? ' <span class="tag grey">' + T('Still learning') + '</span>' : '') +
          '<small>' + esc(t.name) + ' · ' + RosterHelpers.serveChips(k, x) + '</small></span>' +
          '<button type="button" class="btn small" data-act="people:volchange" data-id="' + esc(p.id) + '" data-p="' + esc(x.id) + '">' + T('Change') + '</button>' +
          '<button type="button" class="icon-btn ghost" data-act="people:voloff" data-id="' + esc(p.id) + '" data-p="' + esc(x.id) + '" aria-label="' + esc(T('Remove {name} from {position}', { name: H.name(p), position: x.name })) + '">' + H.icon(H.ICON.x, 18) + '</button></div>';
      });
      if (free.length) add += '<p class="field-l vol-team">' + esc(t.name) + '</p><div class="pchips">' + free.map(function (x) {
        return '<button type="button" class="pchip" data-act="people:voladd" data-id="' + esc(p.id) + '" data-p="' + esc(x.id) + '">' + esc(x.name) + '</button>';
      }).join('') + '</div>';
    });
    var body = !teams.length ? '<p class="note warn">' + T('There are no departments yet. Set them up under {link} first.', { link: '<a href="#/rosters/teams" data-act="hub:close">' + T('Rosters → Departments and positions') + '</a>' }) + '</p>'
      : (mine ? '<div class="list vol-list">' + mine + '</div>' : '<p class="hint">' + T('Not serving in any position yet.') + '</p>') +
        (add ? '<details class="vol-add"' + (mine ? '' : ' open') + '><summary>' + T('Add a position') + '</summary>' + add + '</details>' : '');
    H.modal(H.dialogHead(T('Volunteering: {name}', { name: H.name(p) }), T('Which services they serve at, and in which departments and positions. Rostering uses this.')) +
      '<div class="dlg-body">' + body + '</div><div class="dlg-foot"><button class="btn primary" data-act="people:voldone">' + T('Done') + '</button></div>', T('Volunteering'));
  }
  /** One position: the services and how often, for adding it or changing it. */
  function volunteerChoose(p, positionId) {
    var po = S.get('positions', positionId); if (!po || !canVolunteer()) return;
    var k = servingPos(p.id).filter(function (x) { return x.positionId === positionId; })[0];
    vol = { person: p.id, pos: positionId, st: ServeChoice.start({ pos: po, skill: k }) };
    H.modal(H.dialogHead(po.name, H.name(p)) + '<div class="dlg-body"><div id="vol-how">' + ServeChoice.html(vol.st, 'people') + '</div><p class="note warn" id="vol-err" role="alert" hidden></p></div>' +
      '<div class="dlg-foot"><button class="btn" data-act="people:volunteer" data-id="' + esc(p.id) + '">' + T('Cancel') + '</button><button class="btn primary" data-act="people:volsave">' + T('Save') + '</button></div>', po.name);
    volunteerState();
  }
  /** Save is off, with the reason, until there is a service and a "how often" to save. */
  function volunteerState() {
    var why = ServeChoice.problem(vol.st), err = document.getElementById('vol-err'), go = document.querySelector('#modal [data-act="people:volsave"]');
    if (err) { err.textContent = why; err.hidden = !why; }
    if (go) go.disabled = !!why || !!vol.saving;
  }
  function volunteerSave(el) {
    if (!vol || !canVolunteer() || el.disabled) return;
    var why = ServeChoice.problem(vol.st), err = document.getElementById('vol-err');
    if (why) { if (err) { err.textContent = why; err.hidden = false; } return; }
    var v = vol, p = S.get('people', v.person), have = servingPos(v.person).some(function (k) { return k.positionId === v.pos; });
    v.saving = true; el.disabled = true;
    (have ? S.setServing(v.person, v.pos, ServeChoice.value(v.st)) : S.addServing(v.pos, [v.person], ServeChoice.value(v.st))).then(function () {
      vol = null; H.render(); H.toast(T('Saved')); if (p) volunteerDialog(S.get('people', p.id));
    }, function (e) { v.saving = false; el.disabled = false; if (e && e.message !== 'view only') H.toast(T(e.message), true); });
  }
  /** What taking them off does to their coming scheduled positions (RosterCore.staleParts, as if the record were already gone): the church
   *  office's app clears the drafts nobody has answered, the published ones stay, and the office sees a line about it (Store.unmatched). */
  function volunteerOffLines(p, positionId) {
    var parts = RosterCore.staleParts({ services: S.list('services'), assignments: S.find('assignments', function (a) { return a.personId === p.id && a.positionId === positionId; }),
      skills: S.find('skills', function (k) { return !(k.personId === p.id && k.positionId === positionId); }) }, H.today());
    var clear = parts.clear.length, stay = parts.stay.length, look = parts.look.length, any = clear + stay + look;
    return [T('They won’t be rostered for it any more.'),
      clear ? TN('{n} draft place will be cleared.', '{n} draft places will be cleared.', clear, { n: clear }) : '',
      stay ? TN('{n} published place stays until they tap “I can’t make it”.', '{n} published places stay until they tap “I can’t make it”.', stay, { n: stay }) : '',
      look ? TN('{n} other draft place stays for the church office to look at.', '{n} other draft places stay for the church office to look at.', look, { n: look }) : '',
      any ? T('Nobody is sent a message. The church office sees a line about it.') : T('They aren’t scheduled on a coming date for it. Nobody is sent a message.')
    ].filter(Boolean);
  }
  function volunteerOff(p, positionId) {
    var po = S.get('positions', positionId); if (!po || !canVolunteer()) return;
    var title = T('Take {name} off {position}?', { name: H.name(p), position: po.name });
    H.modal(H.dialogHead(title) + '<div class="dlg-body">' + volunteerOffLines(p, positionId).map(function (x) { return '<p>' + esc(x) + '</p>'; }).join('') + '</div>' +
      '<div class="dlg-foot"><button class="btn" data-act="people:volunteer" data-id="' + esc(p.id) + '">' + T('Cancel') + '</button><button class="btn primary" data-act="people:voloffgo" data-id="' + esc(p.id) + '" data-p="' + esc(positionId) + '">' + T('Yes, take them off') + '</button></div>', title);
  }
  function volunteerOffGo(p, positionId) {
    if (!canVolunteer()) return;
    var po = S.get('positions', positionId) || {};
    if (!S.takeOff(p.id, positionId)) return volunteerDialog(S.get('people', p.id));   // refused (said already), or off it meanwhile
    S.audit('Removed from a team: ' + H.name(p) + ' – ' + po.name, 'people/' + p.id);
    H.render(); H.toast(T('Saved')); volunteerDialog(S.get('people', p.id));
  }

  /* ---------- parents, guardians and collection (children) ---------- */
  function guardiansPanel(p) {
    var ls = links(p.id).sort(function (a, b) { return (b.canConsent - a.canConsent) || (b.primary - a.primary); });
    var nc = S.find('noCollect', function (x) { return x.childId === p.id; });
    if (nc.length && state.ncAudited !== p.id) { state.ncAudited = p.id; S.audit('Viewed collection restrictions for ' + H.name(p), 'people/' + p.id); }
    var tag = function (on, text) { return on ? ' <span class="tag ok">' + text + '</span>' : ''; };
    return '<section class="panel"><div class="row"><h2 class="grow" style="margin:0">' + T('Parents, guardians and collection') + '</h2>' + H.icon(H.ICON.lock, 16) + '</div>' +
      '<p class="hint" style="margin:4px 0 10px">' + esc(T('Who is responsible for {name}, who gives consent, who hears from the church, and who may collect {name}.', { name: p.firstName })) + '</p>' +
      (ls.length ? '<div class="list">' + ls.map(function (l) {
        var a = l.adultId ? S.get('people', l.adultId) : null;
        return '<div class="item" style="flex-wrap:wrap">' + (a ? H.avatar(a, 32) : '') + '<span class="grow" style="min-width:160px"><b>' + (a ? '<a href="#/people/p/' + a.id + '">' + esc(H.name(a)) + '</a>' : esc(l.name || '')) + '</b><small>' + esc(T(l.relationship) + (a ? '' : (l.phone ? ' · ' + l.phone : '') + ' · ' + T('not in Church & Trellis'))) + '</small>' +
          '<span>' + tag(l.canConsent, T('Can give consent')) + tag(l.primary, T('Primary contact')) + tag(l.mayCollect, T('May collect')) + (l.confirmed ? '' : ' <span class="tag warn">' + T('Please confirm') + '</span>') + '</span></span>' +
          '<button class="btn small" data-act="people:link" data-child="' + p.id + '" data-id="' + l.id + '">' + T('Edit') + '</button></div>';
      }).join('') + '</div>' : '<p class="note warn" style="margin:0">' + T('No parent or guardian recorded yet.') + '</p>') +
      (ls.some(function (l) { return !l.confirmed; }) ? '<p class="hint">' + T('These were linked automatically from the household. Check each one and click Edit → Save to confirm.') + '</p>' : '') +
      '<div class="btns" style="margin-top:10px"><button class="btn small" data-act="people:link" data-child="' + p.id + '">' + H.icon(H.ICON.plus, 16) + T('Add a parent, guardian or collector') + '</button></div>' +
      '<h3 style="margin:18px 0 6px;font-size:15px;color:var(--bad)">' + T('Not allowed to collect') + '</h3>' +
      (nc.length ? '<div class="list">' + nc.map(function (x) {
        var who = x.personId ? S.get('people', x.personId) : null;
        return '<div class="item" style="border-left:4px solid var(--bad)"><span class="grow"><b>' + esc(who ? H.name(who) : x.name) + '</b><small>' + esc(x.note || '') + '</small></span><button class="btn small" data-act="people:ncdel" data-id="' + x.id + '">' + T('Remove') + '</button></div>';
      }).join('') + '</div>' : '<p class="muted" style="margin:0">' + T('No one.') + '</p>') +
      '<div class="btns" style="margin-top:8px"><button class="btn small" data-act="people:nc" data-child="' + p.id + '">' + T('Add someone who may not collect') + '</button></div>' +
      '<p class="hint">' + T('Only Administrators, Pastors and Children’s ministry see this. Viewing a collection restriction is logged.') + '</p></section>';
  }
  function adultOptions(sel, exceptId) {
    return S.find('people', function (x) { return x.familyRole !== 'child' && x.active !== false && x.id !== exceptId; }).sort(function (a, b) { return H.name(a).localeCompare(H.name(b)); })
      .map(function (x) { return '<option value="' + x.id + '"' + (x.id === sel ? ' selected' : '') + '>' + esc(H.name(x)) + '</option>'; }).join('');
  }
  function linkDialog(childId, linkId) {
    var c = S.get('people', childId), l = linkId ? S.get('guardians', linkId) : null, isNew = !l;
    l = l || Object.assign({ childId: childId, adultId: '', name: '', phone: '', relationship: 'Mother' }, HS.defaultsFor('Mother'));
    var outside = !l.adultId && !!l.name;
    H.modal(H.dialogHead(isNew ? T('Add a parent, guardian or collector') : T('Edit {name}', { name: linkName(l) }), T('For {name}', { name: H.name(c) })) + '<div class="dlg-body">' +
      '<label class="field req">' + T('Who') + '<select class="findable" id="gl-who"><option value="">' + T('Choose…') + '</option><option value="__out"' + (outside ? ' selected' : '') + '>' + T('Someone not in Church & Trellis…') + '</option>' + adultOptions(l.adultId, childId) + '</select></label>' +
      '<div id="gl-out" class="two"' + (outside ? '' : ' hidden') + '><label class="field req">' + T('Name') + '<input id="gl-name" value="' + esc(l.name || '') + '"></label><label class="field">' + T('Phone') + '<input id="gl-phone" type="tel" value="' + esc(l.phone || '') + '"></label></div>' +
      '<label class="field req">' + esc(T('Relationship to {name}', { name: c.firstName })) + '<select id="gl-rel">' + HS.RELATIONSHIPS.map(function (r) { return '<option value="' + esc(r) + '"' + (l.relationship === r ? ' selected' : '') + '>' + esc(T(r)) + '</option>'; }).join('') + '</select></label>' +
      '<label class="check"><input type="checkbox" id="gl-consent"' + (l.canConsent ? ' checked' : '') + '><span><b>' + T('Can give consent') + '</b><br><span class="muted small">' + esc(T('A parent or legal guardian ({law}). Not step-parents, grandparents or collectors unless they are legal guardians.', { law: PrivacyLaw.forChurch(S.settings()).short })) + '</span></span></label>' +
      '<label class="check"><input type="checkbox" id="gl-primary"' + (l.primary ? ' checked' : '') + '><span><b>' + T('Primary contact') + '</b><br><span class="muted small">' + esc(T('Gets messages from the church about {name}.', { name: c.firstName })) + '</span></span></label>' +
      '<label class="check"><input type="checkbox" id="gl-collect"' + (l.mayCollect ? ' checked' : '') + '><span><b>' + esc(T('May collect {name}', { name: c.firstName })) + '</b><br><span class="muted small">' + esc(T('Can sign {name} out of children’s church.', { name: c.firstName })) + '</span></span></label>' +
      '<p id="gl-err" class="note bad" hidden></p></div><div class="dlg-foot">' + (isNew ? '' : '<button class="btn" style="margin-right:auto" data-act="people:linkdel" data-id="' + l.id + '">' + T('Remove') + '</button>') +
      '<button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn primary" data-act="people:linksave" data-child="' + childId + '" data-id="' + (l.id || '') + '">' + T(isNew ? 'Add' : 'Save') + '</button></div>', T('Parent or guardian'));
    var who = document.getElementById('gl-who'), rel = document.getElementById('gl-rel');
    who.addEventListener('change', function () { document.getElementById('gl-out').hidden = who.value !== '__out'; });
    rel.addEventListener('change', function () { var d = HS.defaultsFor(rel.value); document.getElementById('gl-consent').checked = d.canConsent; document.getElementById('gl-primary').checked = d.primary; document.getElementById('gl-collect').checked = d.mayCollect; });
  }
  function ncDialog(childId) {
    var c = S.get('people', childId);
    H.modal(H.dialogHead(T('Not allowed to collect {name}', { name: c.firstName }), T('Children’s ministry will see an alert. Keep the note short and factual.')) + '<div class="dlg-body">' +
      '<label class="field req">' + T('Who') + '<select class="findable" id="nc-who"><option value="__out">' + T('Someone not in Church & Trellis…') + '</option>' + adultOptions('', childId) + '</select></label>' +
      '<label class="field req" id="nc-name-f">' + T('Name') + '<input id="nc-name"></label>' +
      '<label class="field">' + T('Note') + ' <small>' + T('(e.g. “Court order – call Karen”)') + '</small><input id="nc-note"></label><p id="nc-err" class="note bad" hidden></p></div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn primary danger" data-act="people:ncsave" data-child="' + childId + '">' + T('Save') + '</button></div>', T('Not allowed to collect'));
    var who = document.getElementById('nc-who');
    who.addEventListener('change', function () { document.getElementById('nc-name-f').hidden = who.value !== '__out'; });
  }
  function homeDialog(pid) {
    var p = S.get('people', pid), hs = HS.householdsOf(p);
    var fams = S.list('families').filter(function (f) { return hs.indexOf(f.id) < 0; }).sort(function (a, b) { return H.familyName(a).localeCompare(H.familyName(b)); });
    H.modal(H.dialogHead(T('Another household for {name}', { name: p.firstName }), T('For example, the other parent’s home.')) + '<div class="dlg-body"><label class="field req">' + T('Household') + '<select class="findable" id="hm-f">' +
      fams.map(function (f) { return '<option value="' + f.id + '">' + esc(H.familyName(f)) + '</option>'; }).join('') + '</select></label></div>' +
      '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn primary" data-act="people:savehome" data-id="' + pid + '">' + T('Add') + '</button></div>', T('Another household'));
  }

  /** After a death (Administrators): off future rosters, teams, serving groups and away dates; future leave cancelled;
   *  sign-in removed (app access set to none). Past serving and leave stay, for the church's records. */
  /** After a death: is anything still to undo (future turns, teams, offers, groups, leave, links to children, sign-in)?
   *  People who died before they came into Church & Trellis (e.g. from Elvanto) usually have nothing, so they aren't a to-do. */
  function needsTidy(p) {
    if (!p || !deceased(p) || p.deathTidied) return false;
    var id = p.id, d = p.deceasedAt || H.today(), lv = S.leave();
    return (p.appRole && p.appRole !== 'none') ||
      S.find('assignments', function (a) { var s = S.get('services', a.serviceId); return a.personId === id && (!s || s.date >= d); }).length > 0 ||
      S.find('skills', function (k) { return k.personId === id; }).length > 0 || S.find('serveOffers', function (o) { return o.personId === id; }).length > 0 ||
      S.find('blockouts', function (b) { return b.personId === id && RosterCore.awayNext(b, d); }).length > 0 || S.find('groups', function (g) { return g.memberIds.indexOf(id) >= 0; }).length > 0 ||
      S.find('guardians', function (l) { return l.adultId === id; }).length > 0 || S.find('noCollect', function (x) { return x.personId === id; }).length > 0 ||
      !!(lv && lv.requests.some(function (r) { return r.staffId === id && r.end >= d && (r.status === 'Pending' || r.status === 'Approved') && !r.synthetic; }));
  }
  /** False: nothing was done, as there is no signal (most of it would be refused, and their days away taken out later by themselves). */
  function tidyDeath(id) {
    var p = S.get('people', id); if (!p) return false;
    if (S.offline()) { H.toast(T('You’re offline – this can only be changed once you’re back online.'), true); return false; }
    var d = p.deceasedAt || H.today(), n = 0;
    if (window.CareUI) CareUI.place(p, '', false, 'After a death: ');
    if (window.LifeUI) LifeUI.leaveAll(p, 'After a death: ');
    S.dropTeamLeader(id);   // they lead no serving team any more
    S.find('assignments', function (a) { var s = S.get('services', a.serviceId); return a.personId === id && (!s || s.date >= d); }).forEach(function (a) { S.remove('assignments', a.id); n++; });
    S.find('skills', function (k) { return k.personId === id; }).forEach(function (k) { S.remove('skills', k.id); });
    S.find('serveOffers', function (o) { return o.personId === id; }).forEach(function (o) { S.remove('serveOffers', o.id); });
    S.find('blockouts', function (b) { return b.personId === id && RosterCore.awayNext(b, d); }).forEach(function (b) { S.remove('blockouts', b.id); });
    S.groupsWithout(id);   // serving groups, and teams (a team keeps going without them)
    var lv = S.leave(), cancelled = 0;
    if (lv) lv.requests.forEach(function (r) { if (r.staffId === id && r.end >= d && (r.status === 'Pending' || r.status === 'Approved') && !r.synthetic) { r.status = 'Cancelled'; r.cancelledBy = H.name(H.user()); cancelled++; } });
    if (cancelled) S.saveLeave();
    S.find('guardians', function (l) { return l.adultId === id; }).forEach(function (l) { S.remove('guardians', l.id); });
    S.find('noCollect', function (x) { return x.personId === id; }).forEach(function (x) { S.remove('noCollect', x.id); });
    p = JSON.parse(JSON.stringify(p)); p.appRole = 'none'; p.deathTidied = H.today();
    S.put('people', p, 'Took ' + H.name(p) + ' off rosters (' + n + ' turns), teams and sign-in after their death');
    return true;
  }

  function exportPerson(p) {
    var pick = function (c) { return S.find(c, function (x) { return x.personId === p.id || (x.memberIds && x.memberIds.indexOf(p.id) >= 0); }); };
    // An application they have not sent is theirs alone: somebody else's export says only that it was started (their own has everything)
    var sentOnly = function (a) { return a.status !== 'draft' || (H.user() && H.user().id === p.id) ? a : { personId: a.personId, status: 'draft', note: 'An application was started on ' + H.fmt(String(a.createdAt || H.today()).slice(0, 10), true) + ' and not sent' }; };
    var lv = Store.leave();
    var data = { exportedAt: Store.now(), by: H.name(H.user()), note: 'Everything Church & Trellis holds about this person (' + PrivacyLaw.forChurch(S.settings()).copyRight + ').',
      restricted: H.can('notes') && H.can('medical') ? '' : 'Pastoral notes and children’s medical notes are kept separately and only Pastors / Children’s ministry can read them. Ask them to add these if the request covers them.',
      person: p, family: familyOf(p), households: HS.householdsOf(p).map(function (h) { return S.get('families', h); }),
      responsibleAdults: S.find('guardians', function (l) { return l.childId === p.id || l.adultId === p.id; }), consents: pick('consents'), partnershipApplications: pick('partnerApps').map(sentOnly), pastoralNotes: H.can('notes') ? pick('notes') : undefined, serving: { skills: pick('skills'), assignments: pick('assignments'), groups: pick('groups'), awayDates: pick('blockouts'), offersToServe: pick('serveOffers'), stoppedServing: pick('serveStops'), askedToTakePlaces: S.find('serveSwaps', function (x) { return x.fromId === p.id || x.toId === p.id; }), awayQuestions: S.find('awayAsks', function (q) { return (q.people || []).indexOf(p.id) >= 0; }).map(function (q) { return { from: q.from, to: q.to, answer: (q.free || []).indexOf(p.id) >= 0 ? 'free' : (q.away || []).indexOf(p.id) >= 0 ? 'away' : '' }; }) }, translationSuggestions: pick('wordIdeas'), changesAskedFor: pick('detailChanges'),
      leave: lv ? lv.requests.filter(function (r) { return r.staffId === p.id; }) : [], auditEntries: [] };
    // Their audit entries are asked for now (the audit log isn't loaded with every sign-in): all of them, not only the latest
    var got = S.auditFor ? S.auditFor('people/' + p.id) : Promise.resolve(S.find('audit', function (a) { return a.target === 'people/' + p.id; }));
    var reviews = S.reviewsBy ? S.reviewsBy(p.id) : Promise.resolve([]);   // their library reviews (stars and comments)
    // The songs that hold a key for them (the song library is read only when it is asked for)
    var songs = S.songsOpen().then(function () {
      data.songKeys = !S.songsReady() ? 'The songs could not be fetched, so the keys they sing in are not listed here. Try again with a connection.' :
        S.songs().filter(function (s) { return s.keys && s.keys[p.id]; }).map(function (s) { return { song: s.t || T('(no title)'), key: s.keys[p.id] }; });
    });
    return Promise.all([got.then(function (entries) { data.auditEntries = entries || []; }, function () {}), songs,
      reviews.then(function (r) { data.libraryReviews = (r || []).map(function (x) { return { item: (S.get('books', x.bookId) || {}).title || x.bookId, stars: x.stars, comment: x.text, posted: x.at, hidden: !!x.hidden, nameTakenOff: !!x.former }; }); }, function () {})]).then(function () {
    S.audit('Exported all data held about ' + H.name(p), 'people/' + p.id);
    H.download('church-hub-' + (p.firstName + '-' + p.lastName).toLowerCase().replace(/\W+/g, '-') + '.json', JSON.stringify(data, null, 2));
    H.toast(T('Downloaded everything held about {name}', { name: H.name(p) }));
    });
  }


  /** No home address, but their confirmed spouse or partner (or, for a child, their parents) has one: they probably live
   *  there too. Offered to Administrators and Pastors, who copy it with one tap (Households.addressSuggestions). */
  function sameAddress(p) {
    if (!(H.can('*') || H.can('people.edit')) || !window.Households) return '';
    var sug = Households.addressSuggestions(p, S.list('people'), P.allCouples(), S.list('guardians'));
    if (!sug.length) return '';
    return '<dt>' + F('Home address') + '</dt><dd><span class="muted">' + T('Not recorded') + '</span>' + sug.map(function (x) {
      var o = S.get('people', x.from), lines = addressLines({ address: x.address });
      return '<div class="note info" style="margin:6px 0 0;padding:8px 10px">' + esc(T('Probably the same as {name}:', { name: H.name(o) })) + '<br><b>' + lines.map(esc).join(', ') + '</b><br>' +
        '<button class="btn small" style="margin-top:6px" data-act="people:copyaddress" data-id="' + esc(p.id) + '" data-from="' + esc(x.from) + '">' + T('Use this address') + '</button></div>';
    }).join('') + '</dd>';
  }
  Object.assign(P.actions, {
    groups: function (el) { groupsDialog(S.get('people', el.dataset.id)); },
    groupssave: function (el) { saveGroups(el, false); },
    autogroups: function (el) { saveGroups(el, true); },
    copyaddress: function (el) {
      var p = S.get('people', el.dataset.id), o = S.get('people', el.dataset.from);
      if (!p || !o || !o.address || !(H.can('*') || H.can('people.edit'))) return;
      var x = JSON.parse(JSON.stringify(p)); x.address = JSON.parse(JSON.stringify(o.address));
      S.put('people', x, 'Home address of ' + H.name(p) + ' copied from ' + H.name(o) + ' (same home)');
      if (window.CareUI) CareUI.sync(p.id);   // their care group card shows the address
      H.render(); H.toast(T('Address copied'));
    },
    photo: function (el) {
      // A photo already there opens in the adjust window (move, zoom, or choose a new one); no photo yet goes straight to choosing one
      var p = S.get('people', el.dataset.id), f = document.getElementById('pp-photo');
      if (!p || !canPhoto(p)) return;
      if (!p.photo) { if (f) f.click(); return; }
      S.photo(p.id).then(function (d) {
        if (!/^data:image\/(jpeg|png|webp);base64,/.test(d || '')) { if (f) f.click(); return; }
        return H.cropPhoto(d, { current: true }).then(function (data) {
          return S.setPhoto(p.id, data, 'Changed the photo of ' + H.name(p)).then(function () { H.render(); H.toast(T('Photo saved')); });
        });
      }).catch(function () { H.toast(T('That file isn’t a picture Church & Trellis can read. Try a JPG or PNG photo.'), true); });
    },
    nophoto: function (el) {
        var p = S.get('people', el.dataset.id); if (!p) return;
        S.setPhoto(p.id, null, 'Removed the photo of ' + H.name(p)).then(function () { H.render(); H.toast(T('Photo removed')); });
      },
    export: function (el) { exportPerson(S.get('people', el.dataset.id)); },
    tidydeath: function (el) { if (!tidyDeath(el.dataset.id)) return; H.render(); H.toast(T('Taken off rosters, departments, leave and sign-in')); },
    addhome: function (el) { homeDialog(el.dataset.id); },
    savehome: function (el) {
        var p = JSON.parse(JSON.stringify(S.get('people', el.dataset.id))), f = document.getElementById('hm-f').value; if (!f) return;
        p.householdIds = (p.householdIds || []).concat([f]);
        S.put('people', p, H.name(p) + ' also lives in ' + H.familyName(S.get('families', f))); H.closeModal(); H.render(); H.toast(T('Added'));
      },
    unhome: function (el) {
        if (!H.confirmBtn(el, T('Click again to remove'))) return;
        var p = JSON.parse(JSON.stringify(S.get('people', el.dataset.id)));
        p.householdIds = (p.householdIds || []).filter(function (h) { return h !== el.dataset.f; });
        S.put('people', p, H.name(p) + ' no longer lives in another household'); H.render();
      },
    link: function (el) { linkDialog(el.dataset.child, el.dataset.id); },
    linksave: function (el) {
        var who = document.getElementById('gl-who').value, err = document.getElementById('gl-err'), name = document.getElementById('gl-name').value.trim();
        if (!who || (who === '__out' && !name)) { err.textContent = T('Choose the person, or type the name of someone not in Church & Trellis.'); err.hidden = false; return; }
        var childId = el.dataset.child, id = el.dataset.id;
        if (who !== '__out' && links(childId).some(function (l) { return l.adultId === who && l.id !== id; })) { err.textContent = T('That person is already listed for this child.'); err.hidden = false; return; }
        var l = id ? JSON.parse(JSON.stringify(S.get('guardians', id))) : { childId: childId };
        l.adultId = who === '__out' ? '' : who; l.name = who === '__out' ? name : ''; l.phone = who === '__out' ? document.getElementById('gl-phone').value.trim() : '';
        l.relationship = document.getElementById('gl-rel').value; l.canConsent = document.getElementById('gl-consent').checked;
        l.primary = document.getElementById('gl-primary').checked; l.mayCollect = document.getElementById('gl-collect').checked; l.confirmed = true;
        S.put('guardians', l, (id ? 'Updated ' : 'Added ') + l.relationship.toLowerCase() + ' of ' + H.name(S.get('people', childId)));
        H.closeModal(); H.render(); H.toast(T('Saved'));
      },
    linkdel: function (el) {
        if (!H.confirmBtn(el, T('Click again to remove'))) return;
        var l = S.get('guardians', el.dataset.id);
        S.remove('guardians', l.id, 'Removed ' + linkName(l) + ' as ' + l.relationship.toLowerCase() + ' of ' + H.name(S.get('people', l.childId))); H.closeModal(); H.render();
      },
    nc: function (el) { ncDialog(el.dataset.child); },
    ncsave: function (el) {
        var who = document.getElementById('nc-who').value, name = document.getElementById('nc-name').value.trim(), note = document.getElementById('nc-note').value.trim(), err = document.getElementById('nc-err');
        if (who === '__out' && !name) { err.textContent = T('Type their name, or choose them from the list.'); err.hidden = false; return; }
        var childId = el.dataset.child;
        S.put('noCollect', { childId: childId, personId: who === '__out' ? '' : who, name: who === '__out' ? name : '', note: note }, 'Added a collection restriction for ' + H.name(S.get('people', childId)));
        // Someone who may not collect can't also be listed as allowed to collect
        if (who !== '__out') links(childId).filter(function (l) { return l.adultId === who && l.mayCollect; }).forEach(function (l) { l = JSON.parse(JSON.stringify(l)); l.mayCollect = false; S.put('guardians', l); });
        H.closeModal(); H.render(); H.toast(T('Saved – Children’s ministry will see an alert'));
      },
    ncdel: function (el) {
        if (!H.confirmBtn(el, T('Click again to remove'))) return;
        var x = S.get('noCollect', el.dataset.id);
        S.remove('noCollect', x.id, 'Removed a collection restriction for ' + H.name(S.get('people', x.childId))); H.render();
      },
    medical: function (el) {
        var p = S.get('people', el.dataset.id), m = p.medical || {};
        H.modal(H.dialogHead(T('Medical notes for {name}', { name: H.name(p) }), T('Only Children’s ministry can see these. Keep it to what leaders need for safety.')) +
          '<div class="dlg-body"><label class="field">' + T('Allergies') + '<input id="md-a" value="' + esc(m.allergies || '') + '" placeholder="' + esc(T('e.g. Nuts (carries an EpiPen)')) + '"></label>' +
          '<label class="field">' + T('Other notes') + '<textarea id="md-n" rows="3" placeholder="' + esc(T('e.g. Asthma pump in bag')) + '">' + esc(m.notes || '') + '</textarea></label><p id="md-err" class="note bad" hidden></p></div>' +
          '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn save" data-act="people:savemedical" data-id="' + p.id + '">' + T('Save') + '</button></div>', T('Medical notes'));
      },
    savemedical: function (el) {
        var p = JSON.parse(JSON.stringify(S.get('people', el.dataset.id))), a = document.getElementById('md-a').value.trim(), n = document.getElementById('md-n').value.trim();
        if ((a || n) && !hasConsent(p.id, 'Children’s medical notes')) {
          var e = document.getElementById('md-err'); e.textContent = T('A parent or guardian must agree first ({law}). Ask a Pastor or the church office to record their consent on the profile of {name}.', { law: PrivacyLaw.forChurch(S.settings()).short, name: p.firstName }); e.hidden = false; return;
        }
        if (a || n) p.medical = { allergies: a, notes: n }; else delete p.medical;
        S.put('people', p, 'Updated children’s medical notes of ' + H.name(p));
        H.closeModal(); H.render(); H.toast(T('Medical notes saved'));
      },
    onote: function (el) {
        var t = document.getElementById('on-text').value.trim(); if (!t) return;
        var p = S.get('people', el.dataset.id);
        S.put('officeNotes', { personId: p.id, text: t, by: H.name(H.user()), at: H.today() }, 'Added a church office note for ' + H.name(p));
        H.render(); H.toast(T('Note saved'));
      },
    delonote: function (el) {
        if (!H.confirmBtn(el, T('Click again to delete'))) return;
        var n = S.get('officeNotes', el.dataset.id); if (!n) return;
        S.remove('officeNotes', n.id, 'Deleted a church office note for ' + H.name(S.get('people', n.personId)));
        H.render(); H.toast(T('Note deleted'));
      },
    givecode: function (el) {
        var p = S.get('people', el.dataset.id); if (!codeable(p)) return;
        H.modal(H.dialogHead(T('Give a sign-in code'), H.name(p)) + '<div class="dlg-body"><p style="margin-top:0">' + esc(T('For {name} to sign in without an email address. With the code they choose an 8-digit PIN, then sign in on any phone with their cellphone number and PIN. The code works once, for 14 days.', { name: P.known(p) })) + '</p>' +
          '<p class="note warn">' + esc(T('Give it only to {name}: whoever has the code can sign in as them.', { name: P.known(p) })) + '</p>' +
          '<p class="muted">' + esc(T('If they already sign in with a PIN, it stops working now, and they choose a new one with this code.')) + '</p></div>' +
          '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn primary" data-act="people:makecode" data-id="' + p.id + '">' + T('Make the code') + '</button></div>', T('Give a sign-in code'));
      },
    makecode: function (el) {
        var p = S.get('people', el.dataset.id); if (!codeable(p)) return;
        el.disabled = true;
        var name = (P.known(p) + ' ' + (p.lastName || '').slice(0, 1) + '.').trim();
        Store.codeGive(p.id, name, p.mobile || '', (Countries.church(S.settings()) || {}).dial || '').then(function (r) {
          S.audit('Gave a sign-in code to ' + H.name(p), 'people/' + p.id);   // never the code itself
          if (!p.appFirstSeen && P.markAppInvited) P.markAppInvited([p], false);   // a code is an invitation to Church & Trellis (People → Invitations)
          var link = codeLink(r.code), until = H.fmt(new Date(r.expires).toISOString().slice(0, 10), true);
          slip = '<div class="code-slip print"><p><b>' + esc((S.settings() || {}).churchName || 'Church & Trellis') + '</b> · Church & Trellis</p><h1>' + esc(H.name(p)) + '</h1>' +
            '<div class="code-qr">' + QR.svg(link, { px: 220 }) + '</div><p class="code-big">' + esc(showCode(r.code)) + '</p><p>' +
            esc(T('Scan it with the phone’s camera, or open Church & Trellis → I have a sign-in code. Works once, until {date}.', { date: until })) + '</p></div>';
          var num = p.mobile ? Library.intl(p.mobile, (Countries.church(S.settings()) || {}).dial) : '';
          var text = T('Hello {name}, here is your sign-in for Church & Trellis. Tap the link on your phone (it works once, until {date}): {link}', { name: P.known(p), date: until, link: link });
          H.modal(H.dialogHead(T('Sign-in code for {name}', { name: H.name(p) })) + '<div class="dlg-body code-slip">' +
            '<div class="code-qr">' + QR.svg(link, { px: 180 }) + '</div><p class="code-big">' + esc(showCode(r.code)) + '</p>' +
            '<p class="muted" style="text-align:center">' + esc(T('Scan it with the phone’s camera, or open Church & Trellis → I have a sign-in code. Works once, until {date}.', { date: until })) + '</p>' +
            '<p class="hint" style="text-align:center">' + T('Once you close this, the code can’t be shown again – give a new one if it’s lost.') + '</p></div>' +
            '<div class="dlg-foot"><a class="btn" href="https://wa.me/' + esc(num) + '?text=' + encodeURIComponent(text) + '" target="_blank" rel="noopener">' + T('Send by WhatsApp') + '</a>' +
            '<button class="btn" data-act="people:printcode">' + T('Print') + '</button><button class="btn primary" data-act="hub:close">' + T('Done') + '</button></div>', T('Sign-in code'));
        }, function (e) { el.disabled = false; H.toast(T('Couldn’t make the code ({code}).', { code: (e && e.code) || 'error' }), true); });
      },
    printcode: function () {
        if (!slip) return;
        var box = document.getElementById('print-only') || document.body.appendChild(Object.assign(document.createElement('div'), { id: 'print-only' }));
        box.className = 'app'; box.innerHTML = slip;
        document.documentElement.classList.add('printing');
        var done = function () { document.documentElement.classList.remove('printing'); box.innerHTML = ''; };
        window.addEventListener('afterprint', done, { once: true });
        try { window.print(); } catch (e) { done(); H.toast(T('Printing works best from a computer.'), true); }
      },
    /** How someone signs in with a number and PIN (Administrators): the number, when it was set up, and Switch off. */
    phones: function (el) {
        var p = S.get('people', el.dataset.id); if (!p) return;
        H.modal(H.dialogHead(T('Cellphone sign-in'), H.name(p)) + '<div class="dlg-body" id="ph-list"><p class="muted">' + T('Loading…') + '</p></div><div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Close') + '</button></div>', T('Cellphone sign-in'));
        Store.devicesOf(p.id).then(function (ds) {
          var box = document.getElementById('ph-list'); if (!box) return;
          box.innerHTML = ds.length ? '<p class="muted" style="margin-top:0">' + esc(T('How {name} signs in with a number and PIN. Switch it off if their phone is lost or the number is no longer theirs.', { name: P.known(p) })) + '</p><div class="list">' + ds.map(function (d) {
            var church = /^c\d/.test(d.login), digits = String(d.login || '').replace(/\D/g, '');
            var what = church ? T('Church number {number}', { number: digits.slice(0, 3) + ' ' + digits.slice(3) }) : digits ? T('Cellphone number ending {last}', { last: digits.slice(-4) }) : T('Phone');
            return '<div class="item"><span class="grow"><b>' + esc(what) + '</b><small>' + esc(T('Set up {date}', { date: d.linkedAt ? H.fmt(String(d.linkedAt).slice(0, 10), true) : '?' })) + '</small></span>' +
              '<button class="btn small" data-act="people:unphone" data-id="' + esc(d.id) + '" data-p="' + p.id + '">' + T('Switch off') + '</button></div>';
          }).join('') + '</div>' : '<p class="muted" style="margin-top:0">' + esc(T('{name} doesn’t sign in with a number and PIN yet. Give a sign-in code to set it up.', { name: P.known(p) })) + '</p>';
        }, function () { var box = document.getElementById('ph-list'); if (box) box.innerHTML = '<p class="note bad">' + T('Couldn’t load the cellphone sign-in.') + '</p>'; });
      },
    unphone: function (el) {
        if (!H.confirmBtn(el, T('Click again to switch off'))) return;
        var p = S.get('people', el.dataset.p);
        Store.deviceRemove(el.dataset.id).then(function () {
          S.audit('Switched off the PIN sign-in of ' + H.name(p), 'people/' + p.id);
          var row = el.closest('.item'); if (row) row.remove(); H.toast(T('PIN sign-in switched off'));
        }, function () { H.toast(T('Couldn’t switch it off.'), true); });
      },
    showid: function (el) {
        var p = S.get('people', el.dataset.id), box = document.getElementById('pp-idn');
        Store.idNumber(p.id).then(function (v) {
          if (!isMe(p)) S.audit('Viewed the ID number of ' + H.name(p), 'people/' + p.id);
          state.idShown = { id: p.id, value: v };
          var b = box && box.querySelector('[data-act="people:showid"]'); if (b) b.outerHTML = '<b class="idn">' + esc(v || T('Not recorded')) + '</b>';
        }, function () { H.toast(T('Couldn’t load the ID number'), true); });
      },
    editid: function (el) {
        var p = S.get('people', el.dataset.id), known = state.idShown && state.idShown.id === p.id ? state.idShown.value : '';
        H.modal(H.dialogHead(T('ID number of {name}', { name: H.name(p) }), T('Administrators only. Keep it only if the church still needs it ({law}).', { law: PrivacyLaw.forChurch(S.settings()).short })) + '<div class="dlg-body">' +
          '<label class="field">' + T('ID number') + '<input id="idn-v" inputmode="numeric" autocomplete="off" value="' + esc(known) + '" placeholder="' + (known ? '' : esc(T('Leave empty to keep the current one'))) + '"><small>' + T('South African ID numbers have 13 digits. Passport numbers are fine too.') + '</small></label>' +
          '<label class="check"><input type="checkbox" id="idn-del"><span>' + T('Remove the ID number') + '</span></label><p id="idn-err" class="note bad" hidden></p></div>' +
          '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn save" data-act="people:saveid" data-id="' + p.id + '">' + T('Save') + '</button></div>', T('ID number'));
      },
    saveid: function (el) {
        var p = S.get('people', el.dataset.id), v = document.getElementById('idn-v').value.replace(/[\s-]/g, ''), del = document.getElementById('idn-del').checked, err = document.getElementById('idn-err');
        if (!del && !v) { H.closeModal(); return; }
        if (!del && !/^[A-Za-z0-9]{5,20}$/.test(v)) { err.textContent = T('That doesn’t look like an ID or passport number.'); err.hidden = false; return; }
        Store.setIdNumber(p.id, del ? '' : v, (del ? 'Removed the ID number of ' : 'Changed the ID number of ') + H.name(p));
        state.idShown = null; H.closeModal(); H.render(); H.toast(T(del ? 'ID number removed' : 'ID number saved'));
      },
    note: function (el) {
        var t = document.getElementById('pn-text').value.trim(); if (!t) return;
        S.put('notes', { personId: el.dataset.id, text: t, by: H.name(H.user()), at: H.today() }, 'Added a pastoral note');
        H.render(); H.toast(T('Note saved'));
      },
    volunteer: function (el) { volunteerDialog(S.get('people', el.dataset.id)); },
    smsagree: function (el) { smsSave(el.dataset.id, true); },
    smsstop: function (el) { smsSave(el.dataset.id, false); },
    voldone: function () { H.closeModal(); },
    volchange: function (el) { volunteerChoose(S.get('people', el.dataset.id), el.dataset.p); },
    voladd: function (el) { volunteerChoose(S.get('people', el.dataset.id), el.dataset.p); },
    choose: function (el) { if (!vol) return; ServeChoice.redraw(vol.st, el, document.getElementById('vol-how'), 'people'); volunteerState(); },
    volsave: function (el) { volunteerSave(el); },
    voloff: function (el) { volunteerOff(S.get('people', el.dataset.id), el.dataset.p); },
    voloffgo: function (el) { volunteerOffGo(S.get('people', el.dataset.id), el.dataset.p); },

  });

  Object.assign(P, { adultOptions: adultOptions, canPhoto: canPhoto, coupleLine: coupleLine, coupleTodo: coupleTodo, coupleWord: coupleWord, exportPerson: exportPerson, guardiansPanel: guardiansPanel, homeDialog: homeDialog, leaveButton: leaveButton, linkDialog: linkDialog, ncDialog: ncDialog, needsTidy: needsTidy, codeable: codeable, renderPerson: renderPerson, tidyDeath: tidyDeath, volunteerDialog: volunteerDialog, volunteerPanel: volunteerPanel, wedOf: wedOf });
})(PeopleParts);
