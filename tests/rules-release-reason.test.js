/* Tests for tools/rules-release-reason.mjs: what reaches the public log when Firebase refuses to publish the rules.
 * Run: node tests/rules-release-reason.test.js */
'use strict';
let fails = 0;
function ok(c, what) { if (!c) { fails++; console.log('  ✗ ' + what); } else console.log('  ✓ ' + what); }

(async () => {
  const R = await import('../tools/rules-release-reason.mjs');
  const T = '[2026-12-11T17:08:52.123Z] ';
  const U = 'https://firebaserules.googleapis.com/v1/projects/demo-church/';
  const log = [
    T + '> authorizing via GOOGLE_APPLICATION_CREDENTIALS robot-key@demo-church.iam.gserviceaccount.com',
    T + '>>> [apiv2][query] POST ' + U + 'rulesets [none]',
    T + '>>> [apiv2][body] POST ' + U + 'rulesets [omitted]',
    T + '<<< [apiv2][status] POST ' + U + 'rulesets 200',
    T + '<<< [apiv2][body] POST ' + U + 'rulesets {"name":"projects/demo-church/rulesets/abc","source":{"files":[{"content":"' + 'x'.repeat(5000) + '"}]}}',
    T + '>>> [apiv2][(partial)header] PATCH ' + U + 'releases/cloud.firestore x-goog-user-project=demo-church',
    T + '>>> [apiv2][body] PATCH ' + U + 'releases/cloud.firestore {"release":{"name":"projects/demo-church/releases/cloud.firestore"}}',
    T + '<<< [apiv2][status] PATCH ' + U + 'releases/cloud.firestore 400',
    T + '<<< [apiv2][body] PATCH ' + U + 'releases/cloud.firestore {"error":{"code":400,"message":"Ruleset exceeds the compiled size limit (asked by robot-key@demo-church.iam.gserviceaccount.com)","status":"INVALID_ARGUMENT"}}',
    T + '*** [apiv2] error from fetch(' + U + 'releases, {"headers":{"Authorization":"Bearer ya29.a0AfH6SMBsecretsecret"}}): socket hang up',
    T + '<<< [apiv2][status] POST ' + U + 'releases 409',
    T + '<<< [apiv2][body] POST ' + U + 'releases {"error":{"code":409,"message":"Release projects/demo-church/releases/cloud.firestore already exists.","status":"ALREADY_EXISTS"}}',
    T + '<<< [apiv2][status] GET https://firestore.googleapis.com/v1/projects/demo-church/databases 200',
    T + '{"type":"service_account","private_key":"-----BEGIN PRIVATE KEY-----\\nMIIEv\\n-----END PRIVATE KEY-----\\n","client_email":"robot-key@demo-church.iam.gserviceaccount.com"}'
  ].join('\n');
  const list = R.reasons(log);
  const all = list.map(x => x.text).join('\n');
  ok(list.length === 6, 'only the rules service\'s status and answer lines are kept (' + list.length + ')');
  ok(!/@/.test(all) && !/ya29|Bearer|PRIVATE KEY|Authorization|private_key|client_email/.test(all), 'no email address, token, key or header reaches the output');
  ok(!/error from fetch|\(partial\)header|>>>/.test(all), 'request lines (options, headers, bodies sent) are never printed');
  ok(list.every(x => x.text.length <= 604), 'each line is cut to 600 characters (the ruleset answer carries the whole rules file)');
  const r = R.firstRefusal(list);
  ok(r && r.status === 400 && r.method === 'PATCH' && /releases\/cloud\.firestore$/.test(r.url), 'the first refusal is the release update (PATCH 400), not the 409 that firebase-tools shows');
  ok(r && /^Ruleset exceeds the compiled size limit \(asked by \[email\]\)$/.test(r.message), 'its message is Firebase\'s own words, with the email masked: ' + (r && r.message));
  ok(R.firstRefusal(R.reasons(T + '<<< [apiv2][status] PATCH ' + U + 'releases/cloud.firestore 200')) === null, 'nothing refused: no refusal reported');
  ok(R.mask('key ' + 'A'.repeat(120)) === 'key [long value]' && R.mask('a.b@c.org') === '[email]', 'long values and emails are masked');
  console.log(fails ? fails + ' failed' : 'All rules release reason tests passed');
  process.exit(fails ? 1 : 0);
})();
