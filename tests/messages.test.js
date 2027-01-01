/* Tests for js/messages.js (messages inside the app). Run: node tests/messages.test.js */
'use strict';
const M = require('../js/messages.js');
let fails = 0;
function ok(c, what) { if (!c) { fails++; console.log('  ✗ ' + what); } else console.log('  ✓ ' + what); }

const people = [
  { id: 'a', firstName: 'Ann', lastName: 'Lee', category: 'Staff', staff: { category: 'Pastoral Staff' }, familyRole: 'adult', email: 'ann@example.com', appRole: 'pastor' },
  { id: 'b', firstName: 'Ben', lastName: 'Ngcobo', category: 'Church Partner', staff: { category: 'Support Staff' }, familyRole: 'adult', email: 'ben@example.com', appRole: 'member' },
  { id: 'c', firstName: 'Cara', lastName: 'Smit', category: 'Church Partner', familyRole: 'adult', email: 'cara@example.com', appRole: 'none' },
  { id: 'd', firstName: 'Dan', preferredName: 'Danny', lastName: 'Pike', category: 'Church Partner', familyRole: 'adult', email: '', appRole: 'member' },
  { id: 'e', firstName: 'Eve', lastName: 'Pike', category: 'Church Partner', familyRole: 'child' },
  { id: 'f', firstName: 'Frank', lastName: 'Old', category: 'Deceased', familyRole: 'adult', active: false },
  { id: 'g', firstName: 'Gail', lastName: 'Left', category: 'Church Partner', familyRole: 'adult', active: false, staff: {} },
  { id: 'h', firstName: 'Hope', lastName: 'Visitor', category: 'Attender', familyRole: 'adult' }
];
const careGroups = [{ id: 'cg1', name: 'Hilton', leaderIds: ['c'], memberIds: ['c', 'd'] }];
const msgGroups = [{ id: 'mg1', name: 'Worship leaders', leaderIds: ['b'], memberIds: ['b', 'h'] }, { id: 'mg2', name: 'Alpha team', leaderIds: [], memberIds: ['a'] }];
const lifeGroups = [{ id: 'lg1', type: 'life', name: 'Tuesday Bible study', leaderIds: ['d'], memberIds: ['d', 'b'] }];
const d = { people, careGroups, lifeGroups, msgGroups };

console.log('Who a message goes to');
ok(M.recipients('staff', '', d).join() === 'a,b', 'staff: everyone with staff details who is still active (a Church Partner on the staff too)');
ok(M.recipients('partners', '', d).join() === 'b,c,d', 'Church Partners: active adults only – not children, people who left or died, or Attenders');
ok(M.recipients('care', 'cg1', d).join() === 'c,d', 'a care group: its carers and members');
ok(M.recipients('group', 'mg1', d).join() === 'b,h', 'a message group: its leaders and members');
ok(M.recipients('life', 'lg1', d).join() === 'd,b' && M.recipients('care', 'lg1', d).length === 0, 'a life group: its leaders and members (not as a care group)');
ok(M.recipients('group', 'nope', d).length === 0 && M.recipients('odd', '', d).length === 0, 'nobody for a group that doesn’t exist');

console.log('Who may send to whom');
const pastor = { id: 'a', manager: true }, carer = { id: 'c', manager: false }, leader = { id: 'b', manager: false }, member = { id: 'd', manager: false };
ok(M.audiences(pastor, d).map(x => x.kind + ':' + (x.groupId || x.name)).join() === 'office:Office,people:Chosen people,staff:Staff,partners:Church Partners,care:cg1,life:lg1,group:mg2,group:mg1', 'Administrators and Pastors: Office, chosen people, staff, Church Partners, every care group, life group and message group (by name)');
ok(M.audiences(carer, d).map(x => x.kind + ':' + (x.groupId || x.name)).join() === 'office:Office,care:cg1', 'a carer: Office and their own care group');
ok(M.audiences(leader, d).map(x => x.kind + ':' + (x.groupId || x.name)).join() === 'office:Office,direct:lg1,group:mg1', 'a group leader: Office, the leader of the Midweek Group they are in, and their own group');
ok(M.audiences(member, d).map(x => x.kind + ':' + (x.groupId || x.name)).join() === 'office:Office,life:lg1', 'a life group leader: Office and their own life group');
ok(M.audiences({ id: 'h', manager: false }, d).map(x => x.kind).join() === 'office', 'every signed-in member can message the Office');
ok(M.maySend(member, 'life', 'lg1', d) && !M.maySend(carer, 'life', 'lg1', d), 'a life group\u2019s leader may send to it; others may not');
ok(M.maySend(member, 'office', '', d), 'any signed-in member may send to the Office');
ok(!M.maySend(carer, 'people', '', d) && M.maySend(pastor, 'people', '', d), 'only Administrators and Pastors choose people one by one');
ok(M.maySend(carer, 'care', 'cg1', d) && !M.maySend(carer, 'staff', '', d) && !M.maySend(member, 'care', 'cg1', d) && !M.maySend(leader, 'group', 'mg2', d) && M.maySend(pastor, 'partners', '', d) && !M.maySend(pastor, 'everyone', '', d), 'maySend agrees');

