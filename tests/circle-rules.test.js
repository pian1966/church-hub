// Run: node tests/circle-rules.test.js – the prayer circle's rotation and the last check on what leaves the office (office/circle-rules.js).
// Made-up churches only.
const C = require('../office/circle-rules.js');
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ✓ ' : '  ✗ ') + msg); if (!cond) fails++; };

const cid = (i) => ('cid' + String(i).padStart(13, '0')).slice(0, 16);
const card = (i, extra) => Object.assign({ id: cid(i), discreet: false, title: 'Church ' + i, place: 'Town ' + i, region: 'Southern Africa', where: null, photo: '', points: ['Point ' + i], needsHelp: false }, extra || {});
const cards = (from, to) => { const a = []; for (let i = from; i <= to; i++) a.push(card(i)); return a; };
const day = (start, weeks, plus) => new Date(Date.parse(start + 'T00:00:00Z') + (weeks * 7 + (plus || 0)) * 864e5).toISOString().slice(0, 10);
const START = '2027-01-04';   // a Monday

/** One church through the weeks, as the robot would run it (on a Wednesday each week). cardsAt(i) – the cards in week i. */
function run(self, weeks, cardsAt, opts) {
  let round = {}, prev = null; const shown = [];
  for (let i = 0; i < weeks; i++) {
    const d = day(START, i, (opts && opts.plus) || 2), list = cardsAt(i);
    const t = C.turn({ self, round, cards: list, week: d, prev });
    round = t.round; prev = { weeks: t.weeks, madeAt: d };
    const c = t.weeks[C.weekKey(d)]; shown.push(c ? c.id : null);
  }
  return { shown, round, prev };
}
const distinct = (a) => new Set(a).size === a.length;

console.log('A round');
{
  const all = cards(1, 9), self = { seed: 'grace-church-ab12', cid: cid(1) };
  const r = run(self, 8, () => all);
  ok(distinct(r.shown) && r.shown.length === 8 && r.shown.every(Boolean), 'over 8 weeks a church sees each of the 8 other cards exactly once');
  ok(!r.shown.includes(cid(1)), '… never its own');
  const long = run(self, 40, () => all).shown;
  ok(long.every((x, i) => !i || x !== long[i - 1]), 'never the same card two weeks running (40 weeks)');
  ok(long.every((x, i) => i < 7 || distinct(long.slice(i - 7, i + 1))), 'in any 8 weeks running, 8 different cards – nothing comes back early');
  const t = C.turn({ self, round: r.round, cards: all, week: day(START, 8, 2), prev: r.prev });
  ok(Object.keys(t.weeks).join() === [C.weekKey(day(START, 8)), C.weekKey(day(START, 9))].join(), 'two weeks are written: this Monday and next');
  ok(t.weeks[C.weekKey(day(START, 9))].id !== t.weeks[C.weekKey(day(START, 8))].id, 'next week’s card is not this week’s');
}

console.log('A church joins in week 5 of 12 (the roadmap’s promise)');
{
  let worst = 0;
  for (let s = 0; s < 60; s++) {
    const self = { seed: 'church-' + s, cid: cid(900 + s) };
    const r = run(self, 30, (i) => i < 4 ? cards(1, 12) : cards(1, 13)).shown;
    const first13 = r.slice(0, 13);
    if (!(distinct(first13) && first13.includes(cid(13)))) worst++;
    if (!r.every((x, i) => i < 16 || distinct(r.slice(i - 12, i + 1)))) worst++;
  }
  ok(worst === 0, 'no card repeats before every card has been seen – the newcomer comes up in weeks 5–13 (60 different churches)');
  const weeksOf = [];
  for (let s = 0; s < 40; s++) { const r = run({ seed: 'church-' + s, cid: cid(900 + s) }, 13, (i) => i < 4 ? cards(1, 12) : cards(1, 13)).shown; weeksOf.push(r.indexOf(cid(13))); }
  ok(new Set(weeksOf).size >= 5, 'the newcomer comes up in different weeks at different churches (' + new Set(weeksOf).size + ' different weeks among 40 churches)');
  // Joining later, in a church's second round
  let bad = 0;
  for (let s = 0; s < 40; s++) {
    const r = run({ seed: 'x' + s, cid: cid(500 + s) }, 40, (i) => i < 17 ? cards(1, 10) : cards(1, 11)).shown;
    const from = r.indexOf(cid(11));
    if (from < 17 || from > 17 + 10) bad++;
    if (!r.every((x, i) => i < 30 || distinct(r.slice(i - 10, i + 1)))) bad++;
  }
  ok(bad === 0, 'a church joining in another church’s second round comes up within that round, and nothing repeats early afterwards');
  // Architect's read, 22 Dec 2026: in a later round the newcomer's spot must not slide to the very end of the round. Forty
  // churches whose rounds run in step (20 cards, so round two is weeks 20–39); a church joins in week 25.
  const later = [], froms = new Set();
  for (let s = 0; s < 40; s++) {
    const self = { seed: 'step-' + s, cid: cid(900 + s) };
    later.push(run(self, 41, (i) => i < 25 ? cards(1, 20) : cards(1, 21)).shown.indexOf(cid(21)));
    froms.add(run(self, 25, () => cards(1, 20)).round.from + '|' + run(self, 38, (i) => i < 25 ? cards(1, 20) : cards(1, 21)).round.from);
  }
  ok(later.every(at => at >= 26 && at <= 40), 'a church joining in week 5 of a later round comes up before that round ends, at every church');
  ok(new Set(later).size >= 6 && later.filter(at => at === 40).length < 10, '… in different weeks at different churches, not at all of them in the round’s last week (' + new Set(later).size + ' different weeks among 40 churches)');
  ok([...froms].every(x => x.split('|')[0] === x.split('|')[1] && /^\d{4}-\d{2}-\d{2}$/.test(x.split('|')[0])), 'where the round’s queue began (round.from) is written down once and does not move during the round');
}

