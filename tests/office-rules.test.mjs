/*
 * Church & Trellis – tests for the OFFICE project's rules (office/firestore.rules; task 060), against Google's Firestore emulator.
 * Made-up churches and addresses only. They run on GitHub after every push (.github/workflows/tests.yml).
 *
 * To run on a computer with Java 21 and Node 22:
 *   npm i --no-save firebase-tools@15 @firebase/rules-unit-testing@6 firebase@13
 *   npx firebase emulators:exec --only firestore --config office/firebase.json --project demo-office "node tests/office-rules.test.mjs"
 */
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import firebase from 'firebase/compat/app';
import 'firebase/compat/firestore';
import { createRequire } from 'node:module';
const Access = createRequire(import.meta.url)('../js/access.js');

const rules = readFileSync(new URL('../office/firestore.rules', import.meta.url), 'utf8');
const env = await initializeTestEnvironment({ projectId: 'demo-office', firestore: { rules, host: '127.0.0.1', port: 8081 } });

let fails = 0;
async function check(msg, p) {
  try { await p; console.log('  ✓ ' + msg); } catch (e) { fails++; console.log('  ✗ ' + msg + ' – ' + String(e.message || e).split('\n')[0]); }
}
const allowed = (msg, p) => check(msg, assertSucceeds(p));
const denied = (msg, p) => check(msg, assertFails(p));

// Who is who (all made up)
const google = (email, extra) => env.authenticatedContext(email.replace(/\W/g, '_'), Object.assign({ email, email_verified: true, firebase: { sign_in_provider: 'google.com' } }, extra || {})).firestore();
const amy = google('amy@example.com');            // registers "grace-church-ab12"
const ben = google('ben@example.com');            // another church's administrator
const zed = google('zed@example.com');            // registered some churches long ago, never verified
const owner = google('owner@example.org');        // Church & Trellis's owner (listed in owners/)
const unverified = google('cat@example.com', { email_verified: false });
const passwordUser = env.authenticatedContext('dan', { email: 'dan@example.com', email_verified: true, firebase: { sign_in_provider: 'password' } }).firestore();
const nobody = env.unauthenticatedContext().firestore();
const ts = firebase.firestore.FieldValue.serverTimestamp;
const REG = 'abcdefghij0123456789';

function entry(email, extra) {
  return Object.assign({ name: 'Grace Church', country: 'South Africa', ownerEmail: email, contactEmail: 'office@example.com', createdAt: ts(), reg: REG }, extra || {});
}
function report(extra) {
  return Object.assign({ city: 'Durban', setup_status: 'live', plan: 'paying', billing: 'monthly', monthly_zar: 50, members_total: 120, members_on_app: 40,
    days_since_active: 2, version: '0.125.2', prayer_card_current: 'yes', holiday_months: 0, modules_enabled: ['people', 'rosters'], modules_used_7d: ['people'], sentAt: ts() }, extra || {});
}

await env.withSecurityRulesDisabled(async ctx => {
  const db = ctx.firestore();
  await db.doc('owners/owner@example.org').set({ since: '2026-11-30' });
  await db.doc('churches/other-church-cd34').set({ name: 'Other Church', country: 'Kenya', ownerEmail: 'ben@example.com', contactEmail: 'ben@example.com', createdAt: new Date(), reg: REG });
  // Rules review O1: registered by someone else 10 days ago and never verified / verified
  const old = new Date(Date.now() - 10 * 864e5);
  await db.doc('churches/stale-church-ef56').set({ name: 'Taken first', country: 'Kenya', ownerEmail: 'zed@example.com', contactEmail: 'zed@example.com', createdAt: old, reg: REG });
  await db.doc('churches/kept-church-gh78').set({ name: 'Kept Church', country: 'Kenya', ownerEmail: 'zed@example.com', contactEmail: 'zed@example.com', createdAt: old, reg: REG, verified: true });
  // Architect's read F1 (22 Dec 2026): the same, but this church has sent its card – hidden, so its project id must never be tied to it
  await db.doc('churches/hidden-church-mn78').set({ name: 'Hidden Church', country: 'Kenya', ownerEmail: 'zed@example.com', contactEmail: 'zed@example.com', createdAt: old, reg: REG });
  await db.doc('cards/hidden-church-mn78').set({ card: { discreet: true, title: '', place: '', region: 'East Africa', points: ['Pray for safety'], needsHelp: false }, photo: '', v: '2026-12-01', key: 'H'.repeat(32), out: false, wait: false, sentAt: old });
  await db.doc('cardChecks/hidden-church-mn78').set({ v: '2026-12-01', state: 'ok', why: '', at: old });
  // Step 24.3b: registered 10 days ago and confirmed (the owner takes the tick away, then removes it); not confirmed, with everything
  // the office may hold for a church; an entry without an address; two that only the owner looks at
  await db.doc('churches/leaving-church-st12').set({ name: 'Leaving Church', country: 'Kenya', ownerEmail: 'zed@example.com', contactEmail: 'zed@example.com', createdAt: old, reg: REG, verified: true });
  await db.doc('churches/waiting-church-uv34').set({ name: 'Waiting Church', country: 'Kenya', ownerEmail: 'zed@example.com', contactEmail: 'zed@example.com', createdAt: old, reg: REG });
  await db.doc('churches/typed-church-wx56').set({ name: 'Typed Church', country: 'Kenya', ownerEmail: 'zed@example.com', contactEmail: 'zed@example.com', createdAt: old, reg: REG, verified: 'true' });
  await db.doc('churches/odd-church-yz78').set({ name: 'Odd Church' });
  await db.doc('reports/waiting-church-uv34').set({ setup_status: 'live', plan: 'none', sentAt: old });
  await db.doc('grants/waiting-church-uv34').set({ until: '2027-12-31', why: 'Test', by: 'owner@example.org' });
  await db.doc('licences/other-church-cd34').set({ token: 'made.up' });
  await db.doc('payments/p1').set({ projectId: 'other-church-cd34', amount: 50 });
  await db.doc('grants/other-church-cd34').set({ until: '2027-12-31', why: 'Test', by: 'owner@example.org' });
  await db.doc('counts/other-church-cd34').set({ church: 'Other Church', setup_status: 'live' });
  await db.doc('monthly/2026-11').set({ month: '2026-11', churches_live: 1 });
  await db.doc('modules/people').set({ module: 'people', churches_enabled: 1 });
  // The prayer circle: a church registered by an account that signs in with an email link, not Google; a robot's records
  await db.doc('churches/link-church-kl56').set({ name: 'Link Church', country: 'Kenya', ownerEmail: 'dan@example.com', contactEmail: 'dan@example.com', createdAt: new Date(), reg: REG });
  await db.doc('turns/' + 'T'.repeat(32)).set({ weeks: {}, need: [], count: 3, madeAt: '2026-12-21' });
  await db.doc('rounds/other-church-cd34').set({ seen: {}, last: '', since: '2026-12-21' });
  await db.doc('cards/other-church-cd34').set({ card: { discreet: false, title: 'Other Church', place: 'Nairobi, Kenya', region: 'East Africa', points: ['Rain'], needsHelp: false }, photo: '', v: '2026-12-01', key: 'O'.repeat(32), out: false, wait: true, sentAt: new Date() });
});

