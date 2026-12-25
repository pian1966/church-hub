/* Church & Trellis – the prayer circle in the office: which church's card each church is given every week, and the last check
 * on everything that leaves the office (pure rules, no network; tested in tests/circle-rules.test.js). The office robot
 * (robot/office.js) is the only caller. Design: docs/architecture/handover/prayer-cards-office-design.md, sections 4 to 9.
 *
 *   clean(card, photo, cid)          → the card exactly as another church may see it, or null. A hidden card loses its title,
 *                                       place, photo and map spot, and its region must be one of REGIONS (else "the world");
 *                                       the map spot is rounded to two decimals (about 1 km); at most
 *                                       two prayer points of 160 characters; `id` is the church's circle id – NEVER a project id.
 *   current(approved, sent)          → the approved card as it may go out today, with whatever the church has since taken away
 *                                       (gone hidden, photo or map spot removed, no longer asking for help, out of the circle) –
 *                                       taking away never waits for the owner.
 *   pick(self, round, cards, week)   → the circle id of the card this church should be given in that week (or null).
 *   turn({ self, round, cards, week, prev, dates }) → { weeks, round, roundChanged, fix }: this Monday's and next Monday's card, and
 *                                       the church's true record of what it has been shown (rounds/{projectId}).
 *   need(entries, selfCid)           → up to 12 cards (without photos) of churches that asked for help, longest waiting first.
 *   thanks(o)                        → which answers to prayer each church is given, in which form, and what is taken down (below).
 *   weekKey(date), nextWeek(monday)  → 'yyyy-mm-dd' Mondays.
 *
 * The rotation (section 6): each church is always given the card it has seen longest ago, so no card comes back until every
 * other card has been seen since. A round starts when every card has been seen (round.since). A card the church has never been
 * shown – a church joining, or every card in a new church's first round – is placed in this round's queue at a spot of its own
 * for each church (from a hash of the two), between the week the queue began (round.from) and the round's start. That spot is
 * fixed for the whole round (Architect's read, 22 Dec 2026: worked out afresh each week it slid to the very end of the round, so
 * a newcomer waited a whole round and then came up at every church at once). So it comes up within the round, at a different
 * week for each church; a spot already passed means it is simply next. A church that leaves simply stops being chosen; nothing
 * is reshuffled.
 * self: { seed, cid } – seed is the church's own project id, used only inside this file to make its order its own (it never
 * appears in anything returned); cid is its circle id (empty until its first card is approved).
 * round (rounds/{projectId}): { seen: { cid: 'yyyy-mm-dd' – the Monday it was last shown }, last: cid, since: 'yyyy-mm-dd' – the
 * Monday this round began, from: 'yyyy-mm-dd' – the oldest Monday in the queue when it began (kept with since),
 * log: { monday: { c: the circle id of the card this church was shown that week, v: that card's date (approved/ v), h: true – hidden all
 * week; false – its name was out at some time that week, v2: a newer date, when the card changed during the week, was: [the same for a card
 * that was replaced during the week] } } – the last 80 weeks. The rotation never reads it: only thanks() does,
 * got: { answer id: { w: the Monday it was first given, h: in hidden form? } } – the last 30 weeks }.
 *
 * Answers to prayer, shared with the churches that prayed (thanks; design: prayer-cards-thanks-design.md, sections 5.6, 6 and 8).
 * A church's name, town and region come only from clean() – never from the answer's record; what a church is given never carries a
 * project id, a circle id, a card date or a day from the answer's list of days. */
