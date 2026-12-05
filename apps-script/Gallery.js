// "Galéria" e-mails -> GitHub repository_dispatch, plus follow-up replies and Drive cleanup.

var GAL_QUERY = 'to:tiptoptapik@gmail.com has:attachment newer_than:3d';
var GAL_LABEL_OK = 'Weboldal/Feltöltve';
var GAL_LABEL_FAIL = 'Weboldal/Hiba';
var GAL_PENDING_TIMEOUT_MS = 2 * 60 * 60 * 1000;
var GAL_TEMP_MAX_AGE_MS = 24 * 60 * 60 * 1000;
var GAL_PROCESSED_KEEP = 300;
var GAL_MIME_BY_EXT = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic', heif: 'image/heif' };
var GAL_OK_MIMES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];

function processGalleryEmails() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return;
  try {
    galRun();
  } finally {
    lock.releaseLock();
  }
}

function galRun() {
  var processed = cfgGetJson('PROCESSED_MESSAGE_IDS', []);
  var seen = {};
  processed.forEach(function (id) { seen[id] = true; });
  var threads = GmailApp.search(GAL_QUERY, 0, 50);
  threads.forEach(function (thread) {
    thread.getMessages().forEach(function (message) {
      var id = message.getId();
      if (seen[id] || !isGallerySubject(message.getSubject())) return;
      try {
        galHandleMessage(thread, message);
      } catch (e) {
        notifyError('gallery:' + id, e);
        return; // not marked processed: the next run retries
      }
      seen[id] = true;
      processed.push(id);
      cfgSetJson('PROCESSED_MESSAGE_IDS', processed.slice(-GAL_PROCESSED_KEEP));
    });
  });
}

// Parses "Name <addr>" or a bare address.
function galAddress(from) {
  var m = /<([^<>]+)>/.exec(String(from));
  return (m ? m[1] : String(from)).trim();
}

function galAllowed(message) {
  var senders = cfgGet('GALLERY_ALLOWED_SENDERS').split(',')
    .map(function (s) { return s.trim().toLowerCase(); })
    .filter(Boolean);
  if (senders.length && senders.indexOf(galAddress(message.getFrom()).toLowerCase()) === -1) return false;
  var secret = normalizeText(cfgGet('GALLERY_SECRET_WORD'));
  if (secret && normalizeText(message.getSubject()).indexOf(secret) === -1) return false;
  return true;
}

function galLabel(name) {
  return GmailApp.getUserLabelByName(name) || GmailApp.createLabel(name);
}

function galMime(att) {
  var type = String(att.contentType || '').toLowerCase().split(';')[0].trim();
  if (GAL_OK_MIMES.indexOf(type) !== -1) return type;
  var ext = /\.([a-z0-9]+)$/i.exec(String(att.name || ''));
  return (ext && GAL_MIME_BY_EXT[ext[1].toLowerCase()]) || 'image/jpeg';
}

function galTrash(driveIds) {
  driveIds.forEach(function (fileId) {
    try { DriveApp.getFileById(fileId).setTrashed(true); } catch (e) { /* already gone */ }
  });
}

// Returns when the message is fully handled (dispatched, skipped by a filter, or a failed reply went out).
// Throws otherwise; Drive files created for this message are trashed first.
function galHandleMessage(thread, message) {
  if (!galAllowed(message)) return;
  var to = galAddress(message.getFrom());
  var picked = selectGalleryAttachments(message.getAttachments().map(function (a) {
    return { name: a.getName(), contentType: a.getContentType(), size: a.getSize(), att: a };
  }));
  if (!picked.accepted.length) {
    var reply = galleryReply('failed', { reason: 'nincs kép', rejected: picked.rejected });
    GmailApp.sendEmail(to, reply.subject, reply.body);
    thread.addLabel(galLabel(GAL_LABEL_FAIL));
    return;
  }

  var dateIso = Utilities.formatDate(message.getDate(), CFG_TZ, 'yyyy-MM-dd');
  var caption = extractCaption(message.getPlainBody());
  var folder = DriveApp.getFolderById(cfgRequire('TEMP_FOLDER_ID'));
  var driveIds = [];
  var uploads = [];
  try {
    picked.accepted.forEach(function (a, i) {
      var mime = galMime(a);
      var file = folder.createFile(a.att.copyBlob().setContentType(mime));
      driveIds.push(file.getId());
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      uploads.push({
        id: makeUploadId(dateIso, message.getId(), i),
        url: 'https://drive.google.com/uc?export=download&id=' + file.getId(),
        mime: mime,
        caption: caption,
        date: dateIso,
      });
    });
    ghDispatchGallery(uploads);
  } catch (e) {
    galTrash(driveIds);
    throw e;
  }

  var pending = cfgGetJson('PENDING_UPLOADS', []);
  pending.push({
    messageId: message.getId(),
    to: to,
    ids: uploads.map(function (u) { return u.id; }),
    rejected: picked.rejected,
    driveIds: driveIds,
    at: new Date().toISOString(),
  });
  cfgSetJson('PENDING_UPLOADS', pending);
  thread.addLabel(galLabel(GAL_LABEL_OK));
}

function checkPendingUploads() {
  var pending = cfgGetJson('PENDING_UPLOADS', []);
  if (!pending.length) return;
  var file = ghGetFile('data/gallery.json');
  var online = {};
  if (file) {
    (JSON.parse(file.text).items || []).forEach(function (item) { online[item.id] = true; });
  }
  var now = Date.now();
  var keep = [];
  pending.forEach(function (entry) {
    try {
      var allOnline = entry.ids.every(function (id) { return online[id]; });
      if (allOnline) {
        var ok = galleryReply('published', { count: entry.ids.length, rejected: entry.rejected });
        GmailApp.sendEmail(entry.to, ok.subject, ok.body);
        galTrash(entry.driveIds);
      } else if (now - Date.parse(entry.at) > GAL_PENDING_TIMEOUT_MS) {
        var failed = galleryReply('failed', {});
        GmailApp.sendEmail(entry.to, failed.subject, failed.body);
        galTrash(entry.driveIds);
        notifyError('pending:' + entry.messageId, new Error('A feltöltés 2 óra után sem jelent meg a galériában (levél: ' + entry.messageId + ').'));
      } else {
        keep.push(entry);
      }
    } catch (e) {
      keep.push(entry); // reply failed: retry next run
      notifyError('pending-reply:' + entry.messageId, e);
    }
  });
  cfgSetJson('PENDING_UPLOADS', keep);
}

function cleanupTempFiles() {
  var cutoff = Date.now() - GAL_TEMP_MAX_AGE_MS;
  var files = DriveApp.getFolderById(cfgRequire('TEMP_FOLDER_ID')).getFiles();
  while (files.hasNext()) {
    var f = files.next();
    if (f.getDateCreated().getTime() < cutoff) f.setTrashed(true);
  }
}
