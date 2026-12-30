/*
 * Church & Trellis – tests for firestore.rules, run against Google's Firestore emulator (made-up people only).
 * They run automatically on GitHub after every push (.github/workflows/tests.yml).
 *
 * To run on a computer with Java 21 and Node 22:
 *   npm i --no-save firebase-tools@15 @firebase/rules-unit-testing@6 firebase@13
 *   npx firebase emulators:exec --only firestore --project demo-church-hub "node tests/rules.test.mjs"
 */
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import trialMargin from './trial-margin.mjs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import firebase from 'firebase/compat/app';
import 'firebase/compat/firestore';
import { createRequire } from 'node:module';
import rostering from './rules-rostering.mjs';
import teamsRead from './rules-teams-read.mjs';
import conflictsRead from './rules-conflicts-read.mjs';
import employed from './rules-employed.mjs';
import employedRead from './rules-employed-read.mjs';
import servingRead from './rules-serving-read.mjs';
import opensRead from './rules-opens-read.mjs';
import togetherRead from './rules-together-read.mjs';
import push from './rules-push.mjs';
import margin from './rules-margin.mjs';
import library from './rules-library.mjs';
import visits from './rules-visits.mjs';
import members from './rules-members.mjs';
import life from './rules-life.mjs';
const Petty = createRequire(import.meta.url)('../js/petty.js');

// "Download only what changed" (roadmap 032): the app stamps every save to these lists with _at (the server's time) and leaves
// gone/{list}~{id} when it deletes one (js/store.js stamped(), delDoc()). The tests below save the same way, through these
// wrappers; the originals (RAW) test what happens without them.
const GONE_LISTS = ['people', 'details', 'directory', 'names', 'pickNames', 'contacts', 'families', 'consents', 'skills',
  'assignments', 'guardians', 'officeNotes', 'teams', 'positions', 'services', 'groups', 'messages', 'blockouts', 'away'];
const covered = path => { const b = path.split('/'); return b.length === 2 && GONE_LISTS.includes(b[0]); };
const stampNow = () => firebase.firestore.FieldValue.serverTimestamp();
const DR = firebase.firestore.DocumentReference.prototype, WB = firebase.firestore.WriteBatch.prototype;
const RAW = { set: DR.set, update: DR.update, delete: DR.delete, bset: WB.set, bupdate: WB.update, bdelete: WB.delete };
// A message carries its sender's own name (firestore.rules senderNamed), as the app writes it: the wrappers fill it in from
// the made-up people below. A test that means to send under another name writes it as { fromName: KEEP('Linda') }.
const NAMES = { p12: 'Child One', p16: 'Hope Visitor', p30: 'Ben Made-up', p31: 'Ann Made-up', p40: 'Test Person',
  p70: 'Ann Reader', p71: 'Ben Other', p72: 'Kid Child', p74: 'Sam Visitor', p78: 'Pat Pastor', p79: 'Pip Pastor', p77: 'Lyn Librarian', p80: 'Ada Four', p83: 'Di Four', p84: 'Zoe Second', p85: 'Kay Kidsmin', p86: 'Sue Secretary', p87: 'May Family', p88: 'Tom Teen', p89: 'Ivy Teen' };   // the Library's checks (tests/rules-library.mjs)
