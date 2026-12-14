import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { startSite } from './helpers.mjs';

const SHOTS = fileURLToPath(new URL('../../test-results/', import.meta.url));
let browser;
let site;
let page; // shared 1280px page for read-only checks

async function open(width, contextOptions = {}) {
  const context = await browser.newContext({ viewport: { width, height: 800 }, ...contextOptions });
  const p = await context.newPage();
  await p.goto(site.url);
  return { p, context };
}

// Loads lazy images and fonts so full-page screenshots show the real page.
async function settle(p) {
  await p.evaluate(async () => {
    for (const img of document.querySelectorAll('img[loading="lazy"]')) img.loading = 'eager';
    await Promise.all([...document.images].map((img) => img.decode().catch(() => {})));
    await document.fonts.ready;
  });
}

const shot = (p, name) => p.screenshot({ path: `${SHOTS}${name}.png`, fullPage: true });

before(async () => {
  [browser, site] = await Promise.all([chromium.launch(), startSite()]);
  await fs.mkdir(SHOTS, { recursive: true });
  ({ p: page } = await open(1280));
});

after(async () => {
  await browser?.close();
  await site?.close();
});

for (const w of [375, 720, 1280]) {
  test(`no horizontal scroll @${w}`, async () => {
    const { p, context } = await open(w);
    try {
      await settle(p);
      await shot(p, `layout-${w}`);
      assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), w);
    } finally {
      await context.close();
    }
  });
}

test('h1 text', async () => assert.equal((await page.textContent('h1')).replace(/\s+/g, ' ').trim().toUpperCase(), 'TIP-TOP TAPIK'));

// On desktop the whole page is 125% (see the page scale test), so the 56px badge shows at 70px.
test('the header shows the whole logo, background included, round and sharp', async () => {
  for (const [width, size, density] of [[375, 48, 3], [1280, 70, 2]]) {
    const { p, context } = await open(width);
    try {
      const img = await p.$eval('header .brand img', async (el) => {
        await el.decode();
        const r = el.getBoundingClientRect();
        return { src: el.getAttribute('src'), w: r.width, h: r.height, natural: el.naturalWidth, radius: getComputedStyle(el).borderRadius };
      });
      assert.deepEqual({ ...img, natural: img.natural >= density * size }, { src: 'assets/img/logo-mark.webp', w: size, h: size, natural: true, radius: '50%' }, `@${width}`);
    } finally {
      await context.close();
    }
  }
});

// The hero photo has no frame: on phones it spans the screen width, from tablet width up it reaches the
// right edge, and on desktop it fills the hero's full height and shows the whole photo (no cropping).
test('the hero photo runs edge to edge with no frame', async () => {
  for (const width of [375, 720, 1024, 1280, 1920]) {
    const { p, context } = await open(width);
    try {
      const g = await p.evaluate(async () => {
        const img = document.querySelector('#kezdo .photo img');
        await img.decode();
        const r = img.getBoundingClientRect();
        const h = document.querySelector('#kezdo').getBoundingClientRect();
        const t = document.querySelector('#kezdo .ttl').getBoundingClientRect();
        const cs = getComputedStyle(img);
        return {
          left: r.left, right: r.right, top: r.top, bottom: r.bottom, ratio: r.width / r.height,
          heroTop: h.top, heroBottom: h.bottom, titleRight: t.right, titleBottom: t.bottom,
          radius: cs.borderRadius, border: cs.borderTopWidth, natural: img.naturalWidth,
        };
      });
      const near = (a, b) => Math.abs(a - b) <= 1;
      assert.ok(g.natural > 0, `@${width} loaded`);
      assert.ok(near(g.right, width), `@${width} reaches the right edge: ${g.right}`);
      assert.equal(g.radius, '0px', `@${width}`);
      assert.equal(g.border, '0px', `@${width}`);
      assert.ok(Math.abs(g.ratio - 724 / 1003) < 0.01, `@${width} the whole photo, not cropped: ${g.ratio}`);
      if (width < 600) assert.ok(near(g.left, 0), `@${width} full width: ${g.left}`);
      else assert.ok(g.left > width / 3, `@${width} on the right: ${g.left}`);
      if (width >= 900) {
        assert.ok(near(g.top, g.heroTop) && near(g.bottom, g.heroBottom), `@${width} full hero height`);
        assert.ok(g.left > g.titleRight, `@${width} the title stays clear of the photo`);
      } else {
        assert.ok(g.top >= g.titleBottom, `@${width} under the title`);
      }
    } finally {
      await context.close();
    }
  }
});

