import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createEnv } from './apps-script/fakes.mjs';
import { validate as validateUpload } from '../scripts/lib/images.mjs';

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
  // The send time orders the gallery; an email's photos keep their attachment order (1 ms apart).
  assert.deepEqual(ups.map((u) => u.time), ['2026-12-05T08:30:00.000Z', '2026-12-05T08:29:59.999Z']);

  const req = dispatchBodies(env)[0];
  assert.equal(req.url, 'https://api.github.com/repos/owner-x/site-y/dispatches');
  assert.equal(req.headers.Authorization, 'Bearer test-token-not-real');
  assert.equal(req.muteHttpExceptions, true);

  assert.deepEqual(labelsOf(thread), ['Weboldal/Feltöltve']);
  const search = env.callsOf('GmailApp.search')[0].args[0];
  assert.equal(search, 'to:tiptoptapik@gmail.com newer_than:3d (has:attachment OR subject:galéria OR subject:galeria)');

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

test('three Galéria mails: one dispatch per run, every message processed exactly once', () => {
  const env = createEnv();
  for (const n of [1, 2, 3]) env.addMail(galleryMail({ id: 'm' + n }));
  for (let run = 1; run <= 3; run++) {
    env.ctx.processGalleryEmails();
    assert.equal(env.github.dispatches.length, run, 'run ' + run);
  }
  env.ctx.processGalleryEmails();
  assert.equal(env.github.dispatches.length, 3, 'nothing left for a 4th run');
  assert.deepEqual(JSON.parse(env.props.PROCESSED_MESSAGE_IDS).sort(), ['m1', 'm2', 'm3']);
  const ids = env.github.dispatches.flatMap((d) => d.client_payload.uploads.map((u) => u.id));
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(JSON.parse(env.props.PENDING_UPLOADS).length, 3);
});

test('after the run\'s dispatch, mails that need none are still answered', () => {
  const env = createEnv();
  env.addMail(galleryMail({ id: 'm1' }));
  env.addMail(galleryMail({ id: 'm2', attachments: [] }));
  env.addMail(galleryMail({ id: 'm3' }));
  env.ctx.processGalleryEmails();
  assert.equal(env.github.dispatches.length, 1);
  assert.equal(env.gmail.sent.length, 1, 'm2 got its no-image reply in the same run');
  assert.deepEqual(JSON.parse(env.props.PROCESSED_MESSAGE_IDS), ['m1', 'm2']);
  assert.equal(env.drive.files.size, 2, 'm3 left no Drive files behind');
});

test('a failed dispatch does not use up the run\'s dispatch', () => {
  const env = createEnv();
  env.github.dispatchStatus = 500;
  env.addMail(galleryMail({ id: 'm1' }));
  env.addMail(galleryMail({ id: 'm2' }));
  env.ctx.processGalleryEmails();
  assert.equal(env.github.dispatches.length, 0);
  assert.equal(dispatchBodies(env).length, 2, 'both were tried');
  env.github.dispatchStatus = 204;
  env.ctx.processGalleryEmails();
  assert.equal(env.github.dispatches.length, 1, 'a retry counts as the run\'s dispatch');
  assert.deepEqual(JSON.parse(env.props.PROCESSED_MESSAGE_IDS), ['m1']);
});

