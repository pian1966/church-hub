// Run: node tests/petty.test.js – Petty cash (js/petty.js): balances, who may approve, the changes, Church health. Made-up figures only.
const Petty = require('../js/petty.js');
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ✓ ' : '  ✗ ') + msg); if (!cond) fails++; };
const throws = (fn, msg) => { let t = false; try { fn(); } catch (e) { t = !!e.petty; } ok(t, msg); };

const tin = { id: 't1', name: 'Office tin', kind: 'shared', users: ['sam', 'kim'], float: 200000, low: 50000, cash: 0, steps: 0, active: true };
const st = {};
const keeper = { id: 'kee', keeper: true }, admin = { id: 'adm', admin: true }, council = { id: 'cou', council: true };
const sam = { id: 'sam' }, kim = { id: 'kim' };

console.log('Money');
ok(Petty.money(125050) === 'R1,250.50' && Petty.money(200000) === 'R2,000' && Petty.money(5) === 'R0.05' && Petty.money(-4000) === '−R40', 'cents shown as rand: R1,250.50, R2,000, R0.05, −R40');
ok(Petty.cents('12.50') === 1250 && Petty.cents('R12,5') === 1250 && Petty.cents('1,250') === 125000 && Petty.cents('7') === 700, 'typed amounts become cents: 12.50, R12,5, 1,250, 7');
ok(isNaN(Petty.cents('')) && isNaN(Petty.cents('abc')) && isNaN(Petty.cents('1.2.3')), 'nothing, words or nonsense is not an amount');

console.log('Settings');
ok(Petty.level({}) === 50000 && Petty.level({ pettyLevel: 100000 }) === 100000, 'second-approver level: R500 unless the church changes it');
ok(Petty.selfOk({}, {}) === false && Petty.selfOk({}, { pettySelfApprove: true }) === true && Petty.selfOk({ selfApprove: false }, { pettySelfApprove: true }) === false
  && Petty.selfOk({ selfApprove: true }, {}) === true, 'own-spend approval: off by default; the tin’s own choice wins over the church’s');
ok(Petty.keepers({ rosterExtra: ['sec'] }).join() === 'sec' && Petty.keepers({ rosterExtra: ['sec'], keepers: { petty: ['a', 'b'] } }).join() === 'a,b'
  && Petty.keepers({ rosterExtra: ['sec'], keepers: { petty: [] } }).length === 0, 'Keepers: the church secretary until chosen; once chosen, exactly those (even none)');
ok(Petty.keepYears({}) === 5 && Petty.keepYears({ pettyKeepYears: 7 }) === 7, 'records kept 5 years unless the church says otherwise');

console.log('What an entry does to the cash in the tin');
const top = Petty.newTopUp('t1', 'kee', 200000, '', '2026-12-01T08:00');
ok(Petty.effect(top) === 200000, 'a top-up puts cash in');
let c = Petty.cashOut(Petty.newSpend('t1', 'sam', 'cash', '2026-12-01T09:00'), 30000);
ok(c.status === 'cash-out' && Petty.effect(c) === -30000, '"I took cash": R300 leaves the tin at once, before any slip');
c.slipAt = '2026-12-01 10:00'; c.amount = 27550;
const cw = Petty.submit(c);
ok(cw.status === 'waiting' && Petty.effect(cw) === -27550, 'slip added, it cost R275.50: R24.50 change went back, so the tin is down R275.50');
const p = Object.assign(Petty.newSpend('t1', 'kim', 'paid', '2026-12-01T09:00'), { amount: 12000, slipAt: 'x' });
const pw = Petty.submit(p);
ok(Petty.effect(pw) === 0, '"I paid": nothing leaves the tin while it waits');
const draft = Petty.newSpend('t1', 'sam', 'paid');
ok(Petty.effect(draft) === 0 && Petty.effect(Object.assign({}, top, { status: 'voided' })) === 0, 'drafts and voided entries don’t count');

console.log('Sending for approval');
throws(() => Petty.submit(Object.assign(Petty.newSpend('t1', 'sam', 'paid'), { amount: 100 })), 'no slip photo: can’t be sent');
throws(() => Petty.submit(Object.assign(Petty.newSpend('t1', 'sam', 'paid'), { slipAt: 'x' })), 'no amount: can’t be sent');
throws(() => Petty.submit(Object.assign({}, c, { amount: 31000 })), 'cost more than was taken: record the rest as "I paid"');
throws(() => Petty.cashOut(Petty.newSpend('t1', 'sam', 'paid'), 100), 'only "I took cash" is recorded as cash out');
throws(() => Petty.submit(cw), 'a spend already sent can’t be sent again');
const direct = Petty.submit(Object.assign(Petty.newSpend('t1', 'sam', 'cash'), { amount: 4000, slipAt: 'x' }));
ok(direct.taken === 4000 && Petty.effect(direct) === -4000, '"I took cash" with the slip at once: taken = cost');

