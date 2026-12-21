import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BIBER_DATE_FORMATS,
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

test('emits only the publication year for Biber when requested', () => {
  const { output } = convertRis(article, {
    format: OUTPUT_FORMATS.BIBER,
    biberDateFormat: BIBER_DATE_FORMATS.YEAR,
  });

  assert.match(output, /date = \{2024\}/);
  assert.doesNotMatch(output, /date = \{2024-02-03\}/);
  assert.match(output, /urldate = \{2025-01-02\}/);
});

test('keeps BibTeX years unchanged when Biber year-only dates are requested', () => {
  const { output } = convertRis(article, {
    format: OUTPUT_FORMATS.BIBTEX,
    biberDateFormat: BIBER_DATE_FORMATS.YEAR,
  });

  assert.match(output, /year = \{2024\}/);
  assert.doesNotMatch(output, /date =/);
});

test('preserves an unparseable Biber publication date in year-only mode', () => {
  const input = 'TY  - JOUR\nTI  - Title\nPY  - unknown\nER  -';
  const { output } = convertRis(input, {
    format: OUTPUT_FORMATS.BIBER,
    biberDateFormat: BIBER_DATE_FORMATS.YEAR,
  });

  assert.match(output, /date = \{unknown\}/);
});

test('rejects unsupported Biber date formats', () => {
  assert.throws(() => convertRis(article, {
    format: OUTPUT_FORMATS.BIBER,
    biberDateFormat: 'month',
  }), RangeError);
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

test('does not warn for any mapped tags', () => {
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
ST  - Short title
TT  - Translated title
CT  - Conference title
JF  - Journal
JO  - Journal alt
J1  - J. Alt.
J2  - J. Alt. 2
JA  - JAlt
PY  - 2024
Y1  - 2024
Y2  - 2025/01/01
DA  - 2024/01/01
VO  - 1
VL  - 1
IS  - 2
SP  - 10
EP  - 20
NP  - 15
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
DB  - PubMed
DP  - NLM
OP  - Original pub
RN  - Research note
RP  - Reprint
ER  -`;
  const result = convertRis(input);

  const tagWarnings = result.warnings.filter((w) => typeof w === 'object');
  assert.equal(tagWarnings.length, 0);
});

test('emits infoSkippedTag for deliberately skipped tags', () => {
  const input = `TY  - JOUR
TI  - Title
A3  - Tertiary, Author
A4  - Subsidiary, Author
TA  - Translated, Author
AN  - 12345
CN  - QC301
ID  - ref-001
LB  - label
AD  - 123 Main St
AV  - Archive location
B1  - 1
B2  - 2
CA  - Caption
CP  - Content
M1  - 1
M2  - 2
RI  - Reviewed item
L1  - file.pdf
L2  - file2.pdf
L3  - related
L4  - figure
LK  - https://example.org/link
C1  - custom1
C2  - custom2
C3  - custom3
C4  - custom4
C5  - custom5
C6  - custom6
C7  - custom7
C8  - custom8
U1  - user1
U2  - user2
U3  - user3
U4  - user4
U5  - user5
ER  -`;
  const result = convertRis(input);

  const skippedWarnings = result.warnings.filter((w) => typeof w === 'object' && w.key === 'infoSkippedTag');
  const unknownWarnings = result.warnings.filter((w) => typeof w === 'object' && w.key === 'warningUnknownTag');

  assert.equal(unknownWarnings.length, 0);
  assert.equal(skippedWarnings.length, 34);

  const skippedTags = skippedWarnings.map((w) => w.params.tag).sort();
  assert.deepEqual(skippedTags, [
    'A3', 'A4', 'AD', 'AN', 'AV', 'B1', 'B2', 'C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'C8',
    'CA', 'CN', 'CP', 'ID', 'L1', 'L2', 'L3', 'L4', 'LB', 'LK', 'M1', 'M2', 'RI', 'TA',
    'U1', 'U2', 'U3', 'U4', 'U5',
  ].sort());

  for (const w of skippedWarnings) {
    assert.equal(w.params.record, 1);
  }
});

test('deduplicates repeated skipped tags within a record', () => {
  const input = `TY  - BOOK
TI  - Title
U1  - First
U1  - Second
C1  - Another
ER  -`;
  const result = convertRis(input);

  const skippedWarnings = result.warnings.filter((w) => typeof w === 'object' && w.key === 'infoSkippedTag');
  assert.equal(skippedWarnings.length, 2);
  assert.deepEqual(skippedWarnings.map((w) => w.params.tag).sort(), ['C1', 'U1']);
});

test('strips DOI URL prefixes from DO tag', () => {
  const prefixes = [
    'https://doi.org/10.1000/test',
    'https://dx.doi.org/10.1000/test',
    'http://doi.org/10.1000/test',
    'http://dx.doi.org/10.1000/test',
    'HTTPS://DOI.ORG/10.1000/test',
  ];

  for (const prefix of prefixes) {
    const input = `TY  - JOUR\nTI  - Title\nDO  - ${prefix}\nER  -`;
    const { output } = convertRis(input);
    assert.match(output, /doi = \{10\.1000\/test\}/, `Failed for prefix: ${prefix}`);
    assert.doesNotMatch(output, /doi\.org/, `Prefix not stripped for: ${prefix}`);
  }
});

test('keeps bare DOI unchanged', () => {
  const input = 'TY  - JOUR\nTI  - Title\nDO  - 10.1000/test\nER  -';
  const { output } = convertRis(input);
  assert.match(output, /doi = \{10\.1000\/test\}/);
});

test('maps VL as volume alias', () => {
  const input = 'TY  - JOUR\nTI  - Title\nVL  - 42\nER  -';
  const { output } = convertRis(input);
  assert.match(output, /volume = \{42\}/);
});

test('maps CT as booktitle for conference types', () => {
  const input = 'TY  - CONF\nTI  - Title\nCT  - Proceedings of Testing\nER  -';
  const { output } = convertRis(input);
  assert.match(output, /booktitle = \{Proceedings of Testing\}/);
});

test('maps DB, DP, OP, RN, RP into note field', () => {
  const input = `TY  - JOUR
TI  - Title
N1  - Existing note
DB  - PubMed
DP  - NLM
OP  - Originally published elsewhere
RN  - Research notes here
RP  - Reprint 2020
ER  -`;
  const { output } = convertRis(input);
  assert.match(output, /note = \{Existing note; Database: PubMed; Database provider: NLM; Original publication: Originally published elsewhere; Research notes here; Reprint edition: Reprint 2020\}/);
});

test('maps biblatex-only fields for biber format', () => {
  const input = `TY  - JOUR
TI  - Title
ST  - Short
TT  - Translated
J1  - J. Test
NP  - 25
ER  -`;
  const bibtex = convertRis(input, { format: 'bibtex' }).output;
  const biber = convertRis(input, { format: 'biber' }).output;

  assert.doesNotMatch(bibtex, /shorttitle/);
  assert.doesNotMatch(bibtex, /translatedtitle/);
  assert.doesNotMatch(bibtex, /shortjournal/);
  assert.doesNotMatch(bibtex, /pagetotal/);

  assert.match(biber, /shorttitle = \{Short\}/);
  assert.match(biber, /translatedtitle = \{Translated\}/);
  assert.match(biber, /shortjournal = \{J\. Test\}/);
  assert.match(biber, /pagetotal = \{25\}/);
});

test('maps additional RIS types: STAND, GEN, SOUND, MAP, VIDEO, CASE, STAT', () => {
  const records = [
    ['STAND', 'manual', 'manual'],
    ['GEN', 'misc', 'misc'],
    ['SOUND', 'misc', 'misc'],
    ['MAP', 'misc', 'misc'],
    ['VIDEO', 'misc', 'misc'],
    ['CASE', 'misc', 'legislation'],
    ['STAT', 'misc', 'legislation'],
  ];

  for (const [risType, bibtexType, biberType] of records) {
    const input = `TY  - ${risType}\nTI  - Title\nER  -`;
    const bibtex = convertRis(input, { format: 'bibtex' }).output;
    const biber = convertRis(input, { format: 'biber' }).output;
    assert.match(bibtex, new RegExp(`^@${bibtexType}\\{`), `${risType} bibtex`);
    assert.match(biber, new RegExp(`^@${biberType}\\{`), `${risType} biber`);
  }
});

test('warns about duplicate records with same author, title, and year', () => {
  const input = `TY  - JOUR
AU  - Doe, Jane
TI  - Same Title
PY  - 2024
ER  -
TY  - JOUR
AU  - Doe, Jane
TI  - Same Title
PY  - 2024
ER  -
TY  - JOUR
AU  - Smith, John
TI  - Different Title
PY  - 2024
ER  -`;
  const result = convertRis(input);
  const dupWarnings = result.warnings.filter((w) => typeof w === 'object' && w.key === 'warningDuplicateRecord');
  assert.equal(dupWarnings.length, 1);
  assert.deepEqual(dupWarnings[0].params, { record: 2, first: 1 });
});

test('does not warn about duplicates when year differs', () => {
  const input = `TY  - JOUR
AU  - Doe, Jane
TI  - Same Title
PY  - 2024
ER  -
TY  - JOUR
AU  - Doe, Jane
TI  - Same Title
PY  - 2025
ER  -`;
  const result = convertRis(input);
  const dupWarnings = result.warnings.filter((w) => typeof w === 'object' && w.key === 'warningDuplicateRecord');
  assert.equal(dupWarnings.length, 0);
});

test('does not warn about duplicates when author differs', () => {
  const input = `TY  - JOUR
AU  - Doe, Jane
TI  - Same Title
PY  - 2024
ER  -
TY  - JOUR
AU  - Smith, John
TI  - Same Title
PY  - 2024
ER  -`;
  const result = convertRis(input);
  const dupWarnings = result.warnings.filter((w) => typeof w === 'object' && w.key === 'warningDuplicateRecord');
  assert.equal(dupWarnings.length, 0);
});

test('warns about invalid DOI format', () => {
  const input = 'TY  - JOUR\nTI  - Title\nDO  - not-a-doi\nER  -';
  const result = convertRis(input);
  const doiWarnings = result.warnings.filter((w) => typeof w === 'object' && w.key === 'warningInvalidDoi');
  assert.equal(doiWarnings.length, 1);
  assert.deepEqual(doiWarnings[0].params, { record: 1, value: 'not-a-doi' });
});

test('does not warn about valid DOI format', () => {
  const input = 'TY  - JOUR\nTI  - Title\nDO  - 10.1000/test\nER  -';
  const result = convertRis(input);
  const doiWarnings = result.warnings.filter((w) => typeof w === 'object' && w.key === 'warningInvalidDoi');
  assert.equal(doiWarnings.length, 0);
});

test('warns about invalid URL format', () => {
  const input = 'TY  - JOUR\nTI  - Title\nUR  - ftp://example.org\nER  -';
  const result = convertRis(input);
  const urlWarnings = result.warnings.filter((w) => typeof w === 'object' && w.key === 'warningInvalidUrl');
  assert.equal(urlWarnings.length, 1);
  assert.deepEqual(urlWarnings[0].params, { record: 1, value: 'ftp://example.org' });
});

test('does not warn about valid URL format', () => {
  const input = 'TY  - JOUR\nTI  - Title\nUR  - https://example.org/page\nER  -';
  const result = convertRis(input);
  const urlWarnings = result.warnings.filter((w) => typeof w === 'object' && w.key === 'warningInvalidUrl');
  assert.equal(urlWarnings.length, 0);
});

test('warns about URL without scheme', () => {
  const input = 'TY  - JOUR\nTI  - Title\nUR  - example.org/page\nER  -';
  const result = convertRis(input);
  const urlWarnings = result.warnings.filter((w) => typeof w === 'object' && w.key === 'warningInvalidUrl');
  assert.equal(urlWarnings.length, 1);
});