console.log('A run that stopped half-way (the round written, the church’s record not)');
{
  const self = { seed: 'grace-church-ab12', cid: cid(1) }, all = cards(1, 9);
  const first = C.turn({ self, round: {}, cards: all, week: '2027-01-06', prev: null });
  const again = C.turn({ self, round: first.round, cards: all, week: '2027-01-07', prev: null });
  ok(JSON.stringify(again.weeks) === JSON.stringify(first.weeks) && !again.roundChanged, 'a new church’s first week: the next run gives the same two cards, and records nothing more');
  const r = run(self, 6, () => all), d = day(START, 6, 2), wk = C.weekKey(d);
  const gone = all.filter(c => c.id !== r.prev.weeks[wk].id);   // the card promised for this week was taken out: a replacement is picked
  const one = C.turn({ self, round: r.round, cards: gone, week: d, prev: r.prev });
  const two = C.turn({ self, round: one.round, cards: gone, week: d, prev: r.prev });
  ok(one.roundChanged && JSON.stringify(two.weeks) === JSON.stringify(one.weeks) && !two.roundChanged, 'a replacement: the next run gives the same card again');
  ok(Object.keys(two.round.seen).filter(id => two.round.seen[id] === wk).join() === two.weeks[wk].id, '… so no card is ever marked as shown that never was');
}

console.log('A church leaves');
{
  let changed = 0;
  for (let s = 0; s < 30; s++) {
    const self = { seed: 'leave-' + s, cid: cid(700 + s) };
    for (const at of [3, 15]) {
      const before = run(self, 40, () => cards(1, 10)).shown;
      const after = run(self, 40, (i) => i < at ? cards(1, 10) : cards(1, 10).filter(c => c.id !== cid(4))).shown;
      const want = before.slice(at).filter(x => x !== cid(4));
      if (JSON.stringify(after.slice(at, at + want.length - 10)) !== JSON.stringify(want.slice(0, want.length - 10))) changed++;
      if (after.slice(at).includes(cid(4))) changed++;
    }
  }
  ok(changed === 0, 'it simply stops being chosen: everyone else keeps their order (in a first round and a later one)');
}

console.log('Different churches, different orders');
{
  const n = 30, all = cards(1, n), seq = [];
  for (let i = 1; i <= n; i++) seq.push(run({ seed: 'church-' + i, cid: cid(i) }, n - 1, () => all).shown);
  let same = 0, pairs = 0;
  for (let w = 0; w < n - 1; w++) for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) { pairs++; if (seq[a][w] === seq[b][w]) same++; }
  ok(same / pairs < 2 / (n - 1), 'two churches rarely get the same card in the same week (' + (100 * same / pairs).toFixed(1) + '% of pairs; chance alone would be about ' + (100 / (n - 1)).toFixed(1) + '%)');
}

console.log('Small circles');
{
  const one = run({ seed: 'a', cid: cid(1) }, 5, () => cards(1, 2)).shown;
  ok(one.every(x => x === cid(2)), 'one other church: always that one');
  const t = C.turn({ self: { seed: 'a', cid: cid(1) }, round: {}, cards: [card(1)], week: '2027-01-06', prev: null });
  ok(JSON.stringify(t.weeks) === '{}' && !t.roundChanged, 'no other church: nothing');
  ok(C.pick({ seed: 'a', cid: cid(1) }, {}, [], '2027-01-06') === null, 'pick with no cards: null');
  const noPoints = C.turn({ self: { seed: 'a', cid: '' }, round: {}, cards: [card(2, { points: [] })], week: '2027-01-06', prev: null });
  ok(JSON.stringify(noPoints.weeks) === '{}', 'a card with no prayer points is never given');
  const fresh = C.turn({ self: { seed: 'new-church', cid: '' }, round: {}, cards: cards(1, 3), week: '2027-01-06', prev: null });
  ok(Object.keys(fresh.weeks).length === 2, 'a church whose own card is still waiting already receives other churches’ cards (D10)');
}