console.log('Who may approve (R500 level, own-spend approval off)');
ok(Petty.mayApprove(cw, keeper, tin, st) === 'keeper' && Petty.mayApprove(cw, admin, tin, st) === 'keeper', 'a Keeper or an Administrator gives the first approval');
ok(Petty.mayApprove(cw, sam, tin, st) === '' && Petty.mayApprove(cw, council, tin, st) === '', 'not the spender (switch off), not a Council member on a small spend');
const a1 = Petty.approve(cw, keeper, tin, st, 'now');
ok(a1.status === 'approved' && a1.keeperOk === 'kee', 'up to R500 the Keeper’s approval is enough');
const big = Object.assign({}, cw, { amount: 80000, taken: 80000 });
const b1 = Petty.approve(big, keeper, tin, st);
ok(b1.status === 'waiting' && b1.keeperOk === 'kee', 'over R500: the Keeper’s approval alone isn’t enough');
ok(Petty.mayApprove(b1, keeper, tin, st) === '' && Petty.mayApprove(b1, { id: 'kee', keeper: true, council: true }, tin, st) === '', 'the Keeper can’t also give the second, even if on the Council');
ok(Petty.mayApprove(b1, council, tin, st) === 'second' && Petty.mayApprove(b1, admin, tin, st) === 'second', 'a Council member or an Administrator gives the second');
ok(Petty.approve(b1, council, tin, st).status === 'approved', 'with both it is approved');
const b2 = Petty.approve(big, council, tin, st);
ok(b2.secondOk === 'cou' && b2.status === 'waiting' && Petty.mayApprove(b2, keeper, tin, st) === 'keeper', 'the second may come first; the Keeper’s then completes it');
ok(Petty.mayApprove(b2, council, tin, st) === '', 'the same person can’t give both');
ok(Petty.mayApprove(Object.assign({}, big, { by: 'cou' }), council, tin, st) === '', 'nobody gives the second approval for their own spend');
const keeperOwn = Object.assign({}, cw, { by: 'kee' });
ok(Petty.mayApprove(keeperOwn, keeper, tin, st) === '' && Petty.mayApprove(keeperOwn, { id: 'k2', keeper: true }, tin, st) === 'keeper'
  && Petty.mayApprove(keeperOwn, admin, tin, st) === 'keeper', 'the Keeper’s own spend: another Keeper or an Administrator');
throws(() => Petty.approve(cw, sam, tin, st), 'approve() refuses someone who may not');

console.log('Approving your own spend (the switch)');
const own = Object.assign({}, tin, { selfApprove: true });
ok(Petty.mayApprove(cw, sam, own, st) === 'keeper' && Petty.approve(cw, sam, own, st).status === 'approved', 'switched on for this tin: the spender approves up to R500');
ok(Petty.mayApprove(Object.assign({}, big, { by: 'sam' }), sam, own, st) === '', 'never over R500');
ok(Petty.mayApprove(cw, sam, tin, { pettySelfApprove: true }) === 'keeper' && Petty.mayApprove(cw, sam, Object.assign({}, tin, { selfApprove: false }), { pettySelfApprove: true }) === '',
  'church-wide on, unless this tin says off');
ok(Petty.mayApprove(cw, { id: 'x', ids: ['sam'] }, tin, st) === '', 'someone sharing the spender’s sign-in counts as the spender');

console.log('Lost slip');
const noSlip = Petty.cashOut(Petty.newSpend('t1', 'sam', 'cash'), 15000);
throws(() => Petty.lostSlip(noSlip, keeper, 'Lost', st), 'the Keeper can’t approve a lost slip');
throws(() => Petty.lostSlip(Object.assign({}, noSlip, { by: 'adm' }), admin, 'Lost', st), 'an Administrator can’t for their own spend');
throws(() => Petty.lostSlip(noSlip, admin, '  ', st), 'a reason is required');
const lost = Petty.lostSlip(noSlip, admin, 'Blew away at the fete', st, 'now');
ok(lost.status === 'approved' && lost.keeperOk === 'adm' && lost.slipLost.reason === 'Blew away at the fete' && lost.amount === 15000, 'an Administrator approves it with a reason: marked Slip lost');
const lostBig = Petty.lostSlip(Petty.cashOut(Petty.newSpend('t1', 'sam', 'cash'), 90000), admin, 'Lost', st);
ok(lostBig.status === 'waiting' && Petty.mayApprove(lostBig, council, tin, st) === 'second' && Petty.mayApprove(lostBig, admin, tin, st) === '',
  'over R500 a lost slip still needs a second approver (not the same Administrator)');
ok(Petty.mayApprove(Object.assign({}, cw, { slipLost: { by: 'adm', reason: 'x' }, keeperOk: '' }), keeper, tin, st) === '', 'a Keeper never gives the first approval on a lost slip');

console.log('Sent back, reimbursed, voided');
const back = Petty.sendBack(cw, keeper, 'Please retake the photo', 'now');
ok(back.status === 'sent-back' && back.backNote === 'Please retake the photo' && Petty.effect(back) === -27550, 'sent back with a note; the cash is still out');
ok(Petty.submit(back).status === 'waiting', 'the person fixes it and sends it again');
throws(() => Petty.sendBack(cw, sam, 'x'), 'only the Keeper or an approver sends back');
const pa = Petty.approve(pw, keeper, tin, st);
const paid = Petty.reimburse(pa, keeper);
ok(paid.status === 'reimbursed' && Petty.effect(paid) === -12000, '"I paid", approved, then paid back: now it leaves the tin');
throws(() => Petty.reimburse(a1, keeper), 'an "I took cash" spend is never paid back');
throws(() => Petty.reimburse(pa, sam), 'only the Keeper pays back');
const v = Petty.voidEntry(a1, keeper, 'Recorded twice', 'now');
ok(v.status === 'voided' && v.voidReason === 'Recorded twice' && Petty.effect(v) === 0, 'voided with a reason: it no longer counts');
throws(() => Petty.voidEntry(a1, sam, 'x'), 'staff can’t void');
throws(() => Petty.voidEntry(keeperOwn, keeper, 'x'), 'a Keeper can’t void their own spend');
ok(Petty.voidEntry(top, keeper, 'Wrong tin').status === 'voided', 'a Keeper may void their own top-up');