console.log('Attendees, Church Partners and replies');
const dm = Object.assign({ ministers: [{ id: 'a', name: 'Ann Lee' }] }, d);
const attendee = { id: 'b', manager: false, attendee: true, can: M.attendeeCan({}) }, quiet = { id: 'b', manager: false, attendee: true, can: [] };
ok(M.partnerLevel(people[1]) && M.partnerLevel(people[0]) && !M.partnerLevel(people[7]) && !M.partnerLevel(null), 'Church Partner access: Church Partners and staff (by their category), not Attenders');
ok(M.attendeeCan({}).join() === 'names,write' && M.attendeeCan({ attendeeCan: ['reply', 'odd'] }).join() === 'reply' && M.attendeeCan({ attendeeCan: [] }).length === 0, 'what attendees may do: names and writing unless the church chose otherwise (unknown choices dropped)');
ok(M.audiences(attendee, dm).map(x => x.kind + ':' + (x.personId || x.name) + (x.groupId ? '@' + x.groupId : '')).join() === 'office:Office,direct:a,direct:d@lg1,group:Worship leaders@mg1', 'an attendee may write to the Office, the ministers and the leader of their Midweek Group');
ok(M.audiences(quiet, dm).map(x => x.kind).join() === 'group', 'an attendee the church lets only receive: no Office, ministers or leaders (only a group they lead)');
ok(M.maySend(attendee, 'direct', '', dm, 'a') && M.maySend(attendee, 'direct', 'lg1', dm, 'd') && !M.maySend(attendee, 'direct', '', dm, 'c') && !M.maySend(attendee, 'direct', 'lg1', dm, 'c') && !M.maySend(quiet, 'office', '', dm), 'maySend: direct only to a minister or their own group’s leader');
ok(M.audiences(pastor, dm).every(x => x.kind !== 'direct'), 'Administrators and Pastors choose people instead');
const fromA = { id: 'm1', kind: 'partners', title: 'Sunday', fromId: 'a', fromName: 'Ann Lee', to: ['b', 'c', 'd'] }, fromC = { id: 'm2', kind: 'care', title: '', fromId: 'c', fromName: 'Cara Smit', to: ['b', 'd'] };
ok(M.mayReply(fromC, { id: 'd', manager: false }, dm) && M.mayReply(fromA, attendee, dm) && !M.mayReply(fromC, attendee, dm) && !M.mayReply(fromA, quiet, dm), 'Church Partners reply to anything sent to them; attendees only to a minister (when they may write)');
ok(M.mayReply(fromC, { id: 'b', manager: false, attendee: true, can: ['reply'] }, dm), 'unless the church lets attendees reply');
ok(M.sent([{ id: 'w1', kind: 'office', about: 'partnerApp', fromId: 'p5', to: [], local: true }, { id: 's1', kind: 'office', fromId: 'p5', to: [] }], 'a', true).map(m => m.id).join() === 's1', 'Sent / All messages: never a note the reader’s phone worked out (it was never sent)');
ok(!M.mayReply(Object.assign({}, fromC, { local: true }), { id: 'd', manager: false }, dm) && !M.mayReply(Object.assign({}, fromC, { local: true }), pastor, dm), 'not to a note the reader’s phone worked out (js/notes.js): it isn’t stored, so there is nothing for a reply to answer');
ok(!M.mayReply(fromA, { id: 'a', manager: true }, dm) && !M.mayReply(fromA, { id: 'h', manager: false }, dm) && M.mayReply({ id: 'o', kind: 'office', fromId: 'd', to: [] }, pastor, dm), 'not to your own, not to one that didn’t come to you; the office replies to the Office channel');
ok([{ id: 'd', manager: false }, { id: 'b', manager: true }].every(w => M.mayReply(fromC, w, dm) && !M.mayReply(Object.assign({}, fromC, { fromName: 'Deleted person' }), w, dm)), 'not to somebody whose information was deleted: it would reach nobody');
const r = M.reply(fromA, ' Thank you! ', people[1]);
ok(r.kind === 'direct' && r.to.join() === 'a' && r.replyTo === 'm1' && r.title === 'Re: Sunday' && r.audience === 'Ann Lee' && r.body === 'Thank you!' && r.fromId === 'b', 'a reply goes privately to the sender, as "Re: …"');
ok(M.reply(Object.assign({}, fromA, { title: 'Re: Sunday' }), 'x', people[1]).title === 'Re: Sunday' && M.reply(fromC, 'x', people[1]).title === '' && M.reply(fromA, ' ', people[1]).error === 'empty', 'no "Re: Re:"; no subject stays none; an empty reply is refused');
ok(M.make({ kind: 'direct', personId: 'b', name: 'Ben' }, '', 'Hi', people[1], d).error === 'nobody', 'not a message to yourself');

console.log('Writing a message');
const m = M.make({ kind: 'care', groupId: 'cg1', name: 'Hilton' }, '  Tuesday  ', '  Bring a plate, please. ', people[2], d);
ok(m.kind === 'care' && m.audience === 'Hilton' && m.title === 'Tuesday' && m.body === 'Bring a plate, please.' && m.fromId === 'c' && m.fromName === 'Cara Smit' && m.to.join() === 'c,d' && m.deliveredBy.join() === 'c' && m.readBy.join() === 'c', 'a message: who to, from whom, already delivered to and read by the sender');
const office = M.make({ kind: 'office', name: 'Office' }, '', 'Could someone call me?', people[3], d);
ok(office.kind === 'office' && office.to.length === 0 && office.fromId === 'd' && office.deliveredBy.join() === 'd' && office.readBy.join() === 'd', 'an Office message is saved as a shared channel message, sent by the member');
ok(M.make({ kind: 'care', groupId: 'cg1' }, 'x', '  ', people[2], d).error === 'empty', 'an empty message is refused');
ok(M.make({ kind: 'care', groupId: 'cg1' }, '', 'x'.repeat(M.MAX_BODY + 1), people[2], d).error === 'long', 'a very long one is refused');
ok(M.make({ kind: 'group', groupId: 'none' }, '', 'Hi', people[0], d).error === 'nobody', 'and one to nobody');
ok(M.make({ kind: 'staff', name: 'Staff' }, 'x'.repeat(300), 'Hi', people[3], d).title.length === M.MAX_TITLE && M.make({ kind: 'staff' }, '', 'Hi', people[3], d).fromName === 'Danny Pike', 'a long title is shortened; the sender’s known-as name is used');

