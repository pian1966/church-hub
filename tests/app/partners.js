/* Church & Trellis – browser test, part: applying to become a Church Partner, name badges (js/people/apply.js) and the
 * yearly membership renewal (js/people/renewal.js).
 * One part of tests/app.test.js, which starts the browser and runs every part in turn: node tests/app.test.js */
'use strict';
module.exports = async function (ctx) {
  const { check, fillHome, finish, seedDocs, session } = ctx;
  let s, docs, t;
  console.log('Applying to become a Church Partner:');
  // Jason Naidoo (p10) is an Attender who signs in as a member; he has no ID number on record yet
  const seed = seedDocs(); delete seed['idNumbers/p10'];
  seed['settings/church'].partnerApp = { links: [{ label: 'Constitution of the church', url: 'https://example.org/constitution.pdf' }], loyalty: 'I declare my loyalty to the Example Fellowship of Churches.' };
  s = await session('jason.naidoo@example.com', seed); await s.go('me'); await s.page.waitForTimeout(300);
  check(await s.page.isVisible('#me-apply') && /Apply to become a Church Partner/.test(await s.page.textContent('#me-apply')), 'an Attender sees “Apply to become a Church Partner” on their own page');
  await s.page.click('#me-apply a.btn'); await s.page.waitForSelector('#app-form');
  check(/Jason Naidoo/.test(await s.page.textContent('#app-form')) && await s.page.isVisible('.decl'), 'the form shows their details from their record, and the declaration to agree to');
  await s.page.click('[data-act="people:appsend"]');
  check(/ID number/.test(await s.page.textContent('#ap-err')), 'nothing is sent until the questions are answered (ID number first)');
  check(/Constitution of the church/.test(await s.page.textContent('#ap-read')) && await s.page.getAttribute('#ap-read a', 'href') === 'https://example.org/constitution.pdf', 'the form links to the documents to read (the church’s constitution)');
  check(await s.page.isVisible('#ap-birth') && await s.page.inputValue('#ap-birth') === '', 'no birthday on record: the form asks for it');
  await s.page.fill('#ap-id', '9001015009086'); await s.page.waitForTimeout(100);
  check(await s.page.inputValue('#ap-birth') === '1990-01-01' && /ID number/.test(await s.page.textContent('#ap-birth-n')), 'a South African ID number fills in the birthday (1 Jan 1990)');
  await s.page.fill('#ap-since', '2025-11');
  await s.page.check('input[name="ap-faith"][value="yes"]'); await s.page.check('input[name="ap-other"][value="no"]'); await s.page.check('input[name="ap-class"][value="yes"]');
  await s.page.fill('#ap-story', 'Grew up in a Christian home and came to faith as a teenager.'); await s.page.fill('#ap-serve', 'Welcome team');
  await s.page.check('#ap-decl'); await s.page.click('[data-act="people:appsend"]');
  check(/directory/.test(await s.page.textContent('#ap-err')), 'Church Partners are in the directory: that box must be ticked too');
  await s.page.check('#ap-dir'); await s.page.click('[data-act="people:appsend"]');
  check(/declaration of loyalty/.test(await s.page.textContent('#ap-err')), 'the declaration of loyalty must be ticked too');
  await s.page.check('#ap-loyal'); await s.page.click('[data-act="people:appsend"]'); await s.settle();
  docs = await s.docsNow();
  const key = Object.keys(docs).find(k => k.startsWith('partnerApps/')), app = docs[key];
  check(!!app && app.personId === 'p10' && app.status === 'waiting' && app.faith === 'yes' && app.since === '2025-11' && app.birthDate === '1990-01-01' && /Example Fellowship/.test(app.loyalty) && app.directory === true && /Christ/.test(app.declaration) && !('idNumber' in app),
    'sent: the answers are saved as waiting (without the ID number)');
  check(docs['idNumbers/p10'] && docs['idNumbers/p10'].value === '9001015009086', '… the ID number is kept apart, where only Administrators can read it');
  const told = Object.keys(docs).filter(k => /^messages\//.test(k) && docs[k].about === 'partnerApp').map(k => docs[k]);
  check(told.length === 0, '… and nothing is written to Messages: the Office’s phones (Administrators and Pastors) work the note out from the application (one shape for notes, step 2b)');
  t = await s.page.textContent('#me-apply');
  check(/Sent on .*\. To change or stop it, speak to the church office\./.test(t) && !/Withdraw/.test(t) && !(await s.page.$('#me-apply button')), 'their page now says when it was sent, and to speak to the church office to change or stop it – there is no Withdraw');
  await s.go('people/apply');
  check(/speak to the church office/.test(await s.text()) && !(await s.page.$('#app-form')), 'the form is not offered again while it waits');
  check((await s.denied()).length === 0, 'nothing refused by the security rules');
  await s.close();
  const after = JSON.parse(JSON.stringify(docs)), appId = key.split('/')[1];

  // A Pastor sees it (to-do and list); a Roster coordinator doesn't
  s = await session('pieter.vanwyk@example.com', JSON.parse(JSON.stringify(after))); await s.go('home');
  check(/1 partnership application to review/.test(await s.text()), 'Pastors: “1 partnership application to review” on Home');
  await s.go('messages'); await s.page.waitForTimeout(300); t = await s.text();
  check(/Partnership application/.test(t) && /Jason Naidoo has applied to become a Church Partner/.test(t) && await s.page.isVisible('.msg a[href="#/people/applications"]'), 'and in Messages: who applied, with a button to the applications');
  await s.go('people/applications/' + appId); t = await s.text();
  check(/Grew up in a Christian home/.test(t) && /Welcome team/.test(t) && await s.page.isVisible('[data-act="people:appaccept"]'), 'a Pastor reads the whole application and can accept it');
  await s.close();
  s = await session('sipho.dlamini@example.com', JSON.parse(JSON.stringify(after))); await s.go('people/applications');
  check(/This is for Administrators and Pastors/.test(await s.text()) && !(await s.page.evaluate(() => Store.list('partnerApps').length)), 'a Roster coordinator can’t see applications (not even loaded)');
  await s.close();

  // An Administrator accepts: a Church Partner from the date approved, with Contact details agreed
  s = await session('linda.pillay@example.com', JSON.parse(JSON.stringify(after))); await s.go('people/applications/' + appId);
  await s.page.click('[data-act="people:appaccept"]'); await s.page.fill('#aa-date', '2026-11-08'); await s.page.fill('#aa-by', 'Church Council');
  await s.page.click('[data-act="people:appaccepted"]'); await s.settle(); docs = await s.docsNow();
  const dir = Object.keys(docs).filter(k => k.startsWith('consents/')).map(k => docs[k]).find(c => c.personId === 'p10' && c.purpose === 'Church directory' && c.given && !c.withdrawnAt);
  check(docs['people/p10'].category === 'Church Partner' && docs['details/p10'].partnerSince === '2026-11-08' && docs['details/p10'].birthDate === '1990-01-01' && docs['details/p10'].attendingSince === '2025-11' && docs[key].status === 'accepted' && docs[key].approvedBy === 'Church Council' && !!dir,
    'Accept: Jason is a Church Partner from 8 Nov 2026, approved by the Church Council, with his Contact details consent recorded, and his birthday and “coming since” copied to his details');
  check(/Approved on/.test(await s.text()) && await s.page.isVisible('[data-act="people:appprint"]'), 'the application shows who approved it, and can be printed');
  check(Object.values(docs).some(d => d && d.action && /Opened the partnership application of Jason Naidoo/.test(d.action)), 'opening an application (faith answers) is in the audit log');
  await s.go('people/applications');
  check(!(await s.page.$('#ap-decltext')) && await s.page.getAttribute('#ap-wording a', 'href') === '#/settings/emails', 'Partnership applications: the declaration is changed in Settings → Templates (a link, Change the wording)');
  await s.page.fill('.ap-dl[data-i="1"]', 'Statement of faith'); await s.page.fill('.ap-du[data-i="1"]', 'example.org/faith');
  await s.page.click('[data-act="people:appdocssave"]');
  check(/must start with https/.test(await s.page.textContent('#ap-docerr')), 'Documents to read: a link must be a web address');
  await s.page.evaluate(() => { document.activeElement.blur(); Hub.render(); });
  check(await s.page.inputValue('.ap-du[data-i="1"]') === 'example.org/faith' && await s.page.inputValue('.ap-dl[data-i="1"]') === 'Statement of faith' && /must start with https/.test(await s.page.textContent('#ap-docerr')), 'the page drawn again after a refused link: what was typed and why it was refused stay');
  await s.page.fill('.ap-du[data-i="1"]', 'https://example.org/faith');
  await s.page.click('[data-act="people:appdocssave"]'); await s.settle();
  for (let i = 0; i < 20; i++) { docs = await s.docsNow(); const x = docs['settings/church'].partnerApp || {}; if ((x.links || []).length === 2) break; await s.page.waitForTimeout(150); }   // wait for the save (it failed now and then)
  const pa = docs['settings/church'].partnerApp;
  check(pa.links.length === 2 && pa.links[1].label === 'Statement of faith' && /Example Fellowship/.test(pa.loyalty), 'saved: the constitution and the statement of faith; the declaration of loyalty is left as it was');
  await s.go('settings/application');
  check(await s.page.isVisible('#ap-docs') && await s.page.isVisible('#ap-wording a'), 'Settings → Membership application: the documents to read, and a link to the wording');

  // Settings → Templates: each card saves and shows again
  const saved = async (has) => { for (let i = 0; i < 20; i++) { docs = await s.docsNow(); if (has(docs['settings/church'])) return true; await s.page.waitForTimeout(150); } return false; };
  const open = async k => { await s.page.click('[data-act="settings:tpl"][data-k="' + k + '"]'); await s.page.waitForSelector('#modal [data-act="settings:tplsave"]'); };
  const save = async () => { await s.page.click('[data-act="settings:tplsave"]'); await s.settle(); };
  await s.go('settings/emails');
  check(await s.page.$$eval('#set-emails [id^="tpl-"]', c => c.map(x => x.id).join()) === 'tpl-certificate,tpl-form,tpl-renewal,tpl-notices,tpl-badges' && await s.page.isVisible('#em-sub-birthday') && await s.page.getAttribute('#tpl-badges a', 'href') === '#/people/badges/layout',
    'Templates: certificate, membership form, renewal letter, weekly notices and the badge layout, with the emails below');
  await open('form');
  await s.page.click('[data-act="settings:tpldecl"][data-k="reach"]');
  check(/REACH South Africa/.test(await s.page.inputValue('#tpl-decl')), 'Administrators can choose the REACH South Africa declaration (or write their own)');
  await s.page.fill('#tpl-decl', 'I promise to take part in the life of {church}.'); await s.page.fill('#tpl-loyalty', ''); await save();
  check(await saved(c => c.partnerApp.declaration === 'I promise to take part in the life of {church}.' && c.partnerApp.loyalty === '' && c.partnerApp.links.length === 2), 'Membership form: the declaration is saved, loyalty emptied, the links kept');
  await open('form');
  check(await s.page.inputValue('#tpl-decl') === 'I promise to take part in the life of {church}.', '… and shows again');
  await s.page.click('#modal [data-act="hub:close"].btn');
  await open('certificate');
  check(/Sam Example/.test(await s.page.textContent('#tpl-prev .cert')) && /Certificate of membership/.test(await s.page.textContent('#tpl-prev h1')), 'the certificate preview shows the printed page with a made-up name');
  await s.page.fill('#tpl-heading', 'Welcome to the family'); await s.page.fill('#tpl-text', '**{name}** joined {church} on {date}.'); await s.page.fill('#tpl-sig0', 'Rector'); await s.page.fill('#tpl-sig1', ''); await s.page.waitForTimeout(400);
  check(await s.page.textContent('#tpl-prev b') === 'Sam Example' && await s.page.$$eval('#tpl-prev .cert-sigs p', p => p.map(x => x.textContent).join()) === 'Rector', '… and follows what is typed');
  await save();
  check(await saved(c => (c.templates || {}).certificate && c.templates.certificate.heading === 'Welcome to the family' && c.templates.certificate.signatures.length === 3), 'Certificate: saved in settings.templates');
  await open('certificate');
  check(await s.page.inputValue('#tpl-heading') === 'Welcome to the family', '… and shows again');
  await s.page.click('#modal [data-act="hub:close"].btn');
  await s.page.evaluate(() => { window.__printed = ''; window.print = () => { window.__printed = document.getElementById('print-only').className + '|' + document.getElementById('print-only').textContent; window.dispatchEvent(new Event('afterprint')); }; PeopleParts.printCertificate(Store.get('people', 'p10'), '2026-11-08'); });
  await s.page.waitForFunction(() => window.__printed, null, { timeout: 4000 }).catch(() => {});
  check(await s.page.evaluate(() => /^certificate\|.*Jason Naidoo joined .* on 8 Nov 2026\./.test(window.__printed)), 'PeopleParts.printCertificate prints it with the person’s name and the date accepted');
  await open('renewal');
  await s.page.fill('#tpl-subject', 'Renew for {year}'); await s.page.fill('#tpl-text', 'Dear {firstName}, please renew.'); await save();
  check(await saved(c => (c.templates.renewal || {}).subject === 'Renew for {year}' && c.templates.certificate.heading === 'Welcome to the family') && /Renew for \{year\}/.test(await s.page.textContent('#tpl-renewal')), 'Renewal letter: saved and shown on its card, the certificate kept');
  await open('notices');
  await s.page.fill('#tpl-headings', 'Sunday\n\nPrayer'); await s.page.fill('#tpl-above', 'Dear all'); await save();
  check(await saved(c => (c.templates.notices || {}).headings && c.templates.notices.headings.join() === 'Sunday,Prayer' && c.templates.notices.above === 'Dear all') && /Sunday/.test(await s.page.textContent('#tpl-notices')), 'Weekly notices: saved with its headings, and shown on its card');
  await s.page.fill('#em-sub-birthday', 'Many happy returns from {churchName}'); await s.page.locator('#em-sub-birthday').blur(); await s.page.waitForTimeout(1500); await s.settle();
  check(await saved(c => ((c.emailTemplates || {}).birthday || {}).subject === 'Many happy returns from {churchName}' && !!c.templates.renewal), 'the birthday email is still edited and saved as before');
  await s.page.setViewportSize({ width: 390, height: 800 });
  await open('certificate');
  check(await s.page.evaluate(() => { const b = document.querySelector('#modal .dlg-body'); return b.scrollWidth <= b.clientWidth + 1 && document.documentElement.scrollWidth <= window.innerWidth; }), 'the certificate window fits a phone (390px)');
  await s.page.click('#modal [data-act="hub:close"].btn');
  await s.page.setViewportSize({ width: 1280, height: 900 });
  const seedForm = JSON.parse(JSON.stringify(docs));
  await s.go('settings/terminology'); await s.page.selectOption('#wd-service', 'Meeting');
  check(await s.page.inputValue('.wd-1[data-k="service"]') === 'Meeting' && await s.page.inputValue('.wd-2[data-k="service"]') === 'Meetings', 'Church Words: “Church Meetings” fills in Meeting / Meetings');
  await s.page.waitForTimeout(1200); await s.settle();
  check(/Church Meetings/.test(await s.page.textContent('.set-nav')) && !/Church Services/.test(await s.page.textContent('.set-nav')), 'Settings now says “Church Meetings”');
  await s.go('people/p/p10');
  check(/Coming to the church since/.test(await s.text()) && /2025/.test(await s.page.textContent('.kv')), 'his page shows when he started coming to the church');
  await finish(s);
  await toldAndCertificate(after, appId);

  // The form shows the changed declaration (Jason, as if not yet accepted)
  for (const k of Object.keys(seedForm)) if (k.startsWith('partnerApps/')) delete seedForm[k];
  seedForm['people/p10'].category = 'Attender';
  s = await session('jason.naidoo@example.com', seedForm); await s.go('people/apply'); await s.page.waitForSelector('#app-form');
  check(/I promise to take part in the life of /.test(await s.page.textContent('.decl')) && !(await s.page.$('#ap-loyal')), 'the form shows the changed declaration, and no declaration of loyalty when it is empty');
  await s.close();

  await atTheirOwnPace(seedForm);
  await neverSent(seedForm);

  /* Membership step 2: the Council and the church secretary are told, the person is told when accepted, and the certificate is followed */
  async function toldAndCertificate(base, id) {
    console.log('A new Church Partner: who is told, and the certificate:');
    const path = 'partnerApps/' + id, copy = x => JSON.parse(JSON.stringify(x));
    const notes = d => Object.keys(d).filter(k => /^messages\/(told|yes|cert)_/.test(k)).map(k => Object.assign({ key: k }, d[k]));
    // Tim (p14, a plain member) and Linda (the Administrator) are on the Council; Clare (p15) is the church secretary
    const c0 = copy(base), admin = c0['roles/linda.pillay@example.com'].personId, pastor = c0['roles/pieter.vanwyk@example.com'].personId;
    c0['leaderBodies/cc'] = { name: 'Church Council', open: false, memberIds: ['p14', admin, pastor], names: { p14: 'Tim Jacobs' }, seats: {}, past: [] };
    c0['settings/church'].modules = Object.assign({}, c0['settings/church'].modules, { leaders: true, messages: true });
    c0['settings/church'].secretaryIds = ['p15'];
    c0['partnerApps/old'] = Object.assign({}, c0[path], { personId: 'p14', status: 'accepted', approvedOn: '2025-02-01', createdAt: '2025-01-01 08:00' });   // accepted before certificates were followed
    const until = async (x, has) => { let d; for (let i = 0; i < 60; i++) { d = await x.docsNow(); if (has(d)) break; await x.page.waitForTimeout(200); } return d; };

    // Messages switched off: nothing is sent or marked
    const off = copy(c0); off['settings/church'].modules.messages = false;
    let x = await session('linda.pillay@example.com', off); await x.page.waitForTimeout(7000);
    let d = await x.docsNow();
    check(!d[path].toldAt && !notes(d).length, 'while Messages is switched off nobody is told, and the application is not marked');
    await x.close();
    // Sent more than 7 days ago: the Council is not told now
    const late = copy(c0); late[path].createdAt = '2026-01-05 08:00';
    x = await session('linda.pillay@example.com', late); await x.page.waitForTimeout(7000);
    d = await x.docsNow(); check(!d[path].toldAt && !notes(d).length, 'an application sent more than 7 days ago is left alone');
    await x.close();
    // Two office phones at the same moment: this one marks it, the other one's mark lands last – so the other one tells them, not this one
    x = await session('linda.pillay@example.com', copy(c0));
    await until(x, y => y[path].toldAt);
    await x.page.evaluate(p => { const f = firebase.firestore().doc(p); return f.get().then(q => f.set(Object.assign({}, q.data(), { toldAt: 'the other phone' }))); }, path);
    await x.page.waitForTimeout(6000); d = await x.docsNow();
    check(d[path].toldAt === 'the other phone' && !notes(d).length, 'two office phones at once: only the phone whose mark stands sends the message');
    await x.close();

    x = await session('linda.pillay@example.com', copy(c0));
    d = await until(x, y => notes(y).length); await x.page.waitForTimeout(6000); d = await x.docsNow();
    let n = notes(d);
    check(n.length === 1 && n[0].kind === 'people' && n[0].to.slice().sort().join() === 'p14,p15' && !!d[path].toldAt, 'a new application: one message, to the Council and the church secretary; the Administrator and the Pastor on the Council are left out (they see the application itself)');
    check(n.length === 1 && n[0].body === 'Jason Naidoo has applied to become a Church Partner. A Pastor will bring it to the Council.' && !/teenager|Welcome team|9001015009086/.test(JSON.stringify(n)), '… with the name only, never an answer from the form');
    check(d[path].status === 'waiting' && /Grew up/.test(d[path].story), '… the application itself is as it was sent');
    check((await x.denied()).length === 0, 'nothing refused by the security rules');
    await x.close();
    x = await session('pieter.vanwyk@example.com', copy(d)); await x.page.waitForTimeout(7000);
    check(notes(await x.docsNow()).length === 1, 'another office phone opened afterwards sends nothing more');
    // Accept while offline: nothing can be saved, so nobody may be told – not even later, when the phone is back online
    let z = await session('linda.pillay@example.com', copy(d)); await z.page.waitForTimeout(5000);
    await z.go('people/applications/' + id); await z.page.click('[data-act="people:appaccept"]'); await z.page.waitForSelector('#aa-date');
    await z.page.context().setOffline(true); await z.page.waitForTimeout(400);
    await z.page.click('[data-act="people:appaccepted"]'); await z.page.waitForTimeout(800);
    check(!/is now a Church Partner/.test(await z.page.textContent('#toast')) && /offline/i.test(await z.page.textContent('#toast')), 'Accept while offline: the screen says you are offline, never that he is now a Church Partner');
    check(await z.page.evaluate(() => !Store.list('messages').some(m => /^(yes|cert)_/.test(m.id))), '… and no message waits on the phone');
    await z.page.context().setOffline(false); await z.page.waitForTimeout(5000);
    let e = await z.docsNow();
    check(e[path].status === 'waiting' && e['people/p10'].category !== 'Church Partner' && notes(e).length === 1, '… back online nobody is told anything, and the application still waits');
    await z.close();
    // The Pastor accepts
    await x.go('people/applications/' + id); await x.page.click('[data-act="people:appaccept"]'); await x.page.click('[data-act="people:appaccepted"]'); await x.settle();
    d = await x.docsNow(); n = notes(d);
    const yes = n.find(m => /yes_/.test(m.key)), cert = n.find(m => /cert_/.test(m.key)), today = d[path].approvedOn;
    check(d[path].certDue === true && yes && yes.to.join() === 'p10' && /^You were accepted as a Church Partner on /.test(yes.body), 'Accept: Jason gets a message that he was accepted');
    check(cert && cert.to.join() === 'p14' && /^Jason Naidoo was accepted on .*\. Their certificate is still to be given\.$/.test(cert.body), '… and the Council one that his certificate is still to be given (not the secretary, not the office)');
    check(JSON.stringify(d['leaderBodies/cc'].certs) === JSON.stringify([{ personId: 'p10', name: 'Jason Naidoo', on: today }]) && d['leaderBodies/cc'].memberIds.length === 3, 'the Council’s record has the short list: a name and a date, nothing else');
    await x.go('home'); check(/1 new Church Partner still to receive their certificate/.test(await x.text()), 'Home: “1 new Church Partner still to receive their certificate” (the one accepted long ago is not counted)');
    await x.go('people/applications/' + id);
    check(await x.page.isVisible('[data-act="people:certprint"]') && await x.page.isVisible('[data-act="people:certgiven"]'), 'the application offers Print certificate and Certificate given');
    await x.page.evaluate(() => { window.__printed = ''; window.print = () => { window.__printed = document.getElementById('print-only').textContent; window.dispatchEvent(new Event('afterprint')); }; });
    await x.page.click('[data-act="people:certprint"]'); await x.page.waitForFunction(() => window.__printed, null, { timeout: 4000 }).catch(() => {});
    check(await x.page.evaluate(() => /Jason Naidoo/.test(window.__printed)), 'Print certificate prints his certificate');
    await x.page.setViewportSize({ width: 390, height: 800 });
    check(await x.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'the application fits a phone (390px)');
    await x.page.setViewportSize({ width: 1280, height: 900 });
    check((await x.denied()).length === 0, 'a Pastor may save all of it: nothing refused by the security rules');
    const accepted = copy(await x.docsNow());

    // Jason's own page
    let y = await session('jason.naidoo@example.com', copy(accepted)); await y.go('me'); await y.page.waitForSelector('#me-apply', { timeout: 5000 }).catch(() => {}); t = await y.text();
    check(/You were accepted as a Church Partner on/.test(t) && /certificate of membership is still to be given to you/.test(t), 'his Me page: accepted, and his certificate is still to be given');
    await y.page.setViewportSize({ width: 390, height: 800 });
    check(await y.page.evaluate(() => { const b = document.querySelector('#me-apply').getBoundingClientRect(); return [...document.querySelectorAll('#me-apply *')].every(e => e.getBoundingClientRect().right <= b.right + 1); }), '… and it fits a phone (390px)');
    await finish(y);
    // Tim, a plain member on the Council, at phone width
    y = await session('tim.jacobs@example.com', copy(accepted)); await y.page.setViewportSize({ width: 390, height: 800 }); await y.go('leaders'); await y.page.waitForSelector('#lb-certs', { timeout: 5000 }).catch(() => {});
    t = (await y.page.textContent('#lb-certs').catch(() => '')) || '';
    check(/Certificates still to give/.test(t) && /Jason Naidoo/.test(t) && /Accepted on/.test(t) && !(await y.page.$('#lb-certs a')), 'a Council member who is a plain member sees the card: the name and the date accepted');
    check(await y.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth) , '… and it fits a phone (390px)');
    const held = await y.page.evaluate(() => JSON.stringify(Store.list('partnerApps').filter(a => a.personId !== 'p14')));
    await y.go('people/applications/' + id);
    check(held === '[]' && /This is for Administrators and Pastors/.test(await y.text()) && !/Grew up/.test(await y.text()), '… and nothing of the form');
    await y.go('messages'); await y.page.waitForTimeout(300);
    check(/Jason Naidoo has applied to become a Church Partner/.test(await y.text()) && /Their certificate is still to be given/.test(await y.text()), '… and has the two messages');
    await finish(y);
    // An open Council: someone who isn't on it doesn't see the card
    const open = copy(accepted); open['leaderBodies/cc'].open = true;
    y = await session('jason.naidoo@example.com', open); await y.go('leaders'); await y.page.waitForTimeout(300);
    check(/Church Council/.test(await y.text()) && !(await y.page.$('#lb-certs')), 'someone who may see the Council but isn’t on it doesn’t get the card');
    await finish(y);

    // Certificate given: gone from the to-do, the Council's list and (after 30 days) his page
    await x.go('people/applications/' + id); await x.page.click('[data-act="people:certgiven"]'); await x.page.waitForSelector('#cg-date'); await x.page.click('[data-act="people:certsave"]'); await x.settle();
    d = await x.docsNow();
    check(d[path].certOn === today && /van Wyk/.test(d[path].certBy) && !(d['leaderBodies/cc'].certs || []).length, 'Certificate given: the date and who recorded it are kept, and the Council’s list is empty');
    check(/Certificate given on/.test(await x.text()) && !(await x.page.$('[data-act="people:certgiven"]')), 'the application says when it was given');
    await x.page.waitForTimeout(3200);
    check(!(await x.page.isVisible('#undo-bar [data-undo]')), 'no Undo is offered for the Council’s list: it would put his name back');
    await x.go('home'); check(!/still to receive their certificate/.test(await x.text()), 'the to-do is gone');
    const given = copy(d);
    // This phone has just emptied the list. Another phone accepts Clare (p15); her certificate is given on this one: her name goes too
    await x.page.evaluate(([on, app]) => {
      const f = firebase.firestore();
      return f.doc('partnerApps/a2').set(Object.assign({}, app, { personId: 'p15', certOn: null, certBy: null }))
        .then(() => f.doc('leaderBodies/cc').get()).then(q => f.doc('leaderBodies/cc').set(Object.assign({}, q.data(), { certs: [{ personId: 'p15', name: 'Clare Jacobs', on }] })));
    }, [today, given[path]]);
    await x.page.waitForTimeout(4000); d = await x.docsNow();
    check((d['leaderBodies/cc'].certs || []).map(c => c.personId).join() === 'p15', 'another phone accepts someone: her name is on the Council’s list');
    await x.go('people/applications/a2'); await x.page.click('[data-act="people:certgiven"]'); await x.page.waitForSelector('#cg-date'); await x.page.click('[data-act="people:certsave"]'); await x.settle();
    d = await x.docsNow();
    check(d['partnerApps/a2'].certOn === today && !(d['leaderBodies/cc'].certs || []).length, '… and leaves it when her certificate is given on a phone that had already emptied the list once');
    await finish(x);
    y = await session('tim.jacobs@example.com', copy(given)); await y.go('leaders'); await y.page.waitForTimeout(300);
    check(/Church Council/.test(await y.text()) && !(await y.page.$('#lb-certs')), 'the Council’s card is gone');
    await finish(y);
    y = await session('jason.naidoo@example.com', copy(given)); await y.go('me'); await y.page.waitForTimeout(300);
    check(/Certificate given on/.test(await y.page.textContent('#me-apply')), 'his page says when it was given, for 30 days');
    await finish(y);
    const older = copy(given); older[path].certOn = '2026-01-10';
    y = await session('jason.naidoo@example.com', older); await y.go('me'); await y.page.waitForTimeout(300);
    check(!(await y.page.$('#me-apply')), '… and after that nothing more');
    await finish(y);
    // Someone deleted from the records leaves the Council's list too
    const gone = copy(accepted); delete gone[path]; Object.assign(gone['people/p10'], { firstName: 'Deleted', lastName: 'person', active: false, category: 'Deleted' });
    x = await session('linda.pillay@example.com', gone); d = await until(x, z => !(z['leaderBodies/cc'].certs || []).length);
    check(!(d['leaderBodies/cc'].certs || []).length, 'someone whose information was deleted leaves the Council’s list by itself');
    await x.page.waitForTimeout(3200);
    check(!(await x.page.isVisible('#undo-bar [data-undo]')), '… and no Undo bar comes up by itself, which would put the name back');
    await finish(x);
  }

  /* Membership step 4: the form is saved as a draft as it is filled in, and sent when the person is ready */
  async function atTheirOwnPace(base) {
    console.log('An application at their own pace:');
    const copy = x => JSON.parse(JSON.stringify(x)), JASON = 'jason.naidoo@example.com';
    const apps = d => Object.keys(d).filter(k => k.startsWith('partnerApps/')).map(k => Object.assign({ key: k }, d[k]));
    const until = async (x, has) => { let d; for (let i = 0; i < 50; i++) { d = await x.docsNow(); if (has(d)) break; await x.page.waitForTimeout(200); } return d; };
    const c0 = copy(base); delete c0['idNumbers/p10']; delete c0['details/p10'].birthDate; delete c0['details/p10'].partnerSince;
    c0['settings/church'].attendeeCan = [];   // attendees may not see names or the directory, so People is closed to them
    let x = await session(JASON, copy(c0)); await x.page.setViewportSize({ width: 390, height: 800 });
    await x.go('home'); check(!/Finish your application/.test(await x.text()), 'nothing started: nothing under To do');
    await x.go('people/apply'); await x.page.waitForSelector('#app-form');
    check(/Take your time\. Your answers are saved as you go\. Your application is only considered once you send it\./.test(await x.text()), 'the form says that it is saved as you go, and only considered once it is sent');
    await x.page.waitForTimeout(300); check(!apps(await x.docsNow()).length, 'opening the form saves nothing');
    await x.page.fill('#ap-kids', 'Anna'); await x.page.focus('#ap-study'); await x.page.waitForTimeout(100);
    check(await x.page.isVisible('#ap-saved') && await x.page.textContent('#ap-saved') === 'Saved', 'leaving a box saves the draft, and says “Saved”');
    let d = await until(x, y => apps(y).length);
    check(apps(d).length === 1 && apps(d)[0].status === 'draft' && apps(d)[0].children === 'Anna' && apps(d)[0].personId === 'p10', '… as a draft of their own');
    await x.page.fill('#ap-story', 'As a teenager'); await x.page.focus('#ap-q'); await x.page.waitForTimeout(300);
    check(apps(await x.docsNow())[0].story === '', 'a second change within a few seconds waits (one save every few seconds at most)');
    d = await until(x, y => apps(y)[0].story); check(apps(d)[0].story === 'As a teenager' && apps(d).length === 1, '… and is then saved in the same draft');
    await x.page.fill('#ap-id', '9001015009086'); await x.page.check('#ap-decl'); await x.page.fill('#ap-serve', 'Tea');
    await x.page.evaluate(() => Hub.render());
    check(await x.page.inputValue('#ap-serve') === 'Tea' && await x.page.inputValue('#ap-id') === '9001015009086' && await x.page.isChecked('#ap-decl'), 'the page drawn again while they fill it in: nothing they typed is lost');
    check(await x.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'the form fits a phone (390px)');
    await x.go('me'); await x.settle(); d = await until(x, y => apps(y)[0].serve); await x.page.waitForTimeout(100);
    check(apps(d)[0].serve === 'Tea' && apps(d)[0].birthDate === '1990-01-01', 'leaving the page saves what was still waiting');
    check(!/9001015009086/.test(JSON.stringify(d)) && !('declaration' in apps(d)[0]) && !('directory' in apps(d)[0]), '… never the ID number or the ticks: those are kept only when it is sent');
    t = await x.page.textContent('#me-apply');
    check(/Your application is not sent yet\. It is only considered once you send it\./.test(t) && /Carry on/.test(t) && await x.page.isVisible('#me-apply details.menu') && !(await x.page.isVisible('[data-act="people:appdraftdel"]')), 'Me: not sent yet, with Carry on, and Delete my draft under ☰');
    check(await x.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), '… and it fits a phone (390px)');
    await x.go('home'); t = await x.text();
    check(/Finish your application to become a Church Partner/.test(t) && !(await x.page.$('.appcard[href="#/people"]')), 'Home: the line under To do, also for an attendee who may not open People (which gets no card)');
    await x.go('people'); await x.page.waitForTimeout(100); check(/#\/home/.test(await x.page.evaluate(() => location.hash)), '… and People stays closed to them');
    check((await x.denied()).length === 0, 'nothing refused by the security rules');
    await finish(x);

    // The office: one line, no answers, no opening, nothing under To do or in Messages, no audit line
    const started = copy(d), draftId = apps(d)[0].key.split('/')[1]; started['partnerApps/' + draftId].createdAt = '2026-01-05 08:00';
    started['settings/church'].modules = Object.assign({}, started['settings/church'].modules, { leaders: true, messages: true });
    started['leaderBodies/cc'] = { name: 'Church Council', open: false, memberIds: ['p14'], names: { p14: 'Tim Jacobs' }, seats: {}, past: [] };
    const opened = z => Object.values(z).filter(v => v && /Opened the partnership application/.test(v.action || '')).length, openedBefore = opened(started);
    for (const who of ['pieter.vanwyk@example.com', 'linda.pillay@example.com']) {
      x = await session(who, copy(started)); await x.go('home');
      check(!/partnership application/.test(await x.text()) && !/Finish your application/.test(await x.text()), who.split('.')[0] + ': a draft is not in the office’s To do');
      await x.go('messages'); await x.page.waitForTimeout(300); check(!/applied to become/.test(await x.text()), '… nor in their Messages');
      await x.go('people/applications'); t = await x.text();
      check(/Jason Naidoo started on Mon 5 Jan( 2026)?, not sent yet/.test(t) && !/teenager|Anna|Tea/.test(t) && !(await x.page.$('.app-draft a, .app-draft button, .app-card')), '… one line on the list: the name and the date, nothing to open');
      await x.go('people/applications/' + draftId); t = await x.text();
      check(/No applications yet/.test(t) && !/teenager|Anna/.test(t) && !(await x.page.$('[data-act="people:appaccept"]')), '… and its address opens nothing');
      await x.page.waitForTimeout(6500); d = await x.docsNow();
      check(!Object.keys(d).some(k => /^messages\/told_/.test(k)) && !d['partnerApps/' + draftId].toldAt && opened(d) === openedBefore, '… the Council is not told, and there is no audit line');
      await finish(x);
    }

    // A new visit: carry on, offline for a moment, and send
    x = await session(JASON, copy(started)); await x.go('me'); await x.page.click('#me-apply a.btn.primary'); await x.page.waitForSelector('#app-form');
    check(await x.page.inputValue('#ap-story') === 'As a teenager' && await x.page.inputValue('#ap-kids') === 'Anna' && await x.page.inputValue('#ap-birth') === '1990-01-01' && await x.page.inputValue('#ap-id') === '' && !(await x.page.isChecked('#ap-decl')), 'a new visit: Carry on opens the form with their answers, without the ID number and the ticks');
    await x.page.context().setOffline(true); await x.page.waitForTimeout(300);
    await x.page.fill('#ap-since', '2025-11'); await x.page.check('input[name="ap-faith"][value="yes"]'); await x.page.waitForTimeout(200);
    check(await x.page.textContent('#ap-saved') === 'Not saved yet – you are offline' && !apps(await x.docsNow())[0].since, 'offline: “Not saved yet – you are offline”');
    await x.go('me'); await x.page.waitForTimeout(200); await x.go('people/apply'); await x.page.waitForSelector('#app-form');
    check(await x.page.inputValue('#ap-since') === '2025-11' && await x.page.isChecked('input[name="ap-faith"][value="yes"]'), '… what was typed is still there after another page');
    await x.page.context().setOffline(false); d = await until(x, y => apps(y)[0].since);
    check(apps(d)[0].since === '2025-11' && apps(d)[0].faith === 'yes', '… and is saved by itself when the phone is back online');
    await x.page.check('input[name="ap-other"][value="no"]'); await x.page.check('input[name="ap-class"][value="yes"]');
    await x.page.click('[data-act="people:appsend"]'); check(/ID number/.test(await x.page.textContent('#ap-err')), 'Send my application asks for the ID number');
    await x.page.fill('#ap-id', '9001015009086'); await x.page.check('#ap-decl'); await x.page.check('#ap-dir');
    await x.page.context().setOffline(true); await x.page.waitForTimeout(200); await x.page.click('[data-act="people:appsend"]'); await x.page.waitForTimeout(300);
    check(/offline/i.test(await x.page.textContent('#toast')) && await x.page.$('#app-form') && apps(await x.docsNow())[0].status === 'draft', '… sending while offline does nothing, and says so');
    await x.page.context().setOffline(false); await x.page.waitForTimeout(300);
    await x.page.click('[data-act="people:appsend"]'); await x.settle(); d = await until(x, y => apps(y)[0].status === 'waiting');
    await x.page.waitForTimeout(4500); d = await x.docsNow();
    const sent = apps(d);
    check(sent.length === 1 && sent[0].key === 'partnerApps/' + draftId && sent[0].status === 'waiting' && sent[0].declaration && sent[0].directory === true && sent[0].story === 'As a teenager' && d['idNumbers/p10'].value === '9001015009086', 'sent: the same record is now waiting, with the declaration; the ID number is kept apart');
    check(sent[0].createdAt.slice(0, 7) !== '2026-01' && Date.now() - new Date(sent[0].createdAt.replace(' ', 'T') + 'Z') < 3600e3, '… dated the day it was sent, not the day it was started');
    check(/Sent on/.test(await x.page.textContent('#me-apply')), 'Me says when it was sent');
    await x.go('home'); check(!/Finish your application/.test(await x.text()), 'the line under To do is gone');
    check((await x.denied()).length === 0, 'nothing refused by the security rules');
    await finish(x);
    // Started long ago, sent today: the Council is told (the 7 days count from the day it was sent)
    x = await session('linda.pillay@example.com', copy(d)); d = await until(x, y => Object.keys(y).some(k => /^messages\/told_/.test(k)));
    check(!!d['messages/told_' + draftId], 'a draft started in January and sent today: the Council is told, as the days count from the day it was sent');
    await finish(x);

    // An older copy of the app sent a second one and left the draft behind: the office sees the one that was sent, and the person's app clears the draft
    const two = copy(started); two['partnerApps/second'] = Object.assign({}, two['partnerApps/' + draftId], { status: 'waiting', createdAt: '2026-01-06 08:00' });
    x = await session('pieter.vanwyk@example.com', copy(two)); await x.go('people/applications'); t = await x.text();
    check(!/not sent yet/.test(t) && await x.page.$$eval('.app-card', c => c.length) === 1, 'sent from an older copy of the app, with a draft left behind: the office sees only the one that was sent');
    await finish(x);
    x = await session(JASON, copy(two)); d = await until(x, y => apps(y).length === 1);
    check(apps(d).length === 1 && apps(d)[0].status === 'waiting', '… and the person’s own app clears the draft that was left');
    await x.go('people/apply'); check(!(await x.page.$('#app-form')), '… the form is not offered while one waits'); await finish(x);

    // Two people on one sign-in: what one typed is never saved for the other
    const pair = copy(c0); pair['people/p14'].category = 'Attender';
    pair['roles/' + JASON] = Object.assign({}, pair['roles/' + JASON], { roles: ['member'], also: ['p14'], people: { p10: { name: 'Jason', role: 'member' }, p14: { name: 'Tim', role: 'member' } } });
    x = await session(JASON, pair);
    const as = async id => { await x.page.evaluate(v => Store.live.choose(v), id); await x.page.waitForSelector('.app'); await x.settle(); await x.page.waitForTimeout(300); };
    await as('p10'); await x.go('people/apply'); await x.page.waitForSelector('#app-form');
    await x.page.fill('#ap-kids', 'Anna'); await x.page.focus('#ap-story'); await x.page.fill('#ap-story', 'Jason’s own words'); await x.page.fill('#ap-id', '9001015009086');
    await as('p14'); await x.go('people/apply'); await x.page.waitForSelector('#app-form');
    check(await x.page.inputValue('#ap-story') === '' && await x.page.inputValue('#ap-kids') === '' && await x.page.inputValue('#ap-id') === '', 'a shared sign-in: the second person gets an empty form');
    await x.page.waitForTimeout(4500); d = await x.docsNow();
    check(!apps(d).some(a => a.personId === 'p14') && apps(d).every(a => a.personId === 'p10'), '… and nothing the first one typed is saved in their name');
    await finish(x);

    // Delete my draft
    x = await session(JASON, copy(started)); await x.page.setViewportSize({ width: 390, height: 800 }); await x.go('me');
    await x.page.click('#me-apply details.menu summary'); await x.page.click('[data-act="people:appdraftdel"]'); await x.page.click('[data-act="people:appdraftgone"]'); await x.settle();
    check(!apps(await x.docsNow()).length && /Apply to become a Church Partner/.test(await x.page.textContent('#me-apply')), 'Delete my draft: it is gone, and Me offers to apply again');
    for (const lang of ['af', 'zu', 'xh', 'st']) {
      await x.page.evaluate(l => I18n.set(l), lang); await x.page.waitForTimeout(300); await x.go('people/apply'); await x.page.waitForSelector('#app-form');
      await x.page.addStyleTag({ content: '#app-form *, #ap-pace { letter-spacing: .03em; }' });
      check(await x.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'the form fits a phone in ' + lang);
      await x.go('me');
    }
    await finish(x);
  }

  /* Membership step 5: a started application that is never sent – one reminder after 60 days, deleted after 90 */
  async function neverSent(base) {
    console.log('An application that is started and never sent:');
    const JASON = 'jason.naidoo@example.com', LINDA = 'linda.pillay@example.com', PIETER = 'pieter.vanwyk@example.com', DAY = 864e5, PATH = 'partnerApps/d1', copy = x => JSON.parse(JSON.stringify(x));
    const saved = days => new Date(Date.now() - days * DAY).toISOString().slice(0, 16).replace('T', ' ');
    const c0 = copy(base); c0['settings/church'].modules = Object.assign({}, c0['settings/church'].modules, { messages: true });
    const draft = (days, more) => Object.assign(copy(c0), { [PATH]: Object.assign({ personId: 'p10', status: 'draft', children: 'Anna', story: 'As a teenager', createdAt: saved(days + 5), updatedAt: saved(days) }, more) });
    const reminders = d => Object.keys(d).filter(k => /^messages\/draft_/.test(k)).map(k => d[k]), logged = d => Object.values(d).filter(v => v && /never sent/.test(v.action || '')).map(v => v.action);
    // A stand-in for Store.draftEnd (docs/ARCHITECTURE.md), over the stand-in database; the real one is tried below and in tests/rules.test.mjs. written: how many days ago the database says the
    // record was last written, by its own clock; whatever is written after that counts as now
    const answers = (x, written) => x.page.evaluate(([path, written, DAY]) => {
        const f = window.__fake, db = window.__db = { ahead: 0, looks: 0, seen: JSON.stringify(f.docs[path]) }; db.now = () => Date.now() + db.ahead; db.at = db.now() - written * DAY;
        const stamp = () => { const t = JSON.stringify(f.docs[path]); if (t !== db.seen) { db.seen = t; db.at = db.now(); } return db.at + '|' + t; };
        Store.draftEnd = {
          look: () => { db.looks++; if (db.fail) return Promise.reject(new Error('unavailable')); const s = stamp(), d = f.docs[path], r = d ? { data: JSON.parse(JSON.stringify({ status: d.status, remind: d.remind })), changed: db.at, now: db.now(), stamp: s } : null; return Promise.resolve(db.between && db.between()).then(() => r); },
          mark: (id, s, remind) => stamp() !== s ? Promise.resolve('') : firebase.firestore().doc('partnerApps/' + id).update({ remind }).then(stamp),
          drop: (id, s, action, target) => { if (stamp() !== s) return Promise.resolve(false); return firebase.firestore().doc('partnerApps/' + id).delete().then(() => { f.docs['audit/drop'] = { action, target }; return true; }); }
        };
      }, [PATH, written, DAY]);
    const open = async (who, docs, written, before, alone) => {
      const x = await session(who, docs); await answers(x, written);
      if (before) await x.page.evaluate(before);
      if (alone) await x.page.waitForFunction(() => !window.__fake.docs['partnerApps/d1'] || Object.keys(window.__fake.docs).some(k => /^messages\/draft_/.test(k)), null, { timeout: 15000 }).catch(() => {});
      else await x.page.evaluate(() => PeopleParts.draftsSweep());
      await x.settle(); return x;
    };
    const end = async (who, docs, written, before) => { const x = await open(who, docs, written, before), d = await x.docsNow(); await finish(x); return d; };
    const reminded = (ago, more) => ({ remind: Object.assign({ changed: Date.now() - 90.1 * DAY, until: Date.now() - 0.1 * DAY, sent: true }, more), updatedAt: saved(ago) });

    // The demo has no Store.draftEnd: nothing happens and nothing is promised
    let x = await session(LINDA, draft(200)), d; await x.page.evaluate(() => { Store.draftEnd = null; }); await x.page.waitForTimeout(4500); d = await x.docsNow();
    check(!!d[PATH] && !d[PATH].remind && !reminders(d).length, 'without the database’s own times (as in the demo): no reminder and nothing deleted'); await finish(x);
    x = await session(JASON, draft(10)); await x.page.evaluate(() => { Store.draftEnd = null; }); await x.go('people/apply'); await x.page.waitForSelector('#app-form');
    check(!(await x.page.isVisible('#ap-until')), '… and the form promises nothing'); await finish(x);

    d = await end(LINDA, draft(59.9), 59.9); check(!d[PATH].remind && !reminders(d).length, '59 days: no reminder');
    d = await end(LINDA, draft(60.1), 60.1); let m = reminders(d)[0];
    check(reminders(d).length === 1 && m.kind === 'people' && m.to.join() === 'p10' && /^You started the form to become a Church Partner on .+ and haven’t sent it\. Carry on, or it will be deleted on .+\.\n\nhttp\S+#\/people\/apply$/.test(m.body) && !/Anna|teenager/.test(JSON.stringify(m)), '60 days: one message to the person, with the way to the form and no answer');
    check(d[PATH].remind.sent === true && Math.abs(d[PATH].remind.until - Date.now() - 29.9 * DAY) < DAY / 10 && d[PATH].story === 'As a teenager', '… marked on the record, to be kept until 90 days after the last change; the answers untouched');
    const once = copy(d);
    d = await end(PIETER, copy(once), 0); check(reminders(d).length === 1, 'another office phone opened afterwards sends nothing more');
    d = await end(LINDA, draft(100), 100); check(!!d[PATH] && reminders(d).length === 1 && Math.abs(d[PATH].remind.until - Date.now() - 25 * DAY) < DAY / 10, 'not looked at until day 100: the reminder goes first, and the draft is kept 25 days more');
    d = await end(LINDA, draft(61), 1); check(!d[PATH].remind && !reminders(d).length, 'a phone’s wrong clock wrote an old date: the database says yesterday, so no reminder');
    d = await end(LINDA, draft(-400), 61); check(reminders(d).length === 1, '… and one that wrote a date in the future is still reminded');
    x = await open(LINDA, draft(61), 61, () => { window.__db.between = () => { window.__db.between = null; const o = JSON.parse(JSON.stringify(window.__fake.docs['partnerApps/d1'])); o.remind = { changed: 1, until: 2, sent: false, other: true }; return firebase.firestore().doc('partnerApps/d1').set(o); }; });
    d = await x.docsNow(); check(d[PATH].remind.other === true && !reminders(d).length, 'two office phones at the same moment: only the one whose mark is there first sends the message'); await finish(x);
    d = await end(LINDA, draft(61, { remind: { changed: Date.now() - 61 * DAY, until: Date.now() + 29 * DAY, sent: false } }), 0.01); check(!reminders(d).length, 'marked a moment ago by another phone: left to that phone');
    d = await end(LINDA, draft(61, { remind: { changed: Date.now() - 61 * DAY, until: Date.now() + 29 * DAY, sent: false } }), 1); check(reminders(d).length === 1 && d[PATH].remind.sent === true, '… which was closed before the message went: a day later another phone sends it');

    for (const [who, name] of [[LINDA, 'an office phone'], [JASON, 'the person’s own app']]) {
      d = await end(who, draft(89.9, reminded(89.9, { until: Date.now() + 0.1 * DAY, changed: Date.now() - 89.9 * DAY })), 29.9); check(!!d[PATH], '89 days: kept (' + name + ')');
      d = await end(who, draft(90.1, reminded(90.1)), 30); check(!d[PATH] && logged(d).length === 1 && /Jason Naidoo/.test(logged(d)[0]) && !/Anna|teenager/.test(logged(d)[0]), '90 days: deleted, with one audit line and no answer in it (' + name + ')');
      d = await end(who, draft(200, reminded(200)), 24.9); check(!!d[PATH], 'reminded less than 25 days ago: kept');
      d = await end(who, draft(200, reminded(200, { sent: false })), 0.01); check(!!d[PATH], 'the reminder never went out: kept, however old');
    }
    d = await end(JASON, draft(200), 200); check(!!d[PATH] && !reminders(d).length, 'the person’s own app never deletes a draft nobody was reminded of');
    x = await open(JASON, draft(200, reminded(200)), 30, () => { window.__db.ahead = -40 * 864e5; window.__db.at -= 20 * 864e5; }); check(!!(await x.docsNow())[PATH], 'a phone whose clock is 40 days ahead: the database’s time decides, and the draft is kept'); await finish(x);
    x = await open(LINDA, draft(90.1, reminded(90.1)), 30, () => { window.__db.between = () => { window.__db.between = null; const o = JSON.parse(JSON.stringify(window.__fake.docs['partnerApps/d1'])); delete o.remind; o.status = 'waiting'; return firebase.firestore().doc('partnerApps/d1').set(o); }; });
    d = await x.docsNow(); check(d[PATH] && d[PATH].status === 'waiting' && !logged(d).length, 'sent on another device at that very moment: it stays, and nothing is logged'); await finish(x);
    x = await open(LINDA, draft(90.1, reminded(90.1)), 30, () => { window.__fake.docs['partnerApps/d1'].status = 'waiting'; }); check(!!(await x.docsNow())[PATH], 'sent, but this phone has not heard of it yet: the database says so, and it stays'); await finish(x);
    x = await open(LINDA, draft(90.1, reminded(90.1)), 30, () => { window.__db.fail = true; }); check(!!(await x.docsNow())[PATH], 'the database can’t be asked: nothing is deleted'); await finish(x);

    // The reminder also goes by email (membership step 6), to someone who agreed to email: once, never holding up the Message, the mark or the deletion
    { const mails = d => Object.keys(d).filter(k => /^mailOut\/[^/]+$/.test(k) && k !== 'mailOut/day').map(k => Object.assign({ at: k }, d[k])), EMAIL = 'jason.naidoo@example.com';
      const agree = (d, more, card) => { Object.keys(d).filter(k => /^consents\//.test(k) && d[k].personId === 'p10' && d[k].purpose === 'Email').forEach(k => delete d[k]); if (more) d['consents/cjason'] = Object.assign({ personId: 'p10', purpose: 'Email', given: true, date: '2026-01-01', method: 'form' }, more); Object.assign(d['people/p10'], { email: EMAIL }, card); return d; };
      const half = (more) => ({ remind: Object.assign({ changed: Date.now() - 61 * DAY, until: Date.now() + 29 * DAY, sent: false }, more) });
      const emailed = y => y.page.waitForFunction(() => Object.keys(window.__fake.docs).some(k => /^mailOut\/[^/]+$/.test(k) && window.__fake.docs[k].status === 'waiting'), null, { timeout: 8000 }).catch(() => {});
      x = await open(LINDA, agree(draft(61), {}), 61); await emailed(x); await x.settle(); d = await x.docsNow(); let l = mails(d), msg = reminders(d)[0]; const list = l[0] && (d[l[0].at + '/to/0'] || {}).list || [];
      check(l.length === 1 && l[0].status === 'waiting' && l[0].n === 1 && list.length === 1 && list[0].i === 'p10' && list[0].e === EMAIL && reminders(d).length === 1 && d[PATH].remind.sent === true, 'agreed to email: the Message and one email, to that person only');
      check(!!l[0] && l[0].subject === msg.title && l[0].text === msg.body && !/Anna|teenager|Jason/.test(JSON.stringify(l[0])), '… the email says what the Message says, and nothing from the form');
      const mail = l[0] && await x.page.evaluate(([s, p]) => MailOut.message(s, p, null, { name: 'Our church', site: 'https://app.example.org/' }), [l[0], list[0]]);
      check(!!mail && new RegExp('<a [^>]*href="' + (await x.page.evaluate(() => location.origin + location.pathname.replace(/index\.html$/, ''))).replace(/[.?/]/g, '\\$&') + '#/people/apply"').test(mail.html) && /stop\.html#e\//.test(mail.headers['List-Unsubscribe']), '… with a link to the form that can be tapped, and the link that stops the emails');
      await x.page.evaluate(() => PeopleParts.draftsSweep()); await x.settle(); check(mails(await x.docsNow()).length === 1, '… a second look sends nothing more');
      await x.go('people/mail/sent'); await x.page.waitForSelector('.em-card'); t = await x.page.textContent('.em-card'); check(/Your application/.test(t) && /Partnership applications/.test(t) && /1 person/.test(t) && !/Jason/.test(t), 'under Sent the office sees what it was and that it went to 1 person, without the name'); await finish(x);
      const both = copy(d);
      x = await open(PIETER, copy(both), 1); await x.page.waitForTimeout(500); d = await x.docsNow(); check(mails(d).length === 1 && reminders(d).length === 1, 'another office phone opened later: no second email'); await finish(x);
      { const o = copy(both), k = Object.keys(o).find(k => /^messages\/draft_/.test(k)); delete o[k]; x = await open(PIETER, o, 1); await x.page.waitForTimeout(500); check(mails(await x.docsNow()).length === 1, '… also when the Message was thrown away since'); await finish(x); }

      for (const [what, more, card] of [['never agreed to email', null], ['stopped the emails', { withdrawnAt: '2026-06-01', stopKey: 'x'.repeat(22), k: 'x'.repeat(22) }], ['has no address', {}, { email: '' }]]) {
        x = await open(LINDA, agree(draft(61), more, card), 61); await x.page.waitForTimeout(700); await x.settle(); d = await x.docsNow();
        check(!mails(d).length && reminders(d).length === 1 && d[PATH].remind.sent === true, what + ': the Message only'); await finish(x);
      }
      { const o = agree(draft(61), {}); o['details/p10'] = Object.assign({}, o['details/p10'], { emailBounced: EMAIL }); x = await open(LINDA, o, 61); await x.page.waitForTimeout(700); d = await x.docsNow(); check(!mails(d).length && reminders(d).length === 1 && d[PATH].remind.sent === true, 'an address whose email came back: the Message only'); await finish(x); }

      // Closed half way: marked and the Message there, but not yet marked as sent – the email had not gone, and another phone sends it
      const gone = Object.keys(both).find(k => /^messages\/draft_/.test(k)), later = agree(draft(61, half({ changed: Number(gone.split('_').pop()) })), {}); later[gone] = both[gone];
      x = await open(PIETER, copy(later), 1); await emailed(x); await x.settle(); d = await x.docsNow(); check(mails(d).length === 1 && reminders(d).length === 1 && d[PATH].remind.sent === true, 'the first phone was closed after the Message: another phone sends the email, and no second Message'); await finish(x);
      // Two phones at that step, or the person carried on in that moment: the mark is refused, and only the one whose mark stands sends the email
      const refuse = () => { const f = Store.draftEnd.mark; Store.draftEnd.mark = (id, s, r) => r.sent ? Promise.resolve('') : f(id, s, r); };
      for (const [what, o] of [['just after the Message', agree(draft(61), {})], ['finishing what another phone began', copy(later)]]) {
        x = await open(LINDA, o, o === undefined || o[PATH].remind ? 1 : 61, refuse); await x.page.waitForTimeout(700); d = await x.docsNow(); check(!mails(d).length && reminders(d).length === 1, 'another phone was first with “sent” (' + what + '): no email from this one'); await finish(x);
      }
      // Refused, or never answered
      for (const [what, how] of [['refused', () => { Store.mailQueue = () => { window.__tried = (window.__tried || 0) + 1; return Promise.reject(Object.assign(new Error('no'), { code: 'failed' })); }; }], ['never answered', () => { Store.mailQueue = () => { window.__tried = (window.__tried || 0) + 1; return new Promise(() => {}); }; }], ['broken', () => { Store.mailQueue = () => { window.__tried = (window.__tried || 0) + 1; throw new Error('no'); }; }]]) {
        x = await open(LINDA, agree(draft(61), {}), 61, how); await x.page.waitForTimeout(300); await x.page.evaluate(() => PeopleParts.draftsSweep()); d = await x.docsNow();
        check(await x.page.evaluate(() => window.__tried) === 1 && !mails(d).length && reminders(d).length === 1 && d[PATH].remind.sent === true && !(await x.page.$('.toast.bad, #modal .note.bad')), 'the email is ' + what + ': the Message and the mark stand, nothing on the screen, and it is not tried again'); await finish(x);
        if (what === 'refused') { const o = copy(d); o[PATH].remind.changed = Date.now() - 90.1 * DAY; o[PATH].remind.until = Date.now() - 0.1 * DAY; d = await end(PIETER, o, 30); check(!d[PATH], '… and the draft is deleted on its day all the same'); }
      }
      // A church that is opened by its own link: the way to the form names it, or an email opened on another device would lead to a different church
      x = await open(LINDA, agree(draft(61), {}), 61, () => { window.CHURCH_HUB_CHURCH = { projectId: 'grace-church-1', from: 'link' }; }); await emailed(x); d = await x.docsNow(); l = mails(d);
      check(!!l[0] && /\?c=grace-church-1#\/people\/apply$/.test(l[0].text), 'a church with a link of its own: the link in the email names the church'); await finish(x);
    }

    // By itself, a moment after signing in
    x = await open(LINDA, draft(61), 61, null, true); check(reminders(await x.docsNow()).length === 1, 'the reminder goes by itself, a moment after an office phone opens'); await finish(x);
    x = await open(JASON, draft(90.1, reminded(90.1)), 30, null, true); check(!(await x.docsNow())[PATH], '… and so does the deletion, also on the person’s own phone'); await finish(x);

    // The real Store.draftEnd, its plain requests answered here as the database answers them
    x = await session(LINDA, draft(61)); const asked = [], T0 = Date.now(), at = ms => new Date(ms).toISOString().replace('Z', '123Z'), stamps = [at(T0 - 61 * DAY), at(T0), at(T0 + 1000)];
    await x.page.route('https://firestore.googleapis.com/**', async r => {
      const q = r.request(), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization, content-type' }; if (q.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: cors });
      const b = q.postDataJSON(), name = q.url().split('/v1/')[1].replace(/:\w+$/, '') + '/partnerApps/d1'; asked.push({ url: q.url(), auth: q.headers().authorization, b });
      const w = (b.writes || [])[0], ok = !w || w.currentDocument.updateTime === stamps[asked.length - 2];
      return r.fulfill({ status: ok ? 200 : 400, headers: cors, contentType: 'application/json', body: JSON.stringify(!ok ? { error: { status: 'FAILED_PRECONDITION' } } : w ? { writeResults: [{ updateTime: stamps[asked.length - 1] }] } : [{ found: { name, fields: { status: { stringValue: 'draft' } }, updateTime: stamps[0] }, readTime: at(T0) }]) });
    });
    for (let i = 0; i < 60 && asked.length < 3; i++) await x.page.waitForTimeout(200);
    await x.settle(); d = await x.docsNow();
    const mark = i => ((((asked[i] || {}).b || {}).writes || [])[0] || {}), field = i => mark(i).update.fields.remind.mapValue.fields;
    check(asked.length === 3 && asked.every(q => /^Bearer/.test(q.auth) && /\/projects\/demo-church-hub\/databases\/\(default\)\/documents:(batchGet|commit)$/.test(q.url)) && JSON.stringify(asked[0].b.documents) === '["projects/demo-church-hub/databases/(default)/documents/partnerApps/d1"]', 'the real requests: one look, then the mark, then “sent”');
    check(asked.length === 3 && [1, 2].every(i => mark(i).updateMask.fieldPaths.join() === 'remind') && field(1).sent.booleanValue === false && field(2).sent.booleanValue === true && field(1).until.integerValue === String(T0 - 61 * DAY + 90 * DAY) && reminders(d).length === 1, '… each only if nothing was written since, only the mark, and one message in between'); await finish(x);

    // The deletion: the draft and its line for the audit log in one request, the line by the database's clock; refused, it leaves both as they were
    for (const refuse of [false, true]) {
      x = await session(LINDA, draft(90.1, reminded(90.1))); const sent = [], T1 = Date.now();
      await x.page.route('https://firestore.googleapis.com/**', async r => {
        const q = r.request(), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization, content-type' }; if (q.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: cors });
        const b = q.postDataJSON(), name = q.url().split('/v1/')[1].replace(/:\w+$/, '') + '/partnerApps/d1'; if (b.writes) sent.push(b.writes);
        const n = v => ({ integerValue: String(Math.round(v)) });
        return r.fulfill({ status: b.writes && refuse ? 403 : 200, headers: cors, contentType: 'application/json', body: JSON.stringify(b.writes ? refuse ? { error: { code: 403, status: 'PERMISSION_DENIED' } } : { writeResults: [{}, {}] }
          : [{ found: { name, fields: { status: { stringValue: 'draft' }, remind: { mapValue: { fields: { changed: n(T1 - 90.1 * DAY), until: n(T1 - 0.1 * DAY), sent: { booleanValue: true } } } } }, updateTime: at(T1 - 30 * DAY) }, readTime: at(T1) }]) });
      });
      for (let i = 0; i < 60 && !sent.length; i++) await x.page.waitForTimeout(200);
      await x.settle(); d = await x.docsNow(); const w = sent[0] || [], l = (w[1] || {}).update || {}, fl = l.fields || {}, root = 'projects/demo-church-hub/databases/(default)/documents/';
      check(sent.length === 1 && w.length === 2 && w[0].delete === root + 'partnerApps/d1' && w[0].currentDocument.updateTime === at(T1 - 30 * DAY) && l.name === root + 'audit/' + (fl.id || {}).stringValue && w[1].currentDocument.exists === false
        && JSON.stringify(w[1].updateTransforms) === '[{"fieldPath":"ts","setToServerValue":"REQUEST_TIME"}]' && fl.byEmail.stringValue === LINDA && /Jason Naidoo/.test(fl.action.stringValue) && fl.target.stringValue === 'people/p10' && !/Anna|teenager/.test(JSON.stringify(w))
        && Object.keys(fl).sort().join() === 'action,at,byEmail,id,target,who' && !logged(d).length, (refuse ? 'refused: nothing more is sent, and no line is written by itself' : 'the real deletion: the draft and its audit line in one request, both or neither'));
      if (refuse) x.errs.length = 0; await finish(x);
    }

    // Opening the form after the reminder is carrying on (the owner, 28 Dec 2026): one save, nothing typed, and the days start again
    { const marked = { changed: Date.now() - 61 * DAY, until: Date.now() + 29 * DAY, sent: true }, puts = y => y.page.evaluate(() => { window.__puts = 0; const f = Store.put; Store.put = function (c) { if (c === 'partnerApps') window.__puts++; return f.apply(this, arguments); }; });
      x = await session(JASON, draft(61, { remind: marked })); await answers(x, 1); await puts(x); await x.go('me'); await x.settle(); check(!!(await x.docsNow())[PATH].remind, 'reminded: signing in and the Me page alone change nothing');
      await x.page.evaluate(() => { window.T18 = (s, v) => I18n.t(s, v); });
      await x.go('people/apply'); await x.page.waitForSelector('#app-form'); await x.settle(); d = await x.docsNow();
      check(await x.page.evaluate(() => window.__db.looks) === 1, 'the form is opened: the database is asked once whether the mark is still there');
      check(!d[PATH].remind && d[PATH].status === 'draft' && d[PATH].story === 'As a teenager' && d[PATH].children === 'Anna' && d[PATH].createdAt === saved(66).slice(0, d[PATH].createdAt.length) && Date.now() - Date.parse(d[PATH].updatedAt.replace(' ', 'T') + 'Z') < 5 * 60000, 'the form is opened and nothing is typed: the reminder’s mark goes, the answers and the date it was started stay');
      check(await x.page.evaluate(() => T18('Kept until {date}, unless you change it.', { date: Hub.fmt(LeaveCore.iso(new Date(Date.now() + 90 * 864e5)), true) }).replace(/&nbsp;/g, ' ') === document.getElementById('ap-until').textContent.replace(/\u00a0/g, ' ')), '… and the form says 90 days from today');
      await x.page.evaluate(() => { Hub.render(); Hub.render(); }); await x.go('me'); await x.go('people/apply'); await x.settle(); check(await x.page.evaluate(() => window.__puts) === 1 && await x.page.evaluate(() => window.__db.looks) === 1, '… with one save and one question, however often it is opened'); await finish(x);
      // This phone still shows an older copy: the person has carried on somewhere else, was even reminded again since, sent it, or it is gone. Their newer answers stay
      for (const [what, now] of [['carried on on another device', x => { delete x.remind; x.story = 'Typed on the laptop'; }], ['carried on there, and reminded again since', x => { x.remind = { changed: 5, until: 6, sent: true }; x.story = 'Typed on the laptop'; }], ['sent from another device', x => { delete x.remind; x.status = 'waiting'; }], ['deleted', null], ['the database can’t be asked', false]]) {
        x = await session(JASON, draft(61, { remind: marked })); await answers(x, 1); await puts(x); const there = now ? copy(draft(61, { remind: marked })[PATH]) : null; if (now) now(there);
        await x.page.evaluate(([t, fail]) => { Store.draftEnd.look = () => { window.__asked = 1; return fail ? Promise.reject(new Error('unavailable')) : Promise.resolve(t && { data: { status: t.status, remind: t.remind }, changed: Date.now(), now: Date.now(), stamp: 's' }); }; }, [there, now === false]);
        await x.go('people/apply'); await x.page.waitForSelector('#app-form'); await x.settle(); await x.page.waitForTimeout(200);
        check(await x.page.evaluate(() => window.__puts === 0 && window.__asked === 1) && !!(await x.docsNow())[PATH].remind, what + ': this phone’s older copy is not saved over it');
        if (now === undefined || now === false) { await x.page.fill('#ap-serve', 'Tea'); await x.page.focus('#ap-kids'); await x.settle(); d = await x.docsNow(); check(d[PATH].serve === 'Tea' && !d[PATH].remind, '… and what the person types is saved as always'); }
        await finish(x);
      }
      x = await session(JASON, draft(10)); await puts(x); await x.go('people/apply'); await x.page.waitForSelector('#app-form'); await x.settle(); check(await x.page.evaluate(() => window.__puts) === 0, 'not reminded: opening the form saves nothing'); await finish(x);
      x = await session(JASON, draft(61, { remind: marked })); await puts(x); await x.page.context().setOffline(true); await x.page.waitForTimeout(200); await x.page.evaluate(() => Hub.go('people/apply')); await x.page.waitForSelector('#app-form');
      check(await x.page.evaluate(() => window.__puts) === 0, 'offline: opening it saves nothing'); await x.close();
      // Somebody else looks: the office's list, and View as
      x = await session(LINDA, draft(61, { remind: marked })); await puts(x); await x.go('people/applications'); await x.go('people/applications/d1'); await x.settle(); await x.page.evaluate(() => Store.preview('member')); await x.go('people/apply'); await x.page.waitForTimeout(500);
      check(await x.page.evaluate(() => window.__puts) === 0 && !!(await x.docsNow())[PATH].remind, 'an Administrator who looks at the list, or in “View as”: nothing is saved'); await x.close();
      // … also their own draft in View as
      { const o = draft(61, { remind: marked }); o[PATH].personId = o['roles/' + LINDA].personId; Object.assign(o['people/' + o[PATH].personId], { category: 'Attender' });
        x = await session(LINDA, o); await puts(x); await x.page.evaluate(() => Store.preview('pastor')); await x.go('people/apply'); await x.page.waitForTimeout(500); check(await x.page.evaluate(() => window.__puts) === 0, 'their own form in “View as”: nothing is saved'); await x.close(); }
    }

    // Offline and View as: nothing is even asked
    for (const [what, seed] of [['a reminder', draft(61)], ['a deletion', draft(90.1, reminded(90.1))]]) {
      x = await session(LINDA, copy(seed)); await x.page.context().setOffline(true); await x.page.waitForTimeout(200);
      let n = await x.page.evaluate(() => { let n = 0; Store.draftEnd = { look: () => { n++; return Promise.resolve(null); } }; return PeopleParts.draftsSweep().then(() => n); });
      check(n === 0, 'offline: ' + what + ' that is due waits'); await x.page.context().setOffline(false);
      await x.page.evaluate(() => { Store.draftEnd = null; Store.preview('pastor'); }); await x.page.waitForFunction(() => Store.preview() === 'pastor' && !!Store.get('partnerApps', 'd1'), null, { timeout: 8000 }); await x.settle();
      n = await x.page.evaluate(() => { let n = 0; Store.draftEnd = { look: () => { n++; return Promise.resolve(null); } }; return PeopleParts.draftsSweep().then(() => n); });
      check(n === 0, 'View as: ' + what + ' that is due waits'); await x.close();
    }

    // Changed on day 80: the mark goes with the save, and the days start again. The form says until when, at 390px in five languages
    x = await open(JASON, draft(80, { remind: { changed: Date.now() - 80 * DAY, until: Date.now() + 10 * DAY, sent: true } }), 20); await x.page.setViewportSize({ width: 390, height: 800 });
    const said = n => x.page.evaluate(n => T18('Kept until {date}, unless you change it.', { date: Hub.fmt(LeaveCore.iso(new Date(Date.now() + n * 864e5)), true) }).replace(/&nbsp;/g, ' ') === document.getElementById('ap-until').textContent, n);
    await x.page.evaluate(() => { window.T18 = (s, v) => I18n.t(s, v); });
    await x.go('people/apply'); await x.page.waitForSelector('#app-form'); check(await said(90), 'opened on day 80, after the reminder: the form says it is kept 90 days from now');
    await x.page.fill('#ap-serve', 'Tea'); await x.page.focus('#ap-kids'); await x.page.waitForTimeout(4200); await x.settle(); d = await x.docsNow();   // one save every 4 seconds at most
    check(d[PATH].serve === 'Tea' && !d[PATH].remind && await said(90), 'changed on day 80: saved, without the mark, and the form says the same');
    for (const lang of ['af', 'zu', 'xh', 'st', 'en']) {
      await x.page.evaluate(l => I18n.set(l), lang); await x.page.waitForTimeout(300); await x.go('me'); await x.go('people/apply'); await x.page.waitForSelector('#ap-until');
      await x.page.addStyleTag({ content: '#ap-until { letter-spacing: .03em; }' });
      check(await said(90) && await x.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), '… the line fits a phone in ' + lang);
    }
    await finish(x);
    d = await end(LINDA, copy(d), 10); check(!!d[PATH] && !d[PATH].remind && !reminders(d).length, '… and 10 days later nothing is sent or deleted');

    // Export their data: somebody else's without the answers, one's own with everything
    const exported = async who => { const x = await session(who, draft(10)); const t = await x.page.evaluate(() => new Promise(ok => { Hub.download = (n, t) => ok(t); PeopleHelpers.exportPerson(Store.get('people', 'p10')); })); await x.close(); return JSON.parse(t).partnershipApplications; };
    let e = await exported(LINDA); check(e.length === 1 && /^An application was started on .+ and not sent$/.test(e[0].note) && !/Anna|teenager/.test(JSON.stringify(e)), 'an Administrator’s export for somebody else: only that an application was started, and when');
    e = await exported(JASON); check(e.length === 1 && e[0].story === 'As a teenager' && e[0].children === 'Anna', '… the person’s own download has everything');
  }

  console.log('Name badges:');
  s = await session('linda.pillay@example.com', seedDocs()); await s.go('people');
  await s.page.click('[data-act="people:add"]'); await s.page.fill('#pf-first', 'Grace'); await s.page.fill('#pf-last', 'Newcombe');
  await s.page.click('.nk-btn[data-for="pf-email"]'); await s.page.click('.nk-btn[data-for="pf-mobile"]'); await s.page.selectOption('#pf-cat', 'Attender');
  await fillHome(s); await s.page.selectOption('#pf-frole', 'adult'); await s.page.selectOption('#pf-marital', 'Single');
  check(await s.page.isVisible('#pf-badge'), 'Add a person: a box to tick for a name badge');
  await s.page.check('#pf-badge'); await s.page.check('#pf-dup-ok').catch(() => {}); await s.page.click('[data-act="people:save"]'); await s.settle(); docs = await s.docsNow();
  const gk = Object.keys(docs).find(k => k.startsWith('people/') && docs[k].lastName === 'Newcombe'), gid = gk.split('/')[1];
  check(docs['details/' + gid] && docs['details/' + gid].badgeWanted, '… ticked: she waits for a name badge');
  await s.go('home'); check(/1 name badge to print/.test(await s.text()), 'Home: “1 name badge to print”');
  await s.go('people/p/p14'); await s.more(); await s.page.click('[data-act="people:badgeon"]'); await s.settle();
  await s.go('people/badges');
  check(await s.page.$$eval('.badge-prev .badge', b => b.map(x => x.textContent).join('|')) === 'GraceNewcombe|TimJacobs', 'People → Name badges: the badges waiting (first name, surname), one added from Tim’s page');
  // Printing: only the badge sheets, laid out like the church's Google Doc
  await s.page.evaluate(() => { window.print = () => { window.__printed = document.getElementById('print-only').innerHTML; }; });
  await s.page.click('[data-act="people:badgeprint"]'); await s.page.waitForFunction(() => window.__printed, null, { timeout: 4000 }).catch(() => {});
  check(await s.page.evaluate(() => /<b [^>]*>Grace<\/b><span [^>]*>Newcombe<\/span>/.test(window.__printed || '') && document.getElementById('print-only').classList.contains('badges')), 'Print: an A4 sheet with each badge (first name, then surname)');
  await s.page.evaluate(() => { const b = document.getElementById('print-only'); b.className = 'badges'; b.innerHTML = window.__printed; document.documentElement.classList.add('printing'); });
  await s.page.emulateMedia({ media: 'print' });
  const size = await s.page.evaluate(() => { const td = document.querySelector('#print-only .lab'), r = td.getBoundingClientRect(), cs = getComputedStyle(td), b = document.querySelector('#print-only .lab b');
    return { w: r.width / 96 * 25.4, h: r.height / 96 * 25.4, border: cs.borderTopWidth, first: getComputedStyle(b).fontSize, weight: getComputedStyle(b).fontWeight }; });
  check(Math.abs(size.w - 72.8) < 1.5 && Math.abs(size.h - 41) < 1.5 && Math.abs(parseFloat(size.border) - 4) < 0.5 && size.first === '46.6667px' && +size.weight >= 700,
    'badges as in the Google Doc: about 73 × 41 mm with 3 pt lines, first name bold 35 pt (' + size.w.toFixed(1) + ' × ' + size.h.toFixed(1) + ' mm)');
  await s.page.emulateMedia({ media: 'screen' }); await s.page.evaluate(() => { document.documentElement.classList.remove('printing'); document.getElementById('print-only').innerHTML = ''; });
  await s.page.click('[data-act="people:badgedone"]'); await s.settle(); docs = await s.docsNow();
  check(docs['details/' + gid].badgePrinted && docs['details/p14'].badgePrinted && /No name badges waiting/.test(await s.text()), 'Mark as printed: off the list, with the date printed kept');
  await s.go('people/p/' + gid); check(/Name badge printed on/.test(await s.text()), 'her page says when her badge was printed (and can make another)');
  await finish(s);

  console.log('Badge layout (label paper):');
  s = await session('linda.pillay@example.com', seedDocs()); await s.go('people/badges');
  await s.page.click('a[href="#/people/badges/layout"]'); await s.page.waitForSelector('#bl-preset');
  check((await s.page.$$('#bl-prev .lab')).length === 10, 'Badge layout: the church’s sheet of 10 to start with, drawn as a preview');
  await s.page.selectOption('#bl-preset', 'l7163'); await s.page.waitForTimeout(400);
  check(await s.page.inputValue('#bl-rows') === '7' && await s.page.inputValue('#bl-lines') === 'none' && (await s.page.$$('#bl-prev .lab')).length === 14, 'choosing Avery L7163 fills in its measurements: 14 labels, no lines');
  await s.page.fill('#bl-gapY', '5'); await s.page.dispatchEvent('#bl-gapY', 'change'); await s.page.waitForTimeout(400);
  check(await s.page.inputValue('#bl-preset') === 'custom' && /Too long for A4/.test(await s.page.textContent('#bl-err')), 'a gap between rows makes it my own – and too long for A4, so it says so');
  await s.page.fill('#bl-gapY', '0'); await s.page.fill('#bl-rows', '6'); await s.page.dispatchEvent('#bl-rows', 'change'); await s.page.waitForTimeout(400);
  check(await s.page.isHidden('#bl-err') && /12 badges to a sheet/.test(await s.page.textContent('#bl-count')), '6 rows: fits, 12 to a sheet');
  await s.page.evaluate(() => { window.__printed = ''; window.print = () => { window.__printed = document.getElementById('print-only').innerHTML; }; });
  await s.page.click('[data-act="people:layouttest"]'); await s.page.waitForFunction(() => window.__printed, null, { timeout: 4000 }).catch(() => {});
  check(await s.page.evaluate(() => (window.__printed.match(/class="lab"/g) || []).length === 12 && />12<\/b>/.test(window.__printed)), 'Print a test page: every label numbered and outlined');
  await s.page.click('[data-act="people:layoutsave"]'); await s.settle(); docs = await s.docsNow();
  const bl = docs['settings/church'].badgeLayout;
  check(bl && bl.preset === 'custom' && bl.rows === 6 && bl.w === 99.1 && bl.lines === 'none', 'Save: kept for the church');
  check(/Print them on label paper/.test(await s.text()), 'the Name badges page now speaks of label paper');
  await s.page.evaluate(() => ['p10', 'p11', 'p12', 'p13'].forEach(id => PeopleParts.setBadge(Store.get('people', id), '2026-11-10', '', 'test')));
  await s.settle(); await s.go('people/badges');
  await s.page.evaluate(() => { window.__printed = ''; window.print = () => { window.__printed = document.getElementById('print-only').innerHTML; }; });
  await s.page.click('[data-act="people:badgeprint"]'); await s.page.waitForSelector('#bp-start');
  check(/12 labels to a sheet/.test(await s.page.textContent('#modal')), 'printing on label paper: asks which label to start at');
  await s.page.fill('#bp-start', '4'); await s.page.click('[data-act="people:badgego"]'); await s.page.waitForFunction(() => window.__printed, null, { timeout: 4000 }).catch(() => {});
  check(await s.page.evaluate(() => (window.__printed.match(/class="lab"/g) || []).length === 4 && /left:106.25mm;top:53.25mm/.test(window.__printed) && !/top:15.15mm/.test(window.__printed)), 'start at label 4: the first row is skipped, the badges begin on the second');
  await finish(s);
  s = await session('pieter.vanwyk@example.com', seedDocs()); await s.go('people/badges');
  check(!(await s.page.$('a[href="#/people/badges/layout"]')), 'a Pastor prints badges but doesn’t change the layout');
  await finish(s);

  console.log('Name badges and invitations from Advanced search:');
  const seed2 = seedDocs(); seed2['people/p11'].appRole = 'none';   // Priya can't sign in yet
  s = await session('linda.pillay@example.com', seed2); await s.go('people/search'); await s.page.waitForSelector('#adv');
  await s.page.selectOption('.adv-field[data-i="0"]', 'category'); await s.page.selectOption('.adv-v[data-i="0"]', 'Attender');
  await s.page.click('[data-act="people:advrun"]'); await s.page.waitForSelector('[data-act="people:advbadges"]');
  check(/Add everyone found to name badges/.test(await s.page.textContent('[data-act="people:advbadges"]')) && /Invite everyone found to apply/.test(await s.page.textContent('[data-act="people:advinvite"]')), 'search results: “Add everyone found to name badges” and “Invite everyone found to apply”');
  await s.page.check('.adv-sel[value="p10"]'); await s.settle();
  check(/Add 1 ticked to name badges/.test(await s.page.textContent('[data-act="people:advbadges"]')), 'tick someone: the buttons are for those ticked');
  await s.page.uncheck('.adv-sel[value="p10"]'); await s.settle();
  await s.page.click('[data-act="people:advbadges"]'); await s.settle(); docs = await s.docsNow();
  check(['p10', 'p11', 'p12', 'p13'].every(id => docs['details/' + id] && docs['details/' + id].badgeWanted), 'the 4 found go on the list of name badges to print');
  await s.go('people'); check(/Name badges\s*4/.test(await s.page.textContent('a[href="#/people/badges"]')), '… shown beside Name badges under ☰ at the top of People, to print them all at the end');
  await s.go('people/search'); await s.page.waitForSelector('#adv');
  if (!(await s.page.$('[data-act="people:advinvite"]'))) await s.page.click('[data-act="people:advrun"]');
  await s.page.waitForSelector('[data-act="people:advinvite"]');
  await s.page.click('[data-act="people:advinvite"]'); await s.page.waitForSelector('#iv-body');
  t = await s.page.textContent('#modal');
  check(/2 people are left out/.test(t) && await s.page.isChecked('#iv-access') && /Give 1 person Basic access/.test(t), 'Invite: the 2 children are left out; Priya can be given Basic access to sign in');
  check(/#\/people\/apply/.test(await s.page.inputValue('#iv-body')), 'the email has the link to the form');
  await s.page.evaluate(() => { Emails.getMethod = () => 'gmail'; window.open = u => { window.__opened = u; }; });
  await s.page.click('[data-act="people:invitesend"]'); await s.settle(); docs = await s.docsNow();
  const opened = await s.page.evaluate(() => window.__opened || '');
  check(docs['people/p11'].appRole === 'member' && docs['details/p10'].partnerInvited && docs['details/p11'].partnerInvited, 'Email the invitation: Priya gets Basic access, and both are marked as invited');
  check(/bcc=jason\.naidoo%40example\.com%2Cpriya\.naidoo%40example\.com|bcc=jason\.naidoo@example\.com,priya\.naidoo@example\.com/.test(opened), 'one email, with both in Bcc');
  await s.go('people/p/p10'); await s.more(); check(/Invited to become a Church Partner on/.test(await s.text()) && await s.page.isVisible('[data-act="people:invite"]'), 'his page says when he was invited, and can invite him again');
  await s.go('people/applications'); await s.page.waitForSelector('#app-invite svg');
  check(await s.page.isVisible('#app-invite svg') && /#\/people\/apply/.test(await s.page.textContent('#app-invite')), 'Partnership applications: a QR code and the link for the welcome desk');
  await s.page.evaluate(() => { window.__printed = ''; window.print = () => { window.__printed = document.getElementById('print-only').innerHTML; }; });
  await s.page.click('[data-act="people:invitposter"]'); await s.page.waitForFunction(() => window.__printed, null, { timeout: 4000 }).catch(() => {});
  check(await s.page.evaluate(() => /class="sheet poster"/.test(window.__printed) && /<svg/.test(window.__printed)), 'Print a poster: an A4 poster with the QR code');
  await s.page.evaluate(() => { window.__printed = ''; });
  await s.page.click('[data-act="people:invitepaper"]'); await s.page.waitForFunction(() => window.__printed, null, { timeout: 4000 }).catch(() => {});
  check(await s.page.evaluate(() => /paper-form/.test(window.__printed) && /How did you come to faith/.test(window.__printed)), 'Print a paper form: the same questions, with lines to write on');
  await finish(s);

  console.log('Ticking people on the People list:');
  const chooseSeveral = async () => { await s.page.click('main .page-head details.menu > summary'); await s.page.click('main [data-act="people:choosemany"]'); };
  s = await session('linda.pillay@example.com', seedDocs()); await s.go('people');
  check(!(await s.page.$('.pp-sel')) && !(await s.page.$('#pp-selall')) && !(await s.page.$('#pp-pickbar')), 'People list: no tick boxes until they are asked for');
  await chooseSeveral();
  check(await s.page.isVisible('.pp-sel[value="p01"]') && await s.page.isVisible('#pp-selall') && await s.page.isHidden('#pp-pickbar'), '☰ → Choose several: a tick box by everyone (and one to tick everyone shown), with no bar until someone is ticked');
  await s.page.click('a.pp-link[href="#/people/p/p14"]'); await s.page.waitForTimeout(300);
  check(/#\/people\/p\/p14/.test(s.page.url()), '… the rest of the row still opens the person');
  await s.go('people');
  await s.page.fill('#pp-q', 'Naidoo'); await s.page.waitForTimeout(600);
  await s.page.check('.pp-sel[value="p10"]');
  await s.page.fill('#pp-q', 'Jacobs'); await s.page.waitForTimeout(600);
  await s.page.check('.pp-sel[value="p14"]');
  check(/2 people selected/.test(await s.page.textContent('#pp-pickn')), 'ticks stay from one search to the next (2 selected)');
  await s.page.click('[data-act="people:pickinvite"]'); await s.page.waitForSelector('#iv-body');
  check(/1 person is left out/.test(await s.page.textContent('#modal')), 'Invite to apply: Tim (already a Church Partner) is left out');
  await s.page.click('[data-act="hub:close"]').catch(() => s.page.keyboard.press('Escape')); await s.page.waitForTimeout(200);
  await s.page.click('[data-act="people:pickchange"]'); await s.page.waitForSelector('.bk-f[data-i="0"]');
  check(/Change 2 people/.test(await s.page.textContent('#modal')), 'Change selected…: for the 2 ticked');
  await s.page.keyboard.press('Escape'); await s.page.waitForTimeout(200);
  await s.page.click('[data-act="people:pickbadges"]'); await s.settle(); docs = await s.docsNow();
  check(docs['details/p10'].badgeWanted && docs['details/p14'].badgeWanted && /2 added to the name badges to print/.test(await s.page.textContent('#toast')) && await s.page.isHidden('#pp-pickbar'), 'Add to name badges: both go on the list to print, and the ticks are cleared');
  await s.page.fill('#pp-q', ''); await s.page.waitForTimeout(600);
  await s.page.check('#pp-selall');
  const everyone = parseInt(await s.page.textContent('#pp-count'), 10);
  check(new RegExp('^' + everyone + ' people selected').test(await s.page.textContent('#pp-pickn')) && (await s.page.$$('.pp-sel:checked')).length === (await s.page.$$('.pp-sel')).length, 'Tick everyone shown ticks everyone found (' + everyone + '), also those below Show more');
  await s.page.click('[data-act="people:choosedone"]');
  check(!(await s.page.$('.pp-sel')) && !(await s.page.$('#pp-pickbar')), 'Done: the boxes and the bar go');
  await chooseSeveral();
  check((await s.page.$$('.pp-sel:checked')).length === 0, '… and choosing again starts with nothing ticked');
  await finish(s);
  const rSeed = seedDocs(); rSeed['settings/church'].seniorPastorId = 'p03';
  s = await session('pieter.vanwyk@example.com', rSeed); await s.go('people'); await chooseSeveral();
  check(await s.page.isVisible('.pp-sel[value="p01"]'), 'the Senior Pastor (Rector) has the tick boxes too');
  await s.page.check('.pp-sel[value="p10"]');
  check(await s.page.isVisible('[data-act="people:pickbadges"]') && !(await s.page.$('[data-act="people:pickchange"]')), '… for badges and invitations (changing many at once stays with Administrators)');
  await finish(s);
  s = await session('thandi.mokoena@example.com', seedDocs()); await s.go('people');
  check(!(await s.page.$('.pp-sel')) && !(await s.page.$('[data-act="people:choosemany"]')), 'another Pastor doesn’t get the tick boxes, or Choose several');
  await finish(s);

  console.log('Membership renewal:');
  const clone = o => JSON.parse(JSON.stringify(o));
  const rows = (d, c) => Object.keys(d).filter(k => k.startsWith(c + '/')).map(k => d[k]);
  const renewals = d => rows(d, 'consents').filter(c => c.purpose === 'Membership renewal');
  const counts = async () => (await s.page.textContent('#rn-tabs')).replace(/\s+/g, ' ');
  const fits = () => s.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  const stubPrint = () => s.page.evaluate(() => { window.__printed = ''; window.print = () => { window.__printed = document.getElementById('print-only').innerHTML; }; });
  // In January, nothing sent yet: an Administrator's To do line, the button at the top of People, and the page
  s = await session('linda.pillay@example.com', seedDocs(), { date: '2027-01-12T10:00:00' }); await s.go('home');
  check(/Send the membership renewal reminder/.test(await s.text()), 'January: Administrators have “Send the membership renewal reminder” to do');
  await s.go('people'); await s.page.click('main .page-head details.menu summary'); check(await s.page.isVisible('a[href="#/people/renewal"]'), 'People → ☰: Membership renewal');
  await s.page.click('a[href="#/people/renewal"]'); await s.page.waitForSelector('[data-act="people:rnsend"]');
  const n = await s.page.evaluate(() => Msg.recipients('partners', '', { people: Store.list('people') }).filter(id => Store.get('people', id).familyRole !== 'child').length);
  check(n > 3 && /No reminder for 2027 has been sent yet/.test(await s.text()), 'nothing sent yet: the page says so, with “Send the reminder”');
  await s.page.click('[data-act="people:rnsend"]'); await s.page.waitForSelector('[data-act="people:rngosend"]');
  let t2 = await s.page.textContent('#modal');
  check(new RegExp('goes as a Message to ' + n + ' Church Partners').test(t2), 'the window says who gets it');
  const byMail = await s.page.evaluate(() => Store.mailWho({ kind: 'partners', id: '' }, { purpose: 'Email' }).to.reduce((sum, x) => sum + 1 + (x.also || []).length, 0));
  await s.page.waitForSelector('#rn-email:not([hidden])', { timeout: 4000 }).catch(() => {});
  check(byMail > 0 && new RegExp('and by email to ' + byMail + ' who agreed').test(await s.page.innerText('#modal')) && await s.page.isChecked('#rn-mail'), '… and, now that group email is on, offers it by email too, to those the Store says (' + byMail + ')');
  await s.page.click('[data-act="people:rngosend"]'); await s.settle(); docs = await s.docsNow();
  const set = docs['settings/church'].renewal, msg = docs['messages/renewal_2027'];
  check(set && set.year === 2027 && set.sentAt === '2027-01-12' && !!set.by, 'Send: the year, the date and who sent it are kept');
  check(!!msg && msg.kind === 'partners' && msg.to.length === n && /My details are right – renew/.test(msg.body) && !/\{(year|church|firstName)\}/.test(msg.title + msg.body) && /2027/.test(msg.title + msg.body), '… and the renewal letter is one Message to the Church Partners');
  check(/Reminder for 2027 sent on/.test(await s.text()) && !(await s.page.$('[data-act="people:rnsend"]')) && await s.page.isVisible('[data-act="people:rnremind"]'), 'the page now offers to remind those who have not');
  await s.go('home'); check(!/Send the membership renewal reminder/.test(await s.text()), 'the To do line is gone');
  check((await s.denied()).length === 0, 'nothing refused by the security rules');
  const sent = clone(await s.docsNow());
  await s.close();

  // A member who is a Church Partner renews from their own page
  s = await session('tim.jacobs@example.com', clone(sent), { date: '2027-01-14T10:00:00' }); await s.page.setViewportSize({ width: 390, height: 844 });
  await s.go('me'); await s.page.waitForSelector('#me-renew', { timeout: 5000 }).catch(() => {});
  t2 = (await s.page.textContent('#me-renew').catch(() => '')) || '';
  check(/Renew your membership for 2027/.test(t2) && await s.page.isVisible('#me-renew a[href="#/people/p/p14"]'), 'a Church Partner’s Me page: “Renew your membership for 2027”, with a link to My details');
  const cardFits = async () => await fits() && await s.page.evaluate(() => { const b = document.querySelector('#me-renew').getBoundingClientRect(); return [...document.querySelectorAll('#me-renew *')].every(e => e.getBoundingClientRect().right <= b.right + 1); });
  const wider = await s.page.addStyleTag({ content: '/* none yet */' });   // other computers' letters are wider than these: the card must hold with those too
  for (const lang of ['en', 'af', 'zu', 'xh', 'st']) {
    await s.page.evaluate(l => { I18n.set(l); }, lang); await s.go('home'); await s.go('me'); await s.page.waitForSelector('#me-renew');
    check(await cardFits(), 'the card fits a phone (390px, ' + lang + ')');
    await wider.evaluate(e => { e.textContent = 'body * { letter-spacing: .07em !important }'; });
    check(await cardFits(), '… and with room to spare for wider letters (' + lang + ')');
    await wider.evaluate(e => { e.textContent = ''; });
  }
  await s.page.evaluate(() => { I18n.set('en'); }); await s.go('home'); await s.go('me'); await s.page.waitForSelector('#me-renew');
  await s.page.click('[data-act="people:rnyes"]'); await s.settle(); docs = await s.docsNow();
  const mine = renewals(docs);
  check(mine.length === 1 && mine[0].personId === 'p14' && mine[0].given === true && mine[0].date === '2027-01-14' && mine[0].method === 'Changed in the app', 'one button: a renewal line in the consent register, in their own name');
  check(/Renewed on .*2027\. Thank you\./.test(await s.text()) && !(await s.page.$('[data-act="people:rnyes"]')), '… and the card says “Renewed on …. Thank you.”');
  check((await s.denied()).length === 0, 'the security rules let a member record their own renewal');
  const renewed = clone(docs);
  await s.close();

  // An attender and a child see no card
  s = await session('jason.naidoo@example.com', clone(sent), { date: '2027-01-14T10:00:00' }); await s.go('me'); await s.page.waitForTimeout(400);
  check(!(await s.page.$('#me-renew')) && !/Renew your membership/.test(await s.text()), 'an Attender sees no renewal card');
  await s.go('people/renewal'); check(/This is for Administrators and Pastors/.test(await s.text()), '… and the office’s page is not for them');
  await s.close();
  const kid = clone(sent); kid['people/p16'].category = 'Church Partner'; kid['roles/liam.jacobs@example.com'] = { role: 'member', personId: 'p16' };
  s = await session('liam.jacobs@example.com', kid, { date: '2027-01-14T10:00:00' }); await s.go('me'); await s.page.waitForTimeout(400);
  check(await s.page.evaluate(() => Hub.user() && Hub.user().id === 'p16') && !(await s.page.$('#me-renew')), 'a child sees no renewal card, whatever their record says');
  await s.close();

  // The office: counts, the date on the person, Remind, Mark as renewed, letters; in three languages at phone width
  s = await session('linda.pillay@example.com', clone(renewed), { date: '2027-01-15T10:00:00' }); await s.go('people/renewal'); await s.page.waitForSelector('#rn-tabs');
  await s.page.waitForTimeout(300); await s.settle(); docs = await s.docsNow();
  check((await counts()).includes('Renewed 1') && (await counts()).includes('Not yet ' + (n - 1)), 'the office’s counts: Renewed 1, Not yet ' + (n - 1));
  check(docs['details/p14'].partnerUpdated === '2027-01-14' && rows(docs, 'audit').filter(a => /Copied membership renewal dates to "Partnership last updated": 1$/.test(a.action)).length === 1,
    'opening the page copies the date to “Partnership last updated”, with one line in the audit log');
  await s.page.click('#rn-tabs [data-tab="yes"]'); await s.page.waitForSelector('#rn-list');
  check(/Tim Jacobs/.test(await s.page.textContent('#rn-list')), 'Renewed: the names');
  await s.page.click('#rn-tabs [data-tab="no"]');
  await s.page.click('[data-act="people:rnremind"]'); await s.page.waitForSelector('[data-act="people:rngoremind"]');
  check(new RegExp((n - 1) + ' Church Partners who have not renewed').test(await s.page.textContent('#modal')), 'Remind those who have not: says how many');
  await s.page.click('[data-act="people:rngoremind"]'); await s.settle(); docs = await s.docsNow();
  const again = rows(docs, 'messages').filter(m => m.kind === 'partners' && /2027/.test(m.title));
  const reminder = again.filter(m => m.to.length === n - 1)[0];
  check(again.length === 2 && !!reminder && reminder.to.indexOf('p14') < 0, '… the letter goes again, and not to someone who has renewed');
  await s.go('people/renewal'); await s.page.waitForSelector('#rn-list');
  const mark = '#rn-list [data-act="people:rnmark"]', who = await s.page.getAttribute(mark, 'data-id');
  await s.page.click(mark); await s.page.click(mark + '[data-id="' + who + '"]'); await s.settle(); await s.page.waitForTimeout(400); await s.settle(); docs = await s.docsNow();
  const told2 = renewals(docs).filter(c => c.personId === who);
  check(told2.length === 1 && told2[0].method === 'Told the church office' && told2[0].date === '2027-01-15' && (await counts()).includes('Renewed 2'), 'Mark as renewed: the same record, “Told the church office”');
  check(docs['details/' + who].partnerUpdated === '2027-01-15', '… and the date reaches their record');
  await stubPrint();
  await s.page.click('[data-act="hub:menu"]').catch(() => {});
  await s.page.click('[data-act="people:rnprint"]'); await s.page.waitForFunction(() => window.__printed, null, { timeout: 4000 }).catch(() => {});
  check(await s.page.evaluate(() => (window.__printed.match(/class="rn-letter/g) || []).length > 0 && /tell the church office/.test(window.__printed) && !/\{(year|church|firstName)\}/.test(window.__printed)), 'Print letters: one for each Church Partner who doesn’t sign in');
  await s.go('people/p/p14'); check(/Renewed .*2027/.test(await s.text()), 'their page says “Renewed …” beside Church Partner');
  await s.go('people/search'); await s.page.waitForSelector('#adv');
  await s.page.selectOption('.adv-field[data-i="0"]', 'partnerUpdated'); await s.page.selectOption('.adv-op[data-i="0"]', 'after'); await s.page.fill('.adv-v[data-i="0"]', '2027-01-01');
  await s.page.click('[data-act="people:advrun"]'); await s.page.waitForSelector('.adv-sel', { timeout: 5000 }).catch(() => {});
  check(await s.page.$$eval('.adv-sel', (x, w) => x.map(e => e.value).sort().join() === ['p14', w].sort().join(), who), 'Advanced search finds both by “Partnership last updated”');
  await s.page.setViewportSize({ width: 390, height: 844 });
  for (const lang of ['en', 'af', 'zu', 'xh', 'st']) {
    await s.page.evaluate(l => { I18n.set(l); }, lang); await s.go('home'); await s.go('people/renewal'); await s.page.waitForSelector('#rn-tabs');
    check(await fits() && await s.page.$$eval('#rn-list .item .grow', x => x.length > 0 && x.every(e => e.getBoundingClientRect().width >= 150)), 'the office’s page fits a phone, with room for the names (390px, ' + lang + ')');
  }
  await s.page.evaluate(() => { I18n.set('en'); });
  check((await s.denied()).length === 0, 'nothing refused by the security rules');
  const year1 = clone(await s.docsNow());
  await s.close();

  // A Pastor without the “change settings” tick sees the page but doesn't send
  s = await session('pieter.vanwyk@example.com', seedDocs(), { date: '2027-01-12T10:00:00' }); await s.go('people/renewal'); await s.page.waitForTimeout(400);
  const maySend = await s.page.evaluate(() => Hub.can('settings.manage'));
  check(maySend === !!(await s.page.$('[data-act="people:rnsend"]')) && (maySend || /An Administrator sends the reminder/.test(await s.text())), 'a Pastor: Send only with the settings tick');
  await s.close();

  // The letter by email, with stand-ins for the Store's two calls
  s = await session('linda.pillay@example.com', seedDocs(), { date: '2027-01-12T10:00:00' }); await s.go('people/renewal'); await s.page.waitForSelector('[data-act="people:rnsend"]');
  await s.page.evaluate(() => { Store.mailWho = () => Promise.resolve({ to: [1, 2, 3] }); Store.mailQueue = (send, ids) => { window.__mail = { send, ids }; return Promise.resolve(); }; });
  await s.page.click('[data-act="people:rnsend"]'); await s.page.waitForSelector('#rn-email:not([hidden])', { timeout: 4000 }).catch(() => {});
  check(/and by email to 3 who agreed/.test(await s.page.innerText('#modal')), 'with group email: “and by email to 3 who agreed”, ticked');
  await s.page.click('[data-act="people:rngosend"]'); await s.settle();
  check(await s.page.evaluate(() => !!window.__mail && window.__mail.send.kind === 'renewal' && window.__mail.send.group.kind === 'partners' && /\{firstName\}/.test(window.__mail.send.text)), '… and the letter is queued, to be named for each person');
  await s.close();

  // The email is refused: told in words, never "Reminder sent"; the Message went, and nobody waits for an email that never came
  const refusing = async (code, message) => {
    const d = seedDocs(); d['people/p14'].appRole = 'none'; delete d['people/p14'].appFirstSeen;   // a Church Partner who agreed to email and doesn't sign in
    Object.keys(d).filter(k => k.startsWith('consents/') && d[k].personId === 'p14' && d[k].purpose === 'Email').forEach(k => delete d[k]);
    d['consents/cmade'] = { personId: 'p14', purpose: 'Email', given: true, date: '2026-01-01', method: 'form' };
    d['people/p02'].partnerSince = '2027-01-12'; d['people/p02'].category = 'Church Partner';   // accepted the same day: not asked to renew
    s = await session('linda.pillay@example.com', d, { date: '2027-01-12T10:00:00' }); await s.go('people/renewal'); await s.page.waitForSelector('[data-act="people:rnsend"]');
    await s.page.evaluate(([code, message]) => {
      window.__asked = []; window.__toasts = [];
      new MutationObserver(() => window.__toasts.push(document.getElementById('toast').textContent)).observe(document.getElementById('toast'), { childList: true, subtree: true, characterData: true });
      Store.mailWho = (g, o) => { window.__who = g; return { to: [{ i: 'p14' }, { i: 'p03', also: ['p04'] }] }; };
      Store.mailQueue = (send, ids) => { window.__asked.push(ids); return window.__yes ? Promise.resolve({ id: 'x', n: 1 }) : Promise.reject(Object.assign(new Error(message), { code })); };
    }, [code, message]);
    await s.page.click('[data-act="people:rnsend"]'); await s.page.waitForSelector('#rn-email:not([hidden])', { timeout: 4000 }).catch(() => {});
    check(/and by email to 3 who agreed/.test(await s.page.innerText('#modal')), 'two people who share an address count as two');
    await s.page.click('[data-act="people:rngosend"]'); await s.page.waitForFunction(() => window.__asked.length); await s.page.waitForTimeout(500); await s.settle();
    return { toasts: await s.page.evaluate(() => window.__toasts.join(' | ')), text: await s.page.innerText('body') };
  };
  const toPrint = () => s.page.evaluate(() => { window.__printed = ''; const was = PeopleParts.printOnly; PeopleParts.printOnly = h => { window.__printed = h; }; PeopleParts.actions.rnprint(); PeopleParts.printOnly = was; return /Tim Jacobs/.test(window.__printed); });
  let no = await refusing('failed', 'This email wasn’t sent. Please try again.');
  check(!/Reminder sent/.test(no.toasts) && /This email wasn’t sent/.test(no.text), 'the email is refused: said in words, and no “Reminder sent” ' + no.toasts);
  docs = await s.docsNow();
  check(!!docs['messages/renewal_2027'] && docs['settings/church'].renewal.year === 2027 && !docs['settings/church'].renewal.mailed && /The Message was sent/.test(no.text), '… the Message did go, and the window says so');
  check(await s.page.evaluate(() => !window.__asked[0].includes('p02') && window.__asked[0].includes('p14')), 'the email goes to those the Message asks, not to someone accepted today');
  check(await toPrint(), '… and Print letters still has whoever agreed to email and doesn’t sign in');
  await s.page.evaluate(() => { window.__yes = true; });
  await s.page.click('[data-act="people:rnmailagain"]', { timeout: 4000 }).catch(() => {}); await s.page.waitForTimeout(500); await s.settle(); docs = await s.docsNow();
  check(await s.page.evaluate(() => window.__asked.length === 2 && /Reminder sent/.test(window.__toasts.join())) && docs['settings/church'].renewal.mailed === true && rows(docs, 'messages').filter(m => m.kind === 'partners' && /2027/.test(m.title)).length === 1, 'Try again sends the email only, and then it says “Reminder sent”');
  check(!(await toPrint()), '… and those it went to need no printed letter');
  await s.close();
  no = await refusing('unsure', 'We can’t tell if this email is on its way. Look under Sent before you send it again.');
  check(!/Reminder sent/.test(no.toasts) && /We can’t tell if this email is on its way/.test(no.text) && !!(await s.page.$('#modal a[href="#/people/mail/sent"]')) && !(await s.page.$('[data-act="people:rnmailagain"]')), 'when nobody can tell if it went: Look under Sent, and no Try again');
  await s.close();

  // The next January asks again
  s = await session('linda.pillay@example.com', clone(year1), { date: '2028-01-10T10:00:00' }); await s.go('home');
  check(/Send the membership renewal reminder/.test(await s.text()), 'the next January: the To do line is back');
  await s.go('people/renewal'); await s.page.waitForSelector('[data-act="people:rnsend"]', { timeout: 5000 }).catch(() => {});
  check(!!(await s.page.$('[data-act="people:rnsend"]')), '… and Send the reminder');
  await s.page.click('[data-act="people:rnsend"]'); await s.page.click('[data-act="people:rngosend"]'); await s.settle(); docs = await s.docsNow();
  check(docs['settings/church'].renewal.year === 2028 && !!docs['messages/renewal_2028'] && (await counts()).includes('Renewed 0'), 'sent for 2028: nobody has renewed yet');
  const year2 = clone(docs);
  await s.close();
  s = await session('tim.jacobs@example.com', year2, { date: '2028-01-11T10:00:00' }); await s.go('me'); await s.page.waitForSelector('#me-renew', { timeout: 5000 }).catch(() => {});
  check(/Renew your membership for 2028/.test((await s.page.textContent('#me-renew').catch(() => '')) || ''), '… and a Church Partner who renewed last year is asked again');
  await finish(s);
};
