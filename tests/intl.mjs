// Quell 0.7.7 — detection in the page's language (en de es fr it pt-BR pt-PT nl pl ja ko hi).
// Headless only. Local fixtures only (no live google.com / bing.com): each language's
// page is built from one template with that language's words swapped in.
//   A. Google: the AI answer, the AI Mode block, the AI Mode tab and the follow-up
//      box go; organic results (even ones titled with the same words), the search
//      box and the other tabs stay.
//   B. Bing News: the AI Mode tab goes by its words in each language.
//   C. Pop-ups: a localized sign-in, cart or checkout surface is kept; localized
//      newsletter and app nags are hidden.
//   D. Sign-up prompts: a localized sign-in wall is hidden; the same on a
//      localized login address stays.
//   E. DuckDuckGo / Brave / Yahoo: found by markup and address, not by an English word.
//   F. AI on websites: localized buttons, headings and separators.
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const EXT = process.env.QUELL_EXT || path.resolve(HERE, '..', 'extension');
let passed = 0, failed = 0;
const ok = (cond, name) => { if (cond) { passed++; console.log(`  ✓ ${name}`); } else { failed++; console.log(`  ✗ FAIL ${name}`); } };
const src = (f) => readFileSync(path.join(EXT, f), 'utf8');
const SETTINGS_SRC = src('src/shared/settings.js');
const COMMON_SRC = src('src/content/common.js');

const { ctx, sw } = await (async () => {
  const c = await chromium.launchPersistentContext('', {
    channel: 'chromium', headless: true,
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  });
  let w = c.serviceWorkers()[0];
  if (!w) w = await c.waitForEvent('serviceworker', { timeout: 20000 });
  return { ctx: c, sw: w };
})();
const set = (o) => sw.evaluate((s) => QuellSettings.set(s), o);

