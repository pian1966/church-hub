/* Tests for .github/thread-gate/gate.js (Thread Keeper's merge gate). Run: node tests/thread-gate.test.js */
'use strict';
const { decide } = require('../.github/thread-gate/gate.js');
let fails = 0;
function ok(c, what) { if (!c) { fails++; console.log('  ✗ ' + what); } else console.log('  ✓ ' + what); }

const body = 'Does the thing.\n\nThread: find-group-opus\nDepends on: #578\nArchitect read: needed\n';
let r = decide({ title: 'Find a group rules', body, labels: [] }, { 578: 'open' }, false);
ok(r.blocked && r.title === '🔴 DO NOT MERGE – Architect read needed; waiting for #578 | Find a group rules', 'red title while read needed and #578 open');
r = decide({ title: r.title, body, labels: [] }, { 578: 'merged' }, false);
ok(r.blocked && r.reasons.join() === 'Architect read needed', 'still red once #578 merges, until approved');
r = decide({ title: r.title, body, labels: [] }, { 578: 'merged' }, true);
ok(!r.blocked && r.title === 'Find a group rules' && r.state === 'success', 'approved: green and the warning comes off the title');
r = decide({ title: 'X', body: '', labels: ['architect-read-needed', 'do-not-merge'] }, {}, false);
ok(r.reasons.join('|') === 'marked do-not-merge|Architect read needed', 'labels work as well as the description');
r = decide({ title: 'Wording fix', body: 'nothing special', labels: [] }, {}, false);
ok(!r.blocked && r.title === 'Wording fix', 'a pull request without the lines is left alone');
r = decide({ title: 'Y', body: '**Architect read:** not needed\n- **Depends on:** #1 and #2', labels: [] }, { 1: 'merged', 2: 'closed' }, false);
ok(r.reasons.join() === 'waiting for #2', 'bold lines read; "not needed" is not a block; a closed-unmerged dependency still blocks');
ok(r.description.length <= 140, 'status text within GitHub\'s 140 characters');

// The workflow must not use pull_request_target: GitHub refuses to start it on a public repository (startup failure,
// the required check then never reports and the pull request can never merge).
const yml = require('fs').readFileSync(require('path').join(__dirname, '..', '.github', 'workflows', 'thread-gate.yml'), 'utf8');
ok(!/^\s*pull_request_target\s*:/m.test(yml), 'the workflow uses pull_request, not pull_request_target');
ok(/^\s*pull_request\s*:/m.test(yml), 'the workflow starts on every pull request');

console.log(fails ? fails + ' failed' : 'All thread gate tests passed');
process.exit(fails ? 1 : 0);