console.log('Choosing people from a checklist');
let c = M.make({ kind: 'people', name: 'Chosen people' }, '', 'Can you help on Sunday?', people[0], d, ['d']);
ok(c.kind === 'people' && c.to.join() === 'd' && c.audience === 'Danny Pike' && !c.some, 'one person: the message goes to them, named');
c = M.make({ kind: 'people' }, '', 'Hi', people[0], d, ['b', 'c', 'e', 'f', 'zz']);
ok(c.to.join() === 'b,c' && c.audience === '', 'several people: only adults still in the church (not a child, someone who died, or an unknown id)');
ok(M.make({ kind: 'people' }, '', 'Hi', people[0], d, []).error === 'none' && M.make({ kind: 'people' }, '', 'Hi', people[0], d).error === 'none', 'nobody ticked: refused');
c = M.make({ kind: 'care', groupId: 'cg1', name: 'Hilton' }, '', 'Hi', people[2], d, ['d', 'b']);
ok(c.to.join() === 'd' && c.some === true && c.audience === 'Hilton', 'some of a group: only the ticked people who are in it');
c = M.make({ kind: 'care', groupId: 'cg1', name: 'Hilton' }, '', 'Hi', people[2], d, ['c', 'd']);
ok(c.to.join() === 'c,d' && !c.some, 'everyone in the group ticked: an ordinary group message');
ok(M.make({ kind: 'staff' }, '', 'Hi', people[0], d, ['h']).error === 'none', 'ticking only people outside the group sends nothing');
ok(M.recipients('people', '', d).join() === 'a,b,c,d,h', 'who can be chosen: every adult still in the church');

console.log('Reading');
const msgs = [
  Object.assign({ id: 'm1', createdAt: '2026-11-01 08:00' }, m),
  { id: 'm2', createdAt: '2026-11-03 09:00', fromId: 'a', to: ['a', 'b', 'd'], readBy: ['a', 'b'] },
  { id: 'm3', createdAt: '2026-11-02 09:00', fromId: 'a', to: ['b'], readBy: ['a'] },
  { id: 'office', createdAt: '2026-11-04 09:00', kind: 'office', fromId: 'd', to: [], deliveredBy: ['d'], readBy: ['d'] }
];
ok(M.inbox(msgs, 'd').map(x => x.id).join() === 'm2,m1' && M.inbox(msgs, 'h').length === 0, 'the inbox: messages sent to me, newest first');
ok(M.inbox(msgs, 'a', true).some(x => x.id === 'office') && M.inbox(msgs, 'b', false).every(x => x.kind !== 'office'), 'only the Office staff inbox includes the shared Office channel');
{
  const wait = { id: 'w1', kind: 'life', groupId: 'lg1', fromId: 'a', to: ['a', 'd'], readBy: [], showFrom: 2000, createdAt: '2026-11-19T10:00:00Z' };
  ok(M.inbox([wait], 'd', false, 1000).length === 0 && M.unread([wait], 'd', false, 1000).length === 0 && M.inbox([wait], 'd', false, 2000).length === 1 && M.isUnread(wait, 'd', false, 3000), 'a message sent "on the day" arrives then (not before)');
  ok(M.arrived(wait, 'a', 1000), 'its sender sees it straight away');
}
ok(M.unread(msgs, 'd').map(x => x.id).join() === 'm1,m2' && M.unread(msgs, 'b').map(x => x.id).join() === 'm3' && M.unread(msgs, 'c').length === 0 && M.unread(msgs, 'a', true).some(x => x.id === 'office'), 'unread: not opened yet, including Office messages for staff, and never my own');
{
  const rr = { id: 'rr_day_2027-01-09_d', kind: 'roster', roster: 'tomorrow', fromId: 'd', to: ['d'], readBy: [], createdAt: '2027-01-08 14:00' };
  ok(M.isUnread(rr, 'd') && M.sent([rr], 'd').length === 0 && M.selfNote(rr), 'a roster reminder written to oneself counts as new, and never shows under Sent');
  ok(!M.selfNote(Object.assign({}, rr, { roster: 'declined', to: ['x'] })) && !M.selfNote(Object.assign({}, rr, { to: ['x'] })), '…but not a roster message to others');
}
ok(M.sent(msgs, 'a').map(x => x.id).join() === 'm2,m3' && M.sent(msgs, 'x', true).length === 4, 'sent: mine, or everyone’s for Administrators and Pastors');
ok(M.status({ fromId: 'a', deliveredBy: ['a'], readBy: ['a'] }) === 'sent'
  && M.status({ fromId: 'a', deliveredBy: ['a', 'b'], readBy: ['a'] }) === 'delivered'
  && M.status({ fromId: 'a', deliveredBy: ['a', 'b'], readBy: ['a', 'b'] }) === 'read', 'status progresses from sent to delivered to read');
