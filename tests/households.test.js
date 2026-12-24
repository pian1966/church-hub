// Run: node tests/households.test.js – households and the adults responsible for children.
const HS = require('../js/households.js');
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ✓ ' : '  ✗ ') + msg); if (!cond) fails++; };
const people = [
  { id: 'mum', familyRole: 'adult', familyId: 'h1' }, { id: 'dad', familyRole: 'adult', familyId: 'h2' }, { id: 'step', familyRole: 'adult', familyId: 'h1' },
  { id: 'kid', familyRole: 'child', familyId: 'h1', householdIds: ['h2'] }, { id: 'lone', familyRole: 'child', familyId: '' },
  { id: 'gone', familyRole: 'adult', familyId: 'h1', active: false }
];
console.log('Households');
ok(HS.householdsOf(people[3]).join() === 'h1,h2', 'a child of separated parents lives in both homes');
ok(HS.inHousehold(people[3], 'h2') && !HS.inHousehold(people[0], 'h2'), 'in a household by main home or extra home');

console.log('Suggested parents (upgrade)');
const sug = HS.suggestedLinks(people, []);
ok(sug.filter(l => l.childId === 'kid').map(l => l.adultId).sort().join() === 'dad,mum,step', 'the adults of every home the child lives in (not someone who has left)');
ok(sug.every(l => !l.confirmed && l.canConsent), 'unconfirmed, so a person checks them (e.g. the step-parent shouldn’t consent)');
ok(HS.suggestedLinks(people, [{ childId: 'kid', adultId: 'mum' }]).every(l => l.childId !== 'kid'), 'children who already have links are left alone');

console.log('Who can consent, and what needs doing');
const links = [
  { childId: 'kid', adultId: 'mum', relationship: 'Mother', canConsent: true, confirmed: true },
  { childId: 'kid', adultId: 'step', relationship: 'Step-parent', canConsent: false, confirmed: false },
  { childId: 'kid', adultId: '', name: 'Granny', relationship: 'Trusted collector', canConsent: true, confirmed: true }
];
ok(HS.consentAdults('kid', links).map(l => l.adultId).join() === 'mum', 'only adults in Church & Trellis marked “can give consent”');
const nd = HS.needs(people, links);
ok(nd.noConsenter.map(c => c.id).join() === 'lone' && nd.unconfirmed.map(c => c.id).join() === 'kid', 'to-dos: a child with nobody to consent; links still to confirm');
ok(HS.defaultsFor('Step-parent').canConsent === false && HS.defaultsFor('Legal guardian').canConsent === true && HS.defaultsFor('Trusted collector').mayCollect, 'sensible defaults per relationship');

