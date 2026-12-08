import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm, readFile, stat, readdir } from 'node:fs/promises';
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
  const bad = up('2024-05-02-bad', { url: 'https://bad.example.com/x' });
  const f = async (url) => {
    if (url === bad.url) throw new Error('net');
    return new Response(png400, { status: 200, headers: { 'content-type': 'image/png' } });
  };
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

test('processUploads stores the upload time, so the newest photo comes first', async (t) => {
  const root = await tmpRoot(t);
  const f = async () => new Response(png400, { status: 200, headers: { 'content-type': 'image/png' } });
  const first = up('2024-05-01-zz', { time: '2024-05-01T08:00:00.000Z' });
  const second = up('2024-05-01-aa', { time: '2024-05-01T09:00:00.000Z' });
  await processUploads([first], { root, fetchImpl: f });
  await processUploads([second], { root, fetchImpl: f });
  const g = JSON.parse(await readFile(join(root, 'data', 'gallery.json'), 'utf8'));
  assert.deepEqual(g.items.map((i) => [i.id, i.time]), [[second.id, second.time], [first.id, first.time]]);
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

test('toProcessable passes non-HEIC through', async () => {
  const buf = Buffer.from('x');
  assert.equal(await toProcessable(buf, 'image/jpeg'), buf);
});

test('toProcessable cleans up temp files on failure', async (t) => {
  if (!hasHeif) return t.skip('heif-convert not installed');
  const before = (await readdir(tmpdir())).filter((n) => n.startsWith('heic-'));
  await assert.rejects(toProcessable(Buffer.from('not a heic'), 'image/heic'));
  const after = (await readdir(tmpdir())).filter((n) => n.startsWith('heic-'));
  assert.deepEqual(after.sort(), before.sort());
});

test('processUploads: corrupt HEIC with heif-convert present is processing-failed', async (t) => {
  if (!hasHeif) return t.skip('heif-convert not installed');
  const root = await tmpRoot(t);
  const res = await processUploads([up('2024-05-01-h', { mime: 'image/heic' })], { root, fetchImpl: resp('not a heic', 'image/heic') });
  assert.equal(res.failed[0].reason, 'processing-failed');
});

test('processUploads: HEIC without heif-convert is heic-unsupported', async (t) => {
  const root = await tmpRoot(t);
  const empty = await tmpRoot(t);
  const oldPath = process.env.PATH;
  process.env.PATH = empty;
  try {
    const res = await processUploads([up('2024-05-01-h', { mime: 'image/heic' })], { root, fetchImpl: resp('x', 'image/heic') });
    assert.equal(res.failed[0].reason, 'heic-unsupported');
  } finally {
    process.env.PATH = oldPath;
  }
});

test('processUploads: SVG is not-image', async (t) => {
  const root = await tmpRoot(t);
  const res = await processUploads([up('2024-05-01-s')], { root, fetchImpl: resp(svg, 'image/svg+xml') });
  assert.equal(res.failed[0].reason, 'not-image');
});

test('processUploads: duplicate id in one payload is processed once', async (t) => {
  const root = await tmpRoot(t);
  const res = await processUploads([up('2024-05-01-d'), up('2024-05-01-d')], { root, fetchImpl: resp(png400, 'image/png') });
  assert.deepEqual(res, { added: ['2024-05-01-d'], failed: [] });
});

test('processUploads: fetch gets an abort signal; timeout maps to download-failed', async (t) => {
  const root = await tmpRoot(t);
  let sig;
  const res = await processUploads([up('2024-05-01-t')], { root, fetchImpl: async (u, o) => { sig = o.signal; throw new DOMException('timeout', 'TimeoutError'); } });
  assert.ok(sig instanceof AbortSignal);
  assert.equal(res.failed[0].reason, 'download-failed');
});

for (const [name, content] of [['invalid JSON', '{ not json'], ['wrong shape', '{"foo":1}']]) {
  test(`processUploads: ${name} gallery.json throws and is left untouched`, async (t) => {
    const root = await tmpRoot(t);
    await mkdir(join(root, 'data'));
    await writeFile(join(root, 'data', 'gallery.json'), content);
    let fetched = 0;
    const fetchImpl = async () => { fetched++; return resp(png400, 'image/png')(); };
    await assert.rejects(processUploads([up('2024-05-01-g')], { root, fetchImpl }));
    assert.equal(fetched, 0);
    assert.equal(await readFile(join(root, 'data', 'gallery.json'), 'utf8'), content);
  });
}