// Desktop shows the page as it looked at 125% browser zoom: every size is in rem and the root size grows from
// 16px at 900px wide to 20px from 1125px. Phones and tablets keep 16px, so they look as before.
test('page scale: 100% on phones and tablets, growing to 125% on desktop', async () => {
  const rootPx = async (width) => {
    const { p, context } = await open(width);
    try {
      return await p.evaluate(() => ({
        root: parseFloat(getComputedStyle(document.documentElement).fontSize),
        sub: parseFloat(getComputedStyle(document.querySelector('.sub')).fontSize),
        cta: document.querySelector('header .cta').getBoundingClientRect().height,
      }));
    } finally {
      await context.close();
    }
  };
  for (const width of [375, 768, 899]) assert.equal((await rootPx(width)).root, 16, `@${width}`);
  const mid = await rootPx(1000);
  assert.ok(mid.root > 16 && mid.root < 20, `@1000 in between: ${mid.root}`);
  for (const width of [1125, 1280, 1920]) {
    const s = await rootPx(width);
    assert.deepEqual(s, { root: 20, sub: 21 * 1.25, cta: 44 * 1.25 }, `@${width}`);
  }
});

test('subtitle', async () => assert.ok(await page.isVisible('text=Kutyakozmetika Ottinger Tímeától')));

test('sections in order', async () => assert.deepEqual(
  await page.$$eval('main > section[id]', (s) => s.map((x) => x.id)),
  ['kezdo', 'arak', 'galeria', 'rolam', 'kapcsolat'],
));

// The prices as shown in each card: [caption, [[label, price], ...]].
const priceCards = (p) => p.$$eval('#arak .pcard', (cards) => cards.map((c) => [
  c.querySelector('.pcap').innerText.replace(/\s+/g, ' ').trim(),
  [...c.querySelectorAll('.pcols li')].map((li) => [
    li.querySelector('.psize').innerText.trim(),
    li.querySelector('.pamt').innerText.replace(/\s+/g, ' ').trim(),
  ]),
]));

test('prices: a card per coat type with every size at once, the same without JS', async () => {
  const expected = [
    ['Rövid szőrűek', [['Kis', '7 000 Ft'], ['Közepes', '8 000 Ft'], ['Nagy', '9 000 Ft']]],
    ['Hosszú szőrűek (nyírással/ollózással)', [['Kis', '9 000 Ft-tól'], ['Közepes', '10 000 Ft-tól'], ['Nagy', '12 000 Ft-tól']]],
    ['Trimmelés', [['Kis', '10 000 Ft-tól'], ['Közepes', '14 000 Ft-tól'], ['Nagy', '18 000 Ft-tól']]],
    ['Cica kozmetika', [['Fürdés nélkül, nyírással', '7 000 Ft'], ['Fürdéssel, nyírással', '9 500 Ft']]],
  ];
  const normalize = (cards) => cards.map(([cap, cols]) => [cap, cols.map(([l, v]) => [l, v.replace(/ /g, ' ')])]);
  for (const options of [{}, { javaScriptEnabled: false }]) {
    const { p, context } = await open(375, options);
    try {
      assert.deepEqual(normalize(await priceCards(p)), expected, JSON.stringify(options));
      assert.equal(await p.locator('#arak .pextra li').count(), 4);
      assert.ok(await p.isVisible('text=Bűzmirigy kinyomása'));
      assert.ok(await p.isVisible('text=2 000 Ft/fél óra'));
      if (options.javaScriptEnabled === false) await shot(p, 'nojs-375');
    } finally {
      await context.close();
    }
  }
  const wide = await open(1280);
  try {
    assert.deepEqual((await priceCards(wide.p))[0][1].map(([l]) => l), ['Kis testű', 'Közepes testű', 'Nagy testű']);
  } finally {
    await wide.context.close();
  }
});

