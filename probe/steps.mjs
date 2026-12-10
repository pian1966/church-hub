/*
 * How many of Firestore's 1,000 steps a message write takes (not part of the app; a measuring tool for pull request 518).
 * For each rules file and each case, a padding function of known cost is put in front of the messages create check, and the
 * largest padding at which the write still passes is found. Calibration: the same padding alone on a collection of its own.
 *   npx firebase emulators:exec --only firestore --project demo-probe "node probe/steps.mjs main=firestore.rules branch=pr/firestore.rules"
 * Made-up people only.
 */
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';

const files = process.argv.slice(2).map(a => { const [label, path] = a.split('='); return { label, text: readFileSync(path, 'utf8') }; });
const ANCHOR = '      allow create: if anyone() && okAt()\n        && (!id.matches(';
// Padding as a tree of small functions (one long && chain is "too complex" for the compiler): padq<i> costs about 2^i units
const TREE = Array.from({ length: 11 }, (_, i) => i === 0 ? 'function padq0() { return request.time != null; }' : 'function padq' + i + '() { return padq' + (i - 1) + '() && padq' + (i - 1) + '(); }').join('\n    ');
const pad = n => { const b = []; for (let i = 0; i < 11; i++) if (n & (1 << i)) b.push('padq' + i + '()'); return 'function pad() { return ' + (b.length ? b.join(' && ') : 'true') + '; }'; };
function padded(text, n) {
  if (text.indexOf(ANCHOR) < 0) throw new Error('anchor not found');
  return text.replace('    match /messages/{id} {\n', '    ' + TREE + '\n    ' + pad(n) + '\n    match /probe/{x} { allow create: if pad(); }\n    match /messages/{id} {\n')
    .replace(ANCHOR, ANCHOR.replace('if anyone()', 'if pad() && anyone()'));
}

// The birth dates are in details/{id}, where the app keeps them (js/store.js split); a 17-year-old is born 17 years ago today
const ago = n => { const d = new Date().toISOString().slice(0, 10); return String(Number(d.slice(0, 4)) - n) + d.slice(4); };
const PIN = '27825550100-1@pin.church-hub.invalid';   // a number-and-PIN sign-in (firestore.rules pinUser)
const NAMES = { p70: 'Ann Reader', p72: 'Kid Child', p74: 'Sam Visitor', p77: 'Lyn Librarian', p78: 'Pat Pastor', p80: 'Ada Four', p81: 'Bo Four', p82: 'Cy Four', p83: 'Di Four', p84: 'Zoe Second',
  p85: 'Kay Kidsmin', p86: 'Sue Secretary', p87: 'May Family', p88: 'Tom Teen' };