// What each language's page says. overview / mode / ask are Google's labels for its
// AI answer, AI Mode and the AI Mode follow-up box. login / cart / newsletter / app are
// ordinary phrases a site of that language uses.
const LANGS = {
  en: { overview: 'AI Overview', mode: 'AI Mode', ask: 'Ask anything', login: 'Please sign in to continue', cart: 'Your cart', checkout: 'Checkout', news: 'Subscribe to our newsletter', app: 'Open in the app', wall: 'Sign up to keep reading', loginPath: '/login', all: 'All' },
  de: { overview: 'Übersicht mit KI', mode: 'KI-Modus', ask: 'Alles fragen', login: 'Bitte melden Sie sich an, um fortzufahren', cart: 'Ihr Warenkorb', checkout: 'Zur Kasse', news: 'Jetzt zum Newsletter anmelden', app: 'App herunterladen', wall: 'Jetzt einloggen, um weiterzulesen', loginPath: '/anmelden', all: 'Alle' },
  es: { overview: 'Vista creada con IA', mode: 'Modo IA', ask: 'Pregunta lo que quieras', login: 'Inicia sesión para continuar', cart: 'Tu carrito', checkout: 'Resumen del pedido', news: 'Suscríbete a nuestro boletín', app: 'Abrir en la app', wall: 'Inicia sesión para seguir leyendo', loginPath: '/iniciar-sesion', all: 'Todo' },
  fr: { overview: 'Aperçu IA', mode: 'Mode IA', ask: "Posez n'importe quelle question", login: 'Connectez-vous pour continuer', cart: 'Votre panier', checkout: 'Récapitulatif de la commande', news: 'Inscrivez-vous à notre infolettre', app: "Ouvrir dans l'appli", wall: 'Connectez-vous pour continuer à lire', loginPath: '/connexion', all: 'Tous' },
  it: { overview: 'Panoramica IA', mode: 'Modalità IA', ask: 'Chiedi qualsiasi cosa', login: 'Accedi per continuare', cart: 'Il tuo carrello', checkout: 'Procedi al pagamento', news: 'Iscriviti alla newsletter', app: "Scarica l'app", wall: 'Accedi per continuare a leggere', loginPath: '/accedi', all: 'Tutti' },
  'pt-BR': { overview: 'Visão geral criada por IA', mode: 'Modo IA', ask: 'Pergunte o que quiser', login: 'Faça login para continuar', cart: 'Seu carrinho', checkout: 'Resumo do pedido', news: 'Assine nossa newsletter', app: 'Baixe o app', wall: 'Faça login para continuar lendo', loginPath: '/entrar', all: 'Tudo' },
  'pt-PT': { overview: 'Vista geral criada por IA', mode: 'Modo IA', ask: 'Pergunte o que quiser', login: 'Inicie sessão para continuar', cart: 'O seu cesto', checkout: 'Finalizar a compra', news: 'Subscreva a nossa newsletter', app: 'Descarregar a app', wall: 'Inicie sessão para continuar a ler', loginPath: '/entrar', all: 'Tudo' },
  nl: { overview: 'AI-overzicht', mode: 'AI-modus', ask: 'Vraag maar raak', login: 'Inloggen om door te gaan', cart: 'Je winkelwagen', checkout: 'Afrekenen', news: 'Schrijf je in voor onze nieuwsbrief', app: 'Download de app', wall: 'Inloggen om verder te lezen', loginPath: '/inloggen', all: 'Alles' },
  pl: { overview: 'Przegląd od AI', mode: 'Tryb AI', ask: 'Zapytaj o cokolwiek', login: 'Zaloguj się, aby kontynuować', cart: 'Twój koszyk', checkout: 'Podsumowanie zamówienia', news: 'Zapisz się do newslettera', app: 'Pobierz aplikację', wall: 'Zaloguj się, aby czytać dalej', loginPath: '/logowanie', all: 'Wszystko' },
  ja: { overview: 'AI による概要', mode: 'AI モード', ask: '何でも聞いてください', login: 'ログインして続ける', cart: 'カートを見る', checkout: 'ご注文内容', news: 'メルマガに登録', app: 'アプリで開く', wall: 'ログインして続きを読む', loginPath: '/ログイン', all: 'すべて' },
  ko: { overview: 'AI 개요', mode: 'AI 모드', ask: '무엇이든 물어보세요', login: '로그인하여 계속', cart: '장바구니', checkout: '주문 요약', news: '뉴스레터 구독', app: '앱에서 열기', wall: '로그인하고 계속 읽기', loginPath: '/로그인', all: '전체' },
  hi: { overview: 'एआई से खास जानकारी', mode: 'एआई मोड', ask: 'कुछ भी पूछें', login: 'जारी रखने के लिए साइन इन करें', cart: 'आपकी कार्ट', checkout: 'चेकआउट', news: 'न्यूज़लेटर सब्सक्राइब करें', app: 'ऐप में खोलें', wall: 'पढ़ना जारी रखने के लिए साइन इन करें', loginPath: '/लॉगिन', all: 'सभी' },
};
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const vis = (pg, id) => pg.evaluate((i) => { const e = document.getElementById(i); return !!e && e.getClientRects().length > 0 && getComputedStyle(e).display !== 'none'; }, id);
const stub = (st, extra = '') => `window.__state=${JSON.stringify(st)};window.__cbs=[];window.__sent=[];
  window.chrome={storage:{local:{get:async(d)=>({...d,...window.__state})},onChanged:{addListener:(f)=>window.__cbs.push(f)}},
    runtime:{id:'quell',sendMessage:async(m)=>{ if(m.type==='blocked'){window.__sent.push(m);return;} ${extra} }}};`;