console.log('Registering a church');
await denied('signed out → cannot register', nobody.doc('churches/grace-church-ab12').set(entry('amy@example.com')));
await denied('an email Google has not checked → cannot register', unverified.doc('churches/grace-church-ab12').set(entry('cat@example.com')));
await denied('signed in with a password, not Google → cannot register', passwordUser.doc('churches/grace-church-ab12').set(entry('dan@example.com')));
await denied('with someone else’s email as the owner → denied', amy.doc('churches/grace-church-ab12').set(entry('ben@example.com')));
await denied('setting “verified” itself → denied', amy.doc('churches/grace-church-ab12').set(entry('amy@example.com', { verified: true })));
await denied('any extra field (e.g. a member count or a person) → denied', amy.doc('churches/grace-church-ab12').set(entry('amy@example.com', { pastor: 'Someone' })));
await denied('a made-up date instead of the server time → denied', amy.doc('churches/grace-church-ab12').set(entry('amy@example.com', { createdAt: new Date('2020-01-01') })));
await denied('a proof string (reg) that is not 20 characters → denied', amy.doc('churches/grace-church-ab12').set(entry('amy@example.com', { reg: 'short' })));
await allowed('a verified Google user registers a church with their own email', amy.doc('churches/grace-church-ab12').set(entry('amy@example.com')));
await denied('a second “create” of the same church by someone else → denied', ben.doc('churches/grace-church-ab12').set(entry('ben@example.com')));
await denied('a second “create” of the same church by the same account → denied', amy.doc('churches/grace-church-ab12').set(entry('amy@example.com')));

console.log('Changing a church’s entry');
await allowed('the same account changes the name, country and contact address', amy.doc('churches/grace-church-ab12').update({ name: 'Grace Church Durban', country: 'South Africa', contactEmail: 'admin@example.com' }));
await denied('… but not the owner email', amy.doc('churches/grace-church-ab12').update({ ownerEmail: 'ben@example.com' }));
await denied('… nor “verified”', amy.doc('churches/grace-church-ab12').update({ verified: true }));
await denied('… nor when it was registered', amy.doc('churches/grace-church-ab12').update({ createdAt: new Date('2020-01-01') }));
await denied('… nor the proof string', amy.doc('churches/grace-church-ab12').update({ reg: 'zzzzzzzzzzzzzzzzzzzz' }));
await denied('another church’s administrator cannot change it', ben.doc('churches/grace-church-ab12').update({ name: 'Mine now' }));
await denied('a church cannot delete its own entry', amy.doc('churches/grace-church-ab12').delete());