for (const width of [320, 375]) {
  test(`price cards fit a ${width}px phone: no price spills out of its column, the caption covers nothing`, async () => {
    const { p, context } = await open(width);
    try {
      await p.evaluate(() => document.fonts.ready);
      const bad = await p.$$eval('#arak .pcard', (cards) => cards.flatMap((c) => {
        const out = [];
        const cap = c.querySelector('.pcap').getBoundingClientRect();
        for (const li of c.querySelectorAll('.pcols li')) {
          const r = li.getBoundingClientRect();
          if (cap.bottom > r.top) out.push(`${c.dataset.group}: caption over the prices`);
          for (const el of li.querySelectorAll('.pnum, .punit, .psize, .pbreed')) {
            const e = el.getBoundingClientRect();
            if (e.left < r.left - 0.5 || e.right > r.right + 0.5) out.push(`${c.dataset.group}: ${el.textContent} spills out`);
          }
        }
        const card = c.getBoundingClientRect();
        if (cap.right > card.right) out.push(`${c.dataset.group}: caption wider than the card`);
        return out;
      }));
      const spilled = await p.$$eval('#arak .pextra li', (rows) => rows
        .filter((li) => li.querySelector('b').getBoundingClientRect().right > li.getBoundingClientRect().right + 0.5)
        .map((li) => li.textContent));
      assert.deepEqual([...bad, ...spilled], []);
    } finally {
      await context.close();
    }
  });
}

test('phone menu: toggle with JS, plain links without JS', async () => {
  const withJs = await open(375);
  const noJs = await open(375, { javaScriptEnabled: false });
  try {
    assert.ok(await withJs.p.isVisible('button.menu-toggle[aria-controls="menu"][aria-expanded="false"]'));
    assert.ok(await withJs.p.isHidden('#menu a[href="#arak"]'));
    assert.ok(await noJs.p.isHidden('button.menu-toggle'));
    for (const id of ['arak', 'galeria', 'rolam', 'kapcsolat']) {
      assert.ok(await noJs.p.isVisible(`#menu a[href="#${id}"]`), `#${id} link visible without JS`);
    }
  } finally {
    await withJs.context.close();
    await noJs.context.close();
  }
});

test('contact info + no fixed hours', async () => {
  assert.ok(await page.isVisible('#kapcsolat a[href="tel:+36204031851"]'));
  assert.ok(await page.isVisible('#kapcsolat a[href="mailto:tiptoptapik@gmail.com"]'));
  assert.ok(await page.isVisible('text=Időpont egyeztetés alapján'));
  assert.ok(await page.isVisible('text=1156 Budapest, Páskomliget utca 19.'));
  assert.ok(await page.isVisible('#kapcsolat >> text=Bejárat a park felől'));
  const text = await page.innerText('body');
  assert.doesNotMatch(text, /\d{1,2}[:.]\d{2}\s*[-–]\s*\d{1,2}[:.]\d{2}/, 'no opening-hour ranges');
  assert.doesNotMatch(text, /hétfő|szerda|csütörtök|péntek|szombat|vasárnap/i, 'no weekday schedule');
});

