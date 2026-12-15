#!/usr/bin/env python3
"""Quell — per-browser manifest from the one source manifest.

extension/manifest.json IS the Chrome manifest (what tests load). This
script derives the Firefox, Opera and Edge ones; everything else in the tree is
shared.

  python3 pipeline/make_manifest.py firefox > build/firefox/manifest.json
  python3 pipeline/make_manifest.py opera   > build/opera/manifest.json
  python3 pipeline/make_manifest.py edge    > build/edge/manifest.json

Opera takes the Chrome package with one difference: its add-ons site rejects
the 50-character Chrome name, so it gets the same short name as Firefox.

Edge takes the Chrome package with one difference. Microsoft's Edge Add-ons
site accepts the same Manifest V3 zip as the Chrome Web Store, and every key
Quell uses (service worker, declarativeNetRequest, optional_host_permissions,
minimum_chrome_version) is read the same way. The one difference is the
description, which Edge shows as the listing's short description: Microsoft's
developer policy (1.1.2) says an extension "must not reference other
browsers", and the Chrome description names Brave. The Edge one does not name
the engines.

Firefox differences, and why:
  background            Firefox MV3 runs an event page, not a service worker:
                        background.scripts, with settings.js, config.js,
                        browser.js and analytics.js listed first (Chrome loads
                        them via importScripts instead).
  name                  AMO caps names at 45 characters; the one name (41) fits, so every package uses it.
  minimum_chrome_version  Chrome-only key; dropped.
  browser_specific_settings.gecko
    id                  required for storage.sync and for AMO.
    strict_min_version  140.0 — the first Firefox that understands
                        data_collection_permissions (below). Everything else
                        Quell uses is older: MV3 declarativeNetRequest (113),
                        scripting.registerContentScripts (102),
                        storage.session (115), CSS :has() (121).
    data_collection_permissions
                        required ["none"]: Quell collects nothing to run.
                        optional: technicalAndInteraction — the anonymous daily
                        usage counts (src/shared/analytics.js), which are sent
                        only if the user ticked the first-run box AND Firefox
                        reports this permission as granted — and the breakage
                        report the user may choose to send: a site's domain
                        (browsingActivity) and the Quell version. Firefox asks
                        the user the first time.
  browser_specific_settings.gecko_android
    strict_min_version  142.0 — data_collection_permissions on Android.
"""

import copy
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
GECKO_ID = "quell@purpledirective.com"
SHORT_NAME = "__MSG_extName__"  # localized in _locales: every extName is ≤ 45 characters (AMO, Opera); tests/i18n.mjs checks it
FIREFOX_NAME = SHORT_NAME


def firefox(m):
    m = copy.deepcopy(m)
    m["name"] = FIREFOX_NAME
    m["background"] = {"scripts": [
        "src/shared/settings.js", "src/shared/grant.js", "src/shared/config.js", "src/shared/browser.js",
        "src/shared/analytics.js", "src/shared/affiliate.js", "src/background.js",
    ]}
    m.pop("minimum_chrome_version", None)
    m["browser_specific_settings"] = {
        "gecko": {
            "id": GECKO_ID,
            "strict_min_version": "140.0",
            "data_collection_permissions": {
                "required": ["none"],
                "optional": ["browsingActivity", "technicalAndInteraction"],
            },
        },
        "gecko_android": {"strict_min_version": "142.0"},
    }
    return m


def chrome(m):
    return copy.deepcopy(m)


EDGE_DESCRIPTION = ("Quiet the web. Turn off AI answers in search results and block "
                    "cookie pop-ups. Free, private, open source.")  # ≤ 132 chars


def edge(m):
    m = copy.deepcopy(m)
    m["description"] = EDGE_DESCRIPTION
    return m


def opera(m):
    m = copy.deepcopy(m)
    m["name"] = SHORT_NAME
    return m


def main():
    target = sys.argv[1] if len(sys.argv) > 1 else "chrome"
    src = json.loads((ROOT / "extension" / "manifest.json").read_text())
    out = {"chrome": chrome, "firefox": firefox, "opera": opera, "edge": edge}.get(target)
    if out is None:
        sys.exit(f"unknown target {target!r} (chrome | firefox | opera | edge)")
    json.dump(out(src), sys.stdout, indent=2, ensure_ascii=False)
    sys.stdout.write("\n")


if __name__ == "__main__":
    main()
