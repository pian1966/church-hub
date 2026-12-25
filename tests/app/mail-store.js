/* Church & Trellis – browser test, part: email to a group, the Store (js/store.js mail…; docs/ARCHITECTURE.md "Group email"). What happens when the
 * connection stumbles while an email is being put together: nobody is left out without a word, and nothing is deleted that the robot may
 * have begun. Who may do what in the database is tested in tests/rules.test.mjs. One part of tests/app.test.js (PARTS=mail-store). */
'use strict';
module.exports = async function (ctx) {
  const { check, finish, seedDocs, session } = ctx;
  console.log('Email to a group: when the connection stumbles:');
  const OFFICE = 'linda.pillay@example.com', ROSTERS = 'sipho.dlamini@example.com';
  const call = (s, what, send) => s.page.evaluate(([w, x]) => { Store.mailSwitchOn(); return Store[w](x).then(r => ({ ok: r }), e => ({ code: e.code })); }, [what, send]);
  const sends = d => Object.keys(d).filter(k => /^mailOut\//.test(k));
  let s = await session(OFFICE, seedDocs());
  await s.page.waitForFunction(() => !!window.__fake.docs['mailRoll/all'], null, { timeout: 20000 }); await s.settle();
  const docs = await s.docsNow(); await finish(s);
  const again = () => JSON.parse(JSON.stringify(docs)), SERVE = { subject: 'Made up', text: 'Hello', group: { kind: 'serving', id: '' } };

  // The look just before sending: a line that can't be reached is not a withdrawal
  s = await session(ROSTERS, again()); await s.settle(); await s.page.evaluate(() => Store.need('mailOut'));
  const two = await s.page.evaluate(() => Store.mailWho({ kind: 'serving', id: '' }).to.slice(0, 2).map(x => x.k.split('.')[0]));
  await s.page.evaluate(ids => { window.__fake.failGet = new RegExp('^consents/(' + ids.join('|') + ')$'); }, two);
  let r = await call(s, 'mailOwn', SERVE);
  check(r.code === 'failed' && !sends(await s.docsNow()).length, 'two people’s lines can’t be reached just before sending: the email isn’t sent, and nothing is written ' + JSON.stringify(r));
  await s.page.evaluate(() => { window.__fake.failGet = null; });
  await s.page.evaluate(id => { delete window.__fake.docs['consents/' + id]; }, two[0]);
  r = await call(s, 'mailOwn', SERVE);
  check(!!r.ok && r.ok.off === 1, 'a line the database refuses (it is gone): that person is left out, the others get it');
  await s.page.evaluate(() => { window.__fake.denied.length = 0; }); await finish(s);

  // The answer to the last step is lost, and the robot has begun the email in that moment (or not yet)
  for (const [email, what] of [[OFFICE, 'mailQueue'], [ROSTERS, 'mailOwn']]) for (const now of ['sending', 'waiting']) {
    s = await session(email, again()); await s.page.waitForTimeout(2500); await s.settle();
    await s.page.evaluate(now => { window.__fake.loseAnswer = ops => { const o = ops.filter(x => /^mailOut\/[^/]+$/.test(x.path) && x.data && x.data.status === 'waiting')[0]; if (!o) return false; window.__fake.docs[o.path].status = now; window.__fake.loseAnswer = null; return true; }; }, now);
    r = await call(s, what, SERVE); await s.settle(); const d = await s.docsNow(), id = sends(d).filter(k => k.split('/').length === 2)[0];
    check(r.code === 'unsure' && d[id].status === now && !d[id].tidied && sends(d).some(k => k.startsWith(id + '/to/')), what + ', the last answer lost and the email ' + now + ': the sender hears that we can’t tell, and its lists stay ' + JSON.stringify([r, d[id].status]));
    await finish(s);
  }
  // Stopped by somebody else before it was ready: its lists go, and the sender is told
  s = await session(OFFICE, again()); await s.page.waitForTimeout(2500); await s.settle();
  await s.page.evaluate(() => { window.__fake.afterApply = ops => { const o = ops.filter(x => /^mailOut\/[^/]+\/to\/0$/.test(x.path) && x.data)[0]; if (o) { window.__fake.docs[o.path.split('/').slice(0, 2).join('/')].status = 'stopped'; window.__fake.afterApply = null; } }; });
  r = await call(s, 'mailQueue', SERVE); await s.settle(); const d = await s.docsNow();
  check(r.code === 'stopped' && sends(d).length === 1 && d[sends(d)[0]].status === 'stopped', 'stopped by somebody else while it was put together: the sender is told, and nothing is left under it');
  await finish(s);
};
