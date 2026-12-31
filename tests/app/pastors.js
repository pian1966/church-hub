/* Church & Trellis – browser test, part: What Pastors can do (Settings), and what a Pastor then sees and may save.
 * One part of tests/app.test.js, which starts the browser and runs every part in turn: node tests/app.test.js */
'use strict';
module.exports = async function (ctx) {
  const { check, finish, seedDocs, session } = ctx;
  let docs, s;
  // Manage rosters is ticked from the start for a church with no Pastor yet; one with Pastors and no ticks saved gains nothing by itself (step B1c)
  console.log('Pastors and rosters, from the start:');
  {
    const wait = s => s.page.waitForTimeout(9000), PIETER = 'roles/pieter.vanwyk@example.com';
    const noPastors = seedDocs(); ['p02', 'p03'].forEach(id => { noPastors['people/' + id].appRole = 'member'; }); Object.keys(noPastors).filter(k => k.startsWith('roles/') && noPastors[k].role === 'pastor').forEach(k => { noPastors[k].role = 'member'; });
    s = await session('linda.pillay@example.com', noPastors); await s.go('home'); await wait(s); await s.settle(); docs = await s.docsNow();
    check(JSON.stringify(docs['settings/church'].pastorCan) === '["rosters"]' && docs['settings/church'].churchName === noPastors['settings/church'].churchName, 'no Pastor yet and no ticks saved: Manage rosters is saved as ticked, and nothing else in the settings changes');
    await s.go('settings/pastors'); check(await s.page.$$eval('.st-pc:checked', b => b.map(x => x.value).join()) === 'rosters', '…the box shows it');
    await s.page.evaluate(() => { const p = JSON.parse(JSON.stringify(Store.get('people', 'p03'))); p.appRole = 'pastor'; Store.put('people', p); }); await s.settle(); await s.page.waitForTimeout(300); docs = await s.docsNow();
    check(docs[PIETER].role === 'pastor' && JSON.stringify(docs[PIETER].can) === '["rosters"]', '…and the first Pastor’s own access entry carries it, which is what the database rules read');
    await s.go('settings/access'); check(/Manage rosters/.test(await s.page.textContent('.acc-card[data-k="pastor"]')) && !/Nothing more/.test(await s.page.textContent('.acc-card[data-k="pastor"]')), '…the Pastor card says so too');
    await finish(s);
    s = await session('pieter.vanwyk@example.com', docs); await s.go('rosters'); check(await s.page.evaluate(() => Hub.can('rosters.manage') && Hub.can('rosters.publish') && !Hub.can('settings.manage')) && (await s.denied()).length === 0, '…and he may make and publish rosters, with nothing refused'); await finish(s);
    s = await session('linda.pillay@example.com', seedDocs()); await s.go('home'); await wait(s); docs = await s.docsNow();
    check(!('pastorCan' in docs['settings/church']) && !docs[PIETER].can, 'a church that already has Pastors and never saved its ticks: nothing is ticked, and no Pastor gains anything'); await s.go('settings/pastors');
    check(!(await s.page.$('.st-pc:checked')), '…and the boxes say the same'); await finish(s);
    const saved = JSON.parse(JSON.stringify(noPastors)); saved['settings/church'].pastorCan = []; s = await session('linda.pillay@example.com', saved); await s.go('home'); await wait(s);
    check(JSON.stringify((await s.docsNow())['settings/church'].pastorCan) === '[]', 'a church that saved its ticks with nothing ticked keeps it that way'); await finish(s);
    // A Pastor the phone hasn't heard of yet: the database is asked first
    s = await session('linda.pillay@example.com', noPastors); await s.go('home'); await s.page.evaluate(() => { window.__fake.docs['people/p03'].appRole = 'pastor'; }); await wait(s);
    check(!('pastorCan' in (await s.docsNow())['settings/church']), '…nor is it ticked when the database already has a Pastor this phone hasn’t heard of'); await finish(s);
  }
  console.log('What Pastors can do:');
  s = await session('thandi.mokoena@example.com', seedDocs()); await s.go('home');
  check(!(await s.page.$('nav a[href="#/settings"]')) && await s.page.evaluate(() => !Hub.can('leave.manage')), 'a Pastor without ticks has no Settings and can’t approve leave');
  await s.go('rosters/mine'); await s.page.waitForSelector('.me-tabs');
  check(/#\/me\/serve$/.test(s.page.url()) && !!(await s.page.$('nav a[href="#/rosters"]')), 'a Pastor’s own serving is on Me → Serving (the old address opens it); Rosters is in the menu for Service dates');
  await s.page.evaluate(() => { window.print = () => { window.__printed = document.getElementById('print-only').innerHTML; }; });
  await s.page.click('.page-head details.menu > summary'); await s.page.click('.page-head [data-act="rosters:print"]'); await s.page.waitForSelector('[data-act="rosters:printgo"]');
  await s.page.evaluate(() => { const d = Store.get('services', 'sv2').date; const el = document.getElementById('ro-pstart'); el.value = d; el.dispatchEvent(new Event('change', { bubbles: true })); });
  await s.page.click('[data-act="rosters:printgo"]');
  await s.page.waitForFunction(() => window.__printed, null, { timeout: 5000 }).catch(() => {});
  check(/ro-sheet/.test(await s.page.evaluate(() => window.__printed || '')), 'a Pastor prints the whole roster from Me → Serving');
  await finish(s);
  s = await session('linda.pillay@example.com', seedDocs()); await s.go('settings/pastors');
  check(await s.page.isVisible('#pastor-can') && /#\/settings\/pastors$/.test(s.page.url()) && !!(await s.page.$('.set-link.on[href="#/settings/access"]')), 'the old address opens Access and roles, at “What Pastors can do”');
  check(await s.page.$$eval('.acc-card', c => c.map(x => x.dataset.k).join()) === 'admin,pastor,rosters,kids,partner,attendee' && !!(await s.page.$('#st-att')) && !!(await s.page.$('#see-others')) && (await s.page.$$('#pastor-can')).length === 1,
    'Access and roles: a card for each kind of person, then each setting once (contact details, What Pastors can do, Attendees)');
  check(/Nothing more – tick what else below/.test(await s.page.textContent('.acc-card[data-k="pastor"]')) && !!(await s.page.$('.acc-card[data-k="rosters"] [data-act="hub:viewas"][data-r="rosters"]')), 'the cards say what each may do, with View as one tap away');
  check(!(await s.page.$('.st-pc[value="leave"]')), 'leave can’t be ticked for all Pastors (decided 4 Dec 2026: only Administrators and the Rector see everyone’s leave)');
  for (const v of ['settings', 'rosters']) await s.page.check('.st-pc[value="' + v + '"]');
  await s.page.waitForTimeout(1200); await s.settle(); await s.page.waitForTimeout(300);
  await s.go('settings/access'); await s.page.waitForTimeout(200);
  check(/Manage rosters/.test(await s.page.textContent('.acc-card[data-k="pastor"]')), 'the Pastors’ card follows the ticks');
  await s.go('settings/terminology'); await s.page.uncheck('.st-minister-role[value="Seniors Minister"]');
  await s.page.waitForTimeout(1200); await s.settle(); await s.page.waitForTimeout(300);
  docs = await s.docsNow();
  check(JSON.stringify(docs['settings/church'].pastorCan) === '["settings","rosters"]' && JSON.stringify(docs['roles/thandi.mokoena@example.com'].can) === '["rosters","settings"]',
    'ticking Settings and Rosters saves them and copies them onto each Pastor’s access entry');
  check(Array.isArray(docs['settings/church'].ministerRoles) && !docs['settings/church'].ministerRoles.includes('Seniors Minister'),
    'the selected ministry role list (Settings → Terminology) is saved in church settings');
  await finish(s);
  s = await session('thandi.mokoena@example.com', docs); await s.go('settings/pastors');
  check(!!(await s.page.$('nav a[href="#/settings"]')) && await s.page.evaluate(() => Hub.can('rosters.manage') && Hub.can('settings.manage') && !Hub.can('privacy.manage') && !Hub.can('leave.manage')), 'the Pastor now has Settings and Rosters – and nothing that wasn’t ticked');
  check(await s.page.$$eval('.st-pc', b => b.every(x => x.disabled)), '…but sees “What Pastors can do” without being able to change it');
  await s.page.evaluate(() => { Store.setSettings({ churchName: 'Changed by the Pastor' }, 'x'); }); await s.settle(); await s.page.waitForTimeout(300);
  docs = await s.docsNow();
  check(docs['settings/church'].churchName === 'Changed by the Pastor', 'a Pastor with the Settings tick can change the church’s settings');
  // Who hears why someone can't serve (28 Dec 2026): a Pastor with the Settings tick adds other people, but no Pastor, themselves included
  const extraNow = async () => ((await s.docsNow())['settings/church'].rosterExtra || []).join();
  await s.go('settings/services'); await s.page.waitForSelector('#st-rteam');
  check((await s.page.textContent('#st-rteam')).includes('Only an Administrator can add a Pastor here.'), 'Who hears about roster replies says that only an Administrator can add a Pastor');
  for (const [q, id, who] of [['thandi', 'p02', 'themselves'], ['pieter', 'p03', 'another Pastor']]) {
    check(await s.page.evaluate(i => Store.get('people', i).appRole, id) === 'pastor', '(' + id + ' is a Pastor in the made-up church)');
    await s.page.fill('.cg-q[data-for="st-rteam"]', q); await s.page.waitForTimeout(250);
    check(!(await s.page.$('#st-rteam [data-act="settings:rtadd"][data-id="' + id + '"]')), 'a Pastor with the Settings tick is not offered ' + who);
    for (const sure of ['', ' data-sure="1"']) {   // the button itself, as from a page left open: refused too, with or without the warning's yes
      await s.page.evaluate(([i, x]) => { document.querySelector('#st-rteam').insertAdjacentHTML('beforeend', '<button id="t-add" data-act="settings:rtadd" data-id="' + i + '"' + x + '>x</button>'); document.getElementById('t-add').click(); const b = document.getElementById('t-add'); if (b) b.remove(); }, [id, sure]);
      await s.settle();
    }
    check(await extraNow() === '' && !(await s.page.$('#modal .dialog')), '…nor added by the button itself');
  }
  await s.page.fill('.cg-q[data-for="st-rteam"]', 'clare'); await s.page.click('#st-rteam [data-act="settings:rtadd"][data-id="p15"]'); await s.settle();
  check(await extraNow() === 'p15', '…but can still add someone who is not a Pastor');
  // The same change sent straight through the Store, past the screen: the database refuses it, and nothing is saved (step pastor-reason-rules)
  const told = async () => { const c = (await s.docsNow())['settings/church']; return JSON.stringify([c.rosterExtra, c.rosterTeam]); }, before = await told();
  check(before === JSON.stringify([['p15'], ['p01', 'p05', 'p15']]), 'the two lists the database holds: the person chosen, and the team with them in it');
  for (const [i, id, who] of [[1, 'p02', 'themselves'], [2, 'p03', 'another Pastor']]) {
    await s.page.evaluate(x => { Store.setRosterExtra(['p15', x], 'x'); }, id); await s.settle(); await s.page.waitForTimeout(300);
    check(await told() === before && (await s.denied()).length === i, 'a Pastor with the Settings tick who adds ' + who + ' past the screen is refused by the database, and nothing is saved');
  }
  await s.page.evaluate(() => { Store.setSettings({ pastorCan: ['settings', 'rosters', 'privacy'] }, 'x'); }); await s.settle(); await s.page.waitForTimeout(300);
  docs = await s.docsNow();
  check(JSON.stringify(docs['settings/church'].pastorCan) === '["settings","rosters"]', '…but not what Pastors can do (the rules refuse it)');
  check((await s.denied()).length === 3, 'that change and the two Pastors added past the screen are the only things refused'); await s.close();

  console.log('The Senior Pastor (Rector) and the other Pastors:');
  s = await session('linda.pillay@example.com', docs); await s.go('settings/pastors');
  check(!(await s.page.$('.st-sc')), 'until a Senior Pastor is chosen, all Pastors have the same ticks');
  await s.page.selectOption('#st-senior', 'p02');
  await s.page.waitForTimeout(800); await s.settle(); await s.page.waitForSelector('.st-sc'); await s.page.waitForTimeout(300);
  docs = await s.docsNow();
  check(docs['settings/church'].seniorPastorId === 'p02' && JSON.stringify(docs['settings/church'].seniorCan) === '["settings","rosters"]',
    'choosing Thandi as Senior Pastor saves it, and she starts with what the Pastors could already do');
  await s.page.check('.st-sc[value="privacy"]'); await s.page.check('.st-sc[value="access"]'); await s.page.check('.st-sc[value="leave"]');
  check(!(await s.page.$('.st-pc[value="leave"]')), '…and leave can be ticked for the Senior Pastor only'); await s.page.uncheck('.st-pc[value="settings"]');
  await s.page.waitForTimeout(1200); await s.settle(); await s.page.waitForTimeout(300);
  docs = await s.docsNow();
  check(JSON.stringify(docs['roles/thandi.mokoena@example.com'].can) === '["access","leave","privacy","rosters","settings"]' && JSON.stringify(docs['roles/pieter.vanwyk@example.com'].can) === '["rosters"]',
    'the Senior Pastor and the Assistant Pastors each get their own ticks on their access entries');
  await s.go('people/p/p03');
  check((await s.text()).includes('Assistant Pastor'), 'Pieter’s page calls him an Assistant Pastor');
  await s.page.evaluate(() => { Store.setSettings({ wording: { set: 'anglican' } }, 'x'); }); await s.settle(); await s.go('people/p/p02'); await s.page.waitForTimeout(300);
  check((await s.text()).includes('Rector'), 'with Anglican words, Thandi is the Rector');
  await s.go('people/p/p03'); await s.page.waitForTimeout(300);
  check((await s.text()).includes('Assistant Minister'), '…and Pieter an Assistant Minister');
  docs = await s.docsNow(); await finish(s);
  s = await session('thandi.mokoena@example.com', docs); await s.go('home');
  check(await s.page.evaluate(() => Hub.can('privacy.manage') && Hub.can('access.manage') && Hub.can('settings.manage')), 'the Senior Pastor has her own abilities');
  await s.go('leave/team'); await s.settle();
  check(await s.page.evaluate(() => Hub.can('leave.manage')) && (await s.text()).includes('Team balances') && (await s.text()).includes('Lerato'), 'the Rector sees everyone’s leave (Team balances)');
  await s.go('about');
  check(!!(await s.page.$('#about-brochures')), 'the Rector sees the brochures under About');
  await s.go('about/brochure/churches'); await s.page.waitForSelector('#bro-frame');
  check(!!(await s.page.$('[data-act="about:broprint"]')) && !(await s.page.$('[data-act="about:broedit"]')) && !(await s.page.$('#bro-colour')),
    '…and can open and print them, but not change their wording, colour or font');
  check(await s.page.evaluate(() => Store.isRector() && Store.brochures() !== null && Store.setBrochures({ members: { texts: {} } }) === false), 'the Rector reads the brochure wording but can’t save it');
  await s.page.evaluate(() => { Store.setSettings({ seniorPastorId: 'p03' }, 'x'); }); await s.settle(); await s.page.waitForTimeout(300);
  await s.page.evaluate(() => { Store.setSettings({ seniorCan: ['settings'] }, 'x'); }); await s.settle(); await s.page.waitForTimeout(300);
  docs = await s.docsNow();
  check(docs['settings/church'].seniorPastorId === 'p02' && docs['settings/church'].seniorCan.length === 5, '…but can’t choose another Senior Pastor or change her own ticks (the rules refuse it)');
  check((await s.denied()).length === 2, 'those two refused changes are the only things refused'); await s.close();
  s = await session('pieter.vanwyk@example.com', docs); await s.go('home');
  check(await s.page.evaluate(() => Hub.can('rosters.manage') && !Hub.can('settings.manage') && !Hub.can('privacy.manage')), 'an Assistant Pastor has only the Assistant Pastors’ ticks');
  await s.go('leave/team'); await s.settle();
  check(await s.page.evaluate(() => !Hub.can('leave.manage') && Store.leave().requests.every(r => r.staffId === 'p03' || r.synthetic)) && !(await s.text()).includes('Team balances') && !(await s.text()).includes('Lerato'),
    '…and doesn’t see anyone else’s leave (only Administrators and the Rector do)');
  await s.go('about');
  check(!(await s.page.$('#about-brochures')) && await s.page.evaluate(() => !Store.isRector() && Store.brochures() === null), 'an Assistant Pastor doesn’t see the brochures');
  await finish(s);
  s = await session('linda.pillay@example.com', docs); await s.go('settings/pastors');
  await s.page.selectOption('#st-senior', ''); await s.page.waitForTimeout(800); await s.settle(); await s.page.waitForTimeout(300);
  docs = await s.docsNow();
  check(!docs['settings/church'].seniorPastorId && JSON.stringify(docs['roles/thandi.mokoena@example.com'].can) === '["rosters"]' && !(await s.page.$('.st-sc')),
    'choosing nobody makes all Pastors the same again');
  await finish(s);
};
