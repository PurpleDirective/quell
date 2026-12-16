#!/usr/bin/env python3
"""Quell popup preview: serves the real extension popup with Chrome's extension
APIs faked, so every state can be clicked through in an ordinary browser.

  python3 tools/popup-preview/serve.py [port]   (default 5195)
  open http://localhost:5195/

Nothing here ships: the extension folder is served read-only and the fake
`chrome` object (stub.js) is added in front of popup.html's own scripts only
in what this server returns.
"""
import http.server
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
EXT = ROOT / "extension"
HERE = pathlib.Path(__file__).resolve().parent
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 5195


class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=str(EXT), **k)

    def log_message(self, *a):
        pass

    def send_body(self, body: bytes, ctype: str):
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path = self.path.split("?", 1)[0]
        if path in ("/", "/index.html"):
            return self.send_body((HERE / "index.html").read_bytes(), "text/html; charset=utf-8")
        if path == "/preview/stub.js":
            manifest = json.loads((EXT / "manifest.json").read_text())
            js = f"window.__MANIFEST = {json.dumps(manifest)};\n" + (HERE / "stub.js").read_text()
            return self.send_body(js.encode(), "text/javascript; charset=utf-8")
        if path == "/preview/i18n-fake.js":
            return self.send_body((HERE / "i18n-fake.js").read_bytes(), "text/javascript; charset=utf-8")
        if path == "/src/popup/popup.html":
            html = (EXT / "src/popup/popup.html").read_text()
            html = html.replace("<head>", '<head>\n  <script src="/preview/i18n-fake.js"></script>\n  <script src="/preview/stub.js"></script>', 1)
            return self.send_body(html.encode(), "text/html; charset=utf-8")
        return super().do_GET()


if __name__ == "__main__":
    http.server.ThreadingHTTPServer(("127.0.0.1", PORT), H).serve_forever()
