import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  normalizeText, isGallerySubject, extractCaption, selectGalleryAttachments, parseAmount,
  parsePriceRows, pricesToJson, validateContact, buildContactEmail, makeUploadId, galleryReply,
  shouldRemindToken, fnv1a32,
} = require('../apps-script/Core.js');

const pricesJson = readFileSync(new URL('../data/prices.json', import.meta.url), 'utf8');
const seedRows = [
  ['Rövid szőrű', 'Kis testű', 7000, false],
  ['Rövid szőrű', 'Közepes testű', 8000, false],
  ['Rövid szőrű', 'Nagy testű', 9000, false],
  ['Hosszú szőrű', 'Kis testű', 9000, true],
  ['Hosszú szőrű', 'Közepes testű', 10000, true],
  ['Hosszú szőrű', 'Nagy testű', 12000, true],
  ['Trimmelés', 'Kis testű', 10000, true],
  ['Trimmelés', 'Közepes testű', 14000, true],
  ['Trimmelés', 'Nagy testű', 18000, true],
  ['Cica', 'Fürdés nélkül, nyírással', 7000, false],
  ['Cica', 'Fürdéssel, nyírással', 9500, false],
  ['Egyéb', 'Karomvágás', 1000, false],
  ['Egyéb', 'Fülszőrszedés és tisztítás', 2000, false],
  ['Egyéb', 'Egészségügyi nyírás', 3000, false],
  ['Egyéb', 'Bűzmirigy kinyomása', 1500, false],
];
const copyRows = () => seedRows.map((r) => [...r]);
const valid = { name: 'Kata', contact: 'kata@example.com', dog: 'Bodza, máltai', message: 'Időpontot kérnék.', website: '' };

test('normalizeText', () => assert.equal(normalizeText('  Galéria Űrlap '), 'galeria urlap'));

test('gallery subjects', () => {
  for (const s of ['Galéria', 'galeria', 'GALÉRIA', 'Re: Galéria', 'Fwd: új képek – galéria']) assert.ok(isGallerySubject(s));
  assert.ok(!isGallerySubject('Időpont'));
  for (const s of ['Képek a galériába', 'galériában', 'Galériát küldök', 'galeriarol', 'Kérdés a galériáról']) assert.ok(!isGallerySubject(s), s);
  assert.ok(!isGallerySubject(undefined));
});

test('extractCaption drops Gmail image placeholders', () => {
  assert.equal(extractCaption('[image: IMG_1234.jpeg]\nBodri frizurája\n[Image: x.jpg]\n\n[kép: másik.png]'), 'Bodri frizurája');
  assert.equal(extractCaption('[image: IMG_1.jpeg]\n\n[image: IMG_2.jpeg]'), '');
  assert.equal(extractCaption('Szép [image: ez] marad'), 'Szép [image: ez] marad');
});

test('extractCaption strips signatures and quotes', () => {
  assert.equal(extractCaption('Bodza, máltai selyemkutya\n\niPhone-ról küldve'), 'Bodza, máltai selyemkutya');
  assert.equal(extractCaption('Morzsi\n\nSent from my iPhone'), 'Morzsi');
  assert.equal(extractCaption('Pötyi\n\n2026. dec. 5. 10:00 Timi írta:\n> régi'), 'Pötyi');
  assert.equal(extractCaption('\n\n'), '');
  assert.equal(extractCaption('Bundi\n--\nTip-Top Tapik'), 'Bundi');
});

