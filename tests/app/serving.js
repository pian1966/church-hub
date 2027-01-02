/* Church & Trellis – browser test, part: how someone serves, through the real Store and Me → Serving's windows (step B1b,
 * docs/architecture/handover/per-service-frequency-design.md; what the screens may call: per-service-frequency-screens-sonnet.md).
 *   1 a person serves less, takes a break, comes back and stops at once; more, one more service or a service's own "how often" is a request
 *     where someone looks first, and saved at once where anyone may join; each answer says which;
 *   2 the church office answers a request about one service, adds people, marks someone as still learning, and keeps at and pause;
 *   3 draft places that no longer match are cleared by the office's app only, never a published one, never from a half-loaded or old list;
 *     what the office is told, on its own phones only;
 *   4 someone who stops is always one line for the church office, also with no places, and only for a real stop (step 11b).
 *   5 someone who already said Yes takes it back (step take-back-yes): where the button is, each of the department's three settings, a place taken over
 *     from someone else, and what everybody then sees.
 * Who may write what is tested in tests/rules-rostering.mjs. One part of tests/app.test.js (PARTS=serving). Made-up people only. */
'use strict';
module.exports = async function (ctx) {
  const { check, seedDocs, session, finish } = ctx;
  console.log('How someone serves:');
  const sleep = (s, ms) => s.page.waitForTimeout(ms), j = x => JSON.stringify(x);
  const call = (s, name, ...args) => s.page.evaluate(([n, a]) => Store[n](...a).then(r => r, e => ({ refused: (e && e.message) || 'refused', saved: !!(e && e.saved) })), [name, args]);
  const offersOf = (docs, pid, pos) => Object.keys(docs).filter(k => k.startsWith('serveOffers/') && docs[k].personId === pid && docs[k].positionId === pos).map(k => Object.assign({ id: k.slice(12) }, docs[k]));
  const toast = s => s.page.evaluate(() => { const t = document.getElementById('toast'); return t ? t.textContent : ''; });
  const tidy = seed => { Object.keys(seed).filter(k => k.startsWith('people/')).forEach(k => { seed[k].appFirstSeen = '2026-12-01'; }); return seed; };   // everyone has signed in before

  /* ---------- a break from one service, and taking a request back ---------- */
  const two = () => { const d = tidy(seedDocs());
    d['skills/kp14guitar'] = { personId: 'p14', positionId: 'guitar', frequency: 'monthly', times: ['10:00', '17:00'] };
    d['skills/kp14door'] = { personId: 'p14', positionId: 'door', frequency: 'monthly', times: ['17:00'] };
    return d; };
  const restWin = async (t, slot) => { await t.go('home'); await t.go('me/serve'); await t.page.click('[data-act="me:change"][data-p="sound"]'); await t.page.click('#modal [data-act="me:rest"]');
    if (slot) await t.page.click('#modal [data-act="me:restpick"][data-k="slot"][data-v="' + slot + '"]');
    await t.page.click('#modal [data-act="me:restgo"]'); await t.settle(); };
  const ten = await (async () => {
    const t = await session('tim.jacobs@example.com', two()); await restWin(t, '10:00');
    const heading = ((await t.page.textContent('#modal .dlg-h')) || '').replace(/\s+/g, ' ');
    check(/Guitar/.test(heading) && !/Door/.test(heading) && /10am/.test(heading), 'a break from one service: only positions served at that service are offered, for that service (' + heading + ')');
    await t.page.click('#modal [data-act="me:restalso"]'); await t.settle(); const d = await t.docsNow(); await finish(t); return d;
  })();
  check(j(ten['skills/kp14guitar'].pause) === j({ '10:00': '' }) && !ten['skills/kp14door'].pause, '…and only that service is paused there');
  {
    const t = await session('tim.jacobs@example.com', two()); await restWin(t, '');
    const heading = ((await t.page.textContent('#modal .dlg-h')) || '').replace(/\s+/g, ' ');
    check(/all of Guitar, Door/.test(heading) || /all of Door, Guitar/.test(heading), 'a break from a whole position: the window says it is all of the others (' + heading + ')');
    await finish(t);
    const seed = two();
    seed['serveOffers/oBack1'] = { personId: 'p14', positionId: 'vocals', kind: 'join', frequency: 'monthly', note: '', status: 'waiting', createdAt: '2026-10-01 09:00' };
    seed['serveOffers/oBack2'] = { personId: 'p14', positionId: 'keys', kind: 'join', frequency: 'monthly', note: '', status: 'waiting', createdAt: '2026-10-02 09:00' };
    const u = await session('tim.jacobs@example.com', seed);
    await u.go('me/serve'); await u.page.click('[data-act="me:withdraw"][data-id="oBack1"]'); await u.settle();
    check(/taken back/.test(await toast(u)) && !(await u.docsNow())['serveOffers/oBack1'], 'Take back on Me says that it worked');
    await u.page.evaluate(() => { document.getElementById('toast').textContent = ''; });
    await u.go('serve'); await u.page.click('[data-act="serve:withdraw"][data-id="oBack2"]'); await u.settle();
    check(/taken back/.test(await toast(u)) && !(await u.docsNow())['serveOffers/oBack2'], 'Take back on Serve says that it worked');
    await finish(u);
  }

  /* ---------- the Serve page keeps the positions they serve in, marked as theirs ---------- */
  {
    const seed = tidy(seedDocs());
    seed['positions/tea'].name = 'Tea Duty';
    seed['skills/kp14tea'] = { personId: 'p14', positionId: 'tea', frequency: 'monthly', times: ['10:00'] };
    const t = await session('tim.jacobs@example.com', seed), mine = '.serve-card[data-role="tea"]';
    await t.go('serve');
    const words = async () => ((await t.page.$(mine)) ? await t.page.textContent(mine) : '(no card)');
    const dept = () => t.page.$$eval('.serve-team', (xs, sel) => xs.filter(x => x.querySelector(sel)).map(x => x.querySelector('h2').textContent).join(), mine);
    check(await dept() === seed['teams/' + seed['positions/tea'].teamId].name && /You serve here/.test(await words()) && (await words()).includes('Monthly, at 10am'), 'Serve: the position they serve in has its card under its department, with “You serve here” and how they serve');
    check(!!(await t.page.$(mine)) && !(await t.page.$(mine + ' [data-act="serve:join"]')) && !/New to this|straight away|will look at your request|Child-protection/.test(await words()), '…with no Join or Ask to join, and nothing meant for newcomers');
    check(await t.page.$$eval('.serve-card [data-act="serve:join"]', xs => xs.length > 0 && xs.every(x => /^(Join|Ask to join)$/.test(x.textContent))), '…and the positions they are not in still offer Join or Ask to join');
    const change = async () => { if (!(await t.page.$(mine + ' [data-act="me:change"]'))) return false; await t.page.click(mine + ' [data-act="me:change"]'); return true; };
    const opened = await change(), head = opened ? ((await t.page.textContent('#modal .dlg-h')) || '') : '';
    check(opened && /Change/.test(head) && /Tea Duty/.test(head) && await t.page.locator('#modal [data-act="me:how"][data-p="tea"]').count() === 1, 'Change opens that position’s change window, the one from Me → Serving');
    if (opened) { await t.page.click('#modal [data-act="me:rest"]'); await t.page.click('#modal [data-act="me:restgo"]'); await t.settle();
      if (await t.page.$('#modal [data-act="me:restalso"]')) await t.page.click('#modal .dlg-foot [data-act="hub:close"]'); }   // “a break from the others too?” – no
    check(/Taking a break/.test(await words()) && /You serve here/.test(await words()), 'a break shows as a break, on the card at once');
    const back = mine + ' [data-act="me:back"]', had = await t.page.$(back);
    check(!!had && /I’m back/.test(await had.textContent()), '…with an I’m back button on the card');
    if (had) { await t.page.click(back); await t.settle(); }
    check(!/Taking a break/.test(await words()) && (await words()).includes('Monthly, at 10am') && !(await t.page.$(back)), 'I’m back ends the break at once, and the card says how they serve again');
    if (await change()) { await t.page.click('#modal [data-act="me:how"]'); await t.page.click('#modal [data-act="me:choose"][data-k="freq"][data-v="weekly"]'); await t.page.click('#mo-save'); await t.settle(); }
    check(/Waiting for an answer/.test(await words()) && /You serve here/.test(await words()), 'a change that needs a yes: the card says it is waiting');
    if (await change()) { await t.page.click('#modal [data-act="me:stop"]'); await t.page.click('#modal [data-act="me:stopgo"]'); await t.settle(); }
    check(!/You serve here/.test(await words()) && !!(await t.page.$(mine + ' [data-act="serve:join"]')), 'after stopping, the card offers to join again at once');
    await t.page.click(mine + ' [data-act="serve:join"]'); await t.page.click('#modal .sc-services .pchip'); await t.page.click('#modal [data-act="serve:send"]'); await t.settle();
    check(/Waiting for an answer/.test(await words()) && !!(await t.page.$(mine + ' [data-act="serve:withdraw"]')), 'asking to join: the waiting card, as before');
    await finish(t);
  }
  {
    const seed = tidy(seedDocs());
    const team = seed['positions/tea'].teamId;
    Object.keys(seed).filter(k => k.startsWith('positions/') && seed[k].teamId === team).forEach(k => { const id = k.slice(10); seed['skills/kp14' + id] = { personId: 'p14', positionId: id, frequency: 'monthly', times: [] }; });
    const t = await session('tim.jacobs@example.com', seed);
    await t.go('serve');
    const names = await t.page.$$eval('.serve-team h2', xs => xs.map(x => x.textContent));
    check(names.includes(seed['teams/' + team].name), 'a department where they serve in every position still shows');
    await finish(t);
  }
  {
    const seed = tidy(seedDocs());
    seed['skills/kp14tea'] = { personId: 'p14', positionId: 'tea', frequency: 'break', times: ['10:00'] };
    const t = await session('tim.jacobs@example.com', seed), back = '.serve-card[data-role="tea"] [data-act="me:back"]';
    await t.go('serve');
    if (await t.page.$(back)) await t.page.click(back);
    check(!!(await t.page.$('#modal [data-act="me:backgo"]')), 'an older break with no “how often”: I’m back asks how often, as on Me → Serving');
    await finish(t);
  }

  /* ---------- 1. the person themselves ---------- */
  let s = await session('tim.jacobs@example.com', tidy(seedDocs())), docs;
  // Me → Serving → Change → one of the three choices
  const open = async what => { await s.go('home'); await s.go('me/serve'); await s.page.click('[data-act="me:change"][data-p="sound"]'); await s.page.click('#modal [data-act="me:' + what + '"]'); };
  let told = false;   // was the "Serve less?" question asked
  const change = async (value, more) => {
    await open('how'); await s.page.click('#modal [data-act="me:choose"][data-k="freq"][data-v="' + value + '"]');
    if (more) await more();
    await s.page.click('#mo-save'); told = !!(await s.page.$('#modal [data-act="me:howgo"]'));
    if (told) await s.page.click('#modal [data-act="me:howgo"]');
    await s.settle(); docs = await s.docsNow();
  };
  await change('monthly');
  check(told && docs['skills/kp14sound'].frequency === 'monthly' && !offersOf(docs, 'p14', 'sound').length && (await toast(s)).includes('Saved. This starts now.'), 'less often is asked about once, then saved at once, and the window says so; no request is made');
  await change('weekly', async () => { await s.page.fill('#mo-note', 'I have more time now'); });
  let asked = offersOf(docs, 'p14', 'sound');
  check(asked.length === 1 && asked[0].slot === 'any' && asked[0].frequency === 'weekly' && asked[0].kind === 'change' && asked[0].note === 'I have more time now' && !('times' in asked[0]) && docs['skills/kp14sound'].frequency === 'monthly' && (await toast(s)).includes('Sent'), 'more often is a request about the shared “how often”, with the note; the window says it was sent; nothing changes yet');
  let r = await call(s, 'serveChange', 'sound', { frequency: 'fortnightly', times: [] }, 'Every second week is better'); await s.settle(); docs = await s.docsNow(); asked = offersOf(docs, 'p14', 'sound');
  check(r.how === 'sent' && asked.length === 1 && asked[0].frequency === 'fortnightly', 'a new request about the same service takes the place of the one waiting');
  r = await call(s, 'serveChange', 'sound', { frequency: 'monthly', times: [], at: { '17:00': 'weekly' } }); await s.settle(); docs = await s.docsNow(); asked = offersOf(docs, 'p14', 'sound');
  check(r.how === 'sent' && asked.length === 2 && asked.some(o => o.slot === '17:00' && o.frequency === 'weekly') && !docs['skills/kp14sound'].at, 'a service’s own “how often” is its own request, beside the one about the others');
  await s.go('home'); await s.go('me/serve');
  check(await s.page.locator('.my-pos [data-act="me:withdraw"]').count() === 2 && /5pm/.test(await s.page.textContent('.my-pos')) && await s.page.locator('.my-pos [data-act="me:change"]').count() === 1, 'Me → Serving shows both, each with Take back; Change stays, so serving less never waits');
  const plan = await s.page.evaluate(() => Store.servePlan('sound', { frequency: 'quarterly', times: ['08:00', '10:00', '17:00'], at: { '17:00': 'monthly' } }));
  check(plan.how === 'both' && plan.save.frequency === 'quarterly' && plan.ask.length === 1 && plan.ask[0].slot === '17:00', 'servePlan says before the tap what would be saved and what would be asked');
  r = await call(s, 'serveChange', 'sound', { frequency: 'quarterly', times: ['08:00', '10:00', '17:00'], at: { '17:00': 'monthly' } }); await s.settle(); docs = await s.docsNow(); asked = offersOf(docs, 'p14', 'sound');
  check(r.how === 'both' && docs['skills/kp14sound'].frequency === 'quarterly' && asked.length === 1 && asked[0].slot === '17:00' && asked[0].frequency === 'monthly', 'part less, part more: the first is saved, the second asked for; the request about the others went, as they now serve less there');
  // Its own "how often" taken away (step B1c): where that would be more often there, the line stays and is asked for
  await s.page.evaluate(() => { const k = window.__fake.docs['skills/kp14sound']; k.frequency = 'weekly'; k.times = ['10:00', '17:00']; k.at = { '17:00': 'quarterly' }; k.updatedAt = '2027-01-01 08:00'; Object.keys(window.__fake.docs).filter(x => x.startsWith('serveOffers/') && window.__fake.docs[x].personId === 'p14').forEach(x => delete window.__fake.docs[x]); window.__fake.redeliver(); }); await sleep(s, 300);
  r = await call(s, 'serveChange', 'sound', { frequency: 'weekly', times: ['17:00'] }); await s.settle(); docs = await s.docsNow(); asked = offersOf(docs, 'p14', 'sound');
  check(r.how === 'both' && j(docs['skills/kp14sound'].times) === j(['17:00']) && docs['skills/kp14sound'].at['17:00'] === 'quarterly' && asked.length === 1 && asked[0].slot === '17:00' && asked[0].frequency === 'weekly', 'every week at 10am and once a quarter at 5pm, changed to every week at 5pm only: 5pm only is saved, still once a quarter; every week there is asked for');
  await s.page.evaluate(() => { const k = window.__fake.docs['skills/kp14sound']; k.frequency = 'quarterly'; k.times = []; delete k.at; k.updatedAt = '2027-01-01 08:01'; const o = Object.keys(window.__fake.docs).find(x => x.startsWith('serveOffers/') && window.__fake.docs[x].personId === 'p14'); window.__fake.docs[o].frequency = 'monthly'; window.__fake.redeliver(); }); await sleep(s, 300);
  r = await call(s, 'serveChange', 'sound', { frequency: 'quarterly', times: [] });
  check(r.how === 'same', 'the same choice again: nothing to do');
  // A break
  await open('rest'); await s.page.click('#modal [data-act="me:restgo"]'); await s.settle(); docs = await s.docsNow();
  check(j(docs['skills/kp14sound'].pause) === j({ '*': '' }) && docs['skills/kp14sound'].frequency === 'quarterly' && (await toast(s)).includes('Saved. This starts now.') && offersOf(docs, 'p14', 'sound').length === 1, 'a break starts at once and keeps how often they serve; a request that waits stays');
  await s.go('home'); await s.go('me/serve');
  check((await s.page.textContent('.my-pos .my-break')).includes('Taking a break until I say') && !!(await s.page.$('.my-pos .my-break [data-act="me:back"]')), 'Me → Serving says they are taking a break, with I’m back');
  await open('how');
  check((await s.page.textContent('#mo-after')).includes('That’s how you serve now.'), 'changing how often keeps the break out of it: nothing is different yet');
  await s.page.click('#mo-save'); await sleep(s, 80);
  check(await s.page.isVisible('#mo-err'), '…and Save without another answer changes nothing');
  await s.page.click('#modal [data-act="hub:close"]');
  await s.page.click('.my-pos .my-break [data-act="me:back"]'); await s.settle(); docs = await s.docsNow();
  check(!docs['skills/kp14sound'].pause && docs['skills/kp14sound'].frequency === 'quarterly', 'I’m back ends the break, at once');
  const day = await s.page.evaluate(() => RosterCore.churchDay(Date.now())), plus = n => new Date(Date.parse(day + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  r = await call(s, 'takeBreak', 'sound', '10:00', plus(30)); await s.settle(); docs = await s.docsNow();
  check(r.how === 'saved' && j(docs['skills/kp14sound'].pause) === j({ '10:00': plus(30) }), 'a break from one service, with a last day');
  r = await call(s, 'takeBreak', 'sound', '', plus(-1)); const r2 = await call(s, 'takeBreak', 'sound', '', 'March'), r3 = await call(s, 'takeBreak', 'sound', 'good-monday', '');
  check(!!r.refused && !!r2.refused && !!r3.refused, 'a last day that has passed, one that isn’t a day, or a service they don’t serve at is refused before anything is sent');
  await call(s, 'takeBreak', 'sound', '*', ''); r = await call(s, 'endBreak', 'sound', '*'); await s.settle(); docs = await s.docsNow();
  check(r.how === 'saved' && j(docs['skills/kp14sound'].pause) === j({ '10:00': plus(30) }), '“I’m back” ends the position’s break and leaves the one service’s');
  r = await call(s, 'endBreak', 'sound', '10:00'); await s.settle(); docs = await s.docsNow();
  check(r.how === 'saved' && !('pause' in docs['skills/kp14sound']) && (await call(s, 'endBreak', 'sound', '')).how === 'same', '…and “I’m back” there too; with no break there is nothing to end');
  const w = (await s.page.evaluate(() => window.__fake.writes)).filter(x => x.some(p => p === 'skills/kp14sound'));
  check(w.length > 0 && docs['skills/kp14sound'].personId === 'p14' && docs['skills/kp14sound'].positionId === 'sound' && !!docs['skills/kp14sound']._at, 'only the record itself is written, stamped with the database’s time');
  // Stop
  await open('stop'); await s.page.click('#modal [data-act="me:stopgo"]'); await s.settle(); docs = await s.docsNow();
  const left = offersOf(docs, 'p14', 'sound');   // no request any more: only the record of the stop (section 4)
  check(!docs['skills/kp14sound'] && left.length === 1 && left[0].id.startsWith('stopped') && !(await s.page.evaluate(() => Store.list('serveOffers').some(o => o.positionId === 'sound'))) && !!docs['goneStaff/skills~kp14sound'] && (await toast(s)).includes('Saved'), 'stopping takes them off at once, with every request about it; other phones hear it');
  r = await call(s, 'joinServing', 'sound', { frequency: 'monthly', times: [] }); await s.settle(); docs = await s.docsNow(); asked = offersOf(docs, 'p14', 'sound').filter(o => !o.id.startsWith('stopped'));
  check(r.how === 'sent' && asked.length === 1 && asked[0].kind === 'join' && asked[0].teamId === 'tech' && !docs['skills/p14_sound'], 'where someone looks first, coming back is a request to join');
  // Where anyone may join
  r = await call(s, 'joinServing', 'greet', { times: ['10:00', '17:00'], at: { '17:00': 'weekly' } }); await s.settle(); docs = await s.docsNow();
  check(r.how === 'saved' && docs['skills/p14_greet'].frequency === 'monthly' && docs['skills/p14_greet'].at['17:00'] === 'weekly', 'where anyone may join: on it at once, with the whole choice; “how often” left out starts at Monthly (Serving.JOIN_FREQ)');
  r = await call(s, 'serveChange', 'greet', { frequency: 'weekly', times: [] }); await s.settle(); docs = await s.docsNow();
  check(r.how === 'saved' && docs['skills/p14_greet'].frequency === 'weekly' && !docs['skills/p14_greet'].at, '…and more is saved at once there too');
  check(!!(await call(s, 'joinServing', 'greet', {})).refused && !!(await call(s, 'answerServing', 'so3')).refused && !!(await call(s, 'addServing', 'sound', ['p14'])).refused && !!(await call(s, 'setLearning', 'p14', 'greet', false)).refused, 'joining twice, answering, adding people and “still learning” are refused before anything is sent');
  check(!(await s.page.evaluate(() => Store.unmatched())).length && await call(s, 'clearDrafts') === 0, 'a volunteer’s phone clears nothing and is told nothing');
  // Never offline: not on the list of things that wait
  await s.page.context().setOffline(true); await sleep(s, 60);
  r = await call(s, 'serveChange', 'greet', { frequency: 'monthly', times: [] });
  check(r.refused === 'view only' && await s.page.evaluate(() => !Offline.WAIT || (!Offline.WAIT.skills && !Offline.WAIT.serveOffers)), 'offline: refused, and nothing waits on the phone');
  await s.page.context().setOffline(false); await sleep(s, 60);
  await finish(s);

  // A record that still has the old word "break", where someone looks first
  let seed = tidy(seedDocs()); seed['skills/kp14sound'].frequency = 'break'; seed['skills/kp14sound'].times = ['10:00'];
  s = await session('tim.jacobs@example.com', seed);
  r = await call(s, 'serveChange', 'sound', { frequency: 'monthly', times: ['10:00'] }, 'Back in January'); await s.settle(); docs = await s.docsNow(); asked = offersOf(docs, 'p14', 'sound');
  check(r.how === 'sent' && asked.length === 1 && !('slot' in asked[0]) && asked[0].frequency === 'monthly' && j(asked[0].times) === j(['10:00']) && docs['skills/kp14sound'].frequency === 'break', 'an old “break” can’t be ended by the person’s own write: their whole choice is a request');
  check((await call(s, 'takeBreak', 'sound', '', '')).how === 'same' && !!(await call(s, 'takeBreak', 'sound', '', plus(20))).refused, '…and they are on a break already');
  await finish(s);
  seed = docs;

  // …and on the screen: I’m back asks how often, and says it goes to the church office first
  const old = tidy(seedDocs()); old['skills/kp14sound'].frequency = 'break';
  s = await session('tim.jacobs@example.com', old);
  await s.go('me/serve'); await s.page.click('.my-pos .my-break [data-act="me:back"]');
  check(!(await s.page.$('#modal select, #modal input')) && (await s.page.textContent('#mo-back .pchip.on')) === 'Monthly' && (await s.page.textContent('#modal')).includes('The church office will be asked first'), 'an old “break”: I’m back asks how often, starting at Monthly, and says who is asked');
  await s.page.click('#modal [data-act="me:choose"][data-v="quarterly"]'); await s.page.click('#modal [data-act="me:backgo"]'); await s.settle();
  const came = offersOf(await s.docsNow(), 'p14', 'sound');
  check(came.length === 1 && came[0].frequency === 'quarterly' && (await toast(s)).includes('Sent to the church office'), '…and the answer is sent');
  await finish(s);

  /* ---------- 2. the church office ---------- */
  Object.assign(seed, { 'serveOffers/oOld': { personId: 'p19', positionId: 'door', kind: 'change', frequency: 'break', times: [], note: '', status: 'waiting', createdAt: '2026-10-01 09:00' },
    'serveOffers/oStop': { personId: 'p10', positionId: 'door', kind: 'stop', frequency: '', times: [], note: '', status: 'waiting', createdAt: '2026-10-01 09:00' } });
  s = await session('sipho.dlamini@example.com', seed);
  await s.go('rosters/teams'); await s.page.waitForSelector('[data-act="rosters:offeryes"][data-id="so3"]');
  check(/[^·]+· 5pm: every 2 weeks \(now once a month\)/.test(await s.page.$eval('.offer-item:has([data-id="so3"])', e => e.querySelector('small').textContent)), 'an offer about one service names it (position · service), and how often they serve there now');
  // Johan serves less at 10am while his request waits, on his own phone: a yes to 5pm keeps that
  await s.page.evaluate(() => { const d = window.__fake.docs['skills/kp23prayer']; d.frequency = 'quarterly'; d.updatedAt = '2027-01-01 09:00'; window.__fake.redeliver(); }); await sleep(s, 300);
  await s.page.click('[data-act="rosters:offeryes"][data-id="so3"]'); await s.settle(); docs = await s.docsNow();
  check(docs['skills/kp23prayer'].frequency === 'quarterly' && j(docs['skills/kp23prayer'].at) === j({ '17:00': 'fortnightly' }) && !docs['serveOffers/so3'], 'Yes to a one-service request changes only that service: what he lowered meanwhile stays lower');
  check((await s.page.evaluate(() => window.__fake.writes)).some(x => x.includes('skills/kp23prayer') && x.includes('delete serveOffers/so3')), '…the record and the end of the request in one write');
  await call(s, 'answerServing', 'oOld'); await call(s, 'answerServing', 'oStop'); await s.settle(); docs = await s.docsNow();
  check(docs['skills/kp19door'].frequency === 'fortnightly' && j(docs['skills/kp19door'].pause) === j({ '*': '' }) && !docs['serveOffers/oOld'], 'an older app’s request for a break is kept as a break, and how often he serves isn’t lost');
  check(!docs['skills/kp10door'] && !docs['serveOffers/oStop'] && !!docs['goneStaff/skills~kp10door'], 'an older app’s request to stop takes them off');
  const back = Object.keys(docs).filter(k => k.startsWith('serveOffers/') && docs[k].personId === 'p14' && docs[k].positionId === 'sound')[0].slice(12);
  await call(s, 'answerServing', back); await s.settle(); docs = await s.docsNow();
  check(docs['skills/kp14sound'].frequency === 'monthly' && !docs['skills/kp14sound'].pause && j(docs['skills/kp14sound'].times) === j(['10:00']), 'a yes to someone with the old “break” ends it, with what they asked for');
  r = await call(s, 'addServing', 'proj', ['p18', 'p19', 'p16', 'p18'], { frequency: 'quarterly', times: ['10:00'] }); await s.settle(); docs = await s.docsNow();
  check(j(r) === j({ added: ['p18', 'p19'], already: ['p16'] }) && docs['skills/p18_proj'].frequency === 'quarterly' && docs['skills/kp16proj'].frequency === 'fortnightly', 'adding several people at once: one choice, one write; someone already there is left as they are');
  await call(s, 'setLearning', 'p18', 'proj', true); await s.settle(); docs = await s.docsNow(); const learns = docs['skills/p18_proj'].trainee;
  await call(s, 'setLearning', 'p18', 'proj', false); await s.settle(); docs = await s.docsNow();
  check(learns === true && !('trainee' in docs['skills/p18_proj']), 'still learning, and signed off');
  await call(s, 'setServing', 'p18', 'proj', { frequency: 'monthly', times: ['10:00', '17:00'], at: { '17:00': 'weekly' } }); await s.settle(); docs = await s.docsNow();
  check(docs['skills/p18_proj'].frequency === 'monthly' && docs['skills/p18_proj'].at['17:00'] === 'weekly' && !!(await call(s, 'setServing', 'p18', 'keys', {})).refused, 'the office changes someone’s whole choice at once; never makes a record that way');
  // Other windows that save a record they loaded: at and pause stay theirs, and what is saved is tidy
  await s.page.evaluate(() => { const c = x => JSON.parse(JSON.stringify(x)), k = c(Store.get('skills', 'kp23prayer')); k.trainee = true; Store.put('skills', k); const b = c(Store.get('skills', 'kp25read')); b.times = ['10:00']; Store.put('skills', b);
    const g = c(Store.get('skills', 'kp27guitar')); g.at = { '17:00': 'weekly', '08:00': 'weekly' }; g.pause = { '*': '2020-01-01' }; Store.put('skills', g); Store.put('skills', { personId: 'p10', positionId: 'greet', frequency: 'fortnightly', times: [] }); });
  await s.settle(); docs = await s.docsNow();
  check(j(docs['skills/kp23prayer'].at) === j({ '17:00': 'fortnightly' }) && docs['skills/kp23prayer'].trainee === true && !!docs['skills/kp25read'].pause['*'] && j(docs['skills/kp25read'].times) === j(['10:00']), 'a record saved from another window keeps its own “how often” and its break');
  check(j(docs['skills/kp27guitar'].at) === j({ '17:00': 'weekly' }) && !docs['skills/kp27guitar'].pause && !!docs['skills/p10_greet'], '…and every save is tidy: no line for a service they don’t serve at, no ended break; a new record is named by the person and the position');
  // The day goes with every "are you away?": a break that ends before the last day asked about leaves nobody out
  const who = await s.page.evaluate(() => { const end = Object.values(Store.get('skills', 'kp25read').pause)[0]; ['tea', 'greet'].forEach(p => { const k = JSON.parse(JSON.stringify(Store.get('skills', 'kp25' + p))); k.pause = { '*': end }; Store.put('skills', k); });
    return [Store.awayAskWho('', end).includes('p25'), Store.awayAskWho('', '2099-01-01').includes('p25'), Store.awayAskWho('').includes('p25')]; });
  check(who.join() === 'false,true,false', 'days away: someone on a break to a date is asked about a roster that goes on after it');
  await finish(s);

  /* ---------- 3. draft places that no longer match ---------- */
  const place = (id, personId, positionId, serviceId, o) => ({ ['assignments/' + id]: Object.assign({ personId, positionId, serviceId, status: 'pending', source: 'auto', state: 'draft', periodId: '2031-01', teamId: 'word', createdAt: '2026-12-01 09:00', updatedAt: '2026-12-01 09:00' }, o) });
  const stage = () => {
    const d = tidy(seedDocs());
    Object.keys(d).filter(k => k.startsWith('serveOffers/')).forEach(k => delete d[k]); delete d['assignments/kTim'];
    Object.assign(d, { 'rosterConfig/main': { draftsOn: true }, 'rosterPeriods/2031-01': { state: 'draft', teams: {} },
      'services/jA': { date: '2031-01-05', time: '10:00', slot: '10:00', name: 'Morning service' }, 'services/jB': { date: '2031-01-05', time: '17:00', slot: '17:00', name: 'Evening service' }, 'services/jC': { date: '2031-01-12', time: '10:00', slot: '10:00', name: 'Morning service' } },
    // Johan (p23) stopped praying: one draft by auto-fill, one by hand, one he has answered, one published
    place('a1', 'p23', 'prayer', 'jA'), place('a2', 'p23', 'prayer', 'jB', { source: 'manual' }), place('a3', 'p23', 'prayer', 'jC', { status: 'accepted' }), place('a4', 'p23', 'prayer', 'jC', { state: 'published' }),
    // Ruth (p27) reads at 10am only: auto-fill had her at 5pm; the office put her there by hand, on purpose, before and after her record changed
    place('b1', 'p27', 'read', 'jB'), place('b2', 'p27', 'read', 'jB', { source: 'manual', createdAt: '2027-02-01 09:00' }), place('b3', 'p27', 'read', 'jB', { source: 'manual', createdAt: '2026-10-01 09:00' }),
    // Elsa (p24) is taking a break from tea: one by auto-fill in an emergency fill, one published
    place('c1', 'p24', 'tea', 'jA', { source: 'emergency', teamId: 'hosp' }), place('c2', 'p24', 'tea', 'jC', { state: 'published', teamId: 'hosp' }),
    // Kavi (p20) still reads there
    place('d1', 'p20', 'read', 'jA'));
    delete d['skills/kp23prayer']; d['skills/kp27read'].updatedAt = '2027-01-01 09:00';
    return d;
  };
  const drafts = async s => Object.keys(await s.docsNow()).filter(k => /^assignments\/[abcd]\d$/.test(k)).map(k => k.slice(12)).sort().join();
  const ALL = 'a1,a2,a3,a4,b1,b2,b3,c1,c2,d1', LEFT = 'a3,a4,b2,b3,c2,d1';
  // Not from this device's own copy: while any of the three lists hasn't been answered by the database itself, nothing is cleared or said
  const unsure = async (s, re) => { await s.page.addInitScript(x => { window.__fake.fromCache = new RegExp(x); }, re); await s.page.reload(); await s.page.waitForSelector('.app', { timeout: 8000 }); await sleep(s, 1700); await s.settle(); };
  for (const list of ['skills', 'services', 'assignments']) {
    s = await session('sipho.dlamini@example.com', stage()); await unsure(s, '^' + list + '$');   // the first opening is on the same made-up database, put back by the reload
    check(await drafts(s) === ALL && !(await s.page.evaluate(() => Store.unmatched())).length && await call(s, 'clearDrafts') === 0, 'a list that is only this device’s copy so far (' + list + ') clears nothing, and nothing is said');
    if (list === 'assignments') {
      await s.page.evaluate(() => window.__fake.confirm()); await sleep(s, 1800); await s.settle();
      check(await drafts(s) === LEFT, '…once the database has confirmed it, with nothing changed, the clearing goes on');
    }
    await s.close();
  }
  s = await session('sipho.dlamini@example.com', stage()); await sleep(s, 1700); await s.settle(); docs = await s.docsNow();
  check(!docs['assignments/a1'] && !docs['assignments/a2'], 'stopped: drafts nobody has answered are cleared, also one put there by hand');
  check(!!docs['assignments/a3'] && !!docs['assignments/a4'], '…one he has answered, and a published one, stay');
  check(!docs['assignments/b1'] && !docs['assignments/c1'], 'a service dropped, or a break: what auto-fill (or an emergency fill) put there is cleared');
  check(!!docs['assignments/b2'] && !!docs['assignments/b3'] && !!docs['assignments/c2'] && !!docs['assignments/d1'], '…a place put there by hand stays while the person still has a record for that position, and so does every place that matches');
  check(!!docs['goneStaff/assignments~a1'] && !!docs['goneStaff/assignments~c1'], '…each with its note for other phones');
  const gets = await s.page.evaluate(() => window.__fake.serverGets), read = Object.keys(gets).filter(k => /^(skills|assignments)\//.test(k)).sort();
  check(read.join() === 'assignments/a1,assignments/a2,assignments/b1,assignments/c1,skills/kp24tea,skills/kp27read,skills/p23_prayer' && read.every(k => gets[k] === 1), 'reads: one for each person’s record and one for each place cleared, once (' + read.length + ')');
  const lines = await s.page.evaluate(() => Store.unmatchedNotes().map(m => m.body));
  check(lines.some(x => x === 'Johan van der Merwe no longer serves as Prayer · 2 draft places cleared · 1 published place stays until they say they can’t make it · 1 draft place to look at'), 'what the office is told about someone whose record went, when nothing says who decided it (an older version): words that are true either way' + (lines.length ? '' : ' (nothing)'));
  check(lines.some(x => x === 'Ruth Daniels no longer serves as Reading at 5pm · 1 draft place cleared · 1 draft place to look at'), '…about a service dropped: the place put there by hand is listed only if her record changed after it was made');
  check(lines.some(x => x === 'Elsa van der Merwe is taking a break from Tea & coffee · 1 draft place cleared · 1 published place stays until they say they can’t make it') && lines.length === 3, '…and about a break; nobody else is named' + (lines.length === 3 ? '' : ': ' + lines.join(' | ')));
  await s.go('home'); await sleep(s, 200);
  check((await s.text()).includes('Johan van der Merwe no longer serves as Prayer'), 'the line is in Home’s To do');
  await s.go('messages'); await sleep(s, 200);
  check((await s.page.textContent('main')).includes('Places that no longer match'), '…and in Messages');
  check(!Object.keys(docs).some(k => k.startsWith('messages/') && docs[k].about === 'unmatched'), '…worked out on the phone: nothing is written for it');
  const kept = await s.page.evaluate(() => { const k = Object.keys(localStorage).filter(x => x.startsWith('church_hub_cleared:'))[0]; return [k, localStorage.getItem(k)]; });
  check(/^church_hub_cleared:demo-church-hub:/.test(kept[0] || '') && !/Johan|Ruth|Elsa/.test(kept[1]) && JSON.parse(kept[1]).length === 3, 'how many were cleared is kept on this device, under the church’s own name: ids and counts, no names');
  const later = await s.page.evaluate(k => { const l = JSON.parse(localStorage.getItem(k)); l.forEach(x => { x.at -= 15 * 864e5; }); localStorage.setItem(k, JSON.stringify(l)); return Store.unmatched().map(x => x.cleared).join(); }, kept[0]);
  check(/^0(,0)*$/.test(later), '…for 14 days');
  await s.page.evaluate(() => { const m = Store.unmatchedNotes()[0]; Store.remove('messages', m.id); window.__was = m.id; });
  check(await s.page.evaluate(() => !Store.unmatchedNotes().some(m => m.id === window.__was)), 'deleted in Messages, a line goes from Home too');
  await finish(s);
  // Another phone in the office: only the published places that stay (and what to look at)
  s = await session('linda.pillay@example.com', docs); await sleep(s, 1700); await s.settle();
  const other = await s.page.evaluate(() => Store.unmatched().map(x => [x.personId, x.cleared, x.stay, x.look].join(':')).sort().join());
  check(other === 'p23:0:1:1,p24:0:1:0,p27:0:0:1' && await drafts(s) === LEFT, 'another office phone doesn’t know how many were cleared; it shows what stays (' + other + ')');
  // View as, and offline: nothing
  await s.page.evaluate(() => { Store.__n = Store.unmatched().length; }); await s.page.context().setOffline(true); await sleep(s, 60);
  check(!(await s.page.evaluate(() => Store.unmatched())).length && await call(s, 'clearDrafts') === 0, 'offline: nothing is judged');
  await s.page.context().setOffline(false); await sleep(s, 60); await s.close();
  // Changed in the database a moment ago, and not yet on this phone: a place published, someone added back
  const twist = stage(); s = await session('sipho.dlamini@example.com', twist);
  await s.page.evaluate(() => { const d = window.__fake.docs; d['assignments/a1'].state = 'published'; d['skills/kp24tea'] = { personId: 'p24', positionId: 'tea', frequency: 'monthly', times: [] }; });
  await sleep(s, 1700); await s.settle(); docs = await s.docsNow();
  check(!!docs['assignments/a1'] && docs['assignments/a1'].state === 'published' && !docs['assignments/a2'], 'published by someone else a moment ago: the database is asked first, and it stays');
  check(!!docs['assignments/c1'], 'back from the break a moment ago: the place stays');
  await finish(s);
  // An Administrator looking as another role clears nothing
  s = await session('linda.pillay@example.com', stage()); await s.page.evaluate(() => { Store.preview('rosters'); }); await sleep(s, 2000); await s.settle();
  check(await s.page.evaluate(() => !!Store.preview()) && await drafts(s) === ALL && !(await s.page.evaluate(() => Store.unmatched())).length && await call(s, 'clearDrafts') === 0, 'View as another role: nothing is cleared or said');
  await s.close();

  /* ---------- 4. someone stopped: the church office is always told (step 11b) ---------- */
  const said = s => s.page.evaluate(() => Store.unmatchedNotes().map(m => m.body).filter(x => x.startsWith('Tim ')).sort());
  const inMessages = s => s.page.evaluate(() => Store.list('messages').filter(m => m.about === 'stopped' || m.about === 'unmatched').map(m => m.title + ': ' + m.body).filter(x => x.includes('Tim ')));
  const stopsIn = docs => Object.keys(docs).filter(k => k.startsWith('serveOffers/stopped'));
  const before = tidy(seedDocs());
  Object.keys(before).filter(k => k.startsWith('serveOffers/') || (k.startsWith('assignments/') && before[k].personId === 'p14')).forEach(k => delete before[k]);
  Object.assign(before, { 'rosterConfig/main': { draftsOn: true }, 'rosterPeriods/2031-01': { state: 'draft', teams: {} },
    'services/jA': { date: '2031-01-05', time: '10:00', slot: '10:00', name: 'Morning service' }, 'services/jC': { date: '2031-01-12', time: '10:00', slot: '10:00', name: 'Morning service' } },
  { 'skills/kp14prayer': { personId: 'p14', positionId: 'prayer', frequency: 'monthly', times: [], createdAt: '2026-01-01 09:00' }, 'skills/kp14guitar': { personId: 'p14', positionId: 'guitar', frequency: 'monthly', times: [], createdAt: '2026-01-01 09:00' } },
  place('e1', 'p14', 'prayer', 'jA'), place('e2', 'p14', 'prayer', 'jC', { state: 'published' }));
  const SOUND = 'Tim Jacobs stopped serving as Sound desk.'.replace('Sound desk', before['positions/sound'].name), PRAYER = 'Tim Jacobs stopped serving as Prayer';
  // The volunteer: no places in Sound, a draft and a published one in Prayer
  s = await session('tim.jacobs@example.com', JSON.parse(j(before)));
  await s.go('me/serve'); await s.page.click('[data-act="me:change"][data-p="sound"]'); await s.page.click('#modal [data-act="me:stop"]');
  check((await s.page.textContent('#modal')).includes('The church office is told.'), 'Stop serving here says that the church office is told, also with no places coming up');
  await s.page.click('#modal [data-act="me:stopgo"]'); await s.settle(); await call(s, 'stopServing', 'prayer'); await s.settle(); docs = await s.docsNow();
  const rec = stopsIn(docs).map(k => docs[k]).find(o => o.positionId === 'sound'), wrote = (await s.page.evaluate(() => window.__fake.writes)).filter(w => w.some(p => /serveOffers\/stopped/.test(p)));
  check(stopsIn(docs).length === 2 && Object.keys(rec).sort().join() === 'createdAt,kind,personId,positionId,status,updatedAt' && rec.personId === 'p14', 'a stop leaves a record: who, which position, when – no name and no reason');
  check(wrote.length === 2 && wrote.every(w => w.length === 3 && w.some(p => /^delete skills\//.test(p)) && w.some(p => /goneStaff\/skills~/.test(p))), '…in the one write that deletes their own record, so neither is there without the other' + (wrote.length === 2 ? '' : ' ' + j(wrote)));
  await s.go('home'); await s.go('me/serve');
  check(!(await said(s)).length && !(await inMessages(s)).length && !(await s.page.$('.my-pos[data-pos="sound"]')) && !(await s.page.$('[data-act="me:withdraw"]')), 'the volunteer gets no line, and sees no request of it');
  await finish(s);
  const after = JSON.parse(j(docs));

  // The church office, on a phone that opens for the first time. Guitar was taken off by the office, on another phone: the same deletion note, no record of a stop
  const taken = JSON.parse(j(after)); delete taken['skills/kp14guitar']; taken['goneStaff/skills~kp14guitar'] = { c: 'skills', id: 'kp14guitar', _at: { seconds: Math.round(Date.now() / 1000) } };
  s = await session('sipho.dlamini@example.com', taken); await sleep(s, 1700); await s.settle();
  let now4 = await said(s);
  check(now4.length === 2 && now4.includes(SOUND) && now4.includes(PRAYER + ' · 1 draft place cleared · 1 published place stays until they say they can’t make it'), 'the office: one line about someone with no places, and one with the counts about someone with places – never two; none about someone the office took off' + (now4.length === 2 ? '' : ': ' + now4.join(' | ')));
  const mail = await inMessages(s);
  check(mail.length === 2 && mail.includes('Someone stopped serving: ' + SOUND) && mail.some(x => x.startsWith('Places that no longer match: ' + PRAYER)), '…the same two in Messages');
  await s.go('home'); await sleep(s, 200); check((await s.text()).includes(SOUND), '…and in Home’s To do');
  await s.go('rosters'); await sleep(s, 200); check(!(await s.text()).includes(SOUND), 'the Roster tab’s summary keeps to places: nothing there about someone with none');
  await s.go('rosters/teams'); await sleep(s, 200); check(!(await s.page.$('[data-act="rosters:offeryes"]')), 'a stop is not a request: nothing to answer under People and positions');
  // Deleted in Messages: away, also when the published place goes later
  await s.page.evaluate(() => Store.unmatchedNotes().filter(m => m.body.startsWith('Tim ')).forEach(m => Store.remove('messages', m.id))); const gone0 = !(await said(s)).length;
  await s.page.evaluate(() => { Store.remove('assignments', 'e2'); Object.keys(localStorage).filter(k => k.startsWith('church_hub_cleared:')).forEach(k => localStorage.removeItem(k)); }); await s.settle();
  check(gone0 && !(await said(s)).length && (await s.page.evaluate(() => Store.unmatched().filter(x => x.personId === 'p14').length)) === 2, 'lines deleted in Messages stay away, also when their places have gone meanwhile');
  await finish(s);

  // Put back by the office, then taken off by the office: the old stop says nothing about that
  s = await session('sipho.dlamini@example.com', JSON.parse(j(after))); await sleep(s, 1700); await s.settle();
  await call(s, 'addServing', 'sound', ['p14'], {}); await s.settle(); docs = await s.docsNow();
  check(!(await said(s)).includes(SOUND) && stopsIn(docs).length === 1, 'serving there again: the line goes, and the record of the stop with it');
  await s.page.evaluate(() => Store.remove('skills', 'p14_sound', 'Removed from a team')); await s.settle();
  check(!(await said(s)).includes(SOUND), '…and when the office takes them off, there is no line');
  await finish(s);

  // Back on it by a department leader's yes: the leader's phone may not delete the record of the stop, so it is still in the database (the Architect's read, 24 Dec 2026)
  const ledYes = JSON.parse(j(after)), soundStop = stopsIn(ledYes).find(k => ledYes[k].positionId === 'sound'), minsAgo = n => new Date(Date.now() - n * 60000).toISOString().slice(0, 16).replace('T', ' ');
  ledYes[soundStop].createdAt = ledYes[soundStop].updatedAt = minsAgo(30);
  ledYes['skills/p14_sound'] = { personId: 'p14', positionId: 'sound', frequency: 'monthly', times: [], createdAt: minsAgo(10), updatedAt: minsAgo(10) };
  s = await session('sipho.dlamini@example.com', ledYes); await sleep(s, 1700); await s.settle();
  check(!(await said(s)).includes(SOUND) && await s.page.evaluate(() => Store.list('serveStops').length === 2), 'serving there again by a leader’s yes, the record of the stop still there: no line');
  await s.page.evaluate(() => Store.remove('skills', 'p14_sound', 'Removed from a team')); await s.settle(); await sleep(s, 300); docs = await s.docsNow();
  check(!(await said(s)).includes(SOUND) && !docs[soundStop], '…and when the office then takes them off: no line, and the earlier stop goes with it');
  await finish(s);

  // Marked as left since
  const went = JSON.parse(j(after)); went['people/p14'].active = false; ['e1', 'e2'].forEach(k => delete went['assignments/' + k]);
  s = await session('linda.pillay@example.com', went); await sleep(s, 1700); await s.settle();
  check(!(await said(s)).length && (await s.page.evaluate(() => Store.list('serveStops').length)) === 2, 'marked as left: no line'); await finish(s);

  // Any other save of their record drops it too (Store.put; the Architect's read of step 11b, L3)
  s = await session('sipho.dlamini@example.com', JSON.parse(j(after))); await sleep(s, 1700); await s.settle();
  await s.page.evaluate(() => { Store.put('skills', { personId: 'p14', positionId: 'sound', frequency: 'monthly', times: [] }); }); await s.settle(); docs = await s.docsNow();
  check(!!docs['skills/p14_sound'] && !docs[soundStop] && stopsIn(docs).length === 1 && !(await said(s)).includes(SOUND), 'their record saved by any screen (Store.put): the record of the stop goes, and only that one'); await finish(s);

  // They join again themselves, where anyone may join
  const open4 = JSON.parse(j(after)); open4['positions/sound'].signup = 'open';
  s = await session('tim.jacobs@example.com', open4); await call(s, 'joinServing', 'sound', {}); await s.settle(); docs = await s.docsNow();
  check(!!docs['skills/p14_sound'] && stopsIn(docs).length === 1 && docs[stopsIn(docs)[0]].positionId === 'prayer', 'joining again takes the record of the stop away'); await finish(s);

  // 30 days: the line goes, and the office's app deletes the record – but not while a place of theirs still shows in the line
  const daysAgo = n => { const d = JSON.parse(j(after)), at = new Date(Date.now() - n * 864e5).toISOString().slice(0, 16).replace('T', ' '); stopsIn(d).forEach(k => { d[k].createdAt = d[k].updatedAt = at; }); return d; };
  s = await session('sipho.dlamini@example.com', daysAgo(29)); await sleep(s, 1700); await s.settle();
  check((await said(s)).includes(SOUND) && stopsIn(await s.docsNow()).length === 2, 'a stop from 29 days ago still shows'); await finish(s);
  const old4 = JSON.parse(j(after)), ago = new Date(Date.now() - 31 * 864e5).toISOString().slice(0, 16).replace('T', ' ');
  stopsIn(old4).forEach(k => { old4[k].createdAt = old4[k].updatedAt = ago; });
  s = await session('sipho.dlamini@example.com', old4); await sleep(s, 1700); await s.settle(); docs = await s.docsNow(); now4 = await said(s);
  check(now4.length === 1 && now4[0].startsWith(PRAYER) && stopsIn(docs).length === 1 && docs[stopsIn(docs)[0]].positionId === 'prayer', 'after 31 days the line about someone with no places goes by itself, with the record; the one with a published place stays');
  await finish(s);

  // An Administrator's phone that was closed when it happened, and opens later from its own copy ("only what changed")
  s = await session('linda.pillay@example.com', JSON.parse(j(before))); await s.page.evaluate(() => { window.__fake.clock = -3600e3; }); await s.settle();
  await s.page.evaluate(() => Store.live.stampOld()); await s.page.waitForFunction(() => Object.keys(window.__fake.docs).filter(k => /^(people|details|families|skills)\/[^/]+$/.test(k)).every(k => window.__fake.docs[k]._at), null, { timeout: 20000 });
  await s.settle(); const first = await said(s); await s.page.evaluate(() => { Store.preview('member'); }); await sleep(s, 400); await s.settle();
  await s.page.evaluate(([id, o]) => { const F = window.__fake; F.clock = 0; F.freezeCache(); const at = { seconds: Date.now() / 1000 };
    ['kp14sound', 'kp14guitar'].forEach(k => { delete F.docs['skills/' + k]; F.docs['goneStaff/skills~' + k] = { c: 'skills', id: k, _at: at }; }); F.docs[id] = o; }, [Object.keys(after).find(k => stopsIn(after).includes(k) && after[k].positionId === 'sound'), rec]);
  await s.page.evaluate(() => { Store.preview('admin'); }); await sleep(s, 1700); await s.settle(); now4 = await said(s);
  check(!first.length && now4.join() === SOUND && await s.page.evaluate(() => (Store.stats().reads.changedOnly || []).includes('skills') && !Store.get('skills', 'kp14guitar')), 'an office phone that opens later, from its own copy: the line about the stop, and none about someone the office took off' + (now4.length === 1 ? '' : ': ' + now4.join(' | ')));
  await finish(s);

  /* ---------- 5. taken off by the church office, beside someone who stopped (step 13f) ---------- */
  // Tim stopped in Prayer by himself; the office takes Johan off Prayer on his page (Edit volunteering), who has a draft and a published place, and off Tea, where he has none
  const off5 = JSON.parse(j(after));
  Object.keys(off5).filter(k => k.startsWith('assignments/') && off5[k].personId === 'p23').forEach(k => delete off5[k]);
  Object.keys(off5).filter(k => k.startsWith('skills/') && off5[k].personId === 'p23').forEach(k => delete off5[k]);
  Object.assign(off5, { 'skills/kp23prayer': { personId: 'p23', positionId: 'prayer', frequency: 'monthly', times: [], createdAt: '2026-01-01 09:00' }, 'skills/kp23tea': { personId: 'p23', positionId: 'tea', frequency: 'monthly', times: [], createdAt: '2026-01-01 09:00' } },
    place('f1', 'p23', 'prayer', 'jA'), place('f2', 'p23', 'prayer', 'jC', { state: 'published' }));
  const johan = s => s.page.evaluate(() => Store.unmatchedNotes().map(m => m.body).filter(x => x.startsWith('Johan ')).sort());
  s = await session('linda.pillay@example.com', JSON.parse(j(off5))); await sleep(s, 1700); await s.settle();
  await s.go('people/p/p23'); await s.page.evaluate(() => { const b = document.createElement('button'); b.dataset.act = 'people:volunteer'; b.dataset.id = 'p23'; document.querySelector('main').appendChild(b); b.click(); });
  for (const p of ['prayer', 'tea']) { await s.page.click('#modal .vol-row[data-p="' + p + '"] [data-act="people:voloff"]'); await s.page.click('#modal [data-act="people:voloffgo"]'); await s.settle(); }
  await sleep(s, 1700); await s.settle(); docs = await s.docsNow();
  const offRec = stopsIn(docs).filter(k => docs[k].personId === 'p23'), offWrite = (await s.page.evaluate(() => window.__fake.writes)).filter(w => w.some(p => /serveOffers\/stopped/.test(p)));
  check(!docs['skills/kp23prayer'] && !docs['skills/kp23tea'] && offRec.length === 1 && docs[offRec[0]].positionId === 'prayer' && docs[offRec[0]].byOffice === true && Object.keys(docs[offRec[0]]).sort().join() === 'byOffice,createdAt,kind,personId,positionId,status,updatedAt', 'taken off by the office: a record that it was the office, only where they still have coming places – no reason, and not who did it');
  check(offWrite.length === 1 && offWrite[0].some(p => /^delete skills\/kp23prayer/.test(p)), '…in the one write that takes them off');
  let johanSays = await johan(s);
  check(johanSays.join() === 'Johan van der Merwe was taken off Prayer · 1 draft place cleared · 1 published place stays until they say they can’t make it', 'the line says “was taken off”, with the same counts; nothing about the position with no places (' + johanSays.join(' | ') + ')');
  check((await said(s)).some(x => x.startsWith(PRAYER)), '…and beside it, someone who stopped by himself still “stopped serving”');
  await finish(s);
  const took = JSON.parse(j(docs));
  // Another office phone, closed at the time
  s = await session('sipho.dlamini@example.com', JSON.parse(j(took))); await sleep(s, 1700); await s.settle(); johanSays = await johan(s); now4 = await said(s);
  check(johanSays.join() === 'Johan van der Merwe was taken off Prayer · 1 published place stays until they say they can’t make it' && now4.some(x => x.startsWith(PRAYER)) && now4.includes(SOUND), 'an office phone that opens later tells the two apart as well (' + johanSays.concat(now4).join(' | ') + ')');
  await s.page.evaluate(() => { Store.remove('assignments', 'f2'); }); await s.settle();
  check(!(await johan(s)).length, '…and when his places are gone, so is the line: the office knows it took him off');
  await finish(s);
  // An older version on the office’s phone, or on the volunteer’s: no record, and no guess
  const older = JSON.parse(j(took)); delete older[offRec[0]]; Object.keys(older).filter(k => stopsIn(older).includes(k) && older[k].positionId === 'prayer').forEach(k => delete older[k]);
  s = await session('sipho.dlamini@example.com', older); await sleep(s, 1700); await s.settle(); johanSays = await johan(s); now4 = await said(s);
  check(johanSays.join().startsWith('Johan van der Merwe no longer serves as Prayer · ') && now4.some(x => x.startsWith('Tim Jacobs no longer serves as Prayer · ')), 'no record either way (an older version): “no longer serves as”, for both (' + johanSays.concat(now4).join(' | ') + ')');
  await finish(s);
  // Back on it by a department leader's yes, who can't delete the record: the office's app does, so it says nothing about the next time
  const back5 = JSON.parse(j(took)); back5['skills/p23_prayer'] = { personId: 'p23', positionId: 'prayer', frequency: 'monthly', times: [], createdAt: '2099-01-01 09:00' };
  s = await session('sipho.dlamini@example.com', back5); await sleep(s, 1700); await s.settle(); docs = await s.docsNow();
  check(!docs[offRec[0]] && stopsIn(docs).length === 2 && !(await johan(s)).length, 'serving there again: the record that the office took him off goes'); await finish(s);
  // Johan’s own phone gets no line and no request
  took['roles/johan5@example.com'] = { role: 'member', personId: 'p23' };
  s = await session('johan5@example.com', took); await s.go('me/serve');
  check(!(await johan(s)).length && !(await s.page.$('[data-act="me:withdraw"]')) && !(await s.page.evaluate(() => Store.list('serveOffers').length)), 'his own phone shows no request and no line'); await finish(s);

  // A department's leader is told nothing new, and doesn't have the record
  const led = JSON.parse(j(before)); led['teams/tech'] = Object.assign({}, led['teams/tech'], { leaderIds: ['p14'], rosteredBy: 'leaders' }); led['rosterConfig/leaders'] = { by: { tech: 'p14' } };
  led['teamPools/tech'] = { people: [], skills: [], away: [], groups: [] }; delete led['skills/kp08sound']; led['serveOffers/stopped8'] = Object.assign({}, rec, { personId: 'p08' });
  s = await session('tim.jacobs@example.com', led); await sleep(s, 600); await s.settle();
  check(!(await s.page.evaluate(() => Store.unmatchedNotes().length + Store.list('messages').filter(m => m.about === 'stopped' || m.about === 'unmatched').length)) && await s.page.evaluate(() => Store.list('teamPools').some(x => x.id === 'tech') && !Store.list('serveStops').length), 'a leader of the department gets no line'); await finish(s);

  /* ---------- 5. a day away on a day already on the published roster (13c, away-already-rostered) ---------- */
  const sunday = from => { const d = new Date(Date.now() + from * 864e5); while (d.getDay() !== 0) d.setDate(d.getDate() + 1); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); };
  const D = sunday(3), D2 = sunday(11), D3 = sunday(18);   // two requests; a draft only; nothing
  const rostered = () => {
    const d = tidy(seedDocs());
    Object.keys(d).filter(k => k.startsWith('assignments/')).forEach(k => { d[k].state = 'published'; if (d[k].personId === 'p14') delete d[k]; });
    Object.assign(d, { 'rosterConfig/main': { draftsOn: true },
      'services/aw1': { date: D, time: '10:00', slot: '10:00', name: 'Morning service' }, 'services/aw2': { date: D, time: '17:00', slot: '17:00', name: 'Evening service' },
      'services/aw3': { date: D2, time: '10:00', slot: '10:00', name: 'Morning service' }, 'services/aw4': { date: D3, time: '10:00', slot: '10:00', name: 'Morning service' } });
    const on = (id, serviceId, state) => { d['assignments/' + id] = { personId: 'p14', positionId: 'door', serviceId, status: 'pending', source: 'manual', state, teamId: 'welcome', periodId: d['services/' + serviceId].date.slice(0, 7) }; };
    on('aw10', 'aw1', 'published'); on('aw17', 'aw2', 'published'); on('awDraft', 'aw3', 'draft');
    d['rosterPeriods/' + D2.slice(0, 7)] = { state: 'draft', teams: {} };
    return d;
  };
  const addAway = async (s, day) => { await s.go('home'); await s.go('me/serve'); await s.page.click('#main [data-act="rosters:addaway"] >> nth=0'); await s.page.check('#modal .aw-d[value="' + day + '"]'); await s.page.click('#modal [data-act="rosters:saveaway"]'); await s.settle(); };
  const tagged = s => s.page.$$eval('#modal .aw-day', els => els.filter(e => { const t = e.querySelector('.tag.warn'); return t && !t.hidden && t.textContent === 'on the roster'; }).map(e => e.querySelector('input').value));
  const modal = s => s.page.evaluate(() => document.getElementById('modal').textContent);

  s = await session('tim.jacobs@example.com', rostered());
  await s.go('me/serve'); await s.page.click('#main [data-act="rosters:addaway"] >> nth=0');
  check(j(await tagged(s)) === j([D]), 'Add days away marks the day they are already rostered on, and not a day with only a draft place');
  await s.page.click('#modal [data-act="hub:close"] >> nth=0');
  await addAway(s, D2);
  check(!(await modal(s)) && (await toast(s)).includes('1 away date saved – you won’t be asked on those days'), 'a day with only a draft place: the plain toast, and nothing about the draft');
  await addAway(s, D);
  let win = await modal(s);
  check(win.includes('You are already on the roster on one of these days') && win.includes('Days away stop new requests. These ones stay until you answer.') && win.includes('I’ll still come') && !win.includes('away date saved'), 'a day already on the published roster: a window says so');
  const rows = await s.page.$$eval('#modal .aw-on .item', els => els.map(e => e.textContent));
  check(rows.length === 2 && /Door/.test(rows[0]) && /10:00 · Morning service/.test(rows[0]) && /17:00 · Evening service/.test(rows[1]) && !!(await s.page.$('#modal [data-act="rosters:reply"][data-id="aw10"]')), '…one line for each position, with its date, time and service, and I can’t make it');
  docs = await s.docsNow();
  check(docs['assignments/aw10'].status === 'pending' && docs['assignments/aw17'].status === 'pending', '…and nothing is taken off by itself');
  await s.page.click('#modal [data-act="rosters:reply"][data-id="aw10"]');
  check((await modal(s)).includes('Can’t make it?'), '…I can’t make it opens the Can’t make it? window for that one');
  await s.page.click('#modal [data-act="rosters:declinego"], #modal [data-act="rosters:asknext"]'); await s.settle(); docs = await s.docsNow();
  check(docs['assignments/aw10'].status === 'declined' && docs['assignments/aw17'].status === 'pending' && Object.values(docs).some(m => m.roster === 'declined' && (m.turns || []).includes('aw10')), '…Send declines it the usual way, and the leader and the office hear');
  check(await s.page.locator('#modal .aw-on .item').count() === 1 && !!(await s.page.$('#modal [data-act="rosters:reply"][data-id="aw17"]')), '…then the window comes back with the one still to answer');
  await s.page.click('#modal .dlg-foot [data-act="hub:close"]'); await s.settle(); docs = await s.docsNow();
  check(!(await modal(s)) && docs['assignments/aw17'].status === 'pending', '“I’ll still come” closes it and the place stays');
  await s.go('me/serve'); await s.page.click('#main [data-act="rosters:reply"][data-id="aw17"][data-s="declined"] >> nth=0');
  await s.page.click('#modal [data-act="rosters:declinego"], #modal [data-act="rosters:asknext"]'); await s.settle();
  check(!(await modal(s)), 'I can’t make it from the page itself does not bring that window back');
  await finish(s);

  // The church office: the Please check line names the date and the time; the tag follows the person chosen
  const off = rostered(); delete off['assignments/awDraft']; delete off['rosterPeriods/' + D2.slice(0, 7)]; off['blockouts/awB'] = { personId: 'p14', from: D, to: D, reason: 'Away' };
  s = await session('linda.pillay@example.com', off);
  await s.go('rosters'); await s.page.waitForSelector('.ro-check');
  const said5 = (await s.page.$$eval('.ro-check li', els => els.map(e => e.textContent))).filter(t => /Tim Jacobs is away/.test(t));
  const when = await s.page.evaluate(d => Hub.fmt(d), D);
  check(said5.length === 2 && said5[0].startsWith(when + ', 10:00: ') && said5[1].startsWith(when + ', 17:00: '), 'Please check names the date and the time, so two services on a day are two lines: ' + j(said5));
  await s.go('rosters/away'); await s.page.click('#main [data-act="rosters:addaway"] >> nth=0');
  await s.page.selectOption('#aw-p', 'p14');
  const forTim = await tagged(s);
  await s.page.selectOption('#aw-p', 'p19');
  check(j(forTim) === j([D]) && !(await tagged(s)).includes(D), 'the office’s “on the roster” mark follows the person chosen');
  await s.page.selectOption('#aw-p', 'p14'); await s.page.check('#modal .aw-d[value="' + D3 + '"]'); await s.page.click('#modal [data-act="rosters:saveaway"]'); await s.settle();
  check(!(await modal(s)) && (await toast(s)).includes('1 away date saved – they won’t be asked on those days'), 'for someone else the toast says “they”');
  await finish(s);

  /* ---------- 5. taking back a Yes ---------- */
  console.log('Someone who said Yes takes it back:');
  {
  const CANT = 'I can’t make it', TIM = 'tim.jacobs@example.com', CLARE = 'clare.jacobs@example.com';
  /** One department (Welcome, led by Clare), one Sunday far ahead: Tim said Yes to the door. mode: what happens when someone can't make it. */
  const yes = (mode, more) => {
    const d = tidy(seedDocs());
    Object.keys(d).filter(k => /^(assignments|serveSwaps)\//.test(k)).forEach(k => { delete d[k]; });
    Object.assign(d, { 'rosterConfig/main': { draftsOn: true }, 'rosterPeriods/2031-03': { state: 'published', teams: {} }, 'rosterConfig/leaders': { by: { welcome: 'p15' } }, 'teamPools/welcome': { people: [], skills: [], away: [], groups: [] },
      'services/svT': { date: '2031-03-02', time: '09:30', name: 'Morning service' }, 'standIns/tb': { ids: ['p19', 'p20', 'p10'], names: ['Sam Peters', 'Kavi Govender', 'Jason Naidoo'], date: '2031-03-02' },
      'assignments/tb': { serviceId: 'svT', positionId: 'door', personId: 'p14', status: 'accepted', state: 'published', source: 'manual', teamId: 'welcome', periodId: '2031-03' } });
    d['teams/welcome'] = Object.assign({}, d['teams/welcome'], { leaderIds: ['p15'], rosteredBy: 'leaders', onDecline: mode });
    if (more) more(d); return d;
  };
  const row = id => '#main .me-turn[data-turn="' + id + '"]', back = id => row(id) + ' button:has-text("' + CANT + '")';
  const rowOf = (s, id) => s.page.evaluate(q => { const r = document.querySelector(q); return r ? { tag: (r.querySelector('.tag') || {}).textContent || '', btns: [...r.querySelectorAll('button')].map(b => b.textContent.trim()), more: (r.querySelector('.turn-more') || {}).textContent || '' } : null; }, row(id));
  const serve = async (email, d, opts) => { const x = await session(email, d, opts); await x.go('me/serve'); await x.page.waitForSelector('#main h1'); await x.settle(); return x; };
  const told5 = (docs, kind) => Object.values(docs).filter(m => m.kind === 'roster' && m.roster === kind);
  const noErr = async (x, what) => { const no = (await x.denied()).filter(y => /assignments|serveSwaps|messages|declineNotes/.test(y)); check(!no.length && !x.errs.length, what + ': the database refuses nothing' + (no.length ? ' (' + no.join('; ') + ')' : '')); };

  // Where the button is, and where it isn't
  s = await serve(TIM, yes('leader', d => {
    const on = (id, sv, more) => { d['assignments/' + id] = Object.assign({}, d['assignments/tb'], { serviceId: sv }, more); };
    d['services/svOff'] = { date: '2031-03-09', time: '09:30', name: 'Morning service', cancelled: true }; on('tbOff', 'svOff');
    d['services/svNo'] = { date: '2031-03-16', time: '09:30', name: 'Morning service' }; on('tbNo', 'svNo', { status: 'declined' });
    d['services/svDraft'] = { date: '2031-04-06', time: '09:30', name: 'Morning service' }; on('tbDraft', 'svDraft', { state: 'draft', periodId: '2031-04', status: 'pending' }); d['rosterPeriods/2031-04'] = { state: 'draft', teams: {} };
  }));
  let r5 = await rowOf(s, 'tb');
  check(r5 && r5.tag === 'Accepted' && j(r5.btns) === j([CANT]), 'a Yes still shows as Accepted, with one button, I can’t make it: ' + j(r5));
  const not = [await rowOf(s, 'tbOff'), await rowOf(s, 'tbNo'), await rowOf(s, 'tbDraft')];
  check(not[0].tag === 'Cancelled' && !not[0].btns.length && not[1].tag === 'You can’t make it' && !not[1].btns.length && !not[2], '…not on a cancelled service, not where they said no, and nothing of a draft: ' + j(not));
  check(await s.page.$eval(back('tb'), b => !b.classList.contains('main') && !b.classList.contains('ok')), '…a quiet button');

  // A department that tells its leader
  await s.page.click(back('tb')); await s.page.waitForSelector('#modal #cv-note');
  check((await modal(s)).includes('Your department leader, Clare Jacobs, will be told and will find someone.') && (await s.docsNow())['assignments/tb'].status === 'accepted', 'the window says who is told; nothing is saved before Send');
  await s.page.click('#modal .dlg-foot [data-act="hub:close"]'); await s.settle();
  check((await rowOf(s, 'tb')).tag === 'Accepted' && (await s.docsNow())['assignments/tb'].status === 'accepted', '…Cancel keeps the Yes');
  await s.page.click(back('tb')); await s.page.fill('#cv-note', 'Made-up reason'); await s.page.click('#modal [data-act="rosters:declinego"]'); await s.settle(); docs = await s.docsNow(); r5 = await rowOf(s, 'tb');
  check(docs['assignments/tb'].status === 'declined' && r5.tag === 'You can’t make it' && !r5.btns.length && (await toast(s)).includes('Thanks for letting us know'), '…Send: the card says You can’t make it');
  check(told5(docs, 'declined').length === 1 && told5(docs, 'declined')[0].to.includes('p15') && !/Made-up/.test(j(told5(docs, 'declined')) + j(docs['assignments/tb'])) && Object.keys(docs).some(k => k.startsWith('declineNotes/') && docs[k].text === 'Made-up reason'), '…the leader and the church office are told once; the reason is only with them');
  const [ics] = await Promise.all([s.page.waitForEvent('download'), s.page.click('[data-act="me:calendar"]')]), ical = require('fs').readFileSync(await ics.path(), 'utf8');
  check(/UID:tb@[\s\S]*?STATUS:CANCELLED/.test(ical.split('END:VEVENT').find(x => x.includes('UID:tb@')) || ''), '…Add to my calendar sends it as cancelled');
  await noErr(s, 'tell my leader'); await finish(s);

  // What the leader sees on the day, and the office on the roster
  s = await session(CLARE, docs, { date: '2031-03-02T06:00:00Z' }); await s.go('rosters/today'); await s.page.waitForSelector('.td-svc');
  const day5 = await s.text(); check(/Tim Jacobs/.test(day5) && /can’t make it|Said no/i.test(day5), 'Serving today shows the leader that he can’t make it'); await finish(s);

  // On the day itself: until the service starts
  s = await serve(TIM, yes('leader'), { date: '2031-03-02T06:00:00Z' }); check(j((await rowOf(s, 'tb')).btns) === j([CANT]), 'on the day, before the service, the button is there'); await finish(s);
  s = await serve(TIM, yes('leader'), { date: '2031-03-02T09:00:00Z' }); r5 = await rowOf(s, 'tb'); check(r5.tag === 'Accepted' && !r5.btns.length, '…and no longer once the service has started'); await finish(s);

  // Ask the next free person; then they can come after all; then they can't again
  s = await serve(TIM, yes('next')); await s.page.click(back('tb')); await s.page.waitForSelector('#modal [data-act="rosters:asknext"]');
  check((await modal(s)).includes('We’ll ask the next free person to take your place, one at a time.'), 'a department that asks the next free person: the window says so');
  await s.page.click('#modal [data-act="rosters:asknext"]'); await s.settle(); docs = await s.docsNow(); r5 = await rowOf(s, 'tb');
  check(docs['assignments/tb'].status === 'declined' && docs['serveSwaps/tb'].toId === 'p19' && r5.tag === 'You can’t make it' && /Sam Peters has until/.test(r5.more) && j(r5.btns) === j(['I can come after all']), '…Sam is asked, and the card says so, with I can come after all');
  await s.page.click(row('tb') + ' [data-act="rosters:chainstop"]'); await s.settle(); docs = await s.docsNow(); r5 = await rowOf(s, 'tb');
  check(docs['assignments/tb'].status === 'accepted' && docs['serveSwaps/tb'].status === 'stopped' && r5.tag === 'Accepted' && j(r5.btns) === j([CANT]), '…which still makes it a Yes again, and it can be taken back again');
  await s.page.click(back('tb')); await s.page.click('#modal [data-act="rosters:asknext"]'); await s.settle(); docs = await s.docsNow();
  check(docs['serveSwaps/tb'].status === 'asked' && docs['serveSwaps/tb'].toId === 'p20' && docs['serveSwaps/tb'].before.includes('p19'), '…a second time the next one is asked, never Sam again');
  await noErr(s, 'ask the next free person'); await finish(s);

  // Everyone in this position
  s = await serve(TIM, yes('team')); await s.page.click(back('tb')); await s.page.waitForSelector('#modal input[name=cv-who]'); await s.page.click('#modal [data-act="rosters:declinego"]'); await s.settle(); docs = await s.docsNow();
  check(docs['serveSwaps/tb'].toIds.join() === 'p19,p20,p10' && /waiting for someone to say yes/.test((await rowOf(s, 'tb')).more), 'a department that asks everyone: everyone else on the list is asked');
  await noErr(s, 'ask everyone'); await finish(s);

  // A place they took over from someone: it is in Coming up like any other, and can be taken back whatever the department's setting is
  for (const mode of ['leader', 'next', 'team']) {
    s = await serve(TIM, yes(mode, d => { d['serveSwaps/tb'] = { fromId: 'p21', fromName: 'Made Up', toId: 'p14', toName: 'Tim Jacobs', toIds: mode === 'team' ? ['p14', 'p19'] : [], nos: [], serviceId: 'svT', positionId: 'door', status: 'taken', turn: Object.assign({}, d['assignments/tb'], { personId: 'p21' }) }; }));
    r5 = await rowOf(s, 'tb'); check(r5 && r5.tag === 'Accepted' && j(r5.btns) === j([CANT]) && !(await s.page.$('#main .swap-card')), 'a place taken over (' + mode + '): once on the page, Accepted, with I can’t make it: ' + j(r5));
    if (!r5) { await finish(s); continue; }
    await s.page.click(back('tb')); await s.page.waitForSelector('#modal #cv-note'); const w = await modal(s);
    check(mode === 'next' ? w.includes('We’ll ask the next free person') : w.includes('Your department leader, Clare Jacobs, will be told and will find someone.') && !w.includes('Ask everyone'), '…the window says only what will happen');
    await s.page.click('#modal .dlg-foot .btn.main'); await s.settle(); docs = await s.docsNow(); r5 = await rowOf(s, 'tb');
    check(docs['assignments/tb'].status === 'declined' && r5.tag === 'You can’t make it' && !/Tim Jacobs/.test(r5.more) && told5(docs, 'declined').length === 1 && !/everyone in this position/.test(told5(docs, 'declined')[0].body), '…Send: the leader is told, and the card never says that he takes his own place');
    await noErr(s, 'a place taken over (' + mode + ')'); await finish(s);
  }

  // …and in the window after Add days away, where the button is the ordinary one (step service-change-tell)
  s = await serve(TIM, yes('team', d => { d['serveSwaps/tb'] = { fromId: 'p21', fromName: 'Made Up', toId: 'p14', toName: 'Tim Jacobs', toIds: ['p14', 'p19'], nos: [], serviceId: 'svT', positionId: 'door', status: 'taken', turn: Object.assign({}, d['assignments/tb'], { personId: 'p21' }) }; }), { date: '2031-02-20T08:00:00Z' });
  await addAway(s, '2031-03-02'); await s.page.waitForSelector('#modal .aw-on');
  await s.page.click('#modal .aw-on [data-s="declined"]'); await s.page.waitForSelector('#modal #cv-note'); const aw = await modal(s);
  check(aw.includes('will be told and will find someone.') && !aw.includes('Ask everyone'), 'the window after Add days away: on a place taken over it doesn’t offer to ask everyone, which the database would refuse');
  await s.page.click('#modal .dlg-foot .btn.main'); await s.settle(); docs = await s.docsNow();
  check(docs['assignments/tb'].status === 'declined' && told5(docs, 'declined').length === 1 && !/everyone in this position/.test(told5(docs, 'declined')[0].body) && !(await s.page.$('#modal .aw-on')), '…and the leader is never told that everyone was asked');
  await noErr(s, 'days away on a place taken over'); await finish(s);

  // Rosters → My serving (a church with Me switched off)
  s = await session(TIM, yes('leader', d => { d['settings/church'].modules = Object.assign({}, d['settings/church'].modules, { me: false }); })); await s.page.setViewportSize({ width: 390, height: 844 });
  await s.go('rosters/mine'); await s.page.waitForSelector('[data-turn="tb"]'); const rm = '[data-turn="tb"]', rmBtns = () => s.page.$$eval(rm + ' button', l => l.map(b => b.textContent.trim()));
  check(/Accepted/.test(await s.page.textContent(rm)) && j(await rmBtns()) === j([CANT]), 'Rosters → My serving: I can’t make it beside a place he said Yes to: ' + j(await rmBtns()));
  check(await s.page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1), '…and it fits a phone');
  if ((await rmBtns()).length) { await s.page.click(rm + ' button'); await s.page.click('#modal [data-act="rosters:declinego"]'); await s.settle(); }
  check((await s.docsNow())['assignments/tb'].status === 'declined' && /Said no/.test(await s.page.textContent(rm)) && !(await rmBtns()).length, '…which works there too'); await finish(s);

  // Nobody could take it, and the church office put him down as coming after all: the leader is told, and the database is asked for nothing it refuses
  s = await serve(TIM, yes('next', d => { d['serveSwaps/tb'] = { mode: 'next', fromId: 'p14', fromName: 'Tim Jacobs', toId: '', toName: '', toIds: [], nos: [], chain: ['p19'], asked: ['p19'], before: [], untilMs: 1, teamId: 'welcome', serviceId: 'svT', positionId: 'door', status: 'needed', turn: Object.assign({}, d['assignments/tb']) }; }));
  await s.page.click(back('tb')); await s.page.waitForSelector('#modal #cv-note'); check((await modal(s)).includes('will be told and will find someone.'), 'a place nobody could take, and he then said Yes to: the window says his leader is told');
  await s.page.click('#modal .dlg-foot .btn.main'); await s.settle(); docs = await s.docsNow(); check(docs['assignments/tb'].status === 'declined' && told5(docs, 'declined').length === 1 && docs['serveSwaps/tb'].status === 'needed', '…and so it happens');
  await noErr(s, 'a place nobody could take'); await finish(s);

  // Someone of the church office who serves: a window too, so one tap by mistake tells nobody; viewing as someone else changes nothing
  s = await serve('linda.pillay@example.com', yes('next', d => { d['assignments/tb'].personId = 'p01'; }));
  await s.page.click(back('tb')); await s.page.waitForSelector('#modal #cv-note');
  check((await modal(s)).includes('Your department leader, Clare Jacobs, will be told and will find someone.') && (await s.docsNow())['assignments/tb'].status === 'accepted', 'the church office’s own Yes: the window first, and nothing saved before Send');
  await s.page.click('#modal .dlg-foot .btn.main'); await s.settle(); docs = await s.docsNow();
  check(docs['assignments/tb'].status === 'declined' && !docs['serveSwaps/tb'] && told5(docs, 'declined').length === 1 && (await rowOf(s, 'tb')).tag === 'You can’t make it', '…then the leader is told, and nobody is asked'); await finish(s);
  s = await serve('linda.pillay@example.com', yes('leader', d => { d['assignments/tb'].personId = 'p01'; }));
  await s.page.click('[data-act="hub:viewaspick"]'); await s.page.click('[data-act="hub:viewas"][data-r="member"]'); await s.page.waitForSelector('.viewas'); await s.go('me/serve'); await s.settle();
  const seen5 = await rowOf(s, 'tb'); if (seen5 && seen5.btns.length) { await s.page.click(back('tb')); await s.page.waitForSelector('#modal .dlg-foot .btn.main'); await s.page.click('#modal .dlg-foot .btn.main'); await s.settle(); } docs = await s.docsNow();
  check(!!seen5 && docs['assignments/tb'].status === 'accepted' && !told5(docs, 'declined').length, 'View as a Church Partner: nothing is saved and nobody is told'); await finish(s);

  // In Messages, beside the schedule it told them about
  s = await session(TIM, yes('leader', d => { d['messages/mTb'] = { kind: 'roster', roster: 'asked', title: 'Can you serve?', body: 'Made up', fromId: 'p01', fromName: 'Linda Pillay', to: ['p14'], turns: ['tb'], readBy: [], createdAt: '2026-12-30 09:00' }; }));
  await s.go('messages'); await s.page.waitForSelector('.msg-turns'); const inMsg = () => s.page.$$eval('.msg-turns .item', e => e.map(x => [(x.querySelector('.tag') || {}).textContent, [...x.querySelectorAll('button')].map(b => b.textContent.trim())]));
  check(j(await inMsg()) === j([['Accepted', [CANT]]]), 'Messages: the card says Accepted, with I can’t make it: ' + j(await inMsg()));
  await s.page.click('.msg-turns button:has-text("' + CANT + '")'); await s.page.click('#modal [data-act="rosters:declinego"]'); await s.settle();
  check((await s.docsNow())['assignments/tb'].status === 'declined' && j(await inMsg()) === j([['Said no', []]]), '…and it works there too'); await finish(s);

  // No signal: the answer waits, as any other
  s = await serve(TIM, yes('leader')); const signal = async on => { if (!on) { await s.settle(); await s.page.waitForLoadState('networkidle'); } await s.page.context().setOffline(!on); await s.page.waitForFunction(o => Store.offline() === o, !on, { timeout: 10000, polling: 50 }); };
  await signal(false);
  await s.page.click(back('tb')); await s.page.click('#modal [data-act="rosters:declinego"]'); await s.page.waitForTimeout(200);
  check((await rowOf(s, 'tb')).tag === 'You can’t make it' && (await s.docsNow())['assignments/tb'].status === 'accepted', 'no signal: the card says You can’t make it, and the answer waits on the phone');
  await signal(true);
  await s.page.waitForFunction(() => window.__fake.docs['assignments/tb'].status === 'declined' && Object.values(window.__fake.docs).some(m => m.kind === 'roster' && m.roster === 'declined'), null, { timeout: 15000 }).catch(() => {}); docs = await s.docsNow();
  check(docs['assignments/tb'].status === 'declined' && told5(docs, 'declined').length === 1, '…and is sent, with the message to the leader, when there is a signal again'); await finish(s);
  }
};
