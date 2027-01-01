/* Church & Trellis – About: for everyone. The version and its date, who made it, and a check for updates
 * (the website: js/version.js read again from the server; the Android app: the latest app on GitHub's Releases page). */
(function () {
  'use strict';
  var H = Hub, esc = H.esc, T = I18n.t, V = window.ChurchHubVersion || { version: '?', date: '', developer: '', repo: '' };
  var check = { state: '', web: '', app: '' };   // state: '' | checking | done | failed
  // Every time About is opened, check again (also when coming back to it)
  var back = false;   // was About opened from another page of Church & Trellis (so Close can go back to it)?
  window.addEventListener('hashchange', function (e) {
    if (/^#\/about/.test(location.hash)) { back = !/#\/about/.test(e.oldURL || '');   // after the brochures, Close goes Home
      if (check.state !== 'checking') check.state = ''; }
    else back = false;
  });

  /** -1, 0 or 1: is version a older than, the same as, or newer than b? ("0.10.0" is newer than "0.9.3") */
  function cmp(a, b) {
    var x = String(a || '').split('.').map(Number), y = String(b || '').split('.').map(Number);
    for (var i = 0; i < Math.max(x.length, y.length); i++) { var d = (x[i] || 0) - (y[i] || 0); if (d) return d < 0 ? -1 : 1; }
    return 0;
  }
  /** The page's address without the ?u=… that Update now adds (other parts, like ?demo, stay). */
  function cleanSearch() { return location.search.replace(/([?&])u=\d+(&|$)/, function (m, a, b) { return b ? a : ''; }).replace(/^&/, '?'); }
  if (/[?&]u=\d+/.test(location.search)) { try { history.replaceState(history.state, '', location.pathname + cleanSearch() + location.hash); } catch (e) {} }
  function appVersion() { try { return window.ChurchHubApp && window.ChurchHubApp.version ? String(window.ChurchHubApp.version()) : ''; } catch (e) { return ''; } }
  /** Church & Trellis's public website (site/index.html on GitHub Pages: "pian1966/church-hub" → https://pian1966.github.io/church-hub/site/).
   *  Built from the repository, so it is the same address in the browser and in the Android app. */
  function siteUrl() { var r = String(V.repo || '').split('/'); return 'https://' + r[0] + '.github.io/' + (r[1] || '') + '/site/'; }
  function isoDate(d) { return /^\d{4}-\d{2}-\d{2}$/.test(d || '') ? H.fmt(d, true) : ''; }
  /** When this version was released: the day, date and time in South African time (SAST, UTC+2), the same for everyone
   *  wherever they are – e.g. "Tue 17 Nov 2026, 14:56 SAST". Just the day and date for a version without a time. */
  function released() {
    if (!isoDate(V.date)) return '';
    if (!/^\d{2}:\d{2}$/.test(V.time || '')) return isoDate(V.date);
    return isoDate(V.date) + ', ' + V.time + ' SAST';
  }

  /** The website's version now (the file is fetched again, bypassing the browser's copy). */
  function latestWeb() {
    return fetch('js/version.js?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); })
      .then(function (t) { var m = /version:\s*'(\d+(?:\.\d+)*)'/.exec(t); if (!m) throw new Error('no version'); return m[1]; });
  }
  /** The newest Android app on GitHub ("Church & Trellis for Android 1.0.16" → "1.0.16"). */
  function latestApp() {
    return fetch('https://api.github.com/repos/' + V.repo + '/releases/tags/android', { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (j) { var m = /(\d+\.\d+\.\d+)/.exec(j.name || j.body || ''); return m ? m[1] : ''; });
  }
  function runCheck() {
    check = { state: 'checking', web: '', app: '' }; H.render();
    var app = appVersion();
    Promise.all([latestWeb(), app ? latestApp().catch(function () { return ''; }) : Promise.resolve('')]).then(function (r) {
      check = { state: 'done', web: r[0], app: r[1] }; H.render();
    }, function () { check = { state: 'failed', web: '', app: '' }; H.render(); });
  }

  function updatePanel() {
    if (Store.offline()) return '';   // checking needs the internet: nothing to offer until it is back
    var out = '', app = appVersion();
    if (check.state === 'checking') out = '<p class="muted">' + T('Checking…') + '</p>';
    else if (check.state === 'failed') out = '<p class="note bad">' + T('Couldn’t check for updates. Check your internet connection and try again.') + '</p>';
    else if (check.state === 'done') {
      var webNew = cmp(check.web, V.version) > 0, appNew = app && check.app && cmp(check.app, app) > 0;
      if (webNew) out += '<div class="note warn"><p style="margin:0 0 8px"><b>' + esc(T('Version {v} is ready.', { v: check.web })) + '</b></p><button class="btn small primary" data-act="about:reload">' + T('Update now') + '</button>' +
        '<p class="hint" style="margin:8px 0 0">' + T('If it still shows the old version, close Church & Trellis and open it again in a few minutes.') + '</p></div>';
      if (appNew) out += '<div class="note warn"><p style="margin:0 0 8px"><b>' + esc(T('Version {v} of the Android app is ready.', { v: check.app })) + '</b></p>' +
        '<a class="btn small primary" href="https://github.com/' + esc(V.repo) + '/releases/download/android/ChurchHub.apk" target="_blank" rel="noopener">' + T('Download the new app') + '</a></div>';
      if (!webNew && !appNew) out = '<p class="note ok">' + T('You have the latest version.') + '</p>';
    }
    return '<section class="panel"><h2>' + T('Updates') + '</h2>' + out +
      '<div class="btns" style="margin-top:12px"><button class="btn" data-act="about:check"' + (check.state === 'checking' ? ' disabled' : '') + '>' + T('Check for updates') + '</button></div></section>';
  }

  function render() {
    var st = Store.settings() || {}, app = appVersion(), when = released();
    var dl = '<dt>' + T('Version') + '</dt><dd>' + esc(V.version) + (V.build ? ' <span class="muted">(' + esc(V.build) + ')</span>' : '') + '</dd>' +   // build: the commit the site was made from
      (when ? '<dt>' + T('Released') + '</dt><dd>' + esc(when) + '</dd>' : '') +
      (app ? '<dt>' + T('Android app') + '</dt><dd>' + esc(app) + '</dd>' : '') +
      (st.churchName ? '<dt>' + T('Made for') + '</dt><dd>' + esc(st.churchName) + '</dd>' : '') +
      '<dt>' + T('Developed by') + '</dt><dd>' + esc(V.developer) + '<span class="kv-sub">' + T('With help from Claude, an AI made by Anthropic') + '</span></dd>' +
      '<dt>' + T('Language') + '</dt><dd>' + esc(I18n.name ? I18n.name(I18n.get()) : I18n.get()) + '</dd>';
    return '<div class="page-head"><div><h1>' + T('About Church & Trellis') + '</h1><p class="lead">' + T('Church & Trellis keeps the church’s people, rosters, Care Groups and staff management in one place.') + '</p></div></div>' +
      // A round ✕ that floats at the top right and stays there while scrolling (like the arrows at the bottom right)
      '<button class="float-close" data-act="about:close" aria-label="' + esc(T('Close')) + '" title="' + esc(T('Close')) + '">' + H.icon(H.ICON.x, 20) + '</button>' +
      '<div class="grid2"><section class="panel"><h2>Church & Trellis</h2><dl class="kv">' + dl + '</dl></section>' + updatePanel() +
      '<section class="panel"><h2>' + T('More') + '</h2><div class="list">' +
        '<a class="item" href="' + esc(siteUrl()) + '" target="_blank" rel="noopener"><span class="grow"><b>' + T('Church & Trellis website') + '</b><small>' + T('What Church & Trellis offers, for every church') + '</small></span></a>' +
        '<a class="item" href="#" data-act="hub:notice"><span class="grow"><b>' + T('Privacy notice') + '</b></span></a>' +
        '<a class="item" href="https://github.com/' + esc(V.repo) + '/blob/main/docs/CHANGELOG.md" target="_blank" rel="noopener"><span class="grow"><b>' + T('What’s new') + '</b><small>' + T('Opens on GitHub') + '</small></span></a>' +
        '<a class="item" href="https://github.com/' + esc(V.repo) + '" target="_blank" rel="noopener"><span class="grow"><b>' + T('Source code') + '</b><small>' + T('Opens on GitHub') + '</small></span></a>' +
      '</div></section>' + brochures() + speedPanel() + '</div>';
  }

  // Speed details stay unfolded when About is drawn again (toggle doesn't bubble, so listen while it is captured)
  var speedOpen = false;
  document.addEventListener('toggle', function (e) { if (e.target.id === 'about-speed') speedOpen = e.target.open; }, true);

  /** Administrators: how fast Church & Trellis is on this computer or phone – to send to whoever looks after Church & Trellis when it
   *  feels slow. In English, like the other Administrator-only screens. Nothing here is personal information. */
  function speedPanel() {
    if (!(H.can('*') || Store.isPastor()) || !H.speed) return '';
    var sp = H.speed(), st = Store.stats ? Store.stats() : {}, sec = function (ms) { return (Math.round(ms / 100) / 10) + ' s'; };
    var rows = [];
    var began = (window.performance && performance.timeOrigin) || sp.opened;
    if (st.start) rows.push(['Opening, until ready', st.loaded ? sec(st.loaded - began) + ' (getting everything from the database: ' + sec(st.loaded - st.start) + ')' : 'still loading…']);
    rows.push(['Browser too busy to respond', sec(sp.busyMs) + ' in all since opening' + (sp.busyLongest ? ' · longest ' + sec(sp.busyLongest) : '')]);
    if (st.start) rows.push(['Updates from the database', st.snaps + ' · redone ' + st.rebuilds + ' times, ' + sec(st.rebuildMs) + ' in all, slowest ' + sec(st.slowestRebuild)]);
    if (st.start) rows.push(['Saved from this device', String(st.writes)]);
    // What the database has sent (and charged against the church's free 50,000 a day): an estimate, worked out on this device
    var rd = st.reads;
    if (rd) {
      var n = function (x) { return Number(x || 0).toLocaleString('en-ZA'); }, byList = rd.by || {};
      rows.push(['Records downloaded (estimate)', n(rd.total) + ' since this page opened · ' + n(rd.today) + ' on this device since the free allowance started again (it starts again at about ' + rd.reset + ')']);
      var per = Object.keys(byList).sort(function (a, b) { return byList[b] - byList[a]; }).map(function (k) { return k + ' ' + n(byList[k]); }).join(' · ');
      if (per) rows.push(['Downloaded per list', per]);
      rows.push(['Re-downloads after a long break', rd.wakes ? rd.wakes + ' – each time this device was asleep or offline for more than 30 minutes, every list was sent again' : 'none since this page opened']);
      var held = rd.lists || {}, heldBig = Object.keys(held).sort(function (a, b) { return held[b] - held[a]; }).slice(0, 10).map(function (k) { return k + ' ' + n(held[k]); }).join(' · ');
      if (heldBig) rows.push(['Lists kept up to date now', heldBig]);
      rows.push(['Lists that download only what changed', (rd.changedOnly || []).length ? rd.changedOnly.join(' · ') : (rd.stamps ? 'none yet – each list does after one full load (Administrators’ apps first add a change time to older records, a few thousand a day)' : 'not yet – the database rules need publishing again (roadmap 032)')]);
    }
    // The Library's catalogue: on a few pages (the quick way) or still one record per item (the old way)
    var lp = Store.libraryPagesState && Store.isLive && Store.isLive() ? Store.libraryPagesState() : null;
    if (lp && lp.items) rows.push(['Library', lp.mode === 'pages' ? lp.items + ' items on ' + lp.pages + ' pages' : lp.items + ' items, loaded one by one (the old way)']);
    var mk = st.marks || {}, tl = [['app code ready', sp.appJs], ['Firebase loaded', mk.sdk], ['signed in', mk.signedIn], ['offline copy open', mk.copyOpen], ['copy checked', mk.copyChecked], ['access known', mk.accessKnown], ['records loaded', mk.ready]].filter(function (x) { return x[1]; }).map(function (x) { return x[0] + ' ' + sec(x[1]); }).join(' → ');
    if (tl) rows.push(['Timeline (seconds after opening)', tl]);
    if ((sp.longs || []).length) rows.push(['Longest busy spells', sp.longs.map(function (x) { return 'at ' + sec(x.at) + ' for ' + sec(x.ms); }).join(' · ')]);
    rows.push(['Open for', sec(Date.now() - sp.opened)]);
    var c = st.counts || {}, big = Object.keys(c).sort(function (a, b) { return c[b] - c[a]; }).slice(0, 8).map(function (k) { return k + ' ' + c[k]; }).join(' · ');
    var pages = sp.pages.filter(function (x) { return x.page !== '#/about'; }).map(function (x) { return '<tr><td>' + esc(x.page) + '</td><td style="text-align:right">' + x.ms + ' ms</td></tr>'; }).join('');
    return '<section class="panel"><h2>Speed check</h2><p class="hint" style="margin-top:0">If Church & Trellis feels slow, open this page straight afterwards, tap <b>Speed details</b> below to unfold them, and send a screenshot to whoever looks after Church & Trellis.</p>' +
      '<details class="sub" id="about-speed"' + (speedOpen ? ' open' : '') + '><summary>Speed details</summary>' +
      '<dl class="kv">' + rows.map(function (r) { return '<dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd>'; }).join('') + '<dt>Records</dt><dd>' + esc(big) + '</dd></dl>' +
      (pages ? '<h3 style="margin:14px 0 6px">Last pages drawn</h3><table class="table small"><tbody>' + pages + '</tbody></table>' : '') + '</details></section>';
  }

  /** Administrators and the Rector: the two printable brochures (brochure.html), filled in with the church's name and this
   *  Church & Trellis's address. Administrators can also change their wording, colour and font; the Rector opens and prints them. */
  function mayOpenBrochures() { return Store.isAdmin() || Store.isRector(); }
  function brochures() {
    if (!mayOpenBrochures()) return '';
    var st = Store.settings() || {}, link = location.origin + location.pathname.replace(/index\.html$/, '');
    function a(who, title, sub) {
      return '<a class="item" href="#/about/brochure/' + who + '"><span class="grow"><b>' + title + '</b><small>' + sub + '</small></span></a>';
    }
    return '<section class="panel" id="about-brochures"><h2>' + T('Brochures') + '</h2><p class="hint">' + T('Fold-out A4 brochures about Church & Trellis to print or save as PDF. They are kept up to date as new features are added.') + '</p><div class="list">' +
      a('members', T('For our members'), T('How to start, and what members can do')) +
      a('churches', T('For other churches'), T('What Church & Trellis offers, and the demo')) +
      a('tech', T('For administrators'), T('How it is built, and what it takes to run it')) +
      '</div><p class="hint" style="margin-bottom:0">' + (Store.isAdmin() ? 'Open one to print it, or to change its wording, colour and font (Edit).' : 'Open one to print it or save it as a PDF. Administrators can change its wording, colour and font.') +
      (window.BrochureKit && BrochureKit.changed(Store.brochures()) ? ' <b>Your church has changed them.</b>' : '') + '</p></section>';
  }

  function broSetDesign(patch) {
    if (!Store.isAdmin()) return;
    var b = broSaved(); Object.assign(b.design, patch); b = BrochureKit.tidy(b);
    Store.setBrochures(b);
    var fr = document.getElementById('bro-frame'); if (fr && fr.contentDocument) broDesign(fr.contentDocument, b.design);
    document.querySelectorAll('.bro-sw').forEach(function (x) { x.classList.toggle('on', x.dataset.c === b.design.accent); });
    var pick = document.getElementById('bro-colour'); if (pick) pick.value = b.design.accent;
    setTimeout(function () { var d = fr && fr.contentDocument; if (d) broCheck(d, null); }, 400);
  }
  if (typeof document !== 'undefined') document.addEventListener('change', function (e) {
    if (e.target.id === 'bro-colour') broSetDesign({ accent: e.target.value });
    if (e.target.id === 'bro-font') broSetDesign({ font: e.target.value });
  });

  /* ---------- Brochures: shown and edited inside Church & Trellis (Administrators) ----------
   * brochure.html is shown in a frame (?embed=1); the church's wording, hidden blocks, colour and font (brochures/church,
   * rules in js/brochure-kit.js) are laid over it. Editing: click a text and type; the eye hides or shows a block. Changes save
   * by themselves. The page isn't redrawn while it is open (data-keep), so typing isn't lost. */
  var bro = { edit: false };
  function broSaved() { return BrochureKit.tidy(Store.brochures()); }
  /** Which brochure: members (our congregation), churches (other churches) or tech (administrators and the technically curious). */
  function broWho(x) { return x === 'churches' || x === 'tech' ? x : 'members'; }
  function broTitle(who) { return who === 'churches' ? T('For other churches') : who === 'tech' ? T('For administrators') : T('For our members'); }
  function broNav(who) {
    var short = { members: T('Members'), churches: T('Other churches'), tech: T('Administrators') };   // short, so the tabs fit a phone
    return '<nav class="seg" style="margin-bottom:var(--s4)">' + ['members', 'churches', 'tech'].map(function (w) {
      return '<a href="#/about/brochure/' + w + '" class="' + (who === w ? 'on' : '') + '">' + short[w] + '</a>';
    }).join('') + '</nav>';
  }
  function broSrc(who) {
    var st = Store.settings() || {}, link = location.origin + location.pathname.replace(/index\.html$/, '');
    return 'brochure.html?for=' + who + '&embed=1&v=' + encodeURIComponent(V.version) + (st.churchName ? '&church=' + encodeURIComponent(st.churchName) : '') + '&link=' + encodeURIComponent(link);
  }
  /** Can the brochure page be reached (the internet, or the copy this device kept)? If not, the frame would show the phone's own
   *  error ("Web page not available"): put a warm message there instead, and try again by itself when the connection returns. */
  function broReach(who) {
    var lost = function () {
      var w = document.querySelector('.bro-wrap'); if (!w || !document.getElementById('bro-frame')) return;
      w.innerHTML = H.noConnection('about:broretry');
      window.addEventListener('online', function () { if (/^#\/about\/brochure/.test(location.hash)) H.render(); }, { once: true });
    };
    try { fetch(broSrc(who)).then(function (r) { if (!r.ok) lost(); }, lost); } catch (e) { lost(); }
  }
  function renderBrochure(who) {
    who = broWho(who);
    var admin = Store.isAdmin(), b = broSaved(), d = b.design, st = Store.settings() || {}, lang = I18n.get(), own = st.theme && st.theme.id === 'custom' && st.theme.color ? String(st.theme.color).toUpperCase() : '';
    var sw = function (c, label) { return '<button type="button" class="bro-sw' + (d.accent === c ? ' on' : '') + '" data-act="about:brocolour" data-c="' + c + '" style="--c:' + c + '" title="' + esc(label) + '" aria-label="' + esc(label) + '"></button>'; };
    if (!admin) bro.edit = false;
    var nav = broNav(who);
    var frame = '<div class="bro-wrap" data-keep><iframe id="bro-frame" title="' + esc(broTitle(who)) + '" src="' + esc(broSrc(who)) + '"></iframe></div>';
    if (!admin) return '<div class="page-head"><div><h1>' + T('Brochures') + '</h1><p class="lead">Fold-out A4 brochures to print or save as PDF.</p></div>' +   // the Rector: open and print
      '<div class="btns"><a class="btn" href="#/about">' + H.icon(H.ICON.back, 18) + T('About') + '</a><button class="btn primary" data-act="about:broprint">Print or save as PDF</button></div></div>' + nav + frame;
    return '<div class="page-head"><div><h1>' + T('Brochures') + '</h1><p class="lead">Fold-out A4 brochures to print or save as PDF. Change the wording, colour and font to suit your church.</p></div>' +
      '<div class="btns"><a class="btn" href="#/about">' + H.icon(H.ICON.back, 18) + T('About') + '</a></div></div>' +
      broNav(who) +
      '<section class="panel bro-tools" data-noauto>' +
        '<div class="btns" style="margin:0"><button class="btn' + (bro.edit ? '' : ' primary') + '" data-act="about:broedit">' + (bro.edit ? H.icon(H.ICON.check, 18) + 'Done editing' : 'Edit the wording') + '</button>' +
        '<button class="btn' + (bro.edit ? '' : ' primary') + '" data-act="about:broprint">Print or save as PDF</button></div>' +
        (bro.edit ? '<p class="note info" style="margin:12px 0 0">Click any heading or text on the brochure and type. Use <b>Hide</b> on a block you don’t want, and <b>Show</b> to bring it back. Changes save by themselves. Keep an eye on the red warning: everything must fit on its third of the page.</p>' : '') +
        '<div class="bro-design">' + I18n.picker('bro-lang') + '<span class="bro-l">Colour</span>' + sw(BrochureKit.DEFAULT.accent, 'Church & Trellis orange') + (own && own !== BrochureKit.DEFAULT.accent ? sw(own, 'The church’s colour (Settings → Colours)') : '') +
          '<label class="bro-pick" title="Any colour"><input type="color" id="bro-colour" value="' + esc(d.accent) + '" aria-label="Any colour"></label>' +
          '<span class="bro-l">Font</span><select id="bro-font" aria-label="Font">' + BrochureKit.FONTS.map(function (f) { return '<option value="' + esc(f[0]) + '"' + (d.font === f[0] ? ' selected' : '') + '>' + esc(f[1]) + '</option>'; }).join('') + '</select></div>' +
        '<p class="hint" id="bro-note" style="margin:10px 0 0" aria-live="polite"></p>' +
        '<div class="btns" style="margin:10px 0 0">' +
          ((lang === 'en' ? BrochureKit.changed(b, who) : BrochureKit.changed(b[who].translations[lang], who)) ? '<button class="btn small" data-act="about:broreset" data-w="' + who + '">Back to the original wording</button>' : '') +
          (d.accent !== BrochureKit.DEFAULT.accent || d.font !== BrochureKit.DEFAULT.font ? '<button class="btn small" data-act="about:brodesign">Back to Church & Trellis’s colour and font</button>' : '') + '</div>' +
      '</section>' +
      '<div class="bro-wrap" data-keep><iframe id="bro-frame" title="' + esc(broTitle(who)) + '" src="' + esc(broSrc(who)) + '"></iframe></div>';
  }

  /** The brochure in the frame: remember Church & Trellis's own wording, lay the church's over it, and (editing) make it editable. */
  function broLoad(who) {
    var fr = document.getElementById('bro-frame'), doc = fr && fr.contentDocument; if (!doc || !doc.body) return;
    var K = BrochureKit, b = broSaved(), lang = I18n.get(), base = b[who], translations = base.translations[lang] || { texts: {}, hidden: {} }, stale = [];
    broFill(doc);   // the church's name and address first, so they aren't counted as edits
    var sheets = [].slice.call(doc.querySelectorAll('.sheet')).filter(function (x) { return x.getAttribute('data-show') === who; });
    sheets.forEach(function (sh, si) {
      [].slice.call(sh.querySelectorAll('.pn h1, .pn h2, .pn h3, .pn p')).forEach(function (el, i) {
        var key = who[0] + si + ':' + i, originalHtml = K.clean(el.innerHTML), original = K.norm(el.textContent), saved = base.texts[key], localized = translations.texts[key];
        el.setAttribute('data-bk', key); el.setAttribute('data-bo', original);
        if (saved) { if (saved.o === original) el.innerHTML = saved.h; else stale.push(saved.o); }
        var fallback = saved && saved.o === original ? saved.h : originalHtml;
        if (localized) { if (localized.o === original) el.innerHTML = localized.h; else stale.push(localized.o); }
        el.setAttribute('data-bf', fallback);
      });
      [].slice.call(sh.querySelectorAll('.pn > div:not(.logo)')).forEach(function (el, i) {
        var key = who[0] + si + ':b' + i, o = K.norm(el.textContent), saved = base.hidden[key], localized = translations.hidden[key];
        el.setAttribute('data-bb', key); el.setAttribute('data-bo', o);
        if (saved !== undefined) { if (saved === o) el.classList.add('bro-off'); else stale.push(saved); }
        var fallbackHidden = saved === o;
        if (localized !== undefined) { if (localized === o) el.classList.add('bro-off'); else stale.push(localized); }
        el.setAttribute('data-bfhidden', fallbackHidden ? '1' : '');
      });
    });
    broFill(doc); broDesign(doc, b.design);
    var css = doc.getElementById('bro-css') || doc.head.appendChild(doc.createElement('style')); css.id = 'bro-css';
    css.textContent = '.bro-off{display:none!important}' + (bro.edit ?
      '.bro-off{display:block!important;opacity:.28}.pn>div[data-bb]{position:relative}[contenteditable]{outline:none}' +
      '[data-bk]{cursor:text;border-radius:4px}[data-bk]:hover{outline:2px dashed var(--ink);outline-offset:3px}[data-bk]:focus{outline:2px solid var(--ink);outline-offset:3px}' +
      '.bro-eye{position:absolute;top:-10px;right:-10px;z-index:3;font:800 12px/1 system-ui,sans-serif;padding:5px 9px;border-radius:999px;border:1px solid var(--ink);background:#fff;color:var(--ink);cursor:pointer;opacity:.85}' +
      '.bro-eye:hover{opacity:1}.pn.bro-over{outline:4px solid #D92D20;outline-offset:-4px}' +
      '@media print{.bro-eye{display:none}.bro-off{display:none!important}[data-bk]{outline:none!important}.pn.bro-over{outline:none}}' : '');
    if (bro.edit && Store.isAdmin()) broEditable(doc, who, lang);
    var fit = function () { fr.style.height = Math.max(400, doc.documentElement.scrollHeight) + 'px'; broCheck(doc, stale); };
    fit(); setTimeout(fit, 300); if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(fit);
  }
  function broFill(doc) {
    var st = Store.settings() || {}, link = (location.origin + location.pathname.replace(/index\.html$/, '')).replace(/^https?:\/\//, '').replace(/\/+$/, '');
    doc.querySelectorAll('[data-fill="church"]').forEach(function (e) { if (st.churchName) e.textContent = st.churchName; });
    doc.querySelectorAll('[data-fill="link"]').forEach(function (e) { e.innerHTML = BrochureKit.linkHtml(link); });
    doc.querySelectorAll('[data-fill="origin"]').forEach(function (e) { e.textContent = I18n.t('Every church, however big or small, deserves great church software.'); });
  }
  function broDesign(doc, d) {
    var c = BrochureKit.colours(d.accent), r = doc.documentElement.style;
    r.setProperty('--accent', c.accent); r.setProperty('--ink', c.ink); r.setProperty('--soft', c.soft); r.setProperty('--paper', c.paper); r.setProperty('--on-accent', c.onAccent);
    var f = BrochureKit.font(d.font), link = doc.getElementById('bro-font-css');
    if (f !== BrochureKit.DEFAULT.font) { if (!link) { link = doc.createElement('link'); link.id = 'bro-font-css'; link.rel = 'stylesheet'; doc.head.appendChild(link); } link.href = BrochureKit.fontHref(f); }
    r.setProperty('--font', "'" + f + "'");
  }
  /** Warnings under the buttons: text that no longer fits its panel, and edits to wording Church & Trellis has since changed. */
  function broCheck(doc, stale) {
    // The brochure first shrinks a panel a little if it needs to, and says which are still too long
    var still = doc.defaultView && doc.defaultView.fitPanels ? doc.defaultView.fitPanels() : null;
    var over = [].slice.call(doc.querySelectorAll('.sheet:not([hidden]) .pn')).filter(function (p) { var o = still ? still.indexOf(p) >= 0 : p.scrollHeight > p.clientHeight + 1; p.classList.toggle('bro-over', o); return o; });
    var n = document.getElementById('bro-note'); if (!n) return;
    n.innerHTML = (over.length ? '<span class="note bad" style="display:block;margin:0 0 6px">' + (over.length === 1 ? 'One panel has' : over.length + ' panels have') + ' more than fits on its third of the page (marked in red when editing): shorten its text or hide a block.</span>' : '') +
      (stale && stale.length ? '<span class="note warn" style="display:block;margin:0">' + stale.length + ' of your changes ' + (stale.length === 1 ? 'is' : 'are') + ' to wording Church & Trellis has since changed, so ' + (stale.length === 1 ? 'it isn’t' : 'they aren’t') + ' shown: ' +
        stale.slice(0, 3).map(function (x) { return '“' + esc(x.slice(0, 60)) + '”'; }).join(', ') + '. Edit the new wording if you still want to change it. <button class="btn small" data-act="about:brostale">Forget them</button></span>' : '');
  }
  function broEditable(doc, who, lang) {
    var timer = null, save = function () { clearTimeout(timer); timer = setTimeout(function () { broSave(doc, who, lang); }, 600); };
    doc.querySelectorAll('[data-bk]').forEach(function (el) {
      el.setAttribute('contenteditable', 'true'); el.setAttribute('spellcheck', 'true');
      el.addEventListener('input', save); el.addEventListener('blur', function () { clearTimeout(timer); broSave(doc, who, lang); });
      el.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter') return; e.preventDefault();
        if (!/^H/.test(el.tagName)) doc.execCommand('insertLineBreak');   // headings stay on one line
      });
      el.addEventListener('paste', function (e) { e.preventDefault(); var t = (e.clipboardData || window.clipboardData).getData('text/plain'); doc.execCommand('insertText', false, t); });
    });
    doc.querySelectorAll('[data-bb]').forEach(function (el) {
      var eye = doc.createElement('button'); eye.type = 'button'; eye.className = 'bro-eye'; eye.setAttribute('contenteditable', 'false');
      var label = function () { eye.textContent = I18n.t(el.classList.contains('bro-off') ? 'Show' : 'Hide'); };
      label(); el.appendChild(eye);
      eye.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); el.classList.toggle('bro-off'); label(); broSave(doc, who, lang); });
    });
  }
  /** Save what is on the brochure now: each text that differs from Church & Trellis's own, and the hidden blocks. */
  function broSave(doc, who, lang) {
    if (!Store.isAdmin()) return;
    var K = BrochureKit, b = broSaved(), before = JSON.stringify(b), target = lang === 'en' ? b[who] : (b[who].translations[lang] || { texts: {}, hidden: {} }), texts = {}, hidden = {};
    Object.keys(target.texts).forEach(function (k) { var el = doc.querySelector('[data-bk="' + k + '"]'); if (!el || el.getAttribute('data-bo') !== target.texts[k].o) texts[k] = target.texts[k]; });
    Object.keys(target.hidden).forEach(function (k) { var el = doc.querySelector('[data-bb="' + k + '"]'); if (!el || el.getAttribute('data-bo') !== target.hidden[k]) hidden[k] = target.hidden[k]; });
    doc.querySelectorAll('[data-bk]').forEach(function (el) {
      var copy = el.cloneNode(true); copy.querySelectorAll('.bro-eye').forEach(function (x) { x.remove(); });
      var h = K.clean(copy.innerHTML);
      var key = el.getAttribute('data-bk'), baseline = el.getAttribute('data-bf');
      if (K.norm(h) !== K.norm(baseline) && !(lang === 'en' && K.norm(h) === K.norm(el.getAttribute('data-bo')))) texts[key] = { o: el.getAttribute('data-bo'), h: h };
      else delete texts[key];
    });
    doc.querySelectorAll('[data-bb]').forEach(function (el) {
      var key = el.getAttribute('data-bb'), isHidden = el.classList.contains('bro-off'), fallbackHidden = el.getAttribute('data-bfhidden') === '1';
      if (isHidden && !fallbackHidden) hidden[key] = el.getAttribute('data-bo'); else delete hidden[key];
    });
    if (lang === 'en') b[who] = { texts: texts, hidden: hidden, translations: b[who].translations };
    else b[who].translations[lang] = { texts: texts, hidden: hidden };
    b = K.tidy(b);
    if (JSON.stringify(b) === before) return;
    Store.setBrochures(b);
    broCheck(doc, null);
    H.toast('Saved');
  }

  H.register({
    id: 'about', name: 'About', desc: 'Version, updates and who made Church & Trellis', tint: '#475569',
    icon: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 16v-5M12 8h.01',
    stat: function () { return T('Version {v}', { v: V.version }); },
    render: function (parts) { return parts && parts[0] === 'brochure' && mayOpenBrochures() && window.BrochureKit ? renderBrochure(parts[1]) : render(); },
    after: function (parts) {
      if (parts && parts[0] === 'brochure') {
        var fr = document.getElementById('bro-frame'), who = broWho(parts[1]);
        if (fr) fr.addEventListener('load', function () { broLoad(who); });
        broReach(who);
        return;
      }
      bro.edit = false;
      if (!check.state && !Store.offline()) runCheck();   // check as soon as the page opens
    },
    actions: {
      check: function () { runCheck(); },
      // Back to where About was opened from (or Home), so About never leaves anyone stuck – on the Android app there is no browser Back button
      close: function () { if (back) history.back(); else location.hash = '#/home'; },
      broedit: function () { if (!Store.isAdmin()) return; bro.edit = !bro.edit; if (!bro.edit) Store.audit('Changed the brochures (wording, colour or font)', 'brochures/church'); H.render(); },
      broretry: function () { H.render(); },
      broprint: function () { var fr = document.getElementById('bro-frame'); if (fr && fr.contentWindow) { fr.contentWindow.focus(); fr.contentWindow.print(); } },
      brocolour: function (el) { broSetDesign({ accent: el.dataset.c }); },
      brodesign: function () { broSetDesign({ accent: BrochureKit.DEFAULT.accent, font: BrochureKit.DEFAULT.font }); H.render(); },
      broreset: function (el) {
        if (!Store.isAdmin()) return;
        if (!H.confirmBtn(el, 'Click again: back to the original wording')) return;
        var b = broSaved(), who = el.dataset.w, lang = I18n.get();
        if (lang === 'en') b[who] = { texts: {}, hidden: {}, translations: b[who].translations };
        else delete b[who].translations[lang];
        Store.setBrochures(b, 'Brochure for ' + who + ' (' + lang + '): back to the original wording'); H.render(); H.toast('Back to the original wording');
      },
      brostale: function () {
        if (!Store.isAdmin()) return;
        var fr = document.getElementById('bro-frame'), doc = fr && fr.contentDocument, who = broWho((/brochure\/(\w+)/.exec(location.hash) || [])[1]), b = broSaved(), mine = b[who];
        if (!doc) return;
        var lang = I18n.get(), target = lang === 'en' ? mine : (mine.translations[lang] || { texts: {}, hidden: {} });
        Object.keys(target.texts).forEach(function (k) { var e = doc.querySelector('[data-bk="' + k + '"]'); if (!e || e.getAttribute('data-bo') !== target.texts[k].o) delete target.texts[k]; });
        Object.keys(target.hidden).forEach(function (k) { var e = doc.querySelector('[data-bb="' + k + '"]'); if (!e || e.getAttribute('data-bo') !== target.hidden[k]) delete target.hidden[k]; });
        if (lang === 'en') b[who] = Object.assign({}, target, { translations: mine.translations });
        else mine.translations[lang] = target;
        Store.setBrochures(b); H.render();
      },
      // Load the page again under a new address, so neither the browser nor the phone uses its saved copy
      reload: function () { var q = cleanSearch().replace(/^\?/, ''); location.replace(location.pathname + '?' + (q ? q + '&' : '') + 'u=' + Date.now() + location.hash); }
    }
  });
  window.ChurchHubAbout = { cmp: cmp };
})();
