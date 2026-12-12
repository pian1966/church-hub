/*
 * Church & Trellis – why Firebase refused to publish the rules (used by .github/workflows/publish-rules.yml).
 * firebase-tools tries to update the release, and when that fails for any reason it tries to create one and prints only that
 * second answer ("409 ... already exists"). With --debug it writes every request's status and answer to its log. This reads such
 * a log and prints ONLY Firebase's own status and answer lines for the rules service (releases, rulesets, :test), each cut short,
 * with email addresses and anything that looks like a token or key masked. The log is public: lines that could hold request options
 * or headers ("error from fetch(...)", "[(partial)header]", ">>> ... [body]") are never printed.
 * Run: node tools/rules-release-reason.mjs <debug-log-file>       (tests/rules-release-reason.test.js)
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const MAX = 600;
const RULES = /https:\/\/firebaserules\.googleapis\.com\/\S*(\/releases|\/rulesets|:test)\S*/;

/** Hide anything that must not reach a public log. */
export function mask(s) {
  return s
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[email]')
    .replace(/ya29\.[\w.-]+/g, '[token]')
    .replace(/Bearer\s+[\w.-]+/gi, 'Bearer [token]')
    .replace(/-----BEGIN[\s\S]*?(-----END[^-]*-----|$)/g, '[key]')
    .replace(/"(private_key|private_key_id|client_secret|refresh_token|access_token|id_token|client_id)"\s*:\s*"[^"]*"/g, '"$1":"[hidden]"')
    .replace(/[A-Za-z0-9_\-]{80,}/g, '[long value]');
}

/** The lines worth printing, in order: [{ method, url, status }] and [{ method, url, body }], masked and cut short. */
export function reasons(log) {
  const out = [];
  for (const raw of log.split('\n')) {
    const m = raw.match(/<<< \[apiv2\]\[(status|body)\] (GET|POST|PATCH|PUT|DELETE) (\S+) ?(.*)$/);
    if (!m || !RULES.test(m[3])) continue;
    const url = m[3].replace(/\?.*$/, '');
    const line = mask(m[1] + ' ' + m[2] + ' ' + url + ' ' + m[4]);
    out.push({ kind: m[1], method: m[2], url, text: line.length > MAX ? line.slice(0, MAX) + ' ...' : line, status: m[1] === 'status' ? Number(m[4]) : null });
  }
  return out;
}

/** The first refused request: its status and Firebase's message (from the answer that follows it). */
export function firstRefusal(list) {
  const i = list.findIndex(x => x.kind === 'status' && x.status >= 400);
  if (i < 0) return null;
  const s = list[i], body = list.slice(i + 1).find(x => x.kind === 'body' && x.method === s.method && x.url === s.url);
  let message = '';
  if (body) {
    const j = body.text.indexOf('{');
    try { message = JSON.parse(body.text.slice(j)).error.message || ''; }
    catch (e) { const mm = body.text.match(/"message"\s*:\s*"((?:[^"\\]|\\.)*)"/); message = mm ? mm[1] : ''; }
  }
  return { status: s.status, method: s.method, url: s.url, message: mask(message).slice(0, MAX) };
}

// Only when run as a command (tools/rules-true-size.mjs imports mask from here)
if (process.argv[1] === fileURLToPath(import.meta.url) && process.argv[2]) {
  const list = reasons(readFileSync(process.argv[2], 'utf8'));
  console.log('Firebase rules service, every answer (status and body, each cut to ' + MAX + ' characters):');
  list.forEach(x => console.log('  ' + x.text));
  if (!list.length) console.log('  (none found in the debug log)');
  const r = firstRefusal(list);
  // GitHub shows this on the run's summary page; a newline or % would break the annotation
  const esc = t => String(t).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
  if (r) console.log('::error title=Firebase refused the release::' + esc(r.status + ' ' + r.method + ' ' + r.url.replace(/^https:\/\/firebaserules\.googleapis\.com\/v1\//, '') + ' - ' + (r.message || '(no message)')));
  else console.log('::error title=Firebase refused the release::no refused request found in the debug log');
}
