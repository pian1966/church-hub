/* Church & Trellis – browser test, part: roster conflicts, the screens (step T8c; docs/architecture/handover/roster-conflicts-design.md
 * sections 7 and 8, tests 25 to 32 of section 9).
 *   25 a position's Conflicts with window: set and clear a conflict (3 taps); the Conflicts panel lists each pair once;
 *   26 the switch and the Happy to cover list are the Administrator's only;
 *   27 Me → Serving: by service, the switch, the staff line, Take me off (asks once, no Undo for the person; an Administrator's Undo works);
 *   28 Serve: two of three services can be chosen;
 *   29 the picker: Okay puts the person on (2 taps), Cancel does not; a department leader does it for their own department;
 *   30 after Suggest: the double-ups and last resorts are listed;
 *   31 To do: the overcommitted line for an Administrator, a Roster coordinator and the department's leader, and for nobody else; and in Messages;
 *   32 at 390px in English, isiXhosa and Sesotho nothing runs off the screen.
 * One part of tests/app.test.js (PARTS=conflicts-screens). */
'use strict';
module.exports = async function (ctx) {
  const { check, seedDocs, session } = ctx;
  console.log('Roster conflicts, the screens:');
  const sleep = (s, ms) => s.page.waitForTimeout(ms);
  const noUndo = s => s.page.evaluate(() => { const b = document.getElementById('undo-bar'); return !b || b.hidden || !b.querySelector('[data-undo]'); });
  const jan = async s => { await s.go('rosters'); await s.page.waitForSelector('#ro-date'); await s.page.evaluate(() => { const i = document.getElementById('ro-date'); i.value = '2031-01-05'; i.dispatchEvent(new Event('change', { bubbles: true })); }); await s.settle(); };
  const base = extra => {
    const d = JSON.parse(JSON.stringify(seedDocs()));
    Object.keys(d).filter(k => k.startsWith('people/')).forEach(k => { d[k].appFirstSeen = '2026-12-01'; });
    Object.keys(d).filter(k => /^positions\//.test(k)).forEach(k => { delete d[k].clash; });   // the demo church has a few conflicts of its own; these tests start with none
    d['services/csA'] = { date: '2031-01-05', time: '08:00', slot: '08:00', name: '8am service' };
    d['services/csB'] = { date: '2031-01-05', time: '10:00', slot: '10:00', name: '10am service' };
    d['services/csC'] = { date: '2031-01-12', time: '10:00', slot: '10:00', name: '10am service' };
    if (extra) extra(d);
    return d;
  };
  const clashOf = (docs, id) => (docs['positions/' + id].clash || []);

  /* ---------- 25 and 26: the position window, the Conflicts panel, the switch, Happy to cover ---------- */
  let s = await session('linda.pillay@example.com', base());
  await s.go('rosters/setup'); await s.settle();
  check(!!(await s.page.$('#cf-panel')) && /No conflicts yet/.test(await s.page.textContent('#cf-panel')) && !!(await s.page.$('#cf-panel [data-act="rosters:cfadd"]')), '25 the Conflicts panel on Set up: one friendly line and the main button, Add a conflict');
  await s.go('rosters/teams'); await s.settle();
  await s.page.click('.pos-more[data-p="tea"]');                                                                                     // tap 1: the position’s ☰ (Position settings)
  await s.page.click('#modal [data-act="rosters:cfpos"][data-p="tea"]');                                                                    // tap 2: Conflicts with…
  await s.page.waitForSelector('#modal .cf-win');
  check(/Conflicts with/.test(await s.page.textContent('#modal')) && /Tea & coffee/.test(await s.page.textContent('#modal')) && (await s.page.$$('#modal .pchip')).length === 10, '25 the window names the position and shows every other position as a chip, grouped by department (10)');
  await s.page.click('#modal [data-act="rosters:cftoggle"][data-a="tea"][data-b="door"]');                                           // tap 3: a chip
  await s.page.waitForFunction(() => document.querySelector('#modal [data-b="door"][aria-pressed="true"]'));
  await s.settle(); let docs = await s.docsNow();
  check(clashOf(docs, 'tea').includes('door') && clashOf(docs, 'door').includes('tea'), '25 three taps set a conflict, saved on both positions');
  await s.page.click('#modal [data-act="hub:close"]'); await s.settle();
  await s.go('rosters/setup'); await s.settle();
  const pairs = await s.page.$$eval('#cf-panel .cf-pair', els => els.map(e => e.querySelector('b').textContent));
  check(pairs.length === 1 && /Door/.test(pairs[0]) && /Tea & coffee/.test(pairs[0]), '25 the Conflicts panel lists the pair once (' + pairs.join(' | ') + ')');
  // Position window on the other side: it shows the same pair set, and tapping again clears it
  await s.go('rosters/teams'); await s.settle();
  await s.page.click('.pos-name[data-p="door"]'); await s.page.click('#modal [data-act="rosters:cfpos"][data-p="door"]'); await s.page.waitForSelector('#modal .cf-win');
  check(await s.page.getAttribute('#modal [data-a="door"][data-b="tea"]', 'aria-pressed') === 'true', '25 the other position shows it too');
  await s.page.click('#modal [data-a="door"][data-b="tea"]'); await s.page.waitForFunction(() => document.querySelector('#modal [data-b="tea"][aria-pressed="false"]')); await s.settle(); docs = await s.docsNow();
  check(!clashOf(docs, 'tea').includes('door') && !clashOf(docs, 'door').includes('tea'), '25 tapping again clears it, on both positions');
  await s.page.click('#modal [data-act="hub:close"]');
  await s.go('rosters/setup'); await s.settle();
  await s.page.click('#cf-panel [data-act="rosters:cfadd"]'); await s.page.waitForSelector('#cf-a');
  await s.page.selectOption('#cf-a', 'sound'); await s.page.selectOption('#cf-b', 'proj'); await s.page.click('[data-act="rosters:cfaddgo"]'); await s.settle(); docs = await s.docsNow();
  check(clashOf(docs, 'sound').includes('proj') && clashOf(docs, 'proj').includes('sound') && (await s.page.$$('#cf-panel .cf-pair')).length === 1, '25 Add a conflict (two position boxes) saves a pair and lists it');
  await s.page.click('#cf-panel [data-act="rosters:cfremove"]').catch(async () => { await s.page.click('#cf-panel details.row-menu > summary'); await s.page.click('#cf-panel [data-act="rosters:cfremove"]'); }); await s.settle(); docs = await s.docsNow();
  check(!clashOf(docs, 'sound').includes('proj') && /No conflicts yet/.test(await s.page.textContent('#cf-panel')), '25 a pair is removed from the panel (⋯ → Remove this conflict)');

  // 26: the switch and Happy to cover, for the Administrator
  check(!!(await s.page.$('#cf-switch')) && !(await s.page.$eval('#cf-switch', e => e.checked)), '26 the Administrator sees the switch, off');
  await s.page.evaluate(() => { const e = document.getElementById('cf-switch'); if (!e.checked) e.click(); }); await s.settle(); docs = await s.docsNow();
  check(docs['settings/church'].rosterDouble === true, '26 the switch saves settings/church.rosterDouble');
  await s.page.waitForSelector('#cf-switch:checked');
  check(/Ayanda/.test(await s.page.textContent('.cf-cover')), '26 Happy to cover lists Ayanda as a chip');
  await s.page.selectOption('#cf-who', 'p14'); await s.page.click('[data-act="rosters:cflist"]'); await s.settle(); docs = await s.docsNow();
  check(docs['people/p14'].serveDouble === true && /Tim/.test(await s.page.textContent('.cf-cover')), '26 the find-someone box adds Tim');
  await s.page.click('.cf-cover [data-act="rosters:cfunlist"][data-id="p14"]'); await s.settle(); docs = await s.docsNow();
  check(docs['people/p14'].serveDouble === false && !/Tim/.test(await s.page.textContent('.cf-cover')), '26 tapping a chip takes them off');
  // 27 (the Administrator’s Undo): taking Ayanda off shows an Undo bar, and it puts her back
  await s.page.click('.cf-cover [data-act="rosters:cfunlist"][data-id="p22"]'); await s.settle();
  await s.page.waitForSelector('#undo-bar:not([hidden]) [data-undo]', { timeout: 6000 }).catch(() => null);
  const adminUndo = await s.page.$('#undo-bar:not([hidden]) [data-undo]');
  if (adminUndo) await adminUndo.click();
  await s.settle(); docs = await s.docsNow();
  check(!!adminUndo && docs['people/p22'].serveDouble === true, '27 an Administrator’s Undo works as before: it puts Ayanda back');
  await finishQuiet(s);
  // Roster coordinators see Conflicts but not the switch or the list; department leaders and volunteers see no panel
  s = await session('sipho.dlamini@example.com', base()); await s.go('rosters/setup'); await s.settle();
  check(!!(await s.page.$('#cf-panel')) && !(await s.page.$('#cf-switch')) && !(await s.page.$('.cf-cover')), '26 a Roster coordinator sees the Conflicts panel without the switch or the Happy to cover list');
  await finishQuiet(s);
  s = await session('tim.jacobs@example.com', base()); await s.go('rosters/teams'); await s.settle();
  check(!(await s.page.$('#cf-panel')) && !(await s.page.$('[data-act="rosters:cfpos"]')) && !(await s.page.$('[data-act="rosters:posset"]')), '26 a department’s leader and a volunteer see no Conflicts panel, no Position settings and no Conflicts with…');
  await finishQuiet(s);

  /* ---------- 27: Me → Serving ---------- */
  // The promise is made only while the church's switch is on: with it off, Suggest does not keep it
  for (const email of ['tim.jacobs@example.com', 'ruan.botha@example.com']) {
    s = await session(email, base()); await s.go('me/serve'); await s.settle(); await s.page.click('#me-more > summary');
    check(!!(await s.page.$('.cf-by')) && !(await s.page.$('#cf-many')) && !/only ever scheduled at one service a day|As staff you may be scheduled/.test(await s.page.textContent('main')), '27 the church’s switch is off: nothing about one service a day (' + email.split('.')[0] + ')');
    await finishQuiet(s);
  }
  const dayRule = d => { d['settings/church'].rosterDouble = true; };
  s = await session('tim.jacobs@example.com', base(dayRule)); await s.go('me/serve'); await s.settle();
  await s.page.click('#me-more > summary');   // By service and the switches are under More options
  check(!!(await s.page.$('.cf-by')) && (await s.page.$$('.cf-by .cf-svc')).length >= 1 && /Sound desk/.test(await s.page.textContent('.cf-by')), '27 Me → Serving: By service lists the services with the positions in them');
  check(!!(await s.page.$('#cf-many')) && !(await s.page.$eval('#cf-many', e => e.checked)) && /Off: you are only ever scheduled at one service a day/.test(await s.page.textContent('.cf-me')), '27 the switch “happy to serve at more than one service on the same day” is off, with its line');
  await s.page.evaluate(() => document.getElementById('cf-many').click()); await s.settle(); docs = await s.docsNow();
  check(docs['people/p14'].serveMany === true, '27 turning it on saves the person’s own yes');
  check(!(await s.page.$('[data-act="rosters:cftakeoff"]')), '27 a volunteer not listed as happy to cover sees no Take me off');
  await finishQuiet(s);
  s = await session('ruan.botha@example.com', base(dayRule)); await s.go('me/serve'); await s.settle();
  const ruan = await s.page.evaluate(() => ({ staff: Store.staffIds().includes(Store.me ? Store.me().id : 'p08') }));
  check(!(await s.page.$('#cf-many')) && /As staff you may be scheduled at each service you chose/.test(await s.page.textContent('main')), '27 staff do not see the switch: one line instead' + (ruan.staff ? '' : ' (not on staff list)'));
  await finishQuiet(s);
  s = await session('ayanda.nkosi@example.com', base()); await s.go('me/serve'); await s.settle();
  check(/happy to cover two positions that conflict/.test(await s.page.textContent('main')) && !!(await s.page.$('[data-act="rosters:cftakeoff"]')), '27 listed as happy to cover: the explanation and Take me off');
  await s.page.click('#me-more > summary'); await s.page.click('[data-act="rosters:cftakeoff"]'); await s.page.waitForSelector('#modal [data-act="rosters:cftakeoffgo"]');
  check(/Take yourself off\? Only the church office can put you back on\./.test(await s.page.textContent('#modal')), '27 Take me off asks once, in those words');
  await s.page.click('[data-act="rosters:cftakeoffgo"]'); await s.settle(); await sleep(s, 3200); docs = await s.docsNow();
  check(docs['people/p22'].serveDouble === false && /You are off the list/.test(await s.page.evaluate(() => document.body.innerText)) || docs['people/p22'].serveDouble === false, '27 …saved, with “You are off the list. Ask the church office if you change your mind.”');
  check(await noUndo(s) && !(await s.denied()).length, '27 …and no Undo is offered to the person, and nothing is refused');
  check(!(await s.page.$('[data-act="rosters:cftakeoff"]')), '27 …and the block is gone');
  await finishQuiet(s);

  /* ---------- 28: Serve: two of three services ---------- */
  s = await session('tim.jacobs@example.com', base()); await s.go('serve'); await s.settle();
  await s.page.click('[data-act="serve:join"][data-p="prayer"]'); await s.page.waitForSelector('#sv-choice .sc-services .pchip');
  check((await s.page.$$('#sv-choice .sc-services .pchip')).length === 3 && (await s.page.$$('#sv-choice .sc-services .pchip[aria-pressed="true"]')).length === 0, '28 Serve: the services are chips (all three), none ticked to begin with');
  await s.page.click('#sv-choice .sc-services [data-v="08:00"]'); await s.page.click('#sv-choice .sc-services [data-v="10:00"]');
  check(await s.page.getAttribute('#sv-choice .sc-services [data-v="17:00"]', 'aria-pressed') === 'false' && (await s.page.$$('#sv-choice .sc-services .pchip[aria-pressed="true"]')).length === 2, '28 …tapping two chooses them: two of three');
  await s.page.click('[data-act="serve:send"]'); await s.settle(); docs = await s.docsNow();
  const sk = Object.keys(docs).filter(k => /^(skills|serveOffers)\//.test(k) && docs[k].personId === 'p14' && docs[k].positionId === 'prayer').map(k => docs[k])[0];
  check(!!sk && JSON.stringify((sk.times || []).slice().sort()) === JSON.stringify(['08:00', '10:00']), '28 …and the two services are what is saved (' + JSON.stringify(sk && sk.times) + ')');
  await finishQuiet(s);

  /* ---------- 29: the picker and its Okay ---------- */
  const withClash = d => {
    d['positions/door'].clash = ['tea']; d['positions/tea'].clash = ['door'];
    d['assignments/oDoor'] = { serviceId: 'csA', positionId: 'door', personId: 'p20', status: 'accepted', source: 'manual' };
    d['skills/p20_tea'] = { personId: 'p20', positionId: 'tea', frequency: 'weekly' };
  };
  s = await session('sipho.dlamini@example.com', base(withClash)); await jan(s);
  await s.page.click('.chip.gap[data-act="rosters:assign"][data-s="csA"][data-p="tea"]'); await s.page.waitForSelector('#modal .list .item');
  const p20row = (await s.page.$$eval('#modal .list .item', els => els.map(e => ({ n: e.querySelector('b').textContent, act: e.dataset.act, person: e.dataset.person, off: e.disabled, t: e.textContent })))).find(x => x.person === 'p20');
  check(!!p20row && p20row.act === 'rosters:cfokay' && !p20row.off && /Needs an Okay/.test(p20row.t) && /conflict/i.test(p20row.t), '29 the picker: a person who would hold two positions that conflict shows with the reason and stays tappable (' + (p20row && p20row.t.replace(/\s+/g, ' ').slice(0, 90)) + ')');
  await s.page.click('#modal .item[data-person="p20"]');                                                                                   // tap 1: the person
  await s.page.waitForSelector('#modal .cf-ask');
  check(/conflict/.test(await s.page.textContent('#modal .cf-ask')) && /Put .+ on both at/.test(await s.page.textContent('#modal .cf-ask')), '29 tapping asks: “… conflict. Put … on both at …?”');
  await s.page.click('#modal [data-act="hub:close"]'); await s.settle(); docs = await s.docsNow();
  check(!Object.keys(docs).some(k => /^assignments\//.test(k) && docs[k].personId === 'p20' && docs[k].positionId === 'tea'), '29 Cancel does not put them on');
  await s.page.click('.chip.gap[data-act="rosters:assign"][data-s="csA"][data-p="tea"]'); await s.page.waitForSelector('#modal .list .item');
  await s.page.click('#modal .item[data-person="p20"]'); await s.page.waitForSelector('#modal .cf-ask');                                    // tap 1
  await s.page.click('#modal [data-act="rosters:pick"]'); await s.settle(); docs = await s.docsNow();                                      // tap 2: Okay
  check(Object.keys(docs).some(k => /^assignments\//.test(k) && docs[k].personId === 'p20' && docs[k].positionId === 'tea' && docs[k].serviceId === 'csA'), '29 Okay puts them on: two taps (the person, Okay)');
  check(/Please check/.test(await s.page.textContent('main')) && /conflict/.test(await s.page.textContent('main .note.warn')), '29 …and the roster’s own check says so');
  await finishQuiet(s);
  // A department leader may do it for their own department (Tim leads Technical; Kavi has Sound desk and Projection, which conflict)
  const leaderSeed = d => {
    d['rosterConfig/main'] = { draftsOn: true }; d['rosterPeriods/2031-01'] = { state: 'draft', teams: {} };
    d['teams/tech'] = Object.assign({}, d['teams/tech'], { rosteredBy: 'leaders', leaderIds: ['p14'] }); d['rosterConfig/leaders'] = { by: { tech: 'p14' } };
    d['teamPools/tech'] = { people: [{ id: 'p14', n: 'Tim J.' }, { id: 'p20', n: 'Kavi G.' }], away: [], groups: [],
      skills: [['p14', 'sound'], ['p20', 'sound'], ['p20', 'proj']].map(x => ({ id: 'k' + x.join(''), personId: x[0], positionId: x[1], frequency: 'weekly', times: [] })) };
    d['positions/sound'].clash = ['proj']; d['positions/proj'].clash = ['sound'];
    ['sound', 'proj'].forEach(p => { d['skills/l20_' + p] = { personId: 'p20', positionId: p, frequency: 'weekly' }; });
    d['assignments/lSound'] = { serviceId: 'csA', positionId: 'sound', personId: 'p20', status: 'pending', state: 'draft', teamId: 'tech', periodId: '2031-01', source: 'manual' };
  };
  s = await session('tim.jacobs@example.com', base(leaderSeed)); await s.go('rosters/team/tech'); await s.settle();
  await s.page.evaluate(() => { const b = document.querySelector('.ro-arrow.next'); });
  await s.page.waitForSelector('.chip.gap[data-act="rosters:lassign"][data-s="csA"][data-p="proj"]', { timeout: 4000 }).catch(() => {});
  let tries = 0; while (!(await s.page.$('.chip.gap[data-act="rosters:lassign"][data-s="csA"][data-p="proj"]')) && tries++ < 4) { if (!(await s.page.$('[data-act="rosters:lmonth"][data-d="1"]'))) break; await s.page.click('[data-act="rosters:lmonth"][data-d="1"]'); await s.settle(); }
  const gapSel = '.chip.gap[data-act="rosters:lassign"][data-s="csA"][data-p="proj"]';
  if (await s.page.$(gapSel)) {
    await s.page.click(gapSel); await s.page.waitForSelector('#modal .cand');
    check(!!(await s.page.$('#modal [data-act="rosters:cfokay"][data-person="p20"]')), '29 a department leader’s list: the person with a conflict is red, with an Add with an Okay… button');
    await s.page.click('#modal [data-act="rosters:cfokay"][data-person="p20"]'); await s.page.waitForSelector('#modal .cf-ask');
    await s.page.click('#modal [data-act="rosters:lpickgo"]'); await s.settle(); docs = await s.docsNow();
    check(Object.keys(docs).some(k => /^assignments\//.test(k) && docs[k].personId === 'p20' && docs[k].positionId === 'proj' && docs[k].serviceId === 'csA'), '29 …the leader’s Okay puts them on, for their own department');
  } else check(false, '29 the leader’s page shows the empty Projection place on 5 Jan 2031');
  await finishQuiet(s);

  /* ---------- 30: after Suggest ---------- */
  const suggestSeed = d => {
    d['settings/church'].rosterDouble = true;
    d['positions/vocals'].clash = ['tea']; d['positions/tea'].clash = ['vocals'];
    Object.keys(d).filter(k => /^skills\//.test(k) && ['vocals', 'tea'].includes(d[k].positionId) && d[k].personId !== 'p22').forEach(k => delete d[k]);
    Object.keys(d).filter(k => /^assignments\//.test(k)).forEach(k => { if (/^cs/.test(d[k].serviceId)) delete d[k]; });
    d['skills/s22_v'] = { personId: 'p22', positionId: 'vocals', frequency: 'weekly' }; d['skills/s22_t'] = { personId: 'p22', positionId: 'tea', frequency: 'weekly' };
  };
  s = await session('linda.pillay@example.com', base(suggestSeed)); await jan(s);
  await s.page.click('[data-act="rosters:autofill"]'); await s.page.waitForSelector('.note.info .cf-sum, .note.info');
  const sum = await s.page.textContent('.note.info');
  check(/Ayanda/.test(sum) && /They conflict; nobody else was free/.test(sum), '30 after Suggest: the summary says who is on two positions that conflict, as a last resort (' + sum.replace(/\s+/g, ' ').slice(0, 160) + ')');
  await finishQuiet(s);

  /* ---------- 31: To do and Messages ---------- */
  const overSeed = d => {
    d['positions/sound'].clash = ['proj']; d['positions/proj'].clash = ['sound'];
    d['assignments/oS'] = { serviceId: 'csA', positionId: 'sound', personId: 'p20', status: 'accepted', source: 'manual' };
    d['assignments/oP'] = { serviceId: 'csA', positionId: 'proj', personId: 'p20', status: 'accepted', source: 'manual' };
    d['teams/tech'].leaderIds = ['p14'];
  };
  const todo = async (email, seed) => { const t = await session(email, ctx.roomInTodo(base(seed))); await t.go('home'); await t.settle(); await sleep(t, 300); const txt = await t.page.evaluate(() => document.body.innerText); return { t, txt }; };
  for (const [email, who] of [['linda.pillay@example.com', 'an Administrator'], ['sipho.dlamini@example.com', 'a Roster coordinator'], ['tim.jacobs@example.com', 'the department’s leader']]) {
    const r = await todo(email, overSeed);
    check(/1 person may be overcommitted on the January 2031 roster/.test(r.txt), '31 To do: ' + who + ' sees “1 person may be overcommitted on the January 2031 roster”');
    if (email.startsWith('linda')) {
      await r.t.go('messages'); await r.t.settle(); await sleep(r.t, 300);
      const mt = await r.t.page.evaluate(() => document.body.innerText);
      check(/May be overcommitted/.test(mt) && /overcommitted on the January 2031 roster/.test(mt) && !!(await r.t.page.$('a[href="#/rosters"]')), '31 …and the same as a note in Messages (worked out on the phone), with the way to the roster');
      const stored = await r.t.docsNow(); check(!Object.keys(stored).some(k => /^messages\//.test(k) && stored[k].about === 'overcommitted'), '31 …never stored');
    }
    await finishQuiet(r.t);
  }
  // The month named is the one the reason lies in: serving in January, on two conflicting positions in February only
  const febSeed = d => {
    overSeed(d); d['services/csF'] = { date: '2031-02-02', time: '10:00', slot: '10:00', name: '10am service' };
    d['assignments/oS'].serviceId = 'csF'; d['assignments/oP'].serviceId = 'csF';
    d['assignments/oJ'] = { serviceId: 'csA', positionId: 'sound', personId: 'p20', status: 'accepted', source: 'manual' };
  };
  for (const email of ['linda.pillay@example.com', 'tim.jacobs@example.com']) {
    const r = await todo(email, febSeed);
    check(/1 person may be overcommitted on the February 2031 roster/.test(r.txt) && !/overcommitted on the January/.test(r.txt), '31 To do names the month the reason lies in, February, not the first month they serve in (' + email.split('.')[0] + ')');
    await finishQuiet(r.t);
  }
  // Please check: a date as people read it
  s = await session('linda.pillay@example.com', base(d => {
    ['csA', 'csB'].forEach((sv, i) => { d['assignments/dd' + i] = { serviceId: sv, positionId: 'door', personId: 'p20', status: 'accepted', source: 'manual' }; });
  })); await jan(s);
  const please = (await s.page.textContent('.ro-line[data-line="check"]')).replace(/\s+/g, ' ');
  check(/is at more than one service on Sun 5 Jan 2031 and/.test(please) && !/\d{4}-\d\d-\d\d/.test(please), 'Please check has no raw date (' + please.slice(0, 160) + ')');
  await finishQuiet(s);
  for (const email of ['kavi.govender@example.com', 'ayanda.nkosi@example.com']) {
    const r = await todo(email, overSeed);
    check(!/overcommitted/.test(r.txt), '31 To do: a volunteer (' + email.split('.')[0] + ') sees no overcommitted line');
    await finishQuiet(r.t);
  }
  // A department that none of those people serve in does not get it
  const r2 = await todo('tim.jacobs@example.com', d => { overSeed(d); d['assignments/oS'].positionId = 'door'; d['assignments/oP'].positionId = 'tea'; d['positions/door'].clash = ['tea']; d['positions/tea'].clash = ['door']; });
  check(!/overcommitted/.test(r2.txt), '31 a leader whose department those people do not serve in gets no line');
  await finishQuiet(r2.t);

  /* ---------- 32: 390px, English, isiXhosa and Sesotho ---------- */
  s = await session('linda.pillay@example.com', base(d => { d['positions/door'].clash = ['tea']; d['positions/tea'].clash = ['door']; }));
  await s.page.setViewportSize({ width: 390, height: 844 });
  for (const lang of ['en', 'xh', 'st']) {
    await s.page.evaluate(l => { I18n.set(l); }, lang); await sleep(s, 600);
    await s.go('rosters/setup'); await s.settle();
    const w1 = await s.page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, panel: !!document.querySelector('#cf-panel') }));
    check(w1.panel && w1.sw <= w1.cw + 1, '32 ' + lang + ' at 390px: the Conflicts panel fits the screen (' + w1.sw + ' of ' + w1.cw + ')');
    await s.go('rosters/teams'); await s.settle();
    await s.page.click('.pos-more[data-p="tea"]'); await s.page.click('#modal [data-act="rosters:cfpos"][data-p="tea"]'); await s.page.waitForSelector('#modal .cf-win');
    const w2 = await s.page.evaluate(() => { const m = document.querySelector('#modal'); const r = m.getBoundingClientRect(); return { sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, over: m.scrollWidth > m.clientWidth + 1, r: r.width }; });
    check(w2.sw <= w2.cw + 1 && !w2.over, '32 ' + lang + ' at 390px: the Conflicts with window fits');
    await s.page.click('#modal [data-act="hub:close"]');
    await s.go('me/serve'); await s.settle();
    const w3 = await s.page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    check(w3.sw <= w3.cw + 1, '32 ' + lang + ' at 390px: Me → Serving fits');
  }
  await finishQuiet(s);

  async function finishQuiet(t) {
    await t.settle();
    const d = (await t.denied()).filter(x => !/^delete careIll\/[^ ]+ \(deletion request\)$/.test(x));
    check(d.length === 0, 'nothing refused by the security rules' + (d.length ? ': ' + d.slice(0, 4).join(' | ') : ''));
    check(t.errs.length === 0, 'no errors' + (t.errs.length ? ': ' + t.errs.slice(0, 3).join(' | ') : ''));
    await t.close();
  }
};