console.log('The running total on the tin');
let t = Object.assign({}, tin);
const m1 = Petty.tinMove(t, null, top, 'e1'); t = Object.assign(t, m1);
ok(t.cash === 200000 && t.steps === 1 && t.lastEntry === 'e1', 'a top-up: cash up, one step, linked to its entry');
const m2 = Petty.tinMove(t, c && Object.assign({}, c, { status: 'cash-out', amount: 30000 }), cw, 'e2');
ok(m2.cash === 200000 + 2450 && m2.steps === 2, 'cash out → sent: only the change back moves it');
ok(Petty.tinMove(t, pw, pa, 'e3') === null, 'approving an "I paid" spend doesn’t move the cash');
throws(() => Petty.tinMove(Object.assign({}, tin, { cash: 1000 }), null, c, 'e4'), 'can’t take the tin below zero');
ok(Petty.tinMove(Object.assign({}, tin, { cash: 1000 }), null, c, 'e4', true).cash === -29000, 'unless the Keeper allows it');

console.log('A tin card');
const es = [Object.assign({ id: 'e1' }, top), Object.assign({ id: 'e2' }, cw), Object.assign({ id: 'e3' }, pa), Object.assign({ id: 'e5' }, noSlip)];
const f = Petty.figures(Object.assign({}, tin, { cash: 200000 - 27550 - 15000 }), es);
ok(f.cash === 200000 - 27550 - 15000 && f.matches, 'cash in the tin: top-up less the spend and the cash out');
ok(f.waiting.count === 1 && f.waiting.total === 27550, 'waiting for approval: one, R275.50');
ok(f.owed.count === 1 && f.owed.total === 12000 && f.slipToAdd === 1 && !f.low, 'owed R120 to someone who paid; one slip to add; not low');
ok(Petty.figures(Object.assign({}, tin, { cash: 5 }), es).matches === false, 'a running total that doesn’t match its entries is noticed');
ok(Petty.figures(Object.assign({}, tin, { cash: 90000 }), es.slice(1, 2)).cash === 90000, 'someone who sees only their own spends on a shared tin is shown the tin’s real total, not the sum of theirs');
const draftW = Object.assign({}, noSlip, { status: 'draft', taken: 0 }), outW = Object.assign({}, draftW, { status: 'cash-out', taken: 5000, amount: 5000 });
ok(Petty.pendingFor([{ before: null, mine: outW }, { before: draftW, mine: Object.assign({}, outW, { taken: 2000, amount: 2000 }) }, { before: null, mine: Object.assign({}, outW, { tin: 'other' }) }], outW.tin) === -7000,
  'cash taken while offline already counts on the phone (only this tin’s)');
ok(Petty.figures(Object.assign({}, tin, { cash: 90000 }), [], -7000).cash === 83000, 'and the tin card shows it');

console.log('Church health');
const E = (id, x) => Object.assign({ id, tin: 't1', type: 'spend', kind: 'paid', by: 'sam', date: '2026-12-01', amount: 10000, status: 'approved', keeperOk: 'kee' }, x);
const hs = [E('w', { status: 'waiting', keeperOk: '', date: '2026-11-20' }), E('w2', { status: 'waiting', keeperOk: '', date: '2026-12-08' }),
  E('o', { date: '2026-11-01' }), E('l', { slipLost: { by: 'adm', reason: 'x' }, status: 'reimbursed' }), E('self', { keeperOk: 'sam', status: 'reimbursed' }),
  E('s1', { by: 'kim', amount: 30000, date: '2026-12-02', status: 'reimbursed' }), E('s2', { by: 'kim', amount: 30000, date: '2026-12-03', status: 'reimbursed' }),
  E('far', { by: 'lee', amount: 30000, date: '2026-12-01', status: 'reimbursed' }), E('far2', { by: 'lee', amount: 30000, date: '2026-12-09', status: 'reimbursed' }),
  E('co', { kind: 'cash', status: 'cash-out', taken: 500 })];
const h = Petty.health([Object.assign({}, tin, { cash: 0 })], hs, st, '2026-12-10');
ok(h.waitingLong === 1, 'one spend waiting more than a week (not the newer one)');
ok(h.owedLong === 1, 'one reimbursement owed more than a week');
ok(h.slipToAdd === 1 && h.slipLost === 1 && h.ownApprovals === 1, 'a slip to add, a slip lost, an own-spend approval');
ok(h.splits === 1 && Petty.splitSpends(hs, st)[0].join() === 's1,s2', 'two R300 spends by one person within two days: a possible split (not a week apart)');
ok(h.mismatched === 1, 'a tin whose running total doesn’t match');
ok(Petty.splitSpends([E('a', { amount: 60000 }), E('b', { amount: 10000 })], st).length === 0, 'a spend already over R500 had a second approver: not a split');

