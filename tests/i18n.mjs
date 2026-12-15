// Quell — localization suite. Static: every locale file is valid, complete, consistent and used.
// Rendered: the real popup (tools/popup-preview fakes chrome, incl. chrome.i18n for ?lang=xx) in every
// locale and state, checked for overflow, clipped text without a title, and raw keys on screen.
// Run:  node tests/i18n.mjs        QUELL_I18N_SHEET=/tmp/sheet.png also writes a contact sheet.
import { chromium } from 'playwright';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EXT = path.join(ROOT, 'extension');
const PREVIEW = path.join(ROOT, 'tools/popup-preview');
const LANGS = ['en', 'de', 'es', 'fr', 'it', 'ja', 'ko', 'nl', 'pl', 'pt_BR', 'hi'];
let passed = 0, failed = 0;
const ok = (cond, name) => { if (cond) { passed++; console.log(`  ✓ ${name}`); } else { failed++; console.log(`  ✗ FAIL ${name}`); } };
const read = (f) => readFileSync(path.join(ROOT, f), 'utf8');

// ------------------------------------------------------------------ static --
console.log('Locales: files, JSON, names, placeholders:');
const dirs = readdirSync(path.join(EXT, '_locales')).sort();
ok(JSON.stringify(dirs) === JSON.stringify([...LANGS].sort()), `exactly the eleven locales (${dirs.join(' ')})`);
const loc = {};
for (const l of LANGS) {
  let j = null;
  try { j = JSON.parse(read(`extension/_locales/${l}/messages.json`)); } catch (e) { /* reported below */ }
  ok(j && typeof j === 'object' && !Array.isArray(j), `${l}: valid JSON object`);
  loc[l] = j || {};
}
const en = loc.en;
const keys = Object.keys(en);
ok(keys.length > 250, `en has ${keys.length} messages`);
const nameRule = /^[A-Za-z0-9_@]+$/;
for (const l of LANGS) {
  const ks = Object.keys(loc[l]);
  ok(ks.every((k) => nameRule.test(k) && !k.startsWith('@@')), `${l}: every name is letters, digits, _ or @ (Chrome's rule)`);
  ok(new Set(ks.map((k) => k.toLowerCase())).size === ks.length, `${l}: no two names differ only by case (Chrome ignores case)`);
  ok(ks.every((k) => typeof loc[l][k].message === 'string' && loc[l][k].message.trim().length > 0), `${l}: every message is a non-empty string`);
}
for (const l of LANGS.filter((x) => x !== 'en')) {
  const miss = keys.filter((k) => !(k in loc[l])), extra = Object.keys(loc[l]).filter((k) => !(k in en));
  ok(!miss.length && !extra.length, `${l}: same keys as en (missing ${miss.slice(0, 4)} extra ${extra.slice(0, 4)})`);
}
const phNames = (m) => [...(m.message.match(/\$[A-Za-z0-9_@]+\$/g) || [])].map((x) => x.toLowerCase()).sort();
const phDef = (m) => JSON.stringify(Object.entries(m.placeholders || {}).map(([k, v]) => [k.toLowerCase(), v.content]).sort());
for (const l of LANGS) {
  let bad = [];
  for (const k of Object.keys(loc[l])) {
    const m = loc[l][k], e = en[k];
    const used = [...new Set(phNames(m))], defined = Object.keys(m.placeholders || {}).map((x) => `$${x.toLowerCase()}$`).sort();
    if (JSON.stringify(used) !== JSON.stringify(defined)) bad.push(`${k}: used ${used} defined ${defined}`);
    if (e && (JSON.stringify([...new Set(phNames(e))]) !== JSON.stringify(used) || phDef(e) !== phDef(m))) bad.push(`${k}: placeholders differ from en`);
  }
  ok(!bad.length, `${l}: placeholders defined, used and identical to en (${bad.slice(0, 3).join(' | ')})`);
}
for (const l of LANGS) {
  const ks = Object.keys(loc[l]);
  const lone = ks.filter((k) => /_one$/.test(k) && !(k.replace(/_one$/, '_other') in loc[l]));
  const lone2 = ks.filter((k) => /_other$/.test(k) && !(k.replace(/_other$/, '_one') in loc[l]));
  ok(!lone.length && !lone2.length, `${l}: every plural has both its _one and _other`);
}
ok(LANGS.every((l) => loc[l].extName.message.length <= 45), 'extName is within 45 characters in every locale (AMO, Opera)');
ok(LANGS.every((l) => loc[l].extDescription.message.length <= 132), 'extDescription is within 132 characters in every locale (Chrome Web Store)');
ok(LANGS.every((l) => loc[l].extName.message.includes('Quell') && /\bQuell\b/.test(loc[l].extDescription.message + loc[l].extName.message)), 'the name "Quell" stays untranslated');
ok(LANGS.every((l) => !/compliant/i.test(JSON.stringify(loc[l]))), 'no claim of being "compliant" in any locale');

