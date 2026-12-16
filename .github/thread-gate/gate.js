// Thread Keeper merge gate.
// Decides whether a pull request may be merged, sets a "Thread gate" status
// (green or red) and keeps a red warning at the front of the PR title while
// it is blocked. Used by .github/workflows/thread-gate.yml through
// actions/github-script. The decide() part has no GitHub calls, so it can be tested.

const RED = '🔴 DO NOT MERGE';
const PREFIX_RE = /^🔴 DO NOT MERGE[^|]*\|\s*/u;
const CONTEXT = 'Thread gate';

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
// approved: true when the owner has approved the Architect's read
function decide(pr, depStates, approved) {
  const card = readCard(pr.body);
  const labels = (pr.labels || []).map((l) => String(l).toLowerCase());
  const reasons = [];

  if (labels.includes('do-not-merge')) reasons.push('marked do-not-merge');

  const needsRead = card.architectNeeded || labels.includes('architect-read-needed');
  if (needsRead && !approved) reasons.push('Architect read needed');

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

// Approval = the label "architect-approved", added by the repo owner or anyone
// with write access, or a comment "/architect-ok" from the repo owner.
async function isApproved(github, owner, repo, pr) {
  const labels = pr.labels.map((l) => l.name.toLowerCase());
  if (labels.includes('architect-approved')) return true;
  const comments = await github.paginate(github.rest.issues.listComments, {
    owner, repo, issue_number: pr.number, per_page: 100,
  });
  return comments.some((c) => c.user && c.user.login.toLowerCase() === owner.toLowerCase()
    && /^\s*\/architect-ok\b/im.test(c.body || ''));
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

async function gateOne(github, core, owner, repo, number) {
  const { data: pr } = await github.rest.pulls.get({ owner, repo, pull_number: number });
  if (pr.state !== 'open') return;
  const card = readCard(pr.body);
  const deps = await depStatesFor(github, owner, repo, card.dependsOn);
  const approved = await isApproved(github, owner, repo, pr);
  const result = decide({ title: pr.title, body: pr.body, labels: pr.labels.map((l) => l.name) }, deps, approved);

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
    try { await gateOne(github, core, owner, repo, n); }
    catch (e) { core.warning(`#${n}: ${e.message}`); }
  }
}

module.exports = { run, decide, readCard, PREFIX_RE };
