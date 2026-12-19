import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { messages, translate } from '../src/i18n.js';

const configSource = await readFile(new URL('../config/site.config.js.example', import.meta.url), 'utf8');
const { siteConfig } = await import(`data:text/javascript,${encodeURIComponent(configSource)}`);

test('all configured languages have the same message keys', () => {
  const englishKeys = Object.keys(messages.en).sort();
  for (const language of siteConfig.languages) {
    assert.ok(messages[language], `Missing catalog for ${language}`);
    assert.deepEqual(Object.keys(messages[language]).sort(), englishKeys);
  }
});

test('translates messages, interpolates values, and falls back to English', () => {
  assert.equal(translate('de', 'convert'), 'Konvertieren');
  assert.equal(translate('en', 'statusConverted', { count: 3 }), 'Converted 3 record(s).');
  assert.equal(translate('unknown', 'convert'), 'Convert');
  assert.equal(translate('en', 'missing.key'), 'missing.key');
});