// As on WhatsApp, a message to several people: two ticks once it reached everyone, blue once everyone read it
const grp = { fromId: 'a', to: ['a', 'b', 'c'], deliveredBy: ['a', 'b'], readBy: ['a', 'b'] };
ok(M.status(grp) === 'sent', 'a group message read by one of two still shows one tick until it reaches everyone');
ok(M.status(Object.assign({}, grp, { deliveredBy: ['a', 'b', 'c'], readBy: ['a'] })) === 'delivered', '…two grey ticks once everyone has it');
ok(M.status(Object.assign({}, grp, { deliveredBy: ['a', 'b', 'c'], readBy: ['a', 'b', 'c'] })) === 'read', '…blue ticks once everyone has read it');
const ppl = [{ id: 'b', email: 'b@x.org', appRole: 'member' }, { id: 'c', email: '', appRole: 'none' }];
ok(M.status(Object.assign({}, grp, { deliveredBy: ['a', 'b', 'c'], readBy: ['a', 'b'] })) === 'some', '…the first tick turns blue once it has reached everyone and some have read it');
ok(M.markStyle('ZA') === 'ticks' && M.markStyle('') === 'ticks' && M.markStyle('cn') === 'circle' && M.markStyle('JP') === 'words', 'the signs follow what the church’s country is used to');
ok(M.markStyle('ZA', 'post') === 'post' && M.markStyle('CN', 'ticks') === 'ticks' && M.markStyle('ZA', 'nonsense') === 'ticks', '…unless the person chose their own');
ok(M.status(grp, ppl) === 'read', 'someone who can’t sign in (never able to open it) doesn’t hold the ticks back');
const cnt = M.counts(Object.assign({}, grp, { to: ['a', 'b', 'c', 'd'], deliveredBy: ['a', 'b', 'c'] }));
ok(cnt.of === 3 && cnt.delivered === 2 && cnt.read === 1 && cnt.waiting.join() === 'd', 'counts: went to, delivered, read, and who hasn’t got it yet');
ok(M.status({ fromId: 'a', kind: 'office', to: [], deliveredBy: ['a', 'x'], readBy: ['a'] }) === 'delivered', 'to the Office: delivered as soon as someone in the office has it');
ok(JSON.stringify(M.seen(msgs[1])) === '{"of":2,"n":1}', 'seen by 1 of 2 (the sender doesn’t count)');
ok(M.inApp(['a', 'b', 'c', 'd', 'x'], people).join() === 'a,b', 'who can open it in the app: signs in, with an email address');
ok(M.mayDelete(msgs[0], carer) && !M.mayDelete(msgs[0], member) && M.mayDelete(msgs[1], pastor), 'the sender, Administrators and Pastors may delete a message');
{
  const hello = { kind: 'roster', roster: 'welcome', fromId: carer.id, to: ['x'] };
  ok(!M.mayDelete(hello, carer) && M.mayDelete(hello, pastor) && M.mayDelete(Object.assign({}, hello, { roster: 'lead' }), carer), '…but a welcome to a team isn’t its sender’s to delete (it is sent once)');
}

console.log('Message groups');
let g = M.placeIn(msgGroups[1], 'c', true, 'Cara Smit');
ok(g.memberIds.join() === 'a,c' && g.leaderIds.join() === 'c' && g.names.c === 'Cara Smit' && msgGroups[1].memberIds.length === 1, 'adding a leader, with their name (the original is untouched)');
ok(M.placeIn(g, 'c', true) === null && M.placeIn(g, 'c', false).leaderIds.length === 0, 'nothing changes when nothing changes; a leader can stop leading');
ok(M.takeOut(g, 'c').memberIds.join() === 'a' && M.takeOut(g, 'c').leaderIds.length === 0 && !M.takeOut(g, 'c').names.c && M.takeOut(g, 'z') === null, 'taking someone out');

// leadership groups (the Council): Administrators, Pastors and anyone on the group may write to it
const dl = Object.assign({}, d, { leaderBodies: [{ id: 'lb1', name: 'Church Council', memberIds: ['c', 'd'] }] });
ok(M.recipients('leaders', 'lb1', dl).join() === 'c,d' && M.audiences({ id: 'c', manager: false }, dl).some(x => x.kind === 'leaders' && x.groupId === 'lb1'), 'a leadership group: its members get it; a member may write to it');
ok(!M.maySend({ id: 'h', manager: false }, 'leaders', 'lb1', dl) && M.maySend({ id: 'h', manager: true }, 'leaders', 'lb1', dl) && M.maySend({ id: 'd', manager: false }, 'leaders', 'lb1', dl), 'someone not on it can’t (Administrators and Pastors can)');
// who has read it
const rm = { fromId: 'c', to: ['c', 'd', 'e', 'f'], readBy: ['c', 'e'] };
ok(M.readers(rm).read.join() === 'e' && M.readers(rm).unread.join() === 'd,f', 'the sender sees who has read it and who hasn’t');