console.log('Month end (stage 2)');
ok(Petty.monthBefore('2026-01') === '2025-12' && Petty.monthAfter('2026-12') === '2027-01' && Petty.monthOf('2026-11-28') === '2026-11', 'months before and after');
const closedTin = Object.assign({}, tin, { closedTo: '2026-10' });
ok(!Petty.isOpen(closedTin, '2026-10-31') && !Petty.isOpen(closedTin, '2026-09-02') && Petty.isOpen(closedTin, '2026-11-01') && Petty.isOpen(tin, '2020-01-01'),
  'a closed month (and everything before it) is locked; the next month is open');
const M = (id, x) => Object.assign({ id, tin: 't1', type: 'spend', kind: 'cash', by: 'sam', date: '2026-11-10', amount: 0, taken: 0, status: 'approved', keeperOk: 'kee', secondOk: '' }, x);
const nov = [M('t', { type: 'topup', amount: 100000, date: '2026-10-30', kind: undefined }), M('a', { amount: 12000, taken: 12000 }), M('b', { type: 'topup', amount: 50000, kind: undefined, date: '2026-11-15' }),
  M('c', { amount: 3000, taken: 3000, status: 'voided' }), M('d', { amount: 2000, taken: 2000, date: '2026-12-02' })];
const sum = Petty.monthSummary(tin, nov, '2026-11');
ok(sum.opening === 100000 && sum.topups === 50000 && sum.spent === 12000 && sum.closing === 138000 && sum.entries.length === 2, 'the month summary: opening, top-ups, spent, closing (a voided spend doesn’t count; December’s is next month’s)');
ok(Petty.closable({ id: 't1' }, nov, '2026-12-03').join() === '2026-10,2026-11' && Petty.closable(Object.assign({}, tin, { closedTo: '2026-10' }), nov, '2026-12-03').join() === '2026-11',
  'the months that may be closed: from the first open one to last month (never this month)');
const openOnes = nov.concat([M('w', { status: 'waiting', amount: 500, date: '2026-11-20' }), M('p', { kind: 'paid', status: 'approved', amount: 900, date: '2026-11-21' }), M('o', { status: 'cash-out', taken: 700, amount: 700, date: '2026-12-01' })]);
ok(Petty.unfinished(openOnes, 't1', '2026-11').map(e => e.id).join() === 'w,p', 'before closing: a spend waiting and an "I paid" not yet paid back in November must be finished (December’s cash out may wait)');
throws(() => Petty.closeMonth(Object.assign({}, tin, { cash: 136000 }), openOnes, '2026-11', 136000, keeper, '', '2026-12-03 09:00'), 'so the month can’t close yet');
const t136 = Object.assign({}, tin, { cash: 136000 });
throws(() => Petty.closeMonth(t136, nov, '2026-11', 136000, admin, '', '2026-12-03 09:00'), 'only a Keeper closes a month');
throws(() => Petty.closeMonth(t136, nov, '2026-12', 136000, keeper, '', '2026-12-03 09:00'), 'not before the month has ended');
throws(() => Petty.closeMonth(Object.assign({}, t136, { closedTo: '2026-11' }), nov, '2026-11', 136000, keeper, '', '2026-12-03 09:00'), 'not a month already closed');
let cl = Petty.closeMonth(t136, nov, '2026-11', 136000, keeper, '', '2026-12-03 09:00');
ok(cl.adjust === null && cl.month.expected === 136000 && cl.month.difference === 0 && cl.month.closedBy === 'kee', 'the count matches: closed, nothing to adjust');
throws(() => Petty.closeMonth(t136, nov, '2026-11', 132000, keeper, ' ', '2026-12-03 09:00'), 'a different count needs a reason');
cl = Petty.closeMonth(t136, nov, '2026-11', 132000, keeper, 'Short R40 – cannot account for it', '2026-12-03 09:00');
ok(cl.month.difference === -4000 && cl.adjust.kind === 'short' && cl.adjust.amount === 4000 && cl.adjust.status === 'waiting' && cl.adjust.date === '2026-12-03' && Petty.effect(cl.adjust) === 0,
  'R40 short: an adjustment waits, dated today (in the open month), and doesn’t move the cash yet');
const adjT = Object.assign({}, t136, { closedTo: '2026-11' }), adj = Object.assign({ id: 'adj' }, cl.adjust);
ok(Petty.mayApprove(adj, keeper, adjT, st) === '' && Petty.mayApprove(adj, Object.assign({}, admin, { id: 'kee' }), adjT, st) === '' && Petty.mayApprove(adj, council, adjT, st) === '',
  'the Keeper doesn’t approve an adjustment – nor an Administrator who recorded it, nor the Council');
