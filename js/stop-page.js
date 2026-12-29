/*
 * Church & Trellis – the page behind the link at the end of every email to a group (stop.html): one tap stops the emails, without
 * signing in (docs: the design "Sending to groups", section 4.13). Not part of the app: index.html doesn't load it.
 *
 * Mail programs open links by themselves, so OPENING THE PAGE READS AND WRITES NOTHING; only the tap on the button writes. For each key in
 * the link (js/stoplink.js) it is one plain request to the database, which marks that one line of the consent register as withdrawn today.
 * The rule for it is in firestore.rules, match /consents: it asks for the line's own key and allows nothing else.
 *
 * Why a plain request and not the Firebase library: the link names a church by its project id only, and that is all a request needs. The
 * library also needs the church's saved connection, which is on the device, and this page never looks at what the device keeps
 * (so js/church.js isn't used either: it reads and writes it). No key of the church's goes along: the database's rules decide.
 *
 * POPIA: nothing is kept on the device, and the key, a name or an address is never shown. If App Check is ever enforced for the database
 * (docs/FIREBASE-SETUP.md), this page must be given the same proof as the app in that same step. Browser test: tests/app/stop.js.
 */
/** The part of js/i18n.js that the word files need (js/i18n/mail.js, js/i18n/stop.js and, for Sesotho only, js/lang/st.js). */
var I18n = (function () {
  'use strict';
  var words = { af: {}, zu: {}, xh: {} };
  return {
    rows: function (list) { list.forEach(function (r) { words.af[r[0]] = r[1]; words.zu[r[0]] = r[2]; words.xh[r[0]] = r[3]; }); },
    add: function (code, pack) { words[code] = pack.words; },
    word: function (code, en) { return (words[code] && words[code][en]) || en; }
  };
})();