console.log('During a week (the robot runs every day)');
{
  const self = { seed: 'grace-church-ab12', cid: cid(1) }, all = cards(1, 6);
  const mon = C.turn({ self, round: {}, cards: all, week: '2027-01-04', prev: null });
  const prev = { weeks: mon.weeks, madeAt: '2027-01-04' };
  const tue = C.turn({ self, round: null, cards: all, week: '2027-01-05', prev });
  ok(!tue.needsRound && JSON.stringify(tue.weeks) === JSON.stringify(mon.weeks), 'the next day nothing changes, and the round need not even be read');
  const again = C.turn({ self, round: mon.round, cards: all, week: '2027-01-04', prev });
  ok(!again.roundChanged && JSON.stringify(again.weeks) === JSON.stringify(mon.weeks), 'a second run the same day changes nothing');
  const thisId = mon.weeks['2027-01-04'].id;
  const edited = all.map(c => c.id === thisId ? Object.assign({}, c, { points: ['A new point'] }) : c);
  const wed = C.turn({ self, round: null, cards: edited, week: '2027-01-06', prev });
  ok(wed.weeks['2027-01-04'].id === thisId && wed.weeks['2027-01-04'].points[0] === 'A new point', 'this week’s church is kept all week – only its card is refreshed');
  const gone = all.filter(c => c.id !== thisId);
  const thu = C.turn({ self, round: null, cards: gone, week: '2027-01-07', prev });
  ok(thu.needsRound, 'a card taken out mid-week: the round is needed to replace it');
  const thu2 = C.turn({ self, round: mon.round, cards: gone, week: '2027-01-07', prev });
  ok(thu2.weeks['2027-01-04'] && thu2.weeks['2027-01-04'].id !== thisId && thu2.weeks['2027-01-04'].id !== thu2.weeks['2027-01-11'].id, '… and it is replaced by another card');
  ok(thu2.round.seen[thisId] === '2027-01-04', 'the record still says the card that went was shown that week (a true record)');
  const nextMon = C.turn({ self, round: null, cards: all, week: '2027-01-11', prev });
  ok(nextMon.needsRound, 'in a new week the round is read, to record the week’s card');
  const rec = C.turn({ self, round: mon.round, cards: all, week: '2027-01-11', prev });
  ok(rec.weeks['2027-01-11'].id === mon.weeks['2027-01-11'].id && rec.round.seen[rec.weeks['2027-01-11'].id] === '2027-01-11' && rec.round.last === rec.weeks['2027-01-11'].id,
    'the card promised for next week is the one given when the week comes, and it is recorded');
}

console.log('clean: what may leave the office');
{
  const PID = 'grace-church-ab12';
  const photo = 'data:image/jpeg;base64,' + 'A'.repeat(100);
  const hidden = C.clean({ id: PID, discreet: true, title: 'Grace Church', place: 'Durban, South Africa', region: 'Southern Africa', where: { lat: -29.85, lng: 31.02 }, points: ['Pray for us'], needsHelp: true }, photo, cid(1));
  ok(hidden.title === '' && hidden.place === '' && hidden.photo === '' && hidden.where === null && hidden.region === 'Southern Africa', 'a hidden card comes out with no title, place, photo or map spot – only the wide region');
  ok(hidden.id === cid(1), 'its id is the circle id');
  const odd = C.clean({ discreet: 'no', title: 'Grace', place: 'Durban', points: ['x'] }, photo, cid(1));
  ok(odd.discreet === true && odd.title === '' && odd.photo === '', 'anything not plainly “shown” is treated as hidden');
  const shown = C.clean({ discreet: false, title: '  Grace   Church ', place: 'Durban', region: 'Southern Africa', where: { lat: -29.85678, lng: 31.02345 }, points: ['One', 'Two', 'Three', 'x'.repeat(300)], needsHelp: true, id: PID, extra: 'kept out' }, photo, cid(1));
  ok(shown.where.lat === -29.86 && shown.where.lng === 31.02, 'the map spot is rounded to two decimals (about 1 km)');
  ok(shown.points.length === 2 && shown.title === 'Grace Church' && shown.photo === photo, 'at most two prayer points; text tidied; a real photo kept');
  ok(JSON.stringify(Object.keys(shown)) === JSON.stringify(['id', 'discreet', 'title', 'place', 'region', 'where', 'photo', 'points', 'needsHelp']), 'exactly the fields the screens draw – nothing else gets through');
  const DOVE = '\u{1F54A}', long = C.clean({ discreet: false, title: 'a'.repeat(119) + DOVE, place: 'b'.repeat(118) + DOVE, points: ['c'.repeat(159) + DOVE + 'd'] }, '', cid(1));
  ok(long.title === 'a'.repeat(119) && long.points[0] === 'c'.repeat(159) && long.place === 'b'.repeat(118) + DOVE && JSON.stringify(long).isWellFormed(), 'long text is cut by whole characters: an emoji is kept or left out, never cut in two');
  ok(C.clean({ discreet: false, points: ['x'] }, 'javascript:alert(1)', cid(1)).photo === '' && C.clean({ discreet: false, points: ['x'] }, 'data:image/png;base64,' + 'A'.repeat(60001), cid(1)).photo === '', 'something that is not a photo, or a photo over 60,000 characters, is dropped');
  ok(C.clean({ discreet: false, where: { lat: 200, lng: 'x' }, points: ['x'] }, '', cid(1)).where === null, 'a map spot that is not a real place is dropped');
  ok(C.clean({ points: ['x'] }, '', PID) === null && C.clean({ points: ['x'] }, '', '') === null, 'no card without a proper circle id (a project id is refused)');
  // A hidden card's region is only ever a name the app itself gives (js/coffee.js region): never a town typed into it
  const region = (r, discreet) => C.clean({ discreet, region: r, points: ['x'] }, '', cid(1)).region;
  ok(region('Durban', true) === 'the world' && region('KwaZulu-Natal, South Africa', true) === 'the world' && region('southern africa', true) === 'the world' && region('', true) === 'the world' && region('constructor', true) === 'the world', 'a hidden card with a region the app does not know goes out as “the world”');
  ok(region('Durban', undefined) === 'the world', '… also when the card is hidden only because it does not plainly say “shown”');
  ok(region('Durban', false) === 'Durban', 'a shown card’s region is left as it is');
  const Countries = require('../js/countries.js'), Coffee = require('../js/coffee.js');
  const ABC = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'], codes = [].concat(...ABC.map(a => ABC.map(b => a + b)));   // every code, so every name in js/coffee.js REGION
  const gives = [...new Set(Countries.all().map(c => Coffee.region(c.code, c.continent)).concat(codes.map(c => Coffee.region(c, '')), Countries.all().map(c => Coffee.region('', c.continent))))];
  const missing = gives.filter(r => region(r, true) !== r);
  ok(Countries.all().length > 40 && gives.length >= 18 && !missing.length, 'every region Coffee.region gives, for every country in js/countries.js, goes through unchanged' + (missing.length ? ' – missing from REGIONS in office/circle-rules.js: ' + missing.join(', ') : ''));
  const t = C.turn({ self: { seed: PID, cid: cid(1) }, round: {}, cards: [card(2, { title: 'Hope' }), card(3)], week: '2027-01-06', prev: null });
  ok(!JSON.stringify(t).includes(PID) && !JSON.stringify(C.need([{ card: card(2, { needsHelp: true }), v: '2026-01-01' }], cid(1))).includes(PID), 'a project id never appears anywhere in what the rotation returns');
}

