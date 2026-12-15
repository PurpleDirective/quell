// Quell — one small i18n helper for every page Quell owns (popup, welcome).
// chrome.i18n picks the messages for the browser's own language and falls back
// to English (default_locale), so a missing translation shows English, not a
// blank. A missing KEY shows the key itself, which the i18n test catches.
//
//   t(key, subs)        a message ("$1", "$2" placeholders filled from subs)
//   tp(base, n, subs)   plural: base_one when n is 1, else base_other; $1 is
//                       n formatted for the language, further subs follow
//   num(n) / time(ms)   numbers and clock times in the browser's language
//   apply(root)         fills data-i18n="key" (text), data-i18n-rich="key"
//                       (text with **bold** and ~~italic~~) and
//                       data-i18n-attr="aria-label:key;title:key2" (attributes)

(() => {
  const g = globalThis;
  if (g.QuellI18n) return;
  const api = () => (g.chrome && g.chrome.i18n) || null;

  const t = (key, subs) => {
    try {
      const a = api();
      const m = a && a.getMessage(key, subs);
      return m || key;
    } catch (_) { return key; }
  };
  const lang = () => {
    try { const a = api(); return (a && a.getUILanguage && a.getUILanguage()) || 'en'; } catch (_) { return 'en'; }
  };
  const num = (n) => { try { return new Intl.NumberFormat(lang()).format(n); } catch (_) { return String(n); } };
  const time = (ms) => {
    try { return new Date(ms).toLocaleTimeString(lang(), { hour: 'numeric', minute: '2-digit' }); } catch (_) { return new Date(ms).toLocaleTimeString(); }
  };
  const tp = (base, n, subs = []) => t(base + (n === 1 ? '_one' : '_other'), [num(n), ...subs]);

  // **bold** and ~~italic~~ become <strong> and <em>, built as DOM nodes, never as HTML.
  function rich(el, text) {
    el.textContent = '';
    const re = /\*\*(.+?)\*\*|~~(.+?)~~/g;
    let last = 0, m;
    while ((m = re.exec(text))) {
      if (m.index > last) el.append(text.slice(last, m.index));
      const n = document.createElement(m[1] != null ? 'strong' : 'em');
      n.textContent = m[1] != null ? m[1] : m[2];
      el.append(n);
      last = re.lastIndex;
    }
    if (last < text.length) el.append(text.slice(last));
  }

  function apply(root = document) {
    for (const el of root.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
    for (const el of root.querySelectorAll('[data-i18n-rich]')) rich(el, t(el.dataset.i18nRich));
    for (const el of root.querySelectorAll('[data-i18n-attr]')) {
      for (const pair of el.dataset.i18nAttr.split(';')) {
        const [attr, key] = pair.split(':').map((x) => x.trim());
        if (attr && key) el.setAttribute(attr, t(key));
      }
    }
    if (root === document) {
      document.documentElement.lang = lang();
      const tk = document.documentElement.dataset.i18nTitle;
      if (tk) document.title = t(tk);
    }
  }

  g.QuellI18n = { t, tp, num, time, lang, rich, apply };
})();
