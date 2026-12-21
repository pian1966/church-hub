/* Church & Trellis – browser test, part: the Subscription page – a coffee a month, paying, a payment holiday, gifts, the prayer
 * circle and the prayer card (js/mod-support.js; the rules are tested in tests/coffee.test.js).
 * One part of tests/app.test.js, which starts the browser and runs every part in turn: node tests/app.test.js */
'use strict';
module.exports = async function (ctx) {
  const { check, finish, seedDocs, session } = ctx;
  console.log('Subscription:');
  let s = await session('linda.pillay@example.com', seedDocs());
  await s.go('support'); let t = await s.text();
  check(/What does one cup cost where you live/.test(t) && /About R50/.test(t) && /Every church, however big or small/.test(t), 'an Administrator sees “one cup where you live”, in rand, starting at R50');
  check(/per church, not per person/.test(t) && /competes with the best church management systems/.test(t), 'the Subscription page says the price is per church, and that a low price is not a lesser product');
  check(await s.page.inputValue('#sp-cup') === '50' && /Who are you paying for/.test(t), 'the price box holds R50, and step 4 asks who you are paying for');
  await s.page.click('[data-act="support:kind"][data-k="street"]'); await s.page.fill('#sp-cup', '20'); await s.page.waitForTimeout(700);
  check(/R200/.test(await s.page.textContent('.sp-plans')), 'a church can choose a street-stall cup and type its own price (R20 → R200 a year)');
  await s.page.click('[data-act="support:kind"][data-k="chain"]'); await s.page.waitForTimeout(100);
  check(await s.page.inputValue('#sp-cup') === '50', 'choosing the coffee-chain cup puts back the price we know (R50)');
  await s.page.click('[data-act="support:plan"][data-p="month"]'); await s.page.click('[data-act="support:cups"][data-n="2"]');
  check(/R150/.test(await s.page.textContent('.sp-total')), 'two gift coffees are added to the month’s coffee (R150)');
  // Paying: until PayFast is live, a kind “opens very soon”; never any bank details
  await s.page.click('.sp-total [data-act="support:pay"]'); await s.page.waitForSelector('#modal .sp-thanks');
  t = await s.page.textContent('#modal');
  check(/R150/.test(t) && /opens very soon/.test(t) && !/Capitec|Account number|Branch code|SWIFT/i.test(await s.page.content()), 'Pay says paying online opens very soon – and no bank or account details are anywhere on the page');
  await s.page.click('#modal [data-act="hub:close"]');
  // Once PayFast is live: on to the payment doorway, then back to “Thank you”, which records the payment
  await s.page.evaluate(() => { const pl = Coffee.payLink; Coffee.payLink = o => pl(o, 'https://churchandtrellis.com/pay'); });
  await s.page.click('.sp-total [data-act="support:pay"]'); await s.page.waitForSelector('#modal [data-act="support:gopay"]');
  const href = await s.page.getAttribute('#modal [data-act="support:gopay"]', 'data-href');
  check(/^https:\/\/churchandtrellis\.com\/pay\?amount=150&currency=ZAR&kind=month&ref=CH-[0-9A-Z]{6}&ok=[^&]+support%2Fthanks&no=[^&]+support%2Fnotpaid$/.test(href) && /Card/.test(await s.page.textContent('#modal .sp-ways')),
    'Continue to PayFast goes to the payment doorway with only the amount, currency, kind and the church’s reference (card, Instant EFT, SnapScan)');
  await s.page.evaluate(() => { document.querySelector('#modal [data-act="support:gopay"]').dataset.href = '#/support/thanks'; });   // stand in for PayFast sending the church back
  await s.page.click('#modal [data-act="support:gopay"]'); await s.page.waitForSelector('.sp-thanks-page'); await s.settle();
  let docs = await s.docsNow(), sup = docs['settings/church'].support || {};
  check(sup.plan === 'month' && !!sup.paidUntil && sup.payments.length === 1 && sup.payments[0].amount === 150 && /Paid until/.test(await s.text()), 'back from PayFast: “Thank you!”, the payment is recorded and the monthly plan starts');
  check(await s.page.evaluate(() => !Store.pref('payPending')), '…once only (the payment on its way is forgotten)');
  await s.go('support');
  check(await s.page.isVisible('.sp-status') && /Paid until/.test(await s.page.textContent('.sp-status')) && /as often as you need/.test(await s.page.textContent('.sp-status')), 'the page now shows “Your subscription”, and that a payment holiday can be taken as often as needed');
  // A payment that never came back: asked whether it went through; “not paid” from PayFast forgets it
  await s.page.evaluate(() => Store.pref('payPending', JSON.stringify({ at: '2026-11-19', kind: 'gift', total: 100, currency: 'ZAR', gift: 100 })));
  await s.go('home'); await s.go('support');
  check(/You started a payment of R100/.test(await s.page.textContent('.sp-pending')), 'a payment that never came back from PayFast: “Did it go through?”');
  await s.page.click('.sp-pending [data-act="support:pendno"]');
  check(!(await s.page.$('.sp-pending')) && (await s.docsNow())['settings/church'].support.payments.length === 1, '“No” forgets it, and nothing is recorded');
  await s.page.evaluate(() => Store.pref('payPending', JSON.stringify({ at: '2026-11-19', kind: 'gift', total: 100, currency: 'ZAR', gift: 100 })));
  await s.go('support/notpaid'); await s.page.waitForTimeout(150);
  check(await s.page.evaluate(() => !Store.pref('payPending')) && /#\/support$/.test(s.page.url()), 'cancelled at PayFast: nothing recorded, back on the Subscription page');
  // Due soon: Home reminds the Administrator, with one-tap gifts and a payment holiday – no questions asked, as often as needed
  const due = (d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'))(new Date(Date.now() + 3 * 864e5));   // the local day (not UTC), so it passes after midnight too
  const dueSoon = d => s.page.evaluate(d => { const st = Store.settings(); Store.setSettings({ support: Object.assign({}, st.support, { paidUntil: d }) }); }, d);
  await dueSoon(due);
  await s.go('home'); t = await s.page.textContent('main');
  check(/Your next coffee is due in 3 days/.test(t) && await s.page.isVisible('.sp-status [data-act="support:extra"]'), 'Home reminds the Administrator a few days before the coffee is due, with gift coffees to add');
  for (let i = 0; i < 4; i++) {
    if (i) { await dueSoon(due); await s.go('support'); await s.go('home'); }
    await s.page.click('.sp-status [data-act="support:holiday"]'); await s.page.waitForSelector('#modal [data-act="support:takehol"]');
    if (!i) check(!(await s.page.$('#modal textarea')) && /no questions asked/.test(await s.page.textContent('#modal')), 'a payment holiday asks no questions');
    await s.page.click('#modal [data-act="support:takehol"]'); await s.settle();
  }
  docs = await s.docsNow(); sup = docs['settings/church'].support;
  check(sup.holidays.length === 4 && sup.paidUntil > due && !sup.holidays.some(h => 'reason' in h), 'four payment holidays in a row – as often as a monthly church needs – each moving the due date a month');
  await s.go('home'); check(!(await s.page.$('.sp-status')), '…and the reminder goes away');
  // A yearly church switches to monthly to take a payment holiday; what it paid stays paid
  await s.page.evaluate(() => { const st = Store.settings(); Store.setSettings({ support: Object.assign({}, st.support, { plan: 'year', paidUntil: '2027-10-01' }) }); });
  await s.go('home'); await s.go('support');
  await s.page.click('.sp-status .menu > button, .sp-status [aria-haspopup]').catch(() => {});
  await s.page.evaluate(() => document.querySelector('.sp-status [data-act="support:holiday"]').click()); await s.page.waitForSelector('#modal [data-act="support:monthly"]');
  check(/one coffee a month/.test(await s.page.textContent('#modal')), 'a yearly church asking for a payment holiday is offered to switch to one coffee a month');
  await s.page.click('#modal [data-act="support:monthly"]'); await s.settle();
  sup = (await s.docsNow())['settings/church'].support;
  check(sup.plan === 'month' && sup.paidUntil === '2027-10-01', '…and switching keeps the year it paid for');
  // Every church must have a prayer card: Home asks the Administrator until there is one
  await s.go('home'); check(/Make your church’s prayer card/.test(await s.page.textContent('main')), 'Home asks the Administrator to make the church’s prayer card');
  // The prayer card: hidden when asked, warnings for phone numbers
  await s.go('support/card');
  check(/Take a photo/.test(await s.text()) && await s.page.getAttribute('.sp-photo-in[capture]', 'capture') === 'environment', 'the prayer card offers “Take a photo” (the phone’s camera) as well as “Choose a photo”');
  await s.page.fill('#sp-pt0', 'Rain for our farmers'); await s.page.fill('#sp-pt1', 'Call 082 123 4567');
  check(/phone number/.test(await s.page.textContent('#sp-w1')), 'a phone number in a prayer point is flagged');
  await s.page.click('[data-act="support:savecard"]'); await s.settle();
  docs = await s.docsNow();
  check(docs['settings/church'].prayerCard.points[0] === 'Rain for our farmers', 'the prayer card is saved in the church’s settings');
  await s.page.check('#sp-discreet'); await s.settle(); await s.page.waitForTimeout(200);
  check(/A church in Southern Africa/.test(await s.page.textContent('#sp-prev')) && !/Christ Church Howick|South Africa,/.test(await s.page.textContent('#sp-prev')), '“Keep us hidden” shows only a wide region to other churches');
  await s.go('home'); check(!/Make your church’s prayer card/.test(await s.page.textContent('main')), '…and stops once the card is made');
  // Once a month: look at the card again (change it, or keep it as it is)
  await s.page.evaluate(() => { const st = Store.settings(); Store.setSettings({ prayerCard: Object.assign({}, st.prayerCard, { updated: '2020-01-01' }) }); });
  await s.go('support'); await s.go('home'); check(/Time to look at your prayer card/.test(await s.page.textContent('main')), 'a month later, Home asks the Administrator to look at the prayer card again');
  await s.page.click('main [data-act="support:keepcard"]'); await s.settle();
  docs = await s.docsNow();
  check(docs['settings/church'].prayerCard.updated > '2020-01-01' && !/Time to look at your prayer card/.test(await s.page.textContent('main')), '“Keep it as it is” counts as looking at it, and the reminder goes');
  // The weekly prayer card: a paying church's Administrator may turn it off; a church that prays instead may not
  await s.go('support/pray');
  check(await s.page.isChecked('#sp-cardson') && !(await s.page.isDisabled('#sp-cardson')), 'a paying church’s Administrator sees the weekly prayer card switched on, and may turn it off');
  await s.page.click('#sp-cardson'); await s.settle();
  docs = await s.docsNow();
  check(docs['settings/church'].support.cardsOff === true && /turned off the weekly prayer card/.test(await s.text()), 'turning it off is saved, and the page says so');
  await s.page.click('main [data-act="support:cardson"]'); await s.settle();
  docs = await s.docsNow(); check(docs['settings/church'].support.cardsOff === false, '…and it can be turned on again');
  await s.page.evaluate(() => { const st = Store.settings(); Store.setSettings({ support: Object.assign({}, st.support, { plan: 'pray', cardsOff: true }) }); });
  await s.go('home'); await s.go('support/pray');
  check(await s.page.isChecked('#sp-cardson') && await s.page.isDisabled('#sp-cardson') && /stays on/.test(await s.text()), 'a church that prays instead of paying can’t turn the weekly prayer card off');
  await finish(s);

  /* ---------- The prayer circle through Church & Trellis's office (js/office.js, Store.card…/circle…; the stand-in office counts every call) ---------- */
  console.log('The prayer circle through the office:');
  const LINDA = 'linda.pillay@example.com', PID = 'demo-church-hub';
  const officeDocs = () => s.page.evaluate(() => window.__fake.office.docs);
  const officeCalls = () => s.page.evaluate(() => window.__fake.office.calls.slice());
  const live = () => s.page.evaluate(() => { Coffee.CIRCLE_LIVE = true; });
  const call = (fn, arg) => s.page.evaluate(([fn, arg]) => Store[fn](arg).then(r => ({ ok: r }), e => ({ code: e && e.code })), [fn, arg]);
  const weekCards = () => s.page.evaluate(() => {
    const d = new Date(), day = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const mon = Coffee.weekKey(day), next = Coffee.weekKey(new Date(Date.parse(mon + 'T12:00:00Z') + 7 * 864e5).toISOString().slice(0, 10));
    const c = (id, t, help) => ({ id, discreet: false, title: t, place: 'Nairobi, Kenya', region: 'East Africa', where: null, photo: '', points: ['Pray for ' + t], needsHelp: !!help });
    return { day, mon, next, turn: { weeks: { [mon]: c('circleAAAAAAAAAA', 'Hope Church'), [next]: c('circleBBBBBBBBBB', 'Grace Chapel') }, need: [c('circleCCCCCCCCCC', 'Small Church', true)], count: 4, madeAt: day } };
  });
  // CIRCLE_LIVE off (as merged): exactly as before – the office is never touched, nothing new is written
  s = await session(LINDA, seedDocs());
  await s.page.waitForTimeout(4500);   // past the moment Store would ask the office after loading
  check((await officeCalls()).length === 0 && await s.page.evaluate(() => window.__fake.office.made === 0 && Store.circleNow() === null), 'CIRCLE_LIVE off: the office is never even opened, and there is no circle copy');
  check((await call('cardSend')).code === 'office/off' && (await s.page.evaluate(() => Store.cardHistoryAdd())) === '', '… sending and the history do nothing');
  docs = await s.docsNow();
  check(!docs['settings/prayerCards'] && !docs['settings/circle'], '… and no new records appear in the church’s database');
  // Turned on: the history
  await live();
  await s.page.evaluate(png => Store.setSettings({ prayerCard: { points: ['Rain for our farmers', 'Our youth camp'], place: 'Howick', discreet: false, photo: png, photoOk: true, needsHelp: false, updated: '2026-12-20' } }), 'data:image/png;base64,' + ctx.PNG.buffer.toString('base64'));
  await s.settle();
  check(await s.page.evaluate(() => Store.cardHistoryAdd()) === '2026-12-20', 'saving a card adds a dated entry to the church’s own history');
  check(await s.page.evaluate(() => Store.cardHistoryAdd()) === '', '“Keep it as it is” (nothing changed) adds none');
  await s.settle(); docs = await s.docsNow();
  const first = JSON.stringify(docs['settings/prayerCards'].cards['2026-12-20']);
  await s.page.evaluate(() => { const st = Store.settings(); return Store.setSettings({ prayerCard: Object.assign({}, st.prayerCard, { points: ['Rain for our farmers', 'A new hall'], updated: '2026-12-21' }) }); });
  await s.page.evaluate(() => Store.cardHistoryAdd()); await s.settle(); docs = await s.docsNow();
  const hist = docs['settings/prayerCards'].cards;
  check(Object.keys(hist).sort().join() === '2026-12-20,2026-12-21' && JSON.stringify(hist['2026-12-20']) === first && hist['2026-12-21'].points[1] === 'A new hall' && hist['2026-12-21'].hadPhoto === true && !('photo' in hist['2026-12-21']),
    'a changed card adds a new entry and never changes an earlier one (old photos are not kept – only that there was one)');
  check(!('cards' in docs['settings/church']) && !('key' in docs['settings/church']), 'the history is a record of its own, never mixed into the church’s settings');
  // Sending: needs the account that registered the church, signed in to the office
  let st = await call('cardStatus');
  check(st.ok.state === 'never' && st.ok.changed === true, 'never sent: the page will offer Send it to the prayer circle');
  check((await call('cardSend')).code === 'office/sign-in', 'sending without signing in to the office: asked to sign in');
  await s.page.evaluate(m => { window.__fake.office.nextUser = { email: m, provider: 'google.com' }; }, LINDA);
  check((await s.page.evaluate(() => Store.officeSignIn())) === LINDA, 'Google’s window for the office (its own sign-in, apart from the church’s)');
  await s.page.evaluate(() => { window.__fake.office.failSet = /^cards\// ; });
  check((await call('cardSend')).code === 'office/unreachable', 'the office failing half-way: it says the office couldn’t be reached');
  docs = await s.docsNow(); let od = await officeDocs();
  const key1 = (docs['settings/prayerCards'] || {}).key;
  check(/^[A-Za-z0-9_-]{32}$/.test(key1 || '') && !od['cards/' + PID] && !docs['settings/prayerCards'].sent, '… the church’s own record (with the key) was written first; nothing was marked as sent');
  await s.page.evaluate(() => { window.__fake.office.failSet = null; });
  let r = await call('cardSend');
  od = await officeDocs(); docs = await s.docsNow();
  const sentCard = od['cards/' + PID] || {};
  check(r.ok && r.ok.made === false && od['churches/' + PID] && od['churches/' + PID].ownerEmail === LINDA && /^[A-Za-z0-9_-]{20}$/.test(od['churches/' + PID].reg) && od['churches/' + PID].name === 'Christ Church Howick',
    'the first try registered the church with the office (exactly the existing rule); the second finds it registered');
  check(sentCard.key === key1 && sentCard.wait === true && sentCard.out === false && sentCard.v === '2026-12-21', '… then sends the card with the same key – one key, never two – and it waits for the owner');
  check(sentCard.card.points[1] === 'A new hall' && sentCard.card.title === 'Christ Church Howick' && /^data:image\/jpeg/.test(sentCard.photo) && sentCard.photo.length <= 60000, 'what goes: the public card, and the photo made smaller (at most 60,000 characters)');
  check(!JSON.stringify({ card: sentCard.card, photo: sentCard.photo }).includes(PID), 'the church’s project id is not on the card');
  check(docs['settings/prayerCards'].sent.v === '2026-12-21' && docs['settings/prayerCards'].sent.sig && docs['settings/prayerCards'].ownerId, 'the church records what it sent, and who first sent it');
  st = await call('cardStatus');
  check(st.ok.state === 'waiting' && st.ok.changed === false && st.ok.email === LINDA, 'then: waiting to be checked – other churches still see the last checked card');
  // Hidden: nothing that says who or where leaves the church
  await s.page.evaluate(() => { const st = Store.settings(); return Store.setSettings({ prayerCard: Object.assign({}, st.prayerCard, { discreet: true }) }); }); await s.settle();
  check((await call('cardStatus')).ok.changed === true, 'a changed card (gone hidden) is offered again');
  await call('cardSend'); od = await officeDocs();
  const hid = od['cards/' + PID];
  check(hid.card.discreet === true && hid.card.title === '' && hid.card.place === '' && !hid.card.where && hid.photo === '' && hid.key === key1, 'a hidden card goes with no name, town, map spot or photo (same key)');
  // Sent back by the owner; taking the card out
  const v2 = (await s.docsNow())['settings/prayerCards'].sent.v;
  await s.page.evaluate(v => { window.__fake.office.docs['cardChecks/demo-church-hub'] = { v, state: 'back', why: 'Please leave out the phone number.', at: '2026-12-21T10:00:00Z' }; }, v2);
  r = await call('cardOut', true); od = await officeDocs(); docs = await s.docsNow();
  check(r.ok === true && od['cards/' + PID].out === true && od['cards/' + PID].wait === true && docs['settings/prayerCards'].sent.out === true, 'Take our card out of the circle: the office is told at once (it doesn’t wait for the owner)');
  st = await call('cardStatus');
  check(st.ok.state === 'back' && /phone number/.test(st.ok.why) && st.ok.out === true, 'sent back: the church reads the owner’s reason');
  await s.page.evaluate(() => { window.__fake.office.user = { email: 'someone.else@example.com', provider: 'google.com' }; });
  await call('cardOut', false);
  check((await s.page.evaluate(() => window.__fake.office.docs['cards/demo-church-hub'].out)) === true, 'another Google account cannot change this church’s card');
  await s.page.evaluate(m => { window.__fake.office.user = { email: m, provider: 'google.com' }; }, LINDA);
  // This week's card: fetched by an Administrator's app, once a day, and copied for everyone
  const wk = await weekCards();
  await s.page.evaluate(([k, t]) => { window.__fake.office.docs['turns/' + k] = t; }, [key1, wk.turn]);
  r = await call('circleFetch');
  docs = await s.docsNow();
  check(r.ok.state === 'copied' && docs['settings/circle'].madeAt === wk.day && docs['settings/circle'].triedOn === wk.day && docs['settings/church'].circleAt === wk.day, 'an Administrator’s app copies this week’s card into the church’s database, and marks when');
  await s.page.waitForFunction(() => Store.circleNow() && Store.circleNow().card);
  const now1 = await s.page.evaluate(() => Store.circleNow());
  check(now1.card.id === 'circleAAAAAAAAAA' && now1.next.id === 'circleBBBBBBBBBB' && now1.need.length === 1 && now1.count === 4, 'Store.circleNow(): this week’s card, next week’s, the churches asking for help and how many are in the circle');
  const before = (await officeCalls()).length;
  r = await call('circleFetch');
  check(r.ok.state === 'skipped' && (await officeCalls()).length === before, 'asked again the same day: the office is not asked again');
  await s.page.evaluate(() => { window.ChurchHubApp = window.ChurchHubApp || {}; });
  check(await s.page.evaluate(() => Store.officeCanSignIn()) === false, 'inside the Android app the office’s Google window can’t open: the screens say “send it from a browser”');
  const carry = await s.docsNow(), officeCarry = await officeDocs();
  await finish(s);

  // Another Administrator's app the same day: does not ask the office (settings/circle.triedOn)
  s = await session(LINDA, carry);
  await live(); await s.page.evaluate(o => { Object.assign(window.__fake.office.docs, o); }, officeCarry);
  r = await call('circleFetch');
  check(r.ok.state === 'done-today' && !(await officeCalls()).some(c => /turns\//.test(c)), 'another Administrator’s app the same day does not ask the office: one fetch a day per church');
  await finish(s);

  // The next day, on a shared computer, then offline: never; back on an ordinary computer and online: yes
  const yesterday = JSON.parse(JSON.stringify(carry)); yesterday['settings/circle'].triedOn = '2020-01-01';
  s = await session(LINDA, yesterday);
  await live(); await s.page.evaluate(o => { Object.assign(window.__fake.office.docs, o); }, officeCarry);
  await s.page.evaluate(() => Store.setSharedComputer(true));
  check((await call('circleFetch')).ok.state === 'skipped' && (await officeCalls()).length === 0, 'never on a shared or public computer');
  await s.page.evaluate(() => Store.setSharedComputer(false));
  await s.page.context().setOffline(true);
  check((await call('circleFetch')).ok.state === 'skipped' && (await officeCalls()).length === 0, 'never offline');
  await s.page.context().setOffline(false);
  await s.page.waitForFunction(() => Store.circleNow() && Store.circleNow().card, null, { timeout: 5000 }).catch(() => {});
  await s.page.evaluate(() => { window.__fake.office.down = true; });
  r = await call('circleFetch'); await s.settle();
  check(r.ok.state === 'unreachable' && await s.page.evaluate(() => (Store.circleNow() || {}).card && Store.circleNow().card.id === 'circleAAAAAAAAAA')
    && (await s.docsNow())['settings/circle'].madeAt === carry['settings/circle'].madeAt, 'the office unreachable: nothing breaks – the last copy stays');
  await finish(s);

  // A member's phone reads the church's copy and never calls the office
  s = await session('grace.ndlovu@example.com', carry);
  await live();
  await s.page.waitForFunction(() => Store.circleNow() && Store.circleNow().card, null, { timeout: 5000 }).catch(() => {});
  check(await s.page.evaluate(() => (Store.circleNow() || {}).card && Store.circleNow().card.id === 'circleAAAAAAAAAA'), 'a member’s Home can show this week’s card, from the church’s own copy');
  r = await call('circleFetch'); const mSend = await call('cardSend');
  check(r.ok.state === 'skipped' && mSend.code === 'office/not-allowed', '… a member’s phone never fetches or sends');
  await s.page.waitForTimeout(4500);
  check((await officeCalls()).length === 0 && await s.page.evaluate(() => window.__fake.office.made === 0), '… and never calls the office at all (the stand-in office counted no calls)');
  await finish(s);

  // An older copy of the app (as merged: CIRCLE_LIVE off) with the new records there: unaffected, and its save keeps circleAt
  s = await session(LINDA, carry);
  await s.page.waitForTimeout(300);
  const stNow = await s.page.evaluate(() => Store.settings());
  const asked = await s.page.evaluate(() => Object.keys(window.__fake.serverGets));
  check(!('cards' in stNow) && !('weeks' in stNow) && !('key' in stNow) && !asked.some(p => /settings\/(prayerCards|circle)/.test(p)), 'an older copy never reads settings/prayerCards or settings/circle, and they never mix into the church’s settings');
  await s.page.evaluate(() => Store.setSettings({ churchName: 'Christ Church Howick' }, 'test')); await s.settle();
  check((await s.docsNow())['settings/church'].circleAt === carry['settings/church'].circleAt, 'its save of the whole of settings/church keeps circleAt');
  await finish(s);

  // The demo: the history is kept apart from the church's settings there too (js/store.js careLocal – the check near line 4666)
  {
    const context = await ctx.browser.newContext({ serviceWorkers: 'block' }), page = await context.newPage();
    await page.route(u => !u.href.startsWith('http://127.0.0.1'), x => x.abort());
    await page.goto(ctx.BASE + '?demo'); await page.selectOption('#si-any', 'p01'); await page.click('[data-act="hub:signinany"]'); await page.waitForSelector('.app');
    const demoOut = await page.evaluate(async () => {
      Coffee.CIRCLE_LIVE = true;
      Store.setSettings({ prayerCard: { points: ['Rain'], discreet: false, updated: '2026-12-21' } });
      const day = await Store.cardHistoryAdd(), st = Store.settings(), kept = JSON.parse(localStorage.getItem('church_hub_demo_v1') || '{}');
      return { day, mixed: 'cards' in st || 'updatedAt' in st, kept: !!(kept.prayerCards && kept.prayerCards.cards && kept.prayerCards.cards['2026-12-21']) };
    });
    check(demoOut.day === '2026-12-21' && !demoOut.mixed && demoOut.kept, 'in the demo the history is a record of its own too – never merged into the church’s settings');
    await context.close();
  }

  // A member: no Subscription page
  s = await session('grace.ndlovu@example.com', seedDocs());
  await s.go('support'); check(!/Choose your coffee/.test(await s.text()), 'members can’t open the Subscription page');
  await finish(s);
};
