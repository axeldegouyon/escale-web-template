import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

/** Most kilobytes of JavaScript, compressed, that each page may load before it shows. */
const LIMITS = { 'index.html': 150, 'widget/index.html': 150, 'admin/index.html': 180 };
const LOADER_LIMIT = 3;
const DIST = new URL('../dist/', import.meta.url);

const sizeOf = (path: string): number => gzipSync(readFileSync(new URL(path, DIST))).length / 1024;
let isTooLarge = false;

function report(name: string, size: number, limit: number): void {
  if (size > limit) isTooLarge = true;
  console.log(`${name}: ${size.toFixed(1)} KB of JavaScript, at most ${limit} KB`);
}

for (const [page, limit] of Object.entries(LIMITS)) {
  const html = readFileSync(new URL(page, DIST), 'utf8');
  const scripts = new Set(
    [...html.matchAll(/(?:src|href)="\/([^"]+\.js)"/g)].map(([, path]) => path!),
  );
  if (scripts.size === 0) throw new Error(`${page} loads no script`);
  report(
    page,
    [...scripts].reduce((total, path) => total + sizeOf(path), 0),
    limit,
  );
}
report('widget/loader.js', sizeOf('widget/loader.js'), LOADER_LIMIT);
if (isTooLarge) process.exitCode = 1;
