/* Church & Trellis – Music stand, a part of Service plan (window.Stand; js/mod-order.js has the button and the route #/order/stand/<service>).
 * A service's songs full screen on a tablet or a phone, in the order of the plan, each in its planned key. Pages are turned by a tap on the
 * right or left half, a swipe, or the keys a Bluetooth foot pedal sends; after a song's last page comes the next song.
 * Songs are asked for with Store.songsOpen and read with Store.songs(), so what the device already holds opens without a connection.
 * NOTHING is written: the choices (what is shown, text size, half pages, dark) are kept on the device with Store.pref.
 * Who sees the words is the screens' matter (the database lets everyone signed in read songs): the planners, whoever is serving at this
 * service once it was sent, and whoever may see the Songs tab. EVERY text from a song or a plan is escaped.
 * The buttons here are data-st, not data-act: this file listens for them itself. The chart's look is css/songs.css, the rest css/stand.css. */
(function () {
  'use strict';
  var H = Hub, S = Store, R = RosterCore, O = Order, C = ChordPro, Sg = Songs, T = I18n.t, esc = H.esc;
  var TX = function (s) { return s; };   // translated where shown
  var SHOWS = [['chords', TX('Words and chords')], ['numbers', TX('Numbers')], ['words', TX('Words only')]];
  var SIZES = [16, 18, 20, 24, 28, 32, 38], USUAL = 2;
  var NEXT = ['PageDown', 'ArrowRight', 'ArrowDown', ' ', 'Enter'], PREV = ['PageUp', 'ArrowLeft', 'ArrowUp', 'Backspace'];
  var BLOCKS = '.st-head > *, .sg-sec > h4, .sg-line, .sg-sung, .sg-gap, .sg-comment, .sg-pre, .st-extra, .st-empty';

  // Where the reader is: which song (the plan item's id), and the first block of the page on screen
  var at = { key: '', id: '', block: 0, last: false, options: false };
  var pages = null, page = 0, answered = null, lock = null, asking = false, noWake = false, watch = null;

  /* ---------- what is shown ---------- */
  function pref(name) { return S.pref('stand' + name); }
  function shows() { var v = pref('Show'); return SHOWS.some(function (x) { return x[0] === v; }) ? v : 'chords'; }
  function sizeAt() { var v = pref('Size'), i = v === '' ? USUAL : +v; return i >= 0 && i < SIZES.length ? i : USUAL; }

  /* ---------- who ---------- */
  function planner() { return H.can('rosters.dates') || H.can('order.plan'); }
  function serving(s) {
    var ids = S.preview() ? [] : S.myIds();
    return !!S.find('assignments', function (a) { return a.serviceId === s.id && ids.indexOf(a.personId) >= 0 && a.status !== 'declined' && !R.isDraft(a); }).length ||
      O.clean(s.order).some(function (x) { return O.leaders(x).some(function (l) { return l.who && ids.indexOf(l.who) >= 0; }); });
  }
  /** Sees the plan with its notes: the planners, and the people serving once it is sent. */
  function full(s) { return planner() || (O.state(s) === 'ready' && serving(s)); }
  function allowed(s) { return full(s) || (O.state(s) === 'ready' && !!window.SongsUI && !!window.SongsUI.allowed()); }

  /* ---------- the songs of this service ---------- */
  function current() { return at.key ? S.get('services', at.key.split('|')[1]) : null; }
  /** [{ item, song, title, key }] in the plan's order. song: null = not in the library this device holds. */
  function set(s) {
    var by = {}; S.songs().forEach(function (x) { by[x.id] = x; });
    return O.clean(s.order).filter(function (x) { return x.k === 'song'; }).map(function (x) {
      var song = x.song && Object.prototype.hasOwnProperty.call(by, x.song) ? by[x.song] : null;
      return { item: x, song: song, title: x.t || (song && song.t) || O.label(x, s.order),
        key: C.parseKey(x.key) ? x.key : song ? Sg.keyFor(song, O.firstWho(x)) : x.key || '' };
    });
  }
  function indexIn(list) { for (var i = 0; i < list.length; i++) if (list[i].item.id === at.id) return i; return 0; }

  /** "Ready offline: 5 of 5 songs", and which are not, and why. */
  function status(list) {
    if (answered === null && !S.songsReady()) return '<p>' + T('Loading…') + '</p>';
    var missing = [], gone = [], pdf = [], none = [], ready = 0;
    list.forEach(function (x) {
      if (x.song && x.song.cp) ready++;
      else if (x.song) (x.song.pdf ? pdf : none).push(x.title);
      else if (!x.item.song) none.push(x.title);
      else (answered === true ? gone : missing).push(x.title);
    });
    var line = function (words, names, cls) { return names.length ? '<p class="' + (cls || '') + '">' + esc(T(words, { songs: names.join(', ') })) + '</p>' : ''; };
    return '<p class="st-ready"><b>' + esc(T('Ready offline: {n} of {m} songs', { n: ready, m: list.length })) + '</b></p>' +
      line(TX('Not on this device yet: {songs}. Open this page once with a connection.'), missing, 'st-warn') +
      line(TX('No longer in the song library: {songs}'), gone, 'st-warn') +
      line(TX('Only as a PDF, which opens from Google Drive: {songs}'), pdf) +
      line(TX('No words or chords kept: {songs}'), none) +
      (S.sharedComputer && S.sharedComputer() ? '<p class="st-warn">' + T('This is a shared computer: the songs are not kept on it once this page is closed.') + '</p>' : '') +
      (noWake ? '<p class="st-warn st-wake">' + T('The screen can’t be kept awake here. Set this device’s screen lock to a longer time for the service.') + '</p>' : '');
  }

  /* ---------- a chart (as on a song's page, js/songs-ui.js, without the capo) ---------- */
  function parsedOf(song) { var p = C.parse(song.cp || ''); if (!p.key && song.key) p.key = song.key; return p; }
  /** One line of words and chords. A chord stays above its syllable; lines wrap between words. */
  function chartLine(l) {
    var groups = [], prev = null;
    l.pairs.forEach(function (p) {
      (p.words.match(/\s*\S*\s*/g) || []).filter(Boolean).concat(p.words ? [] : ['']).forEach(function (w, i) {
        var u = { chord: i ? '' : p.chord, note: i ? '' : p.note, words: w };
        if (prev && l.hasWords && /\S$/.test(prev.words) && /^\S/.test(w)) groups[groups.length - 1].push(u); else groups.push([u]);
        prev = u;
      });
    });
    return '<div class="sg-line' + (l.hasWords ? '' : ' sg-only') + '">' + groups.map(function (g) {
      var inner = g.map(function (u) {
        return '<span class="sg-pair">' + (l.hasChords ? '<span class="sg-chord">' + (u.note ? '<i>' + esc(u.note) + '</i>' : esc(u.chord)) + '</span>' : '') +
          (l.hasWords ? '<span class="sg-words">' + esc(u.words) + '</span>' : '') + '</span>';
      }).join('');
      return g.length > 1 ? '<span class="sg-word">' + inner + '</span>' : inner;
    }).join('') + '</div>';
  }
  function chart(song, show, key) {
    var lay = C.layout(parsedOf(song), show === 'numbers' ? { numbers: true } : { key: key || song.key || '' }), names = Sg.sections(song);
    return lay.sections.map(function (s, i) {
      var head = s.type || s.label ? (names[i] ? names[i].name : s.label) : '', body = '';
      s.lines.forEach(function (l) {
        if (l.type === 'gap') { body += '<div class="sg-gap"></div>'; return; }
        if (show === 'words') {
          var text = l.type === 'line' ? l.pairs.map(function (p) { return p.words; }).join('').replace(/\s+/g, ' ').trim() : '';
          if (text) body += '<p class="sg-sung">' + esc(text) + '</p>';
        } else if (l.type === 'line') body += chartLine(l);
        else if (l.type === 'comment') body += '<p class="sg-comment' + (l.style ? ' ' + l.style : '') + '">' + esc(l.text) + '</p>';
        else if (l.type === 'key') body += '<p class="sg-comment">' + esc(T('Key: {key}', { key: l.key })) + '</p>';
        else body += '<pre class="sg-pre">' + esc(l.text) + '</pre>';
      });
      if (show === 'words' && body.indexOf('sg-sung') < 0) return '';
      return body || head ? '<section class="sg-sec' + (s.type === 'chorus' ? ' sg-chorus' : '') + '">' + (head ? '<h4>' + esc(head) + '</h4>' : '') + body + '</section>' : '';
    }).join('');
  }
  function sheet(x, s) {
    var song = x.song, show = shows(), note = x.item.note && full(s) ? x.item.note : '';
    var facts = [x.key ? T('Key: {key}', { key: x.key }) : '', song && song.bpm ? T('{n} bpm', { n: song.bpm }) : '', (song && song.time) || ''].filter(Boolean).join(' · ');
    var order = '';
    if (song && (song.seq || []).length) {
      var by = {}; Sg.sections(song).forEach(function (p) { by[p.key.toLowerCase()] = p.name; });
      order = T('Sung in this order: {parts}', { parts: song.seq.map(function (k) { return by[String(k).toLowerCase()] || k; }).join(', ') });
    }
    var body = '';
    if (song && song.cp) body = chart(song, show, x.key) || '<p class="st-empty">' + T(show === 'words' ? TX('No words are kept for this song yet.') : TX('No chart is kept for this song yet.')) + '</p>';
    else if (song) body = '<p class="st-empty">' + T('No chart is kept for this song yet.') + '</p>';
    else if (!x.item.song) body = '<p class="st-empty">' + T('This song was typed into the plan: it has no words or chords here.') + '</p>';
    else body = '<p class="st-empty">' + (answered === null && !S.songsReady() ? T('Loading…') : answered === true ? T('This song is not in the library.') : T('This song is not on this device yet. Open this page once with a connection.')) + '</p>';
    return '<div class="st-head"><h2>' + esc(x.title) + '</h2>' + (facts ? '<p class="st-facts">' + esc(facts) + '</p>' : '') +
      (note ? '<p class="st-note">' + esc(note) + '</p>' : '') + (order ? '<p class="st-note">' + esc(order) + '</p>' : '') + '</div>' + body +
      (song && song.pdf ? '<p class="st-extra"><a class="btn" href="' + esc(song.pdf) + '" target="_blank" rel="noopener">' + T('Open the PDF') + '</a></p>' : '');
  }

  /* ---------- the page ---------- */
  function button(what, label, more) { return '<button type="button" class="btn small st-btn" data-st="' + what + '"' + (more || '') + '>' + label + '</button>'; }
  function toggle(what, label, on) { return button(what, label, ' aria-pressed="' + !!on + '"'); }
  function options() {
    var size = sizeAt();
    return '<div class="st-opts"><div class="st-row" role="group" aria-label="' + esc(T('Show')) + '">' + SHOWS.map(function (x) {
      return button('show', T(x[1]), ' data-v="' + x[0] + '" aria-pressed="' + (shows() === x[0]) + '"');
    }).join('') + '</div><div class="st-row" role="group" aria-label="' + esc(T('Text size')) + '"><span class="st-label">' + T('Text size') + '</span>' +
      button('smaller', 'A−', ' aria-label="' + esc(T('Smaller text')) + '"' + (size === 0 ? ' disabled' : '')) +
      button('bigger', 'A+', ' aria-label="' + esc(T('Bigger text')) + '"' + (size === SIZES.length - 1 ? ' disabled' : '')) + '</div>' +
      '<div class="st-row">' + toggle('half', T('Half-page turns'), pref('Half') === '1') + toggle('dark', T('Dark stage'), pref('Dark') === '1') + '</div>' +
      '<p class="st-hint">' + T('Tap the right side to go on, the left side to go back. A foot pedal works too.') + '</p></div>';
  }
  function classes() { return 'st' + (pref('Dark') === '1' ? ' st-dark' : ''); }
  function leave(s) { return '<a class="btn small st-leave" href="#/order/' + esc(s.id) + '">✕ ' + T('Close') + '</a>'; }
  function message(s, words) { return '<div class="st-top">' + leave(s) + '</div><div class="st-stage" tabindex="-1"><p class="st-empty">' + words + '</p></div>'; }
  function inner(s) {
    if (!allowed(s)) return message(s, T('The music stand is for the people serving at this service and for the music team.'));
    var list = set(s);
    if (!list.length) return message(s, T('There are no songs in this plan yet.'));
    var i = indexIn(list), x = list[i];
    at.id = x.item.id;
    return '<div class="st-top">' + leave(s) + '<nav class="st-strip" aria-label="' + esc(T('Songs in this service')) + '">' + list.map(function (y, n) {
      return button('song', (n + 1) + '. ' + esc(y.title), ' data-i="' + n + '"' + (n === i ? ' aria-current="true"' : ''));
    }).join('') + '</nav>' + button('options', T('Choices'), ' aria-expanded="' + at.options + '"') + '</div>' +
      (at.options ? options() : '') +
      '<div class="st-status" role="status">' + status(list) + '</div>' +
      '<div class="st-stage" tabindex="-1" style="--st-size:' + SIZES[sizeAt()] + 'px"><div class="st-window"><div class="st-sheet sg-chart">' + sheet(x, s) + '</div></div></div>' +
      '<div class="st-foot">' + button('back', '‹ ' + T('Back')) + '<span class="st-at" aria-live="polite" data-i="' + i + '" data-n="' + list.length + '"></span>' + button('next', T('Next') + ' ›') + '</div>';
  }

  /* ---------- pages ---------- */
  /** Cut what was drawn into screens, never through a line. half: each turn goes on by about half a screen. → [{ from, to, block }] */
  function cut(blocks, height, half) {
    var out = [], from = 0, first = 0, total = blocks.length ? blocks[blocks.length - 1].bottom : 0;
    for (var guard = 0; guard < 400; guard++) {
      var over = -1, i;
      for (i = first; i < blocks.length; i++) if (blocks[i].bottom > from + height + 1) { over = i; break; }
      if (over < 0) { out.push({ from: from, to: total, block: first }); break; }
      // taller than the screen all by itself (a long tab): cut through it
      var tall = blocks[over].top <= from + 1, end = over;
      while (!tall && end - 1 > first && blocks[end - 1].head) end--;   // a heading goes with what is under it
      var to = tall ? from + height : blocks[end].top;
      out.push({ from: from, to: to, block: first });
      if (tall) { from = to; first = over; continue; }
      var next = end;
      if (half) for (i = first + 1; i < end; i++) if (blocks[i].top >= from + height / 2) { next = i; break; }
      while (next - 1 > first && blocks[next - 1].head) next--;
      first = next; from = blocks[next].top;
    }
    return out;
  }
  function layout() {
    var st = document.getElementById('st'), sheetEl = st && st.querySelector('.st-sheet');
    pages = null;
    if (!sheetEl) return;
    var stage = st.querySelector('.st-stage'), win = st.querySelector('.st-window'), css = getComputedStyle(stage);
    win.style.height = ''; sheetEl.style.transform = '';
    var height = Math.max(60, stage.clientHeight - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom)), base = sheetEl.getBoundingClientRect().top;
    var blocks = [].map.call(sheetEl.querySelectorAll(BLOCKS), function (el) {
      var r = el.getBoundingClientRect();
      return { top: r.top - base, bottom: r.bottom - base, head: /^H/.test(el.tagName) };
    }).filter(function (b) { return b.bottom > b.top; });
    pages = cut(blocks, height, pref('Half') === '1');
    var n = 0;
    if (at.last) n = pages.length - 1;
    else for (var i = 0; i < pages.length; i++) if (pages[i].block <= at.block) n = i;
    at.last = false;
    show(n);
  }
  function show(n) {
    var st = document.getElementById('st'); if (!st || !pages) return;
    page = n; var p = pages[n], label = st.querySelector('.st-at'), i = +label.dataset.i, m = +label.dataset.n;
    at.block = p.block;
    st.querySelector('.st-window').style.height = Math.ceil(p.to - p.from) + 'px';
    st.querySelector('.st-sheet').style.transform = 'translateY(' + -p.from + 'px)';
    label.textContent = T('Song {n} of {m} · page {p} of {q}', { n: i + 1, m: m, p: n + 1, q: pages.length });
    st.querySelector('[data-st="back"]').disabled = i === 0 && n === 0;
    st.querySelector('[data-st="next"]').disabled = i === m - 1 && n === pages.length - 1;
  }
  function paint() {
    var st = document.getElementById('st'), s = current(); if (!st || !s) return;
    st.className = classes();
    st.innerHTML = inner(s);
    layout(); tidy();
  }
  function toSong(i, last) {
    var s = current(), list = s ? set(s) : [];
    if (i < 0 || i >= list.length) return;
    at.id = list[i].item.id; at.block = 0; at.last = !!last;
    paint();
  }
  function turn(by) {
    if (!pages) layout();
    if (!pages) return;
    if (page + by >= 0 && page + by < pages.length) show(page + by);
    else toSong(+document.querySelector('#st .st-at').dataset.i + by, by < 0);
  }
  /** After the page is drawn: the strip shows the song on screen, and what lies under the stand can't be tabbed to. */
  function tidy() {
    var st = document.getElementById('st'); if (!st) return;
    var strip = st.querySelector('.st-strip'), on = strip && strip.querySelector('[aria-current]');
    if (on) strip.scrollLeft = on.offsetLeft - strip.offsetLeft - (strip.clientWidth - on.offsetWidth) / 2;
    [].forEach.call(document.querySelectorAll('.app .side, .app header.top, .app .tabbar, .app .demo'), function (el) { el.inert = true; });
    if (!document.activeElement || document.activeElement === document.body) st.querySelector('.st-stage').focus({ preventScroll: true });
  }

  /* ---------- the screen stays awake ---------- */
  function wake() {
    if (lock || asking || !document.getElementById('st') || document.visibilityState === 'hidden') return;
    var no = function () { asking = false; if (!noWake) { noWake = true; redrawStatus(); } };
    if (!navigator.wakeLock || !navigator.wakeLock.request) { no(); return; }
    asking = true;
    navigator.wakeLock.request('screen').then(function (l) {
      asking = false;
      if (!document.getElementById('st')) { l.release(); return; }
      lock = l; l.addEventListener('release', function () { if (lock === l) lock = null; });
      if (noWake) { noWake = false; redrawStatus(); }
    }, no);
  }
  function rest() {
    clearInterval(watch); watch = null;
    if (lock) { var l = lock; lock = null; l.release().catch(function () {}); }
  }
  function redrawStatus() {
    var st = document.getElementById('st'), box = st && st.querySelector('.st-status'), s = current(); if (!box || !s) return;
    box.innerHTML = status(set(s)); layout();
  }

  /* ---------- the songs ---------- */
  function ask() {
    S.songsOpen().then(function (ok) {
      var was = answered; answered = ok;
      if (was !== ok) paint();
    });
  }

  /** The page for one service (js/mod-order.js has checked that it may be seen at all). */
  function render(id) {
    var key = (H.user() ? H.user().id : '') + '|' + id, s = S.get('services', id);
    if (at.key !== key) { at = { key: key, id: '', block: 0, last: false, options: false }; answered = null; }
    pages = null;
    var html = '<div id="st" class="' + classes() + '">' + inner(s) + '</div>';
    var go = function () {
      if (!document.getElementById('st')) return;
      if (!pages) layout();
      tidy(); wake();
      if (!watch) watch = setInterval(function () { if (!document.getElementById('st')) rest(); }, 3000);   // gone by signing out, say
    };
    setTimeout(go, 0);
    if (allowed(s) && set(s).length) setTimeout(ask, 0);
    return html;
  }

  /* ---------- tapping, swiping, the pedal ---------- */
  function onStand() { return document.getElementById('st'); }
  var actions = {
    song: function (el) { toSong(+el.dataset.i); },
    back: function () { turn(-1); },
    next: function () { turn(1); },
    options: function () { at.options = !at.options; paint(); },
    show: function (el) { S.pref('standShow', el.dataset.v); at.block = 0; paint(); },
    smaller: function () { S.pref('standSize', String(Math.max(0, sizeAt() - 1))); paint(); },
    bigger: function () { S.pref('standSize', String(Math.min(SIZES.length - 1, sizeAt() + 1))); paint(); },
    half: function () { S.pref('standHalf', pref('Half') === '1' ? '' : '1'); paint(); },
    dark: function () { S.pref('standDark', pref('Dark') === '1' ? '' : '1'); paint(); }
  };
  if (typeof document !== 'undefined') {
    document.addEventListener('click', function (ev) {
      var el = ev.target.closest && ev.target.closest('#st [data-st]'); if (!el) return;
      var what = el.dataset.st, v = el.dataset.v;
      actions[what](el);
      var again = document.querySelector('#st [data-st="' + what + '"]' + (v ? '[data-v="' + v + '"]' : ''));
      // Tapped with a finger or a mouse: the keys go on turning pages, not pressing this button again. From the keyboard: stay on the button
      if (ev.detail > 0) { var stage = document.querySelector('#st .st-stage'); if (stage) stage.focus({ preventScroll: true }); }
      else if (again && !again.disabled) again.focus({ preventScroll: true });
    });
    var down = null;
    document.addEventListener('pointerdown', function (ev) {
      var stage = ev.target.closest && ev.target.closest('#st .st-stage');
      down = stage && ev.button === 0 && !ev.target.closest('a, button') ? { x: ev.clientX, y: ev.clientY, stage: stage } : null;
    });
    document.addEventListener('pointercancel', function () { down = null; });
    document.addEventListener('pointerup', function (ev) {
      var d = down; down = null; if (!d || !d.stage.isConnected) return;
      var dx = ev.clientX - d.x, dy = ev.clientY - d.y;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) turn(dx < 0 ? 1 : -1);
      else if (Math.abs(dx) < 12 && Math.abs(dy) < 12) { var r = d.stage.getBoundingClientRect(); turn(ev.clientX >= r.left + r.width / 2 ? 1 : -1); }
    });
    document.addEventListener('keydown', function (ev) {
      if (!onStand() || ev.ctrlKey || ev.metaKey || ev.altKey || document.querySelector('#modal .overlay, #biolock')) return;
      var by = NEXT.indexOf(ev.key) >= 0 ? 1 : PREV.indexOf(ev.key) >= 0 ? -1 : 0; if (!by) return;
      var el = ev.target.closest ? ev.target.closest('a, button, input, select, textarea') : null;
      if (el && (/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName) || ev.key === 'Enter' || ev.key === ' ')) return;   // the button's own press
      ev.preventDefault();
      if (!ev.repeat) turn(by);   // a pedal held down turns one page
    });
    document.addEventListener('visibilitychange', wake);
  }
  if (typeof window !== 'undefined') {
    var later = null;
    window.addEventListener('resize', function () { if (!onStand()) return; clearTimeout(later); later = setTimeout(layout, 120); });
    window.addEventListener('hashchange', function () { if (!/^#\/order\/stand\//.test(location.hash)) rest(); });
    window.addEventListener('online', function () { if (onStand()) setTimeout(ask, 500); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (onStand()) layout(); });
  }

  window.Stand = { render: render };
})();
