export class RisParseError extends Error {
  constructor(message) {
    super(message);
    this.name = 'RisParseError';
  }
}

const TAG_PATTERN = /^([A-Z0-9]{2})[ \t]{2}-[ \t]?(.*)$/;

export function parseRis(source) {
  if (typeof source !== 'string') {
    throw new TypeError('RIS input must be a string.');
  }

  const lines = source.replace(/^\uFEFF/, '').split(/\r\n?|\n/);
  const records = [];
  const warnings = [];
  let current = null;
  let lastField = null;

  lines.forEach((line, index) => {
    const lineNumber = index + 1;
    const match = line.match(TAG_PATTERN);

    if (!match) {
      if (line.trim() && current && lastField) {
        lastField.value += `\n${line.trim()}`;
      } else if (line.trim() && !current) {
        warnings.push(`Line ${lineNumber}: ignored content outside a record.`);
      }
      return;
    }

    const [, tag, rawValue] = match;
    const value = rawValue.trim();

    if (tag === 'TY') {
      if (current) {
        warnings.push(`Line ${current.startLine}: record has no ER tag; closed at the next TY tag.`);
        records.push(current);
      }
      current = {
        type: (value || 'GEN').toUpperCase(),
        fields: [],
        startLine: lineNumber,
      };
      lastField = null;
      return;
    }

    if (tag === 'ER') {
      if (!current) {
        warnings.push(`Line ${lineNumber}: ignored ER tag outside a record.`);
        return;
      }
      records.push(current);
      current = null;
      lastField = null;
      return;
    }

    if (!current) {
      warnings.push(`Line ${lineNumber}: ignored ${tag} tag outside a record.`);
      return;
    }

    const field = { tag, value };
    current.fields.push(field);
    lastField = field;
  });

  if (current) {
    warnings.push(`Line ${current.startLine}: record has no ER tag; converted at end of input.`);
    records.push(current);
  }

  if (records.length === 0) {
    throw new RisParseError('No RIS records found. Input must contain TY and ER tags.');
  }

  return { records, warnings };
}

export function getValues(record, ...tags) {
  const wanted = new Set(tags);
  return record.fields
    .filter((field) => wanted.has(field.tag) && field.value.trim())
    .map((field) => field.value);
}

export function getFirstValue(record, ...tags) {
  for (const tag of tags) {
    const field = record.fields.find((candidate) => candidate.tag === tag && candidate.value.trim());
    if (field) {
      return field.value;
    }
  }
  return '';
}
