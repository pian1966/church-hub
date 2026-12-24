/*
 * Church & Trellis – chord charts in ChordPro (docs/ROADMAP.md, "Song library and ChordPro"). The code that reads, transposes and
 * lays out a chart. Pure: no page, no Store, no network. No screen uses it yet. Tested: tests/chordpro.test.js.
 *
 * ChordPro is plain text: the chords sit in square brackets inside the words, and lines in curly brackets say what things are:
 *   {title: …} {key: G} {start_of_chorus} … {end_of_chorus}   and the short forms {t: …} {soc} {eoc}
 *
 * !! EVERY TEXT IN A RESULT IS PLAIN TEXT, exactly as typed in the file. A screen must escape it before putting it on the page.
 *
 * A song (from parse):
 *   { title, subtitle, artist, composer, lyricist, album, year, duration, copyright, ccli, key, tempo, time: '' when not given,
 *     capo: 0–11 or null, extra: [header lines kept for writing back], sections: [ section ], problems: [ problem ] }
 *   section = { type: '' (no heading) | 'verse' | 'chorus' | 'bridge' | 'tab' | 'grid' | 'part', name (only for 'part'),
 *     label: 'Verse 1' or '', marked: true when the file has {start_of_…}, repeat: true for {chorus} (no lines of its own), lines }
 *   line = { kind: 'line', pairs: [{ chord, words }] }  (a pair may have note: an annotation [*softly], then chord is '')
 *        | { kind: 'comment', text, style: '' | 'italic' | 'box' } | { kind: 'tab' | 'grid' | 'raw', text }
 *        | { kind: 'key', value } (the key changes here) | { kind: 'blank' } | { kind: 'directive', name, value } | { kind: 'source', text }
 *   problem = { line: 1…, code, text } – plain English, one per thing that looks wrong. A broken file is read as far as it can be;
 *   nothing here throws. The words of the problems are not translated: the screen that shows them does that, by `code`.
 *
 * The chords in the file are taken to be the ones that SOUND. {capo: n} is kept as written and changes nothing by itself.
 */
