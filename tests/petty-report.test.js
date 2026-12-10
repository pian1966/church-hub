// Run: node tests/petty-report.test.js – the Petty cash reports (js/petty-report.js). Made-up figures only.
const Petty = require('../js/petty.js');
const R = require('../js/petty-report.js');
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ✓ ' : '  ✗ ') + msg); if (!cond) fails++; };
const e = (id, tin, date, amount, more) => Object.assign({ id, tin, date, amount, taken: 0, type: 'spend', kind: 'paid', status: 'reimbursed', by: 'sam', category: 'Refreshments' }, more);

const tins = [{ id: 'a' }, { id: 'b' }];
const entries = [
  e('t0', 'a', '2026-04-02', 100000, { type: 'topup', status: 'approved' }),
  e('s0', 'a', '2026-04-10', 10000),                                             // last financial year
  e('s1', 'a', '2026-05-05', 20000),                                             // May: confirmed on tin a
  e('x1', 'a', '2026-05-20', 30000, { type: 'transfer', toTin: 'b', status: 'approved' }),
  e('s2', 'b', '2026-06-01', 5000, { by: 'kim', category: 'Travel and fuel' }),   // June: closed, not confirmed
  e('s3', 'a', '2026-06-15', 7000, { status: 'waiting' }),                       // not counted yet
  e('a1', 'a', '2026-06-20', 1000, { type: 'adjust', kind: 'short', status: 'approved' }),
  e('d1', 'a', '2026-06-21', 999, { status: 'draft' }),
  e('v1', 'a', '2026-06-22', 999, { status: 'voided' })
];
const months = [{ tin: 'a', month: '2026-05', confirmedBy: { by: 'adm' } }, { tin: 'b', month: '2026-05' }, { tin: 'a', month: '2026-06' }];
const run = more => R.build(Object.assign({ tins, entries, months, tin: '', from: '2026-05-01', to: '2027-04-30', which: 'both' }, more));
const ids = r => r.rows.map(x => x.e.id).join();

console.log('Periods');
ok(JSON.stringify(R.years(entries, {}, '2026-07-01')) === JSON.stringify([{ from: '2026-05-01', to: '2027-04-30' }, { from: '2025-05-01', to: '2026-04-30' }]), 'financial years from May, newest first, back to the first entry');
ok(R.years(entries, { financeYearStart: 1 }, '2026-07-01').length === 1 && R.years(entries, { financeYearStart: 1 }, '2026-07-01')[0].to === '2026-12-31', 'the church’s own starting month is used');
const q = R.quarters(entries, {}, '2026-08-02');
ok(q[0].from === '2026-08-01' && q[0].n === 2 && q[0].to === '2026-10-31' && q[1].from === '2026-05-01' && q[2].n === 4 && q[2].to === '2026-04-30', 'quarters of the financial year, only those that have begun');
ok(R.monthList(entries, '2026-06-30').join() === '2026-06,2026-05,2026-04', 'months since the first entry');
ok(R.range({ kind: 'month', month: '2028-02' }).to === '2028-02-29', 'a month ends on its last day (leap year too)');
ok(R.range({ kind: 'quarter', quarter: '2026-11-01' }).to === '2027-01-31' && R.range({ kind: 'year', year: '2026-05-01' }).to === '2027-04-30', 'a quarter and a year run over New Year');
ok(R.range({ kind: 'dates', from: '2026-05-02', to: '2026-05-01' }) === null && R.range({ kind: 'dates', from: '', to: '2026-05-01' }) === null, 'dates that are missing or backwards give no report');

console.log('All tins, both');
let r = run();
ok(ids(r) === 's1,x1,s2,s3,a1', 'every entry in the period, oldest first, without drafts and voided ones');
ok(r.opening === 90000 && r.spent === 25000 && r.topups === 0 && r.adjusted === -1000 && r.closing === 64000, 'opening, spent, adjustments and closing cash');
ok(r.opening - r.spent + r.topups + r.adjusted === r.closing && r.movedIn === 0 && r.movedOut === 0, 'a transfer between tins changes nothing across all tins');
ok(r.byCategory.Refreshments === 20000 && r.byCategory['Travel and fuel'] === 5000, 'totals by category');
ok(r.byPerson.map(p => p.id + p.spent).join() === 'sam20000,kim5000', 'totals by person, biggest first');
ok(r.rows[0].confirmed && !r.rows[1].confirmed && !r.rows[2].confirmed, 'confirmed only where the month is confirmed – a transfer needs both tins');
ok(r.unconfirmed.count === 4 && r.unconfirmed.spent === 5000 && r.unconfirmed.adjusted === -1000, 'how much of the totals is unconfirmed');
ok(r.notCounted === 1, 'a spend still waiting is listed but not counted');

