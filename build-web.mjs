// Makes the website version of the tour in docs/ (GitHub Pages shows that folder).   Usage:  node build-web.mjs
// Same tour as the one-file kiosk version, but the photos stay separate files, so a visitor only downloads the places they open.
import { readFileSync as rd, writeFileSync, mkdirSync, rmSync, cpSync, existsSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const root = dirname(fileURLToPath(import.meta.url)), src = p => join(root, 'src', p), out = p => join(root, 'docs', p);
const text = p => rd(src(p), 'utf8');
// "?v=..." changes whenever the file changes, so visitors never see an old copy
const stamp = (...files) => { const h = createHash('sha1'); files.forEach(f => h.update(rd(src(f)))); return '?v=' + h.digest('hex').slice(0, 8); };

let data = text('js/tour-data.js');
const used = [...data.matchAll(/image:\s*"photos\/([^"]+)\.js"/g)].map(m => m[1]);
for (const n of used) if (!existsSync(src(`photos/${n}.jpg`))) throw new Error(`Missing photo: src/photos/${n}.jpg`);
const sharp = existsSync(src('hd')) ? readdirSync(src('hd')).filter(n => used.includes(n)) : [];
for (const n of sharp) if (readdirSync(src(`hd/${n}`)).length !== 32) throw new Error(`src/hd/${n} should have 32 pieces`);

rmSync(out(''), { recursive: true, force: true });
for (const d of ['css', 'js', 'img', 'photos', 'thumbs', 'hd']) mkdirSync(out(d), { recursive: true });
cpSync(src('css'), out('css'), { recursive: true });
cpSync(src('img'), out('img'), { recursive: true });
for (const n of used) for (const d of ['photos', 'thumbs']) cpSync(src(`${d}/${n}.jpg`), out(`${d}/${n}.jpg`));
for (const n of sharp) cpSync(src(`hd/${n}`), out(`hd/${n}`), { recursive: true });

data = data.replace(/"photos\/([^"]+)\.js"/g, (_, n) => `"photos/${n}.jpg${stamp(`photos/${n}.jpg`)}"`)
  .replace(/"(thumbs\/[^"]+\.jpg)"/g, (_, p) => `"${p}${stamp(p)}"`);
const hdStamp = sharp.length ? stamp(...sharp.flatMap(n => readdirSync(src(`hd/${n}`)).sort().map(f => `hd/${n}/${f}`))) : '';
data += `\nwindow.TOUR_HD = ${JSON.stringify({ cols: 8, rows: 4, w: 1488, h: 992, url: 'hd/', v: hdStamp, places: sharp })};\n`;
writeFileSync(out('js/tour-data.js'), data);
for (const f of ['viewer', 'tour', 'building', 'kiosk']) cpSync(src(`js/${f}.js`), out(`js/${f}.js`));

const css = ['css/fonts.css', 'css/base.css', 'css/tour3d.css'].map(p => `  <link rel="stylesheet" href="${p}${stamp(p)}">`).join('\n');
const dataStamp = '?v=' + createHash('sha1').update(data).digest('hex').slice(0, 8);
const js = ['tour-data', 'viewer', 'tour', 'building', 'kiosk'].map(f => `  <script src="js/${f}.js${f === 'tour-data' ? dataStamp : stamp(`js/${f}.js`)}"></script>`).join('\n');
const html = text('index.html').replace('  <!-- build:css -->', () => css).replace('  <!-- build:js -->', () => js);
writeFileSync(out('index.html'), html);
writeFileSync(out('.nojekyll'), '');
writeFileSync(out('CNAME'), 'tour.hubitstudio.com\n');          // the website's own address
console.log(`docs/  ${used.length} places, ${sharp.length} of them full size`);
