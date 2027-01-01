/*
 * Church & Trellis – Service planning: the order of a service (welcome, songs, readings, sermon…) and what follows from it.
 * The rules of it (pure: no DOM, no Store, no network), for js/mod-order.js. Tested: tests/order.test.js.
 *
 * Kept on the dated service's own record, services/{id}:
 *   order:    at most 40 items, in order: { id, k, t, m, pos | who | name, also, song, key, ref, note, team }
 *             k = the kind (KINDS), t = title (80), m = minutes (0–180). Who leads is one of: pos = a roster position's id (the
 *             name comes from the roster), who = a person's id, name = typed, for a visitor (60). also = up to 11 more who lead it, each
 *             exactly one of { pos }, { who } or { name }; read them all with leaders(), never pos, who or name alone. An older app that
 *             saves a plan drops also. song = a song's id, key = its key,
 *             ref = a Bible reference (60), note (300; everyone serving can read it), team: true = not for the congregation.
 *             id, k, t and m are always there; the others only when they hold something.
 *   orderOk:  { at, by }: the green light, sent to the people serving. Absent = a draft.
 *   orderLog: what changed since then, newest first, at most 30: { at, by, id, c, a, b } (see diff)
 *   pattern:  true = "our usual plan" for its regular service, with communion or without.
 *
 * A NEW plan takes its positions from the roster by itself: fill() gives each item nobody leads the position whose name clearly fits its
 * kind (fitting; the usual words in all five languages), never a guess. A saved plan is only filled when someone asks for it.
 *
 * PLAIN TEXT: titles, names, references and notes are what people typed, and every label, sentence and link made here holds them
 * as they are. A screen must escape each one (esc) before it goes on a page, the links too.
 */
