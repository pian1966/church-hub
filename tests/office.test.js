// Run: node tests/office.test.js – the owner's dashboard sums (office/office-rules.js) and its made-up sample data.
const Office = require('../office/office-rules.js'), Sample = require('../office/sample.js');
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ✓ ' : '  ✗ ') + msg); if (!cond) fails++; };
const C = (extra) => Object.assign({ church: 'x', city: 'c', country: 'South Africa', setup_status: 'live', plan: 'paying', monthly_zar: 50, members_total: 100, members_on_app: 40, days_since_active: 2, version: '0.121.0', prayer_card_current: 'yes', holiday_months: 0 }, extra);

console.log('Headline figures');
{
  const s = Office.summary([C(), C({ plan: 'praying', monthly_zar: 0, members_total: 100, members_on_app: 60 }), C({ setup_status: 'setting_up', plan: 'none', members_total: 0, members_on_app: 0, monthly_zar: 0 })]);
  ok(s.live === 2 && s.not_live === 1, 'live churches are counted apart from those still setting up or stalled');
  ok(s.paying === 1 && s.paying_pct === 50, 'paying is a share of live churches');
  ok(s.members_total === 200 && s.members_on_app === 100 && s.uptake_pct === 50, 'people count live churches only');
  ok(s.income_zar === 50, 'income comes from paying churches only');
  const e = Office.summary([]);
  ok(e.live === 0 && e.paying_pct === 0 && e.uptake_pct === 0 && e.income_zar === 0, 'no churches at all gives zeros, not a crash');
  ok(Office.summary([C({ members_total: '120', members_on_app: '30', monthly_zar: '20.83' })]).members_on_app === 30, 'numbers that arrive as text still add up');
}

console.log('Needs attention');
{
  const a = Office.attention([
    C({ church: 'ok' }), C({ church: 'stalled', setup_status: 'stalled', plan: 'none' }), C({ church: 'quiet', days_since_active: 31 }),
    C({ church: 'edge', days_since_active: 30 }), C({ church: 'holiday', plan: 'payment_holiday', holiday_months: 3 }), C({ church: 'short', plan: 'payment_holiday', holiday_months: 2 }),
    C({ church: 'card', prayer_card_current: 'no' }), C({ church: 'both', days_since_active: 40, prayer_card_current: 'no' }), C({ church: 'new', setup_status: 'setting_up', plan: 'none', days_since_active: null, prayer_card_current: 'no' })]);
  ok(a.map(x => x.church).join() === 'stalled,both,quiet,holiday,card', 'stalled first, then quiet, long holiday, old prayer card (only live churches, 30 days is not yet quiet, 2 months is not yet long)');
  ok(a.find(x => x.church === 'both').reason === 'No sign-in for 40 days', 'a church shows its first reason only');
  ok(!JSON.stringify(a).includes('members'), 'it carries no counts of people');
}

console.log('Plans, countries and versions');
{
  const l = [C({ country: 'Kenya', version: '0.9.0' }), C({ country: 'Kenya', version: '0.10.0' }), C({ country: 'Brazil', plan: 'trial', version: '0.10.0' }), C({ country: 'Chile', plan: 'praying', version: null }), C({ country: 'Peru', setup_status: 'stalled', plan: 'none', version: null })];
  ok(Office.plans(l).map(p => p.churches).join() === '2,0,1,1', 'live churches by plan, always the same four rows');
  ok(Office.countries(l).map(p => p.country + p.churches).join() === 'Kenya2,Brazil1,Chile1', 'countries: most first, then by name; a stalled church is not counted');
  ok(Office.versions(l).map(p => p.version).join() === '0.10.0,0.9.0', 'versions are sorted as numbers, newest first (0.10 is above 0.9); no version is left out quietly');
}

console.log('Parts of the app');
{
  const churches = [C(), C(), C(), C(), C({ setup_status: 'stalled', plan: 'none' })];
  const m = Office.modules([{ module: 'B', churches_enabled: 2, churches_used_7d: 1 }, { module: 'A', churches_enabled: 4, churches_used_7d: 3 }, { module: 'C', churches_enabled: 2, churches_used_7d: 0 }], churches);
  ok(m.map(x => x.module).join() === 'A,B,C' && m[0].enabled_pct === 100 && m[0].used_pct === 75 && m[1].enabled_pct === 50, 'shares of the 4 live churches, most switched on first, ties by name');
  ok(Office.modules([{ module: 'A', churches_enabled: 1, churches_used_7d: 1 }], []).every(x => x.enabled_pct === 0), 'no live churches gives 0%, not a crash');
}

