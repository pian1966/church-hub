/* Tests for js/songs.js – the song library. Invented songs, public-domain words and made-up people only. Run: node tests/songs.test.js */
'use strict';
const fs = require('fs'), path = require('path');
const S = require('../js/songs.js'), C = require('../js/chordpro.js');
let fails = 0;
function ok(c, what) { if (!c) { fails++; console.log('  ✗ ' + what); } else console.log('  ✓ ' + what); }
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const codes = r => r.problems.map(x => x.code).join();

console.log('A song as it may be kept');
const big = S.clean({ id: 's1', t: ' Morning \n Hill ' + 'x'.repeat(200), by: 'b'.repeat(300), ccli: 'CCLI Song # 1234567', c: 'c'.repeat(300), pd: 'yes', key: 'Bb major', bpm: '72.4', time: '3/4', cp: '\r\n\r\n[G]One\r\n[C]Two\n' + 'y'.repeat(13000),
  seq: ['Verse 1', '', 'Chorus'], link: 'javascript:alert(1)', pdf: 'https://drive.example.org/x', tags: ['joy', 'joy', ' '], lang: 'af', keys: Object.fromEntries(Array.from({ length: 40 }, (_, i) => ['p' + i, 'A'])), colour: 'red' });
ok(big.t.length === 120 && big.t.startsWith('Morning Hill x') && big.by.length === 200 && big.c.length === 200 && big.cp.length === 12000 && big.cp.startsWith('[G]One\n[C]Two\n'), 'texts are cut to their limits; the chart keeps its lines');
ok(big.ccli === '1234567' && big.key === 'Bb' && big.bpm === 72 && big.time === '3/4' && same(big.seq, ['Verse 1', 'Chorus']) && same(big.tags, ['joy']) && Object.keys(big.keys).length === 30, 'number, key, tempo, order, tags; at most 30 singers');
ok(!('link' in big) && !('pd' in big) && !('id' in big) && !('colour' in big) && big.pdf, 'a link that is not a web link, unknown boxes and the id are left out; public domain only when it is true');
ok(same(S.clean(null), { t: '' }) && same(S.clean({ t: 'A', key: 'H', bpm: 4, time: 'slow', ccli: '000', keys: { a: 'x' } }), { t: 'A' }) && same(S.clean(big), big), 'nonsense is dropped; cleaning twice changes nothing');

console.log('Pages');
const page = (from, n) => ({ v: 1, s: Object.fromEntries(Array.from({ length: n }, (_, i) => ['s' + (from + i), { t: 'Song ' + (from + i) }])) });
const pages = { p0002: page(100, 12), p0001: page(0, 40) };
ok(S.fromPages(pages).length === 52 && S.fromPages(pages)[0].id === 's0' && S.fromPages([]).length === 0 && S.fromPages(null).length === 0, 'every song, with its id');
ok(S.fromPages([{ id: 'p0001', s: { a: { t: 'First' } } }, { id: 'p0002', s: { a: { t: 'Second' }, b: null } }, { id: 'other', s: { c: { t: 'x' } } }]).map(x => x.t).join() === 'First', 'a song on two pages is taken once; broken entries and other records are passed over');
ok(S.pageFor(pages, 's5') === 'p0001' && S.pageFor(pages, 'new') === 'p0002' && S.pageFor({}, 'new') === 'p0001', 'a song stays on its page; a new one goes on the first page with room');
ok(S.pageFor({ p0001: page(0, 40), p0003: page(50, 55) }, 'new') === 'p0004' && S.pageFor({ p0001: page(0, 60) }, 's59') === 'p0001', 'all full: the next new page');
ok(S.pageFor([{ id: 'p0001', s: { a: { cp: 'é'.repeat(310000) } } }], 'new') === 'p0002', 'a page that is large already takes no new song');

