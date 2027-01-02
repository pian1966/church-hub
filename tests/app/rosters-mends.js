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

  /* ---------- walk-through 2, section 6: Start a draft for a month with no services yet – the card moves to that month ---------- */
  {
    const d = seedDocs(); Object.keys(d).filter(k => k.startsWith('services/') || k.startsWith('assignments/') || k.startsWith('rosterPeriods/')).forEach(k => delete d[k]);
    Object.assign(d, { 'rosterConfig/main': { draftsOn: true }, 'rosterPeriods/2027-01': { state: 'published', teams: {} }, 'services/svA': { date: '2027-01-17', time: '09:30', name: 'Morning service' } });
    const ses = await session('linda.pillay@example.com', d, { date: '2027-01-05T09:00:00' }); await ses.go('rosters');
    await ses.page.click('.ro-sum [data-act="rosters:startdraft"]'); await ses.settle(); await ses.page.waitForTimeout(200);
    const head = (await ses.page.textContent('.ro-sum .ro-sum-title h2')).replace(/\s+/g, ' ').trim();
    check(/February 2027 · Draft/.test(head) && !(await ses.page.$('.ro-sum [data-act="rosters:startdraft"]')), 'a draft started for a month with no services yet: the card is about that month (' + head + ')');
    await finish(ses);
  }

  /* ---------- the card's “may be overcommitted” line: only a reason in the months the card names ---------- */
  for (const [day, want] of [['2031-02-02', ''], ['2031-01-12', '1 person may be overcommitted']]) {
    const ses = await session('linda.pillay@example.com', drafts(d => {
      Object.keys(d).filter(k => k.startsWith('assignments/') && k !== 'assignments/dTim' || k.startsWith('services/') && k !== 'services/svJan').forEach(k => delete d[k]);
      for (const [id, time, pos] of [['svA', '09:30', 'door'], ['svB', '17:00', 'tea']]) {
        d['services/' + id] = { date: day, time, name: 'Service' };
        d['assignments/x' + id] = { serviceId: id, positionId: pos, personId: 'p14', status: 'pending', state: day < '2031-02' ? 'draft' : 'published', teamId: 'welcome' };
      }
    })); await goJan(ses);
    const got = await ses.page.evaluate(() => (document.querySelector('.ro-sum .ro-line[data-line="over"]') || {}).textContent || '');
    check(got.replace(/[^\w ]/g, '').trim() === want, 'two services on ' + day + ', January’s card: ' + (want || 'nobody is counted') + ' (' + got + ')');
    await finish(ses);
  }

  /* ---------- walk-through 2, F11: the window to add someone, on a phone ---------- */
  s = await session('linda.pillay@example.com', drafts(d => {
    Object.keys(d).filter(k => k.startsWith('groups/') || k.startsWith('blockouts/') || k.startsWith('away/')).forEach(k => delete d[k]);
    const door = Object.keys(d).filter(k => k.startsWith('skills/') && d[k].positionId === 'door' && d[k].personId !== 'p14').map(k => d[k].personId).filter(id => d['people/' + id] && d['people/' + id].active !== false);
    d['groups/gLong'] = { name: 'Together', kind: 'together', strength: 'must', memberIds: [door[0], 'p01', 'p05'] };
  }));
  await s.page.setViewportSize({ width: 390, height: 844 }); await goJan(s);
  await s.page.click('.chip.gap[data-act="rosters:assign"][data-s="svJan"][data-p="door"]'); await s.page.waitForSelector('#modal .list .item');
  const rows = await s.page.$$eval('#modal .list .item', els => els.map(e => ({ text: e.textContent, cut: [...e.querySelectorAll('small')].some(x => x.scrollWidth > x.clientWidth) })));
  check(rows.some(r => /Serves together with/.test(r.text)) && rows.every(r => !r.cut), 'Add someone on a phone: the whole “Serves together with …” line can be read');
  check(rows.some(r => /Available/.test(r.text)) && rows.every(r => (r.text.match(/Available/g) || []).length <= 1), '…“Available” is said once in a row');
  check(await s.page.$eval('#modal .dlg-foot a[href="#/rosters/teams"] svg path', p => p.getAttribute('d')) === 'M5 12h14M13 6l6 6-6 6', '…and Departments and positions has an arrow, not a cross');
  await finish(s);

  /* ---------- walk-through 2, section 6: a volunteer's To do names the page they have ---------- */
  s = await session('tim.jacobs@example.com', drafts(d => { d['services/svReq'] = { date: '2031-02-02', time: '09:30', name: 'Morning service' };
    d['assignments/xReq'] = { serviceId: 'svReq', positionId: 'door', personId: 'p14', status: 'pending', state: 'published', teamId: 'welcome' }; }));
  await s.go('home'); await s.page.waitForSelector('#home-todo li a[href="#/me/serve"]');
  const tags = await s.page.$$eval('#home-todo li a[href="#/me/serve"] .tag', t => t.map(x => x.textContent));
  check(tags.length > 0 && tags.every(t => t === 'Me'), 'To do: a serving request is marked Me, the page it opens, not Rosters (' + tags.join() + ')');
  await finish(s);

  /* ---------- “church office”, not “coordinator", for volunteers and department leaders ---------- */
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

  /* ---------- on a phone the roster stays where it was after adding or removing someone ---------- */
  const many = more => drafts(d => {
    for (let i = 0; i < 14; i++) d['positions/zz' + i] = Object.assign({}, d['positions/door'], { name: 'Helper ' + String.fromCharCode(65 + i), order: 100 + i, needed: 1 });
    for (let w = 1; w < 6; w++) d['services/svJan' + w] = { date: new Date(Date.UTC(2031, 0, 5 + 7 * w)).toISOString().slice(0, 10), time: '09:30', name: 'Morning service' };
    Object.keys(d).filter(k => k.startsWith('skills/') && d[k].positionId === 'door').forEach((k, n) => { d['skills/zz' + n] = Object.assign({}, d[k], { positionId: 'zz9' }); });
    if (more) more(d);
  });
  // where the tapped place stands on the screen, and how far the page and the grid have been moved
  const stands = (s, sid) => s.page.evaluate(sid => {
    const w = document.getElementById('ro-wrap'), el = document.querySelector('main [data-s="' + sid + '"][data-p="zz9"]') || document.querySelector('main .chip[data-id="' + (Store.find('assignments', a => a.serviceId === sid && a.positionId === 'zz9')[0] || {}).id + '"]');
    const r = (el.closest('td, .ro-ppl') || el.parentNode).getBoundingClientRect();
    return { top: Math.round(r.top), left: Math.round(r.left), down: w ? Math.round(w.scrollTop) : Math.round(scrollY), across: w ? Math.round(w.scrollLeft) : 0, page: Math.round(scrollY) };
  }, sid);
  // walk-through 2, F9: moved across, each department's band still shows its name
  const names = s => s.page.evaluate(() => { const w = document.getElementById('ro-wrap'); w.scrollLeft = 200; const box = w.getBoundingClientRect(), pos = w.querySelector('tbody tr:not(.team-row) th').getBoundingClientRect().left;
    return [...w.querySelectorAll('tr.team-row th')].map(th => { const r = document.createRange(); r.selectNodeContents(th); const t = r.getBoundingClientRect(); return { across: w.scrollLeft, name: th.textContent, seen: t.left >= box.left && t.right <= box.right && pos >= box.left - 1 }; }); });
  {
    const ses = await session('linda.pillay@example.com', many()); await ses.page.setViewportSize({ width: 390, height: 844 }); await goJan(ses);
    const got = await names(ses);
    check(got.length > 1 && got.every(x => x.across > 100 && x.seen), 'the grid moved 200px across: every department’s name is still on the screen (' + got.filter(x => !x.seen).map(x => x.name).join() + ')');
    await finish(ses);
  }
  const near = (a, b) => Math.abs(a.top - b.top) <= 2 && Math.abs(a.left - b.left) <= 2;
  s = await session('linda.pillay@example.com', many()); await s.page.setViewportSize({ width: 390, height: 844 }); await goJan(s);
  const gap = '.chip.gap[data-act="rosters:assign"][data-s="svJan2"][data-p="zz9"]';
  await s.page.evaluate(q => { document.getElementById('ro-wrap').scrollIntoView({ block: 'end' }); document.querySelector(q).scrollIntoView({ block: 'center', inline: 'center' }); }, gap);
  let was = await stands(s, 'svJan2');
  check(was.down > 100 && was.across > 50 && was.page > 50, 'the grid is scrolled down and across (' + JSON.stringify(was) + ')');
  await s.page.click(gap); await s.page.waitForSelector('#modal [data-act="rosters:pick"]'); await s.page.click('#modal [data-act="rosters:pick"]'); await s.page.waitForSelector(gap, { state: 'detached' });
  let now = await stands(s, 'svJan2'); check(near(was, now), 'after adding someone the roster is where it was (' + JSON.stringify(now) + ')');
  await s.settle(); await s.page.evaluate(() => Hub.render()); now = await stands(s, 'svJan2');
  check(near(was, now), '…and still after it is saved and drawn again (' + JSON.stringify(now) + ')');
  await s.page.evaluate(() => document.querySelector('.matrix .chip[data-id="' + Store.find('assignments', a => a.serviceId === 'svJan2' && a.positionId === 'zz9')[0].id + '"]').click());
  await s.page.waitForSelector('#modal [data-act="rosters:remove"]'); await s.page.click('#modal [data-act="rosters:remove"]'); await s.page.click('#modal [data-act="rosters:remove"]'); await s.page.waitForSelector(gap);
  now = await stands(s, 'svJan2'); check(near(was, now), '…and after taking them off again (' + JSON.stringify(now) + ')');
  await s.settle(); await s.page.evaluate(() => window.scrollBy(0, -250)); was = await stands(s, 'svJan2');
  await s.page.click(gap); await s.page.waitForSelector('#modal [data-act="rosters:pick"]'); await s.page.click('#modal [data-act="rosters:pick"]'); await s.page.waitForSelector(gap, { state: 'detached' }); await s.settle();
  now = await stands(s, 'svJan2'); check(near(was, now), '…also with the lines above the grid in sight (' + JSON.stringify(was) + ' → ' + JSON.stringify(now) + ')');
  await s.page.evaluate(() => document.querySelector('.ro-arrow.next').click());
  check(await s.page.evaluate(() => document.getElementById('ro-wrap').scrollLeft === 0), 'going to later services starts at the first of them');
  await finish(s);
  // a department leader's own page: the whole page scrolls there
  s = await session('tim.jacobs@example.com', many(d => {
    d['teams/welcome'] = Object.assign({}, d['teams/welcome'], { leaderIds: ['p14'], rosteredBy: 'leaders' }); d['rosterConfig/leaders'] = { by: { welcome: 'p14' } }; d['teams/tech'].leaderIds = [];
    for (let i = 0; i < 14; i++) d['positions/zz' + i].teamId = 'welcome';
    d['teamPools/welcome'] = { people: [{ id: 'p20', n: 'Kavi G.' }], skills: [{ personId: 'p20', positionId: 'zz9', frequency: 'weekly' }], away: [], groups: [] };
  })); await s.page.setViewportSize({ width: 390, height: 844 }); await s.go('rosters/team');
  await s.page.waitForSelector('[data-act="rosters:lmonth"]'); for (let i = 0; i < 70 && !(await s.page.$('[data-s="svJan2"][data-p="zz9"]')); i++) await s.page.evaluate(() => [...document.querySelectorAll('[data-act="rosters:lmonth"]')].find(b => b.dataset.d === '1').click());
  const lgap = '.chip.gap[data-act="rosters:lassign"][data-s="svJan2"][data-p="zz9"]';
  await s.page.evaluate(q => document.querySelector(q).scrollIntoView({ block: 'center' }), lgap); was = await stands(s, 'svJan2');
  await s.page.click(lgap); await s.page.waitForSelector('#modal [data-act="rosters:lpickgo"]'); await s.page.click('#modal [data-act="rosters:lpickgo"]'); await s.page.waitForSelector(lgap, { state: 'detached' });
  now = await stands(s, 'svJan2'); check(was.page > 200 && near(was, now), 'a department leader’s page also stays where it was (' + JSON.stringify(was) + ' → ' + JSON.stringify(now) + ')');
  await finish(s);

  /* ---------- the round "back to the top" arrow never lies over an open window ---------- */
  s = await session('tim.jacobs@example.com', seedDocs()); await s.page.setViewportSize({ width: 390, height: 844 }); await s.go('me/serve');
  await s.page.click('#me-more > summary'); await s.page.evaluate(() => { const b = document.createElement('div'); b.style.height = '1500px'; document.querySelector('main').appendChild(b); window.scrollTo(0, 900); });
  await s.page.waitForSelector('#to-top.show');
  const arrow = () => s.page.evaluate(() => [...document.querySelectorAll('#jump button')].some(b => b.getClientRects().length > 0));
  check(await arrow(), 'scrolled down a long page on a phone: the arrow shows');
  await s.page.evaluate(() => document.querySelector('[data-act="rosters:addaway"]').click()); await s.page.waitForSelector('#modal .dlg-foot .btn.main, #modal .dlg-foot .btn.primary');
  check(!(await arrow()), '…and not while a window is open');
  await s.page.evaluate(() => { window.dispatchEvent(new Event('scroll')); window.dispatchEvent(new Event('resize')); });
  const top = await s.page.evaluate(() => { const b = document.querySelector('#modal .dlg-foot .btn.main, #modal .dlg-foot .btn.primary'); b.scrollIntoView({ block: 'nearest' }); const r = b.getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!e && b.contains(e); });
  check(top && !(await arrow()), '…nor when the page behind moves or changes size: a tap on Save is a tap on Save');
  await s.page.evaluate(() => Hub.closeModal()); await s.page.evaluate(() => window.scrollBy(0, 10)); await s.page.waitForSelector('#to-top.show');
  check(await arrow(), '…and it is back once the window is closed');

  /* ---------- the red message can be read, light and dark ---------- */
  for (const mode of ['light', 'dark']) {
    const c = await s.page.evaluate(m => {
      document.documentElement.dataset.mode = m; const t = document.createElement('div'); t.className = 'toast bad show'; t.textContent = 'x'; document.body.appendChild(t);
      const st = getComputedStyle(t), lum = v => { const a = v.match(/[\d.]+/g).slice(0, 3).map(x => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2]; };
      const a = lum(st.color), b = lum(st.backgroundColor), out = { ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05), color: st.color, bg: st.backgroundColor }; t.remove(); return out;
    }, mode);
    check(c.ratio >= 4.5 && (mode === 'dark' || (c.color === 'rgb(255, 255, 255)' && c.bg === 'rgb(155, 28, 28)')), 'the red message in ' + mode + ' mode: ' + c.ratio.toFixed(1) + ' to 1');
  }
  await finish(s);
};
