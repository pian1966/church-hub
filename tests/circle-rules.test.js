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

console.log('Weeks');
ok(C.weekKey('2026-12-24') === '2026-12-21' && C.nextWeek('2026-12-24') === '2026-12-28' && C.weekKey('nonsense') === '', 'Mondays');

console.log(fails ? '\n' + fails + ' FAILED' : '\nAll circle rules tests passed');
process.exit(fails ? 1 : 0);
