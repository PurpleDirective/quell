// A fake chrome.i18n for tests that run the real popup/welcome code against a hand-made
// `chrome` object (plain http pages, no extension). It reads the real _locales files, so the
// text is what the extension shows. Installed once per browser context; a page that already
// has a real chrome.runtime (an extension page) is left alone.
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const FAKE_SRC = readFileSync(path.join(ROOT, 'tools/popup-preview/i18n-fake.js'), 'utf8');
export const localeData = (lang) => {
  const f = path.join(ROOT, 'extension/_locales', lang, 'messages.json');
  return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : {};
};

export const i18nInit = (lang = 'en') => `${FAKE_SRC};
(() => {
  if (window.chrome && window.chrome.runtime) return;
  const data = ${JSON.stringify({ en: localeData('en'), [lang]: localeData(lang) })};
  const i18n = window.__makeFakeI18n(${JSON.stringify(lang)}, (l) => data[l] || {});
  let held;
  Object.defineProperty(window, 'chrome', {
    configurable: true,
    get() { return held; },
    set(v) { if (v && typeof v === 'object' && !v.i18n) v.i18n = i18n; held = v; },
  });
})();`;

export async function installI18n(ctx, lang = 'en') {
  await ctx.addInitScript({ content: i18nInit(lang) });
  return ctx;
}
