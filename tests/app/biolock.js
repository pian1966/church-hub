/* Church & Trellis – browser test, part: the fingerprint and face lock (js/biolock.js, js/app.js "bio…", docs/help/private-on-this-phone.md).
 * Chrome's virtual authenticator (the DevTools protocol's WebAuthn domain) stands in for the phone's fingerprint, face or screen lock:
 * it can be told "the owner is verified" or "not", and taken away. The pure rules are tested in tests/biolock.test.js.
 * One part of tests/app.test.js, which starts the browser and runs every part in turn: node tests/app.test.js */
'use strict';
module.exports = async function (ctx) {
  const { check, finish, seedDocs, session } = ctx;
  const PHONE = 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36';
  const TIM = 'tim.jacobs@example.com';

  /** A made-up phone that can check a fingerprint or face. verified: does the owner pass? */
  async function authenticator(s, verified) {
    const cdp = await s.page.context().newCDPSession(s.page);
    await cdp.send('WebAuthn.enable');
    const r = await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: false, hasUserVerification: true, isUserVerified: verified !== false, automaticPresenceSimulation: true } });
    const id = r.authenticatorId;
    return { verified: v => cdp.send('WebAuthn.setUserVerified', { authenticatorId: id, isUserVerified: v }),
      creds: () => cdp.send('WebAuthn.getCredentials', { authenticatorId: id }).then(x => x.credentials), forget: async () => { for (const c of await cdp.send('WebAuthn.getCredentials', { authenticatorId: id }).then(x => x.credentials)) await cdp.send('WebAuthn.removeCredential', { authenticatorId: id, credentialId: c.credentialId }); } };
  }
  const reopen = async s => { await s.page.reload(); await s.page.waitForSelector('.app, #biolock, .signin-card h1', { timeout: 8000, state: 'attached' }); await s.page.waitForTimeout(250); };
  // this church's record (the name carries its project id), or one from before 24 Dec 2026 (one for the device)
  const record = s => s.page.evaluate(() => { try { return JSON.parse(localStorage.getItem('church_hub_biolock:demo-church-hub') || localStorage.getItem('church_hub_biolock') || 'null'); } catch (e) { return null; } });
  const keys = s => s.page.evaluate(() => Object.keys(localStorage).filter(k => /biolock/.test(k)));
  const locked = s => s.page.evaluate(() => !!document.getElementById('biolock'));
  const hide = s => s.page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
  const back = (s, skewMs) => s.page.evaluate(ms => {
    if (ms) { const d = Date.now; Date.now = () => d.call(Date) + ms; }
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange'));
  }, skewMs || 0);
  const msg = s => s.page.evaluate(() => { const m = document.getElementById('bio-msg'); return m && !m.hidden ? m.textContent : ''; });
  const other = s => s.page.evaluate(() => { const o = document.getElementById('bio-other'); return !!o && !o.hidden; });
  // A capable phone, signed in as a member, with the app opened afresh so it has asked the phone what it can do
  async function capable(opts, who) {
    const s = await session(who || TIM, seedDocs(), Object.assign({ ua: PHONE, localhost: true }, opts)), auth = await authenticator(s, true);
    await reopen(s); return { s, auth };
  }

  console.log('Fingerprint and face lock – what people see:');
  let { s, auth } = await capable();
  await s.go('me'); await s.page.waitForSelector('#me-private', { timeout: 6000 }).catch(() => {});
  let text = await s.text();
  check(text.includes('Keep it private on this phone') && text.includes('Unlock with fingerprint or face'), 'Me shows the card “Keep it private on this phone” with “Unlock with fingerprint or face” on a phone that can do it');
  check(!!(await s.page.$('#me-private .tip')) && !(await s.page.$eval('#bio-on', e => e.checked)) && !(await s.page.$('#bio-away')), 'it has an “i” tooltip, the switch is off by default, and the time away is not asked until it is on');
  check(!/biometric/i.test(await s.page.textContent('body')), 'the word “biometric” is not on the screen');
  await s.go('home'); await s.page.waitForSelector('#bio-ask', { timeout: 6000 }).catch(() => {});
  check(!!(await s.page.$('#bio-ask')) && (await s.page.textContent('#bio-ask')).includes('Lock Church & Trellis with your fingerprint or face'), 'after signing in, Home offers it in a gentle card (not a pop-up)');
  check(!(await s.page.$('#modal .overlay')), '… with no pop-up');
  const before = await s.atRest();   // the app's own start-up saves have landed

  console.log('Switching on:');
  await s.go('me'); await s.page.waitForSelector('#bio-on');
  await s.page.click('#bio-on'); await s.page.waitForFunction(() => !!localStorage.getItem('church_hub_biolock:demo-church-hub'), null, { timeout: 6000 }).catch(() => {});
  let rec = await record(s), creds = await auth.creds();
  check(!!rec && rec.on === true && creds.length === 1, 'switching on runs the phone’s own set-up (one credential made) and keeps a record');
  check(!!rec && Object.keys(rec).sort().join() === 'away,id,last,on,v' && rec.away === '1' && !creds[0].isResidentCredential, 'only the credential id, the switch, the last unlock and the time away are kept (1 minute by default); not a discoverable credential');
  check(!!rec && rec.id === Buffer.from(creds[0].credentialId, 'base64').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), 'the record holds the id the phone made');
  const afterDocs = await s.atRest(), whole = JSON.stringify(await s.docsNow());   // whole: the usage counts too, which atRest leaves out
  check(afterDocs === before && !whole.includes(rec.id) && !/biolock/i.test(whole), 'nothing about it is written to the database');
  check(await s.page.$eval('#bio-on', e => e.checked) && !!(await s.page.$('#bio-away')) && (await s.text()).includes('Fingerprint and face unlock is on') === false, 'the switch shows on and the time-away choice appears (it saves itself: no Save button)');
  check(!(await s.page.$('#me-private [data-act$="save"]')) && (await s.page.$$eval('#bio-away option', o => o.map(x => x.textContent))).join('|') === 'Straight away|After 1 minute|After 5 minutes|After 15 minutes', 'the choices are Straight away, After 1 minute, After 5 minutes and After 15 minutes');
  await s.go('home');
  check(!(await s.page.$('#bio-ask')), 'once it is on, Home stops offering it');

  console.log('Locking and unlocking:');
  check(!(await locked(s)), 'unlocked after switching it on');
  await hide(s); await back(s, 30000); await s.page.waitForTimeout(200);
  check(!(await locked(s)), 'back inside the chosen minute: no lock');
  await auth.verified(false);                       // from here the phone no longer knows the finger or face
  await hide(s); await back(s, 61000); await s.page.waitForSelector('#biolock', { timeout: 4000 }).catch(() => {});
  check(await locked(s), 'back after the minute: the lock is shown');
  const lockText = await s.page.textContent('#biolock');
  check(lockText.includes('Christ Church Howick') && lockText.includes('Unlock') && !!(await s.page.$('#biolock .biolock-cross')) && !!(await s.page.$('#biolock #bio-unlock')), 'it shows the church’s name, the cross and one big Unlock button');
  check(await s.page.evaluate(() => document.getElementById('app').inert === true && !!document.querySelector('#biolock details.menu summary')), 'the app underneath cannot be reached; a small ☰ is there');
  await s.page.waitForTimeout(500);
  check((await msg(s)).includes('Tap Unlock when you’re ready') && !/bad/.test(await s.page.$eval('#bio-msg', e => e.className)), 'the prompt opened by itself once; it didn’t pass, and the message is kind (not red text)');
  await s.page.click('#bio-unlock'); await s.page.waitForTimeout(500);
  check((await msg(s)).includes('That didn’t work') && await other(s), 'a failed try says so kindly and “Use another way to sign in” is in sight');
  await s.page.click('#bio-unlock'); await s.page.waitForTimeout(300); await s.page.click('#bio-unlock'); await s.page.waitForTimeout(400);
  check((await msg(s)).includes('Use another way to sign in'), 'after three tries it also points to another way');
  check(await locked(s), '… and it stays locked');
  await auth.verified(true); await s.page.click('#bio-unlock'); await s.page.waitForFunction(() => !document.getElementById('biolock'), null, { timeout: 4000 }).catch(() => {});
  check(!(await locked(s)) && await s.page.evaluate(() => !document.getElementById('app').inert && !document.body.classList.contains('bio-locked')), 'the right finger or face unlocks it, and the app works again');
  check((await record(s)).last > rec.last - 1, 'the time of the last unlock is kept');
  // straight away
  await s.go('me'); await s.page.waitForSelector('#bio-away');
  await s.page.selectOption('#bio-away', 'now'); await s.page.waitForTimeout(150);
  check((await record(s)).away === 'now', 'choosing “Straight away” saves itself');
  await hide(s); await back(s, 0); await s.page.waitForTimeout(500);
  check(!(await locked(s)), 'straight away: coming back locks, and the phone’s prompt (the owner is verified here) opens by itself and unlocks');
  // cold start
  await auth.verified(false); await reopen(s);
  check(await locked(s), 'a cold start (opening the app afresh) locks it, only because the person is signed in');
  // the other way: signs out as normal
  await s.page.click('#biolock details.menu summary'); await s.page.click('#biolock [data-act="hub:biolockout"]');
  await s.page.waitForSelector('#biolock #bio-out', { timeout: 3000 }).catch(() => {});
  check((await s.page.textContent('#biolock')).includes('Sign out of Church & Trellis?') && await locked(s) && !(await s.page.$('#modal .overlay')), '☰ → Use another way to sign in asks the usual sign-out question on the lock itself (no window underneath)');
  await s.page.click('#biolock [data-act="hub:biolockstay"]'); await s.page.waitForTimeout(200);
  check(await locked(s) && !!(await s.page.$('#biolock #bio-unlock')) && !(await s.page.$('#biolock #bio-out')), 'Cancel leaves it locked, as it was');
  await s.page.click('#biolock details.menu summary'); await s.page.click('#biolock [data-act="hub:biolockout"]'); await s.page.waitForSelector('[data-act="hub:signoutyes"]');
  await s.page.click('[data-act="hub:signoutyes"]'); await s.page.waitForSelector('.signin-card', { timeout: 6000 }).catch(() => {});
  check(!!(await s.page.$('.signin-card')) && !(await locked(s)), 'signing out goes to the normal sign-in screen, which is never locked');
  check((await record(s)) === null, 'signing out removes the device’s record (the lock is off)');
  check(!(await s.page.$('#biolock')) && (await keys(s)).every(k => k === 'church_hub_biolock_asked'), 'nothing of it is left on the device');
  await finish(s);

  console.log('Sign-out clears it, the sign-in screen is never locked, a shared computer is never offered:');
  ({ s, auth } = await capable());
  await s.go('me'); await s.page.waitForSelector('#bio-on'); await s.page.click('#bio-on'); await s.page.waitForFunction(() => !!localStorage.getItem('church_hub_biolock:demo-church-hub'), null, { timeout: 6000 }).catch(() => {});
  check(!!(await record(s)), 'switched on again');
  await s.page.evaluate(() => document.querySelector('[data-act="hub:signout"]').click());   // at phone width the button is in a menu
  await s.page.waitForSelector('[data-act="hub:signoutyes"]');
  await s.page.click('[data-act="hub:signoutyes"]'); await s.page.waitForSelector('.signin-card'); await s.settle();
  check((await record(s)) === null, 'signing out the usual way clears it');
  check(!!(await s.page.$('.signin-card')) && !(await locked(s)), 'the app signed out shows the sign-in screen, never the lock');
  await s.page.check('#si-shared');
  await s.page.evaluate(() => { window.__fake.nextUser = { email: 'tim.jacobs@example.com', emailVerified: true }; });
  await s.page.click('[data-act="hub:google"]'); await s.page.waitForSelector('.app', { timeout: 6000 }).catch(() => {});
  await s.go('me'); await s.page.waitForTimeout(400);
  check(!(await s.page.$('#me-private')) && !(await s.page.$('#bio-on')), 'on a shared or public computer (the tick box) Me does not offer it at all');
  await s.go('home'); await s.page.waitForTimeout(300);
  check(!(await s.page.$('#bio-ask')) && (await keys(s)).length === 0, '… nor does Home, and nothing is kept on the device');
  await finish(s);

  console.log('Ticking the shared computer box, a wipe and a purge remove it:');
  ({ s, auth } = await capable());
  await s.go('me'); await s.page.waitForSelector('#bio-on'); await s.page.click('#bio-on'); await s.page.waitForFunction(() => !!localStorage.getItem('church_hub_biolock:demo-church-hub'), null, { timeout: 6000 }).catch(() => {});
  await s.page.evaluate(() => Store.setSharedComputer(true)); await s.page.waitForTimeout(200);
  check((await record(s)) === null, 'ticking “shared or public computer” later removes the record and turns the lock off');
  await s.page.evaluate(() => Store.setSharedComputer(false));
  await s.go('me'); await s.page.waitForSelector('#bio-on'); await s.page.click('#bio-on'); await s.page.waitForFunction(() => !!localStorage.getItem('church_hub_biolock:demo-church-hub'), null, { timeout: 6000 }).catch(() => {});
  await finish(s);
  // a purge is an Administrator's job: here an Administrator purges her own page (a member may not delete these records)
  ({ s, auth } = await capable(null, 'linda.pillay@example.com'));
  await s.go('me'); await s.page.waitForSelector('#bio-on'); await s.page.click('#bio-on'); await s.page.waitForFunction(() => !!localStorage.getItem('church_hub_biolock:demo-church-hub'), null, { timeout: 6000 }).catch(() => {});
  await s.page.evaluate(() => { Store.purge(Hub.user().id); });
  await s.page.waitForTimeout(300);
  check((await record(s)) === null, 'a purge of the signed-in person removes the record');
  s.errs.length = 0; await s.page.evaluate(() => { window.__fake.denied.length = 0; });   // what a purge of oneself does to the database is not what is tested here
  await finish(s);
  ({ s, auth } = await capable());
  await s.go('me'); await s.page.waitForSelector('#bio-on'); await s.page.click('#bio-on'); await s.page.waitForFunction(() => !!localStorage.getItem('church_hub_biolock:demo-church-hub'), null, { timeout: 6000 }).catch(() => {});
  await s.page.click('#bio-on'); await s.page.waitForTimeout(300);
  check((await record(s)) === null && !(await s.page.$eval('#bio-on', e => e.checked)), 'switching it off removes it');
  await finish(s);

  console.log('A set-up that fails stays off, kindly; a gone lock leaves a way in; “No thanks” is final:');
  ({ s, auth } = await capable());
  await auth.verified(false);
  await s.go('me'); await s.page.waitForSelector('#bio-on'); await s.page.click('#bio-on'); await s.page.waitForTimeout(700);
  const sw = await s.page.$eval('#bio-on', e => e.checked), why = await s.page.evaluate(() => { const m = document.getElementById('bio-msg-me'); return m && !m.hidden ? m.textContent : ''; });
  check(!sw && (await record(s)) === null && why.includes('still off') && !/bad/.test(await s.page.$eval('#bio-msg-me', e => e.className)), 'if the phone’s set-up doesn’t work the switch stays off, with a kind sentence');
  await auth.verified(true); await s.page.click('#bio-on'); await s.page.waitForFunction(() => !!localStorage.getItem('church_hub_biolock:demo-church-hub'), null, { timeout: 6000 }).catch(() => {});
  check(!!(await record(s)), '… and it can be tried again');
  await auth.forget(); await reopen(s);   // the phone's fingerprint or face was set up again: the old key is gone
  check(await locked(s), 'the lock is still there on a cold start');
  await s.page.click('#bio-unlock'); await s.page.waitForTimeout(600);
  check(await other(s) && (await msg(s)).length > 0 && await locked(s), 'with nothing to check any more it says so and “Use another way to sign in” stays in sight – nobody is locked out of the church’s records');
  await s.page.click('#biolock .biolock-other [data-act="hub:biolockout"]'); await s.page.waitForSelector('[data-act="hub:signoutyes"]');
  await s.page.click('[data-act="hub:signoutyes"]'); await s.page.waitForSelector('.signin-card', { timeout: 6000 }).catch(() => {});
  check(!!(await s.page.$('.signin-card')), 'and signing in another way works');
  await finish(s);

  ({ s, auth } = await capable());
  await s.go('home'); await s.page.waitForSelector('#bio-ask');
  await s.page.click('#bio-ask [data-act="hub:biono"]'); await s.page.waitForTimeout(200);
  check(!(await s.page.$('#bio-ask')), '“No thanks” takes the card away');
  await reopen(s); await s.go('home'); await s.page.waitForTimeout(400);
  check(!(await s.page.$('#bio-ask')), '… not after opening the app afresh either');
  await s.go('me'); await s.page.waitForSelector('#me-private');
  check(!!(await s.page.$('#bio-on')), '… but it is still on Me for anyone who wants it');
  await finish(s);

  console.log('Offering it from Home:');
  ({ s, auth } = await capable());
  await s.go('home'); await s.page.waitForSelector('#bio-ask'); await s.page.click('#bio-ask [data-act="hub:bioon"]');
  await s.page.waitForFunction(() => !!localStorage.getItem('church_hub_biolock:demo-church-hub'), null, { timeout: 6000 }).catch(() => {});
  await s.page.waitForTimeout(300);
  check(!!(await record(s)) && !(await s.page.$('#bio-ask')), '“Switch it on” on Home runs the same set-up and the card goes');
  await finish(s);


  console.log('The lock sits above everything and closes nothing:');
  const visible = (s, sel) => s.page.evaluate(sel => { const el = document.querySelector(sel); if (!el) return false; const r = el.getBoundingClientRect(); if (getComputedStyle(el).visibility === 'hidden') return false; const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!t && !t.closest('#biolock') && el.contains(t); }, sel);
  const pressable = async (s, sel) => { await s.page.evaluate(sel => { const b = document.querySelector(sel); window.__hit = 0; if (b) b.addEventListener('click', () => { window.__hit++; }); }, sel); await s.page.click(sel, { timeout: 1000 }).then(() => {}, () => {}); return (await s.page.evaluate(() => window.__hit)) > 0; };
  async function lockedBy(s, auth, skew) { await auth.verified(false); await hide(s); await back(s, skew || 61000); await s.page.waitForSelector('#biolock', { timeout: 4000 }); await s.page.waitForTimeout(250); }
  async function armed(who, opts) {
    const r = await capable(opts, who); await r.s.go('me'); await r.s.page.waitForSelector('#bio-on'); await r.s.page.click('#bio-on');
    await r.s.page.waitForFunction(() => !!localStorage.getItem('church_hub_biolock:demo-church-hub'), null, { timeout: 6000 }); return r;
  }
  // F1: Add person half filled in
  ({ s, auth } = await armed('linda.pillay@example.com'));
  await s.go('people'); await s.page.waitForTimeout(400);
  await s.page.evaluate(() => { const b = document.querySelector('[data-act="people:add"], [data-act="people:new"]'); if (b) b.click(); });
  await s.page.waitForSelector('#modal #pf', { timeout: 4000 }).catch(() => {});
  const ins = await s.page.$$('#modal #pf input[type="text"], #modal #pf input:not([type])');
  if (ins[0]) await ins[0].fill('Nomvula'); if (ins[1]) await ins[1].fill('Khumalo');
  await lockedBy(s, auth);
  check(await s.page.evaluate(() => !!document.querySelector('#modal #pf')) && await s.page.evaluate(() => getComputedStyle(document.querySelector('#modal #pf')).visibility === 'hidden' && !document.elementFromPoint(innerWidth / 2, innerHeight / 2).closest('#modal') && document.getElementById('modal').inert === true), 'Add person half filled in: the window is not closed, but it cannot be seen or reached while locked');
  await auth.verified(true); await s.page.click('#bio-unlock'); await s.page.waitForFunction(() => !document.getElementById('biolock'), null, { timeout: 4000 }).catch(() => {});
  const typed = await s.page.evaluate(() => { const f = document.querySelector('#modal #pf'); return f ? [].slice.call(f.querySelectorAll('input')).map(i => i.value).filter(Boolean).slice(0, 2).join('|') : null; });
  check(typed === 'Nomvula|Khumalo' && await s.page.evaluate(() => document.getElementById('modal').inert === false) && await s.page.evaluate(() => { const i = [].slice.call(document.querySelectorAll('#modal #pf input')).find(x => x.value === 'Nomvula'); if (!i) return false; const r = i.getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return getComputedStyle(i).visibility !== 'hidden' && e === i; }), 'after unlocking the window is still there, with its typing, and works');
  await finish(s).catch(() => {});

  // F1: a box on the page itself (not a window): the People search, typed into before the lock came
  ({ s, auth } = await armed('linda.pillay@example.com'));
  await s.go('people'); await s.page.waitForTimeout(500);
  const sbox = await s.page.$('main #pp-q'); if (sbox) await sbox.fill('Khumalo-test');
  await lockedBy(s, auth); await auth.verified(true); await s.page.click('#bio-unlock'); await s.page.waitForFunction(() => !document.getElementById('biolock'), null, { timeout: 4000 }).catch(() => {});
  await s.page.waitForTimeout(300);
  check(!!sbox && await s.page.evaluate(() => { const i = document.querySelector('main #pp-q'); return !!i && i.value === 'Khumalo-test'; }), 'a box on the page itself, typed into before the lock came, still holds its typing after unlocking (unlocking does not redraw the page)');
  await finish(s).catch(() => {});

  // F1: Edit details with a box that can't be saved
  ({ s, auth } = await armed('linda.pillay@example.com'));
  await s.go('people/p/p14'); await s.page.waitForTimeout(500);
  await s.page.evaluate(() => document.querySelector('[data-act="people:edit"]').click()); await s.page.waitForSelector('#modal .overlay', { timeout: 4000 }).catch(() => {});
  const first = await s.page.$('#modal input[id*="first" i], #modal .field.req input'); if (first) { await first.fill(''); await s.page.waitForTimeout(1300); }
  await lockedBy(s, auth);
  const dlg = await s.page.evaluate(() => { const o = document.querySelector('#modal .overlay'); if (!o) return null; const d = o.querySelector('.dialog') || o, r = d.getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { open: true, top: e ? (e.closest('#biolock') ? 'lock' : 'other') : 'none', vis: getComputedStyle(d).visibility }; });
  check(!!dlg && dlg.top === 'lock' && dlg.vis === 'hidden', 'Edit details with an empty First name: while locked its window (a person’s name, email, number) cannot be seen, and the lock is what is on top');
  check(!(await pressable(s, '#modal [data-act*="bin"], #modal [data-act*="left"], #modal .btn')), '… and none of its buttons can be pressed');
  await finish(s).catch(() => {});

  // F2: a window and a note opened by code while locked
  ({ s, auth } = await armed('linda.pillay@example.com'));
  await lockedBy(s, auth);
  await s.page.evaluate(() => { Hub.modal('<div class="dlg-body"><p id="leak">Yours: 082 555 0101 · Theirs: 083 555 0199</p><button class="btn" id="leakbtn">Keep my choices</button></div>', 'probe'); Hub.toast('Back online – sending your changes…'); });
  await s.page.waitForTimeout(300);
  check(!(await visible(s, '#leak')) && !(await visible(s, '#toast')), 'a window and a note that open by themselves while locked cannot be seen');
  check(!(await pressable(s, '#leakbtn')), '… and the window’s button cannot be pressed');
  // Escape, Back and the Android back button change nothing underneath
  await s.page.keyboard.press('Escape'); await s.page.waitForTimeout(150);
  const back1 = await s.page.evaluate(() => window.churchHubBack());
  await s.page.evaluate(() => window.dispatchEvent(new PopStateEvent('popstate', { state: { hubBase: 1 } }))); await s.page.waitForTimeout(150);
  check(back1 === true && await s.page.evaluate(() => !!document.getElementById('leak') && !/Leave Church/.test(document.getElementById('modal').textContent)), 'Escape, the Android back button and the browser’s Back close nothing and open nothing underneath');
  await auth.verified(true); await s.page.click('#bio-unlock'); await s.page.waitForFunction(() => !document.getElementById('biolock'), null, { timeout: 4000 }).catch(() => {});
  check(await visible(s, '#leak') && await pressable(s, '#leakbtn'), 'after unlocking the window is there and works');
  await finish(s).catch(() => {});

  // F2/F1: the question “Someone else changed this too”, coming when the phone is back online while locked
  ({ s, auth } = await armed(TIM));
  await s.page.context().setOffline(true); await s.page.waitForTimeout(400);
  await s.page.evaluate(() => Store.put('people', Object.assign({}, Store.get('people', 'p14'), { mobile: '083 000 0001' })));
  await s.page.evaluate(() => { window.__fake.docs['people/p14'].mobile = '084 000 0002'; });
  await lockedBy(s, auth);
  await s.page.context().setOffline(false);
  await s.page.waitForFunction(() => /Someone else changed this too/.test((document.getElementById('modal') || {}).textContent || ''), null, { timeout: 8000 }).catch(() => {});
  check(await s.page.evaluate(() => /Someone else changed this too/.test(document.getElementById('modal').textContent)) && !(await visible(s, '#modal [data-act="hub:clashdone"]')) && !(await pressable(s, '#modal [data-act="hub:clashdone"]')), 'a “Someone else changed this too” question that arrives while locked cannot be seen or answered');
  await auth.verified(true); await s.page.click('#bio-unlock'); await s.page.waitForFunction(() => !document.getElementById('biolock'), null, { timeout: 4000 }).catch(() => {});
  check(await visible(s, '#modal [data-act="hub:clashdone"]'), 'after unlocking it is still waiting for the person’s answer (nobody chose “keep theirs” for them)');
  await s.page.click('#modal [data-act="hub:clashdone"]'); await s.settle();
  check((await s.docsNow())['people/p14'].mobile === '083 000 0001', '… and answering it works as usual');
  await finish(s).catch(() => {});

  // F1: a clash question that is already open when the lock comes
  ({ s, auth } = await armed(TIM));
  await s.page.context().setOffline(true); await s.page.waitForTimeout(400);
  await s.page.evaluate(() => Store.put('people', Object.assign({}, Store.get('people', 'p14'), { mobile: '083 000 0001' })));
  await s.page.evaluate(() => { window.__fake.docs['people/p14'].mobile = '084 000 0002'; });
  await s.page.context().setOffline(false);
  await s.page.waitForFunction(() => /Someone else changed this too/.test((document.getElementById('modal') || {}).textContent || ''), null, { timeout: 8000 }).catch(() => {});
  await lockedBy(s, auth);
  await auth.verified(true); await s.page.click('#bio-unlock'); await s.page.waitForFunction(() => !document.getElementById('biolock'), null, { timeout: 4000 }).catch(() => {});
  check(await visible(s, '#modal [data-act="hub:clashdone"]'), 'a clash question that was open when the lock came is still unanswered afterwards');
  await s.page.click('#modal [data-act="hub:clashdone"]'); await s.settle();
  check((await s.docsNow())['people/p14'].mobile === '083 000 0001', '… and "Yours" was kept only because the person chose it');
  await finish(s).catch(() => {});

  console.log('Viewing as someone else, printing, covering at once, a computer left in view:');
  // F3: View as
  ({ s, auth } = await armed('linda.pillay@example.com'));
  await auth.verified(false);
  await s.page.evaluate(() => { Store.preview('member'); }); await s.page.waitForTimeout(1500);
  check(await s.page.evaluate(() => !!Store.preview()), 'an Administrator is viewing as a member');
  await hide(s); await back(s, 16 * 60000); await s.page.waitForSelector('#biolock', { timeout: 4000 }).catch(() => {});
  check(await locked(s), 'viewing as a member, away for 16 minutes: it is locked');
  await s.page.evaluate(() => { Store.preview(''); }); await s.page.waitForTimeout(500);
  check(await locked(s), '… and back as Administrator it is still locked');
  await finish(s).catch(() => {});
  // F4: printing
  ({ s, auth } = await armed('linda.pillay@example.com'));
  await s.go('people'); await s.page.waitForTimeout(600);
  const names = await s.page.evaluate(() => Store.list('people').slice(0, 6).map(p => p.lastName).filter(Boolean));
  await lockedBy(s, auth);
  // What a print would hold: the page as the printer sees it (print media). The runner on GitHub has no
  // pdftotext, so the text is read from the page itself; where pdftotext exists, a real PDF is read too.
  await s.page.emulateMedia({ media: 'print' });
  let printed = await s.page.evaluate(() => document.body.innerText);
  try {
    const pdf = require('path').join(require('os').tmpdir(), 'biolock-print-' + process.pid + '.pdf');
    await s.page.pdf({ path: pdf });
    try { printed += '\n' + require('child_process').execFileSync('pdftotext', [pdf, '-']).toString(); } catch (e) { /* no pdftotext here */ }
    require('fs').unlinkSync(pdf);
  } catch (e) { /* no PDF here */ }
  await s.page.emulateMedia({ media: null });
  check(names.length >= 3 && printed.toLowerCase().includes('locked') && names.every(n => !printed.includes(n)), 'printing the People page while locked holds none of its names (only the lock)');
  await finish(s).catch(() => {});
  // F9: covered at once; silent on return inside the time; the phone's prompt only after the time
  ({ s, auth } = await armed('linda.pillay@example.com'));
  await auth.verified(false);
  let asked = 0; await s.page.evaluate(() => { const g = navigator.credentials.get.bind(navigator.credentials); window.__gets = 0; navigator.credentials.get = o => { window.__gets++; return g(o); }; });
  await s.go('people'); await s.page.waitForTimeout(300);
  await hide(s); await s.page.waitForTimeout(50);
  check(await locked(s) && !(await msg(s)) && await s.page.evaluate(() => window.__gets === 0), 'the moment the app is hidden the lock is up, and the phone has not been asked anything');
  await back(s, 20000); await s.page.waitForTimeout(250);
  check(!(await locked(s)) && await s.page.evaluate(() => window.__gets === 0), 'back inside the chosen minute: the cover just goes, silently');
  await s.page.evaluate(() => { window.dispatchEvent(new Event('pagehide')); }); await s.page.waitForTimeout(100);
  check(await locked(s), 'leaving the page (pagehide) covers it too');
  await back(s, 0); await s.page.waitForTimeout(100);
  await hide(s); await s.page.waitForTimeout(50);
  await back(s, 61000); await s.page.waitForTimeout(500);
  check(await locked(s) && await s.page.evaluate(() => window.__gets >= 1), 'back after the minute: the cover stays and the phone is asked');
  await finish(s).catch(() => {});
  // D1: a computer left in view (the five-minute timer is sped up here: only its length is changed, the rule is the same)
  s = await session('linda.pillay@example.com', seedDocs(), { ua: PHONE, localhost: true });
  await s.page.addInitScript(() => { const st = window.setTimeout; window.setTimeout = (f, ms, ...a) => st(f, ms >= 1000 ? Math.max(80, ms / 3000) : ms, ...a); });
  auth = await authenticator(s, true); await reopen(s);
  await s.go('me'); await s.page.waitForSelector('#bio-on'); await s.page.click('#bio-on'); await s.page.waitForFunction(() => !!localStorage.getItem('church_hub_biolock:demo-church-hub'), null, { timeout: 6000 });
  await auth.verified(false);
  await s.page.evaluate(() => { const d = Date.now; Date.now = () => d.call(Date) + 4 * 60000; }); await s.page.waitForTimeout(600);
  check(!(await locked(s)), 'a computer left in view for 4 minutes (1 minute chosen): not locked, the least is 5');
  await s.page.evaluate(() => { const d = Date.now; Date.now = () => d.call(Date) + 2 * 60000; }); await s.page.waitForTimeout(700);
  check(await locked(s), 'left for 6 minutes with no touch, key or mouse: locked – with the window never hidden');
  await finish(s).catch(() => {});
  ({ s, auth } = await armed('linda.pillay@example.com'));
  await auth.verified(false);
  await s.page.evaluate(() => { const d = Date.now; Date.now = () => d.call(Date) + 20 * 60000; }); await s.page.mouse.move(40, 40); await s.page.waitForTimeout(300);
  check(await locked(s), 'a computer that slept: the first touch afterwards finds it locked (the timer may not have run)');
  await finish(s).catch(() => {});
  ({ s, auth } = await armed('linda.pillay@example.com'));
  await auth.verified(false);
  await s.page.evaluate(() => { const d = Date.now; let skew = 0; Date.now = () => d.call(Date) + skew; window.__skew = n => { skew = n; }; });
  for (let i = 0; i < 4; i++) { await s.page.evaluate(i => window.__skew((i + 1) * 3 * 60000), i); await s.page.mouse.move(50 + i, 60 + i); await s.page.waitForTimeout(100); }
  check(!(await locked(s)), 'touching it every 3 minutes keeps it unlocked');
  await finish(s).catch(() => {});

  console.log('What the phone is shown, and told:');
  ({ s, auth } = await capable());
  await s.page.evaluate(() => {
    window.__seen = { create: null, get: null, signals: [] };
    const c = navigator.credentials, mk = c.create.bind(c), gt = c.get.bind(c);
    c.create = o => { window.__seen.create = { name: o.publicKey.user.name, displayName: o.publicKey.user.displayName, resident: o.publicKey.authenticatorSelection.residentKey }; return mk(o); };
    c.get = o => { window.__seen.get = { transports: o.publicKey.allowCredentials[0].transports }; return gt(o); };
    PublicKeyCredential.signalUnknownCredential = o => { window.__seen.signals.push(o); return Promise.resolve(); };
  });
  await s.go('me'); await s.page.waitForSelector('#bio-on'); await s.page.click('#bio-on'); await s.page.waitForFunction(() => !!localStorage.getItem('church_hub_biolock:demo-church-hub'), null, { timeout: 6000 });
  rec = await record(s);
  let seen = await s.page.evaluate(() => window.__seen);
  check(seen.create && seen.create.name === 'Church & Trellis lock' && seen.create.displayName === 'Church & Trellis lock' && seen.create.resident === 'discouraged', 'the key the phone keeps is named “Church & Trellis lock” (nothing about the person, not “this-device”) and is not a discoverable passkey');
  await auth.verified(true); await hide(s); await back(s, 61000); await s.page.waitForTimeout(500);
  seen = await s.page.evaluate(() => window.__seen);
  check(!!seen.get && seen.get.transports.join() === 'internal', 'unlocking asks only this phone’s own check (no “use another phone” QR code)');
  await s.page.click('#bio-on'); await s.page.waitForTimeout(300);
  seen = await s.page.evaluate(() => window.__seen);
  check(seen.signals.length === 1 && seen.signals[0].credentialId === rec.id && seen.signals[0].rpId === 'localhost', 'switching it off tells the browser the key is no longer used');
  await s.page.click('#bio-on'); await s.page.waitForFunction(() => !!localStorage.getItem('church_hub_biolock:demo-church-hub'), null, { timeout: 6000 }).catch(() => {});
  await s.page.evaluate(() => document.querySelector('[data-act="hub:signout"]').click()); await s.page.waitForSelector('[data-act="hub:signoutyes"]');
  await s.page.click('[data-act="hub:signoutyes"]'); await s.page.waitForSelector('.signin-card', { timeout: 6000 }).catch(() => {});
  seen = await s.page.evaluate(() => window.__seen);
  check(seen.signals.length === 2 && (await record(s)) === null, 'signing out tells it too, and signing out is not held up');
  await finish(s).catch(() => {});

  console.log('Another person signing in on the same device:');
  // The first person's sign-in ended without their choosing “Sign out” (so nothing removed the lock's record), and the app is opened afresh:
  // when it is someone else who signs in, her copy of the device is wiped first (js/store.js ownCopy) and no lock is left for her.
  const stale = owner => async who => {
    const t = await session(who, seedDocs(), { ua: PHONE, localhost: true });
    await authenticator(t, false);
    await t.page.addInitScript(o => { try { localStorage.setItem('church_hub_biolock', JSON.stringify({ v: 1, id: 'left-by-the-first-person', on: true, last: 0, away: 'now' })); localStorage.setItem('church_hub_offline_owner:demo-church-hub', o); } catch (e) {} }, owner);
    await t.page.reload(); await t.page.waitForTimeout(2500); return t;
  };
  s = await stale('tim.jacobs@example.com')('linda.pillay@example.com');
  check(!(await locked(s)) && (await record(s)) === null, 'a second person signing in on a device the first never signed out of finds no lock and no record');
  await finish(s).catch(() => {});
  s = await stale('linda.pillay@example.com')('linda.pillay@example.com');
  check(await locked(s), 'the same person coming back finds her own lock (so the check above is a real one)');
  s.errs.length = 0; await finish(s).catch(() => {});

  console.log('One lock per church:');
  const OLD = 'church_hub_biolock', MINE = 'church_hub_biolock:demo-church-hub', OTHER = 'church_hub_biolock:demo-other', BOTH = OLD + ' ' + MINE;
  const locks = async s => (await keys(s)).filter(k => k !== 'church_hub_biolock_asked').sort().join(' ');
  const openAt = async (s, q) => { await s.page.goto(s.page.url().split(/[?#]/)[0] + q); await s.page.waitForSelector('.app, #biolock, .signin-card h1', { timeout: 8000, state: 'attached' }); await s.page.waitForTimeout(400); };
  ({ s, auth } = await armed(TIM));
  check((await locks(s)) === MINE, 'the record’s name carries the church’s project id');
  // the phone as it was before this change: the same record under the device's one name
  await s.page.evaluate(([o, m]) => { localStorage.setItem(o, localStorage.getItem(m)); localStorage.removeItem(m); }, [OLD, MINE]);
  await auth.verified(false); await reopen(s);
  check(await locked(s) && (await locks(s)) === OLD, 'a phone locked before this change: still locked when it is opened, and nothing is moved while it is locked');
  await openAt(s, '?c=demo-not-saved-here');
  check(await locked(s), '… a link to a church this phone does not know leaves it locked');
  await openAt(s, '');
  await auth.verified(true); await s.page.click('#bio-unlock'); await s.page.waitForFunction(() => !document.getElementById('biolock'), null, { timeout: 4000 }).catch(() => {});
  check(!(await locked(s)) && (await locks(s)) === BOTH && await s.page.evaluate(([o, m]) => localStorage.getItem(o) === localStorage.getItem(m), [OLD, MINE]), 'the same fingerprint opens it, and the record is kept under the church’s own name and, the same, under the old one');
  await s.go('me'); await s.page.waitForSelector('#bio-on');
  check(await s.page.$eval('#bio-on', e => e.checked), '… the switch on Me still shows on: nothing to set up again');
  // a second church on the same phone
  await s.page.evaluate(() => Church.save(localStorage, 'demo-other', { apiKey: 'test-only', projectId: 'demo-other', authDomain: 'localhost', appId: 'test' }));
  await openAt(s, '?c=demo-other');
  check(!(await locked(s)) && await s.page.evaluate(() => CHURCH_HUB_CHURCH.projectId === 'demo-other'), 'the second church has no lock of its own yet');
  await s.page.evaluate(() => { location.hash = '#/me'; }); await s.page.waitForSelector('#bio-on');
  check(!(await s.page.$eval('#bio-on', e => e.checked)), '… and its switch on Me is off');
  await s.page.click('#bio-on'); await s.page.waitForFunction(k => !!localStorage.getItem(k), OTHER, { timeout: 6000 }).catch(() => {});
  check((await locks(s)) === BOTH + ' ' + OTHER, 'switched on there: each church has its own');
  await s.page.evaluate(() => document.querySelector('[data-act="hub:signout"]').click()); await s.page.waitForSelector('[data-act="hub:signoutyes"]');
  await s.page.click('[data-act="hub:signoutyes"]'); await s.page.waitForSelector('.signin-card', { timeout: 6000 }).catch(() => {});
  check(!!(await s.page.$('.signin-card')) && (await locks(s)) === BOTH, 'signing out of the second church removes its lock and leaves the first church’s, under both its names');
  await auth.verified(false); await s.page.evaluate(() => { Church.forget(localStorage, 'demo-other'); }); await openAt(s, '');
  check(await locked(s), '… the first church is still locked when it is opened');
  // the demo on the same phone
  await openAt(s, '?demo');
  await s.page.evaluate(() => { BioLock.forget(localStorage, 'sign-out'); });
  check((await locks(s)) === BOTH, 'signing out of the demo leaves it too');
  // the shared-computer tick
  await openAt(s, ''); await s.page.evaluate(k => { localStorage.setItem(k, localStorage.getItem('church_hub_biolock:demo-church-hub')); Store.setSharedComputer(true); }, OTHER);
  check((await keys(s)).length === 0, 'the shared-computer tick removes every church’s, and leaves nothing');
  await finish(s).catch(() => {});

  console.log('A page of the older version, still open beside the new one:');
  // The same device and storage, with js/biolock.js as it was before 24 Dec 2026 (it knows only the device's one name)
  const olderPage = async s => {
    const page = await s.page.context().newPage(), home = s.page.url().split(/[?#]/)[0], t = { page };
    await page.route(u => !u.href.startsWith(home.slice(0, home.indexOf('/index.html'))), r => r.abort());
    await page.route(u => /\/js\/biolock\.js$/.test(u.pathname), r => r.fulfill({ path: ctx.path.join(ctx.TESTS, 'fixtures/biolock-one-per-device.js'), contentType: 'text/javascript' }));
    await page.addInitScript(([src, seed, mail]) => {
      window.CHURCH_HUB_FIREBASE = { apiKey: 'test-only', projectId: 'demo-church-hub', authDomain: 'localhost', appId: 'test' };
      (0, eval)(src); window.__fake.seed(seed); window.__fake.setUser({ email: mail, emailVerified: true });
      const g = navigator.credentials.get.bind(navigator.credentials); window.__gets = 0; navigator.credentials.get = o => { window.__gets++; return g(o); };
    }, [ctx.fake, seedDocs(), TIM]);
    const cdp = await page.context().newCDPSession(page); await cdp.send('WebAuthn.enable');
    const id = (await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: false, hasUserVerification: true, isUserVerified: false, automaticPresenceSimulation: true } })).authenticatorId;
    for (const c of await auth.creds()) await cdp.send('WebAuthn.addCredential', { authenticatorId: id, credential: c });   // the phone's own key: one phone, two pages
    await page.goto(home); await page.waitForSelector('#biolock', { timeout: 8000, state: 'attached' }).catch(() => {}); await page.waitForTimeout(300);
    return Object.assign(t, { verified: v => cdp.send('WebAuthn.setUserVerified', { authenticatorId: id, isUserVerified: v }), gets: () => page.evaluate(() => window.__gets) });
  };
  ({ s, auth } = await armed(TIM));
  await s.page.evaluate(([o, m]) => { localStorage.setItem(o, localStorage.getItem(m)); localStorage.removeItem(m); }, [OLD, MINE]);   // locked since before the change
  const o = await olderPage(s);
  check(await locked(o) && await o.page.evaluate(() => BioLock.write.toString().indexOf('place(') < 0), 'the older page is locked (and really runs the older js/biolock.js)');
  await s.page.bringToFront(); await hide(s); await back(s, 3600000); await s.page.waitForFunction(() => !document.getElementById('biolock'), null, { timeout: 4000 }).catch(() => {});
  check(!(await locked(s)) && (await locks(s)) === BOTH, 'the new page is unlocked with the fingerprint');
  await o.page.bringToFront(); let n = await o.gets(); await o.page.click('#bio-unlock'); await o.page.waitForTimeout(500);
  check(await locked(o) && (await o.gets()) === n + 1, 'a tap on Unlock on the older page still asks the phone, and without a yes it stays locked');
  await o.verified(true); await o.page.click('#bio-unlock'); await o.page.waitForFunction(() => !document.getElementById('biolock'), null, { timeout: 4000 }).catch(() => {});
  check(!(await locked(o)), '… and the same fingerprint opens it');
  await o.page.evaluate(() => { location.hash = '#/me'; }); await o.page.waitForSelector('#bio-on');
  check(await o.page.$eval('#bio-on', e => e.checked), '… its switch on Me shows on');
  await o.verified(false); n = await o.gets(); await hide(o); await back(o, 3600000); await o.page.waitForTimeout(500);
  check(await locked(o) && (await o.gets()) > n, '… and after an hour away it locks and asks again');
  await s.page.bringToFront(); await s.page.evaluate(() => document.querySelector('[data-act="hub:signout"]').click()); await s.page.waitForSelector('[data-act="hub:signoutyes"]');
  await s.page.click('[data-act="hub:signoutyes"]'); await s.page.waitForSelector('.signin-card', { timeout: 6000 }).catch(() => {});
  check(!!(await s.page.$('.signin-card')) && (await locks(s)) === '', 'signing out on the new page leaves no record behind under either name');
  await o.page.close(); await finish(s).catch(() => {});

  console.log('Where it is hidden:');
  s = await session(TIM, seedDocs(), { ua: PHONE, localhost: true }); await s.page.waitForTimeout(500);   // no fingerprint, face or screen lock on this phone
  await s.go('me'); await s.page.waitForTimeout(500);
  check(!(await s.page.$('#me-private')), 'a device that can’t do it has no “Keep it private on this phone” card');
  await s.go('home'); await s.page.waitForTimeout(300);
  check(!(await s.page.$('#bio-ask')), '… and Home doesn’t offer it');
  await finish(s);

  s = await session(TIM, seedDocs(), { app: { clientId: 'web-client.apps.googleusercontent.com' }, ua: PHONE, localhost: true });
  const a2 = await authenticator(s, true); await reopen(s);
  await s.go('me'); await s.page.waitForSelector('#me-private', { timeout: 6000 }).catch(() => {});
  text = await s.text();
  check(text.includes('Keep it private on this phone') && text.includes('isn’t in this version of the Android app yet') && !(await s.page.$('#bio-on')), 'today’s Android app (a WebView) shows one line saying so, and no switch');
  await s.go('home'); await s.page.waitForTimeout(300);
  check(!(await s.page.$('#bio-ask')), '… and Home doesn’t offer it there');
  // The line that said "install the newest app" goes with time (news/*.json), so a made-up one stands in: a What's new line
  // for the older app reaches this one. Dated today and put first, so it is among the two that Home shows
  await s.page.evaluate(() => { ChurchHubNews.unshift({ date: LeaveCore.iso(new Date()), who: ['oldapp'], text: 'A made-up line for the older app.' }); });
  await s.go('me'); await s.go('home'); await s.page.waitForTimeout(300);
  check((await s.text()).includes('A made-up line for the older app.'), 'a What’s new line for the older app (such as “install the newest one”) shows on Home there');
  await finish(s);

  console.log('In the Android app (Android’s own window asks, not the browser):');
  s = await session(TIM, seedDocs(), { app: { lock: true }, ua: PHONE, localhost: true });   // no virtual authenticator: nothing here may use WebAuthn
  await reopen(s);
  await s.page.evaluate(() => { window.__webauthn = 0; ['create', 'get'].forEach(k => { const o = navigator.credentials[k].bind(navigator.credentials); navigator.credentials[k] = x => { window.__webauthn++; return o(x); }; }); });
  const timesAsked = () => s.page.evaluate(() => (window.__unlocks || []).length);
  await s.go('me'); await s.page.waitForSelector('#me-private', { timeout: 6000 }).catch(() => {});
  text = await s.text();
  check(text.includes('Unlock with fingerprint or face') && !text.includes('isn’t in this version of the Android app yet') && !!(await s.page.$('#bio-on')), 'the Android app that has the lock shows the switch, not the one-line explanation');
  check(text.includes('Android checks them itself') && !text.includes('its own password store') && !/biometric/i.test(text), 'its small print is true for the app (Android checks; no key in a password store) and never says “biometric”');
  await s.go('home'); await s.page.waitForSelector('#bio-ask', { timeout: 6000 }).catch(() => {});
  check(!!(await s.page.$('#bio-ask')) && !(await s.text()).includes('now works in the Android app too'), 'Home offers it there too, and does not tell this app to update');
  await s.go('me'); await s.page.waitForSelector('#bio-on');
  const docs0 = await s.atRest();
  await s.page.click('#bio-on'); await s.page.waitForFunction(() => !!localStorage.getItem('church_hub_biolock:demo-church-hub'), null, { timeout: 6000 }).catch(() => {});
  rec = await record(s);
  check((await timesAsked()) === 1 && (await s.page.evaluate(() => window.__unlocks[0].title)) === 'Keep it private on this phone', 'switching on asks Android once, with the card’s own words as the window’s title');
  check(!!rec && rec.on === true && rec.id === 'android-app' && Object.keys(rec).sort().join() === 'away,id,last,on,v', 'the same small record is kept (its id is a plain word: there is no key in the app)');
  check((await s.page.evaluate(() => window.__webauthn)) === 0, 'nothing in the app goes through the browser’s WebAuthn');
  check(await s.atRest() === docs0 && !/android-app|biolock/i.test(JSON.stringify(await s.docsNow())), 'nothing about it is written to the database');
  await hide(s); await s.page.waitForTimeout(50);
  check(await locked(s), 'leaving the app covers it at once');
  await back(s, 30000); await s.page.waitForTimeout(250);
  check(!(await locked(s)) && (await timesAsked()) === 1, 'back inside the chosen minute: uncovered, and Android is not asked');
  await hide(s); await back(s, 61000); await s.page.waitForFunction(() => !document.getElementById('biolock'), null, { timeout: 4000 }).catch(() => {});
  check(!(await locked(s)) && (await timesAsked()) === 2 && (await s.page.evaluate(() => window.__unlocks[1].title)) === 'Church & Trellis is locked', 'back after the minute: Android is asked (“Church & Trellis is locked”), and a yes opens the app');
  // the app's own two calls (MainActivity onPause / onResume)
  await s.page.evaluate(() => window.churchHubAway()); await s.page.waitForTimeout(50);
  check(await locked(s), 'the app telling the page it was left covers it (even if the page was not told it was hidden)');
  await s.page.evaluate(() => { window.churchHubAway(); window.churchHubAway(); }); await s.page.waitForTimeout(50);
  check(await locked(s) && (await timesAsked()) === 2, '… and telling it twice does no harm');
  await s.page.evaluate(() => window.churchHubReturn()); await s.page.waitForTimeout(250);
  check(!(await locked(s)) && (await timesAsked()) === 2, 'the app coming back inside the minute just uncovers it');
  await s.page.evaluate(() => { window.churchHubAway(); const d = Date.now; Date.now = () => d.call(Date) + 61000; window.churchHubReturn(); window.churchHubReturn(); });
  await s.page.waitForFunction(() => !document.getElementById('biolock'), null, { timeout: 4000 }).catch(() => {});
  check(!(await locked(s)) && (await timesAsked()) === 3, 'coming back after the minute asks Android once (calling it twice does not ask twice)');
  // what Android says when the owner doesn't say yes
  await s.page.evaluate(() => { window.__lockAnswer = 'cancel'; window.churchHubAway(); const d = Date.now; Date.now = () => d.call(Date) + 61000; window.churchHubReturn(); });
  await s.page.waitForTimeout(300);
  check(await locked(s) && (await msg(s)).includes('Tap Unlock when you’re ready'), 'closing Android’s window leaves it locked with a kind “Tap Unlock when you’re ready”');
  await s.page.click('#bio-unlock'); await s.page.waitForTimeout(300);
  check(await locked(s) && (await msg(s)).includes('That didn’t work. Try again when you’re ready.') && await other(s), 'tapping Unlock and closing it again says so kindly, and “Use another way to sign in” is in sight');
  await s.page.evaluate(() => { window.__lockAnswer = 'none'; }); await s.page.click('#bio-unlock'); await s.page.waitForTimeout(300);
  check((await msg(s)).includes('set up for this any more') && await locked(s), 'if the phone has no fingerprint, face or screen lock any more it says so, and still does not lock anyone out');
  await s.page.evaluate(() => { window.__lockAnswer = 'ok'; }); await s.page.click('#bio-unlock'); await s.page.waitForFunction(() => !document.getElementById('biolock'), null, { timeout: 4000 }).catch(() => {});
  check(!(await locked(s)) && (await s.page.evaluate(() => window.__webauthn)) === 0, 'a yes opens it, and WebAuthn was never used');
  await s.page.click('#bio-on'); await s.page.waitForTimeout(300);
  check((await record(s)) === null, 'switching it off removes the record');
  await finish(s);

  s = await session(TIM, seedDocs(), { app: { lock: 'unavailable' }, ua: PHONE, localhost: true }); await reopen(s);   // Android 9 or older, or no screen lock set
  await s.go('me'); await s.page.waitForTimeout(500);
  check(!(await s.page.$('#me-private')), 'an Android app on a phone that can’t do it has no card (and not the “not in this version” line either)');
  await s.go('home'); await s.page.waitForTimeout(300);
  check(!(await s.page.$('#bio-ask')), '… and Home doesn’t offer it');
  await finish(s);

  s = await session(TIM, seedDocs(), { app: { lock: true }, ua: PHONE, localhost: true }); await reopen(s);
  await s.go('me'); await s.page.waitForSelector('#bio-on'); await s.page.click('#bio-on'); await s.page.waitForFunction(() => !!localStorage.getItem('church_hub_biolock:demo-church-hub'), null, { timeout: 6000 }).catch(() => {});
  await reopen(s); await s.page.waitForSelector('#biolock', { timeout: 4000 }).catch(() => {});
  await s.page.waitForFunction(() => !document.getElementById('biolock'), null, { timeout: 4000 }).catch(() => {});
  check(!(await locked(s)) && (await timesAsked()) >= 1, 'opening the app afresh (a cold start) asks Android by itself and a yes opens it');
  await s.page.evaluate(() => { localStorage.setItem('__lockAnswer', 'cancel'); }); await reopen(s); await s.page.waitForTimeout(400);   // the answer is kept across the reload
  check(await locked(s) && !(await s.page.$('#app:not([inert])')), 'a cold start that Android doesn’t say yes to stays locked');
  await finish(s);

  console.log('The demo is never locked:');
  const page = await ctx.browser.newPage();
  await page.route(u => !u.href.startsWith('http://127.0.0.1'), r => r.abort());
  await page.goto(ctx.BASE + '?demo'); await page.selectOption('#si-any', 'p14'); await page.click('[data-act="hub:signinany"]');
  await page.goto(ctx.BASE + '?demo#/me'); await page.waitForTimeout(400);
  check(!(await page.$('#me-private')) && !(await page.$('#biolock')), 'no card and no lock in the demo');
  await page.close();

  console.log('A locked phone whose app has rested (hidden for 2 minutes: js/store.js "a tab nobody is looking at rests"):');
  ({ s, auth } = await capable());
  await s.go('me'); await s.page.waitForSelector('#bio-on'); await s.page.click('#bio-on'); await s.page.waitForFunction(() => !!localStorage.getItem('church_hub_biolock:demo-church-hub'), null, { timeout: 6000 }).catch(() => {});
  // it rests only beside another Church & Trellis tab: a page of the same website that holds a tab's lock
  const beside = await s.page.context().newPage(); await beside.goto(new URL('js/version.js', s.page.url()).href);
  await beside.evaluate(() => new Promise(r => navigator.locks.request('church_trellis_tab:demo-church-hub:other', () => { r(); return new Promise(() => {}); })));
  await s.atRest(); await auth.verified(false); await s.page.clock.install(); await hide(s);
  let slept = false; await s.page.clock.fastForward(121000);
  for (let i = 0; i < 6 && !slept; i++) { slept = await s.page.waitForFunction(() => Store.resting() && !window.__fake.net, null, { timeout: 400, polling: 20 }).then(() => true, () => false); if (!slept) await s.page.clock.fastForward(11000); }
  await s.page.evaluate(() => { window.__fake.docs['people/p14'].mobile = '0827776666'; }); await back(s);
  check(slept && await s.page.waitForFunction(() => !!document.getElementById('biolock') && !Store.resting() && Store.get('people', 'p14').mobile === '0827776666', null, { timeout: 8000, polling: 30 }).then(() => true, () => false), 'coming back: the lock is over it, and underneath the app has caught up');
  await auth.verified(true); await s.page.click('#bio-unlock');
  check(await s.page.waitForFunction(() => !document.getElementById('biolock'), null, { timeout: 8000, polling: 30 }).then(() => true, () => false), '… and it unlocks as always'); await finish(s);

  console.log('The lock looks right at 390px and in dark mode:');
  ({ s, auth } = await capable());
  await s.go('me'); await s.page.waitForSelector('#bio-on'); await s.page.click('#bio-on'); await s.page.waitForFunction(() => !!localStorage.getItem('church_hub_biolock:demo-church-hub'), null, { timeout: 6000 }).catch(() => {});
  await auth.verified(false); await s.page.evaluate(() => Store.pref('mode', 'dark')); await reopen(s);
  const fit = await s.page.evaluate(() => {
    const b = document.getElementById('bio-unlock'), r = b && b.getBoundingClientRect(), root = document.documentElement;
    return { w: window.innerWidth, scroll: root.scrollWidth, left: r && r.left, right: r && r.right, dark: root.getAttribute('data-mode'), bg: getComputedStyle(document.getElementById('biolock')).backgroundColor };
  });
  check(fit.w <= 400 && fit.scroll <= fit.w && fit.left >= 0 && fit.right <= fit.w, 'at phone width the lock fits with one big Unlock button and no sideways scrolling');
  check(fit.dark === 'dark' && /rgb\((\d+), (\d+), (\d+)\)/.test(fit.bg) && Math.max.apply(null, fit.bg.match(/\d+/g).slice(0, 3).map(Number)) < 80, 'in dark mode the lock is dark (it follows the theme)');
  await finish(s);

  console.log('Locked, with a correction noted where there was no signal (step O3b; Linda – administrator):');
  {
    ({ s, auth } = await capable({}, 'linda.pillay@example.com'));
    await s.settle(); await s.page.waitForLoadState('networkidle'); await s.page.context().setOffline(true); await s.go('people/p/p20'); await s.page.click('.edit-main'); await s.page.waitForSelector('#cn-f');
    await s.page.fill('#cn-mobile', '083 555 0777'); await s.page.click('[data-act="people:cnkeep"]'); await s.page.context().setOffline(false);
    await s.go('me'); await s.page.waitForSelector('#bio-on', { state: 'attached' }); await s.page.evaluate(() => document.getElementById('bio-on').click());
    await s.page.waitForFunction(() => !!localStorage.getItem('church_hub_biolock:demo-church-hub'), null, { timeout: 8000 }).catch(() => {});
    await s.go('home'); await auth.verified(false); await reopen(s);
    const readable = () => s.page.evaluate(() => {   // what can be seen or reached: everything that isn't under the lock
      const row = document.querySelector('.cn-row'), box = row && row.getBoundingClientRect(), top = box && document.elementFromPoint(box.x + box.width / 2, Math.min(innerHeight - 5, Math.max(5, box.y + 5)));
      return { lock: document.getElementById('biolock').textContent, row: !!row && !row.closest('[inert]'), top: !!top && !!top.closest('.cn-row') };
    });
    let seen = await readable();
    check(await locked(s) && !/Kavi|0777/.test(seen.lock) && !seen.row && !seen.top, 'neither the name nor the number can be read or reached');
    await s.page.click('#biolock details.menu summary'); await s.page.click('#biolock [data-act="hub:biolockout"]'); await s.page.waitForSelector('#biolock #bio-out'); seen = await readable();
    check(/1 correction you noted with no signal hasn’t been saved yet/.test(seen.lock) && !/Kavi|0777/.test(seen.lock), 'the sign-out question on the lock says how many, and no more');
    await s.page.click('[data-act="hub:signoutyes"]'); await s.page.waitForSelector('.signin-card', { timeout: 8000 });
    check(await s.page.evaluate(() => !Object.keys(localStorage).some(k => k.startsWith('church_hub_contact:'))), 'signing out there forgets it too');
    s.errs = s.errs.filter(x => !/ERR_INTERNET_DISCONNECTED/.test(x));   // the browser's own, for the page's small icon while the signal was off
    await finish(s);
  }
};
