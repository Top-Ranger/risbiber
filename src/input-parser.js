import { parseNbib } from './nbib-parser.js';
import { parseRis } from './ris-parser.js';

export class InputParseError extends Error {
  constructor(message, key) {
    super(message);
    this.name = 'InputParseError';
    this.key = key;
  }
}

const RIS_RECORD_PATTERN = /^TY[ \t]{2}-[ \t]?(.*)$/;
const NBIB_RECORD_PATTERN = /^PMID *- ?(.*)$/;

function isNbibRecordStart(line) {
  return NBIB_RECORD_PATTERN.test(line) && line.indexOf('-') === 4;
}

function mixedInputError() {
  return new InputParseError(
    'Mixed RIS and NBIB input is not supported. Convert one format at a time.',
    'errorMixedInput',
  );
}

export function detectInputFormat(source) {
  if (typeof source !== 'string') {
    throw new TypeError('Input must be a string.');
  }

  let detected = '';
  const lines = source.replace(/^\uFEFF/, '').split(/\r\n?|\n/);
  lines.forEach((line) => {
    const isRis = RIS_RECORD_PATTERN.test(line);
    const isNbib = isNbibRecordStart(line);
    if ((isRis && detected === 'nbib') || (isNbib && detected === 'ris')) {
      throw mixedInputError();
    }
    if (isRis) {
      detected = 'ris';
    } else if (isNbib) {
      detected = 'nbib';
    }
  });

  if (!detected) {
    throw new InputParseError(
      'Could not detect RIS or NBIB input. RIS records start with TY; NBIB records start with PMID.',
      'errorUnknownInputFormat',
    );
  }
  return detected;
}

export function parseInput(source) {
  const format = detectInputFormat(source);
  const parsed = format === 'ris' ? parseRis(source) : parseNbib(source);
  return { format, ...parsed };
}
