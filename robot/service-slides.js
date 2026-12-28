/*
 * Church & Trellis – the slides robot (Service plan, step 21.5; set up: docs/SERVICE-SLIDES.md). It puts the words of each regular service's
 * next plan into the church's own Google Slides file for that service (settings.slides: { regular service: link }, filled in under
 * Service plan → Set up). Runs in GitHub Actions (.github/workflows/service-slides.yml). Each run:
 *   1. signs in to Church & Trellis with the robot's own account and reads settings/church; no link, or Service plan off: it stops there;
 *   2. asks for the services from yesterday (one can run past midnight) to a week ahead, and takes for each regular service with a link the next
 *      one that was sent and is not cancelled (nextFor). Nothing sent: it stops there;
 *   3. looks at each file in Google Drive. Its description holds the fingerprint of the plan it was last made from; the same one = the file
 *      is left alone. The song pages are read only when it differs;
 *   4. a changed one: Songs.slides (js/songs.js) says what is on the slides. When that is what the file was made with, the file is left alone
 *      too and only the new fingerprint is kept; else one request to Google Slides puts the new slides in and takes
 *      the old ones out – all or nothing – with the file's own layouts, so the church's theme stays. Then the new fingerprint is kept.
 * Nothing is ever written to the church's database.
 *
 * Two things keep a file safe:
 *   - a file the robot never made is left alone when it has more than one slide, or one with anything on it (blank): a wrong link must not empty
 *     somebody's presentation. So the robot marks a file as its own before it first writes in it;
 *   - from an hour before a service starts until it is over, its file is left alone, whatever changed in the plan (resting): by then somebody has it
 *     open on the screen. That holds for a run started by hand too.
 *
 * THE REPOSITORY AND THIS LOG ARE PUBLIC. A line in the log is made of fixed words and counts only: never a title, a name, a date, a link, a
 * file id, the key, or anything Google answered (its messages can hold a link or an id). So no error's own message is ever printed, except one
 * that this file wrote itself (Plain): see why().
 *
 * Env: ROBOT_EMAIL, ROBOT_PASSWORD (its Church & Trellis sign-in); SERVICE_SLIDES_KEY (the .json key of the Google service account the files
 *      are shared with); REBUILD=true (Run workflow with the box ticked: make every file again, also when nothing changed).
 *      DRY_RUN=true: look, and say how many would be made again, but write nothing.
 *      For tests: NOW (milliseconds), AUTH_URL, FS_URL, FIREBASE_CONFIG_FILE (as robot/remind-kit.js), TOKEN_URL, DRIVE_URL, SLIDES_URL.
 */
'use strict';
const { createHash, createSign, randomBytes } = require('crypto');
const kit = require('./remind-kit.js');
const Order = require('../js/order.js');
const Songs = require('../js/songs.js');
const Serving = require('../js/serving.js');
const RosterCore = require('../js/roster.js');
const Remind = require('../js/remind.js');

const TOKEN_URL = process.env.TOKEN_URL || 'https://oauth2.googleapis.com/token';
const DRIVE_URL = process.env.DRIVE_URL || 'https://www.googleapis.com/drive/v3';
const SLIDES_URL = process.env.SLIDES_URL || 'https://slides.googleapis.com/v1';
const DAYS = 7;
const REST = 60;   // minutes before a service from which its file is left alone
const MADE = 1;   // raise it when what the slides look like changes here or in Songs.slides: every file is then made again once

const log = (s) => console.log(s);
/** An error whose words are this file's own, so they may be printed. */
class Plain extends Error {}
/** What the log may say of an error: our own words, or only the number Google or the database answered with. */
function why(e) { return e instanceof Plain ? e.message : e && Number.isInteger(e.status) ? 'HTTP ' + e.status : 'no answer, or one it didn’t expect'; }