console.log('Manifest and code use the keys:');
const manifest = JSON.parse(read('extension/manifest.json'));
ok(manifest.default_locale === 'en' && manifest.name === '__MSG_extName__' && manifest.description === '__MSG_extDescription__'
  && manifest.action.default_title === '__MSG_actionTitle__', 'manifest: default_locale en, name, description and action title are __MSG_ tokens');
for (const target of ['firefox', 'opera', 'chrome']) {
  const m = JSON.parse(execFileSync('python3', [path.join(ROOT, 'pipeline/make_manifest.py'), target]));
  ok(m.name === '__MSG_extName__' && m.default_locale === 'en' && m.description === '__MSG_extDescription__', `${target} manifest keeps the localized name, description and default locale`);
}
const srcFiles = ['extension/src/popup/popup.js', 'extension/src/popup/popup.html', 'extension/src/welcome/welcome.js', 'extension/src/welcome/welcome.html',
  'extension/src/shared/firstrun.js', 'extension/src/shared/affiliate.js', 'extension/manifest.json'];
const src = srcFiles.map(read).join('\n');
const used = new Set();
for (const m of src.matchAll(/\b(?:t|tp|I\.t|I\.tp|msg)\(\s*'([A-Za-z0-9_]+)'/g)) used.add(m[1]);
for (const m of src.matchAll(/data-i18n(?:-rich|-title)?="([A-Za-z0-9_]+)"/g)) used.add(m[1]);
for (const m of src.matchAll(/data-fr-upgrade-i18n="([A-Za-z0-9_]+)"/g)) used.add(m[1]);
for (const m of src.matchAll(/data-i18n-attr="([^"]+)"/g)) for (const p of m[1].split(';')) used.add(p.split(':')[1].trim());
for (const m of src.matchAll(/__MSG_([A-Za-z0-9_]+)__/g)) used.add(m[1]);
const isPlural = (b) => (b + '_one') in en && (b + '_other') in en;
const missing = [...used].filter((k) => !(k in en) && !isPlural(k));
ok(!missing.length, `every key the code asks for exists (${missing.join(', ')})`);
// A key counts as used when its name appears as a quoted word or attribute value in the sources.
const labelKeys = keys.filter((k) => k.startsWith('lbl_'));
const aiWeb = JSON.parse(read('pipeline/sources/ai-web.json'));
const slug = (x) => String(x).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
const STATIC_LABELS = ['AI feature', 'Copilot', 'Cookie banner', 'Chat widget', 'Pop-up', 'Sign-up prompt', 'AI answer', 'Search-bar sparkle', 'AI chip', 'Ask tab',
  'AI Overview', 'AI Mode', 'AI Mode tab', 'AI Mode follow-up box', 'People also ask answer', 'Gemini promo'];
const contentSrc = readdirSync(path.join(EXT, 'src/content')).map((f) => read(`extension/src/content/${f}`)).join('\n');
ok(STATIC_LABELS.every((l) => contentSrc.includes(`'${l}'`)), 'every built-in item label listed here still exists in the content scripts');
const labelSet = new Set([...STATIC_LABELS, ...aiWeb.cosmetic.map((c) => c.label)].map(slug));
const quoted = (k) => new RegExp(`[\\x27":;]${k}[\\x27":;]`).test(src);
const unused = keys.filter((k) => !k.startsWith('lbl_') && !used.has(k) && !quoted(k) && !(/_(one|other)$/.test(k) && (quoted(k.replace(/_(one|other)$/, '')) || used.has(k.replace(/_(one|other)$/, '')))));
ok(!unused.length, `no unused messages (${unused.join(', ')})`);
ok(labelKeys.every((k) => labelSet.has(k.slice(4))), `every lbl_ message is a label the popup can show (${labelKeys.filter((k) => !labelSet.has(k.slice(4))).join(', ')})`);
const leftEnglish = [...labelSet].filter((s) => !('lbl_' + s in en));
ok(!leftEnglish.length, `every item label has a message (still English: ${leftEnglish.join(', ') || 'none'})`);
ok(aiWeb.cosmetic.every((c) => c.label), 'every AI-on-websites rule carries a short label');
const rn = /lines:\s*\[([^\]]*)\]/.exec(read('extension/src/popup/popup.js'));
ok(rn && [...rn[1].matchAll(/'([a-z0-9_]+)'/g)].every((m) => m[1] in en), 'every line of the release notes is a message');
ok(!/textContent\s*=\s*'[A-Z][a-z]+ [a-z]/.test(read('extension/src/popup/popup.js')), 'popup.js sets no English sentence as text');
ok(!/content:\s*'(On|Off)'/.test(read('extension/src/popup/popup.css')), 'popup.css no longer carries On/Off as CSS content');

// ---------------------------------------------------------------- rendered --
console.log('Rendered popup, every locale and state:');
const server = createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  let p = decodeURIComponent(u.pathname);
  const send = (body, type) => { res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' }); res.end(body); };
  if (p === '/preview/i18n-fake.js') return send(readFileSync(path.join(PREVIEW, 'i18n-fake.js')), 'text/javascript');
  if (p === '/preview/stub.js') {
    const manifestJson = JSON.parse(read('extension/manifest.json'));
    return send(`window.__MANIFEST = ${JSON.stringify(manifestJson)};\n` + readFileSync(path.join(PREVIEW, 'stub.js'), 'utf8'), 'text/javascript');
  }
  const file = path.join(EXT, p);
  if (!file.startsWith(EXT) || !existsSync(file) || !require_isFile(file)) { res.writeHead(404); return res.end(); }
  let body = readFileSync(file);
  const type = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2', '.png': 'image/png' }[path.extname(file)] || 'application/octet-stream';
  if (p === '/src/popup/popup.html') body = body.toString().replace('<head>', '<head>\n<script src="/preview/i18n-fake.js"></script>\n<script src="/preview/stub.js"></script>');
  send(body, type);
});
function require_isFile(f) { try { return readFileSync(f) && true; } catch (_) { return false; } }
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ headless: true, ...(process.env.QUELL_HEADLESS_ONLY ? { channel: 'chromium' } : {}) });
const STATES = ['normal', 'off', 'paused', 'rows-off', 'whats-new', 'first-run', 'no-run'];
const KEYSET = new Set(keys);

