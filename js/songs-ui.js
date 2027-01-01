/* Church & Trellis – Songs, a part of Service plan (window.SongsUI; js/mod-order.js calls it and owns the actions' names, "order:song-…"):
 * the Songs tab (#/order/songs), a song's page with its chart, adding and changing a song, bringing songs in from files (import),
 * choosing a song for a plan, the CCLI report (#/order/ccli), a service's set list and the song settings under Set up.
 * The rules are elsewhere and pure: js/songs.js (what a song holds, statistics, the report, the set list, import) and js/chordpro.js
 * (charts). The songs are read and saved only through Store: songsOpen (reads, only when a page here needs them), songs, songSave,
 * songRemove. EVERY text from a song, a file or a person is escaped before it goes on the page.
 * Who sees what (the database lets everyone signed in read songs, so this is the screens' matter): the Songs tab is for the planners and
 * for whoever holds a position in a department the church marks as music (settings.musicTeams); who changes songs is only ever
 * Hub.can('order.songs'). */
(function () {
  'use strict';
  var H = Hub, S = Store, R = RosterCore, O = Order, C = ChordPro, Sg = Songs, T = I18n.t, esc = H.esc;
  var TX = function (s) { return s; };   // translated where shown
  var KIND_WORDS = { digital: TX('Shows the words on a screen'), print: TX('Prints the words or music'), record: TX('Records the services') };
  var LANGS = ['en', 'af', 'zu', 'xh', 'st'];
  var MOST_FILES = 100, MOST_BYTES = 200000;
  /** What Store.songSave and songRemove refuse with, in the reader's words. */
  var REFUSED = { 'not-now': TX('This can’t be saved now. Check your connection and try again.'), 'not-yours': TX('You can’t change the songs.'),
    'no-title': TX('Give the song a title.'), failed: TX('This could not be saved. Please try again.') };

  var mine = null;       // whose work and choices the variables below are
  var answered = null;   // has the database answered songsOpen? null = not yet asked
  var q = '', tag = '', sort = 'title';
  var view = null;       // the song page's choices: { id, show: 'chords' | 'numbers' | 'words', key, capo }
  var form = null;       // the song being added or changed
  var imp = null;        // songs being brought in
  var span = null;       // the report's dates
  var setDraft = null;   // Set up: what is chosen and not saved yet
  var picking = null;    // choosing a song for a plan: { item, done, q }
  var leaveTo = '';

  /** Someone else signed in on this device: nothing of the last person's work stays. */
  function me() {
    var u = H.user() ? H.user().id : '';
    if (u !== mine) { mine = u; answered = null; q = ''; tag = ''; sort = 'title'; view = form = imp = span = setDraft = picking = null; }
    return u;
  }

  /* ---------- who ---------- */
  function settings() { return S.settings() || {}; }
  function mayPlan() { return H.can('rosters.dates') || H.can('order.plan'); }
  function mayKeep() { return H.can('order.songs'); }
  /** Holds a position in a department the church marks as music. */
  function inMusic() {
    var teams = settings().musicTeams || []; if (!teams.length || S.preview()) return false;
    var ids = S.myIds();
    return S.list('skills').some(function (k) { return ids.indexOf(k.personId) >= 0 && teams.indexOf((S.get('positions', k.positionId) || {}).teamId) >= 0; });
  }
  function allowed() { return mayPlan() || mayKeep() || inMusic(); }

  /* ---------- reading ---------- */
  function onSongsPage() { return /^#\/order\/(songs|ccli)(\/|$|\?)/.test(location.hash); }
  /** Draw the page again, but never under someone's fingers. */
  function redraw() {
    var a = document.activeElement;
    if (!onSongsPage() || document.querySelector('#modal .overlay') || (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) return;
    H.render();
  }
  /** Ask for the songs (Store says what it reads: nothing within a few minutes). */
  function ask() {
    me();
    return S.songsOpen().then(function (ok) {
      var was = answered; answered = ok;
      if (was !== ok) redraw();
      return ok;
    });
  }
  function songById(id) { return S.songs().filter(function (s) { return s.id === id; })[0] || null; }
  function personName(id) { var p = S.get('people', id); return p ? H.name(p) : ''; }
  /** What a song is called on a screen: one that reached the library with no title still has a name to tap, and can be taken out. */
  function titleOf(s) { return (s && s.t) || T('(no title)'); }
  function day(iso) { return H.fmt(iso, iso.slice(0, 4) !== H.today().slice(0, 4)); }
  function usedText(u) {
    if (!u) return T('Not sung yet');
    if (!u.times) return T('Last sung on {date}', { date: day(u.last) });
    return u.times === 1 ? T('Sung once in the past year, on {date}', { date: day(u.last) }) : T('Sung {n} times in the past year · last on {date}', { n: u.times, date: day(u.last) });
  }
  var fold = Sg.fold, haystack = Sg.haystack, found = Sg.found;   // searching is js/songs.js

  /* ---------- small pieces ---------- */
  function chipBtn(act, value, label, on, extra) {
    return '<button type="button" class="btn small sg-chip" data-act="order:' + act + '" data-v="' + esc(value) + '" aria-pressed="' + !!on + '"' + (extra || '') + '>' + esc(label) + '</button>';
  }
  function chips(name, inner) { return '<div class="sg-chips" role="group" aria-label="' + esc(name) + '">' + inner + '</div>'; }
  function option(v, label, on) { return '<option value="' + esc(v) + '"' + (v === on ? ' selected' : '') + '>' + esc(label) + '</option>'; }
  function back(href, label) { return H.back(href, esc(label)); }
  function empty(words) { return '<section class="panel"><p class="empty">' + esc(words) + '</p></section>'; }
  /** Nothing to show yet: loading, or not to be had without a connection. */
  function waiting() { return empty(answered === false ? T('The songs could not be loaded. Open this page once with a connection.') : T('Loading…')); }
  function staleNote() { return answered === false ? '<p class="note">' + T('The newest songs could not be fetched: these are the ones this device has.') + '</p>' : ''; }
  function dialog(title, body, foot, sub) { H.modal(H.dialogHead(title, sub) + '<div class="dlg-body sg-dlg">' + body + '</div><div class="dlg-foot">' + foot + '</div>', title); }

  /* ---------- the Songs tab ---------- */
  function listPage() {
    if (!S.songsReady()) return waiting();
    var songs = S.songs(), use = Sg.use(S.list('services'), H.today());
    if (!songs.length) return staleNote() + empty(T('No songs in the library yet.'));
    var tags = []; songs.forEach(function (s) { (s.tags || []).forEach(function (x) { if (tags.indexOf(x) < 0) tags.push(x); }); }); tags.sort();
    if (tag && tags.indexOf(tag) < 0) tag = '';
    var list = songs.filter(function (s) { return !tag || (s.tags || []).indexOf(tag) >= 0; });
    var last = function (s) { return use[s.id] ? use[s.id].last : ''; }, times = function (s) { return use[s.id] ? use[s.id].times : 0; };
    if (sort === 'most') list.sort(function (a, b) { return times(b) - times(a) || a.t.localeCompare(b.t); });
    if (sort === 'long') list.sort(function (a, b) { return last(a).localeCompare(last(b)) || a.t.localeCompare(b.t); });
    var shown = 0, cards = list.map(function (s) {
      var u = use[s.id], show = !q || found(haystack(s), q); if (show) shown++;
      return '<a class="panel sg-card" data-id="' + esc(s.id) + '" href="#/order/songs/' + encodeURIComponent(s.id) + '"' + (show ? '' : ' hidden') + '>' +
        '<span class="sg-name"><b>' + esc(titleOf(s)) + '</b>' + (s.by ? '<small>' + esc(s.by) + '</small>' : '') + '</span>' +
        (s.key ? '<span class="tag sg-key">' + esc(s.key) + '</span>' : '') +
        '<span class="sg-use">' + (u && u.fresh ? '<span class="tag sg-new">' + T('New') + '</span> ' : '') + esc(usedText(u)) + '</span></a>';
    }).join('');
    var filters = '<details class="sg-filters"><summary>' + T('Filters') + '</summary>' +
      (tags.length ? '<h3>' + T('Tags') + '</h3>' + chips(T('Tags'), chipBtn('song-tag', '', T('All'), !tag) + tags.map(function (x) { return chipBtn('song-tag', x, x, tag === x); }).join('')) : '') +
      '<h3>' + T('Sort by') + '</h3>' + chips(T('Sort by'), [['title', TX('Title')], ['most', TX('Sung most')], ['long', TX('Not sung for longest')]].map(function (x) { return chipBtn('song-sort', x[0], T(x[1]), sort === x[0]); }).join('')) +
      '</details>';
    return staleNote() +
      '<div class="search sg-search"><input type="search" id="sg-q" value="' + esc(q) + '" placeholder="' + esc(T('Search by title, words or tag')) + '" aria-label="' + esc(T('Search by title, words or tag')) + '"></div>' +
      filters + '<div class="sg-cards">' + cards + '</div><p class="empty sg-none"' + (shown ? ' hidden' : '') + '>' + T('No song matches that.') + '</p>';
  }
  /** The Songs tab's buttons, for the page's heading (js/mod-order.js). */
  function listButtons() {
    if (!S.songsReady()) return '';
    var more = [];
    if (mayKeep()) more.push('<a class="btn ghost" href="#/order/songs/import">' + T('Import songs') + '</a>');
    if (mayPlan()) more.push('<a class="btn ghost" href="#/order/ccli">' + T('CCLI report') + '</a>');
    return (mayKeep() ? '<a class="btn main" href="#/order/songs/new">' + T('Add a song') + '</a>' : '') + (more.length ? H.menu(T('More'), more, 'keep') : '');
  }
  function filterCards() {
    var by = {}; S.songs().forEach(function (s) { by[s.id] = s; });
    var shown = 0;
    [].forEach.call(document.querySelectorAll('.sg-card'), function (el) {
      var s = by[el.dataset.id], show = !q || (!!s && found(haystack(s), q));
      el.hidden = !show; if (show) shown++;
    });
    var none = document.querySelector('.sg-none'); if (none) none.hidden = !!shown;
  }

  /* ---------- a chart ---------- */
  /** The chart as read, in the song's key when the chart names none. */
  function parsedOf(song) { var p = C.parse(song.cp || ''); if (!p.key && song.key) p.key = song.key; return p; }
  function hasChords(parsed) { return parsed.sections.some(function (s) { return s.lines.some(function (l) { return (l.pairs || []).some(function (x) { return x.chord; }); }); }); }
  /** One line of words and chords. A chord stays above its syllable; lines wrap between words. */
  function chartLine(l) {
    var units = [];
    l.pairs.forEach(function (p) {
      (p.words.match(/\s*\S*\s*/g) || []).filter(Boolean).concat(p.words ? [] : ['']).forEach(function (w, i) {
        units.push({ chord: i ? '' : p.chord, note: i ? '' : p.note, words: w });
      });
    });
    var groups = [];
    units.forEach(function (u, i) {
      var prev = units[i - 1];
      if (prev && l.hasWords && /\S$/.test(prev.words) && /^\S/.test(u.words)) groups[groups.length - 1].push(u);
      else groups.push([u]);
    });
    var above = l.hasChords;
    return '<div class="sg-line' + (l.hasWords ? '' : ' sg-only') + '">' + groups.map(function (g) {
      var inner = g.map(function (u) {
        return '<span class="sg-pair">' + (above ? '<span class="sg-chord">' + (u.note ? '<i>' + esc(u.note) + '</i>' : esc(u.chord)) + '</span>' : '') +
          (l.hasWords ? '<span class="sg-words">' + esc(u.words) + '</span>' : '') + '</span>';
      }).join('');
      return g.length > 1 ? '<span class="sg-word">' + inner + '</span>' : inner;
    }).join('') + '</div>';
  }
  /** o = { show: 'chords' | 'numbers' | 'words', key, capo } */
  function chartHtml(song, o) {
    var parsed = parsedOf(song);
    var lay = o.show === 'numbers' ? C.layout(parsed, { numbers: true }) : C.layout(parsed, { key: o.key || song.key || '', capo: o.show === 'chords' && o.capo ? o.capo : '' });
    var names = Sg.sections(song);   // one for each section of the chart, in the same order
    var html = lay.sections.map(function (s, i) {
      var head = s.type || s.label ? (names[i] ? names[i].name : s.label) : '', body = '';
      s.lines.forEach(function (l) {
        if (o.show === 'words') {
          if (l.type === 'gap') { body += '<div class="sg-gap"></div>'; return; }
          if (l.type !== 'line') return;
          var text = l.pairs.map(function (p) { return p.words; }).join('').replace(/\s+/g, ' ').trim();
          if (text) body += '<p class="sg-sung">' + esc(text) + '</p>';
          return;
        }
        if (l.type === 'line') body += chartLine(l);
        else if (l.type === 'gap') body += '<div class="sg-gap"></div>';
        else if (l.type === 'comment') body += '<p class="sg-comment' + (l.style ? ' ' + l.style : '') + '">' + esc(l.text) + '</p>';
        else if (l.type === 'key') body += '<p class="sg-comment">' + esc(T('Key: {key}', { key: l.key })) + '</p>';
        else body += '<pre class="sg-pre">' + esc(l.text) + '</pre>';
      });
      if (o.show === 'words' && body.indexOf('sg-sung') < 0) return '';
      return body || head ? '<section class="sg-sec' + (s.type === 'chorus' ? ' sg-chorus' : '') + '">' + (head ? '<h4>' + esc(head) + '</h4>' : '') + body + '</section>' : '';
    }).join('');
    return html || '<p class="empty">' + T(o.show === 'words' ? TX('No words are kept for this song yet.') : TX('No chart is kept for this song yet.')) + '</p>';
  }
  /** "Capo 2: play these shapes (G). It sounds in A." – only ever beside the shapes. */
  function capoLine(song, o) {
    if (o.show !== 'chords' || !o.capo) return '';
    var k = C.parseKey(o.key || song.key || '') || C.keyOf(parsedOf(song)); if (!k) return '';
    return '<p class="note sg-capo">' + esc(T('Capo {n}: play these shapes ({shapes}). It sounds in {key}.', { n: o.capo, shapes: C.shapeKey(k.name, o.capo), key: k.name })) + '</p>';
  }

  /* ---------- a song's page ---------- */
  /** The services (planned and sent) where a song was sung, newest first. */
  function sungOn(id) {
    var today = H.today();
    return S.list('services').filter(function (s) { return s.date <= today && !R.isCancelled(s) && O.state(s) === 'ready'; })
      .map(function (s) { var x = O.clean(s.order).filter(function (y) { return y.song === id && !y.team; })[0]; return x ? { s: s, key: x.key || '' } : null; })
      .filter(Boolean).sort(function (a, b) { return (b.s.date + b.s.time).localeCompare(a.s.date + a.s.time); }).slice(0, 10);
  }
  function songPage(id) {
    var top = back('#/order/songs', T('Songs'));
    if (!S.songsReady()) return top + waiting();
    var s = songById(id);
    if (!s) return top + empty(T('This song is not in the library.'));
    if (!view || view.id !== id) view = { id: id, show: 'chords', key: '', capo: 0 };
    var parsed = parsedOf(s), chords = hasChords(parsed), home = C.keyOf(parsed), now = C.parseKey(view.key || s.key || (home ? home.name : ''));
    if (!chords) view.capo = 0;
    var btns = mayKeep() ? '<a class="btn main" href="#/order/songs/' + encodeURIComponent(id) + '/edit">' + T('Change') + '</a>' +
      H.menu(T('More'), ['<button class="btn ghost" data-act="order:song-remove" data-id="' + esc(id) + '">' + T('Take out of the library') + '</button>'], 'keep') : '';
    var controls = chips(T('Show'), [['chords', TX('Words and chords')], ['numbers', TX('Numbers')], ['words', TX('Words only')]].map(function (x) { return chipBtn('song-chart', x[0], T(x[1]), view.show === x[0]); }).join(''));
    if (view.show === 'chords' && chords && now) {
      controls += '<h3>' + T('Musical key') + '</h3>' + chips(T('Musical key'), C.keys(now.minor).map(function (k) { var on = C.parseKey(k).pc === now.pc; return chipBtn('song-key', k, k, on); }).join(''));
      var usual = parsed.capo;
      controls += '<details class="sg-capos"><summary>' + esc(view.capo ? T('Capo {n}', { n: view.capo }) : T('Capo')) + '</summary>' + chips(T('Capo'), chipBtn('song-capo', 0, T('None'), !view.capo) +
        [1, 2, 3, 4, 5, 6, 7].map(function (n) { return chipBtn('song-capo', n, String(n), view.capo === n); }).join('')) +
        (usual > 0 ? '<p class="hint">' + esc(T('The chart suggests capo {n}.', { n: usual })) + '</p>' : '') + '</details>';
    }
    var order = (s.seq || []).length ? (function () { var all = Sg.sections(s), by = {}; all.forEach(function (x) { by[x.key.toLowerCase()] = x.name; });
      return s.seq.map(function (k) { return by[String(k).toLowerCase()] || k; }).join(', '); })() : '';
    var singers = Object.keys(s.keys || {}).map(function (p) { return { n: personName(p), k: s.keys[p] }; }).filter(function (x) { return x.n; }).sort(function (a, b) { return a.n.localeCompare(b.n); });
    var facts = [[T('CCLI number'), s.ccli], [T('Copyright line'), s.c || (s.pd ? T('Public domain') : '')], [T('Tempo'), s.bpm ? T('{n} bpm', { n: s.bpm }) : ''], [T('Time signature'), s.time]].filter(function (x) { return x[1]; });
    var sung = sungOn(id);
    return top + '<div class="page-head"><div><h1>' + esc(titleOf(s)) + '</h1></div>' + (btns ? '<div class="btns">' + btns + '</div>' : '') + '</div>' + staleNote() +
      '<div class="sg-head">' + (s.by ? '<p class="muted">' + esc(s.by) + '</p>' : '') + '<p class="sg-tags">' + (s.key ? '<span class="tag sg-key">' + esc(T('Key: {key}', { key: s.key })) + '</span> ' : '') + (s.pd ? '<span class="tag grey">' + T('Public domain') + '</span> ' : '') +
      (s.tags || []).map(function (x) { return '<span class="tag grey">' + esc(x) + '</span>'; }).join(' ') + '</p></div>' +
      '<section class="panel sg-chartbox">' + controls + capoLine(s, view) + (order ? '<p class="hint sg-order">' + esc(T('Sung in this order: {parts}', { parts: order })) + '</p>' : '') +
      '<div class="sg-chart">' + chartHtml(s, view) + '</div></section>' +
      (singers.length ? '<section class="panel"><h3>' + T('Singers’ keys') + '</h3><p class="sg-singers">' + singers.map(function (x) { return '<span class="tag">' + esc(x.n + ': ' + x.k) + '</span>'; }).join(' ') + '</p></section>' : '') +
      (s.link || s.pdf ? '<section class="panel sg-links">' +
        (s.link ? '<p><a class="btn" href="' + esc(s.link) + '" target="_blank" rel="noopener">' + T('Listen to the recording') + '</a></p>' : '') +
        (s.pdf ? '<p><a class="btn" href="' + esc(s.pdf) + '" target="_blank" rel="noopener">' + T('Open the PDF') + '</a></p><p class="hint">' + T('Opens in Google Drive. A PDF cannot be put into another key.') + '</p>' : '') + '</section>' : '') +
      (facts.length ? '<section class="panel"><dl class="sg-facts">' + facts.map(function (x) { return '<div><dt>' + esc(x[0]) + '</dt><dd>' + esc(x[1]) + '</dd></div>'; }).join('') + '</dl></section>' : '') +
      '<section class="panel"><h3>' + T('Where it was sung') + '</h3>' + (sung.length ? '<ul class="sg-sunglist">' + sung.map(function (x) {
        return '<li><a href="#/order/' + esc(x.s.id) + '">' + esc(H.fmt(x.s.date, true) + ' · ' + x.s.time + ' · ' + x.s.name) + '</a>' + (x.key ? ' <span class="muted small">' + esc(T('Key: {key}', { key: x.key })) + '</span>' : '') + '</li>';
      }).join('') + '</ul>' : '<p class="muted">' + T('Not sung yet') + '</p>') + '</section>';
  }

  /* ---------- adding and changing a song ---------- */
  var FIELDS = ['t', 'by', 'ccli', 'c', 'key', 'bpm', 'time', 'link', 'pdf', 'lang', 'cp'];
  function fieldsOf(song) {
    var f = {}; FIELDS.forEach(function (k) { f[k] = song && song[k] !== undefined ? String(song[k]) : ''; });
    f.pd = !!(song && song.pd); f.tags = ((song && song.tags) || []).join(', '); f.seq = ((song && song.seq) || []).slice(); f.keys = Object.assign({}, song && song.keys);
    return f;
  }
  /** The song as the form holds it, cleaned to what may be kept (and the id of the one being changed). */
  function fromForm() {
    var f = form.f, x = Object.assign({}, f, { tags: f.tags.split(/[,;]+/).map(function (s) { return s.trim(); }).filter(Boolean) });
    var out = Sg.clean(x);
    if (form.id) out.id = form.id;
    return out;
  }
  function formFor(id) {
    var u = me(), was = id ? songById(id) : null;
    if (id && !was && !(form && form.id === id && (form.dirty || form.saving))) return null;   // taken out meanwhile
    var base = JSON.stringify(fieldsOf(was));
    if (form && form.id === id && form.userId === u && (form.dirty || form.saving || form.base === base)) return form;
    form = { id: id, userId: u, was: was ? JSON.parse(JSON.stringify(was)) : null, base: base, f: fieldsOf(was), dirty: false, saving: false, error: '' };
    return form;
  }
  /** The chart's problems, in the reader's language. */
  function problemsOf(f) {
    if (!f.cp.trim()) return [];
    var r = Sg.importText('{title: x}\n' + f.cp, '');   // a title of our own, as the box beside it holds the song's
    return r.problems.filter(function (p) { return p.code !== 'no-title' && p.code !== 'second-title' && !(p.code === 'no-key' && C.parseKey(f.key)); })
      .map(function (p) { return { line: p.line > 1 ? p.line - 1 : p.line, text: p.text }; });
  }
  function problemList(list) {
    return list.length ? '<ul class="sg-problems">' + list.map(function (p) { return '<li>' + (p.line ? '<b>' + esc(T('Line {n}', { n: p.line })) + ':</b> ' : '') + esc(p.text) + '</li>'; }).join('') + '</ul>' : '';
  }
  function previewHtml() {
    var song = fromForm(); if (!song.cp) return '<p class="muted">' + T('The chart shows here as you type.') + '</p>';
    var named = C.parseKey(C.parse(song.cp).key);
    var clash = named && song.key && named.name !== song.key ? '<p class="note">' + esc(T('The chart says it is in {a} and the Key box says {b}: it is shown in {b}.', { a: named.name, b: song.key })) + '</p>' : '';
    return problemList(problemsOf(form.f)) + clash + '<div class="sg-chart">' + chartHtml(song, { show: 'chords' }) + '</div>';
  }
  function seqHtml() {
    var parts = []; Sg.sections({ cp: form.f.cp }).forEach(function (s) { if (parts.map(function (x) { return x.key; }).indexOf(s.key) < 0) parts.push(s); });
    var name = {}; parts.forEach(function (s) { name[s.key.toLowerCase()] = s.name; });
    var seq = form.f.seq;
    if (parts.length < 2 && !seq.length) return '';
    return '<h3>' + T('The order the parts are sung in') + '</h3>' +
      (seq.length ? '<div class="sg-chips">' + seq.map(function (k, i) {
        var n = name[String(k).toLowerCase()] || k;
        return '<button type="button" class="btn small sg-chip on" data-act="order:song-seqout" data-v="' + i + '" aria-label="' + esc(T('Take out {item}', { item: n })) + '">' + esc(n) + ' ✕</button>';
      }).join('') + '</div>' : '<p class="hint">' + T('As the chart is written. Tap the parts below to set another order.') + '</p>') +
      (parts.length ? '<div class="sg-chips sg-add">' + parts.map(function (s) { return '<button type="button" class="btn small sg-chip" data-act="order:song-seqin" data-v="' + esc(s.key) + '">+ ' + esc(s.name) + '</button>'; }).join('') + '</div>' : '');
  }
  function singersHtml() {
    var keys = form.f.keys, ids = Object.keys(keys).sort(function (a, b) { return personName(a).localeCompare(personName(b)); });
    var people = S.find('people', function (p) { return !keys[p.id] && p.familyRole !== 'child' && p.active !== false && !p.mergedInto && !p.binnedAt && !p.deceasedAt && p.category !== 'Deceased'; }).sort(H.byName);
    return (ids.length ? '<div class="list">' + ids.map(function (id) {
      var n = personName(id) || T('Someone');
      return '<div class="item"><span class="grow"><b>' + esc(n) + '</b></span><span class="tag">' + esc(keys[id]) + '</span><button type="button" class="icon-btn ghost" data-act="order:song-keyout" data-v="' + esc(id) + '" aria-label="' + esc(T('Take {name} out', { name: n })) + '">' + H.icon(H.ICON.x, 16) + '</button></div>';
    }).join('') + '</div>' : '') +
      '<div class="two"><label class="field">' + T('Person') + '<select id="sg-singer" class="findable">' + option('', T('Choose a person…'), '') + people.map(function (p) { return option(p.id, H.name(p), ''); }).join('') + '</select></label>' +
      '<label class="field">' + T('Their key') + '<select id="sg-singerkey">' + keyOptions('') + '</select></label></div>' +
      '<button type="button" class="btn small" data-act="order:song-keyin">' + T('Add their key') + '</button>';
  }
  function keyOptions(on) {
    return option('', T('Not known'), on) + C.keys(false).concat(C.keys(true)).map(function (k) { return option(k, k, on); }).join('');
  }
  function formPage(id) {
    var top = back(id ? '#/order/songs/' + encodeURIComponent(id) : '#/order/songs', id ? T('The song') : T('Songs'));
    if (!S.songsReady()) return top + waiting();
    var x = formFor(id); if (!x) return top + empty(T('This song is not in the library.'));
    var f = x.f;
    var box = function (k, label, max, more, req) { return '<label class="field' + (req ? ' req' : '') + '">' + label + '<input data-f="' + k + '" maxlength="' + max + '" value="' + esc(f[k]) + '"' + (more || '') + '></label>'; };
    var langs = option('', T('Not known'), f.lang) + LANGS.map(function (c) { return option(c, I18n.name(c), f.lang); }).join('') + (f.lang && LANGS.indexOf(f.lang) < 0 ? option(f.lang, f.lang, f.lang) : '');
    return top + '<div class="page-head"><div><h1>' + (id ? T('Change the song') : T('Add a song')) + '</h1></div></div><div id="sg-form"' + (x.dirty ? ' data-keep="1"' : '') + '>' +
      '<section class="panel">' + box('t', T('Title'), 120, '', true) + box('by', T('Writers'), 200) +
      '<div class="two">' + box('ccli', T('CCLI number'), 20, ' inputmode="numeric"') + '<label class="field">' + T('Musical key') + '<select data-f="key">' + keyOptions(f.key) + '</select></label></div>' +
      '<p class="hint">' + T('The key your church usually sings it in. The chart can be read in any key.') + '</p>' +
      box('c', T('Copyright line'), 200) +
      '<div class="sg-chips"><button type="button" class="btn small sg-chip" data-act="order:song-pd" aria-pressed="' + f.pd + '">' + (f.pd ? '✓ ' : '') + T('Public domain') + '</button></div>' +
      '<div class="two">' + box('bpm', T('Tempo (beats a minute)'), 3, ' type="number" inputmode="numeric" min="20" max="400"') + box('time', T('Time signature'), 5, ' placeholder="4/4"') + '</div>' +
      box('tags', T('Tags, with commas between them'), 400) +
      '<label class="field">' + T('Language') + '<select data-f="lang">' + langs + '</select></label>' +
      box('link', T('Link to a recording'), 500, ' type="url" placeholder="https://"') + box('pdf', T('Google Drive link to the church’s own PDF'), 500, ' type="url" placeholder="https://"') + '</section>' +
      '<section class="panel"><h3>' + T('Words and chords') + '</h3><p class="hint">' + T('Put each chord in square brackets inside the words: [G]. Type or bring in only songs your church may use.') + '</p>' +
      '<div class="sg-edit"><label class="field">' + T('ChordPro text') + '<textarea data-f="cp" rows="14" maxlength="' + Sg.MAX_CP + '" spellcheck="false">' + esc(f.cp) + '</textarea></label>' +
      '<div><h4 class="sg-ph">' + T('Preview') + '</h4><div id="sg-preview">' + previewHtml() + '</div></div></div>' +
      '<div id="sg-seq">' + seqHtml() + '</div></section>' +
      '<section class="panel"><h3>' + T('Singers’ keys') + '</h3><p class="hint">' + T('The key each person sings it in. It is offered when they lead.') + '</p><div id="sg-singers">' + singersHtml() + '</div></section>' +
      (x.error ? '<p class="note bad" role="alert">' + esc(T(x.error)) + '</p>' : '') +
      '<p class="sg-save"><button class="btn main" data-act="order:song-save"' + (x.saving ? ' disabled>' + T('Saving…') : '>' + T('Save')) + '</button></p></div>';
  }
  /** Something in the form was typed or chosen: keep it, and draw again only what follows from it. */
  function typed(el) {
    var k = el.dataset.f, box = el.closest('#sg-form');
    if (!form || !box || form.f[k] === el.value) return;
    form.f[k] = el.value; form.dirty = true; box.setAttribute('data-keep', '1');
    if (k === 'cp' || k === 'key') { document.getElementById('sg-preview').innerHTML = previewHtml(); }
    if (k === 'cp') document.getElementById('sg-seq').innerHTML = seqHtml();
  }
  function changedForm() { if (form) { form.dirty = true; H.render(); } }
  function seqChanged() {
    form.dirty = true;
    var box = document.getElementById('sg-form'); if (box) box.setAttribute('data-keep', '1');
    document.getElementById('sg-seq').innerHTML = seqHtml();
  }
  /** Which chords a chart holds and its capo: the capo question is only asked when these are new. */
  function chordsOf(cp) {
    var p = C.parse(cp || ''), out = [p.capo];
    p.sections.forEach(function (s) { s.lines.forEach(function (l) { (l.pairs || []).forEach(function (x) { if (x.chord) out.push(x.chord); }); }); });
    return JSON.stringify(out);
  }
  var CAPO_Q = TX('This song says capo {n}. What do its chords show?');
  function capoChoices(q_, act, data) {
    return '<div class="sg-capoq">' + q_.choices.map(function (c) {
      var shapes = c.answer === 'shapes';
      var words = shapes ? (c.key ? T('With the capo it sounds in {key}. The chords become {chords}.', { key: c.key, chords: c.chords }) : T('With the capo it sounds higher. The chords become {chords}.', { chords: c.chords })) :
        (c.key ? T('It stays in {key}: {chords}.', { key: c.key, chords: c.chords }) : T('The chords stay as they are: {chords}.', { chords: c.chords }));
      return '<button type="button" class="btn sg-answer" data-act="order:' + act + '" data-v="' + c.answer + '"' + (data || '') + '><b>' + (shapes ? T('The shapes to play') : T('The chords that sound')) + '</b><span>' + esc(words) + '</span></button>';
    }).join('') + '</div>';
  }
  function save() {
    if (!form || form.saving || !mayKeep()) return;
    var song = fromForm();
    if (!song.t) { form.error = REFUSED['no-title']; H.render(); return; }
    var q_ = Sg.capoAsk(song.cp || '');
    if (q_ && !(form.was && chordsOf(form.was.cp) === chordsOf(song.cp)) && form.capoDone !== chordsOf(song.cp)) {
      dialog(T(CAPO_Q, { n: q_.capo }), capoChoices(q_, 'song-capoanswer'), '<button class="btn" data-act="hub:close">' + T('Cancel') + '</button>');
      return;
    }
    write(song);
  }
  function capoAnswered(answer) {
    if (!form) return;
    var song = fromForm(), q_ = Sg.capoAsk(song.cp || ''); H.closeModal(); if (!q_) return;
    if (answer === 'shapes') {
      var named = C.parseKey(C.parse(song.cp).key), up = Sg.capoAnswer({ song: song, problems: [], ask: q_ }, 'shapes').song;
      var key = song.key && (!named || song.key !== named.name) ? song.key : up.key || song.key || '';
      form.f.cp = up.cp; form.f.key = key; form.dirty = true;
    }
    form.capoDone = chordsOf(fromForm().cp);
    H.render(); write(fromForm());
  }
  function write(song) {
    var x = form, parsed = C.parse(song.cp || '');
    // The chart names its key, so that a later change of the song's key moves the chords with it
    if (song.key && !C.parseKey(parsed.key) && hasChords(parsed)) song.cp = '{key: ' + song.key + '}\n' + song.cp;
    x.saving = true; x.error = ''; H.render();
    var at = location.hash;
    S.songSave(song, x.was).then(function (id) {
      if (form === x) form = null;
      H.toast(T('Saved'));
      if (location.hash === at) { view = null; location.hash = '#/order/songs/' + encodeURIComponent(id); }
    }, function (e) {
      x.saving = false; x.dirty = true; x.error = REFUSED[e && e.code] || REFUSED.failed;
      if (form === x && location.hash === at) H.render(); else H.toast(T(x.error), true);
    });
  }

  /* ---------- import ---------- */
  function impState() {
    var u = me();
    if (!imp || imp.userId !== u) imp = { userId: u, items: [], paste: '', saving: false, n: 0 };
    return imp;
  }
  /** What the file gives now (in the reader's language), with the capo answer put on. */
  function result(item) {
    if (item.big) return { song: null, problems: [{ line: 0, text: T('This file is too big to be a song.') }], ask: null };
    var r = Sg.importText(item.src, item.name);
    return item.answer && r.ask ? Sg.capoAnswer(r, item.answer) : r;
  }
  function add(name, src, big) {
    if (imp.items.length >= MOST_FILES) return false;
    imp.items.push({ n: ++imp.n, name: name, src: src, big: !!big, answer: '', error: '' });
    return true;
  }
  function importPage() {
    var x = impState();
    if (!S.songsReady()) return waiting();
    var have = {}; S.songs().forEach(function (s) { if (s.t) have[fold(s.t)] = 1; });
    var res = x.items.map(result), good = res.filter(function (r) { return r.song && !r.ask; }).length, asking = res.filter(function (r) { return r.ask; }).length;
    var cards = x.items.map(function (item, i) {
      var r = res[i], s = r.song, data = ' data-n="' + item.n + '"';
      return '<section class="panel sg-imp"><div class="sg-imp-head"><div><h3>' + esc(s ? titleOf(s) : item.name || T('Pasted text')) + '</h3>' +
        (s ? '<p class="muted small">' + esc([item.name, s.by || '', s.key ? T('Key: {key}', { key: s.key }) : '', s.pd ? T('Public domain') : ''].filter(Boolean).join(' · ')) + '</p>' : '') + '</div>' +
        '<button type="button" class="icon-btn ghost" data-act="order:song-impout"' + data + ' aria-label="' + esc(T('Take {name} out', { name: s ? titleOf(s) : item.name })) + '">' + H.icon(H.ICON.x, 16) + '</button></div>' +
        (s && have[fold(s.t)] ? '<p class="note">' + T('A song with this title is already in the library.') + '</p>' : '') +
        problemList(r.problems) +
        (r.ask ? '<p><b>' + esc(T(CAPO_Q, { n: r.ask.capo })) + '</b></p>' + capoChoices(r.ask, 'song-impanswer', data) : '') +
        (s && s.cp ? '<details class="sg-peek"><summary>' + T('Preview') + '</summary><div class="sg-chart">' + chartHtml(s, { show: 'chords' }) + '</div></details>' : '') +
        (item.error ? '<p class="note bad" role="alert">' + esc(T(item.error)) + '</p>' : '') + '</section>';
    }).join('');
    var all = asking > 1 ? '<section class="panel"><p><b>' + esc(T('The same answer for all {n} songs that ask about a capo', { n: asking })) + '</b></p><div class="sg-chips">' +
      '<button type="button" class="btn small" data-act="order:song-impall" data-v="shapes">' + T('The shapes to play') + '</button>' +
      '<button type="button" class="btn small" data-act="order:song-impall" data-v="sounding">' + T('The chords that sound') + '</button></div></section>' : '';
    return '<div id="sg-import"' + (x.items.length || x.paste ? ' data-keep="1"' : '') + '>' +
      '<section class="panel"><p>' + T('If your church has SongSelect, download the ChordPro file there and bring it in here.') + '</p>' +
      '<p class="hint">' + T('Type or bring in only songs your church may use.') + '</p>' +
      '<label class="btn sg-files">' + T('Choose files') + '<input type="file" id="sg-file" multiple accept=".cho,.chopro,.chordpro,.crd,.pro,.txt,text/plain"></label>' +
      '<label class="field sg-paste">' + T('Or paste one song here') + '<textarea id="sg-pastebox" rows="6" spellcheck="false">' + esc(x.paste) + '</textarea></label>' +
      '<button type="button" class="btn soft" data-act="order:song-paste">' + T('Add what I pasted') + '</button></section>' +
      all + cards +
      (x.items.length ? '<p class="sg-save">' + (asking ? '<span class="hint">' + T('Answer the capo question first.') + '</span> ' : '') +
        '<button class="btn main" data-act="order:song-saveall"' + (x.saving || asking || !good ? ' disabled' : '') + '>' + (x.saving ? T('Saving…') : T('Save all')) + '</button></p>' : '') + '</div>';
  }
  function readFiles(list) {
    var x = impState(), files = [].slice.call(list || []), full = false;
    return files.reduce(function (p, f) {
      return p.then(function () {
        if (imp !== x) return;
        if (f.size > MOST_BYTES) { if (!add(f.name, '', true)) full = true; return; }
        return f.text().then(function (src) { if (imp === x && !add(f.name, src)) full = true; }, function () { if (imp === x && !add(f.name, '')) full = true; });
      });
    }, Promise.resolve()).then(function () {
      if (full) H.toast(T('Only {n} songs at a time.', { n: MOST_FILES }), true);
      if (imp === x && /^#\/order\/songs\/import/.test(location.hash)) H.render();
    });
  }
  function saveAll() {
    var x = imp; if (!x || x.saving || !mayKeep()) return;
    var todo = x.items.map(function (item) { return { item: item, r: result(item) }; }).filter(function (t) { return t.r.song; });
    if (!todo.length || todo.some(function (t) { return t.r.ask; })) return;
    var done = 0; x.saving = true; H.render();
    todo.reduce(function (p, t) {
      return p.then(function () {
        t.item.error = '';
        return S.songSave(t.r.song, null).then(function () { done++; x.items.splice(x.items.indexOf(t.item), 1); }, function (e) { t.item.error = REFUSED[e && e.code] || REFUSED.failed; });
      });
    }, Promise.resolve()).then(function () {
      x.saving = false;
      if (done) H.toast(done === 1 ? T('1 song saved') : T('{n} songs saved', { n: done }));
      if (!/^#\/order\/songs\/import/.test(location.hash)) return;
      if (!x.items.length) { imp = null; location.hash = '#/order/songs'; } else H.render();
    });
  }

  /* ---------- choosing a song for a plan ---------- */
  function pickRows() {
    var p = picking; if (!p) return '';
    if (!S.songsReady()) return '<p class="empty">' + (answered === false ? T('The songs could not be loaded. Open this page once with a connection.') : T('Loading…')) + '</p>';
    var use = Sg.use(S.list('services'), H.today()), lead = Order.firstWho(p.item), who = lead ? personName(lead) : '';
    var songs = S.songs();
    if (!songs.length) return '<p class="empty">' + T('No songs in the library yet.') + '</p>';
    var list = songs.filter(function (s) { return !p.q || found(haystack(s), p.q); });
    return list.length ? list.map(function (s) {
      var own = who && s.keys && s.keys[lead], k = Sg.keyFor(s, lead);
      var key = own ? T('{name} sings it in {key}', { name: who, key: k }) : k ? T('Key: {key}', { key: k }) : '';
      return '<button type="button" class="item sg-pick" data-act="order:song-pick" data-id="' + esc(s.id) + '"><span class="grow"><b>' + esc(titleOf(s)) + '</b><small>' + esc([key, usedText(use[s.id])].filter(Boolean).join(' · ')) + '</small></span></button>';
    }).join('') : '<p class="empty">' + T('No song matches that.') + '</p>';
  }
  function fillPicks() { var el = document.getElementById('sg-picks'); if (el) el.innerHTML = pickRows(); }
  function pick(item, done) {
    me();
    picking = { item: item, done: done, q: '' };
    dialog(T('Choose a song'), '<div class="search"><input type="search" id="sg-pq" placeholder="' + esc(T('Search by title, words or tag')) + '" aria-label="' + esc(T('Search by title, words or tag')) + '"></div>' +
      '<div class="list sg-picks" id="sg-picks">' + pickRows() + '</div>', '<button class="btn" data-act="order:song-back">' + T('Back') + '</button>');
    var p = picking;
    ask().then(function () { if (picking === p) fillPicks(); });
  }
  /** Under "Choose a song": which song of the library this item is, with a way to take the link off. */
  function linked(id) {
    var s = id && S.songsReady() ? songById(id) : null;
    if (!id) return '';
    return '<p class="hint sg-linked">' + esc(s ? T('From the song library: {song}', { song: titleOf(s) }) : T('From the song library')) +
      ' <button type="button" class="btn small" data-act="order:unlink">' + T('Take the link off') + '</button></p>';
  }

  /* ---------- finding a song while its title is typed (the item window, js/mod-order.js) ---------- */
  var finding = null;   // { item(), take(song), serviceId, open: the list is showing, asked }
  var SONGSELECT = 'https://songselect.ccli.com/';   // its front page: no address is known that takes the words, so they are copied
  /** The item window opened, or its kind changed: how to reach it. A window on a song loads the library once, as "Choose a song" does. */
  function finder(opts) {
    finding = { item: opts.item, take: opts.take, serviceId: opts.serviceId, open: false, asked: false };
    load();
  }
  function load() {
    var f = finding; if (!f || f.asked || f.item().k !== 'song') return;
    f.asked = true;
    ask().then(function () { if (finding === f && f.open) fillFound(); });
  }
  function foundEl() { return document.getElementById('od-found'); }
  function typedNow() { var el = document.getElementById('od-t'); return el ? el.value.trim() : ''; }
  function closeFound() { var el = foundEl(); if (finding) finding.open = false; if (el) el.innerHTML = ''; }
  function row(act, title, small, extra) {
    return '<button type="button" class="item sg-pick" data-act="order:' + act + '"' + extra + '><span class="grow"><b>' + esc(title) + '</b>' + (small ? '<small>' + esc(small) + '</small>' : '') + '</span></button>';
  }
  function foundHtml(typed) {
    var ready = S.songsReady(), item = finding.item(), f = Sg.find(ready ? S.songs() : [], S.list('services'), typed, finding.serviceId);
    if (Sg.fold(typed).length < 2) return '';
    var use = Sg.use(S.list('services'), H.today()), lead = Order.firstWho(item), who = lead ? personName(lead) : '';
    var list = f.songs.map(function (s) {
      var k = Sg.keyFor(s, lead), key = who && s.keys && s.keys[lead] ? T('{name} sings it in {key}', { name: who, key: k }) : k ? T('Key: {key}', { key: k }) : '';
      return row('song-take', titleOf(s), [key, usedText(use[s.id])].filter(Boolean).join(' · '), ' data-id="' + esc(s.id) + '"');
    }).join('');
    var earlier = f.typed.map(function (x) {
      return row('song-typed', x.t, x.key ? T('Key: {key}', { key: x.key }) : '', ' data-t="' + esc(x.t) + '" data-key="' + esc(x.key) + '"');
    }).join('');
    var note = !ready ? (answered === false ? T('The songs could not be loaded. Open this page once with a connection.') : T('Loading…')) : list ? '' : T('No song in the library matches that.');
    var out = (note ? '<p class="hint">' + note + '</p>' : '') + (list ? '<div class="list sg-picks sg-found">' + list + '</div>' : '') +
      (earlier ? '<p class="hint">' + T('Typed in earlier plans') + '</p><div class="list sg-picks sg-typed">' + earlier + '</div>' : '');
    if (ready && mayKeep() && !f.exact) out += '<button type="button" class="btn small sg-addnew" data-act="order:song-new">' + esc(T('Add “{song}” to the library', { song: typed })) + '</button>';
    if (ccliSet().songselect) {
      out += '<a class="btn small sg-ss" href="' + SONGSELECT + '" target="_blank" rel="noopener" data-act="order:song-select" data-v="' + esc(typed) + '" title="' + esc(T('Opens SongSelect and copies the words: paste them into its search.')) + '">' +
        esc(T('Look for “{song}” on SongSelect', { song: typed })) + '</a><p class="hint">' + T('Opens SongSelect and copies the words: paste them into its search.') +
        (mayKeep() ? ' ' + T('Download the ChordPro file there, then bring it in under Songs.') : '') + '</p>';
    }
    return out;
  }
  function fillFound() {
    var el = foundEl(); if (!el || !finding) return;
    var item = finding.item();
    finding.open = item.k === 'song';
    el.innerHTML = finding.open ? foundHtml(typedNow()) : '';
  }
  /** The few boxes of a new song, in the window itself. */
  function newSongForm(title) {
    var box = function (id, label, value, max, more) { return '<label class="field">' + label + '<input id="' + id + '" maxlength="' + max + '" value="' + esc(value) + '"' + (more || '') + '></label>'; };
    return '<div class="sg-newsong">' + box('sg-nt', T('Title'), title, 120) + box('sg-nby', T('Writers'), '', 200) + box('sg-nccli', T('CCLI number'), '', 20, ' inputmode="numeric"') +
      '<p class="note bad" id="sg-nerr" role="alert" hidden></p><button type="button" class="btn soft" data-act="order:song-addsave">' + T('Add to the library') + '</button></div>';
  }
  function addSave(el) {
    var f = finding, val = function (id) { return ((document.getElementById(id) || {}).value || '').trim(); }; if (!f || !mayKeep() || el.disabled) return;
    var err = document.getElementById('sg-nerr'), song = { t: val('sg-nt'), by: val('sg-nby'), ccli: val('sg-nccli') };
    var no = function (words) { el.disabled = false; if (err) { err.hidden = false; err.textContent = words; } };
    if (!song.t) { no(T(REFUSED['no-title'])); return; }
    el.disabled = true;
    S.songSave(song).then(function (id) {
      if (finding !== f || !foundEl()) return;   // the window has gone: the song is in the library all the same
      f.take({ song: id, t: Sg.clean(song).t }); closeFound(); H.toast(T('Added to the library'));
    }, function (e) { no(T(REFUSED[e && e.code] || REFUSED.failed)); });
  }

  /* ---------- the CCLI report ---------- */
  function monthsBack(n) { var d = new Date(H.today() + 'T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() - n); return d.toISOString().slice(0, 10); }
  function ccliSet() { return settings().ccli || {}; }
  function reportData() {
    if (!span || span.userId !== me()) span = { userId: mine, from: monthsBack(6), to: H.today() };
    var to = span.to > H.today() ? H.today() : span.to;
    var r = Sg.ccli(S.list('services'), S.songs(), span.from, to, ccliSet()), table = r.table;
    // No box ticked under Set up: still say how often each was sung
    if (!r.kinds.length) table = [[T('Title'), T('CCLI number'), T('Services')]].concat(r.rows.map(function (x) { return [x.title, x.ccli, x.times]; }));
    table.slice(1).forEach(function (row) { if (!row[0]) row[0] = T('(no title)'); });
    return { r: r, table: table, from: span.from, to: to };
  }
  function tableHtml(table) {
    return '<table class="sg-table"><thead><tr>' + table[0].map(function (c) { return '<th>' + esc(c) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      table.slice(1).map(function (row) { return '<tr>' + row.map(function (c) { return '<td>' + esc(c) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>';
  }
  function reportBody() {
    var d = reportData(), r = d.r;
    return (d.from > d.to ? '<p class="note bad">' + T('The first date is after the last one.') + '</p>' : '') +
      (r.rows.length ? '<div class="sg-scroll">' + tableHtml(d.table) + '</div>' : '<p class="empty">' + T('No songs with a CCLI number were sung between these dates.') + '</p>') +
      (r.missing.length ? '<div class="note sg-missing"><p><b>' + T('These have no CCLI number, so they are not in the table:') + '</b></p><ul>' + r.missing.map(function (x) {
        return '<li>' + (x.id ? '<a href="#/order/songs/' + encodeURIComponent(x.id) + '">' + esc(x.title || T('(no title)')) + '</a>' : esc(x.title || T('(no title)'))) + ' (' + x.times + ')</li>';
      }).join('') + '</ul></div>' : '') +
      (r.pd ? '<p class="hint">' + esc(T('Public-domain songs left out: {n}', { n: r.pd })) + '</p>' : '') +
      '<p class="hint">' + T('Each number counts the services a song was sung at, not the copies made. Only plans that were sent count.') + '</p>' +
      (r.rows.length ? '<div class="btns"><button class="btn main" data-act="order:song-csv">' + T('Download') + '</button><button class="btn" data-act="order:song-print">' + T('Print') + '</button></div>' : '');
  }
  function report() {
    ask();
    if (!S.songsReady()) return waiting();
    reportData();
    var date = function (k, label) { return '<label class="field">' + label + '<input type="date" data-r="' + k + '" value="' + esc(span[k]) + '" max="' + H.today() + '"></label>'; };
    return staleNote() +
      (ccliSet().licence ? '' : '<p class="note bad sg-nolicence">' + T('No CCLI licence number is filled in yet. An Administrator adds it under Service plan → Set up.') + '</p>') +
      '<section class="panel"><div class="two">' + date('from', T('From')) + date('to', T('To')) + '</div><div id="sg-report">' + reportBody() + '</div></section>';
  }

  /* ---------- printing and downloading ---------- */
  function printSheet(title, sub, body) {
    var box = document.getElementById('print-only') || document.body.appendChild(Object.assign(document.createElement('div'), { id: 'print-only' }));
    H.closeModal(); box.className = 'order songs';
    box.innerHTML = '<header><h1>' + esc(settings().churchName || '') + '</h1><h2>' + esc(title) + '</h2><p>' + esc(sub) + '</p></header>' + body;
    document.documentElement.classList.add('printing');
    var done = function () { window.removeEventListener('afterprint', done); document.documentElement.classList.remove('printing'); box.className = ''; box.innerHTML = ''; };
    window.addEventListener('afterprint', done);
    setTimeout(function () { try { window.print(); } catch (e) { done(); H.toast(T('Printing works best from a computer.'), true); } }, 50);
  }
  function csvFile(name, table) { H.download(name + '.csv', '\uFEFF' + Sg.csv(table), 'text/csv'); }
  /** A service's songs for the musicians: how = 'print' or 'csv'. The songs are asked for first (their keys and sections). */
  function setList(service, how) {
    ask().then(function () {
      var list = Sg.setList(service, S.songs()); if (!list.rows.length) return;
      if (!S.songsReady()) H.toast(T('The songs could not be loaded. Open this page once with a connection.'), true);
      list.rows.forEach(function (r, i) { var s = songById(r.song); if (s && !s.t) list.table[i + 1][1] = T('(no title)'); });
      var sub = H.fmt(service.date, true) + ' · ' + service.time + ' · ' + service.name;
      if (how === 'print') printSheet(T('Set list'), sub, tableHtml(list.table));
      else csvFile('set-list-' + service.date + '-' + String(service.time || '').replace(':', ''), list.table);
    });
  }

  /* ---------- Set up ---------- */
  function setState() {
    var u = me(), st = settings(), c = st.ccli || {};
    if (setDraft && setDraft.userId === u && setDraft.dirty) return setDraft;
    var kinds = c.kinds || [];
    setDraft = { userId: u, dirty: false, licence: c.licence || '', stream: c.stream || '', songselect: c.songselect === true,
      kinds: Object.keys(Sg.KINDS).filter(function (k) { return Array.isArray(kinds) ? kinds.indexOf(k) >= 0 : kinds[k] === true; }), teams: (st.musicTeams || []).slice() };
    return setDraft;
  }
  function setup() {
    var d = setState(), teams = S.list('teams').slice().sort(function (a, b) { return (a.order === undefined ? 999 : a.order) - (b.order === undefined ? 999 : b.order) || String(a.name).localeCompare(b.name); });
    var box = function (k, label) { return '<label class="field">' + label + '<input data-s="' + k + '" maxlength="40" value="' + esc(d[k]) + '"></label>'; };
    return '<section class="panel sg-set"><h2>' + T('Songs') + '</h2>' +
      '<div class="two">' + box('licence', T('CCLI licence number')) + box('stream', T('CCLI streaming licence number')) + '</div>' +
      '<h3>' + T('What the church does with songs') + '</h3>' + chips(T('What the church does with songs'), Object.keys(Sg.KINDS).map(function (k) { return chipBtn('song-kind', k, T(KIND_WORDS[k]), d.kinds.indexOf(k) >= 0); }).join('')) +
      '<label class="check"><input type="checkbox" data-s="songselect"' + (d.songselect ? ' checked' : '') + '><span>' + T('Our church has SongSelect') + '</span></label>' +
      '<h3>' + T('Music departments') + '</h3><p class="hint">' + T('Everyone with a position in these departments sees the Songs tab. The planners always do.') + '</p>' +
      (teams.length ? chips(T('Music departments'), teams.map(function (t) { return chipBtn('song-team', t.id, t.name, d.teams.indexOf(t.id) >= 0); }).join('')) : '<p class="muted">' + T('No departments yet. They come from Rosters.') + '</p>') +
      '<button class="btn soft sg-setsave" data-act="order:song-setsave">' + T('Save the song settings') + '</button></section>';
  }
  function toggle(list, v) { var i = list.indexOf(v); if (i < 0) list.push(v); else list.splice(i, 1); return i < 0; }

  /* ---------- the actions (mod-order registers them as order:song-…) ---------- */
  var actions = {
    'song-tag': function (el) { tag = el.dataset.v; H.render(); },
    'song-sort': function (el) { sort = el.dataset.v; H.render(); },
    'song-chart': function (el) { if (view) { view.show = el.dataset.v; H.render(); } },
    'song-key': function (el) { if (view) { view.key = el.dataset.v; H.render(); } },
    'song-capo': function (el) { if (view) { view.capo = +el.dataset.v; H.render(); } },
    'song-remove': function (el) {
      var s = songById(el.dataset.id); if (!s || !mayKeep()) return;
      dialog(T('Take out of the library'), '<p>' + esc(T('Take {song} out of the library? Plans that have it keep its title.', { song: titleOf(s) })) + '</p>',
        '<button class="btn" data-act="hub:close">' + T('Cancel') + '</button><button class="btn danger" data-act="order:song-removeyes" data-id="' + esc(s.id) + '">' + T('Take it out') + '</button>');
    },
    'song-removeyes': function (el) {
      var id = el.dataset.id; H.closeModal();
      S.songRemove(id).then(function () {
        H.toast(T('Taken out'));
        if (location.hash === '#/order/songs/' + encodeURIComponent(id)) location.hash = '#/order/songs';
      }, function (e) { H.toast(T(REFUSED[e && e.code] || REFUSED.failed), true); });
    },
    'song-pd': function () { if (form) { form.f.pd = !form.f.pd; changedForm(); } },
    'song-seqin': function (el) { if (form && form.f.seq.length < 40) { form.f.seq.push(el.dataset.v); seqChanged(); } },
    'song-seqout': function (el) { if (form) { form.f.seq.splice(+el.dataset.v, 1); seqChanged(); } },
    'song-keyin': function () {
      var p = (document.getElementById('sg-singer') || {}).value, k = (document.getElementById('sg-singerkey') || {}).value;
      if (!form) return;
      if (!p || !k) { H.toast(T('Choose a person and their key.'), true); return; }
      if (Object.keys(form.f.keys).length >= 30) return;
      form.f.keys[p] = k; changedForm();
    },
    'song-keyout': function (el) { if (form) { delete form.f.keys[el.dataset.v]; changedForm(); } },
    'song-save': save,
    'song-capoanswer': function (el) { capoAnswered(el.dataset.v); },
    'song-paste': function () {
      var x = impState(); if (!x.paste.trim()) { H.toast(T('Paste a song into the box first.'), true); return; }
      if (add('', x.paste)) x.paste = ''; else H.toast(T('Only {n} songs at a time.', { n: MOST_FILES }), true);
      H.render();
    },
    'song-impout': function (el) { if (imp && !imp.saving) { imp.items = imp.items.filter(function (i) { return i.n !== +el.dataset.n; }); H.render(); } },
    'song-impanswer': function (el) { var i = imp && imp.items.filter(function (y) { return y.n === +el.dataset.n; })[0]; if (i) { i.answer = el.dataset.v; H.render(); } },
    'song-impall': function (el) { if (imp) { imp.items.forEach(function (i) { if (result(i).ask) i.answer = el.dataset.v; }); H.render(); } },
    'song-saveall': saveAll,
    'song-back': function () { var p = picking; picking = null; if (p) p.done({}); else H.closeModal(); },
    'song-pick': function (el) {
      var p = picking, s = songById(el.dataset.id); if (!p || !s) return;
      picking = null; p.done({ song: s.id, key: Sg.keyFor(s, Order.firstWho(p.item)), t: s.t || p.item.t });
    },
    'song-take': function (el) {
      var s = songById(el.dataset.id); if (!finding || !s) return;
      finding.take({ song: s.id, t: s.t || '', key: Sg.keyFor(s, Order.firstWho(finding.item())) }); closeFound();
    },
    'song-typed': function (el) { if (finding) { finding.take({ song: '', t: el.dataset.t, key: el.dataset.key || undefined }); closeFound(); } },
    'song-new': function () { var el = foundEl(); if (el && mayKeep()) { el.innerHTML = newSongForm(typedNow()); var by = document.getElementById('sg-nby'); if (by) by.focus(); } },
    'song-addsave': addSave,
    'song-select': function (el) {
      var words = el.dataset.v, say = function () { H.toast(T('Copied: paste it into SongSelect’s search.')); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(words).then(say, function () {});
    },
    'song-csv': function () { var d = reportData(); csvFile('ccli-report-' + d.from + '-to-' + d.to, d.table); },
    'song-print': function () { var d = reportData(); printSheet(T('CCLI report'), H.fmt(d.from, true) + ' – ' + H.fmt(d.to, true) + (ccliSet().licence ? ' · CCLI # ' + ccliSet().licence : ''), tableHtml(d.table)); },
    'song-kind': function (el) { var d = setState(); el.setAttribute('aria-pressed', String(toggle(d.kinds, el.dataset.v))); d.dirty = true; },
    'song-team': function (el) { var d = setState(); el.setAttribute('aria-pressed', String(toggle(d.teams, el.dataset.v))); d.dirty = true; },
    'song-setsave': function () {
      if (!H.can('settings.manage')) return;
      var d = setState();
      var ccli = Object.assign({}, ccliSet(), { licence: d.licence.trim(), stream: d.stream.trim(), kinds: d.kinds.slice(), songselect: d.songselect });   // every other box there stays
      var sent = S.setSettings({ ccli: ccli, musicTeams: d.teams.slice() }, 'Changed the song settings');
      sent.then(function () { d.dirty = false; H.toast(T('Saved')); }, function () {});   // refused: the person has been told
    }
  };

  /* ---------- typing ---------- */
  if (typeof document !== 'undefined') {
    var onInput = function (ev) {
      var el = ev.target; if (!el || !el.closest) return;
      if (el.id === 'sg-q') { q = el.value; filterCards(); }
      // only when it differs: leaving the box fires "change", and drawing the list again then would take the song from under the tap
      else if (el.id === 'sg-pq') { if (picking && picking.q !== el.value) { picking.q = el.value; fillPicks(); } }
      else if (el.id === 'sg-pastebox') { if (imp) { imp.paste = el.value; var box = el.closest('#sg-import'); if (box) box.setAttribute('data-keep', '1'); } }
      else if (el.dataset && el.dataset.f && el.closest('#sg-form')) typed(el);
      else if (el.dataset && el.dataset.s && el.closest('.sg-set')) { var d = setState(); d[el.dataset.s] = el.type === 'checkbox' ? el.checked : el.value; d.dirty = true; }
      // the item window's title: only as it is typed, never on "change" (leaving the box must not move what is about to be tapped)
      else if (el.id === 'od-t' && ev.type === 'input' && finding) { if (!el.value.trim()) finding.take({ song: '', t: '' }); fillFound(); }
    };
    document.addEventListener('input', onInput);
    document.addEventListener('change', function (ev) {
      var el = ev.target; if (!el || !el.closest) return;
      if (el.id === 'sg-file') { readFiles(el.files); return; }
      if (el.dataset && el.dataset.r && span) { if (el.value) { span[el.dataset.r] = el.value; var box = document.getElementById('sg-report'); if (box) box.innerHTML = reportBody(); } return; }
      onInput(ev);
    });
  }

  /* ---------- leaving with work not saved ---------- */
  function unsaved() {
    var u = H.user() && H.user().id;
    if (form && form.dirty && !form.saving && form.userId === u) return '#/order/songs/' + (form.id ? encodeURIComponent(form.id) + '/edit' : 'new');
    if (imp && imp.items.length && !imp.saving && imp.userId === u) return '#/order/songs/import';
    return '';
  }
  // Added before the app's own listener (that one comes with Hub.start), so the page being worked on is back before it draws
  if (typeof window !== 'undefined') window.addEventListener('hashchange', function (ev) {
    var here = unsaved(); if (!here) return;
    var from = String(ev.oldURL || ''); from = from.slice(from.indexOf('#'));
    if (from !== here || location.hash === here) return;
    leaveTo = location.hash;
    history.replaceState(null, '', here);
    setTimeout(function () {
      dialog(T('Leave without saving?'), '<p>' + T('You have changes that are not saved.') + '</p>',
        '<button class="btn" data-act="order:song-leave">' + T('Leave without saving') + '</button><button class="btn main" data-act="hub:close">' + T('Keep working') + '</button>');
    }, 0);
  });
  actions['song-leave'] = function () { form = null; imp = null; H.closeModal(); location.hash = leaveTo; };

  window.SongsUI = {
    allowed: allowed,
    buttons: listButtons,
    actions: actions,
    pick: pick,
    linked: linked,
    finder: finder,
    load: load,
    closeFound: closeFound,
    report: report,
    setup: setup,
    setList: setList,
    render: function (parts) {
      parts = parts || [];
      ask();
      var p = parts[0] ? decodeURIComponent(parts[0]) : '';
      if (p === 'new') return mayKeep() ? formPage('') : listPage();
      if (p === 'import') return mayKeep() ? importPage() : listPage();
      if (p) return parts[1] === 'edit' && mayKeep() ? formPage(p) : songPage(p);
      return listPage();
    }
  };
})();
