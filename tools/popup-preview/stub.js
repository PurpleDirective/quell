// Fake `chrome` for the popup preview. Loaded before popup.html's own scripts
// (serve.py adds it); the popup code itself is the real file, unchanged.
// The scenario comes from ?sc=<name> on the popup's address.
(() => {
  const q = new URLSearchParams(location.search);
  const sc = q.get('sc') || 'normal';

  const ITEMS = {
    youtube: [
      { id: 'a1', kind: 'ai-web', label: 'Ask YouTube button', detail: 'Hidden on this page' },
      { id: 'a2', kind: 'ai-web', label: 'Ask button', detail: 'Hidden on this page' },
      { id: 'c1', kind: 'cookie', label: 'Cookie banner', detail: 'Rejected optional cookies' },
    ],
    many: [
      { id: 'g1', kind: 'search', label: 'AI Overview', detail: 'Hidden on this page' },
      { id: 'g2', kind: 'search', label: 'AI Mode tab', detail: 'Hidden on this page' },
      { id: 'g3', kind: 'search', label: 'Gemini "Ask anything" box under the search bar, with a long name to test wrapping', detail: 'Hidden on this page' },
      { id: 'p1', kind: 'popup', label: 'Sign-up prompt', detail: 'Hidden on this page' },
      { id: 'p2', kind: 'popup', label: 'Chat widget', detail: 'Hidden on this page' },
    ],
  };
  // name: [tab address, settings overrides, items, AI scripts blocked]
  const SC = {
    normal: ['https://www.youtube.com/watch?v=x', {}, ITEMS.youtube, 0],
    many: ['https://www.google.com/search?q=egg', {}, ITEMS.many, 2],
    one: ['https://example.com/', {}, [{ id: 'o1', kind: 'search', label: 'AI Overview', detail: 'Google · hidden' }], 0],
    nothing: ['https://example.com/', {}, [], 0],
    off: ['https://www.youtube.com/', { enabled: false }, ITEMS.youtube, 0],
    paused: ['https://www.youtube.com/', { sitePauses: { 'www.youtube.com': { until: Date.now() + 3600e3 } }, aiAllowlist: ['www.youtube.com'], cookieAllowlist: ['www.youtube.com'], popupAllowlist: ['www.youtube.com'], aiWebAllowlist: ['www.youtube.com'] }, [], 0],
    'first-run': ['https://www.google.com/search?q=egg', { firstRunDone: false, cookieEnabled: false, popupsEnabled: false, aiWebOn: false, aiWebAccess: false, linksEnabled: false }, [], 0],
    'whats-new': ['https://www.youtube.com/', { whatsNewSeen: '0.7.2', cookieEnabled: false, popupsEnabled: false }, [], 0],
    'no-run': ['chrome://newtab/', {}, [], 0],
    'rows-off': ['https://www.youtube.com/', { aiEnabled: false, cookieEnabled: false, popupsEnabled: false, aiWebOn: false, linksEnabled: false }, [], 0],
    'no-access': ['https://www.youtube.com/', { cookieEnabled: false, popupsEnabled: false, aiWebAccess: false, linksEnabled: false }, [], 0, { noAccess: true }],
  };
  const [url, over, items0, net, flags = {}] = SC[sc] || SC.normal;
  const items = items0.map((i) => ({ ...i }));

  const ON = { enabled: true, aiEnabled: true, bingEnabled: true, cookieEnabled: true, popupsEnabled: true, aiWebOn: true, aiWebAccess: true,
    linksEnabled: true, firstRunDone: true, whatsNewSeen: '0.7.6', analytics: 'off', totalBlocked: 1284 };
  const data = { local: { ...ON, ...over }, sync: {}, session: { 'tab:7': items.length } };

  const listeners = [];
  const area = (name) => ({
    async get(keys) {
      const d = data[name];
      if (keys == null) return { ...d };
      if (typeof keys === 'string') return keys in d ? { [keys]: d[keys] } : {};
      if (Array.isArray(keys)) return Object.fromEntries(keys.filter((k) => k in d).map((k) => [k, d[k]]));
      return Object.fromEntries(Object.entries(keys).map(([k, v]) => [k, k in d ? d[k] : v]));
    },
    async set(obj) {
      const changes = {};
      for (const [k, v] of Object.entries(obj)) { changes[k] = { oldValue: data[name][k], newValue: v }; data[name][k] = v; }
      for (const f of listeners) try { f(changes, name); } catch (_) { /* ignore */ }
    },
    async remove(keys) { for (const k of [].concat(keys)) delete data[name][k]; },
    async getBytesInUse() { return 0; },
    QUOTA_BYTES_PER_ITEM: 8192,
  });
  const ev = () => ({ addListener() {}, removeListener() {}, hasListener() { return false; } });

  const host = /^https?:/.test(url) ? new URL(url).hostname : null;
  // ?lang=de shows the popup in German (any folder under extension/_locales).
  const lang = q.get('lang') || 'en';
  const loadLocale = (l) => {
    try { const x = new XMLHttpRequest(); x.open('GET', '/_locales/' + l + '/messages.json', false); x.send(); return x.status === 200 ? JSON.parse(x.responseText) : {}; } catch (_) { return {}; }
  };
  window.chrome = {
    i18n: window.__makeFakeI18n(lang, loadLocale),
    storage: { local: area('local'), sync: area('sync'), session: area('session'), onChanged: { addListener: (f) => listeners.push(f), removeListener() {} } },
    runtime: {
      id: 'quellpreview', getManifest: () => window.__MANIFEST, getURL: (p) => location.origin + '/' + String(p).replace(/^\//, ''),
      sendMessage: async () => undefined, onMessage: ev(), lastError: undefined,
    },
    permissions: {
      contains: async (p) => !(flags.noAccess && (p.origins || []).some((o) => o === '<all_urls>')),
      request: async () => { flags.noAccess = false; return true; },
      remove: async () => true,
    },
    tabs: {
      query: async () => [{ id: 7, url, active: true }],
      create: async (o) => { window.open(o.url, '_blank'); return {}; },
      getCurrent: async () => null,
      onUpdated: ev(), onRemoved: ev(),
      sendMessage: async (_id, m) => {
        if (!host) throw new Error('no receiver');
        if (m.type === 'where') return { host };
        if (m.type === 'quell:hidden:list') return { items: data.local.enabled ? items : [], active: [] };
        if (m.type === 'quell:links:status') return { cleaned: 2 };
        if (m.type === 'quell:hidden:peek') return { ok: true };
        if (m.type === 'quell:hidden:keep') { const it = items.find((i) => i.id === m.id); if (it) it.kept = !!m.keep; return { ok: true }; }
        return null;
      },
    },
    declarativeNetRequest: { getMatchedRules: async () => ({ rulesMatchedInfo: Array.from({ length: net }, () => ({ rule: { rulesetId: 'ai_web_chat' } })) }) },
    scripting: { executeScript: async () => [] },
    action: { setBadgeText() {} },
  };
})();