console.log('Reading churches');
await allowed('a church reads its own entry', amy.doc('churches/grace-church-ab12').get());
await denied('… but not another church’s', amy.doc('churches/other-church-cd34').get());
await denied('signed out → cannot read a church', nobody.doc('churches/other-church-cd34').get());
// Rules review O1: nobody can hold a church's place by registering it first
await allowed('a registration never verified and older than 7 days may be taken over by the church registering afresh', ben.doc('churches/stale-church-ef56').set(entry('ben@example.com')));
await denied('… but not a verified one', ben.doc('churches/kept-church-gh78').set(entry('ben@example.com')));
await denied('… nor a fresh one (under 7 days)', amy.doc('churches/other-church-cd34').set(entry('amy@example.com')));
await denied('an entry with no address belongs to nobody: a church cannot read it', ben.doc('churches/odd-church-yz78').get());
await allowed('the owner reads any church by its id', owner.doc('churches/grace-church-ab12').get());
await allowed('… also an entry with no address', owner.doc('churches/odd-church-yz78').get());
await check('a signed-in account asking for an id nobody has registered is answered “not there” (registering depends on it)', (async () => {
  const s = await assertSucceeds(ben.doc('churches/free-church-id99').get()); if (s.exists) throw new Error('it says there is one');
})());
await denied('… but not when signed out', nobody.doc('churches/free-church-id99').get());
await denied('a name of 119 letters and one emoji is refused: Google counts an emoji as two', amy.doc('churches/emoji-church-qr12').set(entry('amy@example.com', { name: 'a'.repeat(119) + '\u{1F54A}' })));
await allowed('… and one of 118 letters and one emoji is accepted (120 in all)', amy.doc('churches/emoji-church-qr12').set(entry('amy@example.com', { name: 'a'.repeat(118) + '\u{1F54A}' })));
await denied('nobody but the owner may list churches', amy.collection('churches').get());
await denied('… not even signed out', nobody.collection('churches').get());
await allowed('the owner reads every church', owner.collection('churches').get());

console.log('The owner confirms a church');
await denied('Church & Trellis’s own address cannot register a church', owner.doc('churches/new-church-op12').set(entry('owner@example.org')));
await denied('… nor take over a registration', owner.doc('churches/waiting-church-uv34').set(entry('owner@example.org')));
await denied('a church not confirmed yet: its counts are refused', amy.doc('reports/grace-church-ab12').set(report()));
await denied('… also when “verified” is a word and not the tick', zed.doc('reports/typed-church-wx56').set(report()));
await denied('a church cannot confirm itself', amy.doc('churches/grace-church-ab12').update({ verified: true }));
await denied('… nor can another church', ben.doc('churches/grace-church-ab12').update({ verified: true }));
await denied('the owner’s tick must be yes or no, not a word', owner.doc('churches/grace-church-ab12').update({ verified: 'true' }));
await denied('… nor may it be taken off altogether', owner.doc('churches/kept-church-gh78').update({ verified: firebase.firestore.FieldValue.delete() }));
await denied('the owner changes nothing else on a church’s entry', owner.doc('churches/grace-church-ab12').update({ verified: true, name: 'Another name' }));
await denied('… not the name on its own', owner.doc('churches/grace-church-ab12').update({ name: 'Another name' }));
await denied('… nor who registered it', owner.doc('churches/grace-church-ab12').update({ ownerEmail: 'ben@example.com' }));
await allowed('the owner confirms the church', owner.doc('churches/grace-church-ab12').update({ verified: true }));
await allowed('… and confirms one whose tick was typed as a word', owner.doc('churches/typed-church-wx56').update({ verified: true }));
await allowed('the confirmed church still changes its name and contact address', amy.doc('churches/grace-church-ab12').update({ name: 'Grace Church', contactEmail: 'office@example.com' }));
await denied('… but cannot take its own tick away', amy.doc('churches/grace-church-ab12').update({ verified: false }));

console.log('A church’s counts (reports)');
await allowed('the account that registered the church sends its counts', amy.doc('reports/grace-church-ab12').set(report()));
await allowed('… and sends them again', amy.doc('reports/grace-church-ab12').set(report({ members_total: 121 })));
await denied('another account cannot send counts for that church', ben.doc('reports/grace-church-ab12').set(report()));
await denied('no counts for a church that is not registered', amy.doc('reports/not-registered-1').set(report()));
await denied('a field about a person → denied', amy.doc('reports/grace-church-ab12').set(report({ topUser: 'someone@example.com' })));
await denied('a number that is not a whole count → denied', amy.doc('reports/grace-church-ab12').set(report({ members_total: 'lots' })));
await denied('an unknown plan → denied', amy.doc('reports/grace-church-ab12').set(report({ plan: 'free' })));
await denied('a church cannot read its counts back (only the owner reads)', amy.doc('reports/grace-church-ab12').get());
await allowed('the owner reads the counts', owner.doc('reports/grace-church-ab12').get());
// The two lists of the app's parts hold short part names and nothing else
const PARTS = [...new Set([].concat(Access.APPS.map(a => a[0]), Access.PARTS.map(p => p.id)))];
const parts = (list) => amy.doc('reports/grace-church-ab12').set(report({ modules_enabled: list }));
await allowed('every part of the app together (' + PARTS.length + ' names, js/access.js), in both lists', amy.doc('reports/grace-church-ab12').set(report({ modules_enabled: PARTS, modules_used_7d: PARTS })));
await allowed('empty lists', amy.doc('reports/grace-church-ab12').set(report({ modules_enabled: [], modules_used_7d: [] })));
await allowed('one part', parts(['midweek-groups2']));
await allowed('60 parts with names of 31 characters, the most there can be', parts(Array.from({ length: 60 }, (_, i) => 'p'.repeat(29) + String(i).padStart(2, '0'))));
for (const [what, list] of [['61 parts', Array.from({ length: 61 }, (_, i) => 'part-' + i)], ['a number', [5]], ['a number beside a part', ['people', 5]], ['a true', [true]], ['nothing (null)', [null]],
  ['a map', [{ name: 'people' }]], ['an empty text', ['']], ['an empty text beside a part', ['people', '']], ['a text with a space', ['people and more']], ['a capital', ['People']], ['an @', ['a@b']],
  ['an accent', ['café']], ['two parts in one text', ['people,rosters']], ['a text of two lines', ['people\nrosters']], ['a name of 32 characters', ['p'.repeat(32)]],
  ['2,001 characters', ['p'.repeat(2001)]], ['900,000 characters', ['p'.repeat(900000)]], ['a text in place of the list', 'people'], ['a map in place of the list', { 0: 'people' }]]) {
  await denied('modules_enabled with ' + what + ' → refused', parts(list));
}
await denied('modules_used_7d is held to the same', amy.doc('reports/grace-church-ab12').set(report({ modules_used_7d: ['Some one'] })));
await denied('a church cannot delete its counts', amy.doc('reports/grace-church-ab12').delete());
await denied('… nor another church’s', ben.doc('reports/grace-church-ab12').delete());

