/* Tests for tools/rules-true-size.mjs: what reaches the public log when the robot reads back the true compiled size of the rules.
 * Made-up answers only. Run: node tests/rules-true-size.test.js */
'use strict';
let fails = 0;
function ok(c, what) { if (!c) { fails++; console.log('  ✗ ' + what); } else console.log('  ✓ ' + what); }

(async () => {
  const S = await import('../tools/rules-true-size.mjs');
  const exe = n => Buffer.alloc(n, 7).toString('base64');
  const good = (n, more) => ({ status: 200, body: JSON.stringify(Object.assign({ executable: exe(n), language: 'FIREBASE_RULES',
    rulesetName: 'projects/demo-church/rulesets/abc-123', updateTime: '2026-12-12T09:59:01.123456Z', executableVersion: 'FIREBASE_RULES_EXECUTABLE_V1' }, more)) });
  const rules = "service cloud.firestore { match /x/{id} { allow read: if true; } }  // a comment\n";   // 21 tokens

  // Only the two GETs, built from a checked project id
  const r = S.reads('demo-church');
  ok(r.length === 2 && r.every(x => /^https:\/\/firebaserules\.googleapis\.com\/v1\/projects\/demo-church\/releases\/cloud\.firestore:getExecutable\?executableVersion=FIREBASE_RULES_EXECUTABLE_V[12]$/.test(x.url)),
    'exactly two addresses, both getExecutable (V1 and V2)');
  let threw = false; try { S.reads('x/../rulesets?'); } catch (e) { threw = true; }
  ok(threw && S.SCOPE === 'https://www.googleapis.com/auth/firebase.readonly', 'a strange project id is refused; the scope is read-only');

  // Both forms
  const both = S.summarise({ V1: good(200000), V2: good(150000) }, rules);
  ok(both.ok && both.line.startsWith('true compiled size: V1 200000 bytes, V2 150000 bytes, together 350000; ruleset abc-123, released 2026-12-12T09:59:01.123456Z'), 'both forms: ' + both.line);
  ok(/checked-out firestore\.rules: 21 tokens, estimate 113 bytes \| bytes per token: V1 9523\.810, V2 7142\.857, together 16666\.667$/.test(both.line), 'with the tokens, the estimate and each true figure per token');
  ok(!/AAAA|BwcH|executable|FIREBASE_RULES/.test(both.line), 'nothing of the compiled rules or the rest of the answer is printed');

  // One missing
  const one = S.summarise({ V1: good(1000), V2: { status: 404, body: JSON.stringify({ error: { code: 404, message: 'Executable not found.', status: 'NOT_FOUND' } }) } }, rules);
  ok(one.ok && /^true compiled size: V1 1000 bytes, V2 not read \(404 NOT_FOUND Executable not found\.\), together \?;/.test(one.line) && /V2 \?, together \?$/.test(one.line), 'one form missing: ' + one.line);

  // An error answer for both
  const den = { status: 403, body: JSON.stringify({ error: { code: 403, message: 'The caller does not have permission', status: 'PERMISSION_DENIED' } }) };
  const none = S.summarise({ V1: den, V2: { error: 'getaddrinfo ENOTFOUND firebaserules.googleapis.com' } }, rules);
  ok(!none.ok && none.line === 'true compiled size not read: V1 not read (403 PERMISSION_DENIED The caller does not have permission); V2 not read (request failed: getaddrinfo ENOTFOUND firebaserules.googleapis.com)', 'refused: ' + none.line);
  ok(!S.summarise({}, rules).ok && !S.summarise({ V1: { status: 200, body: 'not json' }, V2: { status: 200, body: '{"executable":"%%%"}' } }, rules).ok, 'no answer, or an answer that is not what was asked for: not read');

  // An email address (and a token) in a message: masked
  const leak = { status: 403, body: JSON.stringify({ error: { code: 403, status: 'PERMISSION_DENIED',
    message: 'Permission denied for robot-key@demo-church.iam.gserviceaccount.com (Bearer ya29.a0secretsecret)' } }) };
  const masked = S.summarise({ V1: leak, V2: leak }, rules);
  ok(!/@|ya29|secretsecret/.test(masked.line) && /\[email\]/.test(masked.line) && /Bearer \[token\]/.test(masked.line), 'an email address and a token in a message are masked: ' + masked.line);

  // Odd values in an answer never reach the log as they are
  const odd = S.summarise({ V1: good(10, { rulesetName: 'projects/p/rulesets/<script>robot@x.org', updateTime: 'yesterday, by robot@x.org' }), V2: good(10) }, rules);
  ok(odd.ok && /ruleset \?, released \?/.test(odd.line) && !/@|script|yesterday/.test(odd.line), 'a ruleset id or time that does not look like one is shown as ?');
  ok(S.summarise({ V1: good(10), V2: good(10) }, '').line.includes('0 tokens') , 'with no rules file, the sizes are still printed');

  // The rules lab workflow can only ever touch the lab: it must not read the church's settings or key, nor name any other project
  // (the emulator's made-up "demo-" projects are fine: they never leave the runner). Reads the file as it is; nothing is run.
  const lab = require('fs').readFileSync(require('path').join(__dirname, '..', '.github', 'workflows', 'rules-lab.yml'), 'utf8');
  const LAB = 'church-trellis-rules-lab', code = lab.split('\n').filter(l => !/^\s*#/.test(l)).join('\n');
  ok(!/firebase-config|CHURCH_HUB_FIREBASE|FIREBASE_RULES_KEY/.test(lab), 'rules-lab.yml never mentions the church\'s settings file or key');
  const ids = [];
  code.replace(/--project[= ]+["']?([\w-]+)/g, (m, id) => ids.push(id));
  code.replace(/rules-true-size\.mjs\s+["']?([\w-]+)/g, (m, id) => ids.push(id));
  code.replace(/projects\/([\w-]+)/g, (m, id) => ids.push(id));
  code.replace(/projectId["']?\s*[:=]\s*["']?([\w-]+)/g, (m, id) => ids.push(id));
  ok(ids.includes(LAB) && ids.every(id => id === LAB || /^demo-/.test(id)), 'rules-lab.yml names no project but ' + LAB + ' (or a demo- one): ' + ids.join(', '));
  ok(code.split('\n').filter(l => /firebase deploy/.test(l)).every(l => l.includes('--project ' + LAB)) && /firebase deploy/.test(code), 'every deploy in rules-lab.yml is to ' + LAB);

  console.log(fails ? fails + ' failed' : 'All rules true size tests passed');
  process.exit(fails ? 1 : 0);
})();
