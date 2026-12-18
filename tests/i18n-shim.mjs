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
  try {
    Object.defineProperty(window, 'chrome', {
      configurable: true,
      get() { return held; },
      set(v) { if (v && typeof v === 'object' && !v.i18n) v.i18n = i18n; held = v; },
    });
  } catch (_) {
    // Full Chromium builds (new headless and headed) define window.chrome as a
    // non-configurable, writable data property, so it cannot be wrapped; only the
    // headless shell, which has no window.chrome, takes the path above. Start it
    // empty, as the wrapper did, and give any later stub without its own i18n the
    // fake one through a hidden getter that answers only for the object currently
    // at window.chrome. Differences from the wrapper: the in-operator finds i18n
    // on every object, a stub's own i18n set to undefined stays undefined, and the
    // fake is not an own key (Object.keys and JSON of a stub leave it out).
    window.chrome = undefined;
    Object.defineProperty(Object.prototype, 'i18n', {
      configurable: true,
      enumerable: false,
      get() { return this === window.chrome ? i18n : undefined; },
      set(v) { Object.defineProperty(this, 'i18n', { value: v, writable: true, configurable: true, enumerable: true }); },
    });
  }
})();`;

export async function installI18n(ctx, lang = 'en') {
  await ctx.addInitScript({ content: i18nInit(lang) });
  return ctx;
}