var ChordPro = (function () {
  'use strict';
  var LETTERS = 'CDEFGAB', LETTER_PC = [0, 2, 4, 5, 7, 9, 11];
  // The usual name of each key, C upwards
  var MAJOR_KEYS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  var MINOR_KEYS = ['Cm', 'C#m', 'Dm', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'G#m', 'Am', 'Bbm', 'Bm'];
  var SHARPS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'], FLATS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
  var EASY = ['C', 'D', 'E', 'G', 'A', 'Am', 'Dm', 'Em'];   // keys with open guitar shapes
  var MAX_CHORD = 40;

  var PROBLEMS = {
    'empty': 'The file is empty.',
    'not-text': 'This does not look like a text file.',
    'no-title': 'The song has no title. Add a line like {title: …}.',
    'second-title': 'There is a second title. Only the first one is used.',
    'second-song': 'A second song starts here. Put each song in its own file.',
    'brace': 'A line in curly brackets is not closed, or has words after it.',
    'bracket': 'A square bracket [ or ] has no partner.',
    'not-chord': 'This looks like a chord but is not one, so it will not change key.',
    'unclosed': 'This section is started but never ended.',
    'stray-end': 'This ends a section that was not started.',
    'no-chorus': 'The chorus is to be repeated here, but there is no chorus before this.',
    'capo': 'The capo must be a number from 0 to 11.',
    'tempo': 'The tempo should be a number.',
    'key': 'This is not a key. Use a letter like G, Bb or F#m.'
  };

  // Directive name → field
  var META = { title: 'title', t: 'title', subtitle: 'subtitle', st: 'subtitle', su: 'subtitle', artist: 'artist', composer: 'composer',
    lyricist: 'lyricist', album: 'album', year: 'year', duration: 'duration', copyright: 'copyright', footer: 'copyright',
    ccli: 'ccli', ccli_number: 'ccli', ccli_song_number: 'ccli', key: 'key', capo: 'capo', tempo: 'tempo', time: 'time' };
  var SEVERAL = ['subtitle', 'artist', 'composer', 'lyricist', 'copyright'];   // may be given more than once
  var FIELDS = ['title', 'subtitle', 'artist', 'composer', 'lyricist', 'album', 'year', 'duration', 'copyright', 'ccli', 'key', 'capo', 'tempo', 'time'];
  var SHORT_SECTION = { sov: 'start_of_verse', eov: 'end_of_verse', soc: 'start_of_chorus', eoc: 'end_of_chorus',
    sob: 'start_of_bridge', eob: 'end_of_bridge', sot: 'start_of_tab', eot: 'end_of_tab', sog: 'start_of_grid', eog: 'end_of_grid' };
  var COMMENTS = { comment: '', c: '', highlight: '', comment_italic: 'italic', ci: 'italic', comment_box: 'box', cb: 'box' };
  var RAW = { tab: 'tab', grid: 'grid', abc: 'raw', ly: 'raw', svg: 'raw', textblock: 'raw' };   // sections whose lines are kept as they are

  function copy(o) { return JSON.parse(JSON.stringify(o)); }
  function own(map, k) { return Object.prototype.hasOwnProperty.call(map, k); }   // a file may name a section anything
  function mod(n, m) { return ((n % m) + m) % m; }

  /* ---------- notes, chords and keys ---------- */

  /** 'Bb' → { letter: 6, pc: 10 }, or null. */
  function note(s) {
    var m = /^([A-G])([#b♯♭]?)$/.exec(String(s));
    if (!m) return null;
    var letter = LETTERS.indexOf(m[1]);
    return { letter: letter, pc: mod(LETTER_PC[letter] + (m[2] === '#' || m[2] === '♯' ? 1 : m[2] ? -1 : 0), 12) };
  }
  /** The name of a pitch on a given letter – never E#, B#, Cb, Fb or a double sharp or flat. */
  function spell(letter, pc) {
    var d = mod(pc - LETTER_PC[letter] + 6, 12) - 6, name = LETTERS[letter] + (d === 1 ? '#' : d === -1 ? 'b' : '');
    if (Math.abs(d) <= 1 && !/^(E#|B#|Cb|Fb)$/.test(name)) return name;
    return (d > 0 ? SHARPS : FLATS)[pc];
  }

  // What may follow a chord's root: m, maj, dim, sus, add, numbers, #5 b9, (…), 6/9
  var QUALITY = '(?:maj|Maj|MAJ|ma|M|min|mi|m|dim|aug|°|º|ø|o|Δ|\\+|-)?';
  var ADD = '(?:sus(?:2|4|9)?|add[#b♯♭]?\\d{1,2}|no[35]|omit[35]|maj\\d{0,2}|Maj\\d{0,2}|M\\d{1,2}|alt|[#b♯♭+\\-]\\d{1,2}|/(?:2|4|6|9|11|13))';
  var SUFFIX = QUALITY + '(?:(?:13|11|2|4|5|6|7|9)(?!\\d))?(?:' + ADD + '|\\((?:' + ADD + '|\\d{1,2})(?:,\\s?(?:' + ADD + '|\\d{1,2}))*\\))*';
  var CHORD = new RegExp('^([A-G][#b♯♭]?)(' + SUFFIX + ')(?:/([A-G][#b♯♭]?))?$');
  var NO_CHORD = /^N\.?C\.?$/i;
  var BAR = /^(\|+:?|:\|+\]?|-+|\/+|\.+|%|:|x\d+|\d+x)$/;   // what may stand between chords in one bracket: [| G | C |]

  /** 'D/F#' → { root: 'D', suffix: '', bass: 'F#', minor: false }, or null when it is not a chord. 'N.C.' is one, with no root. */
  function parseChord(s) {
    s = String(s === undefined || s === null ? '' : s).trim();
    if (s.length > MAX_CHORD) return null;
    if (NO_CHORD.test(s)) return { root: '', suffix: s, bass: '', minor: false };
    var bass = /^\/([A-G][#b♯♭]?)$/.exec(s);
    if (bass) return { root: '', suffix: '', bass: bass[1], minor: false };
    var m = CHORD.exec(s);
    return m ? { root: m[1], suffix: m[2], bass: m[3] || '', minor: /^(m(?!a)|-(?!\d))/.test(m[2]) } : null;
  }
  /** One piece of a chord bracket, perhaps in round brackets: { before, chord, after } or null. */
  function piece(tok) {
    var p = parseChord(tok);
    if (p) return { before: '', chord: p, after: '' };
    var m = /^(\(?)(.*?)(\)?)$/.exec(tok);
    p = (m[1] || m[3]) && parseChord(m[2]);
    return p ? { before: m[1], chord: p, after: m[3] } : null;
  }
  function tokens(s) { return String(s).split(/(\s+|\|+)/); }
  /** Is all of this chords (one, or a few with bar lines)? */
  function isChords(s) {
    if (s.length > 200) return false;
    if (piece(s)) return true;
    var list = tokens(s).filter(function (t) { return t.trim() && !BAR.test(t); });
    return list.length > 0 && list.every(function (t) { return !!piece(t); });
  }
  /** Every chord in a chord string (or a grid line) through fn(parsed chord) → text; everything else stays. */
  function mapChords(s, fn) {
    var one = piece(s);
    if (one) return one.before + fn(one.chord) + one.after;
    return tokens(s).map(function (t) { var p = piece(t); return p ? p.before + fn(p.chord) + p.after : t; }).join('');
  }

  /** 'Bb', 'F#m', 'G major', 'A minor' → { name (tidied), letter, pc, minor }, or null. */
  function parseKey(s) {
    var m = /^\s*([A-G][#b♯♭]?)\s*(m|min|minor|Minor|-|maj|major|Major|M)?\s*$/.exec(String(s === undefined || s === null ? '' : s));
    if (!m) return null;
    var n = note(m[1]), minor = /^(m|min|minor|Minor|-)$/.test(m[2] || '');
    return { name: m[1].replace('♯', '#').replace('♭', 'b') + (minor ? 'm' : ''), letter: n.letter, pc: n.pc, minor: minor };
  }
  /** The twelve keys to choose from, in their usual spelling. */
  function keys(minor) { return (minor ? MINOR_KEYS : MAJOR_KEYS).slice(); }
  function keyName(pc, minor) { return (minor ? MINOR_KEYS : MAJOR_KEYS)[mod(pc, 12)]; }

  /** The notes that belong to a key, as { pc: name }. */
  function scale(k) {
    var out = {};
    (k.minor ? [0, 2, 3, 5, 7, 8, 10] : LETTER_PC).forEach(function (step, i) { var pc = mod(k.pc + step, 12); out[pc] = spell(mod(k.letter + i, 7), pc); });
    return out;
  }
  /** A function that moves a note name from one key to another. */
  function mover(from, to) {
    var letters = to.letter - from.letter, semis = to.pc - from.pc, own = scale(to);
    return function (name) {
      var n = note(name), pc = mod(n.pc + semis, 12);
      return own[pc] || spell(mod(n.letter + letters, 7), pc);
    };
  }
  function chordText(p, move) {
    if (!p.root && !p.bass) return p.suffix;   // N.C.
    return (p.root ? move(p.root) : '') + p.suffix + (p.bass ? '/' + move(p.bass) : '');
  }

  /* ---------- reading ---------- */

  function emptySong() {
    var s = {};
    FIELDS.forEach(function (f) { s[f] = f === 'capo' ? null : ''; });
    s.extra = []; s.sections = []; s.problems = [];
    return s;
  }
  function problem(list, line, code) { list.push({ line: line, code: code, text: PROBLEMS[code] }); }

  /** One line of words and chords → pairs. */
  function pairs(text, n, problems) {
    var out = [], cur = { chord: '', words: '' }, last = 0, loose = false, re = /\[([^\[\]]*)\]/g, m;
    function push() { if (cur.chord || cur.words || cur.note !== undefined) out.push(cur); }
    function words(w) { if (/[\[\]]/.test(w)) loose = true; cur.words += w; }
    while ((m = re.exec(text))) {
      var inside = m[1].trim(), isNote = inside.length > 1 && inside[0] === '*';
      words(text.slice(last, m.index));
      last = re.lastIndex;
      if (isNote) { push(); cur = { chord: '', words: '', note: inside.slice(1).trim() }; }
      else if (inside && isChords(inside)) { push(); cur = { chord: inside, words: '' }; }
      else {
        cur.words += m[0];
        if (/^[A-H]\S{0,9}$/.test(inside) && /[0-9#\/]/.test(inside)) problem(problems, n, 'not-chord');
      }
    }
    words(text.slice(last));
    push();
    if (loose) problem(problems, n, 'bracket');
    return out;
  }
  /** What is inside { }: name (small letters) and value. */
  function directive(body) {
    var m = /^\s*([^\s:{}]+)\s*(?::|\s)?([\s\S]*)$/.exec(body);
    return m ? { name: m[1].toLowerCase(), value: m[2].trim() } : { name: '', value: '' };
  }
  function label(value) {
    var m = /^label\s*=\s*"([^"]*)"$|^label\s*=\s*'([^']*)'$/.exec(value);
    return m ? (m[1] !== undefined ? m[1] : m[2]) : value;
  }

  /** ChordPro text → a song (see the top of this file). Never throws. */
  function parse(text) {
    var song = emptySong(), problems = song.problems;
    var src = String(text === undefined || text === null ? '' : text).replace(/^\uFEFF/, '');
    if (src.indexOf('\u0000') >= 0) { problem(problems, 1, 'not-text'); return song; }
    if (!src.trim()) { problem(problems, 1, 'empty'); return song; }
    var open = null, openAt = 0, plain = null, body = false;   // open: the marked section; body: words or chords have been seen
    function current() {
      if (open) return open;
      if (!plain) { plain = { type: '', label: '', marked: false, lines: [] }; song.sections.push(plain); }
      return plain;
    }
    function keep(entry) {   // a line nobody sees: in the header, or where it stood
      if (open || plain || song.sections.length) current().lines.push(entry);
      else song.extra.push(entry);
    }
    function close() { open = null; plain = null; }

    function meta(field, value, name, n) {
      if (!value) return keep({ kind: 'directive', name: name, value: value });
      if (field === 'capo') {
        var c = /^\d{1,2}$/.test(value) ? +value : -1;
        if (c < 0 || c > 11) { problem(problems, n, 'capo'); return keep({ kind: 'directive', name: name, value: value }); }
        song.capo = c; return;
      }
      if (field === 'key') {
        if (!parseKey(value)) problem(problems, n, 'key');
        if (body && song.key) return current().lines.push({ kind: 'key', value: value });
      }
      if (field === 'tempo' && !/^\D{0,3}\d{2,3}/.test(value)) problem(problems, n, 'tempo');
      if (field === 'title' && song.title) { problem(problems, n, 'second-title'); return keep({ kind: 'directive', name: name, value: value }); }
      song[field] = song[field] && SEVERAL.indexOf(field) >= 0 ? song[field] + '; ' + value : value;
    }

    function handle(d, n) {
      var name = own(SHORT_SECTION, d.name) ? SHORT_SECTION[d.name] : d.name, m = /^(start|end)_of_([a-z0-9_]+)$/.exec(name);
      if (m && m[1] === 'start') {
        if (open) problem(problems, openAt, 'unclosed');
        var type = m[2], known = ['verse', 'chorus', 'bridge', 'tab', 'grid'].indexOf(type) >= 0;
        close();
        open = { type: known ? type : 'part', label: label(d.value), marked: true, lines: [] };
        if (!known) open.name = type;
        openAt = n;
        return song.sections.push(open);
      }
      if (m) {
        if (!open || (open.name || open.type) !== m[2]) return problem(problems, n, 'stray-end');
        return close();
      }
      if (name === 'chorus') {
        if (open) { problem(problems, openAt, 'unclosed'); close(); }
        if (!song.sections.some(function (s) { return s.type === 'chorus' && !s.repeat; })) problem(problems, n, 'no-chorus');
        close();
        return song.sections.push({ type: 'chorus', label: label(d.value), marked: true, repeat: true, lines: [] });
      }
      if (own(COMMENTS, name)) return current().lines.push({ kind: 'comment', text: d.value, style: COMMENTS[name] });
      if (name === 'meta') {
        var mm = /^(\S+?)(?:\s*[:=]\s*|\s+)([\s\S]*)$/.exec(d.value), f = mm && mm[1].toLowerCase();
        if (f && own(META, f)) return meta(META[f], mm[2].trim(), f, n);
      }
      if (own(META, name)) return meta(META[name], d.value, name, n);
      if ((name === 'new_song' || name === 'ns') && body) problem(problems, n, 'second-song');
      keep({ kind: 'directive', name: d.name, value: d.value });
    }

    var lines = src.split(/\r\n|\r|\n/);
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].trimEnd(), t = line.trim(), n = i + 1;
      var env = open && (open.name || open.type), raw = open && own(RAW, env) ? RAW[env] : '';
      var d = null;
      if (t[0] === '{') {
        if (t[t.length - 1] === '}') d = directive(t.slice(1, -1));
        else if (t.indexOf('}') < 0) { problem(problems, n, 'brace'); d = directive(t.slice(1)); }
        else problem(problems, n, 'brace');   // words after it: read as words
        if (d && !d.name) d = null;
      }
      if (raw) {   // tab and grid lines are kept as they are; only the start or end of a section is read
        if (d && /^((start|end)_of_[a-z0-9_]+|[se]o[vcbtg])$/.test(d.name)) handle(d, n);
        else { open.lines.push({ kind: raw, text: line }); if (t) body = true; }
        continue;
      }
      if (d) { handle(d, n); continue; }
      if (!t) {
        if (open) open.lines.push({ kind: 'blank' });
        else plain = null;
        continue;
      }
      if (t[0] === '#') { keep({ kind: 'source', text: t }); continue; }
      current().lines.push({ kind: 'line', pairs: pairs(line, n, problems) });
      body = true;
    }
    if (open) problem(problems, openAt, 'unclosed');
    if (!song.title) problem(problems, 1, 'no-title');
    problems.sort(function (a, b) { return a.line - b.line; });
    return song;
  }

  /* ---------- transposing, capo and numbers ---------- */

  /** The song's key; when it has none, guessed from its last chord (songs usually end at home). { name, …, guessed } or null. */
  function keyOf(song) {
    var k = parseKey(song && song.key);
    if (k) { k.guessed = !!song.keyGuessed; return k; }
    var found = null;
    ((song && song.sections) || []).forEach(function (s) {
      s.lines.forEach(function (l) {
        (l.kind === 'line' ? l.pairs : []).forEach(function (p) {
          if (p.chord) mapChords(p.chord, function (c) { if (c.root) found = c; return ''; });
        });
      });
    });
    if (!found) return null;
    var n = note(found.root);
    return { name: keyName(n.pc, found.minor), letter: n.letter, pc: n.pc, minor: found.minor, guessed: true };
  }
  /** A copy of the song with every chord changed by fn (tab is left alone); onKey(value) is told of each change of key, in
   *  order, and gives its new text. The copy remembers the song it came from, as out.original. */
  function rewrite(base, fn, onKey) {
    var out = copy(base);
    out.original = copy(base);
    out.sections.forEach(function (s) {
      s.lines.forEach(function (l) {
        if (l.kind === 'line') l.pairs.forEach(function (p) { if (p.chord) p.chord = mapChords(p.chord, fn); });
        else if (l.kind === 'grid') l.text = mapChords(l.text, fn);
        else if (l.kind === 'key') l.value = onKey(l.value);
      });
    });
    return out;
  }
  /**
   * The song in another key: to = a key ('Bb', 'F#m') or a number of semitones (2 = up a tone, -1 = down a half).
   * A key sets the note to start on; a minor song stays minor. Spelling suits the new key. Tab is not changed.
   * Always worked out from the song as first read (out.original), so up and back down gives the original exactly: so edit
   * that one, not a transposed copy. A target that makes no sense, or a song with no chords and no key, comes back unchanged.
   */
  function transpose(song, to) {
    var base = (song && song.original) || song || emptySong(), from = keyOf(base), target = null;
    if (!from) return copy(base);
    var now = keyOf(song) || from;
    if (typeof to === 'number' && isFinite(to)) {
      var pc = mod(now.pc + Math.round(to), 12);
      target = pc === from.pc ? from : parseKey(keyName(pc, from.minor));
    } else {
      var k = parseKey(to);
      if (k) target = k.minor === from.minor ? k : parseKey(from.minor ? (k.name === 'Db' ? 'C#m' : k.name === 'Gb' ? 'F#m' : k.name === 'Ab' ? 'G#m' : k.name + 'm') : k.name.slice(0, -1));
    }
    if (!target || (target.pc === from.pc && target.letter === from.letter)) return copy(base);
    var move = mover(from, target), semis = target.pc - from.pc;
    var out = rewrite(base, function (c) { return chordText(c, move); }, function (value) {
      var x = parseKey(value);
      if (!x) return value;
      var y = parseKey(keyName(x.pc + semis, x.minor));
      move = mover(x, y);   // from here on, spell for the new key
      return y.name;
    });
    out.key = target.name;
    if (from.guessed) out.keyGuessed = true;
    return out;
  }

  /** The key of the shapes to play, with the capo on this fret, to sound in this key ('A', 2 → 'G'). '' if not a key. */
  function shapeKey(sounding, capo) {
    var k = parseKey(sounding), c = Math.round(+capo) || 0;
    if (!k) return '';
    return mod(c, 12) ? keyName(k.pc - c, k.minor) : k.name;
  }
  /** The key that is heard when shapes of this key are played with the capo on this fret ('G', 2 → 'A'). */
  function soundingKey(shapes, capo) { return shapeKey(shapes, -(Math.round(+capo) || 0)); }
  /** The capo choices for a sounding key: [{ capo: 0–7, key: the shapes to play, easy: true for open shapes }]. */
  function capoOptions(sounding, most) {
    if (!parseKey(sounding)) return [];
    var out = [];
    for (var c = 0; c <= (most === undefined ? 7 : most); c++) { var k = shapeKey(sounding, c); out.push({ capo: c, key: k, easy: EASY.indexOf(k) >= 0 }); }
    return out;
  }
  /** The song as a guitarist with a capo on this fret plays it: the chords are the shapes; out.shapeKey is their key and out.key
   *  stays the key that is heard. */
  function withCapo(song, fret) {
    var c = Math.max(0, Math.min(11, Math.round(+fret) || 0)), k = keyOf(song);
    var shapes = k ? transpose(song, -c) : copy(song || emptySong());
    shapes.shapeKey = k ? shapeKey(k.name, c) : '';
    shapes.key = k ? k.name : shapes.key;
    shapes.capo = c;
    return shapes;
  }

  var MAJOR_NUMBERS = ['1', 'b2', '2', 'b3', '3', '4', '#4', '5', 'b6', '6', 'b7', '7'];
  /** parsed chord → its numbers in key k. */
  function numberer(k, minorAsOne) {
    var home = k.minor && !minorAsOne ? { letter: mod(k.letter + 2, 7), pc: mod(k.pc + 3, 12) } : k;
    function of(name) {
      var n = note(name), degree = mod(n.letter - home.letter, 7), semis = mod(n.pc - home.pc, 12), d = mod(semis - LETTER_PC[degree] + 6, 12) - 6;
      return Math.abs(d) > 1 ? MAJOR_NUMBERS[semis] : (d === 1 ? '#' : d === -1 ? 'b' : '') + (degree + 1);
    }
    return function (c) {
      if (!c.root && !c.bass) return c.suffix;   // N.C.
      var suffix = /^\d/.test(c.suffix) ? '(' + c.suffix + ')' : c.suffix;
      return (c.root ? of(c.root) + suffix : '') + (c.bass ? '/' + of(c.bass) : '');
    };
  }
  /**
   * A chord as Nashville numbers in a key: 'D/F#' in G → '5/7'; 'D7' → '5(7)' (the brackets keep the number and the 7 apart).
   * A minor key is counted from its relative major, the usual way (Am in A minor is '6m'); minorAsOne counts from the minor itself.
   * '' when it is not a chord or a key; N.C. stays.
   */
  function number(chord, key, minorAsOne) {
    var k = parseKey(key), c = String(chord).trim();
    return k && isChords(c) ? mapChords(c, numberer(k, minorAsOne)) : '';
  }
  /** The song with every chord as a number (of its key, following any change of key). Tab is not changed. */
  function numbers(song, minorAsOne) {
    var base = (song && song.original) || song || emptySong(), k = keyOf(base);
    if (!k) return copy(base);
    var as = numberer(k, minorAsOne);
    return rewrite(base, function (c) { return as(c); }, function (value) {
      var x = parseKey(value);
      if (x) as = numberer(x, minorAsOne);
      return value;
    });
  }

  /* ---------- for a screen, and for slides ---------- */

  /** The chorus a {chorus} points at: the one with that label before it, or the last one before it. */
  function chorusFor(sections, i) {
    var want = sections[i].label.toLowerCase(), last = null;
    for (var j = i - 1; j >= 0; j--) {
      var s = sections[j];
      if (s.type !== 'chorus' || s.repeat) continue;
      if (want && s.label.toLowerCase() === want) return s;
      last = last || s;
    }
    return last;
  }
  function shown(s) { return s.repeat || s.lines.some(function (l) { return l.kind !== 'source' && l.kind !== 'directive' && l.kind !== 'blank'; }); }

  /**
   * What a screen draws. options: { key: 'Bb' or steps: 2 (another key), capo: fret (show the shapes), numbers: true, minorAsOne }.
   * → { title, subtitle, artist, composer, lyricist, copyright, ccli, key, keyGuessed, capo, shapeKey, tempo, time,
   *     sections: [{ type, name, label, number (1… among its type), repeat, lines: [
   *       { type: 'line', pairs: [{ chord, words, note, joins: true when the word goes on in the next pair }], hasChords, hasWords }
   *       { type: 'comment', text, style } | { type: 'tab' | 'grid' | 'raw', text } | { type: 'key', key } | { type: 'gap' } ] }] }
   * A repeated chorus has its lines written out again (repeat: true), so the screen may show them or only the heading.
   */
  function layout(song, options) {
    var o = options || {}, s = song || emptySong();
    if (o.key !== undefined && o.key !== '') s = transpose(s, o.key);
    else if (o.steps) s = transpose(s, +o.steps);
    var k = keyOf(s), capo = s.capo, shapes = '';
    if (o.numbers) s = numbers(s, o.minorAsOne);
    else if (o.capo !== undefined && o.capo !== null && o.capo !== '') { s = withCapo(s, o.capo); capo = s.capo; shapes = s.shapeKey; }
    var out = { title: s.title, subtitle: s.subtitle, artist: s.artist, composer: s.composer, lyricist: s.lyricist, copyright: s.copyright,
      ccli: s.ccli, key: k ? k.name : s.key, keyGuessed: !!(k && k.guessed), capo: capo, shapeKey: shapes, tempo: s.tempo, time: s.time, sections: [] };
    var count = {}, given = [];
    s.sections.forEach(function (sec, i) {
      if (!shown(sec)) return;
      var from = sec.repeat ? chorusFor(s.sections, i) : sec, n = 0;
      if (!sec.repeat && sec.type) n = count[sec.type] = (count[sec.type] || 0) + 1;
      var lines = [];
      (from ? from.lines : []).forEach(function (l) {
        if (l.kind === 'line') {
          var ps = l.pairs.map(function (p, j) {
            var next = l.pairs[j + 1];
            return { chord: p.chord, words: p.words, note: p.note || '', joins: !!next && /\S$/.test(p.words) && /^\S/.test(next.words) };
          });
          lines.push({ type: 'line', pairs: ps, hasChords: ps.some(function (p) { return p.chord || p.note; }), hasWords: ps.some(function (p) { return p.words.trim(); }) });
        } else if (l.kind === 'comment') lines.push({ type: 'comment', text: l.text, style: l.style });
        else if (l.kind === 'tab' || l.kind === 'grid' || l.kind === 'raw') lines.push({ type: l.kind, text: l.text });
        else if (l.kind === 'key') lines.push({ type: 'key', key: l.value });
        else if (l.kind === 'blank' && lines.length && lines[lines.length - 1].type !== 'gap') lines.push({ type: 'gap' });
      });
      while (lines.length && lines[lines.length - 1].type === 'gap') lines.pop();
      var block = { type: sec.type, name: sec.name || '', label: sec.label || (sec.repeat && from ? from.label : ''), number: n, repeat: !!sec.repeat, lines: lines };
      if (sec.repeat) { var at = s.sections.indexOf(from); block.number = given[at] || 0; }
      given[i] = block.number;
      out.sections.push(block);
    });
    return out;
  }

  /** The words only, for slides: [{ type, label, number, repeat, lines: ['…'] }] – one block per section (a blank line inside
   *  a section starts another), repeated choruses written out; chords, comments, tab and lines with no words are left out. */
  function words(song) {
    var out = [];
    layout(song).sections.forEach(function (s) {
      if (s.type === 'tab' || s.type === 'grid') return;
      var block = null;
      s.lines.forEach(function (l) {
        if (l.type === 'gap') { block = null; return; }
        if (l.type !== 'line') return;
        var text = l.pairs.map(function (p) { return p.words; }).join('').replace(/\s+/g, ' ').trim();
        if (!text) return;
        if (!block) { block = { type: s.type, label: s.label, number: s.number, repeat: s.repeat, lines: [] }; out.push(block); }
        block.lines.push(text);
      });
    });
    return out;
  }

  /* ---------- writing back ---------- */

  function writeDirective(name, value) { return '{' + name + (value ? ': ' + value : '') + '}'; }
  function writeLine(l) {
    if (l.kind === 'line') return l.pairs.map(function (p) { return (p.note !== undefined ? '[*' + p.note + ']' : p.chord ? '[' + p.chord + ']' : '') + p.words; }).join('');
    if (l.kind === 'comment') return writeDirective(l.style === 'italic' ? 'comment_italic' : l.style === 'box' ? 'comment_box' : 'comment', l.text);
    if (l.kind === 'key') return writeDirective('key', l.value);
    if (l.kind === 'directive') return writeDirective(l.name, l.value);
    if (l.kind === 'blank') return '';
    return l.text;
  }
  /** A song → ChordPro text, with the long names and unix line ends. Reading it again gives the same song. */
  function toChordPro(song) {
    var s = song || emptySong(), out = [];
    FIELDS.forEach(function (f) { if (s[f] !== null && s[f] !== undefined && s[f] !== '') out.push(writeDirective(f, String(s[f]))); });
    (s.extra || []).forEach(function (l) { out.push(writeLine(l)); });
    (s.sections || []).forEach(function (sec) {
      if (out.length) out.push('');
      if (sec.repeat) return out.push(writeDirective('chorus', sec.label));
      var env = sec.marked ? sec.name || sec.type : '';
      if (env) out.push(writeDirective('start_of_' + env, sec.label));
      sec.lines.forEach(function (l) { out.push(writeLine(l)); });
      if (env) out.push(writeDirective('end_of_' + env));
    });
    return out.length ? out.join('\n') + '\n' : '';
  }

  return { parse: parse, parseChord: parseChord, parseKey: parseKey, keys: keys, keyOf: keyOf, transpose: transpose, shapeKey: shapeKey,
    soundingKey: soundingKey, capoOptions: capoOptions, withCapo: withCapo, number: number, numbers: numbers, layout: layout, words: words,
    toChordPro: toChordPro, PROBLEMS: PROBLEMS };
})();
if (typeof module !== 'undefined') module.exports = ChordPro;
