import { BIBER_DATE_FORMATS, convertInput, OUTPUT_FORMATS } from './converter.js';
import { messages, translate } from './i18n.js';

let siteConfig;
let configMissing = false;
try {
  const configModule = await import('../config/site.config.js');
  siteConfig = configModule.siteConfig;
} catch {
  const configModule = await import('../config/site.config.example.js');
  siteConfig = configModule.siteConfig;
  configMissing = true;
}

const byId = (id) => document.getElementById(id);
const elements = {
  input: byId('ris-input'),
  output: byId('bib-output'),
  outputLabel: byId('output-label'),
  language: byId('language-select'),
  themeToggle: byId('theme-toggle'),
  themeLabel: byId('theme-label'),
  convert: byId('convert-button'),
  copy: byId('copy-button'),
  download: byId('download-button'),
  clear: byId('clear-button'),
  example: byId('example-button'),
  fileButton: byId('file-button'),
  fileInput: byId('file-input'),
  dropZone: byId('drop-zone'),
  dropOverlay: byId('drop-overlay'),
  status: byId('status'),
  warnings: byId('warnings'),
  warningsList: byId('warnings-list'),
  privacy: byId('privacy-button'),
  legal: byId('legal-button'),
  source: byId('source-link'),
  dialog: byId('info-dialog'),
  dialogTitle: byId('info-title'),
  dialogContent: byId('info-content'),
  dialogClose: byId('dialog-close'),
  formats: [...document.querySelectorAll('input[name="format"]')],
  biberDateOptions: byId('biber-date-options'),
  biberDateFormats: [...document.querySelectorAll('input[name="biber-date-format"]')],
};

const storage = {
  get(key) {
    try {
      return localStorage.getItem(`risbiber.${key}`);
    } catch {
      return null;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(`risbiber.${key}`, value);
    } catch {
      return undefined;
    }
    return undefined;
  },
};

const supportedLanguages = siteConfig.languages.filter((code) => messages[code]);
const validFormats = Object.values(OUTPUT_FORMATS);
const validBiberDateFormats = Object.values(BIBER_DATE_FORMATS);
const example = `TY  - JOUR
AU  - Doe, Jane
AU  - Smith, John
TI  - A practical guide to local reference conversion
JF  - Journal of Open Scholarship
PY  - 2025/03/14
VO  - 12
IS  - 2
SP  - 101
EP  - 118
DO  - 10.1000/example.2025
UR  - https://example.org/reference
KW  - references
KW  - privacy
ER  -`;

function isLanguage(value) {
  return supportedLanguages.includes(value);
}

function initialLanguage() {
  const saved = storage.get('language');
  if (isLanguage(saved)) {
    return saved;
  }
  const browserLanguage = navigator.language?.split('-')[0];
  if (isLanguage(browserLanguage)) {
    return browserLanguage;
  }
  return isLanguage(siteConfig.defaultLanguage) ? siteConfig.defaultLanguage : supportedLanguages[0];
}

function initialFormat() {
  const saved = storage.get('format');
  if (validFormats.includes(saved)) {
    return saved;
  }
  return validFormats.includes(siteConfig.defaultFormat) ? siteConfig.defaultFormat : OUTPUT_FORMATS.BIBTEX;
}

function initialBiberDateFormat() {
  return validBiberDateFormats.includes(siteConfig.defaultBiberDateFormat)
    ? siteConfig.defaultBiberDateFormat
    : BIBER_DATE_FORMATS.FULL;
}

