/* Church & Trellis – People: applying to become a Church Partner (the church's own word: Member, Parishioner…) and name badges.
 *
 * Applications (collection partnerApps, one per person at a time), sent from the person's own page (Me → Apply):
 *   { personId, spouse, anniversary, children, since, faith: yes|no, story, otherChurch: yes|no, otherWhich, classOk: yes|no,
 *     study, questions, serve, declaration (the words they agreed to), directory: true, status: draft|waiting|accepted|declined,
 *     reply, approvedOn, approvedBy, note, createdAt (of a draft: when it was started; from then on: when it was sent),
 *     toldAt (when the Council and the church secretary were told of it), certDue: true (accepted since certificates are followed),
 *     certOn, certBy (the certificate was given: the date, and who recorded it) }
 *   A draft (membership 4) is saved as the person fills in the form and is theirs alone to change; Administrators and Pastors see only
 *   that it was started, and when. The ID number and the ticks are asked and kept only when it is sent.
 *   remind (membership 5; a draft only, put there by an office phone and gone with the person's next save): { changed (their last change),
 *     until (kept at least until then; both are times of the database, in ms), sent: true once the reminder is in the database }
 *   The ID number goes to idNumbers (Administrators only), never into the application. Administrators and Pastors read
 *   applications (People → Partnership applications, and a to-do on Home); Accept makes them a Church Partner from the
 *   date approved, which also records their Contact details consent (PeopleParts.partnerAgrees). How they came to faith is
 *   religious information (POPIA: special personal information, kept by the church for its members) – docs/POPIA.md.
 *
 * Name badges (laminated, in little pouches), on the person's details: badgeWanted (date asked) and badgePrinted (date).
 *   "Make a name badge" when adding someone; People → Name badges lays them out like the church's Google Doc (A4, 20 mm
 *   margins, 2 × 5 badges of about 73 × 41 mm with 3 pt lines to cut along; first name bold 35 pt, surname 25 pt, Open Sans). */
