// Measure the static build, excluding third-party origins and runtime requests.
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import assert from 'node:assert/strict';

const root = new URL('../public/', import.meta.url);
const origin = 'https://build.invalid';
const budgets = {
  'register.html': 24,
  'card.html': 26,
  'owner-activate.html': 16,
  'store-dashboard.html': 60,
  'index.html': 34,
  'velora-cashier-pos.html': 36,
};
for (const [page, limit] of Object.entries(budgets)) {
  const html = readFileSync(new URL(page, root), 'utf8');
  const assets = new Set([page]);
  for (const [tag] of html.matchAll(/<(?:script|link)\b[^>]*>/gi)) {
    if (/^<link/i.test(tag) && !/\brel=["']stylesheet["']/i.test(tag)) continue;
    const path = tag.match(/\s(?:src|href)=["']([^"']+)["']/i)?.[1];
    if (!path) continue;
    const url = new URL(path, origin + '/' + page);
    if (url.origin === origin) assets.add(url.pathname.slice(1));
  }
  let bytes = 0;
  for (const name of assets) bytes += gzipSync(readFileSync(new URL(name, root))).length;
  console.log(page, bytes, 'gzip bytes', [...assets].join(', '));
  assert.ok(bytes <= limit * 1024, page + ' exceeds ' + limit + ' KiB first-party budget');
}
