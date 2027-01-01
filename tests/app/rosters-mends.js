/* Church & Trellis – browser test, part: small things on the rostering screens – "church office", what a summary line and a button say, and the
 * window to add someone. One part of tests/app.test.js (PARTS=rosters-mends). Made-up people only. */
'use strict';
module.exports = async function (ctx) {
  const { check, seedDocs, session, finish } = ctx;
  console.log('Small rostering mends:');
  const drafts = more => {
    const d = seedDocs(); Object.keys(d).filter(k => k.startsWith('assignments/')).forEach(k => { d[k].state = 'published'; });
    Object.assign(d, { 'rosterConfig/main': { draftsOn: true }, 'rosterPeriods/2031-01': { state: 'draft', teams: { tech: 'ready' } }, 'services/svJan': { date: '2031-01-05', time: '09:30', name: 'Morning service' },
      'assignments/dTim': { serviceId: 'svJan', positionId: 'door', personId: 'p14', status: 'pending', state: 'draft', teamId: 'welcome', periodId: '2031-01' } });
    d['teams/tech'] = Object.assign({}, d['teams/tech'], { leaderIds: ['p14'], rosteredBy: 'leaders' }); d['rosterConfig/leaders'] = { by: { tech: 'p14' } };
    d['teamPools/tech'] = { people: [{ id: 'p20', n: 'Kavi G.' }], skills: [], away: [], groups: [] };
    if (more) more(d); return d;
  };
  const goJan = async s => { await s.go('rosters'); await s.page.waitForSelector('#ro-date'); await s.page.evaluate(() => { const i = document.getElementById('ro-date'); i.value = '2031-01-05'; i.dispatchEvent(new Event('change', { bubbles: true })); }); await s.settle(); };
  const line = async (s, k) => ((await s.page.textContent('.ro-sum .ro-line[data-line="' + k + '"]')) || '').replace(/\s+/g, ' ').trim();

  /* ---------- “Every department is ready” only when no place is empty ---------- */
  let s = await session('linda.pillay@example.com', drafts()); await goJan(s);
  check(/The departments that make their own roster are ready/.test(await line(s, 'depts')), 'with places still empty: only the departments that make their own roster are ready');
  await finish(s);
  s = await session('linda.pillay@example.com', drafts(d => {
    Object.keys(d).filter(k => k.startsWith('positions/') && k !== 'positions/door' || k.startsWith('services/') && k !== 'services/svJan').forEach(k => delete d[k]);
    Object.keys(d).filter(k => k.startsWith('assignments/') && k !== 'assignments/dTim').forEach(k => delete d[k]);
    d['positions/door'].needed = 1;
  })); await goJan(s);
  check(/Every department is ready/.test(await line(s, 'depts')), 'with every place filled: every department is ready');
  await finish(s);

  /* ---------- “Remind them” while nobody has answered, “Remind the others” once somebody has ---------- */
  const asked = free => d => { d['awayAsks/qJan'] = { from: '2031-01-01', to: '2031-01-31', people: ['p14', 'p20'], free, away: [], fromId: 'p01', fromName: 'Linda Pillay', createdAt: '2031-01-01 08:00' }; };
  for (const [free, word] of [[[], 'Remind them'], [['p14'], 'Remind the others']]) {
    s = await session('linda.pillay@example.com', drafts(asked(free))); await goJan(s);
    const says = ((await s.page.textContent('.ro-sum [data-act="rosters:awayremind"]')) || '').trim();
    check(says === word, free.length + ' answered, the summary’s button: ' + word + ' (' + says + ')');
    await s.go('rosters/make'); await s.page.waitForSelector('.mk-step');
    const there = await s.page.$$eval('.mk-row [data-act="rosters:awayremind"]', a => a.map(x => x.textContent.trim()));
    check(there.join() === word, '…and on Make a roster (' + there.join() + ')');
    await finish(s);
  }

  /* ---------- the window to add someone: the service’s time; “Draft” only for a draft ---------- */
  let draftName = '', realName = '';
  s = await session('linda.pillay@example.com', drafts(d => {
    const door = Object.keys(d).filter(k => k.startsWith('skills/') && d[k].positionId === 'door' && d[k].personId !== 'p14').map(k => d[k].personId);
    const name = id => { const p = d['people/' + id]; return (p.preferredName || p.firstName) + ' ' + p.lastName; };
    const [a, b] = door.filter(id => d['people/' + id] && d['people/' + id].active !== false);
    realName = name(a); draftName = name(b);
    Object.keys(d).filter(k => k.startsWith('groups/') || k.startsWith('blockouts/') || k.startsWith('away/')).forEach(k => delete d[k]);
    d['assignments/xReal'] = { serviceId: 'svJan', positionId: 'tea', personId: a, status: 'accepted', state: 'published', teamId: 'hosp' };
    d['assignments/xDraft'] = { serviceId: 'svJan', positionId: 'tea', personId: b, status: 'pending', state: 'draft', teamId: 'hosp', periodId: '2031-01' };
  })); await goJan(s);
  await s.page.click('.chip.gap[data-act="rosters:assign"][data-s="svJan"][data-p="door"]'); await s.page.waitForSelector('#modal .list .item');
  check(/09:30/.test(await s.page.textContent('#modal .dlg-h')), 'Add someone names the service’s time');
  const tag = who => s.page.$$eval('#modal .list .item', (items, who) => { const i = items.find(x => x.querySelector('b').textContent === who); return i ? i.querySelector(':scope > .tag').textContent : 'not listed'; }, who);
  const real = await tag(realName), draft = await tag(draftName);
  check(real === 'Check first', 'someone already on another position that service is marked Check first (' + real + ')');
  check(draft === 'Draft', 'someone only in another department’s draft is marked Draft (' + draft + ')');
  await s.page.evaluate(() => Hub.closeModal());
  /* ---------- “Tap again”, never “Click again” ---------- */
  await s.page.click('.chip[data-id="dTim"]'); await s.page.waitForSelector('#modal [data-act="rosters:remove"]'); await s.page.click('#modal [data-act="rosters:remove"]');
  check(/Tap again to remove/.test(await s.page.textContent('#modal')), 'taking someone off asks: Tap again to remove');
  await finish(s);

  /* ---------- “church office”, not “coordinator”, for volunteers and department leaders ---------- */
  s = await session('tim.jacobs@example.com', drafts(d => { Object.keys(d).filter(k => k.startsWith('skills/') && d[k].personId === 'p14').forEach(k => delete d[k]); delete d['teams/tech'].leaderIds; d['rosterConfig/leaders'] = { by: {} };
    d['settings/church'].modules = Object.assign({}, d['settings/church'].modules, { me: false }); })); await s.go('rosters/mine');   // with Me switched off, serving is on Rosters await s.page.waitForSelector('main h1');
  const mine = await s.text();
  check(/speak to the church office/.test(mine) && !/coordinator/i.test(mine), 'a volunteer in no department is sent to the church office');
  await finish(s);
  s = await session('tim.jacobs@example.com', drafts()); await s.go('rosters/team'); await s.page.waitForSelector('[data-act="rosters:askjoin"], details.burger, main h1');
  if (!(await s.page.isVisible('[data-act="rosters:askjoin"]'))) await s.more();
  await s.page.click('[data-act="rosters:askjoin"]'); await s.page.waitForSelector('#aj-who');
  const win = await s.page.textContent('#modal');
  check(/A short note for the church office/.test(win) && /Ask the church office/.test(win) && !/coordinator/i.test(win), 'Ask for someone to join speaks of the church office');
  await finish(s);
};
