// "Galéria" e-mails -> GitHub repository_dispatch, plus follow-up replies and Drive cleanup.
// The public entry points take the script lock; the gal* internals do not (runScheduled holds it).

var GAL_LABEL_OK = 'Weboldal/Feltöltve';
var GAL_LABEL_FAIL = 'Weboldal/Hiba';
var GAL_DAY_MS = 24 * 60 * 60 * 1000;
var GAL_RETRY_GIVE_UP_MS = 2 * 60 * 60 * 1000;
var GAL_PENDING_TIMEOUT_MS = 2 * 60 * 60 * 1000;
var GAL_MAX_AGE_MS = 3 * GAL_DAY_MS; // the Gmail search window
var GAL_PROCESSED_KEEP = 300;
var GAL_MIME_BY_EXT = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic', heif: 'image/heif' };
var GAL_OK_MIMES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];

function galQuery() {
  // The subject terms also find mails with no attachment at all, which get the 'nincs kép' reply.
  return 'to:' + CFG_BUSINESS_EMAIL + ' newer_than:3d (has:attachment OR subject:galéria OR subject:galeria)';
}

function processGalleryEmails() { cfgWithLock(galRun); }
function checkPendingUploads() { cfgWithLock(galCheckPending); }
function cleanupTempFiles() { cfgWithLock(galCleanup); }

function galRun() {
  var st = {
    processed: cfgGetJson('PROCESSED_MESSAGE_IDS', []),
    retry: cfgGetJson('GALLERY_RETRY', {}),
    pending: cfgGetJson('PENDING_UPLOADS', []), // read up front: unreadable state must stop us before any dispatch
  };
  var now = Date.now();
  galPruneRetry(st, now);
  var seen = {};
  st.processed.forEach(function (id) { seen[id] = true; });
  GmailApp.search(galQuery(), 0, 50).forEach(function (thread) {
    thread.getMessages().forEach(function (message) {
      var id = message.getId();
      if (seen[id] || message.getDate().getTime() < now - GAL_MAX_AGE_MS) return;
      if (!isGallerySubject(message.getSubject())) return;
      try {
        galHandleMessage(st, thread, message);
      } catch (e) {
        notifyError('gallery:' + id, e); // not processed: the next run retries
      }
    });
  });
}

