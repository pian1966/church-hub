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
  await s.page.click('[data-act="visits:add"]'); await s.page.waitForSelector('.cg-q[data-for="vadd"]'); await pick(s, 'vadd', 'kavi');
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
};