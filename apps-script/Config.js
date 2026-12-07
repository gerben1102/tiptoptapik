// Script Properties access and small shared helpers. Declarations only: no top-level work.
//
// Required Script Properties (set by hand in the Apps Script editor):
//   GITHUB_TOKEN, GITHUB_REPO (owner/name), GITHUB_TOKEN_EXPIRES (YYYY-MM-DD), DEV_EMAIL,
//   SHEET_ID and TEMP_FOLDER_ID (both saved by setupSheet()).
// Managed by the script itself:
//   PENDING_UPLOADS (JSON), PROCESSED_MESSAGE_IDS (JSON, newest 300), LAST_PRICES_HASH,
//   LAST_PRICES_ERROR (hash of the last sheet error, empty after a good read),
//   GALLERY_RETRY (JSON: failed dispatches waiting for a retry), NOTIFIED_<key> (date),
//   TOKEN_REMINDED (date).
// Optional, off when unset or empty:
//   GALLERY_ALLOWED_SENDERS (comma separated addresses), GALLERY_SECRET_WORD.

var CFG_BUSINESS_EMAIL = 'tiptoptapik@gmail.com';
var CFG_TZ = 'Europe/Budapest';

function cfgGet(key) {
  var v = PropertiesService.getScriptProperties().getProperty(key);
  return v == null ? '' : String(v);
}

function cfgRequire(key) {
  var v = cfgGet(key);
  if (!v) throw new Error('Hiányzik a(z) ' + key + ' Script Property.');
  return v;
}

function cfgSet(key, value) {
  PropertiesService.getScriptProperties().setProperty(key, String(value));
}

// Unreadable JSON throws on purpose: falling back to empty would re-dispatch and re-answer old mail.
function cfgGetJson(key, fallback) {
  var raw = cfgGet(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch (e) {
    throw new Error('A(z) ' + key + ' Script Property nem érvényes JSON: ' + e.message);
  }
}

function cfgSetJson(key, value) {
  cfgSet(key, JSON.stringify(value));
}

// Writes several properties in one call (all or nothing), keeping the others. values: key -> string.
function cfgSetMany(values) {
  PropertiesService.getScriptProperties().setProperties(values, false);
}

function cfgAll() {
  return PropertiesService.getScriptProperties().getProperties();
}

function cfgDelete(key) {
  PropertiesService.getScriptProperties().deleteProperty(key);
}

// Runs fn under the script lock. Returns false (and does nothing) when the lock is not acquired.
function cfgWithLock(fn) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return false;
  try {
    fn();
  } finally {
    lock.releaseLock();
  }
  return true;
}

// Today's date in the business time zone, YYYY-MM-DD.
function cfgToday() {
  return Utilities.formatDate(new Date(), CFG_TZ, 'yyyy-MM-dd');
}

// Short stable hash for change detection and dedupe keys.
function cfgHash(text) {
  return fnv1a32(text).toString(16).padStart(8, '0');
}
