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
  check((await s.page.$$('.page-head .btn.main')).length === 1 && !!(await row(s, 'dBusy', 'editdate')) && !!(await row(s, 'dBusy', 'cancelsvc')), 'Roster coordinator: the Service dates tab, one main button, change and cancel on each date');
  await s.page.click('[data-act="rosters:adddates"]'); await s.page.click('#sv-n [data-n="4"]');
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
  await s.page.click('#modal [data-act="rosters:placequiet"]');   // Let the people serving know: not this time (its own part is below)
  await press(s, 'dBusy', 'cancelsvc'); await s.page.waitForSelector('#cx-why');
  check(await s.page.isChecked('#cx-tell'), 'Cancel: “Let the people serving know” starts ticked');
  await s.page.fill('#cx-why', 'Hall closed'); await s.page.click('[data-act="rosters:cancelsave"]'); await s.settle(); docs = await s.docsNow();
  check(docs['services/dBusy'].cancelled === true && notes(docs, 'cancelled').length === 1 && /Cancelled/.test(await s.page.textContent('.date-row[data-s="dBusy"]')), '…the date shows Cancelled and the person serving is told');
  await press(s, 'dBusy', 'cancelsvc'); await s.page.waitForSelector('[data-act="rosters:cancelsave"][data-back="1"]');
  await s.page.click('[data-act="rosters:cancelsave"]'); await s.settle(); docs = await s.docsNow();
  check(docs['services/dBusy'].cancelled === undefined, '…and it can be put back');
  await s.page.click('#modal [data-act="rosters:placequiet"]');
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
  check((await s.text()).includes('changed and cancelled under Rosters → Dates.'), 'Settings says where the dates are now: Rosters → Dates');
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

  /* ---------- a new time or venue: “Let the people serving know” (step service-change-tell) ---------- */
  {
    const P = n => '#modal .pc-' + n, box = () => s.page.textContent('#modal'), shut = () => s.page.waitForSelector('#modal .dialog', { state: 'detached' });
    const put = (d, id, pid, more) => { d['assignments/' + id] = Object.assign({ serviceId: 'dBusy', positionId: 'door', personId: pid, status: 'pending', source: 'manual', state: 'published', teamId: 'welcome', periodId: '2031-01', updatedAt: '2026-01-01 10:00' }, more); };
    const crew = d => {
      d['rosterConfig/main'] = { draftsOn: true }; d['rosterPeriods/2031-01'] = { id: '2031-01', state: 'published', teams: {} }; d['rosterPeriods/2031-02'] = { id: '2031-02', state: 'draft', teams: {} };
      delete d['assignments/aSam']; put(d, 'aSam', 'p19', { status: 'accepted' }); put(d, 'aSam2', 'p19', { positionId: 'tea' }); put(d, 'aKavi', 'p20'); put(d, 'aNo', 'p14', { status: 'declined' }); put(d, 'aDraft', 'p15', { state: 'draft' });
      put(d, 'aOut', 'p21'); delete d['roles/thabo.nkosi@example.com']; d['people/p21'].email = ''; d['people/p21'].appRole = 'none';
      put(d, 'aLate', 'p25', { askedAt: 9999999999999 });   // put on after publishing, and not asked yet
      d['services/dDraft'] = { date: '2031-02-02', time: '09:30', name: 'Morning service' }; put(d, 'aFeb', 'p19', { serviceId: 'dDraft', state: 'draft', periodId: '2031-02' });
    };
    const change = async (id, time, venue) => { await open(s); await press(s, id, 'editdate'); const hint = await s.page.textContent('#modal .hint'); if (time) await s.page.fill('#ed-time', time); if (venue !== undefined) await s.page.fill('#ed-venue', venue); await s.page.click('[data-act="rosters:savedate"]'); await s.settle(); return hint; };
    const noWindow = async () => { await s.page.waitForTimeout(150); return !(await s.page.$('#modal .dialog')); };
    s = await session('sipho.dlamini@example.com', seed(crew)); await s.page.setViewportSize({ width: 390, height: 844 });
    const hint = await change('dBusy', '10:15', 'School hall'); await s.page.waitForSelector(P('who'));
    let words = await box(); docs = await s.docsNow();
    check(/After you save, you can let the people serving know/.test(hint) && docs['services/dBusy'].time === '10:15' && !notes(docs, 'back').length, 'a new time and venue: saved, and nobody has been sent anything');
    check(/Saved\. Nobody has been told yet/.test(words) && /2 people get this message/.test(words) && /Kavi Govender, Sam Peters/.test(words) && !/Tim Jacobs|Clare|Faith/.test(words), '…a window says who would be told: not who said no, is only on a draft or has not been asked yet');
    check(/tell them yourself: Thabo Nkosi/.test(words), '…and who can’t open the app, by name');
    check(/Time: 10:15 \(it was 09:30\)/.test(words) && /Venue: School hall \(it was the church\)/.test(words) && /your answer stays/.test(words) && /I can’t make it/.test(words), '…with the exact words, the new and the old time and venue');
    if (process.env.SHOTS) await s.page.screenshot({ path: process.env.SHOTS + '/tell-window.png' });
    check(await s.page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1 && [...document.querySelectorAll('#modal .dlg-foot .btn')].every(b => b.getBoundingClientRect().right <= innerWidth)), '…and it fits a phone');
    await s.page.click('#modal [data-act="rosters:placequiet"]'); await shut(); docs = await s.docsNow();
    check(/Nobody was told/.test(await s.page.textContent('#toast')) && !notes(docs, 'back').length, '“Don’t tell them”: one tap, it says that nobody was told, and nobody was');
    await change('dBusy', '10:45'); await s.page.waitForSelector(P('who')); words = await box();
    check(/Time: 10:45 \(it was 09:30\)/.test(words) && /School hall \(it was the church\)/.test(words), 'changed again before anyone was told: the words say the time they know, not the one in between');
    await s.page.click('#modal [data-act="rosters:placetell"]'); await shut(); await s.settle(); await s.page.waitForTimeout(200); docs = await s.docsNow();
    let sent = notes(docs, 'back');
    check(sent.length === 2 && sent.map(m => m.to.join()).sort().join() === 'p19,p20' && sent.every(m => m.fromId === 'p05' && /10:45 \(it was 09:30\)/.test(m.body)), 'Let the people serving know: one message each, to them only');
    check(/2 people told/.test(await s.page.textContent('#toast')) && docs['assignments/aSam'].status === 'accepted' && docs['assignments/aKavi'].status === 'pending', '…the answers they gave stay');
    await s.page.waitForTimeout(3200);
    check(await s.page.evaluate(() => { const b = document.getElementById('undo-bar'); return !b || b.hidden || !b.querySelector('[data-undo]'); }), '…and no Undo once they were told (they would have the wrong time)');
    const after = JSON.parse(JSON.stringify(docs));
    await change('dBusy', '11:00'); await s.page.waitForSelector(P('who'));
    check(/Time: 11:00 \(it was 10:45\)/.test(await box()) && !/Venue:/.test(await box()), 'the next change says what they were told last, and only what changed');
    await s.page.click('#modal [data-act="hub:close"]'); await change('dBusy', '10:45');
    check(await noWindow() && !(await s.docsNow())['services/dBusy'].known, 'put back to what they know: nothing to tell');
    await change('dBusy', '10:45'); check(await noWindow(), 'saved without a change: no window');
    check(!/let the people serving know/i.test(await change('dEmpty', '10:00')) && await noWindow(), 'nobody is serving: no window');
    check(!/let the people serving know/i.test(await change('dDraft', '10:00')) && await noWindow() && !(await s.docsNow())['services/dDraft'].known, 'a month that is still a draft: nobody is told about it');
    // Cancelled: nobody is told its new time; they are once it is put back on
    await press(s, 'dBusy', 'cancelsvc'); await s.page.waitForSelector('#cx-why'); await s.page.click('[data-act="rosters:cancelsave"]'); await s.settle();
    await change('dBusy', '12:00'); check(await noWindow(), 'a cancelled service: no window');
    await press(s, 'dBusy', 'cancelsvc'); await s.page.click('[data-act="rosters:cancelsave"]'); await s.page.waitForSelector(P('who'));
    check(/Nobody has been told about the new time or venue yet/.test(await box()) && /Time: 12:00 \(it was 10:45\)/.test(await box()), '…put back on with another time than they know: the window comes then');
    // An answer given since the last change: what that person knows can't be known
    await s.page.evaluate(() => { Hub.closeModal(); const F = window.__fake, k = 'assignments/aKavi'; F.docs[k] = Object.assign({}, F.docs[k], { status: 'accepted', updatedAt: '2099-01-01 10:00', _at: { seconds: Date.now() / 1000 } }); F.redeliver(); });
    await s.settle(); await change('dBusy', '12:30'); await s.page.waitForSelector(P('who')); words = await box();
    check((await s.page.$$(P('who'))).length === 2 && /Sam Peters/.test(words) && /12:30 \(it was 10:45\)/.test(words) && /Time: 12:30(?! \()/.test(words), 'someone who may have seen the time in between gets only the new time, shown apart');
    // The database refuses one of them: said, and only that person is offered again
    await s.page.evaluate(() => { window.__note = Store.noteOnce; Store.noteOnce = (m, t) => m.to[0] === 'p20' ? Promise.resolve(false) : window.__note(m, t); });
    await s.page.click('#modal [data-act="rosters:placetell"]'); await s.page.waitForSelector(P('failed')); words = await box();
    check(/could not be sent/.test(words) && /Kavi Govender/.test(words) && !/Sam Peters/.test(words), 'a message that could not be sent: said so, and only that person is offered again');
    await s.page.evaluate(() => { Store.noteOnce = window.__note; }); await s.page.click('#modal [data-act="rosters:placetell"]'); await shut(); await s.settle(); await s.page.waitForTimeout(150);
    docs = await s.docsNow(); check(notes(docs, 'back').filter(m => m.to[0] === 'p20' && /12:30/.test(m.body)).length === 1 && notes(docs, 'back').filter(m => m.to[0] === 'p19' && /12:30/.test(m.body)).length === 1, '…and nobody gets it twice');
    await finish(s);

    // The one it was sent to: in their own language, with the way to say they can't
    s = await session('sam.peters@example.com', after); await s.page.setViewportSize({ width: 390, height: 844 });
    await s.page.evaluate(() => I18n.set('af')); await s.go('messages'); await s.page.waitForSelector('.msg-body'); words = await s.text();
    check(/Tyd: 10:45 \(dit was 09:30\)/.test(words) && /Plek: School hall \(dit was die kerk\)/.test(words) && !/back on|weer aan/.test(words), 'the person serving reads it in their own language, and not that the service is back on');
    check((await s.page.$$('.msg-turns [data-act="rosters:reply"][data-id="aSam"][data-s="declined"], .msg-turns [data-act="rosters:canttell"][data-id="aSam"]')).length === 1 && !!(await s.page.$('.msg-turns [data-id="aSam2"][data-s="accepted"]')), '…with “I can’t make it” there, and Yes where they haven’t answered');
    if (process.env.SHOTS) await s.page.screenshot({ path: process.env.SHOTS + '/tell-read-af.png', fullPage: true });
    await s.go('me/serve'); await s.page.waitForSelector('.me-turn[data-turn="aSam"]'); words = await s.page.textContent('.me-turn[data-turn="aSam"]');
    check(/10:45 · School hall/.test(words) && !/09:30/.test(words), 'Me → Serving shows the time and venue it has now, not the usual ones of that service: ' + words.slice(0, 90));
    await finish(s);

    // A Pastor, and the church secretary on Basic access: as for a cancelled service
    for (const [who, email, more] of [['a Pastor', 'thandi.mokoena@example.com', d => { d['settings/church'].pastorCan = []; d['settings/church'].seniorPastorId = ''; }], ['the church secretary', 'faith.adams@example.com', d => { d['settings/church'].rosterExtra = ['p25']; delete d['assignments/aLate']; }]]) {
      s = await session(email, seed(d => { crew(d); more(d); }));
      await change('dBusy', '10:15'); await s.page.waitForSelector(P('who')); await s.page.click('#modal [data-act="rosters:placetell"]'); await shut(); await s.settle(); await s.page.waitForTimeout(150);
      docs = await s.docsNow(); sent = notes(docs, 'back').map(m => m.to.join()).sort().join();
      check(/^p19,p20(,p21)?$/.test(sent) && notes(docs, 'back').every(m => m.turns.length === 1), who + ' can let them know too');
      await finish(s);
    }
    s = await session('tim.jacobs@example.com', seed(d => { crew(d); d['settings/church'].rosterExtra = ['p14']; d['settings/church'].crewView = false; }));
    check(/can’t see who is serving/.test(await change('dBusy', '10:15')) && await noWindow(), 'the secretary who can’t see who is serving: the window says to ask the church office, and none is offered');
    await finish(s);
    s = await session('sipho.dlamini@example.com', seed(d => { crew(d); d['settings/church'].modules = Object.assign({}, d['settings/church'].modules, { messages: false }); }));
    check(/Nobody is sent a message, so please tell/.test(await change('dBusy', '10:15')) && await noWindow(), 'Messages is switched off: the window says to tell them, as before');
    await finish(s);
  }

  /* ---------- a quarter's roster, on 12 December: add dates to its end (step dates-to-roster-end) ---------- */
  const quarter = d => {
    d['settings/church'].serviceSlots = [{ id: '10:00', label: '10am', day: 0, time: '10:00', venue: '' }];
    d['rosterConfig/main'] = { draftsOn: true, rosterEvery: 'quarter' };
    ['2027-01', '2027-02', '2027-03'].forEach(m => { d['rosterPeriods/' + m] = { id: m, state: 'draft', teams: {} }; });
    delete d['services/dBusy']; delete d['services/dEmpty']; delete d['assignments/aSam'];
    ['2026-12-13', '2026-12-20', '2026-12-27', '2027-01-03', '2027-01-10'].forEach((date, i) => { d['services/q' + i] = { date, time: '10:00', slot: '10:00', name: '10am service' }; });
  };
  s = await session('sipho.dlamini@example.com', seed(quarter), { date: '2026-12-12T10:00:00+02:00' });
  await s.page.setViewportSize({ width: 390, height: 844 });
  const line = () => s.page.$eval('.ro-sum [data-line="nodates"]', e => e.textContent).catch(() => '');
  await s.go('rosters'); await s.page.waitForSelector('.ro-sum');
  check(/No services yet after Sun 10 Jan/.test(await line()), 'Rosters: the summary says there are no services yet after 10 January');
  await s.page.click('.ro-sum [data-line="nodates"] [data-act="rosters:adddates"]'); await s.page.waitForSelector('#sv-n');
  const chips = () => s.page.$$eval('#sv-n .pchip', els => els.map(e => e.textContent + (e.getAttribute('aria-pressed') === 'true' ? ' *' : '')).join('|'));
  const will = () => s.page.textContent('#sv-will');
  check(await chips() === '4 weeks|8 weeks|13 weeks|To the end of March 2027 *' && !(await s.page.$('select#sv-n')), 'For the next: chips, and To the end of March 2027 already chosen');
  check(await will() === 'Adds 11 Sunday 10am services, from Sun 17 Jan 2027 to Sun 28 Mar 2027.', '…with a line saying what will be added');
  await s.page.click('#sv-n [data-n="4"]');
  check(await will() === 'Every date is already there.' && /4 weeks \*/.test(await chips()), '…4 weeks: every date is already there');
  await s.page.click('#sv-n [data-n="end"]');
  if (process.env.SHOTS) await s.page.screenshot({ path: process.env.SHOTS + '/dates-to-end.png' });
  await s.page.click('#modal [data-act="rosters:addsvc"]'); await s.settle(); docs = await s.docsNow();
  const dates = () => added(docs, x => x.slot === '10:00').map(x => x.date).sort();
  const sundays = []; for (let t = Date.UTC(2026, 11, 13); t <= Date.UTC(2027, 2, 28); t += 7 * 864e5) sundays.push(new Date(t).toISOString().slice(0, 10));
  check(dates().join() === sundays.join(), '…the 10am service is on every Sunday to 28 March, once each');
  check(!(await line()), '…and the summary line is gone');
  await open(s); await s.page.click('[data-act="rosters:adddates"]');
  check(await will() === 'Every date is already there.', 'a second go says every date is already there');
  await s.page.click('#modal [data-act="rosters:addsvc"]'); await s.settle(); docs = await s.docsNow();
  check(dates().length === sundays.length, '…and adds none');
  await finish(s);

  /* ---------- nobody else ---------- */
  for (const [who, email, more] of [['a volunteer', 'tim.jacobs@example.com'], ['an attendee listed in Settings', 'jason.naidoo@example.com', d => { d['settings/church'].rosterExtra = ['p10']; }]]) {
    s = await session(email, seed(more));
    await s.go('rosters/dates'); await s.page.waitForTimeout(300);
    check(!(await s.page.$('[data-act="rosters:adddates"]')) && !(await s.page.$('a[href="#/rosters/dates"]')), who + ' gets no Service dates');
    await finish(s);
  }
};