function initialTheme() {
  const saved = storage.get('theme');
  if (saved === 'light' || saved === 'dark') {
    return saved;
  }
  if (siteConfig.defaultTheme === 'light' || siteConfig.defaultTheme === 'dark') {
    return siteConfig.defaultTheme;
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

let language = initialLanguage();
let format = initialFormat();
let biberDateFormat = initialBiberDateFormat();
let theme = initialTheme();
let conversionTimer;

function setStatus(message, isError = false) {
  elements.status.textContent = message;
  elements.status.classList.toggle('error', isError);
}

function updateFormatUI() {
  elements.outputLabel.textContent = translate(language, format === OUTPUT_FORMATS.BIBER ? 'outputLabelBiber' : 'outputLabel');
  elements.biberDateOptions.hidden = format !== OUTPUT_FORMATS.BIBER;
}

function applyTheme() {
  document.documentElement.dataset.theme = theme;
  const action = theme === 'dark' ? 'lightMode' : 'darkMode';
  elements.themeLabel.textContent = translate(language, action);
  elements.themeToggle.setAttribute('aria-label', translate(language, action));
  elements.themeToggle.setAttribute('aria-pressed', String(theme === 'dark'));
}

function configuredText(kind) {
  return siteConfig[kind]?.[language] || siteConfig[kind]?.[siteConfig.defaultLanguage] || siteConfig[kind]?.en || '';
}

function renderInfoButtons() {
  elements.privacy.hidden = !configuredText('privacyPolicy');
  elements.legal.hidden = !configuredText('legalNotice');
  elements.source.hidden = !siteConfig.sourceUrl;
  if (siteConfig.sourceUrl) {
    elements.source.href = siteConfig.sourceUrl;
  }
}

function applyLanguage() {
  document.documentElement.lang = language;
  document.title = `${translate(language, 'heading')} · risbiber`;
  document.querySelectorAll('[data-i18n]').forEach((element) => {
    element.textContent = translate(language, element.dataset.i18n);
  });
  elements.input.placeholder = translate(language, 'inputPlaceholder');
  elements.output.placeholder = translate(language, 'outputPlaceholder');
  elements.language.value = language;
  updateFormatUI();
  applyTheme();
  renderInfoButtons();
}

function renderWarnings(warnings) {
  const resolved = warnings.map((warning) => {
    if (typeof warning === 'string') {
      return warning;
    }
    return translate(language, warning.key, warning.params);
  });
  const visibleWarnings = configMissing ? [translate(language, 'configWarning'), ...resolved] : resolved;
  elements.warningsList.replaceChildren();
  elements.warnings.hidden = visibleWarnings.length === 0;
  visibleWarnings.forEach((warning) => {
    const item = document.createElement('li');
    item.textContent = warning;
    elements.warningsList.append(item);
  });
}

function convert() {
  window.clearTimeout(conversionTimer);
  if (!elements.input.value.trim()) {
    elements.output.value = '';
    renderWarnings([]);
    setStatus(translate(language, 'statusEmpty'));
    return false;
  }

  try {
    const result = convertInput(elements.input.value, { format, biberDateFormat });
    elements.output.value = result.output;
    renderWarnings(result.warnings);
    setStatus(translate(language, 'statusConverted', { count: result.recordCount }));
    return true;
  } catch (error) {
    elements.output.value = '';
    renderWarnings([]);
    const detail = error instanceof Error
      ? (error.key ? translate(language, error.key, error.params) : error.message)
      : String(error);
    setStatus(`${translate(language, 'statusError')} ${detail}`, true);
    return false;
  }
}

async function copyOutput() {
  if (!elements.output.value) {
    return;
  }
  try {
    if (!navigator.clipboard?.writeText) {
      throw new Error('Clipboard API unavailable');
    }
    await navigator.clipboard.writeText(elements.output.value);
    setStatus(translate(language, 'copied'));
  } catch {
    elements.output.focus();
    elements.output.select();
    const copied = document.execCommand?.('copy') ?? false;
    setStatus(translate(language, copied ? 'copied' : 'copyError'), !copied);
  }
}

function downloadOutput() {
  if (!elements.output.value) {
    return;
  }
  const blob = new Blob([elements.output.value], { type: 'application/x-bibtex;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `risbiber-${format}.bib`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
  setStatus(translate(language, 'downloaded'));
}

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const TEXT_EXTENSIONS = new Set(['ris', 'nbib', 'txt', 'text', 'md', 'csv', 'tsv', 'json', 'xml', 'bib']);
const TEXT_MIME_TYPES = new Set(['text/plain', 'text/ris', 'application/ris', 'application/x-ris', 'application/nbib', 'application/x-nbib', 'text/csv', 'text/tab-separated-values', 'application/json', 'application/xml', 'text/xml', 'application/x-bibtex', 'text/x-bibtex']);

function isTextFile(file) {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (TEXT_EXTENSIONS.has(ext)) return true;
  if (file.type && TEXT_MIME_TYPES.has(file.type)) return true;
  if (file.type?.startsWith('text/')) return true;
  if (!file.type && !ext) return true;
  return false;
}

async function loadFile(file) {
  if (!file) return;
  if (file.size > MAX_FILE_SIZE) {
    setStatus(translate(language, 'fileTooLarge'), true);
    return;
  }
  if (!isTextFile(file)) {
    setStatus(translate(language, 'fileWrongType', { name: file.name }), true);
    return;
  }
  try {
    const text = await file.text();
    if (text.includes('\0')) {
      setStatus(translate(language, 'fileWrongType', { name: file.name }), true);
      return;
    }
    elements.input.value = text;
    if (convert()) {
      setStatus(translate(language, 'fileLoaded', { name: file.name }));
    }
  } catch {
    setStatus(translate(language, 'fileError'), true);
  }
}

function handleDrop(event) {
  event.preventDefault();
  elements.dropZone.classList.remove('dragover');
  elements.dropOverlay.hidden = true;
  const file = event.dataTransfer?.files?.[0];
  if (file) loadFile(file);
}

function handleDragOver(event) {
  event.preventDefault();
  elements.dropZone.classList.add('dragover');
  elements.dropOverlay.hidden = false;
}

function handleDragLeave(event) {
  event.preventDefault();
  if (!elements.dropZone.contains(event.relatedTarget)) {
    elements.dropZone.classList.remove('dragover');
    elements.dropOverlay.hidden = true;
  }
}

function showInfo(kind) {
  const text = configuredText(kind);
  if (!text) {
    return;
  }
  elements.dialogTitle.textContent = translate(language, kind === 'privacyPolicy' ? 'privacy' : 'legal');
  elements.dialogContent.textContent = text;
  if (typeof elements.dialog.showModal === 'function') {
    elements.dialog.showModal();
  } else {
    elements.dialog.setAttribute('open', '');
  }
}

function closeInfo() {
  if (typeof elements.dialog.close === 'function') {
    elements.dialog.close();
  } else {
    elements.dialog.removeAttribute('open');
  }
}

supportedLanguages.forEach((code) => {
  const option = document.createElement('option');
  option.value = code;
  option.textContent = messages[code].languageName ?? code;
  elements.language.append(option);
});

elements.formats.forEach((input) => {
  input.checked = input.value === format;
  input.addEventListener('change', () => {
    if (!input.checked) {
      return;
    }
    format = input.value;
    storage.set('format', format);
    updateFormatUI();
    convert();
  });
});

elements.biberDateFormats.forEach((input) => {
  input.checked = input.value === biberDateFormat;
  input.addEventListener('change', () => {
    if (!input.checked) {
      return;
    }
    biberDateFormat = input.value;
    convert();
  });
});

elements.convert.addEventListener('click', convert);
elements.copy.addEventListener('click', copyOutput);
elements.download.addEventListener('click', downloadOutput);
elements.fileButton.addEventListener('click', () => elements.fileInput.click());
elements.fileInput.addEventListener('change', () => {
  loadFile(elements.fileInput.files?.[0]);
  elements.fileInput.value = '';
});
elements.dropZone.addEventListener('dragover', handleDragOver);
elements.dropZone.addEventListener('dragleave', handleDragLeave);
elements.dropZone.addEventListener('drop', handleDrop);
elements.clear.addEventListener('click', () => {
  elements.input.value = '';
  elements.output.value = '';
  renderWarnings([]);
  setStatus(translate(language, 'statusEmpty'));
  elements.input.focus();
});
elements.example.addEventListener('click', () => {
  elements.input.value = example;
  convert();
});
elements.input.addEventListener('input', () => {
  window.clearTimeout(conversionTimer);
  conversionTimer = window.setTimeout(convert, 150);
});
elements.language.addEventListener('change', () => {
  if (!isLanguage(elements.language.value)) {
    return;
  }
  language = elements.language.value;
  storage.set('language', language);
  applyLanguage();
  convert();
});
elements.themeToggle.addEventListener('click', () => {
  theme = theme === 'dark' ? 'light' : 'dark';
  storage.set('theme', theme);
  applyTheme();
});
elements.privacy.addEventListener('click', () => showInfo('privacyPolicy'));
elements.legal.addEventListener('click', () => showInfo('legalNotice'));
elements.dialogClose.addEventListener('click', closeInfo);
elements.dialog.addEventListener('click', (event) => {
  if (event.target === elements.dialog) {
    closeInfo();
  }
});

applyLanguage();
convert();
