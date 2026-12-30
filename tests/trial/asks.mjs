/* TRIAL ONLY (step report-steps). NEVER FOR MAIN.
 * Everything that can be asked about a notice or a listing, by every sign-in of one to four people in which each is a Church Partner (P), an attender (A) or
 * has no record (X) - 120 sign-ins, each person on it acting - and by some sign-ins with a staff role; as keeper by name, keeper while none is chosen, not
 * chosen, and neither; about someone else's item, their own, and that of another person on the sign-in. Only writes down the answers. Made-up people (w1 to w4). */
export default async function (x, part, parts) {
  const { user, seed, why, at, del } = x, out = {}, now = Date.now(), DAY = 86400000;
  const ask = async (k, f) => { try { await f(); out[k] = '1'; return true; } catch (e) { out[k] = e && e.code === 'permission-denied' ? why(e) : 'X:' + (e && (e.code || e.message)); return false; } };
  const person = (id, category) => ({ firstName: 'Made', lastName: id, familyRole: 'adult', category, active: true });
  const w = user('w@example.com');
  const item = (p, by, more) => Object.assign({ kind: p === 'board' ? 'need' : 'sale', title: 'Made up', body: 'Made up', personId: by, name: 'Made', status: 'live', endsAt: now + 20 * DAY, renews: 0, note: '', by: 'K', decidedAt: 5, doneAt: 0, reports: [], createdAt: 'x', updatedAt: 'x' }, p === 'market' ? { price: 100, photos: 1 } : { phone: '' }, more);
  const FIFTY = Array.from({ length: 50 }, (z, i) => 'o' + i), W = { status: 'waiting', by: '', decidedAt: 0 };
  // name -> [the item before (added to a live one; null in a box: not there), the change]; a the person acting, k another on the sign-in ('w1' or, for w1, 'w2')
  const OPS = (a, k, p) => ({
    // the poster's
    edit: [{}, { status: 'waiting', title: 'Other', by: '', decidedAt: 0, reports: [], updatedAt: 'y' }], editrep: [{ reports: ['zo'] }, { status: 'waiting', title: 'Other', by: '', decidedAt: 0, reports: [], updatedAt: 'y' }],
    editleft: [{ reports: ['zo'] }, { status: 'waiting', by: '', decidedAt: 0 }], editby: [{}, { status: 'waiting', title: 'Other' }], editwait: [W, { title: 'Other', updatedAt: 'y' }], editback: [{ status: 'declined' }, { status: 'waiting', by: '', decidedAt: 0, note: '' }],
    editrenew: [{}, { status: 'waiting', by: '', decidedAt: 0, renews: 1 }], editlong: [{}, { status: 'waiting', by: '', decidedAt: 0, endsAt: now + 40 * DAY }], editgive: [{}, { status: 'waiting', by: '', decidedAt: 0, personId: 'zq' }],
    done: [{}, { status: 'done', doneAt: 5, updatedAt: 'y' }], donewait: [W, { status: 'done', doneAt: 5 }], donemore: [{}, { status: 'done', doneAt: 5, title: 'Other' }], donerep: [{}, { status: 'done', doneAt: 5, reports: [a] }],
    renew: [{}, { renews: 1, endsAt: now + 30 * DAY, updatedAt: 'y' }], renew2: [{}, { renews: 2, endsAt: now + 30 * DAY }], renew3: [{ renews: 2 }, { renews: 3, endsAt: now + 30 * DAY }], renewlong: [{}, { renews: 1, endsAt: now + 40 * DAY }], renewrep: [{}, { renews: 1, endsAt: now + 30 * DAY, reports: [a] }],
    price: [p === 'market' ? {} : { kind: 'need' }, { price: 50, updatedAt: 'y' }], priceup: [{}, { price: 150 }], pricerep: [{}, { price: 50, reports: [a] }],
    // a keeper's
    ok: [W, { status: 'live', by: 'K', decidedAt: 7, note: '', endsAt: now + 30 * DAY, reports: [], updatedAt: 'y' }], ask: [W, { status: 'change', by: 'K', decidedAt: 7, note: 'Please' }], no: [{ reports: ['zo'] }, { status: 'declined', by: 'K', decidedAt: 7, note: 'No', reports: [] }],
    keep: [{ reports: ['zo', 'zq'] }, { by: 'K', decidedAt: 7, note: '', reports: [], updatedAt: 'y' }], clear: [{ reports: ['zo', 'zq'] }, { reports: [], updatedAt: 'y' }], clearone: [{ reports: ['zo', 'zq'] }, { reports: ['zq'] }], clearbox: [{ reports: ['zo'] }, { reports: del(), updatedAt: 'y' }],
    clearempty: [{}, { reports: del() }], cleartitle: [{ reports: ['zo'] }, { reports: [], title: 'Other' }], clearwait: [Object.assign({}, W, { reports: ['zo'] }), { reports: [] }], cleardone: [{ status: 'done', reports: ['zo'] }, { reports: [] }], oklong: [W, { status: 'live', endsAt: now + 40 * DAY }], okgive: [W, { status: 'live', personId: 'zq' }],
    swap: [{ reports: ['zo'] }, { reports: [a] }], cleardecl: [{ status: 'declined', reports: ['zo'] }, { reports: [] }],
    // a report
    rep: [{}, { reports: [a] }], repat: [{}, { reports: [a], updatedAt: 'y' }], repmore: [{ reports: ['zo', 'zq'] }, { reports: ['zo', 'zq', a], updatedAt: 'y' }], repfirst: [{ reports: ['zo'] }, { reports: [a, 'zo'] }], reptwice: [{ reports: [a] }, { reports: [a, a] }], repkin: [{}, { reports: [k] }], repall: [{}, { reports: ['w1', 'w2', 'w3', 'w4'] }],
    repzo: [{}, { reports: ['zo'] }], repmix: [{}, { reports: [a, 'zo'] }], repdrop: [{ reports: ['zo', 'zq'] }, { reports: ['zo', a] }], repnone: [{ reports: ['zo'] }, { updatedAt: 'y' }], repsame: [{ reports: ['zo'] }, { reports: ['zo'] }], repempty: [{}, { reports: [''] }], rep51: [{ reports: FIFTY }, { reports: FIFTY.concat(a) }], rep50: [{ reports: FIFTY.slice(1) }, { reports: FIFTY.slice(1).concat(a) }],
    repbox: [{ reports: null }, { reports: [a] }], repnobox: [{ reports: null }, { updatedAt: 'y' }], reptext: [{}, { reports: a }], repnumber: [{}, { reports: 5 }], repmap: [{}, { reports: { [a]: true } }], repwas: [{ reports: 'zo' }, { reports: [a] }],
    repnote: [{}, { reports: [a], note: 'x' }], reptitle: [{}, { reports: [a], title: 'x' }], repby: [{}, { reports: [a], by: 'x' }], repends: [{}, { reports: [a], endsAt: now + 25 * DAY }], repdone: [{ status: 'done' }, { reports: [a] }], repwait: [W, { reports: [a] }], repchange: [{ status: 'change' }, { reports: [a] }], repgive: [{}, { reports: [a], personId: a }], repstatus: [{}, { reports: [a], status: 'declined' }],
    repat1: [{}, { reports: [a], _at: at() }], repat2: [{}, { reports: [a], _at: 5 }], repatwas: [{ _at: 5 }, { reports: [a], _at: del() }], repatstay: [{ _at: 5 }, { reports: [a] }], repbad: [{ secret: 1 }, { reports: [a] }], replong: [{ title: 'x'.repeat(90) }, { reports: [a] }], repnostatus: [{ status: null }, { reports: [a] }], repended: [{ endsAt: now - DAY }, { reports: [a] }], repowner: [{ personId: null }, { reports: [a] }]
  });
  const church = more => Object.assign({ churchName: 'Made up', seniorPastorId: 'zq', rosterExtra: [], attendeeCan: ['names', 'write'] }, more);
  const STATES = a => ({ neither: {}, secretary: { rosterExtra: ['zq', a] }, chosen: { keepers: { board: ['zo', a], market: ['zo', a] } }, notchosen: { rosterExtra: [a], keepers: { board: ['zo'], market: ['zo'] } } });
  const there = {};   // what was put where, so that a record is only put back once something changed it
  const put = async docs => { const d = {}; for (const p of Object.keys(docs)) { const s = JSON.stringify(docs[p]); if (there[p] !== s) { d[p] = docs[p]; there[p] = s; } } if (Object.keys(d).length) await seed(d); };
  const bare = d => { const o = {}; for (const k of Object.keys(d)) if (d[k] !== null) o[k] = d[k]; return o; };
  const go = async (key, path, first, f) => { if (path) await put({ [path]: first }); if (await ask(key, f) && path) delete there[path]; };
  let n = 0;
  await put({ 'people/zo': person('zo', 'Church Partner'), 'people/zq': person('zq', 'Staff') });
  const combos = []; for (let len = 1; len <= 4; len++) for (let i = 0; i < 3 ** len; i++) combos.push(i.toString(3).padStart(len, '0').replace(/0/g, 'A').replace(/1/g, 'P').replace(/2/g, 'X'));
  const jobs = combos.map(c => [c, 'member']); for (const c of ['A', 'P', 'X', 'AP', 'AAAA', 'AAAP', 'XXXP', 'PAAA']) for (const r of ['admin', 'pastor', 'rosters', 'kids']) jobs.push([c, r]);
  jobs.sort((p, q) => q[0].length - p[0].length);
  for (const [combo, role] of jobs.filter((j, i) => i % parts === part)) {
    const docs = { 'roles/w@example.com': Object.assign({ role, personId: 'w1' }, combo.length > 1 ? { also: ['w2', 'w3', 'w4'].slice(0, combo.length - 1) } : {}) };
    for (let i = 0; i < 4; i++) docs['people/w' + (i + 1)] = i < combo.length && combo[i] !== 'X' ? person('w' + (i + 1), combo[i] === 'P' ? 'Church Partner' : 'Attender') : null;
    await put(docs);
    const all = combo.split('').map((c, i) => 'w' + (i + 1));
    for (const a of role === 'member' ? all : [all[all.length - 1]]) { const k = a === 'w1' ? 'w2' : 'w1', S = STATES(a);
      for (const s of Object.keys(S)) { await put({ 'settings/church': church(S[s]) });
        for (const p of ['board', 'market']) { const O = OPS(a, k, p), K = [combo, role, a, s, p].join(' ') + ' ';
          for (const o of ['zo', a].concat(combo.length > 1 && s === 'neither' ? [k] : [])) for (const op of Object.keys(O)) { const path = p + '/' + op + '_' + o; await go(K + o + ' ' + op, path, bare(item(p, o, O[op][0])), () => w.doc(path).update(O[op][1])); }
          // making, reading, deleting; a listing's photos
          const fresh = (by, more) => item(p, by, Object.assign({}, W, more)), mk = async (nm, d) => { const id = p + '/n' + (++n); if (await ask(K + 'make ' + nm, () => w.doc(id).set(d))) await seed({ [id]: null }); };
          await mk('own', fresh(a)); await mk('kin', fresh(k)); await mk('other', fresh('zo')); await mk('live', item(p, a)); await mk('reported', fresh(a, { reports: [a] })); await mk('renewed', fresh(a, { renews: 1 })); await mk('noted', fresh(a, { note: 'x' })); await mk('long', fresh(a, { endsAt: now + 40 * DAY })); await mk('extra', fresh(a, { secret: 1 }));
          for (const o of ['zo', a]) for (const st of ['live', 'waiting', 'change', 'declined', 'done']) { const path = p + '/s' + st + '_' + o; await put({ [path]: item(p, o, { status: st }) }); await ask(K + 'get ' + o + ' ' + st, () => w.doc(path).get()); await go(K + 'delete ' + o + ' ' + st, path, item(p, o, { status: st }), () => w.doc(path).delete()); await put({ [path]: item(p, o, { status: st }) }); }
          await ask(K + 'list live', () => w.collection(p).where('status', '==', 'live').get()); await ask(K + 'list own', () => w.collection(p).where('personId', '==', a).get()); await ask(K + 'list all', () => w.collection(p).get()); await ask(K + 'get gone', () => w.doc(p + '/nosuch').get());
          if (p === 'market') for (const o of ['zo', a]) for (const st of ['live', 'waiting', 'done']) { const id = 's' + st + '_' + o, ph = 'marketPhotos/' + id, one = { data: ['x'], updatedAt: 'x' };
            await put({ [ph]: one }); await ask(K + 'photos get ' + o + ' ' + st, () => w.doc(ph).get()); await go(K + 'photos set ' + o + ' ' + st, ph, one, () => w.doc(ph).set({ data: ['y'], updatedAt: 'y' })); await go(K + 'photos delete ' + o + ' ' + st, ph, one, () => w.doc(ph).delete()); }
        }
      } }
  }
  return out;
}
