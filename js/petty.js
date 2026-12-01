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
 * An entry (pettyEntries/{id}): tin, type 'spend'|'topup', kind 'cash'|'paid' (spends), taken (cash taken from the tin, 'cash'
 *                             spends), amount (what it really cost; a top-up's amount), what, category, date 'YYYY-MM-DD',
 *                             by (who spent it, or who put the top-up in), status, keeperOk / secondOk (who approved: a person
 *                             id or ''), slipAt (when the slip photo was added), slipLost { by, reason, at }, note, backNote
 *                             (why it was sent back), voidBy / voidReason, paidBy (who paid back a reimbursement), belowZero,
 *                             step (links the entry to the tin's running total – see effect()).
 *
 * Statuses: draft (being filled in) → cash-out ("I took cash", slip to follow: the cash has left the tin) → waiting (sent for
 * approval; needs the slip photo) → approved → reimbursed ("I paid": the Keeper paid them back). sent-back: the Keeper asked
 * for something (back to the person). voided: a mistake, with a reason – it no longer counts. Top-ups are approved at once.
 */
var Petty = (function () {
  'use strict';

  var LEVEL = 50000;                 // R500: over this a second approver is needed (settings.pettyLevel)
  var KEEP_YEARS = 5;                // how long petty cash records are kept (settings.pettyKeepYears; the Treasurer confirms)
  var STATUSES = ['draft', 'cash-out', 'waiting', 'sent-back', 'approved', 'reimbursed', 'voided'];
  var CATEGORIES = ['Stationery and printing', 'Refreshments', 'Cleaning and maintenance', 'Travel and fuel', 'Children’s ministry', 'Hospitality and gifts', 'Other'];

  function st(settings) { return settings || {}; }
  /** The second-approver level in cents. */
  function level(settings) { var v = st(settings).pettyLevel; return typeof v === 'number' && v >= 0 ? Math.round(v) : LEVEL; }
  function keepYears(settings) { var v = st(settings).pettyKeepYears; return typeof v === 'number' && v >= 1 ? v : KEEP_YEARS; }
  /** May people approve their own spends on this tin? The tin's own choice, else the church's (off unless switched on). */
  function selfOk(tin, settings) {
    if (tin && typeof tin.selfApprove === 'boolean') return tin.selfApprove;
    return st(settings).pettySelfApprove === true;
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
   */
  function effect(e) {
    if (!e || e.status === 'draft' || e.status === 'voided') return 0;
    if (e.type === 'topup') return e.amount || 0;
    if (e.kind === 'cash') return -((e.status === 'cash-out' ? e.taken : e.amount) || 0);
    return e.status === 'reimbursed' ? -(e.amount || 0) : 0;
  }
  function ofTin(entries, tinId) { return (entries || []).filter(function (e) { return e && e.tin === tinId; }); }
  /** Cash in the tin, worked out from its entries (should equal tin.cash: Church health flags it when it doesn't). */
  function cashIn(entries, tinId) { return ofTin(entries, tinId).reduce(function (n, e) { return n + effect(e); }, 0); }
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
  function complete(e, settings) { return !!e.keeperOk && (!overLevel(e, settings) || !!e.secondOk); }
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
  function mayApprove(e, who, tin, settings) {
    if (!e || e.type !== 'spend' || e.status !== 'waiting' || !who) return '';
    var spender = isMe(who, e.by);
    if (!e.keeperOk && !isMe(who, e.secondOk)) {
      if (e.slipLost) { if (who.admin && !spender) return 'keeper'; }
      else if (e.slipAt && ((!spender && (who.keeper || who.admin)) || (spender && selfOk(tin, settings) && !overLevel(e, settings)))) return 'keeper';
    }
    if (overLevel(e, settings) && !e.secondOk && !spender && !isMe(who, e.keeperOk) && (who.admin || who.council)) return 'second';
    return '';
  }

  /* ---------- changes (each returns the entry as it becomes, or throws with a reason) ---------- */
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
  function approve(e, who, tin, settings, now) {
    var what = mayApprove(e, who, tin, settings); if (!what) fail('You can’t approve this one.');
    var x = copy(e); if (what === 'keeper') x.keeperOk = who.id; else x.secondOk = who.id;
    if (complete(x, settings)) { x.status = 'approved'; x.decidedAt = now || ''; }
    return x;
  }
  /** Back to the person, with a note ("please retake the photo"); approvals so far are cleared. */
  function sendBack(e, who, note, now) {
    if (e.status !== 'waiting') fail('Only a spend waiting for approval can be sent back.');
    if (!who || !(who.keeper || who.admin || who.council)) fail('Only the Keeper or an approver can send this back.');
    if (!String(note || '').trim()) fail('Say what is needed.');
    var x = copy(e); x.status = 'sent-back'; x.keeperOk = ''; x.secondOk = ''; x.backNote = String(note).trim().slice(0, 300); x.decidedAt = now || ''; return x;
  }
  /** The slip is lost: an Administrator (not the spender) approves it with a reason – this is their (first) approval. */
  function lostSlip(e, who, reason, settings, now) {
    if (!who || !who.admin) fail('Only an Administrator can approve a spend whose slip is lost.');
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
  function voidEntry(e, who, reason, now) {
    if (!who || !(who.keeper || who.admin)) fail('Only the Keeper or an Administrator can void an entry.');
    if (e.status === 'voided') fail('This is already voided.');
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
    if (cash < 0 && !allowBelow) fail('There is only ' + money(tin.cash || 0) + ' in this tin.');
    return { cash: cash, steps: (tin.steps || 0) + 1, lastEntry: entryId };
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
   * What Church health shows for petty cash: { waitingLong, owedLong, slipToAdd, slipLost, ownApprovals, splits, mismatched }.
   * today: 'YYYY-MM-DD'. A week = 7 days since the entry's date.
   */
  function health(tins, entries, settings, today) {
    var es = entries || [], old = function (e) { return daysBetween(e.date, today) > 7; };
    return {
      waitingLong: es.filter(function (e) { return e.status === 'waiting' && old(e); }).length,
      owedLong: es.filter(function (e) { return e.type === 'spend' && e.kind === 'paid' && e.status === 'approved' && old(e); }).length,
      slipToAdd: es.filter(function (e) { return e.status === 'cash-out'; }).length,
      slipLost: es.filter(function (e) { return !!e.slipLost && e.status !== 'voided'; }).length,
      ownApprovals: es.filter(function (e) { return e.type === 'spend' && !!e.keeperOk && e.keeperOk === e.by && e.status !== 'voided'; }).length,
      splits: splitSpends(es, settings).length,
      mismatched: (tins || []).filter(function (t) { return typeof t.cash === 'number' && t.cash !== cashIn(es, t.id); }).length
    };
  }

  return { LEVEL: LEVEL, KEEP_YEARS: KEEP_YEARS, STATUSES: STATUSES, CATEGORIES: CATEGORIES,
    level: level, keepYears: keepYears, selfOk: selfOk, keepers: keepers, money: money, cents: cents,
    effect: effect, cashIn: cashIn, waiting: waiting, owed: owed, figures: figures, pendingFor: pendingFor,
    complete: complete, needs: needs, mayApprove: mayApprove,
    newSpend: newSpend, newTopUp: newTopUp, cashOut: cashOut, submit: submit, approve: approve, sendBack: sendBack, lostSlip: lostSlip,
    reimburse: reimburse, voidEntry: voidEntry, tinMove: tinMove,
    splitSpends: splitSpends, health: health };
})();
if (typeof module !== 'undefined') module.exports = Petty;