const person = (pid, cat, more) => { const [f, l] = NAMES[pid].split(' '); return Object.assign({ firstName: f, lastName: l, familyRole: 'adult', category: cat || 'Church Partner', active: true }, more); };
const LIB = ['p77', 'p84', 'p83'];
const base = {
  'people/p70': person('p70'), 'people/p72': person('p72', 'Church Partner', { familyRole: 'child' }), 'people/p74': person('p74', 'Attender'), 'people/p77': person('p77'),
  'people/p78': person('p78', 'Staff', { appRole: 'pastor' }), 'people/p84': person('p84'),
  'people/p80': person('p80', 'Attender'), 'people/p81': person('p81', 'Attender'), 'people/p82': person('p82', 'Attender'), 'people/p83': person('p83', 'Attender'),
  'people/p85': person('p85'), 'people/p86': person('p86', 'Staff'), 'people/p87': person('p87', 'Attender'), 'people/p88': person('p88', 'Attender'),
  'details/p87': { birthDate: '1980-01-01', familyRole: 'adult', keyDates: [] }, 'details/p88': { birthDate: ago(17), familyRole: 'adult', keyDates: [] },
  'roles/att@example.com': { role: 'member', personId: 'p74' }, 'roles/four@example.com': { role: 'member', personId: 'p80', also: ['p81', 'p82', 'p83'] },
  'roles/kid@example.com': { role: 'member', personId: 'p72' },
  'roles/four8@example.com': { role: 'member', personId: 'p80', also: ['p81', 'p82', 'p70'] },   // only the fourth a Church Partner: not an attendee sign-in
  // The same four on a number-and-PIN sign-in. The app never shares one (a code's claim writes also: []), but the rules would let an
  // Administrator write it by hand, so it is measured as the worst case
  ['roles/' + PIN]: { role: 'member', roles: ['member'], personId: 'p80', also: ['p81', 'p82', 'p70'], people: {}, invite: 'X', name: '', linkedAt: '2026-12-10', login: '27825550100', pinV: 1, uid: 'uid-' + PIN },
  'messages/om3': { kind: 'people', groupId: '', audience: '', title: 'Sunday', body: 'See you', fromId: 'p74', fromName: NAMES.p74, to: ['p70'], deliveredBy: ['p74'], readBy: ['p74'] },
  // a family on one sign-in: the parent, the children's minister, the church secretary and a 17-year-old marked as an adult
  'roles/fam4@example.com': { role: 'member', personId: 'p87', also: ['p85', 'p86', 'p88'] },
  'messages/om1': { kind: 'people', groupId: '', audience: '', title: 'Sunday', body: 'See you', fromId: 'p78', fromName: NAMES.p78, to: ['p83'], deliveredBy: ['p78'], readBy: ['p78'] },
  'messages/om2': { kind: 'people', groupId: '', audience: '', title: 'Sunday', body: 'See you', fromId: 'p70', fromName: NAMES.p70, to: ['p83'], deliveredBy: ['p70'], readBy: ['p70'] },
  'messages/lm1': { kind: 'library', groupId: '', audience: '', title: 'A question', body: 'Do you have it?', fromId: 'p74', fromName: NAMES.p74, to: LIB, deliveredBy: ['p74'], readBy: ['p74'] }
};
const msg = (from, to, more) => Object.assign({ kind: 'direct', groupId: '', audience: '', title: 'Re: Sunday', body: 'Thank you', fromId: from, fromName: NAMES[from], to,
  deliveredBy: [from], readBy: [from], createdAt: '2026-12-10T08:00:00.000Z', updatedAt: '2026-12-10T08:00:00.000Z' }, more);
const lib = (from, to, aud) => msg(from, to, { kind: 'library', title: 'A question', body: 'Do you have it?', audience: aud || '' });
const annie = { 'people/p70': person('p70', 'Church Partner', { preferredName: 'Annie' }) };   // known as Annie: her name matches through the second half of namedAs
const settings = more => Object.assign({ churchName: 'Probe', librarianIds: LIB }, more);
const kids = more => settings(Object.assign({ childMinisterIds: ['p85'], secretaryIds: ['p86'], seniorPastorId: 'p78' }, more));
const CASES = [
  { name: 'Di (4th on a four-attendee sign-in) replies to a Pastor, default Attendees settings', email: 'four@example.com', settings: settings({}), doc: () => msg('p83', ['p78'], { replyTo: 'om1' }) },
  { name: 'Di replies to a non-minister with "reply" ticked', email: 'four@example.com', settings: settings({ attendeeCan: ['names', 'write', 'reply'] }), doc: () => msg('p83', ['p70'], { replyTo: 'om2' }) },
  { name: 'Ann (4th on a four-person sign-in, the only Church Partner) replies to a non-minister, default settings', email: 'four8@example.com', settings: settings({}), doc: () => msg('p70', ['p74'], { replyTo: 'om3' }) },
  { name: '…the same, named by her known-as name (Annie Reader)', email: 'four8@example.com', settings: settings({}), extra: annie, doc: () => msg('p70', ['p74'], { replyTo: 'om3', fromName: 'Annie Reader' }) },
  { name: '…the same four on a number-and-PIN sign-in', email: PIN, pin: true, settings: settings({}), doc: () => msg('p70', ['p74'], { replyTo: 'om3' }) },
  { name: '…the PIN sign-in and the known-as name together', email: PIN, pin: true, settings: settings({}), extra: annie, doc: () => msg('p70', ['p74'], { replyTo: 'om3', fromName: 'Annie Reader' }) },
  { name: 'Di (an attendee librarian) answers a message to the librarians', email: 'four@example.com', settings: settings({}), doc: () => msg('p83', ['p74'], { replyTo: 'lm1' }), needs: 'library' },
  { name: 'Ada (four-attendee sign-in) writes to the librarians', email: 'four@example.com', settings: settings({}), doc: () => lib('p80', ['p77', 'p84']), needs: 'library' },
  { name: 'An attendee writes to the librarians', email: 'att@example.com', settings: settings({}), doc: () => lib('p74', LIB), needs: 'library' },
  { name: 'A child (own sign-in): the librarians and the children\'s minister', email: 'kid@example.com', settings: kids({}), doc: () => lib('p72', LIB.concat(['p85']), 'children'), needs: 'childMinisterIds' },
  { name: 'A child (own sign-in), no children\'s ministers or secretary: the Rector', email: 'kid@example.com', settings: kids({ childMinisterIds: [], secretaryIds: [] }), doc: () => lib('p72', LIB.concat(['p78']), 'rector'), needs: 'childMinisterIds' },
  { name: 'A 17-year-old by birth date (in details/) on the four-person family sign-in (minister and secretary left out): the Rector', email: 'fam4@example.com', settings: kids({}), doc: () => lib('p88', LIB.concat(['p78']), 'rector'), needs: 'childMinisterIds' },
  { name: 'The parent on that sign-in (an adult): exactly the librarians', email: 'fam4@example.com', settings: kids({}), doc: () => lib('p87', LIB), needs: 'childMinisterIds' }
];

