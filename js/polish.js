/* Church & Trellis – the small things that make every screen easier, kept in one place:
 *   • Actions instead of "More": Hub.menu() shows up to three actions as buttons with icons (small icon buttons on a row);
 *     four or more go behind a ☰.
 *   • Icons: every button and tab that has a clear meaning gets one, chosen from what it does (data-act), so it works in every language.
 *   • Tooltips: a soft bubble on hover or keyboard focus, and on a long press on a phone.
 *   • Tabs on one row: a row that is too long slides, fades at the end that has more, and shows the open tab (css/design.css).
 *   • Drag to reorder: Polish.sortable(…) – a handle with a finger or mouse, or the arrow keys.
 * Loads before app.js. Nothing here reads or changes church records. */
var Polish = (function () {
  'use strict';
  var TX = function (s) { return s; };   // translated where it is shown
  var T = function (s, v) { return window.I18n ? I18n.t(s, v) : s; };
  var P = {
    plus: 'M12 5v14M5 12h14', check: 'M20 6 9 17l-5-5', x: 'M18 6 6 18M6 6l12 12', trash: 'M3 6h18M8 6V4h8v2M6 6l1 15h10l1-15',
    pen: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4', print: 'M7 8V3h10v5M7 17H4v-7h16v7h-3M7 14h10v7H7z', download: 'M12 3v12M7 10l5 5 5-5M4 21h16',
    upload: 'M12 15V3M7 8l5-5 5 5M4 21h16', doc: 'M6 3h9l4 4v14H6zM9 12h7M9 16h7M9 8h3', chat: 'M4 5h16v11H8l-4 4z',
    mail: 'M3 6h18v13H3zM3 7l9 7 9-7', phone: 'M6 3h4l2 5-2.500 1.500a11 11 0 0 0 5 5L16 12l5 2v4a3 3 0 0 1-3 3A16 16 0 0 1 3 6a3 3 0 0 1 3-3z',
    bell: 'M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7M10 20a2 2 0 0 0 4 0', gear: 'M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4',
    users: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c0-4 3-6 7-6s7 2 7 6M16 4a4 4 0 0 1 0 7M18 15c3 1 4 3 4 6',
    person: 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c1-4 4-6 8-6s7 2 8 6', copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
    swap: 'M5 8h14M15 4l4 4-4 4M19 16H5M9 12l-4 4 4 4', camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', cal: 'M8 3v4M16 3v4M3 9h18M5 5h14v16H5z',
    calx: 'M8 3v4M16 3v4M3 9h18M5 5h14v16H5zM9.500 12.500l5 5M14.500 12.500l-5 5', ban: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM6 6l12 12', undo: 'M4 9h11a5 5 0 0 1 0 10h-3M8 5 4 9l4 4',
    stop: 'M6 6h12v12H6z', gift: 'M4 11h16v10H4zM3 7h18v4H3zM12 7v14M12 7C9 7 7 3 9.500 3S12 7 12 7s0-4 2.500-4S15 7 12 7',
    heart: 'M12 20S3 14 3 8.500A4.500 4.500 0 0 1 12 7a4.500 4.500 0 0 1 9 1.500C21 14 12 20 12 20z', pause: 'M9 5v14M15 5v14',
    folder: 'M3 6h6l2 3h10v11H3z', info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v6M12 7h.01', shield: 'M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6z',
    book: 'M5 4h13v16H7a2 2 0 0 1-2-2zM5 18a2 2 0 0 1 2-2h11', search: 'M11 18a7 7 0 1 1 0-14 7 7 0 0 1 0 14zM20 20l-3.500-3.500',
    link: 'M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1', join: 'M6 4v3c0 5 6 4 6 9v4M18 4v3c0 5-6 4-6 9M9 17l3 3 3-3',
    chart: 'M4 4v16h16M8 16v-4M12 16V8M16 16v-6', sparkle: 'M12 3l2 5 5 2-5 2-2 5-2-5-5-2 5-2z', go: 'M5 12h14M13 6l6 6-6 6',
    list: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01', clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
    star: 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9L3.5 9.7l5.9-.8z', eyeoff: 'M3 3l18 18M10.5 5.2A9.500 9.500 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-3 3.700M6.600 6.600C3.700 8.400 2 12 2 12s4 7 10 7a9 9 0 0 0 4-1M9.900 9.900a3 3 0 0 0 4.200 4.200',
    eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', grip: 'M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01', grid: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z'
  };
  // What a button does → its icon. Matched against the action's name only (":save", never the part it belongs to); the first
  // match wins, so the particular come first.
  var RULES = [
    [/:swapopen$/, 'swap'], [/:(swapback|swaplist)$/, 'undo'], [/:swapseen$/, 'check'], [/:(swapsee|swapmine)$/, 'go'], [/:(swapcant|canttell)$/, 'x'],
    [/:(rwrite|rstar)$/, 'star'], [/:rhide$/, 'eyeoff'], [/:rshow$/, 'eye'], [/:(rpost|rhidego)$/, 'check'], [/:rmore$/, 'plus'],
    [/:cfpos$/, 'ban'], [/:cfunlist$/, 'x'], [/:cfokay$/, 'check'], [/:prepareask$/, 'check'],
    [/:declinego$/, 'chat'], [/:sendlink$/, 'mail'], [/:pinstart$/, 'phone'],
    [/:mailstop(yes)?$/, 'stop'], [/:mailbounce$/, 'undo'], [/:mailworks$/, 'check'], [/:mailpreview$/, 'eye'], [/:mailarchive$/, 'folder'], [/:mailunfile$/, 'x'],
    [/:rename$/, 'pen'], [/:chainstop$/, 'undo'], [/:asknext$/, 'chat'],
    [/:pagescheck$/, 'check'], [/:pagesoff$/, 'stop'], [/:pageson$/, 'undo'],
    [/:(offerno|takeno|pendno|lateno)$/, 'x'], [/:(offeryes|takeyes|lateyes|yesall)$|:save|save$|done$/, 'check'],
    [/:cancelsvc$/, 'calx'], [/:cancel$/, 'ban'], [/(restore|putback|reopen)/, 'undo'], [/:(close|ldiscard|discard)$|decline|:no$|reject/, 'x'],
    [/(del|purge|remove|drop|unskill|delask|posdel|trash|clear)/, 'trash'], [/(print)/, 'print'], [/(csv|download|export|backup)/, 'download'],
    [/(import|upload|attach)/, 'upload'], [/(report|policy|rules|notice|statement|minutes)/, 'doc'], [/(timeline|history|versions|:past$)/, 'clock'],
    [/(scan|photo|camera|cover)/, 'camera'], [/(remind)/, 'bell'], [/(away)/, 'cal'], [/(fill|summar|suggest|autofill)/, 'sparkle'],
    [/joinhow|askjoin$/, 'person'], [/merge/, 'join'], [/(duplicate|copy)/, 'copy'], [/(settings|setup(?!depts))/, 'gear'], [/(keepers|organisers|libs|librarians|members)/, 'users'],
    [/(author|viewas|switchwho)/, 'person'], [/(tooltip|edit|change|rename|notetext|rulestext|correct)/, 'pen'], [/(holiday)/, 'pause'],
    [/(gift)/, 'gift'], [/(pray)/, 'heart'], [/:(stop|leave)$/, 'stop'], [/(folder)/, 'folder'], [/mail/, 'mail'], [/(write|message|contact|send|reply|ask|invite)/, 'chat'],
    [/(privacy|consent)/, 'shield'], [/(book|lend|loan|borrow|return)/, 'book'], [/(search|find)/, 'search'], [/(share|link|code)/, 'link'],
    [/(add|new|create|pin|list$|record|offer|topup)/, 'plus'], [/(save|ok$|yes|approve|accept|confirm|done|keep|publish|ready|go$|mark)/, 'check'],
    [/(open|view|see|show)/, 'go']
  ];
  // Tabs (links) go by the last part of their address
  var TABS = {
    rosters: 'cal', dates: 'cal', teams: 'users', setup: 'gear', services: 'clock', together: 'heart', away: 'ban', mine: 'person', past: 'clock', waiting: 'clock',
    events: 'cal', archives: 'folder', borrowed: 'book', library: 'book', month: 'cal', reports: 'chart', tins: 'gear', petty: 'list',
    serve: 'heart', me: 'person', reading: 'book', progress: 'chart', plans: 'list', care: 'heart', life: 'book', leaders: 'users',
    groups: 'users', referrals: 'chat', concerns: 'shield', visits: 'heart', team: 'users', group: 'users', ill: 'heart', round: 'cal', board: 'list', market: 'grid', messages: 'chat', mail: 'pen', sent: 'go', settings: 'gear', people: 'users', invitations: 'chat', help: 'info'
  };
  // A line saying what a button does, for the ones whose short name doesn't say it all
  var HINTS = {
    'visits:visited': TX('Records a visit today, without a note. Use Add a note to say more.'),
    'visits:roundtick': TX('Tick when they have taken communion'),
    'visits:whats': TX('A short text for each visitor: initials and days only'),
    'visits:paper': TX('Type in your paper list of people once'),
    'visits:ccok': TX('Confirms that the concern contacts are still the right people'),
    'rosters:rename': TX('Change the name. Everything that uses it shows the new name; messages already sent keep the old one.'),
    'rosters:cfpos': TX('Positions one person can’t do at the same service as this one'),
    'rosters:autofill': TX('Suggests people for the empty places. You check them before they are saved.'),
    'rosters:weekfill': TX('Suggests people for the next week that still has empty places. You check them before they are saved.'),
    'rosters:print': TX('Print or download the roster'),
    'rosters:newteam': TX('A department holds the positions people serve in, such as Welcome or Music.'),
    'rosters:addmember': TX('Add someone who can serve in this position'),
    'rosters:chainstop': TX('Their place is theirs again, and nobody else is asked.'),
    'rosters:asknext': TX('Tells your leader, and asks the next free person to take your place'),
    'rosters:askjoin': TX('The church office speaks to them first, and adds them if they say yes.'),
    'events:report': TX('Everyone who has signed up, ready to print'),
    'events:new': TX('Put up an event for people to sign up to'),
    'library:add': TX('Add a book, DVD or other item'),
    'library:duplicates': TX('Looks for the same book entered twice'),
    'library:authors': TX('Looks for one author spelled in different ways'),
    'library:rwrite': TX('Rate it and say what you thought'),
    'library:rhide': TX('Keeps the review, but only librarians and its writer see it, and its rating stops counting'),
    'library:rshow': TX('Shows the review to everyone again'),
    'library:rdelete': TX('Deletes this review for good'),
    'archive:add': TX('File a document or record'),
    'board:pin': TX('Your notice shows once a keeper has checked it'),
    'market:list': TX('Your listing shows once a keeper has checked it')
  };

  function svg(name, size) { return '<svg class="pi" width="' + (size || 16) + '" height="' + (size || 16) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + (name === 'grip' ? 3 : 1.8) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + P[name] + '"/></svg>'; }
  /** The icon for a button, from what it does. Yes and I can't make it are one action, told apart by the answer they carry (data-s). */
  function nameFor(el) {
    var verb = ':' + (el.getAttribute('data-act') || '').split(':').pop(), answer = verb === ':reply' && { accepted: 'check', declined: 'x' }[el.getAttribute('data-s')];
    if (answer) return answer;
    for (var i = 0; i < RULES.length; i++) if (RULES[i][0].test(verb)) return RULES[i][1];
    return '';
  }

  /* ---------- Actions instead of "More" ---------- */
  function words(el) { return el.textContent.replace(/\s+/g, ' ').trim(); }
  /** items: HTML for <button>s and <a>s. rows: small icon-only buttons for a row of a list. */
  function actions(items, rows, cls, label) {
    var t = document.createElement('template'); t.innerHTML = items.join('');
    var els = [].slice.call(t.content.querySelectorAll('button, a'));
    els.forEach(function (el) {
      var danger = el.classList.contains('menu-danger') || el.classList.contains('danger');
      var mi = el.querySelector('.mi'), hint = '';
      if (mi) { hint = (mi.querySelector('small') || {}).textContent || ''; mi.replaceWith(document.createTextNode((mi.querySelector('b') || mi).textContent)); }
      el.classList.remove('ghost', 'primary', 'danger', 'small', 'menu-danger', 'btn');
      var ic = el.querySelector('svg') ? '' : svg(nameFor(el) || 'go', rows ? 17 : 16);
      var text = words(el);
      if (rows) {
        var had = el.querySelector('svg');
        el.innerHTML = (had ? had.outerHTML : ic) + '<span class="sr">' + el.innerHTML.replace(/<svg[\s\S]*?<\/svg>/g, '') + '</span>';
        el.className += ' icon-btn ghost act act-ic'; el.setAttribute('title', hint || text);
      } else {
        el.insertAdjacentHTML('afterbegin', ic);
        el.className += ' btn act'; if (hint) el.setAttribute('title', hint);
      }
      if (el.tagName === 'BUTTON') el.setAttribute('type', 'button');
      if (danger) el.classList.add('menu-danger');
    });
    return '<span class="acts' + (rows ? ' acts-row' : '') + (cls ? ' ' + cls : '') + '"' + (label ? ' role="group" aria-label="' + label.replace(/&/g, '&amp;').replace(/"/g, '&quot;') + '"' : '') + '>' + t.innerHTML + '</span>';
  }
  function count(items) { var t = document.createElement('template'); t.innerHTML = items.join(''); return t.content.querySelectorAll('button, a').length; }
  /** Icons for the items of a ☰ menu (four or more actions). */
  function withIcons(items) {
    var t = document.createElement('template'); t.innerHTML = items.join('');
    [].forEach.call(t.content.querySelectorAll('button, a'), function (el) { if (!el.querySelector('svg')) el.insertAdjacentHTML('afterbegin', svg(nameFor(el) || 'go', 16)); });
    return t.innerHTML;
  }

  /* ---------- Icons and hints on everything else ---------- */
  var STARTS_WITH_MARK = /^[^\p{L}\p{N}“"‘']/u;   // already has its own mark: +, ‹, ✓, an emoji…
  function decorate(root) {
    root.querySelectorAll('.btn:not([data-ic]), nav.seg a:not([data-ic]), nav.seg button:not([data-ic])').forEach(function (el) {
      el.setAttribute('data-ic', '');
      var act = el.getAttribute('data-act') || '', href = el.getAttribute('href') || '';
      if (HINTS[act] && !el.getAttribute('title')) el.setAttribute('title', T(HINTS[act]));
      if (el.matches('.choice, .link') || el.querySelector('svg, img, b, small') || !words(el) || STARTS_WITH_MARK.test(words(el))) return;
      var name = act ? nameFor(el) : '';
      if (!name && href.charAt(0) === '#') { var bits = href.replace(/^#\/?/, '').split('/').filter(Boolean); name = TABS[bits[bits.length - 1]] || ''; }
      if (name) el.insertAdjacentHTML('afterbegin', svg(name, 16));
    });
    root.querySelectorAll('nav.seg > a.on:not([aria-current])').forEach(function (el) { el.setAttribute('aria-current', 'page'); });   // which tab is open, for a screen reader
    // A button that is only a picture says what it does when pointed at
    root.querySelectorAll('button[aria-label]:not([title]), a[aria-label]:not([title])').forEach(function (el) {
      if (words(el).length <= 2 && !el.getAttribute('data-tip')) el.setAttribute('title', el.getAttribute('aria-label'));
    });
    // Moved off `title` as soon as it is drawn: the browser's own white box must never show beside our dark one
    root.querySelectorAll('[title]:not(iframe)').forEach(tipText);
  }

  /* ---------- Tabs on one row ----------
   * .seg never wraps (css/design.css). Where its names can't fit, the row slides sideways: more-left and more-right say which end has
   * more (it fades), and the open tab is brought into sight when the page is drawn. A page drawn again leaves the row where the person
   * slid it to. The arrow keys go from one tab to the next; Tab goes through them and on, as in any row of links. */
  var slid = {}, sizes = null;
  function rowOf(seg) { var f = seg.firstElementChild; return (seg.closest('#modal') ? 'modal ' : '') + (f ? f.getAttribute('href') || f.getAttribute('data-act') || words(f) : ''); }
  function openTab(seg) { return seg.querySelector(':scope > .on, :scope > [aria-current=page]'); }
  function edges(seg) {
    var most = seg.scrollWidth - seg.clientWidth, at = seg.scrollLeft;
    seg.classList.toggle('more-left', most > 1 && at > 1); seg.classList.toggle('more-right', most > 1 && at < most - 1);
  }
  function place(seg) {
    if (!seg.isConnected || !seg.clientWidth) return;
    var on = openTab(seg), key = rowOf(seg), was = slid[key], now = { page: location.hash, tab: on ? words(on) : '', wide: seg.clientWidth };
    if (seg.scrollWidth - seg.clientWidth > 1) {
      if (was) seg.scrollLeft = was.at;
      if (on && !(was && was.page === now.page && was.tab === now.tab && was.wide === now.wide)) {
        var s = seg.getBoundingClientRect(), t = on.getBoundingClientRect(), room = 40;   // 40: the part that fades
        if (t.left < s.left + room || t.right > s.right - room) seg.scrollLeft += t.width > s.width - 2 * room ? t.left - s.left - room : (t.left + t.right - s.left - s.right) / 2;
      }
    }
    now.at = seg.scrollLeft; slid[key] = now; edges(seg);
  }
  function rows(root) {
    root.querySelectorAll('.seg:not([data-row])').forEach(function (seg) { seg.setAttribute('data-row', ''); if (sizes) sizes.observe(seg); else place(seg); });
  }
  function wireRows() {
    if (window.ResizeObserver) sizes = new ResizeObserver(function (l) { l.forEach(function (e) { if (e.target.isConnected) place(e.target); else sizes.unobserve(e.target); }); });   // also when it is first seen, and before it is painted
    document.addEventListener('scroll', function (ev) {
      var seg = ev.target; if (!seg.classList || !seg.classList.contains('seg')) return;
      var was = slid[rowOf(seg)]; if (was) was.at = seg.scrollLeft;
      edges(seg);
    }, true);
    if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', function () { document.querySelectorAll('.seg').forEach(function (seg) { delete slid[rowOf(seg)]; place(seg); }); });   // the names have another width now
    document.addEventListener('keydown', function (ev) {
      var d = { ArrowLeft: -1, ArrowRight: 1 }[ev.key]; if (!d || ev.altKey || ev.ctrlKey || ev.metaKey || ev.shiftKey) return;
      var tab = ev.target.closest && ev.target.closest('nav.seg > a, nav.seg > button'), to = tab && (d > 0 ? tab.nextElementSibling : tab.previousElementSibling);
      if (to) { ev.preventDefault(); to.focus(); to.scrollIntoView({ block: 'nearest', inline: 'center' }); }   // one that stands half outside comes wholly into sight
    });
  }

  /* ---------- Tooltips ---------- */
  var bubble = null, tipFor = null, tipTimer = 0, press = null, swallow = false;
  function tipText(el) {
    var t = el.getAttribute('title');
    if (t) {
      el.setAttribute('data-tip', t); el.removeAttribute('title');
      if (!el.getAttribute('aria-label')) el.setAttribute(words(el) ? 'aria-description' : 'aria-label', t);   // a screen reader still hears it
    }
    return el.getAttribute('data-tip') || '';
  }
  function hideTip() { clearTimeout(tipTimer); tipFor = null; if (bubble) bubble.classList.remove('on'); }
  function showTip(el) {
    var text = tipText(el); if (!text || !el.isConnected) return;
    if (!bubble) { bubble = document.createElement('div'); bubble.className = 'tip-bubble'; bubble.setAttribute('role', 'tooltip'); document.body.appendChild(bubble); }
    bubble.textContent = text;
    var r = el.getBoundingClientRect(), vw = document.documentElement.clientWidth, w = bubble.offsetWidth, h = bubble.offsetHeight;
    bubble.style.left = Math.round(Math.max(8, Math.min(vw - w - 8, r.left + r.width / 2 - w / 2))) + 'px';
    bubble.style.top = Math.round(r.top - h - 8 < 8 ? r.bottom + 8 : r.top - h - 8) + 'px';
    bubble.classList.add('on');
  }
  function target(ev) { return ev.target.closest ? ev.target.closest('[title], [data-tip]') : null; }
  function wireTips() {
    document.addEventListener('pointerover', function (ev) {
      if (ev.pointerType === 'touch') return;
      var el = target(ev); if (el === tipFor) return;
      hideTip(); if (!el || !tipText(el)) return;
      tipFor = el; tipTimer = setTimeout(function () { showTip(el); }, 250);
    });
    document.addEventListener('focusin', function (ev) { var el = target(ev); if (el && ev.target.matches(':focus-visible')) { tipFor = el; showTip(el); } });
    document.addEventListener('focusout', hideTip);
    // A long press on a phone shows the tooltip without pressing the button
    document.addEventListener('pointerdown', function (ev) {
      hideTip(); swallow = false;
      var el = ev.pointerType === 'touch' && target(ev); if (!el || el.matches('input, textarea, select, .drag-grip')) return;
      press = { x: ev.clientX, y: ev.clientY, t: setTimeout(function () { swallow = true; tipFor = el; showTip(el); tipTimer = setTimeout(hideTip, 2500); }, 500) };
    });
    var end = function () { if (press) { clearTimeout(press.t); press = null; } };
    document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
    document.addEventListener('pointermove', function (ev) { if (press && Math.abs(ev.clientX - press.x) + Math.abs(ev.clientY - press.y) > 10) end(); });
    document.addEventListener('click', function (ev) { if (swallow) { swallow = false; ev.preventDefault(); ev.stopPropagation(); } }, true);
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') hideTip(); });
    window.addEventListener('scroll', hideTip, true); window.addEventListener('hashchange', hideTip);
  }

  /* ---------- Drag to reorder ---------- */
  var sorts = [], held = false, missed = false;
  /** Asked before the page is redrawn: not while something is being dragged (the redraw would take it from under the finger). */
  function hold() { if (held) missed = true; return held; }
  /** o: { handle, item, done(idsInTheirNewOrder, movedId) }. Items carry data-sort="<id>" and sit side by side in one parent. */
  function sortable(o) { sorts.push(o); }
  function ids(box, item) { return [].map.call(box.querySelectorAll(':scope > ' + item), function (x) { return x.getAttribute('data-sort'); }); }
  function wireSort() {
    document.addEventListener('pointerdown', function (ev) {
      if (ev.button) return;
      var o = sorts.filter(function (s) { return ev.target.closest(s.handle); })[0]; if (!o) return;
      var handle = ev.target.closest(o.handle), el = handle.closest(o.item), box = el && el.parentNode; if (!box) return;
      ev.preventDefault(); handle.focus(); held = true; missed = false;
      var before = ids(box, o.item), x = ev.clientX, y = ev.clientY, moving = false, last = null, speed = 0, frame = 0, r = el.getBoundingClientRect(), dx = x - r.left, dy = y - r.top, ghost = null;
      var scroll = function () { if (speed) { window.scrollBy(0, speed); place(); } frame = requestAnimationFrame(scroll); };
      function place() {
        ghost.style.transform = 'translate(' + Math.round(x - dx) + 'px,' + Math.round(y - dy) + 'px) rotate(1deg)';
        var over = document.elementFromPoint(x, y), to = over && over.closest(o.item);
        if (!to || to.parentNode !== box) { last = null; return; }
        if (to === el || to === last) return;
        last = to;
        var all = [].slice.call(box.children);
        box.insertBefore(el, all.indexOf(el) < all.indexOf(to) ? to.nextSibling : to);
      }
      function move(e) {
        x = e.clientX; y = e.clientY;
        if (!moving) {
          if (Math.abs(x - ev.clientX) + Math.abs(y - ev.clientY) < 5) return;
          moving = true;
          ghost = document.createElement('div'); ghost.className = 'drag-ghost'; ghost.style.width = Math.round(r.width) + 'px';
          var head = el.querySelector('h2, .pos-name'); ghost.textContent = head ? head.textContent.trim() : words(el).slice(0, 60);
          dx = Math.min(dx, 40); dy = Math.min(dy, 24);
          document.body.appendChild(ghost); el.classList.add('dragging'); document.body.classList.add('sorting');
          frame = requestAnimationFrame(scroll);
        }
        speed = y < 70 ? -12 : y > window.innerHeight - 70 ? 12 : 0;
        place();
      }
      function end(e) {
        document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', end);
        document.removeEventListener('pointercancel', end); document.removeEventListener('keydown', esc, true);
        cancelAnimationFrame(frame);
        held = false;
        var saved = false;
        if (moving) {
          ghost.remove(); el.classList.remove('dragging'); document.body.classList.remove('sorting');
          var after = ids(box, o.item), cancelled = !e || e.type !== 'pointerup';
          if (cancelled) before.forEach(function (id) { var it = box.querySelector(':scope > ' + o.item + '[data-sort="' + CSS.escape(id) + '"]'); if (it) box.appendChild(it); });
          else if (el.isConnected && after.join() !== before.join()) { o.done(after, el.getAttribute('data-sort')); saved = true; }
        }
        if (missed && !saved && window.Hub) Hub.render();   // show what arrived while it was held
      }
      function esc(e) { if (e.key === 'Escape') { e.preventDefault(); end(); } }
      document.addEventListener('pointermove', move); document.addEventListener('pointerup', end);
      document.addEventListener('pointercancel', end); document.addEventListener('keydown', esc, true);
    });
    // The same with the keyboard: on the handle, the arrow keys move it one place
    document.addEventListener('keydown', function (ev) {
      var d = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[ev.key]; if (!d) return;
      var o = sorts.filter(function (s) { return ev.target.closest && ev.target.closest(s.handle); })[0]; if (!o) return;
      var el = ev.target.closest(o.item), box = el.parentNode, list = ids(box, o.item), id = el.getAttribute('data-sort'), i = list.indexOf(id), j = i + d;
      ev.preventDefault(); if (j < 0 || j >= list.length) return;
      list.splice(i, 1); list.splice(j, 0, id);
      o.done(list, id);
      var again = document.querySelector(o.item + '[data-sort="' + CSS.escape(id) + '"] ' + o.handle); if (again) again.focus();
    });
  }

  if (typeof document !== 'undefined') {
    var waiting = false;
    new MutationObserver(function () {
      if (waiting) return; waiting = true;
      Promise.resolve().then(function () { waiting = false; decorate(document.body); rows(document.body); if (tipFor && !tipFor.isConnected) hideTip(); });
    }).observe(document.documentElement, { childList: true, subtree: true });
    wireTips(); wireRows(); wireSort();
  }
  return { svg: svg, hold: hold, count: count, actions: actions, withIcons: withIcons, sortable: sortable };
})();
