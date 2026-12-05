// Script Properties access and small shared helpers. Declarations only: no top-level work.
//
// Required Script Properties (set by hand in the Apps Script editor):
//   GITHUB_TOKEN, GITHUB_REPO (owner/name), GITHUB_TOKEN_EXPIRES (YYYY-MM-DD), DEV_EMAIL,
//   SHEET_ID and TEMP_FOLDER_ID (both saved by setupSheet()).
// Managed by the script itself:
//   PENDING_UPLOADS (JSON), PROCESSED_MESSAGE_IDS (JSON, newest 300), LAST_PRICES_HASH,
//   NOTIFIED_<key> (date), TOKEN_REMINDED (date).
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

function cfgGetJson(key, fallback) {
  var raw = cfgGet(key);
  if (!raw) return fallback;
  try { return JSON.parse(raw); } catch (e) { return fallback; }
}

function cfgSetJson(key, value) {
  cfgSet(key, JSON.stringify(value));
}

// Today's date in the business time zone, YYYY-MM-DD.
function cfgToday() {
  return Utilities.formatDate(new Date(), CFG_TZ, 'yyyy-MM-dd');
}

// Short stable hash (FNV-1a, 32 bit) for change detection and dedupe keys. Not for security.
function cfgHash(text) {
  var s = String(text);
  var h = 0x811c9dc5;
  for (var i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}