// ---------------------------------------------------------------- A. Google --
console.log('Google in each language: AI hidden, organic never hidden:');
{
  await set({ enabled: true, aiEnabled: true, googleMode: 'hide', hideOverview: true, hideAiMode: true, hidePaa: false, hideGemini: true,
    firstRunDone: true, whatsNewSeen: '0.7.7', aiAllowlist: [], cookieAllowlist: [], popupAllowlist: [], aiWebAllowlist: [], sitePauses: {} });
  const page = (L) => `<!doctype html><html><head><meta charset="utf-8"><title>q</title></head><body>
    <form id="tsf"><textarea id="q" name="q" aria-label="Search">egg</textarea></form>
    <div id="hdtb"><div role="navigation"><div role="listitem" id="tab-all"><a href="/search?q=egg">${esc(L.all)}</a></div>
      <div role="listitem" id="tab-mode"><a id="mode-link" href="/search?q=egg&udm=50">${esc(L.mode)}</a></div></div></div>
    <div id="rcnt"><div id="center_col"><div id="rso">
      <div class="MjjYud" id="ai" data-hveid="1"><div><h2>${esc(L.overview)}</h2><p>Generated answer placeholder.</p></div></div>
      <div class="MjjYud" id="aimode" data-hveid="2"><div><div role="heading" aria-level="2">${esc(L.mode)}</div><p>Generated placeholder.</p></div></div>
      <div class="MjjYud" id="org1" data-hveid="3"><a href="https://example.com/1"><h3>${esc(L.overview)} erklärt</h3></a><div>Organic snippet one.</div></div>
      <div class="MjjYud" id="org2" data-hveid="4"><a href="https://example.com/2"><h3>${esc(L.mode)}</h3></a><div>Organic snippet two.</div></div>
      <div class="MjjYud" id="org3" data-hveid="5"><a href="https://example.com/3"><h3>Plain result</h3></a><div>Organic snippet three.</div></div>
    </div></div></div>
    <div id="askwrap"><div><textarea id="ask" aria-label="${esc(L.ask)}"></textarea></div></div></body></html>`;
  const open = async (L, enabled, url = 'https://www.google.com/search?q=egg') => {
    await set({ enabled });
    const pg = await ctx.newPage();
    await pg.setViewportSize({ width: 1280, height: 900 });
    await pg.route('https://www.google.com/search**', (r) => r.fulfill({ contentType: 'text/html', body: page(L) }));
    await pg.goto(url, { waitUntil: 'domcontentloaded' });
    await pg.waitForTimeout(1500);
    return pg;
  };
  {
    const pg = await open(LANGS.de, false);
    const all = await Promise.all(['ai', 'aimode', 'org1', 'org2', 'org3', 'tab-mode', 'ask'].map((i) => vis(pg, i)));
    ok(all.every(Boolean), 'Quell off: nothing in the German fixture is hidden (the fixture itself shows every block)');
    await pg.close();
  }
  for (const [code, L] of Object.entries(LANGS)) {
    const pg = await open(L, true);
    const v = Object.fromEntries(await Promise.all(['ai', 'aimode', 'org1', 'org2', 'org3', 'tab-all', 'tab-mode', 'ask', 'q'].map(async (i) => [i, await vis(pg, i)])));
    ok(!v.ai, `${code}: the AI answer labelled "${L.overview}" is hidden`);
    ok(!v.aimode, `${code}: the AI Mode block labelled "${L.mode}" is hidden`);
    ok(v.org1 && v.org2 && v.org3, `${code}: all organic results stay, including ones titled with the AI words`);
    ok(!v['tab-mode'] && v['tab-all'], `${code}: the AI Mode tab (found by its udm=50 address) goes, the other tab stays`);
    ok(!v.ask && v.q, `${code}: the AI Mode follow-up box "${L.ask}" is hidden, the search box stays`);
    await pg.close();
  }
  // The AI Mode tab needs no words at all: an icon-only tab goes by its address.
  {
    await set({ enabled: true });
    const pg = await ctx.newPage();
    await pg.route('https://www.google.com/search**', (r) => r.fulfill({ contentType: 'text/html', body: page({ ...LANGS.ja, mode: '' }) }));
    await pg.goto('https://www.google.com/search?q=egg', { waitUntil: 'domcontentloaded' });
    await pg.waitForTimeout(1200);
    ok(!(await vis(pg, 'tab-mode')) && await vis(pg, 'tab-all'), 'an AI Mode tab with no text is hidden by its udm=50 address alone');
    await pg.close();
  }
  // On an AI Mode page the follow-up box goes by position even when its label is in a language we do not know.
  {
    await set({ enabled: true });
    const pg = await open({ ...LANGS.en, ask: 'Frågor' }, true, 'https://www.google.com/search?q=egg&udm=50');
    ok(!(await vis(pg, 'ask')) && await vis(pg, 'q') && await vis(pg, 'org3'), 'udm=50: a follow-up box with an unknown label is hidden; the search box and results stay');
    await pg.close();
  }
  // A plain text box (not the follow-up box) on an ordinary results page stays.
  {
    const pg = await open({ ...LANGS.en, ask: 'Send feedback' }, true);
    ok(await vis(pg, 'ask'), 'an unrelated text box on a results page is not hidden');
    await pg.close();
  }
  // Organic traps (0.7.7 review): a translated label inside an organic result's
  // aria-label, or starting an organic non-link heading, must not hide it.
  for (const [code, word] of [['fr', 'Aperçu IA'], ['de', 'Übersicht mit KI'], ['it', 'Panoramica IA']]) {
    await set({ enabled: true });
    const trap = `<!doctype html><html><head><meta charset="utf-8"><title>q</title></head><body>
      <div id="rcnt"><div id="center_col"><div id="rso">
        <div class="MjjYud" id="t1" data-hveid="11"><a href="https://example.com/v" aria-label="${esc(word)} générative en 10 minutes"><h3>Vidéo</h3></a></div>
        <div class="MjjYud" id="t2" data-hveid="12"><div role="heading" aria-level="3">${esc(word)} : les bases</div><a href="https://example.com/b"><h3>Guide</h3></a></div>
      </div></div></div></body></html>`;
    const pg = await ctx.newPage();
    await pg.route('https://www.google.com/search**', (r) => r.fulfill({ contentType: 'text/html', body: trap }));
    await pg.goto('https://www.google.com/search?q=ia', { waitUntil: 'domcontentloaded' });
    await pg.waitForTimeout(1200);
    ok(await vis(pg, 't1') && await vis(pg, 't2'), `${code}: organic results whose aria-label or heading merely contains "${word}" stay`);
    await pg.close();
  }
  await set({ enabled: true });
}

