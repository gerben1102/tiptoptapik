import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const SKIP = /\.(png|jpe?g|webp|gif|avif|ico|woff2?|ttf|otf|pdf)$/i;
const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8' })
  .split('\n').filter((f) => f && !SKIP.test(f));
const read = (f) => {
  try { return readFileSync(root + f, 'utf8'); } catch (e) {
    if (e.code === 'ENOENT') return ''; // listed by git but deleted in the working tree
    throw e;
  }
};

const TOKENS = [/ghp_[A-Za-z0-9]{36}/, /github_pat_[A-Za-z0-9_]{22,}/, /AKIA[0-9A-Z]{16}/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/];
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const allowed = (a) => {
  const [local, domain] = a.toLowerCase().split('@');
  if (domain === 'gmail.com' && (local === 'tiptoptapik' || local.startsWith('tiptoptapik+'))) return true;
  if (local === 'noreply') return true;
  return /^(example\.(com|org|net)|.*\.(example|test|invalid))$/.test(domain);
};

test('scans a non-trivial set of files', () => assert.ok(files.length > 3));

test('no tokens', () => {
  const bad = files.filter((f) => { const t = read(f); return TOKENS.some((re) => re.test(t)); });
  assert.deepEqual(bad, [], `token-like strings in: ${bad.join(', ')}`);
});

test('only allowed emails', () => {
  const bad = files.filter((f) => (read(f).match(EMAIL) || []).some((a) => !allowed(a)));
  assert.deepEqual(bad, [], `unexpected e-mail addresses in: ${bad.join(', ')}`);
});
