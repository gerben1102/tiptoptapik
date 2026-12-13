const NB = ' ';

export function escapeHtml(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[c]);
}

export function formatAmount(n) {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, NB);
}

export function priceParts(amount, from) {
  return { num: formatAmount(amount), unit: from ? 'Ft-tól' : 'Ft' };
}

export function formatPrice(amount, from) {
  const { num, unit } = priceParts(amount, from);
  return `${num}${NB}${unit}`;
}

export function renderSizeSwitch(sizes) {
  const buttons = sizes.map((s, i) => {
    const [first, ...rest] = String(s).split(' ');
    const tail = rest.length ? `<span class="tw"> ${escapeHtml(rest.join(' '))}</span>` : '';
    return `<button type="button" data-size="${i}" aria-pressed="${i === 0}">${escapeHtml(first)}${tail}</button>`;
  }).join('');
  return `<div class="seg" role="group" aria-label="Kutyus mérete">${buttons}</div>`;
}

const NOTE = 'Az árak a rendszeresen karbantartott kutyusokra vonatkoznak. Elhanyagolt, csomós szőrzet esetén az alapáron felül, a többletidő függvényében 2 000 Ft/fél óra felár kerül felszámításra.';
// A second line under a group's name, from Timi's price list. The fixed group names stay as they are in the sheet.
const GROUP_DETAIL = { 'Hosszú szőrű': 'nyírással, ollózással' };

export function renderPrices(prices) {
  const { sizes, sized, lists } = prices;
  const sizedTiles = sized.map((g) => {
    const parts = g.prices.map((p) => priceParts(p.amount, p.from));
    const hi = g.group === 'Hosszú szőrű' ? ' hi' : '';
    const all = g.prices.map((p, i) =>
      `<li><span>${escapeHtml(sizes[i])}</span><b>${escapeHtml(formatPrice(p.amount, p.from))}</b></li>`).join('');
    return `<div class="tile sized${hi}" data-group="${escapeHtml(g.group)}" data-prices='${escapeHtml(JSON.stringify(parts))}'>`
      + `<p class="tl">${escapeHtml(g.group)}`
      + (GROUP_DETAIL[g.group] ? ` <span class="tl-sub">${escapeHtml(GROUP_DETAIL[g.group])}</span>` : '')
      + '</p>'
      + `<div><p class="price"><b class="price-num">${escapeHtml(parts[0].num)}</b><span class="price-unit">${escapeHtml(parts[0].unit)}</span></p>`
      + `<p class="price-size">${escapeHtml(sizes[0])}</p></div>`
      + `<ul class="all-sizes">${all}</ul></div>`;
  }).join('');
  const listTiles = lists.filter((g) => g.items.length > 0).map((g) =>
    `<div class="tile list"><p class="tl">${escapeHtml(g.group)}</p>`
    + g.items.map((it) => `<p class="pr"><span>${escapeHtml(it.name)}</span><b>${escapeHtml(formatPrice(it.amount, it.from))}</b></p>`).join('')
    + '</div>').join('');
  return `<div class="bento">${sizedTiles}${listTiles}<div class="tile note"><p>${escapeHtml(NOTE)}</p></div></div>`;
}

const PAUSE = '<svg class="i-pause" width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M7 4v12M13 4v12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';
const PLAY = '<svg class="i-play" width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M7 4.5v11l9-5.5z" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>';
const chev = (next) => `<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="${next ? 'M7 4l6 6-6 6' : 'M13 4l-6 6 6 6'}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

// The newest 60 photos are shown; older ones stay in data/gallery.json and images/gallery/.
export function renderGallery(gallery, limit = 60) {
  const items = (gallery.items || []).slice(0, limit);
  if (items.length === 0) return '';
  const figures = items.map((it) => {
    const id = escapeHtml(it.id);
    const base = `images/gallery/${id}`;
    const caption = it.caption ? escapeHtml(it.caption) : '';
    const alt = caption || 'Timi munkája';
    return '<figure><picture>'
      + `<source type="image/webp" srcset="${base}-480.webp 480w, ${base}-960.webp 960w, ${base}-1600.webp 1600w" sizes="(max-width: 720px) 80vw, 420px">`
      + `<img src="${base}-960.jpg" alt="${alt}" width="${Number(it.width)}" height="${Number(it.height)}" loading="lazy" decoding="async">`
      + '</picture>'
      + (caption ? `<figcaption>${caption}</figcaption>` : '')
      + '</figure>';
  }).join('');
  return '<section id="galeria" class="s gallery">'
    + '<div class="ghead"><h2 class="serif">Korábbi munkáim</h2><div class="gctl">'
    // Shown by JS only while the strip moves on its own; the label flips to "Galéria indítása" when paused.
    + `<button type="button" class="gplay" aria-label="Galéria megállítása">${PAUSE}${PLAY}</button>`
    + '<div class="arrows">'
    + `<button type="button" data-dir="-1" aria-label="Előző">${chev(false)}</button>`
    + `<button type="button" data-dir="1" aria-label="Következő">${chev(true)}</button>`
    + '</div></div></div>'
    + `<div class="track" tabindex="0" role="region" aria-label="Korábbi munkáim">${figures}</div></section>`;
}

export function renderJsonLd(config) {
  const b = config.business;
  const data = {
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    name: b.name,
    url: config.baseUrl,
    telephone: b.phoneHref.replace(/^tel:/, ''),
    email: b.email,
    address: {
      '@type': 'PostalAddress',
      streetAddress: b.street,
      postalCode: b.postalCode,
      addressLocality: b.city,
      addressCountry: 'HU',
    },
    sameAs: [b.facebook, b.instagram],
  };
  const json = JSON.stringify(data, null, 2).replace(/</g, '\\u003c');
  return `<script type="application/ld+json">${json}</script>`;
}