console.log('The owner takes the tick away, and removes a registration');
await denied('a confirmed church cannot be taken over, however long ago it registered', ben.doc('churches/leaving-church-st12').set(entry('ben@example.com')));
await allowed('a confirmed church sends its counts', zed.doc('reports/leaving-church-st12').set(report()));
await denied('a confirmed church cannot be removed, not even by the owner', owner.doc('churches/leaving-church-st12').delete());
await allowed('the owner takes the tick away', owner.doc('churches/leaving-church-st12').update({ verified: false }));
await denied('… and its counts are refused from then on', zed.doc('reports/leaving-church-st12').set(report()));
await denied('the account that registered it cannot remove it', zed.doc('churches/leaving-church-st12').delete());
await denied('… nor can anyone else', ben.doc('churches/leaving-church-st12').delete());
await allowed('… and then the owner removes it, with its counts', (() => {
  const b = owner.batch(); b.delete(owner.doc('churches/leaving-church-st12')); b.delete(owner.doc('reports/leaving-church-st12')); return b.commit();
})());
await allowed('a registration never confirmed: the owner removes it with everything kept for it, in one go', (() => {
  const b = owner.batch();
  ['churches', 'reports', 'cards', 'approved', 'cardChecks', 'grants'].forEach(c => b.delete(owner.doc(c + '/waiting-church-uv34')));   // the last ones are not there: that is no error
  return b.commit();
})());
await allowed('… and the church may register again at once', ben.doc('churches/waiting-church-uv34').set(entry('ben@example.com')));

console.log('What the robot writes (dashboard rows, months, parts of the app)');
for (const p of ['counts/other-church-cd34', 'monthly/2026-11', 'modules/people']) {
  await denied(p.split('/')[0] + ': a church cannot read it', ben.doc(p).get());
  await allowed(p.split('/')[0] + ': the owner reads it', owner.doc(p).get());
  await denied(p.split('/')[0] + ': not even the owner writes it (the robot does)', owner.doc(p).set({ x: 1 }));
}

console.log('Licences');
await denied('nobody may get a licence by its id: nothing issues or reads one today (changed on purpose, 24 Dec 2026; task 061 brings the rule back with a read of its own)', nobody.doc('licences/other-church-cd34').get());
await denied('… not a signed-in church', ben.doc('licences/other-church-cd34').get());
await denied('… nor the owner', owner.doc('licences/other-church-cd34').get());
await denied('nobody may list licences', nobody.collection('licences').get());
await denied('… not a signed-in church either', amy.collection('licences').get());
await denied('nobody writes a licence (only the robot)', owner.doc('licences/grace-church-ab12').set({ token: 'x' }));
await denied('… a church cannot make its own', amy.doc('licences/grace-church-ab12').set({ token: 'x' }));

console.log('Payments and grants');
await denied('payments: a church cannot read them', ben.doc('payments/p1').get());
await denied('payments: nor can the owner (robot only)', owner.doc('payments/p1').get());
await denied('payments: nobody writes them', owner.doc('payments/p2').set({ amount: 1 }));
await denied('grants: a church cannot read its grant', ben.doc('grants/other-church-cd34').get());
await denied('grants: a church cannot give itself a free year', amy.doc('grants/grace-church-ab12').set({ until: '2030-01-01', why: 'Please', by: 'amy@example.com' }));
await allowed('grants: the owner reads them', owner.collection('grants').get());
await allowed('grants: the owner gives a free year, with a reason', owner.doc('grants/grace-church-ab12').set({ until: '2027-11-30', why: 'Asked for help', by: 'owner@example.org' }));
await denied('grants: … not without a reason', owner.doc('grants/grace-church-ab12').set({ until: '2027-11-30', why: '', by: 'owner@example.org' }));
await denied('grants: … nor in someone else’s name', owner.doc('grants/grace-church-ab12').set({ until: '2027-11-30', why: 'x', by: 'ben@example.com' }));

console.log('Owners');
await allowed('the owner can check they are the owner', owner.doc('owners/owner@example.org').get());
await denied('nobody can add themselves as an owner', amy.doc('owners/amy@example.com').set({ since: 'now' }));
await denied('nobody can list the owners', amy.collection('owners').get());
await denied('an owner address that Google has not checked is not an owner', google('owner@example.org', { email_verified: false }).collection('churches').get());


