/* Church & Trellis – browser test, part: the demo as every role, then an Administrator going through every page (settings, leave, people, households, rosters).
 * One part of tests/app.test.js, which starts the browser and runs every part in turn: node tests/app.test.js */
'use strict';
module.exports = async function (ctx) {
  const { check, demo, fillHome, finish, seedDocs, session, tour } = ctx;
  console.log('Demo:');
  for (const [who, id] of [['admin', 'p01'], ['pastor', 'p02'], ['kids', 'p04'], ['rosters', 'p05'], ['member', 'p14']]) await demo(who, id);

  /* ---------- Administrator ---------- */
  console.log('Administrator (Linda):');
  let s = await session('linda.pillay@example.com', seedDocs());
  check(!!(await s.page.$('.app')), 'signs in and sees the app');
  check(!(await s.page.$('.demo')), 'no demo banner when live');
  await tour(s, 'admin');
  await s.go('words'); await s.page.waitForSelector('#langs-note', { timeout: 8000 }).catch(() => {});
  const langsNote = (await s.page.textContent('#langs-note').catch(() => '')) || '';
  check(/21 extra languages/.test(langsNote) && !/Claude/.test(langsNote), 'Translations tells an Administrator that the extra languages still need translating');
  await s.go('home'); await s.settle(); check(!/Not every language is up to date/.test(await s.text()), '…and Home does not');
  await s.go('people/p/p19'); await s.page.click('[data-act="people:edit"]'); await fillHome(s); await s.page.selectOption('#pf-role', 'rosters'); await s.page.click('[data-act="people:save"]');
  await s.settle();
  let docs = await s.docsNow();
  check(docs['roles/sam.peters@example.com'] && docs['roles/sam.peters@example.com'].role === 'rosters' && docs['roles/sam.peters@example.com'].personId === 'p19', 'giving Sam “Roster coordinator” access writes the access list');
  await s.go('people/p/p27'); await s.page.click('[data-act="people:edit"]'); await fillHome(s); await s.page.selectOption('#pf-role', 'none'); await s.page.click('[data-act="people:save"]');
  check((await s.page.textContent('#pf-err')).includes('marital') && await s.page.isVisible('#pf-marital-f .field-err') && await s.page.evaluate(() => { var a = document.activeElement; return !!a && !!a.closest('#pf-marital-f'); }), 'marital status must be chosen for adults: the message sits under the box and the cursor is in it');
  await s.page.selectOption('#pf-marital', 'Not known'); await s.page.click('[data-act="people:save"]'); await s.settle();
  docs = await s.docsNow(); check(!docs['roles/ruth.daniels@example.com'], 'choosing “No access” removes their sign-in');
  check(docs['details/p27'].maritalStatus === 'Not known' && !docs['people/p27'].maritalStatus, 'marital status is kept with the private details (not the contact card)');
  // Staff details: make Sam a Support Staff member
  await s.go('people/p/p19'); await s.page.click('[data-act="people:edit"]'); await fillHome(s); await s.page.check('#pf-staff'); await s.page.click('[data-act="people:save"]');
  check((await s.page.textContent('#pf-err')).includes('staff category'), 'staff need a category and start date');
  await s.page.selectOption('#pf-scat', 'Support Staff'); await s.page.fill('#pf-sstart', '2026-07-01');
  await s.page.uncheck('#pf-sw-same'); await s.page.check('.pf-sw[value="Mon"]'); await s.page.check('.pf-sw[value="Tue"]');
  await s.page.click('[data-act="people:save"]'); await s.settle();
  docs = await s.docsNow();
  check(docs['details/p19'].staff && docs['details/p19'].staff.category === 'Support Staff' && docs['details/p19'].staff.workDays === 'Mon, Tue' && docs['people/p19'].category === 'Church Partner', 'Administrator can mark someone as staff (category, start date, own working days); they stay a Church Partner');
  await s.go('leave/team'); check((await s.text()).includes('Sam Peters'), 'new staff member appears in Leave team balances');
  // Leave settings
  await s.go('leave/settings/terms');
  await s.page.click('[data-act="leave:addterm"]');
  const tr = (await s.page.$$('.ls-term')).pop();
  await (await tr.$('.ls-tn')).fill('Term 1 2027'); await (await tr.$('.ls-ts')).fill('2027-01-14'); await (await tr.$('.ls-te')).fill('2027-03-27');
  await s.page.waitForTimeout(1200); await s.settle();
  docs = await s.docsNow(); check(docs['leave/config'].terms.some(t => t.name === 'Term 1 2027' && t.end === '2027-03-27'), 'school terms can be added');
  await s.page.click('#lv-sec-cats > summary');
  const supportRow = await s.page.$('#ls-levels .ls-level:has(.ls-title b:text-is("Support Staff"))');
  await (await supportRow.$('.ls-ent[data-code="SSL"]')).fill('22'); await s.page.waitForTimeout(1200); await s.settle();
  docs = await s.docsNow(); check(docs['leave/config'].levels.find(l => l.level === 'Support Staff').ent.SSL === 22, 'allowances per category can be changed');
  await s.page.click('#lv-sec-hols > summary');
  await s.page.waitForTimeout(100); check(await s.page.evaluate(() => document.querySelectorAll('.ls-sec[open]').length === 1), 'one section of Leave → Settings is open at a time');
  const yy = new Date().getFullYear() + 2; await s.page.click(`[data-act="leave:addsa"][data-y="${yy}"]`); await s.settle();
  await s.page.fill('#ls-hd', yy + '-12-28'); await s.page.fill('#ls-hn', 'Office closed'); await s.page.click('[data-act="leave:addhol"]'); await s.settle();
  docs = await s.docsNow();
  check(docs['leave/config'].holidays.some(h => h.date === yy + '-12-25') && docs['leave/config'].holidays.some(h => h.name === 'Office closed'), 'public holidays for another year and church closures can be added');
  await s.page.click('#lv-sec-kinds > summary');
  await s.page.uncheck('.ls-tappr[data-i="7"]'); await s.page.waitForTimeout(1200); await s.settle();
  docs = await s.docsNow(); check(docs['leave/config'].autoApprove.includes('UL'), 'a kind of leave can be set to not need approval');
  // Record a death: Johan (married to Elsa, on the Door team)
  await s.go('people/p/p23'); await s.more(); await s.page.click('[data-act="people:death"]');
  check(await s.page.isVisible('.dd-sp[value="p24"]'), 'offers to change the spouse to Widowed');
  await s.page.click('[data-act="people:savedeath"]'); await s.settle();
  docs = await s.docsNow();
  const futureJohan = Object.keys(docs).filter(k => k.startsWith('assignments/') && docs[k].personId === 'p23' && (docs['services/' + docs[k].serviceId] || {}).date >= new Date().toISOString().slice(0, 10));
  check(docs['people/p23'].active === false && docs['people/p23'].category === 'Deceased' && docs['details/p23'].deceasedAt && docs['details/p23'].deathTidied, 'recording a death keeps them on the records as Deceased');
  check(docs['details/p24'].maritalStatus === 'Widowed', 'spouse’s marital status becomes Widowed');
  check(!docs['roles/johan.vandermerwe@example.com'] && !docs['directory/p23'], 'they can’t sign in and leave the directory');
  check(!Object.keys(docs).some(k => k.startsWith('skills/') && docs[k].personId === 'p23') && futureJohan.length === 0, 'they come off teams and future rosters');
  check(Object.keys(docs).some(k => k.startsWith('audit/') && /Recorded the death/.test(docs[k].action)), 'the death is in the audit log');
  let tt;
  await s.go('people/p/p24'); tt = await s.text();
  check(tt.includes('Late spouse') && tt.includes('Was married to Johan van der Merwe') && docs['details/p24'].lateSpouseId === 'p23', 'the surviving spouse’s record says who they were married to');
  await s.go('people/p/p23'); tt = await s.text();
  check(tt.includes('Was married to Elsa van der Merwe'), 'and the record of the one who died names the surviving spouse');
  await s.go('people/p/p24'); await s.page.click('[data-act="people:edit"]'); await fillHome(s);
  await s.page.selectOption('#pf-late', '__out'); await s.page.fill('#pf-late-n', 'Pieter Botha'); await s.page.click('[data-act="people:save"]'); await s.settle();
  docs = await s.docsNow(); tt = await s.text();
  check(tt.includes('Was married to Pieter Botha') && !tt.includes('Was married to Johan') && docs['details/p24'].lateSpouseName === 'Pieter Botha' && !docs['details/p24'].lateSpouseId, 'an Administrator can change who a widow was married to (someone not in Church & Trellis)');
  await s.page.click('[data-act="people:edit"]'); await s.page.selectOption('#pf-late', 'p23'); await s.page.click('[data-act="people:save"]'); await s.settle();
  docs = await s.docsNow(); tt = await s.text();
  check(tt.includes('Was married to Johan van der Merwe') && docs['details/p24'].lateSpouseId === 'p23' && !docs['details/p24'].lateSpouseName, '… or choose someone in Church & Trellis who has died');
  await s.page.click('[data-act="people:edit"]'); await s.page.selectOption('#pf-late', ''); await s.page.click('[data-act="people:save"]'); await s.settle();
  tt = await s.text(); check(!tt.includes('Late spouse'), '… or nobody');
  // Maiden name: the box appears for a woman who is or was married (Elsa is now Widowed), not for a man
  await s.page.click('[data-act="people:edit"]'); await s.page.selectOption('#pf-gender', 'Female');
  check(await s.page.isVisible('#pf-maiden'), 'Edit details offers a Maiden name for a widow');
  await s.page.selectOption('#pf-gender', 'Male'); const manHidden = !(await s.page.isVisible('#pf-maiden'));
  await s.page.selectOption('#pf-gender', 'Female'); await s.page.fill('#pf-maiden', 'Botha'); await s.page.click('[data-act="people:save"]'); await s.settle();
  docs = await s.docsNow(); tt = await s.text();
  check(manHidden && docs['details/p24'].maidenName === 'Botha' && !docs['people/p24'].maidenName && tt.includes('Maiden name') && tt.includes('Botha'), '… but not for a man; it is saved with the private details and shown on her page');
  // Spouse or partner chosen by hand: Sam and Ruth don't share a household
  await s.go('people/p/p19'); await s.page.click('[data-act="people:edit"]'); await fillHome(s); await s.page.selectOption('#pf-marital', 'Married');
  await s.page.selectOption('#pf-spouse', 'p27'); await s.page.click('[data-act="people:save"]'); await s.settle();
  docs = await s.docsNow(); tt = await s.text();
  check(docs['details/p19'].spouseId === 'p27' && docs['details/p27'].spouseId === 'p19' && tt.includes('Spouse') && tt.includes('Ruth Daniels') && !tt.includes('not confirmed yet'),
    'a spouse can be chosen by hand, even in another household: linked on both, and shown as certain');
  await s.page.click('[data-act="people:edit"]'); await s.page.selectOption('#pf-spouse', ''); await s.page.click('[data-act="people:save"]'); await s.settle();
  docs = await s.docsNow(); check(!docs['details/p19'].spouseId && !docs['details/p27'].spouseId, '… and unlinked again on both');
  await s.go('people/p/p24');   // back to Elsa for the late spouse checks below
  // Late spouse suggestions: clear Elsa's, and Church & Trellis should suggest Johan again (same household and surname)
  await s.page.click('[data-act="people:edit"]'); await s.page.selectOption('#pf-late', ''); await s.page.click('[data-act="people:save"]'); await s.settle();
  await s.page.evaluate(() => { const e = Store.get('people', 'p24'); delete e.lateSpouseSet; });
  await s.go('people'); await s.settle(); check((await s.page.textContent('a[href="#/people/late"]')).includes('1'), 'People shows how many late spouse suggestions there are');
  await s.go('people/late'); await s.settle(); tt = await s.text();
  check(tt.includes('Elsa van der Merwe') && tt.includes('Johan van der Merwe') && tt.includes('same household') && tt.includes('same surname'), 'Late spouses suggests Elsa was married to Johan, with the clues');
  await s.page.click('[data-act="people:lateyes"][data-a="p24"][data-b="p23"]'); await s.settle(); docs = await s.docsNow();
  check(docs['details/p24'].lateSpouseId === 'p23' && !(await s.text()).includes('Probably married'), '“Yes, they were married” records it and the suggestion goes');
  await s.go('people/p/p23');
  await s.page.click('[data-act="people:edit"]'); await s.page.fill('#pf-email', ''); await s.page.fill('#pf-mobile', '');
  const reqs = await s.page.$$eval('#pf .field.req input:not(.date-text), #pf .field.req select', els => els.map(e => e.id));
  await s.page.click('[data-act="people:save"]'); await s.settle(); docs = await s.docsNow();
  check(reqs.join() === 'pf-first,pf-last,pf-died' && !(await s.page.$('#pf')) && !docs['people/p23'].email, 'for someone who has died only first and last name (and the date they died) must be filled in: ' + reqs.join());
  await s.page.click('[data-act="people:edit"]'); await s.page.fill('#pf-died', '2026-01-15'); await s.page.fill('#pf-funeral', '2026-01-22'); await s.page.click('[data-act="people:save"]'); await s.settle(); docs = await s.docsNow();
  check(docs['details/p23'].deceasedAt === '2026-01-15' && docs['details/p23'].keyDates.some(k => k.label === 'Funeral' && k.date === '2026-01-22') && docs['details/p23'].keyDates.filter(k => k.label === 'Died').length === 1 && (await s.text()).includes('15 Jan 2026'),
    'the date of death (and funeral) can be corrected in Edit details');
  // Staff can be Church Partners too
  await s.go('people/p/p02'); await s.page.click('[data-act="people:edit"]'); await s.page.selectOption('#pf-cat', 'Church Partner'); await s.page.click('[data-act="people:save"]'); await s.settle();
  docs = await s.docsNow(); tt = await s.text();
  check(docs['people/p02'].category === 'Church Partner' && docs['details/p02'].staff && tt.includes('Church Partner') && tt.includes('Staff · '), 'a staff member can be a Church Partner too (both shown)');
  await s.go('people'); await s.page.selectOption('#pp-filter', 'Staff'); tt = await s.text();
  check(tt.includes('Mokoena, Thandi'), 'and still appears under Staff');
  await s.page.selectOption('#pp-filter', 'Church Partner'); check((await s.text()).includes('Mokoena, Thandi'), 'and under Church Partners');
  await s.page.selectOption('#pp-filter', 'all');
  // ID numbers: Administrators only, every view logged
  await s.go('people/p/p15'); await s.page.click('[data-act="people:editid"]'); await s.page.fill('#idn-v', '8001015009087'); await s.page.click('[data-act="people:saveid"]'); await s.settle();
  docs = await s.docsNow();
  check(docs['idNumbers/p15'] && docs['idNumbers/p15'].value === '8001015009087' && !JSON.stringify(docs['people/p15']).includes('8001015009087') && !JSON.stringify(docs['details/p15']).includes('8001015009087'), 'an Administrator can record an ID number, kept apart from the rest');
  check(!(await s.text()).includes('8001015009087'), 'the ID number is hidden until someone asks to see it');
  await s.page.click('[data-act="people:showid"]'); await s.page.waitForSelector('#pp-idn .idn'); await s.settle(); docs = await s.docsNow();
  check((await s.text()).includes('8001015009087') && Object.keys(docs).some(k => k.startsWith('audit/') && /Viewed the ID number of/.test(docs[k].action)), 'Show reveals it, and the view is in the history log');
  // Advanced search on ID number (Administrators): a filter only – never a column or shown – fetched on Search and logged
  await s.go('people/search');
  await s.page.selectOption('.adv-field[data-i="0"]', 'idNumber'); await s.settle();
  check(!(await s.page.$('#adv-addcol option[value="idNumber"]')), 'ID number can be searched on, but never added as a column');
  await s.page.fill('input.adv-v[data-i="0"]', '800'); await s.page.click('[data-act="people:advrun"]'); await s.settle();
  check((await s.text()).includes('Type at least 4 digits of the ID number.'), 'a search on ID number needs at least 4 digits');
  await s.page.fill('input.adv-v[data-i="0"]', '8001 0150'); await s.page.click('[data-act="people:advrun"]');
  await s.page.waitForSelector('#adv-result h2'); await s.settle(); docs = await s.docsNow();
  const idRes = await s.page.textContent('#adv-result');
  check(idRes.includes('1 person found') && idRes.includes(docs['people/p15'].lastName) && !idRes.includes('8001015009087'), 'part of an ID number (spaces ignored) finds the person, without showing the number');
  check(Object.keys(docs).some(k => k.startsWith('audit/') && /^Searched by ID number/.test(docs[k].action) && docs[k].action.includes(docs['people/p15'].lastName)), 'a search on ID numbers is in the history log, with who was found');
  await s.page.click('[data-act="people:advreset"]'); await s.go('people/p/p15');
  // Church office notes
  await s.page.fill('#on-text', 'Moved to Durban in 2019.'); await s.page.click('[data-act="people:onote"]'); await s.settle(); docs = await s.docsNow();
  check(docs['officeNotes/p15'] && docs['officeNotes/p15'].entries[0].text === 'Moved to Durban in 2019.' && (await s.text()).includes('Moved to Durban in 2019.'), 'Administrators can add church office notes');
  // Gender and Church Partner dates
  await s.page.click('[data-act="people:edit"]'); await fillHome(s); await s.page.selectOption('#pf-cat', 'Church Partner');
  await s.page.selectOption('#pf-gender', 'Female'); await s.page.fill('#pf-psince', '2015-03-01'); await s.page.fill('#pf-pupd', '2024-02-11');
  await s.page.click('[data-act="people:save"]'); await s.settle(); docs = await s.docsNow(); tt = await s.text();
  check(docs['details/p15'].gender === 'Female' && docs['details/p15'].partnerSince === '2015-03-01' && docs['details/p15'].partnerUpdated === '2024-02-11' && tt.includes('Accepted') && tt.includes('Partnership last updated'), 'gender and the Church Partner dates are saved and shown');
  await s.page.click('[data-act="people:edit"]'); await s.page.fill('#pf-middle', 'Anne'); await s.page.fill('#pf-street', '12 Main Road'); await s.page.fill('#pf-city', 'Howick'); await s.page.fill('#pf-postcode', '3290'); check(JSON.stringify(await s.page.$$eval('#pf-province option', o => o.slice(1).map(x => x.value))) === JSON.stringify(['Eastern Cape', 'Free State', 'Gauteng', 'KwaZulu-Natal', 'Limpopo', 'Mpumalanga', 'North West', 'Northern Cape', 'Western Cape']), 'Province is a dropdown of South Africa’s nine provinces'); await s.page.selectOption('#pf-province', 'KwaZulu-Natal');
  await s.page.click('[data-act="people:save"]'); await s.settle(); docs = await s.docsNow(); tt = await s.text();
  check(docs['details/p15'].middleName === 'Anne' && docs['details/p15'].address.city === 'Howick' && tt.includes('12 Main Road') && tt.includes('Howick 3290') && !tt.includes('South Africa') && !JSON.stringify(docs['people/p15']).includes('Main Road'), 'middle name and home address saved with the private details and shown');
  { const offer = await s.page.textContent('#modal');   // p15 has a wife: she is offered the same address, and we say no
    check(offer.includes('address too?') && offer.includes('12 Main Road'), 'a married person’s new address is offered to their spouse'); await s.page.click('#modal [data-act="hub:close"]:not(.x)'); await s.settle(); }
  await s.page.click('[data-act="people:edit"]');
  check(await s.page.inputValue('#pf-country') === 'South Africa' && (await s.page.textContent('#pf-region-l')) === 'Province', 'the address is in South Africa, with its provinces');
  await s.page.selectOption('#pf-country', 'United States');
  check((await s.page.textContent('#pf-region-l')) === 'State' && (await s.page.textContent('#pf-postcode-l')) === 'ZIP code' && (await s.page.$$eval('#pf-province option', o => o.length)) === 52, 'choosing another country gives its states and wording (State, ZIP code)');
  await s.page.selectOption('#pf-province', 'Texas'); await s.page.selectOption('#pf-country', 'United Kingdom');
  check(await s.page.$eval('#pf-province', e => e.tagName) === 'INPUT' && (await s.page.textContent('#pf-region-l')) === 'County', 'a country without a list gets a box to type the county in');
  await s.page.fill('#pf-province', 'Kent'); await s.page.click('[data-act="people:save"]'); await s.settle(); docs = await s.docsNow(); tt = await s.text();
  check(docs['details/p15'].address.country === 'United Kingdom' && docs['details/p15'].address.province === 'Kent' && tt.includes('United Kingdom') && tt.includes('Kent'), 'an address in another country is saved and shown with its country');
  await s.page.evaluate(() => { const p = JSON.parse(JSON.stringify(Store.get('people', 'p15'))); p.partnerUpdated = '2026'; Store.put('people', p); }); await s.settle();
  await s.go('people'); await s.go('people/p/p15'); const yrT = await s.text(); check(yrT.includes('Partnership last updated 2026'), 'a renewal year from Elvanto shows as the year: ' + (yrT.match(/Accepted.{0,80}/) || [yrT.slice(yrT.indexOf('Gender'), yrT.indexOf('Gender') + 200)])[0]);
  await s.page.click('[data-act="people:edit"]'); await s.page.click('[data-act="people:save"]'); await s.settle(); docs = await s.docsNow();
  check(docs['details/p15'].partnerUpdated === '2026', 'saving without a date keeps the year from Elvanto');
  await s.page.click('[data-act="people:edit"]'); await s.page.selectOption('#pf-cat', 'Attender');
  check(await s.page.isHidden('#pf-partner-f'), 'the partnership dates only show for Church Partners');
  check((await s.page.$$eval('#pf-fam option', o => o.map(x => x.value)))[1] === '__new', '“+ New household…” is at the top of the list');
  await s.page.click('[data-act="hub:close"]');
  // Departments and positions, then volunteering
  // The full set of 8 departments and 30 positions, as the Elvanto import adds it (the button adds the short set: tests/app/rostering.js)
  await s.page.evaluate(() => { const add = Serving.missing(Store.list('teams'), Store.list('positions')); add.teams.forEach(t => Store.put('teams', t)); add.positions.forEach(p => Store.put('positions', p)); });
  await s.go('rosters/teams'); await s.settle(); docs = await s.docsNow();
  const posDocs = Object.keys(docs).filter(k => k.startsWith('positions/pos-'));
  check(docs['teams/dept-operational'] && docs['teams/dept-music'] && docs['teams/dept-creche'] && posDocs.length === 30 && docs['positions/pos-verger'] && docs['positions/pos-collection'] && docs['positions/pos-ushers'] && docs['positions/pos-recorded'] && docs['teams/dept-memorial'] && JSON.stringify(docs['positions/pos-creche'].times) === '["08:00"]' && docs['positions/pos-host'].times.length === 0,
    'The full starter set adds the church’s 8 departments and 30 positions, with Verger, Ushers, Collection Servers and Recorded Music (Creche Duty only at 8:00): ' + posDocs.length);
  await s.page.click('.pos-name[data-p="pos-sound"]');
  await s.page.click('#modal [data-act="rosters:needed"][data-p="pos-sound"]:not([data-s])[data-d="1"]'); await s.settle(); docs = await s.docsNow();
  check(docs['positions/pos-sound'].needed === 2 && /2 needed at each service/.test(await s.page.textContent('#modal')), 'Position settings: + makes it 2 on the Sound Desk');
  await s.page.click('#modal [data-act="rosters:needed"][data-p="pos-sound"]:not([data-s])[data-d="-1"]'); await s.settle(); docs = await s.docsNow();
  check(docs['positions/pos-sound'].needed === 1 && await s.page.isDisabled('#modal [data-act="rosters:needed"][data-p="pos-sound"]:not([data-s])[data-d="-1"]'), '… − takes it back to 1, and no fewer');
  await s.page.click('#modal details.ps-per > summary');
  await s.page.click('#modal [data-act="rosters:needed"][data-p="pos-sound"][data-s="10:00"][data-d="1"]'); await s.settle(); docs = await s.docsNow();
  check(docs['positions/pos-sound'].needed === 1 && docs['positions/pos-sound'].neededBy && docs['positions/pos-sound'].neededBy['10:00'] === 2 && /2 needed at the 10am service/.test(await s.page.textContent('#modal')) && await s.page.isVisible('#modal [data-act="rosters:needed"][data-s="10:00"][data-d="-1"]'), 'A different number at one service: + makes the Sound Desk 2 at the 10am only, and the fold stays open');
  await s.page.click('#modal [data-act="rosters:needed"][data-p="pos-sound"][data-s="10:00"][data-d="-1"]'); await s.settle(); docs = await s.docsNow();
  check(docs['positions/pos-sound'].needed === 1 && !docs['positions/pos-sound'].neededBy, '… − at the 10am goes back to the usual number and the special number is dropped');
  await s.page.click('#modal [data-act="rosters:posdone"]');
  check(docs['positions/pos-tea'].teamId === 'hosp' && !docs['teams/dept-hospitality'], 'an existing team with the same name (Hospitality) is used, not doubled');
  check(!(await s.page.$('[data-act="rosters:setupdepts"]')) && await s.page.$$eval('.pos-row', rs => { const r = rs.find(x => x.querySelector('[data-p="pos-creche"]')); return !!r && [...r.querySelectorAll('.svc-chip')].map(c => c.textContent).join() === '8am'; }), 'once added, no offer to add departments, and 8am-only positions show only the 8am chip');
  check(docs['teams/dept-operational'].name === 'Service Leading', 'the department for preaching, hosting, reading and prayer is called Service Leading');
  // The order of departments, and joining a second music department to the first
  let order = await s.page.$$eval('.team-h .grow', e => e.map(x => x.textContent));
  check(order.indexOf('Welcome') === 0 && order.indexOf('Hospitality') < order.indexOf('Music') && order.indexOf('Creche') < order.indexOf('Children') && order.indexOf('Teens') < order.indexOf('Technical'), 'departments follow a service: Welcome, Service Leading, Extra Slot, Hospitality, Music, Creche, Children, Teens, Technical – ' + order.join(', '));
  await s.atRest();   // a page drawn afresh between the focus and the key would lose the key
  await s.page.focus('.drag-grip[data-id="tech"]'); await s.page.keyboard.press('ArrowUp'); await s.settle(); docs = await s.docsNow();
  order = await s.page.$$eval('.team-h .grow', e => e.map(x => x.textContent));
  check(order.indexOf('Technical') < order.indexOf('Teens') && typeof docs['teams/tech'].order === 'number', 'the ↑ key on its handle moves Technical above Teens, and the order is saved');
  const worshipPos = Object.keys(docs).filter(k => k.startsWith('positions/') && docs[k].teamId === 'worship');
  await s.page.click('.team-more[data-id="worship"]'); await s.page.click('#modal [data-act="rosters:teammerge"][data-id="worship"]');
  await s.page.selectOption('#tm-to', 'dept-music'); await s.page.click('[data-act="rosters:teammergego"]'); await s.settle(); await s.page.waitForTimeout(300); docs = await s.docsNow();
  check(worshipPos.length && !docs['teams/worship'] && !Object.keys(docs).some(k => k.startsWith('positions/') && docs[k].teamId === 'worship'), 'Join with another department: Worship’s positions move into Music and Worship goes');
  await s.go('rosters');
  // the view controls sit in one View menu (step 8b); it stays open after − and +
  const view = async () => { if (!(await s.page.$('details.ro-view[open]'))) await s.page.click('details.ro-view > summary'); };
  check(!(await s.page.isVisible('[data-act="rosters:view"][data-v="month"]')) && (await s.page.textContent('details.ro-view > summary')).trim() === 'View', 'Rosters on a computer: Side by side, Fit my screen, 1 month and 1 quarter are folded into View');
  const fitN = (await s.page.$$('.svc-col')).length, fitOn = await s.page.getAttribute('[data-act="rosters:view"][data-v="fit"]', 'aria-pressed') === 'true';
  // (locators, not held elements: the menu is drawn again after each tap and opens with a short movement)
  for (let i = 0; i < 20; i++) { await view(); const minus = s.page.locator('[data-act="rosters:step"][data-d="-1"]'); if (await minus.isDisabled()) break; await minus.click(); await s.page.waitForTimeout(200); }
  const one = (await s.page.$$('.svc-col')).length;
  await view(); await s.page.click('[data-act="rosters:step"][data-d="1"]'); await s.page.waitForTimeout(200);
  const two = (await s.page.$$('.svc-col')).length;
  await view(); await s.page.click('[data-act="rosters:view"][data-v="month"]'); await s.page.waitForTimeout(150);
  const month = (await s.page.$$('.svc-col')).length;
  await view(); await s.page.click('[data-act="rosters:view"][data-v="quarter"]'); await s.page.waitForTimeout(150);
  const quarter = (await s.page.$$('.svc-col')).length;
  check(fitOn && fitN >= 1 && one === 1 && two === 2 && month >= 1 && quarter > month && await s.page.getAttribute('[data-act="rosters:view"][data-v="quarter"]', 'aria-pressed') === 'true',
    'Rosters: fits the screen at first (' + fitN + '), − down to 1 service, + to 2, then 1 month (' + month + ') and 1 quarter (' + quarter + ')');
  await view(); await s.page.click('[data-act="rosters:view"][data-v="fit"]');
  // Rosters → Services: each service's look, mood, departments and positions
  await s.go('rosters/services'); tt = await s.text();
  check((await s.page.$$('.svc-card')).length === 10 && tt.includes('Sunday services') && tt.includes('Special services') && tt.includes('Good Friday') && tt.includes('Tenebrae') && tt.includes('Memorial') && tt.includes('Sunday school') && tt.includes('Seniors') && tt.includes('Young adults'), 'Rosters → Services: Sunday services (8am, 10am, 5pm) and special services (Memorial, Christmas, Maundy Thursday, Tenebrae, Good Friday, Easter Sunday, Ascension), each with its mood');
  await s.go('rosters/services/08%3A00'); tt = await s.text();
  check(tt.includes('Sunrise') && tt.includes('Service Leading') && (await s.page.$eval('.theme-pick.on', b => b.textContent)).includes('Sunrise'), '8am looks like sunrise to start with');
  await s.page.click('[data-act="rosters:svctheme"][data-t="midday"]'); await s.settle();
  await s.page.click('[data-act="rosters:svcmood"][data-m="Quiet"]'); await s.settle();
  await s.page.fill('#sv-mood', 'Bilingual'); await s.page.click('[data-act="rosters:svcmoodadd"]'); await s.settle(); docs = await s.docsNow();
  const eight = docs['settings/church'].serviceSlots.find(x => x.id === '08:00');
  check(eight.theme === 'midday' && eight.moods.includes('Quiet') && eight.moods.includes('Bilingual') && eight.moods.includes('Sunday school'), 'tapping a look and mood words saves them (and the church can add its own word)');
  await s.go('rosters/services/10%3A00');
  await s.page.click('[data-act="rosters:svcpos"][data-p="pos-creche"]'); await s.settle();
  await s.page.click('[data-act="rosters:svcpos"][data-p="pos-host"]'); await s.settle(); docs = await s.docsNow();
  check(JSON.stringify(docs['positions/pos-creche'].times) === '["08:00","10:00"]' && JSON.stringify(docs['positions/pos-host'].times) === '["08:00","17:00"]', 'tapping a position switches it on or off at that service');
  await s.page.click('[data-act="rosters:svcpos"][data-p="pos-host"]'); await s.settle(); docs = await s.docsNow();
  check(docs['positions/pos-host'].times.length === 0, 'and back on: every service again');
  // Holy Communion: which Sundays each service has it, which positions are for it, and a one-off change on a date
  tt = await s.text();
  check(tt.includes('Holy Communion') && !!(await s.page.$('[data-act="rosters:svccomm"][data-w="1"][aria-pressed="true"]')) && !(await s.page.$('[data-act="rosters:svccomm"][data-w="2"][aria-pressed="true"]')) && !!(await s.page.$('.pchip .comm-mark')),
    '10am: Holy Communion on the 1st Sunday to start with, and communion positions are marked');
  await s.page.click('[data-act="rosters:svccomm"][data-w="3"]'); await s.settle(); docs = await s.docsNow();
  check(JSON.stringify(docs['settings/church'].serviceSlots.find(x => x.id === '10:00').communion) === '[1,3]', 'tapping the 3rd Sunday adds it');
  await s.page.click('[data-act="rosters:svccomm"][data-w="never"]'); await s.settle(); docs = await s.docsNow();
  check(JSON.stringify(docs['settings/church'].serviceSlots.find(x => x.id === '10:00').communion) === '[]' && (await s.text()).includes('No communion at this service'), 'Never: no communion at that service');
  await s.page.click('[data-act="rosters:svccomm"][data-w="1"]'); await s.settle();
  await s.page.click('details.comm-roles summary'); await s.page.click('[data-act="rosters:poscomm"][data-p="pos-tea"]'); await s.settle(); docs = await s.docsNow();
  check(docs['positions/pos-tea'].communion === true, 'a position can be marked as only needed for communion');
  await s.page.click('[data-act="rosters:poscomm"][data-p="pos-tea"]'); await s.settle(); docs = await s.docsNow();
  check(docs['positions/pos-tea'].communion === false, '… and unmarked');
  const csv = await s.page.evaluate(() => { const u = Store.list('services').filter(x => x.date >= Hub.today()).sort((a, b) => a.date < b.date ? -1 : 1)[0]; const was = JSON.stringify(u); Store.put('services', Object.assign({}, u, { slot: '10:00', time: '10:00', communion: false })); return { id: u.id, was }; });
  await s.settle(); await s.go('rosters');
  const cell = () => s.page.$('[data-act="rosters:assign"][data-s="' + csv.id + '"][data-p="pos-comm-provide"]');
  check(!(await cell()) && (await s.page.$eval('[data-act="rosters:communion"][data-s="' + csv.id + '"]', b => b.textContent)).includes('No communion'), 'the roster: no communion that day, so nobody is asked to provide it');
  await s.page.click('[data-act="rosters:communion"][data-s="' + csv.id + '"]'); await s.page.click('[data-act="rosters:communionset"][data-v="yes"]'); await s.settle(); docs = await s.docsNow();
  check(docs['services/' + csv.id].communion === true && !!(await cell()), 'a one-off change: communion that day, and its positions are asked for');
  await s.page.click('[data-act="rosters:communion"][data-s="' + csv.id + '"]'); await s.page.click('[data-act="rosters:communionset"][data-v="usual"]'); await s.settle(); docs = await s.docsNow();
  check(!('communion' in docs['services/' + csv.id]), 'As usual takes the one-off change away');
  const later = await s.page.evaluate(() => Store.list('services').map(x => x.date).sort().filter(d => d > Hub.today())[5]);
  await s.page.fill('#ro-date', later); await s.page.dispatchEvent('#ro-date', 'change'); await s.settle();
  check(await s.page.evaluate(d => { return [...document.querySelectorAll('.matrix thead th')].slice(1).some(th => th.textContent.includes(Hub.fmt(d))); }, later), 'Go to a date: the roster jumps to the services from that day');
  await s.page.evaluate(w => Store.put('services', JSON.parse(w)), csv.was); await s.settle();
  await s.go('rosters/services/10%3A00');
  await s.go('rosters/services/memorial'); tt = await s.text();
  check(tt.includes('Held now and then') && (await s.page.$('[data-act="rosters:svcpos"][data-p="pos-memorial-teas"][aria-pressed="true"]')) && (await s.page.$('[data-act="rosters:svcpos"][data-p="pos-host"][aria-pressed="false"]')), 'Memorial has only memorial teas');
  await s.go('rosters/services/good-friday'); tt = await s.text();
  check(tt.includes('Next:') && !(await s.page.$('[data-act="rosters:svcpos"][aria-pressed="true"]')), 'Good Friday starts with no positions, and says when it is next');
  await s.page.click('[data-act="rosters:svcdept"][data-t="dept-operational"]'); await s.settle(); docs = await s.docsNow();
  check(docs['positions/pos-host'].times.includes('good-friday') && docs['positions/pos-host'].times.includes('08:00') && docs['positions/pos-preaching'].times.includes('good-friday'), 'the Administrator switches on Service Leading for Good Friday (Sunday services stay as they were)');
  // Removing a service asks first: how many positions and coming scheduled positions it touches, and what stays
  await s.page.evaluate(() => { Store.put('services', { id: 'svTen', date: '2031-04-01', time: '18:00', name: 'Tenebrae', slot: 'tenebrae', special: true }); Store.put('assignments', { id: 'aTen', serviceId: 'svTen', positionId: 'pos-host', personId: 'p15', status: 'accepted' }); });
  await s.settle(); await s.go('rosters/services/tenebrae'); const rmWas = await s.atRest();
  await s.page.click('[data-act="rosters:svcremove"]'); await s.page.waitForSelector('#modal [data-act="rosters:svcremovego"]');
  const rm = await s.page.textContent('#modal .dialog');
  check(/Remove the Tenebrae service\?/.test(rm) && /No positions are switched on for it\./.test(rm) && /1 scheduled position is on its coming dates\./.test(rm) && /Dates already under Service dates stay/.test(rm) && /You can bring it back later under Services\./.test(rm) && /Nobody is sent a message\./.test(rm), 'removing a service says how many positions and coming scheduled positions it touches, and what stays');
  await s.page.click('#modal .dlg-foot [data-act="hub:close"]');
  check(await s.atRest() === rmWas, '…Cancel keeps the service');
  await s.page.click('[data-act="rosters:svcremove"]'); await s.page.click('#modal [data-act="rosters:svcremovego"]'); await s.settle();
  check(!!(await s.docsNow())['services/svTen'] && !!(await s.docsNow())['assignments/aTen'], '…its date and the person scheduled on it stay');
  await s.page.evaluate(() => { Store.remove('assignments', 'aTen'); Store.remove('services', 'svTen'); }); await s.settle();
  // How people join says that people already waiting stay waiting
  await s.go('rosters/teams'); await s.page.click('[data-act="rosters:posset"][data-p="pos-host"]'); await s.page.waitForSelector('#modal [data-act="rosters:joinset"]');
  check((await s.page.textContent('#modal .dialog')).includes('People already waiting stay waiting.'), 'How people join: people already waiting stay waiting');
  await s.page.click('#modal [data-act="rosters:posdone"]'); await s.settle(); await s.go('rosters/services/tenebrae');
  await s.page.fill('#sv-special', 'Palm Sunday'); await s.page.click('[data-act="rosters:svcadd"]'); await s.settle(); docs = await s.docsNow();
  const sl2 = docs['settings/church'].serviceSlots;
  check(sl2.find(x => x.id === 'tenebrae').removed && sl2.find(x => x.label === 'Palm Sunday' && x.special) && (await s.text()).includes('Palm Sunday'), 'a special service can be removed (Tenebrae) or added (Palm Sunday)');
  // Edit volunteering: each position has its own line and its own Change (the same chips as Serve); one position never changes another's
  const mineSk = async () => Object.entries(await s.docsNow()).filter(([k, v]) => k.startsWith('skills/') && v.personId === 'p15').map(([, v]) => v);
  const openVol = async () => { await s.page.click('[data-act="people:volunteer"]'); await s.page.waitForSelector('#modal .vol-row, #modal .vol-add'); };
  const addPos = async (pid, off) => {   // Add a position → tap it → (tap services off) → Save
    await s.page.evaluate(() => { const d = document.querySelector('#modal details.vol-add'); if (d) d.open = true; });
    await s.page.click('#modal [data-act="people:voladd"][data-p="' + pid + '"]');
    for (const t of off) await s.page.click('#modal [data-act="people:choose"][data-k="svc"][data-v="' + t + '"]');
    await s.page.click('#modal [data-act="people:volsave"]'); await s.settle(); await s.page.waitForSelector('#modal .vol-row[data-p="' + pid + '"]');
  };
  await s.go('people/p/p15'); await openVol();
  await addPos('pos-sound', ['17:00']); await addPos('pos-drums', ['08:00', '10:00']);
  let vsk = await mineSk(); const times = (l, id) => JSON.stringify((l.find(k => k.positionId === id) || {}).times);
  check(times(vsk, 'pos-sound') === '["08:00","10:00"]' && times(vsk, 'pos-drums') === '["17:00"]' && vsk.find(k => k.positionId === 'pos-sound').frequency === 'monthly',
    'volunteering: a position is added with its own services, starting monthly; the second keeps its own (' + times(vsk, 'pos-sound') + ' ' + times(vsk, 'pos-drums') + ')');
  await s.page.click('#modal .vol-row[data-p="pos-sound"] [data-act="people:volchange"]');
  await s.page.click('#modal [data-act="people:choose"][data-k="svc"][data-v="08:00"]'); await s.page.click('#modal [data-act="people:choose"][data-k="freq"][data-v="weekly"]');
  await s.page.click('#modal [data-act="people:volsave"]'); await s.settle(); vsk = await mineSk();
  check(times(vsk, 'pos-sound') === '["10:00"]' && vsk.find(k => k.positionId === 'pos-sound').frequency === 'weekly' && times(vsk, 'pos-drums') === '["17:00"]' && vsk.find(k => k.positionId === 'pos-drums').frequency === 'monthly',
    'changing one position’s services and how often leaves the other exactly as it was');
  const vrow = await s.page.textContent('#modal .vol-row[data-p="pos-sound"] small');
  await s.page.click('#modal [data-act="people:voldone"]'); await s.settle(); tt = await s.text();
  check(/10am weekly/.test(vrow) && tt.includes('Sound Desk: 10am weekly') && tt.includes('5pm monthly'), 'each position shows its own plain line, in the window and on the person’s page (' + vrow + ')');
  await openVol();
  await s.page.click('#modal .vol-row[data-p="pos-sound"] [data-act="people:voloff"]'); await s.page.waitForSelector('#modal [data-act="people:voloffgo"]');
  check(/They aren’t scheduled on a coming date for it\. Nobody is sent a message\./.test(await s.page.textContent('#modal .dialog')), 'taking off someone who isn’t scheduled says so');
  await s.page.click('#modal .dlg-foot [data-act="people:volunteer"]'); await s.settle();
  check((await mineSk()).some(k => k.positionId === 'pos-sound'), '…and Cancel keeps the position');
  await s.page.click('#modal .vol-row[data-p="pos-sound"] [data-act="people:voloff"]'); await s.page.click('#modal [data-act="people:voloffgo"]'); await s.settle();
  await s.page.click('#modal .vol-row[data-p="pos-drums"] [data-act="people:voloff"]'); await s.page.click('#modal [data-act="people:voloffgo"]'); await s.settle();
  check(!(await mineSk()).some(k => ['pos-sound', 'pos-drums'].includes(k.positionId)) && (await s.text()).includes('Volunteer'), 'a position is taken off after asking (an offer to serve they made stays)');
  await s.page.click('#modal [data-act="people:voldone"]');
  await s.go('people'); let tDead = await s.text();
  check(!tDead.includes('Merwe, Johan'), 'someone who has died is not in the Everyone list');
  await s.page.selectOption('#pp-filter', 'deceased'); tDead = await s.text();
  check(tDead.includes('van der Merwe, Johan') && tDead.includes('Died ') && !tDead.includes('Jacobs, Tim'), 'the Deceased choice lists people who have died, with the date');
  await s.page.selectOption('#pp-filter', 'all');
  // Family names: named after the adults, follow changes, can be given an own name
  await s.go('people/families'); let famText = await s.text();
  check(famText.includes('Tim & Clare Jacobs') && famText.includes('Jason & Priya Naidoo') && famText.includes('Thandi Mokoena'), 'families are named after their adults');
  check(famText.includes('Elsa van der Merwe') && !famText.includes('Johan & Elsa'), 'a family’s name follows a death by itself');
  await s.page.click('[data-act="people:renamefam"][data-id="f2"]'); await s.page.fill('#rf-name', 'The Jacobs household'); await s.page.click('[data-act="people:saverename"]'); await s.settle();
  docs = await s.docsNow(); famText = await s.text();
  check(docs['families/f2'].custom === true && famText.includes('The Jacobs household'), 'a family can be given its own name');
  await s.page.click('[data-act="people:renamefam"][data-id="f2"]'); await s.page.check('input[name="rf-mode"][value="auto"]'); await s.page.click('[data-act="people:saverename"]'); await s.settle();
  check((await s.text()).includes('Tim & Clare Jacobs'), 'and switched back to being named after its adults');
  await s.go('people/p/p14'); check((await s.text()).includes('Tim & Clare Jacobs'), 'profiles show the family name');
  {
    await s.go('people/p/p25'); await s.page.click('[data-act="people:edit"]');
    check(!!(await s.page.$('label.req #pf-cat')) && !!(await s.page.$('label.req #pf-fam')) && !!(await s.page.$('label.req #pf-frole')), 'category, household and “in the household as” are shaded as must-fill');
    await s.page.click('[data-act="people:save"]');
    check((await s.page.textContent('#pf-err')).includes('which household they are in'), 'someone can’t be saved without a household');
    await fillHome(s);
    await s.page.fill('#pf-email', '');
    check((await s.page.getAttribute('#pf-email', 'placeholder')) === 'name@example.com' && await s.page.isVisible('.nk-btn[data-for="pf-email"]') && !!(await s.page.$('#pf-email-f.req')) && !!(await s.page.$('#pf-mobile-f.req')), 'email and mobile are shaded as must-fill, with an example and a Not known button on the label line');
    await s.page.click('[data-act="people:save"]');
    check((await s.page.textContent('#pf-err')).includes('Add their email address'), 'an adult can’t be saved without an email (or Not known)');
    await s.page.click('.nk-btn[data-for="pf-email"]'); await s.page.selectOption('#pf-role', 'none'); await s.page.click('[data-act="people:save"]'); await s.settle();
    const d25 = await s.docsNow();
    check(d25['people/p25'].email === '' && (d25['details/p25'] || {}).emailUnknown === true, 'Not known is saved as a flag, never as a word');
    check((await s.text()).includes('Not known'), 'the profile shows “Not known”');
  }
  {
    const y = new Date().getFullYear() - 12, wed = y + '-01-01';
    await s.go('people/p/p14'); await s.page.click('[data-act="people:edit"]'); await fillHome(s); await s.page.fill('#pf-birth', (y - 20) + '-01-01'); await s.page.selectOption('#pf-marital', 'Married'); await s.page.fill('#pf-wed', wed);
    await s.page.click('[data-act="people:save"]'); await s.settle();
    const tw = await s.text();
    check(/Age 32/.test(tw) && /Wedding anniversary/.test(tw) && /Married 12 years/.test(tw), 'profile shows age under the birthday, and the wedding anniversary with years married');
    const dd = await s.docsNow(); const kd = (dd['details/p14'] || dd['people/p14'] || {}).keyDates || [];
    check(kd.filter(k => /wedding/i.test(k.label)).length === 1 && kd.some(k => k.date === wed), 'the anniversary is saved once, as a key date');
  }
  await s.go('leave/approvals'); await s.page.click('[data-act="leave:decide"][data-d="Approved"]'); await s.settle();
  docs = await s.docsNow(); const approved = Object.keys(docs).filter(k => k.startsWith('leaveRequests/') && docs[k].status === 'Approved' && docs[k].decidedOn);
  check(approved.length === 1 && docs['away/' + approved[0].split('/')[1]], 'approving leave saves it and marks the dates as away');
  await s.page.evaluate(() => { const p = Store.get('people', 'p10'); p.active = false; Store.put('people', p); });
  await s.go('privacy/retention'); await s.page.click('[data-act="privacy:erase"][data-id="p10"]'); await s.page.click('[data-act="privacy:erase"][data-id="p10"]'); await s.settle();
  docs = await s.docsNow();
  if (docs['notes/p10'] || docs['directory/p10'] || docs['people/p10'].firstName !== 'Deleted' || docs['roles/jason.naidoo@example.com']) console.log('    debug:', JSON.stringify({ n: docs['notes/p10'], d: docs['directory/p10'], p: docs['people/p10'], r: docs['roles/jason.naidoo@example.com'] }));
  check(!docs['notes/p10'] && !docs['directory/p10'] && docs['people/p10'].firstName === 'Deleted' && !docs['roles/jason.naidoo@example.com'], 'deleting Jason removes his pastoral notes, directory entry and sign-in (Admin can’t read the notes)');
  check(Object.keys(docs).some(k => k.startsWith('audit/') && docs[k].byEmail === 'linda.pillay@example.com' && /Deleted the personal information/.test(docs[k].action)), 'the deletion is in the audit log');
  // Reads (roadmap 032): the audit log and the library's books aren't part of every sign-in; Speed check counts what was downloaded
  check(await s.page.evaluate(() => { const r = Store.stats().reads || {}; return r.total > 0 && !('audit' in r.lists) && !(r.by || {}).books && !Store.needed('books'); }),
    'the audit log is never kept listening, the library’s books aren’t part of signing in, and Speed check counts what was downloaded');
  await s.page.evaluate(() => { for (let i = 0; i < 170; i++) window.__fake.docs['audit/old' + i] = { at: '2025-01-01 10:00', who: 'Test', action: 'Older entry ' + i, target: '', byEmail: 'x@example.com', ts: { seconds: 1700000000 - i * 60 } }; });
  await s.go('home'); await s.go('privacy/audit'); await s.page.waitForSelector('[data-act="privacy:auditmore"]');
  check((await s.text()).includes('Signed in'), 'audit log shows sign-ins');
  const clock = await s.page.context().newCDPSession(s.page); await clock.send('Emulation.setTimezoneOverride', { timezoneId: 'Africa/Johannesburg' });
  await s.go('home'); await s.go('privacy/audit'); await s.page.waitForSelector('[data-act="privacy:auditmore"]');
  const oldRow = await s.page.$$eval('table.simple tbody tr', rows => { const r = rows.find(x => x.textContent.includes('Older entry 0')); return r ? r.cells[0].textContent : ''; });
  check(/1 Jan 2025 · 12:00$/.test(oldRow), 'an entry stored as 10:00 UTC shows as 12:00 on a South African clock: ' + oldRow);
  const auditRows = () => s.page.$$eval('table.simple tbody tr', r => r.length);
  const firstPage = await auditRows();
  check(firstPage === 150 && !(await s.text()).includes('Older entry 169'), 'opening the audit log fetches the newest 150 entries (again each time it is opened)');
  await s.page.click('[data-act="privacy:auditmore"]'); await s.page.waitForFunction(() => document.querySelectorAll('table.simple tbody tr').length > 150);
  check((await auditRows()) > 150 && (await s.text()).includes('Older entry 169') && await s.page.evaluate(() => (Store.stats().reads.by.audit || 0) > 150), '“Load more” fetches the older ones');
  await s.page.evaluate(() => { Object.keys(window.__fake.docs).filter(k => k.startsWith('audit/old')).forEach(k => { delete window.__fake.docs[k]; }); });
  await s.page.evaluate(() => Store.need('books'));
  check(await s.page.evaluate(() => Store.needed('books') && (Store.stats().reads.by.books || 0) > 0), 'the books are fetched when something asks for them (the Library)');
  await s.go('about'); await s.page.waitForSelector('#about-brochures');
  const bro = await s.page.$$eval('#about-brochures a', as => as.map(a => a.getAttribute('href')));
  check(bro.length === 3 && bro[0] === '#/about/brochure/members' && bro[1] === '#/about/brochure/churches' && bro[2] === '#/about/brochure/tech', 'About offers an Administrator all three brochures, opened inside Church & Trellis');
  // The brochure on its own (as the frame shows it), with this Church & Trellis's address: it fits
  const link = encodeURIComponent(new URL('.', s.page.url()).href), bp = await s.page.context().newPage();
  await bp.route(u => !u.href.startsWith('http://127.0.0.1'), r => r.abort());
  await bp.goto(new URL('brochure.html?for=members&link=' + link, s.page.url()).href);
  const bt = await bp.evaluate(() => [...document.querySelectorAll('.sheet')].filter(e => !e.hidden).map(e => e.innerText).join(' '));
  check(/Three easy steps/.test(bt) && !/Switch without the stress/.test(bt) && /127\.0\.0\.1/.test(bt) && !/Christ Church Howick/i.test(bt), 'the generic members’ brochure opens with the Church & Trellis address and no local church branding');
  await bp.evaluate(() => window.fitPanels && window.fitPanels());
  const fits = await bp.evaluate(() => [...document.querySelectorAll('.sheet:not([hidden]) .pn')].every(p => p.scrollHeight <= p.clientHeight + 1));
  check(fits, 'everything on the brochure fits on its page');
  await bp.goto(new URL('brochure.html?for=churches&link=' + link, s.page.url()).href);
  await bp.evaluate(() => window.fitPanels && window.fitPanels());   // shrink long pages now: the fit runs a moment after load, and this check must not run first
  check(await bp.evaluate(() => [...document.querySelectorAll('.pn')].every(p => p.closest('.sheet').hidden || p.scrollHeight <= p.clientHeight + 1) && /Switch without the stress/.test(document.body.innerText) && !/Christ Church Howick/i.test(document.body.innerText)), 'the brochure for other churches opens, fits and has no local church branding');
  await bp.goto(new URL('brochure.html?for=tech&link=' + link, s.page.url()).href);
  await bp.evaluate(() => window.fitPanels && window.fitPanels());
  check(await bp.evaluate(() => [...document.querySelectorAll('.pn')].every(p => p.closest('.sheet').hidden || p.scrollHeight <= p.clientHeight + 1) && /Under the hood/.test(document.body.innerText) && /where the data lives/i.test(document.body.innerText) && !/Switch without the stress|Three easy steps/.test(document.body.innerText) && !/Christ Church Howick/i.test(document.body.innerText)), 'the brochure for administrators opens, fits and has no local church branding');
  await bp.close();
  // The brochure editor (About → Brochures): change a heading and a contact box, hide a block, choose a colour and font
  await s.go('about/brochure/members');
  const frame = async () => { await s.page.waitForFunction(() => { const f = document.getElementById('bro-frame'); return f && f.contentDocument && f.contentDocument.querySelector('[data-bk]'); }, null, { timeout: 15000 }); return s.page.frameLocator('#bro-frame'); };
  let f = await frame();
  check((await s.page.$$eval('nav.seg a', a => a.map(x => x.textContent.trim()))).join('|') === 'Members|Other churches|Administrators', 'the brochure tabs have short names that fit a phone');
  check(await f.locator('body.embed').count() === 1 && /127\.0\.0\.1/.test(await f.locator('body').innerText()), 'the brochure shows inside Church & Trellis, without its own bar, with this Church & Trellis’s address');
  await s.page.click('[data-act="about:broedit"]'); f = await frame();
  await f.locator('h2', { hasText: 'Three easy steps' }).click(); await s.page.keyboard.press('End'); await s.page.keyboard.type(' to start');
  await f.locator('.box p').first().click(); await s.page.keyboard.press('Control+A'); await s.page.keyboard.type('Phone the office: 033 330 0000');
  await f.locator('[data-bb] .bro-eye').nth(3).click();
  await s.page.evaluate(() => { const i = document.getElementById('bro-colour'); i.value = '#2e7d4f'; i.dispatchEvent(new Event('change', { bubbles: true })); });
  await s.page.selectOption('#bro-font', 'Lora'); await s.page.waitForTimeout(1200); await s.settle();
  let b = (await s.docsNow())['brochures/church'] || {};
  const texts = Object.values((b.members || {}).texts || {});
  check(texts.some(t => t.o === 'Three easy steps' && t.h === 'Three easy steps to start') && texts.some(t => t.h === 'Phone the office: 033 330 0000') && Object.keys((b.members || {}).hidden || {}).length === 1 &&
    b.design.accent === '#2E7D4F' && b.design.font === 'Lora', 'editing: wording, a hidden block, the colour and the font are saved for the church: ' + JSON.stringify(b.design));
  await s.page.click('[data-act="about:broedit"]'); f = await frame();
  const shown = await f.locator('body').innerText();
  check(/Three easy steps to start/.test(shown) && /033 330 0000/.test(shown) && !/In your language/.test(shown) && await f.locator('.bro-eye').count() === 0 &&
    await s.page.evaluate(() => getComputedStyle(document.getElementById('bro-frame').contentDocument.querySelector('.cover')).backgroundColor) === 'rgb(46, 125, 79)', 'done: the brochure shows the church’s wording, without the hidden block, in their colour');
  await s.page.selectOption('#bro-lang', 'af'); await s.page.waitForTimeout(500);
  await s.page.click('[data-act="about:broedit"]'); f = await frame();
  await f.locator('h2', { hasText: 'Three easy steps' }).click(); await s.page.keyboard.press('Control+A'); await s.page.keyboard.type('Drie maklike stappe');
  await s.page.waitForTimeout(1000); await s.settle();
  b = (await s.docsNow())['brochures/church'];
  check(b.members.translations.af && Object.values(b.members.translations.af.texts).some(t => t.h === 'Drie maklike stappe'), 'Afrikaans brochure wording is saved separately from the English default');
  await s.page.selectOption('#bro-lang', 'en'); await s.page.waitForTimeout(500); f = await frame();
  check(/Three easy steps to start/.test(await f.locator('body').innerText()), 'the English brochure keeps its own wording after an Afrikaans edit');
  await s.page.selectOption('#bro-lang', 'af'); await s.page.waitForTimeout(500); f = await frame();
  check(/Drie maklike stappe/.test(await f.locator('body').innerText()), 'the saved Afrikaans wording is shown when that language is selected');
  await s.page.selectOption('#bro-lang', 'en'); await s.page.waitForTimeout(500);
  // Typed markup can't get in
  await s.page.evaluate(() => { const b = Store.brochures(); b.members.texts['m0:0'] = { o: 'Good to know', h: '<img src=x onerror="window.__bad=1">Hello<script>window.__bad=1</script>' }; Store.setBrochures(b); });
  await s.go('about'); await s.go('about/brochure/members'); f = await frame(); await s.page.waitForTimeout(300);
  check(await s.page.evaluate(() => !window.__bad && !document.getElementById('bro-frame').contentDocument.querySelector('.pn img')), 'anything saved is made safe: no pictures or scripts');
  // When Church & Trellis's own wording changes, the church's old edit of it doesn't land on the wrong line
  await s.page.evaluate(() => { const b = Store.brochures(); b.members.texts['m0:11'] = { o: 'An older heading', h: 'Should not show' }; Store.setBrochures(b); });
  await s.go('about'); await s.go('about/brochure/members'); f = await frame(); await s.page.waitForTimeout(500);
  check(!/Should not show/.test(await f.locator('body').innerText()) && /to wording Church & Trellis has since changed/.test(await s.page.textContent('#bro-note')), 'an edit of wording that has since changed isn’t used, and is listed');
  await s.page.selectOption('#bro-lang', 'af'); await s.page.waitForTimeout(500);
  await s.page.click('[data-act="about:broreset"]'); await s.page.click('[data-act="about:broreset"]'); await s.settle();
  await s.page.selectOption('#bro-lang', 'en'); await s.page.waitForTimeout(500);
  await s.page.click('[data-act="about:broreset"]'); await s.page.click('[data-act="about:broreset"]'); await s.settle();
  b = (await s.docsNow())['brochures/church'];
  check(!Object.keys(b.members.texts).length && !Object.keys(b.members.hidden).length && (!b.members.translations.af || !Object.keys(b.members.translations.af.texts).length) && b.design.font === 'Lora', '“Back to the original wording” clears this brochure’s changes (the design stays)');
  await finish(s);

  console.log('Older brochure wording:');
  s = await session('linda.pillay@example.com', seedDocs({ legacyBrochure: true }));
  await s.settle();
  const migrated = await s.docsNow();
  check(migrated['brochures/church'].design.accent === '#123456' && !Object.prototype.hasOwnProperty.call(migrated['settings/church'], 'brochures'),
    'an Administrator’s older brochure changes move to private brochure storage and are removed from general settings');
  await finish(s);

  /* ---------- Households, parents and guardians, collection ---------- */
};
