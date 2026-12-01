// node build.mjs [--min] → dist/
import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
const out = 'dist';
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
const copy = (from, to) => { fs.mkdirSync(path.dirname(path.join(out, to)), { recursive: true }); fs.cpSync(from, path.join(out, to), { recursive: true }); };
copy('static', '.');
copy('node_modules/pdfjs-dist/build/pdf.worker.min.js', 'vendor/pdf.worker.min.js');
copy('node_modules/pdfjs-dist/build/pdf.min.js', 'vendor/pdf.min.js');
copy('node_modules/pdfjs-dist/cmaps', 'vendor/cmaps');
copy('node_modules/pdfjs-dist/standard_fonts', 'vendor/standard_fonts');
for (const w of [400, 500, 600, 700]) copy(`node_modules/@fontsource/schibsted-grotesk/files/schibsted-grotesk-latin-${w}-normal.woff2`, `fonts/sg-${w}.woff2`);
const common = { bundle: true, minify: process.argv.includes('--min'), sourcemap: false, target: 'chrome114', logLevel: 'info', define: { 'process.env.NODE_ENV': '"production"' } };
await esbuild.build({ ...common, entryPoints: { background: 'src/background/index.ts' }, outdir: out, format: 'iife' });
await esbuild.build({ ...common, entryPoints: { content: 'src/content/index.ts' }, outdir: out, format: 'iife' });
await esbuild.build({ ...common, entryPoints: { sidepanel: 'src/ui/sidepanel/main.tsx', dashboard: 'src/ui/dashboard/main.tsx' }, outdir: out, format: 'iife', loader: { '.woff2': 'file' } });
console.log('build ok');
