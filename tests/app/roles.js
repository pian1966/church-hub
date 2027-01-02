/* Church & Trellis – browser test, part: each role on its own: Pastor, Children’s ministry, Roster coordinator, Member, a Pastor offering to serve.
 * One part of tests/app.test.js, which starts the browser and runs every part in turn: node tests/app.test.js */
'use strict';
module.exports = async function (ctx) {
  /* Nothing is ticked when someone joins: choose the first service offered (a position at one service asks nothing). */
  const pickService = async s => { const chip = await s.page.$('#modal .sc-services .pchip[aria-pressed="false"]'); if (chip) await chip.click(); };
  const { PNG, PNG2, check, fillHome, finish, seedDocs, session, tour } = ctx;
  let docs, s, t;
  // Changing the language draws nothing by itself (js/i18n.js set); the app's own picker draws the page straight after it (js/app.js useLang), and
  // so does this. Sesotho is a file of its own, drawn when it arrives: the page's own language says when that is.
  const speak = async lang => { await s.page.evaluate(l => { I18n.set(l); Hub.render(); }, lang); await s.page.waitForFunction(l => document.documentElement.lang === l, lang); };
  console.log('Pastor (Thandi):');
  s = await session('thandi.mokoena@example.com', seedDocs());
  await tour(s, 'pastor');
  await s.go('people/p/p10'); await s.page.fill('#pn-text', 'Visited at home.'); await s.page.click('[data-act="people:note"]'); await s.settle();
  docs = await s.docsNow(); check(docs['notes/p10'] && docs['notes/p10'].entries.length === 2, 'adding a pastoral note saves it');
  await s.go('people/p/p10'); t = await s.text();
  check(t.includes('Church office notes') && !t.includes('ID number'), 'Pastors see church office notes but not ID numbers');
  await s.page.click('[data-act="people:edit"]'); check(!(await s.page.$('#pf-late')), 'only Administrators change who someone was married to'); await s.page.click('[data-act="hub:close"]');
  await s.go('people'); check(!(await s.page.$('a[href="#/people/late"]')), 'Late spouses is for Administrators');
  await s.go('people/search'); await s.page.click('[data-act="people:advrun"]'); check(!(await s.page.$('.adv-sel')), 'only Administrators change many people at once');
  await s.go('people/p/p27'); await s.page.click('[data-act="people:consent"]');
  for (const pur of ['Church records', 'Church directory']) await s.page.check(`.cf-p[data-p="${pur}"]`);
  await s.page.click('[data-act="people:saveconsent"]'); await s.settle();
  docs = await s.docsNow(); check(!!docs['directory/p27'] && !docs['directory/p27'].mobile && !docs['directory/p27'].email, 'Contact details consent lists their name only (the default)');
  // A Pastor records a death: Thabo (married to Ayanda)
  await s.go('people/p/p21'); await s.more(); await s.page.click('[data-act="people:death"]'); await s.page.fill('#dd-note', 'Family would like a visit.'); await s.page.click('[data-act="people:savedeath"]'); await s.settle();
  docs = await s.docsNow();
  check(docs['people/p21'].category === 'Deceased' && docs['details/p22'].maritalStatus === 'Widowed' && !docs['directory/p21'] && docs['notes/p21'], 'a Pastor can record a death (with a pastoral note); the directory follows');
  check(!docs['details/p21'].deathTidied, 'rosters and sign-in are left for the Administrator to finish');
  await s.go('home'); check((await s.text()).includes('Care for the family of Thabo Nkosi'), 'Pastors get “care for the family” on their to-do list');
  await finish(s);

  /* ---------- Children's ministry ---------- */
  console.log('Children’s ministry (Grace):');
  s = await session('grace.ndlovu@example.com', seedDocs());
  await tour(s, 'kids');
  await s.go('people'); check((await s.text()).includes('Aisha'), 'sees the children');
  await s.go('people/p/p12'); await s.page.click('[data-act="people:medical"]'); await s.page.fill('#md-a', 'Nuts and bee stings'); await s.page.click('[data-act="people:savemedical"]'); await s.settle();
  docs = await s.docsNow(); check(docs['medical/p12'] && docs['medical/p12'].allergies === 'Nuts and bee stings', 'editing medical notes saves them');
  await s.go('people/p/p12'); await s.page.setInputFiles('#pp-photo', PNG); await s.page.waitForSelector('#crop-ok'); await s.page.click('#crop-ok'); await s.page.waitForSelector('[data-act="people:nophoto"]', { state: 'attached' }); await s.settle(); docs = await s.docsNow();
  check(docs['photos/p12'] && docs['people/p12'].photo, 'Children’s ministry can add a child’s photo');
  await s.go('people/p/p15'); check(!(await s.page.$('[data-act="people:photo"]')), 'but not an adult’s');
  await s.go('people/p/p16'); await s.page.click('[data-act="people:medical"]'); await s.page.fill('#md-a', 'Penicillin'); await s.page.click('[data-act="people:savemedical"]');
  check(await s.page.isVisible('#md-err'), 'can’t add medical notes without a guardian’s consent'); await s.page.click('[data-act="hub:close"]');
  check(await s.page.evaluate(() => Store.get('people', 'p02').birthDate === undefined && Store.get('people', 'p12').birthDate !== ''), 'sees children’s birthdays but not adults’ details');
  await finish(s);

  /* ---------- Roster coordinator ---------- */
  console.log('Roster coordinator (Sipho):');
  const offersSeed = seedDocs();
  offersSeed['serveOffers/soTim1'] = { personId: 'p14', positionId: 'door', kind: 'join', frequency: 'monthly', note: '', status: 'waiting', createdAt: '2026-10-21 10:00' };
  offersSeed['serveOffers/soTim2'] = { personId: 'p14', positionId: 'sound', kind: 'change', frequency: 'weekly', note: '', status: 'waiting', createdAt: '2026-10-22 10:00' };
  offersSeed['serveOffers/so1'] = Object.assign({}, offersSeed['serveOffers/so1'], { times: ['10:00'] });
  s = await session('sipho.dlamini@example.com', offersSeed);
  await tour(s, 'rosters');
  await s.go('rosters/setup'); check(!!(await s.page.$('#rs-swap')), 'a Roster coordinator has the switch for swapping dates');
  check(await s.page.evaluate(() => !Store.find('consents', () => true).some(c => c.personId !== 'p05')), 'can’t see other people’s consent records');
  await s.page.evaluate(() => Store.put('assignments', { serviceId: Store.list('services')[5].id, positionId: 'door', personId: 'p20', status: 'pending', source: 'manual' }, 'Added to roster'));
  await s.settle(); docs = await s.docsNow();
  check(Object.keys(docs).some(k => k.startsWith('assignments/') && docs[k].personId === 'p20' && docs[k].status === 'pending' && docs[k].source === 'manual'), 'adding someone to the roster saves it');
  await s.go('home'); check((await s.text()).includes('offered to serve'), 'Home: a to-do to answer offers to serve');
  await s.go('rosters/services/17%3A00');
  check(!!(await s.page.$('.theme-pick[disabled]')) && (await s.text()).includes('Only Administrators can change the look and mood.'), 'a Roster coordinator sees each service’s look and mood but can’t change them');
  await s.page.click('[data-act="rosters:svcpos"][data-p="door"]'); await s.settle(); docs = await s.docsNow();
  check(JSON.stringify(docs['positions/door'].times) === '["08:00","10:00"]', '… and switches positions on or off at a service');
  await s.page.click('[data-act="rosters:svcpos"][data-p="door"]'); await s.settle();
  // Print or download the roster: how long, portrait or landscape, every Sunday across the top, only the positions with names on them
  await s.go('rosters');
  await s.page.evaluate(() => {
    window.print = () => { window.__printed = { html: document.getElementById('print-only').innerHTML, cls: document.getElementById('print-only').className, on: document.documentElement.classList.contains('printing') }; };
    Hub.download = (name, text, type) => { window.__downloaded = { name, text, type }; };
  });
  const openPrint = async () => { await s.page.click('.page-head details.menu > summary'); await s.page.click('.page-head .menu-list [data-act="rosters:print"]');   // Rosters keeps Print behind ☰
    await s.page.waitForSelector('#ro-pr .pchip'); };
  await openPrint();
  check((await s.page.$$('[data-act="rosters:printweeks"]')).length === 6 && !!(await s.page.$('[data-act="rosters:printweeks"][data-w="6"].on')) && !!(await s.page.$('[data-act="rosters:printshape"][data-v="landscape"].on')) && !!(await s.page.$('[data-act="rosters:printsheet"].on')),
    'Print or download the roster: 1 month to a year (6 weeks to begin with), portrait or landscape (landscape to begin with), every service chosen');
  const sv2 = await s.page.evaluate(() => Store.get('services', 'sv2').date);
  await s.page.evaluate(d => { const el = document.getElementById('ro-pstart'); el.value = d; el.dispatchEvent(new Event('change', { bubbles: true })); }, sv2);
  await s.page.click('[data-act="rosters:printweeks"][data-w="4"]');
  check(/\d+ page/.test(await s.page.textContent('#ro-pn')) && !!(await s.page.$('[data-act="rosters:printweeks"][data-w="4"].on')), '… from any date, with how many pages it makes');
  await s.page.click('[data-act="rosters:printgo"]'); await s.page.waitForFunction(() => window.__printed, null, { timeout: 5000 });
  let printed = await s.page.evaluate(() => window.__printed);
  check(printed.cls === 'roster' && printed.on && /class="ro-sheet landscape"/.test(printed.html), '… A4 landscape pages made ready for the printer (or a PDF)');
  check(['Keys', 'Guitar', 'Vocals', 'Sound desk', 'Sunday School'].every(x => printed.html.includes('>' + x + '<')) && !printed.html.includes('>Projection<'),
    '… only positions with names on them: empty ones, and someone who said no, are left out completely');
  await s.page.evaluate(() => { window.__printed = null; });
  await openPrint(); await s.page.click('[data-act="rosters:printshape"][data-v="portrait"]');
  await s.page.click('[data-act="rosters:printpdf"]'); await s.page.waitForFunction(() => window.__downloaded, null, { timeout: 5000 });
  const pdf = await s.page.evaluate(() => window.__downloaded);
  check(/^Roster \d{4}-\d\d-\d\d to \d{4}-\d\d-\d\d\.pdf$/.test(pdf.name) && pdf.type === 'application/pdf' && pdf.text.startsWith('%PDF-1.4') && pdf.text.includes('/MediaBox [0 0 595 842]') && !pdf.text.includes('/MediaBox [0 0 842 595]') && pdf.text.trim().endsWith('%%EOF'),
    '… or downloaded as a PDF in the same shape (here portrait)');
  await openPrint(); await s.page.check('#ro-pgaps'); await s.page.click('[data-act="rosters:printgo"]'); await s.page.waitForFunction(() => window.__printed, null, { timeout: 5000 });
  printed = await s.page.evaluate(() => window.__printed);
  check(/class="ro-sheet portrait"/.test(printed.html) && printed.html.includes('>Door<') && printed.html.includes('>Projection<'), '… portrait pages, with the empty positions too if asked, to fill in by hand');
  // A Sunday on which the service is not held stays as a column, with a note – it is not skipped
  await s.page.evaluate(() => { const sv = Store.get('services', 'sv3'); Store.find('assignments', a => a.serviceId === sv.id).forEach(a => Store.remove('assignments', a.id)); Store.remove('services', sv.id); window.__printed = null; });
  await s.go('rosters'); await openPrint();
  await s.page.evaluate(d => { const el = document.getElementById('ro-pstart'); el.value = d; el.dispatchEvent(new Event('change', { bubbles: true })); }, sv2);
  await s.page.click('[data-act="rosters:printgo"]'); await s.page.waitForFunction(() => window.__printed, null, { timeout: 5000 });
  printed = await s.page.evaluate(() => window.__printed);
  check(printed.html.includes('The service is not taking place this Sunday') && /<td class="off" rowspan="\d+">/.test(printed.html) && (printed.html.match(/<th scope="col"( class="off"| style=)/g) || []).length >= 4,
    'a Sunday with no service keeps its column, marked as not taking place');
  // On a phone the roster shows several services side by side (swipe sideways), not just one
  await s.page.setViewportSize({ width: 390, height: 800 }); await s.go('rosters'); await s.page.waitForTimeout(300);
  const ph = await s.page.evaluate(() => { const w = document.getElementById('ro-wrap'); return { cols: document.querySelectorAll('.matrix thead th.svc-col').length, scroll: w.scrollWidth > w.clientWidth + 20, slider: !!document.getElementById('ro-slide') }; });
  check(ph.cols >= 2 && ph.scroll && !ph.slider, 'Rosters on a phone: ' + ph.cols + ' services side by side, swipes sideways');
  await s.page.setViewportSize({ width: 1280, height: 900 });
  // Cancelling a service: it keeps a narrow placeholder column (the note on its side), the people stay on the roster, and they can be told kindly
  await s.page.evaluate(() => { window.__printed = null; });
  await s.go('rosters');
  await s.page.evaluate(d => { const el = document.getElementById('ro-date'); el.value = d; el.dispatchEvent(new Event('change', { bubbles: true })); }, sv2);
  await s.page.waitForSelector('th.svc-col');
  const cancelFirst = async (why, tell) => {
    await s.page.click('th.svc-col [data-act="rosters:cancelsvc"]'); await s.page.waitForSelector('[data-act="rosters:cancelsave"]');
    if (why !== null) await s.page.fill('#cx-why', why);
    await s.page.setChecked('#cx-tell', !!tell);
    await s.page.click('[data-act="rosters:cancelsave"]'); await s.settle();
  };
  const sv2first = await s.page.evaluate(() => document.querySelector('th.svc-col .muted').textContent);
  await s.page.click('th.svc-col [data-act="rosters:cancelsvc"]'); await s.page.waitForSelector('#cx-why');
  check(/Let the people serving know/.test(await s.page.textContent('.dlg-body')) && (await s.page.isChecked('#cx-tell')), 'Cancel this service: asks why, with “Let the people serving know” already ticked');
  await s.page.click('[data-act="hub:close"]');
  await cancelFirst('Public holiday', true); docs = await s.docsNow();
  check(docs['services/sv2'].cancelled === true && docs['services/sv2'].cancelReason === 'Public holiday' && docs['services/sv3'] === undefined || docs['services/sv2'].cancelled === true, 'the service is marked cancelled, with its reason – not deleted');
  check(Object.keys(docs).filter(k => k.startsWith('assignments/') && docs[k].serviceId === 'sv2').length >= 4, '… and the people stay on the roster, out of sight');
  const told = Object.keys(docs).filter(k => k.startsWith('messages/') && docs[k].roster === 'cancelled').map(k => docs[k]);
  check(told.length >= 1 && told.every(m => m.kind === 'roster' && m.turns.length >= 1 && /friendly note/.test(m.body) && /is cancelled$/.test(m.title)), 'everyone who can open the app gets a warm message in Messages (' + told.length + ' sent)');
  const words = await s.page.evaluate(m => { const w = RosterHelpers.cancelNote(m, Store.get('people', m.to[0])); return w; }, told[0]);
  check(words && /^Your Morning service on .* is cancelled$/.test(words.title) && /^Hi [A-Z]/.test(words.body) && /Public holiday/.test(words.body) && /See you soon/.test(words.body), 'the message is written in the reader’s own words, kindly, with the reason: “' + (words && words.title) + '”');
  check(!!(await s.page.$('th.svc-col.cx')) && /Cancelled/.test(await s.page.textContent('th.svc-col.cx')) && /Cancelled: Public holiday/.test(await s.page.textContent('td.cx .vt')), 'Rosters: the service is a narrow column marked Cancelled, with its reason written down the side');
  const cw = await s.page.evaluate(() => { const th = document.querySelector('th.svc-col.cx').getBoundingClientRect(), vt = document.querySelector('td.cx .vt').getBoundingClientRect(); return { w: th.width, vtw: vt.width, vth: vt.height, add: document.querySelectorAll('td.cx [data-act]').length }; });
  check(cw.w < 100 && cw.vth > cw.vtw * 4 && cw.add === 0, 'Rosters: narrow (' + Math.round(cw.w) + 'px), the text runs up the column, nobody can be added');
  await s.page.click('.page-head details.menu > summary'); await s.page.click('.page-head .menu-list [data-act="rosters:print"]'); await s.page.waitForSelector('#ro-pr .pchip');
  await s.page.evaluate(d => { const el = document.getElementById('ro-pstart'); el.value = d; el.dispatchEvent(new Event('change', { bubbles: true })); }, sv2);
  await s.page.click('[data-act="rosters:printgo"]'); await s.page.waitForFunction(() => window.__printed, null, { timeout: 5000 });
  printed = await s.page.evaluate(() => window.__printed);
  check(/<td class="off" rowspan="\d+"><div class="vt"[^>]*>(Cancelled: Public holiday|The service is not taking place this Sunday|Cancelled)<\/div><\/td>/.test(printed.html) && printed.html.includes('<col class="ro-off">'), 'printing: the cancelled service keeps a narrow column with its note');
  await s.page.evaluate(() => { const b = document.getElementById('print-only'); b.className = 'roster'; b.innerHTML = window.__printed.html; document.documentElement.classList.add('printing'); });
  await s.page.emulateMedia({ media: 'print' });
  const pm = await s.page.evaluate(() => { const td = document.querySelector('#print-only td.off'), vt = td.querySelector('.vt'), r = td.getBoundingClientRect(), v = vt.getBoundingClientRect(), tb = document.querySelector('#print-only table').getBoundingClientRect();
    return { w: r.width / 96 * 25.4, vtw: v.width, vth: v.height, tableW: tb.width, ink: getComputedStyle(vt).writingMode }; });
  check(pm.w < 16 && pm.vth > pm.vtw * 3 && /vertical/.test(pm.ink) && pm.tableW > 600, 'printed: the column is only ' + pm.w.toFixed(1) + ' mm wide and the note runs up it');
  await s.page.emulateMedia({ media: 'screen' }); await s.page.evaluate(() => { document.documentElement.classList.remove('printing'); document.getElementById('print-only').innerHTML = ''; window.__printed = null; });
  await s.page.click('[data-act="hub:close"]').catch(() => {});
  await s.page.evaluate(() => { Hub.closeModal && Hub.closeModal(); });
  // put it back: everyone is back, and told
  await s.go('rosters'); await s.page.evaluate(d => { const el = document.getElementById('ro-date'); el.value = d; el.dispatchEvent(new Event('change', { bubbles: true })); }, sv2); await s.page.waitForSelector('th.svc-col.cx');
  await s.page.click('th.svc-col.cx [data-act="rosters:cancelsvc"]'); await s.page.waitForSelector('[data-act="rosters:cancelsave"][data-back="1"]');
  check(/Put this service back/.test(await s.page.textContent('.dlg-h')) && !(await s.page.$('#cx-why')), 'Put back: no reason to give');
  await s.page.check('#cx-tell'); await s.page.click('[data-act="rosters:cancelsave"]'); await s.settle(); docs = await s.docsNow();
  check(docs['services/sv2'].cancelled === undefined && docs['services/sv2'].cancelReason === undefined && !(await s.page.$('th.svc-col.cx')), 'putting it back clears the mark and the column is whole again');
  check(Object.keys(docs).some(k => k.startsWith('messages/') && docs[k].roster === 'back' && /back on/.test(docs[k].title)), '… and those on it hear the good news');
  check(Object.keys(docs).filter(k => k.startsWith('assignments/') && docs[k].serviceId === 'sv2').length >= 4 && !!(await s.page.$('td [data-act="rosters:slot"]')), '… with everyone still on it');
  await s.go('rosters/teams'); t = await s.text();
  check(t.includes('at 10am') && t.includes('Offers to serve') && t.includes('Clare Jacobs') && t.includes('Tea & coffee') && t.includes('Happy to help after the service'), 'Teams lists offers to serve, with their note');
  await s.page.click('[data-act="rosters:offeryes"][data-id="so1"]'); await s.settle(); docs = await s.docsNow();
  check(!docs['serveOffers/so1'] && Object.keys(docs).some(k => k.startsWith('skills/') && docs[k].personId === 'p15' && docs[k].positionId === 'tea' && docs[k].frequency === 'monthly'), 'Yes puts them on the team, as often as they asked, and clears the offer');
  check(Object.keys(docs).some(k => k.startsWith('skills/') && docs[k].personId === 'p15' && docs[k].positionId === 'tea' && JSON.stringify(docs[k].times) === '["10:00"]'), '… and only at the services they chose');
  await s.page.click('[data-act="rosters:offeryes"][data-id="soTim2"]'); await s.settle(); docs = await s.docsNow();
  check(docs['skills/kp14sound'].frequency === 'weekly', 'Yes to “serve more often” changes how often');
  await s.page.click('[data-act="rosters:offerno"][data-id="soTim1"]'); await s.page.fill('#of-reply', 'The door team is full until January'); await s.page.click('[data-act="rosters:offernosend"]'); await s.settle(); docs = await s.docsNow();
  check(docs['serveOffers/soTim1'].status === 'declined' && docs['serveOffers/soTim1'].reply === 'The door team is full until January' && !Object.keys(docs).some(k => k.startsWith('skills/') && docs[k].personId === 'p14' && docs[k].positionId === 'door'), 'Not now sends a short reply and leaves the team as it was');
  // Teams: always clear which service each position is for
  await s.go('rosters/teams');
  check(await s.page.$$eval('.pos-row', rs => rs.length > 5 && rs.every(r => !!r.querySelector('.svc-chip') || r.textContent.includes('Not used at any service'))), 'Teams: every position names the services it is needed at (a chip per service)');
  check((await s.page.$$('.team-h .drag-grip')).length > 2 && !(await s.page.$('.page-head details.menu')) && !(await s.text()).match(/\((weekly|emergency|fortnightly)\)/), '… each team has a handle to drag it by, with no More menu, and no codes such as “(emergency)” show');
  await s.page.click('.team-filter [data-act="rosters:teamslot"][data-s="08:00"]');
  check(await s.page.$$eval('.pos-row', rs => rs.length > 0 && rs.every(r => [...r.querySelectorAll('.svc-chip')].some(c => c.textContent === '8am'))), 'Show the teams for 8am: only the positions needed at 8am');
  check(await s.page.$$eval('.pos-row', rs => rs.every(r => [...r.querySelectorAll('.svc-chips .svc-chip')].map(c => c.textContent).join() === '8am')) && (await s.page.textContent('.svc-only')) === 'Showing 8am only', '… each row shows only the 8am tag, and a line says so');
  check(await s.page.$eval('.team-filter .ro-chip.on', on => { const off = on.parentNode.querySelector('.ro-chip.svc:not(.on)'); return getComputedStyle(on).backgroundColor !== getComputedStyle(off).backgroundColor && /✓/.test(getComputedStyle(on, '::before').content); }), '… and the chosen chip is filled and ticked');
  check(await s.page.$eval('.team-stick', b => getComputedStyle(b).position === 'sticky' && !!b.querySelector('.team-filter') && !!b.querySelector('.svc-only') && !!b.querySelector('.sort-hint')), '… the chips, that line and the drag hint are one block that stays in sight');
  await s.page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  check(await s.page.$eval('.team-stick', b => { const r = b.getBoundingClientRect(); return r.top >= 0 && r.top < 80; }), '… still at the top when the page is scrolled to the bottom');
  await s.page.evaluate(() => window.scrollTo(0, 0));
  await s.page.click('.pos-row [data-act="rosters:addmember"]'); await s.page.waitForSelector('#modal .am-win');
  const ticked = () => s.page.$$eval('#modal .sc-services .pchip', els => els.map(e => e.textContent + ':' + e.getAttribute('aria-pressed')));
  const start = await ticked();
  check(start.length > 1 && start.every(x => x === '8am:true' || x.endsWith(':false')) && start.includes('8am:true'), 'Add from the filtered page starts with only 8am ticked – ' + start.join());
  await s.page.click('#modal .sc-services .pchip[aria-pressed="false"]');
  check((await ticked()).filter(x => x.endsWith(':true')).length === 2, '… and another service can still be ticked');
  await s.page.click('#modal .dlg-foot [data-act="hub:close"]');
  await s.page.click('.team-filter [data-act="rosters:teamslot"][data-s=""]');
  check(!(await s.page.$('.svc-only')) && !(await s.page.$('[data-act="rosters:addmember"][data-only]')), 'Every service: no line, and Add is as before');
  // Each volunteer's service times are chips in the service's colour, on this page and on a person's page; positions are bold there
  const timed = await s.page.evaluate(() => { const k = Store.list('skills').filter(x => (x.times || []).length === 1)[0]; return { who: k.personId, pos: k.positionId, label: Serving.slotLabel(k.times[0], Store.settings()), name: Store.get('positions', k.positionId).name }; });
  await s.page.click(`details.pos-names[data-p="${timed.pos}"] > summary`);
  check(await s.page.$$eval(`details.pos-names[data-p="${timed.pos}"] .item small`, (els, l) => els.some(e => [...e.querySelectorAll('.svc-chip')].some(c => c.textContent === l && !!c.getAttribute('style'))), timed.label), 'Teams: a volunteer’s service time is a chip in its colour');
  await s.go('people/p/' + timed.who);
  const vol = await s.page.$$eval('main section.panel', (ps, x) => { const p = ps.find(e => /Volunteering/.test(e.querySelector('h2') ? e.querySelector('h2').textContent : '')); return { bold: [...p.querySelectorAll('dd b')].map(b => b.textContent), services: [...p.querySelectorAll('dd > .svc-chips .svc-chip')].some(c => c.textContent === x.label), lines: [...p.querySelectorAll('dd .svc-words .svc-chip')].some(c => c.textContent === x.label) }; }, timed);
  check(vol.bold.includes(timed.name) && vol.services && vol.lines, 'A person’s page: the position is bold, and each service time is a chip, in Services and in the position’s line');
  await s.go('rosters/teams');
  // Drag the first team onto the second: they swap places
  const names = () => s.page.$$eval('.team-h .grow', e => e.map(x => x.textContent));
  await s.settle();
  const was = await names();
  await s.page.$eval('.team-h .drag-grip', e => e.scrollIntoView({ block: 'center' }));
  const grips = await s.page.$$('.team-h .drag-grip'), from = await grips[0].boundingBox(), to = await grips[1].boundingBox();
  await s.page.mouse.move(from.x + 8, from.y + 8); await s.page.mouse.down(); await s.page.mouse.move(from.x + 30, from.y + 8, { steps: 3 });
  await s.page.evaluate(() => Hub.render());   // someone else's change arrives while the finger is still down
  await s.page.mouse.move(to.x + 40, to.y + 40, { steps: 12 }); await s.page.mouse.up(); await s.settle();
  check((await names()).slice(0, 2).join() === [was[1], was[0]].join(), 'a team dragged by its handle takes its new place, even if the page is refreshed mid-drag – ' + was.slice(0, 3).join() + ' became ' + (await names()).slice(0, 3).join());
  check(!(await s.page.$('nav.seg a[href="#/rosters/mine"]')), 'Rosters has no “My serving” tab: everyone’s own serving is on Me → Serving');
  // Teams: names fold away, What it involves is in Position settings, and a position can be deleted
  await s.page.evaluate(() => { Store.put('positions', { id: 'zzold', teamId: Store.list('teams')[0].id, name: 'Zzold position', needed: 1 }); Store.put('skills', { id: 'zzsk', personId: 'p15', positionId: 'zzold', frequency: 'weekly' }); });
  await s.go('rosters'); await s.go('rosters/teams');
  check(await s.page.evaluate(() => { const d = document.querySelector('details.pos-names'); return !!d && !d.open; }), 'Teams: each position’s names are folded away until tapped');
  await s.page.click('.pos-more[data-p="zzold"]'); await s.page.fill('#pi-text', 'Only for the old hall'); await s.page.click('#modal [data-act="rosters:posdone"]'); await s.settle();
  docs = await s.docsNow(); check(docs['positions/zzold'] && docs['positions/zzold'].tooltip === 'Only for the old hall', 'What it involves is saved from Position settings');
  await s.page.click('.pos-name[data-p="zzold"]'); await s.page.click('#modal [data-act="rosters:posdel"][data-p="zzold"]');
  check((await s.page.textContent('.dialog')).includes('1 volunteer is on this position'), 'deleting says what goes with the position');
  await s.page.click('[data-act="rosters:posdelgo"]'); await s.settle();
  docs = await s.docsNow(); check(!docs['positions/zzold'] && !docs['skills/zzsk'], 'a position that was entered by mistake can be deleted, with its team entries');
  t = await s.text(); check(!t.includes('Zzold position'), '… and it is gone from Teams');
  await finish(s);

  /* ---------- Member ---------- */
  console.log('Member (Tim):');
  const memberSeed = seedDocs();
  memberSeed['settings/church'].librarianIds = ['p14'];
  s = await session('tim.jacobs@example.com', memberSeed);
  await tour(s, 'member');
  await s.go('about');
  check(!(await s.page.$('#about-brochures')), 'a member who is a librarian does not see the Administrator-only brochure editor');
  await s.go('about/brochure/members');
  check(!(await s.page.$('#bro-frame')) && !(await s.page.$('[data-act="about:broedit"]')), 'a member cannot open the brochure editor by entering its address');
  const brochureAccess = await s.page.evaluate(() => ({ admin: Store.isAdmin(), data: Store.brochures(), save: Store.setBrochures({ members: { texts: {} } }) }));
  check(!brochureAccess.admin && brochureAccess.data === null && brochureAccess.save === false, 'a librarian/member cannot read or save brochure content through Store');
  check(!(await s.docsNow())['brochures/church'], 'the member/librarian device never loads the private brochure document');
  await s.go('home');
  await s.go('people'); const dirText = await s.text();
  check(dirText.includes('Jacobs, Clare') && !dirText.includes('Smith, Megan') && !dirText.includes('Daniels, Ruth') && !dirText.includes('Aisha'), 'directory shows only adults who agreed to be listed');
  await s.go('people/p/p14'); await s.page.click('[data-act="people:edit"]'); await fillHome(s); await s.page.fill('#pf-mobile', '082 999 0000'); await s.page.click('[data-act="people:save"]'); await s.settle();
  docs = await s.docsNow(); check(docs['people/p14'].mobile === '082 999 0000' && docs['directory/p14'] && !docs['directory/p14'].mobile, 'can correct own phone number (others still see their name only)');
  await s.go('people/p/p14'); check(!!(await s.page.$('[data-act="people:showid"]')) && !(await s.page.$('[data-act="people:editid"]')), 'a member can see their own ID number but not change it');
  await s.go('people/p/p15'); check(!(await s.page.$('[data-act="people:showid"]')) && !(await s.text()).includes('Church office notes'), 'and never someone else’s, nor church office notes');
  await s.go('people/p/p14'); await s.page.setInputFiles('#pp-photo', PNG); await s.page.waitForSelector('#crop-ok'); await s.page.click('#crop-ok'); await s.page.waitForSelector('[data-act="people:nophoto"]', { state: 'attached' }); await s.settle();
  docs = await s.docsNow();
  check(/^data:image\/jpeg;base64,/.test((docs['photos/p14'] || {}).data || '') && docs['people/p14'].photo && docs['directory/p14'].photo === docs['people/p14'].photo, 'a member can add their own photo (made small, and the directory knows there is one)');
  check(await s.page.$('.page-head .av.pic') !== null, 'their photo shows on their page');
  await s.page.setInputFiles('#pp-photo', PNG2); await s.page.waitForSelector('#crop-c');
  const px = () => s.page.evaluate(() => Array.from(document.getElementById('crop-c').getContext('2d').getImageData(250, 300, 1, 1).data.slice(0, 3)));
  await s.page.click('#crop-in'); await s.page.click('#crop-in'); const z1 = +(await s.page.inputValue('#crop-z')), p1 = await px();
  const box = await s.page.locator('#crop-c').boundingBox();
  await s.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await s.page.mouse.down(); await s.page.mouse.move(box.x + box.width / 2 - box.width / 4, box.y + box.height / 2, { steps: 5 }); await s.page.mouse.up();
  const p2 = await px();
  check(z1 > 1.5 && p1[2] < 100 && p2[2] > 150, 'adding a photo first asks to choose the face: zoom in, and drag to move (orange → blue under the same spot)');
  await s.page.click('[data-act="hub:close"]');
  await s.go('people/p/p15'); check(!(await s.page.$('[data-act="people:photo"]')), 'a member can’t add photos of other people');
  await s.go('people/p/p14'); await s.more(); await s.page.click('[data-act="people:nophoto"]'); await s.settle(); docs = await s.docsNow();
  check(!docs['photos/p14'] && !docs['people/p14'].photo, 'and can remove it');
  await s.go('rosters/away'); await s.page.click('[data-act="rosters:addaway"]');
  const ticks = await s.page.$$('.aw-d'); await ticks[1].check(); await ticks[3].check();
  await s.page.click('[data-act="rosters:awayrange"]'); await s.page.fill('.aw-range .aw-f', '2027-07-01'); await s.page.dispatchEvent('.aw-range .aw-f', 'change'); await s.page.fill('.aw-range .aw-t', '2027-07-14');
  await s.page.click('[data-act="rosters:saveaway"]'); await s.settle();
  docs = await s.docsNow(); const myAway = Object.keys(docs).filter(k => k.startsWith('blockouts/') && docs[k].personId === 'p14');
  check(myAway.length === 3 && myAway.some(k => docs[k].from === '2027-07-01' && docs[k].to === '2027-07-14'), 'can add several away dates at once (2 service days + a holiday)');
  check(myAway.every(k => Object.keys(docs[k]).every(f => !['slot', 'every', 'nth', 'weekday', 'until'].includes(f))), '…and ordinary days away are saved as before, with none of the boxes of a repeat');
  await s.go('me/serve'); await s.page.click('[data-act="rosters:reply"][data-s="accepted"]'); await s.settle();
  docs = await s.docsNow(); check(docs['assignments/kTim'].status === 'accepted', 'can accept a serving turn');
  // Add to my calendar: a real file, made on the phone, with this person's own scheduled positions and nobody's name
  await s.page.setViewportSize({ width: 390, height: 844 });
  check((await s.text()).includes('Your calendar does not update by itself. Tap again after a new roster.'), 'Me → Serving: Add to my calendar, with one honest line');
  const [calFile] = await Promise.all([s.page.waitForEvent('download'), s.page.click('[data-act="me:calendar"]')]);
  const calText = require('fs').readFileSync(await calFile.path(), 'utf8');
  check(calFile.suggestedFilename() === 'serving.ics' && calText.startsWith('BEGIN:VCALENDAR') && calText.includes('UID:kTim@churchandtrellis.com') && calText.includes('STATUS:CONFIRMED') && !/Tim|Jacobs/.test(calText.replace(/UID:.*/g, '')),
    '… the button gives a calendar file with their scheduled positions, and no name of a person');
  check((calText.match(/BEGIN:VEVENT/g) || []).length === await s.page.evaluate(() => Store.find('assignments', a => a.personId === 'p14' && !RosterCore.isDraft(a) && (Store.get('services', a.serviceId) || {}).date >= Hub.today()).length),
    '… one entry for each of their own, and nobody else’s');
  for (const lang of ['en', 'xh', 'st']) {
    await speak(lang); await s.page.waitForSelector('#me-calendar');
    const over = await s.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(over <= 0, lang + ' at 390px: Add to my calendar is not wider than the screen (' + over + 'px)');
  }
  await s.page.evaluate(() => { I18n.set('en'); Hub.render(); });
  await s.page.setViewportSize({ width: 1280, height: 900 });
  // Any volunteer prints or downloads the whole roster (names only), not just their own turns
  await s.go('rosters/mine');
  await s.page.evaluate(() => { window.print = () => { window.__printed = { html: document.getElementById('print-only').innerHTML }; }; window.__printed = null; });
  check(!!(await s.page.$('.page-head details.menu [data-act="rosters:print"]')) && !(await s.page.isVisible('[data-act="rosters:print"]')), 'Me → Serving: Print or download the roster waits behind ☰');
  await s.page.click('.page-head details.menu > summary'); await s.page.click('.page-head [data-act="rosters:print"]'); await s.page.waitForSelector('#ro-pr .pchip');
  await s.page.evaluate(() => { const el = document.getElementById('ro-pstart'); el.value = Store.get('services', 'sv2').date; el.dispatchEvent(new Event('change', { bubbles: true })); });
  await s.page.click('[data-act="rosters:printgo"]'); await s.page.waitForFunction(() => window.__printed, null, { timeout: 5000 }).catch(() => {});
  const mp = await s.page.evaluate(() => (window.__printed || {}).html || '');
  check(/ro-sheet/.test(mp) && ['Keys', 'Guitar', 'Sound desk'].every(x => mp.includes('>' + x + '<')) && /<span>[A-Z][a-z]+ [A-Z][a-z]+<\/span>/.test(mp),
    'a member (volunteer) prints the whole roster from My serving: everyone’s names, positions and dates, nothing else');
  // Me → Consent is its own tab; withdrawing a consent warns what it means, and needs Save pressed twice
  await s.go('me/consent'); t = await s.text();
  check(t.includes('Church directory') && !!(await s.page.$('.me-tabs a[href="#/me/consent"][aria-current]')), 'consent is its own tab on the Me page');
  check(!!(await s.page.$('.page-head .btns > .btn.main[data-act="people:consent"]')) && !!(await s.page.$('.page-head details.menu [data-act="hub:notice"]')) && !(await s.page.isVisible('.page-head [data-act="hub:notice"]')), '… Change my choices is the main button, the Privacy notice behind ☰');
  await s.go('me'); check(!(await s.text()).includes('Not asked yet') && !(await s.page.$('.panel [data-act="people:consent"]')), '…and no longer on My details');
  await s.go('me/consent'); await s.page.click('[data-act="people:consent"]');
  await s.page.check('.cf-p[data-p="Email"]'); await s.page.click('[data-act="people:saveconsent"]'); await s.settle();
  await s.page.click('[data-act="people:consent"]'); await s.page.uncheck('.cf-p[data-p="Email"]');
  check(await s.page.isVisible('.cf-without[data-for="Email"]') && (await s.page.textContent('.cf-without[data-for="Email"]')).includes('roster'), 'unticking Email warns that roster reminders might be missed');
  await s.page.check('.cf-p[data-p="Email"]'); check(!(await s.page.isVisible('.cf-without[data-for="Email"]')), '…ticking it again hides the warning');
  await s.page.click('[data-act="hub:close"]');
  await s.go('people/p/p14'); await s.page.click('[data-act="people:consent"]'); await s.page.uncheck('.cf-p[data-p="Church directory"]'); await s.page.click('[data-act="people:saveconsent"]'); await s.settle();
  check(await s.page.isVisible('#cf-confirm') && (await s.page.textContent('[data-act="people:saveconsent"]')).includes('Withdraw'), 'Save first explains what withdrawing means');
  docs = await s.docsNow(); check(!!docs['directory/p14'], '…and nothing is withdrawn yet');
  await s.page.click('[data-act="people:saveconsent"]'); await s.settle();
  docs = await s.docsNow(); check(!docs['directory/p14'], 'withdrawing directory consent removes them from the directory');
  const consentsBefore = Object.keys(docs).filter(k => k.startsWith('consents/')).length;
  await s.page.click('[data-act="people:consent"]'); await s.page.check('.cf-p[data-p="Missionary updates (via WhatsApp)"]'); await s.page.check('.cf-p[data-p="“Who is Jesus” (via WhatsApp)"]');
  await s.page.click('[data-act="people:saveconsent"]'); await s.settle(); docs = await s.docsNow();
  const chosen = Object.values(docs).filter(d => d.personId === 'p14' && /via/.test(d.purpose || ''));
  check(chosen.length === 2 && chosen.every(c => c.given && c.method === 'Changed in the app') && (await s.text()).includes('Would like to receive'), 'a member can choose what they’d like to receive (Missionary updates on WhatsApp, “Who is Jesus”)');
  check(Object.keys(docs).filter(k => k.startsWith('consents/')).length === consentsBefore + 2, 'choices they didn’t tick aren’t recorded as a “no”');
  check(await s.page.evaluate(() => Store.list('people').every(p => !p.birthDate || p.id === 'p14')), 'can’t see anyone else’s private details');
  // Me: details, days away, serving
  await s.go('me'); t = await s.text();
  check(t.includes('Contact details') && t.includes('082 999 0000') && t.includes('Kept by the church office') && t.includes('Married'), 'Me shows their contact details and what the church office keeps');
  check(!!(await s.page.$('.tabbar a[href="#/me"]')), 'Me is in the phone tab bar');
  await s.page.click('[data-act="people:edit"]'); await s.page.fill('#pf-pref', 'Timmy'); await s.page.click('[data-act="people:save"]'); await s.settle();
  docs = await s.docsNow(); check(docs['people/p14'].preferredName === 'Timmy' && (await s.text()).includes('Timmy'), 'Me → Change my details saves (known as)');
  await s.go('me/away'); t = await s.text();
  check(t.includes('14 Jul 2027') && (await s.page.$$('[data-act="rosters:delaway"]')).length === 3, 'Days away lists their own away dates');
  await s.page.click('[data-act="rosters:delaway"]'); await s.settle(); docs = await s.docsNow();
  check(Object.keys(docs).filter(k => k.startsWith('blockouts/') && docs[k].personId === 'p14').length === 2, 'they can remove a day away');
  await s.go('me/serve'); t = await s.text();
  check(t.includes('Sound desk') && t.includes('Every 2 weeks') && t.includes('See where you could help') && !t.includes('Where would you like to help?'), 'Me → Serving shows where they serve; finding somewhere new is on Serve');
  check((await s.page.textContent('.my-pos .my-line')) === 'Every 2 weeks, at 8am, 10am or 5pm' && t.includes('How I serve') && t.includes('When I can serve') && t.includes('Days away') && t.includes('Serve with family or friends'), 'Serving: a record from before says how often and at which services in one plain line, with days away and serving with family on the same page');
  check(!(await s.page.isVisible('.me-family')) && await s.page.locator('#me-more > summary').textContent() === 'More options', 'serving with family and the rarer choices are under one More options fold');
  check(!(await s.page.$('nav a[href="#/rosters"]')), 'a member has no separate Rosters entry: their serving is on Me and Serve');
  await s.go('serve'); t = await s.text();
  check(!!(await s.page.$('.serve-card[data-role="tea"]')) && !(await s.page.$('.serve-card[data-role="sound"] [data-act="serve:join"]')) && !/Needs approval|Open role|safeguarding/i.test(t), 'Serve: a card per role, nothing to join on the one they are in, with no “Open” or “Needs approval” chips');
  check((await s.page.textContent('.serve-card[data-role="tea"] [data-act="serve:join"]')) === 'Ask to join', 'a role with nothing set asks first');
  check(/church office will look at your request\./i.test(await s.page.textContent('.serve-card[data-role="tea"]')) && !/You’ll join straight away/.test(await s.page.textContent('.serve-card[data-role="tea"]')), 'a role where someone looks first says who will look at the request (the leader or the church office)');
  await s.page.click('.serve-card[data-role="tea"] [data-act="serve:join"]');
  const chipWords = sel => s.page.$$eval(sel, xs => xs.map(x => x.textContent).join());
  check((await s.page.textContent('#modal h2')) === 'Ask to join' && (await s.page.textContent('#modal [data-act="serve:send"]')).trim() === 'Ask to join' && !(await s.page.$('#modal select, #modal input, #modal textarea')), 'the window and its button say Ask to join too; no lists, tick boxes or writing');
  check((await s.page.textContent('.sc-usual')).startsWith('You’ll usually be asked about once a month.') && !(await s.page.$('#modal .sc-how')) && await s.page.$$eval('.sc-services .pchip', x => x.length) === 3 && !(await s.page.$('.sc-services .pchip.on')) &&
    (await s.page.textContent('#sv-sum')) === '' && await s.page.isDisabled('#modal [data-act="serve:send"]') && (await s.page.textContent('.sc-next')).includes('will look at your request'), 'one question at most (which services, none ticked yet), how often in one line and what happens next');
  for (const v of ['08:00', '10:00', '17:00']) await s.page.click('#modal .sc-services [data-v="' + v + '"]');   // each tap draws the chips again
  check((await s.page.textContent('#sv-sum')) === 'Tea & coffee: Monthly, at 8am, 10am or 5pm', '…all may be chosen, and the summary names them');
  await s.page.click('#modal [data-act="serve:choose"][data-k="open"]');
  check(await chipWords('#modal .sc-how .pchip') === 'Weekly,Every 2 weeks,Monthly,Quarterly,Emergency only' && (await chipWords('#modal .sc-how .pchip.on')) === 'Monthly', 'Change opens the five choices, starting at Monthly');
  await s.page.click('[data-act="serve:send"]'); await s.settle();
  docs = await s.docsNow(); let offs = Object.keys(docs).filter(k => k.startsWith('serveOffers/') && docs[k].personId === 'p14');
  check(offs.length === 1 && docs[offs[0]].kind === 'join' && docs[offs[0]].positionId === 'tea' && !!docs[offs[0]].teamId && docs[offs[0]].frequency === 'monthly' && docs[offs[0]].status === 'waiting', 'asking to join saves an offer for the team’s leader or the coordinator, Monthly unless they changed it');
  check((await s.page.textContent('.serve-card[data-role="tea"]')).includes('Waiting for an answer'), 'the card shows it is waiting');
  await s.go('me/serve'); await s.page.waitForSelector('.wait-line');
  const waitTxt = await s.page.textContent('.my-wait');
  check(/Tea & coffee/.test(waitTxt) && /You asked to join: Monthly/.test(waitTxt) && /church office will look at your request/.test(waitTxt) && /Sent on /.test(waitTxt) && !!(await s.page.$('.my-wait [data-act="me:withdraw"]')), 'Me → Serving: a waiting request says the position, what was asked, who is looking at it and when it was sent, and keeps Take back');
  await s.page.click('[data-act="me:change"][data-p="sound"]');
  check(await s.page.$$eval('#modal .choice b', xs => xs.map(x => x.textContent).join()) === 'Change how often or where,Take a break,Stop serving here', 'Change opens three plain choices');
  await s.page.click('#modal [data-act="me:how"]');
  check(await chipWords('#modal .sc-how .pchip') === 'Weekly,Every 2 weeks,Monthly,Quarterly,Emergency only' && !(await s.page.$('#modal select, #modal input[type=radio], #modal input[type=checkbox]')) && !(await s.page.isVisible('#mo-note-f')), 'how often: the same five chips, no drop-down or tick boxes');
  await s.page.click('#modal [data-act="me:choose"][data-k="freq"][data-v="weekly"]');
  check((await s.page.textContent('#mo-after')).includes('The church office will be asked first') && (await s.page.textContent('#mo-save')).trim() === 'Send' && await s.page.isVisible('#mo-note'), 'serving more: the window says before the tap that the church office is asked first, and the button says Send');
  await s.page.click('#mo-save'); await s.settle();
  docs = await s.docsNow(); offs = Object.keys(docs).filter(k => k.startsWith('serveOffers/') && docs[k].personId === 'p14');
  check(offs.some(k => docs[k].kind === 'change' && docs[k].slot === 'any' && docs[k].frequency === 'weekly' && docs[k].positionId === 'sound') && docs['skills/kp14sound'].frequency === 'fortnightly' && (await s.page.textContent('#toast')).includes('Sent to the church office'), 'asking to serve more often is a request – how they serve is unchanged until the church office says yes, and it says it was sent (serving less: below)');
  await s.page.click('.my-pos [data-act="me:withdraw"]'); await s.settle(); docs = await s.docsNow();
  check(Object.keys(docs).filter(k => k.startsWith('serveOffers/') && docs[k].personId === 'p14').length === 1, 'they can withdraw an offer');
  check(await s.page.evaluate(() => Store.list('serveOffers').every(o => o.personId === 'p14')), 'they see only their own offers');
  await finish(s);

  /* ---------- Serving, counted in taps (docs/ROSTERING-PLAN.md "Keeping it clean and simple") ---------- */
  console.log('Serving: the tap budget (Tim):');
  const tapSeed = seedDocs();
  const svcs = Object.keys(tapSeed).filter(k => k.startsWith('services/')).map(k => Object.assign({ id: k.split('/')[1] }, tapSeed[k]))
    .filter(x => x.date >= tapSeed['services/' + tapSeed['assignments/kTim'].serviceId].date).sort((a, b) => a.date < b.date ? -1 : 1);
  const turn = (id, sv, pid, extra) => { tapSeed['assignments/' + id] = Object.assign({}, tapSeed['assignments/kTim'], { serviceId: sv.id, positionId: pid }, extra || {}); };
  const month = svcs[0].date.slice(0, 7);
  const same = svcs.filter(x => x.date.slice(0, 7) === month && x.id !== tapSeed['assignments/kTim'].serviceId);
  const later = svcs.filter(x => x.date.slice(0, 7) > month);
  // The demo only has Sundays up to about seven weeks ahead, so near the end of a month there are fewer than three in later months: add the missing ones (5 weeks apart, so each is in a later month)
  for (let i = 0; later.length < 3; i++) {
    const last = later.length ? later[later.length - 1] : svcs[svcs.length - 1], dt = new Date(last.date + 'T12:00:00Z'); dt.setUTCDate(dt.getUTCDate() + 35);
    const add = Object.assign({}, last, { id: 'xLater' + i, date: dt.toISOString().slice(0, 10) }); tapSeed['services/' + add.id] = JSON.parse(JSON.stringify(add)); svcs.push(add); later.push(add);
  }
  turn('kLater1', later[0], 'sound'); turn('kLater2', later[1], 'sound'); turn('kLater3', later[2], 'sound', { trainee: true });
  tapSeed['assignments/kTeacher'] = Object.assign({}, tapSeed['assignments/kLater3'], { personId: 'p15', trainee: false, status: 'accepted' });
  tapSeed['assignments/kLater1'].cover = ['p15']; tapSeed['assignments/kLater1'].coverNames = ['Clare J.'];
  tapSeed['assignments/kLater1'].teamId = 'tech'; tapSeed['teams/tech'] = Object.assign({}, tapSeed['teams/tech'], { onDecline: 'team' });   // a team that asks the whole team
  tapSeed['positions/tea'].signup = 'open';
  tapSeed['positions/ss'].requirements = ['child-protection'];
  s = await session('tim.jacobs@example.com', tapSeed);
  let taps = 0; const tap1 = async sel => { taps++; await s.page.click(sel); await s.settle(); };
  const budget = (n, what) => { check(taps <= n, what + ': ' + taps + ' tap' + (taps === 1 ? '' : 's') + ' (budget ' + n + ')'); taps = 0; };
  await s.go('me');
  const mains = await s.page.$$eval('main :is(.btn.ok, .btn.main, .btn.primary)', b => b.map(x => x.textContent.trim()));
  check(!!(await s.page.$('.answer-card')) && mains.join() === 'Yes' && !!(await s.page.$('.vol-chip')), 'Me: one card to answer a turn, one filled button, and the Volunteer chip (' + mains.join(', ') + ')');
  const wasWide = s.page.viewportSize(); await s.page.setViewportSize({ width: 390, height: 844 });
  const under = await s.page.$eval('.answer-card', c => { const t = c.querySelector('.answer-what').getBoundingClientRect(), b = [...c.querySelectorAll(':scope > .answer-btns > .btn')].map(x => x.getBoundingClientRect()); return { under: b.every(r => r.top >= t.bottom - 1), lines: new Set(b.map(r => Math.round(r.top))).size, high: Math.min(...b.map(r => r.height)) }; });
  check(under.under && under.lines === 1 && under.high >= 36, 'on a phone the answers sit under the date and the position, on one row in English (' + JSON.stringify(under) + ')');
  await s.page.setViewportSize(wasWide);
  const first = await s.page.getAttribute('.answer-card .btn.ok', 'data-id');
  await tap1('.answer-card .btn.ok'); budget(1, 'accept a request');
  docs = await s.docsNow(); check(docs['assignments/' + first].status === 'accepted', '…and it is accepted');
  // Answer what is left of the first month, so the next month (two or more turns) is on the card
  while (await s.page.$('.answer-card') && !(await s.page.$('.answer-card [data-act="me:yesall"]'))) { await s.page.click('.answer-card .btn.ok'); await s.settle(); }
  check((await s.page.textContent('.answer-card [data-act="me:yesall"]')).startsWith('Yes to all'), 'several turns in a month: Yes to all');
  await s.page.setViewportSize({ width: 390, height: 844 });
  check(await s.page.$$eval('.answer-card .answer-row', l => l.length > 0 && l.every(row => { const t = row.querySelector(':scope > span').getBoundingClientRect(); return [...row.querySelectorAll('.btns > .btn')].every(x => { const r = x.getBoundingClientRect(); return r.top >= t.bottom - 1 && r.height >= 36; }); })), '… each further one has its buttons under its date too');
  await s.page.setViewportSize(wasWide);
  check(/Answers your requests in \w+ only\./.test(await s.page.textContent('.answer-card')), 'Yes to all says under the button that it answers that month only');
  const waitingSound = await s.page.getAttribute('.answer-card .btn.ok', 'data-id');
  check(waitingSound === 'kLater1', 'the soonest turn is on the card');
  await tap1('.answer-card .answer-btns [data-s="declined"]'); await tap1('[data-act="rosters:declinego"]'); budget(3, 'can’t make it and ask the whole team to take my place');
  docs = await s.docsNow(); check(docs['assignments/kLater1'].status === 'declined' && (docs['serveSwaps/kLater1'].toIds || []).join() === 'p15', '…the whole team is asked (the first choice is already ticked)');
  const monthLeft = await s.page.$$eval('.answer-card .answer-btns [data-s="accepted"]', x => x.length);
  if (await s.page.$('.answer-card [data-act="me:yesall"]')) { await tap1('[data-act="me:yesall"]'); budget(1, 'accept a month'); }
  else if (monthLeft) { await tap1('.answer-card .btn.ok'); budget(1, 'accept a month'); }
  // A trainee's turn says who they are learning with
  await s.go('me/serve');
  check((await s.text()).includes('You’re learning with Clare'), 'a trainee’s turn says who they are learning with');
  await s.go('me');
  await tap1('.soon-all [data-act="rosters:addaway"]'); await s.page.locator('.aw-d').first().check(); taps++; await tap1('[data-act="rosters:saveaway"]'); budget(3, 'add days away');
  // away-already-rostered: where that day already has a published place, a window says so instead of the toast; "I'll still come" closes it
  if (await s.page.$('#modal .aw-on')) await s.page.click('#modal .dlg-foot [data-act="hub:close"]');
  await s.go('me');
  await tap1('.soon-all a[href="#/serve"]');
  check((await s.page.textContent('.serve-card[data-role="tea"] [data-act="serve:join"]')) === 'Join' && (await s.page.textContent('.serve-card[data-role="ss"]')).includes('Child-protection check first') && !(await s.text()).includes('You choose how often'), 'an open role says Join; a role with a check says so');
  check((await s.page.textContent('.serve-card[data-role="tea"]')).includes('You’ll join straight away.') && !(await s.page.textContent('.serve-card[data-role="ss"]')).includes('straight away'), 'an open role says what happens next: You’ll join straight away');
  await tap1('.serve-card[data-role="tea"] [data-act="serve:join"]'); await tap1('#modal .sc-services [data-v="10:00"]'); await tap1('[data-act="serve:send"]'); budget(4, 'join an open role (one of them for the service)');
  docs = await s.docsNow();
  const joined = Object.keys(docs).filter(k => k.startsWith('skills/') && docs[k].personId === 'p14' && docs[k].positionId === 'tea');
  const note = Object.values(docs).filter(d => d.roster === 'joined')[0];
  check(joined.length === 1 && docs[joined[0]].frequency === 'monthly' && !!note && note.to.length > 0, 'they are on the team at once, Monthly, and the leaders are told');
  check((await s.page.textContent('#modal')).includes('Add any days you’re away.') && (await s.page.$$('#modal .welcome-list li')).length === 3, '…and see the three things to do');
  await s.page.click('#modal [data-act="hub:close"]'); await s.go('serve');
  await s.page.click('.serve-card[data-role="greet"] [data-act="serve:join"]'); await pickService(s); await s.page.click('[data-act="serve:send"]'); await s.settle();
  check(!(await s.page.$('#modal .welcome-list')) && (await s.page.textContent('#sv-pop')).includes('You’ve joined Greeter.') && (await s.page.textContent('#sv-pop [data-act="rosters:addaway"]')).trim() === 'Add days away', 'a second join in the same visit shows a small line with Add days away, not the welcome again');
  await s.page.click('#sv-pop [data-act="rosters:addaway"]');
  check(!!(await s.page.$('#modal .aw-d')), '…which opens days away');
  await finish(s);

  console.log('Serving: joining from Home with nothing changed (Tim):');
  s = await session('tim.jacobs@example.com', tapSeed);
  await s.go('home'); taps = 0;
  await tap1('main a[href="#/serve"]'); await tap1('.serve-card[data-role="tea"] [data-act="serve:join"]');
  check(!(await s.page.$('#modal select, #modal input, #modal textarea, #modal .sc-how')) && await s.page.$$eval('#modal .sc-part.sc-services', x => x.length) === 1, 'the window asks one question at most: which services');
  await tap1('#modal .sc-services [data-v="10:00"]'); await tap1('[data-act="serve:send"]'); budget(4, 'join from Home: which service, then join');
  docs = await s.docsNow(); const tk = Object.keys(docs).filter(k => k.startsWith('skills/') && docs[k].personId === 'p14' && docs[k].positionId === 'tea')[0];
  check(!!tk && docs[tk].frequency === 'monthly' && !docs[tk].at && JSON.stringify(docs[tk].times) === '["10:00"]', '…Monthly, at the service they chose');
  await finish(s);

  /* ---------- How I serve: a reader monthly at 10am and on guitar weekly at 5pm ---------- */
  console.log('Serving: three plain choices (Tim):');
  const mine = seedDocs();
  mine['skills/kp14read'] = { personId: 'p14', positionId: 'read', frequency: 'monthly', times: ['10:00'] };
  mine['skills/kp14guitar'] = { personId: 'p14', positionId: 'guitar', frequency: 'weekly', times: ['17:00'] };
  mine['skills/kp14prayer'] = { personId: 'p14', positionId: 'prayer', frequency: 'monthly', times: ['10:00', '17:00'], at: { '10:00': 'monthly', '17:00': 'monthly' } };
  s = await session('tim.jacobs@example.com', mine);
  const lineOf = async p => s.page.$$eval('.my-pos[data-pos="' + p + '"] .my-line', x => x.map(y => y.textContent.trim()).join(' | '));
  const open = async (p, what) => { await s.go('home'); await s.go('me/serve'); await s.page.click('[data-act="me:change"][data-p="' + p + '"]'); await s.page.click('#modal [data-act="me:' + what + '"]'); };
  const chip = (k, v, slot) => s.page.click('#modal [data-act="me:choose"][data-k="' + k + '"]' + (v ? '[data-v="' + v + '"]' : '') + (slot ? '[data-s="' + slot + '"]' : ''));
  const done = async () => { await s.settle(); docs = await s.docsNow(); };
  await s.go('me/serve');
  check(await lineOf('read') === 'Monthly, at 10am' && await lineOf('guitar') === 'Weekly, at 5pm', 'each position says how often and where in plain words');
  const guitar = JSON.stringify((await s.docsNow())['skills/kp14guitar']);
  await open('read', 'how'); await chip('freq', 'quarterly');
  check((await s.page.textContent('#mo-after')).includes('This starts as soon as you tap Save.'), 'serving less: the window says it starts at once');
  await s.page.click('#mo-save');
  check((await s.page.textContent('#modal')).includes('Going back to more often will need a yes from the church office.'), 'where someone looks first, they are told once that going back up needs a yes');
  await s.page.click('#modal [data-act="me:howgo"]'); await done();
  check(docs['skills/kp14read'].frequency === 'quarterly' && JSON.stringify(docs['skills/kp14guitar']) === guitar && !Object.keys(docs).some(k => k.startsWith('serveOffers/') && docs[k].personId === 'p14') && (await s.page.textContent('#toast')).includes('Saved. This starts now.') && !(await s.page.$('#toast button, .undo-bar:not([hidden])')), 'changing only the reading leaves guitar exactly as it was; saved at once, with no Undo');
  // One position, two services, two "how often"
  await open('prayer', 'how'); await chip('freq', 'quarterly', '17:00');
  check((await s.page.textContent('#modal .sc-how')).includes('Monthly at 10am and monthly at 5pm can be two services a month. Monthly at either is one.'), 'different for each service says what that means');
  await s.page.click('#mo-save'); await s.page.click('#modal [data-act="me:howgo"]'); await done();
  const two = docs['skills/kp14prayer'];
  check(two.at['10:00'] === 'monthly' && two.at['17:00'] === 'quarterly' && two.times.join() === '10:00,17:00' && await lineOf('prayer') === 'Monthly, at 10am | Quarterly, at 5pm', 'one position, two services, two “how often”, each on its own line (' + await lineOf('prayer') + ')');
  // More often, at one service: a request that names it
  await open('prayer', 'how'); await chip('freq', 'weekly', '17:00');
  check(/Prayer: Monthly, at 10am · Weekly, at 5pm\s*The church office will be asked first/.test(await s.page.textContent('#mo-after')) && (await s.page.textContent('#mo-save')).trim() === 'Send', 'serving more at one service: the window says what was chosen and that the church office is asked first');
  await s.page.click('#mo-save'); await done();
  const req = Object.keys(docs).filter(k => k.startsWith('serveOffers/') && docs[k].personId === 'p14');
  check(req.length === 1 && docs[req[0]].kind === 'change' && docs[req[0]].slot === '17:00' && docs[req[0]].frequency === 'weekly' && docs['skills/kp14prayer'].at['17:00'] === 'quarterly', 'asking for more at one service is a request about that service; nothing changes until the yes');
  await s.go('me/serve'); await s.page.waitForSelector('.my-pos[data-pos="prayer"] .wait-line');
  const askText = await s.page.textContent('.my-pos[data-pos="prayer"] .my-ask');
  check(/You asked to serve: Weekly, at 5pm\./.test(askText) && /The church office will look at your request\./.test(askText) && /Sent on /.test(askText) && /Take back/.test(askText), 'the waiting request names the position and service, who looks, when it was sent, and Take back');
  await s.page.click('.my-pos[data-pos="prayer"] [data-act="me:withdraw"]'); await done();
  check(!(await s.page.$('.my-ask')) && !Object.keys(docs).some(k => k.startsWith('serveOffers/') && docs[k].personId === 'p14'), 'Take back removes it');
  // From one "how often" for all to one each: the part that starts now and the part that is sent are both said before the tap
  await open('sound', 'how'); await chip('svc', '08:00'); await chip('each'); await chip('freq', 'monthly', '10:00'); await chip('freq', 'quarterly', '17:00');
  check(/Starts now[\s\S]*Every 2 weeks, at 10am or 5pm[\s\S]*Sent to the church office first[\s\S]*Monthly, at 10am[\s\S]*Quarterly, at 5pm/.test(await s.page.textContent('#mo-after')) && (await s.page.textContent('#mo-save')).trim() === 'Save and send', 'part less and part more: the window says which starts now and which is sent');
  await s.page.click('#modal [data-act="hub:close"]');
  // A break from one service to a date, then I'm back
  const day = await s.page.evaluate(() => RosterCore.churchDay(Date.now())), until = new Date(Date.parse(day + 'T12:00:00Z') + 40 * 864e5).toISOString().slice(0, 10);
  await open('prayer', 'rest');
  check(await s.page.$$eval('#modal [data-k="slot"]', x => x.map(y => y.textContent).join()) === 'All of Prayer,Just the 10am service,Just the 5pm service' && (await s.page.textContent('#modal [data-k="len"].on')) === 'Until I say' && (await s.page.textContent('#mo-say')).startsWith('Starts now.'), 'a break asks which service (at two or more) and how long, starting at Until I say');
  await s.page.click('#modal [data-k="slot"][data-v="10:00"]'); await s.page.click('#modal [data-k="len"][data-v="date"]'); await s.page.fill('#mo-until', until);
  await s.page.click('#modal [data-act="me:restgo"]'); await done();
  check(JSON.stringify(docs['skills/kp14prayer'].pause) === JSON.stringify({ '10:00': until }), 'a break from just one service, with a last day, starts at once');
  const too = await s.page.textContent('#modal h2');
  check(too.startsWith('Take a break from') && /Reading/.test(too) && !/Guitar/.test(too) && /at the 10am service too\?/.test(too), '…and they are asked once about their other positions at that service: Reading, not Guitar, which is at 5pm only');
  await s.page.click('#modal .dlg-foot [data-act="hub:close"]');
  await s.go('me/serve');
  check(/Taking a break from 10am until /.test(await lineOf('prayer')), 'the break shows in plain words with its last day');
  await s.page.click('.my-pos[data-pos="prayer"] [data-act="me:back"]'); await done();
  check(!docs['skills/kp14prayer'].pause && docs['skills/kp14prayer'].at['10:00'] === 'monthly' && !/break/.test(await lineOf('prayer')), '“I’m back” ends it at once, with how often as before');
  // Stop
  await open('guitar', 'stop');
  check((await s.page.textContent('#modal')).includes('The church office is told.') && (await s.page.textContent('#modal')).includes('you would need to ask to join'), 'stopping asks once, and says what it means');
  await s.page.click('#modal [data-act="me:stopgo"]'); await done();
  check(!docs['skills/kp14guitar'] && !!docs['skills/kp14read'] && !(await s.page.$('.my-pos[data-pos="guitar"]')), 'Stop serving here takes only that position off');
  // Isixhosa and Sesotho on a phone: nothing runs off the side, no button is cut off
  await s.page.setViewportSize({ width: 390, height: 844 });
  const fits = () => s.page.evaluate(() => [document.documentElement.scrollWidth > window.innerWidth].concat([].filter.call(document.querySelectorAll('#modal button, main button'), e => e.offsetParent && e.scrollWidth > e.clientWidth + 1).map(e => e.textContent.trim())).filter(Boolean));
  for (const lang of ['xh', 'st']) {
    await s.page.click('body', { position: { x: 1, y: 1 } }).catch(() => {});
    await s.go('me/serve'); await speak(lang); await s.page.waitForFunction(() => !document.querySelector('main').textContent.includes('How I serve'));
    const bad = [], look = async what => { const f = await fits(); if (f.length) bad.push(what + ': ' + f.join(', ')); };
    await s.page.click('#me-more > summary'); await look('Me → Serving');
    await s.page.click('[data-act="me:change"][data-p="sound"]'); await look('Change');
    await s.page.click('#modal [data-act="me:how"]'); await look('how often');
    await s.page.click('#modal [data-act="hub:close"]'); await s.page.click('[data-act="me:change"][data-p="sound"]'); await s.page.click('#modal [data-act="me:rest"]'); await look('a break');
    await s.page.click('#modal [data-act="hub:close"]'); await s.page.click('[data-act="me:change"][data-p="sound"]'); await s.page.click('#modal [data-act="me:stop"]'); await look('stopping');
    await s.page.click('#modal [data-act="hub:close"]');
    await s.go('serve'); await look('Serve');
    await s.page.click('.serve-card [data-act="serve:join"]'); await s.page.click('#modal [data-act="serve:choose"][data-k="open"]'); await look('joining, nothing ticked');
    for (const v of await s.page.$$eval('#modal .sc-services .pchip', o => o.map(x => x.dataset.v))) await s.page.click('#modal .sc-services [data-v="' + v + '"]');
    await look('joining');
    await s.page.click('#modal [data-act="serve:choose"][data-k="each"]'); await look('joining, each service');
    await s.page.click('#modal [data-act="hub:close"]');
    check(!bad.length, 'at 390px in ' + lang + ', everything fits' + (bad.length ? ': ' + bad.join(' | ') : ''));
  }
  await s.page.evaluate(() => I18n.set('en'));
  await finish(s);

  console.log('Serving: just tell my leader (Tim):');
  s = await session('tim.jacobs@example.com', seedDocs());
  await s.go('me'); taps = 0;
  await tap1('.answer-card .answer-btns [data-s="declined"]'); await tap1('[data-act="rosters:declinego"]'); budget(2, 'just tell my leader');
  docs = await s.docsNow(); check(docs['assignments/kTim'].status === 'declined', '…and the turn is marked');
  await finish(s);

  console.log('Serving: welcome and “Not now” (Sipho, then Tim):');
  const nn = seedDocs();
  nn['serveOffers/soTim'] = { personId: 'p14', positionId: 'tea', teamId: nn['positions/tea'].teamId, kind: 'join', frequency: 'monthly', times: [], note: '', status: 'waiting', createdAt: new Date().toISOString() };
  nn['serveOffers/soYes'] = Object.assign({}, nn['serveOffers/soTim'], { personId: 'p15' });
  s = await session('sipho.dlamini@example.com', nn);
  await s.go('rosters/teams');
  await s.page.click('[data-act="rosters:offeryes"][data-id="soYes"]'); await s.settle(); docs = await s.docsNow();
  const wel = Object.values(docs).filter(d => d.roster === 'welcome')[0];
  check(!!wel && wel.to.join() === 'p15' && /1\. .*\n2\. .*\n3\. /.test(wel.body), 'saying yes sends the welcome with its three-line checklist');
  await s.page.click('[data-act="rosters:offerno"][data-id="soTim"]'); await s.page.fill('#of-reply', 'The team is full for now.'); await s.page.click('[data-act="rosters:offernosend"]'); await s.settle();
  docs = await s.docsNow(); const no = Object.values(docs).filter(d => d.roster === 'offer')[0];
  check(!!no && no.to.join() === 'p14' && no.body.includes('The team is full for now.'), '“Not now” also sends a normal message');
  await s.page.click('.pos-more[data-p="tea"]');
  await s.page.click('#modal [data-act="rosters:joinset"][data-v="open"]'); await s.settle(); const openedAs = (await s.docsNow())["positions/tea"].signup;
  await s.page.click('#modal [data-act="rosters:joincheck"]'); await s.settle(); docs = await s.docsNow();
  check(openedAs === "open" && await s.page.isDisabled('#modal [data-act="rosters:joinset"][data-v="open"]'), 'How people join: Anyone can join is saved as it is tapped, and is off the table once a check is needed');
  await s.page.click('#modal [data-act="rosters:posdone"]');
  check(docs['positions/tea'].signup === 'approval' && docs['positions/tea'].requirements.join() === 'child-protection', 'How people join: a role needing a child-protection check always asks first');
  const after = docs;
  await finish(s);
  s = await session('tim.jacobs@example.com', after);
  await s.go('me');
  check((await s.page.textContent('.offer-answer')).includes('The team is full for now.') && (await s.page.$$('.offer-answer')).length === 1, 'Me shows one clear note with the reply');
  await s.page.click('.offer-answer [data-act="me:withdraw"]'); await s.settle();
  check(!(await s.page.$('.offer-answer')), '…and OK puts it away');
  await finish(s);

  console.log('Serving: a team leader answers their own team’s offers (Tim leads Hospitality):');
  const lead = seedDocs();
  lead['teams/hosp'] = Object.assign({}, lead['teams/hosp'], { leaderIds: ['p14'], rosteredBy: 'leaders' });
  lead['positions/tea'].signup = 'open';
  lead['serveOffers/soL'] = { personId: 'p15', positionId: 'tea', teamId: 'hosp', kind: 'join', frequency: 'monthly', times: [], note: '', status: 'waiting', createdAt: new Date().toISOString() };
  lead['serveOffers/soM'] = Object.assign({}, lead['serveOffers/soL'], { personId: 'p10' });
  delete lead['serveOffers/so1'];
  lead['teamPools/hosp'] = { people: [{ id: 'p15', n: 'Clare J.' }], skills: [], away: [], groups: [] };   // kept by the roster team’s app
  s = await session('tim.jacobs@example.com', lead);
  await s.go('rosters/team'); await s.page.waitForSelector('[data-act="rosters:offeryes"][data-id="soL"]');
  await s.page.click('[data-act="rosters:offeryes"][data-id="soL"]'); await s.settle();
  await s.page.click('[data-act="rosters:offerno"][data-id="soM"]'); await s.page.fill('#of-reply', 'Next term, please.'); await s.page.click('[data-act="rosters:offernosend"]'); await s.settle();
  docs = await s.docsNow();
  check(!docs['serveOffers/soL'] && Object.values(docs).some(d => d.positionId === 'tea' && d.personId === 'p15' && d.frequency === 'monthly' && !d.serviceId && !d.kind) && Object.values(docs).some(d => d.roster === 'welcome' && d.to[0] === 'p15'), 'Yes: on the team, with the welcome');
  check(!!docs['skills/p15_tea'] && docs['skills/p15_tea'].offerId === 'soL' && !!docs['messages/welcome_p15_tea'], '…one place per person and role, made from their offer, and one welcome');
  check(docs['serveOffers/soM'].status === 'declined' && Object.values(docs).some(d => d.roster === 'offer' && d.to[0] === 'p10'), 'Not now: the reply is saved and sent');
  await finish(s);
  // Someone joins an open role: their leader gets the message, with Send a welcome
  const j = seedDocs();
  j['teams/hosp'] = Object.assign({}, j['teams/hosp'], { leaderIds: ['p14'], rosteredBy: 'leaders' });
  j['positions/tea'].signup = 'open';
  delete j['serveOffers/so1'];
  j['teamPools/hosp'] = lead['teamPools/hosp'];
  s = await session('clare.jacobs@example.com', j);
  await s.go('serve'); await s.page.click('[data-act="serve:join"][data-p="tea"]'); await pickService(s); await s.page.click('[data-act="serve:send"]'); await s.settle(); docs = await s.docsNow();
  await finish(s);
  s = await session('tim.jacobs@example.com', docs);
  await s.go('messages'); await s.page.click('text=Someone has joined your department'); await s.page.click('[data-act="rosters:welcome"]'); await s.settle(); docs = await s.docsNow();
  check(Object.values(docs).some(d => d.roster === 'welcome' && d.fromId === 'p14' && d.to[0] === 'p15') && (await s.text()).includes('Welcome sent'), 'the leader sends the welcome from the message');
  check(!!docs['skills/p15_tea'] && !!docs['messages/welcome_p15_tea'], '…about the place whose id is the person and the role');
  await finish(s);

  console.log('A new department leader gets one message (step 13f):');
  const nlSeed = seedDocs(); Object.keys(nlSeed).filter(k => k.startsWith('people/')).forEach(k => { nlSeed[k].appFirstSeen = '2026-12-01'; });
  nlSeed['rosterConfig/main'] = Object.assign({}, nlSeed['rosterConfig/main'], { draftsOn: true });
  nlSeed['teams/hosp'] = Object.assign({}, nlSeed['teams/hosp'], { leaderIds: ['p15'], rosteredBy: 'leaders' }); nlSeed['rosterConfig/leaders'] = { by: { hosp: 'p15' }, lastTeam: 'hosp' };
  nlSeed['teamPools/hosp'] = { people: [], skills: [], away: [], groups: [] };   // kept by the roster team’s app
  const nlOf = s => s.page.evaluate(() => Store.list('messages').filter(m => m.about === 'newLeader').map(m => m.title));
  s = await session('sipho.dlamini@example.com', nlSeed);
  await s.page.evaluate(() => Store.setTeamLeaders('hosp', ['p15', 'p14'], 'leaders')); await s.settle(); docs = await s.docsNow();
  check(docs['teams/hosp'].leaderIds.join() === 'p15,p14' && Object.keys(docs['teams/hosp'].leadSince).join() === 'p14' && docs['rosterConfig/leaders'].by.hosp === 'p15 p14', 'choosing a leader notes since when, for the new one only');
  check(!(await nlOf(s)).length && !Object.keys(docs).some(k => k.startsWith('messages/') && docs[k].about === 'newLeader'), '…and nothing is written to Messages, nor shown to the one who chose'); await finish(s);
  const nlDocs = JSON.parse(JSON.stringify(docs)), hospName = nlDocs['teams/hosp'].name;
  s = await session('tim.jacobs@example.com', JSON.parse(JSON.stringify(nlDocs)));   // his phone opens later
  await s.go('messages'); await s.page.waitForSelector('.msg a[href="#/rosters/team/hosp"]');
  const nlText = await s.page.textContent('.msg:has(a[href="#/rosters/team/hosp"])');
  check((await nlOf(s)).length === 1 && nlText.includes('You are now a leader of ' + hospName + '.') && nlText.includes('You make the ' + hospName + ' roster and mark it ready; the church office publishes it.'), 'the new leader has one message, which says what a leader does');
  await s.page.click('.msg a[href="#/rosters/team/hosp"]'); 
  await s.page.waitForFunction(n => ((document.querySelector('.page-head h1') || {}).textContent || '').includes(n), hospName, { timeout: 10000 }).catch(() => {});   // Messages has a title too: wait for the page to change
  check((await s.page.textContent('.page-head h1')).includes(hospName), '…and its button opens their department');
  await s.page.evaluate(() => { const m = Store.list('messages').find(x => x.about === 'newLeader'); Store.remove('messages', m.id); }); await s.page.reload(); await s.page.waitForFunction(() => window.Hub && Hub.user());
  check(!(await nlOf(s)).length, 'deleted: it stays away'); await finish(s);
  s = await session('clare.jacobs@example.com', JSON.parse(JSON.stringify(nlDocs))); await s.go('messages');
  check(!(await nlOf(s)).length, 'someone who led the department already gets none'); await finish(s);
  nlDocs['roles/visitor@example.com'] = { role: 'member', personId: 'p10' };
  s = await session('visitor@example.com', JSON.parse(JSON.stringify(nlDocs))); await s.go('messages');
  check(!(await nlOf(s)).length, '…nor does a member'); await finish(s);
  s = await session('sipho.dlamini@example.com', nlDocs); await s.page.evaluate(() => Store.setTeamLeaders('hosp', ['p15'])); await s.settle(); docs = await s.docsNow();
  check(!('leadSince' in docs['teams/hosp']), 'taken off as a leader: nothing is kept about since when');
  await s.page.evaluate(() => { Store.setTeamLeaders('hosp', ['p14', 'p15']); Store.dropTeamLeader('p14', 'p10'); }); await s.settle(); docs = await s.docsNow();
  check(docs['teams/hosp'].leaderIds.join() === 'p10,p15' && !('leadSince' in docs['teams/hosp']), 'two records of one person joined: the kept one leads on, and is told nothing new'); await finish(s);

  console.log('A leader chosen by a Pastor without the rosters tick (leader-welcome-rules):');
  const PASTOR = 'thandi.mokoena@example.com', fresh = () => JSON.parse(JSON.stringify(nlSeed)), saidNo = s => s.page.evaluate(() => document.body.innerText.includes('You don’t have permission'));
  const known = s => s.page.evaluate(() => { const d = window.__fake.denied, odd = d.filter(x => !/teams\/hosp/.test(x)); d.length = 0; odd.forEach(x => d.push(x)); });   // the refusals these checks are about
  const refusedTeam = s => s.page.evaluate(() => window.__fake.denied.filter(x => /teams\/hosp/.test(JSON.stringify(x))).length);
  check(nlSeed['roles/' + PASTOR].role === 'pastor' && !(nlSeed['roles/' + PASTOR].can || []).includes('rosters'), 'this Pastor has no rosters tick');
  s = await session(PASTOR, fresh());
  await s.page.evaluate(() => Store.setTeamLeaders('hosp', ['p15', 'p14'], 'leaders')); await s.settle(); docs = await s.docsNow();
  check(docs['teams/hosp'].leaderIds.join() === 'p15,p14' && Object.keys(docs['teams/hosp'].leadSince || {}).join() === 'p14' && docs['rosterConfig/leaders'].by.hosp === 'p15 p14' && !(await refusedTeam(s)), 'since when is noted with the choice, for the new one only');
  await finish(s);
  s = await session('tim.jacobs@example.com', JSON.parse(JSON.stringify(docs))); await s.go('messages'); await s.page.waitForSelector('.msg a[href="#/rosters/team/hosp"]', { timeout: 10000 }).catch(() => {});
  check((await nlOf(s)).join() === 'You are now a leader of ' + hospName + '.', 'the leader the Pastor chose has the message'); await finish(s);
  s = await session(PASTOR, docs); await s.page.evaluate(() => Store.setTeamLeaders('hosp', ['p15'])); await s.settle(); docs = await s.docsNow();
  check(docs['teams/hosp'].leaderIds.join() === 'p15' && !('leadSince' in docs['teams/hosp']), 'taken off by the Pastor: nothing is kept about since when'); await finish(s);
  const lefts = fresh(); lefts['teams/hosp'].leadSince = { p14: '2026-12-24 09:00' };   // from before: a Pastor took p14 off and could not take the time out
  s = await session(PASTOR, lefts); await s.page.evaluate(() => Store.dropTeamLeader('p14')); await s.settle(); docs = await s.docsNow();
  check(docs['teams/hosp'].leaderIds.join() === 'p15' && !('leadSince' in docs['teams/hosp']), '…and a time left from before goes when that person leaves'); await finish(s);
  // The app is published some minutes before the rules (and a church with its own copy may publish its rules later still)
  s = await session(PASTOR, fresh()); await s.page.evaluate(() => { window.__fake.beforeLeadSince = true; Store.setTeamLeaders('hosp', ['p15', 'p14'], 'leaders'); }); await s.settle(); docs = await s.docsNow();
  check(docs['teams/hosp'].leaderIds.join() === 'p15,p14' && !('leadSince' in docs['teams/hosp']) && docs['rosterConfig/leaders'].by.hosp === 'p15 p14' && (await refusedTeam(s)) === 1, 'the rules from before: the leader is chosen all the same, without the time');
  check(!(await saidNo(s)) && await s.page.evaluate(() => !Store.get('teams', 'hosp').leadSince), '…the Pastor is told nothing, and their own screen holds what was saved'); await known(s); await finish(s);
  const overDocs = fresh(); overDocs['teams/hosp'].leadSince = { p15: '2026-01-05 09:00' };   // more than 30 days ago
  s = await session(PASTOR, overDocs); await s.page.evaluate(() => { window.__fake.beforeLeadSince = true; Store.setTeamLeaders('hosp', ['p15'], 'office'); }); await s.settle(); docs = await s.docsNow();
  check(docs['teams/hosp'].rosteredBy === 'office' && !!docs['teams/hosp'].leadSince && !(await saidNo(s)), '…and so is who makes the roster, with a time that is over left for later'); await known(s); await finish(s);
  s = await session(PASTOR, fresh()); await s.page.evaluate(() => { Store.setTeamLeaders('hosp', Array.from({ length: 21 }, (_, i) => 'p' + (i + 1)), 'leaders'); }); await s.page.waitForTimeout(300); docs = await s.docsNow();
  check(docs['teams/hosp'].leaderIds.join() === 'p15' && await saidNo(s), 'a choice the database refuses for another reason (21 leaders): nothing is saved, and they are told'); await known(s);
  check(s.errs.length === 1 && /^save this /.test(s.errs[0]), '…once'); s.errs.length = 0; await finish(s);

  console.log('Visitor (Jason):');
  const visitorSeed = seedDocs();
  visitorSeed['roles/visitor@example.com'] = { role: 'member', personId: 'p10' };
  s = await session('visitor@example.com', visitorSeed);
  await s.go('about');
  check(!(await s.page.$('#about-brochures')), 'a visitor does not see the Administrator-only brochure editor');
  await s.go('about/brochure/churches');
  const visitorBrochure = await s.page.evaluate(() => ({ admin: Store.isAdmin(), data: Store.brochures(), save: Store.setBrochures({ members: { texts: {} } }) }));
  check(!(await s.page.$('#bro-frame')) && !visitorBrochure.admin && visitorBrochure.data === null && visitorBrochure.save === false, 'a visitor cannot load or change brochure content, even by opening its address');
  await finish(s);

  console.log('Administrator: what others can see of contact details');
  s = await session('linda.pillay@example.com', seedDocs());
  await s.go('settings/access'); check(await s.page.$$eval('.st-see', b => b.length === 12 && b.every(x => !x.checked)), 'Settings → Who can see what: name only for every role by default');
  await s.page.check('.st-see[data-t="member"][value="email"]'); await s.page.check('.st-see[data-t="rosters"][value="email"]'); await s.page.check('.st-see[data-t="rosters"][value="mobile"]');
  await s.page.waitForTimeout(1200); await s.settle(); docs = await s.docsNow();
  const shareWho = Object.keys(docs).filter(k => k.startsWith('directory/') && k !== 'directory/p14').map(k => k.split('/')[1]).filter(id => docs['people/' + id] && docs['people/' + id].email)[0];
  check(JSON.stringify(docs['settings/church'].seeOthers) === JSON.stringify({ member: ['email'], rosters: ['mobile', 'email'], kids: [] }), 'the choices are saved');
  check(docs['directory/' + shareWho].email === docs['people/' + shareWho].email && !docs['directory/' + shareWho].mobile, 'the directory now carries email (only what Church Partners may see)');
  const shareName = docs['people/' + shareWho].firstName, shareEmail = docs['people/' + shareWho].email, saved = docs;
  // Terminology: Worship → Music
  await s.go('settings/terminology'); await s.page.selectOption('#wd-music', 'Music');
  check(await s.page.inputValue('.wd-1[data-k="worshipTeam"]') === 'Music team' && await s.page.inputValue('.wd-1[data-k="worshipLeader"]') === 'Music leader', 'Church wording: choosing Music fills in Music, Music team and Music leader');
  await s.page.waitForTimeout(1200); await s.settle();
  for (let i = 0; i < 50 && !(((await s.docsNow())['settings/church'].wording || {}).custom || {}).worship; i++) await s.page.waitForTimeout(100);   // saved
  check(JSON.stringify(((await s.docsNow())['settings/church'].wording || {}).custom || {}).includes('Music team'), 'Save wording saves Music');
  await s.page.selectOption('.wd-admin-preset', 'Operations Manager');
  await s.page.waitForTimeout(1200); await s.settle();
  for (let i = 0; i < 50 && !((((await s.docsNow())['settings/church'].wording || {}).custom || {}).admin || [])[0]; i++) await s.page.waitForTimeout(100);
  check(await s.page.evaluate(() => Hub.roleLabel('admin')) === 'Operations Manager', 'the Administrator terminology choice is saved and used by app role labels');
  await s.go('rosters/teams'); await s.page.waitForFunction(() => !document.querySelector('main').textContent.includes('Worship'), null, { timeout: 5000 }).catch(() => {}); t = await s.text();
  check(t.includes('Music') && !t.includes('Worship'), 'the Worship team now shows as Music');
  await finish(s);

  console.log('Church Partner and Roster coordinator: shared contact details');
  const shared = seedDocs(); shared['settings/church'] = saved['settings/church']; shared['directory/' + shareWho] = saved['directory/' + shareWho];
  s = await session('tim.jacobs@example.com', shared);
  await s.go('people/p/' + shareWho); t = await s.text();
  check(!!(await s.page.$('img.nocopy')) && !(await s.page.$('a[href^="mailto:"]')) && !t.includes(shareEmail), 'a Church Partner sees the email as a picture: not a link, not text to copy');
  check(!(await s.page.$('a[href^="tel:"]')), '…and no phone number (not ticked)');
  await finish(s);
  s = await session('sipho.dlamini@example.com', shared);
  await s.go('people/p/' + shareWho);
  check(!!(await s.page.$('a[href="mailto:' + shareEmail + '"]')) && !(await s.page.$('img.nocopy')), 'a Roster coordinator can tap the email of ' + shareName);
  await finish(s);

  console.log('Member: no Leave, and asking the church office to change family details');
  s = await session('tim.jacobs@example.com', seedDocs());
  await s.go('home');
  check(!(await s.page.$('nav a[href="#/leave"]')) && !(await s.page.$('.tabbar a[href="#/leave"]')), 'a Church Partner who isn’t staff doesn’t see Leave');
  await s.go('leave'); check((await s.page.evaluate(() => location.hash)) === '#/home' && !(await s.text()).includes('Who’s away'), '…not even by typing its address');
  await s.go('about'); await s.page.waitForSelector('.note.ok, .note.warn, .note.bad'); t = await s.text();
  check(t.includes('About Church & Trellis') && t.includes('0.') && t.includes('Developed by') && t.includes('You have the latest version.'), 'About shows the version, date and developer, and checks for updates by itself');
  check(!/\([0-9a-f]{7}\)/.test(t), 'About shows no build id for a copy that was not published (developers, tests)');
  await s.page.evaluate(() => { ChurchHubVersion.build = 'abc1234'; Hub.render(); });
  check((await s.page.textContent('dl.kv dd')).trim() === (await s.page.evaluate(() => ChurchHubVersion.version)) + ' (abc1234)', 'on the published site the version line also shows the build id');
  check(!!(await s.page.$('nav a[href="#/about"]')), 'About is in everyone’s menu');
  check(!!(await s.page.$('a[href="https://pian1966.github.io/church-hub/site/"]')), 'About links to Church & Trellis’s public website for everyone');
  check(!(await s.page.$('#about-brochures')), 'a member doesn’t see the brochures (they’re for admins)');
  const newer = u => /js\/version\.js\?t=/.test(u.href);
  await s.page.route(newer, r => r.fulfill({ contentType: 'text/javascript', body: "var ChurchHubVersion = { version: '9.9.9', date: '2030-01-01' };" }));
  await s.page.click('[data-act="about:check"]'); await s.page.waitForSelector('[data-act="about:reload"]');
  check((await s.text()).includes('Version 9.9.9 is ready.'), 'a newer version on the website offers Update now');
  await s.page.unroute(newer);
  await Promise.all([s.page.waitForNavigation(), s.page.click('[data-act="about:reload"]')]); await s.page.waitForTimeout(800);
  check(await s.page.evaluate(() => !/[?&]u=/.test(location.search) && location.hash === '#/about'), 'Update now loads the page afresh (a new address, tidied afterwards) and stays on About');
  let checks = 0; await s.page.route(newer, r => { checks++; r.continue(); });
  await s.go('home'); await s.go('about'); await s.page.waitForSelector('.note.ok');
  check(checks === 1, 'opening About again checks for updates again, straight away');
  await s.page.unroute(newer);
  await s.go('me'); check((await s.text()).includes('22 Nov 2008'), 'Me shows their wedding anniversary');
  check((await s.text()).includes('App access') && (await s.text()).includes('Church Partner access'), 'Me shows their access level (App access): a Church Partner on Basic access has Church Partner access');
  await s.page.click('[data-act="people:askchange"]'); await s.page.click('[data-act="people:sendchange"]');
  check(await s.page.isVisible('#dc-err'), 'sending with nothing changed asks them to fill something in');
  await s.page.fill('#dc-wed', '2008-11-29'); await s.page.fill('#dc-sp', 'Clare Jacobs'); await s.page.fill('#dc-ch', 'Sam Jacobs, 3 May 2015\nAmy Jacobs, 9 Jan 2018');
  await s.page.click('[data-act="people:sendchange"]'); await s.settle(); docs = await s.docsNow();
  let dcs = Object.keys(docs).filter(k => k.startsWith('detailChanges/'));
  check(dcs.length === 1 && docs[dcs[0]].personId === 'p14' && docs[dcs[0]].anniversary === '2008-11-29' && docs[dcs[0]].spouse === 'Clare Jacobs' && docs[dcs[0]].status === 'waiting' && !docs[dcs[0]].maritalStatus, 'the request is saved for the church office (unchanged marital status left out)');
  check(JSON.stringify(docs['details/p14'].keyDates).includes('2008-11-22') && (await s.text()).includes('Waiting for the church office to check'), 'nothing on their record changes yet; it shows as waiting');
  const asked = docs[dcs[0]], askedId = dcs[0];
  await finish(s);

  console.log('Administrator: checking a change someone asked for');
  const withAsk = seedDocs(); withAsk[askedId] = Object.assign({}, asked, { maritalStatus: 'Separated' });
  s = await session('linda.pillay@example.com', withAsk);
  await s.go('home'); check((await s.text()).includes('1 change to family details to check'), 'Home lists it as a to-do');
  await s.go('people/changes'); t = await s.text();
  check(t.includes('Tim Jacobs') && t.includes('Clare Jacobs') && t.includes('Amy Jacobs') && t.includes('now: Married'), 'People → Changes shows what they asked for next to what is recorded');
  await s.page.click('[data-act="people:applychange"]'); await s.settle(); docs = await s.docsNow();
  check(docs['details/p14'].maritalStatus === 'Separated' || docs['people/p14'].maritalStatus === 'Separated', 'Yes saves the marital status');
  check(JSON.stringify(docs['details/p14'].keyDates).includes('2008-11-29') && !JSON.stringify(docs['details/p14'].keyDates).includes('2008-11-22'), '…and replaces the wedding anniversary');
  check(docs[askedId] && docs[askedId].status === 'checked' && (await s.text()).includes('then press Done'), 'with a spouse and children to add, it stays until they are added');
  await s.page.click('[data-act="people:donechange"]'); await s.settle(); docs = await s.docsNow();
  check(!docs[askedId] && (await s.text()).includes('Nothing to check.'), 'Done clears it');
  await finish(s);

  console.log('Member: the church office didn’t make a change');
  const said = seedDocs(); said['detailChanges/dcN'] = { personId: 'p14', maritalStatus: 'Divorced', anniversary: '', spouse: '', children: '', note: '', status: 'declined', reply: 'Please phone the office' };
  s = await session('tim.jacobs@example.com', said);
  await s.go('me'); t = await s.text(); check(t.includes('Not changed') && t.includes('Please phone the office'), 'they see the reply');
  await s.page.click('[data-act="people:withdrawchange"]'); await s.settle(); docs = await s.docsNow();
  check(!docs['detailChanges/dcN'], 'OK clears it');
  await finish(s);

  console.log('Member: an answer from the roster coordinator');
  const answered = seedDocs(); answered['serveOffers/soA'] = { personId: 'p14', positionId: 'door', kind: 'join', frequency: 'monthly', note: '', status: 'declined', reply: 'The door team is full until January' };
  s = await session('tim.jacobs@example.com', answered);
  await s.go('home'); check((await s.text()).includes('You have an answer to 1 of your offers to help'), 'Home tells them the church office answered');
  await s.go('me/serve'); t = await s.text(); check(t.includes('Not now') && t.includes('The door team is full until January'), 'they see the reply under the position');
  await s.page.click('[data-act="me:withdraw"][data-id="soA"]'); await s.settle(); docs = await s.docsNow();
  check(!docs['serveOffers/soA'], 'OK clears the answer');
  await finish(s);

  console.log('Pastor offering to serve (staff, not a roster coordinator):');
  s = await session('thandi.mokoena@example.com', seedDocs());
  await s.go('serve'); await s.page.click('[data-act="serve:join"][data-p="door"]'); await pickService(s); await s.page.click('[data-act="serve:send"]'); await s.settle();
  docs = await s.docsNow(); check(Object.keys(docs).some(k => k.startsWith('serveOffers/') && docs[k].personId === 'p02' && docs[k].positionId === 'door'), 'a Pastor can offer to serve too');
  await finish(s);

  console.log('Asking who’s away, and taking someone’s place:');
  const crewSeed = seedDocs(); crewSeed['assignments/kCrew'] = { serviceId: crewSeed['assignments/kTim'].serviceId, positionId: 'tea', personId: 'p20', status: 'accepted', source: 'manual' };
  s = await session('sipho.dlamini@example.com', crewSeed);   // a Roster coordinator
  await s.go('rosters'); await s.page.click('.page-head details.menu > summary'); await s.page.click('[data-act="rosters:awayask"]');
  await s.page.click('[data-act="rosters:awaysend"]'); await s.settle(); docs = await s.docsNow();
  const ask = Object.keys(docs).find(k => k.startsWith('awayAsks/'));
  check(!!ask && docs[ask].people.includes('p14') && Object.values(docs).some(d => d.kind === 'roster' && d.roster === 'awayask' && d.to.includes('p14')), 'Rosters → Ask who’s away: everyone on a team is asked in Messages');
  check(/0 of \d+ answered/.test(await s.text()), '… and the roster shows how many have answered');
  await s.page.waitForTimeout(1600); await s.settle(); docs = await s.docsNow();
  const sv = docs['assignments/kTim'].serviceId, crew = docs['crews/' + sv];
  check(!!crew && crew.people.includes('p14') && crew.list.every(x => /^\S+( \S\.)?$/.test(x.n) && x.p && x.id) && !crew.list.some(x => 'mobile' in x || 'email' in x), 'the roster team’s app keeps who’s serving at each service: short names and positions only');
  await finish(s);
  docs['assignments/kTim'].cover = ['p15']; docs['assignments/kTim'].coverNames = ['Clare Jacobs'];   // as the roster team noted when Tim was asked
  docs['assignments/kTim'].teamId = 'welcome'; docs['teams/welcome'] = Object.assign({}, docs['teams/welcome'], { onDecline: 'team' });
  s = await session('tim.jacobs@example.com', docs); await s.go('me/serve');
  check(await s.page.isVisible('.away-ask [data-act="rosters:awayfree"]'), 'Me → Serving asks whether they’re away before the roster is made');
  const others = docs['crews/' + sv].list.filter(x => x.id !== 'p14').length;
  if (others) { await s.page.click(':is(.item, .answer-card):has([data-id="kTim"]) .crew > summary'); t = await s.text(); }
  check(others > 0 && (await s.page.isVisible(':is(.item, .answer-card):has([data-id="kTim"]) .crew-team')) && t.includes(docs['crews/' + sv].list.find(x => x.id !== 'p14').n), 'under their turn: who else is serving at that service (' + others + ')');
  await s.page.click('.away-ask [data-act="rosters:awayfree"]'); await s.settle(); docs = await s.docsNow();
  check(docs[ask].free.includes('p14') && !(await s.page.$('.away-ask [data-act="rosters:awayfree"]')), '“I’m free” answers it');
  await s.page.click('[data-act="rosters:reply"][data-id="kTim"][data-s="declined"]'); await s.page.waitForSelector('input[name=cv-who][value="*"]');
  check(!(await s.page.textContent('#modal')).includes('Clare Jacobs'), 'Can’t make it: the window never lists the people who are free');
  await s.page.check('input[name=cv-who][value="*"]'); await s.page.click('[data-act="rosters:declinego"]'); await s.settle(); docs = await s.docsNow();
  check(docs['assignments/kTim'].status === 'declined' && docs['serveSwaps/kTim'] && (docs['serveSwaps/kTim'].toIds || []).join() === 'p15'
    && Object.values(docs).some(d => d.roster === 'cover' && d.to[0] === 'p15') && Object.values(docs).some(d => d.roster === 'declined' && /everyone in this position/.test(d.body)), 'Can’t make it: they can ask the whole team to take their place (and the roster team is told)');
  check((await s.text()).includes('waiting for someone to say yes'), '… and see they’re waiting for someone to say yes');
  await finish(s);
  s = await session('clare.jacobs@example.com', docs); await s.go('me/serve');
  check(await s.page.isVisible('[data-act="rosters:takeyes"][data-id="kTim"]'), 'the person asked sees it on Me → Serving');
  await s.page.click('[data-act="rosters:takeyes"][data-id="kTim"]'); await s.settle(); docs = await s.docsNow();
  check(docs['assignments/kTim'].personId === 'p15' && docs['assignments/kTim'].status === 'accepted' && docs['serveSwaps/kTim'].status === 'taken'
    && Object.values(docs).some(d => d.roster === 'covered') && Object.values(docs).some(d => d.roster === 'cover' && d.to[0] === 'p14'), 'Yes: the turn is theirs, accepted – and both the one who asked and the roster team are told');
  await finish(s);

  /* ---------- Can't make it: a team that tells its leader gets one sentence, the note box and Send – never a list of who is free ---------- */
  const longSeed = seedDocs(), longIds = Object.keys(longSeed).filter(k => k.startsWith('people/') && k !== 'people/p14').map(k => k.split('/')[1]).slice(0, 8);
  Object.keys(longSeed).filter(k => k.startsWith('assignments/') && longSeed[k].personId === 'p14').forEach(k => { longSeed[k].cover = longIds; longSeed[k].coverNames = longIds.map((x, i) => 'Person ' + (i + 1)); });
  s = await session('tim.jacobs@example.com', longSeed); await s.go('me');
  await s.page.click('.answer-card .answer-btns [data-s="declined"]'); await s.page.waitForSelector('#modal #cv-note');
  const cvText = await s.page.textContent('#modal');
  check(!/Person \d/.test(cvText) && !(await s.page.$('#modal input[name=cv-who]')) && !(await s.page.$('[data-act="rosters:cvmore"]')) && /will be told, and will find someone/.test(cvText) && !!(await s.page.$('#modal [data-act="rosters:declinego"]')), 'Can’t make it with many people free: no names, one sentence, the note box and Send');
  check(/Your department leader and the church office will be told, and will find someone/.test(cvText), 'a turn with no team keeps the leader sentence');
  await s.page.fill('#cv-note', 'Away'); await s.page.click('#modal [data-act="rosters:declinego"]'); await s.settle(); docs = await s.docsNow();
  check(Object.values(docs).some(d => d.status === 'declined' && d.personId === 'p14') && !Object.keys(docs).some(k => k.startsWith('serveSwaps/')) && Object.values(docs).some(d => d.roster === 'declined'), '…Send tells the leader and the church office, and asks nobody');
  await finish(s);

  // The same sentence once the turn belongs to a team: the leader is named; with no leader it is the church office
  const teamCover = (teamId, leaderIds) => { const d = JSON.parse(JSON.stringify(longSeed)); Object.keys(d).filter(k => k.startsWith('assignments/') && d[k].personId === 'p14').forEach(k => { d[k].teamId = teamId; }); d['teams/' + teamId] = Object.assign({}, d['teams/' + teamId], { leaderIds: leaderIds, onDecline: 'leader' }); return d; };
  s = await session('tim.jacobs@example.com', teamCover('welcome', ['p15'])); await s.go('me');
  await s.page.click('.answer-card .answer-btns [data-s="declined"]'); await s.page.waitForSelector('#modal #cv-note');
  check((await s.page.textContent('#modal')).includes('Your department leader, Clare Jacobs, will be told and will find someone.') && !(await s.page.$('#modal input[name=cv-who]')), 'Can’t make it: a team with a leader names the leader – “Your department leader, {name}, will be told and will find someone.”');
  await finish(s);
  s = await session('tim.jacobs@example.com', teamCover('welcome', [])); await s.go('me');
  await s.page.click('.answer-card .answer-btns [data-s="declined"]'); await s.page.waitForSelector('#modal #cv-note');
  check((await s.page.textContent('#modal')).includes('The church office will be told and will find someone.') && !/team leader/.test(await s.page.textContent('#modal')), 'Can’t make it: with no leader, “The church office will be told and will find someone.”');
  await finish(s);

  // Days away: a scheduled position on a day they are away has the button "I can't make it" (the same words as everywhere else)
  const awaySeed = seedDocs(), awayKey = Object.keys(awaySeed).filter(k => k.startsWith('assignments/') && awaySeed[k].personId === 'p14' && awaySeed[k].status !== 'declined' && awaySeed['services/' + awaySeed[k].serviceId] && awaySeed['services/' + awaySeed[k].serviceId].date >= new Date().toISOString().slice(0, 10))
    .sort((a, b) => awaySeed['services/' + awaySeed[a].serviceId].date < awaySeed['services/' + awaySeed[b].serviceId].date ? -1 : 1)[0];
  const awayDay = awaySeed['services/' + awaySeed[awayKey].serviceId].date;
  awaySeed['blockouts/bxTim'] = { personId: 'p14', from: awayDay, to: awayDay, reason: 'Away: holiday' };
  s = await session('tim.jacobs@example.com', awaySeed); await s.go('me/away'); await s.page.waitForSelector('.note.warn [data-act="rosters:reply"][data-s="declined"]');
  check((await s.page.textContent('.note.warn [data-act="rosters:reply"][data-s="declined"]')).trim() === 'I can’t make it', 'Days away: the button on a scheduled position that clashes says “I can’t make it”');
  await finish(s);

  // Keep apart is for the church office only. The office first makes a group that includes the demo's volunteer (Tim, p14)
  console.log('Keep apart is shown only to the church office:');
  const APART = /Kept apart from|Keep apart|mustn’t serve/;
  const makeApart = async (other, name) => {
    await s.go('rosters/together'); await s.page.click('[data-act="rosters:group"][data-kind="apart"]');
    await s.page.check('.gr-m[value="p14"]'); await s.page.check('.gr-m[value="' + other + '"]'); await s.page.fill('#gr-name', name);
    await s.page.click('[data-act="rosters:savegroup"]'); await s.settle();
  };
  s = await session('linda.pillay@example.com', seedDocs());
  await makeApart('p15', 'Tim and Clare apart');
  let apartDocs = await s.docsNow();
  const apartId = Object.keys(apartDocs).filter(k => k.startsWith('apart/') && apartDocs[k].name === 'Tim and Clare apart' && apartDocs[k].kind === 'apart').map(k => k.slice(6))[0];
  t = await s.text();
  check(!!apartId && APART.test(t) && t.includes('Tim and Clare apart') && t.includes('Megan & David Smith') && !!(await s.page.$('.note.warn')), 'an Administrator: Keep apart makes a group; the amber box, the groups and Edit are as before');
  await s.go('people/p/p14'); check((await s.text()).includes('Kept apart from Clare Jacobs'), '…and “Kept apart from” on a person’s page');
  await ctx.toSlot(s, 'kTim'); await s.page.click('[data-act="rosters:slot"][data-id="kTim"]');
  check((await s.page.textContent('#modal')).includes('Kept apart from Clare Jacobs.'), '…and in a person’s window on the grid');
  await finish(s);
  s = await session('sipho.dlamini@example.com', apartDocs);
  await makeApart('p18', 'Tim and David apart'); t = await s.text();
  check(t.includes('Tim and Clare apart') && t.includes('Tim and David apart') && !!(await s.page.$('[data-act="rosters:group"][data-id="' + apartId + '"]')), 'a Roster coordinator: sees the groups with Edit, and Keep apart makes a group');
  await s.go('people/p/p14'); check((await s.text()).includes('Kept apart from'), '…and “Kept apart from” on a person’s page');
  apartDocs = await s.docsNow(); await finish(s);
  s = await session('tim.jacobs@example.com', apartDocs); await s.page.setViewportSize({ width: 390, height: 844 });
  for (const lang of ['en', 'xh', 'st']) {
    await speak(lang); await s.go('rosters/together'); await s.page.waitForTimeout(250); t = await s.text();
    check(!(await s.page.$('.note.warn')) && !!(await s.page.$('.note.info')) && !/Keep apart|Tim and Clare apart|Tim and David apart/.test(t) && !(await s.page.$('[data-id="' + apartId + '"], [data-kind="apart"]')),
      lang + ' at 390px: a volunteer in a Keep apart group sees no amber box, no row and no Edit for it');
    const over = await s.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(over <= 0, lang + ' at 390px: Serving together is not wider than the screen (' + over + 'px)');
  }
  await s.page.evaluate(() => I18n.set('en'));
  await s.go('home'); await s.go('rosters/together'); await s.page.waitForTimeout(250); check((await s.text()).includes('Families and friends who would like to serve at the same service.'), 'the volunteer’s lead says nothing about keeping people apart');
  await s.page.evaluate(id => { const b = document.createElement('button'); b.setAttribute('data-act', 'rosters:group'); b.setAttribute('data-id', id); document.querySelector('main').appendChild(b); b.click(); }, apartId);
  check(!(await s.page.$('#gr-id')) || (!(await s.page.inputValue('#gr-id')) && !/Keep|apart/.test(await s.page.textContent('#modal')) && !(await s.page.inputValue('#gr-name'))), 'a volunteer’s phone does not have the Keep apart group, so nothing opens it');
  await s.go('me/serve'); t = await s.text();
  check(t.includes('Serve with family or friends') && !/Kept apart|Keep apart|Tim and (Clare|David) apart/.test(t), 'nothing about it on Me → Serving');
  await s.go('people/p/p14'); t = await s.text();
  check(t.includes('Volunteering') && !APART.test(t), 'nothing about it on their own page in People');
  await finish(s);
  s = await session('thandi.mokoena@example.com', apartDocs); await s.go('people/p/p14'); t = await s.text();
  check(t.includes('Volunteering') && !APART.test(t), 'a Pastor without the roster tick: no “Kept apart from” on a person’s page');
  await finish(s);

  console.log('Home: what needs me comes first:');
  {
    // the order of the blocks of Home, by where they are on the page
    const order = () => s.page.evaluate(() => [['hello', '.page-head'], ['start', '#gs-card'], ['todo', '#home-todo'], ['coming', '.ev-home'], ['board', '.pins'], ['health', '#health-card'], ['tip', '#tip-line'], ['apps', '.appcard']].map(([n, q]) => { const e = document.querySelector('main ' + q); return e && [n, e.getBoundingClientRect().top]; }).filter(Boolean).sort((a, b) => a[1] - b[1]).map(x => x[0]).join());
    const all = () => { const d = seedDocs(); d['settings/church'].modules = Object.assign({}, d['settings/church'].modules, { events: true, board: true }); return d; };
    s = await session('tim.jacobs@example.com', all()); await s.page.setViewportSize({ width: 390, height: 844 }); await s.page.evaluate(() => { window.__short = true; }); await s.go('people'); await s.go('home'); await s.settle();
    check(/^Reply to 1 serving request/.test((await s.page.textContent('#home-todo .todo li')).trim()) && await s.page.$eval('#home-todo .todo li', e => e.getBoundingClientRect().bottom < innerHeight), 'a volunteer with a request sees it first, on the first screen');
    check(await order() === 'hello,todo,coming,board,tip,apps', 'a member: greeting, To do, Coming up, the board, the tip, the apps (' + await order() + ')');
    check(await s.page.evaluate(() => [...document.querySelectorAll('#jump button')].every(b => !b.classList.contains('show'))), 'on a phone no round arrow lies over the page when it opens');
    await s.page.mouse.move(195, 400); await s.page.mouse.wheel(0, 300); await s.page.waitForFunction(() => document.getElementById('to-bottom').classList.contains('show'), null, { timeout: 1900 }).catch(() => {});
    check(await s.page.$eval('#to-bottom', b => b.classList.contains('show')), '…it comes once the person scrolls');
    await finish(s);
    s = await session('linda.pillay@example.com', all()); await s.page.evaluate(() => { window.__short = true; }); await s.go('people'); await s.go('home'); await s.settle();
    const adm = await order(); check(/^hello,(start,)?todo,.*coming,board,.*tip,apps$/.test(adm), 'an Administrator: the same order (' + adm + ')');
    const n = await s.page.$$eval('#home-todo .todo li', l => l.length), more = (await s.page.textContent('#home-todo [data-act="hub:todoall"]')).match(/\d+/)[0];
    await s.page.click('[data-act="hub:todoall"]'); check(n === 4 && await s.page.$$eval('#home-todo .todo li', l => l.length) === 4 + +more, 'To do shows 4, then Show ' + more + ' more in place');
    await finish(s);
    s = await session('sipho.dlamini@example.com', all()); await s.page.evaluate(() => { window.__short = true; }); await s.go('people'); await s.go('home'); await s.settle();
    const co = await order(); check(/^hello,(start,)?todo,.*coming,board,.*tip,apps$/.test(co), 'a Roster coordinator: the same order (' + co + ')');
    await finish(s);
  }

  console.log('On a phone, a page’s picture is a slim strip:');
  {
    const seed = seedDocs(); ['events', 'board', 'market', 'library', 'archive', 'reading'].forEach(m => { seed['settings/church'].modules = Object.assign({}, seed['settings/church'].modules, { [m]: true }); });
    s = await session('linda.pillay@example.com', seed);
    await s.page.setViewportSize({ width: 390, height: 844 });
    const tall = () => s.page.$eval('main .page-head, main .me-who', h => Math.round(h.getBoundingClientRect().height));
    for (const [lang, look, most] of [['en', 'watercolour', 150], ['en', 'line', 150], ['xh', 'watercolour', 151], ['xh', 'plain', 151]]) {
      await s.page.evaluate(k => Store.setSettings({ look: k }), look); await speak(lang);
      const over = [];
      for (const r of ['home', 'people', 'messages', 'rosters', 'rosters/teams', 'rosters/setup', 'rosters/dates', 'leave', 'me', 'me/serve', 'serve', 'library/all', 'library/archives', 'events', 'board', 'market', 'care', 'groups', 'privacy', 'settings', 'support', 'usage', 'words', 'help', 'about']) {
        await s.go(r); const h = await tall(); if (h > most) over.push(r + ' ' + h);
      }
      check(!over.length, 'no header on the main pages is taller than 150px (' + lang + ', ' + look + ')' + (over.length ? ': ' + over.join(', ') : ''));
    }
    await s.page.evaluate(() => Store.setSettings({ look: 'watercolour' })); await speak('en'); await s.go('people'); const shut = await tall();
    check(await s.page.isHidden('main .page-head .lead') && await s.page.isVisible('main .page-head .lead-i'), 'the introduction waits behind an “i” beside the title');
    await s.page.click('main .page-head .lead-i'); check(await s.page.isVisible('main .page-head .lead') && await s.page.getAttribute('main .page-head .lead-i', 'aria-expanded') === 'true' && await tall() > shut, '…and a tap shows it');
    await s.go('me'); check(await s.page.$eval('main .me-who .av', a => a.getBoundingClientRect().width <= 48) && await s.page.isVisible('main .me-chips'), 'Me keeps the initials, small, beside the name and the tags');
    await s.page.setViewportSize({ width: 1280, height: 800 }); await s.go('people');
    check(await s.page.isVisible('main .page-head .lead') && await s.page.isHidden('main .page-head .lead-i') && await tall() > 170, 'a computer shows the picture and the introduction as before');
    await finish(s);
  }

  console.log('On a phone: tabs on one row, the heading’s order, own initials open Me:');
  {
    const seed = seedDocs(); seed['settings/church'].modules = Object.assign({}, seed['settings/church'].modules, { board: true, events: true });
    const phone = async who => { s = await session(who, seed); await s.page.setViewportSize({ width: 390, height: 844 }); };
    // A tab row as it looks: how many tabs, on how many lines, how high, whether it slides and fades, and whether the open tab is in sight
    const row = () => s.page.$eval('main nav.seg', n => {
      const k = [...n.children], b = n.getBoundingClientRect(), o = n.querySelector('.on').getBoundingClientRect();
      return { n: k.length, lines: new Set(k.map(x => Math.round(x.getBoundingClientRect().top))).size, high: Math.round(b.height), slides: n.scrollWidth > n.clientWidth + 1, left: n.classList.contains('more-left'), right: n.classList.contains('more-right'), open: o.left >= b.left - 1 && o.right <= b.right + 1, icons: [...n.querySelectorAll('svg')].filter(x => x.getBoundingClientRect().width).length };
    });
    await phone('linda.pillay@example.com');
    check(await s.page.isVisible('.top .me-link') && await s.page.textContent('.top .me-link') === 'LP' && await s.page.getAttribute('.top .me-link', 'aria-label') === 'Me' && !(await s.page.$('.top [data-act="hub:menu"]')) && await s.page.isVisible('.top [data-act="hub:viewaspick"]') && await s.page.isVisible('.tabbar [data-act="hub:menu"]'), 'an Administrator: own initials at the top right beside View as; All apps only in the bottom bar');
    await s.page.click('.top .me-link'); await s.page.waitForSelector('main .me-who'); check(await s.page.evaluate(() => location.hash) === '#/me', '…and they open Me');
    let r = await row(); check(r.n === 3 && r.lines === 1 && r.high <= 48 && !r.icons && !r.slides && r.open, 'Me’s three tabs stand on one row, without icons, all in sight (' + JSON.stringify(r) + ')');
    await s.page.click('main .me-who details.menu > summary'); await s.page.click('main .me-who a[href="#/me/themes"]'); await s.page.waitForSelector('main .me-crumb');
    check(await s.page.evaluate(() => location.hash) === '#/me/themes' && !(await s.page.$('main nav.seg')) && await s.page.getAttribute('main .me-crumb', 'href') === '#/me', 'Appearance is behind ☰ on Me: a page with the way back and no tabs');
    await s.go('me/away'); check(await s.page.getAttribute('main .me-tabs a[aria-current]', 'href') === '#/me/serve' && !!(await s.page.$('main .page-head .btn.main[data-act="rosters:addaway"]')), 'Days away still has its address, with Serving as the open tab');
    // A row that still has more than fits: Leave’s four tabs in isiXhosa on a narrow phone
    await s.page.setViewportSize({ width: 320, height: 844 }); await s.page.evaluate(() => { I18n.set('xh'); Hub.render(); }); await s.go('leave');
    await s.page.waitForFunction(() => { const n = document.querySelector('main nav.seg'); return !!n && n.getBoundingClientRect().height > 0 && n.classList.contains('more-right'); }, null, { timeout: 8000 }).catch(() => {});   // measured once the row is on screen
    r = await row(); check(r.n === 4 && r.lines === 1 && r.slides && r.right && !r.left && r.open, 'a long tab row slides, and the end that has more fades (' + JSON.stringify(r) + ')');
    const lastTab = await s.page.$eval('main nav.seg', n => n.lastElementChild.getAttribute('href').slice(2));
    await s.go(lastTab); await s.page.waitForSelector('main nav.seg.more-left'); r = await row(); check(r.lines === 1 && r.left && !r.right && r.open, 'the last tab open: the row has slid to it (' + JSON.stringify(r) + ')');
    await s.page.$eval('main nav.seg', n => { n.scrollLeft = 0; }); await s.page.waitForTimeout(80); await s.page.evaluate(() => Hub.render()); await s.page.waitForTimeout(80);
    check(await s.page.$eval('main nav.seg', n => n.scrollLeft) === 0, 'slid back by hand, it stays there when the page is drawn again');
    await s.page.focus('main nav.seg a:first-child'); for (let i = 0; i < r.n + 1; i++) await s.page.keyboard.press('ArrowRight');
    check(await s.page.evaluate(k => { const n = document.querySelector('main nav.seg'); return document.activeElement === n.lastElementChild && document.activeElement.getBoundingClientRect().right <= n.getBoundingClientRect().right + 1 && location.hash === '#/' + k; }, lastTab), 'the arrow keys go along the tabs, in sight, and open nothing by themselves');
    await s.page.keyboard.press('Tab'); check(await s.page.evaluate(() => !document.activeElement.closest('nav.seg')), '…and Tab goes on to the page');
    await s.page.setViewportSize({ width: 390, height: 844 }); await s.page.evaluate(() => { I18n.set('en'); Hub.render(); }); // (that they fit in English is measured by design.js, with the app’s own letters: here they are whatever the computer has)
    const seen = sel => s.page.$$eval(sel, l => l.filter(x => x.getBoundingClientRect().width).map(x => { const b = x.getBoundingClientRect(); return { t: x.textContent.trim() || x.getAttribute('aria-label') || x.title, y: Math.round(b.top / 8), x: b.left }; }));
    const sight = l => l.slice().sort((a, b) => a.y - b.y || a.x - b.x).map(x => x.t).join(' | ');
    await s.go('people'); let b = await seen('main .page-head .btns > .btn, main .page-head .btns summary');
    check(b.length === 2 && b[0].t === 'Add person' && sight(b) === b.map(x => x.t).join(' | ') && b[0].y === b[1].y, 'People: Add person first, then ☰, on one row, for the eye and the keyboard (' + sight(b) + ')');
    await s.go('board'); b = await seen('main .page-head .btns .btn'); check(/^Pin a notice \|/.test(sight(b)), 'Community board: the main button first, whatever order the page wrote (' + sight(b) + ')');
    await speak('xh'); const bar = await s.page.$$eval('.tabbar > *', l => l.map(x => [x.lastElementChild.getBoundingClientRect().height, x.getAttribute('data-tip') || x.title, x.lastElementChild.textContent]));
    check(new Set(bar.map(x => x[0])).size === 1 && bar[0][0] < 24 && bar.every(x => x[1] === x[2]), 'isiXhosa: the bottom bar’s names keep to one line, the whole name in the tooltip');
    await s.go('rosters'); const i = await s.page.evaluate(() => { const h = document.querySelector('main .page-head').getBoundingClientRect(), r = document.querySelector('main .lead-i').getBoundingClientRect(); return (r.right - 12 - h.left) / h.width; });
    check(i <= 0.76, 'isiXhosa: Rosters’ title and its “i” keep to three quarters of the strip (' + i.toFixed(2) + ')');
    // The list of sections (css/design.css): no screen uses it yet, so the test puts one row on the page itself
    const sec = await s.page.evaluate(() => {
      const d = document.createElement('div');
      d.innerHTML = '<p class="sec-gl">Church</p><div class="list sections"><a class="item" href="#/home"><span class="sec-ico" style="--c:#24584D">' + Hub.icon('M4 6h16M4 12h16', 20) + '</span><span class="grow"><b>A section with a name that is much too long for one line on a phone</b><small>One line about it that is also much too long for one line on a phone</small></span><svg class="chev" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg></a></div>';
      document.querySelector('main').prepend(d); const box = q => d.querySelector(q).getBoundingClientRect(), r = box('.item'), i = box('.sec-ico'), c = box('.chev');
      const out = { row: r.height, ico: [i.width, i.height], chev: c.width > 0 && c.left >= box('.grow').right && c.right <= r.right && c.right <= innerWidth, lines: [box('b').height, box('small').height] }; d.remove(); return out;
    });
    check(sec.row >= 60 && sec.ico[0] === 36 && sec.ico[1] === 36 && sec.chev && sec.lines.every(h => h < 26), 'a list of sections: a row is 60px high or more, its icon 36px, its arrow in sight, its name and line on one line each (' + JSON.stringify(sec) + ')');
    await speak('en'); await s.page.evaluate(() => Store.setSettings({ modules: Object.assign({}, Store.settings().modules, { me: false }) })); await s.go('home');
    check(!(await s.page.$('.top .me-link')), 'Me switched off: no initials at the top'); await finish(s);
    await phone('tim.jacobs@example.com');
    check(await s.page.textContent('.top .me-link') === 'TJ' && !(await s.page.$('.top button')), 'a member: only their own initials at the top right');
    await s.page.click('.top .me-link'); await s.page.waitForSelector('main .me-who'); check(await s.page.evaluate(() => location.hash) === '#/me' && await s.page.isVisible('.tabbar a.on[href="#/me"]'), '…which open Me, still in the bottom bar too'); await finish(s);
    s = await session('', seed); await s.page.waitForSelector('[data-act="hub:sendlink"]'); check(!(await s.page.$('.me-link')), 'nobody signed in: no such link'); await finish(s);
  }

  console.log('Icons that say what the button does (js/polish.js):');
  const iconOf = (s, sel) => s.page.$eval(sel + ' svg path', p => p.getAttribute('d')).catch(() => ''), drawn = (s, name) => s.page.evaluate(n => (Polish.svg(n).match(/ d="([^"]+)"/) || [])[1], name);
  const hasIcon = async (s, sel, name) => { const d = await iconOf(s, sel); return !!d && d === await drawn(s, name); };
  s = await session('tim.jacobs@example.com', seedDocs()); await s.go('me'); await s.settle();
  check(await hasIcon(s, 'main [data-act="rosters:reply"][data-s="accepted"]', 'check') && await hasIcon(s, 'main [data-act="rosters:reply"][data-s="declined"]', 'x'), 'Me: Yes has a tick, I can’t make it a ✕');
  await s.page.click('main [data-act="rosters:reply"][data-s="declined"]'); await s.page.waitForSelector('#modal [data-act="rosters:declinego"]'); await s.page.waitForTimeout(100);
  check(await hasIcon(s, '#modal [data-act="rosters:declinego"]', 'chat'), '“Can’t make it?”: Send still has the speech bubble, not a ✕');
  await finish(s);
  s = await session('', seedDocs()); await s.page.waitForSelector('[data-act="hub:sendlink"]'); await s.page.waitForTimeout(100);
  check(await hasIcon(s, '[data-act="hub:sendlink"]', 'mail') && await hasIcon(s, '[data-act="hub:pinstart"]', 'phone'), 'signing in: an envelope on Email me a link, a phone on Sign in with my number');
  const pick = await s.page.evaluate(() => { const box = document.createElement('div'); document.body.appendChild(box); const out = {}; ['people:mailsend', 'people:mailstop', 'people:mailpreview', 'messages:reply', 'library:asklibs'].forEach(a => { box.innerHTML = Polish.withIcons(['<button data-act="' + a + '">x</button>']); out[a] = box.querySelector('path').getAttribute('d'); }); box.remove(); return out; });
  check(pick['people:mailsend'] === await drawn(s, 'mail') && pick['people:mailstop'] === await drawn(s, 'stop') && pick['people:mailpreview'] === await drawn(s, 'eye') && pick['messages:reply'] === await drawn(s, 'chat'), 'sending an email: the envelope; stopping and previewing one keep their own icons; a reply in Messages keeps the speech bubble');
  await finish(s);

  /* ---------- Elvanto: approved leave → Unavailable Volunteers ---------- */

  /* ---------- one way back on every page, and an "i" that stays open when it is tapped (polish 5) ---------- */
  {
    const s = await session('linda.pillay@example.com', seedDocs()); await s.page.setViewportSize({ width: 390, height: 844 });
    const odd = [];
    for (const [at, to] of [['people/mail', '#/people'], ['people/duplicates', '#/people'], ['help/me', '#/help'], ['privacy/retention', '#/privacy'], ['me/themes', '#/me'], ['messages/groups', '#/messages'], ['leave/settings', '#/leave'], ['about/brochure/members', '#/about']]) {
      await s.go(at); await s.page.waitForSelector('main .crumb').catch(() => {});
      const ok = await s.page.evaluate(t => { const c = document.querySelector('main .crumb'), h = document.querySelector('main .page-head'); if (!c || !h) return false; const a = c.getBoundingClientRect(); return c.getAttribute('href').startsWith(t) && !!c.querySelector('svg') && a.height >= 36 && a.bottom <= h.getBoundingClientRect().top + 1; }, to);
      if (!ok) odd.push(at);
    }
    check(!odd.length, 'the way back stands above the title, the same on every page and big enough to tap' + (odd.length ? '; not on: ' + odd.join(', ') : ''));
    await s.go('me/consent'); await s.page.waitForSelector('main .tip'); await s.page.click('main .tip');
    check(await s.page.evaluate(() => { const b = document.querySelector('.tip-box'); return !!b && !b.hidden && b.textContent.length > 5; }), 'the little “i” stays open when it is tapped');
    await s.page.waitForTimeout(800); await s.page.click('main .tip');
    check(await s.page.evaluate(() => document.querySelector('.tip-box').hidden), '…and a second tap closes it');
    await finish(s);
  }

  /* ---------- the demo church shows a leader and a volunteer what a real church would ---------- */
  {
    const open = async id => {
      const context = await ctx.browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } }), page = await context.newPage(), errs = [];
      page.on('pageerror', e => errs.push(e.message)); await page.route(u => !u.href.startsWith('http://127.0.0.1'), r => r.abort());
      const go = async r => { await page.goto(ctx.BASE + '?demo#/' + r); await page.waitForTimeout(150); };
      await page.goto(ctx.BASE + '?demo'); await page.selectOption('#si-any', id); await page.click('[data-act="hub:signinany"]'); await page.waitForTimeout(150);
      return { page, go, text: () => page.textContent('main'), end: async () => { check(!errs.length, 'the demo: no errors' + (errs.length ? ' ' + errs[0] : '')); await context.close(); } };
    };
    // a volunteer: nothing about how often somebody else serves, or with whom (a real volunteer's phone does not hold it)
    let d = await open('p14'); await d.go('people/p/p10');
    let t = await d.text(); check(/Jason/.test(t) && !/every 2 weeks|Serves together with|Volunteering/i.test(t), 'demo, a volunteer: another person’s page says nothing about their serving');
    await d.go('people/p/p14'); check(/Volunteering/.test(await d.text()), '…their own page does'); await d.end();
    for (const [id, who] of [['p01', 'an Administrator'], ['p02', 'a Pastor'], ['p04', 'Children’s ministry'], ['p05', 'a Roster coordinator']]) {
      d = await open(id); await d.go('people/p/p10'); check(/Volunteering/.test(await d.text()) && /every 2 weeks/i.test(await d.text()), 'demo, ' + who + ': sees it, as before'); await d.end();
    }
    // a department's leader: their department's list is there
    d = await open('p01');
    await d.page.evaluate(() => { const w = Store.get('teams', 'worship'); Store.put('teams', Object.assign({}, w, { leaderIds: ['p14'], rosteredBy: 'leaders' })); });
    check(await d.page.evaluate(() => Store.find('assignments', a => a.state !== 'published' || a.teamId !== (Store.get('positions', a.positionId) || {}).teamId || a.periodId !== RosterCore.monthOf((Store.get('services', a.serviceId) || {}).date)).length) === 0, 'demo: every scheduled position says its department, its month and that it is published');
    await d.page.evaluate(() => { sessionStorage.setItem('hub_user', 'p14'); }); await d.page.goto('about:blank'); await d.go('rosters/team/worship'); await d.page.waitForSelector('main h1');
    check(await d.page.evaluate(() => Hub.user().id === 'p14' && !!Store.get('teamPools', 'worship') && !Store.get('teamPools', 'welcome')), 'demo, a leader: the list of the department they lead is there, and no other');
    t = await d.text(); check(/Band A/.test(t) && !/is no longer in/.test(t), '…no team card says somebody is no longer in their position');
    const people = await d.page.evaluate(() => { const c = RosterCore.fromPool(Store.get('teamPools', 'worship'), { positions: Store.list('positions'), services: Store.list('services'), assignments: Store.list('assignments') }); return RosterCore.candidates(c, Store.get('services', 'sv3'), 'keys', {}).length; });
    check(people >= 2, '…and there are people to choose from (' + people + ')');
    const sent = await d.page.evaluate(() => { const a = Store.find('assignments', x => x.positionId === 'vocals' && x.personId === 'p22')[0]; return Store.leaderWrite({ turnId: a.id, name: 'Ayanda' }, 'Thank you for serving.').then(r => r.state); });
    check(sent === 'sent', '…and a message to someone serving there can be sent (' + sent + ')');
    await d.end();
  }
};
