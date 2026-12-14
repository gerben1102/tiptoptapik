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

const NOTE = `Az árak a rendszeresen karbantartott kutyusokra vonatkoznak. Elhanyagolt, csomós szőrzet esetén az alapáron felül, a többletidő függvényében 2${NB}000${NB}Ft/fél óra felár kerül felszámításra.`;
// Names as on Timi's price poster. The group names in data/prices.json (and in the sheet) stay as they are.
const LABEL = { 'Rövid szőrű': 'Rövid szőrűek', 'Hosszú szőrű': 'Hosszú szőrűek', Cica: 'Cica kozmetika' };
const DETAIL = { 'Hosszú szőrű': '(nyírással/ollózással)' };
// Example breeds under each size, so a visitor can see which price is theirs.
// Keyed by the group and size names in data/prices.json; a group or size not listed here shows no examples.
const BREEDS = {
  'Rövid szőrű': { 'Kis testű': 'csivava, mopsz', 'Közepes testű': 'beagle, basset hound', 'Nagy testű': 'boxer, labrador' },
  'Hosszú szőrű': { 'Kis testű': 'shih-tzu, yorkshire terrier, bolognese', 'Közepes testű': 'cocker spániel, tibeti terrier', 'Nagy testű': 'golden retriever, berni pásztor' },
  Trimmelés: { 'Kis testű': 'törpe schnauzer, westie', 'Közepes testű': 'foxterrier, közép schnauzer', 'Nagy testű': 'airedale terrier, óriás schnauzer' },
};
// This list group is a compact list of small services; every other group is a card of price columns.
const EXTRAS = 'Egyéb';
const PAW = '<svg class="paw" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">'
  + '<ellipse cx="5.4" cy="10.4" rx="2.2" ry="2.7"/><ellipse cx="9.4" cy="5.9" rx="2.2" ry="2.8"/>'
  + '<ellipse cx="14.6" cy="5.9" rx="2.2" ry="2.8"/><ellipse cx="18.6" cy="10.4" rx="2.2" ry="2.7"/>'
  + '<path d="M12 11.4c-2.7 0-6 3.8-6 6.5 0 1.8 1.4 2.6 3 2.6 1.2 0 1.9-.6 3-.6s1.8.6 3 .6c1.6 0 3-.8 3-2.6 0-2.7-3.3-6.5-6-6.5z"/></svg>';

// "Kis testű" -> "Kis", with " testű" shown from tablet width up.
function sizeLabel(size) {
  const [first, ...rest] = String(size).split(' ');
  return escapeHtml(first) + (rest.length ? `<span class="tw"> ${escapeHtml(rest.join(' '))}</span>` : '');
}

// cols: [{ label (HTML), amount, from, breeds (optional text) }]
function priceCard(group, cols) {
  const name = escapeHtml(LABEL[group] ?? group)
    + (DETAIL[group] ? ` <span class="pdetail">${escapeHtml(DETAIL[group])}</span>` : '');
  const items = cols.map(({ label, amount, from, breeds }) => {
    const { num, unit } = priceParts(amount, from);
    return `<li><span class="psize">${label}</span>`
      + (breeds ? `<span class="pbreed">pl. ${escapeHtml(breeds)}</span>` : '')
      + `<span class="pamt"><b class="pnum">${escapeHtml(num)}</b> <span class="punit">${escapeHtml(unit)}</span></span></li>`;
  }).join('');
  return `<div class="pcard" data-group="${escapeHtml(group)}"><h3 class="pcap">${PAW}<span>${name}</span></h3>`
    + `<ul class="pcols">${items}</ul></div>`;
}

function extrasList(group, items) {
  const rows = items.map((it) => `<li>${PAW}<span class="pname">${escapeHtml(it.name)}</span>`
    + `<span class="pdots" aria-hidden="true"></span><b>${escapeHtml(formatPrice(it.amount, it.from))}</b></li>`).join('');
  return `<div class="pextra" data-group="${escapeHtml(group)}"><h3 class="vh">${escapeHtml(group)} szolgáltatások</h3><ul>${rows}</ul></div>`;
}

// One card per coat type with every size side by side, then the cat card, the extras and the note.
export function renderPrices({ sizes, sized, lists }) {
  const listed = lists.filter((g) => g.items.length > 0);
  const parts = [
    ...sized.map((g) => priceCard(g.group, g.prices.map((p, i) => ({
      ...p, label: sizeLabel(sizes[i]), breeds: BREEDS[g.group]?.[sizes[i]],
    })))),
    ...listed.filter((g) => g.group !== EXTRAS)
      .map((g) => priceCard(g.group, g.items.map((it) => ({ ...it, label: escapeHtml(it.name) })))),
    ...listed.filter((g) => g.group === EXTRAS).map((g) => extrasList(g.group, g.items)),
  ];
  return `<div class="plist">${parts.join('')}<div class="pnote">${PAW}<p>${escapeHtml(NOTE)}</p></div></div>`;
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
