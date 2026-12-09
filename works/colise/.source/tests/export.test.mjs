import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { POSTS, POST_RADIUS, SITE } from '../src/site.mjs';
import { canStand } from '../src/walk.mjs';

test('the deliverable is a single offline HTML file, not a module loader', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(Buffer.byteLength(html) <= 1_600_000);
  assert.doesNotMatch(
    html,
    /<script\b[^>]*\bsrc\s*=|<link\b[^>]*rel=["']stylesheet|\bimport\(\s*["']\.\//i,
  );
  const css = html.match(/<style>([\s\S]*?)<\/style>/)[1];
  for (const entry of css.matchAll(/url\(\s*['"]?([^)'"\s]+)/g))
    assert.ok(entry[1].startsWith('data:'), 'font or image is a network dependency');
  // All portfolio works are reachable by URL but excluded from search indexing.
  assert.match(html, /<meta\s+(?=[^>]*name=["']robots["'])(?=[^>]*content=["'][^"']*noindex)[^>]*>/i);
  assert.match(html, /Three\.js r170/);
  assert.match(html, /SIL OPEN FONT LICENSE/i);
});
test('approach markers block the feet without closing the central aisle', () => {
  for (const [x, z] of POSTS) {
    for (const dir of [-1, 1]) {
      assert.equal(canStand(x + dir * (POST_RADIUS + SITE.radius - 0.025), z), false);
      assert.equal(canStand(x + dir * (POST_RADIUS + SITE.radius + 0.025), z), true);
    }
    assert.equal(canStand(0, z), true);
  }
});
