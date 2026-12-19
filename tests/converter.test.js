import test from 'node:test';
import assert from 'node:assert/strict';
import {
  convertRis,
  convertRecords,
  createCitationKey,
  escapeBibtex,
  formatPersonName,
  OUTPUT_FORMATS,
} from '../src/converter.js';
import { parseRis } from '../src/ris-parser.js';

const article = `TY  - JOUR
AU  - Doe, Jane
AU  - Smith, John
TI  - Research & development_2025
JF  - Journal of Tests
PY  - 2024/02/03
VO  - 12
IS  - 4
SP  - 10
EP  - 20
PB  - Example Publisher
PP  - Berlin
DO  - 10.1000/test
UR  - https://example.org/article
SN  - 1234-5678
AB  - An abstract
KW  - alpha
KW  - beta
LA  - en
N1  - A note
Y2  - 2025/01/02
ER  -`;

test('converts a journal record to traditional BibTeX', () => {
  const result = convertRis(article, { format: OUTPUT_FORMATS.BIBTEX });

  assert.equal(result.recordCount, 1);
  assert.deepEqual(result.warnings, []);
  assert.match(result.output, /^@article\{Doe2024,/);
  assert.match(result.output, /author = \{Doe, Jane and Smith, John\}/);
  assert.match(result.output, /title = \{Research \\& development\\_2025\}/);
  assert.match(result.output, /journal = \{Journal of Tests\}/);
  assert.match(result.output, /year = \{2024\}/);
  assert.match(result.output, /volume = \{12\}/);
  assert.match(result.output, /number = \{4\}/);
  assert.match(result.output, /pages = \{10--20\}/);
  assert.match(result.output, /publisher = \{Example Publisher\}/);
  assert.match(result.output, /address = \{Berlin\}/);
  assert.match(result.output, /doi = \{10\.1000\/test\}/);
  assert.match(result.output, /url = \{https:\/\/example\.org\/article\}/);
  assert.match(result.output, /issn = \{1234-5678\}/);
  assert.match(result.output, /abstract = \{An abstract\}/);
  assert.match(result.output, /keywords = \{alpha, beta\}/);
  assert.match(result.output, /language = \{en\}/);
  assert.match(result.output, /note = \{A note\}/);
  assert.doesNotMatch(result.output, /urldate/);
});

test('converts a journal record to biblatex fields for Biber', () => {
  const { output } = convertRis(article, { format: OUTPUT_FORMATS.BIBER });

  assert.match(output, /journaltitle = \{Journal of Tests\}/);
  assert.match(output, /date = \{2024-02-03\}/);
  assert.match(output, /location = \{Berlin\}/);
  assert.match(output, /urldate = \{2025-01-02\}/);
  assert.doesNotMatch(output, /journal =/);
  assert.doesNotMatch(output, /year =/);
  assert.doesNotMatch(output, /address =/);
});

test('maps book chapters, conferences, theses, reports, and online resources', () => {
  const records = [
    ['CHAP', 'inbook', 'incollection'],
    ['CONF', 'inproceedings', 'inproceedings'],
    ['THES', 'phdthesis', 'thesis'],
    ['RPRT', 'techreport', 'report'],
    ['ELEC', 'misc', 'online'],
    ['PAT', 'misc', 'patent'],
    ['UNKNOWN', 'misc', 'misc'],
  ];

  for (const [risType, bibtexType, biberType] of records) {
    const input = `TY  - ${risType}\nTI  - Title\nT2  - Container\nPB  - Organization\nM3  - Doctoral dissertation\nER  -`;
    const bibtex = convertRis(input, { format: 'bibtex' }).output;
    const biber = convertRis(input, { format: 'biber' }).output;
    assert.match(bibtex, new RegExp(`^@${bibtexType}\\{`), risType);
    assert.match(biber, new RegExp(`^@${biberType}\\{`), risType);
    if (risType === 'CHAP' || risType === 'CONF') {
      assert.match(bibtex, /booktitle = \{Container\}/);
    }
    if (risType === 'THES') {
      assert.match(bibtex, /school = \{Organization\}/);
      assert.match(biber, /institution = \{Organization\}/);
      assert.match(biber, /type = \{Doctoral dissertation\}/);
    }
    if (risType === 'RPRT') {
      assert.match(bibtex, /institution = \{Organization\}/);
    }
  }
});

test('generates readable, unique citation keys', () => {
  const input = `TY  - JOUR
AU  - Émile Durkheim
TI  - The Study of References
PY  - 2024
ER  -
TY  - JOUR
AU  - Émile Durkheim
TI  - The Study of References
PY  - 2024
ER  -`;
  const { records } = parseRis(input);
  const used = new Set();
  const first = createCitationKey(records[0], used);
  const second = createCitationKey(records[1], used);

  assert.equal(first, 'Durkheim2024');
  assert.equal(second, 'Durkheim2024-2');
  assert.match(convertRecords(records), /Durkheim2024/);
});

test('uses only the first author family name and year in citation keys', () => {
  const { records } = parseRis('TY  - JOUR\nAU  - Jane Doe\nAU  - John Smith\nTI  - A & B_test\nPY  - 2024\nER  -');
  assert.equal(createCitationKey(records[0]), 'Doe2024');
});

test('formats personal names and escapes BibTeX special characters', () => {
  assert.equal(formatPersonName('John Ronald Reuel Tolkien'), 'Tolkien, John Ronald Reuel');
  assert.equal(formatPersonName('Doe, Jane'), 'Doe, Jane');
  assert.equal(formatPersonName('Plato'), 'Plato');
  assert.equal(
    escapeBibtex('A&B%C$D#e_f{g}~^\\'),
    'A\\&B\\%C\\$D\\#e\\_f\\{g\\}\\textasciitilde{}\\textasciicircum{}\\textbackslash{}',
  );
});

test('separates multiple entries and supports a single page', () => {
  const input = 'TY  - BOOK\nTI  - First\nSP  - 7\nER  -\nTY  - BOOK\nTI  - Second\nER  -';
  const { output, recordCount } = convertRis(input);
  assert.equal(recordCount, 2);
  assert.match(output, /pages = \{7\}/);
  assert.match(output, /\}\n\n@book\{/);
});

test('rejects unsupported output formats', () => {
  assert.throws(() => convertRis(article, { format: 'xml' }), RangeError);
});

test('warns about unknown tags without dropping known fields', () => {
  const input = `TY  - JOUR
AU  - Doe, Jane
TI  - A title
ZZ  - Unknown field
PY  - 2024
ER  -`;
  const result = convertRis(input);

  assert.equal(result.recordCount, 1);
  assert.match(result.output, /author = \{Doe, Jane\}/);
  assert.match(result.output, /title = \{A title\}/);
  assert.match(result.output, /year = \{2024\}/);
  assert.doesNotMatch(result.output, /ZZ/);
  assert.equal(result.warnings.length, 1);
  assert.deepEqual(result.warnings[0], {
    key: 'warningUnknownTag',
    params: { tag: 'ZZ', record: 1 },
  });
});

test('deduplicates repeated unknown tags within a record', () => {
  const input = `TY  - BOOK
TI  - Title
ZZ  - First
ZZ  - Second
YY  - Another
ER  -`;
  const result = convertRis(input);

  const unknownWarnings = result.warnings.filter((w) => typeof w === 'object' && w.key === 'warningUnknownTag');
  assert.equal(unknownWarnings.length, 2);
  assert.deepEqual(unknownWarnings.map((w) => w.params.tag).sort(), ['YY', 'ZZ']);
});

test('reports unknown tags across multiple records with correct indices', () => {
  const input = `TY  - JOUR
TI  - First
ZZ  - Unknown
ER  -
TY  - BOOK
TI  - Second
YY  - Also unknown
ER  -`;
  const result = convertRis(input);

  const unknownWarnings = result.warnings.filter((w) => typeof w === 'object' && w.key === 'warningUnknownTag');
  assert.equal(unknownWarnings.length, 2);
  assert.deepEqual(unknownWarnings[0].params, { tag: 'ZZ', record: 1 });
  assert.deepEqual(unknownWarnings[1].params, { tag: 'YY', record: 2 });
});

test('does not warn for any known tags', () => {
  const input = `TY  - JOUR
AU  - Doe, Jane
A1  - Smith, John
A2  - Editor, Ed
ED  - Editor Two
TI  - Title
T1  - Title alt
T2  - Container
T3  - Series
BT  - Book title
JF  - Journal
JO  - Journal alt
PY  - 2024
Y1  - 2024
Y2  - 2025/01/01
DA  - 2024/01/01
VO  - 1
IS  - 2
SP  - 10
EP  - 20
ET  - 2nd
SE  - Series alt
PB  - Publisher
PP  - Place
CY  - City
DO  - 10.1000/test
UR  - https://example.org
SN  - 1234-5678
AB  - Abstract
N2  - Abstract alt
KW  - keyword
LA  - en
N1  - Note
M3  - Type
ER  -`;
  const result = convertRis(input);

  const unknownWarnings = result.warnings.filter((w) => typeof w === 'object' && w.key === 'warningUnknownTag');
  assert.equal(unknownWarnings.length, 0);
});
