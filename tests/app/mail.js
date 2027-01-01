/* Church & Trellis – browser test, part: the pages Email a group and Email volunteers (js/people/mail.js). They show while
 * Store.mailQueue is there (on since 29 Dec 2026); the checks of "not switched on" take it away. The Store itself is tested in tests/app/mail-store.js,
 * who may do what in the database in tests/rules.test.mjs. One part of tests/app.test.js (PARTS=mail). */
'use strict';
module.exports = async function (ctx) {
  const { check, finish, seedDocs, session, fs, path, ROOT } = ctx;
  console.log('Email a group and Email volunteers:');
  const OFFICE = 'linda.pillay@example.com', ROSTERS = 'sipho.dlamini@example.com', MEMBER = 'tim.jacobs@example.com', KIDS = 'grace.ndlovu@example.com', ATTENDER = 'jason.naidoo@example.com';
  const PHONE = { width: 390, height: 844 };
  const clone = o => JSON.parse(JSON.stringify(o));
  const today = new Intl.DateTimeFormat('en-CA').format(new Date()), now = new Date().toISOString();   // the day on this computer, as the app's browser counts it: not the UTC date
  const consent = (d, id, person) => { d['consents/' + id] = { personId: person, purpose: 'Email', given: true, givenAt: today, method: 'form' }; };

  /** The made-up church, with an office address, a saved search, and a child and someone who did not agree among those who serve. */
  function church() {
    const d = seedDocs();
    d['settings/church'].emailOffice = 'office@example.com';
    d['settings/church'].smartLists = [{ id: 'sl1', name: 'Made-up Jacobs household', match: 'all', logic: '', filters: [{ field: 'name', op: 'has', value: 'Jacobs' }] }];
    d['skills/kchild'] = { personId: 'p28', positionId: 'door' };
    d['people/p28'].email = 'made.up.child@example.com'; consent(d, 'cchild', 'p28');   // under 18, with an address and a consent: still never
    d['skills/knone'] = { personId: 'p27', positionId: 'door' };   // agreed to nothing
    d['settings/church'].modules.archive = true;
    d['archive/am1'] = { title: 'Made-up minutes', cat: 'minutes', date: today, access: 'office', file: { name: 'made-up-minutes.pdf', type: 'application/pdf', size: 14, parts: 1 } };
    d['archive/am1/parts/0'] = { data: Buffer.from('made-up minute').toString('base64') };
    return d;
  }
  const open = async (email, docs, opts) => { const s = await session(email, docs, opts); await s.page.waitForTimeout(2500); await s.settle(); return s; };
  const switchOff = s => s.page.evaluate(() => { delete Store.mailQueue; Hub.render(); });
  const goMail = async (s, tab) => { await s.go('people/mail' + (tab ? '/' + tab : '')); await s.page.waitForSelector('#em-page'); await s.page.waitForFunction(() => !/Loading…/.test(document.querySelector('#em-page').textContent), null, { timeout: 15000 }); };
  const main = s => s.page.evaluate(() => document.querySelector('main').textContent);
  const count = (s, sel) => s.page.evaluate(q => document.querySelectorAll(q).length, sel);
  const tap = async (s, sel) => { await s.page.click(sel); await s.page.waitForTimeout(40); };
  const sends = d => Object.keys(d).filter(k => /^mailOut\/(?!day$)[^/]+$/.test(k));
  const listed = (d, key) => Object.keys(d).filter(k => k.startsWith(key + '/to/')).reduce((a, k) => a.concat(d[k].list), []).reduce((a, x) => a.concat([x.i], x.also || []), []);
  const write = async (s, subject, text) => { await s.page.fill('#em-subject', subject); await s.page.fill('#em-text', text); };
  const send = async s => {
    await tap(s, '[data-act="people:mailsend"]'); await s.page.waitForSelector('#modal [data-act="people:mailgo"]');
    const said = await s.page.textContent('#modal .dlg-body');
    await tap(s, '#modal [data-act="people:mailgo"]'); await s.page.waitForFunction(() => location.hash === '#/people/mail/sent', null, { timeout: 15000 }); await s.settle();
    return said;
  };
  /** Nothing pushes a phone sideways: the page, its panels and, when one is open, the window. */
  const fits = s => s.page.evaluate(() => {
    const out = [], narrow = (x, name) => { if (x.scrollWidth > x.clientWidth + 1) out.push(name); };
    if (document.documentElement.scrollWidth > window.innerWidth) out.push('page ' + document.documentElement.scrollWidth);
    document.querySelectorAll('#em-page .panel').forEach((x, i) => narrow(x, 'panel ' + i));
    const b = document.querySelector('#modal .dlg-body'); if (b) narrow(b, 'window');
    return out.join(', ');
  });
  // GitHub's fonts are a little wider than these: letters about 5% wider
  const widen = s => s.page.addStyleTag({ content: 'body * { letter-spacing: .03em !important }' });

  /* ---------- switched off: nobody sees any of it ---------- */
  const off = church();
  off['details/p14'].emailBounced = off['people/p14'].email;
  off['mailOut/mlwait'] = { kind: 'group', subject: 'Made up', text: 'Hello', lang: 'en', group: { kind: 'serving', id: '', name: 'Everyone who serves' }, by: 'p05', byName: 'Sipho Dlamini', n: 3, of: 3, file: null, status: 'waiting', why: '', sent: 0, fail: [], days: {}, cur: '', createdAt: now, rc: true };
  delete off['settings/church'].emailOffice;
  for (const [email, who] of [[OFFICE, 'an Administrator'], [ROSTERS, 'a Roster coordinator']]) {
    const s = await open(email, clone(off));
    check(await s.page.evaluate(() => typeof Store.mailQueue === 'function'), 'the Store gives the pages mailQueue: email is on, for ' + who);
    await switchOff(s);
    await s.go('people'); const a = await count(s, 'main a[href="#/people/mail"]');
    await s.go('people/mail'); const b = await count(s, '#em-page'); await s.go('people/mail/sent'); const c = await count(s, '#em-page');
    await s.go('people/p/p14'); const d = await count(s, '[data-act="people:mailbounce"], [data-act="people:mailworks"]');
    await s.go('people/search'); await tap(s, '[data-act="people:savedrun"][data-id="sl1"]').catch(() => {}); const e = await count(s, '[data-act="people:advmail"]');
    await s.go('home'); const f = /came back|waiting for the church office/.test(await main(s));
    check(!a && !b && !c && !d && !e && !f, 'email not switched on, ' + who + ': no page, no menu entry, no button, nothing on a person’s page, no To do line ' + JSON.stringify([a, b, c, d, e, f]));
    await finish(s);
  }

  /* ---------- a Roster coordinator before any Administrator's app has kept the list ---------- */
  let s = await open(ROSTERS, church());
  await s.go('people');
  check(await count(s, 'main a[href="#/people/mail"]') === 1 && /Email volunteers/.test(await main(s)), 'a Roster coordinator has People → Email volunteers');
  await goMail(s);
  check(/needs to open Church & Trellis once/.test(await main(s)) && !await count(s, '[data-act="people:mailsend"]') && !await count(s, '#em-subject'), 'with no list yet she is told who must open the app first, and cannot send');
  await finish(s);

  /* ---------- the office: write, preview, send ---------- */
  s = await open(OFFICE, church());
  await s.page.waitForFunction(() => !!window.__fake.docs['mailRoll/all'], null, { timeout: 20000 });
  await s.page.setViewportSize(PHONE); await s.go('people');
  await tap(s, 'main .page-head details.menu summary');
  check(/Email a group/.test(await s.page.textContent('main .page-head details.menu')), 'an Administrator has People → ☰ → Email a group');
  await tap(s, 'main a[href="#/people/mail"]'); await goMail(s);
  check(await count(s, '[data-act="people:mailsend"][disabled]') === 1, 'no group chosen: nothing can be sent');
  await tap(s, '[data-act="people:mailpick"][data-k="partners"]');
  const w = await s.page.evaluate(() => { const x = Store.mailWho({ kind: 'partners', id: '' }, { kind: 'group' }); return { n: x.to.reduce((a, t) => a + 1 + (t.also || []).length, 0), consent: x.out.consent.map(i => Hub.name(Store.get('people', i))), lines: x.to.length }; });
  check(w.n > 0 && new RegExp(w.n + ' will get it').test(await main(s)) && (await s.page.textContent('[data-act="people:mailsend"]')).includes('Send to ' + w.n + ' people'), 'Church Partners: how many will get it, as the Store counts them (' + w.n + ')');
  const reasons = await count(s, '[data-act="people:mailwhy"]');
  if (w.consent.length) {
    await tap(s, '[data-act="people:mailwhy"][data-k="consent"]');
    const names = await s.page.textContent('.em-names');
    check(w.consent.every(n => names.includes(n)), 'a left-out chip opens its names (' + w.consent.length + ' did not agree)');
  } else check(reasons > 0, 'left-out chips are shown');
  await tap(s, '[data-act="people:mailsend"]');
  check(/Write a subject and a message/.test(await main(s)) && !await count(s, '#modal [data-act="people:mailgo"]'), 'no subject or message: asked for, and nothing sent');
  await write(s, 'Made-up news for {firstName}', 'Hello **{firstName}**\n\n- one');
  await s.page.setInputFiles('#em-file', { name: 'big.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(3 * 1024 * 1024 + 1, 1) });
  await s.page.waitForSelector('#em-fileerr:not([hidden])');
  check(/too big/.test(await s.page.textContent('#em-fileerr')) && !await count(s, '.em-file'), 'a file over 3 MB is refused, with why');
  await s.page.setInputFiles('#em-file', { name: 'made-up.txt', mimeType: 'text/plain', buffer: Buffer.from('a made-up file') });
  await s.page.waitForSelector('.em-file');
  check(await s.page.inputValue('#em-subject') === 'Made-up news for {firstName}', 'attaching a file keeps what was written');
  await tap(s, '[data-act="people:mailpreview"]');
  const preview = await s.page.textContent('#modal .dlg-body');
  check(/Made-up news for Linda/.test(preview) && /made-up\.txt/.test(preview) && /each person gets their own link here/.test(preview) && /Sent by Christ Church Howick/.test(preview) && !/stop\.html/.test(preview), 'the preview shows the name filled in, the file, the last lines and where the link will stand');
  check(await fits(s) === '', 'the preview fits a phone ' + await fits(s));
  await tap(s, '#modal .dlg-foot [data-act="hub:close"]');
  const said = await send(s);
  let docs = await s.docsNow(), key = sends(docs)[0], rec = docs[key];
  check(new RegExp(w.lines + ' today').test(said) && /Send\?/.test(said), 'before sending, a window says how many go today: ' + said);
  check(sends(docs).length === 1 && rec.status === 'waiting' && rec.group.kind === 'partners' && rec.n === w.n && rec.by === 'p01' && rec.subject === 'Made-up news for {firstName}' && !rec.rc, 'Church Partners end to end: one send, waiting for the robot');
  check(listed(docs, key).length === w.n && !!docs[key + '/file/0'] && rec.file.name === 'made-up.txt', 'its lists hold everyone, and the file went with it');
  let t = await main(s);
  check(t.includes('Made-up news') && /Waiting for the robot – usually within a few hours/.test(t) && t.includes('Church Partners'), 'Sent shows it, waiting for the robot');
  await tap(s, '.em-card details.menu summary'); await tap(s, '.em-card [data-act="people:mailstop"]'); await tap(s, '#modal [data-act="people:mailstopyes"]');
  await s.page.waitForFunction(k => window.__fake.docs[k].status === 'stopped', key, { timeout: 15000 }); await s.settle();
  docs = await s.docsNow();
  check(await s.page.textContent('#toast') === 'Stopped' && /Stopped/.test(await main(s)) && !Object.keys(docs).some(k => k.startsWith(key + '/to/')), 'Stop sending: stopped, and its lists are deleted');

  // A volunteer position as a group
  await goMail(s);
  await tap(s, '[data-act="people:mailopen"][data-k="volunteers"]');
  await tap(s, '[data-act="people:mailpick"][data-k="department"][data-id="welcome"]');
  await tap(s, '[data-act="people:mailpick"][data-k="position"][data-id="door"]');
  t = await s.page.textContent('#em-page');
  check(/will get it/.test(t) && await count(s, '[data-act="people:mailparents"]') === 1, 'a position: counted, and with a child in it the office may send to the parents instead');
  await write(s, 'Made-up door rota', 'Hello');
  await tap(s, '[data-act="people:mailarchive"]'); await tap(s, '#modal [data-act="people:mailcopy"][data-id="am1"]');
  await s.page.waitForSelector('.em-file');
  check(/made-up-minutes\.pdf/.test(await s.page.textContent('.em-file')), 'a file from the Archive is copied onto the email');
  await send(s); docs = await s.docsNow();
  key = sends(docs).filter(k => docs[k].subject === 'Made-up door rota')[0];
  check(!!docs[key + '/file/0'] && Buffer.from(docs[key + '/file/0'].data, 'base64').toString() === 'made-up minute' && Object.keys(docs).some(k => k.startsWith('audit/') && /Attached an Archive record/.test(docs[k].action || docs[k].what || docs[k].text || '')), 'the copy goes with it, and attaching a restricted record is logged');
  check(docs[key].group.kind === 'position' && docs[key].group.id === 'door' && listed(docs, key).length > 0 && !listed(docs, key).includes('p28') && !listed(docs, key).includes('p27'), 'sent to the position: never the child, never someone who did not agree');

  // A saved search as a group, and the parents chip
  await goMail(s);
  await tap(s, '[data-act="people:mailopen"][data-k="saved"]'); await tap(s, '[data-act="people:mailpick"][data-k="saved"][data-id="sl1"]');
  const under = await s.page.evaluate(() => { const ids = Store.find('people', p => /Jacobs/.test(p.lastName) && p.active !== false).map(p => p.id); return { plain: Store.mailWho({ kind: 'saved', id: 'sl1', ids }), parents: Store.mailWho({ kind: 'saved', id: 'sl1', ids }, { parents: true }) }; });
  check(under.plain.out.minor.length > 0 && /Under 18 · /.test(await s.page.textContent('#em-page')), 'a saved search as a group: the under-18s are left out, and said so');
  await tap(s, '[data-act="people:mailparents"]');
  check(await count(s, '[data-act="people:mailparents"].on') === 1 && under.parents.out.minor.length < under.plain.out.minor.length && !/Under 18 · /.test(await s.page.textContent('#em-page')) === !under.parents.out.minor.length, 'Send to their parents instead: the children are swapped for parents who agreed');
  await write(s, 'Made-up household note', 'Hello');
  await send(s); docs = await s.docsNow();
  key = sends(docs).filter(k => docs[k].subject === 'Made-up household note')[0];
  check(docs[key].group.kind === 'saved' && docs[key].group.name === 'Made-up Jacobs household' && !listed(docs, key).some(i => under.plain.out.minor.includes(i)), 'the saved search is sent under its own name, to no child');

  // Advanced search → Email these people
  await s.go('people/search'); await tap(s, '[data-act="people:savedrun"][data-id="sl1"]');
  await s.page.waitForSelector('[data-act="people:advmail"]'); await tap(s, '[data-act="people:advmail"]');
  await s.page.waitForSelector('#em-page');
  check(/people you chose/.test(await main(s)) && /will get it/.test(await main(s)), 'Advanced search → Email these people opens Write with them');

  // Email came back
  await s.go('people/p/p14'); await tap(s, '.profile-btns details.menu summary'); await tap(s, '[data-act="people:mailbounce"]'); await s.settle();
  docs = await s.docsNow();
  check(docs['details/p14'] && docs['details/p14'].emailBounced === docs['people/p14'].email, 'Email came back keeps the address that failed on the person');
  await s.go('home');
  check(/1 email address came back/.test(await main(s)), 'and a To do line counts it');
  await s.go('people/p/p14'); await tap(s, '.profile-btns details.menu summary'); await tap(s, '[data-act="people:mailworks"]'); await s.settle();
  docs = await s.docsNow(); await s.go('home');
  check(!docs['details/p14'].emailBounced && !/came back/.test(await main(s)), 'Email is working again clears it');
  const kept = clone(docs);
  await finish(s);

  // The window before sending counts the emails still waiting ahead, from their lists
  const full = church();
  full['settings/church'].mailDaily = 50;
  full['mailOut/mlahead'] = { kind: 'group', subject: 'Made up, waiting', text: 'Hello', lang: 'en', group: { kind: 'serving', id: '', name: 'Everyone who serves' }, by: 'p01', byName: 'Linda Pillay', n: 50, of: 50, file: null, status: 'waiting', why: '', sent: 0, fail: [], days: {}, cur: '', createdAt: now };
  for (const n of [0, 1]) { const list = Array.from({ length: 25 }, (_, i) => ({ i: 'made' + n + '_' + i, e: 'made' + n + '_' + i + '@example.com', n: 'Made', k: 'x.y' })); full['mailOut/mlahead/to/' + n] = { list, e: list.map(x => x.e) }; }
  s = await open(OFFICE, full); await goMail(s);
  await tap(s, '[data-act="people:mailpick"][data-k="partners"]'); await write(s, 'Made up', 'Hello');
  await tap(s, '[data-act="people:mailsend"]'); await s.page.waitForSelector('#modal [data-act="people:mailgo"]');
  let said2 = await s.page.textContent('#modal .dlg-body');
  check(/^\d+ tomorrow\. Send\?$/.test(said2), 'with today’s limit taken by an email still waiting, the window says they go tomorrow: ' + said2);
  await tap(s, '#modal .dlg-foot [data-act="hub:close"]');
  check(sends(await s.docsNow()).length === 1, 'Cancel sends nothing');
  await s.page.context().setOffline(true); await s.page.evaluate(() => Hub.render());
  check(await count(s, '[data-act="people:mailsend"][disabled]') === 1 && /You are offline/.test(await main(s)), 'offline: the button is off and says why');
  await s.page.context().setOffline(false); await s.page.evaluate(() => Hub.render()); await s.settle();
  // the last answer is lost while the robot begins: we can't tell, so it is never offered again by itself
  await s.page.evaluate(() => { window.__fake.loseAnswer = ops => { const o = ops.filter(x => /^mailOut\/[^/]+$/.test(x.path) && x.data && x.data.status === 'waiting')[0]; if (!o) return false; window.__fake.docs[o.path].status = 'sending'; window.__fake.loseAnswer = null; return true; }; });
  await tap(s, '[data-act="people:mailsend"]'); await tap(s, '#modal [data-act="people:mailgo"]');
  await s.page.waitForSelector('#em-err', { timeout: 15000 }); await s.settle();
  check(/We can’t tell if this email is on its way/.test(await s.page.textContent('#em-err')) && !await count(s, '[data-act="people:mailsend"]') && await count(s, '.em-send a[href="#/people/mail/sent"]') === 1 && await s.page.inputValue('#em-subject') === 'Made up', 'the Store’s words are shown, Send gives way to “Look under Sent”, and what was written stays');
  await tap(s, '.em-send a[href="#/people/mail/sent"]'); await goMail(s);
  check(await count(s, '[data-act="people:mailsend"]:not([disabled])') === 1 && !await count(s, '#em-err'), 'once they have looked, sending again is their own choice');
  await finish(s);

  // Membership renewal offers “and by email” once email is on: its send is taken by the real Store
  s = await session(OFFICE, church(), { date: '2027-01-12T10:00:00' }); await s.page.waitForTimeout(2500); await s.settle();
  await s.go('people/renewal'); await tap(s, '[data-act="people:rnsend"]'); await s.page.waitForSelector('#rn-email:not([hidden])', { timeout: 8000 });
  await tap(s, '[data-act="people:rngosend"]'); await s.page.waitForFunction(() => Object.keys(window.__fake.docs).some(k => /^mailOut\/[^/]+$/.test(k) && window.__fake.docs[k].status === 'waiting'), null, { timeout: 15000 }); await s.settle();
  docs = await s.docsNow(); key = sends(docs)[0];
  check(docs[key].group.kind === 'partners' && /2027/.test(docs[key].subject) && listed(docs, key).length === docs[key].n && docs[key].n > 0, 'Membership renewal by email: a send to the Church Partners, waiting for the robot (' + docs[key].n + ')');
  await s.page.waitForFunction(() => (window.__fake.docs['settings/church'].renewal || {}).mailed === true, null, { timeout: 15000 }).catch(() => {});
  check((await s.docsNow())['settings/church'].renewal.mailed === true && await s.page.textContent('#toast') === 'Reminder sent' && !await count(s, '#modal > *'), '… and it says “Reminder sent” once the email is taken');
  await finish(s);

  /* ---------- a Roster coordinator, now that there is a list ---------- */
  s = await open(ROSTERS, clone(kept));
  await s.page.setViewportSize(PHONE); await goMail(s);
  const kinds = await s.page.evaluate(() => [...document.querySelectorAll('[data-act="people:mailpick"], [data-act="people:mailopen"]')].map(x => x.getAttribute('data-k')));
  check(kinds.length > 1 && kinds.every(k => k === 'serving' || k === 'department'), 'she sees only volunteer chips: everyone who serves and the departments ' + [...new Set(kinds)]);
  await tap(s, '[data-act="people:mailpick"][data-k="department"][data-id="welcome"]');
  check(await count(s, '[data-act="people:mailpick"][data-k="position"][data-id="door"]') === 1, 'under a department, its positions');
  await tap(s, '[data-act="people:mailpick"][data-k="serving"]');
  const hers = await s.page.evaluate(() => {
    const d = Store.mailData(), all = MailOut.members({ kind: 'serving', id: '' }, d), x = Store.mailWho({ kind: 'serving', id: '' });
    const got = x.to.reduce((a, t) => a.concat([t.k.split('.')[0]]), []), ids = x.to.reduce((a, t) => a.concat([t.i], t.also || []), []);
    return { of: x.of, ids, lines: got, left: all.filter(i => !ids.includes(i)).map(i => Hub.name(Store.get('people', i))), one: x.to.filter(t => !(t.also || []).length).map(t => ({ id: t.i, line: t.k.split('.')[0] }))[0], all };
  });
  t = await main(s);
  check(t.includes(hers.of + ' people serve here · ' + hers.ids.length + ' will get this email') && /ask the church office/.test(t), 'numbers only: ' + hers.of + ' serve, ' + hers.ids.length + ' will get it');
  check(hers.left.length >= 2 && hers.left.every(n => !t.includes(n)) && !await count(s, '[data-act="people:mailwhy"], [data-act="people:mailparents"], .em-names'), 'no name of anyone left out, no reason and no parents chip (' + hers.left.length + ' left out)');
  check(await fits(s) === '', 'her page fits a phone ' + await fits(s));
  // after her page is open: one person taps the stop link, and she puts someone new on a position
  const fresh = await s.page.evaluate(([serving, skip]) => {
    let found = '';   // the first one not serving yet who, once on the position, would get it
    Store.find('people', p => !serving.includes(p.id) && p.id !== skip && p.active !== false && p.familyRole !== 'child' && !!p.email).some(p => {
      Store.put('skills', { personId: p.id, positionId: 'door' });
      if (Store.mailWho({ kind: 'position', id: 'door' }).to.some(x => x.i === p.id)) { found = p.id; return true; }
      Store.remove('skills', Store.find('skills', k => k.personId === p.id && k.positionId === 'door')[0].id); return false;
    });
    return found;
  }, [hers.all, hers.one.id]);
  await s.settle();
  await s.page.evaluate(([line, day]) => { window.__fake.docs['consents/' + line].withdrawnAt = day; }, [hers.one.line, today]);
  await write(s, 'Made-up rota news', 'Hello');
  const window_ = await send(s);
  check(/next run, usually within a few hours/.test(window_) && /church office gets a copy/.test(window_), 'her window says when it goes and that the office gets a copy');
  docs = await s.docsNow();
  key = sends(docs).filter(k => docs[k].subject === 'Made-up rota news')[0]; rec = docs[key];
  const got = listed(docs, key);
  check(rec && rec.status === 'waiting' && rec.rc === true && rec.by === 'p05' && got.length === rec.n, 'it goes at once, with no Administrator’s app open');
  check(!!fresh && got.includes(fresh), 'the new person on the position, who had agreed to email, gets it');
  check(!got.includes(hers.one.id), 'whoever tapped the stop link after she opened the page is left out');
  check(!got.includes('p28') && !got.includes('p27') && got.every(i => hers.all.includes(i) || i === fresh), 'only people who serve: never an under-18, never someone who did not agree');
  t = await main(s);
  check(t.includes('Made-up rota news') && !/Made-up news for|Made-up door rota|Made-up household note/.test(t), 'Sent shows only her own');
  check(t.includes(rec.of + ' serve here · ' + rec.n + ' will get it') && hers.left.every(n => !t.includes(n)), 'her card: how many serve and how many get it, no names');
  const hersDocs = clone(docs);
  await finish(s);

  /* ---------- what Sent shows, for the office ---------- */
  const base = (subject, over) => Object.assign({ kind: 'group', subject, text: 'Hello', lang: 'en', group: { kind: 'serving', id: '', name: 'Everyone who serves' }, by: 'p01', byName: 'Linda Pillay', n: 30, of: 32, file: null, status: 'done', why: '', sent: 30, fail: [], days: {}, cur: '', createdAt: now }, over);
  const many = clone(hersDocs);
  delete many['settings/church'].emailOffice;
  many['mailOut/mla'] = base('Made-up A going', { status: 'sending', sent: 5 });
  many['mailOut/mlb'] = base('Made-up B bad file', { status: 'stopped', sent: 0, fail: ['!file'], tidied: true });
  many['mailOut/mlc'] = base('Made-up C turned away', { status: 'stopped', sent: 5, fail: ['p14', '!away'] });
  many['mailOut/mld'] = base('Made-up D done', { fail: ['p14', '?p02'] });
  many['mailOut/mle'] = base('Made-up E hers, too many', { by: 'p05', byName: 'Sipho Dlamini', rc: true, n: 99, of: 99 });
  many['mailOut/mlf'] = base('Made-up F hers, waiting', { by: 'p05', byName: 'Sipho Dlamini', rc: true, status: 'waiting', sent: 0, n: 3, of: 3 });
  s = await open(OFFICE, many);
  await s.page.setViewportSize(PHONE); await goMail(s, 'sent');
  const card = subject => s.page.evaluate(n => { const c = [...document.querySelectorAll('.em-card')].filter(x => x.querySelector('h2').textContent === n)[0]; return c ? c.textContent : ''; }, subject);
  check(/5 of 30 sent/.test(await card('Made-up A going')), 'a send on its way: how many of how many');
  check(/Not sent: its file could not be used/.test(await card('Made-up B bad file')), 'a file that could not be used says so');
  t = await card('Made-up C turned away');
  check(/Gmail did not accept this email/.test(t) && /5 of 30 sent/.test(t) && /1 email was not sent/.test(t), 'turned away by Gmail: its own sentence, and the mark is not counted as a person');
  t = await card('Made-up D done');
  check(/Done/.test(t) && /may not have received it/.test(t) && /Open their page/.test(t) && /2 emails were not sent/.test(t), 'failed ones: their names, those who may not have received it, Open their page');
  t = await card('Made-up E hers, too many');
  check(t.includes('Sipho Dlamini') && /99 people · 99 serve there/.test(t) && /Check this one/.test(t) && /more people than serve there now/.test(t), 'the Administrator sees hers with her name, and Check this one when it went to more than serve there');
  check(!/Check this one/.test(await card('Made-up rota news')) && !/Check this one/.test(await card('Made-up D done')), 'and no such chip on an ordinary send');
  check(/waiting for the church office’s email address/.test(await card('Made-up F hers, waiting')), 'why a Roster coordinator’s email waits');
  check(await fits(s) === '', 'Sent fits a phone ' + await fits(s));
  await s.go('home');
  check(/1 email by a Roster coordinator is waiting/.test(await main(s)), 'and a To do line says so');
  await goMail(s, 'sent');
  await tap(s, '.em-card[data-id="mld"] [data-act="people:mailagain"]'); await s.page.waitForSelector('#em-subject');
  check(await s.page.inputValue('#em-subject') === 'Made-up D done' && /2 people you chose/.test(await main(s)) && /only to those the last one did not reach/.test(await main(s)), 'Send to these again: Write opens with just those two, to change first');
  check(sends(await s.docsNow()).length === sends(many).length, 'and nothing is sent by itself');
  await finish(s);

  /* ---------- This week's notices, Follow up a message, and past notices under Archives ---------- */
  const APP = 'Weekly Church Notices (in Church & Trellis)', MAIL = 'Weekly Church Notices (via Email)';
  const chose = (d, id, person, purpose) => { d['consents/' + id] = { personId: person, purpose, given: true, date: today, method: 'form' }; };
  const who = email => Object.entries(seedDocs()).find(([k, v]) => k.startsWith('people/') && v.email === email)[0].split('/')[1];
  const tim = who(MEMBER), jason = who(ATTENDER), grace = who(KIDS);
  const weeklyChurch = () => {
    const d = church();
    d['people/p02'].email = 'made.up.two@example.com'; consent(d, 'cwtwo', 'p02');   // agreed to email: the one a follow-up reaches
    Object.keys(d).filter(k => k.startsWith('consents/') && d[k].personId === grace && d[k].purpose === 'Email').forEach(k => delete d[k]);
    chose(d, 'cwmail', 'p02', MAIL); chose(d, 'cwmail2', jason, MAIL);
    chose(d, 'cwapp', tim, APP); chose(d, 'cwapp2', jason, APP);
    d['people/' + jason].appRole = d['people/' + jason].appRole || 'member';
    d['messages/mfollow'] = { kind: 'staff', groupId: '', audience: 'Staff', title: 'Made-up reminder', body: 'Please look.', fromId: 'p01', fromName: 'Linda Pillay', to: ['p01', 'p02', tim, grace], deliveredBy: ['p01'], readBy: ['p01', tim], createdAt: now };
    d['messages/mold'] = Object.assign({}, d['messages/mfollow'], { title: 'Made-up, long ago', createdAt: '2026-01-05T08:00:00.000Z' });
    return d;
  };
  // switched off: the new choice is not offered and saved notices are not shown
  const offWeek = weeklyChurch();
  offWeek['settings/church'].notices = [{ date: today, title: 'Made-up notices', text: 'Hello' }];
  s = await open(OFFICE, offWeek); await switchOff(s);
  await s.go('people/p/p02'); let t2 = await main(s);
  await s.go('library/archives'); const offCard = await count(s, '.ar-notices');
  check(!t2.includes(APP) && t2.includes('Would like to receive') && !offCard, 'email not switched on: the choice of notices as a Message is not offered, and Archives shows none');
  await finish(s);

  s = await open(OFFICE, weeklyChurch());
  await s.page.waitForFunction(() => !!window.__fake.docs['mailRoll/all'], null, { timeout: 20000 });
  await s.page.setViewportSize(PHONE);
  await s.go('people/p/p02');
  check((await main(s)).includes(APP), 'switched on: “Would like to receive” offers the weekly notices as a Message too');
  await goMail(s, 'notices');
  check((await s.page.$$eval('.em-tabs a', a => a.map(x => x.textContent.trim()))).join('|') === 'Write|Notices|Follow up|Sent', 'the tabs have short names that fit a phone');
  check(/2 get them by email, 2 as a Message/.test(await main(s)) && await count(s, '.em-item textarea') === 3, 'This week’s notices: the template’s three headings, and how many get them each way: ' + await s.page.textContent('#em-count'));
  await tap(s, '[data-act="people:mailweek"]');
  check(/Write something under at least one heading/.test(await main(s)) && !await count(s, '#modal [data-act="people:mailweekgo"]'), 'nothing written: not sent');
  await s.page.fill('#em-item0', 'A made-up braai on Saturday'); await s.page.fill('#em-item2', 'A made-up fête');
  await tap(s, '[data-act="people:mailweekpreview"]');
  t2 = await s.page.textContent('#modal .dlg-body');
  check(/A made-up braai/.test(t2) && /This week/.test(t2) && !/For prayer/.test(t2) && /weekly notices of Christ Church Howick by email/.test(t2), 'the preview: the headings with something under them, and the weekly last lines');
  await tap(s, '#modal .dlg-foot [data-act="hub:close"]');
  await tap(s, '[data-act="people:mailweek"]'); await s.page.waitForSelector('#modal [data-act="people:mailweekgo"]');
  check(/2 get them by email, 2 as a Message/.test(await s.page.textContent('#modal .dlg-body')), 'the window says how many get each');
  await tap(s, '#modal [data-act="people:mailweekgo"]');
  await s.page.waitForFunction(() => location.hash === '#/people/mail/sent', null, { timeout: 15000 }); await s.settle();
  docs = await s.docsNow(); key = sends(docs)[0]; rec = docs[key];
  check(rec && rec.kind === 'weekly' && rec.status === 'waiting' && listed(docs, key).sort().join() === ['p02', jason].sort().join(), 'the email is of the weekly kind and goes only to those who chose email ' + (rec && listed(docs, key)));
  const lines = Object.keys(docs).filter(k => k.startsWith(key + '/to/')).reduce((a, k) => a.concat(docs[k].list), []).reduce((a, x) => a.concat(x.k.split('~').map(k => k.split('.')[0])), []);
  check(lines.length === 2 && lines.every(id => docs['consents/' + id].purpose === MAIL), 'its stop link is the weekly notices’ own line, so it stops those only');
  const note = Object.entries(docs).filter(([k, v]) => k.startsWith('messages/') && /Weekly notices/.test(v.title || ''))[0];
  check(note && note[1].kind === 'people' && note[1].to.slice().sort().join() === [tim, jason].sort().join() && /braai/.test(note[1].body) && !/##/.test(note[1].body), 'one Message, only to those who chose the app');
  const saved = docs['settings/church'].notices;
  check(saved.length === 1 && saved[0].date === today && /## This week/.test(saved[0].text) && saved[0].items.length === 2, 'and the notices are kept for Archives');
  await goMail(s, 'notices');
  check(await s.page.inputValue('#em-item0') === 'A made-up braai on Saturday' && /already sent today/.test(await main(s)), 'next time: last week’s words are there to keep or change');
  await tap(s, '[data-act="people:mailclear"][data-i="0"]');
  check(await s.page.inputValue('#em-item0') === '', 'Clear empties a heading');

  // Follow up a message
  await goMail(s, 'follow');
  t2 = await main(s);
  check(t2.includes('Made-up reminder') && !t2.includes('long ago') && /2 of 3 have not opened it/.test(t2), 'Follow up: my group messages of the last 14 days, with how many have not opened it');
  await tap(s, '.em-card[data-id="mfollow"] [data-act="people:mailfollow"]'); await s.page.waitForSelector('#em-subject');
  check(await s.page.inputValue('#em-subject') === 'Made-up reminder' && await s.page.inputValue('#em-text') === 'Please look.' && /2 people you chose/.test(await main(s)), 'Write opens with those people, the title and the words');
  await send(s); docs = await s.docsNow();
  key = sends(docs).filter(k => docs[k].subject === 'Made-up reminder')[0];
  check(docs[key].kind === 'group' && !listed(docs, key).includes(tim) && !listed(docs, key).includes(grace) && listed(docs, key).join() === 'p02', 'it reaches only people who have not opened it and agreed to email ' + listed(docs, key));
  await s.go('people');
  await s.page.evaluate(() => PeopleParts.mailThese(['p02']));
  await s.page.waitForSelector('#em-subject');
  check(/1 person you chose/.test(await main(s)) && !/1 people/.test(await main(s)), 'one chosen person is "1 person", not "1 people"');
  const after = clone(docs);
  await finish(s);

  s = await open(ATTENDER, clone(after));
  await s.page.setViewportSize(PHONE); await s.go('library/archives');
  t2 = await main(s);
  check(await count(s, '.ar-notices') === 1 && /A made-up braai on Saturday/.test(t2) && !/has not shared any documents/.test(t2), 'an attendee reads the past notices under Library → Archives');
  for (const lang of ['en', 'xh', 'st']) {
    await s.page.evaluate(l => { Store.pref('lang', l); I18n.set(l); Hub.render(); }, lang); await widen(s);
    check(await s.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), lang + ': the notices fit a phone');
  }
  await finish(s);

  s = await open(OFFICE, clone(after));
  await s.page.setViewportSize(PHONE);
  for (const lang of ['en', 'af', 'zu', 'xh', 'st']) {
    await s.page.evaluate(l => { Store.pref('lang', l); I18n.set(l); }, lang); await s.page.waitForFunction(l => I18n.get() === l, lang);
    const bad = [];
    for (const tab of ['notices', 'follow']) { await goMail(s, tab); await widen(s); const f = await fits(s); if (f) bad.push(tab + ': ' + f); }
    await goMail(s, 'notices'); await s.page.fill('#em-item0', 'Made up'); await tap(s, '[data-act="people:mailweek"]'); await s.page.waitForSelector('#modal [data-act="people:mailweekgo"]'); await widen(s);
    const f = await fits(s); if (f) bad.push('window: ' + f); await tap(s, '#modal .dlg-foot [data-act="hub:close"]');
    check(!bad.length, lang + ': This week’s notices and Follow up fit a phone ' + bad.join('; '));
  }
  await finish(s);

  s = await open(ROSTERS, clone(after));
  await goMail(s);
  const tabs = await s.page.textContent('.em-tabs'); await goMail(s, 'notices'); const n1 = await count(s, '.em-item, [data-act="people:mailweek"]'); await goMail(s, 'follow');
  check(!/Notices|Follow up/.test(tabs) && !n1 && !await count(s, '[data-act="people:mailfollow"]'), 'a Roster coordinator sees neither This week’s notices nor Follow up');
  await finish(s);

  /* ---------- nobody else ---------- */
  for (const [email, who] of [[MEMBER, 'a member'], [KIDS, 'Children’s ministry'], [ATTENDER, 'an attendee']]) {
    const x = await open(email, clone(kept));
    await x.go('people'); const a = await count(x, 'main a[href="#/people/mail"]');
    await x.go('people/mail'); const b = await count(x, '#em-page, #em-subject, [data-act="people:mailsend"]'); await x.go('people/mail/sent'); const c = await count(x, '.em-card');
    check(!a && !b && !c, who + ' cannot open the page');
    await finish(x);
  }

  /* ---------- a phone, in every language kept up to date, with letters a little wider ---------- */
  const store = fs.readFileSync(path.join(ROOT, 'js/store.js'), 'utf8'), part = store.slice(store.indexOf('function mailRole()'), store.indexOf('function mailTidy()'));
  const words = [...new Set([...part.matchAll(/mailErr\('[a-z-]+', '([^']+)'/g)].map(m => m[1]).concat([...part.match(/var MAIL_WHY = \{(.*)\};/)[1].matchAll(/'([^']+)'/g)].map(m => m[1])))];
  for (const [email, docs0, who] of [[OFFICE, many, 'the office'], [ROSTERS, hersDocs, 'a Roster coordinator']]) {
    const x = await open(email, clone(docs0));
    await x.page.setViewportSize(PHONE);
    for (const lang of ['en', 'af', 'zu', 'xh', 'st']) {
      await x.page.evaluate(l => { Store.pref('lang', l); I18n.set(l); }, lang);
      await x.page.waitForFunction(l => I18n.get() === l, lang);
      if (lang !== 'en') {
        const missing = await x.page.evaluate(list => list.filter(w => I18n.t(w) === w), words);
        if (who === 'the office') check(words.length >= 14 && !missing.length, lang + ': every refusal of the Store has its own words ' + missing.join(' | '));
      }
      const bad = [];
      const look = async name => { await widen(x); const f = await fits(x); if (f) bad.push(name + ': ' + f); };
      await goMail(x);
      if (who === 'the office') {
        await tap(x, '[data-act="people:mailpick"][data-k="everyone"]'); if (await count(x, '[data-act="people:mailwhy"]')) await tap(x, '[data-act="people:mailwhy"]');
        if (!await count(x, '[data-act="people:mailpick"][data-k="department"]')) await tap(x, '[data-act="people:mailopen"][data-k="volunteers"]');   // the rows stay open from before
      }
      await tap(x, '[data-act="people:mailpick"][data-k="department"][data-id="welcome"]');
      await write(x, 'Made up', 'Hello'); await look('Write');
      await tap(x, '[data-act="people:mailsend"]'); await x.page.waitForSelector('#modal [data-act="people:mailgo"]'); await look('the window before sending'); await tap(x, '#modal .dlg-foot [data-act="hub:close"]');
      await tap(x, '[data-act="people:mailpreview"]'); await look('Preview'); await tap(x, '#modal .dlg-foot [data-act="hub:close"]');
      await goMail(x, 'sent'); await look('Sent');
      await x.go('people'); await look('the People list');
      check(!bad.length, who + ', ' + lang + ', 390px: nothing runs off the page ' + bad.join('; '));
    }
    await finish(x);
  }
};
