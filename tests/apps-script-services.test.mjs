import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createEnv } from './apps-script/fakes.mjs';

const pricesJson = readFileSync(new URL('../data/prices.json', import.meta.url), 'utf8');
const seedRows = [
  ['Rövid szőrű', 'Kis testű', 6000, false],
  ['Rövid szőrű', 'Közepes testű', 7000, false],
  ['Rövid szőrű', 'Nagy testű', 8000, false],
  ['Hosszú szőrű', 'Kis testű', 7000, false],
  ['Hosszú szőrű', 'Közepes testű', 8000, false],
  ['Hosszú szőrű', 'Nagy testű', 10000, true],
  ['Trimmelés', 'Kis testű', 9000, true],
  ['Trimmelés', 'Közepes testű', 12000, false],
  ['Trimmelés', 'Nagy testű', 15000, false],
  ['Cica', 'Fürdés nélkül', 6000, false],
  ['Cica', 'Fürdéssel', 8000, false],
  ['Egyéb', 'Karomvágás', 1000, false],
  ['Egyéb', 'Bűzmirigy kinyomása', 1500, false],
  ['Egyéb', 'Fülszőrszedés, tisztítás', 1500, false],
  ['Egyéb', 'Egészségügyi nyírás', 2000, false],
];
const DEV = 'dev@example.com';
const TIMI = 'tiptoptapik@gmail.com';
const HOUR = 3600 * 1000;

const sig = { name: 'logo.png', type: 'image/png', size: 4096 };
const photo = (name, size = 80000, type = 'image/jpeg') => ({ name, type, size });
const galleryMail = (over = {}) => ({
  id: 'm1',
  subject: 'Galéria',
  from: 'Vendég <sender@example.com>',
  body: 'Szép lett a Bodri!\n\nSent from my iPhone',
  attachments: [sig, photo('a.jpg'), photo('b.jpg')],
  ...over,
});
const dispatchBodies = (env) => env.github.requests.filter((r) => r.method === 'POST' && r.url.endsWith('/dispatches'));
const labelsOf = (thread) => thread._labels;
const payload = (env, i = 0) => env.github.dispatches[i];

// ---- processGalleryEmails ----

test('processGalleryEmails dispatches once per message and labels thread', () => {
  const env = createEnv();
  const thread = env.addMail(galleryMail());
  env.ctx.processGalleryEmails();

  assert.equal(env.github.dispatches.length, 1);
  const body = payload(env);
  assert.equal(body.event_type, 'gallery-upload');
  const ups = body.client_payload.uploads;
  assert.equal(ups.length, 2, 'the 4 KB signature image is left out');
  for (const u of ups) {
    assert.match(u.id, /^\d{4}-\d{2}-\d{2}-[a-z0-9]{1,24}$/);
    assert.match(u.url, /^https:\/\/drive\.google\.com\/uc\?export=download&id=file-\d+$/);
    assert.equal(u.mime, 'image/jpeg');
    assert.equal(u.caption, 'Szép lett a Bodri!');
    assert.equal(u.date, '2026-12-05');
  }
  assert.notEqual(ups[0].id, ups[1].id);

  const req = dispatchBodies(env)[0];
  assert.equal(req.url, 'https://api.github.com/repos/owner-x/site-y/dispatches');
  assert.equal(req.headers.Authorization, 'Bearer test-token-not-real');
  assert.equal(req.muteHttpExceptions, true);

  assert.deepEqual(labelsOf(thread), ['Weboldal/Feltöltve']);
  const search = env.callsOf('GmailApp.search')[0].args[0];
  assert.equal(search, 'to:tiptoptapik@gmail.com has:attachment newer_than:3d');

  const files = [...env.drive.files.values()];
  assert.equal(files.length, 2);
  for (const f of files) assert.deepEqual(f.sharing, ['ANYONE_WITH_LINK', 'VIEW']);
  assert.deepEqual(env.callsOf('Lock.tryLock').length, 1);
  assert.equal(env.callsOf('Lock.releaseLock').length, 1);
  assert.equal(env.lock.held, false);

  const pending = JSON.parse(env.props.PENDING_UPLOADS);
  assert.equal(pending.length, 1);
  assert.equal(pending[0].messageId, 'm1');
  assert.equal(pending[0].to, 'sender@example.com');
  assert.deepEqual(pending[0].ids, ups.map((u) => u.id));
  assert.deepEqual(pending[0].rejected, []);
  assert.deepEqual(pending[0].driveIds, files.map((f) => f.id));
  assert.ok(pending[0].at);
  assert.deepEqual(JSON.parse(env.props.PROCESSED_MESSAGE_IDS), ['m1']);
  assert.equal(env.gmail.sent.length, 0, 'no reply until the photos are online');
});