console.log('Couples and wedding anniversaries');
{
  const W = d => [{ label: 'Wedding anniversary', date: d }];
  const P = [
    // h1: a married couple; only Karen has the anniversary
    { id: 'brian', firstName: 'Brian', lastName: 'Fourie', familyId: 'h1', familyRole: 'adult', maritalStatus: 'Married', birthDate: '1975-03-12' },
    { id: 'karen', firstName: 'Karen', lastName: 'Fourie', familyId: 'h1', familyRole: 'adult', maritalStatus: 'Married', birthDate: '1978-07-01', keyDates: W('2001-04-21') },
    { id: 'kidf', firstName: 'Mia', lastName: 'Fourie', familyId: 'h1', familyRole: 'child' },
    // h2: grandparents plus their married son and his wife (wife has a different surname)
    { id: 'gpa', lastName: 'Smith', familyId: 'h2', familyRole: 'adult', maritalStatus: 'Married', birthDate: '1950-01-01', keyDates: W('1972-06-10') },
    { id: 'gma', lastName: 'Smith', familyId: 'h2', familyRole: 'adult', maritalStatus: 'Married', birthDate: '1952-01-01' },
    { id: 'son', lastName: 'Smith', familyId: 'h2', familyRole: 'adult', maritalStatus: 'Married', birthDate: '1980-01-01', keyDates: W('2010-02-14') },
    { id: 'dil', lastName: 'Jones', familyId: 'h2', familyRole: 'adult', maritalStatus: 'Married', birthDate: '1982-01-01', keyDates: W('2010-02-14') },
    // h3: married, partner's status not recorded, same surname
    { id: 'tom', lastName: 'Nkosi', familyId: 'h3', familyRole: 'adult', maritalStatus: 'Married', keyDates: W('2015-09-05') },
    { id: 'zan', lastName: 'Nkosi', familyId: 'h3', familyRole: 'adult', maritalStatus: '' },
    // h4: married woman living with her single brother – not a couple
    { id: 'sis', lastName: 'Botha', familyId: 'h4', familyRole: 'adult', maritalStatus: 'Married', keyDates: W('2012-01-01') },
    { id: 'bro', lastName: 'Botha', familyId: 'h4', familyRole: 'adult', maritalStatus: 'Single' },
    // h5: both married with different dates; h6: a widow whose husband died
    { id: 'x1', lastName: 'Zulu', familyId: 'h5', familyRole: 'adult', maritalStatus: 'Married', keyDates: W('2000-01-01') },
    { id: 'x2', lastName: 'Zulu', familyId: 'h5', familyRole: 'adult', maritalStatus: 'Married', keyDates: W('2000-01-02') },
    { id: 'w1', lastName: 'Pike', familyId: 'h6', familyRole: 'adult', maritalStatus: 'Married', keyDates: W('1990-01-01') },
    { id: 'w2', lastName: 'Pike', familyId: 'h6', familyRole: 'adult', maritalStatus: 'Married', deceasedAt: '2026-01-01' },
    // h7: partners (one not recorded yet); h8: one Married, one Partner - not paired
    { id: 'pa', lastName: 'Dube', familyId: 'h7', familyRole: 'adult', maritalStatus: 'Partner', keyDates: W('2019-05-05') },
    { id: 'pb', lastName: 'Dube', familyId: 'h7', familyRole: 'adult', maritalStatus: 'Not known' },
    { id: 'm1', lastName: 'Shah', familyId: 'h8', familyRole: 'adult', maritalStatus: 'Married' },
    { id: 'm2', lastName: 'Shah', familyId: 'h8', familyRole: 'adult', maritalStatus: 'Partner' }
  ];
  const F = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'h7', 'h8'].map(id => ({ id }));
  const cs = HS.couples(P, F), find = (a, b) => cs.filter(c => [c.a, c.b].sort().join() === [a, b].sort().join())[0];
  const fk = find('brian', 'karen');
  ok(fk && fk.sure && fk.copy && fk.copy.from === 'karen' && fk.copy.to === 'brian' && fk.copy.date === '2001-04-21', 'the only two adults: a sure couple, and Karen’s anniversary is suggested for Brian');
  ok(find('son', 'dil') && find('gpa', 'gma') && !find('son', 'gma') && !find('gpa', 'son'), 'several married adults: paired by the same anniversary, surname and age (not parent with son)');
  ok(find('gpa', 'gma').copy.to === 'gma' && !find('gpa', 'gma').sure && !find('son', 'dil').copy, 'grandparents: copy to Granny (a likely couple); son and wife already match');
  const nk = find('tom', 'zan');
  ok(nk && nk.kind === 'spouse' && nk.mark.id === 'zan' && nk.mark.status === 'Married' && nk.copy.to === 'zan', 'partner with no marital status: suggest marking them married and copying the date');
  ok(!find('sis', 'bro'), 'a married person and their single brother are not a couple');
  ok(find('x1', 'x2') && find('x1', 'x2').differ && !find('x1', 'x2').copy, 'different anniversaries are flagged, nothing copied');
  ok(!cs.some(c => c.a === 'w2' || c.b === 'w2'), 'someone who has died is never suggested');
  const pd = find('pa', 'pb');
  ok(pd && pd.kind === 'partner' && !pd.copy && !pd.differ && pd.mark.id === 'pb' && pd.mark.status === 'Partner', 'partners: suggested as partners, no anniversary copied');
  ok(!find('m1', 'm2'), 'one Married and one Partner are not paired (statuses disagree)');
  ok(find('brian', 'karen').kind === 'spouse', 'married couples are spouses');
  const F2 = F.map(f => f.id === 'h1' ? { id: 'h1', notCouples: [HS.pairKey('karen', 'brian')] } : f);
  ok(!HS.couples(P, F2).some(c => c.a === 'brian' || c.b === 'brian'), '“not a couple” is remembered');
  ok(HS.couplesToCheck(P, F).some(c => c.a === 'son' || c.b === 'son'), 'to check: couples not yet confirmed, even with nothing to fix');
  const F3 = F.map(f => f.id === 'h2' ? { id: 'h2', couples: [HS.pairKey('son', 'dil'), HS.pairKey('gpa', 'gma')] } : f);
  const c3 = HS.couples(P, F3), sd = c3.find(c => [c.a, c.b].sort().join() === 'dil,son');
  ok(sd.confirmed && sd.sure && !HS.couplesToCheck(P, F3).some(c => c.a === 'son' || c.b === 'son'), 'a confirmed couple is certain and drops off the list');
  ok(HS.couplesToCheck(P, F3).some(c => [c.a, c.b].sort().join() === 'gma,gpa'), '…unless there’s still something to fix (Granny’s anniversary)');
  // Chosen by hand (Edit details → Spouse or partner): wherever each lives, ahead of the household's guesses
  const away = [
    { id: 'ann', firstName: 'Ann', lastName: 'Ndlovu', familyRole: 'adult', familyId: 'hx', maritalStatus: 'Married', spouseId: 'ben', keyDates: [{ label: 'Wedding anniversary', date: '1999-01-02' }] },
    { id: 'ben', firstName: 'Ben', lastName: 'Ndlovu', familyRole: 'adult', familyId: 'hy', spouseId: 'ann' },
    { id: 'cat', firstName: 'Cat', lastName: 'Ndlovu', familyRole: 'adult', familyId: 'hy', maritalStatus: 'Married' },
    { id: 'dee', firstName: 'Dee', lastName: 'Moyo', familyRole: 'adult', familyId: 'hz', maritalStatus: 'Partner', spouseId: 'eve' },
    { id: 'eve', firstName: 'Eve', lastName: 'Khumalo', familyRole: 'adult', familyId: 'hz', maritalStatus: 'Partner', spouseId: 'dee' },
    { id: 'fay', firstName: 'Fay', lastName: 'Dube', familyRole: 'adult', familyId: 'hq', maritalStatus: 'Married', spouseId: 'gus' },
    { id: 'gus', firstName: 'Gus', lastName: 'Dube', familyRole: 'adult', familyId: 'hq', maritalStatus: 'Married', spouseId: 'fay', deceasedAt: '2025-01-01' }
  ], AF = ['hx', 'hy', 'hz', 'hq'].map(id => ({ id }));
  const ca = HS.couples(away, AF), ab = ca.find(c => [c.a, c.b].sort().join() === 'ann,ben');
  ok(ab && ab.explicit && ab.confirmed && ab.kind === 'spouse' && ab.mark.id === 'ben' && ab.copy.to === 'ben', 'a couple chosen by hand who live apart: certain, with Ben’s marital status and anniversary to fill in');
  ok(!ca.some(c => c.a === 'cat' || c.b === 'cat'), '…and Ben isn’t also paired with Cat, who lives with him');
  ok(ca.some(c => [c.a, c.b].sort().join() === 'dee,eve' && c.kind === 'partner' && c.explicit), 'partners chosen by hand stay partners');
  ok(!ca.some(c => c.a === 'fay' || c.b === 'fay'), 'not when one of them has died');
  ok(HS.lateSpouseSuggestions(away.map(p => p.id === 'fay' ? Object.assign({}, p, { maritalStatus: 'Widowed' }) : p), p => !!p.deceasedAt).some(x => x.a === 'fay' && x.b === 'gus'),
    'the late spouse suggestion uses the spouse chosen by hand');
}

