import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, fillTemplate } from '../scripts/build.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const baseConfig = JSON.parse(fs.readFileSync(path.join(root, 'site.config.json'), 'utf8'));

async function withBuild(overrides, fn) {
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ttt-build-'));
  try {
    await build({ root, outDir, config: { ...baseConfig, ...overrides } });
    const exists = (p) => fs.existsSync(path.join(outDir, p));
    const read = (p) => fs.readFileSync(path.join(outDir, p), 'utf8');
    await fn({ outDir, exists, read });
  } finally {
    fs.rmSync(outDir, { recursive: true, force: true });
  }
}

test('fillTemplate throws on missing key', () => assert.throws(() => fillTemplate('{{X}}', {}), /X/));
test('fillTemplate accepts empty string values', () => assert.equal(fillTemplate('a{{X}}b', { X: '' }), 'ab'));

test('noindex when indexable=false', () => withBuild({ indexable: false }, ({ exists, read }) => {
  const html = read('index.html');
  assert.ok(html.includes('<meta name="robots" content="noindex, nofollow">'));
  assert.equal(read('robots.txt'), 'User-agent: *\nDisallow: /\n');
  assert.ok(!exists('sitemap.xml'));
}));

test('indexable=true → canonical, og:url, sitemap, robots', () => withBuild({ indexable: true, baseUrl: 'https://example.hu/' }, ({ exists, read }) => {
  const html = read('index.html');
  assert.ok(html.includes('<link rel="canonical" href="https://example.hu/">'));
  assert.ok(html.includes('<meta property="og:url" content="https://example.hu/">'));
  assert.ok(html.includes('https://example.hu/assets/img/og.jpg'));
  assert.ok(!html.includes('name="robots"'));
  assert.equal(read('robots.txt'), 'User-agent: *\nAllow: /\nSitemap: https://example.hu/sitemap.xml\n');
  assert.ok(exists('sitemap.xml'));
  assert.ok(read('sitemap.xml').includes('<loc>https://example.hu/</loc>'));
}));

for (const [label, baseUrl] of [['with', 'https://example.hu/sub/'], ['without', 'https://example.hu/sub']]) {
  test(`baseUrl ${label} a trailing slash gives the same canonical, og and sitemap URLs`, () => withBuild({ indexable: true, baseUrl }, ({ read }) => {
    const html = read('index.html');
    assert.ok(html.includes('<link rel="canonical" href="https://example.hu/sub/">'));
    assert.ok(html.includes('<meta property="og:url" content="https://example.hu/sub/">'));
    assert.ok(html.includes('https://example.hu/sub/assets/img/og.jpg'));
    assert.ok(read('adatkezeles.html').includes('href="https://example.hu/sub/adatkezeles.html"'));
    assert.ok(read('robots.txt').includes('Sitemap: https://example.hu/sub/sitemap.xml\n'));
    assert.ok(read('sitemap.xml').includes('<loc>https://example.hu/sub/</loc>'));
  }));
}

test('no third-party URLs loaded on page load', () => withBuild({}, ({ read }) => {
  const html = read('index.html');
  assert.ok(!/fonts\.googleapis|fonts\.gstatic|googletagmanager/.test(html));
  assert.ok(!/<iframe/.test(html));
  assert.ok(!/\ssrc="https:\/\/www\.google\.com\/maps/.test(html));
}));

test('font preloads use crossorigin and hero fonts', () => withBuild({}, ({ read }) => {
  const html = read('index.html');
  for (const f of ['instrument-serif-latin-400-normal', 'instrument-serif-latin-400-italic', 'inter-latin-wght-normal']) {
    assert.match(html, new RegExp(`<link rel="preload" as="font" type="font/woff2" href="assets/fonts/${f}\\.woff2" crossorigin>`));
  }
}));

test('the entrance shows under the address, and nothing when it is not set', async () => {
  await withBuild({}, ({ read }) => assert.match(read('index.html'),
    /<p class="addr">1156 Budapest, Páskomliget utca 19\.<\/p>\s*<p class="entry">Bejárat a park felől<\/p>/));
  const business = { ...baseConfig.business, entrance: '' };
  await withBuild({ business }, ({ read }) => assert.ok(!read('index.html').includes('class="entry"')));
});

test('prices rendered into HTML', () => withBuild({}, ({ read }) => assert.ok(read('index.html').includes('18\u00a0000'))));

test('assets copied', () => withBuild({}, ({ exists, read }) => {
  assert.ok(exists('assets/fonts/inter-latin-ext-wght-normal.woff2'));
  assert.ok(exists('assets/img/dog.webp'));
  assert.ok(exists('adatkezeles.html'));
  assert.ok(exists('styles.css'));
  assert.ok(exists('js/helpers.js'));
  assert.ok(!exists('assets/source'));
  assert.ok(read('styles.css').includes('@font-face'));
}));

test('refuses outDir equal to root or an ancestor', async () => {
  await assert.rejects(() => build({ root, outDir: root, config: baseConfig }));
  await assert.rejects(() => build({ root, outDir: path.dirname(root), config: baseConfig }));
});
