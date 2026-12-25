/* Tests for js/coffee.js (the subscription: a coffee a month, ten a year, a gift, praying instead). Run: node tests/coffee.test.js */
'use strict';
const C = require('../js/coffee.js');
const Countries = require('../js/countries.js');
let fails = 0;
function check(ok, what) { if (!ok) { fails++; console.log('  ✗ ' + what); } else console.log('  ✓ ' + what); }

console.log('One cup, where you live');
check(C.KINDS.map(k => k.id).join() === 'street,cafe,chain', 'three kinds of cup: street stall, café, coffee chain');
check(C.currencyFor('ZA') === 'ZAR' && C.currencyFor('IN') === 'INR' && C.currencyFor('KH') === 'KHR' && C.currencyFor('MW') === 'MWK' && C.currencyFor('DE') === 'EUR' && C.currencyFor('GB') === 'GBP' && C.currencyFor('XX') === 'USD', 'each country pays in its own money');
const missingMoney = Countries.all().filter(c => !C.COUNTRY_CURRENCY[c.code]);
check(!missingMoney.length, 'every country Church & Trellis knows has its own currency' + (missingMoney.length ? ': ' + missingMoney.map(c => c.code).join() : ''));
check(Object.values(C.COUNTRY_CURRENCY).every(code => C.currency(code).code === code), '…and every currency has its symbol');
const everyCurrency = Object.values(C.COUNTRY_CURRENCY).filter((v, i, a) => a.indexOf(v) === i);
check(everyCurrency.every(code => C.allCurrencies().some(x => x.code === code)), 'allCurrencies lists every currency a country pays in');
check(C.allCurrencies().map(x => x.code).join() === C.allCurrencies().map(x => x.code).slice().sort().join(), 'allCurrencies is sorted, A–Z by code');
check(C.confirmed({ currency: 'ZAR' }) === 'ZAR' && C.confirmed({ currency: 'XXX' }) === null && C.confirmed({}) === null && C.confirmed(null) === null, 'confirmed is the church’s own currency, once it is one Church & Trellis knows – otherwise null, so a screen falls back to what it showed before');
check(C.money(50, 'ZAR') === 'R50' && C.money(1250, 'ZAR') === 'R1 250' && C.money(15, 'INR') === '₹15' && C.money(4000, 'KHR') === '៛4 000' && C.money(3.5, 'EUR') === '€3.50' && C.money(4.95, 'USD') === 'US$4.95', 'money is written the local way');
check(C.example('ZA', 'chain') === 50 && C.example('IN', 'street') === 15 && C.example('MW', 'cafe') === 0, 'looked-up prices where we have them, none where we don’t');
let c = C.cupOf({}, 'ZA');
check(c.kind === 'chain' && c.price === 50 && c.currency === 'ZAR', 'a South African church starts at R50 (a coffee-chain latte)');
c = C.cupOf({}, 'IN');
check(c.kind === 'street' && c.price === 15 && c.currency === 'INR', 'an Indian church starts at ₹15 (chai from a stall) – and can choose more');
c = C.cupOf({}, 'MW');
check(c.currency === 'MWK' && c.price === 0, 'a Malawian church types its own price in kwacha');
check(C.cupOf({ cup: { kind: 'cafe', price: 2500, currency: 'MWK' } }, 'MW').price === 2500, 'the church’s own price is kept');
check(C.cupOf({ cup: { kind: 'cafe', price: 2500, currency: 'MWK' } }, 'ZA').currency === 'ZAR', 'a church that changes its country starts again in the new money');
check(C.parse('4,95') === 4.95 && C.parse('R 50') === 50 && C.parse('abc') === 0 && C.parse('-3') === 3, 'prices typed with commas, spaces or symbols are understood');

