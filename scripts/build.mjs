import { build } from 'esbuild';
import { readFile, mkdir, writeFile, copyFile, access } from 'node:fs/promises';
const pkg = JSON.parse(await readFile('./package.json', 'utf8'));
await mkdir('dist', { recursive: true });
await build({
  entryPoints: ['src/main.js'],
  bundle: true,
  loader: { '.woff2': 'dataurl' },
  format: 'esm',
  target: ['es2022'],
  outfile: 'dist/app.js',
  minify: true,
  legalComments: 'inline',
});
const page = await readFile('index.html', 'utf8');
await writeFile('dist/index.html', page);
await access('dist/app.css');
if (pkg.dependencies?.three) await copyFile('node_modules/three/LICENSE', 'dist/three-license.txt');
await copyFile('node_modules/@fontsource-variable/manrope/LICENSE', 'dist/manrope-OFL.txt');
await copyFile('node_modules/@fontsource/ibm-plex-mono/LICENSE', 'dist/ibm-plex-mono-OFL.txt');
console.log('Built', pkg.name);