console.log('Confirmed or unconfirmed only');
r = run({ which: 'confirmed' });
ok(ids(r) === 's1' && r.spent === 20000 && r.leftOut.count === 4 && r.leftOut.net === -6000, 'confirmed only, and what it leaves out');
ok(r.opening - r.spent + r.leftOut.net === r.closing, 'it still adds up to the real cash');
r = run({ which: 'unconfirmed' });
ok(ids(r) === 'x1,s2,s3,a1' && r.spent === 5000 && r.leftOut.net === -20000, 'unconfirmed only');

console.log('One tin');
r = run({ tin: 'a' });
ok(ids(r) === 's1,x1,s3,a1' && r.movedOut === 30000 && r.movedIn === 0 && r.closing === 39000 && r.rows[1].confirmed, 'one tin: cash moved out, and its own month decides');
r = run({ tin: 'b' });
ok(ids(r) === 'x1,s2' && r.movedIn === 30000 && r.opening === 0 && r.closing === 25000 && !r.rows[0].confirmed, 'the other tin: cash moved in');
r = run({ from: '2026-04-01', to: '2026-04-30' });
ok(r.opening === 0 && r.topups === 100000 && r.spent === 10000 && r.closing === 90000, 'an earlier period');
ok(Petty.seesEverything({ council: true }) && Petty.seesEverything({ keeper: true }) && Petty.seesEverything({ admin: true }) && !Petty.seesEverything({ id: 'sam' }), 'Keepers, Administrators and Council members see everything');


