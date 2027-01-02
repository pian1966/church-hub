/* Church & Trellis – browser test, part: How often people serve (js/serve-load.js, js/serve-load-ui.js): who has the page, the four groups,
 * a month and a quarter, and a phone. One part of tests/app.test.js: node tests/app.test.js (or PARTS=serve-load). */
'use strict';
module.exports = async function (ctx) {
  const { check, finish, seedDocs, session } = ctx;
  console.log('How often people serve:');
  const SUN = ['05', '12', '19', '26'].map(d => '2031-01-' + d), AT = { date: '2031-01-05T06:00:00' };
  const church = () => {
    const d = seedDocs();
    Object.keys(d).filter(k => /^(assignments|services|skills|blockouts|rosterPeriods)\//.test(k)).forEach(k => delete d[k]);
    SUN.concat('2031-02-02').forEach((x, i) => { d['services/sv' + i] = { date: x, time: '09:30', name: 'Morning service' }; });
    d['rosterPeriods/2031-01'] = { state: 'published', teams: {} };
    const on = (who, freq, days) => { d['skills/' + who + '_door'] = { personId: who, positionId: 'door', frequency: freq, times: [], createdAt: '2030-01-01 09:00' };
      days.forEach(i => { d['assignments/' + who + i] = { serviceId: 'sv' + i, positionId: 'door', personId: who, status: 'accepted', state: 'published', teamId: 'welcome', periodId: '2031-01' }; }); };
    on('p10', 'monthly', [0, 1, 2]); on('p14', 'weekly', [0, 1, 2, 3]); on('p19', 'fortnightly', []); on('p12', 'monthly', [1]); on('p15', 'monthly', [2]);
    return d;
  };
  const names = async (s, g) => s.page.$$eval('#sl-' + g + ' .sl-row b:first-child', els => els.filter(e => e.closest('.sl-who')).map(e => e.textContent));
  let s = await session('thandi.mokoena@example.com', church(), AT);
  if (!(await s.page.evaluate(() => Hub.can('*')))) check(false, 'the tester is an Administrator');
  await s.go('rosters/teams'); await s.page.click('a[href="#/rosters/load"]'); await s.page.waitForSelector('.sl-tiles');
  const tiles = await s.page.$$eval('.sl-tile b', els => els.map(e => e.textContent).join());
  check(tiles === '1,1,1,2', 'from Volunteers: four boxes with the numbers (' + tiles + ')');
  const jason = await s.page.textContent('#sl-over .sl-row');
  check((await names(s, 'over')).join() === 'Jason Naidoo' && /Door: 3 days, but asked for monthly/.test(jason) && /On 3 of the 4 service days/.test(jason), 'too much: the name, with why');
  check(await s.page.$$eval('#sl-over .sl-days i', e => e.length + ':' + e.filter(x => x.className === 'on').length) === '4:3', '…and a mark for each service day, filled when they serve');
  check((await names(s, 'busy')).length === 1 && (await names(s, 'little')).length === 1 && /Not scheduled at all\. Could do 2 days/.test(await s.page.textContent('#sl-little')), 'every week as they asked is “a lot”; nobody asked them: “could serve more”');
  check(!(await s.page.evaluate(() => document.getElementById('sl-fine').open)), 'about right stays folded');
  await s.page.click('.sl-tile.sl-fine'); check(await s.page.evaluate(() => document.getElementById('sl-fine').open), '…until its box is tapped');
  await s.page.click('[data-act="rosters:loadkind"][data-k="quarter"]');
  check(/January|Jan/.test(await s.page.textContent('.sl-when b')) && /March 2031/.test(await s.page.textContent('.sl-when b')), 'a quarter');
  await s.page.click('[data-act="rosters:loadstep"][data-d="1"]');
  check(/Nobody is on the roster in this period/.test(await s.page.textContent('main')), 'the next quarter has no roster yet, and says so');
  await s.page.click('[data-act="rosters:loadstep"][data-d="-1"]'); await s.page.setViewportSize({ width: 390, height: 844 });
  for (const l of ['xh', 'st', 'en']) { await s.page.evaluate(x => I18n.set(x), l); await s.page.waitForTimeout(700); await s.page.evaluate(() => Hub.render()); check(await s.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'fits a phone in ' + l); }
  await finish(s);
  s = await session('tim.jacobs@example.com', church(), AT);
  await s.go('rosters/load'); check(!(await s.page.$('.sl-tiles')) && !/too much/.test(await s.page.textContent('main')), 'a volunteer has no such page');
  await finish(s);
};
