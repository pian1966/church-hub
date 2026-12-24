// Thread Keeper merge gate.
// Decides whether a pull request may be merged, sets a "Thread gate" status
// (green or red) and keeps a red warning at the front of the PR title while
// it is blocked. Used by .github/workflows/thread-gate.yml through
// actions/github-script. The decide() part has no GitHub calls, so it can be tested.

const RED = '🔴 DO NOT MERGE';
const PREFIX_RE = /^🔴 DO NOT MERGE[^|]*\|\s*/u;
const CONTEXT = 'Thread gate';
// The label and a bare "/architect-ok" say nothing about which commit was read, so the gate notes the commit
// they were given for as a status of its own on that commit. A later commit does not have it.
const APPROVED = 'Architect approval';
const LABEL = 'architect-approved';

// Read the lines a Claude session writes in the PR description.
function readCard(body) {
  const text = body || '';
  const line = (name) => {
    const m = text.match(new RegExp('^\\s*[-*]?\\s*\\**' + name + '\\**\\s*:\\s*(.+)$', 'im'));
    return m ? m[1].trim() : '';
  };
  const depends = line('Depends on');
  return {
    thread: line('Thread'),
    dependsOn: [...depends.matchAll(/#(\d+)/g)].map((m) => Number(m[1])),
    architectNeeded: /^(needed|required|yes)\b/i.test(line('Architect read')),
  };
}

// pr: { title, body, labels: [names] }
// depStates: { 577: 'merged' | 'open' | 'closed' | 'missing' }
// approval: 'yes' (this very commit is approved), 'old' (only an earlier commit was) or 'no'
function decide(pr, depStates, approval) {
  const card = readCard(pr.body);
  const labels = (pr.labels || []).map((l) => String(l).toLowerCase());
  const reasons = [];

  if (labels.includes('do-not-merge')) reasons.push('marked do-not-merge');

  const needsRead = card.architectNeeded || labels.includes('architect-read-needed');
  if (needsRead && approval === 'old') reasons.push('changed since the Architect read');
  else if (needsRead && approval !== 'yes') reasons.push('Architect read needed');

  const unmerged = card.dependsOn.filter((n) => depStates[n] !== 'merged');
  if (unmerged.length) reasons.push('waiting for ' + unmerged.map((n) => '#' + n).join(', '));

  const cleanTitle = pr.title.replace(PREFIX_RE, '');
  const blocked = reasons.length > 0;
  const title = blocked ? `${RED} – ${reasons.join('; ')} | ${cleanTitle}` : cleanTitle;

  return {
    blocked,
    reasons,
    card,
    title,
    state: blocked ? 'failure' : 'success',
    description: (blocked ? 'Blocked: ' + reasons.join('; ') : 'Clear to merge (other checks still apply)').slice(0, 140),
  };
}

// What the owner's comments say about the commit `sha`:
//   "/architect-ok <commit>" approves that commit only (at least 7 characters of it);
//   a bare "/architect-ok" names no commit: it counts for the one it was given for (see APPROVED).
function commentsSay(comments, owner, sha) {
  let named = false, any = false;
  for (const c of comments) {
    if (!c.user || c.user.login.toLowerCase() !== owner.toLowerCase()) continue;
    for (const m of (c.body || '').matchAll(/^[ \t]*\/architect-ok\b[ \t]*`?([0-9a-f]{7,40})?\b/gim)) {
      any = true;
      if (m[1] && sha.startsWith(m[1].toLowerCase())) named = true;
    }
  }
  return { named, any };
}

// The commit that the event itself approves: the label just added, or a bare "/architect-ok" just written.
function approvedByEvent(event, payload, owner, headSha) {
  if (event === 'pull_request' && payload.action === 'labeled'
    && String(payload.label && payload.label.name).toLowerCase() === LABEL) return payload.pull_request.head.sha;
  if (event === 'issue_comment' && payload.comment && payload.comment.user
    && payload.comment.user.login.toLowerCase() === owner.toLowerCase()
    && /^[ \t]*\/architect-ok[ \t]*\r?$/im.test(payload.comment.body || '')) return headSha;
  return '';
}

// Approval counts for one commit. Anything pushed afterwards, also main brought in, needs it again.
async function approvalOf(github, owner, repo, pr, context) {
  const sha = pr.head.sha;
  const now = approvedByEvent(context.eventName, context.payload, owner, sha);
  if (now) {
    await github.rest.repos.createCommitStatus({
      owner, repo, sha: now, state: 'success', context: APPROVED, description: 'Approved for this commit',
    });
  }
  const comments = await github.paginate(github.rest.issues.listComments, {
    owner, repo, issue_number: pr.number, per_page: 100,
  });
  const said = commentsSay(comments, owner, sha);
  let yes = now === sha || said.named;
  if (!yes) {
    const statuses = await github.paginate(github.rest.repos.listCommitStatusesForRef, { owner, repo, ref: sha, per_page: 100 });
    yes = statuses.some((s) => s.context === APPROVED && s.state === 'success');
  }
  if (yes) return 'yes';
  const labelled = pr.labels.some((l) => l.name.toLowerCase() === LABEL);
  // A label left from an earlier commit comes off, so that it can be added again.
  if (labelled) {
    try { await github.rest.issues.removeLabel({ owner, repo, issue_number: pr.number, name: LABEL }); } catch (e) { /* already off */ }
  }
  return labelled || said.any ? 'old' : 'no';
}

async function depStatesFor(github, owner, repo, numbers) {
  const out = {};
  for (const n of numbers) {
    try {
      const { data } = await github.rest.pulls.get({ owner, repo, pull_number: n });
      out[n] = data.merged ? 'merged' : data.state; // 'open' or 'closed'
    } catch (e) {
      out[n] = 'missing';
    }
  }
  return out;
}

async function gateOne(github, core, owner, repo, number, context) {
  const { data: pr } = await github.rest.pulls.get({ owner, repo, pull_number: number });
  if (pr.state !== 'open') return;
  const card = readCard(pr.body);
  const deps = await depStatesFor(github, owner, repo, card.dependsOn);
  const approval = card.architectNeeded || pr.labels.some((l) => l.name.toLowerCase() === 'architect-read-needed')
    ? await approvalOf(github, owner, repo, pr, context) : 'no';
  const result = decide({ title: pr.title, body: pr.body, labels: pr.labels.map((l) => l.name) }, deps, approval);

  await github.rest.repos.createCommitStatus({
    owner, repo, sha: pr.head.sha, state: result.state, context: CONTEXT,
    description: result.description,
    target_url: `https://${owner}.github.io/thread-keeper/`,
  });
  if (result.title !== pr.title) {
    await github.rest.pulls.update({ owner, repo, pull_number: number, title: result.title });
  }
  core.info(`#${number}: ${result.description}`);
}

// Entry point for the workflow.
async function run({ github, context, core }) {
  const { owner, repo } = context.repo;
  const ev = context.eventName;
  let numbers = [];

  if (context.payload.pull_request) {
    numbers = [context.payload.pull_request.number];
  } else if (ev === 'issue_comment' && context.payload.issue.pull_request) {
    numbers = [context.payload.issue.number];
  }
  // After anything merges into main (push), on a timer, or by hand:
  // look again at every open PR, so ones that were waiting turn green.
  if (ev === 'push' || ev === 'schedule' || ev === 'workflow_dispatch') {
    const open = await github.paginate(github.rest.pulls.list, { owner, repo, state: 'open', per_page: 100 });
    numbers = open.map((p) => p.number);
  }
  for (const n of numbers) {
    try { await gateOne(github, core, owner, repo, n, context); }
    catch (e) { core.warning(`#${n}: ${e.message}`); }
  }
}

module.exports = { run, decide, commentsSay, approvedByEvent, readCard, PREFIX_RE };
