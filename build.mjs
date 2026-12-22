// house.js + walk.js + app.js + shell.html → index.html（1ファイル）。 node build.mjs
import { readFileSync as r, writeFileSync as w } from 'node:fs';
const d = new URL('.', import.meta.url), f = n => r(new URL(n, d), 'utf8');
const html = f('shell.html').replace('/*APP*/', () => (f('house.js') + '\n' + f('walk.js')).replace(/^export /gm, '') + '\n' + f('app.js'));
w(new URL('index.html', d), html);
