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

console.log(fails ? fails + ' failed' : 'All passed');
process.exit(fails ? 1 : 0);
