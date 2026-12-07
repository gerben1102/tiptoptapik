import test from 'node:test';
import assert from 'node:assert/strict';
import { mapsLinks } from '../src/js/helpers.js';

test('mapsLinks builds google and apple URLs', () => {
  const l = mapsLinks('1156 Budapest, Páskomliget utca 19.');
  assert.equal(l.google, 'https://www.google.com/maps/search/?api=1&query=1156%20Budapest%2C%20P%C3%A1skomliget%20utca%2019.');
  assert.equal(l.apple, 'https://maps.apple.com/?q=1156%20Budapest%2C%20P%C3%A1skomliget%20utca%2019.');
});

import { isAppleDevice, validateContact, buildMailto } from '../src/js/helpers.js';

const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';
const IPAD_DESKTOP_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15';
const MAC_SAFARI_UA = IPAD_DESKTOP_UA;
const ANDROID_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36';
const WINDOWS_CHROME_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const LINUX_FIREFOX_UA = 'Mozilla/5.0 (X11; Linux x86_64; rv:125.0) Gecko/20100101 Firefox/125.0';

test('apple devices', () => {
  for (const ua of [IPHONE_UA, IPAD_DESKTOP_UA, MAC_SAFARI_UA, 'Mozilla/5.0 (iPad; CPU OS 17_4 like Mac OS X)']) assert.equal(isAppleDevice(ua), true);
});
test('non-apple', () => {
  for (const ua of [ANDROID_UA, WINDOWS_CHROME_UA, LINUX_FIREFOX_UA, '', undefined]) assert.equal(isAppleDevice(ua), false);
});

const good = { name: 'Bodza Gazdi', contact: 'gazdi@example.test', dog: 'máltai', message: 'Időpontot kérnék.' };

test('validateContact requires name, contact, message (Hungarian messages)', () => {
  const r = validateContact({ name: '', contact: '', dog: '', message: '' });
  assert.equal(r.ok, false);
  assert.deepEqual(Object.keys(r.errors).sort(), ['contact', 'message', 'name']);
  assert.equal(r.errors.name, 'Add meg a neved.');
  assert.equal(r.errors.contact, 'Adj meg egy e-mail címet vagy telefonszámot.');
  assert.equal(r.errors.message, 'Írd meg, miben segíthetek.');
});
test('validateContact accepts valid input, e-mail and phone formats', () => {
  assert.deepEqual(validateContact(good), { ok: true, errors: {} });
  for (const c of ['06 20 403 1851', '+36 20 403 1851', '06-20-403-1851']) assert.equal(validateContact({ ...good, contact: c }).ok, true, c);
});
test('validateContact rejects contact that is neither e-mail nor phone', () => {
  for (const c of ['gazdi', 'gazdi@', '@x.hu', '12345', 'abc 123']) {
    const r = validateContact({ ...good, contact: c });
    assert.equal(r.ok, false, c);
    assert.deepEqual(Object.keys(r.errors), ['contact']);
  }
});
test('validateContact enforces length limits', () => {
  const r = validateContact({ name: 'a'.repeat(101), contact: '1'.repeat(151), dog: 'a'.repeat(151), message: 'a'.repeat(3001) });
  assert.deepEqual(Object.keys(r.errors).sort(), ['contact', 'dog', 'message', 'name']);
  assert.equal(r.errors.name, 'Legfeljebb 100 karakter lehet.');
  assert.equal(validateContact({ ...good, name: 'a'.repeat(100), message: 'a'.repeat(3000) }).ok, true);
});
test('validateContact treats whitespace-only as empty', () => {
  assert.equal(validateContact({ ...good, name: '   ' }).errors.name, 'Add meg a neved.');
});

test('buildMailto contains subject and body', () => {
  const m = buildMailto('tiptoptapik@gmail.com', good);
  assert.match(m, /^mailto:tiptoptapik@gmail\.com\?subject=.+&body=.+/);
  const url = new URL(m);
  assert.equal(url.searchParams.get('subject'), 'Időpontkérés – Bodza Gazdi');
  const body = url.searchParams.get('body');
  for (const s of ['Bodza Gazdi', 'gazdi@example.test', 'máltai', 'Időpontot kérnék.']) assert.ok(body.includes(s), s);
  assert.ok(!m.includes(' ') && !m.includes('\n'));
});

// ---- client/server parity (R9, R25) ----
import { createRequire } from 'node:module';
import { LIMITS } from '../src/js/helpers.js';
const serverCore = createRequire(import.meta.url)('../apps-script/Core.js');

test('client and server validateContact share limits and required/too-long messages', () => {
  const ok = { name: 'Anna', contact: 'anna@example.com', dog: 'Bodri', message: 'Szia' };
  assert.deepEqual(Object.keys(LIMITS).sort(), ['contact', 'dog', 'message', 'name']);
  for (const k of Object.keys(LIMITS)) {
    // the server checks presence and length only; the contact format is the client's courtesy
    const atLimit = k === 'contact' ? 'a@' + 'b'.repeat(LIMITS[k] - 5) + '.hu' : 'x'.repeat(LIMITS[k]);
    assert.equal(atLimit.length, LIMITS[k]);
    for (const value of ['', atLimit, atLimit + 'x']) {
      const d = { ...ok, [k]: value };
      const c = validateContact(d);
      const s = serverCore.validateContact(d);
      assert.equal(s.ok, c.ok, `${k} (${value.length}): ok`);
      assert.equal(s.errors[k], c.errors[k], `${k} (${value.length}): message`);
    }
  }
});
