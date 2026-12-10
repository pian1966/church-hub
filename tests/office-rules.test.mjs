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
  await db.doc('licences/other-church-cd34').set({ token: 'made.up' });
  await db.doc('payments/p1').set({ projectId: 'other-church-cd34', amount: 50 });
  await db.doc('grants/other-church-cd34').set({ until: '2027-12-31', why: 'Test', by: 'owner@example.org' });
  await db.doc('counts/other-church-cd34').set({ church: 'Other Church', setup_status: 'live' });
  await db.doc('monthly/2026-11').set({ month: '2026-11', churches_live: 1 });
  await db.doc('modules/people').set({ module: 'people', churches_enabled: 1 });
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

console.log('Anything else');
await denied('a collection not in the rules → denied', owner.doc('people/p1').get());

await env.cleanup();
console.log(fails ? '\n' + fails + ' office rules test(s) FAILED' : '\nAll office rules tests passed');
process.exit(fails ? 1 : 0);