// ---------------------------------------------------------------- B. Bing --
console.log('Bing News AI Mode tab in each language:');
{
  await set({ enabled: true, aiEnabled: true, bingMode: 'hide', hideBing: true, firstRunDone: true, whatsNewSeen: '0.7.7', aiAllowlist: [], sitePauses: {} });
  for (const [code, L] of Object.entries(LANGS)) {
    const pg = await ctx.newPage();
    const html = `<!doctype html><html><head><meta charset="utf-8"></head><body><header id="b_header"><nav><ul><li><a id="t-news" href="/news/search?q=x">News</a></li><li id="t-li"><a id="t-mode" href="#">${esc(L.mode.toUpperCase())}</a></li></ul></nav></header>
      <div id="algocore"><div class="news-card" id="story"><a href="https://example.com/s">${esc(L.mode)} in the news</a></div></div></body></html>`;
    await pg.route('https://www.bing.com/news/search**', (r) => r.fulfill({ contentType: 'text/html', body: html }));
    await pg.goto('https://www.bing.com/news/search?q=x', { waitUntil: 'domcontentloaded' });
    await pg.waitForTimeout(1200);
    ok(!(await vis(pg, 't-mode')) && await vis(pg, 't-news') && await vis(pg, 'story'), `${code}: the "${L.mode.toUpperCase()}" tab goes; the News tab and the story stay`);
    await pg.close();
  }
}

