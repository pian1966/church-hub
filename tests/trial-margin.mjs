// TRIAL ONLY: every person x every sign-up x every change, the answer written down (rules-margin.mjs has the expected ones)
export default async function ({ user, seed }) {
  const out = {}, as = id => user(id + '@example.com');
  const ask = async (k, f) => { try { await f(); out[k] = 1; } catch (e) { out[k] = /maximum of 1.?000 expr[^,]*$/.test(e.message.trim()) ? 'LIMIT' : e.code === 'permission-denied' ? 0 : 'ERR ' + e.code; } };
  const su = (e, by, o) => Object.assign({ eventId: e, by, people: [by], names: ['Y'], guests: 0, email: '', lang: 'en', mailed: [], createdAt: 'x', updatedAt: 'x' }, o);
  const who = ['yrobot', 'yadm', 'ypas', 'ysent4', 'yros', 'yros4', 'ykid', 'ymem', 'yorg', 'yorg4', 'yatt', 'ynobody'];
  const sets = { more: { guests: 1 }, much: { guests: 7 }, mail: { mailed: ['3'] }, unmail: { mailed: [] }, email: { email: 'y@example.com' }, over: { addedBy: 'yros' }, none: { updatedAt: 'y' }, bad: { secret: 1 } };
  for (const [m, organisers] of [['open', null], ['chosen', { events: ['yorg'] }], ['chosenstaff', { events: ['yros', 'yorg'] }]]) {
    await seed({ 'settings/church': Object.assign({ seniorPastorId: 'ysen', attendeeCan: ['names'], rosterExtra: ['yorg'] }, organisers ? { organisers } : {}) });
    for (const part of [who.filter(w => !/r.*4/.test(w)), who.filter(w => /r.*4/.test(w))]) await Promise.all(part.map(async w => { for (const e of ['yon', 'yoff', 'ygone', 'ypart']) for (const by of ['yb', 'self']) for (const a of ['', 'self']) for (const ml of [0, 1]) for (const s of Object.keys(sets)) {
      const self = { yros4: 'yros', yorg4: 'yorg', ysent4: 'ysen' }[w] || w, b = by === 'self' ? self : by + w, id = 'eventSignups/' + e + '_' + b;
      await seed({ [id]: su(e, b, { addedBy: a ? self : 'yc', mailed: ml ? ['1'] : [] }) });
      await ask([m, w, e, by, a || 'other', ml ? 'mailed' : '-', s].join(' '), () => as(w).doc(id).update(sets[s]));
    } }));
  }
  return out;
}
