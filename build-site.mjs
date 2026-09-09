// Assembles docs/ for GitHub Pages.
//
// The site is authored in endless/ and served from the root of the Pages site,
// so every asset it references is a flat relative path and the assembly is a
// straight copy. Nothing here rewrites URLs; if a path works at
// /endless/whatever locally it works at /dotpi/whatever in production, which
// is exactly why the brand and SEO files live next to the page rather than in
// the shared assets/ folder.
import {mkdirSync, copyFileSync, writeFileSync, readFileSync, rmSync} from 'node:fs';

const SRC = 'endless';
const OUT = 'docs';

const FILES = [
  'index.html',
  'styles.css',
  'app.js',
  'scene.js',
  'favicon.svg',
  'apple-touch-icon.png',
  'og.png',
  'site.webmanifest',
  'robots.txt',
  'sitemap.xml',
];

rmSync(OUT, {recursive: true, force: true});
mkdirSync(OUT, {recursive: true});

let bytes = 0;
for (const f of FILES) {
  copyFileSync(`${SRC}/${f}`, `${OUT}/${f}`);
  bytes += readFileSync(`${SRC}/${f}`).length;
  console.log(`  ${f}`);
}

// Pages runs Jekyll over the branch unless told not to, and Jekyll drops files
// and folders beginning with an underscore.
writeFileSync(`${OUT}/.nojekyll`, '');

console.log(`\ndocs/ assembled: ${FILES.length} files, ${(bytes / 1024).toFixed(0)} KB`);
