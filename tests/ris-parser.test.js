import test from 'node:test';
import assert from 'node:assert/strict';
import { getFirstValue, getValues, parseRis, RisParseError } from '../src/ris-parser.js';

test('parses CRLF input, repeated fields, and continuation lines', () => {
  const input = '\uFEFFTY  - JOUR\r\nAU  - Doe, Jane\r\nAU  - Smith, John\r\nTI  - A title\r\ncontinued here\r\nKW  - one\r\nKW  - two\r\nER  -\r\n';
  const { records, warnings } = parseRis(input);

  assert.equal(records.length, 1);
  assert.equal(records[0].type, 'JOUR');
  assert.deepEqual(getValues(records[0], 'AU'), ['Doe, Jane', 'Smith, John']);
  assert.deepEqual(getValues(records[0], 'KW'), ['one', 'two']);
  assert.equal(getFirstValue(records[0], 'TI'), 'A title\ncontinued here');
  assert.deepEqual(warnings, []);
});

test('uses tag priority for the first value', () => {
  const { records } = parseRis('TY  - JOUR\nY1  - 2020\nPY  - 2024\nER  -');
  assert.equal(getFirstValue(records[0], 'PY', 'Y1'), '2024');
});

test('parses multiple records and closes a missing ER at the next TY', () => {
  const input = 'TY  - BOOK\nTI  - First\nTY  - JOUR\nTI  - Second\nER  -';
  const { records, warnings } = parseRis(input);

  assert.equal(records.length, 2);
  assert.deepEqual(records.map((record) => record.type), ['BOOK', 'JOUR']);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /no ER tag/);
});

test('converts a final record with a warning when ER is missing', () => {
  const { records, warnings } = parseRis('TY  - GEN\nTI  - Unfinished');
  assert.equal(records.length, 1);
  assert.match(warnings[0], /end of input/);
});

test('reports content outside records without losing valid records', () => {
  const { records, warnings } = parseRis('not RIS\nTY  - GEN\nER  -\nER  -');
  assert.equal(records.length, 1);
  assert.equal(warnings.length, 2);
});

test('rejects input without records', () => {
  assert.throws(() => parseRis('just some text'), RisParseError);
  assert.throws(() => parseRis(''), /No RIS records/);
  assert.throws(() => parseRis(null), TypeError);
});