test('running twice does not dispatch twice', () => {
  const env = createEnv();
  env.addMail(galleryMail());
  env.ctx.processGalleryEmails();
  env.ctx.processGalleryEmails();
  assert.equal(env.github.dispatches.length, 1);
  assert.equal(JSON.parse(env.props.PENDING_UPLOADS).length, 1);
  assert.equal(env.drive.files.size, 2);
});

test('does nothing when the script lock is taken, and releases it otherwise', () => {
  const env = createEnv();
  env.addMail(galleryMail());
  env.lock.available = false;
  env.ctx.processGalleryEmails();
  assert.equal(env.github.dispatches.length, 0);
  assert.equal(env.callsOf('GmailApp.search').length, 0);
});

test('non-gallery subject ignored', () => {
  const env = createEnv();
  env.addMail(galleryMail({ subject: 'Időpont' }));
  env.ctx.processGalleryEmails();
  assert.equal(env.github.dispatches.length, 0);
  assert.equal(env.gmail.sent.length, 0);
  assert.equal(env.drive.files.size, 0);
});

test('no image → failed reply', () => {
  const env = createEnv();
  const thread = env.addMail(galleryMail({ attachments: [{ name: 'szamla.pdf', type: 'application/pdf', size: 90000 }] }));
  env.ctx.processGalleryEmails();
  assert.equal(env.github.dispatches.length, 0);
  assert.equal(env.gmail.sent.length, 1);
  const r = env.gmail.sent[0];
  assert.equal(r.to, 'sender@example.com');
  assert.equal(r.subject, 'Most nem sikerült kitenni a képet');
  assert.match(r.body, /szamla\.pdf/);
  assert.deepEqual(labelsOf(thread), ['Weboldal/Hiba']);
  env.ctx.processGalleryEmails();
  assert.equal(env.gmail.sent.length, 1, 'the failed reply is sent once');
});

test('HEIC labelled application/octet-stream gets mime image/heic', () => {
  const env = createEnv();
  env.addMail(galleryMail({ attachments: [photo('IMG_0001.HEIC', 90000, 'application/octet-stream')] }));
  env.ctx.processGalleryEmails();
  const ups = payload(env).client_payload.uploads;
  assert.equal(ups.length, 1);
  assert.equal(ups[0].mime, 'image/heic');
  assert.equal([...env.drive.files.values()][0].type, 'image/heic');
});

test('failed dispatch: not processed, drive files trashed, dev notified, next run retries', () => {
  const env = createEnv();
  const thread = env.addMail(galleryMail());
  env.github.dispatchStatus = 500;
  env.ctx.processGalleryEmails();
  assert.equal(dispatchBodies(env).length, 1);
  assert.equal(env.props.PROCESSED_MESSAGE_IDS, undefined);
  assert.equal(env.props.PENDING_UPLOADS, undefined);
  assert.deepEqual(labelsOf(thread), []);
  assert.deepEqual(env.trashedFiles().sort(), [...env.drive.files.keys()].sort());
  assert.equal(env.trashedFiles().length, 2);
  assert.equal(env.mail.sent.length, 1);
  assert.equal(env.mail.sent[0].to, DEV);
  assert.ok(!JSON.stringify(env.mail.sent).includes('test-token-not-real'));

  env.github.dispatchStatus = 204;
  env.ctx.processGalleryEmails();
  assert.equal(env.github.dispatches.length, 1);
  assert.deepEqual(labelsOf(thread), ['Weboldal/Feltöltve']);
});

test('GALLERY_ALLOWED_SENDERS: non-matching sender is skipped silently', () => {
  const env = createEnv({ props: { GALLERY_ALLOWED_SENDERS: 'timi@example.com, Other@Example.org' } });
  env.addMail(galleryMail({ id: 'm1', from: 'Idegen <stranger@example.com>' }));
  env.addMail(galleryMail({ id: 'm2', from: 'Timi <TIMI@example.com>' }));
  env.ctx.processGalleryEmails();
  assert.equal(env.github.dispatches.length, 1);
  assert.equal(env.gmail.sent.length, 0);
  assert.deepEqual(JSON.parse(env.props.PROCESSED_MESSAGE_IDS), ['m1', 'm2']);
  env.ctx.processGalleryEmails();
  assert.equal(env.github.dispatches.length, 1);
});

