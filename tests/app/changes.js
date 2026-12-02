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
  let r = await stats();
  check(r.stamps === true && !(r.changedOnly || []).length, 'with the newer rules in place, the first opening loads every list in full');

  // The Administrator's app gives records saved before _at existed their change time (here an hour ago, by the test's clock)
  await s.page.evaluate(() => Store.live.stampOld());
  await s.page.waitForFunction(() => Object.keys(window.__fake.docs).filter(k => /^(people|details|families|skills)\/[^/]+$/.test(k)).every(k => window.__fake.docs[k]._at), null, { timeout: 20000 });
  await s.settle(); await s.page.evaluate(() => { window.__fake.clock = 0; });
  let docs = await s.docsNow();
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
};
