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
 *   turn({ self, round, cards, week, prev }) → { weeks, round, roundChanged }: this Monday's and next Monday's card, and the
 *                                       church's true record of what it has been shown (rounds/{projectId}).
 *   need(entries, selfCid)           → up to 12 cards (without photos) of churches that asked for help, longest waiting first.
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
 * Monday this round began, from: 'yyyy-mm-dd' – the oldest Monday in the queue when it began (kept with since) }. */
var Circle = (function () {
  'use strict';
  var NEED_MAX = 12, POINT_MAX = 160, POINTS = 2, TEXT_MAX = 120, REGION_MAX = 40, PHOTO_MAX = 60000;
  var CID = /^[A-Za-z0-9_-]{16}$/;
  var PHOTO = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/;
  // Every name Coffee.region() in js/coffee.js can give (its REGION list, the continents in js/countries.js, "the Americas" and "the
  // world"). Kept here, because this file uses none of the app's files; tests/circle-rules.test.js fails if a name is missing.
  var REGIONS = ['North Africa', 'West Africa', 'East Africa', 'Central Africa', 'Southern Africa', 'the Middle East', 'Central Asia', 'South Asia', 'East Asia',
    'Southeast Asia', 'Latin America', 'Europe', 'North America', 'Oceania', 'Africa', 'Asia', 'the Americas', 'the world'];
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

  /**
   * One church's two weeks. o: { self, round (null when it was not read: then nothing may be picked or recorded), cards (every
   * card that may go out today, already clean), week (today), prev (the church's turns record, or null) }.
   * Once a week's card is written, the church it belongs to is kept for that week – only its content is refreshed, or it is
   * replaced if it has gone. → { weeks: { monday: card }, round, roundChanged, needsRound }
   */
  function turn(o) {
    var self = selfOf(o.self), w0 = weekKey(o.week), w1 = nextWeek(o.week);
    var list = eligible(o.cards, self.cid), by = {};
    list.forEach(function (c) { by[c.id] = c; });
    var prev = (o.prev && o.prev.weeks) || {};
    var kept = function (wk) { var c = prev[wk]; return c && by[c.id] ? by[c.id] : null; };
    var now = kept(w0), next = kept(w1);
    if (next && now && next.id === now.id && list.length > 1) next = null;
    var round = o.round ? JSON.parse(JSON.stringify(o.round)) : null;
    // The round is needed to pick a card, or to record this week's card the first time the robot runs in a new week
    var needsRound = list.length > 0 && (!now || !next || weekKey(o.prev && o.prev.madeAt) !== w0);
    if (!round) {
      if (needsRound) return { weeks: null, round: null, roundChanged: false, needsRound: true };
      var w = {}; if (now) w[w0] = now; if (next) w[w1] = next;
      return { weeks: w, round: null, roundChanged: false, needsRound: false };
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
    if (!next) { var id2 = pick(self, round, list, w1); next = id2 ? by[id2] : null; }
    var weeks = {};
    if (now) weeks[w0] = now;
    if (next) weeks[w1] = next;
    return { weeks: weeks, round: round, roundChanged: changed, needsRound: true };
  }

  /** Churches that asked for help, without their photos: longest waiting first (the oldest card date v), never the church itself. */
  function need(entries, selfCid) {
    return (entries || []).filter(function (e) { return e && e.card && e.card.needsHelp === true && e.card.id !== selfCid; })
      .sort(function (a, b) { return String(a.v || '') < String(b.v || '') ? -1 : String(a.v || '') > String(b.v || '') ? 1 : a.card.id < b.card.id ? -1 : 1; })
      .slice(0, NEED_MAX).map(function (e) { var c = Object.assign({}, e.card); c.photo = ''; return c; });
  }

  var Circle = { clean: clean, current: current, pick: pick, turn: turn, need: need, weekKey: weekKey, nextWeek: nextWeek, hash: hash,
    NEED_MAX: NEED_MAX, PHOTO_MAX: PHOTO_MAX, CID: CID };
  if (typeof module !== 'undefined' && module.exports) module.exports = Circle;
  return Circle;
})();