console.log('Late spouses: who a widow or widower was probably married to');
{
  const W = d => [{ label: 'Wedding anniversary', date: d }];
  const P = [
    { id: 'elsa', firstName: 'Elsa', lastName: 'van der Merwe', familyRole: 'adult', familyId: 'h1', maritalStatus: 'Widowed', birthDate: '1950-03-01', keyDates: W('1975-06-07') },
    { id: 'johan', firstName: 'Johan', lastName: 'van der Merwe', familyRole: 'adult', familyId: 'h1', maritalStatus: 'Married', birthDate: '1948-01-01', deceasedAt: '2026-02-02', keyDates: W('1975-06-07') },
    { id: 'ruth', firstName: 'Ruth', lastName: 'Smith', familyRole: 'adult', familyId: 'h2', maritalStatus: 'Widowed', email: 'smiths@example.com', birthDate: '1945-01-01' },
    { id: 'bob', firstName: 'Bob', lastName: 'Smith', familyRole: 'adult', familyId: '', email: 'SMITHS@example.com', deceasedAt: '2019-05-05' },
    { id: 'tom', firstName: 'Tom', lastName: 'Smith', familyRole: 'adult', familyId: '', birthDate: '1990-01-01', deceasedAt: '2021-01-01' },
    { id: 'ann', firstName: 'Ann', lastName: 'Jones', familyRole: 'adult', familyId: 'h3', maritalStatus: 'Married', deceasedAt: '2024-01-01', mobile: '082 111 2222' },
    { id: 'ben', firstName: 'Ben', lastName: 'Jones', familyRole: 'adult', familyId: '', maritalStatus: 'Married', deceasedAt: '2020-01-01', mobile: '+27 82 111 2222' },
    { id: 'kid', firstName: 'Kid', lastName: 'Smith', familyRole: 'child', familyId: 'h2', deceasedAt: '2010-01-01' },
    { id: 'lone', firstName: 'Lone', lastName: 'Ndlovu', familyRole: 'adult', familyId: 'h9', maritalStatus: 'Widowed' }
  ];
  const dead = p => !!p.deceasedAt;
  const s = HS.lateSpouseSuggestions(P, dead), pair = (a, b) => s.find(x => x.a === a && x.b === b);
  ok(pair('elsa', 'johan') && pair('elsa', 'johan').reasons.includes('same household') && pair('elsa', 'johan').reasons.includes('same wedding date'), 'a widow is matched with the husband in her household with the same wedding date');
  ok(pair('ruth', 'bob') && ['same email', 'same surname'].every(r => pair('ruth', 'bob').reasons.includes(r)), 'a widow matched by a shared email and surname (not to the much younger Tom Smith)');
  ok(!s.some(x => x.b === 'tom'), 'someone 45 years younger isn’t suggested');
  ok(s.some(x => [x.a, x.b].sort().join() === 'ann,ben' && x.bothDied), 'two people who have both died can be suggested (same phone and surname)');
  ok(!s.some(x => x.b === 'kid' || x.a === 'kid') && !s.some(x => x.a === 'lone'), 'children never; no suggestion without enough clues');
  ok(s.every(x => s.filter(y => [y.a, y.b].includes(x.a) || [y.a, y.b].includes(x.b)).length === 1), 'each person in at most one suggestion');
  const P2 = P.map(p => p.id === 'elsa' ? Object.assign({}, p, { notLateSpouse: ['johan'] }) : p.id === 'ruth' ? Object.assign({}, p, { lateSpouseSet: true }) : p);
  const s2 = HS.lateSpouseSuggestions(P2, dead);
  ok(!s2.some(x => x.a === 'elsa' && x.b === 'johan') && !s2.some(x => x.a === 'ruth'), '“not a couple” and people an Administrator already settled are left out');
  const P3 = P.map(p => p.id === 'elsa' ? Object.assign({}, p, { lateSpouseId: 'johan' }) : p);
  ok(!HS.lateSpouseSuggestions(P3, dead).some(x => x.b === 'johan'), 'someone already named as a late spouse isn’t suggested again');
  // A widow in her own household, and her husband who died married (Elvanto often keeps them apart)
  const P4 = [
    { id: 'gwen', firstName: 'Gwen', lastName: 'Mcfarlane', familyRole: 'adult', familyId: 'g1', maritalStatus: 'Widowed' },
    { id: 'nigel', firstName: 'Nigel', lastName: 'McFarlane', familyRole: 'adult', familyId: 'g2', maritalStatus: 'Married', deceasedAt: '2023-04-04' },
    { id: 'mary', firstName: 'Mary', lastName: 'Botha', familyRole: 'adult', familyId: 'g5', maritalStatus: 'Widowed' },
    { id: 'piet', firstName: 'Piet', lastName: 'Botha', familyRole: 'adult', familyId: '', deceasedAt: '2015-01-01' },
    { id: 'sis', firstName: 'Sis', lastName: 'Botha', familyRole: 'adult', familyId: '', maritalStatus: 'Single', deceasedAt: '2016-01-01' },
    { id: 'stan', firstName: 'Stan', lastName: 'Pike', familyRole: 'adult', familyId: 'g3', maritalStatus: 'Married' },
    { id: 'sue', firstName: 'Sue', lastName: 'Pike', familyRole: 'adult', familyId: 'g3', maritalStatus: 'Married', deceasedAt: '2025-01-01' },
    { id: 'jo', firstName: 'Jo', lastName: 'Dube', familyRole: 'adult', familyId: 'g4', maritalStatus: 'Married' },
    { id: 'al', firstName: 'Al', lastName: 'Dube', familyRole: 'adult', familyId: 'g4', maritalStatus: 'Married' },
    { id: 'old', firstName: 'Old', lastName: 'Dube', familyRole: 'adult', familyId: '', maritalStatus: 'Married', deceasedAt: '2000-01-01' }
  ];
  const s4 = HS.lateSpouseSuggestions(P4, dead), g = s4.find(x => x.a === 'gwen');
  ok(g && g.b === 'nigel' && g.reasons.includes('same surname') && g.reasons.includes('widowed, and they died married'), 'a widow and a man of her surname who died married are suggested, even in different households (any capitals)');
  const mb = s4.find(x => x.a === 'mary');
  ok(mb && mb.b === 'piet' && mb.reasons.includes('widowed, and they died (marital status not recorded)'), '…also when his marital status wasn’t recorded (but not someone who died single)');
  const st = s4.find(x => x.a === 'stan');
  ok(st && st.b === 'sue' && st.stillMarried && st.reasons.includes('still recorded as Married'), 'someone still recorded as Married whose spouse has died is suggested (to change to Widowed)');
  ok(!s4.some(x => x.a === 'jo' || x.a === 'al'), 'not someone whose married partner is alive in their household');
}