// ---------------------------------------------------------------- C. Pop-ups --
console.log('Pop-ups in each language: sign-in, cart and checkout kept; newsletter and app nags hidden:');
{
  const POPUPS = SETTINGS_SRC + '\n' + src('src/content/popups.js');
  const open = async (L) => {
    const pg = await ctx.newPage();
    await pg.setViewportSize({ width: 1100, height: 800 });
    const html = `<!doctype html><html><head><meta charset="utf-8"></head><body style="margin:0">
      <div id="page"><p>Placeholder page text that belongs to the site itself.</p></div>
      <div id="login" role="dialog" style="position:fixed;left:5%;top:5%;width:300px;background:#fff;padding:8px"><h2>${esc(L.login)}</h2><p>x</p></div>
      <div id="cart" role="dialog" style="position:fixed;left:40%;top:5%;width:300px;background:#fff;padding:8px"><h2>${esc(L.cart)}</h2><p>x</p></div>
      <div id="checkout" role="dialog" style="position:fixed;left:5%;top:50%;width:300px;background:#fff;padding:8px"><h2>${esc(L.checkout)}</h2><p>x</p></div>
      <div id="news" role="dialog" style="position:fixed;left:40%;top:50%;width:300px;background:#fff;padding:8px"><h2>${esc(L.news)}</h2><p>x</p></div>
      <div id="sitenews" style="position:fixed;left:75%;top:5%;width:200px;background:#fff;padding:8px">${esc(L.news)}</div>
      <div id="siteapp" style="position:fixed;left:75%;top:30%;width:200px;background:#fff;padding:8px">${esc(L.app)}</div>
      <div id="sitepromo" style="position:fixed;left:75%;top:55%;width:200px;background:#fff;padding:8px">Seasonal promotion placeholder</div>
      <div id="bar" style="width:100%;height:56px;display:flex;justify-content:space-between;background:#eee"><span>${esc(L.app)} · placeholder text</span><button aria-label="x" class="close-bar">×</button></div>
      <div id="barintl" style="width:100%;height:56px;display:flex;justify-content:space-between;background:#eee"><span>${esc(L.app)} · placeholder text</span><button aria-label="${esc({ de: 'Schließen', es: 'Cerrar', fr: 'Fermer', it: 'Chiudi', 'pt-BR': 'Fechar', 'pt-PT': 'Fechar', nl: 'Sluiten', pl: 'Zamknij', ja: '閉じる', ko: '닫기', hi: 'बंद करें', en: 'Close' }[L._code])}">k</button></div>
      </body></html>`;
    await pg.route('http://shop.test/**', (r) => r.fulfill({ contentType: 'text/html', body: html }));
    await pg.addInitScript({ content: stub({ enabled: true, popupsEnabled: true, hideNewsletters: true, hideChat: true, hideAppBanners: true }, `if(m.type==='popupRules') return {generic:['#login','#cart','#checkout','#news'],site:['#sitenews','#siteapp','#sitepromo']};`) + '\n' + POPUPS });
    await pg.goto('http://shop.test/');
    await pg.waitForTimeout(2200);
    return pg;
  };
  for (const [code, L0] of Object.entries(LANGS)) {
    const L = { ...L0, _code: code };
    const pg = await open(L);
    const v = Object.fromEntries(await Promise.all(['page', 'login', 'cart', 'checkout', 'news', 'sitenews', 'siteapp', 'sitepromo', 'bar', 'barintl'].map(async (i) => [i, await vis(pg, i)])));
    ok(v.page, `${code}: the page itself stays`);
    ok(v.login, `${code}: a sign-in dialog ("${L.login}") is kept`);
    ok(v.cart && v.checkout, `${code}: cart ("${L.cart}") and checkout ("${L.checkout}") dialogs are kept`);
    ok(!v.news, `${code}: a newsletter dialog ("${L.news}") is not mistaken for a sign-in and is hidden`);
    ok(!v.sitenews && !v.siteapp, `${code}: site-rule newsletter and app nags are recognised by their words and hidden`);
    ok(v.sitepromo, `${code}: a site-rule match with no nag in it stays`);
    ok(!v.bar && !v.barintl, `${code}: the "open in app" bar goes, with its × or its localized close control`);
    await pg.close();
  }
  // The same dialogs the other way round: a sign-in dialog that ALSO says newsletter-ish words is not ours to judge; password field keeps it in any language.
  {
    const pg = await ctx.newPage();
    const html = `<!doctype html><html><body><div id="page"><p>Placeholder page text.</p></div>
      <div id="de-login" role="dialog" style="position:fixed;left:10%;top:10%;width:300px;background:#fff"><h2>Anmelden</h2></div>
      <div id="de-news" role="dialog" style="position:fixed;left:50%;top:10%;width:300px;background:#fff"><h2>Newsletter anmelden</h2></div>
      <div id="pw" role="dialog" style="position:fixed;left:10%;top:50%;width:300px;background:#fff"><h2>x</h2><form action="/x"><input type="password"></form></div></body></html>`;
    await pg.route('http://de.test/**', (r) => r.fulfill({ contentType: 'text/html', body: html }));
    await pg.addInitScript({ content: stub({ enabled: true, popupsEnabled: true }, `if(m.type==='popupRules') return {generic:['#de-login','#de-news','#pw'],site:[]};`) + '\n' + POPUPS });
    await pg.goto('http://de.test/');
    await pg.waitForTimeout(1800);
    ok(await vis(pg, 'de-login') && !(await vis(pg, 'de-news')) && await vis(pg, 'pw'), 'de: "Anmelden" alone is a sign-in and stays; "Newsletter anmelden" is a newsletter and goes; a password form stays');
    await pg.close();
  }
  // English "application" is not an app (0.7.7 review): announcement and resume bars stay.
  {
    const pg = await ctx.newPage();
    await pg.setViewportSize({ width: 1100, height: 800 });
    const html = `<!doctype html><html><head><meta charset="utf-8"></head><body style="margin:0">
      <div id="b1" style="width:100%;height:56px;display:flex;justify-content:space-between;background:#eee"><span>Applications for the 2027 program are now open. Apply by March 1.</span><button aria-label="Close">×</button></div>
      <div id="b2" style="width:100%;height:56px;display:flex;justify-content:space-between;background:#eee"><span>Continue your application where you left off.</span><button aria-label="Close">×</button></div>
      <div id="b3" style="width:100%;height:56px;display:flex;justify-content:space-between;background:#eee"><span>Ouvrir l’application</span><button aria-label="Fermer">×</button></div>
      <div id="page"><p>Placeholder page text.</p></div></body></html>`;
    await pg.route('http://uni.test/**', (r) => r.fulfill({ contentType: 'text/html', body: html }));
    // Same switches as the per-language block above, so the pop-ups layer is live.
    await pg.addInitScript({ content: stub({ enabled: true, popupsEnabled: true, hideNewsletters: true, hideChat: true, hideAppBanners: true }, `if(m.type==='popupRules') return {generic:['#none'],site:[]};`) + '\n' + POPUPS });
    await pg.goto('http://uni.test/');
    await pg.waitForTimeout(1800);
    ok(await vis(pg, 'b1') && await vis(pg, 'b2'), 'en: "Applications are open" and "continue your application" bars stay');
    ok(!(await vis(pg, 'b3')), 'fr: "Ouvrir l’application" is still an app bar and goes');
    await pg.close();
  }
}