console.log('Plans');
let q = C.quote({ price: 50, currency: 'ZAR', plan: 'month' });
check(q.coffees === 1 && q.total === 50 && q.per === 'month', 'a month is one cup');
q = C.quote({ price: 50, currency: 'ZAR', plan: 'year' });
check(q.coffees === 10 && q.total === 500 && q.saved === 100, 'a year is ten cups – two months free');
q = C.quote({ price: 15, currency: 'INR', plan: 'year', gift: '50' });
check(q.base === 150 && q.total === 200, 'a gift is added to the total (₹150 + ₹50)');
check(C.quote({ price: 6, currency: 'AUD', plan: 'month', gift: 'abc' }).total === 6, 'a gift that isn’t a number counts as nothing');
check(C.quote({ plan: 'pray', price: 50, currency: 'ZAR' }).total === 0, 'praying instead costs nothing');
check(C.giftOf(3, 50, 'ZAR') === 150 && C.giftOf(99, 50, 'ZAR') === 1000 && C.giftOf(-1, 50, 'ZAR') === 0, 'a gift of cups: 0 to 20');
check(C.payLink({ ref: 'CH-AB12CD', total: 500, currency: 'ZAR' }) === '', 'no payment address until PayFast is live (Pay says “Payments open soon”)');
const link = C.payLink({ ref: 'CH-AB12CD', total: 4.95, currency: 'USD', kind: 'month', forChurch: '', ok: 'https://x.org/app/#/support/thanks' }, 'https://churchandtrellis.com/pay');
check(link === 'https://churchandtrellis.com/pay?amount=4.95&currency=USD&kind=month&ref=CH-AB12CD&ok=https%3A%2F%2Fx.org%2Fapp%2F%23%2Fsupport%2Fthanks', 'Pay goes to the payment doorway with the amount, currency, kind and reference – nothing about people');
check(/kind=gift/.test(C.payLink({ ref: 'CH-AB12CD', total: 50, kind: 'pray' }, 'https://p/pay')) && /&for=demo-ch-1/.test(C.payLink({ ref: 'CH-AB12CD', total: 50, kind: 'month', forChurch: 'demo-ch-1' }, 'https://p/pay')), 'gifts and payments for another church are marked as such');
check(/^CH-[0-9A-Z]{6}$/.test(C.reference('church-hub-7ec02')) && C.reference('a') === C.reference('a') && C.reference('a') !== C.reference('b'), 'each church has its own short payment reference');
check(!('BANK' in C) && !/capitec|swift|branch\s*:|account\s*:/i.test(require('fs').readFileSync(__dirname + '/../js/coffee.js', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')), 'no bank or account details in the app');

console.log('What is due, and payment holidays');
check(C.addMonths('2026-01-31', 1) === '2026-02-28' && C.addMonths('2026-12-15', 1) === '2027-01-15' && C.addMonths('2026-03-10', -12) === '2025-03-10', 'adding months keeps to real dates');
check(C.status({}, '2026-11-16').state === 'none' && C.status({ plan: 'pray' }, '2026-11-16').state === 'pray', 'not paying yet / praying instead');
let sub = C.recordPayment({ cup: { kind: 'chain', price: 50, currency: 'ZAR' } }, '2026-11-16', { kind: 'month', amount: 50, currency: 'ZAR' });
check(sub.plan === 'month' && sub.paidUntil === '2026-12-16' && sub.startedAt === '2026-11-16', 'the first monthly payment starts the plan, paid for a month');
check(C.status(sub, '2026-11-20').state === 'ok' && C.status(sub, '2026-12-10').state === 'soon' && C.status(sub, '2026-12-16').state === 'due' && C.status(sub, '2027-01-20').state === 'late', 'monthly: fine, then due soon (7 days), due, late');
let early = C.recordPayment(sub, '2026-12-10', { kind: 'month', amount: 50 });
check(early.paidUntil === '2027-01-16', 'paying early adds a month to the due date, not to today');
let lapsed = C.recordPayment(sub, '2027-03-01', { kind: 'month', amount: 50 });
check(lapsed.paidUntil === '2027-04-01', 'after a long gap, a month from today');
check(C.recordPayment(sub, '2026-11-20', { kind: 'gift', amount: 100 }).paidUntil === sub.paidUntil, 'a gift doesn’t move the due date');
check(C.recordPayment(sub, '2026-11-20', { kind: 'month', amount: 50, forOther: 'demo-ch-1' }).paidUntil === sub.paidUntil, 'paying for another church doesn’t either');
check(C.nextAmount(sub, 'ZA').total === 50, 'the next payment is one cup');
check(C.holidayAllowed(sub, '2026-11-16').ok && C.holidayAllowed(sub, '2026-11-16').why === '', 'monthly: a payment holiday for the coffee that is due next');
let h = C.takeHoliday(sub, '2026-12-12');
check(h.paidUntil === '2027-01-16' && h.holidays.length === 1 && !('reason' in h.holidays[0]), 'a payment holiday moves the due date a month later, free – no questions asked');
check(C.status(h, '2026-12-20').state === 'holiday', '…and shows as a holiday until then');
for (let i = 0, d = '2027-01-10'; i < 8; i++, d = C.addMonths(d, 1)) h = C.takeHoliday(h, d);
check(h && h.holidays.length === 9 && h.paidUntil === '2027-09-16', 'as many payment holidays as a monthly church needs – nine in a row');
check(C.takeHoliday(C.recordPayment(sub, '2026-11-20', { kind: 'month', amount: 50 }), '2026-11-21') === null && C.holidayAllowed(C.recordPayment(sub, '2026-11-20', { kind: 'month', amount: 50 }), '2026-11-21').why === 'ahead', 'not for a month that is already paid two months ahead');
let y = C.recordPayment({}, '2026-11-16', { kind: 'year', amount: 500 });
check(y.paidUntil === '2027-11-16' && C.status(y, '2027-10-20').state === 'soon' && C.status(y, '2027-09-01').state === 'ok', 'yearly: paid for a year, reminded 30 days before');
check(C.takeHoliday(y, '2027-11-01') === null && C.holidayAllowed(y, '2027-11-01').why === 'year', 'yearly: no holiday – the church switches to monthly to use one');
let ym = C.switchToMonthly(y, '2027-03-01');
check(ym.plan === 'month' && ym.paidUntil === '2027-11-16' && ym.switchedAt === '2027-03-01' && C.status(ym, '2027-05-01').state === 'ok', 'switching to monthly keeps what was paid: the first monthly coffee is due when the year runs out');
check(C.holidayAllowed(ym, '2027-05-01').why === 'ahead' && C.takeHoliday(ym, '2027-11-01').paidUntil === '2027-12-16', '…and a holiday can be taken for that first monthly coffee');
check(C.switchToMonthly(sub, '2027-01-01') === null && C.switchToMonthly(null) === null, 'only a yearly church switches');
check(C.takeHoliday({ plan: 'pray' }, '2026-11-16') === null && C.takeHoliday({}, '2026-11-16') === null && C.holidayAllowed({ plan: 'pray' }).why === 'none', 'no holiday from nothing');
let late = C.takeHoliday(sub, '2027-03-01');
check(late.paidUntil === '2027-04-01', 'a holiday taken long after the due date counts from today');

console.log('Prayer cards');
check(C.takeCare('KP') && C.takeCare('ng') && !C.takeCare('ZA') && !C.takeCare(''), 'the Open Doors top 50 countries are marked “take care”');
check(C.TAKE_CARE.length === 50 && new Set(C.TAKE_CARE).size === 50, 'fifty countries, none twice');
check(C.isDiscreet({}, 'NG') && !C.isDiscreet({}, 'ZA'), 'a church in a dangerous country starts discreet; others don’t');
check(!C.isDiscreet({ discreet: false }, 'NG') && C.isDiscreet({ discreet: true }, 'ZA'), 'the church’s own choice wins');
const howick = { id: 'ch-a', name: 'St Mark’s', town: 'Howick', country: 'ZA', countryName: 'South Africa', continent: 'Africa' };
let pc = C.publicCard({ photo: 'data:x', photoOk: true, points: [' Rain  for farmers ', 'Our youth camp', 'a third'] }, howick);
check(pc.title === 'St Mark’s' && pc.place === 'Howick, South Africa' && pc.photo === 'data:x', 'an open card shows the church’s name, town and photo');
check(pc.points.length === 2 && pc.points[0] === 'Rain for farmers', 'at most two prayer points, tidied');
check(C.publicCard({ photo: 'data:x' }, howick).photo === '', 'no photo unless the church confirmed everyone in it agreed');
const hidden = { id: 'ch-b', name: 'Grace Fellowship', town: 'Kano', country: 'NG', countryName: 'Nigeria', continent: 'Africa' };
pc = C.publicCard({ photo: 'data:x', photoOk: true, place: 'Kano', points: ['Safety'] }, hidden);
check(pc.discreet && !pc.title && !pc.place && !pc.photo && pc.region === 'West Africa', 'a discreet card has no name, town, country or photo – only a wide region');
check(JSON.stringify(pc).indexOf('Nigeria') < 0 && JSON.stringify(pc).indexOf('Grace') < 0 && JSON.stringify(pc).indexOf('Kano') < 0, '…and nothing on it names the church or the country');
check(C.region('XX', 'Americas') === 'the Americas' && C.region('', '') === 'the world', 'unknown countries are shown by continent');
check(C.screen('Email me at a@b.org or call +27 82 000 1234 www.x.org @pastor').join() === 'email,phone,link,handle', 'warns about emails, phone numbers, links and @handles');
check(C.screen('Pray for the youth in Kano', ['Kano']).join() === 'name' && C.screen('Pray for rain', ['Kano']).length === 0, 'warns when a discreet card names its town or church');
check(C.points(['x'.repeat(500)])[0].length === C.POINT_MAX, 'a prayer point is kept short');

console.log('A new prayer card every week');
check(C.weekKey('2026-11-19') === '2026-11-16' && C.weekKey('2026-11-16') === '2026-11-16' && C.weekKey('2026-11-22') === '2026-11-16' && C.weekKey('2026-11-23') === '2026-11-23', 'a week runs Monday to Sunday');
check(C.weekNo('2026-11-23') - C.weekNo('2026-11-16') === 1 && C.weekKey('bad') === '', 'weeks count on, one at a time');
const list = 'abcdefgh'.split('').map(id => ({ id: 'ch-' + id, points: ['p'] }));
const wk = n => new Date(Date.UTC(2026, 10, 16) + n * 7 * 864e5).toISOString().slice(0, 10);
const run = (self, weeks, l) => { const out = []; for (let i = 0; i < weeks; i++) out.push(C.cardForWeek(self, wk(i), l || list).id); return out; };
let r = run('ch-a', 300);
check(r.every(id => id !== 'ch-a'), 'never its own card');
check(r.every((id, i) => i === 0 || id !== r[i - 1]), 'never the same card two weeks running (300 weeks)');
let fullRounds = true;
for (let i = 0; i + 7 <= r.length; i++) { const s = new Set(r.slice(i, i + 7)); if (s.size === 7) { for (let j = i; j + 7 <= r.length; j += 7) if (new Set(r.slice(j, j + 7)).size !== 7) fullRounds = false; break; } }
check(fullRounds, 'each round shows all 7 other churches once before any comes back');
const gaps = {}; r.forEach((id, i) => { if (gaps[id] !== undefined) gaps.min = Math.min(gaps.min === undefined ? 99 : gaps.min, i - gaps[id]); gaps[id] = i; });
check(gaps.min >= 2, 'a card comes back at the soonest after a week in between');
check(C.cardForWeek('ch-a', '2026-11-17', list).id === C.cardForWeek('ch-a', '2026-11-22', list.slice().reverse()).id, 'the same card all week, whatever order the list comes in');
const r2 = run('ch-b', 30);
check(run('ch-a', 30).filter((id, i) => id === r2[i]).length < 15, 'different churches see different cards in the same week');
check(JSON.stringify(run('ch-a', 30)) === JSON.stringify(run('ch-a', 30, list.slice().reverse())), 'the order is the same on every phone');
const two = [{ id: 'ch-a', points: ['p'] }, { id: 'ch-b', points: ['p'] }, { id: 'ch-c', points: ['p'] }];
r = run('ch-a', 10, two);
check(r.every((id, i) => i === 0 || id !== r[i - 1]) && new Set(r).size === 2, 'with only two other churches, they take turns');
check(run('ch-a', 3, [{ id: 'ch-a', points: ['p'] }, { id: 'ch-b', points: ['p'] }]).join() === 'ch-b,ch-b,ch-b', 'with only one other church, that one every week');
check(C.cardForWeek('ch-a', '2026-11-16', [{ id: 'ch-a', points: ['p'] }]) === null && C.cardForWeek('ch-a', 'bad', list) === null, 'nobody to pray for: none');
check(C.cardForWeek('ch-a', '2026-11-16', [{ id: 'ch-z', points: [] }]) === null, 'a church with no prayer points isn’t chosen');

console.log('The prayer circle through the office');
check(C.CIRCLE_LIVE === false, 'CIRCLE_LIVE is off until the owner says go (nothing is sent to or fetched from the office)');
const pubShown = C.publicCard({ points: ['Rain for the farms', 'Our youth camp'], place: 'Howick', photo: 'data:image/jpeg;base64,AAAA', photoOk: true, discreet: false, needsHelp: true },
  { id: 'grace-church-ab12', name: 'Grace Church', country: 'ZA', countryName: 'South Africa', continent: 'Africa', where: { lat: -29.4876, lng: 30.2321 } });
let oc = C.officeCard(pubShown);
check(oc && JSON.stringify(Object.keys(oc.card).sort()) === JSON.stringify(['discreet', 'needsHelp', 'place', 'points', 'region', 'title', 'where']) && oc.photo === 'data:image/jpeg;base64,AAAA',
  'the office’s shape: the public card without its id, and the photo beside it');
check(!JSON.stringify(oc).includes('grace-church-ab12'), '… never the church’s project id');
check(oc.card.where.lat === -29.49 && oc.card.where.lng === 30.23 && oc.card.title === 'Grace Church' && oc.card.place === 'Howick, South Africa', 'the map spot to two decimals (about 1 km)');
const pubHidden = C.publicCard({ points: ['Pray for safety'], place: 'Somewhere', photo: 'data:image/jpeg;base64,AAAA', photoOk: true, discreet: true }, { id: 'x-church-1', name: 'Hidden Church', country: 'KP', continent: 'Asia', where: { lat: 39, lng: 125.7 } });
oc = C.officeCard(Object.assign({}, pubHidden, { title: 'Leaked?', place: 'Leaked?', where: { lat: 1, lng: 2 }, photo: 'data:image/jpeg;base64,AAAA' }));
check(oc.card.discreet && oc.card.title === '' && oc.card.place === '' && !('where' in oc.card) && oc.photo === '' && oc.card.region === 'East Asia', 'a hidden card: no title, place, map spot or photo – even if something slipped through – only the wide region');
check(C.officeCard({ points: [] }) === null, 'no prayer points: nothing to send');
check(C.officeCard(Object.assign({}, pubShown, { photo: 'data:image/jpeg;base64,' + 'A'.repeat(60000) })).photo === '', 'a photo over 60,000 characters is left out (it is made smaller first)');
check(C.cardSig(pubShown) === C.cardSig(Object.assign({}, pubShown, { id: 'another-id' })) && C.cardSig(pubShown) !== C.cardSig(Object.assign({}, pubShown, { points: ['Rain for the farms'] })), 'the card’s fingerprint changes when what would be sent changes, not with its id');
check(C.cardSig(pubShown) !== C.cardSig(Object.assign({}, pubShown, { photo: 'data:image/jpeg;base64,AAAB' })) && C.cardSig(pubShown).length <= 24, '… a new photo changes it too; it is short');
check(JSON.stringify(C.photoSize(1920, 1080)) === '{"w":480,"h":270}' && JSON.stringify(C.photoSize(300, 600)) === '{"w":240,"h":480}' && JSON.stringify(C.photoSize(200, 100)) === '{"w":200,"h":100}', 'a photo is drawn at most 480 pixels on its longest side before sending, never larger');
const copy = { weeks: { '2026-12-21': { id: 'aaaaaaaaaaaaaaaa' }, '2026-12-28': { id: 'bbbbbbbbbbbbbbbb' } }, count: 3, madeAt: '2026-12-21' };
check(C.circleCard(copy, '2026-12-24').id === 'aaaaaaaaaaaaaaaa' && C.circleCard(copy, '2026-12-28').id === 'bbbbbbbbbbbbbbbb', 'this week’s card from the church’s copy – Monday to Sunday');
check(C.circleCard(copy, '2027-02-01').id === 'bbbbbbbbbbbbbbbb' && C.circleCard(copy, '2026-12-14') === null && C.circleCard(null, '2026-12-24') === null, 'the robot quiet for a while: the last card stays; never a card for a week still to come');

const turnRec = (extra) => Object.assign({ weeks: { '2026-12-21': { id: 'aaaaaaaaaaaaaaaa', discreet: false, title: 'Hope', place: 'Nairobi', region: 'East Africa', points: ['Rain'] } }, need: [], count: 3, madeAt: '2026-12-21' }, extra || {});
check(C.circleCopy(turnRec({ sig: '0a1b2c3d4e5f' }), '2026-12-22').sig === '0a1b2c3d4e5f', 'the church’s copy keeps the office’s fingerprint of the record');
check(['', 'short', '0A1B2C3D4E5F', 'a'.repeat(17), 'zzzzzzzzzzzz', 12345678, null, undefined].every(x => C.circleCopy(turnRec({ sig: x }), '2026-12-22').sig === ''), '… and nothing that is not 8 to 16 characters of a–f and 0–9');
check(C.circleStamp(turnRec({ sig: '0a1b2c3d4e5f' })) === '2026-12-21.0a1b2c3d4e5f' && C.circleStamp(turnRec()) === '2026-12-21' && C.circleStamp(turnRec({ sig: 'no!' })) === '2026-12-21', 'a copy’s stamp: its date, plus its fingerprint when it has one');
check(C.circleStamp(turnRec({ sig: '0a1b2c3d4e5f' })) !== C.circleStamp(turnRec({ sig: 'ffffffffffff' })) && C.circleStamp(null) === '' && C.circleStamp({}) === '', 'changed twice on one day: another stamp; no copy: no stamp');
const picOf = (photo) => C.officeCard(Object.assign({}, pubShown, { photo })).photo;
check(['jpeg', 'png', 'webp'].every(k => picOf('data:image/' + k + ';base64,AAAA') !== ''), 'a photo goes as JPEG, PNG or WebP');
check(['data:image/gif;base64,AAAA', 'data:image/svg+xml;base64,AAAA', 'data:image/svg+xml,<svg/>', 'data:image/jpeg;base64,AA"AA', 'data:image/jpeg,AAAA', 'data:image/jpeg;base64,'].every(x => picOf(x) === ''),
  '… and nothing else: the office robot would drop it, so it would be sent, checked and then never shown');
{ // One list of picture kinds: what the app sends is exactly what the robot lets through (office/circle-rules.js clean)
  const Circle = require('../office/circle-rules.js');
  check(['data:image/jpeg;base64,AAAA', 'data:image/png;base64,AA==', 'data:image/webp;base64,A+/9', 'data:image/gif;base64,AAAA', 'data:image/bmp;base64,AAAA', 'data:image/JPEG;base64,AAAA', 'data:image/jpeg;base64,AA AA', 'data:image/jpeg;base64,AAAA\n', 'data:image/jpeg;base64,===', 'https://example.com/a.jpg', ''].every(x =>
    picOf(x) === Circle.clean({ discreet: false, points: ['x'] }, x, 'aaaaaaaaaaaaaaaa').photo), 'the app and the robot agree on every kind of picture');
}

console.log('Every church keeps its prayer card up to date');
check(C.cardCheck({}, '2026-11-19').state === 'missing' && C.cardCheck({ points: ['  '] }, '2026-11-19').state === 'missing', 'no prayer points yet: the church is asked to make its card');
check(C.cardCheck({ points: ['Rain'] }, '2026-11-19').state === 'due', 'a card never checked is due');
let cc = C.cardCheck({ points: ['Rain'], updated: '2026-11-01' }, '2026-11-19');
check(cc.state === 'ok' && cc.next === '2026-12-01', 'a card made this month is fine until a month later');
check(C.cardCheck({ points: ['Rain'], updated: '2026-10-19' }, '2026-11-19').state === 'due', 'a month later it is due again');
check(C.mayHideCards({ plan: 'month' }) && C.mayHideCards({}) && !C.mayHideCards({ plan: 'pray' }), 'paying churches may turn the weekly card off; churches that pray instead may not');
check(C.showsCards({}) && !C.showsCards({ plan: 'year', cardsOff: true }) && C.showsCards({ plan: 'pray', cardsOff: true }), 'the weekly card shows unless a paying church turned it off');
check(C.monthKey('2026-11-16') === '2026-11', 'the month of a date');
check(C.needing([{ id: 'x', needsHelp: true }, { id: 'y' }, { id: 'me', needsHelp: true }], 'me').map(c => c.id).join() === 'x', 'churches asking for help (not ourselves)');

console.log('Answers to prayer: June and December');
{
  const card = (points, x) => Object.assign({ points, by: 'p1' }, x), J = JSON.stringify;
  const rev = (at, n) => ({ at, by: 'p1', points: Array.from({ length: n }, () => ({ state: '', thanks: '', share: false })) });
  const due = (cards, day) => C.reviewDue(cards, day), what = r => r && r.round + ': ' + r.items.map(x => x.day + '/' + x.i + ' ' + x.point).join(', ');
  check(C.REVIEW_MONTHS.join() === '6,12' && C.REVIEW_LIVE === true, 'June and December for every church; the reminder is on');
  check(J(C.reviewRound('2027-06-01')) === J({ round: '2027-06', opens: '2027-06-01', from: '2026-12-01', to: '2027-05-31' }) && J(C.reviewRound('2027-12-01')) === J({ round: '2027-12', opens: '2027-12-01', from: '2027-06-01', to: '2027-11-30' }), 'June looks at 1 December to 31 May, December at 1 June to 30 November');
  check(C.reviewRound('2027-05-31').round === '2026-12' && C.reviewRound('2027-11-30').round === '2027-06' && C.reviewRound('2027-12-31').round === '2027-12' && C.reviewRound('2028-01-01').round === '2027-12', 'a round stays open until the next one begins, over the year’s end too');
  check(C.reviewRound('') === null && due(null, '2027-06-02') === null && due({}, '2027-06-02') === null && due({ '2027-02-01': card([]) }, '2027-06-02') === null && due({ '2027-02-01': card(['  ']) }, '2027-06-02') === null, 'no cards, or no prayer points: nothing to ask');
  const edge = { '2026-12-01': card(['First day']), '2027-05-31': card(['Last day']), '2027-06-01': card(['Next round']) };
  check(what(due(edge, '2027-06-01')) === '2027-06: 2027-05-31/0 Last day, 2026-12-01/0 First day', 'the June round: a card of 31 May is in it, one of 1 June is not; newest first');
  check(what(due(edge, '2027-12-01')) === '2027-12: 2027-06-01/0 Next round, 2027-05-31/0 Last day', '… that one is in the December round, with the card that was in use when it began');
  check(what(due({ '2026-11-30': card(['Old']), '2026-12-31': card(['New year’s eve']), '2027-01-01': card(['New year']) }, '2027-06-15')) === '2027-06: 2027-01-01/0 New year, 2026-12-31/0 New year’s eve, 2026-11-30/0 Old', 'over the year’s end');
  check(what(due(edge, '2027-05-31')) === null, 'on 31 May the December round is still open, and nothing was made before December');
  // one card kept for a year
  const year = { '2026-09-10': card(['Rain', 'Our hall']) };
  check(what(due(year, '2026-12-05')) === '2026-12: 2026-09-10/0 Rain, 2026-09-10/1 Our hall' && what(due(year, '2027-06-05')) === '2027-06: 2026-09-10/0 Rain, 2026-09-10/1 Our hall', 'a card kept for a year, not looked at in December, is asked about in June');
  const kept = rev0 => ({ '2026-09-10': card(['Rain', 'Our hall'], { review: rev(rev0, 2) }) });
  check(due(kept('2026-12-05'), '2027-06-05') === null, '… looked at in December: June has nothing to ask');
  check(due(kept('2027-05-31'), '2027-06-05') === null && due(kept('2027-06-05'), '2027-06-06').done === true, '… looked at in this round: it is done, not forgotten');
  // the same point on several cards
  const thrice = { '2027-01-05': card(['Rain for our farmers', 'The camp']), '2027-02-05': card(['rain  for our Farmers ', 'The hall']), '2027-03-05': card(['Jobs', 'RAIN FOR OUR FARMERS']) };
  check(what(due(thrice, '2027-06-05')) === '2027-06: 2027-03-05/0 Jobs, 2027-03-05/1 RAIN FOR OUR FARMERS, 2027-02-05/1 The hall, 2027-01-05/1 The camp', 'one point on three cards is asked once, on the newest');
  // the answers
  const d1 = due(thrice, '2027-06-05');
  const p = C.reviewPatch(thrice, d1, [{ day: '2027-03-05', i: 1, state: 'yes', thanks: '  It   rained! ' + 'x'.repeat(300), share: true }, { day: '2027-01-05', i: 1, state: 'nonsense' }], '2027-06-05', 'p7');
  check(J(Object.keys(p.cards).sort()) === J(Object.keys(thrice)) && Object.values(p.cards).every(c => J(Object.keys(c)) === '["review"]' && c.review.points.length === 2 && c.review.at === '2027-06-05' && c.review.by === 'p7'), 'one answer for every point of each card asked about; the card’s words are not in it');
  const a = p.cards['2027-03-05'].review.points[1];
  check(a.state === 'yes' && a.thanks.length === 160 && /^It rained!/.test(a.thanks) && a.share === false && p.cards['2027-01-05'].review.points[1].state === '' && J(p.cards['2027-02-05'].review.points[0]) === '{"state":"","thanks":"","share":false}', 'an answer is tidied, at most 160 characters, never shared; what was left blank is blank');
  const after = J(thrice), done = JSON.parse(after); Object.keys(p.cards).forEach(k => { done[k].review = p.cards[k].review; });
  check(due(done, '2027-06-05').done === true && d1.done === false && J(thrice) === after, 'then the round is done');
  const again = C.reviewPatch(done, due(done, '2027-06-06'), [{ day: '2027-02-05', i: 1, state: 'still', thanks: '' }], '2027-06-06', 'p7');
  check(again.cards['2027-03-05'].review.points[1].state === 'yes' && again.cards['2027-02-05'].review.points[1].state === 'still', 'answering one more keeps the answers already there');
  check(C.reviewPatch(thrice, d1, [{ day: '2027-01-05', i: 0, state: 'yes' }], '2027-06-05', 'p7') === null && C.reviewPatch(thrice, null, [], '2027-06-05', 'p7') === null, 'an answer to something that isn’t asked: refused, not dropped quietly');
  const half = JSON.parse(after); half['2027-03-05'].review = rev('2027-06-02', 2);
  check(due(half, '2027-06-05').done === false, 'a card that turns up later in the round opens it again');
  // who is asked
  const may = ids => id => ids.includes(id);
  check(C.reviewWho('w', 's', may(['w', 's'])) === 'w' && C.reviewWho('w', 's', may(['s'])) === 's' && C.reviewWho('', 's', may(['s'])) === 's' && C.reviewWho('w', '', may([])) === 'admins' && C.reviewWho('w', 's', may([])) === 'admins', 'the writer; gone or not known: the Senior Pastor; none who may: the Administrators');
}

console.log('Answers to prayer: sharing them with the churches that prayed');
{
  const J = JSON.stringify, D1 = '2027-02-02', D2 = '2027-03-03', D3 = '2027-05-05', NOW = '2027-06-10';
  const cards = () => ({ [D1]: { points: ['A roof before the rains'], discreet: false }, [D2]: { points: ['a  Roof before the RAINS', 'Our youth camp'], discreet: false }, [D3]: { points: ['Jobs'], discreet: false } });
  const with1 = (a, x) => { const c = Object.assign(cards(), x); c[D2].review = { at: NOW, by: 'p1', points: [a, { state: '', thanks: '', share: false }] }; return c; };
  const save = (c, list) => { const p = C.reviewPatch(c, C.reviewDue(c, NOW), list, NOW, 'p7'); return p && p.cards[D2].review.points[0]; };
  check(C.THANKS_LIVE === false && C.CIRCLE_LIVE === false && !C.thanksOn() && C.THANKS_MAX === 160 && C.SHARE_MAX === 3, 'switched off as merged');
  const tick = [{ day: D2, i: 0, state: 'yes', thanks: 'It is on', share: true }];
  check(save(cards(), tick).share === false, 'switched off: a tick is not kept');
  C.THANKS_LIVE = true;
  check(!C.thanksOn() && save(cards(), tick).share === false, '… nor with only its own switch on: the prayer circle must be on too');
  C.CIRCLE_LIVE = true;
  check(C.thanksOn() && J(save(cards(), tick)) === '{"state":"yes","thanks":"It is on","share":true}', 'both on: the tick is kept');
  const SENT = { at: '2027-06-08', by: 'p1', sig: 'abc', went: '2027-06-07', n: 14 }, had = () => with1({ state: 'yes', thanks: 'It is on', share: true, sent: SENT });
  check(J(save(had(), [{ day: D2, i: 0, state: 'part', thanks: 'Nearly' }])) === J({ state: 'part', thanks: 'Nearly', share: true, sent: SENT }) && J(save(had(), [{ day: D2, i: 1, state: 'yes', thanks: '' }])) === J({ state: 'yes', thanks: 'It is on', share: true, sent: SENT }), 'an answer that says nothing about sharing, or is not touched, keeps the wish and what was sent');
  check(J(save(had(), [{ day: D2, i: 0, state: 'yes', thanks: 'It is on', share: false }])) === J({ state: 'yes', thanks: 'It is on', share: false, sent: SENT }), 'unticked: what was sent is still known, so that it can be taken back');
  check(save(had(), [{ day: D2, i: 0, state: 'still', thanks: '', share: true }]).share === false, 'still praying is never shared');
  C.THANKS_LIVE = false; check(J(save(had(), [{ day: D2, i: 0, state: 'yes', thanks: 'It is on', share: false }])) === J({ state: 'yes', thanks: 'It is on', share: true, sent: SENT }), 'switched off again: nothing that was there is lost');
  C.CIRCLE_LIVE = false;
  // The days of the cards
  check(C.pointDays(cards(), 'A ROOF  before the rains').join() === [D1, D2].join() && C.pointDays(cards(), ' ').length === 0 && C.pointDays(null, 'x').length === 0, 'the days of the cards that carry a point: capitals and spaces don’t count');
  const d = C.thanksDoc(had(), D2, 0);
  check(J(d) === J({ v: D2, i: 0, state: 'yes', point: 'a Roof before the RAINS', thanks: 'It is on', on: D1 + ',' + D2 }), 'an answer as it goes to the office: the request as it stood on that card, tidied, and those days');
  check(C.thanksDoc(had(), D2, 1) === null && C.thanksDoc(had(), D1, 0) === null && C.thanksDoc(had(), '2020-01-01', 0) === null, '… nothing for a point that is not answered, or not there');
  const lots = with1({ state: 'yes', thanks: '', share: true }); for (let i = 10; i < 25; i++) lots['2027-05-' + i] = { points: ['A roof before the rains'] };
  const on = C.thanksDoc(lots, D2, 0).on.split(',');
  check(on.length === 12 && on[0] === D2 && on[11] === '2027-05-24' && on.join() === on.slice().sort().join(), '… the newest 12, and always the card it is kept under');
  // Changed since it was sent?
  const sentNow = (x) => { const c = with1({ state: 'yes', thanks: 'It is on', share: true }); c[D2].review.points[0].sent = { at: '2027-06-08', by: 'p1', sig: C.thanksSig(C.thanksDoc(c, D2, 0)) }; return Object.assign(c, x); };
  const other = (k, v) => { const c = sentNow(); c[D2].review.points[0][k] = v; return C.thanksChanged(c, D2, 0); };
  check(!C.thanksChanged(sentNow(), D2, 0) && other('thanks', 'It is on!') && other('state', 'part'), 'other words, or partly instead of answered: it must be sent again');
  check(!C.thanksChanged(sentNow({ '2027-06-09': { points: ['A roof before the rains'] } }), D2, 0) && C.thanksChanged(sentNow({ '2027-06-07': { points: ['A roof before the rains'] } }), D2, 0), 'a new card made afterwards with the same request does not make it wait again; one from before that turns up does');
  // May it be ticked?
  const why = (sent, hidden, x) => C.shareWhy(Object.assign(cards(), x), D2, 0, sent, hidden);
  check(why(null) === 'no-card' && why({ v: D2, out: true, vs: [D2] }) === 'out' && why({ v: D3, out: false, vs: [D3] }) === 'not-sent', 'no card sent, the card taken out, a request that was never sent: it can’t be ticked, and why');
  check(why({ v: D3, vs: [D1, D3] }) === '' && why({ v: D2 }) === '', 'it can when one of the cards that carried the request went to the office');
  const hid = { [D1]: { points: ['A roof before the rains'], discreet: true }, [D2]: { points: ['A roof before the rains'], discreet: true } };
  check(why({ v: D2, vs: [D1, D2] }, true) === 'named' && why({ v: D2, vs: [D1, D2] }, true, hid) === '' && why({ v: D2, vs: [D2] }, true, { [D2]: hid[D2] }) === '', 'a hidden church: never for a request that went out with its name');
  check(why({ v: D2, vs: [D1, D2], vn: [D2] }, true, hid) === 'named', '… also when it went hidden later on the day it sent the card');
  check(C.shareWhy({ [D2]: { points: ['Call 082 555 0123'] } }, D2, 0, { v: D2, vs: [D2] }) === 'request', 'a request with a phone number in it');
  // The copy a church keeps
  const it = (x) => Object.assign({ id: '0a1b2c3d4e5f', discreet: false, title: 'Hope Church', place: 'Nairobi', region: 'East Africa', point: 'Rain', state: 'yes', thanks: 'It rained', week: '2027-03-08', from: '2027-06-07' }, x);
  const copyOf = (l, t) => C.thanksCopy({ thanks: l, tsig: t === undefined ? 'aaaaaaaaaaaa' : t }), one = x => copyOf([it(x)]).items[0];
  check(J(copyOf([it()])) === J({ items: [it()], tsig: 'aaaaaaaaaaaa' }) && J(C.thanksCopy(copyOf([it()]))) === J(copyOf([it()])), 'the church’s copy: the answers and their fingerprint; checked again when the copy itself is read');
  check(J(copyOf([it()], 'x')) === '{"items":[],"tsig":""}' && J(C.thanksCopy(null)) === '{"items":[],"tsig":""}' && J(C.thanksCopy({ weeks: {} })) === '{"items":[],"tsig":""}', 'none, or no such fingerprint: nothing');
  check(['still', '', null].every(state => !one({ state })) && ['short', '0A1B2C3D4E5F', 'saint-mark-ab12', 5].every(id => !one({ id })) && !one({ point: ' ' }) && !one({ from: '2027-06-08' }) && !one({ from: '' }), 'only yes or partly, an id of 12 hex characters, a request, and a Monday');
  const big = one({ point: 'x'.repeat(300), thanks: 'y'.repeat(300), title: 'z'.repeat(300), extra: 'kept out', pid: 'saint-mark-ab12' });
  check(big.point.length === 160 && big.thanks.length === 160 && big.title.length === 120 && Object.keys(big).join() === Object.keys(it()).join(), 'every text cut to its length, nothing else let in');
  check(one({ discreet: true }).title === '' && one({ discreet: undefined }).place === '', 'anything not plainly shown is hidden: no name, no place');
  check(copyOf(Array.from({ length: 40 }, () => it())).items.length === 30, 'at most 30');
  check(['2027-06-07', '2027-06-13', '2027-07-04'].every(x => C.thanksShown(it(), x)) && !C.thanksShown(it(), '2027-07-05') && !C.thanksShown(it(), '2027-06-06') && !C.thanksShown({}, '2027-06-07'), 'shown for four Mondays, not a fifth, and not before it');
  check(C.thanksNew(it(), '2027-06-13') && !C.thanksNew(it(), '2027-06-14'), 'on Home only the week it arrived');
}

(async function () {
  console.log('The payment doorway (tools/payfast-door.mjs)');
  const D = (await import('../tools/payfast-door.mjs')).default._, crypto = require('crypto');
  check(['', 'abc', 'Church & Trellis – ☕ ₹15', 'x'.repeat(200)].every(t => D.md5(t) === crypto.createHash('md5').update(t).digest('hex')), 'MD5 (PayFast’s signature) is right, accents and all');
  check(D.enc("a b!'()*~-_.") === 'a+b%21%27%28%29%2A%7E-_.', 'values are encoded the way PayFast signs them');
  check(D.signature([['a', '1'], ['b', ''], ['c', 'x y']], 'pass') === crypto.createHash('md5').update('a=1&c=x+y&passphrase=pass').digest('hex'), 'empty fields are left out and the passphrase goes last');
  const U = q => new URL('https://churchandtrellis.com/pay?' + q);
  check(D.readAsk(U('amount=50&currency=ZAR&kind=month&ref=CH-AB12CD')).ok && D.readAsk(U('amount=100&kind=gift&ref=HELP')).ok, 'a church’s coffee, and a gift from the website, are understood');
  check(['amount=0&ref=CH-AB12CD', 'amount=50&ref=nobody', 'amount=50&ref=CH-AB12CD&kind=forever', 'amount=50&ref=CH-AB12CD&currency=R'].every(q => !D.readAsk(U(q)).ok), 'anything odd is turned away');
  check(D.readAsk(U('amount=50&ref=CH-AB12CD&ok=javascript:alert(1)')).okUrl === 'https://churchandtrellis.com/', 'only https addresses to come back to');
  const env = { MERCHANT_ID: 'TEST-ID', MERCHANT_KEY: 'TEST-KEY', PASSPHRASE: 'test phrase', SANDBOX: 'yes' };
  const rates = async () => ({ ok: true, json: async () => ({ zar: { usd: 0.0577, inr: 5.389 } }) });
  let page = await (await D.handle(new Request('https://churchandtrellis.com/pay?amount=4.95&currency=USD&kind=month&ref=CH-AB12CD'), env, rates)).text();
  check(/R85\.79/.test(page) && /US\$|4\.95 USD/.test(page) && /sandbox\.payfast/.test(page) && /name="signature" value="[0-9a-f]{32}"/.test(page), 'US$4.95 becomes R85.79 at PayFast (sandbox while practising), signed');
  check(/name="custom_str1" value="CH-AB12CD"/.test(page) && !/name="email_address"/.test(page), 'PayFast keeps the church’s reference, and nothing about anyone');
  page = await (await D.handle(new Request('https://churchandtrellis.com/pay?amount=15&currency=INR&kind=month&ref=CH-AB12CD'), env, rates)).text();
  check(/too small for PayFast/.test(page) && /for the year/.test(page), 'less than R5 (₹15): explained kindly, and paying for the year suggested');
  page = await (await D.handle(new Request('https://churchandtrellis.com/pay?amount=50&currency=ZAR&kind=month&ref=CH-AB12CD'), {}, rates)).text();
  check(/Payments open soon/.test(page), 'until the owner adds PayFast’s details: “Payments open soon”');
  page = await (await D.handle(new Request('https://churchandtrellis.com/pay?amount=5&currency=XYZ&kind=gift&ref=HUB'), env, async () => ({ ok: false }))).text();
  check(/try again/.test(page), 'no exchange rate: please try again shortly');
  check(!/merchant_id\s*[:=]\s*['"]\d|passphrase\s*[:=]\s*['"]\w/i.test(require('fs').readFileSync(__dirname + '/../tools/payfast-door.mjs', 'utf8')), 'no PayFast details in the doorway’s code');

  console.log(fails ? '\n' + fails + ' check(s) FAILED' : '\nAll checks passed');
  process.exit(fails ? 1 : 0);
})();
