// Pure logic for the Tip-Top Tapik Apps Script project (no Google services here).
// Plain modern JS for the Apps Script V8 runtime: top-level functions, no modules.
// Constants carry a CORE_ prefix because every file shares one global scope.

var CORE_SIZES = ['Kis testű', 'Közepes testű', 'Nagy testű'];
var CORE_SIZED_GROUPS = ['Rövid szőrű', 'Hosszú szőrű', 'Trimmelés'];
var CORE_LIST_GROUPS = ['Cica', 'Egyéb'];
var CORE_LIMITS = { name: 100, contact: 150, dog: 150, message: 3000 };
var CORE_MIN_IMAGE_BYTES = 15000;
var CORE_MAX_IMAGE_BYTES = 40 * 1024 * 1024;
var CORE_CAPTION_MAX = 120;
var CORE_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
var CORE_IMAGE_EXT = /\.(jpe?g|png|webp|heic|heif)$/i;

function normalizeText(s) {
  return String(s == null ? '' : s).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
}

function isGallerySubject(subject) {
  return /(^|[^a-z0-9])galeria($|[^a-z0-9])/.test(normalizeText(subject)); // the whole word, not "galériában"
}

// ---- Gallery mail ----

var CORE_CUT_LINE = [
  /^\s*>/, // quoted reply
  /^\s*--\s*$/, // signature delimiter
  /^\s*-{3,}.*(forwarded message|továbbított üzenet).*-{3,}\s*$/i,
  /^\s*on\b.{0,200}\bwrote:\s*$/i,
  /(^|\s)írta:\s*$/i, // \b would not see í as a word character
  /^\s*begin forwarded message:?/i,
  /^\s*-{3,}\s*(original message|eredeti üzenet)\s*-{3,}\s*$/i,
  /^\s*(from|feladó):\s/i, // bare header block
];
var CORE_CUT_INLINE = [
  /iphone-ról küldve/i,
  /elküldve az? i(phone|pad)/i,
  /sent from my (iphone|ipad|android|samsung|galaxy|mobile|phone|smartphone|blackberry)/i,
  /sent from (mail|outlook) for (windows|ios|android)/i,
  /sent from yahoo mail/i,
  /samsung.{0,40}(készülékről|telefonról) küldve/i,
  /get outlook for (ios|android)/i,
  /outlook for (ios|android)(-ról)? letöltve/i,
  /outlook (ios|android)-ról letöltve/i,
  /android-ról küldve/i,
  /küldve (az? )?(iphone|ipad|android|samsung|telefon)/i,
];

var CORE_PLACEHOLDER = /^\s*\[(image|kép): [^\]]*\]\s*$/i;

function extractCaption(body) {
  var lines = String(body == null ? '' : body).replace(/\r\n?/g, '\n').split('\n');
  var kept = [];
  for (var i = 0; i < lines.length; i++) {
    var line = lines[i];
    if (CORE_PLACEHOLDER.test(line)) continue; // Gmail's "[image: IMG_1.jpg]" stand-ins
    var joined = line + ' ' + (lines[i + 1] || ''); // "On … wrote:" is often wrapped
    var cut = CORE_CUT_LINE.some(function (re) { return re.test(line); }) ||
      /^\s*on\b/i.test(line) && CORE_CUT_LINE[3].test(joined);
    if (cut) break;
    var inline = null;
    for (var j = 0; j < CORE_CUT_INLINE.length; j++) {
      var m = CORE_CUT_INLINE[j].exec(line);
      if (m && (inline === null || m.index < inline)) inline = m.index;
    }
    if (inline !== null) { kept.push(line.slice(0, inline)); break; }
    kept.push(line);
  }
  // first paragraph only, skipping leading blank lines
  var text = kept.join('\n').replace(/^\s+/, '').split(/\n\s*\n/)[0];
  text = text.replace(/\s+/g, ' ').trim();
  var chars = Array.from(text);
  if (chars.length <= CORE_CAPTION_MAX) return text;
  var head = chars.slice(0, CORE_CAPTION_MAX - 1);
  if (!/\s/.test(chars[CORE_CAPTION_MAX - 1])) {
    var sp = head.lastIndexOf(' ');
    if (sp > 0) head = head.slice(0, sp);
  }
  return head.join('').replace(/[\s,;:.\-–]+$/, '') + '…';
}

function selectGalleryAttachments(atts) {
  var accepted = [];
  var rejected = [];
  (atts || []).forEach(function (a) {
    var type = String(a.contentType || '').toLowerCase().split(';')[0].trim();
    var generic = type === '' || type === 'application/octet-stream';
    var isImage = CORE_IMAGE_TYPES.indexOf(type) !== -1 || (generic && CORE_IMAGE_EXT.test(String(a.name || '')));
    if (!isImage) { rejected.push({ name: a.name, reason: 'not-image' }); return; }
    if (a.size < CORE_MIN_IMAGE_BYTES) return; // tiny inline signature image: skipped silently
    if (a.size > CORE_MAX_IMAGE_BYTES) { rejected.push({ name: a.name, reason: 'too-large' }); return; }
    accepted.push(a);
  });
  return { accepted: accepted, rejected: rejected };
}

