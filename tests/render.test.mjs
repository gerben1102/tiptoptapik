import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  formatAmount, priceParts, formatPrice, renderPrices, renderGallery, renderJsonLd,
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
const groupsOf = (h) => [...h.matchAll(/data-group="([^"]*)"/g)].map((m) => m[1]);
const cardOf = (h, group) => {
  const at = h.indexOf(`data-group="${group}"`);
  return h.slice(at, h.indexOf('</ul>', at));
};

test('renderPrices: a card per coat type with every size at once, then cats, the extras and the note', () => {
  const h = renderPrices(seed);
  assert.ok(h.startsWith('<div class="plist">'));
  assert.deepEqual(groupsOf(h), ['Rövid szőrű', 'Hosszú szőrű', 'Trimmelés', 'Cica', 'Egyéb']);
  for (const g of ['Rövid szőrű', 'Hosszú szőrű', 'Trimmelés']) {
    const card = cardOf(h, g);
    assert.equal((card.match(/<li>/g) || []).length, 3, g);
    assert.ok(card.includes('<span class="psize">Kis<span class="tw"> testű</span></span>'), g);
    assert.ok(card.includes('<span class="psize">Nagy<span class="tw"> testű</span></span>'), g);
  }
  assert.ok(cardOf(h, 'Trimmelés').includes(`<b class="pnum">18${NB}000</b> <span class="punit">Ft-tól</span>`));
  assert.ok(cardOf(h, 'Rövid szőrű').includes(`<b class="pnum">7${NB}000</b> <span class="punit">Ft</span>`));
  assert.ok(h.indexOf(NOTE_TEXT) > h.indexOf('data-group="Egyéb"'), 'the note comes last');
});

test('renderPrices: the names from the price poster, with the long-haired detail', () => {
  const h = renderPrices(seed);
  const caps = [...h.matchAll(/<h3 class="pcap">.*?<span>(.*?)<\/span><\/h3>/g)].map((m) => m[1]);
  assert.deepEqual(caps, [
    'Rövid szőrűek',
    'Hosszú szőrűek <span class="pdetail">(nyírással/ollózással)</span>',
    'Trimmelés',
    'Cica kozmetika',
  ]);
});

test('renderPrices: example breeds under each size of the coat-type cards, none on the cat card', () => {
  const h = renderPrices(seed);
  const breeds = (group) => [...cardOf(h, group).matchAll(/<span class="pbreed">(.*?)<\/span>/g)].map((m) => m[1]);
  assert.deepEqual(breeds('Rövid szőrű'), ['pl. csivava, mopsz', 'pl. beagle, basset hound', 'pl. boxer, labrador']);
  assert.deepEqual(breeds('Hosszú szőrű'), ['pl. shih-tzu, yorkshire terrier, bolognese', 'pl. cocker spániel, tibeti terrier', 'pl. golden retriever, berni pásztor']);
  assert.deepEqual(breeds('Trimmelés'), ['pl. törpe schnauzer, westie', 'pl. foxterrier, közép schnauzer', 'pl. airedale terrier, óriás schnauzer']);
  assert.deepEqual(breeds('Cica'), []);
  // The examples sit between the size and the price.
  assert.ok(cardOf(h, 'Rövid szőrű').includes(`<span class="psize">Kis<span class="tw"> testű</span></span><span class="pbreed">pl. csivava, mopsz</span><span class="pamt">`));
});

test('renderPrices: a group or size from the sheet with no examples shows none', () => {
  const p = structuredClone(seed);
  p.sized[0].group = 'Új csoport';
  p.sizes[2] = 'Óriás testű';
  const h = renderPrices(p);
  assert.ok(!cardOf(h, 'Új csoport').includes('pbreed'));
  assert.equal((cardOf(h, 'Hosszú szőrű').match(/class="pbreed"/g) || []).length, 2);
});

test('renderPrices: cat items are columns of the cat card, extras a list with their prices', () => {
  const h = renderPrices(seed);
  const cat = cardOf(h, 'Cica');
  assert.equal((cat.match(/<li>/g) || []).length, 2);
  assert.ok(cat.includes(`<span class="psize">Fürdéssel, nyírással</span><span class="pamt"><b class="pnum">9${NB}500</b> <span class="punit">Ft</span></span>`));
  const extra = cardOf(h, 'Egyéb');
  assert.ok(extra.startsWith('data-group="Egyéb"><h3 class="vh">Egyéb szolgáltatások</h3>'));
  assert.equal((extra.match(/<li>/g) || []).length, 4);
  assert.ok(extra.includes(`<span class="pname">Fülszőrszedés és tisztítás</span><span class="pdots" aria-hidden="true"></span><b>2${NB}000${NB}Ft</b>`));
});

test('renderPrices omits empty list groups', () => {
  const p = structuredClone(seed);
  p.lists[0].items = [];
  const h = renderPrices(p);
  assert.ok(!h.includes('Cica kozmetika'));
  assert.deepEqual(groupsOf(h), ['Rövid szőrű', 'Hosszú szőrű', 'Trimmelés', 'Egyéb']);
});

test('renderPrices escapes group and item names', () => {
  const p = structuredClone(seed);
  p.sized[0].group = 'A<b>&"\'';
  p.lists[1].items[0].name = '<i>x</i>';
  const h = renderPrices(p);
  assert.ok(!h.includes('A<b>') && !h.includes('<i>x'));
  assert.ok(h.includes('data-group="A&lt;b&gt;&amp;&quot;&#39;"'));
  assert.ok(h.includes('&lt;i&gt;x&lt;/i&gt;'));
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
