export class NbibParseError extends Error {
  constructor(message) {
    super(message);
    this.name = 'NbibParseError';
  }
}

const TAG_PATTERN = /^([A-Z0-9]{1,4}) *- ?(.*)$/;
const MONTHS = {
  jan: '01',
  january: '01',
  feb: '02',
  february: '02',
  mar: '03',
  march: '03',
  apr: '04',
  april: '04',
  may: '05',
  jun: '06',
  june: '06',
  jul: '07',
  july: '07',
  aug: '08',
  august: '08',
  sep: '09',
  sept: '09',
  september: '09',
  oct: '10',
  october: '10',
  nov: '11',
  november: '11',
  dec: '12',
  december: '12',
};

const MAPPED_TAGS = new Set([
  'PMID', 'PMC', 'FAU', 'AU', 'TI', 'TT', 'JT', 'TA',
  'DP', 'DEP', 'VI', 'IP', 'PG', 'AID', 'LID', 'IS',
  'AB', 'OT', 'LA', 'PL', 'PT',
]);

const SKIPPED_TAGS = new Set([
  'AD', 'AUID', 'BTI', 'CN', 'COIS', 'ED', 'FIR', 'GR',
  'IR', 'ISBN', 'MH', 'NM', 'PA', 'PS', 'PUBN', 'RN', 'SI',
]);

const IGNORED_TAGS = new Set([
  'OWN', 'STAT', 'DCOM', 'LR', 'JID', 'SB', 'OTO', 'EDAT',
  'MHDA', 'PMCR', 'CRDT', 'PHST', 'PST', 'SO',
]);

function clean(value) {
  return value.replace(/\s+/g, ' ').trim();
}

function values(record, tag) {
  return record.fields
    .filter((field) => field.tag === tag && field.value.trim())
    .map((field) => field.value);
}

function first(record, ...tags) {
  for (const tag of tags) {
    const field = record.fields.find((candidate) => candidate.tag === tag && candidate.value.trim());
    if (field) {
      return field.value;
    }
  }
  return '';
}

function add(fields, tag, value) {
  const cleaned = clean(value ?? '');
  if (cleaned) {
    fields.push({ tag, value: cleaned });
  }
}

function tokenize(source) {
  const lines = source.replace(/^\uFEFF/, '').split(/\r\n?|\n/);
  const records = [];
  const warnings = [];
  let current = null;
  let lastField = null;

  const finishRecord = () => {
    if (current) {
      records.push(current);
      current = null;
      lastField = null;
    }
  };

  lines.forEach((line, index) => {
    const lineNumber = index + 1;
    if (!line.trim()) {
      finishRecord();
      return;
    }

    const match = line.match(TAG_PATTERN);
    if (!match || line.indexOf('-') !== 4) {
      if (current && lastField && /^[ \t]/.test(line)) {
        lastField.value += `\n${line.trim()}`;
      } else {
        warnings.push(`Line ${lineNumber}: ignored content ${current ? 'inside' : 'outside'} a record.`);
      }
      return;
    }

    const [, tag, rawValue] = match;
    if (tag === 'PMID') {
      finishRecord();
    }
    if (!current) {
      current = { fields: [], startLine: lineNumber };
      if (tag !== 'PMID') {
        warnings.push(`Line ${lineNumber}: record has no PMID tag.`);
      }
    }

    const field = { tag, value: rawValue.trim() };
    current.fields.push(field);
    lastField = field;
  });

  finishRecord();
  if (records.length === 0) {
    throw new NbibParseError('No NBIB records found. Input must contain PMID tags.');
  }
  return { records, warnings };
}

function formatAbbreviatedAuthor(value) {
  const name = clean(value);
  if (name.includes(',')) {
    return name;
  }
  const match = name.match(/^(.+?)\s+([A-Z](?:[ -]?[A-Z]){0,3})$/);
  return match ? `${match[1]}, ${match[2].replace(/[ -]/g, '')}` : name;
}

function normalizeDate(value) {
  const cleaned = clean(value);
  const match = cleaned.match(/^(\d{4})(?:\s+([A-Za-z]+))?(?:\s+(\d{1,2}))?$/);
  if (!match) {
    return cleaned;
  }

  const [, year, monthName, day] = match;
  if (!monthName) {
    return year;
  }
  const month = MONTHS[monthName.toLowerCase()];
  if (!month) {
    return cleaned;
  }
  return [year, month, day?.padStart(2, '0')].filter(Boolean).join('/');
}

