import test from 'node:test';
import assert from 'node:assert/strict';
import { makeEntry, addToGallery, variantPaths } from '../scripts/lib/gallery.mjs';

const base = { id: '2024-05-01-a', caption: 'Cica', date: '2024-05-01', width: 10, height: 10 };
const a = { ...base };
const b = { ...base, id: '2024-06-01-b', date: '2024-06-01' };

test('addToGallery is idempotent and sorted', () => {
  const g1 = addToGallery({ items: [] }, [a, b]);
  assert.deepEqual(addToGallery(g1, [a]), g1);
  assert.equal(g1.items[0].date >= g1.items[1].date, true);
  assert.equal(g1.items[0].id, b.id);
});

test('addToGallery replaces same id and sorts ties by id desc', () => {
  const c = { ...a, id: '2024-05-01-z' };
  const g = addToGallery({ items: [a] }, [c, { ...a, caption: 'Új' }]);
  assert.equal(g.items.length, 2);
  assert.equal(g.items[0].id, c.id);
  assert.equal(g.items[1].caption, 'Új');
});

test('addToGallery: the same day, the later upload time comes first; items without one go after', () => {
  const old = { ...a, id: '2024-05-01-zzz' }; // no time: added before times were recorded
  const early = { ...a, id: '2024-05-01-y', time: '2024-05-01T08:00:00.000Z' };
  const late = { ...a, id: '2024-05-01-b', time: '2024-05-01T09:30:00.000Z' };
  const g = addToGallery({ items: [old] }, [early, late]);
  assert.deepEqual(g.items.map((i) => i.id), [late.id, early.id, old.id]);
  const next = addToGallery(g, [{ ...b }]);
  assert.equal(next.items[0].id, b.id, 'a later day still comes first');
});

test('makeEntry keeps a valid time as UTC ISO and drops a missing or bad one', () => {
  assert.equal(makeEntry({ ...base, time: '2024-05-01T10:30:00+02:00' }).time, '2024-05-01T08:30:00.000Z');
  assert.equal('time' in makeEntry(base), false);
  for (const time of ['tegnap', '2024-13-01T00:00:00Z', 42, '']) {
    assert.equal('time' in makeEntry({ ...base, time }), false, String(time));
  }
});

test('addToGallery does not mutate its input', () => {
  const g = { items: [a] };
  addToGallery(g, [b]);
  assert.equal(g.items.length, 1);
});

test('makeEntry trims long caption at word boundary', () => {
  const e = makeEntry({ ...base, caption: 'szó '.repeat(50) });
  assert.ok(e.caption.length <= 121);
  assert.ok(e.caption.endsWith('…'));
  assert.ok(!e.caption.includes(' …'));
});

test('makeEntry counts code points, so an emoji is never split', () => {
  const caption = '🐶'.repeat(119) + ' vége';
  const e = makeEntry({ ...base, caption });
  assert.equal(Array.from(e.caption).length, 120);
  assert.ok(e.caption.endsWith('…'));
  assert.ok(!/[\ud800-\udbff](?![\udc00-\udfff])/.test(e.caption), 'no lone surrogate');
  const exact = '🐶'.repeat(120);
  assert.equal(makeEntry({ ...base, caption: exact }).caption, exact, '120 code points fit');
  const one = '🐶'.repeat(130);
  const cutOne = makeEntry({ ...base, caption: one }).caption;
  assert.equal(cutOne, '🐶'.repeat(120) + '…', 'a single long word is cut mid-word, but never mid-emoji');
});

test('makeEntry trims whitespace and keeps short captions', () => {
  assert.equal(makeEntry({ ...base, caption: '  Szia  ' }).caption, 'Szia');
  assert.equal(makeEntry({ ...base, caption: '' }).caption, '');
});

test('variantPaths', () => {
  const p = variantPaths('x');
  assert.equal(p.webp[480], 'images/gallery/x-480.webp');
  assert.equal(p.webp[1600], 'images/gallery/x-1600.webp');
  assert.equal(p.jpg, 'images/gallery/x-960.jpg');
});