// roster messages (js/mod-rosters.js): you're on the roster, please reply, someone can't make it
{
  const ask = M.rosterNote('ask', ['d', 'd', 'a'], ['x1', 'x2', 'x1'], people[0], 'You are on the roster', 'Reading, 6 Dec');
  ok(ask.kind === 'roster' && ask.roster === 'ask' && ask.to.join() === 'd' && ask.turns.join() === 'x1,x2' && ask.readBy.join() === 'a', 'asking someone to serve: one message to them about their turns (not to the sender)');
  ok(M.rosterNote('declined', ['a'], ['x1'], people[0], '', 'No').error === 'nobody' && M.rosterNote('remind', ['d'], [], people[0], '', 'x').error === 'empty' && M.rosterNote('other', ['d'], ['x1'], people[0], '', 'x').error === 'kind', 'nothing is sent without someone to send to, a turn, or a known kind');
  ok(!M.maySend({ id: 'a', manager: true }, 'roster', '', d) && !M.audiences({ id: 'a', manager: true }, d).some(x => x.kind === 'roster'), 'roster messages are never written by hand on the Write page');
  const r = M.rosterNote('declined', ['a', 'b'], ['x1'], people[3], 'Can’t make it', 'Reading');
  ok(M.mayReply(Object.assign({ id: 'm1' }, r), { id: 'a', manager: true }, d), 'the roster coordinator can reply privately to someone who can’t make it');
  // A service's time or venue changed: the note 'back' (the service is on) that carries the change, so the words can be made in the reader's language
  const c = { time: '08:30', venue: '', was: { time: '08:00', venue: 'Town | “Hall”' } }, ch = M.changeNote(['d'], ['sv1', 'x1'], people[0], 'Changed', 'Time: 08:30', c);
  ok(ch.roster === 'back' && ch.to.join() === 'd' && ch.turns.join() === 'sv1,x1' && M.isChange(ch) && JSON.stringify(M.changeOf(ch)) === JSON.stringify(c), 'a changed time or venue: the note carries the new and the old');
  const un = M.changeNote(['d'], ['x1'], people[0], 'Changed', 'Time: 08:30', { time: '08:30', venue: 'Town', was: null });
  ok(M.changeOf(un).was === null && M.changeOf(un).venue === 'Town', '…or only the new one');
  ok(M.changeOf(M.rosterNote('back', ['d'], ['x1'], people[0], 'Back on', 'Good news')) === null && !M.isChange(ask) && M.changeOf(null) === null, 'a service that is back on, or any other note, is not a change');
  ['change:', 'change:{', 'change:5', 'change:[1,2]', 'change:["25:00",""]', 'change:["08:30","' + 'x'.repeat(500) + '"]'].forEach(x => ok(M.isChange(Object.assign({}, ch, { aboutId: x })) && M.changeOf(Object.assign({}, ch, { aboutId: x })) === null, 'a change that can’t be read is never shown as “back on”: ' + x.slice(0, 24)));
  ok(M.changeNote([], ['x1'], people[0], 'x', 'y', c).error === 'nobody', 'nobody to tell: no note');
}

// To the librarians (kind library): the list in the settings, read when the message is sent – never kept by hand
{
  console.log('To the librarians');
  const dl = Object.assign({}, d, { library: true, librarianIds: ['b', 'c', 'b'] });
  const att = { id: 'h', manager: false, attendee: true, can: [] }, quiet = { id: 'h', manager: false, attendee: true, can: [] };
  ok(M.recipients('library', '', dl).join() === 'b,c', 'the librarians are exactly the people in the settings (once each)');
  ok(M.audiences(att, dl).map(x => x.kind).join() === 'library' && M.maySend(quiet, 'library', '', dl), 'an attendee who may not write to the Office may still write to the librarians');
  ok(!M.audiences(att, Object.assign({}, dl, { library: false })).some(x => x.kind === 'library') && !M.audiences(att, Object.assign({}, dl, { librarianIds: [] })).some(x => x.kind === 'library'), 'not offered when the Library is off or nobody is a librarian');
  ok(!M.audiences({ id: 'b', manager: false }, Object.assign({}, dl, { librarianIds: ['b'] })).some(x => x.kind === 'library'), 'not offered to the only librarian (nobody else to write to)');
  const m = M.make({ kind: 'library', name: 'Librarians' }, 'A book', 'Do you have Knowing God?', people[7], dl, ['c']);
  ok(m.kind === 'library' && m.to.join() === 'b,c' && m.audience === '' && !m.some && m.fromId === 'h', 'it goes to every librarian (no ticking, no names kept on it)');
  const own = M.make({ kind: 'library' }, '', 'Hello', people[1], Object.assign({}, dl, { myIds: ['b', 'c'] }));
  ok(own.error === 'nobody', 'a librarian writing to the librarians: not to themselves or anyone on their sign-in – nobody left, nothing sent');
  ok(M.make({ kind: 'library' }, '', 'Hello', people[1], dl).to.join() === 'c', 'a librarian’s message goes to the other librarians');
  const got = Object.assign({ id: 'L1' }, m);
  ok(M.status(Object.assign({}, got, { readBy: ['h'] })) === 'sent' && M.status(Object.assign({}, got, { readBy: ['h', 'c'] })) === 'read', 'the sender’s ticks are as for the Office: read once a librarian has read it (no counts of who)');
  ok(M.mayReply(got, { id: 'c', manager: false, attendee: true, can: [] }, dl) && !M.mayReply(got, { id: 'd', manager: false }, dl), 'a librarian it reached may reply (even with Basic access); anyone else may not');
  const r = M.reply(got, 'Yes, come by on Sunday', people[2]);
  ok(r.kind === 'direct' && r.to.join() === 'h' && r.replyTo === 'L1', 'the reply goes privately to the sender only');
  ok(M.counts(got).of === 0 && M.counts(Object.assign({}, got, { readBy: ['h', 'b'] })).of === 0, 'no numbers for the ticks: how many librarians there are is never hinted at');
}