// ---------------------------------------------------------------- D. Sign-up prompts --
console.log('Sign-up prompts in each language: a sign-in wall is hidden; a login page is left alone:');
{
  const PROMPTS = SETTINGS_SRC + '\n' + src('src/content/signup-prompts.js');
  const body = `<main id="main"><h1>Placeholder article</h1><p>${'Placeholder paragraph with enough words to count as the page itself. '.repeat(8)}</p></main>`;
  const modal = (t) => `<div id="modal" role="dialog" style="position:fixed;left:30%;top:20%;width:40%;background:#fff;padding:16px"><h2>${esc(t)}</h2><button>OK</button></div>`;
  const run = async (host, p, t) => {
    const pg = await ctx.newPage();
    await pg.setViewportSize({ width: 1100, height: 800 });
    const html = `<!doctype html><html><head><meta charset="utf-8"></head><body>${body}<script>setTimeout(function(){document.body.insertAdjacentHTML('beforeend', ${JSON.stringify(modal(t))});},400);</script></body></html>`;
    await pg.route(`http://${host}/**`, (r) => r.fulfill({ contentType: 'text/html', body: html }));
    await pg.addInitScript({ content: stub({ enabled: true, popupsEnabled: true, hideSignupPrompts: true }) + '\n' + PROMPTS });
    await pg.goto(`http://${host}${p}`);
    await pg.waitForTimeout(2800);
    return pg;
  };
  for (const [code, L] of Object.entries(LANGS)) {
    const a = await run('wall.test', '/story', L.wall);
    ok(!(await vis(a, 'modal')) && await vis(a, 'main'), `${code}: the sign-in wall "${L.wall}" is hidden and the article stays`);
    await a.close();
    const b = await run('wall.test', L.loginPath, L.wall);
    ok(await vis(b, 'modal'), `${code}: the same dialog on the login address ${L.loginPath} is kept`);
    await b.close();
  }
  // Newsletter wording is not a sign-in wall (that layer is the newsletter switch's).
  {
    const pg = await run('wall.test', '/story', 'Newsletter anmelden');
    ok(await vis(pg, 'modal'), 'de: "Newsletter anmelden" is left to the newsletter switch, not hidden as a sign-in wall');
    await pg.close();
  }
}

