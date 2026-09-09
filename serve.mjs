import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname} from 'node:path';

// Loopback-only preview; expose only the public site assets.
const routes = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/index.html', ['index.html', 'text/html; charset=utf-8']],
  ['/styles.css', ['styles.css', 'text/css; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/scene.js', ['scene.js', 'text/javascript; charset=utf-8']],
  // The second design lives on its own path and shares nothing but the assets
  // folder, so neither one can break the other.
  ['/next/', ['next/index.html', 'text/html; charset=utf-8']],
  ['/next/index.html', ['next/index.html', 'text/html; charset=utf-8']],
  ['/next/styles.css', ['next/styles.css', 'text/css; charset=utf-8']],
  ['/next/app.js', ['next/app.js', 'text/javascript; charset=utf-8']],
  ['/next/scene.js', ['next/scene.js', 'text/javascript; charset=utf-8']],
  ['/movement/', ['movement/index.html', 'text/html; charset=utf-8']],
  ['/movement/index.html', ['movement/index.html', 'text/html; charset=utf-8']],
  ['/movement/styles.css', ['movement/styles.css', 'text/css; charset=utf-8']],
  ['/movement/app.js', ['movement/app.js', 'text/javascript; charset=utf-8']],
  ['/movement/scene.js', ['movement/scene.js', 'text/javascript; charset=utf-8']],
  ['/protocol/', ['protocol/index.html', 'text/html; charset=utf-8']],
  ['/protocol/index.html', ['protocol/index.html', 'text/html; charset=utf-8']],
  ['/protocol/styles.css', ['protocol/styles.css', 'text/css; charset=utf-8']],
  ['/protocol/app.js', ['protocol/app.js', 'text/javascript; charset=utf-8']],
  ['/protocol/scene.js', ['protocol/scene.js', 'text/javascript; charset=utf-8']],
  ['/endless/', ['endless/index.html', 'text/html; charset=utf-8']],
  ['/endless/index.html', ['endless/index.html', 'text/html; charset=utf-8']],
  ['/endless/styles.css', ['endless/styles.css', 'text/css; charset=utf-8']],
  ['/endless/app.js', ['endless/app.js', 'text/javascript; charset=utf-8']],
  ['/endless/scene.js', ['endless/scene.js', 'text/javascript; charset=utf-8']],
  // dotpi ships from endless/, so its brand and SEO files live beside it with
  // relative paths. They resolve identically here and at the Pages subpath.
  ['/endless/favicon.svg', ['endless/favicon.svg', 'image/svg+xml']],
  ['/endless/apple-touch-icon.png', ['endless/apple-touch-icon.png', 'image/png']],
  ['/endless/og.png', ['endless/og.png', 'image/png']],
  ['/endless/site.webmanifest', ['endless/site.webmanifest', 'application/manifest+json; charset=utf-8']],
  ['/endless/robots.txt', ['endless/robots.txt', 'text/plain; charset=utf-8']],
  ['/endless/sitemap.xml', ['endless/sitemap.xml', 'application/xml; charset=utf-8']],
]);
// Authored art lives in assets/. Only these types are ever served, and only
// from that one directory: no traversal, no directory listing.
const assetTypes = new Map([
  ['.glb', 'model/gltf-binary'],
  ['.gltf', 'model/gltf+json'],
  ['.bin', 'application/octet-stream'],
  ['.hdr', 'image/vnd.radiance'],
  ['.ktx2', 'image/ktx2'],
  ['.webp', 'image/webp'],
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.svg', 'image/svg+xml'],
  ['.json', 'application/json; charset=utf-8'],
]);
const safeAsset = /^\/assets\/[A-Za-z0-9._-]+$/;
// A design lives in a directory, so its path needs the trailing slash: without
// it the document's base URL is one level up and every relative script in it
// loads the wrong file.
const directories = new Set(['/next', '/movement', '/protocol', '/endless']);

const server = http.createServer(async (request, response) => {
  const pathname = new URL(request.url, 'http://localhost').pathname;
  if (!['GET', 'HEAD'].includes(request.method)) {
    response.writeHead(405); response.end('Method not allowed'); return;
  }
  if (directories.has(pathname)) {
    response.writeHead(301, {Location: pathname + '/'}); response.end(); return;
  }
  let file, type;
  const route = routes.get(pathname);
  if (route) { [file, type] = route; }
  else if (safeAsset.test(pathname) && !pathname.includes('..')) {
    type = assetTypes.get(extname(pathname).toLowerCase());
    if (type) file = pathname.slice(1);
  }
  if (!file) { response.writeHead(404); response.end('Not found'); return; }
  try {
    const body = await readFile(new URL(file, import.meta.url));
    response.writeHead(200, {
      'Content-Type': type,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    response.end(request.method === 'HEAD' ? undefined : body);
  } catch {
    response.writeHead(404); response.end('Not found');
  }
});
server.listen(4173, '127.0.0.1', () => console.log('dotpi preview: http://127.0.0.1:4173'));