console.log('Keys');
const hymn = { id: 'h', t: 'Amazing Grace', by: 'John Newton', pd: true, c: 'Public domain', key: 'G', bpm: 72, time: '3/4', keys: { thandi: 'A' },
  cp: '{title: Amazing Grace}\n{sov: Verse 1}\nA[G]mazing [C]grace, how [G]sweet the sound\nThat saved a wretch like [D]me\n{eov}\n\n{soc}\n[G]Praise\n{eoc}\n\n{sov: Verse 2}\nThrough many dangers, toils and snares\n{eov}\n\n{chorus}' };
ok(S.keyFor(hymn, 'thandi') === 'A' && S.keyFor(hymn, 'sipho') === 'G' && S.keyFor(hymn, 'constructor') === 'G' && S.keyFor({}, 'x') === '' && S.keyFor(null) === '', 'the singer’s own key, else the song’s');

const nine = Array.from({ length: 9 }, (_, i) => 'Invented line ' + (i + 1)).join('\n');
const valley = { id: 'v', t: 'Valley Song', by: 'Ann Example', ccli: '1234567', c: '© 1901 Example Music', key: 'D', cp: '{title: Valley Song}\n{sov}\n' + nine + '\n{eov}\n\n{sob}\n[D]Over the bridge\n{eob}\n\n{sot}\ne|--1--|\n{eot}' };
const plain = { id: 'n', t: 'No Number', by: 'Ben Example', cp: 'La la' };
const songs = [hymn, valley, plain];
const svc = (id, date, items, more) => Object.assign({ id, date, time: '10:00', slot: '10:00', name: 'Morning service', orderOk: { at: 1, by: 'p' }, order: items.map((x, i) => Object.assign({ id: 'i' + i, k: 'song', m: 5 }, x)) }, more);
const services = [
  svc('a', '2025-11-02', [{ song: 'h', key: 'G' }]),
  svc('b', '2026-01-04', [{ song: 'h', key: 'G' }, { song: 'v' }]),
  svc('c', '2026-11-29', [{ song: 'h', key: 'A' }, { song: 'h', key: 'G' }, { song: 'n' }, { t: 'Typed Only' }]),
  svc('d', '2026-12-06', [{ song: 'v' }, { song: 'n' }], { cancelled: true }),
  svc('e', '2026-12-13', [{ song: 'v' }, { song: 'n' }], { orderOk: null }),
  svc('f', '2026-12-20', [{ song: 'gone', t: 'Taken Out' }, { song: 'v', team: true }]),
  svc('g', '2027-01-03', [{ song: 'v' }])
];

console.log('How often a song is sung');
const u = S.use(services, '2026-12-24');
ok(same(u.h, { times: 2, last: '2026-11-29', first: '2025-11-02', fresh: false }), 'under two keys it is one song, once a service; only the last 12 months are counted, the first time is remembered');
ok(same(u.v, { times: 1, last: '2026-01-04', first: '2026-01-04', fresh: false }), 'a cancelled service, a draft, one still to come and an item for the team only don’t count');
ok(u.n.fresh === true && u.n.times === 1 && S.use(services, '2027-01-24').n.fresh === false && S.use(services, '2027-01-23').n.fresh === true, 'new for the first 8 weeks');
ok(same(S.use(services, '2026-11-29').h.last, '2026-11-29') && same(S.use([], '2026-12-24'), {}) && same(S.use(null, '2026-12-24'), {}), 'today counts; no services, nothing');