// Everything measured in the page. Returns the problems found.
const inspect = () => {
  const out = [];
  const vis = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
  const root = document.querySelector('.popup');
  if (document.documentElement.scrollWidth > 361) out.push(`page is ${document.documentElement.scrollWidth}px wide`);
  for (const el of root.querySelectorAll('*')) {
    if (!vis(el) || el.closest('svg') || el.matches('.halo,.halo2,.sr,input')) continue;
    if (el.closest('[hidden]')) continue;
    const r = el.getBoundingClientRect();
    const name = (el.id ? '#' + el.id : el.className ? '.' + String(el.className).split(' ')[0] : el.tagName.toLowerCase()) + ' "' + (el.textContent || '').trim().slice(0, 24) + '"';
    if (r.right > 360.5 || r.left < -0.5) out.push(`${name} sticks out (${Math.round(r.left)}..${Math.round(r.right)})`);
    const cs = getComputedStyle(el);
    const clipsX = el.scrollWidth > el.clientWidth + 1 && cs.overflowX !== 'visible' && el.tagName !== 'MAIN' && !/^(UL|OL)$/.test(el.tagName);
    if (clipsX && !(el.getAttribute('title') || '').trim()) out.push(`${name} is cut off and has no title (${el.scrollWidth}>${el.clientWidth})`);
    const hasText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (hasText && el.scrollHeight > el.clientHeight + 2 && cs.overflowY !== 'visible' && el.tagName !== 'MAIN' && el.tagName !== 'BODY')
      out.push(`${name} text is cut off vertically (${el.scrollHeight}>${el.clientHeight})`);
  }
  const main = document.getElementById('main');
  if (main && !main.hidden && main.scrollWidth > main.clientWidth + 1) out.push(`main scrolls sideways (${main.scrollWidth}>${main.clientWidth})`);
  return out;
};
const rawKeys = (set) => {
  const found = [];
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) { const t = n.textContent.trim(); if (t && set.includes(t)) found.push(t); }
  for (const el of document.querySelectorAll('[aria-label],[title]')) for (const a of ['aria-label', 'title']) { const v = el.getAttribute(a); if (v && set.includes(v)) found.push(v); }
  return found;
};

