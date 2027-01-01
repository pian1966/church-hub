/*
 * Church & Trellis – the song library: how songs are kept, how often each is sung, the CCLI report, a service's set list, the words
 * for its slides, and bringing a song in from a file. The rules of it (pure: no DOM, no Store, no network), for the Songs screens and
 * the slides robot. The chord charts themselves are read by js/chordpro.js, the order of a service by js/order.js.
 * Tested: tests/songs.test.js.
 *
 * Kept on a few pages, like the Library's catalogue: songs/p0001, p0002…: { v: 1, s: { <song id>: song }, _at }, about 40 to a page.
 *   song: t = title (always there); the rest only when it holds something: by = writers, ccli = CCLI song number (digits), c = copyright
 *   line, pd: true = public domain, key, bpm, time ('3/4'), cp = the ChordPro text, seq = the order its sections are sung in (their
 *   names: section().key), link = a recording, pdf = a Google Drive link, tags: ['…'], lang = 'af', keys: { person id: key }.
 * A service's order names a song by item.song, with item.key (its key that day) and item.t (its title).
 *
 * THE CHORDS IN cp ARE ALWAYS THE ONES THAT SOUND. A {capo: 2} in cp is only the fret suggested for a guitar. A file from elsewhere may
 * hold the shapes to play instead, so importText asks (ask) and capoAnswer applies the answer. Never save a song while ask is there.
 *
 * PLAIN TEXT: titles, words, names, links and problems are what people typed, as they are. A screen must escape each one (esc).
 */