console.log('The CCLI report');
const rep = S.ccli(services, songs, '2026-01-01', '2026-12-31', { licence: '7654321', kinds: ['digital', 'print'] });
ok(same(rep.rows, [{ id: 'v', title: 'Valley Song', ccli: '1234567', times: 1, digital: 1, print: 1 }]) && rep.licence && same(rep.kinds, ['digital', 'print']), 'title, number and a count for each ticked kind');
ok(rep.missing.map(x => x.title).join() === 'No Number,Taken Out,Typed Only' && rep.missing[0].digital === 1, 'songs with no number are listed apart, also a typed title and a song no longer in the library');
ok(rep.pd === 1 && !JSON.stringify(rep).includes('Amazing'), 'a public-domain song is left out and counted');
const jan = S.ccli(services, songs, '2026-01-04', '2026-01-04', { kinds: { record: true, print: false } });
ok(!jan.licence && same(jan.kinds, ['record']) && jan.rows[0].record === 1 && jan.rows.length === 1, 'both days count; no licence number is said, and the songs are still listed');
ok(same(S.ccli(services, songs, '2026-01-01', '2026-12-31').rows[0], { id: 'v', title: 'Valley Song', ccli: '1234567', times: 1 }), 'nothing ticked: only how often');
ok(S.csv(rep.table) === 'Title,CCLI number,Digital,Print\r\nValley Song,1234567,1,1', 'as a CSV file');
ok(S.csv([['=1+1', 'Say "hi", all', -2, null]]) === '"\'=1+1","Say ""hi"", all",-2,', 'commas and quotes are kept; nothing typed runs as a formula');

console.log('Sections and the set list');
ok(same(S.sections(hymn).map(x => x.key), ['Verse 1', 'Chorus', 'Verse 2', 'Chorus']) && S.sections(hymn)[3].repeat && same(S.sections(hymn)[3].words, [['Praise']]), 'the chart’s sections, a repeated chorus written out');
ok(same(S.sections(valley).map(x => x.key), ['Verse', 'Bridge', 'Tab']) && S.sections(valley)[2].words.length === 0 && same(S.sections({ cp: 'One\n\nTwo' }).map(x => x.key), ['Part 1', 'Part 2']) && S.sections({}).length === 0, 'sections without a label get a name; tab has no words');
const day = svc('x', '2026-12-27', [{ k: 'welcome' }, { song: 'h', key: 'A' }, { song: 'v' }, { t: 'Typed Only' }, { k: 'reading', ref: 'John 1:1-5', note: 'Secret note' }, { k: 'sermon', t: 'Light' },
  { k: 'other', t: 'Sound check', team: true }, { song: 'n' }]);
const set = S.setList(Object.assign({}, day, { orderOk: null }), songs);
ok(same(set.rows[0], { n: 1, item: 'i1', song: 'h', title: 'Amazing Grace', key: 'A', bpm: 72, time: '3/4', sections: ['Verse 1', 'Chorus', 'Verse 2', 'Chorus'], found: true }), 'order, title, that day’s key, tempo, time and sections (a draft too)');
ok(set.rows[1].key === 'D' && set.rows[2].title === 'Typed Only' && !set.rows[2].found && set.rows.length === 4, 'the song’s own key when none is set; a song not in the library by its title');
ok(set.text.startsWith('1. Amazing Grace – A – 72 bpm – 3/4\n   Verse 1, Chorus, Verse 2, Chorus\n2. Valley Song – D\n') && set.table.length === 5 && set.table[1][3] === 72, 'as text and as a table');
const seq = Object.assign({}, hymn, { seq: ['Verse 2', 'chorus', 'Nothing like it', 'Verse 1'] });
ok(same(S.setList(day, [seq]).rows[0].sections, ['Verse 2', 'Chorus', 'Verse 1']) && S.setList(day, [Object.assign({}, hymn, { seq: ['x'] })]).rows[0].sections.length === 4, 'the song’s own order of sections; one that fits nothing is passed over');

