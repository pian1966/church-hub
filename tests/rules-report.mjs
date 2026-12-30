/*
 * Church & Trellis – reporting a Marketplace listing or a Community board notice from a shared sign-in (step report-steps, 30 Dec 2026).
 * Firestore stops a request after 1,000 steps. A report was the last way asked in changesItem(), after everything a keeper may do, so a listing took 988
 * for a Church Partner alone and ran out for four people, or for a couple whose first person is not a Church Partner: refused, whatever the rules meant.
 * Here: every one of those reports, on an item with every box filled; what a report may never do; and the poster's and the keeper's own changes, which
 * go through the same rule. One list of checks, run twice so firestore.rules and its copy can't drift apart:
 *   tests/rules.test.mjs             against Google's Firestore emulator (the real rules; on GitHub – only these can show the steps)
 *   tests/rules-rostering.test.js    against tests/fake-firebase.js (the copy the browser test uses; a quick test)
 * tools/rule-steps.mjs counts the steps of the dearest report (RB, RM). x is described in tests/rules-rostering.mjs. Made-up people only (ids start with y).
 */
export default async function (x) {
  const { t, can, cannot, user, seed, del } = x;
  const IDS = ['ya', 'yb', 'yc', 'yd'], DAY = 86400000, now = Date.now(), long = n => 'x'.repeat(n);
  // The sign-in: a letter for each person – P a Church Partner, S on the staff, A an attender, - no record at all
  const sign = async (who, role) => {
    const docs = { 'roles/yfour@example.com': Object.assign({ role: role || 'member', personId: 'ya' }, who.length > 1 ? { also: IDS.slice(1, who.length) } : {}) };
    IDS.forEach((id, i) => { docs['people/' + id] = i < who.length && who[i] !== '-' ? { firstName: 'Y', lastName: id, familyRole: 'adult', category: { P: 'Church Partner', S: 'Staff', A: 'Attender' }[who[i]] } : null; });
    await seed(docs);
  };
  const d = user('yfour@example.com');
  const church = more => seed({ 'settings/church': Object.assign({ churchName: 'Test church', attendeeCan: ['names', 'write', 'board'], rosterTeam: [], rosterExtra: ['yo'] }, more) });
  // Every box filled, as long as it may be
  const FULL = { title: long(80), personId: 'yo', name: long(60), status: 'live', endsAt: now + 20 * DAY, renews: 0, note: long(300), by: long(60), decidedAt: now, doneAt: 0, reports: [], createdAt: 'x', updatedAt: 'x' };
  const ITEM = { board: Object.assign({ kind: 'thanks', body: long(600), phone: long(30) }, FULL),
    market: Object.assign({ kind: 'free', body: long(1000), price: 100, offer: true, condition: long(20), category: long(20), area: long(60), photos: 3, thumb: long(60000) }, FULL) };
  /** An item that is there (a live one of somebody else's, with `was` changed), then `set` changed on it. */
  const change = async (p, was, set) => { await seed({ [p + '/y1']: Object.assign({}, ITEM[p], was) }); return d.doc(p + '/y1').update(set); };
  const OTHERS = Array.from({ length: 46 }, (z, i) => 'yo' + i), BOTH = ['board', 'market'];
  const NOT_THEM = [['no keepers chosen', {}], ['keepers chosen by name', { keepers: { board: ['yo'], market: ['yo'] } }]];

  await t('a Church Partner reports a notice or a listing, alone or on a sign-in shared by two, three or four, whoever of them is one', async () => {
    for (const [, more] of NOT_THEM) {
      await church(more);
      for (const who of ['P', 'S', 'PP', 'AP', 'PA', '-P', 'PPP', 'AAP', 'PPPP', 'PAAA', 'APAA', 'AAPA', 'AAAP', 'AAAS', '-AAP', '---P', 'P---']) {
        await sign(who);
        for (const p of BOTH) for (const id of new Set([IDS[0], IDS[who.length - 1]])) await can(change(p, {}, { reports: [id], updatedAt: 'y' }));
        await can(change('market', { reports: OTHERS }, { reports: OTHERS.concat(IDS.slice(0, who.length)) }));   // others did before them: added at the end, nobody taken off
      }
    }
  });
  await t('…also about their own, and with a staff role on the sign-in', async () => {
    await church();
    for (const who of ['P', 'AP', 'AAAP']) { await sign(who); for (const p of BOTH) for (const own of IDS.slice(0, who.length)) await can(change(p, { personId: own }, { reports: [IDS[who.length - 1]] })); }
    for (const role of ['admin', 'pastor', 'rosters', 'kids']) for (const who of ['A', 'AAAA']) { await sign(who, role); for (const p of BOTH) await can(change(p, {}, { reports: [IDS[who.length - 1]] })); }
  });
  await t('attendees never report, however many share the sign-in, also when the church lets them read the board or names them as keepers', async () => {
    for (const more of [{}, { rosterExtra: IDS }, { keepers: { board: IDS, market: IDS } }]) {
      await church(more);
      for (const who of ['A', 'AA', 'AAA', 'AAAA', 'AAA-', '----']) { await sign(who); for (const p of BOTH) { await cannot(change(p, {}, { reports: [IDS[who.length - 1]] })); await cannot(change(p, { reports: ['yo'] }, { reports: [] })); } }
    }
  });
  await t('a report only ever puts someone on this sign-in on the list of a live one, and changes nothing else', async () => {
    for (const [, more] of NOT_THEM) {
      await church(more);
      for (const who of ['P', 'AP', 'AAAP']) {
        await sign(who); const me = IDS[who.length - 1];
        for (const p of BOTH) {
          await cannot(change(p, {}, { reports: ['yo'] })); await cannot(change(p, {}, { reports: [me, 'yo'] }));                         // someone else's name
          await cannot(change(p, { reports: ['yo', 'yq'] }, { reports: ['yo', me] })); await cannot(change(p, { reports: ['yo'] }, { reports: [] }));   // taking a report off
          for (const more2 of [{ note: 'x' }, { title: 'x' }, { by: 'x' }, { endsAt: now + 25 * DAY }, { status: 'declined' }, { status: 'done' }, { personId: me }, { secret: 1 }]) await cannot(change(p, {}, Object.assign({ reports: [me] }, more2)));
          for (const status of ['waiting', 'change', 'declined', 'done']) await cannot(change(p, { status }, { reports: [me] }));                 // not live
          await cannot(change(p, { title: long(81) }, { reports: [me] })); await cannot(change(p, {}, { reports: me })); await cannot(change(p, { reports: OTHERS.concat(IDS) }, { reports: OTHERS.concat(IDS, me) }));   // 51
        }
      }
    }
  });
  for (const [how, more] of [['a keeper chosen by name', id => ({ keepers: { board: [id], market: [id] } })], ['the church secretary while no keepers are chosen', id => ({ rosterExtra: [id] })]]) {
    await t(how + ', wherever the only Church Partner stands on the sign-in, clears reports and decides, and may report too', async () => {
      for (const who of ['P', 'AP', 'AAAP', '---P', 'PPPP']) {
        const me = IDS[who.length - 1]; await sign(who); await church(more(me));
        for (const p of BOTH) {
          await can(change(p, { reports: ['yq', 'yo'] }, { reports: [], updatedAt: 'y' })); await can(change(p, { reports: ['yq', 'yo'] }, { reports: ['yq'] })); await can(change(p, { reports: ['yq', 'yo'] }, { reports: ['yq', me] }));
          await can(change(p, { reports: ['yq'] }, { reports: [], by: 'Y', decidedAt: 5, note: '', updatedAt: 'y' }));                       // kept up, as the app saves it
          await can(change(p, { reports: ['yq'] }, { status: 'declined', reports: [], by: 'Y', decidedAt: 5, note: 'Sorry' })); await can(change(p, { status: 'waiting' }, { status: 'live', by: 'Y', decidedAt: 5, endsAt: now + 30 * DAY }));
          await can(change(p, {}, { reports: [me] })); await can(change(p, { personId: me, reports: ['yq'] }, { reports: [] }));
          await can(change(p, { reports: ['yq'] }, { reports: del() })); await can(change(p, { reports: 'yq' }, { reports: [], updatedAt: 'y' }));   // the box taken off, and one that held text put right: no error may cost them their steps
          await cannot(change(p, { reports: ['yq'] }, { reports: [], title: 'x' })); await cannot(change(p, { status: 'done', reports: ['yq'] }, { reports: [] }));
        }
      }
    });
  }
  await t('the person who posted it still changes, ends, renews and lowers the price of their own, with reports on it – and never clears those', async () => {
    await church();
    for (const who of ['P', 'A', 'AP', 'AAAP', 'AAAA', '---P']) {
      await sign(who); const me = IDS[who.length - 1], own = { personId: me, reports: ['yq'] };
      for (const p of BOTH) {
        await can(change(p, own, { status: 'waiting', title: 'Other', by: '', decidedAt: 0, reports: [], updatedAt: 'y' })); await can(change(p, own, { status: 'done', doneAt: now, updatedAt: 'y' })); await can(change(p, own, { renews: 1, endsAt: now + 30 * DAY, updatedAt: 'y' }));
        await cannot(change(p, own, { reports: [] })); await cannot(change(p, own, { status: 'done', reports: [] })); await cannot(change(p, own, { renews: 1, endsAt: now + 30 * DAY, reports: [] })); await cannot(change(p, own, { status: 'waiting' }));
      }
      await can(change('market', own, { price: 50, updatedAt: 'y' })); await cannot(change('market', own, { price: 50, reports: [] })); await cannot(change('market', own, { price: 150 }));
    }
  });
  await seed({ 'settings/church': { churchName: 'Test church', rosterTeam: ['p01', 'p05'], rosterExtra: ['p58', 'p59'], crewView: true, attendeeCan: ['names', 'write'] } });
}