/* ---------- what decides (pure: tests/service-slides.test.js) ---------- */
/** The file's id in a Google Slides link; '' for anything else (js/mod-order.js slidesFile is the same). */
function fileId(link) { const m = /^https:\/\/docs\.google\.com\/presentation\/(?:u\/\d+\/)?d\/([A-Za-z0-9_-]{20,100})(?:[/?#]|$)/.exec(String(link || '').trim()); return m ? m[1] : ''; }

/** The next service of a regular service, from today to a week ahead, that was sent and is not cancelled; null when there is none. */
function nextFor(slot, services, today) {
  const last = RosterCore.addDays(today, DAYS);
  return (services || []).filter(s => s && s.date >= today && s.date <= last && !s.special && Serving.slotOf(s) === slot && !RosterCore.isCancelled(s) && Order.state(s) === 'ready')
    .sort(Serving.byWhen)[0] || null;
}
/**
 * Is this service's file left alone now? From an hour before its start until it is over: as long as its plan says, an hour at least, also past
 * midnight. A service without a time could start at any moment: all of its day. now = { date, min } on the church's clock.
 */
function resting(service, now) {
  const p = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(String(service.time || '')); if (!p) return service.date === now.date;
  const since = (Date.parse(now.date) - Date.parse(service.date)) / 60000 + now.min - (+p[1] * 60 + +p[2]);   // minutes since its start; below 0 before it
  return since >= -REST && since < Math.max(60, Order.times(service.order, service.time).minutes);
}
/**
 * What to look at in this run → { jobs: [{ id: the file's, service, print }], links (how many regular services have a link), bad (not a link to a
 * Slides file), twice (a file another service has already), none (nothing sent to put in it), busy (left alone just before or during a service) }.
 * All but jobs are counts.
 * A file is left alone for every service that uses it: two on one day, two regular services with the same link, and also one that is cancelled or
 * whose plan isn't sent (any more), so that nothing done in the last hour puts another week's slides in.
 */
function plan(settings, services, now) {
  const links = settings.slides && typeof settings.slides === 'object' ? settings.slides : {}, seen = {};
  const out = { jobs: [], links: 0, bad: 0, twice: 0, none: 0, busy: 0 };
  const linkOf = (id) => Object.prototype.hasOwnProperty.call(links, id) ? String(links[id] || '').trim() : '';
  const rests = (id) => (services || []).some(s => s && !s.special && fileId(linkOf(Serving.slotOf(s))) === id && resting(s, now));
  Serving.slots(settings).forEach(slot => {
    const link = linkOf(slot.id); if (!link) return;
    out.links++;
    const id = fileId(link); if (!id) { out.bad++; return; }
    if (seen[id]) { out.twice++; return; }
    seen[id] = true;
    const service = nextFor(slot.id, services, now.date);
    if (!service) out.none++; else if (rests(id)) out.busy++; else out.jobs.push({ id, service, print: fingerprint(service, settings) });
  });
  return out;
}
const hash = (x) => createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0, 32);
/** What people see of slides that Songs.slides gave, and nothing else. */
const visible = (slides) => slides.map(s => [s.kind, s.title, s.lines, s.foot]);
/**
 * Changes when the plan changes something on the slides, told without the song pages: the slides as they would be with no song in the library,
 * which songs, and, with a song, the licence. So never a song's key, a note, who leads or how long an item takes: a change by hand in the file
 * isn't lost over one of those (the owner's answer).
 */
function fingerprint(service, settings) {
  const songs = Order.forAll(service).filter(x => x.k === 'song').map(x => x.song || '');
  return hash([MADE, visible(Songs.slides(service, [], {}, settings)), songs, songs.some(Boolean) ? String((settings.ccli || {}).licence || '').trim() : '']);
}
/** The fingerprint of the slides themselves, songs and all: only the song pages can tell whether a song's title in the plan, or the licence, shows. */
function shown(slides) { return hash([MADE, visible(slides)]); }
/** The fingerprint as it was before step 21.5b (a song's key in it): only to know the files made until then, so that they aren't made again. */
function earlier(service, settings) {
  const items = Order.clean(service.order).filter(x => !x.team).map(x => [x.k, x.t, x.song || '', x.key || '', x.ref || '']);
  return hash([MADE, service.id, service.name || '', service.date, service.time || '', items, String((settings.ccli || {}).licence || '').trim(), Order.bibleFor(service, settings).name]);
}

const MARK = /\s*\[Church & Trellis slides: ([0-9a-z-]+)\]/g;
/** What is kept in a file's description, the plan's fingerprint and the slides' own (plan-slides), or 'started'; '' when the robot never had this file. */
function printIn(description) { const m = [...String(description || '').matchAll(MARK)].pop(); return m ? m[1] : ''; }
/** The description with this fingerprint in it; whatever else people wrote there stays. */
function describe(description, print) { return (String(description || '').replace(MARK, '').trimEnd() + '\n\n[Church & Trellis slides: ' + print + ']').trimStart(); }

/** Is there nothing of anybody's in a file: no slide, or one with only empty boxes of its layout, as Google makes it for a new file? Speaker
 *  notes and a picture of its own as the background count as something. */
function blank(slides) {
  const typed = (e) => ((e.shape && e.shape.text && e.shape.text.textElements) || []).some(t => t.textRun && String(t.textRun.content || '').trim());
  const s = (slides || [])[0]; if (!s) return true;
  const back = (s.pageProperties || {}).pageBackgroundFill || {}, notes = ((s.slideProperties || {}).notesPage || {}).pageElements || [];
  return slides.length === 1 && (s.pageElements || []).every(e => e.shape && e.shape.placeholder && !typed(e)) && !notes.some(typed) && !(back.stretchedPictureFill && back.propertyState !== 'INHERIT');
}

const holes = (layout) => (layout.pageElements || []).filter(e => e.shape && e.shape.placeholder).map(e => ({ id: e.objectId, type: e.shape.placeholder.type }));
/**
 * The two layouts of the church's own theme to use → { title: { id, top, under }, body: { id, text } }: the title layout (a title with a
 * smaller line under it) and the title and body layout. top, under and text are the boxes in it. null when the theme has no such pair.
 */
function layouts(deck) {
  const list = (deck.layouts || []).map(l => ({ id: l.objectId, name: (l.layoutProperties || {}).name || '', holes: holes(l) }));
  const one = (l, ...types) => { const found = l.holes.filter(h => types.includes(h.type)); return found.length === 1 ? found[0].id : ''; };
  const pick = (name, fits) => { const ok = list.filter(fits); return ok.find(l => l.name === name) || ok[0]; };
  const b = pick('TITLE_AND_BODY', l => one(l, 'BODY'));
  const t = pick('TITLE', l => one(l, 'CENTERED_TITLE', 'TITLE') && one(l, 'SUBTITLE')) || pick('TITLE_AND_BODY', l => one(l, 'CENTERED_TITLE', 'TITLE') && one(l, 'BODY'));
  return t && b ? { title: { id: t.id, top: one(t, 'CENTERED_TITLE', 'TITLE'), under: one(t, 'SUBTITLE') || one(t, 'BODY') }, body: { id: b.id, text: one(b, 'BODY') } } : null;
}
/**
 * The one request for Google Slides: the new slides in, then the old ones out. slides = Songs.slides(…), deck = the file as Google gives it,
 * run = a few letters of this run's own, so a new slide never has the id of an old one. null when the theme has no layouts to use.
 */
function requests(slides, deck, run) {
  const L = layouts(deck), out = []; if (!L) return null;
  const all = { type: 'ALL' }, zero = { magnitude: 0, unit: 'PT' };
  slides.forEach((s, i) => {
    const id = 'ct' + run + '_' + i, words = s.kind === 'words', layout = words ? L.body : L.title;
    const boxes = words ? [[L.body.text, s.lines]] : [[L.title.top, [s.title]], [L.title.under, s.lines.concat(s.foot)]];
    const full = boxes.map(b => ({ hole: b[0], id: id + '_' + boxes.indexOf(b), text: b[1].filter(Boolean).join('\n') }));
    out.push({ createSlide: { objectId: id, slideLayoutReference: { layoutId: layout.id }, placeholderIdMappings: full.map(b => ({ layoutPlaceholderObjectId: b.hole, objectId: b.id })) } });
    full.filter(b => b.text).forEach(b => {
      out.push({ insertText: { objectId: b.id, text: b.text } });
      if (!words) return;
      // A body box starts every line with a bullet in most themes: words to sing have none
      out.push({ deleteParagraphBullets: { objectId: b.id, textRange: all } });
      out.push({ updateParagraphStyle: { objectId: b.id, textRange: all, style: { indentStart: zero, indentFirstLine: zero }, fields: 'indentStart,indentFirstLine' } });
    });
  });
  (deck.slides || []).forEach(s => out.push({ deleteObject: { objectId: s.objectId } }));
  return out;
}

/* ---------- Google (thin) ---------- */
const b64url = (x) => Buffer.from(x).toString('base64url');
/** Signs in as the Google robot (as tools/publish-slides.mjs) → a pass for an hour. */
async function googleSignIn(raw) {
  let email, jwt;
  try {
    const key = JSON.parse(raw), now = Math.floor(Date.now() / 1000); email = key.client_email;
    const head = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' })) + '.' +
      b64url(JSON.stringify({ iss: email, scope: 'https://www.googleapis.com/auth/drive', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }));
    jwt = head + '.' + b64url(createSign('RSA-SHA256').update(head).sign(key.private_key));
  } catch (e) { email = ''; }   // the reason can hold a piece of the key: never printed
  if (!email) throw new Plain('SERVICE_SLIDES_KEY is not the whole .json key file: paste all of it again (docs/SERVICE-SLIDES.md, step 3).');
  let res, j = {};
  try {
    res = await fetch(TOKEN_URL, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: AbortSignal.timeout(60000),
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt }) });
    j = await res.json();
  } catch (e) { /* said below */ }
  if (!res || !res.ok || !j.access_token) throw new Plain('The robot could not sign in to Google (' + (res ? 'HTTP ' + res.status : 'no answer') + '). If this goes on, make a new key (docs/SERVICE-SLIDES.md, step 2).');
  return j.access_token;
}
/** One request to Google. An error carries the number only: Google's message can hold the file's link or id. */
async function google(pass, url, method, body) {
  const res = await fetch(url, { method: method || 'GET', headers: Object.assign({ Authorization: 'Bearer ' + pass }, body ? { 'Content-Type': 'application/json' } : {}), body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(120000) });
  if (!res.ok) { await res.text().catch(() => ''); const e = new Error('refused'); e.status = res.status; throw e; }
  return res.json();
}

