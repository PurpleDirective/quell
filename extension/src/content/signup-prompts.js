// Quell — sign-up and log-in prompts (0.7.4), part of the Pop-ups group.
//
// Closes the soft walls that interrupt reading with "Sign up", "Log in" or
// "Create an account" while the page itself is already there: a dialog or a
// dimmed layer over an article, a profile, a pin, a post. Registered with
// popups.js (same grant, same per-site pause, same master switch), with its
// own switch, hideSignupPrompts (on whenever Pop-ups is on).
//
// WHAT IT NEVER DOES
//   - No paywall is defeated. Nothing is fetched, no text is revealed that the
//     server did not already send; a page whose content is withheld stays as
//     the server serves it. Only the prompt, its dim layer and the scroll lock
//     are taken off, and a block that clips text already in the page is let
//     out (see unclamp()).
//   - A login the user asked for is left alone: a click on a sign-in / sign-up
//     control, or an address that is a login or account page, switches this off
//     for what appears next. The page's own header Sign in button is never
//     touched. Nothing inside header / nav / banner is a candidate for the
//     general scan; the only exceptions are nudges(): a small self-showing
//     sign-in callout anchored there (generic shape, or a NUDGE_SITE entry),
//     which never includes the header's own Sign in link.
//   - Cosmetic only, like the rest of the layer. Nothing is sent anywhere.
//
// HOW IT FINDS ONE
//   Generic: a dialog (role=dialog, aria-modal, <dialog open>) or a fixed layer
//   that covers a fifth of the window, or a fixed bar along the bottom edge,
//   whose own text is about signing up or in, over a page that has content of
//   its own. Per site: the few prompts whose markup was read on the live site
//   (SITE below), still behind every guard above.