test('maps links and click-to-load map placeholder', async () => {
  const primary = page.locator('a.maps-primary');
  assert.match(await primary.getAttribute('href'), /^https:\/\/www\.google\.com\/maps\/search\//);
  assert.equal(await primary.getAttribute('data-google'), await primary.getAttribute('href'));
  assert.match(await primary.getAttribute('data-apple'), /^https:\/\/maps\.apple\.com\//);
  assert.match(await page.getAttribute('a.maps-secondary', 'href'), /^https:\/\/maps\.apple\.com\//);
  for (const sel of ['a.maps-primary', 'a.maps-secondary']) {
    assert.equal(await page.getAttribute(sel, 'target'), '_blank');
    assert.equal(await page.getAttribute(sel, 'rel'), 'noopener');
  }
  assert.match(await page.getAttribute('.map-embed', 'data-src'), /^https:\/\/www\.google\.com\/maps\?/);
  assert.ok(await page.isVisible('.map-embed button.map-load'));
  assert.equal(await page.locator('iframe').count(), 0);
});

test('contact form fields, limits and hooks', async () => {
  const form = page.locator('form#contact-form');
  assert.equal(await form.getAttribute('data-endpoint'), '');
  assert.notEqual(await form.getAttribute('novalidate'), null);
  const fields = await page.$$eval('#contact-form :is(input, textarea)', (els) => els.map((el) => ({
    name: el.name,
    tag: el.tagName.toLowerCase(),
    required: el.required,
    max: el.maxLength,
    label: el.labels[0]?.textContent.trim(),
    error: el.getAttribute('aria-describedby') && document.getElementById(el.getAttribute('aria-describedby'))?.className,
  })));
  assert.deepEqual(fields, [
    { name: 'name', tag: 'input', required: true, max: 100, label: 'Neved', error: 'field-error' },
    { name: 'contact', tag: 'input', required: true, max: 150, label: 'E-mail vagy telefonszám', error: 'field-error' },
    { name: 'dog', tag: 'input', required: false, max: 150, label: 'Kutyus fajtája és mérete', error: 'field-error' },
    { name: 'message', tag: 'textarea', required: true, max: 3000, label: 'Üzenet', error: 'field-error' },
    { name: 'website', tag: 'input', required: false, max: -1, label: 'Ezt a mezőt hagyd üresen', error: null },
  ]);
  assert.equal((await page.textContent('#contact-form button[type="submit"]')).trim(), 'Küldés');
  assert.equal(await page.locator('#contact-form p.form-status[role="status"]').count(), 1);
  assert.ok(await page.isVisible('#kapcsolat a[href="adatkezeles.html"]'));
});

test('honeypot is positioned off-screen, not display:none', async () => {
  const hp = await page.$eval('input[name="website"]', (el) => {
    const wrap = el.closest('[aria-hidden="true"]');
    const r = el.getBoundingClientRect();
    return {
      tabindex: el.getAttribute('tabindex'),
      autocomplete: el.getAttribute('autocomplete'),
      wrapped: Boolean(wrap),
      displays: [el, wrap].map((x) => getComputedStyle(x).display),
      onScreen: r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.width > 1 && r.height > 1,
    };
  });
  assert.deepEqual(hp, { tabindex: '-1', autocomplete: 'off', wrapped: true, displays: hp.displays, onScreen: false });
  assert.ok(!hp.displays.includes('none'));
});

test('gallery cards use the mockup widths (250px phone, 330px desktop at 125%), 3:4, next card peeking', async () => {
  for (const [width, basis] of [[375, 250], [1280, 330 * 1.25]]) {
    const { p, context } = await open(width);
    try {
      const cards = await p.$$eval('#galeria .track picture', (els) => els.slice(0, 2).map((el) => {
        const r = el.getBoundingClientRect();
        return { x: r.x, width: r.width, height: r.height };
      }));
      assert.deepEqual(cards.map((c) => [c.width, Math.round(c.height)]), [[basis, Math.round(basis * 4 / 3)], [basis, Math.round(basis * 4 / 3)]], `@${width}`);
      assert.ok(width - cards[1].x >= 80, `@${width}: the second card peeks in by ${width - cards[1].x}px`);
    } finally {
      await context.close();
    }
  }
});

for (const [label, width, options] of [['@375', 375, {}], ['@375 without JS', 375, { javaScriptEnabled: false }], ['@1280', 1280, {}]]) {
  test(`tap targets are at least 44px ${label}`, async () => {
    const { p, context } = await open(width, options);
    try {
      const small = await p.$$eval('a, button', (els) => els
        .filter((el) => el.checkVisibility())
        // Links inside running text are exempt (WCAG 2.5.8 "inline").
        .filter((el) => { const para = el.closest('p'); return !para || para.textContent.trim() === el.textContent.trim(); })
        .map((el) => ({ el, r: el.getBoundingClientRect() }))
        .filter(({ r }) => r.width < 44 || r.height < 44)
        .map(({ el, r }) => `${el.outerHTML.slice(0, 60)} ${Math.round(r.width)}x${Math.round(r.height)}`));
      assert.deepEqual(small, []);
    } finally {
      await context.close();
    }
  });
}

test('reduced motion turns off transitions and smooth scrolling', async () => {
  const normal = await open(375);
  const reduced = await open(375, { reducedMotion: 'reduce' });
  const probe = (p) => p.evaluate(() => ({
    scroll: getComputedStyle(document.documentElement).scrollBehavior,
    animated: [...document.querySelectorAll('*')].filter((el) => getComputedStyle(el).transitionDuration
      .split(',').some((d) => parseFloat(d) > 0)).length,
  }));
  try {
    const n = await probe(normal.p);
    const r = await probe(reduced.p);
    assert.equal(n.scroll, 'smooth');
    assert.ok(n.animated > 0);
    assert.deepEqual(r, { scroll: 'auto', animated: 0 });
  } finally {
    await normal.context.close();
    await reduced.context.close();
  }
});

test('state hooks for Task 4: open menu, loaded map, field error, status', async () => {
  const { p, context } = await open(375);
  try {
    await settle(p);
    await p.evaluate(() => {
      document.querySelector('.menu-toggle').setAttribute('aria-expanded', 'true');
      document.getElementById('menu').classList.add('is-open');
      document.documentElement.classList.add('menu-open');
    });
    await p.waitForFunction(() => getComputedStyle(document.getElementById('menu')).opacity === '1');
    assert.ok(await p.isVisible('#menu a[href="#kapcsolat"]'));
    const box = await p.locator('#menu').boundingBox();
    assert.deepEqual([box.x, box.y, box.width, box.height], [0, 0, 375, 800]);
    assert.ok(await p.evaluate(() => {
      const t = document.querySelector('.menu-toggle');
      const r = t.getBoundingClientRect();
      return t.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    }), 'toggle stays clickable above the overlay');
    assert.equal(await p.evaluate(() => getComputedStyle(document.documentElement).overflowY), 'hidden');
    await p.screenshot({ path: `${SHOTS}menu-open-375.png` });

    await p.evaluate(() => {
      document.querySelector('.menu-toggle').setAttribute('aria-expanded', 'false');
      document.getElementById('menu').classList.remove('is-open');
      document.documentElement.classList.remove('menu-open');
    });
    await p.locator('#menu a[href="#kapcsolat"]').first().waitFor({ state: 'hidden' });
    await p.evaluate(() => {
      const map = document.querySelector('.map-embed');
      const frame = document.createElement('iframe');
      frame.title = 'Térkép';
      map.append(frame);
      map.classList.add('is-loaded');
      const name = document.querySelector('#contact-form [name="name"]');
      name.setAttribute('aria-invalid', 'true');
      document.getElementById(name.getAttribute('aria-describedby')).textContent = 'Írd be a neved.';
      const status = document.querySelector('.form-status');
      status.dataset.state = 'error';
      status.textContent = 'Most nem sikerült elküldeni, hívj a 06 20 403 1851-es számon.';
    });
    assert.ok(await p.isHidden('.map-embed button.map-load'));
    const [map, frame] = await Promise.all(['.map-embed', '.map-embed iframe'].map((s) => p.locator(s).boundingBox()));
    assert.deepEqual([frame.x, frame.y, frame.width, frame.height], [map.x, map.y, map.width, map.height]);
    assert.ok(await p.isVisible('text=Írd be a neved.'));
    assert.ok(await p.isVisible('.form-status[data-state="error"]'));
    await p.locator('#kapcsolat').screenshot({ path: `${SHOTS}states-375.png` });
  } finally {
    await context.close();
  }
});

test('privacy page reachable from footer', async () => {
  const href = await page.getAttribute('footer a[href="adatkezeles.html"]', 'href');
  const context = await browser.newContext({ viewport: { width: 375, height: 800 } });
  const p = await context.newPage();
  try {
    const res = await p.goto(new URL(href, site.url).href);
    assert.equal(res.status(), 200);
    assert.match(await p.textContent('h1'), /Adatkezel/);
    assert.ok(await p.isVisible('text=Szolgáltatói adatok (impresszum)'));
    assert.ok(await p.isVisible('text=a GitHub biztonsági okokból naplózza a látogatók IP-címét'), 'hosting logs mentioned');
    assert.ok(await p.isVisible('mark.todo >> text=Tervezet – Timinek jóvá kell hagynia.'));
    assert.ok(await p.locator('mark.todo', { hasText: 'Kitöltendő' }).count() >= 2);
    assert.equal(await p.locator('footer a[href="adatkezeles.html"]').count(), 1);
    assert.ok(await p.locator('a[href="index.html#arak"]').count() >= 1);
    await settle(p);
    await shot(p, 'privacy-375');
  } finally {
    await context.close();
  }
});

test('no request to third parties on load', async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const p = await context.newPage();
  const urls = [];
  p.on('request', (r) => urls.push(r.url()));
  try {
    await p.goto(site.url, { waitUntil: 'networkidle' });
    await p.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
    await p.waitForLoadState('networkidle');
    const origin = new URL(site.url).origin;
    assert.ok(urls.length > 5, 'page assets were requested');
    assert.deepEqual(urls.filter((u) => !u.startsWith('data:') && new URL(u).origin !== origin), []);
  } finally {
    await context.close();
  }
});

test('no gallery section (and no Galéria link) when the gallery is empty', async () => {
  const empty = await startSite({ galleryCount: 0 });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  try {
    const p = await context.newPage();
    await p.goto(empty.url);
    assert.equal(await p.locator('#galeria').count(), 0);
    assert.deepEqual(await p.$$eval('main > section[id]', (s) => s.map((x) => x.id)), ['kezdo', 'arak', 'rolam', 'kapcsolat']);
    assert.ok(await p.isHidden('header a[href="#galeria"]'));
  } finally {
    await context.close();
    await empty.close();
  }
});
