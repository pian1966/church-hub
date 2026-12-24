/* Tests for .github/thread-gate/gate.js (Thread Keeper's merge gate). Run: node tests/thread-gate.test.js */
'use strict';
const { run, decide, commentsSay, approvedByEvent } = require('../.github/thread-gate/gate.js');
let fails = 0;
function ok(c, what) { if (!c) { fails++; console.log('  ✗ ' + what); } else console.log('  ✓ ' + what); }

const body = 'Does the thing.\n\nThread: find-group-opus\nDepends on: #578\nArchitect read: needed\n';
let r = decide({ title: 'Find a group rules', body, labels: [] }, { 578: 'open' }, 'no');
ok(r.blocked && r.title === '🔴 DO NOT MERGE – Architect read needed; waiting for #578 | Find a group rules', 'red title while read needed and #578 open');
r = decide({ title: r.title, body, labels: [] }, { 578: 'merged' }, 'no');
ok(r.blocked && r.reasons.join() === 'Architect read needed', 'still red once #578 merges, until approved');
r = decide({ title: r.title, body, labels: [] }, { 578: 'merged' }, 'yes');
ok(!r.blocked && r.title === 'Find a group rules' && r.state === 'success', 'approved: green and the warning comes off the title');
r = decide({ title: 'X', body: '', labels: ['architect-read-needed', 'do-not-merge'] }, {}, 'no');
ok(r.reasons.join('|') === 'marked do-not-merge|Architect read needed', 'labels work as well as the description');
r = decide({ title: 'Wording fix', body: 'nothing special', labels: [] }, {}, 'no');
ok(!r.blocked && r.title === 'Wording fix', 'a pull request without the lines is left alone');
r = decide({ title: 'Y', body: '**Architect read:** not needed\n- **Depends on:** #1 and #2', labels: [] }, { 1: 'merged', 2: 'closed' }, 'no');
ok(r.reasons.join() === 'waiting for #2', 'bold lines read; "not needed" is not a block; a closed-unmerged dependency still blocks');
ok(r.description.length <= 140, 'status text within GitHub\'s 140 characters');

r = decide({ title: 'Z', body: 'Architect read: needed', labels: [] }, {}, 'old');
ok(r.blocked && r.reasons.join() === 'changed since the Architect read', 'approved for an earlier commit only: locked, and it says why');

// An approval counts for one commit.
const A = 'a1b2c3d4e5f60718293a4b5c6d7e8f9001122334', B = 'b' + A.slice(1);
const by = (login, text) => ({ user: { login }, body: text });
ok(commentsSay([by('pian1966', 'Safe to merge.\n\n/architect-ok ' + A)], 'pian1966', A).named, 'a comment naming this commit approves it');
ok(commentsSay([by('pian1966', '/architect-ok ' + A.slice(0, 8))], 'pian1966', A).named, 'the short form of the commit will do');
ok(!commentsSay([by('pian1966', '/architect-ok ' + A)], 'pian1966', B).named, 'it does not approve another commit');
ok(!commentsSay([by('someone', '/architect-ok ' + A)], 'pian1966', A).any, 'only the owner\'s account counts');
ok(!commentsSay([by('pian1966', '/architect-ok')], 'pian1966', A).named, 'a bare comment names no commit');
ok(approvedByEvent('issue_comment', { comment: by('pian1966', '/architect-ok') }, 'pian1966', A) === A, 'a bare comment approves the commit it was written for');
ok(approvedByEvent('issue_comment', { comment: by('pian1966', '/architect-ok ' + A) }, 'pian1966', B) === '', 'a comment naming a commit never approves the latest one instead');
ok(approvedByEvent('issue_comment', { comment: by('someone', '/architect-ok') }, 'pian1966', A) === '', 'a stranger\'s comment approves nothing');

// The whole gate, against a small stand-in for GitHub.
async function whole() {
  const pr = { number: 5, state: 'open', title: 'T', body: 'Architect read: needed', labels: [], head: { sha: A } };
  const comments = [], statuses = [];
  const rest = {
    pulls: { get: async () => ({ data: pr }), update: async (o) => { pr.title = o.title; } },
    issues: { listComments: 'comments', removeLabel: async () => { pr.labels = []; } },
    repos: { listCommitStatusesForRef: 'statuses', createCommitStatus: async (o) => { statuses.unshift(o); } },
  };
  const github = { rest, paginate: async (what, o) => (what === 'comments' ? comments : statuses.filter((s) => s.sha === o.ref)) };
  const core = { info() {}, warning(m) { ok(false, m); } };
  const go = (eventName, payload) => run({ github, core, context: { repo: { owner: 'pian1966', repo: 'x' }, eventName, payload } });
  const gate = () => statuses.find((s) => s.context === 'Thread gate' && s.sha === pr.head.sha).state;
  const event = (action, label) => go('pull_request', { action, label, pull_request: { number: 5, head: { sha: pr.head.sha } } });

  await event('opened');
  ok(gate() === 'failure', 'whole gate: locked when opened');
  pr.labels = [{ name: 'architect-approved' }];
  await event('labeled', { name: 'architect-approved' });
  ok(gate() === 'success' && pr.title === 'T', 'whole gate: the label unlocks it');
  await event('edited');
  ok(gate() === 'success', 'whole gate: and it stays unlocked while nothing changes');
  pr.head.sha = B;
  await event('synchronize');
  ok(gate() === 'failure' && /changed since the Architect read/.test(pr.title), 'whole gate: a new commit locks it again');
  ok(pr.labels.length === 0, 'whole gate: and the old label comes off');
  comments.push(by('pian1966', '/architect-ok ' + B));
  await go('issue_comment', { issue: { number: 5, pull_request: {} }, comment: comments[0] });
  ok(gate() === 'success' && pr.title === 'T', 'whole gate: a comment naming the new commit unlocks it');
}

// The workflow must not use pull_request_target: GitHub refuses to start it on a public repository (startup failure,
// the required check then never reports and the pull request can never merge).
const yml = require('fs').readFileSync(require('path').join(__dirname, '..', '.github', 'workflows', 'thread-gate.yml'), 'utf8');
ok(!/^\s*pull_request_target\s*:/m.test(yml), 'the workflow uses pull_request, not pull_request_target');
ok(/^\s*pull_request\s*:/m.test(yml), 'the workflow starts on every pull request');

whole().catch((e) => ok(false, e.stack)).then(() => {
  console.log(fails ? fails + ' failed' : 'All thread gate tests passed');
  process.exit(fails ? 1 : 0);
});