let n = 0;
async function attempt(text, padN, kase) {
  const env = await initializeTestEnvironment({ projectId: 'demo-probe-' + (n++), firestore: { rules: padN < 0 ? text : padded(text, padN) } });
  try {
    await env.withSecurityRulesDisabled(async ctx => { const d = ctx.firestore(); for (const p of Object.keys(base)) await d.doc(p).set(base[p]); if (kase) { await d.doc('settings/church').set(kase.settings); for (const p of Object.keys(kase.extra || {})) await d.doc(p).set(kase.extra[p]); } });
    const db = env.authenticatedContext('uid-' + (kase ? kase.email : 'x'), { email: kase ? kase.email : 'att@example.com', email_verified: !(kase && kase.pin) }).firestore();
    try { await (kase ? db.doc('messages/probe').set(kase.doc()) : db.doc('probe/x').set({ a: 1 })); return { ok: true }; }
    catch (e) { return { ok: false, why: String(e.message || e).replace(/\s+/g, ' ').replace(/.*(maximum of 1000 expressions|false for 'create').*/, '$1').slice(0, 200) }; }
  } finally { await env.cleanup(); }
}
// The largest padding (0..hi) at which the write still passes; -1 if it doesn't pass even with none
async function largest(text, kase, hi) {
  const zero = await attempt(text, 0, kase);
  if (!zero.ok) return { max: -1, why: zero.why };
  let lo = 0, top = hi;
  while (lo < top) { const mid = Math.ceil((lo + top) / 2); if ((await attempt(text, mid, kase)).ok) lo = mid; else top = mid - 1; }
  const over = await attempt(text, lo + 1, kase);
  return { max: lo, why: over.why };
}

for (const f of files) {
  const cal = await largest(f.text, null, 1200);
  const per = 1000 / (cal.max + 1);
  console.log('\n== ' + f.label + ' ==\ncalibration: padding alone passes up to ' + cal.max + ' units (about ' + per.toFixed(2) + ' steps a unit); refused after with: ' + cal.why);
  for (const k of CASES) {
    if (k.needs && f.text.indexOf(k.needs) < 0) { console.log('- ' + k.name + ': not in these rules'); continue; }
    const raw = await attempt(f.text, -1, k);
    const r = await largest(f.text, k, cal.max);
    console.log('- ' + k.name + ' [as written: ' + (raw.ok ? 'allowed' : 'REFUSED, ' + raw.why) + ']: ' + (r.max < 0 ? 'REFUSED with no padding: ' + r.why : 'about ' + Math.round(1000 - (r.max + 1) * per) + ' of 1,000 steps (room for ' + r.max + ' units; then: ' + r.why + ')'));
  }
}
process.exit(0);
