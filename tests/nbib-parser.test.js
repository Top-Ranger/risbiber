import test from 'node:test';
import assert from 'node:assert/strict';
import { convertNbib } from '../src/converter.js';
import { NbibParseError, parseNbib } from '../src/nbib-parser.js';
import { getFirstValue, getValues } from '../src/ris-parser.js';

const article = `PMID- 19214267\r
OWN - NLM\r
FAU - Hailikari, Telle\r
AU  - Hailikari T\r
FAU - Katajavuori, Nina\r
AU  - Katajavuori N\r
TI  - A title\r
      continued here\r
DP  - 2008 Oct 15\r
VI  - 72\r
IP  - 5\r
PG  - 113\r
JT  - Journal of Tests\r
TA  - J Test\r
IS  - 1553-6467 (Electronic)\r
IS  - 0002-9459 (Print)\r
IS  - 0002-9459 (Linking)\r
AB  - Abstract first\r
      abstract second\r
OT  - alpha\r
OT  - beta\r
LA  - eng\r
PL  - United States\r
PT  - Journal Article\r
PMC - PMC2630138\r
AID - ajpe113 [pii]\r
AID - 10.5688/aj7205113 [doi]\r
`;

test('parses CRLF, continuations, repeated fields, and common NBIB mappings', () => {
  const { records, warnings } = parseNbib(article);

  assert.equal(records.length, 1);
  assert.equal(records[0].type, 'JOUR');
  assert.deepEqual(getValues(records[0], 'AU'), ['Hailikari, Telle', 'Katajavuori, Nina']);
  assert.equal(getFirstValue(records[0], 'TI'), 'A title continued here');
  assert.equal(getFirstValue(records[0], 'PY'), '2008/10/15');
  assert.equal(getFirstValue(records[0], 'VO'), '72');
  assert.equal(getFirstValue(records[0], 'IS'), '5');
  assert.equal(getFirstValue(records[0], 'SP'), '113');
  assert.equal(getFirstValue(records[0], 'JF'), 'Journal of Tests');
  assert.equal(getFirstValue(records[0], 'J1'), 'J Test');
  assert.equal(getFirstValue(records[0], 'SN'), '0002-9459');
  assert.equal(getFirstValue(records[0], 'DO'), '10.5688/aj7205113');
  assert.equal(getFirstValue(records[0], 'AB'), 'Abstract first abstract second');
  assert.deepEqual(getValues(records[0], 'KW'), ['alpha', 'beta']);
  assert.deepEqual(getValues(records[0], 'N1'), [
    'PMID: 19214267',
    'PMCID: PMC2630138',
    'Publication type: Journal Article',
  ]);
  assert.deepEqual(warnings, []);
});

test('falls back to abbreviated authors and expands compressed page ranges', () => {
  const input = `PMID- 2
AU  - Smith JR
AU  - Van der Waals J
DP  - 2024 Mar 5
PG  - 436-44
LID - 10.1000/test [doi]
IS  - 1234-5678 (Electronic)`;
  const { records, warnings } = parseNbib(input);

  assert.deepEqual(getValues(records[0], 'AU'), ['Smith, JR', 'Van der Waals, J']);
  assert.equal(getFirstValue(records[0], 'PY'), '2024/03/05');
  assert.equal(getFirstValue(records[0], 'SP'), '436');
  assert.equal(getFirstValue(records[0], 'EP'), '444');
  assert.equal(getFirstValue(records[0], 'DO'), '10.1000/test');
  assert.equal(getFirstValue(records[0], 'SN'), '1234-5678');
  assert.deepEqual(warnings, []);
});

test('parses multiple records separated by blank lines or a new PMID', () => {
  const input = `PMID- 1
TI  - First

PMID- 2
TI  - Second
PMID- 3
TI  - Third`;
  const { records, warnings } = parseNbib(input);

  assert.equal(records.length, 3);
  assert.deepEqual(records.map((record) => getFirstValue(record, 'TI')), ['First', 'Second', 'Third']);
  assert.deepEqual(records.map((record) => record.startLine), [1, 4, 6]);
  assert.deepEqual(warnings, []);
});

test('warns about malformed content and deduplicates skipped and unknown tags', () => {
  const input = `TI  - No identifier
      continued

PMID- 2
AD  - Affiliation
AD  - Another affiliation
MH  - MeSH term
ZZZZ- Unknown
ZZZZ- Another unknown
not a tag`;
  const { records, warnings } = parseNbib(input);

  assert.equal(records.length, 2);
  assert.equal(getFirstValue(records[0], 'TI'), 'No identifier continued');
  const stringWarnings = warnings.filter((warning) => typeof warning === 'string');
  assert.equal(stringWarnings.length, 2);
  assert.match(stringWarnings[0], /Line 1: record has no PMID tag/);
  assert.match(stringWarnings[1], /Line 10: ignored content inside a record/);
  assert.deepEqual(
    warnings.filter((warning) => typeof warning === 'object').map((warning) => [warning.key, warning.params.tag, warning.params.record]),
    [
      ['infoSkippedTag', 'AD', 2],
      ['infoSkippedTag', 'MH', 2],
      ['warningUnknownTag', 'ZZZZ', 2],
    ],
  );
});

test('converts normalized NBIB records to BibTeX and biblatex', () => {
  const bibtex = convertNbib(article);
  assert.equal(bibtex.recordCount, 1);
  assert.match(bibtex.output, /^@article\{Hailikari2008,/);
  assert.match(bibtex.output, /author = \{Hailikari, Telle and Katajavuori, Nina\}/);
  assert.match(bibtex.output, /journal = \{Journal of Tests\}/);
  assert.match(bibtex.output, /year = \{2008\}/);
  assert.match(bibtex.output, /doi = \{10\.5688\/aj7205113\}/);
  assert.match(bibtex.output, /issn = \{0002-9459\}/);
  assert.match(bibtex.output, /note = \{PMID: 19214267; PMCID: PMC2630138; Publication type: Journal Article\}/);

  const biber = convertNbib(article, { format: 'biber' });
  assert.match(biber.output, /journaltitle = \{Journal of Tests\}/);
  assert.match(biber.output, /date = \{2008-10-15\}/);
  assert.match(biber.output, /shortjournal = \{J Test\}/);
  assert.match(biber.output, /location = \{United States\}/);
});

test('rejects input without NBIB records and non-string input', () => {
  assert.throws(() => parseNbib('just some text'), NbibParseError);
  assert.throws(() => parseNbib('TI  - No identifier'), NbibParseError);
  assert.throws(() => parseNbib(''), /No NBIB records/);
  assert.throws(() => parseNbib(null), TypeError);
});
