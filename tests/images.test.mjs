import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile, stat, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { processImage, processUploads, toProcessable } from '../scripts/lib/images.mjs';

const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="3000" height="2000"><rect width="3000" height="2000" fill="#843"/><circle cx="1500" cy="1000" r="600" fill="#eac"/></svg>');
const jpegRot6 = await sharp(svg).jpeg({ quality: 80 }).withMetadata({ orientation: 6 }).toBuffer();
const png400 = await sharp({ create: { width: 400, height: 300, channels: 3, background: '#468' } }).png().toBuffer();
const heicFixture = fileURLToPath(new URL('./fixtures/tiny.heic', import.meta.url));

const hasHeif = (() => { try { execFileSync('heif-convert', ['--version'], { stdio: 'ignore' }); return true; } catch { return false; } })();

async function tmpRoot(t) {
  const d = await mkdtemp(join(tmpdir(), 'gal-test-'));
  t.after(() => rm(d, { recursive: true, force: true }));
  return d;
}
const resp = (body, type, extra = {}) => async () =>
  new Response(body, { status: 200, headers: { 'content-type': type, ...extra } });
const up = (id, extra = {}) => ({ id, url: 'https://drive.example.com/x', mime: 'image/jpeg', caption: 'Cica', date: '2024-05-01', ...extra });

test('processImage makes 3 webp + 1 jpg, respects EXIF rotation', async (t) => {
  const tmp = await tmpRoot(t);
  const r = await processImage(jpegRot6, 'x', tmp);
  assert.equal(r.width, 1600);
  assert.ok(r.height > r.width);
  for (const f of ['x-480.webp', 'x-960.webp', 'x-1600.webp', 'x-960.jpg']) {
    assert.ok((await stat(join(tmp, f))).size < 400 * 1024, f);
  }
  const m = await sharp(join(tmp, 'x-960.jpg')).metadata();
  assert.equal(m.width, 960);
  assert.ok(m.height > m.width);
  assert.equal(m.exif, undefined);
});

test('processImage does not upscale small images', async (t) => {
  const tmp = await tmpRoot(t);
  const r = await processImage(png400, 'y', tmp);
  assert.equal(r.width, 400);
});

test('processUploads: one bad file does not stop others; gallery.json written once, idempotent', async (t) => {
  const root = await tmpRoot(t);
  const good = up('2024-05-01-good');
  const bad = up('2024-05-02-bad');
  const fakeFetch = async (url) => resp(png400, 'image/png')();
  const badFetch = async () => { throw new Error('net'); };
  const f = async (url, o) => (url === bad.url ? badFetch() : fakeFetch(url, o));
  bad.url = 'https://bad.example.com/x';
  const res = await processUploads([bad, good], { root, fetchImpl: f });
  assert.deepEqual(res.added, [good.id]);
  assert.equal(res.failed[0].id, bad.id);
  assert.equal(res.failed[0].reason, 'download-failed');
  const g = JSON.parse(await readFile(join(root, 'data', 'gallery.json'), 'utf8'));
  assert.equal(g.items.length, 1);
  await processUploads([good], { root, fetchImpl: f });
  const g2 = JSON.parse(await readFile(join(root, 'data', 'gallery.json'), 'utf8'));
  assert.deepEqual(g2, g);
  assert.ok((await readFile(join(root, 'data', 'gallery.json'), 'utf8')).endsWith('}\n'));
});

test('processUploads does not write gallery.json when nothing added', async (t) => {
  const root = await tmpRoot(t);
  const res = await processUploads([up('2024-05-01-n')], { root, fetchImpl: resp('<html>', 'text/html') });
  assert.equal(res.failed[0].reason, 'not-image');
  await assert.rejects(stat(join(root, 'data', 'gallery.json')));
});

test('processUploads rejects non-image content (html and garbage octet-stream)', async (t) => {
  const root = await tmpRoot(t);
  let res = await processUploads([up('2024-05-01-a')], { root, fetchImpl: resp('<html>', 'text/html') });
  assert.deepEqual(res, { added: [], failed: [{ id: '2024-05-01-a', reason: 'not-image' }] });
  res = await processUploads([up('2024-05-01-b')], { root, fetchImpl: resp('hello', 'application/octet-stream') });
  assert.equal(res.failed[0].reason, 'not-image');
});

test('processUploads: bad-input is rejected before any fetch', async (t) => {
  const root = await tmpRoot(t);
  let calls = 0;
  const fetchImpl = async () => { calls++; return resp(png400, 'image/png')(); };
  const res = await processUploads(
    [up('../x'), up('2024-05-01-ok', { date: 'yesterday' }), up('2024-05-01-ok', { url: 'http://drive.example.com/x' }), up('2024-05-01-ok', { url: 'nonsense' }), up('2024-05-01-' + 'a'.repeat(25))],
    { root, fetchImpl }
  );
  assert.equal(calls, 0);
  assert.equal(res.failed.length, 5);
  assert.ok(res.failed.every((x) => x.reason === 'bad-input'));
  assert.deepEqual(await readdir(root), []);
});

test('processUploads: too-large by content-length and by body size', async (t) => {
  const root = await tmpRoot(t);
  let res = await processUploads([up('2024-05-01-a')], { root, fetchImpl: resp(png400, 'image/png', { 'content-length': String(51 * 1024 * 1024) }) });
  assert.equal(res.failed[0].reason, 'too-large');
  const big = Buffer.alloc(50 * 1024 * 1024 + 1);
  res = await processUploads([up('2024-05-01-b')], { root, fetchImpl: resp(big, 'image/jpeg') });
  assert.equal(res.failed[0].reason, 'too-large');
});

test('processUploads: non-2xx is download-failed', async (t) => {
  const root = await tmpRoot(t);
  const res = await processUploads([up('2024-05-01-a')], { root, fetchImpl: async () => new Response('x', { status: 404 }) });
  assert.equal(res.failed[0].reason, 'download-failed');
});

test('HEIC: toProcessable + processImage on a real fixture', async (t) => {
  if (!hasHeif) return t.skip('heif-convert not installed');
  const root = await tmpRoot(t);
  const before = (await readdir(tmpdir())).filter((n) => n.startsWith('heic-'));
  const jpg = await toProcessable(await readFile(heicFixture), 'image/heic');
  const r = await processImage(jpg, 'h', root);
  assert.equal(r.width, 64);
  assert.equal(r.height, 48);
  const after = (await readdir(tmpdir())).filter((n) => n.startsWith('heic-'));
  assert.deepEqual(after.sort(), before.sort());
});

test('toProcessable cleans up temp files on failure and passes non-HEIC through', async (t) => {
  const buf = Buffer.from('x');
  assert.equal(await toProcessable(buf, 'image/jpeg'), buf);
  if (!hasHeif) return t.skip('heif-convert not installed');
  const before = (await readdir(tmpdir())).filter((n) => n.startsWith('heic-'));
  await assert.rejects(toProcessable(Buffer.from('not a heic'), 'image/heic'));
  const after = (await readdir(tmpdir())).filter((n) => n.startsWith('heic-'));
  assert.deepEqual(after.sort(), before.sort());
});