console.log('current: taking away never waits for the owner');
{
  const approved = { cid: cid(5), card: { discreet: false, title: 'Grace', place: 'Durban', region: 'Southern Africa', where: { lat: -29.8, lng: 31 }, points: ['Checked point'], needsHelp: false }, photo: 'data:image/jpeg;base64,AAAA', v: '2026-12-01' };
  const sent = (extra) => Object.assign({ card: { discreet: false, title: 'Grace', place: 'Durban', region: 'Southern Africa', points: ['A new point, not yet checked'], needsHelp: false }, photo: 'data:image/jpeg;base64,BBBB', out: false, wait: true }, extra || {});
  const c = C.current(approved, sent());
  ok(c.points[0] === 'Checked point' && c.photo === 'data:image/jpeg;base64,AAAA', 'a card waiting to be checked does not go out – the last approved one does');
  ok(C.current(approved, sent({ out: true })) === null, 'out of the circle → nothing goes out');
  const h = C.current(approved, sent({ card: Object.assign({}, sent().card, { discreet: true, title: '', place: '' }), photo: '' }));
  ok(h.discreet && h.title === '' && h.photo === '' && h.where === null && h.points[0] === 'Checked point', 'gone hidden → the approved card in its hidden form (the checked prayer points stay)');
  ok(C.current(approved, sent({ photo: '' })).photo === '', 'photo removed → removed');
  const withSpot = (extra) => sent({ card: Object.assign({}, sent().card, { where: { lat: -29.8, lng: 31 } }, extra || {}) });
  ok(C.current(approved, withSpot()).where.lat === -29.8 && C.current(approved, sent()).where === null, 'map spot removed → removed (and kept while the church still shares it)');
  const asking = Object.assign({}, approved, { card: Object.assign({}, approved.card, { needsHelp: true }) });
  ok(C.current(asking, withSpot({ needsHelp: true })).needsHelp === true && C.current(asking, withSpot()).needsHelp === false, 'no longer asking for help → no longer listed as asking');
  ok(C.current(approved, withSpot({ needsHelp: true })).needsHelp === false, '… but asking for help waits to be checked, like anything added');
  ok(C.current(approved, null) === null && C.current(null, sent()) === null, 'no card from the church, or none approved → nothing');
}

console.log('need: churches asking for help');
{
  const e = [];
  for (let i = 1; i <= 15; i++) e.push({ card: card(i, { needsHelp: i !== 3, photo: 'data:image/jpeg;base64,AAAA' }), v: '2026-' + String(13 - (i % 12 || 12)).padStart(2, '0') + '-01' });
  const n = C.need(e, cid(2));
  ok(n.length === 12, 'at most 12');
  ok(!n.some(c => c.id === cid(2)) && !n.some(c => c.id === cid(3)), 'never the church itself, nor a church that has not asked');
  ok(n.every(c => c.photo === ''), 'without photos');
  ok(n.every((c, i) => !i || e.find(x => x.card.id === n[i - 1].id).v <= e.find(x => x.card.id === c.id).v), 'longest waiting first');
}