// ---------------------------------------------------------------- E. DuckDuckGo / Brave / Yahoo --
console.log('DuckDuckGo, Brave and Yahoo found by markup and address, not by an English word:');
{
  const ENG = src('src/content/engines.js');
  const run = async (glob, html, url, over) => {
    const pg = await ctx.newPage();
    await pg.setViewportSize({ width: 1200, height: 900 });
    await pg.route(glob, (r) => r.fulfill({ contentType: 'text/html', body: html }));
    await pg.addInitScript({ content: `window.__sent=[];window.chrome={storage:{local:{get:async(d)=>({...d,...${JSON.stringify(over)}})},onChanged:{addListener(){}}},runtime:{sendMessage(m){window.__sent.push(m);}}};` });
    await pg.goto(url).catch(() => {});
    await pg.addScriptTag({ content: SETTINGS_SRC + '\n' + COMMON_SRC }).catch(() => {});
    await pg.addScriptTag({ content: ENG }).catch(() => {});
    await pg.waitForTimeout(500);
    return pg;
  };
  const CHIP = { de: ['Suchassistent', 'Duck.ai fragen'], es: ['Asistente de búsqueda', 'Preguntar a Duck.ai'], ja: ['検索アシスト', 'Duck.ai に質問'] };
  for (const [code, [assist, chat]] of Object.entries(CHIP)) {
    const html = `<!doctype html><html><head><meta charset="utf-8"></head><body>
      <nav><a id="chip-assist" href="/?q=x&assist=true">${esc(assist)}</a> <a id="chip-chat" href="/?q=x&ia=chat">${esc(chat)}</a> <a id="chip-img" href="/?q=x&ia=images">Images</a></nav>
      <ol class="react-results--main">
        <li data-layout="organic" id="org"><a href="https://example.com">${esc(assist)} guide</a><div>snippet</div></li>
        <li data-layout="other" id="ai"><h2>${esc(assist)}</h2><div data-testid="duckassist-answer-content">Generated placeholder.</div></li>
        <li data-layout="organic" id="org-trap"><a href="https://example.com/2">x</a><div data-testid="duckassist-note">A result that mentions it</div></li>
      </ol></body></html>`;
    const pg = await run('https://duckduckgo.com/**', html, 'https://duckduckgo.com/?q=x', { enabled: true, ddgMode: 'hide' });
    ok(!(await vis(pg, 'ai')), `DDG (${code}): the AI card is hidden by its own markup`);
    ok(await vis(pg, 'org') && await vis(pg, 'org-trap') && await vis(pg, 'chip-img'), `DDG (${code}): organic results and the Images link stay`);
    ok(!(await vis(pg, 'chip-assist')) && !(await vis(pg, 'chip-chat')), `DDG (${code}): the Search Assist and Duck.ai chips go by where they lead ("${assist}", "${chat}")`);
    await pg.close();
  }
  for (const word of ['Fragen', 'Preguntar', 'Demander', 'Chiedi', 'Perguntar', 'Vragen', 'Zapytaj', '質問', '질문', 'पूछें']) {
    const html = `<!doctype html><html><head><meta charset="utf-8"></head><body>
      <nav><a id="ask" href="/ask?q=x">${esc(word)}</a> <a id="all" href="/search?q=x">All</a></nav>
      <div id="mixed-main"><div class="snippet" id="org"><a href="/ask">${esc(word)}</a> a result that links to /ask</div></div></body></html>`;
    const pg = await run('https://search.brave.com/**', html, 'https://search.brave.com/search?q=x', { enabled: true, braveMode: 'hide' });
    ok(!(await vis(pg, 'ask')) && await vis(pg, 'all') && await vis(pg, 'org'), `Brave: the "${word}" tab goes by its /ask address; the web tab and results stay`);
    await pg.close();
  }
  {
    const html = `<!doctype html><html><head><meta charset="utf-8"></head><body>
      <form id="search_p" role="search"><input type="text" name="p" value="x">
        <button type="button" role="switch" aria-checked="false" aria-label="Scout fragen" id="sw" style="display:inline-flex;gap:8px;align-items:center"><span id="pill" style="display:inline-flex;gap:4px"><svg id="mag" width="12" height="12"><circle cx="5" cy="5" r="4"/></svg><span>Suche</span></span><span id="wrap" style="display:inline-flex"><svg id="sparkle" width="14" height="14"><path d="M7 0l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/></svg></span></button></form>
      <ol class="searchCenterMiddle"><li id="org"><a href="https://example.com">Result</a></li></ol></body></html>`;
    const pg = await run('https://search.yahoo.com/**', html, 'https://search.yahoo.com/search?p=x', { enabled: true, yahooMode: 'hide' });
    ok(!(await vis(pg, 'sparkle')) && await vis(pg, 'pill') && await vis(pg, 'mag') && await vis(pg, 'sw') && await vis(pg, 'org'), 'Yahoo (de): the sparkle in "Scout fragen" goes, the Suche pill and the results stay');
    await pg.close();
  }
}