// What blank() looks at, asked for only when the robot never had the file
const TEXT = 'text.textElements.textRun.content';
const ON_IT = 'slides(objectId,pageProperties.pageBackgroundFill(propertyState,stretchedPictureFill.size),slideProperties.notesPage.pageElements.shape.' + TEXT + ',pageElements(objectId,shape(placeholder.type,' + TEXT + ')))';
/**
 * One file → 'same', 'made', or why it was left alone: 'closed' (the robot can't open it), 'view' (it may only look), 'other' (not a Slides
 * file, or in the bin), 'full' (slides of its own, never the robot's), 'theme' (no layouts to use), 'would' (a dry run). tally: counts for the log.
 */
async function one(job, pass, settings, songs, how, tally) {
  const drive = DRIVE_URL + '/files/' + job.id + '?supportsAllDrives=true&fields=', deckUrl = SLIDES_URL + '/presentations/' + job.id;
  let file;
  try { file = await google(pass, drive + 'mimeType,trashed,description,capabilities/canEdit'); } catch (e) { if (e.status === 404 || e.status === 403) return 'closed'; throw e; }
  if (file.mimeType !== 'application/vnd.google-apps.presentation' || file.trashed) return 'other';
  if (!(file.capabilities || {}).canEdit) return 'view';
  const keep = (print) => google(pass, drive + 'id', 'PATCH', { description: describe(file.description, print) });
  const was = printIn(file.description), [wasPlan, wasShown] = was.split('-');
  if (wasPlan === job.print && !how.rebuild) return 'same';
  if (was && was === earlier(job.service, settings) && !how.rebuild) { if (!how.dry) await keep(job.print); return 'same'; }
  const deck = await google(pass, deckUrl + '?fields=' + (was ? 'slides.objectId' : ON_IT) + ',layouts(objectId,layoutProperties.name,pageElements(objectId,shape.placeholder))');
  if (!was && !blank(deck.slides)) return 'full';
  if (!layouts(deck)) return 'theme';
  const slides = Songs.slides(job.service, await songs(), settings.ccli, settings), print = job.print + '-' + shown(slides);
  if (wasShown && wasShown === shown(slides) && !how.rebuild) { if (!how.dry) await keep(print); return 'same'; }
  const reqs = requests(slides, deck, randomBytes(4).toString('hex'));
  tally.slides += slides.length; tally.bare += slides.filter(s => s.why).length;
  if (how.dry) return 'would';
  if (!was) await keep('started');   // the robot's own from here on: if this run breaks off, the next one makes it again
  await google(pass, deckUrl + ':batchUpdate', 'POST', { requests: reqs });
  await keep(print);
  return 'made';
}