(function () {
  'use strict';
  var CHURCH = /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/;   // a church's project id, as js/church.js and js/stoplink.js
  var WAIT_MS = 20000, SESOTHO_MS = 5000;
  var lang = 'en', link = null, church = '', left = [], some = {}, opening = 0;

  function T(s) { return I18n.word(lang, s); }
  function el(id) { return document.getElementById(id); }

  /** The church this address names (?c=), or the built-in one when it names none. '' = it names one that can't be right: then the link is
   *  broken, and the page never falls back to another church. */
  function churchOf(search) {
    var named = new URLSearchParams(search).getAll('c');
    if (!named.length) return (window.CHURCH_HUB_FIREBASE || {}).projectId || '';
    return named.length === 1 && CHURCH.test(named[0]) ? named[0] : '';
  }
  /** One of our five languages: the link's own, or the browser's when the link can't be read. */
  function langOf(code) { var c = String(code || '').slice(0, 3).split('-')[0].toLowerCase(); return ['af', 'zu', 'xh', 'st'].indexOf(c) >= 0 ? c : 'en'; }
  /** Sesotho has a (large) file of its own, fetched only for a link in Sesotho. English shows if it doesn't come. */
  function words(then) {
    if (lang !== 'st' || I18n.word('st', 'Stop these emails') !== 'Stop these emails') return then();
    var s = document.createElement('script'), once = function () { if (then) { var f = then; then = null; f(); } };
    s.src = 'js/lang/st.js'; s.onload = s.onerror = once; setTimeout(once, SESOTHO_MS);
    document.head.appendChild(s);
  }

  /* ---------- what the page shows ---------- */
  function show(title, line1, line2, button) {
    document.documentElement.lang = lang;
    el('title').textContent = title; el('line1').textContent = line1;
    el('line2').textContent = line2 || ''; el('line2').hidden = !line2;
    el('trouble').hidden = true;
    el('stop').hidden = !button; el('stop').disabled = false; el('stop').textContent = T('Stop these emails');
    el('card').hidden = false;
  }
  function ask() {
    var all = link.keys.length > 1 ? T('This stops them for everyone who uses this email address.') : '';
    if (link.kind === 'w') show(T('Stop the weekly notices by email?'), T('You will get no more weekly notices by email. Other emails from your church have their own link.'), all, true);
    else show(T('Stop emails from your church?'), T('You will get no more emails that your church sends to groups. The weekly notices have their own link.'), all, true);
  }
  function broken() { show(T('This link is not complete.'), T('Open it again from the email.')); }
  /** Every key has its answer. Stopped for one person who shares the address and refused for the other: done, with the advice of a refusal. */
  function finished() {
    var newest = T('If emails still come, use the link in the newest one, or tell the church office.');
    if (!some.stopped) show(T('This link has already been used, or it is too old.'), newest);
    else show(T('Done. You will get no more of these emails.'), T('If one was already on its way, it may still arrive in the next two days.') + (some.refused ? ' ' + newest : ''),
      T('Changed your mind? Sign in to Church & Trellis, open Me and tap Change my choices, or tell the church office.'));
    el('title').focus();   // read aloud by a screen reader: the button that had the focus is gone
  }
  /** Not every key has its answer: say why, and leave the button. */
  function trouble(why) {
    el('trouble').textContent = why === 'church' ? T('This page could not reach the church this link belongs to, so the emails have not been stopped. Try again later, or tell the church office.')
      : T('There is no internet connection, or it is too weak. Check it and tap the button again.');
    el('trouble').hidden = false;
    el('stop').disabled = false; el('stop').textContent = T('Stop these emails'); el('stop').focus();
  }

  /* ---------- the one write ---------- */
  function today() { var d = new Date(), two = function (n) { return (n < 10 ? '0' : '') + n; }; return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()); }
  /** Marks one line of the consent register as withdrawn. → 'stopped'; 'refused' (used, withdrawn, gone or not its key: the database doesn't
   *  say which); 'church' (there is no such church, or it doesn't take this); 'network' (no answer, or not now). */
  function withdraw(key) {
    var at = 'projects/' + church + '/databases/(default)/documents', stop = window.AbortController ? new AbortController() : null, timer = setTimeout(function () { if (stop) stop.abort(); }, WAIT_MS);
    var body = { writes: [{
      update: { name: at + '/consents/' + key.id, fields: { withdrawnAt: { stringValue: today() }, stopKey: { stringValue: key.k } } },
      updateMask: { fieldPaths: ['withdrawnAt', 'stopKey'] },
      updateTransforms: [{ fieldPath: '_at', setToServerValue: 'REQUEST_TIME' }],
      currentDocument: { exists: true }
    }] };
    // text/plain, as the Firebase library sends it: the browser then doesn't ask the database for permission first
    return fetch('https://firestore.googleapis.com/v1/' + at + ':commit', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(body),
      credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', redirect: 'error', signal: stop ? stop.signal : undefined }).then(function (r) {
      if (r.ok) return 'stopped';
      if (r.status === 408 || r.status === 409 || r.status === 429 || r.status >= 500) return 'network';
      return r.json().catch(function () { return {}; }).then(function (j) { return refused(r.status, j && j.error) ? 'refused' : 'church'; });
    }).catch(function () { return 'network'; }).then(function (what) { clearTimeout(timer); return what; });
  }
  /** Was it the rules that said no? In the words Google gave on the live database (29 Dec 2026), or those of its emulator, which names the line of the
   *  rule instead (tests/rules.test.mjs sends this page's own request there). Any other 403 – no such project, no database, App Check – is not
   *  "already used", because then nothing was stopped. */
  function refused(status, e) {
    var said = String((e && e.message) || '');
    if (status === 404) return /no document to update/i.test(said);
    return status === 403 && (/^missing or insufficient permissions/i.test(said) || / for 'update' @ L\d+/.test(said));
  }
  /** The tap: each key that has no answer yet, one after the other (a line already withdrawn never holds up another). */
  function tap() {
    if (el('stop').disabled || !left.length) return;
    var mine = opening;
    el('trouble').hidden = true; el('stop').disabled = true; el('stop').textContent = T('Stopping…');
    (function next() {
      if (!left.length) return finished();
      withdraw(left[0]).then(function (what) {
        if (mine !== opening) return;   // another link was opened in this tab meanwhile
        if (what === 'network' || what === 'church') return trouble(what);
        some[what] = true; left.shift(); next();
      });
    })();
  }

  function start() {
    var mine = ++opening;
    link = StopLink.parse(location.hash); church = churchOf(location.search);
    left = link ? link.keys.slice() : []; some = {};
    lang = langOf(link ? link.lang : navigator.language);
    el('card').hidden = true;
    words(function () { if (mine === opening) { if (link && church) ask(); else broken(); } });
  }
  document.addEventListener('DOMContentLoaded', function () { el('stop').addEventListener('click', tap); start(); });
  window.addEventListener('hashchange', start);   // another email's link opened in the same tab
})();
