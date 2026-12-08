import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, writeFile, readFile, rm, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname, basename } from 'node:path';
import sharp from 'sharp';
import { makeEntry, addToGallery, variantPaths } from './gallery.mjs';

const execFileP = promisify(execFile);
export const MAX_BYTES = 50 * 1024 * 1024;
const ID_RE = /^\d{4}-\d{2}-\d{2}-[a-z0-9]{1,24}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const isHeic = (mime) => /^image\/hei[cf]$/i.test(String(mime || '').split(';')[0].trim());

class Fail extends Error {}

export async function toProcessable(buf, mime) {
  if (!isHeic(mime)) return buf;
  const dir = await mkdtemp(join(tmpdir(), 'heic-'));
  try {
    const src = join(dir, 'in.heic');
    const dst = join(dir, 'out.jpg');
    await writeFile(src, buf);
    try {
      await execFileP('heif-convert', ['-q', '90', src, dst]);
    } catch (e) {
      if (e.code === 'ENOENT') throw new Error('heic-unsupported');
      throw e;
    }
    return await readFile(dst);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export async function processImage(buf, id, outDir) {
  await mkdir(outDir, { recursive: true });
  const paths = variantPaths(id);
  const out = (rel) => join(outDir, basename(rel));
  const base = sharp(buf).rotate();
  let largest = { width: 0, height: 0 };
  for (const w of [480, 960, 1600]) {
    const { data, info } = await base
      .clone()
      .resize({ width: w, withoutEnlargement: true })
      .webp({ quality: 78 })
      .toBuffer({ resolveWithObject: true });
    await writeFile(out(paths.webp[w]), data);
    largest = { width: info.width, height: info.height };
  }
  await base
    .clone()
    .resize({ width: 960, withoutEnlargement: true })
    .jpeg({ quality: 80, progressive: true })
    .toFile(out(paths.jpg));
  return largest;
}

async function download(upload, fetchImpl) {
  let res;
  try {
    res = await fetchImpl(upload.url, { redirect: 'follow', signal: AbortSignal.timeout(120_000) });
  } catch {
    throw new Fail('download-failed');
  }
  if (!res || !res.ok) throw new Fail('download-failed');
  const len = Number(res.headers?.get?.('content-length'));
  if (Number.isFinite(len) && len > MAX_BYTES) throw new Fail('too-large');
  const ct = String(res.headers?.get?.('content-type') || '').split(';')[0].trim().toLowerCase();
  if (!(ct.startsWith('image/') || ct === 'application/octet-stream')) throw new Fail('not-image');
  let buf;
  try {
    buf = Buffer.from(await res.arrayBuffer());
  } catch {
    throw new Fail('download-failed');
  }
  if (buf.length > MAX_BYTES) throw new Fail('too-large');
  return { buf, ct };
}

export function validate(u) {
  if (!u || typeof u.id !== 'string' || !ID_RE.test(u.id)) return false;
  if (typeof u.date !== 'string' || !DATE_RE.test(u.date)) return false;
  try {
    return new URL(u.url).protocol === 'https:';
  } catch {
    return false;
  }
}

async function readGallery(file) {
  let raw;
  try {
    raw = await readFile(file, 'utf8');
  } catch (e) {
    if (e.code === 'ENOENT') return { items: [] };
    throw e;
  }
  const g = JSON.parse(raw); // SyntaxError -> crash, nothing is overwritten
  if (!g || typeof g !== 'object' || !Array.isArray(g.items)) {
    throw new Error(`${file}: invalid gallery shape (no items array)`);
  }
  return g;
}

export async function processUploads(uploads, { root, fetchImpl = fetch } = {}) {
  const added = [];
  const failed = [];
  const entries = [];
  const seen = new Set();
  const outDir = join(root, 'images', 'gallery');
  const file = join(root, 'data', 'gallery.json');
  // Fail fast on a broken gallery file, before any work is done.
  let gallery = await readGallery(file);
  for (const u of uploads) {
    try {
      if (!validate(u)) throw new Fail('bad-input');
      if (seen.has(u.id)) {
        console.error(`[gallery] ${u.id}: duplicate in payload, skipped`);
        continue;
      }
      seen.add(u.id);
      const { buf, ct } = await download(u, fetchImpl);
      const mime = isHeic(u.mime) ? u.mime : ct;
      let proc;
      try {
        proc = await toProcessable(buf, mime);
      } catch (e) {
        if (e.message === 'heic-unsupported') throw new Fail('heic-unsupported');
        throw new Fail(isHeic(mime) ? 'processing-failed' : 'not-image');
      }
      try {
        const { format } = await sharp(proc).metadata();
        if (!['jpeg', 'png', 'webp'].includes(format)) throw new Error('format');
      } catch {
        throw new Fail('not-image');
      }
      let dims;
      try {
        dims = await processImage(proc, u.id, outDir);
      } catch {
        throw new Fail('processing-failed');
      }
      entries.push(makeEntry({ id: u.id, caption: u.caption, date: u.date, time: u.time, ...dims }));
      added.push(u.id);
    } catch (e) {
      const reason = e instanceof Fail ? e.message : 'processing-failed';
      console.error(`[gallery] ${u?.id}: ${reason}${e instanceof Fail ? '' : ' (' + e.message + ')'}`);
      failed.push({ id: u?.id, reason });
    }
  }
  if (entries.length) {
    gallery = addToGallery(gallery, entries);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, JSON.stringify(gallery, null, 2) + '\n');
  }
  return { added, failed };
}
