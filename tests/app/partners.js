/* Church & Trellis – browser test, part: applying to become a Church Partner, and name badges (js/people/apply.js).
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
  await s.go('people/p/p14'); await s.page.click('[data-act="people:badgeon"]'); await s.settle();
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
  await s.go('people'); check(/Name badges\s*4/.test(await s.page.textContent('a[href="#/people/badges"]')), '… shown on the Name badges button at the top of People, to print them all at the end');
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
  await s.go('people/p/p10'); check(/Invited to become a Church Partner on/.test(await s.text()) && await s.page.isVisible('[data-act="people:invite"]'), 'his page says when he was invited, and can invite him again');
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
  s = await session('linda.pillay@example.com', seedDocs()); await s.go('people');
  check(await s.page.isVisible('.pp-sel[value="p01"]') && await s.page.isVisible('#pp-selall') && await s.page.isHidden('#pp-pickbar'), 'People list: a tick box by everyone (and one to tick everyone shown), with no bar until someone is ticked');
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
  check(new RegExp((await s.page.$$('.pp-sel')).length + ' people selected').test(await s.page.textContent('#pp-pickn')), 'Tick everyone shown');
  await finish(s);
  const rSeed = seedDocs(); rSeed['settings/church'].seniorPastorId = 'p03';
  s = await session('pieter.vanwyk@example.com', rSeed); await s.go('people');
  check(await s.page.isVisible('.pp-sel[value="p01"]'), 'the Senior Pastor (Rector) has the tick boxes too');
  await s.page.check('.pp-sel[value="p10"]');
  check(await s.page.isVisible('[data-act="people:pickbadges"]') && !(await s.page.$('[data-act="people:pickchange"]')), '… for badges and invitations (changing many at once stays with Administrators)');
  await finish(s);
  s = await session('thandi.mokoena@example.com', seedDocs()); await s.go('people');
  check(!(await s.page.$('.pp-sel')), 'another Pastor doesn’t get the tick boxes');
  await finish(s);
};
