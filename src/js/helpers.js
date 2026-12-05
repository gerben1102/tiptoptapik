// Browser ESM that Node also imports: no browser globals at module top level.
export function mapsLinks(address) {
  const q = encodeURIComponent(address);
  return {
    google: 'https://www.google.com/maps/search/?api=1&query=' + q,
    apple: 'https://maps.apple.com/?q=' + q,
  };
}

// iPadOS reports a "Macintosh" user agent, so Macs and iPads are both treated as Apple devices (spec 3.5).
export function isAppleDevice(userAgent) {
  return /iPhone|iPad|iPod|Macintosh|Mac OS X/.test(String(userAgent ?? ''));
}

export const LIMITS = { name: 100, contact: 150, dog: 150, message: 3000 };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^\+?[\d\s\-().\/]+$/;

function looksLikeContact(value) {
  if (EMAIL_RE.test(value)) return true;
  return PHONE_RE.test(value) && (value.match(/\d/g) || []).length >= 7;
}

// Same limits as the server (R9). Returns Hungarian, informal messages per field.
export function validateContact(d) {
  const v = (k) => String(d?.[k] ?? '').trim();
  const errors = {};
  const tooLong = (k) => `Legfeljebb ${LIMITS[k]} karakter lehet.`;

  if (!v('name')) errors.name = 'Add meg a neved.';
  else if (v('name').length > LIMITS.name) errors.name = tooLong('name');

  if (!v('contact')) errors.contact = 'Adj meg egy e-mail címet vagy telefonszámot.';
  else if (v('contact').length > LIMITS.contact) errors.contact = tooLong('contact');
  else if (!looksLikeContact(v('contact'))) errors.contact = 'Ez nem tűnik e-mail címnek vagy telefonszámnak.';

  if (v('dog').length > LIMITS.dog) errors.dog = tooLong('dog');

  if (!v('message')) errors.message = 'Írd meg, miben segíthetek.';
  else if (v('message').length > LIMITS.message) errors.message = tooLong('message');

  return { ok: Object.keys(errors).length === 0, errors };
}

export function buildMailto(to, d) {
  const v = (k) => String(d?.[k] ?? '').trim();
  const subject = `Időpontkérés – ${v('name')}`;
  const body = [
    `Név: ${v('name')}`,
    `E-mail vagy telefonszám: ${v('contact')}`,
    `Kutyus fajtája és mérete: ${v('dog')}`,
    '',
    v('message'),
  ].join('\n');
  return `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
