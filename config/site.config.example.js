// Operator configuration for risbiber.
//
// Editing this file (or your local config/site.config.js copy) is configuration,
// not a modification of the program under AGPL-3.0-or-later. The AGPL's copyleft
// obligations are not triggered by changing these values. See the "Configuration"
// and "License" sections of README.md for details.

export const siteConfig = {
  defaultLanguage: 'en',
  languages: ['en', 'de'],
  defaultFormat: 'bibtex',
  defaultBiberDateFormat: 'full',
  defaultTheme: 'system',
  sourceUrl: 'https://github.com/Top-Ranger/risbiber',
  privacyPolicy: {
    en: 'Risbiber runs entirely in your browser. RIS input and converted output are processed in memory and are not transmitted, logged, or saved by the application. Only your language, theme, and output-format preferences are stored in local storage. The included local server delivers static files and does not receive conversion data.',
    de: 'Risbiber läuft vollständig in Ihrem Browser. RIS-Eingaben und konvertierte Ausgaben werden im Arbeitsspeicher verarbeitet und von der Anwendung nicht übertragen, protokolliert oder gespeichert. Nur Sprach-, Design- und Ausgabeformat-Einstellungen werden im lokalen Speicher abgelegt. Der mitgelieferte lokale Server liefert statische Dateien und erhält keine Konvertierungsdaten.',
  },
  legalNotice: {
    en: '',
    de: '',
  },
};