var Songs = (function () {
  'use strict';
  var TX = function (s) { return s; };   // translated where shown
  function T(s, v) {
    if (typeof I18n !== 'undefined' && I18n.t) return I18n.t(s, v);
    return v ? s.replace(/\{(\w+)\}/g, function (m, k) { return k in v ? String(v[k]) : m; }) : s;
  }
  // Asked when needed, so the files may load in any order
  function chart() { return typeof ChordPro !== 'undefined' ? ChordPro : require('./chordpro.js'); }
  function orders() { return typeof Order !== 'undefined' ? Order : require('./order.js'); }
  function roster() { return typeof RosterCore !== 'undefined' ? RosterCore : require('./roster.js'); }

  var PAGE_SONGS = 40, PAGE_MOST = 60, PAGE_BYTES = 600000;   // a new song goes on a page with fewer than 40, under about 600 KB
  var MAX_CP = 12000, MAX_KEYS = 30, MAX_SEQ = 40, MAX_TAGS = 20, SLIDE_LINES = 6;
  /** What a church may do with songs, under CCLI's own names (its website is in English, and these are its boxes). */
  var KINDS = { digital: 'Digital', print: 'Print', record: 'Record' };

  function has(o, k) { return !!o && Object.prototype.hasOwnProperty.call(o, k); }
  /** Text as kept: trimmed, at most n characters, never half an emoji. lines: keeps its line breaks. */
  function text(v, n, lines) {
    var s = typeof v === 'string' || typeof v === 'number' ? String(v) : '';
    s = lines ? s.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').replace(/^(?:[ \t]*\n)+/, '').trimEnd() : s.replace(/\s+/g, ' ').trim();
    if (s.length > n) s = s.slice(0, n).replace(/[\uD800-\uDBFF]$/, '').trimEnd();
    return s;
  }
  function webLink(v) { var s = text(v, 500); return /^https?:\/\/[^\s/]+\.[^\s]+$/i.test(s) ? s : ''; }
  function keyText(v) { var k = chart().parseKey(v); return k ? k.name : ''; }
  function number(v) { var m = /^(?:CCLI)?\D{0,12}(\d{1,10})$/i.exec(text(v, 40)); return m && +m[1] ? m[1] : ''; }
  function byTitle(a, b) { return a.title.localeCompare(b.title) || (a.id < b.id ? -1 : 1); }

  /* ---------- a song, and the pages songs are kept on ---------- */
  /** A song as it may be kept on its page: the limits above, unknown boxes and its id left out (the id is its name on the page). */
  function clean(song) {
    var x = song && typeof song === 'object' ? song : {}, o = { t: text(x.t, 120) };
    var put = function (k, v) { if (v) o[k] = v; };
    put('by', text(x.by, 200)); put('ccli', number(x.ccli)); put('c', text(x.c, 200));
    if (x.pd === true) o.pd = true;
    put('key', keyText(x.key));
    var bpm = Math.round(Number(x.bpm)); if (bpm >= 20 && bpm <= 400) o.bpm = bpm;
    put('time', /^\d{1,2}\/\d{1,2}$/.test(text(x.time, 10)) ? text(x.time, 10) : '');
    put('cp', text(x.cp, MAX_CP, true));
    var list = function (v, most, long) { return (Array.isArray(v) ? v : []).map(function (s) { return text(s, long); }).filter(Boolean).slice(0, most); };
    var seq = list(x.seq, MAX_SEQ, 60), tags = list(x.tags, MAX_TAGS, 40).filter(function (s, i, a) { return a.indexOf(s) === i; });
    if (seq.length) o.seq = seq;
    put('link', webLink(x.link)); put('pdf', webLink(x.pdf));
    if (tags.length) o.tags = tags;
    put('lang', text(x.lang, 10));
    var keys = {}, n = 0;
    Object.keys(x.keys && typeof x.keys === 'object' ? x.keys : {}).forEach(function (id) {
      var k = keyText(x.keys[id]);
      if (k && id && id !== '__proto__' && id.length <= 80 && n < MAX_KEYS) { keys[id] = k; n++; }
    });
    if (n) o.keys = keys;
    return o;
  }

  function pageId(n) { return 'p' + ('000' + n).slice(-4); }
  /** The pages in order, from a list with ids or from { page name: page }. */
  function pageList(pages) {
    var list = Array.isArray(pages) ? pages : Object.keys(pages || {}).map(function (id) { return Object.assign({}, pages[id], { id: id }); });
    return list.filter(function (p) { return p && /^p\d{4}$/.test(p.id); }).sort(function (a, b) { return a.id < b.id ? -1 : 1; });
  }
  function songsOn(page) { return page.s && typeof page.s === 'object' ? page.s : {}; }
  function bytes(o) { return JSON.stringify(o).replace(/[\u0080-\u07FF]/g, 'xx').replace(/[^\u0000-\u007F]/g, 'xxx').length; }
  /** Every song on the pages, each with its id, by title. A song found on two pages is taken from the first. */
  function fromPages(pages) {
    var out = [], seen = {};
    pageList(pages).forEach(function (p) {
      Object.keys(songsOn(p)).forEach(function (id) {
        if (has(seen, id) || !p.s[id] || typeof p.s[id] !== 'object') return;
        seen[id] = 1;
        out.push(Object.assign(clean(p.s[id]), { id: id }));
      });
    });
    return out.sort(function (a, b) { return a.t.localeCompare(b.t) || (a.id < b.id ? -1 : 1); });
  }
  /** The name of the page a song goes on: the one it is on, else the first with room, else the next new page ('p0001' when there are none). */
  function pageFor(pages, id) {
    var list = pageList(pages), on = list.filter(function (p) { return has(songsOn(p), id); })[0];
    if (on) return on.id;
    var room = list.filter(function (p) { return Object.keys(songsOn(p)).length < PAGE_SONGS && bytes(songsOn(p)) < PAGE_BYTES; })[0];
    return room ? room.id : pageId(list.length ? +list[list.length - 1].id.slice(1) + 1 : 1);
  }
  /** The key to offer: this singer's own, else the song's; '' when neither is known. */
  function keyFor(song, personId) { return (song && has(song.keys, personId) && keyText(song.keys[personId])) || keyText(song && song.key); }

  /** Songs by id, from a list or from { id: song }. */
  function index(songs) {
    var by = {};
    (Array.isArray(songs) ? songs : Object.keys(songs || {}).map(function (id) { return Object.assign({}, songs[id], { id: id }); }))
      .forEach(function (s) { if (s && s.id) by[s.id] = s; });
    return by;
  }

  /* ---------- how often a song is sung, and the CCLI report ---------- */
  /** The songs sung at a service: only once its order was sent, never a cancelled one, never an item for the team only. A song that
   *  is there twice (also in two keys) counts once. → [{ id ('' when only a title was typed), title }] */
  function sungAt(service) {
    if (!service || roster().isCancelled(service)) return [];
    var seen = {};
    return orders().forAll(service).filter(function (x) {
      var k = x.song ? 'id ' + x.song : 't ' + x.t.toLowerCase();
      if (x.k !== 'song' || (!x.song && !x.t) || has(seen, k)) return false;
      return (seen[k] = 1);
    }).map(function (x) { return { id: x.song || '', title: x.t }; });
  }
  function dayBefore(day, days) { var d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - days); return d.toISOString().slice(0, 10); }
  /**
   * How often each song was sung, from the services given → { song id: { times (in the 12 months to today), last, first ('yyyy-mm-dd'),
   * fresh: true when first sung in the last 8 weeks } }. A song never sung is not in it. today: 'yyyy-mm-dd'; later services don't count.
   */
  function use(services, today) {
    var out = {}, year = (+today.slice(0, 4) - 1) + today.slice(4), weeks = dayBefore(today, 56);
    (services || []).forEach(function (s) {
      if (!s || !s.date || s.date > today) return;
      sungAt(s).forEach(function (x) {
        if (!x.id) return;
        var u = has(out, x.id) ? out[x.id] : (out[x.id] = { times: 0, last: s.date, first: s.date, fresh: false });
        if (s.date > year) u.times++;
        if (s.date > u.last) u.last = s.date;
        if (s.date < u.first) u.first = s.date;
      });
    });
    Object.keys(out).forEach(function (id) { out[id].fresh = out[id].first > weeks; });
    return out;
  }
  /* ---------- finding a song ---------- */
  /** Small letters without accents or punctuation, so "holy holy" finds "Holy, Holy, Holy". */
  function fold(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\s.,;:!?'’‘"“”()\-–—]+/g, ' ').trim();
  }
  /** What a song is searched by: its title, writers, tags and words (without chords and directions). */
  function haystack(s) { return fold([s.t, s.by || '', (s.tags || []).join(' '), String(s.cp || '').replace(/\{[^}]*\}/g, ' ').replace(/\[[^\]]*\]/g, '')].join(' ')); }
  /** Every word typed is somewhere in it, also as a part of a word. */
  function found(hay, query) { return fold(query).split(' ').every(function (w) { return hay.indexOf(w) >= 0; }); }
  /**
   * What to offer while a song's title is typed in a plan, from 2 letters → { songs: up to 8 of the library (a title that starts with it
   * first, then in the title, then in the writers, tags or words), typed: up to 5 [{ t, key }] titles typed in other plans that are not in the
   * library, the newest first; exact: the library has a song of exactly this title }. except: the service whose plan is being written.
   */
  function find(songs, services, query, except) {
    var q = fold(query), out = { songs: [], typed: [], exact: false }; if (q.length < 2) return out;
    var titles = {}, ids = {};
    (songs || []).forEach(function (s) { titles[fold(s.t)] = 1; ids[s.id] = 1; });
    out.exact = has(titles, q);
    var rank = function (s) { var t = fold(s.t); return t.indexOf(q) === 0 ? 0 : found(t, q) ? 1 : 2; };
    out.songs = (songs || []).filter(function (s) { return found(haystack(s), q); })
      .sort(function (a, b) { return rank(a) - rank(b) || String(a.t || '').localeCompare(String(b.t || '')); }).slice(0, 8);
    var seen = {};
    (services || []).filter(function (s) { return s && s.id !== except; }).sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); }).forEach(function (s) {
      (s.order || []).forEach(function (x) {
        var k = fold(x && x.t);
        if (out.typed.length >= 5 || !x || x.k !== 'song' || !k || has(ids, x.song || '') || has(titles, k) || has(seen, k) || !found(k, q)) return;
        seen[k] = 1; out.typed.push({ t: x.t, key: x.key || '' });
      });
    });
    return out;
  }

  /** The kinds a church ticked, in order: from ['digital', …] or { digital: true, … }. */
  function kindsOf(set) {
    var k = (set && set.kinds) || {};
    return Object.keys(KINDS).filter(function (x) { return Array.isArray(k) ? k.indexOf(x) >= 0 : k[x] === true; });
  }
  /**
   * The CCLI report for services from … to … (both days counted) → {
   *   licence: is a licence number filled in, kinds: ['digital', …],
   *   rows: [{ id, title, ccli, times, digital, print, record (only the ticked ones) }] by title,
   *   missing: the same for songs with no CCLI number (also one typed only as a title, or no longer in the library),
   *   pd: how many public-domain songs were left out,
   *   table: the rows as lists of cells with a heading, for csv() }.
   * Each kind counts the services the song was sung at: the app can't know how many copies were printed or recorded.
   */
  function ccli(services, songs, from, to, set) {
    var by = index(songs), kinds = kindsOf(set), found = {}, pd = 0;
    (services || []).forEach(function (s) {
      if (!s || !s.date || s.date < from || s.date > to) return;
      sungAt(s).forEach(function (x) {
        var song = has(by, x.id) ? by[x.id] : null, title = (song && song.t) || x.title, k = song ? 'id ' + x.id : 't ' + (x.id || title.toLowerCase());
        if (!has(found, k)) found[k] = { id: song ? x.id : '', title: title, ccli: number(song && song.ccli), times: 0, pd: !!(song && song.pd) };
        found[k].times++;
      });
    });
    var all = Object.keys(found).map(function (k) { return found[k]; }).filter(function (r) { if (r.pd) pd++; return !r.pd; }).sort(byTitle);
    all.forEach(function (r) { delete r.pd; kinds.forEach(function (k) { r[k] = r.times; }); });
    var rows = all.filter(function (r) { return r.ccli; });
    return { licence: !!text(set && set.licence, 40), kinds: kinds, rows: rows, missing: all.filter(function (r) { return !r.ccli; }), pd: pd,
      table: [[T('Title'), T('CCLI number')].concat(kinds.map(function (k) { return KINDS[k]; }))]
        .concat(rows.map(function (r) { return [r.title, r.ccli].concat(kinds.map(function (k) { return r[k]; })); })) };
  }
  /** Lists of cells → a CSV file's text. A cell that a spreadsheet would run as a formula is made plain text. */
  function csv(rows) {
    return (rows || []).map(function (r) {
      return r.map(function (v) {
        var s = String(v === null || v === undefined ? '' : v), risky = typeof v !== 'number' && /^[=+\-@\t\r]/.test(s);
        return risky || /[",\n\r]/.test(s) ? '"' + (risky ? "'" : '') + s.replace(/"/g, '""') + '"' : s;
      }).join(',');
    }).join('\r\n');
  }

  /* ---------- a song's sections, and a service's set list ---------- */
  var NAMES = { verse: TX('Verse'), chorus: TX('Chorus'), bridge: TX('Bridge'), tab: TX('Tab') };
  var NUMBERED = { verse: TX('Verse {n}'), chorus: TX('Chorus {n}'), bridge: TX('Bridge {n}'), part: TX('Part {n}') };
  /** A section's name in the reader's language: 'Verse 2' is translated, any other label stays as typed. */
  function sectionName(key) {
    var m = /^(verse|chorus|bridge|tab|part)(?: (\d+))?$/i.exec(key), k = m && m[1].toLowerCase();
    if (m && m[2] && has(NUMBERED, k)) return T(NUMBERED[k], { n: m[2] });
    return m && !m[2] && has(NAMES, k) ? T(NAMES[k]) : key;
  }
  /**
   * A song's sections in the order they stand in its chart, a repeated chorus again → [{ key: what song.seq calls it ('Verse 2', or its
   * own label), name: that in the reader's language, repeat, words: [[line, …], …] }]: its words only, one list for each part between
   * blank lines; [] for tab, or a section with chords only.
   */
  function sections(song) {
    var list = chart().layout(chart().parse((song && song.cp) || '')).sections, count = {}, plain = 0;
    list.forEach(function (s) { if (!s.repeat && s.type) count[s.type] = (count[s.type] || 0) + 1; });
    return list.map(function (s) {
      var own = s.name && s.name !== 'part' ? s.name.charAt(0).toUpperCase() + s.name.slice(1).replace(/_/g, ' ') : '';
      var key = text(s.label, 60) || own || (has(NAMES, s.type) ? NAMES[s.type] + (count[s.type] > 1 && s.type !== 'tab' ? ' ' + s.number : '') : 'Part ' + (++plain));
      var words = [], block = null;
      if (s.type !== 'tab' && s.type !== 'grid') s.lines.forEach(function (l) {
        if (l.type === 'gap') { block = null; return; }
        var line = l.type === 'line' ? text(l.pairs.map(function (p) { return p.words; }).join(''), 1000) : '';
        if (!line) return;
        if (!block) words.push(block = []);
        block.push(line);
      });
      return { key: key, name: sectionName(key), repeat: s.repeat, words: words };
    });
  }
  /** The sections as they are sung: in the song's own order (seq) where it has one that fits its chart, else as they stand. */
  function sung(song) {
    var all = sections(song), by = {};
    all.forEach(function (s) { var k = s.key.toLowerCase(); if (!has(by, k)) by[k] = s; });
    var list = (Array.isArray(song && song.seq) ? song.seq : []).map(function (k) { return String(k).toLowerCase(); }).filter(function (k) { return has(by, k); }).map(function (k) { return by[k]; });
    return list.length ? list : all;
  }
  /**
   * A service's songs for the musicians (a draft's too) → { rows: [{ n, item (its id), song (id), title, key, bpm (0 = not known), time,
   * sections: ['Verse 1', …], found: is it in the library }], table: lists of cells with a heading, for csv(), text: to read or print }.
   */
  function setList(service, songs) {
    var by = index(songs), order = orders().clean(service && service.order);
    var rows = order.filter(function (x) { return x.k === 'song'; }).map(function (x, i) {
      var s = has(by, x.song) ? by[x.song] : null;
      return { n: i + 1, item: x.id, song: x.song || '', title: (s && s.t) || orders().label(x, [x]), key: x.key || (s && s.key) || '', bpm: (s && s.bpm) || 0,
        time: (s && s.time) || '', sections: s ? sung(s).map(function (z) { return z.name; }) : [], found: !!s };
    });
    return { rows: rows,
      table: [['', T('Title'), T('Musical key'), T('Tempo'), T('Time signature'), T('Sections')]].concat(rows.map(function (r) { return [r.n, r.title, r.key, r.bpm || '', r.time, r.sections.join(', ')]; })),
      text: rows.map(function (r) {
        return r.n + '. ' + [r.title, r.key, r.bpm ? T('{n} bpm', { n: r.bpm }) : '', r.time].filter(Boolean).join(' – ') + (r.sections.length ? '\n   ' + r.sections.join(', ') : '');
      }).join('\n') };
  }

  /* ---------- slides ---------- */
  function dayText(date) {
    var p = /^(\d{4})-(\d\d)-(\d\d)$/.exec(String(date || '')); if (!p) return '';
    var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    if (typeof I18n !== 'undefined' && I18n.mon) { MON = I18n.mon(); DOW = I18n.dow(); }
    return DOW[new Date(date + 'T12:00:00Z').getUTCDay()] + ' ' + +p[3] + ' ' + MON[+p[2] - 1] + ' ' + p[1];
  }
  /** Lines cut into slides of at most 6, as even as can be: 9 → 5 and 4. */
  function split(lines) {
    var parts = Math.ceil(lines.length / SLIDE_LINES), out = [], at = 0;
    for (var i = 0; i < parts; i++) { var n = Math.ceil((lines.length - at) / (parts - i)); out.push(lines.slice(at, at + n)); at += n; }
    return out;
  }
  /**
   * The slides of a service, as data: [{ kind, item (the order item's id; '' for the first), title, lines: ['…'], foot: ['…'], why }]
   *   'title': the service's name, its day and time.
   *   'song':  a song's first slide: title; lines = writers; foot = copyright line, "CCLI Song # …", "CCLI Licence # …".
   *            why = '' or why no words follow: 'no-licence', 'no-words', 'not-found' (not in the library).
   *   'words': one section of it, at most 6 lines a slide.   'bible': title = the reference, lines = the translation's name.
   *   'item':  anything else, by its title.
   * [] for a draft or a cancelled service. Never a note, never an item for the team only. Without a licence number (set.licence) only
   * public-domain words are shown. set = settings.ccli; settings = the church's settings (for the Bible translation).
   */
  function slides(service, songs, set, settings) {
    var O = orders(), by = index(songs), licence = text(set && set.licence, 40);
    if (!service || roster().isCancelled(service) || O.state(service) !== 'ready') return [];
    var out = [], add = function (kind, item, title, lines, foot, why) { out.push({ kind: kind, item: item, title: title, lines: lines || [], foot: foot || [], why: why || '' }); };
    add('title', '', text(service.name, 120), [dayText(service.date), text(service.time, 5)].filter(Boolean));
    O.forAll(service).forEach(function (x) {
      var name = O.label(x, [x]);
      if ((x.k === 'reading' || x.k === 'sermon') && x.ref) return add('bible', x.id, x.ref, [O.bibleFor(service, settings).name]);
      if (x.k !== 'song') return add('item', x.id, name);
      var s = has(by, x.song) ? by[x.song] : null;
      if (!s) return add('song', x.id, name, [], [], 'not-found');
      var parts = [], num = number(s.ccli);
      sung(s).forEach(function (z) { z.words.forEach(function (block) { parts = parts.concat(split(block)); }); });
      var why = !s.pd && !licence ? 'no-licence' : parts.length ? '' : 'no-words';
      add('song', x.id, s.t || name, s.by ? [s.by] : [], [s.c || (s.pd ? T('Public domain') : ''), num ? 'CCLI Song # ' + num : '', licence && !s.pd ? 'CCLI Licence # ' + licence : ''].filter(Boolean), why);
      if (why !== 'no-licence') parts.forEach(function (p) { add('words', x.id, '', p); });
    });
    return out;
  }

  /* ---------- a song from a file ---------- */
  var HEADING = /^[\[(]?\s*(verse|vers|strofe|chorus|refrain|refrein|koor|bridge|brug|pre-?\s?chorus|post-?\s?chorus|intro|outro|interlude|instrumental|ending|tag|coda|vamp|turnaround|misc)(\s*\d+[a-z]?)?(?:\s*\(?(?:x\s?\d+|\d+\s?x)\)?)?\s*[\])]?\s*:?$/i;
  var KIND = { verse: 'verse', vers: 'verse', strofe: 'verse', chorus: 'chorus', refrain: 'chorus', refrein: 'chorus', koor: 'chorus', bridge: 'bridge', brug: 'bridge' };
  // The lines a downloaded song ends with (SongSelect's), which are not words to sing
  var F_SONG = /^CCLI[\s-]*(?:song)?\s*(?:#|no\.?|number|:)*\s*:?\s*(\d{3,10})$/i;
  var F_LICENCE = /^CCLI[\s-]*licen[cs]e\b.*$/i;
  var F_COPY = /^(?:©|\(c\)\s*(?:copyright\s*)?\d{4}|copyright\s*(?:©|\(c\)|:|\d{4})).*$/i;
  var F_TERMS = /^(?:for use solely (?:with|in accordance).*|.*songselect.{0,3}\s*terms of use.*|all rights reserved\.?|(?:https?:\/\/)?(?:www\.)?ccli\.com\S*|note: reproduction of this .*)$/i;
  var CAPO = /^\(?capo\s*[:=]?\s*(?:on\s*|fret\s*)*(\d{1,2})(?:st|nd|rd|th)?(?:\s*fret)?\)?\.?$/i;
  function directive(s) { var m = /^\{\s*([^\s:{}]+)\s*:?\s*([^{}]*)\}$/.exec(s); return m ? { name: m[1].toLowerCase(), value: m[2].trim() } : null; }
  function heading(s) { var m = HEADING.exec(s); return m ? { type: KIND[m[1].toLowerCase()] || 'part', label: s.replace(/^[\[(]\s*/, '').replace(/\s*:?$/, '').replace(/\s*[\])]$/, function (x) { return /[\[(]/.test(s.slice(1)) ? x : ''; }).trim() } : null; }
  /** Two or more chords and nothing else: chords written above the words instead of inside them. */
  function chordLine(s) { var w = s.split(/\s+/).filter(function (x) { return !/^[|\/\-%.]+$/.test(x); }); return w.length > 1 && w.every(function (x) { return !!chart().parseChord(x); }); }
  function hasChords(parsed) { return parsed.sections.some(function (s) { return s.lines.some(function (l) { return l.kind === 'line' && l.pairs.some(function (p) { return p.chord; }); }); }); }

  /** The first few different chords of a chart, to show beside a choice: 'G C D'. */
  function someChords(parsed) {
    var out = [];
    parsed.sections.forEach(function (s) { s.lines.forEach(function (l) { (l.pairs || []).forEach(function (p) { if (p.chord && out.length < 5 && out.indexOf(p.chord) < 0) out.push(p.chord); }); }); });
    return out.join(' ');
  }
  /** The chart with every chord moved up by its capo, so it holds the chords that sound. A key that already names the sounding key stays. */
  function raised(parsed) {
    var C = chart(), named = C.parseKey(parsed.key), home = C.keyOf(Object.assign({}, parsed, { key: '' })), base = parsed;
    var sounds = named && home && named.minor === home.minor && (home.pc + parsed.capo) % 12 === named.pc;
    if (sounds) base = Object.assign({}, parsed, { key: home.name });
    var out = C.transpose(base, parsed.capo);
    if (sounds) out.key = named.name;
    else if (!named) out.key = parsed.key;   // it named no key: don't write in a guessed one
    return out;
  }
  /**
   * Must someone say what the capo in this chart means? null when it has none (or no chords), else
   * { capo: 2, choices: [{ answer: 'shapes', key, chords }, { answer: 'sounding', key, chords }] }: key ('' = not known) and the first
   * few chords ('A D E') the song would then be kept with. For an imported file, and for a chart typed or pasted with a {capo}.
   */
  function capoAsk(cp) {
    var p = chart().parse(cp);
    if (!(p.capo > 0) || !hasChords(p)) return null;
    var up = raised(p);
    return { capo: p.capo, choices: [{ answer: 'shapes', key: keyText(up.key), chords: someChords(up) }, { answer: 'sounding', key: keyText(p.key), chords: someChords(p) }] };
  }
  /**
   * The answer applied to what importText gave → the same shape, with ask: null. 'shapes': the file holds the shapes to play, so every
   * chord moves up by the capo; 'sounding': it holds the chords that sound, so nothing changes. Any other answer: it still asks.
   */
  function capoAnswer(result, answer) {
    if (!result || !result.ask || (answer !== 'shapes' && answer !== 'sounding')) return result;
    if (answer === 'sounding') return Object.assign({}, result, { ask: null });
    var C = chart(), up = raised(C.parse(result.song.cp)), cp = C.toChordPro(up), problems = result.problems.filter(function (x) { return x.code !== 'no-key'; }).concat(noKey(up));
    if (up.sections.some(function (s) { return s.type === 'tab'; })) problems.push({ line: 0, code: 'capo-tab', text: T('The tab was not changed: tab cannot be moved to another key.') });
    if (cp.trimEnd().length > MAX_CP && !problems.some(function (x) { return x.code === 'long'; })) problems.push(tooLong());
    return { song: clean(Object.assign({}, result.song, { cp: cp, key: up.key })), problems: problems, ask: null };
  }
  /** A chart that names no key: say so, with the key it seems to be in. [] when it does name one, or has no chords. */
  function noKey(parsed) {
    var C = chart(), home = !C.parseKey(parsed.key) && hasChords(parsed) ? C.keyOf(Object.assign({}, parsed, { key: '' })) : null;
    return home ? [{ line: 0, code: 'no-key', text: T('The file does not say which key the song is in. It looks like {key}.', { key: home.name }) }] : [];
  }
  function tooLong() { return { line: 0, code: 'long', text: T('This song is too long: the end of it is left out.') }; }

  /**
   * A song from a file's text (ChordPro, or words only) → {
   *   song: as clean() gives it (no id yet), or null when there is no song in it,
   *   problems: [{ line: 1… (0 = the whole file), code, text }] to look at before saving; the ones the chart engine finds are English,
   *   ask: null, or what the capo means (capoAsk): show it, and pass the answer to capoAnswer before saving }.
   * The file's own text is kept in song.cp, except: SongSelect's last lines (song number, copyright; the licence number of whoever
   * downloaded it is dropped), and headings such as "Verse 1", which become ChordPro sections.
   */
  function importText(input, fileName) {
    var C = chart(), src = typeof input === 'string' && input.trim() ? input.replace(/^\uFEFF/, '') : '';
    var stop = function (code) { return { song: null, problems: [{ line: 1, code: code, text: T(C.PROBLEMS[code]) }], ask: null }; };
    if (/\u0000/.test(src) || /^\s*(?:\{\\rtf|%PDF|PK\u0003|<\?xml|<!doctype|<html)/i.test(src)) return stop('not-text');
    if (!src) return stop('empty');
    var problems = [], add = function (line, code, words) { problems.push({ line: line, code: code, text: words }); };
    var rows = src.split(/\r\n|\r|\n/).map(function (s, i) { return { s: s.trimEnd(), n: i + 1 }; });
    var foot = { ccli: '', c: [], by: '' };

    // 1. The last lines of a downloaded song. The line just above them, alone in its paragraph, is who wrote it
    var isFoot = function (s) {
      var d = directive(s), v = d && /^(c|comment|ci|comment_italic|cb|comment_box|footer)$/.test(d.name) ? d.value : d ? '' : s, m;
      if (!v) return false;
      if ((m = F_SONG.exec(v))) { foot.ccli = foot.ccli || m[1]; return true; }
      if (F_LICENCE.test(v) || F_TERMS.test(v)) return true;
      if (F_COPY.test(v)) { foot.c.push(v.replace(/\s*all rights reserved\.?.*$/i, '').trim()); return true; }
      return false;
    };
    rows.forEach(function (r) { r.foot = isFoot(r.s.trim()); });
    var chords = hasChords(C.parse(src)), given = C.parse(rows.filter(function (r) { return !r.foot; }).map(function (r) { return r.s; }).join('\n'));
    var writers = [given.composer, given.lyricist].filter(function (x, i, a) { return x && a.indexOf(x) === i; }).join('; ') || given.artist;
    rows.forEach(function (r, i) {
      var up = rows[i - 1], above = rows[i - 2];
      if (!r.foot || !up || up.foot || !up.s.trim() || (above && above.s.trim()) || i < 2) return;
      var s = up.s.trim();
      if (/[\[\]{}]/.test(s) || heading(s) || (writers && s !== writers)) return;
      foot.by = foot.by || s.replace(/^(?:words|music|lyrics|text)(?:\s*(?:and|&)\s*(?:music|words))?\s*(?:by\b|:)\s*/i, '').replace(/\s*\|\s*/g, ', '); up.foot = true;
    });
    rows = rows.filter(function (r) { return !r.foot; });
    // "Capo 2" as a comment or a line of its own, or {capo: 2nd fret}, is a capo too
    if (given.capo === null) rows.some(function (r) {
      var d = directive(r.s.trim()), m = CAPO.exec(!d ? r.s.trim() : d.name === 'capo' ? 'capo ' + d.value : /^(c|comment|ci|comment_italic|cb|comment_box)$/.test(d.name) ? d.value : '');
      if (m && +m[1] < 12) r.s = '{capo: ' + +m[1] + '}';
      return !!m;
    });

    // 2. The title: the file's own, else the first line of a file without chords (or a first line that stands alone), else the file's name
    var title = given.title, at = -1;
    if (!title) {
      for (var i = 0; i < rows.length; i++) if (rows[i].s.trim() && !/^[{#]/.test(rows[i].s.trim())) { at = i; break; }
      var first = at >= 0 ? rows[at].s.trim() : '', alone = at >= 0 && (!rows[at + 1] || !rows[at + 1].s.trim() || !!heading(rows[at + 1].s.trim()));
      var name = text(String(fileName || '').replace(/^.*[\\/]/, '').replace(/\.[a-z0-9]{1,8}$/i, '').replace(/_+/g, ' '), 120);
      if (first && !heading(first) && !/[\[\]]/.test(first) && !chordLine(first) && (alone || !chords)) {
        title = text(first.replace(/[{}]/g, ''), 120);
        if (alone) rows.splice(at, 1);
        else add(rows[at].n, 'title-line', T('The first line is used as the title. It is still in the words too.'));
      } else if (name) { title = name.replace(/[{}]/g, ''); add(1, 'title-file', T('The song has no title in it, so the file’s name is used.')); }
      if (title) rows = [{ s: '{title: ' + title + '}', n: 1 }].concat(rows[0] && rows[0].s.trim() ? [{ s: '', n: 1 }] : [], rows);
    }

    // 3. Headings ("Verse 1", "[Chorus]", {comment: Bridge}) become sections; one with nothing under it repeats the chorus, or stays a comment
    var out = [], open = '', fresh = false, marked = false, chorus = false;   // open: the section a heading started; fresh: it has no line yet; marked: inside the file's own section
    var STARTS = /^(start_of_|so[vcbtg]$|chorus$)/, close = function (n) { if (open) out.push({ s: '{end_of_' + open + '}', n: n }); open = ''; };
    rows.forEach(function (r, i) {
      var s = r.s.trim(), d = directive(s), h = marked ? null : !d ? heading(s) : /^(c|comment|ci|comment_italic|cb|comment_box)$/.test(d.name) ? heading(d.value) : null;
      if (h) {
        close(r.n);
        for (var j = i + 1; j < rows.length && !rows[j].s.trim(); j++);
        var next = rows[j] ? rows[j].s.trim() : '', nd = directive(next), own = !!nd && STARTS.test(nd.name);
        if (next && !own && !heading(nd ? nd.value : next)) {
          open = h.type; fresh = true; chorus = chorus || open === 'chorus';
          out.push({ s: '{start_of_' + open + ': ' + h.label + '}', n: r.n });
        } else if (h.type === 'chorus' && chorus && !own) out.push({ s: '{chorus: ' + h.label + '}', n: r.n });
        else out.push(d ? r : { s: '{comment: ' + h.label + '}', n: r.n });
        return;
      }
      if (d && STARTS.test(d.name)) { close(r.n); marked = d.name !== 'chorus'; chorus = chorus || /^(soc|start_of_chorus)$/.test(d.name); }
      if (d && /^(end_of_|eo[vcbtg]$)/.test(d.name)) marked = false;
      if (open && !s) { if (fresh) return; close(r.n); }   // a blank line ends the section, unless it stands right under the heading
      fresh = false;
      out.push(r);
    });
    close(rows.length ? rows[rows.length - 1].n : 1);
    while (out.length && !out[out.length - 1].s.trim()) out.pop();

    var cp = out.map(function (r) { return r.s; }).join('\n'), p = C.parse(cp);
    p.problems.forEach(function (x) { var r = out[x.line - 1]; add(r ? r.n : 1, x.code, T(x.text)); });
    if (/\uFFFD/.test(cp)) add(out.filter(function (r) { return /\uFFFD/.test(r.s); })[0].n, 'letters', T('Some letters in this file could not be read. Check the words.'));
    var above = out.filter(function (r) { return chordLine(r.s.trim()); })[0];
    if (above) add(above.n, 'chords-above', T('The chords stand on lines of their own here, so they are read as words. Put each one inside the words, in square brackets, like [G].'));
    problems = problems.concat(noKey(p));
    if (cp.length > MAX_CP) problems.push(tooLong());
    var copy = [p.copyright].concat(foot.c).filter(function (x, i, a) { return x && a.indexOf(x) === i; }).join('; ');
    var tempo = /\d{2,3}/.exec(p.tempo);
    var song = clean({ t: title, by: writers || foot.by, ccli: p.ccli || foot.ccli, c: copy, pd: /public domain/i.test(copy), key: p.key, bpm: tempo ? +tempo[0] : 0, time: p.time, cp: cp });
    problems.sort(function (a, b) { return a.line - b.line; });
    return { song: song, problems: problems, ask: capoAsk(song.cp || '') };
  }

  return { KINDS: KINDS, PAGE_SONGS: PAGE_SONGS, PAGE_MOST: PAGE_MOST, MAX_CP: MAX_CP, clean: clean, fromPages: fromPages, pageFor: pageFor, keyFor: keyFor,
    fold: fold, haystack: haystack, found: found, find: find, use: use, ccli: ccli, csv: csv, sections: sections, setList: setList, slides: slides, importText: importText, capoAsk: capoAsk, capoAnswer: capoAnswer };
})();
if (typeof module !== 'undefined') module.exports = Songs;