var Circle = (function () {
  'use strict';
  var NEED_MAX = 12, POINT_MAX = 160, POINTS = 2, TEXT_MAX = 120, REGION_MAX = 40, PHOTO_MAX = 60000;
  var CID = /^[A-Za-z0-9_-]{16}$/;
  var PHOTO = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/;
  // Every name Coffee.region() in js/coffee.js can give (its REGION list, the continents in js/countries.js, "the Americas" and "the
  // world"). Kept here, because this file uses none of the app's files; tests/circle-rules.test.js fails if a name is missing.
  var REGIONS = ['North Africa', 'West Africa', 'East Africa', 'Central Africa', 'Southern Africa', 'the Middle East', 'Central Asia', 'South Asia', 'East Asia',
    'Southeast Asia', 'Latin America', 'Europe', 'North America', 'Oceania', 'Africa', 'Asia', 'the Americas', 'the world'];
  var LOG_WEEKS = 80, GOT_WEEKS = 30, SHOW_WEEKS = 4, THANKS_MAX = 160, ITEMS_MAX = 30, CHURCH_MAX = 3, DELETE_DAYS = 35, NEVER_DAYS = 200;
  // What may never stand in an answer another church reads: the same four patterns as Coffee.screen in js/coffee.js
  // (tests/circle-rules.test.js holds the two files together)
  var CONTACT = { email: /[^\s@]+@[^\s@]+\.[a-z]{2,}/i, phone: /(\+?\d[\d\s().-]{7,}\d)/, link: /(https?:\/\/|www\.)\S+/i, handle: /(^|\s)@\w{2,}/ };
  var MONDAY0 = Date.UTC(1970, 0, 5), WEEK = 7 * 864e5;

  function hash(s) { var h = 2166136261; s = String(s || ''); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function utc(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(typeof iso === 'string' ? iso : ''); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : NaN; }
  function weekNo(iso) { var t = utc(iso); return isNaN(t) ? NaN : Math.floor((t - MONDAY0) / WEEK); }
  function monday(n) { return new Date(MONDAY0 + n * WEEK).toISOString().slice(0, 10); }
  /** The Monday of a date's week ('2026-12-24' → '2026-12-21'); '' for a bad date. */
  function weekKey(iso) { var n = weekNo(iso); return isNaN(n) ? '' : monday(n); }
  function nextWeek(iso) { var n = weekNo(iso); return isNaN(n) ? '' : monday(n + 1); }
  /** Tidied, and cut by whole characters: never through the middle of one that takes two places (an emoji). */
  function text(v, max) { return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max).replace(/[\uD800-\uDBFF]$/, '') : ''; }
  function inRange(v, lo, hi) { return typeof v === 'number' && isFinite(v) && v >= lo && v <= hi; }
  function round2(v) { return Math.round(v * 100) / 100; }

  /** A card as another church may see it. Anything not plainly "shown" counts as hidden – the safe side. */
  function clean(card, photo, cid) {
    if (!CID.test(typeof cid === 'string' ? cid : '')) return null;
    var c = card && typeof card === 'object' ? card : {}, hidden = c.discreet !== false;
    var points = (Array.isArray(c.points) ? c.points : []).map(function (p) { return text(p, POINT_MAX); }).filter(Boolean).slice(0, POINTS);
    var w = c.where, where = !hidden && w && typeof w === 'object' && inRange(w.lat, -90, 90) && inRange(w.lng, -180, 180) ? { lat: round2(w.lat), lng: round2(w.lng) } : null;
    var pic = !hidden && typeof photo === 'string' && photo.length <= PHOTO_MAX && PHOTO.test(photo) ? photo : '';
    var region = text(c.region, REGION_MAX) || 'the world';
    if (hidden && REGIONS.indexOf(region) < 0) region = 'the world';   // the office's rules take any 40 characters: a town could be typed there
    return {
      id: cid, discreet: hidden,
      title: hidden ? '' : text(c.title, TEXT_MAX),
      place: hidden ? '' : text(c.place, TEXT_MAX),
      region: region,
      where: where, photo: pic, points: points, needsHelp: c.needsHelp === true
    };
  }

  /**
   * The card that may go out today. approved: approved/{projectId} ({ cid, card, photo, v }); sent: cards/{projectId} (the church's
   * newest card, checked or not). Taking away never waits for the owner (section 5): out of the circle → nothing; the newest card
   * hidden → the approved card in its hidden form; the newest card without a photo → no photo; without a map spot → no map spot;
   * no longer asking for help → not listed as asking. No newest card at all (the owner deleted it) → nothing. A card with no
   * prayer points → nothing. Only ever less than the owner checked – never anything he has not seen.
   */
  function current(approved, sent) {
    if (!approved || !sent || sent.out !== false) return null;
    var card = Object.assign({}, approved.card || {}), photo = approved.photo;
    if (!sent.card || sent.card.discreet !== false) card.discreet = true;
    if (!sent.card || sent.card.where == null) card.where = null;
    if (!sent.card || sent.card.needsHelp !== true) card.needsHelp = false;
    if (!sent.photo) photo = '';
    var out = clean(card, photo, approved.cid);
    return out && out.points.length ? out : null;
  }

  /* ---------- the rotation ---------- */
  function seenAt(round, cid) { var s = round && round.seen && round.seen[cid]; var n = weekNo(s); return isNaN(n) ? null : n; }
  /** The oldest week any of these cards was last shown before the round's start (or the week before it): where its queue begins. */
  function oldest(round, cards, since) {
    var lo = since - 1;
    cards.forEach(function (c) { var s = seenAt(round, c.id); if (s != null && s < lo) lo = s; });
    return lo;
  }
  /** Where a card stands in this church's queue (a number of weeks; smaller comes first). Seen: the week it was last shown.
   *  Never seen: a spot of its own between the week the round's queue began and the round's start. While the round the record
   *  names is running, that beginning is the one written down when it started (round.from) – it must not move during the round. */
  function keys(seed, round, cards, since) {
    var f = round && weekNo(round.since) === since ? weekNo(round.from) : NaN;
    var lo = !isNaN(f) && f < since ? f : oldest(round, cards, since), k = {};
    cards.forEach(function (c) {
      var s = seenAt(round, c.id);
      k[c.id] = s != null ? s : lo + (since - lo) * (hash(seed + ':' + c.id) / 4294967296) * 0.999;
    });
    return k;
  }
  /** The week the current round started: when every card has been seen since round.since, a new round starts this week. */
  function startOf(seed, round, cards, week) {
    var w = weekNo(week), s = weekNo(round && round.since);
    if (isNaN(s) || s > w) s = w;
    var k = keys(seed, round, cards, s);
    return cards.some(function (c) { return k[c.id] < s; }) ? s : w;
  }
  function eligible(cards, selfCid) {
    return (cards || []).filter(function (c) { return c && CID.test(String(c.id || '')) && c.id !== selfCid && (c.points || []).length; });
  }
  function selfOf(self) { return typeof self === 'string' ? { seed: self, cid: self } : { seed: String((self || {}).seed || ''), cid: String((self || {}).cid || '') }; }

  function pick(self, round, cards, week) {
    self = selfOf(self);
    var list = eligible(cards, self.cid), w = weekNo(week);
    if (!list.length || isNaN(w)) return null;
    if (list.length === 1) return list[0].id;
    var since = startOf(self.seed, round, list, week), k = keys(self.seed, round, list, since), last = (round && round.last) || '';
    var tie = function (id) { return hash(self.seed + ':' + id); };
    return list.filter(function (c) { return c.id !== last; })
      .sort(function (a, b) { return k[a.id] - k[b.id] || tie(a.id) - tie(b.id) || (a.id < b.id ? -1 : 1); })[0].id;
  }

  /* ---------- the weekly record: which card, of which date, with the name or hidden (round.log) ---------- */
  function isMap(x) { return !!x && typeof x === 'object' && !Array.isArray(x); }
  /** A week's cards: the one shown last, and any it replaced during the week. */
  function shownIn(e) { return isMap(e) ? [e].concat(Array.isArray(e.was) ? e.was.filter(isMap) : []) : []; }
  function prune(m, w, weeks) { Object.keys(m).forEach(function (k) { var n = weekNo(isMap(m[k]) && m[k].w || k); if (isNaN(n) || w - n > weeks) delete m[k]; }); }
  /**
   * Writes down that this card is the one shown in the week w0. before: the card as it stood in the church's record until now (it may have been on
   * a phone already). A name that was out at any time that week counts as seen; a newer version is added as v2. → did anything change?
   */
  function noteShown(round, w0, card, date, before) {
    if (!isMap(round.log)) round.log = {};
    var log = round.log, parts = shownIn(log[w0]), mine = parts.filter(function (p) { return p.c === card.id; })[0], changed = false;
    var named = card.discreet === false || !!(before && before.id === card.id && before.discreet === false);
    if (!mine) { mine = { c: card.id, v: date, h: !named }; changed = true; }
    else {
      if (named && mine.h !== false) { mine.h = false; changed = true; }
      if (date && mine.v !== date && mine.v2 !== date) { mine.v2 = date; changed = true; }
      if (parts[0] !== mine) changed = true;
    }
    if (!changed) return false;
    var others = parts.filter(function (p) { return p !== mine; }).map(function (p) { var o = Object.assign({}, p); delete o.was; return o; });
    delete mine.was; if (others.length) mine.was = others;
    log[w0] = mine;
    prune(log, weekNo(w0), LOG_WEEKS); if (isMap(round.got)) prune(round.got, weekNo(w0), GOT_WEEKS);
    return true;
  }
  /** The same on a day the round is not read: only the values that must change in this week's entry – or null. A card that has just gone
   *  hidden changes nothing: its name was out this week. */
  function correction(before, card, date) {
    if (!before || !card || before.id !== card.id) return null;
    var shown = card.discreet === false, nameOut = shown && before.discreet !== false, newer = JSON.stringify(before.points || []) !== JSON.stringify(card.points);
    if (!nameOut && !newer) return null;
    var set = { c: card.id }; if (date) set.v2 = date; if (shown) set.h = false;
    return set;
  }

  /**
   * One church's two weeks. o: { self, round (null when it was not read: then nothing may be picked or recorded), cards (every
   * card that may go out today, already clean), week (today), prev (the church's turns record, or null) }.
   * Once a week's card is written, the church it belongs to is kept for that week – only its content is refreshed, or it is
   * replaced if it has gone. dates: { circle id: the approved card's date } for the weekly record (round.log).
   * → { weeks: { monday: card }, round, roundChanged, needsRound, fix: null, or { week, set } – values to change in the record's entry for this
   * week when the round was not read (its name went out, or a newer version was checked, during the week) }
   */
  function turn(o) {
    var self = selfOf(o.self), w0 = weekKey(o.week), w1 = nextWeek(o.week);
    var list = eligible(o.cards, self.cid), by = {};
    list.forEach(function (c) { by[c.id] = c; });
    var prev = (o.prev && o.prev.weeks) || {};
    var dateOf = function (c) { var v = (o.dates || {})[c.id]; return typeof v === 'string' ? v : ''; };
    var kept = function (wk) { var c = prev[wk]; return c && by[c.id] ? by[c.id] : null; };
    var now = kept(w0), next = kept(w1);
    if (next && now && next.id === now.id && list.length > 1) next = null;
    var round = o.round ? JSON.parse(JSON.stringify(o.round)) : null;
    // The round is needed to pick a card, or to record this week's card the first time the robot runs in a new week
    var needsRound = list.length > 0 && (!now || !next || weekKey(o.prev && o.prev.madeAt) !== w0);
    if (!round) {
      if (needsRound) return { weeks: null, round: null, roundChanged: false, needsRound: true, fix: null };
      var w = {}; if (now) w[w0] = now; if (next) w[w1] = next;
      var set = now ? correction(prev[w0], now, dateOf(now)) : null;
      return { weeks: w, round: null, roundChanged: false, needsRound: false, fix: set ? { week: w0, set: set } : null };
    }
    round.seen = round.seen && typeof round.seen === 'object' ? round.seen : {};
    var changed = false;
    // A run that stopped after writing this record but before the church's own (rounds are written first): the card already
    // recorded for this week is this week's card – never a second one, which would leave a card marked as shown that never was
    if (!now && round.last && round.seen[round.last] === w0 && by[round.last] && !(next && next.id === round.last)) now = by[round.last];
    // A replacement this week never takes next week's card, already promised (a church may have fetched it)
    if (!now) { var id = pick(self, round, next && list.length > 1 ? list.filter(function (c) { return c.id !== next.id; }) : list, w0); now = id ? by[id] : null; }
    if (next && now && next.id === now.id && list.length > 1) next = null;
    if (now && round.seen[now.id] !== w0) {
      var s = startOf(self.seed, round, list, w0), f = weekNo(round.from);
      // A new round (or a record from before `from` was kept): write down where its queue begins, before this week's card is recorded
      if (monday(s) !== round.since || isNaN(f) || f >= s) round.from = monday(oldest(round, list, s));
      round.since = monday(s);
      round.seen[now.id] = w0; round.last = now.id; changed = true;
    }
    // A week in which the robot did not run at all: the church's phones showed the card it had been promised, so that is written down too – with
    // the card's date only when the words are still those of the card today (otherwise its date is not known here)
    Object.keys(prev).forEach(function (k) {
      var c = prev[k], t = c && by[c.id]; if (!c || !c.id || isNaN(weekNo(k)) || weekKey(k) !== k || k >= w0 || shownIn((round.log || {})[k]).length) return;
      if (noteShown(round, k, c, t && JSON.stringify(t.points) === JSON.stringify(c.points || []) ? dateOf(t) : '', null)) changed = true;
    });
    if (now && noteShown(round, w0, now, dateOf(now), prev[w0])) changed = true;
    if (!next) { var id2 = pick(self, round, list, w1); next = id2 ? by[id2] : null; }
    var weeks = {};
    if (now) weeks[w0] = now;
    if (next) weeks[w1] = next;
    return { weeks: weeks, round: round, roundChanged: changed, needsRound: true, fix: null };
  }

  /** Churches that asked for help, without their photos: longest waiting first (the oldest card date v), never the church itself. */
  function need(entries, selfCid) {
    return (entries || []).filter(function (e) { return e && e.card && e.card.needsHelp === true && e.card.id !== selfCid; })
      .sort(function (a, b) { return String(a.v || '') < String(b.v || '') ? -1 : String(a.v || '') > String(b.v || '') ? 1 : a.card.id < b.card.id ? -1 : 1; })
      .slice(0, NEED_MAX).map(function (e) { var c = Object.assign({}, e.card); c.photo = ''; return c; });
  }

  /* ---------- answers to prayer, shared with the churches that prayed (design sections 5.6, 6.3, 6.4) ---------- */
  function dayNo(v) { var t = utc(v); return isNaN(t) ? NaN : Math.floor(t / 864e5); }
  /** Does this text hold a phone number, an email address, a link or an @name? */
  function contact(t) { return Object.keys(CONTACT).some(function (k) { return CONTACT[k].test(t); }); }
  /** Does it hold one of these names (a church's name, its town)? As Coffee.screen: more than two letters, capitals don't count. */
  function tells(t, names) { var low = t.toLowerCase(); return (names || []).some(function (n) { n = String(n || '').trim().toLowerCase(); return n.length > 2 && low.indexOf(n) >= 0; }); }
  /**
   * An answer's record as the robot reads it, checked again – the rules and the owner's click are not trusted alone.
   * → { id, pid, no: '' – it may go out | 'wait' | 'back' (sent back) | 'held' (something is wrong with it), v, days, state, point, thanks, went, n, nm, sentAt }
   */
  function answerOf(rec, going) {
    rec = rec || {};
    var id = String(rec.id || ''), a = { id: id, pid: id.split('_')[0], no: '', v: rec.v, days: [], state: rec.state, point: text(rec.point, THANKS_MAX), thanks: text(rec.thanks, THANKS_MAX),
      went: isNaN(weekNo(rec.went)) ? '' : weekKey(rec.went), n: rec.n, nm: rec.nm, sentAt: typeof rec.sentAt === 'string' ? rec.sentAt : '' };
    a.days = String(rec.on || '').split(',').filter(function (d) { return /^\d{4}-\d{2}-\d{2}$/.test(d); }).slice(0, 12);
    if (rec.wait !== false) a.no = 'wait';
    else if (rec.ok !== true) a.no = 'back';
    else if (!a.sentAt || rec.seen !== rec.sentAt || id !== rec.pid + '_' + rec.v + '_' + rec.i || !a.days.length || (a.state !== 'yes' && a.state !== 'part') || !a.point ||
      contact(a.point) || contact(a.thanks) || contact(String(rec.point)) || contact(String(rec.thanks || '')) || (going && going.v === a.v && going.card.points.indexOf(a.point) < 0)) a.no = 'held';
    return a;
  }
  /** When was this church shown a card of that church that carried the request? (its log, up to and including the week w) → null, or
   *  { week: the latest such Monday, named: did it see the name with it at any time }. Anything not plainly hidden counts as seen. */
  function sawIt(round, cid, days, w) {
    var log = isMap(round && round.log) ? round.log : {}, best = null;
    Object.keys(log).forEach(function (k) {
      var n = weekNo(k); if (isNaN(n) || n > w) return;
      shownIn(log[k]).forEach(function (p) {
        if (p.c !== cid || (days.indexOf(p.v) < 0 && days.indexOf(p.v2) < 0)) return;
        best = { week: best && best.week > k ? best.week : k, named: !!(best && best.named) || p.h !== true };
      });
    });
    return best;
  }
  /** One answer exactly as one church is given it. card: the sending church's, from clean(). Hidden form: no name, no town, a wide region only. */
  function itemOf(id, card, a, hidden, week, from) {
    hidden = hidden || card.discreet !== false;
    return { id: id, discreet: hidden, title: hidden ? '' : card.title, place: hidden ? '' : card.place, region: hidden && REGIONS.indexOf(card.region) < 0 ? 'the world' : card.region,
      point: a.point, state: a.state, thanks: a.thanks, week: week, from: from };
  }
  /**
   * Who is given which answer. New answers are given out only when every church's round was read (the first run of a week); on other days what is
   * already in each church's record stays, with today's words, unless it must go. Taking away never waits.
   * o: { answers: [every thanks/ record, with its id], going: { project id: { card (clean: as it goes out today), v (its date) } }, has: { project
   *   id: true – it has a card in the office, going out or not }, names: { project id: [its name, its town] }, week: today,
   *   churches: [{ id, key, round: its round after this run's turn (with this week's log) or null when it was not read, items: what its record holds now }],
   *   itemId: function (key, answer id) → 12 hex characters }. A round that is given an answer gets it in round.got (the true record).
   * → { items: { church id: [ { id, discreet, title, place, region, point, state, thanks, week, from } ] – newest first, at most 30 },
   *   gave: { church id: true – its round changed }, marks: [{ id, went, n, nm, to: [church ids whose round must be written first] }],
   *   remove: [ids of records to delete], count: { waiting, back, held, out, given, down } }
   */
  function thanks(o) {
    var w = weekNo(o.week), w0 = weekKey(o.week), today = dayNo(o.week), churches = o.churches || [], going = o.going || {}, has = o.has || {};
    var full = churches.length > 0 && churches.every(function (c) { return !!c.round; });
    var out = { items: {}, gave: {}, marks: [], remove: [], count: { waiting: 0, back: 0, held: 0, out: 0, given: 0, down: 0 } }, live = [], outNow = {};
    var fresh = function (monday) { var n = w - weekNo(monday); return n >= 0 && n < SHOW_WEEKS; };
    var tell = {};   // its thank-you line names the church: never in hidden form
    (o.answers || []).forEach(function (rec) {
      var a = answerOf(rec, going[String((rec || {}).id || '').split('_')[0]]);
      if (!has[a.pid] || (a.went ? today - dayNo(a.went) >= DELETE_DAYS : today - dayNo(a.sentAt) >= NEVER_DAYS)) { out.remove.push(a.id); return; }
      if (a.no) { out.count[a.no === 'wait' ? 'waiting' : a.no]++; return; }
      if (!going[a.pid]) return;   // out of the circle, or not confirmed: kept in the office, shown nowhere
      tell[a.id] = tells(a.thanks, (o.names || {})[a.pid]);
      if (tell[a.id] && going[a.pid].card.discreet !== false) { out.count.held++; return; }
      if (a.went && a.n !== 0 && fresh(a.went)) outNow[a.pid] = (outNow[a.pid] || 0) + 1;
      live.push(a);
    });
    live.sort(function (a, b) { return a.sentAt < b.sentAt ? -1 : a.sentAt > b.sentAt ? 1 : a.id < b.id ? -1 : 1; });
    // What each church holds now, by the item's id
    var rows = churches.map(function (c) {
      var had = {}; (Array.isArray(c.items) ? c.items : []).forEach(function (x) { if (x && x.id) had[x.id] = x; });
      if (c.round && !isMap(c.round.got) && live.length) c.round.got = {};
      return { c: c, had: had, any: Object.keys(had).length > 0, list: [] };
    });
    live.forEach(function (a) {
      var A = going[a.pid], hiddenNow = A.card.discreet !== false, saw = {}, seenName = a.nm === true;
      if (full) rows.forEach(function (r) {
        if (r.c.id === a.pid) return;
        var s = sawIt(r.c.round, A.card.id, a.days, w), g = r.c.round.got[a.id];
        if (s) saw[r.c.id] = s;
        if ((s && s.named) || (g && g.h !== true)) seenName = true;
      });
      // Hidden today: nobody has it if any church saw the name with this request. On a day the rounds are not read, only what the last full run
      // wrote (nm) can say so; until it has, nothing stays (the next full run puts it back).
      var nobody = hiddenNow && (full ? seenName : a.nm !== false);
      var mayNew = full && !a.went && !nobody && (outNow[a.pid] || 0) < CHURCH_MAX, skipped = 0, news = 0, held = 0;
      if (!nobody) rows.forEach(function (r) {
        if (r.c.id === a.pid || (!r.c.round && !r.any)) return;
        var id = o.itemId(r.c.key, a.id), old = r.had[id], g = r.c.round ? r.c.round.got[a.id] : old ? { w: old.from, h: old.discreet } : null, isNew = false;
        if (!g) {
          if (!mayNew || !saw[r.c.id]) return;
          g = { w: w0, h: hiddenNow || !saw[r.c.id].named }; isNew = true;
        }
        var hidden = hiddenNow || g.h !== false;
        if (!fresh(g.w)) return;
        if (hidden && tell[a.id]) { if (isNew) skipped++; return; }
        var s = old ? { week: old.week } : r.c.round ? sawIt(r.c.round, A.card.id, a.days, weekNo(g.w)) : null;
        r.list.push({ a: a, isNew: isNew, g: g, item: itemOf(id, A.card, a, hidden, s && !isNaN(weekNo(s.week)) ? s.week : g.w, g.w) });
        held++; if (isNew) news++;
      });
      a.full = full && !a.went && (nobody || mayNew); a.name = seenName; a.nobody = nobody;
      if (a.full && skipped && !news) { a.full = false; out.count.held++; }
      if (held && !a.went) outNow[a.pid] = (outNow[a.pid] || 0) + 1;
    });
    var visible = {};
    rows.forEach(function (r) {
      r.list.sort(function (x, y) { x = x.item; y = y.item; return x.from !== y.from ? (x.from < y.from ? 1 : -1) : x.week !== y.week ? (x.week < y.week ? 1 : -1) : x.id < y.id ? -1 : 1; });
      r.list = r.list.slice(0, ITEMS_MAX);
      r.list.forEach(function (x) {
        visible[x.a.id] = 1;
        if (x.isNew) { r.c.round.got[x.a.id] = { w: x.g.w, h: x.g.h }; out.gave[r.c.id] = true; out.count.given++; }
        delete r.had[x.item.id];
      });
      out.count.down += Object.keys(r.had).length;
      out.items[r.c.id] = r.list.map(function (x) { return x.item; });
    });
    out.count.out = Object.keys(visible).length;
    // Last: what the sending church is told, and whether its name was out with the request (kept true once it is)
    if (full) live.forEach(function (a) {
      var to = rows.filter(function (r) { return r.c.id !== a.pid && r.c.round.got[a.id]; }).map(function (r) { return r.c.id; });
      if (a.full) out.marks.push({ id: a.id, went: w0, n: a.nobody ? 0 : to.length, nm: a.name, to: to });
      else if (a.went && a.name && a.nm !== true) out.marks.push({ id: a.id, went: a.went, n: a.n, nm: true, to: [] });
    });
    return out;
  }

  var Circle = { clean: clean, current: current, pick: pick, turn: turn, need: need, thanks: thanks, weekKey: weekKey, nextWeek: nextWeek, hash: hash,
    NEED_MAX: NEED_MAX, PHOTO_MAX: PHOTO_MAX, CID: CID, CONTACT: CONTACT, REGIONS: REGIONS };
  if (typeof module !== 'undefined' && module.exports) module.exports = Circle;
  return Circle;
})();
