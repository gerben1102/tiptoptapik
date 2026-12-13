import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  formatAmount, priceParts, formatPrice, renderPrices, renderSizeSwitch, renderGallery, renderJsonLd,
} from '../scripts/lib/render.mjs';
import { variantPaths } from '../scripts/lib/gallery.mjs';

const seed = JSON.parse(readFileSync(new URL('../data/prices.json', import.meta.url), 'utf8'));
const config = JSON.parse(readFileSync(new URL('../site.config.json', import.meta.url), 'utf8'));
const NB = ' ';
const NOTE_TEXT = `Az árak a rendszeresen karbantartott kutyusokra vonatkoznak. Elhanyagolt, csomós szőrzet esetén az alapáron felül, a többletidő függvényében 2${NB}000${NB}Ft/fél óra felár kerül felszámításra.`;

test('formatAmount groups thousands with NBSP', () => {
  assert.equal(formatAmount(6000), `6${NB}000`);
  assert.equal(formatAmount(15000), `15${NB}000`);
  assert.equal(formatAmount(500), '500');
});
test('priceParts adds -tól', () => assert.deepEqual(priceParts(10000, true), { num: `10${NB}000`, unit: 'Ft-tól' }));
test('formatPrice', () => assert.equal(formatPrice(1500, false), `1${NB}500${NB}Ft`));
test('renderPrices: highlight + all-sizes list for no-JS', () => {
  const h = renderPrices(seed);
  assert.match(h, /class="tile sized hi"[^>]*data-group="Hosszú szőrű"/);
  assert.equal((h.match(/class="all-sizes"/g) || []).length, 3);
  assert.ok(h.includes(`9${NB}000${NB}Ft-tól`));
  assert.ok(h.includes(NOTE_TEXT));
  assert.ok(h.startsWith('<div class="bento">'));
  assert.ok(h.includes('<div class="tile list"><p class="tl">Cica</p>'));
  assert.ok(h.includes('<p class="tl">Hosszú szőrű <span class="tl-sub">nyírással, ollózással</span></p>'));
  assert.equal((h.match(/class="tl-sub"/g) || []).length, 1, 'only the long-haired tile has the line');
});
test('renderPrices omits empty list groups', () => {
  const p = structuredClone(seed);
  p.lists[0].items = [];
  assert.ok(!renderPrices(p).includes('>Cica<'));
});
test('renderPrices escapes group names and data-prices', () => {
  const p = structuredClone(seed);
  p.sized[0].group = 'A<b>&"\'';
  const h = renderPrices(p);
  assert.ok(!h.includes('A<b>'));
  assert.ok(h.includes('A&lt;b&gt;&amp;&quot;&#39;'));
  assert.match(h, /data-prices='\[\{&quot;num&quot;:&quot;\d[^']*'/);
});
test('renderSizeSwitch: first pressed, short labels', () => {
  const h = renderSizeSwitch(seed.sizes);
  assert.match(h, /data-size="0" aria-pressed="true">Kis<span class="tw"> testű<\/span>/);
  assert.match(h, /data-size="2" aria-pressed="false"/);
  assert.ok(h.startsWith('<div class="seg" role="group" aria-label="Kutyus mérete">'));
});
test('renderGallery empty → ""', () => assert.equal(renderGallery({ items: [] }), ''));
test('renderGallery escapes captions, srcset, lazy, alt fallback', () => {
  const h = renderGallery({ items: [
    { id: 'a', caption: 'Bodza <b>&"', date: '2026-12-01', width: 1600, height: 1200 },
    { id: 'b', caption: '', date: '2026-11-01', width: 900, height: 1200 },
  ] });
  assert.ok(h.includes('Bodza &lt;b&gt;&amp;&quot;'));
  assert.ok(!h.includes('<b>&'));
  assert.ok(h.includes('images/gallery/a-480.webp 480w'));
  assert.ok(h.includes('loading="lazy"'));
  assert.ok(h.includes('alt="Timi munkája"'));
  assert.equal((h.match(/<figcaption/g) || []).length, 1);
  assert.ok(h.startsWith('<section id="galeria" class="s gallery">'));
});
test('renderGallery image paths equal variantPaths(id)', () => {
  const h = renderGallery({ items: [{ id: '2026-12-01-ab12', caption: '', date: '2026-12-01', width: 1600, height: 1200 }] });
  const p = variantPaths('2026-12-01-ab12');
  assert.ok(h.includes(`srcset="${p.webp[480]} 480w, ${p.webp[960]} 960w, ${p.webp[1600]} 1600w"`));
  assert.ok(h.includes(`src="${p.jpg}"`));
  assert.match(h, /sizes="\(max-width: 720px\) 80vw, 420px"/);
});
test('renderGallery respects limit', () => {
  const items = Array.from({ length: 65 }, (_, i) => ({ id: `p${i}`, caption: '', date: '2026-01-01', width: 800, height: 600 }));
  assert.equal((renderGallery({ items }).match(/<figure/g) || []).length, 60);
});
test('renderJsonLd is LocalBusiness with address', () => {
  const s = renderJsonLd(config);
  assert.ok(s.startsWith('<script type="application/ld+json">') && s.endsWith('</script>'));
  const j = JSON.parse(s.replace(/^<script[^>]*>|<\/script>$/g, ''));
  assert.equal(j['@type'], 'LocalBusiness');
  assert.equal(j.address.postalCode, '1156');
  assert.equal(j.telephone, '+36204031851');
});
test('renderJsonLd cannot be broken out of by "<"', () => {
  const c = structuredClone(config);
  c.business.name = '</script><b>';
  const s = renderJsonLd(c);
  assert.equal((s.match(/<\/script>/g) || []).length, 1);
});

test('renderGallery track is a focusable labelled region (R18)', () => {
  const h = renderGallery({ items: [{ id: 'a', caption: '', date: '2026-01-01', width: 10, height: 10 }] });
  assert.ok(h.includes('<div class="track" tabindex="0" role="region" aria-label="Korábbi munkáim">'));
});