// ---- Prices ----

function parseAmount(v) {
  if (typeof v === 'number') return Number.isInteger(v) && v > 0 ? { amount: v, from: false } : null;
  if (typeof v !== 'string') return null;
  var s = normalizeText(v);
  var from = /-?\s*tol\s*$/.test(s);
  s = s.replace(/-?\s*tol\s*$/, '').replace(/\s*(ft|huf|forint)\s*$/, '').replace(/[.,]-$/, '');
  s = s.replace(/\s+/g, ''); // \s also covers U+00A0 and U+202F
  if (!/^\d+$/.test(s) && !/^\d{1,3}(\.\d{3})+$/.test(s)) return null;
  var amount = parseInt(s.replace(/\./g, ''), 10);
  return amount > 0 && Number.isSafeInteger(amount) ? { amount: amount, from: from } : null;
}

function coreIsBlank(c) { return c === '' || c == null || c === false; }

function coreCheckbox(c) {
  if (c === true) return true;
  return ['igen', 'x', 'true'].indexOf(normalizeText(c)) !== -1;
}

function coreCanonical(list, text) {
  var n = normalizeText(text);
  for (var i = 0; i < list.length; i++) if (normalizeText(list[i]) === n) return list[i];
  return null;
}

function parsePriceRows(rows) {
  if (!Array.isArray(rows)) return { ok: false, errors: ['A táblázat nem olvasható.'] };
  var errors = [];
  var sized = {}; // "group\0size" -> { amount, from } | true (seen, invalid)
  var seenAt = {};
  var lists = {};
  CORE_LIST_GROUPS.forEach(function (g) { lists[g] = []; });

  rows.forEach(function (r, i) {
    r = Array.isArray(r) ? r : [];
    if (r.every(coreIsBlank)) return;
    var where = (i + 2) + '. sor: ';
    var groupText = String(r[0] == null ? '' : r[0]).trim();
    var itemText = String(r[1] == null ? '' : r[1]).trim();
    var sizedGroup = coreCanonical(CORE_SIZED_GROUPS, groupText);
    var listGroup = coreCanonical(CORE_LIST_GROUPS, groupText);
    if (!sizedGroup && !listGroup) {
      errors.push(where + (groupText ? 'ismeretlen csoport: „' + groupText + '”.' : 'hiányzik a csoport neve.'));
      return;
    }
    var parsed = null;
    var priceOk = true;
    if (coreIsBlank(r[2]) || String(r[2]).trim() === '') {
      errors.push(where + 'hiányzik az ár.');
      priceOk = false;
    } else {
      parsed = parseAmount(r[2]);
      if (!parsed) {
        errors.push(where + 'az ár nem értelmezhető: „' + String(r[2]).trim() + '”. Írj számot, például 7000.');
        priceOk = false;
      }
    }
    var entry = priceOk ? { amount: parsed.amount, from: coreCheckbox(r[3]) || parsed.from } : null;
    if (sizedGroup) {
      var size = coreCanonical(CORE_SIZES, itemText);
      if (!size) {
        errors.push(where + 'ismeretlen méret: „' + itemText + '”. A(z) ' + sizedGroup + ' csoportban csak ' + CORE_SIZES.join(', ') + ' lehet.');
        return;
      }
      var key = sizedGroup + '\u0000' + size;
      if (seenAt[key]) { seenAt[key].push(i + 2); return; }
      seenAt[key] = [i + 2];
      sized[key] = entry || true;
    } else {
      if (!itemText) { errors.push(where + 'hiányzik a tétel neve.'); return; }
      if (entry) lists[listGroup].push({ name: itemText, amount: entry.amount, from: entry.from });
    }
  });

  CORE_SIZED_GROUPS.forEach(function (g) {
    CORE_SIZES.forEach(function (s) {
      var key = g + '\u0000' + s;
      var label = '„' + g + ' / ' + s + '”';
      if (!seenAt[key]) errors.push('Hiányzik a rögzített sor: ' + label + '.');
      else if (seenAt[key].length > 1) errors.push('A rögzített sor többször szerepel: ' + label + ' (' + seenAt[key].map(function (n) { return n + '.'; }).join(', ') + ' sor).');
    });
  });

  if (errors.length) return { ok: false, errors: errors };
  return {
    ok: true,
    prices: {
      sizes: CORE_SIZES.slice(),
      sized: CORE_SIZED_GROUPS.map(function (g) {
        return { group: g, prices: CORE_SIZES.map(function (s) { var e = sized[g + '\u0000' + s]; return { amount: e.amount, from: e.from }; }) };
      }),
      lists: CORE_LIST_GROUPS.map(function (g) { return { group: g, items: lists[g] }; }),
    },
  };
}