test('extractCaption: more separators, signatures, whitespace', () => {
  assert.equal(extractCaption('Foltos\n\n---------- Forwarded message ---------\nFrom: x'), 'Foltos');
  assert.equal(extractCaption('Foltos\n---------- Továbbított üzenet ---------\nFeladó: x'), 'Foltos');
  assert.equal(extractCaption('Rex\n\nOn Fri, Dec 5, 2026 at 10:00 AM Timi <t@example.com> wrote:\n> old'), 'Rex');
  assert.equal(extractCaption('Rex\n\nOn Fri, Dec 5, 2026 at 10:00 AM Timi <t@example.com>\nwrote:\n> old'), 'Rex');
  assert.equal(extractCaption('> régi levél\nMorzsi'), '');
  assert.equal(extractCaption('Pamacs\nSent from my Samsung Galaxy smartphone.'), 'Pamacs');
  assert.equal(extractCaption('Pamacs\nSamsung Galaxy készülékről küldve'), 'Pamacs');
  assert.equal(extractCaption('Pamacs\nGet Outlook for Android'), 'Pamacs');
  assert.equal(extractCaption('Pamacs\nOutlook for iOS-ról letöltve'), 'Pamacs');
  assert.equal(extractCaption('Pamacs\nSent from my iPad'), 'Pamacs');
  assert.equal(extractCaption('Sent from my iPhone'), '');
  assert.equal(extractCaption('  Bodza \r\n   máltai\tselyem  \r\n\r\nmásik bekezdés'), 'Bodza máltai selyem');
  assert.equal(extractCaption(undefined), '');
});

test('extractCaption: markers directly after the caption line (no blank line)', () => {
  const cases = [
    'Pötyi\n2026. dec. 5. 10:00 Timi írta:\n> régi',
    'Foltos\n---------- Forwarded message ---------\nFrom: x',
    'Foltos\n---------- Továbbított üzenet ---------\nFeladó: x',
    'Foltos\nOn Fri, Dec 5, 2026 at 10:00 AM Timi <t@example.com> wrote:\n> old',
    'Foltos\nBegin forwarded message:\n\nFrom: x',
    'Foltos\n-----Original Message-----\nFrom: x',
    'Foltos\n-----Eredeti üzenet-----\nFeladó: x',
    'Foltos\nFrom: Timi <t@example.com>\nSent: today',
    'Foltos\nFeladó: Timi\nTárgy: Galéria',
    'Foltos\n> idézet',
    'Foltos\niPhone-ról küldve',
  ];
  for (const c of cases) assert.equal(extractCaption(c), c.startsWith('Pötyi') ? 'Pötyi' : 'Foltos', c);
  assert.equal(extractCaption('From: Timi <t@example.com>\nFoltos'), '');
  assert.equal(extractCaption('Begin forwarded message:\nFoltos'), '');
});

test('extractCaption caps at 120 characters on a word boundary', () => {
  const long = Array.from({ length: 40 }, (_, i) => `szó${i}`).join(' ');
  const c = extractCaption(long);
  assert.ok(c.length <= 120);
  assert.ok(c.endsWith('…'));
  assert.ok(long.startsWith(c.slice(0, -1)));
  assert.match(c.slice(0, -1), /szó\d+$/);
  assert.equal(extractCaption('a'.repeat(200)), 'a'.repeat(119) + '…');
  assert.equal(extractCaption('b'.repeat(120)), 'b'.repeat(120));
});

test('selectGalleryAttachments ignores tiny inline images and reports non-images', () => {
  const r = selectGalleryAttachments([
    { name: 'a.jpg', contentType: 'image/jpeg', size: 2e6 },
    { name: 'logo.png', contentType: 'image/png', size: 4000 },
    { name: 'arak.pdf', contentType: 'application/pdf', size: 1e5 },
    { name: 'IMG_1.HEIC', contentType: 'application/octet-stream', size: 3e6 },
  ]);
  assert.deepEqual(r.accepted.map((a) => a.name), ['a.jpg', 'IMG_1.HEIC']);
  assert.deepEqual(r.rejected, [{ name: 'arak.pdf', reason: 'not-image' }]);
});

