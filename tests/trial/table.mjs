import fs from 'node:fs'; const [dirs, ...labels] = process.argv.slice(2); const T = {}, W = {};
for (const dir of dirs.split(',')) for (const f of fs.readdirSync(dir).filter(f => f.startsWith('steps'))) for (const l of fs.readFileSync(dir + '/' + f, 'utf8').split('\n')) { const p = l.split('\t'); if (p[0] === 'RS' && p.length > 4) { (T[p[1]] = T[p[1]] || {})[p[2]] = p[3]; W[p[1]] = p[4]; } }
console.log('id    ' + labels.map(l => l.padStart(6)).join('')); const k = i => i.replace(/(\D)(\d+)(\D)/, (m, a, b, c) => 'SCRW'.indexOf(a) + b.padStart(3, '0') + c);
Object.keys(T).sort((a, b) => k(a) < k(b) ? -1 : 1).forEach(i => console.log(i.padEnd(6) + labels.map(l => (T[i][l] || '').padStart(6)).join('') + '  ' + W[i]));
