// Galéria-adatok: tiszta függvények (nincs fájl- vagy hálózati művelet).

const MAX_CAPTION = 120;

export function makeEntry({ id, caption, date, width, height }) {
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
  return { id, caption: c, date, width, height };
}

export function addToGallery(g, entries) {
  const byId = new Map((g.items || []).map((i) => [i.id, i]));
  for (const e of entries) byId.set(e.id, e);
  const items = [...byId.values()].sort((a, b) =>
    a.date !== b.date ? (a.date < b.date ? 1 : -1) : a.id < b.id ? 1 : a.id > b.id ? -1 : 0
  );
  return { ...g, items };
}

export function variantPaths(id) {
  const d = 'images/gallery';
  return {
    webp: { 480: `${d}/${id}-480.webp`, 960: `${d}/${id}-960.webp`, 1600: `${d}/${id}-1600.webp` },
    jpg: `${d}/${id}-960.jpg`,
  };
}
