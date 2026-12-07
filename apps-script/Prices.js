// Google Sheet <-> data/prices.json.

var PR_PRICES_PATH = 'data/prices.json';
var PR_SHEET_NAME = 'Árak';
var PR_GUIDE_NAME = 'Útmutató';
// Sheets reads text starting with - + = @ as a formula; the leading apostrophe forces text.
var PR_HEADER = ['Csoport', 'Tétel', 'Ár', "'-tól"];
var PR_CHECKBOX_ROWS = 199; // D2:D200 get a checkbox
var PR_GUIDE = [
  'Tip-Top Tapik – árak',
  '',
  '• Az „Árak” lapon átírhatod az árakat, és az átírt árak 15 percen belül felkerülnek a weboldalra.',
  '• A „Cica” és az „Egyéb” csoporthoz új sort is felvehetsz: írd be a csoport nevét, a tétel nevét és az árat.',
  '• Az első 9 sor (Rövid szőrű, Hosszú szőrű, Trimmelés – mindhárom mérettel) fix. A csoport és a méret nevét ne írd át, és ne töröld a sorokat. Ha mégis hozzányúlsz, a táblázat figyelmeztet.',
  '• Az árat számmal írd, például 7000. A „7 000 Ft” és a „7.000” is jó.',
  '• Ha a „-tól” oszlopban pipa van, az oldalon „10 000 Ft-tól” jelenik meg. Ezt a „10000-tól” beírás is bekapcsolja.',
  '• Ha elírsz valamit (például betűvel írod ki az árat), az oldal nem változik, és e-mailt kapsz arról, melyik sorban van a hiba. Javítsd ki, és a következő ellenőrzésnél (15 percen belül) már jó lesz.',
];

// prices.json structure -> sheet rows [Csoport, Tétel, Ár, -tól]; inverse of parsePriceRows + pricesToJson.
function prPricesToRows(prices) {
  var rows = [];
  prices.sized.forEach(function (g) {
    g.prices.forEach(function (p, i) { rows.push([g.group, prices.sizes[i], p.amount, p.from]); });
  });
  prices.lists.forEach(function (g) {
    g.items.forEach(function (it) { rows.push([g.group, it.name, it.amount, it.from]); });
  });
  return rows;
}

function syncPrices() { cfgWithLock(prSync); }

function prSync() {
  var sheet = SpreadsheetApp.openById(cfgRequire('SHEET_ID')).getSheetByName(PR_SHEET_NAME);
  if (!sheet) throw new Error('Nincs „' + PR_SHEET_NAME + '” lap a táblázatban.');
  var parsed = parsePriceRows(sheet.getRange('A2:D').getValues());
  if (!parsed.ok) {
    var list = parsed.errors.map(function (e) { return '- ' + e; }).join('\n');
    var hash = cfgHash(parsed.errors.join('\n'));
    // Timi may be halfway through typing: report only an error seen on two runs in a row.
    var firstSight = cfgGet('LAST_PRICES_ERROR') !== hash;
    if (firstSight) {
      cfgSet('LAST_PRICES_ERROR', hash);
      return;
    }
    var text = 'Az árak nem frissültek a weboldalon, mert hibát találtam a táblázatban:\n' + list + '\n\nJavítsd ki a táblázatban, és a következő ellenőrzésnél újra megnézem.';
    notifyError('prices:' + hash, text, [CFG_BUSINESS_EMAIL], 'Hiba az ártáblázatban');
    notifyError('prices-dev:' + hash, text, [cfgGet('DEV_EMAIL')]);
    return;
  }
  if (cfgGet('LAST_PRICES_ERROR')) cfgSet('LAST_PRICES_ERROR', '');
  var json = pricesToJson(parsed.prices);
  var jsonHash = cfgHash(json);
  if (jsonHash === cfgGet('LAST_PRICES_HASH')) return;
  var remote = ghGetFile(PR_PRICES_PATH);
  if (!remote || remote.text !== json) {
    ghPutFile(PR_PRICES_PATH, json, remote ? remote.sha : null, 'Árak frissítése a táblázatból');
  }
  cfgSet('LAST_PRICES_HASH', jsonHash);
}

// One-off helper, run by hand from the editor. Creates the sheet and the temp Drive folder.
function setupSheet() {
  var existing = cfgGet('SHEET_ID');
  if (existing) {
    var opens = true;
    try { SpreadsheetApp.openById(existing); } catch (e) { opens = false; }
    if (opens) {
      Logger.log('A táblázat már létezik (SHEET_ID), nem csinálok semmit.');
      return;
    }
  }
  var file = ghGetFile(PR_PRICES_PATH);
  if (!file) throw new Error('Nem találom a(z) ' + PR_PRICES_PATH + ' fájlt a repóban.');
  var prices = JSON.parse(file.text);
  var rows = prPricesToRows(prices);

  var ss = SpreadsheetApp.create('Tip-Top Tapik – Árak');
  var guide = ss.getSheets()[0];
  guide.setName(PR_GUIDE_NAME);
  guide.setColumnWidth(1, 700);
  guide.getRange(1, 1, PR_GUIDE.length, 1).setValues(PR_GUIDE.map(function (t) { return [t]; })).setWrap(true);
  guide.getRange(1, 1, 1, 1).setFontWeight('bold');

  var sheet = ss.insertSheet(PR_SHEET_NAME);
  sheet.getRange(1, 1, 1, 4).setValues([PR_HEADER]).setFontWeight('bold');
  sheet.setFrozenRows(1);
  sheet.getRange(2, 1, rows.length, 4).setValues(rows);
  sheet.getRange(2, 4, PR_CHECKBOX_ROWS, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireCheckbox().build());
  var sizedRows = prices.sized.length * prices.sizes.length;
  sheet.getRange(2, 1, sizedRows, 2).protect().setWarningOnly(true).setDescription('Fix sorok: a csoport és a méret neve nem változtatható.');
  [160, 220, 100, 60].forEach(function (w, i) { sheet.setColumnWidth(i + 1, w); });

  cfgSet('SHEET_ID', ss.getId());
  if (!cfgGet('TEMP_FOLDER_ID')) cfgSet('TEMP_FOLDER_ID', DriveApp.createFolder('Tip-Top Tapik – ideiglenes képek').getId());
  Logger.log('Táblázat: ' + ss.getUrl());
}
