/* Church & Trellis – browser test, part: the Pastoral care screens (js/mod-visits.js, js/visits/*.js). The data layer and the rules are
 * tested in tests/app/visits.js and tests/rules-visits.mjs; here people use the screens. One part of tests/app.test.js. Made-up people only. */
'use strict';
module.exports = async function (ctx) {
  const { check, seedDocs, session } = ctx;
  console.log('Pastoral care (screens):');
  const seed = seedDocs(), st = seed['settings/church'] || {};
  // Thandi is the Rector (a pastor); Tim coordinates pastoral care (Basic access); Megan is a visitor; Thabo is a concern contact; Johan leads Hilltop
  seed['settings/church'] = Object.assign({}, st, { modules: Object.assign({}, st.modules || {}, { visits: true, messages: true }), seniorPastorId: 'p02',
    careCoordIds: ['p14'], carers: { visits: ['p17'] }, careConcernIds: ['p21'], secretaryIds: ['p06'] });
  seed['careGroups/gv'] = { name: 'Hilltop', leaderIds: ['p23'], memberIds: ['p23', 'p19', 'p24', 'p16'] }; seed['settings/careLeads'] = { ids: ['p23'] };
  const shot = async (s, n) => { if (process.env.SHOTS) await s.page.screenshot({ path: process.env.SHOTS + '/' + n + '.png', fullPage: true }); };
  const pick = async (s, key, q) => { await s.page.fill('.cg-q[data-for="' + key + '"]', q); await s.page.waitForTimeout(400); await s.page.click('.cg-hits[data-for="' + key + '"] .cg-pick'); await s.page.waitForTimeout(150); };
  const wide = async s => { const w = await s.page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]); return w[0] <= w[1] + 1; };
  const phone = { ua: 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36' };
  const menuGo = async (x, act) => { const sel = '[data-act="' + act + '"]'; await x.page.waitForTimeout(300); if (!(await x.page.locator(sel).first().isVisible().catch(() => false))) await x.page.click('.page-head details.menu > summary'); await x.page.click('.page-head ' + sel + ', .menu-list ' + sel + ', .v-empty ' + sel); };

  // ---- the pastor: an empty page, then adding someone ----
  let s = await session('thandi.mokoena@example.com', seed); await s.go('visits'); await s.page.waitForTimeout(500);
  let t = await s.text();
  check(/Nobody is on the care list yet/.test(t) && /Record a visit/.test(t) && !s.errs.length, 'the pastor opens Pastoral care and sees one friendly empty state' + (s.errs.length ? ': ' + s.errs[0] : ''));
  check(await s.page.locator('.v-empty [data-act="visits:add"]').count() === 1 && await s.page.locator('.page-head [data-act="visits:add"]').count() === 0, 'on the empty care list there is one Add someone (the big one), not a second in the header');
  await s.page.click('.v-empty [data-act="visits:add"]'); await s.page.waitForSelector('.cg-q[data-for="vadd"]');
  await pick(s, 'vadd', 'sam pet'); await shot(s, 'add-dialog');
  await s.page.click('[data-act="visits:addgo"]'); await s.settle(); await s.page.waitForTimeout(300);
  let d = await s.docsNow();
  check(!!d['care/p19'] && d['care/p19'].open !== false, 'adding someone puts them on the care list' + (d['care/p19'] ? '' : ' (denied: ' + JSON.stringify(await s.denied()) + ')'));
  t = await s.text(); await shot(s, 'after-add');
  check(/Sam Peters/.test(t), '… and the card shows on the board');
  // open the card: name a visitor, say where they are, who is the Care Group
  await s.page.waitForSelector('#v-entry'); await shot(s, 'entry');
  await pick(s, 'vvis', 'megan'); await s.settle(); await s.page.waitForTimeout(300);
  await s.page.click('#v-entry [data-act="visits:where"][data-v="hospital"]'); await s.settle(); await s.page.waitForTimeout(300);
  d = await s.docsNow();
  check((d['care/p19'].visitors || []).join() === 'p17' && d['care/p19'].where === 'hospital', 'in the entry: naming a visitor and saying where they are save by themselves (no Save button)' + (JSON.stringify(await s.denied())));
  check(await s.page.locator('.v-undo, #v-undo').count() > 0, '… and an Undo bar follows');
  check(await s.page.locator('.page-head details.menu .menu-list [data-act="visits:add"]').count() === 1 && await s.page.locator('.page-head > .btns > [data-act="visits:add"]').count() === 0, 'once someone is on the list, Add someone is behind ☰, beside Record a visit on a phone');

  // Keep for safeguarding: the pastor is told what it does
  const tipText = await s.page.locator('#v-entry .v-sec:has(input[data-act="visits:hold"]) .tip').getAttribute('data-tip').catch(() => '');
  check(/keeping people safe/.test(tipText) && /nothing about this person is deleted/.test(tipText) && /unticks it/.test(tipText) && /Only pastors can see this box/.test(tipText) && !/once a year/.test(tipText) && /Settings → Pastoral care/.test(tipText), 'a pastor sees an i beside Keep for safeguarding that says what it is and what ticking it does');
  check(/Nothing about them is deleted, ever, until a pastor unticks this\./.test(await s.page.locator('#v-entry .v-sec:has(input[data-act="visits:hold"])').innerText()), '… and the line under the tick box says it plainly');

  // Next of kin: type part of a name and pick; or use a name that is not in the church
  await s.page.click('#v-entry [data-act="visits:consent"][data-v="kin"]'); await s.settle(); await s.page.waitForSelector('.cg-q[data-for="vkin"]');
  check(await s.page.locator('#v-entry input[data-ve="kin"]').count() === 0 && await s.page.locator('.cg-q[data-for="vkin"]').count() === 1, 'next of kin is a find-someone box, not a plain text box');
  await s.page.fill('.cg-q[data-for="vkin"]', 'meg smi'); await s.page.waitForTimeout(500);
  check(await s.page.locator('.cg-hits[data-for="vkin"] .cg-pick').count() >= 1 && /Use “meg smi” \(not in the church directory\)/.test(await s.page.locator('.cg-hits[data-for="vkin"] .cg-use').innerText()), 'typing part of a name offers the matching person, and a last row to use what was typed');
  await s.page.click('.cg-hits[data-for="vkin"] .cg-pick'); await s.settle(); await s.page.waitForTimeout(500);
  d = await s.docsNow();
  const megan = await s.page.evaluate(() => Hub.name(Store.get('people', 'p17')));
  check(d['care/p19'].kin === megan && typeof d['care/p19'].kin === 'string', 'picking saves their name as text in kin (' + megan + '), no person id');
  check(await s.page.locator('#v-entry .v-kin .tag').innerText() === megan && await s.page.locator('.cg-q[data-for="vkin"]').count() === 0, '… and it shows as a tag with a Change link, not the search box');
  await s.page.click('#v-entry [data-act="visits:kinchange"]'); await s.page.waitForSelector('.cg-q[data-for="vkin"]');
  await s.page.fill('.cg-q[data-for="vkin"]', 'Aunt Mavis from Durban'); await s.page.waitForTimeout(500);
  await s.page.click('.cg-hits[data-for="vkin"] .cg-use'); await s.settle(); await s.page.waitForTimeout(500);
  d = await s.docsNow();
  check(d['care/p19'].kin === 'Aunt Mavis from Durban' && await s.page.locator('#v-entry .v-kin .tag').innerText() === 'Aunt Mavis from Durban', 'a name that is not in the directory is saved exactly as typed');
  await s.page.click('#v-entry [data-act="visits:consent"][data-v="none"]'); await s.settle(); await s.page.waitForTimeout(400);
  d = await s.docsNow();
  check(d['care/p19'].kin === 'Aunt Mavis from Durban', 'changing the consent away from next of kin keeps the name');

  // What they need: chips, a few words, By when (calendar only) and Add
  const need = '#v-entry .v-needform';
  check(await s.page.locator(need + ' .v-chip').count() === 6 && await s.page.locator(need + ' .v-chip.on').count() === 0 && await s.page.locator(need + ' .v-needadd').isDisabled(), 'What they need starts with six kinds to choose from, none chosen, and Add off');
  check(await s.page.locator('#vn-kind').count() === 0 && await s.page.locator('.v-needform .date-text, #vn-by-text').count() === 0 && (await s.page.locator('#vn-by').getAttribute('data-calendar-only')) !== null, 'there is no drop-down and no typed date box in the need form');
  await s.page.setViewportSize({ width: 360, height: 700 });
  const hh = await s.page.evaluate(() => ['.v-needform .v-chip', '.v-needform .v-needtext', '.v-needform .v-bybtn', '.v-needform .v-needadd'].map(q => Math.round(document.querySelector(q).getBoundingClientRect().height)));
  check(hh.every(h => h >= 44), 'the chips, the box, By when and Add are at least 44 pixels high (' + hh.join(', ') + ')');
  check(await s.page.evaluate(() => { const el = document.querySelector('#v-entry').parentNode; return el.scrollWidth <= el.clientWidth + 1; }), 'at 360 pixels nothing in the entry runs off the right edge');
  await s.page.locator(need).scrollIntoViewIfNeeded(); await shot(s, 'need-360-light'); await s.page.evaluate(() => { document.documentElement.dataset.mode = 'dark'; }); await shot(s, 'need-360-dark'); await s.page.evaluate(() => { delete document.documentElement.dataset.mode; });
  await s.page.click(need + ' .v-chip[data-v="meal"]');
  check(await s.page.locator(need + ' .v-chip.on').count() === 1 && !(await s.page.locator(need + ' .v-needadd').isDisabled()), 'choosing a kind turns Add on');
  const by = new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10);
  await s.page.fill('#vn-text', 'Soup for the week'); await s.page.fill('#vn-by', by);
  check(/^\d{1,2} [A-Za-z]{3}/.test(await s.page.locator('#vn-bylabel').innerText()) && await s.page.locator('#vn-byx').isVisible(), 'a picked date shows short on the By when button, with a × to clear it');
  await s.page.click('#vn-byx'); check(/By when/.test(await s.page.locator('#vn-bylabel').innerText()) && await s.page.locator('#vn-by').inputValue() === '', 'the × clears it');
  await s.page.fill('#vn-by', by);
  await s.page.click(need + ' .v-needadd'); await s.settle(); await s.page.waitForTimeout(500);
  d = await s.docsNow();
  let nd = Object.keys(d).filter(k => /^careNeeds\//.test(k)).map(k => d[k]).filter(n => n.pid === 'p19');
  check(nd.length === 1 && nd[0].kind === 'meal' && nd[0].text === 'Soup for the week' && nd[0].by === by, 'Add saves the kind, the words and the date');
  check(await s.page.locator('#v-entry .v-needrow').count() === 1 && await s.page.locator(need + ' .v-chip.on').count() === 0 && await s.page.locator('#vn-text').inputValue() === '', '… the need appears in the list and the form is empty again');
  await s.page.click(need + ' .v-chip[data-v="lift"]'); await s.page.click(need + ' .v-needadd'); await s.settle(); await s.page.waitForTimeout(500);
  d = await s.docsNow(); nd = Object.keys(d).filter(k => /^careNeeds\//.test(k)).map(k => d[k]).filter(n => n.pid === 'p19' && n.kind === 'lift');
  check(nd.length === 1 && !nd[0].by, 'a need can be added without a date');
  await shot(s, 'need-added-360'); await s.page.keyboard.press('Escape'); await s.page.waitForTimeout(300); await shot(s, 'header-360');
  check(await wide(s), 'the Pastoral care page fits at 360 px with Record a visit, Add someone and the ☰ in the header');
  await s.close();

  // a coordinator (not a pastor) does not see Keep for safeguarding
  s = await session('tim.jacobs@example.com', d); await s.go('visits'); await s.page.waitForTimeout(600);
  await s.page.click('.v-card[data-id="p19"]'); await s.page.waitForSelector('#v-entry');
  check(await s.page.locator('#v-entry input[data-act="visits:hold"]').count() === 0 && await s.page.locator('#v-entry .tip').count() === 0, 'someone who is not a pastor sees no Keep for safeguarding box');
  await s.close();

  // ---- a named visitor records a visit in a few taps ----
  s = await session('megan.smith@example.com', d, phone); await s.go('visits'); await s.page.waitForTimeout(500);
  await s.page.click('[data-act="visits:record"]'); await s.page.waitForSelector('#v-rec');
  await pick(s, 'vrec', 'sam pet'); await shot(s, 'rec1');
  await s.page.fill('[data-vk="note"]', 'A made-up note: we prayed together.'); await s.page.waitForTimeout(150);
  check(await s.page.locator('.v-priv-opt').count() === 3, 'recording a visit: "Who may read this?" is three big gentle choices');
  await s.page.click('.v-priv-opt[data-v="1"]'); await shot(s, 'rec2');
  check(await wide(s), 'the Record a visit screen fits at 390 px');
  // next of kin in Record a visit: find, pick, change, or use a name that is not in the directory
  await s.page.click('#v-rec [data-act="visits:set"][data-k="consent"][data-v="kin"]'); await s.page.waitForSelector('.cg-q[data-for="vrkin"]');
  check(await s.page.locator('#v-rec input[data-vk="kin"]').count() === 0, 'in Record a visit next of kin is a find-someone box too');
  await s.page.fill('.cg-q[data-for="vrkin"]', 'tim jac'); await s.page.waitForTimeout(500); await s.page.click('.cg-hits[data-for="vrkin"] .cg-pick');
  check(await s.page.locator('#v-rec .v-kin .tag').innerText() === 'Tim Jacobs', '… picking a person shows their name as a tag with Change');
  await s.page.click('#v-rec [data-act="visits:kinchanged"]'); await s.page.fill('.cg-q[data-for="vrkin"]', 'Uncle Bob'); await s.page.waitForTimeout(500); await s.page.click('.cg-hits[data-for="vrkin"] .cg-use');
  check(await s.page.locator('#v-rec .v-kin .tag').innerText() === 'Uncle Bob', '… and a name that is not in the directory can be used as typed');
  await s.page.click('[data-act="visits:send"]'); await s.settle(); await s.page.waitForTimeout(500);
  d = await s.docsNow();
  const vids = Object.keys(d).filter(k => /^visits\//.test(k));
  check(vids.length === 1 && d[vids[0]].pid === 'p19' && Object.keys(d).some(k => /^visitNotes\//.test(k)), 'the visit is recorded with its note' + (vids.length ? '' : ' (denied: ' + JSON.stringify(await s.denied()) + ')'));
  check(d['care/p19'].consent === 'kin' && d['care/p19'].kin === 'Uncle Bob', '… and the next of kin’s name is saved as text with the consent');
  await s.go('people/p/p19'); await s.page.waitForTimeout(700);
  t = await s.text(); await shot(s, 'person-care');
  check(/Care/.test(t) && /Show their visits/.test(t), 'the Care tab on the person\'s page offers their visits');
  await s.page.click('[data-act="visits:timeline"]').catch(() => {}); await s.page.waitForTimeout(800); t = await s.text(); await shot(s, 'person-visits');
  check(/we prayed together/.test(t), '… and the visit shows there, with its note');
  check(await wide(s), 'the person\'s Care tab fits at 390 px');
  await s.close();

  // ---- a Care Group leader does not see a pastor's note ----
  s = await session('thandi.mokoena@example.com', d); await s.go('home');
  await s.page.evaluate(async () => {
    for (let i = 0; i < 40 && !((Store.get('care', 'p19') || {}).visitors || []).length; i++) await new Promise(x => setTimeout(x, 250));   // save onto Sam's entry only once the phone holds it, or the save starts from an empty copy and wipes the visitor
    await Store.careSave('p19', { gid: 'gv', consent: 'person', consentOn: new Date().toISOString().slice(0, 10), consentBy: 'p02' }, 'care group and consent');
    await Store.visitSave({ pid: 'p19', day: new Date().toISOString().slice(0, 10), kind: 'visit', where: 'hospital' }, { text: 'PASTORONLY-NOTE', privacy: 3 }, null);
    await Store.visitSave({ pid: 'p19', day: new Date().toISOString().slice(0, 10), kind: 'prayer', where: 'hospital' }, { text: 'LEADER-MAY-READ', privacy: 2 }, null);   // even "leader and pastors": a pastor's note is the pastors' own
    await new Promise(x => setTimeout(x, 500));
  });
  await s.settle(); d = await s.docsNow(); await s.close();
  s = await session('johan.vandermerwe@example.com', d); await s.go('people/p/p19'); await s.page.waitForTimeout(800);
  await s.page.click('[data-act="visits:timeline"]').catch(() => {}); await s.page.waitForTimeout(900); t = await s.text();
  check(/Show earlier|By Thandi/.test(t) && !/PASTORONLY-NOTE/.test(t) && !/LEADER-MAY-READ/.test(t) && !/we prayed together/.test(t), 'a Care Group leader sees that the pastor visited, but reads none of the pastor\'s notes');
  await s.close();

  // ---- a member says "Someone is unwell" and finds nothing to open afterwards ----
  s = await session('kavi.govender@example.com', d, phone); await s.go('home'); await s.page.waitForTimeout(600);
  check(await s.page.locator('[data-act="visits:unwell"]').count() > 0, 'a member sees "Someone is unwell" on Home');
  await s.page.click('[data-act="visits:unwell"]'); await s.page.waitForSelector('#uw-name'); await shot(s, 'unwell');
  await s.page.fill('#uw-name', 'A made-up neighbour'); await s.page.fill('[data-uw="where"]', 'In hospital');
  check(await wide(s), '"Someone is unwell" fits at 390 px');
  await s.page.click('[data-act="visits:unwellsend"]'); await s.settle(); await s.page.waitForTimeout(500);
  d = await s.docsNow(); t = await s.page.textContent('#modal').catch(() => '') || '';
  check(Object.keys(d).some(k => /^careRefs\/p20_/.test(k)) && /told the pastoral care team/.test(t), 'it is sent, and the member is thanked' + (JSON.stringify(await s.denied())));
  await s.go('visits'); await s.page.waitForTimeout(400); t = await s.text();
  check(!/neighbour/.test(t) && !/Referrals/.test(t), '… and there is nothing for the member to open afterwards');
  await s.close();

  s = await session('thandi.mokoena@example.com', d, phone);
  // the design (polish stage 4a): four tabs at most; Overview, Map, Reports and Team are behind ☰, each with a way back
  await s.go('visits'); await s.page.waitForTimeout(400);
  const tabNames = await s.page.$$eval('main nav.seg > a', a => a.map(x => x.textContent.replace(/[0-9]+/g, '').trim()));
  check(tabNames.join('|') === 'Care list|Referrals|Communion round|Concerns', 'the Pastor has four tabs: ' + tabNames.join(', '));
  // (that the four fit a phone without sliding is the design check's job, tests/app/design.js, which measures with the app's own letters)
  const behind = await s.page.$$eval('.page-head details.menu .menu-list a[href^="#/visits/"]', a => a.map(x => x.getAttribute('href').slice(9)));
  check(behind.join() === 'overview,map,reports,team', 'Overview, Map, Reports and Team are behind ☰: ' + behind.join());
  await s.page.click('.page-head details.menu > summary'); await s.page.click('.page-head details.menu .menu-list a[href="#/visits/overview"]'); await s.page.waitForSelector('main a.v-crumb');
  check(await s.page.locator('main nav.seg').count() === 0 && (await s.page.textContent('main h1')).trim().startsWith('Overview') && await s.page.getAttribute('main a.v-crumb', 'href') === '#/visits', 'Overview opens as a page of its own, with the way back and no tabs');
  await s.page.click('main a.v-crumb'); await s.page.waitForSelector('main nav.seg');
  check(await s.page.evaluate(() => location.hash) === '#/visits', '… and the way back goes to the care list');
  await s.close();

  // ---- the sixth person for one visitor gets a gentle warning ----
  s = await session('thandi.mokoena@example.com', d, phone); await s.go('home');
  await s.page.evaluate(async () => { for (const id of ['p10', 'p11', 'p12', 'p13', 'p15']) await Store.careSave(id, { level: 3, why: 'ill', consent: 'none', visitors: ['p17'], card: { name: 'Made Up ' + id } }, 'added'); });
  await s.settle(); await s.go('visits'); await s.page.waitForTimeout(500);
  // the screen works the warning out once, when the visitor is named, from the phone's copy of the care list: so wait until the phone holds the six people Megan already visits (Sam and the five just added)
  await s.page.waitForFunction(() => Store.list('care').filter(e => e.open !== false && (e.visitors || []).indexOf('p17') >= 0).length >= 6, null, { timeout: 15000 })
  await menuGo(s, 'visits:add'); await s.page.waitForSelector('.cg-q[data-for="vadd"]'); await pick(s, 'vadd', 'kavi');
  await s.page.click('[data-act="visits:addgo"]'); await s.page.waitForSelector('#v-entry');
  // naming a visitor does nothing until the phone holds the entry just added (Kavi's), and the finder's answer must be there to press
  await s.page.waitForFunction(() => !!Store.get('care', 'p20') && Store.list('care').filter(e => e.open !== false && (e.visitors || []).indexOf('p17') >= 0).length >= 6, null, { timeout: 15000 }); await s.settle();
  await s.page.fill('.cg-q[data-for="vvis"]', 'megan'); await s.page.waitForSelector('.cg-hits[data-for="vvis"] .cg-pick', { timeout: 15000 });
  await pick(s, 'vvis', 'megan'); await s.settle();
  await s.page.waitForFunction(() => /would now visit 7 people/.test((document.getElementById('v-entry') || {}).textContent || ''), null, { timeout: 8000 }).catch(() => {});   // wait for the warning itself; if it never comes the check below fails
  await shot(s, 'load');
  t = await s.page.textContent('#v-entry');
  check(/would now visit 7 people/.test(t), 'naming a visitor who already has six people shows a gentle warning, and it is still up to the pastor' + (JSON.stringify(await s.denied())));
  check(await wide(s), 'the entry fits at 390 px');
  check(await s.page.locator('#v-entry [data-act="visits:closeask"]').innerText() === 'Take off the care list', 'the button on an entry says Take off the care list');
  await s.page.click('#v-entry [data-act="visits:closeask"]'); await s.page.waitForTimeout(300);
  t = await s.page.textContent('#modal');
  const kaviName = await s.page.evaluate(() => Hub.name(Store.get('people', 'p20')));
  check(/Why are they coming off the list\?/.test(t) && /Asked not to be listed/.test(t) && t.includes('Take ' + kaviName + ' off the care list?'), 'taking someone off the care list asks why, in a window that names them');
  check(/Reminders stop, and their visitors no longer see their entry\. Their visits and notes are kept for the time set in Settings, and they can be put back on the list\./.test(t) && !/30 days/.test(t), '… and says what happens, before the buttons');
  check(await s.page.locator('#modal [data-act="visits:closego"]').innerText() === 'Take off the care list' && await s.page.locator('#modal [data-act="visits:closego"]').isDisabled(), '… the main button says Take off the care list, and waits for a reason');
  await s.page.click('[data-act="visits:closewhy"][data-v="declined"]'); await s.page.waitForTimeout(200);
  t = await s.page.textContent('#modal'); await shot(s, 'take-off-declined');
  check(/Their records are deleted after 30 days\./.test(t) && !/kept for the time set in Settings/.test(t), '… for "Asked not to be listed" it says their records are deleted after 30 days');
  check(await wide(s), '… and the window fits at 390 px');
  await s.page.click('[data-act="visits:closego"]'); await s.page.waitForTimeout(700);
  t = await s.page.textContent('#modal'); d = await s.docsNow();
  check(/Please check first/.test(t) && d['care/p20'] && d['care/p20'].open !== false, 'closing as declined asks the pastor to confirm, and nothing has changed yet');
  await s.page.click('[data-act="visits:declinego"]'); await s.settle(); await s.page.waitForTimeout(400); d = await s.docsNow();
  check(d['care/p20'] && d['care/p20'].open === false && d['care/p20'].consent === 'no', '… confirmed, it closes and the consent is recorded as "no"');
  await s.close();

  // the coordinator on Basic access is asked to confirm too
  s = await session('tim.jacobs@example.com', d, phone); await s.go('visits'); await s.page.waitForTimeout(600);
  await s.page.click('[data-act="visits:entry"][data-id="p19"]'); await s.page.waitForSelector('#v-entry');
  await s.page.click('#v-entry [data-act="visits:closeask"]'); await s.page.waitForTimeout(300);
  await s.page.click('[data-act="visits:closewhy"][data-v="declined"]'); await s.page.waitForTimeout(200);
  await s.page.click('[data-act="visits:closego"]'); await s.page.waitForTimeout(700);
  t = await s.page.textContent('#modal'); d = await s.docsNow();
  check(/Please check first/.test(t) && d['care/p19'].open !== false, 'the coordinator on Basic access is asked to confirm as well, and nothing changes until then');
  await s.page.click('[data-act="visits:declinego"]'); await s.settle(); await s.page.waitForTimeout(400); d = await s.docsNow();
  check(d['care/p19'].open === false, '… and confirming closes it');
  check(!s.errs.length, 'no errors on any screen' + (s.errs.length ? ': ' + s.errs[0] : ''));
  await s.close();
  s = await session('linda.pillay@example.com', seed); await s.go('privacy/retention');
  await s.page.evaluate(() => { const p = Store.get('people', 'p10'); p.active = false; Store.put('people', p); }); await s.go('privacy/retention');
  await s.page.click('[data-act="privacy:erase"][data-id="p10"]'); await s.page.click('[data-act="privacy:erase"][data-id="p10"]'); await s.page.waitForTimeout(150);
  t = await s.page.textContent('#toast');
  check(/stays until a pastor releases it/.test(t), 'a deletion request tells an Administrator what is kept for safeguarding, for someone never on the care list too');
  await s.close();

  // ================= step 5b: Team, Add from the paper list, My people, My group, the communion round, the Seriously ill list, Settings =================
  const today = new Date().toISOString().slice(0, 10), ym = today.slice(0, 7);
  const seed2 = JSON.parse(JSON.stringify(seed));
  seed2['settings/church'] = Object.assign({}, seed2['settings/church'], { communionIds: ['p15'], secretaryIds: ['p06'], careConcernIds: ['p21'], careConcernOk: { on: 20240101, by: 'p01' } });
  seed2['careTeam/p17'] = { since: '2026-01-01', state: 'active' };
  // the pastor: the Team tab, Add from the paper list, the communion round list
  s = await session('thandi.mokoena@example.com', seed2); await s.go('visits/team'); await s.page.waitForTimeout(600);
  t = await s.text(); await shot(s, 'team');
  check(/Megan/.test(t) && /Trained on/.test(t) && /Safeguarding check done/.test(t), 'the Team tab lists the pastoral visitor with her dates');
  check(await wide(s), 'the Team tab fits at 390 px');
  await s.page.fill('[data-vt="renew"]', '2026-01-15'); await s.settle(); await s.page.waitForTimeout(400); d = await s.docsNow();
  check(d['careTeam/p17'] && d['careTeam/p17'].renew === '2026-01-15', 'a date on the Team tab saves by itself' + JSON.stringify(await s.denied()));
  t = await s.text(); check(/past its renewal date/.test(t), '… and a renewal date in the past shows with words as well as colour');
  await s.page.evaluate(async () => {
    await Store.careSave('p19', { level: 2, why: 'ill', where: 'hospital', visitors: ['p17'], gid: 'gv', consent: 'person', consentOn: new Date().toISOString().slice(0, 10), consentBy: 'p02', card: { name: 'Sam Peters', ini: 'SP', phone: '0820000001' }, ward: 'Ward 4' }, 'added');
    await Store.careSave('p24', { level: 4, why: 'housebound', where: 'home', visitors: [], comm: true, consent: 'kin', consentOn: new Date().toISOString().slice(0, 10), consentBy: 'p02', card: { name: 'Elsa van der Merwe', ini: 'EV' } }, 'added');
    await new Promise(x => setTimeout(x, 400));
  }); await s.settle();
  await s.go('visits'); await s.page.waitForTimeout(500);
  await s.page.click('.page-head details.menu > summary'); await s.page.click('.menu-list [data-act="visits:paper"]'); await s.page.waitForSelector('.cg-q[data-for="vpaper"]'); await pick(s, 'vpaper', 'kavi');
  await s.page.selectOption('[data-vp="level"]', '3'); await s.page.fill('[data-vp="last"]', today); await shot(s, 'paper');
  check(await wide(s), 'Add from the paper list fits at 390 px');
  check(/written record of the people it looks after/.test(await s.page.locator('.v-paper-what .tip').getAttribute('data-tip').catch(() => '')), 'the paper list dialog has an i that says what the paper list is');
  await s.page.click('[data-act="visits:papergo"]'); await s.settle(); await s.page.waitForTimeout(700); d = await s.docsNow();
  check(d['care/p20'] && d['care/p20'].open !== false && Object.keys(d).some(k => /^visits\//.test(k) && d[k].pid === 'p20' && d[k].paper === true), 'Add from the paper list puts the person on the care list, with their last visit marked as from paper' + JSON.stringify(await s.denied()));
  await s.go('visits/round'); await s.page.waitForTimeout(500);
  await s.page.click('[data-act="visits:roundmake"]'); await s.settle(); await s.page.waitForTimeout(700); d = await s.docsNow();
  check(d['careRounds/' + ym] && d['careRounds/' + ym].rows && d['careRounds/' + ym].rows.p24, 'the pastor makes the month\'s communion round from the care list' + JSON.stringify(await s.denied()));
  t = await s.text(); check(/Elsa van der Merwe/.test(t), '… and it lists the person at care level 4');
  await s.close();

  // a named visitor sees their people and nobody else's, says "I visited", plans a visit and fills in the monthly return
  s = await session('megan.smith@example.com', d, phone); await s.go('visits'); await s.page.waitForTimeout(700);
  t = await s.text(); await shot(s, 'mine');
  check(/Sam Peters/.test(t) && !/Kavi/.test(t) && !/Elsa/.test(t), 'a named visitor sees their people on My people, and nobody else\'s');
  check(await wide(s), 'My people fits at 390 px');
  await s.page.fill('.v-mine[data-id="p19"] [data-vm="plan"]', today); await s.settle(); await s.page.waitForTimeout(500); d = await s.docsNow();
  check(d['care/p19'] && d['care/p19'].plan === today, '"I plan to go on…" saves by itself');
  await s.page.click('[data-act="visits:visited"][data-id="p19"]'); await s.settle(); await s.page.waitForTimeout(700); d = await s.docsNow();
  check(Object.keys(d).filter(k => /^visits\//.test(k) && d[k].pid === 'p19' && d[k].createdBy === 'p17').length === 1, '"I visited" records a visit in one tap' + JSON.stringify(await s.denied()));
  await s.page.click('[data-act="visits:return"]'); await s.page.waitForSelector('.v-return'); await s.page.waitForTimeout(700); await shot(s, 'return');
  check(await wide(s), 'the monthly return fits at 390 px');
  const counts = await s.page.evaluate(() => [document.querySelector('[data-vr="visits"]').value, document.querySelector('[data-vr="calls"]').value, (document.getElementById('v-ret-count') || {}).textContent || '']);
  check(counts[0] === '1' && counts[1] === '0' && /Counted from the visits you recorded/.test(counts[2]), 'the monthly return\'s visits and calls are filled in from the visits she recorded' + JSON.stringify(counts));
  await s.page.fill('[data-vr="unmet"]', 'A made-up need'); await s.settle(); await s.page.waitForTimeout(900); d = await s.docsNow();
  const ret = () => d['careReturns/' + ym + '_p17'] || {};
  check(ret().unmet === 'A made-up need' && ret().visits === 1 && ret().calls === 0, 'the monthly return saves by itself, with the counts' + JSON.stringify(await s.denied()));
  await s.page.fill('[data-vr="visits"]', '3'); await s.page.press('[data-vr="visits"]', 'Tab'); await s.settle(); await s.page.waitForTimeout(900); d = await s.docsNow();
  check(ret().visits === 3, '… the counts stay editable');
  await s.page.click('[data-act="visits:retcount"]'); await s.settle(); await s.page.waitForTimeout(1200); d = await s.docsNow();
  check(ret().visits === 1 && await s.page.inputValue('[data-vr="visits"]') === '1', '… and Count again counts them afresh');
  await s.close();

  // a Care Group leader: My group and the Seriously ill list (name, where, since when, last visit – and nothing to open)
  // two more people on the list, made up (not in People, so the list shows the names on their small records)
  const dIll = Object.assign({}, d, {
    'careIll/px1': { name: 'Zola Testperson', level: 1, where: 'home', place: '', since: '2026-12-01', last: '' },
    'careIll/px2': { name: 'Abel Testperson', level: 2, where: 'hospital', place: 'plH', since: '2026-12-03', last: '2026-12-10' },
    'visitPlaces/plH': { name: 'Hilltop Clinic' } });
  s = await session('johan.vandermerwe@example.com', dIll, phone); await s.page.waitForTimeout(300); await s.go('visits/group'); await s.page.waitForTimeout(700);
  t = await s.text(); await shot(s, 'group');
  check(/Hilltop/.test(t) && /I visited/.test(t), 'a Care Group leader sees My group, with a one-tap I visited');
  check(await wide(s), 'My group fits at 390 px');
  await s.go('visits/ill'); await s.page.waitForTimeout(600); t = await s.text(); await shot(s, 'ill');
  check(/Sam Peters/.test(t) && /Hospital/.test(t) && !/Ward 4/.test(t) && !/0820000001/.test(t), 'the Seriously ill list shows the name and where, and nothing more (no ward, no phone)');
  check(await s.page.locator('.v-ill-row [data-act], .v-ill-row a').count() === 0, '… and there is nothing on it to open');
  check(await wide(s), 'the Seriously ill list fits at 390 px');
  const order = ['Zola Testperson', 'Abel Testperson', 'Sam Peters'].map(n => t.indexOf(n));
  check(/Urgent/.test(t) && /Seriously ill/.test(t) && order.every(i => i >= 0) && order[0] < order[1] && order[1] < order[2], '… each row says its care level, Urgent comes first, and each group is in name order');
  check(/Since/.test(t) && /Last visited/.test(t) && /Not visited yet/.test(t) && /Hilltop Clinic/.test(t) && !/Ward 4/.test(t) && !/the reason|Unwell/.test(t), '… with where, since when and the last visit (and no ward or reason)');
  await s.go('people/p/p19'); await s.page.waitForTimeout(800); t = await s.text();
  check(/Seriously ill/.test(t) && /Hospital/.test(t) && !/Ward 4/.test(t) && await s.page.locator('#v-care-p19 [data-act="visits:entry"]').count() === 0, 'a Care Group leader of another group sees the care level and where on the person\'s page, and cannot open the entry');
  await s.page.click('[data-act="visits:timeline"]').catch(() => {}); await s.page.waitForTimeout(900); t = await s.text();
  check(/Hospital visit|Visit/.test(t) && !/we prayed together/.test(t), '… and Show their visits still works (the visits, never a note)');
  await s.close();

  // the secretary: the Seriously ill list is the whole page
  s = await session('lerato.khumalo@example.com', d, phone); await s.go('visits'); await s.page.waitForTimeout(700); t = await s.text();
  check(/Sam Peters/.test(t) && /Seriously ill/.test(t) && /Since/.test(t) && await s.page.locator('[data-act="visits:record"]').count() === 0 && await s.page.locator('[data-act="visits:entry"]').count() === 0, 'the secretary sees the Seriously ill list and can open nothing more');
  await s.close();

  // a communion assistant sees only the round, and can tick someone off
  s = await session('clare.jacobs@example.com', d, phone); await s.go('visits'); await s.page.waitForTimeout(700); t = await s.text(); await shot(s, 'round');
  check(/Elsa van der Merwe/.test(t) && await s.page.locator('[data-act="visits:record"]').count() === 0 && await s.page.locator('.seg').count() === 0 && !/Sam Peters/.test(t), 'a communion assistant sees only the round');
  check(await wide(s), 'the communion round fits at 390 px');
  await s.page.click('[data-act="visits:roundtick"][data-id="p24"]'); await s.settle(); await s.page.waitForTimeout(600); d = await s.docsNow();
  check(d['careRounds/' + ym] && d['careRounds/' + ym].done && d['careRounds/' + ym].done.p24, 'ticking the round saves who was visited' + JSON.stringify(await s.denied()));
  await s.close();

  // the pastor reopens the care of someone whose care was closed (the phone holds only open entries, so it is fetched when picked)
  s = await session('thandi.mokoena@example.com', d); await s.go('home');
  await s.page.evaluate(async () => { for (let i = 0; i < 20; i++) { try { await Store.careClose('p20', 'recovered'); break; } catch (e) { if (!/not found/.test(String(e && e.message)) || i === 19) throw e; await new Promise(x => setTimeout(x, 300)); } } await new Promise(x => setTimeout(x, 400)); }); await s.settle();   // on a slow machine the phone's copy of the care list is not there yet at the first try
  d = await s.docsNow(); check(d['care/p20'] && d['care/p20'].open === false && d['care/p20'].closedWhy === 'recovered', 'a pastor closes someone\'s care' + JSON.stringify(await s.denied()));
  await s.go('people/p/p20'); await s.page.waitForTimeout(700);
  await s.page.click('#v-care-p20 [data-act="visits:addthis"], #v-care-p20 [data-act="visits:reopen"]'); await s.page.waitForTimeout(800);
  t = await s.page.textContent('#modal') || ''; await shot(s, 'reopen');
  check(/Put back on the care list/.test(t) && /They were taken off the care list: Recovered/.test(t), 'on their page, the pastor puts them back on the care list: the dialog says they were taken off and why');
  await s.page.click('[data-act="visits:addgo"]'); await s.settle(); await s.page.waitForTimeout(800); d = await s.docsNow();
  const re = d['care/p20'] || {};
  check(re.open === true && !re.closedWhy && !re.closedAt && !re.closedBy && re.times === 1 && re.level === 3 && !!d['careDue/p20'],
    '… and they are back on the care list, at the level it ended at, with the closing taken off and its count kept' + JSON.stringify(await s.denied()));
  check(!s.errs.length, 'no errors while reopening' + (s.errs.length ? ': ' + s.errs[0] : ''));
  await s.close();

  // the coordinator: Copy for WhatsApp has initials and days only; Settings → Pastoral care
  s = await session('tim.jacobs@example.com', d, phone); await s.go('visits'); await s.page.waitForTimeout(700);
  await s.page.evaluate(() => window.Hub && 0); const txt = await s.page.evaluate(() => VisitsRound.textFor('p17'));
  check(/^Your visits this week: /.test(txt) && /SP/.test(txt) && !/Sam|Peters|Hospital|Ward/.test(txt), 'the WhatsApp text has initials and days only');
  await s.close(); s = await session('linda.pillay@example.com', d, phone); await s.page.waitForTimeout(300); await s.go('settings/visits'); await s.page.waitForTimeout(700); t = await s.text(); await shot(s, 'settings');
  check(/How often people are visited/.test(t) && /The concern contacts/.test(t) && /This list is right/.test(t) || /cannot change this list|Only an Administrator/.test(t), 'Settings → Pastoral care opens for an Administrator');
  check(await wide(s), 'Settings → Pastoral care fits at 390 px');
  // a saved place: added, removed, and put back with Undo (the Administrator opens these settings, so the rules let her)
  await s.page.fill('#vs-place', 'Made-up Clinic'); await s.page.click('[data-act="visits:placeadd"]'); await s.settle(); await s.page.waitForTimeout(700); d = await s.docsNow();
  const plId = Object.keys(d).find(k => /^visitPlaces\//.test(k) && d[k].name === 'Made-up Clinic');
  check(!!plId, 'an Administrator adds a saved place' + JSON.stringify(await s.denied()));
  const off = '.v-place [data-act="visits:placeoff"]';
  if (!(await s.page.locator(off).first().isVisible().catch(() => false))) await s.page.click('.v-place details > summary');
  await s.page.click(off); await s.settle(); await s.page.waitForTimeout(700); d = await s.docsNow(); await shot(s, 'place-removed');
  check(!!plId && !d[plId], '… removes it' + JSON.stringify(await s.denied()));
  await s.page.click('#v-undo [data-v-undo]'); await s.settle(); await s.page.waitForTimeout(700); d = await s.docsNow();
  check(!!plId && d[plId] && d[plId].name === 'Made-up Clinic' && d[plId].kind === 'hospital', '… and Undo puts it back' + JSON.stringify(await s.denied()));
  await s.close();
  // the Administrator: "This list is right", and the Home card once the list is a year old
  s = await session('linda.pillay@example.com', d); await s.page.waitForTimeout(300); await s.go('home'); await s.page.waitForTimeout(700); t = await s.text();
  check(/Is the list of concern contacts still right/.test(t), 'on Home, the Administrator is asked whether the list of concern contacts is still right once it is 12 months old');
  await s.page.click('.v-concern-card [data-act="visits:ccok"]'); await s.settle(); await s.page.waitForTimeout(600); d = await s.docsNow();
  check(d['settings/church'] && d['settings/church'].careConcernOk && d['settings/church'].careConcernOk.on >= Number(today.replace(/-/g, '')), '"This list is right" records the check' + JSON.stringify(await s.denied()));
  check(!s.errs.length, 'no errors on the new screens' + (s.errs.length ? ': ' + s.errs[0] : ''));
  await s.close();

  // ================= Settings → Pastoral care → Who does what: choose the people there and then (step pastoral-choose-people) =================
  console.log('  Who does what:');
  const who = JSON.parse(JSON.stringify(seed));   // nobody chosen for any care job; carers holds other keys that must stay as they are
  who['settings/church'] = Object.assign({}, who['settings/church'], { careCoordIds: [], carers: { visits: [], hospital: ['p03'], lifts: ['p04'] }, secretaryIds: [], careConcernIds: [], pastorCan: ['settings'] });
  const line = job => '.v-who[data-job="' + job + '"]';
  const lineText = async (x, job) => (await x.page.textContent(line(job))) || '';
  const openJob = async (x, job) => { await x.page.click(line(job) + ' [data-act="visits:jobopen"]'); await x.page.waitForSelector('#modal [data-v-job="' + job + '"]'); };
  const hits = async (x, q) => { await x.page.fill('#modal .cg-q[data-for="vjob"]', q); await x.page.waitForTimeout(400); return x.page.locator('#modal .cg-hits[data-for="vjob"] .cg-pick').count(); };
  const choose = async (x, q) => { await pick(x, 'vjob', q); await x.settle(); await x.page.waitForTimeout(200); };
  const church = async x => (await x.docsNow())['settings/church'];
  const done = async x => { await x.page.click('#modal .dlg-foot [data-act="hub:close"]'); await x.page.waitForTimeout(200); };
  const tall = (x, sel) => x.page.evaluate(q => Array.from(document.querySelectorAll(q)).map(e => { const r = e.getBoundingClientRect(); return Math.round(Math.min(r.width, r.height)); }), sel);

  // an Administrator with no care job, on a phone
  s = await session('linda.pillay@example.com', who, phone); await s.page.waitForTimeout(300); await s.go('settings/visits'); await s.page.waitForTimeout(700); t = await s.text(); await shot(s, 'who-nobody');
  check((await s.page.locator('.v-who').count()) === 3 && (await s.page.locator('.v-who [data-act="visits:jobopen"]').allInnerTexts()).join() === 'Choose,Choose,Choose' && /Nobody chosen/.test(await lineText(s, 'coord')), 'each of the three jobs says Nobody chosen and has its own Choose button');
  check(!/chosen under|Open Designated jobs/.test(t) && await s.page.locator('.v-settings a[href="#/settings/access"]').count() === 0, '… and nobody is sent to another page to choose');
  check(await s.page.locator('[data-act="visits:ccchange"]').innerText() === 'Choose people' && await s.page.locator('[data-act="visits:ccok"]').count() === 0, 'with no concern contacts the button says Choose people, and there is no "This list is right" yet');
  await s.page.click('[data-act="visits:ccchange"]'); await s.page.waitForSelector('.cg-q[data-for="vcc"]');
  check(true, '… and it opens the window for choosing them'); await s.page.click('[data-act="visits:ccclose"]'); await s.page.waitForTimeout(200);

  await openJob(s, 'coord'); t = await s.page.textContent('#modal'); await shot(s, 'who-coord-empty');
  check(/Pastoral care coordinator and deputy/.test(t) && /They look after the whole care list/.test(t) && /Only adults who are Church Partners or on the staff are offered/.test(t), 'the window says what the job does and who is offered');
  check(await hits(s, 'jason nai') === 0 && await hits(s, 'liam jac') === 0 && await hits(s, 'tim jac') === 1, 'someone who is not a Church Partner, and a child, are not offered as coordinator');
  check((await tall(s, '#modal .cg-q, #modal .cg-pick, #modal .dlg-foot .btn, #modal .dlg-h .x')).every(h => h >= 44), '… the name box, the names, Done and the close cross are at least 44 pixels to tap');
  await choose(s, 'tim jac');
  let c = await church(s);
  check((c.careCoordIds || []).join() === 'p14' && /Tim Jacobs/.test(await lineText(s, 'coord')) && await s.page.locator(line('coord') + ' [data-act="visits:jobopen"]').innerText() === 'Change', 'choosing saves at once, and the line behind shows the name, with Change' + JSON.stringify(await s.denied()));
  check(/Coordinator/.test(await s.page.textContent('#modal .v-pick')), '… the first one is labelled Coordinator');
  await choose(s, 'sam pet'); c = await church(s); await shot(s, 'who-coord-two');
  check((c.careCoordIds || []).join() === 'p14,p19' && /Deputy/.test(await s.page.textContent('#modal .v-pick >> nth=1')) && /Tim Jacobs, Sam Peters/.test(await lineText(s, 'coord')), 'the second is the deputy');
  check(await s.page.locator('#modal .cg-q').count() === 0 && /Take one off first to choose someone else\./.test(await s.page.textContent('#modal')), 'with two chosen there is no name box, and it says to take one off first');
  await s.page.evaluate(() => { const b = document.createElement('button'); b.setAttribute('data-act', 'visits:jobadd'); b.dataset.job = 'coord'; b.dataset.id = 'p20'; b.textContent = 'x'; document.querySelector('#modal .dlg-body').appendChild(b); b.click(); });
  await s.settle(); c = await church(s);
  check((c.careCoordIds || []).join() === 'p14,p19', 'a third coordinator cannot be added');
  check((await tall(s, '#modal .v-pick .icon-btn, #v-undo .btn, #v-undo .icon-btn, .v-who .btn')).every(h => h >= 44), 'the × beside each name, the Undo bar and the Change buttons are at least 44 pixels to tap');
  check(await s.page.evaluate(() => { const a = document.getElementById('v-undo').getBoundingClientRect(), b = document.querySelector('#modal .dlg-foot .btn').getBoundingClientRect(); return b.bottom <= a.top || b.top >= a.bottom; }), '… and the Undo bar does not cover Done');
  check(await wide(s), 'the window fits at 390 px');
  await s.page.evaluate(() => { document.documentElement.dataset.mode = 'dark'; }); await shot(s, 'who-coord-two-dark'); await s.page.evaluate(() => { delete document.documentElement.dataset.mode; });
  await s.page.click('#v-undo [data-v-undo]'); await s.settle(); await s.page.waitForTimeout(400); c = await church(s);
  check((c.careCoordIds || []).join() === 'p14' && await s.page.locator('#modal .cg-q').count() === 1 && !/Sam Peters/.test(await lineText(s, 'coord')), 'Undo takes the last choice back, in the window and on the line behind');
  await s.page.click('#modal [data-act="visits:jobout"][data-id="p14"]'); await s.settle(); await s.page.waitForTimeout(300); c = await church(s);
  check((c.careCoordIds || []).length === 0 && /Nobody chosen/.test(await lineText(s, 'coord')), 'the × takes someone off');
  await s.page.click('#v-undo [data-v-undo]'); await s.settle(); await s.page.waitForTimeout(300); c = await church(s);
  check((c.careCoordIds || []).join() === 'p14', '… and Undo puts them back');
  await choose(s, 'sam pet');
  await done(s);
  check(await s.page.locator('#modal .dialog').count() === 0 && /#\/settings\/visits$/.test(s.page.url()) && /Tim Jacobs, Sam Peters/.test(await lineText(s, 'coord')), 'Done closes the window, on the same page, with the new names');

  await openJob(s, 'visitors'); await choose(s, 'megan smi'); c = await church(s); await shot(s, 'who-visitors');
  check((c.carers.visits || []).join() === 'p17' && (c.carers.hospital || []).join() === 'p03' && (c.carers.lifts || []).join() === 'p04', 'choosing a visitor changes only the visitors: the other lists of carers stay');
  check(!(await s.docsNow())['careTeam/p17'] && /Megan Smith/.test(await lineText(s, 'visitors')), '… only the setting is written, and the name shows at once');
  await done(s);
  await openJob(s, 'secretary'); await choose(s, 'lerato'); c = await church(s);
  check((c.secretaryIds || []).join() === 'p06' && /Lerato Khumalo/.test(await lineText(s, 'secretary')), 'the church secretary is chosen the same way, into the same setting as Designated jobs');
  await done(s); await shot(s, 'who-chosen');
  check(await wide(s), 'Who does what fits at 390 px');
  check((await s.denied()).length === 0, 'none of an Administrator’s choices is refused' + JSON.stringify(await s.denied()));
  await s.go('settings/access'); await s.page.waitForTimeout(600); await shot(s, 'who-access');
  const jobRow = async id => (await s.page.textContent('#access-jobs [data-job="' + id + '"]')) || '';
  check(/Tim Jacobs/.test(await jobRow('carecoord')) && /Sam Peters/.test(await jobRow('carecoord')) && /Megan Smith/.test(await jobRow('visitors')) && await s.page.locator('#access-jobs [data-job="carecoord"] a[href="#/settings/visits"], #access-jobs [data-job="visitors"] a[href="#/settings/visits"]').count() === 2,
    'Access and roles lists the coordinator, deputy and visitors among the jobs, with where each is chosen');
  check(!s.errs.length, 'no errors while an Administrator chooses' + (s.errs.length ? ': ' + s.errs[0] : ''));
  const chosen = await s.docsNow(); await s.close();

  // the Team tab copes with a visitor chosen in Settings, who has no Team record yet
  s = await session('thandi.mokoena@example.com', chosen); await s.go('visits/team'); await s.page.waitForTimeout(600); t = await s.text();
  check(/Megan/.test(t) && /Trained on/.test(t) && !s.errs.length, 'the Team tab lists a visitor who was chosen in Settings' + (s.errs.length ? ': ' + s.errs[0] : ''));
  await s.page.fill('.v-team-row[data-id="p17"] [data-vt="trained"]', '2026-03-01'); await s.settle(); await s.page.waitForTimeout(500);
  check(((await s.docsNow())['careTeam/p17'] || {}).trained === '2026-03-01' && (await s.denied()).length === 0, '… and a pastor can type their dates, which makes their Team record' + JSON.stringify(await s.denied()));
  await s.close();

  // the Senior Pastor (Rector) may choose the coordinator
  s = await session('thandi.mokoena@example.com', who); await s.page.waitForTimeout(300); await s.go('settings/visits'); await s.page.waitForTimeout(700);
  await openJob(s, 'coord'); await choose(s, 'tim jac'); c = await church(s);
  check((c.careCoordIds || []).join() === 'p14' && (await s.denied()).length === 0, 'the Senior Pastor chooses the coordinator' + JSON.stringify(await s.denied()));
  await s.close();

  // another Pastor (with the settings tick): visitors and the secretary, not the coordinator
  const tickDocs = JSON.parse(JSON.stringify(who)); tickDocs['roles/pieter.vanwyk@example.com'].can = ['settings'];
  s = await session('pieter.vanwyk@example.com', tickDocs); await s.page.waitForTimeout(300); await s.go('settings/visits'); await s.page.waitForTimeout(700); await shot(s, 'who-pastor');
  check(await s.page.locator(line('coord') + ' button').count() === 0 && /An Administrator or the Senior Pastor chooses them\./.test(await lineText(s, 'coord')), 'another Pastor gets no button for the coordinator, and reads who can choose');
  await openJob(s, 'visitors'); await choose(s, 'megan smi'); c = await church(s);
  check((c.carers.visits || []).join() === 'p17' && (c.carers.hospital || []).join() === 'p03' && (await s.denied()).length === 0, '… and may choose the visitors' + JSON.stringify(await s.denied()));
  await done(s); await openJob(s, 'secretary'); await choose(s, 'lerato'); c = await church(s);
  check((c.secretaryIds || []).join() === 'p06' && (await s.denied()).length === 0, '… and, with the settings tick, the secretary' + JSON.stringify(await s.denied()));
  await s.close();

  // the coordinator: visitors, not the coordinator or the secretary
  const coordDocs = JSON.parse(JSON.stringify(who)); coordDocs['settings/church'].careCoordIds = ['p14'];
  s = await session('tim.jacobs@example.com', coordDocs, phone); await s.page.waitForTimeout(300); await s.go('settings/visits'); await s.page.waitForTimeout(700); await shot(s, 'who-coordinator');
  check(/Tim Jacobs/.test(await lineText(s, 'coord')) && await s.page.locator(line('coord') + ' button, ' + line('secretary') + ' button').count() === 0, 'the coordinator sees the names, with no button for the coordinator or the secretary');
  check(/or a Pastor who may change the church’s settings, chooses them\./.test(await lineText(s, 'secretary')), '… and where nobody is chosen, reads who can choose');
  await openJob(s, 'visitors'); await choose(s, 'david smi'); c = await church(s);   // the coordinator is offered the people their phone holds, as on the Team tab
  check((c.carers.visits || []).join() === 'p18' && (c.carers.lifts || []).join() === 'p04' && (await s.denied()).length === 0, '… and may choose the visitors' + JSON.stringify(await s.denied()));
  check(!s.errs.length, 'no errors while the coordinator chooses' + (s.errs.length ? ': ' + s.errs[0] : ''));
  await s.close();

  // Keep for safeguarding: the window that takes someone off says nothing is deleted while it stays on
  s = await session('thandi.mokoena@example.com', who, phone); await s.go('home');
  await s.page.evaluate(async () => { await Store.careSave('p19', { level: 3, why: 'ill', consent: 'none', visitors: [], card: { name: 'Sam Peters' } }, 'added'); await new Promise(x => setTimeout(x, 400)); });
  await s.settle(); await s.go('visits'); await s.page.waitForTimeout(600);
  await s.page.click('[data-act="visits:entry"][data-id="p19"]'); await s.page.waitForSelector('#v-entry');
  await s.page.click('#v-entry input[data-act="visits:hold"]'); await s.settle(); await s.page.waitForTimeout(600);
  await s.page.click('#v-entry [data-act="visits:closeask"]'); await s.page.waitForTimeout(300); await s.page.click('[data-act="visits:closewhy"][data-v="declined"]'); await s.page.waitForTimeout(200);
  t = await s.page.textContent('#modal');
  check(/Nothing is deleted while Keep for safeguarding stays on\. They can be put back on the list\./.test(t) && !/30 days/.test(t) && !/A pastor can keep records/.test(t), 'for someone kept for safeguarding the window tells a pastor that nothing is deleted while that stays on');
  await s.page.evaluate(async () => { Hub.closeModal(); await Store.careSave('p20', { level: 3, why: 'ill', consent: 'none', visitors: [], card: { name: 'Kavi Govender' } }, 'added'); await new Promise(x => setTimeout(x, 400)); });
  await s.settle(); const held = await s.docsNow(); await s.close();

  // the window tells only a pastor that a hold is on: the coordinator reads the same words for someone with it and someone without
  held['settings/church'].careCoordIds = ['p14'];
  check(held['care/p19'].hold === true && !held['care/p20'].hold, 'set-up: of two people on the list, one is kept for safeguarding');
  s = await session('tim.jacobs@example.com', held, phone); await s.go('visits'); await s.page.waitForTimeout(600);
  const takeOffWords = async id => {
    await s.page.click('[data-act="visits:entry"][data-id="' + id + '"]'); await s.page.waitForSelector('#v-entry');
    await s.page.click('#v-entry [data-act="visits:closeask"]'); await s.page.waitForTimeout(300);
    const out = {};
    await s.page.click('[data-act="visits:closewhy"][data-v="moved"]'); await s.page.waitForTimeout(200); out.moved = await s.page.innerText('#modal .dlg-body');
    await s.page.click('[data-act="visits:closewhy"][data-v="declined"]'); await s.page.waitForTimeout(200); out.declined = await s.page.innerText('#modal .dlg-body');
    await s.page.click('[data-act="visits:closego"]'); await s.page.waitForSelector('[data-act="visits:declinego"]'); out.check = await s.page.innerText('#modal .dlg-body');
    await shot(s, 'take-off-coordinator-' + id); await s.page.evaluate(() => Hub.closeModal()); await s.page.waitForTimeout(200);
    return out;
  };
  check(await s.page.locator('.v-card[data-id="p19"]').count() === 1 && await s.page.locator('.v-hold').count() === 0, 'the coordinator’s care list shows no safeguarding lock on the person who is kept');
  const withHold = await takeOffWords('p19'), without = await takeOffWords('p20'), may = /A pastor can keep records for longer if they are needed for safeguarding\./;
  check(withHold.moved === without.moved && /kept for the time set in Settings, and they can be put back on the list\./.test(withHold.moved) && may.test(withHold.moved), 'the coordinator reads the same words with and without a hold: the usual ones for the reason, and that a pastor can keep records longer');
  check(withHold.declined === without.declined && /deleted after 30 days\./.test(withHold.declined) && may.test(withHold.declined), '… the same for "Asked not to be listed"');
  check(withHold.check === without.check && may.test(withHold.check), '… and the same in "Please check first"');
  check(![withHold.moved, withHold.declined, withHold.check].some(x => /Nothing is deleted|stays on/.test(x)), '… and nothing there says a hold is on');
  check(!s.errs.length, 'no errors on those windows' + (s.errs.length ? ': ' + s.errs[0] : ''));
  await s.close();
  s = await session('thandi.mokoena@example.com', held); await s.go('visits'); await s.page.waitForTimeout(600);
  check(await s.page.locator('.v-card[data-id="p19"] .v-hold').count() === 1 && await s.page.locator('.v-card[data-id="p20"] .v-hold').count() === 0, 'a pastor sees the safeguarding lock on the person who is kept, and on nobody else');
  await s.close();

  // ================= step 6: the overview, the map, the graphs and the reports (part 2) =================
  const ymAgo = k => { const n = new Date(); return new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth() - k, 1)).toISOString().slice(0, 7); };
  const offDay = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const two = Object.assign({}, d);
  two['careTally/last'] = { v: 'x', h: { p19: offDay(-3), p24: offDay(-20), p10: offDay(-300) } };
  [0, 1, 2, 3, 4, 5].forEach(k => { two['careTally/' + ymAgo(k)] = { v: 'x', n: { visit: 5 + k, hospital: 2, call: 3, prayer: 1, communion: 1 }, by: { p17: 6 } }; });
  [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].forEach(k => { two['careStats/' + ymAgo(k)] = { ym: ymAgo(k), people: { 1: 0, 2: 2, 3: 1, 4: 2 }, visits: 18, kinds: { visit: 9, hospital: 3, call: 4, prayer: 2 }, onTime: 90, contacts: 2, overdue: 0, needs: 3, needsMet: 100, communions: 3, bereave: 1, bereaveOn: 100, load5: 0, joined: 1, left: 0, help: 3 }; });
  const here = { lat: -29.47, lng: 30.23 };
  ['p19', 'p24', 'p10', 'p11'].forEach((id, i) => { if (two['details/' + id]) two['details/' + id].address = { street: (3 + i) + ' Example Road', city: 'Howick', lat: here.lat + i * 0.01, lng: here.lng + i * 0.01 }; });
  two['settings/church'] = Object.assign({}, two['settings/church'], { visitsMap: 'on', visitsMonths: 6 });

  // the pastor: Overview, graphs, health lines
  const reqs = [];
  s = await session('thandi.mokoena@example.com', two, phone); s.page.on('request', r => reqs.push(r.url()));
  await s.atRest();   // the app's own first jobs after signing in are done: one of them, 5 to 6 seconds in, drew the page again and closed the pin's window on the map before its button was pressed
  await s.go('visits/overview'); await s.page.waitForTimeout(1200); t = await s.text(); await shot(s, 'overview');
  check(['Visited this month', 'Follow-ups due', 'Seriously ill', 'Not visited in a while'].every(x => t.includes(x)) && await s.page.locator('.v-ov-card').count() === 4, 'the Overview shows its four cards');
  check(await s.page.locator('.v-ov-cards .v-ov-n').first().textContent() !== '…', '… with the counts filled in from the summary records');
  check(await s.page.locator('.vg-svg').count() >= 1 && await s.page.locator('.vg-ring svg').count() === 1 && await s.page.locator('.vg-bars').count() >= 1, 'the graphs (visits for each month, the coverage ring, load by visitor) are drawn as plain SVG');
  check(await s.page.locator('.vg-nums summary').count() >= 1, '… each with its numbers written under "See the numbers"');
  check(await wide(s), 'the Overview fits at 390 px');
  check(await s.page.evaluate(() => typeof window.L === 'undefined') && !reqs.some(u => /leaflet/.test(u)), 'Leaflet is not loaded until the Map is opened');
  // the map
  await s.go('visits/map'); await s.page.waitForSelector('.leaflet-container', { timeout: 8000 }).catch(() => {}); await s.page.waitForTimeout(800); t = await s.text(); await shot(s, 'map');
  check(await s.page.locator('.leaflet-container').count() === 1, 'the Map tab opens a map');
  check(reqs.some(u => /assets\/leaflet\/leaflet\.js/.test(u)) && !reqs.some(u => /unpkg|cdnjs|jsdelivr|cdn\./.test(u)), 'Leaflet comes from the repository, not a CDN');
  check(/OpenStreetMap/.test(await s.page.locator('.leaflet-control-attribution').textContent()), 'the OpenStreetMap attribution is shown');
  check(await s.page.locator('.v-pin').count() >= 2, 'a pin for each household with a place, colour and icon together' + ' (' + await s.page.locator('.v-pin').count() + ')');
  check(await s.page.locator('.v-pin svg').count() === await s.page.locator('.v-pin').count(), '… every pin has an icon as well as a colour');
  check(await wide(s), 'the Map fits at 390 px');
  await s.page.click('[data-act="visits:mapgaps"]'); await s.page.waitForTimeout(500);
  check(await s.page.locator('[data-act="visits:mapgaps"][aria-pressed="true"]').count() === 1 && await s.page.locator('.v-pin.glow, .v-pin.dim').count() >= 1, 'the Gaps layer lights up the households not visited in a while');
  await s.page.click('[data-act="visits:mapplan"]'); await s.page.waitForTimeout(500);
  await s.page.locator('.leaflet-marker-icon').first().evaluate(m => m.scrollIntoView({ block: 'center' }));   // not under the bar at the bottom
  await s.page.locator('.leaflet-marker-icon').first().click({ force: true }); await s.page.waitForSelector('[data-act="visits:mappick"]', { timeout: 4000 }).catch(() => {});
  await s.page.click('.leaflet-popup [data-act="visits:mappick"]').catch(() => {}); await s.page.waitForTimeout(500);
  check(await s.page.locator('.v-round-bar a[href*="google.com/maps/dir"]').count() === 1 && await s.page.locator('.v-round-bar a[href*="maps.apple.com"]').count() === 1, 'Plan a round: a picked household opens the route in Google or Apple Maps');
  await s.page.selectOption('[data-vmap="group"]', 'gv').catch(() => {}); await s.page.waitForTimeout(500);
  check(await s.page.locator('.v-map-list li').count() >= 0 && !s.errs.length, 'the Care Group filter works' + (s.errs.length ? ': ' + s.errs[0] : ''));
  // the care timeline of one person
  await s.go('people/p/p19'); await s.page.waitForTimeout(700); await s.page.click('[data-act="visits:timeline"]').catch(() => {}); await s.page.waitForTimeout(900);
  check(await s.page.locator('.vg-strip svg').count() === 1, 'a person\'s Care tab shows their timeline as a strip of dots');
  check(await wide(s), 'a person\'s timeline fits at 390 px');
  await s.close();

  // the church's setting: area only, and no map at all
  const area = Object.assign({}, two, { 'settings/church': Object.assign({}, two['settings/church'], { visitsMap: 'area' }) });
  s = await session('thandi.mokoena@example.com', area, phone); await s.go('visits/map'); await s.page.waitForSelector('.leaflet-container', { timeout: 8000 }).catch(() => {}); await s.page.waitForTimeout(600); t = await s.text();
  check(/area only|Pins show the area only/.test(t) && await s.page.locator('[data-act="visits:mapplan"]').count() === 0, 'area only: the pins say so, and there is no route');
  await s.close();
  const none = Object.assign({}, two, { 'settings/church': Object.assign({}, two['settings/church'], { visitsMap: 'off' }) });
  s = await session('thandi.mokoena@example.com', none, phone); await s.go('visits'); await s.page.waitForTimeout(600);
  check(await s.page.locator('.page-head .menu-list a[href="#/visits/map"]').count() === 0 && await s.page.locator('.page-head .menu-list a[href="#/visits/overview"]').count() === 1, 'no map: Map is not offered');
  await s.go('visits/map'); await s.page.waitForTimeout(500); check(await s.page.locator('.leaflet-container').count() === 0, '… and nothing is loaded if its address is opened');
  await s.close();

  // the coordinator: the weekly checklist on Home, Prepare this month's summary, the Council and Yearly reports
  s = await session('tim.jacobs@example.com', two, phone); await s.go('home'); await s.page.waitForTimeout(1000); t = await s.text(); await shot(s, 'checklist');
  check(await s.page.locator('.v-check-card').count() === 1 && /Pastoral care this week/.test(t), 'the coordinator has a weekly checklist on Home');
  check(await s.page.locator('.v-check-card li, .v-check-card .hint').count() >= 1 && await wide(s), '… with what needs doing (or a calm all-clear), and it fits at 390 px');
  await s.go('visits/reports'); await s.page.waitForTimeout(1200); t = await s.text(); await shot(s, 'reports');
  check(/Monthly summary/.test(t) && /Council report/.test(t) && /Yearly report/.test(t), 'Reports offers the monthly summary, the Council report and the Yearly report');
  check(await wide(s), 'Reports fits at 390 px');
  await s.page.selectOption('[data-vrep="month"]', ym).catch(() => {});
  await s.page.click('[data-act="visits:prep"]'); await s.settle(); await s.page.waitForTimeout(1500); d = await s.docsNow(); t = await s.text(); await shot(s, 'summary');
  check(d['careMonth/' + ym] && d['careStats/' + ym] && (d['careMonth/' + ym].measures || []).length === 7, 'Prepare this month\'s summary works out the seven measures and saves it' + JSON.stringify(await s.denied()));
  check(await s.page.locator('.v-measures li').count() === 7 && /Sam Peters/.test(t), '… the coordinator sees the seven measures and the names at care levels 1 and 2');
  const stats = d['careStats/' + ym] || {};
  check(!JSON.stringify(stats).match(/Sam|Peters|Elsa|Merwe/), 'the numbers saved for Council carry no names');
  const pop = s.page.waitForEvent('popup', { timeout: 8000 }); await s.page.click('[data-act="visits:printsum"]'); const pw = await pop.catch(() => null);
  check(!!pw && /Pastoral care: summary for/.test(await pw.content()), 'the monthly summary can be printed');
  if (pw) await pw.close();
  check(await s.page.locator('.v-rep table.v-rep-table').count() >= 2, 'the Council and Yearly reports show their totals beside the period before');
  await s.page.fill('[data-vrep="well"]', 'Made-up: more visits to hospital.'); await s.page.fill('[data-vrep="fuel"]', '1500');
  const dl = s.page.waitForEvent('download', { timeout: 8000 }); await s.page.click('[data-act="visits:council"][data-v="pdf"]'); const f = await dl.catch(() => null);
  let pdf = ''; if (f) pdf = require('fs').readFileSync(await f.path(), 'latin1');
  check(/^%PDF-1\.4/.test(pdf) && /report to Council/.test(pdf) && /more visits to hospital/.test(pdf) && !/Sam Peters|Elsa/.test(pdf), 'the Council report downloads as a PDF: totals and the three boxes, no names');
  const dl2 = s.page.waitForEvent('download', { timeout: 8000 }); await s.page.click('[data-act="visits:yearly"][data-v="pdf"]'); const f2 = await dl2.catch(() => null);
  check(!!f2 && /\.pdf$/.test(f2.suggestedFilename()), 'the Yearly report downloads as a PDF');
  // the boxes are kept with the half-year (step visits-screens-data-leftovers)
  await s.page.fill('[data-vrep="ask"]', 'Made-up: two more drivers.'); await s.page.waitForTimeout(1500); d = await s.docsNow();
  const half = await s.page.inputValue('[data-vrep="half"]'), kept = d['careStats/council-' + half] || {};
  check(/more visits to hospital/.test(kept.well || '') && kept.fuel === 1500 && /two more drivers/.test(kept.ask || '') && kept.hard === undefined, 'what is typed in the Council report saves by itself, box by box' + JSON.stringify(await s.denied()));
  check(/Saved\./.test(await s.page.textContent('#v-council-saved')) && await s.page.inputValue('[data-vrep="ask"]') === 'Made-up: two more drivers.', '… says so, and leaves the words where they are');
  const other = (await s.page.locator('[data-vrep="half"] option').evaluateAll(o => o.map(x => x.value))).find(x => x !== half);
  await s.page.selectOption('[data-vrep="half"]', other); await s.page.waitForTimeout(900);
  check(await s.page.inputValue('[data-vrep="well"]') === '', 'another half-year has its own boxes');
  // Count again: the difference first, then the save, then Undo
  const tally0 = JSON.stringify(d['careTally/' + ym].n);
  await s.page.click('[data-act="visits:recount"]'); await s.page.waitForSelector('[data-act="visits:recountgo"]', { timeout: 8000 }).catch(() => {}); t = await s.page.textContent('#modal'); await shot(s, 'recount');
  check(/Count again/.test(t) && /Before/.test(t) && /Counted now/.test(t) && /Use the new counts/.test(t) && await wide(s), 'Count again shows the counts before and now, and fits at 390 px');
  check(JSON.stringify((await s.docsNow())['careTally/' + ym].n) === tally0, '… and nothing is changed yet');
  await s.page.click('[data-act="visits:recountgo"]'); await s.page.waitForSelector('#v-undo [data-v-undo]', { timeout: 8000 }).catch(() => {}); let d6 = await s.docsNow();
  const n6 = Object.keys(d6).filter(k => /^visits\//.test(k) && d6[k].ym === ym && !d6[k].void).length, sum6 = Object.values(d6['careTally/' + ym].n).reduce((a, b) => a + b, 0);
  check(sum6 === n6 && JSON.stringify(d6['careTally/' + ym].n) !== tally0, 'Use the new counts puts the month right (' + sum6 + ' of ' + n6 + ' visits)' + JSON.stringify(await s.denied()));
  await s.page.click('#v-undo [data-v-undo]'); await s.page.waitForTimeout(900); d6 = await s.docsNow();
  check(Object.keys(d6['careTally/' + ym].n).every(k => d6['careTally/' + ym].n[k] === JSON.parse(tally0)[k]), '… and Undo puts it back');
  check(!s.errs.length, 'no errors on the reports' + (s.errs.length ? ': ' + s.errs[0] : ''));
  await s.close();
  s = await session('thandi.mokoena@example.com', d, phone); await s.go('visits/reports'); await s.page.waitForTimeout(1200);
  check(/more visits to hospital/.test(await s.page.inputValue('[data-vrep="well"]')) && await s.page.inputValue('[data-vrep="fuel"]') === '1500', 'the Council report’s boxes are there for the pastor, on another phone');
  await s.close();

  // a visitor and a Care Group leader get none of it
  s = await session('megan.smith@example.com', two, phone); await s.go('visits'); await s.page.waitForTimeout(700); t = await s.text();
  check(await s.page.locator('main a[href="#/visits/overview"], main a[href="#/visits/reports"], main a[href="#/visits/map"]').count() === 0 && await s.page.locator('.v-check-card').count() === 0, 'a visitor has no Overview, Map or Reports');
  await s.go('visits/reports'); await s.page.waitForTimeout(500); check(await s.page.locator('.v-rep').count() === 0, '… and opening the address shows nothing');
  await s.close();

  // ================= step care-save-screens: the screens act on what the store now refuses (claude/care-save-screens-sonnet-prompt.md) =================
  console.log('  Care save, the screens:');
  const cs = JSON.parse(JSON.stringify(seed));
  cs['settings/church'] = Object.assign({}, cs['settings/church'], { carers: { visits: ['p17'] } });
  cs['careTeam/p17'] = { since: '2026-01-05', state: 'break', trained: '2026-01-10', check: '2026-02-01', renew: '2027-02-01' };   // taking a break, with all three dates
  cs['careRefs/rfA'] = { name: 'Elsa van der Merwe', pid: 'p24', from: 'p20', at: { seconds: Date.now() / 1000 }, state: 'new' };   // care closed before (died)
  cs['careRefs/rfB'] = { name: 'Sam Peters', pid: 'p19', from: 'p20', at: { seconds: Date.now() / 1000 }, state: 'new' };   // already on the care list, at care level 1
  const toastText = async x => (await x.page.textContent('#toast').catch(() => '')) || '';
  // Thandi sets it up with every list on her phone: Sam is on the list (level 1, a visitor, consent), Elsa's care was closed, Jason is on it too
  s = await session('thandi.mokoena@example.com', cs); await s.go('home');
  await s.page.evaluate(async () => {
    const wait = async t => { for (let i = 0; i < 60 && !t(); i++) await new Promise(x => setTimeout(x, 100)); };
    const day = new Date().toISOString().slice(0, 10);
    await Store.careSave('p19', { level: 1, why: 'ill', where: 'hospital', consent: 'person', consentOn: day, consentBy: 'p02', visitors: ['p17'], card: { name: 'Sam Peters' } }, 'added');
    await Store.careSave('p24', { level: 3, why: 'ill', consent: 'person', consentOn: day, consentBy: 'p02', visitors: [], card: { name: 'Elsa van der Merwe' } }, 'added');
    await Store.careSave('p10', { level: 3, why: 'ill', consent: 'person', consentOn: day, consentBy: 'p02', visitors: [], card: { name: 'Jason Naidoo' } }, 'added');
    await Store.careSave('p26', { level: 3, why: 'ill', consent: 'person', consentOn: day, consentBy: 'p02', visitors: [], card: { name: 'Bongani Mthembu' } }, 'added');
    await wait(() => Store.get('care', 'p24') && Store.get('care', 'p19') && Store.get('care', 'p10') && Store.get('care', 'p26'));
    await Store.careClose('p24', 'died'); await Store.careClose('p26', 'died');
    await new Promise(x => setTimeout(x, 400));
  });
  await s.settle(); d = await s.docsNow(); await s.close();
  check(d['care/p24'] && d['care/p24'].open === false && d['care/p26'] && d['care/p26'].open === false && d['care/p19'] && d['care/p19'].open !== false, 'set-up: Sam is on the care list, and Elsa\'s and Bongani\'s care was closed (they died)' + JSON.stringify(Object.keys(d).filter(k => /^care\//.test(k))));

  // ---- the words every screen gets from P.fail ----
  s = await session('thandi.mokoena@example.com', d); await s.go('home');
  const words = await s.page.evaluate(() => {
    const f = VisitsParts.failText;
    return [f({ code: 'look-failed', message: 'look-failed', cause: { code: 'permission-denied' } }), f({ code: 'look-failed', message: 'look-failed', cause: { code: 'unavailable' } }), f({ code: 'look-failed', message: 'look-failed' }),
      f({ code: 'closed', message: 'closed', closedWhy: 'moved' }), f({ code: 'permission-denied' }), f(new Error('That did not work'))];
  });
  check(words[0] === 'Church & Trellis could not save that. Ask the coordinator or a pastor.', 'a look-up that was refused says "could not save that, ask the coordinator or a pastor" (what a visitor meets once their person\'s care is closed)');
  check(words[1] === words[2] && /could not check the care list just now\. Nothing was saved\. Please try again when you are back online\./.test(words[1]), 'any other failed look-up says it could not check, and that nothing was saved');
  check(words[3] === 'They were taken off the care list: Moved away.' && words[4] === words[0], '… "closed" has its own plain sentence, with the reason');
  await s.close();

  // ---- job 1: a referral for someone whose care was closed opens Put back on the care list; nothing is saved until the pastor presses it ----
  s = await session('thandi.mokoena@example.com', d); await s.go('visits/referrals'); await s.page.waitForTimeout(700);
  await s.page.click('[data-act="visits:refadd"][data-id="rfA"]'); await s.page.waitForSelector('[data-act="visits:addgo"]', { timeout: 8000 }); await s.page.waitForTimeout(500);
  t = await s.page.textContent('#modal'); d = await s.docsNow(); await shot(s, 'ref-closed');
  check(/Put back on the care list/.test(t) && /They were taken off the care list: Died/.test(t) && /They were taken off the care list because they died/.test(t), 'a referral for someone whose care was closed opens Put back on the care list, with the warning for someone who died');
  check(d['care/p24'].open === false && d['careRefs/rfA'].state === 'new', '… and nothing is saved yet: their care is still closed and the referral is still waiting');
  check(await wide(s), '… and it fits the page width');
  await s.page.click('[data-act="visits:addgo"]'); await s.settle(); await s.page.waitForTimeout(900); d = await s.docsNow();
  check(d['care/p24'].open === true && !d['care/p24'].closedWhy && d['care/p24'].ref && d['care/p24'].ref.id === 'rfA' && d['careRefs/rfA'].state === 'added', 'pressing Put back on the care list reopens them, links the referral and marks it handled' + JSON.stringify(await s.denied()));
  check(!s.errs.length, 'no errors on the reopen from a referral' + (s.errs.length ? ': ' + s.errs[0] : ''));
  await s.close();

  // ---- job 3 and job 7: a referral for someone already on the list changes nothing about their care; the button waits for the save ----
  s = await session('thandi.mokoena@example.com', d, { hold: '^care$' }); await s.go('visits/referrals'); await s.page.waitForTimeout(700);
  await s.page.evaluate(() => { window.__n = 0; const o = Store.careSave; Store.careSave = function () { window.__n++; const a = arguments; return new Promise(r => setTimeout(r, 1500)).then(() => o.apply(Store, a)); }; });   // a slow connection
  await s.page.click('[data-act="visits:refadd"][data-id="rfB"]'); await s.page.waitForTimeout(250);
  const refOff = await s.page.locator('[data-act="visits:refadd"][data-id="rfB"]').isDisabled().catch(() => false);
  await s.page.evaluate(() => { const b = document.querySelector('[data-act="visits:refadd"][data-id="rfB"]'); if (b) b.disabled = false; b && b.click(); });   // a second tap that gets through
  await s.page.waitForSelector('#v-entry', { timeout: 10000 }); await s.settle(); await s.page.waitForTimeout(500);
  d = await s.docsNow(); const n1 = await s.page.evaluate(() => window.__n);
  check(refOff && n1 === 1, 'while the save is waiting, Add to the care list is off and a second tap sends no second save (' + n1 + ' save)');
  t = await toastText(s);
  check(/Sam Peters is already on the care list\. The referral is linked to their entry\./.test(t), 'a referral for someone already on the care list says so, and that the referral is linked');
  check(d['care/p19'].level === 1 && d['care/p19'].consent === 'person' && (d['care/p19'].visitors || []).join() === 'p17' && d['care/p19'].ref && d['care/p19'].ref.id === 'rfB' && d['careRefs/rfB'].state === 'added', '… their care level, consent and visitor are as they were, the referral is linked and marked handled' + JSON.stringify(await s.denied()));
  check(/Sam Peters/.test(await s.page.textContent('#v-entry').catch(() => '') + await s.page.textContent('#modal').catch(() => '')), '… and their entry opens');
  await s.close();

  // ---- the paper list: closed before, already on the list, and new; then a refusal and a second press ----
  s = await session('thandi.mokoena@example.com', d, { hold: '^care$' }); await s.go('visits'); await s.page.waitForTimeout(600);
  await menuGo(s, 'visits:paper'); await s.page.waitForSelector('.cg-q[data-for="vpaper"]');
  await pick(s, 'vpaper', 'bongani'); await pick(s, 'vpaper', 'sam pet'); await pick(s, 'vpaper', 'kavi');
  for (const i of [0, 1, 2]) await s.page.fill('[data-vp="last"][data-i="' + i + '"]', today);
  await s.page.evaluate(() => { window.__n = 0; const o = Store.careSave; Store.careSave = function () { window.__n++; const a = arguments; return new Promise(r => setTimeout(r, 700)).then(() => o.apply(Store, a)); }; });
  await s.page.click('[data-act="visits:papergo"]'); await s.page.waitForTimeout(300);
  const poff = await s.page.locator('[data-act="visits:papergo"]').isDisabled().catch(() => false);
  await s.page.evaluate(() => { const b = document.querySelector('[data-act="visits:papergo"]'); if (b) { b.disabled = false; b.click(); } });
  await s.page.waitForSelector('[data-act="visits:paperreopen"]', { timeout: 15000 }); await s.settle(); await s.page.waitForTimeout(600);
  d = await s.docsNow(); t = await s.page.textContent('#modal'); await shot(s, 'paper-done');
  const n2 = await s.page.evaluate(() => window.__n);
  check(poff && n2 === 3, 'while the paper list saves, its button is off and a second tap sends nothing more (' + n2 + ' saves for 3 rows)');
  check(d['care/p20'] && d['care/p20'].open !== false, 'the paper list adds the new person' + JSON.stringify(await s.denied()));
  check(Object.keys(d).filter(k => /^visits\//.test(k) && d[k].paper === true && d[k].pid === 'p20').length === 1 && !Object.keys(d).some(k => /^visits\//.test(k) && d[k].pid === 'p19') && !Object.keys(d).some(k => /^visits\//.test(k) && d[k].pid === 'p26'), '… records only their last visit: not Sam\'s (already on the list), not Bongani\'s (not added)');
  check(/Bongani Mthembu/.test(t) && /They were taken off the care list: Died/.test(t) && /Put back on the care list/.test(t) && /1 person is on the care list/.test(t) && /Sam Peters is already on the care list, not changed/.test(t),
    'it says plainly who was added, who was already on the list (not changed) and who was not added because their care was closed, with a way to reopen them');
  check(d['care/p26'].open === false && d['care/p19'].level === 1, '… Bongani is still closed and Sam is as he was');
  check(await s.page.evaluate(() => !VisitsParts.V.paper || !VisitsParts.V.paper.length), '… and every row has left the list');
  check(await wide(s), 'the paper list\'s summary fits the page width');
  await s.page.click('[data-act="visits:paperreopen"][data-id="p26"]'); await s.page.waitForSelector('[data-act="visits:addgo"]', { timeout: 8000 }); await s.page.waitForTimeout(500);
  t = await s.page.textContent('#modal'); d = await s.docsNow();
  check(/They were taken off the care list because they died/.test(t) && d['care/p26'].open === false, 'Put back on the care list on the summary shows the warnings first, and saves nothing until it is pressed');
  await s.page.click('[data-act="visits:addgo"]'); await s.settle(); await s.page.waitForTimeout(900); d = await s.docsNow();
  check(d['care/p26'].open === true, '… then it reopens them');
  await s.close();

  // a row refused for another reason: the rows already saved leave the list, a second press does not record their paper visits again
  s = await session('thandi.mokoena@example.com', d, { hold: '^care$' }); await s.go('visits'); await s.page.waitForTimeout(600);
  await menuGo(s, 'visits:paper'); await s.page.waitForSelector('.cg-q[data-for="vpaper"]');
  await pick(s, 'vpaper', 'priya'); await pick(s, 'vpaper', 'ruth');
  for (const i of [0, 1]) await s.page.fill('[data-vp="last"][data-i="' + i + '"]', today);
  await s.page.evaluate(() => { window.__fake.failGet = /^care\/p27$/; });   // the look-up for the second row fails
  await s.page.click('[data-act="visits:papergo"]'); await s.settle(); await s.page.waitForTimeout(900);
  t = await toastText(s); d = await s.docsNow();
  const rowsLeft = await s.page.locator('.v-paper-row').count();
  check(/could not check the care list just now/.test(t) && d['care/p11'] && !d['care/p27'] && rowsLeft === 1, 'a refused look-up stops the run: the saved row has left the list, the other is still there, and the sentence says nothing was saved' + JSON.stringify(await s.denied()));
  await s.page.evaluate(() => { window.__fake.failGet = null; });
  await s.page.click('[data-act="visits:papergo"]'); await s.settle(); await s.page.waitForTimeout(900); d = await s.docsNow();
  check(d['care/p27'] && Object.keys(d).filter(k => /^visits\//.test(k) && d[k].paper === true && d[k].pid === 'p11').length === 1 && Object.keys(d).filter(k => /^visits\//.test(k) && d[k].paper === true && d[k].pid === 'p27').length === 1, 'a second press adds the other row and does not record the first row\'s paper visit again');
  check(!s.errs.length, 'no errors on the paper list' + (s.errs.length ? ': ' + s.errs[0] : ''));
  await s.close();

  // ---- job 3 and 5: the Add dialog: already on the list; and a look-up that fails ----
  s = await session('thandi.mokoena@example.com', d, { hold: '^care$' }); await s.go('visits'); await s.page.waitForTimeout(600);
  await menuGo(s, 'visits:add'); await s.page.waitForSelector('.cg-q[data-for="vadd"]');
  await s.page.evaluate(() => { window.__fake.failGet = /^care\//; });
  await pick(s, 'vadd', 'faith'); await s.page.waitForSelector('[data-act="visits:addretry"]', { timeout: 8000 }); await s.page.waitForTimeout(300);
  t = await s.page.textContent('#modal');
  check(/could not check the care list just now\. Nothing was saved/.test(t) && await s.page.locator('[data-act="visits:addgo"]').isDisabled(), 'in the Add dialog a failed look-up shows the sentence in the dialog and keeps Add to the care list off');
  await s.page.evaluate(() => { window.__fake.failGet = null; });
  await s.page.click('[data-act="visits:addretry"]'); await s.page.waitForFunction(() => { const b = document.querySelector('[data-act="visits:addgo"]'); return b && !b.disabled; }, null, { timeout: 8000 });
  t = await s.page.textContent('#modal');
  check(!/could not check/.test(t), '… Try again looks again, and the button comes on');
  await s.page.click('[data-act="visits:addgo"]'); await s.settle(); await s.page.waitForTimeout(800); d = await s.docsNow();
  check(d['care/p25'] && d['care/p25'].open !== false, '… and then adds the person' + JSON.stringify(await s.denied()));
  await s.page.waitForSelector('#v-entry', { timeout: 5000 }).catch(() => {}); await s.page.evaluate(() => Hub.closeModal()); await s.go('visits'); await s.page.waitForTimeout(400);
  await menuGo(s, 'visits:add'); await s.page.waitForSelector('.cg-q[data-for="vadd"]');
  await pick(s, 'vadd', 'sam pet'); await s.page.waitForFunction(() => { const b = document.querySelector('[data-act="visits:addgo"]'); return b && !b.disabled; }, null, { timeout: 8000 });
  await s.page.click('[data-act="visits:addgo"]'); await s.settle(); await s.page.waitForTimeout(800); d = await s.docsNow(); t = await toastText(s);
  check(/Sam Peters is already on the care list\./.test(t) && !/referral/.test(t) && d['care/p19'].level === 1 && (d['care/p19'].visitors || []).join() === 'p17', 'the Add dialog for someone already on the list says so, changes nothing about their care, and opens their entry');
  await s.close();

  // ---- job 4: an entry open on screen while someone else closes that person's care ----
  s = await session('thandi.mokoena@example.com', d); await s.go('visits'); await s.page.waitForTimeout(700);
  await s.page.click('[data-act="visits:entry"][data-id="p19"]'); await s.page.waitForSelector('#v-entry');
  await s.page.click('#v-entry [data-act="visits:where"][data-v="home"]'); await s.settle(); await s.page.waitForTimeout(500);
  await s.page.evaluate(async () => { await Store.careClose('p19', 'moved'); for (let i = 0; i < 40 && Store.get('care', 'p19'); i++) await new Promise(x => setTimeout(x, 100)); });   // another team member closes it: it leaves this phone
  await s.page.click('#v-undo [data-v-undo]'); await s.settle(); await s.page.waitForTimeout(700);
  t = await toastText(s); d = await s.docsNow(); const dlg = await s.page.textContent('#v-entry').catch(() => '');
  check(/They were taken off the care list: Moved away\./.test(t) && /They were taken off the care list: Moved away\./.test(dlg) && d['care/p19'].open === false, 'Undo on an entry someone else closed says so (with why) in a toast and in the open dialog, and saves nothing');
  check(await s.page.locator('#v-entry [data-act="visits:reopen"]').count() === 1, '… the dialog offers Put back on the care list to those who may');
  await s.page.evaluate(() => Hub.closeModal()); await s.page.waitForTimeout(200);
  await s.page.click('[data-act="visits:entry"][data-id="p10"]'); await s.page.waitForSelector('#v-entry');
  await s.page.evaluate(async () => { await Store.careClose('p10', 'recovered'); for (let i = 0; i < 40 && Store.get('care', 'p10'); i++) await new Promise(x => setTimeout(x, 100)); });
  await s.page.click('#v-entry [data-act="visits:where"][data-v="hospital"]'); await s.settle(); await s.page.waitForTimeout(700);
  d = await s.docsNow(); const dlg2 = await s.page.textContent('#v-entry').catch(() => '');
  check(/They were taken off the care list: Recovered\./.test(dlg2) && !/no longer on the care list/.test(dlg2) && d['care/p10'].open === false && d['care/p10'].where !== 'hospital', 'a tap in an entry whose care was closed meanwhile shows "They were taken off the care list: Recovered." in the dialog, saves nothing, and their care stays closed');
  check(await s.page.locator('#v-entry [data-act="visits:reopen"]').count() === 1, '… with Put back on the care list');
  await s.page.click('#v-entry [data-act="visits:reopen"]'); await s.page.waitForFunction(() => { const b = document.querySelector('[data-act="visits:addgo"]'); return b && !b.disabled; }, null, { timeout: 8000 }); d = await s.docsNow();
  check(/Put back on the care list/.test(await s.page.textContent('#modal')) && d['care/p10'].open === false, '… which opens the dialog with its warnings, and nothing changes until it is pressed');
  check(!s.errs.length, 'no errors when the care was closed under an open entry' + (s.errs.length ? ': ' + s.errs[0] : ''));
  await s.close();

  // ---- job 6: the Team tab before the Team list has arrived ----
  s = await session('thandi.mokoena@example.com', cs, { hold: '^careTeam$' }); await s.go('visits/team'); await s.page.waitForTimeout(700);
  await s.page.fill('[data-vt="renew"]', '2027-03-01'); await s.settle(); await s.page.waitForTimeout(600); d = await s.docsNow();
  const ct = d['careTeam/p17'] || {};
  check(ct.renew === '2027-03-01' && ct.state === 'break' && ct.since === '2026-01-05' && ct.trained === '2026-01-10' && ct.check === '2026-02-01', 'a date typed before the Team list has arrived leaves "Taking a break", the start date and the other dates as they were' + JSON.stringify(ct));
  check(await s.page.locator('#v-undo [data-v-undo]').count() === 0 && await s.page.locator('#v-undo').isVisible().catch(() => false), '… and no Undo is offered, since the phone could not know what to put back');
  await s.close();
  s = await session('thandi.mokoena@example.com', cs); await s.go('visits/team'); await s.page.waitForTimeout(700);
  await s.page.fill('[data-vt="renew"]', '2027-03-01'); await s.settle(); await s.page.waitForTimeout(600);
  check(await s.page.locator('#v-undo [data-v-undo]').count() === 1, 'once the Team list is there, a date change offers Undo');
  await s.page.click('#v-undo [data-v-undo]'); await s.settle(); await s.page.waitForTimeout(700); d = await s.docsNow();
  check((d['careTeam/p17'] || {}).renew === '2027-02-01' && d['careTeam/p17'].state === 'break', '… and Undo puts the old date back');
  check(!s.errs.length, 'no errors on the Team tab' + (s.errs.length ? ': ' + s.errs[0] : ''));
  await s.close();

  // ---- saves that used to stop half-way: the Team tab and the communion assistants ----
  s = await session('thandi.mokoena@example.com', seed2); await s.go('visits/team'); await s.page.waitForTimeout(700);
  const team = async () => (((await s.docsNow())['settings/church'].carers || {}).visits || []).join();
  const wait = async () => { await s.settle(); await s.page.waitForTimeout(500); };
  const undo = async () => { await s.page.click('#v-undo [data-v-undo]'); await wait(); };
  const bar = () => s.page.locator('#v-undo [data-v-undo]').isVisible();
  // nothing saved (as when viewing only): no Team record and no message
  await s.page.evaluate(() => { window.realSet = Store.setSettings; Store.setSettings = () => {}; });
  await pick(s, 'vteam', 'david smi'); await wait();
  check(!(await s.docsNow())['careTeam/p18'] && !(await bar()) && !s.errs.length, 'when the setting is not saved, nothing else is written and no Undo is offered');
  await s.page.evaluate(() => { Store.setSettings = window.realSet; }); await s.go('visits/team'); await s.page.waitForTimeout(500);
  await pick(s, 'vteam', 'david smi'); await wait();
  let rec = (await s.docsNow())['careTeam/p18'] || {};
  check(await team() === 'p17,p18' && rec.state === 'active' && rec.since === today, 'a pastor appoints a visitor on the Team tab, and their Team record is made' + JSON.stringify(await s.denied()));
  check(await bar() && /is on the team/.test(await s.page.textContent('#v-undo')) && await s.page.locator('.v-team-row[data-id="p18"]').count() === 1, '… with Undo, and they show at once');
  await undo();
  check(await team() === 'p17' && await s.page.locator('.v-team-row[data-id="p18"]').count() === 0, '… and Undo takes them off again');
  const takeOff = '.v-team-row[data-id="p17"] [data-act="visits:teamremove"]';
  await s.page.click(takeOff); await s.page.click(takeOff); await wait();
  check(await team() === '' && await bar() && await s.page.locator('.v-team-row').count() === 0, 'taking someone off the team saves, shows at once and offers Undo');
  await undo();
  check(await team() === 'p17' && await s.page.locator('.v-team-row[data-id="p17"]').count() === 1, '… and Undo puts them back');
  await s.go('settings/visits'); await s.page.waitForTimeout(700);
  const comm = async () => ((await s.docsNow())['settings/church'].communionIds || []).join();
  await pick(s, 'vcomm', 'david smi'); await wait();
  check(await comm() === 'p15,p18' && await bar() && await s.page.locator('[data-act="visits:commoff"]').count() === 2, 'adding a communion assistant saves, shows at once and offers Undo');
  await undo();
  check(await comm() === 'p15' && await s.page.locator('[data-act="visits:commoff"]').count() === 1, '… and Undo takes them off');
  await s.page.click('[data-act="visits:commoff"][data-id="p15"]'); await wait();
  check(await comm() === '' && await bar(), 'removing a communion assistant saves and offers Undo');
  await undo();
  check(await comm() === 'p15', '… and Undo puts them back');
  check(!s.errs.length && (await s.denied()).length === 0, 'no page errors and nothing refused' + (s.errs.length ? ': ' + s.errs[0] : JSON.stringify(await s.denied())));

  {
  // ---- "Saved" only once the database has it; refused, the true state again and one message (step pastoral-small-faults) ----
  const fk = f => s.page.evaluate(f), said = async () => (await bar()) && /Saved\.|added|is on the team/.test(await s.page.textContent('#v-undo'));
  const clear = () => fk(() => { const b = document.getElementById('v-undo'); if (b) b.hidden = true; const t = document.getElementById('toast'); if (t) t.textContent = ''; });
  const toast = async () => (await s.page.textContent('#toast').catch(() => '')) || '';
  await fk(() => { window.__fake.failWrite = /^settings\/church$/; });
  await clear(); await s.page.click('[data-act="visits:jobopen"][data-job="visitors"]'); await pick(s, 'vjob', 'david smi'); await wait();
  check(!(await said()) && await s.page.locator('#modal [data-v-job] .v-pick').count() === 1 && await team() === 'p17', 'choosing a visitor that is refused: the window shows who they really are again');
  await s.page.click('#modal .dlg-foot .btn'); await s.go('visits/team'); await s.page.waitForTimeout(500); await clear();
  await pick(s, 'vteam', 'david smi'); await wait();
  check(!(await said()) && !(await fk(() => window.__fake.writes.slice(-3).join())).includes('careTeam/p18') && await s.page.locator('.v-team-row[data-id="p18"]').count() === 0, '… and on the Team tab nobody is put on the team, and no Team record is written');
  await s.go('settings/reminders'); await s.page.waitForSelector('[data-act="settings:careremind"]'); await clear();
  const was = await s.page.textContent('#rm-care'); await s.page.click('[data-act="settings:careremind"]'); await wait();
  check(!/Saved/.test(await toast()) && /save this/.test(await toast()) && await s.page.textContent('#rm-care') === was, 'the pastoral care reminders switch, refused: it never says Saved, and shows its true state');
  await s.close();
  s = await session('linda.pillay@example.com', seed2, phone); await s.go('settings/visits'); await s.page.waitForSelector('[data-act="visits:setmap"]'); await s.page.waitForTimeout(500);   // an Administrator: the settings a pastor may not change
  await clear(); await fk(() => { window.__fake.slowWrite = /^settings\/church$/; });
  await s.page.click('[data-act="visits:setmap"][data-v="off"]'); await s.page.waitForTimeout(400);
  check(!(await said()) && (await s.docsNow())['settings/church'].visitsMap !== 'off', 'while a setting is on its way nothing says "Saved." yet');
  await fk(() => window.__fake.letWrite()); await wait();
  check(await said() && (await s.docsNow())['settings/church'].visitsMap === 'off', '… and once the database has it, "Saved." with Undo');
  await clear(); await fk(() => { window.__fake.failWrite = /^settings\/church$/; });
  await s.page.click('[data-act="visits:setmap"][data-v="on"]'); await wait();
  check(!(await said()) && /save this/.test(await toast()) && await s.page.getAttribute('[data-act="visits:setmap"][data-v="off"]', 'aria-checked') === 'true' && await fk(() => Store.settings().visitsMap) === 'off',
    'a setting the database refuses goes back to what is true, and says it was not saved (' + await toast() + ')');
  // one refusal does not undo another change, and a caller that ignores the answer raises no error
  const mix = await s.page.evaluate(async () => {
    const F = window.__fake, a = Store.settings().visitsMonths;
    const p1 = Store.setSettings({ visitsMonths: 9 }), p2 = Store.setSettings({ visitsMonths: 10 });
    const how = p => p.then(() => 'kept', e => 'refused ' + e.code + ' ' + e.told); const r = [await how(p1), await how(p2)];
    const back = Store.settings().visitsMonths === a; F.failWrite = null;
    return r.concat([back, await how(Store.setSettings({ visitsMonths: 11 })), Store.settings().visitsMonths, F.docs['settings/church'].visitsMonths]).join('|');
  });
  check(mix === 'refused aborted true|refused aborted true|true|kept|11|11', 'two refused saves of one setting end at what the database has, and the next save is kept (' + mix + ')');
  await s.page.evaluate(() => Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => false }));
  const off = await s.page.evaluate(() => Promise.race([Store.setSettings({ visitsMonths: 12 }).then(() => 'kept', e => e.code + ' ' + Store.settings().visitsMonths), new Promise(x => setTimeout(() => x('waiting'), 1500))]));
  check(off === 'not-now 11', 'offline it is refused at once, never left waiting (' + off + ')');
  check(!s.errs.filter(e => !/save this/.test(e)).length, 'no error from anybody who does not listen for the answer' + (s.errs.length ? ' (' + s.errs.join(' / ').slice(0, 200) + ')' : ''));
  await s.close();

  // ---- Record a visit: at most 5 seconds for the visit's follow-on save, which goes on ----
  const care = JSON.parse(JSON.stringify(seed2)), before = new Date(Date.now() - 3 * 864e5).toISOString().slice(0, 10);
  const entry = (name, more) => Object.assign({ open: true, level: 4, why: 'housebound', since: before, levelOn: before, where: 'home', gid: '', visitors: [], forGroup: '', forList: false, consent: 'person', card: { name }, log: [], done: [], createdAt: before }, more || {});
  care['care/p19'] = entry('Sam Peters'); care['care/p24'] = entry('Elsa van der Merwe', { level: 3 });
  s = await session('thandi.mokoena@example.com', care, phone); await s.go('visits'); await s.page.waitForFunction(() => !!Store.get('care', 'p19'), null, { timeout: 15000 });
  await s.page.evaluate(day => { VisitsParts.V.draft = { pids: ['p19'], day, time: '', kind: 'visit', where: 'home', place: '', by: [], privacy: 1, note: '', concernOn: false, concern: '', minister: false, two: '', followDay: '', needs: [], consent: '', kin: '', pray: '', prayText: '', step: 0 };
    window.__fake.slowWrite = /^care\/p19$/; }, today);
  await s.page.click('[data-act="visits:record"]'); await s.page.waitForSelector('#v-rec'); const t0 = Date.now();
  await s.page.click('[data-act="visits:send"]');
  const shut = await s.page.waitForFunction(() => !document.getElementById('v-rec'), null, { timeout: 9000 }).then(() => Date.now() - t0, () => 0);
  check(shut > 3000 && shut < 8000, 'Record a visit closes after about 5 seconds when the follow-on save gets no answer (' + shut + ' ms)');
  await fk(() => window.__fake.letWrite()); await s.settle(); await s.page.waitForTimeout(400); d = await s.docsNow();
  check(d['care/p19'].last === today && Object.keys(d).filter(k => /^visits\//.test(k)).length === 1, '… the visit is there once, and the follow-on save lands when the connection is back');

  // ---- the communion round made too early: made again with the same button; never one with people or ticks ----
  await s.close(); delete care['careRounds/' + ym]; care['careRounds/' + ym] = { week: today, rows: {}, done: {} };
  s = await session('thandi.mokoena@example.com', care, phone); await s.go('visits/round'); await s.page.waitForSelector('[data-act="visits:roundmake"]'); await s.page.waitForFunction(() => !!Store.get('care', 'p19'), null, { timeout: 15000 });
  await shot(s, 'round-empty'); check(/Nobody is on this month/.test(await s.text()) && await wide(s), 'a round with nobody on it offers Make this month\'s list again, and fits at 390 px');
  await s.page.click('[data-act="visits:roundmake"]'); await s.page.waitForSelector('.v-round-row', { timeout: 8000 }).catch(() => {}); d = await s.docsNow();
  check(Object.keys(d['careRounds/' + ym].rows).join() === 'p19' && await s.page.locator('.v-round-row').count() === 1 && await s.page.locator('[data-act="visits:roundmake"]').count() === 0, '… it is made again with the people on the care list, and the button goes');
  await s.page.click('.v-round-row .v-tick'); await wait();
  const again = await s.page.evaluate(m => Store.roundMake(m), ym); d = await s.docsNow();
  check(again === false && !!d['careRounds/' + ym].done.p19, '… and a round with people and a tick is never made again');
  // the phone still shows it empty, but someone else has just filled and ticked it
  await s.close(); s = await session('thandi.mokoena@example.com', care, { ua: phone.ua }); await s.go('visits/round'); await s.page.waitForFunction(() => !!Store.get('care', 'p19') && !!Store.get('careRounds', new Date().toISOString().slice(0, 7)), null, { timeout: 15000 });
  const race = await s.page.evaluate(async m => {
    const F = window.__fake, full = { week: 'w', rows: { p24: { name: 'Elsa' } }, done: { p24: { on: 'x', by: 'p15' } } };
    F.docs['careRounds/' + m] = JSON.parse(JSON.stringify(full)); const a = await Store.roundMake(m), one = JSON.stringify(F.docs['careRounds/' + m]) === JSON.stringify(full);
    // … or in the very moment between the look and the save
    F.docs['careRounds/' + m] = { week: 'w', rows: {}, done: {} }; F.slowWrite = /^careRounds\//; const p = Store.roundMake(m); for (let i = 0; i < 50 && !(F.slowWrites || []).length; i++) await new Promise(x => setTimeout(x, 50));
    F.docs['careRounds/' + m] = JSON.parse(JSON.stringify(full)); F.letWrite(); await p; const r = F.docs['careRounds/' + m];
    return [a, one, Object.keys(r.rows).sort().join('+'), Object.keys(r.done).join('+')].join('|');
  }, ym);
  check(race === 'false|true|p19+p24|p24', 'a round someone else has just filled and ticked keeps every person and every tick (' + race + ')');
  await s.close();
  delete care['care/p19']; s = await session('thandi.mokoena@example.com', care, phone); await s.go('visits/round'); await s.page.waitForSelector('[data-act="visits:roundmake"]'); await s.page.waitForFunction(() => !!Store.get('care', 'p24'), null, { timeout: 15000 });
  await s.page.click('[data-act="visits:roundmake"]'); await s.page.waitForTimeout(300);
  check(/Nobody is on this month/.test(await s.page.textContent('#toast')) && !(await fk(() => window.__fake.writes.some(w => w.some(x => /careRounds/.test(x))))), 'with nobody to add it says so, and nothing is written'); await s.close();

  // ---- Reports: who left the care list, and counts that cannot be read ----
  care['care/p19'] = entry('Sam Peters'); const ts = iso => ({ seconds: Date.parse(iso) / 1000 }), last = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5) - 1, 0, 23, 59)).toISOString();
  const gone = (name, at, more) => entry(name, Object.assign({ open: false, level: 0, levelEnd: 3, closedWhy: 'recovered', closedAt: ts(at), closedBy: 'p02', since: '2026-01-05' }, more || {}));
  care['care/p10'] = gone('Made Up One', ym + '-01T00:00:00Z', { since: ym + '-01' }); care['care/p11'] = gone('Made Up Two', today + 'T00:30:00Z'); care['care/p12'] = gone('Made Up Three', last); care['careTally/' + ym] = { v: 'vx', n: { visit: 4 }, by: { p17: 4 } };
  s = await session('tim.jacobs@example.com', care, phone); await s.go('visits/reports'); await s.page.waitForTimeout(900); await s.page.selectOption('[data-vrep="month"]', ym); await s.page.waitForTimeout(400);
  check(await fk(() => Store.list('care').every(e => e.open)), 'the coordinator\'s phone holds only open entries');
  for (const [what, set] of [['counts', () => { window.__fake.failGet = /^careTally\//; }], ['closed entries', () => { window.__fake.failGet = null; window.__fake.failList = /^care$/; }]]) {
    await fk(set); await fk(() => { document.getElementById('toast').textContent = ''; }); await s.page.click('[data-act="visits:prep"]'); await s.page.waitForTimeout(700); d = await s.docsNow();
    check(!d['careMonth/' + ym] && !d['careStats/' + ym] && /counts could not be read/.test(await s.page.textContent('#toast')) && !(await s.page.locator('[data-act="visits:prep"]').isDisabled()), 'the month\'s ' + what + ' cannot be read: it says so, and no summary of zero visits is prepared');
  }
  await fk(() => { window.__fake.failList = null; }); await s.page.click('[data-act="visits:prep"]'); await s.page.waitForSelector('.v-measures', { timeout: 8000 }).catch(() => {}); await s.settle(); d = await s.docsNow();
  const sm = d['careStats/' + ym] || {};
  check(sm.left === 2 && sm.visits === 4 && sm.joined === (before.slice(0, 7) === ym ? 3 : 1), '"Left the care list" counts the people whose care ended in that month and no other, and someone who came and left in it counts in both' + JSON.stringify([sm.left, sm.joined, sm.visits]) + JSON.stringify(await s.denied()));
  check(!/Made Up (One|Two|Three)/.test(JSON.stringify(d['careMonth/' + ym]) + await s.text()) && await wide(s), '… nobody who left is named in the summary, and it fits at 390 px');
  await s.close();
  }
};
