// Contact form web app (doPost). Replies with JSON; the site's script shows the result.

var CT_RATE_MAX = 5;
var CT_RATE_WINDOW_MS = 10 * 60 * 1000;
var CT_RATE_KEY = 'contact-rate';
var CT_QUOTA_RESERVE = 20; // mails kept for gallery replies and developer notices

function ctReply(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// Timestamps of recent sends, newest last, in the script cache. Returns null when the limit is hit.
function ctRegisterSend() {
  var cache = CacheService.getScriptCache();
  var now = Date.now();
  var recent = [];
  try { recent = JSON.parse(cache.get(CT_RATE_KEY) || '[]'); } catch (e) { recent = []; }
  recent = recent.filter(function (t) { return now - t < CT_RATE_WINDOW_MS; });
  if (recent.length >= CT_RATE_MAX) return null;
  recent.push(now);
  cache.put(CT_RATE_KEY, JSON.stringify(recent), CT_RATE_WINDOW_MS / 1000);
  return recent.length;
}

function doPost(e) {
  var data;
  try {
    data = JSON.parse(e.postData.contents);
  } catch (err) {
    return ctReply({ ok: false, error: 'bad-request' });
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return ctReply({ ok: false, error: 'bad-request' });
  var v = validateContact(data);
  if (v.spam) return ctReply({ ok: true }); // silently pretend success
  if (!v.ok) return ctReply({ ok: false, error: 'invalid' });
  if (MailApp.getRemainingDailyQuota() < CT_QUOTA_RESERVE) return ctReply({ ok: false, error: 'rate' });
  if (ctRegisterSend() === null) return ctReply({ ok: false, error: 'rate' });
  var mail = buildContactEmail(v.clean);
  var message = { to: CFG_BUSINESS_EMAIL, subject: mail.subject, body: mail.body };
  if (mail.replyTo) message.replyTo = mail.replyTo;
  try {
    MailApp.sendEmail(message);
  } catch (err) {
    notifyError('contact-send', err);
    return ctReply({ ok: false, error: 'send' });
  }
  return ctReply({ ok: true });
}
