// Galéria-adatok: tiszta függvények (nincs fájl- vagy hálózati művelet).

const MAX_CAPTION = 120;
const TIME_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

// The upload time as UTC ISO, so plain string order is time order; undefined when missing or invalid.
function utcTime(time) {
  if (typeof time !== 'string' || !TIME_RE.test(time)) return undefined;
  const ms = Date.parse(time);
  return Number.isNaN(ms) ? undefined : new Date(ms).toISOString();
}

export function makeEntry({ id, caption, date, time, width, height }) {
  let c = String(caption ?? '').replace(/\s+/g, ' ').trim();
  const chars = Array.from(c); // kódpontokat számolunk, mint az Apps Script, így az emoji nem vágódik ketté
  if (chars.length > MAX_CAPTION) {
    let cut = chars.slice(0, MAX_CAPTION);
    // Szóhatáron vágunk, kivéve ha az egész egyetlen szó, vagy a vágás pont szóhatárra esett.
    if (!/\s/.test(chars[MAX_CAPTION])) {
      const sp = cut.lastIndexOf(' ');
      if (sp > 0) cut = cut.slice(0, sp);
    }
    c = cut.join('').trimEnd().replace(/[,;:.\-–]+$/, '') + '…';
  }
  const t = utcTime(time);
  return { id, caption: c, date, ...(t ? { time: t } : {}), width, height };
}

// Newest first: by day, then by upload time (items from before times were stored have none and go
// after that day's timed ones), then by id.
const desc = (x, y) => (x < y ? 1 : x > y ? -1 : 0);

export function addToGallery(g, entries) {
  const byId = new Map((g.items || []).map((i) => [i.id, i]));
  for (const e of entries) byId.set(e.id, e);
  const items = [...byId.values()].sort(
    (a, b) => desc(a.date, b.date) || desc(a.time ?? '', b.time ?? '') || desc(a.id, b.id)
  );
  return { ...g, items };
}

// The hand-kept order in data/galeria-sorrend.txt: one id per line, "#" starts a note, blank lines
// are skipped. An id listed twice counts once, at its first place.
export function parseOrder(text) {
  const ids = new Set();
  for (const line of String(text ?? '').split('\n')) {
    const id = line.split('#')[0].trim();
    if (id) ids.add(id);
  }
  return [...ids];
}

// Photos missing from the list come first, in gallery.json order (newest first), so a new upload
// leads the strip without anyone touching the list. Then the listed ones, in list order. Listed ids
// that are not in the gallery are skipped.
export function orderItems(items, ids) {
  const byId = new Map(items.map((i) => [i.id, i]));
  const listed = new Set(ids);
  return [...items.filter((i) => !listed.has(i.id)), ...ids.filter((id) => byId.has(id)).map((id) => byId.get(id))];
}

export function variantPaths(id) {
  const d = 'images/gallery';
  return {
    webp: { 480: `${d}/${id}-480.webp`, 960: `${d}/${id}-960.webp`, 1600: `${d}/${id}-1600.webp` },
    jpg: `${d}/${id}-960.jpg`,
  };
}