console.log('The weekly record (round.log): which card, of which date, with the name or hidden');
{
  const self = { seed: 'grace-church-ab12', cid: cid(1) }, all = cards(1, 9), dates = {}; all.forEach((c, i) => { dates[c.id] = '2026-12-0' + (i + 1); });
  let round = {}, plain = {}, prev = null, prevPlain = null, same = true, sizes = [];
  for (let i = 0; i < 90; i++) {
    const d = day(START, i, 2), t = C.turn({ self, round, cards: all, week: d, prev, dates }), p = C.turn({ self, round: plain, cards: all, week: d, prev: prevPlain });
    if (JSON.stringify(t.weeks) !== JSON.stringify(p.weeks)) same = false;
    const wk = C.weekKey(d), e = t.round.log[wk], c = t.weeks[wk];
    if (JSON.stringify(e) !== JSON.stringify({ c: c.id, v: dates[c.id], h: false })) same = false;
    round = t.round; prev = { weeks: t.weeks, madeAt: d }; delete p.round.log; plain = p.round; prevPlain = { weeks: p.weeks, madeAt: d }; sizes.push(Object.keys(round.log).length);
  }
  ok(same, 'every week: { c: the circle id, v: the card’s date, h: hidden or not } of the card given – and the record changes no pick, with it or without it');
  ok(sizes[0] === 1 && sizes[79] === 80 && sizes[89] === 81 && !round.log[START] && round.log[C.weekKey(day(START, 9))], 'one entry a week; entries older than 80 weeks go');
  // Changes during the week, on a day the round is not read
  const hid = (c, x) => Object.assign({}, c, { discreet: true, title: '', place: '' }, x);
  const mon = C.turn({ self, round: {}, cards: all.map(c => hid(c)), week: '2027-01-04', prev: null, dates }), id = mon.weeks['2027-01-04'].id, was = { weeks: mon.weeks, madeAt: '2027-01-04' };
  ok(mon.round.log['2027-01-04'].h === true, 'a hidden card is written down as hidden');
  const later = (change, d2, before) => C.turn({ self, round: null, cards: all.map(c => c.id === id ? change(c) : hid(c)), week: '2027-01-06', prev: before || was, dates: Object.assign({}, dates, d2) });
  let w = later(c => hid(c));
  ok(!w.needsRound && w.fix === null, 'nothing changed: nothing to put right');
  w = later(c => c, { [id]: '2027-01-05' });
  ok(!w.needsRound && JSON.stringify(w.fix) === JSON.stringify({ week: '2027-01-04', set: { c: id, v2: '2027-01-05', h: false } }), 'its name goes out on a Wednesday: this week’s entry says “saw the name” from that day – and no round was read for it');
  w = later(c => hid(c, { points: ['A newer point'] }), { [id]: '2027-01-05' });
  ok(JSON.stringify(w.fix) === JSON.stringify({ week: '2027-01-04', set: { c: id, v2: '2027-01-05' } }), 'a newer version checked during the week: its date is added (v2), still hidden');
  const named = { weeks: Object.assign({}, mon.weeks, { '2027-01-04': all.find(c => c.id === id) }), madeAt: '2027-01-04' };
  ok(later(c => hid(c), {}, named).fix === null, 'gone hidden during the week: the entry keeps saying the name was out');
  const read = C.turn({ self, round: mon.round, cards: all, week: '2027-01-06', prev: was, dates: Object.assign({}, dates, { [id]: '2027-01-05' }) });
  ok(read.roundChanged && read.fix === null && JSON.stringify(read.round.log['2027-01-04']) === JSON.stringify({ c: id, v: dates[id], h: false, v2: '2027-01-05' }), 'the same when the round happens to be read');
  // A name that was in the record until this very run may have been on a phone already
  const nxt = mon.weeks['2027-01-11'].id, promised = { weeks: { '2027-01-04': mon.weeks['2027-01-04'], '2027-01-11': all.find(c => c.id === nxt) }, madeAt: '2027-01-04' };
  ok(C.turn({ self, round: mon.round, cards: all.map(c => hid(c)), week: '2027-01-11', prev: promised, dates }).round.log['2027-01-11'].h === false, 'a card that was promised with its name and went hidden just before its week counts as seen with its name');
  // No run at all in the week of 11 January
  const lone = C.turn({ self, round: mon.round, cards: all.map(c => hid(c)), week: '2027-01-18', prev: promised, dates }).round.log;
  ok(JSON.stringify(lone['2027-01-11']) === JSON.stringify({ c: nxt, v: dates[nxt], h: false }) && !!lone['2027-01-18'], 'a week in which the robot did not run: the card the church had been promised is written down for it');
  // Replaced during the week
  const swap = C.turn({ self, round: read.round, cards: all.filter(c => c.id !== id), week: '2027-01-07', prev: { weeks: read.weeks, madeAt: '2027-01-04' }, dates }), e2 = swap.round.log['2027-01-04'];
  ok(e2.c === swap.weeks['2027-01-04'].id && e2.c !== id && e2.was.length === 1 && e2.was[0].c === id && e2.was[0].h === false, 'a card taken out during the week and replaced: the record keeps both – the name was seen');
}

