/* Tests for js/church-place.js. Run: node tests/church-place.test.js */
'use strict';
const P = require('../js/church-place.js');
let fails = 0;
function ok(c, what) { if (!c) { fails++; console.log('  ✗ ' + what); } else console.log('  ✓ ' + what); }

const za = { address: { country_code: 'za', country: 'South Africa', state: 'KwaZulu-Natal', village: 'Mpophomeni', road: 'Hidden Road' } };
ok(P.judge(za, 'ZA').ok && P.judge(za, 'za').place === 'Mpophomeni, KwaZulu-Natal, South Africa', 'a spot in the church’s own country passes, and the place is the area only');
ok(!/Hidden Road/.test(P.judge(za, 'ZA').place), 'a street name is never kept');
ok(P.judge({ error: 'Unable to geocode' }, 'ZA').kind === 'sea', 'open water (OpenStreetMap finds nothing) is refused');
ok(P.judge({ address: {} }, 'ZA').kind === 'sea', 'an answer with no country is refused');
const j = P.judge({ address: { country_code: 'ls', country: 'Lesotho' } }, 'ZA');
ok(!j.ok && j.kind === 'country' && j.found === 'Lesotho' && j.foundCode === 'LS', 'a spot in another country is refused and says which');
ok(P.judge(null, 'ZA').kind === 'unreadable' && P.judge('x', 'ZA').kind === 'unreadable', 'no answer cannot be used');
ok(P.judge({ address: { country_code: 'za', country: 'South Africa', county: 'uMgungundlovu', state: 'KwaZulu-Natal' } }, 'ZA').place === 'uMgungundlovu, KwaZulu-Natal, South Africa', 'a rural spot with no village falls back to the district and province');

ok(P.reverseUrl(-29.4833, 30.2333) === 'https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=10&addressdetails=1&accept-language=en&lat=-29.4833&lon=30.2333', 'one reverse question to OpenStreetMap, area level only');
ok(P.embedUrl(-29.4833, 30.2333) === 'https://www.openstreetmap.org/export/embed.html?bbox=30.2233,-29.4933,30.2433,-29.4733&layer=mapnik&marker=-29.4833,30.2333', 'the map shown in the app: a small window round the spot with a pin on it');
ok(P.mapUrl(-29.4833, 30.2333).indexOf('mlat=-29.4833&mlon=30.2333') > 0, 'a link that opens the spot on OpenStreetMap');

const st = { location: { lat: -29.4833, lng: 30.2333, place: 'x', checked: '2026-11-01' } };
ok(P.missing({}) && P.missing({ location: {} }) && P.missing({ location: { lat: '1', lng: '2' } }) && !P.missing(st), 'a church that has not given its numbers is "missing"; text numbers do not count');

(async () => {
  const good = await P.check(-29.48, 30.23, 'ZA', async () => za);
  ok(good.ok, 'check: asks OpenStreetMap and passes a good spot');
  const off = await P.check(-29.48, 30.23, 'ZA', async () => { throw new Error('no signal'); });
  ok(off.kind === 'offline', 'check: no signal is "offline" – the church tries again, nothing is saved unchecked');
  let url = ''; await P.check(1, 2, 'KE', async u => { url = u; return {}; });
  ok(/lat=1&lon=2/.test(url), 'check: sends the numbers it was given');

  const spot = { lat: -29.5, lng: 30.2, place: 'Howick, KwaZulu-Natal, South Africa' };
  const l1 = P.save(st, spot, '2026-11-29');
  ok(l1.lat === -29.5 && l1.checked === '2026-11-29' && !l1.hidden, 'save: a new spot is stamped with the day it was checked and starts shared (the default)');

  ok(P.hide(st, '', '2026-11-29') === null && P.hide(st, 'because', '2026-11-29') === null && P.hide({}, 'danger', '2026-11-29') === null, 'hide: needs a reason from the list and a spot to hide');
  const h = P.hide(st, 'danger', '2026-11-29');
  ok(h.hidden && h.hiddenReason === 'danger' && h.hiddenSince === '2026-11-29' && h.lat === st.location.lat && !st.location.hidden, 'hide: keeps the numbers, notes the reason and day, leaves the old object alone');
  const hs = { location: h };
  const l2 = P.save(hs, { lat: -29.6, lng: 30.3, place: 'p' }, '2026-12-01');
  ok(l2.hidden && l2.hiddenReason === 'danger' && l2.hiddenSince === '2026-11-29' && l2.lat === -29.6, 'save: changing the numbers does not switch the privacy choice off');
  const u = P.unhide(hs);
  ok(!u.hidden && u.hiddenReason === undefined && u.hiddenSince === undefined && u.lat === h.lat, 'unhide: back to shared with no questions asked, the numbers stay');

  ok(!P.reviewDue(st, '2030-01-01') && !P.reviewDue(hs, '2026-12-01') && !P.reviewDue(hs, '2027-02-26') && P.reviewDue(hs, '2027-02-27'), 'a hidden spot is looked at again after 90 days (not before, never when shared)');
  const r = P.reviewed(hs, '2027-03-01');
  ok(r.hidden && r.hiddenReviewed === '2027-03-01' && r.hiddenSince === '2026-11-29' && !P.reviewDue({ location: r }, '2027-05-01') && P.reviewDue({ location: r }, '2027-05-30'), '"still needed" keeps it hidden and the 90 days start again');

  const sh = P.shared(st, false);
  ok(sh.lat === -29.48 && sh.lng === 30.23, 'shared: other churches get two decimals (about 1 km), never the exact numbers');
  ok(P.shared(hs, false) === null && P.shared({}, false) === null && P.shared(st, true) === null, 'shared: nothing when hidden, when there is no spot, or when the whole prayer card is hidden');

  console.log(fails ? '\n' + fails + ' failed' : '\nAll church-place tests passed');
  process.exit(fails ? 1 : 0);
})();
