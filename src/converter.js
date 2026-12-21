import { parseInput } from './input-parser.js';
import { parseNbib } from './nbib-parser.js';
import { getFirstValue, getValues, parseRis } from './ris-parser.js';

export const OUTPUT_FORMATS = Object.freeze({
  BIBTEX: 'bibtex',
  BIBER: 'biber',
});

export const BIBER_DATE_FORMATS = Object.freeze({
  FULL: 'full',
  YEAR: 'year',
});

const ENTRY_TYPES = {
  bibtex: {
    JOUR: 'article',
    ABST: 'article',
    NEWS: 'article',
    MGZN: 'article',
    BOOK: 'book',
    PAMP: 'booklet',
    CHAP: 'inbook',
    CONF: 'inproceedings',
    CPAPER: 'inproceedings',
    INPR: 'inproceedings',
    THES: 'phdthesis',
    RPRT: 'techreport',
    UNPB: 'unpublished',
    STAND: 'manual',
    GEN: 'misc',
    SOUND: 'misc',
    MAP: 'misc',
    VIDEO: 'misc',
    CASE: 'misc',
    STAT: 'misc',
  },
  biber: {
    JOUR: 'article',
    ABST: 'article',
    NEWS: 'article',
    MGZN: 'article',
    BOOK: 'book',
    PAMP: 'book',
    CHAP: 'incollection',
    CONF: 'inproceedings',
    CPAPER: 'inproceedings',
    INPR: 'inproceedings',
    THES: 'thesis',
    RPRT: 'report',
    UNPB: 'unpublished',
    ELEC: 'online',
    WEB: 'online',
    ONLINE: 'online',
    ICOMM: 'online',
    BLOG: 'online',
    PAT: 'patent',
    STAND: 'manual',
    GEN: 'misc',
    SOUND: 'misc',
    MAP: 'misc',
    VIDEO: 'misc',
    CASE: 'legislation',
    STAT: 'legislation',
  },
};

const JOURNAL_TYPES = new Set(['JOUR', 'ABST', 'NEWS', 'MGZN']);
const BOOK_TITLE_TYPES = new Set(['CHAP', 'CONF', 'CPAPER', 'INPR']);
const THESIS_TYPES = new Set(['THES']);
const REPORT_TYPES = new Set(['RPRT']);
const ONLINE_TYPES = new Set(['ELEC', 'WEB', 'ONLINE', 'ICOMM', 'BLOG']);

const MAPPED_TAGS = new Set([
  'TY', 'ER',
  'AU', 'A1', 'A2', 'ED',
  'TI', 'T1', 'T2', 'T3', 'BT', 'ST', 'TT', 'CT',
  'JF', 'JO', 'J1', 'J2', 'JA',
  'PY', 'Y1', 'Y2', 'DA',
  'VO', 'VL', 'IS', 'SP', 'EP', 'NP',
  'ET', 'SE',
  'PB', 'PP', 'CY',
  'DO', 'UR', 'SN',
  'AB', 'N2', 'KW', 'LA', 'N1', 'M3',
  'DB', 'DP', 'OP', 'RN', 'RP',
]);

const SKIPPED_TAGS = new Set([
  'A3', 'A4', 'TA',
  'AN', 'CN', 'ID', 'LB', 'AD', 'AV',
  'B1', 'B2', 'CA', 'CP',
  'M1', 'M2', 'RI',
  'L1', 'L2', 'L3', 'L4', 'LK',
  'C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'C8',
  'U1', 'U2', 'U3', 'U4', 'U5',
]);

function clean(value) {
  return value.replace(/\s+/g, ' ').trim();
}

function cleanDoi(value) {
  return clean(value).replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '');
}

function first(record, ...tags) {
  return clean(getFirstValue(record, ...tags));
}

function all(record, ...tags) {
  return getValues(record, ...tags).map(clean).filter(Boolean);
}

function dateValue(raw) {
  const value = clean(raw);
  const match = value.match(/(\d{4})(?:[\/.-](\d{1,2}))?(?:[\/.-](\d{1,2}))?/);
  if (!match) {
    return { year: '', date: value };
  }

  const year = match[1];
  const month = match[2]?.padStart(2, '0') ?? '';
  const day = match[3]?.padStart(2, '0') ?? '';
  return {
    year,
    date: [year, month, day].filter(Boolean).join('-'),
  };
}

function pageRange(record) {
  const start = first(record, 'SP');
  const end = first(record, 'EP');
  if (start && end && start !== end) {
    return `${start}--${end}`;
  }
  return start || end;
}