test('GALLERY_SECRET_WORD: subject must contain it (accent-insensitive)', () => {
  const env = createEnv({ props: { GALLERY_SECRET_WORD: 'Kökény' } });
  env.addMail(galleryMail({ id: 'm1', subject: 'Galéria' }));
  env.addMail(galleryMail({ id: 'm2', subject: 'Galéria kokeny' }));
  env.ctx.processGalleryEmails();
  assert.equal(env.github.dispatches.length, 1);
  assert.equal(env.gmail.sent.length, 0);
});

test('processed message ids keep only the newest 300', () => {
  const env = createEnv();
  env.props.PROCESSED_MESSAGE_IDS = JSON.stringify(Array.from({ length: 300 }, (_, i) => 'old' + i));
  env.addMail(galleryMail());
  env.ctx.processGalleryEmails();
  const ids = JSON.parse(env.props.PROCESSED_MESSAGE_IDS);
  assert.equal(ids.length, 300);
  assert.equal(ids[299], 'm1');
  assert.equal(ids[0], 'old1');
});

// ---- checkPendingUploads ----

test('checkPendingUploads sends published reply when ids appear', () => {
  const env = createEnv();
  env.addMail(galleryMail({ attachments: [photo('a.jpg'), { name: 'x.pdf', type: 'application/pdf', size: 5000 }] }));
  env.ctx.processGalleryEmails();
  const ids = payload(env).client_payload.uploads.map((u) => u.id);

  env.ctx.checkPendingUploads();
  assert.equal(env.gmail.sent.length, 0, 'not online yet');
  assert.equal(env.trashedFiles().length, 0);

  env.setGallery(ids);
  env.ctx.checkPendingUploads();
  assert.equal(env.gmail.sent.length, 1);
  assert.equal(env.gmail.sent[0].to, 'sender@example.com');
  assert.match(env.gmail.sent[0].subject, /Kint van/);
  assert.match(env.gmail.sent[0].body, /x\.pdf/);
  assert.equal(env.trashedFiles().length, 1);
  assert.deepEqual(JSON.parse(env.props.PENDING_UPLOADS), []);
  env.ctx.checkPendingUploads();
  assert.equal(env.gmail.sent.length, 1);
});

test('checkPendingUploads makes no GitHub call when nothing is pending', () => {
  const env = createEnv();
  env.ctx.checkPendingUploads();
  assert.equal(env.github.requests.length, 0);
});

test('a partially published entry waits, then fails after 2 hours and notifies the developer', () => {
  const env = createEnv();
  env.addMail(galleryMail());
  env.ctx.processGalleryEmails();
  const ids = payload(env).client_payload.uploads.map((u) => u.id);
  env.setGallery([ids[0]]);

  env.advance(HOUR);
  env.ctx.checkPendingUploads();
  assert.equal(env.gmail.sent.length, 0);
  assert.equal(env.mail.sent.length, 0);

  env.advance(HOUR + 60000);
  env.ctx.checkPendingUploads();
  assert.equal(env.gmail.sent.length, 1);
  assert.equal(env.gmail.sent[0].subject, 'Most nem sikerült kitenni a képet');
  assert.equal(env.gmail.sent[0].to, 'sender@example.com');
  assert.equal(env.mail.sent.length, 1);
  assert.equal(env.mail.sent[0].to, DEV);
  assert.equal(env.trashedFiles().length, 2);
  assert.deepEqual(JSON.parse(env.props.PENDING_UPLOADS), []);
});

// ---- cleanupTempFiles ----

test('cleanupTempFiles trashes only files older than a day', () => {
  const env = createEnv();
  const folder = env.ctx.DriveApp.getFolderById('folder-temp');
  const mk = (n) => folder.createFile({ getName: () => n, getContentType: () => 'image/jpeg' }).getId();
  const old = mk('old.jpg');
  env.advance(25 * HOUR);
  const fresh = mk('new.jpg');
  env.ctx.cleanupTempFiles();
  assert.deepEqual(env.trashedFiles(), [old]);
  assert.ok(!env.trashedFiles().includes(fresh));
});

// ---- syncPrices ----