// ---------------------------------------------------------------- F. AI on websites --
console.log('AI on websites: localized buttons, headings and separators:');
{
  const AIW = SETTINGS_SRC + '\n' + src('src/content/aiweb.js');
  const COSMETIC = JSON.parse(src('rules/ai-web-cosmetic.json')).rules;
  const run = async (host, html) => {
    const state = { enabled: true, aiWebOn: true, aiWebAccess: true, aiWebAllowlist: [], aiWebButtons: true, aiWebChat: true };
    const rules = COSMETIC.filter((r) => r.h.some((h) => h === '*' || host === h || host.endsWith('.' + h))).map((r) => ({ sel: r.sel, what: r.what, t: r.t }));
    const pg = await ctx.newPage();
    await pg.setViewportSize({ width: 1200, height: 900 });
    await pg.route(`https://${host}/**`, (r) => r.fulfill({ contentType: 'text/html', body: html }));
    await pg.addInitScript({ content: `window.__state=${JSON.stringify(state)};window.__cbs=[];window.chrome={storage:{local:{get:async(d)=>({...d,...window.__state})},onChanged:{addListener:(f)=>window.__cbs.push(f)}},runtime:{id:'quell',onMessage:{addListener(){}},sendMessage:async(m)=>{ if(m.type==='aiWebRules') return {rules:${JSON.stringify(rules)}}; }}};` + '\n' + AIW });
    await pg.goto(`https://${host}/x`);
    await pg.waitForTimeout(900);
    return pg;
  };
  const LONG = '<main id="keep-main"><p>' + 'Placeholder page text with plenty of words in it. '.repeat(50) + '</p></main>';
  for (const [word, lang] of [['Fragen', 'de'], ['Preguntar', 'es'], ['Demander', 'fr'], ['Chiedi', 'it'], ['Perguntar', 'pt'], ['Vragen', 'nl'], ['Zapytaj', 'pl'], ['質問', 'ja'], ['질문하기', 'ko'], ['पूछें', 'hi']]) {
    const html = `<!doctype html><html><head><meta charset="utf-8"></head><body>${LONG}
      <ytd-watch-metadata><yt-button-view-model id="ask"><button-view-model><button aria-label="${word}">${word}</button></button-view-model></yt-button-view-model>
      <yt-button-view-model id="keep-like"><button-view-model><button aria-label="Like">Like</button></button-view-model></yt-button-view-model></ytd-watch-metadata></body></html>`;
    const pg = await run('www.youtube.com', html);
    ok(!(await vis(pg, 'ask')) && await vis(pg, 'keep-like') && await vis(pg, 'keep-main'), `YouTube (${lang}): the "${word}" button goes; Like and the page stay`);
    await pg.close();
  }
  for (const [lang, aria] of [['de', 'Grok-Aktionen'], ['es', 'Acciones de Grok'], ['ja', 'Grok アクション'], ['ko', 'Grok 작업'], ['hi', 'Grok कार्रवाइयां']]) {
    const html = `<!doctype html><html><head><meta charset="utf-8"></head><body>${LONG}
      <article><div id="post">Post text placeholder</div><button id="grok" aria-label="${aria}">g</button><button id="keep-like" aria-label="Like">l</button><button id="keep-follow" data-testid="12345-follow" aria-label="Follow @grok">f</button></article></body></html>`;
    const pg = await run('x.com', html);
    ok(!(await vis(pg, 'grok')) && await vis(pg, 'keep-like') && await vis(pg, 'keep-follow') && await vis(pg, 'post'), `X (${lang}): the Grok button ("${aria}") goes; Like, a Follow button and the post stay`);
    await pg.close();
  }
  for (const [lang, h] of [['de', 'Alexa fragen'], ['es', 'Pregunta a Rufus'], ['fr', 'Demandez à Alexa'], ['it', 'Chiedi a Rufus'], ['pt', 'Pergunte ao Rufus'], ['nl', 'Vraag het aan Alexa'], ['pl', 'Zapytaj Rufusa'], ['ja', 'Rufusに聞く'], ['ko', 'Rufus에게 물어보기'], ['hi', 'Alexa से पूछें']]) {
    const html = `<!doctype html><html><head><meta charset="utf-8"></head><body>${LONG}
      <div id="dpx-nice-widget-container"><h2 id="h">${h}</h2><button>Pill</button></div><div id="keep-reviews"><h2>Reviews</h2></div></body></html>`;
    const pg = await run('www.amazon.com', html);
    ok(!(await vis(pg, 'h')) && await vis(pg, 'keep-reviews') && await vis(pg, 'keep-main'), `Amazon (${lang}): the "${h}" heading goes; reviews and the page stay`);
    await pg.close();
  }
  // The "or" beside a hidden button goes in every language.
  for (const w of ['or', 'oder', 'o', 'y', 'ou', 'et', 'e', 'of', 'en', 'lub', 'または', '또는', 'या']) {
    const html = `<!doctype html><html><head><meta charset="utf-8"></head><body>${LONG}
      <div id="row"><button id="keep-a">Search</button> ${w} <button aria-label="Ask AI" id="ask">Ask AI</button></div></body></html>`;
    const pg = await run('docs.example.com', html.replace('</body>', '</body>'));
    // generic site rules apply to '*' hosts: Inkeep "Ask AI"
    const sepGone = await pg.evaluate(() => document.getElementById('row').innerText.replace(/\s+/g, ' ').trim() === 'Search');
    ok(!(await vis(pg, 'ask')) && sepGone && await vis(pg, 'keep-a'), `separator "${w}" next to a hidden button goes with it`);
    await pg.close();
  }
}

await ctx.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
