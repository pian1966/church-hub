/*
 * Church & Trellis – the Community board and the Marketplace share one way of being looked after: the keepers.
 * This file is the rules of it (pure: no DOM, no Store), used by js/mod-board.js and js/mod-market.js through
 * js/community-ui.js. Tested with node: tests/community.test.js. The plan: docs/COMMUNITY-PLAN.md parts 2 and 3.
 *
 * How it works (decided 19 Nov 2026):
 *  - Someone pins a notice (board/{id}) or lists something (market/{id}). It is "waiting": only they and the keepers see it.
 *  - A keeper approves it (live, for 30 days), asks for a change (change: a kind note goes back) or declines it (declined).
 *    Keepers (js/access.js JOBS.keepers): at first the pastors, the Administrators and the church secretary; the
 *    Administrator chooses others (settings.keepers.board / .market). A keeper must be a Church Partner or on the staff.
 *  - Changing a notice or listing sends it back to the keepers – except marking it sorted / sold, or lowering a price.
 *  - What goes back to a keeper says what happened to it: while it waits, its note holds a short record (changeNote) of where it came from
 *    (up, ended, asked to change, declined) and what each changed box said before. changes() reads it for the keepers. A keeper's
 *    decision replaces it, so nothing old is kept after that. No record: it is new.
 *  - "Sorted, thank you!" / "Sold" shows a stamp across it for a day, then it goes.
 *  - A few days before it ends the poster is reminded and can renew it, twice.
 *  - Once it has ended only its poster still has it, labelled "Ended", under My notices / My listings. They are told on Home and in
 *    Messages for 14 days (endedLately; js/notes.js ended) and can put it up again in one tap: straight away while a renewal is
 *    left (renew: its words are unchanged and a keeper approved them), else through a keeper (askAgain).
 *  - A notice on the board may carry its own last day (make, f.until: for an event, say), at most 30 days ahead. It is kept in endsAt as the
 *    very end of that day (chosen), so no field is added; approving keeps it, and as its end was meant, nobody is asked to renew it.
 *  - Everything ended is deleted 30 days after it ended (goneAt, tidy).
 *  - Contact is a private message to the poster (Messages, about: 'board' | 'market'), never a public thread.
 *  - Anyone may report a live one: the keepers see the reports.
 *
 * A notice:  { kind, title, body, phone, personId, name, status, endsAt, renews, note, by, decidedAt, doneAt, reports, createdAt, updatedAt }
 * A listing: the same, plus { price, offer, condition, category, area, photos, thumb } (no phone: contact through Messages).
 *   status: 'waiting' | 'live' | 'change' (asked for a change) | 'declined' | 'done' (sorted / sold)
 *   endsAt, decidedAt, doneAt: milliseconds; renews: how many times it was renewed; reports: the person ids who reported it.
 * Its photos (up to 3, small JPEGs) are kept apart in marketPhotos/{id} = { data: [..] }, fetched only when it is opened.
 *
 * POPIA: purpose – people of the church helping one another; the poster chooses to share what they write (their first name
 * shows to signed-in Church Partners and staff; a phone number only if they add one); deleted 30 days after it ends;
 * keepers' decisions are kept on the item (by, decidedAt) and in the audit log.
 */
