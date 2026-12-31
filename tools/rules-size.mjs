/*
 * Church & Trellis – how big firestore.rules is once Firebase compiles it (an estimate).
 * Firebase refuses to make rules live when "Total size of compiled executables must be smaller than 256000 bytes" (seen
 * 11 Dec 2026: 260,373 bytes). Nothing offline reports that size, so it is estimated from that one real figure: comments and
 * indentation don't count, code does – 48,450 tokens made 260,373 bytes, about 5.374 bytes a token (0.147.0, which published,
 * comes out at about 218,000; every refused version above 259,000).
 * tests/access.test.js does not count from that old figure any more but from the last TRUE one (rules-room-4, 24 Dec 2026): TRUE_AT below, the
 * tokens and the bytes (form V1) that the last "Publish database rules" run on main printed as "true compiled size". figure() adds 6.0 bytes
 * for each token more than that, or takes 4.7 off for each token fewer (the Architect's cautious rates), and the test keeps it at or under
 * 247,000. Tokens do not weigh the same: a name is about 9 bytes once compiled and a dot about 7, a bracket or a comma almost nothing.
 * rules-room-4 took out 368 names and 376 dots and put in 376 brackets, so it saved 17 bytes for each token fewer. EVERY pull request that changes firestore.rules sets TRUE_AT from the last such run on main (docs/RULES-AUTOPUBLISH.md).
 * The Rules lab, which reads the true size of the pull request's own rules, stays the judge.
 *
 *   node tools/rules-size.mjs [file]                 tokens, the estimate and the test's figure (default: firestore.rules)
 *   node tools/rules-size.mjs --expand [file] [out]  the file with every call of the shared helpers named in EXPAND put back as
 *                                                    the text it stands for (the helper's own body, its arguments filled in), and
 *                                                    those helpers' definitions taken out; prints its tokens
 *   node tools/rules-size.mjs --same a b             do a and b have the same tokens (comments, blank lines and spacing ignored)?
 *   node tools/rules-size.mjs --check old [new]      expand both (EXPAND helpers back to their bodies, their definitions out) and
 *                                                    compare: the same tokens means new decides exactly as old
 *   node tools/rules-size.mjs --parts [file]         tokens and the estimate for each part between its "// ---------- name ----------"
 *                                                    markers (match /messages on its own line), largest first, and the total
 * The proof for 0.149.3: node tools/rules-size.mjs --check <(git show 11a3198:firestore.rules) firestore.rules
 * The proof for 0.152.1 (rules-room-1b): node tools/rules-size.mjs --check <(git show 4d30a43:firestore.rules) firestore.rules
 * The proof for 0.160.18 (rules-room-3): node tools/rules-size.mjs --check <(git show c06e1e8:firestore.rules) firestore.rules
 * The proof for rules-room-4 (nd, nowMs): node tools/rules-size.mjs --check <(git show e7ed283c:firestore.rules) firestore.rules
 * The proof for library-stars-simpler part B (nd in the Library's reviews and stars): node tools/rules-size.mjs --check <(git show c4ebe111:firestore.rules) firestore.rules
 * The proof for leader-message (nd in Messages, before its new lines): node tools/rules-size.mjs --check <(git show 6dc51325:firestore.rules)
 *   against those same rules with only the shortenings (nd in eleven places of match /messages, msgRef and answered folded in, careOf twice)
 *   --check also reads a path segment written as $('name') as the plain segment name (the same address: pettyRef('books', id) is
 *   /databases/$(database)/documents/books/$(id)). A helper folded into its one caller is in EXPAND too: in the old file its calls are
 *   put back as its body, which is what the new file has written in.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const BYTES_PER_TOKEN = 260373 / 48450;
// The last true reading: "Publish database rules" on main, run 52981928587 (31 Dec 2026, pull request 816). Set both from the last run on
// main in every pull request that changes firestore.rules.
export const TRUE_AT = { tokens: 46671, bytes: 243076 };
/** The figure tests/access.test.js keeps at or under 247,000: the last true size, plus 6.0 bytes for each token since, or less 4.7 for each gone. */
export const figure = (n, from = TRUE_AT) => Math.round(from.bytes + (n - from.tokens) * (n > from.tokens ? 6.0 : 4.7));
// The shared helpers that save size (0.149.3: the first six are new; manager() and churchSettings() are older and now used where their bodies were
// written out). Each stands for its body, word for word.
export const EXPAND = ['okStr', 'onlyKeys', 'keysOnly', 'okReqStr', 'okLen', 'pettyNoOks', 'manager', 'churchSettings',
  // 0.152.1 (rules-room-1b). Folded into their one caller (they are in the old file only): inBody, seniorId, posterChanges,
  // othersChange. One-collection addresses replaced by pettyRef (old file only): bodyRef, archiveRef, listingRef, periodRef, bookPath,
  // bookRef, ratingsPath, pettyEntryRef. pettyRef, the address of any record (unchanged; Messages uses it too). personRef and turnData
  // (unchanged) now also where their bodies were written out, as are mine, rosterer, leaveAll and rector (keeper() calls rector()).
  // And the helpers written inside one block: offerLead (serveOffers), adminWrites and smallWrite (roles), keepsLeaders (careGroups),
  // noteOurs (declineNotes), pettyOkState and pettyNewAsk (pettyEntries), writtenNow (bookReviews), mailedOk (eventSignups); okSignup
  // (eventSignups) now reads the block's own id instead of being passed it.
  'inBody', 'seniorId', 'posterChanges', 'othersChange', 'bodyRef', 'archiveRef', 'listingRef', 'periodRef', 'bookPath', 'bookRef',
  'ratingsPath', 'pettyEntryRef', 'pettyRef', 'personRef', 'turnData', 'mine', 'rosterer', 'leaveAll', 'rector',
  'offerLead', 'adminWrites', 'smallWrite', 'keepsLeaders', 'noteOurs', 'pettyOkState', 'pettyNewAsk', 'okSignup',
  'writtenNow', 'mailedOk',
  // one-shape-notes-1: Messages' two copies of pettyRef, folded into it (old file only): itemRef, msgGroupRef. The addresses written out
  // in Messages, the reminder robot's records and Pastoral care now go through pettyRef too (three in Messages stay written out).
  'itemRef', 'msgGroupRef',
  // 0.160.18 (rules-room-3): checks written out in about 160 places, now written once on the database level; unchanged is inside
  // pettyEntries. eventRef and pettyLevel moved into the one block that uses each, their text as it was.
  'listUpTo', 'between', 'rec', 'recAfter', 'mineOld', 'mineNew', 'changed', 'okNewStr', 'textLike', 'listedIn', 'kept', 'unchanged',
  'eventRef', 'pettyLevel',
  // rules-room-4: the record as it becomes and the server's time in milliseconds, in the parts no watched path passes.
  'nd', 'nowMs',
  // leader-message: the address and the look-up of the message being answered, folded into mayDirect, their one caller (old file only); careOf
  // (unchanged) now also where its body was written out in mayWriteTo.
  'msgRef', 'answered', 'careOf'];