console.log('A home address from the family');
{
  const ad = (st, sub) => ({ street: st, street2: sub || '', city: 'Howick', postcode: '3290', province: 'KwaZulu-Natal' });
  const ppl = [
    { id: 'pete', familyRole: 'adult', familyId: 'w', address: ad('4 Cormorant Close', 'Amberfield') }, { id: 'ann', familyRole: 'adult', familyId: 'w' },
    { id: 'kim', familyRole: 'child', familyId: 'w' }, { id: 'sam', familyRole: 'child', familyId: 'w', householdIds: ['x'] },
    { id: 'max', familyRole: 'adult', familyId: 'x', address: ad('9 Link Road', 'Greendale') }, { id: 'liz', familyRole: 'adult', familyId: 'y' },
    { id: 'tom', familyRole: 'adult', familyId: 'y', address: ad('1 Oak Rd') }, { id: 'bea', familyRole: 'adult', familyId: 'z', deceasedAt: '2024-01-01' },
    { id: 'kai', familyRole: 'child', familyId: '' }, { id: 'nan', familyRole: 'adult', familyId: 'q', address: ad('3 Elm St') }
  ];
  const cps = [{ a: 'pete', b: 'ann', confirmed: true }, { a: 'liz', b: 'tom', confirmed: false }];
  const links = [{ childId: 'kai', adultId: 'nan' }];
  const sug = id => HS.addressSuggestions(ppl.find(x => x.id === id), ppl, cps, links);
  ok(sug('ann').length === 1 && sug('ann')[0].from === 'pete' && sug('ann')[0].address.street === '4 Cormorant Close', 'a confirmed spouse with no address: their spouse’s address');
  ok(sug('liz').length === 0, 'a couple not yet confirmed: no suggestion');
  ok(sug('kim').length === 1 && sug('kim')[0].from === 'pete', 'a child: the address of the adults in their household (same address only once)');
  ok(sug('sam').map(x => x.from).join() === 'pete,max', 'a child living in two homes: both addresses');
  ok(sug('kai').length === 1 && sug('kai')[0].from === 'nan', 'a child with no household: their linked parent or guardian’s address');
  ok(sug('pete').length === 0 && sug('bea').length === 0, 'not for someone who has an address, or who has died');
  const copy = sug('ann')[0].address; copy.street = 'changed'; ok(ppl[0].address.street === '4 Cormorant Close', 'the suggestion is a copy (changing it leaves the original alone)');
}

