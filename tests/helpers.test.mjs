import test from 'node:test';
import assert from 'node:assert/strict';
import { mapsLinks } from '../src/js/helpers.js';

test('mapsLinks builds google and apple URLs', () => {
  const l = mapsLinks('1156 Budapest, Páskomliget utca 19.');
  assert.equal(l.google, 'https://www.google.com/maps/search/?api=1&query=1156%20Budapest%2C%20P%C3%A1skomliget%20utca%2019.');
  assert.equal(l.apple, 'https://maps.apple.com/?q=1156%20Budapest%2C%20P%C3%A1skomliget%20utca%2019.');
});