const shots = {};
for (const lang of LANGS) {
  const problems = [];
  for (const state of STATES) {
    const pg = await browser.newPage({ viewport: { width: 360, height: 700 } });
    await pg.goto(`${base}/src/popup/popup.html?sc=${state}&lang=${lang}`);
    await pg.waitForTimeout(350);
    const pass = async (label) => {
      for (const p of await pg.evaluate(inspect)) problems.push(`${state}${label}: ${p}`);
      const raw = await pg.evaluate(rawKeys, keys);
      if (raw.length) problems.push(`${state}${label}: raw keys on screen ${raw.slice(0, 3)}`);
    };
    await pass('');
    if (state === 'normal') {
      if (lang === 'en' || true) shots[lang] = await pg.locator('.popup').screenshot();
      // Everything opened: the five groups' options, the site's own switches, the menu, the first item peeked.
      await pg.evaluate(async () => { for (const id of ['searchExpand', 'cookieExpand', 'popupExpand', 'linkExpand', 'aiWebExpand', 'siteMore']) document.getElementById(id).click(); });
      await pg.waitForTimeout(300);
      await pg.evaluate(() => { const b = document.getElementById('siteMenuBtn'); if (b && !b.hidden) b.click(); });
      await pass(' expanded');
      await pg.evaluate(() => { document.getElementById('gearBtn').click(); });
      await pg.waitForTimeout(100);
      await pg.evaluate(() => { document.getElementById('sentBtn2').click(); });
      await pass(' settings');
    }
    if (state === 'normal' || state === 'first-run') {
      // The dialogs: the breakage report and the master-switch confirm.
      if (state === 'normal') {
        await pg.evaluate(() => document.getElementById('gearBtn').getAttribute('aria-expanded') === 'true' && document.getElementById('gearBtn').click());
        await pg.evaluate(() => document.getElementById('reportBtn').click());
        await pg.waitForTimeout(150);
        for (const p of await pg.evaluate(() => { const d = document.getElementById('reportDlg'); const r = d.getBoundingClientRect(); const o = []; if (!d.open) o.push('report dialog did not open'); if (r.right > 360.5 || r.left < -0.5) o.push('report dialog sticks out'); if (d.scrollWidth > d.clientWidth + 1) o.push('report dialog scrolls sideways'); return o; })) problems.push(`report: ${p}`);
      }
    }
    await pg.close();
  }
  ok(!problems.length, `${lang}: no overflow, nothing cut off without a title, no raw keys (${problems.slice(0, 4).join(' | ')}${problems.length > 4 ? ` +${problems.length - 4} more` : ''})`);
}

