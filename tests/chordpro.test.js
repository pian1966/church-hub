/* Tests for js/chordpro.js – chord charts in ChordPro. Public-domain hymns and invented words only.
 * Run: node tests/chordpro.test.js */
'use strict';
const fs = require('fs'), path = require('path');
const C = require('../js/chordpro.js');
let fails = 0;
function ok(c, what) { if (!c) { fails++; console.log('  ✗ ' + what); } else console.log('  ✓ ' + what); }
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const chordsOf = s => s.sections.flatMap(x => x.lines).flatMap(l => l.kind === 'line' ? l.pairs.map(p => p.chord).filter(Boolean) : []).join(' ');
const codes = s => s.problems.map(p => p.code + '@' + p.line).join(' ');

const hymn = fs.readFileSync(path.join(__dirname, 'fixtures/amazing-grace.cho'), 'utf8').replace(/\r\n/g, '\n');
const song = C.parse(hymn);
// A minor key, with made-up words
const minor = C.parse('{t: The Lamp on the Hill}\n{key: Dm}\n{soc}\n[Dm]Small the [A/C#]lamp and [Dm/C]long the [Bm7b5]night,\n[Bb]still it [Gm]keeps the [A7]hill in [Dm]sight\n{eoc}\n');

console.log('Reading');
ok(song.title === 'Amazing Grace' && song.artist === 'Traditional' && song.lyricist === 'John Newton' && song.key === 'F' && song.capo === 3 &&
  song.tempo === '72' && song.time === '3/4' && song.copyright === 'Public domain' && song.ccli === '0000000' && !song.problems.length, 'title, artist, key, capo, tempo, time, copyright and CCLI number; no problems');
const other = C.parse('{t: A}\n{st: B}\n{meta: artist C}\n{artist: D}\n{meta: ccli 12}\n[C]x');
ok(other.title === 'A' && other.subtitle === 'B' && other.artist === 'C; D' && other.ccli === '12', 'short names, {meta: …}, and two artists');
ok(song.sections.map(s => s.type || '-').join() === '-,verse,chorus,verse,chorus,bridge,tab', 'verse, chorus, bridge and tab sections, in long and short form');
ok(song.sections[1].label === 'Verse 1' && song.sections[3].label === 'Verse 2' && C.parse('{sov label="Verse 9"}\nx\n{eov}').sections[0].label === 'Verse 9', 'section labels');
ok(song.sections[4].repeat && !song.sections[4].lines.length, '{chorus} is a repeated chorus');
ok(same(song.sections[0].lines[0], { kind: 'comment', text: 'Intro', style: '' }) && C.parse('{ci: soft}\n{cb: loud}').sections[0].lines.map(l => l.style).join() === 'italic,box', 'comments of each kind');
ok(same(song.sections[1].lines[0].pairs.slice(0, 3), [{ chord: '', words: 'A' }, { chord: 'F', words: 'mazing ' }, { chord: 'F/A', words: 'grace, how ' }]), 'chords inside words');
ok(same(song.sections[0].lines[1].pairs.map(p => p.chord), ['F', 'Bb', 'F/C', 'C7']), 'a line with only chords');
ok(same(C.parse(hymn.replace(/\n/g, '\r\n')), song) && same(C.parse('\uFEFF' + hymn.replace(/\n/g, '\r')), song), 'Windows (and old Mac) line ends, and a byte order mark');
ok(same(song.extra.map(x => x.kind), ['source', 'directive']) && song.extra[1].name === 'x_church_note' && !C.layout(song).sections.some(s => s.lines.some(l => JSON.stringify(l).includes('piano'))), 'unknown directives and # lines are kept and not shown');
const odd = C.parse('{title: A}\n{start_of_intro}\n[G]La\n{end_of_intro}\n{start_of_constructor}\n{end_of_constructor}\n{constructor: x}\n{start_of_abc}\n[G] not read\n{end_of_abc}');
ok(odd.sections[0].type === 'part' && odd.sections[0].name === 'intro' && chordsOf(odd) === 'G' && odd.sections[3].lines[0].kind === 'raw' && !odd.problems.length, 'other sections: their chords are read; abc and the like are kept as they are');