export function formatPersonName(value) {
  const name = clean(value);
  if (!name) {
    return '';
  }
  if (name.includes(',')) {
    return name.split(',').map((part) => part.trim()).filter(Boolean).join(', ');
  }
  const parts = name.split(' ');
  if (parts.length === 1) {
    return name;
  }
  return `${parts.at(-1)}, ${parts.slice(0, -1).join(' ')}`;
}

function personList(record, ...tags) {
  return [...new Set(all(record, ...tags))].map(formatPersonName).filter(Boolean).join(' and ');
}

export function escapeBibtex(value) {
  const replacements = {
    '\\': '\\textbackslash{}',
    '&': '\\&',
    '%': '\\%',
    $: '\\$',
    '#': '\\#',
    _: '\\_',
    '{': '\\{',
    '}': '\\}',
    '~': '\\textasciitilde{}',
    '^': '\\textasciicircum{}',
  };
  return clean(value).replace(/[\\&%$#_{}~^]/g, (character) => replacements[character]);
}

function keyPart(value) {
  const part = value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  return part.charAt(0).toUpperCase() + part.slice(1);
}

export function createCitationKey(record, usedKeys = new Set()) {
  const author = first(record, 'AU', 'A1');
  const familyName = author.includes(',') ? author.split(',')[0] : author.split(' ').at(-1);
  const year = dateValue(first(record, 'PY', 'Y1', 'DA')).year || 'nd';
  const base = `${keyPart(familyName ?? '') || 'Reference'}${year}`;
  let key = base;
  let suffix = 2;
  while (usedKeys.has(key)) {
    key = `${base}-${suffix}`;
    suffix += 1;
  }
  usedKeys.add(key);
  return key;
}

function entryType(record, format) {
  return ENTRY_TYPES[format][record.type] ?? (format === 'biber' && ONLINE_TYPES.has(record.type) ? 'online' : 'misc');
}

function recordFields(record, format, biberDateFormat) {
  const biber = format === OUTPUT_FORMATS.BIBER;
  const fields = [];
  const add = (name, value) => {
    if (value) {
      fields.push([name, escapeBibtex(value)]);
    }
  };

  add('author', personList(record, 'AU', 'A1'));
  add('editor', personList(record, 'A2', 'ED'));
  add('title', first(record, 'TI', 'T1'));

  if (BOOK_TITLE_TYPES.has(record.type)) {
    add('booktitle', first(record, 'T2', 'BT', 'CT'));
  } else if (JOURNAL_TYPES.has(record.type)) {
    add(biber ? 'journaltitle' : 'journal', first(record, 'JF', 'JO', 'T2'));
  }

  const published = dateValue(first(record, 'PY', 'Y1', 'DA'));
  const biberDate = biberDateFormat === BIBER_DATE_FORMATS.YEAR
    ? published.year || published.date
    : published.date;
  add(biber ? 'date' : 'year', biber ? biberDate : published.year);
  add('volume', first(record, 'VO', 'VL'));
  add('number', first(record, 'IS'));
  add('pages', pageRange(record));
  add('edition', first(record, 'ET'));
  add('series', first(record, 'T3', 'SE'));

  const publisher = first(record, 'PB');
  if (THESIS_TYPES.has(record.type)) {
    add(biber ? 'institution' : 'school', publisher);
  } else if (REPORT_TYPES.has(record.type)) {
    add('institution', publisher);
  } else {
    add('publisher', publisher);
  }
  add(biber ? 'location' : 'address', first(record, 'PP', 'CY'));
  add('doi', cleanDoi(first(record, 'DO')));
  add('url', first(record, 'UR'));

  if (JOURNAL_TYPES.has(record.type)) {
    add('issn', first(record, 'SN'));
  } else {
    add('isbn', first(record, 'SN'));
  }

  add('abstract', first(record, 'AB', 'N2'));
  add('keywords', all(record, 'KW').join(', '));
  add('language', first(record, 'LA'));

  const notes = [...all(record, 'N1')];
  const db = first(record, 'DB');
  if (db) notes.push(`Database: ${db}`);
  const dp = first(record, 'DP');
  if (dp) notes.push(`Database provider: ${dp}`);
  const op = first(record, 'OP');
  if (op) notes.push(`Original publication: ${op}`);
  const rn = first(record, 'RN');
  if (rn) notes.push(rn);
  const rp = first(record, 'RP');
  if (rp) notes.push(`Reprint edition: ${rp}`);
  add('note', notes.join('; '));

  if (THESIS_TYPES.has(record.type) || REPORT_TYPES.has(record.type)) {
    add('type', first(record, 'M3'));
  }
  if (biber) {
    add('shorttitle', first(record, 'ST'));
    add('translatedtitle', first(record, 'TT'));
    add('shortjournal', first(record, 'J1', 'J2', 'JA'));
    add('pagetotal', first(record, 'NP'));
    add('urldate', dateValue(first(record, 'Y2')).date);
  }

  return fields;
}

export function convertRecords(records, options = {}) {
  const format = options.format ?? OUTPUT_FORMATS.BIBTEX;
  if (!Object.values(OUTPUT_FORMATS).includes(format)) {
    throw new RangeError(`Unsupported output format: ${format}`);
  }
  const biberDateFormat = options.biberDateFormat ?? BIBER_DATE_FORMATS.FULL;
  if (!Object.values(BIBER_DATE_FORMATS).includes(biberDateFormat)) {
    throw new RangeError(`Unsupported Biber date format: ${biberDateFormat}`);
  }

  const usedKeys = new Set();
  const entries = records.map((record) => {
    const key = createCitationKey(record, usedKeys);
    const fields = recordFields(record, format, biberDateFormat);
    const type = entryType(record, format);
    if (fields.length === 0) {
      return `@${type}{${key}}`;
    }
    const body = fields.map(([name, value]) => `  ${name} = {${value}}`).join(',\n');
    return `@${type}{${key},\n${body},\n}`;
  });

  return entries.length > 0 ? `${entries.join('\n\n')}\n` : '';
}

function findTagWarnings(records) {
  const warnings = [];
  records.forEach((record, recordIndex) => {
    const skippedTags = new Set();
    const unknownTags = new Set();
    record.fields.forEach((field) => {
      if (SKIPPED_TAGS.has(field.tag)) {
        skippedTags.add(field.tag);
      } else if (!MAPPED_TAGS.has(field.tag)) {
        unknownTags.add(field.tag);
      }
    });
    skippedTags.forEach((tag) => {
      warnings.push({
        key: 'infoSkippedTag',
        params: { tag, record: recordIndex + 1 },
      });
    });
    unknownTags.forEach((tag) => {
      warnings.push({
        key: 'warningUnknownTag',
        params: { tag, record: recordIndex + 1 },
      });
    });
  });
  return warnings;
}

function recordFingerprint(record) {
  const title = first(record, 'TI', 'T1').toLowerCase();
  const author = first(record, 'AU', 'A1').toLowerCase();
  const year = dateValue(first(record, 'PY', 'Y1', 'DA')).year;
  return `${author}|${title}|${year}`;
}

function findDuplicateWarnings(records) {
  const warnings = [];
  const seen = new Map();
  records.forEach((record, recordIndex) => {
    const fp = recordFingerprint(record);
    if (!fp.replace(/\|/g, '')) return;
    if (seen.has(fp)) {
      warnings.push({
        key: 'warningDuplicateRecord',
        params: { record: recordIndex + 1, first: seen.get(fp) + 1 },
      });
    } else {
      seen.set(fp, recordIndex);
    }
  });
  return warnings;
}

const DOI_PATTERN = /^10\.\d{4,9}\/\S+$/i;
const URL_PATTERN = /^https?:\/\/\S+$/i;

function findValidationWarnings(records) {
  const warnings = [];
  records.forEach((record, recordIndex) => {
    const doi = cleanDoi(first(record, 'DO'));
    if (doi && !DOI_PATTERN.test(doi)) {
      warnings.push({
        key: 'warningInvalidDoi',
        params: { record: recordIndex + 1, value: doi },
      });
    }
    const url = first(record, 'UR');
    if (url && !URL_PATTERN.test(url)) {
      warnings.push({
        key: 'warningInvalidUrl',
        params: { record: recordIndex + 1, value: url },
      });
    }
  });
  return warnings;
}

function convertParsedRecords(records, warnings, options, includeTagWarnings) {
  const output = convertRecords(records, options);
  const tagWarnings = includeTagWarnings ? findTagWarnings(records) : [];
  const duplicateWarnings = findDuplicateWarnings(records);
  const validationWarnings = findValidationWarnings(records);
  return {
    output,
    warnings: [...warnings, ...tagWarnings, ...duplicateWarnings, ...validationWarnings],
    recordCount: records.length,
  };
}

export function convertRis(source, options = {}) {
  const { records, warnings } = parseRis(source);
  return convertParsedRecords(records, warnings, options, true);
}

export function convertNbib(source, options = {}) {
  const { records, warnings } = parseNbib(source);
  return convertParsedRecords(records, warnings, options, false);
}

export function convertInput(source, options = {}) {
  const { format, records, warnings } = parseInput(source);
  return convertParsedRecords(records, warnings, options, format === 'ris');
}