console.log('The sample data');
{
  const s = Office.summary(Sample.churches), last = Sample.monthly[Sample.monthly.length - 1];
  ok(Sample.churches.length === 30 && Sample.monthly.length === 12, '30 made-up churches over 12 months');
  ok(Sample.churches.every(c => /^Sample church \d\d$/.test(c.church)), 'every church is plainly marked as a sample (the repository is public: no real church here)');
  ok(s.live === last.churches_live && s.paying === last.paying && s.members_on_app === last.members_on_app && s.income_zar === last.income_zar, 'the last month matches the church list');
  ok(!Sample.churches.some(c => Object.keys(c).some(k => /name$|email|phone|person/i.test(k) && k !== 'church')), 'rows hold counts only – nothing about a person');
}

console.log('Spreadsheet, free year, owner check, months');
{
  const out = Office.csv([C({ church: 'A "Big", Church', city: 'Dur\nban', days_since_active: null }), C({ church: '=cmd()' })]).split('\r\n');
  ok(out[0] === 'Church,City,Country,Status,Plan,On the app,On records,Days since last sign-in,Version', 'the header row has the table columns, nothing more');
  ok(out[1].startsWith('"A ""Big"", Church","Dur\nban",South Africa'), 'commas, quotes and new lines are escaped');
  ok(out[1].includes(',,0.121.0') || out[1].endsWith(',0.121.0'), 'a missing number is an empty cell');
  ok(out[2].startsWith("'=cmd()"), 'a name that looks like a formula is made harmless');
  ok(Office.csv([]) === out[0] + '\r\n', 'no churches gives only the header');
  ok(Office.csv([C({ owner: 'x@y.z' })]).indexOf('x@y.z') < 0, 'fields outside the table are never written');
  ok(Office.oneYearFrom('2026-11-30') === '2027-11-30' && Office.oneYearFrom('2028-02-29') === '2029-02-28' && Office.oneYearFrom('nope') === null, 'one year from today, 29 Feb handled');
  ok(Office.isOwner(true) === true && Office.isOwner(false) === false && Office.isOwner(undefined) === false && Office.isOwner('yes') === false, 'only an existing owners entry counts');
  const m = Office.monthlyRows([{ id: '2026-11', data: { paying: 1 } }, { id: '2026-02', data: { paying: 0 } }, { id: '2025-12', data: {} }]);
  ok(m.map(x => x.month).join() === '2025-12,2026-02,2026-11' && m[2].paying === 1, 'months sorted by key, the key is the label');
  ok(Office.moduleName('midweek-groups') === 'Midweek groups' && Office.moduleName('Care Groups') === 'Care Groups' && Office.moduleName(null) === '', 'a part id becomes words; sample names are left alone');
  const g = Office.grantFor('  Church is new  ', 'o@x.y', '2026-11-30');
  ok(g && g.until === '2027-11-30' && g.why === 'Church is new' && g.by === 'o@x.y' && Object.keys(g).length === 3, 'a grant is { until, why, by }');
  ok(Office.grantFor('   ', 'o@x.y', '2026-11-30') === null && Office.grantFor('x', '', '2026-11-30') === null, 'a reason is required');
  ok(Office.grantFor('x'.repeat(400), 'o@x.y', '2026-11-30').why.length === 300, 'a reason is cut at 300 characters');
}

console.log('Churches to confirm');
{
  const E = (extra) => Object.assign({ name: 'Grace Church', country: 'Kenya', ownerEmail: 'a@example.com', contactEmail: 'office@example.com', createdAt: 5, reg: 'x' }, extra);
  ok(Office.confirmed({ verified: true }) === true && ['true', 1, false, undefined, null].every(v => Office.confirmed({ verified: v }) === false) && Office.confirmed(null) === false, 'only the tick itself confirms a church, never a word or a number');
  const stamp = (n) => ({ toMillis: () => n });
  const l = Office.toConfirm([{ id: 'a', data: E({ createdAt: stamp(1) }) }, { id: 'b', data: E({ verified: true }) }, { id: 'c', data: E({ createdAt: stamp(9) }) }, { id: 'd', data: E({ verified: 'true', createdAt: 4 }) }, null]);
  ok(l.map(x => x.id).join() === 'c,d,a' && Office.toConfirm(null).length === 0, 'the registrations not confirmed yet, newest first');
  ok(Office.sameEntry(E(), E({ verified: true })) && Office.sameEntry(E({ createdAt: stamp(5) }), E()), 'the same registration, whatever its tick says');
  ok([{ ownerEmail: 'b@example.com' }, { createdAt: 6 }, { name: 'Other' }, { country: 'Peru' }, { contactEmail: 'b@example.com' }].every(x => !Office.sameEntry(E(), E(x))) && !Office.sameEntry(null, E()) && !Office.sameEntry(E(), null), 'registered again, or a name or address changed: not the one that was looked at');
  ok(Office.churchId('  Grace-Church-AB12 ') === 'grace-church-ab12' && ['', null, 'abc', '1church', 'grace church', 'a/b/c/d', '../owners', 'x'.repeat(31)].every(t => Office.churchId(t) === ''), 'a church id as typed: tidied, or nothing when it can’t be one');
}

console.log(fails ? '\n' + fails + ' failed' : '\nAll passed');
process.exit(fails ? 1 : 0);
