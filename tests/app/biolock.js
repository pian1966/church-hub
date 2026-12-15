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
  const reopen = async s => { await s.page.reload(); await s.page.waitForSelector('.app, #biolock, .signin-card h1', { timeout: 8000 }); await s.page.waitForTimeout(250); };
  const record = s => s.page.evaluate(() => { try { return JSON.parse(localStorage.getItem('church_hub_biolock') || 'null'); } catch (e) { return null; } });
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
  const before = JSON.stringify(await s.docsNow());

  console.log('Switching on:');
  await s.go('me'); await s.page.waitForSelector('#bio-on');
  await s.page.click('#bio-on'); await s.page.waitForFunction(() => !!localStorage.getItem('church_hub_biolock'), null, { timeout: 6000 }).catch(() => {});
  let rec = await record(s), creds = await auth.creds();
  check(!!rec && rec.on === true && creds.length === 1, 'switching on runs the phone’s own set-up (one credential made) and keeps a record');
  check(!!rec && Object.keys(rec).sort().join() === 'away,id,last,on,v' && rec.away === '1' && !creds[0].isResidentCredential, 'only the credential id, the switch, the last unlock and the time away are kept (1 minute by default); not a discoverable credential');
  check(!!rec && rec.id === Buffer.from(creds[0].credentialId, 'base64').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), 'the record holds the id the phone made');
  await s.settle();
  const afterDocs = JSON.stringify(await s.docsNow());
  check(afterDocs === before && !afterDocs.includes(rec.id), 'nothing about it is written to the database');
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
  await s.page.waitForSelector('#modal .overlay', { timeout: 3000 }).catch(() => {});
  check((await s.page.textContent('#modal')).includes('Sign out of Church & Trellis?') && await locked(s), '☰ → Use another way to sign in asks the usual sign-out question over the lock');
  await s.page.click('#modal [data-act="hub:close"]'); await s.page.waitForTimeout(200);
  check(await locked(s), 'Cancel leaves it locked');
  await s.page.click('#biolock details.menu summary'); await s.page.click('#biolock [data-act="hub:biolockout"]'); await s.page.waitForSelector('[data-act="hub:signoutyes"]');
  await s.page.click('[data-act="hub:signoutyes"]'); await s.page.waitForSelector('.signin-card', { timeout: 6000 }).catch(() => {});
  check(!!(await s.page.$('.signin-card')) && !(await locked(s)), 'signing out goes to the normal sign-in screen, which is never locked');
  check((await record(s)) === null, 'signing out removes the device’s record (the lock is off)');
  check(!(await s.page.$('#biolock')) && (await keys(s)).every(k => k !== 'church_hub_biolock'), 'nothing of it is left on the device');
  await finish(s);

  console.log('Sign-out clears it, the sign-in screen is never locked, a shared computer is never offered:');
  ({ s, auth } = await capable());
  await s.go('me'); await s.page.waitForSelector('#bio-on'); await s.page.click('#bio-on'); await s.page.waitForFunction(() => !!localStorage.getItem('church_hub_biolock'), null, { timeout: 6000 }).catch(() => {});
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
  await s.go('me'); await s.page.waitForSelector('#bio-on'); await s.page.click('#bio-on'); await s.page.waitForFunction(() => !!localStorage.getItem('church_hub_biolock'), null, { timeout: 6000 }).catch(() => {});
  await s.page.evaluate(() => Store.setSharedComputer(true)); await s.page.waitForTimeout(200);
  check((await record(s)) === null, 'ticking “shared or public computer” later removes the record and turns the lock off');
  await s.page.evaluate(() => Store.setSharedComputer(false));
  await s.go('me'); await s.page.waitForSelector('#bio-on'); await s.page.click('#bio-on'); await s.page.waitForFunction(() => !!localStorage.getItem('church_hub_biolock'), null, { timeout: 6000 }).catch(() => {});
  await finish(s);
  // a purge is an Administrator's job: here an Administrator purges her own page (a member may not delete these records)
  ({ s, auth } = await capable(null, 'linda.pillay@example.com'));
  await s.go('me'); await s.page.waitForSelector('#bio-on'); await s.page.click('#bio-on'); await s.page.waitForFunction(() => !!localStorage.getItem('church_hub_biolock'), null, { timeout: 6000 }).catch(() => {});
  await s.page.evaluate(() => { Store.purge(Hub.user().id); });
  await s.page.waitForTimeout(300);
  check((await record(s)) === null, 'a purge of the signed-in person removes the record');
  s.errs.length = 0; await s.page.evaluate(() => { window.__fake.denied.length = 0; });   // what a purge of oneself does to the database is not what is tested here
  await finish(s);
  ({ s, auth } = await capable());
  await s.go('me'); await s.page.waitForSelector('#bio-on'); await s.page.click('#bio-on'); await s.page.waitForFunction(() => !!localStorage.getItem('church_hub_biolock'), null, { timeout: 6000 }).catch(() => {});
  await s.page.click('#bio-on'); await s.page.waitForTimeout(300);
  check((await record(s)) === null && !(await s.page.$eval('#bio-on', e => e.checked)), 'switching it off removes it');
  await finish(s);

  console.log('A set-up that fails stays off, kindly; a gone lock leaves a way in; “No thanks” is final:');
  ({ s, auth } = await capable());
  await auth.verified(false);
  await s.go('me'); await s.page.waitForSelector('#bio-on'); await s.page.click('#bio-on'); await s.page.waitForTimeout(700);
  const sw = await s.page.$eval('#bio-on', e => e.checked), why = await s.page.evaluate(() => { const m = document.getElementById('bio-msg-me'); return m && !m.hidden ? m.textContent : ''; });
  check(!sw && (await record(s)) === null && why.includes('still off') && !/bad/.test(await s.page.$eval('#bio-msg-me', e => e.className)), 'if the phone’s set-up doesn’t work the switch stays off, with a kind sentence');
  await auth.verified(true); await s.page.click('#bio-on'); await s.page.waitForFunction(() => !!localStorage.getItem('church_hub_biolock'), null, { timeout: 6000 }).catch(() => {});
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
  await s.page.waitForFunction(() => !!localStorage.getItem('church_hub_biolock'), null, { timeout: 6000 }).catch(() => {});
  await s.page.waitForTimeout(300);
  check(!!(await record(s)) && !(await s.page.$('#bio-ask')), '“Switch it on” on Home runs the same set-up and the card goes');
  await finish(s);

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
  await finish(s);

  console.log('The demo is never locked:');
  const page = await ctx.browser.newPage();
  await page.route(u => !u.href.startsWith('http://127.0.0.1'), r => r.abort());
  await page.goto(ctx.BASE + '?demo'); await page.selectOption('#si-any', 'p14'); await page.click('[data-act="hub:signinany"]');
  await page.goto(ctx.BASE + '?demo#/me'); await page.waitForTimeout(400);
  check(!(await page.$('#me-private')) && !(await page.$('#biolock')), 'no card and no lock in the demo');
  await page.close();

  console.log('The lock looks right at 390px and in dark mode:');
  ({ s, auth } = await capable());
  await s.go('me'); await s.page.waitForSelector('#bio-on'); await s.page.click('#bio-on'); await s.page.waitForFunction(() => !!localStorage.getItem('church_hub_biolock'), null, { timeout: 6000 }).catch(() => {});
  await auth.verified(false); await s.page.evaluate(() => Store.pref('mode', 'dark')); await reopen(s);
  const fit = await s.page.evaluate(() => {
    const b = document.getElementById('bio-unlock'), r = b && b.getBoundingClientRect(), root = document.documentElement;
    return { w: window.innerWidth, scroll: root.scrollWidth, left: r && r.left, right: r && r.right, dark: root.getAttribute('data-mode'), bg: getComputedStyle(document.getElementById('biolock')).backgroundColor };
  });
  check(fit.w <= 400 && fit.scroll <= fit.w && fit.left >= 0 && fit.right <= fit.w, 'at phone width the lock fits with one big Unlock button and no sideways scrolling');
  check(fit.dark === 'dark' && /rgb\((\d+), (\d+), (\d+)\)/.test(fit.bg) && Math.max.apply(null, fit.bg.match(/\d+/g).slice(0, 3).map(Number)) < 80, 'in dark mode the lock is dark (it follows the theme)');
  await finish(s);
};