console.log('The prayer circle: a church sends its card (cards)');
const KEY = 'k'.repeat(32);
const pc = (extra) => Object.assign({ discreet: false, title: 'Grace Church', place: 'Durban, South Africa', region: 'Southern Africa', where: { lat: -29.85, lng: 31.02 }, points: ['Rain for the farms', 'Our youth camp'], needsHelp: false }, extra || {});
const hiddenPc = (extra) => pc(Object.assign({ discreet: true, title: '', place: '', where: null }, extra || {}));
const sent = (extra) => Object.assign({ card: pc(), photo: 'data:image/jpeg;base64,AAAA', v: '2026-12-21', key: KEY, out: false, wait: true, sentAt: ts() }, extra || {});
const graceCard = (who) => who.doc('cards/grace-church-ab12');
await denied('signed out → cannot send a card', graceCard(nobody).set(sent()));
await denied('another church’s Google account → cannot send this church’s card', graceCard(ben).set(sent()));
await denied('an email Google has not checked → refused', graceCard(unverified).set(sent()));
await denied('the registering address, but signed in with an email link (not Google) → refused', passwordUser.doc('cards/link-church-kl56').set(sent()));
await denied('a church that is not registered → refused', amy.doc('cards/not-registered-1').set(sent()));
await allowed('the account that registered the church sends its card', graceCard(amy).set(sent()));
await allowed('… and sends a new one (same key)', graceCard(amy).set(sent({ card: pc({ points: ['A new prayer point'] }) })));
await allowed('a hidden card: no name, town, map spot or photo – only the wide region', graceCard(amy).set(sent({ card: hiddenPc(), photo: '' })));
await allowed('a photo of exactly 60,000 characters', graceCard(amy).set(sent({ photo: 'data:image/jpeg;base64,' + 'A'.repeat(60000 - 23) })));
await denied('the key cannot change (a church could point itself at another church’s record)', graceCard(amy).set(sent({ key: 'z'.repeat(32) })));
await denied('a key that is not 32 characters → refused', amy.doc('cards/grace-church-ab12').update({ key: 'short', sentAt: ts() }));
await denied('it cannot be sent as already checked (wait: false)', graceCard(amy).set(sent({ wait: false })));
await denied('sentAt must be the server’s time', graceCard(amy).set(sent({ sentAt: new Date('2026-01-01') })));
await denied('a hidden card with a title → refused', graceCard(amy).set(sent({ card: hiddenPc({ title: 'Grace Church' }), photo: '' })));
await denied('a hidden card with a place → refused', graceCard(amy).set(sent({ card: hiddenPc({ place: 'Durban' }), photo: '' })));
await denied('a hidden card with a map spot → refused', graceCard(amy).set(sent({ card: hiddenPc({ where: { lat: 1, lng: 2 } }), photo: '' })));
await denied('a hidden card with a photo → refused', graceCard(amy).set(sent({ card: hiddenPc() })));
await denied('three prayer points → refused', graceCard(amy).set(sent({ card: pc({ points: ['a', 'b', 'c'] }) })));
await denied('a prayer point of 161 characters → refused', graceCard(amy).set(sent({ card: pc({ points: ['x'.repeat(161)] }) })));
await denied('no prayer points → refused', graceCard(amy).set(sent({ card: pc({ points: [] }) })));
await denied('an extra field on the card (a person, say) → refused', graceCard(amy).set(sent({ card: pc({ pastor: 'Someone' }) })));
await denied('an extra field beside the card → refused', graceCard(amy).set(sent({ projectId: 'grace-church-ab12' })));
await denied('a photo of 60,001 characters → refused', graceCard(amy).set(sent({ photo: 'data:image/jpeg;base64,' + 'A'.repeat(60001 - 23) })));
await denied('something that is not a picture in the photo box → refused', graceCard(amy).set(sent({ photo: 'https://example.com/a.jpg' })));
await denied('… nor something shorter than a picture’s first 11 characters (the rule’s slice is safe on a short text)', graceCard(amy).set(sent({ photo: 'abc' })));
await denied('a map spot with anything but lat and lng → refused', graceCard(amy).set(sent({ card: pc({ where: { lat: 1, lng: 2, street: 'x' } }) })));
await allowed('the church takes its card out of the circle (out: true; it waits again)', amy.doc('cards/grace-church-ab12').update({ out: true, wait: true, sentAt: ts() }));
await allowed('the church reads its own card', graceCard(amy).get());
await denied('a church cannot read another church’s card', amy.doc('cards/other-church-cd34').get());
await denied('… nor list the cards', amy.collection('cards').get());
await denied('signed out → cannot read a card', nobody.doc('cards/other-church-cd34').get());
await denied('a church cannot delete its card itself (the owner removes it on request)', graceCard(amy).delete());

