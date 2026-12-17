# Contributing to Quell

Quell quiets the web: AI answers in search results, cookie banners, newsletter pop-ups, chat
widgets and "open in app" banners. One source tree builds the Chrome (Chromium family), Firefox
and Opera packages. Start with the [README](README.md); the code and tests are the final word
when a doc and the tree disagree.

## Where things live
- `extension/`: the manifest, `src/`, and the generated `rules/`
- `pipeline/`: rule builds, packaging, the version bump
- `server/report-worker/`: the Cloudflare Worker behind the breakage report and the usage counts
- `store/privacy-policy.md`: the privacy policy
- `tests/`: the Playwright suite (`tests/run.sh`)
- `tools/`: the claims linter, and `popup-preview/` for viewing the popup outside the browser

## Rules every change keeps
- **Organic results are never hidden.** Every surface keeps its organic-result guard and a
  regression test in `tests/smoke.mjs`. A change that weakens a guard needs a test first.
- **Nothing is sent without the user's say.** There are two flows, both described in
  `store/privacy-policy.md` and enforced by tests: the breakage report the user clicks
  (`{"host", "version"}`), and anonymous daily usage counts, which start only after the user
  answers yes on the first-run box (`analytics` = `'on'`; never URLs, domains, search terms or
  page content; Firefox also needs its data-collection permission). A new field in either payload
  changes the policy, the Worker schema and a test in the same commit.
- **Permissions stay narrow.** `<all_urls>` stays optional (CI checks this). Required hosts stay
  Google and Bing; every other engine is an optional permission.
- **Rules are generated.** Change `pipeline/build_rules.py`; never hand-edit
  `extension/rules/*.json` or `cookie-generic.css`. EasyList attribution lives in `NOTICE`
  (CC BY-SA 3.0).
- **Tests use local fixtures**, never live Google or Bing traffic.
- **No runtime dependencies** in the extension, and no AGPL code anywhere.
- **Careful wording about the law.** No bare "compliant" claims (GDPR, CCPA and the like); say
  what Quell does instead. `python3 tools/lint_compliant_claims.py` checks the HTML pages and
  CI runs it; the locale strings, README and privacy policy are checked by review.
- **No prices** in the code, docs or listings.

## Versions
`pipeline/bump.sh patch|minor|major` is the only way the version changes (MAJOR.MINOR.PATCH). It
writes `extension/manifest.json`; `pipeline/make_manifest.py` derives the Firefox manifest from it.
The maintainers upload to the stores by hand, and each version sent to a store becomes a git tag
and a GitHub Release with the exact packages that were submitted.

## Report worker
`server/report-worker/deploy.sh` takes the Cloudflare account id and D1 database id from
`CLOUDFLARE_ACCOUNT_ID` and `QUELL_D1_DATABASE_ID`; the committed `wrangler.jsonc` holds
placeholders only. `READ_TOKEN` and `RATE_SALT` are wrangler secrets. Details are in
[server/report-worker/README.md](server/report-worker/README.md).
