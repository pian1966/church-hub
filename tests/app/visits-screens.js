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

  // ---- the pastor: an empty page, then adding someone ----
  let s = await session('thandi.mokoena@example.com', seed); await s.go('visits'); await s.page.waitForTimeout(500);
  let t = await s.text();
  check(/Nobody is on the care list yet/.test(t) && /Record a visit/.test(t) && !s.errs.length, 'the pastor opens Pastoral care and sees one friendly empty state' + (s.errs.length ? ': ' + s.errs[0] : ''));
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
  await s.close();

  // ---- a named visitor records a visit in a few taps ----
  s = await session('megan.smith@example.com', d, phone); await s.go('visits'); await s.page.waitForTimeout(500);
  await s.page.click('[data-act="visits:record"]'); await s.page.waitForSelector('#v-rec');
  await pick(s, 'vrec', 'sam pet'); await shot(s, 'rec1');
  await s.page.fill('[data-vk="note"]', 'A made-up note: we prayed together.'); await s.page.waitForTimeout(150);
  check(await s.page.locator('.v-priv-opt').count() === 3, 'recording a visit: "Who may read this?" is three big gentle choices');
  await s.page.click('.v-priv-opt[data-v="1"]'); await shot(s, 'rec2');
  check(await wide(s), 'the Record a visit screen fits at 390 px');
  await s.page.click('[data-act="visits:send"]'); await s.settle(); await s.page.waitForTimeout(500);
  d = await s.docsNow();
  const vids = Object.keys(d).filter(k => /^visits\//.test(k));
  check(vids.length === 1 && d[vids[0]].pid === 'p19' && Object.keys(d).some(k => /^visitNotes\//.test(k)), 'the visit is recorded with its note' + (vids.length ? '' : ' (denied: ' + JSON.stringify(await s.denied()) + ')'));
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

  // ---- the sixth person for one visitor gets a gentle warning ----
  s = await session('thandi.mokoena@example.com', d, phone); await s.go('home');
  await s.page.evaluate(async () => { for (const id of ['p10', 'p11', 'p12', 'p13', 'p15']) await Store.careSave(id, { level: 3, why: 'ill', consent: 'none', visitors: ['p17'], card: { name: 'Made Up ' + id } }, 'added'); });
  await s.settle(); await s.go('visits'); await s.page.waitForTimeout(500);
  await s.page.click('.page-head details.menu > summary'); await s.page.click('.menu-list [data-act="visits:add"]'); await s.page.waitForSelector('.cg-q[data-for="vadd"]'); await pick(s, 'vadd', 'kavi');
  await s.page.click('[data-act="visits:addgo"]'); await s.page.waitForSelector('#v-entry');
  await pick(s, 'vvis', 'megan'); await s.settle(); await s.page.waitForTimeout(400); await shot(s, 'load');
  t = await s.page.textContent('#v-entry');
  check(/would now visit 7 people/.test(t), 'naming a visitor who already has six people shows a gentle warning, and it is still up to the pastor' + (JSON.stringify(await s.denied())));
  check(await wide(s), 'the entry fits at 390 px');
  await s.page.click('#v-entry [data-act="visits:closeask"]'); await s.page.waitForTimeout(300);
  t = await s.page.textContent('#modal');
  check(/Why is their care ending/.test(t) && /Asked not to be listed/.test(t), 'closing asks for a reason');
  await s.page.click('[data-act="visits:closewhy"][data-v="declined"]'); await s.page.waitForTimeout(200);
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
  s = await session('johan.vandermerwe@example.com', d, phone); await s.page.waitForTimeout(300); await s.go('visits/group'); await s.page.waitForTimeout(700);
  t = await s.text(); await shot(s, 'group');
  check(/Hilltop/.test(t) && /I visited/.test(t), 'a Care Group leader sees My group, with a one-tap I visited');
  check(await wide(s), 'My group fits at 390 px');
  await s.go('visits/ill'); await s.page.waitForTimeout(600); t = await s.text(); await shot(s, 'ill');
  check(/Sam Peters/.test(t) && /Hospital/.test(t) && !/Ward 4/.test(t) && !/0820000001/.test(t), 'the Seriously ill list shows the name and where, and nothing more (no ward, no phone)');
  check(await s.page.locator('.v-ill-row [data-act], .v-ill-row a').count() === 0, '… and there is nothing on it to open');
  check(await wide(s), 'the Seriously ill list fits at 390 px');
  await s.close();

  // the secretary: the Seriously ill list is the whole page
  s = await session('lerato.khumalo@example.com', d, phone); await s.go('visits'); await s.page.waitForTimeout(700); t = await s.text();
  check(/Sam Peters/.test(t) && /Since/.test(t) && await s.page.locator('[data-act="visits:record"]').count() === 0 && await s.page.locator('[data-act="visits:entry"]').count() === 0, 'the secretary sees the Seriously ill list and can open nothing more');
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
  await s.page.evaluate(async () => { await Store.careClose('p20', 'recovered'); await new Promise(x => setTimeout(x, 400)); }); await s.settle();
  d = await s.docsNow(); check(d['care/p20'] && d['care/p20'].open === false && d['care/p20'].closedWhy === 'recovered', 'a pastor closes someone\'s care' + JSON.stringify(await s.denied()));
  await s.go('people/p/p20'); await s.page.waitForTimeout(700);
  await s.page.click('#v-care-p20 [data-act="visits:addthis"], #v-care-p20 [data-act="visits:reopen"]'); await s.page.waitForTimeout(800);
  t = await s.page.textContent('#modal') || ''; await shot(s, 'reopen');
  check(/Reopen their care/.test(t) && /Their care was closed: Recovered/.test(t), 'on their page, the pastor reopens their care: the dialog says it was closed and why');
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
};
