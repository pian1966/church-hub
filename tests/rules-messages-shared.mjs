/*
 * Church & Trellis – a reply, and the church secretary's "your service is cancelled", from a shared sign-in (step messages-shared-steps, 31 Dec 2026).
 * Firestore allows a request 10 look-ups of other records and 1,000 steps. A reply took 8 look-ups before anyone on the sign-in was looked up, so on a
 * sign-in of four it was refused when the first Church Partner stood third or fourth and somebody else replied; the secretary's note ran out of steps for
 * the fourth person. Here: both of them from every sign-in, whoever sends; what stays refused; and every record that may be missing. One list of checks,
 * run twice so firestore.rules and its copy can't drift apart:
 *   tests/rules.test.mjs             against Google's Firestore emulator (the real rules; on GitHub – only these can show the limits)
 *   tests/rules-rostering.test.js    against tests/fake-firebase.js (the copy the browser test uses; a quick test)
 * tools/rule-steps.mjs counts the steps of the dearest of each (RE, SN). x is described in tests/rules-rostering.mjs. Made-up people only (ids start with u).
 */
export default async function (x) {
  const { t, can, cannot, user, seed } = x, keep = x.keep || (name => name);   // tests/rules.test.mjs fills in the sender's own name, A and their id, unless it is told to keep this one
  const IDS = ['ua', 'ub', 'uc', 'ud'], d = user('ufour@example.com');
  const person = (id, category, more) => Object.assign({ firstName: 'A', lastName: id, familyRole: 'adult', category, active: true }, more);
  // The sign-in: a letter for each person – P a Church Partner, S on the staff, A an attender, - no record at all
  const sign = async (who, more) => {
    const docs = { 'roles/ufour@example.com': Object.assign({ role: 'member', personId: 'ua' }, who.length > 1 ? { also: IDS.slice(1, who.length) } : {}, more) };
    IDS.forEach((id, i) => { docs['people/' + id] = i < who.length && who[i] !== '-' ? person(id, { P: 'Church Partner', S: 'Staff', A: 'Attender' }[who[i]]) : null; });
    await seed(docs);
  };
  const senders = who => IDS.slice(0, who.length).filter((id, i) => who[i] !== '-');   // a message carries its sender's own name, so the sender has a record
  const church = more => seed({ 'settings/church': Object.assign({ churchName: 'Test church', attendeeCan: ['names', 'write'], rosterTeam: [], rosterExtra: ['uo'] }, more) });
  let n = 0;
  const send = (from, more) => d.doc('messages/ushared' + (++n)).set(Object.assign({ kind: 'direct', groupId: '', audience: '', title: '', body: 'Made up', fromId: from, fromName: 'A ' + from, to: ['uo'], deliveredBy: [from], readBy: [from], createdAt: 'x', updatedAt: 'x' }, more));
  const came = (from, more) => Object.assign({ kind: 'direct', groupId: '', audience: '', title: '', body: 'Made up', fromId: from, fromName: 'A ' + from, to: IDS, deliveredBy: [], readBy: [] }, more);
  const turn = more => Object.assign({ serviceId: 'uoff', positionId: 'upos', personId: 'uo', status: 'accepted', source: 'manual', state: 'published', periodId: '2027-05', teamId: 'ut' }, more);
  await seed({ 'people/uo': person('uo', 'Church Partner'), 'people/um': person('um', 'Staff', { appRole: 'pastor' }), 'people/ugone': null, 'messages/unothere': null,
    'messages/ufromo': came('uo'), 'messages/ufromm': came('um'), 'messages/ufromgone': came('ugone'), 'messages/uother': came('uo', { to: ['um'] }), 'messages/ulib': came('uo', { kind: 'library' }),
    'services/uoff': { date: '2027-05-02', time: '10:00', name: 'Morning', cancelled: true }, 'services/uon': { date: '2027-05-09', time: '10:00', name: 'Morning' },
    'assignments/uoff1': turn(), 'assignments/uon1': turn({ serviceId: 'uon' }), 'assignments/udraft': turn({ state: 'draft' }), 'assignments/uno': turn({ status: 'declined' }), 'assignments/unoserv': turn({ serviceId: 'unowhere' }) });
  const PARTNERS = ['P', 'S', 'PP', 'AP', 'PA', '-P', 'PPP', 'AAP', 'APA', '-AP', 'PPPP', 'PAAA', 'APAA', 'AAPA', 'AAAP', 'AAAS', '--PA', 'A--P', '-APA', '---P'], ATTENDERS = ['A', 'AA', 'AAA', 'AAAA', 'A---', 'AAA-', '-A-A'];

  await t('a reply goes through from every sign-in with a Church Partner on it, wherever they stand and whoever replies', async () => {
    for (const attendeeCan of [['names', 'write'], []]) { await church({ attendeeCan });
      for (const who of PARTNERS) { await sign(who); for (const from of senders(who)) { await can(send(from, { replyTo: 'ufromo' })); await can(send(from, { replyTo: 'ufromm', to: ['um'] })); await can(send(from, { to: ['um'] })); } } }
  });
  await t('attendees reply only as far as the church lets them, however many share the sign-in', async () => {
    for (const [attendeeCan, other, minister, first] of [[['names', 'write'], 0, 1, 1], [[], 0, 0, 0], [['reply'], 1, 1, 0], [['write', 'reply'], 1, 1, 1]]) { await church({ attendeeCan });
      for (const who of ATTENDERS) { await sign(who); for (const from of senders(who)) {
        await (other ? can : cannot)(send(from, { replyTo: 'ufromo' })); await (minister ? can : cannot)(send(from, { replyTo: 'ufromm', to: ['um'] })); await (first ? can : cannot)(send(from, { to: ['um'] }));
        await can(send(from, { replyTo: 'ulib' })); } } }   // a librarian answers, whatever attendees may do
  });
  await t('a reply is only ever to the sender of a message that came to them, and one that is not there is no message', async () => {
    for (const attendeeCan of [['names', 'write'], ['write', 'reply']]) { await church({ attendeeCan });
      for (const who of ['P', 'A', 'AP', 'AAPA', 'AAAP', 'AAAA', '--PA', 'A--P']) { await sign(who); for (const from of senders(who)) {
        for (const to of ['uo', 'um', 'ugone']) await cannot(send(from, { replyTo: 'unothere', to: [to] }));
        await cannot(send(from, { replyTo: 'uother' })); await cannot(send(from, { replyTo: 'ufromo', to: ['um'] })); await cannot(send(from, { replyTo: 'ufromo', to: ['uo', 'um'] })); await cannot(send(from, { replyTo: 'ufromo', fromName: keep('Someone else') })); } } }
  });
  await t('a person with no record is no minister: nobody writes to them first, and a reply to them goes as to anyone else', async () => {
    for (const [attendeeCan, attender] of [[['names', 'write'], 0], [['write', 'reply'], 1], [[], 0]]) { await church({ attendeeCan });
      for (const who of ['P', 'A', 'AP', 'AAPA', 'AAAP', 'AAAA', '--PA', 'A--P', 'A---']) { await sign(who); for (const from of senders(who)) {
        await cannot(send(from, { to: ['ugone'] })); await cannot(send(from, {}));
        await (/P/.test(who) || attender ? can : cannot)(send(from, { replyTo: 'ufromgone', to: ['ugone'] })); } } }
  });

  const told = more => Object.assign({ kind: 'roster', roster: 'cancelled', turns: ['uoff1'] }, more), back = { kind: 'roster', roster: 'back', turns: ['uon1'] };
  await t('the church secretary tells someone their service is cancelled or back on, wherever they stand on the sign-in and whoever sends', async () => {
    for (const who of PARTNERS) { await sign(who);
      const sec = IDS.filter((id, i) => i < who.length && 'PS'.includes(who[i]));
      for (const rosterExtra of [[sec[0]], [sec[sec.length - 1]], ['uo'].concat(IDS)]) { await church({ rosterExtra }); for (const from of senders(who)) { await can(send(from, told())); await can(send(from, back)); } } }
  });
  await t('…only what is true of the service now, about one published position they have not declined, to the one person on it', async () => {
    for (const who of ['P', 'AP', 'AAAP', 'PPPP', 'A--P']) { await sign(who); const from = IDS[who.length - 1];
      for (const rosterExtra of [[from], IDS]) { await church({ rosterExtra });
        for (const m of [{ turns: ['uon1'] }, { roster: 'back' }, { turns: ['udraft'] }, { turns: ['uno'] }, { turns: ['unoserv'] }, { turns: ['unothere'] }, { turns: ['uoff1', 'uon1'] }, { turns: [] }, { to: ['um'] }, { to: ['uo', 'um'] }, { roster: 'remind' }]) await cannot(send(from, told(m))); } }
  });
  await t('…and nobody else: not an attendee who was named, not a Church Partner who was not, also when both share the sign-in', async () => {
    for (const who of ATTENDERS) { await sign(who); await church({ rosterExtra: IDS }); for (const from of senders(who)) { await cannot(send(from, told())); await cannot(send(from, back)); } }
    for (const who of ['P', 'AP', 'PA', 'AAAP', 'PAAA', 'PPPA', 'A--P']) { await sign(who); const named = IDS.filter((id, i) => i < who.length && who[i] === 'A');
      for (const rosterExtra of [['uo'], [''], named]) { await church({ rosterExtra }); for (const from of senders(who)) { await cannot(send(from, told())); await cannot(send(from, back)); } } }
  });
  await t('the roster office tells anyone, true of the service now or not; a Pastor without the rosters tick only what is true', async () => {
    await church();
    const ANY = [{}, { turns: ['uon1'] }, { turns: ['udraft'] }, { turns: ['uno'] }, { turns: ['unoserv'] }, { turns: ['unothere'] }, { to: ['um'] }, { to: ['uo', 'um'] }, { turns: ['uoff1', 'uon1'] }];
    for (const who of ['P', 'AAAA', 'AAAP', 'A--P']) for (const [more, all] of [[{ role: 'rosters' }, 1], [{ role: 'admin' }, 1], [{ role: 'member', roles: ['member', 'rosters'] }, 1], [{ role: 'pastor', can: ['rosters'] }, 1], [{ role: 'pastor', can: ['settings'] }, 0], [{ role: 'pastor' }, 0], [{ role: 'kids', can: ['rosters'] }, -1]]) {
      await sign(who, more); const from = IDS[who.length - 1];
      for (const [i, m] of ANY.entries()) await (all > 0 || (all === 0 && i === 0) ? can : cannot)(send(from, told(m)));
      await (all >= 0 ? can : cannot)(send(from, back)); await cannot(send(from, told({ turns: [] })));
    }
  });
  await seed({ 'settings/church': { churchName: 'Test church', rosterTeam: ['p01', 'p05'], rosterExtra: ['p58', 'p59'], crewView: true, attendeeCan: ['names', 'write'] } });
}