console.log('The prayer circle: what only the owner and the robot write');
const appr = (extra) => Object.assign({ cid: 'circleAAAAAAAAAA', card: pc(), photo: 'data:image/jpeg;base64,AAAA', v: '2026-12-21', okAt: ts(), by: 'owner@example.org', regAt: new Date() }, extra || {});
const check1 = (extra) => Object.assign({ v: '2026-12-21', state: 'ok', why: '', at: ts() }, extra || {});
await denied('a church cannot write its own approval', amy.doc('approved/grace-church-ab12').set(appr({ by: 'amy@example.com' })));
await denied('… nor what it is told (cardChecks)', amy.doc('cardChecks/grace-church-ab12').set(check1()));
await denied('… nor a turns record', amy.doc('turns/' + KEY).set({ weeks: {}, need: [], count: 1, madeAt: '2026-12-21' }));
await denied('… nor a rounds record', amy.doc('rounds/grace-church-ab12').set({ seen: {} }));
await denied('a church cannot mark its own card as checked', amy.doc('cards/grace-church-ab12').update({ wait: false }));
await denied('another account cannot approve a card', ben.doc('approved/grace-church-ab12').set(appr({ by: 'ben@example.com' })));
await denied('… nor mark it checked', ben.doc('cards/grace-church-ab12').update({ wait: false }));
await allowed('the owner approves: the approval, what the church is told, and the card marked as checked – in one go', (() => {
  const b = owner.batch();
  b.set(owner.doc('approved/grace-church-ab12'), appr());
  b.set(owner.doc('cardChecks/grace-church-ab12'), check1());
  b.update(owner.doc('cards/grace-church-ab12'), { wait: false });
  return b.commit();
})());
await denied('the owner cannot change a church’s circle id', owner.doc('approved/grace-church-ab12').set(appr({ cid: 'circleZZZZZZZZZZ' })));
await denied('… nor approve in someone else’s name', owner.doc('approved/grace-church-ab12').set(appr({ by: 'ben@example.com' })));
await denied('… nor approve a hidden card that still has a name', owner.doc('approved/grace-church-ab12').set(appr({ card: hiddenPc({ title: 'Grace Church' }), photo: '' })));
await denied('… nor approve a hidden card with a photo', owner.doc('approved/grace-church-ab12').set(appr({ card: hiddenPc() })));
await denied('the owner marking a card checked may change nothing else on it', owner.doc('cards/grace-church-ab12').update({ wait: false, out: false }));
await allowed('the owner sends a card back with a reason the church will read', owner.doc('cardChecks/grace-church-ab12').set(check1({ state: 'back', why: 'Please leave out the phone number.' })));
await denied('… a reason over 300 characters → refused', owner.doc('cardChecks/grace-church-ab12').set(check1({ state: 'back', why: 'x'.repeat(301) })));
await denied('… an unknown state → refused', owner.doc('cardChecks/grace-church-ab12').set(check1({ state: 'maybe' })));
await allowed('the church reads what it was told', amy.doc('cardChecks/grace-church-ab12').get());
await denied('another church cannot read it', ben.doc('cardChecks/grace-church-ab12').get());
await denied('a church cannot read its approval', amy.doc('approved/grace-church-ab12').get());
await allowed('the owner reads the cards waiting to be checked', owner.collection('cards').where('wait', '==', true).get());
await denied('a church cannot list what churches were told', amy.collection('cardChecks').get());

console.log('The prayer circle: turns and rounds');
await allowed('anyone with the key may fetch a turns record – even signed out', nobody.doc('turns/' + 'T'.repeat(32)).get());
await denied('nobody may list them', nobody.collection('turns').get());
await denied('… not the owner either', owner.collection('turns').get());
await denied('nobody writes one (only the robot)', owner.doc('turns/' + 'T'.repeat(32)).set({ weeks: {} }));
await denied('rounds: a church cannot read one', ben.doc('rounds/other-church-cd34').get());
await denied('rounds: nor can the owner (robot only)', owner.doc('rounds/other-church-cd34').get());
await denied('rounds: nobody writes them', owner.doc('rounds/other-church-cd34').set({ seen: {} }));

console.log('The prayer circle: removing a church’s card');
await denied('another account cannot delete a church’s approval', ben.doc('approved/grace-church-ab12').delete());
await allowed('the owner deletes a church’s card, approval and what it was told', Promise.all([owner.doc('cards/grace-church-ab12').delete(), owner.doc('approved/grace-church-ab12').delete(), owner.doc('cardChecks/grace-church-ab12').delete()]));

console.log('The prayer circle: a church with a card in the office cannot have its registration taken over (Architect’s read F1)');
const hiddenChurch = (who) => who.doc('churches/hidden-church-mn78');
const hiddenCard = (extra) => sent(Object.assign({ card: hiddenPc(), photo: '', key: 'H'.repeat(32) }, extra || {}));
await denied('registered 10 days ago and never verified, with a card: another Google account cannot register it afresh', hiddenChurch(ben).set(entry('ben@example.com')));
await denied('… so it cannot read the card (or its fetch key)', ben.doc('cards/hidden-church-mn78').get());
await denied('… nor what the church was told', ben.doc('cardChecks/hidden-church-mn78').get());
await denied('… nor take the card out of the circle', ben.doc('cards/hidden-church-mn78').update({ out: true, wait: true, sentAt: ts() }));
await denied('… nor send another card in its place', ben.doc('cards/hidden-church-mn78').set(hiddenCard()));
await denied('… nor register it and take the card out in one go', (() => {
  const b = ben.batch();
  b.set(hiddenChurch(ben), entry('ben@example.com'));
  b.update(ben.doc('cards/hidden-church-mn78'), { out: true, wait: true, sentAt: ts() });
  return b.commit();
})());
await allowed('the church itself (the account that registered it) still changes its name and contact address', hiddenChurch(zed).update({ name: 'Hidden Church', contactEmail: 'zed2@example.com' }));
await allowed('… and still sends its card', zed.doc('cards/hidden-church-mn78').set(hiddenCard()));
await allowed('the owner deletes the church’s card', owner.doc('cards/hidden-church-mn78').delete());
await allowed('… and then its registration can be taken over again, as before', hiddenChurch(ben).set(entry('ben@example.com')));

