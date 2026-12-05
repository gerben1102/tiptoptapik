// Scheduled entry point, trigger installation and error notification.

var MAIN_TOKEN_REMIND_DAYS = 7;
var MAIN_NOTIFIED_KEEP_DAYS = 7;

// Once per day per key. error: Error or text. recipients default to the developer only.
// friendlySubject: for mails to Timi; the mail then carries no technical key.
function notifyError(key, error, recipients, friendlySubject) {
  try {
    var to = (recipients || [cfgGet('DEV_EMAIL')]).filter(Boolean);
    var prop = 'NOTIFIED_' + key;
    var today = cfgToday();
    mainPruneNotified(today);
    if (!to.length || cfgGet(prop) === today) return;
    var message = error && error.message ? error.message : String(error);
    MailApp.sendEmail({
      to: to.join(','),
      subject: friendlySubject || 'Tip-Top Tapik: hiba az automatában',
      body: 'Szia!\n\n' + (friendlySubject ? '' : 'Hiba történt (' + key + '):\n\n') + message +
        '\n\nEzt a levelet naponta legfeljebb egyszer kapod meg ugyanerről.',
    });
    cfgSet(prop, today);
  } catch (e) {
    console.log('notifyError failed: ' + (e && e.message));
  }
}

function mainPruneNotified(today) {
  var limit = Date.parse(today + 'T00:00:00Z') - MAIN_NOTIFIED_KEEP_DAYS * 86400000;
  var all = cfgAll();
  Object.keys(all).forEach(function (k) {
    if (k.indexOf('NOTIFIED_') !== 0) return;
    var t = Date.parse(all[k] + 'T00:00:00Z');
    if (isNaN(t) || t < limit) cfgDelete(k);
  });
}

function mainCheckToken() {
  var today = cfgToday();
  if (!shouldRemindToken(cfgGet('GITHUB_TOKEN_EXPIRES'), today)) return;
  var last = cfgGet('TOKEN_REMINDED');
  if (last) {
    var days = (Date.parse(today + 'T00:00:00Z') - Date.parse(last + 'T00:00:00Z')) / 86400000;
    if (days < MAIN_TOKEN_REMIND_DAYS) return;
  }
  MailApp.sendEmail({
    to: cfgRequire('DEV_EMAIL'),
    subject: 'Tip-Top Tapik: hamarosan lejár a GitHub token',
    body: 'Szia!\n\nA GitHub token lejár ekkor: ' + (cfgGet('GITHUB_TOKEN_EXPIRES') || 'ismeretlen') + '. Készíts újat, és írd át a GITHUB_TOKEN és a GITHUB_TOKEN_EXPIRES Script Property-t.',
  });
  cfgSet('TOKEN_REMINDED', today);
}

// One locked pass over all steps; a failing step is reported and the next one still runs.
function runScheduled() {
  cfgWithLock(function () {
    [
      ['gallery', galRun],
      ['pending', galCheckPending],
      ['prices', prSync],
      ['cleanup', galCleanup],
      ['token', mainCheckToken],
    ].forEach(function (step) {
      try {
        step[1]();
      } catch (e) {
        notifyError('run:' + step[0], e);
      }
    });
  });
}

// Run once by hand: replaces any existing triggers with a single 15-minute one.
function installTriggers() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'runScheduled') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('runScheduled').timeBased().everyMinutes(15).create();
}
