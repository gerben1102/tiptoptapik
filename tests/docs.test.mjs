import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const scriptDir = new URL('../apps-script/', import.meta.url);
const source = readdirSync(scriptDir).filter((f) => f.endsWith('.js')).map((f) => read(`../apps-script/${f}`)).join('\n');
const guide = read('../docs/beallitas.md');

const FUNCTIONS = ['setupSheet', 'installTriggers'];
const PROPERTIES = ['GITHUB_TOKEN', 'GITHUB_TOKEN_EXPIRES', 'DEV_EMAIL', 'GITHUB_REPO'];

for (const name of FUNCTIONS) {
  test(`beallitas.md mentions the function ${name}, and it exists in apps-script/`, () => {
    assert.ok(guide.includes(name), `${name} missing from docs/beallitas.md`);
    assert.ok(source.includes(`function ${name}(`), `function ${name}( missing from apps-script/`);
  });
}

for (const name of PROPERTIES) {
  test(`beallitas.md mentions the property ${name}, and it exists in apps-script/`, () => {
    assert.match(guide, new RegExp(`\\b${name}\\b`), `${name} missing from docs/beallitas.md`);
    assert.ok(source.includes(`'${name}'`), `'${name}' missing from apps-script/`);
  });
}

test('README has a "Kép törlése" section', () => {
  assert.match(read('../README.md'), /^#{1,6}\s+Kép törlése\s*$/m);
});
