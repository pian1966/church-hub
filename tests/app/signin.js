/* Church & Trellis – browser test, part: signing in: strangers, the sign-in screen, email links, the Android app, iPhone, downloads, first-time setup.
 * One part of tests/app.test.js, which starts the browser and runs every part in turn: node tests/app.test.js */
'use strict';
module.exports = async function (ctx) {
  const { BASE, PNG, check, finish, seedDocs, session, tour } = ctx;
  let docs, s, t;
  console.log('Stranger:');
  s = await session('stranger@example.com', seedDocs());
  check((await s.page.textContent('.signin-card')).includes('No access yet'), 'is told they have no access');
  await finish(s);

  /* ---------- Signed out: sign-in screen ---------- */
  console.log('Sign-in screen:');
  s = await session('', seedDocs());
  const card = await s.page.textContent('.signin-card');
  check(card.includes('Sign in with Google') && card.includes('Email me a link') && card.includes('Try the demo'), 'offers Google, email link and the demo');
  // On a phone every way in is on one screen, with one main button; the long words about a shared computer wait behind the "i"
  await s.page.setViewportSize({ width: 390, height: 844 });
  const phone = await s.page.evaluate(() => {
    const ways = ['[data-act="hub:google"]', '#si-email', '[data-act="hub:sendlink"]', '[data-act="hub:pinstart"]', '[data-act="hub:havecode"]', '#si-shared', '.si-demo'];
    const low = ways.filter(q => { const e = document.querySelector('.signin-card ' + q); return !e || e.getBoundingClientRect().bottom > 844; });
    const small = [...document.querySelectorAll('.signin-card :is(.btn, .si-i, .si-demo, .shared-pc, #si-email)')].filter(e => e.getBoundingClientRect().height < 36).map(e => e.className);
    return { low, small, scroll: document.documentElement.scrollHeight, main: [...document.querySelectorAll('.signin-card .btn.main')].map(e => e.dataset.act),
      why: document.getElementById('si-why').textContent, shown: document.querySelector('.signin-card').innerText };
  });
  check(!phone.low.length && phone.scroll <= 844, 'on a phone every way in is on one screen (390 × 844)' + (phone.low.length ? ': below it ' + phone.low.join(' ') : ''));
  check(phone.main.join() === 'hub:google' && !phone.small.length, 'one main button, Sign in with Google, and nothing to tap is under 36 px');
  check(phone.why.includes('can’t save changes offline') && !phone.shown.includes('can’t save changes offline') && phone.shown.includes('This is a shared or public computer'), 'the shared-computer tick stays in sight, its long explanation behind the “i”');
  await s.page.click('.si-i');
  check(await s.page.isVisible('#si-why') && await s.page.getAttribute('.si-i', 'aria-expanded') === 'true' && !(await s.page.isChecked('#si-shared')), 'tapping the “i” explains and does not tick the box');
  await s.page.click('.si-i');
  check(!(await s.page.isVisible('#si-why')), '…and tapping it again puts the explanation away');
  await s.page.setViewportSize({ width: 1280, height: 720 });
  await s.page.fill('#si-email', 'tim.jacobs@example.com'); await s.page.click('[data-act="hub:sendlink"]'); await s.settle();
  check((await s.page.textContent('.signin-card')).includes('Check your email'), 'email link: asks them to check their email');
  await s.page.click('[data-act="hub:restart"]');
  await s.page.evaluate(() => { window.__fake.nextUser = { email: 'Tim.Jacobs@example.com', emailVerified: true }; });
  await s.page.click('[data-act="hub:google"]'); await s.page.waitForSelector('.app', { timeout: 5000 }).catch(() => {});
  check(!!(await s.page.$('.app')), 'Google sign-in works (email in any capitals)');
  // Going Back past the first screen asks first
  await s.page.goBack().catch(() => {}); await s.page.waitForSelector('[data-act="hub:stay"]', { timeout: 3000 }).catch(() => {});
  check((await s.page.textContent('#modal').catch(() => '')).includes('Leave Church & Trellis?'), 'Back past the first screen asks “Leave Church & Trellis?”');
  await s.page.click('[data-act="hub:stay"]'); await s.settle();
  check(!!(await s.page.$('.app')) && !(await s.page.$('#modal .overlay')), '“Stay” keeps them in Church & Trellis');
  await s.page.click('.side [data-act="hub:signout"]');
  check((await s.page.textContent('#modal')).includes('Sign out of Church & Trellis?') && !!(await s.page.$('.app')), 'Sign out asks first');
  await s.page.click('[data-act="hub:signoutyes"]'); await s.settle();
  check((await s.page.textContent('.signin-card')).includes('Sign in with Google'), 'signing out returns to the sign-in screen');
  await finish(s);

  console.log('Which church (?c=):');
  s = await session('', seedDocs());
  await s.page.evaluate(() => localStorage.setItem('church_hub_church:demo-other', JSON.stringify({ apiKey: 'k', authDomain: 'localhost', projectId: 'demo-other', appId: 'x' })));
  await s.page.goto(BASE + '?c=demo-other'); await s.page.waitForSelector('.signin-card h1');
  check(await s.page.evaluate(() => window.CHURCH_HUB_FIREBASE.projectId === 'demo-other' && localStorage.getItem('church_hub_current') === 'demo-other'), 'a church’s own link opens that church and the device remembers it');
  await finish(s);

  console.log('Email link opened in a different browser (e.g. tapped in Gmail):');
  s = await session('', seedDocs());
  await s.page.goto(BASE + '?apiKey=x&mode=signIn&oobCode=abc'); await s.page.waitForSelector('.signin-card h1'); await s.page.waitForTimeout(300);
  check((await s.page.textContent('.signin-card')).includes('Confirm your email'), 'asks them to confirm their email (and the question stays on screen)');
  await s.page.evaluate(() => { window.__fake.nextUser = { email: 'tim.jacobs@example.com', emailVerified: true }; });
  await s.page.fill('#si-email', 'tim.jacobs@example.com'); await s.page.click('[data-act="hub:finishlink"]'); await s.page.waitForSelector('.app', { timeout: 5000 }).catch(() => {});
  check(!!(await s.page.$('.app')) && await s.page.evaluate(() => window.__fake.linkSignIns[0][0] === 'tim.jacobs@example.com'), 'typing the email signs them in');
  await finish(s);

  console.log('The demo’s “Choose who to be”, on a phone:');
  s = await session('', seedDocs());
  await s.page.setViewportSize({ width: 390, height: 844 });
  await s.page.goto(BASE + '?demo'); await s.page.waitForSelector('#si-any', { state: 'attached' });
  check(await s.page.evaluate(() => { const two = [...document.querySelectorAll('.pick')].find(p => p.children.length > 1), a = two.children[0].getBoundingClientRect(), b = two.children[1].getBoundingClientRect(); return a.top === b.top && b.left > a.right && document.documentElement.scrollWidth <= 390; }), 'two people beside each other');
  await finish(s);

  /* ---------- One device, two churches (step 19.3): the link, the email, "who", and the shared-computer tick ---------- */
  {
    const HOME = 'demo-church-hub', OTHER = 'demo-other', TIM = 'tim.jacobs@example.com', ANN = 'ann.other@example.com';
    const LINK = 'apiKey=x&mode=signIn&oobCode=abc';
    const kept = k => s.page.evaluate(k => localStorage.getItem(k), k);
    const at = async q => { await s.page.goto(BASE + q); await s.page.waitForSelector('.app, .signin-card h1', { timeout: 8000 }); await s.page.waitForTimeout(300); };
    const where = () => s.page.evaluate(() => location.search + location.hash);
    const card = () => s.page.textContent('.signin-card').catch(() => '');
    const inApp = () => s.page.waitForSelector('.app', { timeout: 5000 }).then(() => true, () => false);
    const save = () => s.page.evaluate(id => Church.save(localStorage, id, { apiKey: 'k', authDomain: 'localhost', projectId: id, appId: 'x' }), OTHER);
    /** Ask for a link; returns the address Firebase is told to send them back to. */
    const send = async email => {
      await s.page.evaluate(() => { const a = window.firebase.auth(), was = a.sendSignInLinkToEmail; a.sendSignInLinkToEmail = function (e, o) { window.__url = o.url; return was.apply(this, arguments); }; });
      await s.page.fill('#si-email', email); await s.page.click('[data-act="hub:sendlink"]'); await s.settle();
      return s.page.evaluate(() => window.__url);
    };
    const signsIn = email => s.page.evaluate(e => { window.__fake.nextUser = { email: e, emailVerified: true }; }, email);

    console.log('The built-in church’s email link, as it always was:');
    s = await session('', seedDocs());
    check(await send(TIM) === BASE, 'the link leads to the website’s plain address');
    check(await kept('church_hub_signin_email:' + HOME) === TIM && await kept('church_hub_signin_email') === null, 'the email is kept with its church');
    // an email kept by the version before: found, used once, and gone
    await s.page.evaluate(e => { localStorage.clear(); localStorage.setItem('church_hub_signin_email', e); }, TIM);
    await s.page.addInitScript(e => { window.__fake.nextUser = { email: e, emailVerified: true }; }, TIM);
    await at('?' + LINK);
    check(await inApp() && await s.page.evaluate(e => window.__fake.linkSignIns.length === 1 && window.__fake.linkSignIns[0][0] === e, TIM), 'an email kept the old way: the link signs them in, and nobody types it again');
    check(!/[?]/.test(await where()) && await kept('church_hub_signin_email') === null && await kept('church_hub_signin_email:' + HOME) === null, '…the address is clean, and the email is kept no longer');
    await finish(s);
    // a full device: the old name could not be moved
    s = await session('', seedDocs());
    await s.page.evaluate(e => { localStorage.removeItem('church_hub_signin_email:demo-church-hub'); localStorage.setItem('church_hub_signin_email', e); }, TIM);
    check(await s.page.evaluate(() => Store.live.pendingEmail()) === TIM, 'an old email that could not be moved (a full device) is still found');
    await finish(s);

    console.log('Two churches on one device – the email link and “who”:');
    s = await session('', seedDocs());
    await send(TIM);
    await s.page.evaluate(id => localStorage.setItem('church_hub_who:' + id + ':ann.other@example.com', 'p1'), HOME);
    check(await save(), 'a second church is saved'); await at('?c=' + OTHER);
    check(await s.page.evaluate(() => Store.live.pendingEmail()) === '', 'the second church’s page does not know the first’s email');
    await at('?c=' + OTHER + '&' + LINK);
    check((await card()).includes('Confirm your email') && await s.page.evaluate(() => window.__fake.linkSignIns.length === 0), '…a link opened there asks for the email: the first church’s is never used');
    await signsIn(ANN); await s.page.fill('#si-email', ANN); await s.page.click('[data-act="hub:finishlink"]'); await s.settle();
    check(await where() === '?c=' + OTHER, 'after the link is used the address keeps ?c= and nothing else (' + await where() + ')');
    await at('?c=' + OTHER);
    const url = await send(ANN);
    check(url === BASE + '?c=' + OTHER, 'its own link ends in ?c=<projectId>, with no email in it (' + url + ')');
    check(await kept('church_hub_signin_email:' + OTHER) === ANN && await kept('church_hub_signin_email:' + HOME) === TIM, 'each church keeps its own email');
    await at('?c=' + OTHER + '&' + LINK);
    check(await s.page.evaluate(e => window.__fake.linkSignIns.length === 1 && window.__fake.linkSignIns[0][0] === e, ANN) && await where() === '?c=' + OTHER, '…and uses its own');
    check(await kept('church_hub_signin_email:' + HOME) === TIM && await kept('church_hub_who:' + HOME + ':' + ANN) === 'p1' && await kept('church_hub_who:' + OTHER + ':' + ANN) === null, 'the first church’s email and “who” are neither wiped nor used, even for the same address');
    await finish(s);

    s = await session('', seedDocs()); await send(TIM);
    await at('?c=not-saved-here&' + LINK);
    check((await card()).includes('didn’t work') && await s.page.evaluate(() => window.__fake.linkSignIns.length === 0) && await kept('church_hub_signin_email:' + HOME) === TIM, 'a link of a church this device does not know: said plainly, and not tried with the email kept here');
    check(await where() === '?c=not-saved-here', '…and the link’s code leaves the address');
    await finish(s);

    console.log('Two churches on one device – “This is a shared or public computer”:');
    s = await session(TIM, seedDocs()); await s.settle();   // signed in to the built-in church, and (in this test) wherever the device is opened
    await s.page.evaluate(([h, e]) => localStorage.setItem('church_hub_waiting:' + h + ':' + e, JSON.stringify([{ path: 'blockouts/b9', before: null, mine: { personId: 'p14' }, at: '2030-01-01 08:00', tries: 0 }])), [HOME, TIM]);
    await save(); await at('?c=' + OTHER); check(!!(await s.page.$('.app')), 'signed in to both');
    await s.page.evaluate(() => document.querySelector('[data-act="hub:signout"]').click()); await s.page.click('[data-act="hub:signoutyes"]'); await s.page.waitForSelector('#si-shared', { state: 'attached', timeout: 8000 });
    check(await kept('church_hub_offline_owner:' + HOME) === TIM && await kept('church_hub_leave') === null && await kept('church_hub_waiting:' + HOME + ':' + TIM) !== null, 'signing out of the second church leaves the first alone');
    // What Firebase itself keeps for a church: its offline copy and its sign-in (made up here; the names are the library's)
    const token = id => 'x.' + Buffer.from(JSON.stringify({ aud: id })).toString('base64url') + '.x';
    await s.page.evaluate(async list => {
      const open = (name, make) => new Promise((ok, no) => { const q = indexedDB.open(name, 1); q.onupgradeneeded = () => make && make(q.result); q.onsuccess = () => ok(q.result); q.onerror = no; });
      const d = await open('firebaseLocalStorageDb', x => x.createObjectStore('firebaseLocalStorage', { keyPath: 'fbase_key' }));
      const tx = d.transaction('firebaseLocalStorage', 'readwrite');
      list.forEach(([id, t]) => tx.objectStore('firebaseLocalStorage').put({ fbase_key: 'firebase:authUser:key-' + id + ':[DEFAULT]', value: { stsTokenManager: { accessToken: t } } }));
      await new Promise(r => { tx.oncomplete = r; }); d.close();
      for (const [id] of list) (await open('firestore/[DEFAULT]/' + id + '/main')).close();
    }, [HOME, OTHER, 'another-website'].map(id => [id, token(id)]));
    await s.page.evaluate(() => Store.setSharedComputer(true));
    const left = await s.page.evaluate(async () => ({ names: Object.keys(localStorage), dbs: (await indexedDB.databases()).map(d => d.name).filter(n => /^firestore/.test(n)).sort(),
      auth: await new Promise(ok => { const q = indexedDB.open('firebaseLocalStorageDb'); q.onsuccess = () => { const g = q.result.transaction('firebaseLocalStorage').objectStore('firebaseLocalStorage').getAllKeys(); g.onsuccess = () => { q.result.close(); ok(g.result); }; }; }) }));
    check(!left.names.some(k => k.indexOf(HOME) > 0 || k.indexOf('@') > 0), 'the tick: no name kept for the other church, and nobody’s email in any name (' + left.names.filter(k => /demo-|@/.test(k)).join(' ') + ')');
    check(!left.dbs.some(n => n.indexOf(HOME) > 0) && !left.auth.some(k => k.indexOf(HOME) > 0), '…its offline copy and its sign-in are gone from the browser');
    check(left.dbs.length === 2 && left.auth.length === 2, '…and only its own: this church’s and another website’s are not touched');
    // Whatever Firebase still knew: that church signs out before it shows anything. (This test's stand-in signs Tim in at every opening.)
    await at('?c=' + HOME);
    check(!(await s.page.$('.app')) && (await card()).includes('Sign in with Google'), 'the first church is opened again, still signed in: it signs out first and shows the sign-in screen');
    check(await s.page.evaluate(() => window.__fake.wiped > 0), '…and wipes its copy');
    await at('?c=' + HOME);
    check(await inApp(), 'signed in again after that: not signed out a second time');
    // Open in another tab while the box is ticked
    await s.page.evaluate(o => { localStorage.setItem('church_hub_leave', JSON.stringify([o])); window.dispatchEvent(new StorageEvent('storage', { key: 'church_hub_leave' })); }, OTHER);
    await s.page.waitForSelector('.signin-card h1', { timeout: 8000 }).catch(() => {});
    check(!(await s.page.$('.app')), 'open in another tab when the box is ticked: signed out there at once');
    await finish(s);

    s = await session('', seedDocs()); await s.page.evaluate(() => Store.setSharedComputer(true));
    check(await kept('church_hub_leave') === null && await kept('church_hub_shared_computer') === '1', 'a computer that only ever used one church: ticked as before, nobody is asked to sign out');
    await finish(s);

    console.log('Signing out and the names from before each church had its own:');
    for (const shared of [false, true]) {
      s = await session(TIM, seedDocs()); await s.settle();
      await s.page.evaluate(on => {
        localStorage.setItem('church_hub_keys_owner', 'demo-other'); localStorage.setItem('church_hub_who:old@example.com', 'p1'); localStorage.setItem('church_hub_waiting:old@example.com', '[{"path":"a/1"}]');
        if (on) localStorage.setItem('church_hub_shared_computer', '1');
      }, shared);
      await s.page.click('.side [data-act="hub:signout"]'); await s.page.click('[data-act="hub:signoutyes"]'); await s.page.waitForSelector('.signin-card h1', { timeout: 8000 });
      check(await kept('church_hub_who:old@example.com') === null && (await kept('church_hub_waiting:old@example.com') === null) === shared,
        shared ? 'a shared computer: all of them go' : 'someone’s own phone: they go, but changes that were never sent stay for their church');
      await finish(s);
    }
  }

  console.log('In the Android app:');
  s = await session('', seedDocs(), { app: { clientId: 'web-client.apps.googleusercontent.com' } });
  await s.page.evaluate(() => { window.__fake.nextUser = { email: 'tim.jacobs@example.com', emailVerified: true }; });
  await s.page.click('[data-act="hub:google"]'); await s.page.waitForSelector('.app', { timeout: 5000 }).catch(() => {});
  check(await s.page.evaluate(() => window.__appGoogle === 'web-client.apps.googleusercontent.com' && window.__fake.credentials[0] === 'id-token-for-web-client.apps.googleusercontent.com'), 'Sign in with Google uses Android’s account picker and gives Firebase its ID token');
  check(!!(await s.page.$('.app')) && (await s.page.evaluate(() => location.hash)) === '#/me', 'members open on Me in the app');
  t = await s.text(); check(t.includes('Church & Trellis app, version 1.0.7'), 'Me shows the app version');
  await s.page.click('[data-act="people:edit"]'); check(await s.page.evaluate(() => window.churchHubBack() === true && !document.querySelector('#modal .overlay')), 'the back button closes an open window first');
  check(await s.page.evaluate(() => window.churchHubBack() === false), '…then lets the app go back a page');
  await finish(s);

  console.log('iPhone: home-screen app and the photo prompt:');
  const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
  s = await session('tim.jacobs@example.com', seedDocs(), { ua: IPHONE });
  await s.go('home'); t = await s.text();
  check(t.includes('Church & Trellis on your iPhone') && t.includes('Add to Home Screen') && !t.includes('Add a photo of yourself'), 'iPhone in Safari: how to put Church & Trellis on the home screen (no photo prompt in a browser)');
  await s.page.click('[data-act="hub:later"][data-k="iphone"]'); await s.go('me'); await s.go('home');
  check(!(await s.text()).includes('Church & Trellis on your iPhone'), '“Not now” puts it away');
  await finish(s);
  s = await session('tim.jacobs@example.com', seedDocs(), { ua: IPHONE, standalone: true });
  await s.go('me'); t = await s.text();
  check(t.includes('Add a photo of yourself') && !t.includes('Church & Trellis on your iPhone'), 'home-screen app: asks for a photo of yourself on My details');
  await s.page.setInputFiles('#selfie-file', PNG); await s.page.waitForSelector('#crop-ok'); await s.page.click('#crop-ok'); await s.settle(); docs = await s.docsNow();
  check(docs['photos/p14'] && docs['people/p14'].photo && !(await s.text()).includes('Add a photo of yourself'), 'they take or choose one, choose the face, and the prompt goes');
  await finish(s);
  s = await session('clare.jacobs@example.com', seedDocs(), { ua: IPHONE, standalone: true });
  await s.go('me'); await s.page.click('[data-act="hub:later"][data-k="selfie"]'); await s.go('home'); await s.go('me');
  check(!(await s.text()).includes('Add a photo of yourself'), '“Not now” waits (a month)');
  await finish(s);

  console.log('Downloads in the Android app:');
  s = await session('linda.pillay@example.com', seedDocs(), { app: { saveFile: true } });
  await s.go('people/search'); await s.page.fill('input.adv-v[data-i="0"]', 'Jacobs'); await s.page.click('[data-act="people:advrun"]'); await s.page.click('[data-act="people:advcsv"]'); await s.page.waitForTimeout(100);
  const saved = await s.page.evaluate(() => window.__saved);
  check(saved && /^people-search-.*\.csv$/.test(saved.n) && saved.m === 'text/csv' && saved.t.split('\n').length >= 3, 'Download (CSV) goes to the app, which saves it in the phone’s Downloads');
  await finish(s);
  s = await session('linda.pillay@example.com', seedDocs(), { app: {} });
  await s.go('people/search'); await s.page.fill('input.adv-v[data-i="0"]', 'Jacobs'); await s.page.click('[data-act="people:advrun"]'); await s.page.click('[data-act="people:advcsv"]'); await s.page.waitForTimeout(100);
  check((await s.page.textContent('#toast')).includes('update the Church & Trellis app'), 'an older app version is asked to update instead of nothing happening');
  await finish(s);

  s = await session('', seedDocs(), { app: {} });
  check(!(await s.page.$('[data-act="hub:google"]')), 'app without a Google client ID: only the email link is offered');
  check(await s.page.evaluate(() => [...document.querySelectorAll('.signin-card .btn.main')].map(e => e.dataset.act).join()) === 'hub:sendlink', '…and Email me a link is then the main button');
  await s.page.fill('#si-email', 'tim.jacobs@example.com'); await s.page.click('[data-act="hub:sendlink"]'); await s.settle();
  check(!!(await s.page.$('#si-link')) && (await s.page.textContent('.signin-card')).includes('Press and hold the sign-in link'), 'after sending the link, the app explains how to paste it');
  await s.page.fill('#si-link', 'https://example.com/not-a-link'); await s.page.click('[data-act="hub:pastelink"]');
  check(await s.page.isVisible('#si-err'), 'a wrong link is refused with an explanation');
  await s.page.evaluate(() => { window.__fake.nextUser = { email: 'tim.jacobs@example.com', emailVerified: true }; });
  const link = 'https://church-hub.firebaseapp.com/__/auth/action?apiKey=x&mode=signIn&oobCode=abc&continueUrl=x';
  await s.page.fill('#si-link', link); await s.page.click('[data-act="hub:pastelink"]'); await s.page.waitForSelector('.app', { timeout: 5000 }).catch(() => {});
  check(!!(await s.page.$('.app')) && await s.page.evaluate(l => JSON.stringify(window.__fake.linkSignIns[0]) === JSON.stringify(['tim.jacobs@example.com', l]), link), 'pasting the link from the email signs them in');
  await finish(s);

  /* ---------- First Administrator on an empty database ---------- */
  console.log('First-time setup:');
  s = await session('first.admin@example.com', seedDocs({ empty: true }));
  check((await s.page.textContent('.signin-card')).includes('Set up Church & Trellis'), 'first Administrator is asked to set up the church');
  await s.page.fill('#su-first', 'Test'); await s.page.fill('#su-last', 'Admin'); await s.page.click('[data-act="hub:setup"]');
  await s.page.waitForSelector('.app', { timeout: 5000 }).catch(() => {});
  docs = await s.docsNow();
  check(!!(await s.page.$('.app')) && docs['settings/church'] && docs['leave/config'] && docs['roles/first.admin@example.com'].personId, 'setup creates settings, leave rules and their own record, then opens the app');
  check(JSON.stringify(docs['settings/church'].pastorCan) === '["rosters"]', 'a new church’s Pastors may make rosters from the start: the tick is saved with its settings');
  check(!Object.keys(docs).some(k => /^(teams|positions)\//.test(k)), 'setup makes no departments or positions: the church adds the short starter set in one tap');
  await tour(s, 'admin');
  await finish(s);

  console.log('Second Administrator added by hand:');
  const withSecond = seedDocs(); withSecond['roles/second.admin@example.com'] = { role: 'admin' };
  s = await session('second.admin@example.com', withSecond);
  const sc = await s.page.textContent('.signin-card');
  check(sc.includes('Welcome') && !(await s.page.$('#su-church')), 'is only asked for their name, not to set up the church again');
  await s.page.fill('#su-first', 'Second'); await s.page.fill('#su-last', 'Admin'); await s.page.click('[data-act="hub:setup"]');
  await s.page.waitForSelector('.app', { timeout: 5000 }).catch(() => {});
  docs = await s.docsNow();
  check(!!(await s.page.$('.app')) && docs['settings/church'].churchName === 'Christ Church Howick' && Object.keys(docs).some(k => k.startsWith('people/') && docs[k].firstName === 'Second'), 'church settings kept; their own record created');
  await finish(s);


  /* ---------- Members with no email: a sign-in code once, then their number and a PIN ---------- */
  console.log('Sign-in codes and PINs:');
  s = await session('linda.pillay@example.com', seedDocs());
  await s.go('people/p/p17'); await s.page.click('[data-act="people:givecode"]'); await s.page.click('[data-act="people:makecode"]');
  await s.page.waitForSelector('.code-big', { timeout: 5000 });
  const code = (await s.page.textContent('.code-big')).trim(), plain = code.replace('-', '');
  docs = await s.docsNow();
  const audits = JSON.stringify(Object.keys(docs).filter(k => k.startsWith('audit/')).map(k => docs[k]));
  check(/^[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/.test(code) && (docs['invites/' + plain] || {}).personId === 'p17' && docs['invites/' + plain].role === 'member' && audits.includes('Gave a sign-in code') && !audits.includes(plain),
    'an Administrator gives a code: a Member invite for that person, audit-logged without the code');
  check((docs['pinLogins/dial'] || {}).dial === '27' && docs['invites/' + plain].dial === '27', 'the church’s calling code is kept for numbers typed the local way (082…)');
  await s.page.click('#modal [data-act="hub:close"]');
  const withCode = await s.docsNow(); await finish(s);
  s = await session('', withCode);
  let card2 = await s.page.textContent('.signin-card');
  check(card2.includes('I have a sign-in code') && card2.includes('Sign in with my number'), 'the sign-in screen offers “Sign in with my number” and “I have a sign-in code”');
  await s.page.click('[data-act="hub:havecode"]'); await s.page.fill('#si-code', 'ZZZZ-ZZZZ'); await s.page.click('[data-act="hub:claimcode"]');
  await s.page.waitForSelector('#si-err:not([hidden])', { timeout: 5000 }).catch(() => {});
  check((await s.page.textContent('.signin-card')).includes('wasn’t found'), 'a wrong code is turned away kindly');
  await s.page.goto(BASE + '?j=' + code); await s.page.waitForSelector('[data-act="hub:codeyes"]', { timeout: 5000 }).catch(() => {});
  check((await s.page.textContent('.signin-card')).includes('Megan S.') && !(await s.page.url()).includes('j='), 'the code’s link asks “Is this you?” with their name (and the code leaves the address)');
  await s.page.click('[data-act="hub:codeyes"]'); await s.page.waitForSelector('#si-pin2', { timeout: 5000 }).catch(() => {});
  check((await s.page.textContent('.signin-card')).includes('Choose your PIN'), '“Yes, that’s me”: they choose a PIN');
  const pinErr = async (num, a, b) => {
    if (num !== null) await s.page.fill('#si-num', num);
    await s.page.fill('#si-pin', a); await s.page.fill('#si-pin2', b); await s.page.click('[data-act="hub:pinset"]');
    return (await s.page.textContent('#si-err')) || '';
  };
  check((await pinErr('082 555 0101', '12345678', '12345678')).includes('easy to guess') && (await pinErr(null, '11111111', '11111111')).includes('easy to guess'), 'an easy PIN (12345678, 11111111) is refused');
  check((await pinErr(null, '48021597', '48021598')).includes('aren’t the same') && (await pinErr(null, '48021', '48021')).includes('8 numbers'), 'the two PINs must match and new PINs have 8 numbers');
  await s.page.fill('#si-pin', '48021597'); await s.page.fill('#si-pin2', '48021597'); await s.page.click('[data-act="hub:pinset"]');
  await s.page.waitForSelector('.app', { timeout: 8000 }).catch(() => {}); await s.settle();
  docs = await s.docsNow();
  const PIN_DOC = /^roles\/c?\d+-\d+@pin\.church-hub\.invalid$/;
  // The address's version is hard to guess (rules review S3): find it by the number
  const dev = Object.keys(docs).filter(k => PIN_DOC.test(k) && docs[k].login === '27825550101')[0] || '', uid1 = (docs[dev] || {}).uid, addr1 = dev.replace('roles/', '');
  check(!!(await s.page.$('.app')) && uid1 && docs[dev].personId === 'p17' && docs[dev].role === 'member' && docs[dev].login === '27825550101' && docs['invites/' + plain].usedBy === uid1
    && JSON.stringify(docs['pinLogins/27825550101']) === JSON.stringify({ v: docs[dev].pinV, uid: uid1 }) && docs[dev].pinV > 1 && addr1 === '27825550101-' + docs[dev].pinV + '@pin.church-hub.invalid',
    'the PIN is set: Member access for that person, their number recorded (at an address that is hard to guess), the code spent');
  const accounts = await s.page.evaluate(() => window.__fake.accounts);
  check(accounts[addr1] && accounts[addr1].uid === uid1, 'their sign-in is the same account, now with the number and PIN');
  await s.page.click('.side [data-act="hub:signout"]');
  check((await s.page.textContent('#modal')).includes('cellphone number and PIN'), 'signing out says they’ll sign in again with their number and PIN');
  await s.page.click('[data-act="hub:signoutyes"]'); await s.settle();
  docs = await s.docsNow();
  check(!!docs[dev], 'signing out leaves the PIN sign-in working');
  await s.page.click('[data-act="hub:pinstart"]'); await s.page.fill('#si-num', '082 555 0101'); await s.page.fill('#si-pin', '99999999'); await s.page.click('[data-act="hub:pinsignin"]');
  await s.page.waitForSelector('#si-err:not([hidden])', { timeout: 5000 }).catch(() => {});
  check((await s.page.textContent('.signin-card')).includes('isn’t right'), 'a wrong PIN is turned away');
  await s.page.fill('#si-num', '084 000 0000'); await s.page.fill('#si-pin', '48021597'); await s.page.click('[data-act="hub:pinsignin"]');
  await s.page.waitForSelector('#si-err:not([hidden])', { timeout: 5000 }).catch(() => {});
  check((await s.page.textContent('.signin-card')).includes('no Church & Trellis sign-in for that number'), 'a number with no PIN is told so');
  await s.page.fill('#si-num', '+27 82 555 0101'); await s.page.fill('#si-pin', '48021597'); await s.page.click('[data-act="hub:pinsignin"]');
  await s.page.waitForSelector('.app', { timeout: 8000 }).catch(() => {}); await s.settle();
  check(!!(await s.page.$('.app')) && (await s.page.textContent('.side')).includes('Megan'), 'their number (in either form) and PIN sign them in again – as on a new phone');
  await s.page.click('.side [data-act="hub:signout"]'); await s.page.click('[data-act="hub:signoutyes"]'); await s.settle();
  await s.page.click('[data-act="hub:havecode"]'); await s.page.fill('#si-code', code.toLowerCase()); await s.page.click('[data-act="hub:claimcode"]');   // (reloading would start the test data afresh)
  await s.page.waitForSelector('#si-err:not([hidden])', { timeout: 5000 }).catch(() => {});
  check((await s.page.textContent('.signin-card')).includes('already been used'), 'a code works only once');
  await s.page.evaluate(() => { window.__fake.anonFail = 'auth/admin-restricted-operation'; });
  await s.page.click('[data-act="hub:restart"]'); await s.page.click('[data-act="hub:havecode"]'); await s.page.fill('#si-code', code); await s.page.click('[data-act="hub:claimcode"]');
  await s.page.waitForSelector('#si-err:not([hidden])', { timeout: 5000 }).catch(() => {});
  check((await s.page.textContent('.signin-card')).includes('aren’t switched on'), 'when the church hasn’t switched codes on, it says so');
  const afterPin = await s.docsNow(); await finish(s);

  // Forgot the PIN: the office gives a new code, which switches the old PIN off; this time they take a church number
  s = await session('linda.pillay@example.com', afterPin);
  await s.go('people/p/p17'); await s.page.click('[data-act="people:phones"]'); await s.page.waitForSelector('#ph-list .item', { timeout: 5000 }).catch(() => {});
  check((await s.page.textContent('#ph-list')).includes('ending 0101'), 'Cellphone sign-in shows the Administrator how they sign in (the number partly hidden)');
  await s.page.click('#modal [data-act="hub:close"]');
  await s.page.click('[data-act="people:givecode"]');
  check((await s.page.textContent('#modal')).includes('stops working now'), 'a new code warns that an existing PIN stops working');
  await s.page.click('[data-act="people:makecode"]'); await s.page.waitForSelector('.code-big', { timeout: 5000 });
  const code2 = (await s.page.textContent('.code-big')).trim();
  await s.page.click('#modal [data-act="hub:close"]'); await s.settle();
  docs = await s.docsNow();
  check(!docs[dev], 'the new code switches off the old PIN sign-in');
  const withCode2 = docs; await finish(s);
  s = await session('', withCode2);
  await s.page.evaluate(a => { window.__fake.accounts = a; }, accounts);
  await s.page.click('[data-act="hub:pinstart"]'); await s.page.fill('#si-num', '0825550101'); await s.page.fill('#si-pin', '48021597'); await s.page.click('[data-act="hub:pinsignin"]');
  await s.page.waitForSelector('.signin-card .note.bad', { timeout: 5000 }).catch(() => {}); await s.page.waitForTimeout(200);
  check((await s.page.textContent('.signin-card')).includes('switched off') && !(await s.page.$('.app')), 'the old PIN no longer opens Church & Trellis');
  await s.page.click('[data-act="hub:havecode"]'); await s.page.fill('#si-code', code2); await s.page.click('[data-act="hub:claimcode"]');
  await s.page.waitForSelector('[data-act="hub:codeyes"]', { timeout: 5000 }); await s.page.click('[data-act="hub:codeyes"]');
  await s.page.click('[data-act="hub:pinnonumber"]');
  check((await s.page.textContent('.signin-card')).includes('church number'), '“I don’t have my own number”: Church & Trellis will give them a church number');
  await s.page.fill('#si-pin', '73051862'); await s.page.fill('#si-pin2', '73051862'); await s.page.click('[data-act="hub:pinset"]');
  await s.page.waitForSelector('[data-act="hub:pinbegin"]', { timeout: 8000 }).catch(() => {});
  const shown = ((await s.page.textContent('.signin-card .code-big').catch(() => '')) || '').trim();
  check(/^[1-9]\d\d \d{3}$/.test(shown), 'their church number is shown to write down (' + shown + ')');
  await s.page.click('[data-act="hub:pinbegin"]'); await s.page.waitForSelector('.app', { timeout: 8000 }).catch(() => {}); await s.settle();
  docs = await s.docsNow();
  const church = 'c' + shown.replace(' ', ''), dev2 = Object.keys(docs).filter(k => PIN_DOC.test(k) && docs[k].login === church)[0];
  check(!!(await s.page.$('.app')) && dev2 && docs[dev2].personId === 'p17' && docs['pinLogins/' + church] && docs['pinLogins/' + church].uid === docs[dev2].uid, 'they’re in, signing in from now on with the church number and PIN');
  await s.page.click('.side [data-act="hub:signout"]');
  check((await s.page.textContent('#modal')).includes(shown), 'signing out reminds them of their church number');
  await s.page.click('[data-act="hub:signoutyes"]'); await s.settle();
  await s.page.click('[data-act="hub:pinstart"]'); await s.page.fill('#si-num', shown); await s.page.fill('#si-pin', '73051862'); await s.page.click('[data-act="hub:pinsignin"]');
  await s.page.waitForSelector('.app', { timeout: 8000 }).catch(() => {});
  check(!!(await s.page.$('.app')), 'the church number and PIN sign them in');
  // A PIN chosen before 8 digits (rules review S2) still signs in
  await s.page.click('.side [data-act="hub:signout"]'); await s.page.click('[data-act="hub:signoutyes"]'); await s.settle();
  await s.page.evaluate(() => {
    const F = window.__fake, addr = '27825550199-1@pin.church-hub.invalid';
    F.accounts[addr] = { uid: 'old-pin-uid', password: '480215' };
    F.docs['roles/' + addr] = { role: 'member', roles: ['member'], personId: 'p17', also: [], people: {}, invite: 'OLDCODE1', name: 'x', login: '27825550199', pinV: 1, uid: 'old-pin-uid' };
    F.docs['pinLogins/27825550199'] = { v: 1, uid: 'old-pin-uid' };
  });
  await s.page.click('[data-act="hub:pinstart"]'); await s.page.fill('#si-num', '082 555 0199'); await s.page.fill('#si-pin', '480215'); await s.page.click('[data-act="hub:pinsignin"]');
  await s.page.waitForSelector('.app', { timeout: 8000 }).catch(() => {});
  check(!!(await s.page.$('.app')), 'a 6-digit PIN chosen before still signs in');

  /* ---------- The day's free data allowance is used up (roadmap 031) ---------- */
  console.log('Data allowance used up:');
  s = await session('tim.jacobs@example.com', seedDocs());
  await s.page.selectOption('.side-lang .lang-sel', 'af'); await s.settle();
  // The database answers "resource-exhausted" to every save
  await s.page.evaluate(() => {
    const D = window.firebase.firestore().doc('x').constructor.prototype, no = () => { const e = new Error('Quota exceeded'); e.code = 'resource-exhausted'; return Promise.reject(e); };
    D.set = no; D.update = no;
    Store.put('dsr', { id: 'q1', personId: 'p14', kind: 'Access', received: '2026-12-01', status: 'Open', notes: '' });
  });
  await s.page.waitForFunction(() => /datatoelaag/.test(document.getElementById('toast').textContent), null, { timeout: 5000 }).catch(() => {});
  const quotaToast = await s.page.textContent('#toast');
  check(/datatoelaag/.test(quotaToast) && /Niks gaan verlore nie/.test(quotaToast) && !/\{time\}/.test(quotaToast), 'the used-up data allowance is explained calmly, in Afrikaans');
  check(!(await s.page.getAttribute('#toast', 'class')).includes('bad'), 'and it is not shown as a red error');
  s.errs.length = 0;   // the refused save is logged on purpose
  await finish(s);
};