console.log('Answers to prayer: who is given which answer (thanks)');
{
  const crypto = require('crypto'), itemId = (k, id) => crypto.createHmac('sha256', k).update(id).digest('hex').slice(0, 12), J = JSON.stringify;
  const REGIONS = C.REGIONS, MON = '2027-06-07', AT = '2027-06-03T09:00:00Z', A = 'saint-mark-ab12', V = '2027-03-02', CA = cid(1);
  const shown = (x) => Object.assign(card(1), { title: 'St Mark’s', place: 'Harbin, China', region: 'East Asia', points: ['A roof before the rains'] }, x);
  const hidden = (x) => shown(Object.assign({ discreet: true, title: '', place: '' }, x));
  const ans = (x) => { const o = Object.assign({ pid: A, v: V, i: 0, state: 'yes', point: 'A roof before the rains', thanks: 'The roof is on.', on: '2027-02-02,2027-03-02', wait: false, ok: true, why: '', sentAt: AT, seen: AT }, x); return Object.assign({ id: o.pid + '_' + o.v + '_' + o.i }, o, x && x.id ? { id: x.id } : {}); };
  const saw = (log, got) => Object.assign({ seen: {}, log: log || {} }, got ? { got } : {});
  const KEYS = {}, church = (id, round, items) => ({ id, key: KEYS[id] = KEYS[id] || (id + 'k'.repeat(32)).slice(0, 32), round, items: items || [] });
  const run = (o) => C.thanks(Object.assign({ answers: [ans()], going: { [A]: { card: shown(), v: '2027-05-04' } }, has: { [A]: true }, names: { [A]: ['St Mark’s Church', 'St Mark’s', 'Harbin'] }, week: MON, churches: [], itemId }, o));
  const NAMED = { '2027-03-08': { c: CA, v: V, h: false } }, HID = { '2027-03-08': { c: CA, v: V, h: true } }, MAY = { '2027-05-24': { c: CA, v: '2027-05-04', h: false } };
  const ID = ans().id;

  // The roof request (design 6.1)
  let r = run({ churches: [church('church-b', saw(Object.assign({}, NAMED, MAY))), church('church-c', saw(MAY)), church('church-d', saw({ '2027-03-08': { c: cid(9), v: V, h: false } })), church(A, saw(NAMED))] });
  ok(r.items['church-b'].length === 1 && r.items['church-b'][0].week === '2027-03-08', 'B, shown the card with the roof request in March and a newer one in May, is given the answer – “you prayed for them in March”');
  ok(!r.items['church-c'].length, 'C, shown only the newer card, is not');
  ok(!r.items['church-d'].length && !r.items[A].length, 'a church never shown that card is given nothing, nor the church its own answer');
  ok(J(Object.keys(r.items['church-b'][0])) === J(['id', 'discreet', 'title', 'place', 'region', 'point', 'state', 'thanks', 'week', 'from']) && r.items['church-b'][0].from === MON, 'exactly the fields the screens draw');
  ok(J(r.marks) === J([{ id: ID, went: MON, n: 1, nm: true, to: ['church-b'] }]) && r.count.given === 1 && r.count.out === 1, 'the sending church is told: gone out on Monday, to 1 church');
  ok(r.gave['church-b'] && !r.gave['church-c'], 'and B’s true record (got) says so');
  ok(run({ churches: [church('church-b', saw({ '2027-03-08': { c: CA, v: '2027-02-28', h: false, v2: V } }))] }).items['church-b'].length === 1, 'a version that came during the week (v2) counts');
  ok(run({ churches: [church('church-b', saw({ '2027-03-08': { c: cid(5), v: '2027-01-01', h: false, was: [{ c: CA, v: V, h: false }] } }))] }).items['church-b'].length === 1, '… and a card that was replaced during the week');

  // The four rows of the table in 6.3
  const four = (going, log) => run({ going: { [A]: { card: going, v: '2027-05-04' } }, churches: [church('church-b', saw(log)), church('church-c', saw(HID))] });
  r = four(shown(), NAMED);
  ok(r.items['church-b'][0].discreet === false && r.items['church-b'][0].title === 'St Mark’s' && r.items['church-b'][0].place === 'Harbin, China' && r.marks[0].nm === true, 'shown today, and B saw the name with this request: with name and town (nm: true)');
  ok(r.items['church-c'][0].discreet === true && r.items['church-c'][0].title === '' && r.items['church-c'][0].place === '' && !J(r.items['church-c']).includes('Mark'), 'shown today, but hidden when C prayed: C is given it in hidden form');
  r = four(hidden(), HID);
  ok(r.items['church-b'][0].discreet === true && r.items['church-c'].length === 1 && r.marks[0].nm === false && r.marks[0].n === 2, 'hidden today, and nobody saw the name with it: in hidden form (nm: false)');
  r = four(hidden(), NAMED);
  ok(!r.items['church-b'].length && !r.items['church-c'].length && r.marks[0].n === 0 && r.marks[0].nm === true, 'hidden today, but one church saw the name with this request: nobody is given it (n: 0)');
  ok(!four(hidden(), { '2027-03-08': { c: CA, v: V } }).count.given, '… and an entry that does not plainly say “hidden” counts as seen with the name');
  ok(four(shown({ region: 'Harbin' }), NAMED).items['church-c'][0].region === 'the world', 'in hidden form the region is only ever one of the wide ones');

  // A hidden church gives nothing away
  const many = Array.from({ length: 6 }, (_, i) => church('church-h' + i, saw({ ['2027-03-' + ['01', '08', '15', '22', '29'][i % 5]]: { c: CA, v: V, h: true } })));
  r = run({ going: { [A]: { card: hidden({ region: 'East Asia' }), v: '2027-05-04' } }, churches: many });
  const items = [].concat(...Object.values(r.items)), all = J(items);
  ok(items.length === 6 && ![A, CA, ID, V, '2027-02-02', '2027-05-04', '2027-06-03', 'Mark', 'Harbin', 'China', 'pid', '"v"', '"on"', '"n"', 'sentAt', 'photo', 'where'].some(x => all.includes(x)) && items.every(x => x.discreet && x.title === '' && x.place === '' && REGIONS.includes(x.region)),
    'nothing a church is given in hidden form holds a project id, a circle id, the card’s date, a day from the list of days, a name or a place – only a wide region');
  ok(new Set(items.map(x => x.id)).size === 6 && items.every(x => /^[0-9a-f]{12}$/.test(x.id)), 'the same answer has another id at every church');
  ok(run({ going: { [A]: { card: hidden(), v: '2027-05-04' } }, answers: [ans({ thanks: 'St Mark’s Church has a roof' })], churches: many }).count.held === 1 && !run({ going: { [A]: { card: hidden(), v: '2027-05-04' } }, answers: [ans({ thanks: 'Rejoice in HARBIN' })], churches: many }).count.given, 'a hidden church’s thank-you line with its name or town is held back');
  r = run({ answers: [ans({ thanks: 'St Mark’s has a roof' })], churches: [church('church-b', saw(NAMED)), church('church-c', saw(HID))] });
  ok(r.items['church-b'].length === 1 && !r.items['church-c'].length && r.marks[0].n === 1, '… and a church that prayed for it while it was hidden is not given a line that names it now');

  // From one run to the next
  const B = (round, its) => [church('church-b', round, its)], first = run({ churches: B(saw(NAMED)) }), round1 = saw(NAMED, { [ID]: { w: MON, h: false } }), done = ans({ went: MON, n: 1, nm: true });
  for (const [d, name, n] of [['2027-06-10', 'later that week', 1], ['2027-06-14', 'the second Monday', 1], ['2027-06-28', 'the fourth Monday', 1], ['2027-07-05', 'the fifth Monday', 0]]) {
    const read = run({ week: d, answers: [done], churches: B(saw(NAMED, { [ID]: { w: MON, h: false } }), first.items['church-b']) }), not = run({ week: d, answers: [done], churches: B(null, first.items['church-b']) });
    ok(read.items['church-b'].length === n && not.items['church-b'].length === n && !read.count.given && !read.marks.length && (!n || (J(read.items) === J(first.items) && J(not.items) === J(first.items))), name + ': ' + (n ? 'still there, the same' : 'gone') + ' – with the round read or not');
  }
  ok(!run({ week: '2027-06-09', churches: B(null) }).count.given && !run({ week: '2027-06-09', churches: [church('church-b', saw(NAMED)), church('church-c', null)] }).marks.length, 'new answers are given out only when every church’s round was read');
  ok(run({ week: '2027-06-14', answers: [done], churches: [church('church-b', round1, first.items['church-b']), church('church-e', saw({ '2027-06-14': { c: CA, v: V, h: false } }))] }).items['church-e'].length === 0, 'an answer that has gone out goes to nobody new');
  // Changed and checked again
  const again = (d, x) => ans(Object.assign({ thanks: 'The roof is on, and the walls too.', sentAt: d, seen: d }, x));
  r = run({ week: '2027-06-21', answers: [again('2027-06-15T08:00:00Z')], churches: B(saw(NAMED, { [ID]: { w: MON, h: false } })) });
  ok(r.items['church-b'][0].from === MON && /walls/.test(r.items['church-b'][0].thanks) && !r.count.given && r.marks[0].n === 1, 'changed and checked again within its four weeks: the new words, for what is left of them');
  r = run({ week: '2027-08-16', answers: [again('2027-08-12T08:00:00Z')], churches: B(saw(NAMED, { [ID]: { w: MON, h: false } })) });
  ok(!r.items['church-b'].length && !r.count.given, '… ten weeks later: not given a second time to a church that had it');
  let turnWeeks = {}, rr = { seen: {}, log: {}, got: { [ID]: { w: MON, h: false } } };
  for (let i = 0; i < 31; i++) { const t = C.turn({ self: { seed: 'x', cid: cid(7) }, round: rr, cards: cards(1, 5), week: day(MON, i), prev: null }); rr = t.round; turnWeeks[i] = !!(rr.got || {})[ID]; }
  ok(turnWeeks[30] && !(C.turn({ self: { seed: 'x', cid: cid(7) }, round: rr, cards: cards(1, 5), week: day(MON, 31), prev: null }).round.got || {})[ID], 'what a church was given is remembered for 30 weeks');

  // What is taken down, without reading a round
  const held = first.items['church-b'], day2 = (o) => run(Object.assign({ week: '2027-06-09', answers: [done], churches: B(null, held) }, o));
  ok(day2({}).items['church-b'].length === 1 && day2({}).count.down === 0, 'a day later it is still there');
  for (const [name, o] of [['taken back (its record is gone)', { answers: [] }], ['changed, and waiting again', { answers: [ans({ wait: true, ok: undefined, seen: undefined })] }], ['sent back by the owner', { answers: [ans({ ok: false, why: 'No names, please' })] }],
    ['sent again since it was checked', { answers: [Object.assign({}, done, { sentAt: '2027-06-08T09:00:00Z' })] }], ['the church’s card is out of the circle', { going: {} }], ['the church’s card was removed from the office', { going: {}, has: {} }],
    ['the church has gone hidden, and its name was out with the answer', { going: { [A]: { card: hidden(), v: '2027-05-04' } } }], ['… also when it is not known yet whether it was', { going: { [A]: { card: hidden(), v: '2027-05-04' } }, answers: [ans()] }]])
    ok(!day2(o).items['church-b'].length && day2(o).count.down === 1, name + ': taken down that day');
  const hidItems = four(hidden(), HID).items['church-c'], hidDone = ans({ went: MON, n: 1, nm: false });
  ok(C.thanks({ answers: [hidDone], going: { [A]: { card: hidden(), v: '2027-05-04' } }, has: { [A]: true }, week: '2027-06-09', churches: [church('church-c', null, hidItems)], itemId }).items['church-c'].length === 1, 'an answer that only ever went out in hidden form stays when the church is hidden');
  r = C.thanks({ answers: [hidDone], going: { [A]: { card: shown(), v: '2027-05-04' } }, has: { [A]: true }, week: '2027-06-09', churches: [church('church-c', null, hidItems)], itemId });
  ok(r.items['church-c'][0].discreet && !J(r.items).includes('Mark'), 'a hidden church that shows its name: what was given in hidden form stays hidden');
  r = run({ week: '2027-06-14', answers: [hidDone], churches: [church('church-c', saw(HID, { [ID]: { w: MON, h: true } }), hidItems), church('church-b', saw({ '2027-06-14': { c: CA, v: V, h: false } }))] });
  ok(r.items['church-c'][0].discreet && J(r.marks) === J([{ id: ID, went: MON, n: 1, nm: true, to: [] }]), '… and when a church has now seen the name with that request, the answer’s record says so (nm)');

  // Held back; at most 30 a church; at most 3 of one church
  const heldBack = (x, g) => { const q = run(Object.assign({ answers: [ans(x)], churches: B(saw(NAMED)) }, g ? { going: { [A]: { card: shown(g), v: V } } } : {})); return q.count.held === 1 && !q.count.given && !q.marks.length; };
  ok(['Call 031 555 01 23', 'write to a@example.com', 'see www.example.com', 'thanks to @someone'].every(t => heldBack({ thanks: t }) && heldBack({ point: t })), 'a phone number, an email address, a link or an @name – in the thank-you line or in the request – is held back');
  ok(heldBack({}, { points: ['Another request'] }) && !heldBack({}, { points: ['A roof before the rains'] }), 'a request that is not on the card going out now, although it says so (v is that card’s date), is held back');
  ok(heldBack({ state: 'still' }) && heldBack({ i: 1, id: ID }) && heldBack({ on: '' }) && heldBack({ point: '' }), 'a record that is not as it should be is held back');
  r = run({ answers: [ans({ point: 'p'.repeat(159) + '\u{1F54A}', thanks: 't'.repeat(200) })], churches: B(saw(NAMED)) });
  ok(r.items['church-b'][0].point === 'p'.repeat(159) && r.items['church-b'][0].thanks.length === 160, 'texts longer than 160 characters are cut, never through an emoji');
  const five = [0, 1].flatMap(i => ['2027-03-02', '2027-02-02', '2027-01-05'].map((v, k) => ans({ v, i, on: V, sentAt: '2027-06-0' + (k + 1) + 'T0' + i + ':00:00Z', seen: '2027-06-0' + (k + 1) + 'T0' + i + ':00:00Z' })));
  r = run({ answers: five, churches: B(saw(NAMED)) });
  ok(r.items['church-b'].length === 3 && r.marks.length === 3 && J(r.marks.map(m => m.id).sort()) === J([five[0], five[1], five[3]].map(a => a.id).sort()), 'at most 3 answers of one church are out at a time – those sent first; the others wait');
  const next = five.map(a => r.marks.some(m => m.id === a.id) ? Object.assign({}, a, { went: MON, n: 1, nm: true }) : a);
  ok(!run({ week: '2027-06-14', answers: next, churches: B(saw(NAMED)) }).count.given && run({ week: '2027-07-05', answers: next, churches: B(saw(NAMED)) }).count.given === 3, '… until those have been out for four weeks');
  const lots = { answers: [], going: {}, has: {}, names: {}, log: {} };
  for (let i = 1; i <= 35; i++) { const pid = 'many-church-' + String(i).padStart(2, '0'), c = card(100 + i); lots.going[pid] = { card: c, v: '2027-05-04' }; lots.has[pid] = true; lots.answers.push(ans({ pid })); lots.log[day('2026-09-07', i)] = { c: c.id, v: V, h: false }; }
  const old = {}; lots.answers.slice(0, 10).forEach(a => { Object.assign(a, { went: '2027-05-31', n: 1, nm: true }); old[a.id] = { w: '2027-05-31', h: false }; });
  r = run({ answers: lots.answers, going: lots.going, has: lots.has, churches: B(saw(lots.log, old)) });
  ok(r.items['church-b'].length === 30 && r.items['church-b'].slice(0, 25).every(x => x.from === MON) && r.items['church-b'].slice(25).every(x => x.from === '2027-05-31') && r.count.given === 25, 'at most 30 answers in one church’s record, newest first: the oldest go first');

  // Deleting the office's record
  const gone = (d, x, o) => run(Object.assign({ week: d, answers: [ans(x)], churches: B(saw({})) }, o)).remove.length === 1;
  ok(!gone('2027-07-11', { went: MON, n: 1, nm: true }) && gone('2027-07-12', { went: MON, n: 1, nm: true }), 'the record is deleted five weeks after it went out');
  ok(!gone('2027-12-19', { ok: false, why: 'x' }) && gone('2027-12-20', { ok: false, why: 'x' }) && gone('2027-12-20', { wait: true }) && gone('2027-12-20', {}, { going: {} }), '… 200 days after it was sent, if it never went out');
  ok(gone('2027-06-08', {}, { going: {}, has: {} }) && !gone('2027-06-08', {}, { going: {} }), '… and at once when the church has no card in the office any more (out of the circle is not that)');
  r = run({ answers: [ans({ wait: true }), ans({ i: 1, ok: false })], churches: B(saw(NAMED)) });
  ok(r.count.waiting === 1 && r.count.back === 1 && !r.count.given, 'an answer that waits, or was sent back, does not go out');
}