test('selectGalleryAttachments: size limits and type check first', () => {
  const r = selectGalleryAttachments([
    { name: 'big.jpg', contentType: 'image/jpeg', size: 40 * 1024 * 1024 + 1 },
    { name: 'edge.jpg', contentType: 'image/jpeg', size: 40 * 1024 * 1024 },
    { name: 'tiny-edge.webp', contentType: 'image/webp', size: 15000 },
    { name: 'tiny.png', contentType: 'image/png', size: 14999 },
    { name: 'tiny.pdf', contentType: 'application/pdf', size: 100 },
    { name: 'huge.pdf', contentType: 'application/pdf', size: 50 * 1024 * 1024 },
    { name: 'anim.gif', contentType: 'image/gif', size: 1e6 },
    { name: 'x.heif', contentType: 'image/heif', size: 1e6 },
    { name: 'noext', contentType: 'application/octet-stream', size: 1e6 },
  ]);
  assert.deepEqual(r.accepted.map((a) => a.name), ['edge.jpg', 'tiny-edge.webp', 'x.heif']);
  assert.deepEqual(r.rejected, [
    { name: 'big.jpg', reason: 'too-large' },
    { name: 'tiny.pdf', reason: 'not-image' },
    { name: 'huge.pdf', reason: 'not-image' },
    { name: 'anim.gif', reason: 'not-image' },
    { name: 'noext', reason: 'not-image' },
  ]);
});

test('parseAmount accepts common Hungarian spellings', () => {
  assert.deepEqual(parseAmount('7 000 Ft'), { amount: 7000, from: false });
  assert.deepEqual(parseAmount('7.000'), { amount: 7000, from: false });
  assert.deepEqual(parseAmount('10000-tól'), { amount: 10000, from: true });
  assert.deepEqual(parseAmount(6000), { amount: 6000, from: false });
  assert.equal(parseAmount('hétezer'), null);
  assert.equal(parseAmount(''), null);
});

test('parseAmount: separators, suffixes and rejects', () => {
  assert.deepEqual(parseAmount('7 000 Ft'), { amount: 7000, from: false });
  assert.deepEqual(parseAmount('7 000'), { amount: 7000, from: false });
  assert.deepEqual(parseAmount('10 000 Ft-tól'), { amount: 10000, from: true });
  assert.deepEqual(parseAmount(' 1500 '), { amount: 1500, from: false });
  assert.deepEqual(parseAmount('12.000 Ft'), { amount: 12000, from: false });
  for (const bad of [null, undefined, 0, -5, 7.5, '7.5', '0', 'Ft', NaN, '1.2.3', '7x000', {}]) assert.equal(parseAmount(bad), null, String(bad));
});

test('parsePriceRows: seed rows → equals data/prices.json', () => {
  const r = parsePriceRows(seedRows);
  assert.ok(r.ok);
  assert.equal(pricesToJson(r.prices), pricesJson);
});

test('parsePriceRows: tolerant of typed spellings, case, blank rows and checkbox strings', () => {
  const rows = copyRows();
  rows[0][2] = '6 000 Ft';
  rows[5][2] = '10000';
  rows[5][3] = 'igen';
  rows[6][2] = '9.000';
  rows[6][3] = 'X';
  rows[7][3] = 'TRUE';
  rows[7][2] = '12000-tól';
  rows[8][0] = '  trimmeles ';
  rows[8][1] = 'NAGY TESTU';
  rows.splice(3, 0, ['', '', '', false], [null, undefined, '', '']);
  const r = parsePriceRows(rows);
  assert.ok(r.ok, JSON.stringify(r.errors));
  assert.equal(r.prices.sized[0].prices[0].amount, 6000);
  assert.equal(r.prices.sized[1].prices[2].from, true);
  assert.equal(r.prices.sized[2].prices[0].from, true);
  assert.equal(r.prices.sized[2].prices[1].from, true);
  assert.equal(r.prices.sized[2].group, 'Trimmelés');
  assert.equal(r.prices.sized[2].prices[2].amount, 18000);
});

test('parsePriceRows: errors name the row in Hungarian', () => {
  const rows = copyRows();
  rows[2][2] = 'hétezer';
  const r = parsePriceRows(rows);
  assert.equal(r.ok, false);
  assert.match(r.errors[0], /^4\. sor: /);
  assert.match(r.errors[0], /hétezer/);
});