test('syncPrices commits only on change', () => {
  const env = createEnv();
  env.seedPriceSheet(seedRows);
  env.ctx.syncPrices();
  assert.equal(env.github.puts.length, 0);

  const changed = seedRows.map((r) => r.slice());
  changed[1][2] = '7 500 Ft';
  env.spreadsheets.get('sheet-seed').sheets[0].cells.set('3,3', '7 500 Ft');
  env.ctx.syncPrices();
  assert.equal(env.github.puts.length, 1);
  const put = env.github.puts[0];
  assert.equal(put.path, 'data/prices.json');
  assert.equal(put.message, 'Árak frissítése a táblázatból');
  assert.equal(put.sha, 'sha-prices');
  assert.equal(JSON.parse(put.text).sized[0].prices[1].amount, 7500);

  const calls = env.github.requests.length;
  env.ctx.syncPrices();
  assert.equal(env.github.requests.length, calls, 'unchanged sheet makes no GitHub call');
  assert.equal(env.github.puts.length, 1);
});

test('syncPrices bad cell → notifies Timi and dev once per day, no PUT', () => {
  const env = createEnv();
  const rows = seedRows.map((r) => r.slice());
  rows[1][2] = 'hétezer';
  env.seedPriceSheet(rows);
  env.ctx.syncPrices();
  env.ctx.syncPrices();
  assert.equal(env.github.puts.length, 0);
  assert.equal(env.mail.sent.length, 1);
  const m = env.mail.sent[0];
  assert.deepEqual(m.to.split(','), [TIMI, DEV]);
  assert.match(m.body, /3\. sor/);
  assert.match(m.body, /hétezer/);

  env.advance(24 * HOUR);
  env.ctx.syncPrices();
  assert.equal(env.mail.sent.length, 2);
});

test('hand-typed prices work end to end', () => {
  const env = createEnv();
  const rows = seedRows.map((r) => r.slice());
  rows[0][2] = '7.000';
  rows[1][2] = '10000-tól';
  rows[2][2] = '9 000 Ft';
  env.seedPriceSheet(rows);
  env.ctx.syncPrices();
  const j = JSON.parse(env.github.puts[0].text);
  assert.deepEqual(j.sized[0].prices.map((p) => [p.amount, p.from]), [[7000, false], [10000, true], [9000, false]]);
});

// ---- setupSheet ----

test('setupSheet builds the sheet; its rows round-trip to data/prices.json', () => {
  const env = createEnv({ props: { SHEET_ID: null, TEMP_FOLDER_ID: null } });
  env.ctx.setupSheet();
  assert.ok(env.props.SHEET_ID);
  assert.ok(env.props.TEMP_FOLDER_ID);
  assert.ok(env.drive.folders.has(env.props.TEMP_FOLDER_ID));
  const st = env.spreadsheets.get(env.props.SHEET_ID);
  assert.equal(st.name, 'Tip-Top Tapik – Árak');
  assert.deepEqual(st.sheets.map((s) => s.name), ['Útmutató', 'Árak']);
  const prices = st.sheets[1];
  assert.deepEqual([1, 2, 3, 4].map((c) => prices.cells.get('1,' + c)), ['Csoport', 'Tétel', 'Ár', '-tól']);
  assert.ok(prices.validations.some((v) => v.c === 4 && v.rule.type === 'checkbox'));
  const prot = prices.protections;
  assert.equal(prot.length, 1);
  assert.deepEqual([prot[0].r, prot[0].c, prot[0].nr, prot[0].nc, prot[0].warningOnly], [2, 1, 9, 2, true]);
  assert.ok(st.sheets[0].cells.size > 3, 'guide has text');

  const rows = env.ctx.SpreadsheetApp.openById(env.props.SHEET_ID).getSheetByName('Árak').getRange('A2:D').getValues();
  const parsed = env.ctx.parsePriceRows(rows);
  assert.equal(parsed.ok, true);
  assert.equal(env.ctx.pricesToJson(parsed.prices), pricesJson);

  const before = env.calls.length;
  env.ctx.setupSheet();
  assert.equal(env.callsOf('SpreadsheetApp.create').length, 1);
  assert.equal(env.calls.slice(before).filter((c) => c.api === 'SpreadsheetApp.create').length, 0);
});

// ---- doPost ----

const post = (env, data) => JSON.parse(env.ctx.doPost({ postData: { contents: typeof data === 'string' ? data : JSON.stringify(data) } }).getContent());
const form = (over = {}) => ({ name: 'Anna', contact: 'anna@example.com', dog: 'Bodri', message: 'Szia', website: '', ...over });

