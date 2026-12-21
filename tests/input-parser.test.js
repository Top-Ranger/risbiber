import test from 'node:test';
import assert from 'node:assert/strict';
import { convertInput } from '../src/converter.js';
import { detectInputFormat, InputParseError, parseInput } from '../src/input-parser.js';

const ris = `TY  - JOUR
AU  - Doe, Jane
TI  - RIS title
PY  - 2024
ER  -`;

const nbib = `PMID- 1
FAU - Doe, Jane
TI  - NBIB title
DP  - 2024 Jan 2`;

test('detects RIS and NBIB automatically', () => {
  assert.equal(detectInputFormat(`\uFEFF${ris}`), 'ris');
  assert.equal(detectInputFormat(`\uFEFF${nbib}`), 'nbib');
  assert.equal(parseInput(ris).format, 'ris');
  assert.equal(parseInput(nbib).format, 'nbib');
  assert.equal(convertInput(ris).recordCount, 1);
  assert.equal(convertInput(nbib).recordCount, 1);
  assert.match(convertInput(ris).output, /RIS title/);
  assert.match(convertInput(nbib).output, /NBIB title/);
});

test('converts multiple NBIB entries in one text field with unique citation keys', () => {
  const input = `PMID- 1
FAU - Doe, Jane
TI  - First
DP  - 2024

PMID- 2
FAU - Doe, Jane
TI  - Second
DP  - 2024`;
  const result = convertInput(input);

  assert.equal(result.recordCount, 2);
  assert.match(result.output, /@article\{Doe2024,/);
  assert.match(result.output, /@article\{Doe2024-2,/);
  assert.match(result.output, /title = \{First\}/);
  assert.match(result.output, /title = \{Second\}/);
  assert.deepEqual(result.warnings, []);
});

test('rejects mixed RIS and NBIB input in either order', () => {
  for (const input of [`${ris}\n\n${nbib}`, `${nbib}\n\n${ris}`]) {
    assert.throws(() => convertInput(input), (error) => {
      assert.ok(error instanceof InputParseError);
      assert.equal(error.key, 'errorMixedInput');
      return true;
    });
  }
});

test('rejects unknown input and non-string input', () => {
  assert.throws(() => convertInput('just some text'), (error) => {
    assert.ok(error instanceof InputParseError);
    assert.equal(error.key, 'errorUnknownInputFormat');
    return true;
  });
  assert.throws(() => detectInputFormat(null), TypeError);
});
