// Run: node tests/office-report.test.js – the counts a church's app sends to Church & Trellis's office (js/office-report.js), held against
// every line of okReport in office/firestore.rules. Made-up data only.
'use strict';
const fs = require('fs'), path = require('path');
const R = require('../js/office-report.js'), Access = require('../js/access.js'), Coffee = require('../js/coffee.js');
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ✓ ' : '  ✗ ') + msg); if (!cond) fails++; };
const today = '2027-03-10', V = '1.4.27';
const P = (id, x) => Object.assign({ id, category: 'Church Partner', familyRole: 'adult', appRole: 'member' }, x);
const settings = x => Object.assign({ churchName: 'Grace Church', country: 'ZA', officeReg: { members: 120, at: '2027-03-01', by: 'a' } }, x);
const build = (st, people, version) => R.build({ people: people || [] }, settings(st), version || V, today);

/* ---------- okReport itself, read from the rules, so that a change there is noticed here ---------- */
const rules = fs.readFileSync(path.join(__dirname, '..', 'office', 'firestore.rules'), 'utf8');
const body = rules.slice(rules.indexOf('function okReport(d)'), rules.indexOf('// The prayer circle (cards, approved'));
const list = s => s.match(/'([^']+)'/g).map(x => x.slice(1, -1));
const must = list(/hasAll\(\[([^\]]+)\]/.exec(body)[1]), may = list(/hasOnly\(\[([^\]]+)\]/.exec(body)[1]);
const oneOf = k => list(new RegExp("d\\." + k + " in \\[([^\\]]+)\\]").exec(body)[1]);
const top = k => +new RegExp('okCount\\(d\\.' + k + ', (\\d+)\\)').exec(body)[1];
const count = (v, max) => Number.isInteger(v) && v >= 0 && v <= max;
/** The same answer as okReport (sentAt is added by js/office.js). */
function okReport(d0) {
  const d = Object.assign({ sentAt: 1 }, d0), has = k => k in d, parts = v => Array.isArray(v) && v.length <= 60 && v.join(',').length <= 2000 && v.every(x => typeof x === 'string' && /^[a-z][a-z0-9-]{0,30}$/.test(x));
  return must.every(has) && Object.keys(d).every(k => may.includes(k)) && oneOf('setup_status').includes(d.setup_status) && oneOf('plan').includes(d.plan)
    && (!has('city') || (typeof d.city === 'string' && d.city.length >= 1 && d.city.length <= 80)) && (!has('billing') || d.billing === null || oneOf('billing').includes(d.billing))
    && (!has('monthly_zar') || (typeof d.monthly_zar === 'number' && d.monthly_zar >= 0 && d.monthly_zar <= 100000))
    && ['members_total', 'members_on_app', 'holiday_months'].every(k => !has(k) || count(d[k], top(k)))
    && (!has('days_since_active') || d.days_since_active === null || count(d.days_since_active, top('days_since_active')))
    && (!has('version') || /^[0-9]{1,3}[.][0-9]{1,4}[.][0-9]{1,4}$/.test(d.version)) && (!has('prayer_card_current') || oneOf('prayer_card_current').includes(d.prayer_card_current))
    && ['modules_enabled', 'modules_used_7d'].every(k => !has(k) || parts(d[k]));
}
ok(must.length === 3 && may.length === 14 && top('members_total') === R.MAX && okReport({ setup_status: 'live', plan: 'none' }) && !okReport({ setup_status: 'live', plan: 'none', name: 'x' }), 'the rule is read from office/firestore.rules');
ok(R.LIVE === true, 'switched on (the owner said go on 29 Dec 2026)');

console.log('The number of official members');
ok([['120', 120], [' 1 250 ', 1250], ['1,250', 1250], [84, 84], ['1000000', 1000000], ['1\u00a0250', 1250]].every(([v, n]) => R.members(v) === n), 'a whole number, also with a space or comma in it');
ok(['', null, undefined, '0', '-5', '12.5', '1,5', '1000001', '99999999', 'about 80', '8e3', NaN, {}].every(v => R.members(v) === 0), 'anything else is not a number of members');
ok(build({ officeReg: undefined }) === null && build({ officeReg: { members: 0 } }) === null, 'without it there is nothing to send');
ok(build().members_total === 120, 'members_total is the number the Administrator entered, never a count of the records');

console.log('Who is on the app');
{
  const people = [P('a', { appRole: 'admin', appFirstSeen: '2027-01-01' }), P('b', { appFirstSeen: '2027-01-02' }), P('c'), P('kid', { familyRole: 'child', appFirstSeen: '2027-01-02' }),
    P('left', { active: false, appFirstSeen: '2027-01-02' }), P('dead', { deceasedAt: '2027-02-01', appFirstSeen: '2027-01-02' }), P('bin', { binnedAt: '2027-02-01', appFirstSeen: '2027-01-02' })];
  const d = build({}, people);
  ok(d.members_on_app === 2 && d.setup_status === 'live', 'people still at the church who have signed in; live once one of them is not an Administrator');
  ok(build({}, [people[0]]).setup_status === 'setting_up' && build({}, []).members_on_app === 0, 'only Administrators so far: setting up');
  ok(d.days_since_active === 0, 'whoever sends it is on the app today');
}

