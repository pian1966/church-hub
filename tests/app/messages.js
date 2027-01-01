/* Church & Trellis – browser test, part: Messages (sending to the staff, a care group and a message group; reading them).
 * One part of tests/app.test.js, which starts the browser and runs every part in turn: node tests/app.test.js */
'use strict';
module.exports = async function (ctx) {
  const { check, finish, seedDocs, session } = ctx;
  let docs, s, t, officeMessage, officeDocs;
  console.log('Messages:');
  // "Who is this for?": open it from the To box, read the choices, or pick one
  const choices = async s => { await s.page.click('#ms-to-btn'); await s.page.waitForSelector('#modal .ms-choose'); const k = await s.page.$$eval('#modal .ms-choose .ms-aud', o => o.map(x => x.dataset.key)); await s.page.click('#modal [data-act="hub:close"]'); return k; };
  const pick = async (s, k) => { await s.page.click('#ms-to-btn'); await s.page.waitForSelector('#modal .ms-choose'); await s.page.click('#modal .ms-aud[data-key="' + k + '"]'); await s.settle(); };

  // An Administrator sets up a message group and writes to the staff
  s = await session('linda.pillay@example.com', seedDocs()); await s.go('messages/groups');
  await s.page.fill('#mg-new', 'Welcome team'); await s.page.click('[data-act="messages:addgroup"]'); await s.settle(); docs = await s.docsNow();
  const mg = Object.keys(docs).find(k => /^msgGroups\//.test(k) && docs[k].name === 'Welcome team').split('/')[1];
  await s.page.fill('.cg-q[data-for="m-' + mg + '"]', 'tim jac'); await s.page.press('.cg-q[data-for="m-' + mg + '"]', 'Enter'); await s.settle(); await s.page.waitForTimeout(200);
  await s.page.click('[data-act="messages:lead"][data-g="' + mg + '"][data-id="p14"]'); await s.settle();
  await s.page.fill('.cg-q[data-for="m-' + mg + '"]', 'clare'); await s.page.press('.cg-q[data-for="m-' + mg + '"]', 'Enter'); await s.settle(); await s.page.waitForTimeout(200); docs = await s.docsNow();
  check(docs['msgGroups/' + mg].memberIds.join() === 'p14,p15' && docs['msgGroups/' + mg].leaderIds.join() === 'p14', 'an Administrator sets up a message group with a leader and members');
  await s.go('messages/send');
  // A new message starts as one to a single person: the search box first, groups and the Office one tap away
  check(await s.page.$eval('#ms-to', e => e.value) === 'one' && !!(await s.page.$('.cg-q[data-for="ms-one"]')) && !(await s.page.$('#ms-some')) && !(await s.page.$('.ms-pick')), 'a new message starts as one to a single person, with a search box first');
  await s.page.fill('#ms-body', 'Hello'); await s.page.click('[data-act="messages:send"]');
  check((await s.page.textContent('#ms-err')).includes('Choose who it’s for'), 'with nobody chosen it asks who it is for');
  await s.page.fill('#ms-body', '');
  await s.page.fill('.cg-q[data-for="ms-one"]', 'tim jac'); await s.page.waitForSelector('.cg-hits[data-for="ms-one"] .cg-pick');
  check((await s.page.textContent('.cg-hits[data-for="ms-one"] .cg-pick b')) === 'Tim Jacobs', 'people are found and listed by name and surname');
  await s.page.click('.cg-hits[data-for="ms-one"] .cg-pick'); await s.settle();
  check((await s.page.textContent('#ms-to-btn')).includes('Tim Jacobs') && (await s.page.textContent('#ms-reach')).includes('Only Tim Jacobs will see it') && !(await s.page.$('.ms-pick')), 'the person chosen is shown by name and surname, with no checklist');
  await s.page.click('#ms-to-btn'); await s.page.waitForSelector('#modal .ms-choose'); await s.page.click('#modal .ms-aud[data-key="one"]'); await s.settle();
  check(!!(await s.page.$('.cg-q[data-for="ms-one"]')) && !(await s.page.$('#ms-to-btn .ms-ini')), '“One person” in the list goes back to the search');
  const opts = await choices(s);
  check(opts[0] === 'one' && opts[1] === 'office' && opts.includes('people') && opts.includes('staff') && opts.includes('partners') && opts.includes('group/' + mg), 'they can write to the Office, people they choose, the staff, the Church Partners and every group');
  await s.page.click('#ms-to-btn'); await s.page.waitForSelector('#modal .ms-choose');
  check(await s.page.$$eval('#modal .ms-card', c => c.length) === 5 && (await s.page.textContent('#modal .ms-card[data-key="staff"]')).includes('8 people') && !!(await s.page.$('#ms-aud-find')), '“Who is this for?” shows big cards for the Office, chosen people, the staff and the Church Partners, with how many people, and a search');
  await s.page.fill('#ms-aud-find', 'welc'); await s.page.waitForTimeout(300);
  check(await s.page.$$eval('#modal .ms-choose .ms-aud:not([hidden])', b => b.map(x => x.dataset.key).join()) === 'group/' + mg, 'typing part of a name narrows the choices');
  await s.page.fill('#ms-aud-find', ''); await s.page.waitForTimeout(300);
  await s.page.click('#modal .ms-aud[data-key="staff"]'); await s.settle(); await s.page.waitForSelector('#ms-some');
  check(await s.page.$eval('#ms-to', e => e.value) === 'staff' && (await s.page.textContent('#ms-to-btn')).includes('Staff'), 'choosing the staff closes the list and shows it in the To box');
  check((await s.page.textContent('#ms-reach')).includes('Goes to 8 people'), 'it says how many people a message goes to');
  await s.page.click('[data-act="messages:send"]');
  check(!(await s.page.isHidden('#ms-err')) && !(await s.page.$('#modal .overlay')), 'an empty message isn’t sent');
  await s.page.fill('#ms-title', 'Staff meeting'); await s.page.fill('#ms-body', 'Thursday at 9, in the hall. Agenda: https://example.com/agenda');
  await s.page.click('[data-act="messages:send"]'); await s.page.waitForSelector('#modal .overlay');
  check((await s.page.textContent('#modal')).includes('It goes to 7 people.'), 'they are asked to confirm, with how many it goes to');
  await s.page.click('[data-act="messages:sendnow"]'); await s.settle(); docs = await s.docsNow();
  const sent = Object.keys(docs).filter(k => /^messages\//.test(k)).map(k => docs[k]);
  check(sent.length === 1 && sent[0].kind === 'staff' && sent[0].to.length === 8 && sent[0].to.includes('p01') && !sent[0].to.includes('p14') && sent[0].readBy.join() === 'p01' && sent[0].fromName === 'Linda Pillay', 'the message is saved with everyone on the staff, read by its sender');
  t = await s.text();
  check(t.includes('Staff meeting') && t.includes('Read by 0 of 7') && !!(await s.page.$('.msg-body a[href="https://example.com/agenda"]')), 'Sent shows it, how many have read it, and web addresses as links');
  check(Object.values(docs).some(d => d.action && /Sent a message to the staff \(8 people\)/.test(d.action)), 'sending is in the audit log (not what it says)');
  await s.go('messages/send');
  check(await s.page.$eval('#ms-to', e => e.value) === 'one' && !!(await s.page.$('.cg-q[data-for="ms-one"]')), 'after sending to a group, the next new message starts with one person again');
  // To one person, from their page; then to people ticked on a checklist
  await s.go('people/p/p14'); await s.page.click('a[href="#/messages/send/people/p14"]'); await s.page.waitForSelector('#ms-body');
  check(await s.page.$eval('#ms-to', e => e.value) === 'people' && !(await s.page.$('.ms-pick')) && (await s.page.textContent('#ms-reach')).includes('Only Tim Jacobs will see it'), '“Send a message” on a person’s page: straight to them by name, no checklist');
  await s.page.fill('#ms-body', 'Thank you for Sunday.'); await s.page.click('[data-act="messages:send"]'); await s.page.waitForSelector('#modal .overlay');
  check((await s.page.textContent('#modal')).includes('Tim Jacobs'), 'the confirmation names the person');
  await s.page.click('[data-act="messages:sendnow"]'); await s.settle(); docs = await s.docsNow();
  check(Object.values(docs).some(d => d.kind === 'people' && d.to.join() === 'p14' && d.audience === 'Tim Jacobs'), 'it goes to that one person');
  await s.go('messages/send/people/p14/birthday'); await s.page.waitForSelector('#ms-body');
  check((await s.page.inputValue('#ms-title')).startsWith('Happy birthday, ') && (await s.page.inputValue('#ms-body')).includes('God will bless you richly') && !(await s.page.$('.ms-pick')), 'a birthday link opens a message to that person with the birthday words ready');
  await s.page.fill('#ms-body', 'x'); await s.go('messages/send/people/p14/birthday');
  check((await s.page.inputValue('#ms-body')) === 'x', 'opening the same link again keeps what was typed');
  await s.go('messages/send'); await pick(s, 'people'); await s.page.waitForSelector('#ms-find');
  await s.page.fill('#ms-body', 'Planning meeting?'); await s.page.click('[data-act="messages:send"]');
  check((await s.page.textContent('#ms-err')).includes('Tick who should get it'), 'nobody ticked: it asks who should get it');
  await s.page.fill('#ms-find', 'jacobs'); await s.page.waitForTimeout(400);
  check(await s.page.$$eval('.ms-row:not([hidden])', r => r.length === 2), 'typing part of a name narrows the checklist');
  await s.page.click('[data-act="messages:tick"][data-on="1"]');
  await s.page.fill('#ms-find', 'megan'); await s.page.waitForTimeout(400); await s.page.check('.ms-row:not([hidden]) .ms-pick');
  check((await s.page.textContent('#ms-reach')).includes('Goes to 3 people'), '“Tick all” ticks the people shown; the count follows');
  await s.page.click('[data-act="messages:send"]'); await s.page.waitForSelector('#modal .overlay'); await s.page.click('[data-act="messages:sendnow"]'); await s.settle(); docs = await s.docsNow();
  check(Object.values(docs).some(d => d.kind === 'people' && d.to.slice().sort().join() === 'p14,p15,p17' && d.body === 'Planning meeting?'), 'the message goes to the three people ticked');
  await s.go('messages/sent'); check((await s.text()).includes('To 3 people'), 'Sent says how many people it went to');
  check((await s.page.$$eval('.me-tabs a', a => a.map(x => x.textContent.replace(/ \(\d+\)$/, '')).join())) === 'Inbox,Sent,All messages', 'Administrators: the tabs are Inbox, Sent and All messages, Message groups');
  await s.go('messages');
  check(!!(await s.page.$('.page-head .btns > a.btn.main[href="#/messages/send"]')) && !!(await s.page.$('.page-head details.menu a[href="#/messages/groups"]')) && !(await s.page.isVisible('a[href="#/messages/groups"]')), 'Write is the main button in the heading, Message groups behind ☰');
  for (const a of ['messages/send', 'messages/groups']) { await s.go(a); check(!!(await s.page.$('main a.msg-crumb[href="#/messages"]')) && !(await s.page.$('.me-tabs')), a + ': a page with the way back to Messages, and no tabs'); }
  const wide = s.page.viewportSize(); await s.page.setViewportSize({ width: 1440, height: 900 }); await s.go('messages/all');
  check(await s.page.$eval('main .msg-chat', e => e.getBoundingClientRect().width) <= 660, 'on a computer the messages keep a reading width');
  await s.page.setViewportSize(wide);
  await s.go('messages/all'); check((await s.text()).includes('Every message sent in Church & Trellis') && !!(await s.page.$('.me-tabs a.on[href="#/messages/all"]')), 'All messages has its own tab');
  await finish(s);

  // A member: their message group's messages, unread until opened; the leader writes to their own group
  const seed = seedDocs();
  seed['msgGroups/mgW'] = { name: 'Welcome team', leaderIds: ['p14'], memberIds: ['p14', 'p15', 'p17'] };
  seed['careGroups/cgM'] = { name: 'Hilton', leaderIds: ['p15'], memberIds: ['p15', 'p17'], names: { p15: 'Clare Jacobs', p17: 'Megan Smith' } };
  seed['messages/m1'] = { kind: 'staff', groupId: '', audience: 'Staff', title: 'Staff only', body: 'Not for members', fromId: 'p01', fromName: 'Linda Pillay', to: ['p01', 'p03'], readBy: ['p01'], createdAt: '2026-11-01 08:00', updatedAt: '2026-11-01 08:00' };
  seed['messages/m2'] = { kind: 'group', groupId: 'mgW', audience: 'Welcome team', title: 'Sunday', body: 'Please be at the door by 9:15.', fromId: 'p01', fromName: 'Linda Pillay', to: ['p14', 'p15', 'p17'], readBy: ['p01'], createdAt: '2026-11-02 08:00', updatedAt: '2026-11-02 08:00' };
  s = await session('tim.jacobs@example.com', seed); await s.go('home');
  check(await s.page.evaluate(() => Store.list('messages').map(m => m.id).join() === 'm2'), 'a member loads only the messages sent to them');
  check((await s.page.textContent('.tabbar')).includes('Messages') && (await s.page.textContent('.tabbar a[href="#/messages"] .badge')).trim() === '1', 'Messages is on the phone menu, with the number of new messages');
  check((await s.text()).includes('1 new message'), 'and in the Home to-do list');
  await s.go('messages'); await s.page.waitForTimeout(500); await s.settle(); docs = await s.docsNow();
  t = await s.text();
  check(t.includes('Please be at the door by 9:15.') && t.includes('From Linda Pillay') && t.includes('To Welcome team') && !!(await s.page.$('.msg.new')), 'the inbox shows the message, who it is from and to, marked as new');
  check(docs['messages/m2'].readBy.join() === 'p01,p14' && !(await s.page.$('a[href="#/messages"] .badge')), 'opening the inbox marks it read (for the sender to see) and the count goes');
  await s.go('messages/send');
  check(await s.page.$eval('#ms-to', e => e.value) === 'one' && await s.page.$$eval('.ms-one-list .ms-rowbtn', b => b.map(x => x.dataset.key).join()) === 'direct/p03,direct/p02', 'a member’s new message starts with the people they may write to, and no one else');
  check((await choices(s)).join() === 'one,office,direct/p03,direct/p02,group/mgW', 'a group leader (a Church Partner) can write to the Office, the ministers and their own group');
  await pick(s, 'office'); await s.page.fill('#ms-body', 'Could the office please call me?');
  await s.page.click('[data-act="messages:send"]'); await s.page.waitForSelector('#modal .overlay'); await s.page.click('[data-act="messages:sendnow"]'); await s.settle();
  docs = await s.docsNow(); officeMessage = Object.entries(docs).find(([k, d]) => /^messages\//.test(k) && d.kind === 'office');
  check(officeMessage && officeMessage[1].to.length === 0 && officeMessage[1].fromId === 'p14', 'a member can send a message to the Office channel without choosing recipients');
  await s.go('messages/sent');
  check(await s.page.$('.msg-status.sent[aria-label="Sent"]'), 'sent messages show an accessible grey sent tick');
  await s.page.click('.msg-chat .msg-status.sent');
  check((await s.page.textContent('.msg-mark-tip')).includes('Sent: on its way'), 'tapping the ticks shows what they mean in a small note');
  await s.page.waitForSelector('.msg-mark-tip', { state: 'detached', timeout: 6000 });
  check(!(await s.page.$('.msg-mark-tip')), 'the note about the ticks goes away by itself');
  check(await s.page.$$eval('.msg-legend-list li', l => l.length) === 4 && (await s.page.textContent('.msg-legend')).includes('Read by some'), 'Sent explains what the signs mean, including “read by some”');
  await s.page.click('.msg-legend > summary');
  check(await s.page.$$eval('.msg-style', l => l.length) === 4 && await s.page.$('.msg-style.on[data-style="ticks"] input:checked') && (await s.page.textContent('.msg-style[data-style="words"]')).includes('iMessage'), 'the delivery signs are four picture cards, ticks chosen, each saying which apps use it');
  check(await s.page.$$eval('.msg-style', l => l.every(c => c.getBoundingClientRect().right <= document.documentElement.clientWidth)), 'the picture cards fit the screen');
  await s.page.click('.msg-style[data-style="post"]'); await s.settle();
  check(await s.page.$eval('.msg-legend', d => d.open) && await s.page.$('.msg-chat .msg-status.sent svg rect'), 'choosing envelopes draws envelopes, and the explanation stays open');
  await s.page.click('.msg-style[data-style="words"]'); await s.settle();
  check((await s.page.textContent('.msg-chat .msg-status.sent')).trim() === 'Sent', 'choosing words writes the state in words');
  check(await s.page.$('.msg-style.on[data-style="words"]'), 'the chosen card is marked'); await s.page.click('.msg-style[data-style="ticks"]'); await s.settle();
  await s.go('messages/send'); await pick(s, 'group/mgW');
  await s.page.fill('#ms-body', 'Thanks, all!'); await s.page.click('[data-act="messages:send"]'); await s.page.waitForSelector('#modal .overlay');
  await s.page.click('[data-act="messages:sendnow"]'); await s.settle(); docs = await s.docsNow();
  const tm = Object.keys(docs).filter(k => /^messages\//.test(k) && docs[k].fromId === 'p14' && docs[k].kind === 'group').map(k => docs[k]);
  check(tm.length === 1 && tm[0].to.join() === 'p14,p15,p17' && tm[0].kind === 'group', 'their message goes to the group');
  officeDocs = docs;
  const tries = await s.page.evaluate(async () => {
    const fs = firebase.firestore(), base = { groupId: '', audience: 'Staff', title: '', body: 'x', fromId: 'p14', fromName: 'Tim Jacobs', readBy: ['p14'] };
    const r = p => p.then(() => 'saved', e => e.code);
    const out = [await r(fs.doc('messages/x1').set(Object.assign({ kind: 'staff', to: ['p01'] }, base))),
      await r(fs.doc('messages/x2').set(Object.assign({}, base, { kind: 'group', groupId: 'mgW', to: ['p14', 'p01'] }))),
      await r(fs.doc('messages/m2').update({ body: 'changed' }))];
    window.__fake.denied.length = 0; return out.join();
  });
  check(tries === 'permission-denied,permission-denied,permission-denied', 'the database refuses a member writing to the staff, adding people who aren’t in their group, or changing a message they received');
  const posing = await s.page.evaluate(async (m) => {
    const fs = firebase.firestore(), r = p => p.then(() => 'saved', e => e.code), base = Object.assign({}, m); delete base.id; delete base._at;
    const out = [await r(fs.doc('messages/y1').set(Object.assign({}, base, { fromName: '  Tim   Jacobs ' }))),
      await r(fs.doc('messages/y2').set(Object.assign({}, base, { fromName: 'Linda Pillay' }))),
      await r(fs.doc('messages/y3').set(Object.assign({}, base, { audience: 'x'.repeat(500) })))];
    window.__fake.denied.length = 0; return out.join();
  }, tm[0]);
  check(posing === 'saved,permission-denied,permission-denied', 'a message carries its sender’s own name: the database refuses one sent under someone else’s name (or with an over-long label)');
  await finish(s);

  // A carer writes to their care group from the Me page
  s = await session('clare.jacobs@example.com', seed); await s.go('me');
  await s.page.click('#my-care a[href="#/messages/send/care/cgM"]'); await s.page.waitForSelector('#ms-to-btn');
  check(await s.page.$eval('#ms-to', e => e.value) === 'care/cgM' && (await choices(s)).length === 5, 'a carer: “Send the group a message” on the Me page opens a message to their care group, with the Office and the ministers also available');
  await s.page.fill('#ms-body', 'Prayer meeting moved to Wednesday.'); await s.page.click('[data-act="messages:send"]'); await s.page.waitForSelector('#modal .overlay');
  await s.page.click('[data-act="messages:sendnow"]'); await s.settle(); docs = await s.docsNow();
  check(Object.values(docs).some(d => d.kind === 'care' && d.groupId === 'cgM' && d.fromId === 'p15' && d.to.join() === 'p15,p17'), 'their message goes to the care group');
  await s.go('messages/send/care/cgM'); await s.page.check('#ms-some'); await s.page.waitForSelector('.ms-pick');
  check(await s.page.$$eval('.ms-pick', c => c.length === 2 && c.every(x => x.checked)) && (await s.page.textContent('.ms-list')).includes('Megan Smith'), '“Only some of them”: the group’s people, all ticked, named even for a carer who isn’t staff');
  await s.page.uncheck('.ms-pick[value="p15"]');
  await s.page.fill('#ms-body', 'Just for you, Megan.'); await s.page.click('[data-act="messages:send"]'); await s.page.waitForSelector('#modal .overlay');
  await s.page.click('[data-act="messages:sendnow"]'); await s.settle(); docs = await s.docsNow();
  check(Object.values(docs).some(d => d.kind === 'care' && d.some === true && d.to.join() === 'p17' && d.body === 'Just for you, Megan.'), 'only the ticked people get it');
  await s.go('messages/send'); check(!(await choices(s)).includes('people'), 'a carer can’t choose people outside their group');
  await s.go('messages/sent');
  check(!(await s.text()).includes('Not for members') && (await s.text()).includes('Prayer meeting moved'), 'Sent shows only their own messages');
  await finish(s);

  // Office staff see Office messages, mark receipt and reading, and can reply directly to the sender
  s = await session('linda.pillay@example.com', officeDocs); await s.go('messages'); await s.page.waitForTimeout(500); await s.settle(); docs = await s.docsNow();
  const replyBtn = '[data-act="messages:reply"][data-id="' + officeMessage[0].split('/')[1] + '"]';
  check((await s.text()).includes('Could the office please call me?') && !!(await s.page.$(replyBtn)), 'Office staff see member messages and can reply directly');
  check(docs[officeMessage[0]].deliveredBy.includes('p01') && docs[officeMessage[0]].readBy.includes('p01'), 'opening the Office inbox updates delivered and read status');
  await s.page.click(replyBtn); await s.page.waitForSelector('#ms-reply');
  check((await s.page.textContent('#modal')).includes('Only Tim Jacobs will see your reply.') && (await s.page.textContent('#modal .msg-quote')).includes('Could the office please call me?'), 'Reply opens a private reply to the member who contacted the Office, showing their message');
  await s.page.click('[data-act="messages:replysend"]');
  check(!(await s.page.isHidden('#ms-rerr')), 'an empty reply isn’t sent');
  await s.page.fill('#ms-reply', 'We will call you shortly.'); await s.page.click('[data-act="messages:replysend"]'); await s.settle(); docs = await s.docsNow();
  check(Object.values(docs).some(d => d.kind === 'direct' && d.to.join() === 'p14' && d.replyTo === officeMessage[0].split('/')[1] && d.body === 'We will call you shortly.'), 'Office staff can reply to the sender');
  officeDocs = docs;
  await finish(s);

  // A Church Partner replies privately to a message from their group; the reply shows what it answers
  s = await session('tim.jacobs@example.com', officeDocs); await s.go('messages'); await s.page.waitForTimeout(400); await s.settle();
  check((await s.text()).includes('We will call you shortly.') && (await s.text()).includes('Replying to:'), 'the reply reaches them, saying what it answers');
  await s.page.click('[data-act="messages:reply"][data-id="m2"]'); await s.page.waitForSelector('#ms-reply');
  await s.page.fill('#ms-reply', 'I will be there.'); await s.page.click('[data-act="messages:replysend"]'); await s.settle(); docs = await s.docsNow();
  const tr = Object.values(docs).find(d => d.kind === 'direct' && d.fromId === 'p14' && d.replyTo === 'm2');
  check(tr && tr.to.join() === 'p01' && tr.title === 'Re: Sunday' && tr.audience === 'Linda Pillay', 'a Church Partner’s reply goes only to the sender, as “Re: …”');
  await finish(s);

  // An attendee (Basic access, not a Church Partner): reads messages; writes only to the Office, the ministers and their Midweek Group leader
  const aSeed = seedDocs(); aSeed['settings/church'].modules = Object.assign({}, aSeed['settings/church'].modules, { life: true });
  aSeed['careGroups/lgA'] = { type: 'life', name: 'Tuesday study', leaderIds: ['p15'], memberIds: ['p15', 'p10'], names: { p15: 'Clare Jacobs' } };
  aSeed['messages/mA'] = { kind: 'people', groupId: '', audience: '', title: 'Welcome', body: 'Welcome to the church!', fromId: 'p02', fromName: 'Thandi Mokoena', to: ['p10', 'p14'], readBy: ['p02'], createdAt: '2026-11-03 08:00', updatedAt: '2026-11-03 08:00' };
  aSeed['messages/mB'] = { kind: 'people', groupId: '', audience: '', title: 'Rota', body: 'Thanks for helping.', fromId: 'p01', fromName: 'Linda Pillay', to: ['p10'], readBy: ['p01'], createdAt: '2026-11-04 08:00', updatedAt: '2026-11-04 08:00' };
  s = await session('jason.naidoo@example.com', aSeed); await s.go('messages'); await s.page.waitForTimeout(400); await s.settle();
  t = await s.text();
  check(t.includes('Welcome to the church!') && t.includes('Thanks for helping.'), 'an attendee receives messages');
  check(!!(await s.page.$('[data-act="messages:reply"][data-id="mA"]')) && !(await s.page.$('[data-act="messages:reply"][data-id="mB"]')), 'they may reply to a minister, but not to other messages');
  await s.go('messages/send');
  check((await choices(s)).join() === 'one,office,direct/p03,direct/p02,direct/p15/lgA', 'they may write to the Office, the ministers and their Midweek Group leader');
  await pick(s, 'direct/p15/lgA'); await s.page.waitForTimeout(200);
  check((await s.page.textContent('#ms-reach')).includes('Only Clare Jacobs will see it.'), 'a message to one person says only they will see it');
  await s.page.fill('#ms-body', 'May I join?'); await s.page.click('[data-act="messages:send"]'); await s.page.waitForSelector('#modal .overlay');
  await s.page.click('[data-act="messages:sendnow"]'); await s.settle(); docs = await s.docsNow();
  check(Object.values(docs).some(d => d.kind === 'direct' && d.groupId === 'lgA' && d.to.join() === 'p15' && d.fromId === 'p10'), 'the message goes to the leader only');
  const aTries = await s.page.evaluate(async () => {
    const fs = firebase.firestore(), base = { groupId: '', audience: '', title: '', body: 'x', fromId: 'p10', fromName: 'Jason Naidoo', readBy: ['p10'], deliveredBy: ['p10'] };
    const r = p => p.then(() => 'saved', e => e.code);
    const out = [await r(fs.doc('messages/y1').set(Object.assign({}, base, { kind: 'direct', replyTo: 'mB', to: ['p01'] }))),
      await r(fs.doc('messages/y2').set(Object.assign({}, base, { kind: 'direct', to: ['p14'] }))),
      await r(fs.doc('directory/p14').get())];
    window.__fake.denied.length = 0; return out.join();
  });
  check(aTries === 'permission-denied,permission-denied,permission-denied', 'the database refuses an attendee replying where Settings doesn’t allow, writing to anyone else, or reading the directory');
  await s.go('people'); t = await s.text();
  check(t.includes('The names of the church’s Church Partners.') && t.includes('Jacobs, Tim') && !(await s.page.$('#main a.pp-row[href="#/people/p/p14"]')) && !t.includes('Naidoo, Priya'), 'People shows Church Partners’ names only (no links, no attenders)');
  await s.go('me'); t = await s.text();
  check(t.includes('as your home church') && t.includes('Apply to become a Church Partner') && t.includes('Basic access'), 'Me invites them to become a Church Partner');
  await finish(s);

  // Settings → Attendees: the Senior Pastor lets attendees only receive, and writes what it takes to become a Church Partner
  const rSeed = seedDocs(); rSeed['settings/church'].seniorPastorId = 'p02';
  s = await session('thandi.mokoena@example.com', rSeed); await s.go('settings');
  const links = await s.page.$$eval('.set-link', a => a.map(x => x.getAttribute('href')).join());
  check(links === '#/settings/application,#/settings/access', 'the Senior Pastor opens Settings for the membership application and Access and roles (attendees) only' + (links ? '' : ': ' + (await s.text()).slice(0, 200)));
  await s.go('settings/attendees');
  check(await s.page.$$eval('.st-att', c => c.map(x => x.value + ':' + x.checked).join()) === 'names:true,directory:false,write:true,reply:false,board:false', 'by default attendees see names and may write');
  await s.page.uncheck('.st-att[value="names"]'); await s.page.uncheck('.st-att[value="write"]'); await s.page.click('[data-act="settings:attendees"]'); await s.settle(); docs = await s.docsNow();
  check(JSON.stringify(docs['settings/church'].attendeeCan) === '[]', 'they can change it (saved for the database rules too)');
  await s.go('settings/application'); await s.page.waitForSelector('[data-act="people:reqedit"]');
  await s.page.click('[data-act="people:reqedit"]'); await s.page.waitForSelector('#ap-req-t');
  await s.page.fill('#ap-req-t', '# Becoming a Church Partner\n- Be 18 or older\n- Come to a membership class'); await s.page.fill('#ap-req-l', 'https://example.com/doc');
  await s.page.click('[data-act="people:reqsave"]'); await s.settle(); docs = await s.docsNow();
  check(docs['partnerInfo/requirements'] && docs['partnerInfo/requirements'].text.includes('membership class') && docs['partnerInfo/requirements'].link === 'https://example.com/doc', 'the requirements are saved');
  rSeed['settings/church'].attendeeCan = []; rSeed['partnerInfo/requirements'] = docs['partnerInfo/requirements'];
  rSeed['messages/mA'] = aSeed['messages/mA'];
  await finish(s);
  s = await session('jason.naidoo@example.com', rSeed); await s.go('messages'); await s.page.waitForTimeout(400);
  check(!(await s.page.$('a[href="#/messages/send"]')) && !(await s.page.$('[data-act="messages:reply"]')), 'an attendee the church lets only receive: no Write, no Reply');
  check(!(await s.page.$('.me-tabs')), '… and with only an Inbox, no row of tabs');
  check(!(await s.page.$('nav a[href="#/people"]')), 'and no People page when they may not see names');
  await s.go('me'); await s.page.waitForTimeout(400); t = await s.text();
  check(t.includes('What becoming a Church Partner involves') && !!(await s.page.$('#me-apply a[href="https://example.com/doc"]')), 'Me shows what it takes to become a Church Partner, with the link');
  await finish(s);

  // Rosters → Messages: a reminder to someone who hasn't replied; they say they can't make it from the message; the roster team hears
  console.log('Messages about the roster:');
  const rs = seedDocs();
  s = await session('linda.pillay@example.com', rs); await s.go('settings/services'); await s.page.waitForSelector('#st-rteam');
  check((await s.page.textContent('#st-rteam')).includes('Sipho Dlamini'), 'Settings → Church Services lists who hears about roster replies (Roster coordinators always)');
  await s.page.fill('.cg-q[data-for="st-rteam"]', 'clare'); await s.page.waitForTimeout(250);
  await s.page.click('#st-rteam [data-act="settings:rtadd"][data-id="p15"]'); await s.settle(); docs = await s.docsNow();
  check((docs['settings/church'].rosterExtra || []).join() === 'p15' && docs['settings/church'].rosterTeam.includes('p15') && docs['settings/church'].rosterTeam.includes('p05'), 'an Administrator adds someone else (e.g. the church secretary) to hear about roster replies');
  Object.assign(rs['settings/church'], { rosterExtra: docs['settings/church'].rosterExtra, rosterTeam: docs['settings/church'].rosterTeam });
  // A Pastor would read the reasons people give: whoever adds one is told first, and the list says so (28 Dec 2026)
  check(!(await s.page.$('#modal .dialog')) && !(await s.page.textContent('#st-rteam')).includes('can read the reasons'), '…at once, with no warning, as she is not a Pastor');
  const addPastor = async () => { await s.page.fill('.cg-q[data-for="st-rteam"]', 'thandi'); await s.page.click('#st-rteam [data-act="settings:rtadd"][data-id="p02"]'); await s.page.waitForSelector('#modal .dialog'); };
  await addPastor(); t = await s.page.textContent('#modal');
  check(t.includes('is a Pastor') && t.includes('can read the reason that person gives') && !(await s.docsNow())['settings/church'].rosterExtra.includes('p02'), 'choosing a Pastor first says they will read the reasons people give; nothing is saved yet');
  check(!(await s.page.textContent('#st-rteam')).includes('Only an Administrator can add a Pastor'), '…and an Administrator is not told that only an Administrator can');
  await s.page.click('#modal .dlg-foot [data-act="hub:close"]'); await s.settle();
  check(!(await s.docsNow())['settings/church'].rosterExtra.includes('p02'), '…Cancel adds nobody');
  await addPastor(); await s.page.click('#modal [data-act="settings:rtadd"][data-sure]'); await s.settle(); docs = await s.docsNow();
  check(docs['settings/church'].rosterExtra.join() === 'p15,p02' && docs['settings/church'].rosterTeam.includes('p02') && !(await s.page.$('#modal .dialog')), '…and the button adds them and closes the window');
  check((await s.page.textContent('#st-rteam .item:has([data-id="p02"])')).includes('Pastor – can read the reasons people give'), '…and the list says so beside the name');
  await finish(s);
  s = await session('sipho.dlamini@example.com', rs); await s.go('rosters'); await s.page.waitForTimeout(300);
  await s.page.click('.ro-sum [data-act="rosters:remind"]'); await s.page.waitForSelector('[data-act="rosters:remindnow"]');
  check((await s.page.textContent('#modal')).includes('Tim Jacobs'), 'they are asked to confirm, with the names of those to remind');
  await s.page.click('[data-act="rosters:remindnow"]'); await s.settle(); docs = await s.docsNow();
  const rem = Object.keys(docs).filter(k => /^messages\//.test(k) && docs[k].kind === 'roster' && docs[k].roster === 'remind').map(k => Object.assign({ id: k.split('/')[1] }, docs[k]));
  const timRem = rem.find(m => m.to.join() === 'p14');
  check(rem.length > 0 && !!timRem && timRem.turns.includes('kTim') && timRem.fromId === 'p05', 'the roster coordinator reminds those who haven’t replied: one message each, about their turns');
  rem.forEach(m => { rs['messages/' + m.id] = Object.assign({}, m); delete rs['messages/' + m.id].id; });
  await finish(s);
  s = await session('tim.jacobs@example.com', rs); await s.go('messages'); await s.page.waitForTimeout(400); t = await s.text();
  check(t.includes('Reminder: please reply about serving') && !!(await s.page.$('.msg-turns [data-act="rosters:reply"][data-id="kTim"][data-s="declined"]')), 'the volunteer sees the reminder with their turn, and can answer it right there');
  await s.page.click('.msg-turns [data-act="rosters:reply"][data-id="kTim"][data-s="declined"]'); await s.page.waitForSelector('#modal [data-act="rosters:declinego"]'); await s.page.click('#modal [data-act="rosters:declinego"]'); await s.settle(); docs = await s.docsNow();
  const dec = Object.keys(docs).filter(k => /^messages\//.test(k) && docs[k].kind === 'roster' && docs[k].roster === 'declined').map(k => docs[k]);
  check(docs['assignments/kTim'].status === 'declined' && dec.length === 1 && dec[0].to.join() === rs['settings/church'].rosterTeam.join() && dec[0].turns.join() === 'kTim', 'saying they can’t makeit tells the roster team (Administrators, Roster coordinators and the chosen people)');
  const other = Object.keys(docs).find(k => /^assignments\//.test(k) && docs[k].personId !== 'p14');
  const fakeNotes = await s.page.evaluate(async ([m, otherId]) => {
    const fs = firebase.firestore(), r = p => p.then(() => 'saved', e => e.code), base = Object.assign({}, m); delete base._at;
    const out = [await r(fs.doc('messages/z1').set(Object.assign({}, base, { turns: [otherId] }))),
      await r(fs.doc('messages/z2').set(Object.assign({}, base, { roster: 'covered', turns: [otherId] }))),
      await r(fs.doc('messages/z3').set(Object.assign({}, base, { turns: ['kTim', otherId] })))];
    window.__fake.denied.length = 0; return out.join();
  }, [dec[0], other.split('/')[1]]);
  check(fakeNotes === 'permission-denied,permission-denied,permission-denied', 'the roster team only hears “can’t make it” about the sender’s own turn (and “taking their place” only from whoever said yes)');
  await finish(s);

  // Rosters → Change person: a turn given to the wrong person is changed in one go; the first person's message is taken
  // back if they haven't opened it, or they are told they're no longer needed if they have
  console.log('Changing who serves on the roster:');
  const cs = seedDocs(), askTim = (read) => ({ kind: 'roster', groupId: '', audience: '', roster: 'ask', turns: ['kTim'], title: 'Can you serve?', body: 'Door', fromId: 'p05', fromName: 'Sipho Dlamini',
    to: ['p14'], deliveredBy: ['p05'], readBy: read ? ['p05', 'p14'] : ['p05'], createdAt: '2026-11-01T08:00:00.000Z', updatedAt: '2026-11-01T08:00:00.000Z' });
  cs['messages/askTim'] = askTim(false);
  s = await session('sipho.dlamini@example.com', cs); await ctx.toSlot(s, 'kTim');
  await s.page.click('[data-act="rosters:slot"][data-id="kTim"]'); await s.page.click('[data-act="rosters:change"][data-id="kTim"]'); await s.page.waitForTimeout(200);
  check((await s.page.textContent('#modal')).includes('Instead of Tim') && !(await s.page.$('#modal [data-act="rosters:pick"][data-person="p14"]')), 'Change person offers the rest of the team, not the person being changed');
  const newId = await s.page.evaluate(() => [...document.querySelectorAll('#modal [data-act="rosters:pick"][data-r="kTim"]:not([disabled])')].map(b => b.dataset.person).find(id => (Store.get('people', id) || {}).email));
  await s.page.click('#modal [data-act="rosters:pick"][data-r="kTim"][data-person="' + newId + '"]'); await s.settle(); docs = await s.docsNow();
  const swapped = Object.keys(docs).filter(k => k.startsWith('assignments/') && docs[k].positionId === 'door' && docs[k].serviceId === cs['assignments/kTim'].serviceId && docs[k].personId === newId);
  const askedNew = Object.keys(docs).filter(k => /^messages\//.test(k) && docs[k].roster === 'ask' && docs[k].to.join() === newId);
  check(!!newId && !docs['assignments/kTim'] && swapped.length === 1 && askedNew.length === 1, 'the turn changes hands in one go, and the new person is asked');
  check(!docs['messages/askTim'] && !Object.keys(docs).some(k => /^messages\//.test(k) && docs[k].roster === 'off'), 'Tim hadn’t opened his message yet: it is taken back quietly');
  await finish(s);
  cs['messages/askTim'] = askTim(true);
  s = await session('sipho.dlamini@example.com', cs); await ctx.toSlot(s, 'kTim');
  await s.page.click('[data-act="rosters:slot"][data-id="kTim"]'); await s.page.click('[data-act="rosters:remove"][data-id="kTim"]'); await s.page.click('[data-act="rosters:remove"][data-id="kTim"]'); await s.settle(); docs = await s.docsNow();
  const off = Object.keys(docs).filter(k => /^messages\//.test(k) && docs[k].roster === 'off').map(k => docs[k]);
  check(!docs['assignments/kTim'] && !!docs['messages/askTim'] && off.length === 1 && off[0].to.join() === 'p14' && off[0].body.includes('no longer needed'), 'Tim had read it: taken off the roster, he is told he’s no longer needed');
  await finish(s);
  delete cs['assignments/kTim']; cs['messages/offTim'] = Object.assign({}, off[0]);
  s = await session('tim.jacobs@example.com', cs); await s.go('messages'); await s.page.waitForTimeout(400); t = await s.text();
  check(t.includes('No longer needed') && t.includes('no longer needed for this') && !(await s.page.$('[data-act="rosters:reply"][data-id="kTim"]')), 'Tim sees “No longer needed”, with nothing to answer');
  await finish(s);

  /* ---------- Notes a phone works out for itself (one shape for notes, step 2a; js/notes.js) ---------- */
  console.log('Notes worked out on the phone:');
  const noteSeed = seedDocs(); delete noteSeed['serveOffers/so2'];   // the demo's request to join Band B has a note of its own (tests/app/teams.js)
  noteSeed['partnerApps/paW'] = { personId: 'p10', status: 'waiting', createdAt: '2026-12-15 10:00', directory: true };
  noteSeed['partnerApps/paX'] = { personId: 'p12', status: 'waiting', createdAt: '2026-12-16 11:00', directory: true };
  noteSeed['messages/on_partnerApp_paW'] = { kind: 'office', groupId: '', audience: '', about: 'partnerApp', title: 'Partnership application', body: 'Stored words', fromId: 'p10', fromName: 'Jason Naidoo', to: [], deliveredBy: ['p10'], readBy: ['p10'], createdAt: '2026-12-15 10:00' };
  const keptNotes = page => page.evaluate(() => Object.keys(localStorage).filter(k => k.indexOf('church_hub_notes:') === 0).map(k => localStorage.getItem(k)).join(' '));
  s = await session('linda.pillay@example.com', noteSeed);
  const unreadLocal = () => s.page.evaluate(() => Msg.unread(Store.list('messages'), Hub.user().id, true).filter(m => m.local && !['unmatched', 'apartAsk', 'together', 'togetherTell'].includes(m.about)).map(m => m.id).join());   // unmatched: Tim's place on Door, where he doesn't serve (tests/app/serving.js); the other three: the demo's serving groups and waiting request (tests/app/together.js)
  check(await unreadLocal() === 'on_partnerApp_paX', 'an Administrator: the application that has no stored notice is worked out on the phone, and new');
  await s.go('messages'); await s.page.waitForSelector('.msg');
  const shownIds = await s.page.$$eval('.msg.in', a => a.map(x => x.dataset.id));
  check(shownIds.filter(x => x === 'on_partnerApp_paW').length === 1 && shownIds.filter(x => x === 'on_partnerApp_paX').length === 1, 'Messages shows each application once – the stored notice in place of the worked-out one with its id');
  check(!!(await s.page.evaluate(() => Store.get('messages', 'on_partnerApp_paW').local)) === false && /Jason Naidoo has applied/.test(await s.text()) && (await s.page.$$('.msg [data-act="messages:reply"][data-id="on_partnerApp_paX"]')).length === 0, '…the stored one wins; a worked-out note has no Reply (it isn’t stored)');
  await s.page.waitForTimeout(700);
  check(await unreadLocal() === '' && /on_partnerApp_paX/.test(await keptNotes(s.page)), 'opening Messages marks it read – kept on this device');
  await s.page.reload(); await s.page.waitForSelector('.app'); await s.page.waitForTimeout(300);
  check(await unreadLocal() === '' && (await s.page.evaluate(() => Store.list('messages').some(m => m.id === 'on_partnerApp_paX' && m.local))), '…and still read after a reload');
  await s.page.evaluate(() => Store.remove('messages', 'on_partnerApp_paX')); await s.settle();
  check(!(await s.page.evaluate(() => !!Store.get('messages', 'on_partnerApp_paX'))) && /on_partnerApp_paX/.test(await keptNotes(s.page)), 'Delete hides a worked-out note on this device');
  docs = await s.docsNow();
  check(!docs['messages/on_partnerApp_paX'] && !(await s.page.evaluate(() => window.__fake.writes)).some(w => w.some(x => /on_partnerApp_paX/.test(x))), '…nothing about a worked-out note is ever written to the database (read, delivered or deleted)');
  await s.page.evaluate(() => document.querySelector('[data-act="hub:signout"]').click()); await s.page.waitForSelector('[data-act="hub:signoutyes"]');
  await s.page.click('[data-act="hub:signoutyes"]'); await s.page.waitForSelector('.signin-card'); await s.settle();
  check(await keptNotes(s.page) === '', 'signing out clears what this device kept about worked-out notes');
  await finish(s);
  s = await session('tim.jacobs@example.com', noteSeed);
  check(!(await s.page.evaluate(() => Store.list('messages').some(m => m.local && m.kind === 'office'))), 'a member is never shown the Office notices');
  await finish(s);
  // The demo: worked out too, read kept through a reload
  {
    const context = await ctx.browser.newContext({ serviceWorkers: 'block' }), page = await context.newPage(), errs = [];
    page.on('pageerror', e => errs.push(e.message));
    await page.route(u => !u.href.startsWith('http://127.0.0.1'), r => r.abort());
    const DEMO = ctx.BASE + '?demo';
    await page.goto(DEMO); await page.selectOption('#si-any', 'p01'); await page.click('[data-act="hub:signinany"]'); await page.waitForSelector('.app');
    const nid = await page.evaluate(() => { const a = Store.put('partnerApps', { personId: 'p12', status: 'waiting' }); return Notes.officeId('partnerApp', a); });
    const one = await page.evaluate(id => { const m = Store.get('messages', id); return m && m.local && Msg.isUnread(m, Hub.user().id, true); }, nid);
    await page.evaluate(id => Store.markRead([id], Hub.user().id), nid);
    await page.reload(); await page.waitForSelector('.app'); await page.waitForTimeout(300);
    const still = await page.evaluate(id => { const m = Store.get('messages', id); return !!m && !Msg.isUnread(m, Hub.user().id, true); }, nid);
    check(one && still && errs.length === 0, 'the demo: an Administrator’s worked-out notice shows, and reading it is kept through a reload' + (errs.length ? ': ' + errs[0] : ''));
    await context.close();
  }

  /* ---------- Messages are deleted two years after they were sent (js/store.js messagesTidy; docs/POPIA.md "Messages inside the app") ---------- */
  console.log('Messages deleted after two years:');
  {
    const LINDA = 'linda.pillay@example.com', DAYS = 864e5, T0 = Date.now(), at = n => ({ seconds: Math.round((T0 - n * DAYS) / 1000) }), on = n => new Date(T0 - n * DAYS).toISOString().slice(0, 16).replace('T', ' ');
    const LISTS = ['people', 'details', 'directory', 'names', 'pickNames', 'contacts', 'families', 'consents', 'skills', 'assignments', 'guardians', 'officeNotes', 'teams', 'positions', 'services', 'groups', 'messages', 'blockouts', 'away'];
    const note = (id, ago, more) => Object.assign({ kind: 'people', groupId: '', audience: 'Tim Jacobs', title: 'Made up ' + id, body: 'Words of ' + id, fromId: 'p05', fromName: 'Sipho Dlamini', to: ['p14'], deliveredBy: ['p05', 'p14'], readBy: ['p05', 'p14'], createdAt: on(ago), updatedAt: on(ago), _at: at(ago - 1) }, more);
    /** The church with these messages; every record of the big lists has its change time, as in a church that has used the app for a while. */
    const church = msgs => { const x = seedDocs(); Object.keys(x).forEach(k => { const b = k.split('/'); if (b.length === 2 && LISTS.includes(b[0])) { if (b[0] === 'messages') delete x[k]; else x[k]._at = at(1); } });
      x['settings/church'].push = { on: true, key: 'B' + 'A'.repeat(86) }; Object.keys(msgs).forEach(k => { x['messages/' + k] = msgs[k]; }); return x; };
    const few = () => church({ old1: note('old1', 900), old2: note('old2', 731), dec: note('dec', 800, { kind: 'roster', roster: 'declined', turns: ['kGone'], fromId: 'p14', fromName: 'Tim Jacobs', to: ['p01'], deliveredBy: ['p14', 'p01'], readBy: ['p14', 'p01'] }),
      reply: note('reply', 700, { kind: 'direct', replyTo: 'old1', audience: 'Linda Pillay', fromId: 'p14', fromName: 'Tim Jacobs', to: ['p01'], deliveredBy: ['p14', 'p01'], readBy: ['p14', 'p01'] }), young: note('young', 3), slowClock: note('slowClock', 2500, { _at: at(10) }), noDate: note('noDate', 900, { createdAt: 'some day' }),
      welcome_k9: note('welcome_k9', 900, { kind: 'roster', roster: 'welcome', turns: ['k9'] }) });
    const ALL = 'dec,noDate,old1,old2,reply,slowClock,welcome_k9,young', LEFT = 'noDate,reply,slowClock,welcome_k9,young';
    const inDb = d => Object.keys(d).filter(k => /^messages\//.test(k)).map(k => k.slice(9)).sort().join();
    const lines = d => Object.values(d).filter(x => x && x.action && /two years ago/.test(x.action)).map(x => x.action + '|' + x.target);
    const tidy = p => p.page.evaluate(() => Store.live.messagesTidy());
    /** The next opening on the same device: the database as it is (or as given), and what the device has a copy of. */
    const keeps = p => p.page.addInitScript(() => { const F = window.__fake, db = sessionStorage.getItem('__db'); if (F && db) { Object.keys(F.docs).forEach(k => delete F.docs[k]); F.seed(JSON.parse(db)); F.cache = JSON.parse(sessionStorage.getItem('__copy')); }
      if (F && sessionStorage.getItem('__slow')) F.fromCache = new RegExp(sessionStorage.getItem('__slow')); });
    const again = async (p, o) => { await p.page.evaluate(x => { window.dispatchEvent(new Event('pagehide')); const now = JSON.stringify(window.__fake.docs); sessionStorage.setItem('__copy', now); sessionStorage.setItem('__db', x.db ? JSON.stringify(x.db) : now); sessionStorage.setItem('__slow', x.slow || ''); Object.keys(localStorage).filter(k => k.indexOf('church_hub_last_live:') === 0).forEach(k => localStorage.removeItem(k)); }, o || {});   // (away for longer than Firebase remembers: what it reads is charged)
      await p.page.reload(); await p.page.waitForSelector('.app', { timeout: 15000 }); await p.settle(); await p.page.waitForTimeout(200); };

    const d0 = few(); d0['declineNotes/dec'] = { fromId: 'p14', to: ['p01'], text: 'Away', createdAt: on(5), updatedAt: on(5) };   // (dated so that only its message takes it along)
    s = await session(LINDA, d0); await keeps(s);
    await s.page.waitForFunction(() => !window.__fake.docs['messages/old2'], null, { timeout: 30000 }); await s.settle(); docs = await s.docsNow();
    check(inDb(docs) === LEFT, 'an Administrator opens the app: the messages of more than two years ago are gone, by themselves; a younger one, a reply, one from a phone with a wrong clock, one without a date and a welcome stay');
    check(['old1', 'old2', 'dec'].every(id => docs['goneStaff/messages~' + id]) && !docs['declineNotes/dec'], '… each leaves its note for other devices, and why someone couldn’t make it goes too');
    check(lines(docs).join() === 'Deleted 3 messages sent more than two years ago|messages', '… one line in the audit log, with how many and nothing else');
    check(!Object.keys(docs).some(k => /^history\//.test(k) && /messages/.test(JSON.stringify(docs[k]))) && !(await s.page.evaluate(() => { const t = document.querySelector('.toast'); return !!t && t.offsetParent !== null && /message/i.test(t.textContent); })), '… no version, no word on the screen');
    check(!Object.keys(docs).some(k => /^pushQueue\//.test(k)), '… and no note for phone notifications: nobody is nudged about a deletion');
    await s.go('messages'); t = await s.text(); check(/A reply/.test(t) && /Words of reply/.test(t) && !/Words of old1/.test(t), 'a young reply to a message that has gone still shows, as “A reply”');
    const more = JSON.parse(JSON.stringify(docs)); more['messages/late'] = note('late', 850);
    await again(s, { db: more }); check(await tidy(s) === 0 && inDb(await s.docsNow()).includes('late'), 'opened again the same day: nothing more is deleted');
    await s.go('privacy/retention'); check(/Messages are deleted two years after they were sent/.test(await s.text()), 'Privacy → Retention says so');
    await finish(s);

    // Never on another sign-in, in View as, offline, or by the device's copy alone
    for (const [who, mail] of [['a Pastor', Object.keys(seedDocs()).find(k => k.startsWith('roles/') && seedDocs()[k].role === 'pastor').slice(6)], ['a member', 'tim.jacobs@example.com']]) {
      s = await session(mail, few()); const role = await s.page.evaluate(() => Hub.user().appRole); await s.settle();
      check((who === 'a Pastor') === (role === 'pastor') && await tidy(s) === 0 && inDb(await s.docsNow()) === ALL, who + '’s app deletes nothing'); await finish(s);
    }
    s = await session(LINDA, few()); await keeps(s);
    await s.page.evaluate(() => Store.preview('member')); await s.settle(); check(await tidy(s) === 0, 'in View as: nothing');
    await s.page.evaluate(() => Store.preview('admin')); await s.settle(); check(inDb(await s.docsNow()) === ALL && await tidy(s) === 3, '… and back as themselves they go'); await finish(s);
    s = await session(LINDA, few()); await keeps(s);
    await s.page.evaluate(() => Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => false })); check(await tidy(s) === 0 && inDb(await s.docsNow()) === ALL, 'offline: nothing');
    await s.page.evaluate(() => { delete window.navigator.onLine; }); await again(s, { slow: '^messages$' });
    check(await tidy(s) === 0 && inDb(await s.docsNow()) === ALL, 'opened from the device’s own copy: nothing');
    await s.page.evaluate(() => window.__fake.confirm()); await s.settle(); await s.page.evaluate(() => { window.__fake.failWrite = /^messages\/dec$/; });
    check(await tidy(s) === 2 && inDb(await s.docsNow()) === 'dec,' + LEFT, '… and once the database has answered they go; one that fails stops nothing else');
    await finish(s);
    // The signal goes half-way
    s = await session(LINDA, few()); await s.page.evaluate(() => { window.__fake.afterApply = ops => { if (ops.some(o => /^messages\//.test(o.path) && !o.data)) Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => false }); }; });
    check(await tidy(s) === 1 && inDb(await s.docsNow()).split(',').length === 7 && !(await s.page.evaluate(() => Object.keys(localStorage).some(k => /outbox/i.test(k) && /messages\//.test(localStorage.getItem(k) || '')))), 'the signal goes after the first: it stops, and nothing waits in the offline list');
    await s.page.evaluate(() => { delete window.navigator.onLine; }); await finish(s);

    // What it costs: 150 old messages; and what the phones of others read afterwards
    const lots = {}; for (let i = 0; i < 150; i++) lots['m' + String(i).padStart(3, '0')] = note('m' + i, 1000 - i, { _at: at(500) }); lots.young = note('young', 3);
    const before = church(lots);
    s = await session(LINDA, before); await keeps(s); const by = () => s.page.evaluate(() => Object.assign({}, Store.stats().reads.by));
    await s.page.evaluate(() => Store.live.stampOld()); await s.settle(); await s.page.evaluate(() => { window.__fake.writes.length = 0; window.__undo = History.undoSize(); }); let r0 = await by();
    const n1 = await tidy(s); await s.settle(); let r1 = await by(), w = await s.page.evaluate(() => window.__fake.writes.filter(x => x.some(p => /^delete messages\//.test(p)))); const day1 = await s.docsNow();
    check(n1 === 100 && inDb(day1).split(',').length === 51 && !day1['messages/m099'] && !!day1['messages/m100'], 'of 150 old messages 100 go on the first day, the oldest');
    check(await s.page.evaluate(() => History.undoSize() === window.__undo), '… and Undo offers none of them');
    check(w.length === 100 && w.every(x => x.length === 2 && x.some(p => /^goneStaff\/messages~/.test(p))), '… 100 deletes and 100 notes, each pair in one write');
    check((r1.messages || 0) === (r0.messages || 0), '… and no message is read to find them'); console.log('    reads of the Administrator’s app during it: messages ' + ((r1.messages || 0) - (r0.messages || 0)) + ', deletion notes ' + ((r1.goneStaff || 0) - (r0.goneStaff || 0)));
    await again(s); check(await s.page.evaluate(() => Store.list('messages').length) >= 51 && !(await s.page.evaluate(() => !!Store.get('messages', 'm000'))), 'the next opening, from the copy and what changed: those are still gone');
    await s.page.evaluate(() => Object.keys(localStorage).filter(k => /messagesTidy/.test(k)).forEach(k => localStorage.setItem(k, '2020-01-01')));
    check(await tidy(s) === 50 && inDb(await s.docsNow()) === 'young' && !(await s.page.evaluate(() => Store.list('messages').some(m => /^m\d/.test(m.id)))), 'the other 50 on the second day, and they leave the screen');
    await finish(s);
    const coord = Object.keys(before).find(k => k.startsWith('roles/') && before[k].role === 'rosters').slice(6);
    for (const [who, mail] of [['a member', 'tim.jacobs@example.com'], ['a Roster coordinator', coord]]) {
      s = await session(mail, before); await keeps(s); await again(s); const a = await by();
      if (who === 'a member') { await s.go('messages'); check(/Words of m149/.test(await s.text()) || await s.page.evaluate(() => Store.list('messages').some(m => m.id === 'm000')), 'a member has the old messages…'); }
      await again(s, { db: day1 }); const b = await by(); const diff = k => (b[k] || 0) - (a[k] || 0);
      console.log('    ' + who + ', the next opening: messages ' + (a.messages || 0) + ' → ' + (b.messages || 0) + ', deletion notes ' + (a.goneStaff || 0) + ' → ' + (b.goneStaff || 0));
      if (who === 'a member') check(!(await s.page.evaluate(() => Store.list('messages').some(m => m.id === 'm000'))) && !b.goneStaff, '… and at the next opening those deleted have left the Inbox, without reading a note');
      else check(diff('goneStaff') >= 0 && diff('goneStaff') <= 201, 'a Roster coordinator reads each note, once or twice at most (' + diff('goneStaff') + ')');
      await finish(s);
    }
  }

  // A request to swap dates that was taken back after the message arrived: the message says so, with nothing to tap
  const gone = seedDocs(), when = new Date(Date.now() - 36e5).toISOString().slice(0, 16).replace('T', ' ');
  const sv = Object.keys(gone).filter(k => /^services\//.test(k)).map(k => k.slice(9))[0];
  gone['assignments/gone1'] = { serviceId: sv, positionId: 'door', personId: 'p14', status: 'accepted', state: 'published', teamId: 'welcome', periodId: gone['services/' + sv].date.slice(0, 7), source: 'auto', createdAt: when, updatedAt: when };
  gone['messages/ask1'] = { kind: 'roster', roster: 'cover', groupId: '', audience: 'Sam Peters', title: 'Can we swap dates?', body: 'Made up words', fromId: 'p14', fromName: 'Tim Jacobs', to: ['p19'], deliveredBy: ['p19'], readBy: [], turns: ['gone1'], createdAt: when, updatedAt: when };
  s = await session('sam.peters@example.com', gone); await s.go('messages'); await s.settle();
  check((await s.text()).includes('This request is no longer open.') && !(await s.page.$('#main [data-act="rosters:takeyes"]')), 'a request to swap that is gone: the message says it is no longer open');
  await finish(s);

  /* ---------- a shared conversation (step leader-message): Tim leads the sound desk, Kavi (under 18, someone who attends) serves there, Grace is the children's minister ---------- */
  const talk = more => { const x = seedDocs(); x['details/p20'] = Object.assign({}, x['details/p20'], { birthDate: (new Date().getFullYear() - 15) + '-01-01' }); x['people/p20'].category = 'Attender';
    x['settings/church'].childMinisterIds = ['p04']; x['settings/church'].attendeeCan = ['names', 'write'];
    x['assignments/ledT'] = Object.assign({}, x['assignments/' + Object.keys(x).filter(k => /^assignments\//.test(k))[0].split('/')[1]], { personId: 'p20', positionId: 'sound', teamId: 'tech', state: 'published', status: 'accepted' });
    const m = (id, from, name, to, body, at, o) => { x['messages/' + id] = Object.assign({ kind: 'direct', groupId: '', audience: '', title: '', body, fromId: from, fromName: name, to, deliveredBy: [from], readBy: [from], createdAt: at, updatedAt: at }, o); };
    m('led1', 'p14', 'Tim Jacobs', ['p20', 'p04'], 'Can you come at 8:30?', '2026-11-01 09:00', { about: 'turn', aboutId: 'ledT', groupId: 'children', audience: 'Kavi G.' });
    if (more) more(x, m); return x; };
  const bubble = (s, id) => s.page.evaluate(id => { const a = document.querySelector('.msg[data-id="' + id + '"]'); return a ? { who: a.querySelector('.msg-who').textContent.replace(/\s+/g, ' ').trim(), why: (a.querySelector('.msg-why') || {}).textContent || '', reply: !!a.querySelector('[data-act="messages:reply"]'), del: !!a.querySelector('[data-act="messages:del"]'), read: (a.querySelector('.msg-read') || {}).textContent || '' } : null; }, id);
  const answer = async (s, id, words) => { await s.page.click('.msg[data-id="' + id + '"] [data-act="messages:reply"]'); await s.page.waitForSelector('#ms-reply'); const says = (await s.page.textContent('#modal')).replace(/\s+/g, ' '); await s.page.fill('#ms-reply', words); await s.page.click('#modal [data-act="messages:replysend"]'); await s.settle();
    docs = await s.docsNow(); const k = Object.keys(docs).filter(k => /^messages\//.test(k) && docs[k].body === words)[0]; return { says, m: k && docs[k] }; };
  let b, r;
  s = await session('tim.jacobs@example.com', talk()); await s.go('messages/sent'); b = await bubble(s, 'led1');
  check(b && /^To Kavi (Govender|G\.) and the children’s minister$/.test(b.who) && !b.del && !b.why && /the children’s minister/.test(b.read), 'the leader’s own message: to the person and the children’s minister, with no Delete (' + (b && b.who) + ')');
  check(!/under 18|\bchild\b/i.test(await s.text()), '…and the leader’s screen says nothing about age');
  await finish(s);
  s = await session('kavi.govender@example.com', talk()); await s.go('messages'); b = await bubble(s, 'led1');
  check(b && b.who === 'From Tim Jacobs · To you and the children’s minister' && b.reply && !b.why, 'the young person sees who else has it, and may answer, though attendees may not reply in this church (' + (b && b.who) + ')');
  r = await answer(s, 'led1', 'Yes, I will be there');
  check(r.says.includes('Your reply goes to Tim Jacobs and the children’s minister.') && !/Only Tim/.test(r.says), 'the reply window says it goes to both');
  check(r.m && r.m.to.join() === 'p14,p04' && r.m.replyTo === 'led1' && r.m.kind === 'direct', '…and it does: to the leader and the children’s minister');
  await s.go('messages/sent'); const own = Object.keys(docs).find(k => docs[k].body === 'Yes, I will be there').split('/')[1]; b = await bubble(s, own);
  check(b && b.who === 'To Tim Jacobs and the children’s minister' && !b.del, '…shown so among their sent messages, with no Delete');
  await finish(s);
  const later = (x, m) => { m('led2', 'p20', 'Kavi Govender', ['p14', 'p04'], 'Yes', '2026-11-01 09:10', { replyTo: 'led1' }); m('led3', 'p14', 'Tim Jacobs', ['p20', 'p04'], 'Good', '2026-11-01 09:20', { replyTo: 'led2' }); };
  s = await session('grace.ndlovu@example.com', talk(later)); await s.go('messages'); b = await bubble(s, 'led1');
  check(b && /^From Tim Jacobs · To Kavi (Govender|G\.) and you$/.test(b.who) && /^You get a copy because Kavi (Govender|G\.) is under 18 and you are a children’s minister\.$/.test(b.why) && b.reply, 'the children’s minister sees who it is to, and why there is a copy (' + (b && b.who + ' | ' + b.why) + ')');
  b = await bubble(s, 'led2'); check(b && b.who === 'From Kavi Govender · To Tim Jacobs and you' && !!b.why, 'the answer too');
  r = await answer(s, 'led3', 'I am near if you need me');
  check(/Your reply goes to Tim Jacobs and Kavi (Govender|G\.)\./.test(r.says) && r.m && r.m.to.join() === 'p14,p20', 'an answer from the children’s minister goes to the leader and the young person');
  await finish(s);
  s = await session('tim.jacobs@example.com', talk(later)); await s.go('messages'); r = await answer(s, 'led2', 'See you then');
  check(r.m && r.m.to.join() === 'p20,p04', 'the leader’s answer goes to the young person and the children’s minister'); await finish(s);
  s = await session('kavi.govender@example.com', talk((x, m) => { later(x, m); delete x['messages/led1']; })); await s.go('messages'); b = await bubble(s, 'led3');
  check(b && b.who === 'From Tim Jacobs · To you and one other person', 'the first message is gone: “and one other person” (' + (b && b.who) + ')'); await finish(s);
  s = await session('linda.pillay@example.com', talk(later)); await s.go('messages/all'); b = await bubble(s, 'led1');
  check(b && b.del && /^From Tim Jacobs · To Kavi (Govender|G\.) and the children’s minister$/.test(b.who), 'an Administrator sees it under All, and may delete it'); await finish(s);
  s = await session('kavi.govender@example.com', talk((x, m) => { x['details/p20'].birthDate = '1990-01-01'; m('led1', 'p14', 'Tim Jacobs', ['p20'], 'Hello', '2026-11-01 09:00', { about: 'turn', aboutId: 'ledT', audience: 'Kavi G.' }); x['settings/church'].attendeeCan = ['names', 'write', 'reply']; })); await s.go('messages'); b = await bubble(s, 'led1');
  check(b && b.who === 'From Tim Jacobs · To you' && b.reply && !b.why, 'a leader’s message to an adult looks like any other'); r = await answer(s, 'led1', 'Fine');
  check(/Only Tim Jacobs will see your reply/.test(r.says) && r.m.to.join() === 'p14', '…and is answered privately'); await finish(s);

  /* ---------- the time on a message is the phone's own (walk-through 2, F3) ---------- */
  {
    const d = seedDocs();
    // Stamps are kept in UTC: 06:00 there is 08:00 in South Africa, and 22:30 the day before is half past midnight today
    const m = (id, at) => { d['messages/' + id] = { kind: 'direct', groupId: '', audience: 'Tim Jacobs', title: id, body: 'Made-up words', fromId: 'p01', fromName: 'Linda Pillay', to: ['p14'], deliveredBy: ['p01'], readBy: ['p01'], createdAt: at, updatedAt: at }; };
    m('Morning', '2027-01-15 06:00'); m('Night', '2027-01-14 22:30');
    const ses = await session('tim.jacobs@example.com', d, { date: '2027-01-15T09:00:00+02:00', timezone: 'Africa/Johannesburg' });
    await ses.go('messages'); await ses.page.waitForSelector('.msg-time');
    const at = title => ses.page.evaluate(t => [...document.querySelectorAll('.msg')].filter(x => x.querySelector('.msg-top b').textContent === t).map(x => x.querySelector('.msg-time').textContent.trim()).join(), title);
    check(await at('Morning') === 'Today 08:00', 'a message made at 08:00 here reads Today 08:00 (' + await at('Morning') + ')');
    check(await at('Night') === 'Today 00:30', '…and one made half an hour after midnight reads Today, not Yesterday 22:30 (' + await at('Night') + ')');
    await finish(ses);
  }
};
