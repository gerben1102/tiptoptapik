import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { startSite } from './helpers.mjs';

const ENDPOINT = 'https://form.example.test/exec';
const OK_TEXT = 'Köszi! Hamarosan jelentkezem az időponttal kapcsolatban.';
const ERR_TEXT = 'Most nem sikerült elküldeni, hívj a 06 20 403 1851-es számon.';
const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';
const WINDOWS_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

let browser;
let site; // form endpoint configured
let plain; // no endpoint

before(async () => {
  [browser, site, plain] = await Promise.all([chromium.launch(), startSite({ config: { formEndpoint: ENDPOINT } }), startSite()]);
});
after(async () => {
  await browser?.close();
  await site?.close();
  await plain?.close();
});

// Opens a page in a fresh context; any google.com request is blocked so tests stay hermetic.
async function open(url, { width = 1280, ...ctx } = {}) {
  const context = await browser.newContext({ viewport: { width, height: 800 }, ...ctx });
  await context.route(/google\.com/, (r) => r.abort());
  const p = await context.newPage();
  await p.goto(url);
  return { p, context };
}

async function withPage(url, opts, fn) {
  const { p, context } = await open(url, opts);
  try { await fn(p); } finally { await context.close(); }
}

async function fillForm(p, over = {}) {
  const v = { name: 'Gazdi Géza', contact: 'geza@example.test', dog: 'máltai', message: 'Időpontot kérek.', ...over };
  for (const [k, val] of Object.entries(v)) await p.fill(`#contact-form [name="${k}"]`, val);
}

test('size switch', () => withPage(site.url, {}, async (p) => {
  await p.click('.seg button[data-size="2"]');
  const tile = p.locator('.tile.sized[data-group="Trimmelés"]');
  assert.equal(await tile.locator('.price-num').textContent(), '18 000');
  assert.equal(await tile.locator('.price-unit').textContent(), 'Ft-tól');
  assert.equal(await tile.locator('.price-size').textContent(), 'Nagy testű');
  assert.match(await p.textContent('.breeds'), /golden retriever/);
  assert.equal(await p.locator('.seg button[data-size="2"]').getAttribute('aria-pressed'), 'true');
  assert.equal(await p.locator('.seg button[aria-pressed="true"]').count(), 1);
}));

test('maps by platform', async () => {
  await withPage(site.url, { userAgent: IPHONE_UA }, async (p) => {
    assert.match(await p.getAttribute('a.maps-primary', 'href'), /^https:\/\/maps\.apple\.com/);
    assert.equal(await p.textContent('a.maps-secondary'), 'Megnyitás Google Térképen');
    assert.match(await p.getAttribute('a.maps-secondary', 'href'), /^https:\/\/www\.google\.com\/maps/);
  });
  await withPage(site.url, { userAgent: WINDOWS_UA }, async (p) => {
    assert.match(await p.getAttribute('a.maps-primary', 'href'), /^https:\/\/www\.google\.com\/maps/);
    assert.equal(await p.textContent('a.maps-secondary'), 'Megnyitás Apple Térképen');
    assert.match(await p.getAttribute('a.maps-secondary', 'href'), /^https:\/\/maps\.apple\.com/);
  });
});

test('map loads only on click', () => withPage(site.url, {}, async (p) => {
  assert.equal(await p.locator('iframe').count(), 0);
  await p.click('.map-load');
  assert.equal(await p.locator('iframe').count(), 1);
  const src = await p.getAttribute('.map-embed iframe', 'src');
  assert.equal(src, await p.getAttribute('.map-embed', 'data-src'));
  assert.match(await p.getAttribute('.map-embed iframe', 'title'), /^Térkép/);
  assert.ok(await p.locator('.map-embed.is-loaded').count());
}));

test('form success', () => withPage(site.url, {}, async (p) => {
  let body;
  let contentType;
  await p.route(ENDPOINT, (r) => {
    body = JSON.parse(r.request().postData());
    contentType = r.request().headers()['content-type'];
    return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"ok":true}' });
  });
  await fillForm(p);
  await p.click('.send');
  await p.waitForSelector('.form-status[data-state="ok"]');
  assert.equal(await p.textContent('.form-status'), OK_TEXT);
  assert.match(contentType, /^text\/plain/);
  assert.equal(await p.inputValue('[name="name"]'), '');
  assert.equal(await p.inputValue('[name="message"]'), '');
  assert.deepEqual(body, { name: 'Gazdi Géza', contact: 'geza@example.test', dog: 'máltai', message: 'Időpontot kérek.', website: '' });
  await p.waitForFunction(() => !document.querySelector('.send').disabled);
}));

