/* Church & Trellis – browser test, part: roster conflicts, the data layer through the real Store (step T8a-2, the fixes from the
 * Architect's read of pull request 608; docs/architecture/handover/roster-conflicts-design.md).
 *   F1 employed staff, yes or no, on each person's card: every office phone names the same employed staff, and no phone rewrites another's
 *      department lists; a person can't set or clear the mark, and still corrects their own details;
 *   F2 Store.setServeDouble (happy to cover), setServeMany, setConflict and rosterExtras, called through the real Store, live and in the demo;
 *   F3 no Undo for someone who has taken themselves off happy to cover; Undo as before for an Administrator.
 *   G1 (step T8a-3, the Architect's second read) the quiet sweep checks each card that looks wrong with the database and sends only the mark:
 *      with an older copy of the cards (f), an older copy of the staff details (g), and a card gone from the database (h).
 * Who may do what is tested in tests/rules-employed.mjs and tests/rules.test.mjs. One part of tests/app.test.js (PARTS=conflicts). */
'use strict';
module.exports = async function (ctx) {
  const { check, seedDocs, session, browser, BASE } = ctx;
  console.log('Roster conflicts, through the real Store:');
  const EMPLOYED = 'p02,p03,p04,p05,p06,p07,p08';   // the demo's staff whose leave Leave tracks (Linda, p01, is in Leave's Administrator category)
  const peopleWrites = async s => (await s.page.evaluate(() => window.__fake.writes)).filter(w => w.some(p => /^people\//.test(p)));
  const writesTo = async (s, re) => (await s.page.evaluate(() => window.__fake.writes)).filter(w => w.some(p => re.test(p)));
  const staffIds = s => s.page.evaluate(() => Store.staffIds().join());
  const noUndo = s => s.page.evaluate(() => { const b = document.getElementById('undo-bar'); return !b || b.hidden || !b.querySelector('[data-undo]'); });
  const refusal = (s, fn, arg) => s.page.evaluate(([f, a]) => (0, eval)(f)(a).then(() => '', e => (e && e.message) || 'refused'), [fn.toString(), arg]);
  const sleep = (s, ms) => s.page.waitForTimeout(ms);

  /* ---------- F1 (a): an Administrator opens the app on a database from before the mark ---------- */
  const seed = seedDocs();
  check(EMPLOYED.split(',').every(id => seed['people/' + id].employed === true) && !seed['people/p01'].employed && !seed['people/p14'].employed && !seed['details/p08'].employed,
    'the demo carries the mark on the card as an Administrator’s app writes it: the employed staff, not Linda (Leave’s Administrator category), not a volunteer');
  Object.keys(seed).filter(k => k.startsWith('people/')).forEach(k => { seed[k].appFirstSeen = '2026-12-01'; });   // everyone has signed in before (a first sign-in saves its own card)
  const before = JSON.parse(JSON.stringify(seed));
  Object.keys(before).filter(k => k.startsWith('people/')).forEach(k => delete before[k].employed);   // as the database was before this step
  let s = await session('linda.pillay@example.com', before);
  await s.settle(); await sleep(s, 400); await s.settle();
  let docs = await s.docsNow();
  check(EMPLOYED.split(',').every(id => docs['people/' + id].employed === true) && !docs['people/p01'].employed && !docs['people/p14'].employed && !docs['people/p22'].employed,
    'F1 (a) an Administrator opens the app: the employed people’s cards carry the mark; Linda (Leave’s Administrator category) and a volunteer don’t');
  const pw = await peopleWrites(s);
  check(pw.length === 7 && pw.every(w => w.length === 1) && pw.map(w => w[0]).sort().join() === EMPLOYED.split(',').map(id => 'people/' + id).join(),
    '…one write of each of those cards, and of nothing else (' + pw.length + ')');
  check(!Object.keys(docs).some(k => k.startsWith('history/')) && !Object.keys(docs).some(k => k.startsWith('audit/') && /employed/i.test(JSON.stringify(docs[k]))) && await noUndo(s) && !EMPLOYED.split(',').some(id => docs['details/' + id].employed),
    '…quietly: no version, no line in the log, no Undo bar, nothing in details');
  check(await staffIds(s) === EMPLOYED, '…and Store.staffIds() on the Administrator’s phone names the seven');
  const adminStaff = await staffIds(s);
  // Technical, rostered by its leaders (Tim): its list for the leader carries the s mark
  await s.page.evaluate(() => { Store.setTeamLeaders('tech', ['p14'], 'leaders'); }); await s.settle();
  await s.page.evaluate(() => RosterHelpers.syncPools()); await s.settle();
  docs = await s.docsNow();
  const pool = JSON.parse(JSON.stringify(docs['teamPools/tech'] || {}));
  check((pool.people || []).some(x => x.id === 'p08' && x.s === true), 'Technical’s list (its leaders roster it) marks Ruan as employed staff (s)');
  await s.close();
  s = await session('linda.pillay@example.com', docs);
  await s.settle(); await sleep(s, 400); await s.settle();
  check(!(await peopleWrites(s)).length && await staffIds(s) === adminStaff, 'opening again writes nothing: every card already agrees');
  check(!Object.keys(await s.page.evaluate(() => window.__fake.serverGets)).some(k => /^(people|details)\/[^/]+$/.test(k)), '…and reads no card or staff details to check');
  docs = await s.docsNow(); await s.close();
  const afterA = docs;

  /* ---------- G1 (step T8a-3): the quiet sweep checks each card with the database and sends only the mark ----------
   * On a phone that keeps a copy, a list's first answer comes from that copy and the database's own answer follows. The sweep runs on the
   * first answer, so it must never send a card (or decide a mark) from that copy. The stand-in database answers listeners only from the
   * database, so the list is wrapped here: first the older copy (fromCache), 1.5 seconds later the database. */
  const olderFirst = async (s, colls, older) => {
    await s.page.addInitScript(([colls, stale]) => {
      try { localStorage.clear(); } catch (e) { /* a full load: each list opens with its listener, as on a phone that kept a copy */ }
      const q = firebase.firestore().collection('people'), QP = Object.getPrototypeOf(q), real = QP.onSnapshot;
      QP.onSnapshot = function (a, b, c) {   // (next, error), or with { includeMetadataChanges: true } first, as js/store.js follow asks for the whole lists
        if (colls.indexOf(this.coll) < 0 || (this.filters || []).length) return real.call(this, a, b, c);
        const cb = typeof a === 'function' ? a : b;
        const self = this, pre = this.coll + '/'; let off = null, stop = false;
        setTimeout(() => { if (stop) return; const docs = Object.keys(stale).filter(k => k.indexOf(pre) === 0 && k.indexOf('/', pre.length) < 0).map(k => ({ id: k.slice(pre.length), data: () => JSON.parse(JSON.stringify(stale[k])) }));
          const ch = docs.map(d => ({ type: 'added', doc: d })); cb({ docs: docs, metadata: { fromCache: true, hasPendingWrites: false }, docChanges: () => ch }); }, 0);
        setTimeout(() => { if (!stop) off = real.call(self, a, b, c); }, 1500);
        return function () { stop = true; if (off) off(); };
      };
    }, [colls, older]);
    await s.page.reload(); await s.page.waitForSelector('.app', { timeout: 8000 });
    await sleep(s, 2600); await s.settle(); await sleep(s, 400); await s.settle();
  };
  const exceptMark = o => { const c = JSON.parse(JSON.stringify(o || {})); delete c.employed; delete c._at; return JSON.stringify(c); };
  const noTalk = async (s, was) => !Object.keys(await s.docsNow()).some(k => k.startsWith('history/') && !was[k]) && await noUndo(s) && !(await s.denied()).length && s.errs.length === 0;

  // (f) An older copy of the cards: since this phone last looked, Ruan corrected his cellphone and ticked "more than one service a day"
  const dbF = JSON.parse(JSON.stringify(before));
  dbF['people/p08'].mobile = '082 555 0808'; dbF['people/p08'].serveMany = true;
  check(before['people/p08'].mobile !== '082 555 0808' && before['people/p08'].serveMany !== true, 'G1 (f) set-up: the phone’s copy has Ruan’s old cellphone and no tick');
  s = await session('linda.pillay@example.com', dbF);
  await olderFirst(s, ['people'], before);
  docs = await s.docsNow();
  check(EMPLOYED.split(',').every(id => docs['people/' + id].employed === true) && !docs['people/p01'].employed && !docs['people/p14'].employed,
    'G1 (f) an older copy of the cards: the seven employed cards carry the mark');
  check(docs['people/p08'].mobile === '082 555 0808' && docs['people/p08'].serveMany === true, '…Ruan’s cellphone and his tick are the database’s, not the old copy’s');
  const changedF = Object.keys(dbF).filter(k => k.startsWith('people/')).filter(k => exceptMark(docs[k]) !== exceptMark(dbF[k]));
  check(!changedF.length, '…every card is as the database had it in every other field' + (changedF.length ? ': ' + changedF.slice(0, 3).join(', ') : ''));
  const pwF = await peopleWrites(s);
  check(pwF.length === 7 && pwF.every(w => w.length === 1) && pwF.map(w => w[0]).sort().join() === EMPLOYED.split(',').map(id => 'people/' + id).join(),
    '…one write for each of the seven, and for no other record (' + pwF.length + ')');
  check(await noTalk(s, dbF) && !Object.keys(docs).some(k => k.startsWith('audit/') && /employed/i.test(JSON.stringify(docs[k]))),
    '…quietly: no version, no line in the log, no Undo bar, nothing refused, no errors' + (s.errs.length ? ': ' + s.errs.slice(0, 2).join(' | ') : ''));
  check(await staffIds(s) === EMPLOYED, '…and the Administrator’s phone names the seven');
  const getsF = Object.keys(await s.page.evaluate(() => window.__fake.serverGets)).filter(k => /^(people|details)\/[^/]+$/.test(k)).sort();
  check(getsF.join() === EMPLOYED.split(',').map(id => 'details/' + id).concat(EMPLOYED.split(',').map(id => 'people/' + id)).join(), '…two reads for each card put right (its card and its staff details), and no others (' + getsF.length + ')');
  await s.close();

  // (g) An older copy of the staff details: the copy still has Nomvula on the staff and not Sam; the database took Nomvula off and set
  // Sam up, and an up-to-date app wrote both marks
  const dbG = JSON.parse(JSON.stringify(afterA));
  delete dbG['details/p07'].staff; delete dbG['people/p07'].employed;
  dbG['details/p19'].staff = { category: 'Support Staff', start: '2026-01-01', workDays: '' }; dbG['people/p19'].employed = true;
  check(!!afterA['details/p07'].staff && !afterA['details/p19'].staff, 'G1 (g) set-up: the phone’s copy of the staff details has Nomvula on the staff, not Sam');
  s = await session('linda.pillay@example.com', dbG);
  await olderFirst(s, ['details'], afterA);
  docs = await s.docsNow();
  check(!(await peopleWrites(s)).length, 'G1 (g) an older copy of the staff details: no card is written at all');
  check(!docs['people/p07'].employed && docs['people/p19'].employed === true && (await staffIds(s)).split(',').includes('p19') && !(await staffIds(s)).split(',').includes('p07'),
    '…both marks are still right once the database has answered (Nomvula none, Sam employed)');
  check(await noTalk(s, dbG), '…and nothing said, nothing refused, no errors' + (s.errs.length ? ': ' + s.errs.slice(0, 2).join(' | ') : ''));
  await s.close();

  // (h) A card that is gone: Lerato looks wrong on the phone's copy, but has been deleted from the database
  const dbH = JSON.parse(JSON.stringify(before));
  delete dbH['people/p06']; delete dbH['details/p06'];
  s = await session('linda.pillay@example.com', dbH);
  await olderFirst(s, ['people', 'details'], before);
  docs = await s.docsNow();
  const left = EMPLOYED.split(',').filter(id => id !== 'p06');
  check(!docs['people/p06'] && !docs['details/p06'] && !(await peopleWrites(s)).some(w => w.includes('people/p06')), 'G1 (h) a card that is gone from the database is not made again');
  check(left.every(id => docs['people/' + id].employed === true) && (await peopleWrites(s)).length === left.length, '…the other six cards are still put right, one write each');
  check(await noUndo(s) && s.errs.length === 0 && !(await s.denied()).some(x => /people\//.test(x)), '…and nothing is said to the user' + (s.errs.length ? ': ' + s.errs.slice(0, 2).join(' | ') : ''));
  await s.close();

  /* ---------- F1 (b), (c) and a Pastor: the same employed staff on every office phone ---------- */
  s = await session('sipho.dlamini@example.com', afterA);
  await s.settle();
  check(await staffIds(s) === adminStaff, 'F1 (b) a Roster coordinator, on that database: Store.staffIds() is the Administrator’s (' + adminStaff + ')');
  const sv = await s.page.evaluate(() => { const svc = Store.list('services'), ev = svc.find(x => x.id === 'sv10'); return { am: svc.find(x => x.date === ev.date && x.id !== 'sv10').id, pm: ev.id }; });
  const over = await s.page.evaluate(sv => {
    const extra = [{ id: 'oA', serviceId: sv.am, positionId: 'sound', personId: 'p08', status: 'pending' }, { id: 'oB', serviceId: sv.pm, positionId: 'sound', personId: 'p08', status: 'pending' },
      { id: 'oC', serviceId: sv.am, positionId: 'door', personId: 'p19', status: 'pending' }, { id: 'oD', serviceId: sv.pm, positionId: 'door', personId: 'p19', status: 'pending' }];
    const x = Store.rosterExtras();
    return RosterCore.overcommitted({ people: Store.list('people'), positions: Store.list('positions'), skills: Store.list('skills'), services: Store.list('services'), assignments: extra, groups: Store.list('groups'), staffIds: x.staffIds, rosterDouble: x.rosterDouble });
  }, sv);
  check(!over.p08 && !!over.p19, '…RosterCore.overcommitted with the screens’ own data doesn’t name Ruan (employed) at two services on one day; a volunteer there is named');
  const tpBefore = (await writesTo(s, /^teamPools\//)).length;
  await s.go('rosters'); await s.page.waitForSelector('.ro-bar'); await sleep(s, 2600); await s.settle();
  await s.page.evaluate(() => RosterHelpers.syncPools()); await s.settle();   // what the office phone does after any change (Store.onChange)
  docs = await s.docsNow();
  check((await writesTo(s, /^teamPools\//)).length === tpBefore && JSON.stringify(docs['teamPools/tech']) === JSON.stringify(afterA['teamPools/tech']),
    '…opening Rosters leaves Technical’s list exactly as the Administrator wrote it (no write)');
  check(s.errs.length === 0, '…with no errors' + (s.errs.length ? ': ' + s.errs.slice(0, 2).join(' | ') : ''));
  await s.close();
  s = await session('grace.ndlovu@example.com', afterA); await s.settle();
  check(await staffIds(s) === adminStaff, 'F1 (c) Children’s ministry: the same employed staff');
  await s.close();
  s = await session('thandi.mokoena@example.com', afterA); await s.settle(); await sleep(s, 300); await s.settle();
  check(await staffIds(s) === adminStaff && !(await peopleWrites(s)).length, '…a Pastor: the same, from the staff details, and nothing to put right');
  await s.close();

  /* ---------- F1 (d): a person corrects their own details; the mark stays ---------- */
  const fix = (s, mobile) => s.page.evaluate(m => { const me = JSON.parse(JSON.stringify(Store.get('people', Store.myIds()[0]))); me.mobile = m; Store.put('people', me); }, mobile);
  s = await session('ruan.botha@example.com', afterA); await s.settle();
  await fix(s, '082 999 0808'); await s.settle();
  docs = await s.docsNow();
  check(docs['people/p08'].mobile === '082 999 0808' && docs['people/p08'].employed === true && !(await s.denied()).length && !docs['details/p08'].employed,
    'F1 (d) an employed member (Ruan) corrects his cellphone number: saved, nothing refused, the mark still there');
  await s.close();
  s = await session('tim.jacobs@example.com', afterA); await s.settle();
  await fix(s, '082 999 1414'); await s.settle();
  docs = await s.docsNow();
  check(docs['people/p14'].mobile === '082 999 1414' && !docs['people/p14'].employed && !(await s.denied()).length, '…a volunteer the same, and no mark appears');
  await s.close();

  /* ---------- F1 (e): an Administrator changes Leave's staff details; the mark follows in the same save ---------- */
  s = await session('linda.pillay@example.com', afterA); await s.settle(); await sleep(s, 300); await s.settle();
  const save = (s, id, change) => s.page.evaluate(([id, change]) => {
    const p = JSON.parse(JSON.stringify(Store.get('people', id)));
    if (change === 'staff') p.staff = { category: 'Support Staff', start: '2026-01-01', workDays: '' };
    if (change === 'admin') p.staff.category = 'Administrator';
    if (change === 'off') delete p.staff;
    Store.put('people', p);
  }, [id, change]);
  const sameSave = async (id, change, want, label) => {
    const n = (await peopleWrites(s)).length;
    await save(s, id, change); await s.settle();
    const d = await s.docsNow(), w = (await peopleWrites(s)).slice(n);
    check(w.length === 1 && w[0].join() === 'people/' + id && (d['people/' + id].employed === true) === want && !d['details/' + id].employed && (await staffIds(s)).split(',').includes(id) === want, label);
  };
  await sameSave('p19', 'staff', true, 'F1 (e) set up in Leave (Sam, Support Staff): the mark in the same save, and Sam is employed staff');
  await sameSave('p06', 'admin', false, '…Lerato’s Leave category becomes Administrator: the mark goes, in the same save');
  await sameSave('p07', 'off', false, '…Nomvula taken off the staff: the mark goes, in the same save');
  docs = await s.docsNow();
  check(!Object.keys(docs).filter(k => k.startsWith('history/')).some(k => (docs[k].fields || []).includes('employed')), '…and no version names the mark (it is worked out, like the directory)');
  ['directory/', 'names/', 'pickNames/', 'contacts/', 'messages/'].forEach(pre => check(!Object.keys(docs).some(k => k.startsWith(pre) && docs[k] && Object.prototype.hasOwnProperty.call(docs[k], 'employed')), '…the mark is copied nowhere else: ' + pre.slice(0, -1)));
  await s.close();

  /* ---------- F2: Store.setServeDouble and its friends, through the real Store (live) ---------- */
  s = await session('linda.pillay@example.com', afterA); await s.settle(); await sleep(s, 300); await s.settle();
  const det14 = JSON.stringify(afterA['details/p14']);
  check(await refusal(s, () => Store.setServeDouble('p14', true)) === '', 'F2 Store.setServeDouble: an Administrator lists a volunteer (Tim)');
  await s.settle();
  docs = await s.docsNow();
  let hist = null;
  for (let i = 0; i < 40 && !hist; i++) { docs = await s.docsNow(); hist = Object.keys(docs).filter(k => k.startsWith('history/')).map(k => docs[k]).find(h => h.rid === 'p14' && (h.fields || []).includes('serveDouble')); if (!hist) await sleep(s, 100); }
  check(docs['people/p14'].serveDouble === true && JSON.stringify(docs['details/p14']) === det14, '…people/p14.serveDouble is true; details untouched');
  check(!!hist && await s.page.evaluate(f => I18n.t(History.listFields(f)), hist.fields) === 'Happy to cover', '…and the version says “Happy to cover”');
  // F3: an Administrator's Undo takes them off again
  await s.page.waitForSelector('#undo-bar [data-undo]', { timeout: 6000 }).catch(() => null);
  const undoBtn = await s.page.$('#undo-bar:not([hidden]) [data-undo]');
  if (undoBtn) await undoBtn.click();
  await s.settle(); docs = await s.docsNow();
  check(!!undoBtn && docs['people/p14'].serveDouble !== true, 'F3 an Administrator lists someone, and Undo takes them off again');
  check(await refusal(s, () => Store.setServeDouble('p22', false)) === '', '…an Administrator takes Ayanda off');
  await s.settle();
  await s.page.waitForSelector('#undo-bar [data-undo]', { timeout: 6000 }).catch(() => null);
  const undo2 = await s.page.$('#undo-bar:not([hidden]) [data-undo]');
  if (undo2) await undo2.click();
  await s.settle(); docs = await s.docsNow();
  check(!!undo2 && docs['people/p22'].serveDouble === true, '…and Undo puts her back on');
  // setConflict: both positions in one write; Store.rosterExtras follows the switch
  let n = (await writesTo(s, /^positions\//)).length;
  check(await refusal(s, () => Store.setConflict('door', 'proj', true)) === '', 'F2 Store.setConflict: an Administrator sets a pair');
  await s.settle(); docs = await s.docsNow();
  let pwx = (await writesTo(s, /^positions\//)).slice(n);
  check(pwx.length === 1 && pwx[0].filter(p => /^positions\//.test(p)).sort().join() === 'positions/door,positions/proj' && docs['positions/door'].clash.includes('proj') && docs['positions/proj'].clash.includes('door'), '…both positions in one write');
  n = (await writesTo(s, /^positions\//)).length;
  await s.page.evaluate(() => Store.setConflict('door', 'proj', false)); await s.settle(); docs = await s.docsNow();
  pwx = (await writesTo(s, /^positions\//)).slice(n);
  check(pwx.length === 1 && !(docs['positions/door'].clash || []).includes('proj') && !(docs['positions/proj'].clash || []).includes('door'), '…and clears it, both in one write');
  check(await s.page.evaluate(() => Store.rosterExtras().rosterDouble) === false, 'F2 Store.rosterExtras(): the switch is off until it is set');
  await s.page.evaluate(() => Store.setSettings({ rosterDouble: true })); await s.settle(); docs = await s.docsNow();
  check(await s.page.evaluate(() => Store.rosterExtras().rosterDouble) === true && docs['settings/church'].rosterDouble === true, '…on once settings/church.rosterDouble is true');
  await s.page.evaluate(() => Store.setSettings({ rosterDouble: false })); await s.settle();
  check(await s.page.evaluate(() => Store.rosterExtras().rosterDouble) === false, '…and off again');
  // The Library's Store.setCover still saves a book's cover picture
  await s.page.evaluate(() => Store.need('books')); await s.settle();   // the Library asks for its books when it opens
  const bookId = await s.page.evaluate(() => Store.put('books', { title: 'A made-up book', author: 'Nobody', copies: 1 }).id); await s.settle();
  await s.page.evaluate(id => Store.setCover(id, 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg=='), bookId); await s.settle();
  docs = await s.docsNow();
  check(!!(docs['books/' + bookId] || {}).cover, '…saving a book cover in the Library still works (Store.setCover is the Library’s)');
  await s.page.context().setOffline(true); await sleep(s, 200);
  check(/view only|offline|didn’t work/i.test(await refusal(s, () => Store.setConflict('door', 'proj', true))) || (await refusal(s, () => Store.setConflict('door', 'proj', true))) !== '', 'F2 setConflict is refused offline');
  await s.page.context().setOffline(false); await sleep(s, 300); await s.settle();
  docs = await s.docsNow();
  check(!(docs['positions/door'].clash || []).includes('proj'), '…and nothing was saved or left waiting');
  const afterF2 = docs;
  await s.close();

  // A Roster coordinator: sets and clears a conflict; can't list anyone as happy to cover
  s = await session('sipho.dlamini@example.com', afterF2); await s.settle();
  n = (await writesTo(s, /^positions\//)).length;
  check(await refusal(s, () => Store.setConflict('greet', 'keys', true)) === '', 'F2 a Roster coordinator sets a conflict');
  await s.settle(); pwx = (await writesTo(s, /^positions\//)).slice(n);
  check(pwx.length === 1 && pwx[0].filter(p => /^positions\//.test(p)).length === 2, '…both positions in one write');
  await s.page.evaluate(() => Store.setConflict('greet', 'keys', false)); await s.settle(); docs = await s.docsNow();
  check(!(docs['positions/greet'].clash || []).includes('keys'), '…and clears it');
  check(await refusal(s, () => Store.setServeDouble('p14', true)) !== '' && (await s.docsNow())['people/p14'].serveDouble !== true, 'F2 a Roster coordinator can’t list anyone as happy to cover');
  await s.close();

  // A department's leader (Tim leads Technical) and a volunteer can't set a conflict; Tim's own yes and no
  s = await session('tim.jacobs@example.com', afterF2); await s.settle();
  check(await refusal(s, () => Store.setConflict('sound', 'proj', true)) !== '', 'F2 setConflict: a department’s leader (Tim, Technical) is refused');
  n = (await peopleWrites(s)).length;
  const detTim = JSON.stringify((await s.docsNow())['details/p14']);
  check(await refusal(s, () => Store.setServeMany(true)) === '', 'F2 Store.setServeMany: a person’s own yes');
  await s.settle(); docs = await s.docsNow();
  let mw = (await peopleWrites(s)).slice(n);
  check(docs['people/p14'].serveMany === true && mw.length === 1 && mw[0].join() === 'people/p14' && JSON.stringify(docs['details/p14']) === detTim, '…one write of their card, details untouched');
  await s.page.evaluate(() => Store.setServeMany(false)); await s.settle(); docs = await s.docsNow();
  check(docs['people/p14'].serveMany === false, '…and their no');
  await s.page.context().setOffline(true); await sleep(s, 200);
  await s.page.evaluate(() => Store.setServeMany(true)); await sleep(s, 200);
  const waiting = await s.page.evaluate(() => Store.waiting().length);
  check(waiting > 0 && (await s.docsNow())['people/p14'].serveMany === false, '…offline, it waits like their other details');
  n = (await peopleWrites(s)).length;
  await s.page.context().setOffline(false);   // (the app sends a second and a half later, and a moment more to settle which open tab does it)
  await s.page.waitForFunction(() => !Store.waiting().length, null, { timeout: 10000 }).catch(() => {}); await s.settle();
  mw = (await peopleWrites(s)).slice(n);
  check((await s.docsNow())['people/p14'].serveMany === true && mw.filter(w => w.includes('people/p14')).length === 1, '…and is sent once back online');
  check(await refusal(s, () => Store.setServeDouble('p14', true)) === 'Only an Administrator can list someone as happy to cover.', 'F2 a person can’t list themselves: the Store refuses with its plain message');
  check(await s.page.evaluate(() => firebase.firestore().doc('people/p14').update({ serveDouble: true }).then(() => 'saved', e => e.code)) === 'permission-denied', '…and a hand-made request is refused by the rules');
  await s.close();
  s = await session('kavi.govender@example.com', afterF2); await s.settle();
  check(await refusal(s, () => Store.setConflict('tea', 'read', false)) !== '', 'F2 setConflict: a volunteer is refused');
  await s.close();

  // F3: Ayanda takes herself off happy to cover: saved, no Undo offered, nothing refused
  s = await session('ayanda.nkosi@example.com', afterF2); await s.settle();
  check(await refusal(s, () => Store.setServeDouble('p22', false)) === '', 'F2 the person takes themselves off (Ayanda)');
  await s.settle(); await sleep(s, 3200);
  docs = await s.docsNow();
  check(docs['people/p22'].serveDouble === false, '…false on the database');
  check(await noUndo(s) && !(await s.denied()).length && s.errs.length === 0, 'F3 …and no Undo is offered, and nothing is refused');
  await s.close();

  /* ---------- the demo: the same Store calls without Firebase ---------- */
  let context = null, page = null;
  const demoAs = async id => {
    if (context) await context.close();
    context = await browser.newContext({ serviceWorkers: 'block' }); page = await context.newPage();
    await page.route(u => !u.href.startsWith('http://127.0.0.1'), r => r.abort());
    await page.goto(BASE + '?demo'); await page.selectOption('#si-any', id); await page.click('[data-act="hub:signinany"]'); await page.waitForSelector('.app');
  };
  await demoAs('p01');
  const dm = await page.evaluate(async () => {
    const out = { staff: Store.staffIds().join() };
    await Store.setServeDouble('p14', true); out.listed = Store.get('people', 'p14').serveDouble === true;
    const p = JSON.parse(JSON.stringify(Store.get('people', 'p19'))); p.staff = { category: 'Support Staff', start: '2026-01-01', workDays: '' }; Store.put('people', p);
    out.marked = Store.get('people', 'p19').employed === true;
    await Store.setConflict('door', 'proj', true); out.clash = (Store.get('positions', 'door').clash || []).includes('proj') && (Store.get('positions', 'proj').clash || []).includes('door');
    return out;
  });
  check(dm.staff === EMPLOYED && dm.listed && dm.marked && dm.clash, 'the demo, as the Administrator: the same employed staff; Store.setServeDouble lists Tim; setting Sam up in Leave marks him; a conflict on both positions');
  await demoAs('p05');
  check(await page.evaluate(() => Store.staffIds().join()) === EMPLOYED, 'the demo, as the Roster coordinator: the same employed staff, from the mark');
  await demoAs('p22');
  const ay = await page.evaluate(async () => {
    const no = await Store.setServeDouble('p22', true).then(() => '', e => e.message);
    await Store.setServeDouble('p22', false);
    return { no, off: Store.get('people', 'p22').serveDouble === false };
  });
  check(ay.off && ay.no === 'Only an Administrator can list someone as happy to cover.', 'the demo: Ayanda can’t put herself back on, and takes herself off');
  await demoAs('p14');
  check(await page.evaluate(() => Store.setServeDouble('p14', true).then(() => '', e => e.message)) === 'Only an Administrator can list someone as happy to cover.', 'the demo: a person can’t list themselves');
  await context.close();
};
