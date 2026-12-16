// Fake chrome.i18n for the preview and the tests: the real _locales files, read the way
// Chrome reads them (chosen language first, then English for any key it lacks, $name$
// placeholders filled from the substitutions).
//   __makeFakeI18n(lang, load)  load(lang) returns that language's parsed messages.json ({} if none)
(() => {
  window.__makeFakeI18n = (lang, load) => {
    const own = load(lang) || {};
    const en = lang === 'en' ? own : (load('en') || {});
    const getMessage = (key, subs) => {
      const m = own[key] || en[key];
      if (!m) return '';
      const list = subs == null ? [] : [].concat(subs);
      const ph = m.placeholders || {};
      return m.message.replace(/\$([A-Za-z0-9_@]+)\$/g, (all, name) => {
        const p = ph[name.toLowerCase()] || ph[name];
        if (!p) return all === '$$' ? '$' : all;
        const mm = /^\$(\d)$/.exec(p.content);
        return mm ? String(list[Number(mm[1]) - 1] ?? '') : p.content;
      });
    };
    return { getMessage, getUILanguage: () => lang.replace('_', '-') };
  };
})();