console.log('Slides');
const deck = S.slides(day, songs, { licence: '7654321' }, { bible: { code: 'AFR83', name: 'Afrikaans 1983' } }), of = (d, id) => d.filter(x => x.item === id);
ok(deck[0].kind === 'title' && deck[0].title === 'Morning service' && same(deck[0].lines, ['Sun 27 Dec 2026', '10:00']) && deck[1].kind === 'item' && deck[1].title === 'Welcome', 'a title slide, then the items in order, others by their title');
ok(of(deck, 'i1')[0].kind === 'song' && of(deck, 'i1')[0].title === 'Amazing Grace' && same(of(deck, 'i1')[0].lines, ['John Newton']) && same(of(deck, 'i1')[0].foot, ['Public domain']) && same(of(deck, 'i1').slice(1).map(x => x.lines), [['Amazing grace, how sweet the sound', 'That saved a wretch like me'], ['Praise'], ['Through many dangers, toils and snares'], ['Praise']]), 'a song: title and writers, then one section to a slide, words only');
ok(same(of(deck, 'i2')[0].foot, ['© 1901 Example Music', 'CCLI Song # 1234567', 'CCLI Licence # 7654321']) && of(deck, 'i2').slice(1).map(x => x.lines.length).join() === '5,4,1', 'copyright line, song and licence number; a 9-line verse is split in 5 and 4');
ok(same(of(deck, 'i4'), [{ kind: 'bible', item: 'i4', title: 'John 1:1-5', lines: ['Afrikaans 1983'], foot: [], why: '' }]) && of(deck, 'i5')[0].kind === 'item' && of(deck, 'i5')[0].title === 'Light', 'a reading is its reference and the translation’s name only');
ok(!/Secret|Sound check/.test(JSON.stringify(deck)) && of(deck, 'i3')[0].why === 'not-found' && of(deck, 'i7')[1].lines[0] === 'La la', 'never a note or an item for the team');
const free = S.slides(day, songs, {}, {});
ok(of(free, 'i1').length === 5 && of(free, 'i2').length === 1 && of(free, 'i2')[0].why === 'no-licence' && of(free, 'i7').length === 1 && !/Invented line|La la|Licence #/.test(JSON.stringify(free)) && same(S.slides(day, songs), S.slides(day, songs, null, null)), 'no licence number: only public-domain words');
ok(S.slides(Object.assign({}, day, { orderOk: null }), songs, {}).length === 0 && S.slides(Object.assign({}, day, { cancelled: true }), songs, {}).length === 0 && S.slides(null).length === 0, 'nothing for a draft or a cancelled service');
ok(S.slides(day, [Object.assign({}, hymn, { cp: '' })], {}).filter(x => x.item === 'i1')[0].why === 'no-words', 'a song without words says so');

console.log('A song from a file');
const words = S.importText(['Morning Hill', '', 'Verse 1', 'We walk the hill at morning', '', 'Chorus', '', 'Sing, valley, sing', '', '[Verse 2]', 'We walk the hill at evening', '', 'Chorus', '', 'Ann Example | Ben Example',
  'CCLI Song # 1234567', '© 1901 Example Music', 'For use solely with the SongSelect® Terms of Use. All rights reserved. www.ccli.com', 'CCLI License # 7654321', ''].join('\r\n'), 'x.txt');
ok(words.song.t === 'Morning Hill' && words.song.by === 'Ann Example, Ben Example' && words.song.ccli === '1234567' && words.song.c === '© 1901 Example Music' && !words.song.pd && words.problems.length === 0 && words.ask === null, 'words only, as SongSelect gives them: title, writers, number and copyright line');
ok(!/CCLI|7654321|Terms|Example/.test(words.song.cp) && same(S.sections(words.song).map(x => x.key), ['Verse 1', 'Chorus', 'Verse 2', 'Chorus']) && same(C.words(C.parse(words.song.cp)).map(x => x.lines[0]), ['We walk the hill at morning', 'Sing, valley, sing', 'We walk the hill at evening', 'Sing, valley, sing']), 'those last lines are not words to sing (and the downloader’s licence number is not kept); headings are sections');
const bare = S.importText('First words here\nand a second line\n\nThird line', 'song.txt');
ok(bare.song.t === 'First words here' && codes(bare) === 'title-line' && C.words(C.parse(bare.song.cp))[0].lines.length === 2, 'no title apart: the first line is the title, stays in the words, and that is said');
const cho = '{title: Morning Hill}\n{artist: Ann Example}\n{key: G}\n{tempo: 72}\n{time: 3/4}\n\n{comment: Verse 1}\n[G]We walk the [C]hill at [D/F#]morning\n\n{comment: Bridge}\n[Em]Sing\n\nCCLI Song # 1234567\n© Public Domain\nCCLI License # 7654321';
const chart = S.importText(cho, 'x.pro');
ok(chart.song.key === 'G' && chart.song.bpm === 72 && chart.song.time === '3/4' && chart.song.pd === true && chart.song.by === 'Ann Example' && same(S.sections(chart.song).map(x => x.key), ['Verse 1', 'Bridge']) && chart.ask === null && !chart.problems.length, 'a ChordPro file with comments for headings');
const grace = S.importText(fs.readFileSync(path.join(__dirname, 'fixtures', 'amazing-grace.cho'), 'utf8'), 'amazing-grace.cho');
ok(grace.song.t === 'Amazing Grace' && grace.song.pd && grace.song.by === 'John Newton' && grace.song.key === 'F' && !grace.song.ccli && !grace.problems.length && S.sections(grace.song).filter(x => x.key === 'Verse 1').length === 1, 'a file with its own sections keeps them');
const nameless = S.importText('[G]We walk the [D]hill\n[H7]And sing [G]', 'C:\\Songs\\morning_hill.cho');
ok(nameless.song.t === 'morning hill' && codes(nameless) === 'no-key,title-file,not-chord' && nameless.problems[2].line === 2 && /G\.$/.test(nameless.problems[0].text) && !nameless.song.key, 'no title: the file’s name; the problems say the line of the file; a likely key is only suggested');
ok(codes(S.importText('G   D   G\nWe walk the hill', 'a.txt')).includes('chords-above') && codes(S.importText('Title\n\nCaf\uFFFD', '')) === 'letters', 'chords on lines of their own, and letters that could not be read, are said');
ok(S.importText('', 'a').song === null && S.importText(null).problems[0].code === 'empty' && S.importText('%PDF-1.4 x').problems[0].code === 'not-text' && S.importText('{\\rtf1 x}').song === null, 'an empty file, a PDF or a word-processor file is no song');
const long = S.importText('Long\n\n' + 'la la la la\n'.repeat(1500));
ok(codes(long) === 'long' && long.song.cp.length <= 12000, 'too long: said, and cut');
ok(S.importText('My title\n\nLine one\nAnn Example wrote this\nCCLI Song # 1234567').song.by === undefined, 'a line of a verse is never taken for the writer');

console.log('What a capo in a file means');
const shapes = S.importText(cho.replace('{key: G}', '{key: G}\n{capo: 2}'));
ok(same(shapes.ask, { capo: 2, choices: [{ answer: 'shapes', key: 'A', chords: 'A D E/G# F#m' }, { answer: 'sounding', key: 'G', chords: 'G C D/F# Em' }] }) && shapes.song.key === 'G' && /\[G\]We walk the \[C\]/.test(shapes.song.cp), 'it is asked, and the chords stay as they are');
const up = S.capoAnswer(shapes, 'shapes'), stay = S.capoAnswer(shapes, 'sounding');
ok(up.ask === null && up.song.key === 'A' && /\[A\]We walk the \[D\]hill at \[E\/G#\]morning/.test(up.song.cp) && up.song.by === 'Ann Example' && up.song.ccli === '1234567', 'shapes to play: every chord moves up by the capo');
ok(stay.ask === null && same(stay.song, shapes.song), 'the chords that sound: nothing changes');
ok(S.capoAnswer(shapes, '') === shapes && S.capoAnswer(shapes, 'yes').ask && S.capoAnswer(chart, 'shapes') === chart, 'no answer: it still asks; nothing asked, nothing changed');
const already = S.capoAnswer(S.importText(cho.replace('{key: G}', '{key: A}\n{capo: 2}').replace('[Em]Sing', '[Em]Sing [G]')), 'shapes');
ok(already.song.key === 'A' && /\[A\]We walk the \[D\]/.test(already.song.cp), 'a file with G shapes that already names A stays in A');
const nokey = S.importText('{title: X}\n{comment: Capo 2nd fret}\n[G]La [D]la [G]\n{sot}\ne|--1--|\n{eot}');
ok(nokey.ask && nokey.ask.capo === 2 && nokey.ask.choices[0].key === '' && codes(S.capoAnswer(nokey, 'shapes')) === 'no-key,capo-tab' && /like A\./.test(S.capoAnswer(nokey, 'shapes').problems[0].text), '“Capo 2nd fret” in a comment is a capo too; tab is not moved, and that is said');
ok(S.importText('{title: X}\n{capo: 0}\n[G]La').ask === null && S.importText('{title: X}\n{capo: 3}\nLa').ask === null && S.capoAsk(shapes.song.cp).capo === 2 && S.capoAsk('') === null, 'no capo, or no chords: nothing to ask');

console.log('Finding a song while its title is typed');
{
  const lib = [
    { id: 'a', t: 'Amazing Grace', by: 'John Newton', cp: '[G]A[C]mazing grace how sweet the sound' },
    { id: 'b', t: 'Be Thou My Vision', tags: ['guidance'] },
    { id: 'c', t: 'Great Is Thy Faithfulness', cp: 'Morning by morning new mercies' },
    { id: 'd', t: 'Nkosi Sikelel’ iAfrika' }, { id: 'e', t: 'Hóly, Holy' }
  ].concat(Array.from({ length: 12 }, (_, i) => ({ id: 'x' + i, t: 'Zion song ' + String.fromCharCode(65 + i) })));
  const ids = q => S.find(lib, [], q).songs.map(x => x.id).join();
  ok(ids('mazi') === 'a' && ids('GRACE amaz') === 'a' && ids('holy ho') === 'e' && ids('sikelel iafr') === 'd', 'any part of a title, whatever the capitals, accents and commas');
  ok(ids('mercies') === 'c' && ids('guidan') === 'b' && ids('newt') === 'a', 'by its words, tags or writers too');
  ok(ids('a') === '' && ids('  ') === '' && ids('zz') === '' && S.find(lib, [], 'zion').songs.length === 8, 'from 2 letters, 8 at the most');
  ok(ids('gr') === 'c,a' && ids('great') === 'c', 'a title that starts with it comes first');
  const plans = [
    { id: 's1', date: '2026-01-04', order: [{ k: 'song', t: 'Rock of my heart', key: 'D' }, { k: 'song', t: 'Amazing grace' }, { k: 'song', t: 'Amazing Grace (verses)', song: 'a' }, { k: 'reading', t: 'Rock passage' }] },
    { id: 's2', date: '2026-03-01', order: [{ k: 'song', t: 'rock of my heart', key: 'E' }, { k: 'song', t: 'Rock on', song: 'gone' }] },
    { id: 's3', date: '2026-04-01', order: [{ k: 'song', t: 'Rock typed today' }] }
  ];
  const f = S.find(lib, plans, 'rock', 's3');
  ok(same(f.typed, [{ t: 'rock of my heart', key: 'E' }, { t: 'Rock on', key: '' }]) && !f.songs.length && !f.exact, 'titles typed in other plans that are not in the library, the newest first, once each');
  ok(!S.find(lib, plans, 'amazing', 's3').typed.length && S.find(lib, [], 'amazing grace').exact && !S.find(lib, [], 'amazing').exact, 'a library song’s title is not offered twice, and is known as there already');
}

if (fails) { console.log('\n' + fails + ' song test(s) FAILED'); process.exit(1); }
console.log('\nAll song tests passed');
