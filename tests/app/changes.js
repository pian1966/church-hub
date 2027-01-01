/* Church & Trellis – browser test, part: "download only what changed" (roadmap 032; js/store.js startDelta, stampOld, gone/).
 * Every record of the big lists carries _at (the server's time of its last change); a device that has loaded a list before opens it
 * from its own copy and asks only for what changed since, plus gone/ for what was deleted. One part of tests/app.test.js:
 * node tests/app.test.js (or PARTS=changes). */
'use strict';
module.exports = async function (ctx) {
  const { check, finish, seedDocs, session } = ctx;
  console.log('Download only what changed:');
  const s = await session('linda.pillay@example.com', seedDocs());
  await s.page.evaluate(() => { window.__fake.clock = -3600e3; });   // older records get their change time "an hour ago" (whichever stamps them)
  await s.settle();
  const stats = () => s.page.evaluate(() => Store.stats().reads);
  let r = await stats(), docs = await s.docsNow();
  // (a list whose records all have a change time – here only one the app itself has just made – goes on with what changed: reads-open-pages, below)
  const inList = l => Object.keys(docs).filter(k => k.startsWith(l + '/') && k.split('/').length === 2);
  // Every one of the lists (js/store.js GONE_LISTS) is downloaded in full, as before; and none goes over while a record of its has no change time
  const EVERY = ['people', 'details', 'directory', 'names', 'pickNames', 'contacts', 'families', 'consents', 'skills', 'assignments', 'guardians', 'officeNotes', 'teams', 'positions', 'services', 'groups', 'messages', 'blockouts', 'away'];
  const notFull = EVERY.filter(l => (r.by[l] || 0) < Math.max(1, inList(l).length)), early = r.changedOnly.filter(l => !inList(l).every(k => docs[k]._at));
  check(r.stamps === true && !notFull.length && !early.length && ['people', 'details', 'families', 'skills', 'consents', 'directory'].every(l => !r.changedOnly.includes(l)),
    'with the newer rules in place, the first opening loads every list in full, and goes on listening to it whole while any of its records has no change time' + (notFull.length ? ' – not in full: ' + notFull : '') + (early.length ? ' – gone over too early: ' + early : ''));

  // The Administrator's app gives records saved before _at existed their change time (here an hour ago, by the test's clock)
  await s.page.evaluate(() => Store.live.stampOld());
  await s.page.waitForFunction(() => Object.keys(window.__fake.docs).filter(k => /^(people|details|families|skills)\/[^/]+$/.test(k)).every(k => window.__fake.docs[k]._at), null, { timeout: 20000 });
  await s.settle(); await s.page.evaluate(() => { window.__fake.clock = 0; });
  docs = await s.docsNow();
  const stamped = Object.keys(docs).filter(k => k.split('/').length === 2 && docs[k]._at).length;
  const covered = ['people', 'details', 'families', 'skills', 'consents', 'directory'];
  check(stamped > 0 && Object.keys(docs).filter(k => covered.includes(k.split('/')[0]) && k.split('/').length === 2).every(k => docs[k]._at && docs[k]._at.seconds),
    'the Administrator’s app adds a change time to older records (' + stamped + '), and nothing else about them changes');
  check(await s.page.evaluate(() => ['people', 'families', 'skills', 'consents'].every(c => Store.list(c).every(x => !('_at' in x)))), 'screens never see the change time');

  // What this device has now is its copy; then "another device" changes one person and deletes one skill
  const skill = Object.keys(docs).find(k => k.startsWith('skills/')), skillId = skill.split('/')[1];
  await s.page.evaluate(([sk, id]) => {
    const F = window.__fake; F.freezeCache();
    const now = { seconds: Date.now() / 1000 };
    F.docs['people/p15'] = Object.assign({}, F.docs['people/p15'], { lastName: 'Changed-elsewhere', _at: now });
    delete F.docs[sk]; F.docs['goneStaff/skills~' + id] = { c: 'skills', id: id, _at: now };
  }, [skill, skillId]);
  // Opening again (here: View as and back – each loads afresh)
  await s.page.evaluate(() => { Store.preview('member'); }); await s.page.waitForTimeout(400); await s.settle();
  const before = (await stats()).total, peopleBefore = (await stats()).by.people || 0;
  await s.page.evaluate(() => { Store.preview('admin'); }); await s.page.waitForTimeout(400); await s.settle();
  r = await stats();
  check(['people', 'details', 'families', 'skills'].every(k => (r.changedOnly || []).includes(k)), 'opening again, the big lists come from the device’s copy and only what changed (' + (r.changedOnly || []).length + ' lists)');
  check(await s.page.evaluate(() => (Store.get('people', 'p15') || {}).lastName === 'Changed-elsewhere'), '… a person changed on another device shows the change');
  check(await s.page.evaluate(id => !Store.get('skills', id), skillId), '… a record deleted on another device is gone here too (gone/)');
  const peopleNow = await s.page.evaluate(() => Store.list('people').length), peopleThen = Object.keys(docs).filter(k => k.startsWith('people/')).length;
  check(peopleNow === peopleThen, '… and nothing else was lost (' + peopleNow + ' people)');
  check((r.by.people || 0) - peopleBefore < peopleThen, '… without downloading every person again (' + ((r.by.people || 0) - peopleBefore) + ' person records this opening)');

  // Saving: the record carries the server's time; deleting leaves gone/
  await s.page.evaluate(() => { const p = JSON.parse(JSON.stringify(Store.get('people', 'p16'))); p.mobile = '0821234567'; Store.put('people', p); });
  await s.settle(); docs = await s.docsNow();
  check(docs['people/p16']._at && docs['people/p16']._at.seconds > Date.now() / 1000 - 120, 'a change saved here carries the server’s time');
  const sk2 = Object.keys(docs).find(k => k.startsWith('skills/'));
  await s.page.evaluate(id => Store.remove('skills', id), sk2.split('/')[1]); await s.settle(); docs = await s.docsNow();
  check(!docs[sk2] && !!docs['goneStaff/' + sk2.replace('/', '~')], 'a deleted record leaves a gone/ note (list and id only), so other devices drop it too');
  const g = docs['goneStaff/' + sk2.replace('/', '~')];
  check(Object.keys(g).sort().join() === '_at,c,id', '… and the note holds nothing about the record');
  await finish(s);

  /* ---------- what a device remembers of the lists (step reads-keep-memory): kept on a used-up day, 14 days, and for each person ----------
   * The device here keeps its database and its own copy from one page load to the next (sessionStorage). mode says how the database answers
   * the next opening: '' as usual; 'refused' every read refused for the day's allowance; 'copy, then refused' the same, but each list first
   * answers from the device's copy, as Firestore does; 'denied' the same, but refused by the rules; 'copy only' it can't be reached at all. only: which lists that is about (a RegExp). */
  const LISTS = ['people', 'details', 'directory', 'names', 'pickNames', 'contacts', 'families', 'consents', 'skills', 'assignments', 'guardians', 'officeNotes', 'teams', 'positions', 'services', 'groups', 'messages', 'blockouts', 'away'];
  const HOUR = 3600, DAY = 86400e3, BIG = ['people', 'details', 'families', 'skills', 'consents', 'directory'], KEY = 'church_hub_sync:demo-church-hub:';
  // Every record with a change time, two minutes apart (older the further down), so that "changed since" is really only the newest
  const timed = docs => { const n = {}; Object.keys(docs).forEach(k => { const b = k.split('/'); if (b.length === 2 && LISTS.includes(b[0])) docs[k]._at = { seconds: Math.round(Date.now() / 1000) - HOUR - 120 * (n[b[0]] = (n[b[0]] || 0) + 1) }; }); return docs; };
  async function device(email, docs) {
    const d = await session(email, docs);
    await d.page.addInitScript(() => {
      const F = window.__fake, kept = sessionStorage.getItem('__db'); if (!F || !kept) return;
      Object.keys(F.docs).forEach(k => delete F.docs[k]); F.seed(JSON.parse(kept)); F.cache = JSON.parse(sessionStorage.getItem('__copy'));
      if (sessionStorage.getItem('__old')) {   // the device's memory as the version before this one wrote it
        const v662 = sessionStorage.getItem('__old') === '662'; sessionStorage.removeItem('__old');   // '662': from 23 Dec 2026, each list's deletions known only up to its own newest change
        Object.keys(localStorage).filter(k => k.indexOf('church_hub_sync:') === 0).forEach(k => { const o = JSON.parse(localStorage.getItem(k)); Object.keys(o).forEach(l => { if (v662) { o[l].gone = o[l].at; return; } delete o[l].v; delete o[l].gone; }); localStorage.setItem(k, JSON.stringify(o)); });
      }
      if (sessionStorage.getItem('__undead')) {   // records the test has put back by hand: this device has never heard of their deletion
        sessionStorage.removeItem('__undead'); Object.keys(localStorage).filter(k => k.indexOf('church_hub_sync:') === 0).forEach(k => { const o = JSON.parse(localStorage.getItem(k)); Object.keys(o).forEach(l => { o[l].dead = {}; }); localStorage.setItem(k, JSON.stringify(o)); });
      }
      if (sessionStorage.getItem('__long')) Object.keys(localStorage).filter(k => k.indexOf('church_hub_last_live:') === 0).forEach(k => localStorage.removeItem(k));   // away for longer than Firebase remembers
      if (sessionStorage.getItem('__fresh')) Object.keys(localStorage).filter(k => k.indexOf('church_hub_sync:') === 0).forEach(k => localStorage.removeItem(k));   // a device that remembers nothing: the first opening
      if (sessionStorage.getItem('__noUse')) F.failWrite = /^appUse\//;   // the usage record can't be saved: what was counted waits on the device
      if (sessionStorage.getItem('__slow')) F.fromCache = new RegExp(sessionStorage.getItem('__slow'));   // these lists answer from the device's copy until the test says (F.confirm()): a slow connection
      if (sessionStorage.getItem('__hold')) F.hold = new RegExp(sessionStorage.getItem('__hold'));   // these lists or places don't answer at all until the test says (F.release()): theirs is the last answer to come
      if (sessionStorage.getItem('__slowGet')) F.slowGet = new RegExp(sessionStorage.getItem('__slowGet'));   // these records, asked for one at a time, are answered when the test says (F.letGet())
      const skew = +sessionStorage.getItem('__skew') || 0, now = Date.now; if (skew) Date.now = () => now.call(Date) + skew;
      const mode = sessionStorage.getItem('__mode') || '', only = new RegExp(sessionStorage.getItem('__only') || '.');
      const Q = firebase.firestore().collection('x').constructor.prototype, D = firebase.firestore().doc('x/y').constructor.prototype;
      const no = () => mode === 'denied' ? Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' }) : Object.assign(new Error('Quota exceeded'), { code: 'resource-exhausted' }), hit = name => !!mode && only.test(name);
      const notes = window.__notes = [];   // each question "what was deleted since…": the place, from when, how many notes came
      // __between: what happens in the database after the public place has answered and before the other places are asked (once):
      // { drop: a record deleted now, with its note in `place`; later: [a note, how many seconds newer] in another place }
      const between = () => { const b = JSON.parse(sessionStorage.getItem('__between') || 'null'); if (!b) return; sessionStorage.removeItem('__between');
        const sec = Date.now() / 1000, x = b.drop.split('/'); delete F.docs[b.drop]; F.docs[b.place + '/' + x[0] + '~' + x[1]] = { c: x[0], id: x[1], _at: { seconds: sec } };
        const l = b.later[0].split('/')[1].split('~'); F.docs[b.later[0]] = { c: l[0], id: l[1], _at: { seconds: sec + b.later[1] } }; };
      window.__answer = no => { sessionStorage.removeItem('__late'); (window.__waiting || []).splice(0).forEach(f => f(no)); };   // no: the list whose question fails
      const asked = window.__asked = [], qGet = Q.get, qOn = Q.onSnapshot, dGet = D.get, dOn = D.onSnapshot;
      const copyOf = q => qGet.call(q, { source: 'cache' }).then(r => { r.metadata = { fromCache: true, hasPendingWrites: false }; r.docChanges = () => r.docs.map(doc => ({ type: 'added', doc })); return r; });
      Q.get = function (o) {
        const from = (/^gone/.test(this.coll) && (this.filters || []).find(f => f[1] === '>')) || null;
        if (from && (!hit(this.coll) || mode === 'copy only')) { const n = { place: this.coll, from: from[2].seconds * 1000, n: 0 }; notes.push(n); return (hit(this.coll) ? copyOf(this) : qGet.call(this, o)).then(r => { n.n = r.docs.length; if (this.coll === 'gone') between(); return r; }); }
        if ((o && o.source === 'cache') || !hit(this.coll)) return qGet.call(this, o); return mode === 'copy only' ? copyOf(this) : Promise.reject(no()); };
      D.get = function (o) { return (o && o.source === 'cache') || !hit(this.path) || mode === 'copy only' ? dGet.call(this, o) : Promise.reject(no()); };
      Q.onSnapshot = function (a, b, c) {
        asked.push({ list: this.coll, since: (this.filters || []).some(f => f[0] === '_at'), part: (this.filters || []).some(f => f[0] !== '_at') });
        // __late: as Firestore does, "what changed since" first answers from the device's copy; the database answers when the test says (__answer()). '1': every list; else a RegExp of the lists
        const late = sessionStorage.getItem('__late'); if (late && (late === '1' || new RegExp(late).test(this.coll)) && !/^gone/.test(this.coll) && (this.filters || []).some(f => f[0] === '_at')) {
          let off = null, over = false; copyOf(this).then(r => { if (!over) b(r); });
          (window.__waiting = window.__waiting || []).push(no => { if (over) return; if (no === this.coll) return c(Object.assign(new Error('failed'), { code: 'internal' })); off = qOn.call(this, a, b, c); });
          return () => { over = true; if (off) off(); };
        }
        // __part: the same for any list or part of a list (a person's own consents, everyone's leave): the copy first, as Firestore says it (fromCache), the database at __answer()
        const part = sessionStorage.getItem('__part'); if (part && new RegExp(part).test(this.coll)) return copyFirst(() => copyOf(this), () => qOn.call(this, a, b, c), typeof a === 'function' ? a : b);
        if (!hit(this.coll)) return qOn.call(this, a, b, c);
        const next = typeof a === 'function' ? a : b, fail = typeof a === 'function' ? b : c;
        const refuse = () => { if (mode !== 'copy only') setTimeout(() => fail(no()), 0); };
        if (mode === 'refused') refuse(); else copyOf(this).then(r => { next(r); refuse(); });
        return () => {};
      };
      const copyFirst = (copy, real, next) => { let off = null, over = false; copy().then(r => { if (!over) next(r); }); (window.__waiting = window.__waiting || []).push(() => { if (!over) off = real(); }); return () => { over = true; if (off) off(); }; };
      D.onSnapshot = function (a, b, c) {
        const part = sessionStorage.getItem('__part'), doc = F.cache[this.path]; if (part && new RegExp(part).test(this.path)) return copyFirst(() => Promise.resolve({ id: this.id, exists: doc !== undefined, data: () => doc && JSON.parse(JSON.stringify(doc)), metadata: { fromCache: true, hasPendingWrites: false } }), () => dOn.call(this, a, b, c), typeof a === 'function' ? a : b);
        if (!hit(this.path) || mode === 'copy only') return dOn.call(this, a, b, c);
        const fail = typeof a === 'function' ? b : c; setTimeout(() => fail(no()), 0); return () => {};
      };
    });
    const me = {
      s: d, page: d.page,
      /** Put the app away: what the database holds now, and what this device has a copy of (still: records it holds that others deleted).
       *  From then on nothing this page saves arrives (slowWrite): it lives on until the next opening, and on a busy computer the app's own
       *  upkeep (consents, names) was saved in between – in a database that is no longer the test's, so the device remembered a change nobody has. */
      leave: async still => { await d.page.evaluate(x => {
        window.dispatchEvent(new Event('pagehide'));
        sessionStorage.setItem('__db', JSON.stringify(window.__fake.docs)); sessionStorage.setItem('__copy', JSON.stringify(Object.assign({}, window.__fake.docs, x)));
        window.__fake.slowWrite = /./;
      }, still || {}); },
      /** Meanwhile, elsewhere: f changes the database (and, if it likes, the device's copy). */
      elsewhere: (f, arg) => d.page.evaluate(([src, x]) => {
        const db = JSON.parse(sessionStorage.getItem('__db')), copy = JSON.parse(sessionStorage.getItem('__copy'));
        (0, eval)('(' + src + ')')(db, copy, x, (sec) => ({ seconds: Date.now() / 1000 - (sec || 0) }));
        sessionStorage.setItem('__db', JSON.stringify(db)); sessionStorage.setItem('__copy', JSON.stringify(copy));
      }, [f.toString(), arg]),
      open: async o => {
        o = o || {};
        await d.page.evaluate(x => { sessionStorage.setItem('__mode', x.mode || ''); sessionStorage.setItem('__only', x.only || ''); sessionStorage.setItem('__skew', String(x.skew || 0)); sessionStorage.setItem('__fresh', x.fresh ? '1' : ''); sessionStorage.setItem('__late', !x.late ? '' : x.late === 1 ? '1' : x.late); sessionStorage.setItem('__long', x.long ? '1' : ''); sessionStorage.setItem('__part', x.part || ''); }, o);
        await d.page.reload(); await d.page.waitForSelector('.app', { timeout: 15000 }); await d.settle(); await d.page.waitForTimeout(150);
      },
      asked: () => d.page.evaluate(() => window.__asked),
      /** What the app is listening to now (tests/fake-firebase.js listening). */
      listening: () => d.page.evaluate(() => window.__fake.listening()),
      /** Now, with this page open, somebody else: f changes the database, and the page hears of it. later: only the next answers know of it. */
      now: async (f, arg, later) => { const r = await d.page.evaluate(([src, x, quiet]) => { const F = window.__fake, out = (0, eval)('(' + src + ')')(F.docs, x, sec => ({ seconds: Date.now() / 1000 - (sec || 0) })); if (!quiet) F.redeliver(); return out; }, [f.toString(), arg, !!later]);
        if (!later) { await d.settle(); await d.page.waitForTimeout(350); } return r; },
      /** How many deletion notes this opening asked the database for. */
      notes: () => d.page.evaluate(() => window.__notes.reduce((t, x) => t + x.n, 0)),
      /** The app's own upkeep after an opening has landed: nothing saved for a second. (A page is drawn again once 300 ms pass without news, and
       *  each save is news: on a busy computer the upkeep of an opening holds that back for some seconds.) */
      still: () => d.page.waitForFunction(() => { const F = window.__fake, s = window.__still = window.__still || {}, t = performance.now(); if (F.pending || s.n !== F.writes.length) { s.n = F.writes.length; s.at = t; } return t - s.at > 1000; }, null, { timeout: 30000 }),
      remembered: who => d.page.evaluate(k => { const at = Object.keys(localStorage).find(x => x.indexOf(k) === 0); return at ? JSON.parse(localStorage.getItem(at)) : null; }, KEY + who),
      quiet: () => { for (let i = d.errs.length - 1; i >= 0; i--) if (/Quota exceeded/.test(d.errs[i])) d.errs.splice(i, 1); }
    };
    /** How a list was asked for since the page opened: 'whole' (downloaded in full; the page then goes on with what changed), 'since' (never whole),
     *  or 'both' (opened with what changed, and then the whole list after all). */
    me.how = async (list, from) => { const a = (await me.asked()).slice(from || 0).filter(x => x.list === list && !x.part); return !a.length ? '' : !a[0].since ? 'whole' : a.some(x => !x.since) ? 'both' : 'since'; };
    me.all = async (want, lists, from) => { for (const l of lists || BIG) if (await me.how(l, from) !== want) return false; return true; };
    return me;
  }
  const LINDA = 'linda.pillay@example.com', lindaId = seedDocs()['roles/' + LINDA].personId;
  const has = (d, list, id) => d.page.evaluate(([l, i]) => { const x = Store.get(l, i); return x ? JSON.parse(JSON.stringify(x)) : null; }, [list, id]);

  console.log('Download only what changed – a day the free allowance is used up:');
  let d = await device(LINDA, timed(seedDocs()));
  await d.leave(); await d.open();
  check(await d.all('since'), 'opened again: the big lists come from the device’s copy and what changed since');
  for (const mode of ['refused', 'copy, then refused', 'copy only']) {
    await d.leave(); const before = JSON.stringify(await d.remembered(LINDA));
    await d.elsewhere((db, copy, m, at) => {   // meanwhile someone changes a person, and deletes a serving record
      db['people/p15'].lastName = 'While-' + m.length; db['people/p15']._at = at(0);
      const k = Object.keys(db).find(x => x.startsWith('skills/')); delete db[k]; db['goneStaff/skills~' + k.slice(7)] = { c: 'skills', id: k.slice(7), _at: at(0) };
    }, mode);
    await d.open({ mode });
    check(await d.page.evaluate(only => (only || Store.quotaView()) && Store.list('people').length > 5 && Store.list('skills').length > 5, mode === 'copy only'),
      mode === 'copy only' ? 'the database can’t be reached at all: the lists are shown from the device’s copy' : 'the allowance used up (' + mode + '): the lists are shown from the device’s copy, view-only');
    // the heartbeat (coming back to the page) and leaving it are what save the device's memory
    await d.page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('online')); });
    await d.page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
    check(before.length > 100 && JSON.stringify(await d.remembered(LINDA)) === before, '… and what the device remembers of the lists is left as it was');
    d.quiet(); await d.open();
    check(await d.all('since'), '… so the next opening, once the database answers again, asks only for what changed');
    const docs = await d.s.docsNow(), had = l => Object.keys(docs).filter(k => k.startsWith(l + '/')).length;
    check((await has(d, 'people', 'p15')).lastName === 'While-' + mode.length && (await d.page.evaluate(() => Store.list('skills').length)) === had('skills') && (await d.page.evaluate(() => Store.list('people').length)) === had('people'),
      '… and shows what was changed and deleted meanwhile, with nothing missing');
  }

  // Half-way: the allowance runs out while the lists are being asked for
  await d.leave();
  await d.elsewhere((db, copy, x, at) => { ['people/p16', 'details/p16', 'families/' + db['people/p16'].familyId].forEach(k => { db[k].note16 = 'half-way'; db[k]._at = at(0); }); });
  await d.open({ mode: 'refused', only: '^(goneStaff|details|consents|assignments)' });
  check(await d.page.evaluate(() => Store.quotaView() && (Store.get('people', 'p16') || {}).note16 === 'half-way'), 'refused half-way: some lists answered by the database, others shown from the copy');
  await d.leave(); d.quiet();
  // …the copy now holds what the database did answer, but not the details it refused
  await d.elsewhere((db, copy) => { delete copy['details/p16'].note16; copy['details/p16']._at = { seconds: copy['details/p16']._at.seconds - 7200 }; });
  await d.open();
  check(await d.all('since') && await d.page.evaluate(() => (Store.get('people', 'p16') || {}).note16 === 'half-way'), '… the next opening asks only for what changed, and the change in a refused list is there too');

  // The connection goes in the middle of a full load (here the one that is due after 14 days): the copy's answer is not the database's
  await d.leave(); await d.open({ mode: 'copy only', skew: 15 * DAY }); await d.page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  check(await d.all('whole') && !(await d.asked()).some(x => x.since && !/^gone/.test(x.list)) && (await d.remembered(LINDA)).people.full < Date.now() + DAY, 'a full load that only ever got the device’s copy does not count as one, and such a page never goes on with “only what changed”');
  await d.leave(); await d.open({ skew: 15 * DAY });
  check(await d.all('whole'), '… so the next opening asks for the whole lists again');
  await d.leave(); await d.open({ skew: 15 * DAY });
  check(await d.all('since'), '… and once the database has answered, the opening after that asks only for what changed');
  // Firestore first answers from the copy, and says only "confirmed" when the database holds the same: that is a full load too
  await d.leave(); await d.open({ skew: 30 * DAY });   // (whole again)
  await d.page.evaluate(() => { window.__fake.fromCache = /./; sessionStorage.setItem('__db', JSON.stringify(window.__fake.docs)); });
  await d.page.evaluate(() => { Store.preview('member'); }); await d.s.settle();
  await d.page.evaluate(() => { const r = Object.keys(localStorage).find(k => k.indexOf('church_hub_sync:') === 0), o = JSON.parse(localStorage.getItem(r)); Object.keys(o).forEach(k => { o[k].full = 1; }); localStorage.setItem(r, JSON.stringify(o)); Store.preview('admin'); }); await d.s.settle();
  await d.page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  check((await d.remembered(LINDA)).people.full === 1, 'a list answered only from the copy so far is not yet a full load');
  await d.page.evaluate(() => window.__fake.confirm()); await d.page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  check((await d.remembered(LINDA)).people.full > 1 && (await d.remembered(LINDA)).families.full > 1, '… and it is, as soon as the database says that nothing changed');
  await finish(d.s);

  console.log('Download only what changed – 14 days, and a copy that can’t be trusted:');
  d = await device(LINDA, timed(seedDocs()));
  await d.leave(); await d.open({ skew: 13 * DAY });
  check(await d.all('since'), 'after 13 days: still only what changed');
  await d.leave(); await d.open({ skew: 15 * DAY });
  check(await d.all('whole'), 'after 15 days: every list is downloaded in full');
  await d.leave(); await d.open({ skew: 15 * DAY + 3600e3 });
  check(await d.all('since'), '… which starts the 14 days again');
  // A memory left by an older version of the app is trusted for the 3 days that version trusted it, no longer
  await d.leave(); await d.page.evaluate(() => sessionStorage.setItem('__old', '1')); await d.open({ skew: 17 * DAY });
  check(await d.all('since'), 'a memory left by the version before is still used');
  await d.leave(); await d.page.evaluate(() => sessionStorage.setItem('__old', '1')); await d.open({ skew: 19 * DAY });
  check(await d.all('whole'), '… but only for the 3 days that version trusted it');
  // One list's copy on the device was emptied (the browser needed the room), a short list and a long one
  const short = await d.page.evaluate(() => { const n = {}; Object.keys(window.__fake.docs).forEach(k => { const b = k.split('/'); if (b.length === 2) n[b[0]] = (n[b[0]] || 0) + 1; }); return ['groups', 'teams', 'positions'].sort((a, b) => n[a] - n[b])[0]; });
  await d.leave(); await d.elsewhere((db, copy, l) => { Object.keys(copy).forEach(k => { if (k.startsWith(l + '/') || k.startsWith('families/')) delete copy[k]; }); }, short);
  await d.open({ skew: 19 * DAY });
  const dbNow = await d.s.docsNow(), inDb = l => Object.keys(dbNow).filter(k => k.startsWith(l + '/')).length;
  check(await d.how(short) === 'whole' && await d.how('families') === 'whole' && await d.how('people') === 'since', 'a list whose copy was emptied is downloaded in full (' + short + ', ' + inDb(short) + ' records; families), the others not');
  check((await d.page.evaluate(() => Store.list('families').length)) === inDb('families'), '… and nothing of it is missing');
  await d.leave(); await d.elsewhere((db, copy) => { Object.keys(db).filter(k => k.startsWith('positions/')).slice(0, 2).forEach(k => { delete copy[k]; }); });
  await d.open({ skew: 19 * DAY });
  check(await d.how('positions') === 'whole', 'a short list with records missing from the copy is downloaded in full');
  // …also when, meanwhile, as many records were made and deleted elsewhere as the list had: their notes say nothing about this copy
  await d.leave(); await d.elsewhere((db, copy, x, at) => {
    const all = Object.keys(db).filter(k => k.startsWith('positions/'));
    all.forEach(k => { delete copy[k]; }); for (let i = 0; i <= all.length; i++) db['gone/positions~made' + i] = { c: 'positions', id: 'made' + i, _at: at(0) };
  });
  await d.open({ skew: 19 * DAY });
  check(await d.how('positions') === 'whole' && (await d.page.evaluate(() => Store.list('positions').length)) === inDb('positions'),
    'a short list whose copy was emptied is downloaded in full, however many records were made and deleted elsewhere meanwhile');
  await finish(d.s);

  // Deleted by someone else while the page was open, and then other records changed: the newest change says nothing about the deletion
  console.log('Download only what changed – deleted elsewhere while the page was open:');
  d = await device(LINDA, timed(seedDocs()));
  await d.leave(); await d.open();
  const goneSkill = await d.page.evaluate(lists => {
    const F = window.__fake, sec = Date.now() / 1000, k = Object.keys(F.docs).filter(x => x.startsWith('skills/')).pop(), was = F.docs[k];   // not one this page was told of (it only hears of recent ones)
    delete F.docs[k]; F.docs['goneStaff/skills~' + k.slice(7)] = { c: 'skills', id: k.slice(7), _at: { seconds: sec } };   // deleted now, with this page open…
    lists.forEach(l => { const one = Object.keys(F.docs).find(x => x.startsWith(l + '/') && x.split('/').length === 2); if (one) F.docs[one]._at = { seconds: sec + 1200 }; });   // …and 20 minutes later every list has a newer change
    F.redeliver(); return { k: k, was: was };
  }, LISTS);
  await d.s.settle(); await d.leave({ [goneSkill.k]: goneSkill.was }); await d.open();
  check(await d.how('skills') === 'since' && !(await has(d, 'skills', goneSkill.k.slice(7))), 'it is gone at the next opening');
  await d.leave({ [goneSkill.k]: goneSkill.was }); await d.open({ mode: 'copy, then refused' });
  check(!(await has(d, 'skills', goneSkill.k.slice(7))), '… and does not come back from the device’s copy on a used-up day');
  d.quiet(); await finish(d.s);

  // The reminder robot's message (robot/roster-reminders.js moveChains) comes with a change time, so whoever reads the whole list of messages
  // with "only what changed" gets it at their next opening, not at the next full load (step robot-message-stamp)
  console.log('Download only what changed – a message from the reminder robot:');
  const pastor = Object.keys(seedDocs()).find(k => k.startsWith('roles/') && seedDocs()[k].role === 'pastor').slice(6);
  for (const [who, email] of [['an Administrator', LINDA], ['a Pastor', pastor]]) {
    const pid = seedDocs()['roles/' + email].personId, office = { kind: 'office', audience: 'Office', title: '', body: 'Please call me', fromId: 'p14', fromName: 'Tim Jacobs', to: [], deliveredBy: ['p14'], readBy: ['p14'], createdAt: new Date().toISOString().slice(0, 16) };
    const db = timed(Object.assign(seedDocs(), { 'messages/earlier': office }));   // (a list that is empty is always asked for whole)
    d = await device(email, db);
    await d.leave(); await d.open();
    check(await d.how('messages') === 'since' && !(await has(d, 'messages', 'needed_robot')), who + ' who opened before: messages are asked for by their change time');
    await d.leave();
    await d.elsewhere((docs, copy, to, at) => { docs['messages/needed_robot'] = { kind: 'roster', roster: 'needed', turns: [Object.keys(docs).find(k => k.startsWith('assignments/') && docs['services/' + docs[k].serviceId] && docs['positions/' + docs[k].positionId]).slice(12)], fromId: 'robot', fromName: '', to: [to], title: '', audience: '', body: '', deliveredBy: [], readBy: [], createdAt: new Date().toISOString().slice(0, 16), _at: at(0) }; }, pid);
    await d.open();
    const got = await has(d, 'messages', 'needed_robot');
    check(await d.how('messages') === 'since' && !!got && got.fromId === 'robot' && !('_at' in got), '… and the robot’s message is there at the next opening, with only what changed asked for');
    await d.s.go('messages'); await d.page.waitForSelector('.msg');
    check(/A place is needed/.test(await d.page.textContent('main')) && /Nobody was free to take this place/.test(await d.page.textContent('main')), '… and shows in Messages');
    await finish(d.s);
  }

  console.log('Download only what changed – a shared sign-in:');
  const two = timed(seedDocs()), A = lindaId, B = 'p14';
  two['roles/' + LINDA] = Object.assign({}, two['roles/' + LINDA], { roles: ['admin', 'member'], also: [B], people: { [A]: { name: 'Linda', role: 'admin' }, [B]: { name: 'Tim', role: 'member' } } });
  d = await device(LINDA, two);
  {
    const as = async id => { await d.page.evaluate(x => Store.live.choose(x), id); await d.page.waitForSelector('.app'); await d.s.settle(); await d.page.waitForTimeout(200); };
    const keys = () => d.page.evaluate(k => Object.keys(localStorage).filter(x => x.indexOf(k) === 0).map(x => x.slice(k.length)).sort(), KEY + LINDA + ':');
    await as(A); await d.leave(); await d.open(); await d.leave();
    let from = (await d.asked()).length; await as(B);
    check(await d.how('people', from) !== 'since', 'the second person’s lists are their own: nothing is taken from what the device remembers of the first');
    check((await d.page.evaluate(() => Store.list('officeNotes').length + Store.list('consents').filter(c => c.personId !== 'p14').length)) === 0, '… and nothing of the first person’s lists is shown to them');
    await d.leave();
    check((await keys()).join() === [A + ':admin:', B + ':member:'].sort().join(), 'the device remembers the lists of both, apart');
    from = (await d.asked()).length; await as(A);
    check(await d.all('since', null, from), 'back to the first person: their lists are asked for with only what changed');
    from = (await d.asked()).length; await as(B);
    check(await d.all('since', ['teams', 'positions', 'services'], from), '… and so are the second person’s');
    // The first person's access changes: that memory is not reused, and goes; the other person's stays
    await d.leave(); await d.elsewhere((db, copy, x) => { db[x[0]].people[x[1]].role = 'rosters'; db[x[0]].roles = ['rosters', 'member']; db[x[0]].role = 'rosters'; db['people/' + x[1]].appRole = 'rosters'; }, ['roles/' + LINDA, A]);
    await d.open(); from = (await d.asked()).length; await as(A);
    check(await d.how('people', from) === 'whole', 'a changed role: the lists are downloaded in full');
    await d.leave();
    check((await keys()).join() === [A + ':rosters:', B + ':member:'].sort().join(), '… the memory for the old role is gone, the other person’s stays');
    // Someone else is chosen just as a change from another phone arrives, and their lists are a while coming: nothing is drawn from the
    // empty lists meanwhile (an error until 25 Dec 2026, which "no errors" below would show), and the page is theirs afterwards
    await d.page.evaluate(() => { const F = window.__fake, k = Object.keys(F.docs).find(x => x.startsWith('services/')); F.docs[k].name += ' *'; F.redeliver(); F.hold = /^(leave|people|services)/; });
    await d.page.evaluate(x => { Store.live.choose(x); }, B); await d.page.waitForTimeout(600);
    check(await d.page.evaluate(() => !Store.leave()), 'the next person’s lists are still on their way');
    await d.page.evaluate(() => window.__fake.release()); await d.page.waitForSelector('.app'); await d.s.settle();
    await d.page.evaluate(() => Store.live.signOut()); await d.page.waitForSelector('.signin-card h1');
    await d.page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
    check((await d.page.evaluate(() => Object.keys(localStorage).filter(k => k.indexOf('church_hub_sync:') === 0).length)) === 0, 'signing out removes what the device remembers, for everyone on the sign-in');
    await finish(d.s);
  }

  /* ---------- deletion notes are read once (step reads-gone-notes) ----------
   * 500 records were deleted in the last hour (the public ones, services, first); most lists have not been touched since before that. */
  const withNotes = (docs, many) => { for (let i = 0; i < many; i++) { const c = i < many * 0.75 ? ['assignments', 'skills', 'details'][i % 3] : 'services', place = { services: 'gone', details: 'goneOffice' }[c] || 'goneStaff'; docs[place + '/' + c + '~made' + i] = { c, id: 'made' + i, _at: { seconds: Date.now() / 1000 - 100 - 3400 * i / many } }; } return docs; };
  const roleOf = r => Object.keys(seedDocs()).find(k => k.startsWith('roles/') && seedDocs()[k].role === r).slice(6);
  /** Delete one record of this list in the database only, with its note; this device's copy still has it. */
  const dropOne = async (d, list, place) => {
    const k = await d.page.evaluate(l => Object.keys(JSON.parse(sessionStorage.getItem('__db'))).filter(x => x.startsWith(l + '/') && x.split('/').length === 2).pop(), list);
    await d.elsewhere((db, copy, x, at) => { delete db[x[0]]; const b = x[0].split('/'); db[x[1] + '/' + b[0] + '~' + b[1]] = { c: b[0], id: b[1], _at: at(0) }; }, [k, place]);
    return k.split('/')[1];
  };
  const QUIET = ['skills', 'goneStaff'], BUSY = ['assignments', 'goneStaff'], PUBLIC = ['services', 'gone'], OFFICE = ['details', 'goneOffice'];
  /** Meanwhile somebody works on the roster: a list that keeps changing. */
  const busy = d => d.elsewhere((db, copy, x, at) => { db[Object.keys(db).find(k => k.startsWith('assignments/'))]._at = at(0); });
  const marks = async (d, who) => { const r = await d.remembered(who); return Object.fromEntries(Object.keys(r).map(l => [l, r[l].gone])); };

  console.log('Download only what changed – deletion notes are read once:');
  for (const [who, email, office] of [['an Administrator', LINDA, true], ['a Pastor', roleOf('pastor'), true], ['a Roster coordinator', roleOf('rosters'), false]]) {   // office: may they read the notes of the office's own lists?
    const seeded = withNotes(timed(seedDocs()), 500);
    // Each place this person may read: its newest note (one read), and the notes of the minute before it, where listening begins – never the
    // hundreds before that, and nothing at all of a place they may not read. Counted from the notes themselves, not a round number
    const minute = ['gone', 'goneStaff', 'goneOffice'].map((p, i) => { if (i === 2 && !office) return 0; const t = Object.keys(seeded).filter(k => k.startsWith(p + '/')).map(k => seeded[k]._at.seconds), top = Math.max(...t); return t.filter(x => x > top - 60).length; });
    d = await device(email, seeded);
    const first = await d.page.evaluate(() => { const by = Store.stats().reads.by; return [by.gone || 0, by.goneStaff || 0, by.goneOffice || 0]; });
    check(first.every((n, i) => minute[i] ? n >= 1 && n <= 1 + minute[i] : n === 0) && minute[0] + minute[1] < 20, who + ', the first opening: whole lists, which need no older deletion notes (' + first.join(', ') + ' read; the last minute holds ' + minute.join(', ') + ')');
    // Somebody deletes a record of each place before the next opening: the first opening can't have known, and the next must find them
    await d.leave(); const soon = []; for (const [list, place] of [QUIET, PUBLIC].concat(office ? [OFFICE] : [])) soon.push([list, await dropOne(d, list, place)]);
    await d.open(); const still = []; for (const [list, id] of soon) if (list !== 'details' && await has(d, list, id)) still.push(list);
    check(await d.how('skills') === 'since' && await d.notes() <= minute[0] + minute[1] + minute[2] + soon.length, '… and the next opening doesn’t ask for them either (' + await d.notes() + ' notes: the last minute’s of each place, and ' + soon.length + ' new ones)');
    check(!still.length && await d.notes() >= soon.length, '… but it does ask for what was deleted since the first opening, and those records are gone' + (still.length ? ' – not: ' + still : ''));
    await d.leave(); await d.open();
    check(await d.how('skills') === 'since' && await d.notes() <= 12, '… and the opening after that does not ask for them again (' + await d.notes() + ' notes: the last minute’s, to be sure)');
    const gone = []; await d.leave(); await busy(d);
    for (const [list, place] of [QUIET, BUSY, PUBLIC].concat(office ? [OFFICE] : [])) gone.push([list, await dropOne(d, list, place)]);
    await d.open();
    const there = []; for (const [list, id] of gone) if (await d.how(list) !== 'since' || await has(d, list, id)) there.push(list);
    check(!there.length && await d.notes() <= 20, '… records deleted elsewhere since then are gone at the next opening, of a list nobody touches and of one that keeps changing' + (there.length ? ' – not: ' + there : ''));
    await d.leave(Object.assign({}, ...gone.map(([l, id]) => ({ [l + '/' + id]: seedDocs()[l + '/' + id] ? timed({ [l + '/' + id]: seedDocs()[l + '/' + id] })[l + '/' + id] : undefined })))); await d.open();
    const back = []; for (const [list, id] of gone) if (await has(d, list, id)) back.push(list);
    check(!back.length, '… and stay away at the one after, though the device’s copy still holds them' + (back.length ? ' – not: ' + back : ''));
    await finish(d.s);
  }

  console.log('Download only what changed – what may not move the mark:');
  d = await device(LINDA, withNotes(timed(seedDocs()), 500));
  await d.leave(); await d.open(); await d.leave(); await d.open();
  for (const [mode, only, what] of [['refused', '', 'an opening refused for the day’s allowance'], ['copy, then refused', '', 'one refused after the copy had answered'], ['copy only', '', 'one that never reached the database'], ['copy only', '^gone', 'one where only the device’s copy said what was deleted'], ['refused', '^goneOffice', 'one refused half-way, for one place']]) {
    await d.leave(); await busy(d); await d.open();   // the last thing this device saw is newer than its marks, so a wrong answer would move them
    await d.leave(); const before = await marks(d, LINDA), newest = (await d.remembered(LINDA)).assignments.at; await busy(d);
    if (!(newest > Math.max(...Object.values(before)))) check(false, 'the test is set up so that the marks could move');
    const q = await dropOne(d, ...QUIET), b = await dropOne(d, ...BUSY), o = await dropOne(d, ...OFFICE);
    await d.open({ mode, only }); const asked = await d.asked(); await d.leave(); const after = await marks(d, LINDA);
    if (!/goneOffice/.test(only)) { const moved = Object.keys(before).filter(l => after[l] !== before[l]), whole = []; for (const l of moved) if (asked.some(x => x.list === l && !x.since && !x.part)) whole.push(l);   // (an empty list is always asked for whole, and needs no notes)
      check(moved.length === whole.length && !whole.includes('skills'), what + ': up to when deletions are known stays as it was, for every list opened from the copy' + (moved.length > whole.length ? ' – not: ' + moved : '')); }
    // (what the device's copy holds: as it was before that opening, so the deleted records too)
    d.quiet(); await d.open();
    check(!(await has(d, 'skills', q)) && !(await has(d, 'assignments', b)) && !(await has(d, 'details', o)), '… after ' + what + ', records deleted meanwhile are gone at the next opening');
  }
  // One list didn't get its own answer: its place is asked from its own, older mark; the other places are not held back
  await d.leave(); await busy(d); await d.open({ mode: 'copy only', only: '^skills$' }); await d.leave(); await busy(d); await d.open({ mode: 'copy only', only: '^skills$' }); await d.leave();
  { const m = await marks(d, LINDA); check(m.skills < m.families && m.families === m.positions, 'one list answered only from the copy: its own mark stays behind, the others’ move on');
    const id = await dropOne(d, ...QUIET); await d.open(); const from = await d.page.evaluate(() => Object.fromEntries(window.__notes.map(n => [n.place, n.from])));
    check(Math.abs(from.goneStaff - (m.skills - 60000)) < 5 && Math.abs(from.gone - (m.positions - 60000)) < 5 && !(await has(d, 'skills', id)), '… so its place is asked from there, the other places from their own, and a record deleted meanwhile is gone'); }
  // A list this device had not opened for a while (its memory is older than the others')
  await d.leave(); { const id = await dropOne(d, ...PUBLIC);
    await d.open(); await d.leave();   // everyone knows now; then the memory of services as it was long before, with the copy still holding the record
    await d.page.evaluate(([k, x]) => { const at = Object.keys(localStorage).find(y => y.indexOf(k) === 0), o = JSON.parse(localStorage.getItem(at)); o.services.gone = Date.now() - 2 * 3600e3; o.services.dead = {}; o.services.n++; localStorage.setItem(at, JSON.stringify(o));
      const c = JSON.parse(sessionStorage.getItem('__copy')); c['services/' + x] = { date: '2030-01-06', time: '09:00', _at: { seconds: Date.now() / 1000 - 3 * 3600 } }; sessionStorage.setItem('__copy', JSON.stringify(c)); }, [KEY + LINDA, id]);
    await d.open(); check(await d.how('services') === 'since' && !(await has(d, 'services', id)), 'a list whose memory is older than the others’: the notes it missed are asked for, and the deleted record is gone'); }
  // View as: nothing is remembered from it
  await d.leave(); { const before = await marks(d, LINDA); await d.open(); await d.page.evaluate(() => { window.dispatchEvent(new Event('pagehide')); }); const was = JSON.stringify(await d.remembered(LINDA));
    await d.page.evaluate(() => Store.preview('member')); await d.s.settle(); await d.page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('pagehide')); });
    check(Object.keys(before).length > 10 && JSON.stringify(await d.remembered(LINDA)) === was, '“View as” leaves the device’s memory as it was');
    await d.page.evaluate(() => Store.preview('admin')); await d.s.settle(); }
  // The places are answered one after another. A public record is deleted after the public place has answered, and the staff's place, asked
  // after that, brings a note 90 seconds newer (the question took that long to arrive): the public lists' mark may not move on to it
  await d.leave(); await busy(d);
  { const k = await d.page.evaluate(() => Object.keys(JSON.parse(sessionStorage.getItem('__db'))).filter(x => x.startsWith('services/')).pop()), was = await d.page.evaluate(x => JSON.parse(sessionStorage.getItem('__db'))[x], k);
    await d.page.evaluate(x => sessionStorage.setItem('__between', JSON.stringify({ drop: x, place: 'gone', later: ['goneStaff/skills~later', 90] })), k);
    await d.open(); await d.leave({ [k]: was }); const m = await marks(d, LINDA);
    check(m.services < m.skills && m.services === m.positions, 'a place answered later than another: its newer note moves only its own lists’ marks');
    await d.open(); check(await d.how('services') === 'since' && !(await has(d, 'services', k.slice(9))), '… so a record deleted between the two answers is asked for, and gone, at the next opening'); }
  await finish(d.s);

  console.log('Download only what changed – deletion notes after 13 and 15 days, and an older memory:');
  d = await device(LINDA, withNotes(timed(seedDocs()), 500));
  await d.leave(); await d.open(); await d.leave();
  { const q = await dropOne(d, ...QUIET), b = await dropOne(d, ...BUSY); await d.open({ skew: 13 * DAY });
    check(await d.all('since') && await d.notes() <= 20 && !(await has(d, 'skills', q)) && !(await has(d, 'assignments', b)), 'after 13 days: only what changed, and what was deleted meanwhile is gone'); }
  await d.leave(); { const q = await dropOne(d, ...QUIET), b = await dropOne(d, ...BUSY); await d.open({ skew: 15 * DAY });
    check(await d.all('whole') && await d.notes() === 0 && !(await has(d, 'skills', q)) && !(await has(d, 'assignments', b)), 'after 15 days: whole lists, no notes needed, and what was deleted meanwhile is gone');
    await d.leave(); await d.open({ skew: 15 * DAY }); check(await d.all('since') && await d.notes() <= 20, '… and the opening after a whole download does not go back to the old notes (' + await d.notes() + ')'); }
  for (const [old, what] of [['662', 'of 23 December'], ['1', 'before that']]) {
    await d.leave(); const q = await dropOne(d, ...QUIET), b = await dropOne(d, ...BUSY); await d.page.evaluate(x => sessionStorage.setItem('__old', x), old); await d.open({ skew: 15 * DAY });
    check(await d.all('since') && !(await has(d, 'skills', q)) && !(await has(d, 'assignments', b)), 'a memory left by the version ' + what + ' is used safely: what was deleted meanwhile is gone');
    if (old === '662') check(await d.notes() > 500, '… it asks once more for every note since the quietest list changed (' + await d.notes() + ')');
    await d.leave(); await d.open({ skew: 15 * DAY }); check(await d.notes() <= 20, '… and from then on the old notes are not asked for again (' + await d.notes() + ')');
  }
  await finish(d.s);

  console.log('Download only what changed – a record deleted on this device:');
  d = await device(LINDA, timed(seedDocs()));
  await d.leave(); await d.open();
  {
    /** Another change reaches this list from elsewhere (and so the lists are drawn again). */
    const change = async list => { await d.page.evaluate(l => { const F = window.__fake, k = Object.keys(F.docs).find(x => x.startsWith(l + '/') && x.split('/').length === 2); F.docs[k] = Object.assign({}, F.docs[k], { _at: { seconds: Date.now() / 1000 } }); F.redeliver(); }, list); await d.s.settle(); await d.page.waitForTimeout(350); };
    const last = list => d.page.evaluate(l => Object.keys(window.__fake.docs).filter(x => x.startsWith(l + '/') && x.split('/').length === 2).pop().split('/')[1], list);
    for (const list of ['skills', 'families', 'services', 'groups']) {
      const id = await last(list), n = await d.page.evaluate(l => Store.list(l).length, list);
      await d.page.evaluate(([l, i]) => Store.remove(l, i), [list, id]); await d.s.settle(); await change(list); await change('people');
      check(await d.how(list) === 'since' && !(await has(d, list, id)) && (await d.page.evaluate(l => Store.list(l).length, list)) === n - 1, 'deleted here, then another change to that list arrives: it stays away (' + list + ')');
    }
    // Undo: saved again under the same id
    const id = await last('skills'), rec = await has(d, 'skills', id);
    await d.page.evaluate(i => Store.remove('skills', i), id); await d.s.settle();
    await d.page.evaluate(r => Store.put('skills', r), rec); await d.s.settle(); await change('skills');
    check(!!(await has(d, 'skills', id)), 'deleted here and put back (Undo): it is there');
    // A deletion the database refuses: shown again
    const kept = (await d.page.evaluate(() => Object.keys(window.__fake.docs).filter(x => x.startsWith('skills/')).slice(-2)[0])).split('/')[1];
    await d.page.evaluate(i => { window.__fake.failWrite = /^skills\//; Store.remove('skills', i); }, kept); await d.s.settle(); await d.page.waitForTimeout(350); await d.page.evaluate(() => { window.__fake.failWrite = null; });
    check(!!(await has(d, 'skills', kept)), 'a deletion that didn’t go through: the record is on the screen again');
    for (let i = d.s.errs.length - 1; i >= 0; i--) if (/delete this/.test(d.s.errs[i])) d.s.errs.splice(i, 1);
    await d.leave(); await d.open();
    const db = await d.s.docsNow(), same = await d.page.evaluate(() => ['skills', 'families', 'services'].map(l => Store.list(l).length).join());
    check(await d.all('since', ['skills', 'families', 'services', 'groups']) && !!(await has(d, 'skills', id)) && !!(await has(d, 'skills', kept)) && same === ['skills', 'families', 'services'].map(l => Object.keys(db).filter(k => k.startsWith(l + '/')).length).join(), '… and the next opening, with only what changed, shows exactly what the database holds');
  }
  await finish(d.s);

  console.log('Download only what changed – deletion notes on a shared sign-in:');
  const both = withNotes(timed(seedDocs()), 500);
  both['roles/' + LINDA] = Object.assign({}, both['roles/' + LINDA], { roles: ['admin', 'member'], also: [B], people: { [A]: { name: 'Linda', role: 'admin' }, [B]: { name: 'Tim', role: 'member' } } });
  d = await device(LINDA, both);
  {
    const as = async id => { await d.page.evaluate(x => Store.live.choose(x), id); await d.page.waitForSelector('.app'); await d.s.settle(); await d.page.waitForTimeout(200); };
    await as(A); await as(B); await as(A); await d.leave();
    const id = await dropOne(d, ...PUBLIC);
    await d.open({}); await as(A); check(!(await has(d, 'services', id)), 'a record deleted elsewhere is gone for the first person');
    await d.leave({ ['services/' + id]: Object.assign({}, seedDocs()['services/' + id], { _at: { seconds: Date.now() / 1000 - 2 * HOUR } }) }); await d.open({});
    const from = (await d.asked()).length; await as(B);
    check(await d.how('services', from) === 'since' && !(await has(d, 'services', id)), '… and for the second, whose own mark is older: what the first person’s device knows is not taken as theirs');
    await finish(d.s);
  }

  /* ---------- pages left open (step reads-open-pages) ----------
   * A page that opened with a full download goes on with "only what changed", so a computer that sleeps and wakes is not charged for every
   * list again; and what somebody else deletes leaves an open page at once. */
  const KIDS = roleOf('kids'), PLACES = ['gone', 'goneStaff', 'goneOffice'];
  /** Somebody else deletes the oldest record of this list, now, with its note. Resolves its id, and the record as it was. */
  const dropNow = (d, list, place, later) => d.now((db, x, at) => {
    const k = Object.keys(db).filter(y => y.startsWith(x[0] + '/') && y.split('/').length === 2).sort((a, b) => db[a]._at.seconds - db[b]._at.seconds)[0], was = db[k], id = k.split('/')[1];
    delete db[k]; db[x[1] + '/' + x[0] + '~' + id] = { c: x[0], id, _at: at(0) }; return { id, k, was };
  }, [list, place], later);
  const count = (d, list) => d.page.evaluate(l => Store.list(l).length, list);

  console.log('Download only what changed – a page that opened with a full download:');
  for (const [who, email, places] of [['an Administrator', LINDA, 3], ['a Pastor', roleOf('pastor'), 3], ['a Roster coordinator', roleOf('rosters'), 2], ['Children’s ministry', KIDS, 2], ['a member', 'tim.jacobs@example.com', 1]]) {
    d = await device(email, timed(seedDocs())); await d.leave(); await d.open({ fresh: 1 });
    const l = await d.listening(), docs = await d.s.docsNow(), full = n => Object.keys(docs).some(k => k.startsWith(n + '/') && k.split('/').length === 2);
    const asked = await d.asked(), whole = [...new Set(asked.filter(x => LISTS.includes(x.list) && !x.since && !x.part).map(x => x.list))].filter(full)
      .filter(n => places > 1 || n !== 'assignments');   // everyone's scheduled positions, for a member, are asked for in another way (extras in js/store.js): not part of this
    const still = whole.filter(n => l.some(x => x.list === n && !x.since && !x.part)), since = whole.filter(n => l.filter(x => x.list === n && x.since && !x.part).length === 1);
    check(whole.length >= (places === 1 ? 5 : 8) && (places > 1 || ['directory', 'names'].every(n => whole.includes(n))) && !still.length && since.length === whole.length, who + ': ' + whole.length + ' lists were downloaded whole; now each is listened to only for what changes' + (still.length ? ' – not: ' + still : ''));
    check(PLACES.map(p => l.filter(x => x.list === p && x.since).length).join() === [1, places > 1 ? 1 : 0, places > 2 ? 1 : 0].join(), '… and what is deleted is listened to, in each place this person may read (' + places + ') and no other');
    const wrong = await d.page.evaluate(([w, db]) => w.filter(n => n !== 'messages' && n !== 'groups' && Store.list(n).length < Object.keys(db).filter(k => k.startsWith(n + '/') && k.split('/').length === 2).length), [whole.filter(n => ['people', 'families', 'skills', 'services', 'teams', 'positions'].includes(n)), docs]);
    check(!wrong.length, '… with every record still there' + (wrong.length ? ' – not: ' + wrong : ''));
    await finish(d.s);
  }

  console.log('Download only what changed – what others do while the page is open:');
  for (const [how, o] of [['full', { fresh: 1 }], ['with only what changed', {}]]) {
    d = await device(LINDA, timed(seedDocs())); await d.leave(); await d.open(o);
    check(await d.how('skills') === (o.fresh ? 'whole' : 'since') && !(await d.listening()).some(x => x.list === 'skills' && !x.since), 'a page that opened ' + how + ':');
    const dropped = [];
    for (const [list, place] of [QUIET, PUBLIC, OFFICE]) {
      const held = () => d.page.evaluate(l => Store.stats().reads.lists[l], list), n = await held(), x = await dropNow(d, list, place); dropped.push([list, x]);   // (details are not a list of their own on the screens)
      check(!(list !== 'details' && await has(d, list, x.id)) && await held() === n - 1, '… a record somebody else deletes leaves the list at once (' + list + ', told in ' + place + ')'); }
    await d.now((db, x, at) => { db['people/p15'] = Object.assign({}, db['people/p15'], { lastName: 'Just-now', _at: at(0) }); const k = Object.keys(db).find(y => y.startsWith('skills/')); db['skills/new1'] = Object.assign({}, db[k], { _at: at(0) }); });
    check((await has(d, 'people', 'p15')).lastName === 'Just-now' && !!(await has(d, 'skills', 'new1')), '… a record changed, and one added, by somebody else arrive');
    // Put back (Undo on the other device): the same id, saved again after its note
    const [, sk] = dropped[0]; await d.now((db, x, at) => { db[x.k] = Object.assign({}, x.was, { _at: at(-1) }); }, sk);
    check(!!(await has(d, 'skills', sk.id)), '… and one that is put back is there again');
    await d.now((db, x, at) => { db['families/' + Object.keys(db).find(y => y.startsWith('families/')).slice(9)]._at = at(-2); });
    check(!!(await has(d, 'skills', sk.id)) && !(await has(d, 'services', dropped[1][1].id)), '… whatever changes next');
    // The next opening: nothing comes back from the device's copy, and no old note is asked for again
    await d.leave({ [dropped[1][1].k]: dropped[1][1].was, [dropped[2][1].k]: dropped[2][1].was }); const m = await marks(d, LINDA), notesAt = await d.page.evaluate(() => { const db = JSON.parse(sessionStorage.getItem('__db')); return Object.fromEntries(['gone', 'goneStaff', 'goneOffice'].map(p => [p, Math.max(...Object.keys(db).filter(k => k.startsWith(p + '/')).map(k => db[k]._at.seconds * 1000))])); });
    check(Math.abs(m.services - notesAt.gone) < 2 && Math.abs(m.skills - notesAt.goneStaff) < 2 && Math.abs(m.details - notesAt.goneOffice) < 2, '… up to when deletions are known has moved on to the newest note of each list’s own place');
    await d.open(); check(await d.all('since') && !(await has(d, 'services', dropped[1][1].id)) && !!(await has(d, 'skills', sk.id)), '… and at the next opening the deleted ones stay away');
    await finish(d.s);
  }

  console.log('Download only what changed – while the page goes over from the whole lists:');
  // (Johan stopped praying and still has a published place: the office's app says so, Store.unmatched – but only while it is sure that skills,
  // services and scheduled positions stand as the database has them: rosterSure. So that line may never go away)
  const stopped = Object.assign(seedDocs(), { 'rosterConfig/main': { draftsOn: true }, 'rosterPeriods/2031-01': { state: 'published', teams: {} }, 'services/jA': { date: '2031-01-05', time: '10:00', slot: '10:00', name: 'Morning service' },
    'assignments/a4': { personId: 'p23', positionId: 'prayer', serviceId: 'jA', status: 'pending', source: 'auto', state: 'published', periodId: '2031-01', teamId: 'word', createdAt: '2026-12-01 09:00', updatedAt: '2026-12-01 09:00' } });
  delete stopped['skills/kp23prayer'];
  d = await device(LINDA, timed(stopped)); await d.leave(); await d.open({ fresh: 1, late: 1 });
  {
    const both = async () => { const l = await d.listening(); return ['skills', 'services', 'assignments', 'people'].every(n => l.some(x => x.list === n && !x.since)); };
    await d.page.waitForFunction(() => Store.unmatched().some(x => x.personId === 'p23'));
    await d.page.evaluate(() => { const o = window.__saw = { unsure: 0, looks: 0, least: 1e9 }, look = () => { o.looks++; if (!Store.unmatched().some(x => x.personId === 'p23')) o.unsure++; o.least = Math.min(o.least, Store.list('skills').length, Store.list('people').length ? 1e9 : 0); }; Store.onChange(look); setInterval(look, 1); });
    check(await both(), 'the new question has only the device’s copy so far: the whole lists are still listened to');
    // In that moment somebody changes a record and deletes another; the whole lists never say so
    const gone = await dropNow(d, 'skills', 'goneStaff', true); await d.now((db, x, at) => { db['people/p16'] = Object.assign({}, db['people/p16'], { lastName: 'In-between', _at: at(0) }); }, null, true);
    const n = await count(d, 'skills'); await d.page.evaluate(() => window.__answer()); await d.s.settle(); await d.page.waitForTimeout(300);
    check(!(await both()) && !(await d.listening()).some(x => BIG.includes(x.list) && !x.since && !x.part), '… once the database has answered it, they are let go');
    check((await has(d, 'people', 'p16')).lastName === 'In-between', '… a record changed in between is there');
    await d.page.evaluate(() => window.__fake.redeliver()); await d.s.settle(); await d.page.waitForTimeout(300);
    check(!(await has(d, 'skills', gone.id)) && (await count(d, 'skills')) === n - 1, '… and one deleted in between is gone');
    const saw = await d.page.evaluate(() => window.__saw);
    check(saw.looks > 20 && saw.unsure === 0 && saw.least >= n - 1, '… and all the while the church office’s app was sure of its lists, and no list was ever empty or short (' + saw.looks + ' looks)');
  }
  await finish(d.s);
  // Nothing changed in between: the screens are not drawn again for it. And an error on the new question leaves the whole list as it is
  d = await device(LINDA, timed(seedDocs())); await d.leave(); await d.open({ fresh: 1, late: 1 });
  {
    await d.page.waitForFunction(() => { const n = Store.stats().rebuilds, o = window.__still = window.__still || {}; if (o.n !== n) { o.n = n; o.at = Date.now(); } return Date.now() - o.at > 2500; });   // what the app tidies by itself after opening is done
    const drawn = () => d.page.evaluate(() => Store.stats().rebuilds), n = await drawn(), people = (await d.asked()).filter(x => x.list === 'families').length;
    await d.page.evaluate(() => window.__answer('families')); await d.page.waitForTimeout(400); const l = await d.listening();
    check(await drawn() === n && !l.some(x => x.list === 'people' && !x.since), 'nothing changed meanwhile: the page goes over without drawing anything again');
    check(l.some(x => x.list === 'families' && !x.since) && (await d.asked()).filter(x => x.list === 'families').length === people, '… and a list whose new question fails stays whole, without being downloaded again');
  }
  await finish(d.s);

  // The same moment, the other way round (the Architect's read): the place's listener tells of a deletion while the whole list is still the one
  // listened to – which here never says so itself – and a record is deleted and put back. Then the database answers the new questions
  d = await device(LINDA, timed(seedDocs())); await d.leave(); await d.open({ fresh: 1, late: 1 });
  {
    const gone = await dropNow(d, 'skills', 'goneStaff', true);
    const back = await d.now((db, x, at) => { const k = Object.keys(db).filter(y => y.startsWith('assignments/')).sort((a, b) => db[a]._at.seconds - db[b]._at.seconds)[0], id = k.slice(12);
      db['goneStaff/assignments~' + id] = { c: 'assignments', id, _at: at(2) }; db[k] = Object.assign({}, db[k], { _at: at(0) }); return id; }, null, true);
    await d.page.evaluate(() => { const F = window.__fake; F.hold = /^(?!gone)/; F.redeliver(); F.hold = null; }); await d.page.waitForTimeout(100);   // only the places' listeners hear of it
    check(!!(await has(d, 'skills', gone.id)) && (await d.listening()).some(x => x.list === 'skills' && !x.since), 'a deletion heard of while the whole list is still listened to is left to the whole list');
    await d.page.evaluate(() => window.__answer()); await d.s.settle(); await d.page.waitForTimeout(300);
    check(!(await d.listening()).some(x => x.list === 'skills' && !x.since) && !(await has(d, 'skills', gone.id)), '… and is taken out as the page goes over, though nothing tells of it again');
    check(!!(await has(d, 'assignments', back)), '… and a record deleted and put back in that moment is there');
  }
  await finish(d.s);
  // The office's three lists answer from the device's copy first (a slow connection): not sure, and no change-over, until the database itself answers
  d = await device(LINDA, timed(stopped)); await d.leave(); await d.page.evaluate(() => sessionStorage.setItem('__slow', '^(skills|services|assignments)$')); await d.open({ fresh: 1 }); await d.page.waitForTimeout(500);
  {
    const whole = async () => (await d.listening()).filter(x => ['skills', 'services', 'assignments'].includes(x.list) && !x.since && !x.part).length, sure = () => d.page.evaluate(() => Store.unmatched().some(x => x.personId === 'p23'));
    check(!(await sure()) && await whole() === 3 && !(await d.listening()).some(x => x.list === 'people' && !x.since), 'lists answered only from the device’s copy: the church office’s app is not sure, and they stay whole (the others go over)');
    await d.page.evaluate(() => { sessionStorage.removeItem('__slow'); window.__fake.confirm(); }); await d.page.waitForTimeout(500);
    check(await sure() && await whole() === 0, '… the database answers: sure, and now they go over');
    await d.page.evaluate(() => { window.__fake.fromCache = /^skills$/; window.__fake.redeliver(); }); await d.page.waitForTimeout(200);
    check(!(await sure()), '… and after the change-over an answer from the copy alone is still not taken as sure');
    await d.page.evaluate(() => window.__fake.confirm()); await d.page.waitForTimeout(300);
    check(await sure(), '… until the database confirms it');
  }
  await finish(d.s);

  // What may not go over: "View as", a shared or public computer, a list with records without a change time, a place that doesn't answer
  console.log('Download only what changed – pages that stay with the whole lists:');
  d = await device(LINDA, timed(seedDocs())); await d.leave(); await d.open();
  await d.page.evaluate(() => Store.preview('rosters')); await d.s.settle(); await d.page.waitForTimeout(300);
  { const l = await d.listening(); check(l.some(x => x.list === 'skills' && !x.since) && !l.some(x => x.since), '“View as”: whole lists, and no deletion notes listened to'); }
  await d.page.evaluate(() => Store.preview('admin')); await d.s.settle(); await finish(d.s);
  { const docs = timed(seedDocs()), k = Object.keys(docs).find(x => x.startsWith('skills/')), at = docs[k]._at; delete docs[k]._at;
    d = await device(LINDA, docs); await d.leave(); await d.open({ fresh: 1 });
    check((await d.listening()).some(x => x.list === 'skills' && !x.since) && !(await d.listening()).some(x => x.list === 'people' && !x.since), 'a list with one record that has no change time stays whole, the others not');
    await d.now((db, x) => { db[x[0]]._at = x[1]; }, [k, at]);
    check(!(await d.listening()).some(x => x.list === 'skills' && !x.since), '… until that record has one, too'); await finish(d.s); }
  d = await device(LINDA, timed(seedDocs())); await d.leave(); await d.open({ fresh: 1, mode: 'refused', only: '^goneOffice$' });
  { const l = await d.listening(); check(l.some(x => x.list === 'details' && !x.since) && l.some(x => x.list === 'officeNotes' && !x.since) && !l.some(x => x.list === 'skills' && !x.since), 'a place that doesn’t answer: its lists stay whole, where Firebase itself says what is deleted; the others go over'); }
  d.quiet(); await finish(d.s);
  // …and such a first opening knows nothing of that place's older deletions, so the next opening asks for all of its notes, once: what every first
  // opening had to do for the staff's and the office's places before reads-open-pages. Nothing the device was never told of is skipped
  d = await device(LINDA, withNotes(timed(seedDocs()), 500)); await d.leave(); await d.open({ fresh: 1, mode: 'refused', only: '^goneOffice$' }); d.quiet(); await d.leave(); await d.open();
  { const by = await d.page.evaluate(() => Object.fromEntries(['goneStaff', 'goneOffice'].map(p => [p, window.__notes.filter(x => x.place === p).reduce((t, x) => t + x.n, 0)])));
    check(await d.how('details') === 'since' && by.goneOffice > 100 && by.goneStaff <= 12, 'a first opening that could not read a place’s newest note: the next asks once for the notes of that place it could not know of (' + by.goneOffice + '), and not for the others’ (' + by.goneStaff + ')');
    await d.leave(); await d.open();
    check(await d.how('details') === 'since' && await d.notes() <= 20, '… and the opening after that does not ask for them again (' + await d.notes() + ' notes)'); }
  d.quiet(); await finish(d.s);
  d = await device(LINDA, timed(seedDocs())); await d.leave(); await d.page.evaluate(() => localStorage.setItem('church_hub_shared_computer', '1')); await d.open({ fresh: 1 });
  { const l = await d.listening(); check(l.some(x => x.list === 'skills' && !x.since) && l.some(x => x.list === 'people' && !x.since) && !l.some(x => x.since), 'a shared or public computer: whole lists, and no deletion notes listened to'); }
  await finish(d.s);

  // This device's own save of an older record is refused: Firestore takes the change back, and the record leaves the question
  console.log('Download only what changed – a save that is refused:');
  d = await device(LINDA, timed(seedDocs())); await d.leave(); await d.open({ fresh: 1 });
  {
    const k = await d.now((db, x, at) => { const y = Object.keys(db).filter(z => z.startsWith('skills/')).sort((a, b) => db[a]._at.seconds - db[b]._at.seconds)[0]; window.__was = db[y]; db[y] = Object.assign({}, db[y], { frequency: 'quarterly', _at: at(0) }); window.__fake.unsent = y; return y; }), id = k.slice(7);
    check((await has(d, 'skills', id)).frequency === 'quarterly', 'a change saved here shows at once');
    await d.now((db, y) => { db[y] = window.__was; window.__fake.unsent = ''; }, k);
    const was = await d.page.evaluate(() => window.__was.frequency), r1 = await has(d, 'skills', id);
    check(!!r1 && r1.frequency === was, '… and when the database refuses it, the record is as it was – not gone');
    await finish(d.s);
  }

  // The church office's own work goes on after the change-over (Store.clearDrafts, openDue)
  console.log('Download only what changed – the church office’s app, after the lists have gone over:');
  {
    // (the next roster is due on the 28th with its reminder 28 days before: that date has always come)
    const RC = require('../../js/roster.js'), docs = seedDocs(), ym = RC.churchDay(Date.now()).slice(0, 7), nextYm = +ym.slice(5) === 12 ? (+ym.slice(0, 4) + 1) + '-01' : ym.slice(0, 5) + ('0' + (+ym.slice(5) + 1)).slice(-2);
    Object.keys(docs).filter(k => k.startsWith('assignments/') && ((docs['services/' + docs[k].serviceId] || {}).date || '9') >= nextYm).forEach(k => delete docs[k]);
    Object.keys(docs).filter(k => k.startsWith('assignments/')).forEach(k => { docs[k].state = 'published'; });
    Object.assign(docs, { 'rosterConfig/main': { draftsOn: true, dueDay: 28, promptDays: 28 }, 'rosterPeriods/2031-01': { state: 'draft', teams: {} }, 'services/jA': { date: '2031-01-05', time: '10:00', slot: '10:00', name: 'Morning service' },
      'assignments/a1': { personId: 'p23', positionId: 'prayer', serviceId: 'jA', status: 'pending', source: 'auto', state: 'draft', periodId: '2031-01', teamId: 'word', createdAt: '2026-12-01 09:00', updatedAt: '2026-12-01 09:00' } });
    d = await device(roleOf('rosters'), timed(docs)); await d.leave(); await d.open({ fresh: 1 }); await d.page.waitForTimeout(1500); await d.s.settle();
    check(!(await d.listening()).some(x => ['skills', 'services', 'assignments'].includes(x.list) && !x.since && !x.part) && !!(await d.s.docsNow())['assignments/a1'], 'the lists have gone over; the draft place still matches, and stays');
    await d.now((db, x, at) => { const k = Object.keys(db).find(y => y.startsWith('skills/') && db[y].personId === 'p23' && db[y].positionId === 'prayer'); delete db[k]; db['goneStaff/' + k.replace('/', '~')] = { c: 'skills', id: k.slice(7), _at: at(0) }; });
    // (called as js/mod-rosters.js does, a moment after anything changes)
    const did = await d.page.evaluate(async () => [await Store.clearDrafts(), (await Store.openDue()).length]); await d.s.settle(); const db = await d.s.docsNow();
    check(did[0] === 1 && !db['assignments/a1'] && !!db['goneStaff/assignments~a1'], 'someone stops serving on another phone: this page, still open, clears their draft place');
    check(did[1] === 1 && (db['rosterPeriods/' + nextYm] || {}).state === 'draft', '… and the next roster has opened by itself on its reminder date');
    await finish(d.s);
  }

  // Rostering step 13f: the office's lines and a new leader's message on a page that is already open. The record of a stop and the note that the
  // serving record went come on two different listeners
  console.log('Download only what changed – someone stops, is taken off, or is made a leader while the page is open:');
  {
    const seed = seedDocs(); Object.keys(seed).filter(k => /^(assignments|skills)\//.test(k) && seed[k].personId === 'p23').forEach(k => delete seed[k]);
    Object.assign(seed, { 'rosterConfig/main': { draftsOn: true }, 'rosterPeriods/2031-01': { state: 'published', teams: {} }, 'services/jA': { date: '2031-01-05', time: '10:00', slot: '10:00', name: 'Morning service' },
      'skills/kx': { personId: 'p23', positionId: 'prayer', frequency: 'monthly', times: [], createdAt: '2026-01-01 09:00' },
      'assignments/f2': { serviceId: 'jA', positionId: 'prayer', personId: 'p23', status: 'pending', state: 'published', periodId: '2031-01', createdAt: '2026-01-01 09:00' } });
    const wentAway = (db, x, at) => { delete db['skills/kx']; db['goneStaff/skills~kx'] = { c: 'skills', id: 'kx', _at: at(0) }; };
    const leftRecord = (db, office) => { const t = new Date().toISOString().slice(0, 16).replace('T', ' '); db['serveOffers/stoppedz'] = Object.assign({ personId: 'p23', positionId: 'prayer', kind: 'stop', status: 'waiting', createdAt: t, updatedAt: t }, office ? { byOffice: true } : {}); };
    for (const [how, o] of [['full', { fresh: 1 }], ['with only what changed', {}]]) for (const [what, office, first] of [['they stopped', false, wentAway], ['the office took them off', true, wentAway], ['they stopped, and the record comes first', false, leftRecord], ['the office took them off, and the record comes first', true, leftRecord]]) {
      d = await device(LINDA, timed(JSON.parse(JSON.stringify(seed)))); await d.leave(); await d.open(o); await d.s.go('messages'); await d.still();
      const lines = () => d.page.evaluate(() => Store.unmatchedNotes().map(m => m.body).filter(x => x.startsWith('Johan')).join('|')), before = await lines();
      await d.now(first, office); await d.now(first === wentAway ? leftRecord : wentAway, office); await d.page.waitForTimeout(1500);   // …long enough for the office's own tidying up
      const line = await lines(), kept = !!(await d.s.docsNow())['serveOffers/stoppedz'];
      check(!before && kept && !line.includes('|') && line.includes(office ? 'was taken off Prayer' : 'stopped serving as Prayer') && line.includes('1 published place'), 'a page that opened ' + how + ', ' + what + ': one line, at once: ' + line);
      // (drawn once the news has stopped, so waited for – never drawn by the test)
      await d.page.waitForFunction(x => document.querySelector('main').textContent.includes(x), office ? 'was taken off Prayer' : 'stopped serving as Prayer', { timeout: 5000 }).catch(() => {});
      check((await d.s.text()).includes(office ? 'was taken off Prayer' : 'stopped serving as Prayer'), '… and Messages, open all the while, shows it');
      await finish(d.s);
    }
    d = await device('tim.jacobs@example.com', timed(seedDocs())); await d.leave(); await d.open({ fresh: 1 });
    const mine = () => d.page.evaluate(() => Store.list('messages').filter(m => m.about === 'newLeader').length), none = await mine();
    await d.now((db, x, at) => { db['teams/hosp'] = Object.assign({}, db['teams/hosp'], { leaderIds: ['p14'], leadSince: { p14: new Date().toISOString().slice(0, 16).replace('T', ' ') }, _at: at(0) }); db['rosterConfig/leaders'] = { by: { hosp: 'p14' }, lastTeam: 'hosp' }; });
    check(none === 0 && await mine() === 1, 'someone who is made a department leader while their page is open: their message is there at once');
    await finish(d.s);
  }

  // Many records of one list saved together
  console.log('Download only what changed – 1,000 records saved within a minute:');
  d = await device(LINDA, timed(seedDocs())); await d.leave(); await d.open();
  {
    const inQ = async () => ((await d.listening()).find(x => x.list === 'blockouts' && x.since) || {}).n;
    await d.now((db, x, at) => { for (let i = 0; i < 1000; i++) db['blockouts/many' + i] = { personId: 'p14', from: '2030-01-01', to: '2030-01-02', _at: at(200 - i * 0.06) }; });   // one minute, ending 140 seconds ago
    await d.leave(); await d.open(); const last = await inQ();
    check(await d.how('blockouts') === 'since' && last <= 252 && (await count(d, 'blockouts')) >= 1000, 'the next opening asks again only for those of the last 15 seconds before the newest (' + last + '), not for all 1,000');
    await d.now((db, x, at) => { db['blockouts/later'] = { personId: 'p14', from: '2030-02-01', to: '2030-02-02', _at: at(100) }; });
    await d.leave(); await d.open();
    check(await d.how('blockouts') === 'since' && await inQ() === 1 && (await count(d, 'blockouts')) >= 1001, '… and once the list has a later record, for none of them');
    await finish(d.s);
  }

  // What a page costs, and what it costs again when the device wakes after more than 30 minutes (Firebase sends everything it listens to again)
  console.log('Download only what changed – what a sleeping computer costs:');
  for (const [who, email] of [['an Administrator', LINDA], ['a Pastor', roleOf('pastor')], ['a Roster coordinator', roleOf('rosters')]]) {
    d = await device(email, timed(seedDocs())); await d.leave(); const cost = async o => { await d.open(o); const total = (await d.page.evaluate(() => Store.stats().reads.total)), l = await d.listening(), docs = await d.s.docsNow();
      const each = x => Math.max(1, x.n), big = [...new Set(l.filter(x => x.since && LISTS.includes(x.list)).map(x => x.list))];
      return { total, wake: l.reduce((n, x) => n + each(x), 0), before: l.filter(x => !(x.since && /^gone/.test(x.list))).reduce((n, x) => n + (x.since && !x.part ? Object.keys(docs).filter(k => k.startsWith(x.list + '/') && k.split('/').length === 2).length : each(x)), 0), big: big.length,
        said: await d.page.evaluate(() => { const a = Store.stats().reads.total, now = Date.now; Date.now = () => now.call(Date) + 31 * 60000; window.dispatchEvent(new Event('online')); const b = Store.stats().reads; Date.now = now; return b.wakes === 1 ? b.total - a : -1; }) }; };
    const full = await cost({ fresh: 1, long: 1 }); await d.leave(); const again = await cost({ long: 1 });
    console.log('    ' + who + ': first opening ' + full.total + ' reads, a wake then ' + full.wake + ' (it was ' + full.before + '); reopening ' + again.total + ', a wake then ' + again.wake);
    check(full.wake < full.before / 2 && Math.abs(full.wake - again.wake) <= 6, who + ': a page that opened full costs as little when it wakes as one that opened with only what changed');
    check(Math.abs(full.said - full.wake) <= 12, '… and About → Speed check counts it so (' + full.said + ')');
    await finish(d.s);
  }

  /* ---------- the church directory and the names on members' phones (step reads-members-directory) ----------
   * People with Basic access are asked for these two lists once their own record and the settings are known (extras in js/store.js). They are
   * opened and followed like every other list, and somebody who was taken out of the directory is never shown from the device's copy. */
  const TIM = 'tim.jacobs@example.com', LISTED = 'p18';   // LISTED: someone in the directory (and the names) of the made-up church
  const church = f => { const x = timed(seedDocs()); if (f) f(x); return x; };
  const attendee = can => church(x => { x['people/p14'].category = 'Attender'; if (can) x['settings/church'].attendeeCan = can; });
  /** Count from now on, on every page of this device, how often the screens could have shown this person. */
  const watch = async (d, id) => { await d.page.evaluate(x => sessionStorage.setItem('__never', x), id);
    await d.page.addInitScript(() => { const id = sessionStorage.getItem('__never'); window.__shown = 0; window.__looks = 0; if (id) setInterval(() => { try { window.__looks++; if (Store.list('people').some(p => p.id === id)) window.__shown++; } catch (e) { /* not started yet */ } }, 1); }); };
  const shown = d => d.page.evaluate(() => [window.__shown, window.__looks]);
  /** Someone withdraws their consent on another device, while this one is away: both entries go, with their notes; this device's copy keeps them. */
  const withdraw = (d, id, only) => d.elsewhere((db, copy, x, at) => { x[1].forEach(l => { delete db[l + '/' + x[0]]; db['gone/' + l + '~' + x[0]] = { c: l, id: x[0], _at: at(0) }; }); }, [id, only || ['directory', 'names']]);
  /** These refusals, and no others, are what this check is about: the rest is left for finish() to find. */
  const expected = (d, re) => d.page.evaluate(x => { const F = window.__fake; F.denied = F.denied.filter(y => !new RegExp(x).test(y)); }, re.source);
  const inCopy = (d, id) => d.page.evaluate(k => !!JSON.parse(sessionStorage.getItem('__copy'))[k], 'directory/' + id);

  console.log('Download only what changed – the church directory on a Church Partner’s phone:');
  d = await device(TIM, church()); await d.leave(); await d.open({ fresh: 1 });
  check(await d.how('directory') === 'whole' && await d.how('names') === 'whole' && !!(await has(d, 'people', LISTED)), 'the first opening downloads the directory and the names in full');
  const HELD = await d.page.evaluate(() => { const F = window.__fake.docs; return ['directory/', 'names/'].map(l => Object.keys(F).filter(k => k.startsWith(l)).length); });
  await d.leave(); await withdraw(d, LISTED); await watch(d, LISTED);
  await d.elsewhere((db, copy, x, at) => { db['directory/p10'] = Object.assign({}, db['directory/p10'], { mobile: '0820001111', _at: at(0) }); });
  const kept0 = await inCopy(d, LISTED); await d.open();
  check(await d.how('directory') === 'since' && await d.how('names') === 'since', 'the second opening asks both lists only for what changed since');
  { const [n, looks] = await shown(d); check(kept0 && n === 0 && looks > 20 && !(await has(d, 'people', LISTED)), 'someone who withdrew their consent meanwhile is gone, and was not shown for a moment (' + looks + ' looks), though the device’s copy still holds them'); }
  check((await has(d, 'people', 'p10')).mobile === '0820001111', 'an entry changed meanwhile arrives');
  { const l = await d.page.evaluate(() => Store.stats().reads.lists); check(l.directory === HELD[0] - 1 && l.names === HELD[1] - 1, 'and nothing else is missing (' + l.directory + ' in the directory, ' + l.names + ' names)'); }
  await d.leave({ ['directory/' + LISTED]: church()['directory/' + LISTED], ['names/' + LISTED]: church()['names/' + LISTED] }); await d.open();
  check(await d.how('directory') === 'since' && (await shown(d))[0] === 0, 'at the opening after that they stay away');
  check(await d.notes() <= 3, '… and the notes are not read again and again (' + await d.notes() + ')');
  // …while the page is open
  { const p = await d.page.evaluate(() => Object.keys(window.__fake.docs).filter(k => k.startsWith('directory/') && k !== 'directory/p14').pop().slice(10)); const was = !!(await has(d, 'people', p));
    await d.now((db, id, at) => { ['directory', 'names'].forEach(l => { delete db[l + '/' + id]; db['gone/' + l + '~' + id] = { c: l, id, _at: at(0) }; }); }, p);
    check(was && !(await has(d, 'people', p)), 'someone who withdraws while this page is open leaves it at once');
    await d.now((db, id, at) => { db['directory/' + id] = { firstName: 'Back', lastName: 'Again', _at: at(-1) }; }, p);
    check((await has(d, 'people', p) || {}).firstName === 'Back', '… and is there again when they agree again'); }
  // The copy can't be trusted, or its answer comes first: nobody is shown from it
  await d.leave(); { const x = await d.page.evaluate(() => Object.keys(JSON.parse(sessionStorage.getItem('__db'))).filter(k => k.startsWith('directory/')).length); await d.elsewhere((db, copy) => { Object.keys(copy).filter(k => k.startsWith('directory/')).slice(3).forEach(k => delete copy[k]); }); await d.open();
    check(await d.how('directory') === 'whole' && (await d.page.evaluate(() => Store.stats().reads.lists.directory)) === x, 'a copy with entries missing: the directory is downloaded in full'); }
  await d.leave(); const second = await d.page.evaluate(() => Object.keys(JSON.parse(sessionStorage.getItem('__db'))).filter(k => k.startsWith('directory/') && k !== 'directory/p14')[0].slice(10));
  await withdraw(d, second); await watch(d, second);
  await d.open({ skew: 15 * DAY, mode: 'copy only', only: '^(directory|names)$' });
  check(await d.how('directory') === 'whole' && (await shown(d))[0] === 0 && (await d.page.evaluate(() => Store.list('people').length)) === 1, 'the full download after 14 days: the copy’s answer is not shown while the database’s is on its way (someone in it may have withdrawn)');
  await d.page.evaluate(() => window.dispatchEvent(new Event('offline'))); await d.page.waitForTimeout(400);
  check((await d.page.evaluate(() => Store.list('people').length)) > 5, '… until the connection goes: then what the device has is shown, as at an opening without one');
  await d.leave(); await d.page.evaluate(() => sessionStorage.setItem('__slow', '^(directory|names)$')); await d.open({ skew: 15 * DAY }); await d.page.evaluate(() => sessionStorage.removeItem('__slow'));
  { const n = await d.page.evaluate(() => Store.list('people').length); await d.page.evaluate(() => window.__fake.confirm()); await d.s.settle(); await d.page.waitForTimeout(350);
    check(n === 1 && (await d.page.evaluate(() => Store.list('people').length)) > 5 && (await shown(d))[0] === 0, '… and is shown as soon as the database says that it holds the same'); }
  await d.leave(); await d.open({ skew: 15 * DAY + 3600e3 }); check(await d.how('directory') === 'since' && await d.how('names') === 'since', '… which counts as the full download');
  // The allowance used up: what this device has is shown, without those it knows are gone; and the memory stays
  await d.leave(); { const before = JSON.stringify((await d.remembered(TIM)).directory); await d.open({ skew: 15 * DAY + 7200e3, mode: 'copy, then refused', only: '^(gone|goneStaff|goneOffice|directory|names)$' });
    check((await d.page.evaluate(() => Store.list('people').length)) > 5 && (await shown(d))[0] === 0, 'a day the allowance is used up: the directory is shown from the copy, without the person who is gone');
    await d.leave(); check(JSON.stringify((await d.remembered(TIM)).directory) === before, '… and what the device remembers of it stays'); }
  d.quiet(); await finish(d.s);

  // The mark: only the directory was behind (its answer came only from the copy); the other lists of its place moved on
  d = await device(TIM, church()); await d.leave(); await d.open(); await d.leave(); await d.open({ mode: 'copy only', only: '^directory$' });
  await d.leave(); await withdraw(d, LISTED); await d.open({ mode: 'copy only', only: '^directory$' });
  check(!(await has(d, 'people', LISTED)), 'the directory answers only from the copy: someone the notes say is gone is not in it');
  await d.leave({ ['directory/' + LISTED]: church()['directory/' + LISTED] }); { const m = await marks(d, TIM); check(m.directory < m.names, '… its mark stays behind the others’'); }
  await watch(d, LISTED); await d.open(); check((await shown(d))[0] === 0 && !(await has(d, 'people', LISTED)) && !!(await has(d, 'people', 'p10')), '… and at the next opening they are not shown for a moment either'); await finish(d.s);

  console.log('Download only what changed – attendees, “View as” and a shared computer:');
  d = await device(TIM, attendee()); await d.leave(); await d.open({ fresh: 1 });
  check(await d.how('directory') === '' && await d.how('names') === 'whole' && (await has(d, 'people', LISTED) || {}).nameOnly === true, 'an attendee without the directory tick never asks for the directory; they see the names, as before');
  await d.leave(); await d.open(); check(await d.how('directory') === '' && await d.how('names') === 'since' && (await has(d, 'people', LISTED) || {}).nameOnly === true, '… the next opening is the same, with only the names that changed asked for'); await finish(d.s);
  d = await device(TIM, attendee([])); await d.leave(); await d.open();
  check(await d.how('directory') === '' && await d.how('names') === '' && (await d.page.evaluate(() => Store.list('people').length)) === 1, 'an attendee who may see neither asks for neither'); await finish(d.s);
  // The tick is taken away, while the page is open and between two openings
  d = await device(TIM, attendee(['directory', 'names'])); await d.leave(); await d.open();
  check(await d.how('directory') === 'since' && !!(await has(d, 'people', LISTED)), 'an attendee with the tick: only what changed');
  await d.now((db, x) => { db['settings/church'] = Object.assign({}, db['settings/church'], { attendeeCan: [] }); });
  check((await d.page.evaluate(() => Store.list('people').length)) === 1, 'the tick is taken away while the page is open: nobody else is shown any more');
  await d.leave(); check(!(await d.remembered(TIM)).directory && !(await d.remembered(TIM)).names, '… and the device forgets both lists');
  await d.open(); check(await d.how('directory') === '' && (await d.page.evaluate(() => Store.list('people').length)) === 1, '… at the next opening too');
  await d.now((db, x) => { db['settings/church'] = Object.assign({}, db['settings/church'], { attendeeCan: ['directory', 'names'] }); });
  check(await d.how('directory') === 'whole' && !!(await has(d, 'people', LISTED)), 'given again: the whole list'); await d.leave();
  await d.elsewhere(db => { db['settings/church'].attendeeCan = []; }); await watch(d, LISTED); await d.open();
  check((await shown(d))[0] === 0 && await d.how('directory') === '', 'taken away between two openings: nothing of the copy is shown');
  await finish(d.s);
  // Settings on this phone say yes, the rules say no (the settings it has are a moment old): refused, quietly, and nothing of the copy stays
  d = await device(TIM, attendee(['directory', 'names'])); await d.leave();
  for (const [first, o] of [['with only what changed', {}], ['with the whole list', { fresh: 1 }]]) {
    await d.open(); await d.leave(); await watch(d, LISTED); await d.open(Object.assign({ mode: 'denied', only: '^(directory|names)$' }, o));
    const n = (await d.asked()).filter(x => x.list === 'directory').length;
    check((await d.page.evaluate(() => Store.list('people').length)) === 1 && (!o.fresh || (await shown(d))[0] === 0) && !(await d.page.evaluate(() => Store.quotaView())), 'an attendee the rules refuse, asking ' + first + ': they see only themselves, and are told nothing (asked ' + n + ' times)');
    await d.leave(); check(!(await d.remembered(TIM)).directory && !(await d.remembered(TIM)).names, '… and the device forgets both lists'); }
  await finish(d.s);
  // An attendee's own "no": their phone holds no directory, and their entry must leave everyone's copy
  d = await device(TIM, attendee()); await d.leave(); await d.open();   // (at the very first opening their app has just saved the entry itself)
  await d.page.evaluate(() => { const old = Store.list('consents').find(c => c.personId === 'p14' && c.purpose === 'Church directory' && c.given && !c.withdrawnAt), day = new Date().toISOString().slice(0, 10);
    if (old) Store.put('consents', Object.assign(JSON.parse(JSON.stringify(old)), { withdrawnAt: day }));
    Store.put('consents', { id: 'mine1', personId: 'p14', purpose: 'Church directory', given: false, date: day, method: 'Changed in the app', recordedBy: 'Tim Jacobs', guardianId: '' }); });
  await d.s.settle(); { const db = await d.s.docsNow(); check(!!church()['directory/p14'] && !db['directory/p14'] && !!db['gone/directory~p14'], 'an attendee withdraws their consent on a phone that doesn’t hold the directory: their entry goes, with the note that takes it out of every other device’s copy'); }
  await expected(d, /^(create goneStaff\/contacts~p14|delete contacts\/p14)( |$)/); await finish(d.s);   // (nothing of theirs was shared with the staff: there was nothing to take out)
  // A phone whose copy of its owner's own consents is older than their "no" on another device (or at the office) never puts them back at its
  // next opening. With Care Groups in the directory, a phone brings its owner's own entry up to date at every opening – and the deletion notes,
  // which come first and from the database, have already taken the entry out of the directory as this phone holds it
  for (const [what, only] of [['its copy of their own consents answers before the database does', '^consents$'], ['every list answers from its copy first', '^(?!gone)']]) {
    d = await device(TIM, church(x => { x['settings/church'].seeCare = ['member']; x['careGroups/cgRead'] = { name: 'Hilton', memberIds: ['p14'], leaderIds: [] }; })); await d.leave(); await d.open();
    const care = ((await d.s.docsNow())['directory/p14'] || {}).care; await d.leave();
    check(JSON.stringify(care) === JSON.stringify([{ id: 'cgRead', name: 'Hilton' }]), 'Care Groups in the directory: a Church Partner’s phone brings their own entry up to date at an opening (' + what + ')');
    await d.elsewhere((db, copy, x, at) => { const day = new Date().toISOString().slice(0, 10);
      Object.keys(db).filter(k => k.startsWith('consents/') && db[k].personId === 'p14' && db[k].purpose === 'Church directory' && !db[k].withdrawnAt).forEach(k => { db[k].withdrawnAt = day; db[k]._at = at(0); });
      db['consents/no1'] = { personId: 'p14', purpose: 'Church directory', given: false, date: day, method: 'Changed in the app', recordedBy: 'Tim Jacobs', guardianId: '', _at: at(0) };
      ['directory', 'names'].forEach(l => { delete db[l + '/p14']; db['gone/' + l + '~p14'] = { c: l, id: 'p14', _at: at(0) }; }); });
    const stale = await d.page.evaluate(() => { const c = JSON.parse(sessionStorage.getItem('__copy')); return !!c['directory/p14'] && Object.keys(c).some(k => k.startsWith('consents/') && c[k].personId === 'p14' && c[k].purpose === 'Church directory' && c[k].given && !c[k].withdrawnAt); });
    await d.open({ mode: 'copy only', only }); await d.page.waitForTimeout(500); await d.s.settle();
    { const db = await d.s.docsNow(); check(stale && !db['directory/p14'] && !db['names/p14'] && !db['contacts/p14'], '… they said no on another device, and this phone still holds their yes: it does not put them back in the directory'); }
    await finish(d.s);
  }
  /* ---------- the directory at an opening: only what the database itself has just said (step directory-check-waits) ----------
   * An Administrator's or a Pastor's app checks everyone's entry at an opening. On a slow connection the deletion notes are in and the changed
   * consents are not: it used to put back somebody who had just withdrawn, and take out somebody who had just agreed. */
  console.log('Download only what changed – the office’s check of the directory waits for the database:');
  { const DIRW = /^(delete )?(directory|names|pickNames|contacts)\//, DAY0 = new Date().toISOString().slice(0, 10);
    const group = x => { x['settings/church'].seeCare = ['member']; x['careGroups/cgRead'] = { name: 'Hilton', memberIds: ['p14', LISTED], leaderIds: [] }; };
    const CARE = JSON.stringify([{ id: 'cgRead', name: 'Hilton' }]);
    /** What this opening saved in the directory and the lists beside it, in order. */
    const saved = async d => (await d.page.evaluate(() => window.__fake.writes)).reduce((a, w) => a.concat(w), []).filter(x => DIRW.test(x));
    /** p14 said no on another device: the old yes withdrawn, a new answer, both entries gone with their notes. */
    const saysNo = d => d.elsewhere((db, copy, x, at) => {
      Object.keys(db).filter(k => k.startsWith('consents/') && db[k].personId === 'p14' && db[k].purpose === 'Church directory' && !db[k].withdrawnAt).forEach(k => { db[k].withdrawnAt = x; db[k]._at = at(0); });
      db['consents/no1'] = { personId: 'p14', purpose: 'Church directory', given: false, date: x, method: 'Changed in the app', recordedBy: 'Tim Jacobs', guardianId: '', _at: at(0) };
      ['directory', 'names'].forEach(l => { delete db[l + '/p14']; db['gone/' + l + '~p14'] = { c: l, id: 'p14', _at: at(0) }; }); }, DAY0);
    /** An entry that missed its Care Group, also in this device's copy: what the check is there to put right. */
    const missed = d => d.elsewhere((db, copy, id) => { delete db['directory/' + id].care; delete copy['directory/' + id].care; }, LISTED);
    const care = async (d, id) => JSON.stringify(((await d.s.docsNow())['directory/' + (id || LISTED)] || {}).care);
    const back = async d => { const db = await d.s.docsNow(); return ['directory', 'names', 'contacts'].filter(l => db[l + '/p14']); };
    /** Open, and let the time of the check go by (1.8 seconds after opening; it was 1.5, and 1.7 for the Midweek Groups' names). */
    const opened = async (d, o) => { await d.open(o); await d.page.waitForTimeout(2600); await d.s.settle(); };
    const answer = async d => { await d.page.evaluate(() => window.__answer()); await d.s.settle(); await d.page.waitForTimeout(500); await d.s.settle(); };

    for (const [who, email] of [['an Administrator', LINDA], ['a Pastor', roleOf('pastor')]]) {
      d = await device(email, church(group)); await d.leave(); await opened(d, { fresh: 1 });
      check(await care(d, 'p14') === CARE && await care(d) === CARE, who + '’s phone: the first opening brings the entries up to date (Care Groups in the directory)');
      // Everything that changed comes late
      await d.leave(); await saysNo(d); await missed(d); await opened(d, { late: 1 });
      const copyYes = await d.page.evaluate(() => Store.list('consents').some(c => c.personId === 'p14' && c.purpose === 'Church directory' && c.given && !c.withdrawnAt));
      check(copyYes && !(await back(d)).length && !(await saved(d)).length, '… somebody withdrew on another device, and what changed comes late: nobody is put back, and nothing is saved while this phone still holds their yes');
      await answer(d);
      check(!(await back(d)).length && await care(d) === CARE && (await saved(d)).join() === 'directory/' + LISTED, '… the answers have come: the check runs, puts right the entry that had missed its Care Group, and changes nothing else (' + (await saved(d)).join() + ')');
      await d.leave(); await opened(d); check(!(await back(d)).length && !(await saved(d)).length, '… and at the next opening it finds nothing to change');
      // Only the consents come late: somebody agreed meanwhile (their entry is here already), somebody else withdrew
      const NEW = 'p15'; await d.leave();
      await d.elsewhere((db, copy, x, at) => { [db, copy].forEach(b => { Object.keys(b).filter(k => k.startsWith('consents/') && b[k].personId === x[0] && b[k].purpose === 'Church directory').forEach(k => delete b[k]); ['directory', 'names', 'contacts'].forEach(l => delete b[l + '/' + x[0]]); });
        const p = db['people/' + x[0]]; db['consents/yes1'] = { personId: x[0], purpose: 'Church directory', given: true, date: x[1], method: 'Changed in the app', recordedBy: '', guardianId: '', _at: at(0) };
        db['directory/' + x[0]] = { firstName: p.firstName, lastName: p.lastName, preferredName: p.preferredName || '', _at: at(0) }; }, [NEW, DAY0]);
      await missed(d); await opened(d, { late: '^consents$' });
      const early = await d.page.evaluate(id => [!!(Store.get('people', id) || {}).inDirectory, Store.list('consents').some(c => c.id === 'yes1')], NEW);
      check(early[0] && !early[1] && !!(await d.s.docsNow())['directory/' + NEW] && !(await saved(d)).length, '… somebody agreed on another device: their entry is here before their yes, and they are not taken out');
      await answer(d); { const w = await saved(d); check(!!(await d.s.docsNow())['directory/' + NEW] && await care(d) === CARE && !w.some(x => /^delete /.test(x)) && w.includes('directory/' + LISTED), '… nor when it has come and the check has run'); }
      await finish(d.s);
    }

    // The lists that aren't opened with "only what changed" (the settings, the Care Groups): the database says only that it holds the same
    d = await device(LINDA, church(group)); await d.leave(); await opened(d);
    for (const list of ['^settings/church$', '^careGroups$']) {
      await d.leave(); await missed(d); await d.page.evaluate(x => sessionStorage.setItem('__slow', x), list); await opened(d); await d.page.evaluate(() => sessionStorage.removeItem('__slow'));
      const before = [await care(d), (await saved(d)).length]; await d.page.evaluate(() => window.__fake.confirm()); await d.s.settle(); await d.page.waitForTimeout(400); await d.s.settle();
      check(before[0] === undefined && before[1] === 0 && await care(d) === CARE, 'an Administrator’s phone waits for ' + (/set/.test(list) ? 'the settings' : 'the Care Groups') + ' too, also when the database only says that nothing changed'); }
    // Not in this opening: no answer within a minute; the connection went; the allowance is used up
    for (const [what, f] of [['no answer within a minute', () => { const n = Date.now; Date.now = () => n.call(Date) + 61000; }], ['the connection went meanwhile', () => { window.dispatchEvent(new Event('offline')); window.dispatchEvent(new Event('online')); }]]) {
      await d.leave(); await missed(d); await opened(d, { late: 1 }); await d.page.evaluate(x => (0, eval)('(' + x + ')')(), f.toString()); await answer(d);
      check(await care(d) === undefined && !(await saved(d)).length, what + ': the check does not run in this opening'); }
    await d.leave(); await saysNo(d); await opened(d, { mode: 'refused', only: '^consents$' });
    check(!(await back(d)).length && !(await saved(d)).length, 'a day the allowance is used up: it does not run either'); d.quiet();
    await d.leave(); await opened(d); check(await care(d) === CARE && !(await back(d)).length, '… and at the next opening it runs as always');
    // What the office does itself never waits: somebody's yes recorded here, while the answers are still on their way
    await d.leave(); await opened(d, { late: 1 });
    await d.page.evaluate(day => Store.put('consents', { id: 'office1', personId: 'p14', purpose: 'Church directory', given: true, date: day + 'T', method: 'Form', recordedBy: 'Linda Pillay', guardianId: '' }), DAY0);
    await d.s.settle(); check((await back(d)).includes('directory'), 'a yes the office records itself is in the directory at once, also before the answers have come');
    await d.page.evaluate(() => window.__answer()); await finish(d.s);

    // Somebody is deleted for good on another device while this phone opens (the Architect's read): their entries go with everyone's deletion
    // notes, their record and consents with the staff's – and the staff's notes are the last to answer. Until then this phone still holds
    // their record and their yes, and no entry: the check waits for each place's notes too
    for (const [who, email] of [['an Administrator', LINDA], ['a Pastor', roleOf('pastor')]]) {
      d = await device(email, church(group)); await d.leave(); await opened(d, { fresh: 1 }); await d.leave();
      await d.elsewhere((db, copy) => { delete db['directory/p14'].care; delete copy['directory/p14'].care; });   // (so that the check has something to put right)
      await d.page.evaluate(() => sessionStorage.setItem('__hold', '^goneStaff$')); await d.open({ late: 1 }); await d.page.evaluate(() => sessionStorage.removeItem('__hold'));
      await d.now((db, id, at) => { const note = (place, c, i) => { db[place + '/' + c + '~' + i] = { c, id: i, _at: at(0) }; };
        Object.keys(db).filter(k => k.startsWith('consents/') && db[k].personId === id).forEach(k => { delete db[k]; note('goneStaff', 'consents', k.split('/')[1]); });
        [['people', 'goneStaff'], ['details', 'goneOffice'], ['directory', 'gone'], ['names', 'gone'], ['pickNames', 'goneStaff'], ['contacts', 'goneStaff']].forEach(([l, place]) => { if (db[l + '/' + id]) { delete db[l + '/' + id]; note(place, l, id); } }); }, LISTED, true);
      await d.page.evaluate(() => window.__answer()); await d.s.settle(); await d.page.evaluate(() => window.__fake.redeliver()); await d.page.waitForTimeout(2600); await d.s.settle();
      const holds = await d.page.evaluate(id => { const p = Store.get('people', id); return !!p && !p.inDirectory && Store.list('consents').some(c => c.personId === id && c.purpose === 'Church directory' && c.given && !c.withdrawnAt); }, LISTED);
      const out = async () => { const db = await d.s.docsNow(); return !['directory', 'names', 'pickNames', 'contacts'].some(l => db[l + '/' + LISTED]); };
      check(holds && await out() && !(await saved(d)).length, who + '’s phone: somebody is deleted for good elsewhere while it opens, and the staff’s deletion notes answer last: nothing is saved while it still holds their record and their yes');
      await d.page.evaluate(() => window.__fake.release()); await d.s.settle(); await d.page.waitForTimeout(500); await d.s.settle();
      check(await out() && !(await d.page.evaluate(id => !!Store.get('people', id), LISTED)) && await care(d, 'p14') === CARE && (await saved(d)).join() === 'directory/p14', '… and when they have answered, the check runs, and they are not put back (' + (await saved(d)).join() + ')');
      await finish(d.s);
    }

    // A person's own phone: the same waiting, and it never makes an entry
    d = await device(TIM, church(group)); await d.leave(); await d.open();
    await d.leave(); await d.elsewhere(db => { db['careGroups/cgRead'].name = 'Hilton North'; });
    await d.page.evaluate(() => sessionStorage.setItem('__slow', '^consents$')); await d.open(); await d.page.waitForTimeout(500); await d.page.evaluate(() => sessionStorage.removeItem('__slow'));
    { const b = await care(d, 'p14'), w = (await saved(d)).length; await d.page.evaluate(() => window.__fake.confirm()); await d.s.settle(); await d.page.waitForTimeout(400); await d.s.settle();
      check(b === CARE && w === 0 && await care(d, 'p14') === JSON.stringify([{ id: 'cgRead', name: 'Hilton North' }]), 'a Church Partner’s phone brings their own entry up to date once the database has confirmed their own consents, and not before'); }
    await finish(d.s);
    // The day of a first sign-in is noted by itself at an opening: the person's record is saved, their entry in the directory is not made with it
    d = await device(TIM, church()); await d.leave(); await saysNo(d); await d.elsewhere((db, copy) => { delete db['people/p14'].appFirstSeen; delete copy['people/p14'].appFirstSeen; });
    await d.open({ mode: 'copy only', only: '^consents$' }); await d.page.waitForTimeout(500); await d.s.settle();
    check(!!(await d.s.docsNow())['people/p14'].appFirstSeen && !(await back(d)).length, 'the day of their first sign-in is noted from a phone that still holds their yes: they are not put back in the directory by that');
    await finish(d.s); }
  /* ---------- the Bin and a person's own cards at an opening: only what the database itself has just said (step bin-cards-wait) ----------
   * An Administrator's app empties the Bin by itself, a person's own app brings their cards in their groups up to date. Both used this device's
   * copy: somebody restored on another device was deleted for good, and details somebody had just said no to went back on their card. */
  console.log('Download only what changed – emptying the Bin waits for the database:');
  { const ago = n => { const x = new Date(Date.now() - n * DAY); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
    const BOX = ['binnedAt', 'binnedBy', 'binPrev'], old = () => ({ seconds: Date.now() / 1000 - 2 * HOUR });
    /** Somebody in the Bin since so many days, stored as the app stores them: active on their card, the Bin's own boxes in the details. */
    const bin = (x, id, days, more) => { x['people/' + id] = { firstName: id, lastName: 'Bin', familyRole: 'adult', category: 'Church Partner', active: false, appRole: 'member', _at: old() };
      x['details/' + id] = Object.assign({ familyRole: 'adult', binnedAt: ago(days), binnedBy: 'Linda Pillay', binPrev: { active: true, category: 'Church Partner' }, _at: old() }, more); };
    // pback: restored on another device. pold, pold2: still in the Bin. pnew: not 30 days yet. pserve: served, on a position this phone hasn't heard of
    const binned = x => { bin(x, 'pback', 40); bin(x, 'pold', 40); bin(x, 'pold2', 41); bin(x, 'pnew', 29); bin(x, 'pserve', 40); };
    const restore = (db, id, at) => { db['people/' + id].active = true; db['people/' + id]._at = at; ['binnedAt', 'binnedBy', 'binPrev'].forEach(k => delete db['details/' + id][k]); db['details/' + id]._at = at; };
    const elsewhere = d => d.elsewhere((db, copy, src, at) => { (0, eval)('(' + src + ')')(db, 'pback', at(0)); const k = Object.keys(db).find(x => x.startsWith('assignments/')); db['assignments/served1'] = Object.assign({}, db[k], { personId: 'pserve', status: 'accepted', _at: at(0) }); }, restore.toString());
    const there = async d => { const db = await d.s.docsNow(); return ['pback', 'pold', 'pold2', 'pnew', 'pserve'].filter(id => db['people/' + id] && db['people/' + id].firstName === id && db['details/' + id]).join(); };
    const ALL = 'pback,pold,pold2,pnew,pserve', LEFT = 'pback,pnew';
    /** Until nobody has been deleted for a second and a half: they go one after another, each once the last has reached the database. */
    const wait = async d => { for (let was = '', same = 0; same < 3;) { await d.page.waitForTimeout(500); await d.s.settle(); const now = await there(d); same = now === was ? same + 1 : 0; was = now; } };
    const opened = async (d, o) => { await d.open(o); await wait(d); };
    const answer = async d => { await d.page.evaluate(() => { window.__answer(); window.__fake.confirm(); }); await d.s.settle(); await wait(d); };
    const asks = (d, id) => d.page.evaluate(x => window.__fake.serverGets['details/' + x] || 0, id);
    /** A phone whose copy has them all in the Bin: seeded there, because an opening would empty it. */
    const phone = async () => { const d = await device(LINDA, church()); await d.leave(); await d.open(); await d.leave(); await again(d); return d; };
    const again = d => d.elsewhere((db, copy, x) => { [db, copy].forEach(b => { Object.keys(b).filter(k => /(^|\/|~)(pback|pold2?|pnew|pserve)$/.test(k) || k === 'assignments/served1').forEach(k => delete b[k]); Object.assign(b, JSON.parse(JSON.stringify(x))); });
      sessionStorage.setItem('__undead', '1'); }, (x => { binned(x); return x; })({}));

    d = await phone(); await elsewhere(d); await opened(d, { late: 1 });
    check(await d.page.evaluate(() => { const p = Store.get('people', 'pback'); return !!p && !!p.binnedAt && p.active === false; }) && await there(d) === ALL,
      'somebody is restored from the Bin on another device, and this Administrator’s phone still has them in it: nobody is deleted before the database has answered (' + await there(d) + ')');
    await answer(d);
    { const db = await d.s.docsNow();
      check(await there(d) === LEFT && db['people/pback'].active === true && !db['people/pold'] && !db['details/pold'] && !db['people/pold2'], '… the answers have come: who was restored stays, who is not 30 days in the Bin stays, and the others are deleted (left: ' + await there(d) + ')');
      check((db['people/pserve'] || {}).firstName === 'Deleted' && !(db['details/pserve'] || {}).binnedAt && !!db['assignments/served1'], '… somebody whose scheduled position this phone had not heard of yet keeps an anonymous record: the rosters are waited for too');
      check(await asks(d, 'pold') === 1 && await asks(d, 'pold2') === 1 && await asks(d, 'pserve') === 1 && await asks(d, 'pback') === 0 && await asks(d, 'pnew') === 0, '… with one read from the database for each person deleted, and none for the others'); }
    await d.leave(); await d.open(); await wait(d); check(await there(d) === LEFT, '… and the next opening deletes nobody'); d.quiet();

    // Each list it is decided by, late on its own (and the staff's deletion notes): nobody is deleted until that one has answered
    for (const [what, o] of [['people', { late: '^people$' }], ['their details', { late: '^details$' }], ['the rosters', { part: '^assignments$' }], ['leave requests', { part: '^leaveRequests$' }], ['leave adjustments', { part: '^leaveAdjustments$' }], ['the households', { late: '^families$' }], ['the Care Groups', { part: '^careGroups$' }]]) {
      await d.leave(); await again(d); await elsewhere(d); await opened(d, o); const before = await there(d); await answer(d);
      check(before === ALL && await there(d) === LEFT, 'only ' + what + ' come late: nobody is deleted before, and the right people after (' + before + ' → ' + await there(d) + ')'); }
    await d.leave(); await again(d); await elsewhere(d); await d.page.evaluate(() => sessionStorage.setItem('__hold', '^goneStaff$')); await opened(d); await d.page.evaluate(() => sessionStorage.removeItem('__hold'));
    { const before = await there(d); await d.page.evaluate(() => window.__fake.release()); await d.s.settle(); await wait(d); check(before === ALL && await there(d) === LEFT, 'only the staff’s deletion notes come late: the same'); }
    // Whoever has leave of any kind, or is on the staff, by an answer that came late: an anonymous record, never deleted whole
    for (const [what, part, f] of [['a leave request', '^leaveRequests$', db => { db['leaveRequests/lr1'] = { staffId: 'pold', type: 'Annual', start: '2026-03-01', end: '2026-03-02', half: 'None', status: 'Approved', reason: '' }; }], ['a leave adjustment', '^leaveAdjustments$', db => { db['leaveAdjustments/la1'] = { staffId: 'pold', type: 'Annual', days: 1, date: '2026-03-01', reason: '' }; }], ['their staff details', '', db => { db['details/pold'].staff = { category: 'Part time', start: '2020-01-01' }; db['details/pold']._at = { seconds: Date.now() / 1000 }; }]]) {
      await d.leave(); await again(d); await d.elsewhere(f); await opened(d, part ? { part } : { late: '^details$' }); await answer(d);
      const db = await d.s.docsNow(); check((db['people/pold'] || {}).firstName === 'Deleted' && !db['people/pold2'], what + ' this phone had not heard of: an anonymous record is kept');
      await d.leave(); await d.elsewhere((a, b) => { [a, b].forEach(x => { delete x['leaveRequests/lr1']; delete x['leaveAdjustments/la1']; }); }); await d.open(); }

    // The last look, at the person's own record in the database: restored in the very moment between
    await d.leave(); await again(d); await d.open({ late: 1 }); await d.page.evaluate(() => { window.__fake.slowGet = /^details\/pold$/; }); await answer(d);
    await d.now((db, src, at) => (0, eval)('(' + src + ')')(db, 'pold', at(0)), restore.toString(), true);
    { const mid = await d.s.docsNow(); await d.page.evaluate(() => window.__fake.letGet()); await d.s.settle(); await wait(d); const db = await d.s.docsNow();
      check(!!mid['people/pold'] && !!db['people/pold'] && db['people/pold'].active === true && !!db['details/pold'] && !db['people/pback'], 'somebody is restored between the last answer and the deletion: their own record is asked for once more, and they stay; the others are deleted'); }
    // The connection goes and comes back during that last look: the lists' last answers are from before it, so nobody is deleted any more
    await d.leave(); await again(d); await elsewhere(d); await d.open({ late: 1 }); await d.page.evaluate(() => { window.__fake.slowGet = /^details\/p/; }); await answer(d);
    { const held = await d.page.evaluate(() => (window.__fake.slowGets || []).length); await d.page.evaluate(() => { window.dispatchEvent(new Event('offline')); window.dispatchEvent(new Event('online')); window.__fake.letGet(); }); await wait(d);
      check(held === 1 && await there(d) === ALL, 'the connection goes and comes back during that last look: nobody is deleted in this opening (' + held + ', left: ' + await there(d) + ')'); }
    await d.leave(); await again(d); await d.open({ late: 1 }); await d.page.evaluate(() => { window.__fake.failGet = /^details\/p/; }); await answer(d);
    check(await there(d) === ALL, 'that last look gets no answer: nobody is deleted in this opening'); await d.page.evaluate(() => { window.__fake.failGet = null; });
    await d.leave(); await again(d); await elsewhere(d); await d.open({ late: 1 }); await d.page.evaluate(() => { window.__fake.failGet = /^details\/pold$/; }); await answer(d);
    check(await there(d) === 'pback,pold,pnew', '… and when that is so for one person only, they stay and the others are still deleted (left: ' + await there(d) + ')'); await d.page.evaluate(() => { window.__fake.failGet = null; });
    await d.leave(); await again(d); await d.elsewhere((db, copy, x, at) => { db['people/pold'].active = true; db['people/pold']._at = at(0); }); await opened(d);
    { const db = await d.s.docsNow(); check(!!db['people/pold'] && !!db['details/pold'] && !db['people/pold2'], 'only half of a restore has reached the database (they are active again, the Bin’s boxes are still there): they stay'); }

    // Not in this opening: no answer within a minute; the connection went; the allowance is used up. The next opening empties it
    for (const [what, f] of [['no answer within a minute', () => { const n = Date.now; Date.now = () => n.call(Date) + 61000; }], ['the connection went meanwhile', () => { window.dispatchEvent(new Event('offline')); window.dispatchEvent(new Event('online')); }]]) {
      await d.leave(); await again(d); await elsewhere(d); await opened(d, { late: 1 }); await d.page.evaluate(x => (0, eval)('(' + x + ')')(), f.toString()); await answer(d);
      check(await there(d) === ALL, what + ': the Bin is not emptied in this opening');
      await d.leave(); await opened(d); check(await there(d) === LEFT, '… and the next opening does it'); }
    await d.leave(); await again(d); await elsewhere(d); await opened(d, { mode: 'refused', only: '^consents$' });
    check(await there(d) === ALL && await d.page.evaluate(() => Store.quotaView()), 'a day the allowance is used up: the Bin is not emptied'); d.quiet();
    await d.leave(); await opened(d); check(await there(d) === LEFT, '… and the next opening does it');
    // By hand: at once, as always, also before the answers have come
    await d.leave(); await again(d); await d.open({ late: 1 }); await d.s.go('people/bin');
    await d.page.click('[data-act="people:binforever"][data-id="pnew"]'); await d.page.click('[data-act="people:binforever"][data-id="pnew"]'); await d.s.settle();
    check(await there(d) === 'pback,pold,pold2,pserve', '“Delete forever” by hand is done at once, also before the answers have come');
    // … and whoever took leave but was never on a roster keeps an anonymous record, as the page says: the same test as when the Bin empties itself
    await d.leave(); await again(d); await d.elsewhere((db, copy) => { [db, copy].forEach(b => {
      b['leaveRequests/lr1'] = { staffId: 'pold', type: 'Annual', start: '2026-03-01', end: '2026-03-02', half: 'None', status: 'Approved', reason: '' }; b['leaveAdjustments/la1'] = { staffId: 'pold2', type: 'Annual', days: 1, date: '2026-03-01', reason: '' }; }); });
    await d.open({ late: 1 }); await d.s.go('people/bin');
    { const says = await d.page.$$eval('.list .item', a => a.filter(x => x.textContent.includes('an anonymous record will be kept')).map(x => x.querySelector('[data-act="people:binforever"]').dataset.id).sort().join());
      for (const id of ['pold', 'pold2', 'pnew']) { await d.page.click('[data-act="people:binforever"][data-id="' + id + '"]'); await d.page.click('[data-act="people:binforever"][data-id="' + id + '"]'); await d.s.settle(); }
      const now = await d.s.docsNow(); check(await there(d) === 'pback,pserve' && ['pold', 'pold2', 'pnew'].every(id => !(now['people/' + id] || {}).email && !(now['details/' + id] || {}).binnedAt) && !(await d.page.$('#pv-hand')), '“Delete forever” before the answers have come: their information goes at once, and nothing is said to be left');
      await answer(d);   // the record itself goes last, when the database has answered (step bin-deletion-rules)
      const db = await d.s.docsNow(), name = id => (db['people/' + id] || {}).firstName;
      check(says === 'pold,pold2', 'the Bin page says an anonymous record will be kept for somebody with a leave request or a leave adjustment and no rosters (' + says + ')');
      check(name('pold') === 'Deleted' && name('pold2') === 'Deleted' && !db['people/pnew'] && !!db['leaveRequests/lr1'] && !!db['leaveAdjustments/la1'], '… and “Delete forever” by hand keeps it, with their leave; somebody without either is removed whole (' + [name('pold'), name('pold2'), name('pnew')] + ')'); }
    // … and the record itself never goes before the leave lists have answered: leave this phone had not heard of keeps it (step deletion-last-mends)
    for (const [what, part, id, row] of [['a leave request', '^leaveRequests$', 'leaveRequests/lr1', { staffId: 'pold', type: 'Annual', start: '2026-03-01', end: '2026-03-02', half: 'None', status: 'Approved', reason: '' }], ['a leave adjustment', '^leaveAdjustments$', 'leaveAdjustments/la1', { staffId: 'pold', type: 'Annual', days: 1, date: '2026-03-01', reason: '' }]]) {
      await d.leave(); await again(d); await d.elsewhere((db, copy, [id, row]) => { [db, copy].forEach(b => { delete b['leaveRequests/lr1']; delete b['leaveAdjustments/la1']; }); db[id] = row; }, [id, row]);
      await d.open({ part }); await d.s.go('people/bin'); await d.page.click('[data-act="people:binforever"][data-id="pold"]'); await d.page.click('[data-act="people:binforever"][data-id="pold"]'); await wait(d); await d.page.waitForTimeout(1500);
      const mid = await d.s.docsNow(), first = (mid['people/pold'] || {}).firstName, mark = JSON.stringify((mid['details/pold'] || {}).erasure); await answer(d); const db = await d.s.docsNow();
      check(first === 'Deleted' && /"goes":true/.test(mark || '') && (db['people/pold'] || {}).firstName === 'Deleted' && !(db['details/pold'] || {}).erasure && !!db[id], '“Delete forever” by hand, and ' + what + ' comes late: the record waits for it, and an anonymous one stays (' + first + ', ' + mark + ' → ' + (db['people/pold'] || {}).firstName + ')'); }
    await d.page.evaluate(() => window.__answer()); await finish(d.s);

    // A shared or public computer (every list in full, no copy) and the first opening of all: the Bin is emptied there too
    d = await phone(); await d.page.evaluate(() => localStorage.setItem('church_hub_shared_computer', '1')); await opened(d);
    check(await there(d) === 'pnew', 'a shared or public computer: the Bin is emptied as well (left: ' + await there(d) + ')'); await finish(d.s);
    d = await device(LINDA, church(binned)); await wait(d); check(await there(d) === 'pnew', 'a first opening, with nothing on the device yet: the same'); await finish(d.s);

    // The directory entries that follow from it (a husband's or wife's, and their own names) wait for the directory's own lists, and are not forgotten
    d = await phone(); await elsewhere(d); await d.elsewhere((db, copy) => { [db, copy].forEach(b => { b['names/pserve'] = { firstName: 'pserve', lastName: 'Bin', preferredName: '', _at: { seconds: Date.now() / 1000 - 7200 } }; }); });
    await opened(d, { late: '^consents$' }); await wait(d);
    { const a = await d.s.docsNow(); await answer(d); await wait(d); const b = await d.s.docsNow();
      check((a['people/pserve'] || {}).firstName === 'Deleted' && !!a['names/pserve'] && !b['names/pserve'], 'the Bin is emptied while the consents have not answered: the names that follow from it wait for them, and are then put right'); }
    // … also when the check of this opening has already run: it looks once more, for what the Bin left
    await d.leave(); await again(d); await elsewhere(d); await d.elsewhere((db, copy) => { [db, copy].forEach(b => { delete b['names/pserve']; b['settings/church'].seeCare = ['member']; }); });
    await opened(d, { part: '^leaveRequests$' }); await d.page.waitForTimeout(1000); await d.s.settle();
    await d.now(db => { db['names/pserve'] = { firstName: 'pserve', lastName: 'Bin', preferredName: '', _at: { seconds: Date.now() / 1000 } }; });
    await d.page.evaluate(() => { window.__fake.fromCache = /^consents$/; window.__fake.redeliver(); window.__answer(); }); await wait(d);
    { const a = await d.s.docsNow(); await d.page.evaluate(() => window.__fake.confirm()); await d.page.waitForTimeout(2000); await d.s.settle(); const b = await d.s.docsNow();
      check((a['people/pserve'] || {}).firstName === 'Deleted' && !!a['names/pserve'] && !b['names/pserve'], '… also when this opening’s check of the directory had already run'); }
    await finish(d.s);
  }

  console.log('Download only what changed – a person’s own cards in their groups wait for the database:');
  for (const [what, group, purpose] of [['Care Group', { name: 'Hilton', memberIds: ['p14', LISTED], leaderIds: [LISTED] }, 'Care group'], ['Midweek Group', { type: 'life', name: 'Tuesday', memberIds: ['p14', LISTED], leaderIds: [LISTED] }, 'Church directory']]) {
    const CARD0 = 'careGroups/cgRead/share/p14', today = new Date().toISOString().slice(0, 10);
    const card = async () => (await d.s.docsNow())[CARD0], saves = async () => (await d.page.evaluate(() => window.__fake.writes)).reduce((a, w) => a.concat(w), []).filter(x => /\/share\//.test(x)).length;
    const wait = async ms => { await d.page.waitForTimeout(ms || 500); await d.s.settle(); };
    const opened = async o => { await d.open(o); await wait(2300); };   // (signedIn comes 1.5 seconds after opening)
    const answer = async () => { await d.page.evaluate(() => { window.__answer(); window.__fake.confirm(); }); await d.s.settle(); await wait(); };
    const seed = own => church(x => { x['settings/church'].modules = Object.assign({}, x['settings/church'].modules, { life: true, care: true }); if (own) x['settings/church'].seeCareOwn = false;
      x['careGroups/cgRead'] = JSON.parse(JSON.stringify(group)); x['people/p14'].mobile = '0821110000';
      Object.keys(x).filter(k => k.startsWith('consents/') && x[k].personId === 'p14' && x[k].purpose === purpose).forEach(k => delete x[k]);
      x['consents/yes14'] = { personId: 'p14', purpose, given: true, date: '2026-01-05', method: 'Form', recordedBy: '', guardianId: '', _at: { seconds: Date.now() / 1000 - HOUR } }; });
    /** They say no on another device: the old yes withdrawn, a new answer, and their card without the details. */
    const saysNo = () => d.elsewhere((db, copy, x, at) => { db['consents/yes14'].withdrawnAt = x[0]; db['consents/yes14']._at = at(0);
      db['consents/no14'] = { personId: 'p14', purpose: x[1], given: false, date: x[0], method: 'Changed in the app', recordedBy: 'Tim Jacobs', guardianId: '', _at: at(0) };
      const p = db['people/p14']; db[x[2]] = { firstName: p.firstName, lastName: p.lastName, preferredName: p.preferredName || '', ok: false, leader: false }; }, [today, purpose, CARD0]);
    const saysYes = () => d.elsewhere((db, copy, c) => { [db, copy].forEach(b => { delete b['consents/no14']; delete b['consents/yes14'].withdrawnAt; }); copy[c] = db[c]; }, CARD0);
    const bare = c => !!c && c.ok === false && !c.mobile && !c.email;

    d = await device(TIM, seed()); await d.leave(); await opened();
    check((await card() || {}).ok === true && (await card()).mobile === '0821110000' && await saves() === 1, what + ': a person’s own phone makes their card at an opening, once, with what they agreed to share');
    await d.leave(); await opened(); check(await saves() === 0, '… and at the next opening there is nothing to save');
    // The fault: the group's cards have answered, their own consents only from this device's copy
    await d.leave(); await saysNo(); await opened({ mode: 'copy only', only: '^consents$' });
    check(bare(await card()) && await saves() === 0, '… they said no on another device, and this phone still holds their yes: their mobile number and email are not put back on their card');
    await d.leave(); await saysYes(); await saysNo(); await opened({ part: '^consents$' }); const early = await d.page.evaluate(x => Store.list('consents').some(c => c.personId === 'p14' && c.purpose === x && c.given && !c.withdrawnAt), purpose);
    { const b = [bare(await card()), await saves()]; await answer(); check(early && b[0] && b[1] === 0 && bare(await card()) && await saves() === 0, '… nor when the database’s answer comes later'); }
    // Their own number changed elsewhere, and each list late in turn: saved once, after the answers, with what the database holds
    let n = 0; for (const list of ['^consents$', '^careGroups/cgRead/share$'].concat(group.type ? [] : ['^settings/church$', '^people/p14$', '^details/p14$', '^careGroups$'])) {   // (the waiting is the same for both kinds of group)
      const num = '08299900' + (10 + n++); await d.leave(); await saysYes(); await d.elsewhere((db, copy, x, at) => { db['people/p14'].mobile = x; db['people/p14']._at = at(0); }, num); await opened({ part: list });
      const b = await saves(); await answer(); check(b === 0 && (await card()).ok === true && (await card()).mobile === num && await saves() === 1, '… ' + list.replace(/[\^$]/g, '') + ' answers late: the card is saved after it, once, as the database has it'); }
    // Not in this opening
    for (const [why, f] of [['no answer within a minute', () => { const now = Date.now; Date.now = () => now.call(Date) + 61000; }], ['the connection went meanwhile', () => { window.dispatchEvent(new Event('offline')); window.dispatchEvent(new Event('online')); }]]) {
      const num = '08277700' + (10 + n++); await d.leave(); await d.elsewhere((db, copy, x, at) => { db['people/p14'].mobile = x; db['people/p14']._at = at(0); }, num); await opened({ part: '^consents$' }); await d.page.evaluate(x => (0, eval)('(' + x + ')')(), f.toString()); await answer();
      check(await saves() === 0 && (await card()).mobile !== num, '… ' + why + ': the card is left for the next opening'); await d.leave(); await opened(); check((await card()).mobile === num, '… which brings it up to date'); }
    await d.leave(); await d.elsewhere((db, copy, x, at) => { db['people/p14'].mobile = '0821234500'; db['people/p14']._at = at(0); }); await opened({ mode: 'refused', only: '^messages$' });
    check(await saves() === 0 && await d.page.evaluate(() => Store.quotaView()), '… a day the allowance is used up: nothing is saved'); d.quiet();
    await finish(d.s);

    // The photo on the card comes from the database a moment later: a no that arrives in between counts
    d = await device(TIM, Object.assign(seed(), { 'photos/p14': { data: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', updatedAt: '2026-12-01 09:00' } })); await d.leave(); await d.elsewhere((db, copy) => { [db, copy].forEach(b => { b['people/p14'].photo = 'v1'; }); });
    await d.page.evaluate(() => sessionStorage.setItem('__slowGet', '^photos/p14$')); await opened(); await d.page.evaluate(() => sessionStorage.removeItem('__slowGet'));
    { const held = await d.page.evaluate(() => (window.__fake.slowGets || []).length);
      await d.now((db, x, at) => { db['consents/yes14'].withdrawnAt = x[0]; db['consents/yes14']._at = at(0); const p = db['people/p14']; db[x[1]] = { firstName: p.firstName, lastName: p.lastName, preferredName: p.preferredName || '', ok: false, leader: false }; }, [today, CARD0]);
      await d.page.evaluate(() => window.__fake.letGet()); await wait(); check(held > 0 && bare(await card()) && await saves() === 0, what + ': a no that comes while their photo is still on its way counts: nothing is put back'); }
    await finish(d.s);

    // Members don't see each other (Settings → Who can see what): only their own card and the leaders', one by one
    d = await device(TIM, seed(true)); await d.leave(); await opened(); await d.leave(); await saysNo(); await d.page.evaluate(() => sessionStorage.setItem('__slow', '/share/p14$')); await opened(); await d.page.evaluate(() => sessionStorage.removeItem('__slow'));
    { const b = await saves(); await d.page.evaluate(() => window.__fake.confirm()); await wait(); check(b === 0 && bare(await card()) && await saves() === 0, what + ', cards followed one by one: the same'); }
    await d.leave(); await saysYes(); await d.page.evaluate(() => sessionStorage.setItem('__slow', '/share/' + 'p18$')); await opened(); await d.page.evaluate(() => sessionStorage.removeItem('__slow'));
    { const b = await saves(); await d.page.evaluate(() => window.__fake.confirm()); await wait(); check(b === 0 && (await card()).ok === true && await saves() === 1, '… and each of them is waited for'); }
    // What they do themselves never waits
    await d.leave(); await d.open({ part: '^consents$' }); await d.page.evaluate(([x, day]) => { Store.put('consents', Object.assign(JSON.parse(JSON.stringify(Store.get('consents', 'yes14'))), { withdrawnAt: day })); return (x === 'Care group' ? CareUI : LifeUI).sync('p14'); }, [purpose, today]); await d.s.settle();
    check(bare(await card()), what + ': a no they say on this phone is on their card at once, also before the answers have come');
    await d.page.evaluate(() => window.__answer()); await finish(d.s);
  }
  // "View as" and a shared computer
  d = await device(LINDA, church()); await d.leave(); await d.open();
  { const from = (await d.asked()).length; await d.page.evaluate(() => Store.preview('member')); await d.s.settle(); await d.page.waitForTimeout(300);
    check(await d.how('directory', from) === 'whole' && await d.how('names', from) === 'whole', '“View as” a member: both lists in full, as before'); } await finish(d.s);
  d = await device(TIM, church()); await d.leave(); await d.page.evaluate(() => localStorage.setItem('church_hub_shared_computer', '1')); await d.open(); await d.leave(); await d.open();
  check(await d.how('directory') === 'whole' && await d.how('names') === 'whole' && !(await d.listening()).some(x => x.since), 'a shared or public computer: both lists in full, every time'); await finish(d.s);

  console.log('Download only what changed – the Rector’s days away, and a Midweek Group’s leader:');
  { const P = roleOf('pastor'), pid = seedDocs()['roles/' + P].personId;
    const off = () => d.page.evaluate(() => Store.leave().requests.map(r => r.id));
    d = await device(P, church(x => { x['settings/church'].seniorPastorId = pid; for (let i = 0; i < 6; i++) x['away/made' + i] = { personId: 'p1' + i, from: '2030-01-01', to: '2030-01-02', _at: { seconds: Date.now() / 1000 - HOUR - i * 120 } }; }));
    await d.leave(); await d.open(); check(await d.how('away') === 'since' && (await off()).includes('made3'), 'the Rector’s second opening asks everyone’s days away only for what changed');
    await d.leave(); await d.elsewhere((db, copy, x, at) => { delete db['away/made3']; db['gone/away~made3'] = { c: 'away', id: 'made3', _at: at(0) }; }); await d.open();
    check(await d.how('away') === 'since' && !(await off()).includes('made3') && (await off()).includes('made4'), '… and days away taken back meanwhile are gone');
    // The Rector takes back somebody else's approved leave here: the note goes with it, for the phones that hold everyone's days away
    await finish(d.s);
    d = await device(P, church(x => { x['settings/church'].seniorPastorId = pid; x['roles/' + P].can = ['leave']; x['leaveRequests/back1'] = { staffId: 'p05', type: 'Annual', start: '2030-03-01', end: '2030-03-02', half: 'None', status: 'Approved', reason: '' }; x['away/back1'] = { personId: 'p05', from: '2030-03-01', to: '2030-03-02', _at: { seconds: Date.now() / 1000 - HOUR } }; }));
    await d.page.evaluate(() => { Store.leave().requests.find(r => r.id === 'back1').status = 'Cancelled'; Store.saveLeave('Took back leave'); }); await d.s.settle();
    { const db = await d.s.docsNow(); check(pid !== 'p05' && !db['away/back1'] && !!db['gone/away~back1'], 'the Rector takes back somebody else’s approved leave: the days away go, with the note that takes them off every other phone'); } await finish(d.s); }
  for (const [who, email, want] of [['who isn’t on the staff', TIM, 'whole'], ['who is a Roster coordinator', roleOf('rosters'), 'since']]) {
    const pid = seedDocs()['roles/' + email].personId;
    d = await device(email, church(x => { x['careGroups/lifeT'] = { name: 'Tuesday', type: 'life', leaderIds: [pid], memberIds: [pid] }; x['lifeLeaders/all'] = { ids: [pid] }; x['pickNames/p15'] = { firstName: 'Clare', lastName: 'Jacobs', _at: { seconds: Date.now() / 1000 - HOUR } }; x['pickNames/p16'] = { firstName: 'Megan', lastName: 'Jacobs', _at: { seconds: Date.now() / 1000 - 2 * HOUR } }; }));
    await d.leave(); await d.open(); check(await d.how('pickNames') === want && !(await d.listening()).some(x => x.list === 'goneStaff') === (want === 'whole'), 'a Midweek Group’s leader ' + who + ': every adult’s name ' + (want === 'whole' ? 'in full, as before (they may not read those deletion notes)' : 'only as it changed'));
    await finish(d.s);
  }

  console.log('Photos – asked for once for each version:');
  { const PIC = n => 'data:image/jpeg;base64,' + Buffer.from('photo ' + n).toString('base64'), withPhoto = () => church(x => { x['photos/' + LISTED] = { data: PIC(1), updatedAt: '2026-12-01 09:00' }; x['directory/' + LISTED].photo = 'v1'; x['people/' + LISTED].photo = 'v1'; });
    const ask = (d, id) => d.page.evaluate(async x => { const a = await Store.photo(x); return [a, window.__fake.serverGets['photos/' + x] || 0]; }, id || LISTED);
    d = await device(TIM, withPhoto()); await d.leave(); await d.open();
    check((await ask(d)).join() === [PIC(1), 1].join(), 'the first time a photo is shown it is asked for from the database'); check((await ask(d))[1] === 1, '… not again in the same visit');
    await d.leave(); await d.open(); check((await ask(d)).join() === [PIC(1), 0].join(), '… nor in the next visit: it comes from the device’s copy');
    await d.leave(); await d.elsewhere((db, copy, x, at) => { db['photos/' + x[0]] = { data: x[1], updatedAt: '2026-12-24 09:00' }; db['directory/' + x[0]].photo = 'v2'; db['directory/' + x[0]]._at = at(0); }, [LISTED, PIC(2)]);
    await d.open(); check((await ask(d)).join() === [PIC(2), 1].join(), 'a changed photo is asked for once more'); await d.leave(); await d.open(); check((await ask(d)).join() === [PIC(2), 0].join(), '… and then not again');
    await d.page.evaluate(x => { window.__fake.noCache = new RegExp('^photos/' + x); }, LISTED); check((await ask(d)).join() === [PIC(2), 1].join(), 'the browser threw the copy away: the database is asked'); await d.page.evaluate(() => { window.__fake.noCache = null; });
    const names = () => d.page.evaluate(() => Object.keys(localStorage).filter(k => k.indexOf('church_hub_photos:') === 0).map(k => [k, localStorage.getItem(k)]));
    check((await names()).length === 1 && (await names())[0][0].indexOf('church_hub_photos:demo-church-hub:' + TIM + ':p14:') === 0 && (await names())[0][1] === JSON.stringify({ [LISTED]: 'v2' }), 'the device keeps only whose photo and which version, for this church and this person');
    // Out of the directory: this device still holds the photo, and never shows it from there
    await d.now((db, id, at) => { delete db['directory/' + id]; db['gone/directory~' + id] = { c: 'directory', id, _at: at(0) }; }, LISTED);
    const out = await ask(d); check(out[0] === '' && out[1] > 1, 'someone taken out of the directory: their photo is not taken from the device’s copy – the database is asked, and refuses');
    await expected(d, new RegExp('^get photos/' + LISTED + '$'));
    await d.page.evaluate(() => Store.live.signOut()); await d.page.waitForSelector('.signin-card h1'); check((await names()).length === 0, 'signing out removes it'); await finish(d.s);
    d = await device(TIM, withPhoto()); await d.leave(); await d.page.evaluate(() => localStorage.setItem('church_hub_shared_computer', '1')); await d.open(); await ask(d); await d.leave(); await d.open();
    check((await ask(d))[1] === 1 && (await names()).length === 0, 'a shared or public computer: asked for in every visit, and nothing kept'); await finish(d.s); }

  /* ---------- the published roster on small pages, opened again (tests/app/roster-pages.js has the rest), and why everything was downloaded again ---------- */
  { console.log('Opened again – the roster pages, and why a full download happened:');
    const R = require(require('path').join(__dirname, '../../js/roster.js')), TIM = 'tim.jacobs@example.com', of = (d, c) => Object.keys(d).filter(k => k.startsWith(c + '/')).map(k => Object.assign({ id: k.slice(c.length + 1) }, d[k]));
    const paged = docs => { docs['rosterConfig/main'] = { draftsOn: true }; of(docs, 'assignments').forEach(a => { docs['assignments/' + a.id].state = 'published'; }); timed(docs);
      const mark = { seconds: Date.now() / 1000 - 1800 }, want = R.pagesWant(of(docs, 'assignments'), of(docs, 'services')); Object.keys(want).forEach(m => { docs['rosterPages/' + m] = { v: 1, t: want[m], _at: mark }; });
      docs['rosterPages/now'] = { v: 1, mark, months: Object.keys(want).sort(), full: mark, _at: mark }; return docs; };
    const roster = d => d.page.evaluate(() => Store.list('assignments').filter(a => a.brief).map(a => a.id + a.personId).sort().join()), asks = async d => (await d.listening()).filter(l => /^(assignments|rosterPages)$/.test(l.list)).map(l => l.list + (l.since ? ' since' : '')).sort().join();
    let d = await device(TIM, paged(seedDocs())); await d.still(); const first = await roster(d), how = await asks(d); check(first.length > 60 && how === 'assignments,assignments since,rosterPages', 'a member with the pages: their own places, the pages and what changed since (' + how + ')');
    for (const mode of ['copy, then refused', 'copy only']) {
      await d.leave(); await d.open({ mode, only: mode === 'copy only' ? '' : '^(assignments|rosterPages|messages|skills)' }); await d.page.waitForTimeout(400);
      check((await roster(d)) === first && !(await d.page.evaluate(() => window.__asked.some(a => a.list === 'assignments' && a.part && !a.since && a.n > 40))), (mode === 'copy only' ? 'the database can’t be reached' : 'the allowance used up') + ': the roster stands as this device last had it');
      d.quiet();
    }
    await d.leave(); await d.open(); check((await roster(d)) === first && (await asks(d)) === how, '…and at the next opening the pages again, never the whole list'); d.quiet(); await finish(d.s);

    // Each reason, once for each opening. What waits on the device and what went with the usage record, together
    const told = d => d.page.evaluate(() => { window.dispatchEvent(new Event('pagehide')); const out = {}, k = Object.keys(localStorage).find(x => /^church_hub_reads_day/.test(x)), o = JSON.parse(localStorage.getItem(k) || '{}');
      Object.values(o.p || {}).forEach(p => Object.values(p).forEach(x => Object.keys(x.y || {}).forEach(l => { out[l] = (out[l] || 0) + x.y[l]; }))); return out; });
    /** The next opening, with nothing counted before it. f: what happens elsewhere meanwhile. */
    const opening = async (d, o, f) => { await d.leave(); if (f) await d.elsewhere(f);
      await d.page.evaluate(() => { sessionStorage.setItem('__noUse', '1'); Object.keys(localStorage).filter(k => /^church_hub_reads_day/.test(k)).forEach(k => localStorage.removeItem(k)); }); await d.open(o); await d.still(); return JSON.stringify(await told(d)); };
    d = await device(LINDA, timed(seedDocs())); await d.still(); let y = await opening(d); check(y === '{}', 'an ordinary opening: no full download (' + y + ')');
    y = await opening(d, { skew: 15 * DAY }); check(y === '{"d":1}', '15 days later: 14 days (' + y + ')');
    y = await opening(d, { skew: 15 * DAY, fresh: true }); check(y === '{"n":1}', 'nothing remembered: a new device (' + y + ')');
    y = await opening(d, { skew: 15 * DAY }, (db, copy) => { ['people', 'details', 'skills', 'consents', 'families', 'directory', 'names', 'assignments', 'services', 'contacts', 'pickNames'].forEach(l => Object.keys(copy).filter(k => k.startsWith(l + '/')).slice(3).forEach(k => delete copy[k])); });
    check(y === '{"w":1}', 'most of the copy is missing: it looked wrong (' + y + ')');
    y = await opening(d, { skew: 15 * DAY }, db => { Object.keys(db).filter(k => /^roles\/linda/.test(k)).forEach(k => { db[k].role = 'pastor'; }); }); check(y === '{"r":1}', 'another role: that is the reason (' + y + ')');
    y = await opening(d, { mode: 'refused', skew: 31 * DAY }); check(y === '{}', 'refused, as the allowance ran out: not counted (' + y + ')'); d.quiet();
    await d.page.evaluate(() => localStorage.setItem('church_hub_shared_computer', '1')); await d.leave(); await d.elsewhere(db => { Object.keys(db).filter(k => /^appUse\//.test(k)).forEach(k => delete db[k]); }); await d.page.evaluate(() => sessionStorage.removeItem('__noUse')); await d.open(); await d.still();
    y = await d.page.evaluate(async () => { UsageRecord.flush(true); await new Promise(f => setTimeout(f, 500)); const out = {}; Object.keys(window.__fake.docs).filter(k => /^appUse\//.test(k)).forEach(k => Object.values(window.__fake.docs[k].days).forEach(x => Object.entries((x.q || {}).y || {}).forEach(([l, n]) => { out[l] = (out[l] || 0) + n; }))); return JSON.stringify(out); }); check(y === '{"c":1}', 'a shared or public computer: that is the reason (' + y + ')');   // every day of the record: the counts go under California's day, the visit under this computer's, and those differ for some hours each night
    check(await d.page.evaluate(() => !Object.keys(localStorage).some(k => /^church_hub_(left|roster_pages)/.test(k))), '…and no note about the last sign-in, nor about the pages, is left on it'); await finish(d.s);
    d = await device(LINDA, timed(seedDocs())); await d.still(); const as = r => d.page.evaluate(x => { Store.preview(x); }, r).then(() => d.page.waitForTimeout(1500)).then(() => d.still());
    await as('pastor'); y = await told(d); check(!y.v, 'View as, within half an hour of having the lists: Firebase doesn’t charge them again, so not counted (' + JSON.stringify(y) + ')'); await as('admin');
    await d.page.evaluate(() => { const now = Date.now; Date.now = () => now.call(Date) + 45 * 60000; }); await as('pastor'); y = await told(d); check(y.v === 1, '…later: View as is the reason (' + JSON.stringify(y) + ')'); await as('admin'); await finish(d.s); }
};