console.log('A broken file');
const broken = C.parse('{title: A}\n{title: B}\n{capo: high}\n{key: H}\n{tempo: fast}\n{soc}\nHello [G world\n{start_of_verse}\n[H7]x\n{end_of_chorus}\n{comment: y\n{new_song}\n{soc} and words\n');
ok(codes(broken) === 'second-title@2 capo@3 key@4 tempo@5 unclosed@6 bracket@7 unclosed@8 not-chord@9 stray-end@10 brace@11 second-song@12 brace@13', 'a plain list of problems with line numbers: ' + codes(broken));
ok(broken.problems.every(p => typeof p.text === 'string' && p.text === C.PROBLEMS[p.code] && !/\bturn\b/i.test(p.text)), 'each in plain words');
ok(codes(C.parse('{chorus}\nx')) === 'no-chorus@1 no-title@1' && codes(C.parse('  \n')) === 'empty@1' && codes(C.parse('a\u0000b')) === 'not-text@1', 'no chorus to repeat, no title, empty, not text');
let threw = false;
['', null, undefined, 42, {}, '{', '}', '[', ']', '[[[]]]', '{:}', '{ }', '{soc}', '{eot}', '{sot}\n{soc}\nx', '{meta}', '{meta: }', '{key:}', '#', '[*]', '[]', 'x'.repeat(5000), ' '.repeat(100000) + 'x',
  '[' + 'maj'.repeat(12) + 'x]', '[' + 'b1'.repeat(19) + 'x]'].forEach(t => {
  try { const s = C.parse(t); C.layout(s, { steps: 1, capo: 2 }); C.words(s); C.toChordPro(C.transpose(s, 'G')); C.numbers(s); } catch (e) { threw = true; console.log(e); }
});
ok(!threw, 'nothing a file holds makes it throw');

console.log('Chords');
const yes = ['C', 'F#', 'Bb', 'B♭', 'Am', 'Bbm', 'C7', 'Cmaj7', 'CM7', 'Dm7', 'Dsus', 'Dsus4', 'Gsus2', 'A7sus4', 'Cadd9', 'C2', 'C5', 'C6/9', 'Bdim', 'Bdim7', 'B°', 'Bø7', 'Caug', 'C+', 'Cm7b5', 'E7#9', 'C13', 'Am(maj7)', 'C(add9)', 'CmMaj7', 'D/F#', 'F#m7/C#', 'Gm/Bb', 'N.C.', 'NC', '(G)', 'G D', '| C | G/B |', '/B'];
const no = ['Intro', 'Chorus', 'Bridge', 'Coda', 'End', 'Fine', 'Add', 'Dad', 'Am I', 'x2', 'H7', 'Bee', '', ' ', '|', 'softly', 'Gmaj7x', 'C/H'];
const isChord = t => C.parse('[' + t + ']x').sections[0].lines[0].pairs[0].chord === t.trim() && !!t.trim();
ok(yes.every(isChord), 'roots with sharps and flats, minor, 7, maj7, sus, add, dim, aug, slash chords, N.C.: ' + yes.filter(t => !isChord(t)).join(', '));
ok(!no.some(isChord), 'not chords: ' + no.filter(isChord).join(', '));
ok(same(C.parseChord('F#m7/C#'), { root: 'F#', suffix: 'm7', bass: 'C#', minor: true }) && !C.parseChord('Cmaj7').minor && C.parseChord('Intro') === null, 'parseChord');
const kept = C.parse('[G]Sing [x2] [Last time]');
ok(same(kept.sections[0].lines[0].pairs, [{ chord: 'G', words: 'Sing [x2] [Last time]' }]) && !kept.problems.some(p => p.code !== 'no-title'), 'text in brackets that is not a chord is kept as it is');
ok(same(song.sections[2].lines[0].pairs.slice(-1), [{ chord: '', words: '', note: 'softly' }]), 'an annotation [*softly] is a note, not a chord');