console.log('Spouses who should share an address');
{
  const ad = (street, city) => ({ street, city: city || 'Howick', postcode: '3290' });
  const m = (id, extra) => Object.assign({ id, familyRole: 'adult', familyId: 'h', maritalStatus: 'Married' }, extra);
  const fams = [{ id: 'h' }];
  const ppl = [
    m('a1', { address: ad('1 Main Rd'), spouseId: 'a2' }), m('a2', { address: ad('1 MAIN rd.') }),                      // same address, written differently
    m('b1', { address: ad('2 Oak St'), spouseId: 'b2', familyId: 'h2' }), m('b2', { address: ad('9 Elm St'), familyId: 'h2' }),   // different
    m('c1', { address: ad('3 Pine Ave'), spouseId: 'c2', familyId: 'h3' }), m('c2', { familyId: 'h3' }),                  // one has none
    m('d1', { address: ad('4 Fir Ln'), spouseId: 'd2', familyId: 'h4', liveApart: ['d2'] }), m('d2', { address: ad('5 Fir Ln'), familyId: 'h4' }),   // live apart
    m('e1', { address: ad('6 Ash Rd'), spouseId: 'e2', familyId: 'h5', maritalStatus: 'Partner' }), m('e2', { address: ad('7 Ash Rd'), familyId: 'h5', maritalStatus: 'Partner' }),   // partners
    m('f1', { address: ad('8 Yew Rd'), spouseId: 'f2', familyId: 'h6' }), m('f2', { address: ad('9 Yew Rd'), familyId: 'h6', deceasedAt: '2024-01-01' }),   // one has died
    m('g1', { spouseId: 'g2', familyId: 'h7' }), m('g2', { familyId: 'h7' })                                             // neither has one
  ];
  const mm = HS.addressMismatches(ppl, fams), by = a => mm.find(x => x.a === a || x.b === a);
  ok(!by('a1'), 'the same address written differently (capitals, full stops) is the same address');
  ok(by('b1') && by('b1').why === 'differ' && by('b1').from === null, 'two different addresses are flagged');
  ok(by('c1') && by('c1').why === 'missing' && by('c1').from === 'c1' && by('c1').to === 'c2', 'one spouse with no address: flagged, copying from the one who has it');
  ok(!by('d1'), 'couples set to keep two addresses are not flagged');
  ok(by('e1') && by('e1').why === 'differ', 'partners are checked too');
  ok(!by('f1'), 'a spouse who has died is not flagged');
  ok(!by('g1'), 'two spouses with no address at all: nothing to compare');
  ok(mm.length === 3, 'only the three that need attention');
  const byId = id => ppl.find(x => x.id === id);
  ok(HS.differentAddress(byId('b1'), byId('b2')) && HS.differentAddress(byId('e1'), byId('e2')), 'different addresses: the note shows for married couples and partners');
  ok(HS.differentAddress(byId('d1'), byId('d2')), 'also for a couple an Administrator chose to keep apart');
  ok(!HS.differentAddress(byId('a1'), byId('a2')) && !HS.differentAddress(byId('c1'), byId('c2')) && !HS.differentAddress(byId('g1'), byId('g2')), 'no note when the address is the same or one is missing');
  const so = id => HS.spouseToOffer(ppl.find(x => x.id === id), ppl, fams);
  ok(so('b1') && so('b1').id === 'b2', 'after b1 changes address: offer it to b2');
  ok(so('c1') && so('c1').id === 'c2', 'also when the spouse has no address yet');
  ok(so('e1') && so('e1').id === 'e2', 'partners are offered it too');
  ok(!so('a1') && !so('d1') && !so('f1'), 'nothing to offer when it is the same, they were set to keep two addresses, or the spouse has died');
  ok(!so('c2'), 'nobody to offer to when the person has no address themselves');
}

