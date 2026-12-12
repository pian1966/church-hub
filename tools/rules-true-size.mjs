/*
 * Church & Trellis – the TRUE compiled size of the rules that are live (docs/architecture/handover/rules-room-plan.md section 2).
 * tools/rules-size.mjs only estimates it. Firebase hands back the compiled rules of the live release in two forms (V1 and V2);
 * the length of each is the true size. This asks for both and prints their sizes – and nothing else from Firebase's answers.
 *
 *   GOOGLE_APPLICATION_CREDENTIALS=<key file> node tools/rules-true-size.mjs <projectId>
 *
 * Safe by design (the log is public; .github/workflows/publish-rules.yml and rules-size.yml run it):
 * - The token asks only for https://www.googleapis.com/auth/firebase.readonly.
 * - It sends exactly two requests to the Rules service, both GET (READS below): no ruleset, no release, no :test.
 *   (Getting the token itself is one request to Google's sign-in service, as every Google tool makes.)
 * - It prints the two sizes, the ruleset's id and the release time – each checked to look like what it should be – and never the
 *   compiled rules, the token, the key or a whole answer. A refusal prints Firebase's status and message, masked as
 *   tools/rules-release-reason.mjs masks them.
 * - It always exits 0: a reading must never fail a publish.
 * The part that turns answers into a line is pure: summarise() (tests/rules-true-size.test.js).
 */
import { readFileSync } from 'node:fs';
import { createSign } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { mask } from './rules-release-reason.mjs';
import { tokens, BYTES_PER_TOKEN } from './rules-size.mjs';

export const SCOPE = 'https://www.googleapis.com/auth/firebase.readonly';
export const FORMS = ['V1', 'V2'];
/** The only two addresses this tool ever asks (GET). */
export function reads(projectId) {
  if (!/^[a-z][a-z0-9-]{4,29}$/.test(String(projectId))) throw new Error('not a Firebase project id');
  return FORMS.map(v => ({ form: v, url: 'https://firebaserules.googleapis.com/v1/projects/' + projectId
    + '/releases/cloud.firestore:getExecutable?executableVersion=FIREBASE_RULES_EXECUTABLE_' + v }));
}

const MAX = 300;
/** How many bytes a base64 text decodes to (without keeping the decoded rules). */
export const decodedLength = b64 => typeof b64 === 'string' && /^[A-Za-z0-9+/_-]*={0,2}$/.test(b64) ? Buffer.from(b64, 'base64').length : null;

/** One answer -> { form, bytes } or { form, refused: 'status message' } (masked, cut short). answer: { status, body (text) } or { error }. */
export function readOne(form, answer) {
  if (!answer || answer.error) return { form, refused: mask('request failed: ' + String(answer && answer.error || 'no answer')).slice(0, MAX) };
  let json = null;
  try { json = JSON.parse(answer.body); } catch (e) { /* not JSON */ }
  if (answer.status !== 200 || !json || json.error) {
    const err = json && json.error || {};
    const msg = [answer.status, err.status, err.message].filter(x => x !== undefined && x !== '').join(' ');
    return { form, refused: mask(msg || String(answer.status)).slice(0, MAX) };
  }
  const bytes = decodedLength(json.executable);
  if (bytes === null) return { form, refused: 'the answer had no compiled rules' };
  const ruleset = String(json.rulesetName || '').split('/').pop(), time = String(json.updateTime || '');
  return { form, bytes, ruleset: /^[\w-]{1,80}$/.test(ruleset) ? ruleset : '?', time: /^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(time) ? time : '?' };
}

/** Both answers and the checked-out rules' text -> { ok, line }. ok: at least one size was read. */
export function summarise(answers, rulesText) {
  const got = FORMS.map(f => readOne(f, answers[f]));
  const n = rulesText ? tokens(rulesText).length : 0, est = Math.round(n * BYTES_PER_TOKEN);
  const size = r => r.bytes !== undefined ? r.bytes + ' bytes' : 'not read (' + r.refused + ')';
  const read = got.filter(r => r.bytes !== undefined);
  if (!read.length) return { ok: false, line: 'true compiled size not read: ' + got.map(r => r.form + ' ' + size(r)).join('; ') };
  const [v1, v2] = got, first = read[0];
  const together = read.length === 2 ? v1.bytes + v2.bytes : null;
  const per = b => n ? (b / n).toFixed(3) : '?';
  return { ok: true, line: 'true compiled size: V1 ' + size(v1) + ', V2 ' + size(v2) + ', together ' + (together === null ? '?' : together)
    + '; ruleset ' + first.ruleset + ', released ' + first.time
    + ' | checked-out firestore.rules: ' + n + ' tokens, estimate ' + est + ' bytes'
    + ' | bytes per token: V1 ' + (v1.bytes !== undefined ? per(v1.bytes) : '?') + ', V2 ' + (v2.bytes !== undefined ? per(v2.bytes) : '?')
    + ', together ' + (together === null ? '?' : per(together)) };
}

const b64url = x => Buffer.from(x).toString('base64url');
/** A read-only access token for the key file. google-auth-library when it is there (firebase-tools brings it), else signed here. */
async function accessToken(keyFile) {
  try {
    const { GoogleAuth } = await import('google-auth-library');
    const client = await new GoogleAuth({ keyFile, scopes: [SCOPE] }).getClient();
    const t = await client.getAccessToken();
    return typeof t === 'string' ? t : t.token;
  } catch (e) {
    if (!/Cannot find (package|module)/.test(String(e && e.message))) throw e;
  }
  const key = JSON.parse(readFileSync(keyFile, 'utf8')), now = Math.floor(Date.now() / 1000);
  const aud = key.token_uri || 'https://oauth2.googleapis.com/token';
  const head = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = b64url(JSON.stringify({ iss: key.client_email, scope: SCOPE, aud, iat: now, exp: now + 600 }));
  const sig = createSign('RSA-SHA256').update(head + '.' + claim).sign(key.private_key).toString('base64url');
  const res = await fetch(aud, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: head + '.' + claim + '.' + sig }) });
  const j = await res.json().catch(() => ({}));
  if (!j.access_token) throw new Error('sign-in refused: ' + res.status + ' ' + (j.error || '') + ' ' + (j.error_description || ''));
  return j.access_token;
}

async function main() {
  const projectId = process.argv[2], keyFile = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  let rulesText = '';
  try { rulesText = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'); } catch (e) { /* no rules here */ }
  let list, token;
  try {
    list = reads(projectId);
    if (!keyFile) throw new Error('GOOGLE_APPLICATION_CREDENTIALS is not set');
    token = await accessToken(keyFile);
  } catch (e) {
    console.log('true compiled size not read: ' + mask(String(e && e.message || e)).slice(0, MAX));
    return;
  }
  const answers = {};
  for (const r of list) {
    try {
      const res = await fetch(r.url, { method: 'GET', headers: { Authorization: 'Bearer ' + token } });
      answers[r.form] = { status: res.status, body: await res.text() };
    } catch (e) { answers[r.form] = { error: String(e && e.message || e) }; }
  }
  console.log(summarise(answers, rulesText).line);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch(e => console.log('true compiled size not read: ' + mask(String(e && e.message || e)).slice(0, MAX))).finally(() => process.exit(0));
}
