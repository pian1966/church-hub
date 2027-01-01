/* Church & Trellis – browser test, part: two people swap their dates (step 19, swap-dates-data; docs/architecture/handover/swap-dates-screens-sonnet.md).
 * The Store's part, called as the screens of step 21 will: what is offered, asking, the yes in one write, the no, taking back, the request the app
 * takes back by itself, the church office's change, and what the office's phone works out afterwards. Who may do what in the database is tested in
 * tests/rules-rostering.mjs, the engine in tests/roster.test.js. One part of tests/app.test.js: PARTS=swaps node tests/app.test.js. */
'use strict';
module.exports = async function (ctx) {
  const { check, finish, seedDocs, session } = ctx;
  console.log('Two people swap their dates:');
  const TIM = 'tim.jacobs@example.com', SAM = 'sam.peters@example.com', LINDA = 'linda.pillay@example.com', CLARE = 'clare.jacobs@example.com';
  const keys = (d, start) => Object.keys(d).filter(k => k.startsWith(start)), notes = (d, kind) => keys(d, 'messages/').map(k => d[k]).filter(m => m.roster === kind);
  const wait = async (s, fn, arg) => { for (let i = 0; i < 160; i++) { if (await s.page.evaluate(fn, arg)) return true; await s.page.waitForTimeout(50); } return false; };
  /** Welcome's Door: Tim has 2 March, Sam 16 March, Kavi 6 April; the Welcome department is led by Clare. */
  const church = (more) => {
    const d = seedDocs(); keys(d, 'assignments/').concat(keys(d, 'serveSwaps/'), keys(d, 'messages/'), keys(d, 'blockouts/')).forEach(k => delete d[k]);
    keys(d, 'skills/').forEach(k => { if (d[k].positionId === 'door') delete d[k]; });
    const day = (id, date) => { d['services/' + id] = { date, time: '09:30', name: 'Morning service' }; }, at = (id, sv, pid, o) => { d['assignments/' + id] = Object.assign({ serviceId: sv, positionId: 'door', personId: pid, status: 'accepted', state: 'published', source: 'auto', teamId: 'welcome', periodId: d['services/' + sv].date.slice(0, 7), createdAt: 'x', updatedAt: 'x' }, o); };
    day('svX', '2031-03-02'); day('svY', '2031-03-16'); day('svZ', '2031-04-06');
    at('xTim', 'svX', 'p14', { cover: ['p20'], coverNames: ['Kavi Govender'] }); at('ySam', 'svY', 'p19'); at('zKavi', 'svZ', 'p20');
    ['p14', 'p19', 'p20'].forEach(id => { d['skills/' + id + '_door'] = { personId: id, positionId: 'door', frequency: 'monthly', times: [] }; });
    Object.assign(d, { 'rosterConfig/main': { draftsOn: true }, 'rosterPeriods/2031-03': { state: 'published', teams: {} }, 'rosterPeriods/2031-04': { state: 'published', teams: {} } });
    d['teamPools/welcome'] = { ids: ['p14', 'p19', 'p20'], people: [{ id: 'p14', n: 'Tim J.' }, { id: 'p19', n: 'Sam P.' }, { id: 'p20', n: 'Kavi G.' }], skills: ['p14', 'p19', 'p20'].map(id => d['skills/' + id + '_door']), away: [], groups: [] };
    d['teams/welcome'] = Object.assign({}, d['teams/welcome'], { leaderIds: ['p15'], rosteredBy: 'leaders' }); d['rosterConfig/leaders'] = { by: { welcome: 'p15' }, lastTeam: 'welcome' };
    if (more) more(d); return d;
  };
  const open = async (email, d) => { const s = await session(email, d); await wait(s, () => typeof Store !== 'undefined' && !!Store.get('services', 'svX') && Store.list('assignments').length > 0); await s.settle(); return s; };
  const dates = s => s.page.evaluate(() => Store.swapDates('xTim'));
  /** A promise of the Store: { ok, v } or { code, msg }. */
  const call = async (s, fn, ...args) => { const r = await s.page.evaluate(([f, a]) => Store[f](...a).then(v => ({ ok: true, v }), e => ({ code: e.code || '', msg: e.message })), [fn, args]); await s.settle(); return r; };
  const redeliver = async (s, fn, arg) => { await s.page.evaluate(([f, a]) => { (0, eval)('(' + f + ')')(window.__fake.docs, a); window.__fake.redeliver(); }, [String(fn), arg]); await s.settle(); };

  /* ---------- what is offered ---------- */
  let s = await open(TIM, church()), docs, r;
  const got = await dates(s);
  check(got.map(x => x.id + ':' + x.name + ':' + x.date).join() === 'ySam:Sam Peters:2031-03-16,zKavi:Kavi Govender:2031-04-06' && got.every(x => Object.keys(x).sort().join() === 'date,id,name,personId,positionId,serviceId'), 'Tim’s dates to swap for: which date, and who has it – nothing else');
  check(!(await s.page.evaluate(() => Store.swapDates('ySam').length + Store.swapDates('nothing').length)), '…for his own place only');
  await redeliver(s, d => { d['settings/church'].crewView = false; }); check(!(await dates(s)).length, 'nothing to offer when the church doesn’t show who is serving');
  await redeliver(s, d => { delete d['settings/church'].crewView; d['rosterConfig/main'].swapOn = false; }); await wait(s, () => !Store.swapOn()); check(!(await dates(s)).length && !(await s.page.evaluate(() => Store.swapOn())), '…nor when the church office switched swapping off');
  check((await call(s, 'setSwapOn', true)).code !== undefined && (await s.docsNow())['rosterConfig/main'].swapOn === false, '…a switch no volunteer can change');
  await finish(s);

  /* ---------- asking ---------- */
  s = await open(TIM, church()); await s.atRest();
  check((await call(s, 'swapAsk', 'xTim', 'nothing')).code === 'changed' && !(await s.docsNow())['serveSwaps/xTim'], 'a date that isn’t offered can’t be asked for');
  let before = await s.page.evaluate(() => window.__fake.writes.length);
  r = await call(s, 'swapAsk', 'xTim', 'ySam'); docs = await s.docsNow();
  const ask = docs['serveSwaps/xTim'], askWrites = (await s.page.evaluate(n => window.__fake.writes.slice(n), before)).filter(w => !/^appUse/.test(w[0]));
  check(r.ok && ask.fromId === 'p14' && ask.toId === '' && ask.toIds.join() === 'p19' && !ask.nos.length && ask.toName === 'Sam Peters' && ask.swap === 'ySam' && ask.status === 'asked' && ask.untilMs > Date.now() + 2.9 * 864e5 && ask.untilMs <= Date.now() + 3 * 864e5, 'the request: to everyone, with only Sam in it, naming his date, for three days');
  check(!/cover|p20|Kavi/.test(JSON.stringify(ask)), '…with no sign of who could step in, though the place itself has that list');
  let m = notes(docs, 'cover');
  check(m.length === 1 && m[0].to.join() === 'p19' && m[0].turns.join() === 'xTim' && /Can we swap dates\?/.test(m[0].title) && /After the swap:\n\nSam Peters: Door · Sun 2 Mar 2031, 09:30 · Morning service\nTim Jacobs: Door · Sun 16 Mar 2031, 09:30/.test(m[0].body), 'Sam is told in Messages: who would have which date');
  check(askWrites.length && askWrites[0].join() === 'serveSwaps/xTim' && askWrites.findIndex(w => /^messages/.test(w[0])) > 0, 'the request first, then the message: two writes');
  check(!(await dates(s)).length && (await s.page.evaluate(() => { const v = Store.swapSee('xTim'); return v.mine && v.open && v.other === 'Sam Peters' && v.y.serviceId === 'svY' && !v.why && Store.swapsOpen().length === 1; })), 'while it waits nothing more is offered for that date; Tim sees whom he asked');
  await s.settle(); const asked = await s.docsNow(); await finish(s);

  /* ---------- the yes ---------- */
  s = await open(SAM, asked); await s.atRest();
  check(await s.page.evaluate(() => { const v = Store.swapSee('xTim'); return !v.mine && v.open && v.can && v.why === '' && v.other === 'Tim Jacobs' && v.x.serviceId === 'svX' && v.y.serviceId === 'svY'; }), 'Sam sees the request, and that he can');
  before = await s.page.evaluate(() => window.__fake.writes.length); r = await call(s, 'swapYes', 'xTim'); docs = await s.docsNow();
  const yesWrites = (await s.page.evaluate(n => window.__fake.writes.slice(n), before)).filter(w => !/^appUse/.test(w[0]));
  check(r.ok && yesWrites[0].slice().sort().join('|') === 'assignments/xTim|assignments/ySam|serveSwaps/xTim', 'his yes is one write: both dates and the request');
  check(docs['assignments/xTim'].personId === 'p19' && docs['assignments/xTim'].status === 'accepted' && docs['assignments/ySam'].personId === 'p14' && docs['assignments/ySam'].status === 'accepted' && docs['assignments/ySam'].swapped === 'xTim' && docs['serveSwaps/xTim'].status === 'taken' && docs['serveSwaps/xTim'].toId === 'p19' && docs['serveSwaps/xTim'].toName === 'Sam Peters', '2 March is Sam’s, 16 March is Tim’s, both answered Yes');
  check(await s.page.evaluate(() => Store.get('assignments', 'xTim').personId === 'p19' && Store.get('assignments', 'ySam').personId === 'p14' && !Store.swapsOpen().length), '…on his own phone at once');
  const told = notes(docs, 'covered'), back = notes(docs, 'cover').filter(x => x.to.join() === 'p14');
  check(back.length === 1 && /Sam Peters has swapped dates with you/.test(back[0].title), 'Tim is told');
  check(told.length === 1 && told[0].to.slice().sort().join() === 'p01,p05,p15' && told[0].title === 'Sam Peters and Tim Jacobs have swapped dates' && /Sam Peters: Door · Sun 2 Mar.*\nTim Jacobs: Door · Sun 16 Mar/.test(told[0].body), 'the church office and the department’s leader are told once: who, and the two dates');
  check((await call(s, 'swapYes', 'xTim')).code === 'closed' && (await call(s, 'swapNo', 'xTim')).code === 'closed' && notes(await s.docsNow(), 'covered').length === 1, 'answering again does nothing');
  console.log('    (writes: asking ' + askWrites.map(w => w.map(x => x.split('/')[0]).join('+')).join(', ') + '; the yes ' + yesWrites.map(w => w.map(x => x.split('/')[0]).join('+')).join(', ') + ')');
  const swapped = await s.docsNow(); await finish(s);

  /* ---------- the no, and a reason nobody else sees ---------- */
  s = await open(SAM, Object.assign({}, asked, { 'blockouts/bSam': { personId: 'p19', from: '2031-03-01', to: '2031-03-03', reason: 'Away: SECRET operation' } }));
  check(await s.page.evaluate(() => { const v = Store.swapSee('xTim'); return v.open && !v.can && v.why === 'away'; }), 'Sam is away on 2 March: his own phone says so');
  r = await call(s, 'swapYes', 'xTim'); docs = await s.docsNow();
  check(r.code === 'away' && docs['assignments/xTim'].personId === 'p14' && docs['assignments/ySam'].personId === 'p19' && docs['serveSwaps/xTim'].status === 'asked', '…he can’t say yes, and nothing has changed');
  await call(s, 'swapNo', 'xTim'); docs = await s.docsNow();
  check(docs['serveSwaps/xTim'].status === 'asked' && docs['serveSwaps/xTim'].nos.join() === 'p19' && docs['serveSwaps/xTim'].toId === '' && docs['assignments/xTim'].personId === 'p14' && docs['assignments/ySam'].personId === 'p19' && !docs['assignments/ySam'].swapped && !notes(docs, 'covered').length, 'his no adds him to those who can’t, on the request only; nobody else is told');
  check(!notes(docs, 'cover').some(x => x.fromId === 'p19') && !/SECRET/.test(JSON.stringify(docs['serveSwaps/xTim'])) && !keys(docs, 'audit/').some(k => /SECRET|away/i.test(docs[k].action)) && !(await s.page.evaluate(() => Store.swapsOpen().length)) && (await call(s, 'swapYes', 'xTim')).code === 'closed', '…no message goes with it, no reason is anywhere, and it is final');
  await finish(s); const said = docs;
  s = await open(TIM, said); m = await s.page.evaluate(() => Store.list('messages').filter(x => x.about === 'swapNo'));
  check(m.length === 1 && m[0].local === true && m[0].title === 'Sam Peters can’t swap' && /^Sam Peters can’t swap dates with you\. You still have:\n\nDoor · Sun 2 Mar 2031, 09:30 · Morning service$/.test(m[0].body), 'Tim’s own phone tells him that Sam can’t, with no reason');
  await s.go('messages'); check(/Sam Peters can’t swap/.test(await s.text()), '…it shows in Messages'); await s.settle(); check(!Object.keys(await s.docsNow()).some(k => /dsn_/.test(k)), '…and is never written');
  check((await dates(s)).length === 2 && !(await s.page.evaluate(() => Store.list('blockouts').length)) && await s.page.evaluate(() => { const v = Store.swapSee('xTim'); return v.status === 'declined' && !v.open && v.mine; }), 'Tim may ask again: his list is the same, as his phone knows nothing of Sam’s days away');
  r = await call(s, 'swapAsk', 'xTim', 'ySam'); docs = await s.docsNow();
  check(r.ok && !docs['serveSwaps/xTim'].nos.length && !(await s.page.evaluate(() => Store.list('messages').some(x => x.about === 'swapNo'))), '…and does: a new request, and the note goes'); await finish(s);

  /* ---------- the card's own Yes and No on Me ---------- */
  /** Tap the button that is on the page at that moment: the app draws a page again when something arrives (a message marked as arrived, say), and a
   *  button picked out a moment before would then be gone. */
  const press = (s, act) => s.page.locator('[data-act="rosters:' + act + '"]').click();
  const tap = async (s, act) => { await s.go('me'); await s.settle(); if (!(await s.page.locator('[data-act="rosters:' + act + '"]').count())) return false; await press(s, act); await s.page.waitForTimeout(300); await s.settle(); return true; };
  const toast = s => s.page.evaluate(() => { const t = document.getElementById('toast'); return { text: t.textContent.trim(), bad: /bad/.test(t.className) }; });
  const moved = (d, y, who) => d['assignments/xTim'].personId === who && d['assignments/xTim'].status === 'accepted' && d['assignments/' + y].personId === 'p14' && d['assignments/' + y].swapped === 'xTim' && d['serveSwaps/xTim'].status === 'taken' && d['serveSwaps/xTim'].toId === who;
  const sent = async (s, from) => (await s.page.evaluate(n => window.__fake.writes.slice(n), from)).filter(w => !/^appUse/.test(w[0]));
  s = await open(SAM, asked); await s.atRest(); before = await s.page.evaluate(() => window.__fake.writes.length); let hit = await tap(s, 'takeyes'), out = await sent(s, before); docs = await s.docsNow();
  check(hit && moved(docs, 'ySam', 'p19') && out[0].slice().sort().join('|') === 'assignments/xTim|assignments/ySam|serveSwaps/xTim' && (await toast(s)).text === 'Done. You now serve on Sun 2 Mar 2031 09:30.', 'on Me, a member’s Yes moves both dates and closes the request, in one write');
  check(notes(docs, 'covered').length === 1 && /have swapped dates/.test(notes(docs, 'covered')[0].title) && !keys(docs, 'messages/').some(k => /take your place|taking/.test(docs[k].title || '')), '…and everyone is told of a swap, not of a place taken'); await finish(s);
  s = await open(SAM, asked); await s.atRest(); before = await s.page.evaluate(() => window.__fake.writes.length); hit = await tap(s, 'takeno'); out = (await sent(s, before)).filter(w => !/^(audit|messages)/.test(w[0])); docs = await s.docsNow();
  check(hit && out.map(w => w.join('+')).join('|') === 'serveSwaps/xTim' && docs['serveSwaps/xTim'].nos.join() === 'p19' && docs['assignments/xTim'].personId === 'p14' && docs['assignments/ySam'].personId === 'p19' && !notes(docs, 'cover').some(x => x.fromId === 'p19') && (await toast(s)).text === 'Thanks for letting us know', '…“No thanks” changes only the request'); await finish(s);
  s = await open(SAM, asked); await s.go('me'); await s.settle(); await s.page.evaluate(() => { window.__fake.docs['assignments/xTim'].personId = 'p20'; }); await press(s, 'takeyes'); await s.page.waitForTimeout(300); await s.settle(); docs = await s.docsNow(); let says1 = await toast(s);
  check(says1.bad && says1.text === 'That date has just changed. Please choose again.' && docs['assignments/ySam'].personId === 'p19' && docs['serveSwaps/xTim'].status === 'asked' && !notes(docs, 'covered').length, '…and when it is refused the page says why, and nobody is told anything'); await s.close();
  s = await open(SAM, Object.assign({}, asked, { 'blockouts/bSam': { personId: 'p19', from: '2031-03-01', to: '2031-03-03', reason: 'Away' } })); hit = await tap(s, 'takeyes'); docs = await s.docsNow();
  check(!hit && !!(await s.page.$('#main [data-act="rosters:takeno"]')) && docs['assignments/xTim'].personId === 'p14' && docs['serveSwaps/xTim'].status === 'asked', '…and when he is away himself there is no Yes to tap, only No thanks'); await finish(s);
  // Someone on the roster team may change any date, so for them only the page keeps the two together
  const askedLinda = JSON.parse(JSON.stringify(asked)); Object.assign(askedLinda, { 'assignments/yLin': Object.assign({}, asked['assignments/ySam'], { personId: 'p01' }), 'skills/p01_door': { personId: 'p01', positionId: 'door', frequency: 'monthly', times: [] },
    'serveSwaps/xTim': Object.assign({}, ask, { toIds: ['p01'], toName: 'Linda Pillay', swap: 'yLin' }) }); delete askedLinda['assignments/ySam'];
  s = await open(LINDA, askedLinda); await s.atRest(); before = await s.page.evaluate(() => window.__fake.writes.length); hit = await tap(s, 'takeyes'); out = await sent(s, before); docs = await s.docsNow();
  check(hit && moved(docs, 'yLin', 'p01') && out[0].slice().sort().join('|') === 'assignments/xTim|assignments/yLin|serveSwaps/xTim', 'her Yes on the same page moves both dates in one write too'); await finish(s);

  /* ---------- Tim and Sam share one sign-in, and Tim asks everyone in the position (step 19c, ask-everyone-named) ---------- */
  const shared = church(d => {
    const r = d['roles/' + TIM]; delete d['roles/' + SAM]; d['people/p19'].email = TIM; d['roles/' + TIM] = Object.assign({}, r, { roles: ['member'], also: ['p19'], people: { p14: { name: 'Tim', role: 'member' }, p19: { name: 'Sam', role: 'member' } } });
    Object.assign(d['assignments/xTim'], { cover: ['p19', 'p20'], coverNames: ['Sam Peters', 'Kavi Govender'], status: 'declined' });
    d['serveSwaps/xTim'] = { fromId: 'p14', fromName: 'Tim Jacobs', toId: '', toName: '', toIds: ['p19', 'p20'], nos: [], serviceId: 'svX', positionId: 'door', status: 'asked', turn: Object.assign({}, d['assignments/xTim']), createdAt: 'x', updatedAt: 'x' };
    d['messages/mAsk'] = { kind: 'roster', roster: 'cover', groupId: '', audience: '', title: 'Can you take my place?', body: 'Could anyone?', fromId: 'p14', fromName: 'Tim Jacobs', to: ['p19', 'p20'], turns: ['xTim'], deliveredBy: [], readBy: [], createdAt: new Date().toISOString(), updatedAt: 'x' };
  });
  const as = async (id, d) => { const s = await session(TIM, d); await s.page.waitForSelector('[data-act="hub:choose"][data-id="' + id + '"], .app'); const b = s.page.locator('[data-act="hub:choose"][data-id="' + id + '"]'); if (await b.count() && await b.isEnabled()) await b.click();
    await s.page.waitForSelector('.app'); await wait(s, i => typeof Hub !== 'undefined' && !!Hub.user() && Hub.user().id === i && !!Store.get('serveSwaps', 'xTim') && !!Store.get('services', 'svX'), id); await s.settle(); return s; };
  const cards = async s => { let n = 0; for (const p of ['me', 'me/serve', 'messages']) { await s.go(p); await s.settle(); n += (await s.page.$$('[data-act="rosters:takeyes"], [data-act="rosters:takeno"]')).length; } return n; };
  s = await as('p14', shared);
  check(await s.page.evaluate(() => Store.myIds().join() === 'p14,p19') && !(await cards(s)), 'one sign-in for the asker and someone asked: Tim sees no Yes and no “Sorry, I can’t” on his own request');
  await s.go('me/serve'); check(/You asked everyone in this position to take your place/.test(await s.text()), '…only that he asked, and waits');
  await s.go('home'); check(!/asks if you can take their place|ask if you can take their place/.test(await s.text()), '…and no line about it under To do'); await finish(s);
  s = await as('p19', shared); check(await tap(s, 'takeyes'), 'the phone switched to Sam: he has the Yes'); docs = await s.docsNow();
  check(docs['assignments/xTim'].personId === 'p19' && docs['serveSwaps/xTim'].status === 'taken' && docs['serveSwaps/xTim'].toId === 'p19' && notes(docs, 'covered').length === 1 && /^Sam Peters is taking Tim Jacobs’s place/.test(notes(docs, 'covered')[0].title), '…and it is Sam who takes Tim’s place'); await finish(s);

  // …and takes his own Yes back on that same phone (step take-back-yes): each sees only his own button, and the message is from the one who can't come
  s = await as('p19', docs); await s.go('me/serve'); await s.settle();
  const own = () => s.page.$$eval('#main .me-turn', e => e.map(x => x.dataset.turn + ':' + [...x.querySelectorAll('.sw-row button')].filter(b => b.dataset.s === 'declined').length).join());
  check(await own() === 'xTim:1,ySam:1', 'a shared sign-in: Sam has I can’t make it on his two dates, the one he took over too (' + await own() + ')');
  await s.page.click('#main .me-turn[data-turn="ySam"] [data-s="declined"]'); await s.page.click('#modal .dlg-foot .btn.main'); await s.settle(); docs = await s.docsNow();
  check(docs['assignments/ySam'].status === 'declined' && docs['assignments/xTim'].status === 'accepted' && notes(docs, 'declined').length === 1 && notes(docs, 'declined')[0].fromId === 'p19' && /^Sam Peters can’t serve/.test(notes(docs, 'declined')[0].body), '…and it is Sam who can’t come, on that date only'); await finish(s);
  s = await as('p14', docs); await s.go('me/serve'); await s.settle(); check(await own() === '', '…with Tim’s name chosen, no button for Sam’s dates'); await finish(s);

  /* ---------- something changed a moment before the yes ---------- */
  s = await open(SAM, asked); await s.page.evaluate(() => { window.__fake.docs['assignments/xTim'].personId = 'p20'; });
  r = await call(s, 'swapYes', 'xTim'); docs = await s.docsNow();
  check(r.code === 'changed' && r.msg === 'That date has just changed. Please choose again.' && docs['assignments/ySam'].personId === 'p19' && docs['serveSwaps/xTim'].status === 'asked' && !notes(docs, 'covered').length, 'the office moved 2 March meanwhile: the database refuses all of it, and nobody is told anything');
  check((await s.denied()).length === 1, '…that one refusal'); await s.close();
  s = await open(SAM, Object.assign({}, asked, { 'serveSwaps/xTim': Object.assign({}, ask, { untilMs: Date.now() - 1000 }) }));
  check(!(await s.page.evaluate(() => Store.swapSee('xTim').open)) && (await call(s, 'swapYes', 'xTim')).code === 'closed', 'one that lapsed is closed'); await finish(s);

  /* ---------- taking back ---------- */
  s = await open(TIM, asked); check((await call(s, 'swapBack', 'xTim')).ok, 'Tim takes his request back'); docs = await s.docsNow();
  check(!docs['serveSwaps/xTim'] && !notes(docs, 'cover').length && docs['assignments/xTim'].personId === 'p14' && (await dates(s)).length === 2, '…it goes, with the message Sam hadn’t opened'); await finish(s);
  s = await open(TIM, asked); await s.page.evaluate(() => { window.__fake.docs['serveSwaps/xTim'].status = 'taken'; });
  check((await call(s, 'swapBack', 'xTim')).code === 'closed' && !!(await s.docsNow())['serveSwaps/xTim'], 'one that Sam answered a moment ago is never taken back'); await finish(s);
  s = await open(TIM, asked); await s.page.evaluate(() => { window.__fake.docs['serveSwaps/xTim'].nos = ['p19']; });
  check((await call(s, 'swapBack', 'xTim')).code === 'closed' && !!(await s.docsNow())['serveSwaps/xTim'], '…nor one he said no to'); await finish(s);

  /* ---------- the request the app takes back by itself ---------- */
  const goes = async (d, what, change, arg, why) => {
    s = await open(TIM, d); if (why === 'away') await s.page.waitForTimeout(3600); check(!!(await s.docsNow())['serveSwaps/xTim'], what + ': it waits');
    await s.page.evaluate(change, arg); const went = await wait(s, () => !window.__fake.docs['serveSwaps/xTim'] && Store.swapsBack().length > 0), l = await s.page.evaluate(() => Store.swapsBack());
    check(went && l.length === 1 && l[0].why === why && l[0].name === 'Sam Peters' && l[0].serviceId === 'svX' && l[0].otherServiceId === 'svY', '…taken back by itself, and the screen is told why: ' + why + (went ? '' : ' (still there)'));
    await s.page.evaluate(() => Store.swapsBackSeen()); check(!(await s.page.evaluate(() => Store.swapsBack().length)), '…once'); await finish(s);
  };
  await goes(asked, 'Tim is away on Sam’s date', () => { Store.put('blockouts', { personId: 'p14', from: '2031-03-15', to: '2031-03-17', reason: 'Away' }); }, null, 'away');
  await goes(asked, 'Tim takes a break', () => Store.takeBreak('door', '', '').then(() => null), null, 'break');
  await goes(asked, 'Tim stops serving there', () => Store.stopServing('door').then(() => null), null, 'position');
  await goes(asked, 'Tim can’t come on his own date', () => { Store.put('assignments', Object.assign({}, Store.get('assignments', 'xTim'), { status: 'declined' })); }, null, 'declined');
  await goes(asked, 'Someone else is put on Sam’s date', () => { window.__fake.docs['assignments/ySam'].personId = 'p20'; window.__fake.redeliver(); }, null, 'changed');
  s = await open(TIM, asked); await s.page.evaluate(() => { Store.put('blockouts', { personId: 'p14', from: '2031-03-02', to: '2031-03-02', reason: 'Away' }); }); await s.page.waitForTimeout(3800);
  check(!!(await s.docsNow())['serveSwaps/xTim'] && !(await s.page.evaluate(() => Store.swapsBack().length)), 'a day away on the date he gives away is no reason'); await finish(s);
  s = await open(TIM, asked); await s.page.evaluate(() => { window.__fake.docs['serveSwaps/xTim'].status = 'taken'; Store.put('blockouts', { personId: 'p14', from: '2031-03-15', to: '2031-03-17', reason: 'Away' }); }); await s.page.waitForTimeout(3800);
  check((await s.docsNow())['serveSwaps/xTim'].status === 'taken' && !(await s.page.evaluate(() => Store.swapsBack().length)), 'nor is one Sam said yes to a moment before ever taken away'); await finish(s);

  /* ---------- the church office changes who serves ---------- */
  s = await open(LINDA, asked); await s.page.evaluate(() => { Store.put('assignments', Object.assign({}, Store.get('assignments', 'ySam'), { personId: 'p20', status: 'pending' })); });
  check(await wait(s, () => !window.__fake.docs['serveSwaps/xTim']), 'the office puts someone else on Sam’s date: the request that names it goes'); await finish(s);
  s = await open(LINDA, asked); await s.page.evaluate(() => { Store.put('assignments', Object.assign({}, Store.get('assignments', 'ySam'), { status: 'pending' })); Store.put('assignments', Object.assign({}, Store.get('assignments', 'zKavi'), { personId: 'p14' })); }); await s.settle();
  check(!!(await s.docsNow())['serveSwaps/xTim'], '…not when only an answer changes, or another date'); await s.page.evaluate(() => { Store.remove('assignments', 'xTim'); });
  check(await wait(s, () => !window.__fake.docs['serveSwaps/xTim']), '…and when Tim’s own date is taken off'); await finish(s);

  /* ---------- afterwards, on the church office's phone: kept apart, and may be overcommitted ---------- */
  const apart = d => { d['assignments/kMeg'] = Object.assign({}, d['assignments/xTim'], { personId: 'p17', positionId: 'greet', swapped: undefined, cover: undefined, coverNames: undefined }); delete d['assignments/kMeg'].swapped; delete d['assignments/kMeg'].cover; delete d['assignments/kMeg'].coverNames;
    d['apart/kSecret'] = { kind: 'apart', name: 'Sam & Megan', memberIds: ['p19', 'p17'], note: '', createdAt: 'x', updatedAt: 'x' }; return d; };
  s = await open(LINDA, apart(JSON.parse(JSON.stringify(swapped)))); await s.atRest(); const n0 = await s.page.evaluate(() => window.__fake.writes.length);
  const red = await s.page.evaluate(() => Store.list('messages').filter(x => x.about === 'swapApart'));
  check(red.length === 1 && red[0].local === true && red[0].level === 'bad' && red[0].aboutId === 'xTim' && /Sam Peters and Tim Jacobs have swapped dates\. Please look at Sun 2 Mar 2031:/.test(red[0].body) && /Sam & Megan: .* are both serving, but should be kept apart\./.test(red[0].body), 'the swap put Sam beside someone he is kept apart from: a red note on the office’s phone');
  await s.go('messages'); check(/two people to keep apart/.test(await s.text()), '…it shows in Messages'); await s.settle();
  check(!keys(await s.docsNow(), 'messages/').some(k => /dsx_|swapApart/.test(k + JSON.stringify(docs[k] || ''))), '…and is never written');
  await s.page.evaluate(() => { Store.put('assignments', Object.assign({}, Store.get('assignments', 'ySam'), { personId: 'p20', status: 'pending' })); Store.put('assignments', Object.assign({}, Store.get('assignments', 'xTim'), { personId: 'p14', status: 'pending' })); }); await s.settle(); docs = await s.docsNow();
  check(docs['assignments/ySam'].personId === 'p20' && !('swapped' in docs['assignments/ySam']) && !(await s.page.evaluate(() => Store.list('messages').some(x => x.about === 'swapApart'))) && docs['serveSwaps/xTim'].status === 'taken', 'the office moves them: the note goes, “swapped” goes with the person, and the answered request stays as it was');
  await finish(s);
  // The place says that it was swapped: the note doesn't need the request
  for (const [what, change] of [['deleted by Tim', d => { delete d['serveSwaps/xTim']; }], ['replaced by Sam’s “Ask the next free person”', d => { d['serveSwaps/xTim'] = { mode: 'next', status: 'asked', fromId: 'p19', fromName: 'Sam Peters', toId: 'p20', toName: 'Kavi Govender', toIds: [], nos: [], chain: ['p20'], asked: ['p20'], before: ['p14', 'p19'], teamId: 'welcome', serviceId: 'svX', positionId: 'door', untilMs: Date.now() + 36e5, turn: { personId: 'p19', state: 'published' }, createdAt: 'x', updatedAt: 'x' }; }]]) {
    const d = apart(JSON.parse(JSON.stringify(swapped))); change(d); s = await open(LINDA, d);
    const still = await s.page.evaluate(() => Store.list('messages').filter(x => x.about === 'swapApart').map(x => x.aboutId + ' ' + x.body.split('\n')[0]));
    check(still.join() === 'xTim Sam Peters and Tim Jacobs have swapped dates. Please look at Sun 2 Mar 2031:', 'the request ' + what + ': the red note is still there');
    await s.page.evaluate(() => { Store.put('assignments', Object.assign({}, Store.get('assignments', 'xTim'), { personId: 'p20', status: 'pending' })); }); check(!(await s.page.evaluate(() => Store.list('messages').some(x => x.about === 'swapApart'))), '…until Sam is moved'); await finish(s);
  }
  for (const [who, email] of [['Sam', SAM], ['the department’s leader', CLARE], ['a Pastor without the roster tick', 'thandi.mokoena@example.com']]) {
    s = await open(email, apart(JSON.parse(JSON.stringify(swapped)))); await s.page.waitForTimeout(400);
    check(!(await s.page.evaluate(() => JSON.stringify(Store.list('messages').concat(Store.list('groups'))))).match(/kept apart|keep apart|Sam & Megan/i), who + ': no sign of it'); await finish(s);
  }
  // Tim now has 16 March, and another date a week later: sooner than the once a month he asked for
  const busy = d => { d['services/svW'] = { date: '2031-03-23', time: '09:30', name: 'Morning service' }; d['assignments/wTim'] = Object.assign({}, d['assignments/xTim'], { serviceId: 'svW', personId: 'p14' }); return d; };
  const says = () => { const x = Store.list('messages').filter(y => y.roster === 'covered')[0]; return Store.swapSays(x).map(o => o.name + ': ' + o.why).join('|'); };
  s = await open(LINDA, busy(JSON.parse(JSON.stringify(swapped))));
  check(/^Tim Jacobs: Only 7 days after they last served at Door/.test(await s.page.evaluate(says)), 'under “… have swapped dates” the office’s phone can say who may be overcommitted because of it'); await finish(s);
  s = await open(CLARE, busy(JSON.parse(JSON.stringify(swapped)))); check(/^Tim Jacobs: Only 7 days/.test(await s.page.evaluate(says)), '…and the department’s leader’s, from the department’s list'); await finish(s);
  s = await open(LINDA, swapped); check((await s.page.evaluate(says)) === '', '…nothing when it changes nothing'); await finish(s);

  /* ---------- no signal: nothing of it waits ---------- */
  s = await open(TIM, church()); await s.page.context().setOffline(true); await wait(s, () => !navigator.onLine);
  r = await call(s, 'swapAsk', 'xTim', 'ySam'); check(!r.ok && !(await s.page.evaluate(() => Store.list('serveSwaps').length)), 'with no signal nothing is asked, and nothing waits to be');
  await s.page.context().setOffline(false); await s.page.waitForTimeout(300); check(!(await s.docsNow())['serveSwaps/xTim'], '…also once it is back'); await finish(s);

  /* ================= the screens (step 21, js/swap-ui.js) ================= */
  const click = async (s, sel) => { await s.page.locator(sel).first().click(); await s.page.waitForTimeout(300); await s.settle(); };
  const see = async (s, route) => { await s.go(route); await s.settle(); return s.text(); };
  const count = (s, sel) => s.page.$$eval(sel, x => x.length);
  const modal = s => s.page.evaluate(() => (document.querySelector('#modal .dialog') || {}).textContent || '');
  const swapBtn = id => '#main [data-act="rosters:swapopen"][data-id="' + id + '"]';
  const copy = d => JSON.parse(JSON.stringify(d));
  const phone = async (email, d) => { const x = await open(email, d); await x.page.setViewportSize({ width: 390, height: 844 }); return x; };

  /* ---------- the person who asks: four taps from Me ---------- */
  s = await phone(TIM, church()); await see(s, 'me');
  await s.page.getByText('All my serving').first().click(); await s.page.waitForTimeout(300); await s.settle();          // 1
  check((await count(s, swapBtn('xTim'))) === 1 && (await s.page.textContent(swapBtn('xTim'))).trim() === 'Swap', 'Me → Serving: Swap on his published date');
  await click(s, swapBtn('xTim'));                                                                                        // 2
  const listed = await modal(s);
  check(/Which date could you do instead\?/.test(listed) && /Sun 16 Mar 2031 09:30/.test(listed) && /Morning service · Sam Peters/.test(listed) && /Sun 6 Apr 2031 09:30/.test(listed) && (await count(s, '#modal .sw-date')) === 2 && !/away|break|busy|can’t|because/i.test(listed), 'the dates he could do instead: date, service and who is on it, and no reason for anything missing');
  await click(s, '#modal .sw-date');                                                                                      // 3
  check(/Swap with Sam Peters\?/.test(await modal(s)) && (await modal(s)).includes('Sam Peters will be asked. If Sam Peters says yes, you serve on Sun 16 Mar 2031 09:30 and Sam Peters serves on Sun 2 Mar 2031 09:30.') && /department leader and the church office are told/.test(await modal(s)) && !(await s.docsNow())['serveSwaps/xTim'], 'one question first, saying what will happen; nothing is sent yet');
  await click(s, '#modal [data-act="rosters:swaplist"]'); check((await count(s, '#modal .sw-date')) === 2, '…Back goes to the list');
  await click(s, '#modal .sw-date'); await click(s, '#modal [data-act="rosters:swapask"]'); docs = await s.docsNow();     // 4
  let page = await s.text();
  check(docs['serveSwaps/xTim'] && docs['serveSwaps/xTim'].swap === 'ySam' && (await toast(s)).text === 'Thanks – we’ve asked Sam Peters' && !(await modal(s)), 'Swap, a date, Ask: it is sent');
  check(page.includes('You asked Sam Peters to swap – waiting for an answer.') && page.includes('Your Sun 2 Mar 2031 09:30 for Sun 16 Mar 2031 09:30') && (await count(s, '#main [data-act="rosters:swapback"]')) === 1 && !(await count(s, swapBtn('xTim'))), 'it waits on Me → Serving with Take back, and that date offers no second Swap');
  await see(s, 'me'); check((await count(s, '#main [data-act="rosters:swapback"]')) === 1, '…and on Me');
  await click(s, '#main [data-act="rosters:swapback"]'); docs = await s.docsNow();
  check(!docs['serveSwaps/xTim'] && (await toast(s)).text === 'Your request was taken back.' && !/waiting for an answer/.test(await s.text()), 'Take back: the request goes');
  await see(s, 'me/serve'); check((await count(s, swapBtn('xTim'))) === 1, '…and Swap is there again'); await finish(s);

  /* ---------- the list never says why, and is the same whatever others' days away are ---------- */
  const listFor = async d => { const x = await phone(TIM, d); await see(x, 'me/serve'); await click(x, swapBtn('xTim')); const html = await x.page.evaluate(() => document.querySelector('#modal .sw-list').innerHTML); await finish(x); return html; };
  const others = church(d => { d['blockouts/bSam'] = { personId: 'p19', from: '2031-03-01', to: '2031-03-03', reason: 'SECRET trip' }; d['blockouts/bKavi'] = { personId: 'p20', from: '2031-02-01', to: '2031-05-01', reason: 'SECRET trip' };
    d['teamPools/welcome'].away = [{ personId: 'p19', from: '2031-03-01', to: '2031-03-03' }, { personId: 'p20', from: '2031-02-01', to: '2031-05-01' }]; });
  const plain = await listFor(church()), same = await listFor(others);
  check(plain === same && !/SECRET/.test(same), 'Sam and Kavi away or not: his list is exactly the same');

  /* ---------- nothing to offer, not serving, a date turned down, the switch ---------- */
  s = await phone(TIM, church(d => { delete d['assignments/ySam']; delete d['assignments/zKavi']; })); await see(s, 'me/serve');
  check(!(await count(s, '[data-act="rosters:swapopen"]')), 'nothing to offer: no Swap button at all'); await finish(s);
  s = await phone(TIM, church()); await see(s, 'me/serve');
  await s.page.evaluate(() => { delete window.__fake.docs['assignments/ySam']; delete window.__fake.docs['assignments/zKavi']; window.__kept = SwapUI.actions.swapopen; });
  await redeliver(s, () => {}); await s.page.evaluate(() => window.__kept({ dataset: { id: 'xTim' } }));
  check(/Nobody can swap with you for this date\. Tap I can’t make it instead\./.test(await modal(s)) && (await count(s, '#modal [data-act="rosters:swapcant"]')) === 1, 'nothing left by the time the list opens: it says so, with I can’t make it');
  await click(s, '#modal [data-act="rosters:swapcant"]'); check((await count(s, '#modal [data-act="rosters:asknext"], #modal [data-act="rosters:declinego"]')) === 1, '…which goes on as it always has'); await finish(s);
  s = await phone(TIM, church(d => { delete d['assignments/xTim']; delete d['assignments/pTim']; })); await see(s, 'me/serve'); const none = await count(s, '.sw-go'); await see(s, 'me');
  check(!none && !(await count(s, '.sw-go')), 'a volunteer who isn’t serving sees no Swap'); await finish(s);
  s = await phone(TIM, church(d => { d['assignments/xTim'].status = 'declined'; })); await see(s, 'me/serve');
  check(!(await count(s, swapBtn('xTim'))), 'no Swap on a date he turned down'); await finish(s);
  s = await phone(LINDA, church()); await see(s, 'rosters/setup');
  check(await s.page.evaluate(() => { const b = document.getElementById('rs-swap'); return b && b.checked && /People may swap dates between themselves/.test(b.closest('.set-row').textContent); }), 'Set up: the church office has the switch, on');
  await click(s, '#rs-swap'); check((await s.docsNow())['rosterConfig/main'].swapOn === false && !(await s.page.isChecked('#rs-swap')), '…and can switch swapping off'); const off = (await s.docsNow())['rosterConfig/main']; await finish(s);
  s = await phone(TIM, church(d => { d['rosterConfig/main'] = off; })); await see(s, 'me/serve'); const offServe = await count(s, '.sw-go'); await see(s, 'me');
  check(!offServe && !(await count(s, '.sw-go')), 'switched off: no Swap anywhere'); await finish(s);
  s = await phone(SAM, Object.assign(copy(asked), { 'rosterConfig/main': off })); await see(s, 'me');
  check((await count(s, '#main [data-act="rosters:takeyes"]')) === 1, '…a request sent before that can still be answered'); await finish(s);

  /* ---------- a date that changed hands ---------- */
  s = await phone(TIM, church()); await see(s, 'me/serve'); await click(s, swapBtn('xTim')); await click(s, '#modal .sw-date');
  await s.page.evaluate(() => { window.__fake.docs['assignments/ySam'].personId = 'p20'; }); await click(s, '#modal [data-act="rosters:swapask"]');
  let t9 = await toast(s); check(t9.bad && t9.text === 'That date has just changed. Please choose again.' && !(await s.docsNow())['serveSwaps/xTim'], 'the date changed hands meanwhile: “Please choose again”, and nothing is sent'); await s.close();

  /* ---------- the person asked ---------- */
  const words = 'Tim Jacobs asks to swap: you take Sun 2 Mar 2031 09:30, Tim Jacobs takes your Sun 16 Mar 2031 09:30.';
  s = await phone(SAM, copy(asked)); page = await see(s, 'messages');
  check(page.includes(words) && (await count(s, '#main [data-act="rosters:takeyes"]')) === 1 && (await s.page.textContent('#main [data-act="rosters:takeyes"]')).trim() === 'Yes, swap' && (await s.page.textContent('#main [data-act="rosters:takeno"]')).trim() === 'No thanks', 'Messages: who asks, both dates, Yes, swap and No thanks');
  page = await see(s, 'me/serve'); check(page.includes(words), '…the same on Me → Serving');
  await see(s, 'home'); check(/1 person asks to swap dates with you/.test(await s.text()), '…and under To do on Home');
  await see(s, 'messages'); await click(s, '#main [data-act="rosters:takeyes"]');
  check((await toast(s)).text === 'Done. You now serve on Sun 2 Mar 2031 09:30.' && (await s.text()).includes('Done. You now serve on Sun 2 Mar 2031 09:30.') && !(await count(s, '#main [data-act="rosters:takeyes"]')), 'after Yes: “Done. You now serve on …”, and no buttons left');
  page = await see(s, 'me/serve'); check(!(await count(s, swapBtn('xTim'))) && /Sun 2 Mar 2031/.test(page) && page.includes('You swapped this date with Tim Jacobs.'), '…the new date is his, offers no Swap, and the old one says who has it');
  await finish(s);
  s = await phone(TIM, copy(swapped)); page = await see(s, 'me/serve');
  check(!(await count(s, swapBtn('ySam'))) && page.includes('You swapped this date with Sam Peters.'), 'Tim’s new date offers no Swap either'); await finish(s);

  /* ---------- a possible "no", for their own eyes ---------- */
  s = await phone(SAM, Object.assign(copy(asked), { 'blockouts/bSam': { personId: 'p19', from: '2031-03-01', to: '2031-03-03', reason: 'Away' } })); page = await see(s, 'messages');
  check(page.includes('You are away that day.') && !(await count(s, '#main [data-act="rosters:takeyes"]')) && (await count(s, '#main [data-act="rosters:takeno"]')) === 1, 'away that day: one line for him, and only No thanks');
  await click(s, '#main [data-act="rosters:takeno"]'); const refusedDocs = await s.docsNow(); await finish(s);
  s = await phone(SAM, Object.assign(copy(asked), { 'skills/p19_door': { personId: 'p19', positionId: 'door', frequency: 'monthly', times: ['08:00'] } })); page = await see(s, 'me/serve');
  check(page.includes('You don’t serve at the 09:30 service.') && !(await count(s, '#main [data-act="rosters:takeyes"]')), 'a service he doesn’t serve at: the line says so'); await finish(s);
  s = await phone(TIM, refusedDocs); let all = '';
  for (const r of ['home', 'me', 'me/serve', 'messages']) all += await see(s, r);
  check(/Sam Peters can’t swap/.test(all) && !/away that day|don’t serve at|taking a break/i.test(all), 'the asker is told “Sam Peters can’t swap”, and never why');
  await see(s, 'messages'); await click(s, '#main [data-act="rosters:swapmine"]');
  check(/#\/me\/serve$/.test(s.page.url()) && (await count(s, '#main [data-turn="xTim"]')) > 0, 'See the date opens it'); await finish(s);

  /* ---------- a request that is gone ---------- */
  s = await phone(SAM, (() => { const d = copy(asked); delete d['serveSwaps/xTim']; return d; })()); page = await see(s, 'messages');
  check(page.includes('This request is no longer open.') && !(await count(s, '#main [data-act="rosters:takeyes"]')), 'taken back after he got the message: “This request is no longer open.”'); await finish(s);

  /* ---------- taken back by itself: said once ---------- */
  s = await phone(TIM, copy(asked)); await see(s, 'me/serve');
  await s.page.evaluate(() => { Store.put('blockouts', { personId: 'p14', from: '2031-03-15', to: '2031-03-17', reason: 'Away' }); Hub.render(); });
  check(await wait(s, () => /Your swap request to Sam Peters was taken back, because you are now away on Sun 16 Mar 2031\./.test(document.getElementById('main').textContent)), 'Tim says he is away on Sam’s date: the page says the request was taken back, and why');
  await click(s, '#main [data-act="rosters:swapseen"]'); await see(s, 'me'); page = await see(s, 'me/serve');
  check(!/was taken back/.test(page), '…once: after OK it is gone'); await finish(s);

  /* ---------- I can't make it, while a request waits ---------- */
  s = await phone(TIM, (() => { const d = copy(asked); d['assignments/xTim'].status = 'pending'; return d; })()); await see(s, 'me/serve');
  await click(s, '#main [data-act="rosters:reply"][data-id="xTim"][data-s="declined"]'); await click(s, '#modal [data-act="rosters:asknext"], #modal [data-act="rosters:declinego"]'); docs = await s.docsNow();
  check(docs['assignments/xTim'].status === 'declined' && !(docs['serveSwaps/xTim'] || {}).swap && !(await s.page.evaluate(() => Store.swapsBack().length)), 'I can’t make it on a date he asked to swap: the request goes first, then the usual way, with nothing left to explain');
  await finish(s);

  // The same after a Yes (step take-back-yes): beside Swap, never more than two buttons; and a request that waits goes first there too
  s = await phone(TIM, church()); await see(s, 'me/serve');
  const two = await s.page.$eval('#main .me-turn[data-turn="xTim"]', r => [(r.querySelector('.tag') || {}).textContent].concat([...r.querySelectorAll('.sw-row button')].map(b => b.textContent.trim())).join('|'));
  check(two === 'Accepted|I can’t make it|Swap', 'a date he said Yes to: Accepted, I can’t make it and Swap (' + two + ')'); await finish(s);
  s = await phone(TIM, copy(asked)); await see(s, 'me/serve');
  await click(s, '#main [data-act="rosters:reply"][data-id="xTim"][data-s="declined"]'); await click(s, '#modal [data-act="rosters:asknext"], #modal [data-act="rosters:declinego"]'); docs = await s.docsNow();
  check(docs['assignments/xTim'].status === 'declined' && !(docs['serveSwaps/xTim'] || {}).swap && !(await s.page.evaluate(() => Store.swapsBack().length)), 'he takes his Yes back while his request to swap waits: the request goes first, with nothing left to explain');
  await finish(s);

  /* ---------- the asker on their own list (a place keeps its list when it changes hands): never asked ---------- */
  const ownList = cover => church(d => { d['teams/welcome'] = Object.assign({}, d['teams/welcome'], { onDecline: 'team' }); Object.assign(d['assignments/xTim'], { status: 'pending', cover: cover, coverNames: cover.map(() => 'Made up') }); });
  const cantSheet = async d => { const x = await phone(TIM, d); await see(x, 'me/serve'); await click(x, '#main [data-act="rosters:reply"][data-id="xTim"][data-s="declined"]'); return x; };
  s = await cantSheet(ownList(['p14', 'p19', 'p20']));
  check((await count(s, '#modal input[name=cv-who]')) === 2, 'others on the list besides him: he may ask everyone in the position');
  await click(s, '#modal [data-act="rosters:declinego"]'); docs = await s.docsNow();
  const sentTo = notes(docs, 'cover').filter(x => x.fromId === 'p14');
  check((docs['serveSwaps/xTim'] || {}).toIds.join() === 'p19,p20' && sentTo.length === 1 && sentTo[0].to.join() === 'p19,p20', '…and he is left out of the people asked, and out of the message'); await finish(s);
  s = await cantSheet(ownList(['p14']));
  check(!!(await s.page.$('#modal [data-act="rosters:declinego"]')) && !(await s.page.$('#modal input[name=cv-who]')) && !/Ask everyone in this position/.test(await modal(s)), 'nobody but him on the list: no “Ask everyone in this position”');
  await click(s, '#modal [data-act="rosters:declinego"]'); docs = await s.docsNow();
  check(docs['assignments/xTim'].status === 'declined' && !docs['serveSwaps/xTim'], '…and his leader is told as always, with no request left waiting for nobody'); await finish(s);

  /* ---------- the church office and the department's leader ---------- */
  const office = () => apart(busy(copy(swapped)));
  s = await phone(LINDA, office()); page = await see(s, 'messages');
  check(/should be kept apart/.test(page) && /may be overcommitted: Only 7 days/.test(page) && (await count(s, '#main .sw-red')) === 1 && (await count(s, '#main .sw-over')) === 1, 'church office: the red note, and “may be overcommitted” in amber under the swap');
  await see(s, 'home'); check(/Please check a swap: two people to keep apart/.test(await s.text()), '…and under To do');
  await see(s, 'messages'); await click(s, '#main .sw-red + .sw-open [data-act="rosters:swapsee"]'); await s.page.waitForTimeout(400);
  check(/#\/rosters$/.test(s.page.url()) && /2 Mar/.test(await s.text()), 'Open goes to the roster on that date'); await finish(s);
  s = await phone(CLARE, office()); page = await see(s, 'messages');
  check(/have swapped dates/.test(page) && /may be overcommitted/.test(page) && !/kept apart|keep apart|Sam & Megan/i.test(page) && (await count(s, '#main [data-act="rosters:swapsee"]')) === 2, 'department leader: the swap, the amber line and both dates – never the keep-apart note');
  await see(s, 'home'); check(!/keep apart/i.test(await s.text()), '…nor under To do');
  await see(s, 'messages'); await click(s, '#main [data-act="rosters:swapsee"]'); await s.page.waitForTimeout(400);
  check(/#\/rosters\/team$/.test(s.page.url()) && /2 Mar/.test(await s.text()), '…Open goes to their department’s roster'); await finish(s);
  s = await phone(CLARE, church()); await see(s, 'rosters/team'); check(!(await s.page.$('#rs-swap')), 'a department leader has no switch'); await finish(s);

  /* ---------- a phone, in English, isiXhosa and Sesotho ---------- */
  const fits = s => s.page.evaluate(() => { const m = document.querySelector('#modal .dialog'); return document.documentElement.scrollWidth <= innerWidth && (!m || m.scrollWidth <= m.clientWidth + 1) && [...document.querySelectorAll('.sw-go, .sw-card, .sw-card .btn, .sw-date, #modal .dlg-foot .btn, .sw-red, .sw-open .btn')].every(e => { const r = e.getBoundingClientRect(); return r.left >= -1 && r.right <= innerWidth + 1; }); });
  for (const lang of ['en', 'xh', 'st']) {
    const speak = x => x.page.evaluate(async l => { await I18n.set(l); Hub.render(); }, lang);
    s = await phone(TIM, church()); await speak(s); await see(s, 'me/serve'); let ok = await fits(s);
    await click(s, swapBtn('xTim')); ok = ok && await fits(s); await click(s, '#modal .sw-date'); ok = ok && await fits(s); await click(s, '#modal [data-act="rosters:swapask"]'); await see(s, 'me/serve'); ok = ok && await fits(s);
    const english = lang === 'en' ? false : /asked .* to swap|Which date could you|Take back/.test(await s.text()); await finish(s);
    s = await phone(SAM, copy(asked)); await speak(s); await see(s, 'messages'); ok = ok && await fits(s); await see(s, 'me/serve'); ok = ok && await fits(s); await finish(s);
    s = await phone(LINDA, office()); await speak(s); await see(s, 'messages'); ok = ok && await fits(s); await see(s, 'rosters/setup'); ok = ok && await fits(s); await finish(s);
    check(ok && !english, 'at 390px everything of swapping fits, in ' + { en: 'English', xh: 'isiXhosa', st: 'Sesotho' }[lang]);
  }
};