console.log('Spouses and latitude/longitude');
{
  const ad = g => Object.assign({ street: '1 Main Rd', city: 'Howick', postcode: '3290' }, g ? { lat: g[0], lng: g[1] } : {});
  const HOME = [-29.4833, 30.2333];
  const m = (id, extra) => Object.assign({ id, familyRole: 'adult', familyId: 'h', maritalStatus: 'Married' }, extra);
  const ppl = [
    m('p1', { address: ad(HOME), spouseId: 'p2' }), m('p2', { address: ad([-29.48335, 30.23338]) }),            // same spot, a few metres apart
    m('q1', { address: ad(HOME), spouseId: 'q2', familyId: 'h2' }), m('q2', { address: ad([-29.4933, 30.2333]), familyId: 'h2' }),   // about 1 km apart
    m('r1', { address: ad(HOME), spouseId: 'r2', familyId: 'h3' }), m('r2', { address: ad(null), familyId: 'h3' }),          // only one has a spot
    m('s1', { address: ad(null), spouseId: 's2', familyId: 'h4' }), m('s2', { address: ad(HOME), familyId: 'h4' })           // only the other has a spot
  ];
  const fams = [{ id: 'h' }, { id: 'h2' }, { id: 'h3' }, { id: 'h4' }];
  const mm = HS.addressMismatches(ppl, fams), by = a => mm.find(x => x.a === a || x.b === a);
  ok(!by('p1'), 'a few metres apart: the same address');
  ok(by('q1') && by('q1').why === 'differ', 'both have a latitude and longitude and the two spots are far apart: flagged');
  ok(!by('r1') && !by('s1'), 'a spot on only one of them is not flagged as a difference');
  const byId = id => ppl.find(x => x.id === id), so = id => HS.spouseToOffer(byId(id), ppl, fams);
  ok(HS.differentAddress(byId('q1'), byId('q2')) && !HS.differentAddress(byId('p1'), byId('p2')), 'the \u201cdifferent address\u201d note follows the same rule');
  ok(so('q1') && so('q1').id === 'q2', 'a changed spot is offered to the spouse');
  ok(so('r1') && so('r1').id === 'r2', 'a spot only the changed person has is offered to the spouse');
  ok(!so('s1') && !so('p1'), 'nothing offered when it would wipe out the spouse\u2019s spot, or when they match');
  ok(HS.addressKey(byId('p1').address) !== HS.addressKey(ad(null)), 'adding a latitude and longitude counts as changing the address');
}