console.log('Agreeing with the month summaries (checked for Opus, 0.134.0)');
{
  // A year of made-up entries on two tins: top-ups, both kinds of spend, transfers both ways, count differences (one dated in the
  // next financial year), something waiting, a draft and a voided one – every month.
  const T2 = [{ id: 'a' }, { id: 'b' }], es = [], cats = ['Refreshments', 'Travel and fuel', 'Other'];
  let n = 0;
  const add = (x) => es.push(Object.assign({ id: 'g' + (n++), taken: 0, type: 'spend', kind: 'paid', status: 'reimbursed', by: ['sam', 'kim', 'lee'][n % 3], category: cats[n % 3] }, x));
  add({ tin: 'a', date: '2026-04-28', amount: 200000, type: 'topup', status: 'approved' });
  add({ tin: 'b', date: '2026-04-29', amount: 50000, type: 'topup', status: 'approved' });
  for (let i = 0; i < 12; i++) {
    const y = 2026 + Math.floor((4 + i) / 12), m = String((4 + i) % 12 + 1).padStart(2, '0'), d = day => y + '-' + m + '-' + String(day).padStart(2, '0');
    add({ tin: 'a', date: d(3), amount: 1000 + i * 37 });
    add({ tin: 'a', date: d(9), amount: 2500 + i, taken: 3000, kind: 'cash', status: 'approved' });
    add({ tin: 'b', date: d(12), amount: 800 + i * 3, kind: 'cash', status: 'approved', taken: 900 + i * 3 });
    add({ tin: i % 2 ? 'a' : 'b', toTin: i % 2 ? 'b' : 'a', date: d(15), amount: 4000 + i, type: 'transfer', status: 'approved' });
    add({ tin: 'a', date: d(20), amount: 30000, type: 'topup', status: 'approved' });
    add({ tin: 'b', date: d(21), amount: 600, type: 'adjust', kind: i % 2 ? 'over' : 'short', status: 'approved', month: y + '-' + m });
    add({ tin: 'a', date: d(22), amount: 9999, status: 'draft' });
    add({ tin: 'a', date: d(23), amount: 8888, status: 'voided' });
    add({ tin: 'b', date: d(24), amount: 777, status: 'waiting' });
  }
  // April's count on tin a, closed in May (the next financial year), and a count from March 2026 approved in this one
  add({ tin: 'a', date: '2027-05-03', amount: 1500, type: 'adjust', kind: 'short', status: 'approved', month: '2027-04' });
  add({ tin: 'a', date: '2026-05-02', amount: 200, type: 'adjust', kind: 'over', status: 'approved', month: '2026-04' });
  const months = [], year = { from: '2026-05-01', to: '2027-04-30' };
  const rep = (x) => R.build(Object.assign({ tins: T2, entries: es, months: [], tin: '', which: 'both' }, year, x));
  const same = (r, s) => r.opening === s.opening && r.topups === s.topups && r.spent === s.spent && r.adjusted === s.adjusted
    && r.movedIn === s.transferredIn && r.movedOut === s.transferredOut && r.closing === s.closing;
  let allMonths = true, tot = { a: { spent: 0, topups: 0, adjusted: 0, inn: 0, out: 0 }, b: { spent: 0, topups: 0, adjusted: 0, inn: 0, out: 0 } };
  for (let i = 0; i < 12; i++) {
    const m = Petty.monthOf(R.range({ kind: 'month', month: (2026 + Math.floor((4 + i) / 12)) + '-' + String((4 + i) % 12 + 1).padStart(2, '0') }).from);
    months.push(m);
    ['a', 'b'].forEach(t => {
      const r = rep(Object.assign({ tin: t }, R.range({ kind: 'month', month: m }))), s = Petty.monthSummary({ id: t }, es, m);
      if (!same(r, s) || r.rows.length !== s.entries.length) { allMonths = false; console.log('    differs', t, m); }
      tot[t].spent += s.spent; tot[t].topups += s.topups; tot[t].adjusted += s.adjusted; tot[t].inn += s.transferredIn; tot[t].out += s.transferredOut;
    });
  }
  ok(allMonths, 'every month of the year, on each tin: the report for that month gives the month summary’s figures and entries');
  ['a', 'b'].forEach(t => {
    const r = rep({ tin: t }), first = Petty.monthSummary({ id: t }, es, months[0]), last = Petty.monthSummary({ id: t }, es, months[11]);
    ok(r.opening === first.opening && r.closing === last.closing && r.spent === tot[t].spent && r.topups === tot[t].topups && r.adjusted === tot[t].adjusted
      && r.movedIn === tot[t].inn && r.movedOut === tot[t].out, 'tin ' + t + ': the year’s report is the twelve month summaries added up (opening of the first, closing of the last)');
  });
  const all = rep();
  ok(all.spent === tot.a.spent + tot.b.spent && all.topups === tot.a.topups + tot.b.topups && all.adjusted === tot.a.adjusted + tot.b.adjusted
    && all.closing === Petty.monthSummary({ id: 'a' }, es, months[11]).closing + Petty.monthSummary({ id: 'b' }, es, months[11]).closing,
    'all tins: the two tins added up, and transfers between them cancel out');
  ok(all.opening + all.topups - all.spent + all.adjusted === all.closing, 'opening + top-ups − spent ± count differences = closing');
  ok(Object.values(all.byCategory).reduce((x, y) => x + y, 0) === all.spent && all.byPerson.reduce((x, p) => x + p.spent, 0) === all.spent, 'by category and by person both add up to what was spent');
  ok(all.countsBefore.length === 1 && all.countsBefore[0].month === '2026-04' && all.countsBefore[0].change === 200, 'a count difference in this year from counting last year’s April is pointed out');
  ok(all.countsAfter.length === 1 && all.countsAfter[0].month === '2027-04' && all.countsAfter[0].change === -1500, 'and April’s count, closed in May (next year), is pointed out as not in these figures');
  ok(rep({ tin: 'b' }).countsAfter.length === 0 && rep({ from: '2027-05-01', to: '2028-04-30' }).countsBefore[0].month === '2027-04', 'only for the tin chosen; next year’s report shows it as belonging to April');
  // confirmed months: a transfer counts as confirmed on one tin's report when that tin's month is, and on all tins when both are
  const conf = [{ tin: 'a', month: '2026-05', confirmedBy: { by: 'adm' } }];
  const ta = R.build({ tins: T2, entries: es, months: conf, tin: 'a', from: '2026-05-01', to: '2026-05-31', which: 'confirmed' });
  const tAll = R.build({ tins: T2, entries: es, months: conf, tin: '', from: '2026-05-01', to: '2026-05-31', which: 'confirmed' });
  ok(ta.rows.some(x => x.e.type === 'transfer') && !tAll.rows.some(x => x.e.type === 'transfer'), 'a transfer is confirmed on tin a’s report when May is confirmed there, but not on all tins until tin b’s May is too');
  ok(ta.opening - ta.spent + ta.topups + ta.adjusted + ta.movedIn - ta.movedOut + ta.leftOut.net === ta.closing, 'what a Confirmed report leaves out still adds up to the real cash');
}
console.log(fails ? fails + ' failed' : 'All passed');
process.exit(fails ? 1 : 0);