console.log('One list of what may not be in an answer: this file and the app (Coffee.screen)');
{
  const Coffee = require('../js/coffee.js'), src = require('fs').readFileSync(__dirname + '/../js/coffee.js', 'utf8');
  const body = src.slice(src.indexOf('function screen(text, names)'), src.indexOf('/** Tidy prayer points'));
  ok(Object.keys(C.CONTACT).sort().join() === 'email,handle,link,phone' && Object.keys(C.CONTACT).every(k => body.includes('if (' + C.CONTACT[k] + ".test(s)) out.push('" + k + "')")) && (body.match(/out\.push/g) || []).length === 5,
    'the four patterns are, letter for letter, those of Coffee.screen (and it has no other but the names)');
  const texts = ['Rain', 'a@b.co', 'A @ B', '082 555 0123', '+27 (31) 555-0123', '12 people', '2027-03-08', 'http://x.y', 'www.example.org', 'WWW.x', '@me', 'x@me', 'hi @joe', '1 Peter 1:3-9', ''];
  ok(texts.every(t => Object.keys(C.CONTACT).filter(k => C.CONTACT[k].test(t)).sort().join() === Coffee.screen(t, []).sort().join()), '… and they find the same things');
}

console.log('Weeks');
ok(C.weekKey('2026-12-24') === '2026-12-21' && C.nextWeek('2026-12-24') === '2026-12-28' && C.weekKey('nonsense') === '', 'Mondays');

console.log(fails ? '\n' + fails + ' FAILED' : '\nAll circle rules tests passed');
process.exit(fails ? 1 : 0);