test('the dispatch payload passes the pipeline\'s own validation (Apps Script -> images.mjs seam)', () => {
  const env = createEnv();
  env.addMail(galleryMail({ attachments: [photo('a.jpg'), photo('b.png', 80000, 'image/png'), photo('c.heic', 80000, 'image/heic')] }));
  env.ctx.processGalleryEmails();
  const ups = payload(env).client_payload.uploads;
  assert.equal(ups.length, 3);
  for (const u of ups) assert.equal(validateUpload(u), true, JSON.stringify(u));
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

test('dispatch fails twice then succeeds: files are reused, one createFile per photo', () => {
  const env = createEnv();
  const thread = env.addMail(galleryMail());
  env.github.dispatchStatus = 500;
  env.ctx.processGalleryEmails();
  env.ctx.processGalleryEmails();
  assert.equal(dispatchBodies(env).length, 2);
  assert.equal(env.props.PROCESSED_MESSAGE_IDS, undefined);
  assert.equal(env.props.PENDING_UPLOADS, undefined);
  assert.deepEqual(labelsOf(thread), []);
  assert.equal(env.trashedFiles().length, 0, 'files are kept for the retry');
  assert.deepEqual(Object.keys(JSON.parse(env.props.GALLERY_RETRY)), ['m1']);
  assert.equal(env.mail.sent.length, 1, 'developer told once per day');
  assert.equal(env.mail.sent[0].to, DEV);
  assert.ok(!JSON.stringify(env.mail.sent).includes('test-token-not-real'), 'the token is scrubbed from the error');

  env.github.dispatchStatus = 204;
  env.ctx.processGalleryEmails();
  assert.equal(env.callsOf('Folder.createFile').length, 2, 'one createFile per photo in total');
  assert.equal(env.github.dispatches.length, 1);
  const failedUrls = dispatchBodies(env)[0].body.client_payload.uploads.map((u) => u.url);
  assert.deepEqual(payload(env).client_payload.uploads.map((u) => u.url), failedUrls);
  assert.deepEqual(labelsOf(thread), ['Weboldal/Feltöltve']);
  assert.deepEqual(JSON.parse(env.props.GALLERY_RETRY), {});
  assert.deepEqual(JSON.parse(env.props.PROCESSED_MESSAGE_IDS), ['m1']);
  assert.equal(JSON.parse(env.props.PENDING_UPLOADS).length, 1);
});

test('dispatch failing past 2 hours: one failed reply, files trashed, message processed, no more attempts', () => {
  const env = createEnv();
  env.addMail(galleryMail());
  env.github.dispatchStatus = 500;
  env.ctx.processGalleryEmails();
  env.advance(2 * HOUR + 60000);
  env.ctx.processGalleryEmails();
  assert.equal(env.gmail.sent.length, 1);
  assert.equal(env.gmail.sent[0].subject, 'Most nem sikerült kitenni a képet');
  assert.equal(env.gmail.sent[0].to, 'sender@example.com');
  assert.equal(env.trashedFiles().length, 2);
  assert.deepEqual(JSON.parse(env.props.PROCESSED_MESSAGE_IDS), ['m1']);
  assert.deepEqual(JSON.parse(env.props.GALLERY_RETRY), {});
  const attempts = dispatchBodies(env).length;
  env.ctx.processGalleryEmails();
  assert.equal(dispatchBodies(env).length, attempts);
  assert.equal(env.gmail.sent.length, 1);
  assert.ok(env.mail.sent.length >= 1 && env.mail.sent.every((m) => m.to === DEV));
});

test('a reused file gets its sharing re-applied before the retry dispatch', () => {
  const env = createEnv();
  env.addMail(galleryMail({ attachments: [photo('a.jpg')] }));
  env.drive.failSharing = 1;
  env.ctx.processGalleryEmails();
  assert.equal(env.github.dispatches.length, 0);
  assert.equal(env.callsOf('Folder.createFile').length, 1);
  assert.equal([...env.drive.files.values()][0].sharing, null);
  env.ctx.processGalleryEmails();
  assert.equal(env.callsOf('Folder.createFile').length, 1, 'file reused');
  assert.equal(env.github.dispatches.length, 1);
  assert.deepEqual([...env.drive.files.values()][0].sharing, ['ANYONE_WITH_LINK', 'VIEW']);
  assert.equal(env.callsOf('File.setSharing').length, 2);
});

test('a failing properties write after a successful dispatch is not treated as a dispatch failure', () => {
  const env = createEnv();
  env.addMail(galleryMail());
  const big = 'y'.repeat(9 * 1024);
  env.props.PENDING_UPLOADS = JSON.stringify([{ pad: big }]); // the new entry no longer fits: setProperties throws
  env.ctx.processGalleryEmails();
  assert.equal(env.github.dispatches.length, 1);
  assert.equal(env.props.GALLERY_RETRY, undefined, 'no retry entry');
  assert.equal(env.trashedFiles().length, 0);
  assert.equal(env.gmail.sent.length, 0, 'no give-up reply');
  assert.equal(env.props.PROCESSED_MESSAGE_IDS, undefined);
  assert.ok(env.mail.sent.some((m) => m.to === DEV));
});

test('pending entries older than 3 days whose reply keeps failing are dropped, files trashed, dev told', () => {
  const env = createEnv();
  env.addMail(galleryMail());
  env.ctx.processGalleryEmails();
  env.setGallery(payload(env).client_payload.uploads.map((u) => u.id));
  env.gmail.failSend = true;
  env.ctx.checkPendingUploads();
  assert.equal(JSON.parse(env.props.PENDING_UPLOADS).length, 1, 'kept for a retry while young');
  env.advance(4 * 24 * HOUR);
  env.ctx.checkPendingUploads();
  assert.deepEqual(JSON.parse(env.props.PENDING_UPLOADS), []);
  assert.equal(env.trashedFiles().length, 2);
  assert.ok(env.mail.sent.some((m) => m.to === DEV && /mail|send/.test(m.body)));
});

test('a failing label after the dispatch does not cause a second dispatch or duplicate replies', () => {
  const env = createEnv();
  env.addMail(galleryMail());
  env.gmail.failLabel = 1;
  env.ctx.processGalleryEmails();
  env.ctx.processGalleryEmails();
  assert.equal(env.github.dispatches.length, 1);
  assert.equal(JSON.parse(env.props.PENDING_UPLOADS).length, 1);
  assert.equal(env.callsOf('Folder.createFile').length, 2);
  assert.ok(env.mail.sent.some((m) => m.to === DEV), 'label failure reported');
  env.setGallery(payload(env).client_payload.uploads.map((u) => u.id));
  env.ctx.checkPendingUploads();
  assert.equal(env.gmail.sent.length, 1);
  assert.match(env.gmail.sent[0].subject, /Kint van/);
});

test('pending and processed state are saved in one properties write', () => {
  const env = createEnv();
  env.addMail(galleryMail());
  env.ctx.processGalleryEmails();
  const writes = env.callsOf('Props.setMany');
  assert.equal(writes.length, 1);
  assert.deepEqual(writes[0].args[0].sort(), ['GALLERY_RETRY', 'PENDING_UPLOADS', 'PROCESSED_MESSAGE_IDS']);
});

test('a thread with an older non-gallery message and a gallery message: only the gallery one is handled', () => {
  const env = createEnv();
  const thread = env.addMail({ id: 'old1', subject: 'Időpont', date: '2026-12-04T08:00:00Z', attachments: [photo('x.jpg')] });
  env.addMail(galleryMail({ id: 'new1', subject: 'Re: Galéria' }), thread);
  env.ctx.processGalleryEmails();
  assert.equal(env.github.dispatches.length, 1);
  assert.deepEqual(JSON.parse(env.props.PROCESSED_MESSAGE_IDS), ['new1']);
});

test('messages older than 3 days are skipped even when the thread matched', () => {
  const env = createEnv();
  env.addMail(galleryMail({ id: 'ancient', date: '2026-11-25T08:00:00Z' }));
  env.ctx.processGalleryEmails();
  assert.equal(env.github.dispatches.length, 0);
  assert.equal(env.gmail.sent.length, 0);
});

test('unreadable state JSON throws instead of falling back to empty', () => {
  for (const key of ['PROCESSED_MESSAGE_IDS', 'PENDING_UPLOADS', 'GALLERY_RETRY']) {
    const env = createEnv({ props: { [key]: '{oops' } });
    env.addMail(galleryMail());
    assert.throws(() => env.ctx.processGalleryEmails(), new RegExp(key));
    assert.equal(env.github.dispatches.length, 0);
    assert.equal(env.drive.files.size, 0);
  }
  const pend = createEnv({ props: { PENDING_UPLOADS: '{oops' } });
  assert.throws(() => pend.ctx.checkPendingUploads(), /PENDING_UPLOADS/);
  const env = createEnv({ props: { PENDING_UPLOADS: 'nope', GITHUB_TOKEN_EXPIRES: '2099-01-01' } });
  env.ctx.runScheduled();
  assert.ok(env.mail.sent.some((m) => m.to === DEV && /PENDING_UPLOADS/.test(m.body)), 'runScheduled reports it');
});

test('retry entries older than 3 days are dropped, their files trashed, the developer told', () => {
  const env = createEnv();
  env.addMail(galleryMail());
  env.github.dispatchStatus = 500;
  env.ctx.processGalleryEmails();
  env.advance(4 * 24 * HOUR);
  env.ctx.processGalleryEmails();
  assert.deepEqual(JSON.parse(env.props.GALLERY_RETRY), {});
  assert.equal(env.trashedFiles().length, 2);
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
  assert.deepEqual(JSON.parse(env.props.PROCESSED_MESSAGE_IDS), ['m1', 'm2'], 'the skipped mail is marked processed');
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
  env.ctx.cleanupTempFiles();
  assert.equal(env.callsOf('File.setTrashed').length, 1, 'already trashed files are skipped');
});

// ---- syncPrices ----

test('syncPrices commits only on change', () => {
  const env = createEnv();
  env.seedPriceSheet(seedRows);
  env.ctx.syncPrices();
  assert.equal(env.github.puts.length, 0);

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

test('syncPrices: an error seen only once is not reported, and a good read clears it', () => {
  const env = createEnv();
  const rows = seedRows.map((r) => r.slice());
  rows[1][2] = 'hétez';
  env.seedPriceSheet(rows);
  env.ctx.syncPrices();
  assert.equal(env.mail.sent.length, 0, 'first sight: Timi may still be typing');
  assert.ok(env.props.LAST_PRICES_ERROR);
  env.spreadsheets.get('sheet-seed').sheets[0].cells.set('3,3', 7000);
  env.ctx.syncPrices();
  assert.equal(env.props.LAST_PRICES_ERROR, '', 'cleared by a good parse');
  env.spreadsheets.get('sheet-seed').sheets[0].cells.set('3,3', 'hétez');
  env.ctx.syncPrices();
  assert.equal(env.mail.sent.length, 0, 'the same error after a good read is a first sight again');
  env.spreadsheets.get('sheet-seed').sheets[0].cells.set('3,3', 'hétezer');
  env.ctx.syncPrices();
  assert.equal(env.mail.sent.length, 0, 'a different error restarts the count');
  env.ctx.syncPrices();
  assert.equal(env.mail.sent.length, 2, 'same error twice in a row is reported');
});

test('syncPrices bad cell → notifies Timi and dev once per day, no PUT', () => {
  const env = createEnv();
  const rows = seedRows.map((r) => r.slice());
  rows[1][2] = 'hétezer';
  env.seedPriceSheet(rows);
  env.ctx.syncPrices();
  env.ctx.syncPrices();
  env.ctx.syncPrices();
  assert.equal(env.github.puts.length, 0);
  assert.equal(env.mail.sent.length, 2);
  const [toTimi, toDev] = env.mail.sent;
  assert.equal(toTimi.to, TIMI);
  assert.equal(toTimi.subject, 'Hiba az ártáblázatban');
  assert.match(toTimi.body, /3\. sor/);
  assert.match(toTimi.body, /hétezer/);
  assert.ok(!/prices/.test(toTimi.body), 'no technical key for Timi');
  assert.equal(toDev.to, DEV);
  assert.match(toDev.body, /prices-dev:/);

  env.advance(24 * HOUR);
  env.ctx.syncPrices();
  assert.equal(env.mail.sent.length, 4);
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
  assert.ok(prices.validations.some((v) => v.c === 4 && v.r === 2 && v.nr === 199 && v.rule.type === 'checkbox'));
  for (const sheet of st.sheets) assert.ok(![...sheet.cells.values()].includes('#ERROR!'), 'no cell text is read as a formula');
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

test('doPost keeps a mail-quota reserve for gallery replies and developer notices', () => {
  const env = createEnv();
  env.mail.quota = 19;
  assert.deepEqual(post(env, form()), { ok: false, error: 'rate' });
  assert.equal(env.mail.sent.length, 0);
  env.mail.quota = 20;
  assert.deepEqual(post(env, form()), { ok: true });
  assert.equal(env.mail.sent.length, 1);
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
  env.mail.failIf = (o) => o.to === TIMI;
  assert.deepEqual(post(env, form()), { ok: false, error: 'send' });
  assert.equal(env.mail.sent.length, 1);
  assert.equal(env.mail.sent[0].to, DEV);
  assert.match(env.mail.sent[0].body, /mail failed/);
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

test('runScheduled: a failing middle step does not stop the later ones', () => {
  const env = createEnv({ props: { SHEET_ID: 'missing-sheet', GITHUB_TOKEN_EXPIRES: '2026-12-10' } });
  const folder = env.ctx.DriveApp.getFolderById('folder-temp');
  const old = folder.createFile({ getName: () => 'old.jpg', getContentType: () => 'image/jpeg' }).getId();
  env.advance(25 * HOUR);
  env.addMail(galleryMail({ id: 'm9', date: new Date(env.now.getTime() - HOUR).toISOString() }));
  env.ctx.runScheduled();
  assert.equal(env.github.dispatches.length, 1, 'earlier gallery step ran');
  assert.ok(env.mail.sent.some((m) => /missing-sheet/.test(m.body) && /run:prices/.test(m.body)), 'prices failure reported');
  assert.ok(env.trashedFiles().includes(old), 'cleanup step ran after the failure');
  assert.ok(env.mail.sent.some((m) => /token/i.test(m.subject)), 'token step ran after the failure');
  assert.equal(env.callsOf('Lock.tryLock').length, 1, 'one lock for the whole run');
  assert.equal(env.callsOf('Lock.releaseLock').length, 1);
});

test('runScheduled skips the whole run when the lock is taken; editor entry points lock too', () => {
  const env = createEnv();
  env.addMail(galleryMail());
  env.lock.available = false;
  env.ctx.runScheduled();
  assert.equal(env.callsOf('GmailApp.search').length, 0);
  assert.equal(env.mail.sent.length, 0);
  env.lock.available = true;
  for (const fn of ['processGalleryEmails', 'checkPendingUploads', 'cleanupTempFiles']) {
    const before = env.callsOf('Lock.tryLock').length;
    env.ctx[fn]();
    assert.equal(env.callsOf('Lock.tryLock').length, before + 1, fn);
  }
  assert.equal(env.lock.held, false);
});

test('notifyError prunes NOTIFIED_ properties older than 7 days', () => {
  const env = createEnv({ props: { NOTIFIED_old: '2026-11-20', NOTIFIED_recent: '2026-12-01' } });
  env.ctx.notifyError('fresh', new Error('x'));
  assert.equal(env.props.NOTIFIED_old, undefined);
  assert.equal(env.props.NOTIFIED_recent, '2026-12-01');
  assert.equal(env.props.NOTIFIED_fresh, '2026-12-05');
});

test('appsscript.json lists exactly the six OAuth scopes and the web app settings', () => {
  const manifest = JSON.parse(readFileSync(new URL('../apps-script/appsscript.json', import.meta.url), 'utf8'));
  assert.deepEqual([...manifest.oauthScopes].sort(), [
    'https://mail.google.com/',
    'https://www.googleapis.com/auth/drive',
    'https://www.googleapis.com/auth/script.external_request',
    'https://www.googleapis.com/auth/script.scriptapp',
    'https://www.googleapis.com/auth/script.send_mail',
    'https://www.googleapis.com/auth/spreadsheets',
  ]);
  assert.equal(manifest.timeZone, 'Europe/Budapest');
  assert.equal(manifest.runtimeVersion, 'V8');
  assert.deepEqual(manifest.webapp, { executeAs: 'USER_DEPLOYING', access: 'ANYONE_ANONYMOUS' });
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