console.log('Transposing');
const inG = C.transpose(song, 'G');
ok(inG.key === 'G' && chordsOf(inG).startsWith('G C G/D D7 G G/B C G G Em D') && inG.sections[0].lines[1].pairs[2].chord === 'G/D', 'to a key, slash chords and all');
ok(C.transpose(song, 2).key === 'G' && chordsOf(C.transpose(song, 2)) === chordsOf(inG) && chordsOf(C.transpose(song, -10)) === chordsOf(inG) && chordsOf(C.transpose(song, 14)) === chordsOf(inG), 'by steps, up or down');
ok(inG.sections[6].lines[0].text === 'e|---1---3---|' && inG.sections[2].lines[0].pairs[2].note === 'softly' && inG.sections[3].lines[1].pairs.slice(-1)[0].chord === 'N.C.', 'tab, notes and N.C. stay');
const eInF = C.transpose(C.parse('{key: E}\n[E]a [A]b [B7]c [C#m]d [D#dim]e [G]f [E/G#]g [A#dim]h'), 'F');
ok(chordsOf(eInF) === 'F Bb C7 Dm Edim Ab F/A Bdim', 'spelled to suit the new key (Bb not A#, F/A): ' + chordsOf(eInF));
ok(chordsOf(C.transpose(C.parse('{key: D}\n[A]x [C#dim]y [A/C#]z'), 'F#')) === 'C# Fdim C#/F', 'F, not E sharp');
ok(chordsOf(C.transpose(C.parse('{key: C}\n[C]a [E]b [E/G#]c [Ab]d'), 'Eb')) === 'Eb G G/B B', 'never Cb, Fb or a double sharp or flat');
ok(chordsOf(C.transpose(C.parse('{key: Eb}\n[Eb]a [G#]b'), 'F')) === 'F Bb', 'a note of the new key is spelled as the key spells it');
const dUp = C.transpose(minor, 'Em'), dDown = C.transpose(minor, -2);
ok(dUp.key === 'Em' && chordsOf(dUp) === 'Em B/D# Em/D C#m7b5 C Am B7 Em', 'a minor key: ' + chordsOf(dUp));
ok(dDown.key === 'Cm' && chordsOf(dDown) === 'Cm G/B Cm/Bb Am7b5 Ab Fm G7 Cm', 'a minor key with flats: ' + chordsOf(dDown));
ok(C.transpose(minor, 'E').key === 'Em' && C.transpose(song, 'Dm').key === 'D' && C.transpose(minor, 'Db').key === 'C#m', 'a minor song stays minor, a major one major');
const back = [];
['C', 'Db', 'D', 'Eb', 'E', 'F#', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'].forEach(k => {
  const up = C.transpose(song, k);
  if (chordsOf(C.transpose(up, 'F')) !== chordsOf(song)) back.push(k);
});
for (let n = 1; n < 12; n++) if (chordsOf(C.transpose(C.transpose(minor, n), -n)) !== chordsOf(minor)) back.push(n);
ok(!back.length && same(C.transpose(C.transpose(song, 5), -5), song) && same(C.transpose(C.transpose(C.transpose(song, 3), 4), -7), song), 'up and back down gives the original: ' + back.join());
ok(chordsOf(C.transpose(C.parse(C.toChordPro(C.transpose(minor, 'Em'))), 'Dm')) === chordsOf(minor), 'also after writing the file in the new key and reading it again');
ok(same(C.transpose(song, 'what'), song) && same(C.transpose(song, 12), song) && same(C.transpose(C.parse('just words'), 2), C.parse('just words')), 'nothing to do: unchanged');
const noKey = C.parse('{t: A}\n[Ab]a [Eb]b [Ab]c');
ok(C.keyOf(noKey).name === 'Ab' && C.keyOf(noKey).guessed && C.transpose(noKey, 2).key === 'Bb' && C.transpose(noKey, 2).keyGuessed && C.layout(noKey).keyGuessed && !C.layout(song).keyGuessed, 'a song with no key: guessed from its last chord, and says so');
const mod = C.transpose(C.parse('{key: C}\n[C]a [G]b\n{key: D}\n[D]c [F#m]d'), 'Db');
ok(chordsOf(mod) === 'Db Ab Eb Gm' && mod.sections[0].lines[1].value === 'Eb', 'a change of key in the song moves with it: ' + chordsOf(mod));
const grid = C.transpose(C.parse('{key: G}\n{sog}\n| G . D/F# . | Em . C . |\n{eog}'), 'F');
ok(grid.sections[0].lines[0].text === '| F . C/E . | Dm . Bb . |', 'chords in a grid');
ok(same(C.keys(), ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']) && C.keys(true).length === 12 && C.parseKey('A minor').name === 'Am' && C.parseKey('Bb major').name === 'Bb' && C.parseKey('H') === null, 'the keys to choose from, and reading one');

console.log('Capo and numbers');
ok(C.shapeKey('A', 2) === 'G' && C.shapeKey('F', 3) === 'D' && C.shapeKey('Bbm', 1) === 'Am' && C.shapeKey('Eb', 0) === 'Eb' && C.soundingKey('G', 2) === 'A' && C.shapeKey('?', 2) === '', 'which shapes to play for a sounding key');
ok(same(C.capoOptions('F').filter(o => o.easy).map(o => o.capo + o.key), ['1E', '3D', '5C']) && C.capoOptions('F').length === 8, 'the capo choices');
const capo = C.withCapo(song, 3);
ok(capo.shapeKey === 'D' && capo.key === 'F' && capo.capo === 3 && chordsOf(capo).startsWith('D G D/A A7') && chordsOf(C.transpose(capo, 'F')) === chordsOf(song), 'the song in capo shapes');
ok(chordsOf(C.withCapo(capo, 0)) === chordsOf(song) && chordsOf(C.withCapo(capo, 1)).startsWith('E A E/B B7'), 'another capo from a capo copy starts from the sounding chords');
ok(C.number('D/F#', 'G') === '5/7' && C.number('Em7', 'G') === '6m7' && C.number('D7', 'G') === '5(7)' && C.number('F', 'G') === 'b7' && C.number('C#dim', 'G') === '#4dim' && C.number('Gb', 'C') === 'b5' && C.number('N.C.', 'G') === 'N.C.' && C.number('Intro', 'G') === '' && C.number('G', 'x') === '', 'Nashville numbers for a key');
ok(C.number('Eb', 'Bb') === '4' && C.number('Dm', 'Dm') === '6m' && C.number('A/C#', 'Dm') === '3/#5' && C.number('Dm', 'Dm', true) === '1m' && C.number('Bb', 'Dm', true) === 'b6', 'flat keys and minor keys');
ok(chordsOf(C.numbers(song)).startsWith('1 4 1/5 5(7) 1 1/3 4 1 1 6m 5') && same(chordsOf(C.numbers(inG)), chordsOf(C.numbers(song))), 'the whole song as numbers, the same in any key');

console.log('For a screen, and for slides');
const l = C.layout(song);
ok(l.title === 'Amazing Grace' && l.key === 'F' && l.capo === 3 && l.ccli === '0000000' && l.sections.map(s => s.type + s.number + (s.repeat ? 'r' : '')).join() === '0,verse1,chorus1,verse2,chorus1r,bridge1,tab1', 'sections, numbered by kind');
ok(same(l.sections[4].lines, l.sections[2].lines) && l.sections[4].repeat, 'a repeated chorus is written out');
ok(same(l.sections[1].lines[0].pairs[0], { chord: '', words: 'A', note: '', joins: true }) && !l.sections[1].lines[0].pairs[1].joins && l.sections[0].lines[1].hasChords && !l.sections[0].lines[1].hasWords, 'pairs of chord and words; which join into one word; chord-only lines');
ok(C.layout(song, { key: 'G' }).key === 'G' && C.layout(song, { steps: 2 }).sections[1].lines[0].pairs[1].chord === 'G' && C.layout(song, { key: 'G', capo: 5 }).shapeKey === 'D' && C.layout(song, { capo: 0 }).capo === 0 && C.layout(song, { numbers: true }).sections[1].lines[0].pairs[1].chord === '1', 'another key, capo shapes or numbers');
ok(C.layout(C.parse('{soc}\nA\n{eoc}\n{c: x}\n{chorus: Nothing}')).sections.slice(-1)[0].lines[0].pairs[0].words === 'A', 'a repeat with an unknown label takes the last chorus');
const w = C.words(song);
ok(w.map(b => b.type).join() === 'verse,chorus,verse,chorus,bridge' && w[0].lines[0] === 'Amazing grace, how sweet the sound' && w[1].lines.join('|') === 'Praise, praise, praise|Sing it again' && same(w[3].lines, w[1].lines), 'words only, for slides: no chords, comments, notes or tab');
ok(C.words(C.parse('{sov}\nOne\n\nTwo\n{eov}')).length === 2, 'a blank line starts a new slide');

console.log('Writing back');
const files = [hymn, C.toChordPro(minor), '{t: A}\n{t: B}\n{capo: x}\n{key:}\nwords [x] [\n{comment: hi\n\n\n# note\n{np}\n\n{sot}\n\n  e|--\n{eot}\n{key: G}\n{start_of_part}\n{end_of_part}', '[C]no header', '{x_a}\n{soc}\n\na\n\n{eoc}\n{chorus: Again}\n[G]b\n{key: A}\nc'];
const strip = s => { const x = JSON.parse(JSON.stringify(s)); delete x.problems; return x; };
ok(files.every(f => same(strip(C.parse(C.toChordPro(C.parse(f)))), strip(C.parse(f)))), 'writing a song and reading it again gives the same song');
ok(files.every(f => { const once = C.toChordPro(C.parse(f)); return C.toChordPro(C.parse(once)) === once; }), 'and the same text the next time');
const out = C.toChordPro(song);
ok(['{title: Amazing Grace}', '{capo: 3}', '{ccli: 0000000}', '{x_church_note: piano starts}', '{start_of_chorus}', '{end_of_tab}', '{chorus}', '{start_of_verse: Verse 1}', 'A[F]mazing [F/A]grace', '[*softly]'].every(x => out.includes(x)) && !out.includes('\r'), 'in the long form');
ok(C.toChordPro(C.parse('')) === '' && C.parse('{t: <b>x</b>}').title === '<b>x</b>', 'an empty song is empty; text is plain text, for the screen to escape');

if (fails) { console.log('\n' + fails + ' failed'); process.exit(1); }
console.log('\nAll ChordPro tests passed');
