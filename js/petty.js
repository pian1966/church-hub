/*
 * Church & Trellis – Petty cash: the rules (docs/PETTY-CASH-PLAN.md). Pure: no DOM, no Store. Tested: tests/petty.test.js.
 *
 * The one source of truth for money and approvals: the screens (js/mod-petty.js) ask Petty for every balance and every
 * "may this person approve this?", and the database rules (firestore.rules, "Petty cash") enforce the same decisions.
 * Keep the two in step: tests/rules.test.mjs checks the rules, this file's tests check these functions.
 *
 * Amounts are whole cents (R12.50 = 1250), never fractions, so totals never drift.
 *
 * A tin  (pettyTins/{id}):    name, kind 'shared'|'personal', users [person ids], float, low, selfApprove (true|false|absent =
 *                             the church's setting), colour, active, and the running total: cash, steps, lastEntry.
 * An entry (pettyEntries/{id}): tin, type 'spend'|'topup'|'adjust'|'transfer', kind 'cash'|'paid' (spends) or 'short'|'over' (an adjustment
 *                             after a cash count: less or more cash than expected), taken (cash taken from the tin, 'cash'
 *                             spends), amount (what it really cost; a top-up's amount), what, category, date 'YYYY-MM-DD',
 *                             by (who spent it, or who put the top-up in), status, keeperOk / secondOk (who approved: a person
 *                             id or ''), slipAt (when the slip photo was added), slipLost { by, reason, at }, note, backNote
 *                             (why it was sent back), voidBy / voidReason, paidBy (who paid back a reimbursement), belowZero,
 *                             step (links the entry to the tin's running total – see effect()).
 *                             A transfer (stage 3) moves cash from tin to toTin: amount, note (why), by (the Keeper or
 *                             Administrator who recorded it), keeperOk / secondOk, and toStep (links it to toTin's total).
 *
 * Statuses: draft (being filled in) → cash-out ("I took cash", slip to follow: the cash has left the tin) → waiting (sent for
 * approval; needs the slip photo) → approved → reimbursed ("I paid": the Keeper paid them back). sent-back: the Keeper asked
 * for something (back to the person). voided: a mistake, with a reason – it no longer counts. Top-ups are approved at once.
 * An adjustment waits for an Administrator (not whoever recorded it) and moves the cash only once approved.
 *
 * A month (pettyMonths/{tin}_{YYYY-MM}), stage 2: tin, month, expected (the tin's running total when the cash was counted), counted,
 * difference (counted − expected), closedBy, closedAt, note (why it differs), adjust (the adjustment's entry id, when it differs),
 * confirmedBy { by, at } (the second person: an Administrator or Council member – the Treasurer is on the Council – never whoever
 * closed it). Closing a month sets tin.closedTo = 'YYYY-MM': from then on nothing dated in or before that month can be recorded,
 * changed or voided (a mistake found later is put right in the current month).
 */
