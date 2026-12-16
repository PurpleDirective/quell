// Quell — DuckDuckGo / Brave / Yahoo.
//
// One dispatcher rather than three near-identical files: the hiding technique
// is the same everywhere (a maintainable CSS list, plus a text-resilient pass
// anchored on the human-readable label), and three copies of that logic is
// three places for it to drift.
//
// Every engine here offers the same shape of choice Google already has:
//   'off'   — leave the engine alone
//   'hide'  — surgically remove the AI surface, keep the rest
//   'clean' — flip the engine's OWN "no AI" query parameter
//
// 'clean' is the strongest mode wherever it exists, because it is selector-proof:
// the engine simply does not build the surface, so markup churn cannot break it.
// Measured 2026-09-10 — see store/QUELL-ENGINES recon:
//   DuckDuckGo  assist=false   (DDG's own nav exposes assist=true, so it is a real toggle)
//   Brave       summary=0      (#llm-snippet is never created at all)
//   Yahoo       none found     — 'clean' is not offered there rather than faked
//
// Selectors below anchor on the ORGANIC-results containers proven by
// containment checks in that recon; none can match an organic result.

(async () => {
  const CONFIG = {
    'duckduckgo.com': {
      key: 'ddgMode',
      // A single <li> cannot be both data-layout="organic" and "wikinlp", so
      // this cannot match an organic result.
      css: ['li[data-layout="wikinlp"]:has([data-testid="duckassist-answer-content"])'],
      label: 'search assist',
      // "Search Assist" is ALSO the nav toggle link's text, so the label alone
      // is too generic — require the answer testid to co-occur in the block,
      // the same guard shape google.js uses for People-also-ask.
      // The answer card's own testid, exactly: a duckassist trigger inside another
      // card (a Wikipedia box) must not take that card (0.7.7 review).
      labelRequires: '[data-testid="duckassist-answer-content"]',
      block: 'li[data-layout], .react-results--main > li',
      // The organic boundary is the organic RESULT, not the results list —
      // DDG renders its AI card as a sibling <li> inside the same
      // .react-results--main container, so scoping to the container marked
      // the AI card itself as organic and made both passes inert here.
      organic: 'li[data-layout="organic"]',
      cleanParam: ['assist', 'false'],
      // The "Search Assist" and "Ask Duck.ai" chips in the top bar are AI entry
      // points: they go with the AI answer (hidden by what they say, near the top).
      chipText: /^(search assist|ask duck\.ai|duck\.ai)$/i,
      // The same chips by where they lead, which is the same in every language:
      // Duck.ai (a duck.ai address or ia=chat) and the Search Assist toggle
      // (an assist= parameter).
      chipHref: /duck\.ai|[?&]ia=chat|[?&]assist=/i,
      // A vertical tab (Images, Videos, News…) can carry the user's own assist=
      // setting in its link; it is never the AI chip (0.7.7 review).
      chipNotHref: /[?&]ia=(?:images|videos|news|maps|shopping|places)\b/i,
      // Web results only. `/?q=…&ia=chat` is Duck.ai — a chat the user opened
      // on purpose — and ia=images/videos/news are other verticals; none of
      // them are a place to be rewriting the URL.
      cleanPath: (u) => u.pathname === '/'
        && ['web', null].includes(u.searchParams.get('ia')),
      // DDG collapses the card to zero height rather than removing the node,
      // so 'clean' must be judged by "nothing is visible", never by "the node
      // is gone".
    },
    'search.brave.com': {
      key: 'braveMode',
      css: ['#llm-snippet', '#mixed-top #llm-snippet'],
      // Brave renders no plain-text "AI" label, so the resilient anchor is the
      // aria-label on its own feedback controls.
      ariaLabels: ['good response', 'bad response', 'ask a follow-up question'],
      // NOT '#mixed-top': a feedback control that sits in #mixed-top but
      // outside #llm-snippet resolved `block` to the entire top section, which
      // would take any sibling module down with it the day Brave adds one.
      block: '#llm-snippet, .snippet',
      organic: '#mixed-main',
      cleanParam: ['summary', '0'],
      // Brave's "Ask" tab in the top nav is its AI chat mode: it goes with the
      // AI answer. Found by what it is (a short link to /ask in the nav), not by
      // its word, which Brave translates.
      askTab: 'a[href^="/ask"]',
      // Brave's web results live at /search. /images, /videos, /news and
      // especially /ask (its explicit AI page) are not ours to rewrite.
      cleanPath: (u) => u.pathname === '/search',
    },
    'search.yahoo.com': {
      key: 'yahooMode',
      // genAiSum / grp-genAISum are literal semantic names, not build hashes.
      // Organic results live in a SIBLING <ol class="searchCenterMiddle">.
      css: ['.genAiSum', '.grp-genAISum', 'ol.searchCenterTop li:has(.genAiSum)',
        // Yahoo Scout, Yahoo's AI chat (live 2026-09-25): the "Yahoo Scout"
        // tab in the vertical bar, the "Try Yahoo Scout" promo under the
        // search box, and the right-rail "Explore AI results with Yahoo
        // Scout" panel, whose every link opens a Scout chat. The panel is
        // matched by its own title linking into Scout, in the right rail only;
        // an organic result that links to scout.yahoo.com (a review of it, say)
        // sits in ol.searchCenterMiddle and is excluded by the guard, because
        // this CSS layer hides before the organic check in sweep() runs.
        '.dd.scoutNav:not(ol.searchCenterMiddle *)',
        '#scoutPromoTooltip:not(ol.searchCenterMiddle *)',
        '#right .dd:has(> .compTitle a[href*="scout.yahoo.com"]):not(ol.searchCenterMiddle *)',
        // Live 2026-11-06 the panel's links moved to search.yahoo.com/scout/chat
        // and the block's class became AlsoTry_E; same guards, both link shapes.
        '#right .dd:has(> .compTitle a[href*="/scout/chat"]):not(ol.searchCenterMiddle *)',
        // The footer "Also try" block, titled "Explore AI results with Yahoo
        // Scout" on live markup 2026-09-25: every link opens a Scout chat.
        // Only when its own title links into Scout; a plain related-searches
        // footer keeps its place.
        'ol.searchCenterFooter .dd[class*="AlsoTry"]:has(> .compTitle a[href*="scout.yahoo.com"]):not(ol.searchCenterMiddle *)',
        'ol.searchCenterFooter .dd[class*="AlsoTry"]:has(> .compTitle a[href*="/scout/chat"]):not(ol.searchCenterMiddle *)',
        // The sparkle in the search bar (live 2026-11-06) is the same <button
        // role=switch aria-label="Ask Scout"> as the Search pill. The button is
        // NOT hidden: only the sparkle part inside it goes (see hideSparkle
        // below), so Search stays visible and clickable.
        // The floating round sparkle at the bottom right, and its chat panel.
        '#scout-widget:not(ol.searchCenterMiddle *)',
        'button.scout-widget__fab:not(ol.searchCenterMiddle *)',
        // "AI Takeaways" (live 2026-11-06): Yahoo's AI summary of the news
        // carousel. It is rendered INSIDE ol.searchCenterMiddle, as the head of
        // the "Top Stories" module, so it carries no :not(ol.searchCenterMiddle
        // *) guard; allowInOrganic below tells the sweep it is not organic.
        // Matched by Yahoo's own class names; the stories under it stay.
        '.news-ai-overview-host',
        'div[id^="l-root-"]:has(> .news-ai-overview-host)'],
      // The only things allowed to be hidden inside the organic container.
      allowInOrganic: '.news-ai-overview-host, div[id^="l-root-"]:has(> .news-ai-overview-host)',
      label: 'ai summary',
      block: '.grp-genAISum, ol.searchCenterTop > li, .dd.genAiDD',
      organic: 'ol.searchCenterMiddle',
      // "Scout" is the product's name and stays in every language ("Scout fragen").
      sparkleSwitch: 'form[role="search"] button[role="switch"][aria-label*="Scout" i]',
      // "AI Summary" is a phrase Yahoo also renders in knowledge panels and
      // in organic titles, so the label alone may not hide anything — the
      // block must carry Yahoo's own AI-summary markup too, the same guard
      // shape DDG uses for duckassist.
      labelRequires: '.genAiSum, .grp-genAISum',
      cleanParam: null,   // none found; do not fake one
    },
  };

  // Match on the registrable suffix, not the exact hostname: the manifest
  // grants *.search.yahoo.com, so uk./fr./de./ca./au./in. all inject — but an
  // exact-host lookup found no config and every regional Yahoo silently did
  // nothing while the popup showed Yahoo as handled.
  const host = location.hostname.replace(/^www\./, '');
  const cfgKey = Object.keys(CONFIG)
    .find((k) => host === k || host.endsWith('.' + k));
  const cfg = cfgKey ? CONFIG[cfgKey] : null;
  if (!cfg) return;

  // Records the exact URL a clean-mode redirect THIS tab produced, so leaving
  // clean mode can undo it without fighting a user who set the parameter
  // themselves.
  //
  // It stores the URL rather than a bare '1' because a boolean cannot tell the
  // two apart once the redirect has landed: afterwards the address bar simply
  // has the parameter in it, exactly as it would if the user had set it. A
  // sticky boolean therefore survived into later navigations in the same tab
  // and, on the next mode change, deleted a value the USER had chosen — the
  // very thing the flag exists to prevent. Keyed to the URL, the mark stops
  // applying the moment the page is anything other than the one we redirected
  // to.
  const FLAG = '__quellClean_' + cfgKey;
  const flagRead = () => { try { return sessionStorage.getItem(FLAG); } catch (_) { return null; } };
  const flagSet = (v) => {
    try { v ? sessionStorage.setItem(FLAG, v) : sessionStorage.removeItem(FLAG); }
    catch (_) { /* blocked */ }
  };
  // Ours only if this is still the page we produced. Compared without the
  // fragment: a site that appends its own #hash (or replaceState's one in)
  // after load would otherwise strand Quell's parameter, because leaving clean
  // mode would no longer recognise its own redirect.
  const addressable = (u) => { try { const x = new URL(u); x.hash = ''; return x.toString(); } catch (_) { return u; } };
  const flagGet = () => flagRead() !== null && addressable(flagRead()) === addressable(location.href);
  // Any other page clears it. This is HYGIENE, not correctness — flagGet()
  // already compares against location.href, so a stale entry could not be acted
  // on; this just stops one accumulating in sessionStorage for the tab's life.
  // Deleting this line does not fail any test, and that is correct.
  if (flagRead() !== null && !flagGet()) flagSet(null);

  const alreadyCounted = (el) =>
    el.closest('[data-quell-counted="1"]') !== null ||
    el.querySelector('[data-quell-counted="1"]') !== null;

  // Never hide anything that sits inside the organic-results container. This is
  // the one invariant that must hold on every engine: Quell erasing a real
  // result is worse than any AI block it fails to hide.
  const isOrganic = (el) => !!(cfg.organic && el.closest(cfg.organic))
    && !(cfg.allowInOrganic && el.matches(cfg.allowInOrganic));

  // Yahoo renders the Search pill and its AI sparkle as ONE button. Hide only
  // the icon part that sits to the right of the button's text (the sparkle), as
  // its highest wrapper that holds no text of its own; the magnifier beside
  // the word "Search" and the word itself stay. A button with nothing to split
  // is left exactly as it is.
  function hideSparkle() {
    let n = 0;
    for (const btn of document.querySelectorAll(cfg.sparkleSwitch)) {
      if (isOrganic(btn)) continue;
      const range = document.createRange();
      let textRight = -1;
      const tw = document.createTreeWalker(btn, NodeFilter.SHOW_TEXT);
      for (let t = tw.nextNode(); t; t = tw.nextNode()) {
        if (!t.nodeValue.trim()) continue;
        range.selectNodeContents(t);
        const r = range.getBoundingClientRect();
        if (r.width > 0) textRight = Math.max(textRight, r.right);
      }
      if (textRight < 0) continue; // no visible word to anchor on: leave it
      for (const icon of btn.querySelectorAll('svg, img')) {
        if (icon.closest('[data-quell-hidden="1"]')) continue;
        const r = icon.getBoundingClientRect();
        if (!(r.width > 0 && r.left >= textRight - 1)) continue;
        let top = icon;
        while (top.parentElement && top.parentElement !== btn && !top.parentElement.textContent.trim()) top = top.parentElement;
        top.style.setProperty('display', 'none', 'important');
        top.dataset.quellHidden = '1';
        top.dataset.quellLabel = 'Search-bar sparkle';
        if (!alreadyCounted(top)) { top.dataset.quellCounted = '1'; n++; }
      }
    }
    return n;
  }

  function sweep() {
    let hidden = 0;
    for (const el of document.querySelectorAll(cfg.css.join(','))) {
      if (isOrganic(el)) continue;
      if (!alreadyCounted(el)) { el.dataset.quellCounted = '1'; hidden++; }
    }

    const wanted = [];
    if (cfg.label) wanted.push(cfg.label);
    const arias = cfg.ariaLabels || [];

    for (const el of document.querySelectorAll('h1,h2,h3,span,div[role="heading"],[aria-label]')) {
      if (el.closest('a')) continue;                       // organic titles live in links
      const aria = (el.getAttribute('aria-label') || '').trim().toLowerCase();
      const txt = (el.textContent || '').trim().toLowerCase();
      const hitAria = aria && arias.some((l) => aria === l || aria.startsWith(l));
      const hitText = txt && txt.length <= 40 && wanted.some((l) => txt === l || txt.startsWith(l));
      if (!hitAria && !hitText) continue;

      // No el.parentElement fallback: a label that matches nothing in
      // cfg.block is a label we do not understand, and hiding its arbitrary
      // parent is how a knowledge panel or a nav item disappears.
      const block = el.closest(cfg.block);
      if (!block || isOrganic(block)) continue;
      // A generic label needs corroborating structure before it may hide a block.
      if (hitText && cfg.labelRequires && !block.querySelector(cfg.labelRequires)) continue;

      if (block.dataset.quellHidden !== '1') {
        block.style.setProperty('display', 'none', 'important');
        block.dataset.quellHidden = '1';
        if (!alreadyCounted(block)) { block.dataset.quellCounted = '1'; hidden++; }
      }
    }
    // The AI block itself, by its own markup, in any page language: a node that
    // carries the engine's AI-answer marker takes its enclosing block, outside
    // the organic results.
    if (cfg.labelRequires) {
      for (const m of document.querySelectorAll(cfg.labelRequires)) {
        const block = m.closest(cfg.block);
        if (!block || isOrganic(block) || isOrganic(m) || block.dataset.quellHidden === '1') continue;
        block.style.setProperty('display', 'none', 'important');
        block.dataset.quellHidden = '1';
        if (!alreadyCounted(block)) { block.dataset.quellCounted = '1'; hidden++; }
      }
    }
    if (cfg.sparkleSwitch) hidden += hideSparkle();
    if (cfg.chipText) {
      for (const a of document.querySelectorAll('a, button, [role="tab"]')) {
        if (isOrganic(a) || a.dataset.quellHidden === '1' || a.closest('[data-quell-hidden="1"]')) continue;
        const href = a.getAttribute('href') || '';
        const chip = cfg.chipText.test((a.textContent || '').trim())
          || (cfg.chipHref && cfg.chipHref.test(href) && !(cfg.chipNotHref && cfg.chipNotHref.test(href)));
        if (!chip || a.getBoundingClientRect().top + scrollY > 260) continue;
        const tabEl = a.closest('li, [role="tab"]') || a;
        tabEl.style.setProperty('display', 'none', 'important');
        tabEl.dataset.quellHidden = '1';
        tabEl.dataset.quellLabel = 'AI chip';
        if (!alreadyCounted(tabEl)) { tabEl.dataset.quellCounted = '1'; hidden++; }
      }
    }
    if (cfg.askTab) {
      for (const a of document.querySelectorAll(cfg.askTab)) {
        if (isOrganic(a) || a.dataset.quellHidden === '1') continue;
        if (!/^\/ask\/?$/.test(a.pathname) || (a.textContent || '').trim().length > 24 || !a.closest('nav, header, [role="tablist"], [role="tab"], li')) continue;
        const tabEl = a.closest('[role="tab"], li') || a;
        tabEl.style.setProperty('display', 'none', 'important');
        tabEl.dataset.quellHidden = '1';
        tabEl.dataset.quellLabel = 'Ask tab';
        if (!alreadyCounted(tabEl)) { tabEl.dataset.quellCounted = '1'; hidden++; }
      }
    }
    // Wrappers a hidden block left empty go too (never one holding a result).
    for (const el of document.querySelectorAll('[data-quell-hidden="1"]')) {
      const w = window.Quell.emptyAncestor(el, { safe: cfg.organic || '' });
      if (w) window.Quell.collapse(w, el.dataset.quellLabel || 'AI answer');
    }
    window.Quell.report(hidden);
  }

  let observer = null, scheduled = false, active = false;
  const schedule = () => {
    if (scheduled) return;
    scheduled = true;
    window.Quell.nextTick(() => { scheduled = false; if (observer) sweep(); });
  };

  function applyHide() {
    window.Quell.injectCSS('quell-engine', `${cfg.css.join(',\n')} { display: none !important; }`);
    if (active) { if (observer) sweep(); return; }
    active = true;
    const attach = () => {
      if (!active || observer) return;
      sweep();
      observer = new MutationObserver(schedule);
      observer.observe(document.documentElement, { childList: true, subtree: true });
    };
    if (document.body) attach();
    else document.addEventListener('DOMContentLoaded', attach, { once: true });
  }

  function teardown() {
    active = false;
    if (observer) { observer.disconnect(); observer = null; }
    window.Quell.removeCSS('quell-engine');
    for (const el of document.querySelectorAll('[data-quell-hidden="1"]')) {
      el.style.removeProperty('display');
      delete el.dataset.quellHidden;
      delete el.dataset.quellLabel;
    }
    window.Quell.uncollapseAll();
  }

  // Clean mode adds the engine's own no-AI parameter. It may only ever ADD it.
  //
  // Rewriting the parameter whenever it did not already equal the clean value
  // meant Quell overrode the user's own opposite choice: clicking DuckDuckGo's
  // "Search Assist" toggle sets ?assist=true, and Quell flipped it straight
  // back to false — the engine's own switch was dead while Quell was
  // installed, with nothing on screen to explain why. If the parameter is
  // present at all, the user (or the engine) has already spoken; leave it.
  function applyClean() {
    if (!cfg.cleanParam) return;
    const [k, v] = cfg.cleanParam;
    const url = new URL(location.href);
    if (url.searchParams.has(k)) return;         // already decided — not ours
    if (!url.searchParams.has('q')) return;      // only a results page
    if (cfg.cleanPath && !cfg.cleanPath(url)) return;  // web results only
    url.searchParams.set(k, v);
    flagSet(url.toString());
    location.replace(url.toString());
  }

  function undoClean() {
    if (!cfg.cleanParam || !flagGet()) return;
    const [k, v] = cfg.cleanParam;
    const url = new URL(location.href);
    if (url.searchParams.get(k) !== v) return;
    flagSet(null);
    url.searchParams.delete(k);
    location.replace(url.toString());
  }

  // Off undoes this tab's own clean-mode redirect on load as well as live: the
  // redirect replaced the history entry, so Back or a restored tab reloads the
  // address with the no-AI parameter in it, and with Quell off the engine
  // went on serving that page without its AI. flagGet() only answers yes for
  // the exact address the redirect produced.
  function applyState(s, live) {
    const mode = s[cfg.key] ?? 'hide';
    const paused = s.aiEnabled === false || window.Quell.aiPaused(s);
    if (!s.enabled || paused || mode === 'off') { teardown(); undoClean(); return; }
    if (mode === 'clean' && cfg.cleanParam) { teardown(); applyClean(); return; }
    if (live) undoClean();
    applyHide();
  }

  // Guard double-injection: the background injects into already-open tabs the
  // moment the hosts are granted, and those tabs may already be running the
  // registered copy. Same guard cookies.js carries, for the same reason.
  if (window.__quellEngines) return;
  window.__quellEngines = true;

  // Listed by the popup, Peek and Undo (see QuellSettings.hidden). The organic
  // guard applies here too: nothing inside the organic container is listed.
  const engineName = host.endsWith('duckduckgo.com') ? 'DuckDuckGo' : host.endsWith('brave.com') ? 'Brave' : 'Yahoo';
  window.QuellSettings.hidden.register('search', () => {
    if (!active) return [];
    const els = new Set([...document.querySelectorAll(cfg.css.join(',')), ...document.querySelectorAll('[data-quell-hidden="1"]')]);
    for (const el of document.querySelectorAll('[data-quell-collapsed="1"]')) els.add(el);
    return [...els].filter((el) => !isOrganic(el))
      .map((el) => ({ el, label: el.dataset.quellLabel || 'AI answer', detail: engineName + ' · hidden' }));
  }, () => active);
  window.Quell.onSettingsChange(['enabled', 'aiEnabled', 'aiAllowlist', cfg.key], (next) => applyState(next, true));
  // Cut off from the extension: stop hiding (see onGone in settings.js).
  window.Quell.onGone(teardown);
  const first = await window.Quell.getSettings();
  applyState(first, false);
  window.Quell.recheckSettings((next) => applyState(next, false), first);
})();
