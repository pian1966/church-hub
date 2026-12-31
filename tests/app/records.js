/* Church & Trellis – browser test, part: Leadership (Council, elders, leaders), the Archive (church records) and the Library.
 * One part of tests/app.test.js, which starts the browser and runs every part in turn: node tests/app.test.js */
'use strict';
module.exports = async function (ctx) {
  // Some actions sit in a "More ▾" or row "⋯" menu, and the search fields in a folded panel: open it first, as a person would
  const reveal = (s, sel) => s.page.evaluate(sel => { let el = null; try { el = document.querySelector(sel); } catch (e) { return; } let d = el && el.closest('details'); while (d) { d.open = true; d = d.parentElement && d.parentElement.closest('details'); } }, sel);
  const here = (s, sel) => s.page.evaluate(q => { try { return !!document.querySelector(q); } catch (e) { return false; } }, sel);
  const click = async (s, sel, o) => {
    for (let i = 0; i < 3; i++) {   // a background refresh can redraw the page between opening a menu and clicking in it
      await reveal(s, sel);
      const was = await here(s, sel);
      try { return await s.page.click(sel, Object.assign({ timeout: i < 2 ? 2500 : 30000 }, o || {})); } catch (e) {
        if (i === 2) throw e;
        // On a slow machine an attempt can land its click and still run out of time. If the button was there and has gone (a Save closing its
        // dialog), the click worked: waiting 30 seconds for it to come back is what made this part fail now and then. The checks after it still run.
        if (was && !(await here(s, sel))) return;
      }
    }
  };
  const fill = async (s, sel, v) => { await reveal(s, sel); return s.page.fill(sel, v); };
  const select = async (s, sel, v) => { await reveal(s, sel); return s.page.selectOption(sel, v); };
  // Care Groups, Midweek Groups and Leadership sit under one Groups entry in the menu, as its tabs
  const inGroups = async (x, id) => !!(await x.page.$('nav a[href="#/groups"]')) && await x.page.evaluate(i => Hub.groupMods().some(m => m.id === i), id);
  const { check, finish, seedDocs, session, PNG } = ctx;
  let docs, s, t, key;
  const find = (d, coll, fn) => Object.keys(d).find(k => new RegExp('^' + coll + '/[^/]+$').test(k) && fn(d[k]));
  const b64 = PNG.buffer.toString('base64');
  // The Archive shows a summary before saving (and asks about a date that looks wrong): carry on past it, as a person would
  const save = async (s) => { await click(s, '[data-act="archive:save"]'); if (await s.page.$('#ar-check:not([hidden])')) await click(s, '#ar-foot [data-act="archive:save"][data-sure]'); };
  const goTo = (s, id) => s.page.evaluate(id => ArchiveUI.show(id), id);
  const on = seed => { seed['settings/church'].modules = Object.assign({}, seed['settings/church'].modules, { leaders: true, archive: true, library: true }); return seed; };
  const deniedPreview = async (x, id) => {
    const code = await x.page.evaluate(async fileId => {
      try { await Store.loadArchivePreview(fileId, 1); return ''; }
      catch (e) { return e.code || ''; }
    }, id);
    return code === 'permission-denied';
  };

  console.log('Leadership (Administrator):');
  s = await session('linda.pillay@example.com', seedDocs()); await s.go('home');
  check(!(await inGroups(s, 'leaders')) && !(await s.page.$('nav a[href="#/archive"]')) && !(await s.page.$('nav a[href="#/library"]')), 'Leadership and the Library are off until an Administrator switches them on');
  await s.go('settings/apps');
  for (const m of ['leaders', 'library']) { await s.page.check('.st-mod[value="' + m + '"]'); await s.settle(); }
  docs = await s.docsNow();
  check(['leaders', 'archive', 'library'].every(m => docs['settings/church'].modules[m] === true) && !!(await inGroups(s, 'leaders')) && !(await s.page.$('nav a[href="#/archive"]')) && !!(await s.page.$('nav a[href="#/library"]')), 'switched on under Settings → Apps: Library includes Archives without a separate menu entry');
  await s.page.evaluate(() => { const modules = Object.assign({}, Store.settings().modules, { archive: true, library: false }); Store.setSettings({ modules: modules }, 'Test older Archive setting'); });
  await s.settle(); await s.go('library/all'); t = await s.text();
  check(!!(await s.page.$('[data-act="library:section"][data-section="library"]')) && !!(await s.page.$('[data-act="library:section"][data-section="archives"]')) && t.includes('The church’s library'), 'older Archive-only settings still show the Library and Archives tabs together');
  await s.page.evaluate(() => { const modules = Object.assign({}, Store.settings().modules, { archive: true, library: true }); Store.setSettings({ modules: modules }, 'Restore combined Library setting'); });
  await s.settle();
  await s.go('leaders'); await fill(s, '#lb-new', 'Church Council'); await click(s, '[data-act="leaders:addgroup"]'); await s.settle();
  docs = await s.docsNow(); key = find(docs, 'leaderBodies', d => d.name === 'Church Council'); const lb = key ? key.split('/')[1] : '';
  check(!!key && docs[key].open === true && docs[key].memberIds.length === 0, 'a leadership group is added, seen by everyone until that is changed');
  const add = async (who, role, title, port) => {
    await fill(s, '.cg-q[data-for="lb-' + lb + '"]', who); await s.page.waitForTimeout(400); await click(s, '.cg-hits .cg-pick'); await s.page.waitForSelector('#lb-role');
    await fill(s, '#lb-role', role); await fill(s, '#lb-title', title); await fill(s, '#lb-port', port); await click(s, '[data-act="leaders:saveseat"]'); await s.settle();
  };
  await add('tim jac', 'Chair', 'Churchwarden', 'Finance, Buildings'); await add('clare', 'Secretary', '', '');
  docs = await s.docsNow(); t = await s.text();
  check(docs[key].memberIds.join() === 'p14,p15' && docs[key].seats.p14.role === 'Chair' && docs[key].seats.p14.title === 'Churchwarden' && docs[key].seats.p14.portfolios.join() === 'Finance,Buildings' && docs[key].names.p15 === 'Clare Jacobs',
    'people are added with a role, a title and portfolios');
  check(/Tim Jacobs\s*Chair[\s\S]*Churchwarden · Finance · Buildings[\s\S]*Clare Jacobs\s*Secretary/.test(t), 'the group lists them, office-bearers first');
  await click(s, '[data-act="leaders:group"][data-id="' + lb + '"]'); await s.page.uncheck('#lb-open'); await click(s, '[data-act="leaders:savegroup"]'); await s.settle();
  await click(s, '[data-act="leaders:ending"][data-g="' + lb + '"][data-id="p15"]'); await fill(s, '#lb-end', '2026-10-31'); await click(s, '[data-act="leaders:end"][data-keep="1"]'); await s.settle();
  docs = await s.docsNow(); t = await s.text();
  check(docs[key].open === false && docs[key].memberIds.join() === 'p14' && docs[key].past.length === 1 && docs[key].past[0].name === 'Clare Jacobs' && docs[key].past[0].role === 'Secretary' && docs[key].past[0].to === '2026-10-31' && t.includes('Members only') && t.includes('Served before (1)'),
    'a group can be for its members only; someone whose time has ended moves to “Served before”');

  console.log('Staff and custom groups (Administrator):');
  await s.go('staffgroup'); t = await s.text();
  check(t.includes('Staff') && t.includes('Group settings') && (await s.page.$$eval('main .list .item', rows => rows.length)) >= 1,
    'the Staff Group tab lists staff from People for the Administrator');
  await s.go('groups');
  await click(s, '[data-act="customgroups:create"]'); await fill(s, '#cg-name', 'Church Council helpers');
  await fill(s, '.cg-q[data-for="cg-members"]', 'tim jac'); await s.page.waitForTimeout(400); await click(s, '.cg-hits[data-for="cg-members"] .cg-pick[data-id="p14"]');
  await select(s, '#cg-visibility', 'members'); await click(s, '[data-act="customgroups:save"]'); await s.settle();
  await click(s, '[data-act="customgroups:create"]'); await fill(s, '#cg-name', 'Worship Team'); await fill(s, '#cg-description', 'Music and singing');
  await select(s, '#cg-visibility', 'church'); await click(s, '[data-act="customgroups:save"]'); await s.settle();
  docs = await s.docsNow();
  const privateGroup = find(docs, 'customGroups', g => g.name === 'Church Council helpers'), churchGroup = find(docs, 'customGroups', g => g.name === 'Worship Team');
  const privateId = privateGroup ? privateGroup.split('/')[1] : '', churchId = churchGroup ? churchGroup.split('/')[1] : '';
  check(!!privateGroup && docs[privateGroup].memberIds.join() === 'p14' && docs[privateGroup].visibility === 'members' &&
    !!churchGroup && docs[churchGroup].description === 'Music and singing' && docs[churchGroup].visibility === 'church',
    'the Administrator can create groups, add members, descriptions and choose who can see them');
  await s.close();
  s = await session('tim.jacobs@example.com', docs); await s.go('groups'); t = await s.text();
  check(t.includes('Church Council helpers') && t.includes('Worship Team'), 'a group member sees their private group and everyone can see a church-visible group');
  await s.close();
  s = await session('jason.naidoo@example.com', docs); await s.go('groups'); t = await s.text();
  check(!t.includes('Church Council helpers') && t.includes('Worship Team'), 'a person outside a private group cannot see its name or membership');
  await s.close();
  s = await session('linda.pillay@example.com', docs); await s.go('groups');
  await click(s, '[data-act="customgroups:edit"][data-id="' + privateId + '"]'); await fill(s, '#cg-description', 'Council meeting support');
  await click(s, '[data-act="customgroups:save"]'); await s.settle(); docs = await s.docsNow();
  check(docs[privateGroup].description === 'Council meeting support', 'the Administrator can edit a custom group');
  await click(s, '[data-act="customgroups:delete"][data-id="' + churchId + '"]');
  await click(s, '[data-act="customgroups:delete"][data-id="' + churchId + '"]'); await s.settle(); docs = await s.docsNow();
  check(!docs[churchGroup], 'the Administrator can delete a custom group');

  console.log('Archive (Administrator):');
  await s.go('archive'); t = await s.text();
  check(t.includes('No records yet.'), 'the Archive starts empty');
  await click(s, '[data-act="archive:add"]'); await s.page.waitForSelector('#ar-title');
  check((await s.page.inputValue('#ar-cat')) === 'minutes' && (await s.page.inputValue('#ar-access')) === 'body' && (await s.page.inputValue('#ar-body')) === lb && await s.page.isHidden('#ar-about-wrap'), 'a new record starts in Council meetings, for the Council to see');
  await click(s, '[data-act="archive:save"]');
  check(!(await s.page.isHidden('#ar-err')) && !!(await s.page.$('#ar-title')), 'a record needs a title');
  await fill(s, '#ar-title', 'Council minutes – October'); await fill(s, '#ar-date', '2026-10-13'); await click(s, '[data-act="archive:save"]');
  check(!(await s.page.isHidden('#ar-err')) && !!(await s.page.$('#ar-title')), '… and a file or a link');
  check((await s.page.textContent('#ar-where')).includes('Council meetings › 2026 › October'), 'while typing, the form says which folder the date files it in');
  await s.page.setInputFiles('#ar-file', PNG); await click(s, '[data-act="archive:save"]');
  t = await s.page.textContent('#ar-check');
  check(await s.page.isVisible('#ar-check') && await s.page.isHidden('#ar-form') && t.includes('Here’s what Church & Trellis is about to do') && t.includes('File “Council minutes – October” in Council meetings › 2026 › October.') &&
    t.includes('It is the first document for October 2026') && t.includes('Who can see it: Church Council.') && t.includes('face.png') && !t.includes('Please check the date') && !(await s.docsNow())[find(await s.docsNow(), 'archive', d => d.cat === 'minutes') || 'x'],
    'before saving, Church & Trellis says what it is about to do, and nothing is saved yet');
  await click(s, '[data-act="archive:back"]');
  check(await s.page.isVisible('#ar-form') && (await s.page.inputValue('#ar-title')) === 'Council minutes – October', 'Go back keeps what was typed');
  await save(s); await s.settle();
  docs = await s.docsNow(); key = find(docs, 'archive', d => d.cat === 'minutes'); const ar = key ? key.split('/')[1] : '';
  check(!!key && docs[key].access === 'body' && docs[key].bodyId === lb && docs[key].shownTo === '' && docs[key].file.name === 'face.png' && docs[key].file.parts === 1 && docs[key].date === '2026-10-13', 'the minutes are saved for the Council');
  check(!!docs['archive/' + ar + '/parts/0'] && docs['archive/' + ar + '/parts/0'].data === b64, 'the file is kept apart from the record, in parts');
  await click(s, '[data-act="archive:add"]'); await s.page.waitForSelector('#ar-title');
  await fill(s, '#ar-title', 'Council agenda – September'); await fill(s, '#ar-date', '2026-10-13'); await fill(s, '#ar-link', 'https://example.org/agenda'); await click(s, '[data-act="archive:save"]');
  t = await s.page.textContent('#ar-check');
  check(t.includes('Please check the date') && t.includes('speaks of September') && !!(await s.page.$('[data-act="archive:usedate"][data-date="2026-09-13"]')), 'a title that speaks of another month: Church & Trellis asks, and offers that month');
  await click(s, '[data-act="archive:usedate"]'); t = await s.page.textContent('#ar-check');
  check((await s.page.inputValue('#ar-date')) === '2026-09-13' && !t.includes('Please check the date') && t.includes('Council meetings › 2026 › September'), '… one tap puts the date right and shows the summary again');
  await s.page.check('#ar-noask'); await click(s, '#ar-foot [data-act="archive:save"][data-sure]'); await s.settle();
  docs = await s.docsNow(); const agenda = find(docs, 'archive', d => d.title === 'Council agenda – September');
  check(!!agenda && docs[agenda].date === '2026-09-13' && await s.page.evaluate(() => Store.pref('archiveAsk')) === 'off', 'saved in September; the summary can be switched off on this device');
  await click(s, '[data-act="archive:add"]'); await s.page.waitForSelector('#ar-title');
  await fill(s, '#ar-title', 'Council minutes – October'); await fill(s, '#ar-date', '2026-10-13'); await fill(s, '#ar-link', 'https://example.org/again'); await click(s, '[data-act="archive:save"]');
  check(await s.page.isVisible('#ar-check') && (await s.page.textContent('#ar-check')).includes('There is already a document called “Council minutes – October”'), 'with the summary off, Church & Trellis still asks about a likely mistake (the same title again)');
  await click(s, '[data-act="hub:close"]'); await s.page.waitForFunction(() => !document.querySelector('#modal .overlay'));
  await click(s, '[data-act="archive:go"][data-folder="minutes"]'); await click(s, '[data-act="archive:go"][data-yr="2026"]');
  t = await s.text();
  check(t.includes('October') && t.includes('September') && !!(await s.page.$('.ar-crumbs')) && (await s.page.textContent('.ar-crumbs')).includes('Council meetings'), 'Council meetings opens into 2026, then its months – made from the dates');
  await click(s, '[data-act="archive:go"][data-mo="10"]');
  t = await s.page.textContent('#ar-browse');
  check(t.includes('Council minutes – October') && !t.includes('Council agenda – September'), 'a month shows its documents');
  await click(s, '[data-act="archive:add"]'); await s.page.waitForSelector('#ar-title');
  check((await s.page.inputValue('#ar-cat')) === 'minutes' && (await s.page.inputValue('#ar-date')) === '2026-10-13', 'adding from inside a month starts with that folder and the date of its meeting');
  await click(s, '[data-act="hub:close"]'); await s.page.waitForFunction(() => !document.querySelector('#modal .overlay'));
  check(await s.page.$eval('.page-head [data-act="archive:asks"]', b => !!b.closest('.menu-list') && b.getAttribute('role') === 'menuitemcheckbox' && b.getAttribute('aria-checked') === 'false'), 'Show a summary before saving is a switch behind ☰, not a button in the header');
  await click(s, '[data-act="archive:asks"]');
  check(await s.page.evaluate(() => Store.pref('archiveAsk')) === 'on', 'the summary can be switched back on there');
  await click(s, '.ar-crumbs [data-folder=""]');
  const partner = await s.page.evaluate(() => { const p = Store.find('people', x => !x.staff && x.category === 'Church Partner' && x.active !== false)[0]; p.staff = { category: 'Staff' }; return p.id; });
  await click(s, '[data-act="archive:add"]'); await s.page.waitForSelector('#ar-title');
  await select(s, '#ar-cat', 'contracts');
  check(await s.page.locator('#ar-about option[value="' + partner + '"]').count() === 1, 'a Church Partner with staff details is listed among the staff');
  await s.page.evaluate(id => { delete Store.get('people', id).staff; }, partner);
  check((await s.page.inputValue('#ar-access')) === 'private' && await s.page.isHidden('#ar-body-wrap') && !(await s.page.isHidden('#ar-about-wrap')), 'a staff contract starts private, and asks which staff member it is about');
  await fill(s, '#ar-title', 'Contract of employment'); await select(s, '#ar-about', 'p06'); await s.page.setInputFiles('#ar-file', PNG); await save(s); await s.settle();
  await click(s, '[data-act="archive:add"]'); await s.page.waitForSelector('#ar-title');
  await select(s, '#ar-cat', 'plans'); await fill(s, '#ar-title', 'Hall extension plans'); await fill(s, '#ar-link', 'drive.google.com/hall-plans'); await save(s); await s.settle();
  docs = await s.docsNow(); const con = find(docs, 'archive', d => d.cat === 'contracts'), plan = find(docs, 'archive', d => d.cat === 'plans');
  check(!!con && docs[con].access === 'private' && docs[con].aboutId === 'p06' && docs[con].aboutName === 'Lerato Khumalo' && docs[con].shownTo === 'p06' && docs[con].bodyId === '', 'the contract is private, and shown to the staff member it is about');
  check(!!plan && docs[plan].access === 'office' && docs[plan].link === 'https://drive.google.com/hall-plans' && !docs[plan].file, 'a record can be a link to where the file is kept');
  await click(s, '[data-act="archive:add"]'); await s.page.waitForSelector('#ar-title');
  await select(s, '#ar-cat', 'plans'); await fill(s, '#ar-title', 'Statement of Faith'); await fill(s, '#ar-date', '2026-10-14');
  await fill(s, '#ar-link', 'https://docs.google.com/document/d/AbC123/edit?usp=sharing');
  await s.page.setInputFiles('#ar-file', PNG); await s.page.check('#ar-app-doc'); await save(s); await s.settle();
  docs = await s.docsNow(); const statement = find(docs, 'archive', d => d.title === 'Statement of Faith'), statementId = statement ? statement.split('/')[1] : '';
  const pub = docs['applicationDocuments/' + statementId];
  check(!!statement && docs[statement].displayOnApplication === true && !!pub && pub.title === 'Statement of Faith' && pub.parts === 1 &&
    !!pub.fileVersion && docs['applicationDocuments/' + statementId + '/files/' + pub.fileVersion + '/parts/0'].data === b64,
    'an Administrator can publish a limited title, link and separately versioned file copy to the membership form');
  await goTo(s, statementId); await click(s, '[data-act="archive:linkpreview"][data-id="' + statementId + '"]'); await s.page.waitForSelector('#modal #ar-doc-preview');
  check(await s.page.getAttribute('#ar-doc-preview', 'src') === 'https://docs.google.com/document/d/AbC123/preview?embedded=true' &&
    await s.page.$eval('#ar-doc-loading', e => e.getAttribute('role') === 'status' && e.getAttribute('aria-live') === 'polite') &&
    await s.page.isVisible('#modal .ar-preview-body .hint') && await s.page.getAttribute('#modal .dlg-foot a', 'href') === 'https://docs.google.com/document/d/AbC123/edit?usp=sharing',
    'Google Docs opens in an inline preview with an accessible loading state, sharing guidance and a link to the original');
  await click(s, '#modal [data-act="hub:close"]'); await s.page.waitForFunction(() => !document.querySelector('#modal .overlay'));
  await s.close();
  // A Council member may delete only what they may change: never a record shown on the membership form
  const minutesKey = find(docs, 'archive', d => d.cat === 'minutes');
  const openSeed = JSON.parse(JSON.stringify(docs)); Object.assign(openSeed['archive/' + statementId], { access: 'all', bodyId: '', shownTo: '' });
  s = await session('tim.jacobs@example.com', openSeed); await s.page.waitForSelector('main h1');
  const arDel = await s.page.evaluate(async ([a, b]) => {
    const fs = firebase.firestore(), r = p => p.then(() => 'deleted', e => e.code);
    const out = [await r(fs.doc('archive/' + a).delete()), await r(fs.doc(b).delete())];
    window.__fake.denied.length = 0; return out.join();
  }, [statementId, minutesKey]);
  check(arDel === 'permission-denied,deleted', 'a Council member can’t delete a record shown on the membership form (but may delete Council records they manage)');
  await finish(s);
  s = await session('jason.naidoo@example.com', docs); await s.go('people/apply');
  check((await s.text()).includes('Statement of Faith') && await s.page.isVisible('[data-act="people:appdoc"]') &&
    await s.page.getAttribute('#ap-read a', 'href') === 'https://docs.google.com/document/d/AbC123/edit?usp=sharing',
    'the membership form shows the published Archive document and its link to applicants');
  const [publicDownload] = await Promise.all([s.page.waitForEvent('download'), s.page.click('[data-act="people:appdoc"]')]);
  check(publicDownload.suggestedFilename() === 'face.png' && ctx.fs.readFileSync(await publicDownload.path()).equals(PNG.buffer),
    'an applicant can read the deliberately published uploaded document');
  await s.close();
  s = await session('linda.pillay@example.com', docs); await s.go('archive');
  await goTo(s, statementId); await click(s, '[data-act="archive:edit"][data-id="' + statementId + '"]'); await s.page.uncheck('#ar-app-doc'); await save(s); await s.settle();
  docs = await s.docsNow();
  check(!docs['applicationDocuments/' + statementId] && docs['archive/' + statementId].displayOnApplication === false,
    'unpublishing removes the public copy while keeping the Archive record private');
  t = await s.page.textContent('#ar-results');
  check(t.includes('Council minutes – October') && t.includes('Church Council') && t.includes('Shown to Lerato Khumalo') && t.includes('Administrators and the Senior Pastor only'), 'each record says who can see it');
  await click(s, '[data-act="archive:storageinfo"]'); await s.page.waitForSelector('#modal .overlay');
  check((await s.page.textContent('#modal')).includes('Uploaded files are stored in the church’s Firestore database in South Africa.') && (await s.page.textContent('#modal')).includes('Linked files stay in their cloud folder:'), 'an Administrator can open the storage information note');
  await click(s, '#modal [data-act="hub:close"]'); await s.page.waitForFunction(() => !document.querySelector('#modal .overlay'));
  await goTo(s, ar);
  const [dl] = await Promise.all([s.page.waitForEvent('download'), s.page.click('[data-act="archive:open"][data-id="' + ar + '"]')]);
  const got = ctx.fs.readFileSync(await dl.path()); await s.settle(); docs = await s.docsNow();
  check(dl.suggestedFilename() === 'face.png' && got.equals(PNG.buffer), 'the file downloads as it was added');
  check(!!docs['archivePreviews/' + ar + '/parts/0'] && docs['archivePreviews/' + ar + '/parts/0'].data === b64, 'the restricted preview copy is saved separately from the normal download');
  check(await s.page.isVisible('[data-act="archive:preview"][data-id="' + ar + '"]'), 'an Administrator can preview an archive file');
  await click(s, '[data-act="archive:preview"][data-id="' + ar + '"]'); await s.page.waitForSelector('#modal .ar-preview-image');
  check(await s.page.isVisible('#modal .ar-preview-image') && (await s.page.getAttribute('#modal .ar-preview-image', 'alt')) === 'Council minutes – October', 'an image opens in the inline preview with the record title');
  await click(s, '#modal [data-act="hub:close"]'); await s.page.waitForFunction(() => !document.querySelector('#modal .overlay')); await s.settle();
  docs = await s.docsNow();
  check(Object.keys(docs).some(k => /^audit\//.test(k) && /Previewed the archive record “Council minutes – October”/.test(docs[k].action)), 'previewing a restricted archive record is written in the audit log');

  const previewFile = async (title, file, selector, text) => {
    await click(s, '[data-act="archive:add"]'); await s.page.waitForSelector('#ar-title');
    await select(s, '#ar-cat', 'plans'); await fill(s, '#ar-title', title); await s.page.setInputFiles('#ar-file', file);
    await save(s); await s.settle();
    const stored = await s.docsNow(), k = find(stored, 'archive', d => d.title === title), id = k.split('/')[1];
    await goTo(s, id); await click(s, '[data-act="archive:preview"][data-id="' + id + '"]'); await s.page.waitForSelector('#modal ' + selector);
    const shown = await s.page.textContent('#modal');
    check(shown.includes(text), title + ' uses its inline preview format');
    await click(s, '#modal [data-act="hub:close"]'); await s.page.waitForFunction(() => !document.querySelector('#modal .overlay'));
  };
  await previewFile('Preview PDF', { name: 'plans.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF') }, '.ar-preview-frame', 'Preview PDF');
  await previewFile('Preview notes', { name: 'notes.md', mimeType: 'text/markdown', buffer: Buffer.from('# Readable notes\n\nA short paragraph.') }, '.ar-preview-text.rich', 'Readable notes');
  await previewFile('Preview table', { name: 'table.csv', mimeType: 'text/csv', buffer: Buffer.from('Month,Meeting\nOctober,Council') }, 'pre.ar-preview-text', 'October,Council');
  await previewFile('Preview spreadsheet', { name: 'table.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: Buffer.from('not a real workbook') }, '.ar-preview-unsupported', 'Inline preview is not available for this file type');
  docs = await s.docsNow();
  check(Object.keys(docs).some(k => /^audit\//.test(k) && /Opened the archive record “Council minutes – October”/.test(docs[k].action)), 'opening a record that isn’t for everyone is written in the audit log');
  await fill(s, '#ar-q', 'hall'); await s.page.waitForTimeout(100);
  check(await s.page.isVisible('#ar-results .ar-item:has-text("Hall extension plans")') && await s.page.isHidden('#ar-results .ar-item:has-text("Contract of employment")') && await s.page.isHidden('#ar-browse'), 'searching the archive');
  await fill(s, '#ar-q', '');
  await click(s, '.ar-crumbs [data-folder=""]').catch(() => {}); await goTo(s, plan.split('/')[1]);
  await click(s, '[data-act="archive:newfolder"]'); await s.page.waitForSelector('#af-name');
  check((await s.page.inputValue('#af-parent')) === 'plans' && (await s.page.inputValue('#af-access')) === 'office', 'a new folder made inside Architectural plans starts inside it, with its “who can see it”');
  await fill(s, '#af-name', 'Title deeds'); await select(s, '#af-access', 'private'); await s.page.check('#af-bydate'); await click(s, '[data-act="archive:foldersave"]'); await s.settle();
  docs = await s.docsNow(); const acs = docs['settings/church'].archiveCats || [];
  check(acs.length === 6 && acs[5].name === 'Title deeds' && acs[5].access === 'private' && acs[5].parent === 'plans' && acs[5].byDate === true && acs[0].name === 'Council meetings' && (await s.text()).includes('Nothing in this folder yet.'),
    'an Administrator makes a folder inside a folder, sorted by year and month, and it opens empty');
  await click(s, '[data-act="archive:folder"]'); await click(s, '[data-act="archive:folderdel"]'); await click(s, '[data-act="archive:folderdel"]'); await s.settle();
  docs = await s.docsNow();
  check((docs['settings/church'].archiveCats || []).length === 5, 'an empty folder can be deleted');
  // Move to… one record, then several ticked ones, with one Undo – at phone width
  const planId = plan.split('/')[1], statementKey = 'archive/' + statementId;
  const fits = () => s.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  await s.page.setViewportSize({ width: 390, height: 844 });
  await goTo(s, planId); await click(s, '[data-act="archive:move"][data-id="' + planId + '"]'); await s.page.waitForSelector('#modal .ar-moveto');
  check((await s.page.textContent('#modal')).includes('Who can see each record stays the same.') && await s.page.isDisabled('#modal .ar-moveto[data-folder="plans"]') && await fits(), 'Move to… offers the folders (not the one it is in) and fits a phone');
  await click(s, '#modal .ar-moveto[data-folder="other"]'); await s.settle(); docs = await s.docsNow();
  check(docs[plan].cat === 'other' && docs[plan].access === 'office' && /Moved “.*” to Other records\./.test(await s.page.textContent('#ar-bar')) && !(await s.page.$('#ar-browse .ar-item [data-id="' + planId + '"]')), 'a record is moved with the ordinary save, keeping who can see it');
  await click(s, '#ar-bar [data-act="archive:undo"]'); await s.settle(); docs = await s.docsNow();
  check(docs[plan].cat === 'plans' && await s.page.isHidden('#ar-bar'), 'Undo puts it back');
  const wasIn = [docs[plan].cat, docs[statementKey].cat];
  await s.page.fill('#ar-q', 'a'); await s.page.waitForSelector('#ar-results .ar-tick[data-id="' + planId + '"]');
  await s.page.check('#ar-results .ar-tick[data-id="' + planId + '"]'); await s.page.check('#ar-results .ar-tick[data-id="' + statementId + '"]');
  check((await s.page.textContent('#ar-selbar')).includes('2 selected') && await fits(), 'records can be ticked without opening them');
  await click(s, '[data-act="archive:movesel"]'); await s.page.waitForSelector('#modal .ar-moveto');
  await click(s, '#modal .ar-moveto[data-folder="minutes"]'); await s.settle(); docs = await s.docsNow();
  check(docs[plan].cat === 'minutes' && docs[statementKey].cat === 'minutes' && (await s.page.textContent('#ar-bar')).includes('2 records moved'), 'several ticked records are moved at once');
  await click(s, '#ar-bar [data-act="archive:undo"]'); await s.settle(); docs = await s.docsNow();
  check(docs[plan].cat === wasIn[0] && docs[statementKey].cat === wasIn[1], '…and one Undo puts them all back');
  // Delete asks one clear question that names the record
  await goTo(s, planId); await click(s, '[data-act="archive:del"][data-id="' + planId + '"]'); await s.page.waitForSelector('#modal [data-act="archive:delyes"]');
  check((await s.page.textContent('#modal')).includes('Delete this record?') && (await s.page.textContent('#modal')).includes(docs[plan].title) && await fits(), 'deleting asks one question that names the record');
  await click(s, '#modal .dlg-foot [data-act="hub:close"]'); await s.settle();
  check(!!(await s.docsNow())[plan], 'Cancel keeps it');
  await click(s, '[data-act="archive:del"][data-id="' + planId + '"]'); await click(s, '#modal [data-act="archive:delyes"]'); await s.settle();
  docs = await s.docsNow();
  check(!docs[plan], 'a record can be deleted');
  await s.page.setViewportSize({ width: 1280, height: 720 });
  await s.go('leaders'); await click(s, '[data-act="leaders:delgroup"][data-id="' + lb + '"]'); await click(s, '[data-act="leaders:delgroup"][data-id="' + lb + '"]'); await s.settle();
  docs = await s.docsNow();
  check(!!docs['leaderBodies/' + lb], 'a leadership group with records in the Archive can’t be deleted');

  console.log('Library (Administrator):');
  await s.go('library/all'); await click(s, '[data-act="library:add"]'); await s.page.waitForSelector('#lib-title');
  await fill(s, '#lib-title', 'Knowing God'); await fill(s, '#lib-author', 'J. I. Packer'); await fill(s, '#lib-cat', 'Theology'); await fill(s, '#lib-subcat', 'Doctrine of God'); await select(s, '#lib-how', 'Donated'); await fill(s, '#lib-from', 'The Jacobs family');
  // With Donated chosen the form has a note under From and is taller than the window: bring Save into view, as a person scrolling would
  await s.page.evaluate(() => document.querySelector('[data-act="library:save"]').scrollIntoView({ block: 'center' })); await s.page.waitForTimeout(400);
  await click(s, '[data-act="library:save"]'); await s.settle();
  docs = await s.docsNow(); key = find(docs, 'books', d => d.title === 'Knowing God'); const bk = key ? key.split('/')[1] : '';
  check(!!key && docs[key].author === 'J. I. Packer' && docs[key].how === 'Donated' && docs[key].from === 'The Jacobs family' && docs[key].copies === 1 && docs[key].out === 0 && !!docs[key].acquired, 'a book is added, with how and when it was acquired');
  check(await s.page.$$eval('#lib-filter-status option', o => o.length > 1 && o[0].value === 'all' && o.every(x => /\(\d+\)$/.test(x.textContent)) && o.slice(1).every(x => !/\(0\)$/.test(x.textContent))), 'the Status box offers only the statuses that have something in them, each with its number');
  await click(s, '[data-act="library:lend"][data-id="' + bk + '"]'); await fill(s, '.cg-q[data-for="lib-lend"]', 'tim jac'); await s.page.waitForTimeout(400); await click(s, '.cg-hits .cg-pick'); await s.settle();
  docs = await s.docsNow(); const loan = find(docs, 'loans', d => d.bookId === bk); t = await s.text();
  check(!!loan && docs[loan].personId === 'p14' && docs[loan].name === 'Tim Jacobs' && docs[loan].back === '' && docs[loan].due > docs[loan].out && docs[key].out === 1, 'it is lent to someone, due back in three weeks');
  check(((docs['libraryStats/borrows'] || {}).n || {})[bk] === 1, 'lending counts one more time borrowed');
  check(await s.page.$$eval('.lib-book[data-title="Knowing God"]', rows => rows.length) === 1 && /Tim Jacobs/.test(await s.page.textContent('.lib-book[data-title="Knowing God"] .lib-loan')) && await s.page.isDisabled('[data-act="library:lend"][data-id="' + bk + '"]'), 'the librarian sees who has it on the item’s own row (listed once, not twice); the only copy can’t be lent again');
  check(await s.page.$eval('#lib-filter-borrower', el => el.value === '' && el.options[0].text === 'All Borrowers' && [...el.options].some(o => o.value === 'Tim Jacobs')),
    'the borrower filter defaults to All Borrowers and offers names with books checked out');
  await select(s, '#lib-filter-borrower', 'Tim Jacobs');
  check(await s.page.isVisible('.lib-book[data-title="Knowing God"] .lib-loan') && await s.page.isVisible('[data-act="library:filtersclear"]') &&
    await s.page.$eval('#lib-filter-borrower', el => el.options.length > 1), 'choosing a borrower keeps their checkout visible, with the list still there to choose from');
  check(await s.page.textContent('#lib-inuse') === ': Borrower', 'the folded line says which filter is in use');
  check(!!(await s.page.$('#lib-filter-since')) && !!(await s.page.$('#lib-filter-before')) && (await s.page.$$('#lib-sort option')).length === 9,
    'librarians can filter by a range of dates borrowed and sort by borrower or date borrowed as well as catalogue details');
  await click(s, '[data-act="library:filtersclear"]');
  await fill(s, '#lib-filter-since', docs[loan].out);
  check(await s.page.isVisible('.lib-book[data-title="Knowing God"] .lib-loan'), 'Borrowed since includes that day');
  await fill(s, '#lib-filter-before', docs[loan].out);
  check(await s.page.isHidden('.lib-book[data-title="Knowing God"]') && (await s.page.textContent('#lib-count')).includes('0'), 'Borrowed before leaves that day out');
  await fill(s, '#lib-filter-since', '2020-03-01');
  await s.page.fill('#lib-filter-before-text', '1 Feb 2020'); await s.page.press('#lib-filter-before-text', 'Tab');
  check(await s.page.$eval('#lib-filter-before-text', el => /later date than Borrowed since/.test(el.validationMessage)) &&
    await s.page.$eval('#lib-filter-before', el => el.value === '' && el.min === '2020-03-02'), 'Borrowed before can’t be earlier than Borrowed since, and says why');
  await click(s, '[data-act="library:filtersclear"]');
  await fill(s, '#lib-filter-since', '2020-01-01');
  await fill(s, '#lib-filter-before', '2020-02-01');
  check(await s.page.isHidden('.lib-book[data-title="Knowing God"]'), 'a range with no loans in it hides those records');
  await click(s, '[data-act="library:filtersclear"]');
  check(await s.page.$eval('#lib-filter-borrower', el => el.value) === '' &&
    await s.page.isVisible('.lib-book[data-title="Knowing God"] .lib-loan'), 'Clear all restores all checked-out books');
  await click(s, '[data-act="library:timeline"]'); await s.page.waitForSelector('.lib-month');
  await click(s, '.lib-month[data-k="' + docs[loan].out.slice(0, 7) + '"]');
  check(await s.page.$$eval('.lib-month', m => m.length) === 12 && /Knowing God[\s\S]*Still out[\s\S]*Tim Jacobs/.test(await s.page.textContent('#lib-month-list')),
    'Borrowing over time shows 12 months; tapping one lists what is still out, and who has it');
  await click(s, '[data-act="hub:close"]');
  check(await s.page.isDisabled('[data-act="library:repair"][data-id="' + bk + '"]'), 'a borrowed item cannot be marked for repair');
  await click(s, '[data-act="library:libs"]'); await fill(s, '.cg-q[data-for="lib-libs"]', 'megan'); await s.page.waitForTimeout(400); await click(s, '.cg-hits .cg-pick'); await s.settle();
  docs = await s.docsNow();
  check((docs['settings/church'].librarianIds || []).join() === 'p17', 'an Administrator names the librarians');
  await s.page.evaluate(() => { const p = JSON.parse(JSON.stringify(Store.get('people', 'p19'))); p.appRole = 'none'; Store.put('people', p, 'test'); }); await s.settle();
  await click(s, '[data-act="hub:close"]'); await click(s, '[data-act="library:libs"]');
  await fill(s, '.cg-q[data-for="lib-libs"]', 'sam pet'); await s.page.waitForTimeout(400);
  check(/Can’t sign in yet – choosing them gives Basic access/.test(await s.page.textContent('.cg-hits')), 'someone who can’t sign in yet can still be chosen – it says they will get Basic access');
  await click(s, '.cg-hits .cg-pick'); await s.settle(); docs = await s.docsNow();
  check((docs['settings/church'].librarianIds || []).join() === 'p17,p19' && docs['people/p19'].appRole === 'member', '… chosen: a librarian, with Basic access to sign in');
  await click(s, '[data-act="library:libout"][data-id="p19"]'); await s.settle();
  await click(s, '[data-act="hub:close"]');
  await click(s, '[data-act="library:add"]'); await s.page.waitForSelector('#lib-title');
  await select(s, '#lib-kind', 'DVD'); await fill(s, '#lib-title', 'The Chosen'); await click(s, '[data-act="library:save"]'); await s.settle();
  docs = await s.docsNow(); const dvd = find(docs, 'books', d => d.title === 'The Chosen'); const dv = dvd ? dvd.split('/')[1] : '';
  check(!!dvd && docs[dvd].kind === 'DVD' && /The Chosen\s*DVD/.test(await s.text()), 'not only books: a DVD is added, and shown as one');
  await click(s, '[data-act="library:repair"][data-id="' + dv + '"]'); await s.settle(); docs = await s.docsNow();
  check(docs[dvd].repairing === true && !(await s.page.$('[data-act="library:lend"][data-id="' + dv + '"]')) && !!(await s.page.$('[data-act="library:repair"][data-id="' + dv + '"]')), 'a librarian can mark an item as being repaired: it can’t be lent, only brought back from repair');
  await select(s, '#lib-filter-status', 'repairing');
  check(await s.page.isVisible('.lib-book[data-title="The Chosen"]'), 'the repair tab shows items being repaired');
  await click(s, '[data-act="library:repair"][data-id="' + dv + '"]'); await s.settle(); docs = await s.docsNow();
  check(!docs[dvd].repairing && await s.page.inputValue('#lib-filter-status') === 'repairing', 'a librarian can return a repaired item to the shelf');
  await select(s, '#lib-filter-status', 'all');
  await click(s, '[data-act="library:damage"][data-id="' + dv + '"]'); await s.settle(); docs = await s.docsNow();
  await select(s, '#lib-filter-status', 'damaged');
  check(docs[dvd].damaged === true && docs[dvd].repairing === true && await s.page.isVisible('.lib-book[data-title="The Chosen"][data-status="damaged"]') &&
    !(await s.page.$('[data-act="library:lend"][data-id="' + dv + '"]')), 'a librarian can mark an item as damaged: it shows under Damaged and can’t be lent');
  await click(s, '[data-act="library:repair"][data-id="' + dv + '"]'); await s.settle(); docs = await s.docsNow();
  await select(s, '#lib-filter-status', 'repairing');
  check(!docs[dvd].damaged && docs[dvd].repairing === true && await s.page.isVisible('.lib-book[data-title="The Chosen"]'), 'a damaged item is sent for repair');
  await click(s, '[data-act="library:repair"][data-id="' + dv + '"]'); await s.settle(); docs = await s.docsNow();
  check(!docs[dvd].repairing && !docs[dvd].damaged, '… and comes back from repair');
  await select(s, '#lib-filter-status', 'all');
  await click(s, '[data-act="library:lend"][data-id="' + dv + '"]'); await click(s, '#lib-vname >> xpath=ancestor::details/summary');
  await fill(s, '#lib-vname', 'Jane Visitor'); await click(s, '[data-act="library:lendvisitor"]'); await s.page.waitForTimeout(200);
  docs = await s.docsNow();
  check(!find(docs, 'loans', d => d.bookId === dv) && await s.page.isVisible('#lib-err'), 'a visitor can’t borrow without a mobile number');
  await fill(s, '#lib-vmob', '072 555 0101'); await click(s, '[data-act="library:lendvisitor"]'); await s.settle();
  docs = await s.docsNow(); const vl = find(docs, 'loans', d => d.bookId === dv); t = await s.text();
  check(!!vl && docs[vl].personId === '' && docs[vl].visitor === true && docs[vl].name === 'Jane Visitor' && docs[vl].mobile === '072 555 0101' && /Jane Visitor\s*Visitor\s*·\s*072 555 0101/.test(t), 'someone not on the church’s list borrows it with their name and mobile number');
  await s.page.evaluate(async ids => {
    const dates = [Library.addDays(Hub.today(), -3), Library.addDays(Hub.today(), -1)];
    for (let i = 0; i < ids.length; i++) {
      const record = Store.get('loans', ids[i]); record.out = dates[i];
      await Store.put('loans', record, 'Test library sorting');
    }
  }, [loan.split('/')[1], vl.split('/')[1]]);
  await s.settle();
  await select(s, '#lib-sort', 'borrowed');
  check(await s.page.$$eval('.lib-book[data-lent="true"]', rows => {
    const dates = rows.map(row => row.dataset.borrowed);
    return dates.length === 2 && dates[0] < dates[1];
  }), 'the borrowed list sorts by date borrowed');
  await select(s, '#lib-sort', 'borrower');
  check(await s.page.$$eval('.lib-book[data-lent="true"]', rows => {
    const names = rows.map(row => row.dataset.borrower);
    return names.length === 2 && names[0] < names[1];
  }), 'the borrowed list sorts by borrower');
  check(!!loan && !!docs[loan].mobile && docs[loan].mobile === docs['people/p14'].mobile, 'a church member’s loan carries the mobile number on their record');
  await click(s, '[data-act="library:back"][data-id="' + vl.split('/')[1] + '"]'); await fill(s, '#lib-backnote', 'Case replaced'); await click(s, '[data-act="library:backsave"]'); await s.settle(); docs = await s.docsNow();
  check(docs[vl].back !== '' && docs[vl].mobile === '' && docs[vl].returnNote === 'Case replaced', 'when it comes back, a condition note is kept and the mobile number is cleared');
  await click(s, '[data-act="library:policy"]'); await s.page.waitForSelector('#lib-pol');
  await fill(s, '#lib-pol', 'Items are lent for three weeks. Please return them clean.'); await click(s, '[data-act="library:policysave"]'); await s.settle();
  docs = await s.docsNow();
  check(docs['libraryPolicy/policy'] && docs['libraryPolicy/policy'].text === 'Items are lent for three weeks. Please return them clean.', 'the librarian pastes in the library’s policy');
  // 0.53: lost, taken out, put back, reports, import, the policy as a page
  await click(s, '[data-act="library:lost"][data-id="' + loan.split('/')[1] + '"]'); await click(s, '[data-act="library:lost"][data-id="' + loan.split('/')[1] + '"]'); await s.settle();
  docs = await s.docsNow();
  check(docs[loan].lost === true && !!docs[loan].back && !!docs[loan].mobile && docs[key].removed && docs[key].why === 'Lost' && !/Knowing God\s*(Available|On loan)/.test(await s.text()), 'the only copy marked lost: kept on the loan with the mobile number, and the item leaves the shelf');
  await select(s, '#lib-filter-status', 'lost');
  check(await s.page.isVisible('.lib-book[data-status="lost"]'), 'the Lost tab shows lost items');
  await select(s, '#lib-filter-borrower', 'Tim Jacobs');
  await fill(s, '#lib-filter-since', docs[loan].out);
  check(await s.page.isVisible('.lib-book[data-status="lost"]'), 'the Lost tab filters by the borrower and original date borrowed');
  await click(s, '[data-act="library:filtersclear"]');
  await click(s, '[data-act="library:putback"][data-id="' + bk + '"]'); await s.settle(); docs = await s.docsNow();
  await select(s, '#lib-filter-status', 'all');
  check(!docs[key].removed && /Knowing God\s*Available/.test(await s.text()), 'it can be put back if it turns up');
  await click(s, '[data-act="library:remove"][data-id="' + dv + '"]'); await select(s, '#lib-why', 'Damaged'); await fill(s, '#lib-whynote', 'Scratched'); await click(s, '[data-act="library:removesave"]'); await s.settle();
  docs = await s.docsNow();
  check(docs[dvd].removed && docs[dvd].why === 'Damaged' && docs[dvd].whyNote === 'Scratched', 'an item is taken out of the library with why (not deleted)');
  await select(s, '#lib-filter-status', 'damaged');
  check(await s.page.isVisible('.lib-book[data-status="damaged"][data-in="false"]') && await s.page.isHidden('.lib-book[data-title="Knowing God"]'), 'the Damaged tab shows an item taken out because it was damaged');
  await select(s, '#lib-filter-status', 'all');
  await click(s, '[data-act="library:report"]'); await s.page.waitForSelector('#lib-rep');
  // The report starts at 1 January: in the first weeks of a year these loans were made the year before, so a whole year is asked for
  await fill(s, '#lib-rfrom', await s.page.evaluate(() => { const d = new Date(); d.setDate(d.getDate() - 365); return d.toISOString().slice(0, 10); }));
  await click(s, '[data-act="library:reportgo"]'); await s.page.waitForSelector('#lib-rep'); t = await s.page.textContent('#lib-rep');
  check(/On Loan\s*2/.test(t) && /Returned\s*1/.test(t) && /Lost\s*1/.test(t) && /Acquired\s*2/.test(t) && /Removed from Library by Librarian\s*1/.test(t) && (await s.page.textContent('#modal')).includes('Show library activity between two dates'), 'reports are grouped under clickable activity chips for the date range');
  await click(s, '[data-act="library:reporttab"][data-tab="lost"]');
  check(await s.page.$$eval('#lib-report-items .lib-report-row', rows => rows.length) === 1 && (await s.page.textContent('#lib-report-heading')) === 'Lost', 'a report chip selects its matching items');
  await click(s, '[data-act="library:reporttab"][data-tab="onLoan"]');
  await fill(s, '#lib-report-filter', 'Knowing God');
  check(await s.page.$$eval('#lib-report-items .lib-report-row:not([hidden])', rows => rows.length) === 1, 'report items can be filtered by title');
  await s.page.evaluate(() => { window.print = () => { window.__libPrinted = document.getElementById('print-only').innerText; }; });
  await click(s, '[data-act="library:reportprint"]'); await s.page.waitForFunction(() => !!window.__libPrinted);
  check(/On Loan/.test(await s.page.evaluate(() => window.__libPrinted)) && /Knowing God/.test(await s.page.evaluate(() => window.__libPrinted)) && !/The Chosen/.test(await s.page.evaluate(() => window.__libPrinted)), 'printing includes only the selected, filtered report items');
  await s.page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  const [rdl] = await Promise.all([s.page.waitForEvent('download'), s.page.click('[data-act="library:reportcsv"]')]);
  const rcsv = ctx.fs.readFileSync(await rdl.path(), 'utf8');
  check(/^﻿What,Date,Title/.test(rcsv) && /On Loan,\d{4}-\d\d-\d\d,Knowing God/.test(rcsv) && !/\nLost,/.test(rcsv) && !/\nRemoved,/.test(rcsv), 'the spreadsheet follows the selected report chip and filter');
  await click(s, '[data-act="hub:close"]');
  await click(s, '[data-act="library:import"]');
  await s.page.setInputFiles('#lib-csv', { name: 'books.csv', mimeType: 'text/csv', buffer: Buffer.from('Title,Author,Type,Copies\nMere Christianity,C. S. Lewis,book,2\nKnowing God,J. I. Packer,,\n,Nobody,,\nThe Jesus Storybook Bible,Sally Lloyd-Jones,,1\n') });
  await s.page.waitForSelector('#lib-csv-plan:not([hidden])'); t = await s.page.textContent('#lib-csv-plan');
  check(/2 new items will be added/.test(t) && /1 is already in the library/.test(t) && /1 row has no title/.test(t), 'importing a list: Church & Trellis says what it will add and what it leaves out');
  await click(s, '[data-act="library:importgo"]'); await s.settle(); docs = await s.docsNow();
  const mc = find(docs, 'books', d => d.title === 'Mere Christianity');
  check(!!mc && docs[mc].copies === 2 && docs[mc].author === 'C. S. Lewis' && !!find(docs, 'books', d => d.title === 'The Jesus Storybook Bible') && Object.keys(docs).filter(k => /^books\//.test(k) && docs[k].title === 'Knowing God').length === 1, 'the new items are added, nothing twice');
  await click(s, '[data-act="library:policy"]'); await s.page.waitForSelector('#lib-pol');
  await fill(s, '#lib-pol', '# Borrowing\nItems are lent for three weeks.\n\n1. Look after them\n2. Return them clean'); await click(s, '[data-act="library:policysave"]'); await s.settle();
  await click(s, '[data-act="library:policyread"]'); await s.page.waitForSelector('article.lib-doc');
  check(await s.page.textContent('article.lib-doc h3') === 'Borrowing' && (await s.page.$$('article.lib-doc ol li')).length === 2, 'the policy is shown as a page: a heading and a numbered list');
  await click(s, '[data-act="hub:close"]');
  // put the policy back as it was, for the checks that follow
  await click(s, '[data-act="library:policy"]'); await s.page.waitForSelector('#lib-pol');
  await fill(s, '#lib-pol', 'Items are lent for three weeks. Please return them clean.'); await click(s, '[data-act="library:policysave"]'); await s.settle();
  // lend Knowing God to Tim again, for the checks that follow (he has it out)
  await click(s, '[data-act="library:lend"][data-id="' + bk + '"]'); await fill(s, '.cg-q[data-for="lib-lend"]', 'tim jac'); await s.page.waitForTimeout(400); await click(s, '.cg-hits .cg-pick'); await s.settle();
  docs = await s.docsNow();
  const activeLoan = find(docs, 'loans', d => d.bookId === bk && !d.back);
  await s.page.evaluate(() => {
    Store.put('books', { id: 'purge-admin-book', title: 'Purge activity test', copies: 2, out: 1 });
    Store.put('loans', { id: 'purge-admin-out', bookId: 'purge-admin-book', title: 'Purge activity test', personId: 'p14', name: 'Tim Jacobs', mobile: '082 000 1518', visitor: false, out: '2026-11-10', due: '2026-12-01', back: '' });
    Store.put('loans', { id: 'purge-admin-returned', bookId: 'purge-admin-book', title: 'Purge activity test', personId: 'p14', name: 'Tim Jacobs', mobile: '082 000 1518', visitor: false, out: '2026-11-09', due: '2026-11-30', back: '2026-11-10' });
    Store.put('books', { id: 'purge-librarian-removed', title: 'Librarian removed book', copies: 1, out: 0, removed: '2026-11-10', why: 'Damaged' });
    Store.put('loans', { id: 'purge-librarian-history', bookId: 'purge-librarian-removed', title: 'Librarian removed book', personId: 'p14', name: 'Tim Jacobs', mobile: '082 000 1518', visitor: false, out: '2026-11-08', due: '2026-11-29', back: '2026-11-09' });
    Hub.render();
  });
  await s.settle();
  check(!!(await s.page.$('[data-act="library:purge"][data-kind="loan"][data-id="purge-admin-out"]')), 'an Administrator sees Purge on an active loan record');
  await click(s, '[data-act="library:purge"][data-kind="loan"][data-id="purge-admin-out"]'); await s.page.waitForSelector('[data-act="library:purgeconfirm"]');
  const activePurgePrompt = await s.page.textContent('#modal');
  check(activePurgePrompt.includes('This cannot be undone.') && !!(await s.page.evaluate(() => Store.get('loans', 'purge-admin-out'))), 'purging asks for confirmation before removing the active loan');
  await click(s, '[data-act="library:purgeconfirm"]'); await s.settle(); docs = await s.docsNow();
  check(!find(docs, 'loans', d => d.id === 'purge-admin-out') && docs['books/purge-admin-book'].out === 0, 'purging an active loan updates the copy count immediately');
  await s.page.evaluate(() => { Store.remove('loans', 'purge-admin-returned'); Store.remove('books', 'purge-admin-book'); });
  await s.settle();
  await click(s, '#lib-recent summary');
  check(!!(await s.page.$('[data-act="library:purge"][data-kind="loan"][data-id="' + vl.split('/')[1] + '"]')), 'an Administrator sees Purge on a returned loan');
  await click(s, '[data-act="library:purge"][data-kind="loan"][data-id="' + vl.split('/')[1] + '"]'); await click(s, '[data-act="library:purgeconfirm"]'); await s.settle(); docs = await s.docsNow();
  check(!docs[vl], 'an Administrator can confirm and purge a returned loan');
  await s.page.evaluate(() => Hub.render());
  await s.page.waitForTimeout(100);
  await s.page.evaluate(bookId => {
    Store.put('loans', { id: 'purge-admin-linked-history', bookId, title: 'The Chosen', personId: 'p14', name: 'Tim Jacobs', mobile: '082 000 1518', visitor: false, out: '2026-11-09', due: '2026-11-30', back: '2026-11-10' });
    Hub.render();
  }, dv);
  await s.settle(); await click(s, '[data-act="library:report"]'); await click(s, '[data-act="library:reporttab"][data-tab="removed"]'); await fill(s, '#lib-report-filter', '');
  check(!!(await s.page.$('#modal [data-act="library:purge"][data-kind="book"][data-id="' + dv + '"]')), 'an Administrator sees Purge on a removed book in Reports');
  await click(s, '#modal [data-act="library:purge"][data-kind="book"][data-id="' + dv + '"]'); await s.page.waitForSelector('[data-act="library:purgeconfirm"]');
  check((await s.page.textContent('#modal')).includes('its loan records?'), 'purging a removed book warns that its loan records will also be deleted');
  await click(s, '[data-act="library:purgeconfirm"]'); await s.settle(); docs = await s.docsNow();
  check(!docs[dvd] && !docs['loans/purge-admin-linked-history'], 'purging a removed book also removes its linked returned loan');
  const live = JSON.parse(JSON.stringify(docs));
  // Two items added as a librarian's app adds them: the book, and its entry on the catalogue's page (the Administrator's Library is on pages by now)
  const addBook = (id, b) => { live['books/' + id] = Object.assign({ out: 0 }, b); const pg = live['libraryCatalogue/p0001']; if (pg) pg.b[id] = Object.assign({}, b); };
  check(!!live['libraryCatalogue/p0001'] && !!live['libraryStats/out'], 'the Administrator’s first visit put the catalogue on pages, with what is on loan beside it');
  addBook('checkout-approve', { kind: 'Book', title: 'Checkout approval test', author: 'A Writer', copies: 1 });
  addBook('checkout-reject', { kind: 'Book', title: 'Checkout rejection test', author: 'A Writer', copies: 1 });
  await finish(s);

  console.log('Library cover lookup (Administrator):');
  const coverSeed = on(seedDocs());
  coverSeed['books/cv-a'] = { kind: 'Book', title: 'Alpha Cover', author: 'A Writer', isbn: '9780000000001', copies: 1, out: 0 };
  coverSeed['books/cv-b'] = { kind: 'Book', title: 'Beta Missing', author: 'B Writer', copies: 1, out: 0 };
  coverSeed['books/cv-c'] = { kind: 'Book', title: 'Gamma Limited', author: 'C Writer', isbn: '9780000000003', copies: 1, out: 0 };
  coverSeed['books/cv-d'] = { kind: 'Book', title: 'Delta Skipped', author: 'D Writer', copies: 1, out: 0 };
  coverSeed['books/cv-e'] = { kind: 'Book', title: 'The Alpha-Cover!', author: 'A Writer', copies: 1, out: 0 };
  coverSeed['books/cv-f'] = { kind: 'Book', title: 'Beta Missing', author: 'B Writer', copies: 1, out: 0 };
  coverSeed['books/cv-covered'] = { kind: 'Book', title: 'Already covered', author: 'A Writer', copies: 1, out: 0, cover: 'v1' };
  coverSeed['covers/cv-covered'] = { data: 'data:image/jpeg;base64,' + PNG.buffer.toString('base64') };
  const covers = await session('linda.pillay@example.com', coverSeed);
  await covers.go('library/all');
  await click(covers, '[data-act="library:add"]'); await covers.page.waitForSelector('#lib-cover-drop');
  await fill(covers, '#lib-title', 'Dropped cover test');
  await covers.page.evaluate(base64 => {
    const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
    const file = new File([bytes], 'cover.png', { type: 'image/png' });
    const data = new DataTransfer(); data.items.add(file);
    document.getElementById('lib-cover-drop').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: data }));
  }, PNG.buffer.toString('base64'));
  await covers.page.waitForSelector('#lib-cover-now img');
  await click(covers, '#modal [data-act="library:save"]'); await covers.settle(); docs = await covers.docsNow();
  const dropped = find(docs, 'books', d => d.title === 'Dropped cover test');
  check(!!dropped && /^data:image\/jpeg;base64,/.test(docs['covers/' + dropped.split('/')[1]].data), 'a dropped PNG cover is resized and stored with the new catalogue item');
  await select(covers, '#lib-filter-status', 'duplicates');
  check(await covers.page.evaluate(() => { const rows = [...document.querySelectorAll('.lib-book')].filter(r => !r.hidden); return rows.length >= 2 && rows.every(r => r.dataset.dup === 'true'); }), 'the Duplicates tab shows only the items that may be duplicates');
  await select(covers, '#lib-filter-status', 'all');
  await click(covers, '[data-act="library:duplicates"]'); await covers.page.waitForSelector('#modal .lib-duplicate-pair');
  check((await covers.page.textContent('#modal')).includes('The Alpha-Cover!') && (await covers.page.textContent('#modal')).includes('Alpha Cover'),
    'Suggested Duplicates groups titles that differ by an article, punctuation and whitespace');
  const alphaPair = await covers.page.getAttribute('#modal [data-act="library:duplicateedit"]', 'data-key');
  await click(covers, '#modal [data-act="library:duplicateedit"]');
  await fill(covers, '#lib-dup-title', 'Alpha Cover'); await fill(covers, '#lib-dup-author', 'A Writer');
  await click(covers, '#modal [data-act="library:duplicatesave"]'); await covers.settle(); docs = await covers.docsNow();
  check(docs['books/cv-a'].title === 'Alpha Cover' && docs['books/cv-e'].title === 'Alpha Cover' && !!alphaPair,
    'a librarian can standardize matched catalogue details without merging their copies');
  await click(covers, '[data-act="library:duplicates"]'); await covers.page.waitForSelector('#modal .lib-duplicate-pair');
  await click(covers, '#modal [data-act="library:duplicateignore"][data-key="cv-b::cv-f"]'); await covers.settle();
  docs = await covers.docsNow();
  check(!!docs['libraryDuplicateIgnores/same:cv-a::cv-e'] && !!docs['libraryDuplicateIgnores/cv-b::cv-f'] &&
    (await covers.page.textContent('#modal')).includes('No possible duplicates were found.'),
    'a librarian can dismiss a false-positive pair so it no longer returns');
  await click(covers, '#modal [data-act="hub:close"]');
  await covers.page.evaluate(() => {
    Store.put('books', { id: 'mg-a', kind: 'Book', title: 'Merge Me', author: 'Q Author', copies: 1, out: 0, acquired: '2020-01-01' }, 'test');
    Store.put('books', { id: 'mg-b', kind: 'Book', title: 'Merge Me', author: 'Q Author', cat: 'History', subcat: 'Church', isbn: '9780000000999', shelf: 'H2', copies: 2, out: 0, acquired: '2021-01-01' }, 'test');
  }); await covers.settle();
  await click(covers, '[data-act="library:duplicates"]'); await covers.page.waitForSelector('#modal .lib-duplicate-pair');
  const mergeTip = await covers.page.$eval('#modal [data-act="library:duplicatesame"]', b => (b.closest('.lib-btn-tip') || b.parentElement).outerHTML);
  check(/same book|one item/i.test(mergeTip), 'the Same book button explains what it does');
  await click(covers, '#modal [data-act="library:duplicatesame"]'); await covers.page.waitForSelector('#modal [data-act="library:duplicatemerge"]');
  check(/Keeps “Merge Me”/.test(await covers.page.textContent('#modal')) && /3 copies in all/.test(await covers.page.textContent('#modal')),
    'Same book shows which item is kept and the copies added together before anything changes');
  await click(covers, '#modal [data-act="library:duplicatemerge"]'); await covers.settle(); docs = await covers.docsNow();
  check(docs['books/mg-b'].copies === 3 && docs['books/mg-b'].shelf === 'H2' && docs['books/mg-a'].mergedInto === 'mg-b' && docs['books/mg-a'].removed !== undefined && !(docs['books/mg-a'].copies > 0 && !docs['books/mg-a'].removed),
    'Same book combines the two items: the one with more details is kept, copies added, the other taken out but kept');
  check(await covers.page.evaluate(() => /Librarian tools/.test(document.body.textContent) && !!document.querySelector('[data-act="library:duplicates"]')),
    'the librarian tools have their own button, with Find duplicates in it');
  await click(covers, '#modal [data-act="hub:close"]');
  await covers.page.route('https://www.googleapis.com/books/v1/volumes**', route => {
    const q = new URL(route.request().url()).searchParams.get('q') || '';
    if (q.includes('9780000000003')) return route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify({ error: { message: 'Daily Limit Exceeded', errors: [{ reason: 'dailyLimitExceeded' }] } })
    });
    if (q.includes('Beta Missing')) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [] }) });
    const isbn = (q.match(/isbn:([0-9]+)/) || [])[1] || '9780000000001';
    const title = isbn === '9780000000001' ? 'Alpha Cover' : 'Delta Skipped';
    const author = isbn === '9780000000001' ? 'A Writer' : 'D Writer';
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [{
      volumeInfo: { title, authors: [author], industryIdentifiers: [{ type: 'ISBN_13', identifier: isbn }],
        imageLinks: { thumbnail: 'https://books.google.com/books/content?id=test-cover&printsec=frontcover' } }
    }] }) });
  });
  // Like the real Google Books, its pictures don't allow a web page to copy them (no Access-Control-Allow-Origin),
  // so the covers have to come from Open Library: by ISBN, or from its own search
  await covers.page.route('https://books.google.com/books/content**', route => route.fulfill({ status: 200, contentType: 'image/png', body: PNG.buffer }));
  let olBeta = false;
  await covers.page.route('https://openlibrary.org/search.json**', route => {
    const u = new URL(route.request().url()), title = u.searchParams.get('title') || '';
    if ((u.searchParams.get('isbn') || '') === '9780000000003') return route.abort();
    const docs = title === 'Delta Skipped' ? [{ key: '/works/OL1W', title, author_name: ['D Writer'], cover_i: 77 }, { key: '/works/OL2W', title, author_name: ['D Writer'], cover_i: 78 }] :
      title === 'Beta Missing' && olBeta ? [{ key: '/works/OL3W', title, author_name: ['B Writer'], cover_i: 88 }] : [];
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ docs }) });
  });
  await covers.page.route('https://covers.openlibrary.org/**', route => {
    const u = route.request().url(), ok = /isbn\/9780000000001-|id\/(77|88)-/.test(u);
    return ok ? route.fulfill({ status: 200, contentType: 'image/png', headers: { 'Access-Control-Allow-Origin': '*' }, body: PNG.buffer }) : route.fulfill({ status: 200, contentType: 'image/png', headers: { 'Access-Control-Allow-Origin': '*' },   // Open Library's blank 1-pixel "no cover"
      body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64') });
  });
  await click(covers, '[data-act="library:coversselectmissing"]');
  check(await covers.page.isChecked('[data-lib-select="cv-a"]') && !(await covers.page.isChecked('[data-lib-select="cv-covered"]')),
    'the missing-cover filter selects books without disturbing existing covers');
  const selectedIds = await covers.page.$$eval('[data-lib-select]:checked', inputs => inputs.map(input => input.dataset.libSelect).filter(id => id !== 'cv-a'));
  for (const id of selectedIds) await covers.page.uncheck('[data-lib-select="' + id + '"]');
  await covers.page.check('[data-lib-select="cv-a"]');
  await click(covers, '[data-act="library:coversselected"]');
  await covers.page.waitForSelector('#modal [data-act="library:coversave"][data-id="cv-a"]');
  check((await covers.page.textContent('#modal')).includes('Preview each cover before saving it to the library.'), 'a librarian or Administrator previews a selectively fetched cover before saving');
  await click(covers, '#modal [data-act="library:coversave"][data-id="cv-a"]');
  await covers.settle(); docs = await covers.docsNow();
  check(!!docs['books/cv-a'].cover && /^data:image\/jpeg;base64,/.test(docs['covers/cv-a'].data), 'the selected cover is saved as a small image on the book record');
  await click(covers, '#modal [data-act="hub:close"]');
  await click(covers, '[data-act="library:coversall"]');
  await covers.page.waitForFunction(() => document.querySelector('#lib-cover-progress') && document.querySelector('#lib-cover-progress').textContent.includes('Search complete.'), null, { timeout: 10000 });
  t = await covers.page.textContent('#modal');
  check(t.includes('No matching cover found') && t.includes('reached its limit') && t.includes('Alpha Cover'), 'bulk cover lookup reports missing matches and rate limits without losing earlier results');
  await click(covers, '#modal [data-act="library:coverssaveall"]'); await covers.settle(); docs = await covers.docsNow();
  check(!!docs['covers/cv-a'] && !docs['covers/cv-b'] && !docs['covers/cv-c'] && !docs['covers/cv-d'], 'Save all keeps the successful covers and skips missing or rate-limited books');
  await covers.page.waitForFunction(() => !document.querySelector('#modal [data-act="library:coversave"]'));   // every found cover saved
  await click(covers, '#modal [data-act="hub:close"]'); await covers.page.waitForFunction(() => !document.querySelector('#modal .overlay'));
  // One item at a time, from its ⋯ menu: Google knows the book, but its picture can't be copied, so Open Library's is offered
  await covers.page.evaluate(() => document.querySelector('[data-act="library:coverfind"][data-id="cv-d"]').click());   // (inside the row's ⋯ menu)
  await covers.page.waitForSelector('#modal [data-act="library:coversave"][data-id="cv-d"]');
  check((await covers.page.$$('#modal .lib-cover-result')).length === 1, 'Find a cover online in an item’s menu looks up just that item, falling back to Open Library when Google’s picture can’t be used');
  await click(covers, '#modal [data-act="library:coveranother"][data-id="cv-d"]');   // Open Library's second picture is missing
  await covers.page.waitForFunction(() => (document.querySelector('#modal .lib-cover-result small') || {}).textContent === 'No other cover was found.', null, { timeout: 5000 });
  check((await covers.page.textContent('#modal')).includes('No other cover was found.') && !!(await covers.page.$('#modal [data-act="library:coversave"][data-id="cv-d"]')),
    'Show another cover offers the next picture, then says when there are no more and keeps the last one to save');
  await click(covers, '#modal [data-act="library:coversave"][data-id="cv-d"]'); await covers.settle(); docs = await covers.docsNow();
  check(!!docs['books/cv-d'].cover && /^data:image\/jpeg;base64,/.test(docs['covers/cv-d'].data), 'the single item’s cover is saved');
  await click(covers, '#modal [data-act="hub:close"]'); await covers.page.waitForFunction(() => !document.querySelector('#modal .overlay'));
  // In the item's own form: search from what is typed, then tap a cover to use it
  olBeta = true;
  await click(covers, '[data-act="library:edit"][data-id="cv-b"]'); await covers.page.waitForSelector('#lib-cover-drop');
  await click(covers, '#modal [data-act="library:coversearch"]');
  await covers.page.waitForSelector('#lib-cover-choices .lib-cover-option');
  await click(covers, '#lib-cover-choices [data-act="library:coverpick"]');
  check(!!(await covers.page.$('#lib-cover-now img')), 'Find a cover online in the form shows covers to tap, and the tapped one becomes the item’s picture');
  await click(covers, '#modal [data-act="library:save"]'); await covers.settle(); docs = await covers.docsNow();
  check(!!docs['books/cv-b'].cover && /^data:image\/jpeg;base64,/.test(docs['covers/cv-b'].data), 'and is saved with the item');
  await finish(covers);

  // What each person sees of it all, carrying on from what the Administrator set up
  const as = async (email, senior) => { const seed = JSON.parse(JSON.stringify(live)); if (senior) seed['settings/church'].seniorPastorId = senior; const x = await session(email, seed); await x.go('library/archives'); await x.page.waitForTimeout(400); return x; };
  const sees = async x => { const tx = await x.page.evaluate(() => document.body.textContent); return ['Council minutes – October', 'Contract of employment'].map(n => tx.includes(n) ? 'y' : 'n').join(''); };
  const deniedArchive = async (x, id) => x.page.evaluate(async fileId => {
    let fileDenied = false;
    try { await Store.loadFile(fileId, 0); } catch (e) { fileDenied = e.code === 'permission-denied'; }
    return Store.list('archive').length === 0 && Store.get('archive', fileId) === null && fileDenied;
  }, id);
  console.log('A Council member (Basic access):');
  s = await as('tim.jacobs@example.com');
  check((await sees(s)) === 'yn' && !!(await s.page.$('[data-act="archive:add"]')) && !!(await s.page.$('[data-act="archive:edit"]')), 'sees the Council’s minutes, not the staff contract, and can add or change records');
  check(await s.page.evaluate(id => !!Store.get('archive', id) && Store.list('archive').some(r => r.id === id), ar), 'a Council member can query the archive records allowed to them');
  await click(s, '[data-act="archive:storageinfo"]'); await s.page.waitForSelector('#modal .overlay');
  check((await s.page.textContent('#modal')).includes('Uploaded files are stored in the church’s Firestore database in South Africa.') && (await s.page.textContent('#modal')).includes('Linked files stay in their cloud folder:'), 'a Council member can open the storage information note');
  await click(s, '#modal [data-act="hub:close"]'); await s.page.waitForFunction(() => !document.querySelector('#modal .overlay'));
  await goTo(s, ar);
  check(await s.page.isVisible('[data-act="archive:preview"][data-id="' + ar + '"]'), 'a Council member can preview a record they are allowed to see');
  await click(s, '[data-act="archive:preview"][data-id="' + ar + '"]'); await s.page.waitForSelector('#modal .ar-preview-image');
  await click(s, '#modal [data-act="hub:close"]'); await s.page.waitForFunction(() => !document.querySelector('#modal .overlay'));
  check(await s.page.evaluate(async id => { try { await Store.loadArchivePreview(id, 1); return true; } catch (e) { return false; } }, ar), 'the Council member can request the restricted preview data directly');
  const [dl2] = await Promise.all([s.page.waitForEvent('download'), s.page.click('[data-act="archive:open"][data-id="' + ar + '"]')]);
  check(ctx.fs.readFileSync(await dl2.path()).equals(PNG.buffer), 'and can download them');
  await click(s, '[data-act="archive:add"]'); await s.page.waitForSelector('#ar-title');
  await fill(s, '#ar-title', 'Council filing test'); await fill(s, '#ar-date', '2026-11-13'); await s.page.setInputFiles('#ar-file', PNG);
  await save(s); await s.settle(); docs = await s.docsNow();
  const councilFile = find(docs, 'archive', d => d.title === 'Council filing test'), councilFileId = councilFile ? councilFile.split('/')[1] : '';
  check(!!councilFile && !!docs['archive/' + councilFileId + '/parts/0'] && !!docs['archivePreviews/' + councilFileId + '/parts/0'], 'a Council member can add a record and its file and preview copy');
  await s.go('leaders'); t = await s.text();
  check(t.includes('Church Council') && t.includes('Tim Jacobs') && !(await s.page.$('#lb-new')) && !(await s.page.$('[data-act="leaders:seat"]')), 'sees their own leadership group (though it is for members only), and can’t change it');
  await s.go('library'); await s.page.waitForTimeout(200);
  check(!!(await s.page.$('.lib-section [data-section="borrowed"].on')) && !!(await s.page.$('#lib-mine')), 'someone who has borrowed something opens the Library on Items I have borrowed');
  await click(s, '.lib-section [data-section="library"]'); await s.page.waitForTimeout(200);
  check(!!(await s.page.$('.lib-section [data-section="library"].on')) && !(await s.page.$('#lib-mine')) && (await s.page.url()).endsWith('#/library/all'), 'the Library tab opens the catalogue');
  await s.go('library/borrowed'); t = await s.text();
  check(/Items I have borrowed \(1\)[\s\S]*Library[\s\S]*Knowing God[\s\S]*Due/.test(t) && !!(await s.page.$('.lib-section [data-section="borrowed"].on')), '“Items I have borrowed” is a tab of its own, first, with the due date');
  check(await s.page.isVisible('#lib-mine .lib-mine-item .lib-cover') && await s.page.isVisible('#lib-mine .lib-mine-item b'), 'each borrowed item is shown with its cover (or the book icon) beside its title');
  await s.go('library/all'); t = await s.text();
  check(!(await s.page.$('#lib-mine')) && !(await s.page.$('[data-act="library:add"]')) && !(await s.page.$('#lib-out')) && /Knowing God\s*On loan/.test(t), 'the Library tab shows the catalogue – not the borrowed items or the librarian’s tools');
  check(!(await s.page.$('#lib-covers-selected')) && !(await s.page.$('[data-act="library:coversall"]')) && !(await s.page.$('[data-lib-select]')), 'regular members cannot run book cover searches or save covers');
  check(!(await s.page.$('[data-act="library:purge"]')), 'a regular member has no Purge controls');
  check(!!(await s.page.$('#lib-filter-kind')) && !!(await s.page.$('#lib-filter-title')) && !!(await s.page.$('#lib-filter-author')) && !!(await s.page.$('#lib-filter-cat')) && !(await s.page.$('#lib-filter-borrower')) && (await s.page.$$('#lib-sort option')).length === 7, 'everyone can filter and sort the catalogue while the borrower filter stays hidden');
  await select(s, '#lib-filter-kind', 'Book'); await select(s, '#lib-filter-title', 'Knowing God'); await select(s, '#lib-filter-author', 'J. I. Packer'); await select(s, '#lib-filter-cat', 'Theology'); await select(s, '#lib-filter-subcat', 'Doctrine of God');
  check(await s.page.isVisible('.lib-book[data-title="Knowing God"]') && await s.page.$$eval('.lib-book:not([hidden])', rows => rows.length) === 1, 'the catalogue filters on all four fields together');
  check(await s.page.$$eval('#lib-filter-title option', o => o.every(x => !x.value || x.value === 'Knowing God')), 'each filter offers only what the other filters leave');
  await click(s, '.lib-x[data-k="author"]');
  check((await s.page.inputValue('#lib-filter-author')) === '' && (await s.page.inputValue('#lib-filter-title')) === 'Knowing God', 'the cross clears that filter only');
  await select(s, '#lib-filter-kind', ''); await select(s, '#lib-filter-title', ''); await select(s, '#lib-filter-author', ''); await select(s, '#lib-filter-cat', ''); await select(s, '#lib-filter-subcat', '');
  await select(s, '#lib-sort', 'author');
  check(await s.page.$$eval('#lib-books .lib-book', rows => {
    const authors = rows.map(row => row.dataset.author || '');
    return authors.every((author, i) => !i || authors[i - 1].localeCompare(author, undefined, { sensitivity: 'base' }) <= 0);
  }), 'the public catalogue sorts by the selected field');
  await click(s, '[data-act="library:sortdir"]');
  check(await s.page.$$eval('#lib-books .lib-book', rows => rows.map(row => row.dataset.author || '').every((a, i, all) => !i || all[i - 1].localeCompare(a, undefined, { sensitivity: 'base' }) >= 0)) && await s.page.inputValue('#lib-sort') === 'author', 'the little button turns the order round');
  check(t.includes('Library policy') && !!(await s.page.$('[data-act="library:policyread"]')) && !(await s.page.$('[data-act="library:policy"]')), 'the policy is available from a compact link; editing stays librarian-only');
  await s.page.route('https://www.googleapis.com/books/v1/volumes**', route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ items: [{ volumeInfo: { title: 'Knowing God', authors: ['J. I. Packer'], publisher: 'Test Publisher',
      publishedDate: '1973', description: 'A book information preview.' } }] })
  }));
  await click(s, '.lib-title[data-id="' + bk + '"]');
  await s.page.waitForSelector('#modal .dlg-body');
  check((await s.page.textContent('#modal')).includes('J. I. Packer') && (await s.page.textContent('#modal')).includes('Doctrine of God'), 'tapping a title shows the item’s details');
  await click(s, '#modal [data-act="hub:close"]');
  await click(s, '.lib-title[data-id="' + bk + '"]');
  await s.page.waitForFunction(() => document.querySelector('#lib-info-results h3') && document.querySelector('#lib-info-results').textContent.includes('Test Publisher'));
  check(!!(await s.page.$('#modal a[href*="books.google.com/books?q="]')) && !!(await s.page.$('#modal a[href*="google.com/search?q="]')), 'tapping a title shows Google Books details with exact-title search fallbacks');
  await click(s, '#modal [data-act="hub:close"]');
  // Google Books busy (its shared quota used up): the details come from Open Library instead
  await s.page.unroute('https://www.googleapis.com/books/v1/volumes**');
  await s.page.route('https://www.googleapis.com/books/v1/volumes**', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ error: { message: 'Daily Limit Exceeded', errors: [{ reason: 'dailyLimitExceeded' }] } }) }));
  await s.page.route('https://openlibrary.org/search.json**', route => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' },
    body: JSON.stringify({ docs: [{ key: '/works/OL1W', title: 'Knowing God', author_name: ['J. I. Packer'], publisher: ['Open Publisher'], first_publish_year: 1973 }] }) }));
  await click(s, '.lib-title[data-id="' + bk + '"]');
  await s.page.waitForFunction(() => document.querySelector('#lib-info-results h3') && document.querySelector('#lib-info-results').textContent.includes('Open Publisher'));
  check(!!(await s.page.$('#modal a[href="https://openlibrary.org/works/OL1W"]')), 'when Google Books is busy, tapping a title shows the details from Open Library');
  await click(s, '#modal [data-act="hub:close"]');
  await click(s, '[data-act="library:policyread"]'); await s.page.waitForSelector('#modal article.lib-doc');
  check((await s.page.textContent('#modal')).includes('Items are lent for three weeks.'), 'the compact policy action opens the complete policy');
  await click(s, '#modal [data-act="hub:close"]');
  await click(s, '[data-act="library:request"][data-id="checkout-approve"]');
  await s.page.waitForSelector('#modal [data-act="library:requestsubmit"]');
  await click(s, '#modal [data-act="library:requestsubmit"]'); await s.settle();
  docs = await s.docsNow();
  const approvalPath = find(docs, 'loans', loan => loan.bookId === 'checkout-approve');
  await s.go('library/borrowed');
  check(!!approvalPath && docs[approvalPath].status === 'pending' && docs[approvalPath].personId === 'p14' &&
    docs['books/checkout-approve'].out === 1 && (await s.text()).includes('Waiting for approval'),
    'self-service checkout reserves the copy and appears as pending for the borrower');
  await s.go('library/all');
  const competing = await session('clare.jacobs@example.com', docs);
  const competingResult = await competing.page.evaluate(async () => {
    try {
      await Store.requestLibraryLoan('checkout-approve', { bookId: 'checkout-approve', title: 'Checkout approval test', personId: 'p15',
        name: 'Clare Jacobs', mobile: Store.get('people', 'p15').mobile, visitor: false, out: Hub.today(), due: '2026-12-01', back: '', note: '' });
      return 'claimed';
    } catch (e) { return 'unavailable'; }
  });
  docs = await competing.docsNow();
  check(competingResult === 'unavailable' && docs['books/checkout-approve'].out === 1 &&
    Object.keys(docs).filter(k => /^loans\//.test(k) && docs[k].bookId === 'checkout-approve').length === 1,
    'a second member cannot claim the last copy while the first request awaits verification');
  const hugeNote = await competing.page.evaluate(async () => {
    try {
      await Store.requestLibraryLoan('checkout-reject', { bookId: 'checkout-reject', title: 'x', personId: 'p15', name: 'Clare Jacobs', mobile: Store.get('people', 'p15').mobile,
        visitor: false, out: Hub.today(), due: '2026-12-01', back: '', note: 'x'.repeat(5000) });
      return 'claimed';
    } catch (e) { window.__fake.denied.length = 0; return 'refused'; }
  });
  check(hugeNote === 'refused', 'a request’s note is of a sensible size');
  await competing.close();
  const approveReview = await session('megan.smith@example.com', docs);
  await approveReview.go('home');
  await approveReview.page.waitForFunction(() => document.querySelector('#app').textContent.includes('checkout request needs verification'));
  check((await approveReview.text()).includes('checkout request needs verification'), 'the existing Home reminder notifies librarians of pending requests');
  await approveReview.go('library/all'); await approveReview.page.waitForSelector('#lib-pending [data-act="library:verify"]');
  await click(approveReview, '#lib-pending [data-act="library:verify"][data-id="' + approvalPath.split('/')[1] + '"]'); await approveReview.settle();
  docs = await approveReview.docsNow();
  check(docs[approvalPath].status === 'approved' && docs['books/checkout-approve'].out === 1, 'librarian approval converts the pending claim to an active loan');
  check(((docs['libraryStats/borrows'] || {}).n || {})['checkout-approve'] === 1, '…and counts it once as borrowed (Most borrowed)');
  await approveReview.close();
  await click(s, '[data-act="library:request"][data-id="checkout-reject"]');
  await s.page.waitForSelector('#modal [data-act="library:requestsubmit"]');
  await click(s, '#modal [data-act="library:requestsubmit"]'); await s.settle(); docs = await s.docsNow();
  const rejectionPath = find(docs, 'loans', loan => loan.bookId === 'checkout-reject');
  const rejectReview = await session('megan.smith@example.com', docs);
  await rejectReview.go('library/all'); await rejectReview.page.waitForSelector('#lib-pending [data-act="library:reject"]');
  const rejectButton = '#lib-pending [data-act="library:reject"][data-id="' + rejectionPath.split('/')[1] + '"]';
  await click(rejectReview, rejectButton); await click(rejectReview, rejectButton); await rejectReview.settle();
  docs = await rejectReview.docsNow();
  check(docs[rejectionPath].status === 'rejected' && docs['books/checkout-reject'].out === 0,
    'librarian rejection cancels the request and releases the reserved copy');
  check(!((docs['libraryStats/borrows'] || {}).n || {})['checkout-reject'], '…and a request turned down is never counted as borrowed');
  await rejectReview.close();
  await finish(s);
  console.log('The staff member a contract is about:');
  s = await as('lerato.khumalo@example.com');
  check((await sees(s)) === 'nn' && (await s.text()).includes('The church has not shared any documents here yet.'), 'a standard member sees only what the church has shared, and no archive records');
  check(!(await s.page.$('[data-act="archive:preview"]')) && await deniedPreview(s, ar) && await deniedArchive(s, ar),
  'a standard member cannot preview, query, or download archive contents directly');
  await s.go('library/all');
  check(!(await s.page.$('#lib-filter-borrower')) && !(await s.page.$('#lib-filter-since')) && !(await s.page.$('#lib-filter-before')),
    'a regular member does not see borrower or borrowed-date filters or borrower suggestions');
  await s.go('leaders'); t = await s.text();
  check(!t.includes('Church Council') && t.includes('No leadership groups yet.'), 'a members-only leadership group is hidden from everyone else');
  await finish(s);
  console.log('Someone else (Basic access), who is a librarian:');
  s = await as('megan.smith@example.com');
  check((await sees(s)) === 'nn' && !!(await s.page.$('nav a[href="#/library"]')) && !(await s.page.$('nav a[href="#/archive"]')) && (await s.text()).includes('The church has not shared any documents here yet.'), 'a librarian sees the Archives shelf (nothing shared yet), not records');
  check(await deniedPreview(s, ar) && await deniedArchive(s, ar),
    'a librarian cannot query, preview, or download archive contents directly');
  await s.go('library/all'); await s.page.waitForTimeout(400); t = await s.text();
  check(/On loan[\s\S]*Knowing God[\s\S]*Tim Jacobs/.test(t) && !!(await s.page.$('[data-act="library:add"]')) && !(await s.page.$('[data-act="library:libs"]')), 'as a librarian sees who has which book and can add books (but not name librarians)');
  check(!!(await s.page.$('#lib-filter-borrower')) && !!(await s.page.$('#lib-filter-since')),
    'a librarian can search the current borrowers and filter by date borrowed');
  await s.go('me'); t = await s.page.textContent('.me-chips');
  check(t.includes('Librarian'), 'a librarian has a Librarian chip on the Me page');
  await s.go('library/all'); await s.page.waitForTimeout(400); t = await s.text();
  check(!!(await s.page.$('[data-act="library:purge"][data-kind="loan"][data-id="' + activeLoan.split('/')[1] + '"]')), 'a librarian sees Purge on borrowed records');
  await click(s, '[data-act="library:back"][data-id="' + activeLoan.split('/')[1] + '"]'); await fill(s, '#lib-backnote', 'Cover slightly torn'); await click(s, '[data-act="library:backsave"]'); await s.settle(); docs = await s.docsNow(); t = await s.text();
  check(docs[activeLoan].back !== '' && docs[activeLoan].returnNote === 'Cover slightly torn', 'the return date and condition note are saved');
  check(docs['books/' + bk].out === 0 && /Knowing God\s*Available/.test(t), 'the returned copy is back on the shelf');
  check(!(await s.page.$('.lib-loan')), 'the librarian no longer sees the loan as outstanding');
  await click(s, '#lib-recent summary');
  check(!!(await s.page.$('[data-act="library:purge"][data-kind="loan"][data-id="' + activeLoan.split('/')[1] + '"]')), 'a librarian sees Purge on a returned loan');
  await click(s, '[data-act="library:purge"][data-kind="loan"][data-id="' + activeLoan.split('/')[1] + '"]'); await click(s, '[data-act="library:purgeconfirm"]'); await s.settle(); docs = await s.docsNow();
  check(!docs[activeLoan], 'a librarian can confirm and purge a returned loan');
  await s.page.evaluate(() => {
    Store.put('books', { id: 'purge-librarian-out-book', title: 'Librarian borrowed test', copies: 1, out: 1 });
    Store.put('loans', { id: 'purge-librarian-out', bookId: 'purge-librarian-out-book', title: 'Librarian borrowed test', personId: 'p14', name: 'Tim Jacobs', mobile: '082 000 1518', visitor: false, out: '2026-11-10', due: '2026-12-01', back: '' });
    Hub.render();
  });
  await s.settle(); await click(s, '[data-act="library:purge"][data-kind="loan"][data-id="purge-librarian-out"]'); await click(s, '[data-act="library:purgeconfirm"]'); await s.settle(); docs = await s.docsNow();
  check(!find(docs, 'loans', d => d.id === 'purge-librarian-out') && docs['books/purge-librarian-out-book'].out === 0, 'a librarian can confirm and purge an active loan');
  await s.go('library/all'); await select(s, '#lib-filter-status', 'damaged');
  await click(s, '[data-act="library:purge"][data-kind="book"][data-id="purge-librarian-removed"]'); await click(s, '[data-act="library:purgeconfirm"]'); await s.settle(); docs = await s.docsNow();
  check(!docs['books/purge-librarian-removed'] && !find(docs, 'loans', d => d.id === 'purge-librarian-history'), 'a librarian can purge a removed book and its linked history');
  await finish(s);
  console.log('A Pastor, and the Senior Pastor:');
  s = await as('pieter.vanwyk@example.com');
  check((await sees(s)) === 'nn' && (await s.text()).includes('The church has not shared any documents here yet.'), 'a Pastor who is not a Council member sees only the shelf of shared documents');
  await finish(s);
  s = await as('pieter.vanwyk@example.com', 'p03');
  check((await sees(s)) === 'nn' && (await s.text()).includes('The church has not shared any documents here yet.') && !(await s.page.$('[data-act="archive:add"]')), 'Senior Pastor status alone does not grant Archive access or editing');
  await s.go('library/all'); await s.page.waitForTimeout(300);
  check(!!(await s.page.$('[data-act="library:libs"]')) && !(await s.page.$('[data-act="library:add"]')) && !!(await s.page.$('[data-act="library:policy"]')), 'the Senior Pastor chooses the librarians and may change the policy, without being a librarian');
  await click(s, '[data-act="library:libs"]'); await fill(s, '.cg-q[data-for="lib-libs"]', 'tim jac'); await s.page.waitForTimeout(400); await click(s, '.cg-hits .cg-pick'); await s.settle();
  docs = await s.docsNow(); t = (await s.page.textContent('body')) || '';
  await fill(s, '.cg-q[data-for="lib-libs"]', 'clare'); await s.page.waitForTimeout(400); await click(s, '.cg-hits .cg-pick'); await s.settle();
  await fill(s, '.cg-q[data-for="lib-libs"]', 'kavi'); await s.page.waitForTimeout(400); await click(s, '.cg-hits .cg-pick'); await s.settle();
  docs = await s.docsNow(); t = (await s.page.textContent('body')) || '';
  check(['p17', 'p14', 'p15', 'p20'].every(id => (docs['settings/church'].librarianIds || []).includes(id)) &&
    (docs['settings/church'].librarianIds || []).length === 4 && !!docs['settings/church'].librarianReviewedAt &&
    !!(await s.page.$('.cg-q[data-for="lib-libs"]')), 'more than two librarians can be appointed and each appointment saves a review date');
  await finish(s);

  console.log('An additional librarian can use the full Library tools:');
  const kaviSeed = JSON.parse(JSON.stringify(live));
  kaviSeed['settings/church'].librarianIds = ['p17', 'p14', 'p15', 'p20'];
  kaviSeed['settings/church'].librarianReviewedAt = new Date().toISOString();
  s = await session('kavi.govender@example.com', kaviSeed); await s.go('library/all');
  check(!!(await s.page.$('[data-act="library:add"]')) && !!(await s.page.$('[data-act="library:purge"]')) && !!(await s.page.$('[data-act="library:coversselectmissing"]')), 'a fourth librarian gets the same manage, purge and cover lookup controls');
  await s.page.route('https://www.googleapis.com/books/v1/volumes**', route => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ items: [{
      volumeInfo: { title: 'Knowing God', authors: ['J. I. Packer'], industryIdentifiers: [{ type: 'ISBN_13', identifier: '9780000000004' }],
        imageLinks: { thumbnail: 'https://books.google.com/books/content?id=kavi-cover&printsec=frontcover' } }
    }] })
  }));
  await s.page.route('https://books.google.com/books/content**', route => route.fulfill({
    status: 200, contentType: 'image/png', headers: { 'Access-Control-Allow-Origin': '*' }, body: PNG.buffer
  }));
  const knowing = find(kaviSeed, 'books', b => b.title === 'Knowing God').split('/')[1];
  await click(s, '[data-act="library:coversselectmissing"]');   // shows the tick boxes
  await s.page.check('[data-lib-select="' + knowing + '"]');
  await click(s, '[data-act="library:coversselected"]');
  await s.page.waitForSelector('#modal [data-act="library:coversave"][data-id="' + knowing + '"]');
  await click(s, '#modal [data-act="library:coversave"][data-id="' + knowing + '"]'); await s.settle();
  check(!!(await s.docsNow())['covers/' + knowing], 'an assigned librarian can selectively find and save a cover');
  await click(s, '#modal [data-act="hub:close"]');
  await click(s, '[data-act="library:coversall"]');
  await s.page.waitForFunction(() => document.querySelector('#lib-cover-progress') && document.querySelector('#lib-cover-progress').textContent.includes('Search complete.'), null, { timeout: 10000 });
  check((await s.page.textContent('#modal')).includes('Knowing God'), 'an assigned librarian can run a cover search for all books');
  await click(s, '#modal [data-act="library:coverssaveall"]'); await s.settle();
  await finish(s);

  console.log('Home: What’s new and Did you know?, by access (Library switched on):');
  s = await session('kavi.govender@example.com', kaviSeed); await s.go('home');
  check(!!(await s.page.$('#tip-line .tip-open')) && (await s.page.$eval('#tip-line', e => e.getBoundingClientRect().height)) < 60 && !(await s.page.$('#tips-card .tip-text')), 'Home shows a “Did you know?” tip, on one slim line');
  await s.page.click('#tip-line [data-act="hub:tipopen"]'); await s.page.waitForSelector('#modal .tip-text');
  check((await s.page.textContent('#modal .tip-text')).length > 60 && await s.page.isVisible('#modal [data-act="hub:tipnext"]') && await s.page.isVisible('#modal [data-act="hub:tipsall"]'), 'a tap opens all of it, with Another tip and All tips');
  await click(s, '[data-act="hub:tipsall"]'); t = await s.page.textContent('#modal');
  check(t.includes('Lend button') && t.includes('Mark as damaged') && !t.includes('The church has a library'), 'a librarian is told how to lend and repair, not the members’ library tip');
  await s.page.click('#modal [data-act="hub:close"]');
  const first = await s.page.getAttribute('#tip-line', 'data-tip');
  await s.page.click('#tip-line [data-act="hub:tipopen"]'); await click(s, '[data-act="hub:tipnext"]');
  check((await s.page.getAttribute('#tip-line', 'data-tip')) !== first && (await s.page.getAttribute('#modal .tip-text', 'data-tip')) !== first, 'Another tip shows a different one');
  await s.page.click('#modal [data-act="hub:close"]');
  await click(s, '[data-act="hub:tipclose"]');
  check(!(await s.page.$('#tip-line')), 'the ✕ (Got it) hides the line');
  await s.go('rosters'); await s.go('home');
  check(!(await s.page.$('#tip-line')), '… until the next sign-in');
  await finish(s);
  s = await session('tim.jacobs@example.com', live); await s.go('home');
  await s.page.click('#tip-line [data-act="hub:tipopen"]'); await click(s, '[data-act="hub:tipsall"]'); t = await s.page.textContent('#modal');
  check(t.includes('The church has a library') && t.includes('Me page') && !t.includes('Lend button') && !t.includes('Mark as damaged') && !t.includes('Advanced search'), 'Basic access: told there is a library and that Me shows what they borrowed – nothing for librarians or staff');
  await finish(s);

  console.log('What’s new: <b> shows as bold, all other HTML stays text:');
  s = await session('tim.jacobs@example.com', live);
  await s.page.evaluate(() => { ChurchHubNews.unshift(
    { date: LeaveCore.iso(new Date()), who: ['everyone'], btn: ['Home'], text: 'Tap <b>Home</b>, <b>then look</b>. <i>Not slanted</i> <b onclick="x()">no</b>' },
    { date: LeaveCore.iso(new Date()), who: ['everyone'], text: 'A <b>bold word</b> with no buttons.' }); });
  await s.go('rosters'); await s.go('home');
  const lines = await s.page.$$eval('#tips-card .tips-news li', l => l.map(x => ({ text: x.textContent, html: x.innerHTML })));
  check(lines.length === 2 && lines[0].text === 'Tap Home, then look. <i>Not slanted</i> <b onclick="x()">no</b>' && lines[1].text === 'A bold word with no buttons.', 'no <b> is shown as text, and other HTML stays escaped');
  check(lines.length === 2 && /<b><a class="ui-name" href="#\/home">Home<\/a><\/b>/.test(lines[0].html) && lines[1].html.includes('<b>bold word</b>') && !(await s.page.$('#tips-card i, #tips-card [onclick]')), 'the line is bold, with the button name still a little button inside it');
  await finish(s);

  console.log('Six-month librarian review prompt (Administrator):');
  const reviewSeed = on(seedDocs());
  reviewSeed['settings/church'].librarianIds = ['p17', 'p14', 'p15'];
  reviewSeed['settings/church'].librarianReviewedAt = new Date(Date.now() - 181 * 86400000).toISOString();
  const reviewer = await session('linda.pillay@example.com', reviewSeed);
  await reviewer.go('home');
  check((await reviewer.text()).includes('Please review who is still a librarian'), 'the Administrator sees the due review reminder on Home');
  await reviewer.go('library/all');
  check((await reviewer.page.textContent('#modal')).includes('Review the librarians') && (await reviewer.page.textContent('#modal')).includes('Confirm All Still Active'), 'opening the Library prompts the Administrator to review the listed names');
  await click(reviewer, '[data-act="library:reviewconfirm"]'); await reviewer.settle(); docs = await reviewer.docsNow();
  const reviewedAt = Date.parse(docs['settings/church'].librarianReviewedAt);
  check(Number.isFinite(reviewedAt) && Date.now() - reviewedAt < 60000 && !(await reviewer.page.$('#modal [data-act="library:reviewconfirm"]')), 'Confirm All Still Active resets the six-month review timer');
  await reviewer.go('home');
  check(!(await reviewer.text()).includes('Please review who is still a librarian'), 'the review reminder is cleared after confirmation');
  await finish(reviewer);

  console.log('View as a librarian (Administrator):');
  const vaSeed = on(seedDocs());
  vaSeed['settings/church'].librarianIds = ['p17'];
  vaSeed['books/vaB'] = { kind: 'Book', title: 'Viewed Book', author: 'A Writer', copies: 1, out: 1 };
  vaSeed['loans/vaL'] = { bookId: 'vaB', title: 'Viewed Book', personId: 'p14', name: 'Tim Jacobs', visitor: false, out: '2026-11-01', due: '2026-11-22', back: '', note: '' };
  vaSeed['libraryChecks/summary'] = { checkedAt: new Date().toISOString(), duplicateCount: 2, authorCount: 1, duplicates: ['A · B'], authors: ['C Lewis · C. Lewis'] };
  const va = await session('linda.pillay@example.com', vaSeed); await va.go('home');
  await click(va, '[data-act="hub:viewaspick"]');
  check(await va.page.$$eval('[data-act="hub:viewas"]', b => b.map(x => x.dataset.r).includes('librarian')), 'with the Library switched on, an Administrator can view as a librarian');
  await click(va, '[data-act="hub:viewas"][data-r="librarian"]'); await va.page.waitForSelector('.viewas'); await va.settle(); await va.page.waitForTimeout(400);
  check((await va.page.textContent('.viewas')).includes('Librarian') && await va.page.evaluate(() => Store.previewLibrarian() && !Hub.can('*') && Store.preview() === 'member'),
    'the bar says Viewing as Librarian, with Church Partner access and no Administrator rights');
  check(/2 possible duplicates/.test(await va.page.textContent('#lib-checks').catch(() => '')), 'Home shows the Library checks card a librarian sees');
  check(await va.page.evaluate(() => Store.list('loans').some(l => l.id === 'vaL')), 'every loan is loaded, as for a librarian');
  await va.go('library/all');
  check((await va.text()).includes('Librarian tools'), 'the Library shows Librarian tools');
  await va.page.evaluate(() => Store.put('books', { id: 'vaNew', kind: 'Book', title: 'Not saved', copies: 1, out: 0 }, 'x')); await va.settle();
  docs = await va.docsNow();
  check(!docs['books/vaNew'], 'nothing is saved while viewing as a librarian');
  await click(va, '.viewas [data-act="hub:viewas"][data-r="admin"]'); await va.page.waitForSelector('.viewas', { state: 'detached' }); await va.settle();
  docs = await va.docsNow();
  check(await va.page.evaluate(() => !Store.previewLibrarian() && Hub.can('*')) &&
    Object.values(docs).some(d => d.action && /Started viewing Church & Trellis as librarian/.test(d.action)), 'back to Administrator, and the viewing is in the audit log');
  await finish(va);

  console.log('Terms of office, roles, co-opted members, messages to the Council and library reminders:');
  const day = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const yearsAgo = (y, plusDays) => { const d = new Date(); d.setFullYear(d.getFullYear() - y); d.setDate(d.getDate() + plusDays); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const seed2 = on(seedDocs());
  seed2['settings/church'].modules.messages = true;
  seed2['leaderBodies/lbT'] = { name: 'Church Council', open: true, termYears: 3, maxTerms: 2, breakYears: 1, memberIds: ['p14', 'p15'], names: { p14: 'Tim Jacobs', p15: 'Clare Jacobs' },
    seats: { p14: { role: 'Chair', roles: ['Chair', 'Treasurer'], title: '', portfolios: [], kind: '', from: yearsAgo(3, 60), to: '' }, p15: { role: '', roles: [], title: '', portfolios: [], kind: 'coopted', from: yearsAgo(1, 0), to: '' } }, past: [] };
  seed2['libraryPolicy/policy'] = { text: '# Borrowing\n- Three weeks at a time\n- **Return it clean**' };
  seed2['books/bT'] = { kind: 'Book', title: 'Mere Christianity', author: 'C. S. Lewis', copies: 1, out: 1 };
  seed2['loans/lnT'] = { bookId: 'bT', title: 'Mere Christianity', personId: 'p14', name: 'Tim Jacobs', mobile: '082 000 1414', visitor: false, out: day(-23), due: day(5), back: '', note: '' };
  s = await session('linda.pillay@example.com', seed2); await s.go('leaders'); t = await s.text();
  check(/terms? of office ends? soon[\s\S]*The term of Tim Jacobs on Church Council expires .*in \d+ days · Eligible to stand for another term \(Term 1 of 2\)/.test(t), 'within 120 days of expiry, the Administrator is told the date, time remaining and re-election status');
  await click(s, '.lb-panel details.cg-fold[data-k="lb-lbT:c"] > summary');
  check(/Tim Jacobs\s*Chair\s*Treasurer/.test(t) && /Clare Jacobs\s*Co-opted Member/.test(t) && t.includes('3-year terms, at most 2 terms in a row, then a 1-year break'), 'more than one role on the Council; a co-opted member; the group’s term rules');
  check((await s.page.$$('.lb-panel .term-bar')).length === 2 && /Term 1 of 2 · \d+% through · Ends/.test(t) && !!(await s.page.$('.term.soon')), 'a bar shows how far each leader is through which term');
  await click(s, '[data-act="leaders:renew"][data-id="p14"]'); await s.settle(); docs = await s.docsNow();
  check(docs['leaderBodies/lbT'].seats.p14.term === 2 && !!docs['leaderBodies/lbT'].seats.p14.termFrom && /Term 2 of 2/.test(await s.text()), 'their next term is started (the second of two)');
  await click(s, '.lb-panel details.cg-fold[data-k="lb-lbT:m"] > summary'); await click(s, '[data-act="leaders:seat"][data-id="p15"]'); await s.page.waitForSelector('#lb-role');
  await click(s, '[data-act="leaders:addrole"][data-r="Secretary"]'); await fill(s, '#lb-role', (await s.page.inputValue('#lb-role')) + ', Youth rep');
  await s.page.waitForTimeout(1300); docs = await s.docsNow();
  check((docs['leaderBodies/lbT'].seats.p15.roles || []).join() === 'Secretary,Youth rep', 'a leader’s seat saves as you go: the roles are kept before anyone presses Done');
  await click(s, '[data-act="leaders:saveseat"]'); await s.settle(); docs = await s.docsNow();
  check(docs['leaderBodies/lbT'].seats.p15.roles.join() === 'Secretary,Youth rep' && docs['leaderBodies/lbT'].seats.p15.kind === 'coopted', 'roles are chosen or typed, several at once; co-opted stays');
  await click(s, '[data-act="leaders:seat"][data-id="p15"]'); await s.page.waitForSelector('#lb-kind');
  check((await s.page.locator('#lb-kind option').allTextContents()).join('|') === 'Elected Member|Co-opted Member|Other', 'membership offers elected, co-opted and other');
  await select(s, '#lb-kind', 'other');
  check(await s.page.locator('#lb-kind-other-wrap').isVisible() && await s.page.locator('#lb-kind-other').getAttribute('required') !== null, 'Other opens a required description field');
  await click(s, '[data-act="leaders:saveseat"]'); await s.settle();
  check((await s.docsNow())['leaderBodies/lbT'].seats.p15.kind === 'coopted', 'cannot save Other without its description');
  await fill(s, '#lb-kind-other', 'Community representative');
  await click(s, '[data-act="leaders:saveseat"]'); await s.settle(); docs = await s.docsNow(); t = await s.text();
  check(docs['leaderBodies/lbT'].seats.p15.kind === 'other' && docs['leaderBodies/lbT'].seats.p15.kindOther === 'Community representative' && t.includes('Other: Community representative'), 'Other membership type and its description are saved and shown');
  await s.go('people/p/p14'); t = await s.text();
  check(t.includes('Chair, Treasurer, Elected Member · Church Council') && !!(await s.page.$('a.tag-link[href="#/leaders"]')), 'a person’s page shows their leadership role and membership type as a chip');
  await s.go('library/all'); t = await s.page.textContent('.lib-book[data-title="Mere Christianity"] .lib-loan');
  check(/Reminder due/.test(t) && t.includes('had for 23 days'), 'three weeks after it was borrowed, the librarian sees a reminder is due and how long they have had it');
  await click(s, '[data-act="library:remind"][data-id="lnT"]'); await s.page.waitForSelector('#lib-rem');
  check((await s.page.inputValue('#lib-rem')).includes('“Mere Christianity” for 23 days') && !!(await s.page.$('[data-act="library:remindsend"][data-how="wa"]')), 'the reminder names the item and the days, ready to send by WhatsApp or SMS');
  await click(s, '[data-act="library:remindsend"][data-how="app"]'); await s.settle(); docs = await s.docsNow();
  check(docs['loans/lnT'].reminded === day(0) && !/Mere Christianity\s*Reminder due/.test(await s.text()), 'sending it is noted; it isn’t due again for a week');
  await click(s, '[data-act="library:policy"]'); await s.page.waitForSelector('#lib-pol');
  await click(s, '.lib-legend > summary');
  check((await s.page.$$('.lib-legend-t tbody tr')).length === 7 && !!(await s.page.$('.lib-legend-t td.lib-doc h3')) && !!(await s.page.$('.lib-legend-t td.lib-doc i')), 'editing the policy: a legend shows what to type and how it will look');
  await click(s, '#lib-pol-prev-box > summary'); await fill(s, '#lib-pol', '# Rules\n- **One** at a time'); await s.page.waitForTimeout(400);
  check((await s.page.textContent('#lib-pol-prev h3')) === 'Rules' && (await s.page.textContent('#lib-pol-prev b')) === 'One', '…and a preview follows what is typed');
  await click(s, '#modal [data-act="hub:close"]');
  const live2 = JSON.parse(JSON.stringify(docs));
  await finish(s);

  console.log('The Senior Pastor (Rector):');
  const seed3 = JSON.parse(JSON.stringify(seed2)); seed3['settings/church'].seniorPastorId = 'p03';
  s = await session('pieter.vanwyk@example.com', seed3); await s.go('home'); t = await s.text();
  check(/The term of Tim Jacobs on Church Council expires .*in \d+ days · Eligible to stand for another term \(Term 1 of 2\)/.test(t), 'the Rector is told the expiry date, time remaining and re-election status');
  await finish(s);

  console.log('A Council member (Basic access):');
  s = await session('tim.jacobs@example.com', live2); await s.go('me'); await s.page.waitForTimeout(300); t = await s.page.textContent('.me-chips');
  check(t.includes('Chair, Treasurer, Elected Member · Church Council') && t.includes('1 library item borrowed') && !!(await s.page.$('.me-chips a[href="#/library/borrowed"]')) && !!(await s.page.$('.me-chips a[href="#/leaders"]')), 'the Me page shows their leadership role and membership type and their borrowed books as chips that open those pages');
  await s.go('home'); t = await s.text();
  check(t.includes('Friendly reminder: you have had “Mere Christianity” from the church library for 23 days') && !t.includes('The term of'), 'a friendly reminder on their To do list (terms of office are for the Administrators and the Rector)');
  await s.go('library/borrowed'); t = await s.text();
  check(/Mere Christianity[\s\S]*had for 23 days[\s\S]*Friendly reminder/.test(t), 'the Library shows how long they have had it');
  check(await s.page.isVisible('[data-act="library:policyread"]') && !(await s.page.$('#lib-policy')), 'everyone can open the compact Library policy link without a prominent policy block');
  await click(s, '[data-act="library:policyread"]'); await s.page.waitForSelector('#modal article.lib-doc');
  check(((await s.page.textContent('#modal')) || '').includes('Three weeks at a time'), '…it opens in a policy view');
  check((await s.page.textContent('#modal article.lib-doc h3')) === 'Borrowing' && (await s.page.$$('#modal article.lib-doc li')).length === 2 &&
    (await s.page.textContent('#modal article.lib-doc b')) === 'Return it clean', 'the policy is formatted: a heading, a list, bold');
  await click(s, '#modal [data-act="hub:close"]');
  await s.go('leaders'); await click(s, 'a[href="#/messages/send/leaders/lbT"]'); await s.page.waitForSelector('#ms-body');
  check((await s.page.inputValue('#ms-to')) === 'leaders/lbT', 'a Council member can message the whole Council');
  await fill(s, '#ms-body', 'Council meets on Thursday.'); await click(s, '[data-act="messages:send"]'); await s.page.waitForTimeout(300);
  const sendBtn = await s.page.$('#modal [data-act="messages:sendnow"]'); if (sendBtn) { await sendBtn.click(); } await s.settle();
  docs = await s.docsNow(); const sentKey = find(docs, 'messages', d => d.body === 'Council meets on Thursday.');
  check(!!sentKey && docs[sentKey].kind === 'leaders' && docs[sentKey].to.join() === 'p14,p15', 'it goes to everyone on the Council');
  await s.go('messages/sent'); await click(s, 'details.msg-read > summary'); t = await s.text();
  check(/Read by 0 of 1[\s\S]*Not delivered yet\s*Clare Jacobs/.test(t), 'the sender sees who has read it and who hasn’t');
  await finish(s);
  console.log('Library reviews, scores and times borrowed (the data layer – the screens come next):');
  const rv = on(seedDocs());
  rv['settings/church'].librarianIds = ['p17'];
  Object.assign(rv, { 'books/rv1': { title: 'Knowing God', copies: 2, out: 0 }, 'books/rv2': { title: 'Mere Christianity', copies: 1, out: 0 },
    'loans/rl1': { bookId: 'rv1', title: 'Knowing God', personId: 'p14', name: 'Tim Jacobs', mobile: '', visitor: false, out: '2026-03-02', due: '2026-03-23', back: '2026-03-20' },
    'loans/rl2': { bookId: 'rv1', title: 'Knowing God', personId: 'p15', name: 'Clare Jacobs', mobile: '082 000 1555', visitor: false, out: '2026-11-30', due: '2026-12-21', back: '', status: 'pending' } });
  const ev = (x, fn, arg) => x.page.evaluate(fn, arg);
  const tryIt = (x, fn, arg) => x.page.evaluate(async ([f, a]) => { try { await (0, eval)('(' + f + ')')(a); return 'ok'; } catch (e) { return e.code || e.message; } }, [fn.toString(), arg]);
  s = await session('tim.jacobs@example.com', rv); await s.go('home'); await s.page.waitForTimeout(300);
  let by = await ev(s, () => Object.keys(Store.stats().reads.by || {}));
  check(!by.includes('libraryStats') && !by.includes('bookReviews') && !by.includes('books'), 'Home reads nothing of the Library – no scores, no reviews, no books (Speed check)');
  await s.go('library/all'); await s.page.waitForFunction(() => Store.needed('books'));
  by = await ev(s, () => Store.stats().reads.by || {});
  check(by.libraryStats >= 1 && !by.bookReviews, 'opening the Library brings the two score records with the books, and no reviews');
  check(await ev(s, () => Store.reviewAllowed()) && !(await ev(s, () => Store.reviewAllowed('p16'))), 'an adult may post a review; a child may not');
  check(await tryIt(s, () => Store.reviewSave('rv1', { stars: 4, text: 'x' })) === 'words' && await tryIt(s, () => Store.reviewSave('rv1', { stars: 4, text: 'Good' }, 'p15')) === 'not-yours', 'a comment is needed, and nobody posts in someone else’s name');
  check(await ev(s, () => Store.reviewsFor('rv1').then(l => l.length)) === 0 && !(await ev(s, () => Store.stats().reads.by.bookReviews)), 'an item nobody has rated asks for no reviews at all');
  check(await ev(s, () => Store.myReview('rv1').then(r => r === null)), 'looking for one’s own review before there is one');
  await ev(s, () => Store.reviewSave('rv1', { stars: 4, text: '  A clear, warm book about who God is.  ' })); await s.settle(); docs = await s.docsNow();
  const tr = docs['bookReviews/p14~rv1'];
  check(!!tr && tr.name === 'Tim Jacobs' && tr.stars === 4 && tr.text === 'A clear, warm book about who God is.' && tr.hidden === false && tr.agreed === true && tr.notice === 1 && !!(tr.at && tr.at.seconds) &&
    JSON.stringify(docs['libraryStats/ratings'].b.rv1) === '{"s":4,"c":1}' && docs['libraryStats/ratings'].last === 'p14~rv1', 'a member posts a review under their own name, and the score moves with it');
  await ev(s, () => Store.reviewSave('rv1', { stars: 5, text: 'A clear, warm book about who God is.' })); await s.settle(); docs = await s.docsNow();
  check(docs['bookReviews/p14~rv1'].stars === 5 && JSON.stringify(docs['libraryStats/ratings'].b.rv1) === '{"s":5,"c":1}', '…changes it: 4 stars to 5 moves the score by one');
  check(await ev(s, () => { const st = Store.libraryStats(); return Library.rating(st.ratings, 'rv1').avg === 5 && typeof st.ratings.at === 'string'; }), '…and the screens see the new average (with plain times)');
  check(await ev(s, () => Store.reviewsFor('rv1').then(l => l.length === 1 && l[0].name === 'Tim Jacobs' && /^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(l[0].at))), 'the item’s reviews, with plain times');
  check(await tryIt(s, () => Store.reviewHide('p14~rv1', true, '')) === 'not-allowed', 'a member can’t hide a review');
  check(await ev(s, () => JSON.stringify(Store.borrowsCheck(Store.list('loans')))) === '{}' && !(await s.docsNow())['libraryStats/borrows'], 'a member never writes the times borrowed');
  await finish(s);

  s = await session('clare.jacobs@example.com', docs); await s.go('library/all'); await s.page.waitForFunction(() => Store.needed('books'));
  await ev(s, () => Store.reviewSave('rv1', { stars: 2, text: 'Not for me.' })); await s.settle();
  check(await ev(s, () => Store.reviewsFor('rv1', true).then(l => l.map(r => r.name).sort().join())) === 'Clare Jacobs,Tim Jacobs', 'a second member rates the same item');
  docs = await s.docsNow();
  check(JSON.stringify(docs['libraryStats/ratings'].b.rv1) === '{"s":7,"c":2}', '…and the score holds both');
  await finish(s);

  s = await session('megan.smith@example.com', docs); await s.go('library/all'); await s.page.waitForFunction(() => Store.needed('books')); await s.settle(); docs = await s.docsNow();
  check(docs['libraryStats/borrows'] && docs['libraryStats/borrows'].n.rv1 === 1 && docs['libraryStats/borrows'].since === '2026-03-02', 'a librarian’s Library fills the times borrowed from the loans on record (not the request still waiting), and since when');
  await ev(s, () => Store.reviewHide('p15~rv1', true, 'Not about the book')); await s.settle(); docs = await s.docsNow();
  check(docs['bookReviews/p15~rv1'].hidden === true && docs['bookReviews/p15~rv1'].hiddenBy === 'p17' && docs['bookReviews/p15~rv1'].hiddenWhy === 'Not about the book' &&
    JSON.stringify(docs['libraryStats/ratings'].b.rv1) === '{"s":5,"c":1}', 'a librarian hides a review: its stars stop counting');
  check(Object.values(docs).some(a => a && a.action === 'Hid a review of “Knowing God”' && a.target === 'books/rv1'), '…written in the audit log by title, without names');
  check(await ev(s, () => Store.reviewsFor('rv1').then(l => l.length === 2 && l.some(r => r.hidden === true))) && await ev(s, () => Store.reviewsHidden().then(l => l.length === 1)) &&
    await ev(s, () => Store.reviewsLatest().then(r => r.reviews.length === 2 && !r.more)), 'librarians see hidden reviews, the Hidden list and the newest reviews');
  await finish(s);

  s = await session('tim.jacobs@example.com', docs); await s.go('library/all'); await s.page.waitForFunction(() => Store.needed('books'));
  check(await ev(s, () => Store.reviewsFor('rv1').then(l => l.map(r => r.name).join())) === 'Tim Jacobs', 'members don’t see a hidden review');
  await finish(s);
  s = await session('clare.jacobs@example.com', docs); await s.go('library/all'); await s.page.waitForFunction(() => Store.needed('books'));
  check(await ev(s, () => Store.myReview('rv1').then(r => !!r && r.hidden === true)), '…but its writer does, marked hidden');
  await ev(s, () => Store.reviewSave('rv1', { stars: 3, text: 'Not for me, but well written.' })); await s.settle(); docs = await s.docsNow();
  check(docs['bookReviews/p15~rv1'].hidden === true && docs['bookReviews/p15~rv1'].stars === 3 && JSON.stringify(docs['libraryStats/ratings'].b.rv1) === '{"s":5,"c":1}', '…and may change it: it stays hidden and moves nothing');
  check(await tryIt(s, () => Store.reviewDelete('p15~rv1')) === 'hidden' && !!(await s.docsNow())['bookReviews/p15~rv1'], '…but not delete it while it is hidden (a librarian can, or a deletion request)');
  await finish(s);

  s = await session('megan.smith@example.com', docs); await s.go('library/all'); await s.page.waitForFunction(() => Store.needed('books'));
  await ev(s, () => Store.reviewHide('p15~rv1', false)); await s.settle(); docs = await s.docsNow();
  check(docs['bookReviews/p15~rv1'].hidden === false && !('hiddenBy' in docs['bookReviews/p15~rv1']) && JSON.stringify(docs['libraryStats/ratings'].b.rv1) === '{"s":8,"c":2}', 'shown again: its stars count again');
  await ev(s, () => Store.reviewDelete('p15~rv1')); await s.settle(); docs = await s.docsNow();
  check(!docs['bookReviews/p15~rv1'] && JSON.stringify(docs['libraryStats/ratings'].b.rv1) === '{"s":5,"c":1}' && Object.values(docs).some(a => a && a.action === 'Deleted a review of “Knowing God”'), 'a librarian deletes a review, with its stars, logged by title');
  await finish(s);

  s = await session('linda.pillay@example.com', docs); await s.go('library/all'); await s.page.waitForFunction(() => Store.needed('books'));
  await ev(s, () => { const p = JSON.parse(JSON.stringify(Store.get('people', 'p14'))); p.active = false; p.category = 'Former member'; Store.put('people', p, 'Marked as left (test)'); return Store.reviewsUnname('p14'); }); await s.settle(); docs = await s.docsNow();
  check(docs['bookReviews/p14~rv1'].name === '' && docs['bookReviews/p14~rv1'].former === true && docs['bookReviews/p14~rv1'].stars === 5 && JSON.stringify(docs['libraryStats/ratings'].b.rv1) === '{"s":5,"c":1}', 'someone marked as left: the name comes off their review, which stays and still counts');
  const out = await ev(s, () => Store.reviewsBy('p14').then(l => l.length));
  check(out === 1, 'their reviews are part of “everything held about them”');
  await ev(s, () => Store.reviewsForget('p14')); await s.settle(); docs = await s.docsNow();
  check(!docs['bookReviews/p14~rv1'] && JSON.stringify(docs['libraryStats/ratings'].b.rv1) === '{"s":0,"c":0}', 'when they ask for their information to be deleted, their reviews go, with their stars');
  await ev(s, () => Store.reviewSave('rv2', { stars: 3, text: 'Short and clear.' })); await s.settle();
  check(Object.keys(await s.docsNow()).some(k => /^bookReviews\/.+~rv2$/.test(k)), 'an Administrator posts a review too');
  await ev(s, () => { Store.remove('books', 'rv2', 'Purged (test)'); return Store.reviewsDropBook('rv2'); }); await s.settle(); docs = await s.docsNow();
  check(!docs['books/rv2'] && !Object.keys(docs).some(k => /^bookReviews\/.+~rv2$/.test(k)), 'an item deleted for good takes its reviews with it');
  await finish(s);

  console.log('Library stars, reviews and the Reviews tab (the screens):');
  const church = (seedDocs()['settings/church'].churchName);
  const sc = on(seedDocs());
  sc['settings/church'].librarianIds = ['p17'];
  [['sc1', 'Knowing God', 'J. I. Packer'], ['sc2', 'Mere Christianity', 'C. S. Lewis'], ['sc3', 'Alone with God', 'John MacArthur']].forEach(b => { sc['books/' + b[0]] = { title: b[1], author: b[2], kind: 'Book', copies: 2, out: 0, cat: 'Theology' }; });
  sc['libraryStats/ratings'] = { b: { sc1: { s: 13, c: 3 }, sc2: { s: 4, c: 1 } }, last: 'p20~sc1', at: '2026-12-08 10:00' };
  sc['libraryStats/borrows'] = { n: { sc1: 4, sc2: 9 }, since: '2026-03-02' };
  const rv8 = (p, n, b, st, tx, h, secs) => { sc['bookReviews/' + p + '~' + b] = Object.assign({ bookId: b, personId: p, name: n, stars: st, text: tx, agreed: true, notice: 1, hidden: false, at: { seconds: secs || 1796000000 + st * 1000, nanoseconds: 0 } }, h || {}); };
  rv8('p15', 'Clare Jacobs', 'sc1', 5, 'A clear, warm book about who God is.');
  rv8('p18', 'David Smith', 'sc1', 4, 'Slow start, then it opens up.');
  rv8('p20', 'Kavi Govender', 'sc1', 4, 'Short chapters.');
  rv8('p19', 'Sam Peters', 'sc1', 4, 'Rude words here.', { hidden: true, hiddenBy: 'p17', hiddenAt: { seconds: 1796100000, nanoseconds: 0 } });
  rv8('p21', '', 'sc2', 4, 'Honest and encouraging.', { former: true });
  sc['loans/scl1'] = { bookId: 'sc1', title: 'Knowing God', personId: 'p14', name: 'Tim Jacobs', mobile: '', visitor: false, out: '2026-03-02', due: '2026-03-23', back: '2026-03-20' };
  sc['loans/scl2'] = { bookId: 'sc1', title: 'Knowing God', personId: '', name: 'Pat Visitor', mobile: '082 000 1555', visitor: true, out: '2026-11-30', due: '2026-12-21', back: '' };
  sc['details/p25'] = Object.assign({}, sc['details/p25'], { birthDate: '2012-04-01' });   // under 18: may look, may not post
  const phone = { ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148' };
  const order = x => x.page.$$eval('.lib-book', e => e.map(r => r.dataset.id).filter(i => /^sc/.test(i)));
  const quiet = x => x.page.route('https://www.googleapis.com/books/v1/volumes**', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [] }) }));   // no outside look-up
  const openBook = async (x, id) => { await click(x, '.lib-title[data-id="' + id + '"]'); await x.page.waitForSelector('#rv-box'); await x.page.waitForFunction(() => !document.getElementById('rv-wait')); };
  const library = async x => { await x.go('library/all'); await x.page.waitForFunction(() => Store.needed('books')); await x.page.waitForSelector('.lib-book'); };
  const ratings = async x => (await x.docsNow())['libraryStats/ratings'].b;
  s = await session('tim.jacobs@example.com', sc, phone); await quiet(s); await library(s);
  let rowText = await s.page.$eval('.lib-book[data-id="sc1"]', e => e.textContent);
  check(/4\.3/.test(rowText) && /\(3\)/.test(rowText) && /Borrowed 4 times/.test(rowText) && !(await s.page.$('.lib-book[data-id="sc3"] .rv-rate')), 'the list shows each item’s stars, how many rated it and how often it was borrowed – nothing for an item nobody has rated');
  check(await s.page.$('#lib-sort option[value="borrows"]') && await s.page.$('#lib-sort option[value="rated"]'), '“Sort by” has Most borrowed and Highest rated');
  await select(s, '#lib-sort', 'borrows');
  check((await order(s)).join() === 'sc2,sc1,sc3', 'Most borrowed: the most lent first, never lent last');
  await select(s, '#lib-sort', 'rated');
  check((await order(s)).join() === 'sc1,sc2,sc3', 'Highest rated: the best rated first (a lone 4 does not beat three good ratings), unrated last');
  await select(s, '#lib-sort', 'title');
  check((await order(s)).join() === 'sc3,sc1,sc2', 'Title still sorts by title');
  check(await s.page.evaluate(() => document.documentElement.scrollWidth <= 391), 'the list fits a phone (390px) with the stars');
  await openBook(s, 'sc1');
  let box = await s.page.$eval('#rv-box', e => e.textContent), dlg = await s.page.$eval('.modal, [role="dialog"]', e => e.textContent).catch(() => box);
  check(/4\.3/.test(box) && /3 ratings/.test(box) && /Clare Jacobs/.test(box) && /David Smith/.test(box) && /Kavi Govender/.test(box) && !/Rude words/.test(box) && !/Sam Peters/.test(box), 'an item’s page shows the average, the count and the reviews – not the hidden one');
  check(!/Borrowing history/.test(await s.page.content()) && !(await s.page.$('[data-act="library:rhide"], [data-act="library:rshow"]')) && !(await s.page.$('.rv-card [data-act="library:rdelete"]')), 'a member sees no borrowing history, and no Hide or Delete on other people’s reviews');
  check(await s.page.evaluate(() => (document.querySelector('.modal, [role="dialog"]') || document.body).scrollWidth <= 391), 'an item’s page fits a phone (390px)');
  await click(s, '[data-act="library:rwrite"]'); await s.page.waitForSelector('.rv-star');
  const noticeText = await s.page.$eval('.rv-notice', e => e.textContent);
  check(noticeText === 'Your full name, your stars and your comment will be shown to everyone who signs in to Church & Trellis at ' + church + '. You can change or delete your review at any time. A librarian may hide or remove a review that is unhelpful or inappropriate. If you leave the church, your review stays but your name is taken off it.', 'the notice is shown exactly as the owner approved it, with the church’s name');
  check((await s.page.$$('.rv-star')).length === 5 && !(await s.page.$('input[type="radio"]')) && /Post with my name/.test(await s.page.textContent('[data-act="library:rpost"]')) && !/Posting as/.test(await s.page.textContent('.rv-form')), 'five tappable stars (no radio buttons), the button reads Post with my name, and no “Posting as” on one’s own sign-in');
  await click(s, '[data-act="library:rpost"]'); await s.settle();
  check(!Object.keys(await s.docsNow()).includes('bookReviews/p14~sc1'), 'nothing is posted without stars and a comment');
  await click(s, '.rv-star[data-n="4"]'); await fill(s, '#rv-text', 'x'); await click(s, '[data-act="library:rpost"]'); await s.settle();
  check(!Object.keys(await s.docsNow()).includes('bookReviews/p14~sc1') && /1 of 1000/.test(await s.page.textContent('#rv-count')), '…nor with one character; the count shows as one types');
  await fill(s, '#rv-text', 'Lovely and deep.'); await click(s, '[data-act="library:rpost"]'); await s.page.waitForSelector('#rv-box .rv-card .tag'); await s.settle(); docs = await s.docsNow();
  check(docs['bookReviews/p14~sc1'] && docs['bookReviews/p14~sc1'].stars === 4 && docs['bookReviews/p14~sc1'].name === 'Tim Jacobs' && JSON.stringify(docs['libraryStats/ratings'].b.sc1) === '{"s":17,"c":4}', 'a member posts under their own name and the item’s score moves with it');
  box = await s.page.$eval('#rv-box', e => e.textContent);
  check(/Tim Jacobs/.test(box) && /Your review/.test(box) && /Change my review/.test(box) && /4\.3/.test(box) && /4 ratings/.test(box), '…the page now shows it as theirs, with Change my review');
  await click(s, '[data-act="library:rwrite"]'); await s.page.waitForSelector('.rv-star.on');
  check((await s.page.$$('.rv-star.on')).length === 4 && (await s.page.inputValue('#rv-text')) === 'Lovely and deep.', 'Change my review opens the form filled in');
  await click(s, '.rv-star[data-n="5"]'); await click(s, '[data-act="library:rpost"]'); await s.page.waitForSelector('#rv-box .rv-card .tag'); await s.settle();
  check(JSON.stringify((await ratings(s)).sc1) === '{"s":18,"c":4}', '…changing 4 stars to 5 moves the score by one');
  await click(s, '.rv-card[data-rid="p14~sc1"] [data-act="library:rdelete"]'); await click(s, '.rv-card[data-rid="p14~sc1"] [data-act="library:rdelete"]'); await s.page.waitForFunction(() => !document.querySelector('.rv-card[data-rid="p14~sc1"]')); await s.settle(); docs = await s.docsNow();
  check(!docs['bookReviews/p14~sc1'] && JSON.stringify(docs['libraryStats/ratings'].b.sc1) === '{"s":13,"c":3}', 'a member deletes their own review (asked twice) and the score goes back');
  await click(s, '[data-act="hub:close"]'); await openBook(s, 'sc2');
  box = await s.page.$eval('#rv-box', e => e.textContent);
  check(/A former member/.test(box) && !/Thabo/.test(box), 'a review whose writer has left shows “A former member”');
  await finish(s);

  s = await session('faith.adams@example.com', sc); await quiet(s); await library(s); await openBook(s, 'sc1');
  check(/Clare Jacobs/.test(await s.page.$eval('#rv-box', e => e.textContent)) && !(await s.page.$('[data-act="library:rwrite"]')), 'someone under 18 sees the stars and reviews but has no Write a review button');
  await finish(s);

  s = await session('sam.peters@example.com', sc); await quiet(s); await library(s); await openBook(s, 'sc1');
  check(!/Rude words/.test(await s.page.$eval('#rv-box', e => e.textContent)), 'a writer whose review is hidden does not see it among the others');
  await click(s, '[data-act="library:rwrite"]'); await s.page.waitForSelector('.rv-star');
  check(/A librarian has hidden this review\. You can change it, or ask a librarian to remove it\. It is deleted after 90 days\./.test(await s.page.textContent('.rv-form')) && !(await s.page.$('[data-act="library:rdelete"]')) && (await s.page.inputValue('#rv-text')) === 'Rude words here.', 'their own hidden review: the form says so, is filled in, and has no Delete button');
  await fill(s, '#rv-text', 'Rude words removed.'); await click(s, '[data-act="library:rpost"]'); await s.settle(); docs = await s.docsNow();
  check(docs['bookReviews/p19~sc1'].hidden === true && docs['bookReviews/p19~sc1'].text === 'Rude words removed.' && JSON.stringify(docs['libraryStats/ratings'].b.sc1) === '{"s":13,"c":3}', 'they can change it, it stays hidden, and it still does not count');
  await finish(s);

  s = await session('megan.smith@example.com', sc, phone); await quiet(s); await library(s);
  check(!!(await s.page.$('nav.lib-section .rv-dot')), 'a librarian’s Reviews tab has a dot when something was rated since they last looked');
  await openBook(s, 'sc1');
  box = await s.page.$eval('#rv-box', e => e.textContent);
  check(/Sam Peters/.test(box) && /Hidden/.test(box), 'a librarian sees the hidden review, marked Hidden');
  const hist = await s.page.$eval('.rv-hist', e => { e.open = true; return e.textContent; });
  check(/Borrowing history/.test(hist) && /Tim Jacobs/.test(hist) && /Pat Visitor/.test(hist) && /Out now/.test(hist) && /Visitor/.test(hist) && /Names are kept for a year/.test(hist), 'a librarian sees the borrowing history: names and dates, who has it now, and how long names are kept');
  await click(s, '.rv-card[data-rid="p15~sc1"] [data-act="library:rhide"]'); await fill(s, '#rv-why', 'Not about the book'); await click(s, '[data-act="library:rhidego"]'); await s.page.waitForSelector('.rv-card[data-rid="p15~sc1"].hid'); await s.settle(); docs = await s.docsNow();
  check(docs['bookReviews/p15~sc1'].hidden === true && docs['bookReviews/p15~sc1'].hiddenWhy === 'Not about the book' && JSON.stringify(docs['libraryStats/ratings'].b.sc1) === '{"s":8,"c":2}' && /4\.0/.test(await s.page.$eval('#rv-box', e => e.textContent)), 'a librarian hides a review: its stars stop counting and the average changes at once');
  await click(s, '.rv-card[data-rid="p15~sc1"] [data-act="library:rshow"]'); await s.page.waitForSelector('.rv-card[data-rid="p15~sc1"]:not(.hid)'); await s.settle(); docs = await s.docsNow();
  check(docs['bookReviews/p15~sc1'].hidden === false && JSON.stringify(docs['libraryStats/ratings'].b.sc1) === '{"s":13,"c":3}', '…Show again counts it again');
  await click(s, '.rv-card[data-rid="p19~sc1"] [data-act="library:rdelete"]'); await click(s, '.rv-card[data-rid="p19~sc1"] [data-act="library:rdelete"]'); await s.page.waitForFunction(() => !document.querySelector('.rv-card[data-rid="p19~sc1"]')); await s.settle(); docs = await s.docsNow();
  check(!docs['bookReviews/p19~sc1'] && JSON.stringify(docs['libraryStats/ratings'].b.sc1) === '{"s":13,"c":3}', 'a librarian deletes a hidden review (asked twice); the score stays as it was');
  await click(s, '[data-act="hub:close"]');
  await click(s, '[data-act="library:section"][data-section="reviews"]'); await s.page.waitForSelector('#rv-tab-list .rv-card');
  let tab = await s.page.$eval('#rv-tab', e => e.textContent);
  check(/Clare Jacobs/.test(tab) && /On\s*Knowing God/.test(tab) && /Newest/.test(tab) && /Hidden/.test(tab), 'the Reviews tab lists the newest reviews with the item each is about');
  await click(s, '[data-act="library:rfilter"][data-f="hidden"]'); await s.page.waitForSelector('#rv-tab-hint:not([hidden])'); await s.page.waitForFunction(() => document.querySelector('#rv-tab-list').textContent.includes('Nothing is hidden'));
  check(/90 days/.test(await s.page.textContent('#rv-tab-hint')), 'the Hidden filter says hidden reviews are deleted after 90 days (and shows a friendly message when none are hidden)');
  await library(s);
  check(!(await s.page.$('nav.lib-section .rv-dot')), '…and the dot goes once they have looked');
  check(await s.page.evaluate(() => document.documentElement.scrollWidth <= 391), 'the librarian’s list fits a phone (390px)');
  await s.page.setViewportSize({ width: 390, height: 844 }); await s.page.evaluate(() => { I18n.set('xh'); Store.pref('lang', 'xh'); Hub.render(); }); await s.page.waitForFunction(() => document.querySelector('.page-head h1') && document.querySelector('.page-head h1').textContent.includes('Ithala'));
  check(await s.page.evaluate(() => { const a = document.querySelector('.page-head .btn.main'), m = document.querySelector('.page-head .lib-tools > summary'); return !!a && !!m && Math.abs(a.getBoundingClientRect().top - m.getBoundingClientRect().top) < 4 && m.textContent.trim().length > 0; }), 'in isiXhosa, Add to the library and ☰ (its name still read out) stand on one row on a phone');
  await s.page.evaluate(() => { I18n.set('en'); Store.pref('lang', 'en'); Hub.render(); });
  await finish(s);

  // Load more, and the Same book warning
  const more = JSON.parse(JSON.stringify(sc));
  for (let i = 0; i < 22; i++) rv8('p20', 'Kavi Govender', 'ex' + i, 3, 'Review number ' + i, {}, 1797000000 + i);
  more['books/sc5'] = { title: 'Knowing God', author: 'J. I. Packer', kind: 'Book', copies: 1, out: 0 };
  more['libraryStats/ratings'].b.sc5 = { s: 6, c: 2 };
  Object.keys(sc).filter(k => k.startsWith('bookReviews/p20~ex')).forEach(k => { more[k] = sc[k]; });
  s = await session('megan.smith@example.com', more); await quiet(s); await s.go('library/reviews'); await s.page.waitForSelector('#rv-tab-list .rv-card');
  check((await s.page.$$('#rv-tab-list .rv-card')).length === 20 && !(await s.page.$('#rv-tab-more[hidden]')), 'the Reviews tab shows 20 at first, with Load more');
  await click(s, '[data-act="library:rmore"]'); await s.page.waitForFunction(() => document.querySelectorAll('#rv-tab-list .rv-card').length > 20);
  check((await s.page.$$('#rv-tab-list .rv-card')).length > 20, '…Load more brings the next ones');
  await library(s); await click(s, '[data-act="library:duplicates"]'); await s.page.waitForSelector('[data-act="library:duplicatesame"]'); await click(s, '[data-act="library:duplicatesame"]');
  check(/will no longer show/.test(await s.page.$eval('.lib-merge', e => e.textContent)), 'the Same book dialog warns, before anything changes, that the other item’s reviews will no longer show');
  await finish(s);

  // Where "See the names of Church Partners" is off, an attendee sees the stars and how many rated, but not the reviews – and the screen doesn't ask for them
  const off = JSON.parse(JSON.stringify(sc)); off['settings/church'].attendeeCan = ['write'];
  s = await session('jason.naidoo@example.com', off); await quiet(s); await library(s);
  await openBook(s, 'sc1');
  box = await s.page.$eval('#rv-box', e => e.textContent);
  check(/4\.3/.test(box) && /3 ratings/.test(box) && !/Clare Jacobs|David Smith|Kavi Govender|A clear, warm book/.test(box) && /shown only to church members/.test(box), 'an attendee, with the names switch off, sees the stars and the count but no reviews or names, and is told why');
  check((await s.page.evaluate(() => Store.stats().reads.by.bookReviews || 0)) <= 1, '…only their own review is looked for (one read), not everyone’s – nothing is refused (checked below)');
  await finish(s);

  // The database no longer proves the averages (library-stars-simpler): the phone that opens an item's reviews puts its stars right
  console.log('Library stars that are wrong are put right:');
  const secs = ago => ({ seconds: Math.round(Date.now() / 1000) - ago, nanoseconds: 0 });
  const starSeed = (b, ago) => { const d = JSON.parse(JSON.stringify(sc)); d['libraryStats/ratings'] = { b, last: 'p20~sc1', at: secs(ago === undefined ? 900 : ago) }; return d; };
  const seenReads = x => ev(x, () => { const r = Store.stats().reads.by; return { reviews: r.bookReviews || 0, stats: r.libraryStats || 0 }; });
  const starWrites = x => ev(x, () => window.__fake.writes.filter(w => w.some(p => /libraryStats\/ratings$/.test(p))).length);
  const right = '{"s":13,"c":3}';   // sc1: Clare 5, David 4, Kavi 4; Sam's is hidden
  s = await session('tim.jacobs@example.com', starSeed({ sc1: { s: 500, c: 10 }, sc2: { s: 9, c: 1 }, sc3: { s: 3, c: 2 } })); await quiet(s); await library(s);
  rowText = await s.page.$eval('.lib-book[data-id="sc1"]', e => e.textContent);
  check(/5\.0/.test(rowText) && !/50/.test(rowText) && /4\.0|5\.0/.test(await s.page.$eval('.lib-book[data-id="sc2"]', e => e.textContent)), 'a spoilt score never shows more than 5 stars');
  check(await starWrites(s) === 0, '…and looking at the list writes nothing');
  await openBook(s, 'sc1'); await s.settle(); let rs = await ratings(s);
  check(JSON.stringify(rs.sc1) === right && (await s.docsNow())['libraryStats/ratings'].last === 'fix~sc1', 'a member opens an item whose stars are wrong: they are put right from its reviews (a hidden one never counts)');
  check(JSON.stringify(rs.sc2) === '{"s":9,"c":1}' && JSON.stringify(rs.sc3) === '{"s":3,"c":2}' && await starWrites(s) === 1, '…that item only, in one write');
  check(await ev(s, () => Library.rating(Store.libraryStats().ratings, 'sc1').avg) === 4.3, '…and the screens have the right average');
  await ev(s, () => Store.reviewsFor('sc1', true)); await ev(s, () => Store.reviewsFor('sc1', true)); await s.settle();
  check(await starWrites(s) === 1, '…looking again writes nothing more');
  await finish(s);

  s = await session('tim.jacobs@example.com', starSeed({ sc1: { s: 13, c: 3 }, sc2: { s: 4, c: 1 } })); await quiet(s); await library(s);
  let was = await seenReads(s); await openBook(s, 'sc1'); await s.settle(); let nowR = await seenReads(s);
  check(nowR.reviews - was.reviews === 3 && nowR.stats === was.stats && await starWrites(s) === 0, 'when they agree nothing is written, and opening an item’s reviews costs one read for each review, as before (' + (nowR.reviews - was.reviews) + ' and ' + (nowR.stats - was.stats) + ')');
  await finish(s);

  // Left alone: changed in the last 2 minutes, changed since this phone looked, 50 reviews or more, "View as", a refusal
  const asIs = '{"s":9,"c":9}';
  s = await session('tim.jacobs@example.com', starSeed({ sc1: { s: 9, c: 9 } }, 30)); await library(s);
  await ev(s, () => Store.reviewsFor('sc1')); await s.settle();
  check(JSON.stringify((await ratings(s)).sc1) === asIs && await starWrites(s) === 0, 'a score changed in the last 2 minutes is left alone');
  await finish(s);
  s = await session('tim.jacobs@example.com', starSeed({ sc1: { s: 9, c: 9 } })); await library(s);
  await ev(s, at => { window.__fake.docs['libraryStats/ratings'].at = at; return Store.reviewsFor('sc1'); }, secs(300)); await s.settle();
  check(JSON.stringify((await ratings(s)).sc1) === asIs && await starWrites(s) === 0, '…and so is one that changed after this phone last heard of it');
  await finish(s);
  const many = starSeed({ sc3: { s: 9, c: 9 }, sc2: { s: 9, c: 9 } });
  for (let i = 0; i < 50; i++) { many['bookReviews/pm' + i + '~sc3'] = Object.assign({}, sc['bookReviews/p20~sc1'], { bookId: 'sc3', personId: 'pm' + i, name: 'Made Up' + i }); if (i < 48) many['bookReviews/pm' + i + '~sc2'] = Object.assign({}, many['bookReviews/pm' + i + '~sc3'], { bookId: 'sc2' }); }
  s = await session('tim.jacobs@example.com', many); await library(s);
  await ev(s, () => Store.reviewsFor('sc3')); await s.settle();
  check(JSON.stringify((await ratings(s)).sc3) === asIs && await starWrites(s) === 0, '…and one with 50 reviews or more, as they may not all have come');
  await ev(s, () => Store.reviewsFor('sc2')); await s.settle();
  check(JSON.stringify((await ratings(s)).sc2) === '{"s":196,"c":49}', '…while 49 are all of them');
  await finish(s);
  s = await session('linda.pillay@example.com', starSeed({ sc1: { s: 9, c: 9 } })); await library(s);
  await ev(s, () => { Store.preview('member'); }); await s.page.waitForFunction(() => Store.preview() === 'member' && Store.needed('books') && Library.rating(Store.libraryStats().ratings, 'sc1').count === 9);
  const viewed = await ev(s, () => Store.reviewsFor('sc1').then(l => l.length)); await s.settle();
  check(viewed === 3 && JSON.stringify((await ratings(s)).sc1) === asIs && await starWrites(s) === 0, '“View as” shows the reviews and puts nothing right');
  await finish(s);
  s = await session('tim.jacobs@example.com', starSeed({ sc1: { s: 9, c: 9 } })); await quiet(s); await library(s);
  await ev(s, () => { window.__fake.failWrite = /libraryStats\/ratings/; }); await openBook(s, 'sc1'); await s.settle();
  check(/Clare Jacobs/.test(await s.page.$eval('#rv-box', e => e.textContent)) && !(await s.page.$('.toast.err, .toast.bad')) && !/could not|couldn’t/i.test(await s.page.evaluate(() => [...document.querySelectorAll('.toast')].map(t => t.textContent).join())), 'a repair that is refused is quiet: the reviews show as usual');
  await finish(s);

  // A librarian's phone holds hidden reviews too: they don't count, and a score that was wiped comes back
  s = await session('megan.smith@example.com', starSeed({ sc1: { s: 17, c: 4 }, sc2: { s: 4, c: 1 } })); await library(s);
  await ev(s, () => Store.reviewsFor('sc1')); await s.settle(); rs = await ratings(s);
  check(JSON.stringify(rs.sc1) === right && JSON.stringify(rs.sc2) === '{"s":4,"c":1}', 'a librarian’s phone puts right a score that counted a hidden review');
  await finish(s);
  const wiped = starSeed({}); delete wiped['libraryStats/ratings'];
  s = await session('megan.smith@example.com', wiped); await library(s);
  await ev(s, () => Store.reviewsFor('sc1')); await s.settle();
  check(JSON.stringify(await ratings(s)) === '{"sc1":' + right + '}', '…and makes the record again when it isn’t there');
  await finish(s);
  /* ---------- The whole church: one document the church shares with everyone who signs in (16 Dec 2026) ---------- */
  console.log('Archives: a document shared with the whole church:');
  const wcSeed = on(seedDocs());
  wcSeed['archive/wc1'] = { title: 'Church constitution', cat: 'minutes', date: '2026-10-13', access: 'church', link: 'https://example.org/constitution', _at: 1 };
  wcSeed['leaderBodies/lbW'] = { name: 'Church Council', open: true, memberIds: ['p14'], names: { p14: 'Tim Jacobs' }, seats: { p14: { role: 'Chair', roles: ['Chair'], title: '', portfolios: [], kind: '', from: '2024-01-01', to: '' } }, past: [] };
  wcSeed['archive/wc2'] = { title: 'Staff contract', cat: 'contracts', date: '2026-10-14', access: 'admin', link: 'https://example.org/contract', _at: 1 };
  // Linda (Administrator) shares a new document with the whole church: asked first
  s = await session('linda.pillay@example.com', wcSeed); await s.go('archive');
  check(/The whole church/.test(await s.page.textContent('#ar-results')) && !!(await s.page.$('[data-act="archive:edit"][data-id="wc1"]')), 'an Administrator sees the “The whole church” tag and can change it');
  await click(s, '[data-act="archive:add"]'); await s.page.waitForSelector('#ar-title');
  check((await s.page.$$eval('#ar-access option', o => o.map(x => x.value))).includes('church'), '“The whole church” is offered to an Administrator in Who can see it');
  await fill(s, '#ar-title', 'Parking plan'); await fill(s, '#ar-date', '2026-10-13'); await fill(s, '#ar-link', 'https://example.org/parking');
  await select(s, '#ar-access', 'church'); await click(s, '[data-act="archive:save"]');
  await s.page.waitForSelector('#ar-check:not([hidden])');
  check(/Everyone who signs in will be able to read Parking plan\./.test(await s.page.textContent('#ar-check')), 'sharing with the whole church asks first, naming the document');
  check(!!(await s.page.$('#ar-foot [data-act="archive:save"][data-sure]')) && !(await s.page.$('#ar-noask')), '…with Share with the whole church, and no way to switch the question off');
  await click(s, '#ar-foot [data-act="archive:save"][data-sure]'); await s.settle();
  docs = await s.docsNow(); check(!!find(docs, 'archive', d => d.title === 'Parking plan' && d.access === 'church'), '…and then it is saved for the whole church');
  await finish(s);
  // a folder never offers it
  s = await session('linda.pillay@example.com', wcSeed); await s.go('archive');
  const FOLDER = '.page-head [data-act="archive:newfolder"]', folderBtn = await s.page.$(FOLDER); await s.settle();
  if (folderBtn) { await click(s, FOLDER);   // it is behind the ☰
    await s.page.waitForTimeout(300); const opts = await s.page.$$eval('#modal select option', o => o.map(x => x.value)); check(!opts.includes('church'), 'a folder’s “Who can see new documents in it” never offers “The whole church”'); }
  await finish(s);
  // a Council member can open it but not change it
  s = await session('tim.jacobs@example.com', wcSeed); await s.go('library/archives'); await s.page.waitForTimeout(400); await goTo(s, 'wc1'); await s.page.waitForTimeout(300);
  check(/The whole church/.test(await s.text()) && !(await s.page.$('[data-act="archive:edit"][data-id="wc1"]')) && !(await s.page.$('[data-act="archive:delete"][data-id="wc1"], [data-act="archive:del"][data-id="wc1"]')), 'a Council member sees a whole-church document, with no edit or delete on it');
  await finish(s);
  // a Church Partner and an attendee see only the shared document, on Library → Archives
  for (const who of ['sipho.dlamini@example.com', 'jason.naidoo@example.com']) {
    s = await session(who, wcSeed); await s.go('library'); await s.page.waitForSelector('[data-act="library:section"][data-section="archives"]');
    check(!(await s.page.$('[data-act="library:section"][data-section="archives"] .lock, [data-act="library:section"][data-section="archives"][disabled]')), 'the Archives tab has no lock for ' + who.split('.')[0]);
    await s.page.click('[data-act="library:section"][data-section="archives"]'); await s.page.waitForFunction(() => /Documents the church has shared/.test(document.body.textContent)); await s.page.waitForFunction(() => Store.needed('archive')).catch(() => {});
    t = await s.text();
    check(/Church constitution/.test(t) && !/Staff contract/.test(t) && !(await s.page.$('[data-act="archive:add"]')) && !(await s.page.$('[data-act="archive:edit"]')), '…and the page lists only the shared document, with no add or edit (' + who.split('.')[0] + ')');
    await finish(s);
  }
  const bareSeed = on(seedDocs());
  s = await session('jason.naidoo@example.com', bareSeed); await s.go('library'); await s.page.click('[data-act="library:section"][data-section="archives"]'); await s.page.waitForFunction(() => Store.needed('archive')).catch(() => {});
  check(/The church has not shared any documents here yet\./.test(await s.text()), 'with nothing shared, it says so in one friendly line');
  await finish(s);

  console.log('Archives tab: only for someone who has something to open there:');
  s = await session('linda.pillay@example.com', wcSeed); await s.go('library/archives'); await s.page.waitForFunction(() => Store.settings().archiveShared === true, null, { timeout: 10000 }); await s.settle();
  check(true, 'an Administrator’s app notes that something is shared with everyone');
  await goTo(s, 'wc1'); await click(s, '[data-act="archive:del"][data-id="wc1"]'); await click(s, '#modal [data-act="archive:delyes"]'); await s.settle();
  let now = await s.docsNow();
  const others = Object.keys(now).filter(k => /^archive\/[^/]+$/.test(k) && now[k].access === 'church');
  for (const k of others) { const id = k.split('/')[1]; await goTo(s, id); await click(s, '[data-act="archive:del"][data-id="' + id + '"]'); await click(s, '#modal [data-act="archive:delyes"]'); await s.settle(); }
  now = await s.docsNow();
  check(now['settings/church'].archiveShared === false, '…and that nothing is, once the last shared document has gone');
  await finish(s);
  s = await session('jason.naidoo@example.com', now); await s.go('library/all'); await s.page.waitForSelector('main h1');
  check(!(await s.page.$('[data-act="library:section"][data-section="archives"]')), 'someone with nothing to open there is not offered Archives on the Library menu');
  await finish(s);
  s = await session('tim.jacobs@example.com', now); await s.go('library/all'); await s.page.waitForSelector('[data-act="library:section"][data-section="archives"]');
  check(true, 'a Council member still is');
  await finish(s);

  console.log('The church’s own loan period:');
  const loanSeed = on(seedDocs()); loanSeed['settings/church'].librarianIds = ['p17']; loanSeed['settings/church'].librarianReviewedAt = new Date().toISOString();
  loanSeed['books/lp1'] = { kind: 'Book', title: 'Loan period book', author: '', cat: '', subcat: '', copies: 1, out: 0, how: '', from: '', acquired: '', shelf: '', isbn: '', note: '', createdAt: '2026-10-01 08:00', updatedAt: '2026-10-01 08:00' };
  s = await session('megan.smith@example.com', loanSeed); await s.go('library/all'); await s.page.waitForSelector('.lib-book', { state: 'attached' });
  check(!(await s.page.$('[data-act="library:period"]')), 'a librarian who isn’t an Administrator is not offered Loan period (the church’s settings are not theirs to change)');
  await finish(s);
  s = await session('linda.pillay@example.com', loanSeed); await s.page.setViewportSize({ width: 390, height: 844 }); await s.go('library/all'); await s.page.waitForSelector('.lib-book', { state: 'attached' });
  await click(s, '[data-act="library:period"]'); await s.page.waitForSelector('#modal .lib-periods');
  check(await s.page.getAttribute('.lib-periods [data-n="21"]', 'aria-pressed') === 'true' && await s.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'the loan period starts at three weeks, as before');
  await click(s, '.lib-periods [data-n="14"]'); await click(s, '[data-act="library:periodsave"]'); await s.settle();
  check((await s.docsNow())['settings/church'].libraryLoanDays === 14, 'an Administrator sets two weeks');
  await click(s, '[data-act="library:lend"][data-id="lp1"]'); await s.page.waitForSelector('#lib-due');
  const due14 = await s.page.evaluate(() => Library.addDays(Hub.today(), 14));
  check(await s.page.inputValue('#lib-due') === due14, 'a new loan is due two weeks from today');
  await finish(s);

  console.log('How many items the Library list shows:');
  const manySeed = on(seedDocs());
  for (let i = 0; i < 75; i++) manySeed['books/many' + String(i).padStart(2, '0')] = { kind: 'Book', title: 'Shelf book ' + String(i).padStart(2, '0'), author: '', cat: '', subcat: '', copies: 1, out: 0, how: '', from: '', acquired: '', shelf: '', isbn: '', note: '', createdAt: '2026-10-01 08:00', updatedAt: '2026-10-01 08:00' };
  s = await session('tim.jacobs@example.com', manySeed); await s.page.setViewportSize({ width: 390, height: 844 });
  const openList = async () => { await s.go('library/all'); await s.page.waitForSelector('.lib-book', { state: 'attached' }); await s.settle(); };
  const shelf = () => s.page.evaluate(() => ({ drawn: document.querySelectorAll('.lib-book').length, all: +document.getElementById('lib-count').textContent.match(/\d+/)[0], chosen: document.getElementById('lib-show').value,
    more: (document.querySelector('#lib-more button') || {}).textContent || '', end: (document.getElementById('lib-show-end') || {}).value || '', wide: document.documentElement.scrollWidth > window.innerWidth }));
  await openList(); let n = await shelf();
  check(n.all >= 75 && n.drawn === 20 && n.chosen === '20' && /^Show 20 more/.test(n.more) && !n.wide, 'everyone starts with 20, and Show 20 more');
  await s.page.selectOption('#lib-show', '50'); n = await shelf();
  check(n.drawn === 50 && n.more.startsWith('Show ' + Math.min(50, n.all - 50) + ' more'), '50: fifty are drawn, and the button adds up to 50');
  await s.page.click('[data-act="library:more"]'); n = await shelf();
  check(n.drawn === Math.min(100, n.all), 'Show more adds the next ones');
  await s.page.selectOption('#lib-show', 'all'); n = await shelf();
  check(n.drawn === n.all && !n.more && n.end === 'all', 'All: everything is drawn, no button, and the box is still under the list');
  await s.page.selectOption('#lib-show-end', '20'); n = await shelf();
  check(n.drawn === 20 && n.chosen === '20' && n.end === '20', 'the box under the list: 20 starts again from the top, and the box above agrees');
  await s.page.click('[data-act="library:more"]'); await s.page.selectOption('#lib-show-end', '50'); n = await shelf();
  check(n.drawn === 50 && n.chosen === '50', '…50 keeps what is there and adds up to fifty');
  await s.page.selectOption('#lib-show-end', 'all'); n = await shelf();
  check(n.drawn === n.all && n.chosen === 'all', '…and All draws everything');
  await s.page.fill('#lib-filter-q', 'shelf book 07'); await s.page.waitForFunction(() => document.querySelectorAll('.lib-book').length === 1);
  check((await shelf()).all === 1, 'with All, the search follows after a pause in the typing');
  await s.page.fill('#lib-filter-q', '');
  await s.page.reload(); await s.page.waitForSelector('.app'); await openList(); n = await shelf();
  check(n.chosen === 'all' && n.drawn === n.all, 'the choice is remembered on this device');
  check(await s.page.evaluate(() => Store.pref('libShow_p14') === 'all' && !Store.pref('libShow_p15')), '…for this person only');
  await finish(s);
};