var Community = (function () {
  'use strict';
  var TX = function (s) { return s; };   // a text kept in a list, translated where it is shown (the language test checks it)
  var DAY = 864e5, DAYS = 30, KEEP = 30, RENEWS = 2, REMIND = 4, STAMP = 1, TOLD = 14;   // days (RENEWS: times)

  /* ---------- the kinds of notice and listing ---------- */
  // [id, name, a hint for the box, the sticky note's colour]
  var BOARD_KINDS = [
    ['need', TX('I need help'), TX('e.g. I need a plumber, or a lift to church from Hilton'), '#FFE27A'],
    ['offer', TX('I can offer'), TX('e.g. Spare time on Tuesdays – happy to help with shopping'), '#B9EBA8'],
    ['notice', TX('Notice'), TX('e.g. Lost: a blue umbrella after the 10am service'), '#A9D8F5'],
    ['thanks', TX('Thank you'), TX('e.g. Thank you to everyone who brought meals this week!'), '#E3C3F2']
  ];
  var MARKET_KINDS = [['sale', TX('For sale')], ['wanted', TX('Wanted')], ['free', TX('Free')]];
  var CATEGORIES = [['furniture', TX('Furniture')], ['children', TX('Children')], ['clothing', TX('Clothing')], ['vehicles', TX('Vehicles')],
    ['electronics', TX('Electronics')], ['books', TX('Books')], ['household', TX('Household')], ['garden', TX('Garden')], ['other', TX('Other')]];
  var CONDITIONS = [['new', TX('New')], ['likenew', TX('Like new')], ['good', TX('Good')], ['used', TX('Well used')]];
  var MAX = { title: 80, body: 600, marketBody: 1000, phone: 30, area: 60, note: 300, name: 60, photos: 3 };
  var PART_IDS = ['board', 'market'];

  function kindsOf(part) { return part === 'market' ? MARKET_KINDS : BOARD_KINDS; }
  function kind(part, id) { var ks = kindsOf(part); return ks.filter(function (k) { return k[0] === id; })[0] || ks[0]; }
  function text(s, n) { return String(s == null ? '' : s).replace(/\s+$/g, '').replace(/^\s+/, '').slice(0, n); }
  function oneLine(s, n) { return text(String(s == null ? '' : s).replace(/\s+/g, ' '), n); }
  function firstName(p) { return oneLine((p && (p.preferredName || p.firstName)) || '', MAX.name); }

  /* ---------- where an item stands ---------- */
  /** Its 30 days are over: only its poster still has it (My notices / My listings), until it is put up again or deleted. */
  function ended(x, now) { return !!x && x.status === 'live' && (+x.endsAt || 0) <= now; }
  function isLive(x, now) { return !!x && x.status === 'live' && (+x.endsAt || 0) > now; }
  /** Sorted / sold within the last day: still on the board with its stamp. */
  function stamped(x, now) { return !!x && x.status === 'done' && now - (+x.doneAt || 0) < STAMP * DAY; }
  function mine(x, who) { return !!x && !!who && (who.ids || [who.id]).indexOf(x.personId) >= 0; }
  /** The very end of a day ('yyyy-mm-dd') on this device's clock, in ms; 0 when it isn't a date. */
  function endOf(day) { var m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(String(day || '')); return m ? new Date(+m[1], m[2] - 1, +m[3], 23, 59, 59, 999).getTime() : 0; }
  /** Did its poster choose the last day themselves? Such an endsAt is the last millisecond of a day, so of a quarter of an hour in any time
   *  zone; one the app works out (now + 30 days) practically never is. */
  function chosen(x) { return !!x && (+x.endsAt || 0) > 0 && (+x.endsAt + 1) % 9e5 === 0; }
  /** What one person sees on the board / in the marketplace: everything live, the stamped ones, and their own that
   *  wait for a keeper, need a change or were declined. Their own ended ones are only under My notices / My listings (own). */
  function shown(items, who, now) {
    return (items || []).filter(function (x) { return isLive(x, now) || stamped(x, now) || (mine(x, who) && x.status !== 'done' && !ended(x, now)); })
      .sort(function (a, b) { return order(b) - order(a); });
  }
  function order(x) { return +x.decidedAt || Date.parse(String(x.createdAt || '').replace(' ', 'T')) || 0; }
  /** Waiting for a keeper, oldest first (the keepers' "Waiting for approval"). */
  function waiting(items) { return (items || []).filter(function (x) { return x.status === 'waiting'; }).sort(function (a, b) { return order(a) - order(b); }); }
  /** Live ones someone reported, most reports first. */
  function reported(items, now) { return (items || []).filter(function (x) { return isLive(x, now) && (x.reports || []).length; }).sort(function (a, b) { return b.reports.length - a.reports.length; }); }
  /** The latest few live ones (Home and Me): newest first. */
  function latest(items, now, n) { return (items || []).filter(function (x) { return isLive(x, now); }).sort(function (a, b) { return order(b) - order(a); }).slice(0, n || 3); }
  /** My own ones that need me: asked for a change, or ending within a few days (and still renewable). */
  function needsMe(items, who, now) {
    return (items || []).filter(function (x) { return mine(x, who) && (x.status === 'change' || ending(x, now)); });
  }
  /** A person's own ones (My notices, My listings): the ones that need them first – asked for a change, ending soon, or ended –, then the newest. */
  function own(items, who, now) {
    var needs = function (x) { return x.status === 'change' || ending(x, now) || (ended(x, now) && !chosen(x)) ? 1 : 0; };
    return (items || []).filter(function (x) { return mine(x, who); }).sort(function (a, b) { return needs(b) - needs(a) || ((b.createdAt || '') < (a.createdAt || '') ? -1 : (b.createdAt || '') > (a.createdAt || '') ? 1 : 0); });
  }
  /** My own ones that ended in the last 14 days: I am told, on Home and in Messages – not when I chose its last day myself. */
  function endedLately(items, who, now) { return (items || []).filter(function (x) { return mine(x, who) && ended(x, now) && !chosen(x) && now - (+x.endsAt || 0) < TOLD * DAY; }); }
  /** When an ended one is deleted (ms). */
  function goneAt(x) { return (+x.endsAt || 0) + KEEP * DAY; }
  function ending(x, now) { return isLive(x, now) && !chosen(x) && (+x.endsAt - now) < REMIND * DAY && (+x.renews || 0) < RENEWS; }
  function daysLeft(x, now) { return Math.max(0, Math.ceil(((+x.endsAt || 0) - now) / DAY)); }
  /** The ids to delete now: ended, sorted / sold or declined more than 30 days ago (POPIA: keep no longer than needed). */
  function tidy(items, now) {
    return (items || []).filter(function (x) {
      var since = x.status === 'live' ? +x.endsAt : x.status === 'done' ? +x.doneAt : x.status === 'declined' ? +x.decidedAt : 0;
      return !!since && since <= now && now - since > KEEP * DAY;
    }).map(function (x) { return x.id; });
  }

  /* ---------- making and changing one ---------- */
  /**
   * A new notice or listing, waiting for a keeper; or { error }: 'title', 'price', 'rules' (the Marketplace rules weren't accepted), 'until' (its last day
   * is not from today to 30 days ahead).
   * f = what they typed; me = the person posting.
   */
  function make(part, f, me, now) {
    f = f || {};
    var x = { kind: kind(part, f.kind)[0], title: oneLine(f.title, MAX.title), body: text(f.body, part === 'market' ? MAX.marketBody : MAX.body),
      personId: me.id, name: firstName(me), status: 'waiting', endsAt: now + DAYS * DAY, renews: 0, note: '', by: '', decidedAt: 0, doneAt: 0, reports: [] };
    if (!x.title) return { error: 'title' };
    if (part === 'board' && f.until) {
      var end = endOf(f.until); if (!(end > now) || end > endOfDays(now)) return { error: 'until' };
      x.endsAt = end;
    }
    if (part === 'market') {
      if (!f.rulesOk) return { error: 'rules' };
      var price = x.kind === 'free' ? 0 : parsePrice(f.price);
      if (x.kind === 'sale' && !(price > 0) && !f.offer) return { error: 'price' };
      x.price = price >= 0 ? price : 0; x.offer = x.kind === 'sale' && !!f.offer;
      x.condition = (CONDITIONS.filter(function (c) { return c[0] === f.condition; })[0] || CONDITIONS[2])[0];
      x.category = (CATEGORIES.filter(function (c) { return c[0] === f.category; })[0] || CATEGORIES[CATEGORIES.length - 1])[0];
      x.area = oneLine(f.area, MAX.area); x.photos = Math.max(0, Math.min(MAX.photos, +f.photos || 0)); x.thumb = String(f.thumb || '');
    } else x.phone = oneLine(f.phone, MAX.phone).replace(/[^0-9+ ()-]/g, '');
    return x;
  }
  /** The end of the last day that may be chosen: 30 days ahead. */
  function endOfDays(now) { var d = new Date(now); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + DAYS, 23, 59, 59, 999).getTime(); }
  /** Their own one, changed: back to the keepers (unless only the price went down on a listing that is still up). */
  function edit(part, old, f, me, now) {
    var x = make(part, Object.assign({ rulesOk: true }, f), me, now); if (x.error) return x;
    var keep = { id: old.id, createdAt: old.createdAt, renews: +old.renews || 0, reports: [] };
    if (part === 'market' && isLive(old, now) && !f.newPhotos && onlyCheaper(old, x)) return Object.assign({}, old, { price: x.price });
    Object.assign(x, keep, { endsAt: old.status === 'live' && !f.until && !chosen(old) ? +old.endsAt : x.endsAt });
    x.note = changeNote(part, old, x, now, f.newPhotos);
    return x;
  }

  /* ---------- what was changed, for the keepers ---------- */
  var BOXES = { board: ['kind', 'title', 'phone', 'until'], market: ['kind', 'title', 'price', 'offer', 'condition', 'category', 'area'] };   // body and photos apart
  function box(x, k) { return k === 'until' ? (chosen(x) ? +x.endsAt : 0) : k === 'price' ? +x.price || 0 : k === 'offer' ? !!x.offer : String(x[k] == null ? '' : x[k]); }
  /** The record on one that waits, or null: { from, ask, by, was: { box: what it said }, text: [start, end, the words that were there, cut?], photos }. */
  function recordOf(x) {
    if (!x || x.status !== 'waiting' || String(x.note || '').charAt(0) !== '{') return null;
    try { var r = JSON.parse(x.note); return r && ['new', 'live', 'ended', 'change', 'declined'].indexOf(r.from) >= 0 ? r : null; } catch (e) { return null; }
  }
  /** Where two texts differ, in whole words: [letters the same at the start, at the end, what stood between them]. */
  function between(a, b) {
    var i = 0, j = 0, n = Math.min(a.length, b.length);
    while (i < n && a[i] === b[i]) i++;
    while (i > 0 && !(/\s/.test(a[i - 1]))) i--;
    while (j < n - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
    while (j > 0 && !(/\s/.test(a[a.length - j]))) j--;
    return [i, j, a.slice(i, a.length - j)];
  }
  /** The record for one that goes back to the keepers: against what a keeper last saw, also when it is changed again while it waits. */
  function changeNote(part, old, x, now, newPhotos) {
    var r = recordOf(old), base = Object.assign({}, old), lost = false;
    if (old.status === 'waiting' && (!r || r.from === 'new')) return '';   // no keeper has seen it yet: still simply new
    var y = { from: r ? r.from : ended(old, now) ? 'ended' : old.status };
    if (r) {
      Object.keys(r.was || {}).forEach(function (k) { if (k === 'until') base.endsAt = r.was.until; else base[k] = r.was[k]; });
      if (Array.isArray(r.text)) { if (r.text[3]) lost = true; else base.body = old.body.slice(0, r.text[0]) + r.text[2] + old.body.slice(old.body.length - r.text[1]); }
      if (r.ask) { y.ask = r.ask; y.by = r.by; }
    } else if ((old.status === 'change' || old.status === 'declined') && old.note) { y.ask = String(old.note); y.by = oneLine(old.by, 30); }
    BOXES[part].forEach(function (k) { if (box(base, k) !== box(x, k)) (y.was = y.was || {})[k] = box(base, k); });
    if (lost) y.text = [0, 0, '', 1];
    else if (String(base.body || '') !== x.body) y.text = between(String(base.body || ''), x.body);
    if (part === 'market' && ((r && r.photos) || newPhotos || (+old.photos || 0) !== x.photos)) y.photos = 1;
    return fit(y);
  }
  /** As text of at most 300 letters (the rules allow no more): the old words are shortened first, then what the keeper asked. */
  function fit(y) {
    var s = JSON.stringify(y), cut = function (t, over) { return t.slice(0, Math.max(0, t.length - over - 1)); };
    while (s.length > MAX.note && y.text && y.text[2]) { y.text = [y.text[0], y.text[1], cut(y.text[2], s.length - MAX.note), 1]; s = JSON.stringify(y); }
    while (s.length > MAX.note && y.ask) { y.ask = cut(y.ask.replace(/…$/, ''), s.length - MAX.note + 1); if (y.ask) y.ask += '…'; s = JSON.stringify(y); }
    ['area', 'phone', 'title'].forEach(function (k) { while (s.length > MAX.note && y.was && y.was[k]) { y.was[k] = cut(y.was[k], s.length - MAX.note); s = JSON.stringify(y); } });
    return s;
  }
  /**
   * What a keeper is told about one that waits: { from: 'new' | 'live' | 'ended' | 'change' | 'declined', ask, by, rows: [{ box, was, now, cut }] }.
   * Each row is one changed box: kind, title, body (only the words that differ), phone, until (ms, 0: thirty days), price, offer, condition,
   * category, area, photos (no was or now).
   */
  function changes(part, x) {
    var r = recordOf(x); if (!r) return { from: 'new', ask: '', by: '', rows: [] };
    var rows = BOXES[part].filter(function (k) { return r.was && k in r.was; }).map(function (k) { return { box: k, was: r.was[k], now: box(x, k) }; }), t = r.text, b = String(x.body || '');
    if (Array.isArray(t)) rows.push({ box: 'body', was: String(t[2] || ''), now: b.slice(+t[0] || 0, b.length - (+t[1] || 0)), cut: !!t[3] });
    if (r.photos) rows.push({ box: 'photos' });
    return { from: r.from, ask: String(r.ask || ''), by: String(r.by || ''), rows: rows };
  }
  function onlyCheaper(old, x) {
    var same = ['kind', 'title', 'body', 'offer', 'condition', 'category', 'area', 'photos', 'thumb'].every(function (k) { return JSON.stringify(old[k]) === JSON.stringify(x[k]); });
    return same && x.price < (+old.price || 0);
  }
  /** "R 1 250", "1250", "1,250.00" → 1250 (–1 when it isn't a price). */
  function parsePrice(s) {
    var t = String(s == null ? '' : s).replace(/[^0-9.,]/g, '');
    if (!t) return -1;
    if (/,\d{1,2}$/.test(t) && t.indexOf('.') < 0) t = t.replace(',', '.');
    t = t.replace(/,/g, '');
    var n = parseFloat(t); return isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : -1;
  }
  /**
   * A keeper's decision: 'approve' (live for 30 days from now, or until the last day its poster chose; { error: 'over' } once that has passed), 'change' (with a note: what to change) or 'decline' (with a
   * kind reason). Returns the item as it should be saved, or { error: 'note' } when a note is needed.
   */
  function decide(x, action, note, keeper, now) {
    note = text(note, MAX.note);
    if ((action === 'change' || action === 'decline') && !note) return { error: 'note' };
    var y = Object.assign({}, x, { note: action === 'approve' ? '' : note, by: firstName(keeper) || 'Keeper', decidedAt: now, reports: [] });
    if (action === 'approve' && chosen(x) && +x.endsAt <= now) return { error: 'over' };
    if (action === 'approve') { y.status = 'live'; if (!chosen(x)) y.endsAt = now + DAYS * DAY; }
    else y.status = action === 'change' ? 'change' : 'declined';
    return y;
  }
  /** Sorted, thank you! / Sold / Found: a stamp across it for a day, then gone. */
  function done(x, now) { return Object.assign({}, x, { status: 'done', doneAt: now }); }
  /** Another 30 days (twice at most), whether it is still up or has ended. null when it can't be renewed. */
  function renew(x, now) {
    if (!x || x.status !== 'live' || (+x.renews || 0) >= RENEWS) return null;
    return Object.assign({}, x, { endsAt: now + DAYS * DAY, renews: (+x.renews || 0) + 1 });
  }
  /** An ended one already renewed twice: unchanged, back to the keepers (as a change is). null when it hasn't ended, or can still be renewed. */
  function askAgain(x, now) {
    if (!ended(x, now) || (+x.renews || 0) < RENEWS) return null;
    return Object.assign({}, x, { status: 'waiting', endsAt: now + DAYS * DAY, note: fit({ from: 'ended' }), by: '', decidedAt: 0, reports: [] });
  }
  /** Someone reports it to the keepers (once each). null when they already did, or it isn't live. */
  function report(x, pid, now) {
    if (!isLive(x, now) || !pid || (x.reports || []).indexOf(pid) >= 0) return null;
    return Object.assign({}, x, { reports: (x.reports || []).concat([pid]).slice(0, 50) });
  }
  /** A sticky note's slant, the same every time for the same notice: −3° … +3°. */
  function tilt(id) {
    var h = 0, s = String(id || ''); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
    return (Math.abs(h) % 13 - 6) / 2;
  }

  /* ---------- messages (Messages, js/messages.js: kind 'direct', about 'board' | 'market') ---------- */
  /**
   * A private message to the person who posted it: from someone who can help or is interested, or from a keeper about their
   * decision. Returns a message ready to save, or { error }.
   */
  function message(part, x, from, title, body) {
    body = text(body, 4000);
    if (!x || !from || !from.id || x.personId === from.id) return { error: 'nobody' };
    if (!body) return { error: 'empty' };
    return { kind: 'direct', groupId: '', audience: oneLine(x.name, 100), some: false, replyTo: '', about: part, aboutId: x.id,
      title: oneLine(title, 120), body: body, fromId: from.id, fromName: oneLine(((from.preferredName || from.firstName || '') + ' ' + (from.lastName || '')), 100),
      to: [x.personId], deliveredBy: [from.id], readBy: [from.id] };
  }

  return { DAY: DAY, DAYS: DAYS, KEEP: KEEP, RENEWS: RENEWS, REMIND: REMIND, TOLD: TOLD, MAX: MAX, PART_IDS: PART_IDS,
    BOARD_KINDS: BOARD_KINDS, MARKET_KINDS: MARKET_KINDS, CATEGORIES: CATEGORIES, CONDITIONS: CONDITIONS, kindsOf: kindsOf, kind: kind,
    isLive: isLive, ended: ended, stamped: stamped, mine: mine, shown: shown, waiting: waiting, reported: reported, latest: latest,
    needsMe: needsMe, own: own, endedLately: endedLately, goneAt: goneAt, chosen: chosen, endOfDays: endOfDays, ending: ending, daysLeft: daysLeft, tidy: tidy,
    make: make, edit: edit, changes: changes, parsePrice: parsePrice, decide: decide, done: done, renew: renew, askAgain: askAgain, report: report, tilt: tilt, message: message, firstName: firstName };
})();
if (typeof module !== 'undefined') module.exports = Community;