// Under 18 (decided 10 Dec 2026): the librarians and the first of the children's ministers, the church secretary and the Rector
// that has anyone in it once the child's own sign-in is left out (firestore.rules libNote checks the same)
{
  console.log('To the librarians, from someone under 18');
  const A = require('../js/access.js'), today = '2026-12-10';
  ok(A.under18({ familyRole: 'child' }, today) && A.under18({ familyRole: 'adult', birthDate: '2008-12-11' }, today) && !A.under18({ familyRole: 'adult', birthDate: '2008-12-10' }, today)
    && !A.under18({ familyRole: 'adult' }, today) && !A.under18({ familyRole: 'adult', birthDate: 'soon' }, today), 'under 18: marked as a child, or born less than 18 years ago (18 on the day itself)');
  ok(A.under18({ birthDate: '2008-02-29' }, '2026-02-28') && !A.under18({ birthDate: '2008-02-29' }, '2026-03-01'), 'a 29 February birthday: 18 on 1 March');
  ok(A.holders('childMinisters', { childMinisterIds: ['k1', 'k1', '', 3, 'k2'] }).join() === 'k1,k2' && A.holders('secretary', { secretaryIds: 'k1' }).length === 0 && A.holders('secretary', {}).length === 0, 'designated jobs: as chosen, once each, nothing guessed');
  const kid = { id: 'k', firstName: 'Kim', lastName: 'Ndlovu', familyRole: 'child' }, teen = { id: 't', firstName: 'Tom', lastName: 'Zulu', familyRole: 'adult', birthDate: '2009-06-01' };
  const st = { modules: { library: true }, librarianIds: ['b', 'c'], childMinisterIds: ['cm1', 'cm2'], secretaryIds: ['s1'], seniorPastorId: 'r1', rosterExtra: ['s9'] };
  const dk = ids => Object.assign(M.libraryData(st, ids || []), { today });
  const lt = M.libraryTo(kid, dk());
  ok(lt.extra === 'children' && lt.to.join() === 'b,c,cm1,cm2' && lt.n === 2, 'a child: the librarians and the children’s ministers');
  ok(M.libraryTo(teen, dk()).extra === 'children', 'a 17-year-old not marked as a child counts as under 18 (birth date)');
  ok(M.libraryTo({ id: 'x', familyRole: 'adult' }, dk()).to.join() === 'b,c' && M.libraryTo({ id: 'x', familyRole: 'adult' }, dk()).extra === '', 'an adult: exactly the librarians, nothing else');
  ok(M.libraryTo(kid, Object.assign(dk(), { childMinisterIds: [] })).to.join() === 'b,c,s1', 'no children’s ministers: the church secretary');
  ok(M.libraryTo(kid, Object.assign(dk(), { childMinisterIds: [], secretaryIds: [] })).to.join() === 'b,c,r1', 'neither: the Senior Pastor (Rector)');
  ok(M.libraryTo(kid, Object.assign(dk(), { childMinisterIds: [], secretaryIds: [], seniorPastorId: '' })).extra === 'none', 'none of the three: not sent');
  ok(M.libraryTo(kid, dk(['k', 'cm1', 'cm2'])).to.join() === 'b,c,s1', 'the children’s ministers on the child’s own sign-in are left out, so the next group is used');
  ok(M.libraryTo(kid, Object.assign(dk(['k', 'r1']), { childMinisterIds: [], secretaryIds: [] })).extra === 'none', '… and with the Rector on it too, nobody: not sent');
  ok(M.libraryTo(kid, Object.assign(dk(), { childMinisterIds: ['c'] })).to.join() === 'b,c', 'a children’s minister who is also a librarian: named once');
  ok(M.libraryTo(kid, Object.assign(dk(), { childMinisterIds: [], secretaryIds: [] , seniorPastorId: '' })).to.join() === 'b,c', 'never the roster team’s extra people (rosterExtra) or anyone else guessed');
  const km = M.make({ kind: 'library' }, '', 'Is there a children’s Bible?', kid, dk());
  ok(km.to.join() === 'b,c,cm1,cm2' && km.audience === 'children' && !km.some, 'the message from a child names the group it also went to (audience), not the people');
  const none = M.make({ kind: 'library' }, '', 'Hello', kid, Object.assign(dk(), { childMinisterIds: [], secretaryIds: [], seniorPastorId: '' }));
  ok(none.error === 'grownup', 'with none of the three, the app sends nothing and asks the child to speak to a parent or a leader');
  ok(M.make({ kind: 'library' }, '', 'Hello', { id: 'x', firstName: 'Ann', lastName: 'Lee', familyRole: 'adult' }, dk()).audience === '', 'an adult’s message: no group named');
  ok(M.libraryWho('children', 1) === 'the librarians and the children’s minister' && M.libraryWho('children', 2) === 'the librarians and the children’s ministers'
    && M.libraryWho('secretary') === 'the librarians and the church secretary' && M.libraryWho('rector') === 'the librarians and the Senior Pastor' && M.libraryWho('') === 'the librarians' && M.libraryWho('odd') === 'the librarians', 'the words for who it went to');
}
const on = M.officeNotice('partnerApp', { id: 'p16', firstName: 'Hope', lastName: 'Ndlovu' }, 'Partnership application', 'Hope Ndlovu has applied to become a Church Partner.');
ok(on.kind === 'office' && on.about === 'partnerApp' && on.to.length === 0 && on.fromId === 'p16' && on.readBy.join() === 'p16' && M.officeNotice('other', { id: 'x' }, 't', 'b').error, 'a partnership application tells the office (Administrators and Pastors)');
const ln = M.officeNotice('lifeAsk', { id: 'p16', firstName: 'Hope', lastName: 'Ndlovu' }, 'Asking to join a group', 'Hope Ndlovu asked to join Tuesday group');
ok(ln.kind === 'office' && ln.about === 'lifeAsk' && ln.to.length === 0 && ln.fromId === 'p16', 'asking to join a Midweek Group tells the office too');