test('parsePriceRows: empty price, unknown group, unknown size, blank item', () => {
  const rows = copyRows();
  rows[0][2] = '';
  rows[1][0] = 'Kölyök';
  rows[3][1] = 'Óriás';
  rows[10][1] = '';
  const r = parsePriceRows(rows);
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((e) => /^2\. sor: /.test(e)));
  assert.ok(r.errors.some((e) => /^3\. sor: .*Kölyök/.test(e)));
  assert.ok(r.errors.some((e) => /^5\. sor: .*Óriás/.test(e)));
  assert.ok(r.errors.some((e) => /^12\. sor: /.test(e)));
});

test('parsePriceRows: missing fixed row is an error', () => {
  const rows = copyRows().filter((r) => !(r[0] === 'Trimmelés' && r[1] === 'Nagy testű'));
  const r = parsePriceRows(rows);
  assert.equal(r.ok, false);
  assert.equal(r.errors.length, 1);
  assert.match(r.errors[0], /Trimmelés \/ Nagy testű/);
});

test('parsePriceRows: duplicated fixed row is an error naming both rows', () => {
  const rows = copyRows();
  rows.push(['Rövid szőrű', 'Kis testű', 6500, false]);
  const r = parsePriceRows(rows);
  assert.equal(r.ok, false);
  assert.equal(r.errors.length, 1);
  assert.match(r.errors[0], /Rövid szőrű \/ Kis testű/);
  assert.match(r.errors[0], /2\./);
  assert.match(r.errors[0], /17\./);
});

test('parsePriceRows: list groups editable', () => {
  const rows = copyRows();
  rows.push(['Egyéb', 'Fogmosás', 1500, false]);
  const r = parsePriceRows(rows);
  assert.ok(r.ok);
  const egyeb = r.prices.lists[1];
  assert.equal(egyeb.group, 'Egyéb');
  assert.deepEqual(egyeb.items[egyeb.items.length - 1], { name: 'Fogmosás', amount: 1500, from: false });
  assert.equal(egyeb.items.length, 5);
  assert.equal(r.prices.lists[0].items.length, 2);
});

test('parsePriceRows: list groups keep fixed order, may be emptied, names kept as typed', () => {
  const rows = copyRows().filter((r) => r[0] !== 'Cica');
  rows.unshift(['egyéb', '  Új tétel ', '2 500 Ft', false]);
  const r = parsePriceRows(rows);
  assert.ok(r.ok);
  assert.deepEqual(r.prices.lists.map((l) => l.group), ['Cica', 'Egyéb']);
  assert.deepEqual(r.prices.lists[0].items, []);
  assert.deepEqual(r.prices.lists[1].items[0], { name: 'Új tétel', amount: 2500, from: false });
});

test('parsePriceRows: non-array input is an error, not a crash', () => {
  assert.equal(parsePriceRows(undefined).ok, false);
});

test('validateContact', () => {
  const r = validateContact(valid);
  assert.equal(r.ok, true);
  assert.deepEqual(r.clean, { name: 'Kata', contact: 'kata@example.com', dog: 'Bodza, máltai', message: 'Időpontot kérnék.' });
  const bad = validateContact({ name: ' ', contact: '', message: '' });
  assert.equal(bad.ok, false);
  assert.deepEqual(Object.keys(bad.errors).sort(), ['contact', 'message', 'name']);
  assert.equal(bad.errors.name, 'Add meg a neved.');
  assert.equal(validateContact({ ...valid, dog: '' }).ok, true);
  assert.equal(validateContact({ ...valid, contact: 'nem ellenőrzött formátum' }).ok, true);
  assert.equal(validateContact({ ...valid, name: 'a'.repeat(100) }).ok, true);
  assert.equal(validateContact({ ...valid, name: 'a'.repeat(101) }).ok, false);
  assert.equal(validateContact({ ...valid, contact: 'a'.repeat(151) }).ok, false);
  assert.equal(validateContact({ ...valid, dog: 'a'.repeat(151) }).ok, false);
  assert.equal(validateContact({ ...valid, message: 'a'.repeat(3000) }).ok, true);
  assert.equal(validateContact({ ...valid, message: 'a'.repeat(3001) }).ok, false);
  assert.equal(validateContact(null).ok, false);
});

test('validateContact honeypot', () => {
  const r = validateContact({ ...valid, website: 'x' });
  assert.deepEqual(r.spam, true);
  assert.equal(r.ok, false);
});