const adjOk = Petty.approve(adj, admin, adjT, st, '2026-12-04');
ok(adjOk.status === 'approved' && adjOk.keeperOk === 'adm' && Petty.effect(adjOk) === -4000 && Petty.tinMove(adjT, adj, adjOk, 'adj').cash === 132000, 'an Administrator approves it: the tin now holds what was counted');
ok(Petty.effect(Object.assign({}, adjOk, { kind: 'over' })) === 4000, 'a surplus adds cash');
throws(() => Petty.sendBack(adj, admin, 'why?'), 'an adjustment isn’t sent back (void it with a reason instead)');
throws(() => Petty.voidEntry(M('old', { date: '2026-11-10' }), keeper, 'Twice', '2026-12-04', adjT), 'nothing in a closed month can be voided');
ok(Petty.mayApprove(M('late', { status: 'waiting', date: '2026-11-29', slipAt: 'x' }), keeper, adjT, st) === '', 'nor approved');
const mo = Object.assign({ id: 't1_2026-11' }, cl.month);
throws(() => Petty.confirmMonth(mo, Object.assign({}, admin, { id: 'kee' }), '2026-12-04'), 'the Keeper who closed it can’t confirm it (even as an Administrator)');
throws(() => Petty.confirmMonth(mo, sam, '2026-12-04'), 'a staff member can’t confirm it');
const conf = Petty.confirmMonth(mo, council, '2026-12-04');
ok(conf.confirmedBy.by === 'cou', 'a Council member (the Treasurer) confirms it');
throws(() => Petty.confirmMonth(conf, admin, '2026-12-05'), 'only once');
const hm = Petty.health([Object.assign({}, tin, { cash: 0 })], [adj, M('z', { date: '2026-10-01', amount: 0 })], st, '2026-12-10', [mo]);
ok(hm.adjustWaiting === 1 && hm.notClosed === 1 && hm.notConfirmed === 1, 'Church health: an adjustment waiting, a tin with last month not closed, a month not yet confirmed');

// What the month-end screens rely on
ok(Petty.isOpen(adjT, '2026-11-30') === false && Petty.isOpen(adjT, '2026-12-01') === true && Petty.monthAfter(adjT.closedTo) + '-01' === '2026-12-01', 'the date a spend may be given starts on the first of the month after the closed one (the form’s earliest date)');
ok(Petty.isOpen(Object.assign({}, tin, { closedTo: '2026-12' }), '2027-01-01') && Petty.monthAfter('2026-12') === '2027-01', 'and across the new year');
const closedSum = Petty.monthSummary(adjT, nov.concat([adjOk]), '2026-11'), nextSum = Petty.monthSummary(adjT, nov.concat([adjOk]), '2026-12');
ok(closedSum.adjusted === 0 && closedSum.entries.every(e => e.type !== 'adjust'), 'the adjustment from a count is dated in the open month, so the closed month’s summary stays as it was (the screen lists the adjustment beside it, by its month)');
ok(nextSum.adjusted === -4000 && nextSum.entries.some(e => e.type === 'adjust') && adjOk.month === '2026-11', 'and the next month’s summary carries it, once approved');
ok(Petty.unfinished(nov.concat([M('dr', { status: 'draft', date: '2026-11-12' })]), 't1', '2026-11').length === 0, 'a draft doesn’t stop a month closing (the form dates it today when it is opened)');
ok(Petty.closable(Object.assign({}, tin, { closedTo: '2026-11' }), nov, '2026-12-03').length === 0, 'with last month closed nothing more is offered until the month ends');
ok(Petty.mayApprove(adj, Object.assign({}, admin, { admin: false, council: true, id: 'cou' }), adjT, st) === '', 'a Council member who isn’t an Administrator doesn’t approve an adjustment, but confirms the month');

