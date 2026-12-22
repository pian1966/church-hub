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
await denied('nobody deletes a church’s entry', amy.doc('churches/grace-church-ab12').delete());

console.log('Reading churches');
await allowed('a church reads its own entry', amy.doc('churches/grace-church-ab12').get());
await denied('… but not another church’s', amy.doc('churches/other-church-cd34').get());
await denied('signed out → cannot read a church', nobody.doc('churches/other-church-cd34').get());
// Rules review O1: nobody can hold a church's place by registering it first
await allowed('a registration never verified and older than 7 days may be taken over by the church registering afresh', ben.doc('churches/stale-church-ef56').set(entry('ben@example.com')));
await denied('… but not a verified one', ben.doc('churches/kept-church-gh78').set(entry('ben@example.com')));
await denied('… nor a fresh one (under 7 days)', amy.doc('churches/other-church-cd34').set(entry('amy@example.com')));
await denied('nobody but the owner may list churches', amy.collection('churches').get());
await denied('… not even signed out', nobody.collection('churches').get());
await allowed('the owner reads every church', owner.collection('churches').get());

console.log('A church’s counts (reports)');
await allowed('the account that registered the church sends its counts', amy.doc('reports/grace-church-ab12').set(report()));
await denied('another account cannot send counts for that church', ben.doc('reports/grace-church-ab12').set(report()));
await denied('no counts for a church that is not registered', amy.doc('reports/not-registered-1').set(report()));
await denied('a field about a person → denied', amy.doc('reports/grace-church-ab12').set(report({ topUser: 'someone@example.com' })));
await denied('a number that is not a whole count → denied', amy.doc('reports/grace-church-ab12').set(report({ members_total: 'lots' })));
await denied('an unknown plan → denied', amy.doc('reports/grace-church-ab12').set(report({ plan: 'free' })));
await denied('a church cannot read its counts back (only the owner reads)', amy.doc('reports/grace-church-ab12').get());
await allowed('the owner reads the counts', owner.doc('reports/grace-church-ab12').get());

console.log('What the robot writes (dashboard rows, months, parts of the app)');
for (const p of ['counts/other-church-cd34', 'monthly/2026-11', 'modules/people']) {
  await denied(p.split('/')[0] + ': a church cannot read it', ben.doc(p).get());
  await allowed(p.split('/')[0] + ': the owner reads it', owner.doc(p).get());
  await denied(p.split('/')[0] + ': not even the owner writes it (the robot does)', owner.doc(p).set({ x: 1 }));
}

console.log('Licences');
await allowed('anyone, even signed out, may get one church’s licence by its id', nobody.doc('licences/other-church-cd34').get());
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

console.log('Anything else');
await denied('a collection not in the rules → denied', owner.doc('people/p1').get());

await env.cleanup();
console.log(fails ? '\n' + fails + ' office rules test(s) FAILED' : '\nAll office rules tests passed');
process.exit(fails ? 1 : 0);