function normalizePages(value) {
  const cleaned = clean(value);
  const match = cleaned.match(/^(\S+)\s*[-–—]\s*(\S+)$/);
  if (!match) {
    return { start: cleaned, end: '' };
  }

  const start = match[1];
  let end = match[2];
  if (/^\d+$/.test(start) && /^\d+$/.test(end) && end.length < start.length && start.length <= 9) {
    const startNumber = Number(start);
    const endNumber = Number(end);
    const step = 10 ** end.length;
    const increments = Math.floor((startNumber - endNumber) / step) + 1;
    end = String(endNumber + increments * step);
  }
  return { start, end };
}

function extractDoi(candidates) {
  for (const candidate of candidates) {
    const match = clean(candidate).match(/^(.*?)\s*\[doi\]$/i);
    if (match?.[1]) {
      return match[1].trim();
    }
  }
  return '';
}

function selectIssn(candidates) {
  const entries = candidates.map((candidate) => {
    const cleaned = clean(candidate);
    const match = cleaned.match(/^(.*?)\s*\(([^)]+)\)$/);
    return {
      value: match ? clean(match[1]) : cleaned,
      qualifier: match ? match[2].toLowerCase() : '',
    };
  }).filter((entry) => entry.value);

  const selected = entries.find((entry) => entry.qualifier === 'linking')
    ?? entries.find((entry) => entry.qualifier === 'print')
    ?? entries.find((entry) => entry.qualifier === 'electronic')
    ?? entries[0];
  return selected?.value ?? '';
}

function normalizeRecord(record, recordIndex) {
  const fields = [];
  const fullAuthors = values(record, 'FAU');
  const authors = fullAuthors.length > 0
    ? fullAuthors
    : values(record, 'AU').map(formatAbbreviatedAuthor);
  authors.forEach((author) => add(fields, 'AU', author));

  add(fields, 'TI', first(record, 'TI'));
  add(fields, 'TT', first(record, 'TT'));
  add(fields, 'JF', first(record, 'JT'));
  add(fields, 'J1', first(record, 'TA'));
  add(fields, 'PY', normalizeDate(first(record, 'DP', 'DEP')));
  add(fields, 'VO', first(record, 'VI'));
  add(fields, 'IS', first(record, 'IP'));

  const pages = first(record, 'PG');
  if (pages) {
    const { start, end } = normalizePages(pages);
    add(fields, 'SP', start);
    add(fields, 'EP', end);
  }

  const doi = extractDoi(values(record, 'AID')) || extractDoi(values(record, 'LID'));
  add(fields, 'DO', doi);
  add(fields, 'SN', selectIssn(values(record, 'IS')));
  add(fields, 'AB', first(record, 'AB'));
  values(record, 'OT').forEach((keyword) => add(fields, 'KW', keyword));
  add(fields, 'LA', first(record, 'LA'));
  add(fields, 'PP', first(record, 'PL'));

  const pmid = first(record, 'PMID');
  if (pmid) {
    add(fields, 'N1', `PMID: ${clean(pmid)}`);
  }
  const pmc = first(record, 'PMC');
  if (pmc) {
    add(fields, 'N1', `PMCID: ${clean(pmc)}`);
  }
  values(record, 'PT').forEach((publicationType) => {
    add(fields, 'N1', `Publication type: ${clean(publicationType)}`);
  });

  const skippedTags = new Set();
  const unknownTags = new Set();
  record.fields.forEach(({ tag }) => {
    if (MAPPED_TAGS.has(tag) || IGNORED_TAGS.has(tag)) {
      return;
    }
    if (SKIPPED_TAGS.has(tag)) {
      skippedTags.add(tag);
    } else {
      unknownTags.add(tag);
    }
  });

  const warnings = [];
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

  return {
    record: { type: 'JOUR', fields, startLine: record.startLine },
    warnings,
  };
}

export function parseNbib(source) {
  if (typeof source !== 'string') {
    throw new TypeError('NBIB input must be a string.');
  }

  const { records, warnings } = tokenize(source);
  if (!records.some((record) => record.fields.some((field) => field.tag === 'PMID'))) {
    throw new NbibParseError('No NBIB records found. Input must contain PMID tags.');
  }
  const normalized = records.map(normalizeRecord);
  return {
    records: normalized.map((entry) => entry.record),
    warnings: [...warnings, ...normalized.flatMap((entry) => entry.warnings)],
  };
}