/** The text with // comments (outside quotes) taken out. */
export function uncomment(text) {
  let out = '', i = 0;
  while (i < text.length) {
    const c = text[i];
    if (c === "'" || c === '"') { const j = text.indexOf(c, i + 1); out += text.slice(i, j + 1); i = j + 1; }
    else if (c === '/' && text[i + 1] === '/') { const j = text.indexOf('\n', i); i = j < 0 ? text.length : j; }
    else { out += c; i++; }
  }
  return out;
}
export const tokens = text => uncomment(text).match(/[A-Za-z_]\w*|\d+|'[^']*'|"[^"]*"|\S/g) || [];
export const estimate = text => Math.round(tokens(text).length * BYTES_PER_TOKEN);

/** Each part of the rules, largest first: [{ name, tokens, bytes }]. A part runs from its "// ---------- name ----------" marker to the
 * next one; "match /messages" is a part of its own up to its closing brace (the rest of its section goes on after it); the lines
 * before the first marker, and after an "end of ..." marker until the next one, are "outside the parts". */
export function parts(text) {
  const count = {}, order = [];
  const add = (name, line) => { if (!(name in count)) { count[name] = 0; order.push(name); } count[name] += tokens(line).length; };
  const OUT = 'outside the parts (first and last lines)';
  let current = OUT, inMessages = false;
  for (const line of text.split('\n')) {
    const m = line.match(/^\s*\/\/ -{10} (.+?) -{10}\s*$/);
    if (!inMessages && m) {
      current = /^end of /.test(m[1]) ? OUT : m[1].replace(/ \(.*$/, '').slice(0, 70);
      continue;
    }
    if (!inMessages && /^ {4}match \/messages\/\{id\} \{\s*$/.test(line)) inMessages = true;
    add(inMessages ? 'Messages (match /messages)' : current, line);
    if (inMessages && /^ {4}\}\s*$/.test(line)) inMessages = false;
  }
  return order.map(name => ({ name, tokens: count[name], bytes: Math.round(count[name] * BYTES_PER_TOKEN) }))
    .filter(p => p.tokens).sort((a, b) => b.tokens - a.tokens);
}

/** Every top-level argument of the call whose '(' is at open; returns [args (token lists), index after ')']. */
function callArgs(t, open) {
  const args = [[]]; let depth = 0, i = open + 1;
  for (; i < t.length; i++) {
    const x = t[i];
    if (x === '(' || x === '[' || x === '{') depth++;
    if (x === ')' || x === ']' || x === '}') { if (depth === 0) break; depth--; }
    if (x === ',' && depth === 0) { args.push([]); continue; }
    args[args.length - 1].push(x);
  }
  if (args.length === 1 && !args[0].length) args.pop();
  return [args, i + 1];
}

/** A path segment written as $('name') (a quoted plain name) read as the segment name itself: the same address. */
export function samePath(t) {
  const out = [];
  for (let i = 0; i < t.length; i++) {
    if (t[i] === '$' && t[i + 1] === '(' && /^'\w+'$/.test(t[i + 2] || '') && t[i + 3] === ')') { out.push(t[i + 2].slice(1, -1)); i += 3; }
    else out.push(t[i]);
  }
  return out;
}

/** Tokens with the helpers in names put back as their bodies, and their definitions removed. */
export function expand(text, names = EXPAND) {
  let t = tokens(text);
  const defs = {};
  for (const name of names) {
    const at = t.findIndex((x, i) => x === 'function' && t[i + 1] === name && t[i + 2] === '(');
    if (at < 0) continue;
    const [params, after] = callArgs(t, at + 2);
    // { return BODY ; }
    if (t[after] !== '{' || t[after + 1] !== 'return') throw new Error(name + ': body must be { return ...; }');
    let end = after + 2, depth = 0;
    for (; ; end++) { if ('([{'.includes(t[end])) depth++; if (')]}'.includes(t[end])) depth--; if (t[end] === ';' && depth === 0) break; }
    if (t[end + 1] !== '}') throw new Error(name + ': one return only');
    defs[name] = { params: params.map(p => p.join(' ')), body: t.slice(after + 2, end) };
    t = t.slice(0, at).concat(t.slice(end + 2));
  }
  let changed = true;
  while (changed) {
    changed = false;
    for (let i = 0; i < t.length; i++) {
      const d = defs[t[i]];
      if (!d || t[i + 1] !== '(' || t[i - 1] === '.') continue;
      const [args, after] = callArgs(t, i + 1);
      if (args.length !== d.params.length) throw new Error(t[i] + ': ' + args.length + ' arguments, expected ' + d.params.length);
      const body = [];
      d.body.forEach((x, k) => {
        const p = d.params.indexOf(x);
        body.push(...(p >= 0 && d.body[k - 1] !== '.' ? args[p] : [x]));
      });
      t = t.slice(0, i).concat(body, t.slice(after));
      changed = true;
    }
  }
  return t;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2);
  if (a[0] === '--same') {
    const x = tokens(readFileSync(a[1], 'utf8')), y = tokens(readFileSync(a[2], 'utf8'));
    const i = x.findIndex((v, k) => v !== y[k]);
    const same = x.length === y.length && i < 0;
    console.log(same ? 'same tokens (' + x.length + ')' : 'DIFFERENT at token ' + (i < 0 ? Math.min(x.length, y.length) : i) + ': ' + x.slice(Math.max(0, i - 8), i + 8).join(' ') + '  |  ' + y.slice(Math.max(0, i - 8), i + 8).join(' '));
    process.exit(same ? 0 : 1);
  } else if (a[0] === '--check') {
    const x = samePath(expand(readFileSync(a[1], 'utf8'))), y = samePath(expand(readFileSync(a[2] || 'firestore.rules', 'utf8')));
    const i = x.findIndex((v, k) => v !== y[k]);
    const same = x.length === y.length && i < 0;
    console.log(same ? 'expanded, the same tokens (' + x.length + '): every call of ' + EXPAND.join(', ') + ' stands for exactly what was there'
      : 'DIFFERENT at token ' + (i < 0 ? Math.min(x.length, y.length) : i) + ': ' + x.slice(Math.max(0, i - 10), i + 10).join(' ') + '  |  ' + y.slice(Math.max(0, i - 10), i + 10).join(' '));
    process.exit(same ? 0 : 1);
  } else if (a[0] === '--parts') {
    const text = readFileSync(a[1] || 'firestore.rules', 'utf8'), list = parts(text), n = tokens(text).length;
    const w = Math.max(...list.map(p => p.name.length));
    console.log((a[1] || 'firestore.rules') + ', each part (tokens, estimated compiled bytes, share), largest first:');
    for (const p of list) console.log('  ' + p.name.padEnd(w) + String(p.tokens).padStart(7) + String(p.bytes.toLocaleString('en')).padStart(9) + (100 * p.tokens / n).toFixed(1).padStart(6) + '%');
    console.log('  ' + 'All'.padEnd(w) + String(n).padStart(7) + String(Math.round(n * BYTES_PER_TOKEN).toLocaleString('en')).padStart(9) + '   (Firebase allows under 256,000)');
  } else if (a[0] === '--expand') {
    const t = expand(readFileSync(a[1] || 'firestore.rules', 'utf8'));
    if (a[2]) writeFileSync(a[2], t.join(' ') + '\n');
    console.log('expanded: ' + t.length + ' tokens' + (a[2] ? ', written to ' + a[2] : ''));
  } else {
    const text = readFileSync(a[0] || 'firestore.rules', 'utf8'), n = tokens(text).length;
    console.log((a[0] || 'firestore.rules') + ': ' + n + ' tokens, about ' + Math.round(n * BYTES_PER_TOKEN).toLocaleString('en') + ' bytes compiled (Firebase allows under 256,000)'
      + '; from the last true size (' + TRUE_AT.bytes.toLocaleString('en') + ' for ' + TRUE_AT.tokens + ' tokens) about ' + figure(n).toLocaleString('en') + ', at most 247,000');
  }
}
