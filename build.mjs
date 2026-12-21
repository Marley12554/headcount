import * as esbuild from 'esbuild';
import fs from 'fs';
const dev = process.argv.includes('--dev');
const r = await esbuild.build({
  entryPoints: ['src/main.js'], bundle: true, format: 'iife', minify: !dev,
  sourcemap: false, write: false, target: ['es2020'], legalComments: 'none',
  define: { 'process.env.NODE_ENV': '"production"' },
  loader: { '.png': 'dataurl' },
});
const js = r.outputFiles[0].text;
const html = fs.readFileSync('src/index.html', 'utf8');
const css = fs.readFileSync('src/style.css', 'utf8');
const out = html.replace('/*CSS*/', () => css).replace('/*JS*/', () => js.replace(/<\/script/g, '<\\/script'));
fs.writeFileSync('index.html', out);
console.log('built', (out.length / 1024).toFixed(0) + 'KB', dev ? '(dev)' : '');