(function (P) {
  'use strict';
  var H = Hub, esc = H.esc, S = Store, T = I18n.t, TN = I18n.tn;
  var TX = function (s) { return s; };   // a text kept in a list, translated where it is shown (the language test checks it)
  var WEDDING = P.WEDDING, state = P.state;
  function keyDate() { return P.keyDate.apply(this, arguments); }
  function canReview() { return H.can('*') || H.can('people.edit'); }   // Administrators and Pastors

  /* ---------- the declaration: general wording, or the church's own (Partnership applications → Declaration) ---------- */
  var DECL = {
    general: 'I declare that I have put my trust in the Lord Jesus Christ, that I am eighteen years of age or older, and that I worship regularly at {church}. With God’s help I will do my best to carry out the responsibilities of being a Church Partner, and to show my faith by the way I live.',
    reach: 'I solemnly declare that I am a baptised person, eighteen years of age or older, and have made a personal profession of faith in the Lord Jesus Christ, am a habitual worshipper in this church (for at least 6 months), and that I accept the Constitution and Canons of REACH South Africa [Church of England in South Africa] of 1938 as amended. I further solemnly promise to adhere to the Constitution and Canons of REACH South Africa [Church of England in South Africa], to acknowledge the authority of its Synods and regularly appointed officers. I also promise that I will do my best to carry out the responsibilities of membership of this church and that, the Lord helping me, I will give evidence of my faith in the Lord Jesus Christ by my manner of life. I desire my name to be entered on the Electoral Roll of {church}.'
  };
  function declaration() {
    var st = S.settings() || {}, d = (st.partnerApp || {}).declaration || DECL.general;
    return d.replace(/\{church\}/g, st.churchName || '');
  }

  /** What the church asks people to read before applying (its constitution, the denomination's, statements of faith): [{label, url}]. */
  function readLinks() {
    return ((S.settings() || {}).partnerApp || {}).links ? S.settings().partnerApp.links.filter(function (l) { return l && /^https?:\/\/\S+$/i.test(l.url || ''); }) : [];
  }
  function applicationDocuments() { return S.list('applicationDocuments').slice().sort(function (a, b) { return String(a.title || '').localeCompare(String(b.title || '')); }); }
  function applicationDocumentLinks() {
    return '<ul class="ap-links">' + applicationDocuments().map(function (d) {
      var link = /^https?:\/\/\S+$/i.test(d.link || '') ? d.link : '';
      return '<li><b>' + esc(d.title) + '</b>' +
        (d.parts ? ' <button class="btn small" data-act="people:appdoc" data-id="' + esc(d.id) + '">' + T('Read the document') + '</button>' : '') +
        (link ? ' <a href="' + esc(link) + '" target="_blank" rel="noopener noreferrer">' + T('Open the link') + '</a>' : '') + '</li>';
    }).join('') + '</ul>';
  }
  /** The declaration of loyalty to the denomination or affiliation, when the church asks for one ('' if not). */
  function loyalty() {
    var st = S.settings() || {}, d = ((st.partnerApp || {}).loyalty || '').trim();
    return d.replace(/\{church\}/g, st.churchName || '');
  }
  /** The country whose ID numbers give a date of birth: the church's. */
  function idCountry() { return window.Countries ? Countries.church(S.settings()).code : 'ZA'; }

  /* ---------- the person's own page: apply, and where it stands ---------- */
  /** The one that counts now: sent and waiting, else the draft, else the latest answered one. */
  function mine() {
    var u = H.user(), rank = { waiting: 0, draft: 1 }, r = function (a) { return a.status in rank ? rank[a.status] : 2; };
    return u ? S.find('partnerApps', function (a) { return a.personId === u.id; }).sort(function (x, y) { return r(x) - r(y) || ((y.createdAt || '') < (x.createdAt || '') ? -1 : 1); })[0] || null : null;
  }
  /** The person's own draft, while they may still send it. */
  function myDraft() { var u = H.user(), a = mine(); return a && a.status === 'draft' && mayApply(S.get('people', u.id)) ? a : null; }
  /** Their accepted application, while their own page shows it: until the certificate is given, and for 30 days after. */
  function mineAccepted() {
    var u = H.user(), since = daysAgo(30);
    return u ? S.find('partnerApps', function (a) { return a.personId === u.id && a.status === 'accepted' && a.certDue && (!a.certOn || a.certOn >= since); })[0] || null : null;
  }
  function daysAgo(n) { return LeaveCore.iso(LeaveCore.addDays(LeaveCore.parse(H.today()), -n)); }
  function sentWords(a) { return T('Sent on {date}. To change or stop it, speak to the church office.', { date: esc(H.fmt(String(a.createdAt || H.today()).slice(0, 10))) }); }
  function mayApply(p) { return p && p.familyRole !== 'child' && p.active !== false && p.category !== 'Church Partner' && p.category !== 'Deceased' && !P.deceased(p); }
  function mePanel() {
    var u = H.user(), p = u && S.get('people', u.id), a = mine(), yes = p && Msg.partnerLevel(p) ? mineAccepted() : null;
    if (yes) return '<section class="panel" id="me-apply"><h2>' + T('Church Partner') + '</h2><p class="note ok">' + T('You were accepted as a Church Partner on {date}', { date: esc(H.fmt(yes.approvedOn, true)) }) + '</p>' +
      '<p class="hint">' + (yes.certOn ? T('Certificate given on {date}', { date: esc(H.fmt(yes.certOn, true)) }) : T('Your certificate of membership is still to be given to you.')) + '</p></section>';
    if (!p || (!mayApply(p) && !(a && a.status === 'declined'))) return '';
    var body;
    if (a && a.status === 'waiting') body = '<p>' + sentWords(a) + '</p>';   // no Withdraw: the church office stops it (Not now)
    else if (a && a.status === 'declined') body = '<p><span class="tag grey">' + T('Not accepted for now') + '</span>' + (a.reply ? ' ' + esc(T('The church office says: “{text}”', { text: a.reply })) : '') + '</p>' +
      '<button class="btn small" data-act="people:appwithdraw">' + T('OK') + '</button>';
    else if (a && a.status === 'draft') body = '<p>' + T('Your application is not sent yet. It is only considered once you send it.') + '</p>' +
      '<div class="btns"><a class="btn primary" href="#/people/apply">' + T('Carry on') + '</a>' +
      H.menu(T('More'), ['<button class="btn" data-act="people:appdraftdel">' + T('Delete my draft') + '</button>'], 'keep') + '</div>';
    else {
      loadReq();
      var church = (S.settings() || {}).churchName || T('this church');
      body = '<p style="margin-top:0">' + esc(T('Do you think of {church} as your home church? Then we’d love you to become a {partner}.', { church: church, partner: partnerWord() })) + '</p>' +
        '<p class="hint">' + T('You can vote at church meetings, and lead or teach in the church.') + '</p>' + reqView() +
        '<a class="btn primary" href="#/people/apply">' + T('Apply to become a Church Partner') + '</a>';
    }
    return '<section class="panel" id="me-apply"><h2>' + T('Become a Church Partner') + '</h2>' + body + '</section>';
  }

  /* ---------- what it takes to become a Church Partner (partnerInfo/requirements) ---------- */
  // Written (with simple formatting, js/richtext.js), linked (e.g. a Google Doc) or attached (a Word file or PDF, at most
  // 600 KB) by Administrators, Pastors with the "settings" tick and the Senior Pastor (Rector). Shown on Me to people who
  // aren't Church Partners yet, above "Apply". Not personal information: the church's own words.
  var REQ_FILE_MAX = 600 * 1024, REQ_MAX = 20000;
  var req, reqAsked = false, reqDraft = null;   // req: undefined until fetched, then null or { text, link, name, type, data }
  function writesReq() { return H.can('*') || H.can('settings.manage') || H.isRector(); }
  function loadReq() {
    if (reqAsked) return; reqAsked = true;
    S.partnerRequirements().then(function (p) { req = p && (p.text || p.data || p.link) ? p : null; H.render(); }, function () { req = null; });
  }
  function okLink(u) { return /^https?:\/\/\S+$/i.test(String(u || '').trim()); }
  function fileOpenable(type) { return /^(application\/pdf|image\/)/.test(type || ''); }
  function reqButtons(p) {
    return (p.link && okLink(p.link) ? '<a class="btn small" href="' + esc(p.link) + '" target="_blank" rel="noopener noreferrer">' + T('Open the link') + '</a>' : '') +
      (p.name && p.data ? '<button class="btn small" data-act="people:reqfile">' + esc(T('Download {name}', { name: p.name })) + '</button>' : '');
  }
  /** On Me: what becoming a Church Partner involves, folded until opened. */
  function reqView() {
    var p = req; if (!p) return '';
    var btns = reqButtons(p);
    return '<details class="sub me-req"' + (p.text ? '' : ' open') + '><summary>' + esc(T('What becoming a {partner} involves', { partner: partnerWord() })) + '</summary>' +
      (p.text && window.RichText ? '<article class="lib-doc" data-own-words>' + RichText.html(p.text) + '</article>' : '') +
      (btns ? '<div class="btns">' + btns + '</div>' : '') + '</details>';
  }
  /** Settings → Membership application: the requirements, and Edit. */
  function reqPanel() {
    loadReq();
    var p = req, has = !!p;
    return '<section class="panel" id="ap-req" data-noauto><h2>' + esc(T('What it takes to become a {partner}', { partner: partnerWord() })) + '</h2>' +
      '<p class="hint" style="margin-top:0">' + T('Shown on the Me page of everyone who isn’t a Church Partner yet, with the button to apply. Write it here, link to a Google Doc, or attach a Word file or PDF.') + '</p>' +
      (req === undefined ? '<p class="muted">' + T('Loading…') + '</p>' : has ? (p.text && window.RichText ? '<article class="lib-doc" data-own-words>' + RichText.html(p.text) + '</article>' : '') +
        (reqButtons(p) ? '<div class="btns">' + reqButtons(p) + '</div>' : '') + (p.by ? '<p class="hint">' + esc(T('Last changed by {name}', { name: p.by })) + '</p>' : '') : '<p class="muted">' + T('Nothing written yet.') + '</p>') +
      '<div class="btns" style="margin-top:10px"><button class="btn small primary" data-act="people:reqedit">' + (has ? T('Edit') : T('Write the requirements')) + '</button></div></section>';
  }
  function fmtWords() { return { bar: T('Formatting'), b: T('Bold'), i: T('Italic'), u: T('Underline'), h: T('Heading'), ul: T('Bulleted list'), ol: T('Numbered list') }; }
  function reqDialog() {
    var p = req || {}; reqDraft = p.name && p.data ? { name: p.name, type: p.type, data: p.data } : null;
    var title = T('What it takes to become a {partner}', { partner: partnerWord() });
    H.modal(H.dialogHead(title, T('Everyone who signs in can read it.')) + '<div class="dlg-body">' +
      '<div class="field"><label for="ap-req-t">' + T('Write or paste it here') + '</label>' + (window.RichText ? RichText.tools('ap-req-t', fmtWords(), ['b', 'i', 'h', 'ul', 'ol']) : '') +
        '<textarea id="ap-req-t" rows="10" maxlength="' + REQ_MAX + '" data-own-words placeholder="' + esc(T('e.g. Be 18 or older, worship here regularly, come to a membership class…')) + '">' + esc(p.text || '') + '</textarea>' +
        '<details class="sub"><summary>' + T('Preview') + '</summary><div id="ap-req-prev" class="lib-doc" data-own-words>' + (window.RichText ? RichText.html(p.text || '') : '') + '</div></details></div>' +
      '<label class="field">' + T('Or a link to it (e.g. a Google Doc shared with everyone who has the link)') + '<input id="ap-req-l" type="url" maxlength="500" value="' + esc(p.link || '') + '" placeholder="https://…"></label>' +
      '<div class="field"><span>' + T('Or attach a file (PDF, Word or a picture)') + '</span><div class="btns"><label class="btn small">' + T('Choose a file') +
        '<input id="ap-req-f" type="file" accept=".pdf,.doc,.docx,.odt,.txt,image/*" hidden></label><span id="ap-req-n" class="muted small"></span>' +
        '<button type="button" class="btn small ghost" id="ap-req-rm" data-act="people:reqnofile" hidden>' + T('Remove the file') + '</button></div></div>' +
      '<p id="ap-req-err" class="note bad" hidden></p></div>' +
      '<div class="dlg-foot">' + (req ? '<button class="btn ghost" data-act="people:reqdel">' + T('Remove') + '</button>' : '') +
      '<button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn save" data-act="people:reqsave">' + T('Save') + '</button></div>', title);
    showReqFile();
    var box = document.getElementById('ap-req-t'), prev = document.getElementById('ap-req-prev');
    if (box && prev && window.RichText) box.addEventListener('input', H.pause(function () { prev.innerHTML = RichText.html(box.value); }, 200));
    var inp = document.getElementById('ap-req-f');
    inp.addEventListener('change', function () {
      var f = inp.files && inp.files[0]; inp.value = ''; if (!f) return;
      var err = document.getElementById('ap-req-err'); err.hidden = true;
      if (/^text\/plain$/.test(f.type) || /\.txt$/i.test(f.name)) { f.text().then(function (t) { document.getElementById('ap-req-t').value = String(t).slice(0, REQ_MAX); }); return; }
      if (f.size > REQ_FILE_MAX) { err.textContent = T('The file is too big (at most 600 KB). Paste the words instead, or make the file smaller.'); err.hidden = false; return; }
      var fr = new FileReader();
      fr.onload = function () { var d = String(fr.result || ''); reqDraft = { name: f.name.slice(0, 120), type: (f.type || 'application/octet-stream').slice(0, 100), data: d.slice(d.indexOf(',') + 1) }; showReqFile(); };
      fr.readAsDataURL(f);
    });
  }
  function showReqFile() {
    var n = document.getElementById('ap-req-n'), rm = document.getElementById('ap-req-rm');
    if (n) n.textContent = reqDraft ? reqDraft.name : ''; if (rm) rm.hidden = !reqDraft;
  }
  function saveB64(name, type, b64) {
    if (window.ChurchHubApp && typeof window.ChurchHubApp.saveFileBase64 === 'function') { window.ChurchHubApp.saveFileBase64(name, type || 'application/octet-stream', b64); return; }
    if (window.ChurchHubApp) { H.toast(T('Please update the Church & Trellis app to download files, or use a browser.'), true); return; }
    var bin = atob(b64), bytes = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    var url = URL.createObjectURL(new Blob([bytes], { type: type || 'application/octet-stream' }));
    if (fileOpenable(type) && window.open(url, '_blank', 'noopener')) { setTimeout(function () { URL.revokeObjectURL(url); }, 60000); return; }
    var a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1000);
  }

  /* ---------- the form ---------- */
  function yesNo(id, label, req) {
    return '<fieldset class="field' + (req ? ' req' : '') + ' yn" id="' + id + '-f"><legend class="field-l">' + label + '</legend><label class="check inline"><input type="radio" name="' + id + '" value="yes"><span>' + T('Yes') + '</span></label>' +
      '<label class="check inline"><input type="radio" name="' + id + '" value="no"><span>' + T('No') + '</span></label></fieldset>';
  }
  function renderForm() {
    var u = H.user(), p = u && S.get('people', u.id), back = '<a class="crumb" href="#/me">' + H.icon(H.ICON.back, 16) + T('Me') + '</a>';
    if (!p || !mayApply(p)) return back + '<p class="empty">' + T('This is for adults who aren’t Church Partners yet.') + '</p>';
    if (mine() && mine().status === 'waiting') return back + '<p class="empty">' + sentWords(mine()) + '</p>';
    keepTyped();
    var adr = P.addressLines(p).join(', '), wed = keyDate(p, WEDDING);
    var kv = '<dl class="kv"><dt>' + T('Name') + '</dt><dd>' + esc(H.name(p)) + '</dd><dt>' + T('Home address') + '</dt><dd>' + esc(adr || '–') + '</dd>' +
      '<dt>' + T('Mobile') + '</dt><dd>' + esc(p.mobile || '–') + '</dd><dt>' + T('Email') + '</dt><dd>' + esc(p.email || '–') + '</dd></dl>';
    return back + '<div class="page-head"><div><h1>' + T('Apply to become a Church Partner') + '</h1><p class="lead">' + T('You’ve been coming to the church for a while. As a Church Partner you join in its life more closely: you can vote at church meetings, and lead or teach.') + '</p></div></div>' +
      '<p class="note" id="ap-pace">' + T('Take your time. Your answers are saved as you go. Your application is only considered once you send it.') + '</p>' +
      '<p class="hint" id="ap-until"' + (keptWords() ? '' : ' hidden') + '>' + keptWords() + '</p>' +
      '<form id="app-form" onsubmit="return false" data-noauto data-pid="' + esc(p.id) + '">' +
      '<section class="panel"><h2>' + T('About you') + '</h2>' + kv + '<p class="hint">' + T('From your details. If anything is wrong, change it under My details first.') + '</p>' +
        (p.birthDate ? '' : '<div class="two"><label class="field req" id="ap-birth-f">' + T('Birthday') + '<input id="ap-birth" type="date" max="' + H.today() + '"><small id="ap-birth-n" aria-live="polite"></small></label></div>') +
        '<div class="two"><label class="field">' + T('Spouse’s name') + '<input id="ap-spouse" maxlength="80"></label><label class="field">' + T('Wedding anniversary') + '<input id="ap-wed" type="date" max="' + H.today() + '" value="' + esc(wed) + '"></label></div>' +
        '<label class="field">' + T('Children’s names') + '<input id="ap-kids" maxlength="300"></label>' +
        '<label class="field req">' + T('Coming to the church since') + '<input id="ap-since" type="month" max="' + H.today().slice(0, 7) + '"></label></section>' +
      '<section class="panel"><h2>' + T('Your faith') + '</h2>' + yesNo('ap-faith', T('Have you put your trust in the Lord Jesus Christ for forgiveness and eternal life?'), true) +
        '<label class="field req">' + T('How did you come to faith?') + '<textarea id="ap-story" rows="4" maxlength="2000"></textarea><small>' + T('A few sentences is fine. You’re welcome to talk about this with a Pastor.') + '</small></label></section>' +
      '<section class="panel"><h2>' + T('Other churches') + '</h2>' + yesNo('ap-other', T('Are you a member of another church?'), true) +
        '<label class="field">' + T('If so, which one – and should we contact them about moving your membership?') + '<input id="ap-which" maxlength="200"></label></section>' +
      '<section class="panel"><h2>' + T('You and the church') + '</h2>' + yesNo('ap-class', T('Would you come to a membership class?'), true) +
        '<label class="field">' + T('Do you go to a Bible study or Midweek Group? Which one?') + '<input id="ap-study" maxlength="200"></label>' +
        '<label class="field">' + T('Any questions about the church?') + '<textarea id="ap-q" rows="2" maxlength="1000"></textarea></label>' +
        '<label class="field">' + T('How would you like to serve in the church?') + '<textarea id="ap-serve" rows="2" maxlength="1000"></textarea></label></section>' +
      (readLinks().length || applicationDocuments().length ? '<section class="panel" id="ap-read"><h2>' + T('Please read before you apply') + '</h2>' +
        (applicationDocuments().length ? applicationDocumentLinks() : '') +
        (readLinks().length ? '<ul class="ap-links">' + readLinks().map(function (l) {
          return '<li><a href="' + esc(l.url) + '" target="_blank" rel="noopener noreferrer">' + esc(l.label || l.url) + '</a></li>'; }).join('') + '</ul>' : '') + '</section>' : '') +
      '<section class="panel" id="ap-send"><h2>' + T('When you are ready to send it') + '</h2><p class="hint" style="margin:0 0 14px">' + T('Your ID number and the ticks below are only kept when you send your application.') + '</p>' +
        '<label class="field req">' + T('ID number') + '<input id="ap-id" inputmode="numeric" autocomplete="off" maxlength="20"><small>' + T('You need to be 18 or older. Only Administrators can see it.') + '</small></label>' +
        '<h3 class="ap-loy-h">' + T('Declaration') + '</h3><blockquote class="decl" data-own-words>' + esc(declaration()) + '</blockquote>' +
        '<label class="check"><input type="checkbox" id="ap-decl"><span>' + T('I agree with the declaration above.') + '</span></label>' +
        (loyalty() ? '<h3 class="ap-loy-h">' + T('Declaration of loyalty') + '</h3><blockquote class="decl" data-own-words>' + esc(loyalty()) + '</blockquote>' +
          '<label class="check"><input type="checkbox" id="ap-loyal"><span>' + T('I make this declaration.') + '</span></label>' : '') +
        '<label class="check"><input type="checkbox" id="ap-dir"><span>' + T('I agree to be in the church directory, so other members can see my contact details.') + '</span></label>' +
        '<p id="ap-err" class="note bad" role="alert" hidden></p>' +
        '<div class="btns" style="margin-top:12px"><button class="btn primary" data-act="people:appsend">' + T('Send my application') + '</button><a class="btn" href="#/me">' + T('Finish later') + '</a></div></section>' +
      '<p id="ap-saved" class="muted small" role="status" style="position:sticky;bottom:calc(env(safe-area-inset-bottom, 0px) + 80px);width:fit-content;margin:8px auto 0 0;padding:4px 10px;border-radius:12px;background:var(--surface);box-shadow:0 1px 4px rgba(0,0,0,.18)" hidden></p></form>';
  }

  /* ---------- the draft: saved as the person fills in the form (membership 4) ----------
   * work = the form that is open, and the person it belongs to: { pid, base (as last saved), vals (as typed), tick (the ID number and the
   * ticks, never saved in a draft and forgotten when the page is left) }. Two people may share a sign-in: whatever was typed is only ever
   * saved for the person who typed it. Offline nothing is saved; what was typed stays here until the phone is back online. */
  var BOXES = { spouse: 'ap-spouse', anniversary: 'ap-wed', children: 'ap-kids', since: 'ap-since', story: 'ap-story', otherWhich: 'ap-which', study: 'ap-study', questions: 'ap-q', serve: 'ap-serve', birthDate: 'ap-birth' };
  var YESNO = { faith: 'ap-faith', otherChurch: 'ap-other', classOk: 'ap-class' }, TICKS = ['ap-decl', 'ap-loyal', 'ap-dir'];
  var SAVE_EVERY = 4000, work = null, saveTimer = null, savedAt = 0, sending = false;
  function byId(id) { return document.getElementById(id); }
  /** The answers as they stand on the form, in the application's own fields. */
  function typed() {
    var v = {};
    Object.keys(BOXES).forEach(function (k) { var e = byId(BOXES[k]); if (e) v[k] = e.value.trim(); });
    Object.keys(YESNO).forEach(function (k) { var e = document.querySelector('input[name="' + YESNO[k] + '"]:checked'); v[k] = e ? e.value : ''; });
    return v;
  }
  function fillIn(v) {
    Object.keys(BOXES).forEach(function (k) { var e = byId(BOXES[k]); if (e && v[k] !== undefined) e.value = v[k] || ''; });
    Object.keys(YESNO).forEach(function (k) { [].forEach.call(document.getElementsByName(YESNO[k]), function (e) { if (v[k] !== undefined) e.checked = e.value === v[k]; }); });
  }
  function ticked() { var t = { id: byId('ap-id').value }; TICKS.forEach(function (k) { t[k] = !!(byId(k) && byId(k).checked); }); return t; }
  function unsaved() { return !!work && JSON.stringify(work.vals) !== JSON.stringify(work.base); }
  /** What is on the form now is remembered, before the page is drawn again or left. What someone else typed is dropped. */
  function keepTyped() {
    var u = H.user(), f = byId('app-form');
    if (work && (!u || u.id !== work.pid)) { work = null; clearTimeout(saveTimer); saveTimer = null; }
    if (work && f && f.dataset.pid === work.pid) { work.vals = typed(); work.tick = ticked(); }
  }
  function saidSaved(text) { var e = byId('ap-saved'); if (e) { e.textContent = text; e.hidden = !text; } }
  /** now: the page is being left, so don't wait. Otherwise one save every few seconds at most. asIs: also when nothing was typed (carryOn). */
  function saveDraft(now, asIs) {
    keepTyped(); if (!work || sending || !(asIs || unsaved())) return;
    var p = S.get('people', work.pid), a = mine();
    if (!mayApply(p) || (a && a.status === 'waiting')) return;   // sent already (perhaps on another phone), or a Church Partner by now
    if (S.offline()) { saidSaved(T('Not saved yet – you are offline')); return; }
    if (S.preview() || S.quotaView()) { saidSaved(T('Not saved yet')); return; }
    var wait = savedAt + SAVE_EVERY - Date.now();
    if (!now && wait > 0) { if (!saveTimer) saveTimer = setTimeout(function () { saveTimer = null; saveDraft(); }, wait); return; }
    clearTimeout(saveTimer); saveTimer = null; savedAt = Date.now();
    var d = Object.assign({ personId: p.id, status: 'draft' }, work.vals), was = myDraft();
    if (!d.birthDate) delete d.birthDate;
    if (was) { d.id = was.id; d.createdAt = was.createdAt; }
    S.put('partnerApps', d);
    work.base = work.vals; saidSaved(T('Saved')); keptShow();
    if (!byId('app-form')) forget();   // saved after the page was left (back online)
  }
  function forget() { work = null; clearTimeout(saveTimer); saveTimer = null; }
  /** Opening the form after the reminder counts as carrying on (the owner, 28 Dec 2026): the draft is saved once as it is, which takes the
   *  reminder's mark off, so the days start again. Only here, on the person's own form; never offline or in "View as".
   *  This device may still show an older copy: the person may have carried on somewhere else since, and their newer answers would be written over. So the
   *  database is asked first (one read): while it has the very same mark, nobody has saved since it was put on. No answer: nothing is saved. */
  function carryOn(d) {
    var was = work, ok = function () { return work && was && work.pid === was.pid && !!byId('app-form') && !S.offline() && !S.preview() && !S.quotaView(); };
    if (!S.draftEnd || !ok()) return;
    S.draftEnd.look(d.id).then(function (x) {
      var here = myDraft(), there = x && x.data; if (!ok() || !here || here.id !== d.id || !here.remind || !there || there.status !== 'draft') return;
      if (there.remind && there.remind.changed === here.remind.changed) saveDraft(true, true);
    }).catch(function (e) { console.warn('The draft is left as it is for now', e && (e.code || e.message)); });
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('hashchange', function () {   // before the next page is drawn (this file loads before the Hub starts)
      if (!work || !byId('app-form') || /^#\/people\/apply(\/|$)/.test(location.hash)) return;
      saveDraft(true); if (work) work.tick = null; if (!unsaved()) forget();
    });
    window.addEventListener('online', function () { saveDraft(true); });
    window.addEventListener('offline', function () { saveDraft(); });
    window.addEventListener('pagehide', function () { saveDraft(true); });
    document.addEventListener('visibilitychange', function () { if (document.hidden) saveDraft(true); });
  }
  /** Drafts left behind on the person's own record: one was sent from an older copy of the app, or they are a Church Partner by now. */
  function tidyDrafts() {
    var u = H.user(), p = u && S.get('people', u.id), a = mine(); if (!p || S.offline() || S.preview() || S.quotaView()) return;
    if ((a && a.status === 'waiting') || p.category === 'Church Partner') dropDrafts(p.id);
  }
  function dropDrafts(pid) { S.find('partnerApps', function (a) { return a.personId === pid && a.status === 'draft'; }).forEach(function (a) { S.remove('partnerApps', a.id, ''); }); }
  /* ---------- a draft that is never sent (membership 5; POPIA "The draft") ----------
   * 60 days after the person's last change an office phone sends them one reminder (a Message, and by email to who agreed to that: membership 6); after 90 days, and at least 25 days after that reminder, the
   * draft is deleted, by their own app or an office phone. A change, or opening the form after the reminder (carryOn), starts the days again. Every day is counted by the database's clock, never a phone's: Store.draftEnd asks
   * the database for this one record, with the time it was last written and the time of the answer, and marks or deletes it only while it is still
   * exactly as it was then (stamp). So two phones never remind twice, and a change made at that very moment is never lost:
   *   look(id) → { data: { status, remind }, changed, now (ms), stamp } or null; mark(id, stamp, remind) → the new stamp, or '' ; drop(id, stamp, line, target) → true or false,
   * with the audit log's line in the same request: both or neither
   * The demo has no draftEnd: there nobody is reminded, nothing is deleted and the form says nothing about it. */
  var DAY = 864e5, REMIND_AFTER = 60, KEEP_DAYS = 90, NOTICE_DAYS = 25, TRY_AGAIN = 36e5, lookedAt = {}, sweeping = false;
  function draftsEnd() { return !!S.draftEnd && S.isLive() && H.isOn('messages'); }   // no Messages: nobody can be reminded, so nothing is deleted
  /** When a record was last saved by the phone that saved it: good enough for a date on a screen and for whether to ask the database, never to delete. */
  function savedMs(a) { return Date.parse(String(a.updatedAt || a.createdAt || '').replace(' ', 'T') + 'Z') || 0; }
  function dayOf(ms) { return LeaveCore.iso(new Date(ms)); }
  function keptWords() {
    var d = draftsEnd() && myDraft(); if (!d) return '';
    var until = d.remind ? d.remind.until : Math.max((savedMs(d) || Date.now()) + KEEP_DAYS * DAY, Date.now() + NOTICE_DAYS * DAY);
    return T('Kept until {date}, unless you change it.', { date: esc(H.fmt(dayOf(until), true)) });
  }
  function keptShow() { var e = byId('ap-until'), w = keptWords(); if (e) { e.innerHTML = w; e.hidden = !w; } }
  /** What the database's own answer allows: 'remind', 'again' (marked, but the phone was closed before the message went), 'delete' or ''. */
  function draftStep(x) {
    if (!x || !x.data || x.data.status !== 'draft') return '';
    var r = x.data.remind, since = x.now - x.changed;   // changed: the person's last save, or the mark's when there is one
    if (!r) return since >= REMIND_AFTER * DAY ? 'remind' : '';
    if (!r.sent) return since >= TRY_AGAIN ? 'again' : '';
    return x.now >= r.until && x.now - r.changed >= KEEP_DAYS * DAY && since >= NOTICE_DAYS * DAY ? 'delete' : '';
  }
  /** Is it worth one read? By this phone's own clock and copy. */
  function worthAsking(a) {
    var p = S.get('people', a.personId), r = a.remind, me = S.myIds ? S.myIds() : [];
    if (a.status !== 'draft' || !mayApply(p) || lookedAt[a.id] === H.today() || (work && work.pid === a.personId)) return false;   // work: they have the form open here
    if (S.find('partnerApps', function (x) { return x.personId === a.personId && x.status === 'waiting'; }).length) return false;   // sent from an older copy: tidyDrafts
    if (r && r.sent) return (canReview() || a.personId === H.user().id) && Date.now() >= r.until - DAY;
    if (!canReview() || !p.appRole || p.appRole === 'none' || me.indexOf(a.personId) >= 0) return false;   // nobody reminds themselves: another office phone does
    return !!r || Math.abs(Date.now() - savedMs(a)) >= (REMIND_AFTER - 1) * DAY;   // abs: saved by a phone whose clock was ahead
  }
  function draftsSweep() {
    var db = S.draftEnd, u = H.user();
    var may = function () { return draftsEnd() && !!H.user() && !!u && H.user().id === u.id && !S.preview() && !S.offline() && !S.quotaView(); };
    if (sweeping || !may()) return Promise.resolve();
    sweeping = true;
    return S.find('partnerApps', worthAsking).reduce(function (before, a) {
      return before.then(function () {
        if (!may() || !worthAsking(a)) return;
        lookedAt[a.id] = H.today();
        return db.look(a.id).then(function (x) {
          var step = draftStep(x); if (!step || !may() || (work && work.pid === a.personId)) return;
          return step === 'delete' ? endDraft(db, a, x) : canReview() ? remindDraft(db, a, x, may) : null;
        });
      }).catch(function (e) { console.warn('A draft application was left as it is for now', e && (e.code || e.message)); });   // one that can't be asked for never holds up the others
    }, Promise.resolve()).then(function () { sweeping = false; });
  }
  function remindDraft(db, a, x, may) {
    var had = x.data.remind, changed = had ? had.changed : x.changed, id = 'draft_' + a.id + '_' + changed;
    if (had && S.get('messages', id)) return draftSent(db, a, x.stamp, had, may);   // it did go
    var r = { changed: changed, until: Math.max(changed + KEEP_DAYS * DAY, x.now + NOTICE_DAYS * DAY), sent: false };
    return db.mark(a.id, x.stamp, r).then(function (stamp) {
      if (!stamp || !may()) return;   // another phone was first, or the person changed it just now
      tellPeople([a.personId], T('Your application'), remindWords(a, r), id);
      return S.whenSaved().then(function () { if (may() && S.get('messages', id)) return draftSent(db, a, stamp, r, may); });
    });
  }
  function remindWords(a, r) {
    return T('You started the form to become a Church Partner on {date} and haven’t sent it. Carry on, or it will be deleted on {until}.',
      { date: H.fmt(String(a.createdAt || dayOf(r.changed)).slice(0, 10), true), until: H.fmt(dayOf(r.until), true) }) + '\n\n' + applyLink();
  }
  /** The Message is in the database: 'sent' goes on the mark, and then the same words go by email (the owner, 28 Dec 2026). The database lets one phone
   *  put 'sent' there, once for each reminder, and only that phone asks for the email: so there is never a second one. Should it be closed in that very
   *  moment, or the email be refused, there is none, and the Message stands. First a short wait (a minute at most) until this phone's lists are the
   *  database's own, as the Store refuses an email before that; closed while it waits, another phone does the rest an hour later. */
  function draftSent(db, a, stamp, r, may) {
    return (S.mailQueue && S.whenSure ? S.whenSure(['people', 'details', 'consents']) : Promise.resolve()).then(function () {
      return may() ? db.mark(a.id, stamp, Object.assign({}, r, { sent: true })) : '';
    }).then(function (mine) { if (mine) emailDraft(a, r); });
  }
  /** Who may get it (agreed to email, not stopped, an address that works, not under 18) is only ever the Store's and MailOut's answer. Nobody waits for it. */
  function emailDraft(a, r) {
    if (!window.MailOut || !S.mailQueue) return;
    Promise.resolve().then(function () {
      return S.mailQueue({ subject: T('Your application'), text: remindWords(a, r), lang: I18n.get(), group: { kind: 'ids', id: '', name: T('Partnership applications') } }, [a.personId], []);
    }).catch(function (e) { if (!e || e.code !== 'nobody') console.warn('The reminder did not go by email', e && (e.code || e.message)); });
  }
  function endDraft(db, a, x) {
    return db.drop(a.id, x.stamp, 'Deleted an application to become a Church Partner that was started on ' + String(a.createdAt || '').slice(0, 10) + ' and never sent (reminded, and not changed for ' + KEEP_DAYS + ' days): ' + H.name(S.get('people', a.personId)), 'people/' + a.personId);
  }
  function readApplicationDocument(id) {
    var d = S.get('applicationDocuments', id);
    if (!d || !d.parts) return;
    H.busy(T('Fetching the file…'), function () {
      return S.loadApplicationDocumentFile(id).then(function (parts) {
        var b64 = parts.join(''), type = d.fileType || 'application/octet-stream', name = d.fileName || d.title || 'document';
        if (window.ChurchHubApp && typeof window.ChurchHubApp.saveFileBase64 === 'function') { window.ChurchHubApp.saveFileBase64(name, type, b64); return; }
        if (window.ChurchHubApp) { H.toast(T('Please update the Church & Trellis app to download files, or use a browser.'), true); return; }
        var bin = atob(b64), bytes = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        var url = URL.createObjectURL(new Blob([bytes], { type: type })), a = document.createElement('a');
        a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      });
    }).catch(function (e) { console.error(e); H.toast(T('Couldn’t fetch the file. Please try again.'), true); });
  }

  /** On the form: the draft is filled in and saved as they go, and an ID number that carries a date of birth (South Africa) fills in the birthday. */
  function formHook() {
    var f = byId('app-form'), was = work, d = myDraft(), lost = unsaved();
    if (d) fillIn(Object.assign({ birthDate: '' }, d));
    var opened = !!d && !(was && was.seen);   // the first time the draft is on this form, not when the page is only drawn again
    work = { pid: f.dataset.pid, base: typed(), vals: null, tick: null, seen: !!d };
    if (was && lost) { fillIn(was.vals); work.base = was.base; }   // typed but not saved yet: the page was drawn again
    if (was && was.tick) { byId('ap-id').value = was.tick.id; TICKS.forEach(function (k) { if (byId(k)) byId(k).checked = was.tick[k]; }); }
    work.vals = typed(); work.tick = ticked();
    f.addEventListener('change', function () { saveDraft(); });   // a box was left, or an answer chosen
    f.addEventListener('input', function () { if (!S.offline()) saidSaved(''); });   // something new: “Saved” is no longer true of it
    if (S.offline()) saidSaved(T('Not saved yet – you are offline')); else if (opened && d.remind) carryOn(d); else if (lost) saveDraft();
    var id = document.getElementById('ap-id'), b = document.getElementById('ap-birth'); if (!id || !b || !window.Countries) return;
    id.addEventListener('input', function () {
      var d = Countries.birthFromId(id.value, idCountry(), H.today()), n = document.getElementById('ap-birth-n');
      if (d && (!b.value || b.dataset.fromId)) { b.value = d; b.dataset.fromId = '1'; if (n) n.textContent = T('Worked out from your ID number.'); }
    });
    b.addEventListener('input', function () { delete b.dataset.fromId; var n = document.getElementById('ap-birth-n'); if (n) n.textContent = ''; });
  }

  /* ---------- Administrators and Pastors: People → Partnership applications ---------- */
  /** One line for an application that was started and not sent: never an answer, and it can't be opened. */
  function draftLine(a) {
    var p = S.get('people', a.personId);
    if (!mayApply(p) || S.find('partnerApps', function (x) { return x.personId === a.personId && x.status === 'waiting'; }).length) return '';
    return '<section class="panel app-draft" style="margin-bottom:12px"><p style="margin:0">' + T('{name} started on {date}, not sent yet', { name: esc(H.name(p)), date: esc(H.fmt(String(a.createdAt || H.today()).slice(0, 10))) }) + '</p></section>';
  }
  function waiting() { return canReview() ? S.find('partnerApps', function (a) { return a.status === 'waiting'; }) : []; }
  function answers(a) {
    var yn = function (v) { return v === 'yes' ? T('Yes') : v === 'no' ? T('No') : '–'; }, row = function (l, v) { return '<dt>' + esc(l) + '</dt><dd>' + (v ? esc(v).replace(/\n/g, '<br>') : '–') + '</dd>'; };
    return '<dl class="kv app-kv">' + row(T('Spouse’s name'), a.spouse) + row(T('Wedding anniversary'), a.anniversary ? H.fmt(a.anniversary, true) : '') + row(T('Children’s names'), a.children) +
      row(T('Coming to the church since'), a.since ? P.monthYear(a.since) : '') + row(T('Birthday'), a.birthDate ? H.fmt(a.birthDate, true) : '') +
      row(T('Have you put your trust in the Lord Jesus Christ for forgiveness and eternal life?'), yn(a.faith)) + row(T('How did you come to faith?'), a.story) +
      row(T('Are you a member of another church?'), yn(a.otherChurch)) + row(T('If so, which one – and should we contact them about moving your membership?'), a.otherWhich) +
      row(T('Would you come to a membership class?'), yn(a.classOk)) + row(T('Do you go to a Bible study or Midweek Group? Which one?'), a.study) +
      row(T('Any questions about the church?'), a.questions) + row(T('How would you like to serve in the church?'), a.serve) +
      row(T('Declaration'), a.declaration) + (a.loyalty ? row(T('Declaration of loyalty'), a.loyalty) : '') + row(T('I agree to be in the church directory, so other members can see my contact details.'), a.directory ? T('Yes') : T('No')) + '</dl>';
  }
  function appCard(a, full) {
    var p = S.get('people', a.personId); if (!p) return '';
    var sent = H.fmt(String(a.createdAt || '').slice(0, 10) || H.today());
    var head = '<div class="row" style="gap:10px">' + H.avatar(p, 36) + '<h2 class="grow" style="margin:0;font-size:1rem"><a href="#/people/p/' + p.id + '">' + esc(H.name(p)) + '</a> <span class="muted small">' + esc(T(p.category || '')) + '</span></h2>' +
      (a.status === 'waiting' ? '<span class="tag warn">' + T('To review') + '</span>' : a.status === 'accepted' ? '<span class="tag ok">' + T('Accepted') + '</span>' : '<span class="tag grey">' + T('Not accepted for now') + '</span>') + '</div>';
    var contact = '<dl class="kv"><dt>' + T('Sent on') + '</dt><dd>' + esc(sent) + '</dd><dt>' + T('Home address') + '</dt><dd>' + esc(P.addressLines(p).join(', ') || '–') + '</dd><dt>' + T('Mobile') + '</dt><dd>' + esc(p.mobile || '–') + '</dd><dt>' + T('Email') + '</dt><dd>' + esc(p.email || '–') + '</dd></dl>';
    var decided = a.status === 'accepted' ? '<p class="note ok">' + T('Approved on {date} by {name}', { date: esc(H.fmt(a.approvedOn || '')), name: esc(a.approvedBy || '–') }) + (a.note ? ' · ' + esc(a.note) : '') + '</p>' : '';
    if (a.status === 'accepted' && a.certOn) decided += '<p class="note ok">' + T('Certificate given on {date}', { date: esc(H.fmt(a.certOn, true)) }) + (a.certBy ? ' · ' + esc(T('Recorded by {name}', { name: a.certBy })) : '') + '</p>';
    else if (certOwed(a)) decided += '<p class="note warn">' + T('Certificate still to be given') + '</p>';
    var btns = '<div class="btns no-print">' + (a.status === 'waiting' ? '<button class="btn small primary" data-act="people:appaccept" data-id="' + a.id + '">' + T('Accept') + '</button><button class="btn small" data-act="people:appdecline" data-id="' + a.id + '">' + T('Not now') + '</button>' : '') +
      (certOwed(a) ? '<button class="btn small primary" data-act="people:certgiven" data-id="' + a.id + '">' + T('Certificate given') + '</button>' : '') +
      (a.status === 'accepted' ? '<button class="btn small" data-act="people:certprint" data-id="' + a.id + '">' + T('Print certificate') + '</button>' : '') +
      (full ? '<button class="btn small" data-act="people:appprint">' + T('Print') + '</button>' : '<a class="btn small" href="#/people/applications/' + a.id + '">' + T('Open') + '</a>') + '</div>';
    return '<section class="panel app-card" style="margin-bottom:12px">' + head + contact + (full ? answers(a) : '') + decided + btns + '</section>';
  }
  function renderApps(id) {
    var back = '<a class="crumb" href="#/people' + (id ? '/applications' : '') + '">' + H.icon(H.ICON.back, 16) + T(id ? 'Partnership applications' : 'People') + '</a>';
    if (!canReview()) return back + '<p class="empty">' + T('This is for Administrators and Pastors.') + '</p>';
    if (id) {
      var a = S.get('partnerApps', id); if (!a || a.status === 'draft') return back + '<p class="empty">' + T('No applications yet.') + '</p>';
      if (!auditedApp[id]) { auditedApp[id] = 1; S.audit('Opened the partnership application of ' + H.name(S.get('people', a.personId)), 'people/' + a.personId); }   // faith: special personal information
      return back + '<div class="page-head"><div><h1>' + T('Partnership application') + '</h1></div></div><div id="app-print">' + appCard(a, true) + '</div>';
    }
    var rank = function (a) { return a.status === 'waiting' ? 0 : certOwed(a) ? 1 : a.status === 'draft' ? 2 : 3; };   // to review first, then certificates still to give, then started and not sent
    var list = S.list('partnerApps').slice().sort(function (x, y) { return rank(x) !== rank(y) ? rank(x) - rank(y) : (y.createdAt || '') < (x.createdAt || '') ? -1 : 1; });
    return back + '<div class="page-head"><div><h1>' + T('Partnership applications') + '</h1><p class="lead">' + T('Sent from people’s own page. Accepting makes them a Church Partner.') + '</p></div></div>' +
      invitePanel() +
      (list.map(function (a) { return a.status === 'draft' ? draftLine(a) : appCard(a, false); }).join('') || '<p class="empty">' + T('No applications yet.') + '</p>') +
      (H.can('*') ? wordingPanel() + docsPanel() : '');
  }
  var auditedApp = {};
  /** The declaration and the declaration of loyalty are edited in Settings → Templates (membership step 1). */
  function wordingPanel() {
    return '<section class="panel" id="ap-wording"><h2>' + T('Declaration on the form') + '</h2><p class="hint" style="margin-top:0">' + T('The words people agree to when they apply are kept with the church’s other templates.') + '</p>' +
      '<a class="btn small" href="#/settings/emails">' + T('Change the wording') + '</a></section>';
  }
  /** Administrators: the documents people should read (links). Admin-only words. */
  function docsPanel() {
    var pa = (S.settings() || {}).partnerApp || {}, links = (docsTyped || pa.links || []).slice(), eg = ['Constitution of ' + ((S.settings() || {}).churchName || 'the church'), 'Constitution of the denomination', 'Statement of faith'];
    while (links.length < Math.max(3, (pa.links || []).length + 1) && links.length < 8) links.push({ label: '', url: '' });
    return '<section class="panel" id="ap-docs" data-noauto><h2>Documents to read</h2>' +
      '<p class="hint" style="margin-top:0">Links shown on the form under “Please read before you apply”: your church’s constitution, the denomination’s or affiliation’s constitution, statements of faith. Put the documents online first (your website, or Google Drive shared with “Anyone with the link”) and paste the links here.</p>' +
      links.map(function (l, i) {
        return '<div class="two ap-doc"><label class="field">Name of the document<input class="ap-dl" data-i="' + i + '" maxlength="100" value="' + esc(l.label || '') + '" placeholder="' + esc(eg[i] || '') + '"></label>' +
          '<label class="field">Link<input class="ap-du" data-i="' + i + '" type="url" maxlength="500" value="' + esc(l.url || '') + '" placeholder="https://…"></label></div>';
      }).join('') +
      '<p id="ap-docerr" class="note bad" role="alert"' + (docsWrong ? '' : ' hidden') + '>' + esc(docsWrong) + '</p><button class="btn small save" data-act="people:appdocssave">Save</button></section>';
  }

  // Typed in "Documents to read" and not saved yet, and why it was refused: a change from elsewhere draws the page again
  var docsTyped = null, docsWrong = '';
  function docsBoxes() {
    var labels = document.querySelectorAll('.ap-dl'), urls = document.querySelectorAll('.ap-du');
    return Array.prototype.map.call(urls, function (u, i) { return { label: labels[i].value, url: u.value }; });
  }
  if (typeof window !== 'undefined') {
    document.addEventListener('input', function (ev) { if (ev.target.closest && ev.target.closest('#ap-docs')) docsTyped = docsBoxes(); });
    window.addEventListener('hashchange', function () { docsTyped = null; docsWrong = ''; });
  }

  /* ---------- printing: only the part asked for, on A4 (an application, or a sheet of name badges) ---------- */
  function printOnly(html, kind) {
    var box = document.getElementById('print-only') || document.body.appendChild(Object.assign(document.createElement('div'), { id: 'print-only' }));
    box.className = kind; box.innerHTML = html; document.documentElement.classList.add('printing');
    var done = function () { document.documentElement.classList.remove('printing'); box.innerHTML = ''; window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    var go = function () { try { window.print(); } catch (e) { done(); H.toast(T('Printing works best from a computer.'), true); } };
    if (kind === 'badges' && document.fonts && document.fonts.load) {   // Open Sans, as in the church's Google Doc (a usual font if offline)
      if (!document.getElementById('open-sans')) document.head.appendChild(Object.assign(document.createElement('link'), { id: 'open-sans', rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Open+Sans:wght@400;700&display=swap' }));
      Promise.race([document.fonts.load('700 35pt "Open Sans"'), new Promise(function (r) { setTimeout(r, 1500); })]).then(function () { setTimeout(go, 50); });
    } else setTimeout(go, 50);
  }

  /* ---------- templates (Settings → Templates; settings.templates) ---------- */
  // The church's own words, so the defaults are English like the declaration; a saved template wins, field by field.
  var TEMPLATES = {
    certificate: { heading: 'Certificate of membership', text: 'This is to certify that\n\n**{name}**\n\nwas received as a member of {church} on {date}.', signatures: ['Minister', 'Church secretary'] },
    renewal: { subject: 'Renew your membership of {church} for {year}', text: 'Dear {firstName},\n\nIt is time to renew your membership of {church} for {year}.\n\nPlease check that your details are right, and then renew.\n\nThank you for being part of our church family.' },
    notices: { title: 'Weekly notices – {date}', above: 'Here are this week’s notices.', headings: ['This week', 'For prayer', 'Coming up'], below: '' }
  };
  /** One template as it stands: what the church saved over the default. kind: 'certificate' | 'renewal' | 'notices'. */
  function templateOf(kind) {
    var saved = ((S.settings() || {}).templates || {})[kind];
    return JSON.parse(JSON.stringify(Object.assign({}, TEMPLATES[kind], saved || {})));
  }
  /** The certificate's page. t: a certificate template (the saved one if left out); date: yyyy-mm-dd. */
  function certificateHtml(name, date, t) {
    t = t || templateOf('certificate');
    var church = (S.settings() || {}).churchName || '', day = date ? H.fmt(date, true).replace(/^\S+ /, '') : '';
    var fill = function (html) { return html.replace(/\{name\}/g, function () { return esc(name); }).replace(/\{date\}/g, function () { return esc(day); }).replace(/\{church\}/g, function () { return esc(church); }); };
    var lines = (t.signatures || []).filter(Boolean).slice(0, 3);
    return '<div class="cert" data-own-words><h1>' + fill(esc(t.heading || '')) + '</h1><div class="cert-text">' + fill(RichText.html(t.text || '')) + '</div>' +
      (lines.length ? '<div class="cert-sigs">' + lines.map(function (l) { return '<p>' + fill(esc(l)) + '</p>'; }).join('') + '</div>' : '') + '</div>';
  }
  /** Print a person's certificate of membership, dated the day they were accepted (membership step 2 calls this). */
  function printCertificate(person, date) {
    if (!person) return;
    printOnly(certificateHtml(((person.firstName || person.preferredName || '') + ' ' + (person.lastName || '')).trim(), date || H.today()), 'certificate');
  }

  /* ---------- telling the Council, and the certificate until it is given (membership step 2; POPIA "Applying to become a Church Partner") ----------
   * The first Administrator's or Pastor's app that sees a new application saves toldAt on it, waits a moment, and – when the toldAt that
   * stands is its own (two phones may write at the same time: the last one stands) – sends one ordinary message with the person's name,
   * never an answer from the form. The message's id is made from the application, so the database refuses a second one in any case.
   * The Council's own record carries a short list, certs: [{ personId, name, on (accepted) }], as its members can't read applications. */
  var TOLD_DAYS = 7, tried = {}, certSig = {}, soonTimer = null;
  function isCouncil(b) { return /council/i.test((b || {}).name || ''); }   // as Petty cash and the Archives find it
  function councils() { return S.list('leaderBodies').filter(isCouncil); }
  function office(id) { var p = S.get('people', id); return !!p && (p.appRole === 'admin' || p.appRole === 'pastor'); }
  /** The Council's members (and the church secretary when asked), without the office – it sees the to-do – and without the person it is about. */
  function councilTo(about, secretaries) {
    var ids = []; councils().forEach(function (b) { ids = ids.concat(b.memberIds || []); });
    if (secretaries) ids = ids.concat((S.settings() || {}).secretaryIds || []);
    return ids.filter(function (id, i) { return id && id !== about && ids.indexOf(id) === i && !office(id); });
  }
  /** One ordinary message to these people, from whoever is signed in. */
  function tellPeople(ids, title, body, id) {
    var u = H.user(); if (!u || !ids.length || !H.isOn('messages')) return;
    var m = Msg.make({ kind: 'people', groupId: '', name: '' }, title, body, S.get('people', u.id) || u, { people: S.list('people') }, ids);
    if (m.error) return;
    if (id) m.id = id;
    S.put('messages', m);
  }
  function quiet() { return !canReview() || !!S.preview() || S.offline() || S.quotaView(); }
  function untold(a) { return a.status === 'waiting' && !a.toldAt && !tried[a.id] && String(a.createdAt || '').slice(0, 10) >= daysAgo(TOLD_DAYS); }
  function tellCouncil(a) {
    if (!councilTo(a.personId, true).length) return;
    var stamp = new Date().toISOString() + ' ' + Math.random().toString(36).slice(2, 8);
    tried[a.id] = 1; a = JSON.parse(JSON.stringify(a)); a.toldAt = stamp; S.put('partnerApps', a);
    setTimeout(function () {
      var now = S.get('partnerApps', a.id), p = S.get('people', a.personId);
      if (quiet() || !p || !now || now.toldAt !== stamp) return;   // another phone's stands: it tells them
      tellPeople(councilTo(a.personId, true), T('Partnership application'), T('{name} has applied to become a Church Partner. A Pastor will bring it to the Council.', { name: H.name(p) }), 'told_' + a.id);
    }, 1500);
  }
  /** Is this person's certificate still to be given? Only applications accepted since step 2 (certDue), for someone still a Church Partner here. */
  function stillPartner(p) { return !!p && p.active !== false && !P.deceased(p) && Msg.partnerLevel(p); }
  function certOwed(a) { return a.status === 'accepted' && !!a.certDue && !a.certOn && stillPartner(S.get('people', a.personId)); }
  function certsDue() { return canReview() ? S.find('partnerApps', certOwed) : []; }
  /** Bring the Council's list up to date. newId: an application being accepted now (the person's own record is saved just after).
   *  A name leaves the list only when something says so (given, no longer a Church Partner, deleted) – never because this phone
   *  doesn't hold the application yet. */
  function syncCerts(newId) {
    councils().forEach(function (b) {
      var out = {};
      (b.certs || []).forEach(function (c) {
        var p = S.get('people', c.personId), as = S.find('partnerApps', function (a) { return a.personId === c.personId && a.status !== 'draft'; });
        if ((p && !stillPartner(p)) || (as.length && !as.some(function (a) { return certOwed(a); }))) return;
        out[c.personId] = c;
      });
      S.find('partnerApps', function (a) { return certOwed(a) || (newId && a.id === newId); }).forEach(function (a) { out[a.personId] = { personId: a.personId, name: H.name(S.get('people', a.personId)), on: a.approvedOn || '' }; });
      var list = Object.keys(out).map(function (k) { return out[k]; }).sort(function (x, y) { return x.on < y.on ? -1 : x.on > y.on ? 1 : x.name < y.name ? -1 : 1; });
      var flat = function (l) { return JSON.stringify((l || []).map(function (c) { return [c.personId, c.name, c.on]; })); }, sig = flat(list), step = flat(b.certs) + '>' + sig;
      if (sig === flat(b.certs) || (!newId && certSig[b.id] === step)) return;   // the same change (from this list to that one) twice running is not made: two phones never argue
      certSig[b.id] = step;
      b = JSON.parse(JSON.stringify(b)); if (list.length) b.certs = list; else delete b.certs;
      S.put('leaderBodies', b);
    });
  }
  /** A moment after signing in and after anything changes, on Administrators' and Pastors' phones. A timer that fired late (the phone was
   *  asleep) starts again, so the latest records are in before anything is written. */
  function applySoon() {
    if (soonTimer || quiet()) return;
    var due = Date.now() + 3000;
    soonTimer = setTimeout(function () {
      soonTimer = null;
      if (Date.now() - due > 3000) return applySoon();
      S.awake(applyNow);   // a tab that rested: once it is back and has the latest records
    }, 3000);
  }
  function applyNow() {
    if (quiet()) return;
    if (H.isOn('messages')) S.find('partnerApps', untold).forEach(tellCouncil);
    syncCerts();
    draftsSweep();
  }
  S.onChange(applySoon);

  /* ---------- name badges ---------- */
  function badgesWaiting() { return canReview() ? S.find('people', function (p) { return p.badgeWanted && !p.badgePrinted && p.active !== false; }).sort(P.SORTS.first.cmp) : []; }
  function renderBadges(sub) {
    if (sub === 'layout') return renderLayout();
    state.badgeDraft = null;
    var back = '<a class="crumb" href="#/people">' + H.icon(H.ICON.back, 16) + T('People') + '</a>';
    if (!canReview()) return back + '<p class="empty">' + T('This is for Administrators and Pastors.') + '</p>';
    var list = badgesWaiting();
    return back + '<div class="page-head"><div><h1>' + T('Name badges') + '</h1><p class="lead">' + (onLabels(badgeLayout()) ? T('Print them on label paper and stick them on.') : T('Print them on A4, cut along the lines and slide them into the laminate pouches.')) + '</p></div>' +
      (list.length ? '<div class="btns"><button class="btn primary" data-act="people:badgeprint">' + H.icon('M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v7H6z', 18) + TN('Print {n} badge', 'Print {n} badges', list.length) + '</button>' +
        '<button class="btn" data-act="people:badgedone">' + T('Mark as printed') + '</button>' : '<div class="btns">') + (H.can('*') ? '<a class="btn" href="#/people/badges/layout">' + T('Badge layout') + '</a>' : '') + '</div></div>' +
      (list.length ? '<div class="badge-prev">' + list.map(function (p) {
        return '<div class="badge"><b>' + esc(p.preferredName || p.firstName) + '</b><span>' + esc(p.lastName) + '</span><button class="icon-btn ghost" data-act="people:badgeoff" data-id="' + p.id + '" aria-label="' + esc(T('Remove') + ': ' + H.name(p)) + '" title="' + esc(T('Remove')) + '">' + H.icon(H.ICON.x, 14) + '</button></div>';
      }).join('') + '</div><p class="hint">' + T('Printing works best from a computer.') + '</p>' : '<p class="empty">' + T('No name badges waiting. Tick “Make a name badge” when you add someone, or use the button on their page.') + '</p>');
  }
  /** The church's badge layout (People → Name badges → Badge layout; js/badges.js): its own A4 sheet, or label paper. */
  function badgeLayout() { return Badges.layout((S.settings() || {}).badgeLayout); }
  function onLabels(L) { return L.lines !== 'thick'; }   // label paper (or a layout of their own): a sheet may be partly used
  /** The sheets to print for these people (first name or the name they go by, then surname). */
  function badgeSheets(list, opts, L) {
    return Badges.sheets(list.map(function (p) { return { first: p.preferredName || p.firstName || '', last: p.lastName || '' }; }), L || badgeLayout(), opts);
  }
  /** Print badges for these people: on label paper, first ask which label to start at (a partly used sheet). why: for the audit log. */
  function printBadges(list, why) {
    if (!list.length) return;
    var L = badgeLayout(), go = function (start) { if (why) S.audit(why + ': ' + list.length, 'people'); printOnly(badgeSheets(list, { start: start }, L), 'badges'); };
    if (!onLabels(L)) return go(1);
    state.badgeQueue = list;
    var n = Badges.perPage(L);
    H.modal(H.dialogHead(TN('Print {n} badge', 'Print {n} badges', list.length), T('On label paper: {n} labels to a sheet.', { n: n })) + '<div class="dlg-body">' +
      '<label class="field">' + T('Start at label') + '<input type="number" id="bp-start" min="1" max="' + n + '" value="1" inputmode="numeric"><small>' + T('1 is the top-left label; they are counted across, then down. Use a later one if some labels on the sheet are used.') + '</small></label>' +
      '</div><div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn primary" data-act="people:badgego" data-why="' + esc(why || '') + '">' + T('Print') + '</button></div>', T('Print'));
  }
  /** People → Name badges → Badge layout (Administrators): the size of each badge and how they sit on the page. */
  var LAYOUT_FIELDS = [['cols', 'Labels across', 1], ['rows', 'Labels down', 1], ['w', 'Label width (mm)', 0.1], ['h', 'Label height (mm)', 0.1],
    ['top', 'Top margin (mm)', 0.01], ['left', 'Left margin (mm)', 0.01], ['gapX', 'Gap between columns (mm)', 0.01], ['gapY', 'Gap between rows (mm)', 0.01]];
  function renderLayout() {
    var back = '<a class="crumb" href="#/people/badges">' + H.icon(H.ICON.back, 16) + T('Name badges') + '</a>';
    if (!H.can('*')) return back + '<p class="empty">This is for Administrators.</p>';
    var L = state.badgeDraft || (state.badgeDraft = badgeLayout());
    var opt = function (v, t, on) { return '<option value="' + esc(v) + '"' + (on ? ' selected' : '') + '>' + esc(t) + '</option>'; };
    return back + '<div class="page-head"><div><h1>Badge layout</h1><p class="lead">The size of each name badge and where it sits on the page: the church’s own sheet to cut and laminate, or sticky label paper (with or without gaps between the labels).</p></div></div>' +
      '<div class="grid2"><section class="panel" id="bl-form" data-noauto>' +
      '<label class="field">Paper<select id="bl-preset">' + Object.keys(Badges.PRESETS).map(function (k) { return opt(k, Badges.PRESETS[k].name, L.preset === k); }).join('') + opt('custom', 'My own measurements', L.preset === 'custom') + '</select>' +
      '<small>For other label paper, choose My own measurements and copy them from the label packet (or measure a sheet with a ruler).</small></label>' +
      '<div class="two">' + LAYOUT_FIELDS.map(function (f) { return '<label class="field">' + f[1] + '<input type="number" id="bl-' + f[0] + '" min="0" step="' + f[2] + '" value="' + L[f[0]] + '" inputmode="decimal"></label>'; }).join('') + '</div>' +
      '<div class="two"><label class="field">Page size<select id="bl-page">' + Object.keys(Badges.PAGES).map(function (k) { return opt(k, Badges.PAGES[k].label + ' (' + Badges.PAGES[k].w + ' × ' + Badges.PAGES[k].h + ' mm)', L.page === k); }).join('') + '</select></label>' +
      '<label class="field">Lines around each badge<select id="bl-lines">' + opt('thick', 'Thick lines to cut along (3 pt)', L.lines === 'thick') + opt('thin', 'Thin lines', L.lines === 'thin') + opt('none', 'No lines (label paper)', L.lines === 'none') + '</select></label></div>' +
      '<div class="note warn" id="bl-err" role="alert"' + (Badges.problems(L).length ? '' : ' hidden') + '>' + esc(Badges.problems(L).join(' ')) + '</div>' +
      '<p class="hint">Before printing a batch on label paper, print a test page on plain paper and hold it against a sheet of labels up to the light.</p>' +
      '<div class="btns"><button class="btn primary" data-act="people:layoutsave">Save</button><button class="btn" data-act="people:layouttest">Print a test page</button>' +
      '<button class="btn" data-act="people:layoutreset">Back to the church’s layout</button></div></section>' +
      '<section class="panel"><h2>How a sheet will look</h2><div class="bl-prev" id="bl-prev">' + layoutPreview(L) + '</div><p class="hint" id="bl-count">' + layoutCount(L) + '</p></section></div>';
  }
  function layoutCount(L) { return Badges.perPage(L) + ' badges to a sheet, each ' + L.w + ' × ' + L.h + ' mm.'; }
  /** A small drawing of one sheet, with example names (dashed outlines where there are no lines: the edges of the labels). */
  function layoutPreview(L) {
    var pg = Badges.PAGES[L.page] || Badges.PAGES.A4, scale = 300 / (pg.w * 96 / 25.4), ex = [['Thandi', 'Mokoena'], ['Pieter', 'van Wyk'], ['Christopher', 'Abrahamse'], ['Jo', 'Smith']];
    if (Badges.problems(L).length) return '<p class="muted">Fix the measurements to see the sheet.</p>';
    var names = []; for (var i = 0; i < Badges.perPage(L); i++) names.push({ first: ex[i % 4][0], last: ex[i % 4][1] });
    var html = Badges.sheets(names, L).replace(/class="lab"/g, 'class="lab' + (L.lines === 'none' ? ' paper' : '') + '"').replace('class="sheet', 'style="transform:scale(' + scale.toFixed(4) + ')" class="sheet');
    return '<div class="bl-page" style="width:' + (pg.w * 96 / 25.4 * scale).toFixed(1) + 'px;height:' + (pg.h * 96 / 25.4 * scale).toFixed(1) + 'px">' + html + '</div>';
  }
  /** The layout as typed in the boxes. */
  function layoutTyped() {
    var g = function (id) { var e = document.getElementById('bl-' + id); return e ? e.value : ''; }, out = { preset: g('preset'), page: g('page'), lines: g('lines') };
    LAYOUT_FIELDS.forEach(function (f) { out[f[0]] = g(f[0]); });
    return Badges.layout(out);
  }
  /** A box changed: choosing a paper fills in its measurements; changing a measurement makes it your own. Redraw the preview. */
  function layoutChanged(t) {
    var L;
    if (t.id === 'bl-preset' && t.value !== 'custom') {
      L = Badges.layout({ preset: t.value });
      LAYOUT_FIELDS.forEach(function (f) { document.getElementById('bl-' + f[0]).value = L[f[0]]; });
      document.getElementById('bl-page').value = L.page; document.getElementById('bl-lines').value = L.lines;
    } else if (t.id !== 'bl-preset' && t.id !== 'bl-lines') {
      var pr = document.getElementById('bl-preset'), base = pr.value !== 'custom' && Badges.layout({ preset: pr.value });
      if (base && t.id !== 'bl-page' ? +t.value !== base[t.id.slice(3)] : base && t.value !== base.page) pr.value = 'custom';
    }
    L = state.badgeDraft = layoutTyped();
    var pb = Badges.problems(L), err = document.getElementById('bl-err');
    err.textContent = pb.join(' '); err.hidden = !pb.length;
    document.getElementById('bl-prev').innerHTML = layoutPreview(L);
    document.getElementById('bl-count').textContent = pb.length ? '' : layoutCount(L);
  }
  /** On a person's page (Administrators and Pastors): their name badge. */
  var BADGE_IC = 'M3 5h18v14H3zM8 11a2 2 0 1 0 0-.01M5.5 16c.6-1.5 1.7-2 2.5-2s1.9.5 2.5 2M14 10h4M14 14h4', MAIL_IC = 'M3 6h18v12H3zM3 7l9 7 9-7';
  /** On a person's page: { say: what the first card says, act: the button behind ☰ }. */
  function badgeLine(p) {
    if (!canReview() || !p || p.active === false || P.deceased(p)) return null;
    var s = p.badgeWanted && !p.badgePrinted ? '<span class="tag warn">' + T('Name badge waiting to be printed') + '</span>' : p.badgePrinted ? '<span class="muted small">' + T('Name badge printed on {date}', { date: esc(H.fmt(p.badgePrinted)) }) + '</span>' : '';
    return { say: s, act: p.badgeWanted && !p.badgePrinted ? '<a class="btn" href="#/people/badges">' + H.icon(BADGE_IC, 18) + T('Name badges') + '</a>' : '<button class="btn" data-act="people:badgeon" data-id="' + p.id + '">' + H.icon(BADGE_IC, 18) + T('Make a name badge') + '</button>' };
  }
  /** Put these people on the list of name badges to print (People → Name badges), from a search or the People list. How many were added. */
  function addBadges(list, from) {
    var today = H.today(), n = 0;
    list.forEach(function (p) {
      if (!p || p.active === false || P.deceased(p) || (p.badgeWanted && !p.badgePrinted)) return;   // already waiting
      setBadge(p, today, p.badgePrinted || '', ''); n++;
    });
    if (n) S.audit('Added ' + n + ' name badge' + (n === 1 ? '' : 's') + ' to print (' + from + ')', 'people');
    return n;
  }
  function setBadge(p, wanted, printed, why) {
    p = JSON.parse(JSON.stringify(p));
    if (wanted) p.badgeWanted = wanted; else delete p.badgeWanted;
    if (printed) p.badgePrinted = printed; else delete p.badgePrinted;
    S.put('people', p, why);
  }

  /* ---------- inviting people to apply: by email, a QR code to scan, a poster and a paper form ----------
   * The form is on the person's own page, so they need to be able to sign in: inviting someone without access can give them
   * Basic access (Administrators, and Pastors who may give access). Their details get partnerInvited (the date), shown on
   * their page. The link is this Church & Trellis's address + #/people/apply; it is remembered through signing in (app.js). */
  function applyLink() {   // with ?c= when this church was opened by its own link, as in js/people/welcome.js (startLink): it is read on other devices too
    var r = window.CHURCH_HUB_CHURCH || {}, q = r.projectId && (r.from === 'link' || r.from === 'device') ? '?c=' + r.projectId : '';
    return location.origin + location.pathname.replace(/index\.html$/, '') + q + '#/people/apply';
  }
  function canGiveAccess() { return H.can('*') || H.can('access.manage'); }
  function signsIn(p) { return !!(p.email && p.appRole && p.appRole !== 'none'); }
  function partnerWord() { var w = (window.Wording && Wording.words(S.settings() || {}).partner) || []; return w[0] || T('Church Partner'); }
  function inviteText(names) {
    var st = S.settings() || {};
    return T('Dear {name},', { name: names }) + '\n\n' + T('Thank you for being part of {church}. We would love to invite you to become a {partner}: you can vote at church meetings, and lead or teach in the church.', { church: st.churchName || '', partner: partnerWord() }) +
      '\n\n' + T('You can apply in Church & Trellis, on your phone or computer:') + '\n' + applyLink() + '\n\n' + T('Sign in with your email address, answer a few questions and send it. A Pastor will be in touch.') + '\n\n' + T('With love,') + '\n' + (st.churchName || '');
  }
  /** The invitation for one or more people (ids): who it reaches, Basic access for those who can't sign in yet, the email. */
  function invite(ids) {
    var all = ids.map(function (id) { return S.get('people', id); }).filter(Boolean), can = all.filter(mayApply), skip = all.length - can.length;
    var noEmail = can.filter(function (p) { return !p.email; }), noAccess = can.filter(function (p) { return p.email && !signsIn(p); });
    var to = can.filter(function (p) { return p.email; }), one = to.length === 1;
    var who = one ? (to[0].preferredName || to[0].firstName) : T('friends');
    H.modal(H.dialogHead(T('Invite to become a {partner}', { partner: partnerWord() }), TN('{n} person', '{n} people', can.length)) + '<div class="dlg-body" data-noauto>' +
      (skip ? '<p class="hint" style="margin-top:0">' + TN('{n} person is left out: already a Church Partner, a child, or no longer at the church.', '{n} people are left out: already Church Partners, children, or no longer at the church.', skip) + '</p>' : '') +
      (noEmail.length ? '<p class="note warn" style="margin-top:0">' + TN('{n} has no email address, so can’t get the email or sign in: {names}. Show them the QR code, or give them a paper form.', '{n} have no email address, so can’t get the email or sign in: {names}. Show them the QR code, or give them a paper form.', noEmail.length).replace('{names}', esc(noEmail.map(H.name).join(', '))) + '</p>' : '') +
      (noAccess.length ? (canGiveAccess() ? '<label class="check"><input type="checkbox" id="iv-access" checked><span>' + TN('Give {n} person Basic access, so they can sign in with their email address and apply', 'Give {n} people Basic access, so they can sign in with their email address and apply', noAccess.length) + '</span></label>'
        : '<p class="note warn">' + TN('{n} can’t sign in yet. Ask an Administrator to give them Basic access first.', '{n} can’t sign in yet. Ask an Administrator to give them Basic access first.', noAccess.length) + '</p>') : '') +
      (to.length ? '<label class="field">' + T('Subject') + '<input id="iv-sub" value="' + esc(T('Become a {partner} at {church}', { partner: partnerWord(), church: (S.settings() || {}).churchName || '' })) + '"></label>' +
        '<label class="field">' + T('Message') + '<textarea id="iv-body" rows="9">' + esc(inviteText(who)) + '</textarea>' + (one ? '' : '<small>' + T('Sent as one email, with everyone in Bcc so they don’t see each other’s addresses.') + '</small>') + '</label>' : '') +
      '</div><div class="dlg-foot"><button class="btn" data-act="people:inviteqr">' + T('Show the QR code') + '</button>' +
      (to.length ? '<button class="btn primary" data-act="people:invitesend" data-ids="' + esc(can.map(function (p) { return p.id; }).join(',')) + '">' + T('Email the invitation') + '</button>' : '') + '</div>', T('Invite'));
  }
  /** The QR code for the form (to scan with a phone camera) and the link, with a button to copy it. */
  function qrBlock(px) { return '<div class="qr-box">' + QR.svg(applyLink(), { px: px || 200 }) + '<p class="qr-link">' + esc(applyLink()) + '</p></div>'; }
  function invitePanel() {
    if (!canReview() || !window.QR) return '';
    return '<section class="panel" id="app-invite" data-noauto><h2>' + T('Invite people') + '</h2><p class="hint" style="margin-top:0">' + T('Send the form by email from someone’s page, or tick people in Advanced search and choose Invite. For the welcome desk: the QR code below, a poster, or a paper form. To apply in Church & Trellis, people need to be able to sign in.') + '</p>' +
      '<div class="row" style="gap:18px;flex-wrap:wrap;align-items:center">' + qrBlock(150) + '<div class="btns" style="flex-direction:column;align-items:stretch">' +
      '<button class="btn" data-act="people:invitecopy">' + T('Copy the link') + '</button><button class="btn" data-act="people:invitposter">' + T('Print a poster') + '</button><button class="btn" data-act="people:invitepaper">' + T('Print a paper form') + '</button></div></div></section>';
  }
  /** On a person's page (Administrators and Pastors): invite them, or when they were invited. */
  function inviteLine(p) {
    if (!canReview() || !mayApply(p) || !window.QR) return null;
    if (S.find('partnerApps', function (x) { return x.personId === p.id && x.status === 'waiting'; }).length) return null;
    return { say: p.partnerInvited ? '<span class="muted small">' + T('Invited to become a Church Partner on {date}', { date: esc(H.fmt(p.partnerInvited, true)) }) + '</span>' : '',
      act: '<button class="btn" data-act="people:invite" data-id="' + p.id + '">' + H.icon(MAIL_IC, 18) + T(p.partnerInvited ? 'Invite again' : 'Invite to become a Church Partner') + '</button>' };
  }
  /** A4 poster for the welcome desk, and a paper form (the same questions as Church & Trellis's, with lines to write on). */
  function posterHtml() {
    var st = S.settings() || {};
    return '<div class="sheet poster"><h1>' + esc(T('Become a {partner}', { partner: partnerWord() })) + '</h1><p class="big">' + esc(st.churchName || '') + '</p>' + qrBlock(380) +
      '<ol><li>' + esc(T('Scan the code with your phone’s camera (or type the address).')) + '</li><li>' + esc(T('Sign in with the email address the church office has for you.')) + '</li><li>' + esc(T('Answer a few questions and send it. A Pastor will be in touch.')) + '</li></ol>' +
      '<p class="small">' + esc(T('No email address on file, or rather use paper? Ask the church office for a form.')) + '</p></div>';
  }
  function paperHtml() {
    var st = S.settings() || {}, line = function (l, n) { return '<div class="pf-q"><b>' + esc(l) + '</b>' + new Array((n || 1) + 1).join('<span class="pf-line"></span>') + '</div>'; };
    var yn = function (l) { return '<div class="pf-q"><b>' + esc(l) + '</b> <span class="pf-yn">☐ ' + esc(T('Yes')) + ' &nbsp; ☐ ' + esc(T('No')) + '</span></div>'; };
    return '<div class="sheet paper-form"><div class="pf-head"><div><h1>' + esc(T('Apply to become a {partner}', { partner: partnerWord() })) + '</h1><p>' + esc(st.churchName || '') + '</p></div>' + QR.svg(applyLink(), { px: 90 }) + '</div>' +
      line(T('Name')) + line(T('Home address'), 2) + '<div class="two">' + line(T('Mobile')) + line(T('Email')) + '</div>' + '<div class="two">' + line(T('ID number')) + line(T('Birthday')) + '</div>' + line(T('Coming to the church since')) +
      '<div class="two">' + line(T('Spouse’s name')) + line(T('Wedding anniversary')) + '</div>' + line(T('Children’s names')) +
      yn(T('Have you put your trust in the Lord Jesus Christ for forgiveness and eternal life?')) + line(T('How did you come to faith?'), 3) +
      yn(T('Are you a member of another church?')) + line(T('If so, which one – and should we contact them about moving your membership?')) +
      yn(T('Would you come to a membership class?')) + line(T('Do you go to a Bible study or Midweek Group? Which one?')) + line(T('How would you like to serve in the church?'), 2) +
      (readLinks().length ? '<div class="pf-q"><b>' + esc(T('Please read before you apply')) + '</b><ul class="pf-links">' + readLinks().map(function (l) { return '<li>' + esc(l.label || '') + (l.label ? ': ' : '') + esc(l.url) + '</li>'; }).join('') + '</ul></div>' : '') +
      '<div class="pf-q"><b>' + esc(T('Declaration')) + '</b><p class="decl">' + esc(declaration()) + '</p><p>☐ ' + esc(T('I agree with the declaration above.')) + '<br>☐ ' + esc(T('I agree to be in the church directory, so other members can see my contact details.')) + '</p></div>' +
      (loyalty() ? '<div class="pf-q"><b>' + esc(T('Declaration of loyalty')) + '</b><p class="decl">' + esc(loyalty()) + '</p><p>☐ ' + esc(T('I make this declaration.')) + '</p></div>' : '') +
      '<div class="two">' + line(T('Signed')) + line(T('Date')) + '</div></div>';
  }

  Object.assign(P.actions, {
    invite: function (el) { invite([el.dataset.id]); },
    inviteqr: function () {
      H.modal(H.dialogHead(T('Scan to apply'), T('Point a phone’s camera at the code.')) + '<div class="dlg-body" style="text-align:center">' + qrBlock(260) + '</div>' +
        '<div class="dlg-foot"><button class="btn" data-act="people:invitecopy">' + T('Copy the link') + '</button><button class="btn primary" data-act="hub:close">' + T('Close') + '</button></div>', T('Scan to apply'));
    },
    invitecopy: function () {
      var done = function () { H.toast(T('Link copied')); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(applyLink()).then(done, function () { window.prompt(T('Copy the link'), applyLink()); });
      else window.prompt(T('Copy the link'), applyLink());
    },
    invitposter: function () { printOnly(posterHtml(), 'invite'); },
    invitepaper: function () { printOnly(paperHtml(), 'invite'); },
    invitesend: function (el) {
      var ids = String(el.dataset.ids || '').split(',').filter(Boolean), ppl = ids.map(function (id) { return S.get('people', id); }).filter(Boolean);
      var give = document.getElementById('iv-access'), today = H.today(), granted = 0;
      ppl.forEach(function (p0) {
        var p = JSON.parse(JSON.stringify(p0)), why = [];
        if (give && give.checked && p.email && !signsIn(p) && canGiveAccess()) { p.appRole = 'member'; granted++; why.push('given Basic access'); }
        p.partnerInvited = today;
        S.put('people', p, 'Invited to become a Church Partner' + (why.length ? ' (' + why.join(', ') + ')' : '') + ': ' + H.name(p));
      });
      var mail = ppl.filter(function (p) { return p.email; }).map(function (p) { return p.email; }), st = S.settings() || {}, E = window.Emails, method = E ? E.getMethod(st) : 'mail';
      var opts = { subject: document.getElementById('iv-sub').value, body: document.getElementById('iv-body').value, from: st.emailGmail || '' };
      if (mail.length === 1) opts.to = mail[0]; else { opts.to = st.emailOffice || st.emailGmail || ''; opts.bcc = mail.join(','); }
      var url = E.makeSendUrl(method, opts);
      H.closeModal(); H.render(); H.toast(granted ? TN('{n} given Basic access – now send the email', '{n} given Basic access – now send the email', granted) : T('Now send the email'));
      if (method === 'gmail') window.open(url, '_blank', 'noopener,noreferrer'); else location.href = url;
    },
    appsend: function () {
      if (sending) return;
      var g = function (id) { var e = document.getElementById(id); return e ? e.value.trim() : ''; }, r = function (n) { var e = document.querySelector('input[name="' + n + '"]:checked'); return e ? e.value : ''; };
      var err = document.getElementById('ap-err'), u = H.user(), p = S.get('people', u.id), id = g('ap-id').replace(/\s+/g, '');
      var born = p.birthDate || g('ap-birth') || (window.Countries ? Countries.birthFromId(id, idCountry(), H.today()) : '');
      var bad = function (msg) { err.textContent = msg; err.hidden = false; return true; };
      if ((!/^\d{6,20}$/.test(id) && bad(T('Please type your ID number (numbers only).'))) || (!born && bad(T('Please give your date of birth.'))) ||
        (born && H.today().slice(0, 4) - born.slice(0, 4) - (H.today().slice(5) < born.slice(5) ? 1 : 0) < 18 && bad(T('You need to be 18 or older to become a Church Partner.'))) || (!g('ap-since') && bad(T('When did you start coming to the church?'))) ||
        ((!r('ap-faith') || !r('ap-other') || !r('ap-class')) && bad(T('Please answer Yes or No to each question.'))) || (!g('ap-story') && bad(T('Please tell us briefly how you came to faith.'))) ||
        (!document.getElementById('ap-decl').checked && bad(T('Please tick that you agree with the declaration.'))) ||
        (!document.getElementById('ap-dir').checked && bad(T('Church Partners are in the church directory – please tick that you agree.'))) ||
        (document.getElementById('ap-loyal') && !document.getElementById('ap-loyal').checked && bad(T('Please tick that you make the declaration of loyalty.')))) return;
      if (mine() && mine().status === 'waiting') { forget(); H.render(); return; }   // sent already, on another phone
      var a = Object.assign({ personId: p.id }, typed(), { declaration: declaration(), directory: true, status: 'waiting' }), d = myDraft();
      delete a.birthDate;
      if (S.offline() || S.preview() || S.quotaView()) { S.put('partnerApps', a); return; }   // nothing can be sent now: the Store says why, and the form stays
      if (d) a.id = d.id;
      sending = true;
      if (!p.birthDate && born) a.birthDate = born;   // copied to their details when accepted
      if (loyalty()) a.loyalty = loyalty();
      S.idNumber(p.id).then(function (have) { return have ? null : S.setIdNumber(p.id, id, 'Gave their ID number when applying to become a Church Partner'); }).catch(function () { /* the church office can add it */ }).then(function () {
        a.createdAt = S.now();   // the day it is sent, not the day the draft was started: every count of days goes by it
        S.put('partnerApps', a, 'Applied to become a Church Partner');
        forget();
        // The Administrators and Pastors see it in Messages (the Office) and on Home's to-do: their phones work the note out from the
        // application (js/notes.js); nothing is written to Messages (one shape for notes, step 2b)
        H.go('me'); H.toast(T('Sent – a Pastor will be in touch'));
      }).then(function () { sending = false; }, function (e) { sending = false; throw e; });
    },
    appdraftdel: function () {
      H.modal(H.dialogHead(T('Delete my draft'), T('This can’t be undone')) + '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn danger" data-act="people:appdraftgone">' + T('Delete') + '</button></div>', T('Delete my draft'));
    },
    appdraftgone: function () {
      var d = myDraft(); H.closeModal(); if (!d) { H.render(); return; }
      if (S.offline() || S.preview() || S.quotaView()) { S.remove('partnerApps', d.id); return; }   // the Store says why
      forget(); dropDrafts(d.personId); H.render(); H.toast(T('Deleted'));
    },
    appwithdraw: function () { var a = mine(); if (a && a.status === 'declined') S.remove('partnerApps', a.id, ''); H.render(); },   // OK on "Not accepted for now"
    certprint: function (el) { var a = S.get('partnerApps', el.dataset.id); if (a && canReview() && a.status === 'accepted') printCertificate(S.get('people', a.personId), a.approvedOn); },
    certgiven: function (el) {
      var a = S.get('partnerApps', el.dataset.id); if (!a || !canReview() || !certOwed(a)) return;
      H.modal(H.dialogHead(T('Certificate given'), H.name(S.get('people', a.personId))) + '<div class="dlg-body"><label class="field req">' + T('Given on') + '<input type="date" id="cg-date" max="' + H.today() + '" value="' + H.today() + '"></label></div>' +
        '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn primary" data-act="people:certsave" data-id="' + a.id + '">' + T('Save') + '</button></div>', T('Certificate given'));
    },
    certsave: function (el) {
      var a = S.get('partnerApps', el.dataset.id), u = H.user(); if (!a || !u || !canReview() || a.status !== 'accepted') return;
      var d = document.getElementById('cg-date').value; if (!d || d > H.today()) d = H.today();
      a = JSON.parse(JSON.stringify(a)); a.certOn = d; a.certBy = H.name(S.get('people', u.id) || u);
      S.put('partnerApps', a, 'Certificate of membership given: ' + H.name(S.get('people', a.personId)));
      syncCerts();
      H.closeModal(); H.render(); H.toast(T('Saved'));
    },
    appdoc: function (el) { readApplicationDocument(el.dataset.id); },
    reqfile: function () { if (req && req.data) saveB64(req.name, req.type, req.data); },
    reqedit: function () { if (writesReq()) reqDialog(); },
    reqnofile: function () { reqDraft = null; showReqFile(); },
    reqsave: function () {
      if (!writesReq()) return;
      var text = document.getElementById('ap-req-t').value.replace(/\r\n?/g, '\n').trim().slice(0, REQ_MAX), link = document.getElementById('ap-req-l').value.trim(), e = document.getElementById('ap-req-err');
      if (link && !okLink(link)) { e.textContent = T('The link should start with https://'); e.hidden = false; return; }
      if (!text && !link && !reqDraft) { e.textContent = T('Write something, add a link or choose a file.'); e.hidden = false; return; }
      var p = { text: text, link: link.slice(0, 500) }; if (reqDraft) { p.name = reqDraft.name; p.type = reqDraft.type; p.data = reqDraft.data; }
      H.busy(T('Saving…'), function () { return S.setPartnerRequirements(p, req ? 'Changed what it takes to become a Church Partner' : 'Wrote what it takes to become a Church Partner'); })
        .then(function () { req = p; H.closeModal(); H.render(); H.toast(T('Saved')); }, function (er) { console.error(er); H.toast(T('Couldn’t save it. Please try again.'), true); });
    },
    reqdel: function (el) {
      if (!writesReq() || !H.confirmBtn(el, T('Remove') + '?')) return;
      S.setPartnerRequirements(null, 'Removed what it takes to become a Church Partner').then(function () { req = null; H.closeModal(); H.render(); H.toast(T('Deleted')); });
    },
    appaccept: function (el) {
      var a = S.get('partnerApps', el.dataset.id); if (!a || !canReview()) return;
      H.modal(H.dialogHead(T('Accept'), T('They become a Church Partner from this date, and agree to be in the church directory.')) + '<div class="dlg-body">' +
        '<div class="two"><label class="field req">' + T('Date approved') + '<input type="date" id="aa-date" max="' + H.today() + '" value="' + H.today() + '"></label>' +
        '<label class="field">' + T('Approved by') + '<input id="aa-by" maxlength="80" placeholder="' + esc(T('e.g. Church Council')) + '"></label></div>' +
        '<label class="field">' + T('Note') + '<textarea id="aa-note" rows="2" maxlength="300"></textarea></label></div>' +
        '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn primary" data-act="people:appaccepted" data-id="' + a.id + '">' + T('Accept') + '</button></div>', T('Accept'));
    },
    appaccepted: function (el) {
      var a = S.get('partnerApps', el.dataset.id); if (!a || !canReview()) return;
      if (S.offline() || S.preview() || S.quotaView()) { S.put('partnerApps', a); return; }   // nothing can be saved now, and the Store says why; a message could wait on the phone and go out later, so none may be written
      var d = document.getElementById('aa-date').value || H.today(), was = S.get('people', a.personId); if (!was) return;
      var p = JSON.parse(JSON.stringify(was)), wasCat = p.category;
      p.category = 'Church Partner'; p.partnerSince = d;
      if (a.since && !p.attendingSince) p.attendingSince = a.since;   // from the form
      if (a.birthDate && !p.birthDate) p.birthDate = a.birthDate;
      a = JSON.parse(JSON.stringify(a)); a.status = 'accepted'; a.approvedOn = d; a.approvedBy = document.getElementById('aa-by').value.trim().slice(0, 80); a.note = document.getElementById('aa-note').value.trim().slice(0, 300);
      a.certDue = true;   // their certificate is followed until it is given
      S.put('partnerApps', a);
      dropDrafts(a.personId);   // one left behind by an older copy of the app
      syncCerts(a.id);
      S.put('people', p, 'Accepted as a Church Partner (application): ' + H.name(p));   // after the Council's list, so that Undo offers this change
      P.partnerAgrees(p, wasCat);   // Contact details: agreed on the form
      var on = H.fmt(d, true), title = T('Church Partner');
      if (p.id !== H.user().id) tellPeople([p.id], title, T('You were accepted as a Church Partner on {date}. Your certificate of membership is still to be given to you.', { date: on }), 'yes_' + a.id);
      tellPeople(councilTo(p.id), title, T('{name} was accepted on {date}. Their certificate is still to be given.', { name: H.name(p), date: on }), 'cert_' + a.id);
      H.closeModal(); H.render(); H.toast(T('{name} is now a Church Partner', { name: H.name(p) }));
    },
    appdecline: function (el) {
      H.modal(H.dialogHead(T('Not now'), T('Say why, so they know what to do.')) + '<div class="dlg-body"><label class="field">' + T('Reply') + '<textarea id="ad-reply" rows="3" maxlength="300"></textarea></label></div>' +
        '<div class="dlg-foot"><button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn primary" data-act="people:appdeclined" data-id="' + esc(el.dataset.id) + '">' + T('Send') + '</button></div>', T('Not now'));
    },
    appdeclined: function (el) {
      var a = S.get('partnerApps', el.dataset.id); if (!a || !canReview()) return;
      a = JSON.parse(JSON.stringify(a)); a.status = 'declined'; a.reply = document.getElementById('ad-reply').value.trim().slice(0, 300);
      S.put('partnerApps', a, 'Partnership application not accepted for now: ' + H.name(S.get('people', a.personId)));
      H.closeModal(); H.render();
    },
    appprint: function () { var b = document.getElementById('app-print'); if (b) printOnly('<h1>' + esc(T('Partnership application')) + ' – ' + esc((S.settings() || {}).churchName || '') + '</h1>' + b.innerHTML, 'app'); },
    appdocssave: function () {
      if (!H.can('*')) return;
      var labels = document.querySelectorAll('.ap-dl'), urls = document.querySelectorAll('.ap-du'), links = [], err = document.getElementById('ap-docerr'), wrong = '';
      for (var i = 0; i < urls.length; i++) {
        var l = labels[i].value.trim(), u = urls[i].value.trim();
        if (!u && !l) continue;
        if (!/^https?:\/\/\S+$/i.test(u)) { wrong = wrong || (l || u || 'A document') + ': the link must start with https://'; continue; }
        links.push({ label: l || u, url: u });
      }
      if (wrong) { docsTyped = docsBoxes(); docsWrong = wrong; err.textContent = wrong; err.hidden = false; return; }
      docsTyped = null; docsWrong = '';
      S.setSettings({ partnerApp: Object.assign({}, (S.settings() || {}).partnerApp, { links: links }) }, 'Partnership applications: changed the documents to read');
      H.render(); H.toast(T('Saved'));
    },
    badgeon: function (el) { var p = S.get('people', el.dataset.id); if (p && canReview()) { setBadge(p, H.today(), '', 'Name badge to print: ' + H.name(p)); H.render(); H.toast(T('Added to the name badges to print')); } },
    badgeoff: function (el) { var p = S.get('people', el.dataset.id); if (p && canReview()) { setBadge(p, '', p.badgePrinted || '', 'Name badge taken off the list: ' + H.name(p)); H.render(); } },
    badgeprint: function () { printBadges(badgesWaiting()); },
    badgego: function (el) {
      var list = state.badgeQueue || [], L = badgeLayout(), n = Badges.perPage(L), v = Math.round(+document.getElementById('bp-start').value) || 1;
      v = Math.max(1, Math.min(n, v)); H.closeModal(); state.badgeQueue = null;
      if (el.dataset.why) S.audit(el.dataset.why + ': ' + list.length, 'people');
      if (list.length) printOnly(badgeSheets(list, { start: v }, L), 'badges');
    },
    layoutsave: function () {
      if (!H.can('*')) return;
      var L = layoutTyped(), pb = Badges.problems(L);
      if (pb.length) { H.toast(pb[0], true); return; }
      S.setSettings({ badgeLayout: L }, 'Changed the name badge layout');
      state.badgeDraft = null; H.toast('Saved'); H.go('people/badges');
    },
    layouttest: function () { var L = layoutTyped(); if (Badges.problems(L).length) return; printOnly(Badges.sheets([], L, { test: true }), 'badges'); },
    layoutreset: function () { state.badgeDraft = Badges.layout({ preset: 'church' }); H.render(); },
    badgedone: function () {
      var list = badgesWaiting(); if (!list.length) return;
      list.forEach(function (p) { setBadge(p, p.badgeWanted, H.today(), ''); });
      S.audit('Printed name badges: ' + list.length, 'people');
      H.render(); H.toast(TN('{n} badge marked as printed', '{n} badges marked as printed', list.length));
    }
  });

  Object.assign(P, { invite: invite, inviteLine: inviteLine, invitePanel: invitePanel, appFormHook: formHook, formSettings: function () { return (writesReq() ? reqPanel() : '') + (H.can('*') ? docsPanel() + wordingPanel() : ''); }, addBadges: addBadges, layoutChanged: layoutChanged, printBadges: printBadges, printOnly: printOnly, mayApply: mayApply, myDraft: myDraft, appsWaiting: waiting, certsDue: certsDue, applySoon: function () { applySoon(); setTimeout(function () { tidyDrafts(); draftsSweep(); }, 3000); }, draftsSweep: draftsSweep, isCouncil: isCouncil, applyMePanel: function () { return (P.renewalMePanel ? P.renewalMePanel() : '') + mePanel(); }, renderApplyForm: renderForm, renderApps: renderApps, renderBadges: renderBadges, badgesWaiting: badgesWaiting, badgeLine: badgeLine, setBadge: setBadge, badgeSheets: badgeSheets, DECL: DECL, templateOf: templateOf, certificateHtml: certificateHtml, printCertificate: printCertificate });
})(PeopleParts);