test('form error: 500, bad JSON, ok:false, network failure', async () => {
  const cases = [
    (r) => r.fulfill({ status: 500, headers: { 'access-control-allow-origin': '*' }, body: 'x' }),
    (r) => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, body: 'not json' }),
    (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"ok":false}' }),
    (r) => r.abort(),
  ];
  for (const handler of cases) {
    await withPage(site.url, {}, async (p) => {
      await p.route(ENDPOINT, handler);
      await fillForm(p);
      await p.click('.send');
      await p.waitForSelector('.form-status[data-state="error"]');
      assert.equal(await p.textContent('.form-status'), ERR_TEXT);
      assert.equal(await p.getAttribute('.form-status a', 'href'), 'tel:+36204031851');
      assert.equal(await p.inputValue('[name="name"]'), 'Gazdi Géza', 'form keeps its values on error');
      await p.waitForFunction(() => !document.querySelector('.send').disabled);
    });
  }
});

test('client validation shows errors and focuses first invalid field', () => withPage(site.url, {}, async (p) => {
  let requests = 0;
  await p.route(ENDPOINT, (r) => { requests++; return r.abort(); });
  await fillForm(p, { name: '', contact: 'nem elérhetőség', message: '' });
  await p.click('.send');
  assert.equal(await p.getAttribute('[name="name"]', 'aria-invalid'), 'true');
  assert.equal(await p.textContent('#f-name-error'), 'Add meg a neved.');
  assert.equal(await p.getAttribute('[name="contact"]', 'aria-invalid'), 'true');
  assert.equal(await p.getAttribute('[name="dog"]', 'aria-invalid'), null);
  assert.equal(await p.evaluate(() => document.activeElement.name), 'name');
  assert.equal(requests, 0);
  // An error clears as soon as its field is valid; other fields' errors stay.
  await p.fill('[name="name"]', 'Géza');
  assert.equal(await p.getAttribute('[name="name"]', 'aria-invalid'), null);
  assert.equal(await p.textContent('#f-name-error'), '');
  assert.equal(await p.getAttribute('[name="contact"]', 'aria-invalid'), 'true');
  // No new errors appear while typing before a submit.
  await p.fill('[name="dog"]', 'x'.repeat(200));
  assert.equal(await p.getAttribute('[name="dog"]', 'aria-invalid'), null);
  await fillForm(p, { name: 'Géza', contact: '06 20 403 1851', message: 'Szia' });
  await p.route(ENDPOINT, (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"ok":true}' }));
  await p.click('.send');
  await p.waitForSelector('.form-status[data-state="ok"]');
  assert.equal(await p.getAttribute('[name="name"]', 'aria-invalid'), null);
  assert.equal(await p.textContent('#f-name-error'), '');
}));

test('honeypot: no request, visitor sees success', () => withPage(site.url, {}, async (p) => {
  let requests = 0;
  await p.route(ENDPOINT, (r) => { requests++; return r.abort(); });
  await fillForm(p);
  await p.evaluate(() => { document.querySelector('[name="website"]').value = 'http://spam.example.test'; });
  await p.click('.send');
  await p.waitForSelector('.form-status[data-state="ok"]');
  assert.equal(await p.textContent('.form-status'), OK_TEXT);
  assert.equal(requests, 0);
}));

test('no endpoint → mailto', () => withPage(plain.url, {}, async (p) => {
  assert.equal(await p.getAttribute('#contact-form', 'data-endpoint'), '');
  await fillForm(p);
  const mailto = new Promise((resolve) => {
    p.on('request', (r) => r.url().startsWith('mailto:') && resolve(r.url()));
    p.on('framenavigated', (f) => f.url().startsWith('mailto:') && resolve(f.url()));
  });
  await p.click('.send');
  const mail = await mailto;
  const url = new URL(mail);
  assert.equal(url.pathname, 'tiptoptapik@gmail.com');
  assert.equal(url.searchParams.get('subject'), 'Időpontkérés – Gazdi Géza');
  assert.match(url.searchParams.get('body'), /Időpontot kérek\./);
}));

test('menu', () => withPage(site.url, { width: 375 }, async (p) => {
  const toggle = p.locator('.menu-toggle');
  await toggle.click();
  assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
  assert.ok(await p.locator('#menu.is-open').count());
  assert.ok(await p.evaluate(() => document.documentElement.classList.contains('menu-open')));
  assert.equal(await p.evaluate(() => document.activeElement.getAttribute('href')), '#arak');
  // Focus stays in the open menu: Tab never lands in the page behind it. The only stops are the
  // menu, its toggle and the brand link (all in the header, above the overlay), or the browser itself.
  for (let i = 0; i < 12; i++) {
    await p.keyboard.press('Tab');
    assert.ok(await p.evaluate(() => {
      const a = document.activeElement;
      return a === document.body || !!a.closest('header.nav');
    }), `Tab ${i + 1} left the menu`);
  }
  assert.equal(await p.evaluate(() => document.querySelector('main').inert && document.querySelector('footer').inert), true);
  await p.keyboard.press('Escape');
  assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
  assert.equal(await p.locator('#menu.is-open').count(), 0);
  assert.equal(await p.evaluate(() => document.querySelector('main').inert || document.querySelector('footer').inert), false);
  assert.equal(await p.evaluate(() => document.activeElement.className), 'menu-toggle');
  await toggle.click();
  await p.click('#menu a[href="#galeria"]');
  assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
  // Rotating a tablet past the desktop breakpoint with the menu open must not leave the page inert.
  await toggle.click();
  await p.setViewportSize({ width: 1280, height: 900 });
  await p.waitForFunction(() => document.querySelector('.menu-toggle').getAttribute('aria-expanded') === 'false');
  assert.equal(await p.evaluate(() => document.querySelector('main').inert || document.querySelector('footer').inert), false);
  assert.equal(await p.evaluate(() => document.documentElement.classList.contains('menu-open')), false);
}));

test('gallery arrows with reduced motion: a still strip whose ends disable the arrows', () => withPage(site.url, { reducedMotion: 'reduce' }, async (p) => {
  const next = p.locator('.arrows button[data-dir="1"]');
  const prev = p.locator('.arrows button[data-dir="-1"]');
  assert.equal(await prev.isDisabled(), true);
  await next.click();
  await p.waitForFunction(() => document.querySelector('#galeria .track').scrollLeft > 0);
  await p.waitForFunction(() => !document.querySelector('.arrows button[data-dir="-1"]').disabled);
  for (let i = 0; i < 10 && !(await next.isDisabled()); i++) {
    const before = await p.evaluate(() => document.querySelector('#galeria .track').scrollLeft);
    await next.click();
    await p.waitForFunction((b) => document.querySelector('#galeria .track').scrollLeft !== b
      || document.querySelector('.arrows button[data-dir="1"]').disabled, before);
    // The instant scroll's event, which updates the arrows, comes with the next frame.
    await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  }
  await p.waitForFunction(() => document.querySelector('.arrows button[data-dir="1"]').disabled);
}));

const trackX = (p) => p.evaluate(() => document.querySelector('#galeria .track').scrollLeft);
const showGallery = (p) => p.evaluate(() => document.querySelector('#galeria').scrollIntoView({ behavior: 'instant' }));
const STILL_MS = 700;

test('gallery strip moves on its own, newest photo first, and loops with hidden copies', () => withPage(site.url, {}, async (p) => {
  assert.match(await p.getAttribute('#galeria .track figure:first-child img', 'src'), /2026-11-30-fixture01-960\.jpg$/);
  await showGallery(p);
  const x = await trackX(p);
  await p.waitForFunction((x0) => document.querySelector('#galeria .track').scrollLeft > x0 + 20, x);
  // The copies after the 6 photos make the loop seamless; screen readers and Tab skip them.
  const hidden = await p.$$eval('#galeria .track figure', (els) => els.map((f) => f.getAttribute('aria-hidden') === 'true' && f.inert));
  assert.deepEqual(hidden, [...Array(6).fill(false), ...Array(6).fill(true)]);
  assert.equal(await p.locator('.arrows button:disabled').count(), 0, 'a loop has no ends');
}));

test('gallery pause button stops and restarts the strip', () => withPage(site.url, {}, async (p) => {
  const btn = p.locator('#galeria .gplay');
  await showGallery(p);
  assert.equal(await btn.getAttribute('aria-label'), 'Galéria megállítása');
  await btn.click();
  assert.equal(await btn.getAttribute('aria-label'), 'Galéria indítása');
  const x = await trackX(p);
  await p.waitForTimeout(STILL_MS);
  assert.equal(await trackX(p), x);
  await btn.click();
  assert.equal(await btn.getAttribute('aria-label'), 'Galéria megállítása');
  await p.waitForFunction((x0) => document.querySelector('#galeria .track').scrollLeft > x0 + 10, x);
}));

test('gallery strip stops under the mouse and with keyboard focus, and goes on after', () => withPage(site.url, {}, async (p) => {
  await showGallery(p);
  await p.hover('#galeria .track');
  let x = await trackX(p);
  await p.waitForTimeout(STILL_MS);
  assert.equal(await trackX(p), x, 'hover stops it');
  await p.mouse.move(5, 5);
  await p.waitForFunction((x0) => document.querySelector('#galeria .track').scrollLeft > x0 + 10, x);
  await p.focus('#galeria .track');
  x = await trackX(p);
  await p.waitForTimeout(STILL_MS);
  assert.equal(await trackX(p), x, 'keyboard focus stops it');
  await p.evaluate(() => document.activeElement.blur());
  await p.waitForFunction((x0) => document.querySelector('#galeria .track').scrollLeft > x0 + 10, x);
}));

test('gallery loop: the previous arrow at the newest photo goes round to the oldest, then the strip resumes', () => withPage(site.url, {}, async (p) => {
  const toggle = p.locator('#galeria .gplay');
  await showGallery(p);
  await toggle.click(); // paused, so the start is exact
  await p.evaluate(() => { document.querySelector('#galeria .track').scrollLeft = 0; });
  await p.locator('.arrows button[data-dir="-1"]').click();
  const step = await p.$eval('#galeria .track figure', (f) => f.getBoundingClientRect().width + 16);
  await p.waitForFunction((s) => Math.abs(document.querySelector('#galeria .track').scrollLeft - 5 * s) < 2, step);
  await toggle.click();
  await p.mouse.move(5, 5);
  // Still for a while after the arrow, then moving again.
  const x = await trackX(p);
  await p.waitForTimeout(STILL_MS);
  assert.equal(await trackX(p), x);
  await p.waitForFunction((x0) => document.querySelector('#galeria .track').scrollLeft > x0 + 10, x, { timeout: 8000 });
}));

test('gallery strip resumes inside the loop after a scroll into the copies', () => withPage(site.url, {}, async (p) => {
  await showGallery(p);
  await p.hover('#galeria .track');
  const period = await p.$eval('#galeria .track', (t) => t.querySelector('figure.clone').getBoundingClientRect().left - t.querySelector('figure').getBoundingClientRect().left);
  await p.evaluate((x) => { document.querySelector('#galeria .track').scrollLeft = x; }, period + 100);
  await p.mouse.move(5, 5);
  await p.waitForFunction((per) => {
    const x = document.querySelector('#galeria .track').scrollLeft;
    return x > 100 && x < per;
  }, period);
}));

test('gallery with reduced motion: no copies, no pause button, no movement', () => withPage(site.url, { reducedMotion: 'reduce' }, async (p) => {
  await showGallery(p);
  assert.equal(await p.locator('#galeria .track figure').count(), 6);
  assert.equal(await p.isVisible('#galeria .gplay'), false);
  await p.waitForTimeout(STILL_MS);
  assert.equal(await trackX(p), 0);
}));

test('gallery on a touch phone: the pause button shows, the arrows do not', () => withPage(site.url, { width: 375, hasTouch: true, isMobile: true }, async (p) => {
  assert.equal(await p.isVisible('#galeria .gplay'), true);
  assert.equal(await p.isVisible('#galeria .arrows'), false);
}));

test('gallery with fewer photos than fit on screen stays still, without copies or pause button', async () => {
  const few = await startSite({ galleryCount: 2 });
  try {
    await withPage(few.url, {}, async (p) => {
      await showGallery(p);
      assert.equal(await p.$$eval('#galeria .track figure', (els) => els.filter((f) => f.checkVisibility()).length), 2);
      assert.equal(await p.isVisible('#galeria .gplay'), false);
      await p.waitForTimeout(STILL_MS);
      assert.equal(await trackX(p), 0);
    });
  } finally {
    await few.close();
  }
});

test('gallery track is a focusable labelled region', () => withPage(site.url, {}, async (p) => {
  assert.equal(await p.getAttribute('#galeria .track', 'tabindex'), '0');
  assert.equal(await p.getAttribute('#galeria .track', 'role'), 'region');
}));

test('gallery arrows visible for mouse users at 720px', () => withPage(site.url, { width: 720 }, async (p) => {
  assert.equal(await p.isVisible('.arrows'), true);
}));

test('without JavaScript the fallback line shows and the form is hidden', async () => {
  const { p, context } = await open(site.url, { javaScriptEnabled: false });
  try {
    assert.equal(await p.isVisible('.form-fallback'), true);
    assert.equal(await p.isVisible('#contact-form'), false);
  } finally { await context.close(); }
});

test('with JavaScript the fallback line is hidden and the form shows', () => withPage(site.url, {}, async (p) => {
  assert.equal(await p.isVisible('.form-fallback'), false);
  assert.equal(await p.isVisible('#contact-form'), true);
}));

test('if main.js fails to load the page falls back to the no-JS layout', async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  try {
    await context.route('**/js/main.js', (r) => r.fulfill({ status: 404, body: 'nope' }));
    const p = await context.newPage();
    await p.goto(site.url);
    await p.waitForFunction(() => !document.documentElement.classList.contains('js'));
    assert.equal(await p.isVisible('.form-fallback'), true);
    assert.equal(await p.isVisible('#contact-form'), false);
    assert.equal(await p.locator('.all-sizes').first().isVisible(), true);
  } finally { await context.close(); }
});
