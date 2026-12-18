#!/usr/bin/env python3
"""Quell — structural check of the manifest and the generated rulesets (stdlib only, no network).

  python3 tools/check_rules_integrity.py

The ruleset ships inside the extension, so a malformed regeneration is a
shipped defect. Same checks as the "Validate manifest + generated rulesets"
step of the quell-rules-integrity job in .github/workflows/ci.yml: change both
together. Exit 0 = all checks passed, 1 = at least one failed.
"""

import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def main() -> int:
    os.chdir(ROOT)
    fail = []

    m = json.load(open('extension/manifest.json'))
    if m.get('manifest_version') != 3:
        fail.append('manifest_version must be 3')

    # Every content-script file the manifest references must exist —
    # a renamed/removed script is otherwise a silent no-op at runtime.
    for cs in m.get('content_scripts', []):
        for f in cs.get('js', []):
            if not os.path.isfile(os.path.join('extension', f)):
                fail.append(f'content script missing: {f}')

    google = [x for c in m.get('content_scripts', []) for x in c.get('matches', []) if 'google.' in x]
    if len(google) < 150:
        fail.append(f'google domain coverage regressed: {len(google)} (expected ~190)')

    # <all_urls> must stay OPTIONAL — the privacy policy and the
    # README's permissions section both depend on it.
    if '<all_urls>' in m.get('host_permissions', []):
        fail.append('<all_urls> must be OPTIONAL, never a baseline host_permission')
    if '<all_urls>' not in m.get('optional_host_permissions', []):
        fail.append('<all_urls> missing from optional_host_permissions')

    for rs in m.get('declarative_net_request', {}).get('rule_resources', []):
        rules = json.load(open(os.path.join('extension', rs['path'])))
        ids = [r['id'] for r in rules]
        if len(ids) != len(set(ids)):
            fail.append(f"duplicate rule ids in {rs['path']}")

    domains = json.load(open('extension/rules/cookie-domains.json'))
    if len(domains) < 1000:
        fail.append(f'cookie-domains.json too small: {len(domains)}')

    css = open('extension/rules/cookie-generic.css').read()
    if 'display:none' not in css or len(css) < 100_000:
        fail.append(f'cookie-generic.css looks wrong ({len(css)} bytes)')

    # Pop-ups layer rules: present, the three categories, and every
    # selector passes the pipeline's own filter — the same function, not
    # a second copy that can drift.
    sys.path.insert(0, os.path.join(ROOT, 'pipeline'))
    import build_rules
    pop = json.load(open('extension/rules/popups.json'))
    for cat in ('newsletter', 'chat', 'app'):
        if cat not in pop or not pop[cat].get('generic'):
            fail.append(f'popups.json missing category {cat}')
    for cat, r in pop.items():
        for sel in r.get('generic', []) + [x for v in r.get('domains', {}).values() for x in v]:
            if not build_rules.popup_selector_ok(sel):
                fail.append(f'popups.json/{cat} ships a selector the filter rejects: {sel}')
                break

    # Regression guard: a CMP *state* class here blanks whole pages
    # (.didomi-popup-open sits on <body>).
    seed = open('extension/src/content/cookies.js').read()
    for banned in ('.didomi-popup-open', '.sp-message-open'):
        if f"'{banned}'" in seed:
            fail.append(f'{banned} must never be a SEED hide selector')

    print(f'manifest v{m["version"]} · {len(google)} google domains · '
          f'{len(domains)} cookie domains · {len(css)//1024} KB generic CSS')
    if fail:
        print('\nFAILURES:')
        for f in fail:
            print(' -', f)
        return 1
    print('all checks passed')
    return 0


if __name__ == '__main__':
    sys.exit(main())