console.log('Suggested spouse or partner');
{
  const P = [
    { id: 'd', firstName: 'David', lastName: 'Wharton', familyRole: 'adult', familyId: 'h1' },
    { id: 'r', firstName: 'Rosemary', lastName: 'Wharton', familyRole: 'adult', familyId: 'h1' },
    { id: 'k', firstName: 'Kim', lastName: 'Other', familyRole: 'adult', familyId: 'h1' },
    { id: 'r2', firstName: 'Ruth', lastName: 'Wharton', familyRole: 'adult', familyId: 'h2' },
    { id: 'kid', familyRole: 'child', familyId: 'h1' },
    { id: 'gone', lastName: 'Wharton', familyRole: 'adult', familyId: 'h1', active: false },
    { id: 'taken', lastName: 'Wharton', familyRole: 'adult', familyId: 'h3', spouseId: 'zz' }
  ];
  const ss = id => HS.spouseSuggestions(P.find(x => x.id === id), P);
  ok(ss('d').map(s => s.id + ':' + s.why).join() === 'r:household,k:household,r2:surname', 'the household first, then the same surname elsewhere');
  ok(!ss('d').some(s => ['kid', 'gone', 'taken', 'd'].includes(s.id)), 'not a child, someone who has left, someone linked to another person, or themselves');
  ok(ss('kid').length === 0, 'none for a child');
}

console.log('A household’s name from its adults, and the other way round');
{
  const P = [
    { id: 'b', firstName: 'Ann', lastName: 'Smith', familyRole: 'adult', familyId: 'h', createdAt: '2026-02' },
    { id: 'a', firstName: 'John', preferredName: 'Jack', lastName: 'Smith', familyRole: 'adult', familyId: 'h', createdAt: '2026-01' },
    { id: 'kid', firstName: 'Kid', lastName: 'Smith', familyRole: 'child', familyId: 'h' },
    { id: 'gone', firstName: 'Gone', lastName: 'Smith', familyRole: 'adult', familyId: 'h', active: false },
    { id: 'x', firstName: 'Megan', lastName: 'Ndlovu', familyRole: 'adult', familyId: 'm', createdAt: '2026-01' },
    { id: 'y', firstName: 'Sipho', lastName: 'Dlamini', familyRole: 'adult', familyId: 'm', createdAt: '2026-02' }
  ];
  ok(HS.adultsName('h', P) === 'Jack & Ann Smith', 'first added first, by the name they go by; not a child or someone who has left');
  ok(HS.adultsName('h', P, true) === 'Ann & Jack Smith', 'swapped: the other way round');
  ok(HS.adultsName('m', P, true) === 'Sipho Dlamini & Megan Ndlovu', 'two surnames swap too');
  ok(HS.adultsName('none', P, true) === '', 'no adults: no name');
}

console.log(fails ? '\n' + fails + ' FAILED' : '\nAll household tests passed');
process.exit(fails ? 1 : 0);