function pricesToJson(p) {
  return JSON.stringify({ sizes: p.sizes, sized: p.sized, lists: p.lists }, null, 2) + '\n';
}

// ---- Contact form ----

function validateContact(p) {
  var v = function (k) { return String(p && p[k] != null ? p[k] : '').trim(); };
  var clean = { name: v('name'), contact: v('contact'), dog: v('dog'), message: v('message') };
  if (v('website')) return { ok: false, spam: true, errors: {}, clean: clean };
  var errors = {};
  var tooLong = function (k) { return 'Legfeljebb ' + CORE_LIMITS[k] + ' karakter lehet.'; };
  if (!clean.name) errors.name = 'Add meg a neved.';
  else if (clean.name.length > CORE_LIMITS.name) errors.name = tooLong('name');
  if (!clean.contact) errors.contact = 'Adj meg egy e-mail címet vagy telefonszámot.';
  else if (clean.contact.length > CORE_LIMITS.contact) errors.contact = tooLong('contact');
  if (clean.dog.length > CORE_LIMITS.dog) errors.dog = tooLong('dog');
  if (!clean.message) errors.message = 'Írd meg, miben segíthetek.';
  else if (clean.message.length > CORE_LIMITS.message) errors.message = tooLong('message');
  return { ok: Object.keys(errors).length === 0, errors: errors, clean: clean };
}

function buildContactEmail(clean) {
  var contact = String(clean.contact || '').trim();
  var name = String(clean.name || '').replace(/\s+/g, ' ').trim();
  return {
    subject: 'Új üzenet a weboldalról – ' + name,
    body: [
      'Név: ' + clean.name,
      'E-mail vagy telefonszám: ' + clean.contact,
      'Kutyus fajtája és mérete: ' + (clean.dog || ''),
      '',
      clean.message,
    ].join('\n'),
    replyTo: /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(contact) ? contact : null,
  };
}

// ---- Misc ----

// FNV-1a, 32 bit. For stable ids and change detection only, not for security.
function fnv1a32(text) {
  var s = String(text);
  var h = 0x811c9dc5;
  for (var i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

function makeUploadId(dateIso, messageId, index) {
  var h = fnv1a32(String(messageId) + '#' + index);
  return String(dateIso).slice(0, 10) + '-' + (h & 0xffffff).toString(16).padStart(6, '0');
}

function galleryReply(kind, info) {
  info = info || {};
  var rejected = info.rejected || [];
  var lines = rejected.map(function (r) {
    return r.reason === 'too-large'
      ? '- ' + r.name + ': túl nagy a fájl, küldj egy kisebbet (legfeljebb 40 MB).'
      : '- ' + r.name + ': ez nem kép, küldd újra JPG-ként.';
  });
  var skipped = lines.length ? '\n\nEzeket nem tettem ki:\n' + lines.join('\n') : '';
  if (kind === 'published') {
    var n = info.count || 0;
    return {
      subject: 'Kint van az oldalon',
      body: 'Szia!\n\n' + (n === 1 ? 'Az 1 fotó' : 'A ' + n + ' fotó') + ' kint van az oldalon, a galériában hamarosan megjelenik.' + skipped + '\n\nKöszi!',
    };
  }
  var why;
  if (info.reason === 'nincs kép') why = 'Nem találtam fotót a levélben. Csatold a képet fotóként, és küldd el újra.';
  else if (rejected.length) why = 'Egyik csatolmányt sem tudtam kitenni az oldalra.';
  else why = 'Valami elakadt, szóltam a fejlesztőnek, hamarosan megnézi.';
  return {
    subject: 'Most nem sikerült kitenni a képet',
    body: 'Szia!\n\n' + why + skipped + '\n\nKöszi!',
  };
}

function shouldRemindToken(expiresIso, todayIso) {
  var day = function (s) { return Date.parse(String(s).slice(0, 10) + 'T00:00:00Z'); };
  var days = (day(expiresIso) - day(todayIso)) / 86400000;
  return isNaN(days) ? true : days <= 14; // unreadable date: better to remind than to stay silent
}

if (typeof module !== 'undefined') {
  module.exports = {
    normalizeText, isGallerySubject, extractCaption, selectGalleryAttachments, parseAmount,
    parsePriceRows, pricesToJson, validateContact, buildContactEmail, makeUploadId, galleryReply,
    shouldRemindToken, fnv1a32,
  };
}