const KEEP = name => '\u0000' + name;
const named = (ref, data) => {
  if (!/^messages\//.test(ref.path) || !data || typeof data !== 'object' || typeof data.fromName !== 'string') return data;
  const fromName = data.fromName.startsWith('\u0000') ? data.fromName.slice(1) : (NAMES[data.fromId] || 'A ' + data.fromId);
  return Object.assign({}, data, { fromName });
};
const withAt = (ref, data) => { data = named(ref, data); return covered(ref.path) && data && typeof data === 'object' && !('_at' in data) ? Object.assign({}, data, { _at: stampNow() }) : data; };
const CR = firebase.firestore.CollectionReference.prototype, rawAdd = CR.add;
CR.add = function (data) { return rawAdd.call(this, named({ path: this.path + '/new' }, data)); };
DR.set = function (data, opts) { return RAW.set.call(this, withAt(this, data), opts); };
DR.update = function (data, ...more) { return more.length ? RAW.update.call(this, data, ...more) : RAW.update.call(this, withAt(this, data)); };
// Where each list's notes go (firestore.rules goneNote; rules review G1): by who may read the whole list
const GONE_TIER = { teams: 'gone', positions: 'gone', services: 'gone', away: 'gone', groups: 'gone', directory: 'gone', names: 'gone',
  people: 'goneStaff', families: 'goneStaff', consents: 'goneStaff', skills: 'goneStaff', assignments: 'goneStaff', guardians: 'goneStaff',
  messages: 'goneStaff', blockouts: 'goneStaff', pickNames: 'goneStaff', contacts: 'goneStaff', details: 'goneOffice', officeNotes: 'goneOffice' };
// As the app does: a note with the delete; refused (the record didn't exist) → the delete alone
DR.delete = function () {
  if (!covered(this.path)) return RAW.delete.call(this);
  const [c, id] = this.path.split('/'), b = this.firestore.batch(), ref = this;
  RAW.bdelete.call(b, this); RAW.bset.call(b, this.firestore.doc(GONE_TIER[c] + '/' + c + '~' + id), { c, id, _at: stampNow() });
  return b.commit().catch(() => RAW.delete.call(ref));
};
WB.set = function (ref, data, opts) { return RAW.bset.call(this, ref, withAt(ref, data), opts); };
WB.update = function (ref, data, ...more) { return more.length ? RAW.bupdate.call(this, ref, data, ...more) : RAW.bupdate.call(this, ref, withAt(ref, data)); };
WB.delete = function (ref) { return RAW.bdelete.call(this, ref); };   // batches in these tests delete without notes

const env = await initializeTestEnvironment({
  projectId: 'demo-church-hub',
  firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') }
});

const USERS = {
  admin: ['linda@example.com', 'p01'], pastor: ['thandi@example.com', 'p02'], kids: ['grace@example.com', 'p04'],
  rosters: ['sipho@example.com', 'p05'], member: ['tim@example.com', 'p14'], attendee: ['hope@example.com', 'p16']
};
const MED = 'Children’s medical notes';

await env.withSecurityRulesDisabled(async ctx => {
  const db = ctx.firestore(), set = (p, d) => db.doc(p).set(d);
  for (const [role, [email, pid]] of Object.entries(USERS)) await set('roles/' + email, { role: role === 'attendee' ? 'member' : role, personId: pid });
  await set('settings/church', { churchName: 'Test church' });
  await set('leave/config', { types: [], autoApprove: ['UL'] });
  for (const pid of ['p01', 'p02', 'p04', 'p05', 'p14', 'p15']) await set('people/' + pid, { firstName: 'A', lastName: pid, familyRole: 'adult', email: pid + '@example.com', mobile: '082', familyId: 'f2' });
  // Tim and Clare are Church Partners (Church Partner access); Hope only comes to church (an attendee); Thandi is a Pastor
  for (const pid of ['p14', 'p15']) await db.doc('people/' + pid).update({ category: 'Church Partner' });
  await db.doc('people/p02').update({ appRole: 'pastor' });
  await set('people/p16', { firstName: 'Hope', lastName: 'Visitor', familyRole: 'adult', category: 'Attender', email: 'hope@example.com', appRole: 'member' });
  await set('names/p15', { firstName: 'Clare', lastName: 'Jacobs', preferredName: '' });
  await set('careGroups/lg2', { type: 'life', name: 'Thursday study', leaderIds: ['p15'], memberIds: ['p15', 'p16'], names: { p15: 'Clare' } });
  await set('messages/ms4', { kind: 'partners', groupId: '', audience: 'Church Partners', title: 'Sunday', body: 'Bring a friend', fromId: 'p15', fromName: 'Clare', to: ['p14', 'p16'], deliveredBy: ['p15'], readBy: ['p15'] });
  await set('messages/ms5', { kind: 'people', groupId: '', audience: '', title: '', body: 'Welcome', fromId: 'p02', fromName: 'Thandi', to: ['p16'], deliveredBy: ['p02'], readBy: ['p02'] });
  await set('people/p12', { firstName: 'Child', lastName: 'One', familyRole: 'child', familyId: 'f1' });
  await set('details/p12', { birthDate: '2019-01-01', familyRole: 'child' });
  await set('details/p15', { birthDate: '1980-01-01', familyRole: 'adult' });
  await set('details/p14', { birthDate: '1981-01-01', familyRole: 'adult' });
  await set('medical/p12', { allergies: 'Nuts' });
  await set('notes/p15', { entries: [{ id: 'n1', text: 'Private', by: 'Thandi', at: '2026-01-01' }] });
  await set('directory/p15', { firstName: 'Clare', lastName: 'Jacobs', preferredName: '', mobile: '082' });
  await set('families/f2', { name: 'Jacobs family' });
  await set('consents/c1', { personId: 'p15', purpose: 'Email', given: true });
  await set('consents/c2', { personId: 'p12', purpose: MED, given: true });
  await set('consents/c3', { personId: 'p14', purpose: 'Church directory', given: true });
  await set('teams/t1', { name: 'Welcome' });
  await set('assignments/a14', { personId: 'p14', serviceId: 's1', positionId: 'door', status: 'pending' });
  await set('assignments/a15', { personId: 'p15', serviceId: 's1', positionId: 'door', status: 'pending' });
  await set('skills/k15', { personId: 'p15', positionId: 'door' });
  await set('groups/g1', { memberIds: ['p14', 'p15'], kind: 'together' });
  await set('groups/g2', { memberIds: ['p15', 'p01'], kind: 'together' });
  await set('apart/g5', { memberIds: ['p14', 'p01'], kind: 'apart', name: '', note: '' });
  await set('blockouts/b15', { personId: 'p15', from: '2026-01-01', to: '2026-01-01' });
  await set('detailChanges/d15', { personId: 'p15', maritalStatus: 'Married', anniversary: '', spouse: '', children: '', note: '', status: 'waiting' });
  await set('serveOffers/o15', { personId: 'p15', positionId: 'door', kind: 'join', frequency: 'monthly', note: '', status: 'waiting' });
  await set('leaveRequests/L1', { staffId: 'p05', type: 'SSL', status: 'Approved', start: '2027-01-06', end: '2027-01-06', reason: 'Wedding' });
  await set('leaveRequests/L2', { staffId: 'p02', type: 'SL', status: 'Approved', start: '2027-01-06', end: '2027-01-06', reason: 'Flu' });
  await set('away/L2', { personId: 'p02', from: '2027-01-06', to: '2027-01-06' });
  await set('dsr/d1', { personId: 'p15', kind: 'Access' });
  await set('emailPrompts/p15_birthday_2026-11-05', { date: '2026-11-05', done: 'sent' });
  await set('audit/a1', { action: 'Test', byEmail: 'linda@example.com' });
  await set('guardians/g1', { childId: 'p12', adultId: 'p14', relationship: 'Father', canConsent: true, primary: true, mayCollect: true, confirmed: true });
  await set('guardians/g2', { childId: 'p12', adultId: 'p15', relationship: 'Mother', canConsent: true, primary: true, mayCollect: true, confirmed: true });
  await set('noCollect/n1', { childId: 'p12', personId: '', name: 'Made-up Person', note: 'Court order' });
  await set('roles/robot@example.com', { role: 'robot', uid: 'robot-uid', name: 'Elvanto robot' });
  await set('elvantoSync/L1', { personId: 'p05', name: 'A p05', start: '2027-01-06', end: '2027-01-06', want: 'Unavailable', have: '', haveNote: '', status: 'Waiting', note: '' });
  await set('careGroups/cg1', { name: 'Hilton', leaderIds: ['p14'], memberIds: ['p14', 'p15'], names: { p14: 'Tim', p15: 'Clare' } });
  await set('careGroups/cg2', { name: 'Howick', leaderIds: ['p05'], memberIds: ['p05', 'p01'], names: {} });
  await set('careGroups/cg3', { name: 'Merrivale', leaderIds: ['p15'], memberIds: ['p15', 'p14'], names: {} });
  await set('careGroups/lg1', { type: 'life', name: 'Tuesday Bible study', leaderIds: ['p14'], memberIds: ['p14', 'p15'], names: {} });
  // Midweek Groups online: Clare leads lg3 and Tim is her co-leader; a study for lg1 (Tim leads it) and one open to everyone
  await set('careGroups/lg3', { type: 'life', name: 'Wednesday study', leaderIds: ['p15'], memberIds: ['p15', 'p14', 'p05'], roles: { p14: 'coleader', p05: 'host' }, names: {} });
  await set('studies/st1', { groupId: 'lg1', groupName: 'Tuesday Bible study', date: '2026-11-24', time: '19:00', meet: 'https://meet.google.com/abc-defg-hij', notes: '', topic: '', open: false, to: ['p14', 'p15'], fromId: 'p14', fromName: 'Tim' });
  await set('studies/st2', { groupId: 'lg2', groupName: 'Thursday study', date: '2026-11-26', time: '19:00', meet: 'https://youtube.com/live/x', notes: '', topic: '', open: true, to: ['p15', 'p16'], fromId: 'p15', fromName: 'Clare' });
  await set('careGroups/cg1/share/p15', { firstName: 'Clare', lastName: 'Jacobs', ok: true, mobile: '082', birthday: '07-14' });
  await set('careGroups/cg2/share/p05', { firstName: 'Sipho', lastName: 'Dlamini', ok: false });
  // Messages: a message group Tim leads, one Clare leads; a message to Tim and Clare, and one to Thandi only
  await set('msgGroups/mg1', { name: 'Welcome team', leaderIds: ['p14'], memberIds: ['p14', 'p15'] });
  await set('msgGroups/mg2', { name: 'Alpha team', leaderIds: ['p15'], memberIds: ['p15', 'p02'] });
  await set('messages/ms1', { kind: 'group', groupId: 'mg1', audience: 'Welcome team', title: '', body: 'Hello', fromId: 'p01', fromName: 'Linda', to: ['p14', 'p15'], deliveredBy: ['p01'], readBy: ['p01'] });
  await set('messages/ms2', { kind: 'staff', groupId: '', audience: 'Staff', title: '', body: 'Staff only', fromId: 'p01', fromName: 'Linda', to: ['p01', 'p02'], deliveredBy: ['p01'], readBy: ['p01'] });
  await set('messages/ms3', { kind: 'office', groupId: '', audience: 'Office', title: '', body: 'Please call me', fromId: 'p14', fromName: 'Tim', to: [], deliveredBy: ['p14'], readBy: ['p14'] });
  // Translations: Nomvula (a member) checks isiZulu; a suggestion from Clare (p15) in isiZulu and one in Afrikaans
  await set('roles/nomvula@example.com', { role: 'member', personId: 'p20', langs: ['zu'] });
  await set('wordIdeas/w15', { lang: 'zu', en: 'Home', text: 'Ekhaya', personId: 'p15', name: 'Clare', status: 'waiting', createdAt: 'x' });
  await set('wordIdeas/w16', { lang: 'af', en: 'Home', text: 'Tuiste', personId: 'p15', name: 'Clare', status: 'waiting', createdAt: 'x' });
  await set('words/zu', { words: { Home: 'Ekhaya' }, updatedAt: 'x', by: 'Nomvula' });
  // What Pastors can do: Andile is a Pastor whose church ticked every ability; Thandi (the usual Pastor) has none
  await set('roles/andile@example.com', { role: 'pastor', personId: 'p03', can: ['settings', 'access', 'people', 'idnumbers', 'leave', 'rosters', 'privacy', 'import', 'words'] });
  await set('idNumbers/p15', { value: '8001015009087' });
  await set('people/p40', { firstName: 'Test', lastName: 'Person', familyRole: 'adult' });
  await set('elvantoSync/L9', { personId: 'p15', name: 'A p15', start: '2027-02-01', end: '2027-02-02', want: 'Unavailable', have: '', haveNote: '', status: 'Done', note: '' });
  // Leadership groups: the Council (members only; Tim is on it) and the Wardens (open; Clare)
  await set('leaderBodies/lb1', { name: 'Church Council', open: false, memberIds: ['p14'], names: { p14: 'Tim Jacobs' }, seats: { p14: { role: 'Chair' } } });
  await set('leaderBodies/lb2', { name: 'Wardens', open: true, memberIds: ['p15'], names: { p15: 'Clare Jacobs' }, seats: {} });
  await set('archivePreviewMembers/p14', { personId: 'p14', bodyId: 'lb1' });
  await set('customGroups/cg-private', { name: 'Worship team', description: '', memberIds: ['p14'], visibility: 'members' });
  await set('customGroups/cg-church', { name: 'Welcome team', description: '', memberIds: [], visibility: 'church' });
  // The Archive: the Council's minutes, Sipho's contract (shown to him), plans for the office, a notice for everyone,
  // and an appraisal of Tim that is not shown to him
  await set('archive/ar1', { title: 'Minutes', cat: 'minutes', date: '2026-10-13', access: 'body', bodyId: 'lb1', aboutId: '', shownTo: '', file: { name: 'm.pdf', parts: 1 } });
  await set('archive/ar2', { title: 'Contract', cat: 'contracts', date: '2024-02-01', access: 'private', bodyId: '', aboutId: 'p05', shownTo: 'p05', file: { name: 'c.pdf', parts: 1 } });
  await set('archive/ar3', { title: 'Plans', cat: 'plans', date: '2019-06-20', access: 'office', bodyId: '', aboutId: '', shownTo: '' });
  await set('archive/ar4', { title: 'Constitution', cat: 'other', date: '2001-01-01', access: 'all', bodyId: '', aboutId: '', shownTo: '' });
  await set('archive/ar5', { title: 'Appraisal', cat: 'appraisals', date: '2026-09-01', access: 'private', bodyId: '', aboutId: 'p14', shownTo: '' });
  await set('archive/ar6', { title: 'Membership document', cat: 'other', date: '2026-09-01', access: 'private', bodyId: '', aboutId: '', shownTo: '', displayOnApplication: true });
  await set('archive/ar1/parts/0', { data: 'AAAA' });
  await set('archive/ar2/parts/0', { data: 'BBBB' });
  await set('archivePreviews/ar1/parts/0', { data: 'AAAA' });
  await set('archivePreviews/ar2/parts/0', { data: 'BBBB' });
  await set('archivePreviews/ar4/parts/0', { data: 'CCCC' });
  await set('applicationDocuments/pub1', { title: 'Constitution', date: '2026-01-01', link: 'https://example.org/constitution', fileName: 'constitution.pdf', fileType: 'application/pdf', parts: 1, fileVersion: 'v1' });
  await set('applicationDocuments/pub1/files/v1/parts/0', { data: 'AAAA' });
  await set('applicationDocuments/pub1/files/v2/parts/0', { data: 'BBBB' });
  // The Library: a book, lent to Tim and to Clare
  await set('books/b1', { title: 'Knowing God', author: 'J. I. Packer', copies: 2, out: 2 });
  await set('loans/l14', { bookId: 'b1', title: 'Knowing God', personId: 'p14', name: 'Tim Jacobs', out: '2026-11-01', due: '2026-11-22', back: '' });
  await set('loans/l15', { bookId: 'b1', title: 'Knowing God', personId: 'p15', name: 'Clare Jacobs', out: '2026-11-01', due: '2026-11-22', back: '' });
});

const as = role => { const [email, pid] = USERS[role]; return env.authenticatedContext('uid-' + role, { email, email_verified: true }).firestore(); };
const db = { admin: as('admin'), pastor: as('pastor'), kids: as('kids'), rosters: as('rosters'), member: as('member'), attendee: as('attendee') };
const standardMember = env.authenticatedContext('uid-nomvula', { email: 'nomvula@example.com', email_verified: true }).firestore();
const settingsPastor = env.authenticatedContext('uid-settings-pastor', { email: 'andile@example.com', email_verified: true }).firestore();
const stranger = env.authenticatedContext('uid-x', { email: 'stranger@example.com', email_verified: true }).firestore();
// More made-up records and people, for one test (without the rules)
const seedMore = docs => env.withSecurityRulesDisabled(async ctx => { for (const p of Object.keys(docs)) await ctx.firestore().doc(p).set(docs[p]); });
const userOf = email => env.authenticatedContext('uid-' + email, { email, email_verified: true }).firestore();
const unverified = env.authenticatedContext('uid-u', { email: 'tim@example.com', email_verified: false }).firestore();
const nobody = env.unauthenticatedContext().firestore();
// The robot signs in with a password, so its email isn't verified; its access entry names its account ID
const robotDb = env.authenticatedContext('robot-uid', { email: 'robot@example.com', email_verified: false }).firestore();
const impostor = env.authenticatedContext('someone-else', { email: 'robot@example.com', email_verified: false }).firestore();
const ts = () => firebase.firestore.FieldValue.serverTimestamp();

let passed = 0, failed = 0;
async function t(name, fn) {
  try { await fn(); passed++; console.log('  ✓ ' + name); }
  catch (e) { failed++; console.log('  ✗ ' + name + '\n      ' + (e && e.message ? e.message.split('\n').map(x => x.trim()).filter(Boolean).slice(0, 2).join(' | ') + ' ' + (String(e.stack).match(/rules[\w.-]*\.mjs:\d+/) || [''])[0] : e)); }
}
const can = p => assertSucceeds(p), cannot = p => assertFails(p);
const read = (d, path) => d.doc(path).get();
const list = (q) => q.get();
const roles = ['admin', 'pastor', 'kids', 'rosters', 'member'];
async function only(path, allowed) {
  for (const r of roles) await (allowed.includes(r) ? can : cannot)(read(db[r], path));
}

console.log('Who may sign in');
await t('people without access, unverified emails and signed-out visitors see nothing', async () => {
  for (const d of [stranger, unverified, nobody]) { await cannot(read(d, 'settings/church')); await cannot(read(d, 'people/p15')); await cannot(read(d, 'directory/p15')); }
  await can(read(db.admin, 'settings/not-created-yet'));
});
await t('everyone can read their own access entry, not other people’s', async () => {
  await can(read(stranger, 'roles/stranger@example.com')); await can(read(db.member, 'roles/tim@example.com'));
  await cannot(read(db.member, 'roles/linda@example.com')); await can(read(db.admin, 'roles/tim@example.com'));
});
await t('brochure content is private to Administrators, including for Pastors who can change settings', async () => {
  await env.withSecurityRulesDisabled(async ctx => { await ctx.firestore().doc('brochures/church').set({ design: {}, members: {} }); });
  await can(read(db.admin, 'brochures/church'));
  await cannot(read(db.pastor, 'brochures/church'));
  await cannot(read(db.member, 'brochures/church'));
  await cannot(read(stranger, 'brochures/church'));
  await cannot(read(unverified, 'brochures/church'));
  await cannot(read(nobody, 'brochures/church'));
  await cannot(db.pastor.doc('brochures/church').set({ members: { texts: {} } }));
  await cannot(db.member.doc('brochures/church').set({ members: { texts: {} } }));
  await cannot(db.admin.doc('settings/church').update({ brochures: { members: { texts: {} } } }));
  await cannot(settingsPastor.doc('settings/church').update({ brochures: { members: { texts: {} } } }));
  await can(db.admin.doc('brochures/church').update({ members: { texts: { title: 'Welcome' } } }));
});
await t('legacy brochure settings are private until an Administrator moves them', async () => {
  await env.withSecurityRulesDisabled(async ctx => { await ctx.firestore().doc('settings/church').update({ brochures: { members: { texts: {} } } }); });
  await can(read(db.admin, 'settings/church'));
  await cannot(read(db.member, 'settings/church'));
  await cannot(read(robotDb, 'settings/church'));
  await env.withSecurityRulesDisabled(async ctx => { await ctx.firestore().doc('settings/church').update({ brochures: firebase.firestore.FieldValue.delete() }); });
  await can(read(db.member, 'settings/church'));
});
await t('only Administrators give access, and only known roles', async () => {
  await cannot(db.member.doc('roles/tim@example.com').set({ role: 'admin', personId: 'p14' }));
  await cannot(db.pastor.doc('roles/new@example.com').set({ role: 'pastor', personId: 'p99' }));
  await can(db.admin.doc('roles/new@example.com').set({ role: 'member', personId: 'p99' }));
  await cannot(db.admin.doc('roles/new@example.com').set({ role: 'superuser', personId: 'p99' }));
  await can(db.admin.doc('roles/new@example.com').delete());
});

console.log('Restricted notes (POPIA special personal information)');
await t('children’s medical notes: Children’s ministry only (not even Administrators)', () => only('medical/p12', ['kids']));
await t('pastoral notes: Pastors only (not even Administrators)', () => only('notes/p15', ['pastor']));
await t('only Children’s ministry writes medical notes; Administrators can delete them', async () => {
  await can(db.kids.doc('medical/p12').set({ allergies: 'Nuts, bees' }));
  for (const r of ['admin', 'pastor', 'rosters', 'member']) await cannot(db[r].doc('medical/p12').set({ allergies: 'x' }));
  await can(db.admin.doc('medical/p99').delete());
});
await t('only Pastors write pastoral notes; Administrators can delete them', async () => {
  await can(db.pastor.doc('notes/p14').set({ entries: [{ id: 'n2', text: 'x' }] }));
  for (const r of ['admin', 'kids', 'rosters', 'member']) await cannot(db[r].doc('notes/p14').set({ entries: [] }));
  await can(db.admin.doc('notes/p14').delete());
});

console.log('People');
await t('names and contact details: staff roles, and each member their own', async () => {
  await only('people/p15', ['admin', 'pastor', 'kids', 'rosters']); await can(read(db.member, 'people/p14'));
});
await t('a member can’t list everyone', () => cannot(list(db.member.collection('people'))));
await t('birthdays and staff details: Admin and Pastor; Children’s ministry only for children; members their own', async () => {
  await only('details/p15', ['admin', 'pastor']);
  await can(read(db.kids, 'details/p12')); await can(list(db.kids.collection('details').where('familyRole', '==', 'child')));
  await cannot(list(db.kids.collection('details')));
  await can(read(db.member, 'details/p14')); await cannot(read(db.rosters, 'details/p12'));
});
await t('members may correct their own name and contact details only', async () => {
  await can(db.member.doc('people/p14').update({ mobile: '083 111 2222' }));
  await can(db.member.doc('people/p14').update({ appFirstSeen: '2026-11-20' }));   // the day they first signed in (People → Invitations)
  await cannot(db.member.doc('people/p15').update({ appFirstSeen: '2026-11-20' }));
  await cannot(db.member.doc('people/p14').update({ category: 'Staff' }));
  await cannot(db.member.doc('people/p14').update({ noCelebrate: true }));   // the old birthday opt-out (gone since 28 Nov 2026) is no longer saved
  await cannot(db.member.doc('people/p15').update({ mobile: '1' }));
  await cannot(db.member.doc('details/p14').update({ birthDate: '2000-01-01' }));
});
// Roster conflicts (roster-conflicts-design.md 3, tests 20 to 23): two yes-or-no boxes on a person's own record
await t('several services a day (serveMany): a person sets and clears it on their own record; true or false only', async () => {
  await can(db.member.doc('people/p14').update({ serveMany: true }));
  await can(db.member.doc('people/p14').update({ serveMany: false }));
  await cannot(db.member.doc('people/p14').update({ serveMany: 'yes' }));
  await cannot(db.member.doc('people/p14').update({ serveMany: 1 }));
});
await t('happy to cover (serveDouble): a person may take it off, never put it on; an Administrator sets it', async () => {
  await cannot(db.member.doc('people/p14').update({ serveDouble: true }));            // missing to true: refused
  await can(db.admin.doc('people/p14').update({ serveDouble: true }));               // an Administrator lists them
  await can(db.member.doc('people/p14').update({ serveDouble: true, mobile: '083 111 2223' }));   // unchanged (true stays true) beside another correction
  await cannot(db.member.doc('people/p14').update({ serveDouble: 'no' }));
  await can(db.member.doc('people/p14').update({ serveDouble: false }));             // true to false: they take themselves off
  await cannot(db.member.doc('people/p14').update({ serveDouble: true }));            // false to true: refused
  await can(db.member.doc('people/p14').update({ serveDouble: false }));             // false stays false
  await can(db.pastor.doc('people/p14').update({ serveDouble: true }));              // Pastors change a person's record, as today (the screen offers it to Administrators only)
  await can(db.member.doc('people/p14').update({ serveDouble: firebase.firestore.FieldValue.delete() }));   // taking it away altogether is taking it off
  await cannot(db.member.doc('people/p14').update({ serveDouble: true }));
});
await t('nobody but the person (or an Administrator or Pastor) changes either box', async () => {
  await cannot(db.member.doc('people/p15').update({ serveMany: true }));
  await cannot(db.member.doc('people/p15').update({ serveDouble: false }));
  await cannot(db.rosters.doc('people/p15').update({ serveMany: true }));
  await cannot(db.rosters.doc('people/p15').update({ serveDouble: true }));
  await cannot(db.kids.doc('people/p15').update({ serveMany: true }));
  await can(db.admin.doc('people/p15').update({ serveMany: true, serveDouble: true }));
  // everything a person could correct before still works, with the new boxes beside it
  await can(db.member.doc('people/p14').update({ firstName: 'A', lastName: 'p14', email: 'p14@example.com', mobile: '083 000 0001', appFirstSeen: '2026-11-21', serveMany: true }));
});
await t('a record that still holds the old noCelebrate can be corrected by its owner', async () => {
  await can(db.admin.doc('people/p14').update({ noCelebrate: true }));                 // left on a record from before 28 Nov 2026
  await can(db.member.doc('people/p14').update({ mobile: '083 000 0002' }));
  await can(db.member.doc('people/p14').update({ serveMany: false }));
  await cannot(db.member.doc('people/p14').update({ noCelebrate: false }));            // but not changed any more
});
await t('Roster coordinators and Children’s ministry can’t change people', async () => {
  await cannot(db.rosters.doc('people/p15').update({ mobile: '1' })); await cannot(db.kids.doc('people/p12').update({ lastName: 'x' }));
  await can(db.pastor.doc('people/p15').update({ mobile: '084' }));
});
console.log('Church office notes and ID numbers');
await t('church office notes: Administrators and Pastors only', async () => {
  await env.withSecurityRulesDisabled(async ctx => { const d = ctx.firestore(); await d.doc('officeNotes/p15').set({ entries: [{ id: 'o1', text: 'From Elvanto', by: 'Elvanto', at: '2026-01-01' }] }); await d.doc('idNumbers/p15').set({ value: '8001015009087', updatedAt: 'x' }); await d.doc('idNumbers/p14').set({ value: '8101015009086', updatedAt: 'x' }); });
  await only('officeNotes/p15', ['admin', 'pastor']);
  await can(db.pastor.doc('officeNotes/p15').set({ entries: [] })); await cannot(db.kids.doc('officeNotes/p15').set({ entries: [] }));
});
await t('ID numbers: Administrators only; a person may see their own but not change it', async () => {
  await only('idNumbers/p15', ['admin']);
  await can(read(db.member, 'idNumbers/p14'));
  await cannot(db.member.doc('idNumbers/p14').set({ value: '1', updatedAt: 'y' }));
  await cannot(db.pastor.doc('idNumbers/p15').set({ value: '1', updatedAt: 'y' }));
  await can(db.admin.doc('idNumbers/p15').set({ value: '8001015009087', updatedAt: 'y' }));
  await cannot(db.admin.doc('idNumbers/p15').set({ value: '8001015009087', updatedAt: 'y', note: 'x' }));
  await cannot(list(db.pastor.collection('idNumbers')));
  // Advanced search on ID number fetches them all at once: Administrators only
  await can(list(db.admin.collection('idNumbers')));
  for (const r of ['pastor', 'rosters', 'kids', 'member']) await cannot(list(db[r].collection('idNumbers')));
});

console.log('Photos');
await t('adults’ photos: staff and the person; members only when the adult is in the directory', async () => {
  await env.withSecurityRulesDisabled(async ctx => { const d = ctx.firestore(); await d.doc('photos/p15').set({ data: 'data:image/jpeg;base64,AAA', updatedAt: 'x' }); await d.doc('photos/p01').set({ data: 'data:image/jpeg;base64,AAA', updatedAt: 'x' }); await d.doc('photos/p12').set({ data: 'data:image/jpeg;base64,AAA', updatedAt: 'x' }); });
  await only('photos/p15', ['admin', 'pastor', 'kids', 'rosters', 'member']);   // p15 is in the directory
  await only('photos/p01', ['admin', 'pastor', 'kids', 'rosters']);             // p01 isn't
  await cannot(read(stranger, 'photos/p15')); await cannot(read(nobody, 'photos/p15'));
});
await t('children’s photos: Administrators, Pastors and Children’s ministry only', () => only('photos/p12', ['admin', 'pastor', 'kids']));
await t('who may add photos: Administrators and Pastors; Children’s ministry for children; adults their own', async () => {
  const pic = { data: 'data:image/jpeg;base64,BBB', updatedAt: 'y' };
  await can(db.member.doc('photos/p14').set(pic)); await cannot(db.member.doc('photos/p15').set(pic));
  await can(db.kids.doc('photos/p12').set(pic)); await cannot(db.kids.doc('photos/p15').set(pic));
  await can(db.pastor.doc('photos/p15').set(pic)); await cannot(db.rosters.doc('photos/p15').set(pic));
  await cannot(db.admin.doc('photos/p15').set({ data: 'x'.repeat(200001), updatedAt: 'y' }));
  await cannot(db.admin.doc('photos/p15').set({ data: 'x', updatedAt: 'y', note: 'extra' }));
  await can(db.member.doc('people/p14').update({ photo: 'y' }));
  await can(db.kids.doc('people/p12').update({ photo: 'y' })); await cannot(db.kids.doc('people/p12').update({ lastName: 'X' }));
  await cannot(db.kids.doc('people/p15').update({ photo: 'y' }));
  await can(db.member.doc('photos/p14').delete()); await cannot(db.member.doc('photos/p15').delete());
});
await t('directory: everyone signed in can read; it holds only the contact details Settings shares', async () => {
  for (const r of roles) await can(list(db[r].collection('directory')));
  await can(db.member.doc('directory/p14').set({ firstName: 'Tim', lastName: 'Jacobs', preferredName: '', mobile: '082', email: 'tim@example.com', shareAddress: '1 Oak St', shareSpouse: 'Clare Jacobs' }));
  await cannot(db.member.doc('directory/p14').set({ firstName: 'Tim', lastName: 'Jacobs', birthDate: '1980-01-01' }));
  // the day of a birthday or wedding (MM-DD), never a year
  await can(db.member.doc('directory/p14').set({ firstName: 'Tim', lastName: 'Jacobs', birthDay: '03-09', weddingDay: '11-24' }));
  await can(db.pastor.doc('directory/p15').set({ firstName: 'Clare', lastName: 'Jacobs', birthDay: '07-14' }));
  await cannot(db.member.doc('directory/p14').set({ firstName: 'Tim', lastName: 'Jacobs', birthDay: '1980-03-09' }));
  await cannot(db.member.doc('directory/p14').set({ firstName: 'Tim', lastName: 'Jacobs', weddingDay: '2001-11-24' }));
  await cannot(db.member.doc('directory/p14').set({ firstName: 'Tim', lastName: 'Jacobs', birthDay: 309 }));
  await cannot(db.member.doc('directory/p15').set({ firstName: 'X', lastName: 'Y' }));
});
await t('families: staff roles only', () => only('families/f2', ['admin', 'pastor', 'kids', 'rosters']));

console.log('Consent');
await t('consent records: Admin and Pastor; Children’s ministry only medical/photo consent; members their own; a Roster coordinator one Email line by its number', async () => {
  await only('consents/c1', ['admin', 'pastor', 'rosters']);   // an Email line: the look just before sending ("Email to a group" below), one at a time
  await only('consents/c3', ['admin', 'pastor', 'member']); await cannot(list(db.rosters.collection('consents'))); await cannot(list(db.rosters.collection('consents').where('purpose', '==', 'Email')));
  await can(read(db.kids, 'consents/c2')); await can(list(db.kids.collection('consents').where('purpose', '==', MED)));
  await cannot(list(db.kids.collection('consents')));
  await can(list(db.member.collection('consents').where('personId', '==', 'p14'))); await cannot(list(db.member.collection('consents')));
});
await t('members record their own choices in the app, and can only withdraw', async () => {
  await can(db.member.doc('consents/c9').set({ personId: 'p14', purpose: 'SMS', given: false, method: 'Changed in the app' }));
  await cannot(db.member.doc('consents/c10').set({ personId: 'p15', purpose: 'SMS', given: false, method: 'Changed in the app' }));
  await cannot(db.member.doc('consents/c11').set({ personId: 'p14', purpose: 'SMS', given: true, method: 'Paper connect card' }));
  await can(db.member.doc('consents/c3').update({ withdrawnAt: '2026-10-24' }));
  await cannot(db.member.doc('consents/c3').update({ given: false }));
});

console.log('Rosters');
await t('teams: everyone reads; only Admin and Roster coordinators change (service dates: tests/rules-rostering.mjs)', async () => {
  for (const r of roles) await can(read(db[r], 'teams/t1'));
  await can(db.rosters.doc('teams/t2').set({ name: 'Prayer' })); await cannot(db.member.doc('teams/t3').set({ name: 'x' })); await cannot(db.pastor.doc('teams/t3').set({ name: 'x' }));
});
await t('members read who is serving where (to print the roster), and may only accept or decline their own turns', async () => {
  await can(list(db.member.collection('assignments').where('personId', '==', 'p14'))); await can(list(db.member.collection('assignments')));
  await can(read(db.member, 'assignments/a15'));
  await can(list(db.attendee.collection('assignments')));   // an attendee, while Settings → Attendees lets them see names (the usual)
  await env.withSecurityRulesDisabled(c => c.firestore().doc('settings/church').update({ attendeeCan: ['write'] }));
  await cannot(list(db.attendee.collection('assignments'))); await can(read(db.member, 'assignments/a15'));
  await env.withSecurityRulesDisabled(c => c.firestore().doc('settings/church').update({ attendeeCan: firebase.firestore.FieldValue.delete(), crewView: false }));   // the church switched “Who’s serving with you” off
  await cannot(list(db.member.collection('assignments'))); await cannot(read(db.member, 'assignments/a15')); await can(list(db.member.collection('assignments').where('personId', '==', 'p14')));
  await env.withSecurityRulesDisabled(c => c.firestore().doc('settings/church').update({ crewView: firebase.firestore.FieldValue.delete() }));
  await env.withSecurityRulesDisabled(c => c.firestore().doc('settings/church').update({ attendeeCan: firebase.firestore.FieldValue.delete() }));
  await can(db.member.doc('assignments/a14').update({ status: 'accepted' }));
  await cannot(db.member.doc('assignments/a14').update({ positionId: 'keys' }));
  await cannot(db.member.doc('assignments/a14').update({ status: 'pending' }));
  await cannot(db.member.doc('assignments/a15').update({ status: 'declined' }));
  await can(db.rosters.doc('assignments/a16').set({ personId: 'p15', status: 'pending' }));
});
await t('taking someone’s place: ask only someone the roster team listed as free; they take the turn over, nothing else', async () => {
  await env.withSecurityRulesDisabled(async ctx => {
    const d = ctx.firestore();
    await d.doc('roles/clare@example.com').set({ role: 'member', personId: 'p15' });
    await d.doc('settings/church').set({ rosterTeam: ['p01', 'p05'] }, { merge: true });
    await d.doc('assignments/sw14').set({ personId: 'p14', serviceId: 's1', positionId: 'door', status: 'declined', cover: ['p15'], coverNames: ['Clare'], createdAt: 'x', updatedAt: 'x' });
    await d.doc('assignments/sw15').set({ personId: 'p14', serviceId: 's2', positionId: 'door', status: 'declined', cover: [], createdAt: 'x', updatedAt: 'x' });
  });
  const clare = env.authenticatedContext('uid-clare', { email: 'clare@example.com', email_verified: true }).firestore();
  const turn = { personId: 'p14', serviceId: 's1', positionId: 'door', status: 'declined', cover: ['p15'], coverNames: ['Clare'], createdAt: 'x', updatedAt: 'x' };
  const sw = { fromId: 'p14', fromName: 'Tim', toId: 'p15', toName: 'Clare', serviceId: 's1', positionId: 'door', status: 'asked', turn, createdAt: 'x', updatedAt: 'x' };
  await cannot(db.member.doc('serveSwaps/sw15').set(Object.assign({}, sw, { serviceId: 's2' })));                  // nobody listed as free for that turn
  await cannot(db.member.doc('serveSwaps/sw14').set(Object.assign({}, sw, { toId: 'p16' })));                       // only someone listed
  await cannot(db.member.doc('serveSwaps/sw14').set(Object.assign({}, sw, { status: 'taken' })));
  await cannot(clare.doc('serveSwaps/sw14').set(Object.assign({}, sw, { fromId: 'p15', toId: 'p14' })));            // not their turn
  await cannot(clare.doc('assignments/sw14').update({ personId: 'p15', status: 'accepted', updatedAt: 'y' }));       // not asked yet
  await cannot(db.member.doc('serveSwaps/sw14').set(Object.assign({}, sw, { toName: 'x'.repeat(200) })));           // names of a sensible size
  await can(db.member.doc('serveSwaps/sw14').set(sw));
  const m = (o) => Object.assign({ kind: 'roster', groupId: '', audience: '', title: '', body: 'Door, 6 Dec', fromName: 'x', deliveredBy: [], readBy: [], createdAt: 'x', updatedAt: 'x' }, o);
  await can(db.member.doc('messages/cov1').set(m({ roster: 'cover', turns: ['sw14'], fromId: 'p14', to: ['p15'] })));  // asks the one they chose
  await cannot(db.member.doc('messages/cov2').set(m({ roster: 'cover', turns: ['sw14'], fromId: 'p14', to: ['p16'] })));
  await can(read(clare, 'serveSwaps/sw14')); await cannot(read(db.attendee, 'serveSwaps/sw14'));
  await can(list(clare.collection('serveSwaps').where('toId', '==', 'p15')));
  await cannot(clare.doc('assignments/sw14').update({ personId: 'p15', status: 'accepted', positionId: 'keys', updatedAt: 'y' }));   // nothing else
  await cannot(db.attendee.doc('assignments/sw14').update({ personId: 'p16', status: 'accepted', updatedAt: 'y' }));
  await can(clare.doc('assignments/sw14').update({ personId: 'p15', status: 'accepted', updatedAt: 'y' }));          // takes it over
  await can(clare.doc('serveSwaps/sw14').update({ status: 'taken', updatedAt: 'y' }));
  await cannot(clare.doc('serveSwaps/sw14').update({ status: 'asked', updatedAt: 'z' }));
  await can(clare.doc('messages/cov3').set(m({ roster: 'cover', turns: ['sw14'], fromId: 'p15', to: ['p14'] })));     // tells the one who asked
  await can(clare.doc('messages/cov4').set(m({ roster: 'covered', turns: ['sw14'], fromId: 'p15', to: ['p01', 'p05'] })));   // and the roster team
  await cannot(clare.doc('messages/cov5').set(m({ roster: 'covered', turns: ['sw14'], fromId: 'p15', to: ['p14'] })));
  await can(read(clare, 'assignments/sw14')); await cannot(db.member.doc('assignments/sw14').update({ status: 'declined', updatedAt: 'z' }));   // it is Clare's now
});
await t('who’s serving with you: names and positions, for the people serving at that service only (unless switched off)', async () => {
  await can(db.rosters.doc('crews/s1').set({ people: ['p14', 'p15'], list: [{ id: 'p14', n: 'Tim J.', p: 'door' }, { id: 'p15', n: 'Clare J.', p: 'door' }] }));
  await cannot(db.member.doc('crews/s9').set({ people: ['p14'], list: [] }));
  await can(read(db.member, 'crews/s1')); await cannot(read(db.attendee, 'crews/s1'));
  await can(list(db.member.collection('crews').where('people', 'array-contains', 'p14'))); await cannot(list(db.member.collection('crews')));
  await env.withSecurityRulesDisabled(async ctx => { await ctx.firestore().doc('settings/church').set({ crewView: false }, { merge: true }); });
  await cannot(read(db.member, 'crews/s1')); await can(read(db.rosters, 'crews/s1'));
  await env.withSecurityRulesDisabled(async ctx => { await ctx.firestore().doc('settings/church').set({ crewView: true }, { merge: true }); });
});
await t('are you away? the roster team asks; each person only adds their own answer', async () => {
  await can(db.rosters.doc('awayAsks/q1').set({ from: '2027-01-01', to: '2027-03-31', people: ['p14', 'p15'], free: [], away: [], fromId: 'p05' }));
  await cannot(db.member.doc('awayAsks/q2').set({ from: '2027-01-01', to: '2027-03-31', people: ['p14'], free: [], away: [] }));
  await can(read(db.member, 'awayAsks/q1')); await cannot(read(db.attendee, 'awayAsks/q1'));
  await can(list(db.member.collection('awayAsks').where('people', 'array-contains', 'p14'))); await cannot(list(db.member.collection('awayAsks')));
  await cannot(db.member.doc('awayAsks/q1').update({ free: ['p15'] }));                                             // not for someone else
  await cannot(db.member.doc('awayAsks/q1').update({ to: '2027-06-30' }));
  await can(db.member.doc('awayAsks/q1').update({ free: ['p14'], updatedAt: 'x' }));
  await cannot(db.member.doc('awayAsks/q1').update({ free: [], updatedAt: 'y' }));                                  // can't take anyone off
  await cannot(db.member.doc('awayAsks/q1').update({ free: ['p14'], away: ['p14', 'p13'], updatedAt: 'z' }));       // not someone who wasn't asked either
  await cannot(db.member.doc('awayAsks/q1').delete());
  await can(list(db.rosters.collection('awayAsks')));
  const m = (o) => Object.assign({ kind: 'roster', groupId: '', audience: '', title: '', body: 'Away?', fromName: 'x', deliveredBy: [], readBy: [], createdAt: 'x', updatedAt: 'x' }, o);
  await can(db.rosters.doc('messages/aw1').set(m({ roster: 'awayask', turns: ['q1'], fromId: 'p05', to: ['p14'] })));
  await cannot(db.member.doc('messages/aw2').set(m({ roster: 'awayask', turns: ['q1'], fromId: 'p14', to: ['p15'] })));
});
await t('when a roster is due: the roster team sets it (monthly or quarterly, a day and a prompt), within sensible bounds', async () => {
  await can(db.rosters.doc('rosterConfig/main').set({ rosterEvery: 'quarter', dueDay: 20, promptDays: 10 }, { merge: true }));
  await can(db.rosters.doc('rosterConfig/main').set({ rosterEvery: 'month', dueDay: 28, promptDays: 1 }, { merge: true }));
  for (const bad of [{ rosterEvery: 'weekly' }, { dueDay: 29 }, { dueDay: 0 }, { dueDay: 20.5 }, { dueDay: '20' }, { promptDays: 40 }, { promptDays: -1 }])
    await cannot(db.rosters.doc('rosterConfig/main').set(bad, { merge: true }));
  await cannot(db.member.doc('rosterConfig/main').set({ dueDay: 15 }, { merge: true })); await cannot(db.pastor.doc('rosterConfig/main').set({ dueDay: 15 }, { merge: true }));
  await can(read(db.member, 'rosterConfig/main'));
  await can(db.rosters.doc('rosterConfig/main').set({ rosterEvery: 'month', dueDay: 20, promptDays: 10 }, { merge: true }));
});
await t('serving groups: members see and change only groups they are in', async () => {
  await can(list(db.member.collection('groups').where('memberIds', 'array-contains', 'p14')));
  await cannot(read(db.member, 'groups/g2'));
  await can(db.member.doc('groups/g3').set({ memberIds: ['p14', 'p15'], kind: 'together', byId: 'p14', byName: 'Tim' }));
  await cannot(db.member.doc('groups/g4').set({ memberIds: ['p15', 'p01'], kind: 'together', byId: 'p14', byName: 'Tim' }));
  await cannot(db.member.doc('groups/g4').set({ memberIds: ['p14', 'p01'], kind: 'apart', byId: 'p14', byName: 'Tim' }));
  await cannot(read(db.member, 'apart/g5')); await cannot(read(db.pastor, 'apart/g5')); await cannot(read(db.kids, 'apart/g5')); await can(read(db.rosters, 'apart/g5'));   // Keep apart: the church office only
  await cannot(db.member.doc('groups/g1').update({ memberIds: ['p15', 'p01'] }));
});
await t('away dates: members add their own only', async () => {
  await can(db.member.doc('blockouts/b14').set({ personId: 'p14', from: '2027-02-01', to: '2027-02-01' }));
  await can(db.member.doc('blockouts/b14').set({ personId: 'p14', from: '2027-01-17', to: '2027-01-17', every: 'month', nth: 3, weekday: 0, slot: '08:00', until: '2028-01-01' }));   // days away that repeat, or one service only: the rules look at who writes
  await cannot(db.member.doc('blockouts/b16').set({ personId: 'p15', from: '2027-02-01', to: '2027-02-01' }));
  await cannot(read(db.member, 'blockouts/b15'));
});
await t('partnership applications: people apply themselves; Administrators and Pastors read and answer them', async () => {
  const app = { personId: 'p14', spouse: '', anniversary: '', children: '', since: '2025-11', faith: 'yes', story: 'Grew up in a Christian home', otherChurch: 'no', otherWhich: '',
    classOk: 'yes', study: '', questions: '', serve: 'Tea after church', declaration: 'I declare…', loyalty: 'I declare my loyalty…', birthDate: '1981-01-01', directory: true, status: 'waiting', createdAt: 'x', updatedAt: 'x' };
  await can(db.member.doc('partnerApps/a14').set(app));
  await can(list(db.member.collection('partnerApps').where('personId', '==', 'p14')));
  await cannot(list(db.member.collection('partnerApps')));                                              // not anyone else's
  await cannot(db.member.doc('partnerApps/a15').set(Object.assign({}, app, { personId: 'p15' })));      // not for someone else
  await cannot(db.member.doc('partnerApps/a16').set(Object.assign({}, app, { status: 'accepted' })));   // can't accept their own
  await cannot(db.member.doc('partnerApps/a17').set(Object.assign({}, app, { idNumber: '8101015009086' })));   // ID numbers never in it
  await cannot(db.member.doc('partnerApps/a14').update({ status: 'accepted' }));
  await cannot(list(db.rosters.collection('partnerApps')));                                             // faith answers: not for every role
  await can(list(db.pastor.collection('partnerApps')));
  await can(list(db.admin.collection('partnerApps')));
  await can(db.pastor.doc('partnerApps/a14').update({ status: 'accepted', approvedOn: '2026-11-10', approvedBy: 'Church Council', note: '' }));
  await can(db.member.doc('partnerApps/a14').delete());                                                // withdraw (or OK after "not now")
  // A draft (membership 4): made, changed and sent by the person; once sent only the office changes it
  const draft = { personId: 'p14', spouse: '', since: '2025-11', faith: 'yes', story: 'Grew up', status: 'draft', createdAt: 'x', updatedAt: 'x' };
  await cannot(db.member.doc('partnerApps/d15').set(Object.assign({}, draft, { personId: 'p15' })));   // not for someone else
  await cannot(db.member.doc('partnerApps/d14').set(Object.assign({}, draft, { idNumber: '8101015009086' })));   // nor with an ID number
  await can(db.member.doc('partnerApps/d14').set(draft));
  await can(db.member.doc('partnerApps/d14').set(Object.assign({}, draft, { story: 'Grew up in a Christian home' })));
  await cannot(db.member.doc('partnerApps/d14').update({ idNumber: '8101015009086' }));
  await cannot(db.member.doc('partnerApps/d14').update({ certDue: true }));
  await cannot(db.member.doc('partnerApps/d14').update({ personId: 'p15' }));                           // can't be handed to someone else
  await cannot(db.member.doc('partnerApps/d14').update({ status: 'accepted' }));
  await cannot(db.member.doc('partnerApps/d14').update({ status: 'declined' }));
  await cannot(read(db.rosters, 'partnerApps/d14')); await cannot(db.rosters.doc('partnerApps/d14').update({ story: 'x' }));
  await env.withSecurityRulesDisabled(async ctx => { await ctx.firestore().doc('partnerApps/d15').set(Object.assign({}, draft, { personId: 'p15' })); });
  await cannot(read(db.member, 'partnerApps/d15')); await cannot(db.member.doc('partnerApps/d15').set(app)); await cannot(db.member.doc('partnerApps/d15').update({ story: 'x' }));   // someone else's draft: not read, taken over or changed
  await can(db.member.doc('partnerApps/d14').set(app));                                                 // sent
  await cannot(db.member.doc('partnerApps/d14').update({ story: 'Something else' }));
  await cannot(db.member.doc('partnerApps/d14').update({ status: 'draft' }));                           // not taken back
  await cannot(db.member.doc('partnerApps/d14').set(draft));
  await can(db.admin.doc('partnerApps/d14').update({ toldAt: 'x' }));
  await can(db.admin.doc('partnerApps/d14').update({ status: 'accepted', certDue: true }));
  await cannot(db.member.doc('partnerApps/d14').update({ status: 'waiting' })); await cannot(db.member.doc('partnerApps/d14').set(app));   // an answered one is not theirs to change
  await can(db.member.doc('partnerApps/e14').set(draft)); await can(db.member.doc('partnerApps/e14').delete());   // Delete my draft
  await can(db.admin.doc('partnerApps/d14').delete()); await can(db.admin.doc('partnerApps/d15').delete());
  // Their own ID number: given once on the form; never changed by them afterwards, and still only Administrators read it
  await env.withSecurityRulesDisabled(async ctx => { await ctx.firestore().doc('idNumbers/p14').delete(); });
  await can(db.member.doc('idNumbers/p14').set({ value: '8101015009086', updatedAt: 'x' }));
  await cannot(db.member.doc('idNumbers/p14').set({ value: '1', updatedAt: 'y' }));
  await cannot(db.member.doc('idNumbers/p15').set({ value: '1', updatedAt: 'y' }));
  await cannot(read(db.pastor, 'idNumbers/p14'));
});
await t('family details: people ask for changes; only Administrators check and make them', async () => {
  const ask = { personId: 'p14', maritalStatus: 'Married', anniversary: '2010-04-17', spouse: 'Clare Jacobs', children: 'Sam, 3 May 2015', note: '', status: 'waiting', createdAt: 'x', updatedAt: 'x' };
  await can(db.member.doc('detailChanges/d14').set(ask));
  await can(list(db.member.collection('detailChanges').where('personId', '==', 'p14')));
  await cannot(list(db.member.collection('detailChanges')));
  await cannot(read(db.member, 'detailChanges/d15'));
  await cannot(db.member.doc('detailChanges/d16').set(Object.assign({}, ask, { personId: 'p15' })));      // not for someone else
  await cannot(db.member.doc('detailChanges/d17').set(Object.assign({}, ask, { status: 'checked' })));    // can't approve their own
  await cannot(db.member.doc('detailChanges/d18').set(Object.assign({}, ask, { reply: 'ok' })));          // only the listed fields
  await cannot(db.member.doc('detailChanges/d14').update({ status: 'checked' }));
  await cannot(db.member.doc('details/p14').update({ maritalStatus: 'Married' }));                         // the record itself stays the office's
  await cannot(list(db.pastor.collection('detailChanges')));
  await can(list(db.admin.collection('detailChanges')));
  await can(db.admin.doc('detailChanges/d15').update({ status: 'declined', reply: 'Please phone the office' }));
  await can(db.member.doc('detailChanges/d14').delete());                                                // withdraw
  await cannot(db.member.doc('detailChanges/d15').delete());
});
// js/my-privacy.js: the id says what it is ('del_' + the person's id); nothing in it deletes anything
await t('asking to be deleted (del_…): a person makes, reads and withdraws their own; only who checks changes reads and answers it', async () => {
  const ask = { personId: 'p14', note: 'I am moving away', status: 'waiting', createdAt: 'x', updatedAt: 'x' };
  await can(db.member.doc('detailChanges/del_p14').set(ask));
  await can(read(db.member, 'detailChanges/del_p14'));
  await can(list(db.member.collection('detailChanges').where('personId', '==', 'p14')));
  await cannot(db.member.doc('detailChanges/del_p15').set(Object.assign({}, ask, { personId: 'p15' })));   // not for somebody else
  // The id says whom it is about: a record under one person's id never carries another's number – not from a shared sign-in, not from an Administrator
  await seedMore({ 'roles/two@example.com': { role: 'member', personId: 'p14', also: ['p16'] } }); const two = userOf('two@example.com');
  await cannot(two.doc('detailChanges/del_p16').set(ask)); await cannot(db.admin.doc('detailChanges/del_p15').set(ask));
  await can(two.doc('detailChanges/del_p16').set(Object.assign({}, ask, { personId: 'p16' }))); await can(two.doc('detailChanges/del_p16').delete());   // each their own
  await can(db.admin.doc('detailChanges/del_p15').set(Object.assign({}, ask, { personId: 'p15' }))); await can(db.admin.doc('detailChanges/del_p15').delete());
  await cannot(db.member.doc('detailChanges/del_p14').update({ status: 'checked' }));                      // never "Received" by their own hand
  for (const who of ['attendee', 'pastor', 'rosters', 'kids']) {
    await cannot(read(db[who], 'detailChanges/del_p14')); await cannot(list(db[who].collection('detailChanges')));   // nobody else sees who asked
    await cannot(db[who].doc('detailChanges/del_p14').delete());
  }
  await cannot(db.member.doc('people/p14').delete());                                                      // asking gives no right to delete
  await can(read(db.admin, 'detailChanges/del_p14')); await can(list(db.admin.collection('detailChanges')));
  await can(db.admin.doc('detailChanges/del_p14').update({ status: 'checked', updatedAt: 'y' }));          // logged: "Received"
  await can(db.admin.doc('dsr/del_p14_1').set({ personId: 'p14', kind: 'Deletion', received: '2026-12-24', due: '2027-01-23', status: 'Open', notes: 'I am moving away', asked: 'x' }));
  await cannot(read(db.member, 'dsr/del_p14_1'));
  await can(db.member.doc('detailChanges/del_p14').delete());                                              // withdrawn, also once received
  await can(db.member.doc('detailChanges/del_p14').set(ask));                                              // … and asked again
  await can(db.admin.doc('detailChanges/del_p14').delete()); await can(db.admin.doc('dsr/del_p14_1').delete());
});
await t('contacts (address and spouse for staff and leaders): only staff read them', async () => {
  await can(db.member.doc('contacts/p14').set({ shareAddress: '1 Oak St', shareSpouse: 'Clare Jacobs' }));
  await cannot(db.member.doc('contacts/p14').set({ shareAddress: '1 Oak St', mobile: '082' }));
  await cannot(db.member.doc('contacts/p15').set({ shareAddress: '1 Oak St' }));
  await cannot(read(db.member, 'contacts/p14'));
  for (const r of ['admin', 'pastor', 'rosters', 'kids']) await can(read(db[r], 'contacts/p14'));
});
await t('offers to serve: members ask for themselves; only roster coordinators and Administrators answer', async () => {
  const offer = { personId: 'p14', positionId: 'tea', kind: 'join', frequency: 'monthly', note: 'After the service', status: 'waiting', createdAt: 'x', updatedAt: 'x' };
  await can(db.member.doc('serveOffers/o14').set(offer));
  await can(db.member.doc('serveOffers/o21').set(Object.assign({}, offer, { times: ['08:00', '17:00'] })));   // at which services
  await can(list(db.member.collection('serveOffers').where('personId', '==', 'p14')));
  await cannot(list(db.member.collection('serveOffers')));
  await cannot(read(db.member, 'serveOffers/o15'));
  await cannot(db.member.doc('serveOffers/o16').set(Object.assign({}, offer, { personId: 'p15' })));          // not for someone else
  await cannot(db.member.doc('serveOffers/o17').set(Object.assign({}, offer, { status: 'declined' })));       // can't answer their own
  await cannot(db.member.doc('serveOffers/o18').set(Object.assign({}, offer, { kind: 'boss' })));
  await cannot(db.member.doc('serveOffers/o19').set(Object.assign({}, offer, { reply: 'yes' })));            // only the listed fields
  await cannot(db.member.doc('serveOffers/o14').update({ status: 'declined' }));
  await can(db.pastor.doc('serveOffers/o20').set(Object.assign({}, offer, { personId: 'p02' })));            // staff offer for themselves too
  await cannot(list(db.pastor.collection('serveOffers')));
  await can(list(db.rosters.collection('serveOffers')));
  await can(db.rosters.doc('serveOffers/o15').update({ status: 'declined', reply: 'Team is full' }));
  await can(read(db.member, 'serveOffers/o14')); await can(db.member.doc('serveOffers/o14').delete());       // withdraw
  await cannot(db.member.doc('serveOffers/o15').delete());
  await cannot(db.member.doc('skills/k14').set({ personId: 'p14', positionId: 'tea' }));                     // the team itself stays the coordinator's
});

console.log('Leave');
await t('leave requests: Administrators see all; staff only their own (sick leave stays private)', async () => {
  await can(read(db.admin, 'leaveRequests/L2')); await cannot(read(db.rosters, 'leaveRequests/L2')); await can(read(db.rosters, 'leaveRequests/L1'));
  await cannot(list(db.rosters.collection('leaveRequests'))); await can(list(db.rosters.collection('leaveRequests').where('staffId', '==', 'p05')));
});
// Decided 4 Dec 2026: everyone's leave is seen only by Administrators and the Rector (Senior Pastor)
const andileLv = env.authenticatedContext('uid-andile', { email: 'andile@example.com', email_verified: true }).firestore();
await t('everyone\u2019s leave: Administrators and the Rector only – not other Pastors, even with every tick', async () => {
  await cannot(read(db.pastor, 'leaveRequests/L1')); await cannot(list(db.pastor.collection('leaveRequests')));
  await cannot(read(andileLv, 'leaveRequests/L1')); await cannot(list(andileLv.collection('leaveRequests')));     // an old "leave" tick counts for nothing
  await cannot(andileLv.doc('leaveRequests/L1').update({ status: 'Declined' })); await cannot(andileLv.doc('leave/config').update({ note: 'x' }));
  await cannot(read(andileLv, 'leaveAdjustments/none'));
  await env.withSecurityRulesDisabled(c => c.firestore().doc('settings/church').set({ seniorPastorId: 'p02' }, { merge: true }));
  await can(read(db.pastor, 'leaveRequests/L1')); await can(list(db.pastor.collection('leaveRequests')));        // the Rector sees everyone's
  await can(list(db.pastor.collection('leaveAdjustments'))); await can(list(db.pastor.collection('away')));
  await cannot(db.pastor.doc('leaveRequests/L1').update({ status: 'Declined' }));                               // but manages it only with the leave tick
  await cannot(db.pastor.doc('leave/config').update({ note: 'x' }));
  await env.withSecurityRulesDisabled(c => c.firestore().doc('settings/church').update({ seniorPastorId: firebase.firestore.FieldValue.delete() }));
  await cannot(read(db.pastor, 'leaveRequests/L1'));
});
await t('approved dates away (no type or reason): the person, Administrators, the Rector and the people who make rosters – not other Pastors, employees or members', async () => {
  await env.withSecurityRulesDisabled(async ctx => { await ctx.firestore().doc('away/L5').set({ personId: 'p05', from: '2027-01-07', to: '2027-01-07' }); });
  for (const r of ['admin', 'kids', 'rosters']) { await can(read(db[r], 'away/L5')); await can(list(db[r].collection('away'))); }
  await can(read(andileLv, 'away/L5'));                                                                          // a Pastor with the rosters tick makes rosters
  await cannot(read(db.pastor, 'away/L5')); await cannot(list(db.pastor.collection('away'))); await can(read(db.pastor, 'away/L2'));   // a Pastor: only their own
  await cannot(read(db.member, 'away/L2')); await cannot(read(db.attendee, 'away/L2')); await cannot(list(db.member.collection('away')));
  await env.withSecurityRulesDisabled(async ctx => { await ctx.firestore().doc('away/L14').set({ personId: 'p14', from: '2027-01-08', to: '2027-01-08' }); });
  await can(read(db.member, 'away/L14')); await can(list(db.member.collection('away').where('personId', '==', 'p14')));   // their own
  await env.withSecurityRulesDisabled(async ctx => { await ctx.firestore().doc('details/p14').update({ staff: { category: 'Admin', start: '2020-02-01' } }); });
  await cannot(read(db.member, 'away/L2')); await cannot(list(db.member.collection('away')));                            // an employee: not others' dates away
  await env.withSecurityRulesDisabled(async ctx => { await ctx.firestore().doc('details/p14').update({ staff: firebase.firestore.FieldValue.delete() }); await ctx.firestore().doc('away/L14').delete(); await ctx.firestore().doc('away/L5').delete(); });
  await cannot(db.member.doc('away/X').set({ personId: 'p14', from: '2027-01-01', to: '2027-01-01', type: 'SL' }));
});
await t('staff request leave for themselves as waiting; only Administrators approve', async () => {
  await can(db.rosters.doc('leaveRequests/L3').set({ staffId: 'p05', type: 'SSL', status: 'Pending', start: '2027-03-03', end: '2027-03-03' }));
  await cannot(db.rosters.doc('leaveRequests/L4').set({ staffId: 'p05', type: 'SSL', status: 'Approved', start: '2027-03-03', end: '2027-03-03' }));
  await can(db.rosters.doc('leaveRequests/L5').set({ staffId: 'p05', type: 'UL', status: 'Approved', start: '2027-03-03', end: '2027-03-03' }));
  await cannot(db.rosters.doc('leaveRequests/L6').set({ staffId: 'p02', type: 'SSL', status: 'Pending', start: '2027-03-03', end: '2027-03-03' }));
  await cannot(db.rosters.doc('leaveRequests/L3').update({ status: 'Approved' }));
  await can(db.rosters.doc('leaveRequests/L3').update({ status: 'Cancelled', cancelledBy: 'Sipho' }));
  await can(db.admin.doc('leaveRequests/L1').update({ status: 'Approved', decidedBy: 'Linda' }));
  await cannot(db.member.doc('leave/config').set({ types: [] }));
});

console.log('Parents, guardians and collection');
await t('responsible adults: Admin, Pastor and Children’s ministry; an adult sees only the links naming them', async () => {
  for (const r of ['admin', 'pastor', 'kids']) await can(list(db[r].collection('guardians')));
  await cannot(list(db.rosters.collection('guardians'))); await cannot(list(db.member.collection('guardians')));
  await can(list(db.member.collection('guardians').where('adultId', '==', 'p14'))); await cannot(read(db.member, 'guardians/g2'));
  await can(db.kids.doc('guardians/g3').set({ childId: 'p12', adultId: 'p01', relationship: 'Grandparent', canConsent: false, primary: false, mayCollect: true, confirmed: true }));
  await cannot(db.member.doc('guardians/g4').set({ childId: 'p12', adultId: 'p14', relationship: 'Father', canConsent: true }));
  await cannot(db.rosters.doc('guardians/g1').update({ mayCollect: false }));
});
await t('not allowed to collect: Admin, Pastor and Children’s ministry only – never the parents themselves', async () => {
  await only('noCollect/n1', ['admin', 'pastor', 'kids']);
  await can(db.kids.doc('noCollect/n2').set({ childId: 'p12', personId: 'p05', name: '', note: 'x' }));
  await cannot(db.member.doc('noCollect/n3').set({ childId: 'p12', name: 'x' })); await cannot(list(robotDb.collection('noCollect')));
});

console.log('Elvanto robot');
await t('the robot reads the Elvanto list and church settings – never people, details, leave requests or notes', async () => {
  await can(list(robotDb.collection('elvantoSync'))); await can(read(robotDb, 'settings/church'));
  for (const p of ['people/p15', 'details/p15', 'directory/p15', 'leaveRequests/L1', 'notes/p15', 'medical/p12', 'roles/linda@example.com']) await cannot(read(robotDb, p));
  await can(read(robotDb, 'away/L2'));   // dates away, dates only: so nobody is reminded of a turn while away (roster reminders, decided 9 Dec 2026)
});
await t('the robot reports results but can’t change who or when', async () => {
  await can(robotDb.doc('elvantoSync/L1').update({ status: 'Done', note: 'Added.', have: '2027-01-06 to 2027-01-06', doneAt: '2026-10-26T10:00:00Z' }));
  await cannot(robotDb.doc('elvantoSync/L1').update({ start: '2020-01-01' }));
  await cannot(robotDb.doc('elvantoSync/L1').update({ personId: 'p01' }));
  await cannot(robotDb.doc('elvantoSync/L2').set({ personId: 'p01', status: 'Waiting' }));
  await can(robotDb.doc('robotStatus/elvanto').set({ lastRun: '2026-10-26T10:00:00Z', done: 1 }));
});
await t('what the robot reads in Elvanto: it writes names and dates only; only Administrators read or delete it', async () => {
  await can(robotDb.doc('elvantoFound/unavailable').set({ readAt: 'x', entries: [{ name: 'A B', from: '2026-11-03', to: '2026-11-05', fromLeave: false }], rows: 1, unread: 0, pages: 1 }));
  await cannot(robotDb.doc('elvantoFound/unavailable').set({ readAt: 'x', entries: [], reason: 'Hospital' }));
  await cannot(read(robotDb, 'elvantoFound/unavailable'));
  for (const r of ['pastor', 'kids', 'rosters', 'member']) await cannot(read(db[r], 'elvantoFound/unavailable'));
  await can(read(db.admin, 'elvantoFound/unavailable'));
  await cannot(db.admin.doc('elvantoFound/unavailable').set({ readAt: 'y', entries: [] }));
  await can(db.admin.doc('elvantoFound/unavailable').delete());
});
console.log('Leave Manager check');
await t('the Leave Manager check robot can’t read leave requests at all – with any query – and never writes them', async () => {
  await cannot(list(robotDb.collection('leaveRequests').where('status', 'in', ['Approved', 'Pending'])));
  await cannot(list(robotDb.collection('leaveRequests').where('status', '==', 'Approved')));
  await cannot(list(robotDb.collection('leaveRequests')));
  await cannot(list(robotDb.collection('leaveRequests').where('staffId', '==', 'p05')));
  await cannot(read(robotDb, 'leaveRequests/L1'));
  await cannot(robotDb.doc('leaveRequests/L1').update({ status: 'Cancelled' }));
  await cannot(robotDb.doc('leaveRequests/R1').set({ staffId: 'p05', type: 'SSL', status: 'Approved', start: '2027-03-03', end: '2027-03-03' }));
  await cannot(list(robotDb.collection('leaveAdjustments'))); await cannot(read(robotDb, 'leave/config'));
  await cannot(list(impostor.collection('leaveRequests').where('status', 'in', ['Approved', 'Pending'])));
});
await t('the check’s card: kept by Administrators; read by them, the Rector and the robot', async () => {
  const card = { staff: [{ id: 'p05', email: 'sipho@example.com' }], tell: [{ id: 'p01', email: 'linda@example.com' }], updatedAt: '2027-03-08T06:00:00.000Z' };
  await can(db.admin.doc('leaveCheck/card').set(card));
  await cannot(db.admin.doc('leaveCheck/card').set(Object.assign({}, card, { reason: 'x' })));
  await cannot(db.admin.doc('leaveCheck/card').set(Object.assign({}, card, { staff: 'p05' })));
  await cannot(db.pastor.doc('leaveCheck/card').set(card)); await cannot(robotDb.doc('leaveCheck/card').set(card));
  await can(read(robotDb, 'leaveCheck/card')); await can(read(db.admin, 'leaveCheck/card'));
  for (const r of ['pastor', 'kids', 'rosters', 'member', 'attendee']) await cannot(read(db[r], 'leaveCheck/card'));
  await cannot(read(andileLv, 'leaveCheck/card'));                                                              // another Pastor, every tick
  await env.withSecurityRulesDisabled(c => c.firestore().doc('settings/church').set({ seniorPastorId: 'p02' }, { merge: true }));
  await can(read(db.pastor, 'leaveCheck/card')); await can(list(db.pastor.collection('leaveCheck')));           // the Rector
  await env.withSecurityRulesDisabled(c => c.firestore().doc('settings/church').update({ seniorPastorId: firebase.firestore.FieldValue.delete() }));
});
await t('the check’s list of open bookings: kept by Administrators and the Rector with the database’s time; read by the robot', async () => {
  const list = ['L11|p05|SSL|2027-04-01|2027-04-02|Approved|2027-03-01', 'L12|p05|SL|2027-04-03|2027-04-03|Pending|'];
  const open = (more) => Object.assign({ list, updatedAt: '2027-03-08T06:00:00.000Z', _at: ts() }, more || {});
  await can(db.admin.doc('leaveCheck/open').set(open()));
  await can(db.admin.doc('leaveCheck/open').set(open({ list: [] })));
  await cannot(db.admin.doc('leaveCheck/open').set({ list, updatedAt: 'x' }));                                     // no _at
  await cannot(db.admin.doc('leaveCheck/open').set(open({ _at: firebase.firestore.Timestamp.fromMillis(Date.parse('2027-03-08T06:00:00Z')) })));   // a phone's time
  await cannot(db.admin.doc('leaveCheck/open').set(open({ reason: 'x' })));
  await cannot(db.admin.doc('leaveCheck/open').set(open({ list: ['L11|p05|SSL|2027-04-01|2027-04-02|Approved|2027-03-01|Hospital'] })));   // a reason tagged on
  await cannot(db.admin.doc('leaveCheck/open').set(open({ list: ['L11|Sipho Ndlovu|SSL|2027-04-01|2027-04-02|Approved|'] })));            // a name
  await cannot(db.admin.doc('leaveCheck/open').set(open({ list: ['L11|p05|SSL|2027-04-01|2027-04-02|Cancelled|'] })));
  await cannot(db.admin.doc('leaveCheck/open').set(open({ list: ['L11|p05|SSL|2027-04-01|2027-04-02|Approved'] })));                    // no asked part
  await cannot(db.admin.doc('leaveCheck/open').set(open({ list: [{ id: 'L11' }] })));                                                    // a map, not text
  await cannot(db.admin.doc('leaveCheck/open').set(open({ list: [list.join(',')] })));                                                   // two in one entry
  await cannot(db.admin.doc('leaveCheck/open').set(open({ list: Array.from({ length: 301 }, (x, i) => 'L' + i + '|p05|SL|2027-04-03|2027-04-03|Pending|') })));
  await cannot(db.pastor.doc('leaveCheck/open').set(open())); await cannot(db.member.doc('leaveCheck/open').set(open())); await cannot(robotDb.doc('leaveCheck/open').set(open()));
  await can(read(robotDb, 'leaveCheck/open')); await cannot(read(db.pastor, 'leaveCheck/open')); await cannot(read(db.member, 'leaveCheck/open'));
  await env.withSecurityRulesDisabled(c => c.firestore().doc('settings/church').set({ seniorPastorId: 'p02' }, { merge: true }));
  await can(db.pastor.doc('leaveCheck/open').set(open()));                                                                                 // the Rector
  await cannot(db.pastor.doc('leaveCheck/card').set({ staff: [], tell: [], updatedAt: 'x' }));                                            // the card stays Administrators only
  await env.withSecurityRulesDisabled(c => c.firestore().doc('settings/church').update({ seniorPastorId: firebase.firestore.FieldValue.delete() }));
});
await t('the check’s result: written by the robot only, codes, ids and dates only', async () => {
  const res = { day: '2027-03-08', ctDay: '2027-03-07', at: '2027-03-08T04:41:00.000Z', n: 3, lmOnly: ['LR4|p05|SSL|2027-04-01|2027-04-01|Approved', 'LR5|p05|SL|2027-04-02|2027-04-03|Pending'], ctOnly: ['L11'], lmStaffOut: ['S3'], ctStaffOut: ['p08'] };
  await can(robotDb.doc('leaveCheck/result').set(res));
  await can(robotDb.doc('leaveCheck/result').set(Object.assign({}, res, { n: 0, lmOnly: [], ctOnly: [], lmStaffOut: [], ctStaffOut: [] })));
  await cannot(robotDb.doc('leaveCheck/result').set(Object.assign({}, res, { lmOnly: ['LR4|p05|SSL|2027-04-01|2027-04-01|Approved|Hospital'] })));   // a reason tagged on
  await cannot(robotDb.doc('leaveCheck/result').set(Object.assign({}, res, { lmOnly: ['LR4|Sipho Ndlovu|SSL|2027-04-01|2027-04-01|Approved'] })));    // a name
  await cannot(robotDb.doc('leaveCheck/result').set(Object.assign({}, res, { lmOnly: ['LR4|p05|SSL|2027-04-01|2027-04-01|Cancelled'] })));
  await cannot(robotDb.doc('leaveCheck/result').set(Object.assign({}, res, { ctOnly: ['L11 Flu'] })));
  await cannot(robotDb.doc('leaveCheck/result').set(Object.assign({}, res, { lmStaffOut: ['sipho@example.com'] })));
  await cannot(robotDb.doc('leaveCheck/result').set(Object.assign({}, res, { note: 'x' })));
  await cannot(robotDb.doc('leaveCheck/result').set(Object.assign({}, res, { n: -1 })));
  const noCt = Object.assign({}, res); delete noCt.ctDay; await cannot(robotDb.doc('leaveCheck/result').set(noCt));
  await cannot(robotDb.doc('leaveCheck/result').set(Object.assign({}, res, { ctDay: 'yesterday' })));
  await cannot(robotDb.doc('leaveCheck/result').set(Object.assign({}, res, { ctOnly: ['x'.repeat(61)] })));
  await cannot(robotDb.doc('leaveCheck/result').set(Object.assign({}, res, { ctOnly: [''] })));
  await cannot(robotDb.doc('leaveCheck/result').set(Object.assign({}, res, { lmStaffOut: ['S3', 'x'.repeat(61)] })));
  await cannot(robotDb.doc('leaveCheck/result').set(Object.assign({}, res, { ctStaffOut: ['p08,p09'] })));                             // two in one entry
  await cannot(robotDb.doc('leaveCheck/result').set(Object.assign({}, res, { lmOnly: [res.lmOnly.join(',')] })));                        // two bookings in one entry
  await cannot(robotDb.doc('leaveCheck/result').set(Object.assign({}, res, { lmOnly: res.lmOnly.concat(['']) })));
  // An entry that isn't text: a map is refused by the rules (an entry that is itself a list can't be sent at all – Firestore stores no
  // list inside a list, and refuses it before the rules are asked)
  for (const k of ['lmOnly', 'ctOnly', 'lmStaffOut', 'ctStaffOut']) await cannot(robotDb.doc('leaveCheck/result').set(Object.assign({}, res, { [k]: [{ id: 'L11' }] })));
  // (A number entry is accepted: join() turns 7 into the text "7", which can only be digits – reported to the Architect, 21 Dec 2026)
  await cannot(db.admin.doc('leaveCheck/result').set(res)); await cannot(robotDb.doc('leaveCheck/other').set(res));
  await can(read(db.admin, 'leaveCheck/result')); await cannot(read(db.pastor, 'leaveCheck/result')); await cannot(read(db.member, 'leaveCheck/result'));
  await cannot(robotDb.doc('leaveCheck/result').delete()); await can(db.admin.doc('leaveCheck/result').delete());
});
await t('another account using the robot’s email gets nothing', async () => {
  await cannot(list(impostor.collection('elvantoSync'))); await cannot(read(impostor, 'settings/church'));
});
await t('only Administrators give the robot its sign-in', async () => {
  await cannot(db.pastor.doc('roles/robot2@example.com').set({ role: 'robot', uid: 'x' }));
  await can(db.admin.doc('roles/robot2@example.com').set({ role: 'robot', uid: 'x' }));
});
await t('Elvanto list: Administrators see all; staff see and queue only their own', async () => {
  await can(list(db.admin.collection('elvantoSync'))); await cannot(list(db.rosters.collection('elvantoSync')));
  await can(list(db.rosters.collection('elvantoSync').where('personId', '==', 'p05')));
  await can(db.rosters.doc('elvantoSync/L1').update({ want: 'Removed', status: 'Waiting', note: 'Cancelled' }));
  await cannot(db.rosters.doc('elvantoSync/L1').update({ have: '' }));
  await cannot(db.rosters.doc('elvantoSync/L9').update({ want: 'Removed', status: 'Waiting' }));
  await can(db.rosters.doc('elvantoSync/L7').set({ personId: 'p05', name: 'A p05', start: '2027-03-01', end: '2027-03-01', want: 'Unavailable', have: '', haveNote: '', status: 'Waiting', note: '' }));
  await cannot(db.rosters.doc('elvantoSync/L8').set({ personId: 'p05', status: 'Done' }));
  await cannot(read(db.member, 'robotStatus/elvanto')); await can(read(db.admin, 'robotStatus/elvanto'));
});

console.log('POPIA registers and settings');
await t('requests and breaches: Administrators only', async () => { await only('dsr/d1', ['admin']); await cannot(db.pastor.doc('breaches/b1').set({ what: 'x' })); });
await t('email prompts (who has a birthday or a bereavement today): Administrators only', async () => { await only('emailPrompts/p15_birthday_2026-11-05', ['admin']); await cannot(db.pastor.doc('emailPrompts/x').set({ date: '2026-11-05' })); });
await t('settings: everyone reads, Administrators change', async () => {
  for (const r of roles) await can(read(db[r], 'settings/church'));
  await cannot(db.pastor.doc('settings/church').set({ churchName: 'x' })); await can(db.admin.doc('settings/church').set({ churchName: 'Test church' }));
});
await t('audit log: anyone adds entries about themselves; only Administrators read; nobody changes', async () => {
  await can(db.member.doc('audit/m1').set({ action: 'Signed in', byEmail: 'tim@example.com', ts: ts() }));
  await cannot(db.member.doc('audit/m2').set({ action: 'Signed in', byEmail: 'linda@example.com', ts: ts() }));
  await cannot(db.member.doc('audit/m3').set({ action: 'Signed in', byEmail: 'tim@example.com', ts: new Date(2020, 0, 1) }));
  await can(db.member.doc('audit/m4').set({ id: 'm4', at: '2026-11-30 10:00', who: 'Tim', action: 'Opened', target: 'people', byEmail: 'tim@example.com', ts: ts() }));
  await cannot(db.member.doc('audit/m5').set({ action: 'Signed in', byEmail: 'tim@example.com', ts: ts(), extra: 'x' }));          // only its own parts
  await cannot(db.member.doc('audit/m6').set({ action: 'x'.repeat(4001), byEmail: 'tim@example.com', ts: ts() }));                // of a sensible size
  await only('audit/a1', ['admin']);
  await cannot(db.admin.doc('audit/a1').update({ action: 'changed' })); await cannot(db.admin.doc('audit/a1').delete());
});
await t('care groups: Roster coordinators and Children\u2019s ministry see every group only when Settings allows it (seeCare), never the cards', async () => {
  await cannot(list(db.rosters.collection('careGroups'))); await cannot(list(db.kids.collection('careGroups')));
  await env.withSecurityRulesDisabled(async ctx => { await ctx.firestore().doc('settings/church').update({ seeCare: ['rosters'] }); });
  await can(list(db.rosters.collection('careGroups'))); await can(read(db.rosters, 'careGroups/cg1'));
  await cannot(read(db.rosters, 'careGroups/cg1/share/p15')); await cannot(list(db.rosters.collection('careGroups/cg1/share')));
  await cannot(db.rosters.doc('careGroups/cg1').update({ name: 'x' }));
  await cannot(list(db.kids.collection('careGroups'))); await cannot(list(db.member.collection('careGroups')));
  await env.withSecurityRulesDisabled(async ctx => { await ctx.firestore().doc('settings/church').update({ seeCare: ['member'] }); });
  await cannot(list(db.member.collection('careGroups')));   // only Roster coordinators and Children's ministry can be allowed
  await env.withSecurityRulesDisabled(async ctx => { await ctx.firestore().doc('settings/church').update({ seeCare: [] }); });
  await cannot(list(db.rosters.collection('careGroups')));
});
await t('care groups: "See everyone in their own care group" switched off - members see only the carers\' cards and their own; carers still see everyone', async () => {
  // cg3: carer p15, members p15 and p14 (Tim, member); cg1: Tim is its carer
  await env.withSecurityRulesDisabled(async ctx => { const d = ctx.firestore(); await d.doc('settings/church').update({ seeCareOwn: false }); await d.doc('careGroups/cg3/share/p15').set({ firstName: 'Clare', ok: true }); await d.doc('careGroups/cg3/share/p14').set({ firstName: 'Tim', ok: true }); });
  await can(read(db.member, 'careGroups/cg3/share/p15')); await can(read(db.member, 'careGroups/cg3/share/p14'));
  await cannot(list(db.member.collection('careGroups/cg3/share')));
  await can(list(db.member.collection('careGroups/cg1/share')));   // Tim leads cg1
  await env.withSecurityRulesDisabled(async ctx => { await ctx.firestore().doc('settings/church').update({ seeCareOwn: true }); });
  await can(list(db.member.collection('careGroups/cg3/share')));
  // the church directory may list someone's care groups (names only)
  await can(db.member.doc('directory/p14').set({ firstName: 'Tim', lastName: 'Jacobs', care: [{ id: 'cg1', name: 'Hilton', carer: true }] }));
  await cannot(db.member.doc('directory/p14').set({ firstName: 'Tim', lastName: 'Jacobs', medical: 'x' }));
});
await t('care groups: members see their own group and its cards; carers add and remove members', async () => {
  await can(read(db.member, 'careGroups/cg1')); await cannot(read(db.member, 'careGroups/cg2'));
  await can(list(db.member.collection('careGroups').where('memberIds', 'array-contains', 'p14')));
  await cannot(list(db.member.collection('careGroups')));
  await can(read(db.member, 'careGroups/cg1/share/p15')); await can(list(db.member.collection('careGroups/cg1/share')));
  await cannot(read(db.member, 'careGroups/cg2/share/p05')); await cannot(list(db.member.collection('careGroups/cg2/share')));
  await cannot(read(db.rosters, 'careGroups/cg1')); await cannot(read(db.kids, 'careGroups/cg1/share/p15'));
  await can(read(db.pastor, 'careGroups/cg2/share/p05')); await can(list(db.admin.collection('careGroups')));
  // each person writes only their own card, only in a group they are in, and only the card's fields
  const card = { firstName: 'Tim', lastName: 'Jacobs', ok: true, mobile: '083', updatedAt: 'x', createdAt: 'x' };
  await can(db.member.doc('careGroups/cg1/share/p14').set(card));
  await can(db.member.doc('careGroups/cg1/share/p14').set(Object.assign({}, card, { birthday: '03-09', quiet: true })));   // turned celebrations off
  await cannot(db.member.doc('careGroups/cg2/share/p14').set(card));
  await cannot(db.member.doc('careGroups/cg1/share/p15').set(Object.assign({}, card, { firstName: 'Clare' })));
  await cannot(db.member.doc('careGroups/cg1/share/p14').set(Object.assign({}, card, { medical: 'x' })));
  await cannot(db.member.doc('careGroups/cg1/share/p14').set(Object.assign({}, card, { photo: 'x'.repeat(50000) })));
  // a carer (Tim leads cg1) may change who is in the group, not its name or carers; a member of cg3 may not
  await can(db.member.doc('careGroups/cg1').update({ memberIds: ['p14', 'p15', 'p16'], names: { p14: 'Tim', p15: 'Clare', p16: 'Sam' }, updatedAt: 'x' }));
  await cannot(db.member.doc('careGroups/cg1').update({ name: 'Mine' }));
  await cannot(db.member.doc('careGroups/cg1').update({ leaderIds: ['p14', 'p16'] }));
  await cannot(db.member.doc('careGroups/cg1').update({ memberIds: ['p15', 'p16'] }));   // a carer can't take themself out
  await cannot(db.member.doc('careGroups/cg3').update({ memberIds: ['p15', 'p14', 'p16'] }));
  // a life group's leader may also name the group (not blank), still not change its leaders or kind
  await can(db.member.doc('careGroups/lg1').update({ name: 'Hilton life group' }));
  await cannot(db.member.doc('careGroups/lg1').update({ name: '' }));
  await can(db.member.doc('careGroups/lg1').update({ when: { day: 2, time: '19:00', freq: 'weekly' }, venue: { place: 'Church hall', address: '1 Main Rd' }, roles: { p15: 'host' } }));   // and when and where it meets
  await cannot(db.member.doc('careGroups/cg1').update({ when: { day: 2 } }));   // not a care group's carers
  await cannot(db.member.doc('careGroups/lg1').update({ type: 'care' }));
  await cannot(db.member.doc('careGroups/lg1').update({ leaderIds: ['p14', 'p15'] }));
  await cannot(db.member.doc('careGroups/cg3').update({ type: 'life', name: 'Mine' }));   // Tim is only a member of cg3
  await can(db.member.doc('careGroups/cg1/share/p15').delete());   // a carer removes a card when taking someone out
  await cannot(db.member.doc('careGroups/cg4').set({ name: 'New', leaderIds: ['p14'], memberIds: ['p14'] }));
  await can(db.pastor.doc('careGroups/cg4').set({ name: 'New', leaderIds: [], memberIds: [] })); await can(db.admin.doc('careGroups/cg4').delete());
  await can(db.pastor.doc('careGroups/cg2/share/p01').set({ firstName: 'Linda', lastName: 'Pillay', ok: false }));
});
console.log('Messages');
await t('messages: read by the people they went to, their sender, Administrators and Pastors', async () => {
  await can(read(db.member, 'messages/ms1')); await cannot(read(db.member, 'messages/ms2'));
  await can(list(db.member.collection('messages').where('to', 'array-contains', 'p14')));
  await can(list(db.member.collection('messages').where('fromId', '==', 'p14')));
  await cannot(list(db.member.collection('messages')));
  await can(read(db.pastor, 'messages/ms1')); await can(list(db.admin.collection('messages')));
  await can(read(db.member, 'messages/ms3')); await can(read(db.admin, 'messages/ms3')); await can(read(db.pastor, 'messages/ms3'));
  await cannot(read(db.kids, 'messages/ms3'));
  await cannot(read(db.rosters, 'messages/ms1')); await cannot(read(stranger, 'messages/ms1'));
});
await t('messages: who may send to whom', async () => {
  const m = (o) => Object.assign({ groupId: '', audience: 'x', title: '', body: 'Hi', fromName: 'x', deliveredBy: [], readBy: [], createdAt: 'x', updatedAt: 'x' }, o);
  await can(db.admin.doc('messages/n1').set(m({ kind: 'staff', fromId: 'p01', to: ['p02', 'p05'], readBy: ['p01'] })));
  await can(db.pastor.doc('messages/n2').set(m({ kind: 'partners', fromId: 'p02', to: ['p14', 'p15'] })));
  await can(db.member.doc('messages/nOffice').set(m({ kind: 'office', fromId: 'p14', audience: 'Office', to: [], deliveredBy: ['p14'], readBy: ['p14'] })));
  await cannot(db.member.doc('messages/nOfficeBad').set(m({ kind: 'office', fromId: 'p14', to: ['p01'] })));
  await cannot(db.pastor.doc('messages/n3').set(m({ kind: 'partners', fromId: 'p01', to: ['p14'] })));          // not in someone else's name
  await cannot(db.rosters.doc('messages/n4').set(m({ kind: 'staff', fromId: 'p05', to: ['p01'] })));            // staff and Church Partners: Administrators and Pastors only
  await can(db.member.doc('messages/n5').set(m({ kind: 'care', groupId: 'cg1', fromId: 'p14', to: ['p14', 'p15'], readBy: ['p14'] })));   // Tim leads cg1
  await cannot(db.member.doc('messages/n6').set(m({ kind: 'care', groupId: 'cg1', fromId: 'p14', to: ['p14', 'p02'] })));    // someone not in the group
  // the sender's own name only (spaces and capitals aside); a note only to yourself may carry another (an event's name)
  await can(db.member.doc('messages/n5b').set(m({ kind: 'care', groupId: 'cg1', fromId: 'p14', fromName: KEEP(' a  P14 '), to: ['p14', 'p15'], readBy: ['p14'] })));
  await cannot(db.member.doc('messages/n5c').set(m({ kind: 'care', groupId: 'cg1', fromId: 'p14', fromName: KEEP('A p01'), to: ['p14', 'p15'], readBy: ['p14'] })));
  await cannot(db.member.doc('messages/n5d').set(m({ kind: 'care', groupId: 'cg1', fromId: 'p14', audience: 'x'.repeat(200), to: ['p14', 'p15'], readBy: ['p14'] })));
  await cannot(db.member.doc('messages/n7').set(m({ kind: 'care', groupId: 'cg3', fromId: 'p14', to: ['p15'] })));          // a group he doesn't lead
  await can(db.member.doc('messages/n7b').set(m({ kind: 'life', groupId: 'lg1', fromId: 'p14', to: ['p14', 'p15'], readBy: ['p14'] })));   // Tim leads life group lg1
  await cannot(db.member.doc('messages/n7c').set(m({ kind: 'life', groupId: 'lg1', fromId: 'p14', to: ['p02'] })));            // someone not in it
  await can(db.member.doc('messages/n8').set(m({ kind: 'group', groupId: 'mg1', fromId: 'p14', to: ['p15'] })));
  await cannot(db.member.doc('messages/n9').set(m({ kind: 'group', groupId: 'mg2', fromId: 'p14', to: ['p15'] })));
  await can(db.member.doc('messages/n9b').set(m({ kind: 'leaders', groupId: 'lb1', fromId: 'p14', to: ['p14'], readBy: ['p14'] })));   // Tim is on the Council (lb1)
  await cannot(db.member.doc('messages/n9c').set(m({ kind: 'leaders', groupId: 'lb1', fromId: 'p14', to: ['p15'] })));           // someone not on it
  await cannot(db.member.doc('messages/n9d').set(m({ kind: 'leaders', groupId: 'lb2', fromId: 'p14', to: ['p15'] })));           // a group he isn't on
  await cannot(db.member.doc('messages/n10').set(m({ kind: 'group', groupId: 'mg1', fromId: 'p14', to: ['p15'], readBy: ['p15'] })));   // can't mark others as having read it
  await cannot(db.member.doc('messages/n11').set(m({ kind: 'group', groupId: 'mg1', fromId: 'p14', to: ['p15'], extra: 1 })));
  await cannot(db.member.doc('messages/n12').set(m({ kind: 'group', groupId: 'mg1', fromId: 'p14', to: ['p15'], body: '' })));
  await cannot(db.admin.doc('messages/n13').set(m({ kind: 'staff', fromId: 'p01', to: ['p02'], body: 'x'.repeat(4001) })));
  await can(db.pastor.doc('messages/n14').set(m({ kind: 'people', fromId: 'p02', to: ['p15'], audience: 'Clare' })));          // one person, chosen
  await cannot(db.member.doc('messages/n15').set(m({ kind: 'people', fromId: 'p14', to: ['p15'] })));                         // members can't choose people
  await can(db.member.doc('messages/n16').set(m({ kind: 'care', groupId: 'cg1', fromId: 'p14', to: ['p15'], some: true })));   // a carer: some of the group
  await cannot(db.member.doc('messages/n17').set(m({ kind: 'care', groupId: 'cg1', fromId: 'p14', to: ['p15'], some: 'yes' })));
});
await t('messages: roster messages – asked to serve, reminders, and someone who can’t make it', async () => {
  await env.withSecurityRulesDisabled(async ctx => { await ctx.firestore().doc('settings/church').set({ rosterTeam: ['p01', 'p05'] }, { merge: true }); });   // kept by Administrators
  const m = (o) => Object.assign({ kind: 'roster', groupId: '', audience: '', title: '', body: 'Reading, 6 Dec', fromName: 'x', deliveredBy: [], readBy: [], createdAt: 'x', updatedAt: 'x' }, o);
  await can(db.rosters.doc('messages/rost1').set(m({ roster: 'ask', turns: ['a1'], fromId: 'p05', to: ['p14'] })));          // the roster coordinator asks
  await can(db.rosters.doc('messages/rost2').set(m({ roster: 'remind', turns: ['a1', 'a2'], fromId: 'p05', to: ['p14'] })));
  await can(db.rosters.doc('messages/rost9').set(m({ roster: 'off', turns: ['a1'], fromId: 'p05', to: ['p14'] })));          // no longer needed
  await cannot(db.member.doc('messages/rost10').set(m({ roster: 'off', turns: ['a1'], fromId: 'p14', to: ['p15'] })));
  await cannot(db.member.doc('messages/rost3').set(m({ roster: 'ask', turns: ['a1'], fromId: 'p14', to: ['p15'] })));        // a member can't ask people to serve
  await can(db.member.doc('messages/rost4').set(m({ roster: 'declined', turns: ['a14'], fromId: 'p14', to: ['p01', 'p05'] })));   // can't make it: to the roster team
  await cannot(db.member.doc('messages/rost4b').set(m({ roster: 'declined', turns: ['a15'], fromId: 'p14', to: ['p01', 'p05'] })));  // about their own turn only
  await cannot(db.member.doc('messages/rost4c').set(m({ roster: 'declined', turns: ['a14', 'a15'], fromId: 'p14', to: ['p01', 'p05'] })));
  await cannot(db.member.doc('messages/rost4d').set(m({ roster: 'covered', turns: ['a14'], fromId: 'p14', to: ['p01', 'p05'] })));     // not a place they took
  await cannot(db.member.doc('messages/rost5').set(m({ roster: 'declined', turns: ['a14'], fromId: 'p14', to: ['p15'] })));      // only to the roster team
  await cannot(db.member.doc('messages/rost6').set(m({ roster: 'declined', turns: [], fromId: 'p14', to: ['p05'] })));          // about a turn
  await cannot(db.rosters.doc('messages/rost7').set(m({ roster: 'ask', turns: 'a1', fromId: 'p05', to: ['p14'] })));
  await cannot(db.rosters.doc('messages/rost8').set(m({ kind: 'staff', roster: 'ask', turns: ['a1'], fromId: 'p05', to: ['p01'] })));   // roster fields only on roster messages
  await can(db.rosters.doc('messages/rost11').set(m({ roster: 'cancelled', turns: ['a1'], fromId: 'p05', to: ['p14'] })));      // the service you were on is cancelled
  await can(db.rosters.doc('messages/rost12').set(m({ roster: 'back', turns: ['a1'], fromId: 'p05', to: ['p14'] })));           // … and it is back on
  await cannot(db.member.doc('messages/rost13').set(m({ roster: 'cancelled', turns: ['a1'], fromId: 'p14', to: ['p15'] })));    // a member can't tell people a service is cancelled
  await cannot(db.rosters.doc('messages/rost14').set(m({ roster: 'cancelled', turns: [], fromId: 'p05', to: ['p14'] })));        // about a turn
  await can(read(db.member, 'messages/rost1')); await cannot(read(db.attendee, 'messages/rost1'));
});
await t('messages: people mark what they opened as read, and change nothing else', async () => {
  await can(db.member.doc('messages/ms1').update({ readBy: firebase.firestore.FieldValue.arrayUnion('p14') }));
  await can(db.member.doc('messages/ms1').update({ deliveredBy: firebase.firestore.FieldValue.arrayUnion('p14') }));
  await cannot(db.member.doc('messages/ms1').update({ deliveredBy: firebase.firestore.FieldValue.arrayUnion('p05') }));
  await cannot(db.member.doc('messages/ms1').update({ readBy: firebase.firestore.FieldValue.arrayUnion('p15') }));
  await cannot(db.member.doc('messages/ms1').update({ readBy: ['p14'] }));   // taking the sender off
  await can(db.admin.doc('messages/ms3').update({ deliveredBy: firebase.firestore.FieldValue.arrayUnion('p01') }));
  await can(db.pastor.doc('messages/ms3').update({ readBy: firebase.firestore.FieldValue.arrayUnion('p02') }));
  await cannot(db.member.doc('messages/ms3').update({ deliveredBy: firebase.firestore.FieldValue.arrayUnion('p14') }));
  await cannot(db.member.doc('messages/ms1').update({ body: 'Changed' }));
  await cannot(db.member.doc('messages/ms1').delete());
  await can(db.member.doc('messages/n8').delete());   // their own
  await can(db.pastor.doc('messages/ms1').delete());
});
await t('messages of a deleted person: an Administrator takes the sender’s name off, and changes nothing else', async () => {
  const GONE = KEEP('Deleted person'), msg = (o) => Object.assign({ kind: 'people', groupId: '', audience: '', title: 'From Zazi Test-Person, and again Zazi Test-Person', body: 'Zazi Test-Person will bring the cake', fromId: 'pdel', fromName: KEEP('Zazi Test-Person'),
    to: ['p14', 'p15'], deliveredBy: [], readBy: ['p15'], createdAt: 'x', updatedAt: 'x' }, o);
  const off = 'From Deleted person, and again Deleted person', bare = { fromName: GONE, title: off };
  await seedMore({ 'people/pdel': { firstName: 'Deleted', lastName: 'person', active: false, category: 'Deleted' }, 'people/pleft': { firstName: 'Zazi', lastName: 'Test-Person', active: false, category: 'Church Partner' },
    'messages/gone1': msg(), 'messages/gone2': msg({ title: 'Sunday' }), 'messages/gone3': msg(), 'messages/here1': msg({ fromId: 'pleft' }), 'messages/none1': msg({ fromId: 'pnobody' }), 'messages/mine1': msg({ fromId: 'p01', fromName: 'A p01', title: '' }) });
  await can(read(db.admin, 'messages/gone1').then(s => { if (s.data().fromName !== 'Zazi Test-Person') throw new Error('the made-up message was saved under another name: ' + s.data().fromName); }));   // the name in the title is the sender's (KEEP), or this proves nothing
  // Nobody but an Administrator: not a Pastor, not a member it went to, not a stranger
  for (const who of ['pastor', 'rosters', 'kids', 'member', 'attendee']) await cannot(db[who].doc('messages/gone1').update(bare));
  await cannot(stranger.doc('messages/gone1').update(bare));
  // Only of someone whose own record says it was deleted: not someone in the church or who left, not where there is no record, not the Administrator's own
  await cannot(db.admin.doc('messages/here1').update(bare)); await cannot(db.admin.doc('messages/none1').update(bare)); await cannot(db.admin.doc('messages/mine1').update({ fromName: GONE }));
  // Only these words, and the title only as it was with the name replaced
  for (const x of [{ fromName: KEEP('') }, { fromName: KEEP('A p01') }, { fromName: KEEP('Deleted Person') }]) await cannot(db.admin.doc('messages/gone1').update(Object.assign({}, bare, x)));
  for (const title of ['', 'Something else', 'From Deleted person', off + '!', 'From Zazi Test-Person, and again Deleted person']) await cannot(db.admin.doc('messages/gone1').update({ fromName: GONE, title }));
  await cannot(db.admin.doc('messages/gone1').update({ fromName: GONE }));                                  // the name left in the title
  await cannot(db.admin.doc('messages/gone2').update({ fromName: GONE, title: 'Monday' })); await cannot(db.admin.doc('messages/gone2').update({ title: 'Monday' }));
  // Nothing else goes with it
  for (const x of [{ body: 'Deleted person will bring the cake' }, { fromId: 'p01' }, { to: ['p14'] }, { audience: 'x' }, { kind: 'office' }, { readBy: [] }, { deliveredBy: ['p01'] }, { createdAt: 'y' }, { updatedAt: 'y' }, { showFrom: 1 }, { aboutId: 'x' }])
    await cannot(db.admin.doc('messages/gone1').update(Object.assign({}, bare, x)));
  await cannot(db.admin.doc('messages/gone1').update({ body: 'x' }));
  // What the app sends; and once more (the deletion run again) changes nothing
  await can(db.admin.doc('messages/gone1').update(bare)); await can(db.admin.doc('messages/gone1').update(bare)); await can(db.admin.doc('messages/gone2').update({ fromName: GONE, title: 'Sunday' }));
  await cannot(db.admin.doc('messages/gone1').update({ fromName: KEEP('Zazi Test-Person') })); await cannot(db.admin.doc('messages/gone1').update({ title: 'Something else' }));   // no way back, no other title
  await can(db.member.doc('messages/gone1').update({ readBy: firebase.firestore.FieldValue.arrayUnion('p14') }));   // read as before
  await cannot(db.admin.doc('messages/new1').set(msg({ fromId: 'p01', fromName: GONE })));                 // and nobody sends under that name
});
await t('message groups: Administrators and Pastors set them up; members see their own', async () => {
  await can(read(db.member, 'msgGroups/mg1')); await cannot(read(db.member, 'msgGroups/mg2'));
  await can(list(db.member.collection('msgGroups').where('memberIds', 'array-contains', 'p14'))); await cannot(list(db.member.collection('msgGroups')));
  await cannot(db.member.doc('msgGroups/mg1').update({ memberIds: ['p14', 'p15', 'p20'] }));
  await can(db.pastor.doc('msgGroups/mg3').set({ name: 'New', leaderIds: [], memberIds: [] })); await can(db.admin.doc('msgGroups/mg3').delete());
});
console.log('Administrator-managed groups');
await t('custom groups: church-visible groups and a member-only group', async () => {
  await can(read(db.member, 'customGroups/cg-private')); await cannot(read(standardMember, 'customGroups/cg-private'));
  await can(read(standardMember, 'customGroups/cg-church')); await can(list(db.admin.collection('customGroups')));
  await can(list(db.member.collection('customGroups').where('visibility', '==', 'church')));
  await can(list(db.member.collection('customGroups').where('memberIds', 'array-contains', 'p14')));
  await cannot(list(db.member.collection('customGroups')));
  const group = { name: 'New group', description: 'Made-up group', memberIds: ['p14'], visibility: 'members', createdAt: '2026-11-13 10:00', updatedAt: '2026-11-13 10:00' };
  await can(db.admin.doc('customGroups/cg-new').set(group)); await can(db.admin.doc('customGroups/cg-new').update({ visibility: 'church', updatedAt: '2026-11-13 10:01' }));
  await cannot(db.member.doc('customGroups/cg-new').set(group)); await cannot(db.pastor.doc('customGroups/cg-new').delete());
  await cannot(db.admin.doc('customGroups/cg-bad-time').set(Object.assign({}, group, { updatedAt: 1 })));
  await cannot(db.admin.doc('customGroups/cg-bad').set(Object.assign({}, group, { contactDetails: 'private' })));
});
console.log('Leadership groups, the Archive and the Library');
// For these: Andile (a Pastor, p03) is the Senior Pastor, and Sipho (Roster coordinator, p05) is a librarian
await env.withSecurityRulesDisabled(async ctx => { await ctx.firestore().doc('settings/church').set({ seniorPastorId: 'p03', librarianIds: ['p05'] }, { merge: true }); });
const rector = env.authenticatedContext('uid-rector', { email: 'andile@example.com', email_verified: true }).firestore();
await t('brochures: the Rector (Senior Pastor) may read the church’s brochure wording to print it, but not change it; other Pastors may not', async () => {
  await env.withSecurityRulesDisabled(async ctx => { await ctx.firestore().doc('brochures/church').set({ design: {}, members: {} }); });
  await can(read(rector, 'brochures/church')); await cannot(read(db.pastor, 'brochures/church'));
  await cannot(rector.doc('brochures/church').set({ design: { accent: '#000000' } })); await cannot(rector.doc('brochures/other').get());
});
await t('leadership groups: an open one is read by everyone signed in, any other by its members, Administrators and Pastors', async () => {
  await only('leaderBodies/lb2', roles); await cannot(read(stranger, 'leaderBodies/lb2')); await cannot(read(nobody, 'leaderBodies/lb2'));
  await only('leaderBodies/lb1', ['admin', 'pastor', 'member']);
  await can(list(db.member.collection('leaderBodies').where('open', '==', true)));
  await can(list(db.member.collection('leaderBodies').where('memberIds', 'array-contains', 'p14')));
  await cannot(list(db.member.collection('leaderBodies'))); await cannot(list(db.rosters.collection('leaderBodies').where('memberIds', 'array-contains', 'p14')));
  await can(list(db.admin.collection('leaderBodies'))); await can(list(db.pastor.collection('leaderBodies')));
});
await t('leadership groups: only Administrators and Pastors set them up', async () => {
  const g = { name: 'Elders', open: true, memberIds: [], names: {}, seats: {}, past: [] };
  await can(db.pastor.doc('leaderBodies/lb3').set(g)); await can(db.admin.doc('leaderBodies/lb3').update({ open: false, memberIds: ['p15'] }));
  await cannot(db.member.doc('leaderBodies/lb1').update({ memberIds: ['p14', 'p15'] })); await cannot(db.member.doc('leaderBodies/lb1').update({ open: true }));
  await cannot(db.rosters.doc('leaderBodies/lb4').set(g)); await cannot(db.member.doc('leaderBodies/lb2').delete());
  await cannot(db.admin.doc('leaderBodies/lb4').set({ name: '', open: true, memberIds: [] })); await cannot(db.admin.doc('leaderBodies/lb4').set({ name: 'X', memberIds: [] }));
  await can(db.admin.doc('leaderBodies/lb3').delete());
});
await t('archive: only Administrators and Council members read records', async () => {
  for (const id of ['ar1', 'ar2', 'ar3', 'ar4', 'ar5']) await can(read(db.admin, 'archive/' + id));
  await can(list(db.admin.collection('archive')));
  await cannot(read(rector, 'archive/ar4'));                           // Senior Pastor status alone is not Council membership
  await cannot(read(db.rosters, 'archive/ar2'));                       // Librarian status and shownTo do not grant archive access
  await cannot(read(standardMember, 'archive/ar4'));
  await cannot(list(standardMember.collection('archive').where('access', '==', 'all')));
  await cannot(read(standardMember, 'archive/ar1/parts/0'));
  await cannot(read(stranger, 'archive/ar4')); await cannot(read(nobody, 'archive/ar4'));
});
await t('archive: Council members remain limited by each record’s access', async () => {
  await only('archive/ar4', ['admin', 'member']);                      // public to the Council, not every signed-in member
  await only('archive/ar3', ['admin']);                                // the office is not enough without Council membership
  await only('archive/ar1', ['admin', 'member']);                      // the Council's minutes
  await only('archive/ar2', ['admin']);                                // shownTo does not bypass the Council gate
  await only('archive/ar5', ['admin']);                                // nor does being the person in the record
});
await t('archive: Council members can ask only for records allowed by their access', async () => {
  const m = db.member.collection('archive');
  await can(list(m.where('access', '==', 'all'))); await can(list(m.where('bodyId', '==', 'lb1')));
  await cannot(list(m)); await cannot(list(m.where('access', '==', 'office'))); await cannot(list(m.where('access', '==', 'private')));
  await cannot(list(m.where('bodyId', '==', 'lb2'))); await cannot(list(m.where('shownTo', '==', 'p05'))); await cannot(list(m.where('aboutId', '==', 'p14')));
  await cannot(list(db.pastor.collection('archive').where('access', '==', 'office'))); await cannot(list(db.pastor.collection('archive')));
  await cannot(list(db.rosters.collection('archive').where('shownTo', '==', 'p05'))); await cannot(list(db.rosters.collection('archive').where('access', '==', 'office')));
});
await t('archive: a record’s file follows the record', async () => {
  await can(read(db.member, 'archive/ar1/parts/0')); await cannot(read(db.member, 'archive/ar2/parts/0'));
  await cannot(read(db.rosters, 'archive/ar2/parts/0')); await cannot(read(db.rosters, 'archive/ar1/parts/0'));
  await cannot(read(db.pastor, 'archive/ar1/parts/0')); await cannot(read(db.pastor, 'archive/ar2/parts/0'));
  await can(read(db.admin, 'archive/ar2/parts/0')); await cannot(read(rector, 'archive/ar1/parts/0'));
  await cannot(read(db.member, 'archive/nothere/parts/0')); await cannot(read(stranger, 'archive/ar1/parts/0'));
});
await t('archive: inline preview content is only for Administrators and Council members', async () => {
  await can(read(db.admin, 'archivePreviews/ar2/parts/0'));
  await can(read(db.member, 'archivePreviews/ar1/parts/0'));              // Tim is a Council member
  await can(read(db.member, 'archivePreviews/ar4/parts/0'));               // Council can preview any record they may see
  await cannot(read(db.rosters, 'archivePreviews/ar2/parts/0'));          // even though Sipho may download his contract
  await cannot(read(standardMember, 'archivePreviews/ar4/parts/0'));
  await cannot(read(rector, 'archivePreviews/ar1/parts/0'));              // Senior Pastor is not an Administrator or Council member
  await can(db.member.doc('archivePreviews/ar1/parts/0').set({ data: 'AAAA' }));            // an exact copy of the record's own file
  await cannot(db.member.doc('archivePreviews/ar1/parts/0').set({ data: 'different' }));   // … never anything else
  await cannot(db.member.doc('archivePreviews/ar2/parts/0').set({ data: 'BBBB' }));        // nor for a record they may not see
  await cannot(db.member.doc('archivePreviews/ar1/parts/0').set({ data: 'AAAA', extra: true }));
  await can(db.member.doc('archive/council-new/parts/0').set({ data: 'QUJD' }));          // a new file is saved before its record …
  await can(db.member.doc('archivePreviews/council-new/parts/0').set({ data: 'QUJD' }));  // … then its preview copy
  await can(db.member.doc('archivePreviews/council-new/parts/0').delete()); await can(db.member.doc('archive/council-new/parts/0').delete());
  await cannot(db.member.doc('archivePreviews/ar2/parts/0').delete());                     // not a preview of a record they may not see
  await cannot(db.rosters.doc('archivePreviews/ar2/parts/0').set({ data: 'BBBB' }));
  await cannot(standardMember.doc('archivePreviews/ar4/parts/0').set({ data: 'BBBB' }));
  await cannot(db.admin.doc('archivePreviewMembers/p15').set({ personId: 'p15', bodyId: 'lb1' }));   // Clare isn't on the Council
  await cannot(db.admin.doc('archivePreviewMembers/p15').set({ personId: 'p15', bodyId: 'lb2' }));   // the Wardens aren't a Council
  await cannot(db.admin.doc('archivePreviewMembers/p15').set({ personId: 'p15' }));
  await cannot(db.pastor.doc('archivePreviewMembers/p02').set({ personId: 'p02', bodyId: 'lb1' }));  // a Pastor can't add themself …
  await can(db.admin.doc('archivePreviewMembers/p14').set({ personId: 'p14', bodyId: 'lb1' }));      // … only real Council members are listed
  await cannot(db.member.doc('archivePreviewMembers/p15').set({ personId: 'p15', bodyId: 'lb1' }));
});
await t('archive: only Administrators and Council members add, change and delete records', async () => {
  const r = o => Object.assign({ title: 'New', cat: 'other', date: '2026-11-10', note: '', access: 'office', bodyId: '', aboutId: '', aboutName: '', shownTo: '', link: 'https://example.org/x', by: 'x' }, o);
  await can(db.admin.doc('archive/n1').set(r({}))); await can(db.member.doc('archive/n2').set(r({ access: 'body', bodyId: 'lb1' })));
  await can(db.member.doc('archive/n5').set(r({ access: 'all' }))); await can(db.member.doc('archive/n5').delete());
  // a record shown on the membership form: Council members can't delete it or change its file (Administrators can)
  await can(db.admin.doc('archive/n6').set(r({ access: 'all', displayOnApplication: true }))); await can(db.admin.doc('archive/n6/parts/0').set({ data: 'AAAA' }));
  await cannot(db.member.doc('archive/n6').delete()); await cannot(db.member.doc('archive/n6/parts/0').delete()); await cannot(db.member.doc('archive/n6/parts/0').set({ data: 'BBBB' }));
  await can(db.admin.doc('archive/n6/parts/0').delete()); await can(db.admin.doc('archive/n6').delete());
  await can(db.admin.doc('archive/n3').set(r({ access: 'private', aboutId: 'p05', shownTo: 'p05' })));
  await cannot(db.pastor.doc('archive/n4').set(r({}))); await cannot(db.rosters.doc('archive/n4').set(r({})));
  await can(db.member.doc('archive/ar1').update({ title: 'Updated by Council' })); await cannot(db.rosters.doc('archive/ar2').update({ access: 'all' }));
  // A Council member can't change, delete or open up a record they may not see (e.g. a private staff contract)
  await cannot(db.member.doc('archive/ar2').update({ access: 'all', shownTo: '', aboutId: '' })); await cannot(db.member.doc('archive/ar2').delete());
  await cannot(db.member.doc('archive/ar2/parts/0').set({ data: 'XXXX' })); await cannot(db.member.doc('archive/ar2/parts/0').delete());
  await cannot(db.member.doc('archive/ar4').update({ access: 'private' }));                 // … nor hide one from themself
  await cannot(db.member.doc('archive/n6').set(r({ access: 'private' })));
  await cannot(db.admin.doc('archive/n4').set(r({ access: 'body' })));                       // a leadership group's record must name the group
  await cannot(db.admin.doc('archive/n4').set(r({ access: 'office', bodyId: 'lb1' })));      // … and no other record may
  await cannot(db.admin.doc('archive/n4').set(r({ access: 'anyone' }))); await cannot(db.admin.doc('archive/n4').set(r({ title: '' })));
  await cannot(db.admin.doc('archive/n4').set(r({ aboutId: 'p05', shownTo: 'p14' })));       // shown only to the person it is about
  await can(db.admin.doc('archive/n1/parts/0').set({ data: 'QUJD' })); await can(db.member.doc('archive/n2/parts/1').set({ data: 'REVG' }));
  await cannot(db.admin.doc('archive/n1/parts/2').set({ data: 'QUJD', more: 1 })); await cannot(db.admin.doc('archive/n1/parts/2').set({ data: 'A'.repeat(950001) }));
  await cannot(db.pastor.doc('archive/n1/parts/2').set({ data: 'QUJD' })); await cannot(db.rosters.doc('archive/ar1/parts/0').set({ data: 'QUJD' }));
  await cannot(db.pastor.doc('archive/ar3').delete()); await cannot(db.rosters.doc('archive/ar4').delete());
  await can(db.admin.doc('archive/n1/parts/0').delete()); await can(db.member.doc('archive/n2/parts/1').delete());
  for (const id of ['n1', 'n3']) await can(db.admin.doc('archive/' + id).delete());
  await can(db.member.doc('archive/n2').delete());
  await can(db.admin.doc('archive/n6').set(r({ displayOnApplication: true })));
  await cannot(db.member.doc('archive/n1').update({ displayOnApplication: true }));
  await cannot(db.member.doc('archive/ar6').update({ displayOnApplication: false }));
  await can(db.admin.doc('archive/ar6').update({ displayOnApplication: false }));
});
await t('membership application documents: all signed-in applicants can read only the published copy and its active file version', async () => {
  await can(read(db.member, 'applicationDocuments/pub1')); await can(list(db.member.collection('applicationDocuments')));
  await can(read(db.member, 'applicationDocuments/pub1/files/v1/parts/0'));
  await cannot(read(db.member, 'applicationDocuments/pub1/files/v2/parts/0'));
  await cannot(read(stranger, 'applicationDocuments/pub1'));
  await cannot(read(db.member, 'archive/ar2'));
  const publicDoc = { title: 'Statement of faith', date: '2026-01-01', link: 'https://example.org/faith', fileName: 'faith.pdf', fileType: 'application/pdf', parts: 1, fileVersion: 'v3' };
  await cannot(db.member.doc('applicationDocuments/new').set(publicDoc));
  await cannot(db.admin.doc('applicationDocuments/bad').set(Object.assign({}, publicDoc, { note: 'private archive note' })));
  await can(db.admin.doc('applicationDocuments/pub1').update({ fileVersion: 'v2' }));
  await can(read(db.member, 'applicationDocuments/pub1/files/v2/parts/0'));
  await cannot(read(db.member, 'applicationDocuments/pub1/files/v1/parts/0'));
  await can(db.admin.doc('applicationDocuments/pub1').delete());
  await cannot(read(db.member, 'applicationDocuments/pub1/files/v2/parts/0'));
});
await t('library: everyone signed in sees the books; only librarians (Administrators and the people named) change them', async () => {
  await only('books/b1', roles); await can(list(db.member.collection('books'))); await cannot(read(stranger, 'books/b1')); await cannot(read(nobody, 'books/b1'));
  await can(db.admin.doc('books/b2').set({ title: 'Mere Christianity', copies: 1, out: 0 })); await can(db.rosters.doc('books/b2').update({ copies: 2 }));
  await can(db.admin.doc('books/b2').delete());
  await can(db.rosters.doc('books/b3').set({ title: 'Purge test', copies: 1, out: 0 })); await can(db.rosters.doc('books/b3').delete());
  await cannot(db.member.doc('books/b3').set({ title: 'Mine', copies: 1, out: 0 })); await cannot(db.member.doc('books/b1').update({ out: 0 })); await cannot(db.pastor.doc('books/b1').update({ out: 0 }));
  await cannot(db.admin.doc('books/b3').set({ title: '', copies: 1 })); await cannot(db.kids.doc('books/b2').delete());
  await can(db.rosters.doc('books/b2').delete());
});
await t('library: who borrowed what is seen by the librarians and the borrower only', async () => {
  await can(read(db.member, 'loans/l14')); await cannot(read(db.member, 'loans/l15'));
  await can(list(db.member.collection('loans').where('personId', '==', 'p14'))); await cannot(list(db.member.collection('loans'))); await cannot(list(db.member.collection('loans').where('personId', '==', 'p15')));
  await cannot(read(db.pastor, 'loans/l14')); await cannot(read(db.kids, 'loans/l15')); await cannot(list(db.pastor.collection('loans')));
  await can(list(db.admin.collection('loans'))); await can(list(db.rosters.collection('loans'))); await can(read(db.rosters, 'loans/l15'));
  const l = { bookId: 'b1', title: 'Knowing God', personId: 'p14', name: 'Tim Jacobs', mobile: '082 000 1518', visitor: false, out: '2026-11-10', due: '2026-12-01', back: '', note: '' };
  await can(db.rosters.doc('loans/l20').set(l)); await can(db.admin.doc('loans/l20').update({ back: '2026-11-12' }));
  await cannot(db.member.doc('loans/l21').set(l)); await cannot(db.member.doc('loans/l14').update({ back: '2026-11-12' })); await cannot(db.member.doc('loans/l14').delete());
  await cannot(db.admin.doc('loans/l21').set({ title: 'No book or person' }));
  await can(db.admin.doc('loans/l20').delete()); await can(db.rosters.doc('loans/l21').set(l)); await can(db.rosters.doc('loans/l21').delete());
});
await t('library: members reserve one copy atomically; librarians approve or reject the request', async () => {
  await env.withSecurityRulesDisabled(async ctx => {
    await ctx.firestore().doc('books/claim1').set({ title: 'Checkout claim', copies: 1, out: 0 });
    await ctx.firestore().doc('books/claim2').set({ title: 'Checkout rejection', copies: 1, out: 0 });
  });
  const pending = { bookId: 'claim1', title: 'Checkout claim', personId: 'p14', name: 'Tim Jacobs', mobile: '082 000 1518',
    visitor: false, out: '2026-11-10', due: '2026-12-01', back: '', note: '', status: 'pending', requestedAt: '2026-11-10T12:00:00.000Z' };
  await can(db.member.runTransaction(async tx => {
    const ref = db.member.doc('books/claim1'), snap = await tx.get(ref);
    tx.set(db.member.doc('loans/claim1'), pending);
    tx.update(ref, { out: snap.data().out + 1, lastClaimId: 'claim1' });
  }));
  await can(read(db.member, 'loans/claim1')); await can(read(db.rosters, 'loans/claim1')); await cannot(read(standardMember, 'loans/claim1'));
  await cannot(db.member.doc('loans/claim2').set(Object.assign({}, pending, { bookId: 'claim1' })));
  await cannot(db.member.runTransaction(async tx => {   // a note of a sensible size
    const ref = db.member.doc('books/claim2'), snap = await tx.get(ref);
    tx.set(db.member.doc('loans/claimN'), Object.assign({}, pending, { bookId: 'claim2', note: 'x'.repeat(400) }));
    tx.update(ref, { out: snap.data().out + 1, lastClaimId: 'claimN' });
  }));
  await cannot(db.member.runTransaction(async tx => {
    const ref = db.member.doc('books/claim1'), snap = await tx.get(ref);
    tx.set(db.member.doc('loans/claim2'), Object.assign({}, pending, { bookId: 'claim1' }));
    tx.update(ref, { out: snap.data().out + 1, lastClaimId: 'claim2' });
  }));
  await can(db.rosters.doc('loans/claim1').update({ status: 'approved', verifiedAt: '2026-11-10T12:10:00.000Z', verifiedBy: 'p05' }));
  await cannot(db.member.doc('loans/claim1').update({ status: 'approved' }));
  const rejected = Object.assign({}, pending, { bookId: 'claim2', title: 'Checkout rejection' });
  await can(db.member.runTransaction(async tx => {
    const ref = db.member.doc('books/claim2'), snap = await tx.get(ref);
    tx.set(db.member.doc('loans/claim3'), rejected);
    tx.update(ref, { out: snap.data().out + 1, lastClaimId: 'claim3' });
  }));
  await can(db.rosters.runTransaction(async tx => {
    const loanRef = db.rosters.doc('loans/claim3'), bookRef = db.rosters.doc('books/claim2');
    const book = await tx.get(bookRef);
    tx.update(loanRef, { status: 'rejected', verifiedAt: '2026-11-10T12:20:00.000Z', verifiedBy: 'p05', back: '2026-11-10', mobile: '' });
    tx.update(bookRef, { out: book.data().out - 1 });
  }));
  await can(read(db.member, 'loans/claim3'));
  await can(db.rosters.doc('libraryDuplicateIgnores/cv-b::cv-f').set({ pair: 'cv-b::cv-f' }));
  await can(read(db.rosters, 'libraryDuplicateIgnores/cv-b::cv-f'));
  await cannot(read(db.member, 'libraryDuplicateIgnores/cv-b::cv-f'));
  await cannot(db.member.doc('libraryDuplicateIgnores/cv-b::cv-f').set({ pair: 'cv-b::cv-f' }));
  const finalBook = await db.rosters.doc('books/claim2').get();
  if (finalBook.data().out !== 0) throw new Error('Rejected checkout did not release its reserved copy.');
});
await t('library: every new loan has a mobile number; a visitor not on the church’s list has a name and no personId', async () => {
  const base = { bookId: 'b1', title: 'Knowing God', out: '2026-11-10', due: '2026-12-01', back: '', note: '' };
  await cannot(db.admin.doc('loans/l30').set(Object.assign({}, base, { personId: 'p14', name: 'Tim Jacobs' })));
  await cannot(db.admin.doc('loans/l30').set(Object.assign({}, base, { personId: 'p14', name: 'Tim Jacobs', mobile: '123' })));
  await can(db.rosters.doc('loans/l31').set(Object.assign({}, base, { personId: '', name: 'Jane Visitor', mobile: '072 555 0101', visitor: true })));
  await cannot(db.rosters.doc('loans/l32').set(Object.assign({}, base, { personId: '', name: '', mobile: '072 555 0101', visitor: true })));
  await cannot(db.rosters.doc('loans/l32').set(Object.assign({}, base, { personId: '', name: 'No visitor mark', mobile: '072 555 0101' })));
  await can(db.rosters.doc('loans/l31').update({ back: '2026-11-20', mobile: '' }));   // the number is cleared when it comes back
  await cannot(read(db.member, 'loans/l31')); await can(db.rosters.doc('loans/l31').delete());
});
await t('library: covers and the policy are read by everyone signed in; librarians (and the Senior Pastor, for the policy) write them', async () => {
  const pic = { data: 'data:image/jpeg;base64,AAAA', updatedAt: '2026-11-11 10:00' };
  await can(db.rosters.doc('covers/b1').set(pic)); await can(read(db.member, 'covers/b1')); await cannot(read(stranger, 'covers/b1'));
  await cannot(db.member.doc('covers/b1').set(pic)); await cannot(rector.doc('covers/b1').set(pic));
  await cannot(db.admin.doc('covers/b1').set(Object.assign({ extra: 1 }, pic))); await cannot(db.admin.doc('covers/b1').set({ data: 'x'.repeat(200001) }));
  const pol = { text: 'Books are lent for three weeks.', updatedAt: '2026-11-11 10:00', by: 'Sipho' };
  await can(db.rosters.doc('libraryPolicy/policy').set(pol)); await can(rector.doc('libraryPolicy/policy').update({ text: 'Three weeks, then please renew.' }));
  await can(read(db.member, 'libraryPolicy/policy')); await cannot(read(stranger, 'libraryPolicy/policy'));
  await cannot(db.member.doc('libraryPolicy/policy').set(pol)); await cannot(db.pastor.doc('libraryPolicy/policy').set(pol));
  await cannot(db.admin.doc('libraryPolicy/other').set(pol)); await cannot(db.admin.doc('libraryPolicy/policy').set(Object.assign({ secret: 1 }, pol)));
  await can(db.admin.doc('libraryPolicy/policy').set(Object.assign({ name: 'Policy.pdf', type: 'application/pdf', data: 'JVBERi0x' }, pol)));
  await can(db.rosters.doc('covers/b1').delete());
});
await t('library: the Library checks note (libraryChecks/summary) is one small record that only librarians read and write', async () => {
  const note = { checkedAt: '2026-12-03T08:00:00.000Z', duplicateCount: 3, authorCount: 2, duplicates: ['Mere Christianity - Mere christianity'], authors: ['C.S. Lewis - CS Lewis - C S Lewis'], updatedAt: '2026-12-03 08:00' };
  await can(db.rosters.doc('libraryChecks/summary').set(note)); await can(read(db.rosters, 'libraryChecks/summary'));
  await can(list(db.rosters.collection('libraryChecks')));
  await can(db.admin.doc('libraryChecks/summary').set(Object.assign({}, note, { duplicateCount: 0, duplicates: [] }))); await can(read(db.admin, 'libraryChecks/summary'));
  // nobody else reads or writes it
  await cannot(read(db.member, 'libraryChecks/summary')); await cannot(read(db.pastor, 'libraryChecks/summary')); await cannot(read(rector, 'libraryChecks/summary'));
  await cannot(read(stranger, 'libraryChecks/summary')); await cannot(list(db.member.collection('libraryChecks')));
  await cannot(db.member.doc('libraryChecks/summary').set(note)); await cannot(db.pastor.doc('libraryChecks/summary').set(note)); await cannot(rector.doc('libraryChecks/summary').set(note));
  await cannot(db.member.doc('libraryChecks/summary').delete());
  // only the one record, with only its own fields, and kept small
  await cannot(db.rosters.doc('libraryChecks/other').set(note));
  await cannot(db.rosters.doc('libraryChecks/summary').set(Object.assign({ extra: 1 }, note)));
  await cannot(db.rosters.doc('libraryChecks/summary').set({ checkedAt: note.checkedAt, duplicateCount: 1, authorCount: 0, duplicates: [] }));   // authors missing
  await cannot(db.rosters.doc('libraryChecks/summary').set(Object.assign({}, note, { duplicates: Array(11).fill('A - B') })));
  await cannot(db.rosters.doc('libraryChecks/summary').set(Object.assign({}, note, { authors: ['x'.repeat(401)] })));
  await cannot(db.rosters.doc('libraryChecks/summary').set(Object.assign({}, note, { duplicates: ['ok', 'ok', 'ok', 'ok', 'ok', 'ok', 'ok', 'ok', 'ok', 5] })));
  await cannot(db.rosters.doc('libraryChecks/summary').set(Object.assign({}, note, { duplicates: [{ titles: ['A', 'B'] }] })));
  await cannot(db.rosters.doc('libraryChecks/summary').set(Object.assign({}, note, { duplicateCount: -1 })));
  await cannot(db.rosters.doc('libraryChecks/summary').set(Object.assign({}, note, { authorCount: 1000 })));
  await cannot(db.rosters.doc('libraryChecks/summary').set(Object.assign({}, note, { authorCount: 1.5 })));
  await cannot(db.rosters.doc('libraryChecks/summary').set(Object.assign({}, note, { checkedAt: 'soon' })));
  await can(db.rosters.doc('libraryChecks/summary').delete());
});
await t('library: the Senior Pastor may choose any number of librarians, record the review date, and change nothing else in settings', async () => {
  // (Andile also has the "settings" tick, which allows every change: take it away for this test)
  const roleOf = async can => env.withSecurityRulesDisabled(async ctx => { await ctx.firestore().doc('roles/andile@example.com').update({ can }); });
  await roleOf([]);
  const reviewed = new Date().toISOString();
  await can(rector.doc('settings/church').update({ librarianIds: ['p05', 'p14', 'p15', 'p40'], librarianReviewedAt: reviewed }));
  await can(db.member.doc('books/b1').update({ title: 'Updated by a third librarian' }));
  await can(read(db.member, 'loans/l15'));
  await can(db.member.doc('covers/b2').set({ data: 'data:image/jpeg;base64,AAAA', updatedAt: reviewed }));
  await cannot(rector.doc('settings/church').update({ librarianIds: ['p05'], name: 'Another church' }));
  await cannot(db.pastor.doc('settings/church').update({ librarianIds: ['p02'] }));
  await cannot(db.member.doc('settings/church').update({ librarianIds: ['p14'] }));
  await can(db.admin.doc('settings/church').update({ librarianIds: ['p05'] }));
  await can(db.admin.doc('settings/church').update({ librarianReviewedAt: new Date().toISOString() }));
  await can(rector.doc('settings/church').update({ librarianIds: ['p05'], librarianReviewedAt: new Date().toISOString() }));
  await roleOf(['settings', 'access', 'people', 'idnumbers', 'leave', 'rosters', 'privacy', 'import', 'words']);
});
await t('… and a librarian or Senior Pastor is only one while the settings say so', async () => {
  await env.withSecurityRulesDisabled(async ctx => { await ctx.firestore().doc('settings/church').update({ seniorPastorId: firebase.firestore.FieldValue.delete(), librarianIds: firebase.firestore.FieldValue.delete() }); });
  await cannot(read(rector, 'archive/ar5')); await cannot(list(rector.collection('archive'))); await cannot(read(rector, 'archive/ar3'));
  await cannot(db.rosters.doc('books/b9').set({ title: 'X', copies: 1 })); await cannot(list(db.rosters.collection('loans')));
});

console.log('Translations');
const checker = env.authenticatedContext('uid-nomvula', { email: 'nomvula@example.com', email_verified: true }).firestore();
await t('everyone signed in reads the approved wording; only checkers of that language and Administrators change it', async () => {
  for (const r of roles) await can(read(db[r], 'words/zu'));
  await cannot(read(stranger, 'words/zu'));
  const w = { words: { Home: 'Ekhaya lami' }, updatedAt: 'x', by: 'Nomvula' };
  await can(checker.doc('words/zu').set(w));
  await cannot(checker.doc('words/af').set(w));                                     // not her language
  await cannot(db.member.doc('words/zu').set(w)); await cannot(db.pastor.doc('words/zu').set(w));
  await can(db.admin.doc('words/af').set(w));
  await cannot(checker.doc('words/zu').set(Object.assign({}, w, { extra: 1 })));    // only the listed fields
  await cannot(checker.doc('words/zu').set({ words: 'not a list', updatedAt: 'x' }));
  await can(db.admin.doc('words/af').delete());
});
await t('anyone signed in suggests wording as themselves; checkers see and answer only their language', async () => {
  const idea = { lang: 'zu', en: 'Save', text: 'Gcina', note: 'shorter', personId: 'p14', name: 'Tim', status: 'waiting', createdAt: 'x' };
  await can(db.member.doc('wordIdeas/w14').set(idea));
  await cannot(db.member.doc('wordIdeas/w17').set(Object.assign({}, idea, { personId: 'p15' })));    // not for someone else
  await cannot(db.member.doc('wordIdeas/w18').set(Object.assign({}, idea, { status: 'used' })));     // can't approve their own
  await cannot(db.member.doc('wordIdeas/w19').set(Object.assign({}, idea, { reply: 'x' })));          // only the listed fields
  await cannot(db.member.doc('wordIdeas/w20').set(Object.assign({}, idea, { text: 'x'.repeat(3001) })));
  await cannot(stranger.doc('wordIdeas/w21').set(idea));
  await can(list(db.member.collection('wordIdeas').where('personId', '==', 'p14')));
  await cannot(list(db.member.collection('wordIdeas'))); await cannot(read(db.member, 'wordIdeas/w15'));
  await can(list(checker.collection('wordIdeas').where('lang', '==', 'zu'))); await can(read(checker, 'wordIdeas/w15'));
  await cannot(read(checker, 'wordIdeas/w16')); await cannot(list(checker.collection('wordIdeas').where('lang', '==', 'af')));
  await cannot(read(db.pastor, 'wordIdeas/w15')); await can(list(db.admin.collection('wordIdeas')));
  await can(checker.doc('wordIdeas/w15').update({ status: 'used', reviewedBy: 'Nomvula', reviewedAt: 'x' }));
  await cannot(checker.doc('wordIdeas/w16').update({ status: 'declined' }));
  await cannot(checker.doc('wordIdeas/w14').update({ status: 'used', text: 'Changed' }));             // can't change what was suggested
  await cannot(db.member.doc('wordIdeas/w14').update({ status: 'used' }));
  await can(db.admin.doc('wordIdeas/w16').update({ status: 'declined', reply: 'Thank you', reviewedBy: 'Linda', reviewedAt: 'x' }));
  await can(db.member.doc('wordIdeas/w14').delete());                                                // takes it back
  await cannot(db.member.doc('wordIdeas/w15').delete());
});

console.log('What Pastors can do');
const andile = env.authenticatedContext('uid-andile', { email: 'andile@example.com', email_verified: true }).firestore();
await t('a Pastor without ticks can’t do Administrator things', async () => {
  await cannot(db.pastor.doc('settings/church').update({ churchName: 'x' }));
  await cannot(read(db.pastor, 'idNumbers/p15')); await cannot(read(db.pastor, 'dsr/d1')); await cannot(read(db.pastor, 'audit/a1'));
  await cannot(db.pastor.doc('leaveRequests/L1').update({ status: 'Declined' })); await cannot(db.pastor.doc('teams/t9').set({ name: 'x' }));
  await cannot(db.pastor.doc('people/p40').delete()); await cannot(read(db.pastor, 'elvantoSync/L1'));
});
await t('a Pastor with every tick can do what an Administrator does', async () => {
  await can(andile.doc('settings/church').update({ churchName: 'Renamed' }));
  await can(read(andile, 'idNumbers/p15')); await can(andile.doc('idNumbers/p15').set({ value: '8001015009088' }));
  await can(read(andile, 'dsr/d1')); await can(read(andile, 'audit/a1')); await can(read(andile, 'emailPrompts/p15_birthday_2026-11-05'));
  await cannot(andile.doc('leaveRequests/L1').update({ status: 'Declined' })); await cannot(andile.doc('leave/config').update({ note: 'x' }));   // leave: only the Rector's tick counts
  await env.withSecurityRulesDisabled(c => c.firestore().doc('settings/church').update({ seniorPastorId: 'p03' }));
  await can(andile.doc('leaveRequests/L1').update({ status: 'Declined' })); await can(andile.doc('leave/config').update({ note: 'x' }));      // as the Rector, with the tick
  await env.withSecurityRulesDisabled(c => c.firestore().doc('settings/church').update({ seniorPastorId: firebase.firestore.FieldValue.delete() }));
  await can(andile.doc('teams/t9').set({ name: 'Sound' })); await can(read(andile, 'serveOffers/o15'));
  await can(read(andile, 'detailChanges/d15')); await can(read(andile, 'elvantoSync/L1')); await can(read(andile, 'wordIdeas/w16'));
});
await t('only an Administrator deletes a person for good, or marks their record as deleted, Import’s removal too; Undo of someone just added stays', async () => {
  const ago = h => firebase.firestore.Timestamp.fromMillis(Date.now() - h * 3600000), P = { firstName: 'Made', lastName: 'Up', familyRole: 'adult', category: 'Attender', active: true };
  const put = (id, h, more) => env.withSecurityRulesDisabled(async c => { const f = c.firestore(); await f.doc('people/' + id).set(Object.assign({ _at: ago(h) }, P, more)); await f.doc('details/' + id).set({ familyRole: 'adult', gender: 'F', _at: ago(h) }); });
  const GONE = { firstName: 'Deleted', lastName: 'person', category: 'Deleted', active: false, familyRole: 'adult', deletedAt: '2026-12-28' };
  // Every tick, someone who is not from Elvanto and was not added just now
  await put('pg1', 2); await cannot(andile.doc('people/pg1').delete());
  await cannot(andile.doc('people/pg1').set(GONE)); await cannot(andile.doc('people/pg1').update({ deletedAt: '2026-12-28' })); await cannot(db.pastor.doc('people/pg1').set(GONE));
  await can(andile.doc('people/pg1').update({ active: false })); await can(andile.doc('people/pg1').update({ active: true, mobile: '1' }));   // to the Bin, back, and an ordinary change
  await can(db.pastor.doc('details/pg1').update({ gender: 'M' }));
  await cannot(db.rosters.doc('people/pg1').delete()); await cannot(db.kids.doc('people/pg1').delete()); await cannot(db.member.doc('people/pg1').delete());
  // Somebody just added: Undo, for the tick that could before
  await can(andile.doc('people/pg2').set(P)); await cannot(db.pastor.doc('people/pg2').delete()); await can(andile.doc('people/pg2').delete());
  // Brought in from Elvanto (Import): the same for them
  await put('pg3', 48, { source: 'elvanto' }); await cannot(andile.doc('people/pg3').delete()); await can(db.admin.doc('people/pg3').delete());
  // A record from before _at, and an Administrator
  await env.withSecurityRulesDisabled(c => RAW.set.call(c.firestore().doc('people/pg4'), P)); await cannot(andile.doc('people/pg4').delete());
  await can(db.admin.doc('people/pg4').delete()); await put('pg1', 2); await can(db.admin.doc('people/pg1').set(GONE)); await can(andile.doc('people/pg1').update({ updatedAt: 'x' })); await can(db.admin.doc('people/pg1').delete());
  await can(db.admin.doc('people/p40').delete());
});
await t('the prayer card: a Pastor with "settings" may make the church’s record of it, and no other settings record', async () => {
  const first = { key: 'k'.repeat(32), ownerId: 'p03', cards: { '2026-12-22': { points: ['Rain'] } }, updatedAt: 'x' };
  await cannot(db.pastor.doc('settings/prayerCards').set(first)); await cannot(db.member.doc('settings/prayerCards').set(first));   // without the tick; a member
  await cannot(andile.doc('settings/prayerCards').set(Object.assign({ brochures: {} }, first)));                               // nothing else rides on it
  await cannot(andile.doc('settings/circle').set({ triedOn: '2026-12-22' })); await cannot(andile.doc('settings/other').set(first));
  await can(andile.doc('settings/prayerCards').set(first, { merge: true }));
  await can(andile.doc('settings/prayerCards').set({ sent: { v: '2026-12-22', out: false }, updatedAt: 'y' }, { merge: true }));
  await cannot(db.pastor.doc('settings/prayerCards').set({ sent: { out: true } }, { merge: true }));
  await cannot(andile.doc('settings/prayerCards').delete());                                                                  // only an Administrator deletes it
  await can(db.admin.doc('settings/prayerCards').delete());
});
await t('…but can’t change what Pastors can do, or give Administrator or Pastor access', async () => {
  await cannot(andile.doc('settings/church').update({ pastorCan: ['settings'] }));
  await cannot(andile.doc('settings/church').update({ seniorCan: ['settings'] }));                  // nor what the Senior Pastor can do
  await cannot(andile.doc('settings/church').update({ seniorPastorId: 'p97' }));                     // nor who the Senior Pastor is
  await cannot(andile.doc('roles/andile@example.com').update({ role: 'admin' }));
  await cannot(andile.doc('roles/new2@example.com').set({ role: 'admin', personId: 'p98' }));
  await cannot(andile.doc('roles/new2@example.com').set({ role: 'pastor', personId: 'p98' }));
  await cannot(andile.doc('roles/new2@example.com').set({ role: 'member', personId: 'p98', can: ['settings'] }));
  await cannot(andile.doc('roles/linda@example.com').delete());
  await can(andile.doc('roles/new2@example.com').set({ role: 'rosters', personId: 'p98', name: 'New' }));
  await cannot(andile.doc('roles/new3@example.com').set({ role: 'member', personId: 'p02' }));               // never linked to a Pastor's own record
  await cannot(andile.doc('roles/new3@example.com').set({ role: 'member', personId: 'p14', also: ['p02'] }));
  await can(andile.doc('roles/new2@example.com').delete());
  await cannot(read(andile, 'medical/p12'));                                                        // medical notes stay with Children's ministry
});

console.log('Stand-in leave approver');
await env.withSecurityRulesDisabled(async ctx => {
  const d = ctx.firestore(), now = Date.now();
  await d.doc('roles/sipho@example.com').update({ standInFrom: now - 86400000, standInTo: now + 86400000 });
  await d.doc('leaveRequests/S1').set({ staffId: 'p02', type: 'AL', status: 'Pending', start: '2027-03-01', end: '2027-03-02' });
  await d.doc('leaveRequests/S2').set({ staffId: 'p05', type: 'AL', status: 'Pending', start: '2027-03-01', end: '2027-03-02' });
  await d.doc('leaveRequests/S3').set({ staffId: 'p02', type: 'AL', status: 'Pending', start: '2027-04-01', end: '2027-04-02' });
});
await t('stand-in: reads other people’s leave between their dates', async () => { await can(read(db.rosters, 'leaveRequests/S1')); });
await t('stand-in: approves someone else’s waiting leave', async () => { await can(db.rosters.doc('leaveRequests/S1').update({ status: 'Approved', decidedBy: 'Sipho', decidedOn: '2026-11-05' })); });
await t('stand-in: the approved leave counts as away for rosters', async () => { await can(db.rosters.doc('away/S1').set({ personId: 'p02', from: '2027-03-01', to: '2027-03-02' })); });
await t('stand-in: not their own leave', async () => { await cannot(db.rosters.doc('leaveRequests/S2').update({ status: 'Approved', decidedBy: 'Sipho', decidedOn: '2026-11-05' })); });
await t('stand-in: only the decision, nothing else', async () => { await cannot(db.rosters.doc('leaveRequests/S3').update({ status: 'Approved', type: 'SL', decidedBy: 'Sipho', decidedOn: 'x' })); });
await t('stand-in: not the leave settings', async () => { await cannot(db.rosters.doc('leave/config').update({ note: 'x' })); });
await env.withSecurityRulesDisabled(async ctx => { await ctx.firestore().doc('roles/sipho@example.com').update({ standInFrom: 0, standInTo: Date.now() - 1000 }); });
await t('stand-in: after the last day, no reading others’ leave', async () => {
  const fresh = env.authenticatedContext('uid-rosters-2', { email: 'sipho@example.com', email_verified: true }).firestore();   // a new sign-in, nothing cached
  await cannot(read(fresh, 'leaveRequests/S3'));
});
await t('stand-in: after the last day, no decisions', async () => { await cannot(db.rosters.doc('leaveRequests/S3').update({ status: 'Approved', decidedBy: 'Sipho', decidedOn: '2026-11-05' })); });
await t('a leave manager sets the stand-in’s dates, and nothing else on their access entry', async () => {
  await can(db.admin.doc('roles/sipho@example.com').update({ standInFrom: 1, standInTo: 2 }));
  await cannot(andile.doc('roles/sipho@example.com').update({ standInFrom: 3, standInTo: 4 }));                  // not the Rector
  await env.withSecurityRulesDisabled(c => c.firestore().doc('settings/church').update({ seniorPastorId: 'p03' }));
  await can(andile.doc('roles/sipho@example.com').update({ standInFrom: 3, standInTo: 4 }));
  await env.withSecurityRulesDisabled(c => c.firestore().doc('settings/church').update({ seniorPastorId: firebase.firestore.FieldValue.delete() }));
  await cannot(db.pastor.doc('roles/sipho@example.com').update({ standInFrom: 5, standInTo: 6 }));
  await cannot(andile.doc('roles/sipho@example.com').update({ standInFrom: 5, standInTo: 6, role: 'admin' }));
});

console.log('One sign-in shared by a couple (one email address)');
await env.withSecurityRulesDisabled(async ctx => {
  const d = ctx.firestore(), set = (p, x) => d.doc(p).set(x);
  // Ben (p30, member) and Ann (p31, Children's ministry) share couple@example.com
  await set('roles/couple@example.com', { role: 'member', personId: 'p30', roles: ['member', 'kids'], also: ['p31'], people: { p30: { role: 'member', name: 'Ben' }, p31: { role: 'kids', name: 'Ann' } } });
  await set('people/p30', { firstName: 'Ben', lastName: 'Made-up', familyRole: 'adult' });
  await set('people/p31', { firstName: 'Ann', lastName: 'Made-up', familyRole: 'adult' });
  await set('details/p31', { familyRole: 'adult' });
  await set('assignments/a31', { personId: 'p31', serviceId: 's1', positionId: 'door', status: 'pending' });
  await set('messages/ms31', { kind: 'staff', groupId: '', audience: 'Staff', title: '', body: 'Hi Ann', fromId: 'p01', fromName: 'Linda', to: ['p31'], readBy: ['p01'] });
  await set('careGroups/cg31', { name: 'Ann’s group', leaderIds: ['p31'], memberIds: ['p31', 'p15'], names: {} });
  // Gus (p32, member) shares a sign-in with Pastor Pam (p33)
  await set('roles/manse@example.com', { role: 'member', personId: 'p32', roles: ['member', 'pastor'], also: ['p33'] });
});
const couple = env.authenticatedContext('uid-couple', { email: 'couple@example.com', email_verified: true }).firestore();
await t('shared sign-in: each person’s own record, serving and messages (the other person in it too)', async () => {
  await can(read(couple, 'details/p31'));
  await can(couple.doc('assignments/a31').update({ status: 'accepted', updatedAt: 'x' }));
  await can(list(couple.collection('assignments').where('personId', '==', 'p31')));
  await can(list(couple.collection('messages').where('to', 'array-contains', 'p31')));
  await can(couple.doc('messages/ms31').update({ readBy: ['p01', 'p31'] }));
  await can(list(couple.collection('careGroups').where('memberIds', 'array-contains', 'p31')));
  await can(list(couple.collection('careGroups/cg31/share')));
});
await t('shared sign-in: asking to be deleted, for the people on it and nobody else', async () => {
  const ask = pid => ({ personId: pid, note: '', status: 'waiting', createdAt: 'x', updatedAt: 'x' });
  await can(couple.doc('detailChanges/del_p30').set(ask('p30'))); await can(couple.doc('detailChanges/del_p31').set(ask('p31')));
  await can(read(couple, 'detailChanges/del_p31')); await cannot(couple.doc('detailChanges/del_p15').set(ask('p15')));
  await can(couple.doc('detailChanges/del_p30').delete()); await can(couple.doc('detailChanges/del_p31').delete());
});
await t('shared sign-in: what either person’s role allows (Children’s ministry: medical notes), nothing more', async () => {
  await can(read(couple, 'medical/p12'));
  await cannot(read(couple, 'notes/p15'));
  await cannot(read(couple, 'details/p15'));
  await cannot(couple.doc('assignments/a15').update({ status: 'accepted', updatedAt: 'x' }));
});
await t('shared sign-in: Pastors with “access” give and change it for the smaller roles only', async () => {
  await can(andile.doc('roles/two@example.com').set({ role: 'member', personId: 'p34', name: 'C', roles: ['member', 'rosters'], also: ['p35'], people: { p34: { role: 'member', name: 'C' }, p35: { role: 'rosters', name: 'D' } } }));
  await cannot(andile.doc('roles/three@example.com').set({ role: 'member', personId: 'p36', name: 'E', roles: ['member', 'pastor'], also: ['p37'] }));
  await cannot(andile.doc('roles/manse@example.com').update({ also: [] }));
  await cannot(andile.doc('roles/manse@example.com').delete());
  await cannot(andile.doc('roles/four@example.com').set({ role: 'member', personId: 'p38', name: 'F', roles: ['member'], also: ['a', 'b', 'c', 'd'] }));
  await can(db.admin.doc('roles/manse@example.com').update({ also: ['p33'], name: 'Gus' }));
});

console.log('Attendees (Basic access, not Church Partners) and replies');
await t('attendees: Church Partners’ names but not the directory, unless Settings allows', async () => {
  await cannot(read(db.attendee, 'directory/p15')); await cannot(list(db.attendee.collection('directory')));
  await cannot(read(db.attendee, 'photos/p15'));
  await can(read(db.attendee, 'names/p15')); await can(list(db.attendee.collection('names')));
  await can(read(db.member, 'directory/p15')); await can(read(db.member, 'names/p15'));   // Church Partner access
  await can(read(db.attendee, 'people/p16'));   // their own details
  await cannot(db.attendee.doc('names/p15').set({ firstName: 'X', lastName: 'Y', preferredName: '' }));
  await can(db.admin.doc('names/p14').set({ firstName: 'Tim', lastName: 'Jacobs', preferredName: '' }));
  await cannot(db.admin.doc('names/p14').set({ firstName: 'Tim', lastName: 'Jacobs', mobile: '082' }));   // names only
  await env.withSecurityRulesDisabled(c => c.firestore().doc('settings/church').update({ attendeeCan: ['directory'] }));
  await can(read(db.attendee, 'directory/p15')); await can(read(db.attendee, 'names/p15'));
  await env.withSecurityRulesDisabled(c => c.firestore().doc('settings/church').update({ attendeeCan: [] }));
  await cannot(read(db.attendee, 'names/p15')); await cannot(read(db.attendee, 'directory/p15'));
  await env.withSecurityRulesDisabled(c => c.firestore().doc('settings/church').update({ attendeeCan: firebase.firestore.FieldValue.delete() }));
});
await t('every adult’s name, for Midweek Group leaders adding people (attendees too): names only', async () => {
  await can(db.admin.doc('pickNames/p16').set({ firstName: 'Hope', lastName: 'Visitor', preferredName: '' }));
  await cannot(db.admin.doc('pickNames/p16').set({ firstName: 'Hope', lastName: 'Visitor', mobile: '082' }));   // names only
  await can(db.pastor.doc('pickNames/p15').set({ firstName: 'Clare', lastName: 'Jacobs', preferredName: '' }));
  await cannot(db.member.doc('pickNames/p15').set({ firstName: 'X', lastName: 'Y', preferredName: '' }));
  // Tim isn't a leader yet: no names
  await cannot(read(db.member, 'pickNames/p16')); await cannot(list(db.member.collection('pickNames')));
  await cannot(db.member.doc('lifeLeaders/all').set({ ids: ['p14'] }));   // a member can't make themself a leader
  await cannot(db.admin.doc('lifeLeaders/other').set({ ids: ['p14'] }));
  await cannot(db.admin.doc('lifeLeaders/all').set({ ids: ['p14'], more: 1 }));
  await can(db.admin.doc('lifeLeaders/all').set({ ids: ['p14'] }));
  await can(read(db.member, 'pickNames/p16')); await can(list(db.member.collection('pickNames')));   // Tim leads a Midweek Group
  await cannot(read(db.member, 'lifeLeaders/all'));
  await cannot(read(db.attendee, 'pickNames/p15')); await cannot(read(db.rosters, 'pickNames/p15'));   // not leaders
  await cannot(read(db.member, 'people/p16'));   // still nothing else about Hope (the directory is open to Church Partners anyway, and Hope isn't in it)
  await can(db.pastor.doc('lifeLeaders/all').set({ ids: [] }));
  await cannot(read(db.member, 'pickNames/p16'));   // no longer a leader
});
await t('attendees: write to the Office, a minister and their Midweek Group leader; reply to a minister', async () => {
  const m = x => Object.assign({ groupId: '', audience: '', title: '', body: 'Hello', deliveredBy: ['p16'], readBy: ['p16'], fromId: 'p16', fromName: 'Hope' }, x);
  await can(db.attendee.doc('messages/a1').set(m({ kind: 'office', to: [] })));
  await can(db.attendee.doc('messages/a2').set(m({ kind: 'direct', to: ['p02'] })));                 // Thandi is a Pastor
  await cannot(db.attendee.doc('messages/a3').set(m({ kind: 'direct', to: ['p14'] })));              // not a minister
  await can(db.attendee.doc('messages/a4').set(m({ kind: 'direct', groupId: 'lg2', to: ['p15'] })));   // Clare leads her Midweek Group
  await cannot(db.attendee.doc('messages/a5').set(m({ kind: 'direct', groupId: 'lg1', to: ['p14'] })));  // a group she isn't in
  await cannot(db.attendee.doc('messages/a6').set(m({ kind: 'direct', groupId: 'lg2', to: ['p16'] })));  // not to herself
  await can(db.attendee.doc('messages/a7').set(m({ kind: 'direct', replyTo: 'ms5', to: ['p02'] })));     // a reply to a minister
  await cannot(db.attendee.doc('messages/a8').set(m({ kind: 'direct', replyTo: 'ms4', to: ['p15'] })));  // a reply to anyone else: only with "reply"
  await cannot(db.attendee.doc('messages/a9').set(m({ kind: 'care', groupId: 'cg1', to: ['p15'] })));
  await env.withSecurityRulesDisabled(c => c.firestore().doc('settings/church').update({ attendeeCan: ['reply'] }));
  await can(db.attendee.doc('messages/a10').set(m({ kind: 'direct', replyTo: 'ms4', to: ['p15'] })));
  await cannot(db.attendee.doc('messages/a11').set(m({ kind: 'office', to: [] })));                  // without "write": only receive
  await cannot(db.attendee.doc('messages/a12').set(m({ kind: 'direct', to: ['p02'] })));
  // The Office's notices about a partnership application or a request to join a Midweek Group are worked out on Administrators' and
  // Pastors' phones (js/notes.js): the label no longer opens the Office to someone who may not write to it (one shape for notes, step 2b)
  await cannot(db.attendee.doc('messages/a13').set(m({ kind: 'office', to: [], about: 'partnerApp' })));
  await cannot(db.attendee.doc('messages/a13b').set(m({ kind: 'office', to: [], about: 'lifeAsk' })));
  await cannot(db.attendee.doc('messages/a14').set(m({ kind: 'direct', to: ['p02'], about: 'partnerApp' })));
  await cannot(db.attendee.doc('messages/a15').set(m({ kind: 'office', to: [], about: 'other' })));
  await env.withSecurityRulesDisabled(c => c.firestore().doc('settings/church').update({ attendeeCan: firebase.firestore.FieldValue.delete() }));
});
await t('replies: privately to the sender of a message that came to you', async () => {
  const m = x => Object.assign({ groupId: '', audience: 'Clare', title: 'Re: Sunday', body: 'Thanks', deliveredBy: ['p14'], readBy: ['p14'], fromId: 'p14', fromName: 'Tim' }, x);
  await can(db.member.doc('messages/r1').set(m({ kind: 'direct', replyTo: 'ms4', to: ['p15'] })));     // a Church Partner replies
  await cannot(db.member.doc('messages/r2').set(m({ kind: 'direct', replyTo: 'ms4', to: ['p01'] })));  // only to the sender
  await cannot(db.member.doc('messages/r3').set(m({ kind: 'direct', replyTo: 'ms5', to: ['p02'] })));  // a message that didn't come to him
  await cannot(db.member.doc('messages/r4').set(m({ kind: 'direct', replyTo: 'nothere', to: ['p15'] })));
  await cannot(db.member.doc('messages/r5').set(m({ kind: 'direct', replyTo: 'ms4', to: ['p15', 'p16'] })));   // one person only
  await can(read(db.member, 'messages/r1')); await cannot(read(db.attendee, 'messages/r1'));   // others in the group don't see it
});
await t('what attendees may do: Administrators and the Senior Pastor set it; requirements to become a Church Partner', async () => {
  await can(db.admin.doc('settings/church').update({ attendeeCan: ['names'] }));
  await cannot(db.pastor.doc('settings/church').update({ attendeeCan: ['names', 'write'] }));
  await env.withSecurityRulesDisabled(c => c.firestore().doc('settings/church').update({ seniorPastorId: 'p02' }));
  await can(db.pastor.doc('settings/church').update({ attendeeCan: ['names', 'write'] }));
  await cannot(db.pastor.doc('settings/church').update({ attendeeCan: ['everything'] }));
  await can(db.pastor.doc('settings/church').update({ attendeeCan: ['names', 'write', 'board'] }));   // the Community board tick (16 Dec 2026)
  await cannot(db.pastor.doc('settings/church').update({ attendeeCan: ['names', 'board', 'market'] })); await cannot(db.pastor.doc('settings/church').update({ attendeeCan: ['names', 'Board'] }));
  await cannot(db.pastor.doc('settings/church').update({ churchName: 'Mine' }));
  await can(db.pastor.doc('partnerInfo/requirements').set({ text: 'Be 18 or older', link: '', updatedAt: 'x', by: 'Thandi' }));
  await cannot(db.member.doc('partnerInfo/requirements').set({ text: 'x' }));
  await cannot(db.pastor.doc('partnerInfo/other').set({ text: 'x' }));
  await cannot(db.pastor.doc('partnerInfo/requirements').set({ text: 'x', extra: 1 }));
  await can(read(db.attendee, 'partnerInfo/requirements')); await cannot(read(stranger, 'partnerInfo/requirements'));
  await can(db.admin.doc('partnerInfo/requirements').delete());
  await env.withSecurityRulesDisabled(c => c.firestore().doc('settings/church').update({ seniorPastorId: firebase.firestore.FieldValue.delete(), attendeeCan: firebase.firestore.FieldValue.delete() }));
});

console.log('Sign-in codes and PINs (members with no email)');
{
  // A phone using a code (anonymous), and an account with a number-and-PIN address (<login>-<v>@pin.church-hub.invalid),
  // whose access entry is roles/{that address}
  const anon = uid => env.authenticatedContext(uid, { firebase: { sign_in_provider: 'anonymous' } }).firestore();
  const PIN = '@pin.church-hub.invalid', addr = (login, v) => login + '-' + (v || 1) + PIN;
  const pin = (uid, login, v) => env.authenticatedContext(uid, { email: addr(login, v), email_verified: false, firebase: { sign_in_provider: 'password' } }).firestore();
  const DAY = 864e5, inv = (pid, extra) => Object.assign({ personId: pid, name: 'Tim J.', role: 'member', expires: Date.now() + 14 * DAY, by: 'p01', createdAt: 'x' }, extra || {});
  const entry = (uid, pid, code, login, v, extra) => Object.assign({ role: 'member', roles: ['member'], personId: pid, also: [], people: {}, invite: code, name: 'Tim J.', linkedAt: 'x', login, pinV: v, uid }, extra || {});
  // The claim: the access entry, pinLogins/{login} and the spent code, in one write (path = whose entry it writes)
  const link = (d, uid, code, pid, login, v, extra, plExtra, path) => {
    const b = d.batch();
    b.set(d.doc('roles/' + (path || addr(login, v))), entry(uid, pid, code, login, v, extra));
    b.set(d.doc('pinLogins/' + login), Object.assign({ v, uid }, plExtra || {}));
    b.update(d.doc('invites/' + code), { usedBy: uid, usedAt: 'x' });
    return b.commit();
  };
  const seedInvites = codes => env.withSecurityRulesDisabled(async c => { for (const [code, data] of Object.entries(codes)) await c.firestore().doc('invites/' + code).set(data); });
  await t('only an Administrator makes or lists codes, and only for Member access', async () => {
    await can(db.admin.doc('invites/AAAA2222').set(inv('p14', { mobile: '082 555 0101', dial: '27' })));
    await cannot(db.admin.doc('invites/AAAA3333').set(inv('p14', { role: 'admin' })));
    await cannot(db.admin.doc('invites/AAAA3334').set(inv('p14', { usedBy: 'x' })));
    for (const r of ['pastor', 'kids', 'rosters', 'member']) await cannot(db[r].doc('invites/AAAA4444').set(inv('p14')));
    await can(list(db.admin.collection('invites').where('personId', '==', 'p14')));
    await cannot(list(db.pastor.collection('invites'))); await cannot(list(anon('anon-0').collection('invites')));
  });
  await t('the church’s calling code: anyone may read it, only an Administrator writes it', async () => {
    await can(db.admin.doc('pinLogins/dial').set({ dial: '27' }));
    await cannot(db.admin.doc('pinLogins/dial').set({ dial: '27', v: 1 }));
    await cannot(db.pastor.doc('pinLogins/dial').set({ dial: '1' })); await cannot(anon('anon-0').doc('pinLogins/dial').set({ dial: '1' }));
    await cannot(read(nobody, 'pinLogins/dial')); await can(read(anon('anon-1'), 'pinLogins/dial'));   // S1: only once the phone has signed in
  });
  await t('a phone using a code sees nothing but that code (fetched by its exact id) and pinLogins by number', async () => {
    const d = anon('anon-1');
    await can(read(d, 'invites/AAAA2222')); await can(read(d, 'pinLogins/27825550101'));
    for (const path of ['settings/church', 'people/p14', 'directory/p15', 'roles/tim@example.com']) await cannot(read(d, path));
    await cannot(read(nobody, 'invites/AAAA2222')); await cannot(list(nobody.collection('pinLogins')));
    await cannot(link(d, 'anon-1', 'AAAA2222', 'p14', '27825550101', 1));   // a code alone (no PIN) links nothing
  });
  await t('with a PIN the account makes its own Member entry, records its number and spends the code, in one write – then reads what a Member reads', async () => {
    const d = pin('pin-1', '27825550101');
    await cannot(d.doc('roles/' + addr('27825550101')).set(entry('pin-1', 'p14', 'AAAA2222', '27825550101', 1)));   // without spending the code or the number
    await cannot(d.doc('invites/AAAA2222').update({ usedBy: 'pin-1', usedAt: 'x' }));        // spending it without the entry
    await cannot(d.doc('pinLogins/27825550101').set({ v: 1, uid: 'pin-1' }));                // the number without the entry
    await cannot(link(d, 'pin-1', 'AAAA2222', 'p14', '27825550101', 2));                      // a version its address doesn't have
    await cannot(link(d, 'pin-1', 'AAAA2222', 'p14', '27825559999', 1));                      // another number
    await cannot(link(d, 'pin-1', 'AAAA2222', 'p14', '27825550101', 1, {}, {}, 'tim@example.com'));   // someone else's entry
    await can(link(d, 'pin-1', 'AAAA2222', 'p14', '27825550101', 1));
    await can(read(d, 'roles/' + addr('27825550101'))); await can(read(d, 'settings/church')); await can(read(d, 'people/p14'));
    await cannot(read(d, 'details/p15')); await cannot(read(d, 'roles/tim@example.com'));
    await cannot(d.doc('roles/' + addr('27825550101')).update({ role: 'admin' })); await cannot(d.doc('roles/' + addr('27825550101')).delete());
    await cannot(d.doc('pinLogins/27825550101').set({ v: 5, uid: 'pin-1' }));                // only in the write that makes the entry
  });
  await t('a code works once, before it expires, for its own person, and gives only Member access', async () => {
    await cannot(link(pin('pin-3', '27820000003'), 'pin-3', 'AAAA2222', 'p14', '27820000003', 1));   // used already
    await seedInvites({ BBBB2222: inv('p14', { expires: Date.now() - DAY }), CCCC2222: inv('p14'), DDDD2222: inv('p14'), EEEE2222: inv('p14'), FFFF2222: inv('p14'), GGGG2222: inv('p14') });
    await cannot(link(pin('pin-4', '27820000004'), 'pin-4', 'BBBB2222', 'p14', '27820000004', 1));                        // expired
    await cannot(link(pin('pin-5', '27820000005'), 'pin-5', 'CCCC2222', 'p15', '27820000005', 1));                        // another person
    await cannot(link(pin('pin-6', '27820000006'), 'pin-6', 'DDDD2222', 'p14', '27820000006', 1, { role: 'admin' }));     // more than Member
    await cannot(link(pin('pin-7', '27820000007'), 'pin-7', 'EEEE2222', 'p14', '27820000007', 1, { roles: ['member', 'pastor'] }));
    await cannot(link(pin('pin-8', '27820000008'), 'pin-8', 'FFFF2222', 'p14', '27820000008', 1, { also: ['p15'] }));    // sharing with someone else
    await cannot(link(pin('pin-9', '27820000009'), 'pin-9', 'GGGG2222', 'p14', '27820000009', 1, { uid: 'pin-10' }));    // another account's id
    await cannot(link(pin('pin-9', '27820000009'), 'pin-9', 'GGGG2222', 'p14', '27820000009', 1, {}, { uid: 'pin-10' })); // the number for another account
    await cannot(link(as('member'), 'uid-member', 'GGGG2222', 'p14', '27820000011', 1));   // an email sign-in isn't a PIN account
  });
  await t('a number in use moves to a new PIN only for the same person, or once the old one is switched off', async () => {
    await seedInvites({ HHHH2222: inv('p15'), JJJJ2222: inv('p14'), KKKK2222: inv('p14') });
    await cannot(link(pin('pin-12', '27825550101', 2), 'pin-12', 'HHHH2222', 'p15', '27825550101', 2));   // Tim's number, for Clare
    await cannot(link(pin('pin-13', '27825550101', 1), 'pin-13', 'JJJJ2222', 'p14', '27825550101', 1));   // the version must go up
    await can(link(pin('pin-13', '27825550101', 2), 'pin-13', 'JJJJ2222', 'p14', '27825550101', 2));      // Tim again (a forgotten PIN)
    await can(db.admin.doc('roles/' + addr('27825550101', 2)).delete());                                  // switched off by the office
    await can(link(pin('pin-14', '27825550101', 3), 'pin-14', 'HHHH2222', 'p15', '27825550101', 3));      // now free for someone else
    await can(link(pin('pin-15', 'c482913'), 'pin-15', 'KKKK2222', 'p14', 'c482913', 1));                   // a church number
    await can(read(pin('pin-15', 'c482913'), 'settings/church'));
  });
  await t('the audit log takes a PIN account’s entries under its own address', async () => {
    const d = pin('pin-1', '27825550101');
    await can(d.doc('audit/code-1').set({ action: 'Signed in', byEmail: addr('27825550101'), ts: ts() }));
    await cannot(d.doc('audit/code-2').set({ action: 'Signed in', byEmail: 'tim@example.com', ts: ts() }));
  });
  await t('an Administrator sees and switches off PIN sign-ins; then that account sees nothing', async () => {
    await can(list(db.admin.collection('roles').where('personId', '==', 'p14')));
    await cannot(list(db.member.collection('roles').where('personId', '==', 'p14'))); await cannot(read(db.member, 'roles/' + addr('27825550101')));
    await can(db.admin.doc('roles/' + addr('27825550101')).delete());
    await cannot(read(pin('pin-1', '27825550101'), 'settings/church'));
    await cannot(read(pin('pin-99', '27820000099'), 'settings/church'));   // an address of the right shape with no entry
  });
  await t('people who sign in with email are unchanged by PINs', async () => {
    await can(read(db.member, 'roles/tim@example.com')); await cannot(read(db.member, 'roles/linda@example.com'));
    await cannot(read(impostor, 'settings/church'));
  });
}

// ---------- Community board and Marketplace (js/community.js): Church Partners and staff, a keeper approves each one ----------
const DAY = 86400000, NOW = Date.now();
const notice = x => Object.assign({ kind: 'need', title: 'I need a plumber', body: 'Leaking geyser', phone: '', personId: 'p14', name: 'Tim', status: 'waiting', endsAt: NOW + 30 * DAY, renews: 0, note: '', by: '', decidedAt: 0, doneAt: 0, reports: [], createdAt: 'x', updatedAt: 'x' }, x);
const listing = x => Object.assign({ kind: 'sale', title: 'Pine bookshelf', body: '', personId: 'p14', name: 'Tim', status: 'waiting', endsAt: NOW + 30 * DAY, renews: 0, note: '', by: '', decidedAt: 0, doneAt: 0, reports: [],
  price: 450, offer: false, condition: 'good', category: 'furniture', area: 'Hilton', photos: 1, thumb: 'data:image/jpeg;base64,AAAA', createdAt: 'x', updatedAt: 'x' }, x);
const about = (part, id, to, from, fromId) => ({ kind: 'direct', groupId: '', audience: 'Tim', some: false, replyTo: '', about: part, aboutId: id, title: 'About your notice', body: 'I can help', fromId, fromName: from, to: [to], deliveredBy: [fromId], readBy: [fromId] });
await t('Community board: Church Partners pin notices, which wait for a keeper', async () => {
  await can(db.member.doc('board/b1').set(notice()));
  await cannot(db.member.doc('board/b2').set(notice({ status: 'live' })));                 // not put up by themselves
  await cannot(db.member.doc('board/b3').set(notice({ personId: 'p15' })));               // not as someone else
  await cannot(db.attendee.doc('board/b4').set(notice({ personId: 'p16' })));             // attendees: not on the board
  await cannot(db.member.doc('board/b5').set(notice({ endsAt: NOW + 90 * DAY })));        // 30 days at a time
  await cannot(db.member.doc('board/b6').set(notice({ kind: 'advert' })));
  await cannot(db.member.doc('board/b7').set(notice({ secret: 1 })));
  await can(read(db.member, 'board/b1')); await can(read(db.pastor, 'board/b1')); await can(read(db.admin, 'board/b1'));
  await cannot(read(db.rosters, 'board/b1')); await cannot(read(db.attendee, 'board/b1'));    // waiting: only its poster and the keepers
  await cannot(db.rosters.doc('board/b1').update({ status: 'live', by: 'Sipho', decidedAt: NOW, endsAt: NOW + 30 * DAY, updatedAt: 'y' }));   // not a keeper
});
await t('Community board: a keeper approves; everyone else sees what is live', async () => {
  await can(db.pastor.doc('board/b1').update({ status: 'live', by: 'Thandi', decidedAt: NOW, endsAt: NOW + 30 * DAY, updatedAt: 'y' }));
  await can(read(db.rosters, 'board/b1')); await can(read(db.kids, 'board/b1')); await cannot(read(db.attendee, 'board/b1'));
  await can(list(db.rosters.collection('board').where('status', '==', 'live'))); await can(list(db.rosters.collection('board').where('status', '==', 'done')));
  await can(list(db.rosters.collection('board').where('personId', '==', 'p05'))); await cannot(list(db.rosters.collection('board')));
  await can(list(db.pastor.collection('board'))); await cannot(list(db.attendee.collection('board').where('status', '==', 'live')));
  await cannot(db.pastor.doc('board/b1').update({ title: 'Something else', updatedAt: 'y' }));   // keepers decide; they don't rewrite
  await cannot(db.pastor.doc('board/b1').update({ status: 'live', endsAt: NOW + 200 * DAY, updatedAt: 'y' }));
});
await t('Community board: reports, renewing, sorted and taking down', async () => {
  await can(db.rosters.doc('board/b1').update({ reports: ['p05'], updatedAt: 'z' }));
  await cannot(db.rosters.doc('board/b1').update({ reports: ['p05', 'p01'], updatedAt: 'z' }));   // only themselves
  await cannot(db.rosters.doc('board/b1').update({ title: 'Mine now', updatedAt: 'z' }));
  await cannot(db.attendee.doc('board/b1').update({ reports: ['p05', 'p16'], updatedAt: 'z' }));
  await can(db.member.doc('board/b1').update({ renews: 1, endsAt: NOW + 30 * DAY, updatedAt: 'r' }));
  await cannot(db.member.doc('board/b1').update({ renews: 2, endsAt: NOW + 300 * DAY, updatedAt: 'r' }));
  await cannot(db.member.doc('board/b1').update({ title: 'Changed while live', updatedAt: 'r' }));     // a change goes back to the keepers
  await cannot(db.member.doc('board/b1').update({ title: 'I need a plumber today', status: 'waiting', reports: [], updatedAt: 'r' }));   // the earlier approval would stay on it
  await can(db.member.doc('board/b1').update({ title: 'I need a plumber today', status: 'waiting', reports: [], by: '', decidedAt: 0, note: '', updatedAt: 'r' }));
  await can(db.member.doc('board/b1').update({ title: 'I need a plumber now', status: 'waiting', reports: [], by: '', decidedAt: 0, note: '{"from":"live","was":{"title":"I need a plumber"}}', updatedAt: 'r' }));   // what was changed, for the keepers (Community.changes)
  await cannot(db.member.doc('board/b1').update({ note: 'x'.repeat(301), status: 'waiting', updatedAt: 'r' }));
  await can(db.admin.doc('board/b1').update({ status: 'live', by: 'Linda', decidedAt: NOW, endsAt: NOW + 30 * DAY, updatedAt: 'y' }));
  await can(db.member.doc('board/b1').update({ status: 'done', doneAt: NOW, updatedAt: 'd' }));
  // One that has ended (its 30 days are over): its poster puts it up again, twice at most, for 30 days; then only through a keeper
  await env.withSecurityRulesDisabled(async ctx => { const o = { status: 'live', by: 'Thandi', decidedAt: NOW - 32 * DAY, endsAt: NOW - 2 * DAY };
    await ctx.firestore().doc('board/e1').set(notice(o)); await ctx.firestore().doc('board/e2').set(notice(Object.assign({ renews: 2 }, o))); await ctx.firestore().doc('market/e3').set(listing(Object.assign({ renews: 1 }, o))); });
  await cannot(db.rosters.doc('board/e1').update({ renews: 1, endsAt: NOW + 30 * DAY, updatedAt: 'u' }));   // not someone else's
  await cannot(db.member.doc('board/e1').update({ renews: 1, endsAt: NOW + 60 * DAY, updatedAt: 'u' }));
  await cannot(db.member.doc('board/e1').update({ endsAt: NOW + 30 * DAY, updatedAt: 'u' }));               // it counts as a renewal
  await cannot(db.member.doc('board/e1').update({ renews: 1, title: 'Something else', endsAt: NOW + 30 * DAY, updatedAt: 'u' }));
  await can(db.member.doc('board/e1').update({ renews: 1, endsAt: NOW + 30 * DAY, updatedAt: 'u' }));
  await can(db.member.doc('market/e3').update({ renews: 2, endsAt: NOW + 30 * DAY, updatedAt: 'u' }));
  await cannot(db.member.doc('board/e2').update({ renews: 3, endsAt: NOW + 30 * DAY, updatedAt: 'u' }));
  await can(db.member.doc('board/e2').update({ status: 'waiting', endsAt: NOW + 30 * DAY, note: '', by: '', decidedAt: 0, reports: [], updatedAt: 'u' }));
  await can(db.member.doc('board/b8').set(notice({ title: 'Lift to church' })));
  await cannot(db.rosters.doc('board/b8').delete()); await can(db.pastor.doc('board/b8').delete());
  await can(db.member.doc('board/b9').set(notice({ title: 'Mine to take down' }))); await can(db.member.doc('board/b9').delete());
});
await t('Community board: the keepers the church chooses (settings keepers.board) replace the first ones', async () => {
  await env.withSecurityRulesDisabled(async ctx => { await ctx.firestore().doc('settings/church').update({ keepers: { board: ['p05'] }, rosterExtra: ['p15'] }); });
  await can(db.member.doc('board/k1').set(notice({ title: 'Choose me' })));
  await can(read(db.rosters, 'board/k1')); await cannot(read(db.pastor, 'board/k1'));
  await cannot(db.pastor.doc('board/k1').update({ status: 'live', by: 'Thandi', decidedAt: NOW, endsAt: NOW + 30 * DAY, updatedAt: 'y' }));
  await can(db.rosters.doc('board/k1').update({ status: 'change', note: 'Please add which suburb', by: 'Sipho', decidedAt: NOW, updatedAt: 'y' }));
  await env.withSecurityRulesDisabled(async ctx => { await ctx.firestore().doc('settings/church').update({ keepers: { market: [] } }); });
  await cannot(read(db.rosters, 'board/k1'));   // back to the first keepers for the board
  await can(read(db.pastor, 'board/k1'));
  await env.withSecurityRulesDisabled(async ctx => { await ctx.firestore().doc('settings/church').update({ keepers: firebase.firestore.FieldValue.delete(), rosterExtra: firebase.firestore.FieldValue.delete() }); });
});
await t('Marketplace: Church Partners only; a keeper approves every listing; photos follow the listing', async () => {
  await can(db.member.doc('market/m1').set(listing()));
  await cannot(db.attendee.doc('market/m2').set(listing({ personId: 'p16' })));
  await cannot(db.member.doc('market/m3').set(listing({ kind: 'auction' })));
  await cannot(db.member.doc('market/m4').set(listing({ price: -5 })));
  await cannot(db.member.doc('market/m5').set(listing({ phone: '082' })));   // contact through Messages, not a phone number
  await can(db.member.doc('marketPhotos/m1').set({ data: ['data:image/jpeg;base64,AAAA'], updatedAt: 'x' }));
  await cannot(db.member.doc('marketPhotos/m1').set({ data: ['a', 'b', 'c', 'd'], updatedAt: 'x' }));
  await cannot(db.rosters.doc('marketPhotos/m1').set({ data: ['a'], updatedAt: 'x' }));
  await cannot(read(db.rosters, 'market/m1')); await cannot(read(db.rosters, 'marketPhotos/m1')); await can(read(db.pastor, 'marketPhotos/m1'));
  await can(db.admin.doc('market/m1').update({ status: 'live', by: 'Linda', decidedAt: NOW, endsAt: NOW + 30 * DAY, updatedAt: 'y' }));
  await can(read(db.rosters, 'market/m1')); await can(read(db.rosters, 'marketPhotos/m1'));
  await cannot(read(db.attendee, 'market/m1')); await cannot(read(db.attendee, 'marketPhotos/m1'));
  await cannot(db.member.doc('marketPhotos/m1').set({ data: ['data:image/jpeg;base64,BBBB'], updatedAt: 'x' }));   // new photos: back to a keeper first
  await can(db.member.doc('market/m1').update({ price: 400, updatedAt: 'p' }));       // a lower price stays up
  await cannot(db.member.doc('market/m1').update({ price: 900, updatedAt: 'p' }));
  await can(db.member.doc('market/m1').update({ status: 'done', doneAt: NOW, updatedAt: 'd' }));
  await cannot(db.rosters.doc('marketPhotos/m1').delete()); await can(db.member.doc('marketPhotos/m1').delete()); await can(db.member.doc('market/m1').delete());
});
await t('Messages about a notice or listing: privately to its poster, while it is live (keepers about their decision)', async () => {
  await env.withSecurityRulesDisabled(async ctx => { await ctx.firestore().doc('board/live1').set(notice({ status: 'live' })); await ctx.firestore().doc('board/wait1').set(notice()); });
  await can(db.rosters.collection('messages').add(about('board', 'live1', 'p14', 'Sipho', 'p05')));
  await cannot(db.rosters.collection('messages').add(about('board', 'wait1', 'p14', 'Sipho', 'p05')));   // not live yet
  await cannot(db.rosters.collection('messages').add(about('board', 'live1', 'p15', 'Sipho', 'p05')));   // only to its poster
  await cannot(db.attendee.collection('messages').add(about('board', 'live1', 'p14', 'Hope', 'p16')));
  await can(db.pastor.collection('messages').add(about('board', 'wait1', 'p14', 'Thandi', 'p02')));     // a keeper about their decision
  await cannot(db.rosters.collection('messages').add(Object.assign(about('board', 'live1', 'p14', 'Sipho', 'p05'), { about: 'secrets' })));
});

await t('Midweek Groups online: this week’s links – posted by leaders and co-leaders, read by the group (or everyone when open)', async () => {
  const st = (o) => Object.assign({ groupId: 'lg3', groupName: 'Wednesday study', date: '2026-11-25', time: '19:00', meet: 'https://meet.google.com/aaa-bbbb-ccc', notes: 'https://docs.google.com/document/d/1', topic: 'Romans 8', open: false, showFrom: 0, to: ['p15', 'p14', 'p05'], fromId: 'p15', fromName: 'Clare', createdAt: 'x', updatedAt: 'x' }, o);
  await can(read(db.member, 'studies/st1')); await cannot(read(db.rosters, 'studies/st1')); await can(read(db.pastor, 'studies/st1'));   // the group, Administrators and Pastors
  await can(read(db.rosters, 'studies/st2')); await can(read(db.attendee, 'studies/st2'));                                            // open to the whole church
  await can(list(db.member.collection('studies').where('to', 'array-contains', 'p14'))); await can(list(db.rosters.collection('studies').where('open', '==', true)));
  await cannot(list(db.rosters.collection('studies')));
  await can(db.member.doc('studies/n1').set(st({ fromId: 'p14', fromName: 'Tim' })));                    // Tim is a co-leader of lg3
  await can(db.member.doc('studies/n2').set(st({ groupId: 'lg1', groupName: 'x', to: ['p14', 'p15'], fromId: 'p14' })));   // and leads lg1
  await cannot(db.rosters.doc('studies/n3').set(st({ fromId: 'p05' })));                                  // Sipho is lg3's host, not a leader
  await cannot(db.attendee.doc('studies/n4').set(st({ groupId: 'lg2', to: ['p15', 'p16'], fromId: 'p16' })));   // Hope is only a member of lg2
  await cannot(db.member.doc('studies/n5').set(st({ fromId: 'p14', to: ['p15', 'p02'] })));              // someone not in the group
  await cannot(db.member.doc('studies/n6').set(st({ fromId: 'p14', meet: 'javascript:alert(1)' })));       // only web links
  await cannot(db.member.doc('studies/n7').set(st({ fromId: 'p14', meet: '', notes: '' })));               // at least one link
  await cannot(db.member.doc('studies/n8').set(st({ fromId: 'p15' })));                                   // not in someone else's name
  await cannot(db.member.doc('studies/n9').set(st({ fromId: 'p14', secret: 1 })));
  await can(db.pastor.doc('studies/n10').set(st({ fromId: 'p02', fromName: 'Thandi' })));                  // Administrators and Pastors
  await can(db.member.doc('studies/n1').update({ notes: 'https://docs.google.com/document/d/2' }));
  await cannot(db.member.doc('studies/n1').update({ groupId: 'lg1' }));
  await can(db.member.doc('studies/n1').delete()); await cannot(db.rosters.doc('studies/n10').delete());
  // The message to the group (kind life, about study), which may wait for the day (showFrom)
  const m = (o) => Object.assign({ kind: 'life', groupId: 'lg3', audience: 'Wednesday study', about: 'study', aboutId: 'n10', title: 'Wednesday study', body: 'Join', fromId: 'p14', fromName: 'Tim', to: ['p15', 'p14', 'p05'], deliveredBy: [], readBy: [], showFrom: 1795000000000, createdAt: 'x', updatedAt: 'x' }, o);
  await can(db.member.doc('messages/st1').set(m({})));                                                     // a co-leader may send it
  await cannot(db.rosters.doc('messages/st2').set(m({ fromId: 'p05' })));
  await cannot(db.member.doc('messages/st3').set(m({ to: ['p02'] })));
  await cannot(db.member.doc('messages/st4').set(m({ kind: 'care' })));
  await cannot(db.member.doc('messages/st5').set(m({ showFrom: 'tomorrow' })));
  await cannot(db.member.doc('messages/st6').set(m({ about: '', kind: 'life' })));                         // without about: only the leaders (mayWriteTo)
});

await t('Events: organisers put them up; people sign up themselves; reminders to their own inbox; the email robot notes what it sent', async () => {
  const ev = (o) => Object.assign({ title: 'Men’s breakfast', about: '', date: '2026-11-28', time: '07:30', end: '', place: 'Hall', address: '', who: 'all', signup: true, closes: '', guests: 2, email: true, status: 'live', byId: 'p02', byName: 'Thandi', createdAt: 'x', updatedAt: 'x' }, o);
  const su = (ev, by, o) => Object.assign({ eventId: ev, by: by, people: [by], names: ['A'], guests: 0, email: '', lang: 'en', mailed: [], createdAt: 'x', updatedAt: 'x' }, o);
  await can(db.pastor.doc('events/e1').set(ev({})));                                                       // Pastors and Administrators organise (until the church chooses)
  await can(db.admin.doc('events/e2').set(ev({ who: 'partners' })));
  await cannot(db.member.doc('events/e3').set(ev({})));                                                    // not a Church Partner who isn't an organiser
  await cannot(db.rosters.doc('events/e3').set(ev({})));
  await cannot(db.pastor.doc('events/e4').set(ev({ secret: 1 }))); await cannot(db.pastor.doc('events/e4').set(ev({ who: 'friends' }))); await cannot(db.pastor.doc('events/e4').set(ev({ guests: 99 })));
  await can(read(db.attendee, 'events/e1')); await cannot(read(db.attendee, 'events/e2')); await can(read(db.member, 'events/e2'));   // attendees: events for everyone only
  await can(list(db.attendee.collection('events').where('who', '==', 'all'))); await cannot(list(db.attendee.collection('events'))); await can(list(db.member.collection('events')));
  // Signing up
  await can(db.member.doc('eventSignups/e1_p14').set(su('e1', 'p14', { people: ['p14', 'p15'], guests: 1, email: 'tim@example.com' })));
  await cannot(db.member.doc('eventSignups/e1_p15').set(su('e1', 'p15')));                                 // not in someone else's name
  await cannot(db.member.doc('eventSignups/x_p14').set(su('e1', 'p14')));                                  // the id is event_person
  await cannot(db.attendee.doc('eventSignups/e2_p16').set(su('e2', 'p16')));                               // an event for Church Partners
  await can(db.attendee.doc('eventSignups/e1_p16').set(su('e1', 'p16')));
  await cannot(db.rosters.doc('eventSignups/e1_p05').set(su('e1', 'p05', { guests: 3 })));                 // more guests than allowed
  await cannot(db.rosters.doc('eventSignups/e1_p05').set(su('e1', 'p05', { mailed: ['3'] })));
  await can(read(db.member, 'eventSignups/e1_p14')); await cannot(read(db.attendee, 'eventSignups/e1_p14')); await can(read(db.pastor, 'eventSignups/e1_p14'));
  await can(list(db.member.collection('eventSignups').where('by', '==', 'p14'))); await cannot(list(db.attendee.collection('eventSignups')));
  await can(db.member.doc('eventSignups/e1_p14').update({ guests: 2 })); await cannot(db.member.doc('eventSignups/e1_p14').update({ mailed: ['3'] }));
  // A reminder is worked out on each person's own phone (js/notes.js) and never written (one shape for notes, step 2b; it was accepted
  // before); the organisers write to everyone coming
  const rm = (o) => Object.assign({ kind: 'event', about: 'remind', aboutId: 'e1', audience: 'Men’s breakfast', title: 'Reminder', body: 'In 3 days', fromId: 'p14', fromName: 'Men’s breakfast', to: ['p14'], deliveredBy: [], readBy: [], createdAt: 'x', updatedAt: 'x' }, o);
  await cannot(db.member.doc('messages/er_e1_p14_3').set(rm({})));
  await cannot(db.member.doc('messages/er_x').set(rm({ fromName: KEEP('Men’s breakfast') })));            // nor under any other id or name
  await cannot(db.member.doc('messages/er_z').set(rm({ about: 'event', to: ['p15', 'p16'] })));           // only organisers write to everyone coming
  await can(db.pastor.doc('messages/ev1').set(rm({ about: 'event', fromId: 'p02', to: ['p14', 'p15', 'p16'] })));
  // A reminder stored before step 2b is still there for its reader, who may still mark it read
  await env.withSecurityRulesDisabled(c => c.firestore().doc('messages/er_old_e1_p14').set(rm({})));
  await can(read(db.member, 'messages/er_old_e1_p14')); await can(db.member.doc('messages/er_old_e1_p14').update({ readBy: ['p14'] }));
  await cannot(read(db.attendee, 'messages/er_old_e1_p14'));
  // The email robot reads events and sign-ups and notes which reminders went – nothing else
  await can(list(robotDb.collection('events'))); await can(list(robotDb.collection('eventSignups')));
  await can(robotDb.doc('eventSignups/e1_p14').update({ mailed: ['3'], updatedAt: 'y' }));
  await cannot(robotDb.doc('eventSignups/e1_p14').update({ email: 'x@example.com' }));
  await cannot(robotDb.doc('events/e1').update({ title: 'x' }));
  await cannot(db.member.doc('eventSignups/e1_p14').update({ guests: 1, mailed: [] }));                    // what the robot noted stays
  // Staff add people (e.g. from a paper sign-up sheet): in that person's name, marked with who added them, no email address
  await can(db.rosters.doc('eventSignups/e1_p10').set(su('e1', 'p10', { people: ['p10', 'p11'], addedBy: 'p05' })));
  await cannot(db.rosters.doc('eventSignups/e1_p12').set(su('e1', 'p12', { addedBy: 'p02' })));            // only as themselves
  await cannot(db.rosters.doc('eventSignups/e1_p12').set(su('e1', 'p12', { addedBy: 'p05', email: 'x@example.com' })));
  await cannot(db.rosters.doc('eventSignups/e1_p12').set(su('e1', 'p12', { addedBy: 'p05', guests: 3 })));
  await cannot(db.member.doc('eventSignups/e1_p12').set(su('e1', 'p12', { addedBy: 'p14' })));              // only the staff
  await can(list(db.rosters.collection('eventSignups'))); await can(list(db.kids.collection('eventSignups'))); await cannot(list(db.member.collection('eventSignups')));
  await can(db.rosters.doc('eventSignups/e1_p10').update({ guests: 1 }));
  await cannot(db.kids.doc('eventSignups/e1_p10').delete());                                               // not one they added
  await can(db.rosters.doc('eventSignups/e1_p10').delete());
  // Cancelling closes sign-up; taking people off the list; deleting
  await can(db.pastor.doc('events/e1').update({ status: 'cancelled' }));
  await cannot(db.rosters.doc('eventSignups/e1_p05').set(su('e1', 'p05')));
  await can(db.pastor.doc('eventSignups/e1_p16').delete()); await can(db.member.doc('eventSignups/e1_p14').delete());
  await cannot(db.member.doc('events/e1').delete()); await can(db.pastor.doc('events/e1').delete());
});

await t('how the app is used (appUse): your own record only; Administrators and Pastors read everyone\'s', async () => {
  const use = (pid, extra) => Object.assign({ id: pid, firstSeen: '2026-11-01', lastSeen: '2026-11-25T10:00:00.000Z', version: '0.118.0', platform: 'android',
    days: { '2026-11-25': { n: 1, v: { rosters: 2 } } } }, extra);
  await can(db.member.doc('appUse/p14').set(use('p14')));                                          // your own
  await can(db.member.doc('appUse/p14').set(use('p14', { lastSeen: '2026-11-25T10:04:00.000Z' })));
  await can(read(db.member, 'appUse/p14'));                                                         // and read it back to add to it
  await cannot(db.member.doc('appUse/p15').set(use('p15')));                                       // nobody else's
  await cannot(read(db.member, 'appUse/p15')); await cannot(list(db.member.collection('appUse')));
  await can(db.rosters.doc('appUse/p05').set(use('p05'))); await cannot(list(db.rosters.collection('appUse'))); await cannot(list(db.kids.collection('appUse')));
  await can(db.attendee.doc('appUse/p16').set(use('p16', { platform: 'browser' })));
  // Only the fields Church & Trellis writes, in its shapes
  await cannot(db.member.doc('appUse/p14').set(use('p14', { name: 'Tim' })));
  await cannot(db.member.doc('appUse/p14').set(use('p14', { id: 'p15' })));
  await cannot(db.member.doc('appUse/p14').set(use('p14', { platform: 'iphone' })));
  await cannot(db.member.doc('appUse/p14').set(use('p14', { version: 'latest' })));
  await cannot(db.member.doc('appUse/p14').set(use('p14', { lastSeen: 'yesterday' })));
  await cannot(db.member.doc('appUse/p14').set({ id: 'p14', lastSeen: '2026-11-25T10:00:00.000Z' }));   // every field
  const many = {}; for (let i = 1; i <= 36; i++) many['2026-10-' + String(i).padStart(2, '0')] = { n: 1, v: {} };
  await cannot(db.member.doc('appUse/p14').set(use('p14', { days: many })));                     // never more than 35 days
  // Reading everyone's: Administrators and Pastors
  await can(list(db.admin.collection('appUse'))); await can(list(db.pastor.collection('appUse')));
  await cannot(db.admin.doc('appUse/p14').set(use('p14')));                                        // nobody writes for someone else
  await cannot(db.member.doc('appUse/p14').delete()); await can(db.admin.doc('appUse/p14').delete());
  await cannot(read(stranger, 'appUse/p14')); await cannot(read(nobody, 'appUse/p05'));
});

await t('version history (history): written by whoever made the change; Administrators and Pastors read it', async () => {
  const v = (id, extra) => Object.assign({ id, c: 'people', rid: 'p15', at: '2026-11-26 08:00', by: 'p01', byName: 'Linda', kind: 'edit',
    before: { id: 'p15', firstName: 'Clare' }, after: { id: 'p15', firstName: 'Clara' }, fields: ['firstName'] }, extra);
  await can(db.admin.doc('history/h1').set(v('h1')));
  await can(db.pastor.doc('history/h2').set(v('h2', { by: 'p02', c: 'families', rid: 'f1' })));
  await can(db.admin.doc('history/h1').set(v('h1', { at: '2026-11-26 08:05', after: { id: 'p15', firstName: 'Clarice' } })));   // widening your own version
  await cannot(db.pastor.doc('history/h1').set(v('h1', { by: 'p02' })));                         // not someone else's
  await cannot(db.admin.doc('history/h1').set(v('h1', { rid: 'p16' }))); await cannot(db.admin.doc('history/h1').set(v('h1', { c: 'families' })));   // nor for another record
  await cannot(db.admin.doc('history/h3').set(v('h3', { by: 'p02' })));                          // only as yourself
  // Only for records you may change: a member their own person record; roster coordinators services, positions and teams
  await can(db.member.doc('history/h4').set(v('h4', { by: 'p14', rid: 'p14' })));
  await cannot(db.member.doc('history/h5').set(v('h5', { by: 'p14', rid: 'p15' })));
  // a member's own version only names details they may change themselves, and only as an edit (never a made-up removal)
  await cannot(db.member.doc('history/h4b').set(v('h4b', { by: 'p14', rid: 'p14', fields: ['category'] })));
  await can(db.member.doc('history/h4e').set(v('h4e', { by: 'p14', rid: 'p14', fields: ['serveMany'] })));          // their own yes to several services a day
  await can(db.member.doc('history/h4f').set(v('h4f', { by: 'p14', rid: 'p14', fields: ['serveDouble'] })));        // taking themselves off happy to cover
  await cannot(db.member.doc('history/h4g').set(v('h4g', { by: 'p14', rid: 'p14', fields: ['noCelebrate'] })));
  await cannot(db.member.doc('history/h4c').set(v('h4c', { by: 'p14', rid: 'p14', fields: ['firstName', 'appRole'] })));
  await cannot(db.member.doc('history/h4d').set(v('h4d', { by: 'p14', rid: 'p14', kind: 'remove', fields: [] })));
  await cannot(db.member.doc('history/h6').set(v('h6', { by: 'p14', c: 'services', rid: 's1' })));
  await can(db.rosters.doc('history/h7').set(v('h7', { by: 'p05', c: 'services', rid: 's1' })));
  await cannot(db.rosters.doc('history/h8').set(v('h8', { by: 'p05', c: 'families', rid: 'f1' })));
  // Never the private parts, only the shapes Church & Trellis writes
  await cannot(db.admin.doc('history/h9').set(v('h9', { before: { id: 'p12', medical: { allergies: 'Nuts' } } })));
  await cannot(db.admin.doc('history/h9').set(v('h9', { after: { id: 'p15', photo: 'data:x' } })));
  await cannot(db.admin.doc('history/h9').set(v('h9', { c: 'notes' })));
  await cannot(db.admin.doc('history/h9').set(v('h9', { kind: 'other' })));
  await cannot(db.admin.doc('history/h9').set(v('h9', { at: 'yesterday' })));
  await cannot(db.admin.doc('history/h9').set(v('h9', { id: 'h10' })));
  await cannot(db.admin.doc('history/h9').set(v('h9', { note: 'x' })));
  await can(db.admin.doc('history/h9').set(v('h9', { kind: 'add', before: null })));
  // Reading: Administrators and Pastors only
  await can(list(db.admin.collection('history'))); await can(list(db.pastor.collection('history')));
  await can(list(db.pastor.collection('history').where('c', '==', 'people').where('rid', '==', 'p15')));
  await cannot(list(db.member.collection('history'))); await cannot(read(db.member, 'history/h4'));
  await cannot(list(db.rosters.collection('history'))); await cannot(list(db.kids.collection('history')));
  // Deleting: Administrators only
  await cannot(db.pastor.doc('history/h2').delete()); await can(db.admin.doc('history/h2').delete());
  await cannot(read(stranger, 'history/h1')); await cannot(read(nobody, 'history/h1'));
});
console.log('Petty cash (made-up tins and amounts)');
// Martha is the church secretary, so the first Keeper (settings rosterExtra). The office tin t1 is shared by Sipho (Roster
// coordinator), Grace (Children's ministry) and Martha; Thandi (Pastor) has her own tin t2, where own-spend approval is on.
// Tim is on the Council (so is the Treasurer): he sees everything and gives second approvals, read only otherwise.
const sec = env.authenticatedContext('uid-sec', { email: 'martha@example.com', email_verified: true }).firestore();
await env.withSecurityRulesDisabled(async ctx => {
  const d = ctx.firestore();
  await d.doc('roles/martha@example.com').set({ role: 'member', personId: 'p30' });
  await d.doc('settings/church').update({ rosterExtra: ['p30'] });
  await d.doc('pettyTins/t1').set({ name: 'Office tin', kind: 'shared', users: ['p05', 'p04', 'p30'], float: 200000, low: 50000, colour: 'sage', active: true, cash: 0, steps: 0, lastEntry: '' });
  await d.doc('pettyTins/t2').set({ name: 'Thandi', kind: 'personal', users: ['p02'], float: 100000, selfApprove: true, active: true, cash: 0, steps: 0, lastEntry: '' });
});
async function peek(path) { let v = null; await env.withSecurityRulesDisabled(async c => { const x = await c.firestore().doc(path).get(); v = x.exists ? x.data() : null; }); return v; }
// Save an entry the way Store.pettySave does: the entry, the tin's running total moved with it, and the slip's photo – one write.
// off: make the total wrong by this much (to see it refused); noMove: leave the tin alone.
async function pc(d, id, e, o = {}) {
  const tin = await peek('pettyTins/' + e.tin), prev = await peek('pettyEntries/' + id), next = { date: '2026-12-01', ...e };
  const delta = Petty.effect(next) - Petty.effect(prev), b = d.batch();
  if (delta && !o.noMove) { next.step = tin.steps + 1; b.update(d.doc('pettyTins/' + e.tin), { cash: tin.cash + delta + (o.off || 0), steps: tin.steps + 1, lastEntry: id }); }
  else next.step = prev ? prev.step : 0;
  if (o.slip) b.set(d.doc('pettySlips/' + id), { data: 'data:image/jpeg;base64,AAAA', at: '2026-12-01 10:00' });
  b.set(d.doc('pettyEntries/' + id), next);
  return b.commit();
}
const was = async id => (await peek('pettyEntries/' + id));
const spend = (by, kind, x) => ({ tin: 't1', type: 'spend', kind, by, taken: 0, amount: 0, what: 'Tea and milk', category: 'Refreshments', status: 'draft', keeperOk: '', secondOk: '', ...x });
await t('petty cash: who sees the tins and entries', async () => {
  for (const d of [db.admin, sec, db.member]) { await can(read(d, 'pettyTins/t1')); await can(read(d, 'pettyTins/t2')); await can(list(d.collection('pettyTins'))); }
  await can(read(db.rosters, 'pettyTins/t1')); await cannot(read(db.rosters, 'pettyTins/t2'));   // Sipho: only the tins he uses
  await can(list(db.rosters.collection('pettyTins').where('users', 'array-contains', 'p05'))); await cannot(list(db.rosters.collection('pettyTins')));
  await can(read(db.pastor, 'pettyTins/t2')); await cannot(read(db.pastor, 'pettyTins/t1'));
  for (const d of [db.attendee, standardMember, stranger, nobody]) await cannot(read(d, 'pettyTins/t1'));
});
await t('petty cash: tins – Keepers and Administrators make them; a tin starts empty; the own-spend switch is the Administrator’s', async () => {
  const tin = { name: 'Kids tin', kind: 'shared', users: ['p04'], float: 50000, active: true, cash: 0, steps: 0, lastEntry: '' };
  await cannot(db.rosters.doc('pettyTins/t3').set(tin)); await cannot(db.member.doc('pettyTins/t3').set(tin));   // staff, the Council: no
  await cannot(sec.doc('pettyTins/t3').set({ ...tin, cash: 50000 }));                                       // never with cash in it (that is a top-up)
  await cannot(sec.doc('pettyTins/t3').set({ ...tin, selfApprove: true }));                                  // the Keeper can't switch on own-spend approval
  await cannot(sec.doc('pettyTins/t3').set({ ...tin, kind: 'personal', users: ['p04', 'p05'] }));            // a personal tin is one person's
  await can(sec.doc('pettyTins/t3').set(tin));
  await can(sec.doc('pettyTins/t3').update({ name: 'Children’s ministry tin', low: 10000 }));
  await cannot(sec.doc('pettyTins/t3').update({ cash: 99900 })); await cannot(db.admin.doc('pettyTins/t3').update({ cash: 99900, steps: 1 }));
  await cannot(sec.doc('pettyTins/t3').update({ selfApprove: true })); await can(db.admin.doc('pettyTins/t3').update({ selfApprove: false }));
  await cannot(db.admin.doc('pettyTins/t3').delete());
});
await t('petty cash: a top-up moves the running total by exactly its amount', async () => {
  const top = { tin: 't1', type: 'topup', amount: 200000, by: 'p30', status: 'approved', keeperOk: 'p30', secondOk: '' };
  await cannot(pc(db.rosters, 'e1', { ...top, by: 'p05', keeperOk: 'p05' }));   // staff don't top up
  await cannot(pc(sec, 'e1', top, { noMove: true }));                           // not without the tin's total
  await cannot(pc(sec, 'e1', top, { off: 100 }));                               // not by a different amount
  await can(pc(sec, 'e1', top));
  if ((await peek('pettyTins/t1')).cash !== 200000) throw new Error('the office tin should hold R2,000');
  await can(pc(sec, 'e2', { ...top, tin: 't2', amount: 100000 }));
});
await t('petty cash: a spend is cash or paid, and amounts are whole and sensible (rules review P3)', async () => {
  await cannot(pc(db.rosters, 'e-bad1', spend('p05', 'other')));                                                    // no other kind of spend
  await cannot(pc(db.rosters, 'e-bad2', spend('p05', 'cash', { taken: -500 })));                                    // nothing taken below zero
  await cannot(pc(db.rosters, 'e-bad3', spend('p05', 'paid', { amount: 200000000 })));                              // over R1,000,000
  await cannot(pc(db.rosters, 'e-bad4', spend('p05', 'paid', { category: 'x'.repeat(41) })));
  await can(pc(db.rosters, 'e-ok', spend('p05', 'paid')));
});
await t('petty cash: someone sharing a sign-in with a Council member is not on the Council (rules review P2)', async () => {
  await env.withSecurityRulesDisabled(c => c.firestore().doc('roles/council-spouse@example.com').set({ role: 'member', personId: 'p40', roles: ['member'], also: ['p14'] }));
  const spouse = env.authenticatedContext('uid-cs', { email: 'council-spouse@example.com', email_verified: true }).firestore();
  await cannot(list(spouse.collection('pettyEntries')));                                                             // doesn't see every entry
  await can(list(db.member.collection('pettyEntries')));                                                             // Tim, on the Council, does
});
await t('petty cash: "I took cash" – out of the tin at once, then the slip; the Keeper approves', async () => {
  await cannot(pc(db.rosters, 'e3', spend('p05', 'cash', { tin: 't2', status: 'cash-out', taken: 30000, amount: 30000 })));   // not his tin
  await cannot(pc(db.rosters, 'e3', spend('p04', 'cash', { status: 'cash-out', taken: 30000, amount: 30000 })));               // not as someone else
  await cannot(pc(db.rosters, 'e3', spend('p05', 'cash', { status: 'cash-out', taken: 300000, amount: 300000 })));             // more than is in the tin
  await cannot(pc(db.attendee, 'e3', spend('p16', 'cash', { status: 'cash-out', taken: 30000, amount: 30000 })));
  await can(pc(db.rosters, 'e3', spend('p05', 'cash', { status: 'cash-out', taken: 30000, amount: 30000 })));
  if ((await peek('pettyTins/t1')).cash !== 170000) throw new Error('R300 should have left the tin');
  const e3 = await was('e3');
  await cannot(pc(db.rosters, 'e3', { ...e3, status: 'waiting', amount: 27550, slipAt: 'x' }));                      // no photo of the slip
  await cannot(pc(db.rosters, 'e3', { ...e3, status: 'waiting', amount: 31000, slipAt: 'x' }, { slip: true }));      // more than he took
  await cannot(pc(db.rosters, 'e3', { ...e3, status: 'approved', keeperOk: 'p05', amount: 27550, slipAt: 'x' }, { slip: true }));   // can't approve it himself
  await can(pc(db.rosters, 'e3', { ...e3, status: 'waiting', amount: 27550, slipAt: 'x' }, { slip: true }));
  if ((await peek('pettyTins/t1')).cash !== 172450) throw new Error('the R24.50 change should be back in the tin');
  const w = await was('e3');
  await cannot(pc(db.rosters, 'e3', { ...w, keeperOk: 'p05', status: 'approved' }));                                // own-spend approval is off
  await cannot(pc(db.rosters, 'e3', { ...w, amount: 20000 }));                                                       // no changes once sent
  await cannot(pc(db.member, 'e3', { ...w, keeperOk: 'p14', status: 'approved' }));                                  // the Council doesn't give the first approval
  await cannot(pc(sec, 'e3', { ...w, keeperOk: 'p30', status: 'waiting' }));                                         // complete, so it must say approved
  await can(pc(sec, 'e3', { ...w, keeperOk: 'p30', status: 'approved' }));
  await cannot(pc(sec, 'e3', { ...(await was('e3')), amount: 1000 }));                                               // approved: nobody changes it
  await cannot(pc(db.admin, 'e3', { ...(await was('e3')), amount: 1000 }));
});
await t('petty cash: over R500 needs a second approver (Council member or Administrator), never the Keeper twice', async () => {
  await can(pc(db.kids, 'e4', spend('p04', 'paid', { status: 'waiting', amount: 80000, what: 'Craft supplies', slipAt: 'x' }), { slip: true }));
  const w = await was('e4');
  await cannot(pc(sec, 'e4', { ...w, keeperOk: 'p30', status: 'approved' }));                                        // the Keeper alone isn't enough
  await can(pc(sec, 'e4', { ...w, keeperOk: 'p30' }));
  const k = await was('e4');
  await cannot(pc(sec, 'e4', { ...k, secondOk: 'p30', status: 'approved' }));                                        // not the Keeper again
  await cannot(pc(db.kids, 'e4', { ...k, secondOk: 'p04', status: 'approved' }));                                    // not the spender
  await cannot(pc(db.rosters, 'e4', { ...k, secondOk: 'p05', status: 'approved' }));                                 // staff aren't second approvers
  await can(pc(db.member, 'e4', { ...k, secondOk: 'p14', status: 'approved' }));                                     // Tim, on the Council
  // "I paid": the tin is down only when the Keeper pays Grace back
  if ((await peek('pettyTins/t1')).cash !== 172450) throw new Error('an "I paid" spend leaves the tin only when paid back');
  const a = await was('e4');
  await cannot(pc(db.member, 'e4', { ...a, status: 'reimbursed', paidBy: 'p14' }));                                  // the Council is read only
  await can(pc(sec, 'e4', { ...a, status: 'reimbursed', paidBy: 'p30' }));
  if ((await peek('pettyTins/t1')).cash !== 92450) throw new Error('R800 should have been paid out');
});
await t('petty cash: approving your own spend – only where the Administrator switched it on, and only up to R500', async () => {
  await can(pc(db.pastor, 'e5', spend('p02', 'paid', { tin: 't2', status: 'waiting', amount: 10000, slipAt: 'x' }), { slip: true }));
  await can(pc(db.pastor, 'e5', { ...(await was('e5')), keeperOk: 'p02', status: 'approved' }));
  await can(pc(db.pastor, 'e6', spend('p02', 'paid', { tin: 't2', status: 'waiting', amount: 60000, slipAt: 'x' }), { slip: true }));
  await cannot(pc(db.pastor, 'e6', { ...(await was('e6')), keeperOk: 'p02' }));                                      // over R500: someone else
  await can(pc(db.kids, 'e7', spend('p04', 'paid', { status: 'waiting', amount: 1000, slipAt: 'x' }), { slip: true }));
  await cannot(pc(db.kids, 'e7', { ...(await was('e7')), keeperOk: 'p04', status: 'approved' }));                    // off on the office tin
});
await t('petty cash: a lost slip – only an Administrator approves it, with a reason; the Keeper’s own spend needs someone else', async () => {
  await can(pc(db.rosters, 'e8', spend('p05', 'cash', { status: 'cash-out', taken: 15000, amount: 15000 })));
  const c = await was('e8'), lost = { ...c, status: 'approved', keeperOk: 'p30', slipLost: { by: 'p30', reason: 'Lost at the fete', at: 'now' } };
  await cannot(pc(sec, 'e8', lost));                                                                                 // not the Keeper
  await cannot(pc(db.admin, 'e8', { ...lost, keeperOk: 'p01', slipLost: { by: 'p01', reason: '', at: 'now' } }));    // a reason is needed
  await can(pc(db.admin, 'e8', { ...lost, keeperOk: 'p01', slipLost: { by: 'p01', reason: 'Lost at the fete', at: 'now' } }));
  await can(pc(sec, 'e9', spend('p30', 'paid', { status: 'waiting', amount: 5000, slipAt: 'x' }), { slip: true }));
  await cannot(pc(sec, 'e9', { ...(await was('e9')), keeperOk: 'p30', status: 'approved' }));                       // the Keeper's own
  await can(pc(db.admin, 'e9', { ...(await was('e9')), keeperOk: 'p01', status: 'approved' }));
});
await t('petty cash: sent back with a note, sent again; voided with a reason (cash back), never one’s own', async () => {
  await can(pc(db.kids, 'e10', spend('p04', 'paid', { status: 'waiting', amount: 4000, slipAt: 'x' }), { slip: true }));
  await cannot(pc(db.rosters, 'e10', { ...(await was('e10')), status: 'sent-back', backNote: 'Retake' }));
  await cannot(pc(sec, 'e10', { ...(await was('e10')), status: 'sent-back', backNote: '' }));
  await can(pc(sec, 'e10', { ...(await was('e10')), status: 'sent-back', backNote: 'Please retake the photo' }));
  await can(pc(db.kids, 'e10', { ...(await was('e10')), status: 'waiting' }, { slip: true }));
  const before = (await peek('pettyTins/t1')).cash, e3 = await was('e3');
  await cannot(pc(db.rosters, 'e3', { ...e3, status: 'voided', voidBy: 'p05', voidReason: 'Oops' }));
  await cannot(pc(sec, 'e3', { ...e3, status: 'voided', voidBy: 'p30', voidReason: '' }));
  await can(pc(sec, 'e3', { ...e3, status: 'voided', voidBy: 'p30', voidReason: 'Recorded twice' }));
  if ((await peek('pettyTins/t1')).cash !== before + 27550) throw new Error('a voided spend no longer counts');
  await cannot(pc(sec, 'e9', { ...(await was('e9')), status: 'voided', voidBy: 'p30', voidReason: 'Mine' }));        // the Keeper's own spend
});
await t('petty cash: the running total never changes on its own; slips stay as sent; only drafts are deleted', async () => {
  for (const d of [sec, db.rosters, db.admin]) await cannot(d.doc('pettyTins/t1').update({ cash: 999999, steps: (await peek('pettyTins/t1')).steps + 1, lastEntry: 'e1' }));
  await can(read(db.kids, 'pettySlips/e10')); await can(read(db.member, 'pettySlips/e10')); await can(read(sec, 'pettySlips/e10'));
  await cannot(read(db.rosters, 'pettySlips/e10')); await cannot(read(db.attendee, 'pettySlips/e10'));
  await cannot(db.kids.doc('pettySlips/e10').set({ data: 'data:image/jpeg;base64,BBBB', at: 'later' }));            // sent: the photo stays
  await cannot(db.kids.doc('pettySlips/e10').set({ data: 'x'.repeat(400001), at: 'x' }));
  await can(pc(db.rosters, 'e11', spend('p05', 'paid', {}), { slip: true }));
  await cannot(db.kids.doc('pettyEntries/e11').delete()); await cannot(db.admin.doc('pettyEntries/e4').delete()); await cannot(db.kids.doc('pettyEntries/e10').delete());
  const b = db.rosters.batch(); b.delete(db.rosters.doc('pettySlips/e11')); b.delete(db.rosters.doc('pettyEntries/e11')); await can(b.commit());
  await can(list(db.rosters.collection('pettyEntries').where('by', '==', 'p05'))); await cannot(list(db.rosters.collection('pettyEntries')));
  await can(list(db.member.collection('pettyEntries'))); await cannot(read(db.attendee, 'pettyEntries/e4')); await cannot(read(db.pastor, 'pettyEntries/e4'));
  const tin = await peek('pettyTins/t1'), entries = []; await env.withSecurityRulesDisabled(async c => { (await c.firestore().collection('pettyEntries').get()).forEach(x => entries.push(x.data())); });
  if (tin.cash !== Petty.cashIn(entries, 't1')) throw new Error('the running total should equal the sum of the entries');
});
await t('petty cash: closing a month – only a Keeper, with the count; a difference comes with its adjustment', async () => {
  await env.withSecurityRulesDisabled(async c => { await c.firestore().doc('pettyTins/t3').set({ name: 'Hall tin', kind: 'shared', users: ['p05', 'p30'], float: 50000, active: true, cash: 0, steps: 0, lastEntry: '' }); });
  await can(pc(sec, 'm1', { tin: 't3', type: 'topup', amount: 50000, by: 'p30', status: 'approved', keeperOk: 'p30', secondOk: '', date: '2026-10-20' }));
  await can(pc(db.rosters, 'm2', spend('p05', 'cash', { tin: 't3', status: 'cash-out', taken: 6000, amount: 6000, date: '2026-10-22' })));
  // The way Store.pettyClose does it: the month's record, the tin's closedTo and (when the count differs) the adjustment - one write
  const close = (d, month, counted, o = {}) => {
    const b = d.batch(), expected = o.expected ?? 44000, diff = counted - expected;
    const rec = { tin: 't3', month, expected, counted, difference: diff, closedBy: o.by || 'p30', closedAt: 'now', note: o.note ?? '' };
    if (o.adjust) {
      rec.adjust = o.adjust;
      b.set(d.doc('pettyEntries/' + o.adjust), { tin: 't3', type: 'adjust', kind: diff < 0 ? 'short' : 'over', amount: Math.abs(diff), what: '', category: '', date: o.adjDate || '2026-11-03',
        by: o.by || 'p30', status: 'waiting', keeperOk: '', secondOk: '', note: o.note ?? '', month, step: 0 });
    }
    if (!o.noMonth) b.set(d.doc('pettyMonths/t3_' + month), rec);
    if (!o.noTin) b.update(d.doc('pettyTins/t3'), { closedTo: month });
    return b.commit();
  };
  await cannot(close(db.rosters, '2026-10', 44000, { by: 'p05' }));                                                  // staff don't close
  await cannot(close(db.admin, '2026-10', 44000, { by: 'p01' }));                                                    // nor an Administrator who isn't a Keeper
  await cannot(close(sec, '2026-10', 44000, { noMonth: true }));                                                     // closedTo moves only with the month's record
  await cannot(close(sec, '2026-10', 44000, { noTin: true }));                                                       // and the record only with closedTo
  await cannot(close(sec, '2026-10', 40000, { expected: 40000 }));                                                   // expected is the tin's real total
  const why = 'Short R40 - cannot account for it';
  await cannot(close(sec, '2026-10', 40000, { note: why }));                                                         // a difference needs its adjustment
  await cannot(close(sec, '2026-10', 40000, { adjust: 'a1', note: '' }));                                            // and a reason
  await cannot(close(sec, '2026-10', 40000, { adjust: 'a1', note: why, adjDate: '2026-10-31' }));                    // dated after the month, not in it
  await can(close(sec, '2026-10', 40000, { adjust: 'a1', note: why }));
  const tin = await peek('pettyTins/t3');
  if (tin.closedTo !== '2026-10' || tin.cash !== 44000) throw new Error('closed, and the cash moves only when the adjustment is approved');
  await cannot(close(sec, '2026-10', 44000));                                                                        // only once
  await cannot(sec.doc('pettyTins/t3').update({ closedTo: '2026-09' }));                                             // never back
  await cannot(pc(sec, 'a2', { tin: 't3', type: 'adjust', kind: 'over', amount: 1000, by: 'p30', status: 'waiting', keeperOk: '', secondOk: '', note: 'Found R10', month: '2026-11', date: '2026-11-04' }));   // not on its own
  // The adjustment: an Administrator who didn't record it approves it (not the Keeper, not the Council); then the tin holds what was counted
  const a1 = await was('a1');
  await cannot(pc(sec, 'a1', { ...a1, keeperOk: 'p30', status: 'approved' }));
  await cannot(pc(db.member, 'a1', { ...a1, keeperOk: 'p14', status: 'approved' }));
  await cannot(pc(sec, 'a1', { ...a1, status: 'sent-back', backNote: 'Count again' }));
  await can(pc(db.admin, 'a1', { ...a1, keeperOk: 'p01', status: 'approved' }));
  if ((await peek('pettyTins/t3')).cash !== 40000) throw new Error('the approved shortage should leave R400 in the tin');
});
await t('petty cash: a closed month is locked; a second person confirms it, never the Keeper who closed it', async () => {
  await cannot(pc(db.rosters, 'm3', spend('p05', 'paid', { tin: 't3', date: '2026-10-30' })));                        // nothing dated in it
  await cannot(pc(sec, 'm4', { tin: 't3', type: 'topup', amount: 1000, by: 'p30', status: 'approved', keeperOk: 'p30', secondOk: '', date: '2026-09-30' }));   // or before it
  await can(pc(db.rosters, 'm3', spend('p05', 'paid', { tin: 't3', date: '2026-11-02' })));
  const m2 = await was('m2');
  await cannot(pc(db.rosters, 'm2', { ...m2, status: 'waiting', amount: 5000, slipAt: 'x' }, { slip: true }));         // its entries don't change
  await cannot(pc(sec, 'm2', { ...m2, status: 'voided', voidBy: 'p30', voidReason: 'Twice' }));                       // nor are voided
  const mo = db => db.doc('pettyMonths/t3_2026-10');
  await can(read(db.member, 'pettyMonths/t3_2026-10')); await can(read(sec, 'pettyMonths/t3_2026-10')); await can(read(db.admin, 'pettyMonths/t3_2026-10'));
  await cannot(read(db.rosters, 'pettyMonths/t3_2026-10')); await cannot(read(db.attendee, 'pettyMonths/t3_2026-10'));
  await cannot(mo(sec).update({ confirmedBy: { by: 'p30', at: 'now' } }));                                            // the Keeper who closed it
  await cannot(mo(db.rosters).update({ confirmedBy: { by: 'p05', at: 'now' } }));                                     // staff
  await cannot(mo(db.member).update({ confirmedBy: { by: 'p01', at: 'now' } }));                                      // as someone else
  await cannot(mo(db.member).update({ confirmedBy: { by: 'p14', at: 'now' }, counted: 44000 }));                      // nothing else changes
  await can(mo(db.member).update({ confirmedBy: { by: 'p14', at: 'now' } }));                                         // Tim, on the Council (the Treasurer would)
  await cannot(mo(db.admin).update({ confirmedBy: { by: 'p01', at: 'later' } }));                                     // only once
  await cannot(mo(sec).delete());
});
// Stage 3: a transfer between tins, saved the way Store.pettySave does – on approval both tins' running totals move in the same
// write (one step each; the entry's step points at its tin, toStep at the other). noTo: leave the other tin alone; off: get it wrong.
async function tf(d, id, e, o = {}) {
  const prev = await peek('pettyEntries/' + id), next = { date: '2026-12-01', what: '', category: '', ...e, step: prev ? prev.step : 0, toStep: prev ? prev.toStep : 0 };
  const delta = Petty.effect(next) - Petty.effect(prev), b = d.batch();
  if (delta && !o.noMove) {
    const from = await peek('pettyTins/' + next.tin), to = await peek('pettyTins/' + next.toTin);
    next.step = from.steps + 1; next.toStep = to.steps + 1;
    b.update(d.doc('pettyTins/' + next.tin), { cash: from.cash + delta, steps: from.steps + 1, lastEntry: id });
    if (!o.noTo) b.update(d.doc('pettyTins/' + next.toTin), { cash: to.cash - delta + (o.off || 0), steps: to.steps + 1, lastEntry: id });
  }
  b.set(d.doc('pettyEntries/' + id), next);
  return b.commit();
}
const move = x => ({ tin: 't1', toTin: 't2', type: 'transfer', amount: 20000, by: 'p30', status: 'waiting', keeperOk: '', secondOk: '', note: 'Cash for the youth camp', ...x });
await t('petty cash: a transfer – a Keeper or Administrator records it, with a reason; it waits and moves nothing yet', async () => {
  const t1 = (await peek('pettyTins/t1')).cash, t2 = (await peek('pettyTins/t2')).cash;
  await cannot(tf(db.rosters, 'x1', move({ by: 'p05' })));                                                         // staff don't move cash
  await cannot(tf(db.member, 'x1', move({ by: 'p14' })));                                                          // nor the Council
  await cannot(tf(sec, 'x1', move({ by: 'p05' })));                                                                // not as someone else
  await cannot(tf(sec, 'x1', move({ note: '' })));                                                                 // a reason is needed
  await cannot(tf(sec, 'x1', move({ toTin: 't1' })));                                                              // not to the same tin
  await cannot(tf(sec, 'x1', move({ toTin: 'nowhere' })));                                                         // nor to a tin that isn't there
  await cannot(tf(sec, 'x1', move({ status: 'approved', keeperOk: 'p30' })));                                      // never approved by whoever records it
  await cannot(tf(sec, 'x1', move({ kind: 'cash', taken: 20000 })));                                               // a transfer is not a spend
  await cannot(tf(sec, 'x1', move({ toTin: 't3', date: '2026-10-15' })));                                          // not into a closed month
  await cannot(tf(sec, 'x1', move({ tin: 't3', toTin: 't1', date: '2026-10-20' })));                               // nor out of one
  await cannot(pc(sec, 'x1', { tin: 't1', type: 'topup', amount: 1000, by: 'p30', status: 'approved', keeperOk: 'p30', secondOk: '', toTin: 't2' }));   // only transfers go somewhere
  await can(tf(sec, 'x1', move()));
  if ((await peek('pettyTins/t1')).cash !== t1 || (await peek('pettyTins/t2')).cash !== t2) throw new Error('nothing moves while a transfer waits');
  await can(read(db.member, 'pettyEntries/x1')); await cannot(read(db.rosters, 'pettyEntries/x1')); await cannot(read(db.pastor, 'pettyEntries/x1'));
});
await t('petty cash: a transfer is approved by someone else; then both tins move together, by exactly its amount', async () => {
  const w = await was('x1'), t1 = (await peek('pettyTins/t1')).cash, t2 = (await peek('pettyTins/t2')).cash;
  await cannot(tf(sec, 'x1', { ...w, keeperOk: 'p30', status: 'approved' }));                                      // not the Keeper who recorded it
  await cannot(tf(db.member, 'x1', { ...w, keeperOk: 'p14', status: 'approved' }));                                // the Council doesn't give the first approval
  await cannot(tf(db.rosters, 'x1', { ...w, keeperOk: 'p05', status: 'approved' }));                               // nor staff
  await cannot(tf(db.admin, 'x1', { ...w, keeperOk: 'p01', status: 'approved' }, { noTo: true }));                  // both tins, or neither
  await cannot(tf(db.admin, 'x1', { ...w, keeperOk: 'p01', status: 'approved' }, { noMove: true }));
  await cannot(tf(db.admin, 'x1', { ...w, keeperOk: 'p01', status: 'approved' }, { off: 100 }));                    // by exactly its amount
  await cannot(tf(db.admin, 'x1', { ...w, keeperOk: 'p01', status: 'waiting' }));                                  // complete, so it must say approved
  await cannot(tf(db.admin, 'x1', { ...w, keeperOk: 'p01', status: 'approved', toTin: 't3' }));                    // where it goes doesn't change
  await cannot(tf(db.admin, 'x1', { ...w, keeperOk: 'p01', status: 'approved', amount: 25000 }));                  // nor how much
  await can(tf(db.admin, 'x1', { ...w, keeperOk: 'p01', status: 'approved' }));
  if ((await peek('pettyTins/t1')).cash !== t1 - 20000 || (await peek('pettyTins/t2')).cash !== t2 + 20000) throw new Error('R200 should have moved from the office tin to Thandi’s');
  const a = await was('x1');
  await cannot(tf(db.admin, 'x1', { ...a, status: 'voided', voidBy: 'p01', voidReason: 'Wrong tin' }));            // approved: moved back with another transfer instead
  await cannot(tf(sec, 'x1', { ...a, note: 'Changed' }));
  const s2 = (await peek('pettyTins/t2')).steps;                                                                  // the other tin's total moves only with its entry
  await cannot(sec.doc('pettyTins/t2').update({ cash: 999999, steps: s2 + 1, lastEntry: 'x1' }));
  const entries = []; await env.withSecurityRulesDisabled(async c => { (await c.firestore().collection('pettyEntries').get()).forEach(x => entries.push(x.data())); });
  for (const id of ['t1', 't2']) if ((await peek('pettyTins/' + id)).cash !== Petty.cashIn(entries, id)) throw new Error(id + ': the running total should equal the sum of the entries, transfers in and out');
});
await t('petty cash: a transfer over R500 needs a second approver; one waiting may be voided; never below zero', async () => {
  await can(tf(db.admin, 'x2', move({ tin: 't2', toTin: 't1', amount: 60000, by: 'p01', note: 'Back to the office' })));
  const w = await was('x2');
  await cannot(tf(sec, 'x2', { ...w, keeperOk: 'p30', status: 'approved' }));                                      // the Keeper alone isn't enough
  await can(tf(sec, 'x2', { ...w, keeperOk: 'p30' }));
  const k = await was('x2');
  await cannot(tf(sec, 'x2', { ...k, secondOk: 'p30', status: 'approved' }));                                      // not the Keeper again
  await cannot(tf(db.admin, 'x2', { ...k, secondOk: 'p01', status: 'approved' }));                                 // not whoever recorded it
  await cannot(tf(db.rosters, 'x2', { ...k, secondOk: 'p05', status: 'approved' }));                               // staff aren't second approvers
  await can(tf(db.member, 'x2', { ...k, secondOk: 'p14', status: 'approved' }));                                   // Tim, on the Council
  await can(tf(sec, 'x3', move({ amount: 900000, note: 'Too much' })));                                            // recorded (the app would refuse it first)
  await cannot(tf(db.admin, 'x3', { ...(await was('x3')), keeperOk: 'p01', status: 'approved' }));                 // but never approved below zero
  await cannot(tf(db.rosters, 'x3', { ...(await was('x3')), status: 'voided', voidBy: 'p05', voidReason: 'No' }));  // staff don't void
  await can(tf(sec, 'x3', { ...(await was('x3')), status: 'voided', voidBy: 'p30', voidReason: 'Typed the wrong amount' }));   // its Keeper may, while it waits
});
await t('petty cash: own-spend approval per tin – only Administrators and the Rector; a tin can allow it or refuse it; off by default', async () => {
  await cannot(sec.doc('pettyTins/t1').update({ selfApprove: true })); await cannot(db.member.doc('pettyTins/t1').update({ selfApprove: true }));
  await cannot(db.kids.doc('pettyTins/t1').update({ selfApprove: true }));
  await can(db.admin.doc('pettyTins/t1').update({ selfApprove: true }));                                            // allowed on this tin, though the church's is off
  await can(pc(db.kids, 'e7', { ...(await was('e7')), keeperOk: 'p04', status: 'approved' }));
  await can(db.admin.doc('settings/church').update({ pettySelfApprove: true }));
  await can(db.admin.doc('pettyTins/t2').update({ selfApprove: false }));                                           // not on this tin, though the church's is on
  await can(pc(db.pastor, 'e12', spend('p02', 'paid', { tin: 't2', status: 'waiting', amount: 1000, slipAt: 'x' }), { slip: true }));
  await cannot(pc(db.pastor, 'e12', { ...(await was('e12')), keeperOk: 'p02', status: 'approved' }));
  await can(db.admin.doc('pettyTins/t2').update({ selfApprove: firebase.firestore.FieldValue.delete() }));          // back to following the church (on)
  await can(pc(db.pastor, 'e12', { ...(await was('e12')), keeperOk: 'p02', status: 'approved' }));
  await can(db.admin.doc('settings/church').update({ pettySelfApprove: false }));                                   // the church's off: so is a tin that follows it
  await can(pc(db.pastor, 'e13', spend('p02', 'paid', { tin: 't2', status: 'waiting', amount: 1000, slipAt: 'x' }), { slip: true }));
  await cannot(pc(db.pastor, 'e13', { ...(await was('e13')), keeperOk: 'p02', status: 'approved' }));
  await env.withSecurityRulesDisabled(c => c.firestore().doc('settings/church').update({ seniorPastorId: 'p03' }));
  await can(settingsPastor.doc('pettyTins/t1').update({ selfApprove: false }));                                     // Andile, now the Rector
  await cannot(settingsPastor.doc('pettyTins/t1').update({ selfApprove: true, name: 'Renamed' }));                 // that switch and nothing else
  await env.withSecurityRulesDisabled(c => c.firestore().doc('settings/church').update({ seniorPastorId: firebase.firestore.FieldValue.delete() }));
  await cannot(settingsPastor.doc('pettyTins/t1').update({ selfApprove: true }));                                   // no longer the Rector
});
// Messages about petty cash (js/petty.js notices; worked out on the reader's phone from step 2b of one shape for notes) and the names kept with the records (pettyNames)
await env.withSecurityRulesDisabled(async c => {
  const d = c.firestore(), e = x => ({ tin: 't1', type: 'spend', kind: 'paid', taken: 0, what: 'Tea', category: 'Refreshments', date: '2026-12-01', step: 0, secondOk: '', keeperOk: '', ...x });
  await d.doc('people/p01').update({ appRole: 'admin' });
  await d.doc('pettyEntries/nw1').set(e({ by: 'p05', status: 'waiting', amount: 10000 }));
  await d.doc('pettyEntries/nw2').set(e({ by: 'p04', status: 'waiting', amount: 80000, keeperOk: 'p30' }));
  await d.doc('pettyEntries/nw3').set(e({ by: 'p05', status: 'approved', amount: 10000, keeperOk: 'p30' }));
  await d.doc('pettyEntries/nw4').set(e({ by: 'p05', status: 'sent-back', amount: 10000, backNote: 'Retake the photo', decidedAt: '2026-12-02 10:15' }));
  await d.doc('pettyTins/t9').set({ name: 'Low tin', kind: 'personal', users: ['p05'], float: 100000, low: 50000, active: true, cash: 1000, steps: 4, lastEntry: '' });
});
const note = (d, id, from, to, about, petty, x) => d.doc('messages/' + id).set({ kind: 'direct', groupId: '', audience: '', about: 'petty', aboutId: about, petty, title: 'Petty cash', body: 'Words',
  fromId: from, fromName: 'Someone', to: [to], deliveredBy: [from], readBy: [from], ...(x || {}) });
await t('petty cash messages: worked out on the reader’s phone (js/notes.js) – each one the rules once accepted is now refused', async () => {
  // Every note below was accepted before step 2b of one shape for notes
  await cannot(note(db.rosters, 'petty_nw1_waiting_p30', 'p05', 'p30', 'nw1', 'waiting'));                    // the spender to a Keeper
  await cannot(note(db.rosters, 'petty_nw1_waiting_p01', 'p05', 'p01', 'nw1', 'waiting'));                    // …or an Administrator
  await cannot(note(sec, 'petty_nw2_second_p14', 'p30', 'p14', 'nw2', 'second'));                              // a second approver asked
  await cannot(note(sec, 'petty_nw2_second_p01', 'p30', 'p01', 'nw2', 'second'));
  await cannot(note(sec, 'petty_nw3_approved_p05', 'p30', 'p05', 'nw3', 'approved'));                          // the spender told
  await cannot(note(sec, 'petty_nw4_back_202612021015_p05', 'p30', 'p05', 'nw4', 'back'));
  await cannot(note(db.rosters, 'petty_t9_low4_p30', 'p05', 'p30', 't9', 'low'));                              // a low tin
  // Nor under another id, nor without the petty field: the petty_ ids are kept, and about petty is no longer a kind of message
  await cannot(note(db.rosters, 'x_nw1_waiting_p30', 'p05', 'p30', 'nw1', 'waiting'));
  await cannot(db.rosters.doc('messages/x_petty_nw1').set({ kind: 'direct', groupId: '', audience: '', about: 'petty', aboutId: 'nw1', title: 'Petty cash', body: 'Words',
    fromId: 'p05', fromName: 'Someone', to: ['p30'], deliveredBy: ['p05'], readBy: ['p05'] }));
  await cannot(db.rosters.doc('messages/petty_nw1_x').set({ kind: 'office', groupId: '', audience: '', title: '', body: 'Words', fromId: 'p05', fromName: 'Someone', to: [], deliveredBy: ['p05'], readBy: ['p05'] }));
  await can(db.rosters.doc('messages/x_office_p05').set({ kind: 'office', groupId: '', audience: '', title: '', body: 'Words', fromId: 'p05', fromName: 'Someone', to: [], deliveredBy: ['p05'], readBy: ['p05'] }));   // the same under any other id
  // A petty cash note stored before step 2b is still read by the person it went to, who may mark it read; not by someone else
  await env.withSecurityRulesDisabled(c => c.firestore().doc('messages/petty_nw3_approved_p05').set({ kind: 'direct', groupId: '', audience: '', about: 'petty', aboutId: 'nw3', petty: 'approved',
    title: 'Petty cash', body: 'Open Petty cash to see it.', fromId: 'p30', fromName: 'Someone', to: ['p05'], deliveredBy: ['p30'], readBy: ['p30'] }));
  await can(read(db.rosters, 'messages/petty_nw3_approved_p05')); await can(db.rosters.doc('messages/petty_nw3_approved_p05').update({ readBy: ['p30', 'p05'] }));
  await cannot(read(db.kids, 'messages/petty_nw3_approved_p05'));
});
await t('petty cash names: a person writes their own, a Keeper anyone’s; those who see every entry read them', async () => {
  await can(db.rosters.doc('pettyNames/p05').set({ name: 'Sipho Dlamini', updatedAt: 'x' }));
  await cannot(db.rosters.doc('pettyNames/p04').set({ name: 'Somebody else' }));
  await can(sec.doc('pettyNames/p04').set({ name: 'Grace' }));
  await cannot(sec.doc('pettyNames/p06').set({ name: 'Grace', note: 'more' }));                                // only a name
  await cannot(sec.doc('pettyNames/p06').set({ name: '' }));
  await can(read(db.member, 'pettyNames/p04')); await can(list(db.member.collection('pettyNames')));             // the Council
  await cannot(read(db.kids, 'pettyNames/p05')); await can(read(db.kids, 'pettyNames/p04'));                   // others: only their own
  await cannot(sec.doc('pettyNames/p04').delete()); await can(db.admin.doc('pettyNames/p04').delete());
});
await t('petty cash: only Administrators and the Rector change the level, the own-spend switch and the Keepers', async () => {
  await cannot(settingsPastor.doc('settings/church').update({ pettyLevel: 100000 }));
  await cannot(settingsPastor.doc('settings/church').update({ keepers: { petty: ['p03'] } }));
  await cannot(sec.doc('settings/church').update({ pettySelfApprove: true }));
  await can(db.admin.doc('settings/church').update({ pettyLevel: 60000 }));
  await env.withSecurityRulesDisabled(c => c.firestore().doc('settings/church').update({ seniorPastorId: 'p03' }));
  await can(settingsPastor.doc('settings/church').update({ pettySelfApprove: true }));                              // Andile is now the Rector
  await cannot(settingsPastor.doc('settings/church').update({ pettySelfApprove: false, churchName: 'Other' }));
  await env.withSecurityRulesDisabled(c => c.firestore().doc('settings/church').update({ seniorPastorId: firebase.firestore.FieldValue.delete(),
    pettyLevel: firebase.firestore.FieldValue.delete(), pettySelfApprove: firebase.firestore.FieldValue.delete(), rosterExtra: firebase.firestore.FieldValue.delete() }));
});
await t('the parts not built yet (Subscription records) are closed to everyone', async () => {
  for (const c of ['subscription/church']) {
    await cannot(db.admin.doc(c).set({ a: 1 })); await cannot(read(db.admin, c)); await cannot(read(db.member, c));
  }
});
console.log('Download only what changed (roadmap 032)');
await t('a change time (_at) must be the server’s own time; saving without one still works (older apps)', async () => {
  await can(db.admin.doc('families/f-at').set({ name: 'At family' }));                                         // stamped by the wrapper
  await cannot(RAW.set.call(db.admin.doc('families/f-at'), { name: 'At family', _at: new Date(0) }));            // a time chosen by the phone
  await can(RAW.set.call(db.admin.doc('families/f-at'), { name: 'At family, no stamp' }));
  await can(db.member.doc('people/p14').update({ mobile: '0820000000' }));                                      // a member's own change, with its stamp
  await cannot(RAW.update.call(db.member.doc('people/p14'), { mobile: '0820000001', _at: new Date(0) }));
});
await t('an Administrator’s app may add a change time and nothing else (older records); someone the record isn’t for may not', async () => {
  await env.withSecurityRulesDisabled(c => RAW.set.call(c.firestore().doc('messages/m-at'), { kind: 'staff', fromId: 'p02', fromName: 'Thandi', to: ['p14'], body: 'Hi', readBy: [], deliveredBy: [] }));
  await cannot(RAW.update.call(db.attendee.doc('messages/m-at'), { _at: stampNow() }));            // not sent to them
  await can(RAW.update.call(db.member.doc('messages/m-at'), { _at: stampNow() }));                 // its recipient (as when marking it read): only the server's time
  await cannot(RAW.update.call(db.member.doc('messages/m-at'), { _at: stampNow(), body: 'Changed' }));
  await can(RAW.update.call(db.admin.doc('messages/m-at'), { _at: stampNow() }));
  await cannot(RAW.update.call(db.admin.doc('messages/m-at'), { _at: stampNow(), body: 'Changed' }));
});
await t('deleted-record notes: only with a real delete, only list and id, read only by people who may read the whole list (G1, G2)', async () => {
  const note = (d, t, c, id, extra) => RAW.set.call(d.doc(t + '/' + c + '~' + id), Object.assign({ c, id, _at: stampNow() }, extra || {}));
  const del = (d, path) => { const [c, id] = path.split('/'), b = d.batch(); RAW.bdelete.call(b, d.doc(path)); RAW.bset.call(b, d.doc(GONE_TIER[c] + '/' + c + '~' + id), { c, id, _at: stampNow() }); return b.commit(); };
  await env.withSecurityRulesDisabled(async c => {
    await RAW.set.call(c.firestore().doc('skills/sk-at'), { personId: 'p14', positionId: 'x' });
    await RAW.set.call(c.firestore().doc('officeNotes/p14'), { entries: [] });
    await RAW.set.call(c.firestore().doc('teams/tm-at'), { name: 'Tea' });
  });
  await cannot(note(db.rosters, 'goneStaff', 'skills', 'sk-at'));            // it still exists
  await cannot(note(db.member, 'goneStaff', 'skills', 'never-was'));         // nothing was deleted: no made-up notes
  await can(del(db.rosters, 'skills/sk-at'));                                // deleted with its note in one write
  await can(del(db.pastor, 'officeNotes/p14'));
  await can(del(db.rosters, 'teams/tm-at'));
  // A person's own "no" to the directory on a phone that isn't given these lists (js/store.js outUnseen): their own entry with its note –
  // an attendee too, who may read neither the directory nor the staff's notes – and never someone else's
  await env.withSecurityRulesDisabled(async c => {
    for (const l of ['directory', 'names', 'contacts']) await RAW.set.call(c.firestore().doc(l + '/p16'), l === 'contacts' ? { shareAddress: '1 Oak St' } : { firstName: 'Hope', lastName: 'Visitor', preferredName: '' });
  });
  for (const l of ['directory', 'names', 'contacts']) { await cannot(del(db.member, l + '/p16')); await can(del(db.attendee, l + '/p16')); }
  await cannot(read(db.attendee, 'goneStaff/contacts~p16')); await can(read(db.rosters, 'goneStaff/contacts~p16'));
  await cannot(RAW.set.call(db.rosters.doc('gone/officeNotes~p14'), { c: 'officeNotes', id: 'p14', _at: stampNow() }));   // not in the public place
  // Who reads which place
  await can(read(db.attendee, 'gone/teams~tm-at')); await can(list(db.member.collection('gone')));
  await cannot(read(db.member, 'goneStaff/skills~sk-at')); await cannot(list(db.attendee.collection('goneStaff')));
  await can(read(db.rosters, 'goneStaff/skills~sk-at')); await can(list(db.kids.collection('goneStaff')));
  await cannot(read(db.rosters, 'goneOffice/officeNotes~p14')); await cannot(read(db.member, 'goneOffice/officeNotes~p14'));
  await can(read(db.pastor, 'goneOffice/officeNotes~p14')); await can(list(db.admin.collection('goneOffice')));
  await cannot(read(stranger, 'gone/teams~tm-at'));
  // A note never holds anything else, its id matches, and only Administrators clear them
  await env.withSecurityRulesDisabled(c => RAW.set.call(c.firestore().doc('skills/sk-2'), { personId: 'p14', positionId: 'x' }));
  { const b = db.rosters.batch(); RAW.bdelete.call(b, db.rosters.doc('skills/sk-2')); RAW.bset.call(b, db.rosters.doc('goneStaff/skills~sk-2'), { c: 'skills', id: 'sk-2', _at: stampNow(), name: 'Tim' }); await cannot(b.commit()); }
  { const b = db.rosters.batch(); RAW.bdelete.call(b, db.rosters.doc('skills/sk-2')); RAW.bset.call(b, db.rosters.doc('goneStaff/skills~other'), { c: 'skills', id: 'sk-2', _at: stampNow() }); await cannot(b.commit()); }
  { const b = db.rosters.batch(); RAW.bdelete.call(b, db.rosters.doc('skills/sk-2')); RAW.bset.call(b, db.rosters.doc('goneStaff/skills~sk-2'), { c: 'skills', id: 'sk-2', _at: new Date(0) }); await cannot(b.commit()); }
  await cannot(db.member.doc('gone/teams~tm-at').delete()); await can(db.admin.doc('gone/teams~tm-at').delete());
  await can(list(db.admin.collection('people').where('_at', '>', firebase.firestore.Timestamp.fromMillis(0))));   // "changed since" on a whole list
});
await t('a change time must be the server’s also where only some fields may change (G3)', async () => {
  await cannot(RAW.update.call(db.member.doc('people/p14'), { mobile: '0820000002', _at: 1 }));
  await can(RAW.update.call(db.member.doc('people/p14'), { mobile: '0820000003', _at: stampNow() }));
});

// The Library's reviews and scores (tests/rules-library.mjs; the same checks run against the copy in tests/fake-firebase.js).
// Before the rostering checks, which seed their own church settings.
console.log('Library reviews and scores');
await library({ t, can, cannot, at: stampNow, inc: n => firebase.firestore.FieldValue.increment(n), del: () => firebase.firestore.FieldValue.delete(),
  fp: (...segs) => new firebase.firestore.FieldPath(...segs), as: { admin: as('admin') }, nobody, peek, keep: KEEP,
  user: email => env.authenticatedContext('uid-' + email, { email, email_verified: true }).firestore(),
  seed: docs => env.withSecurityRulesDisabled(async ctx => { for (const p of Object.keys(docs)) { const ref = ctx.firestore().doc(p); await (docs[p] === null ? ref.delete() : ref.set(docs[p])); } }) });

// Email to a group (js/mailout.js, js/store.js mail…; POPIA "Group email"): a send, its lists and its file; who may be emailed; the look before
// sending; and the link that stops the emails without signing in. Its own made-up people and records (ids starting gm).
console.log('Email to a group');
{
  const seed = docs => env.withSecurityRulesDisabled(async ctx => { for (const p of Object.keys(docs)) await ctx.firestore().doc(p).set(docs[p]); });
  const user = email => env.authenticatedContext('uid-' + email, { email, email_verified: true }).firestore();
  const now = () => firebase.firestore.FieldValue.serverTimestamp(), del = () => firebase.firestore.FieldValue.delete();
  const KEY = 'abcdefghijklmnopqrst-_', OTHER = 'ABCDEFGHIJKLMNOPQRST-_', mail = n => 'gm' + n + '@example.com';
  const send = (by, more) => Object.assign({ kind: 'group', subject: 'Sunday', text: 'Hello {firstName}', lang: 'en', group: { kind: 'serving', id: '', name: 'Everyone who serves' }, by, byName: 'Made-up',
    n: 2, of: 3, file: null, status: 'waiting', why: '', sent: 0, fail: [], days: {}, cur: '', createdAt: '2026-12-24T10:00:00.000Z' }, more);
  const hers = (by, more) => send(by, Object.assign({ rc: true, status: 'asked' }, more));
  const toList = (...ns) => ({ list: ns.map(n => ({ i: 'gm' + n, e: mail(n), n: 'Made-up', k: 'gmc' + n + '.' + KEY })), e: ns.map(mail) });
  const line = (n, more) => Object.assign({ personId: 'gm' + n, purpose: 'Email', given: true, date: '2026-01-01', method: 'Paper connect card', k: KEY }, more);
  const noKey = line(3); delete noKey.k;
  await seed({
    'roles/gm-rose@example.com': { role: 'rosters', personId: 'gmrose' }, 'roles/gm-ray@example.com': { role: 'rosters', personId: 'gmray', also: ['gmjo'] },
    'mailOut/gmadmin': send('p01'), 'mailOut/gmadmin/to/0': toList(1, 2), 'mailOut/gmadmin/file/0': { data: 'QUJD' },
    'mailOut/gmrose': hers('gmrose'), 'mailOut/gmrose/to/0': toList(1), 'mailOut/gmrose/file/0': { data: 'QUJD' }, 'mailOut/gmray': hers('gmray'),
    'mailRoll/all': { k: { gm1: 'gmc1.' + KEY }, e: Array.from({ length: 600 }, (_, n) => mail(n + 1)), at: '2026-12-24T09:00:00.000Z', by: 'p01' },
    'consents/gmc1': line(1), 'consents/gmc2': line(2), 'consents/gmc3': noKey, 'consents/gmc4': line(4, { withdrawnAt: '2026-12-01' }), 'consents/gmc5': line(5, { purpose: 'SMS' }),
    'consents/gmc6': line(6, { purpose: 'Weekly Church Notices (via Email)' }), 'consents/gmc7': line(7, { k: 'short' }), 'consents/gmc8': line(8, { personId: 'p14' }), 'consents/gmc9': line(9), 'consents/gmc10': line(10)
  });
  const rose = user('gm-rose@example.com'), ray = user('gm-ray@example.com'), nobody = env.unauthenticatedContext().firestore();
  const OUTSIDE = [['Children’s ministry', db.kids], ['a member', db.member], ['an attendee', db.attendee], ['someone not signed in', nobody]];
  const M = (d, p) => d.doc('mailOut/' + p);

  await t('group email: an Administrator and a Pastor make, read, change and delete sends, lists and files', async () => {
    for (const [who, d] of [['a', db.admin], ['p', db.pastor]]) {
      const id = 'gmx' + who;
      await can(M(d, id).set(send(who === 'a' ? 'p01' : 'p02', { status: 'asked' }))); await can(M(d, id + '/to/0').set(toList(1, 2))); await can(M(d, id + '/file/0').set({ data: 'QUJD' }));
      await can(M(d, id).update({ status: 'waiting' })); await can(M(d, id + '/to/0').update(toList(2)));
      await can(list(d.collection('mailOut'))); await can(list(d.collection('mailOut').where('status', 'in', ['waiting', 'sending']))); await can(list(d.collection('mailOut/' + id + '/to'))); await can(M(d, id + '/file/0').get());
      await can(M(d, id + '/to/0').delete()); await can(M(d, id + '/file/0').delete()); await can(M(d, id).delete());
      await can(M(d, 'gmrose').get()); await can(M(d, 'gmrose/to/0').get());   // and see a Roster coordinator's
    }
  });
  await t('group email: the robot reads, notes what went and deletes a list; it changes nothing else', async () => {
    await can(M(robotDb, 'gmadmin').get()); await can(M(robotDb, 'gmadmin/to/0').get()); await can(M(robotDb, 'gmadmin/file/0').get()); await can(list(robotDb.collection('mailOut/gmadmin/to')));
    await can(list(robotDb.collection('mailOut').where('status', 'in', ['waiting', 'sending'])));
    await can(M(robotDb, 'gmadmin').update({ status: 'sending', cur: '0' })); await can(M(robotDb, 'gmadmin').update({ sent: 2, fail: ['gm9'], days: { '2026-12-24': 2 }, cur: '' }));
    for (const f of [{ subject: 'Other' }, { text: 'Other' }, { n: 9 }, { by: 'p02' }, { group: {} }, { file: { name: 'x' } }, { status: 'sending', lang: 'af' }]) await cannot(M(robotDb, 'gmadmin').update(f));
    await cannot(M(robotDb, 'gmadmin/to/0').update({ list: [] })); await cannot(M(robotDb, 'gmadmin/to/0').update({ e: ['x@example.com'] })); await cannot(M(robotDb, 'gmadmin/to/0').set(toList(9)));
    await cannot(M(robotDb, 'gmadmin/file/0').update({ data: 'WA==' }));
    await cannot(M(impostor, 'gmadmin').get()); await cannot(M(impostor, 'gmadmin').update({ status: 'done' }));
    await can(M(robotDb, 'gmadmin/to/0').delete()); await can(M(robotDb, 'gmadmin/file/0').delete());
  });
  await t('group email: only the robot makes mailOut/day, and it makes nothing else: no send, no list, no part of a file', async () => {
    for (const d of [rose, db.kids, db.member, db.attendee, nobody, impostor]) { await cannot(M(d, 'day').set({ days: {} })); await cannot(M(d, 'day').get()); }
    await cannot(M(rose, 'day').set(hers('gmrose')));   // not dressed up as a send of hers either
    await cannot(M(robotDb, 'gmnew').set(send('p01'))); await cannot(M(robotDb, 'gmnew').set(hers('gmrose'))); await cannot(M(robotDb, 'gmadmin/to/9').set(toList(1))); await cannot(M(robotDb, 'gmadmin/file/9').set({ data: 'QUJD' }));
    await can(M(robotDb, 'day').set({ days: {} })); await can(M(robotDb, 'day').update({ days: { '2026-12-24': 25 } })); await can(M(robotDb, 'day').get()); await can(M(db.pastor, 'day').get());
    for (const d of [rose, db.member, nobody]) { await cannot(M(d, 'day').get()); await cannot(M(d, 'day').update({ days: {} })); await cannot(M(d, 'day').update({ status: 'waiting' })); await cannot(M(d, 'day').delete()); }
  });
  await t('group email: a Roster coordinator makes a send only as themselves, marked rc, and only as asked', async () => {
    await can(M(rose, 'gmr1').set(hers('gmrose')));
    await cannot(M(rose, 'gmr2').set(send('gmrose', { status: 'asked' }))); await cannot(M(rose, 'gmr2').set(hers('gmrose', { rc: false }))); await cannot(M(rose, 'gmr2').set(hers('gmrose', { rc: 'true' })));
    await cannot(M(rose, 'gmr2').set(hers('gmray'))); await cannot(M(rose, 'gmr2').set(hers('p01'))); await cannot(M(rose, 'gmr2').set(hers('')));
    for (const status of ['waiting', 'sending', 'done', 'stopped', '', null]) await cannot(M(rose, 'gmr2').set(hers('gmrose', { status })));
    const none = hers('gmrose'); delete none.status; await cannot(M(rose, 'gmr2').set(none));
    await can(M(ray, 'gmr3').set(hers('gmjo')));   // someone who shares the sign-in: whoever reads that inbox may do either's work
  });
  await t('group email: a Roster coordinator reads their own sends and nobody else’s, by get and by list', async () => {
    await can(M(rose, 'gmrose').get()); await can(list(rose.collection('mailOut').where('by', '==', 'gmrose')));
    await cannot(M(rose, 'gmray').get()); await cannot(M(rose, 'gmadmin').get()); await cannot(M(rose, 'gmnone').get());
    await cannot(list(rose.collection('mailOut'))); await cannot(list(rose.collection('mailOut').where('by', '==', 'gmray'))); await cannot(list(rose.collection('mailOut').where('status', '==', 'waiting')));
    await can(list(ray.collection('mailOut').where('by', '==', 'gmjo'))); await cannot(M(db.rosters, 'gmrose').get());
  });
  await t('group email: a Roster coordinator changes nothing of their own send but the status, and that only to waiting or stopped', async () => {
    for (const f of [{ subject: 'Other' }, { text: 'Other' }, { by: 'gmray' }, { rc: false }, { rc: del() }, { n: 500 }, { cur: '0' }, { sent: 2 }, { group: { kind: 'partners' } }, { status: 'waiting', text: 'Other' }]) await cannot(M(rose, 'gmrose').update(f));
    for (const status of ['sending', 'done', 'asked', '']) await cannot(M(rose, 'gmr1').update({ status }));
    await can(M(rose, 'gmrose').update({ status: 'waiting' })); await can(M(rose, 'gmrose').update({ status: 'stopped' }));
    await cannot(M(rose, 'gmrose').delete()); await cannot(M(rose, 'gmray').update({ status: 'stopped' })); await cannot(M(rose, 'gmadmin').update({ status: 'stopped' }));
  });
  await t('group email: a Roster coordinator’s list goes only under their own send, and only with addresses the office’s list has', async () => {
    await can(M(rose, 'gmr1/to/0').set(toList(1, 2)));
    await can(M(rose, 'gmr1/to/1').set(toList(...Array.from({ length: 25 }, (_, n) => 576 + n))));   // 25 against 600
    await cannot(M(rose, 'gmr1/to/2').set(toList(1, 601))); await cannot(M(rose, 'gmr1/to/2').set({ list: toList(1).list })); await cannot(M(rose, 'gmr1/to/2').set({ list: toList(1).list, e: null }));
    await cannot(M(rose, 'gmadmin/to/5').set(toList(1))); await cannot(M(rose, 'gmray/to/5').set(toList(1))); await cannot(M(rose, 'gmnone/to/0').set(toList(1)));
    await cannot(M(rose, 'gmr1/to/0').get()); await cannot(list(rose.collection('mailOut/gmr1/to'))); await cannot(M(rose, 'gmr1/to/0').update({ e: [] })); await cannot(M(rose, 'gmr1/to/0').set(toList(3))); await cannot(M(rose, 'gmr1/to/0').delete());
    await cannot(M(rose, 'gmrose/to/0').get()); await cannot(list(rose.collection('mailOut/gmrose/to')));
    const was = (await db.admin.doc('mailRoll/all').get()).data(); await can(db.admin.doc('mailRoll/all').delete());
    await cannot(M(rose, 'gmr1/to/3').set(toList(1)));   // no list of who may be emailed: nobody
    await can(db.admin.doc('mailRoll/all').set(was));
  });
  await t('group email: a Roster coordinator adds a part of a file, and can’t read, change or delete one', async () => {
    await can(M(rose, 'gmr1/file/0').set({ data: 'QUJD' }));
    await cannot(M(rose, 'gmr1/file/0').get()); await cannot(list(rose.collection('mailOut/gmr1/file'))); await cannot(M(rose, 'gmr1/file/0').set({ data: 'WA==' })); await cannot(M(rose, 'gmr1/file/0').delete());
  });
  await t('who may be emailed: Administrators and Pastors keep it, a Roster coordinator only reads it, nobody else either', async () => {
    const R = d => d.doc('mailRoll/all'), full = (await R(db.admin).get()).data();
    await can(R(db.pastor).set(full)); await can(R(db.admin).set(full)); await can(R(db.pastor).get()); await can(R(rose).get());
    await cannot(R(rose).set(full)); await cannot(R(rose).update({ by: 'gmrose' })); await cannot(R(rose).delete()); await cannot(rose.doc('mailRoll/other').set({ e: [] }));
    for (const [, d] of OUTSIDE.concat([['the robot', robotDb]])) { await cannot(R(d).get()); await cannot(list(d.collection('mailRoll'))); await cannot(R(d).set(full)); await cannot(R(d).delete()); }
  });
  await t('the look before sending: a Roster coordinator opens one Email line by its number – no list of them, no other purpose, no change', async () => {
    await can(rose.doc('consents/gmc1').get()); await can(rose.doc('consents/gmc4').get());   // also one that is withdrawn: that is what they look for
    await cannot(rose.doc('consents/gmc5').get()); await cannot(rose.doc('consents/gmc6').get()); await cannot(rose.doc('consents/c2').get()); await cannot(rose.doc('consents/c3').get()); await cannot(rose.doc('consents/gmcnone').get());
    await cannot(list(rose.collection('consents'))); await cannot(list(rose.collection('consents').where('purpose', '==', 'Email'))); await cannot(list(rose.collection('consents').where('personId', '==', 'gm1')));
    await cannot(rose.doc('consents/gmc1').update({ given: false })); await cannot(rose.doc('consents/gmc1').update({ withdrawnAt: '2026-12-24' })); await cannot(rose.doc('consents/gmc1').update({ k: OTHER })); await cannot(rose.doc('consents/gmc1').delete());
  });
  await t('group email: Children’s ministry, a member, an attendee and someone not signed in can do none of it', async () => {
    for (const [, d] of OUTSIDE) {
      await cannot(M(d, 'gmadmin').get()); await cannot(list(d.collection('mailOut'))); await cannot(M(d, 'gmadmin/to/0').get()); await cannot(M(d, 'gmadmin/file/0').get());
      await cannot(M(d, 'gmo').set(hers('p04'))); await cannot(M(d, 'gmo').set(hers('p14'))); await cannot(M(d, 'gmo').set(hers(''))); await cannot(M(d, 'gmr1/to/9').set(toList(1))); await cannot(M(d, 'gmr1/file/9').set({ data: 'QUJD' }));
      await cannot(M(d, 'gmadmin').update({ status: 'stopped' })); await cannot(M(d, 'gmadmin').delete()); await cannot(d.doc('consents/gmc1').get());
    }
  });
  await t('the stop link: someone not signed in withdraws the one line whose key they hold, once, and nothing else', async () => {
    const C = (d, n) => d.doc('consents/gmc' + n), stop = (k, more) => Object.assign({ withdrawnAt: '2026-12-24', stopKey: k }, more);
    await cannot(C(nobody, 1).update(stop(OTHER))); await cannot(C(nobody, 1).update({ withdrawnAt: '2026-12-24' })); await cannot(C(nobody, 1).update(stop(''))); await cannot(C(nobody, 1).update({ stopKey: KEY }));
    await cannot(C(nobody, 3).update(stop(KEY))); await cannot(C(nobody, 3).update({ withdrawnAt: '2026-12-24' })); await cannot(C(nobody, 4).update(stop(KEY))); await cannot(C(nobody, 7).update(stop('short')));   // no key, withdrawn already, a key too short to be one
    for (const f of [{ given: false }, { k: OTHER }, { personId: 'gm2' }, { purpose: 'SMS' }, { stopSeen: '2026-12-24' }, { updatedAt: 'x' }, { withdrawnAt: 'today' }, { withdrawnAt: '' }, { withdrawnAt: true }, { withdrawnAt: '2026-12-24 or so' }]) await cannot(C(nobody, 1).update(stop(KEY, f)));
    await cannot(C(nobody, 1).set(stop(KEY))); await cannot(C(nobody, 1).delete()); await cannot(C(nobody, 1).get()); await cannot(list(nobody.collection('consents'))); await cannot(list(nobody.collection('consents').where('k', '==', KEY)));
    await can(C(nobody, 1).update(stop(KEY)));
    await cannot(C(nobody, 1).update(stop(KEY))); await cannot(C(nobody, 1).update(stop(KEY, { withdrawnAt: '2026-12-25' }))); await cannot(C(nobody, 1).update({ withdrawnAt: del() })); await cannot(C(nobody, 1).update({ withdrawnAt: '' })); await cannot(C(nobody, 1).get());
    await can(C(nobody, 6).update(stop(KEY)));   // the weekly notices have a line, and a key, of their own
  });
  await t('the stop link: a signed-in member can do no more with someone’s key than a stranger', async () => {
    const c = d => d.doc('consents/gmc2');
    await cannot(c(db.member).get()); await cannot(c(db.member).update({ withdrawnAt: '2026-12-24', stopKey: OTHER })); await cannot(c(db.member).update({ withdrawnAt: '2026-12-24', stopKey: KEY, given: false }));
    await can(c(db.member).update({ withdrawnAt: '2026-12-24', stopKey: KEY })); await cannot(c(db.member).update({ withdrawnAt: del() }));
    await can(rose.doc('consents/gmc9').update({ withdrawnAt: '2026-12-24', stopKey: KEY })); await cannot(rose.doc('consents/gmc9').update({ withdrawnAt: '' }));
  });
  await t('a person’s own change to their own consent, and an Administrator’s, are as before', async () => {
    await cannot(db.member.doc('consents/gmc8').update({ k: OTHER })); await cannot(db.member.doc('consents/gmc8').update({ given: false })); await can(db.member.doc('consents/gmc8').update({ withdrawnAt: '2026-12-24' }));
    await can(db.member.doc('consents/gmc11').set({ personId: 'p14', purpose: 'Email', given: true, date: '2026-12-24', method: 'Changed in the app' })); await cannot(db.member.doc('consents/gmc12').set({ personId: 'gm1', purpose: 'Email', given: true, method: 'Changed in the app' }));
    await can(db.pastor.doc('consents/gmc10').update({ k: OTHER })); await can(db.admin.doc('consents/gmc10').update({ withdrawnAt: '2026-12-24' })); await can(db.admin.doc('consents/gmc10').update({ stopSeen: '2026-12-24' })); await can(db.admin.doc('consents/gmc10').set(line(10)));
  });
}

// Pastoral care and visits (tests/rules-visits.mjs; the same checks run against the copy in tests/fake-firebase.js). It seeds its own
// church settings and puts them back, so it runs before the rostering checks.
console.log('Pastoral care and visits');
await visits({ t, can, cannot, at: stampNow, ago: days => firebase.firestore.Timestamp.fromMillis(Date.now() - days * 864e5), keep: KEEP, nobody,
  inc: n => firebase.firestore.FieldValue.increment(n), del: () => firebase.firestore.FieldValue.delete(), peek,
  user: email => env.authenticatedContext('uid-' + email, { email, email_verified: true }).firestore(),
  seed: docs => env.withSecurityRulesDisabled(async ctx => { for (const p of Object.keys(docs)) { const ref = ctx.firestore().doc(p); await (docs[p] === null ? ref.delete() : ref.set(docs[p])); } }) });

// What attendees and Church Partners may now read: the Community board tick and "The whole church" in the Archives (tests/rules-members.mjs;
// the same checks run against the copy in tests/fake-firebase.js). It seeds its own church settings, so it runs before the rostering checks.
console.log('Members see more');
await members({ t, can, cannot, as: { admin: as('admin'), pastor: as('pastor'), rosters: as('rosters'), kids: as('kids') },
  user: email => env.authenticatedContext('uid-' + email, { email, email_verified: true }).firestore(),
  seed: docs => env.withSecurityRulesDisabled(async ctx => { for (const p of Object.keys(docs)) await ctx.firestore().doc(p).set(docs[p]); }) });

// Find a Midweek Group: the list of groups, asking to join and the note to the Office (tests/rules-life.mjs; the same checks run against the
// copy in tests/fake-firebase.js). It seeds its own church settings and puts back what the members-see-more checks left, so it runs here.
console.log('Find a Midweek Group');
await life({ t, can, cannot, as: { admin: as('admin'), pastor: as('pastor'), rosters: as('rosters'), kids: as('kids') },
  user: email => env.authenticatedContext('uid-' + email, { email, email_verified: true }).firestore(),
  seed: docs => env.withSecurityRulesDisabled(async ctx => { for (const p of Object.keys(docs)) { const ref = ctx.firestore().doc(p); await (docs[p] === null ? ref.delete() : ref.set(docs[p])); } }) });

// Draft rosters and team leaders (tests/rules-rostering.mjs; the same checks run against the copy in tests/fake-firebase.js).
// Last, as they switch drafts on for the whole test church, which can't be undone.
const rosteringX = { t, can, cannot, at: stampNow, time: ms => firebase.firestore.Timestamp.fromMillis(ms), del: () => firebase.firestore.FieldValue.delete(), keep: KEEP, as: { admin: as('admin'), pastor: as('pastor'), rosters: as('rosters'), kids: as('kids') },
  user: email => env.authenticatedContext('uid-' + email, { email, email_verified: true }).firestore(),
  seed: docs => env.withSecurityRulesDisabled(async ctx => { for (const p of Object.keys(docs)) await ctx.firestore().doc(p).set(docs[p]); }) };
await rostering(rosteringX);
await teamsRead(rosteringX);   // teams: the Architect's own requests (the read of step T2), with its own made-up church; it runs last
await conflictsRead(Object.assign({ del: () => firebase.firestore.FieldValue.delete() }, rosteringX));   // roster conflicts: the Architect's own requests (the read of step T8a), with its own made-up people
await employed(Object.assign({ del: () => firebase.firestore.FieldValue.delete() }, rosteringX));   // the employed mark on a person's card (T8a-2, F1): no rule changed for it
await employedRead(Object.assign({ del: () => firebase.firestore.FieldValue.delete() }, rosteringX));   // the employed mark: the Architect's own requests (the second read, T8b-2), with its own made-up people
await servingRead(Object.assign({ del: () => firebase.firestore.FieldValue.delete() }, rosteringX));   // serving less at once: the Architect's own requests (the read of step B1b), with its own made-up people
await opensRead(Object.assign({ del: () => firebase.firestore.FieldValue.delete() }, rosteringX));   // a month opened early, the roster opening itself: the Architect's own requests (the read of step B1c), with its own made-up people
await togetherRead(Object.assign({ del: () => firebase.firestore.FieldValue.delete() }, rosteringX));   // Keep apart, a private request, leaving a serving group: the Architect's own requests (the read of step S2), with its own made-up people; it runs last
await push(rosteringX);   // phone notifications (step push-data-opus): pushTo, pushQueue and the note to the church office, with its own made-up people
await margin(rosteringX);   // event sign-ups and the church's settings, every kind of person (step rule-steps-margin), with its own made-up people and settings

await t('anything not listed is closed', async () => { await cannot(db.admin.doc('secrets/x').set({ a: 1 })); await cannot(read(db.admin, 'secrets/x')); });

// A started application that is never sent (membership 5): the app's own code (js/store.js draftEnd) with its plain requests sent to the emulator, signed in.
await t('a draft application: marked or deleted by a plain request only if nothing was written since the look, and only by those who may', async () => {
  const vm = createRequire(import.meta.url)('node:vm'), src = readFileSync(new URL('../js/store.js', import.meta.url), 'utf8'), must = (ok, what) => { if (!ok) throw new Error(what); };
  const from = src.indexOf('    function draftAsk('), to = src.indexOf('    /** At an opening a phone only brings', from); must(from > 0 && to > from, 'draftEnd not found in js/store.js');
  const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url'), P = 'demo-church-hub', sec = Math.floor(Date.now() / 1000);
  let n = 0; const end = (role, wrong) => {   // wrong: an audit line the rules refuse
    const email = USERS[role][0], uid = 'uid-' + role, token = b64({ alg: 'none', type: 'JWT' }) + '.' + b64({ iss: 'https://securetoken.google.com/' + P, aud: P, iat: sec, exp: sec + 3600, auth_time: sec, sub: uid, user_id: uid, email, email_verified: true, firebase: { sign_in_provider: 'custom', identities: {} } }) + '.';
    const page = { AbortController, setTimeout, clearTimeout, Date, cfg: { projectId: P }, session: { email: wrong || email }, previewRole: '', quotaLoad: false, offlineNow: () => false, took() {}, lastWrite: 0, stats: { writes: 0 }, auditLine: (action, target) => ({ id: 'au-end-' + role + '-' + (++n), at: 'x', who: 'Made up', action, target: target || '' }), auth: { currentUser: { getIdToken: async () => token } },
      fetch: (url, o) => fetch(url.replace('https://firestore.googleapis.com', 'http://' + (process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080')), { method: o.method, headers: o.headers, body: o.body, signal: o.signal }) };
    vm.createContext(page); vm.runInContext(src.slice(from, to), page); return page.draftEnd;
  };
  const no = async (p, what) => { let ok = true; try { await p; } catch (e) { ok = false; must(/40[13]/.test(e.message) && !e.late, what + ': ' + e.message); } must(!ok, what + ' was let through'); };
  const admin = end('admin'), member = end('member'), rosters = end('rosters'), ref = db.member.doc('partnerApps/end14'), draft = { personId: 'p14', story: 'Grew up', status: 'draft', createdAt: 'x', updatedAt: 'x' };
  const now = async () => (await db.admin.doc('partnerApps/end14').get()).data();
  await can(ref.set(draft));
  const x = await admin.look('end14'), r = { changed: x.changed, until: x.changed + 90 * 864e5, sent: false };
  must(x.data.status === 'draft' && !x.data.remind && !('story' in x.data) && x.now >= x.changed && Math.abs(x.now - Date.now()) < 60000, 'the look: ' + JSON.stringify(x));
  await no(member.mark('end14', x.stamp, r), 'the person marking their own'); await no(rosters.look('end14'), 'a Roster coordinator’s look'); await no(rosters.drop('end14', x.stamp, 'a line'), 'a Roster coordinator’s deletion');
  const s = await admin.mark('end14', x.stamp, r), d = await now(); must(s && s !== x.stamp && d.remind.until === r.until && d.remind.sent === false && d.story === 'Grew up', 'the mark: ' + s + ' ' + JSON.stringify(d));
  must(await admin.mark('end14', x.stamp, r) === '', 'a second phone’s mark from the same look must be refused');
  await can(ref.set(Object.assign({}, draft, { story: 'Changed since' }))); must(!(await now()).remind, 'the person’s save takes the mark off');
  must(await admin.drop('end14', s, 'a line') === false && await member.drop('end14', s, 'a line') === false && (await now()).story === 'Changed since', 'changed since the look: it must stay');
  const lines = async () => (await db.admin.collection('audit').where('target', '==', 'people/end14').get()).docs.map(d => d.data()), stamp = (await member.look('end14')).stamp;
  await no(end('member', 'linda@example.com').drop('end14', stamp, 'a line', 'people/end14'), 'a deletion whose audit line is refused'); must((await now()).story === 'Changed since' && !(await lines()).length, 'the line is refused: the draft stays');
  must(await member.drop('end14', stamp, 'Deleted a made-up draft', 'people/end14') === true, 'not changed since: the person’s own app deletes it');
  { const l = await lines(); must(l.length === 1 && l[0].action === 'Deleted a made-up draft' && l[0].byEmail === USERS.member[0] && Math.abs(l[0].ts.toMillis() - Date.now()) < 60000, 'with its line in the audit log, by the database’s clock: ' + JSON.stringify(l)); }
  must(!(await now()) && await admin.look('end14') === null && await admin.drop('end14', s, 'a line', 'people/end14') === false && (await lines()).length === 1, 'gone: nothing to look at or delete, and nothing more is logged');
});

// The page behind the link in a group email (stop.html): js/stop-page.js itself, on a page of nothing but its boxes, with its plain request sent
// to the emulator as it stands (no sign-in, no key of the church's). What it says is worked out from the emulator's real answers, printed here.
await t('the stop page: its own request withdraws the line once, and a used link, a wrong key and a missing record are refused – and it says so', async () => {
  const vm = createRequire(import.meta.url)('node:vm'), K = 'madeUpStopPageKey0000001', file = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
  const line = { personId: 'gm1', purpose: 'Email', given: true, date: '2026-01-01', k: K }, must = (ok, what) => { if (!ok) throw new Error(what); };
  const record = async id => { let d; await env.withSecurityRulesDisabled(async ctx => { d = (await ctx.firestore().doc('consents/' + id).get()).data(); }); return d; };
  await env.withSecurityRulesDisabled(async ctx => { await ctx.firestore().doc('consents/stoppage1').set(line); await ctx.firestore().doc('consents/stoppage2').set(line); });
  /** Opens the link on a page of its own and taps the button: { said (its heading), trouble, sent, answers }. */
  async function tap(id, key) {
    const boxes = {}, on = {}, sent = [], answers = [], box = id => boxes[id] || (boxes[id] = { hidden: true, focus() {}, addEventListener(e, fn) { on[id] = fn; } });
    const page = { document: { getElementById: box, documentElement: {}, addEventListener(e, fn) { on.open = fn; } }, addEventListener() {}, navigator: { language: 'en' }, location: { search: '', hash: '#e/en/' + id + '.' + key + '/z' },
      CHURCH_HUB_FIREBASE: { projectId: 'demo-church-hub' }, URLSearchParams, AbortController, setTimeout, clearTimeout,
      fetch: async (url, o) => {
        must(url.startsWith('https://firestore.googleapis.com/v1/projects/demo-church-hub/') && !url.includes('?') && Object.keys(o.headers).join() === 'Content-Type', 'the page’s request has a key or a sign-in');
        const r = await fetch(url.replace('https://firestore.googleapis.com', 'http://' + (process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080')), { method: o.method, headers: o.headers, body: o.body, signal: o.signal });
        sent.push(url); answers.push(r.status + ' ' + (await r.clone().text()).replace(/\s+/g, ' ').slice(0, 600)); return r;
      } };
    page.window = page; vm.createContext(page);
    for (const f of ['js/stoplink.js', 'js/stop-page.js', 'js/i18n/mail.js', 'js/i18n/stop.js']) vm.runInContext(file(f), page, { filename: f });
    on.open(); must(!sent.length && !boxes.stop.hidden, 'opening the page must ask nothing and show the button');
    on.stop(); for (let i = 0; i < 200 && boxes.stop.disabled && !boxes.stop.hidden; i++) await new Promise(r => setTimeout(r, 50));
    console.log('    the emulator’s answer: ' + answers.join(' | '));
    return { said: boxes.title.textContent, trouble: boxes.trouble.hidden ? '' : boxes.trouble.textContent, sent: sent.length };
  }
  const refused = async (id, key, what) => {
    const before = JSON.stringify(await record(id)), r = await tap(id, key);
    must(r.sent === 1 && r.said === 'This link has already been used, or it is too old.' && !r.trouble, what + ': the page said "' + r.said + '" ' + r.trouble); must(JSON.stringify(await record(id)) === before, what + ': something changed');
  };
  const r = await tap('stoppage1', K), now = await record('stoppage1');
  must(r.sent === 1 && r.said === 'Done. You will get no more of these emails.' && !r.trouble, 'the right key: the page said "' + r.said + '" ' + r.trouble);
  must(/^20\d\d-\d\d-\d\d$/.test(now.withdrawnAt) && now.stopKey === K && Math.abs(now._at.toMillis() - Date.now()) < 60000 && Object.keys(line).every(k => now[k] === line[k]) && Object.keys(now).length === Object.keys(line).length + 3, 'the right key: not exactly withdrawnAt, stopKey and _at');
  await refused('stoppage1', K, 'the same link again');
  await refused('stoppage2', K.replace('1', '2'), 'a wrong key');
  await refused('stoppagenone', K, 'a missing record');
});

await env.cleanup();
console.log(failed ? `\n${failed} rule test(s) FAILED, ${passed} passed` : `\nAll ${passed} rule tests passed`);
try {
  const res = {};
  for (const [name, file] of [['these', '../firestore.rules'], ['main', './trial-main.rules']]) {
    const e2 = await initializeTestEnvironment({ projectId: 'demo-trial-' + name, firestore: { rules: readFileSync(new URL(file, import.meta.url), 'utf8') } });
    let open; await new Promise(go => { e2.withSecurityRulesDisabled(ctx => { open = ctx.firestore(); go(); return new Promise(() => {}); }); }); const seed = async docs => { for (const p of Object.keys(docs)) await RAW.set.call(open.doc(p), docs[p]); };
    const known = {}, user = email => known[email] = known[email] || e2.authenticatedContext('uid-' + email, { email, email_verified: true }).firestore();
    await seed({ 'roles/linda@example.com': { role: 'admin', personId: 'p01' } });
    let ok = 0, bad = 0; const line = [];
    const settle = p => p.then(() => true, e => { if (e.code !== 'permission-denied') throw e; return false; });
    const say = want => async p => { const g = await settle(p); line.push(g ? 1 : 0); if (g === want) ok++; else { bad++; console.log('TRIAL ' + name + ' UNEXPECTED: ' + new Error().stack.split('\n').filter(l => /rules-margin/.test(l))[0]); } };
    await margin({ t: async (n, f) => { try { await f(); } catch (e) { console.log('TRIAL ' + name + ' ERROR ' + n + ': ' + e); bad++; } }, can: say(true), cannot: say(false), user, seed });
    console.log('TRIAL ' + name + ': rules-margin.mjs: ' + ok + ' as expected, ' + bad + ' not; answers ' + line.join(''));
    res[name] = await trialMargin({ user, seed });
const v = Object.values(res[name]), c = {}; v.forEach(z => c[z] = (c[z] || 0) + 1); console.log('TRIAL ' + name + ': matrix ' + v.length + ' requests: ' + JSON.stringify(c));
    await e2.cleanup();
  }
  const kinds = {}; for (const k of Object.keys(res.these)) if (res.these[k] !== res.main[k]) { const w = 'main ' + res.main[k] + ', these ' + res.these[k]; (kinds[w] = kinds[w] || []).push(k); }
  for (const w of Object.keys(kinds)) { console.log('TRIAL KIND ' + w + ': ' + kinds[w].length); kinds[w].forEach(k => console.log('TRIAL D ' + w + ' | ' + k)); }
  Object.keys(res.these).filter(k => res.these[k] === 'LIMIT').forEach(k => console.log('TRIAL STILL LIMIT ' + k + ' (main ' + res.main[k] + ')'));
  const r = spawnSync(process.execPath, ['tools/rule-steps.mjs', 'tests/trial-main.rules'], { encoding: 'utf8', timeout: 1200000, maxBuffer: 1e9 });
  console.log('TRIAL STEPS\n' + String(r.stdout).split('\n').filter(l => /^([A-Z]\w{0,2}|Cal|Each)\b/.test(l)).map(l => 'TRIAL S ' + l).join('\n') + '\nTRIAL S end ' + r.status + ' ' + r.signal);
} catch (e) { console.log('TRIAL FAILED TO RUN: ' + (e && e.stack || e)); }
process.exit(failed ? 1 : 0);