{   // stage 3 (own names, so they don't clash with the ones above)
console.log('Stage 3: transfers between tins');
const tA = { id: 'tA', name: 'Office tin', kind: 'shared', users: ['sam'], cash: 80000, steps: 4, active: true };
const tB = { id: 'tB', name: 'Hall tin', kind: 'shared', users: ['kim'], cash: 10000, steps: 2, active: true };
const kee2 = { id: 'kee2', keeper: true };
throws(() => Petty.newTransfer(tA, tB, sam, 5000, 'For the fete', '2026-12-05'), 'staff don’t move cash between tins');
throws(() => Petty.newTransfer(tA, tA, keeper, 5000, 'Why', '2026-12-05'), 'not from a tin to itself');
throws(() => Petty.newTransfer(tA, Object.assign({}, tB, { active: false }), keeper, 5000, 'Why', '2026-12-05'), 'not into a tin that is no longer in use');
throws(() => Petty.newTransfer(tA, tB, keeper, 5000, '  ', '2026-12-05'), 'a reason is needed');
throws(() => Petty.newTransfer(tA, tB, keeper, 0, 'Why', '2026-12-05'), 'an amount is needed');
throws(() => Petty.newTransfer(tA, tB, keeper, 90000, 'Why', '2026-12-05'), 'not more than the tin holds');
throws(() => Petty.newTransfer(tA, Object.assign({}, tB, { closedTo: '2026-12' }), keeper, 5000, 'Why', '2026-12-05'), 'not into a tin whose month is closed');
const tr = Object.assign({ id: 'tr1' }, Petty.newTransfer(tA, tB, keeper, 30000, 'Hall needs cash for the fete', '2026-12-05T08:00'));
ok(tr.status === 'waiting' && tr.tin === 'tA' && tr.toTin === 'tB' && tr.date === '2026-12-05' && tr.by === 'kee', 'a Keeper records a transfer; it waits for approval');
ok(Petty.effect(tr) === 0 && Petty.effectOn(tr, 'tB') === 0 && Petty.transferMove(tA, tB, null, tr, 'tr1') === null, 'nothing moves while it waits');
ok(Petty.mayApprove(tr, keeper, tA, st, tB) === '', 'the Keeper who recorded it can’t approve it');
ok(Petty.mayApprove(tr, Object.assign({}, keeper, { admin: true }), tA, st, tB) === '', 'not even as an Administrator');
ok(Petty.mayApprove(tr, sam, tA, st, tB) === '' && Petty.mayApprove(tr, council, tA, st, tB) === '', 'staff and the Council don’t give the first approval');
ok(Petty.mayApprove(tr, kee2, tA, st, tB) === 'keeper' && Petty.mayApprove(tr, admin, tA, st, tB) === 'keeper', 'another Keeper or an Administrator does');
ok(Petty.mayApprove(tr, kee2, Object.assign({}, tA, { closedTo: '2026-12' }), st, tB) === '' && Petty.mayApprove(tr, kee2, tA, st, Object.assign({}, tB, { closedTo: '2026-12' })) === '', 'not once either tin’s month is closed');
const trOk = Petty.approve(tr, kee2, tA, st, '2026-12-05', tB);
ok(trOk.status === 'approved' && trOk.keeperOk === 'kee2' && Petty.effect(trOk) === -30000 && Petty.effectOn(trOk, 'tB') === 30000, 'within the level one approval is enough: R300 out of one tin, into the other');
const mv = Petty.transferMove(tA, tB, tr, trOk, 'tr1');
ok(mv.from.cash === 50000 && mv.from.steps === 5 && mv.to.cash === 40000 && mv.to.steps === 3 && mv.from.lastEntry === 'tr1' && mv.to.lastEntry === 'tr1', 'both running totals move one step, in the same write');
throws(() => Petty.transferMove(Object.assign({}, tA, { cash: 100 }), tB, tr, trOk, 'tr1'), 'a transfer never takes the tin below zero');
const trEs = [Object.assign({}, top, { tin: 'tA' }), trOk];
ok(Petty.cashIn(trEs, 'tA') === 170000 && Petty.cashIn(trEs, 'tB') === 30000, 'balances worked out from the entries count transfers out and in');
const big = Object.assign({}, tr, { id: 'tr2', amount: 70000 });
const big1 = Petty.approve(big, kee2, tA, st, '2026-12-05', tB);
ok(big1.status === 'waiting' && Petty.effect(big1) === 0, 'over the level: the first approval isn’t enough');
ok(Petty.mayApprove(big1, kee2, tA, st, tB) === '' && Petty.mayApprove(big1, Object.assign({}, admin, { id: 'kee' }), tA, st, tB) === '', 'the second is neither the first approver nor the one who recorded it');
ok(Petty.mayApprove(big1, council, tA, st, tB) === 'second', 'a Council member (or an Administrator) gives the second');
ok(Petty.approve(big1, council, tA, st, '2026-12-05', tB).status === 'approved', 'then it is approved');
ok(Petty.approve(Petty.approve(big, council, tA, st, '', tB), kee2, tA, st, '', tB).status === 'approved', 'either approval may come first');
throws(() => Petty.voidEntry(trOk, kee2, 'Wrong', '2026-12-06', tA, tB), 'an approved transfer isn’t voided (move the cash back with another transfer)');
ok(Petty.voidEntry(tr, keeper, 'Not needed after all', '2026-12-05', tA, tB).status === 'voided', 'a waiting transfer may be voided with a reason – even by the Keeper who recorded it');
throws(() => Petty.voidEntry(tr, keeper, 'x', '2026-12-05', tA, Object.assign({}, tB, { closedTo: '2026-12' })), 'not once the other tin’s month is closed');
const sumA = Petty.monthSummary(tA, trEs, '2026-12'), sumB = Petty.monthSummary(tB, trEs, '2026-12');
ok(sumA.transferredOut === 30000 && sumA.closing === 170000 && sumB.transferredIn === 30000 && sumB.closing === 30000 && sumB.entries.length === 1, 'the month summary shows transfers out of and into each tin');
ok(Petty.unfinished([tr], 'tB', '2026-12').length === 1 && Petty.unfinished([tr], 'tA', '2026-12').length === 1, 'a waiting transfer stops either tin’s month from closing');
ok(Petty.health([tA, tB], [tr], st, '2026-12-20', []).transfersWaitingLong === 1, 'Church health: a transfer waiting over a week');
ok(Petty.transfersWaiting([tr, trOk], 'tB').length === 1, 'the transfers waiting that touch a tin');
const fin = Petty.spentBetween([Object.assign({}, top, { tin: 'tA', date: '2026-12-01' }), trOk,
  { tin: 'tA', type: 'spend', kind: 'paid', status: 'reimbursed', amount: 4000, category: 'Refreshments', date: '2026-12-03' },
  { tin: 'tA', type: 'spend', kind: 'paid', status: 'waiting', amount: 9000, category: 'Refreshments', date: '2026-12-03' },
  { tin: 'tA', type: 'spend', kind: 'cash', status: 'approved', taken: 3000, amount: 2500, category: '', date: '2026-11-30' }], '2026-12-01', '2026-12-31');
ok(fin.spent === 4000 && fin.topups === 200000 && fin.byCategory.Refreshments === 4000 && !fin.byCategory.Other, 'the Finance line: what left petty cash in the dates given, by category – transfers between tins left out');

console.log('Stage 3: the own-spend switch per tin');
ok(Petty.selfChoice({}) === 'church' && Petty.selfChoice({ selfApprove: true }) === 'on' && Petty.selfChoice({ selfApprove: false }) === 'off', 'a tin follows the church, or is on or off for itself');
throws(() => Petty.setSelf(tA, 'on', keeper), 'a Keeper can’t change it');
throws(() => Petty.setSelf(tA, 'on', council), 'nor the Council');
ok(Petty.setSelf(tA, 'on', admin) === true && Petty.setSelf(tA, 'off', { id: 'rec', rector: true }) === false && Petty.setSelf(tA, 'church', admin) === null, 'an Administrator or the Rector sets it: on, off, or back to the church’s setting');
const own = Object.assign(Petty.newSpend('tA', 'sam', 'paid'), { id: 'o1', amount: 2000, slipAt: 'x', status: 'waiting' });
ok(Petty.mayApprove(own, sam, tA, {}) === '' && Petty.mayApprove(own, sam, tA, { pettySelfApprove: true }) === 'keeper', 'church-wide off (the default): no own approval; on: own approval');
ok(Petty.mayApprove(own, sam, Object.assign({}, tA, { selfApprove: false }), { pettySelfApprove: true }) === '', 'a tin switched off stays off even when the church allows it');
ok(Petty.mayApprove(own, sam, Object.assign({}, tA, { selfApprove: true }), {}) === 'keeper', 'a tin switched on allows it there only');
ok(Petty.mayApprove(Object.assign({}, own, { amount: 60000 }), sam, Object.assign({}, tA, { selfApprove: true }), {}) === '', 'never over the level');
ok(Petty.health([Object.assign({}, tA, { selfApprove: true }), tB], [], {}, '2026-12-20', []).selfOnTins === 1, 'Church health: a tin switched on while the church’s setting is off');
// Church health: nothing to close yet, and counts that clear when a new financial year starts (finished for Opus, 0.134.0)
const fresh = Object.assign({}, tin, { id: 'tf', closedTo: undefined });
ok(Petty.health([fresh], [E('n1', { tin: 'tf', date: '2026-12-02' })], st, '2026-12-10', []).notClosed === 0, 'a tin whose only entries are in this month has nothing to close yet (as the Month end tab)');
ok(Petty.health([fresh], [E('n1', { tin: 'tf', date: '2026-11-02' })], st, '2026-12-10', []).notClosed === 1, 'once last month has entries, it has a month to close');
ok(Petty.health([Object.assign({}, fresh, { closedTo: '2026-11' })], [E('n1', { tin: 'tf', date: '2026-11-02' })], st, '2026-12-10', []).notClosed === 0, 'and once it is closed, nothing');
ok(Petty.health([Object.assign({}, fresh, { closedTo: '2026-10' })], [E('n1', { tin: 'tf', date: '2026-12-02' })], st, '2026-12-10', []).notClosed === 1, 'a tin closed to October has November to close even with no entries in it');
const lastYear = [E('ly1', { date: '2026-04-20', slipLost: { by: 'adm', reason: 'x' }, status: 'reimbursed' }), E('ly2', { date: '2026-04-21', keeperOk: 'sam', status: 'reimbursed' }),
  E('ly3', { type: 'adjust', kind: 'short', date: '2026-04-30', keeperOk: 'adm' }),
  E('ly4', { by: 'kim', amount: 30000, date: '2026-04-01', status: 'reimbursed' }), E('ly5', { by: 'kim', amount: 30000, date: '2026-04-02', status: 'reimbursed' })];
const hy = Petty.health([Object.assign({}, tin, { cash: 0 })], lastYear, st, '2026-12-10', []);
ok(hy.slipLost === 0 && hy.ownApprovals === 0 && hy.adjustments === 0 && hy.splits === 0, 'lost slips, own approvals, adjustments and possible splits from last financial year (before May) no longer show');
const hy2 = Petty.health([Object.assign({}, tin, { cash: 0 })], lastYear, Object.assign({}, st, { financeYearStart: 1 }), '2026-12-10', []);
ok(hy2.slipLost === 1 && hy2.ownApprovals === 1 && hy2.adjustments === 1 && hy2.splits === 1, 'but they do while they are in the church’s current financial year (here from January)');


console.log('Messages (finished for Opus, 0.134.0)');
{
  const D = (x) => Object.assign({ settings: {}, tin: tin, keepers: ['kee'], admins: ['adm'], council: ['cou'], tins: {} }, x);
  const sp = (x) => Object.assign({ id: 'm1', tin: 't1', type: 'spend', kind: 'paid', by: 'sam', amount: 12000, what: 'Milk', status: 'waiting', keeperOk: '', secondOk: '', date: '2026-12-01' }, x);
  const draft = sp({ status: 'draft' });
  let n = Petty.notices(draft, sp(), sam, D());
  ok(n.length === 1 && n[0].note === 'waiting' && n[0].to === 'kee' && n[0].id === 'petty_m1_waiting_kee', 'a spend sent for approval: the Keeper is told, once (its own id)');
  ok(Petty.notices(draft, sp(), sam, D({ keepers: ['sam'] }))[0].to === 'adm', 'the Keeper’s own spend: an Administrator is told when there is no other Keeper');
  ok(Petty.notices(draft, sp(), sam, D({ tin: Object.assign({}, tin, { selfApprove: true }) })).length === 0, 'nobody is told when the spender may approve it themselves');
  ok(Petty.notices(draft, sp({ amount: 60000 }), sam, D({ tin: Object.assign({}, tin, { selfApprove: true }) })).length === 1, '…unless it is over the level');
  ok(Petty.notices(sp(), sp(), sam, D()).length === 0 && Petty.notices(draft, sp(), kim, D()).length === 0, 'nothing when it was already waiting, or when someone else saves it');
  const big = sp({ amount: 60000 }), firstOk = Object.assign({}, big, { keeperOk: 'kee' });
  n = Petty.notices(big, firstOk, keeper, D({ council: ['cou', 'sam'] }));
  ok(n.map(x => x.note + ':' + x.to).join() === 'second:adm,second:cou', 'over the level, the first approval asks the Administrators and the Council – never the spender or the first approver');
  ok(Petty.notices(firstOk, Object.assign({}, firstOk, { secondOk: 'cou', status: 'approved' }), council, D()).map(x => x.note + ':' + x.to).join() === 'approved:sam', 'the second approval completes it: the spender is told it is approved');
  ok(Petty.notices(sp(), sp({ status: 'sent-back', backNote: 'Retake the photo', decidedAt: '2026-12-02 10:15' }), keeper, D())[0].id === 'petty_m1_back_202612021015_sam', 'sent back: the spender is told');
  const again = Petty.notices(sp({ status: 'sent-back', backNote: 'x', decidedAt: '2026-12-02 10:15' }), sp({ backNote: 'x', decidedAt: '2026-12-02 10:15' }), sam, D());
  ok(again.length === 1 && again[0].id === 'petty_m1_waiting_202612021015_kee', 'sent again after that: the Keeper is told again (a new id, so it isn’t taken for the first)');
  ok(Petty.notices(sp({ status: 'approved', keeperOk: 'kee' }), sp({ status: 'reimbursed', keeperOk: 'kee', paidBy: 'kee' }), keeper, D())[0].note === 'paid', 'paid back: the spender is told');
  ok(Petty.notices(sp(), sp({ status: 'approved', keeperOk: 'sam' }), sam, D()).length === 0, 'nobody is told about their own change');
  const tr = { id: 'x1', tin: 't1', toTin: 't2', type: 'transfer', amount: 20000, by: 'kee', status: 'waiting', keeperOk: '', secondOk: '', date: '2026-12-01' };
  ok(Petty.notices(null, tr, keeper, D({ keepers: ['kee', 'k2'] })).map(x => x.note + ':' + x.to).join() === 'transfer:k2,transfer:adm', 'a transfer recorded: the other Keepers and the Administrators');
  ok(Petty.notices(tr, Object.assign({}, tr, { status: 'approved', keeperOk: 'adm' }), admin, D()).map(x => x.note + ':' + x.to).join() === 'approved:kee', 'approved: whoever recorded it can move the cash');
  const tinsMoved = { t1: { before: 60000, after: 48000, steps: 7, low: 50000 } };
  n = Petty.notices(draft, sp({ status: 'cash-out', kind: 'cash', taken: 12000 }), sam, D({ tins: tinsMoved }));
  ok(n.map(x => x.id).join() === 'petty_t1_low7_kee,petty_t1_low7_adm', 'taking the tin below its low mark tells the Keepers and Administrators, once for that step');
  ok(Petty.notices(draft, sp({ status: 'cash-out' }), sam, D({ tins: { t1: { before: 45000, after: 40000, steps: 8, low: 50000 } } })).length === 0, 'already low: not told again');
  ok(Petty.notices(null, Object.assign({}, tr, { status: 'approved' }), keeper, D({ tins: { t1: { before: 60000, after: 40000, steps: 2, low: 0 } } })).every(x => x.note !== 'low'), 'a tin with no low mark is never “low”');
  const w = Petty.noteWords('waiting', sp());
  ok(w.title && /\{name\}/.test(w.body) && w.fill.amount === 12000 && w.fill.what === 'Milk', 'the words of a message, with what to fill in');
  ok(/second approver/.test(Petty.noteWords('second', tr).body) && /move the cash/.test(Petty.noteWords('approved', tr).body) && /pay you back/.test(Petty.noteWords('approved', sp()).body), 'transfers and “I paid” have their own words');
  ok(Petty.noteWords('low', Object.assign({}, tin, { cash: 400 })).fill.low === 50000 && Petty.noteWords('nonsense', sp()) === null, 'a low tin; anything else has no words');
}
}
console.log(fails ? '\n' + fails + ' FAILED' : '\nAll petty cash tests passed');
process.exit(fails ? 1 : 0);