/* ---------- a run ---------- */
const LEFT = {
  closed: 'that the robot can’t open: share the file with the robot as an Editor, check the link under Service plan → Set up, and that Google Drive is switched on for the robot',
  view: 'that the robot may only look at: change its access to Editor under Share',
  other: 'that are not Google Slides files, or are in the bin',
  full: 'that already had slides of their own: the robot never empties those. Give it a new presentation',
  theme: 'whose theme has no title layout or no title and body layout: choose another theme'
};
const files = (n) => n + (n === 1 ? ' file' : ' files');
const warn = (s) => log('::warning::Service slides: ' + s + ' (docs/SERVICE-SLIDES.md).');

async function main() {
  const env = process.env, how = { rebuild: env.REBUILD === 'true', dry: env.DRY_RUN === 'true' };
  if (!env.SERVICE_SLIDES_KEY) { log('Service slides: not set up yet, the secret SERVICE_SLIDES_KEY is missing. Nothing to do.'); return; }
  if (!env.ROBOT_EMAIL || !env.ROBOT_PASSWORD) { log('Service slides: not set up yet, the robot has no Church & Trellis sign-in (the secrets ROBOT_EMAIL and ROBOT_PASSWORD). Nothing to do.'); return; }
  const now = Remind.local(env.NOW ? +env.NOW : Date.now());
  try { await kit.signIn(); } catch (e) { throw new Plain('The robot could not sign in to Church & Trellis (check ROBOT_EMAIL and ROBOT_PASSWORD).'); }
  const settings = (await kit.getDoc('settings/church')) || {};
  if ((settings.modules || {}).order !== true) { log('Service plan is switched off in Church & Trellis: nothing to do.'); return; }
  if (!Object.values(settings.slides || {}).some(Boolean)) { log('Service slides: no regular service has a link to a Google Slides file: Service plan → Set up. Nothing to do.'); return; }
  const services = await kit.query('services', [kit.fieldFilter('date', 'GREATER_THAN_OR_EQUAL', { stringValue: RosterCore.addDays(now.date, -1) }), kit.fieldFilter('date', 'LESS_THAN_OR_EQUAL', { stringValue: RosterCore.addDays(now.date, DAYS) })]);

  const p = plan(settings, services, now), n = {}, tally = { slides: 0, bare: 0 }, failed = new Set();
  if (p.bad) warn(p.bad + ' of the links are not links to a Google Slides file: paste them again under Service plan → Set up');
  if (p.twice) warn(p.twice + ' of the links are the same as another service’s: each regular service needs a file of its own');
  if (p.jobs.length) {
    const pass = await googleSignIn(env.SERVICE_SLIDES_KEY);
    let kept = null; const songs = () => kept || (kept = kit.all('songs').then(Songs.fromPages));   // read once, and only when a file is made again
    for (const job of p.jobs) {
      let r; try { r = await one(job, pass, settings, songs, how, tally); } catch (e) { r = 'failed'; failed.add(why(e)); }
      n[r] = (n[r] || 0) + 1;
    }
  }
  Object.keys(LEFT).forEach(k => { if (n[k]) warn('left alone, ' + files(n[k]) + ' ' + LEFT[k]); });
  if (n.failed) warn(files(n.failed) + ' could not be made (' + [...failed].join(', ') + '). The next run tries again; if it goes on, check that Google Slides is switched on for the robot');
  log('Service slides: ' + files(p.links) + ' linked; ' + (how.dry ? (n.would || 0) + ' would be made again (a dry run, nothing written)' : (n.made || 0) + ' made again') + ' with ' + tally.slides + ' slides, ' + (n.same || 0) +
    ' unchanged, ' + p.none + ' with no plan sent for the coming week, ' + p.busy + ' left alone just before or during a service. ' + tally.bare + ' songs show their title only. Database reads: about ' + kit.reads() + '.');
}

if (require.main === module) main().catch(e => { log('::error::Service slides: ' + why(e)); process.exitCode = 1; });
module.exports = { fileId, nextFor, resting, plan, fingerprint, shown, earlier, blank, printIn, describe, layouts, requests, why, Plain };
