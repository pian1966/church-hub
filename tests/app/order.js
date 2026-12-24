/* Church & Trellis – browser test, part: Service plan (js/mod-order.js; the rules are tested in tests/order.test.js).
 * One part of tests/app.test.js, which starts the browser and runs every part in turn: node tests/app.test.js
 * The story: a Pastor plans next Sunday evening, saves and sends it; Tim (on the door that evening) sees his part; Anja (not
 * serving) sees This Sunday only; changes after sending; a cancellation made meanwhile; then a phone in three languages. */
'use strict';
module.exports = async function (ctx) {
  const { check, finish, seedDocs, session } = ctx;
  console.log('Service plan:');
  const ID = 'se2';   // next Sunday, 17:00: nothing planned yet, and Tim is on the door
  const switched = docs => { docs['settings/church'].modules = Object.assign({}, docs['settings/church'].modules, { order: true }); return docs; };
  /** Another person signs in to the database as the last one left it. */
  const carry = async s => { const d = await s.docsNow(); Object.keys(d).forEach(k => { if (d[k]) delete d[k]._at; }); return d; };
  const page = async s => (await s.page.textContent('main')) || '';
  const svc = async (s, id) => (await s.docsNow())['services/' + (id || ID)];
  const writes = async s => (await s.page.evaluate(() => window.__fake.writes)).filter(w => w.indexOf('services/' + ID) >= 0).length;
  const act = (s, a) => s.page.click('[data-act="order:' + a + '"]');
  const row = (s, text) => s.page.locator('.od-item', { hasText: text }).first();
  const edit = async (s, text) => { await row(s, text).locator('[data-act="order:edit"]').click(); await s.page.waitForSelector('#modal #od-t'); };
  const done = async s => { await act(s, 'done'); await s.page.waitForSelector('#modal #od-t', { state: 'detached' }); };
  const menu = async (s, a) => { await s.page.click('.page-head details.menu summary'); await s.page.click('.page-head [data-act="order:' + a + '"]'); };
  const labels = s => s.page.$$eval('.od-item .od-main > b', l => l.map(x => x.textContent));
  const printed = async (s, a) => {
    await s.page.evaluate(() => { window.__printed = ''; window.print = () => { window.__printed = document.getElementById('print-only').textContent; window.dispatchEvent(new Event('afterprint')); }; });
    await menu(s, a); await s.page.waitForFunction(() => window.__printed);
    return s.page.evaluate(() => window.__printed);
  };

  let s = await session('linda.pillay@example.com', seedDocs());
  await s.go('home'); check(!(await s.page.$('nav a[href="#/order"]')) && !(await s.page.$('.od-home')), 'Service plan is off until it is switched on');
  await finish(s);

  /* ---------- a Pastor plans, saves, sends ---------- */
  s = await session('thandi.mokoena@example.com', switched(seedDocs()));
  await s.go('order'); await s.page.waitForSelector('.od-card');
  let t = await page(s);
  check(/Sent/.test(t) && /Draft/.test(t) && /Not planned yet/.test(t), 'the coming services as cards: Sent, Draft, Not planned yet');
  await s.go('order/' + ID); await s.page.waitForSelector('.od-item');
  t = await page(s);
  check(/Starts from the built-in plan/.test(t) && /17:00/.test(t) && /Expected end/.test(t) && !(await s.page.$('[data-act="order:send"]')), 'an empty plan starts from the built-in one and says so; no Send before it is saved');
  check((await s.page.$$('.page-head .btn.primary')).length === 1, 'one main button: Save');
  await edit(s, 'Welcome');
  check(/Everyone serving can read this\. Nothing private here\./.test(await s.page.textContent('#modal')), 'the note box says who can read it');
  await s.page.click('#od-lead [data-v="pos"]'); await s.page.selectOption('#od-pos', 'door'); await s.page.fill('#od-note', 'Only the team reads this note'); await done(s);
  await edit(s, 'Sermon');
  await s.page.fill('#od-ref', 'Luke 15:1-10'); await s.page.click('#od-lead [data-v="who"]'); await s.page.selectOption('#od-who', 'p02'); await done(s);
  await edit(s, 'Song'); await s.page.fill('#od-t', 'Amazing Grace'); await s.page.fill('#od-key', 'G'); await done(s);
  await act(s, 'add'); await s.page.waitForSelector('#modal #od-t');
  await s.page.click('#od-kind [data-v="other"]'); await s.page.fill('#od-t', 'Team huddle'); await s.page.check('#od-team'); await done(s);
  let l = await labels(s);
  check(l[l.length - 1] === 'Team huddle', 'an item added at the end');
  await row(s, 'Team huddle').locator('[data-act="order:up"]').click();
  l = await labels(s);
  check(l[l.length - 2] === 'Team huddle', '…and moved up with the button');
  await s.page.focus('.od-item:nth-child(1) .od-grip'); await s.page.keyboard.press('ArrowDown');
  l = await labels(s);
  check(l[1] === 'Welcome', 'the handle moves it too (arrow keys)');
  await s.page.click('.od-item:nth-child(2) [data-act="order:up"]');
  check(await writes(s) === 0, 'nothing is written while the plan is being put together');
  await act(s, 'save'); await s.settle();
  let x = await svc(s);
  check(x.order.length === 11 && x.order[0].pos === 'door' && !x.orderOk && await writes(s) === 1, 'Save: one write for the whole session, and it is a draft');
  check(x.order.some(i => i.ref === 'Luke 15:1-10' && i.who === 'p02') && x.order.some(i => i.t === 'Team huddle' && i.team === true), 'passage, preacher and the team item are kept');
  const link = await s.page.getAttribute('.od-ref', 'href');
  check(/biblegateway\.com\/passage\/\?search=Luke%2015%3A1-10&version=NIV/.test(link) && await s.page.getAttribute('.od-ref', 'target') === '_blank' && /New International Version/.test(await page(s)), 'the passage is a link that opens in a new tab, with the translation’s name');
  await act(s, 'send'); await s.page.waitForSelector('[data-act="order:sendyes"]');
  check(/17:00 · Evening service/.test(await s.page.textContent('#modal')), 'the confirm names the service');
  await act(s, 'sendyes'); await s.settle();
  x = await svc(s);
  check(x.orderOk && x.orderOk.by === 'p02' && Array.isArray(x.orderLog) && !x.orderLog.length, 'sent to the people serving');
  const sent = await carry(s);
  // Printing: the congregation's sheet has no note and no team item; the run sheet has both
  let sheet = await printed(s, 'print');
  check(/Amazing Grace/.test(sheet) && /Luke 15:1-10/.test(sheet) && !/Only the team|Team huddle|17:05/.test(sheet), 'the congregation sheet: no note, nothing for the team');
  sheet = await printed(s, 'runsheet');
  check(/Only the team reads this note/.test(sheet) && /Team huddle/.test(sheet) && /17:05/.test(sheet), 'the run sheet: times, names and notes');
  await finish(s);

  /* ---------- Tim is on the door that evening ---------- */
  s = await session('tim.jacobs@example.com', JSON.parse(JSON.stringify(sent)));
  await s.go('home'); await s.page.waitForSelector('.od-home');
  t = await s.page.textContent('.od-home');
  check(/You are serving on Sunday at 17:00/.test(t) && /Your part: .*Welcome 17:00/.test(t) && !/This Sunday/.test(t), 'Home says he is serving, and his part');
  await s.page.click('.od-home a[href="#/order/' + ID + '"]'); await s.page.waitForSelector('.od-item.mine');
  t = await s.page.textContent('.od-item.mine');
  check(/Welcome/.test(t) && /Your part/.test(t) && /Only the team reads this note/.test(t) && (await s.page.$$('.od-item.mine')).length === 1, 'his own item is highlighted, and only his');
  check(/Team huddle/.test(await page(s)) && !(await s.page.$('[data-act="order:save"], [data-act="order:add"], [data-act="order:edit"], [data-act="order:send"]')), 'he sees the whole plan and can change nothing');
  await finish(s);

  /* ---------- Anja is not serving ---------- */
  s = await session('anja.botha@example.com', JSON.parse(JSON.stringify(sent)));
  await s.go('home'); await s.page.waitForSelector('.od-home');
  t = await s.page.textContent('.od-home');
  check(/This Sunday/.test(t) && /Luke 15:1-10/.test(t) && /John 3:16/.test(t) && /Amazing Grace/.test(t) && /Preacher: Thandi Mokoena/.test(t), 'Home: This Sunday with time, passage, preacher and songs');
  check(!/Only the team|Team huddle|Count the offering|Please ask everyone/.test(t), '…no note and no team item');
  await s.go('order'); await s.page.waitForSelector('.od-card');
  check(!/Draft|Not planned yet/.test(await page(s)) && (await s.page.$$('.od-card')).length === 2, 'the list shows only what was sent');
  await s.go('order/sv3'); await s.page.waitForSelector('.od-card');
  check(!(await s.page.$('.od-item')) && !/O God, Our Help/.test(await page(s)), 'nothing of a draft, also by its address');
  await s.go('order/' + ID); await s.page.waitForSelector('.od-item');
  t = await page(s);
  check(/Amazing Grace/.test(t) && !/Only the team|Team huddle|Changed since/.test(t) && !(await s.page.$('[data-act="order:runsheet"]')), 'a sent plan’s page for her: no note, no team item, no run sheet');
  await finish(s);

  /* ---------- changes after sending ---------- */
  s = await session('thandi.mokoena@example.com', JSON.parse(JSON.stringify(sent)));
  await s.go('order/' + ID); await s.page.waitForSelector('.od-item');
  check(!(await s.page.$('.page-head .btn.primary')), 'sent and unchanged: no main button');
  await edit(s, 'Sermon'); await s.page.fill('#od-ref', 'Luke 15:11-32'); await done(s);
  await act(s, 'save'); await s.page.waitForSelector('[data-act="order:tell"]');
  check(/The passage for Sermon is now Luke 15:11-32/.test(await s.page.textContent('#modal')), 'Save says in words what changed');
  await act(s, 'tell'); await s.settle();
  x = await svc(s);
  check(x.orderLog.length === 1 && x.orderLog[0].c === 'ref' && x.orderLog[0].by === 'p02' && /The passage for Sermon is now Luke 15:11-32/.test(await s.page.textContent('.od-log')), 'Tell the people serving: it joins Changed since it was sent');
  await edit(s, 'Amazing Grace'); await s.page.fill('#od-key', 'A'); await done(s);
  await act(s, 'save'); await s.page.waitForSelector('[data-act="order:quiet"]'); await act(s, 'quiet'); await s.settle();
  x = await svc(s);
  check(x.orderLog.length === 1 && x.order.some(i => i.key === 'A'), 'Keep quiet saves, and adds nothing');
  const told = await carry(s);
  // Leaving with unsaved changes asks first
  await edit(s, 'Amazing Grace'); await s.page.fill('#od-m', '9'); await done(s);
  await s.page.click('.od-back a'); await s.page.waitForSelector('[data-act="order:leave"]');
  check(await s.page.evaluate(() => location.hash) === '#/order/' + ID, 'leaving with unsaved changes asks first');
  await s.page.click('#modal .dlg-foot [data-act="hub:close"]');
  check(!!(await s.page.$('[data-act="order:save"]')), 'Keep working: the change is still there');
  // A Roster coordinator cancels the service meanwhile: Save puts the plan on the service as it is now
  await s.page.evaluate(id => { const F = window.__fake, k = 'services/' + id; F.docs[k] = Object.assign({}, F.docs[k], { cancelled: true, cancelReason: 'Storm', _at: { seconds: Date.now() / 1000 } }); F.redeliver(); }, ID);
  await s.page.waitForSelector('.note.bad');
  await act(s, 'save'); await s.page.waitForSelector('[data-act="order:quiet"]'); await act(s, 'quiet'); await s.settle();
  x = await svc(s);
  check(x.cancelled === true && x.cancelReason === 'Storm' && x.order.some(i => i.m === 9), 'the cancellation made meanwhile survives Save');
  await edit(s, 'Amazing Grace'); await s.page.fill('#od-m', '7'); await done(s);
  await s.page.click('.od-back a'); await s.page.waitForSelector('[data-act="order:leave"]'); await act(s, 'leave'); await s.page.waitForSelector('.od-card');
  check((await svc(s)).order.some(i => i.m === 9) && !(await svc(s)).order.some(i => i.m === 7), 'Leave without saving: nothing was written');
  await finish(s);

  s = await session('tim.jacobs@example.com', JSON.parse(JSON.stringify(told)));
  await s.go('order/' + ID); await s.page.waitForSelector('.od-log');
  check(/The passage for Sermon is now Luke 15:11-32/.test(await s.page.textContent('.od-log')) && !/key|is now in A/.test(await s.page.textContent('.od-log')), 'the people serving see what was told, and not what was kept quiet');
  await finish(s);

  /* ---------- Set up, the usual order, and a phone in three languages ---------- */
  s = await session('linda.pillay@example.com', JSON.parse(JSON.stringify(sent)));
  await s.go('order/setup'); await s.page.waitForSelector('.od-set');
  await s.page.click('.od-tr[data-key="church"] .od-radio:has(input[value="other"])');
  await s.page.fill('.od-tr[data-key="church"] [data-f="name"]', 'Our Bible'); await act(s, 'setsave');
  check(await s.page.isVisible('#od-err') && !(await s.docsNow())['settings/church'].bible, 'Other needs a code, a name and a link with {passage}');
  await s.page.click('.od-tr[data-key="church"] .od-radio:has(input[value="ESV"])');
  await s.page.click('.od-slot summary >> nth=0');
  const slot = await s.page.getAttribute('.od-slot .od-tr >> nth=0', 'data-key');
  const own = '.od-tr[data-key="' + slot + '"] ';
  await s.page.click(own + '.od-radio:has(input[value="other"])');
  await s.page.fill(own + '[data-f="code"]', 'AFR'); await s.page.fill(own + '[data-f="name"]', 'Ons Bybel'); await s.page.fill(own + '[data-f="link"]', 'https://bible.example.com/?q={passage}');
  await act(s, 'setsave'); await s.settle();
  let set = (await s.docsNow())['settings/church'];
  check(set.bible.code === 'ESV' && set.bibleAt[slot].link === 'https://bible.example.com/?q={passage}', 'the church’s translation, and another for one regular service');
  await s.go('order/' + ID); await s.page.waitForSelector('.od-ref');
  check(/version=ESV/.test(await s.page.getAttribute('.od-ref', 'href')), 'the link follows the choice');
  await menu(s, 'usual'); await s.settle();
  check((await svc(s)).pattern === true && (await svc(s, 'sv2')).pattern === true, 'Use as our usual order marks this one, for its own regular service');

  await s.page.setViewportSize({ width: 390, height: 844 });
  const fits = async what => {
    const w = await s.page.evaluate(() => {
      const m = document.querySelector('#modal .dlg-body');
      return Math.max(document.documentElement.scrollWidth - document.documentElement.clientWidth, m ? m.scrollWidth - m.clientWidth : 0);
    });
    check(w <= 1, 'at 390px, ' + what + ' fits' + (w > 1 ? ' (' + w + 'px too wide)' : ''));
    if (process.env.SHOTS) { await s.page.waitForTimeout(500); await s.page.screenshot({ path: process.env.SHOTS + '/order-' + what.replace(/\W+/g, '-') + '.png', animations: 'disabled' }); }
  };
  for (const lang of ['en', 'xh', 'st']) {
    await s.page.evaluate(v => I18n.set(v), lang);
    await s.go('home'); await s.go('order'); await s.page.waitForSelector('.od-card'); await fits(lang + ' list');
    await s.go('order/' + ID); await s.page.waitForSelector('.od-item'); await fits(lang + ' plan');
    await s.page.click('.od-item:nth-child(1) [data-act="order:edit"]'); await s.page.waitForSelector('#modal #od-t'); await fits(lang + ' item window');
    await s.page.click('#modal .dlg-foot [data-act="hub:close"]');
    await s.go('order/setup'); await s.page.waitForSelector('.od-set'); await fits(lang + ' set up');
    await s.go('home'); await s.page.waitForSelector('.od-home'); await fits(lang + ' Home');
  }
  await s.page.evaluate(() => I18n.set('en'));
  await finish(s);
};