console.log('Rendered popup: language, items, plurals:');
{
  const pg = await browser.newPage({ viewport: { width: 360, height: 700 } });
  await pg.goto(`${base}/src/popup/popup.html?sc=many&lang=de`);
  await pg.waitForTimeout(350);
  const t = await pg.evaluate(() => ({ lang: document.documentElement.lang, labels: [...document.querySelectorAll('.item b')].map((b) => b.textContent), head: document.getElementById('pageStatus').textContent, details: [...document.querySelectorAll('.item small')].map((s) => s.textContent) }));
  ok(t.lang === 'de', `the page language follows the browser (${t.lang})`);
  ok(t.labels.includes('KI-Übersicht') && t.labels.includes('Tab „KI-Modus“'), `item labels are translated (${t.labels.join(' | ')})`);
  ok(/Elemente/.test(t.head) && t.head.includes('7'), `plural "many" and the count (${t.head})`);
  await pg.close();
  const p1 = await browser.newPage({ viewport: { width: 360, height: 700 } });
  await p1.goto(`${base}/src/popup/popup.html?sc=one&lang=en`);
  await p1.waitForTimeout(300);
  ok(await p1.evaluate(() => /^Hid \d+ things? on this page\.$/.test(document.getElementById('pageStatus').textContent)), 'English headline has its plural form');
  await p1.close();
  const pn = await browser.newPage({ viewport: { width: 360, height: 700 } });
  await pn.goto(`${base}/src/popup/popup.html?sc=normal&lang=en`);
  await pn.waitForTimeout(300);
  const one = await pn.evaluate(() => { const I = window.QuellI18n; return [I.tp('hid_things', 1), I.tp('hid_things', 2), I.tp('hid_things', 1284), I.num(1284)]; });
  ok(one[0] === 'Hid 1 thing on this page.' && one[1] === 'Hid 2 things on this page.' && one[2] === 'Hid 1,284 things on this page.' && one[3] === '1,284', `one / many / grouped numbers (${one.join(' | ')})`);
  await pn.close();
  const pd = await browser.newPage({ viewport: { width: 360, height: 700 } });
  await pd.goto(`${base}/src/popup/popup.html?sc=normal&lang=de`);
  await pd.waitForTimeout(300);
  const de = await pd.evaluate(() => window.QuellI18n.num(1284));
  ok(de === '1.284', `numbers use the browser's language (de: ${de})`);
  await pd.close();
}

console.log('Accessibility: Quell off makes every feature switch read Off, saved choices stay:');
{
  const SW = ['aiEnabled', 'cookies', 'popups', 'links', 'aiWeb'];
  const state = (pg) => pg.evaluate((ids) => ids.map((id) => { const el = document.getElementById(id); return [el.checked, el.disabled, el.closest('.rs').querySelector('.fstate').textContent]; }), SW);
  const pg = await browser.newPage({ viewport: { width: 360, height: 700 } });
  await pg.goto(`${base}/src/popup/popup.html?sc=off&lang=en`);
  await pg.waitForTimeout(400);
  const off = await state(pg);
  ok(off.every(([c, d, t]) => c === false && d === true && t === 'Off'), `off: unchecked, disabled, text Off (${JSON.stringify(off)})`);
  const stored = await pg.evaluate(async () => chrome.storage.local.get(['aiEnabled', 'cookieEnabled', 'popupsEnabled', 'linksEnabled', 'aiWebOn']));
  ok(Object.values(stored).every((v) => v === true), `off: the saved settings are untouched (${JSON.stringify(stored)})`);
  await pg.evaluate(() => document.getElementById('enabled').click());
  await pg.waitForTimeout(500);
  const on = await state(pg);
  ok(on.every(([c, d, t]) => c === true && d === false && t === 'On'), `back on: every switch is checked again with its saved choice (${JSON.stringify(on)})`);
  await pg.close();
  const rows = await browser.newPage({ viewport: { width: 360, height: 700 } });
  await rows.goto(`${base}/src/popup/popup.html?sc=rows-off&lang=en`);
  await rows.waitForTimeout(400);
  const ro = await state(rows);
  ok(ro.slice(0, 4).every(([c, d, t]) => c === false && d === false && t === 'Off'), `rows off while Quell is on: unchecked, usable, Off (${JSON.stringify(ro)})`);
  await rows.close();
}

if (process.env.QUELL_I18N_SHEET) {
  const sheet = await browser.newPage({ viewport: { width: 1500, height: 900 } });
  const cells = LANGS.map((l) => `<figure><figcaption>${l}</figcaption><img src="data:image/png;base64,${shots[l].toString('base64')}"></figure>`).join('');
  await sheet.setContent(`<body style="margin:0;padding:16px;background:#0b1016;font:12px system-ui;color:#cfe0ee"><style>div{display:grid;grid-template-columns:repeat(6,360px);gap:14px}figure{margin:0}figcaption{font-weight:600;margin-bottom:4px}img{width:360px;border:1px solid #2c3d4e;border-radius:8px;display:block}</style><div>${cells}</div></body>`);
  await sheet.waitForTimeout(300);
  await sheet.screenshot({ path: process.env.QUELL_I18N_SHEET, fullPage: true });
  console.log(`  contact sheet: ${process.env.QUELL_I18N_SHEET}`);
}
await browser.close();
server.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
