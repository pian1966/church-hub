/*
 * Church & Trellis – Keep apart for the church office only, a private request, and who may change or leave a serving group (step S2):
 * the Architect's own requests, from the read of pull request 649 (step S3, 23 Dec 2026;
 * docs/architecture/handover/serving-together-privacy-design.md sections 3 to 6 and 8).
 * Written separately from the builder's checks in tests/rules-rostering.mjs ("S2"), with its own made-up people (ids starting "y"), so
 * the two can't share a blind spot. They look hardest at what must never happen: anyone but the church office reading `apart` in any
 * way a phone can ask; a Keep apart group living on in `groups`; a private request that its sender, or the person named, can find
 * again; and a member taking anyone but themselves out of a serving group.
 * Run twice, like tests/rules-rostering.mjs:
 *   tests/rules.test.mjs             against Google's Firestore emulator (the real rules; on GitHub)
 *   tests/rules-rostering.test.js    against tests/fake-firebase.js (the copy the browser test uses; a quick test)
 * It runs last: it sets settings/church (its own Rector) and puts back what tests/rules-teams-read.mjs left there.
 */
export default async function (x) {
  const { t, can, cannot, user, seed, del } = x;
  const person = (id, category) => ({ firstName: id, lastName: 'Made-up', familyRole: 'adult', category: category || 'Church Partner' });
  const CHURCH = { churchName: 'Read church', rosterTeam: ['p01', 'p05'], crewView: true, attendeeCan: ['names', 'write'] };
  const docs = {
    'settings/church': Object.assign({}, CHURCH, { seniorPastorId: 'yr1' }),
    'teams/ydept': { name: 'Welcome (the read)', leaderIds: ['yl1'], rosteredBy: 'leaders' },
    'teamPools/ydept': { ids: ['yl1', 'ya1', 'yb1'], people: [], skills: [], away: [], groups: [] },
    'positions/ydoor': { teamId: 'ydept', name: 'Door' }
  };
  const role = (email, personId, more, category) => { docs['people/' + personId] = person(personId, category); docs['roles/' + email] = Object.assign({ role: 'member', personId }, more); };
  role('y-ann@example.com', 'ya1'); role('y-ben@example.com', 'yb1'); role('y-cat@example.com', 'yc1'); role('y-out@example.com', 'yd1');
  role('y-att@example.com', 'ye1', null, 'Attender');                                              // an attendee
  role('y-lead@example.com', 'yl1');                                                               // rosters the department ydept, which ya1 and yb1 serve in
  role('y-share@example.com', 'ys1', { also: ['ys2', 'ys3', 'ys4'] });                             // four people on one sign-in
  ['ys2', 'ys3', 'ys4', 'yz9'].forEach((id) => { docs['people/' + id] = person(id); });            // yz9 is on nobody's sign-in
  role('y-admin@example.com', 'yo1', { role: 'admin' }); role('y-coord@example.com', 'yo2', { role: 'rosters' });
  role('y-ptick@example.com', 'yo3', { role: 'pastor', can: ['rosters'] });                        // a Pastor with the roster tick: the church office
  role('y-pastor@example.com', 'yp1', { role: 'pastor' });                                         // a Pastor with no ticks
  role('y-pmost@example.com', 'yp2', { role: 'pastor', can: ['settings', 'access', 'people', 'idnumbers', 'leave', 'privacy', 'import', 'words'] });   // every tick but the roster one
  role('y-rector@example.com', 'yr1', { role: 'pastor', can: ['settings', 'people', 'privacy', 'leave'] });   // the Rector, without the roster tick
  role('y-kids@example.com', 'yk1', { role: 'kids' });
  await seed(docs);
  const ann = user('y-ann@example.com'), ben = user('y-ben@example.com'), cat = user('y-cat@example.com'), out = user('y-out@example.com'), att = user('y-att@example.com'),
    lead = user('y-lead@example.com'), share = user('y-share@example.com'), admin = user('y-admin@example.com'), coord = user('y-coord@example.com'), ptick = user('y-ptick@example.com'),
    pastor = user('y-pastor@example.com'), pmost = user('y-pmost@example.com'), rector = user('y-rector@example.com'), kids = user('y-kids@example.com'), nobody = user('y-nobody@example.com');
  const office = [admin, coord, ptick];
  // Everyone else, each with the id they would ask about: the two people in the group first
  const others = [[ann, 'ya1'], [ben, 'yb1'], [cat, 'yc1'], [att, 'ye1'], [lead, 'yl1'], [share, 'ys1'], [pastor, 'yp1'], [pmost, 'yp2'], [rector, 'yr1'], [kids, 'yk1'], [nobody, 'ya1']];
  const KEEP = (o) => Object.assign({ kind: 'apart', name: 'Made-up pair', memberIds: ['ya1', 'yb1'], note: 'A made-up note', createdAt: 'x', updatedAt: 'x' }, o);
  const ASK = (o) => Object.assign({ personId: 'ya1', otherId: 'yb1', note: 'A made-up reason', createdAt: '2026-12-23 11:00' }, o);
  const TOG = (o) => Object.assign({ kind: 'together', name: 'Made-up friends', strength: 'prefer', memberIds: ['ya1', 'yb1', 'yc1'], note: '', byId: 'ya1', byName: 'ya1 Made-up', askedAt: '2026-12-23', createdAt: 'x', updatedAt: 'x' }, o);
  const without = (o, k) => { const c = Object.assign({}, o); delete c[k]; return c; };
  const group = (o) => seed({ 'groups/yg': TOG(o) });

  await t('Keep apart (the read): nobody but the church office reads apart – one record, the list, or any question a phone could ask', async () => {
    await seed({ 'apart/yka': KEEP(), 'apart/yrq': ASK() });
    for (const [db, pid] of others) {
      await cannot(db.doc('apart/yka').get()); await cannot(db.doc('apart/yrq').get()); await cannot(db.doc('apart/ynothere').get());   // also not "is there one with this id?"
      await cannot(db.collection('apart').get()); await cannot(db.collection('apart').limit(1).get());
      await cannot(db.collection('apart').where('memberIds', 'array-contains', pid).get());              // "the ones I am in"
      await cannot(db.collection('apart').where('personId', '==', pid).get());                           // "the ones I sent"
      await cannot(db.collection('apart').where('otherId', '==', pid).get());                            // "the ones that name me"
      await cannot(db.collection('apart').where('kind', '==', 'apart').get());
    }
    for (const db of office) {
      await can(db.doc('apart/yka').get()); await can(db.doc('apart/yrq').get()); await can(db.collection('apart').get());
      await can(db.collection('apart').where('memberIds', 'array-contains', 'ya1').get());
    }
  });

  await t('Keep apart (the read): nobody but the church office writes one – and no tick but the roster tick makes a Pastor the church office', async () => {
    for (const [db, pid] of others) {
      await cannot(db.doc('apart/ynew_' + pid).set(KEEP({ memberIds: [pid, 'yb1'] })));                  // a group, with themselves in it
      await cannot(db.doc('apart/yka').update({ note: 'Changed' })); await cannot(db.doc('apart/yka').update({ memberIds: ['yb1', 'yz9'] }));
      await cannot(db.doc('apart/yka').set(KEEP({ name: 'Mine now' }))); await cannot(db.doc('apart/yka').delete()); await cannot(db.doc('apart/yrq').delete());
    }
    for (const db of office) { const d = db.doc('apart/yoffice'); await can(d.set(KEEP())); await can(d.update({ memberIds: ['ya1', 'yc1'], updatedAt: 'y' })); await can(d.delete()); }
  });

  await t('Keep apart (the read): none can be made or kept in groups, by anyone – and one still there from before is nobody’s but the church office’s', async () => {
    await group();
    for (const [db, pid] of others.concat([[admin, 'yo1'], [coord, 'yo2'], [ptick, 'yo3']])) {
      await cannot(db.doc('groups/yap_' + pid).set(TOG({ kind: 'apart', strength: 'must', byId: pid, memberIds: [pid, 'yb1'] })));   // the asker's way in
      await cannot(db.doc('groups/yap_' + pid).set(without(TOG({ byId: pid, memberIds: [pid, 'yb1'] }), 'kind')));                   // no kind at all
      await cannot(db.doc('groups/yg').update({ kind: 'apart' })); await cannot(db.doc('groups/yg').update({ kind: del() })); await cannot(db.doc('groups/yg').update({ kind: 'Apart' }));
    }
    await seed({ 'groups/yold': KEEP({ strength: 'must' }) });                                           // from before the move
    for (const db of [ann, ben]) {                                                                       // the two people in it: it is read as before, and that is all
      await can(db.doc('groups/yold').get());
      await cannot(db.doc('groups/yold').update({ note: 'Ours' })); await cannot(db.doc('groups/yold').update({ memberIds: ['ya1', 'yz9'] })); await cannot(db.doc('groups/yold').update({ kind: 'together' }));
      await cannot(db.doc('groups/yold').update({ kind: 'together', byId: db === ann ? 'ya1' : 'yb1', byName: 'Me' }));      // nor by naming themselves its asker
      await cannot(db.doc('groups/yold').update({ memberIds: db === ann ? ['yb1'] : ['ya1'], updatedAt: 'y' }));              // nor by leaving it
      await cannot(db.doc('groups/yold').delete());
    }
    for (const db of [admin, coord, ptick, lead]) await cannot(db.doc('groups/yold').update({ note: 'Still here' }));        // not even the office keeps one here: it moves
    await cannot(lead.doc('groups/yold').update({ kind: 'lineup', teamId: 'ydept', seats: [] }));
  });

  await t('Keep apart (the read): the move – one write, by the church office only; a request sent to the old id beforehand does not stop it', async () => {
    const move = (db, id) => { const b = db.batch(); b.set(db.doc('apart/' + id), KEEP()); b.delete(db.doc('groups/' + id)); b.set(db.doc('gone/groups~' + id), { c: 'groups', id, _at: x.at() }); return b.commit(); };
    for (const [db] of others) await cannot(move(db, 'yold'));
    const half = ann.batch(); half.delete(ann.doc('groups/yold')); half.set(ann.doc('gone/groups~yold'), { c: 'groups', id: 'yold', _at: x.at() }); await cannot(half.commit());   // nor only the delete
    await can(ann.doc('apart/yold').set(ASK()));                                                         // someone in the group knows its id: the rules can't tell this from any other request
    await cannot(ann.doc('apart/yold').get());
    await can(move(coord, 'yold'));                                                                      // the group is written over it
    await cannot(ann.doc('groups/yold').get()); await cannot(ann.doc('apart/yold').get()); await cannot(ann.doc('apart/yold').set(ASK()));
    await can(admin.doc('apart/yold').get()); await can(admin.doc('apart/yold').delete());
  });

  await t('reading groups (the read): every question a phone asks today is still answered, with a Keep apart group from before in the list', async () => {
    await seed({ 'groups/yold2': KEEP({ strength: 'must' }), 'groups/yg': TOG(), 'groups/ysh': TOG({ memberIds: ['ys4', 'ya1'], byId: 'ya1' }),
      'groups/yband': { kind: 'lineup', name: 'Band (the read)', teamId: 'ydept', memberIds: ['ya1'], seats: [{ id: 'ya1', p: 'ydoor', n: 'A.' }], times: [], every: 'fortnightly', weeks: '', ifAway: 'standin', leaderId: '', order: 1, note: '' } });
    const mine = (db, pid) => db.collection('groups').where('memberIds', 'array-contains', pid).get();
    await can(mine(ann, 'ya1')); await can(mine(ben, 'yb1')); await can(mine(att, 'ye1'));
    for (const pid of ['ys1', 'ys2', 'ys3', 'ys4']) await can(mine(share, pid));                         // each of four on one sign-in
    await cannot(mine(ann, 'yb1')); await cannot(ann.collection('groups').get()); await cannot(nobody.collection('groups').get());
    for (const db of [admin, coord, ptick, pastor, pmost, rector, kids]) await can(db.collection('groups').get());   // the staff: every group
    await can(lead.collection('groups').where('kind', '==', 'lineup').where('teamId', '==', 'ydept').get());          // a leader: their department's teams
    await cannot(lead.collection('groups').get()); await cannot(lead.collection('groups').where('kind', '==', 'apart').get());
    await can(ann.doc('groups/yg').get()); await can(share.doc('groups/ysh').get()); await cannot(out.doc('groups/yg').get()); await can(lead.doc('groups/yband').get());
    await can(coord.doc('groups/yold2').delete());
  });

  await t('a private request (the read): only for oneself, only the four fields, and never over an id that exists', async () => {
    await can(cat.doc('apart/yr1').set(ASK({ personId: 'yc1', otherId: 'ya1' })));
    await can(cat.doc('apart/yr2').set({ personId: 'yc1', otherId: 'ya1' }));                            // no reason, no date
    await can(share.doc('apart/yr3').set(ASK({ personId: 'ys4', note: 'x'.repeat(300) })));              // the fourth on one sign-in; the longest reason
    await can(att.doc('apart/yr4').set(ASK({ personId: 'ye1' }))); await can(kids.doc('apart/yr5').set(ASK({ personId: 'yk1' })));   // an attendee; a staff role who is not the church office
    const no = (o, db) => cannot((db || cat).doc('apart/yrx').set(ASK(Object.assign({ personId: 'yc1' }, o))));
    await no({ personId: 'ya1' }); await no({ personId: ['yc1'] }); await no({ personId: '' }); await no({ personId: 'yz9' }, share);   // someone else; a list; nobody; not on this sign-in
    await no({ _at: x.at() }); await no({ kind: 'apart' }); await no({ memberIds: ['yc1', 'ya1'] }); await no({ name: 'A group' }); await no({ updatedAt: 'x' }); await no({ status: 'waiting' });
    await no({ note: 'x'.repeat(301) }); await no({ note: ['long'] }); await no({ note: { a: 'x' } }); await no({ note: 5 });
    await no({ otherId: '' }); await no({ otherId: 7 }); await no({ otherId: 'x'.repeat(41) }); await no({ otherId: { id: 'ya1' } });
    await no({ createdAt: 'x'.repeat(41) }); await no({ createdAt: 20261223 });
    await cannot(cat.doc('apart/yrx').set(without(ASK({ personId: 'yc1' }), 'otherId'))); await cannot(cat.doc('apart/yrx').set(without(ASK(), 'personId')));
    await cannot(nobody.doc('apart/yrx').set(ASK()));                                                    // signed in, with no access entry
    // an id that exists: their own request, someone else's, a Keep apart group – always refused, whatever is sent
    for (const id of ['yr1', 'yr3', 'yka']) { await cannot(cat.doc('apart/' + id).set(ASK({ personId: 'yc1' }))); await cannot(cat.doc('apart/' + id).set({ note: 'More' }, { merge: true })); }
  });

  await t('a private request (the read): the sender can’t find it again, the person named never sees it, and only the church office answers it', async () => {
    await cannot(cat.doc('apart/yr1').get()); await cannot(cat.collection('apart').where('personId', '==', 'yc1').get()); await cannot(cat.collection('apart').where('personId', '==', 'yc1').limit(1).get());
    await cannot(cat.doc('apart/yr1').update({ note: 'More' })); await cannot(cat.doc('apart/yr1').update({ otherId: 'yb1' })); await cannot(cat.doc('apart/yr1').delete());
    await cannot(ann.doc('apart/yr1').get()); await cannot(ann.collection('apart').where('otherId', '==', 'ya1').get()); await cannot(ann.doc('apart/yr1').delete());   // the person named
    await cannot(share.doc('apart/yr3').get());                                                          // nor anyone else on the sender's sign-in
    for (const db of [lead, pastor, pmost, rector, kids]) { await cannot(db.doc('apart/yr1').get()); await cannot(db.doc('apart/yr1').delete()); }
    const answer = (db, ask, id) => { const b = db.batch(); b.set(db.doc('apart/' + id), KEEP({ name: '', note: '', memberIds: ['yc1', 'ya1'] })); b.delete(db.doc('apart/' + ask)); return b.commit(); };
    await cannot(answer(cat, 'yr1', 'ykeep')); await cannot(answer(ann, 'yr1', 'ykeep')); await cannot(answer(pastor, 'yr1', 'ykeep')); await cannot(answer(rector, 'yr1', 'ykeep'));
    await can(answer(coord, 'yr1', 'ykeep'));                                                            // Keep them apart: the group made and the request deleted, in one write
    await can(ptick.doc('apart/yr2').delete()); await can(admin.doc('apart/yr3').get()); await can(admin.doc('apart/yr3').delete());   // Not now
    await cannot(cat.doc('apart/ykeep').get()); await cannot(ann.doc('apart/ykeep').get());              // and the group it made is the office's alone
    for (const id of ['ykeep', 'yr4', 'yr5', 'yka', 'yrq']) await can(admin.doc('apart/' + id).delete());
  });

  await t('serve with (the read): a member asks only as the asker, for a group they are in themselves – never a team, never Keep apart', async () => {
    await can(ann.doc('groups/yn1').set(TOG())); await can(att.doc('groups/yn2').set(TOG({ byId: 'ye1', memberIds: ['ye1', 'ya1'] })));
    await can(share.doc('groups/yn3').set(TOG({ byId: 'ys3', memberIds: ['ys3', 'yz9'] })));              // the third on one sign-in asks, for themselves
    const no = (o, db) => cannot((db || ann).doc('groups/ynx').set(TOG(o)));
    await no({ byId: 'yb1' }); await no({ byId: '' }); await no({ byId: ['ya1'] }); await no({ memberIds: ['yb1', 'yc1'] }); await no({ byId: 'ys2', memberIds: ['ys1', 'yz9'] }, share);   // the asker is one of us, but not in it
    await no({ memberIds: { ya1: true } }); await no({ memberIds: 'ya1' }); await no({ memberIds: ['ya1'].concat(Array.from({ length: 12 }, (_, i) => 'yq' + i)) });
    await no({ byName: 'x'.repeat(81) }); await no({ byName: 81 }); await no({ kind: 'lineup' }); await no({ kind: 'apart' }); await no({ kind: 'friends' });
    await cannot(ann.doc('groups/ynx').set(without(TOG(), 'byId'))); await cannot(nobody.doc('groups/ynx').set(TOG()));
    await cannot(ben.doc('groups/yn1').set(TOG({ byId: 'yb1', byName: 'yb1 Made-up' })));                 // writing a new one over a group someone else asked for
    for (const id of ['yn1', 'yn2', 'yn3']) await can(coord.doc('groups/' + id).delete());
  });

  await t('serve with (the read): only the asker changes a group; anyone else in it can take out exactly one person, themselves', async () => {
    await group();
    await can(ann.doc('groups/yg').update({ memberIds: ['ya1', 'yb1', 'yc1', 'yd1'], name: 'Four of us', strength: 'must', updatedAt: 'y' }));   // the asker
    await cannot(ann.doc('groups/yg').update({ byId: 'yb1' })); await cannot(ann.doc('groups/yg').update({ byId: del() })); await cannot(ann.doc('groups/yg').update({ kind: 'lineup' }));
    await group();
    const no = (o, db) => cannot((db || ben).doc('groups/yg').update(o));
    await no({ name: 'Ours' }); await no({ note: 'x' }); await no({ strength: 'must' }); await no({ askedAt: '2030-01-01' }); await no({ byName: 'yb1 Made-up' });
    await no({ byId: 'yb1' }); await no({ byId: 'yb1', byName: 'yb1 Made-up', memberIds: ['ya1', 'yb1', 'yc1'] }); await no({ byId: del(), byName: del() });   // nobody takes the asker's place
    await no({ memberIds: ['ya1', 'yb1', 'yc1', 'yd1'] }); await no({ memberIds: ['yb1', 'yc1'] }); await no({ memberIds: ['ya1', 'yb1'] });   // adds someone; takes the asker out; takes someone else out
    await no({ memberIds: ['ya1'] }); await no({ memberIds: [] }); await no({ memberIds: ['ya1', 'ya1'] }); await no({ memberIds: ['ya1', 'yd1'] });   // two out; everyone; the same length with a name twice; out, and a stranger in
    await no({ memberIds: ['ya1', 'yc1'], note: 'Gone' }); await no({ memberIds: ['ya1', 'yc1'], name: 'Two' }); await no({ memberIds: ['ya1', 'yc1'], kind: 'apart' });   // leaving changes nothing else
    await no({ memberIds: ['ya1', 'yb1'], updatedAt: 'y' }, out); await no({ memberIds: ['ya1', 'yc1'], updatedAt: 'y' }, lead); await no({ memberIds: ['ya1', 'yc1'], updatedAt: 'y' }, pastor);   // not in it; a leader; a Pastor
    await can(ben.doc('groups/yg').update({ memberIds: ['yc1', 'ya1'], updatedAt: 'y', _at: x.at() }));  // themselves, and only themselves
    await cannot(ben.doc('groups/yg').update({ memberIds: ['yc1', 'ya1', 'yb1'], updatedAt: 'z' }));      // and once out, not back in
    await cannot(ben.doc('groups/yg').get());
    await group({ memberIds: ['ya1', 'yb1', 'yb1'] }); await no({ memberIds: ['ya1', 'yb1'], updatedAt: 'y' }); await no({ memberIds: ['ya1'], updatedAt: 'y' });   // named twice: no half-way out
  });

  await t('serve with (the read): a shared sign-in – each of the four leaves alone; nobody on it takes out someone who is not', async () => {
    await group({ memberIds: ['ya1', 'ys1', 'ys2', 'ys4'] });
    await cannot(share.doc('groups/yg').update({ memberIds: ['ya1', 'ys1'], updatedAt: 'y' }));          // two of them at once
    await cannot(share.doc('groups/yg').update({ memberIds: ['ys1', 'ys2', 'ys4'], updatedAt: 'y' }));   // the asker, who is not one of them
    await can(share.doc('groups/yg').update({ memberIds: ['ya1', 'ys1', 'ys4'], updatedAt: 'y' }));      // the second, while the first stays
    await can(share.doc('groups/yg').update({ memberIds: ['ya1', 'ys1'], updatedAt: 'y' }));             // the fourth
    await can(share.doc('groups/yg').update({ memberIds: ['ya1'], updatedAt: 'y' }));                    // the first
    await group({ memberIds: ['ya1', 'yb1', 'ys3'] }); await cannot(share.doc('groups/yg').update({ name: 'Ours', updatedAt: 'y' })); await cannot(share.doc('groups/yg').delete());
  });

  await t('serve with (the read): deleting – the asker, or someone in a group of two; a group from before lets its people leave and no more', async () => {
    await group(); for (const db of [ben, cat, out, lead, pastor, rector, kids, nobody]) await cannot(db.doc('groups/yg').delete());   // three people, and they did not ask
    await can(ann.doc('groups/yg').delete());
    await group({ memberIds: ['ya1', 'yb1'] }); await cannot(cat.doc('groups/yg').delete()); await can(ben.doc('groups/yg').delete());
    const old = without(without(without(TOG(), 'byId'), 'byName'), 'askedAt');                           // from before who asked was kept
    await seed({ 'groups/yg': old });
    for (const db of [ann, ben, cat]) { await cannot(db.doc('groups/yg').update({ name: 'Ours' })); await cannot(db.doc('groups/yg').delete()); }
    await cannot(ann.doc('groups/yg').update({ byId: 'ya1', byName: 'ya1 Made-up' }));                    // nobody becomes its asker afterwards
    await cannot(ann.doc('groups/yg').update({ byId: 'ya1', byName: 'ya1 Made-up', memberIds: ['ya1', 'yb1'] }));
    await can(cat.doc('groups/yg').update({ memberIds: ['ya1', 'yb1'], updatedAt: 'y' }));               // they can leave…
    await can(ann.doc('groups/yg').delete());                                                            // …and the two who are left can remove it
    for (const db of office) { await group(); await can(db.doc('groups/yg').update({ name: 'The office’s name', memberIds: ['yb1', 'yc1'], updatedAt: 'y' })); await can(db.doc('groups/yg').delete()); }
  });

  await t('teams (the read): a team is no serving group – its people can’t leave it, remove it or turn it into one, and the rules for it are as they were', async () => {
    const band = { kind: 'lineup', name: 'Band (the read)', teamId: 'ydept', memberIds: ['ya1', 'yb1'], seats: [{ id: 'ya1', p: 'ydoor', n: 'A.' }, { id: 'yb1', p: 'ydoor', n: 'B.' }], times: [], every: 'fortnightly', weeks: '', ifAway: 'standin', leaderId: 'ya1', order: 1, note: '' };
    await seed({ 'groups/yband': band });
    await cannot(ben.doc('groups/yband').update({ memberIds: ['ya1'], updatedAt: 'y' }));                // "leaving" is for serving groups only
    await cannot(ann.doc('groups/yband').update({ kind: 'together', byId: 'ya1', byName: 'ya1 Made-up' })); await cannot(ann.doc('groups/yband').delete());
    await cannot(lead.doc('groups/yband').update({ kind: 'together' })); await cannot(coord.doc('groups/yband').update({ kind: 'together' }));
    await group(); await cannot(ann.doc('groups/yg').set(Object.assign({}, band, { memberIds: ['ya1'], seats: [band.seats[0]] })));   // nor does the asker's group become a team
    await can(lead.doc('groups/yband').update({ name: 'Band (10am)', updatedAt: 'y' }));                 // the department's leader, as before
    await can(lead.doc('groups/yband2').set(Object.assign({}, band, { name: 'Band Two' }))); await can(lead.doc('groups/yband2').delete());
    await can(lead.doc('groups/yband').delete()); await can(coord.doc('groups/yg').delete());
  });

  await seed({ 'settings/church': Object.assign({}, CHURCH, { seniorPastorId: 'qp3' }) });               // as tests/rules-teams-read.mjs left it
}