(async () => {
  if (window.__quellPrompts) return; // double-injection guard
  window.__quellPrompts = true;

  const DEFAULTS = { enabled: true, popupsEnabled: true, popupAllowlist: [], hideSignupPrompts: true };
  const readSettings = () => globalThis.QuellSettings.get(DEFAULTS);

  // Per-site prompts, read on the live pages 2026-11-06 (logged out, headless
  // Chromium). `sel` is the prompt's own root; the guards still apply.
  const SITE = [
    // LinkedIn public pages: the "Sign in to see who you already know" modal.
    // Sets overflow-hidden on <body>.
    { host: /(^|\.)linkedin\.com$/, sel: ['#base-contextual-sign-in-modal'] },
    // Pinterest, logged out: the "You are signed out" card at the bottom right.
    // (The full-screen "Welcome to Pinterest" login dialog is found generically.)
    { host: /(^|\.)pinterest\.[a-z.]+$/, sel: ['[data-test-id="bottom-right-upsell"]'] },
    // The Washington Post: the dismissible soft-wall notice ("Collapse
    // notification"), id softwall-<hash>.
    { host: /(^|\.)washingtonpost\.com$/, sel: ['div[id^="softwall-"]'] },
  ];
  const siteSel = SITE.filter((s) => s.host.test(location.hostname)).flatMap((s) => s.sel);
  // Per-site header callouts, read on the live page. These sit inside the
  // page's own header, so they go through nudges() (which may look there), not
  // the SITE list (which never does). IMDb (2026-12-14): the "Sign in / New
  // customer? Create account" callout and its Amazon account-link variant
  // ("signed in as <name> from Amazon", whose button is not "Sign in") share
  // the one container, so the container is the rule, not the button text.
  const NUDGE_SITE = [
    { host: /(^|\.)imdb\.com$/, sel: ['.navbar__coachmark'] },
  ];
  const nudgeSel = NUDGE_SITE.filter((s) => s.host.test(location.hostname)).flatMap((s) => s.sel);

  const MARK = 'data-quell-prompt';       // set on a prompt (or its dim layer) Quell hid
  const KEEP = 'data-quell-prompt-keep';  // set on a layer that is the user's own
  // Navigation is never a prompt: the site's header, footer, menus and drawers.
  const NAV_SEL = 'header, footer, nav, [role="banner"], [role="navigation"], [role="contentinfo"], [role="menu"], [role="menubar"]';
  const NAV_INNER = 'nav, [role="navigation"], [role="menu"], [role="menubar"]';
  // A real prompt is one call to action; a panel with more than this many links
  // is navigation with a Sign in item among many.
  const MANY_LINKS = 8;
  // A dialog that shows up within this long of the user's own click or key press is
  // theirs: a Follow, Like or Save click opens a login a few seconds later.
  const USER_WINDOW_MS = 10000;
  const DIALOG_SEL = '[role="dialog"], [role="alertdialog"], [aria-modal="true"], dialog[open]';
  const CONTENT_SEL = 'main, article, [role="main"]';
  const PROMPT_EN_RE = /\b(sign[\s-]?up|sign[\s-]?in|log[\s-]?in|log into|create (?:a |an |your )?(?:free )?account|continue with (?:google|apple|facebook|email|phone)|join (?:now|free|for free|today)|register (?:now|for free)|already have an account)\b/i;
  // The same asks in en de es fr it pt nl pl ja ko hi. Sign-in and "continue
  // with" asks are clear; the register / sign-up ones are shared with newsletter
  // sign-ups ("s'inscrire à la newsletter", "Newsletter anmelden"), which belong
  // to the newsletter switch, so those count only when the text is not about a
  // newsletter. The Latin-script words need a word start and end.
  const PROMPT_INTL_RE = new RegExp('(?:^|[^\\p{L}])(?:'
    + 'einloggen|melde dich an|melden sie sich an|konto erstellen|mit (?:google|apple|facebook|e-mail) fortfahren|weiter mit (?:google|apple|facebook|e-mail)|bereits ein konto|'
    + 'iniciar sesi[oó]n|inicia sesi[oó]n|crear (?:una )?cuenta|continuar con (?:google|apple|facebook|correo)|ya tienes una cuenta|'
    + "se connecter|connectez-vous|cr[eé]er un compte|continuer avec (?:google|apple|facebook|e-mail|l.e-mail)|vous avez d[eé]j[aà] un compte|"
    + 'accedi|crea (?:un )?account|continua con (?:google|apple|facebook|email)|hai gi[aà] un account|'
    + 'fa[cç]a login|fazer login|iniciar sess[aã]o|inicie sess[aã]o|entr(?:ar|e) na (?:sua )?conta|entr(?:ar|e) com (?:google|apple|facebook|e-mail)|criar (?:uma )?conta|continuar com (?:google|apple|facebook|e-mail)|j[aá] tem uma conta|'
    + 'inloggen|account aanmaken|doorgaan met (?:google|apple|facebook|e-mail)|heb je al een account|'
    + 'zaloguj si[eę]|za[łl]ó[żz] konto|kontynuuj z (?:google|apple|facebook|e-mail)|masz ju[żz] konto'
    + ')(?![\\p{L}])|ログイン|サインイン|アカウント(?:を)?作成|(?:Google|Apple|Facebook|メール)で続ける|すでにアカウントをお持ち|'
    + '로그인|계정 만들기|(?:Google|Apple|Facebook|이메일)(?:으)?로 계속|이미 계정이 있|'
    + 'लॉग इन|साइन इन|खाता बनाएं|पहले से खाता है', 'iu');
  const PROMPT_REGISTER_RE = new RegExp('(?:^|[^\\p{L}])(?:'
    + 'registrieren|anmelden|jetzt beitreten|kostenlos registrieren|'
    // Bare "únete" / "rejoindre" also mean joining a meeting or a group: only
    // their sign-up forms count (0.7.7 review).
    + 'reg[ií]strate|registrarse|[uú]nete gratis|[uú]nete a (?:nosotros|la comunidad)|'
    + "s.inscrire|inscrivez-vous|rejoignez-nous|"
    + 'registrati|iscriviti|'
    + 'cadastre-se|cadastrar|inscreva-se|registe-se|'
    + 'registreren|aanmelden|'
    + 'zarejestruj si[eę]'
    + ')(?![\\p{L}])|新規登録|会員登録|회원가입|가입하기|साइन अप', 'iu');
  const NEWSLETTERISH_RE = /newsletter|nieuwsbrief|infolettre|bolet[ií]n|biuletyn|メルマガ|ニュースレター|뉴스레터|न्यूज़लेटर/i;
  const PROMPT_RE = {
    test: (t) => PROMPT_EN_RE.test(t) || PROMPT_INTL_RE.test(t) || (PROMPT_REGISTER_RE.test(t) && !NEWSLETTERISH_RE.test(t)),
  };
  // A page that IS a login or account page, by address.
  // Words in the other target languages' addresses (romanized or accented; the
  // address is decoded first), so a localized login or checkout page is still
  // recognised as one.
  const LOGIN_PATH_RE = /(^|[/_.-])(log-?in|sign-?in|sign-?up|signup|register|registration|auth|oauth|sso|account|accounts|checkout|session|password|anmelden|anmeldung|einloggen|registrieren|konto|kasse|warenkorb|passwort|iniciar-?sesi[oó]n|acceso|acceder|registro|registrarse|cuenta|carrito|pago|contrase[nñ]a|connexion|inscription|compte|panier|paiement|commande|mot-?de-?passe|accedi|accesso|registrati|registrazione|carrello|cassa|pagamento|entrar|cadastro|cadastrar|conta|carrinho|pagamento|senha|inloggen|aanmelden|registreren|winkelwagen|afrekenen|wachtwoord|zaloguj|logowanie|rejestracja|koszyk|zamowienie|zam[óo]wienie|has[łl]o|ログイン|会員登録|カート|로그인|회원가입|장바구니|결제|लॉगिन)([/_.?-]|$)/iu;
  // A click on a control like these is the user asking for a login.
  const ASKED_RE = /\b(log ?in|sign ?in|sign ?up|register|join|create (?:an? )?account|my account|account)\b/i;
  // A click on a control with these words (en excluded above) in the other languages: the user asked.
  const ASKED_INTL_RE = /(?:^|[^\p{L}])(?:anmeld|einlogg|registrier|konto|iniciar sesi|inicia sesi|registr|acceder|cuenta|connect|inscri|compte|accedi|accesso|iscriviti|account|entrar|login|cadastr|inscreva|conta|inlog|aanmeld|registreer|zaloguj|zarejestruj|logowanie|rejestr|konto)|ログイン|登録|アカウント|サインイン|会員|로그인|가입|계정|회원|लॉग|साइन|खाता|रजिस्टर/iu;
  // Close / dismiss controls by label in the other target languages.
  const CLOSE_INTL = '[aria-label*="schlie" i], [aria-label*="cerrar" i], [aria-label*="fermer" i], [aria-label*="chiud" i], '
    + '[aria-label*="fechar" i], [aria-label*="sluit" i], [aria-label*="zamknij" i], [aria-label*="閉じる"], [aria-label*="닫"], [aria-label*="बंद"]';
  const ASK_WINDOW_MS = 20000;
  const SCAN_EVERY_MS = 1200;
  const SCAN_CAP = 8000; // elements looked at per scan

  let active = false;
  let observer = null, lockObserver = null;
  let scheduled = false, lastScan = 0;
  let lastAsk = 0;
  let lastUser = 0;                       // last trusted pointer / key / touch event
  const firstSeen = new WeakMap();        // layer -> when it first showed
  let hiddenCount = 0;
  let unlockStyle = null;
  const kept = new WeakSet();
  let startedOnce = false;
  let notFixed = new WeakSet();   // elements already seen not to be position:fixed
  let listening = false;
  const G = globalThis.QuellSettings && globalThis.QuellSettings.guard;

  const textOf = (el, max) => {
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let out = '';
    for (let n = w.nextNode(); n && out.length < max; n = w.nextNode()) {
      const t = n.nodeValue.trim();
      if (t) out += (out ? ' ' : '') + t;
    }
    return out.slice(0, max);
  };
  const shown = (el) => {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return null;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 ? r : null;
  };

  // The user asking for a sign-in is read from a TRUSTED click (or Enter) on a
  // control whose own words say so.
  const onAsk = (e) => {
    if (!e.isTrusted) return;
    const t = e.target && e.target.closest ? e.target.closest('a, button, [role="button"], [role="link"], summary, input[type="submit"]') : null;
    if (!t) return;
    const label = (t.textContent || '') + ' ' + (t.getAttribute('aria-label') || '') + ' ' + (t.getAttribute('title') || '') + ' ' + (t.getAttribute('href') || '');
    if (ASKED_RE.test(label.slice(0, 300)) || ASKED_INTL_RE.test(label.slice(0, 300))) lastAsk = Date.now();
  };
  const onKey = (e) => { if (e.key === 'Enter') onAsk(e); };
  const onUser = (e) => { if (e.isTrusted) lastUser = Date.now(); };
  const askedRecently = () => Date.now() - lastAsk < ASK_WINDOW_MS;

  const safeDecode = (p) => { try { return decodeURIComponent(p); } catch (_) { return p; } };
  // The address says the user is on a login or account page.
  const onLoginPage = () => LOGIN_PATH_RE.test(safeDecode(location.pathname)) || /[?&](login|signin|auth)=/i.test(location.search);

  // The page behind the prompt has content of its own, or this is a login page
  // the user went to and the prompt is the page.
  const pageHasContentOutside = (layer) => {
    const body = document.body;
    if (!body) return false;
    const outside = Math.max(0, (body.innerText || '').length - (layer.innerText || '').length);
    if (outside >= 250) return true;
    let links = 0;
    for (const a of body.querySelectorAll('a[href], img')) { if (!layer.contains(a) && ++links >= 15) return true; }
    return false;
  };
  // A visible password field in the body of the page, outside the candidate:
  // the page is a login page. Not one in the header or along the top edge: a
  // login form in the site's own header (Facebook's) is navigation, and the
  // prompt over the page is still a prompt.
  const loginFormOutside = (layer) => {
    for (const i of document.querySelectorAll('input[type="password" i]')) {
      if (layer.contains(i) || i.closest('[' + MARK + ']') || i.closest(NAV_SEL)) continue;
      const r = shown(i);
      if (r && r.top > 120) return true;
    }
    return false;
  };

  // The page has body text of its own (a main / article) outside the candidate.
  const contentOutside = (layer) => {
    for (const el of document.querySelectorAll(CONTENT_SEL)) {
      if (layer.contains(el)) continue;
      const own = (el.innerText || '').length - (el.contains(layer) ? (layer.innerText || '').length : 0);
      if (own >= 250) return true;
    }
    return false;
  };

  const layerRoot = (el) => {
    let r = el;
    while (r.parentElement && r.parentElement !== document.body && r.parentElement !== document.documentElement
      && getComputedStyle(r.parentElement).position === 'fixed') r = r.parentElement;
    return r;
  };

  // Is this layer navigation? Itself or inside a nav / menu / header / footer,
  // or it holds a nav or menu, or it is a panel of many links (a slide-out menu
  // with Sign in as one item). A menu is never a prompt, whatever its words.
  const isNavLike = (layer) => {
    if (layer.closest(NAV_SEL) || layer.querySelector(NAV_INNER)) return true;
    let links = 0;
    for (const a of layer.querySelectorAll('a[href]')) { if (++links > MANY_LINKS) return true; }
    return false;
  };
  // Opened by the user: a button that controls it says it is expanded, or it
  // first showed within a moment of the user's own click, tap or key press. A
  // prompt appears by itself; a drawer opens because someone asked.
  const openedByUser = (layer, seenAt) => {
    const ids = [layer.id, ...[...layer.querySelectorAll('[id]')].slice(0, 20).map((e) => e.id)].filter(Boolean);
    for (const id of ids) {
      let ctl = null;
      try { ctl = document.querySelector('[aria-controls~="' + CSS.escape(id) + '"][aria-expanded="true"]'); } catch (_) { /* odd id */ }
      if (ctl) return true;
    }
    if (layer.closest('[aria-expanded="true"]') || layer.querySelector('[aria-expanded="true"][aria-controls]')) return true;
    return lastUser > 0 && seenAt - lastUser >= 0 && seenAt - lastUser < USER_WINDOW_MS;
  };

  // A dialog is a prompt candidate at any size above a card; an untagged fixed
  // layer needs to cover a fifth of the window.
  const looksLikePrompt = (layer, rect, isDialog) => {
    const vw = innerWidth, vh = innerHeight;
    const area = rect.width * rect.height;
    const bigLayer = area >= 0.2 * vw * vh || (isDialog && rect.width >= 200 && rect.height >= 100);
    const bottomBar = rect.width >= 0.8 * vw && rect.height >= 40 && rect.height <= 0.4 * vh && rect.bottom >= vh - 2;
    if (!bigLayer && !bottomBar) return false;
    const text = textOf(layer, 900);
    if (!PROMPT_RE.test(text)) return false;
    // A column of the page's own (a content sidebar, a chat) with one "Log in"
    // line in it is a part of the page: it touches a window edge, is narrow and
    // about full height, or it holds a message box, a video or a list of items.
    if (rect.width <= 0.5 * vw && rect.height >= 0.85 * vh && (rect.left <= 2 || rect.right >= vw - 2)) return false;
    if (layer.querySelector('textarea, video, [contenteditable="true"]')) return false;
    let items = 0;
    for (const li of layer.querySelectorAll('li, article, [role="listitem"]')) {
      if (!PROMPT_RE.test((li.textContent || '').slice(0, 200)) && ++items >= 3) return false;
    }
    if (layer.matches(CONTENT_SEL) || layer.querySelector(CONTENT_SEL) || textOf(layer, 3100).length > 3000) return false;
    return true;
  };

  const siteSurfaceOpen = () => {
    for (const d of document.querySelectorAll(DIALOG_SEL)) {
      if (!d.closest('[' + MARK + ']') && shown(d) && !d.closest(NAV_SEL)) return true;
    }
    return false;
  };

  function hide(layer) {
    if (G && G.protects(layer)) return;
    layer.setAttribute(MARK, '1');
    hiddenCount++;
  }

  // The dim or blur layer a prompt leaves behind is an EMPTY fixed layer: no
  // text, no controls. Only taken once a prompt was hidden, and never while
  // another dialog of the site is open.
  function hideScrims() {
    if (!hiddenCount || siteSurfaceOpen()) return 0;
    let n = 0;
    const vw = innerWidth, vh = innerHeight;
    let looked = 0;
    for (const el of document.body.querySelectorAll('div, section, span')) {
      if (++looked > SCAN_CAP) break;
      if (el.hasAttribute(MARK) || el.closest('[' + MARK + ']') || el.closest(NAV_SEL)) continue;
      const cs = getComputedStyle(el);
      if (cs.position !== 'fixed' || cs.display === 'none' || cs.visibility === 'hidden') continue;
      const r = el.getBoundingClientRect();
      if (r.width < 0.85 * vw || r.height < 0.85 * vh) continue;
      if ((el.innerText || '').trim() || el.querySelector('input, button, a, img, video, canvas, iframe')) continue;
      const bg = (cs.backgroundColor.match(/[\d.]+/g) || []);
      const alpha = bg.length === 4 ? +bg[3] : (cs.backgroundColor === 'transparent' ? 0 : 1);
      if (alpha > 0.02 || cs.backdropFilter !== 'none') { el.setAttribute(MARK, '1'); n++; }
    }
    return n;
  }

  // Scroll lock and blur: released while a prompt of ours is hidden and no
  // dialog of the site's own is open. Quell's own stylesheet, switched with
  // sheet.disabled, as popups.js does it.
  function unlock() {
    if (!hiddenCount) { if (unlockStyle) unlockStyle.sheet.disabled = true; return; }
    if (!unlockStyle) {
      unlockStyle = document.createElement('style');
      unlockStyle.id = 'quell-prompt-unlock';
      // Only the lock is released. Height is never forced: pages such as Zara
      // size their app with height:100% and blanked when it was set to auto.
      unlockStyle.textContent = 'html,body{overflow:auto!important}'
        + 'body[data-quell-unfix]{position:static!important}'
        + `[data-quell-unblur]{filter:none!important;-webkit-filter:none!important;backdrop-filter:none!important}`
        + `[data-quell-unclamp]{max-height:none!important;height:auto!important;overflow:visible!important}`;
      (document.head || document.documentElement).appendChild(unlockStyle);
    }
    const sheet = unlockStyle.sheet;
    if (!sheet) return;
    const open = siteSurfaceOpen();
    // Read the site's own lock as it is now, with our override off.
    sheet.disabled = true;
    const locked = [document.documentElement, document.body].some((el) => {
      if (!el) return false;
      const cs = getComputedStyle(el);
      return cs.overflowY === 'hidden' || cs.position === 'fixed';
    });
    const bodyFixed = !!document.body && getComputedStyle(document.body).position === 'fixed';
    sheet.disabled = !(locked && !open);
    if (document.body) {
      const want = !sheet.disabled && bodyFixed;
      if (want && !document.body.hasAttribute('data-quell-unfix')) document.body.setAttribute('data-quell-unfix', '1');
      else if (!want && document.body.hasAttribute('data-quell-unfix')) document.body.removeAttribute('data-quell-unfix');
    }
    if (!open) { unblur(); unclamp(); }
  }

  // Blur the page was given behind the prompt: html, body and their direct
  // children, only where the filter is a blur or a brightness drop.
  function unblur() {
    const els = [document.documentElement, document.body, ...(document.body ? document.body.children : [])];
    for (const el of els) {
      if (!el || el.hasAttribute('data-quell-unblur') || el.hasAttribute(MARK)) continue;
      const cs = getComputedStyle(el);
      if (/blur\(|brightness\(/.test(cs.filter || '')) el.setAttribute('data-quell-unblur', '1');
    }
  }

  // Text the server sent that the page clips behind the prompt: a block inside
  // the article that has a max-height with overflow hidden, holds a full read
  // of text, and is clipped well short of it. Nothing is fetched or invented:
  // if the text is not in the page, scrollHeight is not larger and nothing
  // matches.
  function unclamp() {
    for (const host of document.querySelectorAll(CONTENT_SEL)) {
      let looked = 0;
      for (const el of host.querySelectorAll('div, section')) {
        if (++looked > 400) break;
        if (el.hasAttribute('data-quell-unclamp') || el.closest('[' + MARK + ']')) continue;
        if (el.scrollHeight < el.clientHeight * 1.5 || el.clientHeight < 100) continue;
        const cs = getComputedStyle(el);
        if (cs.overflowY !== 'hidden' || cs.maxHeight === 'none') continue;
        if ((el.innerText || '').length < 800) continue;
        el.setAttribute('data-quell-unclamp', '1');
      }
    }
  }

  // A small callout that shows by itself and nudges the visitor to sign in (IMDb:
  // a popover under the header's "Sign in" with a Sign in button, "New customer?
  // Create account" and its own close control). It may sit in the page's header,
  // so the header guard does not apply to it, but everything else does: it must
  // look like that and nothing else (one Sign in button, a create-account line, a
  // close control, small, anchored), it must not have been opened by the user,
  // and the header's own Sign in link is never touched.
  // The callout's words (IMDb shows it in its page language; translations are
  // from IMDb's own sign-in labels and not re-read live).
  const SIGNIN_W = 'sign in|anmelden|iniciar sesi[oó]n|se connecter|accedi|entrar|iniciar sess[aã]o|inloggen|zaloguj si[eę]|ログイン|로그인|साइन इन';
  const CREATE_W = 'create (?:an )?account|konto erstellen|crear (?:una )?cuenta|cr[eé]er un compte|crea (?:un )?account|criar (?:uma )?conta|account aanmaken|utw[óo]rz konto|アカウントを作成|계정 만들기|खाता बनाएं|new customer|neukunde|cliente nuevo|nouveau client|nuovo cliente|novo cliente|nieuwe klant|nowy klient|新規のお客様|신규 고객';
  const NUDGE_TEXT_RE = new RegExp(SIGNIN_W + '|' + CREATE_W + '|signed in as', 'i');
  const NUDGE_CREATE_RE = new RegExp(CREATE_W, 'i');
  const NUDGE_BUTTON_RE = new RegExp('^\\s*(?:' + SIGNIN_W + ')(?: (?:or|oder|o|ou|of|lub|もしくは|또는|या) (?:' + CREATE_W.split('|').slice(0, 9).join('|') + '))?\\s*$', 'i');
  function nudges() {
    let n = 0, looked = 0;
    // Known per-site callouts: matched by their container; every other guard
    // (shown, has a close control, not the user's own, no login asked for)
    // still applies, and the header's own Sign in link is never inside them.
    for (const layer of nudgeSel.length ? document.querySelectorAll(nudgeSel.join(',')) : []) {
      if (layer.hasAttribute(MARK) || layer.closest('[' + MARK + ']') || kept.has(layer) || layer.hasAttribute(KEEP)) continue;
      if (!shown(layer) && ![...layer.querySelectorAll('*')].some((d) => shown(d))) continue;
      if (!layer.querySelector('[aria-label*="close" i], [aria-label*="dismiss" i], ' + CLOSE_INTL)) continue;
      // Only a sign-in nudge: a feature tip in the same container stays.
      if (!NUDGE_TEXT_RE.test(layer.textContent || '')) continue;
      if (layer.querySelector(NAV_INNER) || layer.querySelector('main, article, h1, [role="main"]')) continue;
      if (G && G.protects(layer)) continue;
      if (!firstSeen.has(layer)) firstSeen.set(layer, Date.now());
      if (askedRecently() || openedByUser(layer, firstSeen.get(layer))) { kept.add(layer); layer.setAttribute(KEEP, '1'); continue; }
      hide(layer);
      n++;
    }
    for (const el of document.body.querySelectorAll('div, aside, section')) {
      if (++looked > SCAN_CAP) break;
      if (el.hasAttribute(MARK) || el.closest('[' + MARK + ']') || kept.has(el) || el.hasAttribute(KEEP)) continue;
      const t = el.textContent || '';
      if (t.length > 300 || !NUDGE_CREATE_RE.test(t)) continue;
      if (![...el.querySelectorAll('a, button')].some((b) => NUDGE_BUTTON_RE.test(b.textContent || ''))) continue;
      const hasClose = !!el.querySelector('[aria-label*="close" i], [aria-label*="dismiss" i], [class*="close" i], [class*="dismiss" i], ' + CLOSE_INTL)
        || [...el.querySelectorAll('button, [role="button"]')].some((b) => /^[×✕✖xX]$/.test((b.textContent || '').trim()));
      if (!hasClose) continue;
      // The anchored layer: this element or one of the three around it.
      let layer = null;
      for (let a = el, i = 0; a && a !== document.body && i < 4; a = a.parentElement, i++) {
        const p = getComputedStyle(a).position;
        if (p === 'absolute' || p === 'fixed') { layer = a; break; }
        if ((a.textContent || '').length > 320) break;
      }
      if (!layer || layer.querySelector(NAV_INNER) || layer.querySelector('main, article, h1, [role="main"]')) continue;
      const r = shown(layer);
      if (!r || r.width < 180 || r.width > 480 || r.height < 80 || r.height > 320 || r.top + scrollY > 500) continue;
      if (G && G.protects(layer)) continue;
      if (!firstSeen.has(layer)) firstSeen.set(layer, Date.now());
      if (askedRecently() || openedByUser(layer, firstSeen.get(layer))) { kept.add(layer); layer.setAttribute(KEEP, '1'); continue; }
      hide(layer);
      n++;
    }
    return n;
  }

  function scan() {
    lastScan = Date.now();
    if (!document.body || !active) return;
    if (G) { if (G.state.tripped) return; G.measure(); }
    if (onLoginPage()) { unlock(); return; }
    let n = 0;
    const vw = innerWidth, vh = innerHeight;
    const cands = new Set();
    for (const el of document.querySelectorAll(DIALOG_SEL)) cands.add(el);
    for (const el of siteSel.length ? document.querySelectorAll(siteSel.join(',')) : []) cands.add(el);
    let looked = 0;
    for (const el of document.body.querySelectorAll('div, section, aside, form')) {
      if (++looked > SCAN_CAP) break;
      if (cands.has(el) || notFixed.has(el)) continue;
      // Only elements not yet judged cost a style read, so a feed that keeps
      // adding nodes does not make every scan a full-document one.
      if (getComputedStyle(el).position === 'fixed') cands.add(el); else notFixed.add(el);
    }
    const bySite = siteSel.length ? new Set(document.querySelectorAll(siteSel.join(','))) : new Set();
    for (const c of cands) {
      if (!c.isConnected || c.hasAttribute(MARK) || c.closest('[' + MARK + ']')) continue;
      if (c.closest(NAV_SEL)) continue;                   // the page's own header / nav
      const layer = layerRoot(c);
      if (layer.hasAttribute(MARK) || kept.has(layer) || layer.hasAttribute(KEEP)) continue;
      if (layer.closest(NAV_SEL) || layer === document.body || layer === document.documentElement) continue;
      // A wrapper whose only child is the fixed card has no box of its own.
      let rect = shown(layer);
      if (!rect) { for (const d of layer.querySelectorAll('*')) { if ((rect = shown(d))) break; } }
      if (!rect) continue;
      // Navigation and anything the user opened is never a prompt; it stays
      // theirs for good.
      if (isNavLike(layer)) continue;
      if (!firstSeen.has(layer)) firstSeen.set(layer, Date.now());
      if (openedByUser(layer, firstSeen.get(layer))) { kept.add(layer); layer.setAttribute(KEEP, '1'); continue; }
      // A login the user asked for stays, for good: the layer is theirs.
      if (askedRecently()) { kept.add(layer); layer.setAttribute(KEEP, '1'); continue; }
      if (loginFormOutside(layer)) continue;
      // A form with a password field on a page with no body text of its own
      // (a login page at an address we do not know) is the page itself.
      if (layer.querySelector('input[type="password" i]') && !contentOutside(layer)) continue;
      const bySiteRule = bySite.has(c);
      if (!bySiteRule && !looksLikePrompt(layer, rect, c.matches(DIALOG_SEL) || !!layer.querySelector(DIALOG_SEL))) continue;
      if (bySiteRule && (layer.matches(CONTENT_SEL) || layer.querySelector(CONTENT_SEL))) continue;
      if (!pageHasContentOutside(layer)) continue;
      hide(layer);
      n++;
    }
    n += nudges();
    n += hideScrims();
    unlock();
    if (G) { if (n > 0) G.acted(); G.check(); }
    if (n > 0) {
      try { chrome.runtime.sendMessage({ type: 'blocked', count: n, feature: 'popups' }); } catch (_) { /* sw asleep */ }
    }
  }

  const schedule = () => {
    if (scheduled) return;
    scheduled = true;
    setTimeout(() => { scheduled = false; if (active) scan(); }, Math.max(0, SCAN_EVERY_MS - (Date.now() - lastScan)));
  };

  let styleTries = 0;
  const addStyle = () => {
    if (document.getElementById('quell-prompts')) return;
    const root = document.head || document.documentElement;
    if (!root) { if (++styleTries <= 50 && active) setTimeout(addStyle, 0); return; }
    const st = document.createElement('style');
    st.id = 'quell-prompts';
    st.textContent = `[${MARK}="1"]{display:none!important}`;
    root.appendChild(st);
  };

  function start() {
    if (active || (G && G.state.tripped)) return;
    active = true;
    if (G && !startedOnce) { startedOnce = true; G.register(stop); }
    addStyle();
    document.addEventListener('click', onAsk, true);
    document.addEventListener('keydown', onKey, true);
    for (const t of ['pointerdown', 'keydown', 'touchstart', 'click']) document.addEventListener(t, onUser, true);
    const attach = () => {
      if (!active || observer || !document.documentElement) return;
      observer = new MutationObserver(schedule);
      observer.observe(document.documentElement, { childList: true, subtree: true });
      lockObserver = new MutationObserver(schedule);
      for (const el of [document.documentElement, document.body]) {
        if (el) lockObserver.observe(el, { attributes: true, attributeFilter: ['style', 'class'] });
      }
      scan();
    };
    if (document.body) attach();
    else document.addEventListener('DOMContentLoaded', attach, { once: true });
  }

  function stop() {
    active = false;
    if (observer) { observer.disconnect(); observer = null; }
    if (lockObserver) { lockObserver.disconnect(); lockObserver = null; }
    document.removeEventListener('click', onAsk, true);
    document.removeEventListener('keydown', onKey, true);
    for (const t of ['pointerdown', 'keydown', 'touchstart', 'click']) document.removeEventListener(t, onUser, true);
    notFixed = new WeakSet();
    for (const el of document.querySelectorAll(`[${MARK}]`)) el.removeAttribute(MARK);
    for (const a of ['data-quell-unblur', 'data-quell-unclamp']) {
      for (const el of document.querySelectorAll(`[${a}]`)) el.removeAttribute(a);
    }
    document.getElementById('quell-prompts')?.remove();
    if (unlockStyle) { unlockStyle.remove(); unlockStyle = null; }
    if (document.body) document.body.removeAttribute('data-quell-unfix');
    hiddenCount = 0;
  }

  const applyState = (s) => {
    const paused = (s.popupAllowlist || []).includes(location.hostname);
    if (s.enabled && s.popupsEnabled && s.hideSignupPrompts && !paused) start();
    else stop();
  };

  // Listed by the popup, Peek and Undo (see QuellSettings.hidden).
  try {
    globalThis.QuellSettings.hidden.register('popup', () => {
      if (!active) return [];
      return [...document.querySelectorAll(`[${MARK}="1"]`)]
        .filter((el) => (el.innerText || el.textContent || '').trim() || el.querySelector('[role="dialog"], button, a'))
        .map((el) => ({ el, label: 'Sign-up prompt', detail: 'Hidden' }));
    }, () => active);
    globalThis.QuellSettings.hidden.listen();
  } catch (_) { /* test context */ }

  try {
    globalThis.QuellSettings.onChange(['enabled', 'popupsEnabled', 'popupAllowlist', 'hideSignupPrompts'],
      () => readSettings().then(applyState).catch(() => {}));
    globalThis.QuellSettings.onGone(stop);
    document.addEventListener('quell:rearm', () => readSettings().then(applyState).catch(() => {}));
  } catch (_) { /* test context */ }

  let s = DEFAULTS;
  try { s = await readSettings(); } catch (_) { /* test context */ }
  applyState(s);
})();
