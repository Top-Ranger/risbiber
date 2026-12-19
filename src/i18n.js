import de from '../locales/de.js';
import en from '../locales/en.js';

export const messages = { en, de };

export function translate(language, key, replacements = {}) {
  const catalog = messages[language] ?? messages.en;
  const template = catalog[key] ?? messages.en[key] ?? key;
  return Object.entries(replacements).reduce(
    (text, [name, value]) => text.replaceAll(`{${name}}`, String(value)),
    template,
  );
}