var Order = (function () {
  'use strict';
  var TX = function (s) { return s; };   // translated where shown
  function T(s, v) {
    if (typeof I18n !== 'undefined' && I18n.t) return I18n.t(s, v);
    return v ? s.replace(/\{(\w+)\}/g, function (m, k) { return k in v ? String(v[k]) : m; }) : s;
  }
  // Asked when needed, so the files may load in any order
  function serving() { return typeof Serving !== 'undefined' ? Serving : require('./serving.js'); }
  function roster() { return typeof RosterCore !== 'undefined' ? RosterCore : require('./roster.js'); }

  var MAX_ITEMS = 40, MAX_LOG = 30, MAX_MIN = 180, MAX_ALSO = 11, ID = 80;
  var KINDS = { welcome: TX('Welcome'), song: TX('Song'), reading: TX('Reading'), prayer: TX('Prayer'), sermon: TX('Sermon'), notices: TX('Notices'),
    offering: TX('Offering'), communion: TX('Communion'), other: TX('Other') };
  var NIV = { code: 'NIV', name: 'New International Version', link: '' };

  function has(o, k) { return !!o && Object.prototype.hasOwnProperty.call(o, k); }
  function newId() { return 'o' + Math.random().toString(36).slice(2, 10); }
  /** Text as kept: trimmed, at most n characters, never half an emoji. lines: a note keeps its line breaks. */
  function text(v, n, lines) {
    var s = typeof v === 'string' || typeof v === 'number' ? String(v) : '';
    s = (lines ? s.replace(/\r\n?/g, '\n') : s.replace(/\s+/g, ' ')).trim();
    if (s.length > n) s = s.slice(0, n).replace(/[\uD800-\uDBFF]$/, '').trim();
    return s;
  }

  /* ---------- who leads ---------- */
  /** One answer to who leads → { pos }, { who } or { name }; null when there is none. */
  function oneLeader(x) {
    if (!x || typeof x !== 'object' || Array.isArray(x)) return null;
    var p = text(x.pos, ID); if (p) return { pos: p };
    var w = text(x.who, ID); if (w) return { who: w };
    var n = text(x.name, 60); return n ? { name: n } : null;
  }
  /** Who leads an item, in one text: 'pos:<id>', 'who:<id>', 'name:<typed>' or ''. */
  function leader(x) { return x.pos ? 'pos:' + x.pos : x.who ? 'who:' + x.who : x.name ? 'name:' + x.name : ''; }
  /** All who lead an item, the first first, each there once: the item's own pos, who or name, then its also. */
  function leaders(x) {
    var seen = {}, out = [];
    if (!x || typeof x !== 'object') return out;
    [x].concat(Array.isArray(x.also) ? x.also : []).forEach(function (y) {
      var l = oneLeader(y), k = l && leader(l);
      if (l && !has(seen, k) && out.length <= MAX_ALSO) { seen[k] = 1; out.push(l); }
    });
    return out;
  }
  /** The first of those named as a person (their own key for a song is suggested), or ''. */
  function firstWho(x) { var l = leaders(x).filter(function (y) { return y.who; })[0]; return l ? l.who : ''; }
  /** The order with this person taken off every item (their information is being deleted): whoever was next moves up; nothing else is touched. */
  function without(order, personId) {
    return (Array.isArray(order) ? order : []).map(function (x) {
      var all = leaders(x), rest = all.filter(function (l) { return l.who !== personId; });
      if (!x || (rest.length === all.length && !(personId && x.who === personId))) return x;
      var o = {};
      Object.keys(x).forEach(function (k) { if (['pos', 'who', 'name', 'also'].indexOf(k) < 0) o[k] = x[k]; });
      if (rest.length) Object.keys(rest[0]).forEach(function (k) { o[k] = rest[0][k]; });
      if (rest.length > 1) o.also = rest.slice(1);
      return o;
    });
  }
  /** Is one of the roster positions an item names this one? */
  function namesPos(x, posId) { return !!posId && leaders(x).some(function (l) { return l.pos === posId; }); }

  /* ---------- the items ---------- */
  /** An order as it may be kept: the limits above, every id there once, boxes we don't know left out. Not a list = []. */
  function clean(order) {
    var ids = {};
    return (Array.isArray(order) ? order : []).filter(function (x) { return x && typeof x === 'object' && !Array.isArray(x); }).slice(0, MAX_ITEMS).map(function (x) {
      var id = text(x.id, ID), m = Math.round(Number(x.m));
      while (!id || has(ids, id)) id = newId();
      ids[id] = 1;
      var o = { id: id, k: has(KINDS, x.k) ? x.k : 'other', t: text(x.t, 80), m: m > 0 ? Math.min(m, MAX_MIN) : 0 };
      var put = function (k, v) { if (v) o[k] = v; return !!v; };
      var all = leaders(x);
      if (all.length) Object.keys(all[0]).forEach(function (k) { put(k, all[0][k]); });   // the first is taken away: the next moves up
      if (all.length > 1) o.also = all.slice(1);
      put('song', text(x.song, ID)); put('key', text(x.key, 10)); put('ref', text(x.ref, 60)); put('note', text(x.note, 300, true));
      if (x.team === true) o.team = true;
      return o;
    });
  }
  /** Where a service's order stands: 'none' (no items), 'draft', or 'ready' (sent to the people serving). */
  function state(service) {
    if (!service || !clean(service.order).length) return 'none';
    return service.orderOk && service.orderOk.at ? 'ready' : 'draft';
  }

  function bare(x) { return x.t || T(KINDS[x.k]); }
  /** Which one of its name an item is: 3 for the third "Song", 0 when it is the only one. */
  function nth(x, list) {
    var same = list.filter(function (y) { return bare(y) === bare(x); });
    if (same.length < 2) return 0;
    for (var i = 0; i < same.length; i++) if (same[i].id === x.id) return i + 1;
    return 0;
  }
  /** What to call an item: its title, or its kind in the reader's language; numbered when several share it ("Song 3"). */
  function label(item, order) {
    var x = clean([item])[0]; if (!x) return '';
    var n = nth(x, clean(order));
    return bare(x) + (n ? ' ' + n : '');
  }

  /* ---------- starting a new order ---------- */
  // Titles are empty, so every phone shows the kind in its own language: [kind, minutes, not for the congregation]
  var STARTER = [['welcome', 5], ['song', 5], ['prayer', 5], ['song', 5], ['notices', 5], ['offering', 5], ['reading', 5], ['sermon', 25], ['prayer', 5], ['song', 5]];
  var STARTER_COMMUNION = [['welcome', 5], ['song', 5], ['prayer', 5], ['notices', 5], ['offering', 5], ['reading', 5], ['sermon', 20], ['prayer', 5], ['communion', 15], ['song', 5]];
  function starter(communion) { return clean((communion ? STARTER_COMMUNION : STARTER).map(function (s) { return { k: s[0], m: s[1] }; })); }
  /** An order used again for another day: kind, title, minutes, position and team stay; the rest is emptied; new ids.
   *  A song's or the sermon's title goes too: it was that week's song or sermon. */
  function reuse(order) {
    return clean(clean(order).map(function (x) {
      var roles = leaders(x).filter(function (l) { return l.pos; });
      return { k: x.k, t: x.k === 'song' || x.k === 'sermon' ? '' : x.t, m: x.m, pos: roles[0] && roles[0].pos, also: roles.slice(1), team: x.team };
    }));
  }
  /**
   * What a new order starts with → { items, from }: from = the service it came from, or null for the built-in starter.
   * From the newest earlier service of the same regular service, with communion or without like this one, that is marked as the
   * usual order; else the newest one like it that has an order. A special service held "like the 10am" may start from the 10am's,
   * but the 10am never starts from a special one (a funeral is no pattern for Sunday).
   */
  function startFrom(service, services, settings) {
    var S = serving(), slot = S.slotOf(service), communion = S.hasCommunion(service, settings);
    var like = !slot ? [] : (services || []).filter(function (x) {
      return x && x.id !== service.id && S.slotOf(x) === slot && S.byWhen(x, service) < 0 && (service.special || !x.special) &&
        S.hasCommunion(x, settings) === communion && state(x) !== 'none';
    }).sort(function (a, b) { return S.byWhen(b, a); });
    var from = like.filter(function (x) { return x.pattern === true; })[0] || like[0] || null;
    return { items: from ? reuse(from.order) : starter(communion), from: from };
  }

  /* ---------- filling in from the roster ----------
   * Which position leads which kind of item is worked out from the position's own name, with the usual words in all five languages. Only
   * the positions the caller says this service has, and only a clear match: in each list, exactly one position, else nothing. The first list
   * that finds any decides. Communion takes every communion position (Serving.isCommunion). */
  var NEVER_LEADS = /\b(sound|slides?|projection|projector|record\w*|video|stream\w*|camera|tech\w*|klank|skyfies|kids?|children\w*|child|youth|sunday school|creche|kinder\w*|jeug|sondagskool|abantwana|izingane|bana|bacha|practice|rehearsal)\b/;
  var FITS = {
    reading: [/\b(readers?|readings?|lessons?|scripture|lesers?|voorlesers?|skriflesers?|skriflesing|lesing|abafundi|umfundi|ukufunda|isifundo|izifundo|ufundo|mmadi|babadi|dipalo|ho bala)\b/],
    prayer: [/\b(intercessors?|intercessions?|voorbidders?|voorbidding|intersessie|abakhulekeli|umkhulekeli|abathandazeli|umthandazeli|barapelli|morapelli)\b/,
      /\b(prayers?|gebed|gebede|umkhuleko|umthandazo|imithandazo|thapelo|dithapelo)\b/, /\b(ministry|counsel\w*|after|healing|bediening)\b/],
    sermon: [/\b(preachers?|preaching|sermon|speaker|predikers?|preek|prediking|spreker|umshumayeli|abashumayeli|intshumayelo|ukushumayela|moboleri|baboleri|thero)\b/],
    offering: [/\b(collectors?|collections?|offertory|offerings?|kollekte|kollektes|kollektant\w*|offergawes?|umnikelo|iminikelo|nyehelo|dinyehelo)\b/, null, /\b(count\w*|tellers?|tel|bank\w*)\b/],
    song: [/\b(singers?|vocals?|vocalists?|choir|sangers?|koor|abaculi|umculi|abahlabeleli|umhlabeleli|ikhwaya|ikwayala|iimvumi|imvumi|sebini|dibini|khwaere)\b/,
      /\b(worship lead\w*|song leader|music leader|aanbiddingsleier|lofprysingsleier|sangleier|umholi wokudumisa|umholi wokukhonza|umholi womculo|inkokeli yokunqula|inkokeli yomculo|moetapele wa thoriso|moetapele wa mmino|moetapele wa borapedi)\b/],
    welcome: [/\b(service leader|service lead|leader of the service|liturgist|presider|diensleier|liturg|umholi wenkonzo|inkokeli yenkonzo|moetapele wa tshebeletso)\b/]
  };
  function plain(name) { return String(name || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' '); }
  /** The ids of the positions that clearly fit a kind of item. positions: those this service has, [{ id, name, communion }]. */
  function fitting(kind, positions) {
    var S = serving(), list = (positions || []).filter(function (p) { return p && p.id; });
    if (kind === 'communion') return list.filter(function (p) { return S.isCommunion(p); }).map(function (p) { return p.id; });
    var f = FITS[kind]; if (!f) return [];
    list = list.filter(function (p) { var n = plain(p.name); return !S.isCommunion(p) && !NEVER_LEADS.test(n) && !(f[2] && f[2].test(n)); });
    for (var i = 0; i < 2 && f[i]; i++) {
      var hit = list.filter(function (p) { return f[i].test(plain(p.name)); });
      if (hit.length) return hit.length === 1 ? [hit[0].id] : [];
    }
    return [];
  }
  /** The order with every item nobody leads given the position that fits it, where one clearly does. Nothing else changes. */
  function fill(order, positions) {
    return clean(clean(order).map(function (x) {
      if (leaders(x).length) return x;
      var ids = fitting(x.k, positions); if (!ids.length) return x;
      return Object.assign({}, x, { pos: ids[0], also: ids.slice(1).map(function (id) { return { pos: id }; }) });
    }));
  }

  /* ---------- times ---------- */
  function clock(min) { var x = min % 1440, h = Math.floor(x / 60), m = x % 60; return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m; }
  /** When each item starts, from the service's start time ('10:00') → { items: [{ id, at: '10:05', m }], end: '11:15', minutes: 75 }.
   *  Without a start time every at, and the end, is ''. A service that goes past midnight goes on at 00:00. */
  function times(order, startTime) {
    var p = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(String(startTime || '')), start = p ? +p[1] * 60 + +p[2] : 0, sum = 0;
    var items = clean(order).map(function (x) { var at = p ? clock(start + sum) : ''; sum += x.m; return { id: x.id, at: at, m: x.m }; });
    return { items: items, end: p ? clock(start + sum) : '', minutes: sum };
  }

  /* ---------- what changed ---------- */
  /** An item's name as the log keeps it: its title, or {song} / {song 3} for one without, which each reader sees in their language. */
  function coded(x, list) { var n = list ? nth(x, list) : 0; return x.t ? x.t + (n ? ' ' + n : '') : '{' + x.k + (n ? ' ' + n : '') + '}'; }
  function decoded(s) {
    var p = /^\{(\w+)(?: (\d+))?\}$/.exec(String(s || ''));
    return p && has(KINDS, p[1]) ? T(KINDS[p[1]]) + (p[2] ? ' ' + p[2] : '') : String(s || '');
  }
  /** The ids that kept their place: the longest run of items still in their old sequence. Whatever is not in it was moved. */
  function stayed(before, after) {
    var was = {}, run = [], best = -1, keep = {};
    before.forEach(function (x, i) { was[x.id] = i; });
    var both = after.filter(function (x) { return has(was, x.id); });
    both.forEach(function (x, i) {
      run[i] = { n: 1, prev: -1 };
      for (var j = 0; j < i; j++) if (was[both[j].id] < was[x.id] && run[j].n + 1 > run[i].n) run[i] = { n: run[j].n + 1, prev: j };
      if (best < 0 || run[i].n > run[best].n) best = i;
    });
    for (; best >= 0; best = run[best].prev) keep[both[best].id] = 1;
    return keep;
  }
  /**
   * What changed between two orders → one entry for each change, { id: the item, c, a, b } (a = before, b = after):
   *   'added' (b its name), 'removed' (a its name), 'moved' (b = the id of the item it now follows, '' = first; a = that item's name),
   *   'song', 'key', 'ref', 'who' (who leads: leader(); one for one, or one for none), 'minutes', 'title' (or, for an item without one, its kind),
   *   'joined' (b = leader() of one added where several lead) and 'left' (a = of one taken off), one entry for each person or position,
   *   'note' (a and b stay empty: the log never repeats a note).
   * An item that only shifted because another was added, removed or moved is not a change; nor is "not for the congregation".
   */
  function diff(before, after) {
    var A = clean(before), B = clean(after), old = {}, now = {}, out = [], keep = stayed(A, B);
    A.forEach(function (x) { old[x.id] = x; }); B.forEach(function (x) { now[x.id] = x; });
    var add = function (id, c, a, b) { out.push({ id: id, c: c, a: a, b: b }); };
    B.forEach(function (y, i) {
      var x = has(old, y.id) ? old[y.id] : null, prev = B[i - 1];
      if (!x) { add(y.id, 'added', '', coded(y, B)); return; }
      if (!keep[y.id]) add(y.id, 'moved', prev ? coded(prev, B) : '', prev ? prev.id : '');
      if (coded(x) !== coded(y)) add(y.id, 'title', coded(x), coded(y));
      ['song', 'key', 'ref'].forEach(function (k) { if ((x[k] || '') !== (y[k] || '')) add(y.id, k, x[k] || '', y[k] || ''); });
      var was = leaders(x).map(leader), is = leaders(y).map(leader);
      if (was.length < 2 && is.length < 2) { if (was[0] !== is[0]) add(y.id, 'who', was[0] || '', is[0] || ''); }
      else {
        was.forEach(function (k) { if (is.indexOf(k) < 0) add(y.id, 'left', k, ''); });
        is.forEach(function (k) { if (was.indexOf(k) < 0) add(y.id, 'joined', '', k); });
      }
      if (x.m !== y.m) add(y.id, 'minutes', x.m, y.m);
      if ((x.note || '') !== (y.note || '')) add(y.id, 'note', '', '');
    });
    A.forEach(function (x) { if (!has(now, x.id)) add(x.id, 'removed', coded(x, A), ''); });
    return out;
  }
  /** The log with these changes in it, newest first, at most 30. by = the person's id, now = milliseconds. */
  function logAfter(log, changes, by, now) {
    var fresh = (changes || []).map(function (c) { return { at: now, by: by || '', id: c.id, c: c.c, a: c.a, b: c.b }; });
    return fresh.concat((Array.isArray(log) ? log : []).filter(function (x) { return x && x.c; })).slice(0, MAX_LOG);
  }
  /**
   * One change in a plain sentence ("Song 3 is now in G"); '' for one we don't know. order = the order as it is now.
   * names(kind, id), if given, says what a 'song', a position ('pos': who holds it; 'role': what it is called) or a person ('who') is called;
   * '' = not known here.
   */
  function words(change, order, names) {
    var c = change || {}, list = clean(order);
    var find = function (id) { return id ? list.filter(function (x) { return x.id === id; })[0] : null; };
    var called = function (kind, id) { return (names && id && names(kind, id)) || ''; };
    var it = find(c.id), item = it ? label(it, list) : T('An item since taken out');
    var named = function (v, role) {
      var p = /^(pos|who|name):([^]*)$/.exec(String(v || ''));
      return !p ? '' : p[1] === 'name' ? p[2] : p[1] === 'pos' && role ? called('role', p[2]) || called('pos', p[2]) : called(p[1], p[2]);
    };
    switch (c.c) {
      case 'added': return T('{item} was added', { item: it ? item : decoded(c.b) });
      case 'removed': return T('{item} was taken out', { item: decoded(c.a) });
      case 'moved':
        if (!c.b) return T('{item} moved to the start', { item: item });
        var other = find(c.b);
        return T('{item} moved to after {other}', { item: item, other: other ? label(other, list) : decoded(c.a) });
      case 'song':
        var song = called('song', c.b);
        return song ? T('The song for {item} is now {song}', { item: item, song: song }) : T('The song for {item} has changed', { item: item });
      case 'key': return c.b ? T('{item} is now in {key}', { item: item, key: c.b }) : T('{item} has no set key now', { item: item });
      case 'ref': return c.b ? T('The passage for {item} is now {ref}', { item: item, ref: c.b }) : T('{item} has no passage now', { item: item });
      case 'who':
        if (!c.b) return T('Nobody is named to lead {item} now', { item: item });
        var name = named(c.b);
        return name ? T('{name} now leads {item}', { name: name, item: item }) : T('Who leads {item} has changed', { item: item });
      case 'joined':
        var on = named(c.b, true);
        return on ? T('{name} was added to {item}', { name: on, item: item }) : T('Someone was added to {item}', { item: item });
      case 'left':
        var off = named(c.a, true);
        return off ? T('{name} was taken off {item}', { name: off, item: item }) : T('Someone was taken off {item}', { item: item });
      case 'minutes': return +c.b ? T('{item} is now {n} min long', { item: item, n: c.b }) : T('{item} has no set length now', { item: item });
      case 'title': return T('{before} is now called {item}', { before: decoded(c.a), item: decoded(c.b) });
      case 'note': return T('The note for {item} has changed', { item: item });
    }
    return '';
  }

  /* ---------- who sees what ---------- */
  /**
   * The items that are this person's: ids = their id (or ids); turns = the scheduled positions (assignments) AT THIS SERVICE – give
   * serviceId too and any of another service are left out. A draft or declined position doesn't count.
   */
  function mine(order, turns, ids, serviceId) {
    var me = [].concat(ids || []).filter(Boolean), held = {};
    (turns || []).forEach(function (a) {
      if (a && a.positionId && me.indexOf(a.personId) >= 0 && a.status !== 'declined' && !roster().isDraft(a) && (!serviceId || a.serviceId === serviceId)) held[a.positionId] = 1;
    });
    return clean(order).filter(function (x) { return leaders(x).some(function (l) { return l.pos ? has(held, l.pos) : !!l.who && me.indexOf(l.who) >= 0; }); });
  }
  /** What the congregation may see: [] until it is sent; never an item for the team only, and of the others only these boxes
   *  (so never a note, whatever is added to an item later). */
  function forAll(service) {
    if (state(service) !== 'ready') return [];
    return clean(service.order).filter(function (x) { return !x.team; }).map(function (x) {
      var o = {};
      ['id', 'k', 't', 'pos', 'who', 'name', 'also', 'song', 'ref'].forEach(function (k) { if (has(x, k)) o[k] = x[k]; });
      return o;
    });
  }

  /* ---------- the Bible ---------- */
  /** The translation read at this service → { code, name, link }: its regular service's own, else the church's, else the NIV. */
  function bibleFor(service, settings) {
    var s = settings || {}, slot = serving().slotOf(service);
    var b = [has(s.bibleAt, slot) ? s.bibleAt[slot] : null, s.bible].filter(function (x) { return x && (text(x.code, 20) || text(x.link, 500)); })[0] || NIV;
    return { code: text(b.code, 20), name: text(b.name, 80) || text(b.code, 20), link: text(b.link, 500) };
  }
  /** The web address of a passage: the church's own link with {passage} filled in, else Bible Gateway. '' without a reference.
   *  Only a https link with {passage} in it is used. A long dash is sent as a plain one, as every Bible site reads that. */
  function bibleLink(ref, bible) {
    var r = text(ref, 60).replace(/[\u2010-\u2015\u2212]/g, '-').replace(/[\uD800-\uDFFF]/g, ''), b = bible || NIV, link = text(b.link, 500);
    if (!r) return '';
    var enc = function (s) { return encodeURIComponent(s).replace(/'/g, '%27'); };
    if (/^https:\/\/[^\s/]+\.[^\s]+$/i.test(link) && link.indexOf('{passage}') >= 0) return link.split('{passage}').join(enc(r));
    return 'https://www.biblegateway.com/passage/?search=' + enc(r) + '&version=' + enc(text(b.code, 20) || NIV.code);
  }

  /* ---------- "I've practised it" ----------
   * Kept on the reader's own scheduled position (assignments.practised, at most 60 characters: firestore.rules answersTurn): the passages they
   * ticked, newest first with | between them (one reader may have two readings), then ~ and the end of their own person id. So a new passage
   * is not ticked, nor is anything once someone else has the position: whoever takes a place over can't change this box, but it isn't theirs. */
  function tickEnd(turn) { var p = String((turn && turn.personId) || '').slice(-6); return p ? ' ~' + p : ''; }
  function tickRef(ref, turn) { return text(text(ref, 60).replace(/\|/g, '/'), 60 - tickEnd(turn).length); }
  function ticks(turn) {
    var v = text(turn && turn.practised, 60), end = tickEnd(turn);
    if (end && v.slice(-end.length) !== end) return [];
    return (end ? v.slice(0, -end.length) : v).split('|').filter(Boolean);
  }
  /** Has the person on this scheduled position practised this item's passage? */
  function practised(turn, item) { var r = tickRef(item && item.ref, turn); return !!r && ticks(turn).indexOf(r) >= 0; }
  /** What the scheduled position keeps once they tick this item (on = true) or take the tick back: '' = nothing. Passages no longer in the
   *  order for that position are dropped; if there is no room for them all, the oldest tick goes. */
  function ticked(turn, item, order, on) {
    var r = tickRef(item && item.ref, turn), end = tickEnd(turn);
    var there = clean(order).filter(function (x) { return x.ref && turn && namesPos(x, turn.positionId); }).map(function (x) { return tickRef(x.ref, turn); });
    var list = ticks(turn).filter(function (x) { return x !== r && there.indexOf(x) >= 0; });
    if (on && r) list.unshift(r);
    while (list.length > 1 && (list.join('|') + end).length > 60) list.pop();
    return list.length ? list.join('|') + end : '';
  }

  /**
   * Does the person on this scheduled position have the button "I've practised it" for this item? Only for their own reading in a plan that
   * was sent, at a service that is not cancelled, once they said yes to it. Asked by the button itself (js/mod-order.js) and by the note
   * "Have you practised…?" (js/notes.js), so nobody is asked who has no button. Whose position it is, and the day, are the caller's to check.
   */
  function mayTick(turn, item, service) {
    return !!turn && !!item && !!service && item.k === 'reading' && !!item.ref && namesPos(item, turn.positionId) && turn.serviceId === service.id &&
      turn.status === 'accepted' && !roster().isDraft(turn) && state(service) === 'ready' && !roster().isCancelled(service);
  }

  return { KINDS: KINDS, MAX_ITEMS: MAX_ITEMS, MAX_LOG: MAX_LOG, clean: clean, state: state, label: label, starter: starter, reuse: reuse, startFrom: startFrom, times: times,
    fill: fill, leader: leader, leaders: leaders, firstWho: firstWho, without: without, namesPos: namesPos, diff: diff, logAfter: logAfter, words: words, mine: mine, forAll: forAll, bibleFor: bibleFor, bibleLink: bibleLink, practised: practised, ticked: ticked, mayTick: mayTick };
})();
if (typeof module !== 'undefined') module.exports = Order;
