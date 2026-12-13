import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  escapeHtml, renderPrices, renderGallery, renderJsonLd,
} from './lib/render.mjs';
import { parseOrder, orderItems } from './lib/gallery.mjs';
import { mapsLinks } from '../src/js/helpers.js';

export function fillTemplate(tpl, values) {
  return tpl.replace(/\{\{([A-Z0-9_]+)\}\}/g, (_, key) => {
    if (!Object.prototype.hasOwnProperty.call(values, key)) {
      throw new Error(`Template key without value: ${key}`);
    }
    return values[key];
  });
}

async function readJson(p) {
  return JSON.parse(await fs.readFile(p, 'utf8'));
}

async function exists(p) {
  try { await fs.access(p); return true; } catch { return false; }
}

async function copyDir(from, to) {
  if (!(await exists(from))) return;
  await fs.cp(from, to, { recursive: true });
}

export async function build({ root = process.cwd(), outDir = 'dist', config } = {}) {
  root = path.resolve(root);
  const out = path.resolve(root, outDir);
  const rel = path.relative(out, root);
  // out is root or an ancestor of root when root is reachable from out without leaving it.
  if (rel === '' || !rel.startsWith('..')) {
    throw new Error(`Refusing to build into ${out}: it is the project root or one of its ancestors`);
  }
  config = config ?? await readJson(path.join(root, 'site.config.json'));
  // Every absolute URL is baseUrl + a path, so baseUrl must end with "/".
  if (!config.baseUrl.endsWith('/')) config = { ...config, baseUrl: config.baseUrl + '/' };
  const prices = await readJson(path.join(root, 'data/prices.json'));
  const gallery = await readJson(path.join(root, 'data/gallery.json'));
  const orderFile = path.join(root, 'data/galeria-sorrend.txt');
  if (await exists(orderFile)) {
    gallery.items = orderItems(gallery.items || [], parseOrder(await fs.readFile(orderFile, 'utf8')));
  }
  const b = config.business;

  const address = `${b.postalCode} ${b.city}, ${b.street}`;
  const maps = mapsLinks(address);
  const text = {
    BASE_URL: config.baseUrl,
    FORM_ENDPOINT: config.formEndpoint ?? '',
    PHONE: b.phone,
    PHONE_HREF: b.phoneHref,
    EMAIL: b.email,
    ADDRESS: address,
    MAPS_GOOGLE: maps.google,
    MAPS_APPLE: maps.apple,
    MAP_EMBED: `https://www.google.com/maps?q=${encodeURIComponent(address)}&output=embed`,
    FACEBOOK: b.facebook,
    INSTAGRAM: b.instagram,
    YEAR: String(new Date().getFullYear()),
  };
  const values = {};
  for (const [k, v] of Object.entries(text)) values[k] = escapeHtml(v);
  Object.assign(values, {
    PRICES: renderPrices(prices),
    GALLERY: renderGallery(gallery),
    JSON_LD: renderJsonLd(config),
    ENTRANCE: b.entrance ? `<p class="entry">${escapeHtml(b.entrance)}</p>` : '',
    ROBOTS_META: config.indexable ? '' : '<meta name="robots" content="noindex, nofollow">',
  });

  await fs.rm(out, { recursive: true, force: true });
  await fs.mkdir(out, { recursive: true });

  for (const [src, dest] of [['src/template.html', 'index.html'], ['src/privacy.html', 'adatkezeles.html']]) {
    const tpl = await fs.readFile(path.join(root, src), 'utf8');
    await fs.writeFile(path.join(out, dest), fillTemplate(tpl, values));
  }

  const robots = config.indexable
    ? `User-agent: *\nAllow: /\nSitemap: ${config.baseUrl}sitemap.xml\n`
    : 'User-agent: *\nDisallow: /\n';
  await fs.writeFile(path.join(out, 'robots.txt'), robots);
  if (config.indexable) {
    await fs.writeFile(path.join(out, 'sitemap.xml'),
      '<?xml version="1.0" encoding="UTF-8"?>\n'
      + '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
      + `  <url><loc>${escapeHtml(config.baseUrl)}</loc></url>\n`
      + '</urlset>\n');
  }

  await fs.copyFile(path.join(root, 'src/styles.css'), path.join(out, 'styles.css'));
  await copyDir(path.join(root, 'src/js'), path.join(out, 'js'));
  await copyDir(path.join(root, 'assets/fonts'), path.join(out, 'assets/fonts'));
  await copyDir(path.join(root, 'assets/img'), path.join(out, 'assets/img'));
  await copyDir(path.join(root, 'images'), path.join(out, 'images'));
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  build({ root }).then(() => console.log('Built dist/')).catch((e) => { console.error(e.message); process.exit(1); });
}
