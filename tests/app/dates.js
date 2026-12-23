/* Church & Trellis – browser test, part: Rosters → Service dates. Who sees the tab (Hub.can('rosters.dates')), adding, changing,
 * cancelling and removing a date. Who may write is tested in tests/rules-rostering.mjs.
 * One part of tests/app.test.js: node tests/app.test.js (or PARTS=dates). */
'use strict';
module.exports = async function (ctx) {
  const { check, finish, seedDocs, session } = ctx;
  console.log('Service dates:');
  // Two services of our own: one with people on it (sam.peters can open the app), one with nobody
  const seed = more => {
    const d = seedDocs();
    Object.keys(d).filter(k => /^(services|assignments)\//.test(k)).forEach(k => delete d[k]);
    d['services/dBusy'] = { date: '2031-01-05', time: '09:30', name: 'Morning service' };
    d['services/dEmpty'] = { date: '2031-01-12', time: '09:30', name: 'Morning service' };
    d['assignments/aSam'] = { serviceId: 'dBusy', positionId: 'door', personId: 'p19', status: 'accepted', source: 'manual' };
    if (more) more(d);
    return d;
  };
  const row = (s, id, act) => s.page.$('.date-row[data-s="' + id + '"] [data-act="rosters:' + act + '"]');
  const press = (s, id, act) => s.page.click('.date-row[data-s="' + id + '"] [data-act="rosters:' + act + '"]');
  const open = async s => { await s.go('rosters/dates'); await s.page.waitForSelector('[data-act="rosters:adddates"]'); };
  const notes = (docs, kind) => Object.keys(docs).filter(k => k.startsWith('messages/') && docs[k].roster === kind).map(k => docs[k]);
  const added = (docs, test) => Object.keys(docs).filter(k => k.startsWith('services/') && test(docs[k])).map(k => docs[k]);

  /* ---------- a Roster coordinator: add, change, cancel, put back ---------- */
  let s = await session('sipho.dlamini@example.com', seed()), docs;
  await s.go('rosters'); await s.page.waitForSelector('nav.seg a[href="#/rosters/dates"]');
  await open(s);
  check((await s.page.$$('.page-head .btn.primary')).length === 1 && !!(await row(s, 'dBusy', 'editdate')) && !!(await row(s, 'dBusy', 'cancelsvc')), 'Roster coordinator: the Service dates tab, one main button, change and cancel on each date');
  await s.page.click('[data-act="rosters:adddates"]'); await s.page.selectOption('#sv-n', '4');
  const slot = await s.page.$eval('#sv-slot', e => e.value);
  await s.page.click('#modal [data-act="rosters:addsvc"]'); await s.settle(); docs = await s.docsNow();
  check(added(docs, x => x.slot === slot).length === 4, 'Every week: four weekly services are added');
  await s.page.click('[data-act="rosters:adddates"]'); await s.page.click('#modal [data-k="special"]'); await s.page.type('#sp-name', 'Good Friday');
  check(!!(await s.page.inputValue('#sp-date')), 'choosing Good Friday fills in its date');
  await s.page.fill('#sp-time', '07:15'); await s.page.click('#modal [data-act="rosters:addspecial"]'); await s.settle(); docs = await s.docsNow();
  check(added(docs, x => x.special && x.name === 'Good Friday' && x.time === '07:15').length === 1, 'a special service is added');
  await open(s); await press(s, 'dBusy', 'editdate'); await s.page.fill('#ed-time', '10:15'); await s.page.fill('#ed-venue', 'School hall');
  await s.page.click('[data-act="rosters:savedate"]'); await s.settle(); docs = await s.docsNow();
  const x = docs['services/dBusy'];
  check(x.time === '10:15' && x.venue === 'School hall' && x.slot === '09:30' && x.date === '2031-01-05' && !!docs['assignments/aSam'] && !notes(docs, 'cancelled').length,
    'Change time or venue: that date only, still the same service, people stay on it');
  await press(s, 'dBusy', 'cancelsvc'); await s.page.waitForSelector('#cx-why');
  check(await s.page.isChecked('#cx-tell'), 'Cancel: “Let the people serving know” starts ticked');
  await s.page.fill('#cx-why', 'Hall closed'); await s.page.click('[data-act="rosters:cancelsave"]'); await s.settle(); docs = await s.docsNow();
  check(docs['services/dBusy'].cancelled === true && notes(docs, 'cancelled').length === 1 && /Cancelled/.test(await s.page.textContent('.date-row[data-s="dBusy"]')), '…the date shows Cancelled and the person serving is told');
  await press(s, 'dBusy', 'cancelsvc'); await s.page.waitForSelector('[data-act="rosters:cancelsave"][data-back="1"]');
  await s.page.click('[data-act="rosters:cancelsave"]'); await s.settle(); docs = await s.docsNow();
  check(docs['services/dBusy'].cancelled === undefined, '…and it can be put back');
  await s.page.setViewportSize({ width: 390, height: 800 }); await open(s); await s.page.waitForTimeout(200);
  const wide = await s.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check(wide <= 1, 'Service dates fits a phone (390px) without sideways scrolling');
  if (process.env.SHOTS) await s.page.screenshot({ path: process.env.SHOTS + '/dates-phone.png' });
  await press(s, 'dBusy', 'editdate'); if (process.env.SHOTS) await s.page.screenshot({ path: process.env.SHOTS + '/dates-edit.png' });
  await s.page.click('#modal [data-act="hub:close"]'); await s.page.click('[data-act="rosters:adddates"]'); if (process.env.SHOTS) await s.page.screenshot({ path: process.env.SHOTS + '/dates-add.png' });
  await finish(s);

  /* ---------- an Administrator: Settings keeps only the regular times ---------- */
  s = await session('linda.pillay@example.com', seed(d => { d['rosterConfig/main'] = { draftsOn: true }; d['assignments/aSam'].state = 'published'; d['skills/p14_door'] = { personId: 'p14', positionId: 'door', frequency: 'monthly', times: [] }; d['assignments/aDraft'] = { serviceId: 'dBusy', positionId: 'door', personId: 'p14', status: 'pending', state: 'draft', teamId: 'welcome', periodId: '2031-01' }; }));
  await s.go('settings/services'); await s.page.waitForSelector('#st-dates');
  check(!!(await s.page.$('#sl-time')) && !(await s.page.$('#sv-slot')) && !(await s.page.$('#sp-name')), 'Settings → Church Services keeps the regular times; the dates have moved');
  await s.page.click('#st-dates a'); await s.page.waitForSelector('.date-row');
  await press(s, 'dBusy', 'delsvc'); await s.page.waitForSelector('[data-act="rosters:delsvcgo"]'); await s.page.click('[data-act="rosters:delsvcgo"]'); await s.settle(); docs = await s.docsNow();
  check(!docs['services/dBusy'] && !docs['assignments/aSam'] && !docs['assignments/aDraft'], 'an Administrator can remove a date, with its roster, drafts too');
  await finish(s);

  /* ---------- a Pastor without the rosters tick ---------- */
  s = await session('thandi.mokoena@example.com', seed(d => { d['settings/church'].pastorCan = []; d['settings/church'].seniorPastorId = ''; }));
  await s.go('rosters'); await s.page.waitForSelector('.date-row');
  check(!(await s.page.$('nav.seg a[href="#/rosters/teams"]')) && !(await s.page.$('#sv-stopper')), 'a Pastor: Rosters opens on Service dates, without the planners’ tabs');
  check(!(await row(s, 'dBusy', 'delsvc')) && !(await row(s, 'dEmpty', 'delsvc')) && !!(await row(s, 'dEmpty', 'cancelsvc')), '…is offered no Remove, even for a date nobody is serving at: they cancel');
  await s.page.evaluate(() => Store.put('services', { date: '2031-02-02', time: '09:30', name: 'Extra' }, 'x')); await s.page.waitForTimeout(150);
  check(await s.page.evaluate(() => { const b = document.getElementById('undo-bar'); return !b || b.hidden; }), '…and no Undo for a date they add (that would delete it)');
  await press(s, 'dBusy', 'cancelsvc'); await s.page.waitForSelector('#cx-tell');
  await s.page.click('[data-act="rosters:cancelsave"]'); await s.settle(); docs = await s.docsNow();
  check(docs['services/dBusy'].cancelled === true && notes(docs, 'cancelled').length === 1, '…and can cancel and tell the people serving');
  await finish(s);

  /* ---------- the church secretary on Basic access, with “Who’s serving with you” off ---------- */
  s = await session('tim.jacobs@example.com', seed(d => { d['settings/church'].rosterExtra = ['p14']; d['settings/church'].crewView = false; }));
  await open(s);
  check(!(await row(s, 'dBusy', 'delsvc')) && !(await row(s, 'dEmpty', 'delsvc')), 'the secretary who can’t see who is serving is offered no Remove');
  await press(s, 'dBusy', 'cancelsvc'); await s.page.waitForSelector('#cx-why');
  check(!(await s.page.$('#cx-tell')) && !!(await s.page.$('#cx-nobody')), '…and the cancel window says why no message can be sent');
  await s.page.click('[data-act="rosters:cancelsave"]'); await s.settle(); docs = await s.docsNow();
  check(docs['services/dBusy'].cancelled === true, '…cancelling still works');
  await finish(s);

  /* ---------- nobody else ---------- */
  for (const [who, email, more] of [['a volunteer', 'tim.jacobs@example.com'], ['an attendee listed in Settings', 'jason.naidoo@example.com', d => { d['settings/church'].rosterExtra = ['p10']; }]]) {
    s = await session(email, seed(more));
    await s.go('rosters/dates'); await s.page.waitForTimeout(300);
    check(!(await s.page.$('[data-act="rosters:adddates"]')) && !(await s.page.$('a[href="#/rosters/dates"]')), who + ' gets no Service dates');
    await finish(s);
  }
};
