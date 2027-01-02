/* Church & Trellis – browser test, part: each position's services (step position-services-clear, 2 Jan 2027).
 * The services are always said; someone who doesn't serve at a service is on offer there only with an Okay; and nothing is ticked at the start
 * when someone is added or joins. One part of tests/app.test.js (PARTS=position-services). Made-up people only. */
'use strict';
module.exports = async function (ctx) {
  const { check, seedDocs, session, finish } = ctx;
  console.log('Each position’s services:');
  const base = extra => {
    const d = JSON.parse(JSON.stringify(seedDocs()));
    Object.keys(d).filter(k => k.startsWith('people/')).forEach(k => { d[k].appFirstSeen = '2026-12-01'; });
    Object.keys(d).filter(k => /^positions\//.test(k)).forEach(k => { delete d[k].clash; });
    Object.keys(d).filter(k => /^skills\//.test(k) && (d[k].positionId === 'door' || d[k].positionId === 'proj')).forEach(k => delete d[k]);
    d['services/svA'] = { date: '2031-01-05', time: '08:00', slot: '08:00', name: '8am service' };
    d['services/svB'] = { date: '2031-01-05', time: '17:00', slot: '17:00', name: '5pm service' };
    const sk = (p, q, more) => { d['skills/' + p + '_' + q] = Object.assign({ personId: p, positionId: q, frequency: 'monthly', times: [] }, more); };
    sk('p14', 'door'); sk('p20', 'door', { times: ['17:00'] }); sk('p07', 'door'); sk('p22', 'door', { times: ['08:00', '10:00'] });
    sk('p20', 'proj', { times: ['17:00'] });
    d['blockouts/away07'] = { personId: 'p07', from: '2031-01-05', to: '2031-01-05' };
    if (extra) extra(d, sk);
    return d;
  };
  const jan = async s => { await s.go('rosters'); await s.page.waitForSelector('#ro-date'); await s.page.evaluate(() => { const i = document.getElementById('ro-date'); i.value = '2031-01-05'; i.dispatchEvent(new Event('change', { bubbles: true })); }); await s.settle(); };
  const rows = s => s.page.$$eval('#modal .add-list .item', els => els.map(e => ({ p: e.dataset.person, act: e.dataset.act, off: e.disabled, t: e.textContent.replace(/\s+/g, ' '), tag: (e.querySelector('.tag') || {}).textContent, small: (e.querySelector('small') || {}).textContent || '' })));
  const openAdd = async (s, sid) => { await s.page.click('.chip.gap[data-act="rosters:assign"][data-s="' + sid + '"][data-p="door"]'); await s.page.waitForSelector('#modal .add-list .item'); };
  const turns = (docs, p, sid) => Object.keys(docs).filter(k => /^assignments\//.test(k) && docs[k].personId === p && docs[k].serviceId === sid);

  /* ---------- Add someone: a 5pm-only volunteer at 8am ---------- */
  let s = await session('sipho.dlamini@example.com', base()); await jan(s); await openAdd(s, 'svA');
  let list = await rows(s); const at = p => list.find(r => r.p === p) || {};
  check(at('p20').tag === 'Needs an Okay' && at('p20').act === 'rosters:cfokay' && !at('p20').off && /^Serves at 5pm only( ·|$)/.test(at('p20').small), '8am: a 5pm-only volunteer is not “Available”: “Serves at 5pm only”, Needs an Okay, and can be tapped (' + at('p20').t + ')');
  check(at('p14').tag === 'Available' && at('p22').tag === 'Available', '…those who serve at 8am are Available');
  check(list.map(r => r.p).join() !== '' && list.findIndex(r => r.p === 'p20') > list.findIndex(r => r.p === 'p14') && list.findIndex(r => r.p === 'p20') > list.findIndex(r => r.p === 'p22') && list.findIndex(r => r.p === 'p20') < list.findIndex(r => r.p === 'p07'), '…listed below the people who are available and above “Not available” (' + list.map(r => r.p + ':' + r.tag).join() + ')');
  await s.page.click('#modal .item[data-person="p20"]'); await s.page.waitForSelector('#modal .cf-ask');
  let win = (await s.page.textContent('#modal')).replace(/\s+/g, ' ');
  check(/Not one of their services/.test(win) && /serves at Door at 5pm only\. Ask for 8am this once\?/.test(win) && !/\b(he|she|him|her)\b/i.test(await s.page.textContent('#modal .cf-ask')), 'tapping asks: “… serves at Door at 5pm only. Ask for 8am this once?” (' + win.slice(0, 140) + ')');
  await s.page.click('#modal [data-act="hub:close"]'); await s.settle(); let docs = await s.docsNow();
  check(!turns(docs, 'p20', 'svA').length, '…Cancel adds nobody');
  await openAdd(s, 'svA'); await s.page.click('#modal .item[data-person="p20"]'); await s.page.waitForSelector('#modal .cf-ask');
  await s.page.click('#modal [data-act="rosters:pick"]'); await s.settle(); await s.page.waitForTimeout(2500); await s.settle(); docs = await s.docsNow();
  check(turns(docs, 'p20', 'svA').length === 1 && docs[turns(docs, 'p20', 'svA')[0]].source === 'manual', '…Okay puts them on at 8am, and the clearing of draft places leaves them there');
  check(JSON.stringify(docs['skills/p20_door'].times) === '["17:00"]', '…and their volunteering record does not change');

  /* ---------- at 5pm: free, with no Okay ---------- */
  await openAdd(s, 'svB'); list = await rows(s);
  check(at('p20').tag === 'Available' && at('p20').act === 'rosters:pick' && !/Serves at/.test(at('p20').small), '5pm: the same person is Available, with no Okay');
  check(at('p22').tag === 'Needs an Okay' && at('p22').small === 'Serves at 8am or 10am only', '…and someone for two other services: “Serves at 8am or 10am only” (' + at('p22').small + ')');
  await s.page.click('#modal [data-act="hub:close"]');
  await finish(s);   // Change person uses the same window
  const withTurn = d => { d['assignments/x14'] = { serviceId: 'svA', positionId: 'door', personId: 'p14', status: 'pending', source: 'manual' }; d['positions/door'].needed = 1; };
  s = await session('sipho.dlamini@example.com', base(withTurn)); await jan(s);
  await s.page.evaluate(() => document.querySelector('[data-act="rosters:slot"][data-id="x14"]').click()); await s.page.waitForSelector('#modal [data-act="rosters:change"]');
  await s.page.click('#modal [data-act="rosters:change"]'); await s.page.waitForSelector('#modal .add-list .item'); list = await rows(s);
  check(at('p20').tag === 'Needs an Okay' && /^Serves at 5pm only( ·|$)/.test(at('p20').small), 'Change person says the same (' + JSON.stringify(list.filter(r => r.p === 'p20')) + ')');
  await finish(s);

  /* ---------- away or on a break: can't be added at all ---------- */
  for (const [what, extra, said] of [['away that day', d => { d['blockouts/away20'] = { personId: 'p20', from: '2031-01-05', to: '2031-01-05' }; }, /Away/], ['on a break', d => { d['skills/p20_door'].pause = { '*': '' }; }, /break/i]]) {
    s = await session('sipho.dlamini@example.com', base(extra)); await jan(s); await openAdd(s, 'svA'); list = await rows(s);
    check(at('p20').off && at('p20').tag === 'Not available' && said.test(at('p20').small), what + ': Not available, no Okay (' + at('p20').small + ')');
    await finish(s);
  }

  /* ---------- an emergency helper added with the Okay is not taken off again ---------- */
  s = await session('sipho.dlamini@example.com', base(d => { d['skills/p20_door'].frequency = 'emergency'; })); await jan(s); await openAdd(s, 'svA');
  await s.page.click('#modal [data-act="rosters:emergencyassign"]'); await s.page.waitForSelector('#modal [data-act="rosters:cfokay"][data-person="p20"]');
  await s.page.click('#modal .item[data-person="p20"]'); await s.page.waitForSelector('#modal .cf-ask'); await s.page.click('#modal [data-act="rosters:pick"]');
  await s.settle(); await s.page.waitForTimeout(2500); await s.settle(); docs = await s.docsNow();
  check(turns(docs, 'p20', 'svA').length === 1, 'an emergency helper added with the Okay stays on the roster');
  await finish(s);

  /* ---------- a department leader's list gives the same answer ---------- */
  const leader = d => {
    d['rosterConfig/main'] = { draftsOn: true }; d['rosterPeriods/2031-01'] = { state: 'draft', teams: {} };
    d['teams/tech'] = Object.assign({}, d['teams/tech'], { rosteredBy: 'leaders', leaderIds: ['p14'] }); d['rosterConfig/leaders'] = { by: { tech: 'p14' } };
    d['teamPools/tech'] = { people: [{ id: 'p20', n: 'Kavi G.' }], away: [], groups: [], skills: [{ id: 'k', personId: 'p20', positionId: 'proj', frequency: 'weekly', times: ['17:00'] }] };
  };
  s = await session('tim.jacobs@example.com', base(leader)); await s.go('rosters/team/tech'); await s.settle();
  const gap = '.chip.gap[data-act="rosters:lassign"][data-s="svA"][data-p="proj"]';
  for (let i = 0; i < 4 && !(await s.page.$(gap)); i++) { const next = await s.page.$('[data-act="rosters:lmonth"][data-d="1"]'); if (!next) break; await next.click(); await s.settle(); }
  await s.page.click(gap); await s.page.waitForSelector('#modal .cand');
  const cand = (await s.page.textContent('#modal .cand')).replace(/\s+/g, ' ');
  check(/Can’t · Serves at 5pm only/.test(cand) && !!(await s.page.$('#modal [data-act="rosters:cfokay"][data-person="p20"]')) && !(await s.page.$('#modal [data-act="rosters:lpickgo"]')), 'the leader’s “Who could serve?”: Can’t, serves at 5pm only, with Add with an Okay… (' + cand + ')');
  await s.page.click('#modal [data-act="rosters:cfokay"]'); await s.page.waitForSelector('#modal .cf-ask');
  await s.page.click('#modal [data-act="rosters:lpickgo"]'); await s.settle(); docs = await s.docsNow();
  check(turns(docs, 'p20', 'svA').length === 1, '…and the leader’s Okay puts them on');
  await finish(s);

  /* ---------- the services are said ---------- */
  const one = (d, sk) => { d['positions/proj'].times = ['10:00']; sk('p14', 'proj'); };
  s = await session('linda.pillay@example.com', base(one)); await s.go('people/p/p14'); await s.settle();
  let text = await s.text();
  check(/Door: 8am, 10am or 5pm monthly/.test(text), 'a person’s page: “Monthly” at every service names them');
  check(/Projection[^:]*: Monthly/.test(text), '…a position at one service only stays “Monthly”');
  await s.go('people/p/p20'); await s.settle(); check(/Door: 5pm monthly/.test(await s.text()), '…and one service of three is still named');
  await s.go('rosters/teams'); await s.settle();
  check(/8am, 10am or 5pm monthly/.test(await s.page.textContent('.pos-row[data-p="door"]')), 'Rosters → Volunteers names them too');

  /* ---------- Add to a position: nothing ticked at the start ---------- */
  const on = sel => s.page.$$eval(sel + ' .sc-services .pchip', els => els.filter(e => e.getAttribute('aria-pressed') === 'true').map(e => e.dataset.v).join());
  const save = '#modal [data-act="rosters:savemember"]';
  await s.page.click('.pos-row[data-p="door"] [data-act="rosters:addmember"]'); await s.page.waitForSelector('#modal .am-who');
  await s.page.click('#modal .am-who >> nth=0');
  check(await on('#am-how') === '' && await s.page.isDisabled(save) && (await s.page.textContent('#am-err')) === 'Tap at least one service.', 'Add: no service is ticked, it says “Tap at least one service.” and Add is off');
  check(/Already on Door · 8am, 10am or 5pm monthly/.test(await s.page.textContent('#modal')), '…and “Already on” names the services');
  await s.page.click('#am-how [data-v="17:00"]');
  check(!(await s.page.isDisabled(save)) && await on('#am-how') === '17:00', '…choosing one switches Add on');
  await s.page.click('#am-how [data-v="08:00"]'); await s.page.click('#am-how [data-v="10:00"]');
  check((await on('#am-how')).split(',').length === 3 && !(await s.page.isDisabled(save)), '…and all may be chosen');
  await s.page.click('#modal [data-act="hub:close"]');
  await s.page.click('.pos-row[data-p="proj"] [data-act="rosters:addmember"]'); await s.page.waitForSelector('#modal .am-who'); await s.page.click('#modal .am-who >> nth=0');
  check(!(await s.page.$('#am-how .sc-services')) && !(await s.page.isDisabled(save)), '…a position at one service asks nothing');
  const only = async sel => (await s.page.$(sel + ' .sc-one')) ? (await s.page.textContent(sel + ' .sc-one')) : '';
  check(/This position only runs at \S+\. To add another service, go to Rosters → Set up → Services\.$/.test(await only('#am-how')), '…and says which one, and where to add another');
  await s.page.click('#modal [data-act="hub:close"]');
  await s.page.click('[data-act="rosters:teamslot"][data-s="17:00"]'); await s.settle();
  await s.page.click('.pos-row[data-p="door"] [data-act="rosters:addmember"]'); await s.page.waitForSelector('#modal .am-who');
  check(await on('#am-how') === '17:00', '…with one service chosen on the page, Add starts with that one');
  await s.page.click('#modal [data-act="hub:close"]');

  /* ---------- Edit volunteering ---------- */
  await s.go('people/p/p12'); await s.more(); await s.page.click('[data-act="people:volunteer"]'); await s.page.waitForSelector('#modal .vol-add');
  await s.page.evaluate(() => { document.querySelector('#modal details.vol-add').open = true; });
  await s.page.click('#modal [data-act="people:voladd"][data-p="door"]'); await s.page.waitForSelector('#vol-how');
  const vsave = '#modal [data-act="people:volsave"]';
  check(await on('#vol-how') === '' && await s.page.isDisabled(vsave) && (await s.page.textContent('#vol-err')) === 'Tap at least one service.', 'Edit volunteering → Add a position: nothing ticked, Save is off');
  await s.page.click('#vol-how [data-v="10:00"]');
  check(!(await s.page.isDisabled(vsave)) && !(await s.page.isVisible('#vol-err')), '…choosing one switches Save on');
  await s.page.click(vsave); await s.settle(); docs = await s.docsNow();
  check(JSON.stringify(docs['skills/p12_door'].times) === '["10:00"]', '…and that one is saved');
  await s.page.click('#modal .vol-row[data-p="door"] [data-act="people:volchange"]');
  check(await on('#vol-how') === '10:00' && !(await s.page.isDisabled(vsave)), '…changing a record shows what it holds');
  await finish(s);

  /* ---------- Join on Serve ---------- */
  s = await session('tim.jacobs@example.com', base()); await s.go('serve'); await s.settle();
  await s.page.click('[data-act="serve:join"][data-p="prayer"]'); await s.page.waitForSelector('#sv-choice .sc-services .pchip');
  const send = '#modal [data-act="serve:send"]';
  check(await on('#sv-choice') === '' && await s.page.isDisabled(send) && await s.page.isVisible('#sv-why') && (await s.page.textContent('#sv-why')) === 'Tap at least one service.', 'Join: nothing ticked, the button is off until a service is chosen');
  check(await s.page.evaluate(() => { const a = document.querySelector('#sv-choice .sc-services'), b = document.querySelector('#sv-choice .sc-usual'); return !!a && !!b && !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) && !a.closest('details'); }), '…the services are plainly there, first');
  await s.page.click('#sv-choice .sc-services [data-v="08:00"]');
  check(!(await s.page.isDisabled(send)) && !(await s.page.isVisible('#sv-why')), '…choosing one switches it on');
  await s.page.click('#sv-choice .sc-services [data-v="08:00"]');
  check(await s.page.isDisabled(send) && await s.page.isVisible('#sv-why'), '…and clearing it switches it off again');
  await finish(s);
};
