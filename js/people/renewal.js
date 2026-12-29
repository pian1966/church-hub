/* Church & Trellis – People: the yearly membership renewal (People → Membership renewal, #/people/renewal; membership step 3).
 *
 * The office (Administrators and Pastors) sends the renewal letter (Settings → Templates) as one Message to every Church Partner,
 * once a year. From then until the year ends each Church Partner has a card on Me: check your details, then "My details are
 * right – renew". That is one line in the consent register, the same whether the person tapped it or told the office:
 *   { personId, purpose: 'Membership renewal', given: true, date, method: 'Changed in the app' | 'Told the church office', recordedBy }
 * settings.renewal = { year, sentAt, by (person id), mailed (true: the letter also went by email) }: the reminder last sent. A renewal counts for that year when it is dated
 * from 1 January of it (or from the day it was sent, when that was earlier) to 31 December. Sent in December, it is for the
 * year about to start. Someone accepted as a Church Partner since then has only just joined and is not asked.
 * Nothing happens by itself to someone who does not renew: the office sees who has not, reminds them and decides. No screen
 * says otherwise. The office's page copies each newer renewal date to "Partnership last updated". docs/POPIA.md. */
(function (P) {
  'use strict';
  var H = Hub, esc = H.esc, S = Store, T = I18n.t, TN = I18n.tn;
  var TX = function (s) { return s; };   // a text kept in a list, translated where it is shown (the language test checks it)
  var PURPOSE = 'Membership renewal', BY_OFFICE = TX('Told the church office'), state = P.state;
  var HOW = TX('To renew, open Me in Church & Trellis: check your details, then tap My details are right – renew. If you don’t use Church & Trellis, tell the church office.');
  var HOW_LETTER = TX('To renew, check that your details are right and tell the church office.');
  var again = null;     // the email that was refused, for Try again
  var copied = false;   // one batch of dates each time the page is opened

  function canReview() { return H.can('*') || H.can('people.edit'); }   // Administrators and Pastors
  /** The reminder's year and date are kept in the church's settings: Administrators, and Pastors with the "settings" tick. */
  function maySend() { return canReview() && (H.can('*') || H.can('settings.manage')); }
  function quiet() { return !!S.preview() || S.offline() || S.quotaView(); }

  /* ---------- the year ---------- */
  function thisYear() { return +H.today().slice(0, 4); }
  /** The year a reminder sent today is for. */
  function nextYear() { return thisYear() + (H.today().slice(5, 7) === '12' ? 1 : 0); }
  function last() { return (S.settings() || {}).renewal || null; }
  /** The reminder that is running now (its year has not ended), or null. */
  function running() { var r = last(); return r && r.year >= thisYear() ? r : null; }
  /** Is this year's (in December: next year's) reminder still to be sent? */
  function due() { var r = last(); return !r || r.year < nextYear(); }
  function upcoming() { return { year: nextYear(), sentAt: H.today() }; }
  function from(r) { var first = r.year + '-01-01', sent = String(r.sentAt || '').slice(0, 10); return sent && sent < first ? sent : first; }

  /* ---------- who, and who has renewed ---------- */
  function isPartner(p) { return !!p && p.category === 'Church Partner' && p.familyRole !== 'child' && p.active !== false && !p.binnedAt && !p.mergedInto && !P.deceased(p); }
  /** Church Partners, as a Message to "Church Partners" reaches them. */
  function partners() { return Msg.recipients('partners', '', { people: S.list('people') }).map(function (id) { return S.get('people', id); }).filter(isPartner); }
  /** …those this reminder asks: not someone accepted since it began. */
  function asked(r) { var f = from(r); return partners().filter(function (p) { return !(p.partnerSince && p.partnerSince >= f); }).sort(P.SORTS.first.cmp); }
  /** Each person's renewal lines, newest first. */
  function lines() {
    return P.memo('renewals', function () {
      var ix = {};
      S.list('consents').forEach(function (c) { if (c.purpose === PURPOSE && c.given && !c.withdrawnAt) (ix[c.personId] = ix[c.personId] || []).push(c); });
      Object.keys(ix).forEach(function (k) { ix[k].sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; }); });
      return ix;
    });
  }
  function latest(pid) { return (lines()[pid] || [])[0] || null; }
  /** Their renewal for this reminder's year, or null. */
  function renewal(pid, r) { var f = from(r), to = r.year + '-12-31'; return (lines()[pid] || []).filter(function (c) { return c.date >= f && c.date <= to; })[0] || null; }
  function record(p, method, why) {
    S.put('consents', { personId: p.id, purpose: PURPOSE, given: true, date: H.today(), method: method, recordedBy: H.name(H.user()), guardianId: '' }, why);
  }

  /* ---------- the letter ---------- */
  /** The template's {church}, {year} and {firstName} filled in; firstName left out keeps {firstName} (an email fills it for each person). */
  function filled(text, year, firstName) {
    var church = (S.settings() || {}).churchName || '';
    return String(text || '').replace(/\{church\}/g, function () { return church; }).replace(/\{year\}/g, String(year))
      .replace(/\{firstName\}/g, function () { return firstName === undefined ? '{firstName}' : firstName; });
  }
  /** Messages show plain text: the formatting marks are taken out. */
  function plain(text) { return text.replace(/\*\*|__/g, '').replace(/^[ \t]*#{1,3}[ \t]+/gm, ''); }
  function subject(year, name) { return plain(filled(P.templateOf('renewal').subject, year, name)); }
  function body(year, name) { return plain(filled(P.templateOf('renewal').text, year, name)) + '\n\n' + T(HOW); }
  /** The letter as one Message to these Church Partners. id: the year's first, so that a second phone can't send it again. */
  function send(ids, year, id, why) {
    var u = H.user(), to = T('friends');
    var m = Msg.make({ kind: 'partners', groupId: '', name: 'Church Partners' }, subject(year, to), body(year, to), S.get('people', u.id) || u, { people: S.list('people') }, ids);
    if (m.error) { H.toast(T('The Message could not be sent. Print letters instead.'), true); return false; }
    if (id) m.id = id;
    S.put('messages', m, why);
    return true;
  }
  /* The letter by email too: offered while email to groups is on (MailOut, and the Store's mailWho and mailQueue). */
  function emailReady() { return !!(window.MailOut && S.mailWho && S.mailQueue); }
  function getsEmail(p) { return emailReady() && !!p.email && P.hasConsent(p.id, 'Email') && String(p.emailBounced || '').toLowerCase() !== p.email.toLowerCase(); }
  function signsIn(p) { return H.isOn('messages') && !!p.appRole && p.appRole !== 'none' && !!p.appFirstSeen; }
  /** Printed letters: for those who have not renewed and neither sign in nor got the email (only when this reminder did go by email). */
  function lettersFor(list, r) { return list.filter(function (p) { return !renewal(p.id, r) && !signsIn(p) && !(r.mailed && getsEmail(p)); }); }

  /* ---------- the office's page ---------- */
  function renderRenewal() {
    var back = '<a class="crumb" href="#/people">' + H.icon(H.ICON.back, 16) + T('People') + '</a>';
    if (!canReview()) return back + '<p class="empty">' + T('This is for Administrators and Pastors.') + '</p>';
    var r = running(), list = asked(r || upcoming());
    var yes = r ? list.filter(function (p) { return renewal(p.id, r); }) : [], no = r ? list.filter(function (p) { return !renewal(p.id, r); }) : [];
    var main = due() && maySend() && partners().length ? '<button class="btn primary" data-act="people:rnsend">' + T('Send the reminder') + '</button>' : '';
    var more = [];
    if (no.length && H.isOn('messages')) {
      if (main) more.push('<button class="btn" data-act="people:rnremind">' + T('Remind those who have not') + '</button>');
      else main = '<button class="btn primary" data-act="people:rnremind">' + T('Remind those who have not') + '</button>';
    }
    if (r && lettersFor(no, r).length) more.push('<button class="btn" data-act="people:rnprint">' + T('Print letters') + '</button>');
    var html = back + '<div class="page-head"><div><h1>' + T('Membership renewal') + '</h1><p class="lead">' + T('Once a year, Church Partners renew their membership and check their details.') + '</p></div>' +
      (main || more.length ? '<div class="btns">' + main + (more.length ? H.menu(T('More'), more) : '') + '</div>' : '') + '</div>';
    if (due()) html += '<p class="note info">' + esc(T('No reminder for {year} has been sent yet.', { year: nextYear() })) + (maySend() ? '' : ' ' + T('An Administrator sends the reminder.')) + '</p>';
    if (!r) return html;
    var by = r.by && S.get('people', r.by);
    html += '<p class="muted">' + esc(T('Reminder for {year} sent on {date} by {name}.', { year: r.year, date: H.fmt(r.sentAt, true), name: by ? H.name(by) : T('Someone') })) + '</p>';
    var tab = state.rnTab === 'yes' ? 'yes' : 'no';
    var chip = function (k, label) { return '<button data-act="people:rntab" data-tab="' + k + '" class="' + (tab === k ? 'on' : '') + '" aria-pressed="' + (tab === k) + '">' + label + '</button>'; };
    html += '<nav class="seg" id="rn-tabs">' + chip('yes', T('Renewed {n}', { n: yes.length })) + chip('no', T('Not yet {n}', { n: no.length })) + '</nav>';
    var shown = tab === 'yes' ? yes : no;
    if (!shown.length) return html + '<p class="empty">' + (tab === 'yes' ? T('Nobody has renewed yet.') : T('Everyone has renewed.')) + '</p>';
    return html + '<div class="list" id="rn-list" style="margin-top:12px">' + shown.map(function (p) {
      var c = renewal(p.id, r);
      var small = c ? T('Renewed {date}', { date: H.fmt(c.date, true) }) + (c.method === BY_OFFICE ? ' · ' + T(BY_OFFICE) : '') : p.mobile || '';
      return '<div class="item">' + H.avatar(p, 32) + '<span class="grow"><a href="#/people/p/' + p.id + '"><b>' + esc(H.name(p)) + '</b></a><small>' + esc(small) + '</small></span>' +
        (c ? '' : '<button class="btn small" data-act="people:rnmark" data-id="' + p.id + '">' + T('Mark as renewed') + '</button>') + '</div>';
    }).join('') + '</div>';
  }
  function sendWindow() {
    var year = nextYear(), ids = asked(upcoming()), title = T('Send the reminder');
    H.modal(H.dialogHead(title, T('Membership renewal') + ' ' + year) + '<div class="dlg-body">' +
      (H.isOn('messages') ? '<p style="margin-top:0">' + TN('The renewal letter goes as a Message to {n} Church Partner.', 'The renewal letter goes as a Message to {n} Church Partners.', ids.length) + ' ' + esc(T('Their Me page then asks them to renew for {year}.', { year: year })) + '</p>'
        : '<p class="note warn" style="margin-top:0">' + T('Messages is switched off, so no Message goes out. The card on Me still appears: print letters for the others.') + '</p>') +
      (emailReady() ? '<label class="check" id="rn-email" hidden><input type="checkbox" id="rn-mail" checked><span></span></label>' : '') +
      '<details class="sub"><summary>' + T('Read the letter') + '</summary><p data-own-words><b>' + esc(subject(year, T('friends'))) + '</b></p><p data-own-words style="white-space:pre-line">' + esc(body(year, T('friends'))) + '</p></details>' +
      (H.can('*') || H.can('settings.manage') ? '<p><a href="#/settings/emails" data-act="hub:close">' + T('Change the wording') + '</a></p>' : '') +
      '</div><div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn primary" data-act="people:rngosend">' + T('Send') + '</button></div>', title);
    // Those the Message asks, not everyone in the group: someone accepted since the reminder began has nothing to renew
    if (emailReady()) Promise.resolve(S.mailWho({ kind: 'ids', id: '', ids: ids.map(function (p) { return p.id; }) }, { purpose: 'Email' })).then(function (w) {
      var n = ((w && w.to) || []).reduce(function (sum, x) { return sum + 1 + (x.also || []).length; }, 0), row = document.getElementById('rn-email');
      if (row && n) { row.querySelector('span').textContent = T('and by email to {n} who agreed', { n: n }); row.hidden = false; }
    }, function () { /* not offered */ });
  }
  function sendEmail(year, ids) {
    return S.mailQueue({ kind: 'renewal', subject: filled(P.templateOf('renewal').subject, year), text: filled(P.templateOf('renewal').text, year) + '\n\n' + T(HOW), lang: I18n.get(), group: { kind: 'partners', id: '', name: 'Church Partners' } }, ids, []);
  }
  /** The letter by email, after the rest of the reminder. "Reminder sent" only once the Store has taken it; a refusal is told in the Store's words and
   *  stays on the screen. messaged: the Message went (said in the window); quiet: it was refused, and that has been said. */
  function emailLetter(year, ids, messaged, quiet) {
    var mail;   // the email's own answer: H.busy also waits for whatever else is being saved, and that must not look like a refused email
    H.busy(null, function () { mail = Promise.resolve().then(function () { return sendEmail(year, ids); }); return mail.catch(function () {}); }).then(function () { return mail; }, function () { return mail; }).then(function () {
      var r = last();
      if (r && r.year === year) S.setSettings({ renewal: Object.assign({}, r, { mailed: true }) });   // refused: only a letter too many is printed
      H.render(); if (!quiet) H.toast(T('Reminder sent'));
    }, function (e) {
      var unsure = !!e && e.code === 'unsure', title = T('Send the reminder');
      again = { year: year, ids: ids, messaged: messaged, quiet: quiet };
      H.render();
      H.modal(H.dialogHead(title, T('Membership renewal') + ' ' + year) + '<div class="dlg-body">' + (messaged ? '<p style="margin-top:0">' + T('The Message was sent.') + '</p>' : '') +
        '<p class="note bad" role="alert">' + esc(T((e && e.code && e.message) || TX('This email wasn’t sent. Please try again.'))) + '</p>' +
        (unsure ? '' : '<p>' + T('If it still doesn’t work, write to the Church Partners under Email a group, or print letters.') + '</p>') + '</div>' +
        '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Close') + '</button>' +
        (unsure ? '<a class="btn primary" data-act="hub:close" href="#/people/mail/sent">' + T('Look under Sent') + '</a>' : '<button class="btn primary" data-act="people:rnmailagain">' + T('Try again') + '</button>') + '</div>', title);
    });
  }
  function printLetters() {
    var r = running(); if (!r || !canReview()) return;
    var list = lettersFor(asked(r), r); if (!list.length) return;
    var t = P.templateOf('renewal'), church = (S.settings() || {}).churchName || '';
    S.audit('Printed membership renewal letters: ' + list.length, 'people');
    P.printOnly(list.map(function (p) {
      var first = p.preferredName || p.firstName || '';
      return '<div class="rn-letter" data-own-words><p class="rn-to">' + [H.name(p)].concat(P.addressLines(p)).map(esc).join('<br>') + '</p><p class="rn-from">' + esc(church) + '<br>' + esc(H.fmt(H.today(), true)) + '</p>' +
        '<h1>' + esc(filled(t.subject, r.year, first)) + '</h1>' + RichText.html(filled(t.text, r.year, first)) + '<p>' + esc(T(HOW_LETTER)) + '</p></div>';
    }).join(''), 'letters');
  }

  /* ---------- "Partnership last updated": each newer renewal date, 50 people at most each time the page is opened ---------- */
  function copyDates() {
    if (copied || location.hash !== '#/people/renewal' || !canReview() || quiet()) return;
    var list = partners().filter(function (p) {
      var c = latest(p.id);
      return !!c && c.date > String(p.partnerUpdated || '') && !(p.partnerSince && c.date < p.partnerSince);
    }).slice(0, 50);
    if (!list.length) return;
    copied = true;
    list.forEach(function (p) { var q = JSON.parse(JSON.stringify(p)); q.partnerUpdated = latest(p.id).date; S.put('people', q); });
    S.audit('Copied membership renewal dates to "Partnership last updated": ' + list.length, 'people');
    H.render();
  }
  if (typeof window !== 'undefined') window.addEventListener('hashchange', function () { copied = false; state.rnTab = ''; });

  /* ---------- elsewhere: Me, a person's page, Home's to-do, the People page ---------- */
  /** On Me: renew, once the reminder is sent; then "thank you" for 30 days. */
  function mePanel() {
    var u = H.user(), p = u && S.get('people', u.id), r = running();
    if (!r || !isPartner(p)) return '';
    var c = renewal(p.id, r);
    if (c) {
      if (c.date < LeaveCore.iso(LeaveCore.addDays(LeaveCore.parse(H.today()), -30))) return '';
      return '<section class="panel" id="me-renew"><h2>' + T('Membership renewal') + '</h2><p class="note ok">' + esc(T('Renewed on {date}. Thank you.', { date: H.fmt(c.date, true) })) + '</p></section>';
    }
    if (p.partnerSince && p.partnerSince >= from(r)) return '';
    return '<section class="panel" id="me-renew"><h2>' + esc(T('Renew your membership for {year}', { year: r.year })) + '</h2><p style="margin-top:0">' + T('First check that your details are right.') + ' <a href="#/people/p/' + p.id + '">' + T('My details') + '</a></p>' +
      '<button class="btn primary" data-act="people:rnyes">' + T('My details are right – renew') + '</button></section>';
  }
  /** Beside Church Partner on a person's page. */
  function renewedLine(p) {
    var c = p.category === 'Church Partner' && latest(p.id);
    return c ? '<span class="kv-sub">' + esc(T('Renewed {date}', { date: H.fmt(c.date, true) })) + '</span>' : '';
  }
  /** Home, Administrators, in January until it is sent. */
  function todo() {
    if (!H.can('*') || H.today().slice(5, 7) !== '01' || !due() || !partners().length) return [];
    return [{ text: T('Send the membership renewal reminder'), href: '#/people/renewal' }];
  }
  Object.assign(P.actions, {
    rnsend: function () { if (maySend() && due()) sendWindow(); },
    rngosend: function () {
      if (!maySend() || !due()) return;
      var year = nextYear(), ids = asked(upcoming()).map(function (p) { return p.id; }), box = document.getElementById('rn-email'), email = emailReady() && box && !box.hidden && document.getElementById('rn-mail').checked;
      H.closeModal();
      // The Message goes only once the settings are saved: offline or refused, the Store has said why and nothing is sent
      S.setSettings({ renewal: { year: year, sentAt: H.today(), by: H.user().id } }, 'Sent the membership renewal reminder for ' + year).then(function () {
        var ok = !H.isOn('messages') || !ids.length || send(ids, year, 'renewal_' + year);
        H.render();
        if (email) emailLetter(year, ids, ok && H.isOn('messages') && !!ids.length, !ok);
        else if (ok) H.toast(T('Reminder sent'));
      }, function () { H.render(); });
      H.render();
    },
    rnmailagain: function () {
      var a = again; again = null; H.closeModal();
      if (a && maySend() && emailReady()) emailLetter(a.year, a.ids, a.messaged, a.quiet);
    },
    rnremind: function () {
      var r = running(); if (!r || !canReview()) return;
      var n = asked(r).filter(function (p) { return !renewal(p.id, r); }).length, title = T('Remind those who have not');
      H.modal(H.dialogHead(title, T('Membership renewal') + ' ' + r.year) + '<div class="dlg-body"><p style="margin-top:0">' +
        TN('Send the letter again to {n} Church Partner who has not renewed.', 'Send the letter again to {n} Church Partners who have not renewed.', n) + '</p></div>' +
        '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn primary" data-act="people:rngoremind">' + T('Send') + '</button></div>', title);
    },
    rngoremind: function () {
      var r = running(); if (!r || !canReview()) return;
      if (S.offline()) { H.toast(T(S.OFFLINE_MSG), true); return; }   // a Message could wait on the phone and go out later
      var ids = asked(r).filter(function (p) { return !renewal(p.id, r); }).map(function (p) { return p.id; });
      H.closeModal();
      if (ids.length && !S.preview() && !S.quotaView() && send(ids, r.year, '', 'Reminded ' + ids.length + ' to renew their membership for ' + r.year)) H.toast(T('Reminder sent'));
      H.render();
    },
    rnprint: printLetters,
    rntab: function (el) { state.rnTab = el.dataset.tab; H.render(); },
    rnmark: function (el) {
      var r = running(), p = S.get('people', el.dataset.id);
      if (!r || !canReview() || !isPartner(p) || renewal(p.id, r) || !H.confirmBtn(el, T('Mark as renewed') + '?')) return;
      copied = false;   // its date goes across too
      record(p, BY_OFFICE, 'Marked as renewed for ' + r.year + ': ' + H.name(p));
      H.render();
    },
    rnyes: function () {
      var u = H.user(), p = u && S.get('people', u.id), r = running();
      if (!r || !isPartner(p) || renewal(p.id, r)) return;
      record(p, 'Changed in the app', 'Renewed their membership for ' + r.year);   // offline or "View as": not saved, and the Store says why
      H.render();
    }
  });

  Object.assign(P, { renderRenewal: renderRenewal, renewalAfter: function () { setTimeout(copyDates, 0); }, renewalMePanel: mePanel, renewedLine: renewedLine, renewalTodo: todo });
})(PeopleParts);