// Retry entries older than the search window can never be picked up again.
function galPruneRetry(st, now) {
  var dirty = false;
  Object.keys(st.retry).forEach(function (id) {
    if (now - Date.parse(st.retry[id].firstAt) <= GAL_MAX_AGE_MS) return;
    galTrash(st.retry[id].driveIds);
    delete st.retry[id];
    dirty = true;
    notifyError('retry-pruned:' + id, new Error('Egy feltöltés 3 napja nem ment át, eldobtam (levél: ' + id + ').'));
  });
  if (dirty) cfgSetJson('GALLERY_RETRY', st.retry);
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

// Labelling is cosmetic: it must never undo or repeat work that already happened.
function galApplyLabel(thread, name) {
  try {
    thread.addLabel(galLabel(name));
  } catch (e) {
    notifyError('label', e);
  }
}

function galMime(att) {
  var type = String(att.contentType || '').toLowerCase().split(';')[0].trim();
  if (GAL_OK_MIMES.indexOf(type) !== -1) return type;
  var ext = /\.([a-z0-9]+)$/i.exec(String(att.name || ''));
  return (ext && GAL_MIME_BY_EXT[ext[1].toLowerCase()]) || 'image/jpeg';
}

function galTrash(driveIds) {
  (driveIds || []).forEach(function (fileId) {
    try { DriveApp.getFileById(fileId).setTrashed(true); } catch (e) { /* already gone */ }
  });
}

// Marks the message processed, drops its retry entry and saves everything in one properties write.
function galCommit(st, id, extra) {
  st.processed.push(id);
  st.processed = st.processed.slice(-GAL_PROCESSED_KEEP);
  delete st.retry[id];
  var values = {
    PROCESSED_MESSAGE_IDS: JSON.stringify(st.processed),
    GALLERY_RETRY: JSON.stringify(st.retry),
  };
  Object.keys(extra || {}).forEach(function (k) { values[k] = extra[k]; });
  cfgSetMany(values);
}

function galHandleMessage(st, thread, message) {
  var id = message.getId();
  if (!galAllowed(message)) { galCommit(st, id); return; }
  var to = galAddress(message.getFrom());
  var picked = selectGalleryAttachments(message.getAttachments().map(function (a) {
    return { name: a.getName(), contentType: a.getContentType(), size: a.getSize(), att: a };
  }));
  if (!picked.accepted.length) {
    var none = galleryReply('failed', { reason: 'nincs kép', rejected: picked.rejected });
    GmailApp.sendEmail(to, none.subject, none.body);
    galCommit(st, id);
    galApplyLabel(thread, GAL_LABEL_FAIL);
    return;
  }

  // One successful dispatch per run: gallery.yml keeps at most one running and one pending run, so a
  // burst would lose the middle uploads. Messages that need a dispatch wait (still unprocessed) for
  // the next run; the ones above, which need none, were already handled.
  if (st.dispatched) return;

  var dateIso = Utilities.formatDate(message.getDate(), CFG_TZ, 'yyyy-MM-dd');
  var sentMs = message.getDate().getTime();
  var caption = extractCaption(message.getPlainBody());
  var entry = st.retry[id];
  var driveIds = entry ? entry.driveIds.slice() : []; // reuse the files of an earlier attempt
  var firstAt = entry ? entry.firstAt : new Date().toISOString();
  var uploads;
  try {
    var folder = DriveApp.getFolderById(cfgRequire('TEMP_FOLDER_ID'));
    uploads = picked.accepted.map(function (a, i) {
      var mime = galMime(a);
      var file;
      if (driveIds[i]) {
        file = DriveApp.getFileById(driveIds[i]);
      } else {
        file = folder.createFile(a.att.copyBlob().setContentType(mime));
        driveIds[i] = file.getId(); // recorded at once so a later failure cannot orphan the file
      }
      // Always (re)applied: a reused file may have failed before its sharing was set. Idempotent.
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      return {
        id: makeUploadId(dateIso, id, i),
        url: 'https://drive.google.com/uc?export=download&id=' + driveIds[i],
        mime: mime,
        caption: caption,
        date: dateIso,
        // The send time puts the newest photo first; 1 ms less per attachment keeps their order.
        time: new Date(sentMs - i).toISOString(),
      };
    });
    ghDispatchGallery(uploads);
    st.dispatched = true; // galRun stops after this message
  } catch (e) {
    if (Date.now() - Date.parse(firstAt) >= GAL_RETRY_GIVE_UP_MS) {
      var failed = galleryReply('failed', {});
      GmailApp.sendEmail(to, failed.subject, failed.body);
      galTrash(driveIds);
      galCommit(st, id);
      galApplyLabel(thread, GAL_LABEL_FAIL);
      notifyError('dispatch-gave-up:' + id, e);
    } else {
      st.retry[id] = { firstAt: firstAt, driveIds: driveIds };
      cfgSetJson('GALLERY_RETRY', st.retry); // files are kept for the retry
      notifyError('dispatch', e);
    }
    return;
  }
  // Outside the catch above: a failing write is not a dispatch failure. It propagates to galRun's
  // per-message handler; the next run re-dispatches the same deterministic ids and the pipeline dedupes.
  st.pending.push({
    messageId: id,
    to: to,
    ids: uploads.map(function (u) { return u.id; }),
    rejected: picked.rejected,
    driveIds: driveIds,
    at: new Date().toISOString(),
  });
  galCommit(st, id, { PENDING_UPLOADS: JSON.stringify(st.pending) });
  galApplyLabel(thread, GAL_LABEL_OK);
}

function galCheckPending() {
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
      if (now - Date.parse(entry.at) > GAL_MAX_AGE_MS) {
        galTrash(entry.driveIds); // the reply keeps failing: give up on it
        notifyError('pending-dropped:' + entry.messageId, e);
      } else {
        keep.push(entry); // retry next run
        notifyError('pending-reply:' + entry.messageId, e);
      }
    }
  });
  cfgSetJson('PENDING_UPLOADS', keep);
}

function galCleanup() {
  var cutoff = Date.now() - GAL_DAY_MS;
  var files = DriveApp.getFolderById(cfgRequire('TEMP_FOLDER_ID')).getFiles();
  while (files.hasNext()) {
    var f = files.next();
    if (!f.isTrashed() && f.getDateCreated().getTime() < cutoff) f.setTrashed(true);
  }
}