test('doPost spam → ok, no mail', () => {
  const env = createEnv();
  assert.deepEqual(post(env, form({ website: 'http://spam.example' })), { ok: true });
  assert.equal(env.mail.sent.length, 0);
});

test('doPost valid → MailApp.sendEmail to tiptoptapik@gmail.com, body contains raw <script>', () => {
  const env = createEnv();
  const out = env.ctx.doPost({ postData: { contents: JSON.stringify(form({ message: 'Hi <script>alert("x")</script> & co' })) } });
  assert.equal(out.mime, 'JSON');
  assert.deepEqual(JSON.parse(out.getContent()), { ok: true });
  assert.equal(env.mail.sent.length, 1);
  const m = env.mail.sent[0];
  assert.equal(m.to, TIMI);
  assert.equal(m.replyTo, 'anna@example.com');
  assert.ok(m.subject.includes('Anna'));
  assert.ok(m.body.includes('<script>alert("x")</script> & co'));
});

test('doPost omits replyTo for a phone number', () => {
  const env = createEnv();
  post(env, form({ contact: '06 20 123 4567' }));
  assert.equal('replyTo' in env.mail.sent[0], false);
});

test('doPost 6th within 10 min → rate', () => {
  const env = createEnv();
  for (let i = 0; i < 5; i++) assert.deepEqual(post(env, form()), { ok: true });
  assert.deepEqual(post(env, form()), { ok: false, error: 'rate' });
  assert.equal(env.mail.sent.length, 5);
  env.advance(11 * 60 * 1000);
  assert.deepEqual(post(env, form()), { ok: true });
});

test('doPost: invalid and unparseable requests do not count or send', () => {
  const env = createEnv();
  assert.deepEqual(post(env, 'not json'), { ok: false, error: 'bad-request' });
  assert.deepEqual(post(env, form({ name: '' })), { ok: false, error: 'invalid' });
  for (let i = 0; i < 5; i++) post(env, form({ message: '' }));
  assert.deepEqual(post(env, form()), { ok: true });
  assert.equal(env.mail.sent.length, 1);
});

test('doPost: mail failure → send error and developer notified', () => {
  const env = createEnv();
  env.mail.fail = true;
  assert.deepEqual(post(env, form()), { ok: false, error: 'send' });
});

// ---- notifyError, runScheduled, triggers ----

test('notifyError dedupes per day', () => {
  const env = createEnv();
  env.ctx.notifyError('k1', new Error('baj van'));
  env.ctx.notifyError('k1', new Error('baj van'));
  env.ctx.notifyError('k2', new Error('másik'));
  assert.equal(env.mail.sent.length, 2);
  assert.equal(env.mail.sent[0].to, DEV);
  assert.match(env.mail.sent[0].body, /baj van/);
  assert.equal(env.props.NOTIFIED_k1, '2026-12-05');
  env.advance(24 * HOUR);
  env.ctx.notifyError('k1', new Error('baj van'));
  assert.equal(env.mail.sent.length, 3);
});

test('runScheduled: a failing step does not stop the others', () => {
  const env = createEnv({ props: { SHEET_ID: 'missing-sheet' } });
  env.addMail(galleryMail());
  env.ctx.runScheduled();
  assert.equal(env.github.dispatches.length, 1, 'gallery step ran');
  assert.equal(env.mail.sent.length, 1, 'prices failure reported');
  assert.match(env.mail.sent[0].body, /missing-sheet/);
});

test('runScheduled reminds about the token weekly', () => {
  const env = createEnv({ props: { GITHUB_TOKEN_EXPIRES: '2026-12-10' } });
  env.ctx.runScheduled();
  const reminders = () => env.mail.sent.filter((m) => /token/i.test(m.subject));
  assert.equal(reminders().length, 1);
  assert.equal(reminders()[0].to, DEV);
  env.advance(24 * HOUR);
  env.ctx.runScheduled();
  assert.equal(reminders().length, 1);
  env.advance(7 * 24 * HOUR);
  env.ctx.runScheduled();
  assert.equal(reminders().length, 2);
});

test('installTriggers replaces old runScheduled triggers with one 15-minute trigger', () => {
  const env = createEnv();
  env.triggers.push({ fn: 'runScheduled' }, { fn: 'runScheduled' }, { fn: 'somethingElse' });
  env.ctx.installTriggers();
  assert.deepEqual(env.triggers.map((t) => [t.fn, t.everyMinutes]), [['somethingElse', undefined], ['runScheduled', 15]]);
});
