import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { build } from '../../scripts/build.mjs';
import { serve } from '../../scripts/serve.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

const COLORS = ['#b5651d', '#7a9e9f', '#d8a7b1', '#6b5b95', '#88b04b', '#e0b872', '#5b8fb9', '#c94c4c'];
const CAPTIONS = ['Bodza, máltai selyemkutya', 'Frissen nyírt uszkár', 'Trimmelt schnauzer', 'Fürdetés után'];

// Fixture gallery: newest first, portrait and landscape mixed, every second item captioned.
function fixtureItems(count) {
  const start = Date.UTC(2026, 10, 30);
  return Array.from({ length: count }, (_, i) => {
    const date = new Date(start - i * 86_400_000).toISOString().slice(0, 10);
    const landscape = i % 3 === 1;
    return {
      id: `${date}-fixture${String(i + 1).padStart(2, '0')}`,
      caption: i % 2 === 0 ? CAPTIONS[(i / 2) % CAPTIONS.length] : '',
      date,
      width: 1600,
      height: landscape ? 1200 : 2133,
    };
  });
}

async function writeVariants(dir, item, index) {
  const color = COLORS[index % COLORS.length];
  const { width, height } = item;
  const label = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">`
    + `<circle cx="${width / 2}" cy="${height / 2}" r="${Math.min(width, height) / 4}" fill="#fff" fill-opacity=".35"/>`
    + `<text x="50%" y="50%" dy=".35em" text-anchor="middle" font-family="sans-serif" font-size="${width / 6}" fill="#fff">${index + 1}</text></svg>`);
  const base = await sharp({ create: { width, height, channels: 3, background: color } })
    .composite([{ input: label }]).png().toBuffer();
  for (const w of [480, 960, 1600]) {
    await sharp(base).resize({ width: w }).webp({ quality: 70 }).toFile(path.join(dir, `${item.id}-${w}.webp`));
  }
  await sharp(base).resize({ width: 960 }).jpeg({ quality: 75 }).toFile(path.join(dir, `${item.id}-960.jpg`));
}

// Builds the site into a temp root with a fixture gallery and serves its dist/.
export async function startSite({ galleryCount = 6, config = {} } = {}) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'ttt-site-'));
  try {
    for (const dir of ['src', 'assets/fonts', 'assets/img']) {
      await fs.cp(path.join(repo, dir), path.join(root, dir), { recursive: true });
    }
    await fs.mkdir(path.join(root, 'data'));
    await fs.copyFile(path.join(repo, 'data/prices.json'), path.join(root, 'data/prices.json'));

    const items = fixtureItems(galleryCount);
    const imgDir = path.join(root, 'images/gallery');
    await fs.mkdir(imgDir, { recursive: true });
    await Promise.all(items.map((item, i) => writeVariants(imgDir, item, i)));
    await fs.writeFile(path.join(root, 'data/gallery.json'), `${JSON.stringify({ items }, null, 2)}\n`);

    const siteConfig = JSON.parse(await fs.readFile(path.join(repo, 'site.config.json'), 'utf8'));
    await build({ root, outDir: 'dist', config: { ...siteConfig, ...config } });
    const server = await serve(path.join(root, 'dist'));
    return {
      url: server.url,
      close: async () => {
        try { await server.close(); } finally { await fs.rm(root, { recursive: true, force: true }); }
      },
    };
  } catch (err) {
    await fs.rm(root, { recursive: true, force: true });
    throw err;
  }
}
