import * as esbuild from 'esbuild';
import fs from 'fs';
import crypto from 'crypto';
const dev = process.argv.includes('--dev');
const r = await esbuild.build({
  entryPoints: ['src/main.js'], bundle: true, format: 'iife', minify: !dev,
  sourcemap: false, write: false, target: ['es2020'], legalComments: 'none',
  define: { 'process.env.NODE_ENV': '"production"', __HCBUILD__: '"__HCBUILD__"' },
  loader: { '.png': 'dataurl', '.wav': 'dataurl', '.bin': 'binary' },
});
const js = r.outputFiles[0].text;
const html = fs.readFileSync('src/index.html', 'utf8');
// (the loading screen's band runs before the game itself is read, so it's a script of its own)
const band = (await esbuild.transform(fs.readFileSync('src/loadband.js', 'utf8'), { minify: !dev, target: 'es2020' })).code.trim();
const css = fs.readFileSync('src/style.css', 'utf8').replace(/url\((fonts\/[\w-]+\.woff2)\)/g, (_, f) => `url(data:font/woff2;base64,${fs.readFileSync('src/' + f).toString('base64')})`)
  .replace(/url\((img\/[\w-]+\.(jpg|webp))\)/g, (_, f, t) => `url(data:image/${t === 'jpg' ? 'jpeg' : t};base64,${fs.readFileSync('src/' + f).toString('base64')})`);
let out = html.replace('/*BAND*/', () => band).replace('/*OFL*/', () => fs.readdirSync('licenses').filter((f) => /-OFL\.txt$/.test(f)).sort().map((f) => fs.readFileSync('licenses/' + f, 'utf8').trim()).join('\n\n').replace(/-{2,}/g, '')).replace('/*CSS*/', () => css).replace('/*JS*/', () => js.replace(/<\/script/g, '<\\/script'));
// the build's version: a hash of the game. It goes into the page and into sw.js, so every build that changes
// anything makes a new offline copy that installed games pick up (see src/sw.js)
const h = crypto.createHash('sha256').update(out);
// the icons and the manifest too, so a new icon also makes a new offline copy
for (const f of ['manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png']) if (fs.existsSync(f)) h.update(fs.readFileSync(f));
const version = h.digest('hex').slice(0, 12) + (dev ? '-dev' : '');
out = out.split('__HCBUILD__').join(version);
// when it was built, New York time (stamped after the hash, so a rebuild of the same game keeps its version)
const when = new Date().toLocaleString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' ET';
out = out.split('__HCDATE__').join(when);
fs.writeFileSync('index.html', out);
fs.writeFileSync('sw.js', fs.readFileSync('src/sw.js', 'utf8').split('__HCBUILD__').join(version));
console.log('built', (out.length / 1024).toFixed(0) + 'KB', dev ? '(dev)' : '', version);