console.log('Answers to prayer, shared with the churches that prayed (thanks)');
{
  const OTHER = 'other-church-cd34', LINK = 'link-church-kl56', V = '2026-12-01', tid = (pid, v, i) => 'thanks/' + pid + '_' + (v || V) + '_' + (i === undefined ? 0 : i);
  const at = (who, pid, v, i) => who.doc(tid(pid || OTHER, v, i));
  const ans = (extra) => Object.assign({ pid: OTHER, v: V, i: 0, state: 'yes', point: 'Rain', thanks: 'It rained!', on: '2026-11-03,2026-12-01', wait: true, sentAt: ts() }, extra || {});
  const without = (k, extra) => { const o = ans(extra); delete o[k]; return o; };
  // Seeded: two churches of Zed's – one registered with no card in the office, one with a card and an answer – and one signed in to by email link
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore();
    await db.doc('churches/nocard-church-pq12').set({ name: 'No Card Church', country: 'Kenya', ownerEmail: 'zed@example.com', contactEmail: 'zed@example.com', createdAt: new Date(), reg: REG });
    await db.doc('churches/third-church-rs34').set({ name: 'Third Church', country: 'Kenya', ownerEmail: 'zed@example.com', contactEmail: 'zed@example.com', createdAt: new Date(), reg: REG });
    await db.doc('cards/third-church-rs34').set({ card: pc(), photo: '', v: V, key: 'R'.repeat(32), out: false, wait: false, sentAt: new Date() });
    await db.doc('cards/' + LINK).set({ card: pc(), photo: '', v: V, key: 'L'.repeat(32), out: false, wait: false, sentAt: new Date() });
    await db.doc(tid('third-church-rs34')).set({ pid: 'third-church-rs34', v: V, i: 0, state: 'part', point: 'Jobs', thanks: '', on: V, wait: true, sentAt: new Date() });
  });
  // Who may send
  await allowed('the account that registered the church shares an answer', at(ben).set(ans()));
  await allowed('… and its second prayer point (i: 1), partly answered, with no thank-you line', at(ben, OTHER, V, 1).set(ans({ i: 1, state: 'part', thanks: '', on: V })));
  await denied('another Google account → refused', at(amy).set(ans()));
  await denied('… also when it says the answer is its own church’s (the id names another church)', at(amy).set(ans({ pid: 'grace-church-ab12' })));
  await denied('signed out → refused', at(nobody).set(ans()));
  await denied('an email Google has not checked → refused', at(google('ben@example.com', { email_verified: false })).set(ans()));
  await denied('the registering address, but signed in with an email link (not Google) → refused', at(passwordUser, LINK).set(ans({ pid: LINK })));
  await denied('a church that is not registered → refused', at(ben, 'not-registered-1').set(ans({ pid: 'not-registered-1' })));
  await denied('a registered church with no card in the office → refused', at(zed, 'nocard-church-pq12').set(ans({ pid: 'nocard-church-pq12' })));
  // The id says whose it is, which card and which point
  await denied('an id with another day than v → refused', at(ben, OTHER, '2026-11-03').set(ans()));
  await denied('an id with another point than i → refused', at(ben, OTHER, V, 1).set(ans()));
  await denied('an id with something after it → refused', ben.doc(tid(OTHER) + '_x').set(ans()));
  await denied('an id that is the project id alone → refused', ben.doc('thanks/' + OTHER).set(ans()));
  await denied('i of 2 → refused', at(ben, OTHER, V, 2).set(ans({ i: 2 })));
  await denied('i as a word → refused', at(ben).set(ans({ i: '0' })));
  // What it may hold
  await denied('still praying is not an answer to share → refused', at(ben).set(ans({ state: 'still' })));
  await allowed('a prayer point and a thank-you line of exactly 160 characters', at(ben).set(ans({ point: 'x'.repeat(160), thanks: 'y'.repeat(160) })));
  await denied('a prayer point of 161 characters → refused', at(ben).set(ans({ point: 'x'.repeat(161) })));
  await denied('no prayer point → refused', at(ben).set(ans({ point: '' })));
  await denied('a thank-you line of 161 characters → refused', at(ben).set(ans({ thanks: 'x'.repeat(161) })));
  await denied('a thank-you line that is not text → refused', at(ben).set(ans({ thanks: ['x'] })));
  const days = (n) => Array.from({ length: n }, (_, k) => '2026-10-' + String(k + 1).padStart(2, '0')).join(',');
  await allowed('the days of 12 cards', at(ben).set(ans({ on: days(12) })));
  await denied('the days of 13 cards → refused', at(ben).set(ans({ on: days(13) })));
  for (const on of ['', '2026-11-03,', '2026-11-03, 2026-12-01', 'last March', '2026-11-3']) await denied('days written as “' + on + '” → refused', at(ben).set(ans({ on })));
  await denied('days as a list → refused', at(ben).set(ans({ on: [V] })));
  await denied('an extra field (a name, say) → refused', at(ben).set(ans({ who: 'Someone' })));
  await denied('sent as already checked (wait: false) → refused', at(ben).set(ans({ wait: false })));
  await denied('… or with ok: true → refused', at(ben).set(ans({ ok: true })));
  await denied('… or as already gone out → refused', at(ben).set(ans({ went: '2026-12-07', n: 3, nm: true })));
  await denied('sentAt must be the server’s time', at(ben).set(ans({ sentAt: new Date('2026-01-01') })));
  for (const k of ['v', 'state', 'thanks', 'on', 'wait', 'sentAt']) await denied('without ' + k + ' → refused', at(ben).set(without(k)));
  // Reading: its own only
  await allowed('the church reads its own answer', at(ben).get());
  await allowed('… and asks about one that is not there (told so, not refused)', at(ben, OTHER, '2026-01-01').get());
  await denied('a church cannot read another church’s answer', at(ben, 'third-church-rs34').get());
  await denied('… nor ask whether it has one', at(amy, 'third-church-rs34', '2026-01-01').get());
  await denied('signed out → cannot read one', at(nobody).get());
  await denied('a church cannot list answers', ben.collection('thanks').get());
  await denied('… not even by asking for its own only (rules are not filters)', ben.collection('thanks').where('pid', '==', OTHER).get());
  await allowed('the owner reads the answers waiting to be checked', owner.collection('thanks').where('wait', '==', true).get());
  await allowed('… and one church’s, to remove them with its card', owner.collection('thanks').where('pid', '==', OTHER).get());
  // The owner's check
  await at(ben).set(ans());
  let seen = (await at(owner).get()).data().sentAt;
  const checked = (extra) => Object.assign({ wait: false, ok: true, why: '', okAt: ts(), by: 'owner@example.org', seen }, extra || {});
  await denied('a church cannot mark its own answer as checked', at(ben).update(checked({ by: 'ben@example.com' })));
  await denied('… nor can another account', at(amy).update(checked({ by: 'amy@example.com' })));
  for (const [k, v] of [['point', 'Other words'], ['thanks', 'Other words'], ['state', 'part'], ['on', V], ['sentAt', ts()], ['went', '2026-12-07'], ['n', 3], ['nm', false]]) await denied('the owner checking an answer cannot change ' + k, at(owner).update(checked({ [k]: v })));
  await denied('… nor check it in someone else’s name', at(owner).update(checked({ by: 'ben@example.com' })));
  await denied('… nor with another time than the server’s', at(owner).update(checked({ okAt: new Date('2026-01-01') })));
  await denied('… nor say it goes out with a reason beside it', at(owner).update(checked({ why: 'Hm' })));
  await denied('… nor leave it waiting', at(owner).update(checked({ wait: true })));
  await denied('… nor without saying which record he was looking at', (() => { const o = checked(); delete o.seen; return at(owner).update(o); })());
  await denied('sent back with a reason over 300 characters → refused', at(owner).update(checked({ ok: false, why: 'x'.repeat(301) })));
  await allowed('the owner checks it', at(owner).update(checked()));
  await allowed('… and may still send it back, with a reason', at(owner).update(checked({ ok: false, why: 'Please leave out the name of the street.' })));
  await allowed('the church reads why', at(ben).get());
  // Sent again: the whole record is new, so it waits again
  await allowed('the robot has marked it as gone out', env.withSecurityRulesDisabled(ctx => ctx.firestore().doc(tid(OTHER)).update({ ok: true, why: '', went: '2026-12-07', n: 14, nm: true })));
  await denied('a church cannot change only its words and keep the check', at(ben).update({ thanks: 'Other words', sentAt: ts() }));
  await allowed('the church sends it again, changed', at(ben).set(ans({ thanks: 'Two inches of rain!' })));
  const now = (await at(owner).get()).data();
  await check('… the check, the Monday and the counts are gone, and it waits', now.wait === true && !['ok', 'why', 'okAt', 'by', 'seen', 'went', 'n', 'nm'].some(k => k in now) ? Promise.resolve() : Promise.reject(new Error(JSON.stringify(Object.keys(now)))));
  await denied('the owner cannot check it as the record he saw before (seen is the old sentAt)', at(owner).update(checked()));
  seen = now.sentAt;
  await allowed('… only as it is now', at(owner).update(checked()));
  // Taking back
  await denied('a church cannot delete another church’s answer', at(ben, 'third-church-rs34').delete());
  await denied('… nor can someone signed out', at(nobody).delete());
  await allowed('the church takes its own answer back', at(ben).delete());
  await allowed('… and again, when it is already gone', at(ben).delete());
  await allowed('the owner deletes an answer', at(owner, 'third-church-rs34').delete());
}

console.log('Anything else');
await denied('a collection not in the rules → denied', owner.doc('people/p1').get());

await env.cleanup();
console.log(fails ? '\n' + fails + ' office rules test(s) FAILED' : '\nAll office rules tests passed');
process.exit(fails ? 1 : 0);