test('buildContactEmail keeps text plain and sets replyTo for emails only', () => {
  const m = buildContactEmail({ ...valid, message: '<script>x</script>' });
  assert.ok(m.body.includes('<script>x</script>'));
  assert.equal(buildContactEmail({ ...valid, contact: '06301234567' }).replyTo, null);
  assert.equal(m.replyTo, 'kata@example.com');
});

test('buildContactEmail: subject and body layout', () => {
  const m = buildContactEmail({ name: 'Kata & "Co"', contact: '06301234567', dog: 'Bodza', message: 'Szia\nJó napot' });
  assert.equal(m.subject, 'Új üzenet a weboldalról – Kata & "Co"');
  assert.equal(m.body, 'Név: Kata & "Co"\nE-mail vagy telefonszám: 06301234567\nKutyus fajtája és mérete: Bodza\n\nSzia\nJó napot');
  assert.equal(buildContactEmail({ ...valid, contact: 'a b@example.com' }).replyTo, null);
});

test('makeUploadId deterministic and pipeline-safe', () => {
  assert.equal(makeUploadId('2026-12-05', 'm1', 0), makeUploadId('2026-12-05', 'm1', 0));
  assert.notEqual(makeUploadId('2026-12-05', 'm1', 0), makeUploadId('2026-12-05', 'm1', 1));
  assert.notEqual(makeUploadId('2026-12-05', 'm1', 0), makeUploadId('2026-12-05', 'm2', 0));
  for (const id of [makeUploadId('2026-12-05', 'm1', 0), makeUploadId('2026-01-02', '18f3a9c2b7d@mail.example', 7), makeUploadId('2026-01-02', 'Ő', 0)]) {
    assert.match(id, /^\d{4}-\d{2}-\d{2}-[a-z0-9]{1,24}$/);
    assert.match(id, /^\d{4}-\d{2}-\d{2}-[0-9a-f]{6}$/);
  }
});

test('galleryReply published', () => {
  const r = galleryReply('published', { count: 2, rejected: [{ name: 'arak.pdf', reason: 'not-image' }, { name: 'nagy.jpg', reason: 'too-large' }] });
  assert.equal(r.subject, 'Kint van az oldalon');
  assert.match(r.body, /2/);
  assert.match(r.body, /arak\.pdf.*nem kép, küldd újra JPG-ként/);
  assert.match(r.body, /nagy\.jpg.*kisebb/);
  assert.ok(!/<[a-z]/i.test(r.body));
  assert.match(galleryReply('published', { count: 1 }).body, /1/);
});

test('galleryReply failed', () => {
  const none = galleryReply('failed', { reason: 'nincs kép', rejected: [] });
  assert.notEqual(none.subject, 'Kint van az oldalon');
  assert.match(none.body, /nem találtam .*kép|fotó/i);
  const rej = galleryReply('failed', { reason: 'nincs kép', rejected: [{ name: 'arak.pdf', reason: 'not-image' }] });
  assert.match(rej.body, /arak\.pdf.*JPG/);
  const other = galleryReply('failed', { reason: 'timeout', rejected: [] });
  assert.match(other.body, /szóltam a fejlesztőnek/);
  assert.match(galleryReply('failed', {}).body, /szóltam a fejlesztőnek/);
});

test('shouldRemindToken', () => {
  assert.ok(shouldRemindToken('2027-01-10', '2026-12-28'));
  assert.ok(!shouldRemindToken('2027-03-01', '2026-12-28'));
  assert.ok(shouldRemindToken('2027-01-11', '2026-12-28'));
  assert.ok(!shouldRemindToken('2027-01-12', '2026-12-28'));
  assert.ok(shouldRemindToken('2026-12-01', '2026-12-28'));
});

test('fnv1a32 matches the published FNV-1a test vectors', () => {
  assert.equal(fnv1a32(''), 0x811c9dc5);
  assert.equal(fnv1a32('a'), 0xe40c292c);
  assert.equal(fnv1a32('foobar'), 0xbf9cf968);
});
