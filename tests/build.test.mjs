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

// Sizes are in rem so the desktop scale (the root font size) reaches every one. Hairlines of 1-2px stay in px,
// and so do the media queries and the scale itself, which work on the screen width.
test('styles.css sizes are in rem, apart from hairlines, media queries and the page scale', () => {
  const css = fs.readFileSync(path.join(root, 'src/styles.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const bad = css.split('\n')
    .filter((l) => !l.includes('font-size: clamp(100%'))
    .map((l) => l.replace(/^\s*@media[^{]*/, ''))
    .flatMap((l) => [...l.matchAll(/(?<![\w.])\d*\.?\d+px/g)].map((m) => m[0]))
    .filter((v) => parseFloat(v) > 2);
  assert.deepEqual(bad, []);
});

test('the hero shows the photo, webp first, at its real size, loaded first, with a description', () => withBuild({}, ({ read }) => {
  const html = read('index.html');
  const hero = html.slice(html.indexOf('<section id="kezdo"'), html.indexOf('</section>', html.indexOf('<section id="kezdo"')));
  assert.match(hero, /<picture class="photo"><source type="image\/webp" srcset="assets\/img\/hero\.webp"><img src="assets\/img\/hero\.jpg" alt="[^"]+" width="724" height="1003" fetchpriority="high"><\/picture>/);
  assert.ok(!html.includes('dog.webp') && !html.includes('dog.png'));
}));

test('the prices head has no separate size key; the examples are in the cards', () => withBuild({}, ({ read }) => {
  const html = read('index.html');
  const head = html.slice(html.indexOf('<div class="phead">'), html.indexOf('<div class="plist">'));
  assert.ok(!head.includes('pkey') && !head.includes('Például'));
  assert.match(head, /<p class="plead">[^<]+<\/p>/);
  assert.equal((html.match(/class="pbreed"/g) || []).length, 9);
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
  assert.ok(exists('assets/img/hero.webp'));
  assert.ok(exists('assets/img/hero.jpg'));
  assert.ok(!exists('assets/img/dog.webp'));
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

test('the gallery strip follows data/galeria-sorrend.txt, and every photo in it is listed there', () => withBuild({}, ({ read }) => {
  const ids = [...read('index.html').matchAll(/<img src="images\/gallery\/([^"]+)-960\.jpg"/g)].map((m) => m[1]);
  const listed = fs.readFileSync(path.join(root, 'data/galeria-sorrend.txt'), 'utf8')
    .split('\n').map((l) => l.split('#')[0].trim()).filter(Boolean);
  const gallery = JSON.parse(fs.readFileSync(path.join(root, 'data/gallery.json'), 'utf8'));
  assert.deepEqual(ids, listed);
  assert.deepEqual([...ids].sort(), gallery.items.map((i) => i.id).sort());
}));

test('build orders the gallery by galeria-sorrend.txt; photos missing from it lead; no file keeps gallery.json order', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ttt-order-'));
  try {
    fs.cpSync(path.join(root, 'src'), path.join(tmp, 'src'), { recursive: true });
    fs.mkdirSync(path.join(tmp, 'data'));
    fs.copyFileSync(path.join(root, 'data/prices.json'), path.join(tmp, 'data/prices.json'));
    const item = (id) => ({ id, caption: '', date: '2026-12-13', width: 3, height: 4 });
    fs.writeFileSync(path.join(tmp, 'data/gallery.json'), JSON.stringify({ items: ['uj', 'a', 'b', 'c'].map(item) }));
    const order = async () => {
      await build({ root: tmp, outDir: 'dist', config: baseConfig });
      const html = fs.readFileSync(path.join(tmp, 'dist/index.html'), 'utf8');
      return [...html.matchAll(/<img src="images\/gallery\/([^"]+)-960\.jpg"/g)].map((m) => m[1]);
    };
    assert.deepEqual(await order(), ['uj', 'a', 'b', 'c']);
    fs.writeFileSync(path.join(tmp, 'data/galeria-sorrend.txt'), '# megjegyzés\nc  # harmadik\na\nnincs-ilyen\nb\n');
    assert.deepEqual(await order(), ['uj', 'c', 'a', 'b']);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