{ // Deleted two years after they were sent (Msg.old; js/store.js messagesTidy)
  const D = 864e5, NOW = Date.parse('2028-12-29T10:00:00Z'), day = n => new Date(NOW - n * D).toISOString().slice(0, 16).replace('T', ' ');
  const msg = (id, ago, more) => Object.assign({ id, kind: 'staff', to: ['a'], fromId: 'b', createdAt: typeof ago === 'number' ? day(ago) : ago }, more);
  const go = (list, o) => { o = Object.assign({ stamp: () => NOW - 400 * D, dev: NOW, db: NOW, max: 100 }, o); return M.old(list, o.stamp, o.dev, o.db, o.max).join(); };
  ok(M.KEEP_DAYS === 730 && M.QUIET_DAYS === 90, 'two years and 90 days, in one place');
  ok(go([msg('young', 729), msg('old', 731)]) === 'old', 'a day under two years stays, a day over goes');
  ok(go([msg('m2', 800), msg('m3', 750), msg('m1', 900)]) === 'm1,m2,m3' && go([msg('m2', 800), msg('m3', 750), msg('m1', 900)], { max: 2 }) === 'm1,m2', 'oldest first, never more than the most');
  ok(go([msg('a', 731), msg('b', 100), msg('c', 728)], { dev: NOW + 1095 * D }) === 'a', 'a device three years ahead deletes nothing extra');
  ok(go([msg('a', 731)], { dev: NOW - 1095 * D }) === '', 'a device three years behind deletes less');
  ok(go([msg('a', 5000)], { db: 0 }) === '' && go([msg('a', 5000)], { db: undefined }) === '', 'no time from the database: nothing goes');
  const wrong = [msg('x', '2020-01-01 08:00')];
  ok(go(wrong, { stamp: () => NOW - 10 * D }) === '' && go(wrong, { stamp: () => NOW - 89 * D }) === '' && go(wrong, { stamp: () => NOW - 91 * D }) === 'x', 'dated 2020 by a wrong clock: stays until the database’s own stamp is more than 90 days old');
  ok(go([msg('a', 731)], { stamp: () => undefined }) === 'a' && go([msg('a', 731)], { stamp: () => Infinity }) === '', 'no stamp counts as old; a change still on its way does not');
  ok(go([undefined, null, '', 'yesterday', '2020-13-01 08:00', '2020-02-31 08:00', '2020-01-01 08:00 oops', 1577836800000, { seconds: 1 }].map((c, i) => ({ id: 'u' + i, createdAt: c }))) === '', 'a missing or unreadable date: never');
  ok(go([msg('i', '2020-01-01T08:00:00.000Z'), msg('r', '2020-01-02T08:00'), msg('d', '2020-01-03')]) === 'i,r,d', 'every way the app and its robot have written a date is read');
  ok(go([msg('l', 900, { local: true })]) === '', 'a note the phone worked out itself: never');
  ok(go([msg('o', 740), msg('re', 700, { kind: 'direct', replyTo: 'o' })]) === 'o', 'a reply is judged by its own date');
  ok(go([msg('welcome_k1', 900, { kind: 'roster', roster: 'welcome', turns: ['k1'] }), msg('j', 900, { kind: 'roster', roster: 'joined', turns: ['k1', 'po'] })]) === 'j', 'a welcome to a department stays: it says that it was sent');
}
console.log('A department leader’s message, and shared conversations:');
{
  const lead = { id: 'le', firstName: 'Sipho', preferredName: '', lastName: 'Dlamini' }, a = { turnId: 't1', personId: 'th', name: 'Thabo M.' };
  const d = more => Object.assign({ myIds: ['le', 'wife'], childMinisterIds: ['cm'], secretaryIds: ['se'], seniorPastorId: 're' }, more);
  const one = M.ledMessage(a, '  Can you come at 8:30?  ', lead, d());
  ok(JSON.stringify(one) === JSON.stringify({ kind: 'direct', groupId: '', audience: 'Thabo M.', title: '', body: 'Can you come at 8:30?', fromId: 'le', fromName: 'Sipho Dlamini', to: ['th'], deliveredBy: ['le'], readBy: ['le'], about: 'turn', aboutId: 't1' }), 'to the person alone, about their scheduled position');
  const go = (more, x) => { const m = M.ledMessage(x || a, 'Hi', lead, d(more), true); return m.error || m.to.join() + ' ' + m.groupId; };
  ok(go() === 'th,cm children' && go({ childMinisterIds: ['cm', 'c2', 'cm'] }) === 'th,cm,c2 children', 'with the copy: the person first, then every children’s minister, each once, and which group it was');
  ok(go({ childMinisterIds: [] }) === 'th,se secretary' && go({ childMinisterIds: ['wife'] }) === 'th,se secretary' && go({ childMinisterIds: ['le', 'cm'] }) === 'th,cm children', 'the first group with anyone in it, the leader’s own sign-in left out');
  ok(go({ childMinisterIds: ['th'] }) === 'th,se secretary' && go({ childMinisterIds: [], secretaryIds: ['th'] }) === 'th,re rector', 'nobody is their own copy');
  ok(go({ childMinisterIds: [], secretaryIds: [], seniorPastorId: '' }) === 'grownup' && go({ childMinisterIds: ['le'], secretaryIds: ['wife'], seniorPastorId: 'le' }) === 'grownup', 'nobody chosen: it says so');
  ok(M.ledMessage(a, ' ', lead, d()).error === 'empty' && M.ledMessage(a, 'x'.repeat(4001), lead, d()).error === 'long' && M.ledMessage({ turnId: '', personId: 'th' }, 'Hi', lead, d()).error === 'nobody' && M.ledMessage({ turnId: 't', personId: 'le' }, 'Hi', lead, d()).error === 'nobody', 'nothing written, too long, no position, or to oneself');
  const m1 = Object.assign({ id: 'm1' }, M.ledMessage(a, 'Hi', lead, d(), true)), th = { id: 'th', firstName: 'Thabo', lastName: 'M' }, cm = { id: 'cm', firstName: 'Naledi', lastName: 'K' };
  const m2 = Object.assign({ id: 'm2' }, M.reply(m1, 'Yes', th, ['th'])), m3 = Object.assign({ id: 'm3' }, M.reply(m2, 'Good', lead, ['le', 'wife'])), m4 = Object.assign({ id: 'm4' }, M.reply(m3, 'Thanks', cm, ['cm']));
  ok(m2.to.join() === 'le,cm' && m2.replyTo === 'm1' && !('about' in m2) && m2.groupId === '', 'the answer goes to the leader and the children’s minister');
  ok(m3.to.join() === 'th,cm' && m4.to.join() === 'le,th', 'and so does every answer after it: its sender, then everyone it went to, without oneself');
  ok(M.reply(m1, 'Yes', { id: 'par', firstName: 'P', lastName: 'M' }, ['par', 'th']).to.join() === 'le,cm', 'from a shared sign-in: the whole sign-in is left out');
  ok(M.reply(Object.assign({ id: 'x' }, one), 'Yes', th, ['th']).to.join() === 'le' && M.reply({ id: 'g', kind: 'care', fromId: 'ca', to: ['th', 'le'] }, 'Yes', th, ['th']).to.join() === 'ca', 'an adult’s answer, and one to a group’s message, go to the sender alone as before');
  const teen = { id: 'th', ids: ['th'], attendee: true, can: ['names'] };
  ok(M.mayReply(m1, teen, {}) && !M.mayReply(Object.assign({ id: 'x' }, one), teen, {}) && !M.mayReply(m2, { id: 'zz', ids: ['zz'], manager: true }, {}) && !M.mayReply(m1, { id: 'le', ids: ['le'] }, {}) && !M.mayReply(m1, { id: 'cm', ids: ['cm', 'le'] }, {}), 'everyone it reached may answer, whatever attendees may do; nobody else, and not to one’s own sign-in');
  ok(!M.mayDelete(m1, { id: 'le' }) && !M.mayDelete(m2, { id: 'th' }) && M.mayDelete(m1, { id: 'x', manager: true }) && M.mayDelete(one, { id: 'le' }), 'nobody deletes their own there; Administrators and Pastors may, and one to an adult is as any message');
  const all = { m1, m2, m3, m4 }, get = id => all[id];
  ok(M.firstOf(m4, get) === m1 && M.firstOf(m1, get) === m1 && M.firstOf(m4, id => id === 'm1' ? null : all[id]) === null && M.firstOf({ id: 'a', replyTo: 'a' }, () => ({ id: 'a', replyTo: 'a' })) === null, 'the first message of the conversation, or nothing when it is gone');
  ok(M.copyWho('children', 1) === 'the children’s minister' && M.copyWho('children', 2) === 'the children’s ministers' && M.copyWho('secretary', 2) === 'the church secretary' && M.copyWho('rector', 1) === 'the Senior Pastor' && M.copyWho('', 1) === '' && M.copyWho('toString', 1) === '', 'the words for who else has it');
}
console.log('A stamp in the phone’s own time (walk-through 2, F3)');
{
  ok(M.shownAt('2027-01-01 22:30', 120) === '2027-01-02 00:30' && M.shownAt('2027-01-01 06:00', 120) === '2027-01-01 08:00', 'two hours east: the next day after 22:00');
  ok(M.shownAt('2027-01-01 01:00', -300) === '2026-12-31 20:00' && M.shownAt('2027-01-01 06:00', 330) === '2027-01-01 11:30' && M.shownAt('2027-01-01 06:00', 0) === '2027-01-01 06:00', 'west, half hours and none');
  ok(M.shownAt('', 120) === '' && M.shownAt('2027-01-01', 120) === '2027-01-01' && M.shownAt(undefined, 120) === '', 'no time on it: as it is');
}
if (fails) { console.log('\n' + fails + ' test(s) FAILED'); process.exit(1); }
console.log('\nAll message tests passed');
