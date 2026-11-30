import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

test('production PWA has installable manifest and local icons', () => {
  const manifest = JSON.parse(fs.readFileSync('dist/manifest.webmanifest', 'utf8'));
  assert.equal(manifest.start_url, '/');
  assert.equal(manifest.scope, '/');
  assert.equal(manifest.display, 'standalone');
  for (const icon of manifest.icons) {
    assert.ok(fs.existsSync(path.join('dist', icon.src.replace(/^\//, ''))), icon.src);
  }
  assert.ok(manifest.icons.some(icon => icon.sizes === '192x192'));
  assert.ok(manifest.icons.some(icon => icon.sizes === '512x512'));
});

test('online-first build retains only a retirement worker', () => {
  const sw = fs.readFileSync('dist/sw.js', 'utf8');
  assert.match(sw, /registration\.unregister/);
  assert.match(sw, /caches\.delete/);
  assert.doesNotMatch(sw, /addEventListener\s*\(\s*['"]fetch/);
  assert.doesNotMatch(sw, /precacheAndRoute|importScripts/);
  assert.ok(!fs.existsSync('dist/registerSW.js'));
  assert.ok(!fs.readdirSync('dist').some(name => /^workbox-.*\.js$/.test(name)));
  assert.match(fs.readFileSync('dist/index.html', 'utf8'), /rel="manifest"/);
});