var Petty = (function () {
  'use strict';

  var LEVEL = 50000;                 // R500: over this a second approver is needed (settings.pettyLevel)
  var KEEP_YEARS = 5;                // how long petty cash records are kept (settings.pettyKeepYears; the Treasurer confirms)
  var STATUSES = ['draft', 'cash-out', 'waiting', 'sent-back', 'approved', 'reimbursed', 'voided'];
  var TYPES = ['spend', 'topup', 'adjust', 'transfer'];
  var CATEGORIES = ['Stationery and printing', 'Refreshments', 'Cleaning and maintenance', 'Travel and fuel', 'Children’s ministry', 'Hospitality and gifts', 'Other'];

  function st(settings) { return settings || {}; }
  /** The second-approver level in cents. */
  function level(settings) { var v = st(settings).pettyLevel; return typeof v === 'number' && v >= 0 ? Math.round(v) : LEVEL; }
  function keepYears(settings) { var v = st(settings).pettyKeepYears; return typeof v === 'number' && v >= 1 ? v : KEEP_YEARS; }
  /**
   * May people approve their own spends on this tin? The tin's own choice (stage 3: Administrators and the Rector set it per tin –
   * on for this tin, or off for this tin), else the church's (off unless switched on). A tin with no choice follows the church.
   */
  function selfOk(tin, settings) {
    if (tin && typeof tin.selfApprove === 'boolean') return tin.selfApprove;
    return st(settings).pettySelfApprove === true;
  }
  /** The tin's own-spend choice for a screen: 'on' (allowed on this tin), 'off' (not on this tin) or 'church' (follows the church). */
  function selfChoice(tin) { return tin && tin.selfApprove === true ? 'on' : tin && tin.selfApprove === false ? 'off' : 'church'; }
  /**
   * Change a tin's own-spend choice (choice: 'on' | 'off' | 'church'): only an Administrator or the Rector (who.admin, who.rector).
   * Returns the value to save as the tin's selfApprove (true, false, or null = take it away, so the tin follows the church).
   */
  function setSelf(tin, choice, who) {
    if (!who || !(who.admin || who.rector)) fail('Only an Administrator or the Rector can change this.');
    if (!tin) fail('This wallet no longer exists.');
    if (['on', 'off', 'church'].indexOf(choice) < 0) fail('Choose on, off or the church’s setting.');
    return choice === 'on' ? true : choice === 'off' ? false : null;
  }
  /** The Keepers (person ids): chosen in Settings (keepers.petty), until then the church secretary (settings.rosterExtra). */
  function keepers(settings) {
    var s = st(settings), chosen = (s.keepers || {}).petty;
    return (Array.isArray(chosen) ? chosen : (s.rosterExtra || [])).slice();
  }

  /** Rand and cents for people to read: 125050 → "R1,250.50" (symbol from the church's currency; whole rands without cents). */
  function money(cents, symbol) {
    var n = Math.round(Number(cents) || 0), neg = n < 0; n = Math.abs(n);
    var whole = String(Math.floor(n / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ','), c = n % 100;
    return (neg ? '−' : '') + (symbol === undefined ? 'R' : symbol) + whole + (c ? '.' + (c < 10 ? '0' : '') + c : '');
  }
  /** "12.50", "R12,50", "12" → cents (1250); NaN when it isn't an amount. */
  function cents(text) {
    var s = String(text === undefined || text === null ? '' : text).replace(/[^0-9.,]/g, '');
    if (!s) return NaN;
    var m = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(s.replace(/,(?=\d{3}(\D|$))/g, ''));
    if (!m) return NaN;
    return parseInt(m[1], 10) * 100 + (m[2] ? parseInt((m[2] + '0').slice(0, 2), 10) : 0);
  }

  /**
   * What an entry does to the cash in the tin, in cents (+ in, − out). The running total on the tin (tin.cash) is the sum of
   * these, and the database rules let it change only together with the entry that moves it (firestore.rules pettyCash).
   *  - a top-up: + its amount; a voided or draft entry: 0
   *  - "I took cash": − what was taken while the slip is still to follow, then − what it really cost (the change went back)
   *  - "I paid and need reimbursing": 0 until the Keeper pays them back, then − the amount
   *  - an adjustment: 0 until an Administrator approves it, then − a shortage or + a surplus
   *  - a transfer: 0 until it is approved, then − its amount (from its tin; the tin it goes to gets + the amount – effectOn)
   */
  function effect(e) {
    if (!e || e.status === 'draft' || e.status === 'voided') return 0;
    if (e.type === 'topup') return e.amount || 0;
    if (e.type === 'adjust') return e.status !== 'approved' ? 0 : e.kind === 'over' ? (e.amount || 0) : -(e.amount || 0);
    if (e.type === 'transfer') return e.status === 'approved' ? -(e.amount || 0) : 0;   // out of e.tin (and into e.toTin: effectOn)
    if (e.kind === 'cash') return -((e.status === 'cash-out' ? e.taken : e.amount) || 0);
    return e.status === 'reimbursed' ? -(e.amount || 0) : 0;
  }
  function ofTin(entries, tinId) { return (entries || []).filter(function (e) { return e && e.tin === tinId; }); }
  /** The entries that touch a tin: its own, and transfers into it. */
  function touching(entries, tinId) { return (entries || []).filter(function (e) { return e && (e.tin === tinId || (e.type === 'transfer' && e.toTin === tinId)); }); }
  /** What an entry does to one tin's cash: its own tin as effect(); a transfer into this tin the other way round. */
  function effectOn(e, tinId) {
    if (!e) return 0;
    if (e.tin === tinId) return effect(e);
    return e.type === 'transfer' && e.toTin === tinId ? -effect(e) : 0;
  }
  /** Cash in the tin, worked out from its entries (should equal tin.cash: Church health flags it when it doesn't). */
  function cashIn(entries, tinId) { return touching(entries, tinId).reduce(function (n, e) { return n + effectOn(e, tinId); }, 0); }
  /** Transfers waiting for approval that touch a tin (out of it or into it). */
  function transfersWaiting(entries, tinId) { return touching(entries, tinId).filter(function (e) { return e.type === 'transfer' && e.status === 'waiting'; }); }
  /** Spends sent for approval and not yet approved: their total and how many. */
  function waiting(entries, tinId) {
    var w = ofTin(entries, tinId).filter(function (e) { return e.type === 'spend' && e.status === 'waiting'; });
    return { count: w.length, total: w.reduce(function (n, e) { return n + (e.amount || 0); }, 0) };
  }
  /** "I paid" spends approved and not yet paid back: what the tin owes. */
  function owed(entries, tinId) {
    var w = ofTin(entries, tinId).filter(function (e) { return e.type === 'spend' && e.kind === 'paid' && e.status === 'approved'; });
    return { count: w.length, total: w.reduce(function (n, e) { return n + (e.amount || 0); }, 0) };
  }
  /**
   * Everything one tin card shows. The cash is the tin's running total (tin.cash – the database keeps it exact, and people who
   * use a shared tin see only their own entries, so adding up what they can see would be wrong), plus `pending`: what this
   * person's spends still waiting on their phone to be sent will do to it (offline). The waiting and owed figures count the
   * entries given (everything for Keepers and the Council; a person's own for everyone else). matches: the running total
   * equals the sum of the entries (meaningful only to someone who sees them all).
   */
  function figures(tin, entries, pending) {
    var id = tin && tin.id, sum = cashIn(entries, id), cash = (tin && typeof tin.cash === 'number' ? tin.cash : sum) + (pending || 0);
    return { cash: cash, waiting: waiting(entries, id), owed: owed(entries, id), low: !!tin && typeof tin.low === 'number' && cash < tin.low,
      slipToAdd: ofTin(entries, id).filter(function (e) { return e.status === 'cash-out'; }).length,
      matches: !tin || typeof tin.cash !== 'number' || tin.cash === sum };
  }
  /** What waiting changes do to a tin's cash: [{ before, mine }] (the entry as the database has it, and as it waits) for tinId. */
  function pendingFor(waits, tinId) {
    return (waits || []).reduce(function (n, w) {
      var t = (w.mine || w.before || {}).tin; return t === tinId ? n + effect(w.mine) - effect(w.before) : n;
    }, 0);
  }

  /* ---------- who may approve ---------- */
  // who = { id: their person id, ids: [everyone on their sign-in] (optional), admin: bool, keeper: bool, council: bool }
  function isMe(who, pid) { return !!pid && !!who && (who.id === pid || (who.ids || []).indexOf(pid) >= 0); }
  function overLevel(e, settings) { return (e.amount || 0) > level(settings); }
  /** Is this spend fully approved? A Keeper's approval (keeperOk), and over the level a second one (secondOk). */
  function complete(e, settings) { return !!e.keeperOk && (e.type === 'adjust' || !overLevel(e, settings) || !!e.secondOk); }
  /** What a waiting spend still needs: { keeper: true while no first approval, second: true while over the level without one }. */
  function needs(e, settings) {
    return { keeper: !e.keeperOk, second: overLevel(e, settings) && !e.secondOk, lost: !e.slipAt && !e.slipLost };
  }
  /**
   * Which approval this person may give now: 'keeper' (the first), 'second' (over the level), or '' (none).
   *  - first: a Keeper or an Administrator who did not spend it; or the person who spent it, when own-spend approval is on for
   *    the tin and it is within the level. A lost slip: only an Administrator (who did not spend it) – see lostSlip().
   *  - second (over the level only): an Administrator or a Council member, not the spender, not whoever gave the first.
   */
  function mayApprove(e, who, tin, settings, toTin) {
    if (e && e.type === 'transfer') return mayApproveTransfer(e, who, tin, toTin, settings);
    if (e && e.type === 'adjust') return e.status === 'waiting' && !e.keeperOk && who && who.admin && !isMe(who, e.by) && isOpen(tin, e.date) ? 'keeper' : '';
    if (!e || e.type !== 'spend' || e.status !== 'waiting' || !who || !isOpen(tin, e.date)) return '';
    var spender = isMe(who, e.by);
    if (!e.keeperOk && !isMe(who, e.secondOk)) {
      if (e.slipLost) { if (who.admin && !spender) return 'keeper'; }
      else if (e.slipAt && ((!spender && (who.keeper || who.admin)) || (spender && selfOk(tin, settings) && !overLevel(e, settings)))) return 'keeper';
    }
    if (overLevel(e, settings) && !e.secondOk && !spender && !isMe(who, e.keeperOk) && (who.admin || who.council)) return 'second';
    return '';
  }

  /**
   * Transfers (stage 3): recorded by a Keeper or an Administrator, approved by someone else – first a Keeper or an Administrator who
   * didn't record it ('keeper'), and over the level a second approver as for spends ('second': an Administrator or Council member,
   * neither the recorder nor whoever gave the first). Both tins must still be open for its date. Own approval never applies.
   */
  function mayApproveTransfer(e, who, from, to, settings) {
    if (!e || e.status !== 'waiting' || !who || !to || !isOpen(from, e.date) || !isOpen(to, e.date) || isMe(who, e.by)) return '';
    if (!e.keeperOk && !isMe(who, e.secondOk) && (who.keeper || who.admin)) return 'keeper';
    if (overLevel(e, settings) && !e.secondOk && !isMe(who, e.keeperOk) && (who.admin || who.council)) return 'second';
    return '';
  }

  /* ---------- changes (each returns the entry as it becomes, or throws with a reason) ---------- */
  /** Who sees every tin and entry, and so the reports: Keepers, Administrators and Council members (firestore.rules agrees). */
  function seesEverything(who) { return !!who && !!(who.admin || who.keeper || who.council); }
  function copy(x) { return JSON.parse(JSON.stringify(x)); }
  function fail(msg) { var e = new Error(msg); e.petty = true; throw e; }
  function today(now) { return (now || new Date().toISOString()).slice(0, 10); }
  /** A new spend, as a draft. kind: 'cash' | 'paid'. */
  function newSpend(tinId, by, kind, now) {
    return { tin: tinId, type: 'spend', kind: kind === 'cash' ? 'cash' : 'paid', taken: 0, amount: 0, what: '', category: '', date: today(now),
      by: by, status: 'draft', keeperOk: '', secondOk: '', note: '', step: 0 };
  }
  /** A top-up, put in by a Keeper (approved at once). */
  function newTopUp(tinId, by, amount, note, now) {
    if (!(amount > 0)) fail('A top-up needs an amount.');
    return { tin: tinId, type: 'topup', amount: Math.round(amount), what: '', category: '', date: today(now), by: by, status: 'approved', keeperOk: by, secondOk: '', note: note || '', step: 0 };
  }
  /** "I took cash": the cash has left the tin; the slip follows. */
  function cashOut(e, taken) {
    if (e.kind !== 'cash' || e.status !== 'draft') fail('Only a new "I took cash" spend can be recorded as cash out.');
    if (!(taken > 0)) fail('How much did you take?');
    var x = copy(e); x.taken = Math.round(taken); x.amount = x.amount && x.amount <= x.taken ? x.amount : x.taken; x.status = 'cash-out'; return x;
  }
  /** Send for approval: needs the slip photo (slipAt) and an amount; "I took cash" can't cost more than was taken. */
  function submit(e) {
    if (['draft', 'cash-out', 'sent-back'].indexOf(e.status) < 0) fail('This has already been sent.');
    if (!e.slipAt) fail('Add a photo of the slip first.');
    if (!(e.amount > 0)) fail('How much was it?');
    if (e.kind === 'cash' && e.status !== 'draft' && e.amount > e.taken) fail('It cost more than you took: record the rest as "I paid and need reimbursing".');
    var x = copy(e); if (x.kind === 'cash' && x.status === 'draft') x.taken = x.amount; x.status = 'waiting'; x.backNote = x.backNote || ''; return x;
  }
  /** Give the approval this person may give (mayApprove); it becomes approved once complete. */
  function approve(e, who, tin, settings, now, toTin) {
    var what = mayApprove(e, who, tin, settings, toTin); if (!what) fail('You can’t approve this one.');
    var x = copy(e); if (what === 'keeper') x.keeperOk = who.id; else x.secondOk = who.id;
    if (complete(x, settings)) { x.status = 'approved'; x.decidedAt = now || ''; }
    return x;
  }
  /** Back to the person, with a note ("please retake the photo"); approvals so far are cleared. */
  function sendBack(e, who, note, now) {
    if (e.status !== 'waiting' || e.type !== 'spend') fail('Only a spend waiting for approval can be sent back.');
    if (!who || !(who.keeper || who.admin || who.council)) fail('Only the Keeper or an approver can send this back.');
    if (!String(note || '').trim()) fail('Say what is needed.');
    var x = copy(e); x.status = 'sent-back'; x.keeperOk = ''; x.secondOk = ''; x.backNote = String(note).trim().slice(0, 300); x.decidedAt = now || ''; return x;
  }
  /** The slip is lost: an Administrator (not the spender) approves it with a reason – this is their (first) approval. */
  function lostSlip(e, who, reason, settings, now) {
    if (!who || !who.admin) fail('Only an Administrator can approve a spend whose slip is lost.');
    if (e.type !== 'spend') fail('This one can’t be marked as slip lost.');
    if (isMe(who, e.by)) fail('Someone else must approve your own spend.');
    if (['draft', 'cash-out', 'sent-back', 'waiting'].indexOf(e.status) < 0 || e.slipLost) fail('This one can’t be marked as slip lost.');
    if (isMe(who, e.secondOk)) fail('You have already approved this one.');
    if (!String(reason || '').trim()) fail('Write why the slip is lost.');
    var x = copy(e); if (!(x.amount > 0)) x.amount = x.taken || 0; if (!(x.amount > 0)) fail('How much was it?');
    if (x.kind === 'cash' && x.status === 'draft') x.taken = x.amount;
    x.slipLost = { by: who.id, reason: String(reason).trim().slice(0, 300), at: now || '' }; x.keeperOk = who.id;
    x.status = complete(x, settings) ? 'approved' : 'waiting'; if (x.status === 'approved') x.decidedAt = now || '';
    return x;
  }
  /** "I paid": the Keeper (or an Administrator) has paid them back from the tin. */
  function reimburse(e, who, now) {
    if (!who || !(who.keeper || who.admin)) fail('Only the Keeper can pay someone back.');
    if (e.type !== 'spend' || e.kind !== 'paid' || e.status !== 'approved') fail('Only an approved "I paid" spend can be paid back.');
    var x = copy(e); x.status = 'reimbursed'; x.paidBy = who.id; x.decidedAt = now || ''; return x;
  }
  /** A mistake: the Keeper or an Administrator voids it, with a reason (never their own spend). It no longer counts. */
  function voidEntry(e, who, reason, now, tin, toTin) {
    if (!who || !(who.keeper || who.admin)) fail('Only the Keeper or an Administrator can void an entry.');
    if (!isOpen(tin, e.date) || (e.type === 'transfer' && !isOpen(toTin, e.date))) fail('Its month is closed: put it right in this month instead.');
    if (e.status === 'voided') fail('This is already voided.');
    if (e.type === 'transfer' && e.status !== 'waiting') fail('An approved transfer can’t be voided: move the cash back with another transfer.');
    if (isMe(who, e.by) && e.type === 'spend') fail('Someone else must void your own spend.');
    if (!String(reason || '').trim()) fail('Write why it is being voided.');
    var x = copy(e); x.status = 'voided'; x.voidBy = who.id; x.voidReason = String(reason).trim().slice(0, 300); x.decidedAt = now || ''; return x;
  }
  /**
   * The tin's running total after an entry changes (prev: the entry as saved, or null for a new one): the fields the tin must
   * change in the same write, or null when the cash doesn't move. Throws when it would take the tin below zero (unless allowed).
   */
  function tinMove(tin, prev, next, entryId, allowBelow) {
    var delta = effect(next) - effect(prev); if (!delta) return null;
    var cash = (tin.cash || 0) + delta;
    if (cash < 0 && !allowBelow) fail('There is only ' + money(tin.cash || 0) + ' in this wallet.');
    return { cash: cash, steps: (tin.steps || 0) + 1, lastEntry: entryId };
  }

  /**
   * A new transfer between tins (stage 3): by a Keeper or an Administrator, from one tin to another that is in use, with a reason.
   * It waits for approval and moves no cash until it is approved (then both tins move in the same write – transferMove).
   * Neither tin may be closed for today. Transfers need a connection (they never wait on the phone: js/offline.js).
   */
  function newTransfer(from, to, who, amount, note, now) {
    if (!who || !(who.keeper || who.admin)) fail('Only the Keeper or an Administrator can move cash between wallets.');
    if (!from || !to) fail('This wallet no longer exists.');
    if (from.id === to.id) fail('Choose two different wallets.');
    if (to.active === false) fail('That wallet is not in use any more.');
    if (!(amount > 0) || Math.round(amount) !== amount) fail('How much is moving?');
    var why = String(note || '').trim().slice(0, 300); if (!why) fail('Say why the cash is moving.');
    var d = today(now);
    if (!isOpen(from, d) || !isOpen(to, d)) fail('Its month is closed: put it right in this month instead.');
    if (amount > (from.cash || 0)) fail('There is only ' + money(from.cash || 0) + ' in this wallet.');
    return { tin: from.id, toTin: to.id, type: 'transfer', amount: amount, what: '', category: '', date: d, by: who.id, status: 'waiting',
      keeperOk: '', secondOk: '', note: why, step: 0, toStep: 0 };
  }
  /**
   * A transfer's two running totals after it changes (prev: as saved, or null): { from: {cash, steps, lastEntry}, to: {…} } – both
   * tins change in the same write – or null when no cash moves. Never takes the tin it comes from below zero.
   */
  function transferMove(from, to, prev, next, entryId) {
    var delta = effect(next) - effect(prev); if (!delta) return null;
    if ((from.cash || 0) + delta < 0) fail('There is only ' + money(from.cash || 0) + ' in this wallet.');
    return { from: { cash: (from.cash || 0) + delta, steps: (from.steps || 0) + 1, lastEntry: entryId },
      to: { cash: (to.cash || 0) - delta, steps: (to.steps || 0) + 1, lastEntry: entryId } };
  }

  /* ---------- month end (stage 2) ---------- */
  /** 'YYYY-MM' of a date ('2026-11-28' → '2026-11'). */
  function monthOf(date) { return String(date || '').slice(0, 7); }
  /** The month before ('2026-01' → '2025-12'). */
  function monthBefore(m) {
    var y = +m.slice(0, 4), n = +m.slice(5, 7) - 1; if (n < 1) { n = 12; y--; }
    return y + '-' + (n < 10 ? '0' : '') + n;
  }
  function monthId(tinId, month) { return tinId + '_' + month; }
  /** May something dated `date` still be recorded or changed on this tin? Not once its month is closed (the rules say the same:
   *  a date after closedTo + '-31'). */
  function isOpen(tin, date) { return !tin || !tin.closedTo || String(date || '') > tin.closedTo + '-31'; }
  /** The months a tin may close next: its first open month (the month after closedTo, or the month of its first entry) up to the
   *  month before `today` – a month is closed once it has ended. Oldest first. */
  function closable(tin, entries, today) {
    var last = monthBefore(monthOf(today)), first = tin && tin.closedTo ? monthAfter(tin.closedTo) : '';
    if (!first) { var ds = touching(entries, tin && tin.id).map(function (e) { return e.date; }).filter(Boolean).sort(); first = ds.length ? monthOf(ds[0]) : last; }
    var out = []; for (var m = first; m <= last && out.length < 24; m = monthAfter(m)) out.push(m);
    return out;
  }
  function monthAfter(m) { var y = +m.slice(0, 4), n = +m.slice(5, 7) + 1; if (n > 12) { n = 1; y++; } return y + '-' + (n < 10 ? '0' : '') + n; }
  /** What still has to be finished before a month can be closed: entries dated in it (or before) that are still moving –
   *  cash taken without its slip, waiting for approval, sent back, approved "I paid" not yet paid back, adjustments waiting, and
   *  transfers waiting – out of this tin or into it (stage 3). */
  function unfinished(entries, tinId, month) {
    return touching(entries, tinId).filter(function (e) {
      if (monthOf(e.date) > month) return false;
      return ['cash-out', 'waiting', 'sent-back'].indexOf(e.status) >= 0 || (e.type === 'spend' && e.kind === 'paid' && e.status === 'approved');
    });
  }
  /**
   * A month's figures, from its entries (by their dates): opening (everything before the month), topups, spent (spends that moved the
   * cash), adjusted (approved adjustments, + or −), transferredIn / transferredOut (approved transfers, stage 3), closing, and the
   * entries themselves (not drafts or voided ones; transfers in and out included), oldest first.
   */
  function monthSummary(tin, entries, month) {
    var id = tin && tin.id, es = touching(entries, id).filter(function (e) { return e.status !== 'draft' && e.status !== 'voided'; });
    var o = { month: month, opening: 0, topups: 0, spent: 0, adjusted: 0, transferredIn: 0, transferredOut: 0, entries: [] };
    es.forEach(function (e) {
      var m = monthOf(e.date), x = effectOn(e, id);
      if (m < month) o.opening += x;
      else if (m === month) {
        o.entries.push(e);
        if (e.type === 'topup') o.topups += x; else if (e.type === 'adjust') o.adjusted += x;
        else if (e.type === 'transfer') { if (x > 0) o.transferredIn += x; else o.transferredOut -= x; }
        else o.spent -= x;
      }
    });
    o.entries.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
    o.closing = o.opening + o.topups - o.spent + o.adjusted + o.transferredIn - o.transferredOut;
    return o;
  }
  /**
   * The Keeper closes a month after counting the cash: { month: the pettyMonths record, adjust: a new adjustment entry or null }.
   * expected: the tin's running total as the cash is counted (Store puts the database's own figure in); counted: what is really
   * there. A difference needs a reason, and becomes an adjustment waiting for an Administrator, dated today (in the open month).
   */
  function closeMonth(tin, entries, month, counted, who, note, now) {
    if (!who || !who.keeper) fail('Only a Keeper can close a month.');
    if (!tin || tin.closedTo && month <= tin.closedTo) fail('This month is already closed.');
    if (monthOf(today(now)) <= month) fail('A month can be closed once it has ended.');
    if (unfinished(entries, tin.id, month).length) fail('Finish the spends still open in this month first.');
    if (!(counted >= 0) || Math.round(counted) !== counted) fail('Write the cash you counted, like 850.');
    var expected = tin.cash || 0, diff = counted - expected, why = String(note || '').trim().slice(0, 300);
    if (diff && !why) fail('Say why the cash counted is different.');
    var m = { tin: tin.id, month: month, expected: expected, counted: counted, difference: diff, closedBy: who.id, closedAt: now || '', note: why };
    var adj = diff ? { tin: tin.id, type: 'adjust', kind: diff < 0 ? 'short' : 'over', amount: Math.abs(diff), what: '', category: '', date: today(now),
      by: who.id, status: 'waiting', keeperOk: '', secondOk: '', note: why, month: month, step: 0 } : null;
    return { month: m, adjust: adj };
  }
  /** The second person confirms the count and the month's top-ups: an Administrator or Council member, not whoever closed it. */
  function confirmMonth(m, who, now) {
    if (!who || !(who.admin || who.council)) fail('An Administrator or a Council member confirms the count.');
    if (isMe(who, m.closedBy)) fail('Someone other than the Keeper who closed the month must confirm it.');
    if (m.confirmedBy) fail('This month is already confirmed.');
    var x = copy(m); x.confirmedBy = { by: who.id, at: now || '' }; return x;
  }

  /**
   * All tins together between two dates (inclusive, 'YYYY-MM-DD'), for the Finance line (budget vs actual): { spent, topups, adjusted,
   * byCategory: { category: cents } } in cents. Spends count once they have moved the cash (cash taken, approved, paid back);
   * transfers between tins are left out – they move cash inside petty cash, not out of it. Drafts and voided entries don't count.
   */
  function spentBetween(entries, from, to) {
    var o = { spent: 0, topups: 0, adjusted: 0, byCategory: {} };
    (entries || []).forEach(function (e) {
      if (!e || e.type === 'transfer' || !e.date || e.date < from || e.date > to) return;
      var x = effect(e); if (!x) return;
      if (e.type === 'topup') o.topups += x;
      else if (e.type === 'adjust') o.adjusted += x;
      else { o.spent -= x; var c = e.category || 'Other'; o.byCategory[c] = (o.byCategory[c] || 0) - x; }
    });
    return o;
  }

  /** The first day of the financial year `today` falls in. settings.financeYearStart: the month it starts in, 1–12 (May unless set). */
  function yearStart(settings, today) {
    var m = st(settings).financeYearStart; m = typeof m === 'number' && m >= 1 && m <= 12 ? Math.floor(m) : 5;
    var y = +String(today).slice(0, 4); if (+String(today).slice(5, 7) < m) y--;
    return y + '-' + (m < 10 ? '0' : '') + m + '-01';
  }

  /* ---------- Messages (0.134.0; from step 2b of one shape for notes worked out on the reader's phone, js/notes.js, never written) ---------- */
  // What Petty cash tells people in Messages. Each goes to ONE person (so the database rules can check that person may be told)
  // and has its own id – the same change gives the same id, so a message is never sent twice (the database refuses a second one).
  //   waiting   a spend sent for approval → the Keepers (an Administrator when there is no other Keeper) – from the spender
  //   transfer  a transfer recorded → the Keepers and Administrators (not whoever recorded it)
  //   second    the first approval is given and it is over the level → Administrators and Council members (not the spender, not
  //             the first approver) – from the first approver. (A second approver may also go first: the Keeper was already told.)
  //   approved  approved → the spender (or whoever recorded the transfer or the count difference) – from the last approver
  //   back      sent back → the spender (with the note); paid → "I paid" paid back → the spender
  //   low       this change took a tin below its "low" mark → its Keepers and Administrators (once each time it goes low)
  // Nobody is told about their own change. A spend saved offline is told when the phone sends it (Store calls back then).
  function TX(s) { return s; }   // marks words the screen translates (tests/i18n.test.js finds them)
  var NOTES = ['waiting', 'transfer', 'second', 'approved', 'back', 'paid', 'low'];
  /** A message's id: one per entry (or, for a low tin, per tin and step), kind of note and person. A spend that was sent back and
   *  sent again goes round once more: its round (the digits of when it was last decided, once it has a "sent back" note) keeps the
   *  second time's messages apart from the first. */
  function noteId(aboutId, note, to, step) { return 'petty_' + aboutId + '_' + note + (note === 'low' ? String(step || 0) : step ? '_' + step : '') + '_' + to; }
  function round(e) { return e && e.backNote ? String(e.decidedAt || '').replace(/[^0-9]/g, '') : ''; }
  function uniqIds(ids) { var seen = {}; return (ids || []).filter(function (x) { if (!x || seen[x]) return false; seen[x] = 1; return true; }); }
  /**
   * Who to tell after an entry was saved: [{ id, note, to, aboutId }]. prev: the entry before (null when new); next: as saved (with
   * its id); who: the person who saved it ({ id, ids }). d: { settings, tin (next's tin), keepers (person ids), admins (Administrators'
   * person ids), council (Council members' person ids), tins: { tinId: { before, after, steps, low } } – the running totals this
   * save moved (Store) }.
   */
  function notices(prev, next, who, d) {
    d = d || {}; var out = [], st = d.settings, was = prev ? prev.status : '', now = next && next.status;
    if (!next || !next.id || !who) return out;
    var add = function (note, ids, aboutId, step) {
      uniqIds(ids).forEach(function (pid) { if (!isMe(who, pid)) out.push({ id: noteId(aboutId, note, pid, note === 'low' ? step : round(next)), note: note, to: pid, aboutId: aboutId }); });
    };
    var keepersNot = function (not) { var k = (d.keepers || []).filter(function (x) { return not.indexOf(x) < 0; }); return k.length ? k : (d.admins || []).filter(function (x) { return not.indexOf(x) < 0; }); };
    var bosses = function (not) { return (d.keepers || []).concat(d.admins || []).filter(function (x) { return not.indexOf(x) < 0; }); };
    if (next.type === 'spend' && now === 'waiting' && was !== 'waiting' && !next.keeperOk && isMe(who, next.by)
      && !(selfOk(d.tin, st) && !overLevel(next, st))) add('waiting', keepersNot([next.by]), next.id);
    if (next.type === 'transfer' && now === 'waiting' && !prev) add('transfer', bosses([next.by]), next.id);
    if (now === 'waiting' && next.keeperOk && !(prev && prev.keeperOk) && isMe(who, next.keeperOk) && !next.secondOk && next.type !== 'adjust' && overLevel(next, st))
      add('second', (d.admins || []).concat(d.council || []).filter(function (x) { return x !== next.by && x !== next.keeperOk; }), next.id);
    if (now === 'approved' && was !== 'approved' && next.type !== 'topup') add('approved', [next.by], next.id);
    if (now === 'sent-back' && was !== 'sent-back') add('back', [next.by], next.id);
    if (now === 'reimbursed' && was !== 'reimbursed') add('paid', [next.by], next.id);
    Object.keys(d.tins || {}).forEach(function (t) {
      var x = d.tins[t]; if (!x || !(typeof x.low === 'number' && x.low > 0)) return;
      if (x.before >= x.low && x.after < x.low) add('low', bosses([]), t, x.steps);
    });
    return out;
  }
  /**
   * The words of a message, in English (the screen translates them, for the reader when the entry is there to read): { title, body,
   * fill: the names to put in – name (who spent or recorded it), tin, to (the tin a transfer goes to), what, amount, why, month, low }.
   * e: the entry (for 'low', the tin).
   */
  function noteWords(note, e) {
    e = e || {}; var w;
    if (note === 'low') return { title: TX('A petty cash wallet is low'), body: TX('{tin} has {amount} left – less than {low}. Time for a top-up.'), fill: { tin: e.id, amount: e.cash || 0, low: e.low || 0 } };
    var move = e.type === 'transfer', adj = e.type === 'adjust';
    if (note === 'waiting') w = [TX('A petty cash spend is waiting for you'), TX('{name} spent {amount} on “{what}” ({tin}). Please approve it or send it back.')];
    else if (note === 'transfer') w = [TX('Cash to move between wallets'), TX('{name} wants to move {amount} from {tin} to {to}: {why}. Please approve it or void it.')];
    else if (note === 'second') w = [TX('A second approval is needed'), move ? TX('Moving {amount} from {tin} to {to} is over the level and needs a second approver.')
      : TX('{name}’s spend of {amount} on “{what}” ({tin}) is over the level and needs a second approver.')];
    else if (note === 'approved') w = move ? [TX('Your transfer is approved'), TX('Moving {amount} from {tin} to {to} is approved – you can move the cash now.')]
      : adj ? [TX('The count difference is approved'), TX('The difference of {amount} in the count for {month} ({tin}) is approved.')]
      : [TX('Your petty cash spend is approved'), e.kind === 'paid' ? TX('{amount} for “{what}” is approved. The Keeper will pay you back.') : TX('{amount} for “{what}” is approved.')];
    else if (note === 'back') w = [TX('Your petty cash spend was sent back'), TX('{amount} for “{what}”: {why}')];
    else if (note === 'paid') w = [TX('You’ve been paid back'), TX('{amount} for “{what}” has been paid back to you from {tin}.')];
    else return null;
    return { title: w[0], body: w[1], fill: { name: e.by || '', tin: e.tin || '', to: e.toTin || '', what: e.what || '', category: e.category || '',
      amount: e.amount || 0, why: note === 'back' ? e.backNote || '' : e.note || '', month: e.month || '' } };
  }

  /* ---------- Church health (counts only, never names) ---------- */
  function daysBetween(a, b) { return Math.round((Date.parse(String(b).slice(0, 10)) - Date.parse(String(a).slice(0, 10))) / 86400000); }
  /** Several spends by the same person on the same tin within 2 days that together go over the level, though none does alone. */
  function splitSpends(entries, settings) {
    var lv = level(settings), groups = {}, out = [];
    (entries || []).filter(function (e) { return e.type === 'spend' && ['voided', 'draft'].indexOf(e.status) < 0 && (e.amount || 0) <= lv; })
      .forEach(function (e) { var k = e.tin + '|' + e.by; (groups[k] = groups[k] || []).push(e); });
    Object.keys(groups).forEach(function (k) {
      var g = groups[k].slice().sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
      for (var i = 0; i < g.length; i++) {
        var sum = 0, run = [];
        for (var j = i; j < g.length && daysBetween(g[i].date, g[j].date) <= 2; j++) { sum += g[j].amount || 0; run.push(g[j]); }
        if (run.length > 1 && sum > lv) { out.push(run.map(function (e) { return e.id; })); i = j - 1; }
      }
    });
    return out;
  }
  /**
   * What Church health shows for petty cash: { waitingLong, owedLong, slipToAdd, slipLost, ownApprovals, splits, mismatched,
   * adjustWaiting, adjustments, transfersWaitingLong, selfOnTins, notClosed, notConfirmed } (months: the pettyMonths records).
   * today: 'YYYY-MM-DD'. A week = 7 days since the entry's date. slipLost, ownApprovals, splits and adjustments count only entries
   * dated in the current financial year (yearStart). waitingLong already includes transfers and adjustments waiting.
   */
  function health(tins, entries, settings, today, months) {
    var es = entries || [], old = function (e) { return daysBetween(e.date, today) > 7; };
    // lost slips, own approvals, possible splits and adjustments stay worth a look only for the current financial year (they never
    // "clear" by themselves: the Treasurer looks at the year), so a new year starts with a clean card
    var from = yearStart(settings, today), year = es.filter(function (e) { return !!e && String(e.date || '') >= from; });
    return {
      waitingLong: es.filter(function (e) { return e.status === 'waiting' && old(e); }).length,
      owedLong: es.filter(function (e) { return e.type === 'spend' && e.kind === 'paid' && e.status === 'approved' && old(e); }).length,
      slipToAdd: es.filter(function (e) { return e.status === 'cash-out'; }).length,
      slipLost: year.filter(function (e) { return !!e.slipLost && e.status !== 'voided'; }).length,
      ownApprovals: year.filter(function (e) { return e.type === 'spend' && !!e.keeperOk && e.keeperOk === e.by && e.status !== 'voided'; }).length,
      splits: splitSpends(year, settings).length,
      mismatched: (tins || []).filter(function (t) { return typeof t.cash === 'number' && t.cash !== cashIn(es, t.id); }).length,
      adjustWaiting: es.filter(function (e) { return e.type === 'adjust' && e.status === 'waiting'; }).length,
      adjustments: year.filter(function (e) { return e.type === 'adjust' && e.status === 'approved'; }).length,
      transfersWaitingLong: es.filter(function (e) { return e.type === 'transfer' && e.status === 'waiting' && old(e); }).length,
      // tins where own-spend approval is switched on for the tin itself while the church's setting is off (worth a look)
      selfOnTins: (tins || []).filter(function (t) { return t.active !== false && t.selfApprove === true && st(settings).pettySelfApprove !== true; }).length,
      // a tin in use with a month that has ended and may be closed – the same test as the Month end tab (closable), so a tin whose
      // only entries are in this month has nothing to close yet; months closed but not yet confirmed by a second person
      notClosed: (tins || []).filter(function (t) { return t.active !== false && touching(es, t.id).length && closable(t, es, today).length > 0; }).length,
      notConfirmed: (months || []).filter(function (m) { return !m.confirmedBy; }).length
    };
  }

  return { LEVEL: LEVEL, KEEP_YEARS: KEEP_YEARS, STATUSES: STATUSES, TYPES: TYPES, CATEGORIES: CATEGORIES,
    level: level, keepYears: keepYears, selfOk: selfOk, selfChoice: selfChoice, setSelf: setSelf, keepers: keepers, money: money, cents: cents,
    effect: effect, effectOn: effectOn, touching: touching, cashIn: cashIn, transfersWaiting: transfersWaiting, waiting: waiting, owed: owed, figures: figures, pendingFor: pendingFor,
    complete: complete, needs: needs, seesEverything: seesEverything, mayApprove: mayApprove,
    newSpend: newSpend, newTopUp: newTopUp, cashOut: cashOut, submit: submit, approve: approve, sendBack: sendBack, lostSlip: lostSlip,
    reimburse: reimburse, voidEntry: voidEntry, tinMove: tinMove, newTransfer: newTransfer, transferMove: transferMove, mayApproveTransfer: mayApproveTransfer,
    monthOf: monthOf, monthBefore: monthBefore, monthAfter: monthAfter, monthId: monthId, isOpen: isOpen, closable: closable, unfinished: unfinished,
    monthSummary: monthSummary, closeMonth: closeMonth, confirmMonth: confirmMonth, spentBetween: spentBetween, yearStart: yearStart,
    splitSpends: splitSpends, health: health, NOTES: NOTES, noteId: noteId, notices: notices, noteWords: noteWords };
})();
if (typeof module !== 'undefined') module.exports = Petty;
