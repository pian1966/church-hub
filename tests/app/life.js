/* Church & Trellis – browser test, part: Life groups (Bible studies, midweek groups), and switching care groups off.
 * One part of tests/app.test.js, which starts the browser and runs every part in turn: node tests/app.test.js */
'use strict';
module.exports = async function (ctx) {
  // Care Groups, Midweek Groups and Leadership sit under one Groups entry in the menu, as its tabs
  const inGroups = async (x, id) => !!(await x.page.$('nav a[href="#/groups"]')) && await x.page.evaluate(i => Hub.groupMods().some(m => m.id === i), id);
  // A group's own actions: icon buttons on the card, or behind ⋯ when there are four (an Administrator's or Pastor's)
  const tool = async (x, act, id) => { const b = '[data-act="' + act + '"][data-id="' + id + '"]'; if (!(await x.page.isVisible(b))) await x.page.click('details.row-menu:has(' + b + ') > summary'); await x.page.click(b); };
  const { check, finish, seedDocs, session } = ctx;
  let docs, s, t;
  console.log('Life groups (Administrator):');
  s = await session('linda.pillay@example.com', seedDocs()); await s.go('home');
  check(!(await inGroups(s, 'life')), 'Life groups are off until an Administrator switches them on');
  await s.go('settings/apps'); await s.page.check('.st-mod[value="life"]'); await s.page.check('.st-mod[value="leaders"]'); await s.settle();
  docs = await s.docsNow();
  check(docs['settings/church'].modules.life === true && !!(await inGroups(s, 'life')), 'switched on under Settings → Apps: the Life groups page appears');
  await s.go('settings/terminology'); t = await s.page.textContent('main');
  check(t.includes('Midweek Group') && t.includes('A Bible Study, Life Group or Connect Group (etc) that meets during the week for teaching and fellowship'), 'Church Words: “Midweek group” – a Bible Study, Life Group or Connect Group (etc) that meets during the week');
  await s.go('life'); await s.page.fill('#lg-new', 'Tuesday Bible study'); await s.page.click('[data-act="life:addgroup"]'); await s.settle();
  docs = await s.docsNow();
  const key = Object.keys(docs).find(k => /^careGroups\/[^/]+$/.test(k) && docs[k].name === 'Tuesday Bible study'), gid = key ? key.split('/')[1] : '';
  check(!!key && docs[key].type === 'life', 'a life group is saved with the care groups, as type “life”');
  await s.page.fill('.cg-q[data-for="lg-' + gid + '"]', 'tim jac'); await s.page.waitForTimeout(400); await s.page.click('.cg-hits .cg-pick'); await s.settle();
  await s.page.click('[data-act="life:lead"][data-g="' + gid + '"][data-id="p14"]'); await s.settle();
  docs = await s.docsNow();
  check(docs[key].memberIds.includes('p14') && docs[key].leaderIds.includes('p14'), 'someone is added and made its group leader');
  check(JSON.stringify((docs['lifeLeaders/all'] || {}).ids) === '["p14"]', 'the leaders of Midweek Groups are kept in a list, for the database rules');
  check(!!docs['pickNames/p14'] && !docs['pickNames/p16'] && Object.keys(docs['pickNames/p14']).filter(k => k !== '_at').sort().join() === 'firstName,lastName,preferredName',
    '…and every adult’s name is filled in for them (names only; no children)');
  // a youth group: children can be added; what was typed stays, so several people are added from the same list
  await s.go('life'); await s.page.fill('.cg-q[data-for="lg-' + gid + '"]', 'jacobs'); await s.page.waitForTimeout(400);
  const kids = await s.page.$$eval('.cg-hits[data-for="lg-' + gid + '"] .cg-pick', b => b.map(x => x.dataset.id));
  check(kids.includes('p16') && !kids.includes('p14'), 'children can be added to a midweek group (e.g. a youth group); people already in it aren’t offered');
  await s.page.click('.cg-pick[data-id="p16"]'); await s.settle();
  check((await s.page.inputValue('.cg-q[data-for="lg-' + gid + '"]')) === 'jacobs' && !!(await s.page.$('.cg-hits[data-for="lg-' + gid + '"] .cg-pick[data-id="p15"]')) && !(await s.page.$('.cg-hits[data-for="lg-' + gid + '"] .cg-pick[data-id="p16"]')),
    'after adding someone the list stays, with what was typed – ready for the next person');
  await s.page.click('.cg-pick[data-id="p15"]'); await s.settle(); docs = await s.docsNow();
  check(['p14', 'p15', 'p16'].every(x => docs[key].memberIds.includes(x)), '…so a whole household is added one after another');
  // When and where it meets; a co-leader and a host
  await tool(s, 'life:details', gid); await s.page.waitForSelector('#lgd-day');
  await s.page.selectOption('#lgd-day', '2'); await s.page.fill('#lgd-time', '19:00'); await s.page.selectOption('#lgd-freq', 'weekly');
  await s.settle(); docs = await s.docsNow();
  check(docs[key].when && docs[key].when.day === 2 && docs[key].when.freq === 'weekly', 'When and where saves as you go: the day and how often are kept before anyone presses Done');
  await s.page.selectOption('#lgd-host', 'p15'); await s.page.check('.lgd-co[value="p15"]'); await s.page.uncheck('.lgd-co[value="p15"]');
  await s.page.check('input[name="lgd-where"][value="other"]'); await s.page.fill('#lgd-place', 'Church hall'); await s.page.fill('#lgd-addr', '1 Main Road, Howick');
  await s.page.click('[data-act="life:savedetails"]'); await s.settle(); docs = await s.docsNow();
  check(docs[key].when.day === 2 && docs[key].when.time === '19:00' && docs[key].when.freq === 'weekly' && docs[key].venue.place === 'Church hall' && docs[key].roles.p15 === 'host', 'When and where: Tuesdays at 19:00, every week, in the church hall; Clare is the host');
  t = await s.page.textContent('.lg-panel[data-g="' + gid + '"]');
  check(/Tuesday · 19:00 · Every week/.test(t) && /Church hall: 1 Main Road, Howick/.test(t) && !!(await s.page.$('.lg-panel[data-g="' + gid + '"] .lg-meets a[href*="google"]')), 'the group shows when and where it meets, with a map link');
  await tool(s, 'life:details', gid); await s.page.waitForSelector('#lgd-day');
  await s.page.check('input[name="lgd-where"][value="host"]'); await s.page.check('.lgd-co[value="p16"]');
  await s.page.click('[data-act="life:savedetails"]'); await s.settle(); docs = await s.docsNow();
  t = await s.page.textContent('.lg-panel[data-g="' + gid + '"]');
  check(docs[key].venue.atHost === true && docs[key].roles.p16 === 'coleader' && /At Clare Jacobs’s home/.test(t), 'at the host’s home instead; a co-leader too');
  // From a person's page: the groups they are in, ticked on one list
  await s.go('people/p/p19'); await s.more(); await s.page.click('[data-act="people:groups"]'); await s.page.waitForSelector('.pg-in');
  await s.page.check('.pg-in[data-k="life"][value="' + gid + '"]'); await s.settle(); docs = await s.docsNow();
  check((docs[key].memberIds || []).includes('p19'), 'a person’s Groups window saves as you go: the tick is kept before anyone presses Done');
  await s.page.click('[data-act="people:groupssave"]'); await s.settle(); docs = await s.docsNow();
  check(docs[key].memberIds.includes('p19'), 'a person’s page: Groups puts them in a Midweek Group');
  await s.more(); await s.page.click('[data-act="people:groups"]'); await s.page.waitForSelector('.pg-in');
  check(await s.page.isChecked('.pg-in[data-k="life"][value="' + gid + '"]'), '… and shows the groups they are in');
  await s.page.uncheck('.pg-in[data-k="life"][value="' + gid + '"]'); await s.page.click('[data-act="people:groupssave"]'); await s.settle(); docs = await s.docsNow();
  check(!docs[key].memberIds.includes('p19'), '… and takes them out again');
  await s.go('home'); await s.go('life');
  const sum = await s.page.textContent('.lg-panel[data-g="' + gid + '"] details.cg-fold > summary');
  check(/1 leader\s*·\s*Tim Jacobs/.test(sum) && (await s.page.$$('.lg-panel[data-g="' + gid + '"] details.cg-fold')).length === 2, 'the group folds like a care group: its leaders’ names show, the other members in a second fold');
  check(!(await s.page.$('aside a[href="#/life"]')) && !(await s.page.$('aside a[href="#/care"]')) && !!(await s.page.$('aside a[href="#/groups"]')), 'the menu has one Groups entry instead of one for each kind of group');
  const groupTabs = () => s.page.evaluate(() => ({ tabs: [...document.querySelectorAll('.groups-tabs a')].map(x => x.getAttribute('href')).join(), on: (document.querySelector('.groups-tabs a.on') || { getAttribute: () => '' }).getAttribute('href'),
    box: [...document.querySelectorAll('.groups-kind option')].map(x => x.value).join(), chosen: (document.querySelector('.groups-kind') || {}).value || '', menu: !!document.querySelector('aside a.on[href="#/groups"]'), at: location.hash }));
  let g = await groupTabs();
  check(g.tabs === '#/groups,#/groups/all' && g.on === '#/groups/all' && g.box === 'care,life,staffgroup,leaders' && g.chosen === 'life' && g.menu, 'two tabs, My groups and All groups; on a kind of group a box under them chooses among Care Groups, Midweek Groups, Staff Group and Leadership (' + JSON.stringify(g) + ')');
  await s.page.selectOption('.groups-kind', 'leaders'); await s.page.waitForSelector('#lb-new'); g = await groupTabs();
  check(g.at === '#/leaders' && g.on === '#/groups/all' && g.chosen === 'leaders', 'choosing a kind goes to its own address');
  await s.go('groups'); await s.page.click('.groups-tabs a[href="#/groups/all"]'); await s.page.waitForSelector('.groups-kind'); g = await groupTabs();
  check(g.at === '#/care' && g.on === '#/groups/all' && g.chosen === 'care', 'All groups opens the first kind of group they may open');
  await s.page.goBack(); await s.page.waitForTimeout(400); g = await groupTabs();
  check(g.at === '#/groups' && g.on === '#/groups' && g.box === '', '… Back returns to My groups, which has no box');
  await s.go('groups'); t = await s.text();
  check(!!(await s.page.$('.groups-tabs a.on[href="#/groups"]')) && t.includes('My groups'), 'Groups opens on My groups');
  await s.go('care'); t = await s.text();
  check(!t.includes('Tuesday Bible study'), 'a life group isn’t listed with the care groups');
  await s.go('people/p/p14'); t = await s.text();
  check(t.includes('Group leader · Tuesday Bible study') && !!(await s.page.$('a.tag-link[href="#/life"]')), 'a person’s page shows their life group – a chip that opens the Midweek groups page');
  await s.go('settings/apps'); await s.page.uncheck('.st-mod[value="care"]'); await s.settle();
  docs = await s.docsNow();
  check(docs['settings/church'].modules.care === false && !(await inGroups(s, 'care')) && !!(await inGroups(s, 'life')), 'care groups can be switched off on their own, life groups stay');
  await finish(s);

  console.log('Life groups (a group leader):');
  const seed = seedDocs();
  seed['settings/church'].modules = Object.assign({}, seed['settings/church'].modules, { life: true });
  seed['careGroups/lg1'] = { type: 'life', name: 'Midweek', leaderIds: ['p14'], memberIds: ['p14', 'p15'], names: { p14: 'Tim Jacobs', p15: 'Clare Jacobs' } };
  seed['careGroups/cg1'] = { name: 'Hilton', leaderIds: ['p14'], memberIds: ['p14'], names: { p14: 'Tim Jacobs' } };
  // What an Administrator's Church & Trellis keeps for Midweek Group leaders: who they are, and every adult's name
  seed['lifeLeaders/all'] = { ids: ['p14'] };
  Object.keys(seed).filter(k => /^people\/[^/]+$/.test(k)).forEach(k => {
    const p = seed[k]; if (p.familyRole === 'child' || p.active === false || p.category === 'Deceased') return;
    seed['pickNames/' + k.split('/')[1]] = { firstName: p.firstName || '', lastName: p.lastName || '', preferredName: p.preferredName || '' };
  });
  s = await session('tim.jacobs@example.com', seed); await s.go('life'); await s.page.waitForTimeout(400);
  t = await s.text();
  check(t.includes('Midweek') && t.includes('Clare') && !t.includes('Hilton'), 'a leader sees their life group (not their care group) on the Life groups page');
  await tool(s, 'life:rename', 'lg1'); await s.page.fill('#lg-name', 'Thursday Bible study'); await s.page.click('[data-act="life:saverename"]'); await s.settle();
  docs = await s.docsNow();
  check(docs['careGroups/lg1'].name === 'Thursday Bible study' && docs['careGroups/lg1'].type === 'life', 'the leader names their own group');
  await s.go('me'); await s.page.waitForTimeout(300); t = await s.text();
  check(t.includes('My Midweek Groups') && t.includes('Thursday Bible study'), 'their life groups are on their Me page');
  await s.go('groups'); t = await s.text();
  check(t.includes('Thursday Bible study') && t.includes('Hilton'), 'Groups → My groups: their Midweek Group and their Care Group together');
  // An ordinary leader adds an attendee: they choose from every adult's name, and see nothing else about them
  await s.go('groups'); await s.page.waitForTimeout(400);
  const guest = await s.page.evaluate(() => Store.list('pickNames').filter(p => !Store.get('people', p.id)).map(p => ({ id: p.id, name: Hub.name(p) }))[0]) || { id: '', name: 'nobody' };
  await s.page.$eval('[data-act="life:mineadd"][data-g="lg1"]', b => b.click());
  await s.page.waitForSelector('#modal .cg-q[data-for="lmine"]');
  await s.page.fill('#modal .cg-q[data-for="lmine"]', guest.name); await s.page.waitForTimeout(400);
  check(!!guest.id && !!(await s.page.$('#modal .cg-pick[data-id="' + guest.id + '"]')) && !(await s.page.textContent('#modal')).includes('People in the church directory'),
    'a group leader can add an attendee who isn’t in the church directory: they choose from everyone’s names');
  await s.page.click('#modal .cg-pick[data-id="' + guest.id + '"]'); await s.settle(); docs = await s.docsNow();
  check(docs['careGroups/lg1'].memberIds.includes(guest.id) && docs['careGroups/lg1'].names[guest.id] === guest.name, '…and they are added to the group, with their name');
  check(await s.page.evaluate(id => !Store.get('people', id), guest.id), '…but the leader still sees only their name, nothing else about them');
  await s.page.click('[data-act="hub:close"]');
  await s.go('messages/send'); await s.page.waitForTimeout(200);
  await s.page.click('#ms-to-btn'); await s.page.waitForSelector('#modal .ms-choose'); const to = await s.page.$$eval('#modal .ms-choose .ms-aud', o => o.map(x => x.dataset.key));
  check(to.includes('life/lg1') && to.includes('care/cg1'), 'they can send a message to their life group (and their care group)');
  await s.page.keyboard.press('Escape').catch(() => {});

  // Midweek Groups online: this week's meeting link and notes (js/studies.js)
  const day = n => s.page.evaluate(k => { const d = new Date(); d.setDate(d.getDate() + k); return LeaveCore.iso(d); }, n);
  const tomorrow = await day(1), nextWeek = await day(7);
  await s.go('life'); await s.page.waitForTimeout(300);
  check(!!(await s.page.$('[data-act="life:post"][data-g="lg1"]')), 'a group leader sees Post this week’s links on their group');
  await s.page.click('[data-act="life:post"][data-g="lg1"]'); await s.page.waitForSelector('#st-meet');
  await s.page.fill('#st-date', tomorrow); await s.page.fill('#st-time', '19:00');
  await s.page.fill('#st-meet', 'not a link'); await s.page.waitForTimeout(50);
  check((await s.page.textContent('#st-meet-k')).includes('doesn’t look like a web link'), 'a wrong link is pointed out while typing');
  await s.page.fill('#st-meet', 'https://meet.google.com/abc-defg-hij'); await s.page.waitForTimeout(50);
  check((await s.page.textContent('#st-meet-k')).includes('Google Meet'), '…and a Google Meet link is recognised');
  await s.page.fill('#st-notes', 'https://docs.google.com/document/d/made-up/edit'); await s.page.fill('#st-topic', 'Romans 8');
  await s.page.click('[data-act="life:savepost"]'); await s.settle(); docs = await s.docsNow();
  const stKey = Object.keys(docs).find(k => /^studies\//.test(k)), stId = stKey ? stKey.split('/')[1] : '';
  const sent = Object.keys(docs).filter(k => /^messages\//.test(k)).map(k => docs[k]).find(m => m.about === 'study' && m.aboutId === stId);
  check(!!stKey && docs[stKey].date === tomorrow && docs[stKey].meet === 'https://meet.google.com/abc-defg-hij' && docs[stKey].to.includes('p15') && docs[stKey].topic === 'Romans 8', 'the links are saved for the group’s members');
  check(!!sent && sent.kind === 'life' && sent.groupId === 'lg1' && sent.to.includes('p15') && !sent.showFrom, '…and sent to the group in Messages straight away');
  t = await s.page.textContent('.my-life[data-g="lg1"]');
  check(t.includes('Next study') && t.includes('Romans 8') && !!(await s.page.$('.my-life[data-g="lg1"] a.st-link[href="https://meet.google.com/abc-defg-hij"]')), 'the group’s page shows the next study with Join the meeting and Open the notes');
  // Next week, sent on the day; the meeting link is remembered
  await s.page.click('[data-act="life:post"][data-g="lg1"]:not([data-id])');
  await s.page.waitForSelector('#st-meet');
  check((await s.page.inputValue('#st-meet')) === 'https://meet.google.com/abc-defg-hij' && (await s.page.inputValue('#st-notes')) === '', 'next time, the meeting link is remembered – only the notes are new');
  await s.page.fill('#st-date', nextWeek); await s.page.fill('#st-notes', 'https://example.org/week2.pdf');
  await s.page.check('input[name="st-when"][value="day"]'); await s.page.fill('#st-at', '08:00');
  await s.page.click('[data-act="life:savepost"]'); await s.settle(); docs = await s.docsNow();
  const later = Object.keys(docs).filter(k => /^messages\//.test(k)).map(k => docs[k]).find(m => m.about === 'study' && m.showFrom);
  check(!!later && later.showFrom > Date.now() + 5 * 864e5, 'Send on the day: the message waits until the morning of the study');
  await finish(s);

  console.log('Midweek Groups online (a member):');
  const seed3 = JSON.parse(JSON.stringify(docs));
  const today = await (async () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); })();
  seed3['careGroups/lg9'] = { type: 'life', name: 'Youth live stream', leaderIds: ['p02'], memberIds: ['p02'], names: {} };
  seed3['studies/stOpen'] = { groupId: 'lg9', groupName: 'Youth live stream', date: today, time: '23:59', meet: 'https://www.youtube.com/live/made-up', notes: 'https://unknown-site.example/notes', topic: 'Psalm 23', open: true, to: ['p02'], fromId: 'p02', fromName: 'Thandi' };
  s = await session('clare.jacobs@example.com', seed3); await s.go('messages'); await s.page.waitForTimeout(400); t = await s.text();
  check(t.includes('Romans 8') && !!(await s.page.$('.msg a.btn[href="https://meet.google.com/abc-defg-hij"]')) && !!(await s.page.$('.msg a.btn[href="https://docs.google.com/document/d/made-up/edit"]')),
    'a member gets the message with Join the meeting and Open the notes');
  check(!t.includes('week2.pdf'), '…but not next week’s yet: it arrives on the day');
  await s.go('home'); await s.page.waitForTimeout(300); t = await s.text();
  check(t.includes('Youth live stream') && t.includes('Psalm 23') && !!(await s.page.$('.st-home a[href="https://www.youtube.com/live/made-up"]')), 'on the day, a study open to the whole church is on Home, even for someone not in the group');
  check(t.includes('Check this link before you open it.'), 'a link to an unknown site shows its address with “check this link”');
  await s.go('life'); await s.page.waitForTimeout(200); t = await s.text();
  check(t.includes('Open to everyone') && t.includes('Youth live stream'), 'the Midweek Groups page lists studies open to everyone');
  check(!(await s.page.$('[data-act="life:post"]')), 'a member who doesn’t lead a group can’t post links');
  await finish(s);

  console.log('Life groups (a Pastor who leads a group):');
  const seed2 = seedDocs();
  seed2['settings/church'].modules = Object.assign({}, seed2['settings/church'].modules, { life: true });
  seed2['careGroups/lg2'] = { type: 'life', name: 'Wednesday Bible study', leaderIds: ['p02'], memberIds: ['p02'], names: { p02: 'Thandi Mokoena' } };
  s = await session('thandi.mokoena@example.com', seed2); await s.go('groups'); await s.page.waitForTimeout(400);
  const outside = await s.page.evaluate(() => Store.find('people', p => p.active !== false && p.familyRole !== 'child' && !p.inDirectory && p.category !== 'Deceased' && !p.mergedInto && !p.binnedAt && p.id !== 'p02').map(p => ({ id: p.id, name: Hub.name(p) })));
  await s.page.$eval('[data-act="life:mineadd"][data-g="lg2"]', b => b.click());   // folded away until opened
  await s.page.waitForSelector('#modal .cg-q[data-for="lmine"]');
  const one = outside[0] || { id: '', name: 'nobody' };
  await s.page.fill('#modal .cg-q[data-for="lmine"]', one.name); await s.page.waitForTimeout(400);
  check(!!one.id && !!(await s.page.$('#modal .cg-pick[data-id="' + one.id + '"]')), 'a Pastor who leads a group can add anyone from Groups → My groups, not only people in the church directory (as from a person’s page)');
  await s.page.click('#modal .cg-pick[data-id="' + one.id + '"]'); await s.settle(); docs = await s.docsNow();
  check(docs['careGroups/lg2'].memberIds.includes(one.id), '…and the person they choose is added to the group');
  await finish(s);

  // Find a Midweek Group: the Architect's three fixes after PR 590 (step 3d, find-group-fixes)
  const findSeed = () => {
    const d = seedDocs();
    d['settings/church'].modules = Object.assign({}, d['settings/church'].modules, { life: true });
    d['careGroups/lgF'] = { type: 'life', name: 'Friday group', leaderIds: ['p14'], memberIds: ['p14'], names: { p14: 'Tim Jacobs' }, listed: true };
    d['settings/lifeList'] = { groups: { lgF: { name: 'Friday group', day: '', time: '', freq: '', where: null, leaders: 'Tim Jacobs' } } };
    d['lifeLeaders/all'] = { ids: ['p14', 'p18'] };
    return d;
  };
  const ask = (gid, pid, name) => ({ groupId: gid, personId: pid, name: name, note: '', status: 'asked', createdAt: '2026-12-01 10:00' });
  const answer = (x, id) => x.page.evaluate(i => Store.lifeAnswer(i, 'added').then(() => 'ok', e => e.message), id);

  console.log('Find a Midweek Group – adding the person the church knows (a leader):');
  const fs1 = findSeed();
  fs1['pickNames/p17'] = { firstName: 'Megan', lastName: 'Smith', preferredName: '' };
  fs1['pickNames/p18'] = { firstName: 'David', lastName: 'Smith', preferredName: '' };
  fs1['lifeAsks/lgF_p17'] = ask('lgF', 'p17', 'Someone Else');
  fs1['lifeAsks/lgF_p19'] = ask('lgF', 'p19', 'Sam Peters');
  s = await session('tim.jacobs@example.com', fs1); await s.go('life');
  await s.page.waitForFunction(() => Store.lifeAsks().length >= 2 && Store.list('pickNames').length >= 2, null, { timeout: 8000 });
  check(await s.page.evaluate(() => (Store.lifeAsks().find(a => a.personId === 'p17') || {}).name) === 'Megan Smith', 'a request shows the church’s own name for the person, not the name their app sent');
  check(await answer(s, 'lgF_p19') === 'Please ask the church office to add this person.', 'a leader can’t add someone who isn’t among the adults’ names: they are sent to the church office');
  await s.settle(); docs = await s.docsNow();
  check(!docs['careGroups/lgF'].memberIds.includes('p19') && docs['lifeAsks/lgF_p19'].status === 'asked', '…and nothing is written');
  check(await answer(s, 'lgF_p17') === 'ok', 'Add to the group works for someone the church knows');
  await s.settle(); docs = await s.docsNow();
  check(docs['careGroups/lgF'].memberIds.includes('p17') && docs['careGroups/lgF'].names.p17 === 'Megan Smith' && docs['lifeAsks/lgF_p17'].status === 'added', '…and files them under the church’s name for them');
  await finish(s);

  console.log('Find a Midweek Group – nothing left behind (an Administrator):');
  const fs2 = findSeed();
  fs2['careGroups/lgG'] = { type: 'life', name: 'Ending soon', leaderIds: ['p18'], memberIds: ['p18'], names: { p18: 'David Smith' } };
  fs2['lifeAsks/lgG_p17'] = ask('lgG', 'p17', 'Megan Smith');
  fs2['lifeAsks/lgF_p12'] = ask('lgF', 'p12', 'Aisha Naidoo');
  fs2['lifeAsks/lgF_p19'] = ask('lgF', 'p19', 'Sam Peters');
  fs2['lifeAsks/lgX_p17'] = ask('lgX', 'p17', 'Megan Smith');
  s = await session('linda.pillay@example.com', fs2); await s.go('life');
  await s.page.waitForFunction(() => Store.lifeAsks().length >= 3, null, { timeout: 8000 });
  check(await answer(s, 'lgF_p12') === 'Please ask the church office to add this person.', 'an Administrator’s phone knows someone is under 18 and won’t add them');
  await s.settle(); docs = await s.docsNow();
  check(!docs['careGroups/lgF'].memberIds.includes('p12'), '…and nothing is written');
  await s.page.evaluate(() => Store.lifeTidy()); await s.page.waitForTimeout(4500); await s.settle(); docs = await s.docsNow();
  check(!docs['lifeAsks/lgX_p17'] && !!docs['lifeAsks/lgF_p19'], 'tidying on an Administrator’s phone removes a request whose group no longer exists (and leaves waiting ones)');
  await s.page.evaluate(() => Store.remove('lifeGroups', 'lgG', 'Deleted a midweek group')); await s.settle(); docs = await s.docsNow();
  check(!docs['careGroups/lgG'] && !docs['lifeAsks/lgG_p17'], 'deleting a Midweek Group deletes its requests too');
  await s.page.evaluate(() => Store.purge('p19')); await s.settle(); docs = await s.docsNow();
  check(!docs['lifeAsks/lgF_p19'] && !!docs['lifeAsks/lgF_p12'], 'deleting a person’s information on request deletes their requests too, and only theirs');
  await finish(s);

  console.log('Find a Midweek Group – the list worked out after it is read (an Administrator, slow connection):');
  const fs3 = findSeed();
  delete fs3['settings/lifeList'];
  fs3['careGroups/lgS'] = { type: 'life', name: 'Slow group', leaderIds: ['p18'], memberIds: ['p18'], names: { p18: 'David Smith' } };
  s = await session('linda.pillay@example.com', fs3);
  await s.page.evaluate(() => { window.__fake.slowGet = /^settings\/lifeList$/; });
  await s.page.waitForFunction(() => (window.__fake.serverGets['settings/lifeList'] || 0) >= 1, null, { timeout: 10000 });
  await s.page.evaluate(() => firebase.firestore().doc('careGroups/lgS').update({ listed: true })); await s.page.waitForTimeout(300);   // a leader's switch arrives while the list is being read
  await s.page.evaluate(() => window.__fake.letGet()); await s.settle(); docs = await s.docsNow();
  check(!!docs['settings/lifeList'] && !!docs['settings/lifeList'].groups.lgS && !!docs['settings/lifeList'].groups.lgF, 'the once-a-session check works the list out after the stored one is read, so a change that arrived meanwhile is in it');
  await finish(s);

  /* ---------- Find a group, Ask to join, and the leaders' side (step find-midweek-group-screens) ---------- */
  const withNames = d => { Object.keys(d).filter(k => /^people\/[^/]+$/.test(k)).forEach(k => { const p = d[k]; if (p.familyRole === 'child' || p.active === false || p.category === 'Deceased') return; d['pickNames/' + k.split('/')[1]] = { firstName: p.firstName || '', lastName: p.lastName || '', preferredName: p.preferredName || '' }; }); return d; };
  const joinSeed = () => {
    const d = seedDocs();
    d['settings/church'].modules = Object.assign({}, d['settings/church'].modules, { life: true });
    d['careGroups/lgF'] = { type: 'life', name: 'Friday group', leaderIds: ['p14'], memberIds: ['p14'], names: { p14: 'Tim Jacobs' }, listed: true, when: { day: 5, time: '18:30', freq: 'weekly' }, venue: { place: 'Church hall', address: '1 Main Road, Howick' } };
    d['careGroups/lgH'] = { type: 'life', name: 'Hilton home group', leaderIds: ['p18'], memberIds: ['p18'], names: { p18: 'David Smith' }, listed: true, when: { day: 2, time: '19:00', freq: 'weekly' }, venue: { atHost: true } };
    d['careGroups/lgT'] = { type: 'life', name: 'Quiet home group', leaderIds: ['p18'], memberIds: ['p18'], names: { p18: 'David Smith' }, listed: true, venue: { atHost: true } };
    d['careGroups/lgN'] = { type: 'life', name: 'Open group', leaderIds: ['p18'], memberIds: ['p18', 'p17'], names: { p18: 'David Smith', p17: 'Megan Smith' }, listed: true };
    d['settings/lifeList'] = { groups: {
      lgF: { name: 'Friday group', day: 5, time: '18:30', freq: 'weekly', where: { place: 'Church hall', address: '1 Main Road, Howick' }, leaders: 'Tim Jacobs' },
      lgH: { name: 'Hilton home group', day: 2, time: '19:00', freq: 'weekly', where: { home: true, town: 'Hilton' }, leaders: 'David Smith' },
      lgT: { name: 'Quiet home group', day: '', time: '', freq: '', where: { home: true, town: '' }, leaders: 'David Smith' },
      lgN: { name: 'Open group', day: '', time: '', freq: '', where: null, leaders: 'David Smith' } } };
    d['lifeLeaders/all'] = { ids: ['p14', 'p18'] };
    return withNames(d);
  };
  const cardText = (x, g) => x.page.textContent('.lf-card[data-g="' + g + '"]');
  const flat = t => t.replace(/\s+/g, ' ');
  const waitList = x => x.page.waitForFunction(() => Store.needed('lifeList') && Object.keys(Store.lifeList()).length > 0, null, { timeout: 8000 });

  console.log('Find a group (a member who is in one Midweek Group):');
  s = await session('megan.smith@example.com', joinSeed()); await s.go('life'); await waitList(s); await s.settle(); t = flat(await s.text());
  check(t.includes('Find a group') && !!(await s.page.$('#life-find')) && await s.page.$$eval('.lf-card', c => c.length) === 4, 'the Midweek Groups page has a Find a group panel with a card for each group in the list');
  const fCard = flat(await cardText(s, 'lgF'));
  check(/Friday · 18:30 · Every week/.test(fCard) && /Church hall: 1 Main Road, Howick/.test(fCard) && /Led by Tim Jacobs/.test(fCard) && !!(await s.page.$('.lf-card[data-g="lgF"] a[href*="google"]')), 'a card shows the name, when, where with the map link, and who leads it');
  const hCard = flat(await cardText(s, 'lgH')), tCard = flat(await cardText(s, 'lgT')), nCard = flat(await cardText(s, 'lgN'));
  check(/At a home in Hilton/.test(hCard) && !/Road|Street|street/.test(hCard) && !(await s.page.$('.lf-card[data-g="lgH"] a[href*="google"]')), 'a group at a home shows only its town (no street, no map link)');
  check(/At a home(?! in)/.test(tCard) && !/At a home in/.test(tCard), '…and just “At a home” when the town is empty');
  check(!(await s.page.$('.lf-card[data-g="lgN"] .lg-meets svg')) && !/At a home/.test(nCard), 'a group with no place yet shows no “where” line');
  check(/You’re in this group/.test(nCard) && !(await s.page.$('.lf-card[data-g="lgN"] [data-act="life:askjoin"]')), 'a group they are in has the tag “You’re in this group” and no button');
  check(!!(await s.page.$('.lf-card[data-g="lgF"] [data-act="life:askjoin"].soft')) && (await s.page.$$('.lf-card [data-act="life:askjoin"]')).length === 3, 'Ask to join is the one card button on each other card');
  await s.page.click('.lf-card[data-g="lgF"] [data-act="life:askjoin"]'); await s.page.waitForSelector('#aj-note');
  t = flat(await s.page.textContent('#modal'));
  check(t.includes('Friday group') && (await s.page.getAttribute('#aj-note', 'maxlength')) === '300' && !!(await s.page.$('#modal [data-act="life:asksend"]')) && !!(await s.page.$('#modal [data-act="hub:close"]')), 'Ask to join opens a small window: the group’s name, a note (300 characters), Send and Cancel');
  await s.page.fill('#aj-note', 'I would love to come on Fridays.'); await s.page.click('[data-act="life:asksend"]'); await s.settle(); docs = await s.docsNow();
  const note = Object.keys(docs).map(k => docs[k]).find(m => m && m.about === 'lifeAsk');
  check(!!docs['lifeAsks/lgF_p17'] && docs['lifeAsks/lgF_p17'].status === 'asked' && docs['lifeAsks/lgF_p17'].note === 'I would love to come on Fridays.', 'Send saves the request with the note');
  check(!note, '…and nothing is written to Messages: the church office’s phones work the note out from the request (one shape for notes, step 2b)');
  t = flat(await cardText(s, 'lgF'));
  check(/You asked to join on \w{3} \d+ \w{3} \d{4}/.test(t) && !!(await s.page.$('.lf-card[data-g="lgF"] [data-act="life:askwithdraw"]')) && !(await s.page.$('.lf-card[data-g="lgF"] [data-act="life:askjoin"]')), 'afterwards the card says “You asked to join on {date}” with Withdraw');
  await s.page.click('.lf-card[data-g="lgF"] [data-act="life:askwithdraw"]'); await s.settle(); docs = await s.docsNow();
  check(!docs['lifeAsks/lgF_p17'] && !!(await s.page.$('.lf-card[data-g="lgF"] [data-act="life:askjoin"]')), 'Withdraw takes the request away and the card offers Ask to join again');
  await s.page.click('.lf-card[data-g="lgF"] [data-act="life:askjoin"]'); await s.page.waitForSelector('#aj-note');
  await s.page.fill('#aj-note', 'Back again, with a note.'); await s.page.click('[data-act="life:asksend"]'); await s.settle(); docs = await s.docsNow();
  check(!!docs['lifeAsks/lgF_p17'] && docs['lifeAsks/lgF_p17'].note === 'Back again, with a note.', 'they can ask again after withdrawing');
  const afterMegan = docs;
  await s.page.setViewportSize({ width: 390, height: 800 }); await s.go('life'); await s.page.waitForTimeout(300);
  check(await s.page.evaluate(() => document.documentElement.scrollWidth <= 391), 'at phone width (390 px) Find a group does not spill off the side');
  await finish(s);

  console.log('Find a group (someone in no Midweek Group):');
  s = await session('sam.peters@example.com', JSON.parse(JSON.stringify(afterMegan))); await s.go('me'); await s.page.waitForTimeout(300);
  check(!!(await s.page.$('.lf-find-small a[href="#/life/find"]')) && (await s.text()).includes('Find a Midweek Group') && (await s.text()).includes('See groups looking for new people'), 'Me has a small card, Find a Midweek Group, for someone in no Midweek Group');
  await s.go('groups'); await s.page.waitForTimeout(300);
  check(!!(await s.page.$('.lf-find-small a[href="#/life/find"]')) && !(await s.text()).includes('You’re not in a group yet.'), '…and so does Groups → My groups (instead of a bare “not in a group”)');
  await s.page.click('.lf-find-small a[href="#/life/find"]'); await waitList(s); await s.settle();
  check(await s.page.evaluate(() => /#\/life/.test(location.hash)) && !!(await s.page.$('#life-find')) && (await s.text()).includes('Midweek Groups'), '…its button, See groups looking for new people, opens the Midweek Groups tab (no second list)');
  await s.page.click('.lf-card[data-g="lgF"] [data-act="life:askjoin"]'); await s.page.waitForSelector('#aj-note');
  await s.page.click('[data-act="life:asksend"]'); await s.settle(); docs = await s.docsNow();
  check(!!docs['lifeAsks/lgF_p19'] && docs['lifeAsks/lgF_p19'].note === '', 'the card opens Find a group; a note is not required');
  const afterSam = docs;
  await finish(s);

  console.log('Asking to join (a group’s leader):');
  s = await session('tim.jacobs@example.com', withNames(JSON.parse(JSON.stringify(afterSam)))); await s.go('home');
  await s.page.waitForFunction(() => Store.lifeAsks().length >= 2 && Store.list('pickNames').length >= 2, null, { timeout: 8000 });
  await s.settle(); t = flat(await s.text());
  check(t.includes('2 people ask to join Friday group') && !!(await s.page.$('a[href="#/life/lgF"]')), 'Home: a line under To do – “2 people ask to join Friday group” – opens that group');
  check((await s.page.textContent('aside a[href="#/groups"] .badge').catch(() => '')).trim() === '2', '…and the Groups entry has a badge for requests waiting');
  await s.go('groups'); await s.page.waitForSelector('.groups-tabs');
  check((await s.page.textContent('.groups-tabs a[href="#/groups/all"] .badge').catch(() => '')).trim() === '2', '… the All groups tab shows the number waiting too');
  await s.page.click('.groups-tabs a[href="#/groups/all"]'); await s.page.waitForTimeout(500);
  const waiting = await s.page.evaluate(() => ({ at: location.hash, options: [...document.querySelectorAll('.groups-kind option')].map(x => x.value + ':' + x.textContent) }));
  check(waiting.options.length ? waiting.options.some(o => o.startsWith('life:') && o.endsWith('(2)')) : waiting.at === '#/life', '… and in the box the number stands beside that kind of group (with one kind there is no box): ' + (waiting.options.join(', ') || waiting.at));
  await s.go('home');
  await s.page.click('a[href="#/life/lgF"]'); await s.page.waitForSelector('.my-life[data-g="lgF"] .lf-ask'); await s.settle();
  t = flat(await s.page.textContent('.my-life[data-g="lgF"]'));
  check(t.includes('Megan Smith') && t.includes('Back again, with a note.') && t.includes('Sam Peters') && /\w{3} \d+ \w{3} \d{4}/.test(t) && !t.includes('Someone Else'), 'the group’s panel lists who is asking: name, note and date');
  check(await s.page.$$eval('.my-life[data-g="lgF"] [data-act="life:askadd"].soft', b => b.length) === 2 && /In Find a group/.test(t), '…with Add to the group (the card’s button) and Not now…, and a tag “In Find a group”');
  await s.page.click('.lf-ask[data-id="lgF_p17"] [data-act="life:askadd"]'); await s.settle(); docs = await s.docsNow();
  check(docs['careGroups/lgF'].memberIds.includes('p17') && docs['careGroups/lgF'].names.p17 === 'Megan Smith' && docs['lifeAsks/lgF_p17'].status === 'added', 'Add to the group puts one person in the group and marks the request');
  await s.page.click('.lf-ask[data-id="lgF_p19"] [data-act="life:asknotnow"]'); await s.page.waitForSelector('#nn-reply');
  check((await s.page.inputValue('#nn-reply')) === 'Thank you for asking. The group is full at the moment; the church office can help you find another.', 'Not now… opens a window with a kind sentence ready to change');
  await s.page.fill('#nn-reply', 'Sorry, we are full this term. Please try again in the new year.'); await s.page.click('[data-act="life:asknotnowsend"]'); await s.settle(); docs = await s.docsNow();
  check(docs['lifeAsks/lgF_p19'].status === 'notnow' && docs['lifeAsks/lgF_p19'].reply === 'Sorry, we are full this term. Please try again in the new year.' && !docs['careGroups/lgF'].memberIds.includes('p19'), '…and Send answers “not now” with that sentence, and adds no one');
  check(!(await s.page.$('.my-life[data-g="lgF"] .lf-ask')), 'answered requests leave the group’s panel');
  const afterTim = docs;
  await finish(s);

  console.log('The asker sees each answer:');
  s = await session('megan.smith@example.com', JSON.parse(JSON.stringify(afterTim))); await s.go('me'); await s.page.waitForTimeout(500); t = flat(await s.text());
  check(!!(await s.page.$('.lf-answer')) && t.includes('You’re in this group') && t.includes('Friday group') && t.includes('under My groups'), 'Me shows the answer: she is added to the group');
  check(t.includes('My Midweek Groups') && !!(await s.page.$('.my-life[data-g="lgF"]')), '…and the group appears under her Midweek Groups');
  await s.go('life'); await waitList(s); await s.settle();
  check(/You’re in this group/.test(await cardText(s, 'lgF')) && !(await s.page.$('.lf-card[data-g="lgF"] [data-act="life:askjoin"]')), 'Find a group shows “You’re in this group” and no button on it now');
  await s.go('me'); await s.page.click('.lf-answer [data-act="life:askwithdraw"]'); await s.settle(); docs = await s.docsNow();
  check(!docs['lifeAsks/lgF_p17'] && !(await s.page.$('.lf-answer')), 'OK puts the answer away');
  await finish(s);
  s = await session('sam.peters@example.com', JSON.parse(JSON.stringify(afterTim))); await s.go('me'); await s.page.waitForTimeout(500); t = flat(await s.text());
  check(t.includes('Not now: Friday group') && t.includes('Sorry, we are full this term. Please try again in the new year.'), 'Me shows the leader’s sentence when the answer is “not now”');
  await s.go('life'); await waitList(s); await s.settle();
  t = flat(await cardText(s, 'lgF'));
  check(t.includes('Sorry, we are full this term. Please try again in the new year.') && !!(await s.page.$('.lf-card[data-g="lgF"] [data-act="life:askjoin"]')), '…and the card shows it too, and they may ask again');
  await s.page.click('.lf-card[data-g="lgF"] [data-act="life:askjoin"]'); await s.page.waitForSelector('#aj-note'); await s.page.fill('#aj-note', 'Asking again.'); await s.page.click('[data-act="life:asksend"]'); await s.settle(); docs = await s.docsNow();
  check(docs['lifeAsks/lgF_p19'].status === 'asked' && docs['lifeAsks/lgF_p19'].note === 'Asking again.', 'asking again replaces the answered request');
  await finish(s);

  console.log('Find a group (nothing listed, and someone under 18):');
  const none = joinSeed(); delete none['settings/lifeList'];
  s = await session('megan.smith@example.com', none); await s.go('life'); await s.page.waitForFunction(() => Store.needed('lifeList'), null, { timeout: 8000 }); await s.settle(); t = flat(await s.text());
  check(t.includes('No groups are looking for new people just now. Please ask the church office.') && !(await s.page.$('.lf-card')) && !t.includes('You’re not in a Midweek Group yet'), 'nothing listed: one friendly empty state');
  await finish(s);
  const kid = joinSeed(); ['people/p19', 'details/p19'].forEach(k => { if (kid[k]) kid[k].familyRole = 'child'; });
  s = await session('sam.peters@example.com', kid); await s.go('life'); await waitList(s); await s.settle(); t = flat(await s.text());
  check((await s.page.$$('.lf-card')).length === 4 && !(await s.page.$('[data-act="life:askjoin"]')) && t.includes('Ask a parent, or the church office, about joining.'), 'someone under 18 has no Ask to join button – a line sends them to a parent or the office');
  await finish(s);

  console.log('The office (the church secretary, an Administrator):');
  const off = JSON.parse(JSON.stringify(afterSam)); off['settings/church'].secretaryIds = ['p06'];
  s = await session('lerato.khumalo@example.com', withNames(off)); await s.go('home');
  await s.page.waitForFunction(() => Store.lifeAsks().length >= 2, null, { timeout: 8000 }); await s.settle(); t = flat(await s.text());
  check(t.includes('2 people ask to join a Midweek Group'), 'the church secretary gets a line under To do');
  await s.go('life'); await s.page.waitForFunction(() => Store.needed('lifeList'), null, { timeout: 8000 }); await s.settle(); t = flat(await s.page.textContent('.lf-office'));
  check(t.includes('Megan Smith') && t.includes('Sam Peters') && t.includes('Friday group') && t.includes('Back again, with a note.'), 'she sees every waiting request in one list: the name, the group, the note and the date');
  check(!(await s.page.$('[data-act="life:askadd"]')) && !(await s.page.$('[data-act="life:asknotnow"]')) && t.includes('A leader or a Pastor will answer.'), '…with no buttons, and one line: a leader or a Pastor will answer');
  await finish(s);
  s = await session('linda.pillay@example.com', JSON.parse(JSON.stringify(afterSam))); await s.go('messages'); await s.page.waitForTimeout(500); t = flat(await s.text());
  check(t.includes('Megan Smith asked to join a group.') && !t.includes('asked to join Friday group') && !!(await s.page.$('article.msg a.btn[href="#/life"]')), 'the note in the Office channel is the app’s own sentence in the reader’s language, with a button to the list – never the title and body as sent');
  await s.page.click('article.msg a.btn[href="#/life"]'); await s.page.waitForSelector('.lf-office'); await s.settle();
  check(!!(await s.page.$('.lf-office [data-act="life:askadd"]')) && !!(await s.page.$('.lf-office [data-act="life:asknotnow"]')), 'the button opens the Asking to join list, where an Administrator may answer');
  await finish(s);

  console.log('Show in Find a group (the switch):');
  const sw = withNames(seedDocs());
  sw['settings/church'].modules = Object.assign({}, sw['settings/church'].modules, { life: true });
  sw['careGroups/lgS'] = { type: 'life', name: 'Switch group', leaderIds: ['p14'], memberIds: ['p14'], names: { p14: 'Tim Jacobs' }, venue: { place: 'Church hall', address: '1 Main Road, Howick' }, when: { day: 4, time: '19:00', freq: 'weekly' } };
  sw['lifeLeaders/all'] = { ids: ['p14'] };
  s = await session('tim.jacobs@example.com', JSON.parse(JSON.stringify(sw))); await s.go('life'); await s.page.waitForTimeout(300);
  t = flat(await s.page.textContent('.my-life[data-g="lgS"]'));
  check(!!(await s.page.$('.my-life[data-g="lgS"] input[data-act="life:listed"]')) && !(await s.page.isChecked('.my-life[data-g="lgS"] input[data-act="life:listed"]')) && t.includes('Open to new people (show in Find a group)') && t.includes('A home’s address is never shown, only the town.') && t.includes('The list updates the next time the church office opens Church & Trellis.'), 'a leader’s group page has the tick Open to new people (show in Find a group) at the top, off until ticked, with what it shows');
  await tool(s, 'life:details', 'lgS'); await s.page.waitForSelector('#lgd-body');
  check(!(await s.page.$('#lgd-listed')) && !flat(await s.page.textContent('#modal')).includes('Show in Find a group'), 'the “when and where” window no longer holds the switch');
  await s.page.keyboard.press('Escape'); await s.page.waitForTimeout(150);
  check(!(await s.page.$('.my-life[data-g="lgS"] .hint')) || !flat(await s.page.textContent('.my-life[data-g="lgS"]')).includes('This address is shown to everyone'), 'no warning about the address while the tick is off');
  await s.page.click('.my-life[data-g="lgS"] input[data-act="life:listed"]'); await s.settle(); docs = await s.docsNow();
  check(docs['careGroups/lgS'].listed === true, 'turning a group on is 1 tap from the group’s page, saved at once');
  check(flat(await s.page.textContent('.my-life[data-g="lgS"]')).includes('This address is shown to everyone who signs in. For a home, choose At the host’s home.'), 'a place with an address and the tick on: “This address is shown to everyone who signs in…”');
  await tool(s, 'life:details', 'lgS'); await s.page.waitForSelector('#lgd-body');
  check(await s.page.isVisible('#lgd-warn'), '…and the same line shows in the “when and where” window while the group is on');
  await s.page.check('input[name="lgd-where"][value="host"]'); await s.page.waitForTimeout(100);
  check(await s.page.isHidden('#lgd-warn'), '…the warning goes when the group meets at the host’s home');
  await s.page.selectOption('#lgd-host', 'p14'); await s.page.click('[data-act="life:savedetails"]'); await s.settle();
  check(/In Find a group/.test(flat(await s.page.textContent('.my-life[data-g="lgS"]'))) && (await s.docsNow())['careGroups/lgS'].listed === true, 'a listed group’s panel has the tag “In Find a group”, and saving when and where keeps the tick');
  const leaderSwitched = await s.docsNow();
  await finish(s);
  // the list's delay: Tim's switch reaches the list only when an Administrator's session starts (about 3 seconds after it opens)
  const lateList = JSON.parse(JSON.stringify(leaderSwitched)); delete lateList['settings/lifeList'];
  s = await session('linda.pillay@example.com', lateList); await s.go('life');
  await s.page.waitForFunction(() => Store.needed('lifeList') && !!Store.lifeList().lgS, null, { timeout: 15000 }); await s.settle(); docs = await s.docsNow();
  check(!!docs['settings/lifeList'] && !!docs['settings/lifeList'].groups.lgS && docs['settings/lifeList'].groups.lgS.where.home === true && !('address' in docs['settings/lifeList'].groups.lgS.where), 'a leader’s switch reaches the list when an Administrator’s session starts (a home: only the town)');
  await s.page.waitForSelector('.lf-card[data-g="lgS"]', { timeout: 5000 }).catch(() => {});
  check(!!(await s.page.$('.lf-card[data-g="lgS"]')), '…and the group appears in Find a group');
  await s.page.click('.lg-panel[data-g="lgS"] input[data-act="life:listed"]'); await s.page.waitForFunction(() => !Store.lifeList().lgS, null, { timeout: 8000 }); await s.settle(); docs = await s.docsNow();
  await s.go('life'); await s.page.waitForTimeout(300);
  check(!docs['careGroups/lgS'].listed && !docs['settings/lifeList'].groups.lgS && !(await s.page.$('.lf-card[data-g="lgS"]')), 'a group that is switched off leaves the panel (and the list)');
  await finish(s);
};