console.log('How the church gives');
{
  const g = (support, x) => build(Object.assign({ support }, x));
  const cup = { kind: 'chain', price: 50, currency: 'ZAR' };
  let d = g({ plan: 'month', paidUntil: '2027-04-01', cup });
  ok(d.plan === 'paying' && d.billing === 'monthly' && d.monthly_zar === 50 && d.holiday_months === 0, 'one coffee a month');
  d = g({ plan: 'year', paidUntil: '2027-12-01', cup });
  ok(d.billing === 'annual' && d.monthly_zar === 41.67, 'ten coffees a year count as 10/12 a month');
  d = g({ plan: 'month', paidUntil: '2027-04-01', cup: { kind: 'cafe', price: 3, currency: 'GBP' } }, { country: 'GB' });
  ok(d.plan === 'paying' && !('monthly_zar' in d), 'a price in another currency is left out, never sent as rand');
  ok(g({ plan: 'pray' }).plan === 'praying' && g({ plan: 'pray' }).billing === null && g(undefined).plan === 'none', 'praying instead; nothing chosen yet');
  ok(g({ plan: 'month', paidUntil: '2027-03-01', cup }).plan === 'paying' && g({ plan: 'month', paidUntil: '2026-12-01', cup }).plan === 'none', 'a few days late still counts as paying, more than 30 days does not');
  let sub = { plan: 'month', paidUntil: '2026-06-20', cup };
  sub = Coffee.takeHoliday(sub, '2026-06-10');                                                                                    // one long ago
  sub = Object.assign({}, sub, { paidUntil: '2027-01-20' });
  ['2027-01-15', '2027-02-15', '2027-03-10'].forEach(t => { sub = Coffee.takeHoliday(sub, t); });
  d = g(sub);
  ok(d.plan === 'payment_holiday' && d.holiday_months === 2 && !('monthly_zar' in d), 'a payment holiday: the months in a row until now, not the ones before or still to come');
}

console.log('The parts of the app, the prayer card, the version');
{
  const all = Access.apps().map(a => a[0]), on = {}; all.forEach(id => { on[id] = true; });
  ok(build({ modules: on }).modules_enabled.join() === all.join() && okReport(build({ modules: on })), 'every part switched on: allowed by the rule');
  const off = build().modules_enabled;
  ok(off.includes('people') && off.includes('rosters') && !off.includes('petty') && !off.includes('library') && !off.includes('life') && !build({ modules: { people: false } }).modules_enabled.includes('people'), 'nothing chosen: the usual ones; a part switched off is not in it');
  // The older parts that wait to be switched on, as the screens register them: the list in js/office-report.js must stay the same
  const js = path.join(__dirname, '..', 'js'), known = new Set(Access.APPS.map(a => a[0]));
  const opt = fs.readdirSync(js).filter(f => /^mod-.*\.js$/.test(f)).map(f => /H(?:ub)?\.register\(\{\s*id: '([a-z]+)'[\s\S]{0,900}?optIn: true/.exec(fs.readFileSync(path.join(js, f), 'utf8'))).filter(Boolean).map(m => m[1]);
  ok(opt.length > 8 && opt.every(id => R.OPT_IN.includes(id) || (Access.part(id) || {}).optIn) && R.OPT_IN.every(id => opt.includes(id)), 'the parts that are off until switched on are the ones the screens say' );
  ok(known.size > 5, 'the older parts are known');
  ok(build({ prayerCard: { points: ['Rain'], updated: '2027-03-01' } }).prayer_card_current === 'yes' && build({ prayerCard: { points: ['Rain'], updated: '2027-01-01' } }).prayer_card_current === 'no' && build().prayer_card_current === 'no', 'the prayer card: looked at this month, or not');
  ok(build().version === V && !('version' in build({}, [], 'next')), 'the version, only when it is one');
}

console.log('Nothing about a person');
{
  const secret = ['Thandi', 'Mokoena', 'thandi@example.com', '0821234567', '1 Main Road', 'Pray for Sipho', 'Howick', 'Grace Church', 'p-77'];
  const st = { support: { plan: 'month', paidUntil: '2027-04-01', cup: { kind: 'chain', price: 50, currency: 'ZAR' }, pledge: { by: 'Thandi Mokoena' } }, prayerCard: { place: 'Howick', points: ['Pray for Sipho'], updated: '2027-03-01' },
    officeReg: { members: 120, at: '2027-03-01', by: 'p-77' }, modules: { 'Thandi Mokoena': true, people: true }, officeEmail: 'thandi@example.com' };
  const people = [P('p-77', { firstName: 'Thandi', lastName: 'Mokoena', email: 'thandi@example.com', phone: '0821234567', address: '1 Main Road', appFirstSeen: '2027-01-01', notes: 'Pray for Sipho' })];
  const d = build(st, people), text = JSON.stringify(d);
  ok(okReport(d) && secret.every(x => !text.includes(x)), 'no name, address, number, note, town or id is in it');
  ok(!('city' in d) && !('modules_used_7d' in d), 'the town, and what people opened, are left out');
  const shapes = [{}, { support: { plan: 'pray' } }, { support: { plan: 'year', paidUntil: '2020-01-01' } }, { support: { plan: 'month', paidUntil: '2027-04-01', cup: { kind: 'cafe', price: 9e9, currency: 'ZAR' } } }, { country: '' }, { modules: null, prayerCard: null, support: null }];
  ok(shapes.every(s => okReport(build(s, people))), 'whatever the settings hold, the rule allows the record');
}

console.log(fails ? '\n' + fails + ' check(s) FAILED' : '\nAll office report checks passed');
process.exit(fails ? 1 : 0);
